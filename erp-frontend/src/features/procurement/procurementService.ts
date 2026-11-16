export interface ProcurementSettings {
  id: number;
  company: string;
  min_quotations_required: number;
  require_market_benchmark: boolean;
  approval_workflow_id: number | null;
  allow_emergency_procurement: boolean;
  allow_single_source: boolean;
  default_approval_sla_hours: number;
  doc_retention_years: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface PurchaseCategory {
  id: number;
  category_name: string;
  category_code: string;
  description: string | null;
  default_purchase_classification: string;
  is_active: boolean;
  requires_asset_registration: boolean;
  requires_inventory_registration: boolean;
  requires_service_completion_certificate: boolean;
  created_at: string;
  updated_at: string;
}

export interface BankVerificationItem {
  id: number;
  bank_name: string;
  branch_name: string | null;
  account_number: string;
  iban: string;
  account_title: string;
  is_title_matched: boolean;
  verification_method: string;
  remarks: string | null;
}

export interface VendorDocumentItem {
  id: number;
  doc_type: string;
  doc_reference: string | null;
  is_verified: boolean;
  remarks: string | null;
}

export interface VendorDueDiligenceItem {
  id: number;
  due_diligence_number: string;
  supplier_id: number | null;
  supplier_name: string;
  legal_business_name: string;
  ntn: string | null;
  strn: string | null;
  registered_address: string | null;
  verification_status: string;
  verification_date: string | null;
  verified_by_name: string | null;
  annual_review_date: string | null;
  is_suspended: boolean;
  suspension_reason: string | null;
  compliance_remarks: string | null;
  created_at: string;
  bank_verifications: BankVerificationItem[];
  documents: VendorDocumentItem[];
}

export interface VendorRegistrationPayload {
  supplier_name: string;
  legal_business_name: string;
  ntn?: string;
  strn?: string;
  registered_address?: string;
  compliance_remarks?: string;
  bank_name: string;
  branch_name?: string;
  account_number: string;
  iban: string;
  account_title: string;
}

export interface RoleMatrixItem {
  role: string;
  description: string;
  can_create_requisition: boolean;
  can_approve_requisition: boolean;
  can_verify_vendor: boolean;
  can_issue_po: boolean;
  can_release_payment: boolean;
  sop_clauses: string[];
}

export interface AuditEventItem {
  id: number;
  event_number: string;
  company: string;
  reference_doctype: string;
  reference_document: string;
  event_type: string;
  user_name: string;
  user_role: string;
  timestamp: string;
  remarks: string | null;
}

// Phase 3 Requisition Interfaces
export interface ApprovalActionItem {
  id: number;
  action_number: string;
  workflow_stage: string;
  action_type: string;
  action_by_name: string;
  approver_role: string;
  action_timestamp: string;
  previous_status: string;
  new_status: string;
  comments: string | null;
}

export interface ApprovalFileDocumentItem {
  id: number;
  doc_type: string;
  doc_name: string;
  file_url: string | null;
  uploaded_by: string | null;
  upload_date: string;
}

export interface RequisitionItem {
  id: number;
  file_number: string;
  company: string;
  department: string;
  requester_user_id: number;
  requester_name: string;
  department_head_id: number | null;
  material_request_reference: string | null;
  procurement_category: string;
  purchase_classification: string;
  business_purpose: string;
  estimated_amount: number;
  currency: string;
  cost_center: string | null;
  budget_reference: string | null;
  priority: string;
  required_by_date: string | null;
  current_stage: string;
  approval_status: string;
  remarks: string | null;
  created_at: string;
  updated_at: string;
  actions: ApprovalActionItem[];
  documents: ApprovalFileDocumentItem[];
  related_comparative_statement_id?: number | null;
  related_rfq?: string | null;
}

export interface RequisitionCreatePayload {
  company?: string;
  department: string;
  requester_user_id: number;
  requester_name: string;
  item_description: string;
  detailed_specifications: string;
  quantity: number;
  unit_of_measure: string;
  procurement_category: string;
  purchase_classification: string;
  business_purpose: string;
  urgency: string;
  required_by_date?: string;
  estimated_amount: number;
  budget_reference: string;
  cost_center?: string;
  is_draft?: boolean;
}

export interface AdminReviewPayload {
  decision: 'APPROVED' | 'REJECTED' | 'RETURNED';
  demand_verified: boolean;
  administrative_justification: string;
  officer_name?: string;
  remarks?: string;
}

export interface RequisitionResubmitPayload {
  detailed_specifications: string;
  business_purpose?: string;
  comments?: string;
  resubmitted_by_name?: string;
  resubmitted_by_user_id?: number;
}

// Phase 4 Approval Engine & Delegation Interfaces
export interface ApprovalActionPayload {
  action: 'APPROVE' | 'RETURN' | 'REJECT';
  action_by_user_id: number;
  action_by_name: string;
  approver_role: string;
  comments?: string;
  return_to_stage?: string;
  delegation_reference?: string;
  form3_checklist?: Record<string, any>;
  form4_cfo_data?: Record<string, any>;
  form5_exec_signatures?: Record<string, any>;
  form6_finance_commitment?: Record<string, any>;
  form7_admin_audit?: Record<string, any>;
}

export interface DelegationItem {
  id: number;
  delegation_number: string;
  original_approver_id: number;
  delegate_user_id: number;
  applicable_role: string;
  company: string;
  department?: string;
  start_date: string;
  end_date: string;
  delegation_reason: string;
  approval_status: string;
  restrictions?: string;
  is_active: boolean;
  created_at: string;
}

export interface DelegationCreatePayload {
  original_approver_id: number;
  delegate_user_id: number;
  applicable_role: string;
  company?: string;
  department?: string;
  start_date: string;
  end_date: string;
  delegation_reason: string;
  restrictions?: string;
}

export interface VisualWorkflowStep {
  sequence: number;
  stage_name: string;
  stage_group: 'FORWARD' | 'REVERSE' | 'FINAL';
  approver_role: string;
  status: 'COMPLETED' | 'CURRENT' | 'PENDING' | 'RETURNED' | 'REJECTED';
  action_by_name?: string;
  action_timestamp?: string;
  comments?: string;
}

export interface WorkflowStageItem {
  id: number;
  workflow_id: number;
  stage_name: string;
  sequence: number;
  approver_role: string;
  is_required: boolean;
  return_destination_stage?: string;
  sla_duration_hours: number;
  is_active: boolean;
}

export interface WorkflowItem {
  id: number;
  workflow_name: string;
  company: string;
  purchase_category: string;
  document_type: string;
  is_active: boolean;
  stages: WorkflowStageItem[];
}

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message: string;
  errors?: string[];
}

