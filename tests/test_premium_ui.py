"""Static redesign invariants; live interaction is separately smoke-tested in a browser."""
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
HTML = (ROOT / 'frontend/index.html').read_text(encoding='utf-8')
CSS = (ROOT / 'frontend/premium.css').read_text(encoding='utf-8')
APP = (ROOT / 'frontend/app.js').read_text(encoding='utf-8')
FARM = (ROOT / 'frontend/farm-profile.js').read_text(encoding='utf-8')
ROTATION = (ROOT / 'frontend/rotation.js').read_text(encoding='utf-8')


def test_shared_style_loaded_on_all_stages():
    assert '<link rel="stylesheet" href="/static/premium.css" />' in HTML
    assert not re.search(r'<script[^>]+tailwind', HTML, flags=re.I)
    for color in ['#176B45', '#238B57', '#EAF4EC', '#F8FAF7', '#20352B', '#66776D']:
        assert color in CSS


def test_all_five_existing_stage_mounts_remain():
    for id in ('locationBody', 'climateBody', 'cropBody', 'farmBody', 'planBody'):
        assert re.search(r'id="'+id+'"', HTML)
    for js in ('app.js','farm-profile.js','rotation.js'):
        assert f'/static/{js}' in HTML


def test_stage_four_four_screen_order_and_preserved_inputs():
    for name in ('Your Farm Today', 'Your Farming Conditions', 'Your Farming Goals', 'Review Your Farm Profile'):
        assert name in HTML
    assert 'const screens = ["farmScreenA", "farmScreenC", "farmScreenB", "farmScreenReview"]' in FARM
    for control in ('lastCrop','lastHarvest','startSeason','farmSoil','farmWater','pestsChecks','farmGoal','mustGrowTags','fallowPreference','horizonYears','farmRawJson'):
        assert f'id="{control}"' in HTML
    assert 'cropwise.stage4.layout' in FARM


def test_real_climate_chart_and_error_controls_kept():
    for control in ('rainChart', 'tempChart', 'monthRows', 'retryClimateBtn', 'climateWarnings', 'climateLoading'):
        assert f'id="{control}"' in HTML
    assert '/api/climate?' in APP
    assert 'The app will not invent climate values.' in APP


def test_crop_scores_are_only_relabelled_not_recalculated_in_ui():
    assert 'displayLabels' in APP
    assert '"Excellent":"Excellent Fit"' in APP
    assert '${crop.score}/100' in APP
    assert '/api/suitability' in APP
    assert 'crop.reasons' in APP


def test_rotation_plan_controls_and_backend_endpoints_retained():
    for id in ('planChoices','planTimeline','planPdfBtn','planPrintBtn','planGenerateBtn','planSwapError','planWarnings'):
        assert f'id="{id}"' in HTML
    for path in ('/api/rotation/generate','/api/rotation/swap','/api/rotation/pdf'):
        assert path in ROTATION
    assert 'plan-key-warnings' in CSS
