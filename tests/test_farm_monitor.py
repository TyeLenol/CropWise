import uuid
import asyncio
import pytest
from fastapi.testclient import TestClient
from backend.main import app
from backend import farm_monitor, services, farm_profile, plan_store
import json
import sqlite3

client = TestClient(app)


def session():
    return {'X-Agronex-Session':str(uuid.uuid4())}


def corners():
    return [[-1.6244,6.6885],[-1.6240,6.6885],[-1.6240,6.6889],[-1.6244,6.6889]]


def test_polygon_area_positive():
    assert 0.1 < farm_monitor.polygon_hectares(corners()) < 1


def test_polygon_invalid():
    with pytest.raises(ValueError): farm_monitor.polygon_hectares([[0,0],[1,1]])
    with pytest.raises(ValueError): farm_monitor.polygon_hectares([[0,0],[1,1],[0,1],[1,0]])
    with pytest.raises(ValueError): farm_monitor.polygon_hectares([[0,0],[180,1],[0,1]])


def test_save_retrieve_delete_farm(tmp_path,monkeypatch):
    monkeypatch.setattr(farm_monitor,'FARM_DB',tmp_path/'farms.sqlite3')
    h = session()
    create = client.post('/api/mapped-farms',headers=h,json={'name':'My small farm','coordinates':corners()})
    assert create.status_code == 200,create.text
    farm = create.json()
    assert farm['areaHectares'] > 0
    assert len(client.get('/api/mapped-farms',headers=h).json()['farms'])==1
    assert len(client.get('/api/mapped-farms',headers=session()).json()['farms'])==0
    assert client.delete('/api/mapped-farms/'+farm['id'],headers=session()).status_code==404
    assert client.delete('/api/mapped-farms/'+farm['id'],headers=h).status_code==200
    assert client.get('/api/mapped-farms',headers=h).json()['farms']==[]


def test_farms_invalid_session_and_geometry(tmp_path,monkeypatch):
    monkeypatch.setattr(farm_monitor,'FARM_DB',tmp_path/'farms.sqlite3')
    assert client.get('/api/mapped-farms').status_code==422
    assert client.post('/api/mapped-farms',headers={'X-Agronex-Session':'1234'},json={'name':'x','coordinates':corners()}).status_code==422
    assert client.post('/api/mapped-farms',headers=session(),json={'name':'x','coordinates':[[0,0],[1,1]]}).status_code==422


def test_weather_real_values_only(monkeypatch):
    sample = {'timezone':'Africa/Accra','current':{'time':'2026-11-15T09:00','temperature_2m':28.2,'relative_humidity_2m':68,'precipitation':0,'weather_code':2},'daily':{'time':['2026-11-15','2026-11-16','2026-11-17'], 'temperature_2m_max':[31,32,33],'temperature_2m_min':[23,23,24],'precipitation_sum':[0.2,1.0,0.5],'precipitation_probability_max':[20,30,10],'weather_code':[2,3,1]}}
    async def provider(*a,**kw):return sample
    monkeypatch.setattr(services,'request_json',provider)
    monkeypatch.setattr(services,'read_cache',lambda k:None)
    monkeypatch.setattr(services,'write_cache',lambda *a,**kw:None)
    v=asyncio.run(farm_monitor.get_weather(6.6,-1.6))
    assert v['days'][0]['rainMm']==0.2
    assert 'soil moisture' in v['advisory']['evidence'].lower()
    assert v['soilMoisture']['status']=='not_integrated'
    assert v['current']['temperatureC']==28.2


def test_weather_missing_values_never_faked(monkeypatch):
    sample={'current':{'time':'now'},'daily':{'time':['2026-11-15']}}
    async def provider(*a,**kw):return sample
    monkeypatch.setattr(services,'request_json',provider)
    monkeypatch.setattr(services,'read_cache',lambda k:None)
    monkeypatch.setattr(services,'write_cache',lambda *a,**kw:None)
    v=asyncio.run(farm_monitor.get_weather(6.6,-1.6))
    assert v['days'][0]['rainMm'] is None
    assert v['current']['temperatureC'] is None
    assert v['advisory']['title']=='Weather data is incomplete'


