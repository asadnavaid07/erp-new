"""Employee cash views and CFO-managed additional-cash requests."""

import hashlib
from datetime import date, datetime
from decimal import Decimal

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request
from fastapi.responses import FileResponse
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload
from sqlalchemy.orm.exc import NoResultFound

from app.database import get_db
from app.models.cash_management import (
    AdditionalCashRequest,
    AdditionalCashRequestAttachment,
    AuditLog,
    CashAccount,
    CashAllocation,
    CashLedgerAccount,
    CashTransaction,
    CashTransactionEntry,
    Expense,
)
from app.models.security import User
from app.schemas.cash_management import (
    AdditionalCashRequestApprove,
    AdditionalCashRequestAttachmentResponse,
    AdditionalCashRequestCreate,
    AdditionalCashRequestDisburse,
    AdditionalCashRequestReject,
    AdditionalCashRequestResponse,
    CashAccountResponse,
    EmployeeCashDashboard,
    EmployeeTransactionResponse,
    ExpenseResponse,
    Paginated,
    TransactionResponse,
)
from app.security import require_cash_user, require_cfo, require_employee
from app.services import cash_management as cash
from app.services import file_storage

router = APIRouter(prefix="/api/cash", tags=["Employee Cash Management"])


def _raise_service_error(exc: Exception):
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
        _raise_service_error(exc)


def _employee_account(db: Session, user_id: int) -> CashAccount | None:
    return db.query(CashAccount).filter(
        CashAccount.account_type == "EMPLOYEE", CashAccount.owner_user_id == user_id
    ).one_or_none()


def _paginated(query, offset: int, limit: int, schema):
    total = query.order_by(None).count()
    rows = query.offset(offset).limit(limit).all()
    return Paginated[schema](total=total, offset=offset, limit=limit, items=rows)


def _request_response(db: Session, item: AdditionalCashRequest) -> AdditionalCashRequestResponse:
    employee = db.get(User, item.employee_id)
    account = _employee_account(db, item.employee_id)
    allocations = db.query(func.coalesce(func.sum(CashAllocation.amount), 0)).filter(
        CashAllocation.employee_id == item.employee_id, CashAllocation.status == "POSTED"
    ).scalar()
    expenses = db.query(func.coalesce(func.sum(Expense.amount), 0)).filter(
        Expense.employee_id == item.employee_id, Expense.status != "REVERSED"
    ).scalar()
    return AdditionalCashRequestResponse(
        id=item.id, request_reference=item.request_reference, employee_id=item.employee_id,
        employee_username=employee.username if employee else "Unknown employee",
        current_cash_balance=cash.account_balance(db, account.id) if account else Decimal("0.00"),
        previous_allocations=Decimal(allocations or 0).quantize(Decimal("0.01")),
        total_expenses=Decimal(expenses or 0).quantize(Decimal("0.01")),
        requested_amount=item.requested_amount, reason=item.reason, notes=item.notes,
        status=item.status, requested_at=item.requested_at, approved_amount=item.approved_amount,
        decided_by=item.decided_by, decided_at=item.decided_at, decision_reason=item.decision_reason,
        allocation_id=item.allocation_id, actual_disbursed_amount=item.actual_disbursed_amount,
        disbursed_at=item.disbursed_at,
    )


def _request_page(db: Session, query, offset: int, limit: int):
    total = query.order_by(None).count()
    items = query.offset(offset).limit(limit).all()
    return Paginated[AdditionalCashRequestResponse](
        total=total, offset=offset, limit=limit,
        items=[_request_response(db, item) for item in items],
    )


