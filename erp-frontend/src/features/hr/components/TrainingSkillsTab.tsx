import React, { useState } from 'react';
import { Upload, X } from 'lucide-react';
import { SKILL_MATRIX_DATA, TrainingProgram } from '../hrService';
import { api } from '../../../services/api';
import {
  HrPageHeader,
  HrMetricStrip,
  HrSubNav,
} from './HrUiPrimitives';

interface Props {
  trainings: TrainingProgram[];
  currentRole: string;
  notify: (msg: string) => void;
  onRefresh: () => void;
  currentUserId?: string;
  onBack?: () => void;
  workspaceControls?: React.ReactNode;
}

export const TrainingSkillsTab: React.FC<Props> = ({
  trainings,
  notify,
  onRefresh,
  currentUserId = 'emp-001',
  onBack,
  workspaceControls,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'workshops' | 'skills' | 'certs'>('workshops');
  const [trainingList] = useState<TrainingProgram[]>(trainings);
  const [showEnrollModal, setShowEnrollModal] = useState(false);
  const [selectedTraining, setSelectedTraining] = useState<TrainingProgram | null>(null);
  const [certificateRequesting, setCertificateRequesting] = useState(false);

  const [certificates] = useState([
    {
      id: 'cert-1',
      title: 'ISO 9001:2015 Quality Management Lead Auditor',
      issuedBy: 'TUV Austria Bureau of Certification',
      issueDate: '15 March 2024',
      validTill: '14 March 2027',
      status: 'Valid',
    },
    {
      id: 'cert-2',
      title: 'High-Speed Rapier Loom Automation Specialist',
      issuedBy: 'Toyota Industries Corporation (Japan)',
      issueDate: '10 June 2022',
      validTill: 'Lifetime',
      status: 'Valid',
    },
  ]);

  const priorityGaps = SKILL_MATRIX_DATA.filter((s) => s.gap > 0.5).length;

  const handleEnroll = async () => {
    if (!selectedTraining) return;
    try {
      await api('/api/hr/helpdesk/tickets', {
        method: 'POST',
        body: JSON.stringify({
          category: 'General Query',
          subject: `Training enrollment request: ${selectedTraining.title}`,
          description: `Employee ${currentUserId} requests enrollment in "${selectedTraining.title}". Please review availability and confirm the enrollment.`,
          priority: 'Low',
        }),
      });
      notify(`Your request to join "${selectedTraining.title}" was sent directly to HR.`);
      setShowEnrollModal(false);
      setSelectedTraining(null);
      await onRefresh();
    } catch (error) {
      notify(error instanceof Error ? `Training request could not be submitted: ${error.message}` : 'Training request could not be submitted');
    }
  };

  const requestCertificateReview = async () => {
    setCertificateRequesting(true);
    try {
      await api('/api/hr/helpdesk/tickets', {
        method: 'POST',
        body: JSON.stringify({
          category: 'Benefits & Insurance',
          subject: 'Professional certificate verification request',
          description: `Employee ${currentUserId} requests HR instructions to submit a professional certificate for verification.`,
          priority: 'Low',
        }),
      });
      notify('Certificate verification request was sent directly to HR.');
      await onRefresh();
    } catch (error) {
      notify(error instanceof Error ? `Certificate request could not be submitted: ${error.message}` : 'Certificate request could not be submitted');
    } finally {
      setCertificateRequesting(false);
    }
  };

  return (
    <>
      <HrPageHeader
        eyebrow="Learning & Capability"
        title="Training &amp; Skills"
        subtitle="Competency matrix, scheduled safety/technical workshops, and verified professional credentials."
        actions={
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {onBack && (
              <button type="button" className="hrBtnSecondary" onClick={onBack}>
                ← Back to Staff Portal
              </button>
            )}
            <button
              type="button"
              className="hrBtnSecondary"
              disabled={certificateRequesting}
              onClick={() => void requestCertificateReview()}
            >
              <Upload size={14} /> {certificateRequesting ? 'Sending…' : 'Verify Certificate'}
            </button>
          </div>
        }
        workspaceControls={workspaceControls}
      />

      <HrMetricStrip
        items={[
          { label: 'Scheduled Workshops', value: trainingList.length, hint: 'Upcoming Q4 training calendar', tone: 'primary' },
          { label: 'Completed Training Hours', value: '36 hrs (YTD)', hint: 'Target: 40 hrs annual compliance', tone: 'success' },
          { label: 'Priority Skill Gaps', value: priorityGaps, hint: `${SKILL_MATRIX_DATA.length} competency areas tracked`, tone: priorityGaps > 0 ? 'warning' : 'neutral' },
          { label: 'Verified Credentials', value: certificates.length, hint: 'Active compliance certificates', tone: 'neutral' },
        ]}
      />

      <HrSubNav
        tabs={[
          { id: 'workshops', label: 'Training Workshops', count: trainingList.length },
          { id: 'skills', label: 'Skill Matrix & Gaps', count: SKILL_MATRIX_DATA.length },
          { id: 'certs', label: 'Certifications', count: certificates.length },
        ]}
        activeTab={activeSubTab}
        onChange={(id) => setActiveSubTab(id as typeof activeSubTab)}
      />

      {activeSubTab === 'workshops' && (
        <section className="hrPanel">
          <div className="hrPanelHead">
            <div className="hrPanelTitleWrap">
              <h3>Upcoming Training Workshops</h3>
              <p>Safety briefings, loom automation courses, and management compliance programs.</p>
            </div>
          </div>
          <div className="hrTableWrap">
            <table className="hrDataTable">
              <thead>
                <tr>
                  <th>Program Title</th>
                  <th>Department</th>
                  <th>Instructor</th>
                  <th>Date &amp; Venue</th>
                  <th>Enrollment</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {trainingList.map((trn) => (
                  <tr key={trn.id}>
                    <td><strong>{trn.title}</strong></td>
                    <td className="nowrap"><span className="hrBadge neutral">{trn.department}</span></td>
                    <td className="nowrap">{trn.trainer}</td>
                    <td className="nowrap">{trn.startDate} · {trn.venue}</td>
                    <td className="nowrap">{trn.enrolledCount} / {trn.maxParticipants} seats</td>
                    <td className="nowrap"><span className="hrBadge success">{trn.status}</span></td>
                    <td className="nowrap">
                      <button
                        type="button"
                        className="hrBtnPrimary hrBtnSm"
                        onClick={() => {
                          setSelectedTraining(trn);
                          setShowEnrollModal(true);
                        }}
                      >
                        Enroll
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {activeSubTab === 'skills' && (
        <section className="hrPanel">
          <div className="hrPanelHead">
            <div className="hrPanelTitleWrap">
              <h3>Organizational Skill Matrix &amp; Gap Analysis</h3>
              <p>Benchmark role expectations against current team competency levels.</p>
            </div>
          </div>
          <div className="hrTableWrap">
            <table className="hrDataTable">
              <thead>
                <tr>
                  <th>Skill / Competency Area</th>
                  <th>Department</th>
                  <th>Category</th>
                  <th className="num">Required</th>
                  <th className="num">Current Avg</th>
                  <th className="num">Gap</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {SKILL_MATRIX_DATA.map((sk) => (
                  <tr key={sk.id}>
                    <td><strong>{sk.skillName}</strong></td>
                    <td className="nowrap">{sk.department}</td>
                    <td className="nowrap"><span className="hrBadge info">{sk.category}</span></td>
                    <td className="nowrap num"><strong>{sk.requiredLevel} / 5.0</strong></td>
                    <td className="nowrap num">{sk.averageCurrentLevel} / 5.0</td>
                    <td className="nowrap num">
                      <strong style={{ color: sk.gap > 0.5 ? 'var(--hr-danger)' : 'var(--hr-success)' }}>
                        {sk.gap > 0 ? `-${sk.gap}` : 'Optimal'}
                      </strong>
                    </td>
                    <td className="nowrap">
                      <span className={`hrBadge ${sk.gap <= 0.3 ? 'success' : sk.gap <= 0.6 ? 'warning' : 'danger'}`}>
                        {sk.gap <= 0.3 ? 'Sufficient' : sk.gap <= 0.6 ? 'Training Slated' : 'Priority Gap'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {activeSubTab === 'certs' && (
        <section className="hrPanel">
          <div className="hrPanelHead">
            <div className="hrPanelTitleWrap">
              <h3>Verified Professional Certifications</h3>
              <p>Official technical and safety compliance credentials on file.</p>
            </div>
          </div>
          <div className="hrTableWrap">
            <table className="hrDataTable">
              <thead>
                <tr>
                  <th>Credential Title</th>
                  <th>Issuing Organization</th>
                  <th>Issue Date</th>
                  <th>Valid Until</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {certificates.map((c) => (
                  <tr key={c.id}>
                    <td><strong>{c.title}</strong></td>
                    <td>{c.issuedBy}</td>
                    <td className="nowrap">{c.issueDate}</td>
                    <td className="nowrap">{c.validTill}</td>
                    <td className="nowrap"><span className="hrBadge success">{c.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ENROLL MODAL */}
      {showEnrollModal && selectedTraining && (
        <div className="hrModalOverlay" onClick={() => setShowEnrollModal(false)}>
          <div className="hrModalContent" style={{ maxWidth: 500 }} onClick={(e) => e.stopPropagation()}>
            <div className="hrModalHeader">
              <h3>Confirm Training Enrollment</h3>
              <button type="button" className="hrBtnIcon" style={{ width: 28, height: 28 }} onClick={() => setShowEnrollModal(false)}>
                <X size={16} />
              </button>
            </div>
            <div className="hrModalBody">
              <p style={{ margin: 0, fontSize: 13 }}>
                Register for <strong>{selectedTraining.title}</strong> conducted by <strong>{selectedTraining.trainer}</strong>.
              </p>
              <div className="hrKvGrid" style={{ gridTemplateColumns: '1fr' }}>
                <div className="hrKvItem">
                  <span>Scheduled Date</span>
                  <strong>{selectedTraining.startDate}</strong>
                </div>
                <div className="hrKvItem">
                  <span>Venue</span>
                  <strong>{selectedTraining.venue}</strong>
                </div>
                <div className="hrKvItem" style={{ borderBottom: 0, paddingBottom: 0 }}>
                  <span>Attendance Policy</span>
                  <strong>100% completion required for certification</strong>
                </div>
              </div>
            </div>
            <div className="hrModalFooter">
              <button type="button" className="hrBtnSecondary" onClick={() => setShowEnrollModal(false)}>
                Cancel
              </button>
              <button type="button" className="hrBtnPrimary" onClick={handleEnroll}>
                Confirm Enrollment
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
