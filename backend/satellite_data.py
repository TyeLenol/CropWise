"""NASA SMAP and GPM observation adapters through authorized Earth Engine.

A missing Earth Engine project/credentials is *not* simulated. Surface moisture
is coarse regional context, not an irrigation sensor or a plot measurement.
"""
from __future__ import annotations

import asyncio
from datetime import datetime, timezone, timedelta
from math import isfinite
import os
import threading
from pathlib import Path

from backend import services

SMAP_COLLECTION='NASA/SMAP/SPL3SMP_E/006'
GPM_COLLECTION='NASA/GPM_L3/IMERG_V07'
_ee_init_lock=threading.Lock()
_ee_project_initialized=None


def valid_location(lat, lon):
    if not all(isinstance(x,(int,float)) and not isinstance(x,bool) and isfinite(x) for x in (lat,lon)) or not -90 <= lat <= 90 or not -180 <= lon <= 180:
        raise ValueError('Invalid location coordinates.')


def _ee():
    try:
        import ee
    except ImportError as exc:
        raise RuntimeError('Install optional Earth Engine package: python -m pip install -r requirements-satellite.txt') from exc
    project=os.environ.get('CROPWISE_EE_PROJECT')
    if not project:
        raise RuntimeError('Earth Engine is not configured. Set CROPWISE_EE_PROJECT after authorizing Earth Engine.')
    key=os.environ.get('GOOGLE_APPLICATION_CREDENTIALS')
    global _ee_project_initialized
    with _ee_init_lock:
        if _ee_project_initialized==project:
            return ee
        try:
            if key:
                import google.auth
                credentials, _ = google.auth.default()
                ee.Initialize(credentials=credentials, project=project)
            else:
                ee.Initialize(project=project)
            _ee_project_initialized=project
        except Exception as exc:
            raise RuntimeError('Earth Engine authentication failed. Check account authorization and project ID.') from exc
    return ee


def _fetch_smap_sync(lat, lon):
    ee=_ee()
    point=ee.Geometry.Point([lon,lat])
    now=datetime.now(timezone.utc)
    since=(now-timedelta(days=16)).strftime('%Y-%m-%d')
    until=(now+timedelta(days=1)).strftime('%Y-%m-%d')
    # Sort newest first; at least some observations will be missing due to
    # retrieval quality/cloud/water. Never extrapolate masked values.
    images=ee.ImageCollection(SMAP_COLLECTION).filterDate(since,until).filterBounds(point).sort('system:time_start',False).limit(15)
    def sample(img):
        img=ee.Image(img)
        measurements=img.select(['soil_moisture_am','retrieval_qual_flag_am']).reduceRegion(
            reducer=ee.Reducer.first(),geometry=point,scale=9000,maxPixels=5000)
        return ee.Dictionary({'date':img.date().format('YYYY-MM-dd'), 'measurements':measurements})
    observations=images.toList(15).map(sample).getInfo()
    if not observations: raise RuntimeError('NASA SMAP has no available observations for the selected location in the last 16 days.')
    for entry in observations:
        fields=entry.get('measurements') or {}
        moisture=fields.get('soil_moisture_am')
        quality=fields.get('retrieval_qual_flag_am')
        if quality is None or moisture is None: continue
        if int(quality)==0 and isinstance(moisture,(int,float)) and isfinite(moisture) and 0<=moisture<=0.7:
            observed=str(entry.get('date'))
            age=(now.date()-datetime.fromisoformat(observed).date()).days
            return {'status':'available', 'source':'NASA SMAP SPL3SMP_E v6 via Google Earth Engine',
                'valueFraction':round(float(moisture),4), 'unit':'m³/m³', 'observedAt':observed,
                'ageDays':age,'stale':age>7, 'quality':'AM retrieval quality flag = 0 (acceptable)',
                'pixelSizeKm':9,'spatialScope':'Regional satellite grid (~9 km posted cell; effective sensing footprint coarser)',
                'message':'Regional surface-soil moisture, not a measurement of your farm or plant root zone. Do not irrigate solely from this value.',
                'sourceUrl':'https://developers.google.com/earth-engine/datasets/catalog/NASA_SMAP_SPL3SMP_E_006'}
    raise RuntimeError('Recent SMAP passes had no valid quality-controlled soil moisture at this location.')


