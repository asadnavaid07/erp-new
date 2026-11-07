# ARG ERP Payments Module — Implementation and Flow

This guide describes the Payments module as implemented in this repository. Financial records are kept in the local ARG ERP SQLAlchemy database. This project does not connect to a running ERPNext/Frappe site: `erp-frontend/src/erpnext-screens.json` is only DocType metadata and is not an ERPNext server, database, or API client.

## A. Module overview

The module has five screens:

| Screen | What it does |
| --- | --- |
| Payments Dashboard | Reads posted payment totals, open invoice amounts, recent entries, cash/bank account balances, methods, monthly trends, and ledger activity from the Payments API. Filters apply by company, date, payment type, status, and account. |
| Payment Request | Creates and manages a request against a submitted sales or purchase invoice. A request does not move cash or post to the General Ledger. A later Payment Entry records the actual funds. |
| Payment Entry | Creates a draft Receive, Pay, or Internal Transfer. Submitting posts balanced debit and credit lines. Invoice allocations reduce outstanding balances. Drafts can be edited; submitted entries can be cancelled with reversing ledger lines. |
| Payment Order | Groups selected supplier invoices into an outgoing payment plan. Submitting creates one draft Payment Entry per invoice. Each generated entry must be submitted separately to move the local ledger balance. |
| Payment Reconciliation | Allocates an already-submitted, unallocated party payment to open invoices for the same company, party, and direction. It adjusts invoice outstanding amounts and the allocation record; it never posts a second bank movement. This is not bank statement reconciliation. |

The app does not seed companies, parties, invoices, opening balances, or financial transactions on startup. For local UI exploration, the repository now includes an explicit, idempotent demo-data command, `erp-backend/scripts/seed_payments_demo.py`. It writes only to the project-local SQLite file and only into the visibly named `ARG Demo Sandbox (Sample Data)` company; it does not create figures under a real company name.

## B. Screen-by-screen explanation

### Payments Dashboard

- **Purpose:** Show the selected company’s payment activity and account balances.
- **Data:** Counts and totals for submitted incoming/outgoing entries, customer and supplier invoice outstanding, submitted payment requests/orders, draft entries, unallocated party payments, recent payments, monthly received/paid/transfer trend, payment-method breakdown, asset account balances, and ledger lines.
- **Filters:** Company, date range, direction, status, and bank/cash account.
- **Actions:** Refresh, open a Payment Entry screen, open accounting setup, and inspect the ledger table.
- **Frontend:** `erp-frontend/src/features/payments/PaymentModule.tsx`, `payments.css`.
- **Backend:** `GET /api/payments/dashboard`, `/api/payments/accounts`, and `/api/payments/ledger`.
- **Business rules:** Submitted payment entries only contribute to received/paid totals. Account balances are calculated from posted ledger entries, not maintained as editable balance fields. Cancelled entries remain in the database and are neutralized with reversal lines.
- **Permissions:** Finance roles need company access. CEO and Admin can see all active companies; other finance users see assigned companies only.
- **Limits:** KPI cards are summaries rather than links to pre-filtered lists. No configurable approval queue is present.

### Payment Request

- **Purpose:** Record a customer collection request or supplier payment request tied to an open invoice.
- **Fields in the screen/API:** Company, invoice, requested amount, request date, remarks; the party and direction are taken from the invoice.
- **Actions:** Create draft, edit draft, view, submit, cancel eligible request.
- **Frontend:** `PaymentModule.tsx` request form and document table/modal.
- **Backend:** `POST /api/payments/payment-requests`, `PUT /api/payments/documents/{id}`, `POST /api/payments/documents/{id}/submit`, `/cancel`, and document list/detail routes.
- **Validations:** Invoice must be submitted, belong to the same company, and still have an outstanding balance. Active draft and submitted requests for an invoice cannot collectively exceed its current outstanding amount. Requests cannot cross customer/supplier identity.
- **Accounting effect:** None. A request is a workflow/document record. When it is linked to submitted Payment Entries, its received/paid amount is tracked; it becomes `PAID` when the requested amount is fully covered. A partial payment leaves it submitted.
- **Permissions:** Finance employees and finance heads can create/edit drafts. CFO, Finance Head, CEO, or Admin can submit/cancel.

