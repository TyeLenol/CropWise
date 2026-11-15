# CROPWISE — COMPLETE PROJECT HANDOFF FOR CLAUDE (REGENERATED v2)

> **DOCUMENT EDITION:** 15 November 2026 · REGENERATED v2 (new file, not the previous broken download).
> **SOURCE AUDIT:** Challenge requirements cross-checked against the NASA Space Apps local-event mirror (24 resource entries). CropWise implementation status checked against the packaged React migration README and test report.
> **OFFICIAL CHALLENGE:** https://www.spaceappschallenge.org/2026/challenges/field-shift-adapting-farms-with-nasa-data/
> **RESOURCES MIRROR:** https://hackathlone.com/challenges/adapting-farms-with-nasa-data
> **DESIGN REFERENCE NOTICE:** The accompanying generated mockup images are concepts only: weather temperatures, rainfall probabilities, crop status, market prices, profits, and irrigation alerts depicted in them are illustrative and **must never be copied into the running app as real data**. Any language spellings and translations need native-speaker review.
> **IMPORTANT:** Current implemented features and proposed next features are explicitly distinguished below.

**Updated priorities (November 2026):** Farmer choice across multiple rotations; language-first access for Twi, Ga, Ewe and English; spoken explanations; outdoor-readable design; conditional irrigation/water-stress advice; flexible farmer-chosen planting/harvest horizon. All of these are **proposed requirements, not existing implemented features**.

**Status:** Working Python/legacy-web prototype covering five stages; React/TypeScript/Tailwind migration source prepared but its npm production build and React browser journey have not yet been verified on the developer's Windows machine. **This brief is for planning and discussion, not a request to rewrite code immediately.**


## READ FIRST — scope for Claude and reproducibility

**This handoff is a specification + an audit, not a claim that all planned capabilities already exist.** It accompanies the separate file `CropWise_NASA_2026_Resources_24_Links_REGENERATED_v2.md` and the project's `CropWise_React_Tailwind_Mobile.zip` source archive.

1. **What is implemented:** Five-stage Python/FastAPI + original web prototype; NASA POWER climate retrieval, rainfall-based growing period estimates, 60-crop provisional scoring, a persisted Farm Profile, deterministic rotation proposals, basic plan comparison, swaps, PDFs, and the section-navigation UI. The React/TypeScript/Tailwind frontend source has been added.
2. **What is not verified:** A complete `npm install` + `npm run build` + React end-to-end run, live weather forecast, farm polygon map, multiple named farms, Ghanaian market price pipeline, real financial net-margin estimates, GPM/SMAP/NDVI integrations, multilingual speech, field-level crop-water-stress diagnosis. Do not demo these as already working.
3. **Latest tests from the source package's report:** 88 Python checks passed in the preparation environment, but the actual React production build was **not performed** there due to npm registry access. These results do not establish current correctness on another machine.
4. **Scientifically consequential known bug:** Cocoa/perennial suitability can be misclassified by treating the entire multi-year crop duration as though it must fit one rainy season. The legacy ranking data are preliminary. **Correct and source-validate crop requirements before using scores to make actual planting decisions.**
5. **User intent:** This conversation is currently about *brainstorming and transferring complete project context to Claude*. Claude should first examine the ZIP and propose a feasible demo plan, not rewrite the whole codebase without a new instruction.

### Architecture verification (from the provided project ZIP)

- `web/`: React 19, TypeScript, Tailwind CSS 4, Vite, Recharts and Lucide React; API client and five `pages/` modules. Build artifact `web/dist` is created by npm, not included by default.
- `backend/`: FastAPI app, geocoding, NASA POWER climate, crop scoring, Farm Profile and rotation engine.
- `data/`: `crops.json`, `scoring.json`, `rotation_rules.json`; SQLite files are generated at runtime.
- `frontend/`: working legacy web UI fallback if React has not been built.
- `tests/`: Python regression/integration tests. Confirm current outcomes by running them after extraction.

### Data and decision provenance policy

For every claim shown to a farmer, preserve `source`, `observation_time`, `geographic_resolution`, `quality_status` and `confidence_or_limitation`. Keep separate: historic climate, recent satellite estimate, numerical forecast, farm-reported history, provisional agronomic assumption, and actual local market observation. **Never display invented/demo data without an explicit label, and never convert coarse regional soil moisture into a definitive field-level instruction to irrigate.**

## 1. Product identity and mission

CropWise is a Ghana-focused, mobile-first agricultural decision-support web application inspired by NASA's challenge on adapting farming through Earth observation and crop rotations. Its mission is to help rain-fed farmers make climate-aware planting decisions, improve soil health through sensible crop sequences (especially appropriate legumes), manage disease and water risks, and protect their livelihoods by considering local crop prices and likely farming costs. CropWise must **support, not replace**, farmers' decisions and agricultural extension advice.

**Core user question:** “Given my actual farm, rainfall conditions, what I grew before, and the markets I can sell to, what should I plant next—and what rotation is likely to be practical and financially viable?”

