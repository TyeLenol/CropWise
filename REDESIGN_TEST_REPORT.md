# CropWise — Premium UI Redesign Test Report

**Date:** November 14, 2026  
**Base:** CropWise Stage 5 (existing backend and crop database)  
**Result:** 79/79 Python tests passed. Additional isolated browser smoke checks passed (with fixtures).

## Core-logic preservation

The original ZIP and redesigned project were SHA-256-compared for all 11 files under `backend/` and `data/` (including the catalog, scoring weights, rotation rules, NASA client, season detection, profile persistence and validation, and plan-generation code). **All 11 files are byte-for-byte identical.** The six existing frontend API handlers and requests are retained; newly added code only adjusts display, navigation, same-tab recovery, and presentation of pre-existing responses.

## Automated tests

- **73 original tests passed**: original location/API, NASA season calculations, crop suitability and selection, farm-profile validation/storage, rotation invariants, swaps, and PDF endpoints.
- **6 new structural tests passed**: shared palette and CSS, five existing stage mounts, revised Stage 4 order and field IDs, preserved NASA/chart/status controls, display-only suitability labels, and preserved Stage 5 controls/endpoints.
- Executed with `python -m pytest -q`: **79 passed**.
- JavaScript files parsed successfully with `node --check`.

## Browser checks (isolated response fixtures only)

| Flow | Desktop | Phone (390px) |
|---|---|---|
| Landing, two location choices, focus search | Passed | Passed |
| Advanced latitude/longitude input and Continue enablement | Passed | Passed |
| Climate metrics and two detected season cards rendered | Passed | Passed |
| Crop cards from backend-scored test profiles; displayed labels | Passed | Passed |
| Stage 4: Today → Conditions → Goals → Review | Passed | Passed |
| Stage 4: Edit goals → Review; save JSON fields unchanged | Passed | Passed |
| Stage 5: six-season timeline and two backend-generated strategies | Passed | Passed |
| Horizontal document overflow | None | None |
| Unhandled JavaScript errors in isolated rendering checks | None | None |

The screenshots under the download links are from **test fixtures**, not live NASA climate results. Fixtures were used only in test harnesses and are **not bundled into the application**. The downloaded production app continues to request real data through `/api/climate`, `/api/suitability`, and the unchanged rotation API.

## Before production / presentation

- On the user's computer, verify real geolocation permissions and town search in Chrome.
- Verify that the NASA POWER API returns actual results and the season detector matches the previous version for the same location.
- Compare one real Stage 3 score and Stage 5 plan to the prior version using identical inputs (backend code is unchanged, so output should match, except for any changed live source data).
- Refresh the actual HTTP-hosted app halfway through Stage 4, and confirm that the real browser and SQLite database retain the answers.
- Check PDF and print presentation with the user's actual long plan.
- Continue scientific validation of crop parameters and perennial suitability separately; visual redesign does not correct existing agronomic assumptions.
