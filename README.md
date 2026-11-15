# 🌱 CropWise — Ghana Farmer-First Evidence Integration (15 November 2026)

**Mobile-first, language-first NASA Space Apps student demo.** Keep farmer judgment in charge. This is a decision-support prototype, not a guarantee of yield, market returns, irrigation need, or pathogen diagnosis.

This repository is the **source of truth** for the CropWise React + FastAPI demo. Stages 1–5 and their existing Python algorithms remain available. The original HTML frontend remains as a fallback; the production React build takes over `/` when `web/dist/index.html` exists.

## What is implemented in this ZIP

| Feature | Actual status | Source / limitations |
|---|---|---|
| Five-stage workflow: location, climate, crops, profile, rotation | Kept; automated tests pass | NASA POWER + existing algorithms; crop thresholds still preliminary |
| Daily-use dashboard, 7-day weather | Implemented; live service test remains | Open-Meteo model forecast (not NASA observations) |
| Farm boundaries from draggable pins | Implemented | Leaflet + satellite basemap; area approximate; no legal survey |
| Language-first selection, Khaya translation + text-to-speech | Backend and React wiring implemented; live key and native-language verification required | Asante Twi, Ga, Ewe and English; provider quality and full coverage still need evaluation |
| NASA SMAP regional topsoil moisture | **Code connected; requires Earth Engine authentication** | Real 9-km SMAP observations, quality flag checked, no fake fallback |
| NASA GPM previous-day regional rainfall | **Code connected; requires same Earth Engine access** | IMERG V07; checks sample coverage and observation date |
| Modelled regional surface soil moisture | Implemented; live service test remains | Open-Meteo top 0–1 cm model **not SMAP and not a field sensor** |
| Ghana MoFA market-price CSV | **Backend importer, source refresh and UI connected** | Official downloadable 2025 CSV; network + actual schema validation still required |
| Optional income scenario | Implemented | ONLY stored genuine GHS/kg price + farmer-entered yield, cost, area |
| Per-rotation income scenario comparison | Implemented | Shows **incomplete** when a crop or rest period has missing evidence |
| Past crop history alongside multiple rotation options | Implemented | Baseline is farmer-entered history, not invented historical yield |
| Cocoa / long-cycle caveat | UI safeguard added | Raw Stage 3 scores remain experimental; long-cycle crops explicitly **not comparable** to single rainy-season crops |

**Not yet claimable as fully working end to end:** native-validated Twi/Ga/Ewe translations and audio, automatic push notifications, real pathogen detection, verified Ghana crop yield ranges, trustworthy predicted future crop prices, crop-specific water-stress diagnosis, full perennial modelling, a cloud-hosted multi-account service, and a genuine live NASA/MoFA test in this development environment.

## Run on Linux (recommended)

Clone once; from the root of the project run:

```bash
git clone https://github.com/TyeLenol/CropWise.git
cd CropWise
./cropwise.sh setup
```

For **development**, start two terminals, each in the `CropWise` root:

```bash
# Terminal 1: FastAPI API on port 8000
./cropwise.sh backend

# Terminal 2: React/Vite on port 5173
./cropwise.sh frontend
```

Then open **http://localhost:5173**. Manually, the frontend command is exactly `cd web && npm run dev`. Vite proxies `/api` to FastAPI.

To build for FastAPI to serve the React frontend on **http://127.0.0.1:8000**, use `./cropwise.sh build` followed by `./cropwise.sh backend`. Keys can be entered in private `.env` later.

Read **[Linux Setup](docs/LINUX_SETUP.md)** for troubleshooting, keys, phone testing and next steps. The old `.bat` launchers are Windows-only.

### Tests

```bash
./cropwise.sh test
cd web && npm run typecheck && npm run build
```

The package was verified with **121 Python tests** in this execution environment. React TSX source syntax checks passed. **A complete npm production build could not be run here because the npm registry is unreachable from this environment.** The actual build must be tested on your computer.

### Enable real NASA SMAP and GPM

See **[`docs/EARTH_ENGINE_SETUP.md`](docs/EARTH_ENGINE_SETUP.md)**. This step needs you to authorize a Google Earth Engine project and set `CROPWISE_EE_PROJECT` in your backend environment or private `.env` file. SMAP and GPM are honest about missing credentials, observations, quality flags and dates. **Do not upload your secrets to ChatGPT, Claude, or GitHub.**

### Enable Ghana market data

See **[`docs/GHANA_MARKETS_SETUP.md`](docs/GHANA_MARKETS_SETUP.md)**. The Home dashboard can attempt the official MoFA CSV refresh, limited to once per week. If MoFA blocks automated retrieval, download the genuine CSV manually and run `tools/import_mofa_prices.py`. The importer will *reject* an unfamiliar source format rather than guess crop, market, units or prices.