def test_weather_provider_failure_shows_error(monkeypatch):
    async def failed(*a,**kw): raise services.ProviderUnavailable('Connection failed')
    monkeypatch.setattr(services,'request_json',failed)
    monkeypatch.setattr(services,'read_cache',lambda k:None)
    response=client.get('/api/weather?lat=6.6&lon=-1.6')
    assert response.status_code==503
    assert 'not available right now' in response.json()['detail'].lower()


def test_weather_rejects_invalid_lat():
    assert client.get('/api/weather?lat=100&lon=-1.6').status_code==422


# Per-farm profile, migration and plan-isolation regression tests.
def header():
    return {'X-Agronex-Session':str(uuid.uuid4())}

def farm_corners(lat,lon):
    return [[lon,lat],[lon+.002,lat],[lon+.002,lat+.002],[lon,lat+.002]]

def sample_seasons():
    return [{'id':1,'label':'Main','start_month':3,'end_month':6,'start_name':'Mar','end_name':'Jun','months':[3,4,5,6],'length_days':122}]

def setup_db(tmp_path,monkeypatch):
    monkeypatch.setattr(farm_monitor,'FARM_DB',tmp_path/'mapped.sqlite3')
    monkeypatch.setattr(farm_profile,'DB_PATH',tmp_path/'profiles.sqlite3')


def test_two_farms_have_independent_contexts_histories_and_status(tmp_path,monkeypatch):
    setup_db(tmp_path,monkeypatch)
    user=header()
    a=client.post('/api/mapped-farms',headers=user,json={'name':'My maize plot','coordinates':farm_corners(6.65,-1.60)}).json()
    b=client.post('/api/mapped-farms',headers=user,json={'name':'My groundnut plot','coordinates':farm_corners(6.75,-1.55)}).json()
    assert a['plannerSessionId']!=b['plannerSessionId']
    assert a['profileStatus']==b['profileStatus']=='not_started'
    la=a['coordinates'];lb=b['coordinates']
    ca={'latitude':sum(pt[1] for pt in la)/len(la),'longitude':sum(pt[0] for pt in la)/len(la)}
    cb={'latitude':sum(pt[1] for pt in lb)/len(lb),'longitude':sum(pt[0] for pt in lb)/len(lb)}
    farm_profile.create_context(a['plannerSessionId'],ca,['maize','cowpea'],sample_seasons(),'TEST','fixture')
    farm_profile.create_context(b['plannerSessionId'],cb,['groundnut','sorghum'],sample_seasons(),'TEST','fixture')
    farm_profile.save(a['plannerSessionId'],{'lastCropState':'crop','history':[{'crop':'maize','harvested':'last_season'}]},False)
    farm_profile.save(b['plannerSessionId'],{'lastCropState':'crop','history':[{'crop':'groundnut','harvested':'last_season'}]},False)
    farms=client.get('/api/mapped-farms',headers=user).json()['farms']
    assert {f['lastCropName'] for f in farms}=={'Maize','Groundnut'}
    assert all(f['profileStatus']=='draft' for f in farms)
    assert farm_profile.get(a['plannerSessionId'])['context']['selectedCrops']==['cowpea','maize']
    assert farm_profile.get(b['plannerSessionId'])['context']['selectedCrops']==['groundnut','sorghum']
    assert client.get('/api/mapped-farms',headers=header()).json()['farms']==[]
    # Reopening in either order never swaps per-farm planner session IDs.
    for f in client.get('/api/mapped-farms',headers=user).json()['farms']:
        assert farm_profile.get(f['plannerSessionId'])['farmProfile']['history'][0]['crop'] in ('maize','groundnut')


