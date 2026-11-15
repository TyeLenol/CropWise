# CropWise — Khaya Multilingual Demo (15 November 2026)

## Fast setup on Windows

1. Open this folder in VS Code (it must contain `requirements.txt`).
2. In the terminal run `python -m pip install -r requirements.txt`.
3. Double-click **`SETUP_KEYS.bat`**, paste your own Khaya key in `.env`, save it.
4. Double-click **`CHECK_KEYS.bat`** (safe configuration check).
5. Double-click **`TEST_KHAYA_CONNECTION.bat`** (a *real* 2-call translation+speech check).
6. Double-click **`BUILD_REACT.bat`** to install npm modules and build the React interface. Node.js required.
7. Double-click **`START_CROPWISE.bat`** and open <http://127.0.0.1:8000/>.

**Do not share `.env`** — it has your secret key. The ZIP contains only `.env.example`.

The language-first experience now offers Khaya-generated **Twi, Ga and Ewe text and audio**; English is also supported. Navigation, farm map, NASA, market, crop, profile and rotation code remain intact. Speech/translation is backend-proxied and cached; language selection stays saved on the user's device.

Read **`docs/KHAYA_LANGUAGE_SETUP.md`** for the complete technical explanation, limitations, current test results and all key settings. Real Khaya requests were not made during packaging because no subscription key was supplied in this environment. A live React/npm build was also not possible here because the npm registry was unreachable. **Run steps 5–6 on your laptop to verify both.**

Useful verification commands:

```powershell
python -m pytest -q
python tools/check_setup.py
python tools/test_khaya_connection.py
cd web
npm install
npm run typecheck
npm run build
```

## What should come next?

1. **Live validation:** Get the Khaya key working, confirm Twi/Ga/Ewe screen translations and speech on a real phone, verify real NASA/weather/market responses.
2. **Native-language quality:** Review high-stakes weather/crop/financial statements with native speakers; store reviewed fixed translations in i18next/static locale files, add audio to each critical advice card.
3. **Farm 1 / Farm 2:** Give each saved polygon its own crop history, dashboard, soil/environment information and rotation plans; add edit/delete/reselect map interactions.
4. **Agronomy:** Repair and validate perennial crop handling and crop requirements (including cocoa); show evidence and uncertainty in suitability results.
5. **Decision support:** Validate Ghana price/yield sources and compare existing, income-focused, balanced and climate-resilient rotations honestly.
6. **Demo readiness:** Build React, check key status, confirm mobile/offline behaviour, and deploy with backend environment secrets (no exposed keys). Then rehearse a short farmer story.
