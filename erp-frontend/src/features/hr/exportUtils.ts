import * as XLSX from 'xlsx';
import { AttendanceRecord, Employee, LeaveRecord, SalarySlip } from './hrService';
import { OFFICIAL_COMPANY_NAME, openOfficialHtmlPrintWindow } from '../../components/OfficialLetterhead';

/**
 * Universal helper to export an array of row objects to an Excel (.xlsx) file.
 */
export function exportToExcel(data: Record<string, any>[], fileName: string, sheetName: string = 'Sheet1') {
  if (!data || data.length === 0) {
    alert('No data available to export.');
    return;
  }
  const worksheet = XLSX.utils.json_to_sheet(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
  const safeName = fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`;
  XLSX.writeFile(workbook, safeName);
}

/**
 * Universal helper to open a formal, printable PDF document dialog.
 */
export function openPrintPdfWindow(options: {
  title: string;
  subtitle?: string;
  columns: { header: string; key: string; align?: 'left' | 'right' | 'center' }[];
  rows: Record<string, any>[];
  summaryNotes?: string[];
}) {
  const { title, subtitle, columns, rows, summaryNotes } = options;

  const generatedDate = new Date().toLocaleDateString('en-PK', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const generatedTime = new Date().toLocaleTimeString('en-PK', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const tableHeaderHtml = columns
    .map(c => `<th style="text-align:${c.align || 'left'};">${c.header}</th>`)
    .join('');

  const tableRowsHtml = rows
    .map((r, idx) => {
      const bg = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
      const cells = columns
        .map(c => `<td style="text-align:${c.align || 'left'};">${r[c.key] ?? '—'}</td>`)
        .join('');
      return `<tr style="background:${bg};">${cells}</tr>`;
    })
    .join('');

  const summaryHtml = summaryNotes && summaryNotes.length > 0
    ? `<div class="summary-box">
        <strong>Summary & Notes:</strong>
        <ul>${summaryNotes.map(n => `<li>${n}</li>`).join('')}</ul>
       </div>`
    : '';

  const bodyHtml = `
    <table class="hr-export-table">
      <thead>
        <tr>${tableHeaderHtml}</tr>
      </thead>
      <tbody>
        ${tableRowsHtml}
      </tbody>
    </table>
    ${summaryHtml}
    <div class="hr-export-meta-footer">
      <span>${OFFICIAL_COMPANY_NAME} · Human Resources Management System</span>
      <span>Total Records: ${rows.length}</span>
    </div>
  `;

  openOfficialHtmlPrintWindow({
    title: `${title} — ${OFFICIAL_COMPANY_NAME}`,
    documentHeading: title,
    documentSubtitle: subtitle,
    documentMetaLines: [
      `Generated: ${generatedDate} ${generatedTime}`,
      'Official Company System Record',
      'Confidential · Internal Use Only',
    ],
    bodyHtml,
    landscape: true,
    extraCss: `
      .hr-export-table {
        width: 100%;
        border-collapse: collapse;
        margin-top: 6px;
        font-size: 10.5px;
      }
      .hr-export-table th {
        background: #1b5fb2;
        color: #ffffff;
        font-weight: 600;
        padding: 7px 8px;
        border: 1px solid #1b5fb2;
        white-space: nowrap;
      }
      .hr-export-table td {
        padding: 6px 8px;
        border: 1px solid #e2e8f0;
      }
      .summary-box {
        margin-top: 14px;
        padding: 8px 12px;
        background: #f8fafc;
        border: 1px solid #cbd5e1;
        border-radius: 6px;
        font-size: 10.5px;
        color: #334155;
      }
      .summary-box ul {
        margin: 4px 0 0 16px;
        padding: 0;
      }
      .hr-export-meta-footer {
        margin-top: 16px;
        padding-top: 8px;
        border-top: 1px dashed #cbd5e1;
        display: flex;
        justify-content: space-between;
        font-size: 9.5px;
        color: #64748b;
      }
    `,
  });
}

/**
 * Export Attendance Records to Excel (.xlsx)
 */
export function exportAttendanceToExcel(records: AttendanceRecord[], fileName = 'attendance_sheet.xlsx') {
  const rows = records.map(r => ({
    'Date': r.date,
    'Employee Code': r.employeeCode,
    'Staff Name': r.employeeName,
    'Department': r.department,
    'Shift': r.shift,
    'Check In': r.checkIn,
    'Check Out': r.checkOut,
    'Working Hours': r.workingHours,
    'Late Minutes': r.lateMinutes,
    'Overtime Hours': r.overtimeHours,
    'Status': r.status,
    'Location': r.location,
  }));
  exportToExcel(rows, fileName, 'Attendance');
}

/**
 * Export Attendance Records to PDF / Print Sheet
 */
export function exportAttendanceToPdf(records: AttendanceRecord[], subtitle = 'Daily Attendance Log & Shift Register') {
  openPrintPdfWindow({
    title: 'Attendance Sheet & Biometric Punch Log',
    subtitle,
    columns: [
      { header: 'Date', key: 'date' },
      { header: 'Emp Code', key: 'employeeCode' },
      { header: 'Staff Name', key: 'employeeName' },
      { header: 'Department', key: 'department' },
      { header: 'Shift', key: 'shift' },
      { header: 'Check In', key: 'checkIn', align: 'center' },
      { header: 'Check Out', key: 'checkOut', align: 'center' },
      { header: 'Hours', key: 'workingHours', align: 'right' },
      { header: 'Late (min)', key: 'lateMinutes', align: 'right' },
      { header: 'Status', key: 'status', align: 'center' },
      { header: 'Location', key: 'location' },
    ],
    rows: records,
    summaryNotes: [
      `Total Logged Punches: ${records.length}`,
      `Present: ${records.filter(r => r.status === 'Present').length} | Late: ${records.filter(r => r.status === 'Late').length} | Absent/On Leave: ${records.filter(r => r.status === 'Absent' || r.status === 'On Leave').length}`,
    ],
  });
}

/**
 * Export Payroll Register / Salary Slips to Excel (.xlsx)
 */
export function exportPayrollToExcel(slips: SalarySlip[], fileName = 'payroll_sheet.xlsx') {
  const rows = slips.map(s => ({
    'Slip No': s.slipNo,
    'Month': s.month,
    'Year': s.year,
    'Employee Code': s.employeeCode,
    'Employee Name': s.employeeName,
    'Department': s.department,
    'Designation': s.designation,
    'Gross Pay (PKR)': s.grossPay,
    'Basic Salary': s.earnings.basic,
    'House Rent': s.earnings.hra,
    'Medical Allowance': s.earnings.medical,
    'Conveyance Allowance': s.earnings.conveyance,
    'Income Tax (PKR)': s.deductions.incomeTax,
    'Provident Fund (PKR)': s.deductions.providentFund,
    'Total Deductions (PKR)': s.totalDeductions,
    'Net Payable (PKR)': s.netSalary,
    'Status': s.status,
    'Bank': s.bankName,
    'Account / IBAN': s.accountNo,
  }));
  exportToExcel(rows, fileName, 'Payroll_Register');
}

/**
 * Export Payroll Register / Salary Slips to PDF
 */
export function exportPayrollToPdf(slips: SalarySlip[], subtitle = 'Official Monthly Payroll Compensation Register') {
  const totalGross = slips.reduce((sum, s) => sum + s.grossPay, 0);
  const totalNet = slips.reduce((sum, s) => sum + s.netSalary, 0);
  const totalTax = slips.reduce((sum, s) => sum + s.deductions.incomeTax, 0);

  openPrintPdfWindow({
    title: 'Monthly Salary Register & Payroll Disbursement Sheet',
    subtitle,
    columns: [
      { header: 'Slip No', key: 'slipNo' },
      { header: 'Emp Code', key: 'employeeCode' },
      { header: 'Staff Name', key: 'employeeName' },
      { header: 'Department', key: 'department' },
      { header: 'Period', key: 'period' },
      { header: 'Gross Pay (PKR)', key: 'grossFormatted', align: 'right' },
      { header: 'Tax Ded (PKR)', key: 'taxFormatted', align: 'right' },
      { header: 'Net Salary (PKR)', key: 'netFormatted', align: 'right' },
      { header: 'Status', key: 'status', align: 'center' },
    ],
    rows: slips.map(s => ({
      ...s,
      period: `${s.month} ${s.year}`,
      grossFormatted: s.grossPay.toLocaleString(),
      taxFormatted: s.deductions.incomeTax.toLocaleString(),
      netFormatted: s.netSalary.toLocaleString(),
    })),
    summaryNotes: [
      `Total Employees in Register: ${slips.length}`,
      `Total Gross Pay: PKR ${totalGross.toLocaleString()}`,
      `Total Tax Deducted at Source: PKR ${totalTax.toLocaleString()}`,
      `Total Net Salary Disbursed: PKR ${totalNet.toLocaleString()}`,
    ],
  });
}

/**
 * Download formal individual Salary Slip PDF
 */
export function exportIndividualPayslipPdf(slip: SalarySlip) {
  const generatedDate = new Date().toLocaleDateString('en-PK', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const bodyHtml = `
    <div class="grid-info">
      <div><dt>Employee Name:</dt><dd>${slip.employeeName}</dd></div>
      <div><dt>Department:</dt><dd>${slip.department}</dd></div>
      <div><dt>Employee Code:</dt><dd>${slip.employeeCode}</dd></div>
      <div><dt>Designation:</dt><dd>${slip.designation}</dd></div>
      <div><dt>Payment Status:</dt><dd>${slip.status}</dd></div>
      <div><dt>Issue Date:</dt><dd>${generatedDate}</dd></div>
    </div>

    <div class="table-section">
      <div>
        <h4 style="margin:0 0 6px;color:#1e293b;font-size:11.5px;">EARNINGS BREAKDOWN</h4>
        <table class="slip-table">
          <thead>
            <tr><th>Component</th><th style="text-align:right;">Amount (PKR)</th></tr>
          </thead>
          <tbody>
            <tr><td>Basic Salary</td><td style="text-align:right;">${slip.earnings.basic.toLocaleString()}</td></tr>
            <tr><td>House Rent Allowance (HRA)</td><td style="text-align:right;">${slip.earnings.hra.toLocaleString()}</td></tr>
            <tr><td>Medical Allowance</td><td style="text-align:right;">${slip.earnings.medical.toLocaleString()}</td></tr>
            <tr><td>Conveyance Allowance</td><td style="text-align:right;">${slip.earnings.conveyance.toLocaleString()}</td></tr>
            <tr class="total-row"><td>Gross Pay</td><td style="text-align:right;">${slip.grossPay.toLocaleString()}</td></tr>
          </tbody>
        </table>
      </div>

      <div>
        <h4 style="margin:0 0 6px;color:#1e293b;font-size:11.5px;">DEDUCTIONS BREAKDOWN</h4>
        <table class="slip-table">
          <thead>
            <tr><th>Deduction Item</th><th style="text-align:right;">Amount (PKR)</th></tr>
          </thead>
          <tbody>
            <tr><td>Income Tax (FBR Withholding)</td><td style="text-align:right;">${slip.deductions.incomeTax.toLocaleString()}</td></tr>
            <tr><td>Provident Fund (Employee 8.33%)</td><td style="text-align:right;">${slip.deductions.providentFund.toLocaleString()}</td></tr>
            <tr><td>EOBI / Social Security</td><td style="text-align:right;">${(slip.deductions.eobi || 0).toLocaleString()}</td></tr>
            <tr><td>Other Deductions / Advances</td><td style="text-align:right;">${(slip.deductions.advanceLoan || 0).toLocaleString()}</td></tr>
            <tr class="total-row"><td>Total Deductions</td><td style="text-align:right;">${slip.totalDeductions.toLocaleString()}</td></tr>
          </tbody>
        </table>
      </div>
    </div>

    <div class="net-box">
      <span>NET SALARY PAYABLE (DIRECT BANK TRANSFER)</span>
      <strong>PKR ${slip.netSalary.toLocaleString()}</strong>
    </div>

    <div class="signatures">
      <div>Prepared &amp; Verified by: HR Operations</div>
      <div>Approved by: Chief Financial Officer (CFO)</div>
    </div>
  `;

  openOfficialHtmlPrintWindow({
    title: `Payslip_${slip.slipNo}_${slip.employeeName} | ${OFFICIAL_COMPANY_NAME}`,
    documentHeading: `PAYSLIP FOR ${slip.month.toUpperCase()} ${slip.year}`,
    documentSubtitle: 'Official Monthly Compensation Statement',
    documentMetaLines: [
      `<strong>Slip #:</strong> ${slip.slipNo}`,
      `<strong>Issue Date:</strong> ${generatedDate}`,
    ],
    bodyHtml,
    extraCss: `
      .grid-info {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px 16px;
        background: #f8fafc;
        padding: 12px 14px;
        border: 1px solid #cbd5e1;
        border-radius: 6px;
        margin-bottom: 16px;
        font-size: 11px;
      }
      .grid-info div { display: flex; justify-content: space-between; padding: 2px 0; }
      .grid-info dt { color: #64748b; font-weight: 500; }
      .grid-info dd { margin: 0; font-weight: 600; color: #1e293b; }
      .table-section {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 16px;
        margin-bottom: 16px;
      }
      .slip-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 11px;
      }
      .slip-table th {
        background: #1b5fb2;
        color: #ffffff;
        padding: 7px 10px;
        text-align: left;
      }
      .slip-table td {
        padding: 6px 10px;
        border-bottom: 1px solid #e2e8f0;
      }
      .total-row {
        font-weight: 700;
        background: #f8fafc;
        border-top: 1px solid #cbd5e1;
      }
      .net-box {
        background: #f0fdf4;
        border: 1px solid #bbf7d0;
        border-radius: 6px;
        padding: 12px 16px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 24px;
      }
      .net-box span { font-size: 12px; color: #166534; font-weight: 600; }
      .net-box strong { font-size: 18px; color: #15803d; }
      .signatures {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 40px;
        margin-top: 28px;
        text-align: center;
        font-size: 11px;
        color: #475569;
      }
      .signatures div { border-top: 1px solid #94a3b8; padding-top: 6px; margin-top: 28px; }
    `,
  });
}

