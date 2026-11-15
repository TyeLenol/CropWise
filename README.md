# 🌱 CropWise — Ghana Farmer-First Evidence Integration (15 November 2026)

**Mobile-first, language-first NASA Space Apps student demo.** Keep farmer judgment in charge. This is a decision-support prototype, not a guarantee of yield, market returns, irrigation need, or pathogen diagnosis.

This ZIP is a **complete continuation of the previous CropWise React + FastAPI demo**. Stages 1–5 and their existing Python algorithms remain available. The original HTML frontend remains as a fallback; the production React build takes over `/` when `web/dist/index.html` exists.

## What is implemented in this ZIP

| Feature | Actual status | Source / limitations |
|---|---|---|
| Five-stage workflow: location, climate, crops, profile, rotation | Kept; automated tests pass | NASA POWER + existing algorithms; crop thresholds still preliminary |
| Daily-use dashboard, 7-day weather | Implemented; live service test remains | Open-Meteo model forecast (not NASA observations) |
| Farm boundaries from draggable pins | Implemented | Leaflet + satellite basemap; area approximate; no legal survey |
| Language-first selection, large text, high contrast, English speech | Implemented | English, Asante Twi and Ewe are offered; untranslated critical advice remains in English |
| NASA SMAP regional topsoil moisture | **Code connected; requires Earth Engine authentication** | Real 9-km SMAP observations, quality flag checked, no fake fallback |
| NASA GPM previous-day regional rainfall | **Code connected; requires same Earth Engine access** | IMERG V07; checks sample coverage and observation date |
| Modelled regional surface soil moisture | Implemented; live service test remains | Open-Meteo top 0–1 cm model **not SMAP and not a field sensor** |
| Ghana MoFA market-price CSV | **Backend importer, source refresh and UI connected** | Official downloadable 2025 CSV; network + actual schema validation still required |
| Optional income scenario | Implemented | ONLY stored genuine GHS/kg price + farmer-entered yield, cost, area |
| Per-rotation income scenario comparison | Implemented | Shows **incomplete** when a crop or rest period has missing evidence |
| Past crop history alongside multiple rotation options | Implemented | Baseline is farmer-entered history, not invented historical yield |
| Cocoa / long-cycle caveat | UI safeguard added | Raw Stage 3 scores remain experimental; long-cycle crops explicitly **not comparable** to single rainy-season crops |

**Not yet claimable as fully working end to end:** native-validated Twi/Ewe translations and audio, automatic push notifications, real pathogen detection, verified Ghana crop yield ranges, trustworthy predicted future crop prices, crop-specific water-stress diagnosis, full perennial modelling, a cloud-hosted multi-account service, and a genuine live NASA/MoFA test in this development environment.

## Run on Windows (simplest)

1. Extract the ZIP. In VS Code, **open the folder containing `requirements.txt`**.
2. Create your virtual environment only **once** (skip if it already exists):

   ```powershell
   python -m venv .venv
   ```

3. Install backend packages once:

   ```powershell
   .\.venv\Scripts\python.exe -m pip install -r requirements.txt
   ```

4. Double-click **`BUILD_REACT.bat`** to install the frontend packages and build React (requires Node.js and internet for npm). Or from PowerShell:

   ```powershell
   cd web
   npm install
   npm run build
   cd ..
   ```

5. Double-click **`START_CROPWISE.bat`** to start the server and open `http://127.0.0.1:8000`.

   Equivalent PowerShell command:

   ```powershell
   .\.venv\Scripts\python.exe -m uvicorn backend.main:app --reload
   ```

No new `.venv` is needed on subsequent launches. Simply start the server. If no React build exists, `/` serves the included previous HTML interface, and React-specific features require the build.

### Tests

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m pytest -q
```

The package was verified with **104 Python tests** in this execution environment. React TSX source syntax checks passed. **A complete npm production build could not be run here because the npm registry is unreachable from this environment.** The actual build must be tested on your computer.

### Enable real NASA SMAP and GPM

See **[`docs/EARTH_ENGINE_SETUP.md`](docs/EARTH_ENGINE_SETUP.md)**. This step needs you to authorize a Google Earth Engine project and set `CROPWISE_EE_PROJECT` in your PowerShell terminal. SMAP and GPM are honest about missing credentials, observations, quality flags and dates. **Do not upload your secrets to ChatGPT, Claude, or GitHub.**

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

The `.gitignore` excludes virtual environments, databases, downloaded private datasets, and Earth Engine credential files.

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

**Priority before presenting to farmers:** Run `npm run build` on Windows, test NASA/market providers with your network/credentials, review the cocoa and other long-cycle crop requirements with agronomists, and validate local-language translations and spoken guidance with native speakers.


## Offline-first Twi and Ewe interface translations (demo)

The farmer-facing React screens use **bundled local JSON messages** and a lightweight React context in `web/src/i18n.tsx`. This change makes navigation/buttons, the quick farm form, crop and planting-plan headings, and data labels update instantly after language selection. The `rainAmount`, `matchingCrops`, `selectedCrops`, and other templates insert *actual numeric values* without any translation API or paid billing. **No climate/rainfall/crop values change when language changes.**

The English catalogue has 184 reusable message keys. Asante Twi and Ewe have extensive **draft** candidates (not reviewed). Ga has a small set of lexical/bilingual drafts from community-dictionary research; the other keys automatically fall back to English. The app does **not** claim 80% linguistic accuracy, complete translation, or native-speaker verification. Important agricultural advice, rotation cautions and provider error messages remain in their original English until reviewed. Khaya TTS works separately and requires its own key/connectivity.

To review the phrases, open `web/src/locales/*.json`; keep placeholders (`{{amount}}`, `{{count}}`) unchanged. See `web/src/locales/README.md` and run `python tools/translation_audit.py`. Ga is intentionally hidden from the language picker. Sources for initial glossary research include [Twi agricultural words](https://www.learnentry.com/english-twi/vocabulary/agriculture-in-twi/), [SpeakGa community dictionary](https://speakga.org/ga-words), and [Ewe phrases](https://www.omniglot.com/language/phrases/ewe.php). These support only some terms, not every drafted sentence.

```bash
git pull origin main
python tools/translation_audit.py
./cropwise.sh test
./cropwise.sh build
./cropwise.sh backend
```

Open `http://127.0.0.1:8000`, switch between English / Asante Twi / Ewe and inspect Home, My Farms, Location, Crop selection, five-question Farm Profile, and Rotation Plan. The local phrase packs work without network connectivity after the app has loaded, but NASA/weather requests and Khaya speech still need internet; the complete npm build must be verified on your machine.

**Language availability:** Only English, Asante Twi and Ewe appear in the app. Ga was removed from the interface because its phrase pack was too incomplete for the demonstration. Earlier saved `ga` preferences are reset to the language-selection screen.

## Farmer-friendly UI language and design

The farmer-facing English copy uses plain, friendly questions and short instructions. No em dashes, inflated product claims or developer setup commentary are intended on farmer screens. Scientific limitations remain available next to the relevant result or under its details.

Design conventions are recorded in [the CropWise design guide](docs/CROPWISE_DESIGN_GUIDE.md). It draws on the open-source [Taste Skill](https://github.com/Leonxlnx/taste-skill), but the updated wording and touch-target styling have already been applied directly to CropWise.

The official third-party skill is optional for your **local coding agent**, not required to run this application. To install it after reviewing the project, use `bash tools/install_taste_skill.sh` with Node.js 22+. This executes the upstream `npx skills add` installer only after you confirm. It does not modify or improve the deployed app by itself.

To verify after pulling:
```bash
./cropwise.sh test
./cropwise.sh build
```
