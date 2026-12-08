from datetime import datetime
from typing import List, Optional
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import relationship

from app.procurement.database import ProcurementBase


class Supplier(ProcurementBase):
    __tablename__ = "suppliers"
    __table_args__ = {"schema": "public"}

    id = Column(Integer, primary_key=True, index=True)
    company_id = Column(Integer, nullable=False, default=1)
    name = Column(String(140), nullable=False)
    supplier_group = Column(String(80), nullable=False, default="Local")
    currency = Column(String(10), nullable=False, default="PKR")
    default_payable_account_id = Column(Integer, nullable=True)
    tax_id = Column(String(50), nullable=True)
    payment_terms_id = Column(Integer, nullable=True)
    created_at = Column(DateTime(timezone=True), default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)


class ARGProcurementSettings(ProcurementBase):
    __tablename__ = "arg_procurement_settings"
    __table_args__ = {"schema": "procurement"}

    id = Column(Integer, primary_key=True, index=True)
    company = Column(String(200), nullable=False, default="Al-Rahim Group of Companies")
    min_quotations_required = Column(Integer, nullable=False, default=3)
    require_market_benchmark = Column(Boolean, nullable=False, default=True)
    approval_workflow_id = Column(Integer, nullable=True)
    allow_emergency_procurement = Column(Boolean, nullable=False, default=True)
    allow_single_source = Column(Boolean, nullable=False, default=True)
    default_approval_sla_hours = Column(Integer, nullable=False, default=48)
    doc_retention_years = Column(Integer, nullable=False, default=7)
    is_active = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime(timezone=True), default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)


class ARGPurchaseCategory(ProcurementBase):
    __tablename__ = "arg_purchase_categories"
    __table_args__ = {"schema": "procurement"}

    id = Column(Integer, primary_key=True, index=True)
    category_name = Column(String(100), unique=True, nullable=False)
    category_code = Column(String(30), unique=True, nullable=False)
    description = Column(Text, nullable=True)
    default_purchase_classification = Column(String(60), nullable=False, default="Standard")
    is_active = Column(Boolean, nullable=False, default=True)
    requires_asset_registration = Column(Boolean, nullable=False, default=False)
    requires_inventory_registration = Column(Boolean, nullable=False, default=False)
    requires_service_completion_certificate = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)


class ARGVendorDueDiligence(ProcurementBase):
    __tablename__ = "arg_vendor_due_diligence"
    __table_args__ = {"schema": "procurement"}

    id = Column(Integer, primary_key=True, index=True)
    due_diligence_number = Column(String(60), unique=True, nullable=False)
    supplier_id = Column(Integer, nullable=True)
    supplier_name = Column(String(200), nullable=False)
    legal_business_name = Column(String(200), nullable=False)
    ntn = Column(String(50), nullable=True)
    strn = Column(String(50), nullable=True)
    registered_address = Column(Text, nullable=True)
    verification_status = Column(String(40), nullable=False, default="Draft")
    verification_date = Column(DateTime(timezone=True), nullable=True)
    verified_by_user_id = Column(Integer, nullable=True)
    verified_by_name = Column(String(100), nullable=True)
    annual_review_date = Column(DateTime(timezone=True), nullable=True)
    is_suspended = Column(Boolean, nullable=False, default=False)
    suspension_reason = Column(Text, nullable=True)
    compliance_remarks = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    bank_verifications = relationship(
        "ARGVendorBankVerification",
        back_populates="vendor_dd",
        cascade="all, delete-orphan"
    )
    documents = relationship(
        "ARGVendorDocument",
        back_populates="vendor_dd",
        cascade="all, delete-orphan"
    )


