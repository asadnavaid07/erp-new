import React, { useState, useEffect } from 'react';
import {
  FileCheck2,
  CheckCircle2,
  Clock,
  AlertTriangle,
  XCircle,
  ArrowRight,
  RotateCcw,
  Shield,
  UserCheck,
  Building2,
  Calendar,
  Layers,
  Search,
  Eye,
  Send,
  Plus,
  RefreshCw,
  GitBranch,
  ArrowLeftRight,
  FileText,
  Package,
  Award,
  Scale,
  History,
  ChevronDown,
  ChevronUp,
  Download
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

  // Regular expression to match bracketed tokens: [Item Details]:, [Specifications]:, [Quantity]:, [Budget Head]:
  const itemMatch = raw.match(/\[Item Details\]:\s*([^\[\n]+(?:\n(?!\s*\[)[^\[\n]+)*)/i);
  const specMatch = raw.match(/\[Specifications\]:\s*([^\[\n]+(?:\n(?!\s*\[)[^\[\n]+)*)/i);
  const qtyMatch = raw.match(/\[Quantity\]:\s*([^\[\n]+)/i);
  const budgetMatch = raw.match(/\[Budget Head\]:\s*([^\[\n]+)/i);

  // Extract the main business purpose (text prior to any [Token]:)
  const tokenIdx = raw.search(/\[(?:Item Details|Specifications|Quantity|Budget Head)\]:/i);
  let mainPurpose = tokenIdx !== -1 ? raw.substring(0, tokenIdx).trim() : raw.trim();

  // Strip leading "Business Purpose:" if present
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
  ApprovalActionPayload,
  ComparativeStatement,
  ComparativeStatementItem,
  DelegationCreatePayload,
  DelegationItem,
  RequisitionItem,
  VisualWorkflowStep,
  createApprovalDelegation,
  executeApprovalAction,
  fetchApprovalDelegations,
  fetchComparativeStatement,
  fetchComparativeStatements,
  fetchPendingApprovals,
  fetchWorkflowSteps
} from '../procurementService';
import { ProcurementStatusBadge } from './ProcurementStatusBadge';

interface Props {
  company: string;
  onRefresh: () => void;
  notify: (msg: string) => void;
  requisitions?: RequisitionItem[];
  persona?: string;
  currentUser?: any;
  initialStageFilter?: string;
}

const PERSONA_ALLOWED_STAGES: Record<string, string[]> = {
  DEPT_HEAD: [],
  ADMIN: ['Stage 2', 'Stage 7'],
  PROCUREMENT: ['Stage 3', 'Stage 8'],
  FINANCE: ['Stage 4', 'Stage 6'],
  HIGHER_MGMT: ['Stage 5']
};

const STAGE_LABELS: Record<string, string> = {
  MY_STAGES: 'All My Stages',
  All: 'All Stages',
  'Stage 2': 'Stage 2: Stock & Budget Review',
  'Stage 3': 'Stage 3: Procurement Sourcing',
  'Stage 4': 'Stage 4: CFO Financial Review',
  'Stage 5': 'Stage 5: Executive Board Approval',
  'Stage 6': 'Stage 6: Finance Funds Lock',
  'Stage 7': 'Stage 7: Final Audit Before PO',
  'Stage 8': 'Stage 8: Ready for Purchase Order',
  'Stage 9': 'Stage 9: Completed Files'
};

function defaultStageForPersona(persona?: string): string {
  if (persona === 'FINANCE' || persona === 'ADMIN' || persona === 'PROCUREMENT') return 'MY_STAGES';
  if (persona === 'HIGHER_MGMT') return 'Stage 5';
  return 'All';
}

export const ApprovalEngineTab: React.FC<Props> = ({
  company,
  onRefresh,
  notify,
  requisitions,
  persona,
  currentUser,
  initialStageFilter
}) => {
  const [pendingFiles, setPendingFiles] = useState<RequisitionItem[]>([]);
  const [delegations, setDelegations] = useState<DelegationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [stageFilter, setStageFilter] = useState(() => initialStageFilter || defaultStageForPersona(persona));
  const [searchQuery, setSearchQuery] = useState('');

  // Auto-focus on relevant stage based on persona
  useEffect(() => {
    setStageFilter(initialStageFilter || defaultStageForPersona(persona));
  }, [persona, initialStageFilter]);

  // Modals state
  const [actionModalFile, setActionModalFile] = useState<RequisitionItem | null>(null);
  const [activeCS, setActiveCS] = useState<ComparativeStatement | null>(null);
  const [loadingCS, setLoadingCS] = useState(false);
  const [visualModalFile, setVisualModalFile] = useState<RequisitionItem | null>(null);
  const [visualSteps, setVisualSteps] = useState<VisualWorkflowStep[]>([]);
  const [delegationModal, setDelegationModal] = useState(false);

  // Dropdown collapse states for prior workflow history in CFO & CEO reviews
  const [showPriorHistoryCfo, setShowPriorHistoryCfo] = useState<boolean>(false);
  const [showPriorHistoryCeo, setShowPriorHistoryCeo] = useState<boolean>(false);

  // Lightbox preview modal for vendor quotation documents
  const [previewQuotationModal, setPreviewQuotationModal] = useState<{ url: string; title: string; filename?: string } | null>(null);

  // Action form state
  const [selectedAction, setSelectedAction] = useState<'APPROVE' | 'RETURN' | 'REJECT'>('APPROVE');
  const [approverName, setApproverName] = useState('Tariq Mahmood (Procurement Manager)');
  const [approverRole, setApproverRole] = useState('PROCUREMENT_MANAGER');
  const [comments, setComments] = useState('');
  const [returnToStage, setReturnToStage] = useState('');
  const [delegationRef, setDelegationRef] = useState('');
  const [submittingAction, setSubmittingAction] = useState(false);

  // Stage-specific checklist state
  const [sourcingChecklist, setSourcingChecklist] = useState({ rfq_issued: true, min_3_quotes: true, cs_prepared: true });
  const [cfoChecklist, setCfoChecklist] = useState({ budget_cleared: true, payment_terms_verified: true, tax_reviewed: true });
  const [execChecklist, setExecChecklist] = useState({ chairman_signed: true, ceo_signed: true, director_signed: true, is_delegated: false });
  const [financeCommitment, setFinanceCommitment] = useState({
    higher_mgmt_verified: true,
    funds_reserved: true,
    reservation_amount: 820000,
    commitment_ref: 'CV-2026-SPIN-044'
  });
  const [adminAudit, setAdminAudit] = useState({ forms_verified: true, po_release_authorized: true });

  // New Delegation form state
  const [newDelgRole, setNewDelgRole] = useState('GROUP_CEO');
  const [newDelgOriginalId, setNewDelgOriginalId] = useState(10);
  const [newDelgDelegateId, setNewDelgDelegateId] = useState(77);
  const [newDelgStartDate, setNewDelgStartDate] = useState('');
  const [newDelgEndDate, setNewDelgEndDate] = useState('');
  const [newDelgReason, setNewDelgReason] = useState('');
  const [submittingDelg, setSubmittingDelg] = useState(false);

  const loadApprovalsData = async () => {
    setLoading(true);
    const filter = (stageFilter === 'All' || stageFilter === 'MY_STAGES') ? undefined : stageFilter;
    const [files, delgs] = await Promise.all([
      fetchPendingApprovals(filter),
      fetchApprovalDelegations()
    ]);
    const allowedStages = persona ? PERSONA_ALLOWED_STAGES[persona] : undefined;
    const scopedFiles = (stageFilter === 'MY_STAGES' && allowedStages)
      ? (files || []).filter(f => allowedStages.some(st => (f?.current_stage || '').includes(st)))
      : (files || []);
    setPendingFiles(scopedFiles);
    setDelegations(delgs);
    setLoading(false);
  };

  useEffect(() => {
    loadApprovalsData();
  }, [stageFilter]);

  const handleOpenActionModal = (file: RequisitionItem) => {
    setActionModalFile(file);
    setSelectedAction('APPROVE');
    setComments('');
    setReturnToStage('');
    setDelegationRef('');
    setActiveCS(null);

    // If file is at Stage 4 (CFO) or Stage 5 (CEO), load evaluated Form 3 comparative quotations
    if ((file?.current_stage || '').includes('Stage 4') || (file?.current_stage || '').includes('Stage 5')) {
      setLoadingCS(true);
      const csId = file.related_comparative_statement_id;
      const fetchPromise = csId 
        ? fetchComparativeStatement(csId).then(cs => cs ? [cs] : [])
        : fetchComparativeStatements(file.id);

      fetchPromise.then(res => {
        if (res && res.length > 0) {
          setActiveCS(res[0]);
        } else {
          return fetchComparativeStatements().then(all => {
            const matched = all.find(cs =>
              cs.approval_file_id === file.id ||
              cs.rfq_reference === `RFQ-${file.file_number}` ||
              (cs.statement_number && file.actions?.some(a => (a.comments || '').includes(cs.statement_number)))
            );
            if (matched) setActiveCS(matched);
          });
        }
      }).catch(err => {
        console.error('Failed to load Comparative Statement for Form 4 review:', err);
      }).finally(() => {
        setLoadingCS(false);
      });
    }

    // Pre-populate approver identity based on current user / persona / stage
    if ((file?.current_stage || '').includes('Stage 2')) {
      setApproverName('Syed Ali Shah (Admin Manager)');
      setApproverRole('ADMIN_OFFICER');
      setReturnToStage('Stage 1: Requesting Department');
      setComments('Admin gatekeeping verified. Department quota and Form 1 checked. Forwarded to Procurement.');
    } else if ((file?.current_stage || '').includes('Stage 6')) {
      setApproverName('Farhan Zaidi (CFO & Finance Head)');
      setApproverRole('CFO');
      setReturnToStage('Stage 5: Higher Management');
      setComments('Funds locked in corporate treasury ledger. Payment guaranteed upon 3-way match.');
      setFinanceCommitment({
        higher_mgmt_verified: true,
        funds_reserved: true,
        reservation_amount: Number(file.estimated_amount) || 820000,
        commitment_ref: 'CV-2026-SPIN-044'
      });
    } else if ((file?.current_stage || '').includes('Stage 7')) {
      setApproverName('Syed Ali Shah (Admin Manager)');
      setApproverRole('ADMIN_OFFICER');
      setReturnToStage('Stage 6: Reverse to Finance');
      setComments('All Forms 1 to 6 verified in original file. Cleared for Purchase Order release.');
    } else if ((file?.current_stage || '').includes('Stage 8')) {
      setApproverName('Bilal Ahmed (Director Procurement)');
      setApproverRole('PROCUREMENT_MANAGER');
      setReturnToStage('Stage 7: Reverse to Admin');
      setComments('Official PO authorization (Form 8) verified against approved comparative statement and funds reservation.');
    } else if (currentUser?.username === 'cfo' || persona === 'FINANCE') {
      setApproverName('Farhan Zaidi (CFO)');
      setApproverRole('CFO');
      setReturnToStage('Stage 3: Procurement Department');
    } else if (currentUser?.username === 'ceo' || persona === 'HIGHER_MGMT') {
      setApproverName('Mian Muhammad (Group CEO)');
      setApproverRole('GROUP_CEO');
      setReturnToStage('Stage 4: CFO Review');
    } else if (currentUser?.username === 'procurement' || persona === 'PROCUREMENT') {
      setApproverName('Bilal Ahmed (Director Procurement)');
      setApproverRole('PROCUREMENT_MANAGER');
      setReturnToStage('Stage 2: Admin Department');
    } else if (currentUser?.username === 'admin_officer' || persona === 'ADMIN') {
      setApproverName('Syed Ali Shah (Admin Manager)');
      setApproverRole('ADMIN_OFFICER');
      setReturnToStage('Stage 6: Reverse to Finance');
    } else if (currentUser?.username === 'dept_head' || persona === 'DEPT_HEAD') {
      setApproverName('Muhammad Usman (Head of Production)');
      setApproverRole('DEPT_HEAD');
      setReturnToStage('Stage 1: Requesting Department');
    } else {
      if ((file?.current_stage || '').includes('Stage 3')) {
        setApproverName('Bilal Ahmed (Director Procurement)');
        setApproverRole('PROCUREMENT_MANAGER');
        setReturnToStage('Stage 2: Admin Department');
      } else if ((file?.current_stage || '').includes('Stage 4')) {
        setApproverName('Farhan Zaidi (Chief Financial Officer)');
        setApproverRole('CFO');
        setReturnToStage('Stage 3: Procurement Department');
      } else if ((file?.current_stage || '').includes('Stage 5')) {
        setApproverName('Mian Muhammad (Group CEO)');
        setApproverRole('GROUP_CEO');
        setReturnToStage('Stage 4: CFO Review');
      } else if ((file?.current_stage || '').includes('Stage 6')) {
        setApproverName('Farhan Zaidi (CFO & Finance Head)');
        setApproverRole('FINANCE_OFFICER');
        setReturnToStage('Stage 5: Higher Management');
      } else if ((file?.current_stage || '').includes('Stage 7')) {
        setApproverName('Syed Ali Shah (Admin Manager)');
        setApproverRole('ADMIN_OFFICER');
        setReturnToStage('Stage 6: Reverse to Finance');
      } else if ((file?.current_stage || '').includes('Stage 8')) {
        setApproverName('Bilal Ahmed (Director Procurement)');
        setApproverRole('PROCUREMENT_MANAGER');
        setReturnToStage('Stage 7: Reverse to Admin');
      }
    }
  };

  const handleOpenVisualModal = async (file: RequisitionItem) => {
    setVisualModalFile(file);
    const steps = await fetchWorkflowSteps(file.id);
    setVisualSteps(steps);
  };

  const handleExecuteAction = async () => {
    if (!actionModalFile) return;

    if ((selectedAction === 'RETURN' || selectedAction === 'REJECT') && !comments.trim()) {
      notify('Mandatory comments must be provided when returning or rejecting a requisition.');
      return;
    }

    setSubmittingAction(true);
    const payload: ApprovalActionPayload = {
      action: selectedAction,
      action_by_user_id: currentUser?.id || 99,
      action_by_name: approverName,
      approver_role: approverRole,
      comments: comments.trim() || undefined,
      return_to_stage: selectedAction === 'RETURN' ? (returnToStage || undefined) : undefined,
      delegation_reference: delegationRef.trim() || undefined,
      form3_checklist: sourcingChecklist,
      form4_cfo_data: cfoChecklist,
      form5_exec_signatures: execChecklist,
      form6_finance_commitment: financeCommitment,
      form7_admin_audit: adminAudit
    };

    const res = await executeApprovalAction(actionModalFile.id, payload);
    setSubmittingAction(false);

    if (res.success && res.data) {
      notify(`Action ${selectedAction} completed! File ${res.data.file_number} moved to ${res.data.current_stage}.`);
      setActionModalFile(null);
      loadApprovalsData();
      onRefresh();
    } else {
      notify(`Error: ${res.error || 'Failed to execute action'}`);
    }
  };

  const handleCreateDelegation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDelgStartDate || !newDelgEndDate || !newDelgReason.trim()) {
      notify('Please fill in all required delegation fields.');
      return;
    }

    setSubmittingDelg(true);
    const payload: DelegationCreatePayload = {
      original_approver_id: newDelgOriginalId,
      delegate_user_id: newDelgDelegateId,
      applicable_role: newDelgRole,
      company,
      start_date: new Date(newDelgStartDate).toISOString(),
      end_date: new Date(newDelgEndDate).toISOString(),
      delegation_reason: newDelgReason
    };

    const res = await createApprovalDelegation(payload);
    setSubmittingDelg(false);

    if (res.success && res.data) {
      notify(`Delegation ${res.data.delegation_number} registered successfully!`);
      setDelegationModal(false);
      setNewDelgReason('');
      loadApprovalsData();
    } else {
      notify(`Error: ${res.error || 'Failed to create delegation'}`);
    }
  };

  const filteredFiles = (pendingFiles || []).filter(f => {
    if (!searchQuery) return true;
    const q = (searchQuery || '').toLowerCase();
    return (
      (f?.file_number || '').toLowerCase().includes(q) ||
      (f?.requester_name || '').toLowerCase().includes(q) ||
      (f?.department || '').toLowerCase().includes(q) ||
      (f?.procurement_category || '').toLowerCase().includes(q) ||
      (f?.business_purpose || '').toLowerCase().includes(q)
    );
  });

  const forwardPendingCount = (pendingFiles || []).filter(f => ((f?.current_stage || '').includes('Stage 3') || (f?.current_stage || '').includes('Stage 4') || (f?.current_stage || '').includes('Stage 5'))).length;
  const reversePendingCount = (pendingFiles || []).filter(f => ((f?.current_stage || '').includes('Stage 6') || (f?.current_stage || '').includes('Stage 7') || (f?.current_stage || '').includes('Stage 8'))).length;
  const activeDelegationsCount = (delegations || []).filter(d => d?.is_active).length;

  return (
    <div className="procSection">
      {/* KPI Cards */}
      <div className="procKpiGrid">
        <div className="procKpiCard kpiBlue">
          <span className="procKpiLabel">Total In Review</span>
          <span className="procKpiValue">{pendingFiles.length} Pending Actions</span>
          <span className="procKpiSub">Across all approval stages</span>
        </div>

        <div className="procKpiCard kpiBlue">
          <span className="procKpiLabel">Sourcing & Management</span>
          <span className="procKpiValue">{forwardPendingCount} Files</span>
          <span className="procKpiSub">Procurement & executive review</span>
        </div>

        <div className="procKpiCard kpiAmber">
          <span className="procKpiLabel">Finance & Admin Audit</span>
          <span className="procKpiValue">{reversePendingCount} Files</span>
          <span className="procKpiSub">Funds reservation & final check</span>
        </div>

        <div className="procKpiCard kpiGreen">
          <span className="procKpiLabel">Stand-in Approvers</span>
          <span className="procKpiValue">{activeDelegationsCount} Active</span>
          <span className="procKpiSub">Authorized delegations</span>
        </div>
      </div>

      {/* Stage queue header */}
      <div className="procCard" style={{ padding: '20px 24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: '#152b43', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <FileCheck2 size={20} color="#123f91" /> {stageFilter === 'All'
                ? 'Approvals & Sign-off Centre'
                : stageFilter === 'MY_STAGES'
                ? (persona === 'FINANCE'
                  ? 'CFO Scrutiny & Funds Reservation'
                  : persona === 'ADMIN'
                  ? 'Admin Review & Approvals'
                  : persona === 'PROCUREMENT'
                  ? 'Procurement Approvals & Sourcing'
                  : 'Approvals & Sign-off Centre')
                : ({
                'Stage 2': 'Stock & Budget Review (Stage 2)',
                'Stage 3': 'Procurement Sourcing',
                'Stage 4': 'CFO Financial Review',
                'Stage 5': 'Executive Board Approval',
                'Stage 6': 'Finance Funds Lock',
                'Stage 7': 'Final Audit Before PO (Stage 7)',
                'Stage 8': 'Ready for Purchase Order',
                'Stage 9': 'Completed Files'
              } as Record<string, string>)[stageFilter] || 'Approvals & Sign-off Centre'}
            </h2>
            <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#64778d' }}>
              {(stageFilter === 'All' || stageFilter === 'MY_STAGES')
                ? 'Review pending purchase files, verify requirements, and grant digital sign-offs for your department.'
                : `Review purchase files in ${stageFilter} and complete the actions authorized for your role.`}
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <button
              type="button"
              className="button secondary"
              onClick={() => setDelegationModal(true)}
              style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', padding: '8px 14px' }}
            >
              <UserCheck size={15} /> Delegations ({activeDelegationsCount})
            </button>
            <button
              type="button"
              className="button secondary"
              onClick={loadApprovalsData}
              disabled={loading}
              style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', padding: '8px 14px' }}
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh Queue
            </button>
          </div>
        </div>

        {/* Stage Switcher Pills (hidden when role has only 1 stage, e.g. CEO Stage 5) */}
        {(() => {
          const allowed = persona ? PERSONA_ALLOWED_STAGES[persona] : undefined;
          if (allowed && allowed.length <= 1) return null;
          const stageOptions = allowed && allowed.length > 1
            ? ['MY_STAGES', ...allowed]
            : allowed
            ? allowed
            : ['All', 'Stage 2', 'Stage 3', 'Stage 4', 'Stage 5', 'Stage 6', 'Stage 7', 'Stage 8', 'Stage 9'];
          return (
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', borderTop: '1px solid #eef3f8', paddingTop: '12px' }}>
              {stageOptions.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStageFilter(st)}
                  style={{
                    padding: '6px 13px',
                    borderRadius: '20px',
                    fontSize: '12px',
                    fontWeight: 600,
                    border: 'none',
                    cursor: 'pointer',
                    background: stageFilter === st ? '#123f91' : '#f1f5f9',
                    color: stageFilter === st ? '#ffffff' : '#475569',
                    transition: 'all 0.15s ease'
                  }}
                >
                  {STAGE_LABELS[st] || st}
                </button>
              ))}
            </div>
          );
        })()}

      </div>

      {/* Approvals Table */}
      <div className="procCard" style={{ overflow: 'hidden' }}>
        <div className="procCardHead">
          <div className="procSearchInputWrap" style={{ width: '320px' }}>
            <Search size={15} />
            <input
              type="text"
              placeholder="Search file #, requester, purpose..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="procSearchInput"
            />
          </div>
          <span style={{ fontSize: '12px', color: '#64778d' }}>
            Showing <strong>{filteredFiles.length}</strong> pending requisition files
          </span>
        </div>

        {loading ? (
          <div style={{ padding: '40px', textAlign: 'center', color: '#64778d' }}>
            <RefreshCw size={24} className="animate-spin" style={{ margin: '0 auto 8px auto' }} />
            Loading pending approvals...
          </div>
        ) : filteredFiles.length === 0 ? (
          <div style={{ padding: '48px 24px', textAlign: 'center' }}>
            <CheckCircle2 size={36} color="#059669" style={{ margin: '0 auto 12px auto' }} />
            <h3 style={{ margin: '0 0 6px 0', fontSize: '16px', color: '#152b43' }}>No Files Pending Review in this Stage</h3>
            <p style={{ margin: 0, fontSize: '13px', color: '#64778d' }}>
              All requisitions in this approval stage have been reviewed and advanced.
            </p>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="procTable">
              <thead>
                <tr>
                  <th>File / Requisition #</th>
                  <th>Requester & Dept</th>
                  <th>Category & Purpose</th>
                  <th>Est. Amount (PKR)</th>
                  <th>Current Approval Stage</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right', position: 'sticky', right: 0, background: '#f8fafc', zIndex: 2, boxShadow: '-3px 0 6px rgba(0,0,0,0.06)' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredFiles.map((file) => {
                  const isReverse = (file?.current_stage || '').includes('Stage 6') || (file?.current_stage || '').includes('Stage 7') || (file?.current_stage || '').includes('Stage 8');
                  return (
                    <tr key={file.id} style={{ borderBottom: '1px solid #f1f5f9', background: '#ffffff' }}>
                      <td style={{ padding: '10px 12px' }}>
                        <div style={{ fontWeight: 600, color: '#123f91' }}>{file.file_number}</div>
                        <div style={{ fontSize: '11px', color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '4px', marginTop: '2px' }}>
                          <Clock size={11} /> {new Date(file.created_at).toLocaleDateString()}
                        </div>
                      </td>

                      <td style={{ padding: '10px 12px' }}>
                        <div style={{ fontWeight: 600, color: '#0f172a' }}>{file.requester_name}</div>
                        <div style={{ fontSize: '12px', color: '#64748b' }}>{file.department}</div>
                      </td>

                      {(() => {
                        const parsed = parseBusinessPurpose(file.business_purpose);
                        return (
                          <td style={{ padding: '10px 12px', maxWidth: '280px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                              <span style={{ fontSize: '11px', padding: '2px 6px', background: '#e0f2fe', borderRadius: '4px', color: '#0369a1', fontWeight: 600 }}>
                                {file.procurement_category}
                              </span>
                              {parsed.quantity && (
                                <span style={{ fontSize: '10px', padding: '1px 5px', background: '#f1f5f9', borderRadius: '4px', color: '#475569', fontWeight: 600 }}>
                                  Qty: {parsed.quantity}
                                </span>
                              )}
                            </div>
                            <div
                              style={{ fontSize: '12px', fontWeight: 600, color: '#0f172a', marginTop: '4px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                              title={parsed.mainPurpose}
                            >
                              {parsed.mainPurpose}
                            </div>
                            {parsed.itemDetails && (
                              <div
                                style={{ fontSize: '11px', color: '#64748b', marginTop: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'flex', alignItems: 'center', gap: '4px' }}
                                title={parsed.itemDetails}
                              >
                                <span style={{ color: '#0369a1' }}>•</span> {parsed.itemDetails}
                              </div>
                            )}
                          </td>
                        );
                      })()}

                      <td style={{ padding: '10px 12px' }}>
                        <div style={{ fontWeight: 700, color: '#0f172a' }}>
                          {(file?.current_stage || '').includes('Stage 1') || (file?.current_stage || '').includes('Stage 2') || !file?.estimated_amount || file.estimated_amount === 0 ? (
                            <span style={{ fontSize: '11px', color: '#64748b', fontStyle: 'italic', background: '#f1f5f9', padding: '2px 6px', borderRadius: '4px' }}>
                              Pending Sourcing
                            </span>
                          ) : (
                            `PKR ${Number(file.estimated_amount).toLocaleString()}`
                          )}
                        </div>
                        <div style={{ fontSize: '11px', color: '#64748b' }}>{file.budget_reference || 'Standard Budget'}</div>
                      </td>

                      <td style={{ padding: '10px 12px' }}>
                        <div style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '4px 8px',
                          borderRadius: '6px',
                          fontSize: '12px',
                          fontWeight: 600,
                          background: isReverse ? '#fef3c7' : '#e0f2fe',
                          color: isReverse ? '#92400e' : '#0369a1'
                        }}>
                          {isReverse ? <RotateCcw size={13} /> : <ArrowRight size={13} />}
                          {file.current_stage}
                        </div>
                      </td>

                      <td style={{ padding: '10px 12px' }}>
                        <ProcurementStatusBadge status={file.approval_status} />
                      </td>

                      <td style={{
                        padding: '10px 12px',
                        textAlign: 'right',
                        position: 'sticky',
                        right: 0,
                        background: '#ffffff',
                        zIndex: 2,
                        boxShadow: '-3px 0 6px rgba(0,0,0,0.06)'
                      }}>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                          <button
                            type="button"
                            onClick={() => handleOpenVisualModal(file)}
                            style={{
                              padding: '6px 10px',
                              borderRadius: '6px',
                              border: '1px solid #cbd5e1',
                              background: '#ffffff',
                              color: '#475569',
                              fontSize: '12px',
                              fontWeight: 600,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '4px'
                            }}
                            title="View 9-Stage Bidirectional Progress"
                          >
                            <GitBranch size={13} /> Flow
                          </button>

                          {file.approval_status === 'Returned' ? (
                            <span style={{
                              fontSize: '11px',
                              fontWeight: 600,
                              color: '#b45309',
                              background: '#fef3c7',
                              padding: '5px 10px',
                              borderRadius: '6px',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              whiteSpace: 'nowrap'
                            }}>
                              <RotateCcw size={12} /> Returned for Revision
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleOpenActionModal(file)}
                              style={{
                                padding: '6px 14px',
                                borderRadius: '6px',
                                border: 'none',
                                background: '#123f91',
                                color: '#ffffff',
                                fontSize: '12px',
                                fontWeight: 600,
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '5px',
                                whiteSpace: 'nowrap'
                              }}
                            >
                              <CheckCircle2 size={13} /> Action ({(file?.current_stage || '').includes('Stage 2') ? 'Form 2' : (file?.current_stage || '').includes('Stage 3') ? 'Form 3' : (file?.current_stage || '').includes('Stage 4') ? 'Form 4' : (file?.current_stage || '').includes('Stage 6') ? 'Form 6' : (file?.current_stage || '').includes('Stage 7') ? 'Form 7' : (file?.current_stage || '').includes('Stage 8') ? 'Form 8' : (file?.current_stage || '').includes('Stage 9') ? 'Archived' : 'Act'})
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

      {/* ============================================================== */}
      {/* MODAL 1: STAGE ACTION EXECUTION DIALOG */}
      {/* ============================================================== */}
      {actionModalFile && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(15, 23, 42, 0.6)',
          backdropFilter: 'blur(3px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px'
        }}>
          <div style={{
            background: '#ffffff',
            borderRadius: '12px',
            maxWidth: '860px',
            width: '100%',
            maxHeight: '90vh',
            overflowY: 'auto',
            padding: '28px',
            boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)'
          }}>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '20px', borderBottom: '1px solid #e2e8f0', paddingBottom: '16px' }}>
              <div>
                <span style={{ fontSize: '11px', fontWeight: 700, color: '#123f91', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  {actionModalFile.current_stage}
                </span>
                <h3 style={{ margin: '4px 0 0 0', fontSize: '20px', fontWeight: 700, color: '#0f172a' }}>
                  Review & Action: {actionModalFile.file_number}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActionModalFile(null)}
                style={{ background: 'none', border: 'none', fontSize: '20px', cursor: 'pointer', color: '#64748b' }}
              >
                ✕
              </button>
            </div>

            {/* Requisition Particulars HD Executive Card */}
            {(() => {
              const parsed = parseBusinessPurpose(actionModalFile.business_purpose);
              return (
                <div style={{
                  background: '#ffffff',
                  borderRadius: '10px',
                  border: '1px solid #e2e8f0',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
                  marginBottom: '20px',
                  overflow: 'hidden'
                }}>
                  {/* HD Header Strip */}
                  <div style={{
                    background: 'linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)',
                    padding: '12px 16px',
                    borderBottom: '1px solid #e2e8f0',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '10px'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{
                        padding: '3px 9px',
                        background: '#123f91',
                        color: '#ffffff',
                        fontSize: '11px',
                        fontWeight: 700,
                        borderRadius: '5px',
                        letterSpacing: '0.4px',
                        textTransform: 'uppercase'
                      }}>
                        {actionModalFile.procurement_category || 'Consumables'}
                      </span>
                      <span style={{ fontSize: '13px', fontWeight: 700, color: '#0f172a' }}>
                        {actionModalFile.file_number}
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '14px', fontSize: '12px' }}>
                      <div>
                        <span style={{ color: '#64748b' }}>Requester: </span>
                        <span style={{ fontWeight: 600, color: '#0f172a' }}>{actionModalFile.requester_name}</span>
                        <span style={{ color: '#64748b', marginLeft: '3px' }}>({actionModalFile.department})</span>
                      </div>
                      {actionModalFile.cost_center && (
                        <>
                          <div style={{ height: '14px', width: '1px', background: '#cbd5e1' }} />
                          <div>
                            <span style={{ color: '#64748b' }}>Cost Center: </span>
                            <span style={{ fontWeight: 600, color: '#0f172a' }}>{actionModalFile.cost_center}</span>
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  {/* HD Key Attributes Metric Grid */}
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                    gap: '12px',
                    padding: '14px 16px',
                    background: '#fafbfc',
                    borderBottom: '1px solid #f1f5f9'
                  }}>
                    {/* Commercial Valuation */}
                    <div style={{
                      padding: '10px 12px',
                      background: '#ffffff',
                      borderRadius: '8px',
                      border: '1px solid #e2e8f0',
                      boxShadow: '0 1px 2px rgba(0,0,0,0.03)'
                    }}>
                      <div style={{ fontSize: '11px', fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                        Commercial Valuation
                      </div>
                      <div style={{ fontSize: '14px', fontWeight: 700, color: '#0f172a', marginTop: '4px' }}>
                        {(actionModalFile?.current_stage || '').includes('Stage 1') || (actionModalFile?.current_stage || '').includes('Stage 2') || !actionModalFile?.estimated_amount || actionModalFile.estimated_amount === 0 ? (
                          <span style={{ fontSize: '11px', color: '#0369a1', background: '#e0f2fe', padding: '2px 7px', borderRadius: '4px', fontWeight: 600 }}>
                            Pending Sourcing (Stage 3)
                          </span>
                        ) : (
                          `PKR ${Number(actionModalFile.estimated_amount).toLocaleString()}`
                        )}
                      </div>
                    </div>

                    {/* Budget Head */}
                    <div style={{
                      padding: '10px 12px',
                      background: '#ffffff',
                      borderRadius: '8px',
                      border: '1px solid #e2e8f0',
                      boxShadow: '0 1px 2px rgba(0,0,0,0.03)'
                    }}>
                      <div style={{ fontSize: '11px', fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                        Budget Reference Head
                      </div>
                      <div style={{ fontSize: '13px', fontWeight: 700, color: '#047857', marginTop: '4px' }}>
                        {actionModalFile.budget_reference || parsed.budgetHead || 'Standard Budget'}
                      </div>
                    </div>

                    {/* Requisitioned Quantity */}
                    {parsed.quantity && (
                      <div style={{
                        padding: '10px 12px',
                        background: '#ffffff',
                        borderRadius: '8px',
                        border: '1px solid #e2e8f0',
                        boxShadow: '0 1px 2px rgba(0,0,0,0.03)'
                      }}>
                        <div style={{ fontSize: '11px', fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                          Required Quantity
                        </div>
                        <div style={{ fontSize: '13px', fontWeight: 700, color: '#1e293b', marginTop: '4px' }}>
                          {parsed.quantity}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* HD Operational Business Purpose */}
                  <div style={{ padding: '14px 16px', borderBottom: (parsed.itemDetails || parsed.specifications) ? '1px solid #f1f5f9' : 'none' }}>
                    <div style={{
                      fontSize: '11px',
                      fontWeight: 700,
                      color: '#475569',
                      textTransform: 'uppercase',
                      letterSpacing: '0.5px',
                      marginBottom: '6px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}>
                      <FileText size={13} color="#123f91" /> Operational Business Purpose & Justification
                    </div>
                    <div style={{
                      fontSize: '13px',
                      lineHeight: '1.6',
                      color: '#0f172a',
                      background: '#f8fafc',
                      padding: '10px 14px',
                      borderRadius: '6px',
                      border: '1px solid #e2e8f0',
                      fontWeight: 500
                    }}>
                      {parsed.mainPurpose}
                    </div>
                  </div>

                  {/* HD Item Details & Technical Specifications Cards */}
                  {(parsed.itemDetails || parsed.specifications) && (
                    <div style={{
                      padding: '14px 16px',
                      background: '#ffffff',
                      display: 'grid',
                      gridTemplateColumns: parsed.itemDetails && parsed.specifications ? 'repeat(auto-fit, minmax(280px, 1fr))' : '1fr',
                      gap: '12px'
                    }}>
                      {parsed.itemDetails && (
                        <div style={{
                          background: '#f0fdf4',
                          border: '1px solid #bbf7d0',
                          borderRadius: '8px',
                          padding: '12px 14px'
                        }}>
                          <div style={{
                            fontSize: '11px',
                            fontWeight: 700,
                            color: '#15803d',
                            textTransform: 'uppercase',
                            letterSpacing: '0.5px',
                            marginBottom: '4px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px'
                          }}>
                            <Package size={13} /> Item Details & Description
                          </div>
                          <div style={{ fontSize: '13px', fontWeight: 600, color: '#166534', lineHeight: '1.5' }}>
                            {parsed.itemDetails}
                          </div>
                        </div>
                      )}

                      {parsed.specifications && (
                        <div style={{
                          background: '#eff6ff',
                          border: '1px solid #bfdbfe',
                          borderRadius: '8px',
                          padding: '12px 14px'
                        }}>
                          <div style={{
                            fontSize: '11px',
                            fontWeight: 700,
                            color: '#1d4ed8',
                            textTransform: 'uppercase',
                            letterSpacing: '0.5px',
                            marginBottom: '4px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px'
                          }}>
                            <Layers size={13} /> Engineering & Technical Specifications
                          </div>
                          <div style={{ fontSize: '12px', fontWeight: 500, color: '#1e40af', lineHeight: '1.5' }}>
                            {parsed.specifications}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Segregation of Duties Notice */}
            <div style={{
              background: '#f0fdf4',
              border: '1px solid #bbf7d0',
              padding: '10px 14px',
              borderRadius: '6px',
              marginBottom: '20px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              fontSize: '12px',
              color: '#166534'
            }}>
              <Shield size={16} color="#16a34a" />
              <span>
                <strong>Segregation of Duties:</strong> Approver and Requester cannot be the same person. All sign-offs are digitally recorded in the company audit log.
              </span>
            </div>

            {/* Stage-Specific Compliance Section */}
            <div style={{ marginBottom: '20px' }}>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: 700, color: '#0f172a', marginBottom: '8px' }}>
                Stage Verification & Department Checklist
              </label>

              {/* Stage 2 Form 2 Controls */}
              {(actionModalFile?.current_stage || '').includes('Stage 2') && (
                <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px' }}>
                  <div style={{ fontWeight: 700, color: '#123f91', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Shield size={16} /> Form 2: Admin Department Gatekeeping & Verification
                  </div>

                  {/* Budget Head & Central Warehouse Stock Clearance Box */}
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                    gap: '10px',
                    background: '#ffffff',
                    padding: '12px',
                    borderRadius: '8px',
                    border: '1px solid #e2e8f0',
                    marginBottom: '12px'
                  }}>
                    <div>
                      <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600, textTransform: 'uppercase', display: 'block' }}>Department Budget Code / Head:</span>
                      <span style={{ fontSize: '13px', fontWeight: 700, color: '#047857' }}>
                        {actionModalFile.budget_reference || parseBusinessPurpose(actionModalFile.business_purpose).budgetHead || 'OPEX-WEAV-2026'}
                      </span>
                    </div>
                    <div>
                      <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600, textTransform: 'uppercase', display: 'block' }}>Central Stores Stock Check:</span>
                      <span style={{ fontSize: '13px', fontWeight: 700, color: '#1e40af' }}>
                        Nil in Central Warehouse (Stock Checked - Sourcing Justified)
                      </span>
                    </div>
                  </div>

                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px', cursor: 'pointer' }}>
                    <input type="checkbox" defaultChecked />
                    <span>Warehouse stock verified (Nil balance). Purchase Requisition completeness & HOD authorization verified.</span>
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                    <input type="checkbox" defaultChecked />
                    <span>Budget code confirmed ({actionModalFile.budget_reference || parseBusinessPurpose(actionModalFile.business_purpose).budgetHead || 'OPEX-WEAV-2026'}). Cleared for Stage 3 Open Market Sourcing.</span>
                  </label>
                </div>
              )}

              {/* Stage 3 Form 3 Controls */}
              {(actionModalFile?.current_stage || '').includes('Stage 3') && (
                <div style={{ background: '#f8fafc', padding: '14px', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '13px' }}>
                  <div style={{ fontWeight: 600, color: '#123f91', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <FileText size={15} /> Form 3: Sourcing & Comparative Statement Checklist
                  </div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={sourcingChecklist.rfq_issued}
                      onChange={(e) => setSourcingChecklist({ ...sourcingChecklist, rfq_issued: e.target.checked })}
                    />
                    <span>Formal RFQ issued to registered active vendors</span>
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={sourcingChecklist.min_3_quotes}
                      onChange={(e) => setSourcingChecklist({ ...sourcingChecklist, min_3_quotes: e.target.checked })}
                    />
                    <span>Minimum 3 independent competitive quotations received from suppliers</span>
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={sourcingChecklist.cs_prepared}
                      onChange={(e) => setSourcingChecklist({ ...sourcingChecklist, cs_prepared: e.target.checked })}
                    />
                    <span>Comparative Statement prepared identifying lowest compliant evaluated bidder</span>
                  </label>
                </div>
              )}

              {/* Stage 4 Form 4 Controls */}
              {(actionModalFile?.current_stage || '').includes('Stage 4') && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', marginBottom: '16px' }}>
                  {/* Prior Stages Process & Clearance Trail (Stages 1 to 3) */}
                  <div style={{
                    background: '#ffffff',
                    borderRadius: '10px',
                    border: '1px solid #e2e8f0',
                    overflow: 'hidden',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.04)'
                  }}>
                    {/* Header with Accordion Toggle */}
                    <div
                      onClick={() => setShowPriorHistoryCfo(prev => !prev)}
                      style={{
                        background: 'linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)',
                        padding: '10px 16px',
                        borderBottom: showPriorHistoryCfo ? '1px solid #e2e8f0' : 'none',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '8px',
                        cursor: 'pointer',
                        userSelect: 'none'
                      }}
                      title="Click to toggle prior workflow history"
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <History size={16} color="#123f91" />
                        <span style={{ fontWeight: 700, color: '#123f91', fontSize: '13px' }}>
                          Prior Workflow Process & Clearance Audit (Stages 1 – 3)
                        </span>
                        <span style={{ fontSize: '11px', color: '#64748b' }}>
                          ({showPriorHistoryCfo ? 'Click to collapse' : 'Click to expand history'})
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{
                          fontSize: '11px',
                          color: '#059669',
                          background: '#dcfce7',
                          padding: '2px 8px',
                          borderRadius: '4px',
                          fontWeight: 600,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px'
                        }}>
                          <CheckCircle2 size={12} /> Pre-CFO Clearances Complete
                        </span>
                        {showPriorHistoryCfo ? <ChevronUp size={16} color="#64748b" /> : <ChevronDown size={16} color="#64748b" />}
                      </div>
                    </div>

                    {showPriorHistoryCfo && (
                      <>
                        {/* 3 Prior Milestones Cards */}
                        <div style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                          gap: '10px',
                          padding: '14px 16px',
                          background: '#fafbfc',
                          borderBottom: '1px solid #f1f5f9'
                        }}>
                          {/* Stage 1 Milestone */}
                          <div style={{ background: '#ffffff', padding: '10px 12px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                              <span style={{ fontSize: '10px', fontWeight: 700, color: '#123f91', textTransform: 'uppercase' }}>Stage 1: Form 1</span>
                              <CheckCircle2 size={13} color="#16a34a" />
                            </div>
                            <div style={{ fontWeight: 600, fontSize: '12px', color: '#0f172a' }}>Demand & HOD Approval</div>
                            <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                              Raised by <strong>{actionModalFile.requester_name}</strong> ({actionModalFile.department})
                            </div>
                            <div style={{ fontSize: '10px', color: '#047857', marginTop: '4px', background: '#f0fdf4', padding: '2px 6px', borderRadius: '4px', display: 'inline-block', fontWeight: 500 }}>
                              ✓ Operational Need & Budget Allocated
                            </div>
                          </div>

                          {/* Stage 2 Milestone */}
                          <div style={{ background: '#ffffff', padding: '10px 12px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                              <span style={{ fontSize: '10px', fontWeight: 700, color: '#123f91', textTransform: 'uppercase' }}>Stage 2: Form 2</span>
                              <CheckCircle2 size={13} color="#16a34a" />
                            </div>
                            <div style={{ fontWeight: 600, fontSize: '12px', color: '#0f172a' }}>Admin Gatekeeping</div>
                            <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                              Verified by <strong>Admin Department</strong>
                            </div>
                            <div style={{ fontSize: '10px', color: '#047857', marginTop: '4px', background: '#f0fdf4', padding: '2px 6px', borderRadius: '4px', display: 'inline-block', fontWeight: 500 }}>
                              ✓ Warehouse Stock Nil • Quota Cleared
                            </div>
                          </div>

                          {/* Stage 3 Milestone */}
                          <div style={{ background: '#ffffff', padding: '10px 12px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                              <span style={{ fontSize: '10px', fontWeight: 700, color: '#123f91', textTransform: 'uppercase' }}>Stage 3: Form 3</span>
                              <CheckCircle2 size={13} color="#16a34a" />
                            </div>
                            <div style={{ fontWeight: 600, fontSize: '12px', color: '#0f172a' }}>Competitive Sourcing</div>
                            <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                              Evaluated by <strong>Procurement Officer</strong>
                            </div>
                            <div style={{ fontSize: '10px', color: '#047857', marginTop: '4px', background: '#f0fdf4', padding: '2px 6px', borderRadius: '4px', display: 'inline-block', fontWeight: 500 }}>
                              ✓ 3 Quotes Matrix & CS Prepared
                            </div>
                          </div>
                        </div>

                        {/* Prior Action History Log */}
                        <div style={{ padding: '12px 16px' }}>
                          <div style={{ fontSize: '11px', fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '8px' }}>
                            Digital Sign-Off Audit Trail & Officer Comments:
                          </div>

                          {actionModalFile.actions && actionModalFile.actions.length > 0 ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                              {actionModalFile.actions.map((act, idx) => (
                                <div
                                  key={act.id || idx}
                                  style={{
                                    background: '#f8fafc',
                                    border: '1px solid #e2e8f0',
                                    borderRadius: '6px',
                                    padding: '8px 12px',
                                    fontSize: '12px'
                                  }}
                                >
                                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '4px' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                      <span style={{ fontWeight: 700, color: '#123f91' }}>{act.workflow_stage}</span>
                                      <span style={{
                                        fontSize: '10px',
                                        fontWeight: 700,
                                        background: act.action_type === 'APPROVED' ? '#dcfce7' : '#fef3c7',
                                        color: act.action_type === 'APPROVED' ? '#15803d' : '#92400e',
                                        padding: '1px 6px',
                                        borderRadius: '4px'
                                      }}>
                                        {act.action_type}
                                      </span>
                                    </div>
                                    <span style={{ fontSize: '11px', color: '#64748b' }}>
                                      {act.action_timestamp ? new Date(act.action_timestamp).toLocaleString() : '—'}
                                    </span>
                                  </div>

                                  <div style={{ color: '#334155', marginTop: '4px' }}>
                                    <span style={{ color: '#64748b' }}>Officer: </span>
                                    <strong>{act.action_by_name}</strong>
                                    <span style={{ color: '#64748b', marginLeft: '4px' }}>({act.approver_role})</span>
                                  </div>

                                  {act.comments && (
                                    <div style={{
                                      marginTop: '4px',
                                      padding: '6px 10px',
                                      background: '#ffffff',
                                      border: '1px solid #e2e8f0',
                                      borderRadius: '4px',
                                      color: '#1e293b',
                                      fontStyle: 'italic',
                                      fontSize: '11px'
                                    }}>
                                      "{act.comments}"
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div style={{ fontSize: '12px', color: '#64748b', fontStyle: 'italic', padding: '4px 0' }}>
                              Requisition initiated by {actionModalFile.requester_name} ({actionModalFile.department}) on {new Date(actionModalFile.created_at).toLocaleDateString()}, cleared through Admin Gatekeeping and Procurement Comparative Sourcing.
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </div>

                  {/* Sourcing & Comparative Quotations Matrix for CFO Review */}
                  <div style={{
                    background: '#ffffff',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    overflow: 'hidden',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
                  }}>
                    <div style={{
                      background: 'linear-gradient(135deg, #eff6ff 0%, #f8fafc 100%)',
                      padding: '10px 14px',
                      borderBottom: '1px solid #e2e8f0',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '8px'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Scale size={16} color="#123f91" />
                        <span style={{ fontWeight: 700, color: '#123f91', fontSize: '13px' }}>
                          Evaluated Sourcing Quotations (Form 3 Comparison Matrix)
                        </span>
                      </div>
                      {activeCS ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span style={{ fontSize: '11px', background: '#dbeafe', color: '#1e40af', padding: '2px 8px', borderRadius: '4px', fontWeight: 600 }}>
                            {activeCS.statement_number}
                          </span>
                          <span style={{ fontSize: '11px', color: '#64748b' }}>
                            By {activeCS.prepared_by_name}
                          </span>
                        </div>
                      ) : null}
                    </div>

                    {loadingCS ? (
                      <div style={{ padding: '20px', textAlign: 'center', color: '#64748b', fontSize: '12px' }}>
                        <RefreshCw size={18} className="animate-spin" style={{ margin: '0 auto 6px auto' }} />
                        Loading evaluated quotations from Procurement...
                      </div>
                    ) : activeCS && activeCS.items && activeCS.items.length > 0 ? (
                      <div>
                        <div style={{ overflowX: 'auto' }}>
                          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', textAlign: 'left' }}>
                            <thead>
                              <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontWeight: 600 }}>
                                <th style={{ padding: '8px 12px' }}>Supplier / Bidder</th>
                                <th style={{ padding: '8px 12px' }}>Quotation Decision</th>
                                <th style={{ padding: '8px 12px', textAlign: 'right' }}>Total Bid (PKR)</th>
                                <th style={{ padding: '8px 12px' }}>Payment Terms</th>
                                <th style={{ padding: '8px 12px' }}>Delivery & Warranty</th>
                                <th style={{ padding: '8px 12px' }}>Technical Evaluation</th>
                                <th style={{ padding: '8px 12px', textAlign: 'center' }}>Quotation Document</th>
                              </tr>
                            </thead>
                            <tbody>
                              {activeCS.items.map((it, idx) => {
                                const isRec = it.is_recommended || it.supplier_name === activeCS.recommended_supplier_name;
                                return (
                                  <tr
                                    key={idx}
                                    style={{
                                      borderBottom: '1px solid #e2e8f0',
                                      background: isRec ? '#f0fdf4' : '#ffffff'
                                    }}
                                  >
                                    <td style={{ padding: '10px 12px' }}>
                                      <div style={{ fontWeight: isRec ? 700 : 600, color: isRec ? '#166534' : '#0f172a' }}>
                                        {it.supplier_name}
                                      </div>
                                      <div style={{ fontSize: '11px', color: '#64748b' }}>
                                        Ref: {it.supplier_quotation_reference || `QUO-0${idx + 1}`}
                                      </div>
                                    </td>

                                    <td style={{ padding: '10px 12px' }}>
                                      {isRec ? (
                                        <span style={{
                                          padding: '3px 8px',
                                          borderRadius: '6px',
                                          fontSize: '11px',
                                          fontWeight: 700,
                                          background: '#dcfce7',
                                          color: '#15803d',
                                          border: '1px solid #86efac',
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: '4px'
                                        }}>
                                          <CheckCircle2 size={12} color="#15803d" /> SELECTED BY PROCUREMENT
                                        </span>
                                      ) : (
                                        <span style={{
                                          padding: '2px 7px',
                                          borderRadius: '4px',
                                          fontSize: '11px',
                                          color: '#64748b',
                                          background: '#f1f5f9',
                                          fontWeight: 500
                                        }}>
                                          Competing Bid
                                        </span>
                                      )}
                                    </td>

                                    <td style={{ padding: '10px 12px', textAlign: 'right' }}>
                                      <div style={{
                                        fontWeight: 700,
                                        fontSize: '13px',
                                        color: isRec ? '#166534' : '#0f172a'
                                      }}>
                                        PKR {Number(it.total_amount).toLocaleString()}
                                      </div>
                                      <div style={{ fontSize: '10px', color: '#64748b' }}>
                                        @{Number(it.unit_price).toLocaleString()} / unit
                                      </div>
                                    </td>

                                    <td style={{ padding: '10px 12px', color: '#334155' }}>
                                      {it.payment_terms || '30 Days Credit'}
                                    </td>

                                    <td style={{ padding: '10px 12px', color: '#334155' }}>
                                      <div>{it.delivery_period_days || 7} Days</div>
                                      <div style={{ fontSize: '11px', color: '#64748b' }}>{it.warranty || 'Standard'}</div>
                                    </td>

                                    <td style={{ padding: '10px 12px', color: '#475569', fontSize: '11px' }}>
                                      {it.evaluation_remarks || (isRec ? 'Lowest compliant evaluated bid' : 'Alternative pricing')}
                                    </td>

                                    <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                                      {it.quotation_document_url ? (
                                        <button
                                          type="button"
                                          onClick={() => setPreviewQuotationModal({
                                            url: it.quotation_document_url!,
                                            title: `Supplier Quotation: ${it.supplier_name}`,
                                            filename: it.quotation_document_name
                                          })}
                                          style={{
                                            padding: '4px 8px',
                                            borderRadius: '4px',
                                            border: '1px solid #bfdbfe',
                                            background: '#eff6ff',
                                            color: '#1d4ed8',
                                            fontSize: '11px',
                                            fontWeight: 600,
                                            cursor: 'pointer',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '4px'
                                          }}
                                          title={it.quotation_document_name || 'View uploaded quotation'}
                                        >
                                          <Eye size={12} /> View Quote
                                        </button>
                                      ) : (
                                        <span style={{ fontSize: '11px', color: '#94a3b8', fontStyle: 'italic' }}>
                                          No file
                                        </span>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>

                        {activeCS.recommendation_justification && (
                          <div style={{
                            padding: '10px 14px',
                            background: '#fcfdfc',
                            borderTop: '1px solid #e2e8f0',
                            fontSize: '12px'
                          }}>
                            <span style={{ fontWeight: 600, color: '#166534' }}>
                              Procurement Award Justification:
                            </span>
                            <span style={{ color: '#334155', marginLeft: '6px' }}>
                              {activeCS.recommendation_justification}
                            </span>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div style={{ padding: '14px 16px', background: '#f8fafc', fontSize: '12px', color: '#475569' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#166534', fontWeight: 600, marginBottom: '4px' }}>
                          <CheckCircle2 size={14} color="#166534" />
                          <span>Evaluated Commercial Amount: PKR {Number(actionModalFile.estimated_amount).toLocaleString()}</span>
                        </div>
                        <div style={{ color: '#64748b' }}>
                          Official quotation evaluated by Procurement Department per SOP Clause 6.1 (Minimum 3 quotations on file).
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Form 4 Checklist */}
                  <div style={{ background: '#f8fafc', padding: '14px', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '13px' }}>
                    <div style={{ fontWeight: 600, color: '#123f91', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <FileText size={15} /> Form 4: CFO Financial Impact & Budget Verification
                    </div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={cfoChecklist.budget_cleared}
                        onChange={(e) => setCfoChecklist({ ...cfoChecklist, budget_cleared: e.target.checked })}
                      />
                      <span>Budget line available and confirmed sufficient for PKR {Number(actionModalFile.estimated_amount).toLocaleString()}</span>
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={cfoChecklist.payment_terms_verified}
                        onChange={(e) => setCfoChecklist({ ...cfoChecklist, payment_terms_verified: e.target.checked })}
                      />
                      <span>Credit & payment terms verified in compliance with financial policy</span>
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={cfoChecklist.tax_reviewed}
                        onChange={(e) => setCfoChecklist({ ...cfoChecklist, tax_reviewed: e.target.checked })}
                      />
                      <span>Withholding tax and sales tax compliance checked</span>
                    </label>
                  </div>
                </div>
              )}

              {/* Stage 5 Form 5 Controls & Comprehensive Prior Clearance Audit (CEO Review) */}
              {(actionModalFile?.current_stage || '').includes('Stage 5') && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  {/* Prior Workflow Process & Clearance Audit Card */}
                  <div style={{
                    background: '#f8fafc',
                    padding: '14px 16px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
                  }}>
                    {/* Prior Workflow Process & Clearance Audit Header with Accordion Toggle */}
                    <div
                      onClick={() => setShowPriorHistoryCeo(prev => !prev)}
                      style={{
                        fontWeight: 700,
                        color: '#0f172a',
                        fontSize: '13px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        marginBottom: showPriorHistoryCeo ? '10px' : '0',
                        borderBottom: showPriorHistoryCeo ? '1px solid #e2e8f0' : 'none',
                        paddingBottom: showPriorHistoryCeo ? '8px' : '0',
                        cursor: 'pointer',
                        userSelect: 'none'
                      }}
                      title="Click to toggle prior workflow history"
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <History size={16} color="#123f91" />
                        <span style={{ color: '#123f91' }}>Prior Workflow Process & Clearance Audit (Stages 1 – 4)</span>
                        <span style={{ fontSize: '11px', color: '#64748b' }}>
                          ({showPriorHistoryCeo ? 'Click to collapse' : 'Click to expand history'})
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{
                          fontSize: '11px',
                          background: '#dcfce7',
                          color: '#15803d',
                          padding: '2px 8px',
                          borderRadius: '12px',
                          fontWeight: 600,
                          border: '1px solid #86efac'
                        }}>
                          ✓ Pre-CEO Clearances Complete
                        </span>
                        {showPriorHistoryCeo ? <ChevronUp size={16} color="#64748b" /> : <ChevronDown size={16} color="#64748b" />}
                      </div>
                    </div>

                    {showPriorHistoryCeo && (
                      <>
                        {/* Milestone Cards Grid (Stages 1 to 4) */}
                        <div style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                          gap: '10px',
                          marginBottom: '12px',
                          paddingBottom: '12px',
                          borderBottom: '1px solid #f1f5f9'
                        }}>
                          {/* Stage 1 Milestone */}
                          <div style={{ background: '#ffffff', padding: '10px 12px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                              <span style={{ fontSize: '10px', fontWeight: 700, color: '#123f91', textTransform: 'uppercase' }}>Stage 1: Form 1</span>
                              <CheckCircle2 size={13} color="#16a34a" />
                            </div>
                            <div style={{ fontWeight: 600, fontSize: '12px', color: '#0f172a' }}>Demand & HOD Approval</div>
                            <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                              Raised by <strong>{actionModalFile.requester_name}</strong> ({actionModalFile.department})
                            </div>
                            <div style={{ fontSize: '10px', color: '#047857', marginTop: '4px', background: '#f0fdf4', padding: '2px 6px', borderRadius: '4px', display: 'inline-block', fontWeight: 500 }}>
                              ✓ Operational Need & Budget Allocated
                            </div>
                          </div>

                          {/* Stage 2 Milestone */}
                          <div style={{ background: '#ffffff', padding: '10px 12px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                              <span style={{ fontSize: '10px', fontWeight: 700, color: '#123f91', textTransform: 'uppercase' }}>Stage 2: Form 2</span>
                              <CheckCircle2 size={13} color="#16a34a" />
                            </div>
                            <div style={{ fontWeight: 600, fontSize: '12px', color: '#0f172a' }}>Admin Gatekeeping</div>
                            <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                              Verified by <strong>Admin Department</strong>
                            </div>
                            <div style={{ fontSize: '10px', color: '#047857', marginTop: '4px', background: '#f0fdf4', padding: '2px 6px', borderRadius: '4px', display: 'inline-block', fontWeight: 500 }}>
                              ✓ Warehouse Stock Nil • Quota Cleared
                            </div>
                          </div>

                          {/* Stage 3 Milestone */}
                          <div style={{ background: '#ffffff', padding: '10px 12px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                              <span style={{ fontSize: '10px', fontWeight: 700, color: '#123f91', textTransform: 'uppercase' }}>Stage 3: Form 3</span>
                              <CheckCircle2 size={13} color="#16a34a" />
                            </div>
                            <div style={{ fontWeight: 600, fontSize: '12px', color: '#0f172a' }}>Competitive Sourcing</div>
                            <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                              Evaluated by <strong>Procurement Officer</strong>
                            </div>
                            <div style={{ fontSize: '10px', color: '#047857', marginTop: '4px', background: '#f0fdf4', padding: '2px 6px', borderRadius: '4px', display: 'inline-block', fontWeight: 500 }}>
                              ✓ 3 Quotes Evaluated & CS Recommended
                            </div>
                          </div>

                          {/* Stage 4 Milestone */}
                          <div style={{ background: '#ffffff', padding: '10px 12px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                              <span style={{ fontSize: '10px', fontWeight: 700, color: '#123f91', textTransform: 'uppercase' }}>Stage 4: Form 4</span>
                              <CheckCircle2 size={13} color="#16a34a" />
                            </div>
                            <div style={{ fontWeight: 600, fontSize: '12px', color: '#0f172a' }}>CFO Financial Review</div>
                            <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                              Verified by <strong>Farhan Zaidi (CFO)</strong>
                            </div>
                            <div style={{ fontSize: '10px', color: '#047857', marginTop: '4px', background: '#f0fdf4', padding: '2px 6px', borderRadius: '4px', display: 'inline-block', fontWeight: 500 }}>
                              ✓ Budget Line Sufficient (PKR {Number(actionModalFile.estimated_amount).toLocaleString()})
                            </div>
                          </div>
                        </div>

                        {/* Prior Action History Log */}
                        <div style={{ padding: '4px 0' }}>
                          <div style={{ fontSize: '11px', fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '8px' }}>
                            Digital Sign-Off Audit Trail & Officer Comments:
                          </div>

                          {actionModalFile.actions && actionModalFile.actions.length > 0 ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                              {actionModalFile.actions.map((act, idx) => (
                                <div
                                  key={act.id || idx}
                                  style={{
                                    background: '#ffffff',
                                    border: '1px solid #e2e8f0',
                                    borderRadius: '6px',
                                    padding: '8px 12px',
                                    fontSize: '12px'
                                  }}
                                >
                                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '4px' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                      <span style={{ fontWeight: 700, color: '#123f91' }}>{act.workflow_stage}</span>
                                      <span style={{
                                        fontSize: '10px',
                                        fontWeight: 700,
                                        background: act.action_type === 'APPROVED' ? '#dcfce7' : '#fef3c7',
                                        color: act.action_type === 'APPROVED' ? '#15803d' : '#92400e',
                                        padding: '1px 6px',
                                        borderRadius: '4px'
                                      }}>
                                        {act.action_type}
                                      </span>
                                    </div>
                                    <span style={{ fontSize: '11px', color: '#64748b' }}>
                                      {act.action_timestamp ? new Date(act.action_timestamp).toLocaleString() : '—'}
                                    </span>
                                  </div>

                                  <div style={{ color: '#334155', marginTop: '4px' }}>
                                    <span style={{ color: '#64748b' }}>Officer: </span>
                                    <strong>{act.action_by_name}</strong>
                                    <span style={{ color: '#64748b', marginLeft: '4px' }}>({act.approver_role})</span>
                                  </div>

                                  {act.comments && (
                                    <div style={{
                                      marginTop: '4px',
                                      padding: '6px 10px',
                                      background: '#f8fafc',
                                      border: '1px solid #e2e8f0',
                                      borderRadius: '4px',
                                      color: '#1e293b',
                                      fontStyle: 'italic',
                                      fontSize: '11px'
                                    }}>
                                      "{act.comments}"
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div style={{ fontSize: '12px', color: '#64748b', fontStyle: 'italic', padding: '4px 0' }}>
                              Requisition initiated by {actionModalFile.requester_name} ({actionModalFile.department}) on {new Date(actionModalFile.created_at).toLocaleDateString()}, cleared through Admin Gatekeeping, Procurement Comparative Sourcing, and CFO Financial Review.
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </div>

                  {/* Sourcing & Comparative Quotations Matrix for CEO Review */}
                  <div style={{
                    background: '#ffffff',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    overflow: 'hidden',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
                  }}>
                    <div style={{
                      background: 'linear-gradient(135deg, #eff6ff 0%, #f8fafc 100%)',
                      padding: '10px 14px',
                      borderBottom: '1px solid #e2e8f0',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '8px'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Scale size={16} color="#123f91" />
                        <span style={{ fontWeight: 700, color: '#123f91', fontSize: '13px' }}>
                          Evaluated Sourcing Quotations (Form 3 Comparison Matrix)
                        </span>
                      </div>
                      {activeCS ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span style={{ fontSize: '11px', background: '#dbeafe', color: '#1e40af', padding: '2px 8px', borderRadius: '4px', fontWeight: 600 }}>
                            {activeCS.statement_number}
                          </span>
                          <span style={{ fontSize: '11px', color: '#64748b' }}>
                            By {activeCS.prepared_by_name}
                          </span>
                        </div>
                      ) : null}
                    </div>

                    {loadingCS ? (
                      <div style={{ padding: '20px', textAlign: 'center', color: '#64748b', fontSize: '12px' }}>
                        <RefreshCw size={18} className="animate-spin" style={{ margin: '0 auto 6px auto' }} />
                        Loading evaluated quotations from Procurement...
                      </div>
                    ) : activeCS && activeCS.items && activeCS.items.length > 0 ? (
                      <div>
                        <div style={{ overflowX: 'auto' }}>
                          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', textAlign: 'left' }}>
                            <thead>
                              <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontWeight: 600 }}>
                                <th style={{ padding: '8px 12px' }}>Supplier / Bidder</th>
                                <th style={{ padding: '8px 12px' }}>Quotation Decision</th>
                                <th style={{ padding: '8px 12px', textAlign: 'right' }}>Total Bid (PKR)</th>
                                <th style={{ padding: '8px 12px' }}>Payment Terms</th>
                                <th style={{ padding: '8px 12px' }}>Delivery & Warranty</th>
                                <th style={{ padding: '8px 12px' }}>Technical Evaluation</th>
                                <th style={{ padding: '8px 12px', textAlign: 'center' }}>Quotation Document</th>
                              </tr>
                            </thead>
                            <tbody>
                              {activeCS.items.map((it, idx) => {
                                const isRec = it.is_recommended || it.supplier_name === activeCS.recommended_supplier_name;
                                return (
                                  <tr
                                    key={idx}
                                    style={{
                                      borderBottom: '1px solid #e2e8f0',
                                      background: isRec ? '#f0fdf4' : '#ffffff'
                                    }}
                                  >
                                    <td style={{ padding: '10px 12px' }}>
                                      <div style={{ fontWeight: isRec ? 700 : 600, color: isRec ? '#166534' : '#0f172a' }}>
                                        {it.supplier_name}
                                      </div>
                                      <div style={{ fontSize: '11px', color: '#64748b' }}>
                                        Ref: {it.supplier_quotation_reference || `QUO-0${idx + 1}`}
                                      </div>
                                    </td>

                                    <td style={{ padding: '10px 12px' }}>
                                      {isRec ? (
                                        <span style={{
                                          padding: '3px 8px',
                                          borderRadius: '6px',
                                          fontSize: '11px',
                                          fontWeight: 700,
                                          background: '#dcfce7',
                                          color: '#15803d',
                                          border: '1px solid #86efac',
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: '4px'
                                        }}>
                                          <CheckCircle2 size={12} color="#15803d" /> SELECTED BY PROCUREMENT
                                        </span>
                                      ) : (
                                        <span style={{
                                          padding: '2px 7px',
                                          borderRadius: '4px',
                                          fontSize: '11px',
                                          color: '#64748b',
                                          background: '#f1f5f9',
                                          fontWeight: 500
                                        }}>
                                          Competing Bid
                                        </span>
                                      )}
                                    </td>

                                    <td style={{ padding: '10px 12px', textAlign: 'right' }}>
                                      <div style={{
                                        fontWeight: 700,
                                        fontSize: '13px',
                                        color: isRec ? '#166534' : '#0f172a'
                                      }}>
                                        PKR {Number(it.total_amount).toLocaleString()}
                                      </div>
                                      <div style={{ fontSize: '10px', color: '#64748b' }}>
                                        @{Number(it.unit_price).toLocaleString()} / unit
                                      </div>
                                    </td>

                                    <td style={{ padding: '10px 12px', color: '#334155' }}>
                                      {it.payment_terms || '30 Days Credit'}
                                    </td>

                                    <td style={{ padding: '10px 12px', color: '#334155' }}>
                                      <div>{it.delivery_period_days || 7} Days</div>
                                      <div style={{ fontSize: '11px', color: '#64748b' }}>{it.warranty || 'Standard'}</div>
                                    </td>

                                    <td style={{ padding: '10px 12px', color: '#475569', fontSize: '11px' }}>
                                      {it.evaluation_remarks || (isRec ? 'Lowest compliant evaluated bid' : 'Alternative pricing')}
                                    </td>

                                    <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                                      {it.quotation_document_url ? (
                                        <button
                                          type="button"
                                          onClick={() => setPreviewQuotationModal({
                                            url: it.quotation_document_url!,
                                            title: `Supplier Quotation: ${it.supplier_name}`,
                                            filename: it.quotation_document_name
                                          })}
                                          style={{
                                            padding: '4px 8px',
                                            borderRadius: '4px',
                                            border: '1px solid #bfdbfe',
                                            background: '#eff6ff',
                                            color: '#1d4ed8',
                                            fontSize: '11px',
                                            fontWeight: 600,
                                            cursor: 'pointer',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '4px'
                                          }}
                                          title={it.quotation_document_name || 'View uploaded quotation'}
                                        >
                                          <Eye size={12} /> View Quote
                                        </button>
                                      ) : (
                                        <span style={{ fontSize: '11px', color: '#94a3b8', fontStyle: 'italic' }}>
                                          No file
                                        </span>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>

                        {activeCS.recommendation_justification && (
                          <div style={{
                            padding: '10px 14px',
                            background: '#fcfdfc',
                            borderTop: '1px solid #e2e8f0',
                            fontSize: '12px'
                          }}>
                            <span style={{ fontWeight: 600, color: '#166534' }}>
                              Procurement Award Justification:
                            </span>
                            <span style={{ color: '#334155', marginLeft: '6px' }}>
                              {activeCS.recommendation_justification}
                            </span>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div style={{ padding: '14px 16px', background: '#f8fafc', fontSize: '12px', color: '#475569' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#166534', fontWeight: 600, marginBottom: '4px' }}>
                          <CheckCircle2 size={14} color="#166534" />
                          <span>Evaluated Commercial Amount: PKR {Number(actionModalFile.estimated_amount).toLocaleString()}</span>
                        </div>
                        <div style={{ color: '#64748b' }}>
                          Official quotation evaluated by Procurement Department per SOP Clause 6.1 (Minimum 3 quotations on file).
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Form 5: Executive Management Approval & Sign-offs */}
                  <div style={{ background: '#f8fafc', padding: '14px', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '13px' }}>
                    <div style={{ fontWeight: 600, color: '#123f91', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Shield size={15} /> Form 5: Executive Management Approval & Sign-offs
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px', marginBottom: '10px' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={execChecklist.chairman_signed}
                          onChange={(e) => setExecChecklist({ ...execChecklist, chairman_signed: e.target.checked })}
                        />
                        <span>Chairman Sign</span>
                      </label>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={execChecklist.ceo_signed}
                          onChange={(e) => setExecChecklist({ ...execChecklist, ceo_signed: e.target.checked })}
                        />
                        <span>CEO Sign</span>
                      </label>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={execChecklist.director_signed}
                          onChange={(e) => setExecChecklist({ ...execChecklist, director_signed: e.target.checked })}
                        />
                        <span>Director Sign</span>
                      </label>
                    </div>
                    <div style={{ marginTop: '10px', paddingTop: '8px', borderTop: '1px dashed #e2e8f0' }}>
                      <label style={{ display: 'block', fontSize: '12px', color: '#64748b', marginBottom: '4px' }}>
                        Acting under Clause 8.3 Delegation (Optional):
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. DELG-2026-0001"
                        value={delegationRef}
                        onChange={(e) => setDelegationRef(e.target.value)}
                        style={{ width: '100%', padding: '6px 10px', fontSize: '12px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Stage 6 Form 6 Controls */}
              {(actionModalFile?.current_stage || '').includes('Stage 6') && (
                <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '13px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div style={{ fontWeight: 700, color: '#b45309', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '14px' }}>
                    <RotateCcw size={16} color="#d97706" /> Form 6: Reverse Back to Finance — Funds Lock (Clause 10.1)
                  </div>

                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontWeight: 600 }}>
                    <input
                      type="checkbox"
                      checked={financeCommitment.higher_mgmt_verified}
                      onChange={(e) => setFinanceCommitment({ ...financeCommitment, higher_mgmt_verified: e.target.checked })}
                      style={{ width: '16px', height: '16px' }}
                    />
                    <span>Higher Mgmt Signatures Verified ✅ (Chairman & CEO signed Form 5)</span>
                  </label>

                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={financeCommitment.funds_reserved}
                      onChange={(e) => setFinanceCommitment({ ...financeCommitment, funds_reserved: e.target.checked })}
                      style={{ width: '16px', height: '16px' }}
                    />
                    <span>Funds locked in corporate treasury ledger. Payment guaranteed upon 3-way match.</span>
                  </label>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                        Funds Reservation Amount (PKR):
                      </label>
                      <input
                        type="number"
                        value={financeCommitment.reservation_amount}
                        onChange={(e) => setFinanceCommitment({ ...financeCommitment, reservation_amount: Number(e.target.value) })}
                        style={{ width: '100%', padding: '8px 10px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                        Commitment Voucher Ref:
                      </label>
                      <input
                        type="text"
                        value={financeCommitment.commitment_ref}
                        onChange={(e) => setFinanceCommitment({ ...financeCommitment, commitment_ref: e.target.value })}
                        placeholder="e.g. CV-2026-SPIN-044"
                        style={{ width: '100%', padding: '8px 10px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Stage 7 Form 7 Controls */}
              {(actionModalFile?.current_stage || '').includes('Stage 7') && (
                <div style={{ background: '#f8fafc', padding: '14px', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '13px' }}>
                  <div style={{ fontWeight: 600, color: '#059669', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <CheckCircle2 size={15} /> Form 7: Administrative Completeness Audit
                  </div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={adminAudit.forms_verified}
                      onChange={(e) => setAdminAudit({ ...adminAudit, forms_verified: e.target.checked })}
                    />
                    <span>All Forms 1 to 6 verified in original file & checklist completed</span>
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={adminAudit.po_release_authorized}
                      onChange={(e) => setAdminAudit({ ...adminAudit, po_release_authorized: e.target.checked })}
                    />
                    <span>Requisition marked 'Done' and officially cleared for Purchase Order Generation</span>
                  </label>
                </div>
              )}

              {/* Stage 8 Form 8 Controls */}
              {(actionModalFile?.current_stage || '').includes('Stage 8') && (
                <div style={{ background: '#f8fafc', padding: '14px', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '13px' }}>
                  <div style={{ fontWeight: 600, color: '#123f91', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <FileCheck2 size={15} /> Form 8: Purchase Order Release Authorization Gate
                  </div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px', cursor: 'pointer' }}>
                    <input type="checkbox" defaultChecked />
                    <span>Purchase Order specifications & vendor pricing verified against approved Form 3 CS</span>
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                    <input type="checkbox" defaultChecked />
                    <span>Official Form 8 PO Authorization granted for vendor transmission (Clause 8.4)</span>
                  </label>
                  <p style={{ margin: '8px 0 0 0', fontSize: '12px', color: '#64748b', fontStyle: 'italic' }}>
                    💡 Approving here finalizes the requisition file into Stage 9 (Archived). You can also release the PO directly from the "Purchase Orders (PO)" tab.
                  </p>
                </div>
              )}
            </div>

            {/* Action Decision Selector */}
            <div style={{ marginBottom: '20px' }}>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: 700, color: '#0f172a', marginBottom: '8px' }}>
                Select Decision Action:
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px' }}>
                <button
                  type="button"
                  onClick={() => setSelectedAction('APPROVE')}
                  style={{
                    padding: '10px',
                    borderRadius: '8px',
                    border: '2px solid',
                    borderColor: selectedAction === 'APPROVE' ? '#059669' : '#e2e8f0',
                    background: selectedAction === 'APPROVE' ? '#f0fdf4' : '#ffffff',
                    color: selectedAction === 'APPROVE' ? '#059669' : '#475569',
                    fontWeight: 700,
                    fontSize: '13px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px'
                  }}
                >
                  <CheckCircle2 size={16} /> Approve & Advance
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedAction('RETURN')}
                  style={{
                    padding: '10px',
                    borderRadius: '8px',
                    border: '2px solid',
                    borderColor: selectedAction === 'RETURN' ? '#f59e0b' : '#e2e8f0',
                    background: selectedAction === 'RETURN' ? '#fffbeb' : '#ffffff',
                    color: selectedAction === 'RETURN' ? '#d97706' : '#475569',
                    fontWeight: 700,
                    fontSize: '13px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px'
                  }}
                >
                  <RotateCcw size={16} /> Return for Revision
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedAction('REJECT')}
                  style={{
                    padding: '10px',
                    borderRadius: '8px',
                    border: '2px solid',
                    borderColor: selectedAction === 'REJECT' ? '#dc2626' : '#e2e8f0',
                    background: selectedAction === 'REJECT' ? '#fef2f2' : '#ffffff',
                    color: selectedAction === 'REJECT' ? '#dc2626' : '#475569',
                    fontWeight: 700,
                    fontSize: '13px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px'
                  }}
                >
                  <XCircle size={16} /> Reject Requisition
                </button>
              </div>
            </div>

            {/* Return Destination Selector if RETURN selected */}
            {selectedAction === 'RETURN' && (
              <div style={{ marginBottom: '16px', background: '#fffbeb', padding: '12px', borderRadius: '8px', border: '1px solid #fde68a' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#92400e', marginBottom: '6px' }}>
                  Return File Back To:
                </label>
                <select
                  value={returnToStage}
                  onChange={(e) => setReturnToStage(e.target.value)}
                  style={{ width: '100%', padding: '8px 10px', fontSize: '13px', border: '1px solid #fcd34d', borderRadius: '6px', background: '#ffffff' }}
                >
                  <option value="Stage 1: Requesting Department">Stage 1: Requesting Department (Initiator)</option>
                  <option value="Stage 2: Admin Department">Stage 2: Admin Department</option>
                  <option value="Stage 3: Procurement Department">Stage 3: Procurement Department</option>
                  <option value="Stage 4: CFO Review">Stage 4: CFO Review</option>
                  <option value="Stage 5: Higher Management">Stage 5: Higher Management (CEO)</option>
                  <option value="Stage 6: Reverse to Finance">Stage 6: Reverse to Finance</option>
                  <option value="Stage 7: Reverse to Admin">Stage 7: Reverse to Admin</option>
                </select>
              </div>
            )}

            {/* Approver Identity */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '16px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                  Approver Name:
                </label>
                <input
                  type="text"
                  value={approverName}
                  onChange={(e) => setApproverName(e.target.value)}
                  style={{ width: '100%', padding: '8px 10px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                  Designated Role:
                </label>
                <input
                  type="text"
                  value={approverRole}
                  onChange={(e) => setApproverRole(e.target.value)}
                  style={{ width: '100%', padding: '8px 10px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                />
              </div>
            </div>

            {/* Comments input */}
            <div style={{ marginBottom: '24px' }}>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                Approval Comments / Remarks {selectedAction !== 'APPROVE' && <span style={{ color: '#dc2626' }}>* (Mandatory)</span>}:
              </label>
              <textarea
                rows={3}
                placeholder="Enter review notes, compliance remarks, or return instructions..."
                value={comments}
                onChange={(e) => setComments(e.target.value)}
                style={{ width: '100%', padding: '8px 10px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px', outline: 'none' }}
              />
            </div>

            {/* Modal Actions */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', borderTop: '1px solid #e2e8f0', paddingTop: '16px' }}>
              <button
                type="button"
                className="button secondary"
                onClick={() => setActionModalFile(null)}
                disabled={submittingAction}
              >
                Cancel
              </button>

              <button
                type="button"
                className="button primary"
                onClick={handleExecuteAction}
                disabled={submittingAction}
                style={{
                  background: selectedAction === 'APPROVE' ? '#059669' : selectedAction === 'RETURN' ? '#d97706' : '#dc2626',
                  borderColor: selectedAction === 'APPROVE' ? '#059669' : selectedAction === 'RETURN' ? '#d97706' : '#dc2626'
                }}
              >
                {submittingAction
                  ? 'Processing Action...'
                  : selectedAction === 'APPROVE' && (actionModalFile?.current_stage || '').includes('Stage 2')
                  ? 'Approve & Forward to Procurement (Form 2)'
                  : selectedAction === 'APPROVE' && (actionModalFile?.current_stage || '').includes('Stage 3')
                  ? 'Approve & Forward to CFO'
                  : selectedAction === 'APPROVE' && (actionModalFile?.current_stage || '').includes('Stage 6')
                  ? 'Lock Funds & Issue Form 6'
                  : selectedAction === 'APPROVE' && (actionModalFile?.current_stage || '').includes('Stage 4')
                  ? 'Approve & Issue Form 4'
                  : selectedAction === 'APPROVE' && (actionModalFile?.current_stage || '').includes('Stage 5')
                  ? 'Grant Executive Approval (Form 5)'
                  : selectedAction === 'APPROVE' && (actionModalFile?.current_stage || '').includes('Stage 7')
                  ? 'Complete Audit & Issue Form 7'
                  : selectedAction === 'APPROVE' && (actionModalFile?.current_stage || '').includes('Stage 8')
                  ? 'Authorize PO Release (Form 8)'
                  : `Confirm ${selectedAction}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 2: 9-STAGE VISUAL BIDIRECTIONAL STEPPER */}
      {/* ============================================================== */}
      {visualModalFile && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(15, 23, 42, 0.6)',
          backdropFilter: 'blur(3px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px'
        }}>
          <div style={{
            background: '#ffffff',
            borderRadius: '12px',
            maxWidth: '820px',
            width: '100%',
            maxHeight: '90vh',
            overflowY: 'auto',
            padding: '28px',
            boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '20px', borderBottom: '1px solid #e2e8f0', paddingBottom: '16px' }}>
              <div>
                <span style={{ fontSize: '11px', fontWeight: 700, color: '#123f91', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  ARG-SOP-PRC-001 Section 8 Architecture
                </span>
                <h3 style={{ margin: '4px 0 0 0', fontSize: '20px', fontWeight: 700, color: '#0f172a' }}>
                  Bidirectional Approval Journey: {visualModalFile.file_number}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setVisualModalFile(null)}
                style={{ background: 'none', border: 'none', fontSize: '20px', cursor: 'pointer', color: '#64748b' }}
              >
                ✕
              </button>
            </div>

            {/* Stepper Display */}
            <div style={{ marginBottom: '24px' }}>
              {/* Forward Steps 1 to 5 */}
              <div style={{ fontSize: '12px', fontWeight: 700, color: '#123f91', textTransform: 'uppercase', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <ArrowRight size={14} /> Forward Movement Track (Stages 1 through 5)
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '8px', marginBottom: '20px' }}>
                {visualSteps.slice(0, 5).map((s) => {
                  const isDone = s.status === 'COMPLETED';
                  const isCur = s.status === 'CURRENT';
                  const isRet = s.status === 'RETURNED';

                  return (
                    <div
                      key={s.sequence}
                      style={{
                        padding: '10px 8px',
                        borderRadius: '8px',
                        border: '1px solid',
                        borderColor: isDone ? '#bbf7d0' : isCur ? '#38bdf8' : isRet ? '#fde68a' : '#e2e8f0',
                        background: isDone ? '#f0fdf4' : isCur ? '#f0f9ff' : isRet ? '#fffbeb' : '#f8fafc',
                        textAlign: 'center'
                      }}
                    >
                      <div style={{
                        width: '24px',
                        height: '24px',
                        borderRadius: '50%',
                        background: isDone ? '#16a34a' : isCur ? '#123f91' : isRet ? '#d97706' : '#cbd5e1',
                        color: '#ffffff',
                        fontSize: '11px',
                        fontWeight: 700,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        margin: '0 auto 6px auto'
                      }}>
                        {isDone ? '✓' : s.sequence}
                      </div>
                      <div style={{ fontSize: '11px', fontWeight: 700, color: '#0f172a', lineHeight: '1.2' }}>
                        {s.stage_name.replace('Stage ', 'Stg ')}
                      </div>
                      <div style={{ fontSize: '10px', color: '#64748b', marginTop: '4px' }}>
                        {s.approver_role}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Reverse Steps 6 to 9 */}
              <div style={{ fontSize: '12px', fontWeight: 700, color: '#d97706', textTransform: 'uppercase', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <RotateCcw size={14} /> Reverse Audit & PO Issuance Track (Stages 6 through 9)
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px' }}>
                {visualSteps.slice(5, 9).map((s) => {
                  const isDone = s.status === 'COMPLETED';
                  const isCur = s.status === 'CURRENT';
                  const isRet = s.status === 'RETURNED';

                  return (
                    <div
                      key={s.sequence}
                      style={{
                        padding: '10px 8px',
                        borderRadius: '8px',
                        border: '1px solid',
                        borderColor: isDone ? '#bbf7d0' : isCur ? '#fbbf24' : isRet ? '#fde68a' : '#e2e8f0',
                        background: isDone ? '#f0fdf4' : isCur ? '#fffbeb' : isRet ? '#fffbeb' : '#f8fafc',
                        textAlign: 'center'
                      }}
                    >
                      <div style={{
                        width: '24px',
                        height: '24px',
                        borderRadius: '50%',
                        background: isDone ? '#16a34a' : isCur ? '#d97706' : isRet ? '#d97706' : '#cbd5e1',
                        color: '#ffffff',
                        fontSize: '11px',
                        fontWeight: 700,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        margin: '0 auto 6px auto'
                      }}>
                        {isDone ? '✓' : s.sequence}
                      </div>
                      <div style={{ fontSize: '11px', fontWeight: 700, color: '#0f172a', lineHeight: '1.2' }}>
                        {s.stage_name.replace('Stage ', 'Stg ')}
                      </div>
                      <div style={{ fontSize: '10px', color: '#64748b', marginTop: '4px' }}>
                        {s.approver_role}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Action History Log */}
            <div>
              <h4 style={{ margin: '0 0 10px 0', fontSize: '14px', fontWeight: 700, color: '#0f172a' }}>
                Chronological Stage Execution Audit Log
              </h4>
              <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                  <thead>
                    <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569' }}>
                      <th style={{ padding: '8px 12px' }}>Seq</th>
                      <th style={{ padding: '8px 12px' }}>Stage Name</th>
                      <th style={{ padding: '8px 12px' }}>Status</th>
                      <th style={{ padding: '8px 12px' }}>Action By</th>
                      <th style={{ padding: '8px 12px' }}>Timestamp</th>
                      <th style={{ padding: '8px 12px' }}>Remarks / Justification</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visualSteps.map((step) => (
                      <tr key={step.sequence} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '8px 12px', fontWeight: 600 }}>{step.sequence}</td>
                        <td style={{ padding: '8px 12px', fontWeight: 500 }}>{step.stage_name}</td>
                        <td style={{ padding: '8px 12px' }}>
                          <span style={{
                            padding: '2px 6px',
                            borderRadius: '4px',
                            fontSize: '11px',
                            fontWeight: 600,
                            background: step.status === 'COMPLETED' ? '#dcfce7' : step.status === 'CURRENT' ? '#e0f2fe' : step.status === 'RETURNED' ? '#fef3c7' : '#f1f5f9',
                            color: step.status === 'COMPLETED' ? '#166534' : step.status === 'CURRENT' ? '#0369a1' : step.status === 'RETURNED' ? '#92400e' : '#64748b'
                          }}>
                            {step.status}
                          </span>
                        </td>
                        <td style={{ padding: '8px 12px', color: '#0f172a' }}>{step.action_by_name || '—'}</td>
                        <td style={{ padding: '8px 12px', color: '#64748b' }}>
                          {step.action_timestamp ? new Date(step.action_timestamp).toLocaleString() : '—'}
                        </td>
                        <td style={{ padding: '8px 12px', color: '#475569', fontStyle: step.comments ? 'normal' : 'italic' }}>
                          {step.comments || 'Awaiting action'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '20px' }}>
              <button
                type="button"
                className="button secondary"
                onClick={() => setVisualModalFile(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 3: CLAUSE 8.3 DELEGATION OF AUTHORITY MANAGEMENT */}
      {/* ============================================================== */}
      {delegationModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(15, 23, 42, 0.6)',
          backdropFilter: 'blur(3px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px'
        }}>
          <div style={{
            background: '#ffffff',
            borderRadius: '12px',
            maxWidth: '750px',
            width: '100%',
            maxHeight: '90vh',
            overflowY: 'auto',
            padding: '28px',
            boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '20px', borderBottom: '1px solid #e2e8f0', paddingBottom: '16px' }}>
              <div>
                <span style={{ fontSize: '11px', fontWeight: 700, color: '#059669', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  ARG-SOP-PRC-001 Clause 8.3
                </span>
                <h3 style={{ margin: '4px 0 0 0', fontSize: '20px', fontWeight: 700, color: '#0f172a' }}>
                  Executive Delegation of Authority
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDelegationModal(false)}
                style={{ background: 'none', border: 'none', fontSize: '20px', cursor: 'pointer', color: '#64748b' }}
              >
                ✕
              </button>
            </div>

            {/* Active Delegations Table */}
            <div style={{ marginBottom: '24px' }}>
              <h4 style={{ margin: '0 0 10px 0', fontSize: '14px', fontWeight: 700, color: '#0f172a' }}>
                Active Authorized Delegations ({delegations.length})
              </h4>
              {delegations.length === 0 ? (
                <div style={{ padding: '20px', textAlign: 'center', background: '#f8fafc', borderRadius: '8px', color: '#64748b', fontSize: '13px' }}>
                  No delegations registered. Higher Management approves directly.
                </div>
              ) : (
                <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', overflow: 'hidden' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                    <thead>
                      <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569' }}>
                        <th style={{ padding: '8px 12px' }}>Delegation #</th>
                        <th style={{ padding: '8px 12px' }}>Role</th>
                        <th style={{ padding: '8px 12px' }}>Delegate User ID</th>
                        <th style={{ padding: '8px 12px' }}>Validity Period</th>
                        <th style={{ padding: '8px 12px' }}>Reason</th>
                        <th style={{ padding: '8px 12px' }}>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {delegations.map(d => (
                        <tr key={d.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '8px 12px', fontWeight: 600, color: '#123f91' }}>{d.delegation_number}</td>
                          <td style={{ padding: '8px 12px' }}>{d.applicable_role}</td>
                          <td style={{ padding: '8px 12px' }}>User #{d.delegate_user_id}</td>
                          <td style={{ padding: '8px 12px', color: '#64748b' }}>
                            {new Date(d.start_date).toLocaleDateString()} – {new Date(d.end_date).toLocaleDateString()}
                          </td>
                          <td style={{ padding: '8px 12px', maxWidth: '200px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {d.delegation_reason}
                          </td>
                          <td style={{ padding: '8px 12px' }}>
                            <span style={{ padding: '2px 6px', borderRadius: '4px', background: d.is_active ? '#dcfce7' : '#f1f5f9', color: d.is_active ? '#166534' : '#64748b', fontSize: '11px', fontWeight: 600 }}>
                              {d.is_active ? 'Active' : 'Expired'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Create Delegation Form */}
            <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
              <h4 style={{ margin: '0 0 12px 0', fontSize: '14px', fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Plus size={16} /> Register New Delegation Authority
              </h4>
              <form onSubmit={handleCreateDelegation}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                      Authority Role:
                    </label>
                    <select
                      value={newDelgRole}
                      onChange={(e) => setNewDelgRole(e.target.value)}
                      style={{ width: '100%', padding: '8px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                    >
                      <option value="GROUP_CEO">Group CEO</option>
                      <option value="CHAIRMAN">Chairman</option>
                      <option value="CFO">Chief Financial Officer</option>
                    </select>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                      Authorized Delegate User ID:
                    </label>
                    <input
                      type="number"
                      value={newDelgDelegateId}
                      onChange={(e) => setNewDelgDelegateId(Number(e.target.value))}
                      style={{ width: '100%', padding: '8px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                      Start Date:
                    </label>
                    <input
                      type="date"
                      value={newDelgStartDate}
                      onChange={(e) => setNewDelgStartDate(e.target.value)}
                      required
                      style={{ width: '100%', padding: '8px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                      End Date:
                    </label>
                    <input
                      type="date"
                      value={newDelgEndDate}
                      onChange={(e) => setNewDelgEndDate(e.target.value)}
                      required
                      style={{ width: '100%', padding: '8px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                    />
                  </div>
                </div>

                <div style={{ marginBottom: '14px' }}>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                    Official Delegation Justification / Reason:
                  </label>
                  <textarea
                    rows={2}
                    placeholder="e.g. Official foreign tour: Delegating CEO sign-off authority per Clause 8.3..."
                    value={newDelgReason}
                    onChange={(e) => setNewDelgReason(e.target.value)}
                    required
                    style={{ width: '100%', padding: '8px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                  <button
                    type="button"
                    className="button secondary"
                    onClick={() => setDelegationModal(false)}
                    disabled={submittingDelg}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="button primary"
                    disabled={submittingDelg}
                  >
                    {submittingDelg ? 'Registering...' : 'Register Delegation'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Quotation Document Lightbox Preview Modal for CFO & CEO Reviews */}
      {previewQuotationModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(15, 23, 42, 0.75)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          zIndex: 10000,
          padding: '20px'
        }}>
          <div style={{
            background: '#ffffff',
            borderRadius: '12px',
            maxWidth: '900px',
            maxHeight: '92vh',
            width: '100%',
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)'
          }}>
            <div style={{
              padding: '14px 20px',
              borderBottom: '1px solid #e2e8f0',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: '#f8fafc'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <FileText size={18} color="#123f91" />
                <div>
                  <h4 style={{ margin: 0, fontSize: '14px', fontWeight: 700, color: '#0f172a' }}>
                    {previewQuotationModal.title}
                  </h4>
                  {previewQuotationModal.filename && (
                    <div style={{ fontSize: '11px', color: '#64748b' }}>
                      File: {previewQuotationModal.filename}
                    </div>
                  )}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <a
                  href={previewQuotationModal.url}
                  download={previewQuotationModal.filename || 'quotation_document'}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    background: '#ffffff',
                    color: '#0f172a',
                    fontSize: '12px',
                    fontWeight: 600,
                    textDecoration: 'none',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                >
                  <Download size={13} /> Download
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewQuotationModal(null)}
                  style={{
                    border: 'none',
                    background: 'none',
                    fontSize: '18px',
                    cursor: 'pointer',
                    color: '#64748b'
                  }}
                >
                  ✕
                </button>
              </div>
            </div>

            <div style={{
              flex: 1,
              padding: '20px',
              overflowY: 'auto',
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              background: '#0f172a',
              minHeight: '400px'
            }}>
              {previewQuotationModal.url.startsWith('data:image') || previewQuotationModal.url.endsWith('.png') || previewQuotationModal.url.endsWith('.jpg') || previewQuotationModal.url.endsWith('.jpeg') ? (
                <img
                  src={previewQuotationModal.url}
                  alt="Supplier quotation document"
                  style={{ maxWidth: '100%', maxHeight: '75vh', objectFit: 'contain', borderRadius: '4px' }}
                />
              ) : (
                <iframe
                  src={previewQuotationModal.url}
                  title="Quotation PDF Preview"
                  style={{ width: '100%', height: '75vh', border: 'none', background: '#ffffff', borderRadius: '4px' }}
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
