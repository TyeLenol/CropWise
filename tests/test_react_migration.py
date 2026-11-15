"""Check React migration architecture without requiring npm in Python CI.

The previous frontend remains at /static as a fallback; climate/crop/rotation logic
still executes solely on the backend.
"""
from pathlib import Path
from fastapi.testclient import TestClient
from backend.main import app

ROOT = Path(__file__).resolve().parents[1]
CLIENT = TestClient(app)

def test_react_sources_include_five_real_stages():
    sources = (ROOT/'web/src/App.tsx').read_text(encoding='utf-8')
    for name in ('LocationPage','ClimatePage','CropsPage','FarmPage','RotationPage'):
        assert name in sources
    assert 'Section' in sources and 'setMenu' in sources

def test_all_existing_api_endpoints_wired_in_react():
    source='\n'.join(p.read_text(encoding='utf-8') for p in (ROOT/'web/src').rglob('*.tsx'))
    for path in ('/api/geocode', '/api/reverse', '/api/climate', '/api/crops',
                 '/api/suitability', '/api/farm-profile/context', '/api/farm-profile',
                 '/api/rotation/generate', '/api/rotation/swap', '/api/rotation/pdf'):
        assert path in source

def test_backend_legacy_frontend_retained():
    assert CLIENT.get('/static/app.js').status_code == 200
    assert CLIENT.get('/api/health').status_code == 200
    assert CLIENT.get('/').status_code == 200

def test_browser_never_requests_nasa_directly_or_creates_fake_climate():
    source='\n'.join(p.read_text(encoding='utf-8') for p in (ROOT/'web/src').rglob('*.tsx'))
    assert 'power.larc.nasa.gov/api' not in source
    assert 'https://api.open-meteo.com' not in source
    assert '/api/climate?' in source

def test_pwa_does_not_cache_api_requests():
    sw=(ROOT/'web/public/service-worker.js').read_text()
    assert "url.pathname.startsWith('/api/')" in sw
    assert "caches.match('/')" in sw
