from datetime import datetime
from typing import Any, Dict, Generic, List, Optional, TypeVar
from pydantic import BaseModel, ConfigDict, Field

T = TypeVar("T")


class ApiResponse(BaseModel, Generic[T]):
    success: bool = True
    data: Optional[T] = None
    message: Optional[str] = "Success"
    errors: Optional[List[str]] = None


# Settings Schemas
class ProcurementSettingsBase(BaseModel):
    company: str
    min_quotations_required: int = Field(default=3, ge=1)
    require_market_benchmark: bool = True
    approval_workflow_id: Optional[int] = None
    allow_emergency_procurement: bool = True
    allow_single_source: bool = True
    default_approval_sla_hours: int = Field(default=48, ge=1)
    doc_retention_years: int = Field(default=7, ge=6)
    is_active: bool = True


class ProcurementSettingsUpdate(BaseModel):
    min_quotations_required: Optional[int] = Field(default=None, ge=1)
    require_market_benchmark: Optional[bool] = None
    allow_emergency_procurement: Optional[bool] = None
    allow_single_source: Optional[bool] = None
    default_approval_sla_hours: Optional[int] = Field(default=None, ge=1)
    doc_retention_years: Optional[int] = Field(default=None, ge=6)
    is_active: Optional[bool] = None


class ProcurementSettingsResponse(ProcurementSettingsBase):
    id: int
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


# Category Schemas
class PurchaseCategoryBase(BaseModel):
    category_name: str
    category_code: str
    description: Optional[str] = None
    default_purchase_classification: str = "Standard"
    is_active: bool = True
    requires_asset_registration: bool = False
    requires_inventory_registration: bool = False
    requires_service_completion_certificate: bool = False


class PurchaseCategoryCreate(PurchaseCategoryBase):
    pass


class PurchaseCategoryResponse(PurchaseCategoryBase):
    id: int
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


# Phase 2: Vendor Due Diligence & Bank Verification Schemas
class BankVerificationBase(BaseModel):
    bank_name: str
    branch_name: Optional[str] = None
    account_number: str
    iban: str
    account_title: str
    verification_method: str = "Bank Letter / Cheque Copy"
    remarks: Optional[str] = None


class BankVerificationResponse(BankVerificationBase):
    id: int
    vendor_dd_id: int
    is_title_matched: bool
    verified_at: Optional[datetime] = None
    verified_by_user_id: Optional[int] = None

    model_config = ConfigDict(from_attributes=True)


class VendorDocumentBase(BaseModel):
    doc_type: str
    doc_reference: Optional[str] = None
    file_path: Optional[str] = None
    expiry_date: Optional[datetime] = None
    is_verified: bool = False
    verified_by: Optional[str] = None
    remarks: Optional[str] = None


class VendorDocumentResponse(VendorDocumentBase):
    id: int
    vendor_dd_id: int

    model_config = ConfigDict(from_attributes=True)


class VendorRegistrationRequest(BaseModel):
    supplier_name: str
    legal_business_name: str
    ntn: Optional[str] = None
    strn: Optional[str] = None
    registered_address: Optional[str] = None
    compliance_remarks: Optional[str] = None
    bank_name: str
    branch_name: Optional[str] = None
    account_number: str
    iban: str
    account_title: str


class VendorVerificationAction(BaseModel):
    action: str = Field(description="VERIFY, REJECT, or SUSPEND")
    officer_name: str = "Procurement Officer"
    officer_user_id: Optional[int] = None
    remarks: Optional[str] = None
    suspension_reason: Optional[str] = None


class VendorDueDiligenceResponse(BaseModel):
    id: int
    due_diligence_number: str
    supplier_id: Optional[int] = None
    supplier_name: str
    legal_business_name: str
    ntn: Optional[str] = None
    strn: Optional[str] = None
    registered_address: Optional[str] = None
    verification_status: str
    verification_date: Optional[datetime] = None
    verified_by_user_id: Optional[int] = None
    verified_by_name: Optional[str] = None
    annual_review_date: Optional[datetime] = None
    is_suspended: bool
    suspension_reason: Optional[str] = None
    compliance_remarks: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    bank_verifications: List[BankVerificationResponse] = []
    documents: List[VendorDocumentResponse] = []

    model_config = ConfigDict(from_attributes=True)


