"""Stage 3 tests. Every climate value here is a TEST FIXTURE, never user data."""
import pytest
from fastapi.testclient import TestClient
from backend.main import app
from backend import crops, climate, services

client = TestClient(app)


def fixture_report():
    # Deliberately synthetic, isolated values. No real API response is simulated
    # or cached for the production app.
    rainfall = [30, 40, 140, 120, 165, 240, 145, 135, 250, 295, 110, 20]
    monthly = [{"month": i + 1, "PRECTOTCORR": r, "T2M": 26.0, "T2M_MIN": 20.0}
               for i, r in enumerate(rainfall)]
    seasons = climate.detect_seasons(monthly)
    assert len(seasons["seasons"]) == 2
    return {"monthly": monthly, "seasons": seasons, "period": "TEST FIXTURE",
            "location": {"latitude": 6.6, "longitude": -1.6},
            "primary_source": "test_fixture"}


def get_profile(name):
    return next(c for c in crops.CATALOG["crops"] if c["name"] == name)


def test_60_complete_editable_crop_profiles():
    assert len(crops.CATALOG["crops"]) == 60
    assert {c["category"] for c in crops.CATALOG["crops"]} == crops.CATEGORIES
    crops.validate_catalog()
    assert all(c["data_status"] == "prototype_unvalidated" for c in crops.CATALOG["crops"])


def test_temperature_rainfall_trapezoid_boundaries():
    lim = {"absolute_min": 10, "optimal_min": 20, "optimal_max": 30, "absolute_max": 40}
    assert crops.trapezoid(25, lim) == 1
    assert crops.trapezoid(15, lim) == 0.5
    assert crops.trapezoid(35, lim) == 0.5
    assert crops.trapezoid(5, lim) == 0


def test_both_seasons_are_scored_no_hardcoded_nasa_values():
    report = crops.build_report(fixture_report(), "loam", False)
    assert len(report["seasons"]) == 2
    assert all(len(s["crops"]) == 60 for s in report["seasons"])
    assert all(c["score"] is None or 0 <= c["score"] <= 100 for s in report["seasons"] for c in s["crops"])
    assert all((c["score"] is None) == (c["screening_status"] == "multi_season_not_ranked")
               for s in report["seasons"] for c in s["crops"])
    assert report["source"] == "test_fixture"
    assert "unvalidated" in report["data_status"]


def test_crop_outlasting_one_season_is_unranked_not_bad_land():
    report = crops.build_report(fixture_report(), "loam", False)
    short = report["seasons"][1]
    maize = next(c for c in short["crops"] if c["name"] == "Maize")
    assert short["length_days"] == 91
    assert maize["cycle_days"] == 110
    assert not maize["fits_season"]
    assert maize["suitability"] == "Needs longer assessment"
    assert maize["score"] is None
    assert "Not ranked" in maize["reasons"][0]


def test_soil_penalty_and_irrigation_behave_transparently():
    report = fixture_report()
    season = report["seasons"]["seasons"][0]
    maize = get_profile("Maize")
    on_loam = crops.crop_season_score(maize, season, report["monthly"], "loam", False)
    on_sandy = crops.crop_season_score(maize, season, report["monthly"], "sandy", False)
    assert on_loam["score"] >= on_sandy["score"]
    dry_season = dict(season, months=[3, 4, 5], length_days=92)
    dry_monthly = [{**row, "PRECTOTCORR": 3} for row in report["monthly"]]
    irrigated = crops.crop_season_score(get_profile("Mung bean"), dry_season, dry_monthly, "loam", True)
    not_irrigated = crops.crop_season_score(get_profile("Mung bean"), dry_season, dry_monthly, "loam", False)
    assert irrigated["score"] >= not_irrigated["score"]


def test_cycle_rainfall_not_full_season_rainfall():
    rep = fixture_report()
    season = rep["seasons"]["seasons"][0]
    crop = get_profile("Cowpea")
    scored = crops.crop_season_score(crop, season, rep["monthly"])
    assert crop["cycle_days"] == 75
    assert scored["estimated_cycle_rainfall_mm"] < season["rainfall_mm"]
    assert scored["estimated_cycle_rainfall_mm"] > 0


def test_invalid_soil_and_missing_monthly_are_not_silently_estimated():
    with pytest.raises(ValueError):
        crops.build_report(fixture_report(), "chalk", False)
    rep = fixture_report()
    rep["monthly"][2]["PRECTOTCORR"] = None
    with pytest.raises(ValueError):
        crops.build_report(rep, "loam", False)


