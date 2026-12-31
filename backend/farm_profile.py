"""Stage 4 only: persisted farm-intake context, drafts, and final validation.

No rotation plan or synthetic climate/crop data are produced here. A session ID
is a bearer identifier in this account-free local prototype.
"""
import copy
import hashlib
import json
import math
from datetime import datetime, timezone
from uuid import UUID

from backend import crops, config, storage

DB_PATH = config.get_data_dir() / 'farm_profiles.sqlite3'
CROP_BY_ID = {c['id']: c for c in crops.CATALOG['crops']}

HARVESTED = {'this_season', 'last_season', '2_seasons_ago', 'over_a_year_ago'}
GOALS = {'income', 'household', 'soil', 'balanced'}
FALLOW = {'full_season', 'short_cover_crop', 'no_fallow'}
INTERCROP = {'yes', 'no'}
SOIL = {'sandy', 'loam', 'clay'}
DRAINAGE = {'fast', 'normal', 'waterlogged'}
WATER = {'rain_only', 'some_irrigation', 'full_irrigation'}
PESTS = {'nematodes', 'wilt', 'stem_borer', 'striga', 'heavy_weeds', 'none'}
FERTILIZER = {'chemical', 'manure', 'both', 'neither'}
LABOUR = {'hand_tools', 'animal_traction', 'tractor'}
MARKET = {'local_market', 'farm_buyers', 'cooperative', 'do_not_sell'}
STORAGE = {'yes', 'no', 'some'}
SLOPE = {'flat', 'gentle', 'steep'}
RISK = {'safe', 'balanced', 'high'}
REASONS = {'no_market', 'no_seed', 'dislike', 'too_much_work'}
OPTIONALS = ('historyEarlier', 'intercropping', 'soil.type', 'soil.drainage',
             'water', 'irrigationMonths', 'pests', 'inputs.fertilizer',
             'inputs.manure', 'inputs.organicOnly', 'labour', 'market.channel', 'market.storage',
             'plot.size', 'plot.slope', 'risk')


class FarmProfileError(ValueError):
    pass


def valid_session_id(value):
    try:
        return str(UUID(value, version=4)) == value.lower()
    except (ValueError, AttributeError, TypeError):
        return False


SCHEMA = ('''CREATE TABLE IF NOT EXISTS farm_profiles (
        session_id TEXT PRIMARY KEY,
        context_json TEXT NOT NULL,
        profile_json TEXT,
        completed INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL)''',
    '''CREATE TABLE IF NOT EXISTS rotation_plans (
        session_id TEXT PRIMARY KEY, profile_updated_at TEXT NOT NULL,
        report_json TEXT NOT NULL, updated_at TEXT NOT NULL)''')


def db():
    # Profiles and plans share one store, so a farm can be deleted in one transaction.
    return storage.connect(DB_PATH, SCHEMA)


def profile_key(context, profile):
    """Fingerprint of the farm answers a plan was made from.

    A plan belongs to a farm only while this key matches. Unlike a timestamp, it
    survives a restore from the browser and an edit that is undone again.
    """
    if not profile:
        return None
    basis = {'location': context.get('location'), 'profile': profile,
             'seasons': [[s.get('id'), s.get('start_month'), s.get('end_month')]
                         for s in context.get('seasons', []) if isinstance(s, dict)]}
    raw = json.dumps(basis, sort_keys=True, separators=(',', ':')).encode()
    return hashlib.sha256(raw).hexdigest()[:24]


def get(session_id):
    if not valid_session_id(session_id):
        raise FarmProfileError('Invalid session ID. Please return to your crop selection.')
    with db() as con:
        row = con.execute('SELECT context_json, profile_json, completed, updated_at FROM farm_profiles WHERE session_id=?', (session_id,)).fetchone()
    if not row:
        raise FarmProfileError('No saved farm session found. Please select your crops again in Stage 3.')
    context, profile = json.loads(row[0]), json.loads(row[1]) if row[1] else None
    return {'sessionId': session_id, 'context': context, 'farmProfile': profile,
            'completed': bool(row[2]), 'updatedAt': row[3], 'profileKey': profile_key(context, profile)}


