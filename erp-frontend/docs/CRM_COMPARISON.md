# CRM selection and integration decisions

Decision: use **erp new as the base application**, with the operational CRM
from **erp with CRM only**. Preserve the newer ERP shell, Home, Dashboard,
module navigation and unrelated module behaviour.

## What the supplied folders actually contain

| Area | CRM-only version | New ERP before integration |
|---|---|---|
| CRM data | FastAPI + SQLite records | Browser-local/sample records |
| Core workflows | Linked lead, deal, customer, activity and service records | Shared generic list/detail and sample funnel |
| Rules | Required fields, valid statuses, duplicate checks, resolution rules | Field metadata and general preview interactions |
| History | Saved change/conversion/archive history | Local preview activity |
| Conflicting edits | Version checks | No CRM backend version checks |
| CRM navigation | Eight grouped main entries | Six focused links plus Dashboard |
| Wider ERP layout | Earlier shell | New dedicated business Dashboard and revised navigation |
| ERPNext metadata | Same source schema snapshot | Same source schema snapshot |
| Assets backend | Existing Assets API | Same existing Assets API |

The newer project's CRM frontend only fetched the Assets API; its CRM records
were still generated/saved through the shared browser-local renderer. This
comparison applies to CRM, not a certification of every other ERP module.

## Keep

- The newer ERP's Home, business Dashboard and current module navigation.
- Existing branding, header, theme and layout.
- Operational CRM storage, validation, history, linked records, version checks
  and archive/restore from the CRM-only version.
- A concise CRM menu: Overview, Leads, Deals, Customers, Activities, Service,
  Reports, More. Contacts, prospects and campaigns remain available without
  filling the main menu with every individual tool.
- Existing CRM URLs including Lead, Prospect, Opportunity, Contact, Campaign
  and Sales Funnel. The operational catalog's other CRM URLs remain usable.

## Stop using within CRM

- Sample leads, fixed CRM metrics and simulated funnel updates.
- Browser-local persistence for real CRM records.
- Generic transaction statuses that do not fit CRM documents.
- Sales/customer conversion actions that imply an invoice, order or payment
  was confirmed when none was created.

Shared generic renderers remain in place for the other modules.

## Add to the newer project

- The CRM API, database tables and backend dependency manifests that were
  missing from this copy.
- Live CRM counts on the newer Dashboard's CRM card. Every other Dashboard
  card keeps its original implementation. Connection errors are shown instead
  of falling back to sample CRM figures.
- CRM-specific Vite proxy configuration and an optional `CRM_PROXY_TARGET`
  override for alternate local backend ports.
- The operational CRM backend tests and implementation/startup documentation.

## Boundaries

The original CRM-only folder is unchanged. No databases, Git metadata, virtual
environments or installed frontend dependencies were copied from it. Its CRM
database contained zero records when inspected. The newer project starts with
its own database and empty operational CRM records.

User-level access remains deferred. Selling/Accounts integration, measured
response-time/campaign-efficiency reports and automatic email/SMS delivery are
not added. CRM service requests and customer records are not silently copied
into the other modules' sample-data stores.

## Verification

- TypeScript check and Vite production build pass.
- All 15 backend workflow/regression tests pass using temporary databases.
- Browser verification: newer Dashboard preserved; its CRM card changes from
  zero to one lead after saving a CRM enquiry; CRM opens inside the same ERP
  shell with eight main entries.
- Original non-CRM navigation, global styles, ERPNext metadata, database
  setup and Assets API/model/schema files retain their original byte hashes.
- Reversing the recorded CRM integration edits reproduces the original newer
  App and shared Dashboard source files exactly.
- Temporary browser-verification data is removed before delivery.

See `CRM_IMPLEMENTATION.md` for start commands and operational limitations.