The target user is a Ghanaian farmer who may be older, have limited literacy, low vision or other disabilities, use a phone outdoors in bright sun, have intermittent connectivity, and speak **Twi, Ga, or Ewe more comfortably than English**. **Accessibility and supported language choice are day-one product requirements, not eventual extras.** Put language selection before onboarding, keep it changeable at any time, use short spoken/visual instructions, large contrast-rich controls, and preserve a low-bandwidth path. Never hide uncertainty or invent data.

## 2. Challenge interpretation

The challenge encourages combining NASA long-term environmental data with local agriculture to compare crop rotation strategies that may improve soil health and climate resilience. It suggests at least three scenarios **including the farmer's existing rotation**, explanations of evidence, benefits, downsides/risks, and acknowledgment of knowledge gaps. **Rotation recommendations are options, not orders:** farmers must be able to compare them and make the final choice, even when the app identifies risks. NASA resources suggested include POWER, GPM/IMERG, SMAP, Landsat, MODIS/VIIRS, ECOSTRESS, SRTM, and others. The provided resource list also contains U.S.-specific datasets (USDA Web Soil Survey, CDL, PRISM, SSURGO, NAIP), which are not appropriate primary soil and agricultural sources for Ghana.

## 3. What's already implemented — do not confuse with proposed features

### Stage 1 — Location
- Browser location permission, place-name search through an external geocoder, manual latitude/longitude entry, editable location and coordinate validation.
- Backend endpoints `GET /api/geocode` and `GET /api/reverse` with fallbacks and clear API errors.
- **Not yet implemented:** drawing a farm polygon, automatically calculating farm area, or managing multiple named farms.

### Stage 2 — NASA climate and growing seasons
- FastAPI backend calls **NASA POWER** for monthly historical climate (five complete years, previously 2021–2025 for the 2026 build) and historical climatology.
- Requested variables include mean/max/min air temperature, precipitation, relative humidity and surface solar radiation. Handles missing `-999` values and caches provider responses.
- Displays monthly rainfall/temperature, annual rainfall, average temperature, and rainfall-driven estimated growing periods.
- Season detector was revised to recognize a midyear rainfall dip between two peaks (e.g., estimated March–July and September–November windows near Kumasi). This is an **indicative historical planning heuristic**, not a real-time planting-onset forecast.
- **Not implemented:** live 7-day forecasts, recent GPM rainfall updates, SMAP soil moisture, real drought prediction, NDVI, and field-scale stress mapping.

### Stage 3 — Crop suitability and selection
- `data/crops.json`: **60** crop profiles (cereals, legumes, vegetables, roots/tubers, cash crops) with crop family, indicative climate requirements, cycle length, nitrogen role, root depth, pest notes, and soil preferences.
- `backend/crops.py` returns crop suitability results for detected seasons. Farmers select at least two crops for rotation planning.
- Existing prototype `data/scoring.json` weights are **temperature 30%, rainfall 30%, season-length fit 30%, soil fit 10%**; labels use cutoffs 85 Excellent, 70 Good, 50 Marginal, below 50 Poor. Crops unable to complete a detected season can be capped at Poor.
- **Critical known scientific defect:** cocoa was incorrectly called Poor near Ghanaian cocoa-growing areas because perennial cocoa was compared against a single rainy-season length. Other long-duration crops could also be mis-scored. Crop requirement values/weights are preliminary assumptions, not scientifically validated FAO EcoCrop records. Do NOT trust numerical suitability as an agronomic verdict until validation and perennial/annual separation are done.

### Stage 4 — Farm Profile
- Originally a longer intake, later simplified visually to four sections: **Your Farm Today, Your Farming Conditions, Your Farming Goals, Review Your Farm Profile**.
- Collects previous/current crops, expected harvest timing, selected upcoming growing season, crops wanted/excluded, main goal, fallow preference and planning horizon, plus optional soil type/drainage, irrigation, pests, labour/resources, market/storage and plot characteristics.
- Uses Stage 2 detected seasons and Stage 3 selected crops. Structured `farmProfile` JSON stored in SQLite by a browser-generated session ID. Has backend validation, draft autosave and review/edit options.
- Endpoints: `POST /api/farm-profile/context`; `GET /api/farm-profile`; `POST /api/farm-profile`.
- **Needed UX improvement:** only ask essential questions in initial onboarding; prepopulate reliable data from location/environmental resources, mark estimates as estimates, and let farmers add details later. Add an easy farmer-selected **target planting window, desired harvest month, or short/medium/long crop-cycle preference** when useful. The farmer is selecting a planning goal, not overriding a crop's biological maturity duration; the app must test whether chosen crops can actually mature in time. Do not ask a satellite to infer actual pest history, fertilizer use, previous crop, or irrigation availability.

