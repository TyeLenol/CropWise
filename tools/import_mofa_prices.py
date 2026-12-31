"""Local import when the official Ghana MoFA download is blocked by network conditions.
Run from project root: python tools/import_mofa_prices.py "C:\\Downloads\\official_prices.csv"
"""
from pathlib import Path
import argparse
import csv
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from backend.market_data import BUNDLED, import_csv, normalize_rows

parser=argparse.ArgumentParser(description='Import a genuine MoFA CSV without inventing prices.')
parser.add_argument('csv',type=Path, help='Path to the downloaded official CSV')
parser.add_argument('--date',default='2025-11-04', help='Source document date YYYY-MM-DD (only when confirmed)')
parser.add_argument('--bundle',action='store_true', help='Also replace data/prices/official.csv, which ships with the app')
args=parser.parse_args()
try:
    content=args.csv.read_bytes()
    try: raw=content.decode('utf-8-sig')
    except UnicodeDecodeError: raw=content.decode('cp1252')
    print(import_csv(raw,document_date=args.date))
    if args.bundle:
        with BUNDLED.open('w',encoding='utf-8',newline='') as file:
            writer=csv.writer(file,lineterminator='\n')
            writer.writerow(['crop','market','date','price_type','price_ghs','unit'])
            writer.writerows([r['crop'],r['market'],r['observed'],r['priceType'],r['price'],r['unit']] for r in normalize_rows(raw,document_date=args.date))
except (OSError,ValueError) as exc:
    raise SystemExit(f'Import rejected: {exc}')
