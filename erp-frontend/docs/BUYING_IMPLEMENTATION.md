# Operational Buying workspace

Buying is served by its own React workspace and authenticated `/api/buying` API.
The shared application only dispatches Buying routes, adds its navigation, and
shows its saved-data footer. Other module screens and business services are not
replaced. Buying starts empty; existing illustrative rows are not imported as
real purchasing records.

## Starting and using Buying

Run the existing backend on port 8000 and frontend on port 4178. Backend startup
creates the five operational `buying_*` tables and an optional sample-import
manifest table in the existing SQLite database.
No additional dependencies or account passwords are required. Existing CFO
accounts have Buying approval access.

1. Open Buying > Masters. Create an item group, items, suppliers, and warehouses.
   Each item's saved stock/purchase UOM is used consistently through the cycle.
   Stock items need warehouses when received. Service items are billed directly
   from their purchase order.
2. Optional: create supplier groups, addresses and contacts, buying price lists,
   and date-effective item prices. Choose a price list on an order before adding
   an item to fetch its applicable buying rate. Currency must match the list.
3. Create a material request, add required items, save, then submit. Create a
   linked RFQ, choose invited suppliers, and submit. Create a separate supplier
   quotation for each invited supplier and enter its negotiated rates and expiry.
4. Create and submit an order from an approved quotation or material request.
   Direct orders are also supported. Conversion creates an editable linked
   draft and retains the source item references.
5. Create a receipt from the order. For partial deliveries, reduce quantities
   before submission. Further receipts offer only the remaining quantity.
6. Invoice stock from its receipt, or services from their order. Enter the
   supplier invoice number, bill date and payment due date. Partial invoices
   are supported. The supplier invoice number is unique per supplier, company,
   and July–June fiscal year, including active drafts.
7. Use Purchase Return from a submitted receipt to return stock. Use Debit Note
   from an invoice to reverse the corresponding invoiced quantities/value.
   These are separate actions: returning goods does not silently credit an invoice.

Saved records have an Attachments tab for private PDF, JPEG, and PNG supporting
files up to 10 MiB. Files require a live Buying session to download, are scoped
to the company, and are checked against their declared type and file signature.
Duplicate content on one document is rejected. Set `BUYING_ATTACHMENT_DIR` to
choose a private storage directory; the default is `erp-backend/private_buying_uploads`.
Back up this directory along with the SQLite database.

Supplier scorecards support manual 0–100 assessments with saved criterion
weights. Measured variables can supply an initial assessment score; standing
ranges classify the saved weighted result. Weights are saved with each
assessment so later criterion changes do not rewrite earlier assessments.

## Rules enforced by the server

- Every endpoint requires an active, unexpired ERP bearer session. CFO, Purchase
  Manager and System Manager can approve, cancel, archive and change settings.
  Purchase User can read and create/edit drafts; employees do not gain access
  to Buying by having an employee-cash account.
- All purchasing records, references, reports and lookups are company scoped.
  Buying Settings is site wide, shared by all companies.
- Site defaults require a purchase order before receiving or invoicing, a
  receipt before invoicing stock, and consistent rates, discounts and taxes
  after the order. Changing these controls requires manager/CFO access.
- Submitted documents cannot be edited. Cancellation keeps their original
  document and history and appends equal subledger reversals. Amendments create
  new drafts referencing the cancelled document; only one active amendment is
  allowed at a time.
- An active downstream draft or submitted document blocks upstream cancellation.
  Archive unused drafts or cancel downstream documents first. Referenced masters
  cannot be archived. Used item codes, UOMs and stock/service classifications
  cannot change.
- Orders can be held/resumed and closed/reopened. Held/closed orders cannot
  supply new receipts or invoices. Required dates and quotation expiry are checked.
- Quantities are positive, have at most six decimal places, and cannot exceed
  the remaining source quantity. The request allowance is shared by orders
  placed against different quotations for the same request.
- SQLite writes are serialized before checking quantities. Optimistic record
  versions reject stale saves/actions. Simultaneous submissions cannot both
  consume the same remaining quantity.
- Cancelling a return/debit note is blocked if replacement receipts/invoices
  would then exceed the original allowance. Stock receipt cancellation cannot
  make the Buying stock balance negative.
