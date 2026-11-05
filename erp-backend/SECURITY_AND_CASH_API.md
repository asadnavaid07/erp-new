# Cash Management security and API

## Provision or reset CFO access

Run these commands from `erp-backend` after installing `requirements.txt`:

```powershell
python -m app.cli provision-cfo
python -m app.cli reset-cfo-password <username>
```

The CLI prompts for the username/email and prompts twice for the password without echoing it. Passwords must be at least 12 characters. Provisioning is one-time; it stops if any CFO role assignment already exists. Resetting replaces the scrypt password hash and revokes that CFO's active sessions. Do not pass passwords as command-line arguments.

## Authentication

`POST /api/auth/login` accepts `username_or_email` and `password`; it returns a short-lived opaque bearer token. `GET /api/auth/me` returns the active user's roles. `POST /api/auth/logout` revokes the current token. Tokens contain 384 bits of randomness; only SHA-256 token hashes are stored in SQLite, so this database-backed session approach has no signing secret to provision. Set `AUTH_TOKEN_TTL_MINUTES` in the server environment (default 30; permitted range 1–1440). Every request rechecks session expiry/revocation, account activity, and the user's current role assignments. Serve the API over HTTPS outside local development.

Passwords are stored with the standard-library scrypt KDF (N=16384, r=8, p=1, 64-byte derived key, per-password random salt). This avoids an additional native dependency while using a memory-hard password hash.

## Cash Management endpoints

All `/api/cash/*` endpoints require `Authorization: Bearer <token>`. Financial writes require an `Idempotency-Key` header (8–120 characters).

| Method | Path | Access |
|---|---|---|
| GET | `/api/cash/dashboard` | CFO |
| GET | `/api/cash/accounts` | CFO |
| GET | `/api/cash/accounts/me` | Employee |
| GET | `/api/cash/accounts/employees` | CFO |
| POST | `/api/cash/accounts/company/initialize` | CFO; one-time opening amount |
| POST, GET | `/api/cash/allocations` | CFO create/history |
| GET | `/api/cash/allocations/me` | Employee |
| POST | `/api/cash/allocations/{id}/acknowledge` | Owning employee |
| POST | `/api/cash/allocations/{id}/post` | CFO |
| POST, GET | `/api/cash/expenses` | Employee submits; CFO sees all; employees see their own |
| POST, GET | `/api/cash/expenses/{id}/reviews` | CFO creates; owner/CFO reads history |
| GET | `/api/cash/transactions` | CFO |
| POST, GET | `/api/cash/reconciliations` | Employee submits; CFO lists |
| POST | `/api/cash/reconciliations/{id}/review` | CFO |
| POST | `/api/cash/returns` | CFO |
| POST | `/api/cash/expenses/{id}/refunds` | CFO |
| POST | `/api/cash/adjustments` | CFO |
| POST | `/api/cash/transactions/{id}/reversal` | CFO |
| GET | `/api/cash/categories` | Employee/CFO |
| GET | `/api/cash/reports/monthly` | CFO |
| GET, POST | `/api/cash/expenses/{id}/attachments` | Expense owner/CFO |
| GET | `/api/cash/attachments/{id}/download` | Expense owner/CFO |
| GET | `/api/cash/employee/dashboard` | Employee |
| GET | `/api/cash/transactions/me` | Employee; own ledger only |
| GET, POST | `/api/cash/additional-cash-requests/me` | Employee; own requests only |
| POST | `/api/cash/additional-cash-requests/{id}/cancel` | Owning employee; pending requests only |
| GET | `/api/cash/additional-cash-requests` | CFO |
| POST | `/api/cash/additional-cash-requests/{id}/approve` | CFO; approval does not post cash |
| POST | `/api/cash/additional-cash-requests/{id}/reject` | CFO; reason required |
| POST | `/api/cash/additional-cash-requests/{id}/disburse` | CFO; requires handover confirmation; posts actual amount as an additional allocation |
| GET, POST | `/api/cash/additional-cash-requests/{id}/attachments` | Owning employee uploads; employee/CFO reads |
| GET | `/api/cash/additional-cash-request-attachments/{id}/download` | Owning employee/CFO |

Employee expense submissions post the ledger transaction immediately; CFO review only changes review state and appends history. The existing transaction service remains responsible for balances and double-entry postings.

## Invoice files

The upload endpoint accepts a raw request body (not multipart) with `Content-Type: application/pdf`, `image/jpeg`, or `image/png`, plus an `X-File-Name` header. Files are streamed to private local storage, capped at 10 MiB by default, checked against file signatures, renamed to random storage keys, and SHA-256 hashed. Metadata stores the safe original filename, content type, size, hash, and opaque storage key. Files are not mounted as static assets. Downloads require a live bearer token and must belong to the caller or be accessed by a CFO.

Set `CASH_ATTACHMENT_DIR` to a private directory outside any web-served path; set `CASH_ATTACHMENT_MAX_BYTES` to a value from 1 byte to 50 MiB if needed. The default directory is `erp-backend/private_cash_uploads`. Ensure deployment backups and OS ACLs protect this directory.

## Employee portal and development-only demo records

The ERP login uses the same backend authentication for CFO and employee roles. CFO routes are under `/cash-management`; employee routes are under `/my-cash`. The employee dashboard balance comes only from the employee's posted cash ledger. Employee expense submission posts immediately through the cash service; receipt uploads are optional. Cash requests have `PENDING`, `APPROVED`, `REJECTED`, `CANCELLED`, and `DISBURSED` states. Approval alone never changes a balance. CFO disbursement requires an explicit handover confirmation and posts the actual handed-over amount through the existing allocation service. Posted transactions are not deleted to clean demo records.

Demo seeding is disabled unless both `ARG_ERP_ENV=development` and `ARG_ERP_ALLOW_DEMO_SEED=YES` are explicitly set. It also checks that the database is this project's local `erp-backend/arg_erp.db`. From PowerShell:

```powershell
$env:ARG_ERP_ENV = 'development'
$env:ARG_ERP_ALLOW_DEMO_SEED = 'YES'
python -m app.cli seed-cash-demo
Remove-Item Env:ARG_ERP_ENV, Env:ARG_ERP_ALLOW_DEMO_SEED
```

The command creates only clearly named `demo-employee01` through `demo-employee03` users when absent, creates posted `INITIAL` allocations with `DEMO-SEED-` references, and prints each newly generated temporary password once. A repeat run does not rotate or reprint passwords and does not duplicate allocations. No CFO is created or reset by this command. The demo ledger opening is explicitly described as development-only; it is not a real company opening balance.

To disable the demo logins, first use the CFO return workflow to physically return each demo employee's entire remaining ledger cash, resolve their pending/approved additional cash requests, and ensure their employee account balance is zero. Then run `python -m app.cli deactivate-cash-demo` with the same two environment variables. The command deactivates the users/sessions and employee cash accounts; it preserves all posted allocations, expense records, requests, audits, and ledger history. Do not delete demo users or financial rows directly from SQLite.

Employee passwords are generated by the development seeder and stored using the existing scrypt password hashing. The current identity schema has no forced-password-change field or self-service password-change endpoint; treat these as temporary development credentials and do not reuse them outside this local demo.
