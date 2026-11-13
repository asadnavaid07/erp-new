import re
from collections import defaultdict
from datetime import date
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from uuid import uuid4

from fastapi import HTTPException
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError, OperationalError
from sqlalchemy.orm.exc import StaleDataError

from app.buying.catalog import CATALOG, NEXT
from app.buying.models import BuyingEvent, BuyingLine, BuyingPosting, BuyingRecord

ZERO = Decimal("0")
CENT = Decimal("0.01")
MASTERS = {k for k, v in CATALOG.items() if not v["transaction"]}
STAGES = {"material-request": "purchase-order", "supplier-quotation": "purchase-order",
          "purchase-order": "purchase-receipt", "purchase-receipt": "purchase-invoice",
          "purchase-invoice": "debit-note"}


def fail(message, code=422):
    raise HTTPException(code, message)


def normalize_kind(kind: str) -> str:
    return str(kind).strip().lower().replace(" ", "-").replace("_", "-")


def definition(kind):
    k = normalize_kind(kind)
    if k not in CATALOG:
        fail("Unknown Buying record type", 404)
    return CATALOG[k]


def scope(kind, company):
    return "__site__" if kind == "settings" else company


def records(db, company, kind=None):
    query = select(BuyingRecord).where(BuyingRecord.company == scope(kind, company))
    if kind:
        query = query.where(BuyingRecord.kind == kind)
    return list(db.scalars(query.order_by(BuyingRecord.id.desc())).all())


def find(db, record_id, company, kind=None, active=False):
    row = db.get(BuyingRecord, record_id)
    if not row or row.company != scope(row.kind, company) or (kind and row.kind != kind):
        fail("Buying record not found in this company", 404)
    if active and (row.archived or row.data.get("disabled") or row.data.get("enabled") is False):
        fail(f"{row.title} is disabled or archived")
    return row


def lock(db):
    # Acquire SQLite's writer lock before rereading quantities and versions.
    # This also serializes submissions of different documents against one order.
    db.execute(update(BuyingRecord).where(BuyingRecord.id == -1).values(version=BuyingRecord.version))
    db.expire_all()
    db.info.pop("buying_usage", None)


def commit(db):
    try:
        db.commit()
    except (IntegrityError, StaleDataError):
        db.rollback()
        fail("A duplicate or concurrent change was detected. Refresh the record before trying again.", 409)
    except OperationalError:
        db.rollback()
        fail("Buying is processing another update. Refresh and try again.", 409)


def check_version(row, version):
    if row.version != version:
        fail("This record changed since you opened it. Reload before saving.", 409)


def number(value, label, minimum=ZERO, maximum=Decimal("999999999"), places=6):
    try:
        if isinstance(value, bool):
            raise ValueError()
        n = Decimal(str(value))
        if not n.is_finite() or n < minimum or n > maximum:
            raise ValueError()
        if n != n.quantize(Decimal(1).scaleb(-places)):
            fail(f"{label} accepts at most {places} decimal places")
        return n
    except (InvalidOperation, ValueError, TypeError):
        fail(f"{label} must be a finite number between {minimum} and {maximum}")


def money(value):
    return value.quantize(CENT, rounding=ROUND_HALF_UP)


def amounts(line):
    net = money(line.qty * line.rate * (1 - line.discount / 100))
    tax = money(net * line.tax / 100)
    return net, tax, net + tax


def code(row):
    k = normalize_kind(row.kind)
    spec = CATALOG.get(k, {})
    return f'{spec.get("prefix", "BUY-" + k.upper())}-{row.id:06d}'


def ancestors(db, line):
    result, seen = [], {line.id} if line.id else set()
    source = line.source_line_id
    while source:
        if source in seen:
            fail("Circular source document reference")
        seen.add(source)
        parent = db.get(BuyingLine, source)
        if parent is None:
            fail("Source item row no longer exists")
        result.append(parent)
        source = parent.source_line_id
    return result


