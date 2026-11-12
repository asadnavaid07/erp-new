import os
from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

PG_DATABASE_URL = os.getenv(
    "PROCUREMENT_DATABASE_URL",
    "postgresql+psycopg2://postgres:admin@localhost:5432/arg_procurement"
)

procurement_engine = create_engine(
    PG_DATABASE_URL,
    pool_pre_ping=True,
    pool_size=10,
    max_overflow=20
)

ProcurementSessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=procurement_engine
)


class ProcurementBase(DeclarativeBase):
    pass


def get_procurement_db():
    db = ProcurementSessionLocal()
    try:
        yield db
    finally:
        db.close()