# ==============================================================
# PHASE 3: REQUISITIONS & ADMIN REVIEW SCHEMAS (Forms 1 & 2)
# ==============================================================

class RequisitionCreateRequest(BaseModel):
    company: str = "Al-Rahim Group of Companies"
    department: str
    requester_user_id: int
    requester_name: str
    department_head_id: Optional[int] = None
    # Mandatory Form 1 fields per SOP Clause 5.2
    item_description: str
    detailed_specifications: str
    quantity: float = Field(gt=0)
    unit_of_measure: str = "Nos"
    procurement_category: str = "Consumables"
    purchase_classification: str = Field(default="Consumable", description="Consumable, Asset, or Service")
    business_purpose: str = Field(min_length=5, description="Business purpose and genuine requirement")
    urgency: str = Field(default="Normal", description="Normal, Urgent, or Emergency")
    required_by_date: Optional[datetime] = None
    estimated_amount: Optional[float] = Field(default=0.0, ge=0, description="Estimated total cost in PKR (sourced by Procurement at Stage 3)")
    budget_reference: Optional[str] = Field(default="Standard Department Budget", description="Budget head to which cost will be charged")
    cost_center: Optional[str] = None
    is_draft: bool = False


class RequisitionResubmitRequest(BaseModel):
    detailed_specifications: str = Field(min_length=3, description="Updated technical specifications")
    business_purpose: Optional[str] = None
    resubmitted_by_name: Optional[str] = "Tariq Khan (Spinning Mill Staff)"
    resubmitted_by_user_id: Optional[int] = 1
    comments: Optional[str] = "Specifications updated and resubmitted for Stage 1 HOD verification."


class AdminReviewRequest(BaseModel):
    decision: str = Field(description="APPROVED, REJECTED, or RETURNED")
    demand_verified: bool = True
    administrative_justification: str = Field(min_length=3, description="Administrative justification per Form 2")
    officer_name: str = "Admin Officer"
    officer_user_id: Optional[int] = None
    remarks: Optional[str] = None


class ApprovalActionResponse(BaseModel):
    id: int
    action_number: str
    approval_file_id: int
    workflow_stage: str
    action_type: str
    action_by_user_id: int
    action_by_name: str
    approver_role: str
    action_timestamp: datetime
    previous_status: str
    new_status: str
    comments: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class ApprovalFileDocumentResponse(BaseModel):
    id: int
    doc_type: str
    doc_name: str
    file_url: Optional[str] = None
    uploaded_by: Optional[str] = None
    upload_date: datetime

    model_config = ConfigDict(from_attributes=True)


class RequisitionResponse(BaseModel):
    id: int
    file_number: str
    company: str
    department: str
    requester_user_id: int
    requester_name: str
    department_head_id: Optional[int] = None
    material_request_reference: Optional[str] = None
    procurement_category: str
    purchase_classification: str
    business_purpose: str
    estimated_amount: float
    currency: str
    cost_center: Optional[str] = None
    budget_reference: Optional[str] = None
    priority: str
    required_by_date: Optional[datetime] = None
    current_stage: str
    approval_status: str
    related_comparative_statement_id: Optional[int] = None
    related_rfq: Optional[str] = None
    remarks: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    actions: List[ApprovalActionResponse] = []
    documents: List[ApprovalFileDocumentResponse] = []

    model_config = ConfigDict(from_attributes=True)


# Audit Event Schemas
class AuditEventBase(BaseModel):
    company: str
    approval_file_id: Optional[int] = None
    reference_doctype: str
    reference_document: str
    event_type: str
    user_id: Optional[int] = None
    user_name: str
    user_role: str
    previous_state: Optional[dict] = None
    new_state: Optional[dict] = None
    remarks: Optional[str] = None
    related_action: Optional[str] = None


class AuditEventResponse(AuditEventBase):
    id: int
    event_number: str
    timestamp: datetime

    model_config = ConfigDict(from_attributes=True)


# Segregation of Duties Check Schema (Clause 4.1)
class SoDCheckRequest(BaseModel):
    requester_user_id: int
    approver_user_id: int
    payment_releaser_user_id: Optional[int] = None


class SoDCheckResponse(BaseModel):
    is_compliant: bool
    violations: List[str] = []
    message: str


# ==============================================================
# PHASE 4: APPROVAL ENGINE & DELEGATION SCHEMAS
# ==============================================================

