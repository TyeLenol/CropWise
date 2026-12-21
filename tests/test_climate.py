"""Synthetic provider FIXTURES test computation only. App never displays these values."""
import asyncio
from datetime import date

import pytest
from fastapi.testclient import TestClient
from backend.main import app
from backend import services, climate

client = TestClient(app)
# Clearly labelled test fixture. Not a production sample or fallback data.
RAINS = [30, 40, 90, 140, 180, 130, 45, 40, 150, 160, 100, 30]
PARAMS = climate.PARAMETERS


def make_provider(monthly=True, missing=None):
    missing = missing or set()
    measurements = {}
    for p in PARAMS:
        values = {}
        for year in range(2021, 2026) if monthly else [2025]:
            for m in range(1, 13):
                key = f"{year}{m:02d}" if monthly else climate.MONTHS[m - 1]
                val = {
                    "T2M": 26, "T2M_MAX": 31, "T2M_MIN": 19,
                    "PRECTOTCORR": RAINS[m - 1] / 30,
                    "RH2M": 78, "ALLSKY_SFC_SW_DWN": 18,
                }[p]
                values[key] = -999 if (p, key) in missing else val
        measurements[p] = values
    return {
        "properties": {"parameter": measurements},
        "parameters": {p: {"units": "mm/day" if p == "PRECTOTCORR" else "C" if p.startswith("T2M") else "%" if p == "RH2M" else "MJ/m^2/day"} for p in PARAMS},
        "header": {"range": "fixture baseline, not actual NASA climate"},
    }


def test_rainfall_conversion_month_lengths_leap_year():
    assert climate.rainfall_to_mm(2, "mm/day", 2024, 2) == 58
    assert climate.rainfall_to_mm(2, "mm/day", 2025, 2) == 56
    assert climate.rainfall_to_mm(65, "mm", 2025, 2) == 65
    with pytest.raises(climate.ClimateDataError):
        climate.rainfall_to_mm(1, "unknown", 2025, 2)


def test_missing_values_not_faked():
    payload = make_provider(missing={("T2M", "202301"), ("PRECTOTCORR", "202503")})
    rows, annual, full_years, missing, units = climate.parse_monthly(payload, 2021, 2025)
    assert rows[0]["T2M_samples"] == 4
    assert rows[2]["PRECTOTCORR_samples"] == 4
    assert missing == 2
    assert full_years == 4
    assert annual is not None
    assert climate.numeric(-999) is None


def test_bimodal_rainfall_detects_two_distinct_seasons():
    rows, *_ = climate.parse_monthly(make_provider(), 2021, 2025)
    result = climate.detect_seasons(rows)
    assert result["pattern"] == "bimodal"
    assert result["seasons"][0]["months"] == [3, 4, 5, 6]
    assert result["seasons"][1]["months"] == [9, 10, 11]
    assert result["seasons"][0]["length_days"] == 122
    assert result["rain_threshold_mm"] >= 60


def test_winter_cross_year_season_and_all_year():
    flags = [True, True, False, False, False, False, False, False, False, False, True, True]
    assert climate.seasonal_runs(flags) == [[11, 12, 1, 2]]
    assert climate.seasonal_runs([True] * 12) == [list(range(1, 13))]
    assert climate.seasonal_runs([False] * 12) == []


def test_no_rain_or_too_cold_no_growth_estimate():
    rows, *_ = climate.parse_monthly(make_provider(), 2021, 2025)
    for r in rows:
        r["PRECTOTCORR"] = 0
    assert climate.detect_seasons(rows)["pattern"] == "none"
    for r in rows:
        r["PRECTOTCORR"] = 150
        r["T2M"] = 3
    assert climate.detect_seasons(rows)["pattern"] == "none"


def test_missing_all_rain_for_month_rejects_trend():
    missing = {("PRECTOTCORR", f"{y}01") for y in range(2021, 2026)}
    with pytest.raises(climate.ClimateDataError):
        climate.parse_monthly(make_provider(missing=missing), 2021, 2025)


def test_invalid_coordinates():
    assert client.get("/api/climate?lat=999&lon=0").status_code == 422
    assert client.get("/api/climate?lat=6&lon=-200").status_code == 422


def test_real_response_shape_and_sqlite_cached_no_duplicate_api(monkeypatch, tmp_path):
    monkeypatch.setattr(services, "CACHE_PATH", tmp_path / "nasa.sqlite3")
    calls = []

    async def fake_nasa(url, params, headers=None, timeout=9):
        calls.append(url)
        assert params["community"] == "AG"
        assert "T2M, T2M" not in params["parameters"]
        return make_provider(monthly="/monthly/" in url)

    monkeypatch.setattr(services, "request_json", fake_nasa)
    # Force the five-year window to match this fixture regardless of runner clock.
    first = asyncio.run(climate.climate_report(6.6885, -1.6244, today=date(2026, 11, 14)))
    second = asyncio.run(climate.climate_report(6.6885, -1.6244, today=date(2026, 11, 14)))
    assert first["period"] == "2021–2025"
    assert first["primary_source"] == "recent_five_years"
    assert first["seasons"]["pattern"] == "bimodal"
    assert first["units"]["solar"] == "MJ/m^2/day"
    assert second["cache"] == {"monthly": True, "climatology": True}
    assert len(calls) == 2


