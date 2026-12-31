# Agronex

Planting advice for farmers in Ghana. FastAPI in `backend/`, React in `web/`, hosted on Vercel. The product is called Agronex; `cropwise` is the older name that remains in the repository, `cropwise.sh` and `cw-` class names.

## Commands

- `./cropwise.sh setup`, then `./cropwise.sh dev`
- `./cropwise.sh test` for the Python tests and Ruff, `./cropwise.sh test-app` for ESLint, the build and the browser journeys

## Rules

- Read `docs/CROPWISE_DESIGN_GUIDE.md` before changing a screen: plain words, no em dashes, buttons at least 44px.
- A plan belongs to one farm and one set of answers. Never show or save it under another (`backend/plan_store.py`, `web/src/storage.ts`).
- Never show a number without a source and a date. When there is none, say "not available".
- Settings start with `AGRONEX_`. Keys saved in the browser are listed in `web/src/storage.ts`. Older spellings are read only to move old data.
- All database access goes through `backend/storage.py`, which works with SQLite and PostgreSQL.
- Text a farmer sees goes through `t()`. Do not invent Twi or Ewe. Run `python tools/translation_review.py` after adding text.
- Never commit `.env`, keys or farm data.
