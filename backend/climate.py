"""NASA POWER climate analysis. Real provider data only; missing values stay missing."""

import asyncio
import json
import calendar
import math
import time
import weakref
from collections import defaultdict
from datetime import date
from pathlib import Path
from statistics import mean

from backend import services

NASA_BASE = "https://power.larc.nasa.gov/api/temporal"
PARAMETERS = (
    "T2M", "T2M_MAX", "T2M_MIN", "PRECTOTCORR", "RH2M", "ALLSKY_SFC_SW_DWN"
)
MONTHS = tuple(calendar.month_abbr[i].upper() for i in range(1, 13))
CACHE_TTL = 30 * 24 * 3600
# One NASA request per place and dataset at a time, so two farmers in one town share it
# and a slow place holds up nobody else. A lock goes when its last user is done.
_locks: "weakref.WeakValueDictionary[str, asyncio.Lock]" = weakref.WeakValueDictionary()
_next_nasa_call = 0.0


class ClimateDataError(Exception):
    """NASA response is incomplete or cannot be interpreted safely."""


def numeric(value):
    """NASA convention -999 indicates missing; don't silently fill."""
    try:
        v = float(value)
    except (TypeError, ValueError):
        return None
    return round(v, 6) if math.isfinite(v) and v != -999 else None


def data_and_units(payload):
    try:
        parameters = payload["properties"]["parameter"]
        metadata = payload["parameters"]
    except (KeyError, TypeError) as exc:
        raise ClimateDataError("NASA did not return its expected parameter structure.") from exc
    if not isinstance(parameters, dict) or not isinstance(metadata, dict):
        raise ClimateDataError("NASA sent malformed climate measurements.")
    for code in ("T2M", "PRECTOTCORR"):
        if not isinstance(parameters.get(code), dict):
            raise ClimateDataError(f"NASA response is missing {code}.")
    return parameters, {p: (metadata.get(p) or {}).get("units") for p in PARAMETERS}


def rainfall_to_mm(value, unit, year, month):
    """Monthly POWER precipitation uses mean mm/day; convert to total mm/month.

    Unit validation prevents silently confusing a rate with a total.
    """
    v = numeric(value)
    if v is None:
        return None
    u = str(unit or "").lower().replace(" ", "")
    if u in {"mm/day", "mm/d"}:
        return round(v * calendar.monthrange(year, month)[1], 2)
    if u in {"mm", "mm/month"}:
        return round(v, 2)
    raise ClimateDataError(f"Unrecognized precipitation unit from NASA: {unit!r}.")


def parse_monthly(payload, start_year, end_year):
    params, units = data_and_units(payload)
    raw = defaultdict(lambda: defaultdict(list))
    coverage = defaultdict(int)
    missing = []
    # Explicitly use each YYYYMM key, exclude ANN/annual values from monthly series.
    for year in range(start_year, end_year + 1):
        for month in range(1, 13):
            key = f"{year}{month:02d}"
            for p in PARAMETERS:
                src = params.get(p) or {}
                val = numeric(src.get(key))
                if p == "PRECTOTCORR":
                    val = rainfall_to_mm(src.get(key), units[p], year, month)
                if val is None:
                    missing.append(f"{p}:{key}")
                else:
                    raw[p][month].append(val)
                    coverage[p] += 1
    if any(len(raw[p][m]) == 0 for p in ("T2M", "PRECTOTCORR") for m in range(1, 13)):
        raise ClimateDataError("NASA has too many missing rainfall/temperature observations to identify seasons safely.")
    # No temperature/rain interpolation. Partial coverage is disclosed in warnings.
    result = []
    for month in range(1, 13):
        row = {"month": month, "name": MONTHS[month - 1].title()}
        for p in PARAMETERS:
            vals = raw[p][month]
            row[p] = round(mean(vals), 2) if vals else None
            row[f"{p}_samples"] = len(vals)
        result.append(row)
    annual_yearly = []
    for year in range(start_year, end_year + 1):
        totals = []
        for month in range(1, 13):
            v = rainfall_to_mm(params["PRECTOTCORR"].get(f"{year}{month:02d}"), units["PRECTOTCORR"], year, month)
            if v is None:
                break
            totals.append(v)
        if len(totals) == 12:
            annual_yearly.append(round(sum(totals), 1))
    annual = round(mean(annual_yearly), 1) if annual_yearly else None
    return result, annual, len(annual_yearly), len(missing), units


