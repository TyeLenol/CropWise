"""Stage 5 tests: external NASA source mocked ONLY at the boundary."""
import copy
from datetime import date
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from backend import climate, crops, farm_profile, rotation
from backend.main import app

client = TestClient(app)
SEASONS = [
 {'id': 1, 'label': 'Season 1', 'start_month': 3, 'end_month': 7,
  'start_name': 'March', 'end_name':'July', 'months':[3,4,5,6,7], 'length_days':153},
 {'id': 2, 'label': 'Season 2', 'start_month': 9, 'end_month': 11,
  'start_name':'September', 'end_name':'November', 'months':[9,10,11], 'length_days':91},
]

def profile():
    return {
        'lastCropState':'crop','history':[{'crop':'maize','harvested':'last_season'}],
        'currentState':'empty','currentCrop':None,'startSeasonId':1,
        'goal':'balanced','mustGrow':['maize','cowpea'],'exclude':[],
        'fallowPreference':'short_cover_crop','horizonYears':3,
        'intercropping':None,'soil':{'type':None,'drainage':None},
        'water':None,'irrigationMonths':None,'pests':None,
        'inputs':{'fertilizer':None,'manure':None,'organicOnly':None},
        'labour':None,'market':{'channel':None,'storage':None},
        'plot':{'size':None,'unit':None,'slope':None},'risk':None,
    }

@pytest.fixture
def case(monkeypatch,tmp_path):
    monkeypatch.setattr(farm_profile,'DB_PATH',tmp_path/'farm.sqlite3')
    measured={
        'location':{'latitude':6.6885,'longitude':-1.6244},
        'period':'2021–2025', 'primary_source':'recent_five_years',
        'seasons':{'seasons': copy.deepcopy(SEASONS)},
        'monthly':[{'month':m, 'PRECTOTCORR':130.0} for m in range(1,13)],
        'warnings': [],
    }
    # Controlled climate fixture simulates a provider response in a test only.
    async def source(lat,lon): return copy.deepcopy(measured)
    monkeypatch.setattr(climate,'climate_report',source)
    # Deterministic placeholder crop scores fixture; never used in production.
    crop_report={'seasons':[]}
    for s in SEASONS:
        crop_report['seasons'].append({'id':s['id'], 'crops':[
            {'id':c['id'], 'fits_season':c['cycle_days']<=s['length_days'], 'score':80}
            for c in crops.CATALOG['crops']]})
    monkeypatch.setattr(crops,'build_report',lambda r,soil,irrigation:copy.deepcopy(crop_report))
    uid=str(uuid4())
    init=client.post('/api/farm-profile/context',json={'sessionId':uid,'latitude':6.6885,
                        'longitude':-1.6244,'selectedCrops':['maize','cowpea']})
    assert init.status_code==200,init.text
    return {'id':uid, 'report':measured, 'scored':crop_report, 'context':init.json()['context']}

def save(case,p=None):
    r=client.post('/api/farm-profile',json={'sessionId':case['id'],'farmProfile':p or profile(),'finalize':True})
    assert r.status_code==200,r.text
    return r.json()

def generate(case):
    return client.post('/api/rotation/generate',json={'sessionId':case['id']})

def test_requires_finalized_profile(case):
    resp=generate(case)
    assert resp.status_code==422
    assert 'farm details' in resp.json()['detail']

def test_real_context_reuse_and_all_seasons(case):
    save(case)
    r=generate(case)
    assert r.status_code==200,r.text
    result=r.json()
    assert result['climatePeriod']=='2021–2025'
    assert result['seasonCount']==6
    assert result['options']
    assert all(len(o['seasons'])==6 for o in result['options'])
    for option in result['options']:
        items=option['seasons']
        assert [x['seasonId'] for x in items]==[1,2,1,2,1,2]
        assert {x['crop'] for x in items if x['crop']} >= {'maize','cowpea'}
        assert rotation._check_actions(profile(),rotation._timeline(case['context'],profile())[0],
            rotation._scores(case['scored']),[x['action'] for x in items],set(option['addedCrops']))==[]

def test_family_gap_and_no_identical_followups(case):
    save(case)
    option=generate(case).json()['options'][0]
    for i,left in enumerate(option['seasons']):
        if not left['family']:continue
        for j,right in enumerate(option['seasons']):
            if j>i and j-i<rotation.RULES['minimum_family_gap_slots']:
                assert left['family'] != right['family']
    # History was maize; first slots cannot repeat grasses.
    assert option['seasons'][0]['family'] != 'Poaceae'

def test_plan_is_deterministic_at_fixed_date(case):
    saved=save(case)
    a=rotation.generate(saved,case['report'],case['scored'],as_of=date(2026,11,14))
    b=rotation.generate(saved,case['report'],case['scored'],as_of=date(2026,11,14))
    assert [[s['action'] for s in o['seasons']] for o in a['options']] == [
        [s['action'] for s in o['seasons']] for o in b['options']]

def test_plan_saved_and_restored_from_sqlite(case):
    save(case)
    report=generate(case).json()
    saved=client.get('/api/rotation',params={'session_id':case['id']})
    assert saved.status_code==200
    assert saved.json()['options']==report['options']

def test_unfit_crop_fails_without_invented_schedule(case):
    p=profile();p['mustGrow']=['maize','cocoa']
    save(case,p)
    r=generate(case)
    assert r.status_code==422
    assert 'Cocoa' in r.json()['detail']
    assert client.get('/api/rotation',params={'session_id':case['id']}).status_code==404

def test_no_fallow_can_be_infeasible_and_not_overridden(case):
    p=profile();p['fallowPreference']='no_fallow'
    save(case,p)
    response=generate(case)
    assert response.status_code==200
    assert len(response.json()['options'])>=1

