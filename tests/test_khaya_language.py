"""No real Khaya calls: deterministic API/adapter contract checks."""
import asyncio
import json
from pathlib import Path
from unittest.mock import AsyncMock

import pytest
from fastapi.testclient import TestClient

from backend import khaya,config
from backend.main import app

client=TestClient(app)

@pytest.fixture
def caches(monkeypatch,tmp_path):
    data={}
    monkeypatch.setattr(khaya.services,'read_cache',lambda k:data.get(k))
    monkeypatch.setattr(khaya.services,'write_cache',lambda k,v,ttl_seconds=86400:data.__setitem__(k,v))
    monkeypatch.setattr(khaya,'SPEECH_CACHE',tmp_path/'speech')
    monkeypatch.setattr(config,'khaya_key',lambda:'test-only-not-real')
    monkeypatch.setattr(config,'khaya_monthly_limit',lambda:0)
    return data

class Response:
    headers={'content-type':'audio/mp3'}
    content=b'ID3'+b'0'*160
    def __init__(self,value):self.value=value
    def json(self):return self.value

@pytest.mark.parametrize('input_code,expected',[('tw','twi'),('ga','gaa'),('ee','ewe'),('en','eng'),('atw','atw')])
def test_provider_codes(input_code,expected):
    assert khaya.provider_code(input_code)==expected

async def _test_translation_uses_exact_payload_and_cache(caches,monkeypatch):
    calls=[]
    async def fake(url,payload,timeout=35):
        calls.append((url,payload))
        return Response('Sɛ wo ho te sɛn')
    monkeypatch.setattr(khaya,'_request',fake)
    a=await khaya.translate('How are you?','tw')
    b=await khaya.translate('How are you?','tw')
    assert a['translation']=='Sɛ wo ho te sɛn' and b['cached']
    assert calls==[(khaya.TRANSLATION_URL,{'in':'How are you?','lang':'eng-twi'})]

async def _test_batch_deduplicates_and_preserves_order(caches,monkeypatch):
    async def fake(url,payload,timeout=35):return Response(payload['in']+'-translation')
    monkeypatch.setattr(khaya,'_request',fake)
    result=await khaya.translate_batch(['Hello','Welcome','Hello'],'ee')
    assert result['translations']=={'Hello':'Hello-translation','Welcome':'Welcome-translation'}
    assert result['nativeSpeakerReviewed'] is False

async def _test_bad_translation_not_fabricated(caches,monkeypatch):
    async def fake(url,payload,timeout=35):return Response({'translation':'not the documented JSON string'})
    monkeypatch.setattr(khaya,'_request',fake)
    with pytest.raises(khaya.KhayaUnavailable):await khaya.translate('Good morning','ga')

async def _test_tts_mp3_cache_and_payload(caches,monkeypatch):
    calls=[]
    async def fake(url,payload,timeout=35):
        calls.append((url,payload))
        return Response(None)
    monkeypatch.setattr(khaya,'_request',fake)
    audio1,hit1=await khaya.synthesize('Ɛte sɛn?','tw','female')
    audio2,hit2=await khaya.synthesize('Ɛte sɛn?','tw','female')
    assert len(calls)==1 and not hit1 and hit2
    assert audio1==audio2 and calls[0][1]=={'text':'Ɛte sɛn?','language':'twi','speaker_id':'female','stream':False,'format':'mp3'}

async def _test_bad_tts_content_type_rejected(caches,monkeypatch):
    class Invalid(Response):headers={'content-type':'application/json'}
    monkeypatch.setattr(khaya,'_request',AsyncMock(return_value=Invalid(None)))
    with pytest.raises(khaya.KhayaUnavailable):await khaya.synthesize('Hello','tw')


def test_status_never_exposes_secret(monkeypatch):
    monkeypatch.setattr(config,'khaya_key',lambda:'secret-DO-NOT-LEAK')
    response=client.get('/api/language/status')
    assert response.status_code==200 and response.json()['configured']
    assert 'secret-DO-NOT-LEAK' not in response.text


def test_missing_key_is_503(monkeypatch):
    monkeypatch.setattr(config,'khaya_key',lambda:'')
    resp=client.post('/api/language/translate',json={'text':'Good morning','language':'tw'})
    assert resp.status_code==503 and 'missing' in resp.text.lower()


def test_bad_language_or_text_rejected(monkeypatch):
    assert client.post('/api/language/translate',json={'text':'Hello','language':'xyz'}).status_code==422
    assert client.post('/api/language/speak',json={'text':'hello','language':'tw','speaker_id':'unknown'}).status_code==422
    assert client.post('/api/language/translate-batch',json={'texts':['abc']*25,'language':'tw'}).status_code==422


def test_english_needs_no_key(monkeypatch):
    monkeypatch.setattr(config,'khaya_key',lambda:'')
    assert client.post('/api/language/translate',json={'text':'How are you','language':'en'}).json()['translation']=='How are you'


def test_env_template_and_gitignore():
    root=Path(__file__).resolve().parents[1]
    assert 'CROPWISE_KHAYA_SUBSCRIPTION_KEY=' in (root/'.env.example').read_text()
    assert '\n.env\n' in (root/'.gitignore').read_text()


def test_translation_uses_exact_payload_and_cache(caches,monkeypatch):
    asyncio.run(_test_translation_uses_exact_payload_and_cache(caches,monkeypatch))


def test_batch_deduplicates_and_preserves_order(caches,monkeypatch):
    asyncio.run(_test_batch_deduplicates_and_preserves_order(caches,monkeypatch))


def test_bad_translation_not_fabricated(caches,monkeypatch):
    asyncio.run(_test_bad_translation_not_fabricated(caches,monkeypatch))


def test_tts_mp3_cache_and_payload(caches,monkeypatch):
    asyncio.run(_test_tts_mp3_cache_and_payload(caches,monkeypatch))


def test_bad_tts_content_type_rejected(caches,monkeypatch):
    asyncio.run(_test_bad_tts_content_type_rejected(caches,monkeypatch))