def consumed(db, source, target_kind, exclude=None):
    # Returns/debit notes reopen outstanding received/billed quantities.
    inverse = {"purchase-receipt": "purchase-return", "purchase-invoice": "debit-note"}.get(target_kind)
    company = source.record.company
    caches = db.info.setdefault("buying_usage", {})
    if company not in caches:
        # Build the document graph once per request, rather than querying every
        # descendant for every row in a list/report. Invalidate on every write.
        graph = {l.id: (l, kind, docstatus) for l, kind, docstatus in db.execute(
            select(BuyingLine, BuyingRecord.kind, BuyingRecord.docstatus).join(
                BuyingRecord, BuyingLine.record_id == BuyingRecord.id).where(BuyingRecord.company == company)).all()}
        totals, contributions = defaultdict(lambda: ZERO), defaultdict(lambda: ZERO)
        for line, kind, docstatus in graph.values():
            if docstatus != 1:
                continue
            parent_id, seen = line.source_line_id, {line.id}
            while parent_id and parent_id in graph:
                if parent_id in seen:
                    fail("Circular purchasing document reference")
                seen.add(parent_id)
                totals[(parent_id, kind)] += line.qty
                contributions[(parent_id, kind, line.record_id)] += line.qty
                parent_id = graph[parent_id][0].source_line_id
        caches[company] = totals, contributions
    totals, contributions = caches[company]
    result = totals.get((source.id, target_kind), ZERO) - totals.get((source.id, inverse), ZERO)
    if exclude:
        result -= contributions.get((source.id, target_kind, exclude), ZERO) - contributions.get((source.id, inverse, exclude), ZERO)
    return result


def status(db, row):
    if row.kind in MASTERS:
        return "Archived" if row.archived else "Disabled" if row.data.get("disabled") or row.data.get("enabled") is False else "Active"
    if row.docstatus == 0:
        return "Archived" if row.archived else "Draft"
    if row.docstatus == 2:
        return "Cancelled"
    if row.state != "Open":
        return "On Hold" if row.state == "Hold" else row.state
    if row.kind in {"material-request", "supplier-quotation"}:
        ordered = sum((consumed(db, l, "purchase-order") for l in row.lines), ZERO)
        total = sum((l.qty for l in row.lines), ZERO)
        return "Ordered" if ordered >= total else "Partially Ordered" if ordered else "Pending" if row.kind == "material-request" else "Submitted"
    if row.kind == "purchase-order":
        stock = [l for l in row.lines if db.get(BuyingRecord, l.item_id).data.get("is_stock_item")]
        received = all(consumed(db, l, "purchase-receipt") >= l.qty for l in stock)
        billed = all(consumed(db, l, "purchase-invoice") >= l.qty for l in row.lines)
        return "Completed" if received and billed else "To Bill" if received else "To Receive" if billed else "To Receive and Bill"
    if row.kind == "purchase-invoice":
        if all(consumed(db, l, "debit-note") >= l.qty for l in row.lines):
            return "Returned"
        return "Overdue" if row.data.get("due_date", "9999") < date.today().isoformat() else "Unpaid"
    return "Submitted"