def parse_climatology(payload):
    params, units = data_and_units(payload)
    rows = []
    for month in range(1, 13):
        row = {"month": month, "name": MONTHS[month - 1].title()}
        for p in PARAMETERS:
            val = numeric((params.get(p) or {}).get(MONTHS[month - 1]))
            if p == "PRECTOTCORR":
                val = rainfall_to_mm(val, units[p], 2025, month) if val is not None else None
            row[p] = val
        rows.append(row)
    return rows, (payload.get("header") or {}).get("range"), units


def seasonal_runs(flags):
    """Find contiguous months on a calendar circle, including Dec -> Jan."""
    if len(flags) != 12:
        raise ValueError("12 monthly flags required")
    if all(flags):
        return [[i for i in range(1, 13)]]
    if not any(flags):
        return []
    starts = [i for i in range(12) if flags[i] and not flags[(i - 1) % 12]]
    runs = []
    for start in starts:
        months = []
        i = start
        while flags[i]:
            months.append(i + 1)
            i = (i + 1) % 12
        runs.append(months)
    return sorted(runs, key=lambda r: r[0])


def days_in_season(months):
    # 2025 is a non-leap reference calendar; duration is approximate across years.
    return sum(calendar.monthrange(2025, month)[1] for month in months)


# Smallest relative dip below the lesser rainfall peak that counts as a lull.
LULL_MIN_DROP = 0.25


def find_rainfall_lull(months, rainfall):
    """Find an internal dip separating two strong rainfall peaks.

    Only split a *single contiguous wet run*: a dip can be relatively dry
    compared with its neighbors while remaining above the wet-month threshold.
    These conservative heuristic thresholds are configurable in this code, and
    are not claims of agronomic validation or fixed national calendars.

    Returns the 1-based month of the lull, or None. A lull is NOT a drought.
    """
    if len(months) < 6 or len(months) == 12:
        return None

    values = [rainfall[month - 1] for month in months]
    # Candidate peaks must be local maxima with a month on either side.
    peak_indices = [i for i in range(1, len(values) - 1)
                    if values[i] >= values[i-1] and values[i] >= values[i+1]]
    if len(peak_indices) < 2:
        return None
    # Try strongest pairs first. Don't split on little oscillations in rainfall.
    candidates = sorted(
        ((i, j) for i in peak_indices for j in peak_indices if j > i and j - i >= 3),
        key=lambda pair: (min(values[pair[0]], values[pair[1]]),
                          max(values[pair[0]], values[pair[1]])),
        reverse=True,
    )
    highest_month = max(rainfall)
    for i, j in candidates:
        lesser_peak = min(values[i], values[j])
        if lesser_peak < max(90.0, highest_month * 0.55):
            continue
        valley_index = min(range(i + 1, j), key=lambda idx: values[idx])
        valley = values[valley_index]
        # A distinct lull must be at least a 25% drop from the lower peak,
        # and at least 30 mm/month below it (averaged across five years).
        # 25% splits transition-zone towns such as Techiman (Jun 221 mm,
        # Jul 155 mm, Sep 282 mm: a 30% dip) while still ignoring the
        # mild 15-20% wobbles seen in genuinely single long seasons.
        if valley > lesser_peak * (1 - LULL_MIN_DROP) or lesser_peak - valley < 30:
            continue
        # Each suggested planting window needs at least two whole months.
        if valley_index < 2 or len(months) - valley_index - 1 < 2:
            continue
        return months[valley_index]
    return None


