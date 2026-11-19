import React, { useState, useEffect, useMemo } from 'react';
import {
  Users,
  Clock,
  Calendar,
  DollarSign,
  ShieldCheck,
  CreditCard,
  Target,
  Briefcase,
  GraduationCap,
  FileText,
  BarChart3,
  RefreshCw,
  Sparkles,
  ChevronRight,
  UserCheck
} from 'lucide-react';
import {
  hrService,
  Employee,
  AttendanceRecord,
  LeaveRecord,
  SalarySlip,
  ExpenseClaim,
  EmployeeAppraisal,
  JobOpening,
  CandidateApplicant,
  TrainingProgram,
  HrHelpdeskTicket
} from './hrService';

import { EmployeeDirectoryTab } from './components/EmployeeDirectoryTab';
import { AttendanceRosterTab } from './components/AttendanceRosterTab';
import { LeaveManagementTab } from './components/LeaveManagementTab';
import { PayrollCompensationTab } from './components/PayrollCompensationTab';
import { TaxationBenefitsTab } from './components/TaxationBenefitsTab';
import { ExpenseTravelTab } from './components/ExpenseTravelTab';
import { PerformanceManagementTab } from './components/PerformanceManagementTab';
import { RecruitmentAtsTab } from './components/RecruitmentAtsTab';
import { TrainingSkillsTab } from './components/TrainingSkillsTab';
import { EmployeeSelfServiceTab } from './components/EmployeeSelfServiceTab';
import { HrAnalyticsTab } from './components/HrAnalyticsTab';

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
  if (!seg || seg === 'overview' || seg === 'dashboard' || seg === 'ess' || seg === 'ess-dashboard' || seg === 'employee-self-service' || seg === 'my-staff-portal' || seg === 'self-service') {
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
  if (seg.includes('performance') || seg.includes('review') || seg.includes('goal') || seg.includes('okr') || seg.includes('appraisal')) return 'performance';
  if (seg.includes('job') || seg.includes('hiring') || seg.includes('recruitment') || seg.includes('ats')) return 'recruitment';
  if (seg.includes('training') || seg.includes('course') || seg.includes('skill')) return 'training';
  if (seg.includes('report') || seg.includes('summary') || seg.includes('analytic') || seg.includes('governance')) return 'analytics';
  return 'ess';
};