def delete(session_id):
    """Remove a farm's answers and its plan together."""
    if not valid_session_id(session_id):
        raise FarmProfileError('Invalid session ID.')
    with db() as con:
        con.execute('DELETE FROM rotation_plans WHERE session_id=?', (session_id,))
        con.execute('DELETE FROM farm_profiles WHERE session_id=?', (session_id,))


def create_context(session_id, location, selected_ids, seasons, climate_period, source):
    if not valid_session_id(session_id):
        raise FarmProfileError('Invalid session ID.')
    if not isinstance(selected_ids, list) or len(set(selected_ids)) < 2:
        raise FarmProfileError('Choose at least two different crops in Stage 3 before continuing.')
    if any(not isinstance(c, str) or c not in CROP_BY_ID for c in selected_ids):
        raise FarmProfileError('Crop selection contains a crop not found in the existing catalog.')
    if not isinstance(seasons, list) or not seasons:
        raise FarmProfileError('No growing seasons were detected for this location. Return to Climate.')
    context = {
        'location': {'latitude': location['latitude'], 'longitude': location['longitude']},
        'selectedCrops': sorted(set(selected_ids)),
        'seasons': [{'id': s['id'], 'label': s['label'], 'start_month': s['start_month'],
                     'end_month': s['end_month'], 'start_name': s['start_name'],
                     'end_name': s['end_name'], 'months': s['months'], 'length_days': s['length_days']}
                    for s in seasons],
        'climatePeriod': climate_period, 'climateSource': source,
    }
    now = datetime.now(timezone.utc).isoformat()
    with db() as con:
        # A saved intake must not be silently replaced with a new crop/location context.
        row = con.execute('SELECT context_json FROM farm_profiles WHERE session_id=?', (session_id,)).fetchone()
        if row:
            previous = json.loads(row[0])
            if previous['location'] != context['location'] or previous['seasons'] != context['seasons']:
                raise FarmProfileError('Your farm location or detected seasons changed. Start a new Farm Profile from Stage 3.')
            con.execute('UPDATE farm_profiles SET updated_at=? WHERE session_id=?', (now, session_id))
        else:
            con.execute('INSERT INTO farm_profiles(session_id,context_json,profile_json,completed,updated_at) VALUES (?,?,?,?,?)',
                        (session_id,json.dumps(context),None,0,now))
    return get(session_id)


def check_choice(value, choices, name, *, nullable=False):
    if value is None and nullable:
        return
    if not isinstance(value, str) or value not in choices:
        raise FarmProfileError(f'{name}: select one of the available choices.')


def crop_entry(value, label, allow_unknown=True):
    if not isinstance(value, dict):
        raise FarmProfileError(f'{label}: choose a crop or enter its name.')
    crop_id = value.get('crop')
    if not isinstance(crop_id, str) or not crop_id.strip() or len(crop_id) > 80:
        raise FarmProfileError(f'{label}: enter a valid crop name.')
    if value.get('isOther'):
        if not allow_unknown:
            raise FarmProfileError(f'{label}: use a crop from the list.')
        return {'crop': crop_id.strip(), 'family': 'unknown', 'isOther': True}
    if crop_id not in CROP_BY_ID:
        raise FarmProfileError(f'{label}: crop must be in the catalog or marked Other.')
    return {'crop': crop_id, 'family': CROP_BY_ID[crop_id]['family'], 'isOther': False}


def optional_value(value, choices, name):
    check_choice(value, choices, name, nullable=True)