def test_live_api_error_falls_back_to_real_climatology(monkeypatch, tmp_path):
    monkeypatch.setattr(services, "CACHE_PATH", tmp_path / "fallback.sqlite3")
    async def fake_nasa(url, params, headers=None, timeout=9):
        if "/monthly/" in url:
            raise services.ProviderUnavailable("timeout")
        return make_provider(monthly=False)
    monkeypatch.setattr(services, "request_json", fake_nasa)
    report = asyncio.run(climate.climate_report(6.688, -1.624, today=date(2026, 11, 14)))
    assert report["primary_source"] == "historical_climatology_fallback"
    assert "historical climatology instead" in " ".join(report["warnings"])


def test_both_providers_fail_returns_503(monkeypatch, tmp_path):
    monkeypatch.setattr(services, "CACHE_PATH", tmp_path / "down.sqlite3")
    async def provider_down(url, params, headers=None, timeout=9):
        raise services.ProviderUnavailable("timeout")
    monkeypatch.setattr(services, "request_json", provider_down)
    response = client.get("/api/climate?lat=6.6885&lon=-1.6244")
    assert response.status_code == 503
    assert "No estimated climate data" in response.json()["detail"]


# Stage 2.1 regression: approximate screenshot shape, SYNTHETIC TEST ONLY.
# It is not displayed in the app or used as a live data fallback.
def test_two_peaks_with_wet_august_are_split_without_calling_august_dry():
    rainfall = [31, 41, 144, 105, 162, 242, 146, 139, 252, 296, 112, 22]
    rows = [{"month": i + 1, "PRECTOTCORR": r, "T2M": 25.5, "T2M_MIN": 20}
            for i, r in enumerate(rainfall)]
    result = climate.detect_seasons(rows)
    assert result["pattern"] == "bimodal"
    assert [season["months"] for season in result["seasons"]] == [
        [3, 4, 5, 6, 7], [9, 10, 11]
    ]
    assert result["rainfall_lull_months"] == [8]
    assert 8 in result["wet_months"]  # Still wet; NOT mislabelled a drought.
    assert 8 not in result["dry_months"]
    assert result["seasons"][0]["length_days"] == 153
    assert result["seasons"][1]["length_days"] == 91


def test_transition_zone_dip_of_thirty_percent_splits_into_two_seasons():
    # Shape of Techiman, Bono East (Jun 221, Jul 155, Sep 282 mm). SYNTHETIC TEST ONLY.
    rainfall = [10, 45, 110, 140, 165, 221, 155, 180, 282, 160, 75, 15]
    rows = [{"month": i + 1, "PRECTOTCORR": r, "T2M": 26, "T2M_MIN": 20}
            for i, r in enumerate(rainfall)]
    result = climate.detect_seasons(rows)
    assert result["pattern"] == "bimodal"
    assert [season["months"] for season in result["seasons"]] == [
        [3, 4, 5, 6], [8, 9, 10, 11]
    ]
    assert result["rainfall_lull_months"] == [7]
    assert 7 in result["wet_months"]


def test_mild_relief_between_peaks_must_not_create_false_second_season():
    rainfall = [20, 35, 85, 130, 180, 220, 200, 185, 215, 235, 115, 25]
    rows = [{"month": i + 1, "PRECTOTCORR": r, "T2M": 26, "T2M_MIN": 20}
            for i, r in enumerate(rainfall)]
    result = climate.detect_seasons(rows)
    assert result["pattern"] == "single"
    assert result["rainfall_lull_months"] == []


def test_unimodal_rainfall_remains_one_season():
    rainfall = [20, 35, 80, 115, 155, 205, 245, 225, 175, 100, 45, 25]
    rows = [{"month": i + 1, "PRECTOTCORR": r, "T2M": 26, "T2M_MIN": 20}
            for i, r in enumerate(rainfall)]
    result = climate.detect_seasons(rows)
    assert result["pattern"] == "single"
    assert result["rainfall_lull_months"] == []


def test_no_false_split_for_year_round_warm_wet_conditions():
    rainfall = [90, 100, 90, 100, 90, 100, 90, 100, 90, 100, 90, 100]
    rows = [{"month": i + 1, "PRECTOTCORR": r, "T2M": 26, "T2M_MIN": 20}
            for i, r in enumerate(rainfall)]
    result = climate.detect_seasons(rows)
    assert result["pattern"] == "year_round"
    assert result["rainfall_lull_months"] == []
