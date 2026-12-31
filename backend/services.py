"""Geocoding calls only from the backend, with bounded retries and SQLite cache."""

import asyncio
import json
import time

import httpx
from backend import config, storage

CACHE_PATH = config.get_data_dir() / "cache.sqlite3"
OPEN_METEO_URL = "https://geocoding-api.open-meteo.com/v1/search"
NOMINATIM_URL = "https://nominatim.openstreetmap.org/reverse"
APP_USER_AGENT = "AgronexStudentPrototype/0.1 (local educational application)"


class ProviderUnavailable(Exception):
    """External location provider could not be reached."""


SCHEMA = ("CREATE TABLE IF NOT EXISTS api_cache ("
          "key TEXT PRIMARY KEY, payload TEXT NOT NULL, expires_at DOUBLE PRECISION NOT NULL)",)


def _cache():
    return storage.connect(CACHE_PATH, SCHEMA)


def read_cache(key):
    with _cache() as conn:
        row = conn.execute("SELECT payload FROM api_cache WHERE key = ? AND expires_at > ?", (key, time.time())).fetchone()
    return json.loads(row[0]) if row else None


def write_cache(key, payload, ttl_seconds=86400):
    with _cache() as conn:
        # Expired entries go as new ones arrive, so the cache cannot grow for ever.
        conn.execute("DELETE FROM api_cache WHERE expires_at <= ?", (time.time(),))
        conn.execute(
            "INSERT INTO api_cache(key, payload, expires_at) VALUES (?, ?, ?) "
            "ON CONFLICT(key) DO UPDATE SET payload=excluded.payload, expires_at=excluded.expires_at",
            (key, json.dumps(payload), time.time() + ttl_seconds),
        )


async def request_json(url, params, headers=None, timeout=9, attempts=2):
    """Try again once; never supply made-up data on provider failure."""
    for attempt in range(attempts):
        try:
            async with httpx.AsyncClient(timeout=timeout, follow_redirects=True) as client:
                response = await client.get(url, params=params, headers=headers)
                response.raise_for_status()
                data = response.json()
                if not isinstance(data, dict):
                    raise ValueError("Expected JSON object")
                return data
        except (httpx.HTTPError, ValueError) as exc:
            if attempt == attempts - 1:
                raise ProviderUnavailable(str(exc)) from exc
            await asyncio.sleep(0.7)
    raise ProviderUnavailable("No valid response from the location provider")


async def search_places(query):
    key = f"search:{query.casefold()}"
    cached = read_cache(key)
    if cached is not None:
        return cached

    data = await request_json(
        OPEN_METEO_URL,
        {"name": query, "count": 6, "language": "en", "format": "json"},
    )
    results = []
    for place in data.get("results", []):
        if not isinstance(place, dict):
            continue
        lat = place.get("latitude")
        lon = place.get("longitude")
        if not isinstance(lat, (int, float)) or not isinstance(lon, (int, float)):
            continue
        if not -90 <= lat <= 90 or not -180 <= lon <= 180:
            continue
        name = place.get("name")
        if not name:
            continue
        region = place.get("admin1") or ""
        country = place.get("country") or ""
        label = ", ".join(filter(None, [name, region, country]))
        results.append({
            "name": name,
            "label": label,
            "latitude": lat,
            "longitude": lon,
        })
    write_cache(key, results)
    return results


# A single-process lock enforces a 1-second pause between uncached Nominatim calls.
_reverse_lock = asyncio.Lock()
_last_reverse_call = 0.0


async def reverse_place(lat, lon):
    global _last_reverse_call
    key = f"reverse:{lat:.4f}:{lon:.4f}"
    cached = read_cache(key)
    if cached is not None:
        return cached

    async with _reverse_lock:
        # Recheck while holding the lock, since another request may have cached it.
        cached = read_cache(key)
        if cached is not None:
            return cached
        pause = max(0.0, 1.1 - (time.monotonic() - _last_reverse_call))
        if pause:
            await asyncio.sleep(pause)
        _last_reverse_call = time.monotonic()
        data = await request_json(
            NOMINATIM_URL,
            {"lat": lat, "lon": lon, "zoom": 10, "format": "jsonv2", "addressdetails": 1},
            headers={"User-Agent": APP_USER_AGENT, "Accept-Language": "en"},
        )

    if data.get("error"):
        result = {"name": None, "label": None}
    else:
        address = data.get("address") or {}
        name = next((address.get(k) for k in (
            "city", "town", "village", "municipality", "suburb", "county", "state"
        ) if address.get(k)), None)
        # Display name is the provider's actual returned description, not a guess.
        label = data.get("display_name") or name
        result = {"name": name, "label": label}
    write_cache(key, result)
    return result