import { API_BASE as BACKEND_BASE } from '../../services/api';
const API_BASE = `${BACKEND_BASE}/api/procurement`;

export async function fetchProcurementSettings(): Promise<ProcurementSettings | null> {
  try {
    const res = await fetch(`${API_BASE}/settings`);
    if (!res.ok) throw new Error('Failed to fetch settings');
    const json: ApiResponse<ProcurementSettings> = await res.json();
    return json.data;
  } catch (err) {
    console.error('Error fetching procurement settings:', err);
    return null;
  }
}

export async function updateProcurementSettings(payload: Partial<ProcurementSettings>): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE}/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    return res.ok;
  } catch (err) {
    console.error('Error updating procurement settings:', err);
    return false;
  }
}

export async function fetchPurchaseCategories(): Promise<PurchaseCategory[]> {
  try {
    const res = await fetch(`${API_BASE}/categories`);
    if (!res.ok) throw new Error('Failed to fetch categories');
    const json: ApiResponse<PurchaseCategory[]> = await res.json();
    return json.data || [];
  } catch (err) {
    console.error('Error fetching purchase categories:', err);
    return [];
  }
}

export async function fetchRolesMatrix(): Promise<RoleMatrixItem[]> {
  try {
    const res = await fetch(`${API_BASE}/roles-matrix`);
    if (!res.ok) throw new Error('Failed to fetch roles matrix');
    const json: ApiResponse<RoleMatrixItem[]> = await res.json();
    return json.data || [];
  } catch (err) {
    console.error('Error fetching roles matrix:', err);
    return [];
  }
}

export async function fetchAuditEvents(): Promise<AuditEventItem[]> {
  try {
    const res = await fetch(`${API_BASE}/audit-events`);
    if (!res.ok) throw new Error('Failed to fetch audit events');
    const json: ApiResponse<AuditEventItem[]> = await res.json();
    return json.data || [];
  } catch (err) {
    console.error('Error fetching audit events:', err);
    return [];
  }
}

export async function fetchVendors(statusFilter?: string): Promise<VendorDueDiligenceItem[]> {
  try {
    const url = statusFilter
      ? `${API_BASE}/vendors?status_filter=${encodeURIComponent(statusFilter)}`
      : `${API_BASE}/vendors`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Failed to fetch vendors');
    const json: ApiResponse<VendorDueDiligenceItem[]> = await res.json();
    return json.data || [];
  } catch (err) {
    console.error('Error fetching vendors:', err);
    return [];
  }
}

