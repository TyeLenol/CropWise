"""Run with: python -m uvicorn backend.main:app --reload"""

from pathlib import Path
from math import isfinite
# Backend-only .env is loaded before satellite and external integrations.
from backend import config

from fastapi import FastAPI, HTTPException, Query
from pydantic import BaseModel, Field
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from backend import services, climate, crops

from backend.config import ROOT
from fastapi.middleware.cors import CORSMiddleware

FRONTEND = ROOT / "frontend"
REACT_DIST = ROOT / "web" / "dist"
REACT_ASSETS = REACT_DIST / "assets"
app = FastAPI(title="Agronex API", version="0.5.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

if FRONTEND.is_dir():
    app.mount("/static", StaticFiles(directory=str(FRONTEND)), name="static")
if REACT_ASSETS.is_dir():
    app.mount("/assets", StaticFiles(directory=str(REACT_ASSETS), check_dir=False), name="react-assets")
# Self-hosted crop and Home photos (web/public/crops, web/public/photos).
for _folder in ("crops", "photos"):
    if (REACT_DIST / _folder).is_dir():
        app.mount(f"/{_folder}", StaticFiles(directory=str(REACT_DIST / _folder)), name=f"react-{_folder}")



@app.get("/", include_in_schema=False)
def home():
    landing = ROOT / "Landing page.html"
    if landing.is_file():
        return FileResponse(landing)
    return FileResponse(REACT_DIST / "index.html" if (REACT_DIST / "index.html").is_file() else FRONTEND / "index.html")


@app.get("/app", include_in_schema=False)
@app.get("/app/", include_in_schema=False)
def app_home():
    return FileResponse(REACT_DIST / "index.html" if (REACT_DIST / "index.html").is_file() else FRONTEND / "index.html")


@app.get("/manifest.webmanifest", include_in_schema=False)
def react_manifest():
    manifest = REACT_DIST / "manifest.webmanifest"
    if not manifest.exists():
        raise HTTPException(status_code=404, detail="Build the React frontend to enable the app manifest.")
    return FileResponse(manifest, media_type="application/manifest+json")


@app.get("/service-worker.js", include_in_schema=False)
def react_service_worker():
    worker = REACT_DIST / "service-worker.js"
    if not worker.exists():
        raise HTTPException(status_code=404, detail="Build the React frontend to enable the PWA service worker.")
    return FileResponse(worker, media_type="application/javascript", headers={"Service-Worker-Allowed": "/"})


@app.get("/landing", include_in_schema=False)
@app.get("/about", include_in_schema=False)
def landing_page():
    landing = ROOT / "Landing page.html"
    if landing.is_file():
        return FileResponse(landing)
    return RedirectResponse(url="/")


@app.get("/Agronex-icon.svg", include_in_schema=False)
def Agronex_icon():
    # The icon file is named cropwise-icon.svg; the service worker precaches
    # this URL, and a 404 here stopped the worker from installing at all.
    candidates = [REACT_DIST / name for name in ("Agronex-icon.svg", "cropwise-icon.svg")]
    candidates += [ROOT / "web" / "public" / name for name in ("Agronex-icon.svg", "cropwise-icon.svg")]
    icon = next((c for c in candidates if c.exists()), candidates[0])
    if not icon.exists():
        raise HTTPException(status_code=404, detail="Build the React frontend to enable the app icon.")
    return FileResponse(icon)


@app.get("/agronex_link.png", include_in_schema=False)
def agronex_link():
    img = ROOT / "agronex_link.png"
    if not img.exists():
        img = REACT_DIST / "agronex_link.png"
    if not img.exists():
        raise HTTPException(status_code=404, detail="agronex_link.png not found")
    return FileResponse(img, media_type="image/png")


@app.get("/agronex-app-screen.jpg", include_in_schema=False)
def agronex_app_screen():
    for d in [ROOT, REACT_DIST, ROOT / "web" / "public"]:
        f = d / "agronex-app-screen.jpg"
        if f.is_file():
            return FileResponse(f, media_type="image/jpeg")
    raise HTTPException(status_code=404, detail="agronex-app-screen.jpg not found")


@app.get("/favicon.ico", include_in_schema=False)
def favicon_ico():
    fav = ROOT / "favicon_io(1)" / "favicon.ico"
    if not fav.exists():
        fav = REACT_DIST / "favicon.ico"
    if fav.exists():
        return FileResponse(fav, media_type="image/x-icon")
    raise HTTPException(status_code=404, detail="favicon not found")


@app.get("/favicon-{size}.png", include_in_schema=False)
def favicon_size(size: str):
    filename = f"favicon-{size}.png"
    for d in [ROOT / "favicon_io(1)", REACT_DIST, ROOT / "web" / "public"]:
        f = d / filename
        if f.is_file():
            return FileResponse(f, media_type="image/png")
    raise HTTPException(status_code=404, detail="Favicon not found")


@app.get("/apple-touch-icon.png", include_in_schema=False)
def apple_touch_icon():
    for d in [ROOT / "favicon_io(1)", REACT_DIST, ROOT / "web" / "public"]:
        f = d / "apple-touch-icon.png"
        if f.is_file():
            return FileResponse(f, media_type="image/png")
    raise HTTPException(status_code=404, detail="apple-touch-icon not found")


@app.get("/android-chrome-{size}.png", include_in_schema=False)
def android_chrome(size: str):
    filename = f"android-chrome-{size}.png"
    for d in [ROOT / "favicon_io(1)", REACT_DIST, ROOT / "web" / "public"]:
        f = d / filename
        if f.is_file():
            return FileResponse(f, media_type="image/png")
    raise HTTPException(status_code=404, detail="Icon not found")


@app.get("/site.webmanifest", include_in_schema=False)
def site_manifest():
    for d in [ROOT / "favicon_io(1)", REACT_DIST, ROOT / "web" / "public"]:
        f = d / "site.webmanifest"
        if f.is_file():
            return FileResponse(f, media_type="application/manifest+json")
    raise HTTPException(status_code=404, detail="site.webmanifest not found")


@app.get("/icon-192.png", include_in_schema=False)
def icon_192():
    icon = REACT_DIST / "icon-192.png"
    if not icon.exists():
        raise HTTPException(status_code=404, detail="Build the React frontend to enable the app icon.")
    return FileResponse(icon)


@app.get("/icon-512.png", include_in_schema=False)
def icon_512():
    icon = REACT_DIST / "icon-512.png"
    if not icon.exists():
        raise HTTPException(status_code=404, detail="Build the React frontend to enable the app icon.")
    return FileResponse(icon)


@app.get("/api/health")
def health():
    return {"status": "ok", "stage": 3}


@app.get("/api/geocode")
async def geocode(q: str = Query(min_length=2, max_length=80)):
    query = q.strip()
    if len(query) < 2:
        raise HTTPException(status_code=422, detail="Enter at least two letters of a place name.")
    try:
        return {"results": await services.search_places(query)}
    except services.ProviderUnavailable:
        raise HTTPException(
            status_code=503,
            detail="Place search is temporarily unavailable. Enter your latitude and longitude manually.",
        )


@app.get("/api/reverse")
async def reverse(lat: float, lon: float):
    if not (isfinite(lat) and isfinite(lon) and -90 <= lat <= 90 and -180 <= lon <= 180):
        raise HTTPException(status_code=422, detail="Coordinates are outside the valid range.")
    try:
        return await services.reverse_place(lat, lon)
    except services.ProviderUnavailable:
        raise HTTPException(
            status_code=503,
            detail="Could not identify the place name. You can still use or edit the coordinates.",
        )


@app.get("/api/climate")
async def get_climate(lat: float, lon: float):
    if not (isfinite(lat) and isfinite(lon) and -90 <= lat <= 90 and -180 <= lon <= 180):
        raise HTTPException(status_code=422, detail="Enter valid latitude and longitude.")
    try:
        return await climate.climate_report(lat, lon)
    except services.ProviderUnavailable as exc:
        raise HTTPException(status_code=503, detail=str(exc))


class SuitabilityRequest(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    soil_type: str = "unknown"
    irrigation: bool = False
    farm_size_hectares: float | None = Field(default=None, gt=0)


@app.get("/api/crops")
def get_crop_catalog():
    """Editable crop reference data. No NASA data is included or simulated."""
    return crops.CATALOG


@app.post("/api/suitability")
async def suitability(payload: SuitabilityRequest):
    if not (isfinite(payload.latitude) and isfinite(payload.longitude)):
        raise HTTPException(status_code=422, detail="Enter valid coordinates.")
    if payload.soil_type not in crops.SOILS:
        raise HTTPException(status_code=422, detail="Soil type must be sandy, loam, clay, or unknown.")
    try:
        # NASA raw responses are cached by climate.py; repeats don't refetch.
        report = await climate.climate_report(payload.latitude, payload.longitude)
        return crops.build_report(report, payload.soil_type, payload.irrigation)
    except services.ProviderUnavailable as exc:
        raise HTTPException(status_code=503, detail=f"NASA climate unavailable: {exc}")
    except (climate.ClimateDataError, ValueError) as exc:
        raise HTTPException(status_code=422, detail=f"Cannot score this location: {exc}")

# Mobile-first farm monitoring: separate from existing NASA and rotation logic.
from backend import farm_monitor, farm_profile
from fastapi import Header

class MappedFarmRequest(BaseModel):
    name: str
    coordinates: list[list[float]] | None = None
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    existingPlannerSessionId: str | None = None

class LinkMappedPlannerRequest(BaseModel):
    plannerSessionId: str

class BoundaryRequest(BaseModel):
    coordinates: list[list[float]]

@app.get('/api/weather')
async def weather(lat: float, lon: float):
    try:
        return await farm_monitor.get_weather(lat, lon)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    except services.ProviderUnavailable as exc:
        raise HTTPException(status_code=503, detail=f'Weather forecast unavailable: {exc}')

@app.get('/api/mapped-farms')
def mapped_farms(x_Agronex_session: str = Header(...)):
    try:
        return farm_monitor.list_farms(x_Agronex_session)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))

