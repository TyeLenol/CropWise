"""One place that opens databases.

Farms, profiles, plans, usage counts and caches go to a hosted Postgres database
when DATABASE_URL (or POSTGRES_URL) is set. Without it each store keeps its own
SQLite file, which suits one computer. On Vercel those files are temporary, so a
hosted database is what keeps farmers' data after a server restart.
"""
from __future__ import annotations

from contextlib import contextmanager
import logging
import os
import re
import sqlite3
from pathlib import Path

log = logging.getLogger('agronex.storage')
_ready: set[tuple[str, tuple[str, ...]]] = set()


def database_url() -> str:
    return (os.getenv('DATABASE_URL') or os.getenv('POSTGRES_URL') or '').strip()


def is_durable() -> bool:
    """False when saved farms can disappear, as on a serverless host without a hosted database."""
    if database_url():
        return True
    return not (os.getenv('VERCEL') or os.getenv('AWS_LAMBDA_FUNCTION_NAME'))


class _Postgres:
    """Accept the same `?` placeholders as sqlite3, so queries are written once."""

    def __init__(self, con):
        self._con = con

    def execute(self, sql, params=()):
        return self._con.execute(re.sub(r'\?', '%s', sql.replace('%', '%%')) if params else sql, params or None)


def _open(path: Path):
    url = database_url()
    if url:
        import psycopg
        # prepare_threshold=None keeps this usable behind connection poolers.
        con = psycopg.connect(url, connect_timeout=10, prepare_threshold=None, client_encoding='utf8')
        return con, _Postgres(con), url
    path.parent.mkdir(parents=True, exist_ok=True)
    fresh = not path.exists()
    con = sqlite3.connect(path, timeout=10)
    if fresh:
        _ready.difference_update({k for k in _ready if k[0] == str(path)})
    return con, con, str(path)


@contextmanager
def connect(path, schema: tuple[str, ...], migrate=None):
    """Open, prepare tables once, commit on success, roll back on error, always close."""
    con, db, target = _open(Path(path))
    try:
        if (target, schema) not in _ready:
            if database_url():
                # Two servers starting together would otherwise both create the tables, and one would fail.
                db.execute('SELECT pg_advisory_xact_lock(748213)')
            for statement in schema:
                db.execute(statement)
            # Older SQLite files may lack newer columns. Postgres starts complete.
            if migrate and not database_url():
                migrate(db)
            con.commit()
            _ready.add((target, schema))
        yield db
        con.commit()
    except BaseException:
        con.rollback()
        raise
    finally:
        con.close()


def check() -> bool:
    """Used by /api/health."""
    from backend import farm_profile
    try:
        with farm_profile.db() as db:
            db.execute('SELECT 1').fetchone()
        return True
    except Exception:
        log.exception('Database check failed')
        return False
