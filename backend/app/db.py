"""Database engine and session.

PostgreSQL: tables live in the `app` schema and come from the SQL migrations (python -m app.migrate).
SQLite (no Docker): the same tables are created from the models, without the schema prefix.
"""

from __future__ import annotations

from collections.abc import Iterator

from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from .config import get_settings


class Base(DeclarativeBase):
    pass


def is_sqlite(url: str) -> bool:
    return url.startswith("sqlite")


def make_engine(url: str, **kwargs):
    if is_sqlite(url):
        engine = create_engine(url, connect_args={"check_same_thread": False}, **kwargs)

        @event.listens_for(engine, "connect")
        def _fk_on(dbapi_conn, _):
            dbapi_conn.execute("PRAGMA foreign_keys=ON")

        # SQLite has no schemas: map app.users to users.
        return engine.execution_options(schema_translate_map={"app": None})
    return create_engine(url, pool_pre_ping=True, **kwargs)


def prepare_database(engine) -> None:
    """Make sure the tables exist: migrations on PostgreSQL, create_all on SQLite."""
    from . import models  # noqa: F401  (registers the tables)

    if is_sqlite(str(engine.url)):
        from sqlalchemy import inspect

        insp = inspect(engine)
        if insp.has_table("users") and "deleted_at" not in {c["name"] for c in insp.get_columns("users")}:
            raise RuntimeError(
                "Your local SQLite database is from an older version. Delete backend/matchmade.db, "
                "then run `python -m app.seed` again.")
        Base.metadata.create_all(engine)
    else:
        from .migrate import migrate

        migrate(engine)


engine = make_engine(get_settings().database_url)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def get_db() -> Iterator[Session]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
