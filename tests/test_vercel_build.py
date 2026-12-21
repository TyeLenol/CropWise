"""Vercel must build the React app, or /app silently serves the old frontend/ pages."""
import tomllib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def test_vercel_builds_the_react_app():
    config = tomllib.loads((ROOT / 'pyproject.toml').read_text())['tool']['vercel']
    assert config['entrypoint'] == 'backend.main:app'
    build = config['scripts']['build']
    assert 'cd web' in build and 'npm ci' in build and 'npm run build' in build
    # node_modules must not end up inside the Python function bundle.
    assert build.rstrip().endswith('rm -rf node_modules')


def test_app_route_prefers_the_react_build():
    main = (ROOT / 'backend' / 'main.py').read_text()
    assert 'REACT_DIST = ROOT / "web" / "dist"' in main
    assert 'REACT_DIST / "index.html" if (REACT_DIST / "index.html").is_file()' in main
