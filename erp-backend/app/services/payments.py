"""Validated payment workflows and balanced local general-ledger posting."""
from contextlib import contextmanager
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import func, text
from sqlalchemy.orm import Session

from app.models.payments import (FinanceAccount, FinanceCompany, FinanceCompanyAccess, FinanceInvoice, FinanceParty,
    GeneralLedgerEntry, PaymentAllocation, PaymentAuditEvent, PaymentDocument, PaymentOrderLine)
from app.models.security import User


class PaymentsError(Exception):
    pass


@contextmanager
def _write(db: Session):
    if db.in_transaction():
        if db.new or db.dirty or db.deleted:
            raise PaymentsError("Pending changes must be saved before a payment operation")
        db.rollback()
    try:
        if db.get_bind().dialect.name == "sqlite":
            db.execute(text("BEGIN IMMEDIATE"))
        else:
            db.begin()
        yield
        db.commit()
    except Exception:
        db.rollback()
        raise


def _money(value) -> Decimal:
    result = Decimal(str(value)).quantize(Decimal("0.01"))
    if not result.is_finite():
        raise PaymentsError("Amount must be a finite number")
    return result


def _next(db: Session, doc_type: str) -> str:
    prefix = {"PAYMENT_REQUEST": "PREQ", "PAYMENT_ENTRY": "PE", "PAYMENT_ORDER": "PO", "RECONCILIATION": "PREC"}[doc_type]
    value = (db.query(func.max(PaymentDocument.id)).scalar() or 0) + 1 + sum(1 for row in db.new if isinstance(row, PaymentDocument))
    return f"{prefix}-{value:06d}"


def _company(db, company_id):
    row = db.get(FinanceCompany, company_id)
    if not row or not row.is_active:
        raise PaymentsError("Active company not found")
    return row


def _account(db, account_id, company_id, expected=None):
    row = db.get(FinanceAccount, account_id)
    if not row or row.company_id != company_id or not row.is_active or row.is_group:
        raise PaymentsError("Active posting account for this company was not found")
    if expected and row.account_type not in expected:
        raise PaymentsError("Account type is not valid for this operation")
    return row


def _party(db, party_id, company_id, expected=None):
    row = db.get(FinanceParty, party_id)
    if not row or row.company_id != company_id or not row.is_active:
        raise PaymentsError("Active customer or supplier for this company was not found")
    if expected and row.party_type != expected:
        raise PaymentsError("Party type does not match the payment direction")
    return row


def _account_balance(db, account_id):
    debit, credit = db.query(func.coalesce(func.sum(GeneralLedgerEntry.debit), 0), func.coalesce(func.sum(GeneralLedgerEntry.credit), 0)).filter(GeneralLedgerEntry.account_id == account_id).one()
    return _money(Decimal(str(debit)) - Decimal(str(credit)))


def _entry(db, *, company_id, account_id, party_id=None, invoice_id=None, voucher_type, voucher_id, posting_date, currency, debit=0, credit=0, actor_id, reversal_of_id=None):
    debit, credit = _money(debit), _money(credit)
    if debit < 0 or credit < 0 or ((debit > 0) == (credit > 0)):
        raise PaymentsError("A ledger row must contain exactly one positive debit or credit")
    db.add(GeneralLedgerEntry(company_id=company_id, account_id=account_id, party_id=party_id, invoice_id=invoice_id,
        voucher_type=voucher_type, voucher_id=voucher_id, posting_date=posting_date, currency=currency,
        debit=debit, credit=credit, created_by=actor_id, reversal_of_id=reversal_of_id))


def _event(db, doc_id, user_id, action, details=None):
    db.add(PaymentAuditEvent(document_id=doc_id, user_id=user_id, action=action, details=details))


def _doc(row):
    return {"id": row.id, "number": row.number, "document_type": row.document_type, "status": row.status,
        "company_id": row.company_id, "payment_type": row.payment_type, "party_type": row.party_type,
        "party_id": row.party_id, "party_name": None, "invoice_id": row.invoice_id, "source_account_id": row.source_account_id,
        "target_account_id": row.target_account_id, "amount": str(row.amount), "allocated_amount": str(row.allocated_amount),
        "unallocated_amount": str(_money(row.amount - row.allocated_amount)), "currency": row.currency,
        "posting_date": row.posting_date.isoformat(), "reference_number": row.reference_number,
        "reference_date": row.reference_date.isoformat() if row.reference_date else None,
        "mode_of_payment": row.mode_of_payment, "remarks": row.remarks, "payment_request_id": row.payment_request_id,
        "linked_payment_id": row.linked_payment_id, "created_by": row.created_by,
        "submitted_by": row.submitted_by, "created_at": row.created_at.isoformat(),
        "submitted_at": row.submitted_at.isoformat() if row.submitted_at else None,
        "cancelled_at": row.cancelled_at.isoformat() if row.cancelled_at else None}


def _detail(db, row):
    result = _doc(row)
    party = db.get(FinanceParty, row.party_id) if row.party_id else None
    result["party_name"] = party.name if party else None
    result["allocations"] = [{"invoice_id": a.invoice_id, "invoice_number": db.get(FinanceInvoice, a.invoice_id).number,
        "amount": str(a.amount)} for a in db.query(PaymentAllocation).filter_by(payment_id=row.id).all()]
    result["order_lines"] = [{"invoice_id": x.invoice_id, "invoice_number": db.get(FinanceInvoice, x.invoice_id).number,
        "amount": str(x.amount)} for x in db.query(PaymentOrderLine).filter_by(order_id=row.id).all()]
    return result


def companies(db, user_id=None, global_access=False):
    q = db.query(FinanceCompany).filter_by(is_active=True)
    if not global_access and user_id is not None:
        q = q.join(FinanceCompanyAccess).filter(FinanceCompanyAccess.user_id == user_id)
    return [{"id": c.id, "name": c.name, "base_currency": c.base_currency,
        "receivable_account_id": c.receivable_account_id, "payable_account_id": c.payable_account_id}
        for c in q.order_by(FinanceCompany.name).all()]


