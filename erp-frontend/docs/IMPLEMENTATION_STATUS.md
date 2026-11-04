# Implementation status

| Scope | Status | Notes |
|---|---|---|
| Isolated React app and responsive ERP shell | Implemented | Work remains within this new folder; original frontend/backend are unchanged. |
| Source discovery | Implemented | Navigation comes from ERPNext workspace definitions; DocType fields and report metadata are indexed from the source. |
| Module dashboards | Implemented | Distinct dashboard content and interactions by workspace, including CRM, stock, selling, projects, manufacturing and more. |
| DocType list/detail routes | Implemented as a schema-driven preview | Metadata-based fields, sample records, search/status/sort/pagination, local draft creation, detail tabs, editable local state and CSV export. Individual ERPNext business rules are not reproduced. |
| Report routes | Implemented as a report preview | Source report metadata, mock period/company/grouping controls and summary chart. Report calculations use illustrative local rows. |
| Banking reconciliation | Implemented as a local workflow | Match statement rows, tabs, rules and reconcile feedback; no bank or ERP service is contacted. |
| Statement importer | Implemented as a local workflow | Sample file, mapping and mock import steps. No real file upload/API persistence. |
| Complete ERPNext parity | In progress | The source has hundreds of DocTypes and report controllers. Conditional role-specific workflows and domain rules need further implementation. |
| Verification | Tested | TypeScript and Vite production build pass. CRM and Banking reconciliation pages were opened in the browser. |

## Limitations

This preview uses illustrative records in browser-local state. It intentionally has no backend connection, credentials, live persistence, or real ERPNext writes, following the supplied master instruction. The generic schema renderer makes long-tail routes useful and distinct by DocType/report, but it does not equal a complete rebuild of every original page. Some Page routes still use a shared workflow representation; dedicated handling is being expanded by module.

## Verification

- `npm run typecheck` passes.
- `npm run build` passes (Vite 6.4.5; 1,591 modules transformed).
- Browser preview: `/crm/dashboard` shows the CRM pipeline dashboard with separate KPIs and queue.
- Browser preview: `/banking/bank-reconciliation-page` shows bank balances, unmatched/matched tabs, suggested transaction matching, rules, and local reconcile actions.
- These changes are uncommitted.
