"""Idempotent PostgreSQL bootstrapper for ARG ERP.

When DATABASE_URL points to PostgreSQL:
1. Waits briefly for PostgreSQL readiness.
2. Ensures the `procurement` schema and all SQLAlchemy tables exist.
3. On an uninitialized database (missing or empty `public.users`), migrates all
   tables and rows from `arg_erp.db` (if present and AUTO_BOOTSTRAP_SQLITE!=false)
   and resets all PostgreSQL SERIAL sequences.
"""

from __future__ import annotations

import json
import logging
import os
import sqlite3
import sys
import time
from collections import defaultdict, deque
from pathlib import Path

from sqlalchemy import create_engine, text

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

logging.basicConfig(level=logging.INFO, format="[bootstrap] %(message)s")
log = logging.getLogger("bootstrap_postgres")


def _get_pg_url() -> str | None:
    url = os.getenv("DATABASE_URL") or os.getenv("POSTGRES_URL") or os.getenv("PROCUREMENT_DATABASE_URL")
    if not url:
        return None
    if url.startswith("postgres://"):
        url = "postgresql+psycopg2://" + url[len("postgres://"):]
    elif url.startswith("postgresql://"):
        url = "postgresql+psycopg2://" + url[len("postgresql://"):]
    if not url.startswith("postgresql"):
        return None
    return url


def _wait_for_pg(pg_url: str, timeout_seconds: int = 45):
    engine = create_engine(pg_url, pool_pre_ping=True)
    deadline = time.time() + timeout_seconds
    last_err: Exception | None = None
    while time.time() < deadline:
        try:
            with engine.connect() as conn:
                conn.execute(text("SELECT 1"))
            return engine
        except Exception as exc:  # pragma: no cover - startup retry
            last_err = exc
            time.sleep(1.5)
    raise RuntimeError(f"PostgreSQL did not become ready within {timeout_seconds}s: {last_err}")


def _map_sqlite_col_type(sqlite_type: str, is_single_pk: bool) -> str:
    t = (sqlite_type or "TEXT").upper().strip()
    if is_single_pk and "INT" in t:
        return "SERIAL"
    if "INT" in t:
        return "BIGINT" if "BIG" in t else "INTEGER"
    if "BOOL" in t:
        return "BOOLEAN"
    if "DATETIME" in t or ("DATE" in t and "TIME" in t) or "TIMESTAMP" in t:
        return "TIMESTAMPTZ"
    if "DATE" in t:
        return "DATE"
    if "NUMERIC" in t or "DECIMAL" in t or "FLOAT" in t or "REAL" in t:
        return t
    if "JSON" in t:
        return "JSONB"
    if "BLOB" in t:
        return "BYTEA"
    if "CHAR" in t or "VARCHAR" in t or "TEXT" in t or "CLOB" in t:
        return t
    return "TEXT"


def _topological_sort(tables: list[str], sqlite_conn: sqlite3.Connection) -> list[str]:
    cur = sqlite_conn.cursor()
    deps: dict[str, set[str]] = {t: set() for t in tables}
    reverse: dict[str, set[str]] = defaultdict(set)
    table_set = set(tables)
    for t in tables:
        for row in cur.execute(f'PRAGMA foreign_key_list("{t}")').fetchall():
            parent = row[2]
            if parent in table_set and parent != t:
                deps[t].add(parent)
                reverse[parent].add(t)

    queue = deque(sorted([t for t in tables if not deps[t]]))
    ordered: list[str] = []
    while queue:
        node = queue.popleft()
        ordered.append(node)
        for child in sorted(reverse.get(node, ())):
            deps[child].discard(node)
            if not deps[child]:
                queue.append(child)

    for t in sorted(tables):
        if t not in ordered:
            ordered.append(t)
    return ordered


def _register_all_models():
    from app.database import Base  # noqa: F401
    from app.buying import models as _buying  # noqa: F401
    from app.crm import models as _crm  # noqa: F401
    from app.models import (  # noqa: F401
        account,
        asset,
        cash_management,
        hr,
        invoice,
        manufacturing,
        payments,
        quality,
        security,
    )
    from app.procurement.database import ProcurementBase  # noqa: F401
    from app.procurement import models as _proc  # noqa: F401
    return Base, ProcurementBase


