"""Verified Ghana market-price ingestion. Never invents observations or unit conversions.

Only values with a recognized GHS currency, numeric price, crop, market,
observation date and original unit are accepted. An unsupported source format
is reported explicitly. Remote access is server-side and limited to official URL.
"""
from __future__ import annotations

import csv
from datetime import date, datetime, timezone
from io import StringIO
import re
import time

import httpx
from backend import config, ministry_prices, storage

DB = config.get_data_dir() / 'ghana_market_prices.sqlite3'
BUNDLED = config.ROOT / 'data' / 'prices' / 'official.csv'
MOFA_URL = 'https://srid.mofa.gov.gh/sites/default/files/uploaded_resources/Commodity%20prices%20_04.11.25.csv'
MOFA_SOURCE = 'Ghana Ministry of Food and Agriculture — SRID'
MOFA_DOCUMENT_DATE = '2025-11-04'  # Date published in this specific official filename.
UNIT_NOTICE = 'The Ministry\'s file does not say what amount each price is for. We read it as 1 kg, because that agrees with the Ministry\'s yearbook. Always ask buyers for today\'s price.'
ATTEMPT_TTL = 7 * 86400
MAX_BYTES = 3_000_000

ALIASES = {
    'crop': {'commodity', 'commodities', 'crop', 'item', 'product', 'produce'},
    'market': {'market', 'market_name', 'market_location', 'location', 'town'},
    'price': {'price', 'price_ghs', 'price_ghc', 'price_gh₵', 'average_price', 'avg_price', 'retail_price', 'wholesale_price', 'price_gh₵/kg'},
    'unit': {'unit', 'measurement_unit', 'measure', 'units', 'quantity_unit'},
    'date': {'date', 'observation_date', 'price_date', 'survey_date', 'period', 'month'},
    'type': {'price_type', 'market_type', 'sale_type', 'type', 'price_category'},
    'currency': {'currency', 'currency_code'},
}


SCHEMA = (
    'CREATE TABLE IF NOT EXISTS price_observations (source TEXT, crop TEXT, market TEXT, observed TEXT, price DOUBLE PRECISION, unit TEXT, price_type TEXT, currency TEXT, fetched TEXT, PRIMARY KEY(source,crop,market,observed,unit,price_type))',
    'CREATE TABLE IF NOT EXISTS market_meta (key TEXT PRIMARY KEY, value TEXT)',
)
SET_META = 'INSERT INTO market_meta (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value'


def _db():
    return storage.connect(DB, SCHEMA)


def _slug(v):
    return re.sub(r'[^a-z0-9]+', '_', str(v).strip().casefold()).strip('_')


def _to_date(value):
    if not value: return None
    raw = str(value).strip()
    for spec in ('%Y-%m-%d','%d/%m/%Y','%d-%m-%Y','%m/%d/%Y','%Y/%m/%d','%b %Y','%B %Y'):
        try: return datetime.strptime(raw, spec).date().isoformat()
        except ValueError: pass
    return None


def _num(v):
    raw = str(v or '').replace(',', '').replace('GH₵', '').replace('GHS', '').replace('GH¢','').strip()
    try:
        n = float(raw)
        if 0 < n <= 1_000_000 and n != float('inf') and n == n: return round(n, 4)
    except ValueError: pass
    return None


def _field(row, name):
    for k, v in row.items():
        if _slug(k) in {_slug(x) for x in ALIASES[name]}: return v
    return None


