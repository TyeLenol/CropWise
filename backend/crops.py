"""Transparent Stage 3 crop-screening engine.

Crop thresholds are labelled *unvalidated prototype assumptions*. NASA data are
always requested via backend.climate; never use fake weather in production.
"""
import calendar
import json
import math

from backend.config import ROOT
CATALOG = json.loads((ROOT / "data" / "crops.json").read_text(encoding="utf-8"))
CONFIG = json.loads((ROOT / "data" / "scoring.json").read_text(encoding="utf-8"))

CATEGORIES = {"cereals", "legumes", "roots and tubers", "vegetables", "cash and spices"}
SOILS = {"unknown", "sandy", "loam", "clay"}
# Long-lived crops cannot be evaluated with only one season's precipitation.
# These categories are decision-support *scope* gates, not new crop thresholds.
PERENNIAL_CROPS = {'cocoa', 'coffee-arabica', 'banana', 'plantain', 'pineapple', 'sugarcane'}
# Many crops tie on score. Between crops with the same fit label, the ones widely grown and
# sold in Ghana come first. This is an order for reading, not a claim that they fit better.
COMMON_IN_GHANA = ('maize', 'rice', 'cowpea', 'groundnut', 'sorghum', 'soybean', 'pearl-millet', 'tomato',
                   'chilli-pepper', 'okra', 'onion', 'garden-egg', 'sweet-potato', 'bambara-groundnut',
                   'cabbage', 'watermelon', 'cassava', 'yam', 'plantain', 'cocoyam', 'cocoa')
FIT_ORDER = ('Excellent', 'Good', 'Marginal', 'Poor')
REFERENCE_GUIDANCE = {
 'cocoa': ('The International Cocoa Organization describes approximately 1,500–2,000 mm of well-distributed annual rain as generally preferred for cocoa, with dry spells shorter than three months. This is NOT a plot-level suitability finding.',
           'https://www.icco.org/growing-cocoa/'),
 'cassava': ('FAO reports that cassava generally prefers about 1,000–1,500 mm of well-distributed annual rain; drainage, cultivar and harvest period matter. One rainy season cannot judge its full cycle.',
             'https://www.fao.org/4/y2413e/y2413e07.htm'),
 'maize': ('Ghana planting guidance is agro-ecological-zone and variety specific; regional monthly historical means cannot determine an exact planting day.',
           'https://www.mofa.gov.gh/site/images/pdf/production_guides/GUIDE_TO_MAIZE_PRODUCTION.pdf'),
}



def validate_catalog():
    """Stop at start if the crop list is damaged, rather than give wrong advice."""
    def check(ok):
        if not ok:
            raise ValueError(f"data/crops.json or data/scoring.json is not valid (crop: {crop_id})")

    crop_id = "none"
    check(len(CATALOG["crops"]) >= 50)
    ids = set()
    for crop in CATALOG["crops"]:
        crop_id = crop["id"]
        check(crop["id"] not in ids)
        ids.add(crop["id"])
        check(crop["category"] in CATEGORIES)
        check(crop["cycle_days"] >= 25)
        check(crop["family"] and crop["common_pests_diseases"])
        check(crop["root_depth"] in {"shallow", "medium", "deep"})
        check(crop["nitrogen_role"] in {"fixer", "heavy feeder", "light feeder"})
        check(crop["drought_tolerance"] in {"high", "medium", "low"})
        check(set(crop["preferred_soils"]) <= SOILS - {"unknown"})
        for k in ("temperature_c", "rainfall_cycle_mm"):
            x = crop[k]
            check(x["absolute_min"] < x["optimal_min"] <= x["optimal_max"] < x["absolute_max"])
    check(abs(sum(CONFIG["weights"].values()) - 1) < 0.001)


validate_catalog()


def trapezoid(value, limits):
    """0 outside absolute bounds, 1 in optimal range, linear shoulders."""
    if value is None or not math.isfinite(value):
        return 0.0
    amin, omin = limits["absolute_min"], limits["optimal_min"]
    omax, amax = limits["optimal_max"], limits["absolute_max"]
    if value < amin or value > amax:
        return 0.0
    if omin <= value <= omax:
        return 1.0
    if value < omin:
        return max(0.0, min(1.0, (value - amin) / (omin - amin)))
    return max(0.0, min(1.0, (amax - value) / (amax - omax)))