def validate(profile, context, final=False):
    """Validate drafts too; require all Stage 4 mandatory fields on final save.

    Unknown values are explicit null; missing optional answers are normalized
    to null with paths in unknownFields. The client cannot forge crop family.
    """
    if not isinstance(profile, dict):
        raise FarmProfileError('Farm profile must be a JSON object.')
    p = copy.deepcopy(profile)
    state = p.get('lastCropState')
    check_choice(state, {'crop', 'none'}, 'Last crop', nullable=not final)
    history = p.get('history', [])
    if not isinstance(history, list) or len(history) > 3:
        raise FarmProfileError('Crop history must contain no more than three crops.')
    cleaned_history = []
    for i, item in enumerate(history):
        cleaned = crop_entry(item, f'Crop history {i+1}')
        harvested = item.get('harvested')
        check_choice(harvested, HARVESTED, f'Harvest period for crop {i+1}', nullable=(not final or i > 0))
        cleaned['harvested'] = harvested
        cleaned_history.append(cleaned)
    if state == 'none' and history:
        raise FarmProfileError('A new/empty plot cannot also have a last crop.')
    if final and state == 'crop' and (not history or not history[0]['harvested']):
        raise FarmProfileError('Choose the last crop and when it was harvested.')
    if state != 'crop' and history:
        raise FarmProfileError('Confirm the last crop choice before entering crop history.')
    p['history'] = cleaned_history

    current = p.get('currentState')
    check_choice(current, {'empty', 'growing'}, 'Current plot state', nullable=not final)
    current_crop = p.get('currentCrop')
    if current == 'growing':
        if not current_crop and final:
            raise FarmProfileError('Select the crop currently growing and its expected harvest month.')
        if current_crop:
            cleaned = crop_entry(current_crop, 'Current crop')
            month = current_crop.get('expectedHarvestMonth')
            if month is not None and (type(month) is not int or not 1 <= month <= 12):
                raise FarmProfileError('Expected harvest month must be January through December.')
            if final and month is None:
                raise FarmProfileError('Choose an expected harvest month for the growing crop.')
            cleaned['expectedHarvestMonth'] = month
            p['currentCrop'] = cleaned
    elif current_crop is not None:
        raise FarmProfileError('Current crop is only allowed when the plot is growing a crop.')
    else:
        p['currentCrop'] = None

    season_ids = {s['id'] if isinstance(s, dict) and 'id' in s else s for s in context.get('seasons', [])}
    selected_season = p.get('startSeasonId')
    if selected_season is not None and (type(selected_season) is not int or selected_season not in season_ids):
        raise FarmProfileError('Start season must be one of the detected seasons from NASA climate data.')
    if final and selected_season is None:
        raise FarmProfileError('Select a growing season to start the plan.')

    goal = p.get('goal')
    check_choice(goal, GOALS, 'Main goal', nullable=not final)
    prefer = p.get('fallowPreference')
    check_choice(prefer, FALLOW, 'Fallow preference', nullable=not final)
    years = p.get('horizonYears')
    if years is not None and (type(years) is not int or years not in (2, 3, 4)):
        raise FarmProfileError('Plan length must be 2, 3, or 4 years.')
    if final and years is None:
        raise FarmProfileError('Choose a plan length of 2, 3, or 4 years.')
    p['fallowWarning'] = prefer == 'no_fallow'

    must = p.get('mustGrow', [])
    if not isinstance(must, list) or any(not isinstance(x,str) or x not in CROP_BY_ID for x in must) or len(must) != len(set(must)):
        raise FarmProfileError('Must-grow crops must be distinct crops from the catalog.')
    if final and len(must) < 2:
        raise FarmProfileError('Choose at least two crops you definitely want to grow.')
    p['mustGrow'] = must
    excluded = p.get('exclude')
    if excluded is not None:
        if not isinstance(excluded,list) or not all(isinstance(x,dict) for x in excluded):
            raise FarmProfileError('Excluded crops must be a list of crops and reasons.')
        seen = set()
        for x in excluded:
            if x.get('crop') not in CROP_BY_ID:
                raise FarmProfileError('Excluded crop must be from the crop catalog.')
            check_choice(x.get('reason'), REASONS, 'Reason for excluding crop')
            if x['crop'] in seen:
                raise FarmProfileError('The same crop cannot be excluded twice.')
            seen.add(x['crop'])
        if set(must) & seen:
            raise FarmProfileError('A crop cannot be in both “want to grow” and “do not want”. Remove the conflict.')
    p['exclude'] = excluded

    optional_value(p.get('intercropping'), INTERCROP, 'Intercropping')
    soil = p.get('soil') or {}
    if not isinstance(soil,dict): raise FarmProfileError('Soil must be an object.')
    optional_value(soil.get('type'),SOIL,'Soil type')
    optional_value(soil.get('drainage'),DRAINAGE,'Drainage')
    p['soil'] = {'type':soil.get('type'), 'drainage':soil.get('drainage')}
    optional_value(p.get('water'),WATER,'Water')
    p['water']=p.get('water')  # Keep draft's unknown water choice explicit; never assume irrigation.
    months = p.get('irrigationMonths')
    if months is not None and (not isinstance(months,list) or len(months)!=len(set(map(str,months))) or any(type(m) is not int or m<1 or m>12 for m in months)):
        raise FarmProfileError('Irrigation months must be month numbers 1 through 12, without duplicates.')
    if p.get('water') == 'rain_only':
        if months not in (None,[]): raise FarmProfileError('Rain-only plots cannot list irrigation months.')
        months=[]
    p['irrigationMonths']=months
    pests=p.get('pests')
    if pests is not None:
        if not isinstance(pests,list) or any(not isinstance(x,str) or x not in PESTS for x in pests) or len(pests)!=len(set(pests)):
            raise FarmProfileError('Select valid pests or choose Not sure.')
        if 'none' in pests and len(pests)>1:
            raise FarmProfileError('“No known pests” cannot be selected alongside pest problems.')
    p['pests']=pests
    inputs=p.get('inputs') or {}
    if not isinstance(inputs,dict): raise FarmProfileError('Soil inputs must be an object.')
    for key in ('fertilizer','manure','organicOnly'):
        if inputs.get(key) is not None and type(inputs.get(key)) is not bool:
            raise FarmProfileError('Soil input availability must be yes, no, or not sure.')
    p['inputs']={'fertilizer':inputs.get('fertilizer'), 'manure':inputs.get('manure'),
                 'organicOnly':inputs.get('organicOnly')}
    optional_value(p.get('labour'),LABOUR,'Labour and equipment')
    market=p.get('market') or {}
    if not isinstance(market,dict): raise FarmProfileError('Market must be an object.')
    optional_value(market.get('channel'),MARKET,'Market channel')
    optional_value(market.get('storage'),STORAGE,'Storage')
    p['market']={'channel':market.get('channel'),'storage':market.get('storage')}
    plot=p.get('plot') or {}
    if not isinstance(plot,dict): raise FarmProfileError('Plot must be an object.')
    size=plot.get('size')
    unit=plot.get('unit')
    if size is not None and (type(size) not in (float,int) or not math.isfinite(size) or size <= 0 or size > 1000000):
        raise FarmProfileError('Plot size must be a positive number.')
    if size is not None and unit not in ('acres','hectares'):
        raise FarmProfileError('Choose acres or hectares for plot size.')
    if size is None:unit=None
    optional_value(plot.get('slope'),SLOPE,'Slope')
    p['plot']={'size':size,'unit':unit,'slope':plot.get('slope')}
    optional_value(p.get('risk'),RISK,'Risk preference')
    p['unknownFields'] = [key for key,val in (
        ('historyEarlier', None if len(history)==1 else bool(history[1:])),
        ('exclude',p.get('exclude')),
        ('intercropping',p.get('intercropping')),
        ('soil.type',p['soil']['type']),('soil.drainage',p['soil']['drainage']),
        ('water',p.get('water')),
        ('irrigationMonths',p['irrigationMonths'] if p.get('water')=='rain_only' else p['irrigationMonths']),
        ('pests',p['pests']),('inputs.fertilizer',p['inputs']['fertilizer']),
        ('inputs.manure',p['inputs']['manure']),('inputs.organicOnly',p['inputs']['organicOnly']),('labour',p.get('labour')),
        ('market.channel',p['market']['channel']),('market.storage',p['market']['storage']),
        ('plot.size',p['plot']['size']),('plot.slope',p['plot']['slope']),('risk',p.get('risk')))
        if val is None]
    if p['water'] in (None,'rain_only') and p['water']=='rain_only':
        p['unknownFields']=[k for k in p['unknownFields'] if k != 'irrigationMonths']
    if final:
        if not state or not current or not goal or not prefer or not years:
            raise FarmProfileError('Complete the required Plot History and Goals questions first.')
    return p


