# CropWise: Two-Step Onboarding and Multi-Farm Workspace

## Product outcome

Turn the first-use experience into a short, organized farm setup instead of a dashboard followed by a separate planning wizard:

1. Choose language.
2. See **two** introductory screens.
3. Complete the first named farm’s setup before entering the dashboard.
4. Thereafter, manage multiple named farms from the main app. Each farm has independent location, weather, crops, profile, plan and draft state.

The established eco visual direction and responsive design system remain. Existing backend planning logic, real climate/weather data, local language tooling, saved profile sessions and mapped-farm records are preserved or migrated safely.

## Decisions made

- **Initial access:** a farmer completes first-farm setup before the main dashboard is available. They can close/reload the app and resume the incomplete setup; they are not dropped into an empty dashboard.
- **Onboarding length:** exactly two intro screens after language choice:
  1. What CropWise helps the farmer do.
  2. Display/listening preferences so accessibility is available before farm setup.
- **Required first-farm setup:** farm name and point location/pin, crop selection, field situation, and planning priorities.
- **Short questionnaire:** two profile screens only. Soil and irrigation remain optional refinements, available later from the farm profile.
- **Farm location model:** farmers may create a named **point-location farm** from GPS, town search, manual coordinates or a dropped map pin. Drawing a boundary is optional and can happen later.
- **Weather behavior:** every selected farm receives weather/climate based on that farm’s own stored point/centroid. A 25 km distance label warns that a farm is in a materially different area, but weather is never withheld below that threshold.
- **Multi-farm navigation:** `My Farms` becomes a dedicated workspace with farm cards, a farm detail screen, a switch action and an `Add farm` entry point.
- **Manual-file protection:** do not modify `.figma/README.md`, `.figma/make/mise.toml`, or `.figma/make/site.json`.

## Selected editor changes to include

**Files:** `web/src/components/Onboarding.tsx`, the onboarding styles in `web/src/styles.css`.

Apply these exact selected-instance changes while simplifying onboarding:

- Remove the selected `CloudRain` onboarding-art icon.
- Remove the selected `MapPin` and `CropWise` content from the onboarding art card by deleting that art-card element.
- Remove the resulting selected `ob-art-card` surface.
- Set the single `onboarding-shell` instance to:
  - `background-color: rgba(248, 250, 245, 0.9)`
  - `box-shadow: none`
  - `backdrop-filter: blur(4px)`

The two remaining onboarding screens will not recreate the removed art-card/pin treatment.

## First-run flow

### State model

Replace the current binary `cropwise.onboarded` behavior with explicit persisted setup state:

- `cropwise.intro.completed`: the two intro screens have been acknowledged.
- `cropwise.initial-farm.completed`: the first farm has a finalized profile and is linked to a mapped/point farm.
- `cropwise.setup.draft`: current first-farm or additional-farm setup route, farm ID if one exists, planner session ID and last incomplete substep.

Migration rules:

- If the current local planner session restores a completed `SavedProfile`, mark first-farm setup complete rather than forcing existing users through the new first-run journey.
- If a legacy mapped farm has a completed linked planner, mark setup complete and retain its active farm selection.
- If an existing planner draft is incomplete, resume the relevant new setup substep.
- Never delete or regenerate a legacy planner session as part of migration.

### Flow sequence

1. **LanguageGate** remains first.
2. **Intro screen 1 — Welcome**
   - concise explanation of field-specific weather, crop choices and plans;
   - one Continue action.
3. **Intro screen 2 — Make it yours**
   - larger text, high contrast, reduced motion and spoken guidance controls;
   - then Continue to first-farm setup.
4. **First farm identity and location**
   - farmer names the farm;
   - chooses GPS, town, manual coordinates or an interactive pin;
   - an optional `Draw boundary instead` / `Add boundary later` choice;
   - after valid coordinates, create the point farm and planner session.
5. **Crop selection**
   - reuse the current permanent filters and whole-card crop selection;
   - require two selected crops;
   - create/reuse farm-profile context from the farm coordinates.
