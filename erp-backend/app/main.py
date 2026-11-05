
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.database import Base, engine
from app.models.asset import Asset
from app.api.assets import router as assets_router
from app.crm.models import CRMRecord, CRMEvent, CRMEmailIdentity
from app.crm.api import router as crm_router

# Create database tables automatically
Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="ARG ERP Backend",
    description="ARG ERP - Assets Management System",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4178",
        "http://127.0.0.1:4178"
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
        "module": "Assets"
    }


@app.get("/api/health")
def health():
    return {
        "status": "healthy",
        "backend": "Python FastAPI",
        "module": "Assets"
    }


app.include_router(assets_router)
app.include_router(crm_router)
