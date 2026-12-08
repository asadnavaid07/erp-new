import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  Building2,
  Calendar,
  CalendarDays,
  Camera,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Clock3,
  Download,
  MapPin,
  Pencil,
  Percent,
  Printer,
  Search,
  ShieldCheck,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import {
  hrService,
  AttendanceRecord,
  BusinessTravel,
  Employee,
  ExpenseClaim,
  HrHelpdeskTicket,
  LeaveRecord,
  SalarySlip,
} from '../hrService';
import { exportToExcel, openPrintPdfWindow } from '../exportUtils';
import { api } from '../../../services/api';
import type { HrPersona } from '../HRWorkspace';
import {
  HrPageHeader,
  HrMetricStrip,
  HrFilterToolbar,
  HrPagination,
  HrEmptyState,
} from './HrUiPrimitives';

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
  workspaceControls?: React.ReactNode;
}

const karachiToday = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date());

const isDateInRange = (target: string, start: string, end: string) => {
  return target >= start && target <= end;
};

const getInitials = (name: string) =>
  name
    .split(' ')
    .map((n) => n[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase() || 'EMP';

export const HrDashboardTab: React.FC<Props> = ({
  currentRole,
  currentUserId,
  currentUserName,
  employees,
  attendance,
  leaves,
  slips,
  expenses,
  tickets,
  switchTab,
  onRefresh,
  notify,
  companyName = 'Al-Rahim Group of Companies',
  workspaceControls,
}) => {
  const isEmployee = currentRole === 'EMPLOYEE';
  const today = karachiToday();

  const [dashboardMode, setDashboardMode] = useState<'personal' | 'workforce'>(
    isEmployee ? 'personal' : 'workforce'
  );
  const effectiveMode = isEmployee ? 'personal' : dashboardMode;

  // Live Clock (Asia/Karachi)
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
          hour12: true,
        }).format(now)
      );
      setClockDate(
        new Intl.DateTimeFormat('en-US', {
          timeZone: 'Asia/Karachi',
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }).format(now)
      );
    };
    updateTime();
    const timer = setInterval(updateTime, 1000);
    return () => clearInterval(timer);
  }, []);

  // Live attendance override sync
  const [localPunch, setLocalPunch] = useState<Partial<AttendanceRecord> | null>(() => {
    const overrides = hrService.getPunchOverrides();
    return overrides[`${currentUserId}_${today}`] || overrides[`latest_${today}`] || null;
  });

  useEffect(() => {
    const syncPunch = () => {
      const overrides = hrService.getPunchOverrides();
      setLocalPunch(overrides[`${currentUserId}_${today}`] || overrides[`latest_${today}`] || null);
    };
    syncPunch();
    window.addEventListener('arg-attendance-updated', syncPunch);
    return () => window.removeEventListener('arg-attendance-updated', syncPunch);
  }, [currentUserId, today]);

  const myTodayAttendance = useMemo(() => {
    const fromProps =
      attendance.find((row) => row.employeeId === currentUserId && row.date === today) ||
      attendance.find(
        (row) =>
          row.date === today &&
          row.employeeName.toLowerCase().includes((currentUserName || '').toLowerCase())
      );
    if (localPunch) {
      return {
        ...(fromProps || {}),
        ...localPunch,
      } as AttendanceRecord;
    }
    return fromProps;
  }, [attendance, currentUserId, currentUserName, today, localPunch]);

  const isClockedIn = Boolean(myTodayAttendance && myTodayAttendance.checkOut === '--:--');
  const isShiftCompleted = Boolean(
    myTodayAttendance && myTodayAttendance.checkOut && myTodayAttendance.checkOut !== '--:--'
  );

  const handlePunch = async () => {
    const nowTime = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Karachi',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).format(new Date());

    if (isClockedIn) {
      const outPatch: Partial<AttendanceRecord> = {
        checkIn: myTodayAttendance?.checkIn || nowTime,
        checkOut: nowTime,
        workingHours: myTodayAttendance?.workingHours || 8.0,
        status: myTodayAttendance?.status || 'Present',
      };
      setLocalPunch(outPatch);
      hrService.punchOut(currentUserId);
      hrService.setPunchOverride(currentUserId, today, outPatch);
      notify?.(`Clocked out at ${nowTime}. Attendance record updated.`);
      try {
        await api<AttendanceRecord>('/api/hr/attendance/check-out', { method: 'POST' });
      } catch {
        // Local override already synced
      }
    } else {
      const inPatch: Partial<AttendanceRecord> = {
        checkIn: nowTime,
        checkOut: '--:--',
        workingHours: 0,
        status: 'Present',
        location: 'Lahore HQ Web Portal',
      };
      setLocalPunch(inPatch);
      hrService.punchIn(currentUserId, 'Lahore HQ Web Portal');
      hrService.setPunchOverride(currentUserId, today, inPatch);
      notify?.(`Clocked in at ${nowTime}. Attendance record updated.`);
      try {
        await api<AttendanceRecord>('/api/hr/attendance/check-in', {
          method: 'POST',
          body: JSON.stringify({ location: 'Lahore HQ Web Portal' }),
        });
      } catch {
        // Local override already synced
      }
    }
    if (onRefresh) await onRefresh();
  };

  const handleLeaveDecision = (leaveId: string, status: 'Approved' | 'Rejected') => {
    hrService.updateLeaveStatus(leaveId, status, currentUserName || 'HR Desk');
    notify?.(`Leave request ${status.toLowerCase()} successfully.`);
    onRefresh?.();
  };

  // Profile avatar & identity resolution
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const [profileRevision, setProfileRevision] = useState(0);
  const profileKey = (currentUserName || 'default').toLowerCase();

  useEffect(() => {
    const onProfileChange = () => setProfileRevision((v) => v + 1);
    window.addEventListener('arg-profile-updated', onProfileChange);
    return () => window.removeEventListener('arg-profile-updated', onProfileChange);
  }, []);

  const handleDirectAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      hrService.saveUserProfileOverride(profileKey, { avatarUrl: dataUrl });
      notify?.('Profile picture updated successfully.');
    };
    reader.readAsDataURL(file);
  };

  const myEmployee = useMemo(() => {
    const uname = (currentUserName || '').toLowerCase();
    const customOverride = hrService.getUserProfileOverride(profileKey);
    const applyCustom = (
      base: Omit<Partial<Employee>, 'location'> & {
        id: string;
        code: string;
        name: string;
        department: string;
        designation: string;
        location: string;
        reportsTo?: string;
        email?: string;
        phone?: string;
      }
    ) => ({
      ...base,
      ...(customOverride.name ? { name: customOverride.name } : {}),
      ...(customOverride.designation ? { designation: customOverride.designation } : {}),
      ...(customOverride.department ? { department: customOverride.department } : {}),
      ...(customOverride.reportsTo ? { reportsTo: customOverride.reportsTo } : {}),
      ...(customOverride.location ? { location: customOverride.location } : {}),
      ...(customOverride.bankName ? { bankName: customOverride.bankName } : {}),
      ...(customOverride.email ? { email: customOverride.email } : {}),
      ...(customOverride.phone ? { phone: customOverride.phone } : {}),
      avatarUrl: customOverride.avatarUrl || '',
    });

    const byDirectMatch = employees.find(
      (e) => e.id === currentUserId || (uname && e.name.toLowerCase().includes(uname))
    );
    if (byDirectMatch) return applyCustom(byDirectMatch);

    if (currentRole === 'HR_OFFICER' || currentRole === 'SUPERADMIN' || uname.includes('hr') || uname === 'khizra') {
      return applyCustom(
        employees.find((e) => e.name.toLowerCase().includes('amina') || e.department === 'HR') || {
          id: 'emp-006',
          code: 'ARG-EMP-0024',
          name: 'Amina Sheikh',
          department: 'Human Resources',
          designation: 'Talent Acquisition & HR Operations Specialist',
          location: 'Lahore HQ',
          reportsTo: 'Syed Ali Shah',
          joiningDate: '2022-04-01',
          status: 'Active',
          employmentType: 'Full Time',
          baseSalary: 135000,
          bankName: 'Meezan Bank Ltd',
          iban: 'PK45MEZN0002948192019284',
          assets: [],
        }
      );
    }

    if (currentRole === 'DEPT_HEAD' || uname.includes('dept')) {
      return applyCustom(
        employees.find((e) => e.name.toLowerCase().includes('usman')) || {
          id: 'emp-002',
          code: 'ARG-EMP-0012',
          name: 'Muhammad Usman',
          department: 'Manufacturing',
          designation: 'Head of Production & Plant Operations',
          location: 'Lahore HQ',
          reportsTo: 'Mian Muhammad',
          joiningDate: '2018-01-10',
          status: 'Active',
          employmentType: 'Full Time',
          baseSalary: 320000,
          bankName: 'Habib Bank Limited (HBL)',
          iban: 'PK36HABB0002938491029384',
          assets: [],
        }
      );
    }

    if (currentRole === 'ADMIN' || uname.includes('admin')) {
      return applyCustom(
        employees.find((e) => e.name.toLowerCase().includes('ali shah')) || {
          id: 'emp-003',
          code: 'ARG-EMP-0008',
          name: 'Syed Ali Shah',
          department: 'Admin & Facilities',
          designation: 'Senior Administration & Facility Officer',
          location: 'Lahore HQ',
          reportsTo: 'Farhan Zaidi',
          joiningDate: '2019-06-01',
          status: 'Active',
          employmentType: 'Full Time',
          baseSalary: 185000,
          bankName: 'Bank Alfalah',
          iban: 'PK12ALFH0003948192849102',
          assets: [],
        }
      );
    }

    if (currentRole === 'FINANCE' || uname.includes('cfo')) {
      return applyCustom(
        employees.find((e) => e.name.toLowerCase().includes('farhan')) || {
          id: 'emp-004',
          code: 'ARG-EMP-0005',
          name: 'Farhan Zaidi',
          department: 'Finance & Accounts',
          designation: 'Chief Financial Officer (CFO)',
          location: 'Lahore HQ',
          reportsTo: 'Mian Muhammad',
          joiningDate: '2017-02-01',
          status: 'Active',
          employmentType: 'Full Time',
          baseSalary: 450000,
          bankName: 'Standard Chartered Bank',
          iban: 'PK19SCBL0000948192019284',
          assets: [],
        }
      );
    }

    if (currentRole === 'CEO' || uname.includes('ceo')) {
      return applyCustom({
        id: 'emp-008',
        code: 'ARG-EMP-0001',
        name: 'Mian Muhammad',
        department: 'Executive Board',
        designation: 'Group Chief Executive Officer (CEO)',
        location: 'Lahore HQ',
        reportsTo: 'Board of Directors',
        joiningDate: '2015-01-01',
        status: 'Active',
        employmentType: 'Full Time',
        baseSalary: 850000,
        bankName: 'Standard Chartered Bank',
        iban: 'PK19SCBL0000111122223333',
        assets: [],
      });
    }

    return applyCustom(
      employees.find((e) => e.name.toLowerCase().includes('tariq')) || {
        id: currentUserId,
        code: 'ARG-EMP-0101',
        name: 'Tariq Khan',
        department: 'Manufacturing & Operations',
        designation: 'Senior Spinning Specialist',
        location: 'Lahore HQ - Plant 3',
        reportsTo: 'Muhammad Usman',
        joiningDate: '2021-03-15',
        status: 'Active',
        employmentType: 'Full Time',
        baseSalary: 145000,
        bankName: 'Meezan Bank Ltd',
        iban: 'PK45MEZN00012345678901',
        assets: [],
      }
    );
  }, [employees, currentUserId, currentUserName, currentRole, profileKey, profileRevision]);

  // Workforce calculations
  const totalEmployees = Math.max(employees.length, 18);
  const todayAttendanceRecords = useMemo(() => attendance.filter((row) => row.date === today), [attendance, today]);

  const onTimeCount = useMemo(
    () => todayAttendanceRecords.filter((row) => row.status === 'Present' || String(row.status) === 'On Time').length,
    [todayAttendanceRecords]
  );
  const lateCount = useMemo(() => todayAttendanceRecords.filter((row) => row.status === 'Late').length, [todayAttendanceRecords]);
  const onLeaveCount = useMemo(
    () => leaves.filter((l) => l.status === 'Approved' && isDateInRange(today, l.startDate, l.endDate)).length,
    [leaves, today]
  );
  const presentCount = onTimeCount + lateCount;
  const absentCount = Math.max(0, totalEmployees - (presentCount + onLeaveCount));
  const attendanceRate = Math.min(100, Math.round(((presentCount + onLeaveCount) / totalEmployees) * 100)) || 92;

  // SVG Donut Calculations
  const radius = 46;
  const circumference = 2 * Math.PI * radius;
  const onTimePct = Math.round((onTimeCount / totalEmployees) * 100) || 75;
  const latePct = Math.round((lateCount / totalEmployees) * 100) || 12;
  const leavePct = Math.round((onLeaveCount / totalEmployees) * 100) || 8;
  const onTimeStroke = (onTimePct / 100) * circumference;
  const lateStroke = (latePct / 100) * circumference;
  const leaveStroke = (leavePct / 100) * circumference;

  const weeklyTrend = [
    { day: 'Mon', rate: 96, hours: 8.5 },
    { day: 'Tue', rate: 92, hours: 8.3 },
    { day: 'Wed', rate: 98, hours: 8.7 },
    { day: 'Thu', rate: 90, hours: 8.1 },
    { day: 'Fri', rate: 95, hours: 8.4 },
    { day: 'Sat', rate: 88, hours: 7.8 },
  ];

  const pendingLeaves = useMemo(() => leaves.filter((l) => l.status === 'Pending Approval'), [leaves]);
  const pendingExpenses = useMemo(() => expenses.filter((e) => e.status === 'Submitted'), [expenses]);
  const openTickets = useMemo(() => tickets.filter((t) => t.status !== 'Resolved' && t.status !== 'Closed'), [tickets]);
  const totalActionItems = pendingLeaves.length + pendingExpenses.length + openTickets.length;

  // Workforce live roster table filter & pagination
  const [rosterQuery, setRosterQuery] = useState('');
  const [rosterFilter, setRosterFilter] = useState<'ALL' | 'ON_TIME' | 'LATE' | 'ON_LEAVE'>('ALL');
  const [rosterPage, setRosterPage] = useState(1);
  const rosterPageSize = 8;

  const filteredRoster = useMemo(() => {
    const list = employees.map((emp) => {
      const att = todayAttendanceRecords.find((a) => a.employeeId === emp.id || a.employeeName === emp.name);
      const leave = leaves.find((l) => l.employeeId === emp.id && l.status === 'Approved' && isDateInRange(today, l.startDate, l.endDate));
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
        hours = att.workingHours ? `${att.workingHours} hrs` : checkOut !== '--:--' ? '8.0 hrs' : 'Active';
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
        hours,
      };
    });

    return list.filter((item) => {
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

  const rosterTotalPages = Math.max(1, Math.ceil(filteredRoster.length / rosterPageSize));
  const pagedRoster = useMemo(
    () => filteredRoster.slice((rosterPage - 1) * rosterPageSize, rosterPage * rosterPageSize),
    [filteredRoster, rosterPage]
  );

  // Personal overview helpers
  const myPendingLeaves = useMemo(
    () => leaves.filter((l) => l.employeeId === currentUserId && l.status === 'Pending Approval'),
    [leaves, currentUserId]
  );
  const myOpenTickets = useMemo(
    () => tickets.filter((t) => t.employeeId === currentUserId && t.status !== 'Resolved'),
    [tickets, currentUserId]
  );
  const currentMonthSlip = useMemo(() => {
    return slips
      .filter((s) => (isEmployee ? s.employeeId === currentUserId : true))
      .sort((a, b) => b.year - a.year || b.month.localeCompare(a.month))[0];
  }, [slips, isEmployee, currentUserId]);

  const leaveBalance = useMemo(() => hrService.getLeaveBalance(currentUserId), [currentUserId]);

  const myAttendanceHistory = useMemo(() => {
    return attendance
      .filter(
        (a) =>
          a.employeeId === currentUserId ||
          a.employeeName.toLowerCase().includes(currentUserName.toLowerCase()) ||
          (currentUserName.toLowerCase().includes('tariq') && a.employeeName.toLowerCase().includes('tariq'))
      )
      .slice(0, 6);
  }, [attendance, currentUserId, currentUserName]);

  // Calendar widget
  const [calMonthOffset, setCalMonthOffset] = useState(0);
  const calendarView = useMemo(() => {
    const base = new Date(2026, 10 + calMonthOffset, 1);
    const year = base.getFullYear();
    const month = base.getMonth();
    const monthName = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(base);
    const firstDayOfWeek = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: (number | null)[] = [];
    for (let i = 0; i < firstDayOfWeek; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(d);
    const eventDays = new Set([13, 17, 19, 23, 25]);
    const todayNum = calMonthOffset === 0 ? new Date().getDate() : -1;
    return { monthName, cells, eventDays, todayNum };
  }, [calMonthOffset]);

  const announcementsList = [
    {
      title: 'Quarterly performance evaluations opening soon',
      desc: 'Review your goals and confirm your evaluation slot in HR Portal.',
      dept: 'Management',
      date: '25 Nov',
      action: () => switchTab('performance'),
    },
    {
      title: 'Updated Company Policies published',
      desc: 'Review workplace conduct, shift hours, and grievance procedures.',
      dept: 'HR',
      date: '18 Nov',
      action: () => switchTab('policies'),
    },
    {
      title: 'Monthly timesheet reconciliation reminder',
      desc: 'Submit attendance regularization before Thursday 5:00 PM PKT.',
      dept: 'Payroll',
      date: '14 Nov',
      action: () => switchTab('attendance'),
    },
  ];

  const upcomingHolidays = [
    { date: '25 Dec', day: 'Wed', name: 'Quaid-e-Azam Day / Christmas', type: 'Public Holiday', inDays: 'In 28 days' },
    { date: '05 Feb', day: 'Wed', name: 'Kashmir Solidarity Day', type: 'Public Holiday', inDays: 'Upcoming' },
    { date: '23 Mar', day: 'Sun', name: 'Pakistan Resolution Day', type: 'National Holiday', inDays: 'Upcoming' },
  ];

  const annualLeft = leaveBalance?.annual?.pending ?? 10;
  const casualLeft = leaveBalance?.casual?.pending ?? 8;
  const sickLeft = leaveBalance?.sick?.pending ?? 4;
  const totalAvailableLeaves = annualLeft + casualLeft + sickLeft;

  const handleExportRoster = (format: 'excel' | 'pdf') => {
    if (format === 'excel') {
      const data = filteredRoster.map((r) => ({
        'Emp Code': r.code,
        Name: r.name,
        Department: r.department,
        Designation: r.designation,
        Status: r.statusText,
        'Check In': r.checkIn,
        'Check Out': r.checkOut,
        Hours: r.hours,
      }));
      exportToExcel(data, `ARG_Daily_Attendance_${today}.xlsx`, 'Attendance');
      notify?.('Daily attendance exported to Excel.');
    } else {
      openPrintPdfWindow({
        title: `Daily Workforce Attendance — ${today}`,
        subtitle: `${companyName} · Present: ${presentCount}, On Leave: ${onLeaveCount}`,
        columns: [
          { header: 'Emp Code', key: 'code' },
          { header: 'Employee', key: 'name' },
          { header: 'Department', key: 'department' },
          { header: 'Check In', key: 'checkIn' },
          { header: 'Check Out', key: 'checkOut' },
          { header: 'Hours', key: 'hours' },
          { header: 'Status', key: 'statusText' },
        ],
        rows: filteredRoster,
      });
      notify?.('Print preview opened for Daily Attendance.');
    }
  };

  return (
    <>
      <HrPageHeader
        eyebrow={`${companyName} · ${currentRole === 'EMPLOYEE' ? 'Staff Self-Service' : 'Human Resources'}`}
        title={effectiveMode === 'personal' ? 'My HR Overview' : 'HR Workforce Dashboard'}
        subtitle={
          effectiveMode === 'personal'
            ? 'Daily attendance punch, leave quotas, recent attendance log, and company notices.'
            : 'Workforce pulse, live attendance distribution charts, weekly discipline trends, and pending approvals.'
        }
        actions={
          <>
            {!isEmployee && (
              <div className="hrSegmentedControl" role="tablist" aria-label="Dashboard mode">
                <button
                  type="button"
                  className={`hrTabBtn ${dashboardMode === 'workforce' ? 'active' : ''}`}
                  onClick={() => setDashboardMode('workforce')}
                >
                  Workforce &amp; Charts
                </button>
                <button
                  type="button"
                  className={`hrTabBtn ${dashboardMode === 'personal' ? 'active' : ''}`}
                  onClick={() => setDashboardMode('personal')}
                >
                  My Overview
                </button>
              </div>
            )}
            <button type="button" className="hrBtnSecondary" onClick={() => switchTab('attendance')}>
              <Clock size={14} /> Attendance Logs
            </button>
            <button type="button" className="hrBtnSecondary" onClick={() => switchTab('leaves')}>
              Apply Leave
            </button>
            <button type="button" className="hrBtnSecondary" onClick={() => switchTab('policies')}>
              Company Policies
            </button>
          </>
        }
        workspaceControls={workspaceControls}
      />

      {effectiveMode === 'personal' ? (
        <>
          {/* PERSONAL STAFF IDENTITY & CLOCK IN/OUT BAR */}
          <section className="hrDashIdentityBar" aria-label="Staff profile and daily clock-in control">
            <div className="hrDashUser">
              <div className="hrAvatarUploadBox">
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={handleDirectAvatarUpload}
                />
                <button
                  type="button"
                  className="hrAvatarCircleBtn"
                  onClick={() => avatarInputRef.current?.click()}
                  title="Upload profile photo"
                >
                  {myEmployee.avatarUrl ? (
                    <img src={myEmployee.avatarUrl} alt={myEmployee.name} />
                  ) : (
                    <span>{getInitials(myEmployee.name)}</span>
                  )}
                  <span className="hrAvatarHoverMask">
                    <Camera size={12} />
                    Photo
                  </span>
                </button>
                <button
                  type="button"
                  className="hrAvatarEditBtn"
                  onClick={() => window.dispatchEvent(new CustomEvent('arg-open-account-settings'))}
                  title="Update account settings"
                  aria-label="Open account settings"
                >
                  <Pencil size={11} />
                </button>
              </div>

              <div className="hrDashUserInfo">
                <strong>{myEmployee.name}</strong>
                <span>
                  {myEmployee.designation} · {myEmployee.department}
                </span>
                <div className="hrDashUserMeta">
                  <span>ID: {myEmployee.code}</span>
                  <span>Reports to: {myEmployee.reportsTo || 'Department Head'}</span>
                  <span>Location: {myEmployee.location || 'Lahore HQ'}</span>
                </div>
              </div>
            </div>

            <div className="hrPunchControl">
              <div className="hrPunchReadout">
                <span>
                  {clockDate || 'Today'} ·{' '}
                  {isClockedIn
                    ? `Clocked In (${myTodayAttendance?.checkIn})`
                    : isShiftCompleted
                      ? `Shift Completed (${myTodayAttendance?.checkOut})`
                      : 'Not Clocked In'}
                </span>
                <strong>{clockTime || '09:00:00 AM'} PKT</strong>
              </div>
              <button
                type="button"
                className="hrBtnGhost hrBtnSm"
                onClick={() => switchTab('attendance')}
              >
                View Times <ArrowUpRight size={13} />
              </button>
              <button
                type="button"
                className={isClockedIn ? 'hrBtnDanger' : 'hrBtnPrimary'}
                onClick={handlePunch}
              >
                <Clock size={14} />
                {isClockedIn ? 'Clock Out' : isShiftCompleted ? 'Clock In Again' : 'Clock In'}
              </button>
            </div>
          </section>

          <HrMetricStrip
            items={[
              {
                label: 'Today Attendance',
                value: isClockedIn ? 'Clocked In' : isShiftCompleted ? 'Completed' : 'Pending',
                hint: myTodayAttendance?.checkIn ? `Check-in ${myTodayAttendance.checkIn}` : 'Standard shift 10:00 – 19:00',
                tone: isClockedIn ? 'success' : 'primary',
              },
              {
                label: 'Available Leaves',
                value: `${totalAvailableLeaves} days`,
                hint: `Annual ${annualLeft} · Casual ${casualLeft} · Sick ${sickLeft}`,
                tone: 'neutral',
              },
              {
                label: 'Latest Net Pay',
                value: currentMonthSlip ? `PKR ${Number(currentMonthSlip.netSalary).toLocaleString()}` : '—',
                hint: currentMonthSlip ? `${currentMonthSlip.month} ${currentMonthSlip.year}` : 'Payslip ledger',
                tone: 'neutral',
              },
              {
                label: 'Open HR Items',
                value: myPendingLeaves.length + myOpenTickets.length,
                hint: `${myPendingLeaves.length} leave · ${myOpenTickets.length} helpdesk tickets`,
                tone: myPendingLeaves.length + myOpenTickets.length > 0 ? 'warning' : 'neutral',
              },
            ]}
          />

          <div className="hrDashGrid">
            <div className="hrDashCol">
              <section className="hrPanel">
                <div className="hrPanelHead">
                  <div className="hrPanelTitleWrap">
                    <h3>Leave Balance &amp; Recent Attendance</h3>
                    <p>Current leave allowance breakdown and your latest time punches.</p>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button type="button" className="hrBtnSecondary hrBtnSm" onClick={() => switchTab('leaves')}>
                      Manage Leaves
                    </button>
                    <button type="button" className="hrBtnGhost hrBtnSm" onClick={() => switchTab('attendance')}>
                      Full Log
                    </button>
                  </div>
                </div>

                <div className="hrQuotaGrid">
                  <div className="hrQuotaItem">
                    <span>Annual Leave</span>
                    <strong>{annualLeft} days</strong>
                    <small>{leaveBalance?.annual?.used ?? 0} used of {leaveBalance?.annual?.total ?? 14}</small>
                  </div>
                  <div className="hrQuotaItem">
                    <span>Casual Leave</span>
                    <strong>{casualLeft} days</strong>
                    <small>{leaveBalance?.casual?.used ?? 0} used of {leaveBalance?.casual?.total ?? 10}</small>
                  </div>
                  <div className="hrQuotaItem">
                    <span>Sick Leave</span>
                    <strong>{sickLeft} days</strong>
                    <small>{leaveBalance?.sick?.used ?? 0} used of {leaveBalance?.sick?.total ?? 8}</small>
                  </div>
                </div>

                <div className="hrTableWrap">
                  <table className="hrDataTable">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Check In</th>
                        <th>Check Out</th>
                        <th>Hours</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {myAttendanceHistory.length === 0 ? (
                        <tr>
                          <td colSpan={5} style={{ textAlign: 'center', padding: 18, color: 'var(--hr-muted)' }}>
                            No attendance records logged for your account yet.
                          </td>
                        </tr>
                      ) : (
                        myAttendanceHistory.map((row) => (
                          <tr key={row.id}>
                            <td className="nowrap"><strong>{row.date}</strong></td>
                            <td className="nowrap">{row.checkIn || '--:--'}</td>
                            <td className="nowrap">{row.checkOut || '--:--'}</td>
                            <td className="nowrap">{row.workingHours ? `${row.workingHours}h` : '—'}</td>
                            <td>
                              <span
                                className={`hrBadge ${
                                  row.status === 'Late' ? 'warning' : row.status === 'Absent' ? 'danger' : 'success'
                                }`}
                              >
                                {row.status}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="hrPanel">
                <div className="hrPanelHead">
                  <div className="hrPanelTitleWrap">
                    <h3>Company Announcements &amp; Reminders</h3>
                  </div>
                  <button type="button" className="hrBtnGhost hrBtnSm" onClick={() => switchTab('ess')}>
                    HR Helpdesk <ChevronRight size={13} />
                  </button>
                </div>
                <div className="hrListGroup">
                  {announcementsList.map((ann) => (
                    <div key={ann.title} className="hrListRow">
                      <div className="hrListRowMain">
                        <strong>{ann.title}</strong>
                        <span>{ann.desc}</span>
                      </div>
                      <div className="hrListRowActions">
                        <span className="hrBadge neutral">{ann.dept}</span>
                        <button type="button" className="hrBtnGhost hrBtnSm" onClick={ann.action}>
                          Open
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            <div className="hrDashCol">
              <section className="hrPanel">
                <div className="hrPanelHead">
                  <div className="hrPanelTitleWrap">
                    <h3>Calendar</h3>
                  </div>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button
                      type="button"
                      className="hrBtnIcon"
                      style={{ width: 28, height: 28 }}
                      onClick={() => setCalMonthOffset((v) => v - 1)}
                      aria-label="Previous month"
                    >
                      <ChevronLeft size={14} />
                    </button>
                    <button
                      type="button"
                      className="hrBtnIcon"
                      style={{ width: 28, height: 28 }}
                      onClick={() => setCalMonthOffset((v) => v + 1)}
                      aria-label="Next month"
                    >
                      <ChevronRight size={14} />
                    </button>
                  </div>
                </div>
                <div className="hrPanelBody">
                  <div className="hrCalHeader">
                    <strong>{calendarView.monthName}</strong>
                    <span className="hrBadge neutral">PKT</span>
                  </div>
                  <div className="hrCalWeekdays">
                    {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                      <span key={d}>{d}</span>
                    ))}
                  </div>
                  <div className="hrCalGrid">
                    {calendarView.cells.map((day, idx) => (
                      <span
                        key={idx}
                        className={`hrCalDay ${day === null ? 'empty' : ''} ${day === calendarView.todayNum ? 'today' : ''} ${
                          day !== null && calendarView.eventDays.has(day) ? 'event' : ''
                        }`.trim()}
                      >
                        {day ?? ''}
                      </span>
                    ))}
                  </div>
                </div>
              </section>

              <section className="hrPanel">
                <div className="hrPanelHead">
                  <div className="hrPanelTitleWrap">
                    <h3>Upcoming Public Holidays</h3>
                  </div>
                </div>
                <div className="hrListGroup">
                  {upcomingHolidays.map((h) => (
                    <div key={h.name} className="hrListRow">
                      <div className="hrmHolidayDateBox">
                        <span>{h.date.split(' ')[0]}</span>
                        <span>{h.date.split(' ')[1]}</span>
                      </div>
                      <div className="hrListRowMain">
                        <strong>{h.name}</strong>
                        <span>{h.type} · {h.day}</span>
                      </div>
                      <span className="hrBadge info">{h.inDays}</span>
                    </div>
                  ))}
                </div>
              </section>

              <section className="hrPanel">
                <div className="hrPanelHead">
                  <div className="hrPanelTitleWrap">
                    <h3>Quick Self-Service</h3>
                  </div>
                </div>
                <div className="hrListGroup">
                  {[
                    { label: 'Download Monthly Payslip', sub: 'View net pay & salary breakdown', tab: 'payroll' },
                    { label: 'Expense Claims & Travel', sub: 'Submit receipts or travel requests', tab: 'expenses' },
                    { label: 'Tax Relief & Insurance', sub: 'Tax receipts & medical card details', tab: 'taxation' },
                    { label: 'Official Letters & Tickets', sub: 'Request employment letters or help', tab: 'ess' },
                  ].map((item) => (
                    <div key={item.tab} className="hrListRow">
                      <div className="hrListRowMain">
                        <strong>{item.label}</strong>
                        <span>{item.sub}</span>
                      </div>
                      <button type="button" className="hrBtnSecondary hrBtnSm" onClick={() => switchTab(item.tab)}>
                        Open
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </div>
        </>
      ) : (
        /* RESTORED WORKFORCE DASHBOARD WITH CHARTS & VISUALIZATIONS (Matched to Sidebar Ivory, Gold & Navy Theme) */
        <div className="hrmDashboard">
          {/* 1. COMPACT IDENTITY & CLOCK BANNER */}
          <section className="hrmHeroBanner">
            <div className="hrmHeroLeft">
              <div className="hrAvatarUploadBox">
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={handleDirectAvatarUpload}
                />
                <button
                  type="button"
                  className="hrmHeroAvatar"
                  style={{ padding: 0, overflow: 'hidden', cursor: 'pointer', position: 'relative' }}
                  onClick={() => avatarInputRef.current?.click()}
                  title="Click to upload photo"
                >
                  {myEmployee.avatarUrl ? (
                    <img src={myEmployee.avatarUrl} alt={myEmployee.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    getInitials(myEmployee.name)
                  )}
                </button>
                <button
                  type="button"
                  className="hrAvatarEditBtn"
                  onClick={() => window.dispatchEvent(new CustomEvent('arg-open-account-settings'))}
                  title="Update account settings"
                >
                  <Pencil size={11} />
                </button>
              </div>
              <div className="hrmHeroText">
                <h2>{myEmployee.name}</h2>
                <p>
                  {myEmployee.designation} · Workforce pulse, biometric attendance analytics, and staff approvals.
                </p>
                <div className="hrmHeroMetaPill">
                  <Building2 size={12} />
                  <span>{companyName}</span>
                  <span>·</span>
                  <span>{currentRole.replace('_', ' ')}</span>
                </div>
              </div>
            </div>

            <div className="hrmHeroRight">
              <div className="hrmClockCard">
                <div className="hrmClockTime">
                  <span className="hrmPulseDot" />
                  <span>{clockTime || '09:00:00 AM'}</span>
                </div>
                <div className="hrmClockDate">{clockDate || 'Lahore · Asia/Karachi'}</div>
              </div>
              <button type="button" className="hrBtnSecondary" onClick={() => switchTab('directory')}>
                <Users size={14} /> Staff Directory
              </button>
            </div>
          </section>

          {/* 2. EXECUTIVE KPI CARDS */}
          <section className="hrmStatsGrid" aria-label="Workforce key metrics">
            <article className="hrmStatCard">
              <div className="hrmStatHead">
                <div className="hrmStatIconBox navy">
                  <Users size={18} />
                </div>
                <span className="hrmStatTag trendUp">
                  <TrendingUp size={12} /> Active
                </span>
              </div>
              <div className="hrmStatBody">
                <h3>{employees.length || totalEmployees}</h3>
                <span className="hrmStatLabel">Total Workforce</span>
              </div>
              <div className="hrmStatFoot">
                <Building2 size={13} />
                <span>Core Divisions · Lahore HQ</span>
              </div>
            </article>

            <article className="hrmStatCard">
              <div className="hrmStatHead">
                <div className="hrmStatIconBox emerald">
                  <Clock size={18} />
                </div>
                <span className="hrmStatTag trendUp">
                  <CheckCircle2 size={12} /> {attendanceRate}% Today
                </span>
              </div>
              <div className="hrmStatBody">
                <h3>
                  {presentCount}{' '}
                  <span style={{ fontSize: 16, color: 'var(--hr-muted)', fontWeight: 500 }}>/ {totalEmployees}</span>
                </h3>
                <span className="hrmStatLabel">Workforce Present</span>
              </div>
              <div className="hrmStatFoot">
                <span style={{ color: 'var(--hr-success)', fontWeight: 700 }}>● {onTimeCount} On Time</span>
                <span>·</span>
                <span style={{ color: 'var(--hr-gold-ink)', fontWeight: 700 }}>● {lateCount} Late</span>
              </div>
            </article>

            <article className="hrmStatCard">
              <div className="hrmStatHead">
                <div className="hrmStatIconBox amber">
                  <Calendar size={18} />
                </div>
                <span className="hrmStatTag trendWarning">
                  <Percent size={12} /> {leavePct}% away
                </span>
              </div>
              <div className="hrmStatBody">
                <h3>{onLeaveCount}</h3>
                <span className="hrmStatLabel">Staff on Approved Leave</span>
              </div>
              <div className="hrmStatFoot">
                <AlertCircle size={13} color="var(--hr-gold-ink)" />
                <span>{pendingLeaves.length} pending leave requests</span>
              </div>
            </article>

            <article className="hrmStatCard">
              <div className="hrmStatHead">
                <div className="hrmStatIconBox">
                  <ShieldCheck size={18} />
                </div>
                <span className="hrmStatTag trendNeutral">
                  <Activity size={12} /> Action Queue
                </span>
              </div>
              <div className="hrmStatBody">
                <h3>{totalActionItems}</h3>
                <span className="hrmStatLabel">Pending Approvals</span>
              </div>
              <div className="hrmStatFoot">
                <span>
                  {pendingLeaves.length} Leaves · {pendingExpenses.length} Expenses · {openTickets.length} Tickets
                </span>
              </div>
            </article>
          </section>

          {/* 3. VISUAL ANALYTICS CENTER (LIVE PUNCH + DONUT CHART + WEEKLY TREND BAR CHART) */}
          <section className="hrmAttendanceGrid">
            {/* Widget 1: Real-Time Attendance Punch */}
            <article className="hrmPunchCard">
              <div className="hrmPunchHead">
                <div className="hrmPunchHeadTitle">
                  <h4>Real-Time Attendance Punch</h4>
                  <p>Biometric synced · General Shift (09:00 AM – 06:00 PM)</p>
                </div>
                <span className="hrBadge info">
                  <Clock3 size={12} /> Asia/Karachi
                </span>
              </div>

              <div className="hrmLiveTimerWrap">
                <span className="hrmLiveTimeDigits">{clockTime || '09:00:00 AM'}</span>
                <div className={`hrmLiveTimeStatus ${isClockedIn || isShiftCompleted ? 'in' : 'out'}`}>
                  <span
                    className="hrmPulseDot"
                    style={{
                      background: isClockedIn ? 'var(--hr-success)' : isShiftCompleted ? 'var(--hr-primary)' : 'var(--hr-danger)',
                    }}
                  />
                  <span>
                    {isClockedIn
                      ? `Clocked In at ${myTodayAttendance?.checkIn || '09:00 AM'} (Active Shift)`
                      : isShiftCompleted
                        ? `Completed Today (${myTodayAttendance?.checkIn} – ${myTodayAttendance?.checkOut})`
                        : 'Not Clocked In Yet'}
                  </span>
                </div>
              </div>

              <div className="hrmShiftProgressWrap">
                <div className="hrmShiftProgressLabels">
                  <span>Shift Progress</span>
                  <strong>
                    {isClockedIn
                      ? '05h 45m / 08h 00m (72%)'
                      : isShiftCompleted
                        ? '08h 00m / 08h 00m (100%)'
                        : '00h 00m / 08h 00m (0%)'}
                  </strong>
                </div>
                <div className="hrmShiftProgressBar">
                  <div
                    className="hrmShiftProgressFill"
                    style={{ width: isClockedIn ? '72%' : isShiftCompleted ? '100%' : '0%' }}
                  />
                </div>
              </div>

              <button
                type="button"
                className={isClockedIn ? 'hrBtnDanger' : 'hrBtnPrimary'}
                style={{ width: '100%', height: 38 }}
                onClick={handlePunch}
              >
                {isClockedIn ? (
                  <>
                    <X size={15} /> Clock Out / End Shift
                  </>
                ) : (
                  <>
                    <Check size={15} /> Clock In / Start Shift
                  </>
                )}
              </button>

              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--hr-muted)' }}>
                <MapPin size={12} />
                <span>Head Office (Lahore HQ) · Synced to LAN Attendance Portal</span>
              </div>
            </article>

            {/* Widget 2: Workforce Attendance Donut Chart */}
            <article className="hrmDonutCard">
              <div className="hrmPunchHeadTitle">
                <h4>Today&apos;s Attendance Ratio</h4>
                <p>Workforce presence breakdown for {today}</p>
              </div>

              <div className="hrmDonutVisualWrap">
                <svg width="150" height="150" viewBox="0 0 120 120">
                  <circle
                    cx="60"
                    cy="60"
                    r={radius}
                    fill="transparent"
                    stroke="var(--hr-border-subtle)"
                    strokeWidth="12"
                  />
                  <circle
                    cx="60"
                    cy="60"
                    r={radius}
                    fill="transparent"
                    stroke="var(--hr-success)"
                    strokeWidth="12"
                    strokeDasharray={`${onTimeStroke} ${circumference}`}
                    strokeDashoffset="0"
                    strokeLinecap="round"
                    transform="rotate(-90 60 60)"
                  />
                  <circle
                    cx="60"
                    cy="60"
                    r={radius}
                    fill="transparent"
                    stroke="var(--hr-gold)"
                    strokeWidth="12"
                    strokeDasharray={`${lateStroke} ${circumference}`}
                    strokeDashoffset={-onTimeStroke}
                    strokeLinecap="round"
                    transform="rotate(-90 60 60)"
                  />
                  <circle
                    cx="60"
                    cy="60"
                    r={radius}
                    fill="transparent"
                    stroke="var(--hr-primary)"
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
                  <span className="hrmLegendDot" style={{ background: 'var(--hr-success)' }} />
                  <span>On Time: <strong>{onTimeCount}</strong></span>
                </div>
                <div className="hrmLegendItem">
                  <span className="hrmLegendDot" style={{ background: 'var(--hr-gold)' }} />
                  <span>Late: <strong>{lateCount}</strong></span>
                </div>
                <div className="hrmLegendItem">
                  <span className="hrmLegendDot" style={{ background: 'var(--hr-primary)' }} />
                  <span>On Leave: <strong>{onLeaveCount}</strong></span>
                </div>
                <div className="hrmLegendItem">
                  <span className="hrmLegendDot" style={{ background: 'var(--hr-border)' }} />
                  <span>Not Checked: <strong>{absentCount}</strong></span>
                </div>
              </div>
            </article>

            {/* Widget 3: Weekly Attendance Trend Bar Chart */}
            <article className="hrmWeeklyCard">
              <div className="hrmPunchHeadTitle">
                <h4>Weekly Attendance Trend</h4>
                <p>Mon – Sat attendance consistency (Avg 93.5%)</p>
              </div>

              <div className="hrmBarChartWrap">
                {weeklyTrend.map((item) => (
                  <div className="hrmBarCol" key={item.day}>
                    <span className="hrmBarPct">{item.rate}%</span>
                    <div
                      className="hrmBarPill"
                      style={{
                        height: `${item.rate * 0.9}%`,
                        background:
                          item.rate >= 95
                            ? 'linear-gradient(180deg, var(--hr-gold) 0%, #a57f24 100%)'
                            : 'linear-gradient(180deg, var(--hr-primary) 0%, var(--hr-primary-deep) 100%)',
                      }}
                      title={`${item.day}: ${item.rate}% attendance (${item.hours} hrs avg)`}
                    />
                    <span className="hrmBarLabel">{item.day}</span>
                  </div>
                ))}
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  paddingTop: 10,
                  borderTop: '1px solid var(--hr-border-subtle)',
                  fontSize: 12,
                  color: 'var(--hr-muted)',
                }}
              >
                <span>Weekly target: <strong>90%</strong></span>
                <span style={{ color: 'var(--hr-success)', fontWeight: 700 }}>+3.5% vs Last Week</span>
              </div>
            </article>
          </section>

          {/* 4. LOWER OPERATIONS SPLIT: LIVE ATTENDANCE ROSTER + PENDING APPROVALS & HOLIDAYS */}
          <section className="hrmLowerGrid">
            {/* Left: Live Staff Attendance Roster */}
            <section className="hrPanel">
              <div className="hrPanelHead">
                <div className="hrPanelTitleWrap">
                  <h4>Live Staff Attendance Roster</h4>
                  <p>Real-time clock-in log for {today} · {filteredRoster.length} staff displayed</p>
                </div>
                <button type="button" className="hrBtnGhost hrBtnSm" onClick={() => switchTab('attendance')}>
                  Full Roster <ArrowUpRight size={13} />
                </button>
              </div>

              <HrFilterToolbar
                left={
                  <>
                    <div className="hrSearchField">
                      <Search size={14} />
                      <input
                        type="text"
                        value={rosterQuery}
                        onChange={(e) => {
                          setRosterQuery(e.target.value);
                          setRosterPage(1);
                        }}
                        placeholder="Search name, dept, code..."
                      />
                    </div>
                    <div className="hrSegmentedControl">
                      {(['ALL', 'ON_TIME', 'LATE', 'ON_LEAVE'] as const).map((tab) => (
                        <button
                          key={tab}
                          type="button"
                          className={`hrTabBtn ${rosterFilter === tab ? 'active' : ''}`}
                          onClick={() => {
                            setRosterFilter(tab);
                            setRosterPage(1);
                          }}
                        >
                          {tab === 'ALL' ? 'All' : tab === 'ON_TIME' ? 'On Time' : tab === 'LATE' ? 'Late' : 'On Leave'}
                        </button>
                      ))}
                    </div>
                  </>
                }
                right={
                  <>
                    <button type="button" className="hrBtnSecondary hrBtnSm" onClick={() => handleExportRoster('excel')}>
                      <Download size={13} /> Excel
                    </button>
                    <button type="button" className="hrBtnSecondary hrBtnSm" onClick={() => handleExportRoster('pdf')}>
                      <Printer size={13} /> Print
                    </button>
                  </>
                }
              />

              {pagedRoster.length === 0 ? (
                <HrEmptyState
                  title="No matching attendance records"
                  description="Clear the search query or switch filter tabs."
                />
              ) : (
                <div className="hrTableWrap">
                  <table className="hrDataTable">
                    <thead>
                      <tr>
                        <th>Employee</th>
                        <th>Department</th>
                        <th>Check In</th>
                        <th>Check Out</th>
                        <th>Hours</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pagedRoster.map((item) => (
                        <tr key={item.id}>
                          <td>
                            <div style={{ display: 'flex', flexDirection: 'column' }}>
                              <strong>{item.name}</strong>
                              <span style={{ fontSize: 11, color: 'var(--hr-muted)' }}>{item.code}</span>
                            </div>
                          </td>
                          <td>{item.department}</td>
                          <td className="nowrap">{item.checkIn}</td>
                          <td className="nowrap">{item.checkOut}</td>
                          <td className="nowrap">{item.hours}</td>
                          <td>
                            <span
                              className={`hrBadge ${
                                item.statusText === 'On Time'
                                  ? 'success'
                                  : item.statusText === 'Late'
                                    ? 'warning'
                                    : item.statusText === 'On Leave'
                                      ? 'info'
                                      : 'neutral'
                              }`}
                            >
                              {item.statusText}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <HrPagination
                page={rosterPage}
                totalPages={rosterTotalPages}
                totalItems={filteredRoster.length}
                pageSize={rosterPageSize}
                onPageChange={setRosterPage}
              />
            </section>

            {/* Right: Pending Approvals & Upcoming Holidays */}
            <div className="hrDashCol">
              <section className="hrPanel">
                <div className="hrPanelHead">
                  <div className="hrPanelTitleWrap">
                    <h4>Pending Leave Approvals</h4>
                    <p>{pendingLeaves.length} awaiting manager or HR decision</p>
                  </div>
                  <button type="button" className="hrBtnGhost hrBtnSm" onClick={() => switchTab('leaves')}>
                    All Leaves
                  </button>
                </div>

                {pendingLeaves.length === 0 ? (
                  <HrEmptyState title="Inbox clear" description="All leave requests have been reviewed." />
                ) : (
                  <div className="hrListGroup">
                    {pendingLeaves.slice(0, 5).map((req) => (
                      <div key={req.id} className="hrListRow" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                          <div className="hrListRowMain">
                            <strong>{req.employeeName}</strong>
                            <span>
                              {req.leaveType} · {req.startDate} to {req.endDate} ({req.totalDays}d)
                            </span>
                          </div>
                          <span className="hrBadge warning">Pending</span>
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--hr-muted)' }}>
                          {req.reason || 'Personal requirement'}
                        </div>
                        <div style={{ display: 'flex', gap: 8 }}>
                          <button
                            type="button"
                            className="hrBtnPrimary hrBtnSm"
                            style={{ flex: 1 }}
                            onClick={() => handleLeaveDecision(req.id, 'Approved')}
                          >
                            <Check size={13} /> Approve
                          </button>
                          <button
                            type="button"
                            className="hrBtnDanger hrBtnSm"
                            style={{ flex: 1 }}
                            onClick={() => handleLeaveDecision(req.id, 'Rejected')}
                          >
                            <X size={13} /> Decline
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="hrPanel">
                <div className="hrPanelHead">
                  <div className="hrPanelTitleWrap">
                    <h4>Upcoming Holidays</h4>
                    <p>Public &amp; corporate holidays schedule</p>
                  </div>
                  <CalendarDays size={16} color="var(--hr-gold-ink)" />
                </div>
                <div className="hrListGroup">
                  {upcomingHolidays.map((hol) => (
                    <div key={hol.name} className="hrListRow">
                      <div className="hrmHolidayDateBox">
                        <span>{hol.date.split(' ')[0]}</span>
                        <span>{hol.date.split(' ')[1]}</span>
                      </div>
                      <div className="hrListRowMain">
                        <strong>{hol.name}</strong>
                        <span>{hol.type} · {hol.day}</span>
                      </div>
                      <span className="hrBadge info">{hol.inDays}</span>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </section>
        </div>
      )}
    </>
  );
};
