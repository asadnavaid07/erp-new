import React, { useState, useEffect, useMemo } from 'react';
import {
  Users,
  Clock,
  Calendar,
  DollarSign,
  ShieldCheck,
  CreditCard,
  Briefcase,
  FileText,
  BarChart3,
  RefreshCw,
  UserCheck,
  Shield
} from 'lucide-react';
import {
  hrService,
  Employee,
  AttendanceRecord,
  LeaveRecord,
  SalarySlip,
  ExpenseClaim,
  BusinessTravel,
  JobOpening,
  CandidateApplicant,
  HrHelpdeskTicket
} from './hrService';

import { EmployeeDirectoryTab } from './components/EmployeeDirectoryTab';
import { AttendanceRosterTab } from './components/AttendanceRosterTab';
import { LeaveManagementTab } from './components/LeaveManagementTab';
import { PayrollCompensationTab } from './components/PayrollCompensationTab';
import { TaxationBenefitsTab } from './components/TaxationBenefitsTab';
import { ExpenseTravelTab } from './components/ExpenseTravelTab';
import { RecruitmentAtsTab } from './components/RecruitmentAtsTab';
import { EmployeeSelfServiceTab } from './components/EmployeeSelfServiceTab';
import { HrAnalyticsTab } from './components/HrAnalyticsTab';
import { HrDashboardTab } from './components/HrDashboardTab';
import { CompanyPoliciesTab } from './components/CompanyPoliciesTab';

import type { AuthUser } from '../../services/AuthContext';
import { api } from '../../services/api';
import { isSuperAdmin } from '../../services/rbac';
import './hr.css';

export type HrPersona =
  | 'EMPLOYEE'     // Staff Member: Tariq Khan
  | 'DEPT_HEAD'     // Line Manager: Muhammad Usman
  | 'HR_OFFICER'   // HR Officer: People & Staff Operations
  | 'ADMIN'         // System Admin
  | 'FINANCE'       // CFO & Payroll Auditor: Farhan Zaidi
  | 'CEO'           // Group CEO: Mian Muhammad
  | 'SUPERADMIN';   // Full Access: Khizra

interface Props {
  path: string;
  company: string;
  globalQuery: string;
  onNavigate: (to: string) => void;
  notify: (msg: string) => void;
  roles: string[];
  currentUser?: AuthUser | null;
}

export const pathToHrTab = (pathname: string): string => {
  const seg = (pathname || '').split('/')[2]?.toLowerCase() || '';
  if (!seg || seg === 'overview' || seg === 'dashboard') return 'dashboard';
  if (seg === 'ess' || seg === 'ess-dashboard' || seg === 'employee-self-service' || seg === 'my-staff-portal' || seg === 'self-service') {
    return 'ess';
  }
  if (seg.includes('directory') || seg.includes('staff') || seg.includes('team') || seg.includes('employee')) {
    if (seg.includes('self-service') || seg.includes('my-staff')) return 'ess';
    return 'directory';
  }
  if (seg.includes('attendance') || seg.includes('shift')) return 'attendance';
  if (seg.includes('leave')) return 'leaves';
  if (seg.includes('salary') || seg.includes('payslip') || seg.includes('payroll')) return 'payroll';
  if (seg.includes('tax') || seg.includes('benefit') || seg.includes('medical')) return 'taxation';
  if (seg.includes('expense') || seg.includes('travel') || seg.includes('claim')) return 'expenses';
  if (seg.includes('job') || seg.includes('hiring') || seg.includes('recruitment') || seg.includes('ats')) return 'recruitment';
  if (seg.includes('report') || seg.includes('summary') || seg.includes('analytic') || seg.includes('governance')) return 'analytics';
  if (seg.includes('polic') || seg === 'company-policies' || seg === 'policy') return 'policies';
  return 'dashboard';
};

