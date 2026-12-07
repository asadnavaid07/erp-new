import hashlib
import uuid
from datetime import date, datetime
from decimal import Decimal

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, Response, status
from fastapi.responses import FileResponse
from sqlalchemy import case, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm.exc import NoResultFound
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models.cash_management import (
    AuditLog,
    CashAccount,
    CashAllocation,
    CashLedgerAccount,
    CashReconciliation,
    CashReconciliationRequest,
    CashTransaction,
    CashTransactionEntry,
    Expense,
    ExpenseAttachment,
    ExpenseCategory,
    ExpenseReview,
)
from app.models.security import Role, User
from app.schemas.cash_management import (
    AdjustmentCreate,
    AllocationCreate,
    AllocationResponse,
    AttachmentResponse,
    CashAdjustmentResponse,
    CashAccountResponse,
    CategoryResponse,
    CashEmployeeResponse,
    DashboardSummary,
    EntryResponse,
    ExpenseCreate,
    ExpenseResponse,
    ExpenseReviewCreate,
    ExpenseReviewResponse,
    InitialCash,
    Paginated,
    ReconciliationCreate,
    ReconciliationRequestCreate,
    ReconciliationRequestResponse,
    ReconciliationResponse,
    ReconciliationReview,
    RefundCreate,
    ReversalCreate,
    ReturnCreate,
    TransactionResponse,
)
from app.security import EMPLOYEE_ROLE_NAMES, require_cash_user, require_cfo, require_employee
from app.services import cash_management as cash
from app.services import file_storage


router = APIRouter(prefix="/api/cash", tags=["Cash Management"])
def _service_error(exc: Exception):
    if isinstance(exc, NoResultFound):
        raise HTTPException(status_code=404, detail="Cash management record not found") from exc
    if isinstance(exc, IntegrityError):
        raise HTTPException(status_code=409, detail="The request conflicts with an existing record") from exc
    if isinstance(exc, cash.CashManagementError):
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    raise exc


def _run(function, *args, **kwargs):
    try:
        return function(*args, **kwargs)
    except (cash.CashManagementError, IntegrityError, NoResultFound) as exc:
        _service_error(exc)


def _page(query, db: Session, offset: int, limit: int, schema):
    total = query.order_by(None).count()
    rows = query.offset(offset).limit(limit).all()
    return Paginated[schema](total=total, offset=offset, limit=limit, items=rows)


def _employee_cash_account(db: Session, user_id: int) -> CashAccount | None:
    return db.query(CashAccount).filter(
        CashAccount.account_type == "EMPLOYEE", CashAccount.owner_user_id == user_id
    ).first()


def _account_response(db: Session, account: CashAccount) -> CashAccountResponse:
    owner = db.get(User, account.owner_user_id) if account.owner_user_id is not None else None
    balance = cash.account_balance(db, account.id)
    return CashAccountResponse(
        id=account.id, account_name=account.account_name, account_type=account.account_type,
        owner_user_id=account.owner_user_id, owner_username=owner.username if owner else None,
        owner_email=owner.email if owner else None, currency=account.currency,
        status=account.status, balance=balance, created_at=account.created_at,
    )


def _transaction_response(transaction: CashTransaction) -> TransactionResponse:
    return TransactionResponse(
        id=transaction.id, transaction_reference=transaction.transaction_reference,
        transaction_type=transaction.transaction_type, reference_id=transaction.reference_id,
        description=transaction.description, created_by=transaction.created_by,
        transaction_date=transaction.transaction_date, status=transaction.status,
        reversal_of_id=transaction.reversal_of_id, created_at=transaction.created_at,
        entries=[EntryResponse(
            id=entry.id, account_id=entry.account_id, account_name=entry.account.account_name,
            account_kind=entry.account.account_kind, entry_type=entry.entry_type, amount=entry.amount,
        ) for entry in transaction.entries],
    )


