# CropWise 2.0 — React mobile frontend

React + TypeScript + Tailwind CSS + Vite. Existing FastAPI backend stays the source of truth for climate, scoring, Farm Profile validation and rotation planning. **No mock NASA data is used in production.**

See the root `README_REACT.md` and `docs/LINUX_SETUP.md` for Linux installation, development, build, safety notes, and verification commands.

- `src/App.tsx` — five-stage navigation, API requests, local progress state and profile draft persistence.
- `src/pages/` — React versions of the five stages; no agricultural scoring takes place in the browser.
- `src/components/UI.tsx` — shared form, status, button, and choice components.
- `src/styles.css` — shared mobile-first design built with Tailwind CSS 4 and custom component styles.
- `vite.config.ts` — `/api` proxy to FastAPI and a production build under `/app-assets/`.