def _employee_transactions(db: Session, user: User, limit: int = 100) -> list[EmployeeTransactionResponse]:
    account = _employee_account(db, user.id)
    if account is None:
        return []
    ledger_account = db.query(CashLedgerAccount).filter(
        CashLedgerAccount.cash_account_id == account.id
    ).one_or_none()
    if ledger_account is None:
        return []
    transactions = db.query(CashTransaction).join(CashTransaction.entries).filter(
        CashTransactionEntry.account_id == ledger_account.id
    ).options(joinedload(CashTransaction.entries).joinedload(CashTransactionEntry.account)).order_by(
        CashTransaction.id.asc()
    ).all()
    balance = Decimal("0.00")
    result: list[EmployeeTransactionResponse] = []
    for transaction in transactions:
        for entry in transaction.entries:
            if entry.account_id == ledger_account.id:
                balance += entry.amount if entry.entry_type == "DEBIT" else -entry.amount
        own_entries = [entry for entry in transaction.entries if entry.account_id == ledger_account.id]
        base = TransactionResponse(
            id=transaction.id, transaction_reference=transaction.transaction_reference,
            transaction_type=transaction.transaction_type, reference_id=transaction.reference_id,
            description=transaction.description, created_by=transaction.created_by,
            transaction_date=transaction.transaction_date, status=transaction.status,
            reversal_of_id=transaction.reversal_of_id, created_at=transaction.created_at,
            entries=[{"id": entry.id, "account_id": entry.account_id,
                      "account_name": entry.account.account_name,
                      "account_kind": entry.account.account_kind,
                      "entry_type": entry.entry_type, "amount": entry.amount}
                     for entry in own_entries],
        )
        result.append(EmployeeTransactionResponse(**base.model_dump(), resulting_balance=balance.quantize(Decimal("0.01"))))
    return list(reversed(result[-limit:]))


@router.get("/employee/dashboard", response_model=EmployeeCashDashboard)
def employee_dashboard(db: Session = Depends(get_db), user: User = Depends(require_employee)):
    account = _employee_account(db, user.id)
    posted_allocations = db.query(CashAllocation).filter(
        CashAllocation.employee_id == user.id, CashAllocation.status == "POSTED"
    ).all()
    expenses = db.query(Expense).filter(Expense.employee_id == user.id).order_by(Expense.id.desc()).all()
    amount_expenses = sum((expense.amount for expense in expenses if expense.status != "REVERSED"), Decimal("0.00"))
    transactions = _employee_transactions(db, user, 10)
    return EmployeeCashDashboard(
        employee_id=user.id, username=user.username, cash_account_id=account.id if account else None,
        total_allocated=sum((allocation.amount for allocation in posted_allocations), Decimal("0.00")),
        total_expenses=amount_expenses.quantize(Decimal("0.01")),
        available_cash=cash.account_balance(db, account.id) if account else Decimal("0.00"),
        additional_cash_received=sum((allocation.amount for allocation in posted_allocations
                                     if allocation.allocation_type == "ADDITIONAL"), Decimal("0.00")),
        pending_additional_requests=db.query(AdditionalCashRequest).filter(
            AdditionalCashRequest.employee_id == user.id,
            AdditionalCashRequest.status == "PENDING",
        ).count(),
        recent_transactions=transactions,
        recent_expenses=[ExpenseResponse.model_validate(expense) for expense in expenses[:10]],
    )


@router.get("/transactions/me", response_model=list[EmployeeTransactionResponse])
def employee_transactions(db: Session = Depends(get_db), user: User = Depends(require_employee)):
    return _employee_transactions(db, user)


@router.get("/additional-cash-requests/me", response_model=Paginated[AdditionalCashRequestResponse])
def my_additional_cash_requests(offset: int = Query(0, ge=0), limit: int = Query(50, ge=1, le=200),
                                db: Session = Depends(get_db), user: User = Depends(require_employee)):
    query = db.query(AdditionalCashRequest).filter(
        AdditionalCashRequest.employee_id == user.id
    ).order_by(AdditionalCashRequest.id.desc())
    return _request_page(db, query, offset, limit)


@router.post("/additional-cash-requests", response_model=AdditionalCashRequestResponse, status_code=201)
def create_additional_cash_request(
    payload: AdditionalCashRequestCreate,
    idempotency_key: str = Header(..., alias="Idempotency-Key", min_length=8, max_length=120),
    db: Session = Depends(get_db), user: User = Depends(require_employee),
):
    reference = f"REQ-{hashlib.sha256(f'{user.id}:{idempotency_key}'.encode()).hexdigest()[:24].upper()}"
    item = _run(cash.create_additional_cash_request, db, request_reference=reference,
                employee_id=user.id, requested_amount=payload.requested_amount,
                reason=payload.reason, notes=payload.notes)
    return _request_response(db, item)


