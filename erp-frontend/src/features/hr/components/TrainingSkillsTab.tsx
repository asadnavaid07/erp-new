import React, { useState } from 'react';
import {
  GraduationCap,
  BookOpen,
  Award,
  CheckCircle,
  Plus,
  Users,
  Calendar,
  X,
  Upload
} from 'lucide-react';
import { SKILL_MATRIX_DATA, TrainingProgram } from '../hrService';
import { api } from '../../../services/api';

interface Props {
  trainings: TrainingProgram[];
  currentRole: string;
  notify: (msg: string) => void;
  onRefresh: () => void;
  currentUserId?: string;
}

export const TrainingSkillsTab: React.FC<Props> = ({
  trainings,
  currentRole,
  notify,
  onRefresh,
  currentUserId = 'emp-001'
}) => {
  const [trainingList, setTrainingList] = useState<TrainingProgram[]>(trainings);
  const [showEnrollModal, setShowEnrollModal] = useState(false);
  const [selectedTraining, setSelectedTraining] = useState<TrainingProgram | null>(null);
  const [certificateRequesting, setCertificateRequesting] = useState(false);

  const [certificates, setCertificates] = useState([
    {
      id: 'cert-1',
      title: 'ISO 9001:2015 Quality Management Lead Auditor',
      issuedBy: 'TUV Austria Bureau of Certification',
      issueDate: '15 March 2024',
      validTill: '14 March 2027',
      status: 'Valid'
    },
    {
      id: 'cert-2',
      title: 'High-Speed Rapier Loom Automation Specialist',
      issuedBy: 'Toyota Industries Corporation (Japan)',
      issueDate: '10 June 2022',
      validTill: 'Lifetime',
      status: 'Valid'
    }
  ]);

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
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* KPI STATS */}
      <div className="hrKpiGrid">
        <div className="hrKpiCard kpiBlue">
          <span className="hrKpiLabel">Scheduled Training Programs</span>
          <span className="hrKpiValue">{trainingList.length} Sessions</span>
          <span className="hrKpiSub">Upcoming for Q4 2026</span>
        </div>
        <div className="hrKpiCard kpiGreen">
          <span className="hrKpiLabel">My Completed Training Hours</span>
          <span className="hrKpiValue">36 Hours (YTD)</span>
          <span className="hrKpiSub">Target: 40 Hours per Year</span>
        </div>
        <div className="hrKpiCard kpiAmber">
          <span className="hrKpiLabel">Departmental Skill Gaps</span>
          <span className="hrKpiValue">1 Critical Gap</span>
          <span className="hrKpiSub">Fire Safety & Emergency Evacuation</span>
        </div>
        <div className="hrKpiCard kpiPurple">
          <span className="hrKpiLabel">Verified Professional Certifications</span>
          <span className="hrKpiValue">{certificates.length} Credentials</span>
          <span className="hrKpiSub">100% Active & Compliant</span>
        </div>
      </div>

      {/* SKILL MATRIX & GAP ANALYSIS */}
      <div className="hrSectionCard">
        <div className="hrSectionHead">
          <div>
            <h3>Team Skills & Capabilities</h3>
            <p>Compare required job skills with current team capabilities to plan future training.</p>
          </div>
        </div>

        <div className="hrTableContainer">
          <table className="hrTable">
            <thead>
              <tr>
                <th style={{ minWidth: '180px' }}>Skill / Competency Area</th>
                <th style={{ minWidth: '130px' }}>Department</th>
                <th style={{ minWidth: '100px' }}>Category</th>
                <th style={{ minWidth: '130px' }}>Required Level</th>
                <th style={{ minWidth: '120px' }}>Current Average</th>
                <th style={{ minWidth: '110px' }}>Skill Gap</th>
                <th style={{ minWidth: '120px' }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {SKILL_MATRIX_DATA.map(sk => (
                <tr key={sk.id}>
                  <td>
                    <strong>{sk.skillName}</strong>
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>{sk.department}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <span className="hrBadge info">{sk.category}</span>
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <strong>{sk.requiredLevel} / 5.0</strong>
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>{sk.averageCurrentLevel} / 5.0</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <strong style={{ color: sk.gap > 0.5 ? '#dc2626' : '#059669' }}>
                      {sk.gap > 0 ? `-${sk.gap}` : 'Optimized'}
                    </strong>
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <span className={`hrBadge ${sk.gap <= 0.3 ? 'success' : sk.gap <= 0.6 ? 'warning' : 'danger'}`}>
                      {sk.gap <= 0.3 ? 'Skill Sufficient' : sk.gap <= 0.6 ? 'Training Slated' : 'Priority Action'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* SCHEDULED WORKSHOPS & ENROLLMENT */}
      <div className="hrSectionCard">
        <div className="hrSectionHead">
          <div>
            <h3>Upcoming Training Workshops & Professional Development Courses</h3>
            <p>Mandatory compliance sessions and technical skill workshops.</p>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px' }}>
          {trainingList.map(trn => (
            <div key={trn.id} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '16px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <span className="hrBadge info">{trn.department}</span>
                <span className="hrBadge success">{trn.status}</span>
              </div>
              <h4 style={{ margin: 0, fontSize: '14px', color: '#0f172a' }}>{trn.title}</h4>
              <p style={{ margin: 0, fontSize: '12px', color: '#64748b' }}>Instructor: <b>{trn.trainer}</b></p>
              <div style={{ fontSize: '12px', color: '#475569', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                <span>Date: <b>{trn.startDate}</b> &bull; Venue: {trn.venue}</span>
                <span>Seats Filled: <b>{trn.enrolledCount} / {trn.maxParticipants}</b></span>
              </div>
              <div style={{ marginTop: '8px', borderTop: '1px solid #e2e8f0', paddingTop: '8px' }}>
                <button
                  type="button"
                  className="button primary"
                  style={{ width: '100%', padding: '6px 12px', fontSize: '12px' }}
                  onClick={() => {
                    setSelectedTraining(trn);
                    setShowEnrollModal(true);
                  }}
                >
                  Enroll in Workshop
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* EMPLOYEE CERTIFICATE VAULT */}
      <div className="hrSectionCard">
        <div className="hrSectionHead">
          <div>
            <h3>My Verified Professional Certifications</h3>
            <p>Official certifications and compliance credentials on file.</p>
          </div>
          <button
            type="button"
            className="button secondary"
            style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
            disabled={certificateRequesting}
            onClick={() => void requestCertificateReview()}
          >
            <Upload size={15} /> {certificateRequesting ? 'Sending…' : 'Request Certificate Verification'}
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '14px' }}>
          {certificates.map(c => (
            <div key={c.id} style={{ background: '#ffffff', border: '1px solid #cbd5e1', borderLeft: '4px solid #059669', borderRadius: '8px', padding: '14px' }}>
              <strong style={{ fontSize: '13px', color: '#0f172a', display: 'block' }}>{c.title}</strong>
              <small style={{ color: '#64748b', display: 'block', marginTop: '2px' }}>Issued By: {c.issuedBy}</small>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#475569', marginTop: '8px' }}>
                <span>Issued: {c.issueDate}</span>
                <span className="hrBadge success">{c.status}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ENROLL MODAL */}
      {showEnrollModal && selectedTraining && (
        <div className="hrModalOverlay" onClick={() => setShowEnrollModal(false)}>
          <div className="hrModalContent" style={{ maxWidth: '500px' }} onClick={e => e.stopPropagation()}>
            <div className="hrModalHeader">
              <h3>Confirm Training Enrollment</h3>
              <button type="button" onClick={() => setShowEnrollModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>
            <div className="hrModalBody">
              <p style={{ margin: 0, fontSize: '13px', color: '#334155' }}>
                You are about to register for <b>{selectedTraining.title}</b> conducted by <b>{selectedTraining.trainer}</b>.
              </p>
              <div style={{ background: '#f8fafc', padding: '12px', borderRadius: '6px', fontSize: '12px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <span>Date: <b>{selectedTraining.startDate}</b></span>
                <span>Venue: <b>{selectedTraining.venue}</b></span>
                <span>Attendance Requirement: 100% Mandatory for certificate issue</span>
              </div>
            </div>
            <div className="hrModalFooter">
              <button type="button" className="button secondary" onClick={() => setShowEnrollModal(false)}>
                Cancel
              </button>
              <button type="button" className="button primary" onClick={handleEnroll}>
                Confirm Enrollment
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
