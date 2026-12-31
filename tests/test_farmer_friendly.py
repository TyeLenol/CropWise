"""Farmer-facing screens show plain words, not scientific readings."""
from backend import climate, crops, finance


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
