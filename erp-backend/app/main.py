from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.migrations import migrate_and_seed
from app.models.asset import Asset
from app.models.invoice import Invoice
from app.models.account import Account, JournalEntry, JournalEntryItem
from app.api.assets import router as assets_router
from app.api.invoices import router as invoices_router
from app.api.accounts import router as accounts_router

# CRM imports
from app.crm.models import CRMRecord, CRMEvent, CRMEmailIdentity
from app.crm.api import router as crm_router

# Authentication and Cash Management imports
from app.api.auth import router as auth_router
from app.api.cash_management import router as cash_management_router
from app.api.employee_cash import router as employee_cash_router

# Apply additive, idempotent schema setup and cash reference-data initialization.
migrate_and_seed()

app = FastAPI(
    title="ARG ERP Backend",
    description="ARG ERP backend with Assets, CRM, Invoices, Accounts and Cash Management APIs",
    version="1.2.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4178",
        "http://127.0.0.1:4178",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def home():
    return {
        "message": "ARG ERP Backend is running",
        "status": "success",
        "module": "Assets, CRM, Invoices, Accounts and Cash Management"
    }


@app.get("/api/health")
def health():
    return {
        "status": "healthy",
        "backend": "Python FastAPI",
        "module": "Assets, CRM, Invoices, Accounts and Cash Management"
    }


# Register all routers
app.include_router(assets_router)
app.include_router(crm_router)
app.include_router(auth_router)
app.include_router(cash_management_router)
app.include_router(employee_cash_router)
app.include_router(invoices_router)
app.include_router(accounts_router)
