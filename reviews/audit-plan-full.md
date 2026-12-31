# Full Spectrum Audit: Agronex (tyelenol/cropwise)

**Date**: 31 December 2026
**Mode**: Repo Health
**Source**: working tree at commit `8dd8b8a` (same as `main`)
**Lenses Run**: 10/10
**Lenses Skipped**: none

**Scope.** No plan or change was named, the working tree was clean and the branch matched `main`, so this covers the whole app. The skill's backend lens is written for Rust and Tauri, and its frontend lens for Zustand and Zod. Both were applied to what this repo uses: FastAPI with SQLite, and React 19 with local state and `localStorage`. The DX lens covers people who work on the repo and the messages farmers see. No app code was changed.

**How to read the evidence**

| Tag | Meaning |
|-----|---------|
| **[R]** | Reproduced by running the app or calling the API |
| **[M]** | Measured (sizes, timings, counts, accessibility scans) |
| **[C]** | Found by reading the code, not triggered |

**Checks run**

| Check | Result |
|-------|--------|
| `pytest -q` | 154 passed, 1 warning |
| `npm run build` (type check and Vite) | Passed |
| `npm audit` / `pip-audit` | 0 / 1 (Pillow 13.0.0, pulled in by reportlab; the app does not parse images, so low risk) |
| axe-core, WCAG A and AA, at 390 and 1440 px | One rule fails on two screens (see lens 10) |
| Rotation generator, 2,184 combinations, 3 towns | No errors, slowest 0.02 s |
| Browser runs | Local server in Vercel mode, with weather replayed from a live response because Open-Meteo is blocked here |
| Live site | Read-only requests. Its JavaScript file is identical to a build of this commit |

**Not checked:** a real screen reader, a real phone, a slow network, the official MoFA price file (its site is blocked here), agronomic correctness of the crop data, the quality of the Twi and Ewe text, and whether a Khaya key is set in production.

---

## Status after the fixes (31 December 2026)

All 15 critical issues and 32 recommendations below were worked through in code. What code alone could not finish:

- **C6:** needs a hosted database. Set `DATABASE_URL` in Vercel. Until then farms come back from the farmer's phone.
- **C5:** 792 crop prices from the official MoFA file are included, dated April to October 2025. The file states no unit. Reading them as GH₵ per kg is our judgement, explained in `data/prices/README.md`, and MoFA should confirm it.
- **C14, C15:** the voice key must be stored in Vercel as `AGRONEX_KHAYA_SUBSCRIPTION_KEY`, if it is not already.
- **R4:** crop order is improved, but the scores still need an agronomist.
- **R7:** screens say "partly translated". `docs/translation-review.csv` is ready for native speakers.
- **R14:** errors are logged. No outside error tracker was added.

The rest of this document describes the code before the fixes.

---

## Master Verdict: NEEDS REWORK

The app looks finished, its tests pass and its handling of climate data is careful, but the part farmers rely on most, the plan, can be wrong. A second farm receives the first farm's plan, changed answers do not change the plan, and the chosen plan is not the one used on Home. In production, saved farms can also vanish, the Market page cuts off its price column on phones, and some statements about prices, privacy and deletion do not match what the app does.

Most of the critical fixes are small. Storage (C6) is the exception, because it needs a real database.

## Verdict by Lens

| # | Lens | Verdict | Critical | Recommendations |
|---|------|---------|----------|-----------------|
| 1 | Design Engineer | APPROVE WITH CHANGES | 1 | 7 |
| 2 | UX Engineer | NEEDS REWORK | 12 | 11 |
| 3 | Frontend Engineer | NEEDS REWORK | 7 | 12 |
| 4 | Backend Engineer | NEEDS REWORK | 7 | 14 |
| 5 | Structural Engineer | APPROVE WITH CHANGES | 2 | 6 |
| 6 | Repo Maintainer | APPROVE WITH CHANGES | 0 | 9 |
| 7 | Production Readiness | NEEDS REWORK | 10 | 8 |
| 8 | DX Engineer | APPROVE WITH CHANGES | 2 | 8 |
| 9 | Performance Engineer | APPROVE WITH CHANGES | 0 | 8 |
| 10 | Accessibility Engineer | APPROVE WITH CHANGES | 2 | 7 |

Counts are per lens, so an issue seen by three lenses is counted three times here and once below.

## All Critical Issues (Must Fix)

| # | Issue | Lens(es) | File(s) | Impact | Fix |
|---|-------|----------|---------|--------|-----|
| C1 | **A second farm gets the first farm's plan. [R]** Techiman (maize, cowpea) was set up first, then Tamale (sorghum, groundnut). Tamale showed maize, cowpea and a "Season 2" it does not have. The wrong plan was also saved to the server under Tamale. | UX, Frontend, Structural, Production | `web/src/storage.ts:96`, `web/src/App.tsx:660` | A farmer follows a plan made for another place, crops and rainfall | In `readSavedRotation(sessionId)`, never fall back to the shared `current_rotation` key when an id is given. Call `/generate` when that farm has no plan |
| C2 | **Changing farm answers never changes the plan. [R]** Switching to "Keep farming" with no rest period still showed "Soil rest / cover period". The app re-uploaded the old plan and never asked for a new one. | UX, Frontend | `web/src/App.tsx:351`, `:660` | Edits look saved but are ignored, and there is no button to update the plan | When the saved profile is newer than the plan, say so and offer "Update my plan", which calls `/generate`. Do not re-upload a plan whose profile has changed |
| C3 | **The chosen plan is not used. [R]** Choosing "Soil recovery plan" still shows "Balanced plan" on Home. Home and the server's farm summary always take the first option. | UX, Frontend, Backend, Structural | `web/src/pages/DashboardPage.tsx:256`, `backend/farm_monitor.py:259`, `web/src/pages/RotationPage.tsx:142` | Next crop, dates and advice come from a plan the farmer rejected | Save `chosenOptionId` with the plan on the server, and read it through one shared helper. Remove the global `Agronex.chosen.strategy` key |
| C4 | **The Market page is cut off on phones, with no way to scroll. [R]** At 390 and 430 px the content is 676 px wide and the extra is hidden. The price column and half the profit form cannot be reached. | Design, UX, Frontend, Accessibility | `web/src/wide.css:25-26` | On a phone, the Market page does not show prices | Add `grid-template-columns:minmax(0,1fr)` to `.market-income-page` and `.market-layout`. Tested in the browser: nothing is cut off and the table scrolls inside its card |
| C5 | **Built-in prices are shown as official current prices. [R]** The live price service returned no records, so the page uses prices typed into the code. It names the Ministry as the source, titles them "Current local prices", and reads them aloud as "prices today", although they are dated 4 Nov 2025. A warning does say they are 422 days old. I found no source file for the figures in the repo. Two of them (maize 4.50 at Kejetia, cowpea 12.75 at Techiman) match the made-up test data in `tests/test_external_data.py`, and the project's own guide says the official file could not be opened. | UX, Production, DX | `web/src/pages/MarketPage.tsx:30-42`, `:127`, `docs/GHANA_MARKETS_SETUP.md` | Farmers may sell or plant on numbers nobody can trace. This is also a serious question to face in front of judges or investors | Check each figure against the Ministry's file. Until then remove them, or label them "Example prices, not real". Drop "current" and "today" |
| C6 | **Saved farms vanish when the server restarts. [R]** On Vercel the databases live in `/tmp`, which is temporary. After deleting them, as a restart does, the farm list was empty and boundaries were gone. The page said "No farms added yet". | UX, Backend, Production | `backend/farm_monitor.py:29`, `web/src/App.tsx:173` | Farmers lose mapped farms without any error | Move farms, profiles and plans to a hosted database. As a stopgap, keep farm records in the browser and restore them |
| C7 | **Restoring a plan reports success but does not work. [R]** `rehydrate_plan` saves the plan's creation time, while `get_plan` expects the profile's update time, so they never match. After a restart PDF, crop swap and income fail with "No saved plan. Generate your plan first." while the plan is on screen. | Backend, Production, UX | `backend/rotation.py:628`, `:643` | PDF, swap and income fail for returning farmers | Store the profile's `updatedAt` in `rehydrate_plan`. Add a test that restores a plan and then reads it, swaps a crop and makes a PDF |
| C8 | **Privacy statements are untrue. [R]** The app says plans and boundaries are "stored entirely on this device". They are sent to and stored on the server. | UX, Production | `web/src/pages/SettingsPage.tsx:189`, `web/src/components/SettingsSheet.tsx:169`, `web/src/pages/FarmPage.tsx:343` | False promise about a person's location and land | Say what is stored where, and that text is sent to Khaya when Listen uses it. Check the wording against Ghana's Data Protection Act |
| C9 | **Delete and Reset leave data behind. [R]** Delete promises that soil records and plans "will be permanently deleted", but only the map record goes. The full profile was still returned afterwards. Reset clears only the browser. | UX, Backend, Production | `backend/farm_monitor.py:206`, `web/src/pages/FarmDetailPage.tsx:270`, `web/src/pages/FarmListPage.tsx:153` | A deletion request is not honoured | Delete the profile, plan and boundary in one server call, then the browser copies. Make Reset call it for each farm |
| C10 | **Some links erase everything. [R]** Any app link whose query contains "reset" or "clear" wipes local data with no question. `?utm_campaign=nuclear` did it. | Frontend, UX, Production | `web/src/App.tsx:45` | A shared or tracked link can wipe a farmer's data | Remove it, or limit it to development builds |
| C11 | **Dialogs do not work by keyboard. [R]** Enter does nothing on farm rows in the switcher, Escape does not close it, and focus stays behind it. Settings ignores Escape. The confirm box does not take focus. | Accessibility, UX, Frontend | `web/src/App.tsx:856`, `web/src/components/SettingsSheet.tsx`, `ConfirmModal.tsx` | Keyboard and screen-reader users cannot switch farms from Home | Use `<button>` for farm rows, and one shared dialog that handles focus, Escape and focus return. The native `<dialog>` does most of this |
| C12 | **The harvest month is guessed without telling the farmer. [R]** If a crop is growing, the app assumes it is harvested this month and never asks, although it says it will plan around the harvest. | UX, Frontend | `web/src/pages/FarmPage.tsx:209` | The plan can put a new crop in while the old one is still growing | Ask for the harvest month and require an answer when a crop is growing |
| C13 | **Anyone can fill the server with data. [R]** The plan restore address accepted a 3 MB body with the id "not-a-uuid" and stored it. The profile restore address also stores unchecked data. | Backend, Production | `backend/rotation.py:628`, `backend/farm_profile.py`, `backend/main.py` | Storage can be filled by a script, and unchecked text reaches the PDF | Validate ids and shapes with the models already used elsewhere, and cap body size at about 200 KB |
| C14 | **The paid voice service is open to anyone. [C]** The Khaya addresses need no sign-in and have no rate limit, any website may call them, and the monthly cap of 90 is counted in `/tmp`, so it restarts with each server. I did not test this on the live service. | Backend, Production | `backend/khaya.py`, `backend/main.py:25` | Someone else can use up the quota or run up a bill, if a key is set | Allow only your own site, add a per-visitor limit, and keep the count in the hosted database |
| C15 | **The setup guide leads to a key that is never read. [R]** `.env.example` says `Agronex_KHAYA_SUBSCRIPTION_KEY`, but on Linux and Vercel the code reads only `AGRONEX_…` or `CROPWISE_…`. | DX, Production, Backend | `.env.example:11`, `:16`, `backend/config.py:41` | Voice and translation stay off, and the error repeats the wrong name | Rename to `AGRONEX_…` in the template, docs and message. Test that the template's names are read |