### Payment Entry

- **Purpose:** Record actual receipt, payment, or transfer and post it to the local General Ledger.
- **Fields in the screen/API:** Company, direction, posting date, amount, currency, customer/supplier where relevant, bank/cash account, transfer destination, invoice allocation(s), Payment Request, reference number/date, payment method, and remarks. The current screen exposes one invoice allocation at a time; the API accepts multiple allocations.
- **Actions:** Create draft, edit draft, view, submit, cancel. The UI asks for confirmation before submit/cancel.
- **Frontend:** `PaymentModule.tsx`; the shared authenticated fetch is `erp-frontend/src/services/api.ts`.
- **Backend:** `POST /api/payments/payment-entries`; `PUT /api/payments/documents/{id}`; submit/cancel under `/api/payments/documents/{id}`.
- **Validations:** Account and party must be active and belong to the selected company; asset accounts are used for bank/cash; payment direction must match party type; account, invoice, and company currencies must match (base currency only); invoice allocation must match party/company/direction and cannot exceed its current outstanding amount; total allocations cannot exceed payment amount; Pay and Transfer cannot overdraw the source account.
- **Permissions:** Finance users create drafts. CFO, Finance Head, CEO, or Admin submit or cancel.
- **Output:** A submitted entry has a document number, an audit event, and two or more balanced General Ledger lines. Internal transfer debits the destination asset account and credits the source asset account. Cancellation keeps the original lines and adds equal opposite lines linked through `reversal_of_id`; invoice balances are restored.
- **Limits:** Cost center, project, exchange rates, foreign currency, payment gateway links, cheque clearing, downloadable receipt, and configurable closed-period checks are not implemented.

### Payment Order

- **Purpose:** Prepare controlled supplier payouts across one or more purchase invoices.
- **Fields in the screen/API:** Company, supplier, asset payment account, payment date, selected invoice/amount lines, method, and remarks.
- **Actions:** Create/edit draft, view, submit, cancel.
- **Frontend:** Supplier invoice multi-select and Payment Order document table in `PaymentModule.tsx`.
- **Backend:** `POST /api/payments/payment-orders`; draft edit through `PUT /api/payments/documents/{id}`; submit/cancel through the document lifecycle routes.
- **Validations:** Every invoice must be a submitted purchase invoice for that supplier and company; the proposed amount must not exceed invoice outstanding; account and party currency must match company base currency.
- **Transition:** Submitting the order creates one linked **draft** Payment Entry for each invoice line. It does not reduce bank balances or invoice balances. Submit each generated Payment Entry to record an actual payment. Cancelling an order cancels its generated drafts; the order cannot be cancelled while one of its generated payments remains submitted.
- **Permissions:** Finance users prepare drafts; CFO, Finance Head, CEO, or Admin submit/cancel.
- **Limits:** There is no external bank file, bank API, payment batch approval chain, or automatic fund transfer.

### Payment Reconciliation

- **Purpose:** Match a previously posted party advance/unallocated payment to an eligible invoice.
- **Fields in the screen/API:** Company, submitted payment, invoice, allocation amount.
- **Actions:** Select an unallocated payment, select an outstanding invoice, save/process allocation, inspect reconciliation history.
- **Frontend:** Reconciliation form and history table in `PaymentModule.tsx`.
- **Backend:** `POST /api/payments/reconciliations`, `GET /api/payments/documents?document_type=RECONCILIATION`, plus payment/invoice lookups.
- **Validations:** The payment must be submitted and not an internal transfer. Payment, invoice, party, company, and direction must match. Allocation must be positive, no greater than the invoice outstanding, and no greater than the payment’s remaining unallocated amount. Existing invoice allocations on one payment are accumulated rather than duplicated.
- **Accounting effect:** The invoice outstanding and allocation relationships change. No cash/bank ledger line is added because that movement was posted when the Payment Entry was submitted.
- **Permissions:** CFO, Finance Head, CEO, or Admin.
- **Limits:** Matching is explicitly selected by a user; there is no bank statement import/matching or automated reconciliation suggestion engine.

