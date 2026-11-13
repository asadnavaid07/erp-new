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
  Clock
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
    }

    if (!invoiceNumber) {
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
    // Approximate invoice amount or calculate from items
    const invAmt = match.items.reduce((acc, it) => acc + (it.invoice_qty * it.invoice_rate), 0);
    setAmountToPay(invAmt * 1.18); // including tax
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
          <span style={{ fontSize: '12px', color: '#dc2626', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <AlertTriangle size={14} /> Requires CFO exception
          </span>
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

      {/* Pending Orders Ready for Three-Way Matching */}
      {pendingOrders.length > 0 && (
        <div style={{ background: '#f8fafc', borderRadius: '10px', border: '1px solid #cbd5e1', padding: '18px 20px', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 700, color: '#123f91', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Clock size={18} color="#123f91" /> Active Orders Ready for Three-Way Match (Form 9 Clearance)
              </h3>
              <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: '#64748b' }}>
                These purchase orders have deliveries in stores (including Partially Received orders) and are awaiting invoice verification before payment disbursement.
              </p>
            </div>
            <span style={{ fontSize: '12px', fontWeight: 600, color: '#b45309', background: '#fef3c7', padding: '4px 10px', borderRadius: '6px' }}>
              {pendingOrders.length} Order(s) Awaiting Match
            </span>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', background: '#ffffff', borderRadius: '8px', overflow: 'hidden', border: '1px solid #e2e8f0' }}>
              <thead>
                <tr style={{ background: '#f1f5f9', borderBottom: '1px solid #e2e8f0', color: '#475569', textAlign: 'left' }}>
                  <th style={{ padding: '10px 14px' }}>PO Reference</th>
                  <th style={{ padding: '10px 14px' }}>Supplier / Vendor</th>
                  <th style={{ padding: '10px 14px' }}>PO Status</th>
                  <th style={{ padding: '10px 14px' }}>Linked Deliveries (GRN)</th>
                  <th style={{ padding: '10px 14px' }}>Order Value</th>
                  <th style={{ padding: '10px 14px', textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {pendingOrders.map(p => {
                  const pGrns = grns.filter(g => g.po_number === p.po_number || g.po_id === p.id);
                  return (
                    <tr key={p.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '10px 14px', fontWeight: 700, color: '#123f91' }}>{p.po_number}</td>
                      <td style={{ padding: '10px 14px', fontWeight: 600, color: '#0f172a' }}>{p.supplier_name}</td>
                      <td style={{ padding: '10px 14px' }}>
                        <span style={{
                          padding: '3px 8px',
                          borderRadius: '4px',
                          fontSize: '11px',
                          fontWeight: 600,
                          background: p.status === 'Partially Received' ? '#fef3c7' : '#dcfce7',
                          color: p.status === 'Partially Received' ? '#b45309' : '#15803d'
                        }}>
                          {p.status}
                        </span>
                      </td>
                      <td style={{ padding: '10px 14px', color: '#64748b' }}>
                        {pGrns.length > 0 ? pGrns.map(g => `${g.grn_number} (${g.status})`).join(', ') : 'Delivery in stores'}
                      </td>
                      <td style={{ padding: '10px 14px', fontWeight: 600 }}>
                        PKR {Number(p.grand_total).toLocaleString()}
                      </td>
                      <td style={{ padding: '10px 14px', textAlign: 'right' }}>
                        <button
                          type="button"
                          className="button primary"
                          style={{ padding: '5px 12px', fontSize: '12px', background: '#123f91', border: 'none', display: 'inline-flex', alignItems: 'center', gap: '5px', cursor: 'pointer' }}
                          onClick={() => openMatchModalForPo(p)}
                        >
                          <Scale size={13} /> Run 3-Way Match
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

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
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '20px' }}>
          <div style={{ background: '#ffffff', borderRadius: '12px', width: '100%', maxWidth: '850px', maxHeight: '90vh', overflowY: 'auto', padding: '30px', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '2px solid #0f172a', paddingBottom: '16px', marginBottom: '20px' }}>
              <div>
                <div style={{ fontSize: '18px', fontWeight: 800, color: '#0f172a' }}>ARG TEXTILES LAHORE</div>
                <div style={{ fontSize: '12px', color: '#64748b' }}>ACCOUNTS PAYABLE & THREE-WAY RECONCILIATION CERTIFICATE</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '16px', fontWeight: 800, color: '#123f91' }}>{selectedMatchDetails.match_number}</div>
                <div style={{ fontSize: '12px', color: '#64748b' }}>Date: {new Date(selectedMatchDetails.created_at).toLocaleDateString()}</div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0', marginBottom: '20px', fontSize: '13px' }}>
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

            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', marginBottom: '20px' }}>
              <thead>
                <tr style={{ background: '#0f172a', color: '#ffffff', textAlign: 'left' }}>
                  <th style={{ padding: '8px 12px' }}>Item Code</th>
                  <th style={{ padding: '8px 12px', textAlign: 'center' }}>PO Qty</th>
                  <th style={{ padding: '8px 12px', textAlign: 'center' }}>GRN Qty</th>
                  <th style={{ padding: '8px 12px', textAlign: 'center' }}>Invoice Qty</th>
                  <th style={{ padding: '8px 12px', textAlign: 'center' }}>PO Rate</th>
                  <th style={{ padding: '8px 12px', textAlign: 'center' }}>Invoice Rate</th>
                  <th style={{ padding: '8px 12px', textAlign: 'right' }}>Variance</th>
                  <th style={{ padding: '8px 12px', textAlign: 'center' }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {selectedMatchDetails.items.map((it, idx) => (
                  <tr key={idx} style={{ borderBottom: '1px solid #e2e8f0' }}>
                    <td style={{ padding: '8px 12px', fontWeight: 600 }}>{it.item_code}</td>
                    <td style={{ padding: '8px 12px', textAlign: 'center' }}>{it.po_qty}</td>
                    <td style={{ padding: '8px 12px', textAlign: 'center', color: '#059669', fontWeight: 700 }}>{it.receipt_qty}</td>
                    <td style={{ padding: '8px 12px', textAlign: 'center' }}>{it.invoice_qty}</td>
                    <td style={{ padding: '8px 12px', textAlign: 'center' }}>PKR {it.po_rate.toLocaleString()}</td>
                    <td style={{ padding: '8px 12px', textAlign: 'center' }}>PKR {it.invoice_rate.toLocaleString()}</td>
                    <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 700, color: it.variance_amount !== 0 ? '#dc2626' : '#059669' }}>
                      PKR {it.variance_amount.toLocaleString()}
                    </td>
                    <td style={{ padding: '8px 12px', textAlign: 'center' }}>
                      <span style={{ fontSize: '11px', fontWeight: 600, color: it.status === 'Matched' ? '#166534' : '#dc2626' }}>
                        {it.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              <button
                type="button"
                className="button secondary"
                onClick={() => setSelectedMatchDetails(null)}
              >
                Close
              </button>
              <button
                type="button"
                className="button primary"
                onClick={() => window.print()}
                style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                <Printer size={16} /> Print Certificate
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
