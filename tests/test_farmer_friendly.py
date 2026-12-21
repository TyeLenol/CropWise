"""Farmer-facing screens show plain words, not scientific readings."""
from pathlib import Path

from backend import climate, crops, finance

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / 'web' / 'src'


def _report():
    rain = [30, 40, 140, 120, 165, 240, 145, 135, 250, 295, 110, 20]  # TEST FIXTURE
    monthly = [{"month": i + 1, "PRECTOTCORR": r, "T2M": 26.0, "T2M_MIN": 20.0} for i, r in enumerate(rain)]
    return {"monthly": monthly, "seasons": climate.detect_seasons(monthly), "period": "TEST FIXTURE",
            "location": {"latitude": 6.6, "longitude": -1.6}, "primary_source": "test_fixture"}


def test_every_crop_has_a_plain_fit_summary():
    report = crops.build_report(_report(), "loam", False)
    for season in report["seasons"]:
        for crop in season["crops"]:
            fit = crop["fit_summary"]
            assert fit["rain"] in {"below", "within", "above"}
            assert fit["temperature"] in {"below", "within", "above"}
            assert fit["soil"] in {"unknown", "match", "mismatch"}
            assert isinstance(fit["fits_season"], bool)


def test_income_messages_are_plain():
    report = {'options': [{'id': 'a', 'name': 'A', 'seasons': [{'crop': 'maize', 'cropName': 'Maize', 'season': 'Major'}]}]}
    out = finance.compare_plan(report, {}, 1)
    text = ' '.join(out['plans'][0]['missing']) + out['notice']
    for jargon in ('Gross margin', 'GHS/kg', 'scenario', 'Verified'):
        assert jargon not in text


def test_no_coordinates_or_soil_guess_on_farm_screens():
    for name in ('LocationPage.tsx', 'FarmListPage.tsx', 'FarmDetailPage.tsx'):
        src = (SRC / 'pages' / name).read_text()
        assert 'latitude.toFixed' not in src and 'longitude.toFixed' not in src, name
    detail = (SRC / 'pages' / 'FarmDetailPage.tsx').read_text()
    assert "t('adequate')" not in detail  # never show a guess when there is no reading
    home = (SRC / 'pages' / 'DashboardPage.tsx').read_text()
    assert 'model-soil' not in home and "t('airHumidity')" not in home and "t('windSpeed')" not in home


def test_no_scores_or_lab_units_in_crop_and_plan_text():
    crops_page = (SRC / 'pages' / 'CropsPage.tsx').read_text()
    assert 'weather match' not in crops_page
    plan = (SRC / 'pages' / 'RotationPage.tsx').read_text()
    assert 'of 100' not in plan and 'crop families' not in plan and 'Screening result' not in plan
    seasons = (SRC / 'pages' / 'ClimatePage.tsx').read_text()
    assert 'PRECTOTCORR' not in seasons and '°C' not in seasons and ' mm' not in seasons
    assert not (SRC / 'components' / 'EvidencePanel.tsx').exists()


def test_plan_page_always_has_a_way_home():
    app = (SRC / 'App.tsx').read_text()
    finalize = app[app.index('async function finalizeFarm'):app.index('async function saveNow')]
    # The plan is only "chosen" when the farmer presses Choose this plan.
    assert "Agronex.farm.finalized" not in finalize
    # A reload reopens the plan only when the farmer was on it.
    assert "step===5&&view==='wizard'" in app
    plan = (SRC / 'pages' / 'RotationPage.tsx').read_text()
    assert "t('goToHome')" in plan and "t('chooseThisPlan')" in plan
