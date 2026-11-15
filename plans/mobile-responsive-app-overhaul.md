# CropWise: Whole-App Responsive Overhaul

## Objective

Make CropWise reliably mobile-first across the entire farmer journey while intentionally adapting to tablets and desktops. Preserve all existing planner, map, climate, market, language, speech, accessibility, PDF, and local-storage functionality; replace the accumulated responsive override layers with one documented system so future changes do not reintroduce overlap, clipping, or desktop-density issues.

## Confirmed scope and constraints

- **Viewport support:** phone, tablet, and desktop.
- **Styling strategy:** consolidate the current stylesheet rather than add another layer of patches.
- **Visual direction:** retain the established eco / field-journal direction; use agriculture photography only where it improves orientation or emotional context.
- **Functional constraints:** do not change API contracts, endpoints, farm-profile payloads, local-storage keys, rotation logic, or backend calculations.
- **Manual-file protection:** do not modify `.figma/README.md`, `.figma/make/mise.toml`, or `.figma/make/site.json`.
- **Current implementation facts:**
  - The app is a Vite + React 19 + TypeScript app with global CSS and Motion.
  - Current app states are language gate, onboarding, dashboard, mapped farms, five wizard steps, settings sheet, evidence, finance, loading, empty, and error states.
  - The existing `web/src/styles.css` is a 1,400+ line mixture of original rules and late override layers. It contains conflicting widths (`480px` and `1160px`), repeated breakpoints, and heavy `!important` use.
  - The crop chooser was recently restored to a compact whole-card mobile interaction; the consolidation will retain this behavior rather than regress it.

## Responsive product contract

### Breakpoints and layout behavior

| Range | Layout contract |
| --- | --- |
| **320–479px** | One-column, 14–16px page gutters, full-width cards, minimum 44px controls, persistent bottom navigation, no horizontal scrolling. |
| **480–767px** | Large-phone / landscape-phone treatment: 18–24px gutters, still one content column unless a component has two short equal controls. |
| **768–1023px** | Tablet: 24–32px gutters; dashboard and summary surfaces may use two columns; forms and primary task flows remain one readable column. |
| **1024px+** | Desktop: centered max-width content area; dashboard may use an intentional bento grid; forms retain a readable max measure rather than expanding indefinitely. |

### Shared interaction rules

- All primary and icon-only controls have a 44px minimum touch target; dense map tool controls use 44px targets with labels that may wrap rather than clip.
- Body fields and selects render at 16px or larger on phones to avoid iOS zoom.
- Text containers may wrap; controls and critical actions must not depend on truncated labels.
- No screen relies on hover to expose functionality. Hover is additive on pointer devices only.
- Mobile action areas are sticky only when they do not conceal editable fields, maps, content, bottom navigation, or keyboard focus.
- Content tables scroll in their own labelled container on narrow screens; they do not force page-level horizontal scroll.
- Images are `object-fit: cover`, get a subtle outline, have useful `alt` text when informational, and are decorative only when the copy fully supplies the meaning.

### Accessibility contract

- Maintain current language, speech, larger-text, high-contrast, and reduced-motion settings.
- The header **Listen** control remains immediately available; its pressed and stopped state is announced.
- Settings behaves as a complete accessible dialog: initial focus, Tab containment, Escape close, focus restoration to its trigger, and inert background content while open.
- `prefers-reduced-motion` and the in-app reduced-motion setting both remove spatial movement and leave fast opacity-only state changes.
- 200% browser zoom, the large-text setting, and high-contrast mode must keep every current primary action reachable.
- Statuses, suitability, loading and errors use text/icon cues as well as color.

## Implementation plan

### 1. Replace the CSS layering model with a single responsive system

**Files:** `web/src/styles.css`; add `web/src/styles/` files if the refactor benefits readability.

1. Preserve the existing Google font and Tailwind entry order, then move global CSS into ordered native layers:
   - `tokens`: color, spacing, type scale, radius, shadows, layout widths, z-index.
   - `base`: reset, typography, focus rings, form defaults, high contrast, reduced motion.
   - `shell`: app background, header, main content shell, bottom navigation, modal/sheet layers.
   - `components`: buttons, panels, fields, statuses, selection cards, chips, disclosure controls.
   - `screens`: page-specific layouts and breakpoint adaptations.
   - `utilities`: visually-hidden and small one-purpose helpers.
2. Delete superseded duplicate rules instead of relying on additional end-of-file overrides. Remove `!important` except where a third-party map/chart library demonstrably requires it.
3. Define a documented spacing/type scale and reusable constraints:
   - page gutters via `clamp()`;
   - content widths for task flows, dashboard, and wide data surfaces;
   - semantic display, heading, body, label and caption sizes;
   - tokenized elevation and radius values.