def create_company(db, actor_id, data):
    with _write(db):
        if db.query(FinanceCompany).filter_by(name=data.name.strip()).first(): raise PaymentsError("Company name already exists")
        row = FinanceCompany(name=data.name.strip(), base_currency=data.base_currency,
            receivable_account_id=data.receivable_account_id, payable_account_id=data.payable_account_id)
        db.add(row); db.flush()
        db.add(FinanceCompanyAccess(company_id=row.id, user_id=actor_id))
        for aid, kind in ((row.receivable_account_id, "ASSET"), (row.payable_account_id, "LIABILITY")):
            if aid:
                account = _account(db, aid, row.id, {kind})
                if not account.is_reconciliation_account: raise PaymentsError("Configured party control accounts must allow reconciliation")
        return {"id": row.id, "name": row.name, "base_currency": row.base_currency,
            "receivable_account_id": row.receivable_account_id, "payable_account_id": row.payable_account_id}


def configure_company(db, actor_id, company_id, receivable_id, payable_id):
    with _write(db):
        c = _company(db, company_id)
        ar = _account(db, receivable_id, company_id, {"ASSET"}) if receivable_id else None
        ap = _account(db, payable_id, company_id, {"LIABILITY"}) if payable_id else None
        if ar and not ar.is_reconciliation_account: raise PaymentsError("Receivable account must be marked as a party reconciliation account")
        if ap and not ap.is_reconciliation_account: raise PaymentsError("Payable account must be marked as a party reconciliation account")
        c.receivable_account_id, c.payable_account_id = receivable_id, payable_id
        return {"id": c.id, "name": c.name, "base_currency": c.base_currency,
            "receivable_account_id": c.receivable_account_id, "payable_account_id": c.payable_account_id}


def grant_company_access(db, actor_id, company_id, user_id):
    with _write(db):
        _company(db, company_id)
        user = db.get(User, user_id)
        if not user or not user.is_active: raise PaymentsError("Active user not found")
        row = db.query(FinanceCompanyAccess).filter_by(company_id=company_id, user_id=user_id).first()
        if not row: db.add(FinanceCompanyAccess(company_id=company_id, user_id=user_id))
        return {"company_id": company_id, "user_id": user_id, "granted": True}


def revoke_company_access(db, actor_id, company_id, user_id):
    with _write(db):
        row = db.query(FinanceCompanyAccess).filter_by(company_id=company_id, user_id=user_id).one_or_none()
        if not row: raise PaymentsError("Company user access was not found")
        db.delete(row)
        return {"company_id": company_id, "user_id": user_id, "granted": False}


def has_company_access(db, user_id, company_id):
    return db.query(FinanceCompanyAccess.id).filter_by(user_id=user_id, company_id=company_id).first() is not None


def company_users(db, company_id):
    return [{"id": user.id, "username": user.username, "email": user.email}
        for user in db.query(User).join(FinanceCompanyAccess, FinanceCompanyAccess.user_id == User.id)
        .filter(FinanceCompanyAccess.company_id == company_id, User.is_active.is_(True)).order_by(User.username).all()]


def accounts(db, company_id):
    q = db.query(FinanceAccount).filter_by(is_active=True)
    if company_id: q = q.filter_by(company_id=company_id)
    return [{"id": a.id, "company_id": a.company_id, "code": a.code, "name": a.name, "account_type": a.account_type,
        "currency": a.currency, "is_group": a.is_group, "is_reconciliation_account": a.is_reconciliation_account,
        "balance": str(_account_balance(db, a.id)) if not a.is_group else "0.00"}
        for a in q.order_by(FinanceAccount.company_id, FinanceAccount.code).all()]


def create_account(db, actor_id, company_id, data):
    with _write(db):
        c = _company(db, company_id)
        if db.query(FinanceAccount).filter_by(company_id=company_id, code=data.code.strip()).first(): raise PaymentsError("Account code already exists in this company")
        if data.is_reconciliation_account and data.account_type not in {"ASSET", "LIABILITY"}: raise PaymentsError("Only asset or liability accounts can be party control accounts")
        a = FinanceAccount(company_id=company_id, code=data.code.strip(), name=data.name.strip(), account_type=data.account_type,
            currency=data.currency or c.base_currency, is_group=data.is_group, is_reconciliation_account=data.is_reconciliation_account)
        db.add(a); db.flush()
        return {"id": a.id, "company_id": a.company_id, "code": a.code, "name": a.name, "account_type": a.account_type,
            "currency": a.currency, "is_group": a.is_group, "is_reconciliation_account": a.is_reconciliation_account, "balance": "0.00"}


def parties(db, company_id=None, party_type=None):
    q = db.query(FinanceParty).filter_by(is_active=True)
    if company_id: q = q.filter_by(company_id=company_id)
    if party_type: q = q.filter_by(party_type=party_type)
    return [{"id": p.id, "company_id": p.company_id, "party_type": p.party_type, "name": p.name, "currency": p.currency}
        for p in q.order_by(FinanceParty.name).all()]


def create_party(db, actor_id, company_id, data):
    with _write(db):
        c = _company(db, company_id)
        if db.query(FinanceParty).filter_by(company_id=company_id, party_type=data.party_type, name=data.name.strip()).first(): raise PaymentsError("This party already exists for the company")
        p = FinanceParty(company_id=company_id, party_type=data.party_type, name=data.name.strip(), currency=data.currency or c.base_currency)
        db.add(p); db.flush()
        return {"id": p.id, "company_id": p.company_id, "party_type": p.party_type, "name": p.name, "currency": p.currency}


def create_opening_balance(db, actor_id, company_id, account_id, equity_account_id, amount, posting_date, remarks=None):
    amount = _money(amount)
    if amount <= 0: raise PaymentsError("Opening balance must be greater than zero")
    with _write(db):
        c = _company(db, company_id)
        account = _account(db, account_id, company_id, {"ASSET"})
        equity = _account(db, equity_account_id, company_id, {"EQUITY"})
        if account.currency != c.base_currency or equity.currency != c.base_currency: raise PaymentsError("Opening entries must use the company base currency")
        if db.query(GeneralLedgerEntry).filter_by(voucher_type="OPENING", voucher_id=account_id, company_id=company_id).first(): raise PaymentsError("An opening balance already exists for this account")
        voucher = (db.query(func.max(GeneralLedgerEntry.voucher_id)).filter_by(voucher_type="OPENING", company_id=company_id).scalar() or 0) + 1
        _entry(db, company_id=company_id, account_id=account.id, voucher_type="OPENING", voucher_id=voucher, posting_date=posting_date, currency=c.base_currency, debit=amount, actor_id=actor_id)
        _entry(db, company_id=company_id, account_id=equity.id, voucher_type="OPENING", voucher_id=voucher, posting_date=posting_date, currency=c.base_currency, credit=amount, actor_id=actor_id)
        _event(db, None, actor_id, "OPENING_BALANCE", remarks)
        return {"voucher_type": "OPENING", "voucher_id": voucher, "amount": str(amount)}


