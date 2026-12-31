<p align="center">
  <img src="web/public/landing/farmland.webp" alt="Illustration: satellite-style farmland with a five-pin field boundary" width="100%">
</p>

<h1 align="center">Agronex</h1>

<p align="center"><b>Your farm, seen from space. Explained in your language.</b></p>

<p align="center">
  NASA satellite data, local weather and real market prices, turned into plain planting advice<br>
  for Ghana's rain-fed farmers, in English, Asante Twi and Ewe, read aloud if you like.
</p>

<p align="center">
  <img alt="NASA Space Apps 2026" src="https://img.shields.io/badge/NASA%20Space%20Apps-2026-0B3D91">
  <img alt="Track" src="https://img.shields.io/badge/Track-Adapting%20Farms%20with%20NASA%20Data-2E7D4F">
  <img alt="Python" src="https://img.shields.io/badge/Python-FastAPI-009688">
  <img alt="React" src="https://img.shields.io/badge/React-TypeScript-1F5F99">
</p>

<p align="center">
  <a href="https://agronex-farmers-choice.vercel.app/"><b>Project site</b></a> ·
  <a href="#run-it-in-five-minutes">Run it</a> ·
  <a href="#the-honest-part">The honest part</a>
</p>

<p align="center"><sub>Images on this page are illustrations of each kind of data, not real readings.</sub></p>

---

## The problem

Only about 3% of Ghana's cultivated land is irrigated ([World Bank, via B&FT Online](https://thebftonline.com/?p=193315)). Most farmers live on the rain, and the rain is getting harder to read. Plant too early and a false start can sink the seed. Plant the same crop on the same plot every year and the soil gives out. Advice exists, but it is often in English, behind a screen, or built for a different climate.

## The idea

Agronex is a morning check for your farm. A farmer opens it on a phone and sees what the weather is likely to do, what the satellites say about soil and rain, what to plant next, and what the market recorded. They can then see whether the plan could pay. It reads aloud, it is partly translated into Twi and Ewe, and it needs no sign-up.

It doesn't fight the climate. It reads it, then helps the farmer choose crops and rotations that fit.

## What a farmer gets

| The question | What Agronex shows |
|---|---|
| **Is it time to plant?** | Your rainy seasons from NASA's climate record, including mid-season dry spells, plus a seven-day forecast and a plain-language alert. |
| **Did it rain, or is the soil dry?** | Regional satellite soil moisture and the previous day's rainfall, each with its observation date. |
| **What goes in after my maize?** | Multi-season rotation plans, such as maize then cowpea, that bring nitrogen back and avoid repeating a crop family. Compare plans, swap a crop, download a PDF. |
| **What will it sell for?** | Recorded Ghana MoFA prices with dates, and an income scenario built from your own yield, area and costs. |
| **My English is not strong.** | Asante Twi and Ewe, large text, high contrast, and a Listen button that reads the screen aloud. |
| **Where exactly is my field?** | Drop pins on a satellite map. Agronex estimates the area and keeps a separate plan for each farm. |

## See it

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="web/public/landing/soil-moisture.webp" alt="Illustration of soil moisture cells from dry to wet with one cell outlined">
      <br><b>How wet is the ground?</b><br>
      <sub>NASA SMAP soil moisture arrives in cells about 9 km wide. Your farm sits in one, and the app shows the date it was observed.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="web/public/landing/rain-cells.webp" alt="Illustration of rainfall cells with a band of heavier rain and one cell outlined">
      <br><b>Did it rain?</b><br>
      <sub>NASA GPM IMERG rainfall for the previous complete day, with a coverage check before any total is shown.</sub>
    </td>
  </tr>
</table>

## How it works

```mermaid
flowchart LR
    A[Find your farm<br>GPS, town or map pins] --> B[NASA POWER<br>rainy seasons]
    B --> C[Crop fit<br>weather vs growing window]
    C --> D[Five questions<br>about your farm]
    D --> E[Rotation plans<br>checked by the server]
    F[Forecast, SMAP, GPM] --> G[Daily check]
    H[Ghana MoFA prices] --> I[Income scenario]
    E --> I
```

