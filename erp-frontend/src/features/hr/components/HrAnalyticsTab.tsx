import React from 'react';
import {
  TrendingUp,
  Users,
  PieChart,
  BarChart3,
  Calendar,
  ShieldCheck,
  UserCheck,
  DollarSign,
  AlertTriangle,
  Download,
  Printer
} from 'lucide-react';
import { Employee, SalarySlip } from '../hrService';
import { exportToExcel, openPrintPdfWindow } from '../exportUtils';

interface Props {
  employees: Employee[];
  slips: SalarySlip[];
  notify: (msg: string) => void;
}

export const HrAnalyticsTab: React.FC<Props> = ({ employees, slips, notify }) => {
  const totalHeadcount = employees.length + 38; // Plant staff simulation (46 total)
  const activeHeadcount = totalHeadcount - 1;
  const femaleRatio = 26; // 26%
  const maleRatio = 74; // 74%
  const avgTenureYears = 4.2;
  const monthlyAttrition = 2.1; // 2.1%

  const deptDistribution = [
    { name: 'Manufacturing & Plant Ops', count: 24, percent: 52, color: '#123f91' },
    { name: 'Finance & Treasury', count: 6, percent: 13, color: '#059669' },
    { name: 'Buying & Procurement', count: 5, percent: 11, color: '#b45309' },
    { name: 'Administration & Facility', count: 6, percent: 13, color: '#6366f1' },
    { name: 'HR Operations & Safety', count: 5, percent: 11, color: '#e11d48' }
  ];

  const auditEvents = [
    { date: '17 Nov 2026 09:15 AM', user: 'Syed Ali Shah', action: 'New Staff Profile Created', target: 'ARG-EMP-0102 (Zainab Asif)', location: 'Lahore HQ' },
    { date: '16 Nov 2026 04:30 PM', user: 'Farhan Zaidi', action: 'Monthly Salaries Approved', target: 'October 2026 Payroll', location: 'Finance Desk' },
    { date: '15 Nov 2026 11:20 AM', user: 'Muhammad Usman', action: 'Leave Request Approved', target: 'Tariq Khan (3 Days Annual)', location: 'Manufacturing' },
    { date: '12 Nov 2026 02:45 PM', user: 'Amina Sheikh', action: 'New Job Vacancy Posted', target: 'Chemical Processing Engineer', location: 'HR Operations' }
  ];

  const exportAnalyticsExcel = () => {
    const data = deptDistribution.map(d => ({
      'Department Name': d.name,
      'Allocated Headcount': d.count,
      'Staff Percentage (%)': d.percent,
    }));
    exportToExcel(data, 'hr_analytics_headcount.xlsx', 'Headcount_Analytics');
    notify('HR analytics data downloaded as Excel (.xlsx)');
  };

  const exportAnalyticsPdf = () => {
    openPrintPdfWindow({
      title: 'HR Operations & Departmental Analytics Report',
      subtitle: 'Workforce distribution, retention metrics, and organizational headcount allocation',
      columns: [
        { header: 'Department Name', key: 'name' },
        { header: 'Allocated Headcount', key: 'count', align: 'right' },
        { header: 'Staff Share (%)', key: 'percentFormatted', align: 'right' },
      ],
      rows: deptDistribution.map(d => ({
        ...d,
        percentFormatted: `${d.percent}%`,
      })),
      summaryNotes: [
        `Total Company Headcount: ${totalHeadcount} Staff Members`,
        `Staff Retention Rate: 97.9% | Average Tenure: ${avgTenureYears} Years`,
        `Gender Diversity: ${maleRatio}% Men | ${femaleRatio}% Women`,
      ],
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
        <button
          type="button"
          className="button secondary"
          onClick={exportAnalyticsExcel}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '6px 12px', fontSize: '12px' }}
        >
          <Download size={13} /> Download Excel
        </button>
        <button
          type="button"
          className="button secondary"
          onClick={exportAnalyticsPdf}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '6px 12px', fontSize: '12px' }}
        >
          <Printer size={13} /> Download PDF
        </button>
      </div>
      {/* EXECUTIVE KPI CARDS */}
      <div className="hrKpiGrid">
        <div className="hrKpiCard kpiBlue">
          <span className="hrKpiLabel">Total Company Staff</span>
          <span className="hrKpiValue">{totalHeadcount} Staff Members</span>
          <span className="hrKpiSub">Lahore Head Office &bull; Karachi Regional</span>
        </div>
        <div className="hrKpiCard kpiGreen">
          <span className="hrKpiLabel">Staff Retention Rate</span>
          <span className="hrKpiValue">97.9%</span>
          <span className="hrKpiSub">Staff staying with the company</span>
        </div>
        <div className="hrKpiCard kpiAmber">
          <span className="hrKpiLabel">Average Staff Tenure</span>
          <span className="hrKpiValue">{avgTenureYears} Years</span>
          <span className="hrKpiSub">Average years worked at ARG</span>
        </div>
        <div className="hrKpiCard kpiPurple">
          <span className="hrKpiLabel">Staff Ratio</span>
          <span className="hrKpiValue">{maleRatio}% Men &bull; {femaleRatio}% Women</span>
          <span className="hrKpiSub">Factory plant & office team</span>
        </div>
      </div>

      {/* CHARTS ROW */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '18px' }}>
        {/* DEPARTMENTAL HEADCOUNT BREAKDOWN */}
        <div className="hrSectionCard">
          <div className="hrSectionHead">
            <div>
              <h3>Departmental Headcount & Staffing Ratio</h3>
              <p>Workforce allocation across ARG Textiles plant divisions.</p>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {deptDistribution.map(d => (
              <div key={d.name} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}>
                  <span style={{ fontWeight: 600, color: '#152b43' }}>{d.name}</span>
                  <span style={{ color: '#64748b' }}>
                    <b>{d.count} Staff</b> ({d.percent}%)
                  </span>
                </div>
                <div style={{ width: '100%', height: '8px', background: '#e2e8f0', borderRadius: '4px', overflow: 'hidden' }}>
                  <div style={{ width: `${d.percent}%`, height: '100%', background: d.color, borderRadius: '4px' }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* MONTHLY PAYROLL BUDGET VS ACTUAL SPEND */}
        <div className="hrSectionCard">
          <div className="hrSectionHead">
            <div>
              <h3>Department Monthly Payroll Cost Allocation</h3>
              <p>Budgeted vs Actual payroll disbursement (PKR Millions).</p>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {[
              { dept: 'Manufacturing & Spinning', budget: 9.8, actual: 9.4, color: '#123f91' },
              { dept: 'Finance & Accounts', budget: 2.8, actual: 2.6, color: '#059669' },
              { dept: 'Buying & Procurement', budget: 2.2, actual: 2.1, color: '#b45309' },
              { dept: 'Administration & Security', budget: 2.4, actual: 2.3, color: '#6366f1' },
              { dept: 'HR & HSE Operations', budget: 1.8, actual: 1.7, color: '#e11d48' }
            ].map(item => (
              <div key={item.dept} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px' }}>
                  <span style={{ fontWeight: 600 }}>{item.dept}</span>
                  <span>
                    Actual: <b>PKR {item.actual}M</b> / Budget: PKR {item.budget}M
                  </span>
                </div>
                <div style={{ width: '100%', height: '8px', background: '#e2e8f0', borderRadius: '4px', overflow: 'hidden' }}>
                  <div style={{ width: `${(item.actual / item.budget) * 100}%`, height: '100%', background: item.color, borderRadius: '4px' }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ATTENDANCE & PUNCTUALITY HEATMAP */}
      <div className="hrSectionCard">
        <div className="hrSectionHead">
          <div>
            <h3>Weekly Attendance Punctuality & Late-Arrival Heatmap</h3>
            <p>Monitored via turnstiles and biometric access gates across plant shifts.</p>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '14px' }}>
          {[
            { day: 'Monday (10 Nov)', onTime: '96%', late: '4%', status: 'Excellent', bg: '#ecfdf5', border: '#a7f3d0', text: '#059669' },
            { day: 'Tuesday (11 Nov)', onTime: '94%', late: '6%', status: 'Normal', bg: '#ecfdf5', border: '#a7f3d0', text: '#059669' },
            { day: 'Wednesday (12 Nov)', onTime: '92%', late: '8%', status: 'Normal', bg: '#fffbeb', border: '#fde68a', text: '#d97706' },
            { day: 'Thursday (13 Nov)', onTime: '95%', late: '5%', status: 'Excellent', bg: '#ecfdf5', border: '#a7f3d0', text: '#059669' },
            { day: 'Friday (14 Nov)', onTime: '91%', late: '9%', status: 'Normal', bg: '#fffbeb', border: '#fde68a', text: '#d97706' }
          ].map(d => (
            <div
              key={d.day}
              style={{
                background: d.bg,
                border: `1px solid ${d.border}`,
                borderRadius: '14px',
                padding: '16px',
                textAlign: 'center',
                boxShadow: '0 2px 8px rgba(0,0,0,0.02)',
                display: 'flex',
                flexDirection: 'column',
                gap: '4px'
              }}
            >
              <strong style={{ fontSize: '13px', display: 'block', color: '#0f172a', fontWeight: 700 }}>{d.day}</strong>
              <span style={{ fontSize: '24px', fontWeight: 800, color: d.text, display: 'block', margin: '4px 0' }}>
                {d.onTime}
              </span>
              <small style={{ color: '#64748b', fontSize: '11px', fontWeight: 500 }}>On-Time (Late: {d.late})</small>
            </div>
          ))}
        </div>
      </div>

      {/* RECENT HR ACTIVITY */}
      <div className="hrSectionCard">
        <div className="hrSectionHead">
          <div>
            <h3>Recent HR & Staff Activity</h3>
            <p>Recent management approvals, staff updates, and salary authorizations.</p>
          </div>
        </div>

        <div className="hrTableContainer">
          <table className="hrTable">
            <thead>
              <tr>
                <th style={{ minWidth: '150px' }}>Date & Time</th>
                <th style={{ minWidth: '140px' }}>Manager / User</th>
                <th style={{ minWidth: '180px' }}>Activity</th>
                <th style={{ minWidth: '220px' }}>Details</th>
                <th style={{ minWidth: '130px' }}>Department / Office</th>
              </tr>
            </thead>
            <tbody>
              {auditEvents.map((evt, idx) => (
                <tr key={idx}>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <small style={{ color: '#64748b' }}>{evt.date}</small>
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <strong>{evt.user}</strong>
                  </td>
                  <td>
                    <span className="hrBadge info">{evt.action}</span>
                  </td>
                  <td style={{ minWidth: '220px', maxWidth: '340px', whiteSpace: 'normal', wordBreak: 'break-word' }}>
                    {evt.target}
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <span style={{ fontSize: '12px', color: '#475569' }}>
                      {evt.location}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
