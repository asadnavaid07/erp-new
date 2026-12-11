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
  Shield,
  Award,
  GraduationCap,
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
  HrHelpdeskTicket,
  EmployeeAppraisal,
  TrainingProgram,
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
import { PerformanceManagementTab } from './components/PerformanceManagementTab';
import { TrainingSkillsTab } from './components/TrainingSkillsTab';
import { HrWorkspaceControls } from './components/HrUiPrimitives';

import type { AuthUser } from '../../services/AuthContext';
import { api } from '../../services/api';
import { isSuperAdmin } from '../../services/rbac';
import './hr.css';

export type HrPersona =
  | 'EMPLOYEE'
  | 'DEPT_HEAD'
  | 'HR_OFFICER'
  | 'ADMIN'
  | 'FINANCE'
  | 'CEO'
  | 'SUPERADMIN';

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
    if (seg.includes('report') || seg.includes('summary')) return 'analytics';
    return 'directory';
  }
  if (seg.includes('attendance') || seg.includes('shift')) return 'attendance';
  if (seg.includes('leave')) return 'leaves';
  if (seg.includes('salary') || seg.includes('payslip') || seg.includes('payroll')) return 'payroll';
  if (seg.includes('tax') || seg.includes('benefit') || seg.includes('medical')) return 'taxation';
  if (seg.includes('expense') || seg.includes('travel') || seg.includes('claim')) return 'expenses';
  if (seg.includes('job') || seg.includes('hiring') || seg.includes('recruitment') || seg.includes('ats')) return 'recruitment';
  if (seg.includes('performance') || seg.includes('appraisal')) return 'performance';
  if (seg.includes('training') || seg.includes('skill')) return 'training';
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
  performance: 'performance',
  training: 'training',
  analytics: 'staff-reports-summary',
  policies: 'company-policies',
};

