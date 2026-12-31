"""Khaya Translation v2 + TTS v2, server-only keys, bounded input and local cache.

English is the authoritative language for recommendations. Translation changes
presentation only; agricultural calculations and saved farm data are untouched.
"""
from __future__ import annotations
import asyncio
from contextvars import ContextVar
import hashlib
import logging
import os
from datetime import datetime, timezone

import httpx

from backend import config, services, storage

log = logging.getLogger('agronex.khaya')

TRANSLATION_URL='https://developer-api.khaya.ai/v2/translate'
SPEECH_URL='https://developer-api.khaya.ai/tts/v2/synthesize'
LANGUAGES={'en':'eng','tw':'twi','ga':'gaa','ee':'ewe','atw':'atw'}
SPEAKERS={'female','male_low','male_high'}
CACHE_TTL=30*24*3600
SPEECH_CACHE=config.get_data_dir()/'speech_cache'
COUNTER_DB=config.get_data_dir()/'khaya_quota.sqlite3'

class KhayaUnavailable(Exception):
    """A provider or quota failure for a request that cannot be fulfilled."""


def provider_code(lang:str)->str:
    if lang not in LANGUAGES: raise ValueError('Choose English, Asante Twi, Ga or Ewe.')
    return LANGUAGES[lang]


def _cache_key(prefix:str,*parts:str)->str:
    raw='|'.join(parts).encode('utf-8')
    return prefix+':'+hashlib.sha256(raw).hexdigest()


def _auth_headers()->dict[str,str]:
    key=config.khaya_key()
    if not key:
        log.warning('AGRONEX_KHAYA_SUBSCRIPTION_KEY is empty. Set it in .env, or in the Vercel project settings.')
        raise KhayaUnavailable('Voice and translation are not set up yet.')
    return {'Ocp-Apim-Subscription-Key':key,'Accept':'application/json'}


SCHEMA = (
    'CREATE TABLE IF NOT EXISTS khaya_usage (month TEXT PRIMARY KEY, count INTEGER NOT NULL)',
    'CREATE TABLE IF NOT EXISTS khaya_visitors (day TEXT NOT NULL, visitor TEXT NOT NULL, count INTEGER NOT NULL, PRIMARY KEY(day, visitor))',
)
VISITOR_DAILY_LIMIT = 30
# Set per request in main.py, from a one-way hash of the visitor's address.
visitor: ContextVar[str] = ContextVar('visitor', default='local')


def _charge_quota():
    """Count a paid request before it is made, for this month and for this visitor today."""
    maximum = config.khaya_monthly_limit()
    if not maximum:
        return
    now = datetime.now(timezone.utc)
    month, day = now.strftime('%Y-%m'), now.strftime('%Y-%m-%d')
    with storage.connect(COUNTER_DB, SCHEMA) as con:
        con.execute('DELETE FROM khaya_visitors WHERE day<?', (day,))
        con.execute('INSERT INTO khaya_visitors(day,visitor,count) VALUES(?,?,1) ON CONFLICT(day,visitor) DO UPDATE SET count=khaya_visitors.count+1', (day, visitor.get()))
        con.execute('INSERT INTO khaya_usage(month,count) VALUES(?,1) ON CONFLICT(month) DO UPDATE SET count=khaya_usage.count+1', (month,))
        mine = con.execute('SELECT count FROM khaya_visitors WHERE day=? AND visitor=?', (day, visitor.get())).fetchone()[0]
        total = con.execute('SELECT count FROM khaya_usage WHERE month=?', (month,)).fetchone()[0]
        # Raising rolls the counts back, so refused requests are not charged.
        if mine > VISITOR_DAILY_LIMIT:
            raise KhayaUnavailable('You have used voice and translation many times today. Please try again tomorrow.')
        if total > maximum:
            log.warning('Khaya monthly limit of %s reached', maximum)
            raise KhayaUnavailable('Voice and translation have reached this month\'s limit. Saved recordings still play.')


async def _request(url:str,data:dict,timeout:float=35)->httpx.Response:
    headers=_auth_headers()
    headers['Content-Type']='application/json'
    _charge_quota()
    try:
        async with httpx.AsyncClient(timeout=timeout,follow_redirects=False) as client:
            response=await client.post(url,json=data,headers=headers)
    except (httpx.TimeoutException,httpx.RequestError) as exc:
        raise KhayaUnavailable('Khaya could not be reached. Check your connection and try again.') from exc
    if response.status_code>=400:
        log.warning('Khaya answered %s: %s', response.status_code, 'check the key and the services enabled on the account' if response.status_code in (401,403) else 'request refused')
    if response.status_code in (401,403):
        raise KhayaUnavailable('This voice is not available right now.')
    if response.status_code==429:
        raise KhayaUnavailable('Voice and translation are busy. Please try again later.')
    if response.status_code>=400:
        raise KhayaUnavailable('This voice is not available right now.')
    return response


