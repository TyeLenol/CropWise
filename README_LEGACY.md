# CropWise — Complete Stages 1–5

CropWise is a **prototype, explainable decision-support web application** for a farmer planning **one plot of land** across multiple detected growing seasons. It does not promise future yields, pathogen control, or measured soil quality.

**Stage 5 is new.** Existing Stage 1 geolocation, Stage 2 NASA POWER analysis, Stage 3 crop matching and selection, and Stage 4 Farm Profile wizard remain in place. The only changes to earlier-stage frontend files are the transition and navigation required to open Stage 5. There is **no LLM-generated rotation plan** and **no invented NASA data** in production.

## Install and run on Windows

1. Stop the old Uvicorn server with **Ctrl+C**.
2. Download and extract the Stage 5 ZIP to a new folder. In VS Code, open the folder **containing `requirements.txt`, `backend`, and `frontend` directly**. Do not run commands one directory above it.
3. Run:

```powershell
python -m pip install -r requirements.txt
python -m pytest -q
python -m uvicorn backend.main:app --reload
```

4. Open **http://127.0.0.1:8000** and press **Ctrl+Shift+R** to refresh. Complete the wizard: Location → Climate → Crops → Farm Profile → Rotation.
5. If the profile was already saved **inside this Stage 5 folder**, the browser can return to it through the Stage 4 review. Earlier Stage 4 ZIPs have their *own separate SQLite files*, so **you may need to complete the Farm Profile again** after extracting Stage 5. If desired, shut down the old server and copy only `data/farm_profiles.sqlite3` from your Stage 4 folder into the Stage 5 `data` folder before starting, to preserve that profile. The session ID in the same browser must match the record.

**Do not use `python -m streamlit run app.py`.** This is the FastAPI version on port 8000.

## What Stage 5 does

- Reads a server-validated, finalized Stage 4 `farmProfile` JSON by session ID, including the selected start season, crop history, selected/excluded crops, goal, fallow preference, optional soil, water, pests and other farm constraints.
- Uses the same **Stage 2 NASA POWER climate report** (monthly observation averages and its 30-day cache) and **Stage 3 crop screening engine** for crop-season suitability. If these cannot be verified, it returns a clear error. It does **not** fall back to synthetic weather or fake crop scores.
- Creates a chronological schedule across the **detected seasons** for 2, 3 or 4 seasonal cycles (e.g., six seasons in three cycles if NASA identifies two growing seasons). It does not turn a detected August rainfall lull into an extra harvest slot.
- Uses a **bounded deterministic constraint search**: chosen crops must appear, excluded crops cannot appear, crop cycle must fit the growing window, a minimum 3-slot crop-family gap is checked, adjacent deep roots must be followed by shallow roots, heavy-feeder crops must be followed by a nitrogen-fixing crop as the next planted crop, consecutive fixers are followed by a light feeder or soil rest, and eligible soil-rest periods are included at least once in any five consecutive growing seasons.
- Can add **up to two additional nitrogen-fixing crops** if needed for soil-health sequencing. Added crops are clearly marked and can be removed or swapped; the server validates the entire resulting plan.
- Respects `no_fallow`: it never silently inserts a fallow/rest against that preference. If constraints cannot be met, it explains the conflict and suggests changing crop selection or farm preferences.
- Shows **up to three distinct strategies** based on soil recovery and crop-use preferences. Some farm shortlists permit only one or two distinct valid options. These are *not* comparisons of expected yield or profit, because neither validated yield nor local market prices are available.
- Includes tentative sowing and harvesting **months**, pest-watch notes from the crop catalog, qualitative climate/plot risk messages, a **heuristic** soil-health planning index, and an explanation for every season.
- Offers per-season crop swaps, which are verified on the backend and saved in SQLite, and a **printable page + downloadable PDF** of the chosen validated sequence.
- Saves generated options to `data/farm_profiles.sqlite3`, linked to the Stage 4 profile's last update. If the Farm Profile is modified, the saved plan is invalidated until regenerated.

### Important scope limits

**Cocoa and other perennial or longer-than-a-single-season crops are not put into an annual rotation.** Such choices cause a clear actionable explanation rather than the false conclusion that cocoa cannot grow there. Cassava, yam or other multi-season crops may also require a different planner. These exclusions do **not** change the existing Stage 3 crop catalog/scoring bug reported earlier; Stage 3 still needs scientific crop-parameter validation.

