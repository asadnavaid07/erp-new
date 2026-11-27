import React, { useState } from 'react';
import {
  Calendar,
  CheckCircle,
  XCircle,
  Clock,
  Plus,
  FileText,
  DollarSign,
  AlertTriangle,
  X,
  UserCheck,
  Download,
  Printer
} from 'lucide-react';
import { LeaveRecord } from '../hrService';
import { api } from '../../../services/api';
import { exportLeavesToExcel, exportLeavesToPdf } from '../exportUtils';

interface Props {
  leaves: LeaveRecord[];
  currentRole: string;
  onRefresh: () => void;
  notify: (msg: string) => void;
  currentUserId?: string;
}

export const LeaveManagementTab: React.FC<Props> = ({
  leaves,
  currentRole,
  onRefresh,
  notify,
  currentUserId = 'emp-001'
}) => {
  const [showApplyModal, setShowApplyModal] = useState(false);
  const [leaveType, setLeaveType] = useState<LeaveRecord['leaveType']>('Annual Leave');
  const [startDate, setStartDate] = useState('2026-11-24');
  const [endDate, setEndDate] = useState('2026-11-26');
  const [isHalfDay, setIsHalfDay] = useState(false);
  const [reason, setReason] = useState('');
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const isEmployeeOnly = currentRole === 'EMPLOYEE';
  const isApprover =
    currentRole === 'ADMIN' ||
    currentRole === 'HR_OFFICER' ||
    currentRole === 'SUPERADMIN' ||
    currentRole === 'HR_MANAGER' ||
    currentRole === 'CEO' ||
    currentRole === 'CFO' ||
    currentRole === 'FINANCE';

  // Live balances for demo user Tariq Khan
  const balances = {
    annual: { total: 14, used: 5, balance: 9 },
    casual: { total: 10, used: 2, balance: 8 },
    sick: { total: 8, used: 1, balance: 7 },
    compOff: { total: 3, used: 1, balance: 2 }
  };

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      notify('Please enter a reason for your leave application');
      return;
    }

    const start = new Date(startDate);
    const end = new Date(endDate);
    const diffDays = Math.max(1, Math.round((end.getTime() - start.getTime()) / (1000 * 3600 * 24)) + 1);
    const totalDays = isHalfDay ? 0.5 : diffDays;

    try {
      await api<LeaveRecord>('/api/hr/leave-requests', {
        method: 'POST',
        body: JSON.stringify({
          leave_type: leaveType,
          start_date: startDate,
          end_date: endDate,
          is_half_day: isHalfDay,
          reason: reason.trim(),
        }),
      });
      notify(`Leave application for ${totalDays} day(s) was sent directly to HR.`);
      setShowApplyModal(false);
      setReason('');
      await onRefresh();
    } catch (error) {
      notify(error instanceof Error ? `Leave request could not be submitted: ${error.message}` : 'Leave request could not be submitted');
    }
  };

  const handleApprove = async (leaveId: string, empName: string) => {
    try {
      await api<LeaveRecord>(`/api/hr/leave-requests/${encodeURIComponent(leaveId)}`, {
        method: 'PATCH', body: JSON.stringify({ status: 'Approved' }),
      });
      notify(`Leave for ${empName} approved successfully.`);
      await onRefresh();
    } catch (error) {
      notify(error instanceof Error ? `Leave could not be approved: ${error.message}` : 'Leave could not be approved');
    }
  };

  const handleReject = async () => {
    if (!rejectId) return;
    try {
      await api<LeaveRecord>(`/api/hr/leave-requests/${encodeURIComponent(rejectId)}`, {
        method: 'PATCH', body: JSON.stringify({ status: 'Rejected', reason: rejectReason.trim() || 'Not approved' }),
      });
      notify('Leave application rejected.');
      setRejectId(null);
      setRejectReason('');
      await onRefresh();
    } catch (error) {
      notify(error instanceof Error ? `Leave could not be rejected: ${error.message}` : 'Leave could not be rejected');
    }
  };

  // Leave applications are routed directly to HR for review.
  const pendingApprovals = leaves.filter(l => l.status === 'Pending Approval');
  const myLeaves = leaves.filter(l => (isEmployeeOnly ? l.employeeId === currentUserId : true));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* LEAVE BALANCE CARDS */}
      <div className="hrKpiGrid">
        <div className="hrKpiCard kpiBlue">
          <span className="hrKpiLabel">Annual / Privilege Leave</span>
          <span className="hrKpiValue">{balances.annual.balance} Days Left</span>
          <span className="hrKpiSub">Quota: {balances.annual.total} &bull; Used: {balances.annual.used}</span>
        </div>
        <div className="hrKpiCard kpiGreen">
          <span className="hrKpiLabel">Casual Leave</span>
          <span className="hrKpiValue">{balances.casual.balance} Days Left</span>
          <span className="hrKpiSub">Quota: {balances.casual.total} &bull; Used: {balances.casual.used}</span>
        </div>
        <div className="hrKpiCard kpiAmber">
          <span className="hrKpiLabel">Sick Leave (Medical)</span>
          <span className="hrKpiValue">{balances.sick.balance} Days Left</span>
          <span className="hrKpiSub">Quota: {balances.sick.total} &bull; Used: {balances.sick.used}</span>
        </div>
        <div className="hrKpiCard kpiPurple">
          <span className="hrKpiLabel">Compensatory Off (Comp-Off)</span>
          <span className="hrKpiValue">{balances.compOff.balance} Days Available</span>
          <span className="hrKpiSub">Earned from Weekend/Holiday Shifts</span>
        </div>
      </div>

      {/* ACTION BAR */}
      <div className="hrSectionCard" style={{ padding: '16px 20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '16px' }}>Leave & Absence Management</h3>
            <p style={{ margin: '2px 0 0', fontSize: '13px', color: '#64748b' }}>
              Submit leave requests directly to HR and follow their decision here.
            </p>
          </div>
          <button
            type="button"
            className="button primary"
            style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
            onClick={() => setShowApplyModal(true)}
          >
            <Plus size={16} /> Apply for Leave
          </button>
        </div>
      </div>

      {/* HR REVIEW INBOX */}
      {isApprover && pendingApprovals.length > 0 && (
        <div className="hrSectionCard" style={{ borderLeft: '4px solid #d97706', background: 'linear-gradient(to right, #fffdfa 0%, #ffffff 12%)' }}>
          <div className="hrSectionHead">
            <div>
              <h3 style={{ color: '#b45309', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Clock size={16} /> Leave Applications Awaiting HR Review
                <span className="hrBadge warning" style={{ fontSize: '11px' }}>{pendingApprovals.length} Pending</span>
              </h3>
              <p>Employee requests arrive here directly for HR review.</p>
            </div>
          </div>

          <div className="hrTableContainer">
            <table className="hrTable">
              <thead>
                <tr>
                  <th style={{ minWidth: '130px' }}>Applicant</th>
                  <th style={{ minWidth: '120px' }}>Department</th>
                  <th style={{ minWidth: '110px' }}>Leave Type</th>
                  <th style={{ minWidth: '170px' }}>Duration</th>
                  <th style={{ minWidth: '90px' }}>Total Days</th>
                  <th style={{ minWidth: '220px' }}>Reason</th>
                  <th style={{ minWidth: '140px' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pendingApprovals.map(l => (
                  <tr key={l.id}>
                    <td>
                      <strong>{l.employeeName}</strong>
                    </td>
                    <td>{l.department}</td>
                    <td>
                      <span className="hrBadge info">{l.leaveType}</span>
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {l.startDate} &rarr; {l.endDate}
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <strong>{l.totalDays} Day(s)</strong>
                    </td>
                    <td style={{ minWidth: '220px', maxWidth: '340px', whiteSpace: 'normal', wordBreak: 'break-word' }}>
                      {l.reason}
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button
                          type="button"
                          className="button primary"
                          style={{ padding: '4px 8px', fontSize: '11px', background: '#059669', borderColor: '#059669', whiteSpace: 'nowrap' }}
                          onClick={() => handleApprove(l.id, l.employeeName)}
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          className="button secondary"
                          style={{ padding: '4px 8px', fontSize: '11px', color: '#dc2626', whiteSpace: 'nowrap' }}
                          onClick={() => setRejectId(l.id)}
                        >
                          Reject
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* LEAVE HISTORY / LEDGER TABLE */}
      <div className="hrSectionCard">
        <div className="hrSectionHead" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <h3>{isEmployeeOnly ? 'My Leave Application History' : 'All Leave Applications & Requests'}</h3>
            <p>Official ledger of leave applications, approved dates, and approver audit notes.</p>
          </div>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <button
              type="button"
              className="button secondary"
              onClick={() => {
                exportLeavesToExcel(myLeaves);
                notify('Leave records downloaded as Excel (.xlsx)');
              }}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '6px 11px', fontSize: '12px' }}
              title="Download Leave Records as Excel (.xlsx)"
            >
              <Download size={13} /> Download Excel
            </button>
            <button
              type="button"
              className="button secondary"
              onClick={() => exportLeavesToPdf(myLeaves)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '6px 11px', fontSize: '12px' }}
              title="Download / Print Leave Records as PDF"
            >
              <Printer size={13} /> Download PDF
            </button>
          </div>
        </div>

        <div className="hrTableContainer">
          <table className="hrTable">
            <thead>
              <tr>
                <th style={{ minWidth: '110px' }}>Applied On</th>
                <th style={{ minWidth: '140px' }}>Employee</th>
                <th style={{ minWidth: '110px' }}>Leave Type</th>
                <th style={{ minWidth: '105px' }}>From Date</th>
                <th style={{ minWidth: '105px' }}>To Date</th>
                <th style={{ minWidth: '70px' }}>Days</th>
                <th style={{ minWidth: '220px' }}>Reason</th>
                <th style={{ minWidth: '160px' }}>Approved By</th>
                <th style={{ minWidth: '110px' }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {myLeaves.map(rec => (
                <tr key={rec.id}>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <small style={{ color: '#64748b' }}>{rec.appliedOn}</small>
                  </td>
                  <td>
                    <strong>{rec.employeeName}</strong>
                    <br />
                    <small style={{ color: '#64748b' }}>{rec.department}</small>
                  </td>
                  <td>
                    <span className="hrBadge info">{rec.leaveType}</span>
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>{rec.startDate}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{rec.endDate}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <strong>{rec.totalDays}</strong>
                  </td>
                  <td style={{ minWidth: '220px', maxWidth: '340px', whiteSpace: 'normal', wordBreak: 'break-word' }}>
                    {rec.reason}
                  </td>
                  <td>
                    {rec.approvedBy ? (
                      <span style={{ fontSize: '12px', color: '#059669', fontWeight: 600 }}>{rec.approvedBy}</span>
                    ) : (
                      <span style={{ fontSize: '12px', color: '#d97706' }}>Pending HR</span>
                    )}
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <span
                      className={`hrBadge ${
                        rec.status === 'Approved' ? 'success' : rec.status === 'Pending Approval' ? 'warning' : 'danger'
                      }`}
                    >
                      {rec.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL: APPLY FOR LEAVE */}
      {showApplyModal && (
        <div className="hrModalOverlay" onClick={() => setShowApplyModal(false)}>
          <div className="hrModalContent" onClick={e => e.stopPropagation()}>
            <form onSubmit={handleApply}>
              <div className="hrModalHeader">
                <h3>Submit Formal Leave Application</h3>
                <button type="button" onClick={() => setShowApplyModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                  <X size={18} />
                </button>
              </div>

              <div className="hrModalBody">
                <div className="hrFormGroup">
                  <label>Leave Type *</label>
                  <select value={leaveType} onChange={e => setLeaveType(e.target.value as any)}>
                    <option value="Annual Leave">Annual / Privilege Leave (9 days remaining)</option>
                    <option value="Casual Leave">Casual Leave (8 days remaining)</option>
                    <option value="Sick Leave">Sick Leave (Medical) (7 days remaining)</option>
                    <option value="Compensatory Off">Compensatory Off (2 days remaining)</option>
                    <option value="Unpaid Leave">Leave Without Pay (LWP)</option>
                  </select>
                </div>

                <div className="hrFormRow">
                  <div className="hrFormGroup">
                    <label>Start Date *</label>
                    <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} required />
                  </div>
                  <div className="hrFormGroup">
                    <label>End Date *</label>
                    <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} required />
                  </div>
                </div>

                <div style={{ background: '#f8fafc', padding: '10px 12px', borderRadius: '6px', fontSize: '12px' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                    <input type="checkbox" checked={isHalfDay} onChange={e => setIsHalfDay(e.target.checked)} />
                    Half-Day Leave (Morning / Afternoon shift only - counts as 0.5 day)
                  </label>
                </div>

                <div className="hrFormGroup">
                  <label>Reason / Purpose of Absence *</label>
                  <textarea
                    rows={3}
                    value={reason}
                    onChange={e => setReason(e.target.value)}
                    placeholder="e.g. Attending family function, medical appointment, emergency..."
                    required
                  />
                </div>
              </div>

              <div className="hrModalFooter">
                <button type="button" className="button secondary" onClick={() => setShowApplyModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="button primary">
                  Submit to HR
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: REJECT REASON */}
      {rejectId && (
        <div className="hrModalOverlay" onClick={() => setRejectId(null)}>
          <div className="hrModalContent" style={{ maxWidth: '440px' }} onClick={e => e.stopPropagation()}>
            <div className="hrModalHeader">
              <h3>Reject Leave Application</h3>
              <button type="button" onClick={() => setRejectId(null)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>
            <div className="hrModalBody">
              <div className="hrFormGroup">
                <label>Reason for Rejection *</label>
                <textarea
                  rows={3}
                  value={rejectReason}
                  onChange={e => setRejectReason(e.target.value)}
                  placeholder="e.g. Critical shift coverage required, please reschedule..."
                  required
                />
              </div>
            </div>
            <div className="hrModalFooter">
              <button type="button" className="button secondary" onClick={() => setRejectId(null)}>
                Cancel
              </button>
              <button type="button" className="button primary" style={{ background: '#dc2626', borderColor: '#dc2626' }} onClick={handleReject}>
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