## C. Frontend architecture

The frontend uses React, TypeScript, and Vite.

| File | Responsibility |
| --- | --- |
| `erp-frontend/src/pages/App.tsx` | Routes the Payments module to the dedicated Payments page while preserving app navigation and the surrounding layout. |
| `erp-frontend/src/navigation.json` | Defines the Payments Dashboard entry point and the four document screens. |
| `erp-frontend/src/features/payments/PaymentModule.tsx` | Loads authenticated data, shows company-scoped dashboards/forms/tables, manages draft forms, and calls lifecycle actions. |
| `erp-frontend/src/features/payments/payments.css` | Payments-specific responsive and dark-theme styles. |
| `erp-frontend/src/services/api.ts` | Sends the ARG bearer session to the FastAPI backend and translates API errors into user-readable messages. |
| `erp-frontend/src/services/AuthContext.tsx` | Supplies the signed-in user and session to the app. |
| `erp-frontend/src/services/rbac.ts` | Controls which users can see the Payments module in navigation. |

The Payments page keeps the existing app frame, sidebar, colors, and navigation. Dropdowns load company-scoped accounts, parties, and invoices from the backend. Empty company data stays empty; it is not filled with demo balances.

## D. Backend architecture

The backend uses FastAPI, Pydantic 2, SQLAlchemy, and SQLite (the repository’s current database configuration).

| File | Responsibility |
| --- | --- |
| `erp-backend/app/api/payments.py` | Authenticated REST endpoints, role checks, company access checks, input parsing, and HTTP errors. |
| `erp-backend/app/schemas/payments.py` | Request validation for companies, chart accounts, parties, invoices, requests, entries, orders, allocations, and reconciliations. |
| `erp-backend/app/models/payments.py` | SQLAlchemy tables for companies/access, chart accounts, parties, invoices, payment documents/allocations, General Ledger entries, and audit events. |
| `erp-backend/app/services/payments.py` | Transaction boundaries, amount and relationship checks, lifecycle transitions, ledger posting/reversal, invoice outstanding updates, dashboard queries, and serializers. |
| `erp-backend/app/migrations.py` | Registers the models, creates missing tables idempotently, and records migration marker `0006_payments_accounting`. No finance opening data is inserted. |
| `erp-backend/app/main.py` | Imports and registers the Payments router. |

The service wraps each write in a database transaction; a failed business check rolls it back. SQLite writes use `BEGIN IMMEDIATE` to serialize balance-sensitive operations. Amounts use `Decimal` at API/service boundaries and `Numeric(18,2)` in monetary columns. The database also enforces document-number and allocation uniqueness and one-sided, positive ledger rows.

### Authorization and company scope

- `READ`: CEO, Admin, CFO, Finance Head, Finance Employee.
- `CREATE`: those same finance roles.
- `APPROVE`: CEO, Admin, CFO, Finance Head.
- Chart-account and company configuration routes accept CFO/Finance Head/CEO/Admin; opening-balance entry requires those roles.
- Only CEO/Admin can assign or revoke other users’ company access. CEO/Admin have global company access; other finance users are limited to `finance_company_access` rows.
- Every company-specific read/write checks this scope server-side; frontend navigation alone is not treated as security.

## E. Screen connectivity

```mermaid
flowchart LR
  Setup[Company, chart accounts, parties, opening entries] --> Invoice[Submitted sales / purchase invoice]
  Invoice --> Request[Payment Request]
  Request --> Entry[Payment Entry]
  Invoice --> Order[Supplier Payment Order]
  Order --> Drafts[Generated draft Payment Entries]
  Drafts --> Entry
  Entry --> GL[Balanced General Ledger]
  Entry --> InvoiceBalance[Invoice outstanding]
  Entry --> Reconcile[Payment Reconciliation]
  Reconcile --> InvoiceBalance
  Entry --> Dashboard[Payments Dashboard]
  InvoiceBalance --> Dashboard
  GL --> Dashboard
```

