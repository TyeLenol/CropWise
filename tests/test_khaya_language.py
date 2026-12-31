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
    assert resp.status_code==503 and 'not set up' in resp.text


def test_bad_language_or_text_rejected(monkeypatch):
    assert client.post('/api/language/translate',json={'text':'Hello','language':'xyz'}).status_code==422
    assert client.post('/api/language/speak',json={'text':'hello','language':'tw','speaker_id':'unknown'}).status_code==422
    assert client.post('/api/language/translate-batch',json={'texts':['abc']*25,'language':'tw'}).status_code==422


def test_english_needs_no_key(monkeypatch):
    monkeypatch.setattr(config,'khaya_key',lambda:'')
    assert client.post('/api/language/translate',json={'text':'How are you','language':'en'}).json()['translation']=='How are you'


def test_the_name_in_the_env_template_is_the_name_we_read(tmp_path,monkeypatch):
    template=(Path(__file__).resolve().parents[1]/'.env.example').read_text()
    for prefix in config.PREFIXES:
        monkeypatch.delenv(prefix+'KHAYA_SUBSCRIPTION_KEY',raising=False)
        monkeypatch.delenv(prefix+'KHAYA_MONTHLY_CALL_LIMIT',raising=False)
    monkeypatch.setattr(config,'ENV_FILE',tmp_path/'.env')
    config.ENV_FILE.write_text(template.replace('KHAYA_SUBSCRIPTION_KEY=','KHAYA_SUBSCRIPTION_KEY=k').replace('CALL_LIMIT=90','CALL_LIMIT=7'))
    assert config.khaya_key()=='k' and config.khaya_monthly_limit()==7


def test_env_file_is_ignored_by_git():
    root=Path(__file__).resolve().parents[1]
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


def test_running_app_reads_updated_dotenv_without_restart(tmp_path,monkeypatch):
    """Regression: CLI smoke test worked, but already-running FastAPI reported no key."""
    envfile=tmp_path/'.env'
    monkeypatch.setattr(config,'ENV_FILE',envfile)
    monkeypatch.delenv('AGRONEX_KHAYA_SUBSCRIPTION_KEY',raising=False)
    monkeypatch.delenv('AGRONEX_KHAYA_SUBSCRIPTION_KEY',raising=False)
    monkeypatch.delenv('CROPWISE_KHAYA_SUBSCRIPTION_KEY',raising=False)
    assert client.get('/api/language/status').json()['configured'] is False
    envfile.write_text('AGRONEX_KHAYA_SUBSCRIPTION_KEY=first-test-key\n',encoding='utf-8')
    status=client.get('/api/language/status').json()
    assert status['configured'] is True
    assert str(tmp_path) not in json.dumps(status)  # no server paths
    assert 'first-test-key' not in json.dumps(status)
    envfile.write_text('AGRONEX_KHAYA_SUBSCRIPTION_KEY=updated-test-key\n',encoding='utf-8')
    assert config.khaya_key()=='updated-test-key'
    assert 'updated-test-key' not in client.get('/api/language/status').text


def test_real_dotenv_key_overrides_empty_inherited_env(tmp_path,monkeypatch):
    envfile=tmp_path/'.env'
    envfile.write_text('AGRONEX_KHAYA_SUBSCRIPTION_KEY=working-test-key\n',encoding='utf-8')
    monkeypatch.setattr(config,'ENV_FILE',envfile)
    monkeypatch.delenv('CROPWISE_KHAYA_SUBSCRIPTION_KEY',raising=False)
    monkeypatch.setenv('AGRONEX_KHAYA_SUBSCRIPTION_KEY','')
    assert config.khaya_key()=='working-test-key'
    assert config.khaya_key_source()=='backend .env'


def test_envless_deployment_uses_process_env(tmp_path,monkeypatch):
    monkeypatch.setattr(config,'ENV_FILE',tmp_path/'absent.env')
    monkeypatch.delenv('CROPWISE_KHAYA_SUBSCRIPTION_KEY',raising=False)
    monkeypatch.setenv('AGRONEX_KHAYA_SUBSCRIPTION_KEY','deployment-test-key')
    assert config.khaya_key()=='deployment-test-key'
    assert config.khaya_key_source()=='server environment'