class ApprovalStageActionRequest(BaseModel):
    action: str = Field(description="APPROVE, RETURN, or REJECT")
    action_by_user_id: int
    action_by_name: str
    approver_role: str
    comments: Optional[str] = None
    return_to_stage: Optional[str] = Field(default=None, description="Target stage when action is RETURN")
    delegation_reference: Optional[str] = None
    form3_checklist: Optional[dict] = None
    form4_cfo_data: Optional[dict] = None
    form5_exec_signatures: Optional[dict] = None
    form6_finance_commitment: Optional[dict] = None
    form7_admin_audit: Optional[dict] = None


class ApprovalDelegationCreate(BaseModel):
    original_approver_id: int
    delegate_user_id: int
    applicable_role: str
    company: str = "Al-Rahim Group of Companies"
    department: Optional[str] = None
    start_date: datetime
    end_date: datetime
    delegation_reason: str = Field(min_length=5, description="Official justification for delegation per Clause 8.3")
    restrictions: Optional[str] = None


class ApprovalDelegationResponse(BaseModel):
    id: int
    delegation_number: str
    original_approver_id: int
    delegate_user_id: int
    applicable_role: str
    company: str
    department: Optional[str] = None
    start_date: datetime
    end_date: datetime
    delegation_reason: str
    approval_status: str
    restrictions: Optional[str] = None
    is_active: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class WorkflowStageResponse(BaseModel):
    id: int
    workflow_id: int
    stage_name: str
    sequence: int
    approver_role: str
    is_required: bool
    return_destination_stage: Optional[str] = None
    sla_duration_hours: int
    is_active: bool

    model_config = ConfigDict(from_attributes=True)


class WorkflowResponse(BaseModel):
    id: int
    workflow_name: str
    company: str
    purchase_category: str
    document_type: str
    is_active: bool
    stages: List[WorkflowStageResponse] = []

    model_config = ConfigDict(from_attributes=True)


class VisualStepItem(BaseModel):
    sequence: int
    stage_name: str
    stage_group: str  # "FORWARD", "REVERSE", "FINAL"
    approver_role: str
    status: str       # "COMPLETED", "CURRENT", "PENDING", "RETURNED"
    action_by_name: Optional[str] = None
    action_timestamp: Optional[datetime] = None
    comments: Optional[str] = None


# ==============================================================
# PHASE 5: RFQ, COMPARATIVE STATEMENTS & EXCEPTIONS (Form 3)
# ==============================================================

class ComparativeStatementItemCreate(BaseModel):
    supplier_id: Optional[int] = None
    supplier_name: str
    supplier_quotation_reference: Optional[str] = None
    item_code: str = "ITEM-001"
    item_name: str
    unit_price: float = Field(gt=0, description="Unit price offered by supplier in PKR")
    quantity: float = Field(gt=0)
    total_amount: float = Field(ge=0)
    taxes: float = 0.0
    delivery_charges: float = 0.0
    warranty: Optional[str] = None
    payment_terms: Optional[str] = "Net 30"
    delivery_period_days: int = Field(default=7, ge=1)
    market_benchmark_diff: float = 0.0
    is_recommended: bool = False
    evaluation_remarks: Optional[str] = None
    quotation_document_url: Optional[str] = None
    quotation_document_name: Optional[str] = None


class ComparativeStatementItemResponse(ComparativeStatementItemCreate):
    id: int
    comparative_statement_id: int

    model_config = ConfigDict(from_attributes=True)


class ComparativeStatementCreate(BaseModel):
    approval_file_id: Optional[int] = None
    rfq_reference: Optional[str] = None
    material_request_reference: Optional[str] = None
    company: str = "Al-Rahim Group of Companies"
    department: Optional[str] = None
    prepared_by_user_id: int
    prepared_by_name: str
    market_benchmark_amount: float = Field(default=0.0, description="Reference benchmark market rate per unit or total")
    recommended_supplier_id: Optional[int] = None
    recommended_supplier_name: Optional[str] = None
    recommendation_justification: Optional[str] = None
    fewer_than_three_reason: Optional[str] = None
    items: List[ComparativeStatementItemCreate] = Field(min_length=1, description="Supplier quotation items evaluated")


