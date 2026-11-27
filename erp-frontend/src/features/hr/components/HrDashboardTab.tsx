import React, { useState, useEffect, useMemo, useRef } from 'react';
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
  Bell,
  Camera,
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
import { api } from '../../../services/api';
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

  // Today attendance for current user (with instant local punch state sync)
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
      attendance.find(row => row.employeeId === currentUserId && row.date === today) ||
      attendance.find(
        row =>
          row.date === today &&
          row.employeeName.toLowerCase().includes((currentUserName || '').toLowerCase())
      );
    if (localPunch) {
      return {
        ...(fromProps || {}),
        ...localPunch
      } as AttendanceRecord;
    }
    return fromProps;
  }, [attendance, currentUserId, currentUserName, today, localPunch]);

  const isClockedIn = Boolean(myTodayAttendance && myTodayAttendance.checkOut === '--:--');
  const isShiftCompleted = Boolean(myTodayAttendance && myTodayAttendance.checkOut && myTodayAttendance.checkOut !== '--:--');

  // Punch In / Punch Out Handler (Instant UI update + two-way synced with backend API & Attendance Tab)
  const handlePunch = async () => {
    const nowTime = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Karachi',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    }).format(new Date());

    if (isClockedIn) {
      const outPatch: Partial<AttendanceRecord> = {
        checkIn: myTodayAttendance?.checkIn || nowTime,
        checkOut: nowTime,
        workingHours: myTodayAttendance?.workingHours || 8.0,
        status: myTodayAttendance?.status || 'Present'
      };
      setLocalPunch(outPatch);
      hrService.punchOut(currentUserId);
      hrService.setPunchOverride(currentUserId, today, outPatch);
      if (notify) notify(`Clocked out at ${nowTime}. Attendance record updated.`);
      try {
        await api<AttendanceRecord>('/api/hr/attendance/check-out', { method: 'POST' });
      } catch {
        // Local override already applied for instant UI sync
      }
    } else {
      const inPatch: Partial<AttendanceRecord> = {
        checkIn: nowTime,
        checkOut: '--:--',
        workingHours: 0,
        status: 'Present',
        location: 'Lahore HQ Web Portal'
      };
      setLocalPunch(inPatch);
      hrService.punchIn(currentUserId, 'Lahore HQ Web Portal');
      hrService.setPunchOverride(currentUserId, today, inPatch);
      if (notify) notify(`Clocked in at ${nowTime}. Attendance record updated.`);
      try {
        await api<AttendanceRecord>('/api/hr/attendance/check-in', {
          method: 'POST',
          body: JSON.stringify({ location: 'Lahore HQ Web Portal' })
        });
      } catch {
        // Local override already applied for same-day re-clock-in
      }
    }
    if (onRefresh) await onRefresh();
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

  const avatarInputRef = useRef<HTMLInputElement>(null);
  const [profileRevision, setProfileRevision] = useState(0);
  const profileKey = (currentUserName || 'default').toLowerCase();

  useEffect(() => {
    const onProfileChange = () => setProfileRevision(v => v + 1);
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
      if (notify) notify('Profile picture uploaded successfully.');
    };
    reader.readAsDataURL(file);
  };

  const myEmployee = useMemo(() => {
    const uname = (currentUserName || '').toLowerCase();
    const customOverride = hrService.getUserProfileOverride(profileKey);
    const applyCustom = (base: any) => ({
      ...base,
      ...(customOverride.name ? { name: customOverride.name } : {}),
      ...(customOverride.designation ? { designation: customOverride.designation } : {}),
      ...(customOverride.department ? { department: customOverride.department } : {}),
      ...(customOverride.reportsTo ? { reportsTo: customOverride.reportsTo } : {}),
      ...(customOverride.location ? { location: customOverride.location } : {}),
      ...(customOverride.bankName ? { bankName: customOverride.bankName } : {}),
      ...(customOverride.email ? { email: customOverride.email } : {}),
      ...(customOverride.phone ? { phone: customOverride.phone } : {}),
      avatarUrl: customOverride.avatarUrl || ''
    });

    const byDirectMatch = employees.find(
      e =>
        e.id === currentUserId ||
        (uname && e.name.toLowerCase().includes(uname))
    );
    if (byDirectMatch) return applyCustom(byDirectMatch);

    if (currentRole === 'HR_OFFICER' || currentRole === 'SUPERADMIN' || uname.includes('hr') || uname === 'khizra') {
      return applyCustom(
        employees.find(e => e.name.toLowerCase().includes('amina') || e.department === 'HR') || {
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
          assets: []
        }
      );
    }

    if (currentRole === 'DEPT_HEAD' || uname.includes('dept')) {
      return applyCustom(
        employees.find(e => e.name.toLowerCase().includes('usman')) || {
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
          assets: []
        }
      );
    }

    if (currentRole === 'ADMIN' || uname.includes('admin')) {
      return applyCustom(
        employees.find(e => e.name.toLowerCase().includes('ali shah')) || {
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
          assets: []
        }
      );
    }

    if (currentRole === 'FINANCE' || uname.includes('cfo')) {
      return applyCustom(
        employees.find(e => e.name.toLowerCase().includes('farhan')) || {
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
          assets: []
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
        assets: []
      });
    }

    return applyCustom(
      employees.find(e => e.name.toLowerCase().includes('tariq')) || {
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
        assets: []
      }
    );
  }, [employees, currentUserId, currentUserName, currentRole, profileKey, profileRevision]);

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

  const [profileSubTab, setProfileSubTab] = useState<'profile' | 'contact'>('profile');
  const [activeAnnouncementIdx, setActiveAnnouncementIdx] = useState<number>(2);
  const [calMonthOffset, setCalMonthOffset] = useState<number>(0);
  const [galleryPage, setGalleryPage] = useState<number>(0);
  const [dashboardMode, setDashboardMode] = useState<'consolidated' | 'workforce'>('consolidated');

  // Calendar grid calculation for interactive month view
  const calendarView = useMemo(() => {
    const base = new Date(2026, 10 + calMonthOffset, 1); // Nov 2026 default
    const year = base.getFullYear();
    const month = base.getMonth();
    const monthName = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(base);
    const firstDayOfWeek = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: (number | null)[] = [];
    for (let i = 0; i < firstDayOfWeek; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(d);
    const eventDays = new Set([13, 17, 19, 23, 24, 27, 30]);
    const todayNum = calMonthOffset === 0 ? 27 : -1;
    return { monthName, cells, eventDays, todayNum };
  }, [calMonthOffset]);

  // RENDER: CONSOLIDATED 3-COLUMN DASHBOARD FOR BOTH EMPLOYEES AND HR / STAFF ROLES
  if (isEmployee || dashboardMode === 'consolidated') {
    const annualLeft = leaveBalance?.annual?.pending ?? 10;
    const casualLeft = leaveBalance?.casual?.pending ?? 8;
    const sickLeft = leaveBalance?.sick?.pending ?? 4;
    const totalAvailableLeaves = annualLeft + casualLeft + sickLeft;
    const shortWeekday = (clockDate || 'Friday').split(',')[0]?.slice(0, 3) || 'Fri';

    const announcementsList = [
      {
        title: 'Quarterly reviews begin next week.',
        desc: 'Please check your calendar for your scheduled evaluation time slot.',
        dept: 'Management',
        date: '25 Nov',
        action: () => switchTab('ess')
      },
      {
        title: 'Scheduled system maintenance',
        desc: 'Saturday, 7–9 PM. Access may be limited during this window.',
        dept: 'IT Admin',
        date: '22 Nov',
        action: () => notify && notify('System maintenance window: Saturday 7:00 PM – 9:00 PM PKT')
      },
      {
        title: 'New company policies are now live.',
        desc: 'Please check our latest policy brief to review the updates. Thank you.',
        dept: 'HR',
        date: '18 Nov',
        action: () => switchTab('policies')
      },
      {
        title: 'Reminder: Submit your timesheets',
        desc: 'Please send by 5 PM Thursday. Late entries may cause payroll delays.',
        dept: 'Payroll',
        date: '14 Nov',
        action: () => switchTab('attendance')
      },
      {
        title: 'Team outing & safety briefing next Wednesday!',
        desc: 'RSVP by the end of the day to reserve your spot.',
        dept: (myEmployee.reportsTo || 'Muhammad Usman').replace(' (Line Manager)', ''),
        date: '10 Nov',
        action: () => switchTab('ess')
      }
    ];

    const gallerySets = [
      [
        {
          id: 'g1',
          label: 'Executive Workspace',
          tag: 'Lahore HQ',
          bg: 'linear-gradient(135deg, #1e293b 0%, #334155 100%)',
          svg: 'lamp',
          onClick: () => switchTab('ess')
        },
        {
          id: 'g2',
          label: 'Digital ERP Desk',
          tag: 'IT & Systems',
          bg: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)',
          svg: 'desk',
          onClick: () => switchTab('attendance')
        },
        {
          id: 'g3',
          label: 'Staff Lounge & Cafe',
          tag: 'Break Room',
          bg: 'linear-gradient(135deg, #475569 0%, #64748b 100%)',
          svg: 'cup',
          onClick: () => switchTab('leaves')
        },
        {
          id: 'g4',
          label: 'ARG Corporate Tower',
          tag: 'Head Office',
          bg: 'linear-gradient(135deg, #1d4ed8 0%, #1e40af 100%)',
          svg: 'tower',
          onClick: () => switchTab('policies')
        },
        {
          id: 'g5',
          label: 'People & Culture',
          tag: 'Team Life',
          bg: 'linear-gradient(135deg, #0369a1 0%, #0284c7 100%)',
          svg: 'team',
          onClick: () => switchTab('ess')
        },
        {
          id: 'g6',
          label: 'Plant 3 Weaving Unit',
          tag: 'Operations',
          bg: 'linear-gradient(135deg, #334155 0%, #1e293b 100%)',
          svg: 'warehouse',
          onClick: () => switchTab('payroll')
        }
      ],
      [
        {
          id: 'g7',
          label: 'Salary & Payslips',
          tag: 'Payroll Desk',
          bg: 'linear-gradient(135deg, #1e3a8a 0%, #2563eb 100%)',
          svg: 'desk',
          onClick: () => switchTab('payroll')
        },
        {
          id: 'g8',
          label: 'Salary Advance Facility',
          tag: myAdvances.length > 0 ? `${myAdvances.length} Active` : 'Apply Now',
          bg: 'linear-gradient(135deg, #0f766e 0%, #0d9488 100%)',
          svg: 'tower',
          onClick: () => switchTab('payroll')
        },
        {
          id: 'g9',
          label: 'Tax & Health Insurance',
          tag: 'Medical Cover',
          bg: 'linear-gradient(135deg, #4338ca 0%, #6366f1 100%)',
          svg: 'team',
          onClick: () => switchTab('taxation')
        },
        {
          id: 'g10',
          label: 'Expense & Travel Claims',
          tag: 'Reimbursements',
          bg: 'linear-gradient(135deg, #1e293b 0%, #475569 100%)',
          svg: 'cup',
          onClick: () => switchTab('expenses')
        },
        {
          id: 'g11',
          label: 'Company Policy Brief',
          tag: 'Code of Conduct',
          bg: 'linear-gradient(135deg, #1d4ed8 0%, #3b82f6 100%)',
          svg: 'warehouse',
          onClick: () => switchTab('policies')
        },
        {
          id: 'g12',
          label: 'HR Letters & Helpdesk',
          tag: `${myOpenTickets.length} Open`,
          bg: 'linear-gradient(135deg, #0f172a 0%, #334155 100%)',
          svg: 'lamp',
          onClick: () => switchTab('ess')
        }
      ]
    ];

    const currentGallery = gallerySets[galleryPage % gallerySets.length];

    const upcomingEventsList = [
      { category: 'Meeting', color: '#16a34a', title: 'Monthly Team Report', date: '27 Nov', active: true },
      { category: 'Holiday', color: '#dc2626', title: 'National Holiday (Quaid Day)', date: '25 Dec', active: false },
      { category: 'Meeting', color: '#16a34a', title: 'Project Update Meeting', date: '19 Nov', active: false },
      { category: 'Meeting', color: '#16a34a', title: 'Department Meeting', date: '23 Nov', active: false },
      { category: 'Meeting', color: '#16a34a', title: 'Project Team Updates', date: '24 Nov', active: false },
      { category: 'Event', color: '#2563eb', title: 'Company Town Hall', date: '27 Nov', active: false },
      { category: 'Meeting', color: '#16a34a', title: 'New Project Orientation', date: '30 Nov', active: false }
    ];

    return (
      <div className="empBentoWrapper">
        {/* Top Utility Strip for HR / Managers / Admin Preview */}
        {(!isEmployee || (isSuperAdminUser && setPersona)) && (
          <div className="empBentoAdminStrip">
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <span className="hrPortalBadge">
                {currentRole === 'HR_OFFICER' ? 'HR Officer Consolidated Dashboard' : 'Consolidated Staff Dashboard'}
              </span>
              <span style={{ fontSize: '12px', color: '#64748b' }}>
                Personal employee overview for <strong>{myEmployee.name}</strong> ({myEmployee.code} &middot; {myEmployee.designation})
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              {!isEmployee && (
                <div style={{ display: 'inline-flex', background: '#f5f1e5', border: '1px solid #dccb9b', padding: '3px', borderRadius: '9px', gap: '4px' }}>
                  <button
                    type="button"
                    onClick={() => setDashboardMode('consolidated')}
                    style={{
                      padding: '5px 12px',
                      borderRadius: '7px',
                      border: 'none',
                      fontSize: '11.5px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      background: dashboardMode === 'consolidated' ? '#152b43' : 'transparent',
                      color: dashboardMode === 'consolidated' ? '#f5e7bf' : '#475569'
                    }}
                  >
                    My Consolidated Dashboard
                  </button>
                  <button
                    type="button"
                    onClick={() => setDashboardMode('workforce')}
                    style={{
                      padding: '5px 12px',
                      borderRadius: '7px',
                      border: 'none',
                      fontSize: '11.5px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      background: dashboardMode !== 'consolidated' ? '#152b43' : 'transparent',
                      color: dashboardMode !== 'consolidated' ? '#f5e7bf' : '#475569'
                    }}
                  >
                    Company Workforce & Approvals
                  </button>
                </div>
              )}

              {isSuperAdminUser && setPersona && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ fontSize: '11px', fontWeight: 600, color: '#64748b' }}>Preview view as:</span>
                  <select
                    value={currentRole}
                    onChange={e => {
                      setPersona(e.target.value as HrPersona);
                      if (notify) notify(`Switched preview view to ${e.target.value}`);
                    }}
                    className="empBentoPersonaSelect"
                  >
                    <option value="SUPERADMIN">Admin / HR Desk (Amina Sheikh)</option>
                    <option value="HR_OFFICER">HR Officer (Amina Sheikh)</option>
                    <option value="EMPLOYEE">Staff Member (Tariq Khan)</option>
                    <option value="DEPT_HEAD">Dept Head (Muhammad Usman)</option>
                    <option value="FINANCE">Finance / CFO (Farhan Zaidi)</option>
                    <option value="CEO">CEO (Mian Muhammad)</option>
                  </select>
                </div>
              )}
            </div>
          </div>
        )}

        {/* 3-COLUMN CONSOLIDATED DASHBOARD GRID (Matching Reference Screenshot 1) */}
        <div className="empBentoGrid">
          {/* ==================== LEFT COLUMN ==================== */}
          <div className="empBentoCol">
            {/* 1. EMPLOYEE PROFILE CARD */}
            <section className="empBentoCard empBentoProfileCard">
              <div className="empBentoAvatarWrap">
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={handleDirectAvatarUpload}
                />
                <div
                  className="empBentoAvatarCircle"
                  onClick={() => avatarInputRef.current?.click()}
                  title="Click to upload your profile picture"
                  style={{ cursor: 'pointer', position: 'relative' }}
                >
                  {(myEmployee as any).avatarUrl ? (
                    <img
                      src={(myEmployee as any).avatarUrl}
                      alt={myEmployee.name}
                      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                    />
                  ) : (
                    <svg viewBox="0 0 120 120" width="100%" height="100%">
                      <defs>
                        <linearGradient id="empAvBg" x1="0" y1="0" x2="1" y2="1">
                          <stop offset="0%" stopColor="#f5f1e5" />
                          <stop offset="100%" stopColor="#e9e2ce" />
                        </linearGradient>
                      </defs>
                      <rect width="120" height="120" fill="url(#empAvBg)" />
                      <circle cx="60" cy="44" r="21" fill="#152b43" />
                      <path d="M22 114 C22 83 98 83 98 114 Z" fill="#123f91" />
                      <text
                        x="60"
                        y="51"
                        textAnchor="middle"
                        fill="#f5e7bf"
                        fontSize="16"
                        fontWeight="800"
                        fontFamily="Inter, system-ui, sans-serif"
                      >
                        {getInitials(myEmployee.name)}
                      </text>
                    </svg>
                  )}
                </div>
                <button
                  type="button"
                  className="empBentoAvatarEditBtn"
                  onClick={() => window.dispatchEvent(new CustomEvent('arg-open-account-settings'))}
                  title="Open Account Settings to update your info & photo"
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
                  </svg>
                </button>
              </div>

              <h3 className="empBentoProfileName">{myEmployee.name}</h3>
              <p className="empBentoProfileRole">{myEmployee.designation}</p>

              {/* Profile Sub-Tabs */}
              <div className="empBentoProfileTabs">
                <button
                  type="button"
                  className={`empBentoProfileTab ${profileSubTab === 'profile' ? 'active' : ''}`}
                  onClick={() => setProfileSubTab('profile')}
                >
                  Employee Profile
                </button>
                <button
                  type="button"
                  className={`empBentoProfileTab ${profileSubTab === 'contact' ? 'active' : ''}`}
                  onClick={() => setProfileSubTab('contact')}
                >
                  Contact Info
                </button>
              </div>

              {/* Profile Metadata List */}
              {profileSubTab === 'profile' ? (
                <div className="empBentoProfileList">
                  <div className="empBentoProfileRow">
                    <span className="empBentoProfileIcon">
                      <Users size={15} />
                    </span>
                    <div className="empBentoProfileMeta">
                      <small>Department</small>
                      <strong>{myEmployee.department}</strong>
                    </div>
                  </div>

                  <div className="empBentoProfileRow">
                    <span className="empBentoProfileIcon">
                      <Briefcase size={15} />
                    </span>
                    <div className="empBentoProfileMeta">
                      <small>Manager</small>
                      <strong>{(myEmployee.reportsTo || 'Muhammad Usman').replace(' (Line Manager)', '')}</strong>
                    </div>
                  </div>

                  <div className="empBentoProfileRow">
                    <span className="empBentoProfileIcon">
                      <MapPin size={15} />
                    </span>
                    <div className="empBentoProfileMeta">
                      <small>Location</small>
                      <strong>{myEmployee.location || 'Lahore, PK'}</strong>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="empBentoProfileList">
                  <div className="empBentoProfileRow">
                    <span className="empBentoProfileIcon">
                      <ShieldCheck size={15} />
                    </span>
                    <div className="empBentoProfileMeta">
                      <small>Employee ID</small>
                      <strong>{myEmployee.code || 'ARG-EMP-001'}</strong>
                    </div>
                  </div>

                  <div className="empBentoProfileRow">
                    <span className="empBentoProfileIcon">
                      <CreditCard size={15} />
                    </span>
                    <div className="empBentoProfileMeta">
                      <small>Payroll Bank</small>
                      <strong>{myEmployee.bankName || 'Meezan Bank Ltd'}</strong>
                    </div>
                  </div>

                  <div className="empBentoProfileRow">
                    <span className="empBentoProfileIcon">
                      <Calendar size={15} />
                    </span>
                    <div className="empBentoProfileMeta">
                      <small>Joining Date</small>
                      <strong>{myEmployee.joiningDate || '15 Mar 2022'}</strong>
                    </div>
                  </div>
                </div>
              )}

              <button
                type="button"
                className="empBentoOutlineBtn"
                onClick={() => switchTab('ess')}
              >
                View Profile
              </button>
            </section>

            {/* 2. LEAVE MANAGEMENT CARD */}
            <section className="empBentoCard empBentoLeaveCard">
              <div className="empBentoSectionHeader">
                <CalendarDays size={17} className="empBentoHeaderIcon" />
                <h4>Leave Management</h4>
              </div>

              <div className="empBentoLeaveTree">
                {/* Pending Requests */}
                <div className="empBentoLeaveRow">
                  <span className="empBentoLeaveBadge neutral">{myPendingLeaves.length}</span>
                  <span className="empBentoLeaveLabel">Pending Requests</span>
                </div>

                {/* Available Leaves Parent */}
                <div className="empBentoLeaveRow" style={{ marginTop: '10px' }}>
                  <span className="empBentoLeaveBadge primary">{totalAvailableLeaves}</span>
                  <span className="empBentoLeaveLabel strong">Available Leaves</span>
                </div>

                {/* Tree Children */}
                <div className="empBentoLeaveBranch">
                  <div className="empBentoLeaveBranchItem">
                    <span className="empBentoBranchLine" />
                    <span className="empBentoLeaveBadge soft">{annualLeft}</span>
                    <span className="empBentoLeaveLabel">Vacation Leaves</span>
                  </div>

                  <div className="empBentoLeaveBranchItem">
                    <span className="empBentoBranchLine" />
                    <span className="empBentoLeaveBadge soft">{casualLeft}</span>
                    <span className="empBentoLeaveLabel">Casual Leaves</span>
                  </div>

                  <div className="empBentoLeaveBranchItem last">
                    <span className="empBentoBranchLine" />
                    <span className="empBentoLeaveBadge soft">{sickLeft}</span>
                    <span className="empBentoLeaveLabel">Sick Leaves</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                className="empBentoOutlineBtn"
                onClick={() => switchTab('leaves')}
              >
                Request Leave
              </button>
            </section>
          </div>

          {/* ==================== CENTER COLUMN ==================== */}
          <div className="empBentoCol">
            {/* 1. CLOCK IN / CLOCK OUT BAR CARD */}
            <section className="empBentoCard empBentoClockCard">
              <div className="empBentoClockInfo">
                <span
                  className="empBentoClockLabel"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    color: isClockedIn ? '#16a34a' : '#dc2626',
                    fontWeight: 700
                  }}
                >
                  <span
                    style={{
                      width: '8px',
                      height: '8px',
                      borderRadius: '50%',
                      background: isClockedIn ? '#16a34a' : '#dc2626'
                    }}
                  />
                  {isClockedIn
                    ? `Clocked In${myTodayAttendance?.checkIn ? ` · Checked in at ${myTodayAttendance.checkIn}` : ''}`
                    : isShiftCompleted
                    ? `Clocked Out${myTodayAttendance?.checkOut ? ` · Checked out at ${myTodayAttendance.checkOut}` : ''}`
                    : 'Clocked Out'}
                </span>
                <div className="empBentoClockDigits">
                  {shortWeekday},{' '}
                  {(isClockedIn && myTodayAttendance?.checkIn
                    ? myTodayAttendance.checkIn
                    : isShiftCompleted && myTodayAttendance?.checkOut
                    ? myTodayAttendance.checkOut
                    : clockTime || '07:15:32 AM'
                  ).toLowerCase()}
                </div>
                <div className="empBentoClockSub">
                  <span>
                    27 November 2026
                    {myTodayAttendance?.checkIn
                      ? ` · In: ${myTodayAttendance.checkIn}${
                          myTodayAttendance.checkOut && myTodayAttendance.checkOut !== '--:--'
                            ? ` · Out: ${myTodayAttendance.checkOut}`
                            : ''
                        }`
                      : ''}{' '}
                    -{' '}
                  </span>
                  <button
                    type="button"
                    className="empBentoTextLink"
                    onClick={() => switchTab('attendance')}
                  >
                    View Times
                  </button>
                </div>
              </div>

              <button
                type="button"
                className={`empBentoClockBtn ${isClockedIn ? 'clockOut' : 'clockIn'}`}
                onClick={handlePunch}
                style={{
                  background: isClockedIn ? '#b73842' : '#123f91'
                }}
              >
                {isClockedIn ? 'Clock Out' : 'Clock In'}
              </button>
            </section>

            {/* 2. ANNOUNCEMENTS CARD */}
            <section className="empBentoCard empBentoAnnouncementsCard">
              <div className="empBentoSectionHeader">
                <Bell size={17} className="empBentoHeaderIcon" />
                <h4>Announcements</h4>
              </div>

              <div className="empBentoAnnouncementList">
                {announcementsList.map((item, idx) => (
                  <div
                    key={item.title}
                    className={`empBentoAnnouncementItem ${activeAnnouncementIdx === idx ? 'active' : ''}`}
                    onClick={() => {
                      setActiveAnnouncementIdx(idx);
                      item.action();
                    }}
                  >
                    <div className="empBentoAnnouncementMain">
                      <strong>{item.title}</strong>
                      <p>{item.desc}</p>
                    </div>
                    <div className="empBentoAnnouncementMeta">
                      <span className="empBentoAnnouncementDept">{item.dept}</span>
                      <span className="empBentoAnnouncementDate">{item.date}</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* 3. WORKPLACE HIGHLIGHTS & QUICK ACCESS GALLERY CARD */}
            <section className="empBentoCard empBentoGalleryCard">
              <div className="empBentoSectionHeader" style={{ justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Building2 size={17} className="empBentoHeaderIcon" />
                  <h4>{galleryPage % 2 === 0 ? 'Workplace & Media' : 'Self-Service Quick Desk'}</h4>
                </div>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button
                    type="button"
                    className="empBentoMiniPill"
                    onClick={() => switchTab('payroll')}
                  >
                    Salary Advance
                  </button>
                  <button
                    type="button"
                    className="empBentoMiniPill"
                    onClick={() => switchTab('policies')}
                  >
                    Policies
                  </button>
                </div>
              </div>

              <div className="empBentoGalleryBody">
                <button
                  type="button"
                  className="empBentoGalleryArrow"
                  onClick={() => setGalleryPage(p => (p + 1) % 2)}
                  aria-label="Previous highlights"
                >
                  &#8592;
                </button>

                <div className="empBentoGalleryGrid">
                  {currentGallery.map(tile => (
                    <div
                      key={tile.id}
                      className="empBentoGalleryTile"
                      style={{ background: tile.bg }}
                      onClick={tile.onClick}
                      title={`${tile.label} (${tile.tag})`}
                    >
                      {/* Stylized Architectural / Workplace Vector Illustration */}
                      <svg className="empBentoTileArt" viewBox="0 0 120 100" preserveAspectRatio="xMidYMid slice">
                        {tile.svg === 'lamp' && (
                          <>
                            <rect width="120" height="100" fill="#1e293b" />
                            <polygon points="30,45 55,45 62,100 23,100" fill="#f59e0b" opacity="0.22" />
                            <rect x="40" y="45" width="4" height="45" fill="#94a3b8" />
                            <polygon points="30,45 54,45 49,28 35,28" fill="#fbbf24" />
                            <rect x="65" y="64" width="45" height="36" rx="4" fill="#334155" />
                            <rect x="70" y="56" width="35" height="10" rx="3" fill="#475569" />
                          </>
                        )}
                        {tile.svg === 'desk' && (
                          <>
                            <rect width="120" height="100" fill="#152b43" />
                            <rect x="18" y="24" width="54" height="36" rx="3" fill="#1e293b" stroke="#c99e39" strokeWidth="1.5" />
                            <rect x="24" y="30" width="25" height="4" rx="1" fill="#e4ca83" />
                            <rect x="24" y="38" width="38" height="3" rx="1" fill="#94a3b8" />
                            <rect x="24" y="44" width="30" height="3" rx="1" fill="#94a3b8" />
                            <rect x="40" y="60" width="10" height="10" fill="#64748b" />
                            <rect x="10" y="70" width="100" height="30" fill="#1e293b" />
                            <rect x="78" y="46" width="24" height="18" rx="2" fill="#334155" stroke="#c99e39" strokeWidth="1.2" />
                          </>
                        )}
                        {tile.svg === 'cup' && (
                          <>
                            <rect width="120" height="100" fill="#e9e2ce" />
                            <rect x="0" y="68" width="120" height="32" fill="#d8ceb3" />
                            <rect x="34" y="28" width="42" height="44" rx="6" fill="#ffffff" />
                            <path d="M76 36 H86 A8 8 0 0 1 86 58 H76" fill="none" stroke="#ffffff" strokeWidth="6" />
                            <rect x="26" y="70" width="58" height="6" rx="3" fill="#8a681d" />
                          </>
                        )}
                        {tile.svg === 'tower' && (
                          <>
                            <rect width="120" height="100" fill="#152b43" />
                            <polygon points="20,100 32,16 88,26 98,100" fill="#1e3a5f" />
                            <line x1="45" y1="20" x2="40" y2="100" stroke="#c99e39" strokeWidth="1.5" opacity="0.6" />
                            <line x1="62" y1="22" x2="60" y2="100" stroke="#c99e39" strokeWidth="1.5" opacity="0.6" />
                            <line x1="78" y1="24" x2="80" y2="100" stroke="#c99e39" strokeWidth="1.5" opacity="0.6" />
                            <line x1="26" y1="45" x2="92" y2="50" stroke="#e4ca83" strokeWidth="1.2" opacity="0.45" />
                            <line x1="24" y1="68" x2="95" y2="72" stroke="#e4ca83" strokeWidth="1.2" opacity="0.45" />
                          </>
                        )}
                        {tile.svg === 'team' && (
                          <>
                            <rect width="120" height="100" fill="#f5f1e5" />
                            <circle cx="60" cy="36" r="14" fill="#152b43" />
                            <path d="M34 95 C34 65 86 65 86 95 Z" fill="#123f91" />
                            <circle cx="32" cy="46" r="10" fill="#b18a4a" />
                            <path d="M14 95 C14 73 50 73 50 95 Z" fill="#334155" opacity="0.88" />
                            <circle cx="88" cy="46" r="10" fill="#b18a4a" />
                            <path d="M70 95 C70 73 106 73 106 95 Z" fill="#334155" opacity="0.88" />
                          </>
                        )}
                        {tile.svg === 'warehouse' && (
                          <>
                            <rect width="120" height="100" fill="#f4efdf" />
                            <polygon points="10,48 60,22 110,48 110,95 10,95" fill="#334155" />
                            <polygon points="10,48 60,22 110,48" fill="#152b43" />
                            <rect x="28" y="56" width="26" height="39" fill="#e2e8f0" />
                            <rect x="66" y="56" width="26" height="39" fill="#e2e8f0" />
                            <line x1="28" y1="68" x2="54" y2="68" stroke="#64748b" strokeWidth="1.5" />
                            <line x1="66" y1="68" x2="92" y2="68" stroke="#64748b" strokeWidth="1.5" />
                          </>
                        )}
                      </svg>
                      <div className="empBentoTileOverlay">
                        <span>{tile.tag}</span>
                        <strong>{tile.label}</strong>
                      </div>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  className="empBentoGalleryArrow"
                  onClick={() => setGalleryPage(p => (p + 1) % 2)}
                  aria-label="Next highlights"
                >
                  &#8594;
                </button>
              </div>
            </section>
          </div>

          {/* ==================== RIGHT COLUMN ==================== */}
          <div className="empBentoCol">
            <section className="empBentoCard empBentoRightCard">
              {/* 1. CALENDAR WIDGET */}
              <div className="empBentoCalendarSection">
                <div className="empBentoSectionHeader">
                  <Calendar size={17} className="empBentoHeaderIcon" />
                  <h4>Calendar</h4>
                </div>

                <div className="empBentoCalNav">
                  <button
                    type="button"
                    className="empBentoCalArrow"
                    onClick={() => setCalMonthOffset(o => o - 1)}
                    aria-label="Previous month"
                  >
                    &#8249;
                  </button>
                  <strong className="empBentoCalMonth">{calendarView.monthName}</strong>
                  <button
                    type="button"
                    className="empBentoCalArrow"
                    onClick={() => setCalMonthOffset(o => o + 1)}
                    aria-label="Next month"
                  >
                    &#8250;
                  </button>
                </div>

                <div className="empBentoCalWeekdays">
                  {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => (
                    <span key={d}>{d}</span>
                  ))}
                </div>

                <div className="empBentoCalGrid">
                  {calendarView.cells.map((day, idx) => {
                    if (!day) {
                      return <span key={`empty-${idx}`} className="empBentoCalDay empty" />;
                    }
                    const isToday = day === calendarView.todayNum;
                    const hasEvent = !isToday && calendarView.eventDays.has(day);
                    return (
                      <button
                        type="button"
                        key={day}
                        className={`empBentoCalDay ${isToday ? 'today' : hasEvent ? 'event' : ''}`}
                        onClick={() => {
                          if (isToday || hasEvent) {
                            if (notify) notify(`Selected ${day} ${calendarView.monthName}`);
                          }
                        }}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. UPCOMING EVENTS SECTION */}
              <div className="empBentoEventsSection">
                <div className="empBentoSectionHeader" style={{ justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <CalendarDays size={17} className="empBentoHeaderIcon" />
                    <h4>Upcoming Events</h4>
                  </div>
                  <SlidersHorizontal size={14} color="#94a3b8" />
                </div>

                <div className="empBentoEventsList">
                  {upcomingEventsList.map((ev, idx) => (
                    <div
                      key={`${ev.title}-${idx}`}
                      className={`empBentoEventItem ${ev.active ? 'active' : ''}`}
                    >
                      <div className="empBentoEventCategory" style={{ color: ev.color }}>
                        <span className="empBentoEventDot" style={{ background: ev.color }} />
                        <span>{ev.category}</span>
                      </div>
                      <div className="empBentoEventBottom">
                        <strong>{ev.title}</strong>
                        <span>{ev.date}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </div>
        </div>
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
              onClick={() => setDashboardMode('consolidated')}
              title="Switch back to personal consolidated dashboard"
            >
              <UserCheck size={15} /> My Consolidated Dashboard
            </button>
            <button
              type="button"
              className="hrmHeroActionBtn secondary"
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
                  <strong style={{ display: 'block', fontSize: '18px', color: '#1e3a8a' }}>{leaveBalance?.annual?.pending ?? 10}d</strong>
                  <span style={{ fontSize: '10px', color: '#64748b' }}>of {leaveBalance?.annual?.total ?? 14}d</span>
                </div>
                <div style={{ background: '#ecfdf5', padding: '10px', borderRadius: '10px', textAlign: 'center' }}>
                  <small style={{ color: '#059669', fontWeight: 600, fontSize: '11px' }}>Casual</small>
                  <strong style={{ display: 'block', fontSize: '18px', color: '#065f46' }}>{leaveBalance?.casual?.pending ?? 8}d</strong>
                  <span style={{ fontSize: '10px', color: '#64748b' }}>of {leaveBalance?.casual?.total ?? 10}d</span>
                </div>
                <div style={{ background: '#fef3c7', padding: '10px', borderRadius: '10px', textAlign: 'center' }}>
                  <small style={{ color: '#d97706', fontWeight: 600, fontSize: '11px' }}>Sick</small>
                  <strong style={{ display: 'block', fontSize: '18px', color: '#92400e' }}>{leaveBalance?.sick?.pending ?? 4}d</strong>
                  <span style={{ fontSize: '10px', color: '#64748b' }}>of {leaveBalance?.sick?.total ?? 8}d</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