1. **Find your farm.** GPS or a town search, with optional boundary pins. Area is estimated geodesically. Invalid self-crossing shapes are rejected.
2. **Detect the seasons.** Rainy seasons come from the rainfall curve itself, not fixed calendar months, so one or two seasons and mid-season dips are found from the data.
3. **Score the crops.** Each crop is compared with local temperature and water against its growing window. Long-cycle crops such as cocoa are flagged as not comparable instead of being ranked poorly.
4. **Plan the rotation.** A server-side constraint solver builds at least two valid options where they exist. If fewer valid plans exist, fewer are shown. Plans are never padded.
5. **Add the evidence.** Forecast, satellite soil moisture, satellite rainfall and recorded prices sit beside the plan, each labelled with its source.

## Why Agronex is different

- **Evidence over guesses.** Three NASA datasets (POWER, SMAP, GPM IMERG) sit beside an Open-Meteo forecast and recorded MoFA prices. Every reading names its source and date.
- **Language first.** Twi and Ewe, read-aloud, large text and high contrast are part of the core experience, not an afterthought.
- **Rotation, not just a crop picker.** Most tools stop at "grow this". Agronex plans the season after next, because soil health is how a farm stays productive.
- **Money-aware.** A crop that grows well but cannot sell helps no one, so plans sit beside recorded prices and an income scenario the farmer fills in.
- **Honest by design.** It says "not available" instead of inventing a number. It never presents a 9 km satellite cell as a sensor in your field, and it never tells anyone to irrigate.
- **No sign-up.** Anonymous by default. No passwords, no accounts.

## The honest part

Agronex is a student prototype built for NASA Space Apps. It supports a farmer's judgment and does not replace it. It does not guarantee yield, market returns or irrigation need, and it does not diagnose disease.

| Source | What it gives | What it is not |
|---|---|---|
| NASA POWER | Historical regional climate patterns | Current weather or soil measurements for a plot |
| NASA SMAP | Quality-filtered regional surface soil moisture, about 9 km | A field sensor or root-zone data |
| NASA GPM IMERG | Estimated regional rainfall, previous complete day | A rain gauge in your field |
| Open-Meteo | Numerical forecasts and a modelled topsoil estimate | NASA satellite observations |
| Ghana MoFA | Dated retail and wholesale price records | Today's price or a price forecast |

- Crop suitability scores use unvalidated prototype thresholds. They compare options and do not predict harvests.
- Income figures use dated prices and numbers the farmer enters. They are scenarios, not forecasts.
- Twi and Ewe are draft translations that native speakers have not reviewed. Most texts are not translated yet and show in English, and the app says so. Safety advice is written in English. When someone presses Listen in Twi or Ewe, a computer translates the text before reading it aloud. The list for reviewers is [docs/translation-review.csv](docs/translation-review.csv).
- SMAP and GPM need Google Earth Engine authentication. MoFA prices need a network refresh or a manual import. Until a record is loaded, the Market page shows no prices.

**Not yet claimed:** native-validated Twi and Ewe text and audio, push notifications, disease detection, verified Ghana crop yield ranges, price forecasting, crop-specific water-stress diagnosis, full perennial modelling, and a cloud-hosted multi-account service.

## Demo towns

The location step offers three demo towns with saved NASA POWER data: Tamale (one rainy season), Techiman (two) and Ho (two, the second short). The app labels a demo farm as a demo everywhere it appears. Live NASA data is used when it can be reached; the saved copy is only a fallback, and the app says when it used it. See [data/demo/README.md](data/demo/README.md).

## Run it in five minutes

You need Python 3.10 or newer, Node.js 20.19 or newer, and an internet connection.

**Linux and macOS**

```bash
git clone https://github.com/tyelenol/cropwise.git
cd cropwise
./cropwise.sh setup
./cropwise.sh build
./cropwise.sh backend
```

Open http://127.0.0.1:8000. The project page is at `/` and the app is at `/app`.

**Windows**

```powershell
git clone https://github.com/tyelenol/cropwise.git
cd cropwise
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
cd web
npm ci
npm run build
cd ..
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --reload
```

To change the app and see it at once, run `./cropwise.sh backend` and `./cropwise.sh frontend` in two terminals and open http://localhost:5173/app. More help is in [docs/LINUX_SETUP.md](docs/LINUX_SETUP.md).

