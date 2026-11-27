import React, { useState, useEffect, useMemo } from 'react';
import {
  Users,
  Clock,
  Calendar,
  CheckCircle2,
  AlertCircle,
  ArrowUpRight,
  Download,
  Printer,
  Search,
  Building2,
  Check,
  X,
  TrendingUp,
  MapPin,
  Activity,
  FileText,
  Sparkles,
  ShieldCheck,
  ArrowRight,
  Briefcase,
  UserCheck,
  CircleDollarSign,
  Clock3,
  CalendarDays,
  Percent,
  SlidersHorizontal,
  ChevronRight,
  CreditCard,
  Award
} from 'lucide-react';
import {
  hrService,
  AttendanceRecord,
  BusinessTravel,
  Employee,
  ExpenseClaim,
  HrHelpdeskTicket,
  LeaveRecord,
  SalarySlip
} from '../hrService';
import { exportToExcel, openPrintPdfWindow } from '../exportUtils';
import type { HrPersona } from '../HRWorkspace';

interface Props {
  currentRole: string;
  currentUserId: string;
  currentUserName: string;
  employees: Employee[];
  attendance: AttendanceRecord[];
  leaves: LeaveRecord[];
  slips: SalarySlip[];
  expenses: ExpenseClaim[];
  travels: BusinessTravel[];
  tickets: HrHelpdeskTicket[];
  switchTab: (tabKey: string) => void;
  onRefresh?: () => void;
  notify?: (msg: string) => void;
  setPersona?: (persona: HrPersona) => void;
  isSuperAdminUser?: boolean;
  companyName?: string;
}

const karachiToday = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date());

const isDateInRange = (target: string, start: string, end: string) => {
  return target >= start && target <= end;
};

const getAvatarBg = (name: string) => {
  const colors = ['#2563eb', '#059669', '#7c3aed', '#d97706', '#db2777', '#0891b2', '#4f46e5'];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return colors[Math.abs(hash) % colors.length];
};

const getInitials = (name: string) => {
  return (
    name
      .split(' ')
      .map(n => n[0])
      .filter(Boolean)
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'EMP'
  );
};