@router.get("/dashboard", response_model=DashboardSummary)
def cfo_dashboard(db: Session = Depends(get_db), _cfo: User = Depends(require_cfo)):
    company = db.query(CashAccount).filter(CashAccount.account_type == "COMPANY").one()
    employee_accounts = db.query(CashAccount).filter(CashAccount.account_type == "EMPLOYEE", CashAccount.status == "ACTIVE").all()
    employee_balance = sum((cash.account_balance(db, a.id) for a in employee_accounts), Decimal("0.00"))
    start_of_month = date.today().replace(day=1)
    expense_total = db.execute(
        select(func.coalesce(func.sum(case(
            (CashTransactionEntry.entry_type == "DEBIT", CashTransactionEntry.amount),
            else_=-CashTransactionEntry.amount,
        )), 0)).join(CashTransaction).join(CashLedgerAccount).where(
            CashLedgerAccount.account_kind == "EXPENSE",
            CashTransaction.transaction_date >= start_of_month,
        )
    ).scalar_one()
    return DashboardSummary(
        company_cash_balance=cash.account_balance(db, company.id),
        employee_cash_balance=employee_balance,
        active_employee_accounts=len(employee_accounts),
        pending_expenses=db.query(Expense).filter(Expense.status == "SUBMITTED").count(),
        pending_reconciliations=db.query(CashReconciliation).filter(CashReconciliation.status.in_(["SUBMITTED", "DISCREPANCY"])).count(),
        expenses_this_month=Decimal(expense_total or 0).quantize(Decimal("0.01")),
        total_recorded_expenses=Decimal(db.execute(
            select(func.coalesce(func.sum(case(
                (CashTransactionEntry.entry_type == "DEBIT", CashTransactionEntry.amount),
                else_=-CashTransactionEntry.amount,
            )), 0))
            .join(CashTransaction).join(CashLedgerAccount)
            .where(CashLedgerAccount.account_kind == "EXPENSE", CashTransaction.status == "POSTED")
        ).scalar_one() or 0).quantize(Decimal("0.01")),
        total_cash_allocated=Decimal(db.query(func.coalesce(func.sum(CashAllocation.amount), 0)).filter(CashAllocation.status == "POSTED").scalar() or 0).quantize(Decimal("0.01")),
        employees_holding_cash=sum(1 for a in employee_accounts if cash.account_balance(db, a.id) > 0),
        total_company_cash=(cash.account_balance(db, company.id) + employee_balance).quantize(Decimal("0.01")),
        reconciliation_discrepancies=db.query(CashReconciliation).filter(CashReconciliation.status == "DISCREPANCY").count(),
    )


@router.get("/employees", response_model=list[CashEmployeeResponse])
def cash_employees(db: Session = Depends(get_db), _cfo: User = Depends(require_cfo)):
    employees = db.query(User).filter(User.is_active.is_(True)).order_by(User.username).all()
    result = []
    for employee in employees:
        if not any(role.name in EMPLOYEE_ROLE_NAMES for role in employee.roles):
            continue
        account = _employee_cash_account(db, employee.id)
        result.append(CashEmployeeResponse(
            id=employee.id, username=employee.username, email=employee.email,
            department=None, cash_account_id=account.id if account else None,
            cash_balance=cash.account_balance(db, account.id) if account else Decimal("0.00"),
            account_status=account.status if account else None,
        ))
    return result


@router.get("/accounts", response_model=Paginated[CashAccountResponse])
def list_cash_accounts(offset: int = Query(0, ge=0), limit: int = Query(50, ge=1, le=200),
                       db: Session = Depends(get_db), _cfo: User = Depends(require_cfo)):
    query = db.query(CashAccount).order_by(CashAccount.account_type, CashAccount.account_name)
    total = query.order_by(None).count()
    accounts = query.offset(offset).limit(limit).all()
    return Paginated[CashAccountResponse](total=total, offset=offset, limit=limit,
                                          items=[_account_response(db, account) for account in accounts])


@router.get("/accounts/me", response_model=CashAccountResponse)
def my_cash_account(db: Session = Depends(get_db), user: User = Depends(require_employee)):
    account = _employee_cash_account(db, user.id)
    if account is None:
        raise HTTPException(status_code=404, detail="No employee cash account has been allocated yet")
    return _account_response(db, account)


