"""Navigation-only checks. Existing agricultural calculations are untouched."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HTML = (ROOT/'frontend/index.html').read_text(encoding='utf-8')
JS = (ROOT/'frontend/section-navigation.js').read_text(encoding='utf-8')
FARM = (ROOT/'frontend/farm-profile.js').read_text(encoding='utf-8')
ROT = (ROOT/'frontend/rotation.js').read_text(encoding='utf-8')
CSS = (ROOT/'frontend/premium.css').read_text(encoding='utf-8')


def test_navigation_has_accessible_toggle_and_all_sections():
    assert 'id="sectionMenuBtn"' in HTML
    assert 'aria-expanded="false"' in HTML
    assert 'aria-controls="sectionMenu"' in HTML
    for number in range(1, 6):
        assert f'data-section="{number}"' in HTML
    assert '/static/section-navigation.js' in HTML


def test_navigation_uses_existing_real_stage_loader_and_location_guard():
    assert 'await loadClimate()' in JS
    assert 'await loadCrops()' in JS
    assert 'sameLocation(climateReportLocation, chosenLocation)' in JS
    assert 'sameLocation(cropReport.location, chosenLocation)' in JS
    assert 'cropwise:open-farm-section' in JS
    assert 'cropwise:open-plan-section' in JS


def test_saving_and_plan_prerequisites_are_respected():
    assert 'cropwise:section-leave' in FARM
    assert 'localBackup()' in FARM
    assert 'saved.completed' in JS
    assert 'cropwise:open-plan-section' in ROT
    assert '/api/farm-profile?session_id=' in JS


def test_mobile_menu_and_keyboard_behavior():
    assert 'Escape' in JS
    assert '.section-menu' in CSS
    assert 'position:sticky' in CSS
    assert '@media(max-width:780px)' in CSS
