"""Tests mock outside providers; they do not assert live data is available."""

import pytest
from fastapi.testclient import TestClient
from backend.main import app
from backend import services

client = TestClient(app)


def test_home_and_health():
    home = client.get("/")
    assert home.status_code == 200
    assert "Where is your farm?" in home.text
    assert client.get("/api/health").json() == {"status": "ok", "stage": 3}
    assert client.get("/static/app.js").status_code == 200


@pytest.mark.parametrize("q", ["a", " ", "  "])
def test_short_or_blank_query_is_rejected(q):
    assert client.get("/api/geocode", params={"q": q}).status_code == 422


def test_geocode_success_filters_invalid_rows_and_caches(monkeypatch, tmp_path):
    monkeypatch.setattr(services, "CACHE_PATH", tmp_path / "cache.sqlite3")
    called = []

    async def fake_provider(url, params, headers=None):
        called.append(params)
        return {"results": [
            {"name": "Test Town", "admin1": "District", "country": "Ghana", "latitude": 6.1, "longitude": -1.2},
            {"name": "Broken", "latitude": None, "longitude": None},
        ]}

    monkeypatch.setattr(services, "request_json", fake_provider)
    first = client.get("/api/geocode?q=Test%20Town")
    second = client.get("/api/geocode?q=Test%20Town")
    assert first.status_code == second.status_code == 200
    assert first.json() == second.json()
    assert first.json()["results"] == [{
        "name": "Test Town", "label": "Test Town, District, Ghana", "latitude": 6.1, "longitude": -1.2,
    }]
    assert len(called) == 1


def test_geocode_no_results_is_not_faked(monkeypatch, tmp_path):
    monkeypatch.setattr(services, "CACHE_PATH", tmp_path / "cache.sqlite3")

    async def none_found(url, params, headers=None):
        return {}
    monkeypatch.setattr(services, "request_json", none_found)
    result = client.get("/api/geocode?q=ImprobablePlace123")
    assert result.status_code == 200
    assert result.json() == {"results": []}


def test_provider_failure_has_honest_error(monkeypatch, tmp_path):
    monkeypatch.setattr(services, "CACHE_PATH", tmp_path / "cache.sqlite3")

    async def failure(url, params, headers=None):
        raise services.ProviderUnavailable("Provider down")
    monkeypatch.setattr(services, "request_json", failure)
    response = client.get("/api/geocode?q=Nowhere123")
    assert response.status_code == 503
    assert "manually" in response.json()["detail"]


@pytest.mark.parametrize("lat,lon", [(100, 2), (0, -200), (-91, 10)])
def test_invalid_reverse_coordinates(lat, lon):
    assert client.get("/api/reverse", params={"lat": lat, "lon": lon}).status_code == 422


def test_reverse_real_provider_response_shape(monkeypatch, tmp_path):
    monkeypatch.setattr(services, "CACHE_PATH", tmp_path / "cache.sqlite3")

    async def fake_reverse(url, params, headers=None):
        assert "User-Agent" in headers
        return {"address": {"town": "Mocked town"}, "display_name": "Mocked town, Sample country"}
    monkeypatch.setattr(services, "request_json", fake_reverse)
    response = client.get("/api/reverse?lat=4.2&lon=1.4")
    assert response.status_code == 200
    assert response.json() == {"name": "Mocked town", "label": "Mocked town, Sample country"}
