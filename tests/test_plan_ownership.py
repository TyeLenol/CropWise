"""A plan must belong to one farm, follow its answers, and survive a server restart."""
import copy

import pytest

from backend import farm_profile, rotation
from tests.test_rotation import case, client, generate, profile, save  # noqa: F401


def restart(monkeypatch, tmp_path, name='cold.sqlite3'):
    """A serverless cold start: the same app with an empty database."""
    monkeypatch.setattr(farm_profile, 'DB_PATH', tmp_path / name)


def put_back(saved, report):
    first = client.post('/api/farm-profile/rehydrate', json={k: saved[k] for k in ('sessionId', 'context', 'farmProfile', 'completed', 'updatedAt')})
    assert first.status_code == 200, first.text
    return client.post('/api/rotation/rehydrate', json={'sessionId': saved['sessionId'], 'report': report})


def test_restored_plan_can_be_read_swapped_and_printed(case, monkeypatch, tmp_path):
    saved, report = save(case), generate(case).json()
    restart(monkeypatch, tmp_path)
    assert put_back(saved, report).status_code == 200
    read = client.get('/api/rotation', params={'session_id': case['id']})
    assert read.status_code == 200, read.text
    option = read.json()['options'][0]
    body = {'sessionId': case['id'], 'optionId': option['id']}
    assert client.post('/api/rotation/pdf', json=body).content.startswith(b'%PDF')
    swap = client.post('/api/rotation/swap', json={**body, 'actions': [s['action'] for s in option['seasons']]})
    assert swap.status_code == 200, swap.text


def test_plan_from_another_farm_is_refused(case, monkeypatch, tmp_path):
    saved, report = save(case), generate(case).json()
    restart(monkeypatch, tmp_path)
    stolen = dict(report, sessionId='11111111-1111-4111-8111-111111111111')
    assert put_back(saved, stolen).status_code == 422
    assert client.get('/api/rotation', params={'session_id': case['id']}).status_code == 404


def test_changed_answers_retire_the_old_plan(case):
    save(case)
    old = generate(case).json()
    changed = dict(profile(), goal='income', fallowPreference='no_fallow')
    save(case, changed)
    assert client.get('/api/rotation', params={'session_id': case['id']}).status_code == 404
    assert client.post('/api/rotation/rehydrate', json={'sessionId': case['id'], 'report': old}).status_code == 422
    fresh = generate(case).json()
    assert fresh['profileKey'] != old['profileKey']
    assert 'need a season of rest' in fresh['alternativeNotice']


def test_undoing_an_edit_brings_the_plan_back(case):
    save(case)
    generate(case)
    save(case, dict(profile(), goal='income'))
    save(case)
    assert client.get('/api/rotation', params={'session_id': case['id']}).status_code == 200


def test_choice_is_saved_with_the_plan(case, monkeypatch, tmp_path):
    saved, report = save(case), generate(case).json()
    assert len(report['options']) > 1
    pick = report['options'][-1]['id']
    chosen = client.post('/api/rotation/choose', json={'sessionId': case['id'], 'optionId': pick})
    assert chosen.json()['chosenOptionId'] == pick
    assert rotation.chosen_option(chosen.json())['id'] == pick
    restart(monkeypatch, tmp_path)
    put_back(saved, chosen.json())
    assert client.get('/api/rotation', params={'session_id': case['id']}).json()['chosenOptionId'] == pick
    assert client.post('/api/rotation/choose', json={'sessionId': case['id'], 'optionId': 'nope'}).status_code == 422


@pytest.mark.parametrize('damage', [
    lambda r: r.update(options=[]),
    lambda r: r['options'][0]['seasons'][0].update(action='<script>'),
    lambda r: r['options'][0].update(seasons=r['options'][0]['seasons'] * 40),
    lambda r: r['options'][0]['seasons'][0].update(why='x' * 5000),
    lambda r: r.update(chosenOptionId='not-an-option'),
])
def test_damaged_plans_are_refused(case, monkeypatch, tmp_path, damage):
    saved, report = save(case), generate(case).json()
    restart(monkeypatch, tmp_path)
    damage(report)
    assert put_back(saved, report).status_code == 422


def test_restore_checks_profile_and_context(case, monkeypatch, tmp_path):
    saved = save(case)
    restart(monkeypatch, tmp_path)
    good = {k: saved[k] for k in ('sessionId', 'context', 'farmProfile', 'completed', 'updatedAt')}
    for key, value in (('sessionId', 'not-a-uuid'), ('context', {'location': {}, 'selectedCrops': []}),
                       ('farmProfile', {'goal': 'everything'})):
        assert client.post('/api/farm-profile/rehydrate', json={**good, key: value}).status_code == 422
    nowhere = copy.deepcopy(good)
    nowhere['context']['location']['latitude'] = 900
    assert client.post('/api/farm-profile/rehydrate', json=nowhere).status_code == 422


def test_older_browser_copy_does_not_replace_the_server_record(case):
    old = save(case)
    save(case, dict(profile(), goal='income'))
    body = {k: old[k] for k in ('sessionId', 'context', 'farmProfile', 'completed', 'updatedAt')}
    assert client.post('/api/farm-profile/rehydrate', json=body).json()['farmProfile']['goal'] == 'income'
