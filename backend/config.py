"""Read backend-only configuration without ever returning secrets to clients.

The FastAPI server is long-running whereas setup/Khaya test commands start a
new Python process. Reading the private Khaya key from the project-root .env
on demand ensures both processes see edits made while the app is running.
"""
from pathlib import Path
import os
from dotenv import dotenv_values, load_dotenv

def find_root() -> Path:
    base = Path(__file__).resolve().parents[1]
    if (base / 'data' / 'crops.json').is_file():
        return base
    for cand in [Path.cwd(), Path(__file__).resolve().parent, Path(__file__).resolve().parent.parent, Path('/var/task'), Path('/var/task/api')]:
        if (cand / 'data' / 'crops.json').is_file():
            return cand
    return base


ROOT = find_root()
ENV_FILE = ROOT / '.env'
# Keep non-Khaya integrations compatible with their existing environment setup.
load_dotenv(ROOT/'.env', override=False)


def _dotenv_value(name: str) -> str:
    """Fetch a current value from disk, rather than the startup snapshot."""
    if not ENV_FILE.is_file():
        return ''
    try:
        return (dotenv_values(ENV_FILE).get(name) or '').strip()
    except (OSError, UnicodeError, ValueError):
        return ''


def khaya_key() -> str:
    # The local .env is intentionally authoritative for local development.
    # Production deployments without .env still use server environment vars.
    return (
        _dotenv_value('AGRONEX_KHAYA_SUBSCRIPTION_KEY')
        or _dotenv_value('CROPWISE_KHAYA_SUBSCRIPTION_KEY')
        or os.getenv('AGRONEX_KHAYA_SUBSCRIPTION_KEY', '').strip()
        or os.getenv('CROPWISE_KHAYA_SUBSCRIPTION_KEY', '').strip()
    )


def khaya_key_source() -> str:
    """A safe diagnostic: where a key was found, not the key itself."""
    if _dotenv_value('AGRONEX_KHAYA_SUBSCRIPTION_KEY') or _dotenv_value('CROPWISE_KHAYA_SUBSCRIPTION_KEY'):
        return 'backend .env'
    if os.getenv('AGRONEX_KHAYA_SUBSCRIPTION_KEY', '').strip() or os.getenv('CROPWISE_KHAYA_SUBSCRIPTION_KEY', '').strip():
        return 'server environment'
    return 'none'


def khaya_monthly_limit() -> int:
    raw = (
        _dotenv_value('AGRONEX_KHAYA_MONTHLY_CALL_LIMIT')
        or _dotenv_value('CROPWISE_KHAYA_MONTHLY_CALL_LIMIT')
        or os.getenv('AGRONEX_KHAYA_MONTHLY_CALL_LIMIT')
        or os.getenv('CROPWISE_KHAYA_MONTHLY_CALL_LIMIT', '90')
    )
    try:
        return max(0, int(raw))
    except (ValueError, TypeError):
        return 90


def get_data_dir() -> Path:
    target = ROOT / 'data'
    if os.getenv('VERCEL') or os.getenv('AWS_LAMBDA_FUNCTION_NAME'):
        target = Path('/tmp/Agronex_data')
    try:
        target.mkdir(parents=True, exist_ok=True)
        test_file = target / '.write_test'
        test_file.touch()
        test_file.unlink()
    except (OSError, PermissionError):
        target = Path('/tmp/Agronex_data')
        target.mkdir(parents=True, exist_ok=True)

    if target != ROOT / 'data' and (ROOT / 'data').is_dir():
        import shutil
        for seed_file in (ROOT / 'data').glob('*.sqlite3'):
            dest = target / seed_file.name
            if not dest.exists():
                try:
                    shutil.copy2(seed_file, dest)
                except Exception:
                    pass
    return target
