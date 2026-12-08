from datetime import date, timedelta
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.invoice import Invoice
from app.schemas.invoice import (
    InvoiceCreate,
    InvoiceResponse,
    InvoiceSummaryResponse,
    InvoiceUpdate,
)

router = APIRouter(
    prefix="/api/invoices",
    tags=["Invoices"]
)


def _get_prefix(invoice_type: str) -> str:
    norm = invoice_type.lower()
    if "credit" in norm:
        return "CRN"
    if "debit" in norm:
        return "DBN"
    if "purchase" in norm:
        return "PINV"
    return "SINV"


def _get_party_type(invoice_type: str) -> str:
    norm = invoice_type.lower()
    if "purchase" in norm or "debit" in norm:
        return "Supplier"
    return "Customer"


@router.post(
    "/",
    response_model=InvoiceResponse,
    status_code=status.HTTP_201_CREATED
)
def create_invoice(
    payload: InvoiceCreate,
    db: Session = Depends(get_db)
):
    post_date = payload.posting_date or date.today()
    due_date = payload.due_date or (post_date + timedelta(days=30))

    # Calculate net, tax and grand totals
    tax_rate = payload.tax_rate if payload.tax_rate is not None else Decimal("18.00")
    if payload.grand_total and payload.net_total == Decimal("0.00"):
        grand_total = payload.grand_total
        divisor = Decimal("1.00") + (tax_rate / Decimal("100.00"))
        net_total = round(grand_total / divisor, 2)
        tax_amount = grand_total - net_total
    else:
        net_total = payload.net_total
        tax_amount = round(net_total * (tax_rate / Decimal("100.00")), 2)
        grand_total = payload.grand_total or (net_total + tax_amount)

    inv_status = payload.status or "Draft"
    if inv_status == "Paid":
        paid = grand_total
        outstanding = Decimal("0.00")
    else:
        paid = Decimal("0.00")
        outstanding = grand_total

    invoice = Invoice(
        invoice_number="PENDING",
        invoice_type=payload.invoice_type,
        party_name=payload.party_name.strip(),
        party_type=_get_party_type(payload.invoice_type),
        posting_date=post_date,
        due_date=due_date,
        company=payload.company or "Al-Rahim Group of Companies",
        currency=payload.currency or "PKR",
        net_total=net_total,
        tax_rate=tax_rate,
        tax_amount=tax_amount,
        grand_total=grand_total,
        paid_amount=paid,
        outstanding_amount=outstanding,
        status=inv_status,
        payment_terms=payload.payment_terms or "Net 30 Days",
        remarks=payload.remarks
    )

    db.add(invoice)
    db.flush()

    prefix = _get_prefix(payload.invoice_type)
    invoice.invoice_number = f"{prefix}-{post_date.year}-{invoice.id:04d}"

    db.commit()
    db.refresh(invoice)

    return invoice


@router.get("/summary", response_model=InvoiceSummaryResponse)
def get_invoice_summary(db: Session = Depends(get_db)):
    """Summary metrics for the Invoicing Dashboard."""
    # Receivables: Sales invoices outstanding
    receivables = db.query(func.coalesce(func.sum(Invoice.outstanding_amount), 0)).filter(
        Invoice.invoice_type == "Sales Invoice",
        Invoice.status.in_(["Unpaid", "Overdue", "Partly Paid"])
    ).scalar()

    # Payables: Purchase invoices outstanding
    payables = db.query(func.coalesce(func.sum(Invoice.outstanding_amount), 0)).filter(
        Invoice.invoice_type == "Purchase Invoice",
        Invoice.status.in_(["Unpaid", "Overdue", "Partly Paid"])
    ).scalar()

    total_count = db.query(func.count(Invoice.id)).scalar()
    unpaid_count = db.query(func.count(Invoice.id)).filter(Invoice.status == "Unpaid").scalar()
    overdue_count = db.query(func.count(Invoice.id)).filter(Invoice.status == "Overdue").scalar()
    paid_count = db.query(func.count(Invoice.id)).filter(Invoice.status == "Paid").scalar()

    return InvoiceSummaryResponse(
        total_receivables=Decimal(str(receivables)),
        total_payables=Decimal(str(payables)),
        total_invoices_count=total_count or 0,
        unpaid_count=unpaid_count or 0,
        overdue_count=overdue_count or 0,
        paid_count=paid_count or 0,
    )