## Cross-Cutting Concerns

| Concern | Flagged By | Root Cause | Unified Fix |
|---------|-----------|------------|-------------|
| The plan has no single owner (C1, C2, C3, C7) | UX, Frontend, Backend, Structural, Production | The plan lives in React state, two browser keys and the server, with no shared rule for which is current | Store plan, chosen option and profile version together on the server. Treat the browser as a copy that must match the farm id and profile version |
| Storage does not suit the host (C6, C7, C9, C14) | Backend, Production, Structural, Performance | A design for one local computer, SQLite files, runs on temporary servers | One hosted database for farms, profiles, plans, usage counts and shared caches |
| The words promise more than the code does (C5, C8, C9, R8, R9) | UX, Production, DX, Repo | Text was written before or apart from the behaviour | List each factual claim in the app and link it to a test or a source. Remove what cannot be backed |
| Passing tests hide broken journeys | Frontend, Repo, Production, DX | Many frontend tests check that words exist in source files, so none caught C1 to C4 | Add 5 browser tests: two farms, edit answers, choose a plan, restart and reload, Market at 390 px |
| Dialogs are built four ways (C11) | Accessibility, Frontend, Design, UX | No shared dialog | One dialog component for the switcher, Settings, confirm and delete |
| Old layers were kept (R20 to R25) | Repo, Structural, Design, Performance, DX | Renaming and the move to React left old files, styles and keys | One clean-up change with no behaviour changes, after the browser tests exist |
| Errors disappear quietly | Backend, Production, UX, DX | Broad `except` blocks and `.catch(() => {})`, with no logs | Log on the server, and separate "empty" from "could not load" on screen |

## All Recommendations

| # | Recommendation | Lens | File(s) | Fix |
|---|---------------|------|---------|-----|
| R1 | Show rain as rain. Showers (codes 80 to 82) appear as "Overcast" with a lightning icon, and a missing code as "Clear sky" **[R]** | UX, Frontend, Design | `DashboardPage.tsx:59-77` | One tested table from weather code to label and icon, with "Not available" for missing |
| R2 | Make the app installable and usable offline. Manifest icons give 404, and offline reload fails after one visit **[R]** | Production, UX, Performance | `web/public/manifest.webmanifest`, `service-worker.js` | Point icons to `/icon-192.png` and `/icon-512.png`, set `start_url` to `/app`, and cache the app shell and its built files at install |
| R3 | Keep season information on Home after a reload. Rains changes from "Usually start in March" to "—" **[R]** | UX, Frontend | `App.tsx`, `DashboardPage.tsx` | Save the climate summary per farm or fetch it on Home |
| R4 | Make crop ranking mean something. In Tamale 40 of 60 crops are "Excellent" and the top scores tie at 96, including beetroot and kale. In Ho's second season 56 of 60 "need longer assessment" **[M]** | UX, Backend | `backend/crops.py` | Have an agronomist review the score. Widen the range, weight locally grown crops, and avoid "Top 30 recommended" when scores tie |
| R5 | Let search find every crop. Search covers only the first 30, and "All" does not show the rest **[R]** | UX, Frontend | `CropsPage.tsx:69` | Search the full list, then limit. Say plainly that cassava, yam, plantain, cocoyam and cocoa are not ranked yet |
| R6 | Support the browser Back button. It leaves the app **[R]** | UX, Frontend | `App.tsx` | Give each view an address with a small router or the History API |
| R7 | Finish translations or label them. Most setup, plan, Market and Settings text is English in every language, and 12 used texts are missing in Twi and Ewe **[M]** | UX, DX | `web/src/locales/*`, pages | Move farmer-facing text into the language files and have a native speaker check it. Note "partly translated" beside the choice until then |
| R8 | Remove the words "viable, certified alternative rotations" **[C]** | UX, Production | `backend/rotation.py` | Say "other plans that fit your answers" |
| R9 | Respect excluded crops in the last-resort plan, which can still use an excluded crop. The screens never send exclusions today, so this is reachable only through the API **[R]** | Backend | `backend/rotation.py:420` | Apply exclusions, and return a clear "no safe plan" when nothing fits |
| R10 | Check price units. Clicking a row uses its price as GH₵ per kg whatever the unit, and the importer accepts bag prices **[C]** | Frontend, UX | `MarketPage.tsx:234` | Use the price only when the unit is kg |
| R11 | Show the source of yield and cost figures, or leave them empty. "Estimated profit GH₵ 5,900" comes from unsourced numbers, while the plan page says "We never guess your harvest or future prices" **[R]** | UX, Production | `MarketPage.tsx:42`, `RotationFinance.tsx` | Start with empty fields, or name a source per figure |
| R12 | Limit which sites may call the API. It answers any site and allows credentials. No cookies are used, so exposure is limited **[R]** | Backend, Production | `backend/main.py:25` | List your own addresses and turn credentials off |
| R13 | Hide internal details. `/api/language/status` shows a server file path and `/docs` is public **[R]** | Backend, Production | `backend/khaya.py:164`, `backend/main.py` | Drop the path, and turn docs off in production |
| R14 | Add logging and error reporting. There is none **[C]** | Backend, Production, DX | `backend/*.py` | Use `logging` with a request id, and log every swallowed error |
| R15 | Close database connections and set tables up once. `with sqlite3.connect()` commits but does not close, and setup runs on every request **[C]** | Backend, Performance | all `_db()` helpers | One helper that closes connections and one setup at start |
| R16 | Stop one climate request blocking all others. A global lock is held during the NASA call, which can retry for up to about 80 s **[C]** | Backend, Performance | `backend/climate.py:303` | Lock per location, and run the two NASA requests together |
| R17 | Fix a crash path: `RedirectResponse` is used but not imported, so a missing landing file gives a server error **[C]** | Backend | `backend/main.py:78` | Import it |
| R18 | Remove duplicate addresses. Two farm endpoints are defined twice and the second copies never run **[C]** | Backend, Repo | `backend/main.py:288`, `:295`, `:360`, `:367` | Delete the second copies |
| R19 | Split `App.tsx` (1,171 lines, about 30 state values) **[M]** | Frontend, Structural | `web/src/App.tsx` | Move farm session, plan loading and navigation into three hooks |
| R20 | Retire the old frontend. Seven files still ship and have their own tests **[C]** | Repo, Structural | `frontend/`, 3 tests | Delete it and show a clear message when the build is missing |
| R21 | Reduce style drift: 214 colours, 227 `!important`, about 28 radius rules, and about 117 class names with no match in the components **[M]** | Design, Repo | `web/src/*.css` | Map colours to the existing tokens, then remove unused rules file by file |
| R22 | Correct the README. `./Agronex.sh` does not exist, 3 images are missing, and it lists Recharts and Windows files that are not there **[R]** | DX, Repo | `README.md`, `cropwise.sh` | Follow it once on a clean machine and fix each step |
| R23 | Replace word-matching tests with behaviour tests, and run them on each change **[C]** | Repo, Production, DX | `tests/test_react_migration.py` and 6 others | Start with the 5 browser tests above |
| R24 | Make builds repeatable. Python versions are loose, CI uses `npm install`, and tests ship as a runtime dependency **[C]** | Production, Repo, DX | `requirements.txt`, `.github/workflows/ci.yml` | Pin versions, use `npm ci`, and split out `requirements-dev.txt` |
| R25 | Cache built files. They are sent with `max-age=0`, so phones recheck them each visit **[M]** | Performance, Production | Vercel and FastAPI static settings | One year and `immutable` for hashed files, and the right type for `.webp` |
| R26 | Cut the first download: 429 KB of JavaScript in one file and a 1.19 MB landing page with images inside it **[M]** | Performance, Frontend | `vite.config.ts`, `landing.html` | Load Map, Market and Plan on demand, and move landing images to separate files |
| R27 | Enlarge small tap targets. 8 to 18 per screen are under 44 px, below the project's own guide **[M]** | Accessibility, Design | shared button styles | Set a 44 px minimum on buttons, chips and the language choice |
| R28 | Match spoken and visible labels on the 7 forecast days and two Listen buttons **[M]** | Accessibility | `WeatherStrip.tsx`, `Onboarding.tsx`, `DashboardPage.tsx` | Start the label with the visible text |
| R29 | Offer a way to place map pins without dragging **[C]** | Accessibility, UX | `FarmMapPage.tsx` | Add "Add pin here" at the map centre and typed coordinates |
| R30 | Stop fixed and overlaid items covering content. On phones the photo credit covers the town name on Home **[R]** | Design | `styles.css`, `polish.css` | Move the credit below the photo |
| R31 | Make Listen read useful text. It reads button names too, and sends English text to a Twi or Ewe voice **[C]** | UX, Accessibility | `App.tsx` | Give each page a short written summary to read, and announce when speech starts or fails |
| R32 | Serve or remove the greeting recordings. `/audio/…` gives 404 in production **[R]** | Production, Frontend | `backend/main.py:38`, `DashboardPage.tsx:206` | Serve the folder, but do not play a greeting in place of the field note |

