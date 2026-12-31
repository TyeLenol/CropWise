"""Small-demo farm boundary storage and evidence-labelled short-term forecasts.

Climate, crop suitability, farm profiles, and rotation algorithms remain untouched.
"""
from __future__ import annotations

from math import cos, isfinite, radians
import json
import uuid

from backend import services, farm_profile, config, storage

FARM_DB = config.get_data_dir() / 'mapped_farms.sqlite3'
FORECAST_URL = 'https://api.open-meteo.com/v1/forecast'


def _session(session_id: str) -> str:
    try:
        value = uuid.UUID(session_id)
        if value.version != 4:
            raise ValueError('Requires UUID v4')
        return str(value)
    except (ValueError, AttributeError) as exc:
        raise ValueError('Missing or invalid anonymous farm session. Refresh and try again.') from exc


class FarmNotFound(ValueError):
    """This farm is not on the server. The browser may still hold a copy to put back."""


SCHEMA = (
    '''CREATE TABLE IF NOT EXISTS mapped_farms (
        id TEXT PRIMARY KEY, session_id TEXT NOT NULL,
        name TEXT NOT NULL, coordinates TEXT NOT NULL,
        hectares DOUBLE PRECISION NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        planner_session_id TEXT, latitude DOUBLE PRECISION, longitude DOUBLE PRECISION,
        has_boundary INTEGER NOT NULL DEFAULT 1
    )''',
    'CREATE INDEX IF NOT EXISTS farms_owner ON mapped_farms(session_id)',
    # Earlier answers of a farm, kept so that deleting the farm removes them too.
    'CREATE TABLE IF NOT EXISTS farm_planners (planner_session_id TEXT PRIMARY KEY, farm_id TEXT NOT NULL)',
)
UNIQUE_PLANNER = 'CREATE UNIQUE INDEX IF NOT EXISTS mapped_farms_planner ON mapped_farms(planner_session_id)'
COLUMNS = 'id,name,coordinates,hectares,planner_session_id,latitude,longitude,has_boundary'


def _migrate(conn):
    """Bring SQLite files made by earlier versions up to date, keeping every farm."""
    columns = {row[1] for row in conn.execute('PRAGMA table_info(mapped_farms)')}
    for name, kind in (('planner_session_id', 'TEXT'), ('latitude', 'REAL'), ('longitude', 'REAL'), ('has_boundary', 'INTEGER NOT NULL DEFAULT 1')):
        if name not in columns:
            conn.execute(f'ALTER TABLE mapped_farms ADD COLUMN {name} {kind}')
    for (farm_id,) in conn.execute("SELECT id FROM mapped_farms WHERE planner_session_id IS NULL OR planner_session_id = ''").fetchall():
        conn.execute('UPDATE mapped_farms SET planner_session_id=? WHERE id=?', (str(uuid.uuid4()), farm_id))
    # Farms with a drawn boundary predate farms with a point location.
    for farm_id, raw in conn.execute('SELECT id, coordinates FROM mapped_farms WHERE latitude IS NULL OR longitude IS NULL').fetchall():
        try:
            points = json.loads(raw)
            lon = sum(point[0] for point in points) / len(points)
            lat = sum(point[1] for point in points) / len(points)
        except (TypeError, ValueError, IndexError, ZeroDivisionError):
            continue  # A damaged boundary stays unavailable instead of getting an invented location.
        conn.execute('UPDATE mapped_farms SET latitude=?, longitude=?, has_boundary=1 WHERE id=?', (lat, lon, farm_id))
    conn.execute(UNIQUE_PLANNER)


def _db():
    return storage.connect(FARM_DB, SCHEMA + ((UNIQUE_PLANNER,) if storage.database_url() else ()), _migrate)