6. **Short profile screen 1 — Field today**
   - combine last crop and current field state;
   - conditional controls collect last crop/harvest timing and current crop/expected harvest timing only when applicable;
   - both answers are required because they influence rotation constraints and start timing.
7. **Short profile screen 2 — Planning priorities**
   - collect main goal and rest/cover-crop preference;
   - seed three-year horizon and next detected season by default;
   - retain optional soil/water refinements inside a collapsed “Improve this plan” section; selecting nothing is valid and recorded as unknown.
8. Finalize the profile, generate or load the first plan, set `cropwise.initial-farm.completed`, select the farm as active and route to its dashboard.

The detailed climate screen is not a first-run stop. Its climate request still occurs when profile context is initialized; the farmer can open the full seasons screen later from their dashboard/farm detail.

## Profile and planner changes

**Files:** `web/src/pages/FarmPage.tsx`, `web/src/App.tsx`, `web/src/storage.ts`, `web/src/types.ts`; minimal validation update only if defaults cannot satisfy existing final requirements.

1. Refactor `FarmPage` into a reusable two-screen `FarmProfileQuestionnaire` experience rather than five separate pages:
   - **Field today:** `lastCropState`, conditional `history[0]`, `currentState`, conditional `currentCrop`.
   - **Plan priorities:** `goal`, `fallowPreference`, optional `soil.type` and `water`.
2. Preserve the current model’s required semantics:
   - `lastCropState`, `currentState`, `goal`, `fallowPreference`, `mustGrow`, `horizonYears` and `startSeasonId` remain valid before finalization.
   - `horizonYears` is initialized to `3`.
   - `startSeasonId` is initialized to the next detected season.
   - no fabricated soil or water values; unanswered refinements remain `null`/unknown.
3. Do not remove backend rotation constraints:
   - latest crop/current crop affect sequence rules and start deferral;
   - goal affects plan ranking;
   - fallow preference controls whether rest is allowed/required.
4. Keep autosave behavior, server draft fallback and finalization error handling.
5. Expose profile edit later from each farm detail page; edits use the same questionnaire with existing values and warn/recompute when a saved plan becomes stale.

## Point-farm persistence and backend migration

### Schema migration

**Files:** `backend/farm_monitor.py`, `backend/main.py`.

Extend `mapped_farms` without losing existing polygons:

- Add `latitude REAL`, `longitude REAL` and `has_boundary INTEGER NOT NULL DEFAULT 1`.
- Keep the existing `coordinates` JSON column for polygon points and the existing `hectares` column for backward compatibility.
- On database open:
  - detect missing columns and migrate idempotently;
  - derive `latitude`/`longitude` from every existing polygon’s centroid;
  - mark migrated records `has_boundary=1`;
  - preserve existing planner session IDs and ownership.
- Point farms store:
  - `coordinates: []`;
  - `hectares: 0` internally;
  - `latitude`/`longitude` from the selected point;
  - `has_boundary=0`;
  - public API value `areaHectares: null`.

### API changes

1. Extend `MappedFarmRequest`:
   - `name`;
   - optional polygon `coordinates`;
   - `latitude` and `longitude`;
   - optional `existingPlannerSessionId`.
2. Validate either:
   - valid point coordinates; or
   - a valid polygon whose centroid becomes the point location.
3. Extend mapped-farm public output:
   - `latitude`, `longitude`;
   - `hasBoundary`;
   - nullable `areaHectares`;
   - existing planner/profile status/last crop fields.
4. Add `PATCH /api/mapped-farms/{farm_id}/boundary`:
   - anonymous-session ownership required;
   - validates the polygon with existing self-crossing/area guards;
   - updates boundary, centroid, `has_boundary` and area;
   - does not replace the farm’s planner session.
