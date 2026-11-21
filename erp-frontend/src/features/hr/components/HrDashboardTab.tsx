import React, { useMemo } from 'react';
import {
  Activity,
  ArrowUpRight,
  CalendarDays,
  CircleDollarSign,
  Clock3,
  FileText,
  MessageSquareText,
  Users,
  Download,
  Printer,
} from 'lucide-react';
import {
  AttendanceRecord,
  BusinessTravel,
  Employee,
  ExpenseClaim,
  HrHelpdeskTicket,
  LeaveRecord,
  SalarySlip,
} from '../hrService';
import { exportToExcel, openPrintPdfWindow } from '../exportUtils';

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
}

const karachiToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date());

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
}) => {
  const isEmployee = currentRole === 'EMPLOYEE';
  const today = karachiToday();

  const employeeAttendance = attendance.filter(row => row.employeeId === currentUserId);
  const employeeLeaves = leaves.filter(row => row.employeeId === currentUserId);
  const employeeTickets = tickets.filter(row => row.employeeId === currentUserId);
  const employeeExpenses = expenses.filter(row => row.employeeId === currentUserId);

  const todayAttendance = isEmployee
    ? employeeAttendance.find(row => row.date === today)
    : attendance.find(row => row.date === today);

  const myOpenTickets = employeeTickets.filter(ticket => ticket.status !== 'Resolved' && ticket.status !== 'Closed');
  const myPendingLeaves = employeeLeaves.filter(leave => leave.status === 'Pending Approval');
  const myPendingExpenses = employeeExpenses.filter(expense => expense.status === 'Submitted');

  const openTickets = tickets.filter(ticket => ticket.status !== 'Resolved' && ticket.status !== 'Closed');
  const pendingLeaves = leaves.filter(leave => leave.status === 'Pending Approval');
  const pendingExpenses = expenses.filter(expense => expense.status === 'Submitted');
  const pendingTravel = travels.filter(travel => travel.status === 'Pending Approval');
  const currentMonthSlip = slips
    .filter(slip => isEmployee ? slip.employeeId === currentUserId : true)
    .sort((a, b) => b.year - a.year || b.month.localeCompare(a.month))[0];

  const staffRows = useMemo(() => {
    const people = new Map<string, {
      id: string; name: string; department: string; attendance: string; leaveCount: number; queryCount: number; expenseCount: number;
    }>();
    const addPerson = (id: string, name: string, department: string) => {
      if (!people.has(id)) people.set(id, { id, name, department, attendance: '—', leaveCount: 0, queryCount: 0, expenseCount: 0 });
    };
    employees.forEach(employee => addPerson(employee.id, employee.name, employee.department));
    attendance.forEach(row => {
      addPerson(row.employeeId, row.employeeName, row.department);
      const person = people.get(row.employeeId)!;
      if (row.date === today) person.attendance = row.checkOut === '--:--' ? `Checked in ${row.checkIn}` : 'Complete';
    });
    leaves.forEach(row => {
      addPerson(row.employeeId, row.employeeName, row.department);
      if (row.status === 'Pending Approval') people.get(row.employeeId)!.leaveCount += 1;
    });
    tickets.forEach(row => {
      addPerson(row.employeeId, row.employeeName, row.department);
      if (row.status !== 'Resolved' && row.status !== 'Closed') people.get(row.employeeId)!.queryCount += 1;
    });
    expenses.forEach(row => {
      addPerson(row.employeeId, row.employeeName, row.department);
      if (row.status === 'Submitted') people.get(row.employeeId)!.expenseCount += 1;
    });
    return [...people.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [employees, attendance, leaves, tickets, expenses, today]);

  const metrics = isEmployee
    ? [
        { label: 'Attendance today', value: todayAttendance ? todayAttendance.checkOut === '--:--' ? 'Checked in' : 'Complete' : 'Not checked in', detail: todayAttendance ? `${todayAttendance.checkIn}${todayAttendance.checkOut === '--:--' ? '' : ` – ${todayAttendance.checkOut}`}` : 'Use the attendance page to check in', icon: Clock3, tone: 'blue' },
        { label: 'Leave requests', value: String(myPendingLeaves.length), detail: myPendingLeaves.length ? 'Waiting for HR review' : 'No requests waiting', icon: CalendarDays, tone: 'amber' },
        { label: 'Open HR requests', value: String(myOpenTickets.length), detail: myOpenTickets[0]?.subject || 'Your HR requests will appear here', icon: MessageSquareText, tone: 'violet' },
        { label: 'Expenses in review', value: String(myPendingExpenses.length), detail: 'Submitted expense claims', icon: CircleDollarSign, tone: 'green' },
      ]
    : [
        { label: 'Staff members', value: String(staffRows.length), detail: 'Profiles and employees with activity', icon: Users, tone: 'blue' },
        { label: 'Checked in today', value: String(attendance.filter(row => row.date === today).length), detail: `${attendance.filter(row => row.date === today && row.status === 'Late').length} late arrivals`, icon: Clock3, tone: 'green' },
        { label: 'Leave requests', value: String(pendingLeaves.length), detail: 'Waiting for HR review', icon: CalendarDays, tone: 'amber' },
        { label: 'Open HR requests', value: String(openTickets.length), detail: 'Employee queries awaiting action', icon: MessageSquareText, tone: 'violet' },
        { label: 'Expense claims', value: String(pendingExpenses.length), detail: `${pendingTravel.length} travel requests awaiting review`, icon: CircleDollarSign, tone: 'rose' },
      ];

  return (
    <div className="hrUnifiedDashboard">
      <section className="hrDashboardHero">
        <div>
          <span className="hrDashboardEyebrow">{isEmployee ? 'MY WORKSPACE' : 'PEOPLE OPERATIONS'}</span>
          <h3>{isEmployee ? `Good to see you, ${currentUserName}` : 'Workforce overview'}</h3>
          <p>{isEmployee ? 'Your attendance, requests, and key work information in one place.' : 'A current view of employee activity and requests that need attention.'}</p>
        </div>
        <div className="hrDashboardHeroActions">
          {[
            { label: 'Attendance', tab: 'attendance' },
            { label: isEmployee ? 'Apply for leave' : 'Review leaves', tab: 'leaves' },
            { label: isEmployee ? 'Ask HR' : 'HR requests', tab: 'ess' },
          ].map(action => (
            <button type="button" key={action.tab} onClick={() => switchTab(action.tab)}>
              {action.label}<ArrowUpRight size={14} />
            </button>
          ))}
        </div>
      </section>

      <section className="hrDashboardMetrics" aria-label="Key performance indicators">
        {metrics.map(metric => {
          const Icon = metric.icon;
          return (
            <article className={`hrDashboardMetric ${metric.tone}`} key={metric.label}>
              <div className="hrDashboardMetricTop">
                <span>{metric.label}</span>
                <span className="hrDashboardMetricIcon"><Icon size={17} /></span>
              </div>
              <strong>{metric.value}</strong>
              <small>{metric.detail}</small>
            </article>
          );
        })}
      </section>

      {isEmployee ? (
        <div className="hrDashboardLowerGrid">
          <section className="hrDashboardPanel">
            <div className="hrDashboardPanelHead"><div><h4>Recent activity</h4><p>Your latest updates across the staff portal.</p></div><Activity size={18} /></div>
            <div className="hrDashboardActivityList">
              {employeeTickets.slice(0, 3).map(ticket => <div className="hrDashboardActivity" key={`ticket-${ticket.id}`}><MessageSquareText size={16} /><div><strong>{ticket.subject}</strong><span>HR request · {ticket.status}</span></div><button type="button" onClick={() => switchTab('ess')}>View</button></div>)}
              {employeeLeaves.slice(0, 2).map(leave => <div className="hrDashboardActivity" key={`leave-${leave.id}`}><CalendarDays size={16} /><div><strong>{leave.leaveType}</strong><span>{leave.startDate} to {leave.endDate} · {leave.status}</span></div><button type="button" onClick={() => switchTab('leaves')}>View</button></div>)}
              {employeeAttendance.slice(0, 2).map(row => <div className="hrDashboardActivity" key={`attendance-${row.id}`}><Clock3 size={16} /><div><strong>Attendance · {row.date}</strong><span>{row.checkIn}{row.checkOut === '--:--' ? '' : ` – ${row.checkOut}`}</span></div><button type="button" onClick={() => switchTab('attendance')}>View</button></div>)}
              {!employeeTickets.length && !employeeLeaves.length && !employeeAttendance.length && <div className="hrDashboardEmpty"><FileText size={20} /><span>There is no recent activity yet.</span></div>}
            </div>
          </section>
          <section className="hrDashboardPanel hrDashboardPayPanel">
            <div className="hrDashboardPanelHead"><div><h4>Pay information</h4><p>Latest payroll record</p></div><CircleDollarSign size={18} /></div>
            {currentMonthSlip ? <><strong className="hrDashboardPayAmount">PKR {currentMonthSlip.netSalary.toLocaleString()}</strong><span>{currentMonthSlip.month} {currentMonthSlip.year} · {currentMonthSlip.status}</span></> : <div className="hrDashboardEmpty"><span>No payroll record is available for this account.</span></div>}
            <button type="button" className="hrDashboardTextLink" onClick={() => switchTab('payroll')}>View salary details <ArrowUpRight size={14} /></button>
            <div className="hrDashboardPayFoot"><span>{employeeExpenses.filter(item => item.status === 'Submitted').length} expense claims in review</span><span>{employeeTickets.filter(item => item.status !== 'Resolved').length} open HR requests</span></div>
          </section>
        </div>
      ) : (
        <section className="hrDashboardPanel">
          <div className="hrDashboardPanelHead">
            <div>
              <h4>Employee activity</h4>
              <p>Open requests and today’s attendance by employee.</p>
            </div>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <button
                type="button"
                className="button secondary"
                onClick={() => {
                  const rows = staffRows.map(p => ({
                    'Employee': p.name,
                    'Department': p.department || '—',
                    'Attendance Today': p.attendance,
                    'Pending Leaves': p.leaveCount,
                    'Open HR Requests': p.queryCount,
                    'Expense Claims': p.expenseCount,
                  }));
                  exportToExcel(rows, 'employee_activity_sheet.xlsx', 'Employee_Activity');
                }}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '5px 10px', fontSize: '11px' }}
                title="Download Activity Sheet as Excel (.xlsx)"
              >
                <Download size={13} /> Excel
              </button>
              <button
                type="button"
                className="button secondary"
                onClick={() => {
                  openPrintPdfWindow({
                    title: 'Workforce Activity & Open Requests Overview',
                    subtitle: `Daily staff punch attendance status and pending HR requests`,
                    columns: [
                      { header: 'Employee', key: 'name' },
                      { header: 'Department', key: 'department' },
                      { header: 'Attendance Today', key: 'attendance' },
                      { header: 'Pending Leaves', key: 'leaveCount', align: 'center' },
                      { header: 'Open HR Requests', key: 'queryCount', align: 'center' },
                      { header: 'Expense Claims', key: 'expenseCount', align: 'center' },
                    ],
                    rows: staffRows,
                  });
                }}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '5px 10px', fontSize: '11px' }}
                title="Download / Print Activity Sheet as PDF"
              >
                <Printer size={13} /> PDF
              </button>
              <Users size={18} />
            </div>
          </div>
          <div className="hrDashboardTableWrap">
            <table className="hrTable hrDashboardTable">
              <thead><tr><th>Employee</th><th>Department</th><th>Attendance today</th><th>Leave requests</th><th>Open HR requests</th><th>Expense claims</th></tr></thead>
              <tbody>
                {staffRows.map(person => <tr key={person.id}>
                  <td><strong>{person.name}</strong></td><td>{person.department || '—'}</td>
                  <td>{person.attendance}</td>
                  <td><span className="hrDashboardCount">{person.leaveCount}</span></td>
                  <td><span className="hrDashboardCount">{person.queryCount}</span></td>
                  <td><span className="hrDashboardCount">{person.expenseCount}</span></td>
                </tr>)}
                {!staffRows.length && <tr><td colSpan={6} className="hrDashboardNoRows">No employee records are available.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="hrDashboardQuickLinks">
            <button type="button" onClick={() => switchTab('directory')}><Users size={15} /> Employee directory</button>
            <button type="button" onClick={() => switchTab('ess')}><MessageSquareText size={15} /> Helpdesk queue</button>
            <button type="button" onClick={() => switchTab('payroll')}><CircleDollarSign size={15} /> Payroll</button>
          </div>
        </section>
      )}
    </div>
  );
};
