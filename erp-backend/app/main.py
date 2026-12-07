import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.migrations import migrate_and_seed
from app.models.asset import Asset
from app.models.invoice import Invoice
from app.models.account import Account, JournalEntry, JournalEntryItem
from app.models.quality import QualityInspection, QualityInspectionTemplate, NonConformance, QualityAction, QualityReview, QualityGoal, QualityFeedback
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
from app.api.manufacturing import router as manufacturing_router
from app.api.user_management import router as user_management_router
from app.api.payments import router as payments_router
from app.buying.api import router as buying_router
from app.api.quality import router as quality_router
from app.api.hr import router as hr_router
from app.procurement.api import router as procurement_router

# Apply additive, idempotent schema setup and cash reference-data initialization.
migrate_and_seed()

app = FastAPI(
    title="ARG ERP Backend",
    description="ARG ERP backend with Assets, CRM, Invoices, Accounts, Cash Management, Manufacturing, Payments, Buying and Quality APIs",
    version="1.4.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4178",
        "http://127.0.0.1:4178",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost",
        "http://127.0.0.1",
        *[origin.strip() for origin in os.getenv("CORS_ALLOW_ORIGINS", "").split(",") if origin.strip()],
    ],
    allow_origin_regex=r"https://.*\.vercel\.app|http://localhost:.*|http://127\.0\.0\.1:.*|https://.*\.ngrok-free\.(?:app|dev)|https://.*\.loca\.lt",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def home():
    return {
        "message": "ARG ERP Backend is running",
        "status": "success",
        "module": "Assets, CRM, Invoices, Accounts, Cash Management, Manufacturing, Payments, Buying and Quality"
    }


@app.get("/api/health")
def health():
    return {
        "status": "healthy",
        "backend": "Python FastAPI",
        "module": "Assets, CRM, Invoices, Accounts, Cash Management, Manufacturing, Payments, Buying and Quality"
    }


# Register all routers
app.include_router(assets_router)
app.include_router(crm_router)
app.include_router(auth_router)
app.include_router(cash_management_router)
app.include_router(employee_cash_router)
app.include_router(invoices_router)
app.include_router(accounts_router)
app.include_router(manufacturing_router)
app.include_router(user_management_router)
app.include_router(payments_router)
app.include_router(buying_router)
app.include_router(quality_router)
app.include_router(hr_router)
app.include_router(procurement_router)
