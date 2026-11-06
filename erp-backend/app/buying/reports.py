from collections import defaultdict
from decimal import Decimal

from sqlalchemy import select

from app.buying.catalog import REPORTS
from app.buying.models import BuyingPosting, BuyingRecord
from app.buying.service import ZERO, amounts, code, consumed, fail, records, serialize, status, stock_quantity


def report(db, company, name, start=None, end=None, supplier_id=None, currency=None):
    if name not in REPORTS:
        fail("Unknown Buying report", 404)
    if start and end and start > end:
        fail("Report end date must be on or after start date")
    all_rows = [r for r in records(db, company) if not r.archived]
    transactions = [r for r in all_rows if r.docstatus == 1 and r.kind not in {"settings"} and r.lines
        and (not start or r.data.get("date", "") >= start.isoformat())
        and (not end or r.data.get("date", "") <= end.isoformat())
        and (not supplier_id or r.data.get("supplier_id") == supplier_id)
        and (not currency or r.data.get("currency") == currency)]
    rows = []
    totals = defaultdict(lambda: ZERO)
    if name in {"purchase-order-analysis", "procurement-tracker"}:
        for r in transactions:
            if r.kind != "purchase-order":
                continue
            for l in r.lines:
                item = db.get(BuyingRecord, l.item_id)
                rows.append(dict(document=code(r), record_id=r.id, supplier=db.get(BuyingRecord, r.data["supplier_id"]).title,
                    date=r.data["date"], required_by=r.data["required_by"], item=item.title,
                    quantity=str(l.qty), received=str(consumed(db, l, "purchase-receipt")), billed=str(consumed(db, l, "purchase-invoice")),
                    currency=r.data["currency"], amount=str(amounts(l)[2]), status=status(db, r)))
    elif name == "requested-items-to-order-and-receive":
        for r in transactions:
            if r.kind != "material-request":
                continue
            for l in r.lines:
                rows.append(dict(document=code(r), record_id=r.id, item=db.get(BuyingRecord, l.item_id).title,
                    required_by=r.data["required_by"], requested=str(l.qty),
                    to_order=str(max(ZERO, l.qty - consumed(db, l, "purchase-order"))),
                    to_receive=str(max(ZERO, l.qty - consumed(db, l, "purchase-receipt")))))
    elif name in {"items-to-be-requested", "stock-balance"}:
        for item in [r for r in all_rows if r.kind == "item" and r.data.get("is_stock_item")]:
            balance = stock_quantity(db, company, item.id)
            reorder = Decimal(item.data.get("reorder_level", "0"))
            pending = sum((max(ZERO, l.qty - consumed(db, l, "purchase-receipt"))
                for r in all_rows if r.kind == "purchase-order" and r.docstatus == 1 and r.state == "Open"
                for l in r.lines if l.item_id == item.id), ZERO)
            requested = sum((max(ZERO, l.qty - consumed(db, l, "purchase-order"))
                for r in all_rows if r.kind == "material-request" and r.docstatus == 1 and r.state == "Open"
                for l in r.lines if l.item_id == item.id), ZERO)
            need = max(ZERO, reorder - balance - pending - requested)
            if name == "items-to-be-requested" and need <= 0:
                continue
            rows.append(dict(item=item.title, item_code=item.data["item_code"], uom=item.data["uom"],
                received_balance=str(balance), on_order=str(pending), requested_not_ordered=str(requested), reorder_level=str(reorder), to_request=str(need)))
    elif name == "supplier-addresses-and-contacts":
        for r in all_rows:
            if r.kind not in {"address", "contact"} or supplier_id and r.data.get("supplier_id") != supplier_id:
                continue
            supplier = db.get(BuyingRecord, r.data["supplier_id"])
            rows.append(dict(supplier=supplier.title, type=r.kind.title(), name=r.title,
                address=r.data.get("address_line", ""), city=r.data.get("city", ""), email=r.data.get("email", ""), phone=r.data.get("phone", "")))
    elif name == "supplier-quotation-comparison":
        for r in transactions:
            if r.kind != "supplier-quotation":
                continue
            for l in r.lines:
                rows.append(dict(document=code(r), record_id=r.id, supplier=db.get(BuyingRecord, r.data["supplier_id"]).title,
                    item=db.get(BuyingRecord, l.item_id).title, quantity=str(l.qty), rate=str(l.rate), discount=str(l.discount),
                    tax=str(l.tax), total=str(amounts(l)[2]), currency=r.data["currency"], valid_upto=r.data["valid_upto"],
                    source=code(db.get(type(l), l.source_line_id).record) if l.source_line_id else "Direct quotation"))
    elif name == "supplier-payables":
        by_supplier = defaultdict(lambda: ZERO)
        # Include reversal entries so cancellation and debit notes net out correctly.
        postings = db.scalars(select(BuyingPosting).where(BuyingPosting.account == "Accounts Payable")).all()
        for p in postings:
            r = db.get(BuyingRecord, p.record_id)
            if r.company != company or supplier_id and r.data["supplier_id"] != supplier_id or currency and p.currency != currency:
                continue
            if start and r.data["date"] < start.isoformat() or end and r.data["date"] > end.isoformat():
                continue
            by_supplier[(r.data["supplier_id"], p.currency)] += p.credit - p.debit
        for (sid, c), amount in by_supplier.items():
            rows.append(dict(supplier=db.get(BuyingRecord, sid).title, currency=c, invoiced_less_debit_notes=str(amount)))
            totals[c] += amount
    elif name == "item-wise-purchase-history":
        for r in transactions:
            if r.kind not in {"purchase-invoice", "debit-note"}:
                continue
            sign = -1 if r.kind == "debit-note" else 1
            for l in r.lines:
                rows.append(dict(document=code(r), record_id=r.id, date=r.data["date"],
                    supplier=db.get(BuyingRecord, r.data["supplier_id"]).title, item=db.get(BuyingRecord, l.item_id).title,
                    quantity=str(sign * l.qty), rate=str(l.rate), currency=r.data["currency"], amount=str(sign * amounts(l)[2])))
                totals[r.data["currency"]] += sign * amounts(l)[2]
    else:
        kinds = {"purchase-analytics": {"purchase-invoice", "debit-note"}, "purchase-order-trends": {"purchase-order"},
            "purchase-receipt-trends": {"purchase-receipt", "purchase-return"}, "purchase-invoice-trends": {"purchase-invoice", "debit-note"}}[name]
        groups = defaultdict(lambda: dict(amount=ZERO, quantity=ZERO, documents=0))
        for r in transactions:
            if r.kind not in kinds:
                continue
            sign = -1 if r.kind in {"debit-note", "purchase-return"} else 1
            supplier = db.get(BuyingRecord, r.data["supplier_id"]).title if name == "purchase-analytics" else "All suppliers"
            g = groups[(r.data["date"][:7], r.data["currency"], supplier)]
            g["amount"] += sign * sum((amounts(l)[2] for l in r.lines), ZERO)
            g["quantity"] += sign * sum((l.qty for l in r.lines), ZERO)
            g["documents"] += 1
        for (month, c, supplier), g in sorted(groups.items()):
            rows.append(dict(month=month, currency=c, supplier=supplier, documents=g["documents"], quantity=str(g["quantity"]), amount=str(g["amount"])))
            totals[c] += g["amount"]
    notes = []
    if name in {"items-to-be-requested", "stock-balance"}:
        notes.append("Current Buying stock balance uses receipts and returns recorded in Buying. Stock transfers, consumption, opening balances, and other modules are not included. Date and supplier filters do not apply to this current balance.")
    if name == "supplier-payables":
        notes.append("Buying invoice subledger: submitted invoices less debit notes and cancellations. Payments from other modules are not included.")
    return dict(title=REPORTS[name], rows=rows, totals={c: str(v) for c, v in totals.items()}, notes=notes)