def serialize(db, row):
    items = []
    frozen = row.data.get("_snapshot", {})
    for line in row.lines:
        item = db.get(BuyingRecord, line.item_id)
        warehouse = db.get(BuyingRecord, line.warehouse_id) if line.warehouse_id else None
        saved_item = frozen.get("items", {}).get(str(line.id), {})
        net, tax, total = amounts(line)
        items.append(dict(id=line.id, item_id=line.item_id, item_name=saved_item.get("name", item.title),
            item_code=saved_item.get("code", item.data.get("item_code", "")), uom=saved_item.get("uom", item.data.get("uom", "")),
            warehouse_id=line.warehouse_id, warehouse_name=saved_item.get("warehouse", warehouse.title if warehouse else ""),
            qty=str(line.qty), rate=str(line.rate), discount=str(line.discount), tax=str(line.tax),
            description=line.description, source_line_id=line.source_line_id,
            source_code=code(db.get(BuyingLine, line.source_line_id).record) if line.source_line_id else "",
            net=str(net), tax_amount=str(tax), total=str(total),
            ordered=str(consumed(db, line, "purchase-order")),
            received=str(consumed(db, line, "purchase-receipt")),
            billed=str(consumed(db, line, "purchase-invoice"))))
    supplier = db.get(BuyingRecord, row.data.get("supplier_id")) if row.data.get("supplier_id") else None
    return dict(id=row.id, code=code(row), kind=row.kind, title=row.title, company=row.company,
        supplier_name=frozen.get("supplier", supplier.title if supplier else ""), data=row.data, items=items,
        docstatus=row.docstatus, state=row.state, archived=row.archived, version=row.version,
        amended_from=row.amended_from, status=status(db, row),
        net_total=str(sum((amounts(l)[0] for l in row.lines), ZERO)),
        tax_total=str(sum((amounts(l)[1] for l in row.lines), ZERO)),
        grand_total=str(sum((amounts(l)[2] for l in row.lines), ZERO)),
        created_at=row.created_at.isoformat(), updated_at=row.updated_at.isoformat())


def event(db, row, actor, action):
    db.flush()
    db.info.pop("buying_usage", None)
    db.add(BuyingEvent(record_id=row.id, actor_id=actor.id, actor_name=actor.username,
        action=action, snapshot=serialize(db, row)))


def settings(db):
    rows = records(db, "__site__", "settings")
    return rows[0].data if rows else dict(po_required=True, pr_required=True, same_rate=True, default_currency="PKR")


