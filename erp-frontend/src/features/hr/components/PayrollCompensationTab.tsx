import React, { useState } from 'react';
import {
  DollarSign,
  Download,
  Printer,
  FileText,
  Play,
  CreditCard,
  Building2,
  Calendar,
  X,
  AlertCircle
} from 'lucide-react';
import { SalarySlip, hrService } from '../hrService';
import { api } from '../../../services/api';
import { exportPayrollToExcel, exportPayrollToPdf, exportIndividualPayslipPdf } from '../exportUtils';

interface Props {
  slips: SalarySlip[];
  currentRole: string;
  onRefresh: () => void;
  notify: (msg: string) => void;
  currentUserId?: string;
}

export const PayrollCompensationTab: React.FC<Props> = ({
  slips,
  currentRole,
  onRefresh,
  notify,
  currentUserId = 'emp-001'
}) => {
  const [selectedSlip, setSelectedSlip] = useState<SalarySlip | null>(null);
  const [monthFilter, setMonthFilter] = useState('October');
  const [showAdvanceModal, setShowAdvanceModal] = useState(false);
  const [advanceAmount, setAdvanceAmount] = useState('50000');
  const [advanceReason, setAdvanceReason] = useState('');
  const [repaymentMonths, setRepaymentMonths] = useState('5');

  const isEmployeeOnly = currentRole === 'EMPLOYEE';
  const isFinanceOrHR =
    currentRole === 'SUPERADMIN' ||
    currentRole === 'ADMIN' ||
    currentRole === 'HR_MANAGER' ||
    currentRole === 'HR_OFFICER' ||
    currentRole === 'FINANCE_HEAD' ||
    currentRole === 'FINANCE' ||
    currentRole === 'CFO' ||
    currentRole === 'CEO';

  const displaySlips = slips.filter(s => {
    if (isEmployeeOnly) {
      return s.employeeId === currentUserId;
    }
    return true;
  });

  const totalPayrollOutflow = displaySlips.reduce((acc, s) => acc + s.netSalary, 0);
  const totalTaxWithheld = displaySlips.reduce((acc, s) => acc + s.deductions.incomeTax, 0);

  const handleRunPayroll = async () => {
    const now = new Date();
    const month = now.toLocaleString('en-US', { month: 'long' });
    const year = now.getFullYear();
    try {
      const nextSlips = hrService.generateMonthlyPayroll(month, year);
      await api('/api/hr/portal-data/payroll', { method: 'PUT', body: JSON.stringify({ payload: nextSlips }) });
      notify(`${month} ${year} payroll batch was saved for HR review.`);
      await onRefresh();
    } catch (error) {
      notify(error instanceof Error ? `Payroll batch could not be saved: ${error.message}` : 'Payroll batch could not be saved');
    }
  };

  const handleAdvanceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!advanceReason.trim()) {
      notify('Please explain why you need the salary advance.');
      return;
    }
    try {
      await api('/api/hr/helpdesk/tickets', {
        method: 'POST',
        body: JSON.stringify({
          category: 'Payroll & Tax',
          subject: `Salary advance request: PKR ${Number(advanceAmount).toLocaleString()}`,
          description: `${advanceReason.trim()}\n\nRequested amount: PKR ${Number(advanceAmount).toLocaleString()}\nRepayment period: ${repaymentMonths} months. Please review this request.`,
          priority: 'Medium',
        }),
      });
      notify('Salary advance request was sent directly to HR for review.');
      setShowAdvanceModal(false);
      setAdvanceReason('');
      await onRefresh();
    } catch (error) {
      notify(error instanceof Error ? `Salary advance request could not be submitted: ${error.message}` : 'Salary advance request could not be submitted');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* PAYROLL KPI STATS */}
      <div className="hrKpiGrid">
        <div className="hrKpiCard kpiBlue">
          <span className="hrKpiLabel">
            {isEmployeeOnly ? 'My Last Net Salary' : 'Monthly Net Payroll Outflow'}
          </span>
          <span className="hrKpiValue">
            PKR {isEmployeeOnly ? '139,653' : totalPayrollOutflow.toLocaleString()}
          </span>
          <span className="hrKpiSub">{monthFilter} 2026 &bull; Direct Bank Transfer</span>
        </div>
        <div className="hrKpiCard kpiGreen">
          <span className="hrKpiLabel">Salary Disbursement Date</span>
          <span className="hrKpiValue">1st of Every Month</span>
          <span className="hrKpiSub">Status: 100% Disbursed</span>
        </div>
        <div className="hrKpiCard kpiAmber">
          <span className="hrKpiLabel">Tax Deducted (Income Tax)</span>
          <span className="hrKpiValue">
            PKR {isEmployeeOnly ? '4,250' : totalTaxWithheld.toLocaleString()}
          </span>
          <span className="hrKpiSub">Government income tax deposited</span>
        </div>
        <div className="hrKpiCard kpiPurple">
          <span className="hrKpiLabel">Provident Fund (PF)</span>
          <span className="hrKpiValue">8.33% Monthly</span>
          <span className="hrKpiSub">Matched 100% by ARG Textiles</span>
        </div>
      </div>

      {/* ACTION BAR */}
      <div className="hrSectionCard" style={{ padding: '16px 20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '16px' }}>Monthly Salary & Payslip Manager</h3>
            <p style={{ margin: '2px 0 0', fontSize: '13px', color: '#64748b' }}>
              Clear breakdown: Basic Pay, House Allowance, Travel Allowance, and Medical Coverage.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              type="button"
              className="button secondary"
              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
              onClick={() => setShowAdvanceModal(true)}
            >
              <CreditCard size={15} /> Apply for Salary Advance
            </button>

            {isFinanceOrHR && (
              <button
                type="button"
                className="button primary"
                style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                onClick={handleRunPayroll}
              >
                <Play size={15} /> Run Monthly Payroll (Batch)
              </button>
            )}
          </div>
        </div>
      </div>

      {/* SALARY SLIPS REGISTER */}
      <div className="hrSectionCard">
        <div className="hrSectionHead" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <h3>{isEmployeeOnly ? 'My Official Monthly Salary Slips' : 'Company Monthly Salary Slips Register'}</h3>
            <p>Click on any slip to view, print, or download the formal salary document.</p>
          </div>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <button
              type="button"
              className="button secondary"
              onClick={() => {
                exportPayrollToExcel(displaySlips);
                notify('Salary sheet downloaded as Excel (.xlsx)');
              }}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '6px 11px', fontSize: '12px' }}
              title="Download Salary Sheet as Excel (.xlsx)"
            >
              <Download size={13} /> Download Excel
            </button>
            <button
              type="button"
              className="button secondary"
              onClick={() => exportPayrollToPdf(displaySlips)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '6px 11px', fontSize: '12px' }}
              title="Download / Print Salary Register (PDF)"
            >
              <Printer size={13} /> Download PDF
            </button>
          </div>
        </div>

        <div className="hrTableContainer">
          <table className="hrTable">
            <thead>
              <tr>
                <th style={{ minWidth: '95px' }}>Slip No</th>
                <th style={{ minWidth: '150px' }}>Employee</th>
                <th style={{ minWidth: '110px' }}>Month & Year</th>
                <th style={{ minWidth: '115px' }}>Gross Pay</th>
                <th style={{ minWidth: '115px' }}>Tax Deduction</th>
                <th style={{ minWidth: '115px' }}>Provident Fund</th>
                <th style={{ minWidth: '120px' }}>Net Payable</th>
                <th style={{ minWidth: '85px' }}>Status</th>
                <th style={{ minWidth: '115px' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {displaySlips.map(s => (
                <tr key={s.id}>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <strong style={{ color: '#123f91' }}>{s.slipNo}</strong>
                  </td>
                  <td>
                    <strong>{s.employeeName}</strong>
                    <br />
                    <small style={{ color: '#64748b' }}>{s.employeeCode} &bull; {s.designation}</small>
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {s.month} {s.year}
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>PKR {s.grossPay.toLocaleString()}</td>
                  <td style={{ color: '#dc2626', whiteSpace: 'nowrap' }}>- PKR {s.deductions.incomeTax.toLocaleString()}</td>
                  <td style={{ color: '#64748b', whiteSpace: 'nowrap' }}>- PKR {s.deductions.providentFund.toLocaleString()}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <strong style={{ color: '#059669', fontSize: '14px' }}>PKR {s.netSalary.toLocaleString()}</strong>
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <span className="hrBadge success">{s.status}</span>
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <button
                      type="button"
                      className="button primary"
                      style={{ padding: '4px 10px', fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: '4px', whiteSpace: 'nowrap' }}
                      onClick={() => setSelectedSlip(s)}
                    >
                      <FileText size={12} /> View Payslip
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL: FORMAL SALARY SLIP VIEW & PRINT */}
      {selectedSlip && (
        <div className="hrModalOverlay" onClick={() => setSelectedSlip(null)}>
          <div className="hrModalContent" style={{ maxWidth: '760px' }} onClick={e => e.stopPropagation()}>
            <div className="hrModalHeader">
              <h3>Official Salary Slip &mdash; {selectedSlip.month} {selectedSlip.year}</h3>
              <button type="button" onClick={() => setSelectedSlip(null)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>

            <div className="hrModalBody">
              <div className="hrPayslipPaper">
                <div className="hrPayslipHeader">
                  <div>
                    <h2>ARG TEXTILES (PVT) LIMITED</h2>
                    <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#64748b' }}>
                      Plot 42-B, Industrial Estate, Kot Lakhpat, Lahore, Pakistan
                    </p>
                    <p style={{ margin: '2px 0 0', fontSize: '11px', color: '#64748b' }}>
                      NTN: 4829102-4 &bull; STRN: 03-05-9999-123-45
                    </p>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <span className="hrBadge info" style={{ fontSize: '12px' }}>CONFIDENTIAL</span>
                    <h3 style={{ margin: '6px 0 0', fontSize: '14px', color: '#152b43' }}>
                      PAYSLIP &mdash; {selectedSlip.month.toUpperCase()} {selectedSlip.year}
                    </h3>
                    <small style={{ color: '#64748b' }}>Slip Ref: {selectedSlip.slipNo}</small>
                  </div>
                </div>

                {/* Employee Meta Grid */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', background: '#f8fafc', padding: '12px 14px', borderRadius: '6px', fontSize: '12px', marginBottom: '16px' }}>
                  <div>
                    <span style={{ color: '#64748b' }}>Employee Name:</span> <strong>{selectedSlip.employeeName}</strong>
                  </div>
                  <div>
                    <span style={{ color: '#64748b' }}>Designation:</span> <strong>{selectedSlip.designation}</strong>
                  </div>
                  <div>
                    <span style={{ color: '#64748b' }}>Employee Code:</span> <strong>{selectedSlip.employeeCode}</strong>
                  </div>
                  <div>
                    <span style={{ color: '#64748b' }}>Department:</span> <strong>{selectedSlip.department}</strong>
                  </div>
                  <div>
                    <span style={{ color: '#64748b' }}>Bank & Account:</span> <strong>{selectedSlip.bankName} - {selectedSlip.accountNo}</strong>
                  </div>
                  <div>
                    <span style={{ color: '#64748b' }}>Payment Mode:</span> <strong>{selectedSlip.paymentMethod}</strong>
                  </div>
                </div>

                {/* Earnings & Deductions Tables */}
                <div className="hrPayslipGrid">
                  <div className="hrPayslipBox">
                    <div className="hrPayslipBoxHead">EARNINGS & ALLOWANCES</div>
                    <div className="hrPayslipRow">
                      <span>Basic Salary (60%)</span>
                      <strong>PKR {selectedSlip.earnings.basic.toLocaleString()}</strong>
                    </div>
                    <div className="hrPayslipRow">
                      <span>House Rent Allowance (HRA - 20%)</span>
                      <strong>PKR {selectedSlip.earnings.hra.toLocaleString()}</strong>
                    </div>
                    <div className="hrPayslipRow">
                      <span>Conveyance Allowance (10%)</span>
                      <strong>PKR {selectedSlip.earnings.conveyance.toLocaleString()}</strong>
                    </div>
                    <div className="hrPayslipRow">
                      <span>Medical Allowance (10%)</span>
                      <strong>PKR {selectedSlip.earnings.medical.toLocaleString()}</strong>
                    </div>
                    {selectedSlip.earnings.overtime && selectedSlip.earnings.overtime > 0 && (
                      <div className="hrPayslipRow">
                        <span>Approved Overtime Payout</span>
                        <strong>PKR {selectedSlip.earnings.overtime.toLocaleString()}</strong>
                      </div>
                    )}
                    <div className="hrPayslipRow total">
                      <span>Total Gross Earnings</span>
                      <strong style={{ color: '#123f91' }}>PKR {selectedSlip.grossPay.toLocaleString()}</strong>
                    </div>
                  </div>

                  <div className="hrPayslipBox">
                    <div className="hrPayslipBoxHead">STATUTORY & VOLUNTARY DEDUCTIONS</div>
                    <div className="hrPayslipRow">
                      <span>Income Tax (FBR Withholding)</span>
                      <strong style={{ color: '#dc2626' }}>PKR {selectedSlip.deductions.incomeTax.toLocaleString()}</strong>
                    </div>
                    <div className="hrPayslipRow">
                      <span>Provident Fund (PF - 8.33%)</span>
                      <strong>PKR {selectedSlip.deductions.providentFund.toLocaleString()}</strong>
                    </div>
                    <div className="hrPayslipRow">
                      <span>EOBI Contribution</span>
                      <strong>PKR {selectedSlip.deductions.eobi.toLocaleString()}</strong>
                    </div>
                    <div className="hrPayslipRow total">
                      <span>Total Deductions</span>
                      <strong style={{ color: '#dc2626' }}>PKR {selectedSlip.totalDeductions.toLocaleString()}</strong>
                    </div>
                  </div>
                </div>

                {/* Net Salary Banner */}
                <div className="hrPayslipNet">
                  <div>
                    <span style={{ fontSize: '12px', color: '#1e3a8a', fontWeight: 600, display: 'block' }}>NET PAYABLE SALARY</span>
                    <small style={{ color: '#475569' }}>Transferred to Meezan Bank Ltd on 01 Nov 2026</small>
                  </div>
                  <strong>PKR {selectedSlip.netSalary.toLocaleString()}</strong>
                </div>

                <div style={{ marginTop: '24px', display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#64748b', borderTop: '1px solid #e2e8f0', paddingTop: '12px' }}>
                  <span>System-generated computer payslip &bull; No physical signature required</span>
                  <span>ARG ERP Version 2.0 &bull; Human Resources Payroll Module</span>
                </div>
              </div>
            </div>

            <div className="hrModalFooter">
              <button
                type="button"
                className="button secondary"
                onClick={() => {
                  exportIndividualPayslipPdf(selectedSlip);
                  notify('Payslip print / PDF dialog launched.');
                }}
                style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                <Printer size={15} /> Print Slip
              </button>
              <button
                type="button"
                className="button primary"
                onClick={() => {
                  exportIndividualPayslipPdf(selectedSlip);
                  notify(`Payslip for ${selectedSlip.employeeName} downloaded as PDF.`);
                  setSelectedSlip(null);
                }}
                style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                <Download size={15} /> Download PDF
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: APPLY FOR SALARY ADVANCE */}
      {showAdvanceModal && (
        <div className="hrModalOverlay" onClick={() => setShowAdvanceModal(false)}>
          <div className="hrModalContent" onClick={e => e.stopPropagation()}>
            <form onSubmit={handleAdvanceSubmit}>
              <div className="hrModalHeader">
                <h3>Salary Advance / Emergency Loan Request</h3>
                <button type="button" onClick={() => setShowAdvanceModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                  <X size={18} />
                </button>
              </div>

              <div className="hrModalBody">
                <div className="hrFormGroup">
                  <label>Advance Amount (PKR) *</label>
                  <input
                    type="number"
                    value={advanceAmount}
                    onChange={e => setAdvanceAmount(e.target.value)}
                    max="150000"
                    required
                  />
                  <small style={{ color: '#64748b' }}>Maximum eligible limit: 1 month basic salary (PKR 87,000)</small>
                </div>

                <div className="hrFormGroup">
                  <label>Repayment Installments (Months)</label>
                  <select value={repaymentMonths} onChange={e => setRepaymentMonths(e.target.value)}>
                    <option value="1">1 Month (Deduct from next salary)</option>
                    <option value="3">3 Monthly Installments</option>
                    <option value="5">5 Monthly Installments</option>
                    <option value="10">10 Monthly Installments</option>
                  </select>
                </div>

                <div className="hrFormGroup">
                  <label>Purpose / Genuine Need *</label>
                  <textarea
                    rows={3}
                    value={advanceReason}
                    onChange={e => setAdvanceReason(e.target.value)}
                    placeholder="e.g. Medical emergency, child school admission fee, house repair..."
                    required
                  />
                </div>
              </div>

              <div className="hrModalFooter">
                <button type="button" className="button secondary" onClick={() => setShowAdvanceModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="button primary">
                  Submit to CFO
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
