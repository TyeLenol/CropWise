"""Load backend-only settings from project-root .env. Never expose key values."""
from pathlib import Path
import os
from dotenv import load_dotenv
ROOT=Path(__file__).resolve().parents[1]
load_dotenv(ROOT/'.env', override=False)

def khaya_key()->str:
    return os.getenv('CROPWISE_KHAYA_SUBSCRIPTION_KEY','').strip()

def khaya_monthly_limit()->int:
    try: return max(0,int(os.getenv('CROPWISE_KHAYA_MONTHLY_CALL_LIMIT','90')))
    except ValueError: return 90