def as_daily_climate(season, monthly):
    """Create a typical non-leap reference year's days from NASA monthly means.

    This is a deterministic *derived daily average*, not a daily NASA forecast.
    It supports fair crop-cycle rainfall comparisons within a longer season.
    """
    by_month = {row["month"]: row for row in monthly}
    days = []
    for month in season["months"]:
        row = by_month[month]
        temp = row.get("T2M")
        rain = row.get("PRECTOTCORR")
        if temp is None or rain is None or rain < 0:
            return []
        count = calendar.monthrange(2025, month)[1]
        for day in range(1, count + 1):
            days.append({"month": month, "day": day, "temperature": temp, "rainfall": rain / count})
    return days


def score_for_window(crop, weather, soil, irrigation, full_season_length):
    """Evaluate crop against a possible sowing interval in selected season."""
    n = len(weather)
    avg_temp = sum(d["temperature"] for d in weather) / n
    rain = sum(d["rainfall"] for d in weather)
    tfit = trapezoid(avg_temp, crop["temperature_c"])
    rfit = trapezoid(rain, crop["rainfall_cycle_mm"])
    # Only a qualitative bonus. We do NOT invent an irrigation amount in mm.
    if irrigation and rain < crop["rainfall_cycle_mm"]["optimal_min"]:
        rfit = 1 - (1 - rfit) * CONFIG["irrigation_shortfall_multiplier"]
    fits = crop["cycle_days"] <= full_season_length
    if fits:
        spare_fraction = (full_season_length - crop["cycle_days"]) / full_season_length
        cycle_score = 0.75 + 0.25 * min(spare_fraction / 0.25, 1.0)
    else:
        cycle_score = 0.0
    soil_score = 0.65 if soil == "unknown" else (1.0 if soil in crop["preferred_soils"] else 0.25)
    w = CONFIG["weights"]
    score = round(100 * (w["temperature"] * tfit + w["rainfall"] * rfit + w["cycle"] * cycle_score + w["soil"] * soil_score))
    if not fits:
        score = min(score, 39)
    if avg_temp < crop["temperature_c"]["absolute_min"] or avg_temp > crop["temperature_c"]["absolute_max"]:
        score = min(score, 39)
    # An absolute water deficit must not score as Good just because temperature
    # and cycle length happen to fit. Irrigation availability is NOT a measured
    # water volume, so even an irrigated deficit remains explicitly uncertain.
    if rain < crop["rainfall_cycle_mm"]["absolute_min"]:
        score = min(score, 49 if irrigation else 39)
    # If typical rain is above the crop's absolute range, irrigation cannot fix excess.
    if rain > crop["rainfall_cycle_mm"]["absolute_max"]:
        score = min(score, 49)
    return {
        "score": max(0, min(100, score)), "temperature_fit": round(tfit, 3),
        "rainfall_fit": round(rfit, 3), "soil_fit": round(soil_score, 3),
        "cycle_fit": round(cycle_score, 3), "estimated_cycle_rainfall_mm": round(rain, 1),
        "estimated_cycle_temperature_c": round(avg_temp, 1),
        "fits_season": fits,
    }


