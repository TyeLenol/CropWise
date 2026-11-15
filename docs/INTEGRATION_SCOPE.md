# CropWise integrated farmer-first demo — status and provenance

## Implemented, with code and tests

- React language preference gate: English, Twi/Akan, Ga, Ewe; language stored locally.
- Honest local-language status: verified translations and local-language TTS **are NOT integrated**. If Twi/Ga/Ewe is selected, English guidance is displayed with a conspicuous notice. English speech uses browser-native speech synthesis when supported; a voice is not guaranteed.
- Large-text and higher-contrast toggles; large touch targets; responsive dashboard and navigation.
- Farm dashboard with **real** Open-Meteo current and 7-day forecast data via FastAPI `/api/weather`. Provider identified in UI; retries and cache; errors visible; no invented readings.
- Conservative, forecast-only rainfall advisory. No automatic "water now" instruction. NASA SMAP-derived soil moisture, crop-specific water-stress detection, and verified Ghana market prices **not yet integrated**; clearly labelled unavailable.
- Draw farm boundary on Leaflet map by placing pins; drag to correct vertices, undo, clear; save multiple named farms to SQLite under an anonymous per-browser UUID token. Approximate area calculated from geometry. Map tiles and imagery require network. Satellite basemap is **not** up-to-date daily and **not** a live crop measurement.
- Stage 5 alternative strategies shown prominently with their backend-derived soil-health indicators, warnings and transparent limitations. The farmer selects one; choice stored in browser, without changing any backend recommendations or adding artificial comparison options.
- Optional target harvest month recorded in browser as a **preference note only**; it does not change the rotation solver.
- NASA resource discovery links included under `docs/NASA_Resource_Links.md` and handoff under `docs/CropWise_Project_Specification.md`.
- Explicit browser location consent: auto GPS request removed, user must tap the button.
- Working legacy frontend preserved in `/frontend` for fallback if React build is absent.

## Existing code deliberately preserved

- NASA POWER `/api/climate` source and season detection (`backend/climate.py`)
- 60-crop catalog and preliminary suitability scoring (`backend/crops.py`, `data/crops.json`)
- Farm Profile schema, server validation, SQLite persistence (`backend/farm_profile.py`)
- Rotation constraint solver, swap validation, PDF (`backend/rotation.py`)

## Not represented as working

- Real-time SMAP/GPM integration; field-level soil moisture; vegetation stress diagnosis; accurate pest/pathogen identification.
- Ghana commodity-price or yield feeds and financial margin comparison.
- Native-speaker approved Twi/Ga/Ewe translation or audio.
- Scientifically validated crop suitability thresholds (the cocoa error remains).
- Genuine comparison with the farmer's historical rotation unless sufficient farmer history has been collected and explicitly modelled.
- Secure multi-user accounts or permanent hosted data backups.

## Data sources & usage

- Historical climate / season calculations: existing NASA POWER endpoints (unchanged).
- Today's conditions / 7-day model forecast: Open-Meteo Forecast API (not NASA).
- Town search: existing Open-Meteo geocoding; reverse geocoding uses Nominatim.
- Farm map: OpenStreetMap tiles and optional ArcGIS World Imagery (Esri attribution). Map imagery dates vary; verify provider usage terms before deployment.
- Crop agronomic thresholds: original prototype values, **not validated**.
- Soil-health index: heuristic proxy, **not measured soil quality**.
- Crop prices: **unavailable** until verified Ghana sources are connected.

## Build status

The container cannot resolve npmjs.org, so a full npm/Vite build and interactive React browser tests must be run on the developer's computer. Python unit tests and TypeScript syntax parsing were performed here; see root `INTEGRATION_TEST_REPORT.md`. The compiled React `web/dist/` is not included. `START_CROPWISE.bat` opens the legacy fallback until `BUILD_REACT.bat` succeeds.
