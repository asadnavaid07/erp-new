import React, { useState, useMemo } from 'react';
import { Edit3, X } from 'lucide-react';
import { EmployeeAppraisal, hrService } from '../hrService';
import { api } from '../../../services/api';
import {
  HrPageHeader,
  HrMetricStrip,
  HrSubNav,
  HrEmptyState,
} from './HrUiPrimitives';

interface Props {
  appraisals: EmployeeAppraisal[];
  currentRole: string;
  onRefresh: () => void;
  notify: (msg: string) => void;
  currentUserId?: string;
  onBack?: () => void;
  workspaceControls?: React.ReactNode;
}

export const PerformanceManagementTab: React.FC<Props> = ({
  appraisals,
  currentRole,
  onRefresh,
  notify,
  currentUserId = 'emp-001',
  onBack,
  workspaceControls,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'goals' | 'competencies'>('goals');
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
    currentRole === 'HR_OFFICER' ||
    currentRole === 'CEO';

  const displayAppraisals = useMemo(
    () => appraisals.filter((a) => (isEmployeeOnly ? a.employeeId === currentUserId : true)),
    [appraisals, isEmployeeOnly, currentUserId]
  );

  const activeAppraisal = displayAppraisals[0] || appraisals[0];

  const avgGoalProgress = useMemo(() => {
    const goals = activeAppraisal?.goals || [];
    if (!goals.length) return '93%';
    return `${Math.round(goals.reduce((s, g) => s + (g.progress || 0), 0) / goals.length)}%`;
  }, [activeAppraisal]);

  const avgCompetency = useMemo(() => {
    if (!activeAppraisal?.competencies) return '4.4';
    const c = activeAppraisal.competencies;
    return ((c.technical + c.teamwork + c.leadership + c.problemSolving) / 4).toFixed(1);
  }, [activeAppraisal]);

  const handleManagerReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAppraisal) return;
    const updated: EmployeeAppraisal = {
      ...selectedAppraisal,
      managerComments: managerRatingNote || selectedAppraisal.managerComments,
      recommendedIncrement: recommendedInc,
      status: 'Completed',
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
    <>
      <HrPageHeader
        eyebrow="Performance & OKRs"
        title="Performance Reviews"
        subtitle="Annual goal tracking, 360-degree competency scoring, and merit increment recommendations."
        actions={
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {onBack && (
              <button type="button" className="hrBtnSecondary" onClick={onBack}>
                ← Back to Staff Portal
              </button>
            )}
            {isManagerOrAdmin && activeAppraisal ? (
              <button
                type="button"
                className="hrBtnPrimary"
                onClick={() => {
                  setSelectedAppraisal(activeAppraisal);
                  setManagerRatingNote(activeAppraisal.managerComments);
                  setShowReviewModal(true);
                }}
              >
                <Edit3 size={14} /> Manager Evaluation Sign-off
              </button>
            ) : null}
          </div>
        }
        workspaceControls={workspaceControls}
      />

      <HrMetricStrip
        items={[
          { label: 'Active Review Cycle', value: 'Annual Review 2026', hint: `Status: ${activeAppraisal?.status || 'In Review'}`, tone: 'primary' },
          { label: 'Goal Completion', value: avgGoalProgress, hint: `${activeAppraisal?.goals.length ?? 0} assigned targets`, tone: 'success' },
          { label: 'Overall Rating', value: `${avgCompetency} / 5.0`, hint: '360-degree core competency mean', tone: 'neutral' },
          { label: 'Recommended Increment', value: activeAppraisal?.recommendedIncrement || 'Pending', hint: 'Effective 01 Jan 2027', tone: 'primary' },
        ]}
      />

      <HrSubNav
        tabs={[
          { id: 'goals', label: 'Goals & Targets', count: activeAppraisal?.goals.length ?? 0 },
          { id: 'competencies', label: 'Competencies & Sign-off' },
        ]}
        activeTab={activeSubTab}
        onChange={(id) => setActiveSubTab(id as typeof activeSubTab)}
        rightSlot={
          activeAppraisal ? (
            <span className="hrBadge neutral">
              {activeAppraisal.employeeName} · {activeAppraisal.department}
            </span>
          ) : undefined
        }
      />

      {!activeAppraisal ? (
        <section className="hrPanel">
          <HrEmptyState title="No performance appraisals found" description="No appraisal dossiers are scheduled for your account." />
        </section>
      ) : activeSubTab === 'goals' ? (
        <section className="hrPanel">
          <div className="hrPanelHead">
            <div className="hrPanelTitleWrap">
              <h3>Annual Objectives &amp; Key Results (2026)</h3>
              <p>Individual milestones agreed between employee and department head.</p>
            </div>
          </div>

          <div className="hrTableWrap">
            <table className="hrDataTable">
              <thead>
                <tr>
                  <th>Goal Title</th>
                  <th className="num">Weightage</th>
                  <th style={{ minWidth: 160 }}>Progress</th>
                  <th className="num">Self Rating</th>
                  <th className="num">Manager Rating</th>
                </tr>
              </thead>
              <tbody>
                {activeAppraisal.goals.map((goal) => (
                  <tr key={goal.id}>
                    <td><strong>{goal.title}</strong></td>
                    <td className="nowrap num"><span className="hrBadge info">{goal.weightage}%</span></td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <div className="hrProgressTrack" style={{ flex: 1 }}>
                          <div className="hrProgressFill" style={{ width: `${goal.progress}%` }} />
                        </div>
                        <strong style={{ fontSize: 12, color: 'var(--hr-ink-strong)', minWidth: 34 }}>{goal.progress}%</strong>
                      </div>
                    </td>
                    <td className="nowrap num">{goal.selfRating} / 5.0</td>
                    <td className="nowrap num"><strong>{goal.managerRating} / 5.0</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <div className="hrSplitEqual">
          <section className="hrPanel">
            <div className="hrPanelHead">
              <div className="hrPanelTitleWrap">
                <h3>360-Degree Core Competency Scores</h3>
                <p>Assessed across operational execution, teamwork, safety compliance, and initiative.</p>
              </div>
            </div>
            <div className="hrPanelBody">
              <div className="hrKvGrid" style={{ gridTemplateColumns: '1fr' }}>
                {[
                  { name: 'Technical Competence', score: activeAppraisal.competencies.technical, desc: 'Loom mechanics & error diagnosis' },
                  { name: 'Teamwork & Collaboration', score: activeAppraisal.competencies.teamwork, desc: 'Mentoring apprentices & shift coordination' },
                  { name: 'Leadership & Initiative', score: activeAppraisal.competencies.leadership, desc: 'Handling emergency shifts & escalations' },
                  { name: 'Problem Solving & Quality', score: activeAppraisal.competencies.problemSolving, desc: 'Adherence to ISO 9001 quality tolerances' },
                ].map((comp) => (
                  <div key={comp.name} className="hrKvItem" style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <strong style={{ display: 'block' }}>{comp.name}</strong>
                      <span style={{ fontSize: 11.5 }}>{comp.desc}</span>
                    </div>
                    <span className="hrBadge success">{comp.score} / 5.0</span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className="hrPanel">
            <div className="hrPanelHead">
              <div className="hrPanelTitleWrap">
                <h3>Appraisal Sign-Off &amp; Feedback</h3>
                <p>Self-assessment commentary and formal manager recommendation.</p>
              </div>
              <span className="hrBadge success">{activeAppraisal.status}</span>
            </div>
            <div className="hrPanelBody" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="hrKvItem">
                <span>Employee Self-Assessment</span>
                <p style={{ margin: '4px 0 0', fontSize: 12.5, lineHeight: 1.55, color: 'var(--hr-ink)' }}>
                  &ldquo;{activeAppraisal.selfComments}&rdquo;
                </p>
              </div>
              <div className="hrKvItem">
                <span>Manager Evaluation Notes</span>
                <p style={{ margin: '4px 0 0', fontSize: 12.5, lineHeight: 1.55, color: 'var(--hr-ink-strong)' }}>
                  &ldquo;{activeAppraisal.managerComments}&rdquo;
                </p>
              </div>
              <div className="hrKvItem" style={{ borderBottom: 0, paddingBottom: 0 }}>
                <span>Recommended Compensation Action</span>
                <strong style={{ color: 'var(--hr-primary)' }}>{activeAppraisal.recommendedIncrement}</strong>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* MODAL: MANAGER APPRAISAL REVIEW */}
      {showReviewModal && selectedAppraisal && (
        <div className="hrModalOverlay" onClick={() => setShowReviewModal(false)}>
          <div className="hrModalContent" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleManagerReviewSubmit}>
              <div className="hrModalHeader">
                <h3>Manager Appraisal Evaluation &amp; Merit Recommendation</h3>
                <button type="button" className="hrBtnIcon" style={{ width: 28, height: 28 }} onClick={() => setShowReviewModal(false)}>
                  <X size={16} />
                </button>
              </div>

              <div className="hrModalBody">
                <div style={{ padding: '10px 12px', background: 'var(--hr-surface-alt)', border: '1px solid var(--hr-border-subtle)', borderRadius: 6, fontSize: 13 }}>
                  <strong>{selectedAppraisal.employeeName}</strong> · {selectedAppraisal.designation} ({selectedAppraisal.department})
                </div>

                <div className="hrFormGroup">
                  <label>Recommended Merit Salary Increment</label>
                  <select value={recommendedInc} onChange={(e) => setRecommendedInc(e.target.value)}>
                    <option value="18.0% Outstanding Merit Increment (Grade A+)">18.0% Outstanding Merit (Grade A+)</option>
                    <option value="14.5% Merit Increment (Grade A)">14.5% Merit Increment (Grade A)</option>
                    <option value="10.0% Standard Increment (Grade B)">10.0% Standard Increment (Grade B)</option>
                    <option value="6.0% Cost of Living Adjustment (Grade C)">6.0% Cost of Living Adjustment (Grade C)</option>
                  </select>
                </div>

                <div className="hrFormGroup">
                  <label>Official Manager Review Notes &amp; Guidance *</label>
                  <textarea
                    rows={4}
                    value={managerRatingNote}
                    onChange={(e) => setManagerRatingNote(e.target.value)}
                    placeholder="Enter formal performance feedback for employee records..."
                    required
                  />
                </div>
              </div>

              <div className="hrModalFooter">
                <button type="button" className="hrBtnSecondary" onClick={() => setShowReviewModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="hrBtnPrimary">
                  Approve &amp; Finalize Appraisal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
