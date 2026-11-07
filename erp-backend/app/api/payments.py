from datetime import date
from decimal import Decimal
from pydantic import ValidationError

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi import status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.payments import FinanceCompany, FinanceCompanyAccess
from app.models.security import User
from app.schemas.payments import (AccountCreate, CompanyCreate, InvoiceCreate, PaymentEntryCreate,
    PaymentOrderCreate, PaymentRequestCreate, PartyCreate, ReconciliationCreate)
from app.security import require_roles
from app.services import payments as service

router = APIRouter(prefix="/api/payments", tags=["Payments"])
READ = require_roles("CEO", "ADMIN", "CFO", "FINANCE_HEAD", "FINANCE_EMPLOYEE")
CREATE = require_roles("CEO", "ADMIN", "CFO", "FINANCE_HEAD", "FINANCE_EMPLOYEE")
APPROVE = require_roles("CEO", "ADMIN", "CFO", "FINANCE_HEAD")
ADMIN = require_roles("CEO", "ADMIN", "CFO", "FINANCE_HEAD")
SUPERADMIN = require_roles("CEO", "ADMIN")


def _is_global(user):
    return any(role.name in {"CEO", "ADMIN"} for role in user.roles)


def _company_scope(db, user):
    if _is_global(user):
        return [row.id for row in db.query(FinanceCompany.id).filter_by(is_active=True).all()]
    return [row.company_id for row in db.query(FinanceCompanyAccess).join(FinanceCompany).filter(
        FinanceCompanyAccess.user_id == user.id, FinanceCompany.is_active.is_(True)).all()]


def _check_company(db, user, company_id):
    if _is_global(user): return
    if not service.has_company_access(db, user.id, company_id):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not have Payments access to this company")


def _check_optional_company(db, user, company_id):
    if company_id is not None: _check_company(db, user, company_id)
    return company_id


def call(fn, *args, **kwargs):
    try:
        return fn(*args, **kwargs)
    except service.PaymentsError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@router.get("/companies")
def get_companies(db: Session = Depends(get_db), _user: User = Depends(READ)):
    return service.companies(db, _user.id, _is_global(_user))


@router.post("/companies", status_code=201)
def add_company(data: CompanyCreate, db: Session = Depends(get_db), user: User = Depends(ADMIN)):
    return call(service.create_company, db, user.id, data)


@router.put("/companies/{company_id}/control-accounts")
def set_control_accounts(company_id: int, receivable_account_id: int = Query(gt=0), payable_account_id: int = Query(gt=0),
                         db: Session = Depends(get_db), user: User = Depends(ADMIN)):
    _check_company(db, user, company_id)
    return call(service.configure_company, db, user.id, company_id, receivable_account_id, payable_account_id)


@router.post("/companies/{company_id}/users/{user_id}", status_code=201)
def grant_company_user(company_id: int, user_id: int, db: Session = Depends(get_db), _user: User = Depends(SUPERADMIN)):
    return call(service.grant_company_access, db, _user.id, company_id, user_id)


@router.delete("/companies/{company_id}/users/{user_id}")
def revoke_company_user(company_id: int, user_id: int, db: Session = Depends(get_db), _user: User = Depends(SUPERADMIN)):
    return call(service.revoke_company_access, db, _user.id, company_id, user_id)


@router.get("/companies/{company_id}/users")
def get_company_users(company_id: int, db: Session = Depends(get_db), _user: User = Depends(SUPERADMIN)):
    return service.company_users(db, company_id)


@router.get("/accounts")
def get_accounts(company_id: int | None = None, db: Session = Depends(get_db), _user: User = Depends(READ)):
    scope = _check_optional_company(db, _user, company_id)
    if scope is not None: return service.accounts(db, scope)
    return [item for company in _company_scope(db, _user) for item in service.accounts(db, company)]


@router.post("/companies/{company_id}/accounts", status_code=201)
def add_account(company_id: int, data: AccountCreate, db: Session = Depends(get_db), user: User = Depends(ADMIN)):
    _check_company(db, user, company_id)
    return call(service.create_account, db, user.id, company_id, data)