def invoices(db, company_id=None, invoice_type=None, party_id=None, status=None):
    q = db.query(FinanceInvoice)
    if company_id: q = q.filter_by(company_id=company_id)
    if invoice_type: q = q.filter_by(invoice_type=invoice_type)
    if party_id: q = q.filter_by(party_id=party_id)
    if status: q = q.filter_by(status=status)
    rows = q.order_by(FinanceInvoice.posting_date.desc(), FinanceInvoice.id.desc()).all()
    return [{"id": i.id, "company_id": i.company_id, "party_id": i.party_id, "party_name": db.get(FinanceParty, i.party_id).name,
        "number": i.number, "invoice_type": i.invoice_type, "posting_date": i.posting_date.isoformat(), "due_date": i.due_date.isoformat(),
        "currency": i.currency, "total_amount": str(i.total_amount), "outstanding_amount": str(i.outstanding_amount),
        "status": i.status, "description": i.description} for i in rows]


def create_invoice(db, actor_id, data):
    with _write(db):
        c = _company(db, data.company_id); p = _party(db, data.party_id, c.id, "CUSTOMER" if data.invoice_type == "SALES" else "SUPPLIER")
        currency = data.currency or p.currency
        if currency != c.base_currency or p.currency != c.base_currency: raise PaymentsError("Invoices must use the party and company base currency in this local ledger")
        if db.query(FinanceInvoice).filter_by(company_id=c.id, invoice_type=data.invoice_type, number=data.number.strip()).first(): raise PaymentsError("Invoice number already exists for this company")
        if data.invoice_type == "SALES":
            settlement = _account(db, data.settlement_account_id, c.id, {"ASSET"})
            if c.receivable_account_id != settlement.id or not settlement.is_reconciliation_account: raise PaymentsError("Sales invoices must use the configured receivable control account")
            offset = _account(db, data.offset_account_id, c.id, {"INCOME"})
        else:
            settlement = _account(db, data.settlement_account_id, c.id, {"LIABILITY"})
            if c.payable_account_id != settlement.id or not settlement.is_reconciliation_account: raise PaymentsError("Purchase invoices must use the configured payable control account")
            offset = _account(db, data.offset_account_id, c.id, {"EXPENSE", "ASSET"})
        total = _money(data.total_amount)
        row = FinanceInvoice(company_id=c.id, party_id=p.id, settlement_account_id=settlement.id, offset_account_id=offset.id,
            number=data.number.strip(), invoice_type=data.invoice_type, posting_date=data.posting_date, due_date=data.due_date,
            currency=currency, total_amount=total, outstanding_amount=total, status="SUBMITTED", description=data.description, created_by=actor_id)
        db.add(row); db.flush()
        if data.invoice_type == "SALES":
            _entry(db, company_id=c.id, account_id=settlement.id, party_id=p.id, invoice_id=row.id, voucher_type="INVOICE", voucher_id=row.id, posting_date=row.posting_date, currency=currency, debit=total, actor_id=actor_id)
            _entry(db, company_id=c.id, account_id=offset.id, voucher_type="INVOICE", voucher_id=row.id, posting_date=row.posting_date, currency=currency, credit=total, actor_id=actor_id)
        else:
            _entry(db, company_id=c.id, account_id=offset.id, voucher_type="INVOICE", voucher_id=row.id, posting_date=row.posting_date, currency=currency, debit=total, actor_id=actor_id)
            _entry(db, company_id=c.id, account_id=settlement.id, party_id=p.id, invoice_id=row.id, voucher_type="INVOICE", voucher_id=row.id, posting_date=row.posting_date, currency=currency, credit=total, actor_id=actor_id)
        return {"id": row.id, "company_id": row.company_id, "party_id": row.party_id, "party_name": p.name,
            "number": row.number, "invoice_type": row.invoice_type, "posting_date": row.posting_date.isoformat(),
            "due_date": row.due_date.isoformat(), "currency": row.currency, "total_amount": str(row.total_amount),
            "outstanding_amount": str(row.outstanding_amount), "status": row.status, "description": row.description}


def _new_doc(db, *, typ, company_id, amount, currency, posting_date, actor_id, **values):
    values.pop("status", None)
    row = PaymentDocument(document_type=typ, number=_next(db, typ), status="DRAFT", company_id=company_id,
        amount=_money(amount), allocated_amount=Decimal("0"), currency=currency, posting_date=posting_date, created_by=actor_id, **values)
    db.add(row); db.flush()
    return row


def create_payment_request(db, actor_id, data):
    with _write(db):
        c = _company(db, data.company_id); invoice = db.get(FinanceInvoice, data.invoice_id)
        if not invoice or invoice.company_id != c.id or invoice.status != "SUBMITTED" or invoice.outstanding_amount <= 0: raise PaymentsError("Payment request needs a submitted invoice with an outstanding balance")
        amount = _money(data.amount)
        pending = db.query(func.coalesce(func.sum(PaymentDocument.amount), 0)).filter(PaymentDocument.document_type == "PAYMENT_REQUEST", PaymentDocument.invoice_id == invoice.id, PaymentDocument.status.in_(["DRAFT", "SUBMITTED"])).scalar()
        if amount + Decimal(str(pending)) > invoice.outstanding_amount: raise PaymentsError("Active payment requests cannot exceed the invoice outstanding amount")
        row = _new_doc(db, typ="PAYMENT_REQUEST", company_id=c.id, amount=amount, currency=invoice.currency, posting_date=data.posting_date,
            actor_id=actor_id, payment_type="RECEIVE" if invoice.invoice_type == "SALES" else "PAY", party_type=db.get(FinanceParty, invoice.party_id).party_type,
            party_id=invoice.party_id, invoice_id=invoice.id, remarks=data.remarks)
        _event(db, row.id, actor_id, "CREATED")
        return _detail(db, row)