export const hrTabToSlug: Record<string, string> = {
  ess: 'my-staff-portal',
  directory: 'staff-directory-team',
  attendance: 'daily-attendance-shifts',
  leaves: 'leave-requests-balances',
  payroll: 'salary-monthly-payslips',
  taxation: 'taxes-medical-benefits',
  expenses: 'expense-claims-travel',
  performance: 'performance-reviews-goals',
  recruitment: 'job-openings-hiring',
  training: 'trainings-courses',
  analytics: 'staff-reports-summary'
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
  const [appraisals, setAppraisals] = useState<EmployeeAppraisal[]>([]);
  const [jobs, setJobs] = useState<JobOpening[]>([]);
  const [candidates, setCandidates] = useState<CandidateApplicant[]>([]);
  const [trainings, setTrainings] = useState<TrainingProgram[]>([]);
  const [tickets, setTickets] = useState<HrHelpdeskTicket[]>([]);
  const [loading, setLoading] = useState(false);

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
    } else if (uname === 'employee') {
      setPersona('EMPLOYEE');
    } else if (uname === 'dept_head') {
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
    setAttendance(hrService.getAttendance());
    setLeaves(hrService.getLeaves());
    setSlips(hrService.getSalarySlips());
    setExpenses(hrService.getExpenses());
    setAppraisals(hrService.getAppraisals());
    setJobs(hrService.getJobOpenings());
    setCandidates(hrService.getCandidates());
    setTrainings(hrService.getTrainings());
    try {
      setTickets(await api<HrHelpdeskTicket[]>('/api/hr/helpdesk/tickets'));
    } catch (error) {
      setTickets([]);
      console.error('HR helpdesk tickets could not be loaded', error);
    } finally {
      setLoading(false);
    }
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
          { key: 'ess', label: 'My Staff Portal', icon: FileText },
          { key: 'attendance', label: 'Daily Attendance & Shifts', icon: Clock },
          { key: 'leaves', label: 'Leave Requests & Balances', icon: Calendar, badge: pendingLeavesCount > 0 ? String(pendingLeavesCount) : undefined },
          { key: 'payroll', label: 'Salary & Monthly Payslips', icon: DollarSign },
          { key: 'taxation', label: 'Taxes & Health Insurance', icon: ShieldCheck },
          { key: 'expenses', label: 'Expense Claims & Travel', icon: CreditCard },
          { key: 'performance', label: 'Performance Reviews & Goals', icon: Target },
          { key: 'training', label: 'Trainings & Courses', icon: GraduationCap },
          { key: 'directory', label: 'Staff Directory', icon: Users }
        ];

      case 'DEPT_HEAD':
        return [
          { key: 'ess', label: 'My Staff Portal', icon: FileText },
          { key: 'leaves', label: 'Team Leave Approvals', icon: Calendar, badge: pendingLeavesCount > 0 ? String(pendingLeavesCount) : undefined },
          { key: 'attendance', label: 'Team Attendance', icon: Clock },
          { key: 'performance', label: 'Team Reviews & Goals', icon: Target },
          { key: 'expenses', label: 'Team Expense Claims', icon: CreditCard, badge: pendingExpensesCount > 0 ? String(pendingExpensesCount) : undefined },
          { key: 'recruitment', label: 'Job Openings & Hiring', icon: Briefcase },
          { key: 'directory', label: 'Staff Directory', icon: Users },
          { key: 'training', label: 'Trainings & Courses', icon: GraduationCap }
        ];

      case 'HR_OFFICER':
        return [
          { key: 'directory', label: 'Staff Directory & Team Tree', icon: Users },
          { key: 'attendance', label: 'Daily Attendance & Shifts', icon: Clock },
          { key: 'leaves', label: 'Leave Requests & Approvals', icon: Calendar, badge: pendingLeavesCount > 0 ? String(pendingLeavesCount) : undefined },
          { key: 'recruitment', label: 'Job Openings & Hiring', icon: Briefcase },
          { key: 'training', label: 'Trainings & Courses', icon: GraduationCap },
          { key: 'analytics', label: 'Staff Reports & Summary', icon: BarChart3 },
          { key: 'ess', label: 'Staff Portal & Helpdesk', icon: FileText, badge: openTicketsCount > 0 ? String(openTicketsCount) : undefined },
          { key: 'payroll', label: 'Salary & Monthly Payslips', icon: DollarSign },
          { key: 'taxation', label: 'Taxes & Health Insurance', icon: ShieldCheck },
          { key: 'expenses', label: 'Expense Claims & Travel', icon: CreditCard, badge: pendingExpensesCount > 0 ? String(pendingExpensesCount) : undefined },
          { key: 'performance', label: 'Performance Reviews & Goals', icon: Target }
        ];

      case 'ADMIN':
      case 'FINANCE':
      case 'CEO':
      case 'SUPERADMIN':
      default:
        return [
          { key: 'ess', label: 'Staff Portal', icon: FileText },
          { key: 'directory', label: 'Staff Directory & Team Tree', icon: Users },
          { key: 'attendance', label: 'Daily Attendance & Shifts', icon: Clock },
          { key: 'leaves', label: 'Leave Requests & Balances', icon: Calendar, badge: pendingLeavesCount > 0 ? String(pendingLeavesCount) : undefined },
          { key: 'payroll', label: 'Salary & Monthly Payslips', icon: DollarSign },
          { key: 'taxation', label: 'Taxes & Health Insurance', icon: ShieldCheck },
          { key: 'expenses', label: 'Expense Claims & Travel', icon: CreditCard, badge: pendingExpensesCount > 0 ? String(pendingExpensesCount) : undefined },
          { key: 'performance', label: 'Performance Reviews & Goals', icon: Target },
          { key: 'recruitment', label: 'Job Openings & Hiring', icon: Briefcase },
          { key: 'training', label: 'Trainings & Courses', icon: GraduationCap },
          { key: 'analytics', label: 'Staff Reports & Summary', icon: BarChart3 }
        ];
    }
  }, [persona, pendingLeavesCount, pendingExpensesCount]);

  // Guard: if current tab is not allowed for persona, switch to first allowed tab
  useEffect(() => {
    const isActualAdmin = isSuperAdmin(roles) || currentUser?.username === 'khizra';
    if (!isActualAdmin && persona !== 'SUPERADMIN') {
      const allowedKeys = currentTabs.map(t => t.key);
      if (!allowedKeys.includes(activeTab)) {
        const fallback = allowedKeys[0] || 'ess';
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
            {activeTab === 'ess' && (persona === 'EMPLOYEE' ? 'Welcome Back, Tariq Khan' : 'Staff Self-Service')}
            {activeTab === 'directory' && 'Staff Directory & Team Tree'}
            {activeTab === 'attendance' && 'Daily Attendance & Shifts'}
            {activeTab === 'leaves' && 'Leave Requests & Balances'}
            {activeTab === 'payroll' && 'Salary & Monthly Payslips'}
            {activeTab === 'taxation' && 'Taxes & Health Insurance'}
            {activeTab === 'expenses' && 'Expense Claims & Travel'}
            {activeTab === 'performance' && 'Performance Reviews & Goals'}
            {activeTab === 'recruitment' && 'Job Openings & Hiring'}
            {activeTab === 'training' && 'Trainings & Courses'}
            {activeTab === 'analytics' && 'Staff Reports & Summary'}
          </h2>
          <p>
            {activeTab === 'ess' && 'View your leave days, download salary letters, and request HR support.'}
            {activeTab === 'directory' && 'List of all staff members, department contacts, and reporting lines.'}
            {activeTab === 'attendance' && 'Record your daily check-in, review work hours, and see public holidays.'}
            {activeTab === 'leaves' && 'Check remaining leave days, apply for time off, and view approvals.'}
            {activeTab === 'payroll' && 'Download monthly salary slips and check earnings or provident fund.'}
            {activeTab === 'taxation' && 'Tax brackets, tax relief receipts, and family medical insurance coverage.'}
            {activeTab === 'expenses' && 'Claim work-related petrol, travel, or meal expenses with receipt bills.'}
            {activeTab === 'performance' && 'Track yearly goals, work achievements, and annual appraisal feedback.'}
            {activeTab === 'recruitment' && 'View open company vacancies and track applicant interview stages.'}
            {activeTab === 'training' && 'Skill improvement workshops and professional development courses.'}
            {activeTab === 'analytics' && 'Overview of total staff, on-time attendance, and monthly salary budget.'}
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

      {/* TAB CONTENTS */}

      {/* 1. Employee Self-Service (ESS) */}
      {activeTab === 'ess' && (
        <EmployeeSelfServiceTab
          tickets={tickets}
          currentRole={persona}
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
          currentUserId="emp-001"
        />
      )}

      {/* 3. Time, Attendance & Rostering */}
      {activeTab === 'attendance' && (
        <AttendanceRosterTab
          records={attendance}
          currentRole={persona}
          onRefresh={loadData}
          notify={notify}
          currentUserId="emp-001"
        />
      )}

      {/* 4. Leave & Absence Management */}
      {activeTab === 'leaves' && (
        <LeaveManagementTab
          leaves={leaves}
          currentRole={persona}
          onRefresh={loadData}
          notify={notify}
          currentUserId="emp-001"
        />
      )}

      {/* 5. Payroll & Compensation Engine */}
      {activeTab === 'payroll' && (
        <PayrollCompensationTab
          slips={slips}
          currentRole={persona}
          onRefresh={loadData}
          notify={notify}
          currentUserId="emp-001"
        />
      )}

      {/* 6. Taxation & Benefits */}
      {activeTab === 'taxation' && (
        <TaxationBenefitsTab
          currentRole={persona}
          notify={notify}
          currentUserId="emp-001"
        />
      )}

      {/* 7. Expense Reimbursements & Travel Desk */}
      {activeTab === 'expenses' && (
        <ExpenseTravelTab
          expenses={expenses}
          currentRole={persona}
          onRefresh={loadData}
          notify={notify}
          currentUserId="emp-001"
        />
      )}

      {/* 8. Performance Management (PMS & OKRs) */}
      {activeTab === 'performance' && (
        <PerformanceManagementTab
          appraisals={appraisals}
          currentRole={persona}
          onRefresh={loadData}
          notify={notify}
          currentUserId="emp-001"
        />
      )}

      {/* 9. Recruitment & Talent Acquisition (Mini-ATS) */}
      {activeTab === 'recruitment' && (
        <RecruitmentAtsTab
          jobs={jobs}
          candidates={candidates}
          currentRole={persona}
          onRefresh={loadData}
          notify={notify}
        />
      )}

      {/* 10. Training & Skills Development */}
      {activeTab === 'training' && (
        <TrainingSkillsTab
          trainings={trainings}
          currentRole={persona}
          notify={notify}
          currentUserId="emp-001"
        />
      )}

      {/* 11. HR Governance & Analytics */}
      {activeTab === 'analytics' && (
        <HrAnalyticsTab
          employees={employees}
          slips={slips}
          notify={notify}
        />
      )}
    </div>
  );
};