def polygon_hectares(points: list[list[float]]) -> float:
    """Small-parcel local projection; points are [longitude, latitude] GeoJSON order."""
    if not 3 <= len(points) <= 80:
        raise ValueError('Mark at least three corners and at most 80 corners.')
    coords = []
    for p in points:
        if not isinstance(p, (list, tuple)) or len(p) != 2:
            raise ValueError('Each corner must contain longitude and latitude.')
        x, y = p
        if isinstance(x, bool) or isinstance(y, bool) or not isinstance(x, (int, float)) or not isinstance(y, (int, float)) or not isfinite(x) or not isfinite(y) or not -180 <= x <= 180 or not -90 <= y <= 90:
            raise ValueError('One or more farm corners have invalid coordinates.')
        coords.append((float(x), float(y)))
    if len(set(coords)) < 3:
        raise ValueError('Farm needs three distinct corners.')
    if coords[0] == coords[-1]:
        coords.pop()  # accept already-closed polygon
    if len(coords) < 3:
        raise ValueError('Farm needs three distinct corners.')
    lon0 = sum(x for x, _ in coords) / len(coords)
    lat0 = sum(y for _, y in coords) / len(coords)
    if max(abs(x - lon0) for x, _ in coords) > 0.15 or max(abs(y - lat0) for _, y in coords) > 0.15:
        raise ValueError('Farm corners are too far apart. Zoom closer and check the points.')
    r = 6371008.8
    flat = [(r * radians(x - lon0) * cos(radians(lat0)), r * radians(y - lat0)) for x, y in coords]
    def cross(a,b,c):
        return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
    def intersect(a,b,c,d):
        return cross(a,b,c)*cross(a,b,d) < 0 and cross(c,d,a)*cross(c,d,b) < 0
    # Reject self-crossing polygons, which otherwise produce misleading areas.
    n = len(flat)
    for i in range(n):
        for j in range(i+1, n):
            if j == i+1 or (i == 0 and j == n-1):
                continue
            if intersect(flat[i],flat[(i+1)%n],flat[j],flat[(j+1)%n]):
                raise ValueError('Farm boundary crosses itself. Move or remove a corner.')
    area = abs(sum(flat[i][0]*flat[(i+1)%n][1]-flat[(i+1)%n][0]*flat[i][1] for i in range(n))) / 2 / 10000
    if area < .00005 or area > 10000:
        raise ValueError('Farm area seems implausible; check your boundary points.')
    return round(area, 4)


def _farm_public(row):
    farm_id, name, coordinates, hectares, planner_id, latitude, longitude, has_boundary = row
    status, last_crop = 'not_started', None
    try:
        record = farm_profile.get(planner_id)
        status = 'ready' if record['completed'] else 'draft'
        history = (record.get('farmProfile') or {}).get('history') or []
        if history:
            crop_id = history[0].get('crop')
            last_crop = (farm_profile.CROP_BY_ID.get(crop_id) or {}).get('name',crop_id)
    except farm_profile.FarmProfileError:
        pass
    return {'id':farm_id,'name':name,'coordinates':json.loads(coordinates),
            'areaHectares':hectares if has_boundary else None,'plannerSessionId':planner_id,
            'latitude':latitude,'longitude':longitude,'hasBoundary':bool(has_boundary),
            'profileStatus':status,'lastCropName':last_crop}


def list_farms(session_id: str):
    token = _session(session_id)
    with _db() as conn:
        rows = conn.execute('SELECT id, name, coordinates, hectares, planner_session_id, latitude, longitude, has_boundary FROM mapped_farms WHERE session_id = ? ORDER BY created_at DESC, id DESC', (token,)).fetchall()
    return {'farms': [_farm_public(row) for row in rows]}


def _point(latitude, longitude):
    if isinstance(latitude, bool) or isinstance(longitude, bool) or not isinstance(latitude, (int, float)) or not isinstance(longitude, (int, float)) or not isfinite(latitude) or not isfinite(longitude) or not -90 <= latitude <= 90 or not -180 <= longitude <= 180:
        raise ValueError('Choose a valid farm location.')
    return float(latitude), float(longitude)