**Tests**

```bash
./cropwise.sh test       # Python tests and code checks
./cropwise.sh test-app   # builds the app and walks through it in a real browser
```

GitHub runs the same checks on every pull request.

**Settings**

All settings are optional and listed in [.env.example](.env.example). A hosted copy should set `DATABASE_URL` to a PostgreSQL database. Without it, farms on Vercel are kept in temporary files and are lost when the server restarts, until the farmer's own phone sends them back. `GET /api/health` answers `"storage": "permanent"` once it is set up.

<details>
<summary><b>Turn on real NASA satellite data</b></summary>

Authorize a Google Earth Engine project and set `AGRONEX_EE_PROJECT` in your terminal. See [`docs/EARTH_ENGINE_SETUP.md`](docs/EARTH_ENGINE_SETUP.md). Never commit credentials. The `.gitignore` already excludes Earth Engine credential files, databases and virtual environments.
</details>

<details>
<summary><b>Turn on Ghana market prices</b></summary>

The server can fetch the official MoFA price file at most once a week. If MoFA blocks that, download the file and run `python tools/import_mofa_prices.py path/to/prices.csv`. The importer rejects an unfamiliar format instead of guessing crops, markets, units or prices. See [`docs/GHANA_MARKETS_SETUP.md`](docs/GHANA_MARKETS_SETUP.md).
</details>

<details>
<summary><b>API reference</b></summary>

Check status at `GET /api/integration-status`.

| Endpoint | Purpose |
|---|---|
| `GET /api/markets?crop=maize&market=Kumasi` | Recorded market prices |
| `POST /api/markets/refresh` | Refresh MoFA data |
| `GET /api/satellite?lat=6.6885&lon=-1.6244` | SMAP and GPM context (needs Earth Engine) |
| `GET /api/model-soil?lat=6.6885&lon=-1.6244` | Modelled topsoil moisture |
| `POST /api/markets/gross-margin` | Income scenario from a stored price and your numbers |
| `POST /api/rotation/finance` | Compare saved plans with your assumptions |
| `/api/climate`, `/api/suitability`, `/api/farm-profile`, `/api/rotation` | The five-stage workflow |
</details>

<details>
<summary><b>Help translate</b></summary>

Open [docs/translation-review.csv](docs/translation-review.csv) in a spreadsheet and fill in the "checked" columns, starting with the rows marked "yes" under "check first". `python tools/translation_review.py` rebuilds the list after the app changes and keeps what reviewers wrote. How texts reach the app is in [web/src/locales/README.md](web/src/locales/README.md).
</details>

<details>
<summary><b>Privacy and saved data</b></summary>

There are no accounts. Each browser gets a random visitor number, and its farms, answers and plans are saved on the device and on the server under that number. Anyone who has the number can read those farms, so treat this as a demo and not as secure storage. Deleting a farm, or pressing "Delete all my farm data" in Settings, removes it from both places.
</details>

## Built with

Python, FastAPI, SQLite or PostgreSQL, and pytest on the server. React, TypeScript, Vite, Tailwind CSS 4 and Leaflet in the app, which can be installed and opens without a connection. Google Earth Engine for satellite processing, and Khaya AI for Twi and Ewe speech.

## What comes next

1. Native-speaker review of Twi and Ewe text and audio, starting with the warnings.
2. Agronomist-validated crop thresholds, and a proper model for long-cycle crops such as cocoa.
3. Rain and dry-spell alerts that reach the farmer first.

## Team

Built for the NASA Space Apps Challenge by team **Agronex**.

## Acknowledgements

NASA POWER (Langley Research Center), NASA SMAP, NASA GPM IMERG, Google Earth Engine, Open-Meteo, the Ghana Ministry of Food and Agriculture (SRID), Khaya AI, Leaflet, OpenStreetMap and Esri imagery tiles.

Crop photos are openly licensed from Wikimedia Commons; each author and licence is listed in `web/public/crops/credits.json` and under "Photo credits" in the crop picker. The two Home photos come from Unsplash under the Unsplash License.

## License

MIT. See [LICENSE](LICENSE).
