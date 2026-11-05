"""CRM field definitions shared by API validation and the CRM forms.

The existing ERPNext metadata supplies the vocabulary. This API implements CRM
records locally; it does not pretend to create ERPNext quotations or orders.
"""


def field(key, label, type="text", *, required=False, options=None, reference=None, advanced=False):
    return dict(key=key, label=label, type=type, required=required,
                options=options or [], reference=reference or [], advanced=advanced)


def spec(label, statuses, fields, *, party=None, default=None, singleton=False):
    return dict(label=label, statuses=statuses, fields=fields,
                party=party or [], default_status=default or statuses[0], singleton=singleton)


EMAIL = field("email", "Email address", "email")
PHONE = field("phone", "Phone")
NOTES = field("notes", "Notes", "textarea", advanced=True)
SOURCE = field("source", "Lead source", "lookup", reference=["lead-source"], advanced=True)
STAGES = ["Qualification", "Proposal", "Negotiation"]

CATALOG = {
    "lead": spec("Lead", ["Lead", "Open", "Replied", "Opportunity", "Quotation", "Lost Quotation", "Interested", "Converted", "Do Not Contact"], [
        EMAIL, PHONE, field("organization", "Organization"),
        field("qualification_status", "Qualification", "select", options=["Unqualified", "In Process", "Qualified"]),
        SOURCE, field("website", "Website", advanced=True), NOTES]),
    "opportunity": spec("Deal", ["Open", "Replied", "Quotation", "Converted", "Lost", "Closed"], [
        field("sales_stage", "Sales stage", "lookup", options=STAGES, reference=["sales-stage"]),
        field("amount", "Expected value", "money", required=True),
        field("currency", "Currency", "select", required=True, options=["PKR", "USD", "EUR", "GBP", "AED", "SAR"]),
        field("probability", "Probability (%)", "percent"),
        field("expected_closing", "Expected closing date", "date"),
        field("outcome", "Sales outcome", "select", options=["In progress", "Won", "Lost"]),
        field("lost_reason", "Loss / closure reason", "textarea"), SOURCE, NOTES], party=["lead", "customer", "prospect"]),
    "customer": spec("Customer", ["Active", "Disabled"], [
        field("customer_type", "Customer type", "select", required=True, options=["Company", "Individual", "Partnership"]),
        EMAIL, PHONE, field("website", "Website"), field("address", "Address", "textarea", advanced=True),
        field("customer_group", "Customer group", "lookup", reference=["customer-group"], advanced=True),
        field("territory", "Territory", "lookup", reference=["territory"], advanced=True), NOTES], party=["lead", "prospect"]),
    "contact": spec("Contact", ["Active", "Disabled"], [EMAIL, PHONE, field("job_title", "Job title"), NOTES], party=["customer", "lead", "prospect"]),
    "prospect": spec("Prospect", ["Active", "Inactive"], [EMAIL, PHONE, field("website", "Website"), NOTES]),
    "activity": spec("Activity", ["Open", "Completed", "Cancelled"], [
        field("activity_type", "Activity type", "select", required=True, options=["Follow-up", "Call", "Meeting", "Note", "Email log"]),
        field("scheduled_at", "Scheduled for", "datetime-local"),
        field("notes", "Details", "textarea")], party=["lead", "opportunity", "customer", "contact", "prospect", "service-request", "warranty-claim"]),
    "service-request": spec("Service request", ["Open", "Replied", "On Hold", "Resolved", "Closed"], [
        field("description", "Request details", "textarea", required=True),
        field("priority", "Priority", "select", options=["Low", "Medium", "High", "Urgent"]),
        field("category", "Category", "select", options=["Question", "Complaint", "Support", "Other"]),
        field("resolution", "Resolution", "textarea")], party=["customer"]),
    "appointment": spec("Appointment", ["Open", "Unverified", "Closed"], [
        field("email", "Customer email", "email", required=True), PHONE,
        field("scheduled_at", "Scheduled for", "datetime-local", required=True), NOTES], party=["lead", "customer", "prospect"]),
    "communication": spec("Communication log", ["Recorded"], [
        field("channel", "Channel", "select", required=True, options=["Email", "Phone", "SMS", "Meeting", "Other"]),
        field("direction", "Direction", "select", options=["Incoming", "Outgoing"]),
        field("message", "Message / summary", "textarea", required=True)], party=["lead", "opportunity", "customer", "service-request", "contact"]),
    "contract": spec("Contract", ["Draft", "Active", "Expired", "Cancelled"], [
        field("start_date", "Start date", "date"), field("end_date", "End date", "date"),
        field("terms", "Contract terms", "textarea", required=True)], party=["customer"]),
    "maintenance-schedule": spec("Maintenance schedule", ["Draft", "Submitted", "Cancelled"], [
        field("start_date", "Start date", "date", required=True), field("end_date", "End date", "date", required=True),
        field("items", "Items and planned visits", "maintenance-items", required=True), NOTES], party=["customer"]),
    "maintenance-visit": spec("Maintenance visit", ["Draft", "Submitted", "Cancelled"], [
        field("visit_date", "Visit date", "date", required=True),
        field("maintenance_type", "Maintenance type", "select", required=True, options=["Scheduled", "Unscheduled", "Breakdown"]),
        field("completion_status", "Completion", "select", required=True, options=["Partially Completed", "Fully Completed"]),
        field("item", "Item / equipment", required=True), field("serial_number", "Serial number"),
        field("work_done", "Work done", "textarea", required=True), field("feedback", "Customer feedback", "textarea", advanced=True)], party=["customer"]),
    "warranty-claim": spec("Warranty claim", ["Open", "Work In Progress", "Closed", "Cancelled"], [
        field("complaint_date", "Complaint date", "date", required=True),
        field("complaint", "Complaint", "textarea", required=True), field("item", "Item / equipment", required=True),
        field("serial_number", "Serial number"),
        field("coverage", "Warranty / AMC", "select", options=["Under Warranty", "Out of Warranty", "Under AMC", "Out of AMC"]),
        field("resolution", "Resolution", "textarea")], party=["customer"]),
    "campaign": spec("Campaign", ["Planned", "Active", "Completed", "Cancelled"], [
        field("start_date", "Start date", "date"), field("end_date", "End date", "date"), NOTES]),
    "email-campaign": spec("Email campaign plan", ["Draft"], [
        field("campaign", "Campaign", "lookup", reference=["campaign"], required=True),
        field("start_date", "Start date", "date", required=True),
        field("recipients", "Recipients", "textarea", required=True), NOTES]),
    "sms-center": spec("SMS draft", ["Draft"], [field("recipients", "Recipients", "textarea", required=True), field("message", "Message", "textarea", required=True)]),
    "sms-log": spec("SMS log", ["Recorded"], [PHONE, field("message", "Message", "textarea", required=True), field("external_reference", "Provider reference")]),
    "email-group": spec("Email group", ["Active", "Inactive"], [field("subscribers", "Subscriber emails (one per line)", "textarea"), NOTES]),
    "territory": spec("Territory", ["Active", "Inactive"], [NOTES]),
    "customer-group": spec("Customer group", ["Active", "Inactive"], [NOTES]),
    "sales-person": spec("Sales person", ["Active", "Inactive"], [EMAIL, PHONE, NOTES]),
    "sales-stage": spec("Sales stage", ["Active", "Inactive"], [field("probability", "Default probability (%)", "percent"), NOTES]),
    "lead-source": spec("Lead source", ["Active", "Inactive"], [NOTES]),
    "crm-settings": spec("CRM settings", ["Active"], [
        field("allow_duplicate_lead_emails", "Allow duplicate lead email addresses", "checkbox"),
        field("default_currency", "Default currency", "select", options=["PKR", "USD", "EUR", "GBP", "AED", "SAR"])], singleton=True),
    "sms-settings": spec("SMS settings", ["Active"], [field("sender_name", "Sender name"), NOTES], singleton=True),
}

CLOSED = {"Completed", "Cancelled", "Closed", "Resolved", "Lost", "Converted", "Do Not Contact", "Disabled", "Inactive", "Expired"}
TRANSACTIONAL = {"maintenance-schedule", "maintenance-visit"}