---

# Lens Reports

---

## 1. Design Engineer

**Verdict**: APPROVE WITH CHANGES

The app has a clear identity: deep green, lime accents, strong headings and real Ghanaian photography. The main fault is a broken phone layout on Market. The rest is drift in the styles behind a consistent surface.

### Files Reviewed

| File | Visual Role | Risk |
|------|-------------|------|
| `web/src/styles.css` (1,527 lines) | Base styles and most components | High: 185 colours, many overrides |
| `desktop.css`, `wide.css` | Laptop and large-screen layouts | High: `wide.css` causes C4 |
| `polish.css`, `charts.css` | Later refinements, rain charts | Medium |
| `DashboardPage`, `MarketPage`, `CropsPage`, `RotationPage` | Main screens | Medium |
| `ConfirmModal`, `FarmDetailPage`, `FarmListPage` | Inline styles | Medium |

### Critical Issues (Must Fix)

| # | Issue | File(s) | Impact | Fix |
|---|-------|---------|--------|-----|
| C4 | Market is 676 px wide on a 390 px phone and the extra is hidden **[R]** | `wide.css:25-26` | Prices and half the profit form are missing on phones | `grid-template-columns:minmax(0,1fr)` on both grids. Tested |

### Recommendations

| # | Issue | File(s) | Why | Fix |
|---|-------|---------|-----|-----|
| 1 | 214 different hex colours against about 20 tokens **[M]** | all CSS | Near-identical greens cannot be changed together | Map each to the nearest token (R21) |
| 2 | 227 uses of `!important` **[M]** | `styles.css` | Five stylesheets fight each other, so small changes have odd effects | Use cascade layers and remove them by component (R21) |
| 3 | Photo credit covers the town line on Home at 390 px **[R]** | Home photo styles | Both texts become unreadable | Put the credit under the photo (R30) |
| 4 | Market filters show a box inside a box **[R]** | `styles.css:1044`, `wide.css:31` | Two border rules apply to one field | Remove the inner border |
| 5 | Showers use a lightning icon beside "Overcast" **[R]** | `DashboardPage.tsx:59-77` | Icon and words disagree | One shared mapping (R1) |
| 6 | Small text and targets: 11 items under 12 px on Home, 8 to 18 targets under 44 px **[M]** | several | Hard to read or tap outdoors | 12 px text and 44 px target minimum (R27) |
| 7 | High contrast mode draws a black box around every small label and icon **[R]** | high-contrast rules | Harder to scan than normal mode | Put borders on controls and cards only |

### Nice-to-Haves

| # | Suggestion | Rationale |
|---|------------|-----------|
| 1 | Reduce about 28 radius rules to 4 sizes | Cards at 12 to 18 px sit side by side |
| 2 | Reduce 87 font-size rules to a type scale | Fewer in-between sizes |
| 3 | Replace 10 uses of `transition: all` with named properties | Avoids unplanned movement |
| 4 | Widen the header language box | "English" touches the arrow |
| 5 | Use a speaker icon on the field note's Listen button | A microphone suggests recording |
| 6 | Decide on dark mode and write it down | It is absent. Outdoor use makes high contrast more useful, so this is reasonable |

### Design System Compliance

`docs/CROPWISE_DESIGN_GUIDE.md` sets good rules, and `--ink`, `--lime`, `--leaf` and `--line` exist. Three rules are not followed in practice: use Tailwind utilities, avoid one-off values, and make controls 44 px tall. Most styling is hand-written CSS with fixed values, and 14 component files have inline styles (12 uses in FarmDetail, 8 in ConfirmModal). Because the visible result is still consistent, this is a maintenance cost more than a visual fault.

### Visual State Coverage

| Component | Hover | Focus | Active | Disabled | Loading | Empty | Error | Dark Mode |
|-----------|-------|-------|--------|----------|---------|-------|-------|-----------|
| Main buttons | Yes | Yes | Yes | Yes | Yes | n/a | n/a | None |
| Crop tiles | Yes | Yes | Yes | n/a | Yes | Partly, misleading (R5) | Yes | None |
| Farm switcher rows | Yes | Yes, but Enter does nothing | No | n/a | No | Yes | No | None |
| Farm list | Yes | Yes | n/a | n/a | No | Yes | No, shown as empty (C6) | None |
| Plan page | Yes | Yes | Yes | n/a | Yes | n/a | Yes | None |
| Weather card | Yes | Yes | Yes | n/a | Yes | Shows "Clear sky" (R1) | Yes | None |
| Market table | Yes | Partly | Yes | n/a | Yes | Yes | Yes | None |
| Bottom navigation | Yes | Yes | Yes | n/a | n/a | n/a | n/a | None |

### Verdict Details

- Design Token Fidelity: **CONCERNS**. Tokens exist but fixed values outnumber them.
- Visual State Coverage: **CONCERNS**. Failed loads look like empty lists.
- Dark Mode Parity: **CONCERNS**. Light only, with no recorded decision.
- Animation Quality: **PASS**. Short, subtle and respects reduced motion.
- Visual Consistency: **CONCERNS**. Good overall, except Market on phones.

---

## 2. UX Engineer

**Verdict**: NEEDS REWORK

Setup is short, friendly and explains itself. The failures come after it: the plan does not follow what the farmer said, chose or changed.

### User Journey Map

| Step | Trigger and action | What the farmer sees | Status |
|------|--------------------|----------------------|--------|
| 1 | Open the app, choose a language | Clear choice, but later screens are mostly English (R7) | WARN |
| 2 | Set the farm location | Demo towns, search and position, good feedback | OK |
| 3 | See the seasons | Plain chart and wording, with source and years | OK |
| 4 | Pick crops | Many tied "Excellent" crops. Search misses crops outside the first 30 | WARN |
| 5 | Answer farm questions | Clear options, but the harvest month is never asked (C12) | FAIL |
| 6 | Read the first plan | Correct for the first farm, with useful dates | OK |
| 7 | Choose one plan | It looks chosen, but Home uses another (C3) | FAIL |
| 8 | Use Home each day | Useful. Rain wording can be wrong (R1), and seasons vanish on reload (R3) | WARN |
| 9 | Change an answer | The old plan stays, with no notice (C2) | FAIL |
| 10 | Add a second farm | It shows the first farm's plan (C1) | FAIL |
| 11 | Check prices on a phone | The price column is cut off (C4) and figures cannot be traced (C5) | FAIL |
| 12 | Return days later | Farms may be gone (C6), and PDF and swap can fail (C7) | FAIL |
| 13 | Delete a farm | It says all is deleted, but records remain (C9) | FAIL |