The invoice, payment, allocation, and ledger records share company and party IDs. A Payment Request never substitutes for a posted payment. A Payment Order never substitutes for a submitted Payment Entry. A reconciliation never repeats the bank movement.

## F. End-to-end business workflows

### Customer receipt

1. Create a customer and a sales invoice with a receivable control account and revenue account.
2. The invoice posts Dr Accounts Receivable / Cr Revenue, and its outstanding amount starts at the invoice total.
3. Optionally create and submit a Payment Request. No ledger lines are posted by the request.
4. Create a Receive Payment Entry with the customer and bank/cash account. Apply all or part of the invoice balance, or leave the payment unallocated as an advance.
5. An authorized finance approver submits the entry. The backend checks current balances and posts Dr Bank/Cash / Cr Accounts Receivable.
6. Allocated invoice amounts reduce outstanding. An unallocated advance remains available for reconciliation.
7. The dashboard reads the submitted entry, invoice outstanding, and ledger from the backend.

### Supplier payout

1. Create a supplier and purchase invoice using the payable control account and an expense/asset offset account.
2. The invoice posts Dr Expense/Asset / Cr Accounts Payable.
3. Prepare a Payment Order with one or more eligible purchase invoices.
4. Submitting the order creates one draft Payment Entry per invoice; it does not post cash.
5. Submit each draft. Each payment posts Dr Accounts Payable / Cr Bank/Cash and reduces its invoice outstanding.

### Partial payment and later allocation

An invoice for PKR 50,000 posts a PKR 50,000 receivable or payable. A PKR 20,000 linked Payment Entry updates outstanding to PKR 30,000. A later PKR 30,000 payment brings it to zero. Alternatively, post an advance without an invoice and use Reconciliation to allocate some or all of that posted advance. Reconciliation does not add a second bank debit/credit.

### Internal transfer

Create an Internal Transfer from one same-company, same-currency asset account to another. Submission checks available source funds and posts Dr Destination Bank/Cash / Cr Source Bank/Cash for the same amount.

### Cancellation

An authorized finance approver cancels a submitted Payment Entry. The service retains original ledger lines, writes opposite debit/credit lines linked to the originals, restores affected invoice outstanding, cancels related reconciliation records, and returns linked request usage. A second cancellation is rejected.

## G. Accounting flow

These are examples of the local ledger rules, assuming PKR and excluding tax/discount entries:

| Event | Debit | Credit |
| --- | --- | --- |
| Sales invoice PKR 50,000 | Accounts Receivable 50,000 | Sales Revenue 50,000 |
| Receive PKR 20,000 | Bank/Cash 20,000 | Accounts Receivable 20,000 |
| Purchase invoice PKR 70,000 | Expense/Asset 70,000 | Accounts Payable 70,000 |
| Pay supplier PKR 25,000 | Accounts Payable 25,000 | Bank/Cash 25,000 |
| Transfer PKR 10,000 | Destination Bank/Cash 10,000 | Source Bank/Cash 10,000 |
| Verified opening bank PKR 700,000 | Bank/Cash 700,000 | Opening Equity 700,000 |

The opening-balance form posts both sides and does not set an editable account-balance field. The optional demo-data command seeds a simulated PKR 700,000 only in the sandbox company, marked in the audit details as demo-only; it is not company cash and must not be treated as a verified balance.

Accounts Receivable is an asset control account; customer invoices debit it and customer receipts credit it. Accounts Payable is a liability control account; supplier invoices credit it and supplier payments debit it. Partial allocations reduce a stored invoice outstanding amount only when the payment is submitted or reconciled. The General Ledger is append-only for normal operations; cancellation creates reversal entries. Reconciliation changes invoice/allocation state but does not create another cash posting.

## H. API reference

Every route below requires the ARG bearer token except the root/health routes unrelated to Payments.