@router.get("/accounts/employees", response_model=Paginated[CashAccountResponse])
def employee_cash_accounts(offset: int = Query(0, ge=0), limit: int = Query(50, ge=1, le=200),
                           db: Session = Depends(get_db), _cfo: User = Depends(require_cfo)):
    query = db.query(CashAccount).filter(CashAccount.account_type == "EMPLOYEE").order_by(CashAccount.id.desc())
    total = query.order_by(None).count()
    accounts = query.offset(offset).limit(limit).all()
    return Paginated[CashAccountResponse](total=total, offset=offset, limit=limit,
                                          items=[_account_response(db, account) for account in accounts])


@router.post("/accounts/company/initialize", response_model=TransactionResponse, status_code=201)
def initialize_company_cash(payload: InitialCash, idempotency_key: str = Header(..., alias="Idempotency-Key", min_length=8, max_length=120),
                            db: Session = Depends(get_db), user: User = Depends(require_cfo)):
    transaction = _run(cash.initialize_company_cash, db, amount=payload.amount, actor_id=user.id,
                       idempotency_key=idempotency_key, transaction_date=payload.transaction_date)
    db.refresh(transaction)
    return _transaction_response(transaction)


@router.post("/allocations", response_model=AllocationResponse, status_code=201)
def create_cash_allocation(payload: AllocationCreate,
                           idempotency_key: str = Header(..., alias="Idempotency-Key", min_length=8, max_length=120),
                           db: Session = Depends(get_db), user: User = Depends(require_cfo)):
    employee = db.query(User).filter(User.id == payload.employee_id, User.is_active.is_(True)).first()
    if employee is None or not any(role.name in EMPLOYEE_ROLE_NAMES for role in employee.roles):
        raise HTTPException(status_code=404, detail="Active employee account not found")
    company = db.query(CashAccount).filter(CashAccount.account_type == "COMPANY").one()
    destination = _employee_cash_account(db, employee.id)
    if destination is None:
        destination = CashAccount(account_name=f"Employee Cash - {employee.username}",
                                  account_type="EMPLOYEE", owner_user_id=employee.id, currency=company.currency)
        db.add(destination)
        db.flush()
        db.add(CashLedgerAccount(account_name=destination.account_name, account_kind="CASH", cash_account=destination))
        db.commit()
        db.refresh(destination)
    reference = f"ALLOC-{hashlib.sha256(idempotency_key.encode()).hexdigest()[:24].upper()}"
    employee_id = employee.id
    company_id = company.id
    destination_id = destination.id
    db.rollback()
    allocation = _run(cash.create_allocation, db, allocation_reference=reference,
                      employee_id=employee_id, source_account_id=company_id,
                      destination_account_id=destination_id, amount=payload.amount,
                      allocation_type=payload.allocation_type, allocation_date=payload.allocation_date,
                      created_by=user.id, description=payload.description)
    return allocation


@router.get("/allocations", response_model=Paginated[AllocationResponse])
def allocation_history(employee_id: int | None = None, offset: int = Query(0, ge=0),
                       limit: int = Query(50, ge=1, le=200), db: Session = Depends(get_db),
                       _cfo: User = Depends(require_cfo)):
    query = db.query(CashAllocation)
    if employee_id is not None:
        query = query.filter(CashAllocation.employee_id == employee_id)
    return _page(query.order_by(CashAllocation.id.desc()), db, offset, limit, AllocationResponse)


@router.get("/allocations/me", response_model=list[AllocationResponse])
def my_allocations(db: Session = Depends(get_db), user: User = Depends(require_employee)):
    return db.query(CashAllocation).filter(CashAllocation.employee_id == user.id).order_by(CashAllocation.id.desc()).limit(200).all()


@router.post("/allocations/{allocation_id}/acknowledge", response_model=AllocationResponse)
def acknowledge_cash_allocation(allocation_id: int, db: Session = Depends(get_db), user: User = Depends(require_employee)):
    allocation = db.query(CashAllocation).filter(CashAllocation.id == allocation_id).first()
    if allocation is None or allocation.employee_id != user.id:
        raise HTTPException(status_code=404, detail="Allocation not found")
    return _run(cash.acknowledge_allocation, db, allocation_id=allocation_id, actor_id=user.id)