### Critical Issues (Must Fix)

| # | Issue | Step in Journey | Impact on User | Fix |
|---|-------|----------------|----------------|-----|
| C1 | Second farm gets the first farm's plan **[R]** | 10 | Plants the wrong crops at the wrong time | Tie each plan strictly to its farm |
| C2 | Edits do not change the plan **[R]** | 9 | Believes the plan reflects new answers | Show "Your answers changed" with "Update my plan" |
| C3 | Chosen plan ignored on Home **[R]** | 7 | Daily advice contradicts the choice | Save the choice and use it everywhere |
| C4 | Market cut off on phones **[R]** | 11 | Cannot see prices | One-line layout fix |
| C5 | Untraceable prices shown as official **[R]** | 11 | May trade on wrong numbers | Verify, remove or label as examples |
| C6 | Farms vanish, shown as "No farms added yet" **[R]** | 12 | Thinks they did something wrong and starts again | Permanent storage, and a "could not load" message |
| C7 | "Generate your plan first" while a plan is on screen **[R]** | 12 | A dead end | Fix the restore |
| C8 | Privacy text is untrue **[R]** | Settings | Shares location under a false promise | Correct the text |
| C9 | Delete does not delete **[R]** | 13 | Data kept after being told it is gone | Delete everywhere |
| C10 | Some links wipe the app **[R]** | 1 | Loses everything on opening a link | Remove |
| C11 | Farm switcher does not work by keyboard **[R]** | 8 | Cannot switch farms there | Use real buttons |
| C12 | Harvest month guessed **[R]** | 5 | The plan overlaps a standing crop | Ask for it |

### Recommendations

| # | Issue | Impact | Fix |
|---|-------|--------|-----|
| 1 | Rain shown as "Overcast" **[R]** | A farmer may spray or dry a harvest on a wet day | R1 |
| 2 | Back leaves the app **[R]** | Phone users press Back often | R6 |
| 3 | English text in Twi and Ewe modes **[M]** | The chosen language is not delivered | R7 |
| 4 | Crop ranking hardly separates crops **[M]** | "Recommended" loses meaning | R4 |
| 5 | Search says to choose "All", which does not help **[R]** | Looks like the crop is unsupported | R5 |
| 6 | Continue needs a legume, though the server can add one **[C]** | Blocks farmers who do not want one | Explain why and let the plan add it |
| 7 | "First farm setup" is shown for later farms, and "03 / 03" is followed by more steps and "Step 05" **[R]** | Progress cannot be trusted | Count all steps once, and say "New farm" |
| 8 | "Certified" plans, and a profit built on unsourced costs **[R]** | Overstates certainty | R8, R11 |
| 9 | Season details vanish on reload **[R]** | Home looks broken | R3 |
| 10 | Not knowing the water source shows as "Rain-fed" **[C]** | States something the farmer did not say | Show "Not set" |
| 11 | Listen reads button names **[C]** | Confusing for people who rely on it | R31 |

### Nice-to-Haves

| # | Suggestion | Rationale |
|---|------------|-----------|
| 1 | Show the plan's date and the answers behind it | Makes an old plan obvious |
| 2 | Offer undo for a few seconds after deleting a farm | Kinder than a warning alone |
| 3 | Show crop names, not ids such as `sweet_potato`, in farm details | Reads as unfinished |
| 4 | Let the farmer mark a season as planted or skipped | Keeps the plan useful after week one |

### Interaction Consistency Check

- Deleting uses the app's own dialog on two pages and the browser's plain box in the map page (`FarmMapPage.tsx:264`).
- Escape closes the confirm box, but not Settings or the switcher.
- Settings exists as a sheet and as a page, with different wording.
- Loading and saving messages are consistent across setup.
- "Soil rest / cover period" is used consistently and explained.

### Verdict Details

- Discoverability: **PASS**. Four clear sections and strong main buttons.
- Flow Completeness: **CONCERNS**. Changing answers and adding a farm end wrongly.
- Error Recovery: **CONCERNS**. Several messages give advice that cannot work.
- Feedback & Status: **CONCERNS**. Success is shown for things that did not happen.
- Consistency: **CONCERNS**. Dialogs and step counts differ.

---

## 3. Frontend Engineer

**Verdict**: NEEDS REWORK

The build is strict and clean, and components are readable. The weak point is state: one large component decides which stored copy of the plan to trust, and gets it wrong.

### Files Reviewed

| File | Frontend Role | Risk |
|------|--------------|------|
| `App.tsx` (1,171 lines) | All state, navigation and loading | High |
| `storage.ts` | Browser storage and old key names | High: C1 |
| `DashboardPage.tsx` (594) | Home, weather and speech | High: C3 |
| `MarketPage.tsx` (321) | Prices and profit | High: C5 |
| `RotationPage.tsx` (408), `FarmPage.tsx` (376), `CropsPage.tsx` (364) | Plan, questions, crops | Medium |
| `FarmMapPage.tsx` (494) | Leaflet map | Medium: untyped |
| `types.ts` (23), `api.ts` (14) | Types and requests | Medium |

### Critical Issues (Must Fix)

| # | Issue | File(s) | Why It Breaks | Code Fix |
|---|-------|---------|---------------|----------|
| C1 | Another farm's plan is loaded **[R]** | `storage.ts:96-104`, `App.tsx:660` | With an id but no match, the code falls through to the shared key. `openPlan` treats that as this farm's plan and skips `/generate` | `if (sessionId) return byId ?? null;` and check the report's own `sessionId` |
| C2 | Edits never regenerate **[R]** | `App.tsx:351`, `:660` | `updateProfile` clears React state but not storage. The server correctly answers 404, then the error branch uploads the old copy | Compare `rotation.profileUpdatedAt` with `saved.updatedAt`, and generate when they differ |
| C3 | `rotation?.options?.[0]` used as "the plan" **[R]** | `DashboardPage.tsx:256` | The choice is stored under a key only RotationPage reads | One `selectChosenPlan(rotation, id)` helper used by every page |
| C4 | Grid grows to its content **[R]** | `wide.css:25-26` | A default grid column cannot be narrower than its content, and the parent hides the rest | `minmax(0,1fr)` |
| C10 | `search.includes('reset')` at load **[R]** | `App.tsx:45` | Matches part of any word | Delete it |
| C11 | `<div role="button">` with no key handler **[R]** | `App.tsx:856` | A role does not add behaviour | Use `<button>` and one dialog component |
| C12 | `expectedHarvestMonth \|\| new Date().getMonth()+1` **[R]** | `FarmPage.tsx:209` | A guess is saved as if the farmer gave it | Keep it empty, show the field and validate it |

### Recommendations

| # | Issue | File(s) | Why | Fix |
|---|-------|---------|-----|-----|
| 1 | One component owns about 30 state values **[M]** | `App.tsx` | Any change can affect any screen | `useFarmSession`, `usePlan`, `useNavigation` (R19) |
| 2 | State is set while rendering, inside a hidden "Section test hook" **[C]** | `App.tsx:828` | Not allowed in React. It exists only so a text-matching test passes | Delete it and the matching test |
| 3 | Climate and crop requests share one counter **[C]** | `App.tsx:278`, `:291` | Starting one discards the other's result and can leave its loading flag on | One counter each, or `AbortController` |
| 4 | `profileReady` uses the profile cached at first load **[C]** | `App.tsx:167` | It can belong to another farm | Use the active farm's profile |
| 5 | Editing a farm fetches crops with old soil and water values **[C]** | `App.tsx` farm details `onEdit` | State has not updated yet | Pass the new values in |
| 6 | Views have no address **[R]** | `App.tsx` | Back and sharing do not work | R6 |
| 7 | A price's unit is ignored **[C]** | `MarketPage.tsx:234` | A bag price becomes a per-kg price | R10 |
| 8 | Season data is not stored **[R]** | `App.tsx` | Home differs after a reload | R3 |
| 9 | The weather table has gaps **[R]** | `DashboardPage.tsx:59` | Showers and missing codes fall into the wrong group | R1 |
| 10 | Search runs after the list is cut to 30 **[R]** | `CropsPage.tsx:69` | Other crops cannot be found | R5 |
| 11 | One 429 KB script **[M]** | `vite.config.ts` | Every page is loaded up front | R26 |
| 12 | Requests wait up to 190 s **[C]** | `api.ts` | The screen looks frozen | 20 s by default, longer only for climate |

### Nice-to-Haves

| # | Suggestion | Rationale |
|---|------------|-----------|
| 1 | Share the session-token helper that exists in three files | One place to change |
| 2 | Share the language choice, which is copied in several places | Same |
| 3 | Remove the internal-state path in `SettingsPage` | It is never used |
| 4 | Remove `AccessibilityBar.tsx` | Only a test reads it |
| 5 | Add ESLint with the React hooks rules | Catches items 2 to 5 |