def update_payment_request(db, actor_id, request_id, data):
    with _write(db):
        row = db.get(PaymentDocument, request_id)
        if not row or row.document_type != "PAYMENT_REQUEST" or row.status != "DRAFT": raise PaymentsError("Only a draft Payment Request can be edited")
        company = _company(db, data.company_id); invoice = db.get(FinanceInvoice, data.invoice_id)
        if not invoice or invoice.company_id != company.id or invoice.status != "SUBMITTED" or invoice.outstanding_amount <= 0: raise PaymentsError("Payment request needs a submitted invoice with an outstanding balance")
        existing = db.query(func.coalesce(func.sum(PaymentDocument.amount), 0)).filter(
            PaymentDocument.document_type == "PAYMENT_REQUEST", PaymentDocument.invoice_id == invoice.id,
            PaymentDocument.status.in_(["DRAFT", "SUBMITTED"]), PaymentDocument.id != row.id).scalar()
        amount = _money(data.amount)
        if amount + Decimal(str(existing)) > invoice.outstanding_amount: raise PaymentsError("Active payment requests cannot exceed the invoice outstanding amount")
        party = _party(db, invoice.party_id, company.id)
        row.company_id = company.id; row.invoice_id = invoice.id; row.party_id = party.id; row.party_type = party.party_type
        row.payment_type = "RECEIVE" if invoice.invoice_type == "SALES" else "PAY"
        row.amount = amount; row.currency = invoice.currency; row.posting_date = data.posting_date; row.remarks = data.remarks
        _event(db, row.id, actor_id, "UPDATED")
        return _detail(db, row)


def create_payment_entry(db, actor_id, data):
    with _write(db):
        c = _company(db, data.company_id)
        account = _account(db, data.account_id, c.id, {"ASSET"})
        currency = data.currency or c.base_currency
        if currency != c.base_currency or account.currency != currency: raise PaymentsError("Payment and bank account must use the company base currency")
        party = None; ptype = None
        if data.payment_type == "RECEIVE": party = _party(db, data.party_id, c.id, "CUSTOMER"); ptype = party.party_type
        elif data.payment_type == "PAY": party = _party(db, data.party_id, c.id, "SUPPLIER"); ptype = party.party_type
        if data.payment_type == "INTERNAL_TRANSFER":
            target = _account(db, data.transfer_target_account_id, c.id, {"ASSET"})
            if target.currency != currency: raise PaymentsError("Both transfer accounts must use the same currency")
        else: target = None
        if data.payment_request_id:
            request = db.get(PaymentDocument, data.payment_request_id)
            if not request or request.document_type != "PAYMENT_REQUEST" or request.status != "SUBMITTED" or request.company_id != c.id or request.party_id != party.id:
                raise PaymentsError("Payment request must be submitted and match the selected company and party")
            active_linked = db.query(func.coalesce(func.sum(PaymentDocument.amount), 0)).filter(
                PaymentDocument.document_type == "PAYMENT_ENTRY", PaymentDocument.payment_request_id == request.id,
                PaymentDocument.status.in_(["DRAFT", "SUBMITTED"])).scalar()
            if _money(data.amount) + Decimal(str(active_linked)) > request.amount:
                raise PaymentsError("Payment entries against this request would exceed its requested amount")
        total = _money(data.amount); allocation_total = Decimal("0"); validated = []
        if data.payment_type != "INTERNAL_TRANSFER":
            company_control = c.receivable_account_id if data.payment_type == "RECEIVE" else c.payable_account_id
            if not company_control: raise PaymentsError("Configure the company receivable/payable control account first")
            for item in data.allocations:
                invoice = db.get(FinanceInvoice, item.invoice_id)
                expected_type = "SALES" if data.payment_type == "RECEIVE" else "PURCHASE"
                if not invoice or invoice.company_id != c.id or invoice.party_id != party.id or invoice.invoice_type != expected_type or invoice.status != "SUBMITTED":
                    raise PaymentsError("Every allocation must reference a submitted invoice for the same party, company, and direction")
                value = _money(item.amount)
                if value > invoice.outstanding_amount: raise PaymentsError(f"Allocation exceeds outstanding balance on {invoice.number}")
                allocation_total += value; validated.append((invoice, value))
        row = _new_doc(db, typ="PAYMENT_ENTRY", company_id=c.id, amount=total, currency=currency, posting_date=data.posting_date,
            actor_id=actor_id, payment_type=data.payment_type, party_type=ptype, party_id=party.id if party else None,
            source_account_id=account.id, target_account_id=target.id if target else None, reference_number=data.reference_number,
            reference_date=data.reference_date, mode_of_payment=data.mode_of_payment, remarks=data.remarks,
            payment_request_id=data.payment_request_id)
        for invoice, value in validated:
            db.add(PaymentAllocation(payment_id=row.id, invoice_id=invoice.id, amount=value))
        row.allocated_amount = allocation_total
        _event(db, row.id, actor_id, "CREATED")
        return _detail(db, row)