def normalize_rows(content: str, *, source=MOFA_SOURCE, document_date=MOFA_DOCUMENT_DATE):
    """Parse source CSV into comparable, source-attributed records.

    Unrecognized/wide/pivot formats deliberately fail rather than mislabel
    market or currency. No kg conversions guessed for bags, bunches, etc.
    """
    content = content.lstrip('\ufeff').strip()
    if not content: raise ValueError('The market-price CSV is empty.')
    if ministry_prices.is_ministry_file(content):
        found = ministry_prices.read(content)
        if not found: raise ValueError('No verifiable market-price rows found in the Ministry file.')
        return found
    try:
        dialect = csv.Sniffer().sniff(content[:6000], delimiters=',;\t')
    except csv.Error:
        dialect = csv.excel
    reader = csv.DictReader(StringIO(content), dialect=dialect)
    if not reader.fieldnames: raise ValueError('The market-price CSV has no column headings.')
    header = {_slug(k) for k in reader.fieldnames if k}
    essentials = ('crop','market','price')
    if not all(header.intersection({_slug(v) for v in ALIASES[k]}) for k in essentials):
        raise ValueError('The published CSV has an unsupported column layout. Use the manual importer after inspecting the real source columns; no prices were guessed.')
    items = []
    excluded = 0
    for row in reader:
        if not isinstance(row, dict): continue
        crop = str(_field(row,'crop') or '').strip()
        market = str(_field(row,'market') or '').strip()
        value = _num(_field(row,'price'))
        unit = str(_field(row,'unit') or '').strip()
        kind = str(_field(row,'type') or '').strip().lower()
        currency = str(_field(row,'currency') or 'GHS').strip().upper()
        observed = _to_date(_field(row,'date')) or document_date
        # Never silently infer a kg conversion, or price type.
        if not crop or not market or value is None or not unit or not observed or currency not in ('GHS','GH₵','GHC'):
            excluded += 1
            continue
        if kind not in ('retail','wholesale','farmgate'):
            kind = 'unspecified'
        items.append({'source': source, 'crop':crop, 'market':market, 'observed':observed,
                      'price':value,'unit':unit, 'priceType':kind,'currency':'GHS'})
    if not items:
        raise ValueError(f'No verifiable market-price rows found ({excluded} rows were incomplete or unsuitable). Original units and market names are required.')
    return items


def import_csv(contents: str, *, document_date=MOFA_DOCUMENT_DATE, source=MOFA_SOURCE):
    return _save(normalize_rows(contents, document_date=document_date, source=source))


def _save(rows):
    fetched = datetime.now(timezone.utc).isoformat()
    # Many rows per statement, because a hosted database is far away.
    with _db() as db:
        for start in range(0, len(rows), 100):
            part = rows[start:start + 100]
            values = [v for r in part for v in (r['source'],r['crop'],r['market'],r['observed'],r['price'],r['unit'],r['priceType'],r['currency'],fetched)]
            db.execute('INSERT INTO price_observations (source,crop,market,observed,price,unit,price_type,currency,fetched) VALUES '
                + ','.join(['(?,?,?,?,?,?,?,?,?)'] * len(part)) +
                ' ON CONFLICT(source,crop,market,observed,unit,price_type) DO UPDATE SET price=excluded.price, currency=excluded.currency, fetched=excluded.fetched', values)
        db.execute(SET_META,('last_success',fetched))
        db.execute(SET_META,('last_row_count',str(len(rows))))
    return {'imported':len(rows),'source':rows[0]['source'],'fetchedAt':fetched}


def load_bundled():
    """Fill an empty store from the copy of the Ministry's prices that ships with the app."""
    with BUNDLED.open(encoding='utf-8', newline='') as file:
        return _save([{'source': ministry_prices.SOURCE, 'crop': r['crop'], 'market': r['market'], 'observed': r['date'],
                       'price': float(r['price_ghs']), 'unit': r['unit'], 'priceType': r['price_type'], 'currency': 'GHS'}
                      for r in csv.DictReader(file)])


def has_any_prices():
    with _db() as db:
        return db.execute('SELECT 1 FROM price_observations LIMIT 1').fetchone() is not None