def test_migration_keeps_existing_farm_boundary_and_stable_new_link(tmp_path,monkeypatch):
    setup_db(tmp_path,monkeypatch)
    user=header(); session=user['X-Agronex-Session'];id=str(uuid.uuid4());points=farm_corners(6.7,-1.6)
    with sqlite3.connect(farm_monitor.FARM_DB) as con:
        con.execute('CREATE TABLE mapped_farms (id TEXT PRIMARY KEY, session_id TEXT NOT NULL, name TEXT NOT NULL, coordinates TEXT NOT NULL, hectares REAL NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)')
        con.execute('INSERT INTO mapped_farms(id,session_id,name,coordinates,hectares) VALUES(?,?,?,?,?)',(id,session,'Old farm',json.dumps(points),2.1))
    first=client.get('/api/mapped-farms',headers=user).json()['farms'][0]
    second=client.get('/api/mapped-farms',headers=user).json()['farms'][0]
    assert first==second
    assert first['id']==id and first['name']=='Old farm' and first['coordinates']==points
    uuid.UUID(first['plannerSessionId'])


def test_planner_relink_requires_owner_and_matching_location(tmp_path,monkeypatch):
    setup_db(tmp_path,monkeypatch)
    user=header();other=header()
    a=client.post('/api/mapped-farms',headers=user,json={'name':'A','coordinates':farm_corners(6.65,-1.6)}).json()
    b=client.post('/api/mapped-farms',headers=user,json={'name':'B','coordinates':farm_corners(6.85,-1.5)}).json()
    new_id=str(uuid.uuid4())
    farm_profile.create_context(new_id,{'latitude':6.651,'longitude':-1.599},['maize','cowpea'],sample_seasons(),'TEST','fixture')
    path=f'/api/mapped-farms/{a["id"]}/planner'
    body={'plannerSessionId':new_id}
    assert client.patch(path,headers=other,json=body).status_code==404
    assert client.patch(f'/api/mapped-farms/{b["id"]}/planner',headers=user,json=body).status_code==422
    ok=client.patch(path,headers=user,json=body)
    assert ok.status_code==200,ok.text
    assert ok.json()['plannerSessionId']==new_id
    assert client.patch(f'/api/mapped-farms/{b["id"]}/planner',headers=user,json=body).status_code==422
    assert client.get('/api/mapped-farms',headers=user).json()['farms'][0]['plannerSessionId'] in (b['plannerSessionId'],new_id)


def test_farm_plans_are_isolated_and_unchanged_save_preserves_them(tmp_path,monkeypatch):
    setup_db(tmp_path,monkeypatch)
    user=header()
    a=client.post('/api/mapped-farms',headers=user,json={'name':'Maize plot','coordinates':farm_corners(6.65,-1.60)}).json()
    b=client.post('/api/mapped-farms',headers=user,json={'name':'Legume plot','coordinates':farm_corners(6.75,-1.50)}).json()
    for farm,history,crops_selected in ((a,'maize',['maize','cowpea']),(b,'groundnut',['groundnut','sorghum'])):
        points=farm['coordinates'];loc={'latitude':sum(p[1] for p in points)/len(points),'longitude':sum(p[0] for p in points)/len(points)}
        farm_profile.create_context(farm['plannerSessionId'],loc,crops_selected,sample_seasons(),'TEST','fixture')
        p={'lastCropState':'crop','history':[{'crop':history,'harvested':'last_season'}],
           'currentState':'empty','startSeasonId':1,'goal':'balanced',
           'mustGrow':crops_selected,'fallowPreference':'short_cover_crop','horizonYears':3,'water':None}
        saved=farm_profile.save(farm['plannerSessionId'],p,True)
        assert saved['completed']
        plan_store.store_plan(saved,{'sessionId':farm['plannerSessionId'],'options':[{'id':farm['name']}]})
    saved_a=farm_profile.get(a['plannerSessionId']);saved_b=farm_profile.get(b['plannerSessionId'])
    assert plan_store.get_plan(saved_a)['options'][0]['id']=='Maize plot'
    assert plan_store.get_plan(saved_b)['options'][0]['id']=='Legume plot'
    again=farm_profile.save(a['plannerSessionId'],saved_a['farmProfile'],True)
    assert again['updatedAt']==saved_a['updatedAt']
    assert plan_store.get_plan(again)['options'][0]['id']=='Maize plot'
    # Changing B's choices invalidates only B's plan; A stays accessible.
    changed=dict(saved_b['farmProfile'],goal='income')
    fresh_b=farm_profile.save(b['plannerSessionId'],changed,True)
    assert plan_store.get_plan(fresh_b) is None
    assert plan_store.get_plan(farm_profile.get(a['plannerSessionId']))['options'][0]['id']=='Maize plot'


