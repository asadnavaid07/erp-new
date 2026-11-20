import React, { useState } from 'react';
import {
  Briefcase,
  Users,
  Plus,
  ArrowRight,
  Star,
  CheckCircle,
  FileText,
  Mail,
  Phone,
  X,
  Filter
} from 'lucide-react';
import { CandidateApplicant, JobOpening, hrService } from '../hrService';
import { api } from '../../../services/api';

interface Props {
  jobs: JobOpening[];
  candidates: CandidateApplicant[];
  currentRole: string;
  onRefresh: () => void;
  notify: (msg: string) => void;
}

export const RecruitmentAtsTab: React.FC<Props> = ({
  jobs,
  candidates,
  currentRole,
  onRefresh,
  notify
}) => {
  const [showJobModal, setShowJobModal] = useState(false);
  const [showOfferModal, setShowOfferModal] = useState(false);
  const [selectedCandidate, setSelectedCandidate] = useState<CandidateApplicant | null>(null);

  // New Job Form State
  const [jobTitle, setJobTitle] = useState('');
  const [jobDept, setJobDept] = useState('Manufacturing');
  const [jobExp, setJobExp] = useState('3–5 Years');
  const [jobType, setJobType] = useState<JobOpening['type']>('Full Time');
  const [jobDesc, setJobDesc] = useState('');

  // Offer Letter Form State
  const [offerDesignation, setOfferDesignation] = useState('');
  const [offerSalary, setOfferSalary] = useState('160000');
  const [offerJoiningDate, setOfferJoiningDate] = useState('2026-12-01');

  const stages: CandidateApplicant['stage'][] = [
    'Applied',
    'Screening',
    'Technical Interview',
    'Executive Interview',
    'Offer Issued',
    'Hired'
  ];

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
      id: `job-${Date.now()}`, title: jobTitle.trim(), department: jobDept, type: jobType,
      experience: jobExp, location: 'Lahore HQ', status: 'Active', applicantsCount: 0,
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* RECRUITMENT KPI STATS */}
      <div className="hrKpiGrid">
        <div className="hrKpiCard kpiBlue">
          <span className="hrKpiLabel">Active Job Openings</span>
          <span className="hrKpiValue">{jobs.length} Positions</span>
          <span className="hrKpiSub">Across Manufacturing, Finance & Admin</span>
        </div>
        <div className="hrKpiCard kpiGreen">
          <span className="hrKpiLabel">Total Applicants in Pipeline</span>
          <span className="hrKpiValue">30 Candidates</span>
          <span className="hrKpiSub">Average Time to Hire: 18 Days</span>
        </div>
        <div className="hrKpiCard kpiAmber">
          <span className="hrKpiLabel">Interviews Scheduled This Week</span>
          <span className="hrKpiValue">4 Technical Rounds</span>
          <span className="hrKpiSub">Panel: HOD Usman & CFO Farhan</span>
        </div>
        <div className="hrKpiCard kpiPurple">
          <span className="hrKpiLabel">Offers Issued (YTD)</span>
          <span className="hrKpiValue">8 Hires Accepted</span>
          <span className="hrKpiSub">Offer Acceptance Rate: 89%</span>
        </div>
      </div>

      {/* ACTION BAR */}
      <div className="hrSectionCard" style={{ padding: '16px 20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '16px' }}>Job Vacancies & Candidate Hiring</h3>
            <p style={{ margin: '2px 0 0', fontSize: '13px', color: '#64748b' }}>
              Review open positions, schedule candidate interviews, and send job offer letters.
            </p>
          </div>
          <button
            type="button"
            className="button primary"
            style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
            onClick={() => setShowJobModal(true)}
          >
            <Plus size={16} /> Post New Job Vacancy
          </button>
        </div>
      </div>

      {/* CANDIDATE PIPELINE KANBAN BOARD */}
      <div className="hrSectionCard">
        <div className="hrSectionHead">
          <div>
            <h3>Candidate Application Stages</h3>
            <p>Move candidates across hiring stages from initial application to signed offer.</p>
          </div>
        </div>

        <div className="hrKanban">
          {stages.map(stg => {
            const stageCandidates = candidates.filter(c => c.stage === stg);
            return (
              <div key={stg} className="hrKanbanCol">
                <div className="hrKanbanColHeader">
                  <span>{stg}</span>
                  <span className="hrBadge neutral">{stageCandidates.length}</span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {stageCandidates.map(c => (
                    <div key={c.id} className="hrKanbanCard">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <h4>{c.name}</h4>
                        <span className="hrBadge info" style={{ fontSize: '10px' }}>
                          ★ {c.rating}
                        </span>
                      </div>
                      <small style={{ color: '#123f91', fontWeight: 600 }}>{c.jobTitle}</small>
                      <div style={{ fontSize: '11px', color: '#64748b' }}>
                        Exp: {c.experienceYears} yrs &bull; Expected: PKR {c.expectedSalary.toLocaleString()}
                      </div>
                      <p style={{ margin: '4px 0 0', fontSize: '11px', color: '#475569', fontStyle: 'italic' }}>
                        &ldquo;{c.notes}&rdquo;
                      </p>

                      <div style={{ marginTop: '8px', borderTop: '1px solid #f1f5f9', paddingTop: '6px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        {stg === 'Executive Interview' ? (
                          <button
                            type="button"
                            className="button primary"
                            style={{ padding: '3px 8px', fontSize: '10px', background: '#059669', borderColor: '#059669' }}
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
                            className="button secondary"
                            style={{ padding: '3px 8px', fontSize: '10px', display: 'flex', alignItems: 'center', gap: '3px' }}
                            onClick={() => handleAdvance(c.id, c.stage)}
                          >
                            Advance &rarr;
                          </button>
                        ) : (
                          <span className="hrBadge success" style={{ fontSize: '10px' }}>Hired & Onboarded</span>
                        )}
                      </div>
                    </div>
                  ))}
                  {stageCandidates.length === 0 && (
                    <div style={{ padding: '16px', textAlign: 'center', fontSize: '12px', color: '#94a3b8' }}>
                      No candidates in this stage
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ACTIVE JOB OPENINGS */}
      <div className="hrSectionCard">
        <div className="hrSectionHead">
          <div>
            <h3>Active Job Openings & Position Postings</h3>
            <p>Positions approved for external recruitment and plant staffing.</p>
          </div>
        </div>

        <div className="hrTableContainer">
          <table className="hrTable">
            <thead>
              <tr>
                <th>Job Title</th>
                <th>Department</th>
                <th>Employment Type</th>
                <th>Experience Required</th>
                <th>Plant Location</th>
                <th>Applicants</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {jobs.map(j => (
                <tr key={j.id}>
                  <td>
                    <strong style={{ color: '#123f91' }}>{j.title}</strong>
                    <br />
                    <small style={{ color: '#64748b' }}>{j.description.slice(0, 75)}...</small>
                  </td>
                  <td>{j.department}</td>
                  <td>{j.type}</td>
                  <td>{j.experience}</td>
                  <td>{j.location}</td>
                  <td>
                    <span className="hrBadge info">{j.applicantsCount} Applicants</span>
                  </td>
                  <td>
                    <span className="hrBadge success">{j.status}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL: CREATE JOB OPENING */}
      {showJobModal && (
        <div className="hrModalOverlay" onClick={() => setShowJobModal(false)}>
          <div className="hrModalContent" onClick={e => e.stopPropagation()}>
            <form onSubmit={handleCreateJob}>
              <div className="hrModalHeader">
                <h3>Create Position Requisition / Job Opening</h3>
                <button type="button" onClick={() => setShowJobModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                  <X size={18} />
                </button>
              </div>

              <div className="hrModalBody">
                <div className="hrFormGroup">
                  <label>Position Title *</label>
                  <input
                    type="text"
                    value={jobTitle}
                    onChange={e => setJobTitle(e.target.value)}
                    placeholder="e.g. Electrical Automation Engineer"
                    required
                  />
                </div>

                <div className="hrFormRow">
                  <div className="hrFormGroup">
                    <label>Department *</label>
                    <select value={jobDept} onChange={e => setJobDept(e.target.value)}>
                      <option value="Manufacturing">Manufacturing</option>
                      <option value="Finance">Finance</option>
                      <option value="Admin">Admin</option>
                      <option value="Buying">Buying</option>
                      <option value="HR">HR</option>
                    </select>
                  </div>
                  <div className="hrFormGroup">
                    <label>Employment Type</label>
                    <select value={jobType} onChange={e => setJobType(e.target.value as any)}>
                      <option value="Full Time">Full Time (Permanent)</option>
                      <option value="Contract">Fixed Term Contract</option>
                      <option value="Part Time">Internee / Trainee</option>
                    </select>
                  </div>
                </div>

                <div className="hrFormGroup">
                  <label>Experience Required</label>
                  <input
                    type="text"
                    value={jobExp}
                    onChange={e => setJobExp(e.target.value)}
                    placeholder="e.g. 3–5 Years in Textile Industry"
                  />
                </div>

                <div className="hrFormGroup">
                  <label>Job Description & Key Responsibilities</label>
                  <textarea
                    rows={4}
                    value={jobDesc}
                    onChange={e => setJobDesc(e.target.value)}
                    placeholder="Describe main duties, required tools, PLC experience..."
                  />
                </div>
              </div>

              <div className="hrModalFooter">
                <button type="button" className="button secondary" onClick={() => setShowJobModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="button primary">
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
          <div className="hrModalContent" style={{ maxWidth: '640px' }} onClick={e => e.stopPropagation()}>
            <form onSubmit={handleIssueOffer}>
              <div className="hrModalHeader">
                <h3>Generate Digital Job Offer Letter</h3>
                <button type="button" onClick={() => setShowOfferModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                  <X size={18} />
                </button>
              </div>

              <div className="hrModalBody">
                <div style={{ background: '#f8fafc', padding: '12px 14px', borderRadius: '6px', fontSize: '13px' }}>
                  <strong>Candidate: {selectedCandidate.name}</strong> &bull; {selectedCandidate.email}
                </div>

                <div className="hrFormRow">
                  <div className="hrFormGroup">
                    <label>Offered Designation *</label>
                    <input
                      type="text"
                      value={offerDesignation}
                      onChange={e => setOfferDesignation(e.target.value)}
                      required
                    />
                  </div>
                  <div className="hrFormGroup">
                    <label>Offered Gross CTC (PKR/month) *</label>
                    <input
                      type="number"
                      value={offerSalary}
                      onChange={e => setOfferSalary(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="hrFormGroup">
                  <label>Expected Joining Date *</label>
                  <input
                    type="date"
                    value={offerJoiningDate}
                    onChange={e => setOfferJoiningDate(e.target.value)}
                    required
                  />
                </div>

                <div style={{ background: '#edf3ff', border: '1px solid #bfdbfe', padding: '12px', borderRadius: '6px', fontSize: '12px', color: '#1e3a8a' }}>
                  <strong>Statutory Inclusions:</strong>
                  <br />
                  &bull; 30 Days Probation Period
                  <br />
                  &bull; Executive Group Health & Life Insurance from Day 1
                  <br />
                  &bull; 8.33% Company Matched Provident Fund upon confirmation
                </div>
              </div>

              <div className="hrModalFooter">
                <button type="button" className="button secondary" onClick={() => setShowOfferModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="button primary">
                  Issue & Send Offer Letter
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