def validate_data(db, kind, raw, company, old=None):
    spec = definition(kind)
    allowed = {f["key"] for f in spec["fields"]} | ({"scores"} if spec.get("scorecard") else set())
    if set(raw) - allowed:
        fail("Unknown fields: " + ", ".join(sorted(set(raw) - allowed)))
    data = {}
    for f in spec["fields"]:
        key = f["key"]
        value = raw.get(key, f.get("default", False if f["type"] == "check" else ""))
        if value in (None, "", []):
            if f["required"]:
                fail(f'{f["label"]} is required')
            continue
        if f["type"] == "check":
            if not isinstance(value, bool):
                fail(f'{f["label"]} must be true or false')
        elif f["type"] in {"link", "multilink"}:
            values = value if f["type"] == "multilink" else [value]
            if not isinstance(values, list) or len(values) > 100:
                fail(f'{f["label"]} must contain unique record IDs')
            for v in values:
                if not isinstance(v, int) or isinstance(v, bool) or v <= 0:
                    fail(f'{f["label"]} must link to a saved record')
                linked = find(db, v, company, f["target"], active=True)
                if key == "parent_id" and old:
                    visited = {old.id}
                    while linked:
                        if linked.id in visited:
                            fail("Group hierarchy cannot contain a cycle")
                        visited.add(linked.id)
                        linked = db.get(BuyingRecord, linked.data.get("parent_id")) if linked.data.get("parent_id") else None
            if len(set(values)) != len(values):
                fail(f'{f["label"]} must contain unique record IDs')
        elif f["type"] == "number":
            value = str(number(value, f["label"]))
        else:
            if not isinstance(value, str):
                fail(f'{f["label"]} must be text')
            value = value.strip()
            if len(value) > (5000 if f["type"] == "textarea" else 200):
                fail(f'{f["label"]} is too long')
            if f["type"] == "date":
                try:
                    value = date.fromisoformat(value).isoformat()
                except ValueError:
                    fail(f'{f["label"]} must be a valid date')
            if f["type"] == "email" and not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", value):
                fail("Enter a valid email address")
            if f["type"] == "select" and value not in f["options"]:
                fail(f'Invalid {f["label"]}')
        data[key] = value
    for start, end in [("date", "required_by"), ("date", "valid_upto"), ("bill_date", "due_date"), ("valid_from", "valid_upto"), ("from_date", "to_date")]:
        if data.get(start) and data.get(end) and data[end] < data[start]:
            fail(f'{end.replace("_", " ").title()} must be on or after {start.replace("_", " ")}')
    if kind == "supplier-scorecard":
        scores = raw.get("scores", [])
        if not isinstance(scores, list) or not scores or len(scores) > 100:
            fail("Add at least one scorecard criterion")
        weighted, weights, seen = ZERO, ZERO, set()
        cleaned = []
        for entry in scores:
            if not isinstance(entry, dict) or set(entry) != {"criterion_id", "score"}:
                fail("Each assessment needs a criterion and score")
            if not isinstance(entry["criterion_id"], int) or isinstance(entry["criterion_id"], bool):
                fail("Choose a saved scorecard criterion")
            c = find(db, entry["criterion_id"], company, "scorecard-criteria", active=True)
            if c.id in seen:
                fail("A criterion can only appear once")
            seen.add(c.id)
            score = number(entry["score"], "Score", maximum=Decimal(100))
            weight = number(c.data["weight"], "Weight", minimum=Decimal("0.000001"))
            weighted += weight * score
            weights += weight
            cleaned.append(dict(criterion_id=c.id, criterion=c.title, score=str(score), weight=str(weight)))
        data["scores"] = cleaned
        data["score"] = str(money(weighted / weights))
        data["standing"] = next((r.title for r in records(db, company, "scorecard-standing")
            if not r.archived and Decimal(r.data["minimum"]) <= Decimal(data["score"]) < Decimal(r.data["maximum"])
            or not r.archived and Decimal(data["score"]) == 100 == Decimal(r.data["maximum"])), "Unclassified")
    if kind == "scorecard-criteria" and Decimal(data["weight"]) <= 0:
        fail("Criterion weight must be greater than zero")
    if kind == "scorecard-standing":
        if not 0 <= Decimal(data["minimum"]) <= Decimal(data["maximum"]) <= 100:
            fail("Standing range must be between 0 and 100")
        for row in records(db, company, kind):
            if row.archived or (old and row.id == old.id):
                continue
            if Decimal(data["minimum"]) < Decimal(row.data["maximum"]) and Decimal(data["maximum"]) > Decimal(row.data["minimum"]):
                fail("Scorecard standing ranges must not overlap")
    if kind == "item-price":
        for row in records(db, company, kind):
            if row.archived or (old and old.id == row.id):
                continue
            if (row.data["item_id"], row.data["price_list_id"]) == (data["item_id"], data["price_list_id"]) and max(data.get("valid_from", "0001"), row.data.get("valid_from", "0001")) <= min(data.get("valid_upto", "9999"), row.data.get("valid_upto", "9999")):
                fail("An item price already covers this date range", 409)
    if kind == "purchase-order" and data.get("price_list_id"):
        price_list = find(db, data["price_list_id"], company, "price-list", active=True)
        if price_list.data["currency"] != data["currency"]:
            fail("The buying price list currency must match the purchase order currency")
    return data


def make_lines(db, row, raw, company):
    if not definition(row.kind)["transaction"]:
        if raw:
            fail("Master records cannot contain purchasing item rows")
        return
    if not raw:
        fail("Add at least one item")
    lines = []
    for i, x in enumerate(raw):
        item = find(db, x.item_id, company, "item", active=True)
        if not item.data.get("purchase_enabled", True):
            fail(f"Purchasing is disabled for {item.title}")
        if x.warehouse_id:
            find(db, x.warehouse_id, company, "warehouse", active=True)
        qty = number(x.qty, "Quantity", minimum=Decimal("0.000001"))
        rate = number(x.rate, "Rate", places=4)
        discount = number(x.discount, "Discount %", maximum=Decimal(100), places=4)
        tax = number(x.tax, "Tax %", maximum=Decimal(100), places=4)
        if qty * rate > Decimal("999999999999.99"):
            fail("Item value exceeds the maximum supported amount")
        lines.append(BuyingLine(position=i, item_id=item.id, warehouse_id=x.warehouse_id,
            qty=qty, rate=rate, discount=discount, tax=tax, description=x.description, source_line_id=x.source_line_id))
    # Source IDs stay immutable once another document refers to a line.
    if row.id and any(db.scalar(select(BuyingLine.id).where(BuyingLine.source_line_id == l.id).limit(1)) for l in row.lines):
        fail("This document has linked item rows and cannot be edited", 409)
    row.lines = lines
    if sum((amounts(l)[2] for l in lines), ZERO) > Decimal("999999999999.99"):
        fail("Document total exceeds the maximum supported amount")