### Render Path Analysis

- Any `App` state change re-renders the header, current page and dialogs. Pages are switched by condition, so only one page is mounted, which keeps the cost low.
- Typing in crop search re-renders up to 30 tiles. That is acceptable.
- The larger risk is order, not speed. On opening a plan, `openPlan` shows the local copy first and then replaces it, so a wrong plan appears even when the server later answers correctly.
- Effects start on `activeFarmId` and `view`. Changing farm during a request relies on the shared counter in item 3.

### Type Safety Assessment

Strict TypeScript passes. The gaps are at the edges. Server answers are cast with `api<T>()` and never checked. `RotationReport` lacks fields the server sends, so pages use `as unknown as {isAlternative}`. There are 14 `any` uses, mostly for Leaflet, which could use `@types/leaflet`. Values read from `localStorage` are trusted, so an old saved shape can break a page after an update.

### Verdict Details

- Component Architecture: **CONCERNS**. Pages are fine, `App.tsx` is not.
- State Management: **CONCERNS**. Causes C1, C2 and C3.
- Type Safety: **CONCERNS**. Good inside, unchecked at the edges.
- Rendering Performance: **PASS**.
- Bundle Impact: **CONCERNS**. One file with no splitting.

---

## 4. Backend Engineer

**Verdict**: NEEDS REWORK

The calculations are well structured, and outside services are called with timeouts and limited retries. Storage and the "rehydrate" addresses are the weak parts. "Rehydrate" here means the browser sending its saved copy back to the server.

### Files Reviewed

| File | Backend Role | Risk |
|------|-------------|------|
| `main.py` (645 lines) | All addresses, static files | High |
| `rotation.py` (702) | Plan generation, saving, PDF | High: C7 |
| `farm_monitor.py` (322) | Mapped farms and summary | High: C3, C9 |
| `farm_profile.py` (340) | Farm answers | High: C13 |
| `climate.py` (415), `services.py` (143) | NASA data, search, cache | Medium |
| `crops.py` (273) | Catalogue and scoring | Medium |
| `khaya.py` (167), `config.py` (92) | Voice, translation, settings | High: C14, C15 |
| `market_data.py` (190), `finance.py` (51), `satellite_data.py` (153) | Prices, income, satellite status | Low to medium |

### Critical Issues (Must Fix)

| # | Issue | File(s) | Failure Mode | Code Fix |
|---|-------|---------|-------------|----------|
| C3 | Farm summary uses `report['options'][0]` **[R]** | `farm_monitor.py:259` | Summary of a rejected plan | Store and use `chosen_option_id` |
| C6 | Databases in `/tmp` **[R]** | all storage modules | Lost on restart, and different on each server | Hosted database |
| C7 | The saved timestamp is the wrong one **[R]** | `rotation.py:628`, `:643` | Answers 200, then 404 or 422 later | Look up the profile, store its `updatedAt`, and refuse if there is none |
| C9 | `remove_farm` deletes one row **[R]** | `farm_monitor.py:206` | Profile still returned with 200 | Delete all three records in one transaction |
| C13 | No checks on restored data **[R]** | `rotation.py:628`, `farm_profile.py` | 3 MB stored under a false id. `except Exception: parsed_profile = profile` keeps invalid data | Pydantic model, UUID type and size cap |
| C14 | Paid service open, cap kept in `/tmp` **[C]** | `khaya.py` | The cap restarts with each server | Shared counter, visitor limit, allowed sites |
| C15 | Key name mismatch **[R]** | `config.py:41`, `.env.example:11` | Key looks set but is empty | One name everywhere |

### Recommendations

| # | Issue | File(s) | Why | Fix |
|---|-------|---------|-----|-----|
| 1 | Connections are never closed **[C]** | all `_db()` helpers | Python's `with` on a connection only commits | `contextlib.closing` in one helper (R15) |
| 2 | Tables are created and changed on every request **[C]** | `farm_monitor.py:29` | Extra work and lock risk | Run once at start |
| 3 | A global lock is held during network calls **[C]** | `climate.py:303` | One slow NASA reply delays everyone | R16 |
| 4 | Database calls block async handlers **[C]** | `main.py` | Other requests wait | Use plain `def` handlers |
| 5 | Farm list opens the profile database once per farm **[C]** | `farm_monitor.py:132` | Slower with each farm | One query |
| 6 | Caches never shrink **[C]** | `services.py`, `khaya.py` | Fills the disk on a long-running server | Delete expired rows on write |
| 7 | Any site may call the API **[R]** | `main.py:25` | Others can use your services | R12 |
| 8 | `RedirectResponse` not imported **[C]** | `main.py:78` | Server error on that path | R17 |
| 9 | Two addresses defined twice **[C]** | `main.py:288`, `:295`, `:360`, `:367` | Edits to the second copy do nothing | R18 |
| 10 | Last-resort plan ignores exclusions and mentions millet, which is not in the catalogue **[R]** | `rotation.py:420` | Breaks a promise to the caller | R9 |
| 11 | No logging **[C]** | all | Failures leave no trace | R14 |
| 12 | Internal path and API docs are public **[R]** | `khaya.py:164` | Helps an attacker | R13 |
| 13 | `assert` checks the crop catalogue **[C]** | `crops.py` | Skipped when Python runs optimised | Raise an error |
| 14 | Scores cluster at the top **[M]** | `crops.py` | Only 3 different values in the top 30 for Tamale | R4 |

### Nice-to-Haves

| # | Suggestion | Rationale |
|---|------------|-----------|
| 1 | Clear about 30 pyflakes notes | Unused imports and pointless f-strings hide real ones |
| 2 | Send the session id in a header, not the address | Addresses end up in logs. The id is the only key to a farm |
| 3 | Import tidy-up in the middle of `main.py` | Easier to follow |

### Error Path Analysis

| Origin | What happens | What the farmer sees | Judgement |
|--------|--------------|----------------------|-----------|
| NASA fails or is slow | One retry, then a clear failure | "Could not load", with retry | Good. No invented data |
| Open-Meteo fails | One retry, then 503 | Weather error on the card | Good |
| Market file fails | Empty list with status "unavailable" | Built-in prices with a warning | Poor (C5) |
| Profile or farm missing | 404 or 422 with internal words | "Select your crops again in Stage 3" | Poor. No "Stage 3" appears on screen |
| Restored data is invalid | Exception swallowed, raw data stored | Success | Lost error (C13) |
| Restored plan cannot be read | No error on writing | "Generate your plan first" later | Lost error (C7) |
| Khaya key missing | 503 | Message with the wrong key name | Misleading (C15) |
| Settings cannot load | `except Exception: pass` | Nothing | Lost error |

### Resource Lifecycle Audit

| Resource | Allocated In | Cleaned Up In | Error Path Cleanup | Risk |
|----------|-------------|---------------|-------------------|------|
| SQLite connections | every `_db()` and cache call | Garbage collection only | None | Medium |
| HTTP clients | `services`, `climate`, `khaya` | `async with` | Yes | Low |
| Climate lock | `climate.py:303` | `async with` | Yes, but held during waiting | Medium |
| Speech files | `khaya.py` | Never removed. Writes are atomic | Temporary file handled | Low on Vercel, medium elsewhere |
| Cache rows | `services.write_cache` | Never removed | n/a | Medium |
| PDF buffer | `rotation.py` | End of request | Yes | Low |

### Verdict Details

- Error Handling: **CONCERNS**. Good for outside services, poor for the app's own data.
- Concurrency Safety: **CONCERNS**. Safe but slow under a global lock.
- Resource Management: **CONCERNS**. Connections and caches.
- API Correctness: **CONCERNS**. Restore succeeds without working.
- File System Safety: **PASS**. No user-controlled paths, and atomic speech writes.

---

## 5. Structural Engineer

**Verdict**: APPROVE WITH CHANGES

The overall shape is sound: separate modules for climate, crops, rotation, profile and prices, with a thin web layer. The key structural fault is that the most important record, the plan, has several owners.

### Files Reviewed

| File | Structural Role | Layer | Risk |
|------|----------------|-------|------|
| `backend/main.py` | Entry point | Web | Medium |
| `climate`, `crops`, `rotation`, `finance` | Domain rules | Domain | Low |
| `farm_profile`, `farm_monitor` | Farm records | Storage and domain | High |
| `services`, `khaya`, `market_data`, `satellite_data` | Outside services | Integration | Medium |
| `web/src/App.tsx` | Coordinates everything | UI | High |
| `web/src/storage.ts` | Browser copies | UI storage | High |
| `frontend/` | Previous app | Legacy | Medium |

### Critical Issues (Must Fix)

| # | Issue | Files Involved | Structural Impact | Fix |
|---|-------|---------------|-------------------|-----|
| C1 | The plan is held in React state, a per-farm key, a shared key and a server table **[R]** | `storage.ts`, `App.tsx`, `rotation.py` | No rule says which copy is right | Server owns it. The browser copy is valid only for the same farm and profile version |
| C3 | The choice lives outside the plan **[R]** | `RotationPage`, `DashboardPage`, `farm_monitor.py` | Three parts each decide what "the plan" means | Make the choice a field of the plan |

