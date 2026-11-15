"""Small-demo farm boundary storage and evidence-labelled short-term forecasts.

Climate, crop suitability, farm profiles, and rotation algorithms remain untouched.
"""
from __future__ import annotations

from math import cos, isfinite, radians, sin, sqrt
from pathlib import Path
import json
import sqlite3
import uuid

from backend import services

FARM_DB = Path(__file__).resolve().parents[1] / 'data' / 'mapped_farms.sqlite3'
FORECAST_URL = 'https://api.open-meteo.com/v1/forecast'


def _session(session_id: str) -> str:
    try:
        value = uuid.UUID(session_id)
        if value.version != 4:
            raise ValueError('Requires UUID v4')
        return str(value)
    except (ValueError, AttributeError) as exc:
        raise ValueError('Missing or invalid anonymous farm session. Refresh and try again.') from exc


def _db():
    FARM_DB.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(FARM_DB)
    conn.execute('''CREATE TABLE IF NOT EXISTS mapped_farms (
        id TEXT PRIMARY KEY, session_id TEXT NOT NULL,
        name TEXT NOT NULL, coordinates TEXT NOT NULL,
        hectares REAL NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )''')
    conn.execute('CREATE INDEX IF NOT EXISTS farms_owner ON mapped_farms(session_id)')
    return conn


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


def list_farms(session_id: str):
    token = _session(session_id)
    with _db() as conn:
        rows = conn.execute('SELECT id, name, coordinates, hectares FROM mapped_farms WHERE session_id = ? ORDER BY created_at DESC, id DESC', (token,)).fetchall()
    return {'farms': [{'id': row[0], 'name': row[1], 'coordinates': json.loads(row[2]), 'areaHectares': row[3]} for row in rows]}


def add_farm(session_id: str, name: str, points: list[list[float]]):
    token = _session(session_id)
    label = name.strip()
    if not 1 <= len(label) <= 60:
        raise ValueError('Enter a short farm name (1–60 characters).')
    hectares = polygon_hectares(points)
    farm_id = str(uuid.uuid4())
    with _db() as conn:
        conn.execute('INSERT INTO mapped_farms (id, session_id, name, coordinates, hectares) VALUES (?, ?, ?, ?, ?)', (farm_id,token,label,json.dumps(points),hectares))
    return {'id':farm_id,'name':label,'coordinates':points,'areaHectares':hectares}


def remove_farm(session_id: str, farm_id: str):
    token = _session(session_id)
    try: uuid.UUID(farm_id)
    except ValueError as exc: raise ValueError('Invalid farm identifier.') from exc
    with _db() as conn:
        cursor = conn.execute('DELETE FROM mapped_farms WHERE id = ? AND session_id = ?', (farm_id,token))
        if not cursor.rowcount:
            raise ValueError('Farm not found in this browser session.')
    return {'deleted':True}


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
    key = f'forecast-v1:{round(lat,3):.3f}:{round(lon,3):.3f}'
    hit = services.read_cache(key)
    if hit is not None:
        return hit
    raw = await services.request_json(FORECAST_URL, {
        'latitude':lat, 'longitude':lon,
        'current':'temperature_2m,relative_humidity_2m,precipitation,weather_code',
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
                'weatherCode':_valid_num(current.get('weather_code'))},'days':days,'advisory':_advisory(days),
                'soilMoisture':{'status':'not_integrated','description':'NASA SMAP soil moisture is not yet connected. Regional estimates cannot verify moisture in an individual plot.'},
                'caveat':'Model forecast for the vicinity. It does not measure crop stress or determine irrigation needs on your farm.'}
    services.write_cache(key,response,900)
    return response
