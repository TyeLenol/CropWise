# CropWise 2.0 — React + Tailwind Mobile Edition 🌱

## What this ZIP contains

A full **React 19 + TypeScript + Tailwind CSS 4 + Vite** frontend for all five working CropWise stages, along with the previously working **FastAPI** backend, SQLite persistence, crop database and rotation engine.

**Important:** The backend agricultural logic and data files are unchanged from `CropWise_With_Section_Navigation.zip`. Only `backend/main.py` was adjusted to serve the React production build when present, while keeping the original static frontend as a fallback. No synthetic NASA/weather/crop scores were introduced. The React frontend sends requests to the same `/api/*` endpoints.

The frontend adds responsive cards, React component state, stage navigation, NASA charts (Recharts), an editable Farm Profile intake, profile draft autosave, a crop rotation timeline, server-validated crop swaps, PDF download, and an installable PWA shell. API requests are **never cached by the service worker**; offline weather and rotation generation are unavailable.

## Requirements (Windows / VS Code)

- **Python 3.10+** (your installed Python 3.14 is fine if your dependencies work).
- **Node.js 20.19+ or 22.12+**, including `npm`. Confirm with `node --version` and `npm --version`.
- Internet access to install npm dependencies and to fetch **real NASA POWER** and geocoding data.

## Run React CropWise at localhost:8000 (recommended)

1. Extract the ZIP, then **open the folder containing this README and `requirements.txt`**, not a folder one level above it.
2. Open a VS Code terminal (PowerShell) in that directory.
3. Install Python dependencies once:

   ```powershell
   python -m pip install -r requirements.txt
   ```

4. Install the React packages and **compile the React app**:

   ```powershell
   cd web
   npm install
   npm run build
   cd ..
   ```

   The command `npm run build` must complete successfully and produce `web/dist/index.html`.

5. Start FastAPI:

   ```powershell
   python -m uvicorn backend.main:app --reload
   ```

6. Open **http://127.0.0.1:8000/**. This now serves React if `web/dist/index.html` exists. If you skip the build, the original HTML version opens as a **fallback**, not React.

7. To change React code later, edit files in `web/src`, run `cd web; npm run build; cd ..` and refresh the page.

## Development with hot reload

Use two terminals in the root project directory:

**Terminal A** — FastAPI:

```powershell
python -m uvicorn backend.main:app --reload
```

**Terminal B** — Vite development server:

```powershell
cd web
npm install
npm run dev
```

Open **http://localhost:5173/app-assets/** (Vite reports the exact address in the terminal). Vite proxies all `/api` requests to FastAPI at `127.0.0.1:8000`, so the browser never calls NASA directly. The React development URL is **not** port 8000. For a one-port demonstration use the production build instructions above.

## Preserve your existing Farm Profiles

Your old application stored profiles in `data/farm_profiles.sqlite3` and the browser stored the session ID in `localStorage` under `cropwise.stage4.session`.

While both servers are **stopped**, copy the old `data/farm_profiles.sqlite3` into the new project's `data/` directory. Back up the original first. Use the same browser and the same `127.0.0.1:8000` origin to retain the browser session ID. The React frontend can restore that profile, re-open it, and load any saved plan. Existing Stage 1 location and Stage 3 crop selection saved in the old browser session are also imported when possible.

The new React draft is auto-backed up locally and saved to the existing backend API when possible. If a save fails, the app shows an error instead of claiming it saved to the server.

## Exactly what is unchanged

- **Stage 1**: `/api/geocode`, `/api/reverse`, GPS and coordinate bounds.
- **Stage 2**: `/api/climate`, NASA POWER requests, missing-value handling, climate and season logic, caching.
- **Stage 3**: `/api/suitability`, `data/crops.json`, `data/scoring.json`, all scoring thresholds and reasons.
- **Stage 4**: `/api/farm-profile/context`, `/api/farm-profile` GET and POST, `farmProfile` JSON schema, SQLite persistence, server-side validation.
- **Stage 5**: `/api/rotation/generate`, `/api/rotation`, `/api/rotation/swap`, `/api/rotation/pdf`, rules, constraints, PDF generation.

The **only existing backend file modified** is `backend/main.py`, which now serves the compiled React frontend and service worker. The legacy static frontend remains in `frontend/` and can still be inspected via `/static/`.

## Testing and validation

From the project root:

```powershell
python -m pytest -q
cd web
npm run typecheck
npm run build
```

After launching, manually check:

1. Location: select a place using GPS, geocoding, or manual coordinates.
2. Climate: verify NASA POWER returns data, that the rainfall chart and season count match the previous version for identical coordinates.
3. Crop suitability: compare scores before/after for the same coordinates, soil type, and irrigation preference.
4. Farm Profile: choose two crops, complete the four screens, refresh halfway, and verify that answers persist and `farmProfile` saves.
5. Rotation plan: check options, constraints, invalid swaps, PDF export, and navigation among stages.
6. Mobile Chrome: check a phone-width viewport, readable cards, scroll behavior, touch targets, and install-to-home-screen support.

**Scientific caveat:** CropWise is a prototype. The legacy crop requirement values are not independently validated FAO records. Perennial crops such as cocoa are not automatically included in seasonal rotation plans. CropWise does not diagnose pathogens or guarantee yields. Verify planting choices with local extension officers and soil information.

## Folder structure

```text
CropWise_React_Mobile/
  backend/             Existing FastAPI routes + frontend-serving change
  data/                Existing crop JSON, scoring rules, rotation rules
  frontend/            Preserved original static frontend (fallback)
  tests/               Existing Python tests + migration smoke checks
  web/
    src/
      App.tsx          Flow, navigation, API state, autosave
      api.ts           Typed fetch requests and clear errors
      types.ts         API data contracts
      pages/           Location, Climate, Crops, Farm, Rotation
      components/      Shared controls
      styles.css       Tailwind theme + responsive UI components
    public/            Web app manifest, icons, service worker
    package.json
    vite.config.ts
  requirements.txt
```

## Troubleshooting

- `No module named backend`: You are one folder above/below the project root. `dir` should show `requirements.txt`, `backend`, and `web` together.
- `npm is not recognized`: Install Node.js LTS, restart VS Code, then retry `node --version`.
- `npm install` fails: Check internet/network access to npm. The old frontend still runs on FastAPI until dependencies are installed and React is built.
- React build missing and you see the old app: Run `cd web; npm install; npm run build; cd ..`, then reload `127.0.0.1:8000`.
- NASA unavailable: The app displays the real API error and never inserts fake climate values.
- React is blank: Check the browser Console and Vite/typecheck results; clear old site service workers if you previously installed a different PWA on this localhost address.