def validate_links(db, row, submit=False):
    policy = settings(db)
    seen = set()
    for line in row.lines:
        if line.item_id in seen:
            fail("Duplicate items are not allowed; combine their quantities")
        seen.add(line.item_id)
        item = find(db, line.item_id, row.company, "item", active=True)
        if not item.data.get("purchase_enabled", True):
            fail(f"Purchasing is disabled for {item.title}")
        if line.warehouse_id:
            find(db, line.warehouse_id, row.company, "warehouse", active=True)
        is_stock = item.data.get("is_stock_item", False)
        if row.kind in {"purchase-receipt", "purchase-return"}:
            if not is_stock:
                fail("Stock receipts and returns accept stock items only; invoice services directly from the order")
            if not line.warehouse_id:
                fail("Choose a warehouse for every stock receipt / return item")
        parents = ancestors(db, line)
        if parents:
            parent = parents[0]
            source = find(db, parent.record_id, row.company)
            if row.kind not in NEXT.get(source.kind, []) or source.docstatus != 1 or source.state != "Open":
                fail("Source must be an open, submitted document in the correct purchasing stage")
            if source.data.get("date", "") > row.data.get("date", ""):
                fail("Document date cannot precede its source document's date")
            if source.kind == "supplier-quotation" and source.data.get("valid_upto", "9999") < row.data.get("date", ""):
                fail("The supplier quotation expired before this document's date")
            if parent.item_id != line.item_id:
                fail("A linked item must match its source item")
            if source.data.get("supplier_id") and source.data["supplier_id"] != row.data.get("supplier_id"):
                fail("Supplier must match the source document")
            if source.kind == "request-for-quotation" and row.data.get("supplier_id") not in source.data.get("supplier_ids", []):
                fail("Choose a supplier invited to this RFQ")
            if source.kind not in {"material-request", "request-for-quotation"} and source.data.get("currency") != row.data.get("currency"):
                fail("Currency must match the source document")
            if row.kind in {"purchase-receipt", "purchase-invoice", "purchase-return", "debit-note"} and policy.get("same_rate", True):
                if (line.rate, line.discount, line.tax) != (parent.rate, parent.discount, parent.tax):
                    fail("Rate, discount and tax must match the approved source document")
            if row.kind in {"purchase-return", "debit-note"} and (line.rate, line.discount, line.tax) != (parent.rate, parent.discount, parent.tax):
                fail("Returns must reverse the original rate, discount and tax")
            if row.kind == "purchase-return" and line.warehouse_id != parent.warehouse_id:
                fail("Return warehouse must match the original receipt")
        elif row.kind in {"purchase-return", "debit-note"}:
            fail("Create returns / debit notes from the original submitted document")
        kinds = {p.record.kind for p in parents}
        if row.kind in {"purchase-receipt", "purchase-invoice"} and policy.get("po_required", True) and "purchase-order" not in kinds:
            fail("Buying Settings requires a linked purchase order")
        if row.kind == "purchase-invoice" and is_stock and policy.get("pr_required", True) and "purchase-receipt" not in kinds:
            fail("Buying Settings requires a linked purchase receipt for stock items")
        if not submit:
            continue
        for parent in parents:
            parent_record = find(db, parent.record_id, row.company)
            if parent_record.docstatus != 1 or parent_record.state != "Open":
                fail("An upstream document is cancelled, closed, or on hold")
            limited = (row.kind == "purchase-order" and parent_record.kind in {"material-request", "supplier-quotation"}
                or row.kind == "purchase-receipt" and parent_record.kind == "purchase-order"
                or row.kind == "purchase-invoice" and parent_record.kind in {"purchase-order", "purchase-receipt"}
                or row.kind == "purchase-return" and parent_record.kind == "purchase-receipt"
                or row.kind == "debit-note" and parent_record.kind == "purchase-invoice")
            if limited and consumed(db, parent, row.kind, row.id) + line.qty > parent.qty:
                fail(f"Quantity exceeds the remaining quantity on {code(parent_record)}", 409)