@router.post("/additional-cash-requests/{request_id}/cancel", response_model=AdditionalCashRequestResponse)
def cancel_my_cash_request(request_id: int, db: Session = Depends(get_db), user: User = Depends(require_employee)):
    item = _run(cash.cancel_additional_cash_request, db, request_id=request_id, employee_id=user.id)
    return _request_response(db, item)


@router.get("/additional-cash-requests", response_model=Paginated[AdditionalCashRequestResponse])
def cfo_additional_cash_requests(offset: int = Query(0, ge=0), limit: int = Query(50, ge=1, le=200),
                                 db: Session = Depends(get_db), _cfo: User = Depends(require_cfo)):
    query = db.query(AdditionalCashRequest).order_by(AdditionalCashRequest.id.desc())
    return _request_page(db, query, offset, limit)


@router.post("/additional-cash-requests/{request_id}/approve", response_model=AdditionalCashRequestResponse)
def approve_cash_request(request_id: int, payload: AdditionalCashRequestApprove,
                         db: Session = Depends(get_db), user: User = Depends(require_cfo)):
    item = _run(cash.decide_additional_cash_request, db, request_id=request_id, actor_id=user.id,
                status="APPROVED", approved_amount=payload.approved_amount,
                reason=payload.decision_reason)
    return _request_response(db, item)


@router.post("/additional-cash-requests/{request_id}/reject", response_model=AdditionalCashRequestResponse)
def reject_cash_request(request_id: int, payload: AdditionalCashRequestReject,
                        db: Session = Depends(get_db), user: User = Depends(require_cfo)):
    item = _run(cash.decide_additional_cash_request, db, request_id=request_id, actor_id=user.id,
                status="REJECTED", reason=payload.reason)
    return _request_response(db, item)


@router.post("/additional-cash-requests/{request_id}/disburse", response_model=AdditionalCashRequestResponse)
def disburse_cash_request(request_id: int, payload: AdditionalCashRequestDisburse,
                          db: Session = Depends(get_db), user: User = Depends(require_cfo)):
    if not payload.handover_confirmed:
        raise HTTPException(status_code=409, detail="Confirm that the physical cash was handed over before posting")
    item = db.query(AdditionalCashRequest).filter(AdditionalCashRequest.id == request_id).first()
    if item is None:
        raise HTTPException(status_code=404, detail="Additional cash request not found")
    actual = payload.actual_amount.quantize(Decimal("0.01"))
    if item.status == "DISBURSED":
        if item.actual_disbursed_amount == actual:
            return _request_response(db, item)
        raise HTTPException(status_code=409, detail="This request already has a different posted disbursement")
    if item.status != "APPROVED":
        raise HTTPException(status_code=409, detail="Only approved cash requests can be disbursed")
    if item.employee_id == user.id:
        raise HTTPException(status_code=403, detail="You cannot disburse your own cash request")
    if item.approved_amount is None or actual <= 0 or actual > item.approved_amount:
        raise HTTPException(status_code=409, detail="Actual cash must be positive and no more than the approved amount")

    company = db.query(CashAccount).filter(CashAccount.account_type == "COMPANY").one()
    destination = _employee_account(db, item.employee_id)
    if destination is None:
        employee = db.get(User, item.employee_id)
        destination = CashAccount(account_name=f"Employee Cash - {employee.username}",
                                  account_type="EMPLOYEE", owner_user_id=item.employee_id,
                                  currency=company.currency)
        db.add(destination)
        db.flush()
        db.add(CashLedgerAccount(account_name=destination.account_name, account_kind="CASH",
                                 cash_account=destination))
        db.commit()
        db.refresh(destination)

    stable_reference = f"ALLOC-REQ-{item.id:08d}"
    stable_post_key = f"ADDITIONAL-CASH-REQUEST-{item.id}"
    allocation = _run(cash.create_allocation, db,
                      allocation_reference=stable_reference,
                      employee_id=item.employee_id, source_account_id=company.id,
                      destination_account_id=destination.id, amount=actual,
                      allocation_type="ADDITIONAL", allocation_date=date.today(),
                      created_by=user.id,
                      description=f"Additional cash request {item.request_reference}; actual cash handed over")
    if allocation.status == "INITIATED":
        allocation = _run(cash.acknowledge_allocation, db, allocation_id=allocation.id, actor_id=user.id)
    if allocation.status != "POSTED":
        allocation = _run(cash.post_allocation, db, allocation_id=allocation.id,
                          idempotency_key=stable_post_key)
    item = db.query(AdditionalCashRequest).filter(AdditionalCashRequest.id == request_id).one()
    if item.status == "DISBURSED":
        if item.actual_disbursed_amount != actual:
            raise HTTPException(status_code=409, detail="A different disbursement was already recorded")
        return _request_response(db, item)
    item.status = "DISBURSED"
    item.allocation_id = allocation.id
    item.actual_disbursed_amount = actual
    item.disbursed_at = datetime.utcnow()
    db.add(AuditLog(user_id=user.id, action="DISBURSE", entity_type="AdditionalCashRequest",
                    entity_id=str(item.id), old_values={"status": "APPROVED"},
                    new_values={"status": "DISBURSED", "amount": str(actual),
                                "allocation_id": allocation.id}))
    db.commit()
    db.refresh(item)
    return _request_response(db, item)