@router.post("/allocations/{allocation_id}/confirm-handover", response_model=AllocationResponse)
def cfo_confirm_allocation_handover(allocation_id: int, db: Session = Depends(get_db), user: User = Depends(require_cfo)):
    allocation = db.query(CashAllocation).filter(CashAllocation.id == allocation_id).first()
    if allocation is None:
        raise HTTPException(status_code=404, detail="Allocation not found")
    return _run(cash.acknowledge_allocation, db, allocation_id=allocation_id, actor_id=user.id)


@router.post("/allocations/{allocation_id}/post", response_model=AllocationResponse)
def post_cash_allocation(allocation_id: int, idempotency_key: str = Header(..., alias="Idempotency-Key", min_length=8, max_length=120),
                         db: Session = Depends(get_db), _cfo: User = Depends(require_cfo)):
    allocation = _run(cash.post_allocation, db, allocation_id=allocation_id, idempotency_key=idempotency_key)
    if allocation.status == "POSTED":
        db.refresh(allocation)
    return allocation


@router.post("/expenses", response_model=ExpenseResponse, status_code=201)
def submit_expense(payload: ExpenseCreate, idempotency_key: str = Header(..., alias="Idempotency-Key", min_length=8, max_length=120),
                   db: Session = Depends(get_db), user: User = Depends(require_employee)):
    reference = f"EXP-{hashlib.sha256(idempotency_key.encode()).hexdigest()[:24].upper()}"
    return _run(cash.record_expense, db, expense_reference=reference, employee_id=user.id,
                cash_account_id=payload.cash_account_id, category_id=payload.category_id,
                title=payload.title, vendor_name=payload.vendor_name, invoice_number=payload.invoice_number,
                amount=payload.amount, purchase_date=payload.purchase_date, description=payload.description,
                submitted_by=user.id, idempotency_key=idempotency_key)


@router.get("/expenses", response_model=Paginated[ExpenseResponse])
def list_expenses(offset: int = Query(0, ge=0), limit: int = Query(50, ge=1, le=200),
                  expense_status: str | None = Query(None, alias="status"),
                  db: Session = Depends(get_db), current=Depends(require_cash_user)):
    user = current
    query = db.query(Expense)
    if not any(role.name == "CFO" for role in user.roles):
        query = query.filter(Expense.employee_id == user.id)
    if expense_status:
        query = query.filter(Expense.status == expense_status.upper())
    return _page(query.order_by(Expense.id.desc()), db, offset, limit, ExpenseResponse)


@router.post("/expenses/{expense_id}/reviews", response_model=ExpenseReviewResponse, status_code=201)
def review_cash_expense(expense_id: int, payload: ExpenseReviewCreate, db: Session = Depends(get_db), user: User = Depends(require_cfo)):
    expense = db.query(Expense).filter(Expense.id == expense_id).first()
    if expense is None:
        raise HTTPException(status_code=404, detail="Expense not found")
    return _run(cash.review_expense, db, expense_id=expense_id, reviewed_by=user.id,
                review_status=payload.review_status, comments=payload.comments)


@router.get("/expenses/{expense_id}/reviews", response_model=list[ExpenseReviewResponse])
def expense_review_history(expense_id: int, db: Session = Depends(get_db), current=Depends(require_cash_user)):
    user = current
    expense = db.query(Expense).filter(Expense.id == expense_id).first()
    if expense is None or (not any(role.name == "CFO" for role in user.roles) and expense.employee_id != user.id):
        raise HTTPException(status_code=404, detail="Expense not found")
    return db.query(ExpenseReview).filter(ExpenseReview.expense_id == expense_id).order_by(ExpenseReview.id.desc()).all()