def test_empty_seasons_dont_fabricate_crop_recommendations():
    rep = fixture_report()
    rep["seasons"]["seasons"] = []
    output = crops.build_report(rep, "loam", False)
    assert output["seasons"] == []
    assert "cannot rank" in output["warning"]


def test_api_validates_inputs_and_catalog_endpoint():
    catalog = client.get("/api/crops")
    assert catalog.status_code == 200
    assert len(catalog.json()["crops"]) == 60
    assert client.get("/api/health").json()["status"] == "ok"
    assert client.post("/api/suitability", json={"latitude": 90.1, "longitude": 0}).status_code == 422
    assert client.post("/api/suitability", json={"latitude": 5, "longitude": 0, "soil_type": "chalk"}).status_code == 422


def test_api_scores_using_backend_climate_only(monkeypatch):
    calls = []
    async def return_fixture(lat, lon):
        calls.append((lat, lon))
        return fixture_report()
    monkeypatch.setattr(climate, "climate_report", return_fixture)
    response = client.post("/api/suitability", json={"latitude": 6.6, "longitude": -1.6,
                                                      "soil_type": "loam", "irrigation": False})
    assert response.status_code == 200
    assert calls == [(6.6, -1.6)]
    assert response.json()["catalog_size"] == 60
    assert len(response.json()["seasons"]) == 2


def test_api_failure_never_generates_mock_scores(monkeypatch):
    async def fail(lat, lon):
        raise services.ProviderUnavailable("Live provider unreachable")
    monkeypatch.setattr(climate, "climate_report", fail)
    result = client.post("/api/suitability", json={"latitude": 6.6, "longitude": -1.6})
    assert result.status_code == 503
    assert "could not get the climate record" in result.json()["detail"]
    assert "seasons" not in result.json()


def test_possible_frost_flags_tender_crop():
    report = fixture_report()
    season = report["seasons"]["seasons"][0]
    # Mark a candidate season as having very cold monthly *mean minima*.
    for row in report["monthly"]:
        if row["month"] == 4:
            row["T2M_MIN"] = 1
    scored = crops.crop_season_score(get_profile("Tomato"), season, report["monthly"], "loam")
    assert scored["score"] <= 39
    assert "frost" in " ".join(scored["reasons"]).lower()


def test_extremely_dry_cycle_cannot_be_ranked_good_without_known_water():
    rep = fixture_report()
    season = rep["seasons"]["seasons"][0]
    very_dry = [{**row, "PRECTOTCORR": 0.0} for row in rep["monthly"]]
    maize = get_profile("Maize")
    no_irrigation = crops.crop_season_score(maize, season, very_dry, "loam", False)
    irrigation_unknown = crops.crop_season_score(maize, season, very_dry, "loam", True)
    assert no_irrigation["score"] <= 39
    assert no_irrigation["suitability"] == "Poor"
    assert irrigation_unknown["score"] <= 49  # still cannot assume a water volume
    assert "verified irrigation" in " ".join(no_irrigation["reasons"]).lower()


def test_cocoa_and_cassava_are_not_falsely_ranked_poor():
    result=crops.build_report(fixture_report(),'unknown',False)
    for season in result['seasons']:
        for crop_id in ('cocoa','cassava','plantain'):
            item=next(c for c in season['crops'] if c['id']==crop_id)
            assert item['score'] is None
            assert item['screening_status']=='multi_season_not_ranked'
            assert item['suitability']=='Needs longer assessment'
            assert item['historical_annual_rainfall_mm'] is not None
            assert 'Not ranked' in item['reasons'][0]
    cocoa=next(c for c in result['seasons'][0]['crops'] if c['id']=='cocoa')
    cassava=next(c for c in result['seasons'][0]['crops'] if c['id']=='cassava')
    assert cocoa['reference_checked'] and 'icco.org' in cocoa['reference_url']
    assert cassava['reference_checked'] and 'fao.org' in cassava['reference_url']


def test_short_cycle_remains_a_provisional_numeric_screen():
    result=crops.build_report(fixture_report(),'loam',False)
    maize=next(c for c in result['seasons'][0]['crops'] if c['id']=='maize')
    assert maize['fits_season'] and isinstance(maize['score'],int)
    assert maize['screening_status']=='preliminary_seasonal_match'
    assert 'not validated' in result['warning'].lower()