class ComparativeStatementResponse(BaseModel):
    id: int
    statement_number: str
    approval_file_id: Optional[int] = None
    rfq_reference: Optional[str] = None
    material_request_reference: Optional[str] = None
    company: str
    department: Optional[str] = None
    prepared_by_user_id: int
    prepared_by_name: str
    preparation_date: datetime
    market_benchmark_amount: float
    recommended_supplier_id: Optional[int] = None
    recommended_supplier_name: Optional[str] = None
    recommendation_justification: Optional[str] = None
    fewer_than_three_reason: Optional[str] = None
    approval_status: str
    created_at: datetime
    updated_at: datetime
    items: List[ComparativeStatementItemResponse] = []

    model_config = ConfigDict(from_attributes=True)


class ProcurementExceptionCreate(BaseModel):
    exception_type: str = Field(description="Single Source, Emergency Procurement, Fewer than 3 Quotes, or Exceeds Budget")
    approval_file_id: Optional[int] = None
    company: str = "Al-Rahim Group of Companies"
    department: str
    requested_by_user_id: int
    requested_by_name: str
    justification: str = Field(min_length=10, description="Official justification for procurement exception")
    approving_authority_role: str = "GROUP_CEO"
    related_supplier_name: Optional[str] = None


class ProcurementExceptionAction(BaseModel):
    action: str = Field(description="APPROVE or REJECT")
    approving_user_id: int
    approving_user_name: str
    approving_role: str
    remarks: Optional[str] = None


class ProcurementExceptionResponse(BaseModel):
    id: int
    exception_number: str
    exception_type: str
    approval_file_id: Optional[int] = None
    company: str
    department: str
    requested_by_user_id: int
    requested_by_name: str
    justification: str
    approving_authority_role: str
    approving_authority_user_id: Optional[int] = None
    approving_authority_name: Optional[str] = None
    approval_date: Optional[datetime] = None
    exception_status: str
    related_supplier_name: Optional[str] = None
    related_purchase_order: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# ==============================================================
# PHASE 6: PURCHASE ORDER MANAGEMENT SCHEMAS
# ==============================================================

class PurchaseOrderItemSchema(BaseModel):
    item_code: str = "ITEM-001"
    description: str
    qty: float = Field(gt=0)
    rate: float = Field(gt=0)
    tax: float = 0.0
    discount: float = 0.0
    total_amount: float = Field(ge=0)


class PurchaseOrderCreateRequest(BaseModel):
    approval_file_id: Optional[int] = None
    comparative_statement_id: Optional[int] = None
    supplier_id: Optional[int] = None
    supplier_name: str
    company: str = "Al-Rahim Group of Companies"
    delivery_date: datetime
    delivery_warehouse: str = "Central Stores - Lahore Plant"
    payment_terms: str = "30 Days Credit"
    delivery_terms: str = "Free on Board (FOB) / Freight Included"
    billing_address: str = "Al-Rahim Group of Companies, 2nd floor, Amir Trade Centre, Shahrah-e-Qaideen, Block 2 P.E.C.H.S, Karachi"
    special_notes: Optional[str] = None
    officer_name: str = "Tariq Mahmood (Procurement Manager)"
    officer_user_id: int = 99
    items: List[PurchaseOrderItemSchema] = Field(min_length=1)


class PurchaseOrderResponse(BaseModel):
    id: int
    po_number: str
    company: str
    supplier_name: str
    supplier_id: Optional[int] = None
    approval_file_id: Optional[int] = None
    approval_file_number: Optional[str] = None
    comparative_statement_number: Optional[str] = None
    status: str
    total_amount: float
    tax_amount: float
    grand_total: float
    delivery_date: Optional[datetime] = None
    delivery_warehouse: Optional[str] = None
    payment_terms: Optional[str] = None
    delivery_terms: Optional[str] = None
    special_notes: Optional[str] = None
    created_at: datetime
    items: List[PurchaseOrderItemSchema] = []

    model_config = ConfigDict(from_attributes=True)


class PurchaseOrderActionRequest(BaseModel):
    action: str = Field(description="ISSUE, CANCEL, or AMEND")
    officer_name: str = "Tariq Mahmood"
    officer_user_id: int = 99
    comments: Optional[str] = None
    amendment_reason: Optional[str] = None


