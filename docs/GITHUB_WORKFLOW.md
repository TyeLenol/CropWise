# CropWise GitHub Workflow

This repository is the source of truth. Keep `.env` and private credentials on your device or in deployment secrets, never in Git commits.

## First-time setup (Windows PowerShell)

```powershell
git clone https://github.com/TyeLenol/CropWise.git
cd CropWise
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
notepad .env
cd web
npm install
npm run build
cd ..
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --reload
```

Open http://127.0.0.1:8000.

## Get future changes without ZIP files

```powershell
cd CropWise
git pull origin main
```

If frontend dependencies have changed, run `cd web; npm install; npm run build; cd ..`.

If backend requirements changed, run `.\.venv\Scripts\python.exe -m pip install -r requirements.txt`.

If you change files locally, commit or stash your changes before pulling. Never upload your `.env`, local SQLite databases, service accounts, or private farm information.

## Tests

```powershell
.\.venv\Scripts\python.exe -m pytest -q
cd web
npm run build
```

## Current limitations

Khaya and Google Earth Engine require developer credentials for live calls. Ghana market CSV imports need source verification. Translation accuracy and agricultural advice need field validation.
