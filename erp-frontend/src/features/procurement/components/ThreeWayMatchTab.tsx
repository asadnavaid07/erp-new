import React, { useState, useEffect } from 'react';
import {
  CreditCard,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  FileText,
  Printer,
  Plus,
  RefreshCw,
  Search,
  Building2,
  ShieldCheck,
  Scale,
  Landmark,
  ArrowRight,
  DollarSign,
  FileCheck2,
  Lock,
  Layers,
  Clock,
  Camera,
  Eye,
  Download,
  Package
} from 'lucide-react';
import {
  ThreeWayMatch,
  ThreeWayMatchItem,
  ThreeWayMatchCreatePayload,
  PaymentReleasePayload,
  PaymentReleaseResult,
  PurchaseOrder,
  GoodsReceipt,
  fetchThreeWayMatches,
  performThreeWayMatch,
  releaseProcurementPayment,
  fetchPurchaseOrders,
  fetchGoodsReceipts
} from '../procurementService';
import { ProcurementStatusBadge } from './ProcurementStatusBadge';
import { PrintableLetterheadModal } from '../../../components/OfficialLetterhead';

interface Props {
  company: string;
  onRefresh: () => void;
  notify: (msg: string) => void;
}

export const ThreeWayMatchTab: React.FC<Props> = ({ company, onRefresh, notify }) => {
  const [matches, setMatches] = useState<ThreeWayMatch[]>([]);
  const [pos, setPos] = useState<PurchaseOrder[]>([]);
  const [grns, setGrns] = useState<GoodsReceipt[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  // Three-Way Match Modal State
  const [showMatchModal, setShowMatchModal] = useState(false);
  const [selectedPoId, setSelectedPoId] = useState<number | ''>('');
  const [selectedGrnId, setSelectedGrnId] = useState<number | ''>('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().slice(0, 10));
  const [matchItems, setMatchItems] = useState<ThreeWayMatchItem[]>([]);
  const [submittingMatch, setSubmittingMatch] = useState(false);

  // Payment Release Modal State
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [selectedMatchForPayment, setSelectedMatchForPayment] = useState<ThreeWayMatch | null>(null);
  const [payingAccount, setPayingAccount] = useState('HBL Corporate A/C - 00427901844201');
  const [beneficiaryTitle, setBeneficiaryTitle] = useState('');
  const [beneficiaryIban, setBeneficiaryIban] = useState('PK36HABB0000427901844201');
  const [paymentMode, setPaymentMode] = useState('Bank Wire / RTGS');
  const [amountToPay, setAmountToPay] = useState<number>(0);
  const [submittingPayment, setSubmittingPayment] = useState(false);

  // Match Details / Print Modal
  const [selectedMatchDetails, setSelectedMatchDetails] = useState<ThreeWayMatch | null>(null);

  // Invoice Photo Lightbox Modal
  const [previewInvoicePhoto, setPreviewInvoicePhoto] = useState<{ url: string; title: string; filename?: string } | null>(null);

  // Incoming Form 8 GRN Requests Filter ('pending' | 'all')
  const [grnRequestFilter, setGrnRequestFilter] = useState<'pending' | 'all'>('pending');

  const loadData = async () => {
    setLoading(true);
    try {
      const [mData, pData, gData] = await Promise.all([
        fetchThreeWayMatches(),
        fetchPurchaseOrders(),
        fetchGoodsReceipts()
      ]);
      setMatches(mData);
      setPos(pData);
      setGrns(gData);
    } catch (err: any) {
      notify('Failed to load matching records: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // When PO is selected, auto-select related GRN and build matching lines
  const handlePoSelect = (poId: number, preferredGrnId?: number) => {
    setSelectedPoId(poId);
    const foundPo = pos.find(p => p.id === poId);
    if (!foundPo) return;

    // Find related GRNs
    const relatedGrns = grns.filter(g => g.po_id === poId || g.po_number === foundPo.po_number);
    const chosenGrn = preferredGrnId ? grns.find(g => g.id === preferredGrnId) : (relatedGrns[0] || null);
    if (chosenGrn) {
      setSelectedGrnId(chosenGrn.id);
      if (chosenGrn.supplier_invoice_number) {
        setInvoiceNumber(chosenGrn.supplier_invoice_number);
      } else if (!invoiceNumber) {
        setInvoiceNumber('INV-PH-9021');
      }
    } else if (!invoiceNumber) {
      setInvoiceNumber('INV-PH-9021');
    }

    // Build comparison lines
    const lines: ThreeWayMatchItem[] = (foundPo.items || []).map(poIt => {
      // Sum accepted qty across all related GRNs for this PO item
      let totalAcceptedAcrossGrns = 0;
      relatedGrns.forEach(g => {
        const gi = g.items?.find(item => item.item_code === poIt.item_code);
        if (gi) totalAcceptedAcrossGrns += Number(gi.accepted_qty || 0);
      });
      // Fallback: If totalAcceptedAcrossGrns > 0, match that qty; otherwise match full PO qty
      const recQty = totalAcceptedAcrossGrns > 0 ? totalAcceptedAcrossGrns : poIt.qty;
      return {
        item_code: poIt.item_code,
        po_qty: poIt.qty,
        receipt_qty: recQty,
        invoice_qty: recQty, // Default billed matches accepted (Zero Variance)
        po_rate: poIt.rate,
        invoice_rate: poIt.rate,
        variance_amount: 0,
        status: 'Matched'
      };
    });
    setMatchItems(lines);
  };

  const openMatchModalForPo = (po: PurchaseOrder) => {
    setShowMatchModal(true);
    handlePoSelect(po.id);
    setInvoiceNumber('INV-PH-9021');
  };

  const openMatchModalForGrn = (grn: GoodsReceipt) => {
    const linkedPo = pos.find(p => p.id === grn.po_id || p.po_number === grn.po_number) || (pos.length > 0 ? pos[0] : null);
    if (linkedPo) {
      handlePoSelect(linkedPo.id, grn.id);
    } else {
      setSelectedGrnId(grn.id);
    }
    if (grn.supplier_invoice_number) {
      setInvoiceNumber(grn.supplier_invoice_number);
    } else if (grn.delivery_challan_number) {
      setInvoiceNumber(`INV-${grn.delivery_challan_number}`);
    } else {
      setInvoiceNumber('INV-PH-9021');
    }
    setShowMatchModal(true);
  };

  const handleInvoiceQtyChange = (index: number, val: any) => {
    const updated = [...matchItems];
    const it = { ...updated[index] };
    it.invoice_qty = parseFloat(val) || 0;
    const diff = (it.invoice_qty * it.invoice_rate) - (it.receipt_qty * it.po_rate);
    it.variance_amount = diff;
    if (it.invoice_qty > it.receipt_qty) {
      it.status = 'Quantity Mismatch';
    } else if (it.invoice_rate > it.po_rate) {
      it.status = 'Rate Mismatch';
    } else {
      it.status = 'Matched';
    }
    updated[index] = it;
    setMatchItems(updated);
  };

  const handleInvoiceRateChange = (index: number, val: any) => {
    const updated = [...matchItems];
    const it = { ...updated[index] };
    it.invoice_rate = parseFloat(val) || 0;
    const diff = (it.invoice_qty * it.invoice_rate) - (it.receipt_qty * it.po_rate);
    it.variance_amount = diff;
    if (it.invoice_rate > it.po_rate) {
      it.status = 'Rate Mismatch';
    } else if (it.invoice_qty > it.receipt_qty) {
      it.status = 'Quantity Mismatch';
    } else {
      it.status = 'Matched';
    }
    updated[index] = it;
    setMatchItems(updated);
  };

  const handleExecuteMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPoId || !invoiceNumber.trim()) {
      notify('Please select a Purchase Order and enter Supplier Invoice Number.');
      return;
    }
    const foundPo = pos.find(p => p.id === Number(selectedPoId));
    if (!foundPo) return;

    const foundGrn = grns.find(g => g.id === Number(selectedGrnId));

    const totalInvoiceAmount = matchItems.reduce((acc, it) => acc + (it.invoice_qty * it.invoice_rate), 0);
    const invoiceTax = totalInvoiceAmount * 0.18;

    setSubmittingMatch(true);
    const payload: ThreeWayMatchCreatePayload = {
      company: company || foundPo.company,
      supplier_name: foundPo.supplier_name,
      supplier_id: foundPo.supplier_id,
      purchase_order_reference: foundPo.po_number,
      purchase_receipt_reference: foundGrn?.grn_number || 'N/A',
      purchase_invoice_reference: invoiceNumber,
      invoice_amount: totalInvoiceAmount + invoiceTax,
      invoice_tax: invoiceTax,
      tolerance_percentage: 0,
      verified_by_name: 'Tariq Mahmood (Finance Officer)',
      items: matchItems
    };

    const res = await performThreeWayMatch(payload);
    setSubmittingMatch(false);
    if (res.success && res.data) {
      notify(`Three-Way Match ${res.data.match_number} completed. Status: ${res.data.match_status}`);
      setShowMatchModal(false);
      loadData();
      onRefresh();
    } else {
      notify('Match Error: ' + (res.error || 'Failed to complete matching'));
    }
  };

  const openPaymentModal = (match: ThreeWayMatch) => {
    setSelectedMatchForPayment(match);
    setBeneficiaryTitle(match.supplier_name);
    const invAmt = match.items.reduce((acc, it) => acc + (it.invoice_qty * it.invoice_rate), 0);
    const invTax = Number(match.tax_variance) > 0 ? Number(match.tax_variance) : Math.round(invAmt * 0.18 * 100) / 100;
    setAmountToPay(Math.round((invAmt + invTax) * 100) / 100);
    setShowPaymentModal(true);
  };

  const handleDisbursePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMatchForPayment) return;

    setSubmittingPayment(true);
    const payload: PaymentReleasePayload = {
      match_id: selectedMatchForPayment.id,
      invoice_number: selectedMatchForPayment.purchase_invoice_reference,
      po_number: selectedMatchForPayment.purchase_order_reference,
      amount_to_pay: amountToPay,
      payment_mode: paymentMode,
      paying_bank_account: payingAccount,
      beneficiary_bank_title: beneficiaryTitle,
      beneficiary_iban: beneficiaryIban,
      released_by_name: 'Rashid Khan (CFO)'
    };

    const res = await releaseProcurementPayment(payload);
    setSubmittingPayment(false);
    if (res.success && res.data) {
      notify(`Payment Voucher ${res.data.voucher_number} successfully disbursed! Bank Title Matched: Yes.`);
      setShowPaymentModal(false);
      loadData();
      onRefresh();
    } else {
      notify('Payment Blocked: ' + (res.error || 'Payment disbursement failed'));
    }
  };

  const filteredMatches = matches.filter(m =>
    (m?.match_number || "").toLowerCase().includes((searchTerm || "").toLowerCase()) ||
    (m?.purchase_order_reference || "").toLowerCase().includes((searchTerm || "").toLowerCase()) ||
    (m?.purchase_invoice_reference || "").toLowerCase().includes((searchTerm || "").toLowerCase()) ||
    (m?.supplier_name || "").toLowerCase().includes((searchTerm || "").toLowerCase())
  );

  const cleanMatches = matches.filter(m => m.match_status === 'Matched').length;
  const varianceMatches = matches.filter(m => m.match_status === 'Variance Detected').length;

  // Active Orders Ready for Matching (Includes Partially Received & Received POs)
  const matchedPoRefs = new Set(matches.map(m => m.purchase_order_reference));
  const pendingOrders = pos.filter(p => 
    !matchedPoRefs.has(p.po_number) &&
    (p.status === 'Received' || p.status === 'Partially Received' || grns.some(g => g.po_number === p.po_number || g.po_id === p.id))
  );

  // Incoming Form 8 GRN Requests from Warehouse
  const matchedGrnNumbers = new Set(matches.map(m => m.purchase_receipt_reference).filter(Boolean));
  const pendingGrnRequests = grns.filter(g => !matchedGrnNumbers.has(g.grn_number));
  const displayedGrns = grnRequestFilter === 'pending' ? pendingGrnRequests : grns;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Header Actions */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Scale size={20} color="#123f91" /> Invoice Verification & Payment Clearance
          </h2>
          <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#64748b' }}>
            Verify supplier invoices against Purchase Order rates and warehouse received quantities before releasing payments.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{ position: 'relative' }}>
            <Search size={15} style={{ position: 'absolute', left: '10px', top: '10px', color: '#94a3b8' }} />
            <input
              type="text"
              placeholder="Search matches, POs, invoices..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              style={{
                padding: '8px 12px 8px 32px',
                fontSize: '13px',
                border: '1px solid #cbd5e1',
                borderRadius: '6px',
                width: '240px'
              }}
            />
          </div>

          <button
            type="button"
            className="button secondary"
            onClick={loadData}
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>

          <button
            type="button"
            className="button primary"
            onClick={() => {
              setShowMatchModal(true);
              if (pos.length > 0 && selectedPoId === '') {
                if (pos && pos.length > 0 && pos[0]) handlePoSelect(pos[0].id);
              }
            }}
            style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
          >
            <Plus size={16} /> Run Three-Way Match
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' }}>
        <div style={{ background: '#ffffff', padding: '16px', borderRadius: '10px', border: '1px solid #e2e8f0', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
          <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>Matches Verified</span>
          <div style={{ fontSize: '22px', fontWeight: 700, color: '#0f172a', marginTop: '4px' }}>
            {matches.length} Records
          </div>
          <span style={{ fontSize: '12px', color: '#123f91', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <Layers size={14} /> Algorithmic verification
          </span>
        </div>

        <div style={{ background: '#ffffff', padding: '16px', borderRadius: '10px', border: '1px solid #e2e8f0', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
          <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>100% Compliant (Clean)</span>
          <div style={{ fontSize: '22px', fontWeight: 700, color: '#059669', marginTop: '4px' }}>
            {cleanMatches} Clean
          </div>
          <span style={{ fontSize: '12px', color: '#059669', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <CheckCircle2 size={14} /> Zero price/quantity variance
          </span>
        </div>

        <div style={{ background: '#ffffff', padding: '16px', borderRadius: '10px', border: '1px solid #e2e8f0', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
          <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>Variances Flagged</span>
          <div style={{ fontSize: '22px', fontWeight: 700, color: varianceMatches > 0 ? '#dc2626' : '#059669', marginTop: '4px' }}>
            {varianceMatches} Flagged
          </div>
          {varianceMatches > 0 ? (
            <span style={{ fontSize: '12px', color: '#dc2626', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <AlertTriangle size={14} /> Requires CFO exception
            </span>
          ) : (
            <span style={{ fontSize: '12px', color: '#059669', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <CheckCircle2 size={14} /> All within tolerance (Clean)
            </span>
          )}
        </div>

        <div style={{ background: '#ffffff', padding: '16px', borderRadius: '10px', border: '1px solid #e2e8f0', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
          <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>Bank Title Matching</span>
          <div style={{ fontSize: '16px', fontWeight: 700, color: '#123f91', marginTop: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Landmark size={18} /> Clause 6.2 Enforced
          </div>
          <span style={{ fontSize: '12px', color: '#64748b', marginTop: '4px', display: 'block' }}>
            Third-party transfers prohibited
          </span>
        </div>
      </div>

      {/* SECTION: New 3-Way Match Requests (Form 8 Goods Receipts from Warehouse) */}
      <div style={{
        background: '#ffffff',
        borderRadius: '12px',
        border: '1px solid #bfdbfe',
        padding: '20px',
        boxShadow: '0 2px 8px -2px rgba(37, 99, 235, 0.08)'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{
                background: '#1d4ed8',
                color: '#ffffff',
                fontSize: '11px',
                fontWeight: 700,
                padding: '2px 8px',
                borderRadius: '4px',
                textTransform: 'uppercase'
              }}>
                Form 8 Inbound
              </span>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Scale size={18} color="#1d4ed8" /> New 3-Way Match Requests (Warehouse Goods Receipts)
              </h3>
            </div>
            <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: '#64748b' }}>
              Goods Receipt Notes (Form 8 GRN) submitted by warehouse storekeeper awaiting Three-Way Match verification and invoice clearance. Click any request to open the verification form.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{ display: 'inline-flex', background: '#f1f5f9', padding: '3px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
              <button
                type="button"
                onClick={() => setGrnRequestFilter('pending')}
                style={{
                  padding: '5px 12px',
                  borderRadius: '6px',
                  border: 'none',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  background: grnRequestFilter === 'pending' ? '#1d4ed8' : 'transparent',
                  color: grnRequestFilter === 'pending' ? '#ffffff' : '#64748b',
                  transition: 'all 0.15s ease'
                }}
              >
                Pending Verification ({pendingGrnRequests.length})
              </button>
              <button
                type="button"
                onClick={() => setGrnRequestFilter('all')}
                style={{
                  padding: '5px 12px',
                  borderRadius: '6px',
                  border: 'none',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  background: grnRequestFilter === 'all' ? '#1d4ed8' : 'transparent',
                  color: grnRequestFilter === 'all' ? '#ffffff' : '#64748b',
                  transition: 'all 0.15s ease'
                }}
              >
                All Form 8 GRNs ({grns.length})
              </button>
            </div>
          </div>
        </div>

        {displayedGrns.length > 0 ? (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', background: '#ffffff', borderRadius: '8px', overflow: 'hidden', border: '1px solid #e2e8f0' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', textAlign: 'left' }}>
                  <th style={{ padding: '10px 14px' }}>Form 8 GRN #</th>
                  <th style={{ padding: '10px 14px' }}>Linked Purchase Order</th>
                  <th style={{ padding: '10px 14px' }}>Supplier / Vendor</th>
                  <th style={{ padding: '10px 14px' }}>Challan & Invoice #</th>
                  <th style={{ padding: '10px 14px' }}>Physical Invoice Scan</th>
                  <th style={{ padding: '10px 14px' }}>Store Officer</th>
                  <th style={{ padding: '10px 14px' }}>Verification Status</th>
                  <th style={{ padding: '10px 14px', textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {displayedGrns.map(g => {
                  const isAlreadyMatched = matchedGrnNumbers.has(g.grn_number);
                  return (
                    <tr
                      key={g.id}
                      style={{
                        borderBottom: '1px solid #f1f5f9',
                        cursor: 'pointer',
                        transition: 'background 0.15s ease'
                      }}
                      onMouseEnter={e => (e.currentTarget.style.background = '#eff6ff')}
                      onMouseLeave={e => (e.currentTarget.style.background = '#ffffff')}
                      onClick={() => openMatchModalForGrn(g)}
                    >
                      <td style={{ padding: '10px 14px' }}>
                        <div style={{ fontWeight: 700, color: '#1d4ed8', fontSize: '13px' }}>
                          {g.grn_number}
                        </div>
                        <div style={{ fontSize: '11px', color: '#64748b' }}>
                          {new Date(g.created_at).toLocaleDateString()}
                        </div>
                      </td>

                      <td style={{ padding: '10px 14px' }}>
                        <div style={{ fontWeight: 600, color: '#0f172a' }}>{g.po_number}</div>
                      </td>

                      <td style={{ padding: '10px 14px' }}>
                        <div style={{ fontWeight: 600, color: '#334155' }}>{g.supplier_name}</div>
                      </td>

                      <td style={{ padding: '10px 14px' }}>
                        <div style={{ fontSize: '12px', color: '#0f172a' }}>
                          Challan: <strong style={{ color: '#1e40af' }}>#{g.delivery_challan_number}</strong>
                        </div>
                        {g.supplier_invoice_number && (
                          <div style={{ fontSize: '11px', color: '#15803d', fontWeight: 600 }}>
                            Inv: {g.supplier_invoice_number}
                          </div>
                        )}
                      </td>

                      <td style={{ padding: '10px 14px' }} onClick={e => e.stopPropagation()}>
                        {g.invoice_document_url ? (
                          <button
                            type="button"
                            onClick={() => setPreviewInvoicePhoto({
                              url: g.invoice_document_url!,
                              title: `Physical Invoice: ${g.supplier_invoice_number || g.delivery_challan_number} (${g.grn_number})`,
                              filename: g.invoice_document_name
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
                          >
                            <Camera size={12} /> View Photo
                          </button>
                        ) : (
                          <span style={{ fontSize: '11px', color: '#94a3b8' }}>No scan attached</span>
                        )}
                      </td>

                      <td style={{ padding: '10px 14px', fontSize: '12px', color: '#475569' }}>
                        {g.store_officer_name || 'Store In-Charge'}
                      </td>

                      <td style={{ padding: '10px 14px' }}>
                        {isAlreadyMatched ? (
                          <span style={{
                            padding: '3px 8px',
                            borderRadius: '4px',
                            fontSize: '11px',
                            fontWeight: 700,
                            background: '#dcfce7',
                            color: '#15803d',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '3px'
                          }}>
                            <CheckCircle2 size={11} /> Matched (Form 9 OK)
                          </span>
                        ) : (
                          <span style={{
                            padding: '3px 8px',
                            borderRadius: '4px',
                            fontSize: '11px',
                            fontWeight: 700,
                            background: '#fef3c7',
                            color: '#b45309',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '3px'
                          }}>
                            <Clock size={11} /> Awaiting 3-Way Match
                          </span>
                        )}
                      </td>

                      <td style={{ padding: '10px 14px', textAlign: 'right' }} onClick={e => e.stopPropagation()}>
                        <button
                          type="button"
                          className="button primary"
                          style={{
                            padding: '6px 12px',
                            fontSize: '12px',
                            background: isAlreadyMatched ? '#475569' : '#123f91',
                            borderColor: isAlreadyMatched ? '#475569' : '#123f91',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            cursor: 'pointer'
                          }}
                          onClick={() => openMatchModalForGrn(g)}
                        >
                          <Scale size={13} /> {isAlreadyMatched ? 'Re-Open Match' : 'Execute 3-Way Match'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div style={{
            padding: '24px',
            textAlign: 'center',
            background: '#f8fafc',
            borderRadius: '8px',
            border: '1px dashed #cbd5e1'
          }}>
            <CheckCircle2 size={24} color="#16a34a" style={{ margin: '0 auto 8px auto' }} />
            <div style={{ fontSize: '14px', fontWeight: 600, color: '#0f172a' }}>
              All Form 8 GRNs have completed Three-Way Match verification!
            </div>
            <p style={{ fontSize: '12px', color: '#64748b', margin: '4px 0 12px 0' }}>
              Whenever the warehouse storekeeper submits a new Form 8 GRN, it will automatically appear here as a new verification request.
            </p>
            <button
              type="button"
              className="button secondary"
              style={{ fontSize: '12px', padding: '5px 12px' }}
              onClick={() => setGrnRequestFilter('all')}
            >
              View All Form 8 Records ({grns.length})
            </button>
          </div>
        )}
      </div>

      {/* Matches Table */}
      <div style={{ background: '#ffffff', borderRadius: '10px', border: '1px solid #e2e8f0', overflow: 'hidden' }}>
        <div style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 600, color: '#0f172a' }}>
              Three-Way Match Verification Records
            </h3>
            <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: '#64748b' }}>
              Only matches with status 'Matched' or 'Approved with Variance' are authorized for payment disbursement.
            </p>
          </div>
          <span style={{ fontSize: '12px', fontWeight: 600, color: '#123f91', background: '#f0f9ff', padding: '4px 10px', borderRadius: '6px' }}>
            {filteredMatches.length} Matches
          </span>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', textAlign: 'left' }}>
                <th style={{ padding: '12px 16px' }}>Match Number</th>
                <th style={{ padding: '12px 16px' }}>PO Reference</th>
                <th style={{ padding: '12px 16px' }}>GRN / Receipt</th>
                <th style={{ padding: '12px 16px' }}>Invoice #</th>
                <th style={{ padding: '12px 16px' }}>Supplier Name</th>
                <th style={{ padding: '12px 16px' }}>Match Status</th>
                <th style={{ padding: '12px 16px' }}>Variance Amount</th>
                <th style={{ padding: '12px 16px', textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredMatches.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ padding: '36px', textAlign: 'center', color: '#94a3b8' }}>
                    <Scale size={36} style={{ margin: '0 auto 10px auto', display: 'block', opacity: 0.5 }} />
                    No Three-Way Matches found. Click "Run Three-Way Match" to reconcile an invoice against its Purchase Order and GRN.
                  </td>
                </tr>
              ) : (
                filteredMatches.map(m => (
                  <tr key={m.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '12px 16px', fontWeight: 700, color: '#123f91' }}>
                      {m.match_number}
                    </td>
                    <td style={{ padding: '12px 16px', fontWeight: 600, color: '#0f172a' }}>
                      {m.purchase_order_reference}
                    </td>
                    <td style={{ padding: '12px 16px', color: '#64748b' }}>
                      {m.purchase_receipt_reference || 'SCC Certified'}
                    </td>
                    <td style={{ padding: '12px 16px', fontWeight: 600, color: '#334155' }}>
                      {m.purchase_invoice_reference}
                    </td>
                    <td style={{ padding: '12px 16px', color: '#334155' }}>
                      {m.supplier_name}
                    </td>
                    <td style={{ padding: '12px 16px' }}>
                      <ProcurementStatusBadge status={m.match_status} />
                    </td>
                    <td style={{ padding: '12px 16px', fontWeight: 600, color: m.amount_variance > 0 ? '#dc2626' : '#059669' }}>
                      PKR {m.amount_variance.toLocaleString()}
                    </td>
                    <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: '8px' }}>
                        <button
                          type="button"
                          className="button secondary"
                          onClick={() => setSelectedMatchDetails(m)}
                          style={{ padding: '5px 10px', fontSize: '12px' }}
                        >
                          View Matrix
                        </button>
                        {m.match_status === 'Matched' || m.match_status === 'Approved with Variance' ? (
                          <button
                            type="button"
                            className="button primary"
                            onClick={() => openPaymentModal(m)}
                            style={{ padding: '5px 10px', fontSize: '12px', background: '#059669', borderColor: '#059669', display: 'flex', alignItems: 'center', gap: '4px' }}
                          >
                            <CreditCard size={13} /> Pay
                          </button>
                        ) : (
                          <span style={{ fontSize: '11px', color: '#94a3b8', fontStyle: 'italic', padding: '5px' }}>
                            Gate Blocked
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL 1: Run Three-Way Match */}
      {showMatchModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '20px' }}>
          <div style={{ background: '#ffffff', borderRadius: '12px', width: '100%', maxWidth: '950px', maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.2)' }}>
            <div style={{ padding: '20px 24px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Scale size={20} color="#123f91" /> Execute Three-Way Match Verification
                </h3>
                <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#64748b' }}>
                  Cross-verify Purchase Order rates against Goods Receipt quantities and Supplier Invoice billing.
                </p>
              </div>
              <button type="button" onClick={() => setShowMatchModal(false)} style={{ background: 'none', border: 'none', fontSize: '20px', cursor: 'pointer', color: '#94a3b8' }}>
                ✕
              </button>
            </div>

            <form onSubmit={handleExecuteMatch} style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
              {/* Row 1: Select PO and GRN */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                    Select Purchase Order *
                  </label>
                  <select
                    value={selectedPoId}
                    onChange={e => handlePoSelect(Number(e.target.value))}
                    required
                    style={{ width: '100%', padding: '9px 12px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                  >
                    <option value="">-- Select PO --</option>
                    {pos.map(p => (
                      <option key={p.id} value={p.id}>
                        {p.po_number} | {p.supplier_name} ({p.status})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                    Linked Goods Receipt Note (GRN Form 8)
                  </label>
                  <select
                    value={selectedGrnId}
                    onChange={e => setSelectedGrnId(Number(e.target.value))}
                    style={{ width: '100%', padding: '9px 12px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                  >
                    <option value="">-- No GRN / Service Order --</option>
                    {grns.map(g => (
                      <option key={g.id} value={g.id}>
                        {g.grn_number} | Challan: {g.delivery_challan_number} ({g.status})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Linked GRN Attached Invoice Photo Banner */}
              {(() => {
                const foundGrn = grns.find(g => g.id === Number(selectedGrnId));
                if (!foundGrn?.invoice_document_url) return null;
                return (
                  <div style={{
                    background: '#eff6ff',
                    border: '1px solid #bfdbfe',
                    borderRadius: '8px',
                    padding: '10px 16px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '10px'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Camera size={18} color="#1d4ed8" />
                      <div>
                        <span style={{ fontSize: '12px', fontWeight: 700, color: '#1e3a8a' }}>
                          Physical Supplier Invoice Photo Attached by Warehouse ({foundGrn.grn_number})
                        </span>
                        <div style={{ fontSize: '11px', color: '#64748b' }}>
                          Store Officer: {foundGrn.store_officer_name} • Challan #{foundGrn.delivery_challan_number}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPreviewInvoicePhoto({
                        url: foundGrn.invoice_document_url!,
                        title: `Physical Invoice: ${foundGrn.supplier_invoice_number || foundGrn.delivery_challan_number} (${foundGrn.grn_number})`,
                        filename: foundGrn.invoice_document_name
                      })}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '6px',
                        border: '1px solid #3b82f6',
                        background: '#ffffff',
                        color: '#1d4ed8',
                        fontSize: '11px',
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px'
                      }}
                    >
                      <Eye size={12} /> View Physical Invoice Photo
                    </button>
                  </div>
                );
              })()}

              {/* Row 2: Supplier Invoice Info */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#123f91', marginBottom: '4px' }}>
                    Supplier Sales Tax Invoice # *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. INV-990184"
                    value={invoiceNumber}
                    onChange={e => setInvoiceNumber(e.target.value)}
                    style={{ width: '100%', padding: '8px 12px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#123f91', marginBottom: '4px' }}>
                    Invoice Posting Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={invoiceDate}
                    onChange={e => setInvoiceDate(e.target.value)}
                    style={{ width: '100%', padding: '8px 12px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                  />
                </div>
              </div>

              {/* Row 3: Reconciliation Grid */}
              <div>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#0f172a', marginBottom: '8px' }}>
                  Three-Way Comparison Matrix (PO vs GRN vs Invoice)
                </label>
                <div style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                    <thead>
                      <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#475569' }}>
                        <th style={{ padding: '10px' }}>Item Code</th>
                        <th style={{ padding: '10px', textAlign: 'center' }}>PO Qty</th>
                        <th style={{ padding: '10px', textAlign: 'center' }}>GRN Qty</th>
                        <th style={{ padding: '10px', textAlign: 'center', width: '100px' }}>Billed Qty</th>
                        <th style={{ padding: '10px', textAlign: 'center' }}>PO Rate</th>
                        <th style={{ padding: '10px', textAlign: 'center', width: '110px' }}>Billed Rate</th>
                        <th style={{ padding: '10px', textAlign: 'right' }}>Variance (PKR)</th>
                        <th style={{ padding: '10px', textAlign: 'center' }}>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {matchItems.map((it, idx) => {
                        const hasVar = it.variance_amount !== 0 || it.invoice_qty > it.receipt_qty || it.invoice_rate > it.po_rate;
                        return (
                          <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9', background: hasVar ? '#fff1f2' : '#ffffff' }}>
                            <td style={{ padding: '10px', fontWeight: 600 }}>{it.item_code}</td>
                            <td style={{ padding: '10px', textAlign: 'center' }}>{it.po_qty}</td>
                            <td style={{ padding: '10px', textAlign: 'center', color: '#059669', fontWeight: 700 }}>{it.receipt_qty}</td>
                            <td style={{ padding: '10px' }}>
                              <input
                                type="number"
                                min="0"
                                step="any"
                                value={it.invoice_qty}
                                onChange={e => handleInvoiceQtyChange(idx, e.target.value)}
                                style={{ width: '100%', padding: '5px', border: it.invoice_qty > it.receipt_qty ? '1px solid #f87171' : '1px solid #cbd5e1', borderRadius: '4px' }}
                              />
                            </td>
                            <td style={{ padding: '10px', textAlign: 'center' }}>PKR {it.po_rate.toLocaleString()}</td>
                            <td style={{ padding: '10px' }}>
                              <input
                                type="number"
                                min="0"
                                step="any"
                                value={it.invoice_rate}
                                onChange={e => handleInvoiceRateChange(idx, e.target.value)}
                                style={{ width: '100%', padding: '5px', border: it.invoice_rate > it.po_rate ? '1px solid #f87171' : '1px solid #cbd5e1', borderRadius: '4px' }}
                              />
                            </td>
                            <td style={{ padding: '10px', textAlign: 'right', fontWeight: 700, color: hasVar ? '#dc2626' : '#059669' }}>
                              PKR {it.variance_amount.toLocaleString()}
                            </td>
                            <td style={{ padding: '10px', textAlign: 'center' }}>
                              <span style={{
                                padding: '3px 8px',
                                borderRadius: '4px',
                                fontSize: '11px',
                                fontWeight: 600,
                                background: hasVar ? '#fef2f2' : '#f0fdf4',
                                color: hasVar ? '#dc2626' : '#166534'
                              }}>
                                {it.status}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Live Accepted Value & GST Summary */}
              {matchItems.length > 0 && (() => {
                const netVal = matchItems.reduce((acc, it) => acc + (it.invoice_qty * it.invoice_rate), 0);
                const gstVal = Math.round(netVal * 0.18 * 100) / 100;
                const totalPayable = Math.round((netVal + gstVal) * 100) / 100;
                const totalVar = matchItems.reduce((acc, it) => acc + (Number(it.variance_amount) || 0), 0);
                return (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', background: totalVar === 0 ? '#f0fdf4' : '#fef2f2', padding: '12px 16px', borderRadius: '8px', border: `1px solid ${totalVar === 0 ? '#bbf7d0' : '#fecaca'}`, fontSize: '13px' }}>
                    <div>
                      <span style={{ color: '#475569' }}>Accepted Value Matched (incl. 18% GST): </span>
                      <strong style={{ color: '#059669', fontSize: '15px' }}>PKR {totalPayable.toLocaleString()}</strong>
                      <span style={{ color: '#64748b', fontSize: '12px', marginLeft: '8px' }}>
                        (Net: PKR {netVal.toLocaleString()} + Tax: PKR {gstVal.toLocaleString()})
                      </span>
                    </div>
                    <div>
                      <span style={{ color: '#475569' }}>Variance: </span>
                      <strong style={{ color: totalVar === 0 ? '#059669' : '#dc2626' }}>
                        PKR {totalVar.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {totalVar === 0 ? '(Zero-Variance Match)' : ''}
                      </strong>
                    </div>
                  </div>
                );
              })()}

              {/* Form Buttons */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => setShowMatchModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="button primary"
                  disabled={submittingMatch}
                  style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  <Scale size={16} />
                  {submittingMatch ? 'Reconciling...' : 'Run & Record Three-Way Match'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Payment Release Gate (Clause 6.2 Strict Bank Title Match) */}
      {showPaymentModal && selectedMatchForPayment && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '20px' }}>
          <div style={{ background: '#ffffff', borderRadius: '12px', width: '100%', maxWidth: '650px', maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.2)' }}>
            <div style={{ padding: '20px 24px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <CreditCard size={20} color="#059669" /> Payment Authorization Gate (Clause 6.2)
                </h3>
                <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#64748b' }}>
                  Disburse funds for compliant Three-Way Match {selectedMatchForPayment.match_number}.
                </p>
              </div>
              <button type="button" onClick={() => setShowPaymentModal(false)} style={{ background: 'none', border: 'none', fontSize: '20px', cursor: 'pointer', color: '#94a3b8' }}>
                ✕
              </button>
            </div>

            <form onSubmit={handleDisbursePayment} style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* Compliance Verification Badge */}
              <div style={{ background: '#f0fdf4', padding: '14px 16px', borderRadius: '8px', border: '1px solid #bbf7d0', display: 'flex', alignItems: 'center', gap: '12px' }}>
                <ShieldCheck size={28} color="#059669" />
                <div>
                  <div style={{ fontSize: '13px', fontWeight: 700, color: '#166534' }}>
                    SOP Clause 6.2 Beneficiary Bank Title Verification
                  </div>
                  <div style={{ fontSize: '12px', color: '#15803d' }}>
                    Payment beneficiary matches registered legal vendor name. Third-party transfers prohibited.
                  </div>
                </div>
              </div>

              {/* Match & PO Details */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', background: '#f8fafc', padding: '14px', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '12px' }}>
                <div>
                  <div><strong>PO Reference:</strong> {selectedMatchForPayment.purchase_order_reference}</div>
                  <div><strong>Invoice #:</strong> {selectedMatchForPayment.purchase_invoice_reference}</div>
                </div>
                <div>
                  <div><strong>Registered Vendor:</strong> {selectedMatchForPayment.supplier_name}</div>
                  <div><strong>Match Status:</strong> <span style={{ color: '#059669', fontWeight: 700 }}>{selectedMatchForPayment.match_status}</span></div>
                </div>
              </div>

              {/* Beneficiary Details */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                    Beneficiary Account Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={beneficiaryTitle}
                    onChange={e => setBeneficiaryTitle(e.target.value)}
                    style={{ width: '100%', padding: '8px 12px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                    Beneficiary IBAN / Account # *
                  </label>
                  <input
                    type="text"
                    required
                    value={beneficiaryIban}
                    onChange={e => setBeneficiaryIban(e.target.value)}
                    style={{ width: '100%', padding: '8px 12px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                  />
                </div>
              </div>

              {/* Paying Account & Mode */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                    Company Paying Bank Account
                  </label>
                  <select
                    value={payingAccount}
                    onChange={e => setPayingAccount(e.target.value)}
                    style={{ width: '100%', padding: '8px 12px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                  >
                    <option value="HBL Corporate A/C - 00427901844201">HBL Corporate A/C - 00427901844201</option>
                    <option value="Meezan Bank Islamic A/C - 01029481109">Meezan Bank Islamic A/C - 01029481109</option>
                    <option value="Standard Chartered Operating - 0192844201">Standard Chartered Operating - 0192844201</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                    Disbursement Mode
                  </label>
                  <select
                    value={paymentMode}
                    onChange={e => setPaymentMode(e.target.value)}
                    style={{ width: '100%', padding: '8px 12px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                  >
                    <option value="Bank Wire / RTGS">Bank Wire / RTGS</option>
                    <option value="Crossed Cheque / Pay Order">Crossed Cheque / Pay Order</option>
                    <option value="Online Corporate Transfer">Online Corporate Transfer</option>
                  </select>
                </div>
              </div>

              {/* Amount to Pay */}
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                  Amount Authorized for Disbursement (PKR) *
                </label>
                <input
                  type="number"
                  step="any"
                  required
                  value={amountToPay}
                  onChange={e => setAmountToPay(parseFloat(e.target.value) || 0)}
                  style={{ width: '100%', padding: '10px 12px', fontSize: '16px', fontWeight: 700, color: '#059669', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                />
              </div>

              {/* Form Buttons */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '10px' }}>
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => setShowPaymentModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="button primary"
                  disabled={submittingPayment}
                  style={{ background: '#059669', borderColor: '#059669', display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  <CreditCard size={16} />
                  {submittingPayment ? 'Disbursing...' : 'Disburse & Issue Payment Voucher'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: View Match Matrix Details */}
      {selectedMatchDetails && (
        <PrintableLetterheadModal
          title="Three-Way Reconciliation Certificate"
          badgeText={selectedMatchDetails.match_status}
          printButtonLabel="Print Certificate"
          documentTitle="Three-Way Reconciliation Certificate"
          documentSubtitle="Accounts Payable & Control Matrix (ARG-SOP-PRC-001 Section 11)"
          referenceLabel="Match Ref"
          referenceValue={selectedMatchDetails.match_number}
          dateValue={new Date(selectedMatchDetails.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
          onClose={() => setSelectedMatchDetails(null)}
          notify={notify}
        >
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', background: '#f8fafc', padding: '14px', borderRadius: '6px', border: '1px solid #cbd5e1', marginBottom: '16px', fontSize: '11.5px', lineHeight: 1.55 }}>
              <div>
                <div><strong>Purchase Order:</strong> {selectedMatchDetails.purchase_order_reference}</div>
                <div><strong>Goods Receipt:</strong> {selectedMatchDetails.purchase_receipt_reference || 'SCC Certified'}</div>
                <div><strong>Supplier:</strong> {selectedMatchDetails.supplier_name}</div>
              </div>
              <div>
                <div><strong>Invoice Reference:</strong> {selectedMatchDetails.purchase_invoice_reference}</div>
                <div><strong>Match Status:</strong> <span style={{ fontWeight: 700, color: selectedMatchDetails.match_status === 'Matched' ? '#059669' : '#dc2626' }}>{selectedMatchDetails.match_status}</span></div>
                <div><strong>Verified By:</strong> {selectedMatchDetails.verified_by_name || 'Finance Officer'}</div>
              </div>
            </div>

            <table style={{ width: '100%', tableLayout: 'fixed', borderCollapse: 'collapse', fontSize: '11px', marginBottom: '20px', border: '1px solid #cbd5e1' }}>
              <thead>
                <tr style={{ background: '#1b5fb2', color: '#ffffff', textAlign: 'left', fontSize: '10px', textTransform: 'uppercase' }}>
                  <th style={{ padding: '8px 8px', width: '18%' }}>Item Code</th>
                  <th style={{ padding: '8px 6px', textAlign: 'center', width: '9%' }}>PO Qty</th>
                  <th style={{ padding: '8px 6px', textAlign: 'center', width: '9%' }}>GRN Qty</th>
                  <th style={{ padding: '8px 6px', textAlign: 'center', width: '10%' }}>Inv Qty</th>
                  <th style={{ padding: '8px 8px', textAlign: 'right', width: '14%' }}>PO Rate</th>
                  <th style={{ padding: '8px 8px', textAlign: 'right', width: '14%' }}>Inv Rate</th>
                  <th style={{ padding: '8px 8px', textAlign: 'right', width: '14%' }}>Variance</th>
                  <th style={{ padding: '8px 6px', textAlign: 'center', width: '12%' }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {selectedMatchDetails.items.map((it, idx) => (
                  <tr key={idx} style={{ borderBottom: '1px solid #e2e8f0' }}>
                    <td style={{ padding: '8px 8px', fontWeight: 600, wordBreak: 'break-word' }}>{it.item_code}</td>
                    <td style={{ padding: '8px 6px', textAlign: 'center' }}>{it.po_qty}</td>
                    <td style={{ padding: '8px 6px', textAlign: 'center', color: '#059669', fontWeight: 700 }}>{it.receipt_qty}</td>
                    <td style={{ padding: '8px 6px', textAlign: 'center' }}>{it.invoice_qty}</td>
                    <td style={{ padding: '8px 8px', textAlign: 'right' }}>PKR {it.po_rate.toLocaleString()}</td>
                    <td style={{ padding: '8px 8px', textAlign: 'right' }}>PKR {it.invoice_rate.toLocaleString()}</td>
                    <td style={{ padding: '8px 8px', textAlign: 'right', fontWeight: 700, color: it.variance_amount !== 0 ? '#dc2626' : '#059669' }}>
                      PKR {it.variance_amount.toLocaleString()}
                    </td>
                    <td style={{ padding: '8px 6px', textAlign: 'center' }}>
                      <span style={{ fontSize: '10.5px', fontWeight: 600, color: it.status === 'Matched' ? '#166534' : '#dc2626' }}>
                        {it.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="official-print-avoid-break" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '20px', borderTop: '1px solid #cbd5e1', paddingTop: '16px', marginTop: '8px', textAlign: 'center', fontSize: '10.5px', color: '#475569' }}>
              <div>
                <div style={{ fontWeight: 700, color: '#0f172a' }}>{selectedMatchDetails.verified_by_name || 'Finance Officer'}</div>
                <small>Accounts Payable Verification</small>
              </div>
              <div>
                <div style={{ fontWeight: 700, color: '#0f172a' }}>Internal Audit Review</div>
                <small>PO ⟷ GRN ⟷ Invoice Checked</small>
              </div>
              <div>
                <div style={{ fontWeight: 700, color: '#0f172a' }}>Chief Financial Officer</div>
                <small>Payment Release Authorization</small>
              </div>
            </div>
        </PrintableLetterheadModal>
      )}

      {/* MODAL 4: INVOICE PHOTO LIGHTBOX MODAL */}
      {previewInvoicePhoto && (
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
            maxWidth: '850px',
            maxHeight: '90vh',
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
                <Camera size={18} color="#123f91" />
                <h4 style={{ margin: 0, fontSize: '14px', fontWeight: 700, color: '#0f172a' }}>
                  {previewInvoicePhoto.title}
                </h4>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <a
                  href={previewInvoicePhoto.url}
                  download={previewInvoicePhoto.filename || 'supplier_invoice.png'}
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
                  onClick={() => setPreviewInvoicePhoto(null)}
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
              background: '#0f172a'
            }}>
              {previewInvoicePhoto.url.startsWith('data:image') || previewInvoicePhoto.url.endsWith('.png') || previewInvoicePhoto.url.endsWith('.jpg') || previewInvoicePhoto.url.endsWith('.jpeg') ? (
                <img
                  src={previewInvoicePhoto.url}
                  alt="Supplier physical invoice scan"
                  style={{ maxWidth: '100%', maxHeight: '70vh', objectFit: 'contain', borderRadius: '4px' }}
                />
              ) : (
                <iframe
                  src={previewInvoicePhoto.url}
                  title="Document Preview"
                  style={{ width: '100%', height: '70vh', border: 'none', background: '#ffffff' }}
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