def add_farm(session_id: str, name: str, points: list[list[float]] | None = None, latitude=None, longitude=None, existing_planner_session_id: str | None = None):
    token = _session(session_id)
    label = name.strip()
    if not 1 <= len(label) <= 60:
        raise ValueError('Enter a short farm name (1–60 characters).')
    has_boundary = bool(points)
    if has_boundary:
        hectares = polygon_hectares(points)
        latitude = sum(point[1] for point in points)/len(points)
        longitude = sum(point[0] for point in points)/len(points)
    else:
        hectares = 0
    latitude, longitude = _point(latitude, longitude)
    farm_id = str(uuid.uuid4())
    planner_id = str(uuid.uuid4())
    if existing_planner_session_id:
        if not farm_profile.valid_session_id(existing_planner_session_id):
            raise ValueError('Invalid existing farm planner ID.')
        old = farm_profile.get(existing_planner_session_id)
        center = old['context']['location']
        if abs(center['latitude']-latitude)>0.025 or abs(center['longitude']-longitude)>0.025:
            raise ValueError('Saved planting plan location does not match this boundary. Save the correct farm area instead.')
        with _db() as conn:
            if conn.execute('SELECT id FROM mapped_farms WHERE planner_session_id=?',(existing_planner_session_id,)).fetchone():
                raise ValueError('This planting plan already belongs to a mapped farm.')
        planner_id = existing_planner_session_id
    with _db() as conn:
        conn.execute('INSERT INTO mapped_farms (id, session_id, name, coordinates, hectares, planner_session_id, latitude, longitude, has_boundary) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', (farm_id,token,label,json.dumps(points or []),hectares,planner_id,latitude,longitude,int(has_boundary)))
    with _db() as conn:
        row=conn.execute('SELECT id,name,coordinates,hectares,planner_session_id,latitude,longitude,has_boundary FROM mapped_farms WHERE id=?',(farm_id,)).fetchone()
    return _farm_public(row)


def link_planner(session_id: str, farm_id: str, planner_id: str):
    """Explicitly reassign one owned mapped farm to a newly created planner.

    Older answers are kept, so an accidental change does not destroy them, and are
    removed when the farm is deleted. This is an anonymous demo, not
    multi-user authentication. The link requires a real planner and close location.
    """
    token = _session(session_id)
    if not farm_profile.valid_session_id(planner_id):
        raise ValueError('Invalid planner ID.')
    with _db() as conn:
        row = conn.execute('SELECT id,name,coordinates,hectares,planner_session_id,latitude,longitude,has_boundary FROM mapped_farms WHERE id=? AND session_id=?',(farm_id,token)).fetchone()
        if not row:
            raise FarmNotFound('Farm not found in this browser session.')
        if row[4] == planner_id:
            return _farm_public(row)
        context = farm_profile.get(planner_id)['context']['location']
        lon, lat = row[6], row[5]
        if abs(context['latitude']-lat) > 0.035 or abs(context['longitude']-lon) > 0.035:
            raise ValueError('Planner location does not match this farm. Choose the correct farm before linking.')
        used = conn.execute('SELECT id FROM mapped_farms WHERE planner_session_id=?',(planner_id,)).fetchone()
        if used:
            raise ValueError('This planting plan already belongs to another mapped farm.')
        conn.execute('INSERT INTO farm_planners (planner_session_id, farm_id) VALUES (?, ?) ON CONFLICT(planner_session_id) DO NOTHING', (row[4], farm_id))
        conn.execute('UPDATE mapped_farms SET planner_session_id=? WHERE id=? AND session_id=?',(planner_id,farm_id,token))
        updated = conn.execute('SELECT id,name,coordinates,hectares,planner_session_id,latitude,longitude,has_boundary FROM mapped_farms WHERE id=?',(farm_id,)).fetchone()
    return _farm_public(updated)


def remove_farm(session_id: str, farm_id: str):
    """Delete the farm, its boundary, its answers (earlier ones too) and its plans."""
    token = _session(session_id)
    try: uuid.UUID(farm_id)
    except ValueError as exc: raise ValueError('Invalid farm identifier.') from exc
    with _db() as conn:
        row = conn.execute('SELECT planner_session_id FROM mapped_farms WHERE id=? AND session_id=?', (farm_id, token)).fetchone()
        if not row:
            raise FarmNotFound('Farm not found in this browser session.')
        planners = [row[0]] + [p for (p,) in conn.execute('SELECT planner_session_id FROM farm_planners WHERE farm_id=?', (farm_id,)).fetchall()]
    # Answers and plans go first: if this stops halfway, the farm is still listed and can be deleted again.
    for planner in planners:
        farm_profile.delete(planner)
    with _db() as conn:
        conn.execute('DELETE FROM farm_planners WHERE farm_id=?', (farm_id,))
        conn.execute('DELETE FROM mapped_farms WHERE id=? AND session_id=?', (farm_id, token))
    return {'deleted':True}