def _coerce_value(val, pg_type: str, psycopg2_Json):
    if val is None:
        return None
    t = (pg_type or "").lower()
    if t == "boolean":
        if isinstance(val, bool):
            return val
        return val in (1, "1", "true", "True", "t", "yes")
    if t in ("json", "jsonb"):
        if isinstance(val, (dict, list)):
            return psycopg2_Json(val)
        if isinstance(val, str):
            stripped = val.strip()
            if stripped:
                try:
                    return psycopg2_Json(json.loads(stripped))
                except Exception:
                    return psycopg2_Json(val)
            return psycopg2_Json({})
        return psycopg2_Json(val)
    if t == "bytea":
        return bytes(val) if not isinstance(val, bytes) else val
    return val


def _is_pg_initialized(pg_engine) -> bool:
    with pg_engine.connect() as conn:
        exists = conn.execute(text("SELECT to_regclass('public.users')")).scalar()
        if not exists:
            return False
        user_count = conn.execute(text("SELECT COUNT(*) FROM public.users")).scalar() or 0
        return user_count > 0


def bootstrap() -> None:
    pg_url = _get_pg_url()
    if not pg_url:
        log.info("No PostgreSQL URL configured; keeping local SQLite mode.")
        return

    pg_engine = _wait_for_pg(pg_url)

    with pg_engine.begin() as conn:
        conn.execute(text("CREATE SCHEMA IF NOT EXISTS procurement"))

    Base, ProcurementBase = _register_all_models()
    sqlite_path = Path(os.getenv("SQLITE_BOOTSTRAP_PATH", str(BACKEND_DIR / "arg_erp.db")))
    auto_migrate = os.getenv("AUTO_BOOTSTRAP_SQLITE", "true").lower() not in ("0", "false", "no")

    if _is_pg_initialized(pg_engine):
        log.info("PostgreSQL database already initialized; ensuring additive tables/schemas only.")
        Base.metadata.create_all(pg_engine)
        ProcurementBase.metadata.create_all(pg_engine)
        return

    log.info("Initializing fresh PostgreSQL schemas and tables...")
    Base.metadata.create_all(pg_engine)
    ProcurementBase.metadata.create_all(pg_engine)

    if not auto_migrate or not sqlite_path.exists():
        log.info("SQLite bootstrap skipped (auto_migrate=%s, db_exists=%s).", auto_migrate, sqlite_path.exists())
        return

    log.info("Migrating initial dataset from %s into PostgreSQL...", sqlite_path)
    import psycopg2.extras

    proc_schema_map: dict[str, str] = {}
    for full_name in ProcurementBase.metadata.tables:
        if "." in full_name:
            schema, tbl = full_name.split(".", 1)
        else:
            schema, tbl = "public", full_name
        proc_schema_map[tbl] = schema

    sq_conn = sqlite3.connect(str(sqlite_path))
    sq_cur = sq_conn.cursor()
    sqlite_tables = [
        r[0]
        for r in sq_cur.execute(
            "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
        ).fetchall()
    ]
    ordered_tables = _topological_sort(sqlite_tables, sq_conn)

    raw_pg = pg_engine.raw_connection()
    try:
        pg_cur = raw_pg.cursor()
        try:
            pg_cur.execute("SET session_replication_role = 'replica'")
        except Exception:
            raw_pg.rollback()
            log.info("Non-superuser Postgres connection; continuing with topological FK order.")

        # Fetch existing PG tables so missing SQLite-only tables get created cleanly
        pg_cur.execute(
            """
            SELECT table_schema, table_name
            FROM information_schema.tables
            WHERE table_schema IN ('public', 'procurement')
            """
        )
        existing_pg_tables = {(r[0], r[1]) for r in pg_cur.fetchall()}

        for t in ordered_tables:
            target_schema = proc_schema_map.get(t, "public")
            if (target_schema, t) in existing_pg_tables:
                continue
            cols = sq_cur.execute(f'PRAGMA table_info("{t}")').fetchall()
            if not cols:
                continue
            pks = [c for c in cols if c[5] > 0]
            single_pk = len(pks) == 1
            col_defs = []
            for c in cols:
                c_name, c_type, not_null_flag, dflt_val, pk_idx = c[1], c[2], c[3], c[4], c[5]
                pg_type = _map_sqlite_col_type(c_type, single_pk and pk_idx > 0)
                not_null = " NOT NULL" if not_null_flag else ""
                default_clause = ""
                if isinstance(dflt_val, str) and dflt_val.strip().upper() == "CURRENT_TIMESTAMP":
                    default_clause = " DEFAULT CURRENT_TIMESTAMP"
                pk_clause = " PRIMARY KEY" if single_pk and pk_idx > 0 else ""
                col_defs.append(f'"{c_name}" {pg_type}{not_null}{default_clause}{pk_clause}')
            if not single_pk and len(pks) > 1:
                pk_cols = ", ".join(f'"{c[1]}"' for c in sorted(pks, key=lambda x: x[5]))
                col_defs.append(f"PRIMARY KEY ({pk_cols})")
            ddl = f'CREATE TABLE IF NOT EXISTS {target_schema}."{t}" ({", ".join(col_defs)})'
            pg_cur.execute(ddl)
            existing_pg_tables.add((target_schema, t))

        # Copy data table-by-table using actual PG column types
        migrated_tables = 0
        migrated_rows = 0
        for t in ordered_tables:
            target_schema = proc_schema_map.get(t, "public")
            pg_cur.execute(
                """
                SELECT column_name, data_type
                FROM information_schema.columns
                WHERE table_schema = %s AND table_name = %s
                """,
                (target_schema, t),
            )
            pg_col_types = {r[0]: r[1] for r in pg_cur.fetchall()}
            sq_cols = [c[1] for c in sq_cur.execute(f'PRAGMA table_info("{t}")').fetchall()]
            common_cols = [c for c in sq_cols if c in pg_col_types]
            if not common_cols:
                continue

            order_col = "id" if "id" in common_cols else common_cols[0]
            rows = sq_cur.execute(
                f'SELECT {", ".join(f"{chr(34)}{c}{chr(34)}" for c in common_cols)} FROM "{t}" ORDER BY "{order_col}" ASC'
            ).fetchall()
            if not rows:
                continue

            quoted_cols = ", ".join(f'"{c}"' for c in common_cols)
            insert_sql = f'INSERT INTO {target_schema}."{t}" ({quoted_cols}) VALUES %s ON CONFLICT DO NOTHING'
            converted_rows = [
                tuple(
                    _coerce_value(row[idx], pg_col_types[col_name], psycopg2.extras.Json)
                    for idx, col_name in enumerate(common_cols)
                )
                for row in rows
            ]
            psycopg2.extras.execute_values(pg_cur, insert_sql, converted_rows, page_size=500)
            migrated_tables += 1
            migrated_rows += len(converted_rows)

        # Reset SERIAL / IDENTITY sequences for all migrated tables
        pg_cur.execute(
            """
            SELECT table_schema, table_name, column_name
            FROM information_schema.columns
            WHERE table_schema IN ('public', 'procurement')
              AND (column_default LIKE 'nextval%' OR is_identity = 'YES')
            """
        )
        for sch, tbl, col in pg_cur.fetchall():
            pg_cur.execute(f'SELECT COALESCE(MAX("{col}"), 1) FROM {sch}."{tbl}"')
            max_val = pg_cur.fetchone()[0] or 1
            pg_cur.execute(
                "SELECT pg_get_serial_sequence(%s, %s)",
                (f'{sch}."{tbl}"', col),
            )
            seq_name = pg_cur.fetchone()[0]
            if seq_name:
                pg_cur.execute("SELECT setval(%s, %s, true)", (seq_name, max_val))

        try:
            pg_cur.execute("SET session_replication_role = 'origin'")
        except Exception:
            pass
        raw_pg.commit()
        log.info("PostgreSQL bootstrap complete: migrated %d tables (%d rows).", migrated_tables, migrated_rows)
    except Exception:
        raw_pg.rollback()
        raise
    finally:
        sq_conn.close()
        raw_pg.close()


if __name__ == "__main__":
    bootstrap()
