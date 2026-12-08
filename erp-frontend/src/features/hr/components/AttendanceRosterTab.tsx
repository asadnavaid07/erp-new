import React, { useState, useEffect, useMemo } from 'react';
import {
  Clock,
  LogIn,
  LogOut,
  FileCheck,
  X,
  Search,
  Download,
  Printer,
} from 'lucide-react';
import { AttendanceRecord, hrService } from '../hrService';
import { api } from '../../../services/api';
import { exportAttendanceToExcel, exportAttendanceToPdf } from '../exportUtils';
import {
  HrPageHeader,
  HrMetricStrip,
  HrSubNav,
  HrFilterToolbar,
  HrPagination,
  HrEmptyState,
} from './HrUiPrimitives';

interface Props {
  records: AttendanceRecord[];
  currentRole: string;
  onRefresh: () => void;
  notify: (msg: string) => void;
  currentUserId?: string;
  workspaceControls?: React.ReactNode;
}

const STATUTORY_HOLIDAYS = [
  { date: '25 Dec 2026', title: 'Quaid-e-Azam Day / Christmas', days: '1 Day', type: 'Public Holiday' },
  { date: '05 Feb 2027', title: 'Kashmir Solidarity Day', days: '1 Day', type: 'Public Holiday' },
  { date: '23 Mar 2027', title: 'Pakistan Resolution Day', days: '1 Day', type: 'National Holiday' },
  { date: '21–23 Mar 2027', title: 'Eid-ul-Fitr (Tentative)', days: '3 Days', type: 'Religious Holiday' },
  { date: '01 May 2027', title: 'Labour Day', days: '1 Day', type: 'Gazetted Holiday' },
];