def _fetch_gpm_sync(lat,lon):
    ee=_ee()
    point=ee.Geometry.Point([lon,lat])
    now=datetime.now(timezone.utc)
    # Last complete UTC day (not an incomplete "today" accumulation).
    end=datetime(now.year,now.month,now.day,tzinfo=timezone.utc)
    start=end-timedelta(days=1)
    data=ee.ImageCollection(GPM_COLLECTION).filterDate(start.isoformat(),end.isoformat()).filterBounds(point).select('precipitation')
    count=int(data.size().getInfo())
    if count<40: raise RuntimeError('NASA GPM observations are incomplete for the latest complete UTC day; no daily rainfall total shown.')
    # IMERG precipitation is a rate in mm/hr for each half-hour interval.
    value=data.sum().multiply(0.5).reduceRegion(ee.Reducer.first(),point,11132,maxPixels=5000).get('precipitation').getInfo()
    if not isinstance(value,(float,int)) or not isfinite(value) or value<0 or value>2000:
        raise RuntimeError('GPM rainfall total was invalid or missing at the selected location.')
    return {'status':'available','source':'NASA GPM IMERG V07 via Google Earth Engine',
        'observedAt':start.date().isoformat(),'period':'Previous complete UTC day','rainfallMm':round(float(value),1),
        'samples':count,'pixelSizeKm':11.1,
        'message':'Satellite-estimated regional rain, not a field rain-gauge measurement.',
        'sourceUrl':'https://developers.google.com/earth-engine/datasets/catalog/NASA_GPM_L3_IMERG_V07'}


async def get_satellite(lat,lon):
    valid_location(lat,lon)
    key=f'satellite-v1:{lat:.2f}:{lon:.2f}'
    cached=services.read_cache(key)
    if cached: return cached
    if not os.environ.get('CROPWISE_EE_PROJECT'):
        return {'soilMoisture':{'status':'needs_setup','message':'NASA SMAP needs a registered Earth Engine project and server credentials.'},
                'recentRain':{'status':'needs_setup','message':'NASA GPM satellite estimates need the same Earth Engine access.'},
                'setupUrl':'https://developers.google.com/earth-engine/guides/auth',
                'notice':'No satellite observations were substituted or inferred.'}
    async def collect(method):
        try: return await asyncio.wait_for(asyncio.to_thread(method,lat,lon),timeout=42)
        except (Exception,asyncio.TimeoutError) as exc:
            return {'status':'unavailable','message':str(exc)[:250] or 'Satellite observation unavailable.'}
    soil,rain=await asyncio.gather(collect(_fetch_smap_sync),collect(_fetch_gpm_sync))
    result={'soilMoisture':soil,'recentRain':rain,
            'notice':'Regional observations have independent dates and grids. Check crop roots locally before irrigation.'}
    # Avoid caching transient/auth errors for hours.
    if soil.get('status')=='available' or rain.get('status')=='available':
        services.write_cache(key,result,6*3600)
    return result

async def get_model_soil(lat,lon):
    """Model-estimated topsoil water, never represented as NASA or a field sensor."""
    valid_location(lat,lon)
    key=f'model-soil-v2:{lat:.2f}:{lon:.2f}'
    cached=services.read_cache(key)
    if cached: return cached
    raw=await services.request_json('https://api.open-meteo.com/v1/forecast',{
        'latitude':lat,'longitude':lon,'current':'soil_moisture_0_to_1cm',
        'forecast_days':1,'timezone':'auto'}, timeout=18)
    if raw.get('error'):
        raise services.ProviderUnavailable(str(raw.get('reason') or 'Soil model unavailable.'))
    current=raw.get('current') or {}
    value=current.get('soil_moisture_0_to_1cm')
    stamp=current.get('time')
    if not (isinstance(value,(int,float)) and not isinstance(value,bool) and isfinite(value)
            and 0<=value<=0.7 and isinstance(stamp,str) and stamp):
        raise services.ProviderUnavailable('Open-Meteo has no valid current modelled topsoil moisture at this location.')
    out={'status':'available','source':'Open-Meteo numerical weather model (not NASA SMAP)',
         'valueFraction':round(value,4),'unit':'m³/m³','modelTime':stamp,
         'depth':'0–1 cm topsoil model layer',
         'message':'Modelled regional surface soil moisture, not a field measurement, crop stress diagnosis, or an irrigation instruction.',
         'sourceUrl':'https://open-meteo.com/en/docs'}
    services.write_cache(key,out,1800)
    return out