def update_payment_entry(db, actor_id, payment_id, data):
    with _write(db):
        row = db.get(PaymentDocument, payment_id)
        if not row or row.document_type != "PAYMENT_ENTRY" or row.status != "DRAFT": raise PaymentsError("Only a draft Payment Entry can be edited")
        company = _company(db, data.company_id); source = _account(db, data.account_id, company.id, {"ASSET"})
        currency = data.currency or company.base_currency
        if currency != company.base_currency or source.currency != currency: raise PaymentsError("Payment and bank account must use the company base currency")
        party = None; target = None
        if data.payment_type == "RECEIVE": party = _party(db, data.party_id, company.id, "CUSTOMER")
        elif data.payment_type == "PAY": party = _party(db, data.party_id, company.id, "SUPPLIER")
        else:
            target = _account(db, data.transfer_target_account_id, company.id, {"ASSET"})
            if target.id == source.id or target.currency != currency: raise PaymentsError("Transfer accounts must differ and use the same currency")
        amount = _money(data.amount); allocation_total = Decimal("0"); checked = []
        if data.payment_type != "INTERNAL_TRANSFER":
            control_id = company.receivable_account_id if data.payment_type == "RECEIVE" else company.payable_account_id
            control_type = "ASSET" if data.payment_type == "RECEIVE" else "LIABILITY"
            control = _account(db, control_id, company.id, {control_type}) if control_id else None
            if not control or not control.is_reconciliation_account: raise PaymentsError("Configure the party control account before creating payments")
            for item in data.allocations:
                invoice = db.get(FinanceInvoice, item.invoice_id)
                required_invoice_type = "SALES" if data.payment_type == "RECEIVE" else "PURCHASE"
                if not invoice or invoice.company_id != company.id or invoice.party_id != party.id or invoice.invoice_type != required_invoice_type or invoice.status != "SUBMITTED":
                    raise PaymentsError("Allocations must match the payment party, company, direction, and invoice status")
                value = _money(item.amount)
                if value > invoice.outstanding_amount: raise PaymentsError(f"Allocation exceeds outstanding balance on {invoice.number}")
                checked.append((invoice, value)); allocation_total += value
            if allocation_total > amount: raise PaymentsError("Allocated amount cannot exceed the payment amount")
            if data.payment_request_id:
                request = db.get(PaymentDocument, data.payment_request_id)
                if not request or request.document_type != "PAYMENT_REQUEST" or request.status != "SUBMITTED" or request.company_id != company.id or request.party_id != party.id or request.payment_type != data.payment_type:
                    raise PaymentsError("Payment Request must be submitted and match the payment direction, party, and company")
                linked = db.query(func.coalesce(func.sum(PaymentDocument.amount), 0)).filter(
                    PaymentDocument.document_type == "PAYMENT_ENTRY", PaymentDocument.payment_request_id == request.id,
                    PaymentDocument.status.in_(["DRAFT", "SUBMITTED"]), PaymentDocument.id != row.id).scalar()
                if amount + Decimal(str(linked)) > request.amount: raise PaymentsError("Payment exceeds the remaining requested amount")
        elif data.payment_request_id:
            raise PaymentsError("Internal transfers cannot be linked to a Payment Request")
        db.query(PaymentAllocation).filter_by(payment_id=row.id).delete(synchronize_session=False)
        for invoice, value in checked: db.add(PaymentAllocation(payment_id=row.id, invoice_id=invoice.id, amount=value))
        row.company_id=company.id; row.payment_type=data.payment_type; row.party_type=party.party_type if party else None
        row.party_id=party.id if party else None; row.source_account_id=source.id; row.target_account_id=target.id if target else None
        row.amount=amount; row.allocated_amount=allocation_total; row.currency=currency; row.posting_date=data.posting_date
        row.payment_request_id=data.payment_request_id; row.reference_number=data.reference_number; row.reference_date=data.reference_date
        row.mode_of_payment=data.mode_of_payment; row.remarks=data.remarks
        _event(db, row.id, actor_id, "UPDATED")
        return _detail(db, row)


def submit_payment_entry(db, actor_id, payment_id):
    with _write(db):
        row = db.get(PaymentDocument, payment_id)
        if not row or row.document_type != "PAYMENT_ENTRY": raise PaymentsError("Payment Entry not found")
        if row.status != "DRAFT": raise PaymentsError("Only a draft Payment Entry can be submitted")
        company = _company(db, row.company_id); source = _account(db, row.source_account_id, company.id, {"ASSET"})
        amount = _money(row.amount)
        balance = _account_balance(db, source.id)
        if row.payment_type in {"PAY", "INTERNAL_TRANSFER"} and balance < amount:
            raise PaymentsError(f"Insufficient available balance in {source.name}; available {balance} {source.currency}")
        if row.payment_type == "INTERNAL_TRANSFER":
            target = _account(db, row.target_account_id, company.id, {"ASSET"})
            if source.currency != target.currency or source.currency != row.currency: raise PaymentsError("Transfer account currencies do not match")
            _entry(db, company_id=company.id, account_id=target.id, voucher_type="PAYMENT_ENTRY", voucher_id=row.id, posting_date=row.posting_date, currency=row.currency, debit=amount, actor_id=actor_id)
            _entry(db, company_id=company.id, account_id=source.id, voucher_type="PAYMENT_ENTRY", voucher_id=row.id, posting_date=row.posting_date, currency=row.currency, credit=amount, actor_id=actor_id)
            row.allocated_amount = amount
        else:
            party = _party(db, row.party_id, company.id, "CUSTOMER" if row.payment_type == "RECEIVE" else "SUPPLIER")
            control_id = company.receivable_account_id if row.payment_type == "RECEIVE" else company.payable_account_id
            control_type = "ASSET" if row.payment_type == "RECEIVE" else "LIABILITY"
            control = _account(db, control_id, company.id, {control_type}) if control_id else None
            if not control or not control.is_reconciliation_account: raise PaymentsError("Configure a party reconciliation account before submitting payments")
            allocations = db.query(PaymentAllocation).filter_by(payment_id=row.id).all()
            allocated = Decimal("0")
            for allocation in allocations:
                invoice = db.get(FinanceInvoice, allocation.invoice_id)
                if not invoice or invoice.company_id != company.id or invoice.party_id != party.id or invoice.status != "SUBMITTED": raise PaymentsError("An allocated invoice is no longer eligible")
                if allocation.amount > invoice.outstanding_amount: raise PaymentsError("Invoice balance changed; refresh the draft before submitting")
                allocated += _money(allocation.amount)
            if allocated > amount: raise PaymentsError("Invoice allocations exceed the payment")
            row.allocated_amount = allocated
            if row.payment_type == "RECEIVE":
                _entry(db, company_id=company.id, account_id=source.id, voucher_type="PAYMENT_ENTRY", voucher_id=row.id, posting_date=row.posting_date, currency=row.currency, debit=amount, actor_id=actor_id)
                _entry(db, company_id=company.id, account_id=control.id, party_id=party.id, voucher_type="PAYMENT_ENTRY", voucher_id=row.id, posting_date=row.posting_date, currency=row.currency, credit=amount, actor_id=actor_id)
            else:
                _entry(db, company_id=company.id, account_id=control.id, party_id=party.id, voucher_type="PAYMENT_ENTRY", voucher_id=row.id, posting_date=row.posting_date, currency=row.currency, debit=amount, actor_id=actor_id)
                _entry(db, company_id=company.id, account_id=source.id, voucher_type="PAYMENT_ENTRY", voucher_id=row.id, posting_date=row.posting_date, currency=row.currency, credit=amount, actor_id=actor_id)
            for allocation in allocations:
                invoice = db.get(FinanceInvoice, allocation.invoice_id)
                invoice.outstanding_amount = _money(invoice.outstanding_amount - allocation.amount)
                if invoice.outstanding_amount == 0: invoice.status = "PAID"
            if row.payment_request_id:
                request = db.get(PaymentDocument, row.payment_request_id)
                if request:
                    request.allocated_amount = _money(request.allocated_amount + amount)
                    if request.allocated_amount >= request.amount: request.status = "PAID"
        row.status = "SUBMITTED"; row.submitted_by = actor_id; row.submitted_at = datetime.utcnow()
        _event(db, row.id, actor_id, "SUBMITTED")
        return _detail(db, row)


