"""Real-data integrations: tests use clearly marked synthetic fixtures, never demo records."""
import asyncio
import importlib
import uuid

import pytest
from fastapi.testclient import TestClient
from backend import main,market_data,satellite_data


SAMPLE_CSV='''commodity,market,price,unit,date,price_type,currency
Maize,Kejetia,4.5,kg,2025-11-04,retail,GHS
Cowpea,Techiman,12.75,kg,2025-11-04,wholesale,GHS
Yam,Kumasi,75,bag,2025-11-04,retail,GHS
Invalid,Nowhere,N/A,kg,2025-11-04,retail,GHS
'''


def test_market_parser_does_not_invent(monkeypatch,tmp_path):
    rows=market_data.normalize_rows(SAMPLE_CSV)
    assert len(rows)==3
    assert rows[0]['price']==4.5
    assert rows[2]['unit']=='bag'
    assert market_data._num('N/A') is None
    assert all(x['source']==market_data.MOFA_SOURCE for x in rows)


def test_market_unsupported_rejected():
    with pytest.raises(ValueError,match='unsupported'):
        market_data.normalize_rows('county,goods,foo\nA,B,4')
    with pytest.raises(ValueError,match='No verifiable'):
        market_data.normalize_rows('commodity,market,price,unit,date\nMaize,Kumasi,none,kg,2025-11-04')


def test_market_database_and_endpoints(monkeypatch,tmp_path):
    monkeypatch.setattr(market_data,'DB',tmp_path/'market.sqlite3')
    report=market_data.import_csv(SAMPLE_CSV)
    assert report['imported']==3
    c=TestClient(main.app)
    rows=c.get('/api/markets',params={'crop':'maize'}).json()['records']
    assert len(rows)==1 and rows[0]['stale'] is True
    scenario=c.post('/api/markets/gross-margin',json={'crop':'Maize','market':'Kejetia','observedAt':'2025-11-04','areaHectares':2,'expectedYieldKgPerHectare':1000,'variableCostGHS':2000})
    assert scenario.status_code==200 and scenario.json()['estimatedGrossMarginGHS']==7000
    invalid=c.post('/api/markets/gross-margin',json={'crop':'Yam','market':'Kumasi','observedAt':'2025-11-04','areaHectares':2,'expectedYieldKgPerHectare':1000,'variableCostGHS':2000})
    assert invalid.status_code==422  # bag units are never treated as kg.


def test_market_no_data_safe(monkeypatch,tmp_path):
    monkeypatch.setattr(market_data,'DB',tmp_path/'missing.sqlite3')
    async def source_down(force=False):
        return {'status':'source_unavailable'}
    monkeypatch.setattr(market_data,'refresh_official',source_down)
    result=TestClient(main.app).get('/api/markets').json()
    assert result['status']=='unavailable' and result['records']==[]


def test_empty_store_imports_official_prices_on_first_request(monkeypatch,tmp_path):
    # Serverless cold starts begin with an empty /tmp database.
    monkeypatch.setattr(market_data,'DB',tmp_path/'cold.sqlite3')
    calls=[]
    async def official(force=False):
        calls.append(force)
        return {'status':'imported',**market_data.import_csv(SAMPLE_CSV)}
    monkeypatch.setattr(market_data,'refresh_official',official)
    c=TestClient(main.app)
    rows=c.get('/api/markets',params={'crop':'cowpea'}).json()['records']
    assert [r['market'] for r in rows]==['Techiman']
    c.get('/api/markets',params={'crop':'maize'})
    assert len(calls)==1  # Only an empty store triggers an import.


def test_satellite_needs_setup(monkeypatch):
    monkeypatch.delenv('Agronex_EE_PROJECT',raising=False)
    result=TestClient(main.app).get('/api/satellite',params={'lat':6.69,'lon':-1.62}).json()
    assert result['soilMoisture']['status']=='needs_setup'
    assert result['recentRain']['status']=='needs_setup'
    assert TestClient(main.app).get('/api/satellite',params={'lat':999,'lon':0}).status_code==422


def test_satellite_real_adapter_mocked_transport(monkeypatch):
    monkeypatch.setenv('Agronex_EE_PROJECT','test-project')
    async def instant(fn,*args):
        return {'status':'available','observedAt':'2026-11-14','source':'Synthetic unit test only'}
    monkeypatch.setattr(satellite_data.asyncio,'to_thread',instant)
    monkeypatch.setattr(satellite_data.services,'read_cache',lambda key:None)
    monkeypatch.setattr(satellite_data.services,'write_cache',lambda *args:None)
    out=asyncio.run(satellite_data.get_satellite(6.7,-1.6))
    assert out['soilMoisture']['status']=='available' and out['recentRain']['status']=='available'


def test_plan_comparison_requires_all_data(monkeypatch,tmp_path):
    from backend import finance
    monkeypatch.setattr(market_data,'DB',tmp_path/'market.sqlite3')
    market_data.import_csv(SAMPLE_CSV)
    report={'options':[{'id':'balanced','name':'Balanced','seasons':[{'crop':'maize','cropName':'Maize','season':'Major'}]},
                       {'id':'rest','name':'Rest','seasons':[{'crop':None,'cropName':'Rest','season':'Minor'}]}]}
    empty=finance.compare_plan(report,{},1)
    assert all(not r['complete'] for r in empty['plans'])
    assert all(r['estimatedGrossMarginGHS'] is None for r in empty['plans'])
    args={'maize':{'cropLabel':'Maize','market':'Kejetia','observedAt':'2025-11-04','priceType':'retail',
                   'yieldKgPerHa':1000,'variableCostGHSPerHa':2000}}
    done=finance.compare_plan(report,args,2,rest_cost_ghs_per_ha=150)
    assert done['plans'][0]['estimatedGrossMarginGHS']==5000
    assert done['plans'][1]['estimatedGrossMarginGHS']==-300


def test_modelled_soil_requires_real_provider_value(monkeypatch):
    from backend import services
    monkeypatch.setattr(services,'read_cache',lambda k:None)
    monkeypatch.setattr(services,'write_cache',lambda *args:None)
    async def valid_response(*args,**kwargs):
        return {'current':{'time':'2026-11-14T12:00','soil_moisture_0_to_1cm':0.28}}
    monkeypatch.setattr(services,'request_json',valid_response)
    result=asyncio.run(satellite_data.get_model_soil(6.7,-1.6))
    assert 'not NASA' in result['source']
    assert result['valueFraction']==0.28
    async def bad_response(*args,**kwargs):
        return {'current':{'time':'2026-11-14T12:00','soil_moisture_0_to_1cm':None}}
    monkeypatch.setattr(services,'request_json',bad_response)
    with pytest.raises(services.ProviderUnavailable):
        asyncio.run(satellite_data.get_model_soil(6.7,-1.6))