@router.get("/", response_model=list[InvoiceResponse])
def get_invoices(
    search: str | None = None,
    invoice_type: str | None = None,
    inv_status: str | None = Query(default=None, alias="status"),
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db)
):
    query = db.query(Invoice)

    if invoice_type and isinstance(invoice_type, str) and invoice_type != "All":
        query = query.filter(Invoice.invoice_type == invoice_type)

    if inv_status and isinstance(inv_status, str) and inv_status != "All statuses":
        query = query.filter(Invoice.status == inv_status)

    if search and isinstance(search, str) and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Invoice.invoice_number.ilike(term),
                Invoice.party_name.ilike(term),
                Invoice.company.ilike(term),
                Invoice.remarks.ilike(term),
            )
        )

    # Check for overdue dates automatically on active unpaid invoices
    today = date.today()
    invoices = query.order_by(Invoice.id.desc()).offset(skip).limit(limit).all()

    for inv in invoices:
        if inv.status == "Unpaid" and inv.due_date and inv.due_date < today:
            inv.status = "Overdue"

    return invoices


@router.get("/{invoice_id}", response_model=InvoiceResponse)
def get_invoice(invoice_id: int, db: Session = Depends(get_db)):
    invoice = db.query(Invoice).filter(Invoice.id == invoice_id).first()
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")

    # Update overdue if applicable
    if invoice.status == "Unpaid" and invoice.due_date and invoice.due_date < date.today():
        invoice.status = "Overdue"

    return invoice


@router.put("/{invoice_id}", response_model=InvoiceResponse)
def update_invoice(
    invoice_id: int,
    payload: InvoiceUpdate,
    db: Session = Depends(get_db)
):
    invoice = db.query(Invoice).filter(Invoice.id == invoice_id).first()
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")

    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(invoice, field, value)

    # Recompute totals if amounts changed
    if "grand_total" in updates or "paid_amount" in updates:
        invoice.outstanding_amount = max(Decimal("0.00"), invoice.grand_total - invoice.paid_amount)
        if invoice.outstanding_amount == Decimal("0.00"):
            invoice.status = "Paid"

    db.commit()
    db.refresh(invoice)
    return invoice


@router.post("/{invoice_id}/submit", response_model=InvoiceResponse)
def submit_invoice(invoice_id: int, db: Session = Depends(get_db)):
    """Standard ERP Action: Submit draft invoice to customer/supplier (status becomes Unpaid)."""
    invoice = db.query(Invoice).filter(Invoice.id == invoice_id).first()
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")

    if invoice.status != "Draft":
        raise HTTPException(status_code=400, detail=f"Cannot submit invoice in status '{invoice.status}'")

    invoice.status = "Unpaid"
    invoice.outstanding_amount = invoice.grand_total
    db.commit()
    db.refresh(invoice)
    return invoice


@router.post("/{invoice_id}/pay", response_model=InvoiceResponse)
def pay_invoice(
    invoice_id: int,
    amount: Decimal | None = None,
    db: Session = Depends(get_db)
):
    """Standard ERP Action: Record payment against invoice."""
    invoice = db.query(Invoice).filter(Invoice.id == invoice_id).first()
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")

    if invoice.status == "Paid":
        raise HTTPException(status_code=400, detail="Invoice is already fully paid")

    if amount is not None and isinstance(amount, (int, float, Decimal, str)):
        pay_amt = Decimal(str(amount))
    else:
        pay_amt = invoice.outstanding_amount

    invoice.paid_amount += pay_amt
    invoice.outstanding_amount = max(Decimal("0.00"), invoice.grand_total - invoice.paid_amount)

    if invoice.outstanding_amount == Decimal("0.00"):
        invoice.status = "Paid"
    else:
        invoice.status = "Partly Paid"

    db.commit()
    db.refresh(invoice)
    return invoice


@router.post("/{invoice_id}/cancel", response_model=InvoiceResponse)
def cancel_invoice(invoice_id: int, db: Session = Depends(get_db)):
    """Standard ERP Action: Cancel / void invoice."""
    invoice = db.query(Invoice).filter(Invoice.id == invoice_id).first()
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")

    if invoice.status == "Paid":
        raise HTTPException(status_code=400, detail="Cannot cancel a fully paid invoice")

    invoice.status = "Cancelled"
    invoice.outstanding_amount = Decimal("0.00")
    db.commit()
    db.refresh(invoice)
    return invoice


@router.delete("/{invoice_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_invoice(invoice_id: int, db: Session = Depends(get_db)):
    invoice = db.query(Invoice).filter(Invoice.id == invoice_id).first()
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")

    db.delete(invoice)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