def remove_everything(session_id: str, planner_ids: list[str]):
    """Delete every farm of this browser, and plans that were never tied to a farm."""
    token = _session(session_id)
    with _db() as conn:
        farms = [f for (f,) in conn.execute('SELECT id FROM mapped_farms WHERE session_id=?', (token,)).fetchall()]
    for farm_id in farms:
        remove_farm(token, farm_id)
    with _db() as conn:
        taken = {p for p in planner_ids if conn.execute('SELECT 1 FROM mapped_farms WHERE planner_session_id=?', (p,)).fetchone()}
    for planner in planner_ids:
        if planner not in taken and farm_profile.valid_session_id(planner):
            farm_profile.delete(planner)
    return {'deleted': len(farms)}


def restore_farms(session_id: str, farms: list[dict]):
    """Put farms back from the browser's copy after the server lost them. Never replaces a farm."""
    token = _session(session_id)
    for farm in farms:
        farm_id, planner = _session(farm['id']), _session(farm['plannerSessionId'])
        label = farm['name'].strip()
        if not 1 <= len(label) <= 60:
            raise ValueError('Enter a short farm name (1–60 characters).')
        points = farm.get('coordinates') or []
        hectares = polygon_hectares(points) if points else 0
        latitude, longitude = _point(farm['latitude'], farm['longitude'])
        with _db() as conn:
            conn.execute('INSERT INTO mapped_farms (id, session_id, name, coordinates, hectares, planner_session_id, latitude, longitude, has_boundary) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING',
                         (farm_id, token, label, json.dumps(points), hectares, planner, latitude, longitude, int(bool(points))))
    return list_farms(token)


def update_boundary(session_id: str, farm_id: str, points: list[list[float]]):
    token = _session(session_id)
    hectares = polygon_hectares(points)
    latitude = sum(point[1] for point in points)/len(points)
    longitude = sum(point[0] for point in points)/len(points)
    with _db() as conn:
        row = conn.execute('SELECT id FROM mapped_farms WHERE id=? AND session_id=?', (farm_id, token)).fetchone()
        if not row:
            raise FarmNotFound('Farm not found in this browser session.')
        conn.execute('UPDATE mapped_farms SET coordinates=?, hectares=?, latitude=?, longitude=?, has_boundary=1 WHERE id=? AND session_id=?',
                     (json.dumps(points), hectares, latitude, longitude, farm_id, token))
        updated = conn.execute('SELECT id,name,coordinates,hectares,planner_session_id,latitude,longitude,has_boundary FROM mapped_farms WHERE id=?', (farm_id,)).fetchone()
    return _farm_public(updated)


def farm_summary(session_id: str, farm_id: str):
    token = _session(session_id)
    with _db() as conn:
        row = conn.execute('SELECT id,name,coordinates,hectares,planner_session_id,latitude,longitude,has_boundary FROM mapped_farms WHERE id=? AND session_id=?', (farm_id, token)).fetchone()
    if not row:
        raise FarmNotFound('Farm not found in this browser session.')
    farm = _farm_public(row)
    profile_summary = None
    plan_summary = None
    try:
        record = farm_profile.get(farm['plannerSessionId'])
        profile = record.get('farmProfile') or {}
        crop_name = lambda crop: (farm_profile.CROP_BY_ID.get(crop) or {}).get('name', crop) if crop else None
        profile_summary = {
            'completed': record['completed'],
            'updatedAt': record['updatedAt'],
            'selectedCrops': record['context'].get('selectedCrops', []),
            'lastCropName': crop_name((profile.get('history') or [{}])[0].get('crop')),
            'currentCropName': crop_name((profile.get('currentCrop') or {}).get('crop')),
            'currentState': profile.get('currentState'),
            'soilType': (profile.get('soil') or {}).get('type'),
            'water': profile.get('water'),
        }
        if record['completed']:
            from backend import plan_store
            report = plan_store.get_plan(record)
            if report and report.get('options'):
                selected = plan_store.chosen_option(report)
                plan_summary = {'name': selected.get('name'), 'seasonCount': len(selected.get('seasons') or [])}
    except farm_profile.FarmProfileError:
        pass
    return {'farm': farm, 'profile': profile_summary, 'plan': plan_summary}


