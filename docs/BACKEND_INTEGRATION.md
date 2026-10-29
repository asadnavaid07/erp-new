# Backend integration handoff

This folder is the standalone frontend project to continue modifying. It is intentionally disconnected from ERPNext today, matching the original isolation requirement. Keep the original `frontend/erpnext` and backend folders unchanged until a separate integration task is authorized.

## Current data boundary

- `src/erpnext-screens.json` contains source-derived DocType and report metadata used to render forms, columns, and report labels.
- `src/navigation.json` contains the discovered workspace destinations.
- `src/features/domain/DomainPages.tsx` currently owns sample rows and browser-local updates alongside list, form, report, and workflow UI.
- No API base URL, credentials, session token, or backend write is configured here.

## Suggested next integration steps

1. Agree on the target ERPNext site, authentication method, API version, and allowed roles before adding a connection.
2. Move data access and mutations behind a typed service layer (for example `src/services/`) so pages do not call fetch directly.
3. Add environment-based API configuration with a safe local example file; never commit credentials or session tokens.
4. Replace seed/local-storage calls one module at a time with read APIs, then add create/update actions only after the expected ERPNext permissions and validation are understood.
5. Map API errors, loading, empty, permission-denied, and stale-session states into the existing UI.
6. Verify against a non-production ERPNext site and test read-only behavior before enabling writes.

This document is a preparation outline, not a live connection. Backend endpoints and authentication must be confirmed against the actual deployment before implementation.

