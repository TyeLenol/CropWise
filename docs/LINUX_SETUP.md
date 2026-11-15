# CropWise Linux development guide

CropWise uses **two processes in development**. The Python **FastAPI backend** listens on port 8000 and the **React/Vite frontend** listens on port 5173. Vite forwards API calls under `/api` to FastAPI. All commands below start from the repository root (with `requirements.txt`).

## One-time install

Install Python 3.10+ (3.11 recommended), `python3-venv`, Git, Node.js 20+ (22 recommended) and npm. Then:

```bash
git clone https://github.com/TyeLenol/CropWise.git
cd CropWise
./cropwise.sh setup
```

This creates a private Python `.venv`, installs Python packages from `requirements.txt`, installs npm packages in `web/`, and copies `.env.example` to `.env` if it doesn't already exist. You **do not need Khaya/Earth Engine keys to install or start the app**.

## Start for development

Terminal 1 (project root):

```bash
./cropwise.sh backend
```

Terminal 2 (project root):

```bash
./cropwise.sh frontend
```

Open **http://localhost:5173**. The equivalent commands without helpers:

```bash
# Terminal 1, root directory
source .venv/bin/activate
python -m uvicorn backend.main:app --reload

# Terminal 2, root directory
cd web
npm run dev
```

Verify API health at **http://127.0.0.1:8000/api/health**. If React loads without data, confirm FastAPI is running and Vite can proxy port 8000.

## Single-server production-style test

```bash
./cropwise.sh build
./cropwise.sh backend
```

Then open **http://127.0.0.1:8000**. FastAPI serves `web/dist` when the build succeeds. You don't need `npm run dev` in this mode.

## Keys — fill in later

Only the backend reads `.env` in the project root. Edit it with `nano .env` when ready:

```dotenv
CROPWISE_KHAYA_SUBSCRIPTION_KEY=YOUR_SECRET
CROPWISE_KHAYA_MONTHLY_CALL_LIMIT=90
CROPWISE_EE_PROJECT=YOUR_CLOUD_PROJECT
# GOOGLE_APPLICATION_CREDENTIALS=/home/you/private/earth-engine.json
```

`./cropwise.sh check` shows **whether** keys are set, not the values. `./cropwise.sh test-khaya` makes real API requests that count against your allowance. Earth Engine additionally requires authentication and the optional dependencies in `requirements-satellite.txt` (see [Earth Engine setup](EARTH_ENGINE_SETUP.md)). MoFA Ghana prices need a verified real CSV import or refresh (see [market setup](GHANA_MARKETS_SETUP.md)); NASA POWER and the present Open-Meteo service don't require your own key.

Never commit `.env`, credential JSON, farm databases, `.venv` or `node_modules`. If `./cropwise.sh` gives permission denied, run `chmod +x cropwise.sh` or use `bash cropwise.sh setup`.

## Tests

```bash
./cropwise.sh test
cd web && npm run typecheck && npm run build
```

A passing Python suite does **not** prove the React bundle or live external APIs work. Run the frontend build locally before deployment.

## Phone testing and limitations

For a *trusted local Wi-Fi only*, to expose FastAPI beyond loopback use `CROPWISE_HOST=0.0.0.0 ./cropwise.sh backend`, and visit `http://YOUR-LAN-IP:5173` on the phone. This prototype lacks production authentication; do not put it on the public internet without security work.

Key remaining work: independent Farm 1 / Farm 2 records and plans, agronomy/perennial validation, reviewed Twi/Ga/Ewe translations and TTS, real live NASA/MoFA tests, accessible device testing, deployment and user account/security design.

## Khaya test works but the app says "not configured"

The CLI test starts a fresh Python process; a previously running backend may have loaded `.env` before your key was entered. The latest CropWise version rereads the Khaya key from the private root `.env` as needed.

After `git pull origin main`, open these URLs or compare them using `curl`:

```bash
curl -s http://127.0.0.1:8000/api/language/status
curl -s http://localhost:5173/api/language/status
```

When using the private root `.env`, both should say `"configured": true`, `"backendEnvExists": true`, and `"keySource": "backend .env"`. The safe `backendEnvFile` field reveals only which path the backend inspected, never your key. If both report false, confirm the key is in the **project root** `.env` (not `web/.env` or `.env.example`). If the two status results differ, stop the old backend on port 8000 and restart **this repository** with `./cropwise.sh backend`. Do not share actual keys or paste `.env` in chat.