def crop_season_score(crop, season, monthly, soil="unknown", irrigation=False):
    if soil not in SOILS:
        raise ValueError("Unknown soil type")
    days = as_daily_climate(season, monthly)
    if not days:
        raise ValueError("NASA rainfall or temperature missing for detected growing period")
    cycle = crop["cycle_days"]
    if cycle > len(days):
        options = [(0, days)]
    else:
        offsets = list(range(0, len(days) - cycle + 1, 7))
        if offsets[-1] != len(days) - cycle:
            offsets.append(len(days) - cycle)
        options = [(offset, days[offset:offset+cycle]) for offset in offsets]
    best = None
    best_offset = 0
    for offset, weather in options:
        score = score_for_window(crop, weather, soil, irrigation, len(days))
        if best is None or score["score"] > best["score"]:
            best, best_offset = score, offset
    assert best is not None
    threshold = CONFIG["suitability_labels"]
    if best["score"] >= threshold["excellent_min"]:
        label = "Excellent"
    elif best["score"] >= threshold["good_min"]:
        label = "Good"
    elif best["score"] >= threshold["marginal_min"]:
        label = "Marginal"
    else:
        label = "Poor"
    # We deliberately don't claim to know the day of sowing from monthly means.
    start = days[best_offset]
    stop = days[min(best_offset + min(cycle, len(days)) - 1, len(days) - 1)]
    notes = []
    if not best["fits_season"]:
        notes.append(f"Needs about {cycle} days but this growing window has only {len(days)} days.")
    else:
        notes.append(f"Fits within the {len(days)}-day growing window ({cycle} days to harvest)." )
    temp_bounds = crop["temperature_c"]
    rain_bounds = crop["rainfall_cycle_mm"]
    t = best["estimated_cycle_temperature_c"]
    r = best["estimated_cycle_rainfall_mm"]
    notes.append(f"Typical cycle temperature {t:.1f}°C; crop's indicative optimum {temp_bounds['optimal_min']}–{temp_bounds['optimal_max']}°C.")
    notes.append(f"Typical rainfall during its cycle about {r:.0f} mm; indicative optimum {rain_bounds['optimal_min']}–{rain_bounds['optimal_max']} mm.")
    # Plain-language direction of each fit, for farmer-facing text (no thresholds shown).
    def _side(value, bounds):
        if value < bounds["optimal_min"]:
            return "below"
        if value > bounds["optimal_max"]:
            return "above"
        return "within"
    fit_summary = {
        "rain": _side(r, rain_bounds),
        "temperature": _side(t, temp_bounds),
        "soil": "unknown" if soil == "unknown" else ("match" if soil in crop["preferred_soils"] else "mismatch"),
        "fits_season": bool(best["fits_season"]),
    }
    if soil == "unknown":
        notes.append("Soil type unknown; score uses a neutral soil assumption.")
    elif soil not in crop["preferred_soils"]:
        notes.append(f"{soil.title()} soil is not among this crop's preferred textures.")
    else:
        notes.append(f"{soil.title()} soil matches the crop's preferred textures.")
    if irrigation and r < rain_bounds["optimal_min"]:
        notes.append("Irrigation may help a rainfall shortfall; water volume and timing are not known.")
    if r < rain_bounds["absolute_min"]:
        notes.append("Rainfall falls below this crop's indicative survival threshold. Without a verified irrigation schedule, planting could fail.")
    if r > rain_bounds["absolute_max"]:
        notes.append("Excess seasonal water may require drainage; this rainfall estimate is not a soil-water measurement.")
    cold_risk_months = {month for month in season["months"]
                        if any(row["month"] == month and row.get("T2M_MIN") is not None
                               and row["T2M_MIN"] < 2 for row in monthly)}
    if cold_risk_months and not crop["frost_tolerant"]:
        best["score"] = min(best["score"], 39)
        label = "Poor"
        notes.append("Monthly mean minimum temperatures flag possible frost exposure; this crop is not listed as frost-tolerant. Actual frosts require local verification.")
    # An off-season crop or perennial is *not* evidence of unsuitable land.
    # Do not emit a deceptive numerical rank for a duration we did not model.
    long_cycle = crop['id'] in PERENNIAL_CROPS or cycle > len(days)
    annual_rain = None
    if len(monthly) == 12 and all(isinstance(row.get('PRECTOTCORR'), (int,float)) and
                                   math.isfinite(row['PRECTOTCORR']) and row['PRECTOTCORR'] >= 0 for row in monthly):
        annual_rain = round(sum(row['PRECTOTCORR'] for row in monthly),1)
    guidance = REFERENCE_GUIDANCE.get(crop['id'])
    if guidance:
        notes.append(guidance[0])
    if long_cycle:
        notes.insert(0, 'Not ranked: the crop needs a longer assessment than this single detected rainy season. This does not mean the land is poor for the crop.')
        if annual_rain is not None:
            notes.append(f'Historical regional annual rain is about {annual_rain:.0f} mm; its distribution and plot conditions still need checking.')
    return {
        "id": crop["id"], "name": crop["name"], "category": crop["category"],
        "family": crop["family"], "cycle_days": cycle,
        "nitrogen_role": crop["nitrogen_role"], "root_depth": crop["root_depth"],
        "drought_tolerance": crop["drought_tolerance"],
        "preferred_soils": crop["preferred_soils"],
        "common_pests_diseases": crop["common_pests_diseases"],
        "score": None if long_cycle else best["score"],
        "suitability": "Needs longer assessment" if long_cycle else label,
        "screening_status": "multi_season_not_ranked" if long_cycle else "preliminary_seasonal_match",
        "reference_checked": bool(guidance), "reference_url": guidance[1] if guidance else None,
        "historical_annual_rainfall_mm": annual_rain if long_cycle else None,
        "model_limitations": ["No soil test", "No cultivar/seed variety", "Regional monthly averages, not a forecast"],
        "factors": {k: best[k] for k in ("temperature_fit", "rainfall_fit", "soil_fit", "cycle_fit")},
        "fits_season": best["fits_season"],
        "estimated_cycle_rainfall_mm": best["estimated_cycle_rainfall_mm"],
        "estimated_cycle_temperature_c": best["estimated_cycle_temperature_c"],
        "indicative_planting_month": calendar.month_abbr[start["month"]],
        "indicative_harvest_month": calendar.month_abbr[stop["month"]],
        "reasons": notes,
        "fit_summary": fit_summary,
        "data_status": crop["data_status"],
    }