/**
 * Export Employee Directory to Excel (.xlsx)
 */
export function exportEmployeesToExcel(employees: Employee[], fileName = 'employee_directory.xlsx') {
  const rows = employees.map(e => ({
    'Employee Code': e.code,
    'Full Name': e.name,
    'Department': e.department,
    'Designation': e.designation,
    'Official Email': e.email,
    'Phone': e.phone,
    'Joining Date': e.joiningDate,
    'Employment Type': e.employmentType,
    'Status': e.status,
    'Location': e.location,
    'Reports To': e.reportsTo,
    'Base Salary (PKR)': e.baseSalary,
    'CNIC': e.cnic,
    'Bank Name': e.bankName,
    'IBAN': e.iban,
  }));
  exportToExcel(rows, fileName, 'Employee_Directory');
}

/**
 * Export Employee Directory to PDF
 */
export function exportEmployeesToPdf(employees: Employee[], subtitle = 'Official Employee Staff Directory & Roster') {
  openPrintPdfWindow({
    title: 'Staff Directory & Employee Register',
    subtitle,
    columns: [
      { header: 'Code', key: 'code' },
      { header: 'Full Name', key: 'name' },
      { header: 'Department', key: 'department' },
      { header: 'Designation', key: 'designation' },
      { header: 'Official Email', key: 'email' },
      { header: 'Phone', key: 'phone' },
      { header: 'Joining Date', key: 'joiningDate' },
      { header: 'Type', key: 'employmentType' },
      { header: 'Status', key: 'status', align: 'center' },
      { header: 'Location', key: 'location' },
    ],
    rows: employees,
    summaryNotes: [
      `Total Headcount: ${employees.length} Staff Members`,
      `Active: ${employees.filter(e => e.status === 'Active').length} | Probation: ${employees.filter(e => e.status === 'Probation').length}`,
    ],
  });
}