def create_payment_order(db, actor_id, data):
    with _write(db):
        c = _company(db, data.company_id); supplier = _party(db, data.supplier_id, c.id, "SUPPLIER"); account = _account(db, data.account_id, c.id, {"ASSET"})
        if account.currency != c.base_currency or supplier.currency != c.base_currency: raise PaymentsError("Supplier and payment account must use company base currency")
        total = Decimal("0"); lines = []
        for item in data.invoices:
            invoice = db.get(FinanceInvoice, item.invoice_id)
            if not invoice or invoice.company_id != c.id or invoice.party_id != supplier.id or invoice.invoice_type != "PURCHASE" or invoice.status != "SUBMITTED": raise PaymentsError("Order contains an ineligible supplier invoice")
            amount = _money(item.amount)
            if amount > invoice.outstanding_amount: raise PaymentsError(f"Order amount exceeds outstanding balance on {invoice.number}")
            total += amount; lines.append((invoice, amount))
        row = _new_doc(db, typ="PAYMENT_ORDER", company_id=c.id, amount=total, currency=c.base_currency, posting_date=data.posting_date,
            actor_id=actor_id, payment_type="PAY", party_type="SUPPLIER", party_id=supplier.id, source_account_id=account.id,
            mode_of_payment=data.mode_of_payment, remarks=data.remarks)
        for invoice, amount in lines: db.add(PaymentOrderLine(order_id=row.id, invoice_id=invoice.id, amount=amount))
        _event(db, row.id, actor_id, "CREATED")
        return _detail(db, row)


def update_payment_order(db, actor_id, order_id, data):
    with _write(db):
        row=db.get(PaymentDocument,order_id)
        if not row or row.document_type!="PAYMENT_ORDER" or row.status!="DRAFT": raise PaymentsError("Only a draft Payment Order can be edited")
        company=_company(db,data.company_id); supplier=_party(db,data.supplier_id,company.id,"SUPPLIER"); account=_account(db,data.account_id,company.id,{"ASSET"})
        if account.currency!=company.base_currency or supplier.currency!=company.base_currency: raise PaymentsError("Supplier and payment account must use company base currency")
        total=Decimal("0"); lines=[]
        for item in data.invoices:
            invoice=db.get(FinanceInvoice,item.invoice_id)
            if not invoice or invoice.company_id!=company.id or invoice.party_id!=supplier.id or invoice.invoice_type!="PURCHASE" or invoice.status!="SUBMITTED": raise PaymentsError("Order contains an ineligible supplier invoice")
            value=_money(item.amount)
            if value>invoice.outstanding_amount: raise PaymentsError(f"Order amount exceeds outstanding balance on {invoice.number}")
            total+=value; lines.append((invoice,value))
        db.query(PaymentOrderLine).filter_by(order_id=row.id).delete(synchronize_session=False)
        for invoice,value in lines: db.add(PaymentOrderLine(order_id=row.id,invoice_id=invoice.id,amount=value))
        row.company_id=company.id; row.party_id=supplier.id; row.party_type=supplier.party_type; row.source_account_id=account.id
        row.amount=_money(total); row.currency=company.base_currency; row.posting_date=data.posting_date; row.mode_of_payment=data.mode_of_payment; row.remarks=data.remarks
        _event(db,row.id,actor_id,"UPDATED")
        return _detail(db,row)


def submit_payment_order(db, actor_id, order_id):
    with _write(db):
        order = db.get(PaymentDocument, order_id)
        if not order or order.document_type != "PAYMENT_ORDER" or order.status != "DRAFT": raise PaymentsError("Draft Payment Order not found")
        _company(db, order.company_id); _party(db, order.party_id, order.company_id, "SUPPLIER"); _account(db, order.source_account_id, order.company_id, {"ASSET"})
        for line in db.query(PaymentOrderLine).filter_by(order_id=order.id).all():
            invoice = db.get(FinanceInvoice, line.invoice_id)
            if not invoice or invoice.status != "SUBMITTED" or invoice.outstanding_amount < line.amount: raise PaymentsError("Supplier invoice balance changed; refresh the order")
            payment = _new_doc(db, typ="PAYMENT_ENTRY", company_id=order.company_id, amount=line.amount, currency=order.currency,
                posting_date=order.posting_date, actor_id=actor_id, payment_type="PAY", party_type="SUPPLIER", party_id=order.party_id,
                invoice_id=invoice.id, source_account_id=order.source_account_id, payment_order_id=order.id, mode_of_payment=order.mode_of_payment,
                remarks=f"Generated from {order.number}")
            db.add(PaymentAllocation(payment_id=payment.id, invoice_id=invoice.id, amount=line.amount)); payment.allocated_amount = line.amount
            _event(db, payment.id, actor_id, "CREATED_FROM_PAYMENT_ORDER", order.number)
        order.status = "SUBMITTED"; order.submitted_by = actor_id; order.submitted_at = datetime.utcnow()
        _event(db, order.id, actor_id, "SUBMITTED", "Draft payment entries created; no accounting movement posted yet")
        return _detail(db, order)


def submit_payment_request(db, actor_id, request_id):
    with _write(db):
        row = db.get(PaymentDocument, request_id)
        if not row or row.document_type != "PAYMENT_REQUEST" or row.status != "DRAFT": raise PaymentsError("Draft Payment Request not found")
        invoice = db.get(FinanceInvoice, row.invoice_id)
        if not invoice or invoice.status != "SUBMITTED" or invoice.outstanding_amount < row.amount: raise PaymentsError("Invoice balance changed; refresh the request")
        row.status = "SUBMITTED"; row.submitted_by = actor_id; row.submitted_at = datetime.utcnow(); _event(db, row.id, actor_id, "SUBMITTED")
        return _detail(db, row)