class ARGVendorBankVerification(ProcurementBase):
    __tablename__ = "arg_vendor_bank_verifications"
    __table_args__ = {"schema": "procurement"}

    id = Column(Integer, primary_key=True, index=True)
    vendor_dd_id = Column(Integer, ForeignKey("procurement.arg_vendor_due_diligence.id", ondelete="CASCADE"), nullable=False)
    bank_name = Column(String(150), nullable=False)
    branch_name = Column(String(150), nullable=True)
    iban = Column(String(34), nullable=False)
    account_title = Column(String(200), nullable=False)
    account_number = Column(String(50), nullable=False)
    is_title_matched = Column(Boolean, nullable=False, default=True)
    verification_method = Column(String(100), nullable=False, default="Bank Letter / Cheque Copy")
    verified_at = Column(DateTime(timezone=True), nullable=True)
    verified_by_user_id = Column(Integer, nullable=True)
    remarks = Column(Text, nullable=True)

    vendor_dd = relationship("ARGVendorDueDiligence", back_populates="bank_verifications")


class ARGVendorDocument(ProcurementBase):
    __tablename__ = "arg_vendor_documents"
    __table_args__ = {"schema": "procurement"}

    id = Column(Integer, primary_key=True, index=True)
    vendor_dd_id = Column(Integer, ForeignKey("procurement.arg_vendor_due_diligence.id", ondelete="CASCADE"), nullable=False)
    doc_type = Column(String(100), nullable=False)
    doc_reference = Column(String(100), nullable=True)
    file_path = Column(String(500), nullable=True)
    expiry_date = Column(DateTime(timezone=True), nullable=True)
    is_verified = Column(Boolean, nullable=False, default=False)
    verified_by = Column(String(100), nullable=True)
    remarks = Column(Text, nullable=True)

    vendor_dd = relationship("ARGVendorDueDiligence", back_populates="documents")


class ARGProcurementAuditEvent(ProcurementBase):
    __tablename__ = "arg_procurement_audit_events"
    __table_args__ = {"schema": "procurement"}

    id = Column(Integer, primary_key=True, index=True)
    event_number = Column(String(60), unique=True, nullable=False)
    company = Column(String(200), nullable=False)
    approval_file_id = Column(Integer, nullable=True)
    reference_doctype = Column(String(100), nullable=False)
    reference_document = Column(String(100), nullable=False)
    event_type = Column(String(60), nullable=False)
    user_id = Column(Integer, nullable=True)
    user_name = Column(String(100), nullable=False)
    user_role = Column(String(60), nullable=False)
    timestamp = Column(DateTime(timezone=True), default=datetime.utcnow, nullable=False)
    previous_state = Column(JSONB, nullable=True)
    new_state = Column(JSONB, nullable=True)
    remarks = Column(Text, nullable=True)
    related_action = Column(String(100), nullable=True)


# ==============================================================
# PHASE 3: PURCHASE REQUISITIONS & APPROVAL FILES (Forms 1 & 2)
# ==============================================================

class ARGApprovalFile(ProcurementBase):
    __tablename__ = "arg_approval_files"
    __table_args__ = {"schema": "procurement"}

    id = Column(Integer, primary_key=True, index=True)
    file_number = Column(String(60), unique=True, nullable=False)
    company = Column(String(200), nullable=False, default="Al-Rahim Group of Companies")
    department = Column(String(100), nullable=False)
    requester_user_id = Column(Integer, nullable=False)
    requester_name = Column(String(100), nullable=False)
    department_head_id = Column(Integer, nullable=True)
    material_request_reference = Column(String(100), nullable=True)
    procurement_category = Column(String(100), nullable=False)
    purchase_classification = Column(String(60), nullable=False, default="Standard")
    business_purpose = Column(Text, nullable=False)
    estimated_amount = Column(Numeric(18, 2), nullable=False, default=0.00)
    currency = Column(String(10), nullable=False, default="PKR")
    cost_center = Column(String(100), nullable=True)
    budget_reference = Column(String(100), nullable=True)
    priority = Column(String(20), nullable=False, default="Normal")
    required_by_date = Column(DateTime(timezone=True), nullable=True)
    current_stage = Column(String(100), nullable=False, default="Stage 1: Demand Raised")
    assigned_approver_id = Column(Integer, nullable=True)
    workflow_id = Column(Integer, nullable=True)
    approval_status = Column(String(40), nullable=False, default="Draft")
    final_approval_date = Column(DateTime(timezone=True), nullable=True)
    related_rfq = Column(String(100), nullable=True)
    related_comparative_statement_id = Column(Integer, nullable=True)
    related_purchase_order = Column(String(100), nullable=True)
    related_purchase_invoice = Column(String(100), nullable=True)
    related_purchase_receipt = Column(String(100), nullable=True)
    exception_reference = Column(String(100), nullable=True)
    remarks = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    actions = relationship(
        "ARGApprovalAction",
        back_populates="approval_file",
        cascade="all, delete-orphan",
        order_by="ARGApprovalAction.id.asc()"
    )
    documents = relationship(
        "ARGApprovalFileDocument",
        back_populates="approval_file",
        cascade="all, delete-orphan"
    )


