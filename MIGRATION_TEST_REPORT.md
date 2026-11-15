# CropWise React migration — verification report

**Changes:** New `web/` React 19 + TypeScript + Tailwind CSS 4 frontend. Old `frontend/` remains intact. FastAPI's `backend/main.py` has a frontend-only production serving switch and a service worker route. Crop data, Python scoring, NASA climate, SQLite validation, and rotation engine files have not changed.

## Verified in this environment

- Python regression tests: **88 passed**, including the original 83 and five migration source/API integration checks.
- Python API: existing `/api/health`, original frontend `/static/app.js`, and legacy fallback `/` still respond successfully.
- TypeScript/TSX source parsing: **11 source files parsed without syntax errors** using the installed TypeScript parser.
- The React source calls all original API endpoints and does not call NASA from the browser.
- Production service worker source excludes all `/api/` calls from caching.
- Structural comparison with previous archive: all backend files and data files match byte-for-byte **except `backend/main.py`**, which contains only the frontend-serving changes described above.

## Not verified here (must run after npm install)

- `npm run typecheck` and actual Vite production compilation.
- React rendering in a real browser with React, Recharts and Tailwind packages installed.
- GPS location permissions, a live NASA POWER request, complete end-to-end React wizard, and PDF download in the new frontend.
- Lighthouse performance / actual low-bandwidth and PWA installation testing.

**Reason:** This execution environment cannot resolve `registry.npmjs.org`. The ZIP contains working source structure, configuration and all Python dependencies (listed), but not npm packages or a compiled React bundle. On a normal internet-connected machine, `npm install` and `npm run build` are necessary to activate React. Until then FastAPI serves the existing working static frontend.

## Safety

No generated weather, invented soil data, pre-filled suitability scores or new rotation algorithms were inserted. The crop catalog still consists of preliminary agronomic assumptions, and must be validated independently before farm deployment.
