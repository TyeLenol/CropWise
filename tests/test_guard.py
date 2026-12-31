"""The outer walls: size limits, who may call the API, voice allowance, files and logs."""
import re
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend import config, guard, khaya, site
from backend.main import app

ROOT = Path(__file__).resolve().parents[1]
client = TestClient(app)


def test_oversized_requests_are_refused():
    big = {'sessionId': 'x', 'farmProfile': {'a': 'x' * guard.MAX_BODY_BYTES}}
    assert client.post('/api/farm-profile', json=big).status_code == 413

    def chunks():  # No content-length: the limit must still hold.
        for _ in range(guard.MAX_BODY_BYTES // 1000 + 2):
            yield b'x' * 1000
    assert client.post('/api/farm-profile', content=chunks()).status_code == 413


@pytest.mark.parametrize('origin,allowed', [('https://agronex-farmers-choice.vercel.app', True), ('https://evil.example', False)])
def test_only_our_addresses_may_call_the_api(origin, allowed):
    r = client.get('/api/crops', headers={'Origin': origin})
    assert (r.headers.get('access-control-allow-origin') == origin) is allowed
    assert 'access-control-allow-credentials' not in r.headers


def test_one_visitor_cannot_use_up_the_voice_allowance(monkeypatch, tmp_path):
    monkeypatch.setattr(khaya, 'COUNTER_DB', tmp_path / 'q.sqlite3')
    monkeypatch.setattr(config, 'khaya_monthly_limit', lambda: khaya.VISITOR_DAILY_LIMIT + 5)
    khaya.visitor.set('a')
    for _ in range(khaya.VISITOR_DAILY_LIMIT):
        khaya._charge_quota()
    with pytest.raises(khaya.KhayaUnavailable, match='today'):
        khaya._charge_quota()
    khaya.visitor.set('b')
    for _ in range(5):
        khaya._charge_quota()
    with pytest.raises(khaya.KhayaUnavailable, match='month'):
        khaya._charge_quota()


def test_a_crash_is_logged_and_hides_its_cause(monkeypatch, caplog):
    from backend import farm_profile

    def broken(_):
        raise RuntimeError('secret detail')
    monkeypatch.setattr(farm_profile, 'get', broken)
    r = TestClient(app, raise_server_exceptions=False).get('/api/farm-profile?session_id=private-id')
    assert r.status_code == 500 and 'secret' not in r.text
    assert r.headers['x-request-id'] in r.json()['detail']
    assert 'secret detail' in caplog.text and 'private-id' not in caplog.text


def test_app_files_and_caching(monkeypatch, tmp_path):
    monkeypatch.setattr(site, 'BUILD', tmp_path)
    assert client.get('/manifest.webmanifest').json()['start_url'] == '/app'
    for icon in client.get('/manifest.webmanifest').json()['icons']:
        assert client.get(icon['src']).status_code == 200, icon
    photo = next((site.PUBLIC / 'crops').glob('*.webp')).name
    r = client.get('/crops/' + photo)
    assert r.headers['content-type'] == 'image/webp' and 'max-age=2592000' in r.headers['cache-control']
    assert client.get('/app').status_code == 503  # says so, instead of serving something old


def test_no_provider_or_key_in_browser_code():
    source = '\n'.join(p.read_text() for p in (ROOT / 'web/src').rglob('*.ts*'))
    assert not re.search(r'Ocp-Apim-Subscription-Key|developer-api\.khaya\.ai|power\.larc\.nasa\.gov/api|api\.open-meteo\.com', source)


def test_every_api_address_is_defined_once():
    seen = [(m, r.path) for r in app.routes for m in getattr(r, 'methods', None) or ()]
    assert len(seen) == len(set(seen))