class ARGApprovalAction(ProcurementBase):
    __tablename__ = "arg_approval_actions"
    __table_args__ = {"schema": "procurement"}

    id = Column(Integer, primary_key=True, index=True)
    action_number = Column(String(60), unique=True, nullable=False)
    approval_file_id = Column(Integer, ForeignKey("procurement.arg_approval_files.id", ondelete="CASCADE"), nullable=False)
    workflow_stage = Column(String(100), nullable=False)
    action_type = Column(String(40), nullable=False)
    action_by_user_id = Column(Integer, nullable=False)
    action_by_name = Column(String(100), nullable=False)
    approver_role = Column(String(60), nullable=False)
    action_timestamp = Column(DateTime(timezone=True), default=datetime.utcnow, nullable=False)
    previous_status = Column(String(40), nullable=False)
    new_status = Column(String(40), nullable=False)
    comments = Column(Text, nullable=True)
    delegation_reference = Column(String(100), nullable=True)
    related_document = Column(String(200), nullable=True)

    approval_file = relationship("ARGApprovalFile", back_populates="actions")


class ARGApprovalFileDocument(ProcurementBase):
    __tablename__ = "arg_approval_file_documents"
    __table_args__ = {"schema": "procurement"}

    id = Column(Integer, primary_key=True, index=True)
    approval_file_id = Column(Integer, ForeignKey("procurement.arg_approval_files.id", ondelete="CASCADE"), nullable=False)
    doc_type = Column(String(100), nullable=False)
    doc_name = Column(String(200), nullable=False)
    file_url = Column(String(500), nullable=True)
    uploaded_by = Column(String(100), nullable=True)
    upload_date = Column(DateTime(timezone=True), default=datetime.utcnow, nullable=False)

    approval_file = relationship("ARGApprovalFile", back_populates="documents")