5. Add `GET /api/mapped-farms/{farm_id}/summary`:
   - anonymous-session ownership required;
   - returns public farm data plus safe farm-profile summary:
     - selected crops;
     - last/current crop summaries;
     - soil/water values when known;
     - profile status and updated timestamp;
     - plan existence and selected plan name/season count when available.
   - does **not** call external weather services; the frontend continues using `/api/weather` for the selected farm’s coordinates so weather errors and retry behavior remain explicit.
6. Keep existing list, delete and planner-link endpoints compatible with old polygon farms.

### Distance behavior

- Add a small frontend `haversineKm()` utility.
- When comparing the active farm to another farm, show:
  - `Same local area` below 25 km;
  - `About X km from your active farm — forecast is specific to this farm` at/above 25 km.
- This is an explanatory label only; selected farm weather always uses the farm’s own coordinates.

## Frontend farm workspace

### Route/state changes

**Files:** `web/src/App.tsx`, `web/src/storage.ts`, `web/src/types.ts`.

1. Expand top-level views from `home | farms | wizard` to explicitly represent:
   - `home`;
   - `farms`;
   - `farm-detail`;
   - `farm-setup`;
   - `plan` only when an existing user deliberately opens/edit plans.
2. Store active farm ID/name as today, and add a persisted selected-detail farm ID only when required for a deep-link-safe reload.
3. Keep the current safe active-farm switching sequence:
   - flush pending draft;
   - load selected farm’s profile/context/plan;
   - reset view-scoped cached climate/crop/rotation data;
   - save active ID/name;
   - route to the selected farm dashboard.
4. Generalize it for point farms by using `latitude`/`longitude` rather than averaging polygon coordinates.

### My Farms screen

**Files:** replace/refactor `web/src/pages/FarmMapPage.tsx`; add `web/src/pages/FarmDetailPage.tsx` and shared map/location setup components where they reduce duplication.

1. `My Farms` becomes a management workspace:
   - active-farm identity card;
   - named farm cards with boundary/point status, crop/plan status, distance label and `Switch` / `View details`;
   - visible `Add a farm` action;
   - map/boundary management as a secondary action, not the entire page.
2. `Add a farm` launches the same setup pipeline used for the first farm:
   - name and point/pin;
   - optional boundary;
   - crop selection;
   - two-screen profile;
   - plan generation;
   - farm becomes active after successful completion.
3. Existing saved polygon farms display their real boundary and area. Point farms display an intentional pin/“Boundary not drawn” state and an `Add boundary` action.
4. Delete remains explicit and separate from switch/edit actions, with the existing confirmation behavior.

### Farm detail screen

1. Build `FarmDetailPage` around the new summary endpoint and farm-specific weather request.
2. Surface:
   - name, active state, boundary/point status and area where known;
   - farm-specific weather/advisory;
   - profile summary: current field state, soil/water if known;
   - selected/previous/current crops;
   - plan status plus direct actions to view or update plan;
   - map/boundary and edit-profile actions.
3. No cross-farm leakage:
   - every displayed weather, climate, crop report, profile and plan derives from the detail farm’s planner ID and coordinates;
   - loading/error states name the relevant farm.

## Dashboard and navigation behavior

**Files:** `web/src/pages/DashboardPage.tsx`, `web/src/App.tsx`, responsive CSS.

1. Dashboard always represents the active farm and labels it prominently.
2. Location chip opens active-farm details/switcher, not an unscoped location replacement.
3. Dashboard actions map clearly:
   - weather/seasons → active farm climate;
   - crop explorer → active farm crop selection/edit flow;
   - planting plan → active farm plan;
   - My Fields → farm workspace.
4. Add a compact farm switch affordance in the active-farm banner and dashboard hero.
5. Preserve direct language picker, immediate Listen action, Settings dialog, high contrast, large text and reduced motion.

## Onboarding visual/editor implementation

**Files:** `web/src/components/Onboarding.tsx`, `web/src/styles.css`.