def summary(db, company):
    all_rows = [r for r in records(db, company) if not r.archived]
    counts = {kind: sum(1 for r in all_rows if r.kind == kind and r.docstatus != 2) for kind in CATALOG_KINDS}
    counts["supplier"] = sum(1 for r in all_rows if r.kind == "supplier" and not r.data.get("disabled"))
    pipeline = {kind: sum(1 for r in all_rows if r.kind == kind and r.docstatus == 1 and r.state == "Open"
        and status(db, r) not in {"Completed", "Ordered", "Returned"}) for kind in CATALOG_KINDS}
    from app.buying.service import ancestors
    pipeline["request-for-quotation"] = 0
    for rfq in [r for r in all_rows if r.kind == "request-for-quotation" and r.docstatus == 1]:
        responded = {r.data["supplier_id"] for r in all_rows if r.kind == "supplier-quotation" and r.docstatus == 1
            and any(p.record_id == rfq.id for l in r.lines for p in ancestors(db, l))}
        if set(rfq.data.get("supplier_ids", [])) - responded:
            pipeline["request-for-quotation"] += 1
    recent = sorted([r for r in all_rows if r.lines], key=lambda r: r.updated_at, reverse=True)[:8]
    return dict(counts=counts, pipeline=pipeline, recent=[serialize(db, r) for r in recent],
        spend=report(db, company, "purchase-analytics")["totals"])


CATALOG_KINDS = ["supplier", "material-request", "request-for-quotation", "supplier-quotation", "purchase-order", "purchase-receipt", "purchase-invoice"]