### Check integration statuses

While the backend is running: `http://127.0.0.1:8000/api/integration-status`.

Relevant API endpoints:

- `GET /api/markets?crop=maize&market=Kumasi`
- `POST /api/markets/refresh`
- `GET /api/satellite?lat=6.6885&lon=-1.6244` (requires Earth Engine)
- `GET /api/model-soil?lat=6.6885&lon=-1.6244` (Open-Meteo; regional model)
- `POST /api/markets/gross-margin` (verified price + farmer assumptions)
- `POST /api/rotation/finance` (saved plan + farmer assumptions)
- All existing `/api/climate`, `/api/suitability`, `/api/farm-profile`, `/api/rotation` endpoints remain available.

### Saved data & privacy

SQLite `.sqlite3` files are created in `data/` when first used; the ZIP contains **no users' stored farms or profiles**. Copy your old `data/farm_profiles.sqlite3` and `data/mapped_farms.sqlite3` into the corresponding new `data/` directory **while both servers are stopped**, after backing them up. This is a demo with anonymous browser sessions, not accounts or secure long-term user storage.

The `.gitignore` excludes `.env` secrets, virtual environments, databases, downloaded private datasets, and Earth Engine credential files. Copy `.env.example` to `.env` locally and add your own keys there. See [`docs/KHAYA_LANGUAGE_SETUP.md`](docs/KHAYA_LANGUAGE_SETUP.md).

## Evidence and scientific integrity

- NASA POWER: historical regional climate patterns, not current weather or plot soil measurements.
- GPM IMERG: estimated regional rainfall, not a field rain gauge; daily coverage must be complete enough to show a total.
- SMAP: quality-filtered regional *surface* moisture, not root-zone field irrigation data.
- Open-Meteo: numerical weather forecast/model products, separate from NASA satellites.
- MoFA: dated retail/wholesale market records; may be old and need local verification.
- Income calculations: user-entered yield and costs, and dated verified market-price observation; not future profitability forecasts.
- Crop suitability scores: **unvalidated prototype thresholds**. Long-cycle crops are flagged as requiring a separate model, not ranked as Poor just because they exceed a rainy-season window.
- Farmer must choose between multiple constraint-checked rotations where available; the solver does not guarantee three distinct feasible options for every shortlist.

## Handoff and official sources

- [`docs/PROJECT_HANDOFF.md`](docs/PROJECT_HANDOFF.md): your full project design and priorities.
- [`docs/NASA_RESOURCES.md`](docs/NASA_RESOURCES.md): challenge data links.
- [`docs/DATA_CONNECTIONS.md`](docs/DATA_CONNECTIONS.md): previous integration research.
- [`docs/EARTH_ENGINE_SETUP.md`](docs/EARTH_ENGINE_SETUP.md): new NASA integration setup.
- [`docs/GHANA_MARKETS_SETUP.md`](docs/GHANA_MARKETS_SETUP.md): new Ghana market-price setup.