@router.get("/transactions", response_model=Paginated[TransactionResponse])
def transaction_ledger(offset: int = Query(0, ge=0), limit: int = Query(50, ge=1, le=200),
                       transaction_type: str | None = None, db: Session = Depends(get_db),
                       _cfo: User = Depends(require_cfo)):
    query = db.query(CashTransaction).options(joinedload(CashTransaction.entries).joinedload(CashTransactionEntry.account))
    if transaction_type:
        query = query.filter(CashTransaction.transaction_type == transaction_type.upper())
    total = query.order_by(None).count()
    rows = query.order_by(CashTransaction.id.desc()).offset(offset).limit(limit).all()
    return Paginated[TransactionResponse](total=total, offset=offset, limit=limit,
                                          items=[_transaction_response(item) for item in rows])


@router.post("/reconciliations", response_model=ReconciliationResponse, status_code=201)
def create_reconciliation(payload: ReconciliationCreate, db: Session = Depends(get_db), user: User = Depends(require_employee)):
    account = db.get(CashAccount, payload.cash_account_id)
    if account is None or account.owner_user_id != user.id:
        raise HTTPException(status_code=404, detail="Cash account not found")
    account_id = account.id
    db.rollback()
    reconciliation = _run(cash.submit_reconciliation, db, employee_id=user.id, cash_account_id=account_id,
                actual_balance=payload.actual_balance, requested_by=user.id, explanation=payload.explanation)
    request_row = db.query(CashReconciliationRequest).filter(
        CashReconciliationRequest.employee_id == user.id, CashReconciliationRequest.status == "REQUESTED"
    ).order_by(CashReconciliationRequest.id.desc()).first()
    if request_row:
        request_row.status = "RESPONDED"
        request_row.reconciliation_id = reconciliation.id
        request_row.responded_at = datetime.utcnow()
        db.commit()
    return reconciliation


@router.post("/reconciliation-requests", response_model=ReconciliationRequestResponse, status_code=201)
def request_employee_reconciliation(payload: ReconciliationRequestCreate, db: Session = Depends(get_db), user: User = Depends(require_cfo)):
    employee = db.query(User).filter(User.id == payload.employee_id, User.is_active.is_(True)).first()
    if employee is None or not any(role.name == "EMPLOYEE" for role in employee.roles):
        raise HTTPException(status_code=404, detail="Active employee account not found")
    pending = db.query(CashReconciliationRequest).filter(
        CashReconciliationRequest.employee_id == employee.id, CashReconciliationRequest.status == "REQUESTED"
    ).first()
    if pending:
        raise HTTPException(status_code=409, detail="A reconciliation request is already pending for this employee")
    row = CashReconciliationRequest(employee_id=employee.id, requested_by=user.id, request_note=payload.request_note)
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


@router.get("/reconciliation-requests", response_model=Paginated[ReconciliationRequestResponse])
def list_reconciliation_requests(offset: int = Query(0, ge=0), limit: int = Query(50, ge=1, le=200),
                                 db: Session = Depends(get_db), _cfo: User = Depends(require_cfo)):
    query = db.query(CashReconciliationRequest).order_by(CashReconciliationRequest.id.desc())
    return _page(query, db, offset, limit, ReconciliationRequestResponse)


@router.get("/reconciliations", response_model=Paginated[ReconciliationResponse])
def list_reconciliations(offset: int = Query(0, ge=0), limit: int = Query(50, ge=1, le=200),
                         db: Session = Depends(get_db), _cfo: User = Depends(require_cfo)):
    query = db.query(CashReconciliation).order_by(CashReconciliation.id.desc())
    return _page(query, db, offset, limit, ReconciliationResponse)


@router.post("/reconciliations/{reconciliation_id}/review", response_model=ReconciliationResponse)
def review_cash_reconciliation(reconciliation_id: int, payload: ReconciliationReview,
                               db: Session = Depends(get_db), user: User = Depends(require_cfo)):
    return _run(cash.review_reconciliation, db, reconciliation_id=reconciliation_id,
                reviewed_by=user.id, status=payload.status, explanation=payload.explanation)