export async function registerVendor(payload: VendorRegistrationPayload): Promise<{ success: boolean; data?: VendorDueDiligenceItem; error?: string }> {
  try {
    const res = await fetch(`${API_BASE}/vendors`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const json = await res.json();
    if (!res.ok) {
      return { success: false, error: json.detail || json.message || 'Registration failed' };
    }
    return { success: true, data: json.data };
  } catch (err: any) {
    return { success: false, error: err.message || 'Network error' };
  }
}

export async function verifyVendor(
  vendorId: number,
  action: 'VERIFY' | 'SUSPEND' | 'REJECT',
  remarks?: string,
  suspensionReason?: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const res = await fetch(`${API_BASE}/vendors/${vendorId}/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action,
        remarks,
        suspension_reason: suspensionReason,
        officer_name: 'Procurement Officer'
      })
    });
    const json = await res.json();
    if (!res.ok) {
      return { success: false, error: json.detail || json.message || 'Verification failed' };
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Network error' };
  }
}

// Phase 3 Requisition APIs
export async function fetchRequisitions(department?: string, statusFilter?: string): Promise<RequisitionItem[]> {
  try {
    const params = new URLSearchParams();
    if (department) params.append('department', department);
    if (statusFilter) params.append('status_filter', statusFilter);
    const url = params.toString() ? `${API_BASE}/requisitions?${params.toString()}` : `${API_BASE}/requisitions`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Failed to fetch requisitions');
    const json: ApiResponse<RequisitionItem[]> = await res.json();
    return json.data || [];
  } catch (err) {
    console.error('Error fetching requisitions:', err);
    return [];
  }
}

export async function createRequisition(payload: RequisitionCreatePayload): Promise<{ success: boolean; data?: RequisitionItem; error?: string }> {
  try {
    const res = await fetch(`${API_BASE}/requisitions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const json = await res.json();
    if (!res.ok) {
      return { success: false, error: json.detail || json.message || 'Submission failed' };
    }
    return { success: true, data: json.data };
  } catch (err: any) {
    return { success: false, error: err.message || 'Network error' };
  }
}

export async function submitAdminReview(
  fileId: number,
  payload: AdminReviewPayload
): Promise<{ success: boolean; data?: RequisitionItem; error?: string }> {
  try {
    const res = await fetch(`${API_BASE}/requisitions/${fileId}/admin-review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const json = await res.json();
    if (!res.ok) {
      return { success: false, error: json.detail || json.message || 'Admin review failed' };
    }
    return { success: true, data: json.data };
  } catch (err: any) {
    return { success: false, error: err.message || 'Network error' };
  }
}

export async function resubmitRequisition(
  fileId: number,
  payload: RequisitionResubmitPayload
): Promise<{ success: boolean; data?: RequisitionItem; error?: string }> {
  try {
    const res = await fetch(`${API_BASE}/requisitions/${fileId}/resubmit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const json = await res.json();
    if (!res.ok) {
      return { success: false, error: json.detail || json.message || 'Resubmit failed' };
    }
    return { success: true, data: json.data };
  } catch (err: any) {
    return { success: false, error: err.message || 'Network error' };
  }
}

// Phase 4 Approval Engine APIs
export async function fetchPendingApprovals(stage?: string): Promise<RequisitionItem[]> {
  try {
    const url = stage ? `${API_BASE}/approvals/pending?stage=${encodeURIComponent(stage)}` : `${API_BASE}/approvals/pending`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Failed to fetch pending approvals');
    const json: ApiResponse<RequisitionItem[]> = await res.json();
    return json.data || [];
  } catch (err) {
    console.error('Error fetching pending approvals:', err);
    return [];
  }
}

export async function executeApprovalAction(
  fileId: number,
  payload: ApprovalActionPayload
): Promise<{ success: boolean; data?: RequisitionItem; error?: string }> {
  try {
    const res = await fetch(`${API_BASE}/approvals/${fileId}/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const json = await res.json();
    if (!res.ok) {
      return { success: false, error: json.detail || json.message || 'Action failed' };
    }
    return { success: true, data: json.data };
  } catch (err: any) {
    return { success: false, error: err.message || 'Network error' };
  }
}

export async function fetchWorkflowSteps(fileId: number): Promise<VisualWorkflowStep[]> {
  try {
    const res = await fetch(`${API_BASE}/approvals/${fileId}/steps`);
    if (!res.ok) throw new Error('Failed to fetch workflow steps');
    const json: ApiResponse<VisualWorkflowStep[]> = await res.json();
    return json.data || [];
  } catch (err) {
    console.error('Error fetching visual workflow steps:', err);
    return [];
  }
}

export async function fetchApprovalDelegations(isActive?: boolean): Promise<DelegationItem[]> {
  try {
    const url = isActive !== undefined ? `${API_BASE}/delegations?is_active=${isActive}` : `${API_BASE}/delegations`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Failed to fetch delegations');
    const json: ApiResponse<DelegationItem[]> = await res.json();
    return json.data || [];
  } catch (err) {
    console.error('Error fetching delegations:', err);
    return [];
  }
}

export async function createApprovalDelegation(
  payload: DelegationCreatePayload
): Promise<{ success: boolean; data?: DelegationItem; error?: string }> {
  try {
    const res = await fetch(`${API_BASE}/delegations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const json = await res.json();
    if (!res.ok) {
      return { success: false, error: json.detail || json.message || 'Delegation creation failed' };
    }
    return { success: true, data: json.data };
  } catch (err: any) {
    return { success: false, error: err.message || 'Network error' };
  }
}

export async function fetchWorkflows(): Promise<WorkflowItem[]> {
  try {
    const res = await fetch(`${API_BASE}/workflows`);
    if (!res.ok) throw new Error('Failed to fetch workflows');
    const json: ApiResponse<WorkflowItem[]> = await res.json();
    return json.data || [];
  } catch (err) {
    console.error('Error fetching workflows:', err);
    return [];
  }
}

// ==============================================================
// PHASE 5: RFQ, COMPARATIVE STATEMENTS & EXCEPTIONS (Form 3)
// ==============================================================

export interface ComparativeStatementItem {
  id?: number;
  comparative_statement_id?: number;
  supplier_id?: number;
  supplier_name: string;
  supplier_quotation_reference?: string;
  item_code: string;
  item_name: string;
  unit_price: number;
  quantity: number;
  total_amount: number;
  taxes: number;
  delivery_charges: number;
  warranty?: string;
  payment_terms?: string;
  delivery_period_days: number;
  market_benchmark_diff: number;
  is_recommended: boolean;
  evaluation_remarks?: string;
  quotation_document_url?: string;
  quotation_document_name?: string;
}

export interface ComparativeStatement {
  id: number;
  statement_number: string;
  approval_file_id?: number;
  rfq_reference?: string;
  material_request_reference?: string;
  company: string;
  department?: string;
  prepared_by_user_id: number;
  prepared_by_name: string;
  preparation_date: string;
  market_benchmark_amount: number;
  recommended_supplier_id?: number;
  recommended_supplier_name?: string;
  recommendation_justification?: string;
  fewer_than_three_reason?: string;
  approval_status: string;
  created_at: string;
  updated_at: string;
  items: ComparativeStatementItem[];
}

export interface ComparativeStatementCreatePayload {
  approval_file_id?: number;
  rfq_reference?: string;
  material_request_reference?: string;
  company?: string;
  department?: string;
  prepared_by_user_id: number;
  prepared_by_name: string;
  market_benchmark_amount: number;
  recommended_supplier_id?: number;
  recommended_supplier_name?: string;
  recommendation_justification?: string;
  fewer_than_three_reason?: string;
  items: ComparativeStatementItem[];
}

export interface ProcurementExceptionItem {
  id: number;
  exception_number: string;
  exception_type: string;
  approval_file_id?: number;
  company: string;
  department: string;
  requested_by_user_id: number;
  requested_by_name: string;
  justification: string;
  approving_authority_role: string;
  approving_authority_user_id?: number;
  approving_authority_name?: string;
  approval_date?: string;
  exception_status: string;
  related_supplier_name?: string;
  related_purchase_order?: string;
  created_at: string;
}

export interface ProcurementExceptionCreatePayload {
  exception_type: string;
  approval_file_id?: number;
  company?: string;
  department: string;
  requested_by_user_id: number;
  requested_by_name: string;
  justification: string;
  approving_authority_role?: string;
  related_supplier_name?: string;
}

export async function fetchComparativeStatements(fileId?: number): Promise<ComparativeStatement[]> {
  try {
    const url = fileId ? `${API_BASE}/comparative-statements?approval_file_id=${fileId}` : `${API_BASE}/comparative-statements`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Failed to fetch comparative statements');
    const json: ApiResponse<ComparativeStatement[]> = await res.json();
    return json.data || [];
  } catch (err) {
    console.error('Error fetching comparative statements:', err);
    return [];
  }
}

export async function createComparativeStatement(
  payload: ComparativeStatementCreatePayload
): Promise<{ success: boolean; data?: ComparativeStatement; error?: string }> {
  try {
    const res = await fetch(`${API_BASE}/comparative-statements`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const json = await res.json();
    if (!res.ok) {
      return { success: false, error: json.detail || json.message || 'Failed to create comparative statement' };
    }
    return { success: true, data: json.data };
  } catch (err: any) {
    return { success: false, error: err.message || 'Network error' };
  }
}

export async function fetchComparativeStatement(id: number): Promise<ComparativeStatement | null> {
  try {
    const res = await fetch(`${API_BASE}/comparative-statements/${id}`);
    if (!res.ok) throw new Error('Failed to fetch comparative statement details');
    const json: ApiResponse<ComparativeStatement> = await res.json();
    return json.data;
  } catch (err) {
    console.error('Error fetching comparative statement:', err);
    return null;
  }
}

export async function fetchExceptions(statusFilter?: string): Promise<ProcurementExceptionItem[]> {
  try {
    const url = statusFilter ? `${API_BASE}/exceptions?status_filter=${encodeURIComponent(statusFilter)}` : `${API_BASE}/exceptions`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Failed to fetch exceptions');
    const json: ApiResponse<ProcurementExceptionItem[]> = await res.json();
    return json.data || [];
  } catch (err) {
    console.error('Error fetching exceptions:', err);
    return [];
  }
}

export async function createException(
  payload: ProcurementExceptionCreatePayload
): Promise<{ success: boolean; data?: ProcurementExceptionItem; error?: string }> {
  try {
    const res = await fetch(`${API_BASE}/exceptions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const json = await res.json();
    if (!res.ok) {
      return { success: false, error: json.detail || json.message || 'Failed to submit exception' };
    }
    return { success: true, data: json.data };
  } catch (err: any) {
    return { success: false, error: err.message || 'Network error' };
  }
}

export async function reviewException(
  id: number,
  action: 'APPROVE' | 'REJECT',
  approverName: string,
  role: string,
  remarks?: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const res = await fetch(`${API_BASE}/exceptions/${id}/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action,
        approving_user_id: 10,
        approving_user_name: approverName,
        approving_role: role,
        remarks
      })
    });
    const json = await res.json();
    if (!res.ok) {
      return { success: false, error: json.detail || json.message || 'Failed to review exception' };
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Network error' };
  }
}

// ==============================================================
// PHASE 6: PURCHASE ORDER MANAGEMENT INTERFACES & APIS
// ==============================================================

export interface PurchaseOrderItem {
  item_code: string;
  description: string;
  qty: number;
  rate: number;
  tax: number;
  discount: number;
  total_amount: number;
}

export interface PurchaseOrder {
  id: number;
  po_number: string;
  company: string;
  supplier_name: string;
  supplier_id?: number;
  approval_file_id?: number;
  approval_file_number?: string;
  comparative_statement_number?: string;
  status: string;
  total_amount: number;
  tax_amount: number;
  grand_total: number;
  delivery_date?: string;
  delivery_warehouse?: string;
  payment_terms?: string;
  delivery_terms?: string;
  special_notes?: string;
  created_at: string;
  items: PurchaseOrderItem[];
}

export interface PurchaseOrderCreatePayload {
  approval_file_id?: number;
  comparative_statement_id?: number;
  supplier_id?: number;
  supplier_name: string;
  company?: string;
  delivery_date: string;
  delivery_warehouse?: string;
  payment_terms?: string;
  delivery_terms?: string;
  billing_address?: string;
  special_notes?: string;
  items: PurchaseOrderItem[];
}

export async function fetchPurchaseOrders(statusFilter?: string): Promise<PurchaseOrder[]> {
  try {
    const url = statusFilter && statusFilter !== 'All'
      ? `${API_BASE}/purchase-orders?status_filter=${encodeURIComponent(statusFilter)}`
      : `${API_BASE}/purchase-orders`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Failed to fetch purchase orders');
    const json: ApiResponse<PurchaseOrder[]> = await res.json();
    return json.data || [];
  } catch (err) {
    console.error('Error fetching purchase orders:', err);
    return [];
  }
}

export async function createPurchaseOrder(
  payload: PurchaseOrderCreatePayload
): Promise<{ success: boolean; data?: PurchaseOrder; error?: string }> {
  try {
    const res = await fetch(`${API_BASE}/purchase-orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const json = await res.json();
    if (!res.ok) {
      return { success: false, error: json.detail || json.message || 'Failed to create PO' };
    }
    return { success: true, data: json.data };
  } catch (err: any) {
    return { success: false, error: err.message || 'Network error' };
  }
}

export async function fetchPurchaseOrder(id: number): Promise<PurchaseOrder | null> {
  try {
    const res = await fetch(`${API_BASE}/purchase-orders/${id}`);
    if (!res.ok) throw new Error('Failed to fetch PO details');
    const json: ApiResponse<PurchaseOrder> = await res.json();
    return json.data;
  } catch (err) {
    console.error('Error fetching purchase order:', err);
    return null;
  }
}

export async function executePurchaseOrderAction(
  id: number,
  action: 'ISSUE' | 'CANCEL' | 'AMEND',
  comments?: string,
  amendmentReason?: string
): Promise<{ success: boolean; data?: PurchaseOrder; error?: string }> {
  try {
    const res = await fetch(`${API_BASE}/purchase-orders/${id}/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action,
        officer_name: 'Tariq Mahmood (Procurement Manager)',
        officer_user_id: 99,
        comments,
        amendment_reason: amendmentReason
      })
    });
    const json = await res.json();
    if (!res.ok) {
      return { success: false, error: json.detail || json.message || 'Failed to execute action on PO' };
    }
    return { success: true, data: json.data };
  } catch (err: any) {
    return { success: false, error: err.message || 'Network error' };
  }
}

