
import os
import shutil
from pathlib import Path

from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, sessionmaker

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