def _valid_num(v):
    if v is None or isinstance(v, bool) or not isinstance(v,(int,float)) or not isfinite(v): return None
    return round(float(v), 1)


def _advisory(days):
    if not days: return {'title':'Forecast unavailable','message':'Check the local weather bulletin and field conditions before deciding about water.','level':'info','evidence':'No forecast available; no soil-moisture measurement.'}
    first = days[:3]
    totals = [x['rainMm'] for x in first]
    if all(v is not None for v in totals):
        amount = sum(totals)
        if amount >= 45:
            return {'title':'Rainfall worth preparing for','message':'A wet period is forecast. Check field drainage and protect exposed soil.','level':'caution','evidence':f'{amount:.1f} mm total rainfall forecast over 3 days. Soil moisture not measured.'}
        if amount < 4:
            return {'title':'Little rain in the short-term forecast','message':'Check the soil near the roots and watch crops for wilting. Do not irrigate from this forecast alone.','level':'caution','evidence':f'{amount:.1f} mm total rainfall forecast over 3 days. Soil moisture not measured.'}
        return {'title':'Rain possible in the coming days','message':'Check field moisture and the latest forecast before deciding whether to water.','level':'info','evidence':f'{amount:.1f} mm total rainfall forecast over 3 days. Soil moisture not measured.'}
    return {'title':'Weather data is incomplete','message':'Check the soil and your local forecast before watering.','level':'info','evidence':'Not all upcoming rainfall totals are available.'}


async def get_weather(lat: float, lon: float):
    if not all(isfinite(x) for x in (lat,lon)) or not -90 <= lat <= 90 or not -180 <= lon <= 180:
        raise ValueError('Invalid coordinates.')
    # Backend-only provider access; forecast data has a short expiration window.
    key = f'forecast-v2:{round(lat,3):.3f}:{round(lon,3):.3f}'
    hit = services.read_cache(key)
    if hit is not None:
        return hit
    raw = await services.request_json(FORECAST_URL, {
        'latitude':lat, 'longitude':lon,
        'current':'temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,surface_pressure',
        'daily':'temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,weather_code',
        'forecast_days':7, 'timezone':'auto'
    },timeout=17)
    if raw.get('error'):
        raise services.ProviderUnavailable(str(raw.get('reason') or 'Weather forecast unavailable.'))
    current, daily = raw.get('current'),raw.get('daily')
    if not isinstance(current,dict) or not isinstance(daily,dict) or not isinstance(daily.get('time'),list) or len(daily['time'])<1:
        raise services.ProviderUnavailable('Forecast provider sent incomplete data. No fallback values were invented.')
    def series(field,i):
        v=daily.get(field)
        return _valid_num(v[i]) if isinstance(v,list) and len(v)>i else None
    days = []
    for i,t in enumerate(daily['time'][:7]):
        if not isinstance(t,str): continue
        days.append({'date':t,'highC':series('temperature_2m_max',i),'lowC':series('temperature_2m_min',i),
                     'rainMm':series('precipitation_sum',i),'rainProbability':series('precipitation_probability_max',i),
                     'weatherCode':series('weather_code',i)})
    if not days:
        raise services.ProviderUnavailable('Forecast provider returned no usable dates.')
    response = {'source':'Open-Meteo weather forecast (not NASA observations)', 'updatedAt':current.get('time'),
                'timezone':raw.get('timezone'),'current':{'temperatureC':_valid_num(current.get('temperature_2m')),
                'humidity':_valid_num(current.get('relative_humidity_2m')),'precipitationMm':_valid_num(current.get('precipitation')),
                'weatherCode':_valid_num(current.get('weather_code')),'windKmh':_valid_num(current.get('wind_speed_10m')),'pressureHpa':_valid_num(current.get('surface_pressure'))},'days':days,'advisory':_advisory(days),
                'soilMoisture':{'status':'not_integrated','description':'NASA SMAP soil moisture is not yet connected. Regional estimates cannot verify moisture in an individual plot.'},
                'caveat':'Model forecast for the vicinity. It does not measure crop stress or determine irrigation needs on your farm.'}
    services.write_cache(key,response,900)
    return response