@app.post('/api/mapped-farms')
def new_mapped_farm(payload: MappedFarmRequest, x_Agronex_session: str = Header(...)):
    try:
        return farm_monitor.add_farm(x_Agronex_session, payload.name, payload.coordinates, payload.latitude, payload.longitude, payload.existingPlannerSessionId)
    except (ValueError, farm_profile.FarmProfileError) as exc:
        raise HTTPException(status_code=422, detail=str(exc))

@app.patch('/api/mapped-farms/{farm_id}/boundary')
def update_mapped_boundary(farm_id: str, payload: BoundaryRequest, x_Agronex_session: str = Header(...)):
    try:
        return farm_monitor.update_boundary(x_Agronex_session, farm_id, payload.coordinates)
    except ValueError as exc:
        raise HTTPException(422, str(exc))

@app.get('/api/mapped-farms/{farm_id}/summary')
def mapped_farm_summary(farm_id: str, x_Agronex_session: str = Header(...)):
    try:
        return farm_monitor.farm_summary(x_Agronex_session, farm_id)
    except ValueError as exc:
        raise HTTPException(422, str(exc))

@app.patch('/api/mapped-farms/{farm_id}/planner')
def link_mapped_planner(farm_id: str, payload: LinkMappedPlannerRequest, x_Agronex_session: str = Header(...)):
    try:
        return farm_monitor.link_planner(x_Agronex_session, farm_id, payload.plannerSessionId)
    except (ValueError, farm_profile.FarmProfileError) as exc:
        raise HTTPException(status_code=422, detail=str(exc))

