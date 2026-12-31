"""Download NASA POWER responses for the demo towns into data/demo/nasa_power_snapshots.json.

Run from the repository root:  python tools/fetch_demo_snapshots.py
The responses are saved exactly as NASA returns them. Nothing is edited or estimated.
"""
import asyncio
import json
import os
import sys
import tempfile
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
os.environ.setdefault('AGRONEX_DATA_DIR', tempfile.mkdtemp())  # keep the user's cache untouched

from backend import climate  # noqa: E402

TOWNS = {'tamale': (9.40, -0.84), 'techiman': (7.59, -1.93), 'ho': (6.60, 0.47)}


async def main():
    today = date.today()
    end = today.year - 1
    start = end - 4
    out = {}
    for name, (lat, lon) in TOWNS.items():
        entry = {}
        for dataset in ('monthly', 'climatology'):
            entry[dataset], _ = await climate.cached_power_call(dataset, lat, lon, start, end)
        out[name] = {'latitude': lat, 'longitude': lon, 'start_year': start, 'end_year': end,
                     'fetched': today.isoformat(), **entry}
        print(name, 'ok')
    target = ROOT / 'data' / 'demo' / 'nasa_power_snapshots.json'
    target.write_text(json.dumps(out, separators=(',', ':')))
    print('wrote', target)


if __name__ == '__main__':
    asyncio.run(main())
