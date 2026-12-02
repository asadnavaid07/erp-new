import React, { useState, useMemo } from 'react';
import { Plus, ArrowRight, X, Search } from 'lucide-react';
import { CandidateApplicant, JobOpening, hrService } from '../hrService';
import { api } from '../../../services/api';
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
  const [activeTab, setActiveTab] = useState<'pipeline' | 'openings'>('pipeline');
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('All');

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

        {activeTab === 'pipeline' ? (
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
    </>
  );
};