### Recommendations

| # | Issue | Why | Fix |
|---|-------|-----|-----|
| 1 | `App.tsx` coordinates and does the work **[M]** | Every feature changes the same file | R19 |
| 2 | Each backend module opens its own database **[C]** | Moving to a hosted database means changing all of them | One `storage.py` first, then move |
| 3 | `rotation.py` mixes rules, storage and PDF layout **[C]** | A PDF change risks the planner | Split into `planner`, `plan_store` and `plan_pdf` |
| 4 | Facts live in the wrong layer: prices, yields and costs are in a React page **[C]** | They cannot be checked, updated or reused | Move to a server data file with source and date per row |
| 5 | The old frontend remains as a fallback **[C]** | Two apps answer to one set of addresses | R20 |
| 6 | Mapped farms and farm profiles are separate records for one thing **[C]** | Causes the partial delete (C9) | One farm record with optional boundary |

### Nice-to-Haves

| # | Suggestion | Rationale |
|---|------------|-----------|
| 1 | Generate TypeScript types from the API schema | FastAPI already publishes it |
| 2 | Group `main.py` into routers | Would have made the duplicate addresses obvious |

### Dependency Map

```
Browser
  App.tsx (state, navigation, loading)
    |-- pages/*  ----> storage.ts ----> localStorage   (plan copies 1 and 2)
    |-- MarketPage (built-in prices, yields, costs)    <-- facts in the UI layer
    `-- api.ts
          |
FastAPI   main.py
    |-- rotation ----> crops, climate, farm_profile
    |       `--------> SQLite in /tmp                  (plan copy 3)
    |-- farm_monitor > farm_profile, rotation
    |       `--------> SQLite in /tmp
    |-- climate -----> services --> NASA POWER
    |-- market_data -> MoFA file
    `-- khaya -------> Khaya AI
```

Dependencies point the right way and no import cycle was found. The concern is the three plan copies.

### Boundary Crossing Analysis

| Crossing | From -> To | Clean? | Notes |
|----------|-----------|--------|-------|
| UI to API | `api.ts` -> `main.py` | Mostly | One wrapper, but answers are not checked |
| UI to storage | pages -> `localStorage` | No | RotationPage uses its own keys, outside `storage.ts` |
| Browser copy to server | `rehydrate` addresses | No | Unchecked data enters as truth (C13) |
| Web to domain | `main.py` -> modules | Yes | Thin handlers |
| Domain to outside | `climate` -> `services` | Yes | Limits and sources are kept |
| Tests to source | `tests/` -> `.tsx` text | No | Tests depend on wording, not behaviour |

### Verdict Details

- Dependency Direction: **PASS**.
- Module Coupling: **CONCERNS**. Shared plan state.
- Cohesion: **CONCERNS**. `App.tsx` and `rotation.py` do several jobs.
- Layer Boundaries: **CONCERNS**. Price facts in the UI.
- Change Propagation: **CONCERNS**. A plan change touches five files.

---

## 6. Repo Maintainer

**Verdict**: APPROVE WITH CHANGES

The repo is easy to enter: clear folders, plenty of documentation and green checks. It also carries leftovers from a rename (CropWise to Agronex) and a rewrite (plain JavaScript to React).

### Files Reviewed

| File | Convention Status | Risk |
|------|------------------|------|
| `web/src/pages`, `components` | Consistent PascalCase and placement | Low |
| `backend/*.py` | Consistent snake_case, compact style | Low |
| `frontend/` | Old app, still shipped | Medium |
| `tests/` | Clear names, but many match source text | High |
| `docs/` (1,943 lines) | Detailed, partly out of date | Medium |
| `README.md`, `web/README.md` | Out of date | Medium |
| `Landing page.html`, `web/public/landing.html` | Same 1.19 MB file twice | Medium |
| `.github/workflows/ci.yml` | Runs tests and build, no lint | Medium |

### Critical Issues (Must Fix)

None. The problems here slow work down but do not break the app.

### Recommendations

| # | Issue | Why | Fix |
|---|-------|-----|-----|
| 1 | Seven or more test files check for words in source **[C]** | They pass while the app is wrong, and they forced the hidden "test hook" into `App.tsx:828` | R23 |
| 2 | The old `frontend/` still ships, with three test files **[C]** | Two apps to maintain | R20 |
| 3 | README is wrong in several places **[R]** | First impression for judges and helpers | R22 |
| 4 | The same large files are stored twice **[M]** | Copies drift apart | Keep the `web/public` copies |
| 5 | Names mix Agronex, cropwise and `x_Agronex_session` **[C]** | This mixture caused C15 | Write down the rule: `AGRONEX_` for settings, `agronex.` for storage keys, with old names read only in a migration |
| 6 | No lint for either language **[C]** | pyflakes finds about 30 items and React hook mistakes go unseen | Add Ruff and ESLint to CI |
| 7 | Duplicate addresses and imports in `main.py` **[C]** | Dead code | R18 |
| 8 | About 117 class names in `styles.css` have no match in the components **[M]** | A text search, so check each before deleting | R21 |
| 9 | CI uses `npm install`, and Python differs from the local setting (3.11 and 3.12) **[C]** | Builds can differ | R24 |

### Nice-to-Haves

| # | Suggestion | Rationale |
|---|------------|-----------|
| 1 | Add a short `CLAUDE.md` with commands, rules and the design guide link | Helps every future contributor and assistant |
| 2 | Move `PROJECT_HANDOFF` to an archive | It describes an earlier state |
| 3 | Move build tools to `devDependencies` | Shows what actually ships |
| 4 | Remove `ga.json` or offer the language | 30 texts that nobody can select |
| 5 | Remove the 171 unused English texts | Over half the language file |

### Convention Compliance Checklist

| Convention | Status | Notes |
|-----------|--------|-------|
| File placement | Pass | Pages, components and backend modules are where expected |
| Naming conventions | Concerns | Two product names in code, keys and scripts |
| Barrel exports | n/a | The repo imports files directly, which is fine at this size |
| Import ordering | Concerns | No rule, and imports appear mid-file in `main.py` |
| Type imports separated | Mostly | Not enforced |
| Path aliases used | n/a | None defined, and relative paths are short |
| No dead code left | Fail | `frontend/`, `AccessibilityBar.tsx`, duplicate addresses, unused styles |
| Structured logging | Fail | No logging at all |
| No lint suppressions | Pass | None needed, as no linter runs |
| CLAUDE.md present | No | Rules are in `docs/CROPWISE_DESIGN_GUIDE.md` |

### Reuse Opportunities

- `ConfirmModal` can replace the browser confirm box in `FarmMapPage.tsx:264`.
- One dialog can serve the switcher, Settings and confirm.
- One session-token helper can replace three copies.
- One database helper can replace the `_db()` versions.
- The strict profile model used on normal saving can check restored profiles too.

### Verdict Details

- File Organization: **PASS**.
- Naming Consistency: **CONCERNS**.
- Import Hygiene: **CONCERNS**.
- Code Reuse: **CONCERNS**.
- Lint Compliance: **CONCERNS**. No linter exists.

---

## 7. Production Readiness

**Verdict**: NEEDS REWORK

This is a good demo deployment and not yet a safe service for real farmers. It keeps their data in temporary storage, and nobody would be told when it fails.

### Files Reviewed

| File | Production Role | Risk |
|------|----------------|------|
| `backend/main.py`, `config.py` | Entry point and settings | High |
| `farm_profile.py`, `farm_monitor.py`, `rotation.py` | Farmer data | High |
| `climate.py`, `services.py`, `khaya.py`, `market_data.py` | Outside services | Medium |
| `service-worker.js`, `manifest.webmanifest` | Offline use and install | High |
| `web/src/App.tsx`, `storage.ts` | Recovery in the browser | High |
| `ci.yml`, `requirements.txt` | Release process | Medium |

### Critical Issues (Must Fix)

| # | Issue | File(s) | Production Failure Mode | Fix |
|---|-------|---------|------------------------|-----|
| C1 | A second farm saves the wrong plan to the server **[R]** | `App.tsx:660` | Wrong data spreads to the server copy | Tie plans to farms. Check stored plans, since existing ones may be wrong |
| C5 | Built-in prices stand in for a dead feed **[R]** | `MarketPage.tsx:30` | The feed can fail forever without anyone noticing | Report the failure, and remove or label the figures |
| C6 | Temporary databases **[R]** | all storage | Farms lost, and two servers may disagree | Hosted database |
| C7 | Recovery does not recover **[R]** | `rotation.py:628` | PDF, swap and income fail after each restart | Store the right timestamp, and test |
| C8 | Untrue privacy text **[R]** | Settings, FarmPage | Legal and trust risk | Correct it, and add a short privacy page |
| C9 | Deletion is partial **[R]** | `farm_monitor.py:206` | Personal data kept after a request | Delete everywhere |
| C10 | A link can wipe data **[R]** | `App.tsx:45` | One campaign link can wipe many users | Remove |
| C13 | Unlimited unchecked writes **[R]** | restore addresses | Storage filled by a script | Validate and cap |
| C14 | Open paid service **[C]** | `khaya.py` | Quota used up by others | Limits in shared storage |
| C15 | Key name mismatch **[R]** | `.env.example` | Voice is off in production while settings look right | Rename, and report "voice configured" at start |