class GoodsReceiptItemSchema(BaseModel):
    item_code: str = "ITEM-001"
    description: str
    po_qty: float = Field(gt=0)
    received_qty: float = Field(ge=0)
    accepted_qty: float = Field(ge=0)
    rejected_qty: float = 0.0
    rejection_reason: Optional[str] = None
    rate: float = 0.0
    total_amount: float = 0.0


class GoodsReceiptCreateRequest(BaseModel):
    po_id: int
    po_number: str
    supplier_name: str
    company: str = "Al-Rahim Group of Companies"
    delivery_challan_number: str
    delivery_challan_date: datetime
    supplier_invoice_number: Optional[str] = None
    invoice_document_url: Optional[str] = None
    invoice_document_name: Optional[str] = None
    warehouse: str = "Central Stores - Lahore Plant"
    store_officer_name: str = "Hamid Raza (Store In-Charge)"
    store_officer_user_id: int = 5
    requesting_dept_inspector: str = "Engr. Salman (Quality / Tech)"
    requesting_dept_inspector_id: int = 12
    joint_inspection_passed: bool = True
    joint_inspection_notes: Optional[str] = "Physical inspection completed. Quantities and specs matched with Purchase Order."
    inspection_checklist: Optional[Dict[str, bool]] = {
        "packaging_intact": True,
        "specifications_verified": True,
        "quantity_count_accurate": True,
        "damage_free": True,
        "lab_test_approved": True
    }
    items: List[GoodsReceiptItemSchema] = Field(min_length=1)


class GoodsReceiptResponse(BaseModel):
    id: int
    grn_number: str
    po_id: int
    po_number: str
    supplier_name: str
    company: str
    delivery_challan_number: str
    delivery_challan_date: Optional[datetime] = None
    supplier_invoice_number: Optional[str] = None
    invoice_document_url: Optional[str] = None
    invoice_document_name: Optional[str] = None
    warehouse: str
    status: str
    joint_inspection_passed: bool
    store_officer_name: str
    requesting_dept_inspector: str
    joint_inspection_notes: Optional[str] = None
    inspection_checklist: Optional[Dict[str, bool]] = None
    created_at: datetime
    items: List[GoodsReceiptItemSchema] = []

    model_config = ConfigDict(from_attributes=True)


class ServiceCompletionCreateRequest(BaseModel):
    purchase_order_reference: str
    supplier_id: Optional[int] = None
    supplier_name: str
    company: str = "Al-Rahim Group of Companies"
    department: str = "Plant Operations & Weaving"
    service_description: str
    completion_date: datetime
    acceptance_status: str = "Certified Complete"
    confirmed_by_name: str = "M. Tariq (Department Head)"
    confirmed_by_user_id: Optional[int] = 1
    remarks: Optional[str] = "Service satisfactorily delivered in compliance with technical scope."
    supporting_documents: Optional[str] = None


class ServiceCompletionResponse(BaseModel):
    id: int
    certificate_number: str
    purchase_order_reference: str
    supplier_id: Optional[int] = None
    supplier_name: str
    company: str
    department: str
    service_description: str
    completion_date: datetime
    acceptance_status: str
    confirmed_by_name: str
    confirmation_date: Optional[datetime] = None
    remarks: Optional[str] = None
    supporting_documents: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# ==========================================
# PHASE 8: THREE-WAY MATCH & PAYMENTS
# ==========================================

class ThreeWayMatchItemSchema(BaseModel):
    item_code: str = "ITEM-001"
    po_qty: float = Field(ge=0)
    receipt_qty: float = Field(ge=0)
    invoice_qty: float = Field(ge=0)
    po_rate: float = Field(ge=0)
    invoice_rate: float = Field(ge=0)
    variance_amount: float = 0.0
    status: str = "Matched"

    model_config = ConfigDict(from_attributes=True)


class ThreeWayMatchCreateRequest(BaseModel):
    company: str = "Al-Rahim Group of Companies"
    supplier_name: str
    supplier_id: Optional[int] = None
    purchase_order_reference: str
    purchase_receipt_reference: Optional[str] = None
    purchase_invoice_reference: str
    service_completion_cert_id: Optional[int] = None
    invoice_amount: float = Field(gt=0)
    invoice_tax: float = 0.0
    tolerance_percentage: float = 0.0
    verified_by_name: str = "Tariq Mahmood (Finance Officer)"
    verified_by_user_id: int = 1
    discrepancy_reason: Optional[str] = None
    items: List[ThreeWayMatchItemSchema] = Field(min_length=1)


