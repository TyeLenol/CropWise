"""Stage 4 tests: provider calls are isolated only inside tests, not app code."""
from uuid import uuid4
import copy
import pytest
from fastapi.testclient import TestClient

from backend import farm_profile, climate
from backend.main import app

client = TestClient(app)
SEASONS = [
    {'id': 1,'label':'Season 1','start_month':3,'end_month':7,
     'start_name':'March','end_name':'July','months':[3,4,5,6,7],'length_days':153},
    {'id': 2,'label':'Season 2','start_month':9,'end_month':11,
     'start_name':'September','end_name':'November','months':[9,10,11],'length_days':91},
]


def base_profile():
    return {
        'lastCropState':'crop','history':[{'crop':'maize','harvested':'last_season'}],
        'currentState':'empty','currentCrop':None,'startSeasonId':1,
        'goal':'balanced','mustGrow':['maize','cowpea'], 'exclude':[],
        'fallowPreference':'short_cover_crop','horizonYears':3,
        'intercropping':None,'soil':{'type':None,'drainage':None},
        'water':None,'irrigationMonths':None,'pests':None,
        'inputs':{'fertilizer':None,'manure':None,'organicOnly':None},'labour':None,
        'market':{'channel':None,'storage':None},
        'plot':{'size':None,'unit':None,'slope':None},'risk':None,
    }


@pytest.fixture
def created(monkeypatch,tmp_path):
    monkeypatch.setattr(farm_profile,'DB_PATH',tmp_path/'farm.sqlite3')
    async def fixture_climate(lat,lon):
        return {'location':{'latitude':round(lat,4),'longitude':round(lon,4)},
            'seasons':{'seasons':SEASONS},'period':'2021–2025','primary_source':'recent_five_years'}
    monkeypatch.setattr(climate,'climate_report',fixture_climate)
    session=str(uuid4())
    response=client.post('/api/farm-profile/context',json={
        'sessionId':session,'latitude':6.6885,'longitude':-1.6244,
        'selectedCrops':['maize','cowpea'],
    })
    assert response.status_code==200,response.text
    return session,response.json()


def save(session,profile,finalize=True):
    return client.post('/api/farm-profile',json={
        'sessionId':session,'farmProfile':profile,'finalize':finalize})


def test_context_uses_seasons_and_selected_crops(created):
    session, data=created
    assert data['context']['seasons'] == SEASONS
    assert data['context']['selectedCrops'] == ['cowpea','maize']
    assert data['context']['climateSource']=='recent_five_years'
    assert data['farmProfile'] is None
    assert client.get('/api/farm-profile',params={'session_id':session}).status_code==200


def test_required_only_saves_optional_null_and_unknown_fields(created):
    session,_=created
    response=save(session,base_profile())
    assert response.status_code==200,response.text
    saved=response.json()['farmProfile']
    assert response.json()['completed'] is True
    assert saved['soil']=={'type':None,'drainage':None}
    assert saved['market']=={'channel':None,'storage':None}
    assert saved['plot']=={'size':None,'unit':None,'slope':None}
    for path in ('soil.type','soil.drainage','water','risk','inputs.fertilizer','inputs.manure','market.channel','plot.size'):
        assert path in saved['unknownFields']
    assert saved['history'][0]['family']=='Poaceae'  # derived, not trusted from client
    assert saved['fallowWarning'] is False
    assert client.get('/api/farm-profile',params={'session_id':session}).json()['farmProfile']==saved


def test_fully_answered_profile(created):
    session,_=created
    p=base_profile()
    p.update({'history':[{'crop':'maize','harvested':'last_season'},
                         {'crop':'cowpea','harvested':'2_seasons_ago'},
                         {'crop':'cassava','harvested':None}],
              'currentState':'growing', 'currentCrop':{'crop':'cowpea','expectedHarvestMonth':12},
              'startSeasonId':2,'goal':'income','mustGrow':['maize','cowpea','cassava'],
              'exclude':[{'crop':'cabbage','reason':'no_market'}],
              'fallowPreference':'full_season','horizonYears':4,'intercropping':'yes',
              'soil':{'type':'loam','drainage':'normal'},'water':'some_irrigation',
              'irrigationMonths':[1,2,12],'pests':['stem_borer','striga'],
              'inputs':{'fertilizer':True,'manure':True,'organicOnly':False},'labour':'hand_tools',
              'market':{'channel':'local_market','storage':'some'},
              'plot':{'size':2,'unit':'acres','slope':'flat'},'risk':'balanced'})
    response=save(session,p)
    assert response.status_code==200,response.text
    result=response.json()['farmProfile']
    assert result['currentCrop']['family']=='Fabaceae'
    assert result['irrigationMonths']==[1,2,12]
    assert result['plot']['unit']=='acres'
    assert 'water' not in result['unknownFields']


def test_unknown_other_crop_is_preserved_and_flagged(created):
    session,_=created
    p=base_profile();p['history']=[{'crop':'Local yam variety not listed','isOther':True,'harvested':'last_season'}]
    result=save(session,p)
    assert result.status_code==200,result.text
    assert result.json()['farmProfile']['history'][0]['family']=='unknown'


