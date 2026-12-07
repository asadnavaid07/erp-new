
import logging
import os
import shutil
from pathlib import Path

from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, sessionmaker

raw_db_url = (
    os.getenv("DATABASE_URL")
    or os.getenv("POSTGRES_URL")
    or os.getenv("PROCUREMENT_DATABASE_URL")
)

engine = None

if raw_db_url:
    # Normalize postgres:// or postgresql:// for SQLAlchemy 2.1+ with psycopg2-binary
    if raw_db_url.startswith("postgres://"):
        raw_db_url = "postgresql+psycopg2://" + raw_db_url[len("postgres://"):]
    elif raw_db_url.startswith("postgresql://"):
        raw_db_url = "postgresql+psycopg2://" + raw_db_url[len("postgresql://"):]
    DATABASE_URL = raw_db_url
    try:
        engine = create_engine(
            DATABASE_URL,
            pool_pre_ping=True,
            pool_size=10,
            max_overflow=20,
        )
        with engine.connect() as _test_conn:
            pass
    except Exception as err:
        logging.warning("Could not connect to external database %s: %s. Falling back to SQLite.", DATABASE_URL, err)
        engine = None

if engine is None:
    is_vercel = os.getenv("VERCEL") == "1" or os.getenv("AWS_LAMBDA_FUNCTION_NAME") is not None
    if is_vercel:
        tmp_db = Path("/tmp/arg_erp.db")
        orig_db = Path(__file__).resolve().parent.parent / "arg_erp.db"
        if not tmp_db.exists() and orig_db.exists():
            try:
                shutil.copy2(orig_db, tmp_db)
            except Exception:
                pass
        DATABASE_URL = f"sqlite:///{tmp_db}"
    else:
        DATABASE_URL = (
            f"sqlite:///{Path(__file__).resolve().parent.parent / 'arg_erp.db'}"
        )

    engine = create_engine(
        DATABASE_URL,
        connect_args={"check_same_thread": False, "timeout": 30}
    )


if engine.dialect.name == "sqlite":
    @event.listens_for(engine, "connect")
    def enable_sqlite_foreign_keys(connection, _record):
        """SQLite leaves FK enforcement disabled unless every connection enables it."""
        cursor = connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine
)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