1. Replace the current three illustration slides plus accessibility slide with the two defined intro screens.
2. Remove `CloudRain`, `MapPin` and obsolete art-card imports/markup; use only the remaining semantic imagery/icons needed by the two screens.
3. Remove the Skip-to-dashboard behavior. An interruption saves/resumes setup; it does not bypass first-farm completion.
4. Move accessibility preferences to intro screen 2 and retain them in Settings afterward.
5. Apply the exact selected shell treatment: 90% paper background, no shadow, 4px backdrop blur.
6. Keep Motion transitions short and opacity-led, respecting the existing reduced-motion mechanism.

## Responsive and accessibility requirements

**Files:** `web/src/styles.css`, affected React components.

1. Reuse the consolidated responsive system already in place; add no ad-hoc override layer.
2. First-run farm setup is one column on phones, readable on tablets and centered/max-measure on desktop.
3. Point selection and optional boundary drawing stay usable at 320px, keyboard navigation and 200% zoom.
4. Every new card/action meets the 44px target rule.
5. Add/remain semantic labels for map pin, boundary status, farm switching, profile edit, farm deletion and weather data source.
6. Settings retains focus trap, inert background and focus restoration.
7. Profiles, plans and farms show text/status/icon cues rather than relying only on color.

## Edge cases

| Case | Required behavior |
| --- | --- |
| Existing polygon farm | Derived point location and `hasBoundary=true`; retains planner/profile/plan data. |
| First farm has no boundary | Point farm creates safely; displays no area and an optional boundary CTA. |
| Farmer returns during setup | Resume exact farm/session/substep without creating a duplicate farm or planner. |
| Farm location changed after profile exists | Require explicit confirmation; create a new planner context if climate/season data changes, never silently overwrite old plan data. |
| Switching farm during autosave | Flush outgoing draft; preserve it even if network save fails; show an actionable error rather than switch silently. |
| Farm is 25+ km away | Use own weather/climate and show a distance explanation. |
| Weather/service failure | Detail summary still loads local profile/plan; weather section identifies the farm and offers Retry. |
| Point farm gets a boundary later | Update map geometry/area only; retain planner session and all existing farm data. |
| Boundary crossing/invalid point | Reuse current server validation and place clear error beside map/pin action. |
| Existing anonymous session missing | Explain local-session limitation and allow a new farm setup; never expose another session’s data. |

## Verification

### Backend

1. Add focused tests for:
   - point-farm creation;
   - legacy polygon migration/centroid derivation;
   - boundary update validation;
   - owner-scoped summary access;
   - point and polygon list payloads;
   - preservation of planner session/profile/plan while adding a boundary.
2. Run the repository’s prescribed backend test command(s) relevant to farm monitor/profile/rotation behavior.

### Frontend

1. Run `mise exec -- npm run typecheck`.
2. Run `mise exec -- npm run build`.
3. Run `figma make verify-bootstrap`.
4. Test first-use path:
   - language;
   - both intro screens;
   - name/pin;
   - optional boundary skip;
   - crop selection;
   - two profile screens;
   - plan and dashboard.
5. Test second farm:
   - named point farm at a different location;
   - distance label;
   - boundary addition;
   - independent weather/profile/crops/plan;
   - switch away while an outgoing draft is pending.
6. Test existing polygon farm migration.
7. Exercise 320, 390, 768 and 1024px with large text, high contrast, reduced motion, keyboard-only navigation and Settings dialog focus trapping.

## Acceptance criteria

- First-time farmers see language plus two intro screens, then complete first-farm setup before the dashboard.
- The mandatory profile questionnaire has two screens and retains all planner-required inputs; soil/water is optional.
- A farmer can create multiple named point-location farms without drawing a boundary.
- A farmer can add/edit a boundary later without losing that farm’s planner session, profile or plan.
- My Farms lists and switches farms; Farm Detail shows farm-specific summary/profile/crops/weather/plan.
- Weather and planning always resolve from the selected farm’s coordinates and planner session, with a 25 km contextual distance label.
- Existing mapped polygon farms migrate safely.
- Existing API and planner behavior remains correct, all relevant backend/frontend checks pass, and manual `.figma` files remain untouched.