### Recommendations

| # | Issue | Why | Fix |
|---|-------|-----|-----|
| 1 | No logs or error reports **[C]** | You would learn of failures from farmers | R14, and a free error tracker |
| 2 | Offline use fails after one visit **[R]** | Weak signal is normal for these users | R2 |
| 3 | No health address that checks storage and services **[C]** | A broken deployment looks healthy | `/api/health` with database, NASA and voice status |
| 4 | No browser tests before release **[C]** | C1 to C4 all reached production | R23 |
| 5 | Loose versions **[C]** | A new release can break a deployment without a code change | R24 |
| 6 | Greeting recordings missing in production **[R]** | Works in development only | R32 |
| 7 | API open to every site, docs public **[R]** | More exposure than needed | R12, R13 |
| 8 | "Certified" and unsourced profit wording **[C]** | Claims you would have to defend | R8, R11 |

### Nice-to-Haves

| # | Suggestion | Rationale |
|---|------------|-----------|
| 1 | Delete farms untouched for 12 months | Keeps less personal data |
| 2 | Let farmers download their farm data | Useful backup, and good practice |
| 3 | Write one page on how to roll back a release | Calm when something breaks |

### Failure Mode Analysis

| Scenario | What Fails | User Impact | Recovery | Handled? |
|----------|-----------|-------------|----------|----------|
| Server restarts | Farms, profiles and plans on the server | Farm list empty, PDF fails | Partial, from the browser | No (C6, C7) |
| Two servers at once | Each has its own database | Farm appears and disappears | None | No |
| NASA is down | Climate step | Clear error and retry | Cached areas still work | Yes |
| Weather is down | Weather card | Card shows an error | Retry button | Yes |
| MoFA price file is down (now) | Prices | Built-in figures | None | Poorly (C5) |
| Khaya is down or has no key | Voice | Browser voice or message | Automatic | Mostly |
| Phone goes offline | Whole app after a single visit | Browser error page | Visit again online | No (R2) |
| Browser storage cleared | All links to farms | Farms cannot be reached | None, as there are no accounts | No |
| Release goes wrong | New code | Depends | Vercel can restore an earlier release. No data migrations to undo | Yes |

### Environment Checklist

| Concern | Dev | Prod | Gap? |
|---------|-----|------|------|
| File paths | Permanent data folder | `/tmp`, temporary | **Yes** (C6) |
| Network | Local address | Vercel domain, any site allowed | Yes (R12) |
| Permissions | Normal disk | Only `/tmp` can be written | Handled |
| Config | Windows ignores letter case in names | Linux does not | **Yes** (C15) |
| Build output | Vite serves `/audio` | FastAPI does not | Yes (R32) |
| Satellite data | Optional keys | Reports `needs_credentials` | Yes: README implies it is live |
| Python version | 3.12 locally | 3.11 in CI | Small |

### Verdict Details

- E2E Flow: **CONCERNS**. The first farm works, the second does not.
- Error Recovery: **CONCERNS**. Recovery exists but fails.
- Data Integrity: **CONCERNS**. Loss, wrong plan and partial deletion.
- Environment Parity: **CONCERNS**. Storage and key names differ.
- Observability: **CONCERNS**. None.

---

## 8. DX Engineer

**Verdict**: APPROVE WITH CHANGES

The app builds and tests quickly, and the guides show real care. Someone following the README on Linux or macOS, however, is stopped at the first command.

### Files Reviewed

| File | DX Role | Risk |
|------|---------|------|
| `README.md`, `web/README.md` | First steps | High |
| `.env.example`, `config.py` | Settings | High |
| `cropwise.sh` | Start script | Medium |
| `docs/*.md` | Guides | Medium |
| `tests/`, `ci.yml` | Feedback on changes | Medium |
| Error texts in `backend/*.py` | Messages for farmers and developers | Medium |

### Critical Issues (Must Fix)

| # | Issue | Impact on Developer | Fix |
|---|-------|-------------------|-----|
| C5 | The project says prices are official, but offers no way to check them **[R]** | Contributors repeat a claim nobody can confirm | Keep the source file, or a link and date per row, with the data |
| C15 | Copying `.env.example` as told gives a key that is ignored **[R]** | Hours lost, because the error repeats the wrong name | Rename to `AGRONEX_…`, and warn at start about near-miss names |

### Recommendations

| # | Issue | Why | Fix |
|---|-------|-----|-----|
| 1 | `./Agronex.sh` does not exist. The file is `cropwise.sh` **[R]** | First command fails | R22 |
| 2 | README shows 3 missing images and lists Recharts and Windows `.bat` files that are absent **[R]** | Erodes trust | R22 |
| 3 | Error texts use internal words such as "Stage 3" and ".env" **[R]** | Farmers cannot act on them | See the table below |
| 4 | Tests fail when wording changes, not when behaviour breaks **[C]** | Discourages improving text | R23 |
| 5 | No single command to start both parts and check them **[C]** | Each person invents a routine | Add `dev`, `test` and `check` commands |
| 6 | Failures leave no log **[C]** | Debugging starts from nothing | R14 |
| 7 | The price guide tells people to use a button that no longer exists **[R]** | Dead end | Update the guide |
| 8 | Adding a text needs several files and nothing checks unused ones **[M]** | 171 unused, 12 missing | Extend the translation check to used keys (R7) |

### Nice-to-Haves

| # | Suggestion | Rationale |
|---|------------|-----------|
| 1 | Add sample farm data that loads with one command | Faster testing of two-farm cases |
| 2 | List the needed outside services and which are optional | Settings become clear |
| 3 | Add a pull request template with a phone screenshot | Would have shown C4 |

### Error Message Audit

| Error Scenario | Current Message | What the Reader Needs | Suggested Message |
|---------------|----------------|---------------------|-------------------|
| Plan missing after a restart | "No saved plan. Generate your plan first." | What to press | "We need to load your plan again. Tap Reload plan." |
| Session missing | "No saved farm session found. Please select your crops again in Stage 3." | Plain words and a way there | "We could not find this farm on our server. Tap here to save it again." |
| No current plan | "No current saved rotation plan. Generate one from Stage 5." | Why | "Your answers changed after this plan was made. Tap Update my plan." |
| Farm list fails | "No farms added yet" | The truth | "We could not load your farms. Check your connection and try again." |
| Voice not set up (farmer) | Message naming `.env` and a key | Nothing technical | "This voice is not available right now." |
| Voice not set up (developer) | The wrong key name | The right name and file | "AGRONEX_KHAYA_SUBSCRIPTION_KEY is empty. Set it in .env or in Vercel." |
| Crop not found | 'Choose "All" to see every option' | Whether it exists | "Cassava is not in our list yet." |

### Developer Journey

- **First use:** clone, follow README, fail at `./Agronex.sh`, find `cropwise.sh`. Setup then works. Voice does not, because of C15.
- **Daily use:** the build is fast and the tests take 13 seconds, which is excellent. There is no lint, and a green result says little about the screens.
- **Power use:** changing the planner is pleasant because it is plain Python with tests. Changing screens is risky because `App.tsx` holds everything and five stylesheets overlap.

### Verdict Details

- Error Quality: **CONCERNS**.
- Defaults & Config: **CONCERNS**. Most works with no settings, except voice.
- Keyboard Experience: **CONCERNS**. See C11. The start script itself is fine.
- Discoverability: **CONCERNS**. Many guides, some out of date.
- Workflow Integration: **PASS**. Fast tests, and CI on every change.

---

## 9. Performance Engineer

**Verdict**: APPROVE WITH CHANGES

The app is fast once loaded. The cost is in the first visit, repeat visits and slow outside services, which matters on mobile data.

### Files Reviewed

| File | Performance Role | Risk |
|------|-----------------|------|
| Built JavaScript and CSS | First load | Medium |
| `landing.html` | First page | High |
| `service-worker.js` | Repeat visits | Medium |
| `climate.py`, `services.py`, `market_data.py` | Slow outside calls | Medium |
| All `_db()` helpers | Work per request | Medium |
| `DashboardPage`, `CropsPage`, `FarmMapPage` | Listeners and rendering | Low |

### Critical Issues (Must Fix)

None. Nothing measured makes the app unusable.

### Recommendations