def detect_seasons(monthly):
    """Estimate growing windows from monthly measured rainfall/temperature.

    The 60 mm/month floor screens weakly rainy months. A conservative 25% of
    the regional peak prevents an unusually wet peak from excluding months
    that are still substantial for farming. Within one long wet run, detect
    two distinct rainfall peaks separated by an August-style *relative* lull,
    without assuming the place is in Ghana or imposing fixed calendar months.
    Monthly rainfall cannot establish exact planting/harvest dates or soil water.
    """
    rainfall = [r["PRECTOTCORR"] for r in monthly]
    temps = [r["T2M"] for r in monthly]
    if any(x is None for x in rainfall + temps):
        raise ClimateDataError("Cannot identify seasons because one or more months have no climate observations.")
    threshold = max(60.0, 0.25 * max(rainfall))
    warm = [t >= 10 for t in temps]
    wet = [rain >= threshold for rain in rainfall]
    viable = [wet[i] and warm[i] for i in range(12)]
    runs = [r for r in seasonal_runs(viable) if len(r) >= 2]
    lull_months = []
    if len(runs) == 1:
        break_month = find_rainfall_lull(runs[0], rainfall)
        if break_month is not None:
            run = runs[0]
            at = run.index(break_month)
            runs = [run[:at], run[at+1:]]
            lull_months.append(break_month)

    seasons = []
    for index, months in enumerate(runs):
        end = months[-1]
        label = "Year-round" if len(months) == 12 else f"Season {index + 1}"
        seasons.append({
            "id": index + 1, "label": label, "months": months,
            "start_month": months[0], "end_month": end,
            "start_name": MONTHS[months[0]-1].title(),
            "end_name": MONTHS[end-1].title(),
            "length_days": days_in_season(months),
            "rainfall_mm": round(sum(rainfall[m-1] for m in months), 1),
            "avg_temperature_c": round(mean(temps[m-1] for m in months), 1),
        })
    dry_months = [i+1 for i in range(12) if not wet[i]]
    cool_months = [i+1 for i in range(12) if not warm[i]]
    if not seasons:
        pattern = "none"
    elif len(seasons) == 1 and len(seasons[0]["months"]) == 12:
        pattern = "year_round"
    elif len(seasons) == 2:
        pattern = "bimodal"
    elif len(seasons) == 1:
        pattern = "single"
    else:
        pattern = "multi_peak"

    return {
        "seasons": seasons, "pattern": pattern,
        "rainfall_lull_months": lull_months,
        "dry_months": dry_months,
        "wet_months": [i+1 for i in range(12) if wet[i]],
        "cool_months": cool_months,
        "rain_threshold_mm": round(threshold, 1),
        "frost_risk_months": [r["month"] for r in monthly if r["T2M_MIN"] is not None and r["T2M_MIN"] < 2],
        "method": ("Planning estimate from monthly averages: wet months have rainfall >= max(60 mm, "
                   "25% of local monthly peak) and mean air temperature >= 10°C. "
                   "Long rainy periods are split only when two strong peaks have a pronounced "
                   "intervening dip (>= 25% below the smaller peak). "
                   "A rainfall lull is not necessarily a dry or non-farmable month."),
    }


SNAPSHOT_PATH = Path(__file__).resolve().parents[1] / "data" / "demo" / "nasa_power_snapshots.json"
_snapshots = None
_nasa_failed_at = float("-inf")


def power_snapshot(dataset, lat, lon):
    """Saved, unmodified NASA POWER responses for the demo towns (see data/demo/README.md).

    Used only when the live NASA call fails, so a demo still works offline.
    Returns (payload, info) or (None, None). Never interpolates or invents values.
    """
    global _snapshots
    if _snapshots is None:
        try:
            _snapshots = json.loads(SNAPSHOT_PATH.read_text())
        except (OSError, ValueError):
            _snapshots = {}
    for name, snap in _snapshots.items():
        if abs(snap["latitude"] - lat) <= 0.02 and abs(snap["longitude"] - lon) <= 0.02 and dataset in snap:
            return snap[dataset], {"name": name, "fetched": snap["fetched"],
                                   "start_year": snap["start_year"], "end_year": snap["end_year"]}
    return None, None


async def cached_power_call(dataset, lat, lon, start_year, end_year):
    global _next_nasa_call, _nasa_failed_at
    rounded_lat, rounded_lon = round(lat, 2), round(lon, 2)
    key = f"power:v2:{dataset}:{rounded_lat:.2f}:{rounded_lon:.2f}:{start_year}-{end_year}"
    cached = services.read_cache(key)
    if cached is not None:
        return cached, True
    lock = _locks.setdefault(key, asyncio.Lock())
    async with lock:
        cached = services.read_cache(key)
        if cached is not None:
            return cached, True
        saved, info = power_snapshot(dataset, lat, lon)
        from_snapshot = saved and (saved, f"snapshot:{info['fetched']}:{info['start_year']}:{info['end_year']}")
        # NASA did not answer a moment ago, so do not make a demo wait for it again.
        if from_snapshot and time.monotonic() - _nasa_failed_at < 60:
            return from_snapshot
        url = NASA_BASE + ("/climatology/point" if dataset == "climatology" else "/monthly/point")
        params = {
            "community": "AG", "latitude": rounded_lat, "longitude": rounded_lon,
            "parameters": ",".join(PARAMETERS), "format": "JSON",
        }
        if dataset == "monthly":
            params.update({"start": str(start_year), "end": str(end_year)})
        # Requests start a moment apart to be polite to NASA, but do not wait for each other's answers.
        now = time.monotonic()
        start = max(now, _next_nasa_call)
        _next_nasa_call = start + 0.5
        await asyncio.sleep(start - now)
        try:
            # A place with a saved copy gives up sooner than one that has nothing else to show.
            patience = {'timeout': 6, 'attempts': 1} if from_snapshot else {'timeout': 20}
            response = await services.request_json(url, params, **patience)
        except services.ProviderUnavailable:
            if not from_snapshot:
                raise
            _nasa_failed_at = time.monotonic()
            return from_snapshot
        # Do not cache invalid payloads.
        data_and_units(response)
        services.write_cache(key, response, CACHE_TTL)
        return response, False