def test_empty_plot_without_history_is_valid(created):
    session,_=created
    p=base_profile();p['lastCropState']='none';p['history']=[]
    assert save(session,p).status_code==200


def test_required_missing_is_rejected_but_draft_persists(created):
    session,_=created
    p=base_profile();p['goal']=None;p['mustGrow']=[]
    draft=save(session,p,False)
    assert draft.status_code==200
    assert draft.json()['completed'] is False
    final=save(session,p,True)
    assert final.status_code==422
    assert client.get('/api/farm-profile',params={'session_id':session}).json()['farmProfile']['goal'] is None


@pytest.mark.parametrize('mutator,expected',[ 
    (lambda p:p.update(mustGrow=['maize']), 'two crops'),
    (lambda p:p.update(exclude=[{'crop':'maize','reason':'no_seed'}]), 'both'),
    (lambda p:p.update(startSeasonId=6), 'detected seasons'),
    (lambda p:p.update(currentState='growing'), 'currently growing'),
    (lambda p:p.update(lastCropState='none'), 'new/empty plot'),
    (lambda p:p.update(horizonYears=5), '2, 3, or 4'),
    (lambda p:p.update(pests=['none','striga']), 'cannot be selected'),
    (lambda p:p.update(plot={'size':-2,'unit':'acres','slope':'flat'}), 'positive number'),
    (lambda p:p.update(water='rain_only',irrigationMonths=[5]), 'rain-only'),
    (lambda p:p.update(history=[{'crop':'unknown-test','harvested':'last_season'}]), 'catalog'),
])
def test_invalid_profile_cases(created,mutator,expected):
    session,_=created
    p=base_profile();mutator(p)
    response=save(session,p)
    assert response.status_code==422
    assert expected.lower() in response.json()['detail'].lower()


def test_existing_session_stays_saved_across_context_call(created):
    session,_=created
    assert save(session,base_profile()).status_code==200
    response=client.post('/api/farm-profile/context',json={
        'sessionId':session,'latitude':6.6885,'longitude':-1.6244,
        'selectedCrops':['maize','cowpea']})
    assert response.status_code==200
    assert response.json()['farmProfile']['mustGrow']==['maize','cowpea']


def test_session_uuid_is_required(created):
    assert client.get('/api/farm-profile',params={'session_id':'123'}).status_code==404
    assert save('123',base_profile()).status_code==422


def test_no_anonymous_or_unverified_context(monkeypatch,tmp_path):
    monkeypatch.setattr(farm_profile,'DB_PATH',tmp_path/'isolated.sqlite3')
    async def unavailable(lat,lon):
        from backend.services import ProviderUnavailable
        raise ProviderUnavailable('NASA is offline')
    monkeypatch.setattr(climate,'climate_report',unavailable)
    response=client.post('/api/farm-profile/context',json={
        'sessionId':str(uuid4()),'latitude':6.5,'longitude':-1.5,
        'selectedCrops':['maize','cowpea']})
    assert response.status_code==503
    assert 'NASA' in response.json()['detail']


def test_legacy_stage4_rotation_routes_are_still_not_used(created):
    assert client.post('/api/rotation',json={}).status_code==405
    assert client.post('/api/rotation-plan',json={}).status_code==404


def test_rehydrate_restores_session_to_empty_db(monkeypatch, tmp_path):
    monkeypatch.setattr(farm_profile, 'DB_PATH', tmp_path / 'rehydrate.sqlite3')
    session = str(uuid4())
    context = {
        'location': {'latitude': 6.6885, 'longitude': -1.6244},
        'selectedCrops': ['cowpea', 'maize'],
        'seasons': SEASONS,
        'climatePeriod': '2021–2025',
        'climateSource': 'recent_five_years',
    }
    profile = base_profile()
    resp = client.post('/api/farm-profile/rehydrate', json={
        'sessionId': session,
        'context': context,
        'farmProfile': profile,
        'completed': True
    })
    assert resp.status_code == 200
    data = resp.json()
    assert data['sessionId'] == session
    assert data['completed'] is True
    assert data['context']['selectedCrops'] == ['cowpea', 'maize']
    # Verify get now returns the restored profile
    get_resp = client.get('/api/farm-profile', params={'session_id': session})
    assert get_resp.status_code == 200
    assert get_resp.json()['completed'] is True


def test_save_auto_rehydrates_with_context_when_session_row_missing(monkeypatch, tmp_path):
    monkeypatch.setattr(farm_profile, 'DB_PATH', tmp_path / 'autorehydrate.sqlite3')
    session = str(uuid4())
    context = {
        'location': {'latitude': 6.6885, 'longitude': -1.6244},
        'selectedCrops': ['cowpea', 'maize'],
        'seasons': SEASONS,
        'climatePeriod': '2021–2025',
        'climateSource': 'recent_five_years',
    }
    # Direct save without pre-existing context call
    resp = client.post('/api/farm-profile', json={
        'sessionId': session,
        'farmProfile': base_profile(),
        'finalize': True,
        'context': context
    })
    assert resp.status_code == 200
    assert resp.json()['sessionId'] == session
    assert resp.json()['completed'] is True