def reading_order(crop):
    """Best fit first, then common Ghanaian crops, then score. Unranked long-cycle crops go last."""
    unranked = crop["score"] is None
    common = COMMON_IN_GHANA.index(crop["id"]) if crop["id"] in COMMON_IN_GHANA else len(COMMON_IN_GHANA)
    return (unranked, 0 if unranked else FIT_ORDER.index(crop["suitability"]), common, -(crop["score"] or 0), crop["name"])


def build_report(climate_report, soil, irrigation):
    if soil not in SOILS:
        raise ValueError("Soil type must be unknown, sandy, loam, or clay.")
    detected = climate_report["seasons"]["seasons"]
    if not detected:
        return {"period": climate_report["period"], "source": climate_report["primary_source"],
                "seasons": [], "data_status": CATALOG["metadata"]["status"],
                "warning": "No dependable rain-fed growing window; Agronex cannot rank crops for this location."}
    result = []
    for season in detected:
        options = [crop_season_score(c, season, climate_report["monthly"], soil, irrigation)
                   for c in CATALOG["crops"]]
        options.sort(key=reading_order)
        result.append({"id": season["id"], "label": season["label"],
                       "months": season["months"], "length_days": season["length_days"],
                       "start_name": season["start_name"], "end_name": season["end_name"],
                       "crops": options})
    return {"period": climate_report["period"], "source": climate_report["primary_source"],
            "location": climate_report["location"], "seasons": result,
            "weights": CONFIG["weights"], "data_status": CATALOG["metadata"]["status"],
            "catalog_size": len(CATALOG["crops"]),
            "warning": ("Prototype screening only: crop thresholds are manually curated assumptions "
                        "inspired by FAO EcoCrop descriptors, not independently verified FAO crop records. "
                        "NASA monthly climate is regional-scale and does not measure field soil quality. "
                        "Rainfall during each crop cycle is estimated from monthly averages, not forecast. "
                        "Long-cycle crops are not ranked by this short-season model. "
                        "FAO/EcoCrop descriptors and selected Ghana crop guides are reference context only; "
                        "our numerical thresholds for the 60 crops are NOT validated. "
                        "Confirm planting choices, varieties, field drainage, and sowing dates with an agricultural extension officer.")}

