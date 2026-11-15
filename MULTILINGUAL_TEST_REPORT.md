# CropWise Khaya integration — verification report

**Date:** 2026-11-15  
**Source:** `CropWise_Evidence_Integrated_2026` (latest evidence-integrated React + FastAPI version).  
**Scope:** Khaya language switching and spoken assistance, backend-only `.env` configuration, non-regression of agricultural functionality.

## Completed / tested

- **121 automated Python tests passed**, including all 104 baseline agricultural/API tests, 15 new Khaya integration checks and 2 frontend wiring tests.
- Khaya v2 request contract checked against the OpenAPI files supplied by the user:
  - Translation: POST `/v2/translate`, `in`, `lang: eng-twi / eng-gaa / eng-ewe`, JSON **string** response.
  - Text-to-speech: POST `/tts/v2/synthesize`, `text`, `language`, `speaker_id`, `format:mp3`, and MP3 bytes.
  - Required `Ocp-Apim-Subscription-Key` included only on the **backend**.
- Simulated provider responses confirm translation/speech endpoints, per-string caching, binary MP3 cache, invalid language validation, key-missing errors, and non-leakage of secrets in status endpoint.
- All **18 frontend TypeScript/TSX files passed syntactic parsing** with the installed global TypeScript compiler, 0 syntax errors.
- The new frontend has a saved language-first selector, translated on-screen English text, failed-translation notices, audio preview buttons, a Khaya Listen function, high-contrast and large-text controls.
- A safe `.env` template and one-click Windows helpers were verified by the local configuration checker.
- Original NASA POWER, SMAP/GPM, market, crop, farm profile and rotation calculations were not edited; the only pre-existing backend file changed was `backend/main.py` to attach the language API routes and initialize environment configuration.

## Not verified / outstanding (do not claim complete)

1. **Live Khaya authentication, translation and audio:** No real Khaya subscription key was provided; tests used labelled mock responses. Run `TEST_KHAYA_CONNECTION.bat` locally after adding your key.
2. **Full React production build:** The npm registry could not be reached in this execution environment (DNS `EAI_AGAIN`), so `npm install`, `npm run typecheck`, and `npm run build` need to run on your Windows laptop. Frontend *syntax* checks alone are not production-build validation.
3. **Real mobile-browser playback, mapping and translation across every dynamic screen:** Must be verified with live services and actual device before demonstrating as finished.
4. **Native-speaker quality:** Khaya machine translations and spoken farm advice require Asante Twi, Ga and Ewe review, especially crop names, rainfall-risk advice and money.
5. **Free usage entitlement:** The user's account appears to allow use, but its real Khaya request quota and caching/distribution permission were not independently verified.
6. **Satellite and market connections:** SMAP/GPM still need Earth Engine auth, and Ghana MoFA prices need a successful real import. This update does not fabricate those results.
7. **Scientific agronomy:** Crop database/scoring limitations such as perennial cocoa remain; no crop science was changed in this language update.

## Follow-up checklist

From project root in VS Code (Windows):

1. `python -m pip install -r requirements.txt`
2. `SETUP_KEYS.bat` → edit `.env` with Khaya subscription key
3. `CHECK_KEYS.bat`
4. `TEST_KHAYA_CONNECTION.bat` → test real text/audio
5. `BUILD_REACT.bat` → install packages and check actual TypeScript build
6. `START_CROPWISE.bat`
7. Test Twi, Ga, Ewe and English on mobile, especially number preservation, loading/offline, voice previews and rotation warnings.

## Source docs

- User-provided Khaya Translation API OpenAPI v2
- User-provided Khaya Text-to-Speech OpenAPI v2
- `docs/KHAYA_LANGUAGE_SETUP.md`