Fallow and cover crops are presented as *land management actions*: CropWise does not pretend to know which cover-crop species, sowing rates, or exact rest duration to prescribe. A short rest preference can result in a whole detected slot allocated to recovery in this v1; this is an important scheduling simplification.

Our `crops.json` thresholds, weights, root-depth classifications and disease associations are **unvalidated prototype assumptions**, not independently verified FAO EcoCrop inputs. NASA POWER climate is not a field-level soil test, a pathogen diagnosis, a rain forecast, or a guarantee that a crop will yield profitably. A crop-specific disease-management plan requires local soil testing, history and agricultural extension review. The soil-health index is a transparent score of rotation diversity, legume proportion and rest periods, **not measured soil health**. Exact planting dates and spacing also require local verification.

The solver is **bounded** to 100,000 search nodes and 120 candidate complete plans per strategy for responsive behavior. Failure means no plan found under the current assumptions and limits, not proof that no agronomically valid rotation exists. The strategy rankings are heuristic.

## API endpoints added in Stage 5

All API calls remain on the Python backend, not the browser directly to NASA.

| Method | Route | Description |
|---|---|---|
| POST | `/api/rotation/generate` | `{ "sessionId": "<uuid>" }`; compute + save valid plan options after verifying live/cached NASA context |
| GET | `/api/rotation?session_id=<uuid>` | Return saved options if the profile has not changed |
| POST | `/api/rotation/swap` | `{ "sessionId": "<uuid>", "optionId": "balanced", "actions": ["cowpea", "soil_rest", ...] }`; 200 with `valid:false` and explanations for rejected swaps |
| POST | `/api/rotation/pdf` | `{ "sessionId": "<uuid>", "optionId": "balanced" }`; downloadable PDF, built from a saved verified option |

The unchanged Stage 4 routes `POST /api/farm-profile/context`, `GET /api/farm-profile`, and `POST /api/farm-profile` still handle intake, validation, and persistence. The only shared user identifier is a browser-generated UUID stored in `localStorage`. There are **no accounts** or access control in this local prototype: keep session IDs and saved farm history private and do not deploy publicly without authentication/security review.

## Structure

```text
backend/
  main.py            # existing Stage 1–4 API + added Stage 5 routes
  rotation.py        # new deterministic planner and validator
  farm_profile.py    # unchanged Stage 4 intake/store
  climate.py         # unchanged NASA climate engine
  crops.py           # unchanged prototype crop matching
  services.py        # unchanged external APIs + cache
frontend/
  index.html         # adds Stage 5 section
  app.js             # adds showStep(5) navigation
  farm-profile.js    # Stage 4 final-save → Stage 5 handoff
  rotation.js        # new comparison, timeline, swap, PDF and print UI
  styles.css         # adds Stage 5 styling and print rules
data/
  crops.json         # unchanged 60 crop profiles
  scoring.json       # unchanged Stage 3 scoring config
  rotation_rules.json  # Stage 5 constraints; editable
  farm_profiles.sqlite3  # created on first run; intentionally NOT in ZIP
tests/
  test_rotation.py   # new solver, API and PDF tests
```

## Validation

Run `python -m pytest -q` from the project root. **73 Python tests pass** (58 prior-stage checks and 15 new Stage 5 cases). Tests isolate external NASA responses using explicit **test fixtures only**; production code contains no synthetic provider fallback. The HTML/JavaScript handoff was checked with a headless browser using supplied test fixtures, including a 390px-wide mobile view, without page errors or horizontal overflow. No actual remote NASA call from this evaluation environment was confirmed; verify this on your laptop.

See `TEST_REPORT.md` for details.

---

## Premium redesign — November 14, 2026

This package is a visual refresh of **all five stages** of the Stage 5 application, plus a four-screen Stage 4 simplification. It is **not a new backend or a different scoring model**.

### Highlights