@router.post("/returns", response_model=TransactionResponse, status_code=201)
def create_cash_return(payload: ReturnCreate, idempotency_key: str = Header(..., alias="Idempotency-Key", min_length=8, max_length=120),
                       db: Session = Depends(get_db), user: User = Depends(require_cfo)):
    company = db.query(CashAccount).filter(CashAccount.account_type == "COMPANY").one()
    employee = db.get(CashAccount, payload.employee_account_id)
    if employee is None or employee.owner_user_id is None:
        raise HTTPException(status_code=404, detail="Employee cash account not found")
    employee_user = db.get(User, employee.owner_user_id)
    if employee_user is None or not employee_user.is_active or not any(role.name == "EMPLOYEE" for role in employee_user.roles):
        raise HTTPException(status_code=404, detail="Active employee account not found")
    company_id, employee_id = company.id, employee.owner_user_id
    db.rollback()
    transaction = _run(cash.return_cash, db, employee_account_id=payload.employee_account_id,
                       company_account_id=company_id, employee_id=employee_id,
                       amount=payload.amount, actor_id=user.id, idempotency_key=idempotency_key,
                       description=payload.description)
    db.refresh(transaction)
    return _transaction_response(transaction)


@router.post("/expenses/{expense_id}/refunds", response_model=TransactionResponse, status_code=201)
def refund_cash_expense(expense_id: int, payload: RefundCreate,
                        idempotency_key: str = Header(..., alias="Idempotency-Key", min_length=8, max_length=120),
                        db: Session = Depends(get_db), user: User = Depends(require_cfo)):
    transaction = _run(cash.record_refund, db, expense_id=expense_id, amount=payload.amount,
                       actor_id=user.id, idempotency_key=idempotency_key, description=payload.description)
    db.refresh(transaction)
    return _transaction_response(transaction)


@router.post("/adjustments", response_model=CashAdjustmentResponse, status_code=201)
def create_cash_adjustment(payload: AdjustmentCreate,
                           idempotency_key: str = Header(..., alias="Idempotency-Key", min_length=8, max_length=120),
                           db: Session = Depends(get_db), user: User = Depends(require_cfo)):
    return _run(cash.post_cash_adjustment, db, cash_account_id=payload.cash_account_id,
                amount=payload.amount, adjustment_type=payload.adjustment_type, reason=payload.reason,
                approved_by=user.id, idempotency_key=idempotency_key)


@router.post("/transactions/{transaction_id}/reversal", response_model=TransactionResponse, status_code=201)
def reverse_cash_transaction(transaction_id: int, payload: ReversalCreate,
                             idempotency_key: str = Header(..., alias="Idempotency-Key", min_length=8, max_length=120),
                             db: Session = Depends(get_db), user: User = Depends(require_cfo)):
    transaction = _run(cash.reverse_transaction, db, transaction_id=transaction_id,
                       actor_id=user.id, idempotency_key=idempotency_key, reason=payload.reason)
    db.refresh(transaction)
    return _transaction_response(transaction)


@router.get("/categories", response_model=list[CategoryResponse])
def list_expense_categories(db: Session = Depends(get_db), _user: User = Depends(require_cash_user)):
    return db.query(ExpenseCategory).filter(ExpenseCategory.is_active.is_(True)).order_by(ExpenseCategory.category_name).all()


@router.get("/reports/monthly")
def monthly_report(year: int = Query(date.today().year, ge=2000, le=2200),
                   db: Session = Depends(get_db), _cfo: User = Depends(require_cfo)):
    dialect_name = db.get_bind().dialect.name if db.get_bind() else "sqlite"
    month_expr = (
        func.strftime("%Y-%m", CashTransaction.transaction_date)
        if dialect_name == "sqlite"
        else func.to_char(CashTransaction.transaction_date, "YYYY-MM")
    ).label("month")
    rows = db.execute(
        select(
            month_expr,
            CashLedgerAccount.account_name.label("category"),
            func.sum(case((CashTransactionEntry.entry_type == "DEBIT", CashTransactionEntry.amount),
                          else_=-CashTransactionEntry.amount)).label("net_amount"),
        ).join(CashTransaction).join(CashLedgerAccount).where(
            CashLedgerAccount.account_kind == "EXPENSE",
            CashTransaction.transaction_date >= date(year, 1, 1),
            CashTransaction.transaction_date < date(year + 1, 1, 1),
        ).group_by("month", "category").order_by("month", "category")
    ).all()
    return {"year": year, "items": [{"month": r.month, "category": r.category,
                                     "net_expense": str(Decimal(r.net_amount or 0).quantize(Decimal("0.01")))} for r in rows]}