class ARGApprovalWorkflow(ProcurementBase):
    __tablename__ = "arg_approval_workflows"
    __table_args__ = {"schema": "procurement"}

    id = Column(Integer, primary_key=True, index=True)
    workflow_name = Column(String(200), nullable=False)
    company = Column(String(200), nullable=False)
    purchase_category = Column(String(100), nullable=False)
    document_type = Column(String(100), nullable=False, default="ARG Approval File")
    is_active = Column(Boolean, nullable=False, default=True)
    effective_from = Column(DateTime(timezone=True), default=datetime.utcnow, nullable=False)
    effective_until = Column(DateTime(timezone=True), nullable=True)
    description = Column(Text, nullable=True)
    version = Column(Integer, nullable=False, default=1)
    created_at = Column(DateTime(timezone=True), default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    stages = relationship("ARGApprovalWorkflowStage", back_populates="workflow", cascade="all, delete-orphan", order_by="ARGApprovalWorkflowStage.sequence.asc()")


class ARGApprovalWorkflowStage(ProcurementBase):
    __tablename__ = "arg_approval_workflow_stages"
    __table_args__ = {"schema": "procurement"}

    id = Column(Integer, primary_key=True, index=True)
    workflow_id = Column(Integer, ForeignKey("procurement.arg_approval_workflows.id", ondelete="CASCADE"), nullable=False)
    stage_name = Column(String(150), nullable=False)
    sequence = Column(Integer, nullable=False)
    approver_role = Column(String(100), nullable=False)
    specific_approver_id = Column(Integer, nullable=True)
    is_required = Column(Boolean, nullable=False, default=True)
    is_parallel = Column(Boolean, nullable=False, default=False)
    return_destination_stage = Column(String(150), nullable=True)
    sla_duration_hours = Column(Integer, nullable=False, default=24)
    escalation_role = Column(String(100), nullable=True)
    is_active = Column(Boolean, nullable=False, default=True)

    workflow = relationship("ARGApprovalWorkflow", back_populates="stages")


class ARGApprovalDelegation(ProcurementBase):
    __tablename__ = "arg_approval_delegations"
    __table_args__ = {"schema": "procurement"}

    id = Column(Integer, primary_key=True, index=True)
    delegation_number = Column(String(60), unique=True, nullable=False)
    original_approver_id = Column(Integer, nullable=False)
    delegate_user_id = Column(Integer, nullable=False)
    applicable_role = Column(String(100), nullable=False)
    company = Column(String(200), nullable=False, default="Al-Rahim Group of Companies")
    department = Column(String(100), nullable=True)
    workflow_id = Column(Integer, nullable=True)
    start_date = Column(DateTime(timezone=True), nullable=False)
    end_date = Column(DateTime(timezone=True), nullable=False)
    delegation_reason = Column(Text, nullable=False)
    approval_status = Column(String(40), nullable=False, default="Approved")
    approved_by_user_id = Column(Integer, nullable=True)
    restrictions = Column(Text, nullable=True)
    is_active = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime(timezone=True), default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)


class ARGApprovalAuthorityRule(ProcurementBase):
    __tablename__ = "arg_approval_authority_rules"
    __table_args__ = {"schema": "procurement"}

    id = Column(Integer, primary_key=True, index=True)
    workflow_id = Column(Integer, nullable=False)
    authority_role = Column(String(100), nullable=False)
    min_amount = Column(Numeric(18, 2), nullable=False, default=0.00)
    max_amount = Column(Numeric(18, 2), nullable=True)
    required_signatures = Column(Integer, nullable=False, default=1)
    company_scope = Column(String(200), nullable=True)
    category_scope = Column(String(100), nullable=True)
    effective_from = Column(DateTime(timezone=True), nullable=True)
    effective_until = Column(DateTime(timezone=True), nullable=True)
    approval_limit_status = Column(String(60), nullable=False, default="Approved")


# ==============================================================
# PHASE 5: RFQ, COMPARATIVE STATEMENTS & EXCEPTIONS (Form 3)
# ==============================================================