@router.post("/companies/{company_id}/opening-balances", status_code=201)
def add_opening_balance(company_id: int, account_id: int = Query(gt=0), equity_account_id: int = Query(gt=0),
                        amount: Decimal = Query(gt=0), posting_date: date = Query(), remarks: str | None = None,
                        db: Session = Depends(get_db), user: User = Depends(ADMIN)):
    _check_company(db, user, company_id)
    return call(service.create_opening_balance, db, user.id, company_id, account_id, equity_account_id, amount, posting_date, remarks)


@router.get("/parties")
def get_parties(company_id: int | None = None, party_type: str | None = Query(default=None, pattern="^(CUSTOMER|SUPPLIER)$"),
                db: Session = Depends(get_db), _user: User = Depends(READ)):
    scope = _check_optional_company(db, _user, company_id)
    if scope is not None: return service.parties(db, scope, party_type)
    return [item for company in _company_scope(db, _user) for item in service.parties(db, company, party_type)]


@router.post("/companies/{company_id}/parties", status_code=201)
def add_party(company_id: int, data: PartyCreate, db: Session = Depends(get_db), user: User = Depends(CREATE)):
    _check_company(db, user, company_id)
    return call(service.create_party, db, user.id, company_id, data)


@router.get("/invoices")
def get_invoices(company_id: int | None = None, invoice_type: str | None = Query(default=None, pattern="^(SALES|PURCHASE)$"),
                 party_id: int | None = None, status: str | None = None, db: Session = Depends(get_db), _user: User = Depends(READ)):
    scope = _check_optional_company(db, _user, company_id)
    if scope is not None: return service.invoices(db, scope, invoice_type, party_id, status)
    return [item for company in _company_scope(db, _user) for item in service.invoices(db, company, invoice_type, party_id, status)]


@router.post("/invoices", status_code=201)
def add_invoice(data: InvoiceCreate, db: Session = Depends(get_db), user: User = Depends(APPROVE)):
    _check_company(db, user, data.company_id)
    return call(service.create_invoice, db, user.id, data)


@router.get("/dashboard")
def get_dashboard(company_id: int | None = None, from_date: date | None = None, to_date: date | None = None,
                  payment_type: str | None = Query(default=None, pattern="^(RECEIVE|PAY|INTERNAL_TRANSFER)$"),
                  account_id: int | None = None, status: str | None = Query(default=None, pattern="^(DRAFT|SUBMITTED|CANCELLED)$"),
                  db: Session = Depends(get_db), _user: User = Depends(READ)):
    if from_date and to_date and from_date > to_date: raise HTTPException(422, "from_date must not be after to_date")
    scope = _check_optional_company(db, _user, company_id)
    if scope is None and not _is_global(_user):
        # An empty access list must return empty results, never unscoped financial data.
        ids = _company_scope(db, _user)
        if not ids: return service.empty_dashboard()
        return service.dashboard(db, None, from_date, to_date, payment_type, account_id, status, ids)
    if scope is None and _is_global(_user):
        return service.dashboard(db, None, from_date, to_date, payment_type, account_id, status,
            [cid for cid in _company_scope(db, _user)])
    return service.dashboard(db, company_id, from_date, to_date, payment_type, account_id, status)


@router.get("/documents")
def get_documents(document_type: str | None = Query(default=None, pattern="^(PAYMENT_REQUEST|PAYMENT_ENTRY|PAYMENT_ORDER|RECONCILIATION)$"),
                  company_id: int | None = None, status: str | None = None, party_id: int | None = None,
                  q: str | None = Query(default=None, max_length=100), db: Session = Depends(get_db), _user: User = Depends(READ)):
    scope = _check_optional_company(db, _user, company_id)
    if scope is not None: return service.list_documents(db, document_type, scope, status, party_id, q)
    return service.list_documents(db, document_type, None, status, party_id, q, _company_scope(db, _user))