/**
 * Export Leave History to Excel (.xlsx)
 */
export function exportLeavesToExcel(leaves: LeaveRecord[], fileName = 'leave_records.xlsx') {
  const rows = leaves.map(l => ({
    'Applied On': l.appliedOn,
    'Employee Name': l.employeeName,
    'Department': l.department,
    'Leave Type': l.leaveType,
    'Start Date': l.startDate,
    'End Date': l.endDate,
    'Total Days': l.totalDays,
    'Reason': l.reason,
    'Approved By': l.approvedBy || 'Pending HR',
    'Status': l.status,
  }));
  exportToExcel(rows, fileName, 'Leaves');
}

/**
 * Export Leave History to PDF
 */
export function exportLeavesToPdf(leaves: LeaveRecord[], subtitle = 'Official Leave Applications & Absences Ledger') {
  openPrintPdfWindow({
    title: 'Employee Leave Applications & Ledger',
    subtitle,
    columns: [
      { header: 'Applied On', key: 'appliedOn' },
      { header: 'Staff Name', key: 'employeeName' },
      { header: 'Department', key: 'department' },
      { header: 'Leave Type', key: 'leaveType' },
      { header: 'From Date', key: 'startDate' },
      { header: 'To Date', key: 'endDate' },
      { header: 'Days', key: 'totalDays', align: 'right' },
      { header: 'Reason', key: 'reason' },
      { header: 'Reviewer', key: 'approvedBy' },
      { header: 'Status', key: 'status', align: 'center' },
    ],
    rows: leaves.map(l => ({
      ...l,
      approvedBy: l.approvedBy || 'Pending HR',
    })),
    summaryNotes: [
      `Total Leave Applications: ${leaves.length}`,
      `Approved: ${leaves.filter(l => l.status === 'Approved').length} | Pending HR: ${leaves.filter(l => l.status === 'Pending Approval').length} | Rejected: ${leaves.filter(l => l.status === 'Rejected').length}`,
    ],
  });
}
