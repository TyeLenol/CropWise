"""The laptop sidebar can be collapsed to an icon rail, and remembers that choice."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / 'web' / 'src'


def test_sidebar_has_an_accessible_collapse_toggle():
    app = (SRC / 'App.tsx').read_text()
    assert "getStorageItem('Agronex.sidebar-collapsed')" in app
    assert 'className="nav-collapse"' in app
    assert 'aria-expanded={!navCollapsed}' in app
    assert "navCollapsed?'nav-collapsed':''" in app
    # Labels are hidden visually, never removed, so screen readers still name each button.
    assert app.count('className="nav-label"') == 5
    assert 'className="nav-settings"' in app


def test_collapsed_styles_keep_labels_for_screen_readers():
    css = (SRC / 'polish.css').read_text()
    assert '.cw-bottom-nav .nav-collapse { display: none; }' in css  # phones keep the bottom pill
    assert '.cw-app.has-sidenav.nav-collapsed { --rail: 72px; }' in css
    assert 'clip: rect(0, 0, 0, 0)' in css
    assert 'display: none' not in css.split('nav-collapsed .cw-bottom-nav .nav-label')[1].split('}')[0]


def test_toggle_labels_exist():
    en = json.loads((SRC / 'locales' / 'en.json').read_text())
    assert en['collapseSidebar'] == 'Collapse menu'
    assert en['expandSidebar'] == 'Expand menu'