| Method | Endpoint | Purpose / request | Response / screen |
| --- | --- | --- | --- |
| GET | `/api/payments/companies` | List companies visible to the current user | Company records; all screens |
| POST | `/api/payments/companies` | Create company `{name, base_currency}` | New company; CEO/Admin/CFO/Finance Head |
| GET | `/api/payments/companies/{id}/users` | List assigned active users | Company access setup; CEO/Admin |
| POST / DELETE | `/api/payments/companies/{id}/users/{user_id}` | Grant/revoke user company access | Access result; CEO/Admin |
| PUT | `/api/payments/companies/{id}/control-accounts?receivable_account_id=&payable_account_id=` | Configure party control accounts | Company settings |
| GET | `/api/payments/accounts?company_id=` | List accounts and ledger-derived balance | Dropdowns/dashboard |
| POST | `/api/payments/companies/{id}/accounts` | Add chart account `{code,name,account_type,currency,is_reconciliation_account}` | New chart account; setup |
| POST | `/api/payments/companies/{id}/opening-balances?account_id=&equity_account_id=&amount=&posting_date=` | Post a balanced opening entry | Opening voucher; setup |
| GET / POST | `/api/payments/parties?company_id=&party_type=`; `/api/payments/companies/{id}/parties` | Read/create `{party_type,name,currency}` | Parties/dropdowns |
| GET / POST | `/api/payments/invoices?company_id=&invoice_type=&party_id=&status=`; `/api/payments/invoices` | Read or post an invoice with settlement/offset accounts | Invoice and updated ledger |
| GET | `/api/payments/dashboard?company_id=&from_date=&to_date=&payment_type=&account_id=&status=` | Read filtered totals, trends, methods, accounts, recent entries | Payments Dashboard |
| GET | `/api/payments/documents?document_type=&company_id=&status=&party_id=&q=` | Search and list payment documents (up to 500) | Request, Entry, Order, reconciliation lists |
| GET | `/api/payments/documents/{id}` | Read a document with linked allocations | Detail modal |
| GET | `/api/payments/ledger?company_id=&from_date=&to_date=&account_id=&limit=` | Read posted ledger lines (limit 1–1000) | Dashboard/ledger |
| POST | `/api/payments/payment-requests` | Create request `{company_id,invoice_id,amount,posting_date,remarks}` | Draft Payment Request |
| POST | `/api/payments/payment-entries` | Create `{company_id,payment_type,posting_date,amount,party_id,account_id,transfer_target_account_id,allocations,reference_number,reference_date,mode_of_payment,remarks}` | Draft Payment Entry |
| POST | `/api/payments/payment-orders` | Create `{company_id,supplier_id,account_id,posting_date,invoices,mode_of_payment,remarks}` | Draft Payment Order |
| PUT | `/api/payments/documents/{id}` | Replace a draft using its corresponding create payload | Updated eligible draft |
| POST | `/api/payments/documents/{id}/submit` | Submit a request, entry, or order | Submitted document and any ledger impact/draft children described above |
| POST | `/api/payments/documents/{id}/cancel` | Cancel eligible request, order, or entry | Cancelled record; entry reversal when applicable |
| POST | `/api/payments/reconciliations` | Allocate `{company_id,payment_id,allocations:[{invoice_id,amount}]}` | Submitted reconciliation document |

Business rule failures return HTTP 409, permission failures return 403, invalid input returns 422, and missing documents return 404.

## I. Database and document relationships

- `finance_companies` owns accounts, parties, invoices, and payment documents.
- `finance_company_access` connects ARG `users` to companies; it is enforced by the API.
- `finance_accounts` is the company chart of accounts. `finance_companies.receivable_account_id` and `payable_account_id` configure customer/supplier control accounts.
- `finance_parties` stores company-scoped customers and suppliers.
- `finance_invoices` points to a party and the settlement/offset accounts, and stores total, outstanding, and status.
- `payment_documents` stores Payment Requests, Payment Entries, Payment Orders, and reconciliation audit documents with a common number/status lifecycle. Self-references link requests, orders, and reconciliations to payment entries.
- `payment_allocations` links a Payment Entry to one or more invoices and records amounts applied. Reconciliation adds to the linked payment’s allocation.
- `payment_order_lines` links a Payment Order to selected supplier invoices and proposed amounts.
- `general_ledger_entries` stores debit/credit lines by company, account, party, invoice, and voucher. Reversals point to original rows.
- `payment_audit_events` records create/update/submit/cancel and reconciliation actions.