If Khaya tests work but the app reports not configured, compare the backend and Vite-proxied `/api/language/status` responses using the [Linux troubleshooting guide](docs/LINUX_SETUP.md#khaya-test-works-but-the-app-says-not-configured). The backend rereads the private Khaya key as needed.

**Priority before presenting to farmers:** Run `npm run build` on Linux, test NASA/market providers with your network/credentials, review the cocoa and other long-cycle crop requirements with agronomists, and validate local-language translations and spoken guidance with native speakers.

## 2 pm safe multilingual demo mode

**Reliability first:** the current demo does not call a translation service during page rendering. Selecting Asante Twi, Ga, or Ewe is stored on the device, but detailed agricultural recommendations remain explicitly in English until verified translated copy is available. This avoids a failed translation request preventing farmers from using the app. The welcome screen supports a short Khaya speech sample (network and a configured Khaya key still required). Do not describe the whole interface as translated.

Speech defaults to the `male_low` Khaya voice at 0.82× playback speed; users can change voice and speed. When agricultural text remains in English, the Listen button uses English speech rather than incorrectly reading English text as Twi/Ga/Ewe.

Before the presentation:

```bash
git pull origin main
./cropwise.sh test
./cropwise.sh build
./cropwise.sh backend
```

Open `http://127.0.0.1:8000` for the single-server production-style demo. **Test the React build and all needed screens on your actual Linux computer.** Khaya speech and online climate/weather still need internet; keep a screen recording of the tested walkthrough as backup.

## Farmer-first redesign (15 November 2026)

The primary demo now prioritizes a small-scale farmer's decisions, not a technical data dashboard:

- **Home:** weather advice, the next 3-day forecast, planting-plan actions, and a short explanation of where estimates come from. Detailed NASA/satellite/market diagnostics are optional.
- **Location:** town or device GPS; drawing a plot is optional.
- **Climate:** the estimated growing periods are prominent; raw metrics, charts, and scientific detail are collapsed.
- **Crops:** the first eight choices display as large visual crop tiles, while filters, climate scoring detail, and soil refinements are optional. Existing crop scoring and backend guardrails remain.
- **Farm profile:** one short page with five essential choices; soil type, precise season, and planning length are optional. This does *not* silently assume soil or water availability.
- **Map:** imagery toggle waits for Leaflet to initialize; satellite imagery loading/failed tiles show feedback. Satellite imagery is a basemap, not live crop diagnostics.
- **Planting plans:** compares options first and places technical checks and finance below the primary result.
- **Language:** local demo-only labels for English, Twi, Ga, Ewe; not all screens are translated and critical agricultural advice stays in English pending native-speaker review. Khaya speech greeting can use the slower male voice; speech requests require connectivity and a working key.
- **Visual hierarchy:** more deliberate Tailwind/CSS utility use, crop pictograms, large buttons, a farm-themed hero photo (online source), and more readable compact phone layouts.

**Known limits:** The React production build still needs to run on a machine with installed npm packages. Crop images are largely pictograms, not a complete local photo library. Real Khaya quality, Earth Engine access, map tile networking, and end-to-end farmer tests still require testing. Saved farm map polygons are not yet separate full farm profiles. No claims of plot-level NASA measurement or validated crop scores are made.

### Demo quick start on Linux

```bash
git pull origin main
./cropwise.sh test
./cropwise.sh build
./cropwise.sh backend
```

Open `http://127.0.0.1:8000`. Run `./cropwise.sh setup` once if npm or Python dependencies haven't been installed. To develop without a production build, run `./cropwise.sh frontend` in a second terminal and use `http://localhost:5173`.

**Before showing farmers:** test location -> crop choice -> five-question profile -> rotation plan, the satellite/street imagery switch, and a Khaya audio greeting from your actual device and network. Keep a recording for provider outages.

## Multi-farm records + scientific review (15 November 2026)

### Two independently saved farms
- Each **mapped farm boundary** has a stable `plannerSessionId`, introduced through an additive SQLite migration. Older boundaries and names remain intact. The API returns `profileStatus` (`not_started`, `draft`, `ready`) and the name of the last crop (when provided).
- The My Farms screen displays each farm's status and lets users **Open this farm**. The selected farm banner remains visible while planning.
- Switching farms saves an in-progress outgoing draft, clears that farm's old UI context, and restores the destination farm's own crop shortlist, profile, and latest saved rotation plan when available. Opening an unplanned farm starts fresh.
- Existing **unmapped** farm profiles can be attached to a newly drawn boundary when location matches. Replacing crop choices for a mapped farm creates a new planner session, linking it to the same boundary without overwriting a previous completed record. Existing mapped farms' SQLite schema is migrated in place.
- Re-saving an unchanged completed profile no longer invalidates its rotation plan. Different farm profiles/plans are tested for isolation; edits to Farm B no longer invalidate Farm A's plan.
- These records are **anonymous, browser-session-bound**, not authenticated cloud accounts. Back up the private SQLite files in `data/` before changing devices; **do not commit databases**.

### Scientific validation — correctly scoped
- A crop whose cycle extends beyond a detected rainy season (including cocoa, cassava, plantain) is **not given a misleading 0–100 seasonal score or labelled Poor**. It is returned as `screening_status=multi_season_not_ranked` and requires a longer assessment. This is not evidence of unsuitable land.
- Shorter crops still get **experimental screening values** derived from NASA POWER's regional historical monthly averages; the UI displays a qualitative climate signal and hides the numeric value under “Why this result?”. These are *not* probabilities, yield predictions, crop trials, or plot soil tests.
- Model outputs include explicit limitations and crop-specific supporting guidance where verified. Cocoa uses [International Cocoa Organization](https://www.icco.org/growing-cocoa/) climate guidance; cassava uses [FAO cassava production environments](https://www.fao.org/4/y2413e/y2413e07.htm). The raw catalogue's thresholds **have not been independently validated**.
- The rotation engine excludes long-cycle crops from its short-season solver, rejects unranked matches, and explicitly warns that planting legumes does not guarantee extra nitrogen or harvests.
- Farmer-specific soil, variety, drainage, disease risks, and actual timing still need local confirmation.

### Linux regression check
```bash
git pull origin main
./cropwise.sh test
./cropwise.sh build
./cropwise.sh backend
```

The updated Python suite passed **128 tests** in the development workspace; all 18 TypeScript/TSX sources passed transpilation/syntax checks. **A complete React build was not available here without npm dependencies**. Run `./cropwise.sh build` on Linux and test the Farm 1 → Farm 2 → Farm 1 flow, a saved plan, and the crop cards before presenting.
