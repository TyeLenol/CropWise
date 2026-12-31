# Agronex — Khaya Translation and Text-to-Speech setup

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

Open **http://localhost:5173/app** in development. This works without Khaya credentials for non-Khaya features; translation and audio need a key when ready.

## Your key

Put your own Khaya key in the private `.env` file at the top of the project, without quotation marks:

```dotenv
AGRONEX_KHAYA_SUBSCRIPTION_KEY=YOUR_REAL_KEY_HERE
```

`./cropwise.sh check` says whether a key is present without showing it. `./cropwise.sh test-khaya` makes up to two real requests. On Vercel, add the same name under Project Settings, Environment Variables.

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
- `AGRONEX_KHAYA_MONTHLY_CALL_LIMIT=90` is a **configurable LOCAL safety limit** (translation and TTS combined, *uncached* requests). It does **not** represent Khaya's account allowance. It counts successful and failed outbound attempts, by UTC month. Raise only after checking your actual Khaya account quota. `0` disables Agronex's local safety limit.
- Even though the frontend batches up to 12 phrases per request, each new distinct phrase uses a **separate Khaya API call**. Loading several untranslated screens for the first time can consume many calls. Plan your free allowance accordingly.
- The integration does not silently substitute invented translations or audio. If Khaya fails or the local limit is reached, the screen warns that some English remains. Cached content can still be used.

## Accessibility and quality limitations

**Machine-translated agricultural advice is not validated.** Have native speakers review navigation, rainfall warnings, planting guidance, crop names and important risk explanations before farmers rely on it. TTS may pronounce specialized crop terms incorrectly.

Speech plays on a direct tap, to respect phone-browser autoplay restrictions. Agronex sends the **visible text being spoken** to Khaya. Do not put sensitive personal information in text selected for speech. Your API key is *not* sent to the browser. Audio availability depends on service quotas, connectivity and device support.

## Other service keys

`.env.example` is the one place to configure optional credentials for the demo:

- `AGRONEX_EE_PROJECT`: Google Cloud/Earth Engine project for genuine NASA SMAP and GPM (optional, separate Earth Engine authorization required).
- `GOOGLE_APPLICATION_CREDENTIALS`: optional server-side Earth Engine service-account JSON **path**; never upload the JSON.
- NASA POWER and Open-Meteo do not need personal keys for this prototype.
- Ghana MoFA market records require a successful real CSV import; they have no subscription key in this project.

See `docs/EARTH_ENGINE_SETUP.md` and `docs/GHANA_MARKETS_SETUP.md` for the remaining external integrations.

## Troubleshooting

- **Khaya 401/403:** Key incorrect, or your account does not have this specific service enabled. Check your Khaya dashboard.
- **Khaya 429:** Allowance/rate limit reached. Wait or check your Khaya plan.
- **Khaya 503 in Agronex:** Key missing, network outage, or provider error. The screen should explain the problem.
- **Monthly cap reached:** Increase the **local** cap only after verifying Khaya free allowance. Local counter is `data/khaya_quota.sqlite3`.
- **English texts remain:** Most texts have no translation yet. See [the review list](translation-review.csv).
- **Browser silent:** Phone may need a direct tap to authorize playback; use the language gate's speaker preview. Set volume and try a compatible browser.
- **The page says the app is not built:** Run `./cropwise.sh build`, then reload.