def reconcile(db, actor_id, data):
    with _write(db):
        company = _company(db, data.company_id); payment = db.get(PaymentDocument, data.payment_id)
        if not payment or payment.document_type != "PAYMENT_ENTRY" or payment.status != "SUBMITTED" or payment.company_id != company.id or payment.payment_type == "INTERNAL_TRANSFER": raise PaymentsError("Reconciliation requires a submitted party Payment Entry in this company")
        allocated_so_far = _money(payment.allocated_amount); total = Decimal("0"); party = _party(db, payment.party_id, company.id, payment.party_type)
        eligible_type = "SALES" if payment.payment_type == "RECEIVE" else "PURCHASE"
        for item in data.allocations:
            invoice = db.get(FinanceInvoice, item.invoice_id)
            if not invoice or invoice.company_id != company.id or invoice.party_id != party.id or invoice.invoice_type != eligible_type or invoice.status != "SUBMITTED": raise PaymentsError("Invoice party, company, direction, or status does not match this payment")
            amount = _money(item.amount)
            if amount > invoice.outstanding_amount: raise PaymentsError("Reconciliation exceeds invoice outstanding amount")
            total += amount
        if allocated_so_far + total > payment.amount: raise PaymentsError("Reconciliation exceeds the unallocated payment amount")
        recon = _new_doc(db, typ="RECONCILIATION", company_id=company.id, amount=total, currency=payment.currency,
            posting_date=date.today(), actor_id=actor_id, payment_type=payment.payment_type, party_type=party.party_type,
            party_id=party.id, linked_payment_id=payment.id)
        recon.status = "SUBMITTED"; recon.submitted_by = actor_id; recon.submitted_at = datetime.utcnow()
        for item in data.allocations:
            invoice = db.get(FinanceInvoice, item.invoice_id); amount = _money(item.amount)
            existing = db.query(PaymentAllocation).filter_by(payment_id=payment.id, invoice_id=invoice.id).first()
            if existing: existing.amount = _money(existing.amount + amount)
            else: db.add(PaymentAllocation(payment_id=payment.id, invoice_id=invoice.id, amount=amount))
            invoice.outstanding_amount = _money(invoice.outstanding_amount - amount)
            if invoice.outstanding_amount == 0: invoice.status = "PAID"
        payment.allocated_amount = allocated_so_far + total
        _event(db, recon.id, actor_id, "RECONCILED", f"Allocation of {total} from {payment.number}; no bank movement posted")
        return _detail(db, recon)


def cancel_document(db, actor_id, doc_id):
    with _write(db):
        row = db.get(PaymentDocument, doc_id)
        if not row or row.document_type not in {"PAYMENT_REQUEST", "PAYMENT_ENTRY", "PAYMENT_ORDER"}: raise PaymentsError("Cancellable payment document not found")
        if row.status not in {"DRAFT", "SUBMITTED"}: raise PaymentsError("Document is already cancelled")
        if row.document_type == "PAYMENT_REQUEST":
            linked = db.query(PaymentDocument).filter_by(document_type="PAYMENT_ENTRY", payment_request_id=row.id, status="SUBMITTED").first()
            if linked: raise PaymentsError("Cancel the linked submitted Payment Entry first")
        elif row.document_type == "PAYMENT_ORDER":
            children = db.query(PaymentDocument).filter_by(document_type="PAYMENT_ENTRY", payment_order_id=row.id).all()
            if any(child.status == "SUBMITTED" for child in children): raise PaymentsError("Cancel generated submitted payments before cancelling this order")
            for child in children:
                if child.status == "DRAFT": child.status = "CANCELLED"; child.cancelled_at = datetime.utcnow(); _event(db, child.id, actor_id, "CANCELLED_WITH_ORDER", row.number)
        elif row.document_type == "PAYMENT_ENTRY" and row.status == "SUBMITTED":
            entries = db.query(GeneralLedgerEntry).filter_by(voucher_type="PAYMENT_ENTRY", voucher_id=row.id).all()
            for original in entries:
                _entry(db, company_id=original.company_id, account_id=original.account_id, party_id=original.party_id,
                    invoice_id=original.invoice_id, voucher_type="PAYMENT_REVERSAL", voucher_id=row.id, posting_date=date.today(),
                    currency=original.currency, debit=original.credit, credit=original.debit, actor_id=actor_id, reversal_of_id=original.id)
            for allocation in db.query(PaymentAllocation).filter_by(payment_id=row.id).all():
                invoice = db.get(FinanceInvoice, allocation.invoice_id)
                invoice.outstanding_amount = _money(invoice.outstanding_amount + allocation.amount)
                if invoice.status == "PAID": invoice.status = "SUBMITTED"
            for reconciliation in db.query(PaymentDocument).filter_by(document_type="RECONCILIATION", linked_payment_id=row.id, status="SUBMITTED").all():
                reconciliation.status = "CANCELLED"; reconciliation.cancelled_at = datetime.utcnow()
                _event(db, reconciliation.id, actor_id, "REVERSED_WITH_PAYMENT_CANCELLATION", row.number)
            if row.payment_request_id:
                request = db.get(PaymentDocument, row.payment_request_id)
                if request:
                    request.allocated_amount = _money(max(Decimal("0"), request.allocated_amount - row.amount))
                    if request.status == "PAID": request.status = "SUBMITTED"
        row.status = "CANCELLED"; row.cancelled_at = datetime.utcnow(); _event(db, row.id, actor_id, "CANCELLED")
        return _detail(db, row)


def list_documents(db, document_type=None, company_id=None, status=None, party_id=None, q=None, allowed_company_ids=None):
    query = db.query(PaymentDocument)
    if document_type: query = query.filter_by(document_type=document_type)
    if company_id: query = query.filter_by(company_id=company_id)
    elif allowed_company_ids is not None: query = query.filter(PaymentDocument.company_id.in_(allowed_company_ids))
    if status: query = query.filter_by(status=status)
    if party_id: query = query.filter_by(party_id=party_id)
    if q: query = query.filter(PaymentDocument.number.ilike(f"%{q.strip()}%"))
    return [_detail(db, row) for row in query.order_by(PaymentDocument.created_at.desc()).limit(500).all()]


def get_document(db, doc_id):
    row = db.get(PaymentDocument, doc_id)
    if not row: raise PaymentsError("Payment document not found")
    return _detail(db, row)