def identity(row):
    if row.kind in MASTERS:
        return "singleton" if row.kind == "settings" else str(row.data.get("item_code") or row.title).strip().casefold()
    if row.kind == "purchase-invoice":
        d = date.fromisoformat(row.data["bill_date"])
        fiscal = d.year if d.month >= 7 else d.year - 1
        return f'{row.data["supplier_id"]}:{fiscal}:{row.data["bill_no"].casefold()}'
    return str(uuid4())


def validate_master_change(db, row, data):
    if row.kind != "item":
        return
    used = db.scalar(select(BuyingLine.id).where(BuyingLine.item_id == row.id).limit(1))
    if used and any(data.get(k) != row.data.get(k) for k in ("item_code", "uom", "is_stock_item")):
        fail("Item code, UOM and stock type cannot change after the item is used", 409)


def dependent_records(db, row):
    result = []
    ids = {l.id for l in row.lines}
    for other in records(db, row.company):
        if other.id == row.id or other.archived or other.docstatus == 2:
            continue
        linked = any(f["type"] in {"link", "multilink"} and
            (other.data.get(f["key"]) == row.id or isinstance(other.data.get(f["key"]), list) and row.id in other.data[f["key"]])
            for f in CATALOG.get(normalize_kind(other.kind), {}).get("fields", []))
        linked = linked or any(l.item_id == row.id or l.warehouse_id == row.id or any(p.id in ids for p in ancestors(db, l)) for l in other.lines)
        linked = linked or any(s.get("criterion_id") == row.id for s in other.data.get("scores", []))
        if linked:
            result.append(other)
    return result


def post(db, row, reversal=False):
    if reversal:
        for p in db.scalars(select(BuyingPosting).where(BuyingPosting.record_id == row.id, BuyingPosting.reversal.is_(False))).all():
            db.add(BuyingPosting(record_id=row.id, line_id=p.line_id, account=p.account, currency=p.currency,
                quantity=-p.quantity, debit=p.credit, credit=p.debit, reversal=True))
        return
    sign = -1 if row.kind in {"purchase-return", "debit-note"} else 1
    for line in row.lines:
        base = dict(record_id=row.id, line_id=line.id, currency=row.data["currency"])
        if row.kind in {"purchase-receipt", "purchase-return"}:
            db.add(BuyingPosting(**base, account="Stock Quantity", quantity=sign * line.qty))
        if row.kind in {"purchase-invoice", "debit-note"}:
            net, tax, total = amounts(line)
            for account, amount in [("Purchase Expense", net), ("Input Tax", tax), ("Accounts Payable", -total)]:
                value = sign * amount
                db.add(BuyingPosting(**base, account=account, debit=max(ZERO, value), credit=max(ZERO, -value)))


def stock_quantity(db, company, item_id, warehouse_id=None):
    query = select(BuyingPosting).join(BuyingRecord, BuyingPosting.record_id == BuyingRecord.id).join(
        BuyingLine, BuyingPosting.line_id == BuyingLine.id).where(BuyingRecord.company == company,
        BuyingLine.item_id == item_id, BuyingPosting.account == "Stock Quantity")
    if warehouse_id:
        query = query.where(BuyingLine.warehouse_id == warehouse_id)
    return sum((p.quantity for p in db.scalars(query).all()), ZERO)


