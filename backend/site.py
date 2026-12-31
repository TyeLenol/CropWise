"""The website itself: the landing page, the app and their files."""
import mimetypes

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse, HTMLResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles

from backend.config import ROOT

BUILD = ROOT / 'web' / 'dist'
PUBLIC = ROOT / 'web' / 'public'
# Slim Linux images do not know these two.
mimetypes.add_type('image/webp', '.webp')
mimetypes.add_type('application/manifest+json', '.webmanifest')

# File names under /assets change with their content, so a copy never goes stale.
FOREVER = 'public, max-age=31536000, immutable'
MONTH = 'public, max-age=2592000'
RECHECK = 'no-cache'
FOLDERS = {'assets': FOREVER, 'crops': MONTH, 'photos': MONTH, 'audio': MONTH, 'landing': MONTH}
FILES = ('agronex_link.png', 'agronex-app-screen.jpg', 'favicon.ico', 'favicon-16x16.png', 'favicon-32x32.png',
         'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'cropwise-icon.svg')

router = APIRouter(include_in_schema=False)


class CachedFiles(StaticFiles):
    def __init__(self, *args, cache: str, **kwargs):
        super().__init__(*args, **kwargs)
        self.cache = cache

    def file_response(self, *args, **kwargs):
        response = super().file_response(*args, **kwargs)
        response.headers['Cache-Control'] = self.cache
        return response


def _find(name: str):
    return next((d / name for d in (BUILD, PUBLIC) if (d / name).is_file()), None)


def _send(name: str, cache: str, **headers):
    path = _find(name)
    if not path:
        raise HTTPException(404, 'Not found')
    return FileResponse(path, headers={'Cache-Control': cache, **headers})


@router.get('/app')
@router.get('/app/')
def app_page():
    if not (BUILD / 'index.html').is_file():
        return HTMLResponse('<h1>Agronex is not built yet</h1><p>Run <code>./cropwise.sh build</code>, then reload this page.</p>', 503)
    return FileResponse(BUILD / 'index.html', headers={'Cache-Control': RECHECK})


@router.get('/')
@router.get('/landing')
@router.get('/about')
def landing_page():
    return _send('landing.html', RECHECK) if _find('landing.html') else RedirectResponse('/app')


@router.get('/manifest.webmanifest')
@router.get('/site.webmanifest')
def manifest():
    return _send('manifest.webmanifest', RECHECK)


@router.get('/service-worker.js')
def service_worker():
    return _send('service-worker.js', RECHECK, **{'Service-Worker-Allowed': '/'})


def _file_route(name):
    router.add_api_route('/' + name, lambda: _send(name, MONTH), methods=['GET'])


for _name in FILES:
    _file_route(_name)


def mount_folders(app):
    for folder, cache in FOLDERS.items():
        source = next((d / folder for d in (BUILD, PUBLIC) if (d / folder).is_dir()), None)
        if source:
            app.mount('/' + folder, CachedFiles(directory=str(source), cache=cache), name=folder)
