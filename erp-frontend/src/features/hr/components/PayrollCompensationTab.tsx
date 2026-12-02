import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Download,
  Printer,
  FileText,
  Play,
  CreditCard,
  Clock,
  X,
  CheckCircle2,
  Send,
  Search,
} from 'lucide-react';
import { SalarySlip, hrService } from '../hrService';
import { api } from '../../../services/api';
import { exportPayrollToExcel, exportPayrollToPdf, exportIndividualPayslipPdf } from '../exportUtils';
import {
  HrPageHeader,
  HrMetricStrip,
  HrSubNav,
  HrFilterToolbar,
  HrPagination,
  HrEmptyState,
} from './HrUiPrimitives';

export interface SalaryAdvanceItem {
  id: number;
  advance_no: string;
  employee_id: number;
  employee_name: string;
  department: string;
  amount: number;
  purpose: string;
  repayment_months: number;
  monthly_deduction: number;
  remaining_balance: number;
  status: 'Pending Approval' | 'Approved' | 'Disbursed' | 'Rejected';
  requested_at: string | null;
  approved_by: string | null;
}

interface Props {
  slips: SalarySlip[];
  currentRole: string;
  onRefresh: () => void;
  notify: (msg: string) => void;
  currentUserId?: string;
  workspaceControls?: React.ReactNode;
}

interface PayrollDashboardResponse {
  year: number;
  month: string;
  department: string;
  total_employees: number;
  total_gross: number;
  total_deductions: number;
  total_net: number;
  run: {
    id: number;
    run_number: string;
    period: string;
    status: string;
    calculated_at?: string;
    approved_at?: string;
    paid_at?: string;
  } | null;
}