// ==========================================
// PHASE 7: GOODS RECEIPT & SERVICE COMPLETION
// ==========================================

export interface GoodsReceiptItem {
  item_code: string;
  description: string;
  po_qty: number;
  received_qty: number;
  accepted_qty: number;
  rejected_qty: number;
  rejection_reason?: string;
  rate: number;
  total_amount: number;
}

export interface GoodsReceipt {
  id: number;
  grn_number: string;
  po_id: number;
  po_number: string;
  supplier_name: string;
  company: string;
  delivery_challan_number: string;
  delivery_challan_date?: string;
  supplier_invoice_number?: string;
  invoice_document_url?: string;
  invoice_document_name?: string;
  warehouse: string;
  status: 'Accepted' | 'Partially Accepted' | 'Rejected';
  joint_inspection_passed: boolean;
  store_officer_name: string;
  requesting_dept_inspector: string;
  joint_inspection_notes?: string;
  inspection_checklist?: Record<string, boolean>;
  created_at: string;
  items: GoodsReceiptItem[];
}

export interface GoodsReceiptCreatePayload {
  po_id: number;
  po_number: string;
  supplier_name: string;
  company?: string;
  delivery_challan_number: string;
  delivery_challan_date: string;
  supplier_invoice_number?: string;
  invoice_document_url?: string;
  invoice_document_name?: string;
  warehouse?: string;
  store_officer_name?: string;
  store_officer_user_id?: number;
  requesting_dept_inspector?: string;
  requesting_dept_inspector_id?: number;
  joint_inspection_passed: boolean;
  joint_inspection_notes?: string;
  inspection_checklist?: Record<string, boolean>;
  items: GoodsReceiptItem[];
}