@app.delete('/api/mapped-farms/{farm_id}')
def delete_mapped_farm(farm_id: str, x_Agronex_session: str = Header(...)):
    try:
        return farm_monitor.remove_farm(x_Agronex_session,farm_id)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))

# Stage 4: farm intake only. Existing stages 1–3 remain unchanged.
from backend import farm_profile

class FarmContextRequest(BaseModel):
    sessionId: str
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    selectedCrops: list[str]


class FarmProfileRequest(BaseModel):
    sessionId: str
    farmProfile: dict
    finalize: bool = False
    context: dict | None = None


class RehydrateProfileRequest(BaseModel):
    sessionId: str
    context: dict
    farmProfile: dict | None = None
    completed: bool = False
    updatedAt: str | None = Field(default=None, max_length=40)


class RehydrateRotationRequest(BaseModel):
    sessionId: str
    report: dict


@app.post('/api/farm-profile/context')
async def initialize_farm_context(payload: FarmContextRequest):
    if not (isfinite(payload.latitude) and isfinite(payload.longitude)):
        raise HTTPException(422, 'Enter valid farm coordinates.')
    try:
        # Resolve season IDs directly from the real Stage 2 NASA climate routine.
        report = await climate.climate_report(payload.latitude, payload.longitude)
        return farm_profile.create_context(payload.sessionId,
            {'latitude': report['location']['latitude'], 'longitude': report['location']['longitude']},
            payload.selectedCrops, report['seasons']['seasons'], report['period'], report['primary_source'])
    except (farm_profile.FarmProfileError, climate.ClimateDataError) as exc:
        raise HTTPException(422, str(exc))
    except services.ProviderUnavailable as exc:
        raise HTTPException(503, str(exc))

