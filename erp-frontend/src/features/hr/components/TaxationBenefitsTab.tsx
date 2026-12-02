import React, { useEffect, useState } from 'react';
import { Plus, X, Download } from 'lucide-react';
import { PAKISTAN_TAX_SLABS, TaxDeclaration } from '../hrService';
import { api, apiBlob } from '../../../services/api';
import {
  HrPageHeader,
  HrMetricStrip,
  HrSubNav,
  HrEmptyState,
} from './HrUiPrimitives';

interface Props {
  currentRole: string;
  notify: (msg: string) => void;
  currentUserId?: string;
  workspaceControls?: React.ReactNode;
}

export const TaxationBenefitsTab: React.FC<Props> = ({
  currentRole,
  notify,
  workspaceControls,
}) => {
  const isEmployeeOnly = currentRole === 'EMPLOYEE';
  const [activeTab, setActiveTab] = useState<'declarations' | 'slabs' | 'benefits'>('declarations');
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
      .then((items) => {
        if (active) setDeclarations(items);
      })
      .catch((error) => {
        if (active) notify(error instanceof Error ? `Tax declarations could not be loaded: ${error.message}` : 'Tax declarations could not be loaded');
      })
      .finally(() => {
        if (active) setLoadingDeclarations(false);
      });
    return () => {
      active = false;
    };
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
      setDeclarations((current) => [saved, ...current]);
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
      setDeclarations((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      notify(`Tax declaration ${status.toLowerCase()}.`);
    } catch (error) {
      notify(error instanceof Error ? `Tax declaration could not be reviewed: ${error.message}` : 'Tax declaration could not be reviewed');
    } finally {
      setReviewingId(null);
    }
  };

  const verifiedTotal = declarations.reduce((sum, d) => sum + (d.verifiedAmount || 0), 0);
  const pendingCount = declarations.filter((d) => d.status === 'Pending').length;

  return (
    <>
      <HrPageHeader
        eyebrow="Taxation & Benefits"
        title="Taxes &amp; Health Insurance"
        subtitle="FBR Income Tax withholding brackets, investment rebate proofs, and corporate insurance benefits."
        actions={
          <button type="button" className="hrBtnPrimary" onClick={() => setShowDeclareModal(true)}>
            <Plus size={14} /> Submit Tax Relief Proof
          </button>
        }
        workspaceControls={workspaceControls}
      />

      <HrMetricStrip
        items={[
          { label: 'Active Tax Year', value: 'FY 2026-27', hint: 'Pakistan Finance Act progressive slabs', tone: 'primary' },
          { label: 'Submitted Rebate Proofs', value: declarations.length, hint: `${pendingCount} pending HR audit`, tone: pendingCount > 0 ? 'warning' : 'neutral' },
          { label: 'Verified Exemption Relief', value: `PKR ${verifiedTotal.toLocaleString()}`, hint: 'Eligible for Sec 60/61/63 tax credit', tone: 'success' },
          { label: 'Medical Coverage Tier', value: 'PKR 1,500,000', hint: 'Jubilee Life Inpatient & Family Policy', tone: 'neutral' },
        ]}
      />

      <HrSubNav
        tabs={[
          { id: 'declarations', label: 'Tax Declarations & Proofs', count: declarations.length },
          { id: 'slabs', label: 'FBR Tax Brackets', count: PAKISTAN_TAX_SLABS.length },
          { id: 'benefits', label: 'Medical & Life Insurance' },
        ]}
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as typeof activeTab)}
      />

      {activeTab === 'declarations' && (
        <section className="hrPanel">
          <div className="hrPanelHead">
            <div className="hrPanelTitleWrap">
              <h3>Tax Rebate Investment Proofs (Sec 60 / 61 / 63)</h3>
              <p>Upload approved charity, education fee, or pension receipts to claim withholding relief.</p>
            </div>
          </div>

          {loadingDeclarations ? (
            <div style={{ padding: 24, textAlign: 'center', color: 'var(--hr-muted)' }}>Loading tax declarations…</div>
          ) : declarations.length === 0 ? (
            <HrEmptyState
              title="No tax rebate proofs submitted"
              description="Submit receipts for eligible donations, tuition, or voluntary pension contributions."
              action={
                <button type="button" className="hrBtnPrimary hrBtnSm" onClick={() => setShowDeclareModal(true)}>
                  Upload Proof
                </button>
              }
            />
          ) : (
            <div className="hrTableWrap">
              <table className="hrDataTable">
                <thead>
                  <tr>
                    {!isEmployeeOnly && <th>Employee</th>}
                    <th>Fiscal Year</th>
                    <th>Rebate Category</th>
                    <th className="num">Declared Amount</th>
                    <th>Document</th>
                    <th className="num">Verified Credit</th>
                    <th>Status</th>
                    {isTaxReviewer && <th>Review</th>}
                  </tr>
                </thead>
                <tbody>
                  {declarations.map((dec) => (
                    <tr key={dec.id}>
                      {!isEmployeeOnly && <td><strong>{dec.employeeName || 'Staff Member'}</strong></td>}
                      <td className="nowrap"><strong>{dec.fiscalYear}</strong></td>
                      <td>{dec.category}</td>
                      <td className="nowrap num"><strong>PKR {dec.declaredAmount.toLocaleString()}</strong></td>
                      <td>
                        <button
                          type="button"
                          className="hrBtnGhost hrBtnSm"
                          style={{ color: 'var(--hr-primary)', padding: 0 }}
                          onClick={() => void downloadProof(dec)}
                        >
                          <Download size={12} /> {dec.proofDocument}
                        </button>
                      </td>
                      <td className="nowrap num">
                        {dec.verifiedAmount > 0 ? (
                          <strong style={{ color: 'var(--hr-success)' }}>PKR {dec.verifiedAmount.toLocaleString()}</strong>
                        ) : (
                          <span style={{ color: 'var(--hr-muted)' }}>Pending</span>
                        )}
                      </td>
                      <td className="nowrap">
                        <span className={`hrBadge ${dec.status === 'Verified' ? 'success' : dec.status === 'Rejected' ? 'danger' : 'warning'}`}>
                          {dec.status}
                        </span>
                      </td>
                      {isTaxReviewer && (
                        <td className="nowrap">
                          {dec.status === 'Pending' ? (
                            <div style={{ display: 'flex', gap: 6 }}>
                              <button
                                type="button"
                                className="hrBtnPrimary hrBtnSm"
                                disabled={reviewingId === dec.id}
                                onClick={() => void reviewDeclaration(dec, 'Verified')}
                              >
                                Verify
                              </button>
                              <button
                                type="button"
                                className="hrBtnDanger hrBtnSm"
                                disabled={reviewingId === dec.id}
                                onClick={() => void reviewDeclaration(dec, 'Rejected')}
                              >
                                Reject
                              </button>
                            </div>
                          ) : (
                            <span style={{ fontSize: 12, color: 'var(--hr-muted)' }}>{dec.verificationNote || 'Reviewed'}</span>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {activeTab === 'slabs' && (
        <section className="hrPanel">
          <div className="hrPanelHead">
            <div className="hrPanelTitleWrap">
              <h3>Pakistan FBR Progressive Salary Tax Slabs (FY 2026–27)</h3>
              <p>Annualized taxable income brackets applied automatically during monthly payroll calculation.</p>
            </div>
          </div>
          <div className="hrTableWrap">
            <table className="hrDataTable">
              <thead>
                <tr>
                  <th>Annual Taxable Income Range</th>
                  <th className="num">Fixed Tax (PKR)</th>
                  <th>Marginal Rate Over Threshold</th>
                </tr>
              </thead>
              <tbody>
                {PAKISTAN_TAX_SLABS.map((slab) => (
                  <tr key={slab.id}>
                    <td><strong>{slab.description}</strong></td>
                    <td className="nowrap num">PKR {slab.fixedTax.toLocaleString()}</td>
                    <td className="nowrap"><span className="hrBadge info">{slab.percentage}%</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {activeTab === 'benefits' && (
        <div className="hrSplitEqual">
          <section className="hrPanel">
            <div className="hrPanelHead">
              <div className="hrPanelTitleWrap">
                <h3>Hospitalization &amp; Major Medical Coverage</h3>
                <p>Underwritten by Jubilee Life Insurance for permanent employees and immediate dependents.</p>
              </div>
              <span className="hrBadge info">Jubilee Life</span>
            </div>
            <div className="hrPanelBody">
              <div className="hrKvGrid" style={{ gridTemplateColumns: '1fr' }}>
                <div className="hrKvItem">
                  <span>Daily Room &amp; Board Ceiling</span>
                  <strong>Private AC Room up to PKR 25,000 / day</strong>
                </div>
                <div className="hrKvItem">
                  <span>Surgical &amp; ICU Charges</span>
                  <strong>100% covered within annual policy limit</strong>
                </div>
                <div className="hrKvItem">
                  <span>Pre &amp; Post Hospitalization</span>
                  <strong>30 days medication &amp; diagnostics included</strong>
                </div>
                <div className="hrKvItem">
                  <span>Panel Hospitals (Cashless)</span>
                  <strong>Doctors Hospital, Shaukat Khanum, Hameed Latif</strong>
                </div>
              </div>
            </div>
          </section>

          <section className="hrPanel">
            <div className="hrPanelHead">
              <div className="hrPanelTitleWrap">
                <h3>Group Term Life &amp; Disability Policy</h3>
                <p>Statutory death and permanent disability protection policy.</p>
              </div>
              <span className="hrBadge success">Active Policy</span>
            </div>
            <div className="hrPanelBody">
              <div className="hrKvGrid" style={{ gridTemplateColumns: '1fr' }}>
                <div className="hrKvItem">
                  <span>Natural Life Cover</span>
                  <strong>36 Months gross salary (capped at PKR 5,000,000)</strong>
                </div>
                <div className="hrKvItem">
                  <span>Accidental Death &amp; Dismemberment</span>
                  <strong>2x base life cover benefit</strong>
                </div>
                <div className="hrKvItem">
                  <span>Permanent Total Disability</span>
                  <strong>Lump sum statutory settlement</strong>
                </div>
                <div className="hrKvItem">
                  <span>Repatriation / Funeral Grant</span>
                  <strong>PKR 100,000 immediate family assistance</strong>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* MODAL: SUBMIT TAX PROOF */}
      {showDeclareModal && (
        <div className="hrModalOverlay" onClick={() => setShowDeclareModal(false)}>
          <div className="hrModalContent" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleDeclareSubmit}>
              <div className="hrModalHeader">
                <h3>Submit Tax-Saving Investment Proof</h3>
                <button type="button" className="hrBtnIcon" style={{ width: 28, height: 28 }} onClick={() => setShowDeclareModal(false)}>
                  <X size={16} />
                </button>
              </div>

              <div className="hrModalBody">
                <div className="hrFormGroup">
                  <label>Tax Rebate Category *</label>
                  <select value={category} onChange={(e) => setCategory(e.target.value as TaxDeclaration['category'])}>
                    <option value="Charity / Donation">Charity / Donation to Approved NPOs (Sec 61)</option>
                    <option value="Voluntary PF">Voluntary Pension Scheme / VPS (Sec 63)</option>
                    <option value="Educational Proof">Children School / College Fee Proof (Sec 60D)</option>
                    <option value="Life Insurance Premium">Life Insurance Premium Certificate</option>
                  </select>
                </div>

                <div className="hrFormGroup">
                  <label>Declared Investment / Donation Amount (PKR) *</label>
                  <input type="number" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} required />
                </div>

                <div className="hrFormGroup">
                  <label>Upload Payment Receipt / Official Certificate (PDF/JPG) *</label>
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,application/pdf,image/jpeg"
                    onChange={(e) => setProofFile(e.target.files?.[0] ?? null)}
                    required
                    disabled={uploading}
                  />
                  <small style={{ color: 'var(--hr-muted)' }}>
                    PDF or JPG, up to 10 MB. Must show official NTN / registration of receiving entity.
                  </small>
                  {proofFile && (
                    <small style={{ color: 'var(--hr-ink)' }}>
                      Selected: {proofFile.name} ({Math.ceil(proofFile.size / 1024)} KB)
                    </small>
                  )}
                </div>
              </div>

              <div className="hrModalFooter">
                <button type="button" className="hrBtnSecondary" disabled={uploading} onClick={() => { setShowDeclareModal(false); setProofFile(null); }}>
                  Cancel
                </button>
                <button type="submit" className="hrBtnPrimary" disabled={uploading}>
                  {uploading ? 'Uploading proof…' : 'Submit to HR'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