def validate_stock_return(db, row):
    if row.kind == "purchase-return":
        for l in row.lines:
            if stock_quantity(db, row.company, l.item_id, l.warehouse_id) < l.qty:
                fail("Insufficient received stock in the return warehouse", 409)


def validate_return_cancellation(db, row):
    target = {"purchase-return": "purchase-receipt", "debit-note": "purchase-invoice"}.get(row.kind)
    if not target:
        return
    for line in row.lines:
        for parent in ancestors(db, line):
            limited = parent.record.kind == "purchase-order" or target == "purchase-invoice" and parent.record.kind == "purchase-receipt"
            if limited and consumed(db, parent, target) + line.qty > parent.qty:
                fail("Cancel the replacement receipt / invoice first; this reversal would exceed the original order or receipt quantity", 409)


def freeze_names(db, row):
    supplier = db.get(BuyingRecord, row.data["supplier_id"]) if row.data.get("supplier_id") else None
    frozen = {"supplier": supplier.title if supplier else "", "items": {}}
    for line in row.lines:
        item = db.get(BuyingRecord, line.item_id)
        warehouse = db.get(BuyingRecord, line.warehouse_id) if line.warehouse_id else None
        frozen["items"][str(line.id)] = dict(name=item.title, code=item.data["item_code"],
            uom=item.data["uom"], warehouse=warehouse.title if warehouse else "")
    row.data = {**row.data, "_snapshot": frozen}


def convert(db, row, target, actor, company):
    if target not in NEXT.get(row.kind, []) or row.docstatus != 1 or row.state != "Open" or row.archived:
        fail("This purchasing conversion is not available")
    fields = {f["key"] for f in CATALOG[target]["fields"]}
    data = {k: v for k, v in row.data.items() if k in fields}
    data["date"] = date.today().isoformat()
    if "required_by" in fields:
        data["required_by"] = max(data.get("required_by", data["date"]), data["date"])
    if target == "supplier-quotation":
        data.pop("supplier_id", None)
        data["valid_upto"] = max(row.data.get("required_by", data["date"]), data["date"])
    if target == "purchase-invoice":
        data.update(bill_no="", bill_date=data["date"], due_date=data["date"])
    if target in {"purchase-return", "debit-note"}:
        data["remarks"] = ""
    new = BuyingRecord(company=company, kind=target, title=f'{CATALOG[target]["label"]} from {code(row)}',
        data=data, identity=str(uuid4()))
    for source in row.lines:
        item = db.get(BuyingRecord, source.item_id)
        if target == "purchase-receipt" and not item.data.get("is_stock_item"):
            continue
        if target in {"request-for-quotation", "supplier-quotation"}:
            qty = source.qty
        else:
            qty = source.qty - consumed(db, source, target)
            # A service order can be invoiced directly; already received stock is invoiced from receipts.
            if target == "purchase-invoice" and row.kind == "purchase-order" and item.data.get("is_stock_item") and settings(db).get("pr_required", True):
                continue
            if target == "purchase-order":
                for parent in ancestors(db, source):
                    if parent.record.kind == "material-request":
                        qty = min(qty, parent.qty - consumed(db, parent, target))
        if qty <= 0:
            continue
        new.lines.append(BuyingLine(position=len(new.lines), item_id=source.item_id,
            warehouse_id=source.warehouse_id, source_line_id=source.id, qty=qty,
            rate=source.rate, discount=source.discount, tax=source.tax, description=source.description))
    if not new.lines:
        fail("No eligible quantity remains. Invoice received stock from its receipt; invoice services from the order.", 409)
    db.add(new)
    event(db, new, actor, "Created linked draft")
    event(db, row, actor, "Created " + target)
    return new