@app.patch('/api/mapped-farms/{farm_id}/boundary')
def update_mapped_boundary(farm_id: str, payload: BoundaryRequest, x_Agronex_session: str = Header(...)):
    try:
        return farm_monitor.update_boundary(x_Agronex_session, farm_id, payload.coordinates)
    except ValueError as exc:
        raise HTTPException(422, str(exc))

@app.get('/api/mapped-farms/{farm_id}/summary')
def mapped_farm_summary(farm_id: str, x_Agronex_session: str = Header(...)):
    try:
        return farm_monitor.farm_summary(x_Agronex_session, farm_id)
    except ValueError as exc:
        raise HTTPException(422, str(exc))
    except services.ProviderUnavailable as exc:
        raise HTTPException(503, f'Cannot verify growing seasons from NASA: {exc}')


@app.get('/api/farm-profile')
def get_farm_profile(session_id: str):
    try:
        return farm_profile.get(session_id)
    except farm_profile.FarmProfileError as exc:
        raise HTTPException(404, str(exc))


@app.post('/api/farm-profile')
def save_farm_profile(payload: FarmProfileRequest):
    try:
        return farm_profile.save(payload.sessionId, payload.farmProfile, payload.finalize, context=payload.context)
    except farm_profile.FarmProfileError as exc:
        raise HTTPException(422, str(exc))


@app.post('/api/farm-profile/rehydrate')
def rehydrate_farm_profile(payload: RehydrateProfileRequest):
    try:
        return farm_profile.rehydrate(payload.sessionId, payload.context, payload.farmProfile, payload.completed, payload.updatedAt)
    except farm_profile.FarmProfileError as exc:
        raise HTTPException(422, str(exc))


@app.post('/api/rotation/rehydrate')
def rehydrate_rotation_plan(payload: RehydrateRotationRequest):
    try:
        return rotation.rehydrate_plan(payload.sessionId, payload.report)
    except rotation.RotationError as exc:
        raise HTTPException(422, str(exc))

# Stage 5: rotation planner. Existing Stage 1–4 routes and algorithms are unchanged.
from backend import rotation
from fastapi.responses import Response

