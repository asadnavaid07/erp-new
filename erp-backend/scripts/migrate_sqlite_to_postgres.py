"""Migrate all 97 tables and data from SQLite (arg_erp.db) to PostgreSQL (arg_procurement).

Generates a robust, production-grade PostgreSQL migration SQL file and executes it.
"""

import json
import os
import sqlite3
import subprocess
from datetime import datetime
from pathlib import Path

backend_dir = Path(__file__).resolve().parent.parent
db_path = backend_dir / "arg_erp.db"
output_sql_path = backend_dir / "migrate_all_sqlite_to_pg.sql"

conn = sqlite3.connect(db_path)
cur = conn.cursor()

tables = [r[0] for r in cur.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").fetchall()]
print(f"Total tables to migrate from SQLite: {len(tables)}")

def map_col_type(col_name, sqlite_type, is_single_pk=False):
    t = (sqlite_type or "TEXT").upper().strip()
    if is_single_pk and ("INT" in t or t == "INTEGER"):
        return "SERIAL"
    if "INT" in t:
        return "BIGINT" if "BIG" in t else "INTEGER"
    if "BOOL" in t:
        return "BOOLEAN"
    if "DATE" in t and "TIME" in t:
        return "TIMESTAMPTZ"
    if "DATE" in t:
        return "DATE"
    if "TIME" in t:
        return "TIMESTAMPTZ"
    if "NUMERIC" in t or "DECIMAL" in t or "FLOAT" in t or "REAL" in t:
        return t
    if "JSON" in t:
        return "JSONB"
    if "BLOB" in t:
        return "BYTEA"
    if "CHAR" in t or "VARCHAR" in t or "TEXT" in t or "CLOB" in t:
        return t
    return "TEXT"

def format_val(val, col_type):
    if val is None:
        return "NULL"
    t = col_type.upper()
    if "BOOL" in t:
        return "TRUE" if val in (1, "1", True, "true", "True") else "FALSE"
    if "JSON" in t:
        if isinstance(val, (dict, list)):
            s = json.dumps(val)
        else:
            s = str(val)
        escaped = s.replace("'", "''")
        return f"'{escaped}'::jsonb"
    if "INT" in t or "NUMERIC" in t or "DECIMAL" in t or "FLOAT" in t or "REAL" in t:
        if isinstance(val, (int, float)):
            return str(val)
        try:
            float(str(val))
            return str(val)
        except ValueError:
            escaped = str(val).replace("'", "''")
            return f"'{escaped}'"
    # String / Text / Date
    escaped = str(val).replace("'", "''")
    return f"'{escaped}'"

lines = []
lines.append("-- =============================================================================")
lines.append("-- COMPLETE DATA MIGRATION: SQLite (arg_erp.db) -> PostgreSQL (arg_procurement)")
lines.append(f"-- Generated on: {datetime.now().isoformat()}")
lines.append("-- =============================================================================")
lines.append("SET client_encoding = 'UTF8';")
lines.append("SET standard_conforming_strings = on;")
lines.append("SET check_function_bodies = false;")
lines.append("SET client_min_messages = warning;")
lines.append("")

# Order tables to satisfy common foreign keys (users, roles first, etc.)
priority_order = [
    "roles", "users", "user_roles", "companies", "fiscal_years", "currencies",
    "cost_centers", "uoms", "tax_templates", "payment_terms_templates",
    "expense_categories", "cash_accounts", "cash_ledger_accounts",
    "items", "warehouses", "suppliers", "customers",
    "accounts", "core_accounts", "journal_entries", "journal_entry_items", "gl_entries",
    "invoices", "assets", "buying_records", "buying_lines", "buying_events"
]

remaining = [t for t in tables if t not in priority_order]
ordered_tables = [t for t in priority_order if t in tables] + sorted(remaining)

# Generate table DDLs
for t in ordered_tables:
    cols = cur.execute(f'PRAGMA table_info("{t}")').fetchall()
    pks = [c for c in cols if c[5] > 0]
    is_single_pk = (len(pks) == 1)

    col_defs = []
    for c in cols:
        c_name = c[1]
        c_type = map_col_type(c_name, c[2], is_single_pk and c[5] > 0)
        not_null = " NOT NULL" if c[3] else ""
        pk_clause = " PRIMARY KEY" if is_single_pk and c[5] > 0 else ""
        col_defs.append(f'    "{c_name}" {c_type}{not_null}{pk_clause}')

    if not is_single_pk and len(pks) > 1:
        pk_names = ", ".join(f'"{c[1]}"' for c in pks)
        col_defs.append(f"    PRIMARY KEY ({pk_names})")

    lines.append(f'DROP TABLE IF EXISTS public."{t}" CASCADE;')
    lines.append(f'CREATE TABLE public."{t}" (')
    lines.append(",\n".join(col_defs))
    lines.append(");")
    lines.append("")

# Generate INSERTs for tables with data
for t in ordered_tables:
    cols = cur.execute(f'PRAGMA table_info("{t}")').fetchall()
    col_names = [c[1] for c in cols]
    col_types = [c[2] for c in cols]
    quoted_cols = ", ".join(f'"{c}"' for c in col_names)

    rows = cur.execute(f'SELECT * FROM "{t}"').fetchall()
    if not rows:
        continue

    print(f"Table {t}: generating {len(rows)} rows...")
    lines.append(f'-- Insert data into public."{t}" ({len(rows)} rows)')

    chunk_size = 500
    for i in range(0, len(rows), chunk_size):
        chunk = rows[i:i + chunk_size]
        values_list = []
        for r in chunk:
            vals = [format_val(r[idx], col_types[idx]) for idx in range(len(r))]
            values_list.append(f"({', '.join(vals)})")

        lines.append(f'INSERT INTO public."{t}" ({quoted_cols}) VALUES')
        lines.append(",\n".join(values_list) + ";")
        lines.append("")

    # If table has a serial PK, update sequence
    pks = [c for c in cols if c[5] > 0]
    if len(pks) == 1 and ("INT" in (pks[0][2] or "").upper()):
        pk_col = pks[0][1]
        lines.append(f"SELECT setval(pg_get_serial_sequence('public.\"{t}\"', '{pk_col}'), COALESCE((SELECT MAX(\"{pk_col}\") FROM public.\"{t}\"), 1));")
        lines.append("")

with open(output_sql_path, "w", encoding="utf-8") as f:
    f.write("\n".join(lines))

print(f"\nSuccessfully generated {output_sql_path} (size: {os.path.getsize(output_sql_path):,} bytes)")
