# CropWise Stage 5 — verification report

**Results:** `python -m pytest -q` → **73 passed**. Node syntax checks for `frontend/app.js`, `frontend/farm-profile.js`, and `frontend/rotation.js` passed.

The 58 prior tests remain green (Stage 4's old test asserting there is *no* rotation endpoint was updated to check that the legacy unused POST route is still absent, because Stage 5 now intentionally exposes `GET /api/rotation`). No earlier location/climate/crop algorithms were rewritten.

## New Stage 5 checks

| Check | Result |
|---|---|
| Reject generation before Farm Profile finalized | Pass |
| Cover exactly 6 detected seasons for 3 years in a two-season test region | Pass |
| Include at least once all must-grow crops | Pass |
| Same-family separation, prior crop history protection | Pass |
| Fixed-date deterministic generation | Pass |
| Save and reopen a rotation in SQLite | Pass |
| Cocoa/long-cycle crop rejected from a short annual rotation with explicit error | Pass |
| Respect no-fallow choice, return infeasible instead of inserting fallow | Pass |
| Reject a swap that violates rotation family gap without overwriting saved plan | Pass |
| Accept a valid no-op swap, return updated plan object | Pass |
| Download a valid PDF response for saved plan | Pass |
| Reject changed NASA seasonal definitions vs saved Farm Profile | Pass |
| Warn on unknown botanical family in plot history | Pass |
| Defer planting until after an existing growing crop's estimated harvest month | Pass |
| Return explicit HTTP 503 when NASA is unavailable | Pass |
| Invalidate a previously generated plan when Stage 4 profile changes | Pass |
| Prevent unauthorized/non-shortlisted extra crops in a swap | Pass |

## Browser UI check

A headless Chromium DOM test used an isolated saved Stage 4 profile and rotation generated with **test fixture** climate values, not real API measurements. Verified: saving/restoration handoff, Stage 5 step indicator, 6 visible season cards, 2 distinct strategy choices for the fixture, no JS runtime errors, and no horizontal overflow at a 390px viewport. This was a DOM harness because this environment blocked the browser from navigating to a local HTTP server; it is not a complete browser-network integration test.

The generated sample PDF was rendered to PNG and visually inspected: all tables are readable on one A4 page in the 6-season case; no clipping or layout overlap observed. Longer 8-season scenarios have not been visually examined, though they use table auto pagination.

## Not yet independently verified

- Live NASA POWER access from your own Windows installation, including timeout/caching behavior in the full Stage 5 journey
- Real-world agronomic validation of Stage 3 crop thresholds, diseases, crop-family gaps, nutrition and root rules
- Actual farm crop outcomes or soil disease reduction
- Real market revenue, variety-specific yields, local seed availability or spacing
- Automatic mixed-cropping layout or perennial plantation planning
- Security measures for public multi-user deployment (no authentication in v1)

**Important:** Tests use fake external measurements only inside tests and previews. The shipped production app does **not** use them or show fabricated NASA data on API errors.