class RotationGenerateRequest(BaseModel):
    sessionId: str
    context: dict | None = None
    farmProfile: dict | None = None

class RotationSwapRequest(BaseModel):
    sessionId: str
    optionId: str
    actions: list[str]

class RotationPdfRequest(BaseModel):
    sessionId: str
    optionId: str

async def _rotation_sources(saved):
    """Use actual Stage-2 climate and the existing Stage-3 suitability engine."""
    lat = saved['context']['location']['latitude']
    lon = saved['context']['location']['longitude']
    try:
        measured = await climate.climate_report(lat, lon)
        profile = saved['farmProfile']
        soil = (profile.get('soil') or {}).get('type') or 'unknown'
        irrigation = profile.get('water') in ('some_irrigation', 'full_irrigation')
        scored = crops.build_report(measured, soil, irrigation)
        return measured, scored
    except services.ProviderUnavailable as exc:
        raise HTTPException(503, f'NASA climate data unavailable: {exc}. No rotation plan was generated.')
    except (ValueError, climate.ClimateDataError) as exc:
        raise HTTPException(422, f'Cannot use the detected climate seasons: {exc}')

@app.post('/api/rotation/generate')
async def generate_rotation(payload: RotationGenerateRequest):
    try:
        saved = rotation.ensure_complete(payload.sessionId, context=payload.context, profile=payload.farmProfile)
        measured, scored = await _rotation_sources(saved)
        result = rotation.generate(saved, measured, scored)
        return rotation.store_plan(saved, result)
    except (rotation.RotationError, farm_profile.FarmProfileError) as exc:
        raise HTTPException(422, str(exc))

@app.get('/api/rotation')
def saved_rotation(session_id: str):
    try:
        saved = rotation.ensure_complete(session_id)
        report = rotation.get_plan(saved)
        if report is None:
            raise HTTPException(404, 'No current saved rotation plan. Generate one from Stage 5.')
        return report
    except (rotation.RotationError, farm_profile.FarmProfileError) as exc:
        raise HTTPException(422, str(exc))

@app.post('/api/rotation/choose')
def choose_rotation(payload: RotationPdfRequest):
    try:
        return rotation.choose(rotation.ensure_complete(payload.sessionId), payload.optionId)
    except (rotation.RotationError, farm_profile.FarmProfileError) as exc:
        raise HTTPException(422, str(exc))

@app.post('/api/rotation/swap')
async def swap_rotation(payload: RotationSwapRequest):
    try:
        saved = rotation.ensure_complete(payload.sessionId)
        existing = rotation.get_plan(saved)
        if not existing:
            raise rotation.RotationError('Generate a plan before changing crops.')
        option = next((o for o in existing['options'] if o['id'] == payload.optionId), None)
        if not option:
            raise rotation.RotationError('Select an existing plan to edit.')
        # Previously approved auxiliary legumes may be removed, never silently expanded.
        approved = {s['crop'] for s in option['seasons'] if s.get('soilHealthAddition')}
        measured, scored = await _rotation_sources(saved)
        checked = rotation.validate_swap(saved, measured, scored, payload.actions, approved)
        if not checked['valid']:
            return checked
        saved_report = rotation.update_option(saved, payload.optionId, checked['seasons'])
        return {'valid': True, 'errors': [], 'option': next(o for o in saved_report['options'] if o['id'] == payload.optionId)}
    except (rotation.RotationError, farm_profile.FarmProfileError) as exc:
        raise HTTPException(422, str(exc))

@app.post('/api/rotation/pdf')
def rotation_pdf(payload: RotationPdfRequest):
    try:
        saved = rotation.ensure_complete(payload.sessionId)
        report = rotation.get_plan(saved)
        if not report:
            raise rotation.RotationError('No saved plan. Generate your plan first.')
        option = next((o for o in report['options'] if o['id'] == payload.optionId), None)
        if not option:
            raise rotation.RotationError('That plan was not found.')
        raw = rotation.pdf_bytes(saved, option)
        return Response(content=raw,media_type='application/pdf',
                        headers={'Content-Disposition':'attachment; filename="Agronex_Rotation_Plan.pdf"'})
    except (rotation.RotationError, farm_profile.FarmProfileError) as exc:
        raise HTTPException(422, str(exc))

