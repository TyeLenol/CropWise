# Market prices

`official.csv` comes from the Ministry of Food and Agriculture (SRID): [Agricultural Commodity Prices](https://srid.mofa.gov.gh/node/18), file "Commodity prices 04.11.25", downloaded on 31 December 2026. It covers April to October 2025.

It keeps the latest price of each crop in each market, with retail and wholesale apart. Left out: eggs, meat, fish, oils and processed foods, rows without a market name, and prices over three times or under a third of the usual price for that crop.

**The unit is our reading.** The Ministry's file does not state one. `backend/ministry_prices.py` explains why prices are read as GH₵ per kg, and the app tells farmers the same.

To use a newer file, run `python tools/import_mofa_prices.py path/to/file.csv --bundle`.