### Stage 5 — Rotation planner
- Deterministic constraint-based Python generator (`backend/rotation.py`), not an LLM-generated plan. Uses the saved Stage 4 profile, the historical NASA climate report and Stage 3 crop scores.
- Creates 2–4-year seasonal sequences for **one plot**, checking suitability/season length, botanical family gaps, nitrogen-feeder sequence, root-depth considerations, soil-rest/fallow preference and selected/excluded crops. Can add clearly flagged legume candidates. Saves proposed plans and supports validated crop swaps, printable result and PDF export.
- The current strategies are named **Balanced plan, Soil recovery plan, Your crop priorities**; there may be fewer than three distinct valid plans if constraints are tight. This is **not** a true financial comparison and does **not** include an explicit existing-rotation baseline. A future upgrade must show several genuinely different options with understandable **benefits, costs, trade-offs, weather/water/market/pest risks and unknowns**, and let the farmer freely select or reject each. Do not label a preferred strategy as guaranteed optimal.
- Perennial and some multi-season crops are excluded from ordinary short-season rotation slots and flagged for separate long-term planning. This exclusion does not fix Stage 3 cocoa scoring.
- Endpoints: `POST /api/rotation/generate`; `GET /api/rotation`; `POST /api/rotation/swap`; `POST /api/rotation/pdf`.
- Current soil-health score is a **heuristic of rotation diversity/legume/rest**, not a measured soil test or a guaranteed yield/soil improvement.

## 4. UI and latest architecture

- Legacy working frontend: HTML, JavaScript and CSS; premium forest-green/off-white design across all five stages, mobile cards, progress/navigation menu, climate charts, crop cards and rotation timeline. Preserved in `/frontend` as a fallback.
- Most recent project: **CropWise 2.0 React migration**, with **React 19, TypeScript, Tailwind CSS 4, Vite, Recharts, Lucide icons**, `web/src/pages/` components, shared components, and typed API access.
- Python backend remains **FastAPI**, storing profile/rotation state in **SQLite**. NASA/geocoding requests go through the backend, not directly from React.
- React source includes navigation, farm forms, rotation plan/swap/PDF UI, a PWA manifest and service-worker shell (not full offline weather support). When built, FastAPI can serve `web/dist`; otherwise it serves the legacy frontend. The old frontend remains available.
- Tested before handoff: **88 Python regression/source integration tests passed**, React TS/TSX source parsed successfully. A full `npm install`, `npm run typecheck`, `npm run build`, real React browser flow and live React NASA retrieval **were not verified** in the build environment because npm registry access was unavailable. These steps should be validated on the developer's PC before claiming the migration is complete.
- This is a **small hackathon/demo project**, not a scaled production service. No public deployment yet. Current use involves starting FastAPI locally; Python `.venv` is created once and reused, not recreated on every visit.

## 5. Crucial rethinking: two separate user modes

**New farm setup (brief):** **first ask the preferred language (English, Twi, Ga, Ewe)** and offer a prominent audio-readout option; identify farm using GPS/search + boundary drawing; automatically obtain climate/environment information; ask only what is currently planted, what was planted previously, whether rain-fed/irrigated, farmer's main priority, and optionally when they want to plant/harvest. Additional crop history, pests, inputs, market access, field conditions and costs are optional follow-up details. Every prefilled property must show source, date, spatial scale and uncertainty.

**Daily/weekly farm dashboard:** list one or more named farms, a selected farm's approximate polygon/area, today's weather and 7-day forecast (from a forecast service), latest available GPM rainfall, optional regional SMAP moisture and trend, planting/rainfall alerts, next scheduled crop/season, and market info. Where defensible, show a **simple actionable water-status card** with a spoken explanation, e.g. “Your crop may need water soon; check the soil before watering.” Primary screens should be short, visual and action-oriented; detailed data available on demand. **None of this dashboard/field-boundary/recent-weather functionality is currently implemented.**

## 6. Farm boundary map proposal

Farmer locates field in a satellite basemap, taps boundary vertices to form an editable polygon, and saves GeoJSON plus computed approximate area. MapLibre + a polygon-drawing library is a candidate. Use GPS recentering and manual corrections; permit small fields and irregular boundaries. **Satellite basemap imagery is not necessarily updated daily.** It may be old; optical Sentinel-2 (nominal 5-day revisit) and Landsat 8/9 (~8-day combined repeat) are frequently obscured by cloud, so do not promise a fresh cloud-free image each day. Show imagery acquisition date where available. GPM near-real-time rainfall and SMAP regional soil moisture are different scientific layers from the detailed basemap. Their coarse cells can cover many small farms. Never claim their value is measured inside the exact drawn plot.

## 7. Proposed environmental and local data priorities

**Existing:** NASA POWER for long-term climatology and season screening.

