import React, { useState, useEffect } from 'react';
import {
  FileText,
  HelpCircle,
  Plus,
  Send,
  Download,
  Printer,
  CheckCircle,
  Clock,
  AlertCircle,
  Shield,
  X,
  MessageSquare,
  Award,
  CreditCard
} from 'lucide-react';
import { CompanyLetter, HrHelpdeskTicket, hrService } from '../hrService';
import { Employee, AttendanceRecord, LeaveRecord } from '../hrService';
import { api } from '../../../services/api';
import { SalaryAdvanceItem } from './PayrollCompensationTab';

interface Props {
  tickets: HrHelpdeskTicket[];
  currentRole: string;
  currentUserName?: string;
  onRefresh: () => void;
  notify: (msg: string) => void;
  currentUserId?: string;
  employees: Employee[];
  attendance: AttendanceRecord[];
  leaves: LeaveRecord[];
  switchTab: (tabKey: string) => void;
}

export const EmployeeSelfServiceTab: React.FC<Props> = ({
  tickets,
  currentRole,
  currentUserName,
  onRefresh,
  notify,
  currentUserId = 'emp-001',
  employees,
  attendance,
  leaves,
  switchTab
}) => {
  const [showLetterModal, setShowLetterModal] = useState(false);
  const [letterType, setLetterType] = useState('Salary Verification Letter');
  const [letterRecipient, setLetterRecipient] = useState('To Whom It May Concern');
  const [letterReason, setLetterReason] = useState('Personal bank account and credit evaluation');
  const [previewLetter, setPreviewLetter] = useState(false);
  const [issuedLetters, setIssuedLetters] = useState<CompanyLetter[]>([]);
  const [activeLetter, setActiveLetter] = useState<CompanyLetter | null>(null);
  const [generatingLetter, setGeneratingLetter] = useState(false);
  const [advances, setAdvances] = useState<SalaryAdvanceItem[]>([]);

  useEffect(() => {
    let isMounted = true;
    api<CompanyLetter[]>('/api/hr/letters')
      .then(res => {
        if (isMounted && Array.isArray(res)) setIssuedLetters(res);
      })
      .catch(() => {
        if (isMounted) setIssuedLetters(hrService.getLetters());
      });

    api<SalaryAdvanceItem[]>('/api/hr/payroll/advances')
      .then(res => {
        if (isMounted && Array.isArray(res) && res.length > 0) {
          setAdvances(res);
          res.forEach(item => hrService.saveSalaryAdvance(item));
          return;
        }
        const local = (hrService.getSalaryAdvances() || []) as SalaryAdvanceItem[];
        if (isMounted && local && local.length > 0) {
          setAdvances(local);
        }
      })
      .catch(() => {
        const local = (hrService.getSalaryAdvances() || []) as SalaryAdvanceItem[];
        if (isMounted) setAdvances(local);
      });

    return () => { isMounted = false; };
  }, []);

  const handleIssueLetter = async () => {
    if (!letterRecipient.trim() || !letterReason.trim()) {
      notify('Please enter the recipient and purpose before generating the letter.');
      return;
    }
    setGeneratingLetter(true);
    try {
      const created = await api<CompanyLetter>('/api/hr/letters', {
        method: 'POST',
        body: JSON.stringify({
          letter_type: letterType,
          recipient: letterRecipient.trim(),
          purpose: letterReason.trim(),
          department: currentEmployee?.department,
          employee_name: currentEmployee?.name || currentUserName,
        }),
      });
      setActiveLetter(created);
      setIssuedLetters(prev => [created, ...prev.filter(l => l.id !== created.id)]);
      hrService.saveLetter(created);
      setPreviewLetter(true);
      notify(`Official letter ${created.letterRef} generated and saved to database.`);
    } catch {
      const ref = `ARG-HR-${new Date().getFullYear()}-${String(issuedLetters.length + 101).padStart(4, '0')}`;
      const fallbackLetter: CompanyLetter = {
        id: 'let-' + Date.now(),
        letterRef: ref,
        employeeId: currentUserId,
        employeeName: currentEmployee?.name || currentUserName || 'Staff Member',
        department: currentEmployee?.department || 'General',
        letterType,
        recipient: letterRecipient.trim(),
        purpose: letterReason.trim(),
        signatoryName: 'Syed Ali Shah',
        signatoryTitle: 'Senior Administration & HR Officer',
        status: 'Issued',
        issuedAt: new Date().toISOString(),
      };
      setActiveLetter(fallbackLetter);
      setIssuedLetters(prev => [fallbackLetter, ...prev]);
      hrService.saveLetter(fallbackLetter);
      setPreviewLetter(true);
      notify(`Official letter ${ref} preview ready.`);
    } finally {
      setGeneratingLetter(false);
    }
  };

  // Helpdesk form
  const [showTicketModal, setShowTicketModal] = useState(false);
  const [ticketCategory, setTicketCategory] = useState<HrHelpdeskTicket['category']>('Payroll & Tax');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketDesc, setTicketDesc] = useState('');
  const [ticketPriority, setTicketPriority] = useState<HrHelpdeskTicket['priority']>('Medium');
  const [submittingTicket, setSubmittingTicket] = useState(false);
  const [ticketReplies, setTicketReplies] = useState<Record<string, string>>({});
  const [updatingTicketId, setUpdatingTicketId] = useState<string | null>(null);
  const [ticketOverrides, setTicketOverrides] = useState<Record<string, HrHelpdeskTicket>>({});

  const isEmployeeOnly = currentRole === 'EMPLOYEE';
  const isHrOperator = ['HR_OFFICER', 'HR_MANAGER', 'ADMIN', 'SUPERADMIN', 'CEO', 'CFO', 'FINANCE'].includes(currentRole);

  // Employee specific derived data (only for EMPLOYEE view)
  const currentEmployee = employees.find(e => e.id === currentUserId);
  const currentEmployeeName = currentEmployee?.name || currentUserName || 'Not available yet';
  const employeeAttendance = attendance.filter(a => a.employeeId === currentUserId);
  const totalLateCount = employeeAttendance.filter(a => a.lateMinutes > 0).length;
  const totalLateMinutes = employeeAttendance.reduce((sum, a) => sum + a.lateMinutes, 0);
  const leaveBalance = hrService.getLeaveBalance(currentUserId);
  const nextPayDate = hrService.getNextSalaryPayDate(currentUserId);
  const sickLeavesCount = leaves.filter(l => l.employeeId === currentUserId && l.leaveType === 'Sick Leave' && l.status === 'Approved').reduce((sum, l) => sum + l.totalDays, 0);

  // The backend scopes employee sessions to their own tickets and grants HR roles the team queue.
  const myTickets = Object.values({
    ...Object.fromEntries(tickets.map(ticket => [ticket.id, ticket])),
    ...ticketOverrides,
  }).sort((a, b) => Number(b.id) - Number(a.id));
  const latestTicket = myTickets[0];

  const handleTicketSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketSubject.trim() || !ticketDesc.trim()) {
      notify('Please enter ticket subject and description');
      return;
    }

    setSubmittingTicket(true);
    try {
      const createdTicket = await api<HrHelpdeskTicket>('/api/hr/helpdesk/tickets', {
        method: 'POST',
        body: JSON.stringify({
          category: ticketCategory,
          subject: ticketSubject.trim(),
          description: ticketDesc.trim(),
          priority: ticketPriority,
        }),
      });
      setTicketOverrides(current => ({ ...current, [createdTicket.id]: createdTicket }));
      notify('Your query was sent directly to HR. It will appear in your requests and the HR queue.');
      setShowTicketModal(false);
      setTicketSubject('');
      setTicketDesc('');
      await onRefresh();
    } catch (error) {
      notify(error instanceof Error ? `Helpdesk ticket could not be submitted: ${error.message}` : 'Helpdesk ticket could not be submitted');
    } finally {
      setSubmittingTicket(false);
    }
  };

  const updateTicket = async (ticket: HrHelpdeskTicket, status: 'In Progress' | 'Resolved') => {
    const resolutionNote = (ticketReplies[ticket.id] || '').trim();
    if (status === 'Resolved' && !resolutionNote) {
      notify('Add an HR response before resolving this ticket.');
      return;
    }
    setUpdatingTicketId(ticket.id);
    try {
      const updatedTicket = await api<HrHelpdeskTicket>(`/api/hr/helpdesk/tickets/${encodeURIComponent(ticket.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, resolution_note: resolutionNote || null }),
      });
      setTicketOverrides(current => ({ ...current, [updatedTicket.id]: updatedTicket }));
      notify(status === 'Resolved' ? 'HR response sent and ticket resolved.' : 'Ticket marked in progress.');
      await onRefresh();
    } catch (error) {
      notify(error instanceof Error ? `Ticket could not be updated: ${error.message}` : 'Ticket could not be updated');
    } finally {
      setUpdatingTicketId(null);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* ESS QUICK ACTIONS & SUMMARY */}
      {isEmployeeOnly ? (
        <div className="hrKpiGrid">
          <div className="hrKpiCard kpiBlue">
            <span className="hrKpiLabel">Staff Member</span>
            <span className="hrKpiValue">{currentEmployeeName}</span>
            <span className="hrKpiSub">{currentEmployee?.department ?? '—'} &bull; {currentEmployee?.designation ?? '—'} &bull; {currentEmployee?.location ?? '—'}</span>
          </div>
          <div className="hrKpiCard kpiGreen">
            <span className="hrKpiLabel">Available Annual Leaves</span>
            <span className="hrKpiValue">{leaveBalance?.annual?.pending ?? '—'} Days Remaining</span>
            <span className="hrKpiSub">Casual: {leaveBalance?.casual?.pending ?? '—'} Days &bull; Sick: {leaveBalance?.sick?.pending ?? '—'} Days</span>
          </div>
          <div className="hrKpiCard kpiAmber">
            <span className="hrKpiLabel">Next Salary Pay Date</span>
            <span className="hrKpiValue">{nextPayDate}</span>
            <span className="hrKpiSub">Based on your latest payroll record</span>
          </div>
          <div className="hrKpiCard kpiPurple">
            <span className="hrKpiLabel">My Support Requests</span>
            <span className="hrKpiValue">{myTickets.filter(t => t.status !== 'Resolved').length} Active Request(s)</span>
            <span className="hrKpiSub">{latestTicket ? `Latest: ${latestTicket.subject} · ${latestTicket.status}` : 'No requests submitted yet'}</span>
          </div>
          <div className="hrKpiCard kpiRed">
            <span className="hrKpiLabel">Late Arrivals</span>
            <span className="hrKpiValue">{totalLateCount}</span>
            <span className="hrKpiSub">Total late minutes: {totalLateMinutes}</span>
          </div>
          <div className="hrKpiCard kpiRed">
            <span className="hrKpiLabel">Sick Leaves Taken</span>
            <span className="hrKpiValue">{sickLeavesCount}</span>
            <span className="hrKpiSub">(approved)</span>
          </div>
        </div>
      ) : (
        <div className="hrKpiGrid">
          <div className="hrKpiCard kpiBlue">
            <span className="hrKpiLabel">Staff Member</span>
            <span className="hrKpiValue">{currentEmployeeName}</span>
            <span className="hrKpiSub">{currentEmployee?.department ?? '—'} &bull; {currentEmployee?.employmentType ?? '—'} &bull; {currentEmployee?.location ?? '—'}</span>
          </div>
          <div className="hrKpiCard kpiGreen">
            <span className="hrKpiLabel">Available Annual Leaves</span>
            <span className="hrKpiValue">{leaveBalance?.annual?.pending ?? 10} Days Remaining</span>
            <span className="hrKpiSub">Casual: {leaveBalance?.casual?.pending ?? 8} Days &bull; Sick: {leaveBalance?.sick?.pending ?? 4} Days</span>
          </div>
          <div className="hrKpiCard kpiAmber">
            <span className="hrKpiLabel">Next Salary Pay Date</span>
            <span className="hrKpiValue">{nextPayDate}</span>
            <span className="hrKpiSub">—</span>
          </div>
          <div className="hrKpiCard kpiPurple">
            <span className="hrKpiLabel">My Support Requests</span>
            <span className="hrKpiValue">{myTickets.filter(t => t.status !== 'Resolved').length} Active Request(s)</span>
            <span className="hrKpiSub">{latestTicket ? `Latest: ${latestTicket.subject} · ${latestTicket.status}` : 'No requests submitted yet'}</span>
          </div>
        </div>
      )}

      {/* ACTION DESK */}
      <div className="hrSectionCard" style={{ padding: '16px 20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '16px' }}>Letters, Requests & Help Center</h3>
            <p style={{ margin: '2px 0 0', fontSize: '13px', color: '#64748b' }}>
              Download official company letters, apply for salary advance, or message the HR team directly.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="button secondary"
              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
              onClick={() => switchTab('payroll')}
            >
              <CreditCard size={15} /> Apply for Salary Advance
            </button>
            <button
              type="button"
              className="button secondary"
              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
              onClick={() => setShowLetterModal(true)}
            >
              <FileText size={15} /> Request Official Letter
            </button>
            <button
              type="button"
              className="button primary"
              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
              onClick={() => setShowTicketModal(true)}
            >
              <Plus size={16} /> Ask HR / Submit Query
            </button>
          </div>
        </div>
      </div>

      {/* MY SALARY ADVANCE & LOAN REQUESTS (ESS VIEW) */}
      {advances.length > 0 && (
        <div className="hrSectionCard">
          <div className="hrSectionHead" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <CreditCard size={16} style={{ color: '#0284c7' }} />
                <h3 style={{ margin: 0 }}>My Salary Advance & Loan Requests</h3>
                <span className="hrBadge info" style={{ fontSize: '11px' }}>
                  {advances.length} {advances.length === 1 ? 'Request' : 'Requests'}
                </span>
              </div>
              <p style={{ margin: '3px 0 0', fontSize: '13px', color: '#64748b' }}>
                Track your submitted salary advances, repayment schedules, and HR approval status.
              </p>
            </div>
            <button
              type="button"
              className="button secondary"
              onClick={() => switchTab('payroll')}
              style={{ fontSize: '12px', display: 'flex', alignItems: 'center', gap: '5px' }}
            >
              <CreditCard size={13} /> View Full Details in Payroll
            </button>
          </div>

          <div className="hrTableContainer">
            <table className="hrTable">
              <thead>
                <tr>
                  <th style={{ minWidth: '95px' }}>Advance No</th>
                  <th style={{ minWidth: '110px' }}>Amount (PKR)</th>
                  <th style={{ minWidth: '200px' }}>Purpose / Reason</th>
                  <th style={{ minWidth: '130px' }}>Repayment Plan</th>
                  <th style={{ minWidth: '110px' }}>Remaining Balance</th>
                  <th style={{ minWidth: '100px' }}>Status</th>
                  <th style={{ minWidth: '120px' }}>Sign-off</th>
                </tr>
              </thead>
              <tbody>
                {advances.map(a => (
                  <tr key={a.id}>
                    <td><strong style={{ color: '#0284c7' }}>{a.advance_no || `ADV-${a.id}`}</strong></td>
                    <td><strong>PKR {a.amount.toLocaleString()}</strong></td>
                    <td style={{ fontSize: '12px' }}>{a.purpose}</td>
                    <td style={{ fontSize: '12px' }}>
                      <strong>{a.repayment_months} Months</strong>
                      <br />
                      <small style={{ color: '#64748b' }}>PKR {a.monthly_deduction.toLocaleString()}/mo</small>
                    </td>
                    <td style={{ color: '#b91c1c', fontWeight: 600 }}>PKR {a.remaining_balance.toLocaleString()}</td>
                    <td>
                      <span className={`hrBadge ${a.status === 'Disbursed' ? 'success' : a.status === 'Approved' ? 'info' : a.status === 'Rejected' ? 'danger' : 'warning'}`}>
                        {a.status}
                      </span>
                    </td>
                    <td style={{ fontSize: '12px', color: '#64748b' }}>
                      {a.approved_by ? `Approved by ${a.approved_by}` : a.status === 'Rejected' ? 'Declined by HR' : 'Pending Review'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* OFFICIAL LETTERS & CERTIFICATES */}
      <div className="hrSectionCard">
        <div className="hrSectionHead">
          <div>
            <h3>Official Company Letters</h3>
            <p>Instant letters with official company seal and signature.</p>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
          {[
            { title: 'Salary Verification Letter', desc: 'Addressed to commercial banks or embassies showing monthly earnings', tag: 'Instant Download', color: '#2563eb' },
            { title: 'Employment Certificate (Bonafide)', desc: 'Certifies date of joining, current designation, and active status', tag: 'Instant Download', color: '#059669' },
            { title: 'Embassy / Visa No Objection Certificate (NOC)', desc: 'Official company consent for international travel', tag: 'HR Stamped', color: '#7c3aed' },
            { title: 'Experience & Relieving Certificate', desc: 'Standard service certificate upon successful tenure completion', tag: 'On Exit', color: '#d97706' }
          ].map(letItem => (
            <div
              key={letItem.title}
              style={{
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: '14px',
                padding: '18px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                boxShadow: '0 2px 8px rgba(0,0,0,0.02)',
                transition: 'all 0.2s ease',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                <strong style={{ fontSize: '14px', color: '#0f172a', fontWeight: 700 }}>{letItem.title}</strong>
                <span className="hrBadge info" style={{ fontSize: '10px' }}>{letItem.tag}</span>
              </div>
              <p style={{ margin: 0, fontSize: '12px', color: '#64748b', lineHeight: 1.45 }}>{letItem.desc}</p>
              <div style={{ marginTop: 'auto', paddingTop: '10px', borderTop: '1px solid #f1f5f9' }}>
                <button
                  type="button"
                  className="button secondary"
                  style={{ width: '100%', padding: '7px 12px', fontSize: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', borderRadius: '8px' }}
                  onClick={() => {
                    setLetterType(letItem.title);
                    setActiveLetter(null);
                    setPreviewLetter(false);
                    setShowLetterModal(true);
                  }}
                >
                  <Download size={13} /> Generate Document
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* ISSUED LETTERS REGISTER */}
        {issuedLetters.length > 0 && (
          <div style={{ marginTop: '20px', borderTop: '1px solid #e2e8f0', paddingTop: '16px' }}>
            <h4 style={{ margin: '0 0 10px 0', fontSize: '14px', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <FileText size={15} color="#123f91" /> My Issued Letters & Certificates ({issuedLetters.length})
            </h4>
            <div className="hrTableContainer">
              <table className="hrTable">
                <thead>
                  <tr>
                    <th>Ref No</th>
                    <th>Document Type</th>
                    <th>Addressed To</th>
                    <th>Purpose</th>
                    <th>Issued Date</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {issuedLetters.map(letRecord => (
                    <tr key={letRecord.id}>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <strong style={{ color: '#123f91' }}>{letRecord.letterRef}</strong>
                      </td>
                      <td>
                        <strong>{letRecord.letterType}</strong>
                      </td>
                      <td>
                        <span style={{ fontSize: '12px' }}>{letRecord.recipient}</span>
                      </td>
                      <td style={{ maxWidth: '240px', fontSize: '12px', color: '#64748b' }}>
                        {letRecord.purpose}
                      </td>
                      <td style={{ whiteSpace: 'nowrap', fontSize: '12px' }}>
                        {new Date(letRecord.issuedAt).toLocaleDateString()}
                      </td>
                      <td>
                        <span className="hrBadge success" style={{ fontSize: '10px' }}>
                          {letRecord.status}
                        </span>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <button
                          type="button"
                          className="button secondary"
                          style={{ padding: '4px 8px', fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                          onClick={() => {
                            setActiveLetter(letRecord);
                            setLetterType(letRecord.letterType);
                            setLetterRecipient(letRecord.recipient);
                            setLetterReason(letRecord.purpose);
                            setPreviewLetter(true);
                            setShowLetterModal(true);
                          }}
                        >
                          <Printer size={11} /> View / Print
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* CONFIDENTIAL HR HELPDESK & GRIEVANCES TABLE */}
      <div className="hrSectionCard">
        <div className="hrSectionHead">
          <div>
            <h3>{isEmployeeOnly ? 'My HR Helpdesk Tickets & Requests' : 'All Employee Helpdesk Tickets & Grievances'}</h3>
            <p>Direct communication channel with HR Operations and Management.</p>
          </div>
        </div>

        <div className="hrTableContainer">
          <table className="hrTable">
            <thead>
              <tr>
                <th style={{ minWidth: '95px' }}>Ticket No</th>
                <th style={{ minWidth: '130px' }}>Employee</th>
                <th style={{ minWidth: '130px' }}>Category</th>
                <th style={{ minWidth: '260px' }}>Subject & Details</th>
                <th style={{ minWidth: '85px' }}>Priority</th>
                <th style={{ minWidth: '140px' }}>Submitted On</th>
                <th style={{ minWidth: '100px' }}>Status</th>
                <th style={{ minWidth: '180px' }}>Resolution Notes</th>
                {isHrOperator && <th style={{ minWidth: '240px' }}>HR Actions</th>}
              </tr>
            </thead>
            <tbody>
              {myTickets.map(tkt => (
                <tr key={tkt.id}>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <strong style={{ color: '#123f91' }}>{tkt.ticketNo}</strong>
                  </td>
                  <td>
                    <strong>{tkt.employeeName}</strong>
                    <br />
                    <small style={{ color: '#64748b' }}>{tkt.department}</small>
                  </td>
                  <td>
                    <span className="hrBadge neutral">{tkt.category}</span>
                  </td>
                  <td style={{ minWidth: '260px', maxWidth: '360px', whiteSpace: 'normal', wordBreak: 'break-word' }}>
                    <strong style={{ display: 'block', marginBottom: '3px', color: '#0f172a' }}>{tkt.subject}</strong>
                    <small style={{ color: '#64748b', display: 'block', lineHeight: '1.45', whiteSpace: 'normal' }}>
                      {tkt.description}
                    </small>
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <span className={`hrBadge ${tkt.priority === 'High' || tkt.priority === 'Urgent' ? 'danger' : 'info'}`}>
                      {tkt.priority}
                    </span>
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <small style={{ color: '#64748b' }}>{tkt.createdAt}</small>
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <span className={`hrBadge ${tkt.status === 'Resolved' ? 'success' : 'warning'}`}>
                      {tkt.status}
                    </span>
                  </td>
                  <td style={{ minWidth: '180px', maxWidth: '280px', whiteSpace: 'normal', wordBreak: 'break-word' }}>
                    {tkt.resolutionNote ? (
                      <span style={{ fontSize: '12px', color: '#059669', display: 'block', lineHeight: '1.45', whiteSpace: 'normal' }}>
                        {tkt.resolutionNote}
                      </span>
                    ) : (
                      <span style={{ fontSize: '12px', color: '#d97706', whiteSpace: 'nowrap' }}>
                        Waiting for HR response
                      </span>
                    )}
                  </td>
                  {isHrOperator && (
                    <td style={{ minWidth: '240px' }}>
                      {tkt.status !== 'Resolved' ? (
                        <div style={{ display: 'grid', gap: '6px' }}>
                          <textarea
                            rows={2}
                            value={ticketReplies[tkt.id] ?? tkt.resolutionNote ?? ''}
                            onChange={event => setTicketReplies(current => ({ ...current, [tkt.id]: event.target.value }))}
                            placeholder="Write a response for the employee"
                          />
                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                            {tkt.status === 'Open' && (
                              <button type="button" className="button secondary" disabled={updatingTicketId === tkt.id}
                                onClick={() => void updateTicket(tkt, 'In Progress')}>
                                Start handling
                              </button>
                            )}
                            <button type="button" className="button primary" disabled={updatingTicketId === tkt.id}
                              onClick={() => void updateTicket(tkt, 'Resolved')}>
                              {updatingTicketId === tkt.id ? 'Saving…' : 'Send & resolve'}
                            </button>
                          </div>
                        </div>
                      ) : <span className="hrBadge success">Resolved</span>}
                    </td>
                  )}
                </tr>
              ))}
              {myTickets.length === 0 && (
                <tr><td colSpan={isHrOperator ? 9 : 8} style={{ padding: '22px', textAlign: 'center', color: '#64748b' }}>
                  {isEmployeeOnly ? 'You have not submitted any HR requests yet.' : 'No employee requests have reached HR yet.'}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL: OFFICIAL LETTER PREVIEW & GENERATION */}
      {showLetterModal && (
        <div className="hrModalOverlay" onClick={() => setShowLetterModal(false)}>
          <div className="hrModalContent" style={{ maxWidth: '650px' }} onClick={e => e.stopPropagation()}>
            <div className="hrModalHeader">
              <h3>Generate Official Company Letter</h3>
              <button type="button" onClick={() => setShowLetterModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>

            <div className="hrModalBody">
              {!previewLetter ? (
                <>
                  <div className="hrFormGroup">
                    <label>Document Type *</label>
                    <select value={letterType} onChange={e => setLetterType(e.target.value)}>
                      <option value="Salary Verification Letter">Salary Verification Letter</option>
                      <option value="Employment Certificate (Bonafide)">Employment Certificate (Bonafide)</option>
                      <option value="Embassy / Visa No Objection Certificate (NOC)">Embassy / Visa No Objection Certificate (NOC)</option>
                      <option value="Experience & Relieving Certificate">Experience Certificate</option>
                    </select>
                  </div>

                  <div className="hrFormGroup">
                    <label>Addressed To (Recipient Organization) *</label>
                    <input
                      type="text"
                      value={letterRecipient}
                      onChange={e => setLetterRecipient(e.target.value)}
                      placeholder="e.g. The Manager, Meezan Bank Limited OR Visa Officer, Embassy of Turkey"
                      required
                    />
                  </div>

                  <div className="hrFormGroup">
                    <label>Purpose of Request *</label>
                    <input
                      type="text"
                      value={letterReason}
                      onChange={e => setLetterReason(e.target.value)}
                      placeholder="e.g. Applying for auto lease / official conference travel"
                      required
                    />
                  </div>
                </>
              ) : (
                <div style={{ background: '#fff', border: '1px solid #cbd5e1', padding: '24px', borderRadius: '6px', fontSize: '13px', lineHeight: '1.6', color: '#0f172a' }}>
                  <div style={{ borderBottom: '2px solid #123f91', paddingBottom: '12px', marginBottom: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                      <strong style={{ fontSize: '16px', color: '#123f91', letterSpacing: '0.5px' }}>ARG TEXTILES (PVT) LIMITED</strong>
                      <p style={{ margin: '2px 0 0 0', fontSize: '11px', color: '#64748b' }}>Industrial Area, Kot Lakhpat, Lahore &bull; UAN: +92 42 111-ARG-ERP</p>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span style={{ fontSize: '12px', fontWeight: 700, color: '#123f91', display: 'block' }}>
                        Ref: {activeLetter?.letterRef || 'ARG-HR-2026-PENDING'}
                      </span>
                      <small style={{ color: '#64748b' }}>
                        Date: {activeLetter ? new Date(activeLetter.issuedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </small>
                    </div>
                  </div>

                  <p style={{ margin: '0 0 10px 0' }}><b>{activeLetter?.recipient || letterRecipient}</b></p>
                  <p style={{ margin: '0 0 16px 0' }}><u><b>SUBJECT: {(activeLetter?.letterType || letterType).toUpperCase()}</b></u></p>

                  <p>
                    This is to formally certify that <b>{currentEmployee?.name ?? (activeLetter?.employeeName || currentUserName || 'the employee')}</b>{currentEmployee?.cnic ? <> (CNIC: {currentEmployee.cnic})</> : null} is a bonafide {currentEmployee?.employmentType ?? 'current'} employee of ARG Textiles (Pvt) Limited, currently working as <b>{currentEmployee?.designation ?? '—'}</b> in our {currentEmployee?.department ?? (activeLetter?.department || '—')} Department since <b>{currentEmployee?.joiningDate ? new Date(`${currentEmployee.joiningDate}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}</b>.
                  </p>
                  <p>
                    His current gross remuneration is <b>PKR {currentEmployee?.baseSalary?.toLocaleString() ?? '—'}/-</b> per month. His employment status with our organization is <b>{currentEmployee?.status ?? 'Active'}</b>.
                  </p>
                  <p>
                    This certificate is being issued upon his specific request for <i>{activeLetter?.purpose || letterReason}</i> without any financial liability or third-party guarantee on part of the company.
                  </p>

                  <div style={{ marginTop: '28px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
                    <div>
                      <p style={{ margin: 0, fontWeight: 700 }}>Syed Ali Shah</p>
                      <small style={{ color: '#64748b' }}>Senior Administration & HR Officer</small>
                    </div>
                    <div style={{ border: '1px dashed #cbd5e1', padding: '10px 14px', borderRadius: '4px', textAlign: 'center' }}>
                      <span className="hrBadge success" style={{ fontSize: '10px' }}>OFFICIAL COMPANY SEAL</span>
                      <small style={{ display: 'block', fontSize: '9px', color: '#64748b', marginTop: '2px' }}>ARG Textiles Lahore</small>
                    </div>
                  </div>

                  <div style={{ marginTop: '20px', borderTop: '1px solid #f1f5f9', paddingTop: '8px', fontSize: '10px', color: '#94a3b8', textAlign: 'center' }}>
                    This document is digitally registered in ARG ERP. For verification, contact hr@argtextiles.com quoting Ref: {activeLetter?.letterRef || 'ARG-HR-2026-PENDING'}.
                  </div>
                </div>
              )}
            </div>

            <div className="hrModalFooter">
              {!previewLetter ? (
                <>
                  <button type="button" className="button secondary" onClick={() => setShowLetterModal(false)}>
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="button primary"
                    disabled={generatingLetter}
                    onClick={handleIssueLetter}
                  >
                    {generatingLetter ? 'Generating…' : 'Generate & Issue Official Letter'}
                  </button>
                </>
              ) : (
                <>
                  <button type="button" className="button secondary" onClick={() => { setPreviewLetter(false); setActiveLetter(null); }}>
                    New Request
                  </button>
                  <button
                    type="button"
                    className="button primary"
                    onClick={() => {
                      const printable = window.open('', '_blank');
                      if (!printable) {
                        notify('Please allow pop-ups to print or save your letter as PDF.');
                        return;
                      }
                      const content = document.querySelector('.hrModalBody');
                      printable.document.write(`<!doctype html><html><head><title>${activeLetter?.letterType || letterType} - ${activeLetter?.letterRef || ''}</title><style>body{font:14px Arial,sans-serif;line-height:1.6;padding:40px;color:#0f172a}button{display:none}@media print{@page{margin:20mm}}</style></head><body>${content?.innerHTML ?? ''}<script>window.onload=()=>window.print()<\/script></body></html>`);
                      printable.document.close();
                      notify('Print dialog opened. Choose Save as PDF to download the letter.');
                    }}
                    style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                  >
                    <Download size={14} /> Download Stamped PDF
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: SUBMIT HELPDESK TICKET */}
      {showTicketModal && (
        <div className="hrModalOverlay" onClick={() => setShowTicketModal(false)}>
          <div className="hrModalContent" onClick={e => e.stopPropagation()}>
            <form onSubmit={handleTicketSubmit}>
              <div className="hrModalHeader">
                <h3>Submit HR Query or Workplace Grievance</h3>
                <button type="button" onClick={() => setShowTicketModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                  <X size={18} />
                </button>
              </div>

              <div className="hrModalBody">
                <div className="hrFormGroup">
                  <label>Inquiry Category *</label>
                  <select value={ticketCategory} onChange={e => setTicketCategory(e.target.value as any)}>
                    <option value="Payroll & Tax">Payroll & Tax Deduction Discrepancy</option>
                    <option value="Leaves & Attendance">Leaves Accrual & Missed Attendance</option>
                    <option value="Company Letters">Letter / Embassy NOC Issuance</option>
                    <option value="Benefits & Insurance">Jubilee Health Insurance Card / Claims</option>
                    <option value="Workplace Conduct">Workplace Conduct & Confidential Grievance</option>
                    <option value="General Query">General HR Policy Query</option>
                  </select>
                </div>

                <div className="hrFormGroup">
                  <label>Priority Level</label>
                  <select value={ticketPriority} onChange={e => setTicketPriority(e.target.value as any)}>
                    <option value="Low">Low (General Information)</option>
                    <option value="Medium">Medium (Standard Request - 24hr SLA)</option>
                    <option value="High">High (Immediate Payroll / Medical Issue)</option>
                    <option value="Urgent">Urgent (Confidential Grievance / Critical)</option>
                  </select>
                </div>

                <div className="hrFormGroup">
                  <label>Subject *</label>
                  <input
                    type="text"
                    value={ticketSubject}
                    onChange={e => setTicketSubject(e.target.value)}
                    placeholder="Brief summary of your query or grievance..."
                    required
                  />
                </div>

                <div className="hrFormGroup">
                  <label>Detailed Description & Facts *</label>
                  <textarea
                    rows={4}
                    value={ticketDesc}
                    onChange={e => setTicketDesc(e.target.value)}
                    placeholder="Describe specific dates, amounts, or individuals involved..."
                    required
                  />
                  <small style={{ color: '#64748b' }}>All grievance submissions are strictly encrypted and confidential.</small>
                </div>
              </div>

              <div className="hrModalFooter">
                <button type="button" className="button secondary" disabled={submittingTicket} onClick={() => setShowTicketModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="button primary" disabled={submittingTicket}>
                  {submittingTicket ? 'Submitting…' : 'Submit Ticket to HR'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
