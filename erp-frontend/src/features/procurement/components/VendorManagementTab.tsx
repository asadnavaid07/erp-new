import React, { useState } from 'react';
import {
  Users,
  Plus,
  Search,
  Building2,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ShieldCheck,
  FileText,
  CreditCard,
  Ban,
  Eye,
  Filter,
  Check
} from 'lucide-react';
import {
  VendorDueDiligenceItem,
  VendorRegistrationPayload,
  registerVendor,
  verifyVendor
} from '../procurementService';
import { ProcurementStatusBadge } from './ProcurementStatusBadge';

interface Props {
  vendors: VendorDueDiligenceItem[];
  onRefresh: () => void;
  notify: (msg: string) => void;
}

export const VendorManagementTab: React.FC<Props> = ({
  vendors,
  onRefresh,
  notify
}) => {
  const [query, setQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedVendor, setSelectedVendor] = useState<VendorDueDiligenceItem | null>(null);
  const [actionModal, setActionModal] = useState<{ vendor: VendorDueDiligenceItem; action: 'VERIFY' | 'SUSPEND' | 'REJECT' } | null>(null);
  const [actionRemarks, setActionRemarks] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  // Form State
  const [supplierName, setSupplierName] = useState('');
  const [legalName, setLegalName] = useState('');
  const [ntn, setNtn] = useState('');
  const [strn, setStrn] = useState('');
  const [address, setAddress] = useState('');
  const [bankName, setBankName] = useState('Habib Bank Limited');
  const [branchName, setBranchName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [iban, setIban] = useState('');
  const [accountTitle, setAccountTitle] = useState('');
  const [formLoading, setFormLoading] = useState(false);

  // Real-time title match check (Clause 6.2)
  const isTitleMatching = React.useMemo(() => {
    if (!legalName || !accountTitle) return true;
    const l = legalName.toLowerCase().trim();
    const a = accountTitle.toLowerCase().trim();
    return l.includes(a) || a.includes(l);
  }, [legalName, accountTitle]);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplierName || !legalName || !accountNumber || !iban || !accountTitle) {
      notify('Please fill all mandatory fields (Name, Bank Details, Title).');
      return;
    }

    setFormLoading(true);
    const res = await registerVendor({
      supplier_name: supplierName,
      legal_business_name: legalName,
      ntn: ntn || undefined,
      strn: strn || undefined,
      registered_address: address || undefined,
      bank_name: bankName,
      branch_name: branchName || undefined,
      account_number: accountNumber,
      iban: iban,
      account_title: accountTitle
    });
    setFormLoading(false);

    if (res.success) {
      notify(`Vendor '${supplierName}' registered successfully.`);
      setModalOpen(false);
      resetForm();
      onRefresh();
    } else {
      notify(`Registration failed: ${res.error}`);
    }
  };

  const handleActionSubmit = async () => {
    if (!actionModal) return;
    setActionLoading(true);
    const res = await verifyVendor(
      actionModal.vendor.id,
      actionModal.action,
      actionRemarks,
      actionModal.action === 'SUSPEND' ? actionRemarks : undefined
    );
    setActionLoading(false);

    if (res.success) {
      notify(`Vendor ${actionModal.action === 'VERIFY' ? 'verified' : actionModal.action === 'SUSPEND' ? 'suspended' : 'rejected'} successfully.`);
      setActionModal(null);
      setActionRemarks('');
      if (selectedVendor && selectedVendor.id === actionModal.vendor.id) {
        setSelectedVendor(null);
      }
      onRefresh();
    } else {
      notify(`Action failed: ${res.error}`);
    }
  };

  const resetForm = () => {
    setSupplierName('');
    setLegalName('');
    setNtn('');
    setStrn('');
    setAddress('');
    setBranchName('');
    setAccountNumber('');
    setIban('');
    setAccountTitle('');
  };

  const filteredVendors = vendors.filter(v => {
    const matchesQuery =
      v.supplier_name.toLowerCase().includes(query.toLowerCase()) ||
      v.legal_business_name.toLowerCase().includes(query.toLowerCase()) ||
      v.due_diligence_number.toLowerCase().includes(query.toLowerCase());
    const matchesStatus = filterStatus === 'All' || v.verification_status === filterStatus;
    return matchesQuery && matchesStatus;
  });

  return (
    <div className="procSection">
      {/* Header bar */}
      <div className="procToolbar">
        <div className="procToolbarSearchWrap">
          <div className="procSearchInputWrap">
            <Search size={16} />
            <input
              type="text"
              placeholder="Search vendors by name, legal title or VDD number..."
              value={query}
              onChange={e => setQuery(e.target.value)}
              className="procSearchInput"
            />
          </div>

          <select
            value={filterStatus}
            onChange={e => setFilterStatus(e.target.value)}
            className="procSelectFilter"
          >
            <option value="All">All Statuses</option>
            <option value="Under Review">Under Review</option>
            <option value="Verified">Verified Only</option>
            <option value="Suspended">Suspended</option>
            <option value="Rejected">Rejected</option>
          </select>
        </div>

        <button
          type="button"
          className="button primary"
          onClick={() => setModalOpen(true)}
          style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
        >
          <Plus size={16} /> Register New Vendor
        </button>
      </div>

      {/* Main Vendor Table */}
      <div className="procCard" style={{ overflow: 'hidden' }}>
        <div className="procCardHead">
          <div>
            <h3>Approved Vendor Register & KYC Records ({filteredVendors.length})</h3>
            <p>Official directory of registered corporate suppliers with verified bank details and active status.</p>
          </div>
        </div>

        {filteredVendors.length === 0 ? (
          <div style={{ padding: '48px', textAlign: 'center', color: '#64748b', fontSize: '13px' }}>
            No vendors match your search criteria. Click <b>"Register New Vendor"</b> to add one.
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="procTable">
              <thead>
                <tr>
                  <th>VDD Number</th>
                  <th>Supplier / Legal Name</th>
                  <th>Tax Details</th>
                  <th>Bank Account Verification</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredVendors.map(v => {
                  const bank = (v?.bank_verifications && v.bank_verifications.length > 0) ? v.bank_verifications[0] : null;
                  return (
                    <tr key={v.id}>
                      <td style={{ fontWeight: 700, color: '#123f91' }}>
                        {v.due_diligence_number}
                      </td>
                      <td style={{ padding: '12px 14px' }}>
                        <div style={{ fontWeight: 600, color: '#0f172a' }}>{v.supplier_name}</div>
                        <div style={{ fontSize: '12px', color: '#64748b' }}>{v.legal_business_name}</div>
                      </td>
                      <td style={{ padding: '12px 14px' }}>
                        <div><b>NTN:</b> {v.ntn || '—'}</div>
                        <div style={{ fontSize: '11px', color: '#64748b' }}><b>STRN:</b> {v.strn || '—'}</div>
                      </td>
                      <td style={{ padding: '12px 14px' }}>
                        {bank ? (
                          <div>
                            <div style={{ fontSize: '12px', fontWeight: 500 }}>{bank.bank_name}</div>
                            {bank.is_title_matched ? (
                              <span style={{ color: '#059669', fontSize: '11px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <CheckCircle2 size={13} /> Title Matched (Verified)
                              </span>
                            ) : (
                              <span style={{ color: '#dc2626', fontSize: '11px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <AlertTriangle size={13} /> Third-Party Title Warning!
                              </span>
                            )}
                          </div>
                        ) : (
                          <span style={{ color: '#94a3b8' }}>No bank recorded</span>
                        )}
                      </td>
                      <td style={{ padding: '12px 14px' }}>
                        <ProcurementStatusBadge status={v.verification_status} />
                      </td>
                      <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                        <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
                          <button
                            type="button"
                            className="button secondary"
                            style={{ padding: '4px 8px', fontSize: '12px' }}
                            onClick={() => setSelectedVendor(v)}
                            title="View KYC Profile"
                          >
                            <Eye size={14} /> View
                          </button>

                          {v.verification_status !== 'Verified' && (
                            <button
                              type="button"
                              className="button primary"
                              style={{ padding: '4px 8px', fontSize: '12px' }}
                              onClick={() => setActionModal({ vendor: v, action: 'VERIFY' })}
                            >
                              Verify
                            </button>
                          )}

                          {v.verification_status === 'Verified' && !v.is_suspended && (
                            <button
                              type="button"
                              className="button secondary"
                              style={{ padding: '4px 8px', fontSize: '12px', color: '#dc2626' }}
                              onClick={() => setActionModal({ vendor: v, action: 'SUSPEND' })}
                            >
                              Suspend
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

      {/* MODAL 1: REGISTER NEW VENDOR */}
      {modalOpen && (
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
            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
            border: '1px solid #cbd5e1'
          }}>
            <div style={{ padding: '20px 24px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: '#0f172a' }}>
                  Register Approved Vendor (KYC Package)
                </h3>
                <small style={{ color: '#64748b' }}>Per ARG-SOP-PRC-001 Clause 6.1 & 6.2</small>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '20px', color: '#94a3b8' }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleRegister} style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
              {/* Section 1: Business Details */}
              <div style={{ fontWeight: 600, fontSize: '13px', color: '#123f91', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                1. Legal Business Information
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                <label style={{ fontSize: '13px', fontWeight: 500 }}>
                  Supplier Display Name <span style={{ color: '#dc2626' }}>*</span>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Atlas Industrial"
                    value={supplierName}
                    onChange={e => setSupplierName(e.target.value)}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', marginTop: '4px' }}
                  />
                </label>

                <label style={{ fontSize: '13px', fontWeight: 500 }}>
                  Legal Registered Name <span style={{ color: '#dc2626' }}>*</span>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Atlas Industrial Supplies Pvt Ltd"
                    value={legalName}
                    onChange={e => setLegalName(e.target.value)}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', marginTop: '4px' }}
                  />
                </label>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                <label style={{ fontSize: '13px', fontWeight: 500 }}>
                  National Tax Number (NTN)
                  <input
                    type="text"
                    placeholder="e.g. 1234567-8"
                    value={ntn}
                    onChange={e => setNtn(e.target.value)}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', marginTop: '4px' }}
                  />
                </label>

                <label style={{ fontSize: '13px', fontWeight: 500 }}>
                  Sales Tax Number (STRN)
                  <input
                    type="text"
                    placeholder="e.g. 32-00-1234-567-89"
                    value={strn}
                    onChange={e => setStrn(e.target.value)}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', marginTop: '4px' }}
                  />
                </label>
              </div>

              <label style={{ fontSize: '13px', fontWeight: 500 }}>
                Physical Registered Address (Clause 6.2)
                <textarea
                  rows={2}
                  placeholder="Official office or factory address verified by Procurement..."
                  value={address}
                  onChange={e => setAddress(e.target.value)}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', marginTop: '4px' }}
                />
              </label>

              {/* Section 2: Bank Information */}
              <div style={{ fontWeight: 600, fontSize: '13px', color: '#123f91', textTransform: 'uppercase', letterSpacing: '0.04em', marginTop: '8px' }}>
                2. Bank Account Details (Clause 6.2 Strict Mandate)
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                <label style={{ fontSize: '13px', fontWeight: 500 }}>
                  Bank Name <span style={{ color: '#dc2626' }}>*</span>
                  <select
                    value={bankName}
                    onChange={e => setBankName(e.target.value)}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', marginTop: '4px', background: '#ffffff' }}
                  >
                    <option value="Habib Bank Limited">Habib Bank Limited (HBL)</option>
                    <option value="Meezan Bank Limited">Meezan Bank Limited</option>
                    <option value="United Bank Limited">United Bank Limited (UBL)</option>
                    <option value="MCB Bank Limited">MCB Bank Limited</option>
                    <option value="Bank Alfalah">Bank Alfalah</option>
                    <option value="Faysal Bank">Faysal Bank</option>
                    <option value="Standard Chartered">Standard Chartered Bank</option>
                  </select>
                </label>

                <label style={{ fontSize: '13px', fontWeight: 500 }}>
                  Branch Name / City
                  <input
                    type="text"
                    placeholder="e.g. Main Boulevard Branch, Lahore"
                    value={branchName}
                    onChange={e => setBranchName(e.target.value)}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', marginTop: '4px' }}
                  />
                </label>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                <label style={{ fontSize: '13px', fontWeight: 500 }}>
                  Account Number <span style={{ color: '#dc2626' }}>*</span>
                  <input
                    type="text"
                    required
                    placeholder="10-16 digits"
                    value={accountNumber}
                    onChange={e => setAccountNumber(e.target.value)}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', marginTop: '4px' }}
                  />
                </label>

                <label style={{ fontSize: '13px', fontWeight: 500 }}>
                  IBAN (PK Format) <span style={{ color: '#dc2626' }}>*</span>
                  <input
                    type="text"
                    required
                    placeholder="PK36HABB000..."
                    value={iban}
                    onChange={e => setIban(e.target.value)}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', marginTop: '4px' }}
                  />
                </label>
              </div>

              <label style={{ fontSize: '13px', fontWeight: 500 }}>
                Bank Account Title (Exact Name in Bank) <span style={{ color: '#dc2626' }}>*</span>
                <input
                  type="text"
                  required
                  placeholder="Must match Legal Business Name"
                  value={accountTitle}
                  onChange={e => setAccountTitle(e.target.value)}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', marginTop: '4px' }}
                />
              </label>

              {/* Title Match Live Alert */}
              {legalName && accountTitle && (
                <div style={{
                  padding: '10px 14px',
                  borderRadius: '6px',
                  fontSize: '12px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  background: isTitleMatching ? '#ecfdf5' : '#fef2f2',
                  border: isTitleMatching ? '1px solid #a7f3d0' : '1px solid #fecaca',
                  color: isTitleMatching ? '#065f46' : '#991b1b'
                }}>
                  {isTitleMatching ? (
                    <>
                      <CheckCircle2 size={16} />
                      <span><b>Clause 6.2 Compliant:</b> Account Title matches Legal Business Name.</span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle size={16} />
                      <span><b>Clause 6.2 Warning:</b> Title does not match Legal Name! SOP prohibits payments to third-party accounts.</span>
                    </>
                  )}
                </div>
              )}

              {/* Modal Buttons */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '12px' }}>
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => setModalOpen(false)}
                  disabled={formLoading}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="button primary"
                  disabled={formLoading}
                >
                  {formLoading ? 'Submitting...' : 'Register Vendor (Form 1)'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: VENDOR ACTION (VERIFY / SUSPEND) */}
      {actionModal && (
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
            maxWidth: '500px',
            padding: '24px',
            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)',
            border: '1px solid #cbd5e1'
          }}>
            <h3 style={{ margin: '0 0 6px 0', fontSize: '17px', fontWeight: 700, color: '#0f172a' }}>
              {actionModal.action === 'VERIFY' ? 'Verify & Approve Vendor' : actionModal.action === 'SUSPEND' ? 'Suspend Vendor' : 'Reject Vendor'}
            </h3>
            <p style={{ margin: '0 0 16px 0', fontSize: '13px', color: '#64748b' }}>
              Vendor: <b>{actionModal.vendor.supplier_name}</b> ({actionModal.vendor.due_diligence_number})
            </p>

            {actionModal.action === 'VERIFY' && (
              <div style={{ background: '#f0fdf4', padding: '10px 12px', borderRadius: '6px', border: '1px solid #bbf7d0', fontSize: '12px', color: '#166534', marginBottom: '14px' }}>
                Procurement Officer confirms physical business address exists and bank details are genuine (Clause 6.2).
              </div>
            )}

            {actionModal.action === 'SUSPEND' && (
              <div style={{ background: '#fef2f2', padding: '10px 12px', borderRadius: '6px', border: '1px solid #fecaca', fontSize: '12px', color: '#991b1b', marginBottom: '14px' }}>
                Clause 6.3: A vendor with repeated delivery or quality failures may be suspended from receiving POs.
              </div>
            )}

            <label style={{ fontSize: '13px', fontWeight: 500, display: 'block', marginBottom: '16px' }}>
              {actionModal.action === 'SUSPEND' ? 'Mandatory Suspension Reason *' : 'Officer Remarks'}
              <textarea
                rows={3}
                placeholder={actionModal.action === 'SUSPEND' ? 'Provide documented quality/delivery failure details...' : 'Verification remarks...'}
                value={actionRemarks}
                onChange={e => setActionRemarks(e.target.value)}
                style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', marginTop: '6px' }}
              />
            </label>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                className="button secondary"
                onClick={() => setActionModal(null)}
                disabled={actionLoading}
              >
                Cancel
              </button>
              <button
                type="button"
                className="button primary"
                style={{
                  backgroundColor: actionModal.action === 'SUSPEND' ? '#dc2626' : actionModal.action === 'REJECT' ? '#b91c1c' : '#059669',
                  borderColor: actionModal.action === 'SUSPEND' ? '#dc2626' : actionModal.action === 'REJECT' ? '#b91c1c' : '#059669'
                }}
                onClick={handleActionSubmit}
                disabled={actionLoading || (actionModal.action === 'SUSPEND' && !actionRemarks.trim())}
              >
                {actionLoading ? 'Processing...' : `Confirm ${actionModal.action}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: VIEW KYC PROFILE DRAWER */}
      {selectedVendor && (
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
            maxWidth: '600px',
            maxHeight: '90vh',
            overflowY: 'auto',
            padding: '24px',
            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)',
            border: '1px solid #cbd5e1'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 700 }}>{selectedVendor.supplier_name}</h3>
                <span style={{ fontSize: '12px', color: '#64748b' }}>{selectedVendor.due_diligence_number}</span>
              </div>
              <ProcurementStatusBadge status={selectedVendor.verification_status} />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', fontSize: '13px' }}>
              <div style={{ background: '#f8fafc', padding: '12px', borderRadius: '8px' }}>
                <div><b>Legal Business Name:</b> {selectedVendor.legal_business_name}</div>
                <div><b>NTN:</b> {selectedVendor.ntn || '—'} | <b>STRN:</b> {selectedVendor.strn || '—'}</div>
                <div style={{ marginTop: '4px' }}><b>Registered Address:</b> {selectedVendor.registered_address || '—'}</div>
              </div>

              {(selectedVendor?.bank_verifications && selectedVendor.bank_verifications.length > 0 && selectedVendor.bank_verifications[0]) && (
                <div style={{ background: '#f8fafc', padding: '12px', borderRadius: '8px' }}>
                  <b style={{ color: '#123f91' }}>Bank Account Information (Clause 6.2)</b>
                  <div style={{ marginTop: '6px' }}><b>Bank:</b> {selectedVendor.bank_verifications[0].bank_name}</div>
                  <div><b>Branch:</b> {selectedVendor.bank_verifications[0].branch_name || 'Main Branch'}</div>
                  <div><b>Account Title:</b> {selectedVendor.bank_verifications[0].account_title}</div>
                  <div><b>Account No:</b> {selectedVendor.bank_verifications[0].account_number}</div>
                  <div><b>IBAN:</b> {selectedVendor.bank_verifications[0].iban}</div>
                  <div style={{ marginTop: '6px' }}>
                    <b>Title Match Status: </b>
                    {selectedVendor.bank_verifications[0].is_title_matched ? (
                      <span style={{ color: '#059669', fontWeight: 600 }}>✓ Title Matched</span>
                    ) : (
                      <span style={{ color: '#dc2626', fontWeight: 600 }}>✕ Third-Party Account</span>
                    )}
                  </div>
                </div>
              )}

              {selectedVendor.is_suspended && (
                <div style={{ background: '#fef2f2', padding: '12px', borderRadius: '8px', color: '#991b1b', border: '1px solid #fecaca' }}>
                  <b>Suspension Reason:</b> {selectedVendor.suspension_reason || 'No reason provided'}
                </div>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '20px' }}>
              <button
                type="button"
                className="button secondary"
                onClick={() => setSelectedVendor(null)}
              >
                Close Profile
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