@router.get("/additional-cash-requests/{request_id}/attachments",
            response_model=list[AdditionalCashRequestAttachmentResponse])
def list_cash_request_attachments(request_id: int, db: Session = Depends(get_db),
                                  user: User = Depends(require_cash_user)):
    item = db.get(AdditionalCashRequest, request_id)
    if item is None or (not any(role.name == "CFO" for role in user.roles) and item.employee_id != user.id):
        raise HTTPException(status_code=404, detail="Cash request not found")
    return db.query(AdditionalCashRequestAttachment).filter(
        AdditionalCashRequestAttachment.request_id == request_id
    ).order_by(AdditionalCashRequestAttachment.id).all()


@router.post("/additional-cash-requests/{request_id}/attachments",
             response_model=AdditionalCashRequestAttachmentResponse, status_code=201)
async def upload_cash_request_attachment(request_id: int, request: Request,
                                         file_name: str = Header(..., alias="X-File-Name"),
                                         db: Session = Depends(get_db), user: User = Depends(require_employee)):
    item = db.get(AdditionalCashRequest, request_id)
    if item is None or item.employee_id != user.id:
        raise HTTPException(status_code=404, detail="Cash request not found")
    if item.status != "PENDING":
        raise HTTPException(status_code=409, detail="Attachments can only be added to pending requests")
    stored = None
    try:
        stored = await file_storage.store_invoice(request.stream(), filename=file_name,
                                                  content_type=request.headers.get("content-type", ""))
        duplicate = db.query(AdditionalCashRequestAttachment).filter(
            AdditionalCashRequestAttachment.request_id == request_id,
            AdditionalCashRequestAttachment.file_hash == stored.sha256,
        ).first()
        if duplicate:
            raise HTTPException(status_code=409, detail="This file is already attached to the request")
        attachment = AdditionalCashRequestAttachment(
            request_id=request_id, file_name=stored.original_name, file_path=stored.storage_key,
            file_type=stored.content_type, file_size=stored.size, file_hash=stored.sha256,
            uploaded_by=user.id,
        )
        db.add(attachment)
        db.add(AuditLog(user_id=user.id, action="UPLOAD", entity_type="AdditionalCashRequestAttachment",
                        entity_id=str(request_id), new_values={"file_hash": stored.sha256,
                                                              "file_size": stored.size}))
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
            raise HTTPException(status_code=409, detail="This file is already attached to the request") from exc
        raise


@router.get("/additional-cash-request-attachments/{attachment_id}/download")
def download_cash_request_attachment(attachment_id: int, db: Session = Depends(get_db),
                                     user: User = Depends(require_cash_user)):
    attachment = db.get(AdditionalCashRequestAttachment, attachment_id)
    if attachment is None:
        raise HTTPException(status_code=404, detail="Attachment not found")
    item = db.get(AdditionalCashRequest, attachment.request_id)
    if not any(role.name == "CFO" for role in user.roles) and item.employee_id != user.id:
        raise HTTPException(status_code=404, detail="Attachment not found")
    try:
        path = file_storage.resolve_invoice_path(attachment.file_path)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Attachment not found") from exc
    return FileResponse(path, media_type=attachment.file_type or "application/octet-stream",
                        filename=attachment.file_name, content_disposition_type="attachment")

