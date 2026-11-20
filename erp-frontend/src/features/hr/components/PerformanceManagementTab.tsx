import React, { useState } from 'react';
import {
  Award,
  Target,
  Star,
  CheckCircle,
  TrendingUp,
  FileCheck,
  Edit3,
  X,
  MessageSquare
} from 'lucide-react';
import { EmployeeAppraisal, hrService } from '../hrService';
import { api } from '../../../services/api';

interface Props {
  appraisals: EmployeeAppraisal[];
  currentRole: string;
  onRefresh: () => void;
  notify: (msg: string) => void;
  currentUserId?: string;
}

export const PerformanceManagementTab: React.FC<Props> = ({
  appraisals,
  currentRole,
  onRefresh,
  notify,
  currentUserId = 'emp-001'
}) => {
  const [selectedAppraisal, setSelectedAppraisal] = useState<EmployeeAppraisal | null>(null);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [managerRatingNote, setManagerRatingNote] = useState('');
  const [recommendedInc, setRecommendedInc] = useState('14.5% Merit Increment');

  const isEmployeeOnly = currentRole === 'EMPLOYEE';
  const isManagerOrAdmin =
    currentRole === 'DEPT_HEAD' ||
    currentRole === 'ADMIN' ||
    currentRole === 'SUPERADMIN' ||
    currentRole === 'HR_MANAGER' ||
    currentRole === 'CEO';

  const displayAppraisals = appraisals.filter(a => {
    if (isEmployeeOnly) return a.employeeId === currentUserId;
    return true;
  });

  const activeAppraisal = displayAppraisals[0] || appraisals[0];

  const handleManagerReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAppraisal) return;
    const updated: EmployeeAppraisal = {
      ...selectedAppraisal,
      managerComments: managerRatingNote || selectedAppraisal.managerComments,
      recommendedIncrement: recommendedInc,
      status: 'Completed'
    };
    try {
      const nextAppraisals = hrService.saveAppraisal(updated);
      await api('/api/hr/portal-data/appraisals', { method: 'PUT', body: JSON.stringify({ payload: nextAppraisals }) });
      notify(`Appraisal review for ${selectedAppraisal.employeeName} was saved.`);
      setShowReviewModal(false);
      setSelectedAppraisal(null);
      await onRefresh();
    } catch (error) {
      notify(error instanceof Error ? `Appraisal could not be saved: ${error.message}` : 'Appraisal could not be saved');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* PERFORMANCE KPI STATS */}
      <div className="hrKpiGrid">
        <div className="hrKpiCard kpiBlue">
          <span className="hrKpiLabel">Active Review Cycle</span>
          <span className="hrKpiValue">Annual Review 2026</span>
          <span className="hrKpiSub">Status: Manager Evaluation Stage</span>
        </div>
        <div className="hrKpiCard kpiGreen">
          <span className="hrKpiLabel">Work Goals Completed</span>
          <span className="hrKpiValue">93.3% Complete</span>
          <span className="hrKpiSub">3 Personal Goals on Track</span>
        </div>
        <div className="hrKpiCard kpiAmber">
          <span className="hrKpiLabel">Overall Performance Rating</span>
          <span className="hrKpiValue">4.4 / 5.0 (Excellent)</span>
          <span className="hrKpiSub">Top 10% in Manufacturing Plant</span>
        </div>
        <div className="hrKpiCard kpiPurple">
          <span className="hrKpiLabel">Recommended Increment</span>
          <span className="hrKpiValue">14.5% Annual Pay Raise</span>
          <span className="hrKpiSub">Effective 01 January 2027</span>
        </div>
      </div>

      {/* OKR & GOALS CASCADE */}
      <div className="hrSectionCard">
        <div className="hrSectionHead">
          <div>
            <h3>Yearly Goals & Work Targets (2026)</h3>
            <p>Key work targets and milestones agreed between staff and department managers.</p>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {activeAppraisal?.goals.map(goal => (
            <div
              key={goal.id}
              style={{
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '8px',
                padding: '14px 18px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <span className="hrBadge info" style={{ marginRight: '8px' }}>Weightage: {goal.weightage}%</span>
                  <strong style={{ fontSize: '13px', color: '#0f172a' }}>{goal.title}</strong>
                </div>
                <strong style={{ color: '#059669', fontSize: '14px' }}>{goal.progress}%</strong>
              </div>

              {/* Progress Bar */}
              <div style={{ width: '100%', height: '8px', background: '#e2e8f0', borderRadius: '4px', overflow: 'hidden' }}>
                <div style={{ width: `${goal.progress}%`, height: '100%', background: '#123f91', borderRadius: '4px' }} />
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: '#64748b' }}>
                <span>Self Rating: <b>{goal.selfRating} / 5.0</b></span>
                <span>Manager Rating: <b>{goal.managerRating} / 5.0</b></span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* CORE COMPETENCY ASSESSMENT */}
      <div className="hrSectionCard">
        <div className="hrSectionHead">
          <div>
            <h3>360-Degree Core Competency Matrix</h3>
            <p>Evaluation across technical capabilities, team collaboration, safety compliance, and leadership.</p>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
          {[
            { name: 'Technical Competence', score: activeAppraisal?.competencies.technical || 4.8, desc: 'Loom mechanics & error diagnosis' },
            { name: 'Teamwork & Collaboration', score: activeAppraisal?.competencies.teamwork || 4.5, desc: 'Mentoring apprentices & shift coordination' },
            { name: 'Leadership & Initiative', score: activeAppraisal?.competencies.leadership || 4.0, desc: 'Handling emergency night shifts' },
            { name: 'Problem Solving & Quality', score: activeAppraisal?.competencies.problemSolving || 4.4, desc: 'Adherence to ISO 9001 specs' }
          ].map(comp => (
            <div key={comp.name} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                <strong style={{ fontSize: '13px', color: '#0f172a' }}>{comp.name}</strong>
                <span className="hrBadge success" style={{ fontSize: '12px' }}>{comp.score} / 5.0</span>
              </div>
              <p style={{ margin: 0, fontSize: '11px', color: '#64748b' }}>{comp.desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* REVIEWS & MERIT RECOMMENDATIONS */}
      <div className="hrSectionCard">
        <div className="hrSectionHead">
          <div>
            <h3>Performance Dossier & Increment Recommendation</h3>
            <p>Formal feedback from employee self-evaluation and Line Manager appraisal.</p>
          </div>

          {isManagerOrAdmin && (
            <button
              type="button"
              className="button primary"
              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
              onClick={() => {
                setSelectedAppraisal(activeAppraisal);
                setManagerRatingNote(activeAppraisal.managerComments);
                setShowReviewModal(true);
              }}
            >
              <Edit3 size={15} /> Manager Evaluation Sign-off
            </button>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
          <div style={{ background: '#f8fafc', padding: '14px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
            <span style={{ fontSize: '11px', fontWeight: 700, color: '#123f91', textTransform: 'uppercase' }}>
              Employee Self-Comments
            </span>
            <p style={{ margin: '6px 0 0', fontSize: '13px', color: '#334155', fontStyle: 'italic', lineHeight: '1.5' }}>
              &ldquo;{activeAppraisal?.selfComments}&rdquo;
            </p>
          </div>

          <div style={{ background: '#f0fdf4', padding: '14px', borderRadius: '8px', border: '1px solid #bbf7d0' }}>
            <span style={{ fontSize: '11px', fontWeight: 700, color: '#15803d', textTransform: 'uppercase' }}>
              Department Head / Manager Review & Recommendation
            </span>
            <p style={{ margin: '6px 0 0', fontSize: '13px', color: '#166534', fontWeight: 500, lineHeight: '1.5' }}>
              &ldquo;{activeAppraisal?.managerComments}&rdquo;
            </p>
            <div style={{ marginTop: '8px', borderTop: '1px solid #bbf7d0', paddingTop: '6px', display: 'flex', justifyContent: 'space-between', fontSize: '12px' }}>
              <span>Awarded Increment: <b>{activeAppraisal?.recommendedIncrement}</b></span>
              <span className="hrBadge success">{activeAppraisal?.status}</span>
            </div>
          </div>
        </div>
      </div>

      {/* MODAL: MANAGER APPRAISAL REVIEW */}
      {showReviewModal && selectedAppraisal && (
        <div className="hrModalOverlay" onClick={() => setShowReviewModal(false)}>
          <div className="hrModalContent" onClick={e => e.stopPropagation()}>
            <form onSubmit={handleManagerReviewSubmit}>
              <div className="hrModalHeader">
                <h3>Manager Appraisal Evaluation & Merit Recommendation</h3>
                <button type="button" onClick={() => setShowReviewModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                  <X size={18} />
                </button>
              </div>

              <div className="hrModalBody">
                <div style={{ background: '#f8fafc', padding: '10px 12px', borderRadius: '6px', fontSize: '13px' }}>
                  <strong>{selectedAppraisal.employeeName}</strong> &bull; {selectedAppraisal.designation} ({selectedAppraisal.department})
                </div>

                <div className="hrFormGroup">
                  <label>Recommended Merit Salary Increment</label>
                  <select value={recommendedInc} onChange={e => setRecommendedInc(e.target.value)}>
                    <option value="18.0% Outstanding Merit Increment (Grade A+)">18.0% Outstanding Merit (Grade A+)</option>
                    <option value="14.5% Merit Increment (Grade A)">14.5% Merit Increment (Grade A)</option>
                    <option value="10.0% Standard Increment (Grade B)">10.0% Standard Increment (Grade B)</option>
                    <option value="6.0% Cost of Living Adjustment (Grade C)">6.0% Cost of Living Adjustment (Grade C)</option>
                  </select>
                </div>

                <div className="hrFormGroup">
                  <label>Official Manager Review Notes & Guidance *</label>
                  <textarea
                    rows={4}
                    value={managerRatingNote}
                    onChange={e => setManagerRatingNote(e.target.value)}
                    placeholder="Enter formal performance feedback for employee records..."
                    required
                  />
                </div>
              </div>

              <div className="hrModalFooter">
                <button type="button" className="button secondary" onClick={() => setShowReviewModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="button primary">
                  Approve & Finalize Appraisal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