def _valid_text(value:str,max_length:int=1000):
    if not isinstance(value,str) or not value.strip() or len(value)>max_length:
        raise ValueError(f'Text must be 1–{max_length} characters.')
    if any(ord(ch)<32 and ch not in '\n\t' for ch in value):
        raise ValueError('Text contains unsupported control characters.')
    return value.strip()


async def translate(text:str,language:str)->dict:
    provider_code(language)
    text=_valid_text(text)
    if language=='en': return {'text':text,'translation':text,'language':language,'source':'original_english','cached':True,'reviewed':False}
    cache_key=_cache_key('khaya-t-v2','eng',language,text)
    cached=services.read_cache(cache_key)
    if cached is not None:
        return {'text':text,'translation':cached['translation'],'language':language,'source':'Khaya Translation API','cached':True,'reviewed':False}
    response=await _request(TRANSLATION_URL,{'in':text,'lang':f'eng-{provider_code(language)}'})
    try:
        result=response.json()
        # Khaya v2 OpenAPI specifies a JSON string, not {'translation': '...'}.
        translation=result if isinstance(result,str) else None
    except (ValueError,TypeError):
        translation=None
    if not translation or not translation.strip():
        raise KhayaUnavailable('Khaya returned no usable translation; English text has not been relabelled as translated.')
    translation=translation.strip()
    services.write_cache(cache_key,{'translation':translation},CACHE_TTL)
    return {'text':text,'translation':translation,'language':language,'source':'Khaya Translation API','cached':False,'reviewed':False}


async def translate_batch(texts:list[str],language:str)->dict:
    provider_code(language)
    if not isinstance(texts,list) or len(texts)>24:
        raise ValueError('Send at most 24 UI phrases per request.')
    unique=list(dict.fromkeys(texts))
    if sum(len(s) for s in unique)>7000:raise ValueError('Too much text in this batch.')
    for s in unique:_valid_text(s)
    # Conservative concurrency for a small Khaya demo account. Cache lookups are cheap.
    gate=asyncio.Semaphore(2)
    async def one(t):
        async with gate:return await translate(t,language)
    results=await asyncio.gather(*(one(t) for t in unique))
    return {'language':language,'translations':{r['text']:r['translation'] for r in results},
        'source':'Khaya Translation API' if language!='en' else 'Original English',
        'machineTranslated':language!='en','nativeSpeakerReviewed':False,
        'cachedCount':sum(int(r['cached']) for r in results)}


async def synthesize(text:str,language:str,speaker_id:str='female')->tuple[bytes,bool]:
    provider_code(language)
    text=_valid_text(text,max_length=850)
    if speaker_id not in SPEAKERS:raise ValueError('Invalid speaker choice.')
    signature=_cache_key('audio-v2',language,speaker_id,text)
    cache_file=SPEECH_CACHE/(signature+'.mp3')
    if cache_file.is_file() and cache_file.stat().st_size>100:
        return cache_file.read_bytes(),True
    response=await _request(SPEECH_URL,{'text':text,'language':provider_code(language),
                         'speaker_id':speaker_id,'stream':False,'format':'mp3'},timeout=65)
    audio=response.content
    ct=response.headers.get('content-type','').split(';',1)[0].strip().lower()
    if ct not in ('audio/mp3','audio/mpeg') or len(audio)<100:
        raise KhayaUnavailable('Khaya did not return a valid MP3 audio response. No audio was fabricated.')
    SPEECH_CACHE.mkdir(parents=True,exist_ok=True)
    # write atomic file: another request may be generating the same speech simultaneously
    from uuid import uuid4
    temp=cache_file.with_suffix('.'+uuid4().hex+'.tmp')
    temp.write_bytes(audio)
    os.replace(temp,cache_file)
    return audio,False


def status():
    configured=bool(config.khaya_key())
    return {'configured':configured,'translation':{'configured':configured,'provider':'Khaya Translation v2'},
       'speech':{'configured':configured,'provider':'Khaya TTS v2'},
       'languages':LANGUAGES,'speakers':sorted(SPEAKERS),       'note':'Provider access is not tested until a translation or speech request is made. Machine translations require Ghanaian native-speaker review. Keys never leave the backend.'}