@router.get("/expenses/{expense_id}/attachments", response_model=list[AttachmentResponse])
def list_expense_attachments(expense_id: int, db: Session = Depends(get_db), current=Depends(require_cash_user)):
    user = current
    expense = db.query(Expense).filter(Expense.id == expense_id).first()
    if expense is None or (not any(role.name == "CFO" for role in user.roles) and expense.employee_id != user.id):
        raise HTTPException(status_code=404, detail="Expense not found")
    return db.query(ExpenseAttachment).filter(ExpenseAttachment.expense_id == expense_id).order_by(ExpenseAttachment.id).all()


@router.post("/expenses/{expense_id}/attachments", response_model=AttachmentResponse, status_code=201)
async def upload_expense_attachment(expense_id: int, request: Request,
                                    file_name: str = Header(..., alias="X-File-Name"),
                                    db: Session = Depends(get_db), current=Depends(require_cash_user)):
    user = current
    expense = db.query(Expense).filter(Expense.id == expense_id).first()
    if expense is None or (not any(role.name == "CFO" for role in user.roles) and expense.employee_id != user.id):
        raise HTTPException(status_code=404, detail="Expense not found")
    stored = None
    try:
        declared_type = request.headers.get("content-type", "")
        stored = await file_storage.store_invoice(request.stream(), filename=file_name, content_type=declared_type)
        duplicate = db.query(ExpenseAttachment).filter(
            ExpenseAttachment.expense_id == expense_id, ExpenseAttachment.file_hash == stored.sha256
        ).first()
        if duplicate:
            raise HTTPException(status_code=409, detail="This invoice is already attached to the expense")
        attachment = ExpenseAttachment(
            expense_id=expense_id, file_name=stored.original_name, file_path=stored.storage_key,
            file_type=stored.content_type, file_size=stored.size, file_hash=stored.sha256, uploaded_by=user.id,
        )
        db.add(attachment)
        db.add(AuditLog(user_id=user.id, action="UPLOAD", entity_type="ExpenseAttachment",
                        entity_id=str(expense_id), new_values={"file_hash": stored.sha256, "file_size": stored.size}))
        db.commit()
        db.refresh(attachment)
        return attachment
    except file_storage.InvoiceStorageError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
    except HTTPException:
        if stored:
            file_storage.delete_invoice(stored.storage_key)
        raise
    except Exception as exc:
        db.rollback()
        if stored:
            file_storage.delete_invoice(stored.storage_key)
        if isinstance(exc, IntegrityError):
            raise HTTPException(status_code=409, detail="This invoice is already attached to the expense") from exc
        raise HTTPException(status_code=500, detail="Unable to store invoice") from exc


@router.get("/attachments/{attachment_id}/download")
def download_expense_attachment(attachment_id: int, db: Session = Depends(get_db), current=Depends(require_cash_user)):
    user = current
    attachment = db.query(ExpenseAttachment).filter(ExpenseAttachment.id == attachment_id).first()
    if attachment is None:
        raise HTTPException(status_code=404, detail="Invoice attachment not found")
    expense = db.get(Expense, attachment.expense_id)
    if not any(role.name == "CFO" for role in user.roles) and expense.employee_id != user.id:
        raise HTTPException(status_code=404, detail="Invoice attachment not found")
    try:
        path = file_storage.resolve_invoice_path(attachment.file_path)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Invoice file not found")
    return FileResponse(path, media_type=attachment.file_type or "application/octet-stream",
                        filename=attachment.file_name, content_disposition_type="attachment",
                        headers={"X-Content-Type-Options": "nosniff", "Cache-Control": "no-store"})
