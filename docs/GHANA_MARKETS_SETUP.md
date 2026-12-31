# Agronex — Connect genuine Ghana commodity prices

Agronex does not use sample values in normal operation. Historical price data is used only if actual source records have been downloaded and validated.

## Prices that ship with the app

`data/prices/official.csv` holds the latest crop prices from the Ministry's file, and the server loads it when it has no prices yet. [Its README](../data/prices/README.md) says what was kept and why prices are read as GH₵ per kg, although the Ministry's file states no unit.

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

The importer reads the Ministry's layout, and other files with columns such as `commodity,market,price,unit,date,price_type`. It rejects anything else with a clear message instead of guessing.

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