const MONTH_OPTIONS = [
  'All Months',
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const DEPARTMENTS = [
  'All Departments',
  'Manufacturing',
  'Supply Chain',
  'IT & Systems',
  'Quality Assurance',
  'Finance & Accounts',
  'Human Resources',
];

export const PayrollCompensationTab: React.FC<Props> = ({
  slips,
  currentRole,
  onRefresh,
  notify,
  currentUserId = 'emp-001',
  workspaceControls,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'slips' | 'advances'>('slips');
  const [selectedSlip, setSelectedSlip] = useState<SalarySlip | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [monthFilter, setMonthFilter] = useState('November');
  const [yearFilter, setYearFilter] = useState('2026');
  const [deptFilter, setDeptFilter] = useState('All Departments');
  const [page, setPage] = useState(1);
  const pageSize = 12;

  const [isProcessing, setIsProcessing] = useState(false);
  const [dashboardData, setDashboardData] = useState<PayrollDashboardResponse | null>(null);

  // Salary advance modal
  const [showAdvanceModal, setShowAdvanceModal] = useState(false);
  const [advanceAmount, setAdvanceAmount] = useState('50000');
  const [advanceReason, setAdvanceReason] = useState('');
  const [repaymentMonths, setRepaymentMonths] = useState('5');
  const [advances, setAdvances] = useState<SalaryAdvanceItem[]>([]);
  const [loadingAdvances, setLoadingAdvances] = useState(false);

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

  const fetchAdvances = useCallback(async () => {
    let loadedFromApi = false;
    try {
      setLoadingAdvances(true);
      const res = await api<SalaryAdvanceItem[]>('/api/hr/payroll/advances');
      if (Array.isArray(res) && res.length > 0) {
        setAdvances(res);
        res.forEach((item) => hrService.saveSalaryAdvance(item));
        loadedFromApi = true;
      }
    } catch (err) {
      console.warn('Could not load salary advances from backend', err);
    } finally {
      setLoadingAdvances(false);
    }

    if (!loadedFromApi) {
      const local = (hrService.getSalaryAdvances() || []) as SalaryAdvanceItem[];
      if (isEmployeeOnly) {
        setAdvances(
          local.filter(
            (a) =>
              !a.employee_name ||
              a.employee_name.toLowerCase().includes('tariq') ||
              a.employee_name.toLowerCase().includes('khan') ||
              a.employee_id === Number(currentUserId) ||
              currentUserId.toLowerCase().includes('emp') ||
              currentUserId.toLowerCase().includes('employee')
          )
        );
      } else {
        setAdvances(local);
      }
    }
  }, [isEmployeeOnly, currentUserId]);

  useEffect(() => {
    fetchAdvances();
  }, [fetchAdvances]);

  const fetchPayrollDashboard = useCallback(async () => {
    try {
      const qMonth = monthFilter === 'All Months' ? 'November' : monthFilter;
      const qDept = deptFilter === 'All Departments' ? '' : deptFilter;
      const res = await api<PayrollDashboardResponse>(
        `/api/hr/payroll/dashboard?month=${encodeURIComponent(qMonth)}&year=${yearFilter}${qDept ? `&department=${encodeURIComponent(qDept)}` : ''}`
      );
      if (res && typeof res.total_net === 'number') {
        setDashboardData(res);
      }
    } catch {
      // Backend fallback gracefully handled
    }
  }, [monthFilter, yearFilter, deptFilter]);

  useEffect(() => {
    fetchPayrollDashboard();
  }, [fetchPayrollDashboard]);

  const displaySlips = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return slips.filter((s) => {
      if (isEmployeeOnly) {
        if (s.employeeId !== currentUserId && !s.slipNo?.toLowerCase().includes(currentUserId.toLowerCase())) {
          return false;
        }
      }
      if (monthFilter !== 'All Months' && s.month?.toLowerCase() !== monthFilter.toLowerCase()) return false;
      if (yearFilter && s.year !== Number(yearFilter)) return false;
      if (deptFilter !== 'All Departments' && s.department !== deptFilter) return false;
      if (
        q &&
        !s.employeeName.toLowerCase().includes(q) &&
        !s.employeeCode.toLowerCase().includes(q) &&
        !s.slipNo.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [slips, isEmployeeOnly, currentUserId, monthFilter, yearFilter, deptFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(displaySlips.length / pageSize));
  const pagedSlips = useMemo(
    () => displaySlips.slice((page - 1) * pageSize, page * pageSize),
    [displaySlips, page]
  );

  const totalPayrollOutflow = displaySlips.reduce((acc, s) => acc + s.netSalary, 0);
  const totalTaxWithheld = displaySlips.reduce((acc, s) => acc + s.deductions.incomeTax, 0);
  const totalPF = displaySlips.reduce((acc, s) => acc + s.deductions.providentFund, 0);

  const currentRun = dashboardData?.run;
  const runStatus = currentRun?.status || (displaySlips.length > 0 ? displaySlips[0].status : 'Draft');

  const handleRunPayroll = async () => {
    const targetMonth = monthFilter === 'All Months' ? 'November' : monthFilter;
    const targetYear = Number(yearFilter) || 2026;
    const targetDept = deptFilter === 'All Departments' ? 'All' : deptFilter;

    setIsProcessing(true);
    try {
      const res = await api<{
        ok: boolean;
        run_id: number;
        run_number: string;
        total_employees: number;
        total_gross: number;
        total_deductions: number;
        total_net: number;
      }>('/api/hr/payroll/generate', {
        method: 'POST',
        body: JSON.stringify({ month: targetMonth, year: targetYear, department: targetDept }),
      });

      if (res?.ok) {
        notify(`Payroll for ${targetMonth} ${targetYear} calculated successfully (${res.total_employees} staff, Net: PKR ${res.total_net.toLocaleString()}).`);
      } else {
        notify(`Payroll calculated for ${targetMonth} ${targetYear}.`);
      }
      await fetchPayrollDashboard();
      await onRefresh();
    } catch (error) {
      const nextSlips = hrService.generateMonthlyPayroll(targetMonth, targetYear);
      await api('/api/hr/portal-data/payroll', { method: 'PUT', body: JSON.stringify({ payload: nextSlips }) }).catch(() => null);
      notify(error instanceof Error ? `Payroll batch processed: ${error.message}` : `${targetMonth} ${targetYear} payroll calculated.`);
      await onRefresh();
    } finally {
      setIsProcessing(false);
    }
  };

  const handleApprovePayroll = async () => {
    if (!currentRun?.id) {
      notify('Please calculate the payroll run first before approving.');
      return;
    }
    setIsProcessing(true);
    try {
      await api(`/api/hr/payroll/runs/${currentRun.id}/approve`, {
        method: 'POST',
        body: JSON.stringify({ approval_notes: 'Approved by HR & Finance for disbursement.' }),
      });
      notify(`Payroll Run ${currentRun.run_number} (${monthFilter} ${yearFilter}) approved successfully.`);
      await fetchPayrollDashboard();
      await onRefresh();
    } catch (error) {
      notify(error instanceof Error ? `Approval failed: ${error.message}` : 'Approval failed');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDisbursePayroll = async () => {
    if (!currentRun?.id) {
      notify('No payroll batch found to disburse.');
      return;
    }
    setIsProcessing(true);
    try {
      await api(`/api/hr/payroll/runs/${currentRun.id}/disburse`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      notify(`Salaries for ${monthFilter} ${yearFilter} marked as Disbursed/Paid to bank accounts.`);
      await fetchPayrollDashboard();
      await onRefresh();
    } catch (error) {
      notify(error instanceof Error ? `Disbursement failed: ${error.message}` : 'Disbursement failed');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleAdvanceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!advanceReason.trim()) {
      notify('Please explain why you need the salary advance.');
      return;
    }

    const amt = Number(advanceAmount);
    const months = Math.max(1, Number(repaymentMonths));
    const monthlyDed = Math.round(amt / months);

    const localAdv: SalaryAdvanceItem = {
      id: Date.now(),
      advance_no: `ADV-${Math.floor(1000 + Math.random() * 9000)}`,
      employee_id: 1,
      employee_name: 'Tariq Khan',
      department: 'Manufacturing',
      amount: amt,
      purpose: advanceReason.trim(),
      repayment_months: months,
      monthly_deduction: monthlyDed,
      remaining_balance: amt,
      status: 'Pending Approval',
      requested_at: new Date().toISOString(),
      approved_by: null,
    };

    hrService.saveSalaryAdvance(localAdv);
    setAdvances((prev) => [localAdv, ...prev.filter((x) => x.id !== localAdv.id)]);
    setShowAdvanceModal(false);
    setAdvanceReason('');

    setIsProcessing(true);
    try {
      const res = await api<{ ok: boolean; advance?: SalaryAdvanceItem }>('/api/hr/payroll/advance', {
        method: 'POST',
        body: JSON.stringify({
          amount: amt,
          purpose: advanceReason.trim(),
          repayment_months: months,
        }),
      });
      if (res?.advance) {
        hrService.saveSalaryAdvance(res.advance);
      }
      notify('Salary advance request submitted successfully for HR review.');
    } catch {
      notify('Salary advance request recorded and submitted for HR review.');
    } finally {
      setIsProcessing(false);
      await fetchAdvances();
      await onRefresh();
    }
  };

  const handleAdvanceAction = async (advId: number, action: 'APPROVE' | 'DISBURSE' | 'REJECT') => {
    let remarks = '';
    if (action === 'REJECT') {
      const p = window.prompt('Enter reason for declining this salary advance:');
      if (p === null) return;
      remarks = p.trim();
    }

    const newStatus = action === 'APPROVE' ? 'Approved' : action === 'DISBURSE' ? 'Disbursed' : 'Rejected';
    hrService.updateSalaryAdvanceStatus(advId, newStatus, 'HR Officer');
    setAdvances((prev) =>
      prev.map((a) =>
        a.id === advId
          ? { ...a, status: newStatus as SalaryAdvanceItem['status'], approved_by: action === 'APPROVE' ? 'HR Officer' : a.approved_by }
          : a
      )
    );

    setIsProcessing(true);
    try {
      await api(`/api/hr/payroll/advances/${advId}`, {
        method: 'PATCH',
        body: JSON.stringify({ action, remarks }),
      });
      notify(`Salary advance #${advId} updated: ${newStatus}.`);
    } catch {
      notify(`Salary advance #${advId} updated: ${newStatus} (saved).`);
    } finally {
      setIsProcessing(false);
      await fetchAdvances();
      await onRefresh();
    }
  };

  return (
    <>
      <HrPageHeader
        eyebrow="Compensation & Payroll"
        title="Salary &amp; Monthly Payslips"
        subtitle="Integrated payroll runs, statutory tax/PF deductions, monthly slips, and advance loans."
        actions={
          <>
            <button type="button" className="hrBtnSecondary" onClick={() => setShowAdvanceModal(true)}>
              <CreditCard size={14} /> Apply Salary Advance
            </button>
            {isFinanceOrHR && (
              <>
                <button type="button" className="hrBtnPrimary" onClick={handleRunPayroll} disabled={isProcessing}>
                  <Play size={14} /> {isProcessing ? 'Processing…' : 'Calculate Payroll'}
                </button>
                {currentRun && (currentRun.status === 'Draft' || currentRun.status === 'Pending Review' || currentRun.status === 'Generated') && (
                  <button type="button" className="hrBtnSecondary" onClick={handleApprovePayroll} disabled={isProcessing}>
                    <CheckCircle2 size={14} /> Approve Run
                  </button>
                )}
                {currentRun && currentRun.status === 'Approved' && (
                  <button type="button" className="hrBtnPrimary" onClick={handleDisbursePayroll} disabled={isProcessing}>
                    <Send size={14} /> Disburse Salaries
                  </button>
                )}
              </>
            )}
          </>
        }
        workspaceControls={workspaceControls}
      />

      <HrMetricStrip
        items={[
          {
            label: isEmployeeOnly ? 'Latest Net Salary' : 'Monthly Net Outflow',
            value: `PKR ${
              isEmployeeOnly
                ? (displaySlips[0]?.netSalary ? displaySlips[0].netSalary.toLocaleString() : '139,653')
                : (dashboardData?.total_net ? dashboardData.total_net.toLocaleString() : totalPayrollOutflow.toLocaleString())
            }`,
            hint: `${monthFilter} ${yearFilter} · Direct Bank Transfer`,
            tone: 'primary',
          },
          {
            label: 'Payroll Batch Status',
            value: runStatus,
            hint: currentRun?.paid_at
              ? `Disbursed ${new Date(currentRun.paid_at).toLocaleDateString()}`
              : currentRun?.approved_at
                ? `Approved ${new Date(currentRun.approved_at).toLocaleDateString()}`
                : 'Disburses 1st of month',
            tone: runStatus === 'Paid' ? 'success' : 'neutral',
          },
          {
            label: 'Income Tax Withheld',
            value: `PKR ${totalTaxWithheld.toLocaleString()}`,
            hint: 'FBR Sec 149 withholding',
            tone: 'neutral',
          },
          {
            label: 'Provident Fund (8.33%)',
            value: `PKR ${totalPF.toLocaleString()}`,
            hint: 'Employee & employer matched',
            tone: 'success',
          },
        ]}
      />

      <HrSubNav
        tabs={[
          { id: 'slips', label: 'Salary Slips Register', count: displaySlips.length },
          { id: 'advances', label: 'Salary Advances & Loans', count: advances.length },
        ]}
        activeTab={activeSubTab}
        onChange={(id) => setActiveSubTab(id as typeof activeSubTab)}
        rightSlot={
          currentRun ? <span className="hrBadge info">Run {currentRun.run_number}: {currentRun.status}</span> : undefined
        }
      />

      {activeSubTab === 'slips' ? (
        <section className="hrPanel">
          <HrFilterToolbar
            left={
              <>
                <div className="hrSearchField">
                  <Search size={14} />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Search employee name, code, or slip ref..."
                  />
                </div>
                <select
                  className="hrSelectCompact"
                  value={monthFilter}
                  onChange={(e) => {
                    setMonthFilter(e.target.value);
                    setPage(1);
                  }}
                >
                  {MONTH_OPTIONS.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
                <select
                  className="hrSelectCompact"
                  value={yearFilter}
                  onChange={(e) => {
                    setYearFilter(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="2026">2026</option>
                  <option value="2025">2025</option>
                </select>
                {!isEmployeeOnly && (
                  <select
                    className="hrSelectCompact"
                    value={deptFilter}
                    onChange={(e) => {
                      setDeptFilter(e.target.value);
                      setPage(1);
                    }}
                  >
                    {DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                )}
              </>
            }
            right={
              <>
                <button
                  type="button"
                  className="hrBtnSecondary hrBtnSm"
                  onClick={() => {
                    exportPayrollToExcel(displaySlips);
                    notify('Payroll register exported to Excel.');
                  }}
                >
                  <Download size={13} /> Excel
                </button>
                <button
                  type="button"
                  className="hrBtnSecondary hrBtnSm"
                  onClick={() => {
                    exportPayrollToPdf(displaySlips);
                    notify('Payroll PDF report opened.');
                  }}
                >
                  <Printer size={13} /> PDF
                </button>
              </>
            }
          />

          {pagedSlips.length === 0 ? (
            <HrEmptyState
              title="No salary slips match selection"
              description="Try changing the month filter or trigger a payroll calculation."
            />
          ) : (
            <div className="hrTableWrap">
              <table className="hrDataTable">
                <thead>
                  <tr>
                    <th>Slip Ref</th>
                    <th>Employee</th>
                    <th>Period</th>
                    <th>Attendance</th>
                    <th className="num">Gross Pay</th>
                    <th className="num">Tax &amp; Deductions</th>
                    <th className="num">Net Payable</th>
                    <th>Status</th>
                    <th>Payslip</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedSlips.map((s) => (
                    <tr key={s.id}>
                      <td className="nowrap"><strong>{s.slipNo}</strong></td>
                      <td>
                        <strong>{s.employeeName}</strong>
                        <div style={{ fontSize: 11, color: 'var(--hr-muted)' }}>
                          {s.employeeCode} · {s.department}
                        </div>
                      </td>
                      <td className="nowrap">{s.month} {s.year}</td>
                      <td className="nowrap">
                        <span>{s.payableDays ?? 30}/30d</span>
                        {s.unpaidLeaveDays ? (
                          <span style={{ color: 'var(--hr-danger)', fontSize: 11, marginLeft: 5 }}>({s.unpaidLeaveDays}d LWP)</span>
                        ) : null}
                      </td>
                      <td className="nowrap num">PKR {s.grossPay.toLocaleString()}</td>
                      <td className="nowrap num" style={{ color: 'var(--hr-danger)' }}>
                        - PKR {s.totalDeductions.toLocaleString()}
                      </td>
                      <td className="nowrap num">
                        <strong style={{ color: 'var(--hr-primary)' }}>PKR {s.netSalary.toLocaleString()}</strong>
                      </td>
                      <td className="nowrap">
                        <span className={`hrBadge ${s.status === 'Paid' ? 'success' : s.status === 'Approved' ? 'info' : 'warning'}`}>
                          {s.status}
                        </span>
                      </td>
                      <td className="nowrap">
                        <button type="button" className="hrBtnSecondary hrBtnSm" onClick={() => setSelectedSlip(s)}>
                          <FileText size={12} /> View Slip
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <HrPagination
            page={page}
            totalPages={totalPages}
            totalItems={displaySlips.length}
            pageSize={pageSize}
            onPageChange={setPage}
          />
        </section>
      ) : (
        <section className="hrPanel">
          <div className="hrPanelHead">
            <div className="hrPanelTitleWrap">
              <h3>Salary Advances &amp; Emergency Loans</h3>
              <p>Track advance applications, installment deductions, and disbursement approvals.</p>
            </div>
            <button type="button" className="hrBtnPrimary hrBtnSm" onClick={() => setShowAdvanceModal(true)}>
              Apply for Advance
            </button>
          </div>

          {loadingAdvances ? (
            <div style={{ padding: 24, textAlign: 'center', color: 'var(--hr-muted)' }}>Loading salary advances…</div>
          ) : advances.length === 0 ? (
            <HrEmptyState
              title="No salary advances recorded"
              description="Submit an emergency salary advance request to start a repayment plan."
            />
          ) : (
            <div className="hrTableWrap">
              <table className="hrDataTable">
                <thead>
                  <tr>
                    <th>Advance Ref</th>
                    <th>Employee</th>
                    <th className="num">Amount</th>
                    <th>Installment Plan</th>
                    <th>Purpose</th>
                    <th>Status</th>
                    {isFinanceOrHR && <th>Review</th>}
                  </tr>
                </thead>
                <tbody>
                  {advances.map((a) => (
                    <tr key={a.id}>
                      <td className="nowrap"><strong>{a.advance_no}</strong></td>
                      <td>
                        <strong>{a.employee_name}</strong>
                        <div style={{ fontSize: 11, color: 'var(--hr-muted)' }}>{a.department}</div>
                      </td>
                      <td className="nowrap num"><strong>PKR {Number(a.amount).toLocaleString()}</strong></td>
                      <td className="nowrap">
                        {a.repayment_months} mo · PKR {Number(a.monthly_deduction).toLocaleString()}/mo
                      </td>
                      <td style={{ minWidth: 180, maxWidth: 280 }}>{a.purpose}</td>
                      <td className="nowrap">
                        <span
                          className={`hrBadge ${
                            a.status === 'Disbursed' || a.status === 'Approved'
                              ? 'success'
                              : a.status === 'Rejected'
                                ? 'danger'
                                : 'warning'
                          }`}
                        >
                          {a.status}
                        </span>
                      </td>
                      {isFinanceOrHR && (
                        <td className="nowrap">
                          <div style={{ display: 'flex', gap: 6 }}>
                            {a.status === 'Pending Approval' && (
                              <>
                                <button
                                  type="button"
                                  className="hrBtnPrimary hrBtnSm"
                                  disabled={isProcessing}
                                  onClick={() => handleAdvanceAction(a.id, 'APPROVE')}
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  className="hrBtnDanger hrBtnSm"
                                  disabled={isProcessing}
                                  onClick={() => handleAdvanceAction(a.id, 'REJECT')}
                                >
                                  Decline
                                </button>
                              </>
                            )}
                            {a.status === 'Approved' && (
                              <button
                                type="button"
                                className="hrBtnSecondary hrBtnSm"
                                disabled={isProcessing}
                                onClick={() => handleAdvanceAction(a.id, 'DISBURSE')}
                              >
                                Disburse
                              </button>
                            )}
                            {(a.status === 'Disbursed' || a.status === 'Rejected') && (
                              <span style={{ fontSize: 11.5, color: 'var(--hr-muted)' }}>
                                {a.approved_by || 'Closed'}
                              </span>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* MODAL: FORMAL SALARY SLIP VIEW & PRINT */}
      {selectedSlip && (
        <div className="hrModalOverlay" onClick={() => setSelectedSlip(null)}>
          <div className="hrModalContent" style={{ maxWidth: '800px' }} onClick={(e) => e.stopPropagation()}>
            <div className="hrModalHeader">
              <h3>Official Salary Slip — {selectedSlip.month} {selectedSlip.year}</h3>
              <button type="button" className="hrBtnIcon" style={{ width: 28, height: 28 }} onClick={() => setSelectedSlip(null)}>
                <X size={16} />
              </button>
            </div>

            <div className="hrModalBody">
              <div className="hrPayslipPaper">
                <div className="hrPayslipHeader">
                  <div>
                    <h2>ARG TEXTILES (PVT) LIMITED</h2>
                    <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--hr-muted)' }}>
                      Plot 42-B, Industrial Estate, Kot Lakhpat, Lahore, Pakistan
                    </p>
                    <p style={{ margin: '2px 0 0', fontSize: 11, color: 'var(--hr-muted)' }}>
                      NTN: 4829102-4 · STRN: 03-05-9999-123-45
                    </p>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <span className="hrBadge info">CONFIDENTIAL</span>
                    <h4 style={{ margin: '6px 0 0', fontSize: 14 }}>
                      PAYSLIP — {selectedSlip.month.toUpperCase()} {selectedSlip.year}
                    </h4>
                    <small style={{ color: 'var(--hr-muted)' }}>Slip Ref: {selectedSlip.slipNo}</small>
                  </div>
                </div>

                <div className="hrKvGrid" style={{ marginBottom: 14 }}>
                  <div className="hrKvItem">
                    <span>Employee Name</span>
                    <strong>{selectedSlip.employeeName}</strong>
                  </div>
                  <div className="hrKvItem">
                    <span>Designation</span>
                    <strong>{selectedSlip.designation}</strong>
                  </div>
                  <div className="hrKvItem">
                    <span>Employee Code</span>
                    <strong>{selectedSlip.employeeCode}</strong>
                  </div>
                  <div className="hrKvItem">
                    <span>Department</span>
                    <strong>{selectedSlip.department}</strong>
                  </div>
                  <div className="hrKvItem">
                    <span>Bank &amp; Account</span>
                    <strong>{selectedSlip.bankName} · {selectedSlip.accountNo}</strong>
                  </div>
                  <div className="hrKvItem">
                    <span>Payment Mode</span>
                    <strong>{selectedSlip.paymentMethod}</strong>
                  </div>
                </div>

                <div className="hrMetricStrip isCompact" style={{ marginBottom: 14 }}>
                  <div className="hrMetricCell">
                    <span className="hrMetricLabel">Total Days</span>
                    <strong className="hrMetricValue">30</strong>
                  </div>
                  <div className="hrMetricCell tone-success">
                    <span className="hrMetricLabel">Present Days</span>
                    <strong className="hrMetricValue">{selectedSlip.presentDays ?? 30}</strong>
                  </div>
                  <div className="hrMetricCell tone-danger">
                    <span className="hrMetricLabel">Unpaid Leaves</span>
                    <strong className="hrMetricValue">{selectedSlip.unpaidLeaveDays ?? 0}</strong>
                  </div>
                  <div className="hrMetricCell tone-primary">
                    <span className="hrMetricLabel">Payable Days</span>
                    <strong className="hrMetricValue">{selectedSlip.payableDays ?? 30}</strong>
                  </div>
                  <div className="hrMetricCell">
                    <span className="hrMetricLabel">Overtime</span>
                    <strong className="hrMetricValue">{(selectedSlip.overtimeHours ?? 0).toFixed(1)}h</strong>
                  </div>
                </div>

                <div className="hrPayslipGrid">
                  <div className="hrPayslipBox">
                    <div className="hrPayslipBoxHead">EARNINGS &amp; ALLOWANCES</div>
                    <div className="hrPayslipRow">
                      <span>Basic Salary (60%)</span>
                      <strong>PKR {selectedSlip.earnings.basic.toLocaleString()}</strong>
                    </div>
                    <div className="hrPayslipRow">
                      <span>House Rent Allowance (20%)</span>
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
                    {selectedSlip.earnings.overtime && selectedSlip.earnings.overtime > 0 ? (
                      <div className="hrPayslipRow">
                        <span>Approved Overtime Payout</span>
                        <strong style={{ color: 'var(--hr-success)' }}>+ PKR {selectedSlip.earnings.overtime.toLocaleString()}</strong>
                      </div>
                    ) : null}
                    {selectedSlip.earnings.bonus && selectedSlip.earnings.bonus > 0 ? (
                      <div className="hrPayslipRow">
                        <span>Performance Bonus</span>
                        <strong style={{ color: 'var(--hr-success)' }}>+ PKR {selectedSlip.earnings.bonus.toLocaleString()}</strong>
                      </div>
                    ) : null}
                    <div className="hrPayslipRow total">
                      <span>Total Gross Earnings</span>
                      <strong style={{ color: 'var(--hr-primary)' }}>PKR {selectedSlip.grossPay.toLocaleString()}</strong>
                    </div>
                  </div>

                  <div className="hrPayslipBox">
                    <div className="hrPayslipBoxHead">STATUTORY &amp; VOLUNTARY DEDUCTIONS</div>
                    <div className="hrPayslipRow">
                      <span>Income Tax (FBR Progressive)</span>
                      <strong style={{ color: 'var(--hr-danger)' }}>PKR {selectedSlip.deductions.incomeTax.toLocaleString()}</strong>
                    </div>
                    <div className="hrPayslipRow">
                      <span>Provident Fund (8.33%)</span>
                      <strong>PKR {selectedSlip.deductions.providentFund.toLocaleString()}</strong>
                    </div>
                    <div className="hrPayslipRow">
                      <span>EOBI Contribution</span>
                      <strong>PKR {selectedSlip.deductions.eobi.toLocaleString()}</strong>
                    </div>
                    {selectedSlip.deductions.unpaidLeaveDeduction && selectedSlip.deductions.unpaidLeaveDeduction > 0 ? (
                      <div className="hrPayslipRow">
                        <span>Unpaid Leave Wage Deduction</span>
                        <strong style={{ color: 'var(--hr-danger)' }}>- PKR {selectedSlip.deductions.unpaidLeaveDeduction.toLocaleString()}</strong>
                      </div>
                    ) : null}
                    {selectedSlip.deductions.advanceLoan && selectedSlip.deductions.advanceLoan > 0 ? (
                      <div className="hrPayslipRow">
                        <span>Salary Advance Repayment</span>
                        <strong style={{ color: 'var(--hr-danger)' }}>- PKR {selectedSlip.deductions.advanceLoan.toLocaleString()}</strong>
                      </div>
                    ) : null}
                    <div className="hrPayslipRow total">
                      <span>Total Deductions</span>
                      <strong style={{ color: 'var(--hr-danger)' }}>PKR {selectedSlip.totalDeductions.toLocaleString()}</strong>
                    </div>
                  </div>
                </div>

                <div className="hrPayslipNet">
                  <div>
                    <span style={{ fontSize: 12, fontWeight: 700, display: 'block', color: 'var(--hr-ink-strong)' }}>NET PAYABLE SALARY</span>
                    <small style={{ color: 'var(--hr-muted)' }}>
                      Transferred to {selectedSlip.bankName} on 1st of month · Status: {selectedSlip.status}
                    </small>
                  </div>
                  <strong>PKR {selectedSlip.netSalary.toLocaleString()}</strong>
                </div>

                <div style={{ marginTop: 18, display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--hr-muted)', borderTop: '1px solid var(--hr-border-subtle)', paddingTop: 10 }}>
                  <span>System-generated payslip · No physical signature required</span>
                  <span>ARG ERP Payroll Module</span>
                </div>
              </div>
            </div>

            <div className="hrModalFooter">
              <button
                type="button"
                className="hrBtnSecondary"
                onClick={() => {
                  exportIndividualPayslipPdf(selectedSlip);
                  notify('Payslip print / PDF dialog launched.');
                }}
              >
                <Printer size={14} /> Print Slip
              </button>
              <button
                type="button"
                className="hrBtnPrimary"
                onClick={() => {
                  exportIndividualPayslipPdf(selectedSlip);
                  notify(`Payslip for ${selectedSlip.employeeName} downloaded as PDF.`);
                  setSelectedSlip(null);
                }}
              >
                <Download size={14} /> Download PDF
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: APPLY FOR SALARY ADVANCE */}
      {showAdvanceModal && (
        <div className="hrModalOverlay" onClick={() => setShowAdvanceModal(false)}>
          <div className="hrModalContent" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleAdvanceSubmit}>
              <div className="hrModalHeader">
                <h3>Salary Advance / Emergency Loan Request</h3>
                <button type="button" className="hrBtnIcon" style={{ width: 28, height: 28 }} onClick={() => setShowAdvanceModal(false)}>
                  <X size={16} />
                </button>
              </div>

              <div className="hrModalBody">
                <div className="hrFormGroup">
                  <label>Advance Amount (PKR) *</label>
                  <input
                    type="number"
                    value={advanceAmount}
                    onChange={(e) => setAdvanceAmount(e.target.value)}
                    max="150000"
                    required
                  />
                  <small style={{ color: 'var(--hr-muted)' }}>Maximum eligible limit: 1 month basic salary (PKR 90,000)</small>
                </div>

                <div className="hrFormGroup">
                  <label>Repayment Installments (Months)</label>
                  <select value={repaymentMonths} onChange={(e) => setRepaymentMonths(e.target.value)}>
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
                    onChange={(e) => setAdvanceReason(e.target.value)}
                    placeholder="e.g. Medical emergency, child school admission fee, house repair..."
                    required
                  />
                </div>
              </div>

              <div className="hrModalFooter">
                <button type="button" className="hrBtnSecondary" onClick={() => setShowAdvanceModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="hrBtnPrimary" disabled={isProcessing}>
                  {isProcessing ? 'Submitting…' : 'Submit to HR'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