# Evidence-backed optional integrations. No replacement of Stage 1–5 science.
from backend import market_data, satellite_data
from datetime import datetime, timezone

@app.get('/api/markets')
async def market_observations(crop: str = Query(default='',max_length=60),
                        market: str = Query(default='',max_length=60),
                        limit: int = Query(default=80,ge=1,le=150)):
    """Source-attributed, dated records. A missing dataset is an empty result.

    Serverless hosts (Vercel) start with an empty /tmp database, so nothing had
    ever been imported in production and every crop showed "No verified record
    yet". When the store is completely empty, try the official import once
    (still limited to one attempt per week per instance by refresh_official).
    """
    if not market_data.has_any_prices():
        await market_data.refresh_official()
    return market_data.get_prices(crop,market,limit)

@app.post('/api/markets/refresh')
async def refresh_market_observations():
    """Attempt official CSV retrieval at most weekly; cannot force repeated fetches."""
    return await market_data.refresh_official()

@app.get('/api/satellite')
async def satellite_observations(lat: float, lon: float):
    try:
        return await satellite_data.get_satellite(lat,lon)
    except ValueError as exc:
        raise HTTPException(status_code=422,detail=str(exc))

class MarginRequest(BaseModel):
    crop: str = Field(min_length=1,max_length=100)
    market: str = Field(min_length=1,max_length=100)
    observedAt: str = Field(min_length=10,max_length=10)
    areaHectares: float = Field(gt=0,le=10000)
    expectedYieldKgPerHectare: float = Field(gt=0,le=100000)
    variableCostGHS: float = Field(ge=0,le=1e9)

@app.post('/api/markets/gross-margin')
def margin_scenario(payload: MarginRequest):
    """Optional *user-supplied* yield and costs; never fabricates future crop income.

    Market observations are retail/wholesale indicators, not a forecast
    or necessarily the farmgate price a farmer will actually receive.
    """
    matches=market_data.get_prices(payload.crop,payload.market,150)['records']
    item=next((x for x in matches if x['crop'].casefold()==payload.crop.casefold() and
               x['market'].casefold()==payload.market.casefold() and x['observedAt']==payload.observedAt and
               x['unit'].lower().replace(' ','') in ('kg','ghs/kg','perkg','1kg','kilogram')),None)
    if item is None:
        raise HTTPException(status_code=422,detail='No verified GHS-per-kg observation found for that crop, market and date. Cannot estimate gross margin.')
    kg=payload.areaHectares*payload.expectedYieldKgPerHectare
    revenue=kg*item['price']
    return {'estimatedRevenueGHS':round(revenue,2),
            'estimatedGrossMarginGHS':round(revenue-payload.variableCostGHS,2),
            'assumedHarvestKg':round(kg,1),'areaHectares':payload.areaHectares,
            'priceObservation':item,'yieldSource':'Farmer-entered assumption',
            'costSource':'Farmer-entered assumption',
            'warning':'Illustrative scenario only: '+item['priceType']+' market prices are not guaranteed farmgate selling prices. Neither future market price nor harvest yield is predicted.'}

@app.get('/api/model-soil')
async def model_soil_moisture(lat:float,lon:float):
    try:
        return await satellite_data.get_model_soil(lat,lon)
    except ValueError as exc:
        raise HTTPException(422,str(exc))
    except services.ProviderUnavailable as exc:
        raise HTTPException(503,f'Soil-moisture model unavailable: {exc}')

from backend import finance
class FinanceCompareRequest(BaseModel):
    sessionId: str
    areaHectares: float = Field(gt=0,le=10000)
    restCostGHSPerHa: float | None = Field(default=None,ge=0,le=1e8)
    assumptions: dict[str,dict]