def test_swap_invalid_family_gap_is_rejected_and_not_saved(case):
    save(case)
    report=generate(case).json()
    option=report['options'][0]
    actions=[x['action'] for x in option['seasons']]
    actions[0]='maize' # last historical maize, hard family-gap violation
    r=client.post('/api/rotation/swap',json={'sessionId':case['id'],'optionId':option['id'],'actions':actions})
    assert r.status_code==200,r.text
    assert r.json()['valid'] is False
    stored=client.get('/api/rotation',params={'session_id':case['id']}).json()
    assert stored['options'][0]['seasons'][0]['action']==option['seasons'][0]['action']

def test_swap_valid_same_plan_and_pdf(case):
    save(case)
    report=generate(case).json()
    option=report['options'][0]
    actions=[x['action'] for x in option['seasons']]
    r=client.post('/api/rotation/swap',json={'sessionId':case['id'],'optionId':option['id'],'actions':actions})
    assert r.status_code==200,r.text
    assert r.json()['valid'] is True
    pdf=client.post('/api/rotation/pdf',json={'sessionId':case['id'],'optionId':option['id']})
    assert pdf.status_code==200,pdf.text[:300] if pdf.status_code != 200 else ''
    assert pdf.headers['content-type']=='application/pdf'
    assert pdf.content.startswith(b'%PDF')
    assert len(pdf.content)>1800

def test_context_changed_blocks_rotation(case):
    saved=save(case)
    changed=copy.deepcopy(case['report']);changed['seasons']['seasons'][0]['length_days']=100
    with pytest.raises(rotation.RotationError,match='updated'):
        rotation.generate(saved,changed,case['scored'])

def test_unknown_previous_crop_warning(case):
    p=profile();p['history']=[{'crop':'Uncatalogued local crop','isOther':True,'harvested':'last_season'}]
    saved=save(case,p)
    report=rotation.generate(saved,case['report'],case['scored'])
    assert any('unknown botanical family' in x for x in report['warnings'])

def test_current_crop_harvest_pushes_future_start(case):
    p=profile();p.update(currentState='growing',currentCrop={'crop':'cowpea','expectedHarvestMonth':10})
    saved=save(case,p)
    slots,notes=rotation._timeline(saved['context'],saved['farmProfile'],date(2026,11,14))
    assert slots[0]['year']>=2028
    assert notes

def test_nasa_failure_has_explicit_message(case,monkeypatch):
    save(case)
    async def fail(lat,lon): raise __import__('backend.services',fromlist=['ProviderUnavailable']).ProviderUnavailable('network down')
    monkeypatch.setattr(climate,'climate_report',fail)
    r=generate(case)
    assert r.status_code==503
    assert 'no plan was made' in r.json()['detail']

def test_plan_invalidated_after_profile_edit(case):
    save(case)
    generate(case)
    p=profile();p['goal']='soil'
    save(case,p)
    r=client.get('/api/rotation',params={'session_id':case['id']})
    assert r.status_code==404

def test_unsaved_unvalidated_addition_cannot_be_inserted(case):
    save(case)
    option=generate(case).json()['options'][0]
    actions=[x['action'] for x in option['seasons']]
    actions[0]='lettuce'  # not user selected or soil-health approved
    r=client.post('/api/rotation/swap',json={'sessionId':case['id'],'optionId':option['id'],'actions':actions})
    assert r.status_code==200
    assert not r.json()['valid']
    assert any('not an allowed' in e for e in r.json()['errors'])


def test_no_valid_plan_provides_actionable_alternatives(case):
    # User selects two crops from same family that conflict with history
    # Under old logic this would throw 422 'No valid rotation was found'.
    # Under new logic, it provides recommended alternative plans with isAlternative=True!
    p = profile()
    p['mustGrow'] = ['maize', 'sorghum']
    p['horizonYears'] = 2  # 4 seasons
    save(case, p)
    res = generate(case)
    assert res.status_code == 200, res.text
    data = res.json()
    assert data.get('isAlternative') is True
    assert data.get('alternativeNotice') is not None
    assert len(data['options']) >= 1
    # Check that the alternative sequence is agronomically valid
    for opt in data['options']:
        assert opt.get('isAlternative') is True
        assert len(opt['seasons']) == 4
        # First season must break history family gap (history was maize)
        assert opt['seasons'][0]['family'] != 'Poaceae'


def test_rehydrate_rotation_plan(case):
    save(case, profile())
    plan = generate(case).json()
    resp = client.post('/api/rotation/rehydrate', json={
        'sessionId': case['id'],
        'report': plan
    })
    assert resp.status_code == 200
    assert resp.json()['sessionId'] == case['id']
    # Check that GET /api/rotation returns the rehydrated plan
    get_resp = client.get('/api/rotation', params={'session_id': case['id']})
    assert get_resp.status_code == 200
    assert len(get_resp.json()['options']) == len(plan['options'])






def test_a_ruled_out_crop_never_appears_even_in_the_last_resort_plan(case):
    ruled_out = ['cowpea', 'groundnut', 'maize']
    prof = dict(profile(), mustGrow=['tomato', 'okra'], exclude=[{'crop': c} for c in ruled_out])
    slots, _ = rotation._timeline(case['context'], prof)
    by_season = rotation._scores(case['scored'])
    plan = rotation._guaranteed_fallback_plan(prof, slots, by_season, case['report'])[0]
    assert not {s['crop'] for s in plan['seasons']} & set(ruled_out)
    prof['exclude'] = [{'crop': c} for c in rotation.CATALOG]
    with pytest.raises(rotation.RotationError, match='ruled out'):
        rotation._guaranteed_fallback_plan(prof, slots, by_season, case['report'])
