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


# AGRONEX_ is the documented prefix. The other two are what earlier versions used.
PREFIXES = ('AGRONEX_', 'Agronex_', 'CROPWISE_')


def _from_dotenv(name: str) -> str:
    return next((v for v in (_dotenv_value(p + name) for p in PREFIXES) if v), '')


def _from_environment(name: str) -> str:
    return next((v for v in (os.getenv(p + name, '').strip() for p in PREFIXES) if v), '')


def khaya_key() -> str:
    # The local .env is intentionally authoritative for local development.
    # Production deployments without .env still use server environment vars.
    return _from_dotenv('KHAYA_SUBSCRIPTION_KEY') or _from_environment('KHAYA_SUBSCRIPTION_KEY')


def khaya_key_source() -> str:
    """A safe diagnostic: where a key was found, not the key itself."""
    if _from_dotenv('KHAYA_SUBSCRIPTION_KEY'):
        return 'backend .env'
    return 'server environment' if _from_environment('KHAYA_SUBSCRIPTION_KEY') else 'none'


def khaya_monthly_limit() -> int:
    raw = _from_dotenv('KHAYA_MONTHLY_CALL_LIMIT') or _from_environment('KHAYA_MONTHLY_CALL_LIMIT') or '90'
    try:
        return max(0, int(raw))
    except (ValueError, TypeError):
        return 90


def is_hosted() -> bool:
    return bool(os.getenv('VERCEL') or os.getenv('AWS_LAMBDA_FUNCTION_NAME'))


def allowed_origins() -> list[str]:
    raw = os.getenv('AGRONEX_ALLOWED_ORIGINS', 'https://agronex-farmers-choice.vercel.app,http://localhost:5173,http://127.0.0.1:5173')
    return [o.strip().rstrip('/') for o in raw.split(',') if o.strip()]


def earth_engine_project() -> str:
    # The mixed-case name is the one earlier versions documented.
    return (os.getenv('AGRONEX_EE_PROJECT') or os.getenv('Agronex_EE_PROJECT') or '').strip()


def get_data_dir() -> Path:
    target = Path(os.getenv('AGRONEX_DATA_DIR') or ROOT / 'data')
    if not os.getenv('AGRONEX_DATA_DIR') and is_hosted():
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