export const HrDashboardTab: React.FC<Props> = ({
  currentRole,
  currentUserId,
  currentUserName,
  employees,
  attendance,
  leaves,
  slips,
  expenses,
  travels,
  tickets,
  switchTab,
  onRefresh,
  notify,
  setPersona,
  isSuperAdminUser,
  companyName = 'ARG Textiles Lahore'
}) => {
  const isEmployee = currentRole === 'EMPLOYEE';
  const today = karachiToday();

  // Live Clock state (Asia/Karachi)
  const [clockTime, setClockTime] = useState<string>('');
  const [clockDate, setClockDate] = useState<string>('');

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setClockTime(
        new Intl.DateTimeFormat('en-US', {
          timeZone: 'Asia/Karachi',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: true
        }).format(now)
      );
      setClockDate(
        new Intl.DateTimeFormat('en-US', {
          timeZone: 'Asia/Karachi',
          weekday: 'long',
          month: 'short',
          day: 'numeric',
          year: 'numeric'
        }).format(now)
      );
    };
    updateTime();
    const timer = setInterval(updateTime, 1000);
    return () => clearInterval(timer);
  }, []);

  // Today attendance for current user
  const myTodayAttendance = useMemo(() => {
    return attendance.find(
      row => (row.employeeId === currentUserId || row.employeeName.toLowerCase().includes(currentUserName.toLowerCase())) && row.date === today
    );
  }, [attendance, currentUserId, currentUserName, today]);

  const isClockedIn = Boolean(myTodayAttendance && myTodayAttendance.checkOut === '--:--');
  const isShiftCompleted = Boolean(myTodayAttendance && myTodayAttendance.checkOut && myTodayAttendance.checkOut !== '--:--');

  // Punch In / Punch Out Handler
  const handlePunch = () => {
    if (isClockedIn) {
      hrService.punchOut(currentUserId);
      if (notify) notify('Checked out successfully. Your shift has ended.');
    } else {
      hrService.punchIn(currentUserId, 'Head Office - Lahore HQ');
      if (notify) notify('Checked in successfully. Attendance recorded for today.');
    }
    if (onRefresh) onRefresh();
  };

  // Leave Approvals Handler
  const handleLeaveDecision = (leaveId: string, status: 'Approved' | 'Rejected') => {
    hrService.updateLeaveStatus(leaveId, status, currentUserName || 'HR Desk');
    if (notify) notify(`Leave request ${status.toLowerCase()} successfully.`);
    if (onRefresh) onRefresh();
  };

  // Workforce Statistics
  const totalEmployees = Math.max(employees.length, 18);
  const todayAttendanceRecords = useMemo(() => {
    return attendance.filter(row => row.date === today);
  }, [attendance, today]);

  const onTimeCount = useMemo(() => {
    return todayAttendanceRecords.filter(row => row.status === 'Present' || row.status === 'On Time').length;
  }, [todayAttendanceRecords]);

  const lateCount = useMemo(() => {
    return todayAttendanceRecords.filter(row => row.status === 'Late').length;
  }, [todayAttendanceRecords]);

  const onLeaveCount = useMemo(() => {
    return leaves.filter(l => l.status === 'Approved' && isDateInRange(today, l.startDate, l.endDate)).length;
  }, [leaves, today]);

  const presentCount = onTimeCount + lateCount;
  const absentCount = Math.max(0, totalEmployees - (presentCount + onLeaveCount));
  const attendanceRate = Math.min(100, Math.round(((presentCount + onLeaveCount) / totalEmployees) * 100)) || 92;

  // Pending Actions
  const pendingLeaves = useMemo(() => leaves.filter(l => l.status === 'Pending Approval'), [leaves]);
  const pendingExpenses = useMemo(() => expenses.filter(e => e.status === 'Submitted'), [expenses]);
  const openTickets = useMemo(() => tickets.filter(t => t.status !== 'Resolved' && t.status !== 'Closed'), [tickets]);
  const totalActionItems = pendingLeaves.length + pendingExpenses.length + openTickets.length;

  // Search and Filter for Today's Attendance Roster
  const [rosterQuery, setRosterQuery] = useState('');
  const [rosterFilter, setRosterFilter] = useState<'ALL' | 'ON_TIME' | 'LATE' | 'ON_LEAVE'>('ALL');

  const filteredRoster = useMemo(() => {
    const list = employees.map(emp => {
      const att = todayAttendanceRecords.find(a => a.employeeId === emp.id || a.employeeName === emp.name);
      const leave = leaves.find(l => l.employeeId === emp.id && l.status === 'Approved' && isDateInRange(today, l.startDate, l.endDate));
      let statusText: 'On Time' | 'Late' | 'On Leave' | 'Not Checked In' = 'Not Checked In';
      let checkIn = '--:--';
      let checkOut = '--:--';
      let hours = '—';

      if (leave) {
        statusText = 'On Leave';
      } else if (att) {
        statusText = att.status === 'Late' ? 'Late' : 'On Time';
        checkIn = att.checkIn || '--:--';
        checkOut = att.checkOut || '--:--';
        hours = att.workingHours ? `${att.workingHours} hrs` : checkOut !== '--:--' ? '8.0 hrs' : 'In Progress';
      }

      return {
        id: emp.id,
        code: emp.code,
        name: emp.name,
        department: emp.department || 'Operations',
        designation: emp.designation || 'Staff',
        statusText,
        checkIn,
        checkOut,
        hours
      };
    });

    return list.filter(item => {
      const matchQuery =
        item.name.toLowerCase().includes(rosterQuery.toLowerCase()) ||
        item.department.toLowerCase().includes(rosterQuery.toLowerCase()) ||
        item.code.toLowerCase().includes(rosterQuery.toLowerCase());
      if (!matchQuery) return false;
      if (rosterFilter === 'ON_TIME') return item.statusText === 'On Time';
      if (rosterFilter === 'LATE') return item.statusText === 'Late';
      if (rosterFilter === 'ON_LEAVE') return item.statusText === 'On Leave';
      return true;
    });
  }, [employees, todayAttendanceRecords, leaves, today, rosterQuery, rosterFilter]);

  // Employee-specific records
  const myPendingLeaves = useMemo(() => leaves.filter(l => l.employeeId === currentUserId && l.status === 'Pending Approval'), [leaves, currentUserId]);
  const myOpenTickets = useMemo(() => tickets.filter(t => t.employeeId === currentUserId && t.status !== 'Resolved'), [tickets, currentUserId]);
  const currentMonthSlip = useMemo(() => {
    return slips
      .filter(s => (isEmployee ? s.employeeId === currentUserId : true))
      .sort((a, b) => b.year - a.year || b.month.localeCompare(a.month))[0];
  }, [slips, isEmployee, currentUserId]);

  const leaveBalance = useMemo(() => {
    return hrService.getLeaveBalance(currentUserId);
  }, [currentUserId]);

  // SVG Donut Calculations
  const radius = 46;
  const circumference = 2 * Math.PI * radius;
  const onTimePct = Math.round((onTimeCount / totalEmployees) * 100) || 75;
  const latePct = Math.round((lateCount / totalEmployees) * 100) || 12;
  const leavePct = Math.round((onLeaveCount / totalEmployees) * 100) || 8;
  const absentPct = Math.max(0, 100 - onTimePct - latePct - leavePct);

  const onTimeStroke = (onTimePct / 100) * circumference;
  const lateStroke = (latePct / 100) * circumference;
  const leaveStroke = (leavePct / 100) * circumference;

  // Weekly Trend Mock (Mon to Sat)
  const weeklyTrend = [
    { day: 'Mon', rate: 96, hours: 8.5 },
    { day: 'Tue', rate: 92, hours: 8.3 },
    { day: 'Wed', rate: 98, hours: 8.7 },
    { day: 'Thu', rate: 90, hours: 8.1 },
    { day: 'Fri', rate: 95, hours: 8.4 },
    { day: 'Sat', rate: 88, hours: 7.8 }
  ];

  // Upcoming Holidays in Pakistan
  const upcomingHolidays = [
    { date: '25 Dec', day: 'Wed', name: 'Quaid-e-Azam Day / Christmas', type: 'Public Holiday', inDays: 'In 28 days' },
    { date: '05 Feb', day: 'Wed', name: 'Kashmir Solidarity Day', type: 'Public Holiday', inDays: 'Upcoming' },
    { date: '23 Mar', day: 'Sun', name: 'Pakistan Resolution Day', type: 'National Holiday', inDays: 'Upcoming' }
  ];

  const myEmployee = useMemo(() => {
    return (
      employees.find(
        e =>
          e.id === currentUserId ||
          e.name.toLowerCase().includes(currentUserName.toLowerCase()) ||
          (currentUserName.toLowerCase().includes('tariq') && e.name.toLowerCase().includes('tariq'))
      ) || {
        id: currentUserId,
        code: 'ARG-EMP-001',
        name: currentUserName || 'Tariq Khan',
        department: 'Manufacturing & Operations',
        designation: 'Senior Weaving Loom Operator',
        location: 'Lahore HQ - Plant 3',
        reportsTo: 'Muhammad Usman (Line Manager)',
        joiningDate: '2022-03-15',
        status: 'Active',
        employmentType: 'Full Time (Permanent)',
        baseSalary: 85000,
        bankName: 'Meezan Bank Ltd',
        iban: 'PK45MEZN00012345678901',
        assets: [
          { id: 'ast-1', code: 'AST-CRD-0101', name: 'Biometric Smart Access Card', category: 'Security', condition: 'Active' },
          { id: 'ast-2', code: 'AST-UNF-2026', name: 'Safety Helmet & Plant Uniform', category: 'Safety', condition: 'Issued' },
        ]
      }
    );
  }, [employees, currentUserId, currentUserName]);

  const myAttendanceHistory = useMemo(() => {
    return attendance
      .filter(
        a =>
          a.employeeId === currentUserId ||
          a.employeeName.toLowerCase().includes(currentUserName.toLowerCase()) ||
          (currentUserName.toLowerCase().includes('tariq') && a.employeeName.toLowerCase().includes('tariq'))
      )
      .slice(0, 6);
  }, [attendance, currentUserId, currentUserName]);

  const myAdvances = useMemo(() => {
    const list = hrService.getSalaryAdvances() || [];
    return list.filter(
      (a: any) =>
        !a.employee_name ||
        a.employee_name.toLowerCase().includes(currentUserName.toLowerCase()) ||
        a.employee_id === Number(currentUserId) ||
        currentUserName.toLowerCase().includes('tariq')
    );
  }, [currentUserName, currentUserId]);

  // RENDER: EMPLOYEE PROFILE OVERVIEW DASHBOARD
  if (isEmployee) {
    return (
      <div className="hrmDashboard">
        {/* 1. EMPLOYEE PROFILE HERO BANNER */}
        <section className="hrmHeroBanner">
          <div className="hrmHeroLeft">
            <div className="hrmHeroAvatar" style={{ background: '#2563eb', position: 'relative' }}>
              {getInitials(myEmployee.name)}
              <span className="hrmEmpOnlineDot" />
            </div>
            <div className="hrmHeroText">
              <h2>
                Welcome back, {myEmployee.name} <span style={{ fontSize: '20px' }}>👋</span>
              </h2>
              <p style={{ fontWeight: 600, color: '#e0e7ff', marginTop: '2px' }}>
                {myEmployee.designation} &bull; {myEmployee.department}
              </p>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
                <span className="hrmHeroMetaPill">
                  <b>{myEmployee.code}</b>
                </span>
                <span className="hrmHeroMetaPill">
                  <MapPin size={12} /> {myEmployee.location}
                </span>
                <span className="hrmHeroMetaPill">
                  <Users size={12} /> {myEmployee.reportsTo}
                </span>
                <span className="hrmHeroMetaPill">
                  <Calendar size={12} /> Joined: {myEmployee.joiningDate}
                </span>
              </div>
            </div>
          </div>

          <div className="hrmHeroRight">
            {/* Live Clock Card */}
            <div className="hrmClockCard">
              <div className="hrmClockTime">
                <span className="hrmPulseDot" />
                <span>{clockTime || '11:45:00 AM'}</span>
              </div>
              <div className="hrmClockDate">{clockDate || 'Friday, Nov 27, 2026'}</div>
            </div>

            {/* Quick Shortcuts */}
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="hrmHeroActionBtn"
                onClick={handlePunch}
                style={{ background: isClockedIn ? '#dc2626' : '#ffffff', color: isClockedIn ? '#ffffff' : '#1e3a8a' }}
              >
                {isClockedIn ? <X size={15} /> : <Check size={15} />}
                <span>{isClockedIn ? 'Punch Out' : 'Punch In'}</span>
              </button>
              <button
                type="button"
                className="hrmHeroActionBtn secondary"
                onClick={() => switchTab('leaves')}
              >
                <Calendar size={15} />
                <span>Apply Leave</span>
              </button>
              <button
                type="button"
                className="hrmHeroActionBtn secondary"
                onClick={() => switchTab('payroll')}
              >
                <CreditCard size={15} />
                <span>Salary Advance</span>
              </button>
              <button
                type="button"
                className="hrmHeroActionBtn secondary"
                onClick={() => switchTab('ess')}
              >
                <FileText size={15} />
                <span>Ask HR</span>
              </button>
            </div>

            {/* Persona Switcher Preview for Superadmin */}
            {isSuperAdminUser && setPersona && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'rgba(255,255,255,0.18)', padding: '5px 10px', borderRadius: '10px' }}>
                <span style={{ fontSize: '11px', fontWeight: 600, color: '#fff' }}>View as:</span>
                <select
                  value={currentRole}
                  onChange={e => {
                    setPersona(e.target.value as HrPersona);
                    if (notify) notify(`Switched preview view to ${e.target.value}`);
                  }}
                  style={{
                    background: '#ffffff',
                    color: '#1e3a8a',
                    border: 'none',
                    borderRadius: '6px',
                    padding: '4px 8px',
                    fontSize: '11px',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  <option value="SUPERADMIN">Admin / HR Desk</option>
                  <option value="EMPLOYEE">Staff Member (Tariq Khan)</option>
                  <option value="HR_OFFICER">HR Officer (Amina Sheikh)</option>
                  <option value="DEPT_HEAD">Dept Head (Muhammad Usman)</option>
                  <option value="FINANCE">Finance / CFO (Farhan Zaidi)</option>
                  <option value="CEO">CEO (Mian Muhammad)</option>
                </select>
              </div>
            )}
          </div>
        </section>

        {/* 2. EMPLOYEE PERSONAL 4 KPI METRIC CARDS */}
        <section className="hrmStatsGrid" aria-label="Employee personal metrics">
          {/* Card 1: Monthly Attendance Rate */}
          <article className="hrmStatCard">
            <div className="hrmStatHead">
              <div className="hrmStatIconBox emerald">
                <Clock size={22} />
              </div>
              <span className="hrmStatTag trendUp">
                <CheckCircle2 size={12} /> 91% Compliance
              </span>
            </div>
            <div className="hrmStatBody">
              <h3>19 Days</h3>
              <span className="hrmStatLabel">Present on Time this Month</span>
            </div>
            <div className="hrmStatFoot">
              <span style={{ color: '#059669', fontWeight: 700 }}>● 19 On Time</span>
              <span style={{ color: '#64748b' }}>•</span>
              <span style={{ color: '#d97706', fontWeight: 700 }}>● 2 Late</span>
              <span style={{ color: '#64748b' }}>•</span>
              <span style={{ color: '#64748b' }}>0 Absent</span>
            </div>
          </article>

          {/* Card 2: Available Annual Leaves */}
          <article className="hrmStatCard">
            <div className="hrmStatHead">
              <div className="hrmStatIconBox blue">
                <Calendar size={22} />
              </div>
              <span className="hrmStatTag trendUp">
                <CheckCircle2 size={12} /> Quota Active
              </span>
            </div>
            <div className="hrmStatBody">
              <h3>{leaveBalance.pending.annual ?? 9} Days</h3>
              <span className="hrmStatLabel">Annual Leave Remaining</span>
            </div>
            <div className="hrmStatFoot">
              <span>Casual: {leaveBalance.pending.casual ?? 8}d &bull; Sick: {leaveBalance.pending.sick ?? 7}d &bull; Comp-Off: 2d</span>
            </div>
          </article>

          {/* Card 3: Next Salary Pay Date / Net Pay */}
          <article className="hrmStatCard">
            <div className="hrmStatHead">
              <div className="hrmStatIconBox amber">
                <CircleDollarSign size={22} />
              </div>
              <span className="hrmStatTag trendNeutral">
                <Percent size={12} /> Direct Deposit
              </span>
            </div>
            <div className="hrmStatBody">
              <h3>01 Dec 2026</h3>
              <span className="hrmStatLabel">Next Salary Pay Date</span>
            </div>
            <div className="hrmStatFoot">
              <span style={{ color: '#059669', fontWeight: 700 }}>PKR {myEmployee.baseSalary?.toLocaleString() ?? '85,000'} Net</span>
              <span style={{ color: '#64748b' }}>&bull; {myEmployee.bankName || 'Meezan Bank Ltd'}</span>
            </div>
          </article>

          {/* Card 4: My Active Requests */}
          <article className="hrmStatCard">
            <div className="hrmStatHead">
              <div className="hrmStatIconBox purple">
                <Activity size={22} />
              </div>
              <span className="hrmStatTag trendWarning">
                <Clock3 size={12} /> Pending Review
              </span>
            </div>
            <div className="hrmStatBody">
              <h3>{myPendingLeaves.length + myOpenTickets.length}</h3>
              <span className="hrmStatLabel">My Active Support & Leave Requests</span>
            </div>
            <div className="hrmStatFoot">
              <span>{myPendingLeaves.length} Leave Application(s) &bull; {myOpenTickets.length} Helpdesk Ticket(s)</span>
            </div>
          </article>
        </section>

        {/* 3. CENTERPIECE TIME & SHIFT COMMAND CENTER */}
        <section className="hrmAttendanceGrid">
          {/* Widget 1: Personal Biometric Punch Desk */}
          <article className="hrmPunchCard">
            <div className="hrmPunchHead">
              <div className="hrmPunchHeadTitle">
                <h4>My Real-Time Attendance Punch</h4>
                <p>Biometric synced • General Shift (09:00 AM – 06:00 PM)</p>
              </div>
              <span className="hrmBadge present" style={{ fontSize: '11px' }}>
                <Clock3 size={12} /> Asia/Karachi
              </span>
            </div>

            <div className="hrmLiveTimerWrap">
              <span className="hrmLiveTimeDigits">{clockTime || '11:45:00 AM'}</span>
              <div className={`hrmLiveTimeStatus ${isClockedIn ? 'in' : isShiftCompleted ? 'in' : 'out'}`}>
                <span className="hrmPulseDot" style={{ background: isClockedIn ? '#10b981' : isShiftCompleted ? '#3b82f6' : '#ef4444' }} />
                <span>
                  {isClockedIn
                    ? `Checked In at ${myTodayAttendance?.checkIn || '08:58 AM'} (Active Shift)`
                    : isShiftCompleted
                    ? `Completed Today (${myTodayAttendance?.checkIn} – ${myTodayAttendance?.checkOut})`
                    : 'Not Checked In Yet'}
                </span>
              </div>
            </div>

            <div className="hrmShiftProgressWrap">
              <div className="hrmShiftProgressLabels">
                <span>Shift Progress</span>
                <strong>{isClockedIn ? '05h 45m / 08h 00m (72%)' : isShiftCompleted ? '08h 00m / 08h 00m (100%)' : '00h 00m / 08h 00m (0%)'}</strong>
              </div>
              <div className="hrmShiftProgressBar">
                <div
                  className="hrmShiftProgressFill"
                  style={{ width: isClockedIn ? '72%' : isShiftCompleted ? '100%' : '0%' }}
                />
              </div>
            </div>

            <div className="hrmPunchActions">
              <button
                type="button"
                className={`hrmPunchBtn ${isClockedIn ? 'checkOut' : 'checkIn'}`}
                onClick={handlePunch}
              >
                {isClockedIn ? (
                  <>
                    <X size={16} /> Punch Out / End Shift
                  </>
                ) : (
                  <>
                    <Check size={16} /> Punch In / Start Shift
                  </>
                )}
              </button>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px', fontSize: '11px', color: '#64748b' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <MapPin size={12} /> Head Office (Lahore HQ - Plant 3)
              </span>
              <button
                type="button"
                onClick={() => switchTab('attendance')}
                style={{ background: 'none', border: 'none', color: '#2563eb', fontWeight: 600, cursor: 'pointer', padding: 0 }}
              >
                Fix Missed Punch &rarr;
              </button>
            </div>
          </article>

          {/* Widget 2: My Weekly Working Hours Bar Chart */}
          <article className="hrmTrendCard">
            <div className="hrmCardHead">
              <div className="hrmPunchHeadTitle">
                <h4>My Weekly Attendance & Working Hours</h4>
                <p>Mon 23 Nov – Sat 28 Nov 2026 &bull; Daily shift hours</p>
              </div>
              <div className="hrmBadge present" style={{ fontSize: '11px' }}>
                <TrendingUp size={12} /> Avg: 8.3 hrs/day
              </div>
            </div>

            <div className="hrmBarsContainer">
              {weeklyTrend.map(bar => (
                <div className="hrmBarCol" key={bar.day}>
                  <div className="hrmBarTrack">
                    <div
                      className="hrmBarFill"
                      style={{
                        height: `${Math.min(100, (bar.hours / 9) * 100)}%`,
                        background: bar.hours >= 8 ? '#10b981' : bar.hours > 0 ? '#f59e0b' : '#e2e8f0'
                      }}
                      title={`${bar.day}: ${bar.hours} hours`}
                    />
                  </div>
                  <span className="hrmBarDay">{bar.day}</span>
                  <span style={{ fontSize: '10px', color: '#64748b', fontWeight: 600 }}>{bar.hours}h</span>
                </div>
              ))}
            </div>

            <div className="hrmTrendFoot">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#10b981' }} />
                <span>On Time (&ge; 8.0 hrs)</span>
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#f59e0b' }} />
                <span>Late Arrival (&lt; 8.0 hrs)</span>
              </span>
            </div>
          </article>
        </section>

        {/* 4. LOWER OPERATIONS SPLIT GRID */}
        <section className="hrmOperationsGrid">
          {/* Left Column: My Attendance Log & Financial Dues */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            {/* My Recent Daily Punches */}
            <div className="hrmCard" style={{ padding: 0, overflow: 'hidden' }}>
              <div className="hrmCardHead" style={{ padding: '20px 24px 16px' }}>
                <div className="hrmCardTitle">
                  <h4>My Recent Daily Attendance Log</h4>
                  <p>Daily biometric punches recorded in ARG ERP</p>
                </div>
                <button
                  type="button"
                  className="hrDashboardTextLink"
                  onClick={() => switchTab('attendance')}
                  style={{ fontSize: '12px', color: '#2563eb', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}
                >
                  View All &rarr;
                </button>
              </div>

              <div className="hrTableContainer" style={{ border: 'none', borderRadius: 0 }}>
                <table className="hrTable">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Shift</th>
                      <th>Check In</th>
                      <th>Check Out</th>
                      <th>Hours</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(myAttendanceHistory.length > 0 ? myAttendanceHistory : attendance.slice(0, 5)).map(rec => (
                      <tr key={rec.id}>
                        <td>
                          <strong>{rec.date}</strong>
                        </td>
                        <td>{rec.shift || '09:00 - 18:00'}</td>
                        <td>
                          <span style={{ color: '#059669', fontWeight: 600 }}>{rec.checkIn}</span>
                        </td>
                        <td>
                          <span style={{ color: rec.checkOut === '--:--' ? '#d97706' : '#1e293b', fontWeight: 600 }}>
                            {rec.checkOut}
                          </span>
                        </td>
                        <td>{rec.workingHours || (rec.checkOut !== '--:--' ? '8.0' : 'In Progress')} hrs</td>
                        <td>
                          <span className={`hrBadge ${rec.status === 'Present' ? 'success' : rec.status === 'Late' ? 'warning' : 'neutral'}`}>
                            {rec.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* My Salary Advance Status */}
            <div className="hrmCard">
              <div className="hrmCardHead">
                <div className="hrmCardTitle">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <CreditCard size={18} color="#2563eb" />
                    <h4 style={{ margin: 0 }}>My Salary Advance & Loan Status</h4>
                  </div>
                  <p>Emergency funds and automated monthly payroll deductions</p>
                </div>
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => switchTab('payroll')}
                  style={{ fontSize: '11px', padding: '5px 10px' }}
                >
                  Apply Advance
                </button>
              </div>

              {myAdvances.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {myAdvances.slice(0, 2).map((adv: any) => (
                    <div
                      key={adv.id}
                      style={{
                        padding: '12px 16px',
                        borderRadius: '10px',
                        background: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '12px'
                      }}
                    >
                      <div>
                        <strong style={{ color: '#2563eb', fontSize: '13px' }}>{adv.advance_no || `ADV-${adv.id}`}</strong>
                        <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
                          PKR {Number(adv.amount).toLocaleString()} &bull; {adv.repayment_months || 5} Months (PKR {Number(adv.monthly_deduction || Math.round(adv.amount / 5)).toLocaleString()}/mo)
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <span className={`hrBadge ${adv.status === 'Disbursed' ? 'success' : adv.status === 'Approved' ? 'info' : 'warning'}`}>
                          {adv.status}
                        </span>
                        <div style={{ fontSize: '11px', color: '#b91c1c', fontWeight: 600, marginTop: '3px' }}>
                          Bal: PKR {Number(adv.remaining_balance || adv.amount).toLocaleString()}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ padding: '16px', borderRadius: '10px', background: '#f8fafc', border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <strong style={{ fontSize: '13px', color: '#0f172a' }}>No Active Loans or Advances</strong>
                    <div style={{ fontSize: '12px', color: '#64748b' }}>Apply for an emergency loan or salary advance up to 1 month base salary.</div>
                  </div>
                  <button
                    type="button"
                    className="button primary"
                    onClick={() => switchTab('payroll')}
                    style={{ fontSize: '12px', padding: '6px 12px' }}
                  >
                    Apply Now
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Leaves, Holidays & Assets */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            {/* My Leave Quota Breakdown with Progress Bars */}
            <div className="hrmCard">
              <div className="hrmCardHead">
                <div className="hrmCardTitle">
                  <h4>My Leave Balances & Quotas</h4>
                  <p>Statutory Pakistan labor law leave allocations (2026)</p>
                </div>
                <button
                  type="button"
                  className="hrDashboardTextLink"
                  onClick={() => switchTab('leaves')}
                  style={{ fontSize: '12px', color: '#2563eb', fontWeight: 600 }}
                >
                  Apply Leave &rarr;
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {/* Annual Leave */}
                <div className="hrmLeaveProgressItem">
                  <div className="hrmLeaveProgressHead">
                    <span style={{ fontWeight: 600, color: '#0f172a' }}>Annual / Privilege Leave</span>
                    <span style={{ color: '#2563eb', fontWeight: 700 }}>
                      {leaveBalance.pending.annual ?? 9} / {leaveBalance.total.annual ?? 14} Days Left
                    </span>
                  </div>
                  <div className="hrmLeaveProgressBar">
                    <div
                      className="hrmLeaveProgressFill"
                      style={{
                        width: `${Math.round(((leaveBalance.pending.annual ?? 9) / (leaveBalance.total.annual ?? 14)) * 100)}%`,
                        background: '#2563eb'
                      }}
                    />
                  </div>
                </div>

                {/* Casual Leave */}
                <div className="hrmLeaveProgressItem">
                  <div className="hrmLeaveProgressHead">
                    <span style={{ fontWeight: 600, color: '#0f172a' }}>Casual Leave</span>
                    <span style={{ color: '#059669', fontWeight: 700 }}>
                      {leaveBalance.pending.casual ?? 8} / {leaveBalance.total.casual ?? 10} Days Left
                    </span>
                  </div>
                  <div className="hrmLeaveProgressBar">
                    <div
                      className="hrmLeaveProgressFill"
                      style={{
                        width: `${Math.round(((leaveBalance.pending.casual ?? 8) / (leaveBalance.total.casual ?? 10)) * 100)}%`,
                        background: '#059669'
                      }}
                    />
                  </div>
                </div>

                {/* Sick Leave */}
                <div className="hrmLeaveProgressItem">
                  <div className="hrmLeaveProgressHead">
                    <span style={{ fontWeight: 600, color: '#0f172a' }}>Sick Leave (Medical)</span>
                    <span style={{ color: '#d97706', fontWeight: 700 }}>
                      {leaveBalance.pending.sick ?? 7} / {leaveBalance.total.sick ?? 8} Days Left
                    </span>
                  </div>
                  <div className="hrmLeaveProgressBar">
                    <div
                      className="hrmLeaveProgressFill"
                      style={{
                        width: `${Math.round(((leaveBalance.pending.sick ?? 7) / (leaveBalance.total.sick ?? 8)) * 100)}%`,
                        background: '#d97706'
                      }}
                    />
                  </div>
                </div>

                {/* Comp-Off */}
                <div className="hrmLeaveProgressItem">
                  <div className="hrmLeaveProgressHead">
                    <span style={{ fontWeight: 600, color: '#0f172a' }}>Compensatory Off (Comp-Off)</span>
                    <span style={{ color: '#7c3aed', fontWeight: 700 }}>2 / 3 Days Left</span>
                  </div>
                  <div className="hrmLeaveProgressBar">
                    <div
                      className="hrmLeaveProgressFill"
                      style={{ width: '67%', background: '#7c3aed' }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Upcoming Gazetted Public Holidays */}
            <div className="hrmCard">
              <div className="hrmCardHead">
                <div className="hrmCardTitle">
                  <h4>Upcoming Public Holidays</h4>
                  <p>Pakistan gazetted and corporate holidays schedule</p>
                </div>
                <CalendarDays size={16} color="#64748b" />
              </div>

              <div className="hrmHolidaysList">
                {upcomingHolidays.map(hol => (
                  <div className="hrmHolidayItem" key={hol.name}>
                    <div className="hrmHolidayDateBox">
                      <span>{hol.date.split(' ')[0]}</span>
                      <span>{hol.date.split(' ')[1]}</span>
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <strong style={{ fontSize: '12px', color: '#0f172a', display: 'block' }}>{hol.name}</strong>
                      <span style={{ fontSize: '11px', color: '#64748b' }}>{hol.type} &bull; {hol.day}</span>
                    </div>
                    <span className="hrmBadge present" style={{ fontSize: '10px' }}>
                      {hol.inDays}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* My Assigned Custody Assets & Quick Document Requests */}
            <div className="hrmCard">
              <div className="hrmCardHead">
                <div className="hrmCardTitle">
                  <h4>My Assigned Company Assets</h4>
                  <p>Custody equipment and official documents</p>
                </div>
                <button
                  type="button"
                  className="hrDashboardTextLink"
                  onClick={() => switchTab('ess')}
                  style={{ fontSize: '11px' }}
                >
                  Request Letter &rarr;
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {(myEmployee.assets && myEmployee.assets.length > 0 ? myEmployee.assets : [
                  { id: 'ast-1', code: 'AST-CRD-0101', name: 'Biometric Smart Access Card', category: 'Security', condition: 'Active' },
                  { id: 'ast-2', code: 'AST-UNF-2026', name: 'Safety Helmet & Plant Uniform', category: 'Safety', condition: 'Issued' }
                ]).map((ast: any) => (
                  <div
                    key={ast.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      background: '#f8fafc',
                      padding: '10px 14px',
                      borderRadius: '10px',
                      border: '1px solid #f1f5f9',
                      fontSize: '12px'
                    }}
                  >
                    <div>
                      <strong style={{ color: '#0f172a' }}>{ast.name}</strong>
                      <div style={{ color: '#64748b', fontSize: '11px' }}>{ast.code} &bull; {ast.category}</div>
                    </div>
                    <span className="hrBadge info">{ast.condition}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </div>
    );
  }

  // RENDER: EXECUTIVE WORKFORCE MANAGEMENT DASHBOARD (Managers & Admin)
  return (
    <div className="hrmDashboard">
      {/* 1. HERO BANNER (Dribbble XongoLab Style) */}
      <section className="hrmHeroBanner">
        <div className="hrmHeroLeft">
          <div className="hrmHeroAvatar" style={{ background: getAvatarBg(currentUserName) }}>
            {getInitials(currentUserName)}
          </div>
          <div className="hrmHeroText">
            <h2>
              Welcome back, {currentUserName} <span style={{ fontSize: '20px' }}>👋</span>
            </h2>
            <p>
              {isEmployee
                ? 'Track your daily shift, check work hours, and view company announcements in real time.'
                : 'Workforce pulse, real-time biometric attendance tracking, and pending staff approvals.'}
            </p>
            <div className="hrmHeroMetaPill">
              <Building2 size={13} />
              <span>{companyName}</span>
              <span style={{ opacity: 0.5 }}>•</span>
              <span style={{ textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                {isEmployee ? 'Staff Account' : currentRole.replace('_', ' ')}
              </span>
            </div>
          </div>
        </div>

        <div className="hrmHeroRight">
          {/* Live Clock Card */}
          <div className="hrmClockCard">
            <div className="hrmClockTime">
              <span className="hrmPulseDot" />
              <span>{clockTime || '11:45:00 AM'}</span>
            </div>
            <div className="hrmClockDate">{clockDate || 'Friday, Nov 27, 2026'}</div>
          </div>

          {/* Quick Shortcuts */}
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="hrmHeroActionBtn"
              onClick={() => switchTab('attendance')}
              title="Open full attendance module"
            >
              <Clock size={15} /> Attendance Logs
            </button>
            <button
              type="button"
              className="hrmHeroActionBtn secondary"
              onClick={() => switchTab(isEmployee ? 'leaves' : 'directory')}
              title={isEmployee ? 'Request leave' : 'View directory'}
            >
              {isEmployee ? <Calendar size={15} /> : <Users size={15} />}
              <span>{isEmployee ? 'Apply Leave' : 'Staff Directory'}</span>
            </button>
          </div>

          {/* Persona Switcher Preview for Superadmin */}
          {isSuperAdminUser && setPersona && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'rgba(255,255,255,0.18)', padding: '5px 10px', borderRadius: '10px' }}>
              <span style={{ fontSize: '11px', fontWeight: 600, color: '#fff' }}>View as:</span>
              <select
                value={currentRole}
                onChange={e => {
                  setPersona(e.target.value as HrPersona);
                  if (notify) notify(`Switched preview view to ${e.target.value}`);
                }}
                style={{
                  background: '#ffffff',
                  color: '#1e3a8a',
                  border: 'none',
                  borderRadius: '6px',
                  padding: '4px 8px',
                  fontSize: '11px',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                <option value="SUPERADMIN">Admin / HR Desk</option>
                <option value="EMPLOYEE">Staff Member (Tariq Khan)</option>
                <option value="HR_OFFICER">HR Officer (Amina Sheikh)</option>
                <option value="DEPT_HEAD">Dept Head (Muhammad Usman)</option>
                <option value="FINANCE">Finance / CFO (Farhan Zaidi)</option>
                <option value="CEO">CEO (Mian Muhammad)</option>
              </select>
            </div>
          )}
        </div>
      </section>

      {/* 2. EXECUTIVE KPI CARDS */}
      <section className="hrmStatsGrid" aria-label="Workforce key metrics">
        {/* Card 1: Total Employees */}
        <article className="hrmStatCard">
          <div className="hrmStatHead">
            <div className="hrmStatIconBox blue">
              <Users size={22} />
            </div>
            <span className="hrmStatTag trendUp">
              <TrendingUp size={12} /> Active
            </span>
          </div>
          <div className="hrmStatBody">
            <h3>{totalEmployees}</h3>
            <span className="hrmStatLabel">Total Workforce</span>
          </div>
          <div className="hrmStatFoot">
            <Building2 size={13} />
            <span>5 Core Departments • Lahore HQ</span>
          </div>
        </article>

        {/* Card 2: Today's Attendance */}
        <article className="hrmStatCard">
          <div className="hrmStatHead">
            <div className="hrmStatIconBox emerald">
              <Clock size={22} />
            </div>
            <span className="hrmStatTag trendUp">
              <CheckCircle2 size={12} /> {attendanceRate}% Today
            </span>
          </div>
          <div className="hrmStatBody">
            <h3>
              {presentCount} <span style={{ fontSize: '18px', color: '#64748b', fontWeight: 500 }}>/ {totalEmployees}</span>
            </h3>
            <span className="hrmStatLabel">Workforce Present</span>
          </div>
          <div className="hrmStatFoot">
            <span style={{ color: '#059669', fontWeight: 700 }}>● {onTimeCount} On Time</span>
            <span style={{ color: '#64748b' }}>•</span>
            <span style={{ color: '#d97706', fontWeight: 700 }}>● {lateCount} Late</span>
          </div>
        </article>

        {/* Card 3: On Leave Today */}
        <article className="hrmStatCard">
          <div className="hrmStatHead">
            <div className="hrmStatIconBox amber">
              <Calendar size={22} />
            </div>
            <span className="hrmStatTag trendWarning">
              <Percent size={12} /> {leavePct}% on leave
            </span>
          </div>
          <div className="hrmStatBody">
            <h3>{onLeaveCount}</h3>
            <span className="hrmStatLabel">Staff on Approved Leave</span>
          </div>
          <div className="hrmStatFoot">
            <AlertCircle size={13} color="#d97706" />
            <span>{pendingLeaves.length} pending review requests</span>
          </div>
        </article>

        {/* Card 4: Action Items */}
        <article className="hrmStatCard">
          <div className="hrmStatHead">
            <div className="hrmStatIconBox purple">
              <ShieldCheck size={22} />
            </div>
            <span className="hrmStatTag trendNeutral">
              <Activity size={12} /> Needs Action
            </span>
          </div>
          <div className="hrmStatBody">
            <h3>{totalActionItems}</h3>
            <span className="hrmStatLabel">Pending Approvals</span>
          </div>
          <div className="hrmStatFoot">
            <span>{pendingLeaves.length} Leaves • {pendingExpenses.length} Expenses</span>
          </div>
        </article>
      </section>

      {/* 3. HERO ATTENDANCE & TIME TRACKER FEATURE (The Core User Request) */}
      <section className="hrmAttendanceGrid">
        {/* Widget 1: Daily Clock-In / Clock-Out Desk */}
        <article className="hrmPunchCard">
          <div className="hrmPunchHead">
            <div className="hrmPunchHeadTitle">
              <h4>Real-Time Attendance Punch</h4>
              <p>Biometric synced • General Shift (09:00 AM – 06:00 PM)</p>
            </div>
            <span className="hrmBadge present" style={{ fontSize: '11px' }}>
              <Clock3 size={12} /> Asia/Karachi
            </span>
          </div>

          <div className="hrmLiveTimerWrap">
            <span className="hrmLiveTimeDigits">{clockTime || '11:45:00 AM'}</span>
            <div className={`hrmLiveTimeStatus ${isClockedIn ? 'in' : isShiftCompleted ? 'in' : 'out'}`}>
              <span className="hrmPulseDot" style={{ background: isClockedIn ? '#10b981' : isShiftCompleted ? '#3b82f6' : '#ef4444' }} />
              <span>
                {isClockedIn
                  ? `Checked In at ${myTodayAttendance?.checkIn || '08:58 AM'} (Active Shift)`
                  : isShiftCompleted
                  ? `Completed Today (${myTodayAttendance?.checkIn} – ${myTodayAttendance?.checkOut})`
                  : 'Not Checked In Yet'}
              </span>
            </div>
          </div>

          <div className="hrmShiftProgressWrap">
            <div className="hrmShiftProgressLabels">
              <span>Shift Progress</span>
              <strong>{isClockedIn ? '05h 45m / 08h 00m (72%)' : isShiftCompleted ? '08h 00m / 08h 00m (100%)' : '00h 00m / 08h 00m (0%)'}</strong>
            </div>
            <div className="hrmShiftProgressBar">
              <div
                className="hrmShiftProgressFill"
                style={{ width: isClockedIn ? '72%' : isShiftCompleted ? '100%' : '0%' }}
              />
            </div>
          </div>

          <div className="hrmPunchActions">
            <button
              type="button"
              className={`hrmPunchBtn ${isClockedIn ? 'checkOut' : 'checkIn'}`}
              onClick={handlePunch}
            >
              {isClockedIn ? (
                <>
                  <X size={16} /> Punch Out / End Shift
                </>
              ) : (
                <>
                  <Check size={16} /> Punch In / Start Shift
                </>
              )}
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
            <MapPin size={12} />
            <span>Head Office (Lahore HQ) • Synced to LAN IP 192.168.1.104</span>
          </div>
        </article>

        {/* Widget 2: Workforce Attendance Donut Chart */}
        <article className="hrmDonutCard">
          <div className="hrmPunchHeadTitle">
            <h4>Today's Attendance Ratio</h4>
            <p>Workforce presence breakdown for {today}</p>
          </div>

          <div className="hrmDonutVisualWrap">
            <svg width="150" height="150" viewBox="0 0 120 120">
              {/* Background circle */}
              <circle
                cx="60"
                cy="60"
                r={radius}
                fill="transparent"
                stroke="#e2e8f0"
                strokeWidth="12"
              />
              {/* On Time Segment (Emerald) */}
              <circle
                cx="60"
                cy="60"
                r={radius}
                fill="transparent"
                stroke="#10b981"
                strokeWidth="12"
                strokeDasharray={`${onTimeStroke} ${circumference}`}
                strokeDashoffset="0"
                strokeLinecap="round"
                transform="rotate(-90 60 60)"
              />
              {/* Late Segment (Amber) */}
              <circle
                cx="60"
                cy="60"
                r={radius}
                fill="transparent"
                stroke="#f59e0b"
                strokeWidth="12"
                strokeDasharray={`${lateStroke} ${circumference}`}
                strokeDashoffset={-onTimeStroke}
                strokeLinecap="round"
                transform="rotate(-90 60 60)"
              />
              {/* On Leave Segment (Purple) */}
              <circle
                cx="60"
                cy="60"
                r={radius}
                fill="transparent"
                stroke="#8b5cf6"
                strokeWidth="12"
                strokeDasharray={`${leaveStroke} ${circumference}`}
                strokeDashoffset={-(onTimeStroke + lateStroke)}
                strokeLinecap="round"
                transform="rotate(-90 60 60)"
              />
            </svg>
            <div className="hrmDonutCenterText">
              <div className="hrmDonutCenterNumber">{attendanceRate}%</div>
              <div className="hrmDonutCenterLabel">Present</div>
            </div>
          </div>

          <div className="hrmDonutLegend">
            <div className="hrmLegendItem">
              <span className="hrmLegendDot" style={{ background: '#10b981' }} />
              <span>On Time: <b>{onTimeCount}</b></span>
            </div>
            <div className="hrmLegendItem">
              <span className="hrmLegendDot" style={{ background: '#f59e0b' }} />
              <span>Late: <b>{lateCount}</b></span>
            </div>
            <div className="hrmLegendItem">
              <span className="hrmLegendDot" style={{ background: '#8b5cf6' }} />
              <span>On Leave: <b>{onLeaveCount}</b></span>
            </div>
            <div className="hrmLegendItem">
              <span className="hrmLegendDot" style={{ background: '#cbd5e1' }} />
              <span>Not Checked: <b>{absentCount}</b></span>
            </div>
          </div>
        </article>

        {/* Widget 3: Weekly Attendance Trend Chart */}
        <article className="hrmWeeklyCard">
          <div className="hrmPunchHeadTitle">
            <h4>Weekly Attendance Trend</h4>
            <p>Mon – Sat attendance consistency (Avg 93.5%)</p>
          </div>

          <div className="hrmBarChartWrap">
            {weeklyTrend.map(item => (
              <div className="hrmBarCol" key={item.day}>
                <span className="hrmBarPct">{item.rate}%</span>
                <div
                  className="hrmBarPill"
                  style={{
                    height: `${item.rate * 0.9}%`,
                    background: item.rate >= 95 ? 'linear-gradient(180deg, #10b981 0%, #059669 100%)' : 'linear-gradient(180deg, #3b82f6 0%, #1d4ed8 100%)'
                  }}
                  title={`${item.day}: ${item.rate}% attendance (${item.hours} hrs avg)`}
                />
                <span className="hrmBarLabel">{item.day}</span>
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '10px', borderTop: '1px solid #f1f5f9', fontSize: '12px', color: '#64748b' }}>
            <span>Weekly target: <b>90%</b></span>
            <span style={{ color: '#059669', fontWeight: 700 }}>+3.5% vs Last Week</span>
          </div>
        </article>
      </section>

      {/* 4. LOWER OPERATIONS SECTION: LIVE ROSTER TABLE & PENDING APPROVALS */}
      <section className="hrmLowerGrid">
        {/* Left Column: Today's Live Attendance Roster */}
        <div className="hrmCard">
          <div className="hrmCardHead">
            <div className="hrmCardTitle">
              <h4>Live Staff Attendance Roster</h4>
              <p>Real-time clock-in log for {today} • {filteredRoster.length} staff displayed</p>
            </div>

            <div className="hrmSearchFilterWrap">
              <div className="hrmSearchInput">
                <Search size={14} color="#64748b" />
                <input
                  type="text"
                  placeholder="Search name, dept..."
                  value={rosterQuery}
                  onChange={e => setRosterQuery(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', gap: '4px' }}>
                {(['ALL', 'ON_TIME', 'LATE', 'ON_LEAVE'] as const).map(tab => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setRosterFilter(tab)}
                    style={{
                      padding: '4px 8px',
                      fontSize: '11px',
                      fontWeight: 600,
                      borderRadius: '6px',
                      border: rosterFilter === tab ? '1px solid #2563eb' : '1px solid #e2e8f0',
                      background: rosterFilter === tab ? '#eff6ff' : '#ffffff',
                      color: rosterFilter === tab ? '#2563eb' : '#64748b',
                      cursor: 'pointer'
                    }}
                  >
                    {tab === 'ALL' ? 'All' : tab === 'ON_TIME' ? 'On Time' : tab === 'LATE' ? 'Late' : 'On Leave'}
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', gap: '6px' }}>
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => {
                    const exportData = filteredRoster.map(r => ({
                      Code: r.code,
                      Name: r.name,
                      Department: r.department,
                      Designation: r.designation,
                      Status: r.statusText,
                      'Clock In': r.checkIn,
                      'Clock Out': r.checkOut,
                      Hours: r.hours
                    }));
                    exportToExcel(exportData, `Attendance_Roster_${today}.xlsx`, 'Today_Attendance');
                  }}
                  style={{ padding: '5px 8px', fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                  title="Export to Excel"
                >
                  <Download size={12} /> Excel
                </button>
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => {
                    openPrintPdfWindow({
                      title: `Daily Attendance Roster — ${today}`,
                      subtitle: `${companyName} • Generated at ${clockTime}`,
                      columns: [
                        { header: 'Emp Code', key: 'code' },
                        { header: 'Employee', key: 'name' },
                        { header: 'Department', key: 'department' },
                        { header: 'Status', key: 'statusText' },
                        { header: 'Clock In', key: 'checkIn' },
                        { header: 'Clock Out', key: 'checkOut' },
                        { header: 'Hours', key: 'hours' }
                      ],
                      rows: filteredRoster
                    });
                  }}
                  style={{ padding: '5px 8px', fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                  title="Print PDF"
                >
                  <Printer size={12} /> PDF
                </button>
              </div>
            </div>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table className="hrmTable">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Department</th>
                  <th>Clock In</th>
                  <th>Clock Out</th>
                  <th>Hours</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredRoster.slice(0, 7).map(emp => (
                  <tr key={emp.id}>
                    <td>
                      <div className="hrmEmpCell">
                        <div className="hrmAvatar" style={{ background: getAvatarBg(emp.name) }}>
                          {getInitials(emp.name)}
                        </div>
                        <div className="hrmEmpDetails">
                          <strong>{emp.name}</strong>
                          <span>{emp.code} • {emp.designation}</span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span style={{ fontWeight: 500, color: '#334155' }}>{emp.department}</span>
                    </td>
                    <td>
                      <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>{emp.checkIn}</span>
                    </td>
                    <td>
                      <span style={{ fontVariantNumeric: 'tabular-nums', color: '#64748b' }}>{emp.checkOut}</span>
                    </td>
                    <td>
                      <span style={{ fontSize: '12px', color: '#475569' }}>{emp.hours}</span>
                    </td>
                    <td>
                      <span
                        className={`hrmBadge ${
                          emp.statusText === 'On Time'
                            ? 'present'
                            : emp.statusText === 'Late'
                            ? 'late'
                            : emp.statusText === 'On Leave'
                            ? 'leave'
                            : 'absent'
                        }`}
                      >
                        {emp.statusText}
                      </span>
                    </td>
                  </tr>
                ))}
                {!filteredRoster.length && (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: '30px', color: '#94a3b8' }}>
                      No staff members match the selected criteria.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div style={{ padding: '12px 20px', borderTop: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '12px', color: '#64748b' }}>
              Showing {Math.min(7, filteredRoster.length)} of {filteredRoster.length} employees
            </span>
            <button
              type="button"
              className="hrDashboardTextLink"
              onClick={() => switchTab('attendance')}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#2563eb', fontWeight: 600, fontSize: '12px' }}
            >
              View Full Shift Roster & History <ChevronRight size={14} />
            </button>
          </div>
        </div>

        {/* Right Column: Approvals & Holidays */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {/* Pending Leave Requests Card */}
          <div className="hrmCard">
            <div className="hrmCardHead">
              <div className="hrmCardTitle">
                <h4>Pending Leave Requests</h4>
                <p>{pendingLeaves.length} requests awaiting managerial review</p>
              </div>
              <button
                type="button"
                className="hrDashboardTextLink"
                onClick={() => switchTab('leaves')}
                style={{ fontSize: '11px', color: '#2563eb', fontWeight: 600 }}
              >
                View all ({pendingLeaves.length})
              </button>
            </div>

            <div className="hrmApprovalList">
              {pendingLeaves.slice(0, 3).map(lv => (
                <div className="hrmApprovalItem" key={lv.id}>
                  <div className="hrmApprovalTop">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <div className="hrmAvatar" style={{ width: '32px', height: '32px', fontSize: '11px', background: getAvatarBg(lv.employeeName) }}>
                        {getInitials(lv.employeeName)}
                      </div>
                      <div>
                        <strong style={{ fontSize: '13px', color: '#0f172a' }}>{lv.employeeName}</strong>
                        <div style={{ fontSize: '11px', color: '#64748b' }}>
                          {lv.leaveType} • {lv.totalDays} {lv.totalDays === 1 ? 'day' : 'days'}
                        </div>
                      </div>
                    </div>
                    <span className="hrmBadge late" style={{ fontSize: '10px' }}>
                      Pending
                    </span>
                  </div>

                  <div style={{ fontSize: '12px', color: '#475569', background: '#f8fafc', padding: '6px 10px', borderRadius: '6px' }}>
                    <Calendar size={11} style={{ display: 'inline', marginRight: '5px' }} />
                    <b>{lv.startDate}</b> to <b>{lv.endDate}</b> ({lv.reason || 'Personal / Family requirement'})
                  </div>

                  {!isEmployee && (
                    <div className="hrmApprovalActionBtns">
                      <button
                        type="button"
                        className="hrmActionBtn approve"
                        onClick={() => handleLeaveDecision(lv.id, 'Approved')}
                      >
                        <Check size={13} /> Approve
                      </button>
                      <button
                        type="button"
                        className="hrmActionBtn reject"
                        onClick={() => handleLeaveDecision(lv.id, 'Rejected')}
                      >
                        <X size={13} /> Decline
                      </button>
                    </div>
                  )}
                </div>
              ))}

              {!pendingLeaves.length && (
                <div style={{ padding: '24px', textAlign: 'center', color: '#64748b', fontSize: '12px' }}>
                  <CheckCircle2 size={24} color="#10b981" style={{ margin: '0 auto 6px' }} />
                  <div>All leave requests have been reviewed!</div>
                </div>
              )}
            </div>
          </div>

          {/* Upcoming Holidays & Events Card */}
          <div className="hrmCard">
            <div className="hrmCardHead">
              <div className="hrmCardTitle">
                <h4>Upcoming Holidays</h4>
                <p>Public & corporate holidays schedule</p>
              </div>
              <CalendarDays size={16} color="#64748b" />
            </div>

            <div className="hrmHolidaysList">
              {upcomingHolidays.map(hol => (
                <div className="hrmHolidayItem" key={hol.name}>
                  <div className="hrmHolidayDateBox">
                    <span>{hol.date.split(' ')[0]}</span>
                    <span>{hol.date.split(' ')[1]}</span>
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <strong style={{ fontSize: '12px', color: '#0f172a', display: 'block' }}>{hol.name}</strong>
                    <span style={{ fontSize: '11px', color: '#64748b' }}>{hol.type} • {hol.day}</span>
                  </div>
                  <span className="hrmBadge present" style={{ fontSize: '10px' }}>
                    {hol.inDays}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* If Employee: Show Personal Balances & Latest Payslip */}
          {isEmployee && (
            <div className="hrmCard" style={{ padding: '18px 20px', gap: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h4 style={{ margin: 0, fontSize: '14px', fontWeight: 700, color: '#0f172a' }}>My Leave Quotas</h4>
                <button type="button" className="hrDashboardTextLink" onClick={() => switchTab('leaves')} style={{ fontSize: '11px' }}>
                  Request Time Off <ArrowUpRight size={12} />
                </button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px' }}>
                <div style={{ background: '#eff6ff', padding: '10px', borderRadius: '10px', textAlign: 'center' }}>
                  <small style={{ color: '#2563eb', fontWeight: 600, fontSize: '11px' }}>Annual</small>
                  <strong style={{ display: 'block', fontSize: '18px', color: '#1e3a8a' }}>{leaveBalance.pending.annual}d</strong>
                  <span style={{ fontSize: '10px', color: '#64748b' }}>of {leaveBalance.total.annual}d</span>
                </div>
                <div style={{ background: '#ecfdf5', padding: '10px', borderRadius: '10px', textAlign: 'center' }}>
                  <small style={{ color: '#059669', fontWeight: 600, fontSize: '11px' }}>Casual</small>
                  <strong style={{ display: 'block', fontSize: '18px', color: '#065f46' }}>{leaveBalance.pending.casual}d</strong>
                  <span style={{ fontSize: '10px', color: '#64748b' }}>of {leaveBalance.total.casual}d</span>
                </div>
                <div style={{ background: '#fef3c7', padding: '10px', borderRadius: '10px', textAlign: 'center' }}>
                  <small style={{ color: '#d97706', fontWeight: 600, fontSize: '11px' }}>Sick</small>
                  <strong style={{ display: 'block', fontSize: '18px', color: '#92400e' }}>{leaveBalance.pending.sick}d</strong>
                  <span style={{ fontSize: '10px', color: '#64748b' }}>of {leaveBalance.total.sick}d</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