export const hrTabToSlug: Record<string, string> = {
  dashboard: 'dashboard',
  ess: 'my-staff-portal',
  directory: 'staff-directory-team',
  attendance: 'daily-attendance-shifts',
  leaves: 'leave-requests-balances',
  payroll: 'salary-monthly-payslips',
  taxation: 'taxes-medical-benefits',
  expenses: 'expense-claims-travel',
  recruitment: 'job-openings-hiring',
  analytics: 'staff-reports-summary',
  policies: 'company-policies'
};

export const HRWorkspace: React.FC<Props> = ({
  path,
  company,
  globalQuery,
  onNavigate,
  notify,
  roles,
  currentUser
}) => {
  const [activeTab, setActiveTab] = useState<string>(() => pathToHrTab(path));
  const [persona, setPersona] = useState<HrPersona>('SUPERADMIN');

  // State data
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [leaves, setLeaves] = useState<LeaveRecord[]>([]);
  const [slips, setSlips] = useState<SalarySlip[]>([]);
  const [expenses, setExpenses] = useState<ExpenseClaim[]>([]);
  const [travels, setTravels] = useState<BusinessTravel[]>([]);
  const [jobs, setJobs] = useState<JobOpening[]>([]);
  const [candidates, setCandidates] = useState<CandidateApplicant[]>([]);
  const [tickets, setTickets] = useState<HrHelpdeskTicket[]>([]);
  const [loading, setLoading] = useState(false);
  const activeUserId = currentUser ? String(currentUser.id) : 'emp-001';

  // Sync activeTab with URL
  useEffect(() => {
    const matched = pathToHrTab(path);
    setActiveTab(matched);
  }, [path]);

  // Determine Persona from login
  useEffect(() => {
    const uname = currentUser?.username?.toLowerCase() || '';
    if (roles.includes('HR_OFFICER') || uname === 'hr_officer') {
      setPersona('HR_OFFICER');
    } else if (roles.includes('EMPLOYEE') || roles.some(role => role.endsWith('_EMPLOYEE')) || uname === 'employee') {
      setPersona('EMPLOYEE');
    } else if (roles.includes('DEPT_HEAD') || uname === 'dept_head') {
      setPersona('DEPT_HEAD');
    } else if (uname === 'admin_officer') {
      setPersona('ADMIN');
    } else if (uname === 'cfo') {
      setPersona('FINANCE');
    } else if (uname === 'ceo') {
      setPersona('CEO');
    } else {
      setPersona('SUPERADMIN');
    }
  }, [currentUser, roles]);

  const loadData = async () => {
    setLoading(true);
    setEmployees(hrService.getEmployees());
    setSlips(hrService.getSalarySlips());
    setJobs(hrService.getJobOpenings());
    setCandidates(hrService.getCandidates());
    const [attendanceResult, leaveResult, ticketResult, expenseResult, travelResult, employeeListResult, payrollSlipsResult] = await Promise.allSettled([
      api<AttendanceRecord[]>('/api/hr/attendance'),
      api<LeaveRecord[]>('/api/hr/leave-requests'),
      api<HrHelpdeskTicket[]>('/api/hr/helpdesk/tickets'),
      api<ExpenseClaim[]>('/api/hr/expense-claims'),
      api<BusinessTravel[]>('/api/hr/travel-requests'),
      api<Employee[]>('/api/hr/employees'),
      api<SalarySlip[]>('/api/hr/payroll/slips'),
    ]);
    const canLoadHrRecords = roles.some(role => ['HR_OFFICER', 'HR_MANAGER', 'ADMIN', 'CEO', 'CFO', 'FINANCE_HEAD', 'SUPERADMIN', 'DEPT_HEAD'].includes(role));
    const portalRecordResults = canLoadHrRecords ? await Promise.allSettled([
      api<{ payload: Employee[] | null }>('/api/hr/portal-data/employees'),
      api<{ payload: SalarySlip[] | null }>('/api/hr/portal-data/payroll'),
      api<{ payload: JobOpening[] | null }>('/api/hr/portal-data/jobs'),
      api<{ payload: CandidateApplicant[] | null }>('/api/hr/portal-data/candidates'),
    ]) : [];
    if (attendanceResult.status === 'fulfilled') setAttendance(attendanceResult.value);
    else { setAttendance([]); console.error('HR attendance could not be loaded', attendanceResult.reason); }
    if (leaveResult.status === 'fulfilled') setLeaves(leaveResult.value);
    else { setLeaves([]); console.error('HR leave requests could not be loaded', leaveResult.reason); }
    if (ticketResult.status === 'fulfilled') setTickets(ticketResult.value);
    else {
      console.error('HR helpdesk tickets could not be loaded', ticketResult.reason);
      notify('HR requests could not be refreshed. Check your connection and try Refresh again.');
    }
    if (expenseResult.status === 'fulfilled') setExpenses(expenseResult.value);
    else { setExpenses([]); console.error('HR expense claims could not be loaded', expenseResult.reason); }
    if (travelResult.status === 'fulfilled') setTravels(travelResult.value);
    else { setTravels([]); console.error('HR travel requests could not be loaded', travelResult.reason); }
    if (employeeListResult.status === 'fulfilled' && Array.isArray(employeeListResult.value) && employeeListResult.value.length > 0) {
      setEmployees(employeeListResult.value);
    }
    if (payrollSlipsResult.status === 'fulfilled' && Array.isArray(payrollSlipsResult.value) && payrollSlipsResult.value.length > 0) {
      setSlips(payrollSlipsResult.value);
    }
    if (portalRecordResults.length === 4) {
      const [employeesResult, payrollResult, jobsResult, candidatesResult] = portalRecordResults;
      if (employeesResult.status === 'fulfilled' && employeesResult.value.payload) setEmployees(employeesResult.value.payload);
      if (payrollResult.status === 'fulfilled' && payrollResult.value.payload && (!payrollSlipsResult || payrollSlipsResult.status !== 'fulfilled' || payrollSlipsResult.value.length === 0)) {
        setSlips(payrollResult.value.payload);
      }
      if (jobsResult.status === 'fulfilled' && jobsResult.value.payload) setJobs(jobsResult.value.payload);
      if (candidatesResult.status === 'fulfilled' && candidatesResult.value.payload) setCandidates(candidatesResult.value.payload);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  const switchTab = (tabKey: string) => {
    setActiveTab(tabKey);
    const slug = hrTabToSlug[tabKey] || tabKey;
    if (onNavigate) {
      onNavigate('/hr/' + slug);
    }
  };

  // Pending counts for badges
  const pendingLeavesCount = leaves.filter(l => l.status === 'Pending Approval').length;
  const pendingExpensesCount = expenses.filter(e => e.status === 'Submitted').length;
  const openTicketsCount = tickets.filter(t => t.status !== 'Resolved').length;

  // Filter tabs dynamically based on Persona
  const currentTabs = useMemo(() => {
    switch (persona) {
      case 'EMPLOYEE':
        return [
          { key: 'dashboard', label: 'Dashboard', icon: Users },
          { key: 'ess', label: 'My Staff Portal', icon: FileText },
          { key: 'attendance', label: 'Daily Attendance & Shifts', icon: Clock },
          { key: 'leaves', label: 'Leave Requests & Balances', icon: Calendar, badge: pendingLeavesCount > 0 ? String(pendingLeavesCount) : undefined },
          { key: 'payroll', label: 'Salary & Monthly Payslips', icon: DollarSign },
          { key: 'taxation', label: 'Taxes & Health Insurance', icon: ShieldCheck },
          { key: 'expenses', label: 'Expense Claims & Travel', icon: CreditCard },
          { key: 'directory', label: 'Staff Directory', icon: Users },
          { key: 'policies', label: 'Company Policies', icon: Shield }
        ];

      case 'DEPT_HEAD':
        return [
          { key: 'dashboard', label: 'Dashboard', icon: Users },
          { key: 'ess', label: 'My Staff Portal', icon: FileText },
          { key: 'leaves', label: 'My Leave Requests', icon: Calendar, badge: pendingLeavesCount > 0 ? String(pendingLeavesCount) : undefined },
          { key: 'attendance', label: 'Team Attendance', icon: Clock },
          { key: 'expenses', label: 'Team Expense Claims', icon: CreditCard, badge: pendingExpensesCount > 0 ? String(pendingExpensesCount) : undefined },
          { key: 'recruitment', label: 'Job Openings & Hiring', icon: Briefcase },
          { key: 'directory', label: 'Staff Directory', icon: Users },
          { key: 'policies', label: 'Company Policies', icon: Shield }
        ];

      case 'HR_OFFICER':
        return [
          { key: 'dashboard', label: 'Dashboard', icon: Users },
          { key: 'directory', label: 'Staff Directory & Team Tree', icon: Users },
          { key: 'attendance', label: 'Daily Attendance & Shifts', icon: Clock },
          { key: 'leaves', label: 'Leave Requests & Approvals', icon: Calendar, badge: pendingLeavesCount > 0 ? String(pendingLeavesCount) : undefined },
          { key: 'recruitment', label: 'Job Openings & Hiring', icon: Briefcase },
          { key: 'analytics', label: 'Staff Reports & Summary', icon: BarChart3 },
          { key: 'ess', label: 'Staff Portal & Helpdesk', icon: FileText, badge: openTicketsCount > 0 ? String(openTicketsCount) : undefined },
          { key: 'payroll', label: 'Salary & Monthly Payslips', icon: DollarSign },
          { key: 'taxation', label: 'Taxes & Health Insurance', icon: ShieldCheck },
          { key: 'expenses', label: 'Expense Claims & Travel', icon: CreditCard, badge: pendingExpensesCount > 0 ? String(pendingExpensesCount) : undefined },
          { key: 'policies', label: 'Company Policies', icon: Shield }
        ];

      case 'ADMIN':
      case 'FINANCE':
      case 'CEO':
      case 'SUPERADMIN':
      default:
        return [
          { key: 'dashboard', label: 'Dashboard', icon: Users },
          { key: 'ess', label: 'Staff Portal', icon: FileText },
          { key: 'directory', label: 'Staff Directory & Team Tree', icon: Users },
          { key: 'attendance', label: 'Daily Attendance & Shifts', icon: Clock },
          { key: 'leaves', label: 'Leave Requests & Balances', icon: Calendar, badge: pendingLeavesCount > 0 ? String(pendingLeavesCount) : undefined },
          { key: 'payroll', label: 'Salary & Monthly Payslips', icon: DollarSign },
          { key: 'taxation', label: 'Taxes & Health Insurance', icon: ShieldCheck },
          { key: 'expenses', label: 'Expense Claims & Travel', icon: CreditCard, badge: pendingExpensesCount > 0 ? String(pendingExpensesCount) : undefined },
          { key: 'recruitment', label: 'Job Openings & Hiring', icon: Briefcase },
          { key: 'analytics', label: 'Staff Reports & Summary', icon: BarChart3 },
          { key: 'policies', label: 'Company Policies', icon: Shield }
        ];
    }
  }, [persona, pendingLeavesCount, pendingExpensesCount, openTicketsCount]);

  // Guard: if current tab is not allowed for persona, switch to first allowed tab
  useEffect(() => {
    const isActualAdmin = isSuperAdmin(roles) || currentUser?.username === 'khizra';
    if (!isActualAdmin && persona !== 'SUPERADMIN') {
      const allowedKeys = currentTabs.map(t => t.key);
      if (!allowedKeys.includes(activeTab)) {
        const fallback = allowedKeys.includes('dashboard') ? 'dashboard' : allowedKeys[0] || 'dashboard';
        setActiveTab(fallback);
        const slug = hrTabToSlug[fallback] || fallback;
        if (onNavigate) {
          onNavigate('/hr/' + slug);
        }
      }
    }
  }, [persona, activeTab, currentTabs, onNavigate, roles, currentUser]);

  return (
    <div className="hrWorkspace">
      {/* CLEAN USER-FRIENDLY HEADER */}
      <div className="hrPageHeader">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
            <span className="hrPortalBadge">
              {persona === 'EMPLOYEE' ? 'Staff Portal' : persona === 'DEPT_HEAD' ? 'Manager Desk' : persona === 'HR_OFFICER' ? 'HR Officer Desk' : 'HR & Staff Portal'}
            </span>
            <span className="hrHeaderMeta">{company || 'ARG Textiles Lahore'}</span>
          </div>
          <h2>
            {activeTab === 'dashboard' && (persona === 'EMPLOYEE' ? 'My Dashboard' : 'HR Operations Dashboard')}
            {activeTab === 'ess' && (persona === 'EMPLOYEE' ? `Welcome Back, ${currentUser?.username || 'Staff Member'}` : 'Staff Self-Service')}
            {activeTab === 'directory' && 'Staff Directory & Team Tree'}
            {activeTab === 'attendance' && 'Daily Attendance & Shifts'}
            {activeTab === 'leaves' && 'Leave Requests & Balances'}
            {activeTab === 'payroll' && 'Salary & Monthly Payslips'}
            {activeTab === 'taxation' && 'Taxes & Health Insurance'}
            {activeTab === 'expenses' && 'Expense Claims & Travel'}
            {activeTab === 'recruitment' && 'Job Openings & Hiring'}
            {activeTab === 'analytics' && 'Staff Reports & Summary'}
            {activeTab === 'policies' && 'ARG Company Policies & Code of Conduct'}
          </h2>
          <p>
            {activeTab === 'dashboard' && (persona === 'EMPLOYEE' ? 'Your work activity and requests, together in one view.' : 'A focused view of staff activity and HR requests that need attention.')}
            {activeTab === 'ess' && 'View your leave days, download salary letters, and request HR support.'}
            {activeTab === 'directory' && 'List of all staff members, department contacts, and reporting lines.'}
            {activeTab === 'attendance' && 'Record your daily check-in, review work hours, and see public holidays.'}
            {activeTab === 'leaves' && 'Check remaining leave days, apply for time off, and view approvals.'}
            {activeTab === 'payroll' && 'Download monthly salary slips and check earnings or provident fund.'}
            {activeTab === 'taxation' && 'Tax brackets, tax relief receipts, and family medical insurance coverage.'}
            {activeTab === 'expenses' && 'Claim work-related petrol, travel, or meal expenses with receipt bills.'}
            {activeTab === 'recruitment' && 'View open company vacancies and track applicant interview stages.'}
            {activeTab === 'analytics' && 'Overview of total staff, on-time attendance, and monthly salary budget.'}
            {activeTab === 'policies' && 'Official office conduct, professional responsibilities, attendance guidelines, and zero-tolerance workplace policies.'}
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          {/* Persona Switcher Preview for Admin/Khizra */}
          {(isSuperAdmin(roles) || currentUser?.username === 'khizra') && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>Preview view as:</span>
              <select
                value={persona}
                onChange={e => {
                  setPersona(e.target.value as HrPersona);
                  notify(`Switched view to ${e.target.value}`);
                }}
                style={{
                  padding: '6px 10px',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e1',
                  fontSize: '12px',
                  background: '#fff',
                  fontWeight: 600,
                  color: '#123f91'
                }}
              >
                <option value="SUPERADMIN">Admin (Full Company View)</option>
                <option value="HR_OFFICER">HR Officer (People & Staff Operations)</option>
                <option value="EMPLOYEE">Staff Member (Tariq Khan)</option>
                <option value="DEPT_HEAD">Line Manager (Muhammad Usman)</option>
                <option value="ADMIN">System Admin (Full System Access)</option>
                <option value="FINANCE">Finance / CFO (Farhan Zaidi)</option>
                <option value="CEO">Group CEO (Mian Muhammad)</option>
              </select>
            </div>
          )}

          <button
            type="button"
            className="button secondary"
            onClick={loadData}
            style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '6px 12px' }}
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>

          <span className="hrBadge success" style={{ padding: '6px 12px', fontSize: '12px' }}>
            <UserCheck size={14} /> {employees.length} Staff Members
          </span>
        </div>
      </div>

      {/* Dynamic Tab Navigation Strip */}
      <div className="hrTabStrip" style={{ marginBottom: '16px' }}>
        {currentTabs.map(t => {
          const Icon = t.icon;
          const isActive = activeTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              className={`hrTabBtn ${isActive ? 'active' : ''}`}
              onClick={() => switchTab(t.key)}
            >
              <Icon size={15} />
              <span>{t.label}</span>
              {t.badge && <span className="hrTabBadge">{t.badge}</span>}
            </button>
          );
        })}
      </div>

      {/* TAB CONTENTS */}

      {activeTab === 'dashboard' && (
        <HrDashboardTab
          currentRole={persona}
          currentUserId={activeUserId}
          currentUserName={currentUser?.username || 'Team member'}
          employees={employees}
          attendance={attendance}
          leaves={leaves}
          slips={slips}
          expenses={expenses}
          travels={travels}
          tickets={tickets}
          switchTab={switchTab}
        />
      )}

      {/* 1. Employee Self-Service (ESS) */}
      {activeTab === 'ess' && (
        <EmployeeSelfServiceTab
          tickets={tickets}
          currentRole={persona}
          currentUserName={currentUser?.username}
          currentUserId={activeUserId}
          onRefresh={loadData}
          notify={notify}
          employees={employees}
          attendance={attendance}
          leaves={leaves}
          switchTab={switchTab}
        />
      )}

      {/* 2. Employee Directory & Org Chart */}
      {activeTab === 'directory' && (
        <EmployeeDirectoryTab
          employees={employees}
          currentRole={persona}
          onRefresh={loadData}
          notify={notify}
          currentUserId={activeUserId}
        />
      )}

      {/* 3. Time, Attendance & Rostering */}
      {activeTab === 'attendance' && (
        <AttendanceRosterTab
          records={attendance}
          currentRole={persona}
          onRefresh={loadData}
          notify={notify}
          currentUserId={activeUserId}
        />
      )}

      {/* 4. Leave & Absence Management */}
      {activeTab === 'leaves' && (
        <LeaveManagementTab
          leaves={leaves}
          currentRole={persona}
          onRefresh={loadData}
          notify={notify}
          currentUserId={activeUserId}
        />
      )}

      {/* 5. Payroll & Compensation Engine */}
      {activeTab === 'payroll' && (
        <PayrollCompensationTab
          slips={slips}
          currentRole={persona}
          onRefresh={loadData}
          notify={notify}
          currentUserId={activeUserId}
        />
      )}

      {/* 6. Taxation & Benefits */}
      {activeTab === 'taxation' && (
        <TaxationBenefitsTab
          currentRole={persona}
          notify={notify}
          currentUserId={activeUserId}
        />
      )}

      {/* 7. Expense Reimbursements & Travel Desk */}
      {activeTab === 'expenses' && (
        <ExpenseTravelTab
          expenses={expenses}
          travels={travels}
          currentRole={persona}
          onRefresh={loadData}
          notify={notify}
          currentUserId={activeUserId}
        />
      )}

      {/* Recruitment & Talent Acquisition */}
      {activeTab === 'recruitment' && (
        <RecruitmentAtsTab
          jobs={jobs}
          candidates={candidates}
          currentRole={persona}
          onRefresh={loadData}
          notify={notify}
        />
      )}

      {/* HR Governance & Analytics */}
      {activeTab === 'analytics' && (
        <HrAnalyticsTab
          employees={employees}
          slips={slips}
          notify={notify}
        />
      )}

      {/* Company Policies & Code of Conduct */}
      {activeTab === 'policies' && (
        <CompanyPoliciesTab
          currentRole={persona}
          onRefresh={loadData}
          notify={notify}
          switchTab={switchTab}
        />
      )}
    </div>
  );
};