def save(session_id, profile, finalize=False, context=None):
    try:
        row=get(session_id)
    except FarmProfileError:
        if context:
            rehydrate(session_id, context, profile, completed=finalize)
            return get(session_id)
        raise
    parsed=validate(profile,row['context'],final=finalize)
    # Reopening a completed farm must not invalidate its saved rotation plan.
    if parsed == row['farmProfile'] and bool(finalize) == row['completed']:
        return row
    now=datetime.now(timezone.utc).isoformat()
    with db() as con:
        con.execute('UPDATE farm_profiles SET profile_json=?, completed=?, updated_at=? WHERE session_id=?',
                    (json.dumps(parsed),int(finalize),now,session_id))
    return get(session_id)


def clean_context(context):
    """Accept a farm context from the browser only when every part checks out."""
    problem = FarmProfileError('This saved farm could not be restored because some of its details are not valid.')
    if not isinstance(context, dict):
        raise problem
    location, chosen, seasons = context.get('location'), context.get('selectedCrops'), context.get('seasons')
    if not isinstance(location, dict) or not isinstance(chosen, list) or not isinstance(seasons, list):
        raise problem
    lat, lon = location.get('latitude'), location.get('longitude')
    for value, limit in ((lat, 90), (lon, 180)):
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or abs(value) > limit:
            raise problem
    if not 2 <= len(chosen) <= len(CROP_BY_ID) or any(not isinstance(c, str) or c not in CROP_BY_ID for c in chosen):
        raise problem
    if not 1 <= len(seasons) <= 12:
        raise problem
    cleaned = []
    for s in seasons:
        if not isinstance(s, dict):
            raise problem
        numbers = [s.get(k) for k in ('id', 'start_month', 'end_month', 'length_days')]
        texts = [s.get(k) for k in ('label', 'start_name', 'end_name')]
        months = s.get('months')
        if any(type(n) is not int or not 0 <= n <= 366 for n in numbers) or any(not isinstance(x, str) or len(x) > 60 for x in texts):
            raise problem
        if not all(1 <= n <= 12 for n in numbers[1:3]) or not isinstance(months, list) or len(months) > 12 or any(type(m) is not int or not 1 <= m <= 12 for m in months):
            raise problem
        cleaned.append({k: s[k] for k in ('id', 'label', 'start_month', 'end_month', 'start_name', 'end_name', 'months', 'length_days')})
    return {'location': {'latitude': lat, 'longitude': lon}, 'selectedCrops': sorted(set(chosen)), 'seasons': cleaned,
            'climatePeriod': str(context.get('climatePeriod') or '')[:60],
            'climateSource': str(context.get('climateSource') or '')[:60]}