export const HRWorkspace: React.FC<Props> = ({
  path,
  company,
  globalQuery,
  onNavigate,
  notify,
  roles,
  currentUser,
}) => {
  const [activeTab, setActiveTab] = useState<string>(() => pathToHrTab(path));
  const [persona, setPersona] = useState<HrPersona>('SUPERADMIN');

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [leaves, setLeaves] = useState<LeaveRecord[]>([]);
  const [slips, setSlips] = useState<SalarySlip[]>([]);
  const [expenses, setExpenses] = useState<ExpenseClaim[]>([]);
  const [travels, setTravels] = useState<BusinessTravel[]>([]);
  const [jobs, setJobs] = useState<JobOpening[]>([]);
  const [candidates, setCandidates] = useState<CandidateApplicant[]>([]);
  const [tickets, setTickets] = useState<HrHelpdeskTicket[]>([]);
  const [appraisals, setAppraisals] = useState<EmployeeAppraisal[]>([]);
  const [trainings, setTrainings] = useState<TrainingProgram[]>([]);
  const [loading, setLoading] = useState(false);

  const activeUserId = currentUser ? String(currentUser.id) : 'emp-001';
  const companyLabel = company || 'Al-Rahim Group of Companies';
  const canPreviewRoles = isSuperAdmin(roles) || currentUser?.username === 'khizra';

  useEffect(() => {
    setActiveTab(pathToHrTab(path));
  }, [path]);

  useEffect(() => {
    const uname = currentUser?.username?.toLowerCase() || '';
    if (uname === 'khizra') {
      setPersona('SUPERADMIN');
    } else if (roles.includes('HR_OFFICER') || uname === 'hr_officer') {
      setPersona('HR_OFFICER');
    } else if (roles.includes('CEO') || uname === 'ceo') {
      setPersona('CEO');
    } else if (roles.includes('CFO') || roles.includes('FINANCE_HEAD') || uname === 'cfo') {
      setPersona('FINANCE');
    } else if (roles.includes('ADMIN') || uname === 'admin_officer') {
      setPersona('ADMIN');
    } else if (roles.includes('DEPT_HEAD') || roles.some((role) => role.endsWith('_HEAD')) || uname === 'dept_head') {
      setPersona('DEPT_HEAD');
    } else {
      setPersona('EMPLOYEE');
    }
  }, [currentUser, roles]);

  const loadData = async () => {
    setLoading(true);
    setEmployees(hrService.getEmployees());
    setSlips(hrService.getSalarySlips());
    setJobs(hrService.getJobOpenings());
    setCandidates(hrService.getCandidates());
    setAppraisals(hrService.getAppraisals());
    setTrainings(hrService.getTrainings());

    const [attendanceResult, leaveResult, ticketResult, expenseResult, travelResult, employeeListResult, payrollSlipsResult] =
      await Promise.allSettled([
        api<AttendanceRecord[]>('/api/hr/attendance'),
        api<LeaveRecord[]>('/api/hr/leave-requests'),
        api<HrHelpdeskTicket[]>('/api/hr/helpdesk/tickets'),
        api<ExpenseClaim[]>('/api/hr/expense-claims'),
        api<BusinessTravel[]>('/api/hr/travel-requests'),
        api<Employee[]>('/api/hr/employees'),
        api<SalarySlip[]>('/api/hr/payroll/slips'),
      ]);

    const canLoadHrRecords = roles.some((role) =>
      ['HR_OFFICER', 'HR_MANAGER', 'ADMIN', 'CEO', 'CFO', 'FINANCE_HEAD', 'SUPERADMIN', 'DEPT_HEAD'].includes(role)
    );
    const portalRecordResults = canLoadHrRecords
      ? await Promise.allSettled([
          api<{ payload: Employee[] | null }>('/api/hr/portal-data/employees'),
          api<{ payload: SalarySlip[] | null }>('/api/hr/portal-data/payroll'),
          api<{ payload: JobOpening[] | null }>('/api/hr/portal-data/jobs'),
          api<{ payload: CandidateApplicant[] | null }>('/api/hr/portal-data/candidates'),
        ])
      : [];

    if (attendanceResult.status === 'fulfilled') {
      const mergedAtt = hrService.applyPunchOverrides(
        attendanceResult.value,
        activeUserId,
        currentUser?.username
      );
      setAttendance(mergedAtt);
    } else {
      setAttendance(hrService.applyPunchOverrides(hrService.getAttendance(), activeUserId, currentUser?.username));
      console.error('HR attendance could not be loaded', attendanceResult.reason);
    }

    if (leaveResult.status === 'fulfilled') setLeaves(leaveResult.value);
    else {
      setLeaves([]);
      console.error('HR leave requests could not be loaded', leaveResult.reason);
    }

    if (ticketResult.status === 'fulfilled') setTickets(ticketResult.value);
    else {
      console.error('HR helpdesk tickets could not be loaded', ticketResult.reason);
      notify('HR requests could not be refreshed. Check your connection and try Refresh again.');
    }

    if (expenseResult.status === 'fulfilled') setExpenses(expenseResult.value);
    else {
      setExpenses([]);
      console.error('HR expense claims could not be loaded', expenseResult.reason);
    }

    if (travelResult.status === 'fulfilled') setTravels(travelResult.value);
    else {
      setTravels([]);
      console.error('HR travel requests could not be loaded', travelResult.reason);
    }

    if (employeeListResult.status === 'fulfilled' && Array.isArray(employeeListResult.value) && employeeListResult.value.length > 0) {
      setEmployees(employeeListResult.value);
    }
    if (payrollSlipsResult.status === 'fulfilled' && Array.isArray(payrollSlipsResult.value) && payrollSlipsResult.value.length > 0) {
      setSlips(payrollSlipsResult.value);
    }

    if (portalRecordResults.length === 4) {
      const [employeesResult, payrollResult, jobsResult, candidatesResult] = portalRecordResults;
      if (employeesResult.status === 'fulfilled' && employeesResult.value.payload) setEmployees(employeesResult.value.payload);
      if (
        payrollResult.status === 'fulfilled' &&
        payrollResult.value.payload &&
        (!payrollSlipsResult || payrollSlipsResult.status !== 'fulfilled' || payrollSlipsResult.value.length === 0)
      ) {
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

  const pendingLeavesCount = leaves.filter((l) => l.status === 'Pending Approval').length;
  const pendingExpensesCount = expenses.filter((e) => e.status === 'Submitted').length;
  const openTicketsCount = tickets.filter((t) => t.status !== 'Resolved').length;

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
          { key: 'performance', label: 'Performance Reviews', icon: Award },
          { key: 'training', label: 'Training & Skills', icon: GraduationCap },
          { key: 'policies', label: 'Company Policies', icon: Shield },
        ];

      case 'DEPT_HEAD':
        return [
          { key: 'dashboard', label: 'Dashboard', icon: Users },
          { key: 'ess', label: 'My Staff Portal', icon: FileText },
          { key: 'directory', label: 'Staff Directory', icon: Users },
          { key: 'attendance', label: 'Team Attendance', icon: Clock },
          { key: 'leaves', label: 'Leave Requests & Balances', icon: Calendar, badge: pendingLeavesCount > 0 ? String(pendingLeavesCount) : undefined },
          { key: 'payroll', label: 'Salary & Monthly Payslips', icon: DollarSign },
          { key: 'taxation', label: 'Taxes & Health Insurance', icon: ShieldCheck },
          { key: 'expenses', label: 'Team Expense Claims', icon: CreditCard, badge: pendingExpensesCount > 0 ? String(pendingExpensesCount) : undefined },
          { key: 'recruitment', label: 'Job Openings & Hiring', icon: Briefcase },
          { key: 'performance', label: 'Performance Reviews', icon: Award },
          { key: 'training', label: 'Training & Skills', icon: GraduationCap },
          { key: 'policies', label: 'Company Policies', icon: Shield },
        ];

      case 'FINANCE':
        return [
          { key: 'dashboard', label: 'Dashboard', icon: Users },
          { key: 'directory', label: 'Staff Directory & Team', icon: Users },
          { key: 'payroll', label: 'Salary & Monthly Payslips', icon: DollarSign },
          { key: 'taxation', label: 'Taxes & Medical Benefits', icon: ShieldCheck },
          { key: 'policies', label: 'Company Policies', icon: Shield },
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
          { key: 'performance', label: 'Performance Reviews', icon: Award },
          { key: 'training', label: 'Training & Skills', icon: GraduationCap },
          { key: 'policies', label: 'Company Policies', icon: Shield },
        ];

      case 'ADMIN':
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
          { key: 'performance', label: 'Performance Reviews', icon: Award },
          { key: 'training', label: 'Training & Skills', icon: GraduationCap },
          { key: 'policies', label: 'Company Policies', icon: Shield },
        ];
    }
  }, [persona, pendingLeavesCount, pendingExpensesCount, openTicketsCount]);

  useEffect(() => {
    if (persona !== 'SUPERADMIN') {
      const allowedKeys = currentTabs.map((t) => t.key);
      if (!allowedKeys.includes(activeTab)) {
        const fallback = allowedKeys.includes('dashboard') ? 'dashboard' : allowedKeys[0] || 'dashboard';
        setActiveTab(fallback);
        const slug = hrTabToSlug[fallback] || fallback;
        if (onNavigate) {
          onNavigate('/hr/' + slug);
        }
      }
    }
  }, [persona, activeTab, currentTabs, onNavigate]);

  const workspaceControls = (
    <HrWorkspaceControls
      canPreviewRoles={canPreviewRoles}
      persona={persona}
      onPersonaChange={(nextRole) => {
        setPersona(nextRole as HrPersona);
        notify(`Switched view to ${nextRole}`);
      }}
      onRefresh={loadData}
      refreshing={loading}
    />
  );

  return (
    <div className="hrWorkspace">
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
          onRefresh={loadData}
          notify={notify}
          setPersona={setPersona}
          isSuperAdminUser={canPreviewRoles}
          companyName={companyLabel}
          workspaceControls={workspaceControls}
        />
      )}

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
          appraisals={appraisals}
          trainings={trainings}
          switchTab={switchTab}
          workspaceControls={workspaceControls}
        />
      )}

      {activeTab === 'directory' && (
        <EmployeeDirectoryTab
          employees={employees}
          currentRole={persona}
          onRefresh={loadData}
          notify={notify}
          currentUserId={activeUserId}
          appraisals={appraisals}
          trainings={trainings}
          initialSearch={globalQuery}
          workspaceControls={workspaceControls}
        />
      )}

      {activeTab === 'attendance' && (
        <AttendanceRosterTab
          records={attendance}
          currentRole={persona}
          onRefresh={loadData}
          notify={notify}
          currentUserId={activeUserId}
          workspaceControls={workspaceControls}
        />
      )}

      {activeTab === 'leaves' && (
        <LeaveManagementTab
          leaves={leaves}
          currentRole={persona}
          onRefresh={loadData}
          notify={notify}
          currentUserId={activeUserId}
          workspaceControls={workspaceControls}
        />
      )}

      {activeTab === 'payroll' && (
        <PayrollCompensationTab
          slips={slips}
          currentRole={persona}
          onRefresh={loadData}
          notify={notify}
          currentUserId={activeUserId}
          workspaceControls={workspaceControls}
        />
      )}

      {activeTab === 'taxation' && (
        <TaxationBenefitsTab
          currentRole={persona}
          notify={notify}
          currentUserId={activeUserId}
          workspaceControls={workspaceControls}
        />
      )}

      {activeTab === 'expenses' && (
        <ExpenseTravelTab
          expenses={expenses}
          travels={travels}
          currentRole={persona}
          onRefresh={loadData}
          notify={notify}
          currentUserId={activeUserId}
          workspaceControls={workspaceControls}
        />
      )}

      {activeTab === 'recruitment' && (
        <RecruitmentAtsTab
          jobs={jobs}
          candidates={candidates}
          currentRole={persona}
          onRefresh={loadData}
          notify={notify}
          workspaceControls={workspaceControls}
        />
      )}

      {activeTab === 'performance' && (
        <PerformanceManagementTab
          appraisals={appraisals}
          currentRole={persona}
          onRefresh={loadData}
          notify={notify}
          currentUserId={activeUserId}
          workspaceControls={workspaceControls}
        />
      )}

      {activeTab === 'training' && (
        <TrainingSkillsTab
          trainings={trainings}
          currentRole={persona}
          onRefresh={loadData}
          notify={notify}
          currentUserId={activeUserId}
          workspaceControls={workspaceControls}
        />
      )}

      {activeTab === 'analytics' && (
        <HrAnalyticsTab
          employees={employees}
          slips={slips}
          attendance={attendance}
          leaves={leaves}
          currentRole={persona}
          notify={notify}
          workspaceControls={workspaceControls}
        />
      )}

      {activeTab === 'policies' && (
        <CompanyPoliciesTab
          currentRole={persona}
          onRefresh={loadData}
          notify={notify}
          switchTab={switchTab}
          setPersona={setPersona}
          isSuperAdminUser={canPreviewRoles}
          workspaceControls={workspaceControls}
        />
      )}
    </div>
  );
};
