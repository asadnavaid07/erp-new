"""Shared form definitions. Only explicitly declared fields are accepted by the API."""


def field(key, label, type="text", required=False, **kwargs):
    return dict(key=key, label=label, type=type, required=required, **kwargs)


def spec(label, fields=(), transaction=False, **kwargs):
    return dict(label=label, fields=list(fields), transaction=transaction, **kwargs)


F = field
DATE = F("date", "Date", "date", True)
DUE = F("required_by", "Required by", "date", True)
SUPPLIER = F("supplier_id", "Supplier", "link", True, target="supplier")
CURRENCY = F("currency", "Currency", "select", True, options=["PKR", "USD", "EUR", "GBP", "AED", "SAR"])
COMMON = [DATE, DUE, CURRENCY, F("terms", "Terms and conditions", "textarea"), F("remarks", "Remarks", "textarea")]
CATALOG = {
    "supplier": spec("Suppliers", [
        F("supplier_type", "Supplier type", "select", True, options=["Company", "Individual", "Partnership"]),
        F("group_id", "Supplier group", "link", target="supplier-group"), F("country", "Country"),
        F("email", "Email", "email"), F("phone", "Phone"), F("tax_id", "Tax ID"),
        F("payment_terms", "Payment terms", "textarea"), F("disabled", "Disabled", "check")]),
    "supplier-group": spec("Supplier Groups", [F("parent_id", "Parent group", "link", target="supplier-group")]),
    "item-group": spec("Item Groups", [F("parent_id", "Parent group", "link", target="item-group")]),
    "warehouse": spec("Warehouses", [F("address", "Address", "textarea"), F("disabled", "Disabled", "check")]),
    "item": spec("Items", [F("item_code", "Item code", required=True),
        F("group_id", "Item group", "link", True, target="item-group"),
        F("uom", "Stock / purchase UOM", required=True), F("is_stock_item", "Stock item", "check"),
        F("purchase_enabled", "Allow purchasing", "check", default=True),
        F("default_rate", "Default buying rate", "number"), F("reorder_level", "Reorder level", "number"),
        F("description", "Description", "textarea"), F("disabled", "Disabled", "check")]),
    "price-list": spec("Price Lists", [CURRENCY, F("enabled", "Enabled for buying", "check", default=True)]),
    "item-price": spec("Item Prices", [F("item_id", "Item", "link", True, target="item"),
        F("price_list_id", "Price list", "link", True, target="price-list"),
        F("rate", "Buying rate", "number", True), F("valid_from", "Valid from", "date"),
        F("valid_upto", "Valid until", "date")]),
    "address": spec("Supplier Addresses", [SUPPLIER, F("address_line", "Street address", "textarea", True),
        F("city", "City", required=True), F("country", "Country", required=True), F("postal_code", "Postal code")]),
    "contact": spec("Supplier Contacts", [SUPPLIER, F("email", "Email", "email"), F("phone", "Phone"), F("designation", "Designation")]),
    "scorecard-criteria": spec("Scorecard Criteria", [F("weight", "Weight", "number", True), F("variable_id", "Default measured variable", "link", target="scorecard-variable"), F("description", "Description", "textarea")]),
    "scorecard-variable": spec("Scorecard Variables", [F("value", "Measured value", "number", True), F("description", "Description", "textarea")]),
    "scorecard-standing": spec("Scorecard Standings", [F("minimum", "Minimum score %", "number", True), F("maximum", "Maximum score %", "number", True)]),
    "supplier-scorecard": spec("Supplier Scorecards", [SUPPLIER, F("from_date", "From date", "date", True),
        F("to_date", "To date", "date", True), F("notes", "Assessment notes", "textarea")], scorecard=True),
    "material-request": spec("Material Requests", COMMON, True, prefix="MAT-MR"),
    "request-for-quotation": spec("Requests for Quotation", [*COMMON, F("supplier_ids", "Invited suppliers", "multilink", True, target="supplier")], True, prefix="PUR-RFQ"),
    "supplier-quotation": spec("Supplier Quotations", [SUPPLIER, *COMMON, F("valid_upto", "Valid until", "date", True), F("supplier_reference", "Supplier quotation reference")], True, prefix="PUR-SQTN"),
    "purchase-order": spec("Purchase Orders", [SUPPLIER, *COMMON, F("price_list_id", "Buying price list", "link", target="price-list")], True, prefix="PUR-ORD"),
    "purchase-receipt": spec("Purchase Receipts", [SUPPLIER, *COMMON, F("delivery_note", "Supplier delivery note")], True, prefix="MAT-PRE"),
    "purchase-invoice": spec("Purchase Invoices", [SUPPLIER, DATE, CURRENCY,
        F("bill_no", "Supplier invoice number", required=True), F("bill_date", "Supplier invoice date", "date", True),
        F("due_date", "Payment due date", "date", True), F("terms", "Payment terms", "textarea"), F("remarks", "Remarks", "textarea")], True, prefix="ACC-PINV"),
    "purchase-return": spec("Purchase Returns", [SUPPLIER, DATE, CURRENCY, F("remarks", "Reason for return", "textarea", True)], True, prefix="MAT-RET"),
    "debit-note": spec("Debit Notes", [SUPPLIER, DATE, CURRENCY, F("remarks", "Reason for debit note", "textarea", True)], True, prefix="ACC-DN"),
    "settings": spec("Buying Settings", [
        F("po_required", "Require purchase order for receipts and invoices", "check", default=True),
        F("pr_required", "Require receipt before invoicing stock items", "check", default=True),
        F("same_rate", "Enforce approved rate throughout purchase cycle", "check", default=True),
        F("default_currency", "Default currency", "select", True, options=CURRENCY["options"])], singleton=True),
}
# Each edge creates a linked draft. Final validation is repeated on submission.
NEXT = {
    "material-request": ["request-for-quotation", "purchase-order"],
    "request-for-quotation": ["supplier-quotation"],
    "supplier-quotation": ["purchase-order"],
    "purchase-order": ["purchase-receipt", "purchase-invoice"],
    "purchase-receipt": ["purchase-invoice", "purchase-return"],
    "purchase-invoice": ["debit-note"],
}
REPORTS = {
    "purchase-analytics": "Purchase Analytics",
    "purchase-order-analysis": "Purchase Order Analysis",
    "requested-items-to-order-and-receive": "Requested Items to Order and Receive",
    "items-to-be-requested": "Items to Be Requested",
    "item-wise-purchase-history": "Item-wise Purchase History",
    "purchase-receipt-trends": "Purchase Receipt Trends",
    "purchase-invoice-trends": "Purchase Invoice Trends",
    "purchase-order-trends": "Purchase Order Trends",
    "procurement-tracker": "Procurement Tracker",
    "supplier-quotation-comparison": "Supplier Quotation Comparison",
    "supplier-addresses-and-contacts": "Supplier Addresses and Contacts",
    "supplier-payables": "Supplier Payables",
    "stock-balance": "Buying Stock Balance",
}