@router.get("/documents/{document_id}")
def get_document(document_id: int, db: Session = Depends(get_db), _user: User = Depends(READ)):
    result = call(service.get_document, db, document_id); _check_company(db, _user, result["company_id"]); return result


@router.get("/ledger")
def get_ledger(company_id: int | None = None, from_date: date | None = None, to_date: date | None = None,
               account_id: int | None = None, limit: int = Query(default=500, ge=1, le=1000),
               db: Session = Depends(get_db), _user: User = Depends(READ)):
    if from_date and to_date and from_date > to_date: raise HTTPException(422, "from_date must not be after to_date")
    scope = _check_optional_company(db, _user, company_id)
    if scope is not None: return service.ledger(db, scope, from_date, to_date, account_id, limit)
    if not _is_global(_user):
        return [item for cid in _company_scope(db, _user) for item in service.ledger(db, cid, from_date, to_date, account_id, limit)]
    return service.ledger(db, company_id, from_date, to_date, account_id, limit)


@router.post("/payment-requests", status_code=201)
def add_payment_request(data: PaymentRequestCreate, db: Session = Depends(get_db), user: User = Depends(CREATE)):
    _check_company(db, user, data.company_id)
    return call(service.create_payment_request, db, user.id, data)


@router.post("/payment-entries", status_code=201)
def add_payment_entry(data: PaymentEntryCreate, db: Session = Depends(get_db), user: User = Depends(CREATE)):
    _check_company(db, user, data.company_id)
    return call(service.create_payment_entry, db, user.id, data)


@router.post("/payment-orders", status_code=201)
def add_payment_order(data: PaymentOrderCreate, db: Session = Depends(get_db), user: User = Depends(CREATE)):
    _check_company(db, user, data.company_id)
    return call(service.create_payment_order, db, user.id, data)


@router.post("/reconciliations", status_code=201)
def add_reconciliation(data: ReconciliationCreate, db: Session = Depends(get_db), user: User = Depends(APPROVE)):
    _check_company(db, user, data.company_id)
    return call(service.reconcile, db, user.id, data)


@router.put("/documents/{document_id}")
def edit_draft(document_id: int, payload: dict, db: Session = Depends(get_db), user: User = Depends(CREATE)):
    row = db.get(service.PaymentDocument, document_id)
    if not row: raise HTTPException(404, "Payment document not found")
    _check_company(db, user, row.company_id)
    schema_by_type = {"PAYMENT_REQUEST": (PaymentRequestCreate, service.update_payment_request),
        "PAYMENT_ENTRY": (PaymentEntryCreate, service.update_payment_entry), "PAYMENT_ORDER": (PaymentOrderCreate, service.update_payment_order)}
    target = schema_by_type.get(row.document_type)
    if not target: raise HTTPException(409, "This document type cannot be edited")
    schema, operation = target
    try: data = schema.model_validate(payload)
    except ValidationError as exc: raise HTTPException(422, detail=exc.errors()) from exc
    _check_company(db, user, data.company_id)
    return call(operation, db, user.id, document_id, data)


@router.post("/documents/{document_id}/submit")
def submit(document_id: int, db: Session = Depends(get_db), user: User = Depends(APPROVE)):
    row = db.get(service.PaymentDocument, document_id)
    if not row: raise HTTPException(404, "Payment document not found")
    _check_company(db, user, row.company_id)
    actions = {"PAYMENT_REQUEST": service.submit_payment_request, "PAYMENT_ENTRY": service.submit_payment_entry, "PAYMENT_ORDER": service.submit_payment_order}
    fn = actions.get(row.document_type)
    if not fn: raise HTTPException(409, "This document type cannot be submitted with this action")
    return call(fn, db, user.id, document_id)


@router.post("/documents/{document_id}/cancel")
def cancel(document_id: int, db: Session = Depends(get_db), user: User = Depends(APPROVE)):
    row = db.get(service.PaymentDocument, document_id)
    if not row: raise HTTPException(404, "Payment document not found")
    _check_company(db, user, row.company_id)
    return call(service.cancel_document, db, user.id, document_id)