4. Centralize all responsive behavior into the four agreed ranges. Use component/container behavior when it avoids global-width coupling.
5. Keep the current eco background but ensure its decorative layers never alter readability, high contrast, scroll performance, or reduced-motion behavior.

### 2. Stabilize shell, navigation, global states, and overlays

**Files:** `web/src/App.tsx`, `web/src/components/SettingsSheet.tsx`, `web/src/components/AccessibilityBar.tsx`, shared CSS.

1. Make the header layout wrap or compact gracefully at 320px:
   - brand stays reachable;
   - language picker and Listen remain visible;
   - decorative guidance label yields first.
2. Keep the bottom navigation at four evenly sized targets on phones; convert it to an unobtrusive side/header navigation only at desktop width if that improves available page height without hiding actions.
3. Formalize z-index layers for header, sticky action bars, bottom nav, map controls, floating Listen control, settings scrim, and dialog.
4. Complete settings-dialog keyboard semantics and preserve focus when it closes.
5. Make language gate and onboarding fit short devices (including 320×568) without clipping the action footer; scale photography and art regions before reducing text size.
6. Validate empty, loading, API-error, no-location and saved-draft states in the same shell.

### 3. Make the dashboard responsive without changing its data

**Files:** `web/src/pages/DashboardPage.tsx`, dashboard screen CSS.

1. Phone: single clear vertical scan path—hero/location, field note, current conditions, 7-day outlook, planting CTA, then quick actions.
2. Tablet: pair condition and rainfall surfaces only when both retain comfortable measures.
3. Desktop: use the existing intentional dashboard bento layout, with no fixed card height that clips localized or large-text content.
4. Keep images as orientation/brand surfaces only; weather, farm condition and planning data remain real API/local-state values.
5. Ensure forecast bars expose equivalent text values and do not overflow with longer day names or unavailable data.

### 4. Rebuild every wizard step around task-first mobile layouts

#### Location — `web/src/pages/LocationPage.tsx`

- Keep location methods as large, full-width choice cards at the narrowest width; use two columns only when labels comfortably fit.
- Make town search, results, selected-location confirmation, manual coordinates and Next action stack predictably.
- Keep GPS errors directly below the triggered control; no error state expands outside the card.
- Use a small agriculture/location image band only as an orientation surface, never behind form text.

#### Climate — `web/src/pages/ClimatePage.tsx`

- Phone: seasons are a vertical list; only summary metrics are shown before optional charts.
- Keep charts in one column with a fixed readable aspect ratio; use compact labels/tooltips and horizontally contained data tables.
- Tablet/desktop: allow summary metric and chart grids only when each chart retains sufficient width.
- Retain source, uncertainty and seasonal warning information, but place it behind meaningful progressive disclosure after the primary decision.

#### Crops — `web/src/pages/CropsPage.tsx`

- Preserve the current whole-card native button interaction; remove nested interactive controls from each crop card.
- Keep filters permanently visible, in a single vertical stack on phones and compact grid on tablet/desktop.
- Show five recommendations initially and reveal five more on demand, capped at ten in a session view; retain search so no crop becomes inaccessible.
- Present only crop name, category/cycle, suitability label, relevant planting window and Added/Add status in each mobile card.
- Keep soil/irrigation recalculation as an optional, clearly separate refinement surface.
- Use a subtle crop/seedling image only in the filter or section header; do not attach misleading photography to individual crop recommendations.

#### Farm profile — `web/src/pages/FarmPage.tsx`

- Preserve the guided five-question plan flow.
- Phone: one question and its answer cards per viewport with a compact numeric progress rail, readable option descriptions, and a safe sticky Continue area.
- Tablet/desktop: option cards may form two columns; the question text remains at a readable measure and the step rail stays visible.
- Validate required responses before advancing, put errors next to the relevant choice group, and preserve autosave/finalize behavior.

#### Farm map — `web/src/pages/FarmMapPage.tsx`

- Set map height with `clamp()` rather than a one-size fixed value.
- Keep map tools as touch-safe icon-plus-label controls; phone stacks tool groups, tablet/desktop uses compact rows.
- Prevent Leaflet overlays, attribution, drawing controls, saved farm cards and delete actions from colliding.
- Ensure satellite/street mode, imagery errors, unsaved points, save state and existing saved farms remain usable at 320px and 200% zoom.

#### Rotation plan and finance — `web/src/pages/RotationPage.tsx`, `web/src/components/RotationFinance.tsx`