- Rates have four decimal places; discounts/taxes are percentages between 0
  and 100. Money is calculated on the server using Decimal and half-up rounding
  to cents per line. Totals never combine different currencies. Duplicate item
  rows, invalid references, malformed numbers, and unknown data fields are rejected.
- Actor names and full document snapshots are retained for create/edit/submit,
  conversion, cancellation, amendment, and archive/restore actions.
- Submission freezes the supplier, item and warehouse display names for the
  document. Renaming a master later does not rewrite the submitted document.

## Reports and exports

The workspace includes purchase analytics, order analysis, requested items to
order/receive, reorder suggestions, item-wise purchase history, receipt/invoice/
order trends, procurement tracking, quotation comparison, supplier addresses and
contacts, supplier payables, and Buying stock balance. Relevant reports have
date, supplier, and currency filters. Lists have search, status filters,
pagination, archive views and CSV export. Reports export their filtered rows;
user text is escaped against spreadsheet formula execution. Saved documents can
be printed from their Document tab.

## Integration boundary

This remains the project's standalone FastAPI ERP, not a Frappe/ERPNext server.
It implements the purchasing cycle in Buying; it does not claim full ERPNext
parity. The following boundaries are shown in the workspace/report notes:

- Receipts/returns maintain Buying stock quantities. Opening balances, stock
  consumption, transfers, reservations and valuation from other modules are not
  included. Reorder suggestions therefore reflect Buying quantities only.
- Invoices/debit notes maintain a balanced Buying purchase/input-tax/payables
  subledger. They do not post into a shared Finance general ledger. Payables
  exclude payments, bank settlement and cash-management transactions.
- RFQs and orders can be printed/exported; no supplier email/SMS or portal
  delivery is sent. Supplier portal access, serial/batch tracking,
  multi-UOM conversion, landed cost, withholding, multi-component tax templates,
  subcontracting and external ERPNext synchronization are not implemented.

These integrations require separate work with the corresponding module's
actual data contracts; the current sample modules cannot provide them.

## Validation

The dedicated pytest suite is the recommended Buying-only check. From
`erp-backend`:

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m pytest -c pytest.buying.ini -q
```

See `erp-backend/tests/BUYING_TESTS.md` for coverage, isolation, diagnostics and
JUnit export instructions. The suite includes the original unittest cases and
native pytest acceptance checks; it does not use the live application database.

From `erp-backend`:

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
```

From the inner `erp-frontend`:

```powershell
npm.cmd run typecheck
npm.cmd run build
```

Buying tests use a fresh, file-backed test database per test. They cover the
full purchasing journey, returns and reversals, partial receiving/billing,
concurrent receipt submission, versions, permissions, company boundaries,
settings, master integrity, scorecards, prices, and report/list CSV exports.
No test purchasing records are inserted into the user's database.

## Explicitly requested persistent sample dataset

`app.buying.seed_demo` can populate an explicitly chosen company with a labelled
fictional dataset. This is separate from the automated tests above. It includes
suppliers, contacts/addresses, groups, items, warehouses, price lists/prices,
scorecard setup and assessments, purchasing documents and linked receipt/invoice/
return/debit-note examples. All sample names, item codes and supplier invoice
references are labelled `SAMPLE`. Supplier email addresses use `.invalid` domains.

```powershell
.\.venv\Scripts\python.exe -m app.buying.seed_demo --company "ARG Textiles Lahore" --actor YOUR_CFO_USERNAME --as-of 2026-11-06 --apply
```

Omit `--apply` for a preview. The command is restricted to this project's local
SQLite database and requires an existing active CFO / Purchase Manager actor.
It uses the same validation, submission and subledger functions as the UI, inside
one outer database transaction. Any failure rolls the entire batch back.

The `buying_seed_batches` manifest makes repeat runs return the original batch
without duplicating records or overwriting edits. It never changes credentials
or other modules, and it does not change Buying Settings. Existing master-name
collisions cause a rollback instead of reusing or rewriting the existing record.
The sample receipts and invoices deliberately affect the chosen company's Buying
stock and invoice reports; they remain fictional records, not actual business
activity. Back up the database before first use.

Workflow references: [ERPNext Buying](https://docs.frappe.io/erpnext/buying),
[Purchase Order](https://docs.frappe.io/erpnext/purchase-order), and
[Buying Settings](https://docs.frappe.io/erpnext/buying-settings).