def ledger(db, company_id=None, from_date=None, to_date=None, account_id=None, limit=500):
    q = db.query(GeneralLedgerEntry)
    if company_id: q = q.filter_by(company_id=company_id)
    if from_date: q = q.filter(GeneralLedgerEntry.posting_date >= from_date)
    if to_date: q = q.filter(GeneralLedgerEntry.posting_date <= to_date)
    if account_id: q = q.filter_by(account_id=account_id)
    return [{"id": e.id, "company_id": e.company_id, "account_id": e.account_id, "account_name": db.get(FinanceAccount, e.account_id).name,
        "party_id": e.party_id, "party_name": db.get(FinanceParty, e.party_id).name if e.party_id else None,
        "invoice_id": e.invoice_id, "voucher_type": e.voucher_type, "voucher_id": e.voucher_id,
        "posting_date": e.posting_date.isoformat(), "currency": e.currency, "debit": str(e.debit), "credit": str(e.credit),
        "reversal_of_id": e.reversal_of_id} for e in q.order_by(GeneralLedgerEntry.posting_date.desc(), GeneralLedgerEntry.id.desc()).limit(limit).all()]


def empty_dashboard():
    return {"filters": {}, "totals": {"incoming_count": 0, "outgoing_count": 0, "received_amount": "0.00", "paid_amount": "0.00",
        "pending_payment_requests": 0, "submitted_payment_orders": 0, "outstanding_customer_amount": "0.00", "outstanding_supplier_amount": "0.00",
        "draft_payment_entries": 0, "submitted_payment_entries": 0, "unreconciled_amount": "0.00"}, "recent_payments": [], "trends": [], "payment_method_breakdown": [], "accounts": []}


def dashboard(db, company_id=None, from_date=None, to_date=None, payment_type=None, account_id=None, status=None, allowed_company_ids=None):
    docs = db.query(PaymentDocument).filter_by(document_type="PAYMENT_ENTRY")
    if company_id: docs = docs.filter_by(company_id=company_id)
    elif allowed_company_ids is not None: docs = docs.filter(PaymentDocument.company_id.in_(allowed_company_ids))
    if from_date: docs = docs.filter(PaymentDocument.posting_date >= from_date)
    if to_date: docs = docs.filter(PaymentDocument.posting_date <= to_date)
    if payment_type: docs = docs.filter_by(payment_type=payment_type)
    if account_id: docs = docs.filter((PaymentDocument.source_account_id == account_id) | (PaymentDocument.target_account_id == account_id))
    if status: docs = docs.filter_by(status=status)
    all_docs = docs.order_by(PaymentDocument.posting_date.desc(), PaymentDocument.id.desc()).all()
    submitted = [d for d in all_docs if d.status == "SUBMITTED"]
    incoming = [d for d in submitted if d.payment_type == "RECEIVE"]
    outgoing = [d for d in submitted if d.payment_type == "PAY"]
    requests = db.query(PaymentDocument).filter_by(document_type="PAYMENT_REQUEST", status="SUBMITTED")
    orders = db.query(PaymentDocument).filter_by(document_type="PAYMENT_ORDER", status="SUBMITTED")
    if company_id: requests = requests.filter_by(company_id=company_id); orders = orders.filter_by(company_id=company_id)
    elif allowed_company_ids is not None: requests = requests.filter(PaymentDocument.company_id.in_(allowed_company_ids)); orders = orders.filter(PaymentDocument.company_id.in_(allowed_company_ids))
    outstanding = db.query(FinanceInvoice).filter(FinanceInvoice.status == "SUBMITTED", FinanceInvoice.outstanding_amount > 0)
    if company_id: outstanding = outstanding.filter_by(company_id=company_id)
    elif allowed_company_ids is not None: outstanding = outstanding.filter(FinanceInvoice.company_id.in_(allowed_company_ids))
    if from_date: outstanding = outstanding.filter(FinanceInvoice.posting_date >= from_date)
    if to_date: outstanding = outstanding.filter(FinanceInvoice.posting_date <= to_date)
    invs = outstanding.all()
    unreconciled = sum((_money(d.amount - d.allocated_amount) for d in submitted if d.payment_type != "INTERNAL_TRANSFER"), Decimal("0"))
    by_month = {}
    by_method = {}
    for item in submitted:
        month = item.posting_date.strftime("%Y-%m")
        bucket = by_month.setdefault(month, {"month": month, "received": Decimal("0"), "paid": Decimal("0"), "transferred": Decimal("0")})
        key = {"RECEIVE": "received", "PAY": "paid", "INTERNAL_TRANSFER": "transferred"}.get(item.payment_type)
        if key: bucket[key] += _money(item.amount)
        if item.payment_type in {"RECEIVE", "PAY"}:
            method = item.mode_of_payment or "Unspecified"
            by_method[method] = by_method.get(method, Decimal("0")) + _money(item.amount)
    return {"filters": {"company_id": company_id, "from_date": from_date.isoformat() if from_date else None,
        "to_date": to_date.isoformat() if to_date else None, "payment_type": payment_type, "account_id": account_id, "status": status},
        "totals": {"incoming_count": len(incoming), "outgoing_count": len(outgoing),
            "received_amount": str(_money(sum((_money(x.amount) for x in incoming), Decimal("0")))),
            "paid_amount": str(_money(sum((_money(x.amount) for x in outgoing), Decimal("0")))),
            "pending_payment_requests": requests.count(), "submitted_payment_orders": orders.count(),
            "outstanding_customer_amount": str(_money(sum((x.outstanding_amount for x in invs if x.invoice_type == "SALES"), Decimal("0")))),
            "outstanding_supplier_amount": str(_money(sum((x.outstanding_amount for x in invs if x.invoice_type == "PURCHASE"), Decimal("0")))),
            "draft_payment_entries": sum(1 for d in all_docs if d.status == "DRAFT"), "submitted_payment_entries": len(submitted),
            "unreconciled_amount": str(unreconciled)},
        "recent_payments": [_detail(db, d) for d in all_docs[:20]],
        "trends": [{"month": values["month"], "received": str(values["received"]), "paid": str(values["paid"]),
            "transferred": str(values["transferred"])} for _, values in sorted(by_month.items())],
        "payment_method_breakdown": [{"mode_of_payment": name, "amount": str(amount)} for name, amount in sorted(by_method.items())],
        "accounts": accounts(db, company_id) if company_id else [a for cid in (allowed_company_ids or [c.id for c in db.query(FinanceCompany.id).all()]) for a in accounts(db, cid)]}