@app.post('/api/rotation/finance')
def compare_rotation_finances(payload: FinanceCompareRequest):
    try:
        saved=rotation.ensure_complete(payload.sessionId)
        report=rotation.get_plan(saved)
        if not report:
            raise HTTPException(404,'Complete and save the rotation plan before estimating income.')
        return finance.compare_plan(report,payload.assumptions,payload.areaHectares,payload.restCostGHSPerHa)
    except (rotation.RotationError,farm_profile.FarmProfileError) as exc:
        raise HTTPException(422,str(exc))

@app.get('/api/integration-status')
def integration_status():
    import os
    markets=market_data.get_prices(limit=1)
    return {'nasaPOWER':{'status':'implemented','note':'Requests NASA POWER when a user requests climate; live response depends on NASA availability.'},
            'weatherForecast':{'status':'implemented','source':'Open-Meteo; live requests can fail.'},
            'modelSoilMoisture':{'status':'implemented','source':'Open-Meteo, explicitly NOT NASA SMAP'},
            'nasaSMAP':{'status':'configured' if os.environ.get('Agronex_EE_PROJECT') else 'needs_credentials',
                        'source':'NASA SMAP via Google Earth Engine; auth and live sampling still required'},
            'nasaGPM':{'status':'configured' if os.environ.get('Agronex_EE_PROJECT') else 'needs_credentials',
                       'source':'NASA GPM IMERG via Google Earth Engine'},
            'ghanaMarkets':{'status':'records_available' if markets['records'] else 'no_records',
                            'lastImportedAt':markets['lastImportedAt'],'source':markets['sourcePage']},
            'language':{'status':'khaya_configured' if khaya.status()['configured'] else 'khaya_setup_needed', 'note':'Native-language machine translation and Khaya TTS need native-speaker review'},
            'cropScoring':{'status':'prototype_unvalidated','note':'Long-cycle crops are no longer shown as comparable seasonal scores in React.'}}


# Khaya local-language access: translating only the presentation, never crop science.
from backend import khaya
from fastapi import Response
from typing import Literal

class TranslateTextRequest(BaseModel):
    text: str = Field(min_length=1,max_length=1000)
    language: Literal['en','tw','ga','ee','atw']

class TranslateBatchRequest(BaseModel):
    texts: list[str] = Field(max_length=24)
    language: Literal['en','tw','ga','ee','atw']

class SpeakRequest(BaseModel):
    text: str = Field(min_length=1,max_length=850)
    language: Literal['en','tw','ga','ee','atw']
    speaker_id: Literal['female','male_low','male_high']='female'

@app.get('/api/language/status')
def khaya_status():
    return khaya.status()

@app.post('/api/language/translate')
async def khaya_translate(payload:TranslateTextRequest):
    try:return await khaya.translate(payload.text,payload.language)
    except ValueError as exc:raise HTTPException(422,str(exc))
    except khaya.KhayaUnavailable as exc:raise HTTPException(503,str(exc))

@app.post('/api/language/translate-batch')
async def khaya_translate_batch(payload:TranslateBatchRequest):
    try:return await khaya.translate_batch(payload.texts,payload.language)
    except ValueError as exc:raise HTTPException(422,str(exc))
    except khaya.KhayaUnavailable as exc:raise HTTPException(503,str(exc))

@app.post('/api/language/speak')
async def khaya_speak(payload:SpeakRequest):
    try:
        audio,cached=await khaya.synthesize(payload.text,payload.language,payload.speaker_id)
        return Response(audio,media_type='audio/mpeg',headers={'X-Agronex-Cached':str(cached).lower(),
                  'Cache-Control':'private,max-age=3600','X-Content-Type-Options':'nosniff'})
    except ValueError as exc:raise HTTPException(422,str(exc))
    except khaya.KhayaUnavailable as exc:raise HTTPException(503,str(exc))