The cash-management tables are not reused for Accounts Receivable, Accounts Payable, bank, or general-ledger accounting.

## J. Finance user journey

1. CEO/Admin creates a company and assigns Finance users under Dashboard → Accounting setup.
2. Finance creates chart accounts; configure receivable and payable control accounts. Record only verified bank/cash opening balances, with the offset to opening equity.
3. Add customers/suppliers and post their actual sales/purchase invoices. The module starts with no seeded company, invoice, or balance data.
4. Use Payment Request for an invoice-based request if needed, or create an actual Payment Entry directly.
5. Review draft details, then have an authorized approver submit. Supplier Payment Orders generate drafts which need individual submission.
6. Use Payment Reconciliation for a previously posted advance that needs invoice allocation.
7. Return to Dashboard to compare submitted totals, account balances, outstanding invoices, and ledger lines. Cancel an eligible submitted payment only through the authorized cancellation action.

## K. Testing results

Tests run in this implementation turn:

| Test | Result |
| --- | --- |
| `tests/test_payments.py` — incoming payment, invoice reduction, balanced ledger | Passed |
| `tests/test_payments.py` — supplier order generates draft only, then payment submit reduces invoice | Passed |
| `tests/test_payments.py` — draft Payment Entry edit and submit with updated amount | Passed |
| `tests/test_payments.py` — advance reconciliation allocates without another bank movement | Passed |
| `tests/test_payments.py` — internal transfer and cancellation reversal | Passed |
| `tests/test_payments.py` — wrong party, stale invoice allocation, and insufficient funds rejected | Passed |
| `tests/test_payments.py` — authenticated API and company access restriction | Passed |
| Frontend `npm run typecheck` | Passed |
| Frontend `npm run build` | Passed; Vite reported the existing large JavaScript chunk warning (>500 kB). |
| Full backend suite | **45 passed**; tests use isolated databases and do not seed production balances. |
| `scripts/seed_payments_demo.py` run twice against the local DB | Passed; it populated one sandbox company (7 accounts, 2 invoices, 6 payment documents, 12 ledger lines) and did not duplicate records on rerun. |

The tests use in-memory SQLite and test users/accounts/invoices created by each test. They do not verify a live bank, ERPNext/Frappe instance, external payment provider, production close-period setup, or production credentials.

## L. Limitations and next work

- The local ledger is not the ERPNext/Frappe accounting engine. No Frappe URL/runtime, version, accounts, identity mapping, or permissions were configured in this checkout. The metadata JSON does not establish those facts.
- No foreign-currency valuation/exchange gain-loss, tax, withholding, discounts, cost centers/projects, fiscal-year/period closure, accounting freeze, or ERPNext-specific account rules are implemented.
- No external bank/payment-provider connection, payment link, statement import, bank reconciliation, receipt/PDF export, or multi-step approval workflow is implemented.
- The frontend supports one invoice allocation on a Payment Entry at a time; the backend schema accepts multiple allocations. The list is capped at 500 records; list sorting and page controls are not implemented.
- Invoice entry in this Payments setup is a local submitted invoice posting path. It does not synchronize with existing Sales Invoice/Purchase Invoice records elsewhere in ARG ERP.
- The app currently uses a local SQLite database. Production database deployment, backups, audit retention policy, migration rollback, and concurrent multi-user load require separate operational setup.

## Start the app

From `erp-backend` (after dependencies are installed):

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

From `erp-frontend`:

```powershell
npm run dev
```

Vite runs on port 4178, and the frontend API service defaults to `http://localhost:8000` unless `VITE_API_BASE_URL` is set.

### Populate the local demo workspace

The current project-local database has the demo company seeded. To seed a fresh local database later, run from `erp-backend`:

```powershell
.\.venv\Scripts\python.exe scripts\seed_payments_demo.py
```

Refresh Payments and select `ARG Demo Sandbox (Sample Data)`. The command is additive and idempotent; it refuses to run against any database except the project-local `arg_erp.db`.
