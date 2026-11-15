# CropWise — Khaya Translation and Text-to-Speech setup

## Start here (Linux)

Use [Linux Setup](LINUX_SETUP.md). From the root folder:

```bash
./cropwise.sh setup
# add your secret to .env whenever you're ready
./cropwise.sh check
./cropwise.sh test-khaya
# Start two terminals:
./cropwise.sh backend
./cropwise.sh frontend
```

Open **http://localhost:5173** in development. This works without Khaya credentials for non-Khaya features; translation and audio need a key when ready.

## Windows setup (legacy)

This is a **demo** implementation using the API specification you supplied: Khaya Translation v2 and Khaya Text-to-Speech v2. No real subscription keys are included in the ZIP.

1. Extract the ZIP and open **the folder that contains `requirements.txt`, `backend/`, and `web/`** in VS Code.
2. Open a terminal in that folder: `python -m pip install -r requirements.txt`. Your existing `.venv` is fine; no need to recreate it.
3. Double-click **`SETUP_KEYS.bat`**. It copies `.env.example` to a private `.env` if needed and opens it in Notepad.
4. Paste your **own** Khaya subscription key on this line (no quotation marks):

   ```dotenv
   CROPWISE_KHAYA_SUBSCRIPTION_KEY=YOUR_REAL_KEY_HERE
   ```

5. Save the `.env` file, then double-click **`CHECK_KEYS.bat`**. This confirms that a key is present **without printing or testing the key**.
6. Double-click **`TEST_KHAYA_CONNECTION.bat`** to verify **real** English → Twi translation and Twi MP3 speech. This makes up to two chargeable Khaya requests if not cached; you should see either a success message or the actual service error.
7. Double-click **`BUILD_REACT.bat`** once. This requires Node.js/npm and a working npm internet connection. After source edits, rebuild again.
8. Double-click **`START_CROPWISE.bat`**. Open <http://127.0.0.1:8000/> and select Twi, Ga, Ewe or English.

**Do not put the key in `web/`, any `VITE_*` environment variable, the browser, a GitHub repository, or chat messages.** `.env` is ignored by Git. Server deployment should use the hosting provider's encrypted environment-variable settings.

## How the two Khaya services work

The frontend calls only **your own FastAPI** endpoints:

- `GET /api/language/status`: whether Khaya is configured; does not return credentials.
- `POST /api/language/translate`: translate one string.
- `POST /api/language/translate-batch`: translate at most 24 UI phrases in one backend request, with small bounded concurrency. Khaya still receives one phrase per translation call. This is **not** a free bulk translation endpoint.
- `POST /api/language/speak`: returns audio/mpeg for the selected text, in the selected language.

The backend contacts the verified API formats:

- `POST https://developer-api.khaya.ai/v2/translate` with `{ "in": "Good morning", "lang": "eng-twi" }`. This v2 API returns a **JSON string**. Language pairs: `eng-twi`, `eng-gaa`, `eng-ewe`; English requires no translation.
- `POST https://developer-api.khaya.ai/tts/v2/synthesize` with `{ "text": "...", "language": "twi", "speaker_id": "female", "format": "mp3", "stream": false }`. TTS returns **MP3 audio bytes**.
- **Both** use the backend-only `Ocp-Apim-Subscription-Key` request header.

All backend agricultural calculations and saved profile/rotation data remain in English with the original science and constraints. Translation affects the *display and speech*, not crop scoring, weather numbers, NASA requests, farm GPS, or rotation rules.

### Language codes

| UI choice | Khaya translation | Khaya TTS |
| --- | --- | --- |
| English | No translation | `eng` |
| Asante Twi | `eng-twi` | `twi` |
| Ga | `eng-gaa` | `gaa` |
| Ewe | `eng-ewe` | `ewe` |

The language preference persists in the browser's local storage and can be changed in the toolbar. Large Text and High Contrast modes are retained. The first-run language gate has a **Listen** preview button for each language.

## Caching and the free tier

- Translated English UI phrases are cached in the **backend SQLite API cache for 30 days**, plus a browser-side language cache for fast repeat visits.
- Identical audio requests are cached as **local MP3 files** in `data/speech_cache/` (check Khaya's licensing and caching terms before public redistribution).
- `CROPWISE_KHAYA_MONTHLY_CALL_LIMIT=90` is a **configurable LOCAL safety limit** (translation and TTS combined, *uncached* requests). It does **not** represent Khaya's account allowance. It counts successful and failed outbound attempts, by UTC month. Raise only after checking your actual Khaya account quota. `0` disables CropWise's local safety limit.
- Even though the frontend batches up to 12 phrases per request, each new distinct phrase uses a **separate Khaya API call**. Loading several untranslated screens for the first time can consume many calls. Plan your free allowance accordingly.
- The integration does not silently substitute invented translations or audio. If Khaya fails or the local limit is reached, the screen warns that some English remains. Cached content can still be used.

## Accessibility and quality limitations

**Machine-translated agricultural advice is not validated.** Have native speakers review navigation, rainfall warnings, planting guidance, crop names and important risk explanations before farmers rely on it. TTS may pronounce specialized crop terms incorrectly.

Speech plays on a direct tap, to respect phone-browser autoplay restrictions. CropWise sends the **visible text being spoken** to Khaya. Do not put sensitive personal information in text selected for speech. Your API key is *not* sent to the browser. Audio availability depends on service quotas, connectivity and device support.

The React frontend uses a lightweight DOM-presentation translator rather than manually rewriting all five agricultural stages. It translates rendered text and accessibility attributes and notices content changes. It does **not** modify saved form values or scientific calculations. This is suitable for **prototype testing**, but a future production version should move reviewed interface phrases to explicit, versioned locale dictionaries (e.g. i18next) and use Khaya only for dynamic explanations. Some third-party chart labels and graphics remain language-independent or English until explicitly localized.

The translator checks that numeric fragments (e.g. temperatures and prices) remain unchanged in machine translations; text that fails this safety check stays in English. The scientific values shown by components are not edited in the backend.

## Other service keys

`.env.example` is the one place to configure optional credentials for the demo:

- `CROPWISE_EE_PROJECT`: Google Cloud/Earth Engine project for genuine NASA SMAP and GPM (optional, separate Earth Engine authorization required).
- `GOOGLE_APPLICATION_CREDENTIALS`: optional server-side Earth Engine service-account JSON **path**; never upload the JSON.
- NASA POWER and Open-Meteo do not need personal keys for this prototype.
- Ghana MoFA market records require a successful real CSV import; they have no subscription key in this project.

See `docs/EARTH_ENGINE_SETUP.md` and `docs/GHANA_MARKETS_SETUP.md` for the remaining external integrations.

## Troubleshooting

- **Khaya 401/403:** Key incorrect, or your account does not have this specific service enabled. Check your Khaya dashboard.
- **Khaya 429:** Allowance/rate limit reached. Wait or check your Khaya plan.
- **Khaya 503 in CropWise:** Key missing, network outage, or provider error. The screen should explain the problem.
- **Monthly cap reached:** Increase the **local** cap only after verifying Khaya free allowance. Local counter is `data/khaya_quota.sqlite3`.
- **English content remains:** May be text not yet translated, a number-protection fallback, a third-party chart label, or service limits. Do not claim a fully validated native-language experience.
- **Browser silent:** Phone may need a direct tap to authorize playback; use the language gate's speaker preview. Set volume and try a compatible browser.
- **You see the old HTML site:** Run `BUILD_REACT.bat`; `web/dist/index.html` must exist, then reload.