export interface ServiceCompletionCertificate {
  id: number;
  certificate_number: string;
  purchase_order_reference: string;
  supplier_id?: number;
  supplier_name: string;
  company: string;
  department: string;
  service_description: string;
  completion_date: string;
  acceptance_status: 'Certified Complete' | 'Partial Acceptance' | 'Rejected';
  confirmed_by_name: string;
  confirmation_date?: string;
  remarks?: string;
  supporting_documents?: string;
  created_at: string;
}

export interface ServiceCompletionCreatePayload {
  purchase_order_reference: string;
  supplier_id?: number;
  supplier_name: string;
  company?: string;
  department: string;
  service_description: string;
  completion_date: string;
  acceptance_status: 'Certified Complete' | 'Partial Acceptance' | 'Rejected';
  confirmed_by_name: string;
  confirmed_by_user_id?: number;
  remarks?: string;
  supporting_documents?: string;
}

export async function fetchGoodsReceipts(poId?: number): Promise<GoodsReceipt[]> {
  try {
    const url = poId ? `${API_BASE}/goods-receipts?po_id=${poId}` : `${API_BASE}/goods-receipts`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Failed to fetch goods receipts');
    const json: ApiResponse<GoodsReceipt[]> = await res.json();
    return json.data || [];
  } catch (err) {
    console.error('Error fetching goods receipts:', err);
    return [];
  }
}

