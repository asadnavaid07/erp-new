import React, { useState, useMemo } from 'react';
import {
  CheckCircle,
  XCircle,
  Plus,
  X,
  Download,
  Printer,
  Search,
} from 'lucide-react';
import { LeaveRecord } from '../hrService';
import { api } from '../../../services/api';
import { exportLeavesToExcel, exportLeavesToPdf } from '../exportUtils';
import {
  HrPageHeader,
  HrMetricStrip,
  HrSubNav,
  HrFilterToolbar,
  HrPagination,
  HrEmptyState,
} from './HrUiPrimitives';

interface Props {
  leaves: LeaveRecord[];
  currentRole: string;
  onRefresh: () => void;
  notify: (msg: string) => void;
  currentUserId?: string;
  workspaceControls?: React.ReactNode;
}

export const LeaveManagementTab: React.FC<Props> = ({
  leaves,
  currentRole,
  onRefresh,
  notify,
  currentUserId = 'emp-001',
  workspaceControls,
}) => {
  const isEmployeeOnly = currentRole === 'EMPLOYEE';
  const isApprover =
    currentRole === 'ADMIN' ||
    currentRole === 'HR_OFFICER' ||
    currentRole === 'SUPERADMIN' ||
    currentRole === 'HR_MANAGER' ||
    currentRole === 'CEO' ||
    currentRole === 'CFO' ||
    currentRole === 'FINANCE';

  const pendingApprovals = useMemo(() => leaves.filter((l) => l.status === 'Pending Approval'), [leaves]);
  const [activeTab, setActiveTab] = useState<'ledger' | 'approvals'>(
    isApprover && pendingApprovals.length > 0 ? 'approvals' : 'ledger'
  );

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [page, setPage] = useState(1);
  const pageSize = 12;

  const [showApplyModal, setShowApplyModal] = useState(false);
  const [leaveType, setLeaveType] = useState<LeaveRecord['leaveType']>('Annual Leave');
  const [startDate, setStartDate] = useState('2026-11-24');
  const [endDate, setEndDate] = useState('2026-11-26');
  const [isHalfDay, setIsHalfDay] = useState(false);
  const [reason, setReason] = useState('');
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const balances = {
    annual: { total: 14, used: 5, balance: 9 },
    casual: { total: 10, used: 2, balance: 8 },
    sick: { total: 8, used: 1, balance: 7 },
    compOff: { total: 3, used: 1, balance: 2 },
  };

  const myLeaves = useMemo(() => {
    const q = search.toLowerCase();
    return leaves.filter((l) => {
      if (isEmployeeOnly && l.employeeId !== currentUserId) return false;
      if (typeFilter !== 'All' && l.leaveType !== typeFilter) return false;
      if (statusFilter !== 'All' && l.status !== statusFilter) return false;
      if (
        q &&
        !l.employeeName.toLowerCase().includes(q) &&
        !l.department.toLowerCase().includes(q) &&
        !l.reason.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [leaves, isEmployeeOnly, currentUserId, typeFilter, statusFilter, search]);

  const totalPages = Math.max(1, Math.ceil(myLeaves.length / pageSize));
  const pagedLeaves = useMemo(
    () => myLeaves.slice((page - 1) * pageSize, page * pageSize),
    [myLeaves, page]
  );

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
        method: 'PATCH',
        body: JSON.stringify({ status: 'Approved' }),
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
        method: 'PATCH',
        body: JSON.stringify({ status: 'Rejected', reason: rejectReason.trim() || 'Not approved' }),
      });
      notify('Leave application rejected.');
      setRejectId(null);
      setRejectReason('');
      await onRefresh();
    } catch (error) {
      notify(error instanceof Error ? `Leave could not be rejected: ${error.message}` : 'Leave could not be rejected');
    }
  };

  return (
    <>
      <HrPageHeader
        eyebrow="Leave & Time Off"
        title="Leave Requests &amp; Balances"
        subtitle="Annual leave allowances, time-off applications, and HR approval workflow."
        actions={
          <>
            <button
              type="button"
              className="hrBtnSecondary"
              onClick={() => {
                exportLeavesToExcel(myLeaves);
                notify('Leave ledger exported to Excel.');
              }}
            >
              <Download size={14} /> Excel
            </button>
            <button
              type="button"
              className="hrBtnSecondary"
              onClick={() => {
                exportLeavesToPdf(myLeaves);
                notify('Leave PDF report opened.');
              }}
            >
              <Printer size={14} /> PDF
            </button>
            <button type="button" className="hrBtnPrimary" onClick={() => setShowApplyModal(true)}>
              <Plus size={14} /> Apply for Leave
            </button>
          </>
        }
        workspaceControls={workspaceControls}
      />

      <HrMetricStrip
        items={[
          { label: 'Annual / Privilege', value: `${balances.annual.balance} Days Left`, hint: `${balances.annual.used} used of ${balances.annual.total}`, tone: 'primary' },
          { label: 'Casual Leave', value: `${balances.casual.balance} Days Left`, hint: `${balances.casual.used} used of ${balances.casual.total}`, tone: 'success' },
          { label: 'Sick / Medical', value: `${balances.sick.balance} Days Left`, hint: `${balances.sick.used} used of ${balances.sick.total}`, tone: 'neutral' },
          { label: 'Compensatory Off', value: `${balances.compOff.balance} Days Available`, hint: 'Earned from holiday shifts', tone: 'neutral' },
        ]}
      />

      {isApprover && (
        <HrSubNav
          tabs={[
            { id: 'approvals', label: 'Approval Inbox', count: pendingApprovals.length },
            { id: 'ledger', label: 'Leave History Ledger', count: myLeaves.length },
          ]}
          activeTab={activeTab}
          onChange={(id) => setActiveTab(id as typeof activeTab)}
        />
      )}

      {isApprover && activeTab === 'approvals' ? (
        <section className="hrPanel">
          <div className="hrPanelHead">
            <div className="hrPanelTitleWrap">
              <h3>Pending Leave Approvals</h3>
              <p>Applications routed to HR requiring formal approval or rejection.</p>
            </div>
          </div>

          {pendingApprovals.length === 0 ? (
            <HrEmptyState
              title="All caught up"
              description="There are no leave requests awaiting your review."
              action={
                <button type="button" className="hrBtnSecondary hrBtnSm" onClick={() => setActiveTab('ledger')}>
                  View Leave History
                </button>
              }
            />
          ) : (
            <div className="hrTableWrap">
              <table className="hrDataTable">
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th>Department</th>
                    <th>Type</th>
                    <th>Duration</th>
                    <th>Dates</th>
                    <th>Reason</th>
                    <th>Decision</th>
                  </tr>
                </thead>
                <tbody>
                  {pendingApprovals.map((req) => (
                    <tr key={req.id}>
                      <td className="nowrap"><strong>{req.employeeName}</strong></td>
                      <td className="nowrap">{req.department}</td>
                      <td className="nowrap"><span className="hrBadge info">{req.leaveType}</span></td>
                      <td className="nowrap"><strong>{req.totalDays}d</strong> {req.isHalfDay ? '(Half)' : ''}</td>
                      <td className="nowrap">{req.startDate} → {req.endDate}</td>
                      <td style={{ minWidth: 200, maxWidth: 320 }}>{req.reason}</td>
                      <td className="nowrap">
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button type="button" className="hrBtnPrimary hrBtnSm" onClick={() => handleApprove(req.id, req.employeeName)}>
                            <CheckCircle size={12} /> Approve
                          </button>
                          <button type="button" className="hrBtnDanger hrBtnSm" onClick={() => setRejectId(req.id)}>
                            <XCircle size={12} /> Reject
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : (
        <section className="hrPanel">
          <HrFilterToolbar
            left={
              <>
                <div className="hrSearchField">
                  <Search size={14} />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Search employee, department, or reason..."
                  />
                </div>
                <select
                  className="hrSelectCompact"
                  value={typeFilter}
                  onChange={(e) => {
                    setTypeFilter(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="All">All Leave Types</option>
                  <option value="Annual Leave">Annual Leave</option>
                  <option value="Casual Leave">Casual Leave</option>
                  <option value="Sick Leave">Sick Leave</option>
                  <option value="Compensatory Off">Compensatory Off</option>
                  <option value="Unpaid Leave">Unpaid Leave</option>
                </select>
                <select
                  className="hrSelectCompact"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="All">All Statuses</option>
                  <option value="Pending Approval">Pending Approval</option>
                  <option value="Approved">Approved</option>
                  <option value="Rejected">Rejected</option>
                </select>
              </>
            }
          />

          {pagedLeaves.length === 0 ? (
            <HrEmptyState
              title="No leave records found"
              description="Submit a leave application or adjust your filters."
              action={
                <button type="button" className="hrBtnPrimary hrBtnSm" onClick={() => setShowApplyModal(true)}>
                  Apply for Leave
                </button>
              }
            />
          ) : (
            <div className="hrTableWrap">
              <table className="hrDataTable">
                <thead>
                  <tr>
                    <th>Applied On</th>
                    <th>Employee</th>
                    <th>Leave Type</th>
                    <th>Start Date</th>
                    <th>End Date</th>
                    <th className="num">Days</th>
                    <th>Reason</th>
                    <th>Reviewed By</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedLeaves.map((rec) => (
                    <tr key={rec.id}>
                      <td className="nowrap" style={{ color: 'var(--hr-muted)' }}>{rec.appliedOn}</td>
                      <td>
                        <strong>{rec.employeeName}</strong>
                        <div style={{ fontSize: 11, color: 'var(--hr-muted)' }}>{rec.department}</div>
                      </td>
                      <td className="nowrap"><span className="hrBadge info">{rec.leaveType}</span></td>
                      <td className="nowrap">{rec.startDate}</td>
                      <td className="nowrap">{rec.endDate}</td>
                      <td className="nowrap num"><strong>{rec.totalDays}</strong></td>
                      <td style={{ minWidth: 200, maxWidth: 320 }}>{rec.reason}</td>
                      <td className="nowrap">
                        {rec.approvedBy ? (
                          <span style={{ color: 'var(--hr-success)', fontWeight: 600 }}>{rec.approvedBy}</span>
                        ) : (
                          <span style={{ color: 'var(--hr-warning)' }}>Pending HR</span>
                        )}
                      </td>
                      <td className="nowrap">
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
          )}

          <HrPagination
            page={page}
            totalPages={totalPages}
            totalItems={myLeaves.length}
            pageSize={pageSize}
            onPageChange={setPage}
          />
        </section>
      )}

      {/* MODAL: APPLY FOR LEAVE */}
      {showApplyModal && (
        <div className="hrModalOverlay" onClick={() => setShowApplyModal(false)}>
          <div className="hrModalContent" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleApply}>
              <div className="hrModalHeader">
                <h3>Submit Formal Leave Application</h3>
                <button type="button" className="hrBtnIcon" style={{ width: 28, height: 28 }} onClick={() => setShowApplyModal(false)}>
                  <X size={16} />
                </button>
              </div>

              <div className="hrModalBody">
                <div className="hrFormGroup">
                  <label>Leave Type *</label>
                  <select value={leaveType} onChange={(e) => setLeaveType(e.target.value as LeaveRecord['leaveType'])}>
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
                    <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
                  </div>
                  <div className="hrFormGroup">
                    <label>End Date *</label>
                    <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} required />
                  </div>
                </div>

                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, cursor: 'pointer', color: 'var(--hr-ink)' }}>
                  <input type="checkbox" checked={isHalfDay} onChange={(e) => setIsHalfDay(e.target.checked)} />
                  Half-Day Leave (Morning / Afternoon shift only — counts as 0.5 day)
                </label>

                <div className="hrFormGroup">
                  <label>Reason / Purpose of Absence *</label>
                  <textarea
                    rows={3}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="e.g. Attending family function, medical appointment, emergency..."
                    required
                  />
                </div>
              </div>

              <div className="hrModalFooter">
                <button type="button" className="hrBtnSecondary" onClick={() => setShowApplyModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="hrBtnPrimary">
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
          <div className="hrModalContent" style={{ maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
            <div className="hrModalHeader">
              <h3>Reject Leave Application</h3>
              <button type="button" className="hrBtnIcon" style={{ width: 28, height: 28 }} onClick={() => setRejectId(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="hrModalBody">
              <div className="hrFormGroup">
                <label>Reason for Rejection *</label>
                <textarea
                  rows={3}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="e.g. Critical shift coverage required, please reschedule..."
                  required
                />
              </div>
            </div>
            <div className="hrModalFooter">
              <button type="button" className="hrBtnSecondary" onClick={() => setRejectId(null)}>
                Cancel
              </button>
              <button type="button" className="hrBtnDanger" onClick={handleReject}>
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
