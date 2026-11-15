# CropWise integration verification report — 15 November 2026

## Tested here

- Python regressions from original five-stage app and earlier farmer-first integration.
- New Ghana MoFA CSV parsing of a **test fixture** with crop, market, date, original unit, currency, price type; rejects unsupported schema and invalid/missing values.
- SQLite market persistence and date/staleness labeling.
- Ghana market-price lookup and gross-margin calculation from **explicit synthetic test assumptions** only.
- Financial scenario comparisons reject absent yields, costs, prices, and fallow costs; no fake revenue.
- SMAP/GPM APIs return `needs_setup` without a configured Earth Engine project.
- Validation rejects invalid geocoordinates.
- Satellite adapter tested with **mocked internal transport**, not actual satellite measurements.
- Modelled soil-water service tested with valid/absent provider fixture.
- All changed React TSX files pass TypeScript parser/transpilation syntax checks, but **not a complete production build**.

**Total: 104 Python tests passed.**

## Unable to verify here

- Live Google Earth Engine SMAP and GPM requests (requires an authorized project and credentials).
- The official Ghana MoFA CSV's actual column structure or a successful download (external download blocked here).
- Open-Meteo live weather and modelled soil-moisture API at the user's Ghana location (external network restricted here).
- `npm install` / `npm run build` / full browser journey (npm registry unreachable here).
- Accuracy of manual crop thresholds, real field boundaries, native-language speech, or observed Ghana crop prices.

**Conclusion:** This ZIP contains real backend integrations with honest unavailable states and an updated React UI. **It is not yet verified as a completely connected live production app.** Follow `README.md`, `docs/EARTH_ENGINE_SETUP.md` and `docs/GHANA_MARKETS_SETUP.md` on a connected computer to complete live verification.
