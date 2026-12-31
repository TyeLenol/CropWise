# Agronex — Connect genuine Ghana commodity prices

Agronex does not use sample values in normal operation. Historical price data is used only if actual source records have been downloaded and validated.

## Option A: from the server

The server tries the **official MoFA SRID** file at most once a week:

- Catalog page: <https://srid.mofa.gov.gh/node/18>
- File: <https://srid.mofa.gov.gh/sites/default/files/uploaded_resources/Commodity%20prices%20_04.11.25.csv>

The listing was dated November 2025 when checked. These are **historical observations**, not today's prices or predicted farmgate prices.

## Option B — Local import if the website blocks automated downloads

1. Open the official MoFA page in Chrome and download its CSV.
2. Place it on your computer.
3. From the Agronex project folder, run:

   ```bash
   python tools/import_mofa_prices.py path/to/prices.csv
   ```

4. Reopen Agronex, then open **Market** and search for a crop or a market.

The importer accepts common long-format columns equivalent to `commodity,market,price,unit,date,price_type,currency`. **The current official file's actual CSV column schema could not be downloaded and verified in this development environment.** If MoFA uses a different layout (e.g., a multi-row header or cross-tab), the importer will reject it with a clear message instead of inventing prices. In that case, adapt the mapping only after inspecting the real data.

## Financial comparison and quality requirements

- Date, market, original unit and price type are shown.
- Unknown bag/bunch sizes are **not** converted to kilograms.
- The `GHS/kg` gross-margin calculator works only when a genuinely comparable per-kg observation exists, and the **farmer enters their own area, expected yield and costs**.
- A record older than 30 days is marked stale.
- Retail and wholesale prices may differ significantly from farmgate prices.
- Seasonal future prices, yields and expenses are **not predicted**.
- No output is shown when information is incomplete.

### Future higher-fidelity improvements

- More recent MoFA observations or a licensed market-data API.
- Verified MoFA crop-specific yield ranges (not copied blindly from regional averages).
- Crop-specific expenses, local transport cost and farmgate discounts.
- Native Ghanaian crop names and market search terms.

References:
- <https://srid.mofa.gov.gh/node/18>
- <https://srid.mofa.gov.gh/datasets>
- <https://srid.mofa.gov.gh/node/49>
