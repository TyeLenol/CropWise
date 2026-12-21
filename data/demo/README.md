# Demo towns: saved NASA POWER data

`nasa_power_snapshots.json` holds unmodified NASA POWER API responses (community `AG`,
monthly 2021–2025 and the long-term climatology) for three Ghanaian towns, downloaded
on 2026-12-21 with `tools/fetch_demo_snapshots.py`:

| Demo town | Lat, lon | Rainy seasons NASA POWER shows |
|---|---|---|
| Tamale, Northern Region | 9.40, -0.84 | One, May to Oct |
| Techiman, Bono East | 7.59, -1.93 | Two, Mar to Jun and Aug to Nov |
| Ho, Volta | 6.60, 0.47 | Two, Mar to Jul and Sep to Oct |

The backend uses a saved copy only when the live NASA call fails, and then says so in the
climate warnings. Live data always wins. Re-run the tool to refresh the copies.

Source: NASA Langley Research Center POWER Project, https://power.larc.nasa.gov/
