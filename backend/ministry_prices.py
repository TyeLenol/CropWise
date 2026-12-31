"""Reads the price file that the Ministry of Food and Agriculture (SRID) publishes.

The file has no unit column. For crops, prices are read as GH₵ per kg because the Ministry's
yearbook (Agriculture in Ghana, Facts and Figures 2024, table 7.1) gives wholesale prices per
tonne that agree with that and with no bag, bowl or bunch size. For example maize was GH₵ 9,286
per tonne in 2024, and the median in this 2025 file is 6.59. The app tells people that the unit
is our reading. Eggs, meat, fish, oils and processed foods are left out.
"""
from __future__ import annotations

import csv
import re
from collections import defaultdict
from datetime import datetime
from io import StringIO
from statistics import median

SOURCE = 'Ghana Ministry of Food and Agriculture (SRID), Commodity prices 04.11.25'
LAYOUT = {'region', 'district', 'market', 'commodity', 'price', 'market_day', 'type'}

# Name in the file -> name in the app. Kinds are kept apart, because their prices differ.
CROPS = {
    'white maize': 'Maize, white', 'maize yellow': 'Maize, yellow',
    'rice local perfumed': 'Rice, local perfumed', 'rice local non perfumed': 'Rice, local not perfumed',
    'sorghum': 'Sorghum', 'millet': 'Pearl millet', 'cowpea white': 'Cowpea, white', 'soya bean': 'Soybean',
    'groundnut red': 'Groundnut, red', 'unshelled groundnut': 'Groundnut, in the shell', 'bambara bean': 'Bambara groundnut',
    'cassava': 'Cassava', 'yam white': 'Yam, white', 'yam puna': 'Yam, puna', 'cocoyam': 'Cocoyam',
    'plantain apentu': 'Plantain, apentu', 'plantain apem': 'Plantain, apem',
    'sweet potato general white pinkish': 'Sweet potato, white or pink', 'sweet potato orange': 'Sweet potato, orange',
    'tomato local': 'Tomato, local', 'tomato navrongo': 'Tomato, Navrongo', 'garden egg': 'Garden egg',
    'okro fresh': 'Okra, fresh', 'onion': 'Onion', 'cabbage': 'Cabbage', 'carrot': 'Carrot', 'lettuce': 'Lettuce',
    'ginger': 'Ginger', 'watermelon': 'Watermelon', 'pineapple': 'Pineapple', 'alefu amaranthus': 'Amaranth greens (alefu)',
    'fresh pepper bonnet': 'Chilli pepper, fresh bonnet', 'fresh pepper legon 18': 'Chilli pepper, fresh Legon 18',
    'dried pepper legon 18': 'Chilli pepper, dried Legon 18', 'banana local': 'Banana, local', 'banana exotic': 'Banana, exotic',
}
# The same market is spelled up to 13 ways. The first word that matches gives its name.
MARKETS = (
    ('agbogbloshie', 'Agbogbloshie, Accra'), ('makola', 'Makola, Accra'), ('tuesday', 'Tuesday Market, Accra'), ('tema', 'Tema Community One'),
    ('goaso', 'Goaso'), ('obuasi', 'Obuasi Central'), ('nana boso', 'Nana Bosomah, Sunyani'), ('kintampo', 'Kintampo'),
    ('techiman', 'Techiman'), ('mankessim', 'Mankessim'), ('agatha', 'Agatha Market, Koforidua'), ('koforidua', 'Koforidua Central'),
    ('ho central', 'Ho Central'), ('gbintiri', 'Gbintiri'), ('nkwanta', 'Nkwanta'), ('bamboi', 'Bamboi'), ('bolga', 'Bolgatanga'),
    ('garu', 'Garu'), ('wa market', 'Wa'), ('bibiani', 'Bibiani'),
)
FAR_OFF = 3  # A price over 3 times, or under a third of, the usual price is likely a typing mistake.


def _simple(text) -> str:
    return re.sub(r'\s+', ' ', str(text or '').strip().casefold())


def _market(name) -> str | None:
    name = _simple(name)
    return next((label for word, label in MARKETS if word in name), None)


def is_ministry_file(content: str) -> bool:
    header = {_simple(h) for h in content.lstrip('\ufeff').split('\n', 1)[0].split(',')}
    return LAYOUT <= header and 'unit' not in header


def read(content: str) -> list[dict]:
    """The latest price of each crop in each market, retail and wholesale apart."""
    rows, usual = [], defaultdict(list)
    for raw in csv.DictReader(StringIO(content.lstrip('\ufeff'))):
        row = {_simple(k): v for k, v in raw.items() if k}
        crop, market, kind = CROPS.get(_simple(row['commodity'])), _market(row['market']), _simple(row['type'])
        try:
            price = float(row['price'])
            observed = datetime.strptime(row['market_day'].strip(), '%Y-%m-%d').date().isoformat()
        except (ValueError, AttributeError):
            continue
        if not crop or not market or kind not in ('retail', 'wholesale') or not 0 < price < 100_000:
            continue
        usual[crop, kind].append(price)
        rows.append({'source': SOURCE, 'crop': crop, 'market': market, 'observed': observed,
                     'price': round(price, 2), 'unit': 'kg', 'priceType': kind, 'currency': 'GHS'})
    middle = {key: median(prices) for key, prices in usual.items()}
    latest: dict[tuple, dict] = {}
    for row in rows:
        typical = middle[row['crop'], row['priceType']]
        if not typical / FAR_OFF <= row['price'] <= typical * FAR_OFF:
            continue
        key = (row['crop'], row['market'], row['priceType'])
        if key not in latest or row['observed'] > latest[key]['observed']:
            latest[key] = row
    return sorted(latest.values(), key=lambda r: (r['crop'], r['market'], r['priceType']))
