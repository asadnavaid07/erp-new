import React, { useState, useEffect } from 'react';
import {
  PackageCheck,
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
  ClipboardCheck,
  Truck,
  Wrench,
  Clock,
  UserCheck,
  FileCheck,
  Camera,
  Upload,
  Eye,
  Trash2,
  Download
} from 'lucide-react';
import {
  GoodsReceipt,
  GoodsReceiptCreatePayload,
  GoodsReceiptItem,
  ServiceCompletionCertificate,
  ServiceCompletionCreatePayload,
  PurchaseOrder,
  fetchGoodsReceipts,
  createGoodsReceipt,
  fetchServiceCertificates,
  createServiceCertificate,
  fetchPurchaseOrders
} from '../procurementService';
import { ProcurementStatusBadge } from './ProcurementStatusBadge';

interface Props {
  company: string;
  onRefresh: () => void;
  notify: (msg: string) => void;
}

export const GoodsReceiptTab: React.FC<Props> = ({ company, onRefresh, notify }) => {
  const [subTab, setSubTab] = useState<'goods' | 'services'>('goods');
  const [grns, setGrns] = useState<GoodsReceipt[]>([]);
  const [sccs, setSccs] = useState<ServiceCompletionCertificate[]>([]);
  const [pos, setPos] = useState<PurchaseOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  // Form 8 Modal State
  const [showGrnModal, setShowGrnModal] = useState(false);
  const [selectedPoId, setSelectedPoId] = useState<number | ''>('');
  const [deliveryChallanNo, setDeliveryChallanNo] = useState('');
  const [deliveryChallanDate, setDeliveryChallanDate] = useState(new Date().toISOString().slice(0, 10));
  const [warehouse, setWarehouse] = useState('Central Stores - Lahore Plant');
  const [storeOfficer, setStoreOfficer] = useState('Hamid Raza (Store In-Charge)');
  const [deptInspector, setDeptInspector] = useState('Engr. Salman (Quality / Tech)');
  const [inspectionNotes, setInspectionNotes] = useState('Physical joint inspection completed per SOP Clause 8.2.');
  const [checklist, setChecklist] = useState({
    packaging_intact: true,
    specifications_verified: true,
    quantity_count_accurate: true,
    damage_free: true,
    lab_test_approved: true
  });
  const [grnItems, setGrnItems] = useState<GoodsReceiptItem[]>([]);
  const [submittingGrn, setSubmittingGrn] = useState(false);

  // Supplier Physical Invoice & Photo Upload State
  const [supplierInvoiceNo, setSupplierInvoiceNo] = useState('');
  const [invoicePhotoUrl, setInvoicePhotoUrl] = useState<string>('');
  const [invoicePhotoName, setInvoicePhotoName] = useState<string>('');
  const [previewPhotoModal, setPreviewPhotoModal] = useState<{ url: string; title: string; filename?: string } | null>(null);

  const handleInvoicePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 12 * 1024 * 1024) {
      notify('File size must be under 12MB');
      return;
    }
    setInvoicePhotoName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      setInvoicePhotoUrl(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  // Form 8 Printable Document Modal
  const [selectedGrnForPrint, setSelectedGrnForPrint] = useState<GoodsReceipt | null>(null);

  // Service Certificate Modal State
  const [showSccModal, setShowSccModal] = useState(false);
  const [sccPoRef, setSccPoRef] = useState('');
  const [sccSupplier, setSccSupplier] = useState('');
  const [sccDept, setSccDept] = useState('Plant Operations & Weaving');
  const [sccDesc, setSccDesc] = useState('');
  const [sccDate, setSccDate] = useState(new Date().toISOString().slice(0, 10));
  const [sccStatus, setSccStatus] = useState<'Certified Complete' | 'Partial Acceptance' | 'Rejected'>('Certified Complete');
  const [sccConfirmedBy, setSccConfirmedBy] = useState('M. Tariq (Department Head)');
  const [sccRemarks, setSccRemarks] = useState('Service executed satisfactorily and inspected in accordance with scope.');
  const [submittingScc, setSubmittingScc] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [gData, sData, pData] = await Promise.all([
        fetchGoodsReceipts(),
        fetchServiceCertificates(),
        fetchPurchaseOrders()
      ]);
      setGrns(gData);
      setSccs(sData);
      setPos(pData);
    } catch (err: any) {
      notify('Failed to load receipts: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  // When PO is selected in GRN modal, populate default items
  const handlePoSelect = (poId: number) => {
    setSelectedPoId(poId);
    const foundPo = pos.find(p => p.id === poId);
    if (foundPo) {
      const mappedItems: GoodsReceiptItem[] = (foundPo.items || []).map(it => ({
        item_code: it.item_code,
        description: it.description,
        po_qty: it.qty,
        received_qty: it.qty,
        accepted_qty: it.qty,
        rejected_qty: 0,
        rejection_reason: '',
        rate: it.rate,
        total_amount: it.qty * it.rate
      }));
      setGrnItems(mappedItems);
    }
  };

  const handleItemQtyChange = (index: number, field: 'received_qty' | 'accepted_qty' | 'rejected_qty' | 'rejection_reason', val: any) => {
    const updated = [...grnItems];
    const it = { ...updated[index] };
    if (field === 'received_qty') {
      const rQty = parseFloat(val) || 0;
      it.received_qty = rQty;
      it.accepted_qty = Math.max(0, rQty - it.rejected_qty);
      it.total_amount = it.accepted_qty * it.rate;
    } else if (field === 'accepted_qty') {
      const aQty = parseFloat(val) || 0;
      it.accepted_qty = aQty;
      it.rejected_qty = Math.max(0, it.received_qty - aQty);
      it.total_amount = it.accepted_qty * it.rate;
    } else if (field === 'rejected_qty') {
      const rejQty = parseFloat(val) || 0;
      it.rejected_qty = rejQty;
      it.accepted_qty = Math.max(0, it.received_qty - rejQty);
      it.total_amount = it.accepted_qty * it.rate;
    } else if (field === 'rejection_reason') {
      it.rejection_reason = val;
    }
    updated[index] = it;
    setGrnItems(updated);
  };

  const handleCreateGrn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPoId) {
      notify('Please select an issued Purchase Order.');
      return;
    }
    const foundPo = pos.find(p => p.id === Number(selectedPoId));
    if (!foundPo) return;

    if (foundPo.status.toLowerCase() === 'draft') {
      notify(`Cannot receive goods against Purchase Order ${foundPo.po_number} in 'Draft' state. Please Release the PO first in Purchase Orders tab.`);
      return;
    }

    if (!deliveryChallanNo.trim()) {
      notify('Supplier Delivery Challan Number is mandatory.');
      return;
    }

    // Validate rejected items have reason
    for (const it of grnItems) {
      if (it.rejected_qty > 0 && !it.rejection_reason?.trim()) {
        notify(`Please provide a rejection reason for item '${it.description}'.`);
        return;
      }
    }

    setSubmittingGrn(true);
    const payload: GoodsReceiptCreatePayload = {
      po_id: foundPo.id,
      po_number: foundPo.po_number,
      supplier_name: foundPo.supplier_name,
      company: company || foundPo.company,
      delivery_challan_number: deliveryChallanNo,
      delivery_challan_date: new Date(deliveryChallanDate).toISOString(),
      supplier_invoice_number: supplierInvoiceNo.trim() || undefined,
      invoice_document_url: invoicePhotoUrl || undefined,
      invoice_document_name: invoicePhotoName || undefined,
      warehouse,
      store_officer_name: storeOfficer,
      requesting_dept_inspector: deptInspector,
      joint_inspection_passed: Object.values(checklist).every(Boolean),
      joint_inspection_notes: inspectionNotes,
      inspection_checklist: checklist,
      items: grnItems
    };

    const res = await createGoodsReceipt(payload);
    setSubmittingGrn(false);
    if (res.success && res.data) {
      notify(`Goods Receipt Note ${res.data.grn_number} issued successfully! Status: ${res.data.status}`);
      setShowGrnModal(false);
      setSupplierInvoiceNo('');
      setInvoicePhotoUrl('');
      setInvoicePhotoName('');
      loadAll();
      onRefresh();
    } else {
      notify('GRN Error: ' + (res.error || 'Failed to issue GRN'));
    }
  };

  const handleCreateScc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sccPoRef.trim() || !sccSupplier.trim() || !sccDesc.trim()) {
      notify('Please fill all mandatory fields for the Service Certificate.');
      return;
    }

    setSubmittingScc(true);
    const payload: ServiceCompletionCreatePayload = {
      purchase_order_reference: sccPoRef,
      supplier_name: sccSupplier,
      company,
      department: sccDept,
      service_description: sccDesc,
      completion_date: new Date(sccDate).toISOString(),
      acceptance_status: sccStatus,
      confirmed_by_name: sccConfirmedBy,
      remarks: sccRemarks
    };

    const res = await createServiceCertificate(payload);
    setSubmittingScc(false);
    if (res.success && res.data) {
      notify(`Service Completion Certificate ${res.data.certificate_number} recorded!`);
      setShowSccModal(false);
      loadAll();
      onRefresh();
    } else {
      notify('SCC Error: ' + (res.error || 'Failed to issue Service Certificate'));
    }
  };

  const filteredGrns = grns.filter(g =>
    (g?.grn_number || "").toLowerCase().includes((searchTerm || "").toLowerCase()) ||
    (g?.po_number || "").toLowerCase().includes((searchTerm || "").toLowerCase()) ||
    (g?.supplier_name || "").toLowerCase().includes((searchTerm || "").toLowerCase()) ||
    (g?.delivery_challan_number || "").toLowerCase().includes((searchTerm || "").toLowerCase())
  );

  const filteredSccs = sccs.filter(s =>
    (s?.certificate_number || "").toLowerCase().includes((searchTerm || "").toLowerCase()) ||
    (s?.purchase_order_reference || "").toLowerCase().includes((searchTerm || "").toLowerCase()) ||
    (s?.supplier_name || "").toLowerCase().includes((searchTerm || "").toLowerCase()) ||
    (s?.service_description || "").toLowerCase().includes((searchTerm || "").toLowerCase())
  );

  const totalAcceptedGrns = grns.filter(g => g.status === 'Accepted').length;
  const partialOrRejected = grns.filter(g => g.status === 'Partially Accepted' || g.status === 'Rejected').length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Subtab Toggle & Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div style={{ display: 'flex', gap: '8px', background: '#f1f5f9', padding: '4px', borderRadius: '8px' }}>
          <button
            type="button"
            onClick={() => setSubTab('goods')}
            style={{
              padding: '8px 16px',
              fontSize: '13px',
              fontWeight: 600,
              borderRadius: '6px',
              border: 'none',
              cursor: 'pointer',
              background: subTab === 'goods' ? '#ffffff' : 'transparent',
              color: subTab === 'goods' ? '#123f91' : '#64748b',
              boxShadow: subTab === 'goods' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <Truck size={15} /> Goods Receipt Notes (GRN Form 8)
          </button>
          <button
            type="button"
            onClick={() => setSubTab('services')}
            style={{
              padding: '8px 16px',
              fontSize: '13px',
              fontWeight: 600,
              borderRadius: '6px',
              border: 'none',
              cursor: 'pointer',
              background: subTab === 'services' ? '#ffffff' : 'transparent',
              color: subTab === 'services' ? '#123f91' : '#64748b',
              boxShadow: subTab === 'services' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <Wrench size={15} /> Service Completion Certificates (SCC)
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{ position: 'relative' }}>
            <Search size={15} style={{ position: 'absolute', left: '10px', top: '10px', color: '#94a3b8' }} />
            <input
              type="text"
              placeholder="Search receipts, POs, suppliers..."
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
            onClick={loadAll}
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>

          {subTab === 'goods' ? (
            <button
              type="button"
              className="button primary"
              onClick={() => {
                setShowGrnModal(true);
                if (pos.length > 0 && selectedPoId === '') {
                  if (pos && pos.length > 0 && pos[0]) handlePoSelect(pos[0].id);
                }
              }}
              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <Plus size={16} /> Receive Goods (Form 8)
            </button>
          ) : (
            <button
              type="button"
              className="button primary"
              onClick={() => setShowSccModal(true)}
              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <Plus size={16} /> Certify Service Completion
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' }}>
        <div style={{ background: '#ffffff', padding: '16px', borderRadius: '10px', border: '1px solid #e2e8f0', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
          <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>Total GRNs Issued</span>
          <div style={{ fontSize: '22px', fontWeight: 700, color: '#0f172a', marginTop: '4px' }}>
            {grns.length} Receipts
          </div>
          <span style={{ fontSize: '12px', color: '#123f91', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <ClipboardCheck size={14} /> Physical inspection records
          </span>
        </div>

        <div style={{ background: '#ffffff', padding: '16px', borderRadius: '10px', border: '1px solid #e2e8f0', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
          <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>Fully Accepted (Form 8)</span>
          <div style={{ fontSize: '22px', fontWeight: 700, color: '#059669', marginTop: '4px' }}>
            {totalAcceptedGrns} Complete
          </div>
          <span style={{ fontSize: '12px', color: '#059669', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <CheckCircle2 size={14} /> 100% Qty & Specs matched
          </span>
        </div>

        <div style={{ background: '#ffffff', padding: '16px', borderRadius: '10px', border: '1px solid #e2e8f0', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
          <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>Partial / Discrepancies</span>
          <div style={{ fontSize: '22px', fontWeight: 700, color: partialOrRejected > 0 ? '#d97706' : '#059669', marginTop: '4px' }}>
            {partialOrRejected} Active
          </div>
          <span style={{ fontSize: '12px', color: '#d97706', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <AlertTriangle size={14} /> Rejected / pending delivery
          </span>
        </div>

        <div style={{ background: '#ffffff', padding: '16px', borderRadius: '10px', border: '1px solid #e2e8f0', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
          <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>Service Certificates</span>
          <div style={{ fontSize: '22px', fontWeight: 700, color: '#7c3aed', marginTop: '4px' }}>
            {sccs.length} Verified
          </div>
          <span style={{ fontSize: '12px', color: '#7c3aed', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <ShieldCheck size={14} /> Dept Head sign-offs
          </span>
        </div>
      </div>

      {/* SubTab 1: Goods Receipt Notes (GRN Form 8) Table */}
      {subTab === 'goods' && (
        <div style={{ background: '#ffffff', borderRadius: '10px', border: '1px solid #e2e8f0', overflow: 'hidden' }}>
          <div style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 600, color: '#0f172a' }}>
                Goods Receipt Notes (Form 8 — Joint Inspection)
              </h3>
              <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: '#64748b' }}>
                Governed by ARG-SOP-PRC-001 Section 8. Physical delivery verified jointly by Store and Technical/Requesting Dept.
              </p>
            </div>
            <span style={{ fontSize: '12px', fontWeight: 600, color: '#123f91', background: '#f0f9ff', padding: '4px 10px', borderRadius: '6px' }}>
              {filteredGrns.length} GRN(s)
            </span>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', textAlign: 'left' }}>
                  <th style={{ padding: '12px 16px' }}>GRN Number</th>
                  <th style={{ padding: '12px 16px' }}>PO Reference</th>
                  <th style={{ padding: '12px 16px' }}>Supplier Name</th>
                  <th style={{ padding: '12px 16px' }}>Delivery Challan</th>
                  <th style={{ padding: '12px 16px' }}>Warehouse</th>
                  <th style={{ padding: '12px 16px' }}>Joint Inspectors</th>
                  <th style={{ padding: '12px 16px' }}>Status</th>
                  <th style={{ padding: '12px 16px', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredGrns.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ padding: '36px', textAlign: 'center', color: '#94a3b8' }}>
                      <PackageCheck size={36} style={{ margin: '0 auto 10px auto', display: 'block', opacity: 0.5 }} />
                      No Goods Receipt Notes found. Click "Receive Goods (Form 8)" to inspect and receive an approved Purchase Order.
                    </td>
                  </tr>
                ) : (
                  filteredGrns.map(g => (
                    <tr key={g.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '12px 16px', fontWeight: 700, color: '#123f91' }}>
                        {g.grn_number}
                      </td>
                      <td style={{ padding: '12px 16px', fontWeight: 600, color: '#0f172a' }}>
                        {g.po_number}
                      </td>
                      <td style={{ padding: '12px 16px', color: '#334155' }}>
                        {g.supplier_name}
                      </td>
                      <td style={{ padding: '12px 16px' }}>
                        <div style={{ fontWeight: 600, color: '#0f172a' }}>#{g.delivery_challan_number}</div>
                        <small style={{ color: '#64748b' }}>
                          {g.delivery_challan_date ? new Date(g.delivery_challan_date).toLocaleDateString() : 'N/A'}
                        </small>
                        {g.invoice_document_url && (
                          <div style={{ marginTop: '4px' }}>
                            <button
                              type="button"
                              onClick={() => setPreviewPhotoModal({
                                url: g.invoice_document_url!,
                                title: `Supplier Physical Invoice: ${g.supplier_invoice_number || g.delivery_challan_number} (${g.grn_number})`,
                                filename: g.invoice_document_name
                              })}
                              style={{
                                padding: '2px 8px',
                                fontSize: '11px',
                                borderRadius: '4px',
                                border: '1px solid #bfdbfe',
                                background: '#eff6ff',
                                color: '#1d4ed8',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                cursor: 'pointer',
                                fontWeight: 600
                              }}
                            >
                              <Camera size={11} /> View Invoice Photo
                            </button>
                          </div>
                        )}
                      </td>
                      <td style={{ padding: '12px 16px', color: '#64748b', fontSize: '12px' }}>
                        {g.warehouse}
                      </td>
                      <td style={{ padding: '12px 16px' }}>
                        <div style={{ fontSize: '12px', color: '#0f172a' }}>Store: {(g?.store_officer_name || '').split(' ')[0]}</div>
                        <div style={{ fontSize: '11px', color: '#64748b' }}>Dept: {(g?.requesting_dept_inspector || '').split(' ')[0]}</div>
                      </td>
                      <td style={{ padding: '12px 16px' }}>
                        <ProcurementStatusBadge status={g.status} />
                      </td>
                      <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                        <button
                          type="button"
                          className="button secondary"
                          onClick={() => setSelectedGrnForPrint(g)}
                          style={{ padding: '5px 10px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                        >
                          <Printer size={13} /> View Form 8
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SubTab 2: Service Completion Certificates Table */}
      {subTab === 'services' && (
        <div style={{ background: '#ffffff', borderRadius: '10px', border: '1px solid #e2e8f0', overflow: 'hidden' }}>
          <div style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 600, color: '#0f172a' }}>
                Service Completion Certificates (SCC)
              </h3>
              <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: '#64748b' }}>
                Mandatory certification by Requesting Department Head before invoice verification per SOP Clause 8.3.
              </p>
            </div>
            <span style={{ fontSize: '12px', fontWeight: 600, color: '#7c3aed', background: '#f5f3ff', padding: '4px 10px', borderRadius: '6px' }}>
              {filteredSccs.length} Certificate(s)
            </span>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', textAlign: 'left' }}>
                  <th style={{ padding: '12px 16px' }}>Certificate #</th>
                  <th style={{ padding: '12px 16px' }}>PO Reference</th>
                  <th style={{ padding: '12px 16px' }}>Supplier / Contractor</th>
                  <th style={{ padding: '12px 16px' }}>Department</th>
                  <th style={{ padding: '12px 16px' }}>Service Scope</th>
                  <th style={{ padding: '12px 16px' }}>Completion Date</th>
                  <th style={{ padding: '12px 16px' }}>Confirmed By</th>
                  <th style={{ padding: '12px 16px' }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredSccs.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ padding: '36px', textAlign: 'center', color: '#94a3b8' }}>
                      <Wrench size={36} style={{ margin: '0 auto 10px auto', display: 'block', opacity: 0.5 }} />
                      No Service Completion Certificates found. Click "Certify Service Completion" to record service delivery.
                    </td>
                  </tr>
                ) : (
                  filteredSccs.map(s => (
                    <tr key={s.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '12px 16px', fontWeight: 700, color: '#7c3aed' }}>
                        {s.certificate_number}
                      </td>
                      <td style={{ padding: '12px 16px', fontWeight: 600, color: '#0f172a' }}>
                        {s.purchase_order_reference}
                      </td>
                      <td style={{ padding: '12px 16px', color: '#334155' }}>
                        {s.supplier_name}
                      </td>
                      <td style={{ padding: '12px 16px', color: '#64748b' }}>
                        {s.department}
                      </td>
                      <td style={{ padding: '12px 16px', maxWidth: '280px', color: '#0f172a' }}>
                        <div style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={s.service_description}>
                          {s.service_description}
                        </div>
                      </td>
                      <td style={{ padding: '12px 16px', color: '#64748b' }}>
                        {new Date(s.completion_date).toLocaleDateString()}
                      </td>
                      <td style={{ padding: '12px 16px', color: '#334155' }}>
                        {s.confirmed_by_name}
                      </td>
                      <td style={{ padding: '12px 16px' }}>
                        <ProcurementStatusBadge status={s.acceptance_status} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL 1: Receive Goods (Form 8 Creation) */}
      {showGrnModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '20px' }}>
          <div style={{ background: '#ffffff', borderRadius: '12px', width: '100%', maxWidth: '900px', maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.2)' }}>
            <div style={{ padding: '20px 24px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Truck size={20} color="#123f91" /> Form 8: Goods Receipt Note & Joint Inspection
                </h3>
                <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#64748b' }}>
                  Record delivery challan, conduct joint physical inspection, and accept or reject delivered goods.
                </p>
              </div>
              <button type="button" onClick={() => setShowGrnModal(false)} style={{ background: 'none', border: 'none', fontSize: '20px', cursor: 'pointer', color: '#94a3b8' }}>
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateGrn} style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
              {/* Row 1: Select PO */}
              <div>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                  Select Issued Purchase Order *
                </label>
                <select
                  value={selectedPoId}
                  onChange={e => handlePoSelect(Number(e.target.value))}
                  required
                  style={{ width: '100%', padding: '10px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                >
                  <option value="">-- Choose Purchase Order --</option>
                  {pos.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.po_number} | {p.supplier_name} | PKR {p.grand_total.toLocaleString()} ({p.status})
                    </option>
                  ))}
                </select>
                {selectedPoId && pos.find(p => p.id === Number(selectedPoId))?.status === 'Draft' && (
                  <div style={{ marginTop: '8px', fontSize: '12px', color: '#b45309', background: '#fffbeb', border: '1px solid #fde68a', padding: '8px 12px', borderRadius: '6px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <AlertTriangle size={15} style={{ flexShrink: 0 }} />
                    <span><b>Attention:</b> Yeh Purchase Order abhi <b>Draft</b> hai. Goods receive karne ke liye pehle <b>Purchase Orders</b> tab se ise <b>Release PO</b> karein (Status: Issued).</span>
                  </div>
                )}
              </div>

              {/* Row 2: Challan Details & Warehouse */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                    Supplier Delivery Challan # *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. DC-98442"
                    value={deliveryChallanNo}
                    onChange={e => setDeliveryChallanNo(e.target.value)}
                    style={{ width: '100%', padding: '8px 12px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                    Challan Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={deliveryChallanDate}
                    onChange={e => setDeliveryChallanDate(e.target.value)}
                    style={{ width: '100%', padding: '8px 12px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                    Receiving Warehouse
                  </label>
                  <input
                    type="text"
                    value={warehouse}
                    onChange={e => setWarehouse(e.target.value)}
                    style={{ width: '100%', padding: '8px 12px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                  />
                </div>
              </div>

              {/* Row 2.5: Physical Supplier Invoice & Photo Upload Box (Warehouse Feature) */}
              <div style={{
                background: '#f8fafc',
                border: '1.5px dashed #3b82f6',
                borderRadius: '10px',
                padding: '16px 20px',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div style={{
                      width: '32px',
                      height: '32px',
                      borderRadius: '8px',
                      background: '#eff6ff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#1d4ed8'
                    }}>
                      <Camera size={18} />
                    </div>
                    <div>
                      <h4 style={{ margin: 0, fontSize: '13px', fontWeight: 700, color: '#0f172a' }}>
                        Supplier Physical Invoice & Gate Receipt Photo Upload
                      </h4>
                      <p style={{ margin: 0, fontSize: '11px', color: '#64748b' }}>
                        Warehouse stock keeper delivery ke waqt physical vendor invoice / bill ki photo ya scan yahan upload karein
                      </p>
                    </div>
                  </div>

                  {invoicePhotoUrl && (
                    <span style={{ fontSize: '11px', background: '#dcfce7', color: '#15803d', fontWeight: 700, padding: '3px 8px', borderRadius: '12px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <CheckCircle2 size={12} /> Photo Attached
                    </span>
                  )}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '14px', alignItems: 'center' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                      Supplier Physical Invoice # (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. INV-PH-9021 or SI-8801"
                      value={supplierInvoiceNo}
                      onChange={e => setSupplierInvoiceNo(e.target.value)}
                      style={{ width: '100%', padding: '8px 12px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px', background: '#ffffff' }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                      Upload Invoice Photo / Document (PNG, JPG, PDF)
                    </label>
                    <input
                      type="file"
                      id="invoice-photo-upload-input"
                      accept="image/*,application/pdf"
                      onChange={handleInvoicePhotoChange}
                      style={{ display: 'none' }}
                    />
                    <label
                      htmlFor="invoice-photo-upload-input"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '8px',
                        padding: '8px 14px',
                        borderRadius: '6px',
                        border: '1px solid #3b82f6',
                        background: '#ffffff',
                        color: '#1d4ed8',
                        fontSize: '12px',
                        fontWeight: 600,
                        cursor: 'pointer',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <Upload size={14} />
                      {invoicePhotoName ? 'Change Uploaded Photo' : 'Click to Upload Invoice Photo'}
                    </label>
                  </div>
                </div>

                {/* Preview Thumbnail Strip if photo selected */}
                {invoicePhotoUrl && (
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                    padding: '10px 14px',
                    background: '#ffffff',
                    border: '1px solid #e2e8f0',
                    borderRadius: '8px',
                    marginTop: '4px'
                  }}>
                    {invoicePhotoUrl.startsWith('data:image') ? (
                      <img
                        src={invoicePhotoUrl}
                        alt="Invoice preview"
                        style={{ width: '48px', height: '48px', objectFit: 'cover', borderRadius: '6px', border: '1px solid #cbd5e1', cursor: 'pointer' }}
                        onClick={() => setPreviewPhotoModal({ url: invoicePhotoUrl, title: `Invoice Photo: ${supplierInvoiceNo || invoicePhotoName}`, filename: invoicePhotoName })}
                      />
                    ) : (
                      <div style={{ width: '48px', height: '48px', borderRadius: '6px', background: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#1d4ed8' }}>
                        <FileText size={24} />
                      </div>
                    )}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: '12px', fontWeight: 600, color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {invoicePhotoName}
                      </div>
                      <div style={{ fontSize: '11px', color: '#64748b' }}>
                        Attached to GRN record & visible during 3-Way Match Clearance
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        type="button"
                        onClick={() => setPreviewPhotoModal({ url: invoicePhotoUrl, title: `Invoice Photo: ${supplierInvoiceNo || invoicePhotoName}`, filename: invoicePhotoName })}
                        style={{ padding: '4px 8px', borderRadius: '4px', border: '1px solid #cbd5e1', background: '#ffffff', fontSize: '11px', color: '#1d4ed8', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
                      >
                        <Eye size={12} /> Preview
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setInvoicePhotoUrl('');
                          setInvoicePhotoName('');
                        }}
                        style={{ padding: '4px 8px', borderRadius: '4px', border: '1px solid #fecdd3', background: '#fff1f2', fontSize: '11px', color: '#b91c1c', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
                      >
                        <Trash2 size={12} /> Remove
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Row 3: Joint Inspection Signatories */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#123f91', marginBottom: '4px' }}>
                    Store In-Charge (Signatory 1) *
                  </label>
                  <input
                    type="text"
                    required
                    value={storeOfficer}
                    onChange={e => setStoreOfficer(e.target.value)}
                    style={{ width: '100%', padding: '8px 12px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#123f91', marginBottom: '4px' }}>
                    Requesting / Technical Dept Inspector (Signatory 2) *
                  </label>
                  <input
                    type="text"
                    required
                    value={deptInspector}
                    onChange={e => setDeptInspector(e.target.value)}
                    style={{ width: '100%', padding: '8px 12px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                  />
                </div>
              </div>

              {/* Row 4: Joint Inspection Checklist */}
              <div style={{ background: '#f0fdf4', padding: '16px', borderRadius: '8px', border: '1px solid #bbf7d0' }}>
                <div style={{ fontSize: '13px', fontWeight: 700, color: '#166534', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <ShieldCheck size={16} /> Joint Inspection Checklist (SOP Clause 8.2)
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px', fontSize: '12px' }}>
                  {[
                    { key: 'packaging_intact', label: 'Packaging & Seals Intact' },
                    { key: 'specifications_verified', label: 'Specs & OEM Marks Match PO' },
                    { key: 'quantity_count_accurate', label: 'Physical Count Matches Challan' },
                    { key: 'damage_free', label: 'Zero Transit / Water Damage' },
                    { key: 'lab_test_approved', label: 'Technical Testing / QA Cleared' }
                  ].map(c => (
                    <label key={c.key} style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', color: '#1e293b' }}>
                      <input
                        type="checkbox"
                        checked={(checklist as any)[c.key]}
                        onChange={e => setChecklist({ ...checklist, [c.key]: e.target.checked })}
                      />
                      {c.label}
                    </label>
                  ))}
                </div>
              </div>

              {/* Row 5: Dynamic Item Inspection Grid */}
              <div>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#0f172a', marginBottom: '8px' }}>
                  Item Inspection & Verification Lines
                </label>
                <div style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                    <thead>
                      <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#475569' }}>
                        <th style={{ padding: '10px' }}>Item & Specs</th>
                        <th style={{ padding: '10px', width: '80px' }}>PO Qty</th>
                        <th style={{ padding: '10px', width: '90px' }}>Received</th>
                        <th style={{ padding: '10px', width: '90px' }}>Accepted</th>
                        <th style={{ padding: '10px', width: '90px' }}>Rejected</th>
                        <th style={{ padding: '10px' }}>Rejection Reason (if any)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {grnItems.map((it, idx) => (
                        <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '10px' }}>
                            <div style={{ fontWeight: 600, color: '#0f172a' }}>{it.description}</div>
                            <small style={{ color: '#64748b' }}>{it.item_code}</small>
                          </td>
                          <td style={{ padding: '10px', fontWeight: 600 }}>{it.po_qty}</td>
                          <td style={{ padding: '10px' }}>
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={it.received_qty}
                              onChange={e => handleItemQtyChange(idx, 'received_qty', e.target.value)}
                              style={{ width: '100%', padding: '6px', border: '1px solid #cbd5e1', borderRadius: '4px' }}
                            />
                          </td>
                          <td style={{ padding: '10px' }}>
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={it.accepted_qty}
                              onChange={e => handleItemQtyChange(idx, 'accepted_qty', e.target.value)}
                              style={{ width: '100%', padding: '6px', border: '1px solid #86efac', borderRadius: '4px', background: '#f0fdf4' }}
                            />
                          </td>
                          <td style={{ padding: '10px' }}>
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={it.rejected_qty}
                              onChange={e => handleItemQtyChange(idx, 'rejected_qty', e.target.value)}
                              style={{ width: '100%', padding: '6px', border: it.rejected_qty > 0 ? '1px solid #f87171' : '1px solid #cbd5e1', borderRadius: '4px', background: it.rejected_qty > 0 ? '#fef2f2' : '#ffffff' }}
                            />
                          </td>
                          <td style={{ padding: '10px' }}>
                            <input
                              type="text"
                              placeholder={it.rejected_qty > 0 ? 'Mandatory reason...' : 'Optional'}
                              value={it.rejection_reason || ''}
                              onChange={e => handleItemQtyChange(idx, 'rejection_reason', e.target.value)}
                              style={{ width: '100%', padding: '6px', border: '1px solid #cbd5e1', borderRadius: '4px' }}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Form Buttons */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '12px' }}>
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => setShowGrnModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="button primary"
                  disabled={submittingGrn}
                  style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  <PackageCheck size={16} />
                  {submittingGrn ? 'Issuing GRN...' : 'Authorize & Issue GRN (Form 8)'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Printable Form 8 Document */}
      {selectedGrnForPrint && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '20px' }}>
          <div style={{ background: '#ffffff', borderRadius: '12px', width: '100%', maxWidth: '850px', maxHeight: '90vh', overflowY: 'auto', padding: '36px', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)' }}>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '2px solid #0f172a', paddingBottom: '16px', marginBottom: '20px' }}>
              <div>
                <div style={{ fontSize: '20px', fontWeight: 800, color: '#0f172a', letterSpacing: '0.05em' }}>ARG TEXTILES LAHORE</div>
                <div style={{ fontSize: '13px', color: '#475569', marginTop: '2px' }}>PROCUREMENT & MATERIALS MANAGEMENT DEPARTMENT</div>
                <div style={{ fontSize: '11px', color: '#64748b' }}>24-KM Multan Road, Lahore, Pakistan | Tel: +92 42 37510000</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '18px', fontWeight: 800, color: '#123f91' }}>FORM 8: GOODS RECEIPT NOTE</div>
                <div style={{ fontSize: '14px', fontWeight: 700, color: '#0f172a', marginTop: '4px' }}>{selectedGrnForPrint.grn_number}</div>
                <div style={{ fontSize: '12px', color: '#64748b' }}>Date: {new Date(selectedGrnForPrint.created_at).toLocaleDateString()}</div>
              </div>
            </div>

            {/* GRN Details Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0', marginBottom: '20px', fontSize: '13px' }}>
              <div>
                <div><strong>Purchase Order Reference:</strong> {selectedGrnForPrint.po_number}</div>
                <div><strong>Supplier / Vendor:</strong> {selectedGrnForPrint.supplier_name}</div>
                <div><strong>Receiving Warehouse:</strong> {selectedGrnForPrint.warehouse}</div>
              </div>
              <div>
                <div><strong>Delivery Challan #:</strong> {selectedGrnForPrint.delivery_challan_number}</div>
                <div><strong>Challan Date:</strong> {selectedGrnForPrint.delivery_challan_date ? new Date(selectedGrnForPrint.delivery_challan_date).toLocaleDateString() : 'N/A'}</div>
                <div><strong>Inspection Status:</strong> <span style={{ color: '#059669', fontWeight: 700 }}>Joint Inspection Passed</span></div>
              </div>
            </div>

            {/* Attached Supplier Invoice / Delivery Document Banner */}
            {selectedGrnForPrint.invoice_document_url && (
              <div style={{
                background: '#eff6ff',
                border: '1px solid #bfdbfe',
                borderRadius: '8px',
                padding: '12px 16px',
                marginBottom: '20px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '10px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <Camera size={20} color="#1d4ed8" />
                  <div>
                    <div style={{ fontSize: '13px', fontWeight: 700, color: '#1e3a8a' }}>
                      Physical Supplier Invoice Photo Attached
                    </div>
                    <div style={{ fontSize: '11px', color: '#64748b' }}>
                      Invoice #{selectedGrnForPrint.supplier_invoice_number || 'N/A'} • Attached by {selectedGrnForPrint.store_officer_name}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setPreviewPhotoModal({
                    url: selectedGrnForPrint.invoice_document_url!,
                    title: `Supplier Invoice: ${selectedGrnForPrint.supplier_invoice_number || selectedGrnForPrint.delivery_challan_number}`,
                    filename: selectedGrnForPrint.invoice_document_name
                  })}
                  style={{
                    padding: '6px 14px',
                    borderRadius: '6px',
                    border: 'none',
                    background: '#1d4ed8',
                    color: '#ffffff',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <Eye size={13} /> View Attached Invoice Photo
                </button>
              </div>
            )}

            {/* Items Table */}
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', marginBottom: '24px' }}>
              <thead>
                <tr style={{ background: '#0f172a', color: '#ffffff', textAlign: 'left' }}>
                  <th style={{ padding: '8px 12px' }}>#</th>
                  <th style={{ padding: '8px 12px' }}>Item Description</th>
                  <th style={{ padding: '8px 12px', textAlign: 'center' }}>PO Qty</th>
                  <th style={{ padding: '8px 12px', textAlign: 'center' }}>Received</th>
                  <th style={{ padding: '8px 12px', textAlign: 'center' }}>Accepted</th>
                  <th style={{ padding: '8px 12px', textAlign: 'center' }}>Rejected</th>
                  <th style={{ padding: '8px 12px' }}>Remarks</th>
                </tr>
              </thead>
              <tbody>
                {selectedGrnForPrint.items.map((it, idx) => (
                  <tr key={idx} style={{ borderBottom: '1px solid #e2e8f0' }}>
                    <td style={{ padding: '8px 12px', color: '#64748b' }}>{idx + 1}</td>
                    <td style={{ padding: '8px 12px', fontWeight: 600 }}>{it.description}</td>
                    <td style={{ padding: '8px 12px', textAlign: 'center' }}>{it.po_qty}</td>
                    <td style={{ padding: '8px 12px', textAlign: 'center' }}>{it.received_qty}</td>
                    <td style={{ padding: '8px 12px', textAlign: 'center', color: '#059669', fontWeight: 700 }}>{it.accepted_qty}</td>
                    <td style={{ padding: '8px 12px', textAlign: 'center', color: it.rejected_qty > 0 ? '#dc2626' : '#64748b' }}>{it.rejected_qty}</td>
                    <td style={{ padding: '8px 12px', fontSize: '12px', color: '#64748b' }}>{it.rejection_reason || 'Conforming to specs'}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Joint Signatures per SOP Section 8 */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '30px', marginTop: '30px', borderTop: '1px solid #cbd5e1', paddingTop: '20px' }}>
              <div style={{ textAlign: 'center' }}>
                <div style={{ minHeight: '60px', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
                  <div style={{ fontStyle: 'italic', color: '#123f91', fontWeight: 600 }}>Signed Digitally in ARG ERP</div>
                </div>
                <div style={{ borderTop: '1px dashed #64748b', paddingTop: '6px', fontWeight: 700, fontSize: '13px' }}>
                  {selectedGrnForPrint.store_officer_name}
                </div>
                <small style={{ color: '#64748b' }}>Store In-Charge / Material Receiving Authority</small>
              </div>

              <div style={{ textAlign: 'center' }}>
                <div style={{ minHeight: '60px', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
                  <div style={{ fontStyle: 'italic', color: '#059669', fontWeight: 600 }}>Joint Inspection Verified</div>
                </div>
                <div style={{ borderTop: '1px dashed #64748b', paddingTop: '6px', fontWeight: 700, fontSize: '13px' }}>
                  {selectedGrnForPrint.requesting_dept_inspector}
                </div>
                <small style={{ color: '#64748b' }}>Requesting Department Technical Representative</small>
              </div>
            </div>

            {/* Modal Controls */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '30px' }}>
              <button
                type="button"
                className="button secondary"
                onClick={() => setSelectedGrnForPrint(null)}
              >
                Close
              </button>
              <button
                type="button"
                className="button primary"
                onClick={() => window.print()}
                style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                <Printer size={16} /> Print Official Form 8
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: Service Completion Certificate Creation */}
      {showSccModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '20px' }}>
          <div style={{ background: '#ffffff', borderRadius: '12px', width: '100%', maxWidth: '650px', maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.2)' }}>
            <div style={{ padding: '20px 24px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Wrench size={18} color="#7c3aed" /> Service Completion Certificate (SCC)
                </h3>
                <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: '#64748b' }}>
                  Certify satisfactory service delivery prior to invoice processing per SOP Clause 8.3.
                </p>
              </div>
              <button type="button" onClick={() => setShowSccModal(false)} style={{ background: 'none', border: 'none', fontSize: '20px', cursor: 'pointer', color: '#94a3b8' }}>
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateScc} style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                  Purchase Order Reference *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. PO-2026-0001"
                  value={sccPoRef}
                  onChange={e => setSccPoRef(e.target.value)}
                  style={{ width: '100%', padding: '8px 12px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                    Service Contractor / Supplier *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Siemens Pakistan Ltd"
                    value={sccSupplier}
                    onChange={e => setSccSupplier(e.target.value)}
                    style={{ width: '100%', padding: '8px 12px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                    Requesting Department *
                  </label>
                  <input
                    type="text"
                    required
                    value={sccDept}
                    onChange={e => setSccDept(e.target.value)}
                    style={{ width: '100%', padding: '8px 12px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                  Service Description & Scope Delivered *
                </label>
                <textarea
                  required
                  rows={3}
                  placeholder="Detail the service rendered, repairs executed, or milestone delivered..."
                  value={sccDesc}
                  onChange={e => setSccDesc(e.target.value)}
                  style={{ width: '100%', padding: '8px 12px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                    Completion Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={sccDate}
                    onChange={e => setSccDate(e.target.value)}
                    style={{ width: '100%', padding: '8px 12px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                    Acceptance Status
                  </label>
                  <select
                    value={sccStatus}
                    onChange={e => setSccStatus(e.target.value as any)}
                    style={{ width: '100%', padding: '8px 12px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                  >
                    <option value="Certified Complete">Certified Complete</option>
                    <option value="Partial Acceptance">Partial Acceptance</option>
                    <option value="Rejected">Rejected</option>
                  </select>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                  Department Head / Authorized Inspector *
                </label>
                <input
                  type="text"
                  required
                  value={sccConfirmedBy}
                  onChange={e => setSccConfirmedBy(e.target.value)}
                  style={{ width: '100%', padding: '8px 12px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                  Inspection Remarks
                </label>
                <input
                  type="text"
                  value={sccRemarks}
                  onChange={e => setSccRemarks(e.target.value)}
                  style={{ width: '100%', padding: '8px 12px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '10px' }}>
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => setShowSccModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="button primary"
                  disabled={submittingScc}
                  style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  <ShieldCheck size={16} />
                  {submittingScc ? 'Certifying...' : 'Certify Service Completion'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: INVOICE PHOTO LIGHTBOX MODAL */}
      {previewPhotoModal && (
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
                  {previewPhotoModal.title}
                </h4>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <a
                  href={previewPhotoModal.url}
                  download={previewPhotoModal.filename || 'supplier_invoice.png'}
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
                  onClick={() => setPreviewPhotoModal(null)}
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
              {previewPhotoModal.url.startsWith('data:image') || previewPhotoModal.url.endsWith('.png') || previewPhotoModal.url.endsWith('.jpg') || previewPhotoModal.url.endsWith('.jpeg') ? (
                <img
                  src={previewPhotoModal.url}
                  alt="Supplier physical invoice scan"
                  style={{ maxWidth: '100%', maxHeight: '70vh', objectFit: 'contain', borderRadius: '4px' }}
                />
              ) : (
                <iframe
                  src={previewPhotoModal.url}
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