| # | Issue | File(s) | Why | Fix |
|---|-------|---------|-----|-----|
| 1 | The landing page is 1.19 MB in one file **[M]** | `landing.html` | Images inside HTML cannot be cached or loaded later | Separate compressed images (R26) |
| 2 | One 429 KB script, 134 KB compressed **[M]** | `vite.config.ts` | Map, Market and Plan load for everyone | Load pages on demand (R26) |
| 3 | Built files are rechecked on every visit **[M]** | static settings | Extra round trips on slow networks | R25 |
| 4 | Market prices took 7.4 s on a new server and returned nothing **[M]** | `market_data.py` | A long wait for no result | Fetch weekly in the background and remember failures |
| 5 | Climate requests wait in one line **[C]** | `climate.py:303` | At a demo with 10 people, the last waits for nine others | R16 |
| 6 | Database setup on every request, and connections left open **[C]** | `_db()` helpers | Repeated work and growing handles | R15 |
| 7 | Old built files pile up in the phone's cache **[C]** | `service-worker.js` | Uses storage on small phones | Delete files not in the current build |
| 8 | Setup screens load a 1600 px photo from Unsplash and fonts from Google **[C]** | `styles.css` | Extra servers before the first screen settles | Host both, and use a small photo on phones |

### Nice-to-Haves

| # | Suggestion | Rationale |
|---|------------|-----------|
| 1 | Send `/api/crops` (31 KB) only on the crops step | It is fetched at every start |
| 2 | Ask for all crop prices in one request | The income panel sends one per crop |
| 3 | Serve smaller crop photos on phones | The folder is 1.7 MB, though loaded only when seen |

### Resource Budget

The skill's "After Plan" column does not apply, because there is no plan to compare. A target is given instead.

| Resource | Current | Target | Concern? |
|----------|---------|--------|----------|
| Requests per action | 1 to 3. Income sends one per crop | 1 to 2 | Low |
| Event listeners | Few, and cleaned up | Same | No |
| Memory growth per hour, browser | None visible in the code. Not measured over time | Same | No |
| Memory growth, server | Caches and connections grow | Bounded | Medium |
| Climate request | 1.7 s first time, 0.14 s cached | Same | No |
| Plan generation | 0.02 s at most | Same | No |
| JavaScript, compressed | 134 KB | Under 90 KB at first load | Yes |
| CSS, compressed | 21 KB | Under 12 KB | Low |
| Landing page | 1.19 MB | Under 250 KB | Yes |

### Hot Path Analysis

- **Opening the app:** page, script, styles, crops, farms, weather. The script is the largest cost, and it is needed before anything appears.
- **Opening a plan:** local copy first, then up to three requests. It feels instant, though the local copy can be wrong (C1).
- **First climate request for an area:** two NASA requests in a row. Running them together should save time, because neither needs the other.
- **Typing in search:** filters 30 items, so no delay is needed.
- **Leaving Home open:** no constant polling was found.

### Verdict Details

- Memory Management: **PASS** in the browser. Server caches need a limit.
- Network Efficiency: **CONCERNS**. Caching and the price feed.
- I/O Patterns: **CONCERNS**. Setup per request.
- Startup Impact: **CONCERNS**. Landing page and single script.
- Long-Session Stability: **PASS**, from code reading.

---

## 10. Accessibility Engineer

**Verdict**: APPROVE WITH CHANGES

This is better than most projects at this stage: a skip link, large text, high contrast, reduced motion, visible focus and only one failing automated rule. Automated scans cannot find the main problem, which is the dialogs.

### Files Reviewed

| File | A11y Role | Risk |
|------|-----------|------|
| `App.tsx` | Header, switcher, focus between steps | High |
| `SettingsSheet.tsx`, `ConfirmModal.tsx` | Dialogs | High |
| `MarketPage.tsx` | Table and form | High on phones |
| `FarmMapPage.tsx` | Map pins | High |
| `WeatherStrip.tsx`, `CropsPage.tsx` | Tabs and labels | Medium |
| `SeasonRibbon.tsx` | Chart | Low: has a text label |
| `Onboarding.tsx`, `LanguageGate.tsx` | First contact | Low |

### Critical Issues (Must Fix)

| # | Issue | WCAG Criterion | File(s) | Impact | Fix |
|---|-------|---------------|---------|--------|-----|
| C4 | Content lost on narrow screens **[R]** | 1.4.10 Reflow | `wide.css:25-26` | Also affects people who zoom in on a laptop | `minmax(0,1fr)` |
| C11 | Switcher rows ignore Enter and Space, and dialogs do not manage focus **[R]** | 2.1.1 Keyboard, 2.4.3 Focus Order | `App.tsx:856`, `SettingsSheet.tsx`, `ConfirmModal.tsx` | Keyboard users cannot switch farms there, and screen-reader users may not know a dialog opened | Real buttons, focus moved in and kept in, Escape closes, focus returns |

### Recommendations

| # | Issue | WCAG Criterion | Fix |
|---|-------|---------------|-----|
| 1 | Spoken label differs from the visible text on 7 forecast days and two Listen buttons **[M]** | 2.5.3 Label in Name | R28 |
| 2 | Map pins can only be dragged **[C]** | 2.1.1, 2.5.7 Dragging Movements | R29 |
| 3 | Tab roles without panels or arrow keys on crops and weather **[C]** | 4.1.2 Name, Role, Value | Use plain buttons with `aria-pressed` |
| 4 | 8 to 18 targets per screen under 44 px. Two are under 24 px: the language choice and the photo credit link **[M]** | 2.5.8 Target Size | R27. Spacing exceptions were not checked |
| 5 | Two `main` areas in farm details, and headings out of order in setup **[M]** | 1.3.1 Info and Relationships | One `main`, with `h1` first |
| 6 | Speech starting, stopping or failing is not announced **[C]** | 4.1.3 Status Messages | A polite live region (R31) |
| 7 | English text inside Twi or Ewe pages is not marked as English **[C]** | 3.1.2 Language of Parts | Add `lang="en"` to untranslated text |

### Nice-to-Haves

| # | Suggestion | Rationale |
|---|------------|-----------|
| 1 | Test with TalkBack on a low-cost Android phone | The most likely real setup. Not done here |
| 2 | Raise the 11 texts under 12 px on Home | Outdoor reading |
| 3 | Add a table version of the rain chart | More detail than one label can carry |

### Keyboard Navigation Walkthrough

| Step | Action | Expected Focus | Expected Announcement | Handled? |
|------|--------|---------------|----------------------|----------|
| 1 | Tab on opening | Skip link | "Skip to main content" | Yes |
| 2 | Choose a language with Enter | Next screen's heading | Heading text | Yes |
| 3 | Continue through setup | Heading of each step | Step title | Yes |
| 4 | Choose crops | Crop button | Name and selected state | Yes |
| 5 | Open the farm switcher | First row in the dialog | "Your farms, dialog" | No, focus stays behind |
| 6 | Enter on a farm | Home of that farm | Farm name | No, nothing happens |
| 7 | Escape in the switcher | Back to its button | Button name | No |
| 8 | Open Settings | Close button | "Settings, dialog" | Yes |
| 9 | Escape in Settings | Back to its button | Button name | No |
| 10 | Close Settings by button | Back to its button | Button name | No, focus is lost |
| 11 | Open the reset question | Cancel button | Question text | No, focus stays behind |
| 12 | Escape on that question | Back to its button | Button name | It closes, but focus is not returned |
| 13 | Place a map pin | Pin or button | Position | No |

### ARIA Checklist

| Element | Role | Label | States | Keyboard | Notes |
|---------|------|-------|--------|----------|-------|
| Bottom navigation | `nav` with buttons | Yes | `aria-current` | Yes | Good |
| Farm switcher | Dialog | Yes | `aria-modal` | No | C11 |
| Farm rows | `div role="button"` | Yes | None | No | Use a button |
| Settings | Dialog | Yes | `aria-modal` | Tab stays inside, no Escape | C11 |
| Confirm | Dialog | Yes | `aria-modal` | Escape only | C11 |
| Forecast days | `tab` | Differs from the text | `aria-selected` | No arrow keys | R28 |
| Crop filters | `tab` | Yes | `aria-selected` | No arrow keys | Use buttons |
| Rain chart | Image with label | Yes | n/a | n/a | Good |
| Listen | Button | Partly differs | `aria-pressed` | Yes | R28, R31 |
| Map | `application` | Yes | n/a | Pins cannot be moved | R29 |

### Verdict Details

- Screen Reader Compatibility: **CONCERNS**. Good labels, weak dialogs. Not tested with a real reader.
- Keyboard Navigation: **CONCERNS**.
- Focus Management: **CONCERNS**. Good between steps, poor in dialogs.
- Color Contrast: **PASS**. One result of 3.27 on the town name appeared only with the dialog's shade over it, so it is probably a false alarm.
- Motion Sensitivity: **PASS**.

---

## Suggested Order of Work

This order is a suggestion, not part of the lens results.

1. **Make the plan right:** C1, C2, C3, C7 and C12, with browser tests for each.
2. **Quick fixes:** C4, C10, C15, R1 and R17. Each is a few lines.
3. **Make the words true:** C5, C8, C9 and R8. You need to decide what happens to the price figures.
4. **Keep the data:** C6, C13 and C14, with a hosted database.
5. **Open it to everyone:** C11, R2, R7 and R27 to R29.
6. **Clean up:** R19 to R24, once the browser tests are in place.