class ThreeWayMatchResponse(BaseModel):
    id: int
    match_number: str
    company: str
    supplier_name: str
    supplier_id: Optional[int] = None
    purchase_order_reference: str
    purchase_receipt_reference: Optional[str] = None
    purchase_invoice_reference: str
    service_completion_cert_id: Optional[int] = None
    match_status: str
    quantity_variance: float
    rate_variance: float
    tax_variance: float
    amount_variance: float
    discrepancy_reason: Optional[str] = None
    resolution_remarks: Optional[str] = None
    verified_by_name: Optional[str] = None
    verification_date: Optional[datetime] = None
    created_at: datetime
    items: List[ThreeWayMatchItemSchema] = []

    model_config = ConfigDict(from_attributes=True)


class PaymentReleaseRequest(BaseModel):
    match_id: int
    invoice_number: str
    po_number: str
    amount_to_pay: float = Field(gt=0)
    payment_mode: str = "Bank Wire / RTGS"
    paying_bank_account: str = "HBL Corporate A/C - 00427901844201"
    beneficiary_bank_title: str
    beneficiary_iban: str
    released_by_name: str = "Rashid Khan (CFO)"
    released_by_user_id: int = 2
    remarks: Optional[str] = "Authorized after compliant three-way match and bank title match verification."


class PaymentReleaseResponse(BaseModel):
    voucher_number: str
    status: str
    bank_title_matched: bool
    amount_paid: float
    invoice_number: str
    po_number: str
    beneficiary_title: str
    paying_bank_account: str
    released_at: datetime
    message: str

    model_config = ConfigDict(from_attributes=True)


# ==========================================
# PHASE 9: INVENTORY & ASSET INTEGRATION
# ==========================================

class StockLedgerEntryResponse(BaseModel):
    id: int
    posting_date: datetime
    item_code: str
    item_name: str
    warehouse_name: str
    voucher_type: str
    voucher_no: str
    actual_qty: float
    incoming_rate: float
    stock_value_difference: float
    qty_after_transaction: float
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class StockPostingRequest(BaseModel):
    voucher_no: str
    voucher_type: str = "Purchase Receipt"
    item_code: str
    item_name: str
    warehouse_id: int = 1
    warehouse_name: str = "Stores - ARG-LHR"
    qty: float = Field(gt=0)
    rate: float = Field(gt=0)


class AssetRegistrationRequest(BaseModel):
    po_reference: str
    grn_reference: Optional[str] = None
    asset_name: str
    asset_category: str = "Plant & Heavy Machinery"
    location: str = "Lahore Mill - Loom Unit 1"
    gross_purchase_amount: float = Field(gt=0)
    custodian: str = "Tariq Mahmood (Plant Manager)"
    depreciation_method: str = "Straight Line"
    total_number_of_depreciations: int = 5
    status: str = "Capitalized / In Use"


class AssetRegistrationResponse(BaseModel):
    id: int
    asset_code: str
    asset_name: str
    asset_category: str
    location: str
    gross_purchase_amount: float
    status: str
    custodian: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class LifecycleStageTrace(BaseModel):
    stage_number: int
    stage_name: str
    status: str
    completed_at: Optional[datetime] = None
    actor: Optional[str] = None
    reference_doc: Optional[str] = None
    sop_clause: Optional[str] = None
    details: Dict[str, Any] = {}


class ProcurementLifecycleDossier(BaseModel):
    requisition_id: int
    requisition_number: str
    title: str
    requesting_department: str
    estimated_total: float
    company: str
    current_status: str
    stages: List[LifecycleStageTrace]
    sod_passed: bool
    bank_title_matched: Optional[bool] = None
    quotes_count: int = 0
    three_way_match_status: Optional[str] = None
    payment_voucher_no: Optional[str] = None
    capital_asset_code: Optional[str] = None
    stock_voucher_no: Optional[str] = None
    audit_events_count: int = 0


class ComplianceSummaryResponse(BaseModel):
    total_requisitions: int
    approved_requisitions: int
    sod_violations_blocked: int
    bank_accounts_verified: int
    third_party_payments_blocked: int
    comparative_statements_evaluated: int
    three_way_matches_completed: int
    three_way_match_success_rate: float
    active_exceptions_count: int
    total_audit_events_logged: int
    compliance_score_percentage: float

