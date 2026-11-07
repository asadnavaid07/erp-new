# ARG ERP Manufacturing workflow

This guide explains the manufacturing screens, the records they share, and the order in which to use them. Manufacturing is backed by the local ERP database and API; dashboard totals and dropdowns come from saved records.

## Start here

1. Start the FastAPI backend and sign in with a manufacturing account such as `head.mfg` or `emp.mfg`.
2. Open **Manufacturing → Dashboard**. The dashboard shows current work orders, plan approvals, quality inspections, inventory availability, and shortages.
3. The dashboard's **Inventory and production setup** panel can add products and warehouses and post a stock receipt. A stock receipt changes on-hand inventory, so use it only for a physically verified opening balance or a real receipt. The local demo entries are clearly labelled `DEMO SEED`.

For a fresh local database, the included demo data can be added with:

```powershell
cd erp-backend
.venv\Scripts\python.exe scripts\seed_manufacturing_demo.py
```

The seeder is safe to run more than once: it checks its demo SKUs, warehouse codes, BOM notes, opening receipt labels, and plan name before adding records. It does not delete or overwrite existing records. It seeds a completed example and a released work order so the UI has examples in the dashboard, BOM, plans, work orders, job cards, inventory, and shop floor. Do not treat its illustrative quantities as physical company stock or a real forecast.

## The normal production flow

### 1. Create the catalog and receive materials

Create each item once from the dashboard setup panel. A product has a SKU, name, stock unit, standard cost, and a **Manufactured** flag. Raw materials are not manufactured; saleable or intermediate products that ARG produces are.

Create warehouses for receiving, work-in-process, and finished goods as needed. Post a stock receipt for each verified quantity. Receipts add to the stock ledger; the system does not create inventory merely because a product or warehouse exists.

The **on hand** figure is the sum of signed stock movements. **Reserved** is material held for released open work orders. **Available** is on hand less reserved. Issuing material reduces on hand and its reservation; a return adds stock back.

### 2. Define and approve a Bill of Materials

On **BOM**, select a manufactured product and specify its batch size, effective date, component items, per-batch quantities, optional scrap percentage, and operations. An operation can identify a workstation, expected minutes, labor rate, and overhead rate.

Save the BOM as a draft, review its estimated material and operation cost, then approve it. Approved BOMs are immutable and used as a versioned recipe. Use **New revision** to copy a BOM into a new draft version. The backend checks that the product is manufactured, components are valid, the effective dates do not overlap another approved version, and approved recipes do not create circular dependencies.

### 3. Plan production and check MRP

On **Production Plan**, choose a period, destination warehouse, products, approved BOMs, planned quantities, and target dates. Submit the draft for approval. A manufacturing head (or CEO/Admin) approves it. From an approved plan, choose **Generate work orders**. Each plan line becomes a linked draft work order with its planned quantity and target date.

MRP compares the plan's component demand (including scrap) with available inventory and reports the shortage quantity that needs to be purchased or transferred. A shortage does not silently create stock.

### 4. Approve and release a Work Order

On **Work Order**, review the product, approved BOM, warehouse, quantity, and dates. Submit the draft; a manufacturing head approves it. Releasing an approved order is atomic: it snapshots the approved BOM, verifies every required component is available, reserves the calculated quantities, and creates one job card per BOM operation. Release fails without changing inventory if the required materials are short.

Open the order's material section to **Issue reserved** materials to production. Record actual consumption against the issued quantity. If unused material must return, return it against its material line; the return cannot exceed issued minus consumed and previously returned quantity. Scrap is recorded alongside consumption.

### 5. Run the job cards on the shop floor

The **Shop Floor** screen shows released work and its workstations. The **Job Card** screen shows the ordered operations, work order, operator, workstation, progress, and quantities.

Assign an operator/workstation as needed, then start the card. Operations must run in BOM sequence. A workstation must be active, free of an open downtime report, and not running another active card. Pause and resume work as required. When completing a card, record completed and rejected quantity; the final completed operation closes the work order and makes it available for quality inspection.

### 6. Inspect quality and receive finished goods

Record a PASS or FAIL quality inspection against completed output. Only passed, accepted quantity can be posted as finished goods. **Receive finished goods** creates a positive stock movement in the work order's finished-goods warehouse. Received quantity cannot exceed the accepted quantity remaining. The finished goods then appear in stock and can be consumed by a downstream BOM.

### 7. Manage workstations

The **Workstation** screen lists capacity, hourly cost, status, and maintenance due date and lets authorized users add stations or report downtime. An open downtime report marks the station unavailable; close the downtime after the interruption is resolved. The API also supports scheduled maintenance records and completion.

## Statuses at a glance

| Record | Typical sequence | Meaning |
| --- | --- | --- |
| BOM | Draft → Approved | Drafts are editable; approved recipes are locked and versioned. |
| Production plan | Draft → Pending approval → Approved → Released | Work orders are generated from an approved plan. |
| Work order | Draft → Pending approval → Approved → Released → In progress → Completed | Release reserves materials and creates job cards; completion requires all operations. |
| Work order exception | On hold / Cancelled | On-hold work can resume. Cancellation is blocked while unreturned issued material remains. |
| Quality | Pending → Pass / Fail | Passed accepted output is eligible for finished-goods receipt. |
| Job card | Pending → Assigned → In progress ↔ Paused → Completed | Cards follow operation sequence and capture actual operator time. |
| Workstation | Active / Maintenance / Inactive | Downtime marks a station as maintenance until the downtime is closed. |

## Roles and controls

Manufacturing Head, CEO, and Admin can approve/reject and perform controlled transitions such as BOM approval, plan/work-order approval, stock receipts, and quality/finished-goods posting. Manufacturing Employee can read manufacturing records, create drafts, submit drafts, and perform shop-floor work. Endpoints enforce role checks; hiding a button in the browser is not the security boundary.

Mutations create manufacturing activity records. Stock is an append-only movement ledger, so issued, returned, received, and finished-goods postings remain traceable.

## API map

All endpoints are under `/api/manufacturing` and require a logged-in ERP session:

- `/dashboard`, `/products`, `/warehouses`, `/stock`, `/stock/receipts`
- `/boms` and BOM `approve` / `duplicate` actions
- `/production-plans`, plan `/mrp`, plan status actions, and `/generate-work-orders`
- `/work-orders`, work-order status actions, material `issue` / `consume` / `return`, quality inspections, and `/finished-goods`
- `/job-cards`, `/shop-floor`, and job-card `assign` / `start` / `pause` / `complete`
- `/workstations`, downtime report/close, and maintenance create/complete
- `/reports/summary`

## Troubleshooting empty dropdowns

- Check that the backend is running and that your role has manufacturing access.
- Products and warehouses must be created before the dropdowns can list them.
- Production plans and work orders require an **approved BOM** for the selected manufactured product.
- To repopulate a local development database with clearly labelled examples, run the idempotent seeder above, then refresh the Manufacturing screen.
- A demo product is only a catalog record. Its component quantities become available only after a stock receipt exists.
