import React, { useState, useEffect, useMemo } from 'react';
import {
  Shield,
  FileText,
  Search,
  Printer,
  Download,
  Edit3,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Building2,
  Users,
  Eye,
  Lock,
  Camera,
  Mail,
  Send,
  HelpCircle,
  Save,
  X,
  Award,
  Calendar,
  AlertOctagon,
  Scale
} from 'lucide-react';
import { CompanyPolicyDoc, hrService } from '../hrService';
import { api } from '../../../services/api';

import type { HrPersona } from '../HRWorkspace';

interface Props {
  currentRole?: string;
  onRefresh?: () => void;
  notify: (msg: string) => void;
  switchTab?: (tabKey: string) => void;
  setPersona?: (persona: HrPersona) => void;
  isSuperAdminUser?: boolean;
}

export const CompanyPoliciesTab: React.FC<Props> = ({
  currentRole,
  notify,
  switchTab,
  setPersona,
  isSuperAdminUser
}) => {
  const isHR = ['HR_OFFICER', 'HR_MANAGER', 'ADMIN', 'CEO', 'CFO', 'FINANCE_HEAD', 'SUPERADMIN'].includes(currentRole || '');

  const [policy, setPolicy] = useState<CompanyPolicyDoc>(() => hrService.getCompanyPolicy());
  const [, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showDetailedRules, setShowDetailedRules] = useState(false);

  // Edit Mode (HR Only)
  const [editModal, setEditModal] = useState(false);
  const [editForm, setEditForm] = useState<CompanyPolicyDoc>(policy);
  const [saving, setSaving] = useState(false);

  // Load from backend on mount
  useEffect(() => {
    let isMounted = true;
    const fetchPolicy = async () => {
      try {
        setLoading(true);
        const res = await api<{ policy: CompanyPolicyDoc }>('/api/hr/policies');
        if (isMounted && res && res.policy) {
          setPolicy(res.policy);
          hrService.saveCompanyPolicy(res.policy);
        }
      } catch {
        // Fall back to local storage policy
        if (isMounted) {
          setPolicy(hrService.getCompanyPolicy());
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    };
    fetchPolicy();
    return () => {
      isMounted = false;
    };
  }, []);

  const handleSavePolicy = async () => {
    try {
      setSaving(true);
      const res = await api<{ ok: boolean; policy: CompanyPolicyDoc }>('/api/hr/policies', {
        method: 'PUT',
        body: JSON.stringify(editForm)
      });
      const saved = res.policy || editForm;
      setPolicy(saved);
      hrService.saveCompanyPolicy(saved);
      setEditModal(false);
      notify('Company Policy updated and published successfully.');
    } catch (err) {
      // Local fallback save
      setPolicy(editForm);
      hrService.saveCompanyPolicy(editForm);
      setEditModal(false);
      notify('Policy saved locally. (Backend sync pending)');
    } finally {
      setSaving(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleDownload = () => {
    const textContent = `
================================================================================
AL-RAHIM GROUP OF COMPANIES (ARG)
${policy.title}
================================================================================
Document No:      ${policy.docCode}
Issued By:        ${policy.issuedBy}
Applicable To:    ${policy.applicableTo}
Effective Date:   ${policy.effectiveDate}
Review Date:      ${policy.reviewDate}
Status:           ${policy.status} (v${policy.version})
================================================================================

1. PURPOSE / POLICY STATEMENT
${policy.purpose}

2. CORE RULES & RESPONSIBILITIES
${policy.coreRules.map(r => `${r.id}. ${r.title}: ${r.description}`).join('\n\n')}

ADDITIONAL RESPONSIBILITIES:
- Mentors: ${policy.additionalResponsibilities.mentors}
- Interns (Mentees): ${policy.additionalResponsibilities.interns}
- HR and Management: ${policy.additionalResponsibilities.hrManagement}

3. INTERNSHIP PERFORMANCE EVALUATION
${policy.evaluation}

4. ZERO-TOLERANCE POLICY – ANTI-DISCRIMINATION, ANTI-BULLYING & ANTI-HARASSMENT
${policy.zeroTolerance.statement}

Prohibited Conduct:
${policy.zeroTolerance.prohibitions.map(p => `• ${p}`).join('\n')}

Confidential Reporting Mechanism:
${policy.zeroTolerance.confidentialReporting}

5. VIOLATION & DISCIPLINARY MEASURES
${policy.disciplinaryMeasures.statement}

Disciplinary Actions:
${policy.disciplinaryMeasures.actions.map(a => `• ${a}`).join('\n')}
Note: ${policy.disciplinaryMeasures.approvalNote}

6. PROGRAMME DURATION
- Mentorship Programme: ${policy.programmeDuration.mentorship}
- Internship Programme: ${policy.programmeDuration.internship}
Commencement: ${policy.programmeDuration.commencement}

7. RIGHT OF TERMINATION
${policy.rightOfTermination}

8. CCTV SURVEILLANCE AND OFFICE SECURITY
${policy.cctvSurveillance}

================================================================================
OFFICIAL CONTACT INFORMATION:
Department:       ${policy.contactInfo.department}
Email:            ${policy.contactInfo.email}
Complaint Portal: ${policy.contactInfo.complaintPortal}
Head Office:      ${policy.contactInfo.headOffice}
================================================================================
    `.trim();

    const blob = new Blob([textContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ARG_Policy_Doc_002_Office_Conduct_${new Date().toISOString().split('T')[0]}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    notify('Official Policy Document downloaded.');
  };

  // Filter core rules based on search
  const filteredRules = useMemo(() => {
    if (!searchQuery.trim()) return policy.coreRules;
    const q = searchQuery.toLowerCase();
    return policy.coreRules.filter(
      r => r.title.toLowerCase().includes(q) || r.description.toLowerCase().includes(q)
    );
  }, [policy.coreRules, searchQuery]);

  // 6 Core Brief Cards (matching Screenshot 3 "One Page Company Policy Brief: Key Workplace Policies")
  const briefCards = useMemo(() => [
    {
      id: 'attendance-leave',
      title: 'Attendance and Leave Policy',
      icon: Calendar,
      bullets: [
        'Official working hours are 10:00 AM – 07:00 PM with mandatory daily biometric check-in and check-out.',
        'Employees receive annual, casual, and medical paid leave days; leave requests must be submitted through the HR portal.'
      ]
    },
    {
      id: 'diversity-inclusion',
      title: 'Diversity & Inclusion Policy',
      icon: Users,
      bullets: [
        'Equal opportunities and objective KPI evaluation for all qualified employees, interns, and mentees.',
        'Foster mutual respect, inclusion, and workplace dignity with zero tolerance for discrimination or harassment.'
      ]
    },
    {
      id: 'workplace-conduct',
      title: 'Workplace Conduct Policy',
      icon: Shield,
      bullets: [
        'Maintain professionalism, formal dress code, and respect across all company premises at all times.',
        'Follow ethics, confidentiality, and company guidelines; refrain from office gossip or unauthorized mobile phone use.'
      ]
    },
    {
      id: 'insurance-benefits',
      title: 'Insurance & Benefits Policy',
      icon: CheckCircle2,
      bullets: [
        'Comprehensive medical, accidental coverage, and statutory social security benefits for eligible employees.',
        'Interest-free salary advance facility and optional dependent healthcare plans available company-wide.'
      ]
    },
    {
      id: 'grievance-policy',
      title: 'Grievance Policy',
      icon: FileText,
      bullets: [
        `Report workplace concerns, bullying, or misconduct confidentially through official HR channels (${policy.contactInfo.email}).`,
        'Fair, impartial investigations ensure timely issue resolution with strict non-retaliation protection.'
      ]
    },
    {
      id: 'roles-responsibility',
      title: 'Roles and Responsibility',
      icon: Award,
      bullets: [
        'Support recruitment, structured mentorship, performance evaluation, and active employee engagement.',
        'Ensure full compliance with organizational HR policies, IT cybersecurity, and 24/7 CCTV premises security.'
      ]
    }
  ], [policy.contactInfo.email]);

  const filteredBriefCards = useMemo(() => {
    if (!searchQuery.trim()) return briefCards;
    const q = searchQuery.toLowerCase();
    return briefCards.filter(
      c => c.title.toLowerCase().includes(q) || c.bullets.some(b => b.toLowerCase().includes(q))
    );
  }, [briefCards, searchQuery]);

  return (
    <div className="policyBriefCanvas">
      {/* 1. UNIFIED ONE-PAGE BRIEF HEADER (Matching Screenshot 3 — No stacked dark/white bars!) */}
      <div className="policyBriefHeader">
        <div className="policyBriefHeaderLeft">
          {/* Company Logo & Doc Badge Row */}
          <div className="policyBriefBrandRow">
            <span className="policyBriefLogoCircle">
              <span className="policyBriefLogoInner" />
            </span>
            <span className="policyBriefCompanyName">Al-Rahim Group (ARG)</span>
            <span className="policyBriefDocPill">
              {policy.docCode} &middot; v{policy.version}
            </span>
          </div>

          <h1 className="policyBriefTitle">
            One Page Company Policy Brief:
            <br />
            Key Workplace Policies
          </h1>

          <p className="policyBriefSubtitle">
            Essential company guidelines covering attendance, conduct, benefits, compliance, and employee responsibilities.
          </p>

          {/* Compact Utility Actions */}
          <div className="policyBriefActions">
            {isHR && (
              <button
                type="button"
                className="policyBriefBtn primary"
                onClick={() => {
                  setEditForm(policy);
                  setEditModal(true);
                }}
              >
                <Edit3 size={14} /> Edit Policy
              </button>
            )}
            <button type="button" className="policyBriefBtn" onClick={handlePrint}>
              <Printer size={14} /> Print Brief
            </button>
            <button type="button" className="policyBriefBtn" onClick={handleDownload}>
              <Download size={14} /> Download Policy
            </button>
            {switchTab && (
              <button
                type="button"
                className="policyBriefBtn"
                onClick={() => switchTab('ess')}
              >
                <Send size={14} /> HR Helpdesk
              </button>
            )}
            {isSuperAdminUser && setPersona && (
              <select
                value={currentRole}
                onChange={e => {
                  setPersona(e.target.value as HrPersona);
                  notify(`Switched preview view to ${e.target.value}`);
                }}
                className="policyBriefPersonaSelect"
                aria-label="Preview view as role"
              >
                <option value="SUPERADMIN">View as: Admin</option>
                <option value="EMPLOYEE">View as: Employee</option>
                <option value="HR_OFFICER">View as: HR Officer</option>
                <option value="DEPT_HEAD">View as: Dept Head</option>
                <option value="FINANCE">View as: CFO</option>
                <option value="CEO">View as: CEO</option>
              </select>
            )}
          </div>
        </div>

        {/* Right Angled Overlapping Photo Collage (ARG Warm Ivory/Gold & Slate Theme) */}
        <div className="policyBriefCollage" aria-hidden="true">
          {/* Top tilted photo card: Team Collaboration Meeting */}
          <div className="policyBriefPhotoCard photoTop">
            <svg viewBox="0 0 240 140" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
              <defs>
                <linearGradient id="officeRoom" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#f5f1e5" />
                  <stop offset="100%" stopColor="#e5dec9" />
                </linearGradient>
              </defs>
              <rect width="240" height="140" fill="url(#officeRoom)" />
              {/* Window panels */}
              <rect x="14" y="12" width="65" height="65" rx="4" fill="#ffffff" stroke="#d8ceb3" strokeWidth="1.5" />
              <rect x="88" y="12" width="65" height="65" rx="4" fill="#ffffff" stroke="#d8ceb3" strokeWidth="1.5" />
              <rect x="165" y="14" width="60" height="58" rx="4" fill="#152b43" />
              <rect x="172" y="22" width="46" height="6" rx="2" fill="#e4ca83" />
              <rect x="172" y="34" width="34" height="4" rx="2" fill="#94a3b8" />
              <rect x="172" y="43" width="40" height="4" rx="2" fill="#94a3b8" />
              {/* Team members around meeting table */}
              <circle cx="52" cy="66" r="11" fill="#334155" />
              <path d="M34 106 C34 84 70 84 70 106 Z" fill="#475569" />
              <circle cx="96" cy="60" r="12" fill="#152b43" />
              <path d="M76 106 C76 82 116 82 116 106 Z" fill="#b18a4a" />
              <circle cx="140" cy="64" r="11" fill="#1e293b" />
              <path d="M122 106 C122 84 158 84 158 106 Z" fill="#334155" />
              <circle cx="184" cy="70" r="11" fill="#475569" />
              <path d="M166 108 C166 86 202 86 202 108 Z" fill="#64748b" />
              {/* Conference table */}
              <rect x="20" y="102" width="200" height="38" rx="6" fill="#ffffff" stroke="#d8ceb3" strokeWidth="2" />
              <rect x="75" y="92" width="26" height="16" rx="2" fill="#152b43" />
              <rect x="135" y="94" width="22" height="14" rx="2" fill="#c99e39" />
            </svg>
          </div>

          {/* Bottom tilted photo card: ARG Corporate Headquarters Building */}
          <div className="policyBriefPhotoCard photoBottom">
            <svg viewBox="0 0 240 140" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
              <defs>
                <linearGradient id="skyBlue" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#eaf6fb" />
                  <stop offset="50%" stopColor="#d3e4ec" />
                  <stop offset="100%" stopColor="#94a3b8" />
                </linearGradient>
                <linearGradient id="glassTower" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#152b43" />
                  <stop offset="100%" stopColor="#1e3a5f" />
                </linearGradient>
              </defs>
              <rect width="240" height="140" fill="url(#skyBlue)" />
              {/* Perspective corporate building */}
              <polygon points="35,140 95,14 155,34 175,140" fill="url(#glassTower)" />
              <polygon points="155,34 215,65 225,140 175,140" fill="#0f172a" opacity="0.9" />
              {/* Gold & architectural glass grid lines */}
              <line x1="95" y1="14" x2="75" y2="140" stroke="#e4ca83" strokeWidth="1.5" opacity="0.55" />
              <line x1="115" y1="21" x2="110" y2="140" stroke="#e4ca83" strokeWidth="1.5" opacity="0.55" />
              <line x1="135" y1="28" x2="142" y2="140" stroke="#e4ca83" strokeWidth="1.5" opacity="0.55" />
              <line x1="155" y1="34" x2="175" y2="140" stroke="#f5e7bf" strokeWidth="2" opacity="0.8" />
              <line x1="72" y1="45" x2="195" y2="68" stroke="#cbd5e1" strokeWidth="1.2" opacity="0.45" />
              <line x1="60" y1="75" x2="205" y2="95" stroke="#cbd5e1" strokeWidth="1.2" opacity="0.45" />
              <line x1="48" y1="105" x2="215" y2="120" stroke="#cbd5e1" strokeWidth="1.2" opacity="0.45" />
            </svg>
          </div>
        </div>
      </div>

      {/* 2. METADATA FIELD STRIP (Matching Screenshot 3's exact split-pill boxes) */}
      <div className="policyBriefMetaBar">
        <div className="policyBriefFieldGroup">
          <span className="policyBriefFieldLabel">Human Resource Manager :</span>
          <span className="policyBriefFieldValue">{policy.issuedBy || 'HR Department, Al-Rahim Group'}</span>
        </div>

        <div className="policyBriefFieldGroup">
          <span className="policyBriefFieldLabel">Date :</span>
          <span className="policyBriefFieldValue">{policy.effectiveDate || '01-07-26'}</span>
        </div>

        <div className="policyBriefSearchBox">
          <Search size={14} className="policyBriefSearchIcon" />
          <input
            type="text"
            placeholder="Filter policies or rules..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button type="button" onClick={() => setSearchQuery('')} className="policyBriefClearBtn">
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      {/* 3. 2-COLUMN GRID OF SOFT PERIWINKLE POLICY BRIEF CARDS (Matching Screenshot 3) */}
      <div className="policyBriefGrid">
        {filteredBriefCards.map(card => {
          const IconComponent = card.icon;
          return (
            <article key={card.id} className="policyBriefCard">
              <div className="policyBriefCardIconCol">
                <span className="policyBriefCardIcon">
                  <IconComponent size={22} />
                </span>
              </div>

              <div className="policyBriefCardMain">
                <h3 className="policyBriefCardTitle">{card.title}</h3>
                <div className="policyBriefInnerBox">
                  <ul className="policyBriefBulletList">
                    {card.bullets.map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* 4. EXPANDABLE / FILTERED DETAILED 13 CORE RULES & ZERO-TOLERANCE CLAUSES */}
      <div className="policyBriefExpandWrap">
        <button
          type="button"
          className="policyBriefExpandBtn"
          onClick={() => setShowDetailedRules(v => !v)}
        >
          <Shield size={15} />
          <span>
            {showDetailedRules || searchQuery.trim()
              ? 'Hide Full 13 Detailed Clauses & Zero-Tolerance Annex'
              : `View All ${policy.coreRules.length} Detailed Policy Clauses & Zero-Tolerance Annex`}
          </span>
        </button>
      </div>

      {(showDetailedRules || Boolean(searchQuery.trim())) && (
        <div className="policyBriefGrid" style={{ marginTop: '4px' }}>
          {filteredRules.map(rule => (
            <article key={rule.id} className="policyBriefCard">
              <div className="policyBriefCardIconCol">
                <span className="policyBriefCardIcon numBadge">{rule.id}</span>
              </div>
              <div className="policyBriefCardMain">
                <h3 className="policyBriefCardTitle">{rule.title}</h3>
                <div className="policyBriefInnerBox">
                  <ul className="policyBriefBulletList">
                    <li>{rule.description}</li>
                  </ul>
                </div>
              </div>
            </article>
          ))}

          {/* Zero Tolerance & Disciplinary Summary Card in the same soft-blue card style */}
          <article className="policyBriefCard">
            <div className="policyBriefCardIconCol">
              <span className="policyBriefCardIcon" style={{ color: '#e11d48' }}>
                <AlertOctagon size={22} />
              </span>
            </div>
            <div className="policyBriefCardMain">
              <h3 className="policyBriefCardTitle">Zero-Tolerance & Prohibited Conduct</h3>
              <div className="policyBriefInnerBox">
                <ul className="policyBriefBulletList">
                  {policy.zeroTolerance.prohibitions.slice(0, 3).map((p, idx) => (
                    <li key={idx}>{p}</li>
                  ))}
                </ul>
              </div>
            </div>
          </article>

          {/* CCTV & Official Contact Card in the same soft-blue card style */}
          <article className="policyBriefCard">
            <div className="policyBriefCardIconCol">
              <span className="policyBriefCardIcon">
                <Camera size={22} />
              </span>
            </div>
            <div className="policyBriefCardMain">
              <h3 className="policyBriefCardTitle">CCTV Security & HR Reporting Desk</h3>
              <div className="policyBriefInnerBox">
                <ul className="policyBriefBulletList">
                  <li>{policy.cctvSurveillance}</li>
                  <li>
                    Official HR Contact: <strong>{policy.contactInfo.email}</strong> &middot; {policy.contactInfo.headOffice}
                  </li>
                </ul>
              </div>
            </div>
          </article>
        </div>
      )}

      {/* 10. EDIT POLICY MODAL (HR ONLY) */}
      {editModal && (
        <div className="hrModalOverlay" onClick={() => setEditModal(false)}>
          <div className="hrModalContent" onClick={e => e.stopPropagation()} style={{ maxWidth: '780px' }}>
            <div className="hrModalHeader">
              <div>
                <h3 style={{ margin: 0 }}>Edit Company Policy Document</h3>
                <small style={{ color: '#64748b' }}>
                  Update effective dates, review dates, and institutional policies. Changes persist to ERP database.
                </small>
              </div>
              <button type="button" onClick={() => setEditModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>

            <div className="hrModalBody">
              <div className="hrFormRow">
                <div className="hrFormGroup">
                  <label>Document Title</label>
                  <input
                    type="text"
                    value={editForm.title}
                    onChange={e => setEditForm({ ...editForm, title: e.target.value })}
                  />
                </div>
                <div className="hrFormGroup">
                  <label>Doc Number / Code</label>
                  <input
                    type="text"
                    value={editForm.docCode}
                    onChange={e => setEditForm({ ...editForm, docCode: e.target.value })}
                  />
                </div>
              </div>

              <div className="hrFormRow">
                <div className="hrFormGroup">
                  <label>Effective Date</label>
                  <input
                    type="text"
                    value={editForm.effectiveDate}
                    onChange={e => setEditForm({ ...editForm, effectiveDate: e.target.value })}
                  />
                </div>
                <div className="hrFormGroup">
                  <label>Review Date</label>
                  <input
                    type="text"
                    value={editForm.reviewDate}
                    onChange={e => setEditForm({ ...editForm, reviewDate: e.target.value })}
                  />
                </div>
              </div>

              <div className="hrFormGroup">
                <label>Applicable To</label>
                <input
                  type="text"
                  value={editForm.applicableTo}
                  onChange={e => setEditForm({ ...editForm, applicableTo: e.target.value })}
                />
              </div>

              <div className="hrFormGroup">
                <label>Purpose / Statement</label>
                <textarea
                  value={editForm.purpose}
                  onChange={e => setEditForm({ ...editForm, purpose: e.target.value })}
                  rows={3}
                />
              </div>

              <div className="hrFormGroup">
                <label>Zero-Tolerance Statement</label>
                <textarea
                  value={editForm.zeroTolerance.statement}
                  onChange={e => setEditForm({
                    ...editForm,
                    zeroTolerance: { ...editForm.zeroTolerance, statement: e.target.value }
                  })}
                  rows={3}
                />
              </div>

              <div className="hrFormRow">
                <div className="hrFormGroup">
                  <label>HR Email</label>
                  <input
                    type="email"
                    value={editForm.contactInfo.email}
                    onChange={e => setEditForm({
                      ...editForm,
                      contactInfo: { ...editForm.contactInfo, email: e.target.value }
                    })}
                  />
                </div>
                <div className="hrFormGroup">
                  <label>Head Office Location</label>
                  <input
                    type="text"
                    value={editForm.contactInfo.headOffice}
                    onChange={e => setEditForm({
                      ...editForm,
                      contactInfo: { ...editForm.contactInfo, headOffice: e.target.value }
                    })}
                  />
                </div>
              </div>
            </div>

            <div className="hrModalFooter">
              <button
                type="button"
                className="button secondary"
                onClick={() => setEditModal(false)}
                disabled={saving}
              >
                Cancel
              </button>
              <button
                type="button"
                className="button primary"
                onClick={handleSavePolicy}
                disabled={saving}
                style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                <Save size={15} /> {saving ? 'Saving Changes...' : 'Save & Publish Policy'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