def get_prices(crop='', market='', limit=80):
    limit = min(max(int(limit),1),150)
    filters = []
    params=[]
    if crop:
        filters.append('lower(crop) LIKE ?');params.append('%'+crop.strip().lower()[:60]+'%')
    if market:
        filters.append('lower(market) LIKE ?');params.append('%'+market.strip().lower()[:60]+'%')
    where = ' WHERE '+ ' AND '.join(filters) if filters else ''
    with _db() as db:
        rows=db.execute('SELECT source,crop,market,observed,price,unit,price_type,currency,fetched FROM price_observations'+where+' ORDER BY observed DESC, market, crop LIMIT ?', (*params,limit)).fetchall()
        metadata=dict(db.execute('SELECT key,value FROM market_meta').fetchall())
    today=date.today()
    records=[{'source':s,'crop':c,'market':m,'observedAt':o,'price':p,'unit':u,'priceType':t,
              'currency':k,'retrievedAt':f,'daysOld':(today-date.fromisoformat(o)).days,
              'stale':(today-date.fromisoformat(o)).days>30} for s,c,m,o,p,u,t,k,f in rows]
    return {'status':'available' if records else 'unavailable','records':records,'lastImportedAt':metadata.get('last_success'),
            'sourcePage':'https://srid.mofa.gov.gh/node/18',
            'notice':UNIT_NOTICE if any(r['source']==ministry_prices.SOURCE for r in records) else 'Published observations are historical. Market prices differ from farmgate prices. Values retain their original units; no bag-to-kg conversion or profit estimate is assumed.',
            'setup':'If this service cannot reach MoFA, download their official CSV and run python tools/import_mofa_prices.py path/to/official.csv.'}


async def refresh_official(force=False):
    now = time.time()
    with _db() as db:
        meta = dict(db.execute('SELECT key,value FROM market_meta').fetchall())
        last = float(meta.get('last_attempt', '0'))
        if not force and now-last<ATTEMPT_TTL:
            return {'status':'not_due','lastAttempt':meta.get('last_attempt_iso'),**get_prices(limit=1)}
        db.execute(SET_META,('last_attempt',str(now)))
        db.execute(SET_META,('last_attempt_iso',datetime.now(timezone.utc).isoformat()))
    try:
        async with httpx.AsyncClient(timeout=8,follow_redirects=True) as client:
            r=await client.get(MOFA_URL, headers={'User-Agent':'Agronex Ghana smallholder demo (educational)'})
            r.raise_for_status()
            if len(r.content)>MAX_BYTES: raise ValueError('Market-price file exceeds demo download size limit.')
            if b'<html' in r.content[:600].lower(): raise ValueError('MoFA returned a web page instead of a price CSV.')
            try: contents=r.content.decode('utf-8-sig')
            except UnicodeDecodeError: contents=r.content.decode('cp1252')
            result=import_csv(contents)
            return {'status':'imported', **result}
    except (httpx.HTTPError, ValueError, UnicodeDecodeError) as exc:
        return {'status':'source_unavailable','error':str(exc),
                'message':'MoFA market data could not be imported. Previously verified observations, if any, remain available. No prices were generated.'}


def find_verified_price(crop_label, market, observed, price_type):
    """Lookup a chosen source record without limiting the universe to 150 results."""
    with _db() as db:
        record=db.execute('SELECT source,crop,market,observed,price,unit,price_type,currency,fetched FROM price_observations WHERE lower(crop)=lower(?) AND lower(market)=lower(?) AND observed=? AND price_type=? ORDER BY fetched DESC LIMIT 1',
                          (crop_label,market,observed,price_type)).fetchone()
    if not record:return None
    source,crop,name,datevalue,price,unit,kind,currency,fetched=record
    return {'source':source,'crop':crop,'market':name,'observedAt':datevalue,
            'price':price,'unit':unit,'priceType':kind,'currency':currency,'retrievedAt':fetched,
            'daysOld':(date.today()-date.fromisoformat(datevalue)).days,
            'stale':(date.today()-date.fromisoformat(datevalue)).days>30}