- Phone: strategy cards, timeline rows, warnings, crop swaps and finance fields become a single sequence; move secondary actions into a compact overflow/disclosure group while preserving download and print.
- Keep action labels explicit and avoid four full-width buttons in one row.
- Tablet/desktop: comparison strategy cards may sit side by side, while timeline text retains a readable width.
- Make long crop names, warnings, month ranges and finance labels wrap cleanly; preserve server-side swap validation and PDF download flow.

### 5. Normalize secondary surfaces and states

**Files:** `EvidencePanel.tsx`, `AccessibilityBar.tsx`, `SettingsSheet.tsx`, `UI.tsx`, shared CSS.

1. Standardize responsive card, metric, chip, status, details/disclosure, table, empty, loading and retry patterns across all features.
2. On phones, settings sections stay single-column and show concise service-status summaries; detailed service metadata truncates visually but remains available through accessible labels or expanded content.
3. Evidence and market surfaces use mobile lists rather than multi-column dense dashboards; preserve source dates, caveats and verified-data wording.
4. Confirm high-contrast rules apply to images, cards, active navigation, dialogs, charts and status states—not only the main content.

### 6. Add purposeful image handling

**Files:** relevant screen components and CSS only.

1. Retain existing contextual Unsplash agriculture imagery for the home, onboarding and plan journey.
2. Add image bands only to location, climate and crop stage headers, with dark/light contrast-safe overlays and a gradient fallback when external imagery fails.
3. Do not use external imagery as data evidence, crop ranking evidence, map imagery, or status indication.
4. Respect reduced motion: no parallax, auto-zoom or image motion; static imagery only.

## Data and interface preservation

- Keep `Location`, `Climate`, `CropReport`, `FarmProfile`, `SavedProfile`, `RotationReport`, `MappedFarm`, and API response interfaces unchanged.
- Do not change `/api/*` route contracts or backend behavior.
- Preserve `cropwise.*` local-storage keys, profile autosave timing, mapped-farm session linkage, GPS/search/manual location paths, TTS, language selection, alert speech, and integration-status loading.
- Refactor markup only when necessary to remove invalid nested controls, expose accessible labels, or give a component a stable responsive layout hook.

## Failure modes and safeguards

| Case | Required behavior |
| --- | --- |
| 320px phone / zoomed text | No page-level horizontal scroll; labels wrap; controls remain reachable. |
| Long translated strings | Flexible text containers, no hard-coded label widths, and buttons wrap or use icon+accessible label patterns. |
| Image unavailable | Gradient/solid fallback retains contrast and information hierarchy. |
| Map tiles or Leaflet unavailable | Existing error state remains legible and primary fallback action is reachable. |
| Climate/weather/crop API unavailable | Existing real error message and Retry action remain visible within the content column. |
| No crop matches | Explain the filter state and provide a clear path to change/clear filters. |
| Settings open | Focus stays in the dialog; Escape/close restores focus; page behind does not receive pointer or keyboard interaction. |
| Large text/high contrast/reduced motion | All layouts remain usable; no clipped cards, hidden actions, or animation-dependent information. |

## Verification plan

1. Run `mise exec -- npm run typecheck`.
2. Run `mise exec -- npm run build`.
3. Run `figma make verify-bootstrap` after the CSS consolidation to confirm the supervised preview still serves.
4. Manually inspect the complete path at **320, 360, 390, 430, 768, 1024, and 1440px**:
   - language gate → onboarding → dashboard;
   - location via GPS/search/manual entry;
   - climate loading, content, chart disclosure and error;
   - crop filters, add/remove, five-more behavior, no-result state;
   - all five farm-profile questions and autosave/finalize;
   - farm map tools, saved farms, imagery failure;
   - rotation options, timeline, swap validation, print/PDF, finance;
   - settings, service loading failure, reset confirmation.
5. Repeat critical screens with:
   - keyboard-only navigation;
   - 200% browser zoom;
   - larger text;
   - high contrast;
   - reduced motion;
   - long Twi/Ewe labels where supplied.
6. Confirm no console errors, no horizontal document overflow, all primary controls meet 44px target size, and all informative images/controls have correct accessible names.

## Acceptance criteria

- Every current user-facing surface works at 320px through desktop without clipping, overlap, or document-level horizontal scroll.
- Crop selection uses compact whole-card toggles, permanent filters and five-first progressive disclosure.
- All wizard, map, plan, finance, settings, loading, empty and error states follow the shared responsive system.
- The eco visual direction remains coherent; imagery improves orientation but never obscures text or implies fabricated data.
- All existing user flows and API/local-storage behavior remain intact.
- Accessibility settings, keyboard navigation, text scaling, contrast and reduced-motion support work across every screen.
- Typecheck, production build and bootstrap verification pass.