export async function createGoodsReceipt(
  payload: GoodsReceiptCreatePayload
): Promise<{ success: boolean; data?: GoodsReceipt; error?: string }> {
  try {
    const res = await fetch(`${API_BASE}/goods-receipts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const json = await res.json();
    if (!res.ok) {
      return { success: false, error: json.detail || json.message || 'Failed to issue GRN' };
    }
    return { success: true, data: json.data };
  } catch (err: any) {
    return { success: false, error: err.message || 'Network error' };
  }
}

export async function fetchGoodsReceipt(id: number): Promise<GoodsReceipt | null> {
  try {
    const res = await fetch(`${API_BASE}/goods-receipts/${id}`);
    if (!res.ok) throw new Error('Failed to fetch GRN details');
    const json: ApiResponse<GoodsReceipt> = await res.json();
    return json.data;
  } catch (err) {
    console.error('Error fetching GRN:', err);
    return null;
  }
}

export async function fetchServiceCertificates(): Promise<ServiceCompletionCertificate[]> {
  try {
    const res = await fetch(`${API_BASE}/service-certificates`);
    if (!res.ok) throw new Error('Failed to fetch service certificates');
    const json: ApiResponse<ServiceCompletionCertificate[]> = await res.json();
    return json.data || [];
  } catch (err) {
    console.error('Error fetching service certificates:', err);
    return [];
  }
}

export async function createServiceCertificate(
  payload: ServiceCompletionCreatePayload
): Promise<{ success: boolean; data?: ServiceCompletionCertificate; error?: string }> {
  try {
    const res = await fetch(`${API_BASE}/service-certificates`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const json = await res.json();
    if (!res.ok) {
      return { success: false, error: json.detail || json.message || 'Failed to issue Service Certificate' };
    }
    return { success: true, data: json.data };
  } catch (err: any) {
    return { success: false, error: err.message || 'Network error' };
  }
}

// ==========================================
// PHASE 8: THREE-WAY MATCH & PAYMENTS
// ==========================================

export interface ThreeWayMatchItem {
  item_code: string;
  po_qty: number;
  receipt_qty: number;
  invoice_qty: number;
  po_rate: number;
  invoice_rate: number;
  variance_amount: number;
  status: string;
}

export interface ThreeWayMatch {
  id: number;
  match_number: string;
  company: string;
  supplier_name: string;
  supplier_id?: number;
  purchase_order_reference: string;
  purchase_receipt_reference?: string;
  purchase_invoice_reference: string;
  service_completion_cert_id?: number;
  match_status: 'Pending' | 'Matched' | 'Variance Detected' | 'Approved with Variance' | 'Rejected';
  quantity_variance: number;
  rate_variance: number;
  tax_variance: number;
  amount_variance: number;
  discrepancy_reason?: string;
  resolution_remarks?: string;
  verified_by_name?: string;
  verification_date?: string;
  created_at: string;
  items: ThreeWayMatchItem[];
}

export interface ThreeWayMatchCreatePayload {
  company?: string;
  supplier_name: string;
  supplier_id?: number;
  purchase_order_reference: string;
  purchase_receipt_reference?: string;
  purchase_invoice_reference: string;
  service_completion_cert_id?: number;
  invoice_amount: number;
  invoice_tax?: number;
  tolerance_percentage?: number;
  verified_by_name?: string;
  verified_by_user_id?: number;
  discrepancy_reason?: string;
  items: ThreeWayMatchItem[];
}

export interface PaymentReleasePayload {
  match_id: number;
  invoice_number: string;
  po_number: string;
  amount_to_pay: number;
  payment_mode?: string;
  paying_bank_account?: string;
  beneficiary_bank_title: string;
  beneficiary_iban: string;
  released_by_name?: string;
  released_by_user_id?: number;
  remarks?: string;
}

export interface PaymentReleaseResult {
  voucher_number: string;
  status: string;
  bank_title_matched: boolean;
  amount_paid: number;
  invoice_number: string;
  po_number: string;
  beneficiary_title: string;
  paying_bank_account: string;
  released_at: string;
  message: string;
}

export async function fetchThreeWayMatches(): Promise<ThreeWayMatch[]> {
  try {
    const res = await fetch(`${API_BASE}/three-way-matches`);
    if (!res.ok) throw new Error('Failed to fetch three-way matches');
    const json: ApiResponse<ThreeWayMatch[]> = await res.json();
    return json.data || [];
  } catch (err) {
    console.error('Error fetching three-way matches:', err);
    return [];
  }
}

export async function performThreeWayMatch(
  payload: ThreeWayMatchCreatePayload
): Promise<{ success: boolean; data?: ThreeWayMatch; error?: string }> {
  try {
    const res = await fetch(`${API_BASE}/three-way-matches`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const json = await res.json();
    if (!res.ok) {
      return { success: false, error: json.detail || json.message || 'Three-Way Match failed' };
    }
    return { success: true, data: json.data };
  } catch (err: any) {
    return { success: false, error: err.message || 'Network error' };
  }
}

export async function fetchThreeWayMatch(id: number): Promise<ThreeWayMatch | null> {
  try {
    const res = await fetch(`${API_BASE}/three-way-matches/${id}`);
    if (!res.ok) throw new Error('Failed to fetch match details');
    const json: ApiResponse<ThreeWayMatch> = await res.json();
    return json.data;
  } catch (err) {
    console.error('Error fetching three-way match:', err);
    return null;
  }
}

export async function releaseProcurementPayment(
  payload: PaymentReleasePayload
): Promise<{ success: boolean; data?: PaymentReleaseResult; error?: string }> {
  try {
    const res = await fetch(`${API_BASE}/payments/release`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const json = await res.json();
    if (!res.ok) {
      return { success: false, error: json.detail || json.message || 'Payment release failed' };
    }
    return { success: true, data: json.data };
  } catch (err: any) {
    return { success: false, error: err.message || 'Network error' };
  }
}

// ==========================================
// PHASE 9: INVENTORY & ASSET INTEGRATION
// ==========================================

export interface StockLedgerEntry {
  id: number;
  posting_date: string;
  item_code: string;
  item_name: string;
  warehouse_name: string;
  voucher_type: string;
  voucher_no: string;
  actual_qty: number;
  incoming_rate: number;
  stock_value_difference: number;
  qty_after_transaction: number;
  created_at: string;
}

export interface StockPostingPayload {
  voucher_no: string;
  voucher_type?: string;
  item_code: string;
  item_name: string;
  warehouse_id?: number;
  warehouse_name?: string;
  qty: number;
  rate: number;
}

export interface ProcurementAsset {
  id: number;
  asset_code: string;
  asset_name: string;
  asset_category: string;
  location: string;
  gross_purchase_amount: number;
  status: string;
  custodian?: string;
  created_at: string;
}

export interface AssetRegistrationPayload {
  po_reference: string;
  grn_reference?: string;
  asset_name: string;
  asset_category?: string;
  location?: string;
  gross_purchase_amount: number;
  custodian?: string;
  depreciation_method?: string;
  total_number_of_depreciations?: number;
  status?: string;
}

export async function fetchStockLedgerEntries(): Promise<StockLedgerEntry[]> {
  try {
    const res = await fetch(`${API_BASE}/stock-ledger-entries`);
    if (!res.ok) throw new Error('Failed to fetch stock ledger entries');
    const json: ApiResponse<StockLedgerEntry[]> = await res.json();
    return json.data || [];
  } catch (err) {
    console.error('Error fetching stock entries:', err);
    return [];
  }
}

export async function postStockLedgerEntry(
  payload: StockPostingPayload
): Promise<{ success: boolean; data?: StockLedgerEntry; error?: string }> {
  try {
    const res = await fetch(`${API_BASE}/stock-ledger-entries`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const json = await res.json();
    if (!res.ok) {
      return { success: false, error: json.detail || json.message || 'Stock posting failed' };
    }
    return { success: true, data: json.data };
  } catch (err: any) {
    return { success: false, error: err.message || 'Network error' };
  }
}

export async function fetchProcurementAssets(): Promise<ProcurementAsset[]> {
  try {
    const res = await fetch(`${API_BASE}/assets`);
    if (!res.ok) throw new Error('Failed to fetch assets');
    const json: ApiResponse<ProcurementAsset[]> = await res.json();
    return json.data || [];
  } catch (err) {
    console.error('Error fetching assets:', err);
    return [];
  }
}

export async function registerProcurementAsset(
  payload: AssetRegistrationPayload
): Promise<{ success: boolean; data?: ProcurementAsset; error?: string }> {
  try {
    const res = await fetch(`${API_BASE}/assets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const json = await res.json();
    if (!res.ok) {
      return { success: false, error: json.detail || json.message || 'Asset registration failed' };
    }
    return { success: true, data: json.data };
  } catch (err: any) {
    return { success: false, error: err.message || 'Network error' };
  }
}

// ---------------------------------------------------------------------------
// Phase 10: Consolidated Audit Trail & P2P Lifecycle Compliance
// ---------------------------------------------------------------------------

export interface LifecycleStageTrace {
  stage_number: number;
  stage_name: string;
  status: string;
  completed_at?: string | null;
  actor?: string | null;
  reference_doc?: string | null;
  sop_clause?: string | null;
  details: Record<string, any>;
}

export interface ProcurementLifecycleDossier {
  requisition_id: number;
  requisition_number: string;
  title: string;
  requesting_department: string;
  estimated_total: number;
  company: string;
  current_status: string;
  stages: LifecycleStageTrace[];
  sod_passed: boolean;
  bank_title_matched?: boolean | null;
  quotes_count: number;
  three_way_match_status?: string | null;
  payment_voucher_no?: string | null;
  capital_asset_code?: string | null;
  stock_voucher_no?: string | null;
  audit_events_count: number;
}

export interface ComplianceSummary {
  total_requisitions: number;
  approved_requisitions: number;
  sod_violations_blocked: number;
  bank_accounts_verified: number;
  third_party_payments_blocked: number;
  comparative_statements_evaluated: number;
  three_way_matches_completed: number;
  three_way_match_success_rate: number;
  active_exceptions_count: number;
  total_audit_events_logged: number;
  compliance_score_percentage: number;
}

export async function fetchLifecycleDossier(identifier: string = '1'): Promise<ProcurementLifecycleDossier | null> {
  try {
    const res = await fetch(`${API_BASE}/reports/lifecycle/${identifier}`);
    if (!res.ok) throw new Error('Failed to fetch lifecycle dossier');
    const json: ApiResponse<ProcurementLifecycleDossier> = await res.json();
    return json.data || null;
  } catch (err) {
    console.error('Error fetching lifecycle dossier:', err);
    return null;
  }
}

export async function fetchComplianceSummary(): Promise<ComplianceSummary | null> {
  try {
    const res = await fetch(`${API_BASE}/reports/compliance-summary`);
    if (!res.ok) throw new Error('Failed to fetch compliance summary');
    const json: ApiResponse<ComplianceSummary> = await res.json();
    return json.data || null;
  } catch (err) {
    console.error('Error fetching compliance summary:', err);
    return null;
  }
}






