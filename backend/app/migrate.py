"""Apply the PostgreSQL migrations in database/postgres/ in order:  python -m app.migrate

Each file runs once; applied files are recorded in app.schema_migrations. If someone already
applied 001 by hand (as in Thami's setup guide), it is detected and recorded, not run again.
"""

from __future__ import annotations

import os
from pathlib import Path

from sqlalchemy import text

ROOT = Path(os.environ.get("MATCHMADE_DB_DIR", Path(__file__).resolve().parents[2] / "database" / "postgres"))


def _files() -> list[Path]:
    return sorted((ROOT / "init").glob("*.sql")) + sorted((ROOT / "migrations").glob("*.sql"))


def migrate(engine) -> list[str]:
    if not ROOT.exists():
        raise RuntimeError(f"Can't find the SQL migrations at {ROOT}. Set MATCHMADE_DB_DIR.")
    applied_now: list[str] = []
    with engine.connect() as conn:
        conn.execute(text("CREATE SCHEMA IF NOT EXISTS app"))
        conn.execute(text(
            "CREATE TABLE IF NOT EXISTS app.schema_migrations "
            "(name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())"))
        conn.commit()
        done = {r[0] for r in conn.execute(text("SELECT name FROM app.schema_migrations"))}
        users_exist = conn.execute(text("SELECT to_regclass('app.users')")).scalar() is not None

        for path in _files():
            name = f"{path.parent.name}/{path.name}"
            if name in done:
                continue
            if name == "migrations/001_core.sql" and users_exist:
                # Applied by hand earlier: record it instead of running it twice.
                conn.execute(text("INSERT INTO app.schema_migrations (name) VALUES (:n)"), {"n": name})
                conn.commit()
                continue
            raw = conn.connection.driver_connection  # psycopg connection: runs the whole file as written
            raw.execute(path.read_text(encoding="utf-8"))
            raw.commit()
            conn.execute(text("INSERT INTO app.schema_migrations (name) VALUES (:n)"), {"n": name})
            conn.commit()
            applied_now.append(name)
    return applied_now


if __name__ == "__main__":
    from .db import engine

    if engine.url.get_backend_name() != "postgresql":
        print("DATABASE_URL is SQLite: nothing to migrate (tables are created automatically).")
    else:
        done = migrate(engine)
        print("Applied:", ", ".join(done) if done else "nothing new, the database is up to date.")
