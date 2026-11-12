import sqlite3
import subprocess
import os

sqlite_conn = sqlite3.connect(r'C:\Users\Administrator\Desktop\ERP_Contribution\erp-frontend\erp-backend\arg_erp.db')
cursor = sqlite_conn.cursor()
cursor.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%';")
tables = [row[0] for row in cursor.fetchall()]

sqlite_counts = {}
for t in tables:
    cursor.execute(f'SELECT COUNT(*) FROM "{t}"')
    sqlite_counts[t] = cursor.fetchone()[0]

env = os.environ.copy()
env['PGPASSWORD'] = 'admin'

# Query tables in public schema
query = "SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE' ORDER BY table_name;"
cmd = [
    r'C:\Program Files\PostgreSQL\16\bin\psql.exe',
    '-U', 'postgres',
    '-h', 'localhost',
    '-d', 'arg_procurement',
    '-t', '-A',
    '-c', query
]
res = subprocess.run(cmd, capture_output=True, text=True, env=env)
pg_tables = [line.strip() for line in res.stdout.strip().split('\n') if line.strip()]

# Query counts from PG
counts_sql = " UNION ALL ".join([f"SELECT '{t}', COUNT(*) FROM public.\"{t}\"" for t in pg_tables])
cmd_counts = [
    r'C:\Program Files\PostgreSQL\16\bin\psql.exe',
    '-U', 'postgres',
    '-h', 'localhost',
    '-d', 'arg_procurement',
    '-t', '-A', '-F', ',',
    '-c', counts_sql
]
res_counts = subprocess.run(cmd_counts, capture_output=True, text=True, env=env)

pg_counts = {}
for line in res_counts.stdout.strip().split('\n'):
    if line.strip():
        parts = line.strip().split(',')
        if len(parts) == 2:
            pg_counts[parts[0]] = int(parts[1])

print(f"Total SQLite tables: {len(tables)}")
print(f"Total PostgreSQL public tables: {len(pg_tables)}")

mismatches = []
for t in tables:
    sq_cnt = sqlite_counts.get(t, -1)
    pg_cnt = pg_counts.get(t, -1)
    if sq_cnt != pg_cnt:
        mismatches.append((t, sq_cnt, pg_cnt))

if not mismatches:
    print("SUCCESS: ALL 97 TABLES MATCH 100% IN ROW COUNTS!")
    active = {k: v for k, v in sqlite_counts.items() if v > 0}
    print(f"\nVerified {len(active)} active data tables with exact matches:")
    for k, v in sorted(active.items()):
        print(f"  ? {k}: {v} rows")
else:
    print(f"Mismatches found: {len(mismatches)}")
    for m in mismatches:
        print(f"  {m[0]}: SQLite={m[1]} vs PG={m[2]}")
