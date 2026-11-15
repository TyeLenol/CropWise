import uuid
import pytest
from fastapi.testclient import TestClient
from backend.main import app
from backend import farm_monitor, services

client = TestClient(app)


def session():
    return {'X-CropWise-Session':str(uuid.uuid4())}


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
    assert client.delete('/api/mapped-farms/'+farm['id'],headers=session()).status_code==422
    assert client.delete('/api/mapped-farms/'+farm['id'],headers=h).status_code==200
    assert client.get('/api/mapped-farms',headers=h).json()['farms']==[]


def test_farms_invalid_session_and_geometry(tmp_path,monkeypatch):
    monkeypatch.setattr(farm_monitor,'FARM_DB',tmp_path/'farms.sqlite3')
    assert client.get('/api/mapped-farms').status_code==422
    assert client.post('/api/mapped-farms',headers={'X-CropWise-Session':'1234'},json={'name':'x','coordinates':corners()}).status_code==422
    assert client.post('/api/mapped-farms',headers=session(),json={'name':'x','coordinates':[[0,0],[1,1]]}).status_code==422


@pytest.mark.asyncio
async def test_weather_real_values_only(monkeypatch):
    sample = {'timezone':'Africa/Accra','current':{'time':'2026-11-15T09:00','temperature_2m':28.2,'relative_humidity_2m':68,'precipitation':0,'weather_code':2},'daily':{'time':['2026-11-15','2026-11-16','2026-11-17'], 'temperature_2m_max':[31,32,33],'temperature_2m_min':[23,23,24],'precipitation_sum':[0.2,1.0,0.5],'precipitation_probability_max':[20,30,10],'weather_code':[2,3,1]}}
    async def provider(*a,**kw):return sample
    monkeypatch.setattr(services,'request_json',provider)
    monkeypatch.setattr(services,'read_cache',lambda k:None)
    monkeypatch.setattr(services,'write_cache',lambda *a,**kw:None)
    v=await farm_monitor.get_weather(6.6,-1.6)
    assert v['days'][0]['rainMm']==0.2
    assert 'soil moisture' in v['advisory']['evidence'].lower()
    assert v['soilMoisture']['status']=='not_integrated'
    assert v['current']['temperatureC']==28.2


@pytest.mark.asyncio
async def test_weather_missing_values_never_faked(monkeypatch):
    sample={'current':{'time':'now'},'daily':{'time':['2026-11-15']}}
    async def provider(*a,**kw):return sample
    monkeypatch.setattr(services,'request_json',provider)
    monkeypatch.setattr(services,'read_cache',lambda k:None)
    monkeypatch.setattr(services,'write_cache',lambda *a,**kw:None)
    v=await farm_monitor.get_weather(6.6,-1.6)
    assert v['days'][0]['rainMm'] is None
    assert v['current']['temperatureC'] is None
    assert v['advisory']['title']=='Weather data is incomplete'


def test_weather_provider_failure_shows_error(monkeypatch):
    async def failed(*a,**kw): raise services.ProviderUnavailable('Connection failed')
    monkeypatch.setattr(services,'request_json',failed)
    monkeypatch.setattr(services,'read_cache',lambda k:None)
    response=client.get('/api/weather?lat=6.6&lon=-1.6')
    assert response.status_code==503
    assert 'forecast unavailable' in response.json()['detail'].lower()


def test_weather_rejects_invalid_lat():
    assert client.get('/api/weather?lat=100&lon=-1.6').status_code==422
