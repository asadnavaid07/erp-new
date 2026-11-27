import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  FileCheck,
  Plus,
  Upload,
  AlertCircle,
  HelpCircle,
  X,
  CreditCard,
  Heart
} from 'lucide-react';
import { PAKISTAN_TAX_SLABS, TaxDeclaration } from '../hrService';
import { api, apiBlob } from '../../../services/api';

interface Props {
  currentRole: string;
  notify: (msg: string) => void;
  currentUserId?: string;
}

export const TaxationBenefitsTab: React.FC<Props> = ({
  currentRole,
  notify,
  currentUserId = 'emp-001'
}) => {
  const isEmployeeOnly = currentRole === 'EMPLOYEE';
  const [declarations, setDeclarations] = useState<TaxDeclaration[]>([]);
  const [loadingDeclarations, setLoadingDeclarations] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const isTaxReviewer = ['HR_OFFICER', 'HR_MANAGER', 'ADMIN', 'SUPERADMIN', 'CEO', 'CFO', 'FINANCE', 'FINANCE_HEAD'].includes(currentRole);

  const [showDeclareModal, setShowDeclareModal] = useState(false);
  const [category, setCategory] = useState<TaxDeclaration['category']>('Charity / Donation');
  const [amount, setAmount] = useState('30000');
  useEffect(() => {
    let active = true;
    api<TaxDeclaration[]>('/api/hr/tax-declarations')
      .then(items => { if (active) setDeclarations(items); })
      .catch(error => { if (active) notify(error instanceof Error ? `Tax declarations could not be loaded: ${error.message}` : 'Tax declarations could not be loaded'); })
      .finally(() => { if (active) setLoadingDeclarations(false); });
    return () => { active = false; };
  }, []);

  const handleDeclareSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!proofFile) {
      notify('Please select a PDF or JPG receipt/certificate to upload.');
      return;
    }
    if (proofFile.size > 10 * 1024 * 1024) {
      notify('The proof file must be 10 MB or smaller.');
      return;
    }
    const extension = proofFile.name.split('.').pop()?.toLowerCase();
    if (!['pdf', 'jpg', 'jpeg'].includes(extension || '')) {
      notify('Only PDF and JPG files are accepted.');
      return;
    }
    const contentType = proofFile.type || (extension === 'pdf' ? 'application/pdf' : 'image/jpeg');
    const params = new URLSearchParams({ category, amount, fiscal_year: 'FY 2026-27' });
    setUploading(true);
    try {
      const saved = await api<TaxDeclaration>(`/api/hr/tax-declarations?${params}`, {
        method: 'POST',
        headers: { 'Content-Type': contentType, 'X-File-Name': encodeURIComponent(proofFile.name) },
        body: proofFile,
      });
      setDeclarations(current => [saved, ...current]);
      notify(`Tax investment proof of PKR ${Number(amount).toLocaleString()} submitted for HR verification.`);
      setShowDeclareModal(false);
      setProofFile(null);
    } catch (error) {
      notify(error instanceof Error ? `Tax proof could not be submitted: ${error.message}` : 'Tax proof could not be submitted');
    } finally {
      setUploading(false);
    }
  };

  const downloadProof = async (declaration: TaxDeclaration) => {
    try {
      const blob = await apiBlob(`/api/hr/tax-declarations/${encodeURIComponent(declaration.id)}/proof`);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = declaration.proofDocument;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      notify(error instanceof Error ? `Proof could not be downloaded: ${error.message}` : 'Proof could not be downloaded');
    }
  };

  const reviewDeclaration = async (declaration: TaxDeclaration, status: 'Verified' | 'Rejected') => {
    const note = status === 'Rejected' ? window.prompt('Why is this tax proof being rejected?')?.trim() : '';
    if (status === 'Rejected' && !note) return;
    setReviewingId(declaration.id);
    try {
      const updated = await api<TaxDeclaration>(`/api/hr/tax-declarations/${encodeURIComponent(declaration.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, verified_amount: status === 'Verified' ? declaration.declaredAmount : 0, note }),
      });
      setDeclarations(current => current.map(item => item.id === updated.id ? updated : item));
      notify(status === 'Verified' ? 'Tax proof verified.' : 'Tax proof rejected with a reason.');
    } catch (error) {
      notify(error instanceof Error ? `Tax proof could not be reviewed: ${error.message}` : 'Tax proof could not be reviewed');
    } finally {
      setReviewingId(null);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* BENEFIT OVERVIEW BANNER */}
      <div className="hrKpiGrid">
        <div className="hrKpiCard kpiBlue">
          <span className="hrKpiLabel">Total Tax Exemption Declared</span>
          <span className="hrKpiValue">PKR 85,000</span>
          <span className="hrKpiSub">Estimated Tax Saving: PKR 12,750</span>
        </div>
        <div className="hrKpiCard kpiGreen">
          <span className="hrKpiLabel">Health Insurance Limit</span>
          <span className="hrKpiValue">PKR 1,500,000</span>
          <span className="hrKpiSub">Jubilee Life &bull; In-Patient Cover</span>
        </div>
        <div className="hrKpiCard kpiAmber">
          <span className="hrKpiLabel">OPD Outpatient Reimbursement</span>
          <span className="hrKpiValue">PKR 150,000 / Yr</span>
          <span className="hrKpiSub">Consultations & Prescription Medicines</span>
        </div>
        <div className="hrKpiCard kpiPurple">
          <span className="hrKpiLabel">Family Coverage Status</span>
          <span className="hrKpiValue">Self + Spouse + 2 Children</span>
          <span className="hrKpiSub">TPA Smart Card Active</span>
        </div>
      </div>

      {/* STATUTORY TAX SLABS */}
      <div className="hrSectionCard">
        <div className="hrSectionHead">
          <div>
            <h3>Government Annual Income Tax Brackets (2026-2027)</h3>
            <p>Official salary tax rates used to calculate monthly tax deduction.</p>
          </div>
        </div>

        <div className="hrTableContainer">
          <table className="hrTable">
            <thead>
              <tr>
                <th style={{ minWidth: '220px' }}>Taxable Annual Salary Range (PKR)</th>
                <th style={{ minWidth: '120px' }}>Fixed Tax (PKR)</th>
                <th style={{ minWidth: '140px' }}>Rate of Tax (% of Excess)</th>
                <th style={{ minWidth: '220px' }}>Formula Description</th>
              </tr>
            </thead>
            <tbody>
              {PAKISTAN_TAX_SLABS.map(slab => (
                <tr key={slab.id}>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <strong>
                      PKR {slab.fromAmount.toLocaleString()} &mdash;{' '}
                      {slab.toAmount ? `PKR ${slab.toAmount.toLocaleString()}` : 'And Above'}
                    </strong>
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>PKR {slab.fixedTax.toLocaleString()}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <span className="hrBadge info">{slab.percentage}%</span>
                  </td>
                  <td>{slab.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* TAX-SAVING DECLARATIONS PORTAL */}
      <div className="hrSectionCard">
        <div className="hrSectionHead">
          <div>
            <h3>Employee Tax Declarations & Investment Proofs (Section 61/62/63)</h3>
            <p>Upload receipts for approved donations, voluntary provident funds, or life insurance to lower your monthly taxable deduction.</p>
          </div>
          <button
            type="button"
            className="button primary"
            style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
            onClick={() => setShowDeclareModal(true)}
          >
            <Plus size={16} /> Submit Tax Proof
          </button>
        </div>

        <div className="hrTableContainer">
          <table className="hrTable">
            <thead>
              <tr>
                {!isEmployeeOnly && <th style={{ minWidth: '130px' }}>Employee</th>}
                <th style={{ minWidth: '110px' }}>Fiscal Year</th>
                <th style={{ minWidth: '160px' }}>Category</th>
                <th style={{ minWidth: '130px' }}>Declared Amount</th>
                <th style={{ minWidth: '200px' }}>Proof Document</th>
                <th style={{ minWidth: '130px' }}>Verified Amount</th>
                <th style={{ minWidth: '120px' }}>Verification Status</th>
                {isTaxReviewer && <th style={{ minWidth: '170px' }}>HR Actions</th>}
              </tr>
            </thead>
            <tbody>
              {loadingDeclarations && <tr><td colSpan={isEmployeeOnly ? 6 : isTaxReviewer ? 8 : 7}>Loading tax declarations…</td></tr>}
              {!loadingDeclarations && declarations.length === 0 && <tr><td colSpan={isEmployeeOnly ? 6 : isTaxReviewer ? 8 : 7}>No tax proofs submitted yet.</td></tr>}
              {declarations.map(dec => (
                <tr key={dec.id}>
                  {!isEmployeeOnly && (
                    <td>
                      <strong style={{ color: '#0f172a' }}>{dec.employeeName || 'Staff Member'}</strong>
                    </td>
                  )}
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <strong>{dec.fiscalYear}</strong>
                  </td>
                  <td>{dec.category}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <strong>PKR {dec.declaredAmount.toLocaleString()}</strong>
                  </td>
                  <td>
                    <button type="button" onClick={() => void downloadProof(dec)} style={{ color: '#123f91', textDecoration: 'underline', cursor: 'pointer', fontSize: '12px', border: 0, background: 'none', padding: 0 }}>
                      {dec.proofDocument}
                    </button>
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {dec.verifiedAmount > 0 ? (
                      <span style={{ color: '#059669', fontWeight: 600 }}>
                        PKR {dec.verifiedAmount.toLocaleString()}
                      </span>
                    ) : (
                      <span style={{ color: '#64748b' }}>Pending</span>
                    )}
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <span className={`hrBadge ${dec.status === 'Verified' ? 'success' : dec.status === 'Rejected' ? 'danger' : 'warning'}`}>
                      {dec.status}
                    </span>
                  </td>
                  {isTaxReviewer && <td style={{ whiteSpace: 'nowrap' }}>
                    {dec.status === 'Pending' ? <div style={{ display: 'flex', gap: '6px' }}>
                      <button type="button" className="button primary" disabled={reviewingId === dec.id}
                        onClick={() => void reviewDeclaration(dec, 'Verified')}>Verify</button>
                      <button type="button" className="button secondary" disabled={reviewingId === dec.id}
                        onClick={() => void reviewDeclaration(dec, 'Rejected')}>Reject</button>
                    </div> : dec.verificationNote || 'Reviewed'}
                  </td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* CORPORATE HEALTH & LIFE INSURANCE COVERAGE */}
      <div className="hrSectionCard">
        <div className="hrSectionHead">
          <div>
            <h3>Group Health & Term Life Insurance Benefit Package</h3>
            <p>Policy underwritten by Jubilee Life Insurance for ARG Textiles employees and immediate dependents.</p>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
          <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '16px', padding: '20px', boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Heart size={18} color="#e11d48" />
                <strong style={{ fontSize: '15px', color: '#0f172a', fontWeight: 700 }}>Hospitalization & Major Medical</strong>
              </div>
              <span className="hrBadge info" style={{ fontSize: '10px' }}>Jubilee Life</span>
            </div>
            <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '12px', color: '#334155', lineHeight: '1.7' }}>
              <li>Room Limit: Private AC Room up to PKR 25,000 / day</li>
              <li>Surgical & ICU Charges: 100% covered within policy ceiling</li>
              <li>Pre & Post Hospitalization: 30 days medicine & investigations</li>
              <li>Network Hospitals: Doctors Hospital, Shaukat Khanum, Hameed Latif</li>
            </ul>
          </div>

          <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '16px', padding: '20px', boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ShieldCheck size={18} color="#059669" />
                <strong style={{ fontSize: '15px', color: '#0f172a', fontWeight: 700 }}>Group Term Life & Disability Cover</strong>
              </div>
              <span className="hrBadge success" style={{ fontSize: '10px' }}>Active Policy</span>
            </div>
            <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '12px', color: '#334155', lineHeight: '1.7' }}>
              <li>Natural Life Cover: 36 Months gross salary (up to PKR 5,000,000)</li>
              <li>Accidental Death & Dismemberment: 2x basic cover</li>
              <li>Permanent Total Disability: Lump sum settlement benefit</li>
              <li>Repatriation / Funeral Grant: PKR 100,000 immediate assistance</li>
            </ul>
          </div>
        </div>
      </div>

      {/* MODAL: SUBMIT TAX PROOF */}
      {showDeclareModal && (
        <div className="hrModalOverlay" onClick={() => setShowDeclareModal(false)}>
          <div className="hrModalContent" onClick={e => e.stopPropagation()}>
            <form onSubmit={handleDeclareSubmit}>
              <div className="hrModalHeader">
                <h3>Submit Tax-Saving Investment Proof</h3>
                <button type="button" onClick={() => setShowDeclareModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                  <X size={18} />
                </button>
              </div>

              <div className="hrModalBody">
                <div className="hrFormGroup">
                  <label>Tax Rebate Category *</label>
                  <select value={category} onChange={e => setCategory(e.target.value as any)}>
                    <option value="Charity / Donation">Charity / Donation to Approved NPOs (Sec 61)</option>
                    <option value="Voluntary PF">Voluntary Pension Scheme / VPS (Sec 63)</option>
                    <option value="Educational Proof">Children School / College Fee Proof (Sec 60D)</option>
                    <option value="Life Insurance Premium">Life Insurance Premium Certificate</option>
                  </select>
                </div>

                <div className="hrFormGroup">
                  <label>Declared Investment / Donation Amount (PKR) *</label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={amount}
                    onChange={e => setAmount(e.target.value)}
                    required
                  />
                </div>

                <div className="hrFormGroup">
                  <label>Upload Payment Receipt / Official Certificate (PDF/JPG) *</label>
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,application/pdf,image/jpeg"
                    onChange={e => setProofFile(e.target.files?.[0] ?? null)}
                    required
                    disabled={uploading}
                  />
                  <small style={{ color: '#64748b' }}>PDF or JPG, up to 10 MB. Must show official NTN / registration number of receiving entity.</small>
                  {proofFile && <small style={{ color: '#334155' }}>Selected: {proofFile.name} ({Math.ceil(proofFile.size / 1024)} KB)</small>}
                </div>
              </div>

              <div className="hrModalFooter">
                <button type="button" className="button secondary" disabled={uploading} onClick={() => { setShowDeclareModal(false); setProofFile(null); }}>
                  Cancel
                </button>
                <button type="submit" className="button primary" disabled={uploading}>
                  {uploading ? 'Uploading proof…' : 'Submit to HR'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
