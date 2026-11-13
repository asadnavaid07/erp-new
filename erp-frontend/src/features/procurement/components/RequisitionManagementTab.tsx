import React, { useState } from 'react';
import {
  FileText,
  Plus,
  Search,
  Building2,
  Clock,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Eye,
  ArrowRight,
  Shield,
  ShieldAlert,
  Send,
  Calendar,
  Layers,
  FileCheck2,
  Undo2,
  Package,
  Edit3
} from 'lucide-react';

interface ParsedBusinessPurpose {
  mainPurpose: string;
  itemDetails?: string;
  specifications?: string;
  quantity?: string;
  budgetHead?: string;
}

function parseBusinessPurpose(raw?: string): ParsedBusinessPurpose {
  if (!raw) return { mainPurpose: 'N/A' };
  const itemMatch = raw.match(/\[Item Details\]:\s*([^\[\n]+(?:\n(?!\s*\[)[^\[\n]+)*)/i);
  const specMatch = raw.match(/\[Specifications\]:\s*([^\[\n]+(?:\n(?!\s*\[)[^\[\n]+)*)/i);
  const qtyMatch = raw.match(/\[Quantity\]:\s*([^\[\n]+)/i);
  const budgetMatch = raw.match(/\[Budget Head\]:\s*([^\[\n]+)/i);

  const tokenIdx = raw.search(/\[(?:Item Details|Specifications|Quantity|Budget Head)\]:/i);
  let mainPurpose = tokenIdx !== -1 ? raw.substring(0, tokenIdx).trim() : raw.trim();
  mainPurpose = mainPurpose.replace(/^Business Purpose:\s*/i, '').trim();

  return {
    mainPurpose: mainPurpose || raw.trim(),
    itemDetails: itemMatch ? itemMatch[1].trim() : undefined,
    specifications: specMatch ? specMatch[1].trim() : undefined,
    quantity: qtyMatch ? qtyMatch[1].trim() : undefined,
    budgetHead: budgetMatch ? budgetMatch[1].trim() : undefined,
  };
}
import {
  AdminReviewPayload,
  PurchaseCategory,
  RequisitionCreatePayload,
  RequisitionItem,
  RequisitionResubmitPayload,
  createRequisition,
  executeApprovalAction,
  resubmitRequisition,
  submitAdminReview
} from '../procurementService';
import { ProcurementStatusBadge } from './ProcurementStatusBadge';

interface Props {
  requisitions?: RequisitionItem[];
  categories?: PurchaseCategory[];
  company: string;
  onRefresh: () => void;
  notify: (msg: string) => void;
  persona?: string;
  currentUser?: any;
}

export const RequisitionManagementTab: React.FC<Props> = ({
  requisitions = [],
  categories = [],
  company,
  onRefresh,
  notify,
  persona = 'SUPERADMIN',
  currentUser
}) => {
  const [query, setQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState('All');
  const [stageFilter, setStageFilter] = useState('All');
  const [createModal, setCreateModal] = useState(false);
  const [selectedReq, setSelectedReq] = useState<RequisitionItem | null>(null);
  const [reviewModal, setReviewModal] = useState<RequisitionItem | null>(null);

  // Form 1 State
  const [department, setDepartment] = useState('Spinning');
  const [requesterName, setRequesterName] = useState('Khizra (Dept Head)');
  const [itemDescription, setItemDescription] = useState('');
  const [specifications, setSpecifications] = useState('');
  const [quantity, setQuantity] = useState<number>(1);
  const [unitOfMeasure, setUnitOfMeasure] = useState('Nos');
  const [procurementCategory, setProcurementCategory] = useState(categories?.[0]?.category_name || 'Consumables');
  const [classification, setClassification] = useState('Consumable');
  const [businessPurpose, setBusinessPurpose] = useState('');
  const [urgency, setUrgency] = useState('Normal');
  const [requiredDate, setRequiredDate] = useState('');
  const [estimatedCost, setEstimatedCost] = useState<number>(0);
  const [budgetHead, setBudgetHead] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Form 2 Admin Review State
  const [adminDecision, setAdminDecision] = useState<'APPROVED' | 'REJECTED' | 'RETURNED'>('APPROVED');
  const [demandVerified, setDemandVerified] = useState(true);
  const [adminJustification, setAdminJustification] = useState('');
  const [reviewing, setReviewing] = useState(false);

  // Resubmit Modal State (Stage 1 Return Handling)
  const [resubmitModal, setResubmitModal] = useState<RequisitionItem | null>(null);
  const [editSpecs, setEditSpecs] = useState('');
  const [editPurpose, setEditPurpose] = useState('');
  const [resubmitRemarks, setResubmitRemarks] = useState('');
  const [resubmitting, setResubmitting] = useState(false);

  React.useEffect(() => {
    if (currentUser?.username === 'employee') {
      setRequesterName('Tariq Khan (Spinning Mill Staff)');
      setDepartment('Spinning');
    } else if (currentUser?.username === 'dept_head') {
      setRequesterName('Muhammad Usman (Head of Production)');
      setDepartment('Spinning');
    } else if (currentUser?.username === 'admin_officer') {
      setRequesterName('Syed Ali Shah (Admin Manager)');
      setDepartment('Administration');
    } else if (currentUser?.username === 'procurement') {
      setRequesterName('Bilal Ahmed (Director Procurement)');
      setDepartment('Procurement');
    } else if (currentUser?.username) {
      setRequesterName(`${currentUser.username} (ARG ERP)`);
    }
  }, [currentUser]);

  const handleOpenResubmitModal = (r: RequisitionItem) => {
    setResubmitModal(r);
    const parsed = parseBusinessPurpose(r.business_purpose);
    setEditSpecs(parsed.specifications || '');
    setEditPurpose(parsed.mainPurpose || '');
    setResubmitRemarks('Specifications updated and resubmitted for Stage 1 HOD verification.');
  };

  const handleResubmitSubmit = async () => {
    if (!resubmitModal) return;
    if (!editSpecs.trim()) {
      notify('Detailed technical specifications are mandatory for resubmission.');
      return;
    }

    setResubmitting(true);
    const payload: RequisitionResubmitPayload = {
      detailed_specifications: editSpecs.trim(),
      business_purpose: editPurpose.trim() || undefined,
      comments: resubmitRemarks.trim() || 'Specifications updated and resubmitted for Stage 1 HOD verification.',
      resubmitted_by_name: currentUser?.username === 'employee' ? 'Tariq Khan (Spinning Mill Staff)' : (currentUser?.username || 'Employee'),
      resubmitted_by_user_id: currentUser?.id || 1
    };

    const res = await resubmitRequisition(resubmitModal.id, payload);
    setResubmitting(false);

    if (res.success) {
      notify(`Requisition ${resubmitModal.file_number} resubmitted to Department Head with updated specifications.`);
      setResubmitModal(null);
      if (selectedReq && selectedReq.id === resubmitModal.id) {
        setSelectedReq(null);
      }
      onRefresh();
    } else {
      notify(`Resubmission failed: ${res.error}`);
    }
  };

  const handleHodApprove = async (reqId: number) => {
    const comments = window.prompt(
      'Enter endorsement remarks for Admin (Stage 2):',
      'Specs verified. Approved & forwarded to Admin.'
    );
    if (comments === null) return;
    try {
      const res = await executeApprovalAction(reqId, {
        action: 'APPROVE',
        action_by_user_id: currentUser?.id || 3,
        action_by_name: currentUser?.username === 'dept_head' ? 'Muhammad Usman (HOD)' : (currentUser?.username || 'Department Head'),
        approver_role: 'DEPT_HEAD',
        comments: comments.trim() || 'Specs verified. Approved & forwarded to Admin.'
      });
      if (res.success) {
        notify('Demand endorsed by Department Head and forwarded to Admin (Stage 2).');
        onRefresh();
      } else {
        notify(res.error || 'Failed to approve');
      }
    } catch (err: any) {
      notify(err.message || 'Approval error');
    }
  };

  const handleHodReturn = async (reqId: number) => {
    const reason = window.prompt('Please enter revision remarks for requestor (Clause 8.4):');
    if (!reason || !reason.trim()) return;
    try {
      const res = await executeApprovalAction(reqId, {
        action: 'RETURN',
        action_by_user_id: currentUser?.id || 3,
        action_by_name: currentUser?.username === 'dept_head' ? 'Muhammad Usman (HOD)' : (currentUser?.username || 'Department Head'),
        approver_role: 'DEPT_HEAD',
        comments: reason.trim()
      });
      if (res.success) {
        notify('Demand returned to requestor for revision.');
        onRefresh();
      } else {
        notify(res.error || 'Failed to return');
      }
    } catch (err: any) {
      notify(err.message || 'Return error');
    }
  };

  const resetCreateForm = () => {
    setItemDescription('');
    setSpecifications('');
    setQuantity(1);
    setUnitOfMeasure('Nos');
    setBusinessPurpose('');
    setUrgency('Normal');
    setRequiredDate('');
    setEstimatedCost(0);
    setBudgetHead('');
  };

  const handleCreateSubmit = async (isDraft: boolean) => {
    if (!itemDescription || !specifications || !businessPurpose || !budgetHead) {
      notify('Please fill all mandatory fields (Description, Specs, Purpose, Budget Head).');
      return;
    }
    if (quantity <= 0) {
      notify('Quantity must be greater than zero.');
      return;
    }

    setSubmitting(true);
    const payload: RequisitionCreatePayload = {
      company: company || 'ARG Textiles Lahore',
      department,
      requester_user_id: 1,
      requester_name: requesterName,
      item_description: itemDescription,
      detailed_specifications: specifications,
      quantity,
      unit_of_measure: unitOfMeasure,
      procurement_category: procurementCategory,
      purchase_classification: classification,
      business_purpose: businessPurpose,
      urgency,
      required_by_date: requiredDate ? new Date(requiredDate).toISOString() : undefined,
      estimated_amount: 0,
      budget_reference: budgetHead,
      is_draft: isDraft
    };

    const res = await createRequisition(payload);
    setSubmitting(false);

    if (res.success) {
      notify(`Requisition ${res.data?.file_number} ${isDraft ? 'saved as Draft' : 'submitted to Admin (Stage 2)'}.`);
      setCreateModal(false);
      resetCreateForm();
      onRefresh();
    } else {
      notify(`Submission failed: ${res.error}`);
    }
  };

  const handleAdminReviewSubmit = async () => {
    if (!reviewModal) return;
    if (!adminJustification.trim()) {
      notify('Administrative justification is mandatory for Form 2 review.');
      return;
    }

    setReviewing(true);
    const payload: AdminReviewPayload = {
      decision: adminDecision,
      demand_verified: demandVerified,
      administrative_justification: adminJustification,
      officer_name: 'Admin Officer'
    };

    const res = await submitAdminReview(reviewModal.id, payload);
    setReviewing(false);

    if (res.success) {
      notify(`Stage 2 Admin review completed: ${adminDecision} for ${reviewModal.file_number}.`);
      setReviewModal(null);
      setAdminJustification('');
      if (selectedReq && selectedReq.id === reviewModal.id) {
        setSelectedReq(null);
      }
      onRefresh();
    } else {
      notify(`Admin review failed: ${res.error}`);
    }
  };

  const filtered = (requisitions || []).filter(r => {
    const q = (query || '').toLowerCase();
    const matchesQ =
      !q ||
      (r?.file_number || '').toLowerCase().includes(q) ||
      (r?.requester_name || '').toLowerCase().includes(q) ||
      (r?.business_purpose || '').toLowerCase().includes(q) ||
      (r?.department || '').toLowerCase().includes(q);
    const matchesDept = deptFilter === 'All' || r?.department === deptFilter;
    const matchesStage = stageFilter === 'All' || (r?.current_stage || '').includes(stageFilter);
    return matchesQ && matchesDept && matchesStage;
  });

  const pendingAdminCount = (requisitions || []).filter(r => (r?.current_stage || '').includes('Stage 2') && r?.approval_status === 'Pending Approval').length;
  const inProcurementCount = (requisitions || []).filter(r => (r?.current_stage || '').includes('Stage 3')).length;
  const returnedCount = (requisitions || []).filter(r => r?.approval_status === 'Returned' || r?.approval_status === 'Rejected').length;

  return (
    <div className="procSection">
      {/* Sub-KPI Summary */}
      <div className="procKpiGrid">
        <div className="procKpiCard kpiBlue">
          <span className="procKpiLabel">Total Demands</span>
          <span className="procKpiValue">{requisitions.length}</span>
          <span className="procKpiSub">Raised across departments</span>
        </div>

        <div className="procKpiCard kpiAmber">
          <span className="procKpiLabel">Pending Admin Check</span>
          <span className="procKpiValue">{pendingAdminCount}</span>
          <span className="procKpiSub">Form 2 store check required</span>
        </div>

        <div className="procKpiCard kpiBlue">
          <span className="procKpiLabel">In Price Sourcing</span>
          <span className="procKpiValue">{inProcurementCount}</span>
          <span className="procKpiSub">Supplier quotes & comparison</span>
        </div>

        <div className="procKpiCard kpiPurple">
          <span className="procKpiLabel">Needs Revision</span>
          <span className="procKpiValue" style={{ color: '#b91c1c' }}>{returnedCount}</span>
          <span className="procKpiSub">Returned for department review</span>
        </div>
      </div>

      {/* Action / Search Bar */}
      <div className="procToolbar">
        <div className="procToolbarSearchWrap">
          <div className="procSearchInputWrap">
            <Search size={16} />
            <input
              type="text"
              placeholder="Search by REQ number, requester, or purpose..."
              value={query}
              onChange={e => setQuery(e.target.value)}
              className="procSearchInput"
            />
          </div>

          <select
            value={deptFilter}
            onChange={e => setDeptFilter(e.target.value)}
            className="procSelectFilter"
          >
            <option value="All">All Departments</option>
            <option value="Spinning">Spinning</option>
            <option value="Weaving">Weaving</option>
            <option value="Dyeing & Finishing">Dyeing & Finishing</option>
            <option value="Administration">Administration</option>
            <option value="IT">IT</option>
            <option value="Finance">Finance</option>
          </select>

          <select
            value={stageFilter}
            onChange={e => setStageFilter(e.target.value)}
            className="procSelectFilter"
          >
            <option value="All">All Stages</option>
            <option value="Stage 1">Stage 1: Demand Raised</option>
            <option value="Stage 2">Stage 2: Admin Department</option>
            <option value="Stage 3">Stage 3: Procurement</option>
          </select>
        </div>

        {persona !== 'HIGHER_MGMT' && persona !== 'FINANCE' && (
          <button
            type="button"
            className="button primary"
            onClick={() => setCreateModal(true)}
            style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
          >
            <Plus size={16} /> New Purchase Request
          </button>
        )}
      </div>

      {/* Requisitions Table */}
      <div className="procCard" style={{ overflow: 'hidden' }}>
        <div className="procCardHead">
          <div>
            <h3>Purchase Requests Register</h3>
            <p>Official register of all departmental purchase demands, current approval stages, and statuses.</p>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div style={{ padding: '48px', textAlign: 'center', color: '#64778d', fontSize: '13px' }}>
            {persona !== 'HIGHER_MGMT' && persona !== 'FINANCE' ? (
              <>No requisitions found. Click <b>"New Purchase Request"</b> to submit a requirement.</>
            ) : (
              <>No requisitions found matching current filters.</>
            )}
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="procTable">
              <thead>
                <tr>
                  <th>Requisition No</th>
                  <th>Department / Requester</th>
                  <th>Item & Purpose</th>
                  <th>Estimated Cost</th>
                  <th>Type</th>
                  <th>Current Stage</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(r => {
                  const isPendingAdmin = (r?.current_stage || '').includes('Stage 2') && r?.approval_status === 'Pending Approval';
                  return (
                    <tr key={r.id}>
                      <td style={{ fontWeight: 700, color: '#123f91' }}>
                        {r.file_number}
                        {r.priority === 'Urgent' && (
                          <span style={{ marginLeft: '6px', fontSize: '10px', background: '#fef3c7', color: '#b45309', padding: '1px 5px', borderRadius: '4px', fontWeight: 600 }}>Urgent</span>
                        )}
                        {r.priority === 'Emergency' && (
                          <span style={{ marginLeft: '6px', fontSize: '10px', background: '#fee2e2', color: '#b91c1c', padding: '1px 5px', borderRadius: '4px', fontWeight: 600 }}>Emergency</span>
                        )}
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{r.department}</div>
                        <div style={{ fontSize: '11px', color: '#64778d' }}>{r.requester_name}</div>
                      </td>
                      <td style={{ maxWidth: '280px' }}>
                        <div style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: '#152b43' }}>
                          {r.business_purpose?.split('\n')?.[0] || 'Material Demand'}
                        </div>
                        <div style={{ fontSize: '11px', color: '#64778d' }}>
                          Budget Head: <b>{r.budget_reference || 'N/A'}</b>
                        </div>
                      </td>
                      <td style={{ fontWeight: 600 }}>
                        {(r?.current_stage || '').includes('Stage 1') || (r?.current_stage || '').includes('Stage 2') || !r?.estimated_amount || r?.estimated_amount === 0 ? (
                          <span style={{ fontSize: '11px', color: '#64748b', fontStyle: 'italic', background: '#f1f5f9', padding: '2px 6px', borderRadius: '4px' }}>
                            Pending Sourcing
                          </span>
                        ) : (
                          `PKR ${r.estimated_amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}`
                        )}
                      </td>
                      <td>
                        <span style={{ fontSize: '11px', background: '#f1f5f9', padding: '2px 6px', borderRadius: '4px', fontWeight: 500, color: '#475569' }}>
                          {r.purchase_classification}
                        </span>
                      </td>
                      <td>
                        <span className={`procStagePill ${
                          r.current_stage.includes('Stage 2') ? 'stageAmber' :
                          r.current_stage.includes('Stage 3') ? 'stageBlue' :
                          r.current_stage.includes('Approved') ? 'stageGreen' : 'stageGray'
                        }`}>
                          {r.current_stage}
                        </span>
                      </td>
                      <td>
                        <ProcurementStatusBadge status={r.approval_status} />
                      </td>
                      <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                        <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
                          <button
                            type="button"
                            className="button secondary"
                            style={{ padding: '4px 8px', fontSize: '12px' }}
                            onClick={() => setSelectedReq(r)}
                          >
                            <Eye size={14} /> Details
                          </button>

                          {/* When Returned: Show Edit & Resubmit for Requestor/Employee, or Status Label for Dept Head */}
                          {r.approval_status === 'Returned' && (
                            persona === 'EMPLOYEE' || persona === 'SUPERADMIN' ? (
                              <button
                                type="button"
                                className="button primary"
                                style={{ padding: '4px 10px', fontSize: '12px', background: '#d97706', border: 'none', color: '#fff', display: 'flex', alignItems: 'center', gap: '4px' }}
                                onClick={() => handleOpenResubmitModal(r)}
                              >
                                <Edit3 size={13} /> Edit & Resubmit
                              </button>
                            ) : (
                              <span style={{ fontSize: '11px', color: '#b45309', background: '#fef3c7', padding: '4px 8px', borderRadius: '4px', fontWeight: 600 }}>
                                Returned for Revision
                              </span>
                            )
                          )}

                          {/* Stage 1: HOD Approval Actions - strictly only when Stage 1 and Pending Approval (Never when Returned) */}
                          {r.current_stage.includes('Stage 1') && r.approval_status === 'Pending Approval' && (persona === 'DEPT_HEAD' || persona === 'SUPERADMIN') && (
                            <>
                              <button
                                type="button"
                                className="button primary"
                                style={{ padding: '4px 10px', fontSize: '12px', background: '#16a34a', border: 'none' }}
                                onClick={() => handleHodApprove(r.id)}
                              >
                                Approve as HOD
                              </button>
                              <button
                                type="button"
                                className="button secondary"
                                style={{ padding: '4px 8px', fontSize: '12px', color: '#b45309' }}
                                onClick={() => handleHodReturn(r.id)}
                              >
                                Return
                              </button>
                            </>
                          )}

                          {isPendingAdmin && (persona === 'ADMIN' || persona === 'SUPERADMIN') && (
                            <button
                              type="button"
                              className="button primary"
                              style={{ padding: '4px 8px', fontSize: '12px', background: '#123f91' }}
                              onClick={() => {
                                setReviewModal(r);
                                setAdminJustification('');
                                setAdminDecision('APPROVED');
                              }}
                            >
                              Admin Review (Form 2)
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MODAL 1: FORM 1 - PURCHASE REQUISITION */}
      {createModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.6)',
          backdropFilter: 'blur(3px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: '20px'
        }}>
          <div style={{
            background: '#ffffff',
            borderRadius: '12px',
            width: '100%',
            maxWidth: '720px',
            maxHeight: '92vh',
            overflowY: 'auto',
            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)',
            border: '1px solid #cbd5e1'
          }}>
            <div style={{ padding: '20px 24px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: '#0f172a' }}>
                  New Purchase Request (Form 1)
                </h3>
                <small style={{ color: '#64748b' }}>Enter the details of items or services required for your department</small>
              </div>
              <button
                type="button"
                onClick={() => setCreateModal(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '20px', color: '#94a3b8' }}
              >
                ✕
              </button>
            </div>

            <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* Row 1: Company & Department */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                <label style={{ fontSize: '13px', fontWeight: 500 }}>
                  Company <span style={{ color: '#dc2626' }}>*</span>
                  <input
                    type="text"
                    disabled
                    value={company || 'ARG Textiles Lahore'}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', marginTop: '4px', background: '#f8fafc' }}
                  />
                </label>

                <label style={{ fontSize: '13px', fontWeight: 500 }}>
                  Requesting Department <span style={{ color: '#dc2626' }}>*</span>
                  <select
                    value={department}
                    onChange={e => setDepartment(e.target.value)}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', marginTop: '4px', background: '#ffffff' }}
                  >
                    <option value="Spinning">Spinning Mill</option>
                    <option value="Weaving">Weaving Division</option>
                    <option value="Dyeing & Finishing">Dyeing & Finishing</option>
                    <option value="Administration">Administration</option>
                    <option value="IT">IT Infrastructure</option>
                    <option value="Finance">Finance & Accounts</option>
                  </select>
                </label>
              </div>

              {/* Row 2: Item Description */}
              <label style={{ fontSize: '13px', fontWeight: 500 }}>
                Item / Service Name <span style={{ color: '#dc2626' }}>*</span>
                <input
                  type="text"
                  required
                  placeholder="e.g. High-Efficiency Spindle Bearings (Model SB-900)"
                  value={itemDescription}
                  onChange={e => setItemDescription(e.target.value)}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', marginTop: '4px' }}
                />
              </label>

              {/* Row 3: Specifications */}
              <label style={{ fontSize: '13px', fontWeight: 500 }}>
                Specifications & Requirements <span style={{ color: '#dc2626' }}>*</span>
                <textarea
                  rows={2}
                  required
                  placeholder="Provide size, grade, dimensions, or technical specifications..."
                  value={specifications}
                  onChange={e => setSpecifications(e.target.value)}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', marginTop: '4px' }}
                />
              </label>

              {/* Row 4: Quantity & Unit */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '14px' }}>
                <label style={{ fontSize: '13px', fontWeight: 500 }}>
                  Quantity Needed <span style={{ color: '#dc2626' }}>*</span>
                  <input
                    type="number"
                    min="1"
                    required
                    value={quantity}
                    onChange={e => setQuantity(parseFloat(e.target.value) || 1)}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', marginTop: '4px' }}
                  />
                </label>

                <label style={{ fontSize: '13px', fontWeight: 500 }}>
                  Unit of Measure <span style={{ color: '#dc2626' }}>*</span>
                  <select
                    value={unitOfMeasure}
                    onChange={e => setUnitOfMeasure(e.target.value)}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', marginTop: '4px', background: '#ffffff' }}
                  >
                    <option value="Nos">Nos (Units)</option>
                    <option value="Sets">Sets</option>
                    <option value="Kgs">Kilograms (Kg)</option>
                    <option value="Meters">Meters</option>
                    <option value="Liters">Liters</option>
                    <option value="Boxes">Boxes</option>
                  </select>
                </label>

                <label style={{ fontSize: '13px', fontWeight: 500 }}>
                  Category Type
                  <select
                    value={classification}
                    onChange={e => setClassification(e.target.value)}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', marginTop: '4px', background: '#ffffff' }}
                  >
                    <option value="Consumable">Consumable Material</option>
                    <option value="Asset">Capital Equipment (CapEx)</option>
                    <option value="Service">Maintenance / Service</option>
                  </select>
                </label>
              </div>

              {/* Row 5: Department Budget Head & Pricing Policy Notice */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '10px' }}>
                <label style={{ fontSize: '13px', fontWeight: 500 }}>
                  Department Budget Head <span style={{ color: '#dc2626' }}>*</span>
                  <input
                    type="text"
                    required
                    placeholder="e.g. MAINT-SPIN-2026-Q4"
                    value={budgetHead}
                    onChange={e => setBudgetHead(e.target.value)}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', marginTop: '4px' }}
                  />
                </label>
                <div style={{ background: '#f8fafc', padding: '10px 14px', borderRadius: '6px', border: '1px solid #e2e8f0', fontSize: '12px', color: '#475569', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Shield size={16} color="#123f91" />
                  <span>
                    <strong>Procurement Policy:</strong> Material prices are not entered at demand stage. Official pricing & competitive quotations will be gathered and evaluated by the Procurement Department (Stage 3).
                  </span>
                </div>
              </div>

              {/* Row 6: Purpose & Urgency */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                <label style={{ fontSize: '13px', fontWeight: 500 }}>
                  Priority Level
                  <select
                    value={urgency}
                    onChange={e => setUrgency(e.target.value)}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', marginTop: '4px', background: '#ffffff' }}
                  >
                    <option value="Normal">Normal</option>
                    <option value="Urgent">Urgent</option>
                    <option value="Emergency">Emergency (Plant Breakdown / Safety)</option>
                  </select>
                </label>

                <label style={{ fontSize: '13px', fontWeight: 500 }}>
                  Required By Date
                  <input
                    type="date"
                    value={requiredDate}
                    onChange={e => setRequiredDate(e.target.value)}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', marginTop: '4px' }}
                  />
                </label>
              </div>

              <label style={{ fontSize: '13px', fontWeight: 500 }}>
                Reason & Purpose of Purchase <span style={{ color: '#dc2626' }}>*</span>
                <textarea
                  rows={2}
                  required
                  placeholder="Specify genuine operational reason why this purchase is required..."
                  value={businessPurpose}
                  onChange={e => setBusinessPurpose(e.target.value)}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', marginTop: '4px' }}
                />
              </label>

              {/* Anti-splitting reminder notice */}
              <div style={{ background: '#f8fafc', padding: '10px 12px', borderRadius: '6px', border: '1px solid #e2e8f0', fontSize: '12px', color: '#64748b' }}>
                <b>Purchasing Policy:</b> Consolidate your departmental monthly or project requirements into single requests where possible.
              </div>

              {/* Modal Buttons */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '8px' }}>
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => setCreateModal(false)}
                  disabled={submitting}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => handleCreateSubmit(true)}
                  disabled={submitting}
                >
                  Save Draft
                </button>
                <button
                  type="button"
                  className="button primary"
                  onClick={() => handleCreateSubmit(false)}
                  disabled={submitting}
                >
                  {submitting ? 'Submitting...' : 'Submit Purchase Request'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: FORM 2 - ADMIN DEPARTMENT REVIEW */}
      {reviewModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.6)',
          backdropFilter: 'blur(3px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: '20px'
        }}>
          <div style={{
            background: '#ffffff',
            borderRadius: '12px',
            width: '100%',
            maxWidth: '560px',
            padding: '24px',
            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)',
            border: '1px solid #cbd5e1'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 700, color: '#0f172a' }}>
                  Admin Review & Store Check (Form 2)
                </h3>
                <small style={{ color: '#64748b' }}>Verify inventory in stores and confirm budget availability</small>
              </div>
              <span style={{ fontSize: '12px', fontWeight: 700, color: '#123f91' }}>{reviewModal.file_number}</span>
            </div>

            {/* Demand Summary with Budget Head & Warehouse Stock Status */}
            {(() => {
              const parsedRev = parseBusinessPurpose(reviewModal.business_purpose);
              return (
                <div style={{ background: '#f8fafc', padding: '12px 14px', borderRadius: '8px', fontSize: '13px', marginBottom: '16px', border: '1px solid #e2e8f0' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '8px', marginBottom: '8px' }}>
                    <div><b>Department:</b> {reviewModal.department} | <b>Requester:</b> {reviewModal.requester_name}</div>
                    <div><b>Budget Head / Code:</b> <span style={{ color: '#047857', fontWeight: 700 }}>{reviewModal.budget_reference || parsedRev.budgetHead || 'OPEX-WEAV-2026'}</span></div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '8px', marginBottom: '8px' }}>
                    <div><b>Warehouse Stock Status:</b> <span style={{ color: '#1e40af', fontWeight: 600 }}>Nil in Central Stores (Stock Checked)</span></div>
                    <div><b>Estimated Cost:</b> {(reviewModal.estimated_amount > 0 && !reviewModal.current_stage.includes('Stage 1') && !reviewModal.current_stage.includes('Stage 2')) ? `PKR ${reviewModal.estimated_amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}` : <span style={{ color: '#64748b', fontStyle: 'italic' }}>Pending Procurement Sourcing (Stage 3)</span>}</div>
                  </div>
                  <div style={{ marginTop: '4px', color: '#475569' }}><b>Item & Purpose:</b> {parsedRev.itemDetails ? `${parsedRev.itemDetails} — ` : ''}{parsedRev.mainPurpose}</div>
                </div>
              );
            })()}

            {/* Form 2 Particulars */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', fontSize: '13px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={demandVerified}
                  onChange={e => setDemandVerified(e.target.checked)}
                  style={{ width: '16px', height: '16px' }}
                />
                Items checked: Not available in central warehouse stores & need is genuine
              </label>

              <label style={{ fontWeight: 500 }}>
                Admin Review Justification <span style={{ color: '#dc2626' }}>*</span>
                <textarea
                  rows={3}
                  required
                  placeholder="Record store check findings, budget status, and recommendation..."
                  value={adminJustification}
                  onChange={e => setAdminJustification(e.target.value)}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', marginTop: '6px' }}
                />
              </label>

              <label style={{ fontWeight: 500 }}>
                Admin Decision
                <select
                  value={adminDecision}
                  onChange={e => setAdminDecision(e.target.value as any)}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', marginTop: '6px', background: '#ffffff' }}
                >
                  <option value="APPROVED">Approve & Forward to Procurement (Ready for Quotes)</option>
                  <option value="RETURNED">Return to Requester (Needs Clarification / Correction)</option>
                  <option value="REJECTED">Reject Demand (Item already available in stock or not justified)</option>
                </select>
              </label>
            </div>

            {/* Decision Action Buttons */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '20px' }}>
              <button
                type="button"
                className="button secondary"
                onClick={() => setReviewModal(null)}
                disabled={reviewing}
              >
                Cancel
              </button>
              <button
                type="button"
                className="button primary"
                style={{
                  backgroundColor: adminDecision === 'APPROVED' ? '#059669' : adminDecision === 'RETURNED' ? '#7c3aed' : '#dc2626',
                  borderColor: adminDecision === 'APPROVED' ? '#059669' : adminDecision === 'RETURNED' ? '#7c3aed' : '#dc2626'
                }}
                onClick={handleAdminReviewSubmit}
                disabled={reviewing || !adminJustification.trim()}
              >
                {reviewing ? 'Processing...' : `Submit Form 2 (${adminDecision})`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: VIEW REQUISITION DETAILS & TIMELINE */}
      {selectedReq && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.6)',
          backdropFilter: 'blur(3px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: '20px'
        }}>
          <div style={{
            background: '#ffffff',
            borderRadius: '12px',
            width: '100%',
            maxWidth: '680px',
            maxHeight: '90vh',
            overflowY: 'auto',
            padding: '24px',
            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)',
            border: '1px solid #cbd5e1'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 700 }}>{selectedReq.file_number}</h3>
                <span style={{ fontSize: '12px', color: '#64748b' }}>{selectedReq.company} • {selectedReq.department}</span>
              </div>
              <ProcurementStatusBadge status={selectedReq.approval_status} />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', fontSize: '13px' }}>
              {/* Form 1 Snapshot */}
              {(() => {
                const parsed = parseBusinessPurpose(selectedReq.business_purpose);
                return (
                  <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '10px', overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
                    <div style={{ background: '#f8fafc', padding: '10px 14px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontWeight: 700, color: '#123f91', fontSize: '12px' }}>Form 1 Particulars (Demand Raise)</span>
                      {parsed.quantity && (
                        <span style={{ fontSize: '11px', background: '#e0f2fe', color: '#0369a1', padding: '2px 8px', borderRadius: '4px', fontWeight: 600 }}>
                          Qty: {parsed.quantity}
                        </span>
                      )}
                    </div>

                    <div style={{ padding: '12px 14px' }}>
                      <div style={{ fontSize: '11px', fontWeight: 600, color: '#64748b', textTransform: 'uppercase', marginBottom: '4px' }}>
                        Operational Justification
                      </div>
                      <div style={{ fontSize: '13px', color: '#0f172a', lineHeight: 1.5, fontWeight: 500, background: '#f8fafc', padding: '8px 12px', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                        {parsed.mainPurpose}
                      </div>

                      {(parsed.itemDetails || parsed.specifications) && (
                        <div style={{ display: 'grid', gridTemplateColumns: parsed.itemDetails && parsed.specifications ? '1fr 1fr' : '1fr', gap: '10px', marginTop: '10px' }}>
                          {parsed.itemDetails && (
                            <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', padding: '8px 10px', borderRadius: '6px' }}>
                              <div style={{ fontSize: '10px', fontWeight: 700, color: '#15803d', textTransform: 'uppercase', marginBottom: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <Package size={11} /> Item Details
                              </div>
                              <div style={{ fontSize: '12px', fontWeight: 600, color: '#166534' }}>{parsed.itemDetails}</div>
                            </div>
                          )}
                          {parsed.specifications && (
                            <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', padding: '8px 10px', borderRadius: '6px' }}>
                              <div style={{ fontSize: '10px', fontWeight: 700, color: '#1d4ed8', textTransform: 'uppercase', marginBottom: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <Layers size={11} /> Technical Specs
                              </div>
                              <div style={{ fontSize: '11px', fontWeight: 500, color: '#1e40af' }}>{parsed.specifications}</div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div style={{ padding: '10px 14px', background: '#fafbfc', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', fontSize: '12px' }}>
                      <span>Estimated Cost: <b>{(selectedReq.estimated_amount > 0 && !selectedReq.current_stage.includes('Stage 1') && !selectedReq.current_stage.includes('Stage 2')) ? `PKR ${selectedReq.estimated_amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}` : 'Pending Procurement Sourcing (Stage 3)'}</b></span>
                      <span>Classification: <b>{selectedReq.purchase_classification}</b></span>
                    </div>
                  </div>
                );
              })()}

              {/* Stage & Action Timeline */}
              <div>
                <b style={{ color: '#0f172a', display: 'block', marginBottom: '8px' }}>Approval Action History (Clause 15.1)</b>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {(selectedReq?.actions || []).map((act, index) => (
                    <div key={act.id} style={{ background: '#ffffff', border: '1px solid #e2e8f0', padding: '10px 14px', borderRadius: '8px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontWeight: 600, color: '#123f91' }}>{act.workflow_stage}</span>
                        <span style={{ fontSize: '11px', color: '#64748b' }}>{new Date(act.action_timestamp).toLocaleString()}</span>
                      </div>
                      <div style={{ marginTop: '4px', fontSize: '12px' }}>
                        <b>Action:</b> <span style={{ textTransform: 'uppercase', fontWeight: 600 }}>{act.action_type}</span> by <b>{act.action_by_name}</b> ({act.approver_role})
                      </div>
                      {act.comments && (
                        <div style={{ marginTop: '4px', fontSize: '12px', color: '#475569', fontStyle: 'italic' }}>
                          "{act.comments}"
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '20px' }}>
              {selectedReq.approval_status === 'Returned' && (
                <button
                  type="button"
                  className="button primary"
                  style={{ background: '#d97706', border: 'none', color: '#fff', display: 'flex', alignItems: 'center', gap: '6px' }}
                  onClick={() => {
                    const target = selectedReq;
                    setSelectedReq(null);
                    handleOpenResubmitModal(target);
                  }}
                >
                  <Edit3 size={14} /> Edit & Resubmit Demand
                </button>
              )}
              <button
                type="button"
                className="button secondary"
                onClick={() => setSelectedReq(null)}
              >
                Close Details
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: EDIT & RESUBMIT RETURNED DEMAND */}
      {resubmitModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.6)',
          backdropFilter: 'blur(3px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: '20px'
        }}>
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '12px',
            maxWidth: '650px',
            width: '100%',
            maxHeight: '90vh',
            overflowY: 'auto',
            padding: '24px',
            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #e2e8f0', paddingBottom: '12px', marginBottom: '16px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: '#0f172a' }}>
                  Edit & Resubmit Purchase Request
                </h3>
                <span style={{ fontSize: '12px', color: '#64748b' }}>
                  {resubmitModal.file_number} • {resubmitModal.department} ({resubmitModal.company})
                </span>
              </div>
              <span style={{ background: '#fef3c7', color: '#b45309', border: '1px solid #fde68a', padding: '3px 10px', borderRadius: '12px', fontSize: '12px', fontWeight: 600 }}>
                Status: Returned
              </span>
            </div>

            {/* Alert banner displaying return info */}
            <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: '8px', padding: '12px 14px', marginBottom: '16px', display: 'flex', gap: '10px' }}>
              <AlertTriangle size={20} color="#b45309" style={{ flexShrink: 0, marginTop: '2px' }} />
              <div style={{ fontSize: '12px', color: '#92400e' }}>
                <span style={{ fontWeight: 700 }}>This purchase request was returned by Department Head for revision.</span>
                <p style={{ margin: '4px 0 0 0' }}>
                  Please update the detailed technical specifications below. Upon resubmission, the file will be routed back to Department Head (Stage 1) for endorsement.
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <label>
                <span style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                  Detailed Technical Specifications *
                </span>
                <textarea
                  className="input"
                  rows={4}
                  value={editSpecs}
                  onChange={(e) => setEditSpecs(e.target.value)}
                  placeholder="e.g. Operating pressure 210 Bar, 24V DC Solenoid, Viton seals for Weaving Loom Section 2"
                  style={{ width: '100%', fontFamily: 'inherit', resize: 'vertical' }}
                />
              </label>

              <label>
                <span style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                  Operational Purpose & Justification
                </span>
                <textarea
                  className="input"
                  rows={3}
                  value={editPurpose}
                  onChange={(e) => setEditPurpose(e.target.value)}
                  placeholder="Specify genuine operational reason why this purchase is required..."
                  style={{ width: '100%', fontFamily: 'inherit', resize: 'vertical' }}
                />
              </label>

              <label>
                <span style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                  Resubmission Notes for HOD
                </span>
                <input
                  type="text"
                  className="input"
                  value={resubmitRemarks}
                  onChange={(e) => setResubmitRemarks(e.target.value)}
                  placeholder="e.g. Updated specifications per HOD review. Resubmitting for endorsement."
                  style={{ width: '100%' }}
                />
              </label>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '20px', borderTop: '1px solid #e2e8f0', paddingTop: '16px' }}>
              <button
                type="button"
                className="button secondary"
                onClick={() => setResubmitModal(null)}
                disabled={resubmitting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="button primary"
                style={{ backgroundColor: '#16a34a', borderColor: '#16a34a' }}
                onClick={handleResubmitSubmit}
                disabled={resubmitting || !editSpecs.trim()}
              >
                {resubmitting ? 'Resubmitting...' : 'Resubmit for Approval (Stage 1)'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