def _moment(value):
    try:
        moment = datetime.fromisoformat(value.replace('Z', '+00:00'))
    except (AttributeError, ValueError):
        return None
    return moment if moment.tzinfo else moment.replace(tzinfo=timezone.utc)


def rehydrate(session_id, context, profile=None, completed=False, updated_at=None):
    """Put a farm back from the browser's copy after the server lost its own.

    The server's record wins unless the browser's copy is newer. Invalid answers
    are refused, never stored as they came.
    """
    if not valid_session_id(session_id):
        raise FarmProfileError('Invalid session ID.')
    context = clean_context(context)
    parsed = validate(profile, context, final=bool(completed)) if profile else None
    if completed and not parsed:
        raise FarmProfileError('A finished farm needs its answers.')
    try:
        existing = get(session_id)
    except FarmProfileError:
        existing = None
    sent = _moment(updated_at)
    if existing and sent and sent <= _moment(existing['updatedAt']):
        return existing
    if existing and parsed is None:
        parsed, completed = existing['farmProfile'], existing['completed']
    now = datetime.now(timezone.utc).isoformat()
    if sent and sent <= _moment(now):
        now = updated_at  # keeps plans saved by earlier versions matched to these answers
    with db() as con:
        con.execute(
            '''INSERT INTO farm_profiles(session_id, context_json, profile_json, completed, updated_at)
               VALUES (?, ?, ?, ?, ?)
               ON CONFLICT(session_id) DO UPDATE SET
               context_json=excluded.context_json, profile_json=excluded.profile_json,
               completed=excluded.completed, updated_at=excluded.updated_at''',
            (session_id, json.dumps(context), json.dumps(parsed) if parsed else None, int(bool(completed)), now)
        )
    return get(session_id)