class ARGComparativeStatement(ProcurementBase):
    __tablename__ = "arg_comparative_statements"
    __table_args__ = {"schema": "procurement"}

    id = Column(Integer, primary_key=True, index=True)
    statement_number = Column(String(60), unique=True, nullable=False)
    approval_file_id = Column(Integer, ForeignKey("procurement.arg_approval_files.id", ondelete="SET NULL"), nullable=True)
    material_request_reference = Column(String(100), nullable=True)
    rfq_reference = Column(String(100), nullable=True)
    company = Column(String(200), nullable=False, default="Al-Rahim Group of Companies")
    department = Column(String(100), nullable=True)
    prepared_by_user_id = Column(Integer, nullable=False)
    prepared_by_name = Column(String(100), nullable=False)
    preparation_date = Column(DateTime(timezone=True), default=datetime.utcnow, nullable=False)
    market_benchmark_amount = Column(Numeric(18, 2), nullable=False, default=0.00)
    recommended_supplier_id = Column(Integer, nullable=True)
    recommended_supplier_name = Column(String(200), nullable=True)
    recommendation_justification = Column(Text, nullable=True)
    fewer_than_three_reason = Column(Text, nullable=True)
    approval_status = Column(String(40), nullable=False, default="Draft")
    created_at = Column(DateTime(timezone=True), default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    items = relationship(
        "ARGComparativeStatementItem",
        back_populates="comparative_statement",
        cascade="all, delete-orphan",
        order_by="ARGComparativeStatementItem.id.asc()"
    )


class ARGComparativeStatementItem(ProcurementBase):
    __tablename__ = "arg_comparative_statement_items"
    __table_args__ = {"schema": "procurement"}

    id = Column(Integer, primary_key=True, index=True)
    comparative_statement_id = Column(Integer, ForeignKey("procurement.arg_comparative_statements.id", ondelete="CASCADE"), nullable=False)
    supplier_id = Column(Integer, nullable=True)
    supplier_name = Column(String(200), nullable=False)
    supplier_quotation_reference = Column(String(100), nullable=True)
    item_code = Column(String(100), nullable=False)
    item_name = Column(String(200), nullable=False)
    unit_price = Column(Numeric(18, 2), nullable=False)
    quantity = Column(Numeric(18, 2), nullable=False)
    total_amount = Column(Numeric(18, 2), nullable=False)
    taxes = Column(Numeric(18, 2), nullable=False, default=0.00)
    delivery_charges = Column(Numeric(18, 2), nullable=False, default=0.00)
    warranty = Column(String(100), nullable=True)
    payment_terms = Column(String(100), nullable=True)
    delivery_period_days = Column(Integer, nullable=False, default=7)
    market_benchmark_diff = Column(Numeric(18, 2), nullable=False, default=0.00)
    is_recommended = Column(Boolean, nullable=False, default=False)
    evaluation_remarks = Column(Text, nullable=True)
    quotation_document_url = Column(Text, nullable=True)
    quotation_document_name = Column(String(255), nullable=True)

    comparative_statement = relationship("ARGComparativeStatement", back_populates="items")


class ARGProcurementException(ProcurementBase):
    __tablename__ = "arg_procurement_exceptions"
    __table_args__ = {"schema": "procurement"}

    id = Column(Integer, primary_key=True, index=True)
    exception_number = Column(String(60), unique=True, nullable=False)
    exception_type = Column(String(60), nullable=False)
    approval_file_id = Column(Integer, nullable=True)
    company = Column(String(200), nullable=False, default="Al-Rahim Group of Companies")
    department = Column(String(100), nullable=False)
    requested_by_user_id = Column(Integer, nullable=False)
    requested_by_name = Column(String(100), nullable=False)
    justification = Column(Text, nullable=False)
    approving_authority_role = Column(String(60), nullable=False, default="GROUP_CEO")
    approving_authority_user_id = Column(Integer, nullable=True)
    approving_authority_name = Column(String(100), nullable=True)
    approval_date = Column(DateTime(timezone=True), nullable=True)
    exception_status = Column(String(40), nullable=False, default="Pending")
    related_supplier_name = Column(String(200), nullable=True)
    related_purchase_order = Column(String(100), nullable=True)
    created_at = Column(DateTime(timezone=True), default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    documents = relationship(
        "ARGProcurementExceptionDocument",
        back_populates="exception",
        cascade="all, delete-orphan"
    )


class ARGProcurementExceptionDocument(ProcurementBase):
    __tablename__ = "arg_procurement_exception_documents"
    __table_args__ = {"schema": "procurement"}

    id = Column(Integer, primary_key=True, index=True)
    exception_id = Column(Integer, ForeignKey("procurement.arg_procurement_exceptions.id", ondelete="CASCADE"), nullable=False)
    document_name = Column(String(200), nullable=False)
    file_path = Column(String(500), nullable=False)
    uploaded_at = Column(DateTime(timezone=True), default=datetime.utcnow, nullable=False)

    exception = relationship("ARGProcurementException", back_populates="documents")


class ARGServiceCompletionCertificate(ProcurementBase):
    __tablename__ = "arg_service_completion_certificates"
    __table_args__ = {"schema": "procurement"}

    id = Column(Integer, primary_key=True, index=True)
    certificate_number = Column(String(60), unique=True, nullable=False)
    purchase_order_reference = Column(String(100), nullable=False)
    supplier_id = Column(Integer, nullable=True)
    supplier_name = Column(String(200), nullable=False)
    company = Column(String(200), nullable=False, default="Al-Rahim Group of Companies")
    department = Column(String(100), nullable=False)
    service_description = Column(Text, nullable=False)
    completion_date = Column(DateTime, nullable=False)
    acceptance_status = Column(String(40), nullable=False, default="Certified Complete")
    confirmed_by_user_id = Column(Integer, nullable=True)
    confirmed_by_name = Column(String(100), nullable=False)
    confirmation_date = Column(DateTime, default=datetime.utcnow)
    remarks = Column(Text, nullable=True)
    supporting_documents = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)


class ARGThreeWayMatch(ProcurementBase):
    __tablename__ = "arg_three_way_matches"
    __table_args__ = {"schema": "procurement"}

    id = Column(Integer, primary_key=True, index=True)
    match_number = Column(String(60), unique=True, nullable=False)
    company = Column(String(200), nullable=False, default="Al-Rahim Group of Companies")
    supplier_id = Column(Integer, nullable=True)
    supplier_name = Column(String(200), nullable=False)
    purchase_order_reference = Column(String(100), nullable=False)
    purchase_receipt_reference = Column(String(100), nullable=True)
    purchase_invoice_reference = Column(String(100), nullable=False)
    service_completion_cert_id = Column(Integer, nullable=True)
    match_status = Column(String(40), nullable=False, default="Pending")
    quantity_variance = Column(Numeric(18, 4), default=0.0)
    rate_variance = Column(Numeric(18, 4), default=0.0)
    tax_variance = Column(Numeric(18, 2), default=0.0)
    amount_variance = Column(Numeric(18, 2), default=0.0)
    discrepancy_reason = Column(Text, nullable=True)
    resolution_remarks = Column(Text, nullable=True)
    verified_by_user_id = Column(Integer, nullable=True)
    verified_by_name = Column(String(100), nullable=True)
    verification_date = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    items = relationship(
        "ARGThreeWayMatchItem",
        back_populates="three_way_match",
        cascade="all, delete-orphan"
    )


class ARGThreeWayMatchItem(ProcurementBase):
    __tablename__ = "arg_three_way_match_items"
    __table_args__ = {"schema": "procurement"}

    id = Column(Integer, primary_key=True, index=True)
    three_way_match_id = Column(Integer, ForeignKey("procurement.arg_three_way_matches.id", ondelete="CASCADE"), nullable=False)
    item_code = Column(String(100), nullable=False)
    po_qty = Column(Numeric(18, 4), nullable=False, default=0.0)
    receipt_qty = Column(Numeric(18, 4), nullable=False, default=0.0)
    invoice_qty = Column(Numeric(18, 4), nullable=False, default=0.0)
    po_rate = Column(Numeric(18, 4), nullable=False, default=0.0)
    invoice_rate = Column(Numeric(18, 4), nullable=False, default=0.0)
    variance_amount = Column(Numeric(18, 2), nullable=False, default=0.0)
    status = Column(String(40), nullable=False, default="Matched")

    three_way_match = relationship("ARGThreeWayMatch", back_populates="items")




