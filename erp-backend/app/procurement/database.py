import os
import logging
from pathlib import Path
from sqlalchemy import create_engine, text
from sqlalchemy.orm import DeclarativeBase, sessionmaker

class ProcurementBase(DeclarativeBase):
    pass

PG_DATABASE_URL = (
    os.getenv("PROCUREMENT_DATABASE_URL")
    or os.getenv("DATABASE_URL")
    or os.getenv("POSTGRES_URL")
)
if PG_DATABASE_URL:
    if PG_DATABASE_URL.startswith("postgres://"):
        PG_DATABASE_URL = "postgresql+psycopg2://" + PG_DATABASE_URL[len("postgres://"):]
    elif PG_DATABASE_URL.startswith("postgresql://"):
        PG_DATABASE_URL = "postgresql+psycopg2://" + PG_DATABASE_URL[len("postgresql://"):]
procurement_engine = None

if PG_DATABASE_URL:
    try:
        procurement_engine = create_engine(
            PG_DATABASE_URL,
            pool_pre_ping=True,
            pool_size=10,
            max_overflow=20
        )
        with procurement_engine.connect() as test_conn:
            test_conn.execute(text("CREATE SCHEMA IF NOT EXISTS procurement"))
            test_conn.commit()
        from app.procurement import models as _proc_models  # noqa: F401
        ProcurementBase.metadata.create_all(procurement_engine)
    except Exception as e:
        logging.warning("Could not connect to PostgreSQL: %s. Falling back to SQLite.", e)
        procurement_engine = None

if procurement_engine is None:
    is_vercel = os.getenv("VERCEL") == "1" or os.getenv("AWS_LAMBDA_FUNCTION_NAME") is not None
    db_file = Path("/tmp/arg_procurement.db") if is_vercel else Path(__file__).resolve().parent.parent.parent / "arg_erp.db"
    procurement_engine = create_engine(
        f"sqlite:///{db_file}",
        connect_args={"check_same_thread": False}
    )
    try:
        from app.procurement import models as _proc_models  # noqa: F401
        for table in ProcurementBase.metadata.tables.values():
            table.schema = None
        ProcurementBase.metadata.create_all(procurement_engine)
    except Exception as err:
        logging.warning("ProcurementBase SQLite table creation warning: %s", err)

ProcurementSessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=procurement_engine
)


def get_procurement_db():
    db = ProcurementSessionLocal()
    try:
        yield db
    finally:
        db.close()
