import React, { useState, useEffect } from 'react';
import {
  Clock,
  CheckCircle,
  Calendar,
  AlertCircle,
  MapPin,
  LogIn,
  LogOut,
  RefreshCw,
  FileCheck,
  Send,
  X,
  Filter,
  Download,
  Printer
} from 'lucide-react';
import { AttendanceRecord, hrService } from '../hrService';
import { api } from '../../../services/api';
import { exportAttendanceToExcel, exportAttendanceToPdf } from '../exportUtils';

interface Props {
  records: AttendanceRecord[];
  currentRole: string;
  onRefresh: () => void;
  notify: (msg: string) => void;
  currentUserId?: string;
}

export const AttendanceRosterTab: React.FC<Props> = ({
  records,
  currentRole,
  onRefresh,
  notify,
  currentUserId = 'emp-001'
}) => {
  const [filterDept, setFilterDept] = useState('All');
  const [currentTime, setCurrentTime] = useState(new Date().toLocaleTimeString());
  const [showRegModal, setShowRegModal] = useState(false);
  const [selectedDate, setSelectedDate] = useState('2026-11-17');
  const [regType, setRegType] = useState<'Missed Punch' | 'Work From Home' | 'On Duty'>('Missed Punch');
  const [regReason, setRegReason] = useState('');
  const [actualCheckIn, setActualCheckIn] = useState('09:00 AM');
  const [actualCheckOut, setActualCheckOut] = useState('06:00 PM');

  // Clock ticker
  useEffect(() => {
    const t = setInterval(() => {
      setCurrentTime(new Date().toLocaleTimeString());
    }, 1000);
    return () => clearInterval(t);
  }, []);

  const isEmployeeOnly = currentRole === 'EMPLOYEE';
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date());
  const todayRecord = records.find(record => record.employeeId === currentUserId && record.date === today);
  const isPunchedIn = Boolean(todayRecord && todayRecord.checkOut === '--:--');

  // If role is employee, filter to show only their own records
  const displayRecords = records.filter(r => {
    if (isEmployeeOnly) {
      return r.employeeId === currentUserId;
    }
    if (filterDept !== 'All') {
      return r.department === filterDept;
    }
    return true;
  });

  const handlePunchToggle = async () => {
    const nowTime = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Karachi',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    }).format(new Date());

    if (!isPunchedIn) {
      hrService.punchIn(currentUserId, 'Lahore HQ Web Portal');
      hrService.setPunchOverride(currentUserId, today, {
        checkIn: nowTime,
        checkOut: '--:--',
        workingHours: 0,
        status: 'Present',
        location: 'Lahore HQ Web Portal'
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
            location: res.location || 'Lahore HQ Web Portal'
          });
        }
      } catch {
        // Local override already applied for seamless re-check-in on same day
      }
      notify(`Clocked in at ${nowTime}. Attendance updated.`);
    } else {
      hrService.punchOut(currentUserId);
      hrService.setPunchOverride(currentUserId, today, {
        checkIn: todayRecord?.checkIn || nowTime,
        checkOut: nowTime,
        workingHours: todayRecord?.workingHours || 8.0,
        status: todayRecord?.status || 'Present'
      });
      try {
        const res = await api<AttendanceRecord>('/api/hr/attendance/check-out', { method: 'POST' });
        if (res && res.checkOut && res.checkOut !== '--:--') {
          hrService.setPunchOverride(currentUserId, today, {
            checkIn: res.checkIn || todayRecord?.checkIn || nowTime,
            checkOut: res.checkOut,
            workingHours: res.workingHours ?? 0,
            status: res.status || 'Present'
          });
        }
      } catch {
        // Local override already applied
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* REAL-TIME WEB PUNCH WIDGET */}
      <div className="hrPunchWidget">
        <div>
          <span style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.5px', opacity: 0.85, fontWeight: 700 }}>
            Daily Work Clock &bull; Lahore Head Office
          </span>
          <div className="hrPunchClock">{currentTime}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginTop: '6px', fontSize: '13px' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <MapPin size={14} /> Lahore HQ
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <Clock size={14} /> Shift: 09:00 AM – 06:00 PM
            </span>
            {isPunchedIn && todayRecord && (
              <span style={{ background: '#fbf7ea', color: '#805f12', border: '1px solid #dccb9b', padding: '2px 8px', borderRadius: '4px', fontWeight: 600 }}>
                Checked in at {todayRecord.checkIn}
              </span>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <button
            type="button"
            className={`hrPunchBtn ${isPunchedIn ? 'punchedIn' : ''}`}
            onClick={handlePunchToggle}
          >
            {isPunchedIn ? (
              <>
                <LogOut size={16} /> Check Out (End Day)
              </>
            ) : (
              <>
                <LogIn size={16} /> Check In (Start Day)
              </>
            )}
          </button>

          <button
            type="button"
            className="button secondary"
            style={{ background: '#fbf8ed', color: '#152b43', border: '1px solid #dccb9b', padding: '10px 14px' }}
            onClick={() => setShowRegModal(true)}
          >
            Fix Attendance (Missed Punch / WFH)
          </button>
        </div>
      </div>

      {/* KPI METRICS */}
      <div className="hrKpiGrid">
        <div className="hrKpiCard kpiBlue">
          <span className="hrKpiLabel">Total Work Days</span>
          <span className="hrKpiValue">22 Days</span>
          <span className="hrKpiSub">November 2026</span>
        </div>
        <div className="hrKpiCard kpiGreen">
          <span className="hrKpiLabel">Present on Time</span>
          <span className="hrKpiValue">19 Days</span>
          <span className="hrKpiSub">91% Compliance</span>
        </div>
        <div className="hrKpiCard kpiAmber">
          <span className="hrKpiLabel">Late / Grace Mark</span>
          <span className="hrKpiValue">2 Days</span>
          <span className="hrKpiSub">Grace Period Allowed</span>
        </div>
        <div className="hrKpiCard kpiPurple">
          <span className="hrKpiLabel">Approved Overtime</span>
          <span className="hrKpiValue">4.5 Hours</span>
          <span className="hrKpiSub">Rate: 1.5x Hourly Rate</span>
        </div>
      </div>

      {/* ATTENDANCE LOG TABLE */}
      <div className="hrSectionCard">
        <div className="hrSectionHead">
          <div>
            <h3>
              {isEmployeeOnly ? 'My Daily Attendance & In/Out Times' : 'Staff Daily Attendance & Shift Records'}
            </h3>
            <p>Daily in/out records, working hours, and shift status.</p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {!isEmployeeOnly && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '12px', color: '#64748b' }}>Filter:</span>
                <select
                  value={filterDept}
                  onChange={e => setFilterDept(e.target.value)}
                  style={{ padding: '6px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                >
                  <option value="All">All Departments</option>
                  <option value="Manufacturing">Manufacturing</option>
                  <option value="Admin">Admin</option>
                  <option value="Buying">Buying</option>
                  <option value="Finance">Finance</option>
                  <option value="HR">HR</option>
                  <option value="Stock">Stock</option>
                </select>
              </div>
            )}
            <button
              type="button"
              className="button secondary"
              onClick={() => {
                exportAttendanceToExcel(displayRecords);
                notify('Attendance sheet downloaded as Excel (.xlsx)');
              }}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '6px 11px', fontSize: '12px' }}
              title="Download Attendance Sheet as Excel (.xlsx)"
            >
              <Download size={13} /> Download Excel
            </button>
            <button
              type="button"
              className="button secondary"
              onClick={() => exportAttendanceToPdf(displayRecords)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '6px 11px', fontSize: '12px' }}
              title="Download / Print Attendance Sheet (PDF)"
            >
              <Printer size={13} /> Download PDF
            </button>
          </div>
        </div>

        <div className="hrTableContainer">
          <table className="hrTable">
            <thead>
              <tr>
                <th style={{ minWidth: '105px' }}>Date</th>
                <th style={{ minWidth: '150px' }}>Staff Member</th>
                <th style={{ minWidth: '140px' }}>Shift Time</th>
                <th style={{ minWidth: '95px' }}>Check In</th>
                <th style={{ minWidth: '95px' }}>Check Out</th>
                <th style={{ minWidth: '105px' }}>Working Hours</th>
                <th style={{ minWidth: '100px' }}>Timing Note</th>
                <th style={{ minWidth: '95px' }}>Status</th>
                <th style={{ minWidth: '110px' }}>Office Location</th>
              </tr>
            </thead>
            <tbody>
              {displayRecords.map(rec => (
                <tr key={rec.id}>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <strong>{rec.date}</strong>
                  </td>
                  <td>
                    <div>
                      <strong>{rec.employeeName}</strong>
                      <br />
                      <small style={{ color: '#64748b' }}>{rec.employeeCode} &bull; {rec.department}</small>
                    </div>
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>{rec.shift}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <span style={{ fontWeight: 600, color: '#059669' }}>{rec.checkIn}</span>
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <span style={{ fontWeight: 600, color: rec.checkOut === '--:--' ? '#d97706' : '#1e293b' }}>
                      {rec.checkOut}
                    </span>
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>{rec.workingHours} hrs</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {rec.lateMinutes > 0 && (
                      <span style={{ color: '#dc2626', fontSize: '11px', display: 'block', fontWeight: 600 }}>
                        Late: {rec.lateMinutes}m
                      </span>
                    )}
                    {rec.overtimeHours > 0 && (
                      <span style={{ color: '#059669', fontSize: '11px', display: 'block', fontWeight: 600 }}>
                        OT: +{rec.overtimeHours}h
                      </span>
                    )}
                    {rec.lateMinutes === 0 && rec.overtimeHours === 0 && (
                      <span style={{ color: '#64748b', fontSize: '11px' }}>Standard</span>
                    )}
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <span className={`hrBadge ${rec.status === 'Present' ? 'success' : rec.status === 'Late' ? 'warning' : 'neutral'}`}>
                      {rec.status}
                    </span>
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <small style={{ color: '#64748b' }}>{rec.location}</small>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* HOLIDAYS CALENDAR (PAKISTAN STATUTORY) */}
      <div className="hrSectionCard">
        <div className="hrSectionHead">
          <div>
            <h3>Official Corporate Holidays & Gazetted Days (2026-27)</h3>
            <p>Approved corporate holiday list for ARG Textiles Lahore & Karachi sites.</p>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
          {[
            { date: '25 Dec 2026', title: 'Quaid-e-Azam Day / Christmas', days: '1 Day', color: '#2563eb' },
            { date: '05 Feb 2027', title: 'Kashmir Solidarity Day', days: '1 Day', color: '#059669' },
            { date: '23 Mar 2027', title: 'Pakistan Resolution Day', days: '1 Day', color: '#7c3aed' },
            { date: '21-23 Mar 2027', title: 'Eid-ul-Fitr (Tentative)', days: '3 Days', color: '#d97706' },
            { date: '01 May 2027', title: 'Labour Day', days: '1 Day', color: '#e11d48' }
          ].map(h => (
            <div
              key={h.title}
              style={{
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: '14px',
                padding: '16px',
                boxShadow: '0 2px 8px rgba(0,0,0,0.02)',
                transition: 'all 0.2s ease',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="hrBadge info" style={{ fontSize: '10px' }}>{h.days}</span>
                <Calendar size={14} style={{ color: h.color }} />
              </div>
              <h4 style={{ margin: '4px 0 2px 0', fontSize: '13px', color: '#0f172a', fontWeight: 700 }}>{h.title}</h4>
              <small style={{ color: '#64748b', fontSize: '12px' }}>{h.date}</small>
            </div>
          ))}
        </div>
      </div>

      {/* REGULARIZATION MODAL */}
      {showRegModal && (
        <div className="hrModalOverlay" onClick={() => setShowRegModal(false)}>
          <div className="hrModalContent" onClick={e => e.stopPropagation()}>
            <form onSubmit={handleRegularizationSubmit}>
              <div className="hrModalHeader">
                <h3>Attendance Regularization Request</h3>
                <button type="button" onClick={() => setShowRegModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                  <X size={18} />
                </button>
              </div>

              <div className="hrModalBody">
                <div className="hrFormGroup">
                  <label>Type of Request</label>
                  <select value={regType} onChange={e => setRegType(e.target.value as any)}>
                    <option value="Missed Punch">Missed Biometric Punch (Machine error / Field trip)</option>
                    <option value="Work From Home">Approved Work From Home (WFH)</option>
                    <option value="On Duty">On Duty (Client / Supplier Plant Visit)</option>
                  </select>
                </div>

                <div className="hrFormGroup">
                  <label>Date for Regularization</label>
                  <input type="date" value={selectedDate} onChange={e => setSelectedDate(e.target.value)} required />
                </div>

                <div className="hrFormRow">
                  <div className="hrFormGroup">
                    <label>Actual In Time</label>
                    <input type="text" value={actualCheckIn} onChange={e => setActualCheckIn(e.target.value)} />
                  </div>
                  <div className="hrFormGroup">
                    <label>Actual Out Time</label>
                    <input type="text" value={actualCheckOut} onChange={e => setActualCheckOut(e.target.value)} />
                  </div>
                </div>

                <div className="hrFormGroup">
                  <label>Reason / Explanation *</label>
                  <textarea
                    rows={3}
                    value={regReason}
                    onChange={e => setRegReason(e.target.value)}
                    placeholder="Provide justification for missed punch or WFH approval..."
                    required
                  />
                </div>
              </div>

              <div className="hrModalFooter">
                <button type="button" className="button secondary" onClick={() => setShowRegModal(false)}>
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
    </div>
  );
};
