# Repository audit

## Scope discovered

- Root includes a Frappe/ERPNext repository, its backend under `backend/erpnext`, the production frontend source under `frontend/erpnext`, a custom React Banking application under `frontend/banking`, shared prototype components under `frontend/shared`, and an existing dashboard preview under `preview`.
- `frontend/erpnext` contains 1,198 files at audit time, 178 report JavaScript controllers, and 307 DocType directories. This is a broad ERPNext distribution; route coverage cannot be represented faithfully by enumerating only a few menu entries.
- `backend/erpnext/workspace_sidebar` contains 14 module sidebar JSON files and 356 linked workspace entries. The isolated frontend imports this snapshot as navigation metadata and exposes the first 14 links per module plus a “View all” entry. Full source mapping remains tracked in `SCREEN_INVENTORY.md`.
- The custom Banking React app has dedicated bank reconciliation, statement importer, import log, and settings flows. Its app uses Frappe services in the original project; the redesign does not reuse those services.
- Three Lovable copies are present: `lovable-reference`, `lovable-reference-v2/d7a129c0`, and `lovable-project-d7a129c0`. They provide a TanStack Start/Vite foundation, Tailwind/shadcn primitives, Lucide, Recharts, responsive sidebar patterns, and routing/test examples. Their generated starter route is not the ERP product scope.

## Visual resources

`Capture.PNG` and `Capture 2.PNG` were inspected. Both show the same Accounts workspace: an 80 px white icon rail, ~320 px royal blue module sidebar, white 80 px global header, pale blue-gray canvas, rounded white cards, high contrast blue chart marks, subtle borders/shadows, and compact financial data. Capture 1 emphasizes KPI and P&L chart cards; Capture 2 emphasizes incoming/outgoing bill charts and receivable/payable ageing. The new design adapts these tokens and spacing to a responsive interface.

## Architecture findings

- ERPNext frontend areas include accounts, assets, buying, CRM, EDI, integrations, maintenance, manufacturing, projects, quality, regional, selling, setup, stock, subcontracting, support, telephony, templates, utilities, public pages, and tests.
- Backend app areas similarly span business domains plus controllers, APIs, configuration, report center, workspaces, and tests. Workspace links are useful route evidence, while frontend DocType scripts and report controllers identify additional behavior.
- Existing preview files and untracked work existed before this redesign (`frontend/erpnext/public/js/arg_dashboard_data.js`, `frontend/shared/dashboard_bundle_entry.tsx`, `tools/build_dashboard_bundle.mjs`). They were left untouched.

## Isolation and implementation approach

All new files are under `frontend/erp-arg-redesign`. The application is a standalone Vite/React client, uses deterministic local mock records, browser history routes, CSV export, local create flow, table search/status filters/paging, and toast feedback. No backend URL, Frappe provider, API client, or original lockfile is included. Navigation is derived from the checked-in workspace sidebar snapshot. Unknown/long-tail ERPNext forms and report-specific calculations are not individually rebuilt in this first implementation; consult the inventory/status file for exact breadth and remaining scope.

## Dependencies and preview

The isolated package declares its own React, React DOM, Vite, TypeScript, Lucide dependencies and scripts. Start it from this directory with `npm install` then `npm run dev`. The environment will be used to resolve and launch it if package access permits.

## Functional links

All 356 sidebar link targets appear in the inventory. The app exposes a full workspace link chooser for each module; selected targets open the generic mock list template. Dedicated module-specific workflow screens remain in progress and are listed honestly in status.

## Verification

The separate project builds and type-checks. The preview server is running at `http://localhost:4178/`. Browser checks cover the Accounts dashboard, Sales Invoice list and detail routes, status filtering, mock create, status update, export feedback, desktop layout, and 390 px responsive width. The inventory is a source-derived catalog, not certification that every ERPNext form and report has been rebuilt. No real ERPNext backend was started or contacted.

The Lovable starter's route is explicitly a blank placeholder; its stylesheet provides Tailwind semantic design tokens using OKLCH, while src/components/ui contains shadcn-style primitives. Those patterns were reviewed, but the captures remain the primary visual guide. Its public folder contains only a favicon and robots file; no ERP-specific artwork was reused.

The redesign uses system font fallbacks and has no external font or service requests. The isolated package currently provides dev, uild, 	ypecheck, and preview scripts; it does not define a lint or unit-test runner.