**Next:**
1. **GPM/IMERG Early** for recent rainfall and 7/30/90-day rainfall anomalies (near-real-time, approximately 10-km grid, ~4-hour latency in NASA's description).
2. **GMet forecasts or Open-Meteo** for today's and the next seven days' conditions. A forecast is model-based and different from satellite observation.
3. **SMAP** for regional surface moisture anomalies (roughly 2–3-day revisit, coarse resolution), clearly not a soil test.
4. **Sentinel-2/Landsat** for historical vegetation/NDVI, bare-ground and field-level visual context, weather/cloud permitting.
5. **SRTM** slope/terrain; **ISRIC SoilGrids** estimated soil properties with caution (250-metre predictions and the service's REST API was paused when checked); Ghana-specific soil information if found.
6. **MoFA SRID Ghana commodity-price releases** and historical crop yields, WFP/FEWS NET historical Ghana market prices where appropriate, Ghana-specific crop/extension advice. The market data is not guaranteed current or downloadable through a stable API, and any displayed figures must show observation date, market, crop units and source.

Some resources in the NASA handout (USDA WSS, PRISM, CropScape/CDL, SSURGO, NAIP) are principally U.S. products and should **not** be relied on for Ghanaian soil or farm prices.

## 8. Most important new feature: compare soil health AND financial viability

The farmer's livelihood matters. The app should compare at least **three** alternatives **including the farmer's existing/current rotation if known**. The farmer, not the software, chooses which rotation to adopt. Provide a side-by-side view with a spoken **“What you gain / What you give up / What might go wrong”** summary for every option:
- Existing practice baseline (may be unbalanced or riskier; show comparison without pretending it passes new rotation constraints).
- Income-oriented feasible rotation.
- Balanced soil-health-and-income rotation.
- Optionally climate-resilient/water-saving rotation.

Compare suitability, likely rainfall/water stress, rotation diversity, legume use, disease/pest-history conflicts, soil cover, farmer constraints, local market access and **estimated gross margins**. Do not collapse economic, soil and climate outcomes into an unexplained single score. Show multiple distinct plans as selectable cards/table; make risks and missing data visible, and allow manual crop swaps/revalidation and farmer override of noncritical preferences. A farmer declining a preferred strategy should not be blocked by the interface; only invalid or physically implausible crop plans need clear constraints. For each crop, annual/seasonal gross margin requires expected marketable yield × expected **farmgate-equivalent** price minus variable costs, with land area and compatible units. Show a range or unknown if data is weak; today's market price is NOT necessarily harvest-time price. Avoid fake price, yield, profit or certainty. Legumes need viable local markets and seed availability, not just theoretical nitrogen benefits. If pest data isn't known, don't claim specific pathogens are present. For already planted cocoa or other perennials, use a different multi-year agroforestry/intercropping model rather than forcing a seasonal maize-style rotation.

## 9. Accessibility, language-first UX and trust principles — **core requirements**

**Why this matters:** The primary users may be older adults, people with limited literacy, users with low vision, and farmers operating phones outdoors in harsh sunlight. A working app is not accessible merely because its layout is mobile-responsive. Accessibility must be included in user testing and considered part of product correctness.

### 9.1 Choose language from the very first screen
- Before location setup, display four **large tap choices**: **Twi (Akan), Ga, Ewe, English**. Make the choice easy to change from every major screen and remember it across visits.
- Use clear, culturally familiar agricultural wording. Have **native speakers and Ghanaian extension practitioners review translations**, especially urgent weather/watering alerts, pest language, market terms, consent, and error messages. Do **not** assume raw machine translation is trustworthy for high-stakes agricultural advice. Support relevant Twi dialect/terminology preferences through testing rather than silently assuming one standard.
- Design the translation system around message IDs, placeholders, numbers/units and pluralization; never mix untranslated English fragments into spoken guidance without review. Display temperature, amounts, crop names, market currency (GHS), and calendar references understandably.
- Make translation completeness visible to the team. If an important sentence is unreviewed or missing, use a clearly identified reviewed fallback rather than silently presenting questionable advice.

### 9.2 Audio and low-literacy accessibility
- Provide a visible **🔊 Listen** button for every key screen, weather alert, farm question, rotation option, risk explanation and next-step instruction. Playback must be pausable/repeatable and respect the language selected.
- Evaluate browser/device text-to-speech support for Twi, Ga and Ewe before committing: usable voices may be unavailable on many phones. Plan for **reviewed, recorded local-language audio clips** or appropriate voice service as fallback, with low-bandwidth caching and accurate text/audio alignment. Do not claim reliable local-language TTS until tested on target devices.
- Use very short sentences, recognizable pictograms **plus words** (never icons alone), simple yes/no choices, optional voice prompts, and an unmistakable audio-replay control. Avoid relying on long forms, dense tables, charts or reading ability to understand an action.
- For blind/low-vision users: meaningful accessible labels, semantic headings, screen-reader compatibility, focus visibility/order, keyboard access and descriptive alt text where appropriate. Field boundary drawing needs an accessible alternative such as GPS plus manual area entry or assisted boundary setup.

### 9.3 Bright-sun contrast and physical accessibility
- High-contrast, daylight-readable design that works in **direct sun**: darker text on light solid surfaces, strong button borders, large bold labels, minimal translucency, no tiny muted-grey captions for essential information.
- Aim for **WCAG 2.2 AA**: approximately **4.5:1** contrast for ordinary text and **3:1** for large text; provide adequate component/focus visibility. Use a comfortable minimum touch target of **44×44 CSS pixels** where feasible, generous spacing, scalable type and no horizontal scrolling on small phones.
- Never convey severity or selected state using red/green color alone; pair color with symbols, words and speech. Do not use emoji as the sole accessibility label. Make offline, loading and uncertain-data states clearly perceivable.
- Test with Ghanaian users, older adults, low-vision users, real mobile phones in sunlight, patchy connectivity, and local-language speakers. Test task completion by voice/visual routes, not just that screenshots look good.

### 9.4 Safe, understandable actionable guidance
- Main dashboard uses **My Farms**, **Today**, **Next 7 Days**, **Farm Alerts**, **My Planting Plan**, **Market Prices**.
- Advice should be **one short actionable sentence + Listen + Why?** button. The Why? panel names data source, observation/forecast time, uncertainty and optional technical detail.
- Distinguish **historical**, **recent satellite observation**, **weather forecast**, **regional estimate**, **farmer report**, and **assumption**. Regional NASA SMAP moisture does **not** prove the soil inside one small field is dry; plant stress cannot be conclusively diagnosed from rainfall/NDVI alone.
- Example: **“Your maize may need water soon. Check the soil before watering.”** Only show it where a documented decision rule uses recent rainfall, a short-term forecast, crop type/growth stage, and relevant moisture or water-balance evidence. A stronger instruction **“Water now”** requires appropriate field-level confirmation and known access to irrigation. Rain-fed farmers without irrigation should instead receive attainable advice (monitor soil, prioritize soil cover, adjust sowing, contact extension officer).
- Avoid giving irrigation advice if the farmer cannot irrigate, the weather or moisture data are missing/stale, or the crop stage is unknown. In those cases show **“Not enough information to advise watering”** plus next best action. Never fabricate real-time stress status, accurate field-moisture percentages or guaranteed crop outcomes.
- The tool supports—not replaces—local agricultural experts and farmer judgement. No guaranteed yields, prices, crop safety or pathogen diagnoses.

### 9.5 Farmer-selected growth/harvest timing (careful interpretation)
- Let the farmer optionally choose **when to plant**, **which coming season to plan for**, **desired harvest month/market deadline**, or **short-cycle vs longer-cycle preferences**. Offer data-guided default periods to reduce typing.
- **Do not let the farmer arbitrarily change a crop's biological growth period**. Validate choices against sourced crop-cycle durations, rainfall/temperature windows and existing crop obligations. If a chosen target cannot fit, clearly explain why and offer alternatives.
- Keep perennial crops (e.g., cocoa) in a separate long-term/intercropping planning path, not ordinary short seasonal rotation slots.

## 9A. Non-negotiable rotation decision experience

1. Always aim to compare **at least three meaningfully distinct strategies**, including a documented **existing-practice baseline** when that information is available. If no baseline is reported, ask one very simple question or say **“Existing practice not known”**; do not invent it.
2. Suggested comparison tabs/cards: **My current way**, **Better income**, **Healthier soil + income**, optionally **More reliable in dry weather**. Each must include: crops in order, realistic time windows, simple soil implications, weather/water risk, market assumptions, estimated returns/range if supported, and evidence gaps.
3. Explain trade-offs as **“Good for / Watch out for / Needs checking”** with short text and audio in the selected language. A high-income rotation may require more water or inputs; a soil-protective one may reduce short-term cash returns. Do not claim any strategy is risk-free.
4. Farmers can compare options, inspect uncertain data, choose their own plan, change crops and see transparent revalidation. Provide warnings instead of covertly replacing their decisions. Document unavoidable agronomic constraints separately from adjustable farmer preferences.
5. If fewer than three safe alternatives can be constructed, show the true result count and explain which crop/season/resource constraints prevented more. **Never fabricate alternative plans** to fill the interface.

## 10. Priority order for the next development iteration

**P0 — Scientific correctness and accessibility foundations:** Verify React builds and runs on the developer's Windows PC while preserving the legacy release; fix/validate crop data and perennial-crop scoring. In parallel, implement a **language-first selector**, an internationalization framework, accessible/bright-sun design, and an audio feasibility test on local devices. **Do not postpone accessibility until after adding satellite features.**

**P1 — Farmer control and simpler setup:** Reduce initial intake to essential questions, add optional planting/harvest horizon, introduce farm polygon drawing with an accessible alternative, support named farms and saved state. Keep the existing `farmProfile` schema or migrate it safely.

**P2 — Useful, defensible daily guidance:** Add current/7-day forecasts and appropriately timestamped recent GPM rainfall. Design a simple **water-status / possible-water-stress advisory** that respects crop stage, irrigation availability and uncertainty; avoid ungrounded “water now” instructions.

**P3 — Meaningful rotation trade-offs:** Compare existing practice, income-oriented, balanced and climate-resilient options with clear side-by-side differences, user choice and warnings. Integrate **dated, sourced Ghana market prices, historical yields, costs and uncertainty** where available; do not invent missing profit inputs.

**P4 — Extend environmental evidence:** Consider SMAP regional soil moisture, SoilGrids/SRTM estimates and cloud-dependent NDVI imagery only when they improve an actual user decision. Add strong explanation of resolution and confidence.

**P5 — Field testing and refinement (cross-cutting, starts at P0):** Validate reviewed translations, local-language voice playback/recorded audio, screen-reader access, 44-pixel tap targets, contrast outdoors, low data usage, offline-friendly saved information, older farmers' comprehension and farmers' ability to make their **own** informed rotation choice. Gather feedback from Ghanaian extension officers.

**Small-demo scope:** For the hackathon, it is better to have a complete, scientifically honest demonstration of three understandable rotation options, in at least one **fully reviewed local language plus English** with tested audio where possible, than to promise three flawless local-language voice experiences or farm-level stress detection that cannot be validated. Still architect first-class support for Twi, Ga and Ewe from the start; explicitly mark which translations/audio are verified versus still planned.

Keep a clear, testable boundary between existing working features, React migration tasks, and proposed data integrations. Never invent API responses, hardcode synthetic live values, or claim SMS/real-time/watering functionality that is not implemented. Save real source metadata and expose it in a “Why this recommendation?” panel.

## 11. Files and commands

Ask the developer to upload **`CropWise_React_Tailwind_Mobile.zip`**, which contains current code, tests and documentation. The relevant project structure is:

```text
backend/  main.py, services.py, climate.py, crops.py, farm_profile.py, rotation.py
data/     crops.json, scoring.json, rotation_rules.json
frontend/ legacy working interface
web/      React + TypeScript + Tailwind + Vite frontend
           src/App.tsx; src/pages/{Location,Climate,Crops,Farm,Rotation}Page.tsx
           src/api.ts; src/types.ts; src/components/UI.tsx
           package.json; public/manifest.webmanifest; public/service-worker.js
tests/    existing Python regression and integration tests
```

Run backend regression tests from the root with `python -m pytest -q`. To verify React, enter `web` and run `npm install`, `npm run typecheck`, and `npm run build`. Start FastAPI with `python -m uvicorn backend.main:app --reload`; if React has built successfully, its compiled output is served at `http://127.0.0.1:8000`. The fallback original interface may appear if `web/dist` does not exist. React PWA does not cache API data as if it were current.

## 12. How Claude should respond to this brief

First, critique feasibility for a small NASA Space Apps hackathon demo, suggest a minimal scientifically defensible demo that shows the climate-to-rotation-to-income story with **multiple farmer-chosen strategies and transparent trade-offs**, and identify precise source, language, voice, accessibility and outdoor-visibility requirements. Do not immediately rewrite the whole app. When code changes are later requested, inspect the supplied ZIP, maintain tests and existing functional behavior, make incremental commits/patches, and distinguish implemented features from planned features. Prioritize farmers' clarity and reliable Ghana-relevant data over decorative features or unsupported AI predictions.


---

# APPENDIX A — MOBILE-FIRST SCREEN BLUEPRINT (FOR VISUAL IMPLEMENTATION)

These screens are **design proposals**, not a claim that the React prototype already implements them. Follow these layouts, but connect all dynamic numbers/decisions to verified backend data. **Primary design target:** an entry-level Android smartphone used outdoors, often with limited connectivity, by an older or low-literacy user.

## A1. Language-first welcome (required first screen)

- A simple CropWise symbol and one 5–8-word welcome line.
- Four large independent language buttons: **Twi (Akan), Ga, Ewe, English**. The actual translated labels should be reviewed by local speakers. Avoid representing different Ghanaian languages with incorrect national flags; use text labels and optional approved icons.
- A visible **Listen / Hear this** speaker button for the heading and each choice, using a tested speech or recorded-audio provider. Offer a clearly labelled English fallback when local-language audio is unavailable.
- **Continue**, clear privacy/location explanation, and language switcher always visible later.
- Do not block access simply because audio is not supported.

## A2. My Farms + simple onboarding (one-time)

- Show **Find my farm** primary action, plus **Search town** and **Enter coordinates** accessible fallbacks.
- On a satellite basemap, tap corners to draw a field; editable connected polygon and **Save farm boundary**. Calculate area from geometry in local units; **do not invent area**. Add a separate manually entered area option for users who cannot draw accurately.
- Ask only crop history, current crop, rainfall/irrigation dependence and a top priority; all else optional or deferred.
- After registering, show named farm cards. Multiple farms are a **future feature** until built.
- Indicate satellite-image capture date when available; a map background is *not* a same-day satellite measurement.

## A3. Farm Home dashboard — first thing farmer sees on return

**Priority layout (top to bottom):**

1. Name of active farm + **Change farm**, always-visible **🔊 Listen** and language switcher.
2. One large **Today's weather** card, with real observation/forecast timestamp and source. No current weather shown if no current service is configured.
3. One clearly prioritised **Farm advice / Warning** card: severity icon + short sentence + **Listen** + **Why?**. No authoritative “water now” warning based solely on coarse NASA SMAP values.
4. A compact **7-day weather strip** (daily rain likelihood and temperature) from a genuine forecast provider; include last refresh.
5. **My next crop / Rotation** card, with farmer-selected plan, stage, upcoming window and simple **See options** CTA.
6. **Farm moisture / recent rain** card where available: label each data item as an estimate, point observation, forecast or farmer report.
7. **Market prices** card: market, crop, date, unit, price and source; if unavailable, say **No verified price available**.
8. Bottom navigation with 4 large tabs: **Home, My Farms, Compare Plans, Alerts**; more settings in a clear menu.

Avoid more than one urgent call-to-action visible at once. Resist displaying all technical graphs on Home.

## A4. Water and climate alerts — careful recommendations

- Inputs may include short-term weather forecast, GPM recent precipitation, historical NASA POWER, regional SMAP moisture, crop type and *farmer-provided crop growth stage*.
- Output levels: **No current warning**, **Check soil / possible water stress**, **High concern / contact local agricultural extension officer**, or **Not enough data**.
- If rain-fed and no irrigation, do **not** recommend an impossible action (“irrigate now”). Prefer feasible responses such as checking root-zone soil, retaining mulch/cover, adjusting planned sowing, seeking local advice.
- Display: **Reason**; **What to do next**; **What we know / what we don't know**; last data time; Listen.
- Clearly separate *risk forecasts* from direct measured crop stress; do not claim pathogen identification from weather or NDVI.

## A5. Compare rotations — the heart of CropWise

Provide **three or four visibly distinct strategy cards**, with existing practice as an honest baseline if known:

1. **My current practice** (baseline; may break desired rotation constraints, show this fact without hiding it).
2. **Higher possible income**.
3. **Healthier soil + income** (legumes, varied families, soil cover).
4. **Less water / climate-resilient** (only if evidence allows).

Each card should show the crop order visually, season timing, **Good for**, **Trade-offs**, and **Needs checking**, with a **Listen** control. Include user-selected priorities and ability to compare **income assumptions, relative water risk, legume use, crop-family break, labor/seed costs, and disease-history conflicts**.

- Never use invented ghana cedi amounts, sample prices or estimated yields as real outputs. Any missing price/yield/cost should be marked **unknown** with the date of last available data.
- A farmer can choose a non-top-rated plan after seeing risks. Revalidate manual swaps, but do not quietly override the farmer's preferences.
- If fewer than three valid options exist, show fewer and explain constraints, not fictitious “Plan C.”

## A6. Plan detail and choice confirmation

- Simple vertical timeline: **Season → Crop → Why it is there → Planting/harvest window → Watch out for**.
- Single CTA **Choose this plan** and secondary **Compare again**.
- **Optional details** hold technical metrics and source citations, not the primary decision.
- Separate perennial plans such as cocoa from annual-crop rotations.
- Download/share a print-friendly summary with dates, crop order, benefits, concerns, evidence and *advice-not-guarantee* disclaimer.

## A7. Audio and high-contrast accessibility screens

- Language selection accessible from every screen, not buried in Settings.
- Big speaker icon with **Listen / Pause / Play again**. Test actual Twi/Ga/Ewe voices; consider native-speaker-recorded audio, offline-cacheable where permitted. No synthetic language output silently presented as reviewed advice.
- **Large text** mode and **High contrast / Sunlight** mode, persistent across visits.
- Use clear labels alongside icons, strong focus rings, semantic button labels, alt text, visible error messages and simple opt-in consent.
- Do not rely on color alone: **⚠ Warning** + text, not an orange dot by itself.

## A8. Low-data and offline behavior

- Cache previously obtained static crop knowledge and saved user plan with timestamps.
- Show **Offline — saved plan only** when disconnected; never pretend old forecast or NASA readings are fresh.
- When updated data is needed, offer a clear retry and explain delay or missing permissions.
- Progressive enhancement: the core rotation summary and buttons should remain usable without heavy imagery.

# APPENDIX B — DESIGN SYSTEM AND COMPONENT GUIDE

- **Style:** premium but very legible green/white AgriTech; off-white background `#F8FAF7`, forest green `#176B45`, primary green `#238B57`, sage `#EAF4EC`, dark text `#20352B`. Validate actual contrast, especially small secondary text; adjust accent colors if needed.
- **Type:** default at least 18px for critical text on mobile; bold headings approximately 24–30px; clear numbers, plain Ghanaian terminology. Allow OS zoom/text scaling without clipping.
- **Touch:** aim for approximately 48–56px minimum tap height and good spacing, with at least 44×44 CSS px targets.
- **Cards:** solid light surfaces; clear separators; minimal translucent overlays over photographs. Avoid info-dense microtext and small charts on mobile.
- **Bottom nav:** Home, Farms, Plans, Alerts, each icon **and text**. Active state label + shape + color.
- **Controls:** persistent **Listen**, language switch, high-contrast mode; show loading and uncertainty consistently.
- **Responsive:** design the smallest mobile viewport first (320–390 px) before tablet/desktop. No horizontal overflow.
- **Data badges:** `Forecast`, `Satellite estimate`, `Historical average`, `Farmer-reported`, `Source missing`, `Updated [time]`.
- **Trust:** every numeric insight can open `Why this?` to see data source and uncertainty.

# APPENDIX C — VISUAL REFERENCE PACKAGE AND HOW TO USE IT

**Original generated concept mockups included alongside this document in the downloadable design bundle:**

1. `01_cropwise_home_dashboard.png` — sunlight-friendly farmer Home dashboard with Today, 7-day forecast, warning/advice, crop plan, market-state card, audio and language controls.
2. `02_cropwise_six_screen_storyboard.png` — general design/storyboard with language onboarding, home, farm polygon map, rotation choice and trade-offs, weather/alerts.
3. `03_cropwise_nine_screen_reference.png` — a broad design storyboard including farm boundary, multiple plan cards, market/income, risk alert and speech playback.
4. `04_cropwise_six_screen_comparison.png` — a more focused six-screen reference with clear rotation option cards, comparison trade-offs, accessibility choices, and farm dashboard.

**These are visual mockups, not measurements, working screens, validated translations or verified advice.** Some mockup text displays imaginary numerical values, prices or simplistic “water now” warnings: **replace these with safe empty states and true data wired to backend before any deployment**. Some concept images use country flags to represent local languages: **do not implement that; use reviewed language names**. Do not treat an image's tick icons as proof a proposed feature is implemented.

**External design inspiration (view at source; creators retain rights):**
- https://dribbble.com/shots/26396256-Agriculture-App — approachable weather + crop cards.
- https://dribbble.com/shots/26228784-Farmland-Farm-Management — farm maps and action-focused mobile dashboard (its dark style is not ideal in bright sun; use as layout inspiration only).
- https://dribbble.com/shots/25533047-Agriculture-Assistant-Mobile — farm imaging / field analysis hierarchy.
- https://www.behance.net/gallery/141757903/DOMA-App-Design — audio/text/contrast settings ideas.

**Implementation requirement:** The source ZIP has actual data/business logic. Use images only to decide visual component structure; do not convert screenshots to static React image screens or recreate fabricated data seen in the mockups.

# APPENDIX D — SUGGESTED SHORT DEMO STORY FOR JUDGES

1. Choose a reviewed language and hear the welcome instruction.
2. Find a Ghanaian farm location and draw its approximate boundary.
3. See recent rainfall or *clearly identified* historical climate evidence, and a real weather forecast if connected.
4. Enter “maize grown last season” and a quick income-vs-soil priority.
5. See **existing practice vs income vs healthier-soil options** with clearly named risks.
6. Hear an option's short explanation, then choose a plan.
7. Show source timestamps and uncertainty. Demonstrate accessibility and responsibility, not just a polished dashboard.

**Success criteria:** A first-time Ghanaian farmer who is uncomfortable reading English can identify their land, understand at least two realistic alternatives and their trade-offs through visual/spoken routes, and make their own informed choice without being misled by made-up numbers.


---

## APPENDIX E — Quick integration checklist for Claude

- [ ] Read `README.md`, `README_REACT.md`, `MIGRATION_TEST_REPORT.md` and endpoint code inside the supplied project ZIP before changing anything.
- [ ] Verify TypeScript/Vite build and all Python tests on the actual machine.
- [ ] Keep a copy of the working legacy version for regression comparisons.
- [ ] Prioritize first-launch language selector **before** other onboarding; validate Twi/Ga/Ewe translations and audio with real local speakers.
- [ ] Provide clear **visual + audio** paths and support bright-sun/high-contrast use, screen readers, bigger text, and older users.
- [ ] Add farm polygon selection only with a usable GPS/location and manual-location fallback.
- [ ] Implement a **dashboard for returning farmers**, not a compulsory repeat of all five setup stages.
- [ ] Distinguish weather *forecast* from NASA POWER *historical climate*; identify the timestamp for each source.
- [ ] Compare **multiple feasible** crop rotation strategies, including the farmer's own existing practice when known; explain income, water, soil, risk, disease, assumptions, and gaps. Final decision belongs to farmer.
- [ ] Use sourced Ghanaian crop prices/harvest-yield ranges or show unavailable; never invent monetary yields or promise profit.
- [ ] Ask farmer when they hope to plant/harvest, not to change a crop's biological maturity.
- [ ] Present water-stress advice as cautious guidance, not an unverified field-specific “water now” order.
- [ ] Document which NASA datasets are actually integrated at demo time versus available for future research.

**Challenge resource list:** see the accompanying regenerated resources Markdown.
