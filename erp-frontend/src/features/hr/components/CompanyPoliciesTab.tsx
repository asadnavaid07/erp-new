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
  Sparkles,
  Award,
  Calendar,
  AlertOctagon,
  Scale
} from 'lucide-react';
import { CompanyPolicyDoc, hrService } from '../hrService';
import { api } from '../../../services/api';

interface Props {
  currentRole?: string;
  onRefresh?: () => void;
  notify: (msg: string) => void;
  switchTab?: (tabKey: string) => void;
}

export const CompanyPoliciesTab: React.FC<Props> = ({
  currentRole,
  notify,
  switchTab
}) => {
  const isHR = ['HR_OFFICER', 'HR_MANAGER', 'ADMIN', 'CEO', 'CFO', 'FINANCE_HEAD', 'SUPERADMIN'].includes(currentRole || '');

  const [policy, setPolicy] = useState<CompanyPolicyDoc>(() => hrService.getCompanyPolicy());
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSection, setSelectedSection] = useState<'all' | 'rules' | 'evaluation' | 'zeroTolerance' | 'duration' | 'security'>('all');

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

  return (
    <div className="procSection" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* 1. OFFICIAL HERO HEADER CARD */}
      <div className="policyHeroCard">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
              <span className="policyDocBadge">
                <Shield size={13} /> {policy.docCode}
              </span>
              <span style={{ fontSize: '11px', background: 'rgba(255,255,255,0.15)', padding: '3px 10px', borderRadius: '12px', fontWeight: 600 }}>
                {policy.status} · v{policy.version}
              </span>
            </div>
            <h1 style={{ margin: '0 0 8px 0', fontSize: '24px', fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.25 }}>
              {policy.title}
            </h1>
            <p style={{ margin: 0, fontSize: '13px', opacity: 0.9, maxWidth: '820px', lineHeight: 1.5 }}>
              {policy.company} — {policy.issuedBy}
            </p>
          </div>

          {/* Quick Action Tools */}
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {isHR && (
              <button
                type="button"
                className="button primary"
                onClick={() => {
                  setEditForm(policy);
                  setEditModal(true);
                }}
                style={{ background: '#e4bd5c', color: '#11100d', borderColor: '#d4aa4b', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                <Edit3 size={15} /> Edit Policy (HR Desk)
              </button>
            )}

            <button
              type="button"
              className="button secondary"
              onClick={handlePrint}
              style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'rgba(255,255,255,0.12)', color: '#ffffff', borderColor: 'rgba(255,255,255,0.25)' }}
            >
              <Printer size={15} /> Print Official Copy
            </button>

            <button
              type="button"
              className="button secondary"
              onClick={handleDownload}
              style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'rgba(255,255,255,0.12)', color: '#ffffff', borderColor: 'rgba(255,255,255,0.25)' }}
            >
              <Download size={15} /> Download Document
            </button>
          </div>
        </div>

        {/* Official Metadata Grid */}
        <div className="policyMetaGrid">
          <div className="policyMetaItem">
            <small>Applicable To</small>
            <span>All Interns, Mentees & Supervisors</span>
          </div>
          <div className="policyMetaItem">
            <small>Official Working Hours</small>
            <span>10:00 AM – 07:00 PM</span>
          </div>
          <div className="policyMetaItem">
            <small>Effective Date</small>
            <span>{policy.effectiveDate}</span>
          </div>
          <div className="policyMetaItem">
            <small>Scheduled Review Date</small>
            <span>{policy.reviewDate}</span>
          </div>
        </div>
      </div>

      {/* 2. SEARCH & SECTION FILTER TOOLBAR */}
      <div className="procToolbar">
        <div className="procToolbarSearchWrap" style={{ maxWidth: '480px' }}>
          <div className="procSearchInputWrap">
            <Search size={16} />
            <input
              type="text"
              placeholder="Search policy rules, keywords (e.g. gossip, dress code, harassment, CCTV)..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="procSearchInput"
            />
          </div>
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', fontSize: '12px' }}
            >
              Clear
            </button>
          )}
        </div>

        <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', padding: '2px' }}>
          {[
            { id: 'all', label: 'Complete Policy' },
            { id: 'rules', label: '13 Core Rules' },
            { id: 'evaluation', label: 'Evaluation & KPIs' },
            { id: 'zeroTolerance', label: 'Zero-Tolerance Policy' },
            { id: 'duration', label: 'Duration & Termination' },
            { id: 'security', label: 'Security & CCTV' }
          ].map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSelectedSection(tab.id as any)}
              className={`button ${selectedSection === tab.id ? 'primary' : 'secondary'}`}
              style={{
                fontSize: '12px',
                padding: '7px 14px',
                borderRadius: '10px',
                whiteSpace: 'nowrap',
                fontWeight: selectedSection === tab.id ? 700 : 500,
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* 3. SECTION 1: PURPOSE / POLICY STATEMENT */}
      {(selectedSection === 'all' || selectedSection === 'rules') && (
        <div className="policySectionCard">
          <div className="policySectionHead">
            <div className="policySectionNum">1</div>
            <div>
              <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 700 }}>1. Purpose / Policy Statement</h3>
              <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: '#64748b' }}>
                Standard of professional conduct, workplace environment, and institutional integrity
              </p>
            </div>
          </div>
          <div style={{ fontSize: '14px', lineHeight: 1.7, color: 'inherit', padding: '12px 16px', background: 'var(--canvas, #f8fafc)', borderRadius: '8px', borderLeft: '4px solid #123f91' }}>
            {policy.purpose}
          </div>
        </div>
      )}

      {/* 4. SECTION 2: 13 CORE RULES & RESPONSIBILITIES */}
      {(selectedSection === 'all' || selectedSection === 'rules') && (
        <div className="policySectionCard">
          <div className="policySectionHead">
            <div className="policySectionNum">2</div>
            <div style={{ flex: 1 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 700 }}>2. Core Rules & Responsibilities</h3>
                <span style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>
                  Showing {filteredRules.length} of {policy.coreRules.length} Rules
                </span>
              </div>
              <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: '#64748b' }}>
                Mandatory rules applicable to all interns, mentees, trainees, mentors, and supervisors
              </p>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '12px' }}>
            {filteredRules.map(rule => (
              <div key={rule.id} className="policyRuleItem">
                <span className="policyRuleNum">{rule.id}</span>
                <div className="policyRuleText">
                  <b>{rule.title}</b>
                  <p>{rule.description}</p>
                </div>
              </div>
            ))}
          </div>

          {/* Additional Responsibilities Sub-Section */}
          <div style={{ marginTop: '24px', paddingTop: '18px', borderTop: '1px solid #e2e8f0' }}>
            <h4 style={{ margin: '0 0 12px 0', fontSize: '14px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px', color: '#64748b' }}>
              Additional Responsibilities by Role
            </h4>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '12px' }}>
              <div style={{ padding: '14px', borderRadius: '8px', border: '1px solid #e2e8f0', background: 'var(--canvas, #f8fafc)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px', fontWeight: 700, fontSize: '13px', color: '#123f91' }}>
                  <Users size={15} /> Mentors & Supervisors
                </div>
                <p style={{ margin: 0, fontSize: '12px', lineHeight: 1.5, color: '#475569' }}>
                  {policy.additionalResponsibilities.mentors}
                </p>
              </div>

              <div style={{ padding: '14px', borderRadius: '8px', border: '1px solid #e2e8f0', background: 'var(--canvas, #f8fafc)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px', fontWeight: 700, fontSize: '13px', color: '#059669' }}>
                  <Award size={15} /> Interns (Mentees)
                </div>
                <p style={{ margin: 0, fontSize: '12px', lineHeight: 1.5, color: '#475569' }}>
                  {policy.additionalResponsibilities.interns}
                </p>
              </div>

              <div style={{ padding: '14px', borderRadius: '8px', border: '1px solid #e2e8f0', background: 'var(--canvas, #f8fafc)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px', fontWeight: 700, fontSize: '13px', color: '#7c3aed' }}>
                  <Scale size={15} /> HR and Management
                </div>
                <p style={{ margin: 0, fontSize: '12px', lineHeight: 1.5, color: '#475569' }}>
                  {policy.additionalResponsibilities.hrManagement}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5. SECTION 3: INTERNSHIP PERFORMANCE EVALUATION */}
      {(selectedSection === 'all' || selectedSection === 'evaluation') && (
        <div className="policySectionCard">
          <div className="policySectionHead">
            <div className="policySectionNum">3</div>
            <div>
              <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 700 }}>3. Internship Performance Evaluation</h3>
              <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: '#64748b' }}>
                Key Performance Indicators (KPIs) and continuous supervisor monitoring
              </p>
            </div>
          </div>
          <p style={{ fontSize: '14px', lineHeight: 1.6, margin: 0 }}>
            {policy.evaluation}
          </p>
        </div>
      )}

      {/* 6. SECTION 4: ZERO-TOLERANCE POLICY & CONFIDENTIAL REPORTING */}
      {(selectedSection === 'all' || selectedSection === 'zeroTolerance') && (
        <div className="policySectionCard" style={{ borderColor: '#fca5a5' }}>
          <div className="policySectionHead" style={{ borderBottomColor: '#fee2e2' }}>
            <div className="policySectionNum" style={{ background: '#e11d48' }}>4</div>
            <div>
              <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 700, color: '#e11d48' }}>
                4. Zero-Tolerance Policy – Anti-Discrimination, Anti-Bullying & Anti-Harassment
              </h3>
              <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: '#64748b' }}>
                Strict non-negotiable policy protecting dignity, safety, and respect for every individual
              </p>
            </div>
          </div>

          <div className="policyZeroToleranceBox">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px', color: '#be123c', fontWeight: 700, fontSize: '14px' }}>
              <AlertOctagon size={18} /> Zero-Tolerance Statement
            </div>
            <p style={{ margin: '0 0 12px 0', fontSize: '13px', lineHeight: 1.6, color: '#881337' }}>
              {policy.zeroTolerance.statement}
            </p>
            <div style={{ fontWeight: 700, fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.5px', color: '#9f1239', marginBottom: '6px' }}>
              Strictly Prohibited Conduct:
            </div>
            <ul style={{ margin: 0, paddingLeft: '20px', fontSize: '13px', color: '#9f1239', lineHeight: 1.6 }}>
              {policy.zeroTolerance.prohibitions.map((p, idx) => (
                <li key={idx} style={{ marginBottom: '4px' }}>{p}</li>
              ))}
            </ul>
          </div>

          {/* Confidential Reporting Mechanism Callout */}
          <div className="policyComplaintCallout">
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', maxWidth: '780px' }}>
              <Shield size={22} style={{ color: '#059669', flexShrink: 0, marginTop: '2px' }} />
              <div>
                <b style={{ display: 'block', fontSize: '14px', color: '#065f46', marginBottom: '4px' }}>
                  Confidential Reporting Mechanism
                </b>
                <p style={{ margin: 0, fontSize: '13px', color: '#047857', lineHeight: 1.5 }}>
                  {policy.zeroTolerance.confidentialReporting}
                </p>
              </div>
            </div>

            {switchTab && (
              <button
                type="button"
                className="button primary"
                onClick={() => switchTab('ess')}
                style={{ background: '#059669', borderColor: '#047857', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', whiteSpace: 'nowrap' }}
              >
                <Send size={14} /> Open HR Complaint Portal
              </button>
            )}
          </div>
        </div>
      )}

      {/* 7. SECTION 5: VIOLATION & DISCIPLINARY MEASURES */}
      {(selectedSection === 'all' || selectedSection === 'duration') && (
        <div className="policySectionCard">
          <div className="policySectionHead">
            <div className="policySectionNum">5</div>
            <div>
              <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 700 }}>5. Violation & Disciplinary Measures</h3>
              <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: '#64748b' }}>
                Enforcement procedure, corrective actions, and disciplinary escalation
              </p>
            </div>
          </div>

          <p style={{ fontSize: '14px', lineHeight: 1.6, margin: '0 0 14px 0' }}>
            {policy.disciplinaryMeasures.statement}
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px', marginBottom: '14px' }}>
            {policy.disciplinaryMeasures.actions.map((act, idx) => (
              <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 14px', borderRadius: '8px', border: '1px solid #fed7aa', background: 'rgba(254, 243, 199, 0.4)' }}>
                <AlertTriangle size={15} style={{ color: '#d97706', flexShrink: 0 }} />
                <span style={{ fontSize: '13px', fontWeight: 600 }}>{act}</span>
              </div>
            ))}
          </div>

          <p style={{ fontSize: '12px', color: '#64748b', margin: 0, fontStyle: 'italic' }}>
            {policy.disciplinaryMeasures.approvalNote}
          </p>
        </div>
      )}

      {/* 8. SECTIONS 6 & 7: PROGRAMME DURATION & RIGHT OF TERMINATION */}
      {(selectedSection === 'all' || selectedSection === 'duration') && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px' }}>
          <div className="policySectionCard">
            <div className="policySectionHead">
              <div className="policySectionNum">6</div>
              <div>
                <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700 }}>6. Programme Duration</h3>
                <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: '#64748b' }}>Standard formal engagement period</p>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '14px', marginBottom: '12px' }}>
              <div style={{ flex: 1, padding: '12px', borderRadius: '8px', background: 'var(--canvas, #f8fafc)', border: '1px solid #e2e8f0', textAlign: 'center' }}>
                <span style={{ fontSize: '11px', color: '#64748b', textTransform: 'uppercase', display: 'block', fontWeight: 600 }}>Mentorship</span>
                <b style={{ fontSize: '16px', color: '#123f91' }}>{policy.programmeDuration.mentorship}</b>
              </div>
              <div style={{ flex: 1, padding: '12px', borderRadius: '8px', background: 'var(--canvas, #f8fafc)', border: '1px solid #e2e8f0', textAlign: 'center' }}>
                <span style={{ fontSize: '11px', color: '#64748b', textTransform: 'uppercase', display: 'block', fontWeight: 600 }}>Internship</span>
                <b style={{ fontSize: '16px', color: '#059669' }}>{policy.programmeDuration.internship}</b>
              </div>
            </div>
            <p style={{ fontSize: '12px', color: '#64748b', margin: 0 }}>
              {policy.programmeDuration.commencement}
            </p>
          </div>

          <div className="policySectionCard">
            <div className="policySectionHead">
              <div className="policySectionNum">7</div>
              <div>
                <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700 }}>7. Right of Termination</h3>
                <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: '#64748b' }}>Institutional prerogative</p>
              </div>
            </div>
            <p style={{ fontSize: '13px', lineHeight: 1.6, color: 'inherit', margin: 0 }}>
              {policy.rightOfTermination}
            </p>
          </div>
        </div>
      )}

      {/* 9. SECTION 8 & OFFICIAL CONTACT */}
      {(selectedSection === 'all' || selectedSection === 'security') && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px' }}>
          <div className="policySectionCard">
            <div className="policySectionHead">
              <div className="policySectionNum">8</div>
              <div>
                <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700 }}>8. CCTV Surveillance & Office Security</h3>
                <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: '#64748b' }}>Premises protection & safety protocol</p>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
              <Camera size={24} style={{ color: '#123f91', flexShrink: 0, marginTop: '2px' }} />
              <p style={{ margin: 0, fontSize: '13px', lineHeight: 1.6 }}>
                {policy.cctvSurveillance}
              </p>
            </div>
          </div>

          <div className="policySectionCard" style={{ background: 'var(--canvas, #f8fafc)' }}>
            <div className="policySectionHead">
              <Building2 size={20} style={{ color: '#123f91' }} />
              <div>
                <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700 }}>Official Contact Information</h3>
                <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: '#64748b' }}>Al-Rahim Group HR Directorate</p>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '13px' }}>
              <div><b>Issuing Body:</b> {policy.contactInfo.department}</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Mail size={14} style={{ color: '#64748b' }} />
                <span><b>Email:</b> <a href={`mailto:${policy.contactInfo.email}`} style={{ color: '#123f91' }}>{policy.contactInfo.email}</a></span>
              </div>
              <div><b>Head Office:</b> {policy.contactInfo.headOffice}</div>
              <div><b>Reporting Channel:</b> {policy.contactInfo.complaintPortal}</div>
            </div>
          </div>
        </div>
      )}

      {/* 10. EDIT POLICY MODAL (HR ONLY) */}
      {editModal && (
        <div className="modalShade" onClick={() => setEditModal(false)}>
          <div className="hrModal" onClick={e => e.stopPropagation()} style={{ maxWidth: '780px', width: '92%', maxHeight: '90vh', overflowY: 'auto' }}>
            <div className="hrModalHead">
              <div>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 700 }}>Edit Company Policy Document</h3>
                <p style={{ margin: '3px 0 0 0', fontSize: '12px', color: '#64748b' }}>
                  Update effective dates, review dates, and institutional policies. Changes persist to ERP database.
                </p>
              </div>
              <button type="button" className="hrModalClose" onClick={() => setEditModal(false)}>
                <X size={16} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginTop: '14px' }}>
              <div className="hrFormRow">
                <div>
                  <label style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Document Title</label>
                  <input
                    type="text"
                    value={editForm.title}
                    onChange={e => setEditForm({ ...editForm, title: e.target.value })}
                    className="procSearchInput"
                    style={{ marginTop: '4px' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Doc Number / Code</label>
                  <input
                    type="text"
                    value={editForm.docCode}
                    onChange={e => setEditForm({ ...editForm, docCode: e.target.value })}
                    className="procSearchInput"
                    style={{ marginTop: '4px' }}
                  />
                </div>
              </div>

              <div className="hrFormRow">
                <div>
                  <label style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Effective Date</label>
                  <input
                    type="text"
                    value={editForm.effectiveDate}
                    onChange={e => setEditForm({ ...editForm, effectiveDate: e.target.value })}
                    className="procSearchInput"
                    style={{ marginTop: '4px' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Review Date</label>
                  <input
                    type="text"
                    value={editForm.reviewDate}
                    onChange={e => setEditForm({ ...editForm, reviewDate: e.target.value })}
                    className="procSearchInput"
                    style={{ marginTop: '4px' }}
                  />
                </div>
              </div>

              <div>
                <label style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Applicable To</label>
                <input
                  type="text"
                  value={editForm.applicableTo}
                  onChange={e => setEditForm({ ...editForm, applicableTo: e.target.value })}
                  className="procSearchInput"
                  style={{ marginTop: '4px' }}
                />
              </div>

              <div>
                <label style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Purpose / Statement</label>
                <textarea
                  value={editForm.purpose}
                  onChange={e => setEditForm({ ...editForm, purpose: e.target.value })}
                  rows={3}
                  className="procSearchInput"
                  style={{ marginTop: '4px', resize: 'vertical' }}
                />
              </div>

              <div>
                <label style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Zero-Tolerance Statement</label>
                <textarea
                  value={editForm.zeroTolerance.statement}
                  onChange={e => setEditForm({
                    ...editForm,
                    zeroTolerance: { ...editForm.zeroTolerance, statement: e.target.value }
                  })}
                  rows={3}
                  className="procSearchInput"
                  style={{ marginTop: '4px', resize: 'vertical' }}
                />
              </div>

              <div className="hrFormRow">
                <div>
                  <label style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>HR Email</label>
                  <input
                    type="email"
                    value={editForm.contactInfo.email}
                    onChange={e => setEditForm({
                      ...editForm,
                      contactInfo: { ...editForm.contactInfo, email: e.target.value }
                    })}
                    className="procSearchInput"
                    style={{ marginTop: '4px' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Head Office Location</label>
                  <input
                    type="text"
                    value={editForm.contactInfo.headOffice}
                    onChange={e => setEditForm({
                      ...editForm,
                      contactInfo: { ...editForm.contactInfo, headOffice: e.target.value }
                    })}
                    className="procSearchInput"
                    style={{ marginTop: '4px' }}
                  />
                </div>
              </div>
            </div>

            <div className="hrModalFooter" style={{ marginTop: '20px', display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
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
