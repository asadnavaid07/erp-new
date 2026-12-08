import React, { useState, useMemo, useEffect } from 'react';
import { Plus, ArrowRight, X, Search, Printer } from 'lucide-react';
import { CandidateApplicant, JobOpening, hrService } from '../hrService';
import { api } from '../../../services/api';
import {
  HrGovernanceFormRecord,
  createGovernanceForm,
  fetchGovernanceForms,
  printGovernanceForm,
} from './HrGovernanceFormsShared';
import {
  HrPageHeader,
  HrMetricStrip,
  HrSubNav,
  HrFilterToolbar,
  HrEmptyState,
} from './HrUiPrimitives';

interface Props {
  jobs: JobOpening[];
  candidates: CandidateApplicant[];
  currentRole: string;
  onRefresh: () => void;
  notify: (msg: string) => void;
  workspaceControls?: React.ReactNode;
}

export const RecruitmentAtsTab: React.FC<Props> = ({
  jobs,
  candidates,
  onRefresh,
  notify,
  workspaceControls,
}) => {
  const [activeTab, setActiveTab] = useState<'pipeline' | 'openings' | 'preHiring' | 'internships'>('pipeline');
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('All');

  const [govForms, setGovForms] = useState<HrGovernanceFormRecord[]>([]);
  const [activeFormModal, setActiveFormModal] = useState<'F01' | 'F02' | 'F15' | 'F16' | null>(null);
  const [savingForm, setSavingForm] = useState(false);

  // F01 Pre-Employment Checklist state
  const F01_ITEMS = [
    'CNIC / Passport copy verified',
    'Educational certificates verified',
    'Professional qualifications verified',
    'Previous employment / experience letters',
    'Professional references checked',
    'Criminal / background check (role-relevant)',
    'AVSEC / regulatory clearance (if applicable)',
    'Medical fitness certificate',
    'Conflict of Interest declaration signed',
    'Confidentiality / NDA signed',
    'IT & Information Security Undertaking signed',
    'Authenticity declaration signed',
    'Bank account details received',
    'Emergency contact details received',
  ];
  const [f01Candidate, setF01Candidate] = useState('');
  const [f01Designation, setF01Designation] = useState('');
  const [f01Dept, setF01Dept] = useState('Operations');
  const [f01JoiningDate, setF01JoiningDate] = useState('2026-12-15');
  const [f01HiringManager, setF01HiringManager] = useState('');
  const [f01Outstanding, setF01Outstanding] = useState('None');
  const [f01Checks, setF01Checks] = useState<Record<string, 'Yes' | 'N/A'>>(() =>
    Object.fromEntries(F01_ITEMS.map((item) => [item, 'Yes' as const]))
  );

  // F02 Offer Letter Authorization state
  const [f02Candidate, setF02Candidate] = useState('');
  const [f02Designation, setF02Designation] = useState('');
  const [f02Dept, setF02Dept] = useState('Operations');
  const [f02ReportingTo, setF02ReportingTo] = useState('');
  const [f02BasicSalary, setF02BasicSalary] = useState('110000');
  const [f02GrossPackage, setF02GrossPackage] = useState('150000');
  const [f02Probation, setF02Probation] = useState('3 Months');
  const [f02NoticePeriod, setF02NoticePeriod] = useState('1 Month');
  const [f02JoiningDate, setF02JoiningDate] = useState('2026-12-15');
  const [f02Location, setF02Location] = useState('Karachi Head Office');
  const [f02Justification, setF02Justification] = useState('');
  const [f02BudgetRef, setF02BudgetRef] = useState('HR-HC-2026-Q4');

  // F15 Internship Registration state
  const [f15InternName, setF15InternName] = useState('');
  const [f15Cnic, setF15Cnic] = useState('');
  const [f15Institution, setF15Institution] = useState('');
  const [f15Dept, setF15Dept] = useState('HR & Admin');
  const [f15Mentor, setF15Mentor] = useState('');
  const [f15Duration, setF15Duration] = useState('8 Weeks (Dec 2026 – Feb 2027)');
  const [f15Stipend, setF15Stipend] = useState('PKR 25,000 / month');
  const [f15Objectives, setF15Objectives] = useState('');

  // F16 Mentor Assignment & Evaluation state
  const [f16InternName, setF16InternName] = useState('');
  const [f16MentorName, setF16MentorName] = useState('');
  const [f16Dept, setF16Dept] = useState('HR & Admin');
  const [f16Period, setF16Period] = useState('Mid-Term Evaluation');
  const F16_CRITERIA = [
    'Attendance & Punctuality',
    'Learning Progress vs Objectives',
    'Quality of Work / Initiative',
    'Conduct & Teamwork',
    'Overall Recommendation',
  ];
  const [f16Ratings, setF16Ratings] = useState<Record<string, { rating: string; comments: string }>>(() =>
    Object.fromEntries(F16_CRITERIA.map((c) => [c, { rating: 'Exceeds Expectations', comments: '' }]))
  );

  const loadGovernanceForms = async () => {
    const items = await fetchGovernanceForms();
    setGovForms(items);
  };

  useEffect(() => {
    loadGovernanceForms();
  }, []);

  const [showJobModal, setShowJobModal] = useState(false);
  const [showOfferModal, setShowOfferModal] = useState(false);
  const [selectedCandidate, setSelectedCandidate] = useState<CandidateApplicant | null>(null);

  const [jobTitle, setJobTitle] = useState('');
  const [jobDept, setJobDept] = useState('Manufacturing');
  const [jobExp, setJobExp] = useState('3–5 Years');
  const [jobType, setJobType] = useState<JobOpening['type']>('Full Time');
  const [jobDesc, setJobDesc] = useState('');

  const [offerDesignation, setOfferDesignation] = useState('');
  const [offerSalary, setOfferSalary] = useState('160000');
  const [offerJoiningDate, setOfferJoiningDate] = useState('2026-12-01');

  const stages: CandidateApplicant['stage'][] = [
    'Applied',
    'Screening',
    'Technical Interview',
    'Executive Interview',
    'Offer Issued',
    'Hired',
  ];

  const departments = useMemo(
    () => ['All', ...Array.from(new Set(jobs.map((j) => j.department).filter(Boolean)))],
    [jobs]
  );

  const filteredCandidates = useMemo(() => {
    const q = search.toLowerCase();
    return candidates.filter((c) => {
      if (
        q &&
        !c.name.toLowerCase().includes(q) &&
        !c.jobTitle.toLowerCase().includes(q) &&
        !c.email.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [candidates, search]);

  const filteredJobs = useMemo(() => {
    const q = search.toLowerCase();
    return jobs.filter((j) => {
      if (deptFilter !== 'All' && j.department !== deptFilter) return false;
      if (
        q &&
        !j.title.toLowerCase().includes(q) &&
        !j.department.toLowerCase().includes(q) &&
        !j.description.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [jobs, deptFilter, search]);

  const interviewsCount = candidates.filter(
    (c) => c.stage === 'Technical Interview' || c.stage === 'Executive Interview'
  ).length;
  const offersCount = candidates.filter((c) => c.stage === 'Offer Issued' || c.stage === 'Hired').length;

  const handleAdvance = async (candId: string, currentStage: CandidateApplicant['stage']) => {
    const currentIdx = stages.indexOf(currentStage);
    if (currentIdx < stages.length - 1) {
      const nextStage = stages[currentIdx + 1];
      try {
        const nextCandidates = hrService.advanceCandidateStage(candId, nextStage);
        await api('/api/hr/portal-data/candidates', { method: 'PUT', body: JSON.stringify({ payload: nextCandidates }) });
        notify(`Candidate moved to ${nextStage}.`);
        await onRefresh();
      } catch (error) {
        notify(error instanceof Error ? `Candidate stage could not be saved: ${error.message}` : 'Candidate stage could not be saved');
      }
    }
  };

  const handleCreateJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!jobTitle.trim()) {
      notify('Please enter job opening title');
      return;
    }
    const job: JobOpening = {
      id: `job-${Date.now()}`,
      title: jobTitle.trim(),
      department: jobDept,
      type: jobType,
      experience: jobExp,
      location: 'Lahore HQ',
      status: 'Active',
      applicantsCount: 0,
      description: jobDesc.trim(),
    };
    try {
      await api('/api/hr/portal-data/jobs', { method: 'PUT', body: JSON.stringify({ payload: [job, ...jobs] }) });
      notify(`Job opening "${job.title}" was published.`);
      setShowJobModal(false);
      setJobTitle('');
      setJobDesc('');
      await onRefresh();
    } catch (error) {
      notify(error instanceof Error ? `Job opening could not be saved: ${error.message}` : 'Job opening could not be saved');
    }
  };

  const handleIssueOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCandidate) return;
    try {
      const nextCandidates = hrService.advanceCandidateStage(selectedCandidate.id, 'Offer Issued');
      await api('/api/hr/portal-data/candidates', { method: 'PUT', body: JSON.stringify({ payload: nextCandidates }) });
      notify(`Offer status saved for ${selectedCandidate.name}.`);
      setShowOfferModal(false);
      setSelectedCandidate(null);
      await onRefresh();
    } catch (error) {
      notify(error instanceof Error ? `Offer status could not be saved: ${error.message}` : 'Offer status could not be saved');
    }
  };

  return (
    <>
      <HrPageHeader
        eyebrow="Talent Acquisition"
        title="Job Openings &amp; Hiring"
        subtitle="Track applicant progress across interview stages and manage active requisitions."
        actions={
          <button type="button" className="hrBtnPrimary" onClick={() => setShowJobModal(true)}>
            <Plus size={14} /> Post Job Opening
          </button>
        }
        workspaceControls={workspaceControls}
      />

      <HrMetricStrip
        items={[
          { label: 'Active Job Openings', value: jobs.length, hint: 'Open requisitions on portal', tone: 'primary' },
          { label: 'Active Candidates', value: candidates.length, hint: `Across ${stages.length} hiring stages`, tone: 'neutral' },
          { label: 'In Interview Rounds', value: interviewsCount, hint: 'Technical & Executive interviews', tone: 'warning' },
          { label: 'Offers & Hires', value: offersCount, hint: 'Issued offers or onboarded', tone: 'success' },
        ]}
      />

      <HrSubNav
        tabs={[
          { id: 'pipeline', label: 'Candidate Pipeline', count: filteredCandidates.length },
          { id: 'openings', label: 'Active Requisitions', count: filteredJobs.length },
          { id: 'preHiring', label: 'Pre-Hiring Forms (F01 / F02)', count: govForms.filter((f) => f.form_code === 'ARG-HR-F01' || f.form_code === 'ARG-HR-F02').length },
          { id: 'internships', label: 'Internships & Mentors (F15 / F16)', count: govForms.filter((f) => f.form_code === 'ARG-HR-F15' || f.form_code === 'ARG-HR-F16').length },
        ]}
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as typeof activeTab)}
      />

      <section className="hrPanel">
        <HrFilterToolbar
          left={
            <>
              <div className="hrSearchField">
                <Search size={14} />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={activeTab === 'pipeline' ? 'Search applicant name, role, or email...' : 'Search job title or department...'}
                />
              </div>
              {activeTab === 'openings' && (
                <select className="hrSelectCompact" value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)}>
                  {departments.map((d) => (
                    <option key={d} value={d}>{d === 'All' ? 'All Departments' : d}</option>
                  ))}
                </select>
              )}
            </>
          }
        />

        {activeTab === 'preHiring' ? (
          <div className="hrPanelBody">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 15 }}>Pre-Employment Checklist (F01) &amp; Offer Authorization (F02)</h3>
                <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--hr-muted)' }}>Complete pre-joining verification and formal offer authorization before onboarding.</p>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="hrBtnSecondary" onClick={() => setActiveFormModal('F01')}>
                  <Plus size={14} /> New Checklist (F01)
                </button>
                <button type="button" className="hrBtnPrimary" onClick={() => setActiveFormModal('F02')}>
                  <Plus size={14} /> Offer Authorization (F02)
                </button>
              </div>
            </div>
            <div className="hrTableWrap">
              <table className="hrDataTable">
                <thead>
                  <tr>
                    <th>Form</th>
                    <th>Candidate</th>
                    <th>Department</th>
                    <th>Prepared By</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {govForms
                    .filter((f) => f.form_code === 'ARG-HR-F01' || f.form_code === 'ARG-HR-F02')
                    .map((rec) => (
                      <tr key={rec.id}>
                        <td className="nowrap"><span className="hrBadge info">{rec.form_code}</span></td>
                        <td><strong>{rec.subject_name}</strong><div style={{ fontSize: 11.5, color: 'var(--hr-muted)' }}>{rec.payload?.designation || rec.title}</div></td>
                        <td>{rec.department}</td>
                        <td>{rec.submitted_by}</td>
                        <td><span className="hrBadge success">{rec.status}</span></td>
                        <td className="nowrap">
                          <button type="button" className="hrBtnSecondary" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => printGovernanceForm(rec, notify)}>
                            <Printer size={13} /> Print PDF
                          </button>
                        </td>
                      </tr>
                    ))}
                  {govForms.filter((f) => f.form_code === 'ARG-HR-F01' || f.form_code === 'ARG-HR-F02').length === 0 && (
                    <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--hr-muted)', padding: 20 }}>No Pre-Hiring forms recorded yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : activeTab === 'internships' ? (
          <div className="hrPanelBody">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 15 }}>Internship Registration (F15) &amp; Mentor Evaluation (F16)</h3>
                <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--hr-muted)' }}>Register interns with assigned mentors and record structured progress evaluations.</p>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="hrBtnSecondary" onClick={() => setActiveFormModal('F15')}>
                  <Plus size={14} /> Register Intern (F15)
                </button>
                <button type="button" className="hrBtnPrimary" onClick={() => setActiveFormModal('F16')}>
                  <Plus size={14} /> Mentor Evaluation (F16)
                </button>
              </div>
            </div>
            <div className="hrTableWrap">
              <table className="hrDataTable">
                <thead>
                  <tr>
                    <th>Form</th>
                    <th>Intern</th>
                    <th>Department</th>
                    <th>Mentor / Institution</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {govForms
                    .filter((f) => f.form_code === 'ARG-HR-F15' || f.form_code === 'ARG-HR-F16')
                    .map((rec) => (
                      <tr key={rec.id}>
                        <td className="nowrap"><span className="hrBadge info">{rec.form_code}</span></td>
                        <td><strong>{rec.subject_name}</strong><div style={{ fontSize: 11.5, color: 'var(--hr-muted)' }}>{rec.title}</div></td>
                        <td>{rec.department}</td>
                        <td>{rec.payload?.mentorName || rec.payload?.mentorAssigned || rec.payload?.institution || '—'}</td>
                        <td><span className="hrBadge success">{rec.status}</span></td>
                        <td className="nowrap">
                          <button type="button" className="hrBtnSecondary" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => printGovernanceForm(rec, notify)}>
                            <Printer size={13} /> Print PDF
                          </button>
                        </td>
                      </tr>
                    ))}
                  {govForms.filter((f) => f.form_code === 'ARG-HR-F15' || f.form_code === 'ARG-HR-F16').length === 0 && (
                    <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--hr-muted)', padding: 20 }}>No Internship or Mentor Evaluation records yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : activeTab === 'pipeline' ? (
          <div className="hrPanelBody">
            <div className="hrKanban">
              {stages.map((stg) => {
                const stageCandidates = filteredCandidates.filter((c) => c.stage === stg);
                return (
                  <div key={stg} className="hrKanbanCol">
                    <div className="hrKanbanColHeader">
                      <span>{stg}</span>
                      <span className="hrBadge neutral">{stageCandidates.length}</span>
                    </div>

                    {stageCandidates.length === 0 ? (
                      <div style={{ padding: 14, textAlign: 'center', fontSize: 12, color: 'var(--hr-muted)' }}>
                        No candidates
                      </div>
                    ) : (
                      stageCandidates.map((c) => (
                        <div key={c.id} className="hrKanbanCard">
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
                            <h4>{c.name}</h4>
                            <span className="hrBadge info">{c.experienceYears} yrs</span>
                          </div>
                          <span style={{ fontSize: 12, color: 'var(--hr-muted)' }}>{c.jobTitle}</span>
                          <span style={{ fontSize: 11.5, color: 'var(--hr-ink)' }}>
                            Expected: <strong>PKR {c.expectedSalary.toLocaleString()}</strong>
                          </span>
                          {c.notes && (
                            <p style={{ margin: 0, fontSize: 11.5, color: 'var(--hr-muted)', lineHeight: 1.4 }}>
                              {c.notes}
                            </p>
                          )}

                          <div style={{ marginTop: 4, paddingTop: 6, borderTop: '1px solid var(--hr-border-subtle)', display: 'flex', justifyContent: 'flex-end' }}>
                            {stg === 'Executive Interview' ? (
                              <button
                                type="button"
                                className="hrBtnPrimary hrBtnSm"
                                onClick={() => {
                                  setSelectedCandidate(c);
                                  setOfferDesignation(c.jobTitle);
                                  setOfferSalary(String(c.expectedSalary));
                                  setShowOfferModal(true);
                                }}
                              >
                                Generate Offer
                              </button>
                            ) : stg !== 'Hired' ? (
                              <button
                                type="button"
                                className="hrBtnSecondary hrBtnSm"
                                onClick={() => handleAdvance(c.id, c.stage)}
                              >
                                Advance <ArrowRight size={12} />
                              </button>
                            ) : (
                              <span className="hrBadge success">Hired</span>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : filteredJobs.length === 0 ? (
          <HrEmptyState
            title="No job openings found"
            description="Publish a new job requisition or clear search filters."
            action={
              <button type="button" className="hrBtnPrimary hrBtnSm" onClick={() => setShowJobModal(true)}>
                Post Job Opening
              </button>
            }
          />
        ) : (
          <div className="hrTableWrap">
            <table className="hrDataTable">
              <thead>
                <tr>
                  <th>Job Title</th>
                  <th>Department</th>
                  <th>Employment Type</th>
                  <th>Experience</th>
                  <th>Plant Location</th>
                  <th className="num">Applicants</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredJobs.map((j) => (
                  <tr key={j.id}>
                    <td>
                      <strong>{j.title}</strong>
                      <div style={{ fontSize: 11.5, color: 'var(--hr-muted)' }}>{j.description.slice(0, 80)}{j.description.length > 80 ? '…' : ''}</div>
                    </td>
                    <td className="nowrap">{j.department}</td>
                    <td className="nowrap">{j.type}</td>
                    <td className="nowrap">{j.experience}</td>
                    <td className="nowrap">{j.location}</td>
                    <td className="nowrap num"><span className="hrBadge info">{j.applicantsCount}</span></td>
                    <td className="nowrap"><span className="hrBadge success">{j.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* MODAL: CREATE JOB OPENING */}
      {showJobModal && (
        <div className="hrModalOverlay" onClick={() => setShowJobModal(false)}>
          <div className="hrModalContent" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleCreateJob}>
              <div className="hrModalHeader">
                <h3>Create Position Requisition / Job Opening</h3>
                <button type="button" className="hrBtnIcon" style={{ width: 28, height: 28 }} onClick={() => setShowJobModal(false)}>
                  <X size={16} />
                </button>
              </div>

              <div className="hrModalBody">
                <div className="hrFormGroup">
                  <label>Job Position Title *</label>
                  <input type="text" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} placeholder="e.g. Senior Textile Loom Engineer" required />
                </div>

                <div className="hrFormRow">
                  <div className="hrFormGroup">
                    <label>Department</label>
                    <select value={jobDept} onChange={(e) => setJobDept(e.target.value)}>
                      <option value="Manufacturing">Manufacturing</option>
                      <option value="Supply Chain">Supply Chain</option>
                      <option value="Quality Assurance">Quality Assurance</option>
                      <option value="IT & Systems">IT &amp; Systems</option>
                      <option value="Finance & Accounts">Finance &amp; Accounts</option>
                    </select>
                  </div>
                  <div className="hrFormGroup">
                    <label>Employment Type</label>
                    <select value={jobType} onChange={(e) => setJobType(e.target.value as JobOpening['type'])}>
                      <option value="Full Time">Full Time</option>
                      <option value="Contract">Fixed-Term Contract</option>
                    </select>
                  </div>
                </div>

                <div className="hrFormGroup">
                  <label>Required Experience</label>
                  <input type="text" value={jobExp} onChange={(e) => setJobExp(e.target.value)} />
                </div>

                <div className="hrFormGroup">
                  <label>Job Description &amp; Key Responsibilities</label>
                  <textarea rows={4} value={jobDesc} onChange={(e) => setJobDesc(e.target.value)} placeholder="Describe main duties, required tools, PLC experience..." />
                </div>
              </div>

              <div className="hrModalFooter">
                <button type="button" className="hrBtnSecondary" onClick={() => setShowJobModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="hrBtnPrimary">
                  Publish Job Opening
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: DIGITAL OFFER LETTER GENERATOR */}
      {showOfferModal && selectedCandidate && (
        <div className="hrModalOverlay" onClick={() => setShowOfferModal(false)}>
          <div className="hrModalContent" style={{ maxWidth: 640 }} onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleIssueOffer}>
              <div className="hrModalHeader">
                <h3>Generate Digital Job Offer Letter</h3>
                <button type="button" className="hrBtnIcon" style={{ width: 28, height: 28 }} onClick={() => setShowOfferModal(false)}>
                  <X size={16} />
                </button>
              </div>

              <div className="hrModalBody">
                <div style={{ padding: '10px 12px', background: 'var(--hr-surface-alt)', border: '1px solid var(--hr-border-subtle)', borderRadius: 6, fontSize: 13 }}>
                  <strong>Candidate: {selectedCandidate.name}</strong> · {selectedCandidate.email}
                </div>

                <div className="hrFormRow">
                  <div className="hrFormGroup">
                    <label>Offered Designation *</label>
                    <input type="text" value={offerDesignation} onChange={(e) => setOfferDesignation(e.target.value)} required />
                  </div>
                  <div className="hrFormGroup">
                    <label>Offered Gross CTC (PKR/month) *</label>
                    <input type="number" value={offerSalary} onChange={(e) => setOfferSalary(e.target.value)} required />
                  </div>
                </div>

                <div className="hrFormGroup">
                  <label>Expected Joining Date *</label>
                  <input type="date" value={offerJoiningDate} onChange={(e) => setOfferJoiningDate(e.target.value)} required />
                </div>

                <div style={{ background: 'var(--hr-primary-soft)', border: '1px solid var(--hr-border)', padding: 12, borderRadius: 6, fontSize: 12 }}>
                  <strong>Statutory Inclusions:</strong>
                  <br />• 30 Days Probation Period
                  <br />• Executive Group Health &amp; Life Insurance from Day 1
                  <br />• 8.33% Company Matched Provident Fund upon confirmation
                </div>
              </div>

              <div className="hrModalFooter">
                <button type="button" className="hrBtnSecondary" onClick={() => setShowOfferModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="hrBtnPrimary">
                  Issue &amp; Send Offer Letter
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: F01 PRE-EMPLOYMENT CHECKLIST */}
      {activeFormModal === 'F01' && (
        <div className="hrModalOverlay" onClick={() => setActiveFormModal(null)}>
          <div className="hrModalContent" style={{ maxWidth: 680 }} onClick={(e) => e.stopPropagation()}>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setSavingForm(true);
                try {
                  await createGovernanceForm({
                    form_code: 'ARG-HR-F01',
                    title: '1. Pre-Employment Documentation & Verification Checklist',
                    subject_name: f01Candidate.trim(),
                    department: f01Dept,
                    status: 'Verified',
                    payload: {
                      designation: f01Designation,
                      joiningDate: f01JoiningDate,
                      hiringManager: f01HiringManager,
                      outstandingChecks: f01Outstanding,
                      checks: F01_ITEMS.map((item) => ({
                        item,
                        status: f01Checks[item] || 'Yes',
                        date: new Date().toLocaleDateString('en-GB'),
                        initials: 'HR',
                      })),
                    },
                  });
                  notify('Pre-Employment Checklist (ARG-HR-F01) saved.');
                  setActiveFormModal(null);
                  setF01Candidate('');
                  await loadGovernanceForms();
                } catch (err: any) {
                  notify(err?.message || 'Failed to save checklist');
                } finally {
                  setSavingForm(false);
                }
              }}
            >
              <div className="hrModalHeader">
                <h3>ARG-HR-F01: Pre-Employment Verification Checklist</h3>
                <button type="button" className="hrBtnIcon" style={{ width: 28, height: 28 }} onClick={() => setActiveFormModal(null)}><X size={16} /></button>
              </div>
              <div className="hrModalBody">
                <div className="hrFormRow">
                  <div className="hrFormGroup"><label>Candidate Full Name *</label><input required value={f01Candidate} onChange={(e) => setF01Candidate(e.target.value)} /></div>
                  <div className="hrFormGroup"><label>Proposed Designation / Grade *</label><input required value={f01Designation} onChange={(e) => setF01Designation(e.target.value)} /></div>
                </div>
                <div className="hrFormRow">
                  <div className="hrFormGroup"><label>SBU / Department *</label><input required value={f01Dept} onChange={(e) => setF01Dept(e.target.value)} /></div>
                  <div className="hrFormGroup"><label>Proposed Joining Date *</label><input type="date" required value={f01JoiningDate} onChange={(e) => setF01JoiningDate(e.target.value)} /></div>
                </div>
                <div className="hrFormRow">
                  <div className="hrFormGroup"><label>Hiring Manager *</label><input required value={f01HiringManager} onChange={(e) => setF01HiringManager(e.target.value)} /></div>
                  <div className="hrFormGroup"><label>Outstanding Checks / Restrictions</label><input value={f01Outstanding} onChange={(e) => setF01Outstanding(e.target.value)} /></div>
                </div>
                <div style={{ maxHeight: 220, overflowY: 'auto', border: '1px solid var(--hr-border)', borderRadius: 6, padding: 10 }}>
                  {F01_ITEMS.map((item) => (
                    <div key={item} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '5px 0', borderBottom: '1px solid var(--hr-border-subtle)', fontSize: 12.5 }}>
                      <span>{item}</span>
                      <select
                        value={f01Checks[item] || 'Yes'}
                        onChange={(e) => setF01Checks((prev) => ({ ...prev, [item]: e.target.value as 'Yes' | 'N/A' }))}
                        style={{ width: 90, padding: '3px 6px', fontSize: 12 }}
                      >
                        <option value="Yes">Yes</option>
                        <option value="N/A">N/A</option>
                      </select>
                    </div>
                  ))}
                </div>
              </div>
              <div className="hrModalFooter">
                <button type="button" className="hrBtnSecondary" onClick={() => setActiveFormModal(null)}>Cancel</button>
                <button type="submit" className="hrBtnPrimary" disabled={savingForm}>{savingForm ? 'Saving...' : 'Save Checklist (F01)'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: F02 OFFER LETTER AUTHORIZATION */}
      {activeFormModal === 'F02' && (
        <div className="hrModalOverlay" onClick={() => setActiveFormModal(null)}>
          <div className="hrModalContent" style={{ maxWidth: 660 }} onClick={(e) => e.stopPropagation()}>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setSavingForm(true);
                try {
                  await createGovernanceForm({
                    form_code: 'ARG-HR-F02',
                    title: '2. Offer Letter Authorization Form',
                    subject_name: f02Candidate.trim(),
                    department: f02Dept,
                    status: 'Authorized',
                    payload: {
                      designation: f02Designation,
                      reportingTo: f02ReportingTo,
                      proposedBasicSalaryPkr: f02BasicSalary,
                      grossPackagePkr: f02GrossPackage,
                      probationPeriod: f02Probation,
                      noticePeriod: f02NoticePeriod,
                      proposedJoiningDate: f02JoiningDate,
                      workLocation: f02Location,
                      justification: f02Justification,
                      budgetApprovalReference: f02BudgetRef,
                    },
                  });
                  notify('Offer Letter Authorization (ARG-HR-F02) saved.');
                  setActiveFormModal(null);
                  setF02Candidate('');
                  await loadGovernanceForms();
                } catch (err: any) {
                  notify(err?.message || 'Failed to save authorization');
                } finally {
                  setSavingForm(false);
                }
              }}
            >
              <div className="hrModalHeader">
                <h3>ARG-HR-F02: Offer Letter Authorization</h3>
                <button type="button" className="hrBtnIcon" style={{ width: 28, height: 28 }} onClick={() => setActiveFormModal(null)}><X size={16} /></button>
              </div>
              <div className="hrModalBody">
                <div className="hrFormRow">
                  <div className="hrFormGroup"><label>Candidate Name *</label><input required value={f02Candidate} onChange={(e) => setF02Candidate(e.target.value)} /></div>
                  <div className="hrFormGroup"><label>Designation / Grade *</label><input required value={f02Designation} onChange={(e) => setF02Designation(e.target.value)} /></div>
                </div>
                <div className="hrFormRow">
                  <div className="hrFormGroup"><label>SBU / Department *</label><input required value={f02Dept} onChange={(e) => setF02Dept(e.target.value)} /></div>
                  <div className="hrFormGroup"><label>Reporting To *</label><input required value={f02ReportingTo} onChange={(e) => setF02ReportingTo(e.target.value)} /></div>
                </div>
                <div className="hrFormRow">
                  <div className="hrFormGroup"><label>Proposed Basic Salary (PKR) *</label><input type="number" required value={f02BasicSalary} onChange={(e) => setF02BasicSalary(e.target.value)} /></div>
                  <div className="hrFormGroup"><label>Gross Package (PKR) *</label><input type="number" required value={f02GrossPackage} onChange={(e) => setF02GrossPackage(e.target.value)} /></div>
                </div>
                <div className="hrFormRow">
                  <div className="hrFormGroup"><label>Probation Period</label><input value={f02Probation} onChange={(e) => setF02Probation(e.target.value)} /></div>
                  <div className="hrFormGroup"><label>Notice Period</label><input value={f02NoticePeriod} onChange={(e) => setF02NoticePeriod(e.target.value)} /></div>
                </div>
                <div className="hrFormRow">
                  <div className="hrFormGroup"><label>Proposed Joining Date *</label><input type="date" required value={f02JoiningDate} onChange={(e) => setF02JoiningDate(e.target.value)} /></div>
                  <div className="hrFormGroup"><label>Work Location *</label><input required value={f02Location} onChange={(e) => setF02Location(e.target.value)} /></div>
                </div>
                <div className="hrFormRow">
                  <div className="hrFormGroup"><label>Budget / Headcount Ref *</label><input required value={f02BudgetRef} onChange={(e) => setF02BudgetRef(e.target.value)} /></div>
                  <div className="hrFormGroup"><label>Justification / Business Need *</label><input required value={f02Justification} onChange={(e) => setF02Justification(e.target.value)} /></div>
                </div>
              </div>
              <div className="hrModalFooter">
                <button type="button" className="hrBtnSecondary" onClick={() => setActiveFormModal(null)}>Cancel</button>
                <button type="submit" className="hrBtnPrimary" disabled={savingForm}>{savingForm ? 'Saving...' : 'Authorize Offer (F02)'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: F15 INTERNSHIP REGISTRATION */}
      {activeFormModal === 'F15' && (
        <div className="hrModalOverlay" onClick={() => setActiveFormModal(null)}>
          <div className="hrModalContent" style={{ maxWidth: 640 }} onClick={(e) => e.stopPropagation()}>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setSavingForm(true);
                try {
                  await createGovernanceForm({
                    form_code: 'ARG-HR-F15',
                    title: '15. Internship Registration and Programme Agreement',
                    subject_name: f15InternName.trim(),
                    subject_code: f15Cnic.trim(),
                    department: f15Dept,
                    status: 'Active Intern',
                    payload: {
                      cnicOrStudentId: f15Cnic,
                      institution: f15Institution,
                      mentorAssigned: f15Mentor,
                      duration: f15Duration,
                      stipend: f15Stipend,
                      learningObjectives: f15Objectives,
                    },
                  });
                  notify('Internship Registration (ARG-HR-F15) saved.');
                  setActiveFormModal(null);
                  setF15InternName('');
                  await loadGovernanceForms();
                } catch (err: any) {
                  notify(err?.message || 'Failed to register intern');
                } finally {
                  setSavingForm(false);
                }
              }}
            >
              <div className="hrModalHeader">
                <h3>ARG-HR-F15: Internship Registration &amp; Agreement</h3>
                <button type="button" className="hrBtnIcon" style={{ width: 28, height: 28 }} onClick={() => setActiveFormModal(null)}><X size={16} /></button>
              </div>
              <div className="hrModalBody">
                <div className="hrFormRow">
                  <div className="hrFormGroup"><label>Intern Full Name *</label><input required value={f15InternName} onChange={(e) => setF15InternName(e.target.value)} /></div>
                  <div className="hrFormGroup"><label>CNIC / Student ID *</label><input required value={f15Cnic} onChange={(e) => setF15Cnic(e.target.value)} /></div>
                </div>
                <div className="hrFormRow">
                  <div className="hrFormGroup"><label>Institution / Programme *</label><input required value={f15Institution} onChange={(e) => setF15Institution(e.target.value)} placeholder="e.g. IBA Karachi — BBA" /></div>
                  <div className="hrFormGroup"><label>Department *</label><input required value={f15Dept} onChange={(e) => setF15Dept(e.target.value)} /></div>
                </div>
                <div className="hrFormRow">
                  <div className="hrFormGroup"><label>Mentor Assigned *</label><input required value={f15Mentor} onChange={(e) => setF15Mentor(e.target.value)} /></div>
                  <div className="hrFormGroup"><label>Duration (Start – End) *</label><input required value={f15Duration} onChange={(e) => setF15Duration(e.target.value)} /></div>
                </div>
                <div className="hrFormGroup"><label>Stipend (if any)</label><input value={f15Stipend} onChange={(e) => setF15Stipend(e.target.value)} /></div>
                <div className="hrFormGroup"><label>Learning Objectives *</label><textarea rows={3} required value={f15Objectives} onChange={(e) => setF15Objectives(e.target.value)} /></div>
              </div>
              <div className="hrModalFooter">
                <button type="button" className="hrBtnSecondary" onClick={() => setActiveFormModal(null)}>Cancel</button>
                <button type="submit" className="hrBtnPrimary" disabled={savingForm}>{savingForm ? 'Saving...' : 'Register Intern (F15)'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: F16 MENTOR EVALUATION */}
      {activeFormModal === 'F16' && (
        <div className="hrModalOverlay" onClick={() => setActiveFormModal(null)}>
          <div className="hrModalContent" style={{ maxWidth: 680 }} onClick={(e) => e.stopPropagation()}>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setSavingForm(true);
                try {
                  await createGovernanceForm({
                    form_code: 'ARG-HR-F16',
                    title: '16. Mentor Assignment and Evaluation Form',
                    subject_name: f16InternName.trim(),
                    department: f16Dept,
                    status: 'Evaluated',
                    payload: {
                      mentorName: f16MentorName,
                      evaluationPeriod: f16Period,
                      criteria: F16_CRITERIA.map((c) => ({
                        criterion: c,
                        rating: f16Ratings[c]?.rating || 'Satisfactory',
                        comments: f16Ratings[c]?.comments || '',
                      })),
                    },
                  });
                  notify('Mentor Evaluation (ARG-HR-F16) saved.');
                  setActiveFormModal(null);
                  setF16InternName('');
                  await loadGovernanceForms();
                } catch (err: any) {
                  notify(err?.message || 'Failed to save evaluation');
                } finally {
                  setSavingForm(false);
                }
              }}
            >
              <div className="hrModalHeader">
                <h3>ARG-HR-F16: Mentor Assignment &amp; Evaluation</h3>
                <button type="button" className="hrBtnIcon" style={{ width: 28, height: 28 }} onClick={() => setActiveFormModal(null)}><X size={16} /></button>
              </div>
              <div className="hrModalBody">
                <div className="hrFormRow">
                  <div className="hrFormGroup"><label>Intern Name *</label><input required value={f16InternName} onChange={(e) => setF16InternName(e.target.value)} /></div>
                  <div className="hrFormGroup"><label>Mentor Name / Designation *</label><input required value={f16MentorName} onChange={(e) => setF16MentorName(e.target.value)} /></div>
                </div>
                <div className="hrFormRow">
                  <div className="hrFormGroup"><label>Department *</label><input required value={f16Dept} onChange={(e) => setF16Dept(e.target.value)} /></div>
                  <div className="hrFormGroup"><label>Evaluation Period *</label><input required value={f16Period} onChange={(e) => setF16Period(e.target.value)} /></div>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {F16_CRITERIA.map((c) => (
                    <div key={c} style={{ padding: 10, border: '1px solid var(--hr-border)', borderRadius: 6, background: 'var(--hr-surface-alt)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                        <strong style={{ fontSize: 12.5 }}>{c}</strong>
                        <select
                          value={f16Ratings[c]?.rating || 'Exceeds Expectations'}
                          onChange={(e) => setF16Ratings((prev) => ({ ...prev, [c]: { ...prev[c], rating: e.target.value } }))}
                          style={{ width: 190, padding: '4px 8px', fontSize: 12 }}
                        >
                          <option value="Outstanding">Outstanding</option>
                          <option value="Exceeds Expectations">Exceeds Expectations</option>
                          <option value="Meets Expectations">Meets Expectations</option>
                          <option value="Needs Improvement">Needs Improvement</option>
                        </select>
                      </div>
                      <input
                        placeholder="Mentor comments..."
                        value={f16Ratings[c]?.comments || ''}
                        onChange={(e) => setF16Ratings((prev) => ({ ...prev, [c]: { ...prev[c], comments: e.target.value } }))}
                        style={{ width: '100%', padding: '5px 8px', fontSize: 12 }}
                      />
                    </div>
                  ))}
                </div>
              </div>
              <div className="hrModalFooter">
                <button type="button" className="hrBtnSecondary" onClick={() => setActiveFormModal(null)}>Cancel</button>
                <button type="submit" className="hrBtnPrimary" disabled={savingForm}>{savingForm ? 'Saving...' : 'Submit Evaluation (F16)'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
