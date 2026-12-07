import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  Printer,
  Download,
  Edit3,
  Save,
  X,
  MessageSquare,
} from 'lucide-react';
import { CompanyPolicyDoc, hrService } from '../hrService';
import { api } from '../../../services/api';
import type { HrPersona } from '../HRWorkspace';
import { HrPageHeader, HrEmptyState } from './HrUiPrimitives';
import { OFFICIAL_COMPANY_NAME, openOfficialHtmlPrintWindow } from '../../../components/OfficialLetterhead';

interface Props {
  currentRole?: string;
  onRefresh?: () => void;
  notify: (msg: string) => void;
  switchTab?: (tabKey: string) => void;
  setPersona?: (persona: HrPersona) => void;
  isSuperAdminUser?: boolean;
  workspaceControls?: React.ReactNode;
}

type PolicySectionKey =
  | 'all'
  | 'overview'
  | 'attendance'
  | 'conduct'
  | 'security'
  | 'grievance'
  | 'governance';

const cleanPolicyText = (raw: string | undefined): string => {
  if (!raw) return '';
  return raw
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/^#+\s*/gm, '')
    .trim();
};

export const CompanyPoliciesTab: React.FC<Props> = ({
  currentRole,
  notify,
  switchTab,
  workspaceControls,
}) => {
  const isHR = ['HR_OFFICER', 'HR_MANAGER', 'ADMIN', 'CEO', 'CFO', 'FINANCE_HEAD', 'SUPERADMIN'].includes(
    currentRole || ''
  );

  const [policy, setPolicy] = useState<CompanyPolicyDoc>(() => hrService.getCompanyPolicy());
  const [loading, setLoading] = useState(false);
  const [activeCategory, setActiveCategory] = useState<PolicySectionKey>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Edit Mode (HR Only)
  const [editModal, setEditModal] = useState(false);
  const [editForm, setEditForm] = useState<CompanyPolicyDoc>(policy);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let isMounted = true;
    const fetchPolicy = async () => {
      try {
        setLoading(true);
        const res = await api<{ policy: CompanyPolicyDoc }>('/api/hr/policies');
        if (isMounted && res && res.policy) {
          setPolicy(res.policy);
          setEditForm(res.policy);
          hrService.saveCompanyPolicy(res.policy);
        }
      } catch {
        if (isMounted) {
          const fallback = hrService.getCompanyPolicy();
          setPolicy(fallback);
          setEditForm(fallback);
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
        body: JSON.stringify(editForm),
      });
      const saved = res.policy || editForm;
      setPolicy(saved);
      hrService.saveCompanyPolicy(saved);
      setEditModal(false);
      notify('Company Policy updated and published successfully.');
    } catch {
      setPolicy(editForm);
      hrService.saveCompanyPolicy(editForm);
      setEditModal(false);
      notify('Policy saved locally. (Backend sync pending)');
    } finally {
      setSaving(false);
    }
  };

  const handlePrint = () => {
    const sectionsHtml = [
      `<div style="margin-bottom:14px;">
        <h3 style="margin:0 0 6px;font-size:13px;color:#1b5fb2;text-transform:uppercase;">1. Purpose &amp; Scope</h3>
        <p style="margin:0 0 6px;font-size:11.5px;line-height:1.55;">${cleanPolicyText(policy.purpose)}</p>
        <div style="font-size:11px;color:#475569;"><strong>Applicable To:</strong> ${cleanPolicyText(policy.applicableTo)} | <strong>Issued By:</strong> ${cleanPolicyText(policy.issuedBy)}</div>
      </div>`,
      `<div style="margin-bottom:14px;">
        <h3 style="margin:0 0 6px;font-size:13px;color:#1b5fb2;text-transform:uppercase;">2. Core Rules &amp; Responsibilities</h3>
        ${policy.coreRules.map((r) => `<p style="margin:4px 0;font-size:11.5px;line-height:1.5;"><strong>${r.id}. ${r.title}:</strong> ${cleanPolicyText(r.description)}</p>`).join('')}
      </div>`,
      `<div style="margin-bottom:14px;">
        <h3 style="margin:0 0 6px;font-size:13px;color:#1b5fb2;text-transform:uppercase;">3. Zero-Tolerance &amp; Governance</h3>
        <p style="margin:0 0 6px;font-size:11.5px;line-height:1.5;">${cleanPolicyText(policy.zeroTolerance.statement)}</p>
        <p style="margin:0;font-size:11.5px;line-height:1.5;"><strong>Disciplinary Policy:</strong> ${cleanPolicyText(policy.disciplinaryMeasures.statement)}</p>
      </div>`,
    ].join('');

    openOfficialHtmlPrintWindow({
      title: `${policy.docCode} - ${policy.title} | ${OFFICIAL_COMPANY_NAME}`,
      documentHeading: cleanPolicyText(policy.title),
      documentSubtitle: `${policy.issuedBy || OFFICIAL_COMPANY_NAME}`,
      documentMetaLines: [
        `<strong>Doc Ref:</strong> ${policy.docCode} (v${policy.version})`,
        `<strong>Effective:</strong> ${policy.effectiveDate}`,
        `<strong>Review Date:</strong> ${policy.reviewDate}`,
      ],
      bodyHtml: sectionsHtml,
      onBlocked: () => notify('Please allow pop-ups to print company policy.'),
    });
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
${policy.coreRules.map((r) => `${r.id}. ${r.title}: ${r.description}`).join('\n\n')}

ADDITIONAL RESPONSIBILITIES:
- Mentors: ${policy.additionalResponsibilities.mentors}
- Interns (Mentees): ${policy.additionalResponsibilities.interns}
- HR and Management: ${policy.additionalResponsibilities.hrManagement}

3. PERFORMANCE EVALUATION
${policy.evaluation}

4. ZERO-TOLERANCE POLICY – ANTI-DISCRIMINATION, ANTI-BULLYING & ANTI-HARASSMENT
${policy.zeroTolerance.statement}

Prohibited Conduct:
${policy.zeroTolerance.prohibitions.map((p) => `• ${p}`).join('\n')}

Confidential Reporting Mechanism:
${policy.zeroTolerance.confidentialReporting}

5. VIOLATION & DISCIPLINARY MEASURES
${policy.disciplinaryMeasures.statement}

Disciplinary Actions:
${policy.disciplinaryMeasures.actions.map((a) => `• ${a}`).join('\n')}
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
    link.download = `ARG_Company_Policy_${policy.docNumber || '002'}_${new Date().toISOString().split('T')[0]}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    notify('Official Policy Document downloaded.');
  };

  // Group real coreRules by topic cleanly
  const groupedRules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch = (text: string) => !q || text.toLowerCase().includes(q);

    const filterRules = (ids: number[], keywordPattern: RegExp) =>
      (policy.coreRules || []).filter((rule) => {
        const belongsToGroup = ids.includes(rule.id) || keywordPattern.test(`${rule.title} ${rule.description}`);
        return belongsToGroup && matchesSearch(`${rule.title} ${rule.description}`);
      });

    const attendanceRules = filterRules([5, 6], /attendance|working hours|punctual|schedule/i);
    const conductRules = filterRules([1, 2, 3, 4, 7, 9], /discipline|gossip|respect|duties|dress|appearance|workstation/i);
    const securityRules = filterRules([8, 10, 11], /resources|confidential|recording|visitor|property/i);
    const grievanceRules = filterRules([12, 13], /complaint|harassment|discrimination|bullying/i);

    const assignedIds = new Set([
      ...attendanceRules.map((r) => r.id),
      ...conductRules.map((r) => r.id),
      ...securityRules.map((r) => r.id),
      ...grievanceRules.map((r) => r.id),
    ]);
    const otherRules = (policy.coreRules || []).filter(
      (r) => !assignedIds.has(r.id) && matchesSearch(`${r.title} ${r.description}`)
    );

    return {
      attendanceRules,
      conductRules: [...conductRules, ...otherRules],
      securityRules,
      grievanceRules,
      overviewMatches: matchesSearch(`${policy.purpose} ${policy.applicableTo} ${policy.issuedBy}`),
      securityMatches: securityRules.length > 0 || matchesSearch(policy.cctvSurveillance || ''),
      grievanceMatches:
        grievanceRules.length > 0 ||
        matchesSearch(`${policy.zeroTolerance?.statement} ${policy.zeroTolerance?.confidentialReporting}`),
      governanceMatches: matchesSearch(
        `${policy.evaluation} ${policy.additionalResponsibilities?.mentors} ${policy.additionalResponsibilities?.interns} ${policy.disciplinaryMeasures?.statement} ${policy.rightOfTermination}`
      ),
    };
  }, [policy, searchQuery]);

  const categories: { id: PolicySectionKey; label: string; visible: boolean }[] = [
    { id: 'all', label: 'All Policy Sections', visible: true },
    { id: 'overview', label: 'Purpose & Scope', visible: groupedRules.overviewMatches },
    { id: 'attendance', label: 'Attendance & Working Hours', visible: groupedRules.attendanceRules.length > 0 },
    { id: 'conduct', label: 'Conduct, Hierarchy & Dress Code', visible: groupedRules.conductRules.length > 0 },
    { id: 'security', label: 'Confidentiality, IT & Security', visible: groupedRules.securityMatches },
    { id: 'grievance', label: 'Anti-Harassment & Grievances', visible: groupedRules.grievanceMatches },
    { id: 'governance', label: 'Responsibilities, Terms & Discipline', visible: groupedRules.governanceMatches },
  ];

  const visibleCategories = categories.filter((c) => c.visible);
  const showSection = (key: Exclude<PolicySectionKey, 'all'>) =>
    activeCategory === 'all' || activeCategory === key;

  const hasAnySearchResults =
    groupedRules.overviewMatches ||
    groupedRules.attendanceRules.length > 0 ||
    groupedRules.conductRules.length > 0 ||
    groupedRules.securityMatches ||
    groupedRules.grievanceMatches ||
    groupedRules.governanceMatches;

  return (
    <>
      <HrPageHeader
        eyebrow={policy.company || 'Corporate Governance'}
        title="Company Policies"
        subtitle="View company policies, workplace guidelines, and employee regulations."
        actions={
          <>
            {switchTab && (
              <button type="button" className="hrBtnSecondary" onClick={() => switchTab('ess')}>
                <MessageSquare size={14} /> Report Concern
              </button>
            )}
            <button type="button" className="hrBtnSecondary" onClick={handleDownload}>
              <Download size={14} /> Download
            </button>
            <button type="button" className="hrBtnSecondary" onClick={handlePrint}>
              <Printer size={14} /> Print
            </button>
            {isHR && (
              <button
                type="button"
                className="hrBtnPrimary"
                onClick={() => {
                  setEditForm(policy);
                  setEditModal(true);
                }}
              >
                <Edit3 size={14} /> Edit Policy
              </button>
            )}
          </>
        }
        workspaceControls={workspaceControls}
      />

      <div className="hrPolicyLayout">
        {/* LEFT NAVIGATION INDEX */}
        <aside className="hrPolicyNav" aria-label="Policy Categories">
          <div className="hrPolicyNavTitle">Policy Categories</div>
          {visibleCategories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              className={`hrPolicyNavBtn ${activeCategory === cat.id ? 'active' : ''}`}
              onClick={() => setActiveCategory(cat.id)}
            >
              <span>{cat.label}</span>
            </button>
          ))}
        </aside>

        {/* RIGHT OFFICIAL POLICY DOCUMENT VIEW */}
        <main className="hrPolicyDocShell">
          <div className="hrPolicyDocBanner">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
              <div style={{ minWidth: 0, flex: '1 1 320px' }}>
                <h2>{cleanPolicyText(policy.title)}</h2>
                <div className="hrPolicyMetaLine" style={{ marginTop: 6 }}>
                  <span>Ref: <strong>{policy.docCode}</strong></span>
                  <span>Version: <strong>{policy.version}</strong></span>
                  <span>Effective: <strong>{policy.effectiveDate}</strong></span>
                  <span>Review Date: <strong>{policy.reviewDate}</strong></span>
                  <span className="hrBadge success">{policy.status}</span>
                </div>
              </div>

              <div className="hrSearchField" style={{ maxWidth: 280 }}>
                <Search size={14} />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search rules or keywords..."
                  aria-label="Search company policy clauses"
                />
              </div>
            </div>
          </div>

          {loading ? (
            <div style={{ padding: 32, textAlign: 'center', color: 'var(--hr-muted)' }}>
              Loading policy handbook…
            </div>
          ) : !hasAnySearchResults ? (
            <HrEmptyState
              title="No matching policy clauses found"
              description={`No sections match "${searchQuery}". Try clearing the search filter.`}
              action={
                <button type="button" className="hrBtnSecondary hrBtnSm" onClick={() => setSearchQuery('')}>
                  Clear Search
                </button>
              }
            />
          ) : (
            <div className="hrPolicySectionsWrap">
              {showSection('overview') && groupedRules.overviewMatches && (
                <section className="hrPolicySectionBlock">
                  <div className="hrPolicySectionHeader">
                    <h3>1. Purpose &amp; Scope</h3>
                    <span className="hrBadge neutral">{policy.issuedBy}</span>
                  </div>
                  <p className="hrPolicyProse">{cleanPolicyText(policy.purpose)}</p>
                  <div className="hrKvGrid" style={{ marginTop: 14 }}>
                    <div className="hrKvItem">
                      <span>Applicable To</span>
                      <strong>{cleanPolicyText(policy.applicableTo)}</strong>
                    </div>
                    <div className="hrKvItem">
                      <span>Issuing Authority</span>
                      <strong>{cleanPolicyText(policy.issuedBy)}</strong>
                    </div>
                  </div>
                </section>
              )}

              {showSection('attendance') && groupedRules.attendanceRules.length > 0 && (
                <section className="hrPolicySectionBlock">
                  <div className="hrPolicySectionHeader">
                    <h3>2. Attendance &amp; Working Hours</h3>
                  </div>
                  <div className="hrPolicyClauseList">
                    {groupedRules.attendanceRules.map((rule) => (
                      <div key={rule.id} className="hrPolicyClauseRow">
                        <span className="hrPolicyClauseNum">{rule.id}</span>
                        <div className="hrPolicyClauseBody">
                          <strong>{cleanPolicyText(rule.title)}</strong>
                          <p>{cleanPolicyText(rule.description)}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {showSection('conduct') && groupedRules.conductRules.length > 0 && (
                <section className="hrPolicySectionBlock">
                  <div className="hrPolicySectionHeader">
                    <h3>3. Workplace Conduct, Hierarchy &amp; Dress Code</h3>
                  </div>
                  <div className="hrPolicyClauseList">
                    {groupedRules.conductRules.map((rule) => (
                      <div key={rule.id} className="hrPolicyClauseRow">
                        <span className="hrPolicyClauseNum">{rule.id}</span>
                        <div className="hrPolicyClauseBody">
                          <strong>{cleanPolicyText(rule.title)}</strong>
                          <p>{cleanPolicyText(rule.description)}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {showSection('security') && groupedRules.securityMatches && (
                <section className="hrPolicySectionBlock">
                  <div className="hrPolicySectionHeader">
                    <h3>4. IT Resources, Confidentiality &amp; Facility Security</h3>
                  </div>
                  <div className="hrPolicyClauseList">
                    {groupedRules.securityRules.map((rule) => (
                      <div key={rule.id} className="hrPolicyClauseRow">
                        <span className="hrPolicyClauseNum">{rule.id}</span>
                        <div className="hrPolicyClauseBody">
                          <strong>{cleanPolicyText(rule.title)}</strong>
                          <p>{cleanPolicyText(rule.description)}</p>
                        </div>
                      </div>
                    ))}
                    {policy.cctvSurveillance && (
                      <div className="hrPolicyClauseRow">
                        <span className="hrPolicyClauseNum">S</span>
                        <div className="hrPolicyClauseBody">
                          <strong>CCTV Surveillance &amp; Office Security</strong>
                          <p>{cleanPolicyText(policy.cctvSurveillance)}</p>
                        </div>
                      </div>
                    )}
                  </div>
                </section>
              )}

              {showSection('grievance') && groupedRules.grievanceMatches && (
                <section className="hrPolicySectionBlock">
                  <div className="hrPolicySectionHeader">
                    <h3>5. Anti-Harassment, Discrimination &amp; Grievance Procedures</h3>
                    {switchTab && (
                      <button type="button" className="hrBtnSecondary hrBtnSm" onClick={() => switchTab('ess')}>
                        Open Confidential HR Portal
                      </button>
                    )}
                  </div>

                  {groupedRules.grievanceRules.length > 0 && (
                    <div className="hrPolicyClauseList" style={{ marginBottom: 12 }}>
                      {groupedRules.grievanceRules.map((rule) => (
                        <div key={rule.id} className="hrPolicyClauseRow">
                          <span className="hrPolicyClauseNum">{rule.id}</span>
                          <div className="hrPolicyClauseBody">
                            <strong>{cleanPolicyText(rule.title)}</strong>
                            <p>{cleanPolicyText(rule.description)}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {policy.zeroTolerance && (
                    <div className="hrPolicyCallout">
                      <strong style={{ display: 'block', marginBottom: 4 }}>Zero-Tolerance Policy</strong>
                      <p style={{ margin: '0 0 8px' }}>{cleanPolicyText(policy.zeroTolerance.statement)}</p>
                      <ul style={{ margin: '0 0 8px', paddingLeft: 18 }}>
                        {policy.zeroTolerance.prohibitions.map((item) => (
                          <li key={item}>{cleanPolicyText(item)}</li>
                        ))}
                      </ul>
                      <p style={{ margin: 0, fontWeight: 600 }}>
                        Reporting Mechanism: {cleanPolicyText(policy.zeroTolerance.confidentialReporting)}
                      </p>
                    </div>
                  )}
                </section>
              )}

              {showSection('governance') && groupedRules.governanceMatches && (
                <section className="hrPolicySectionBlock">
                  <div className="hrPolicySectionHeader">
                    <h3>6. Responsibilities, Evaluation, Discipline &amp; Programme Terms</h3>
                  </div>

                  <div className="hrKvGrid" style={{ marginBottom: 14 }}>
                    <div className="hrKvItem">
                      <span>Mentors &amp; Supervisors</span>
                      <strong>{cleanPolicyText(policy.additionalResponsibilities.mentors)}</strong>
                    </div>
                    <div className="hrKvItem">
                      <span>Interns &amp; Mentees</span>
                      <strong>{cleanPolicyText(policy.additionalResponsibilities.interns)}</strong>
                    </div>
                    <div className="hrKvItem">
                      <span>HR &amp; Management Authority</span>
                      <strong>{cleanPolicyText(policy.additionalResponsibilities.hrManagement)}</strong>
                    </div>
                    <div className="hrKvItem">
                      <span>Performance Evaluation</span>
                      <strong>{cleanPolicyText(policy.evaluation)}</strong>
                    </div>
                  </div>

                  <div className="hrPolicyClauseList">
                    <div className="hrPolicyClauseRow">
                      <span className="hrPolicyClauseNum">D</span>
                      <div className="hrPolicyClauseBody">
                        <strong>Violations &amp; Disciplinary Measures</strong>
                        <p>{cleanPolicyText(policy.disciplinaryMeasures.statement)}</p>
                        <ul style={{ margin: '6px 0 6px', paddingLeft: 18, fontSize: 12.5 }}>
                          {policy.disciplinaryMeasures.actions.map((act) => (
                            <li key={act}>{cleanPolicyText(act)}</li>
                          ))}
                        </ul>
                        <p style={{ color: 'var(--hr-muted)' }}>{cleanPolicyText(policy.disciplinaryMeasures.approvalNote)}</p>
                      </div>
                    </div>

                    <div className="hrPolicyClauseRow">
                      <span className="hrPolicyClauseNum">T</span>
                      <div className="hrPolicyClauseBody">
                        <strong>Programme Duration &amp; Right of Termination</strong>
                        <p>
                          Mentorship: {cleanPolicyText(policy.programmeDuration.mentorship)} · Internship:{' '}
                          {cleanPolicyText(policy.programmeDuration.internship)}.{' '}
                          {cleanPolicyText(policy.programmeDuration.commencement)}
                        </p>
                        <p style={{ marginTop: 6 }}>{cleanPolicyText(policy.rightOfTermination)}</p>
                      </div>
                    </div>

                    <div className="hrPolicyClauseRow">
                      <span className="hrPolicyClauseNum">C</span>
                      <div className="hrPolicyClauseBody">
                        <strong>Official HR Contact Desk</strong>
                        <p>
                          {cleanPolicyText(policy.contactInfo.department)} · Email:{' '}
                          <strong>{policy.contactInfo.email}</strong> · {cleanPolicyText(policy.contactInfo.complaintPortal)} ·{' '}
                          {cleanPolicyText(policy.contactInfo.headOffice)}
                        </p>
                      </div>
                    </div>
                  </div>
                </section>
              )}
            </div>
          )}
        </main>
      </div>

      {/* EDIT POLICY MODAL (HR ONLY) */}
      {editModal && (
        <div className="hrModalOverlay" onClick={() => setEditModal(false)}>
          <div className="hrModalContent" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 760 }}>
            <div className="hrModalHeader">
              <div>
                <h3>Edit Company Policy Document</h3>
                <small style={{ color: 'var(--hr-muted)' }}>
                  Update effective dates, review dates, and institutional policies.
                </small>
              </div>
              <button type="button" className="hrBtnIcon" style={{ width: 28, height: 28 }} onClick={() => setEditModal(false)}>
                <X size={16} />
              </button>
            </div>

            <div className="hrModalBody">
              <div className="hrFormRow">
                <div className="hrFormGroup">
                  <label>Document Title</label>
                  <input
                    type="text"
                    value={editForm.title}
                    onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                  />
                </div>
                <div className="hrFormGroup">
                  <label>Doc Number / Code</label>
                  <input
                    type="text"
                    value={editForm.docCode}
                    onChange={(e) => setEditForm({ ...editForm, docCode: e.target.value })}
                  />
                </div>
              </div>

              <div className="hrFormRow">
                <div className="hrFormGroup">
                  <label>Effective Date</label>
                  <input
                    type="text"
                    value={editForm.effectiveDate}
                    onChange={(e) => setEditForm({ ...editForm, effectiveDate: e.target.value })}
                  />
                </div>
                <div className="hrFormGroup">
                  <label>Review Date</label>
                  <input
                    type="text"
                    value={editForm.reviewDate}
                    onChange={(e) => setEditForm({ ...editForm, reviewDate: e.target.value })}
                  />
                </div>
              </div>

              <div className="hrFormGroup">
                <label>Applicable To</label>
                <input
                  type="text"
                  value={editForm.applicableTo}
                  onChange={(e) => setEditForm({ ...editForm, applicableTo: e.target.value })}
                />
              </div>

              <div className="hrFormGroup">
                <label>Purpose / Statement</label>
                <textarea
                  value={editForm.purpose}
                  onChange={(e) => setEditForm({ ...editForm, purpose: e.target.value })}
                  rows={3}
                />
              </div>

              <div className="hrFormGroup">
                <label>Zero-Tolerance Statement</label>
                <textarea
                  value={editForm.zeroTolerance.statement}
                  onChange={(e) =>
                    setEditForm({
                      ...editForm,
                      zeroTolerance: { ...editForm.zeroTolerance, statement: e.target.value },
                    })
                  }
                  rows={3}
                />
              </div>

              <div className="hrFormRow">
                <div className="hrFormGroup">
                  <label>HR Email</label>
                  <input
                    type="email"
                    value={editForm.contactInfo.email}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        contactInfo: { ...editForm.contactInfo, email: e.target.value },
                      })
                    }
                  />
                </div>
                <div className="hrFormGroup">
                  <label>Head Office Location</label>
                  <input
                    type="text"
                    value={editForm.contactInfo.headOffice}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        contactInfo: { ...editForm.contactInfo, headOffice: e.target.value },
                      })
                    }
                  />
                </div>
              </div>
            </div>

            <div className="hrModalFooter">
              <button type="button" className="hrBtnSecondary" onClick={() => setEditModal(false)} disabled={saving}>
                Cancel
              </button>
              <button type="button" className="hrBtnPrimary" onClick={handleSavePolicy} disabled={saving}>
                <Save size={14} /> {saving ? 'Saving Changes…' : 'Save & Publish Policy'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