def test_new_map_can_link_existing_unmapped_profile(tmp_path,monkeypatch):
    setup_db(tmp_path,monkeypatch)
    user=header()
    planner_id=str(uuid.uuid4())
    farm_profile.create_context(planner_id,{'latitude':6.651,'longitude':-1.599},
                                ['maize','cowpea'],sample_seasons(),'TEST','fixture')
    farm_profile.save(planner_id,{'lastCropState':'crop','history':[{'crop':'maize','harvested':'last_season'}],
                                  'water':None},False)
    response=client.post('/api/mapped-farms',headers=user,json={'name':'Old planned plot',
            'coordinates':farm_corners(6.65,-1.6),'existingPlannerSessionId':planner_id})
    assert response.status_code==200,response.text
    assert response.json()['plannerSessionId']==planner_id
    assert response.json()['profileStatus']=='draft'
    assert response.json()['lastCropName']=='Maize'


def test_point_farm_can_gain_boundary_without_losing_planner(tmp_path,monkeypatch):
    setup_db(tmp_path,monkeypatch)
    user=header()
    response=client.post('/api/mapped-farms',headers=user,json={'name':'Home garden','latitude':6.65,'longitude':-1.60})
    assert response.status_code==200,response.text
    point=response.json()
    assert point['hasBoundary'] is False
    assert point['areaHectares'] is None
    assert point['coordinates']==[]
    boundary=client.patch(f'/api/mapped-farms/{point["id"]}/boundary',headers=user,json={'coordinates':farm_corners(6.65,-1.60)})
    assert boundary.status_code==200,boundary.text
    mapped=boundary.json()
    assert mapped['hasBoundary'] is True
    assert mapped['areaHectares'] and mapped['areaHectares']>0
    assert mapped['plannerSessionId']==point['plannerSessionId']


def test_farm_summary_is_owner_scoped_and_uses_point_location(tmp_path,monkeypatch):
    setup_db(tmp_path,monkeypatch)
    user=header()
    farm=client.post('/api/mapped-farms',headers=user,json={'name':'East plot','latitude':6.7,'longitude':-1.5}).json()
    farm_profile.create_context(farm['plannerSessionId'],{'latitude':6.7,'longitude':-1.5},['maize','cowpea'],sample_seasons(),'TEST','fixture')
    farm_profile.save(farm['plannerSessionId'],{'lastCropState':'none','history':[],'currentState':'empty','startSeasonId':1,'goal':'balanced','mustGrow':['maize','cowpea'],'fallowPreference':'short_cover_crop','horizonYears':3},True)
    response=client.get(f'/api/mapped-farms/{farm["id"]}/summary',headers=user)
    assert response.status_code==200,response.text
    summary=response.json()
    assert summary['farm']['latitude']==6.7
    assert summary['profile']['selectedCrops']==['cowpea','maize']
    assert client.get(f'/api/mapped-farms/{farm["id"]}/summary',headers=header()).status_code==404
