import React, { useState, useEffect } from 'react';
import {
  ShoppingBag,
  Plus,
  Search,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Building2,
  FileText,
  Eye,
  Send,
  RefreshCw,
  Printer,
  XCircle,
  Truck,
  Calendar,
  CreditCard,
  ShieldCheck,
  RotateCcw
} from 'lucide-react';
import {
  ComparativeStatement,
  PurchaseOrder,
  PurchaseOrderCreatePayload,
  PurchaseOrderItem,
  RequisitionItem,
  VendorDueDiligenceItem,
  createPurchaseOrder,
  executePurchaseOrderAction,
  fetchComparativeStatements,
  fetchPurchaseOrders
} from '../procurementService';
import { ProcurementStatusBadge } from './ProcurementStatusBadge';

interface Props {
  requisitions: RequisitionItem[];
  vendors: VendorDueDiligenceItem[];
  company: string;
  onRefresh: () => void;
  notify: (msg: string) => void;
}

export const PurchaseOrderTab: React.FC<Props> = ({
  requisitions = [],
  vendors = [],
  company,
  onRefresh,
  notify
}) => {
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [statements, setStatements] = useState<ComparativeStatement[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals state
  const [createModal, setCreateModal] = useState(false);
  const [selectedPO, setSelectedPO] = useState<PurchaseOrder | null>(null);
  const [printModal, setPrintModal] = useState<PurchaseOrder | null>(null);
  const [actionModalPO, setActionModalPO] = useState<PurchaseOrder | null>(null);

  // Form State
  const [selectedReqId, setSelectedReqId] = useState<number | undefined>(undefined);
  const [selectedCSId, setSelectedCSId] = useState<number | undefined>(undefined);
  const [supplierName, setSupplierName] = useState(vendors?.[0]?.supplier_name || 'Premier Industrial Solutions');
  const [deliveryDate, setDeliveryDate] = useState('');
  const [deliveryWarehouse, setDeliveryWarehouse] = useState('Central Stores - Lahore Plant');
  const [paymentTerms, setPaymentTerms] = useState('30 Days Credit');
  const [deliveryTerms, setDeliveryTerms] = useState('Free on Board (FOB) / Freight Included');
  const [specialNotes, setSpecialNotes] = useState('');
  const [submittingPO, setSubmittingPO] = useState(false);

  // Action modal state
  const [poAction, setPoAction] = useState<'ISSUE' | 'CANCEL' | 'AMEND'>('ISSUE');
  const [actionComments, setActionComments] = useState('');
  const [amendmentReason, setAmendmentReason] = useState('');
  const [submittingAction, setSubmittingAction] = useState(false);

  // Dynamic PO Items
  const [poItems, setPoItems] = useState<PurchaseOrderItem[]>([
    {
      item_code: 'ITEM-001',
      description: 'Industrial Spare Unit / Production Component',
      qty: 1,
      rate: 150000,
      tax: 27000,
      discount: 0,
      total_amount: 150000
    }
  ]);

  const loadData = async () => {
    setLoading(true);
    const filter = statusFilter === 'All' ? undefined : statusFilter;
    const [pos, csList] = await Promise.all([
      fetchPurchaseOrders(filter),
      fetchComparativeStatements()
    ]);
    setPurchaseOrders(pos);
    setStatements(csList);
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, [statusFilter]);

  // Auto-fill from Comparative Statement or Requisition
  const handleSelectRequisition = (reqId: number) => {
    setSelectedReqId(reqId);
    const req = requisitions.find(r => r.id === reqId);
    if (!req) return;

    // Try finding linked CS
    const linkedCS = statements.find(cs => cs.approval_file_id === reqId);
    if (linkedCS) {
      setSelectedCSId(linkedCS.id);
      if (linkedCS.recommended_supplier_name) {
        setSupplierName(linkedCS.recommended_supplier_name);
      }
      if (linkedCS.items && linkedCS.items.length > 0) {
        const recItem = linkedCS.items.find(it => it.is_recommended) || linkedCS.items[0];
        setPoItems([
          {
            item_code: recItem.item_code || 'ITEM-001',
            description: recItem.item_name || req.business_purpose,
            qty: recItem.quantity || 1,
            rate: recItem.unit_price || Number(req.estimated_amount),
            tax: recItem.taxes || 0,
            discount: 0,
            total_amount: recItem.total_amount || Number(req.estimated_amount)
          }
        ]);
        if (recItem.payment_terms) setPaymentTerms(recItem.payment_terms);
      }
    } else {
      // Fallback from Requisition
      setPoItems([
        {
          item_code: 'REQ-ITEM',
          description: req.business_purpose || 'General Material',
          qty: 1,
          rate: Number(req.estimated_amount),
          tax: Number(req.estimated_amount) * 0.18,
          discount: 0,
          total_amount: Number(req.estimated_amount)
        }
      ]);
    }
  };

  const handleUpdateItem = (index: number, field: keyof PurchaseOrderItem, value: any) => {
    const updated = [...poItems];
    (updated[index] as any)[field] = value;

    if (field === 'qty' || field === 'rate') {
      const q = Number(field === 'qty' ? value : updated[index].qty) || 0;
      const r = Number(field === 'rate' ? value : updated[index].rate) || 0;
      updated[index].total_amount = q * r;
    }
    setPoItems(updated);
  };

  const handleAddItem = () => {
    setPoItems([
      ...poItems,
      {
        item_code: 'ITEM-00' + (poItems.length + 1),
        description: '',
        qty: 1,
        rate: 0,
        tax: 0,
        discount: 0,
        total_amount: 0
      }
    ]);
  };

  const handleRemoveItem = (index: number) => {
    if (poItems.length <= 1) return;
    setPoItems(poItems.filter((_, idx) => idx !== index));
  };

  const handleCreatePOSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deliveryDate) {
      notify('Please select an expected delivery due date.');
      return;
    }

    setSubmittingPO(true);
    const vendorMatch = (vendors || []).find(v => (v?.supplier_name || "").toLowerCase() === (supplierName || "").toLowerCase());

    const payload: PurchaseOrderCreatePayload = {
      approval_file_id: selectedReqId,
      comparative_statement_id: selectedCSId,
      supplier_id: vendorMatch?.supplier_id || undefined,
      supplier_name: supplierName,
      company,
      delivery_date: new Date(deliveryDate).toISOString(),
      delivery_warehouse: deliveryWarehouse,
      payment_terms: paymentTerms,
      delivery_terms: deliveryTerms,
      special_notes: specialNotes || undefined,
      items: poItems
    };

    const res = await createPurchaseOrder(payload);
    setSubmittingPO(false);

    if (res.success && res.data) {
      notify(`Purchase Order ${res.data.po_number} created successfully in Draft status!`);
      setCreateModal(false);
      loadData();
      onRefresh();
    } else {
      notify(`Error: ${res.error || 'Failed to create Purchase Order'}`);
    }
  };

  const handleExecuteAction = async () => {
    if (!actionModalPO) return;

    if ((poAction === 'CANCEL' && !actionComments.trim()) || (poAction === 'AMEND' && !amendmentReason.trim())) {
      notify('Mandatory comments/reason required for this action.');
      return;
    }

    setSubmittingAction(true);
    const res = await executePurchaseOrderAction(
      actionModalPO.id,
      poAction,
      actionComments || undefined,
      amendmentReason || undefined
    );
    setSubmittingAction(false);

    if (res.success && res.data) {
      notify(`Action '${poAction}' executed successfully! PO is now ${res.data.status}.`);
      setActionModalPO(null);
      loadData();
      onRefresh();
    } else {
      notify(`Error: ${res.error || 'Action failed'}`);
    }
  };

  const filteredPOs = purchaseOrders.filter(po => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      (po?.po_number || "").toLowerCase().includes(q) ||
      (po?.supplier_name || "").toLowerCase().includes(q) ||
      (po.approval_file_number && po.approval_file_number.toLowerCase().includes(q))
    );
  });

  const totalValue = purchaseOrders.reduce((sum, po) => sum + Number(po.grand_total || 0), 0);
  const issuedCount = purchaseOrders.filter(po => po.status === 'Issued').length;
  const draftCount = purchaseOrders.filter(po => po.status === 'Draft').length;

  return (
    <div className="procSection">
      {/* KPI Cards */}
      <div className="procKpiGrid">
        <div className="procKpiCard kpiBlue">
          <span className="procKpiLabel">Purchase Orders</span>
          <span className="procKpiValue">{purchaseOrders.length} Total POs</span>
          <span className="procKpiSub">Official sourcing orders</span>
        </div>

        <div className="procKpiCard kpiGreen">
          <span className="procKpiLabel">Active / Issued POs</span>
          <span className="procKpiValue">{issuedCount} Orders</span>
          <span className="procKpiSub">Stage 8 gate released</span>
        </div>

        <div className="procKpiCard kpiAmber">
          <span className="procKpiLabel">Draft Orders</span>
          <span className="procKpiValue">{draftCount} Awaiting Gate</span>
          <span className="procKpiSub">Pending Stage 7/8 clearance</span>
        </div>

        <div className="procKpiCard kpiBlue">
          <span className="procKpiLabel">Total PO Commitment</span>
          <span className="procKpiValue">PKR {totalValue.toLocaleString()}</span>
          <span className="procKpiSub">Contracted spend</span>
        </div>
      </div>

      {/* Control Header */}
      <div className="procCard" style={{ padding: '20px 24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: '#152b43', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <ShoppingBag size={20} color="#123f91" /> Purchase Orders (PO) Register
            </h2>
            <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#64748b' }}>
              Official purchase orders issued to verified suppliers following complete management approvals.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <button
              type="button"
              className="button secondary"
              onClick={loadData}
              disabled={loading}
              style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', padding: '8px 14px' }}
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
            </button>

            <button
              type="button"
              className="button primary"
              onClick={() => setCreateModal(true)}
              style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', padding: '8px 14px' }}
            >
              <Plus size={15} /> Generate Purchase Order
            </button>
          </div>
        </div>

        {/* Status Filter Pills */}
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', borderTop: '1px solid #eef3f8', paddingTop: '14px' }}>
          {['All', 'Draft', 'Issued', 'Partially Received', 'Completed', 'Cancelled'].map(st => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              style={{
                padding: '6px 14px',
                borderRadius: '20px',
                fontSize: '12px',
                fontWeight: 600,
                border: 'none',
                cursor: 'pointer',
                background: statusFilter === st ? '#123f91' : '#f1f5f9',
                color: statusFilter === st ? '#ffffff' : '#475569',
                transition: 'all 0.15s ease'
              }}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Purchase Orders Table */}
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
              placeholder="Search PO #, supplier, requisition..."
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
            Showing <strong>{filteredPOs.length}</strong> Purchase Orders
          </span>
        </div>

        {loading ? (
          <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
            <RefreshCw size={24} className="animate-spin" style={{ margin: '0 auto 8px auto' }} />
            Loading purchase orders...
          </div>
        ) : filteredPOs.length === 0 ? (
          <div style={{ padding: '48px 24px', textAlign: 'center' }}>
            <ShoppingBag size={36} color="#94a3b8" style={{ margin: '0 auto 12px auto' }} />
            <h3 style={{ margin: '0 0 6px 0', fontSize: '16px', color: '#0f172a' }}>No Purchase Orders Found</h3>
            <p style={{ margin: '0 0 16px 0', fontSize: '13px', color: '#64748b' }}>
              Create an official Purchase Order from approved requisitions to initiate goods delivery.
            </p>
            <button
              type="button"
              className="button primary"
              onClick={() => setCreateModal(true)}
              style={{ fontSize: '13px', padding: '8px 16px' }}
            >
              + Generate Purchase Order
            </button>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontWeight: 600 }}>
                  <th style={{ padding: '12px 16px' }}>PO Number</th>
                  <th style={{ padding: '12px 16px' }}>Supplier Name</th>
                  <th style={{ padding: '12px 16px' }}>Requisition / File</th>
                  <th style={{ padding: '12px 16px' }}>Net & Grand Total (PKR)</th>
                  <th style={{ padding: '12px 16px' }}>Delivery Due</th>
                  <th style={{ padding: '12px 16px' }}>Status</th>
                  <th style={{ padding: '12px 16px', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredPOs.map(po => {
                  return (
                    <tr key={po.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '14px 16px' }}>
                        <div style={{ fontWeight: 600, color: '#123f91' }}>{po.po_number}</div>
                        <div style={{ fontSize: '11px', color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '4px', marginTop: '2px' }}>
                          <Clock size={11} /> {new Date(po.created_at).toLocaleDateString()}
                        </div>
                      </td>

                      <td style={{ padding: '14px 16px' }}>
                        <div style={{ fontWeight: 600, color: '#0f172a' }}>{po.supplier_name}</div>
                        <div style={{ fontSize: '11px', color: '#059669', display: 'flex', alignItems: 'center', gap: '4px', marginTop: '2px' }}>
                          <ShieldCheck size={12} /> Clause 6.2 Verified
                        </div>
                      </td>

                      <td style={{ padding: '14px 16px' }}>
                        <div style={{ fontWeight: 500, color: '#0f172a' }}>{po.approval_file_number || 'General Sourcing'}</div>
                        {po.comparative_statement_number && (
                          <div style={{ fontSize: '11px', color: '#64748b' }}>CS: {po.comparative_statement_number}</div>
                        )}
                      </td>

                      <td style={{ padding: '14px 16px' }}>
                        <div style={{ fontWeight: 700, color: '#0f172a' }}>
                          PKR {Number(po.grand_total).toLocaleString()}
                        </div>
                        <div style={{ fontSize: '11px', color: '#64748b' }}>
                          (Net: PKR {Number(po.total_amount).toLocaleString()})
                        </div>
                      </td>

                      <td style={{ padding: '14px 16px', color: '#475569' }}>
                        {po.delivery_date ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <Calendar size={13} color="#64748b" />
                            {new Date(po.delivery_date).toLocaleDateString()}
                          </div>
                        ) : '—'}
                      </td>

                      <td style={{ padding: '14px 16px' }}>
                        <ProcurementStatusBadge status={po.status} />
                      </td>

                      <td style={{ padding: '14px 16px', textAlign: 'right' }}>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                          <button
                            type="button"
                            onClick={() => setPrintModal(po)}
                            style={{
                              padding: '6px 10px',
                              borderRadius: '6px',
                              border: '1px solid #cbd5e1',
                              background: '#ffffff',
                              color: '#123f91',
                              fontSize: '12px',
                              fontWeight: 600,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '4px'
                            }}
                            title="View Official Printable PO"
                          >
                            <Printer size={13} /> View PO
                          </button>

                          {po.status === 'Draft' && (
                            <button
                              type="button"
                              onClick={() => {
                                setActionModalPO(po);
                                setPoAction('ISSUE');
                              }}
                              style={{
                                padding: '6px 12px',
                                borderRadius: '6px',
                                border: 'none',
                                background: '#059669',
                                color: '#ffffff',
                                fontSize: '12px',
                                fontWeight: 600,
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '4px'
                              }}
                              title="Authorize Stage 8 Release"
                            >
                              <Send size={13} /> Release PO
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
      {/* MODAL 1: CREATE PURCHASE ORDER */}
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
                  Form 8 Purchase Order Generation
                </span>
                <h3 style={{ margin: '4px 0 0 0', fontSize: '20px', fontWeight: 700, color: '#0f172a' }}>
                  Generate Purchase Order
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

            <form onSubmit={handleCreatePOSubmit}>
              {/* Linked Requisition / Sourcing Selector */}
              <div style={{ background: '#f8fafc', padding: '14px', borderRadius: '8px', border: '1px solid #e2e8f0', marginBottom: '20px' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>
                  Auto-fill from Requisition / Sourcing Statement:
                </label>
                <select
                  value={selectedReqId || ''}
                  onChange={(e) => handleSelectRequisition(Number(e.target.value))}
                  style={{ width: '100%', padding: '8px 10px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px', background: '#ffffff' }}
                >
                  <option value="">-- Manual Sourcing Entry --</option>
                  {requisitions.map(r => (
                    <option key={r.id} value={r.id}>
                      {r.file_number} - {r.department} (PKR {Number(r.estimated_amount).toLocaleString()}) - {r.current_stage}
                    </option>
                  ))}
                </select>
              </div>

              {/* Supplier & Delivery Particulars */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '14px', marginBottom: '16px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                    Supplier Name:
                  </label>
                  <input
                    type="text"
                    value={supplierName}
                    onChange={(e) => setSupplierName(e.target.value)}
                    required
                    style={{ width: '100%', padding: '8px 10px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                    Delivery Due Date:
                  </label>
                  <input
                    type="date"
                    value={deliveryDate}
                    onChange={(e) => setDeliveryDate(e.target.value)}
                    required
                    style={{ width: '100%', padding: '8px 10px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                    Delivery Destination:
                  </label>
                  <input
                    type="text"
                    value={deliveryWarehouse}
                    onChange={(e) => setDeliveryWarehouse(e.target.value)}
                    style={{ width: '100%', padding: '8px 10px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '20px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                    Payment Terms:
                  </label>
                  <input
                    type="text"
                    value={paymentTerms}
                    onChange={(e) => setPaymentTerms(e.target.value)}
                    style={{ width: '100%', padding: '8px 10px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                    Delivery Terms:
                  </label>
                  <input
                    type="text"
                    value={deliveryTerms}
                    onChange={(e) => setDeliveryTerms(e.target.value)}
                    style={{ width: '100%', padding: '8px 10px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                  />
                </div>
              </div>

              {/* Items Table */}
              <div style={{ marginBottom: '20px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <h4 style={{ margin: 0, fontSize: '14px', fontWeight: 700, color: '#0f172a' }}>
                    Purchase Order Items
                  </h4>
                  <button
                    type="button"
                    onClick={handleAddItem}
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
                    <Plus size={13} /> Add Line Item
                  </button>
                </div>

                <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', overflow: 'hidden' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                    <thead>
                      <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569' }}>
                        <th style={{ padding: '8px 10px' }}>Item Code</th>
                        <th style={{ padding: '8px 10px' }}>Description</th>
                        <th style={{ padding: '8px 10px', width: '80px' }}>Qty</th>
                        <th style={{ padding: '8px 10px', width: '120px' }}>Unit Rate (PKR)</th>
                        <th style={{ padding: '8px 10px', width: '90px' }}>Tax (PKR)</th>
                        <th style={{ padding: '8px 10px', width: '130px' }}>Total Amount</th>
                        <th style={{ padding: '8px 10px', width: '40px' }}></th>
                      </tr>
                    </thead>
                    <tbody>
                      {poItems.map((it, idx) => (
                        <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '8px 10px' }}>
                            <input
                              type="text"
                              value={it.item_code}
                              onChange={(e) => handleUpdateItem(idx, 'item_code', e.target.value)}
                              style={{ width: '100%', padding: '6px 8px', fontSize: '12px', border: '1px solid #cbd5e1', borderRadius: '4px' }}
                            />
                          </td>
                          <td style={{ padding: '8px 10px' }}>
                            <input
                              type="text"
                              value={it.description}
                              onChange={(e) => handleUpdateItem(idx, 'description', e.target.value)}
                              placeholder="Description"
                              required
                              style={{ width: '100%', padding: '6px 8px', fontSize: '12px', border: '1px solid #cbd5e1', borderRadius: '4px' }}
                            />
                          </td>
                          <td style={{ padding: '8px 10px' }}>
                            <input
                              type="number"
                              value={it.qty}
                              onChange={(e) => handleUpdateItem(idx, 'qty', Number(e.target.value))}
                              required
                              style={{ width: '100%', padding: '6px 8px', fontSize: '12px', border: '1px solid #cbd5e1', borderRadius: '4px' }}
                            />
                          </td>
                          <td style={{ padding: '8px 10px' }}>
                            <input
                              type="number"
                              value={it.rate}
                              onChange={(e) => handleUpdateItem(idx, 'rate', Number(e.target.value))}
                              required
                              style={{ width: '100%', padding: '6px 8px', fontSize: '12px', border: '1px solid #cbd5e1', borderRadius: '4px' }}
                            />
                          </td>
                          <td style={{ padding: '8px 10px' }}>
                            <input
                              type="number"
                              value={it.tax}
                              onChange={(e) => handleUpdateItem(idx, 'tax', Number(e.target.value))}
                              style={{ width: '100%', padding: '6px 8px', fontSize: '12px', border: '1px solid #cbd5e1', borderRadius: '4px' }}
                            />
                          </td>
                          <td style={{ padding: '8px 10px', fontWeight: 700, color: '#0f172a' }}>
                            PKR {Number(it.total_amount).toLocaleString()}
                          </td>
                          <td style={{ padding: '8px 10px', textAlign: 'center' }}>
                            {poItems.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveItem(idx)}
                                style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: '14px' }}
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
              </div>

              {/* Special Instructions */}
              <div style={{ marginBottom: '20px' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                  Special Notes & Quality Instructions:
                </label>
                <textarea
                  rows={2}
                  value={specialNotes}
                  onChange={(e) => setSpecialNotes(e.target.value)}
                  placeholder="e.g. Mandatory test certificates required at gate entry..."
                  style={{ width: '100%', padding: '8px 10px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                />
              </div>

              {/* Financial Summary */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '20px', alignItems: 'center', background: '#f8fafc', padding: '12px 16px', borderRadius: '8px', border: '1px solid #e2e8f0', marginBottom: '16px', fontSize: '13px' }}>
                <div>
                  <span style={{ color: '#64748b' }}>Net Subtotal: </span>
                  <strong style={{ color: '#0f172a' }}>
                    PKR {poItems.reduce((s, it) => s + ((Number(it.qty) || 0) * (Number(it.rate) || 0)), 0).toLocaleString()}
                  </strong>
                </div>
                <div>
                  <span style={{ color: '#64748b' }}>Tax / GST: </span>
                  <strong style={{ color: '#0f172a' }}>
                    PKR {poItems.reduce((s, it) => s + (Number(it.tax) || 0), 0).toLocaleString()}
                  </strong>
                </div>
                <div style={{ fontSize: '14px', color: '#123f91' }}>
                  <span>Grand Total (incl. Tax): </span>
                  <strong>
                    PKR {poItems.reduce((s, it) => s + ((Number(it.qty) || 0) * (Number(it.rate) || 0)) + (Number(it.tax) || 0), 0).toLocaleString()}
                  </strong>
                </div>
              </div>

              {/* Modal Actions */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', borderTop: '1px solid #e2e8f0', paddingTop: '16px' }}>
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => setCreateModal(false)}
                  disabled={submittingPO}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="button primary"
                  disabled={submittingPO}
                >
                  {submittingPO ? 'Creating PO...' : 'Create Purchase Order'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 2: OFFICIAL PRINTABLE PURCHASE ORDER DOCUMENT */}
      {/* ============================================================== */}
      {printModal && (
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
            maxHeight: '92vh',
            overflowY: 'auto',
            padding: '36px',
            boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)'
          }}>
            {/* Action Bar */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', borderBottom: '1px solid #e2e8f0', paddingBottom: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, padding: '3px 8px', borderRadius: '4px', background: '#e0f2fe', color: '#0369a1' }}>
                  OFFICIAL PURCHASE ORDER
                </span>
                <span style={{ fontSize: '12px', color: '#64748b' }}>Status: {printModal.status}</span>
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => window.print()}
                  style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', padding: '6px 12px' }}
                >
                  <Printer size={13} /> Print Document
                </button>
                <button
                  type="button"
                  onClick={() => setPrintModal(null)}
                  style={{ background: 'none', border: 'none', fontSize: '20px', cursor: 'pointer', color: '#64748b' }}
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Document Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '28px', borderBottom: '2px solid #0f172a', paddingBottom: '20px' }}>
              <div>
                <h2 style={{ margin: '0 0 4px 0', fontSize: '24px', fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em' }}>
                  ARG TEXTILES (PVT) LIMITED
                </h2>
                <div style={{ fontSize: '12px', color: '#64748b', lineHeight: '1.4' }}>
                  24-KM Multan Road, Lahore, Pakistan<br />
                  NTN: 0819284-7 | STRN: 03-02-5205-001-64<br />
                  Phone: +92 42 35380000 | Email: procurement@arggroup.com
                </div>
              </div>

              <div style={{ textAlign: 'right' }}>
                <h3 style={{ margin: '0 0 6px 0', fontSize: '20px', fontWeight: 700, color: '#123f91' }}>
                  {printModal.po_number}
                </h3>
                <div style={{ fontSize: '12px', color: '#475569' }}>
                  <strong>Date:</strong> {new Date(printModal.created_at).toLocaleDateString()}<br />
                  <strong>Due Date:</strong> {printModal.delivery_date ? new Date(printModal.delivery_date).toLocaleDateString() : 'Immediate'}<br />
                  <strong>Ref File:</strong> {printModal.approval_file_number || 'N/A'}
                </div>
              </div>
            </div>

            {/* Vendor & Delivery Particulars */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px', marginBottom: '24px', fontSize: '12px' }}>
              <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', padding: '14px' }}>
                <strong style={{ color: '#123f91', display: 'block', marginBottom: '6px', textTransform: 'uppercase' }}>Vendor Details:</strong>
                <div style={{ fontSize: '14px', fontWeight: 700, color: '#0f172a', marginBottom: '4px' }}>{printModal.supplier_name}</div>
                <div style={{ color: '#64748b', lineHeight: '1.4' }}>
                  Registered Active Vendor (Clause 6.2 Verified)<br />
                  Bank Title Verified to Legal Entity<br />
                  Payment Terms: {printModal.payment_terms || '30 Days Credit'}
                </div>
              </div>

              <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', padding: '14px' }}>
                <strong style={{ color: '#123f91', display: 'block', marginBottom: '6px', textTransform: 'uppercase' }}>Delivery Instructions:</strong>
                <div style={{ fontSize: '13px', fontWeight: 600, color: '#0f172a', marginBottom: '4px' }}>
                  {printModal.delivery_warehouse || 'Central Stores - Lahore Plant'}
                </div>
                <div style={{ color: '#64748b', lineHeight: '1.4' }}>
                  Delivery Terms: {printModal.delivery_terms || 'FOB Lahore'}<br />
                  Special Notes: {printModal.special_notes || 'Inspection upon store receipt'}
                </div>
              </div>
            </div>

            {/* Line Items Table */}
            <div style={{ border: '1px solid #0f172a', borderRadius: '6px', overflow: 'hidden', marginBottom: '20px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                <thead>
                  <tr style={{ background: '#0f172a', color: '#ffffff', textAlign: 'left' }}>
                    <th style={{ padding: '8px 12px' }}>#</th>
                    <th style={{ padding: '8px 12px' }}>Code</th>
                    <th style={{ padding: '8px 12px' }}>Item Description</th>
                    <th style={{ padding: '8px 12px', textAlign: 'right' }}>Qty</th>
                    <th style={{ padding: '8px 12px', textAlign: 'right' }}>Unit Rate (PKR)</th>
                    <th style={{ padding: '8px 12px', textAlign: 'right' }}>Amount (PKR)</th>
                  </tr>
                </thead>
                <tbody>
                  {printModal.items.map((it, idx) => (
                    <tr key={idx} style={{ borderBottom: '1px solid #e2e8f0' }}>
                      <td style={{ padding: '10px 12px' }}>{idx + 1}</td>
                      <td style={{ padding: '10px 12px', fontWeight: 600 }}>{it.item_code}</td>
                      <td style={{ padding: '10px 12px' }}>{it.description}</td>
                      <td style={{ padding: '10px 12px', textAlign: 'right' }}>{it.qty}</td>
                      <td style={{ padding: '10px 12px', textAlign: 'right' }}>{Number(it.rate).toLocaleString()}</td>
                      <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700 }}>
                        {Number(it.total_amount).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Financial Totals */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '28px' }}>
              <div style={{ width: '280px', fontSize: '13px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0' }}>
                  <span style={{ color: '#64748b' }}>Net Subtotal:</span>
                  <span style={{ fontWeight: 600 }}>PKR {Number(printModal.total_amount).toLocaleString()}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0' }}>
                  <span style={{ color: '#64748b' }}>Sales Tax (GST):</span>
                  <span style={{ fontWeight: 600 }}>PKR {Number(printModal.tax_amount).toLocaleString()}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderTop: '2px solid #0f172a', marginTop: '4px', fontSize: '15px' }}>
                  <strong style={{ color: '#0f172a' }}>Grand Total:</strong>
                  <strong style={{ color: '#123f91' }}>PKR {Number(printModal.grand_total).toLocaleString()}</strong>
                </div>
              </div>
            </div>

            {/* Standard Terms & Signatures */}
            <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '16px', fontSize: '11px', color: '#64748b', marginBottom: '36px' }}>
              <strong>Standard Procurement Conditions:</strong>
              <ol style={{ margin: '4px 0 0 0', paddingLeft: '16px', lineHeight: '1.4' }}>
                <li>Material is subject to inspection and quality acceptance upon delivery at ARG Central Stores.</li>
                <li>Invoice will be settled only after Three-Way Matching (PO ⟷ GRN ⟷ Purchase Invoice) per ARG-SOP-PRC-001 Section 11.</li>
                <li>Payment will only be released to the verified bank account registered in the company name. Third-party accounts strictly prohibited.</li>
              </ol>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '20px', textAlign: 'center', fontSize: '12px' }}>
              <div style={{ borderTop: '1px solid #94a3b8', paddingTop: '8px' }}>
                <div style={{ fontWeight: 700, color: '#0f172a' }}>Procurement Manager</div>
                <small style={{ color: '#64748b' }}>Prepared & Checked</small>
              </div>
              <div style={{ borderTop: '1px solid #94a3b8', paddingTop: '8px' }}>
                <div style={{ fontWeight: 700, color: '#0f172a' }}>Chief Financial Officer</div>
                <small style={{ color: '#64748b' }}>Financial Clearance</small>
              </div>
              <div style={{ borderTop: '1px solid #94a3b8', paddingTop: '8px' }}>
                <div style={{ fontWeight: 700, color: '#0f172a' }}>Managing Director / CEO</div>
                <small style={{ color: '#64748b' }}>Authorized Signatory</small>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 3: PO RELEASE / AMENDMENT ACTION DIALOG */}
      {/* ============================================================== */}
      {actionModalPO && (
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
            maxWidth: '520px',
            width: '100%',
            padding: '24px',
            boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)'
          }}>
            <h3 style={{ margin: '0 0 6px 0', fontSize: '18px', fontWeight: 700, color: '#0f172a' }}>
              {poAction === 'ISSUE' ? 'Release Purchase Order' : 'Purchase Order Action'}
            </h3>
            <p style={{ margin: '0 0 16px 0', fontSize: '13px', color: '#64748b' }}>
              Order: <strong>{actionModalPO.po_number}</strong> for <strong>{actionModalPO.supplier_name}</strong> (PKR {Number(actionModalPO.grand_total).toLocaleString()})
            </p>

            {poAction === 'ISSUE' && (
              <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', padding: '12px', borderRadius: '8px', marginBottom: '16px', fontSize: '12px', color: '#166534' }}>
                <strong style={{ display: 'block', marginBottom: '4px' }}>Stage 8 PO Release Gate Validation:</strong>
                SOP Clause 8.4 confirms that this order will be officially transmitted to the vendor and attached to the audit file as Form 8.
              </div>
            )}

            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                Action Comments / Remarks:
              </label>
              <textarea
                rows={3}
                value={actionComments}
                onChange={(e) => setActionComments(e.target.value)}
                placeholder="Enter remarks or release notes..."
                style={{ width: '100%', padding: '8px 10px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button
                type="button"
                className="button secondary"
                onClick={() => setActionModalPO(null)}
                disabled={submittingAction}
              >
                Cancel
              </button>
              <button
                type="button"
                className="button primary"
                onClick={handleExecuteAction}
                disabled={submittingAction}
                style={{ background: '#059669', borderColor: '#059669' }}
              >
                {submittingAction ? 'Processing...' : 'Confirm Release'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
