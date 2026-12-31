"""Farms survive a server restart, and deleting one removes everything about it."""
import sqlite3
import uuid

import pytest

from backend import farm_monitor, farm_profile, storage
from tests.test_farm_monitor import client, farm_corners, header, sample_seasons, setup_db


@pytest.fixture
def farm(tmp_path, monkeypatch):
    setup_db(tmp_path, monkeypatch)
    user = header()
    made = client.post('/api/mapped-farms', headers=user, json={'name': 'Hill plot', 'coordinates': farm_corners(6.65, -1.60)}).json()
    farm_profile.create_context(made['plannerSessionId'], {'latitude': made['latitude'], 'longitude': made['longitude']},
                                ['maize', 'cowpea'], sample_seasons(), 'TEST', 'fixture')
    return user, made


def test_farm_comes_back_after_a_restart(farm, tmp_path, monkeypatch):
    user, made = farm
    monkeypatch.setattr(farm_monitor, 'FARM_DB', tmp_path / 'cold.sqlite3')
    assert client.get('/api/mapped-farms', headers=user).json()['farms'] == []
    back = client.post('/api/mapped-farms/restore', headers=user, json={'farms': [made]})
    assert back.status_code == 200, back.text
    assert back.json()['farms'] == client.get('/api/mapped-farms', headers=user).json()['farms']
    assert {k: v for k, v in back.json()['farms'][0].items() if k != 'profileStatus'} == {k: v for k, v in made.items() if k != 'profileStatus'}
    again = client.post('/api/mapped-farms/restore', headers=user, json={'farms': [dict(made, name='Other name')]})
    assert [f['name'] for f in again.json()['farms']] == ['Hill plot']


def test_restore_cannot_take_another_browsers_farm(farm):
    user, made = farm
    thief = header()
    assert client.post('/api/mapped-farms/restore', headers=thief, json={'farms': [made]}).json()['farms'] == []
    assert len(client.get('/api/mapped-farms', headers=user).json()['farms']) == 1


def test_restore_refuses_bad_farms(farm):
    user, made = farm
    for patch in ({'id': 'x'}, {'latitude': 200}, {'name': ' '}, {'coordinates': [[0, 0], [1, 1]]}):
        assert client.post('/api/mapped-farms/restore', headers=user, json={'farms': [dict(made, **patch)]}).status_code == 422


def test_deleting_a_farm_deletes_its_answers_too(farm):
    user, made = farm
    # Choosing other crops later gives the farm new answers; the earlier ones must go as well.
    newer = str(uuid.uuid4())
    farm_profile.create_context(newer, {'latitude': made['latitude'], 'longitude': made['longitude']}, ['maize', 'groundnut'], sample_seasons(), 'TEST', 'fixture')
    assert client.patch(f"/api/mapped-farms/{made['id']}/planner", headers=user, json={'plannerSessionId': newer}).status_code == 200
    assert client.delete(f"/api/mapped-farms/{made['id']}", headers=user).json() == {'deleted': True}
    for session in (made['plannerSessionId'], newer):
        assert client.get('/api/farm-profile', params={'session_id': session}).status_code == 404
    assert client.delete(f"/api/mapped-farms/{made['id']}", headers=user).status_code == 404


def test_reset_removes_only_this_browsers_data(farm):
    user, made = farm
    other_user = header()
    other = client.post('/api/mapped-farms', headers=other_user, json={'name': 'Theirs', 'latitude': 6.7, 'longitude': -1.5}).json()
    farm_profile.create_context(other['plannerSessionId'], {'latitude': 6.7, 'longitude': -1.5}, ['maize', 'cowpea'], sample_seasons(), 'TEST', 'fixture')
    done = client.post('/api/farm-data/delete', headers=user, json={'plannerSessionIds': [made['plannerSessionId'], other['plannerSessionId']]})
    assert done.json() == {'deleted': 1}
    assert client.get('/api/farm-profile', params={'session_id': made['plannerSessionId']}).status_code == 404
    assert client.get('/api/farm-profile', params={'session_id': other['plannerSessionId']}).status_code == 200


def test_connections_are_closed_and_errors_roll_back(tmp_path):
    schema = ('CREATE TABLE IF NOT EXISTS t (v INTEGER)',)
    with pytest.raises(RuntimeError):
        with storage.connect(tmp_path / 's.sqlite3', schema) as db:
            db.execute('INSERT INTO t VALUES (1)')
            raise RuntimeError('stop')
    with storage.connect(tmp_path / 's.sqlite3', schema) as db:
        assert db.execute('SELECT COUNT(*) FROM t').fetchone()[0] == 0
    with pytest.raises(sqlite3.ProgrammingError):
        db.execute('SELECT 1')
