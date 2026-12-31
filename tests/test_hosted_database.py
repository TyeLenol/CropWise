"""The same journeys on a hosted Postgres database. Set TEST_DATABASE_URL to an empty one to run these."""
import os

import pytest

from backend import config, farm_monitor, khaya, market_data, services, storage
from tests.test_farm_monitor import client, farm_corners, header
from tests.test_rotation import generate, save

URL = os.getenv('TEST_DATABASE_URL')
pytestmark = pytest.mark.skipif(not URL, reason='TEST_DATABASE_URL is not set')


@pytest.fixture(autouse=True)
def hosted(monkeypatch):
    monkeypatch.setenv('DATABASE_URL', URL)


def test_farm_answers_and_plan_outlive_the_server_files(case, tmp_path, monkeypatch):
    user = header()
    save(case)
    assert generate(case).status_code == 200
    made = client.post('/api/mapped-farms', headers=user, json={'name': '100% ours?', 'coordinates': farm_corners(6.6885, -1.6244),
                                                                'existingPlannerSessionId': case['id']})
    assert made.status_code == 200, made.text
    monkeypatch.setattr(farm_monitor, 'FARM_DB', tmp_path / 'new-server.sqlite3')
    farm = client.get('/api/mapped-farms', headers=user).json()['farms'][0]
    assert farm['name'] == '100% ours?' and farm['profileStatus'] == 'ready'
    assert client.get('/api/rotation', params={'session_id': case['id']}).status_code == 200
    again = client.post('/api/mapped-farms/restore', headers=user, json={'farms': [farm]})
    assert len(again.json()['farms']) == 1
    assert client.delete(f"/api/mapped-farms/{farm['id']}", headers=user).status_code == 200
    assert client.get('/api/farm-profile', params={'session_id': case['id']}).status_code == 404


def test_cache_prices_and_voice_allowance(monkeypatch):
    services.write_cache('pg-test', {'a': 1})
    services.write_cache('pg-test', {'a': 2})
    assert services.read_cache('pg-test') == {'a': 2}
    monkeypatch.setattr(config, 'khaya_monthly_limit', lambda: 10_000)
    khaya.visitor.set('pg')
    khaya._charge_quota()
    assert isinstance(market_data.get_prices('maize', 'Kumasi')['records'], list)
    market_data.has_any_prices()


def test_health_says_storage_is_permanent():
    assert storage.is_durable()
    assert client.get('/api/health').json() == {'status': 'ok', 'storage': 'permanent'}
