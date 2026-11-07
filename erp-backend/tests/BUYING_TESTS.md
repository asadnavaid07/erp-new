# Running the Buying pytest suite

From PowerShell:

```powershell
cd "C:\Users\Burha\Desktop\ERP\erp-frontend\erp-backend"
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m pytest -c pytest.buying.ini -q
```

Install dependencies once, or after `requirements-dev.txt` changes. The last
command is the normal repeatable test command. Neither server needs to be
running, and no real ERP username or password is needed.

The dedicated configuration collects these Buying tests:

| Location | Purpose |
| --- | --- |
| `tests/test_buying.py` | Existing authenticated HTTP workflow, concurrency, files, master integrity and report checks; pytest runs these unittest tests directly. |
| `tests/test_buying_seed.py` | Persistent sample-import completeness, rerun behavior, actor checks and all-or-nothing rollback. |
| `tests/buying/` | Native pytest fixtures and parameterized acceptance tests for authentication, roles, validation, money, document references, fiscal years, reporting and app wiring. |

## What the tests check

- The complete material request → RFQ → supplier quotation → purchase order →
  receipt → invoice journey, including the sources and audit trail.
- Partial and fractional deliveries/billing; concurrent receipt submissions;
  source quantity limits, duplicate invoice protection, and July–June fiscal years.
- Returns, debit notes, cancellation reversals, amendments, and the prevention
  of reversals that would over-receive or over-bill replacement documents.
- Exact expected rounding results for half cents, discounts before tax, tax
  rounding, fractional UOMs, full discounts and multi-line totals.
- Company boundaries, permitted suppliers, matching source items/currencies,
  expiry/date rules, rate policies, and locked submitted documents.
- Real HTTP login/logout, the read/approval role matrix, expired/revoked sessions,
  disabled users, and role changes after a session was issued.
- Price lists, item prices, supplier assessments, item/master integrity, archive
  and restore, current Buying stock, payables, and currency-separated totals.
- Report/list filtering and complete CSV exports, private file validation,
  access controls, duplicate files, audit history and file-size limits.
- The actual `app/main.py` registration of Buying routes, using an isolated
  test database instead of the normal import-time application migration.

## Test isolation

Each test uses a fresh file-backed SQLite database with foreign keys enabled.
File uploads go into temporary private folders. The native pytest fixtures
override only the database dependency, retaining the real authentication and
role checks. They explicitly fail if code tries to connect to the configured
application database. The fixed test date is 6 November 2026.

The existing unittest fixtures also use their own temporary databases and file
storage. Running the suite does not seed, reset or clean the application's
database, change CFO credentials, or modify the saved sample data. Temporary
files and database connections are cleaned up after tests.

## Investigating a failure

```powershell
# Show individual cases and stop at the first failure.
.\.venv\Scripts\python.exe -m pytest -c pytest.buying.ini -vv --maxfail=1 --tb=short

# Run cases whose names mention invoices.
.\.venv\Scripts\python.exe -m pytest -c pytest.buying.ini -k invoice -v

# Produce a JUnit XML report for CI or a test viewer.
.\.venv\Scripts\python.exe -m pytest -c pytest.buying.ini --junitxml=.pytest_cache/buying/results.xml
```

Exit code 0 means the selected tests passed; a nonzero exit means the run needs
attention. Do not remove a failing assertion just to get a passing run: inspect
the expected business behavior, the response and the database outcome.

## Limits

These tests validate Buying's implemented backend/API contracts. Passing them
does not prove that every possible input is covered, that browser controls or
printing render correctly, or that external Finance/Stock integration exists.
The standalone Buying subledger remains the integration boundary documented in
`erp-frontend/docs/BUYING_IMPLEMENTATION.md`.

The project's broader non-Buying tests can be run separately. They are not
silently skipped by this suite; the explicit Buying configuration selects only
the requested module. The current stack can emit a third-party Starlette/AnyIO
deprecation warning; it is left visible rather than suppressed.
