# CropWise — Real-data integration status (15 November 2026)

This document distinguishes **connected production data**, **verified external sources not yet integrated**, and **experimental ideas**. Do not present example figures as observations or treat gridded data as a field sensor.

## Connected in this demo

| Information | Provider | Where | Notes |
|---|---|---|---|
| Historical climate and rainfall seasons | NASA POWER | Existing `/api/climate` | Preserves previous original five-stage calculations, with caching. |
| Current conditions and 7-day weather forecast | Open-Meteo | New `/api/weather` | Backend request, 15-minute cache, source/observation time shown; model forecast, **not NASA observations**. No fake fallback. |
| Farm boundary geometry and approximate area | Farmer-drawn polygon | `/api/mapped-farms` | Estimated geometry, not a legal land survey or authenticated private record. |

## NASA SMAP soil moisture — candidate, **not connected**

- NSIDC SMAP mission: https://nsidc.org/data/smap
- Enhanced Level-3 9-km daily grid, v6: https://nsidc.org/data/spl3smp_e/versions/6
- Earth Engine catalog: https://developers.google.com/earth-engine/datasets/catalog/NASA_SMAP_SPL3SMP_E_006
- SMAP AppEEARS point/area sample help: https://nsidc.org/data/user-resources/help-center/how-extract-point-and-area-data-samples-using-appeears

SMAP products often need a free NASA Earthdata login and gridded HDF5 or service processing. Observations are not direct measurements of each Ghanaian farm. A 9-km posted grid must **not** be represented as 9-metre/plot-level accuracy; input observations have coarser effective footprints. Appropriate use: **regional context**, longer-term departures from normal, and combined advisory evidence. Use recent data dates, data quality flags, provenance, and honest uncertainty. Do not automatically instruct farmers to water from SMAP alone.

## Ghana agricultural commodity prices — candidate, **not connected**

- Ghana Ministry of Food and Agriculture (MoFA) Statistics, Research and Information Directorate datasets: https://srid.mofa.gov.gh/datasets
- Official commodity-price download page: https://srid.mofa.gov.gh/node/18
- One published CSV download (November 2025): https://srid.mofa.gov.gh/sites/default/files/uploaded_resources/Commodity%20prices%20_04.11.25.csv
- MoFA production/yield datasets are also listed on its data portal.
- WFP VAM DataBridges API client: https://github.com/WFP-VAM/DataBridgesAPIClient (some market-price endpoints require permissions).

The identified official CSV is **historical**, not guaranteed current. Before connection, validate its schema, market coverage, product names, original price units, retail/wholesale classification, observation dates, and license; then cache and display the latest *verified* observation, **not a made-up live price**. A profit estimate also needs field area, realistic local yield ranges, and production costs. When these are absent, show “not enough information to estimate income.” Do not conflate wholesale, retail and farmgate prices.

## Still not connected

NASA GPM IMERG, Landsat, ECOSTRESS, FAO GAEZ, SoilGrids, pest identification and verified local-language TTS/translations. Their names in UI/docs are future data integrations, **not present functionality**.

## Suggested next two tasks

1. Connect published MoFA CSV through a robust backend importer with a timestamped provenance and unit normalization; show last-known verified prices rather than live prices if stale.
2. Connect daily regional SMAP through either NASA Earthdata / NSIDC or appropriately authorized Earth Engine with caching and quality controls. Label grid-level estimates and never present an unsupported plot-level irrigation command.
