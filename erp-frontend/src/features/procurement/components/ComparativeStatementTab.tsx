import React, { useState, useEffect } from 'react';
import {
  Scale,
  Plus,
  Search,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Shield,
  Building2,
  FileText,
  Eye,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  XCircle,
  HelpCircle,
  Users,
  Award,
  Layers,
  Upload,
  Download,
  Camera
} from 'lucide-react';
import {
  ComparativeStatement,
  ComparativeStatementCreatePayload,
  ComparativeStatementItem,
  ProcurementExceptionCreatePayload,
  ProcurementExceptionItem,
  RequisitionItem,
  VendorDueDiligenceItem,
  createComparativeStatement,
  createException,
  executeApprovalAction,
  fetchComparativeStatements,
  fetchExceptions,
  reviewException
} from '../procurementService';
import { ProcurementStatusBadge } from './ProcurementStatusBadge';

interface Props {
  requisitions: RequisitionItem[];
  vendors: VendorDueDiligenceItem[];
  company: string;
  onRefresh: () => void;
  notify: (msg: string) => void;
}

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

export const ComparativeStatementTab: React.FC<Props> = ({
  requisitions = [],
  vendors = [],
  company,
  onRefresh,
  notify
}) => {
  const [statements, setStatements] = useState<ComparativeStatement[]>([]);
  const [exceptions, setExceptions] = useState<ProcurementExceptionItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Modals state
  const [createModal, setCreateModal] = useState(false);
  const [selectedStatement, setSelectedStatement] = useState<ComparativeStatement | null>(null);
  const [exceptionModal, setExceptionModal] = useState(false);
  const [createExceptionModal, setCreateExceptionModal] = useState(false);
  const [reforwardReq, setReforwardReq] = useState<RequisitionItem | null>(null);
  const [reforwardRemarks, setReforwardRemarks] = useState('');
  const [submittingReforward, setSubmittingReforward] = useState(false);

  // Form 3 Builder State
  const [selectedReqId, setSelectedReqId] = useState<number | undefined>(undefined);
  const [rfqRef, setRfqRef] = useState('');
  const [marketBenchmark, setMarketBenchmark] = useState<number>(0);
  const [fewerQuotesReason, setFewerQuotesReason] = useState('');
  const [recommendationReason, setRecommendationReason] = useState('');
  const [recommendedSupplierName, setRecommendedSupplierName] = useState('');
  const [submittingCS, setSubmittingCS] = useState(false);

  // Dynamic Quotations List (Defaults to 3 rows per SOP Clause 6.1)
  const [quoteItems, setQuoteItems] = useState<ComparativeStatementItem[]>([
    {
      supplier_name: vendors?.[0]?.supplier_name || 'Premier Industrial Solutions',
      supplier_quotation_reference: 'QUO-2026-01',
      item_code: 'ITEM-001',
      item_name: 'Industrial Spare Unit',
      unit_price: 150000,
      quantity: 1,
      total_amount: 150000,
      taxes: 27000,
      delivery_charges: 5000,
      warranty: '1 Year Manufacturer',
      payment_terms: '30 Days Credit',
      delivery_period_days: 7,
      market_benchmark_diff: 0,
      is_recommended: true,
      evaluation_remarks: 'Technically fully compliant'
    },
    {
      supplier_name: vendors?.[1]?.supplier_name || 'Crescent Engineering Works',
      supplier_quotation_reference: 'QUO-2026-02',
      item_code: 'ITEM-001',
      item_name: 'Industrial Spare Unit',
      unit_price: 165000,
      quantity: 1,
      total_amount: 165000,
      taxes: 29700,
      delivery_charges: 6000,
      warranty: '1 Year Manufacturer',
      payment_terms: '15 Days Credit',
      delivery_period_days: 10,
      market_benchmark_diff: 0,
      is_recommended: false,
      evaluation_remarks: 'Higher price'
    },
    {
      supplier_name: vendors?.[2]?.supplier_name || 'Apex Techno Dynamics',
      supplier_quotation_reference: 'QUO-2026-03',
      item_code: 'ITEM-001',
      item_name: 'Industrial Spare Unit',
      unit_price: 172000,
      quantity: 1,
      total_amount: 172000,
      taxes: 30960,
      delivery_charges: 4500,
      warranty: '6 Months Limited',
      payment_terms: 'Advance 50%',
      delivery_period_days: 14,
      market_benchmark_diff: 0,
      is_recommended: false,
      evaluation_remarks: 'Less favorable warranty'
    }
  ]);

  // Exception Form State
  const [excType, setExcType] = useState('Single Source');
  const [excDept, setExcDept] = useState('Procurement');
  const [excSupplier, setExcSupplier] = useState('');
  const [excJustification, setExcJustification] = useState('');
  const [submittingExc, setSubmittingExc] = useState(false);

  // Quotation Document Lightbox Preview Modal
  const [previewQuotationModal, setPreviewQuotationModal] = useState<{ url: string; title: string; filename?: string } | null>(null);

  // Handle supplier quotation document upload (PNG/JPG/PDF)
  const handleQuotationFileChange = (index: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 12 * 1024 * 1024) {
      notify('Quotation file exceeds 12MB limit. Please choose a smaller file.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const base64 = reader.result as string;
      setQuoteItems(prev => {
        const updated = [...prev];
        updated[index] = {
          ...updated[index],
          quotation_document_url: base64,
          quotation_document_name: file.name
        };
        notify(`Quotation document "${file.name}" attached for ${updated[index].supplier_name || `Vendor #${index + 1}`}.`);
        return updated;
      });
    };
    reader.readAsDataURL(file);
  };

  const loadData = async () => {
    setLoading(true);
    const [csList, excList] = await Promise.all([
      fetchComparativeStatements(),
      fetchExceptions()
    ]);
    setStatements(csList);
    setExceptions(excList);
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  // Update quote item field
  const handleUpdateItem = (index: number, field: keyof ComparativeStatementItem, value: any) => {
    const updated = [...quoteItems];
    (updated[index] as any)[field] = value;

    if (field === 'unit_price' || field === 'quantity') {
      const p = Number(field === 'unit_price' ? value : updated[index].unit_price) || 0;
      const q = Number(field === 'quantity' ? value : updated[index].quantity) || 0;
      updated[index].total_amount = p * q;
    }

    if (marketBenchmark > 0) {
      updated[index].market_benchmark_diff = updated[index].total_amount - marketBenchmark;
    }

    setQuoteItems(updated);
  };

  const handleSetRecommended = (index: number) => {
    const updated = quoteItems.map((it, idx) => ({
      ...it,
      is_recommended: idx === index
    }));
    setQuoteItems(updated);
    setRecommendedSupplierName(updated[index].supplier_name);
  };

  const handleAddQuoteRow = () => {
    setQuoteItems([
      ...quoteItems,
      {
        supplier_name: '',
        supplier_quotation_reference: '',
        item_code: 'ITEM-001',
        item_name: 'Item / Material',
        unit_price: 0,
        quantity: 1,
        total_amount: 0,
        taxes: 0,
        delivery_charges: 0,
        warranty: '1 Year Standard',
        payment_terms: '30 Days Credit',
        delivery_period_days: 7,
        market_benchmark_diff: 0,
        is_recommended: false,
        evaluation_remarks: ''
      }
    ]);
  };

  const handleRemoveQuoteRow = (index: number) => {
    if (quoteItems.length <= 1) return;
    const updated = quoteItems.filter((_, idx) => idx !== index);
    setQuoteItems(updated);
  };

  const handleSelectRequisition = (reqId: number) => {
    setSelectedReqId(reqId);
    const req = (requisitions || []).find(r => r.id === reqId);
    if (req) {
      setRfqRef(`RFQ-${req.file_number}`);
      setMarketBenchmark(Number(req.estimated_amount) || 0);
      const parsed = parseBusinessPurpose(req.business_purpose);
      const itemName = parsed.itemDetails || parsed.mainPurpose || 'Requested Material';
      const parsedQty = parsed.quantity ? parseFloat(parsed.quantity) : 1;
      const validQty = (!isNaN(parsedQty) && parsedQty > 0) ? parsedQty : 1;

      const updated = quoteItems.map(it => ({
        ...it,
        item_name: itemName,
        quantity: validQty,
        total_amount: (it.unit_price || 0) * validQty,
        market_benchmark_diff: ((it.unit_price || 0) * validQty) - Number(req.estimated_amount || 0)
      }));
      setQuoteItems(updated);
    }
  };

  const handleSubmitStatement = async (e: React.FormEvent) => {
    e.preventDefault();
    const distinctSuppliers = new Set((quoteItems || []).map(it => (it?.supplier_name || "").trim().toLowerCase()).filter(Boolean));

    if (distinctSuppliers.size < 3 && !fewerQuotesReason.trim()) {
      notify('SOP Clause 6.1 requires at least 3 distinct quotations or an approved Single-Source / Fewer Quotes justification.');
      return;
    }

    const missingQuote = quoteItems.find(it => !it.quotation_document_url);
    if (missingQuote) {
      notify(`Mandatory Document Missing: Please upload the quotation (PDF or Image) for "${missingQuote.supplier_name || 'all vendors'}".`);
      return;
    }

    const rec = quoteItems.find(it => it.is_recommended);
    if (!rec) {
      notify('Please select one recommended supplier for award.');
      return;
    }

    // Lowest compliant check
    const minPrice = Math.min(...quoteItems.map(it => it.total_amount));
    if (rec.total_amount > minPrice && !recommendationReason.trim()) {
      notify('Lowest Evaluated Bidder Rule (Clause 6.1): Technical/delivery justification is mandatory when selecting a higher-priced supplier.');
      return;
    }

    setSubmittingCS(true);
    const req = requisitions.find(r => r.id === selectedReqId);

    const payload: ComparativeStatementCreatePayload = {
      approval_file_id: selectedReqId,
      rfq_reference: rfqRef,
      material_request_reference: req?.material_request_reference || undefined,
      company,
      department: req?.department || 'Procurement',
      prepared_by_user_id: 99,
      prepared_by_name: 'Tariq Mahmood (Procurement Manager)',
      market_benchmark_amount: marketBenchmark,
      recommended_supplier_name: rec.supplier_name,
      recommendation_justification: recommendationReason || 'Lowest compliant evaluated bid meeting all technical specifications.',
      fewer_than_three_reason: fewerQuotesReason || undefined,
      items: quoteItems
    };

    const res = await createComparativeStatement(payload);
    setSubmittingCS(false);

    if (res.success && res.data) {
      notify(`Comparative Statement ${res.data.statement_number} created successfully on Form 3!`);
      setCreateModal(false);
      loadData();
      onRefresh();
    } else {
      notify(`Error: ${res.error || 'Failed to create Comparative Statement'}`);
    }
  };

  const handleCreateExceptionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!excJustification.trim()) {
      notify('Justification is mandatory for procurement exception.');
      return;
    }

    setSubmittingExc(true);
    const payload: ProcurementExceptionCreatePayload = {
      exception_type: excType,
      company,
      department: excDept,
      requested_by_user_id: 99,
      requested_by_name: 'Tariq Mahmood (Procurement Manager)',
      justification: excJustification,
      related_supplier_name: excSupplier || undefined
    };

    const res = await createException(payload);
    setSubmittingExc(false);

    if (res.success && res.data) {
      notify(`Exception ${res.data.exception_number} submitted for Higher Management approval.`);
      setCreateExceptionModal(false);
      setExcJustification('');
      loadData();
    } else {
      notify(`Error: ${res.error || 'Failed to submit exception'}`);
    }
  };

  const handleReviewExceptionAction = async (id: number, action: 'APPROVE' | 'REJECT') => {
    const res = await reviewException(id, action, 'Group CEO', 'GROUP_CEO', `Exception ${action.toLowerCase()}d per SOP Clause 7.2`);
    if (res.success) {
      notify(`Exception ${action}d successfully.`);
      loadData();
    } else {
      notify(`Error: ${res.error || 'Action failed'}`);
    }
  };

  const filteredStatements = statements.filter(cs => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      (cs?.statement_number || "").toLowerCase().includes(q) ||
      (cs.recommended_supplier_name && cs.recommended_supplier_name.toLowerCase().includes(q)) ||
      (cs.rfq_reference && cs.rfq_reference.toLowerCase().includes(q)) ||
      (cs.department && cs.department.toLowerCase().includes(q))
    );
  });

  const compliantCount = statements.filter(cs => cs.items && cs.items.length >= 3).length;
  const complianceRate = statements.length > 0 ? Math.round((compliantCount / statements.length) * 100) : 100;

  // Requisitions forwarded by Admin at Stage 3 (Ready for Sourcing / Form 3)
  const stage3Reqs = (requisitions || []).filter(r => 
    (r?.current_stage || '').includes('Stage 3') || 
    (r?.current_stage || '').toLowerCase().includes('procurement')
  );
  const filteredStage3Reqs = stage3Reqs.filter(r => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      (r?.file_number || '').toLowerCase().includes(q) ||
      (r?.department || '').toLowerCase().includes(q) ||
      (r?.requester_name || '').toLowerCase().includes(q) ||
      (r?.business_purpose || '').toLowerCase().includes(q)
    );
  });
  const otherReqs = (requisitions || []).filter(r => !stage3Reqs.some(s => s.id === r.id));

  return (
    <div className="procSection">
      {/* KPI Cards */}
      <div className="procKpiGrid">
        <div className="procKpiCard kpiBlue">
          <span className="procKpiLabel">Comparative Statements</span>
          <span className="procKpiValue">{statements.length} Form 3 Statements</span>
          <span className="procKpiSub">Sourcing & selection records</span>
        </div>

        <div className="procKpiCard kpiGreen">
          <span className="procKpiLabel">3-Quotes Rule Adherence</span>
          <span className="procKpiValue">{complianceRate}%</span>
          <span className="procKpiSub">Minimum 3 quotes rule</span>
        </div>

        <div className="procKpiCard kpiBlue">
          <span className="procKpiLabel">Market Benchmarking</span>
          <span className="procKpiValue" style={{ fontSize: '18px', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <TrendingDown size={18} color="#059669" /> Price Variance Verified
          </span>
          <span className="procKpiSub">Real-time savings tracking</span>
        </div>

        <div className="procKpiCard kpiAmber">
          <span className="procKpiLabel">Procurement Exceptions</span>
          <span className="procKpiValue">{exceptions.length} Requests</span>
          <span className="procKpiSub">Single source & emergency cases</span>
        </div>
      </div>

      {/* Control Header */}
      <div className="procCard" style={{ padding: '20px 24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: '#152b43', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Scale size={20} color="#123f91" /> Vendor Quotations & Price Comparison (Form 3)
            </h2>
            <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#64748b' }}>
              Evaluate multiple supplier quotations side-by-side and select the best price and quality for purchase award.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <button
              type="button"
              className="button secondary"
              onClick={() => setExceptionModal(true)}
              style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', padding: '8px 14px' }}
            >
              <Shield size={14} /> Exceptions Log ({exceptions.length})
          </button>

          <button
            type="button"
            className="button primary"
            onClick={() => {
              if (stage3Reqs.length > 0 && !selectedReqId) {
                handleSelectRequisition(stage3Reqs[0].id);
              }
              setCreateModal(true);
            }}
            style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', padding: '8px 14px' }}
          >
            <Plus size={15} /> + New Comparative Statement (Form 3)
          </button>
        </div>
      </div>
    </div>

      {/* Statements Table */}
      <div style={{
        background: '#ffffff',
        borderRadius: '10px',
        border: '1px solid #e2e8f0',
        overflow: 'hidden',
        boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
      }}>
        <div style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ position: 'relative', width: '320px' }}>
            <Search size={15} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input
              type="text"
              placeholder="Search statement #, supplier, RFQ..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                width: '100%',
                padding: '8px 12px 8px 32px',
                fontSize: '13px',
                border: '1px solid #cbd5e1',
                borderRadius: '6px',
                outline: 'none'
              }}
            />
          </div>
          <span style={{ fontSize: '13px', color: '#64748b' }}>
            Showing <strong>{filteredStage3Reqs.length + filteredStatements.length}</strong> Comparative Statements
          </span>
        </div>

        {loading ? (
          <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
            <RefreshCw size={24} className="animate-spin" style={{ margin: '0 auto 8px auto' }} />
            Loading comparative statements...
          </div>
        ) : (filteredStatements.length === 0 && filteredStage3Reqs.length === 0) ? (
          <div style={{ padding: '48px 24px', textAlign: 'center' }}>
            <Scale size={36} color="#94a3b8" style={{ margin: '0 auto 12px auto' }} />
            <h3 style={{ margin: '0 0 6px 0', fontSize: '16px', color: '#0f172a' }}>No Comparative Statements Found</h3>
            <p style={{ margin: '0 0 16px 0', fontSize: '13px', color: '#64748b' }}>
              Create a new Comparative Statement (Form 3) to evaluate supplier quotes for pending requisitions.
            </p>
            <button
              type="button"
              className="button primary"
              onClick={() => {
                if (stage3Reqs.length > 0 && !selectedReqId) {
                  handleSelectRequisition(stage3Reqs[0].id);
                }
                setCreateModal(true);
              }}
              style={{ fontSize: '13px', padding: '8px 16px' }}
            >
              + Create Form 3 Comparative Statement
            </button>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontWeight: 600 }}>
                  <th style={{ padding: '12px 16px' }}>Statement / Form 3 #</th>
                  <th style={{ padding: '12px 16px' }}>RFQ & File Ref</th>
                  <th style={{ padding: '12px 16px' }}>Preparation Date</th>
                  <th style={{ padding: '12px 16px' }}>Quotations Evaluated</th>
                  <th style={{ padding: '12px 16px' }}>Recommended Supplier</th>
                  <th style={{ padding: '12px 16px' }}>Market Benchmark</th>
                  <th style={{ padding: '12px 16px' }}>Status</th>
                  <th style={{ padding: '12px 16px', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {/* 1. Pending Sourcing Requisitions Forwarded by Admin */}
                {filteredStage3Reqs.map(r => {
                  const parsed = parseBusinessPurpose(r.business_purpose);
                  return (
                    <tr
                      key={`stage3-req-${r.id}`}
                      onClick={() => {
                        handleSelectRequisition(r.id);
                        setCreateModal(true);
                      }}
                      style={{
                        borderBottom: '1px solid #f1f5f9',
                        background: '#ffffff',
                        cursor: 'pointer',
                        transition: 'background 0.15s ease'
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = '#f8fafc')}
                      onMouseLeave={(e) => (e.currentTarget.style.background = '#ffffff')}
                      title="Click to prepare Form 3 Comparative Statement for this requisition"
                    >
                      <td style={{ padding: '14px 16px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span style={{
                            padding: '2px 8px',
                            borderRadius: '4px',
                            fontSize: '11px',
                            fontWeight: 600,
                            background: '#f1f5f9',
                            color: '#475569',
                            border: '1px solid #e2e8f0',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px'
                          }}>
                            <Clock size={11} /> Awaiting Form 3
                          </span>
                        </div>
                        <div style={{ fontSize: '13px', fontWeight: 700, color: '#123f91', marginTop: '4px' }}>
                          {r.file_number}
                        </div>
                        <div style={{ fontSize: '11px', color: '#64748b' }}>
                          From: {r.requester_name}
                        </div>
                      </td>

                      <td style={{ padding: '14px 16px' }}>
                        <div style={{ fontWeight: 600, color: '#0f172a' }}>RFQ-{r.file_number}</div>
                        <div style={{ fontSize: '11px', color: '#64748b' }}>
                          {r.department} • {r.procurement_category}
                        </div>
                        {parsed.itemDetails && (
                          <div style={{ fontSize: '11px', color: '#0369a1', marginTop: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '220px' }} title={parsed.itemDetails}>
                            📦 {parsed.itemDetails}
                          </div>
                        )}
                      </td>

                      <td style={{ padding: '14px 16px', color: '#64748b' }}>
                        {new Date(r.created_at).toLocaleDateString()}
                      </td>

                      <td style={{ padding: '14px 16px' }}>
                        <span style={{
                          padding: '3px 8px',
                          borderRadius: '12px',
                          fontSize: '11px',
                          fontWeight: 700,
                          background: '#fee2e2',
                          color: '#991b1b',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px'
                        }}>
                          <AlertTriangle size={12} /> 0 / 3 Quotes (Clause 6.1 Pending)
                        </span>
                      </td>

                      <td style={{ padding: '14px 16px' }}>
                        <span style={{ fontSize: '12px', color: '#64748b', fontStyle: 'italic' }}>
                          Pending Evaluation
                        </span>
                      </td>

                      <td style={{ padding: '14px 16px' }}>
                        <div style={{ fontWeight: 600, color: '#475569' }}>
                          {Number(r.estimated_amount) > 0 ? `PKR ${Number(r.estimated_amount).toLocaleString()}` : <span style={{ fontSize: '11px', fontStyle: 'italic', color: '#64748b' }}>Pending Sourcing</span>}
                        </div>
                      </td>

                      <td style={{ padding: '14px 16px' }}>
                        <ProcurementStatusBadge status={r.approval_status === 'Returned for Revision' ? 'Returned' : 'Pending Sourcing'} />
                      </td>

                      <td style={{ padding: '14px 16px', textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                          {r.approval_status === 'Returned for Revision' && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setReforwardReq(r);
                                setReforwardRemarks('');
                              }}
                              className="button primary"
                              style={{
                                padding: '6px 12px',
                                fontSize: '12px',
                                fontWeight: 600,
                                background: '#059669',
                                borderColor: '#059669',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                whiteSpace: 'nowrap'
                              }}
                            >
                              <CheckCircle2 size={13} /> Re-forward to CFO
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSelectRequisition(r.id);
                              setCreateModal(true);
                            }}
                            className="button primary"
                            style={{
                              padding: '6px 14px',
                              fontSize: '12px',
                              fontWeight: 600,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              whiteSpace: 'nowrap'
                            }}
                          >
                            <Plus size={13} /> Prepare Form 3
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {/* 2. Evaluated Comparative Statements */}
                {filteredStatements.map(cs => {
                  const quotesCount = cs.items ? cs.items.length : 0;
                  const isCompliant = quotesCount >= 3;
                  const recItem = cs.items ? cs.items.find(it => it.is_recommended) : null;

                  return (
                    <tr key={cs.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '14px 16px' }}>
                        <div style={{ fontWeight: 600, color: '#123f91' }}>{cs.statement_number}</div>
                        <div style={{ fontSize: '11px', color: '#64748b' }}>By {cs.prepared_by_name}</div>
                      </td>

                      <td style={{ padding: '14px 16px' }}>
                        <div style={{ fontWeight: 600, color: '#0f172a' }}>{cs.rfq_reference || '—'}</div>
                        <div style={{ fontSize: '11px', color: '#64748b' }}>
                          {cs.approval_file_id ? `File #${cs.approval_file_id}` : 'General RFQ'}
                        </div>
                      </td>

                      <td style={{ padding: '14px 16px', color: '#64748b' }}>
                        {new Date(cs.preparation_date).toLocaleDateString()}
                      </td>

                      <td style={{ padding: '14px 16px' }}>
                        <span style={{
                          padding: '3px 8px',
                          borderRadius: '12px',
                          fontSize: '11px',
                          fontWeight: 700,
                          background: isCompliant ? '#dcfce7' : '#fef3c7',
                          color: isCompliant ? '#166534' : '#92400e',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px'
                        }}>
                          {isCompliant ? <CheckCircle2 size={12} /> : <AlertTriangle size={12} />}
                          {quotesCount} Quotes {isCompliant ? '(Clause 6.1 OK)' : '(Exception Required)'}
                        </span>
                      </td>

                      <td style={{ padding: '14px 16px' }}>
                        <div style={{ fontWeight: 600, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <Award size={14} color="#059669" /> {cs.recommended_supplier_name || '—'}
                        </div>
                        {recItem && (
                          <div style={{ fontSize: '11px', color: '#059669', fontWeight: 600 }}>
                            PKR {Number(recItem.total_amount).toLocaleString()}
                          </div>
                        )}
                      </td>

                      <td style={{ padding: '14px 16px' }}>
                        <div style={{ fontWeight: 600, color: '#475569' }}>
                          PKR {Number(cs.market_benchmark_amount).toLocaleString()}
                        </div>
                      </td>

                      <td style={{ padding: '14px 16px' }}>
                        <ProcurementStatusBadge status={cs.approval_status} />
                      </td>

                      <td style={{ padding: '14px 16px', textAlign: 'right' }}>
                        <button
                          type="button"
                          onClick={() => setSelectedStatement(cs)}
                          style={{
                            padding: '6px 12px',
                            borderRadius: '6px',
                            border: '1px solid #cbd5e1',
                            background: '#ffffff',
                            color: '#123f91',
                            fontSize: '12px',
                            fontWeight: 600,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px'
                          }}
                        >
                          <Eye size={13} /> View Matrix
                        </button>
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
      {/* MODAL 1: FORM 3 COMPARATIVE STATEMENT BUILDER */}
      {/* ============================================================== */}
      {createModal && (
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
            maxWidth: '920px',
            width: '100%',
            maxHeight: '92vh',
            overflowY: 'auto',
            padding: '28px',
            boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '20px', borderBottom: '1px solid #e2e8f0', paddingBottom: '16px' }}>
              <div>
                <span style={{ fontSize: '11px', fontWeight: 700, color: '#123f91', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  ARG-SOP-PRC-001 Clause 6.1 & Form 3
                </span>
                <h3 style={{ margin: '4px 0 0 0', fontSize: '20px', fontWeight: 700, color: '#0f172a' }}>
                  Prepare Comparative Statement (Form 3)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCreateModal(false)}
                style={{ background: 'none', border: 'none', fontSize: '20px', cursor: 'pointer', color: '#64748b' }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmitStatement}>
              {/* Linked Requisition & RFQ Details */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '14px', marginBottom: '20px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                    Linked Requisition File:
                  </label>
                  <select
                    value={selectedReqId || ''}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (val) {
                        handleSelectRequisition(val);
                      } else {
                        setSelectedReqId(undefined);
                      }
                    }}
                    style={{
                      width: '100%',
                      padding: '8px 10px',
                      fontSize: '13px',
                      background: '#ffffff',
                      border: '1px solid #cbd5e1',
                      borderRadius: '6px',
                      color: '#0f172a',
                      fontWeight: 600,
                      minHeight: '38px'
                    }}
                  >
                    <option value="">-- Standalone Sourcing --</option>
                    {stage3Reqs.map(r => (
                      <option key={r.id} value={r.id}>
                        {r.file_number} – {r.department} ({parseBusinessPurpose(r.business_purpose).itemDetails || 'Stage 3'})
                      </option>
                    ))}
                    {selectedReqId && !stage3Reqs.some(r => r.id === selectedReqId) && (() => {
                      const sel = (requisitions || []).find(r => r.id === selectedReqId);
                      return sel ? (
                        <option key={sel.id} value={sel.id}>
                          {sel.file_number} – {sel.department} ({sel.current_stage})
                        </option>
                      ) : null;
                    })()}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                    RFQ Reference:
                  </label>
                  <input
                    type="text"
                    value={rfqRef}
                    onChange={(e) => setRfqRef(e.target.value)}
                    placeholder="e.g. RFQ-2026-0042"
                    required
                    style={{ width: '100%', padding: '8px 10px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                    Market Benchmark Budget (PKR):
                  </label>
                  <input
                    type="number"
                    value={marketBenchmark}
                    onChange={(e) => setMarketBenchmark(Number(e.target.value))}
                    style={{ width: '100%', padding: '8px 10px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                  />
                </div>
              </div>

              {/* Quotations Evaluation Table Header */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <h4 style={{ margin: 0, fontSize: '14px', fontWeight: 700, color: '#0f172a' }}>
                    Supplier Quotations Matrix (Minimum 3 Quotes Required)
                  </h4>
                  <span style={{
                    padding: '2px 8px',
                    borderRadius: '10px',
                    fontSize: '11px',
                    fontWeight: 700,
                    background: quoteItems.length >= 3 ? '#dcfce7' : '#fef3c7',
                    color: quoteItems.length >= 3 ? '#166534' : '#92400e'
                  }}>
                    {quoteItems.length >= 3 ? '✓ 3+ Quotes Met' : `⚠️ Only ${quoteItems.length} Quotes`}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleAddQuoteRow}
                  style={{
                    padding: '4px 10px',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    background: '#f8fafc',
                    color: '#123f91',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                >
                  <Plus size={13} /> Add Supplier Quote
                </button>
              </div>

              {/* Quotations Table */}
              <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', overflow: 'hidden', marginBottom: '20px' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                  <thead>
                    <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569' }}>
                      <th style={{ padding: '8px 10px', width: '40px' }}>Select</th>
                      <th style={{ padding: '8px 10px' }}>Supplier Name</th>
                      <th style={{ padding: '8px 10px', width: '110px' }}>Unit Price (PKR)</th>
                      <th style={{ padding: '8px 10px', width: '70px' }}>Qty</th>
                      <th style={{ padding: '8px 10px', width: '120px' }}>Total Amount</th>
                      <th style={{ padding: '8px 10px', width: '80px' }}>Days</th>
                      <th style={{ padding: '8px 10px' }}>Terms & Warranty</th>
                      <th style={{ padding: '8px 10px', width: '150px' }}>Attach Quote (PDF/Img) *</th>
                      <th style={{ padding: '8px 10px', width: '40px' }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {quoteItems.map((item, idx) => (
                      <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9', background: item.is_recommended ? '#f0fdf4' : '#ffffff' }}>
                        <td style={{ padding: '8px 10px', textAlign: 'center' }}>
                          <input
                            type="radio"
                            name="recommended_supplier"
                            checked={item.is_recommended}
                            onChange={() => handleSetRecommended(idx)}
                            title="Award recommendation"
                          />
                        </td>
                        <td style={{ padding: '8px 10px' }}>
                          <input
                            type="text"
                            value={item.supplier_name}
                            onChange={(e) => handleUpdateItem(idx, 'supplier_name', e.target.value)}
                            placeholder="Supplier name"
                            required
                            style={{ width: '100%', padding: '6px 8px', fontSize: '12px', border: '1px solid #cbd5e1', borderRadius: '4px' }}
                          />
                        </td>
                        <td style={{ padding: '8px 10px' }}>
                          <input
                            type="number"
                            value={item.unit_price}
                            onChange={(e) => handleUpdateItem(idx, 'unit_price', Number(e.target.value))}
                            required
                            style={{ width: '100%', padding: '6px 8px', fontSize: '12px', border: '1px solid #cbd5e1', borderRadius: '4px' }}
                          />
                        </td>
                        <td style={{ padding: '8px 10px' }}>
                          <input
                            type="number"
                            value={item.quantity}
                            onChange={(e) => handleUpdateItem(idx, 'quantity', Number(e.target.value))}
                            required
                            style={{ width: '100%', padding: '6px 8px', fontSize: '12px', border: '1px solid #cbd5e1', borderRadius: '4px' }}
                          />
                        </td>
                        <td style={{ padding: '8px 10px', fontWeight: 700, color: '#0f172a' }}>
                          PKR {Number(item.total_amount).toLocaleString()}
                        </td>
                        <td style={{ padding: '8px 10px' }}>
                          <input
                            type="number"
                            value={item.delivery_period_days}
                            onChange={(e) => handleUpdateItem(idx, 'delivery_period_days', Number(e.target.value))}
                            style={{ width: '100%', padding: '6px 8px', fontSize: '12px', border: '1px solid #cbd5e1', borderRadius: '4px' }}
                          />
                        </td>
                        <td style={{ padding: '8px 10px' }}>
                          <input
                            type="text"
                            value={item.payment_terms || ''}
                            onChange={(e) => handleUpdateItem(idx, 'payment_terms', e.target.value)}
                            placeholder="e.g. 30 Days Credit"
                            style={{ width: '100%', padding: '6px 8px', fontSize: '12px', border: '1px solid #cbd5e1', borderRadius: '4px' }}
                          />
                        </td>
                        <td style={{ padding: '8px 10px' }}>
                          {item.quotation_document_url ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <button
                                type="button"
                                onClick={() => setPreviewQuotationModal({
                                  url: item.quotation_document_url!,
                                  title: `Quotation: ${item.supplier_name || 'Vendor'}`,
                                  filename: item.quotation_document_name
                                })}
                                style={{
                                  padding: '4px 6px',
                                  background: '#eff6ff',
                                  color: '#1d4ed8',
                                  border: '1px solid #bfdbfe',
                                  borderRadius: '4px',
                                  fontSize: '11px',
                                  cursor: 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '3px'
                                }}
                                title={item.quotation_document_name || 'View document'}
                              >
                                <Eye size={12} /> View
                              </button>
                              <label
                                style={{
                                  cursor: 'pointer',
                                  padding: '4px 6px',
                                  background: '#f1f5f9',
                                  border: '1px solid #cbd5e1',
                                  borderRadius: '4px',
                                  fontSize: '11px',
                                  color: '#475569',
                                  display: 'flex',
                                  alignItems: 'center'
                                }}
                                title="Replace file"
                              >
                                <Upload size={11} />
                                <input
                                  type="file"
                                  accept=".pdf,.png,.jpg,.jpeg"
                                  style={{ display: 'none' }}
                                  onChange={(e) => handleQuotationFileChange(idx, e)}
                                />
                              </label>
                              <button
                                type="button"
                                onClick={() => {
                                  handleUpdateItem(idx, 'quotation_document_url', '');
                                  handleUpdateItem(idx, 'quotation_document_name', '');
                                }}
                                style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', fontSize: '12px', padding: '0 2px' }}
                                title="Remove attachment"
                              >
                                ✕
                              </button>
                            </div>
                          ) : (
                            <label
                              style={{
                                cursor: 'pointer',
                                padding: '5px 8px',
                                background: '#f8fafc',
                                border: '1px dashed #dc2626',
                                borderRadius: '4px',
                                fontSize: '11px',
                                color: '#b91c1c',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                width: '100%',
                                justifyContent: 'center',
                                boxSizing: 'border-box'
                              }}
                            >
                              <Upload size={12} />
                              <span>Upload Quote</span>
                              <input
                                type="file"
                                accept=".pdf,.png,.jpg,.jpeg"
                                style={{ display: 'none' }}
                                onChange={(e) => handleQuotationFileChange(idx, e)}
                              />
                            </label>
                          )}
                        </td>
                        <td style={{ padding: '8px 10px', textAlign: 'center' }}>
                          {quoteItems.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveQuoteRow(idx)}
                              style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: '14px' }}
                              title="Remove row"
                            >
                              ✕
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Lowest Bidder Justification if selected higher than lowest */}
              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                  Selection Justification (Mandatory if selecting supplier offering higher price than the lowest bid):
                </label>
                <textarea
                  rows={2}
                  value={recommendationReason}
                  onChange={(e) => setRecommendationReason(e.target.value)}
                  placeholder="e.g. Evaluated lowest compliant bidder meeting delivery schedule and technical specification..."
                  style={{ width: '100%', padding: '8px 10px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                />
              </div>

              {/* Fewer Than 3 Quotes Warning / Reason */}
              {quoteItems.length < 3 && (
                <div style={{ background: '#fffbeb', border: '1px solid #fde68a', padding: '14px', borderRadius: '8px', marginBottom: '16px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#b45309', fontWeight: 700, fontSize: '13px', marginBottom: '6px' }}>
                    <AlertTriangle size={15} /> Clause 6.1 Exception: Fewer than 3 Quotations
                  </div>
                  <label style={{ display: 'block', fontSize: '12px', color: '#92400e', marginBottom: '4px' }}>
                    State official market reason why 3 quotes could not be obtained:
                  </label>
                  <textarea
                    rows={2}
                    value={fewerQuotesReason}
                    onChange={(e) => setFewerQuotesReason(e.target.value)}
                    placeholder="e.g. Proprietary parts available only from authorized distributor, or emergency breakdown..."
                    style={{ width: '100%', padding: '6px 8px', fontSize: '12px', border: '1px solid #fcd34d', borderRadius: '4px', background: '#ffffff' }}
                  />
                </div>
              )}

              {/* Modal Buttons */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', borderTop: '1px solid #e2e8f0', paddingTop: '16px' }}>
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => setCreateModal(false)}
                  disabled={submittingCS}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="button primary"
                  disabled={submittingCS}
                >
                  {submittingCS ? 'Saving Statement...' : 'Submit Form 3 Comparative Statement'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 2: SIDE-BY-SIDE QUOTATION COMPARISON MATRIX */}
      {/* ============================================================== */}
      {selectedStatement && (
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
            maxWidth: '850px',
            width: '100%',
            maxHeight: '90vh',
            overflowY: 'auto',
            padding: '28px',
            boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '20px', borderBottom: '1px solid #e2e8f0', paddingBottom: '16px' }}>
              <div>
                <span style={{ fontSize: '11px', fontWeight: 700, color: '#123f91', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Form 3 Evaluation Matrix
                </span>
                <h3 style={{ margin: '4px 0 0 0', fontSize: '20px', fontWeight: 700, color: '#0f172a' }}>
                  Comparative Statement: {selectedStatement.statement_number}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStatement(null)}
                style={{ background: 'none', border: 'none', fontSize: '20px', cursor: 'pointer', color: '#64748b' }}
              >
                ✕
              </button>
            </div>

            {/* Benchmark & Summary Bar */}
            <div style={{ background: '#f8fafc', padding: '14px', borderRadius: '8px', border: '1px solid #e2e8f0', marginBottom: '20px', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px', fontSize: '12px' }}>
              <div>
                <span style={{ color: '#64748b' }}>RFQ Reference:</span>
                <div style={{ fontWeight: 600, color: '#0f172a' }}>{selectedStatement.rfq_reference || '—'}</div>
              </div>
              <div>
                <span style={{ color: '#64748b' }}>Market Benchmark:</span>
                <div style={{ fontWeight: 700, color: '#0f172a' }}>PKR {Number(selectedStatement.market_benchmark_amount).toLocaleString()}</div>
              </div>
              <div>
                <span style={{ color: '#64748b' }}>Recommended Supplier:</span>
                <div style={{ fontWeight: 700, color: '#059669', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <Award size={14} /> {selectedStatement.recommended_supplier_name}
                </div>
              </div>
            </div>

            {/* Side-by-side columns */}
            <div style={{ display: 'grid', gridTemplateColumns: `repeat(${selectedStatement.items?.length || 1}, 1fr)`, gap: '12px', marginBottom: '20px' }}>
              {selectedStatement.items?.map((it, idx) => (
                <div
                  key={idx}
                  style={{
                    border: '2px solid',
                    borderColor: it.is_recommended ? '#10b981' : '#e2e8f0',
                    borderRadius: '8px',
                    padding: '16px',
                    background: it.is_recommended ? '#f0fdf4' : '#ffffff'
                  }}
                >
                  {it.is_recommended && (
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: '#10b981', color: '#ffffff', padding: '2px 8px', borderRadius: '4px', fontSize: '10px', fontWeight: 700, marginBottom: '8px' }}>
                      <Award size={12} /> RECOMMENDED
                    </div>
                  )}
                  <h4 style={{ margin: '0 0 6px 0', fontSize: '14px', fontWeight: 700, color: '#0f172a' }}>
                    {it.supplier_name}
                  </h4>
                  <div style={{ fontSize: '11px', color: '#64748b', marginBottom: '12px' }}>
                    Ref: {it.supplier_quotation_reference || 'QUO-00' + (idx + 1)}
                  </div>

                  <div style={{ fontSize: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div>
                      <span style={{ color: '#64748b', display: 'block', fontSize: '11px' }}>Total Bid Amount:</span>
                      <strong style={{ fontSize: '16px', color: '#0f172a' }}>PKR {Number(it.total_amount).toLocaleString()}</strong>
                    </div>

                    <div>
                      <span style={{ color: '#64748b', display: 'block', fontSize: '11px' }}>Unit Rate:</span>
                      <span>PKR {Number(it.unit_price).toLocaleString()}</span>
                    </div>

                    <div>
                      <span style={{ color: '#64748b', display: 'block', fontSize: '11px' }}>Delivery Period:</span>
                      <span>{it.delivery_period_days} Days</span>
                    </div>

                    <div>
                      <span style={{ color: '#64748b', display: 'block', fontSize: '11px' }}>Warranty:</span>
                      <span>{it.warranty || 'Standard'}</span>
                    </div>

                    <div>
                      <span style={{ color: '#64748b', display: 'block', fontSize: '11px' }}>Payment Terms:</span>
                      <span>{it.payment_terms || 'Net 30'}</span>
                    </div>

                    {it.quotation_document_url && (
                      <div style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px solid #f1f5f9' }}>
                        <button
                          type="button"
                          onClick={() => setPreviewQuotationModal({
                            url: it.quotation_document_url!,
                            title: `Quotation Document: ${it.supplier_name}`,
                            filename: it.quotation_document_name
                          })}
                          style={{
                            width: '100%',
                            padding: '6px 8px',
                            background: '#eff6ff',
                            color: '#1d4ed8',
                            border: '1px solid #bfdbfe',
                            borderRadius: '4px',
                            fontSize: '11px',
                            fontWeight: 600,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '4px'
                          }}
                        >
                          <Eye size={12} /> View Attached Quotation
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Selection Justification */}
            <div style={{ background: '#f8fafc', padding: '14px', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '12px', marginBottom: '20px' }}>
              <strong style={{ color: '#0f172a', display: 'block', marginBottom: '4px' }}>Official Selection Justification:</strong>
              <p style={{ margin: 0, color: '#475569' }}>{selectedStatement.recommendation_justification || 'Lowest evaluated compliant offer.'}</p>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="button secondary"
                onClick={() => setSelectedStatement(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 3: PROCUREMENT EXCEPTIONS LIST & REQUEST */}
      {/* ============================================================== */}
      {exceptionModal && (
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
            maxWidth: '780px',
            width: '100%',
            maxHeight: '90vh',
            overflowY: 'auto',
            padding: '28px',
            boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '20px', borderBottom: '1px solid #e2e8f0', paddingBottom: '16px' }}>
              <div>
                <span style={{ fontSize: '11px', fontWeight: 700, color: '#d97706', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  ARG-SOP-PRC-001 Clause 7.2
                </span>
                <h3 style={{ margin: '4px 0 0 0', fontSize: '20px', fontWeight: 700, color: '#0f172a' }}>
                  Procurement Exceptions & Single-Source Governance
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setExceptionModal(false)}
                style={{ background: 'none', border: 'none', fontSize: '20px', cursor: 'pointer', color: '#64748b' }}
              >
                ✕
              </button>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '14px' }}>
              <button
                type="button"
                className="button primary"
                onClick={() => setCreateExceptionModal(true)}
                style={{ fontSize: '12px', padding: '6px 12px' }}
              >
                + Request Exception
              </button>
            </div>

            {/* Exceptions Table */}
            <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', overflow: 'hidden' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                <thead>
                  <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569' }}>
                    <th style={{ padding: '8px 12px' }}>Exception #</th>
                    <th style={{ padding: '8px 12px' }}>Type</th>
                    <th style={{ padding: '8px 12px' }}>Dept & Supplier</th>
                    <th style={{ padding: '8px 12px' }}>Justification</th>
                    <th style={{ padding: '8px 12px' }}>Status</th>
                    <th style={{ padding: '8px 12px', textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {exceptions.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ padding: '20px', textAlign: 'center', color: '#94a3b8' }}>
                        No procurement exceptions registered.
                      </td>
                    </tr>
                  ) : (
                    exceptions.map(e => (
                      <tr key={e.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '8px 12px', fontWeight: 600, color: '#123f91' }}>{e.exception_number}</td>
                        <td style={{ padding: '8px 12px', fontWeight: 500 }}>{e.exception_type}</td>
                        <td style={{ padding: '8px 12px' }}>
                          <div>{e.department}</div>
                          <small style={{ color: '#64748b' }}>{e.related_supplier_name || '—'}</small>
                        </td>
                        <td style={{ padding: '8px 12px', maxWidth: '220px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {e.justification}
                        </td>
                        <td style={{ padding: '8px 12px' }}>
                          <span style={{
                            padding: '2px 6px',
                            borderRadius: '4px',
                            fontSize: '11px',
                            fontWeight: 600,
                            background: e.exception_status === 'Approved' ? '#dcfce7' : e.exception_status === 'Rejected' ? '#fee2e2' : '#fef3c7',
                            color: e.exception_status === 'Approved' ? '#166534' : e.exception_status === 'Rejected' ? '#b91c1c' : '#92400e'
                          }}>
                            {e.exception_status}
                          </span>
                        </td>
                        <td style={{ padding: '8px 12px', textAlign: 'right' }}>
                          {e.exception_status === 'Pending' && (
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px' }}>
                              <button
                                type="button"
                                onClick={() => handleReviewExceptionAction(e.id, 'APPROVE')}
                                style={{ padding: '3px 8px', borderRadius: '4px', background: '#059669', color: '#ffffff', border: 'none', cursor: 'pointer', fontSize: '11px', fontWeight: 600 }}
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => handleReviewExceptionAction(e.id, 'REJECT')}
                                style={{ padding: '3px 8px', borderRadius: '4px', background: '#dc2626', color: '#ffffff', border: 'none', cursor: 'pointer', fontSize: '11px', fontWeight: 600 }}
                              >
                                Reject
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '20px' }}>
              <button
                type="button"
                className="button secondary"
                onClick={() => setExceptionModal(false)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 4: CREATE PROCUREMENT EXCEPTION FORM */}
      {/* ============================================================== */}
      {createExceptionModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(15, 23, 42, 0.7)',
          backdropFilter: 'blur(3px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1100,
          padding: '20px'
        }}>
          <div style={{
            background: '#ffffff',
            borderRadius: '12px',
            maxWidth: '540px',
            width: '100%',
            padding: '24px',
            boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)'
          }}>
            <h3 style={{ margin: '0 0 16px 0', fontSize: '18px', fontWeight: 700, color: '#0f172a' }}>
              Request Procurement Exception
            </h3>

            <form onSubmit={handleCreateExceptionSubmit}>
              <div style={{ marginBottom: '12px' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                  Exception Type:
                </label>
                <select
                  value={excType}
                  onChange={(e) => setExcType(e.target.value)}
                  style={{ width: '100%', padding: '8px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                >
                  <option value="Single-Source Procurement">Single-Source Procurement (Sole Manufacturer/Distributor)</option>
                  <option value="Emergency Purchase">Emergency Plant Breakdown Purchase</option>
                  <option value="Fewer-Than-Three-Quotations">Fewer-Than-Three-Quotations</option>
                  <option value="Budget Exceeded">Budget Exceeded</option>
                </select>
              </div>

              <div style={{ marginBottom: '12px' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                  Department:
                </label>
                <input
                  type="text"
                  value={excDept}
                  onChange={(e) => setExcDept(e.target.value)}
                  required
                  style={{ width: '100%', padding: '8px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                />
              </div>

              <div style={{ marginBottom: '12px' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                  Target Supplier Name:
                </label>
                <input
                  type="text"
                  value={excSupplier}
                  onChange={(e) => setExcSupplier(e.target.value)}
                  placeholder="e.g. Siemens Pakistan"
                  style={{ width: '100%', padding: '8px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                />
              </div>

              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                  Detailed Official Justification:
                </label>
                <textarea
                  rows={3}
                  value={excJustification}
                  onChange={(e) => setExcJustification(e.target.value)}
                  placeholder="State technical reasons, OEM certificates, or emergency urgency..."
                  required
                  style={{ width: '100%', padding: '8px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => setCreateExceptionModal(false)}
                  disabled={submittingExc}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="button primary"
                  disabled={submittingExc}
                >
                  {submittingExc ? 'Submitting...' : 'Submit Exception Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quotation Document Lightbox Preview Modal */}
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

      {/* MODAL: RE-FORWARD RETURNED STAGE 3 FILE TO CFO (STEP 6) */}
      {reforwardReq && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 10000,
            padding: '20px'
          }}
        >
          <div style={{ background: '#ffffff', borderRadius: '12px', width: '100%', maxWidth: '520px', overflow: 'hidden', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.2)' }}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: '#0f172a' }}>
                  Re-forward {reforwardReq.file_number} to CFO
                </h3>
                <p style={{ margin: '3px 0 0 0', fontSize: '12px', color: '#64748b' }}>
                  Submit procurement clarification and forward back to Stage 4: CFO Review.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReforwardReq(null)}
                style={{ border: 'none', background: 'none', fontSize: '18px', cursor: 'pointer', color: '#64748b' }}
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!reforwardRemarks.trim()) {
                  notify('Please enter clarification remarks before forwarding to CFO.');
                  return;
                }
                setSubmittingReforward(true);
                const res = await executeApprovalAction(reforwardReq.id, {
                  action: 'APPROVE',
                  action_by_user_id: 99,
                  action_by_name: 'Bilal Ahmed (Director Procurement)',
                  approver_role: 'PROCUREMENT_MANAGER',
                  comments: reforwardRemarks.trim()
                });
                setSubmittingReforward(false);
                if (res.success && res.data) {
                  notify(`File ${res.data.file_number} re-forwarded to ${res.data.current_stage}.`);
                  setReforwardReq(null);
                  setReforwardRemarks('');
                  loadData();
                  onRefresh();
                } else {
                  notify(`Error: ${res.error || 'Failed to forward file to CFO'}`);
                }
              }}
              style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}
            >
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                  Clarification / Negotiation Remarks *
                </label>
                <textarea
                  rows={4}
                  required
                  value={reforwardRemarks}
                  onChange={(e) => setReforwardRemarks(e.target.value)}
                  placeholder="Enter vendor negotiation details / clarification for CFO..."
                  style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px', resize: 'vertical' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => setReforwardReq(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="button primary"
                  disabled={submittingReforward}
                  style={{ background: '#059669', borderColor: '#059669' }}
                >
                  {submittingReforward ? 'Forwarding...' : 'Approve & Forward to CFO'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