- Consistent green-and-white design tokens: forest `#176B45`, primary `#238B57`, sage `#EAF4EC`, off-white `#F8FAF7`, dark ink `#20352B`, muted text `#66776D`.
- Redesigned landing hero, agricultural vector illustration, navigation, inputs, alerts, states, buttons, and mobile cards.
- Stage 1: location and town search first; advanced coordinates are expandable. The exact GPS, search and manual handlers are retained.
- Stage 2: climate summary and season cards first; charts and technical data remain accessible and collapsible. The original NASA climate endpoints, transformations and season detection are untouched.
- Stage 3: illustrated crop category cards and the **display-only** label mapping `Excellent → Excellent Fit`, `Good → Good Fit`, `Marginal → Possible`, `Poor → Not Recommended`. All numerical scores, thresholds, sorting, selection, and explanatory reasons still come from the original backend.
- Stage 4: four screens in the new order **Your Farm Today → Your Farming Conditions → Your Farming Goals → Review Your Farm Profile**. Advanced optional fields are inside expandable sections; no original inputs, JSON fields, API validation or capabilities were removed. The saved section index from older installations is translated when the farmer returns.
- Stage 5: the selected rotation timeline comes before the optional alternative strategy comparison. All alternatives are still selectable, crops still swappable using the backend validator, and PDF/print are unchanged. Important warnings are shown upfront with full details below.
- Small same-tab location and crop-shortlist recovery; unfinished and completed Stage 4 profiles continue using the original local/session storage and SQLite pathways. Stage 5 can reopen the completed plan on refresh.
- No third-party Tailwind runtime is needed. Chart.js is still optional; the prior built-in chart fallback remains.

### Getting started on Windows (VS Code)

1. Stop the old server in its terminal with **Ctrl+C**.
2. Extract this ZIP and **open the folder containing `requirements.txt`** in VS Code (do not run commands from the outer Downloads directory).
3. Install dependencies and run tests:

   ```powershell
   python -m pip install -r requirements.txt
   python -m pytest -q
   ```

4. Start the server:

   ```powershell
   python -m uvicorn backend.main:app --reload
   ```

5. Open `http://127.0.0.1:8000` in your browser. If it appears to show an older version, press **Ctrl+Shift+R**.

**Keeping your previous profile:** This ZIP intentionally does **not** include a sample or fake SQLite database. To preserve your existing Stage 5 records, stop both servers and copy `data/farm_profiles.sqlite3` from your previous `CropWise_Stage5` folder into the **`data/` folder of this new project**, replacing an empty or newly created database if necessary. Do this **before** opening the new app. Your browser's localStorage keys are unchanged if you continue using the same browser and origin (`http://127.0.0.1:8000`). If your old Stage 5 version used another port or browser, saved localStorage sessions may not automatically migrate; you can re-enter the profile.

### Tests and restrictions

`python -m pytest -q` should report **79 tests** in the packaged version. The 11 backend and agricultural data files were SHA-256-compared against the Stage 5 ZIP and are identical. Browser UI smoke tests on a fixture origin showed working location controls, four-screen Farm Profile navigation and save, climate charts, ranked crop cards, and a six-season rotation timeline with two strategies. Tested desktop and 390-pixel mobile widths without horizontal overflow or JavaScript page errors. Browser smoke tests used fixture response data **outside production**; no fixture data is embedded in the released app. The hosted sandbox blocks actual browser navigation to local servers, so a live NASA POWER request, GPS permission prompt, and real refresh under a normal HTTP origin still require verification on your laptop.

**Agronomic caution:** The original crop thresholds remain preliminary manual assumptions, and cocoa/perennial crops require specialized planning, not seasonal rotation. The redesign does not address or disguise that scientific limitation. Recommendations are regional planning aids, not diagnoses or verified field-scale prescriptions.

## New: Sections quick-navigation menu

The header now has a persistent **☰ Sections** button. Tap it to jump directly
between **Location, Climate, Crop selection, Farm profile, and Rotation plan**.
The menu works on desktops and phones; press **Esc** to close it on a computer.
It does not overwrite answers. Climate and crop reports are reused if they
match your current location, otherwise the existing real backend endpoint is
called again. A rotation plan is accessible only once a finalized Farm Profile
exists on the backend; drafts remain protected.

When switching away from Farm Profile, current answers are backed up in local
storage, and existing autosave continues without discarding the draft. If the
form still says **Saving**, use the Review screen to finalize changes before
returning to Rotation plan.

The navigation feature is frontend-only; all climate, scoring, and rotation
backend files are unchanged. For users upgrading from the premium redesign,
extract this ZIP into its own folder. To retain saved farm profiles, stop both
servers and copy `data/farm_profiles.sqlite3` from the old installation into
the new installation's `data` folder. Save a backup of the old database first.
