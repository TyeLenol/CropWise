# NASA Space Apps 2026 — 24 Resource Links for Claude (REGENERATED v2)

## Verified resource-list provenance

**Rebuilt 15 November 2026.** The official page returned a gateway error during this retrieval, so the listed destinations were cross-checked against the [NASA Space Apps 2026 challenge listing mirrored by HackAthlone](https://hackathlone.com/challenges/adapting-farms-with-nasa-data). This is a local-event mirror, not the NASA primary domain; it explicitly displays **24 entries: 22 under NASA data and resources + 2 under partner agency resources**. The original NASA challenge text is also available on [the official challenge summary page](https://www.spaceappschallenge.org/2026/challenges/field-shift-adapting-farms-with-nasa-data/). These are resource *landing pages*, not guaranteed direct API endpoints. Some links require accounts, product selection, or special access.

## Direct resources list for CropWise / Claude

**Official challenge resources page:** https://www.spaceappschallenge.org/2026/challenges/adapting-farms-with-nasa-data/?tab=resources

**Matching local-event mirror (the source used to recover destination links when the official page returned an error):** https://hackathlone.com/challenges/adapting-farms-with-nasa-data

**Source note:** The 2026 challenge resource listing includes 24 *resource entries*: 22 listed under “NASA data and resources” (some are non-NASA third-party sources) and 2 listed under “Space agency partner resources.” Landsat's entry also includes separate links to MODIS and VIIRS. Links below reproduce the listed destinations, not necessarily a working public dataset API; evaluate documentation, login, licensing, coverage, and product versions before integration.

## A. NASA data and resources — 22 entries

1. **Soil Moisture Active Passive (SMAP)** — https://www.earthdata.nasa.gov/data/platforms/space-based-platforms/smap
   - Surface soil-moisture estimates; relevant to regional drought/water-stress assessment. **CropWise priority: HIGH.** Satellite footprint may be far larger than an individual farm.
2. **Global Precipitation Measurement (GPM) & IMERG** — https://gpm.nasa.gov/data
   - Recent and historical rainfall; useful for rainfall anomalies, extreme precipitation and erosion exposure. **Priority: VERY HIGH.**
3. **Landsat + MODIS / VIIRS (reflectance/NDVI/vegetation)**
   - Landsat: https://earthexplorer.usgs.gov/
   - MODIS: https://lpdaac.usgs.gov/products/
   - VIIRS: https://search.earthdata.nasa.gov/search?q=VIIRS
   - Vegetation vigor, land cover and temporal patterns. **Priority: HIGH.** Check cloud cover and revisit frequency.
4. **NASA POWER (Agroclimatology & Meteorological Data)** — https://power.larc.nasa.gov/
   - Historical rainfall, temperature, radiation and related climate metrics. **Priority: ALREADY INTEGRATED in the existing prototype.**
5. **Shuttle Radar Topography Mission (SRTM)** — https://www.earthdata.nasa.gov/data/instruments/srtm
   - Elevation/slope indicators and possible runoff/erosion context. **Priority: MEDIUM.**
6. **ECOSTRESS** — https://ecostress.jpl.nasa.gov/data
   - Land-surface temperature and evapotranspiration products, potentially informative for plant/water stress. **Priority: MEDIUM/FUTURE.**
7. **USDA Ag Data Commons** — https://www.nal.usda.gov/services/agdatacommons
   - U.S. agricultural datasets. **Priority for Ghana: LOW** unless a globally applicable resource is identified.
8. **Web Soil Survey (WSS)** — https://websoilsurvey.nrcs.usda.gov/app/
   - Detailed **U.S.** soil maps. **Priority for Ghana: NOT SUITABLE as primary soil map.**
9. **Cropland Data Layer (CDL): CropScape** — https://nassgeodata.gmu.edu/CropScape/
   - **U.S.** crop classifications. **Priority for Ghana: NOT SUITABLE.** Link may redirect to a sign-in service.
10. **PRISM Climate Data** — https://prism.oregonstate.edu/
    - Primarily **U.S.** high-resolution climate products. **Priority for Ghana: NOT SUITABLE.**
11. **USDA NRCS SSURGO / STATSGO2 Soil Data** — https://www.nrcs.usda.gov/resources/data-and-reports/soils
    - **U.S.** detailed soil surveys. **Priority for Ghana: NOT SUITABLE.**
12. **National Agriculture Imagery Program (NAIP)** — https://naip-usdaonline.hub.arcgis.com/
    - High-resolution **U.S.** aerial imagery. **Priority for Ghana: NOT SUITABLE.**
13. **USGS National Land Cover Database (NLCD)** — https://www.usgs.gov/centers/eros/science/national-land-cover-database
    - **U.S.** land-cover data. **Priority for Ghana: NOT SUITABLE.**
14. **NLDAS / GLDAS Land Data Assimilation Systems** — https://www.earthdata.nasa.gov/
    - Land-surface meteorology and modeled soil moisture; **GLDAS has global relevance** while NLDAS is North-America-focused. **Priority: MEDIUM, investigate GLDAS.** The listed URL is a generic Earthdata homepage: search for GLDAS.
15. **FAO Global Agro-Ecological Zones (GAEZ)** — https://gaez.fao.org/
    - Global crop-climate suitability and yield-potential estimates. **Priority: VERY HIGH** for validating CropWise crop suitability assumptions.
16. **CoCoRaHS (Community Rain/Snow Observations)** — https://www.cocorahs.org/Maps
    - Citizen rainfall observations focused on North America. **Priority for Ghana: LOW.**
17. **USGS National Water Information Systems (NWIS)** — https://waterdata.usgs.gov/nwis
    - **U.S.** water and groundwater data. **Priority for Ghana: NOT SUITABLE.**
18. **USDA AMS Market News** — https://www.ams.usda.gov/market-news
    - Commodity prices for **U.S.** markets. **Priority for Ghana: NOT SUITABLE as local price feed.**
19. **USDA NASS QuickStats** — https://quickstats.nass.usda.gov/
    - **U.S.** agricultural production/yield statistics. **Priority for Ghana: NOT SUITABLE as local yield source.**
20. **OpenET** — https://openetdata.org/
    - Field-scale evapotranspiration estimates with substantial western U.S. coverage. **Priority for Ghana: generally NOT SUITABLE** for operational coverage; check product geography.
21. **USFS LANDFIRE** — https://www.landfire.gov/
    - Landscape/vegetation datasets primarily for the **U.S.** **Priority for Ghana: NOT SUITABLE.**
22. **Global Ecosystem Dynamics Investigation (GEDI)** — https://gedi.umd.edu/data
    - Canopy structure and biomass. **Priority: OPTIONAL** for tree crops/agroforestry, not the core seasonal rotation engine.

## B. Space agency partner resources — 2 entries

23. **Copernicus Sentinel-2 (European Space Agency)** — https://dataspace.copernicus.eu/
    - 10–20 m multispectral imagery, vegetation indices, field context. **Priority: VERY HIGH** for farm-mapping and historical vegetation.
24. **ERA5: ECMWF Reanalysis** — https://cds.climate.copernicus.eu/datasets/reanalysis-era5-single-levels?tab=overview
    - Global hourly weather reanalysis. **Priority: MEDIUM** for historical reference and gap filling; **not a daily weather forecast feed**.

## Most useful links to start with for CropWise in Ghana

1. NASA POWER — https://power.larc.nasa.gov/ (existing historical climate input)
2. GPM & IMERG — https://gpm.nasa.gov/data (near-recent rain monitoring and rainfall stress)
3. SMAP — https://www.earthdata.nasa.gov/data/platforms/space-based-platforms/smap (regional soil moisture)
4. Sentinel-2 — https://dataspace.copernicus.eu/ (higher-resolution imagery; farm context)
5. Landsat — https://earthexplorer.usgs.gov/ (historical vegetation and land observations)
6. FAO GAEZ — https://gaez.fao.org/ (scientific benchmarking for crop suitability)
7. SRTM — https://www.earthdata.nasa.gov/data/instruments/srtm (terrain/slope)
8. GLDAS — https://www.earthdata.nasa.gov/ (search the catalogue; global land-state model)

## Claude handoff instructions

These URLs were listed in the challenge's **Resources** section. Before proposing any integration:

- Prioritize datasets that actually cover Ghana; many listed USDA products are U.S.-only.
- Verify **access method, temporal availability/latency, spatial resolution, API/export format, credentials and licence** from official documentation.
- Do not equate high-resolution imagery with near-real-time soil-moisture measurement. Explain the native observation footprint and update timestamp.
- Distinguish observed data, modeled reanalysis, weather forecasts, proxy indices, and farmer-reported measurements.
- Do not display synthetic rainfall, prices or crop yields as real measurements.
- Preserve the existing NASA POWER integration unless there is a verified reason to change it.
- The CropWise project primarily targets Ghanaian rain-fed farmers and must compare multiple rotation strategies by soil health, weather risks, and **financial trade-offs** in an accessible Twi/Ga/Ewe/English mobile interface.
- Document which NASA dataset(s) the final project actually uses, and cite the corresponding data products in the Space Apps submission. The resource list is a discovery list, not a claim that every source has been integrated.

**Retrieved November 15, 2026.**


---

## Additional Ghana-relevant sources (NOT part of the 24 official resource entries)

These are useful leads for CropWise, but **not** officially numbered challenge resources. Check licensing, coverage, timeliness, public access and data formats before integrating.

- **Ghana Ministry of Food and Agriculture / SRID:** https://srid.mofa.gov.gh/ — Ghanaian crop production and available market-price statistics. Validate the observation dates; many published tables may be historical rather than live.
- **Ghana Meteorological Agency (GMet):** https://www.meteo.gov.gh/ — Ghana-focused forecasts and agricultural advisories. Verify whether a machine-readable/public API is available before planning an integration.
- **ISRIC SoilGrids:** https://soilgrids.org/ — global modeled soil-property estimates, not measured field-level lab tests. Verify current API access and terms separately.
- **Open-Meteo weather forecast API:** https://open-meteo.com/en/docs — a possible supplemental forecast source for short-term dashboards. Forecast data are **not** NASA observations.
- **FAO GAEZ:** https://gaez.fao.org/ — already in the 24 challenge resources, relevant for crop suitability comparison and validation.

### What to tell Claude

> Use these links to research datasets. For each integrated source, cite the *specific product* and verify Ghana coverage, measurement or model type, spatial footprint, refresh delay, historic availability, API access, licence, and how missing data are handled. Integrate only the sources necessary for a trustworthy demo. Keep farmer decisions voluntary and make risks/trade-offs understandable in Twi, Ga, Ewe and English, with reviewed audio/visual accessibility. Do not claim that source links are already connected to CropWise.