export const AttendanceRosterTab: React.FC<Props> = ({
  records,
  currentRole,
  onRefresh,
  notify,
  currentUserId = 'emp-001',
  workspaceControls,
}) => {
  const [viewTab, setViewTab] = useState<'logs' | 'holidays'>('logs');
  const [filterDept, setFilterDept] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  const [currentTime, setCurrentTime] = useState(new Date().toLocaleTimeString());
  const [showRegModal, setShowRegModal] = useState(false);
  const [selectedDate, setSelectedDate] = useState('2026-11-17');
  const [regType, setRegType] = useState<'Missed Punch' | 'Work From Home' | 'On Duty'>('Missed Punch');
  const [regReason, setRegReason] = useState('');
  const [actualCheckIn, setActualCheckIn] = useState('09:00 AM');
  const [actualCheckOut, setActualCheckOut] = useState('06:00 PM');

  useEffect(() => {
    const t = setInterval(() => setCurrentTime(new Date().toLocaleTimeString()), 1000);
    return () => clearInterval(t);
  }, []);

  const isEmployeeOnly = currentRole === 'EMPLOYEE';
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date());
  const todayRecord = records.find((record) => record.employeeId === currentUserId && record.date === today);
  const isPunchedIn = Boolean(todayRecord && todayRecord.checkOut === '--:--');

  const departments = useMemo(
    () => ['All', ...Array.from(new Set(records.map((r) => r.department).filter(Boolean)))],
    [records]
  );

  const displayRecords = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return records.filter((r) => {
      if (isEmployeeOnly && r.employeeId !== currentUserId) return false;
      if (!isEmployeeOnly && filterDept !== 'All' && r.department !== filterDept) return false;
      if (statusFilter !== 'All' && r.status !== statusFilter) return false;
      if (
        q &&
        !r.employeeName.toLowerCase().includes(q) &&
        !(r.department || '').toLowerCase().includes(q) &&
        !(r.location || '').toLowerCase().includes(q) &&
        !r.date.includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [records, isEmployeeOnly, currentUserId, filterDept, statusFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(displayRecords.length / pageSize));
  const pagedRecords = useMemo(
    () => displayRecords.slice((page - 1) * pageSize, page * pageSize),
    [displayRecords, page, pageSize]
  );

  // Live metrics from filtered/visible dataset
  const presentCount = displayRecords.filter((r) => r.status === 'Present').length;
  const lateCount = displayRecords.filter((r) => r.status === 'Late').length;
  const avgHours = useMemo(() => {
    const valid = displayRecords.filter((r) => Number(r.workingHours) > 0);
    if (!valid.length) return '0.0';
    return (valid.reduce((acc, r) => acc + Number(r.workingHours || 0), 0) / valid.length).toFixed(1);
  }, [displayRecords]);

  const handlePunchToggle = async () => {
    const nowTime = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Karachi',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date());

    if (!isPunchedIn) {
      hrService.punchIn(currentUserId, 'Lahore HQ Web Portal');
      hrService.setPunchOverride(currentUserId, today, {
        checkIn: nowTime,
        checkOut: '--:--',
        workingHours: 0,
        status: 'Present',
        location: 'Lahore HQ Web Portal',
      });
      try {
        const res = await api<AttendanceRecord>('/api/hr/attendance/check-in', {
          method: 'POST',
          body: JSON.stringify({ location: 'Lahore HQ Web Portal' }),
        });
        if (res && res.checkIn) {
          hrService.setPunchOverride(currentUserId, today, {
            checkIn: res.checkIn,
            checkOut: '--:--',
            workingHours: 0,
            status: res.status || 'Present',
            location: res.location || 'Lahore HQ Web Portal',
          });
        }
      } catch {
        // Local override active
      }
      notify(`Clocked in at ${nowTime}. Attendance updated.`);
    } else {
      hrService.punchOut(currentUserId);
      hrService.setPunchOverride(currentUserId, today, {
        checkIn: todayRecord?.checkIn || nowTime,
        checkOut: nowTime,
        workingHours: todayRecord?.workingHours || 8.0,
        status: todayRecord?.status || 'Present',
      });
      try {
        const res = await api<AttendanceRecord>('/api/hr/attendance/check-out', { method: 'POST' });
        if (res && res.checkOut && res.checkOut !== '--:--') {
          hrService.setPunchOverride(currentUserId, today, {
            checkIn: res.checkIn || todayRecord?.checkIn || nowTime,
            checkOut: res.checkOut,
            workingHours: res.workingHours ?? 0,
            status: res.status || 'Present',
          });
        }
      } catch {
        // Local override active
      }
      notify(`Clocked out at ${nowTime}. Attendance updated.`);
    }
    await onRefresh();
  };

  const handleRegularizationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regReason.trim()) {
      notify('Please provide a reason for regularization');
      return;
    }
    try {
      await api('/api/hr/helpdesk/tickets', {
        method: 'POST',
        body: JSON.stringify({
          category: 'Leaves & Attendance',
          subject: `Attendance correction request for ${selectedDate}`,
          description: `Request type: ${regType}\nDate: ${selectedDate}\nActual check-in: ${actualCheckIn}\nActual check-out: ${actualCheckOut}\nReason: ${regReason.trim()}`,
          priority: 'Medium',
        }),
      });
      notify('Attendance correction request sent to HR.');
      setShowRegModal(false);
      setRegReason('');
      await onRefresh();
    } catch (error) {
      notify(error instanceof Error ? `Request could not be sent: ${error.message}` : 'Request could not be sent');
    }
  };

  return (
    <>
      <HrPageHeader
        eyebrow="Time & Attendance"
        title="Daily Attendance &amp; Shifts"
        subtitle="Biometric and web attendance log, shift status, correction requests, and holiday schedule."
        actions={
          <>
            <button type="button" className="hrBtnSecondary" onClick={() => setShowRegModal(true)}>
              <FileCheck size={14} /> Request Correction
            </button>
            <button
              type="button"
              className="hrBtnSecondary"
              onClick={() => {
                exportAttendanceToExcel(displayRecords);
                notify('Attendance log exported to Excel.');
              }}
            >
              <Download size={14} /> Excel
            </button>
            <button
              type="button"
              className="hrBtnSecondary"
              onClick={() => {
                exportAttendanceToPdf(displayRecords);
                notify('Attendance PDF view opened.');
              }}
            >
              <Printer size={14} /> PDF
            </button>
          </>
        }
        workspaceControls={workspaceControls}
      />

      {/* COMPACT LIVE SHIFT & CLOCK CONTROL BAR */}
      <section className="hrDashIdentityBar" aria-label="Live attendance punch control">
        <div className="hrDashUserInfo">
          <strong>Daily Shift Clock · Lahore HQ</strong>
          <span>Standard Working Shift: 09:00 AM – 06:00 PM · Biometric &amp; Portal Synced</span>
        </div>

        <div className="hrPunchControl">
          <div className="hrPunchReadout">
            <span>
              {isPunchedIn && todayRecord
                ? `Active Shift (In: ${todayRecord.checkIn})`
                : todayRecord?.checkOut && todayRecord.checkOut !== '--:--'
                  ? `Completed (${todayRecord.checkIn} – ${todayRecord.checkOut})`
                  : 'Ready to Check In'}
            </span>
            <strong>{currentTime} PKT</strong>
          </div>
          <button
            type="button"
            className={isPunchedIn ? 'hrBtnDanger' : 'hrBtnPrimary'}
            onClick={handlePunchToggle}
          >
            {isPunchedIn ? (
              <>
                <LogOut size={14} /> Check Out
              </>
            ) : (
              <>
                <LogIn size={14} /> Check In
              </>
            )}
          </button>
        </div>
      </section>

      <HrMetricStrip
        items={[
          { label: 'Records Matched', value: displayRecords.length, hint: 'Filtered shift logs', tone: 'neutral' },
          { label: 'Present / On Duty', value: presentCount, hint: 'On-time or WFH logged', tone: 'success' },
          { label: 'Late Arrivals', value: lateCount, hint: 'Past grace threshold', tone: lateCount > 0 ? 'warning' : 'neutral' },
          { label: 'Average Shift', value: `${avgHours} hrs`, hint: 'Mean recorded duration', tone: 'primary' },
        ]}
      />

      <HrSubNav
        tabs={[
          { id: 'logs', label: 'Attendance Ledger', count: displayRecords.length },
          { id: 'holidays', label: 'Gazetted Holidays', count: STATUTORY_HOLIDAYS.length },
        ]}
        activeTab={viewTab}
        onChange={(id) => setViewTab(id as typeof viewTab)}
      />

      {viewTab === 'logs' ? (
        <section className="hrPanel">
          <HrFilterToolbar
            left={
              <>
                <div className="hrSearchField">
                  <Search size={14} />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Search by employee, date, or location..."
                  />
                </div>
                {!isEmployeeOnly && (
                  <select
                    className="hrSelectCompact"
                    value={filterDept}
                    onChange={(e) => {
                      setFilterDept(e.target.value);
                      setPage(1);
                    }}
                  >
                    {departments.map((d) => (
                      <option key={d} value={d}>
                        {d === 'All' ? 'All Departments' : d}
                      </option>
                    ))}
                  </select>
                )}
                <select
                  className="hrSelectCompact"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="All">All Statuses</option>
                  <option value="Present">Present</option>
                  <option value="Late">Late</option>
                  <option value="Absent">Absent</option>
                  <option value="Work From Home">Work From Home</option>
                </select>
              </>
            }
          />

          {pagedRecords.length === 0 ? (
            <HrEmptyState
              title="No attendance logs found"
              description="Adjust your filters or check in above to start logging attendance."
            />
          ) : (
            <div className="hrTableWrap">
              <table className="hrDataTable">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Employee</th>
                    <th>Department</th>
                    <th>Shift</th>
                    <th>Check In</th>
                    <th>Check Out</th>
                    <th className="num">Hours</th>
                    <th>Late</th>
                    <th>Location</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedRecords.map((rec) => (
                    <tr key={rec.id}>
                      <td className="nowrap"><strong>{rec.date}</strong></td>
                      <td className="nowrap"><strong>{rec.employeeName}</strong></td>
                      <td className="nowrap">{rec.department}</td>
                      <td className="nowrap" style={{ color: 'var(--hr-muted)' }}>{rec.shift || 'Standard'}</td>
                      <td className="nowrap"><span style={{ color: 'var(--hr-success)', fontWeight: 600 }}>{rec.checkIn}</span></td>
                      <td className="nowrap"><strong>{rec.checkOut}</strong></td>
                      <td className="nowrap num">{rec.workingHours}h</td>
                      <td className="nowrap">
                        {rec.lateMinutes > 0 ? (
                          <span style={{ color: 'var(--hr-danger)', fontWeight: 600 }}>{rec.lateMinutes}m</span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="nowrap" style={{ color: 'var(--hr-muted)' }}>{rec.location}</td>
                      <td className="nowrap">
                        <span
                          className={`hrBadge ${
                            rec.status === 'Present'
                              ? 'success'
                              : rec.status === 'Late'
                                ? 'warning'
                                : rec.status === 'Absent'
                                  ? 'danger'
                                  : 'info'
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
            totalItems={displayRecords.length}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={(next) => {
              setPageSize(next);
              setPage(1);
            }}
          />
        </section>
      ) : (
        <section className="hrPanel">
          <div className="hrPanelHead">
            <div className="hrPanelTitleWrap">
              <h3>Official Corporate &amp; Gazetted Holidays (2026–27)</h3>
              <p>Approved holiday calendar applicable across Al-Rahim Group of Companies &amp; Karachi operations.</p>
            </div>
          </div>
          <div className="hrTableWrap">
            <table className="hrDataTable">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Occasion</th>
                  <th>Category</th>
                  <th>Duration</th>
                </tr>
              </thead>
              <tbody>
                {STATUTORY_HOLIDAYS.map((h) => (
                  <tr key={h.title}>
                    <td className="nowrap"><strong>{h.date}</strong></td>
                    <td>{h.title}</td>
                    <td><span className="hrBadge neutral">{h.type}</span></td>
                    <td className="nowrap"><span className="hrBadge info">{h.days}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* REGULARIZATION MODAL */}
      {showRegModal && (
        <div className="hrModalOverlay" onClick={() => setShowRegModal(false)}>
          <div className="hrModalContent" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleRegularizationSubmit}>
              <div className="hrModalHeader">
                <h3>Attendance Regularization Request</h3>
                <button type="button" className="hrBtnIcon" style={{ width: 28, height: 28 }} onClick={() => setShowRegModal(false)}>
                  <X size={16} />
                </button>
              </div>

              <div className="hrModalBody">
                <div className="hrFormGroup">
                  <label>Type of Request</label>
                  <select value={regType} onChange={(e) => setRegType(e.target.value as typeof regType)}>
                    <option value="Missed Punch">Missed Biometric Punch (Machine error / Field trip)</option>
                    <option value="Work From Home">Approved Work From Home (WFH)</option>
                    <option value="On Duty">On Duty (Client / Supplier Plant Visit)</option>
                  </select>
                </div>

                <div className="hrFormGroup">
                  <label>Date for Regularization</label>
                  <input type="date" value={selectedDate} onChange={(e) => setSelectedDate(e.target.value)} required />
                </div>

                <div className="hrFormRow">
                  <div className="hrFormGroup">
                    <label>Actual In Time</label>
                    <input type="text" value={actualCheckIn} onChange={(e) => setActualCheckIn(e.target.value)} />
                  </div>
                  <div className="hrFormGroup">
                    <label>Actual Out Time</label>
                    <input type="text" value={actualCheckOut} onChange={(e) => setActualCheckOut(e.target.value)} />
                  </div>
                </div>

                <div className="hrFormGroup">
                  <label>Reason / Explanation *</label>
                  <textarea
                    rows={3}
                    value={regReason}
                    onChange={(e) => setRegReason(e.target.value)}
                    placeholder="Provide justification for missed punch or WFH approval..."
                    required
                  />
                </div>
              </div>

              <div className="hrModalFooter">
                <button type="button" className="hrBtnSecondary" onClick={() => setShowRegModal(false)}>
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
    </>
  );
};
