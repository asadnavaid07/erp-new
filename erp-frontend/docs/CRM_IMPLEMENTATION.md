# Operational CRM

## Persistent fictional samples

From `erp-backend`, explicitly populate a company with sample CRM records:

```powershell
.\.venv\Scripts\python.exe -m app.crm.seed_demo --company "ARG Textiles Lahore" --as-of 2026-11-06 --apply
```

Omit `--apply` to preview without writing. The importer is restricted to this
project's local SQLite database. Back up the database before its first use.
The saved dataset contains leads, linked deals/customers, contacts, prospects,
activities, appointments, communication logs, service requests, contracts,
maintenance schedules/visits, warranty claims, CRM setup and marketing drafts.
It shows won/lost/in-progress deals, multiple currencies, overdue follow-ups,
open/resolved service work and draft/submitted maintenance documents.

All sample names start with `SAMPLE - ` and email addresses use fictional
`.invalid` domains. No email, SMS, calendar event, real contract, sales order or
payment is sent or executed. Marketing plans remain drafts and the one sample
SMS log explicitly says that no SMS was sent. CRM/SMS settings and other modules
are not changed.

The importer uses the existing CRM create/update/conversion validation. One
outer transaction makes the whole import atomic. `crm_seed_batches` stores its
manifest; subsequent runs return the saved manifest without duplicating records
or overwriting user edits. Existing CRM records remain untouched.

Run the CRM and importer tests with:

```powershell
.\.venv\Scripts\python.exe -m pytest -c pytest.buying.ini tests/test_crm.py tests/test_crm_seed.py -q
```

Explicit test paths select CRM tests here; they do not change the default
Buying-only test configuration. Tests use disposable databases and verify
relationships, dashboards, repeat imports, data preservation, company isolation
and rollback after a simulated final-stage failure.

CRM remains inside the existing ERP shell. Only CRM navigation and content are
replaced; other module renderers and their browser-local records are unchanged.

## Start

Backend (from `erp-backend`):

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

Frontend (from the inner `erp-frontend` directory):

```powershell
npm ci
npm run dev
```

The configured frontend address is http://localhost:4178. The newer ERP
Dashboard and its module cards are preserved; only its CRM card reads saved
CRM counts, including a visible connection error instead of sample values. Vite proxies only
`/api/crm` to the backend. `CRM_PROXY_TARGET` can override the development
backend target (default `http://127.0.0.1:8000`) when testing on another port. Restart Vite after changing proxy configuration.
The existing backend also accepts the frontend's localhost origins on 4178.
For a production frontend served separately, set `VITE_CRM_API_BASE` at build
time to the backend's `/api/crm` URL and configure that deployment's origins.

## Navigation

Eight primary entries: Overview, Leads, Deals, Customers, Activities, Service,
Reports, More. The newer ERP originally exposed six CRM destinations. All six routes
remain available, and the operational CRM catalog also retains the tools from
the CRM-only version under secondary sections. Contacts, prospects and contracts appear
within Customers; appointments and communications within Activities;
maintenance and warranties within Service; campaigns and configuration under
More. Sales Funnel remains reachable at `/crm/sales-funnel`, and Deals has a
pipeline view. The old all-workspace-links URL opens the grouped More screen.

## Saved records

CRM uses new `crm_records`, `crm_events`, and `crm_email_identities` tables in
the existing SQLite database (`erp-backend/arg_erp.db`). Tables are created on
backend startup; existing Assets data is untouched. Back up this file to retain
CRM and Assets records. No illustrative records are seeded, and browser-local
mock records from other modules are not imported as real CRM records.

Records are scoped to the selected company. Links are validated against real
saved records in that company. Customer records created here are not yet
synchronised into the mock Customer pages of Selling/Core Records.

The API offers server-side search, status filtering, pagination and CSV export;
forms show errors rather than silently falling back to illustrative data.
Updates require the last-read version so stale edits receive HTTP 409. History
records creation, changes, conversions, archive and restore. History has no
verified actor identity because authentication/role changes were deferred.

Archiving retains history and data. Records with active linked children cannot
be archived until those children are archived. Restoring requires the parent
to be available. No hard-delete action is exposed by the CRM UI or API.

## Sales

1. Create an enquiry as a Lead and record contact and follow-up information.
2. Set qualification to Qualified before using Create deal. The action copies
   ownership/next action and links the new Opportunity to the source Lead.
3. Record expected value, currency, probability, sales stage and expected close.
4. An existing Customer or Prospect can also be selected directly for a deal.
5. Record a won or lost outcome with a reason. A manual won outcome uses the
   existing Closed document status plus a distinct CRM outcome field. It does
   not create an order, payment, invoice or booked revenue. Lost uses Lost.
6. Create customer from Lead/Prospect when an account is needed. This does not
   mark a lead Converted or confirm a sale. Relationship views retain the
   original lead, opportunities and related activities without reparenting.

Status and Sales Stage are separate. Transaction-derived Quotation/Converted
statuses cannot be set manually. Quotation/order automation remains dependent
on a future, separately scoped Selling integration. The CRM permits additional
deals from the normal New deal form; the Lead conversion action prevents
accidentally creating the same open deal repeatedly.

Duplicate lead emails are blocked by default (case insensitive and company
scoped); CRM Settings can allow repeated lead enquiries. Customer email
duplicates remain blocked. Email identity rows enforce uniqueness at the DB
level for the default policy as well as through application validation.

## Service and activities

CRM Service requests follow Issue vocabulary (Open, Replied, On Hold, Resolved,
Closed) and require a resolution before resolving/closing. Their storage is
CRM-local; no changes or automatic synchronisation are made to Support.
Customers can have contacts, activities, appointments, contracts, maintenance
schedules, maintenance visits and warranty claims.

Maintenance documents start as Draft, can be Submitted, and must be Cancelled
before replacement. Submitted contents are immutable. Visit completion is
separate from document status. Item/equipment references are entered as text;
Inventory, serial-number warranty eligibility and SLA engines are not connected.

Activities save a type, notes, responsible person and optional related record.
Due dates appear on the overview, including overdue work. Overview due-date
classification uses the browser's local calendar date; timestamps are stored
in UTC. User roles, account authentication and calendar/email notifications are
deferred. Responsible-person names are not access controls.

## Reports and marketing

Counts, source distribution, stages, workload, service status, loss reasons and
pipeline totals use saved CRM data. Values are kept separate by currency;
weighted pipeline uses value times probability. Detailed available reports
support creation-date and owner filters and filtered export.

Sales Analytics, measured First Response Time, and Campaign Efficiency keep
their original routes and explain the unavailable integration rather than
showing invented numbers. Lead Owner Efficiency currently reports lead counts
by owner, not measured response/revenue efficiency.

Campaigns, audiences, email plans, SMS drafts and external message logs persist.
They do not send email/SMS, subscribe people, schedule delivery or infer that a
message was delivered. Provider integration is not included.

## Verification

```powershell
# Backend
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m unittest discover -s tests -v

# Frontend
npm run typecheck
npm run build
```

Backend tests use temporary file-backed databases and include Assets API
regression, persistence, transitions, relationships, company boundaries,
duplicate prevention, version conflicts, archiving, summaries and CSV export.