async def climate_report(lat, lon, today=None):
    today = today or date.today()
    end_year = today.year - 1
    start_year = end_year - 4
    warnings = []
    # Caching raw NASA responses individually also handles partial failures.
    climatology = None
    monthly = None
    sources_cached = {}
    datasets = ("monthly", "climatology")
    answers = await asyncio.gather(*(cached_power_call(d, lat, lon, start_year, end_year) for d in datasets), return_exceptions=True)
    for dataset, answer in zip(datasets, answers):
        try:
            if isinstance(answer, BaseException):
                raise answer
            response, cached = answer
            if dataset == "monthly":
                monthly = response
            else:
                climatology = response
            sources_cached[dataset] = cached
        except (services.ProviderUnavailable, ClimateDataError) as exc:
            warnings.append(f"NASA {dataset} dataset unavailable: {exc}")
    snapshot_dates = sorted({str(v).split(':')[1] for v in sources_cached.values() if str(v).startswith('snapshot:')})
    if str(sources_cached.get('monthly', '')).startswith('snapshot:'):
        # A saved copy covers the years it was downloaded for; label those, not this year's window.
        _, _, snap_start, snap_end = str(sources_cached['monthly']).split(':')
        start_year, end_year = int(snap_start), int(snap_end)
    if snapshot_dates:
        warnings.append("NASA POWER could not be reached, so Agronex used its saved copy of the NASA data for this town "
                        f"(downloaded {', '.join(snapshot_dates)}).")

    if monthly is None and climatology is None:
        raise services.ProviderUnavailable("NASA POWER is currently unavailable for this location. Please retry later. No estimated climate data were generated.")

    baseline = None
    baseline_range = None
    if climatology is not None:
        try:
            baseline, baseline_range, _ = parse_climatology(climatology)
        except ClimateDataError as exc:
            warnings.append(f"Historical baseline could not be interpreted: {exc}")

    period = f"{start_year}–{end_year}"
    primary_source = "recent_five_years"
    annual = None
    full_years = 0
    missing = 0
    if monthly is not None:
        try:
            rows, annual, full_years, missing, _ = parse_monthly(monthly, start_year, end_year)
            if missing:
                warnings.append(f"{missing} monthly parameter values are missing. Missing readings were not interpolated.")
            if full_years < 5:
                warnings.append(f"Annual rainfall uses {full_years} of 5 complete years; other years had missing precipitation.")
        except ClimateDataError as exc:
            warnings.append(f"Recent five-year data could not be interpreted: {exc}")
            monthly = None
    if monthly is None:
        if baseline is None:
            raise services.ProviderUnavailable("NASA did not return sufficient rainfall and temperature data. Please retry later.")
        rows = baseline
        primary_source = "historical_climatology_fallback"
        period = baseline_range or "NASA historical climatology"
        warnings.append("Using NASA's historical climatology instead of recent five-year measurements; this is not a five-year trend.")
        if all(r["PRECTOTCORR"] is not None for r in baseline):
            annual = round(sum(r["PRECTOTCORR"] for r in baseline), 1)
    try:
        seasons = detect_seasons(rows)
    except ClimateDataError as exc:
        warnings.append(str(exc))
        seasons = {"seasons": [], "pattern": "unknown", "rainfall_lull_months": [], "dry_months": [], "wet_months": [], "cool_months": [], "rain_threshold_mm": None, "frost_risk_months": [], "method": "Insufficient measurements to detect seasons."}

    return {
        "location": {"latitude": round(lat, 4), "longitude": round(lon, 4)},
        "period": period, "primary_source": primary_source,
        "monthly": rows, "historical_climatology": baseline,
        "historical_range": baseline_range,
        "annual_rainfall_mm": annual,
        "avg_temperature_c": (round(mean([r["T2M"] for r in rows if r["T2M"] is not None]), 1) if any(r["T2M"] is not None for r in rows) else None),
        "complete_rainfall_years": full_years if primary_source == "recent_five_years" else None,
        "seasons": seasons, "warnings": warnings,
        "cache": sources_cached,
        "units": {"temperature": "°C", "rainfall": "mm/month", "humidity": "%", "solar": (data_and_units(monthly or climatology)[1].get("ALLSKY_SFC_SW_DWN") or "unit not provided")},
        "source": "NASA POWER AG community; monthly point + climatology point; rainfall converted from source units using calendar days.",
        "disclaimer": "Regional-scale climate estimates, not farm soil measurements or exact planting-date forecasts. Confirm with a local agricultural extension officer.",
    }
