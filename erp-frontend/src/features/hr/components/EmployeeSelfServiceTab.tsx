import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  FileText,
  HelpCircle,
  Plus,
  Download,
  X,
  Search,
  CheckCircle,
} from 'lucide-react';
import {
  CompanyLetter,
  HrHelpdeskTicket,
  hrService,
  Employee,
  AttendanceRecord,
  LeaveRecord,
  EmployeeAppraisal,
  TrainingProgram,
} from '../hrService';
import { api } from '../../../services/api';
import {
  OfficialLetterheadSheet,
  OFFICIAL_COMPANY_EMAIL,
  OFFICIAL_COMPANY_NAME,
  printOfficialSheetElement
} from '../../../components/OfficialLetterhead';
import {
  HrGovernanceFormRecord,
  createGovernanceForm,
  fetchGovernanceForms,
  printGovernanceForm,
} from './HrGovernanceFormsShared';
import { SalaryAdvanceItem } from './PayrollCompensationTab';
import {
  HrPageHeader,
  HrMetricStrip,
  HrSubNav,
  HrFilterToolbar,
  HrPagination,
  HrEmptyState,
} from './HrUiPrimitives';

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
  appraisals?: EmployeeAppraisal[];
  trainings?: TrainingProgram[];
  switchTab: (tabKey: string) => void;
  workspaceControls?: React.ReactNode;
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
  switchTab,
  workspaceControls,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'tickets' | 'letters' | 'advances' | 'undertakings'>('tickets');

  // Undertakings Pack (F04, F05, F06, F07, F08, F14)
  const UNDERTAKINGS_DEFS = [
    {
      code: 'ARG-HR-F04',
      title: '4. Background Verification Consent Form',
      summary: 'Consent to identity, education, employment history, reference, and role-relevant security verification checks.',
      declarationText:
        'I hereby give my free and informed consent to Al-Rahim Group of Companies (and its authorised agents) to conduct pre-employment and, where justified by role, ongoing background verification checks. I confirm that I have not been asked to disclose personal passwords and original CNIC/passport will not be retained.',
    },
    {
      code: 'ARG-HR-F05',
      title: '5. Confidentiality & Non-Disclosure Agreement (NDA)',
      summary: 'Protect Group commercial, technical, client, supplier, IT, and employee confidential information (survives 3 years).',
      declarationText:
        'I undertake to hold all Confidential Information belonging to Al-Rahim Group of Companies, its clients, partners, and employees in strict confidence, use it solely for authorised duties, never disclose it without prior written authorisation, and return/delete all copies upon separation.',
    },
    {
      code: 'ARG-HR-F06',
      title: '6. Conflict of Interest Declaration',
      summary: 'Disclose any actual, potential, or perceived personal, family, or financial conflict of interest.',
      declarationText:
        'I declare that I have disclosed any actual, potential, or perceived conflict of interest arising from personal, family, financial, or other relationships that could affect my objectivity at Al-Rahim Group of Companies, and I undertake to update this promptly if circumstances change.',
    },
    {
      code: 'ARG-HR-F07',
      title: '7. IT & Information Security Undertaking',
      summary: 'Comply with password hygiene, authorised software/device rules, data protection, and system monitoring policies.',
      declarationText:
        'I acknowledge that Group IT systems, networks, devices, email, and data are granted solely for authorised business purposes. I undertake to use strong unique passwords, never share credentials or install unauthorised software, protect confidential data, and return all devices/credentials on separation.',
    },
    {
      code: 'ARG-HR-F08',
      title: '8. Employee Code of Conduct Acknowledgement',
      summary: 'Confirm receipt and compliance with ARG HR Governance Framework, Workplace Etiquette, and Anti-Harassment provisions.',
      declarationText:
        'I confirm that I have received, read, and understood the ARG HR Governance Framework (including Code of Conduct, Workplace Etiquette, Disciplinary Policy, and Anti-Harassment provisions) and the Employee Handbook, and agree to comply with all applicable policies.',
    },
    {
      code: 'ARG-HR-F14',
      title: '14. CCTV Monitoring & Privacy Notice Acknowledgement',
      summary: 'Acknowledge designated security CCTV monitoring (never in private areas) and lawful access controls.',
      declarationText:
        'I acknowledge that Al-Rahim Group of Companies operates CCTV cameras in designated areas for security, safety, access control, and incident investigation (excluding bathrooms, changing rooms, and prayer areas), with restricted access and lawful review controls.',
    },
  ];
  const [undertakingRecords, setUndertakingRecords] = useState<HrGovernanceFormRecord[]>([]);
  const [selectedUndertaking, setSelectedUndertaking] = useState<(typeof UNDERTAKINGS_DEFS)[number] | null>(null);
  const [undertakingCnic, setUndertakingCnic] = useState('');
  const [coiHasConflict, setCoiHasConflict] = useState<'none' | 'declared'>('none');
  const [coiDetails, setCoiDetails] = useState('');
  const [undertakingAgreed, setUndertakingAgreed] = useState(true);
  const [savingUndertaking, setSavingUndertaking] = useState(false);

  const loadUndertakings = async () => {
    const all = await fetchGovernanceForms();
    const codes = new Set(UNDERTAKINGS_DEFS.map((d) => d.code));
    setUndertakingRecords(all.filter((r) => codes.has(r.form_code)));
  };

  useEffect(() => {
    loadUndertakings();
  }, []);

  // Letters state
  const [showLetterModal, setShowLetterModal] = useState(false);
  const [letterType, setLetterType] = useState('Salary Verification Letter');
  const [letterRecipient, setLetterRecipient] = useState('To Whom It May Concern');
  const [letterReason, setLetterReason] = useState('Personal bank account and credit evaluation');
  const [previewLetter, setPreviewLetter] = useState(false);
  const [issuedLetters, setIssuedLetters] = useState<CompanyLetter[]>([]);
  const [activeLetter, setActiveLetter] = useState<CompanyLetter | null>(null);
  const [generatingLetter, setGeneratingLetter] = useState(false);
  const letterSheetRef = useRef<HTMLDivElement>(null);

  // Advances state
  const [advances, setAdvances] = useState<SalaryAdvanceItem[]>([]);

  // Helpdesk state
  const [showTicketModal, setShowTicketModal] = useState(false);
  const [ticketCategory, setTicketCategory] = useState<HrHelpdeskTicket['category']>('Payroll & Tax');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketDesc, setTicketDesc] = useState('');
  const [ticketPriority, setTicketPriority] = useState<HrHelpdeskTicket['priority']>('Medium');
  const [submittingTicket, setSubmittingTicket] = useState(false);
  const [ticketReplies, setTicketReplies] = useState<Record<string, string>>({});
  const [updatingTicketId, setUpdatingTicketId] = useState<string | null>(null);
  const [ticketOverrides, setTicketOverrides] = useState<Record<string, HrHelpdeskTicket>>({});

  // Filtering & pagination
  const [ticketSearch, setTicketSearch] = useState('');
  const [ticketStatusFilter, setTicketStatusFilter] = useState<'ALL' | 'OPEN' | 'RESOLVED'>('ALL');
  const [ticketPage, setTicketPage] = useState(1);
  const pageSize = 10;

  useEffect(() => {
    let isMounted = true;
    api<CompanyLetter[]>('/api/hr/letters')
      .then((res) => {
        if (isMounted && Array.isArray(res)) setIssuedLetters(res);
      })
      .catch(() => {
        if (isMounted) setIssuedLetters(hrService.getLetters());
      });

    api<SalaryAdvanceItem[]>('/api/hr/payroll/advances')
      .then((res) => {
        if (isMounted && Array.isArray(res) && res.length > 0) {
          setAdvances(res);
          res.forEach((item) => hrService.saveSalaryAdvance(item));
          return;
        }
        const local = (hrService.getSalaryAdvances() || []) as SalaryAdvanceItem[];
        if (isMounted && local.length > 0) setAdvances(local);
      })
      .catch(() => {
        const local = (hrService.getSalaryAdvances() || []) as SalaryAdvanceItem[];
        if (isMounted) setAdvances(local);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const isEmployeeOnly = currentRole === 'EMPLOYEE';
  const isHrOperator = ['HR_OFFICER', 'HR_MANAGER', 'ADMIN', 'SUPERADMIN', 'CEO', 'CFO', 'FINANCE'].includes(currentRole);

  const currentEmployee =
    employees.find((e) => e.id === currentUserId) ||
    employees.find((e) => e.name.toLowerCase() === (activeLetter?.employeeName || currentUserName || '').toLowerCase()) ||
    employees.find((e) => (currentUserName || '').toLowerCase().includes(e.name.toLowerCase().split(' ')[0]));
  const employeeAttendance = attendance.filter((a) => a.employeeId === currentUserId);
  const totalLateCount = employeeAttendance.filter((a) => a.lateMinutes > 0).length;
  const totalLateMinutes = employeeAttendance.reduce((sum, a) => sum + a.lateMinutes, 0);
  const leaveBalance = hrService.getLeaveBalance(currentUserId);
  const totalLeaveRemaining =
    (leaveBalance?.annual?.pending ?? 0) + (leaveBalance?.casual?.pending ?? 0) + (leaveBalance?.sick?.pending ?? 0);
  const nextPayDate = hrService.getNextSalaryPayDate(currentUserId);

  const myTickets = useMemo(() => {
    return Object.values({
      ...Object.fromEntries(tickets.map((t) => [t.id, t])),
      ...ticketOverrides,
    }).sort((a, b) => Number(b.id) - Number(a.id));
  }, [tickets, ticketOverrides]);

  const filteredTickets = useMemo(() => {
    return myTickets.filter((t) => {
      const q = ticketSearch.toLowerCase();
      const matchQuery =
        !q ||
        t.subject.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        (t.employeeName || '').toLowerCase().includes(q);
      if (!matchQuery) return false;
      if (ticketStatusFilter === 'OPEN') return t.status !== 'Resolved';
      if (ticketStatusFilter === 'RESOLVED') return t.status === 'Resolved';
      return true;
    });
  }, [myTickets, ticketSearch, ticketStatusFilter]);

  const ticketTotalPages = Math.max(1, Math.ceil(filteredTickets.length / pageSize));
  const pagedTickets = useMemo(
    () => filteredTickets.slice((ticketPage - 1) * pageSize, ticketPage * pageSize),
    [filteredTickets, ticketPage]
  );

  const openTicketCount = myTickets.filter((t) => t.status !== 'Resolved').length;
  const resolvedTicketCount = myTickets.filter((t) => t.status === 'Resolved').length;

  const openLetterModalForType = (type: string) => {
    setLetterType(type);
    setActiveLetter(null);
    setPreviewLetter(false);
    setShowLetterModal(true);
  };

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
      setIssuedLetters((prev) => [created, ...prev.filter((l) => l.id !== created.id)]);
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
      setIssuedLetters((prev) => [fallbackLetter, ...prev]);
      hrService.saveLetter(fallbackLetter);
      setPreviewLetter(true);
      notify(`Official letter ${ref} preview ready.`);
    } finally {
      setGeneratingLetter(false);
    }
  };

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
      setTicketOverrides((current) => ({ ...current, [createdTicket.id]: createdTicket }));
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
      setTicketOverrides((current) => ({ ...current, [updatedTicket.id]: updatedTicket }));
      notify(status === 'Resolved' ? 'HR response sent and ticket resolved.' : 'Ticket marked in progress.');
      await onRefresh();
    } catch (error) {
      notify(error instanceof Error ? `Ticket could not be updated: ${error.message}` : 'Ticket could not be updated');
    } finally {
      setUpdatingTicketId(null);
    }
  };

  return (
    <>
      <HrPageHeader
        eyebrow={isEmployeeOnly ? 'Employee Self-Service' : 'HR Service Desk'}
        title={isEmployeeOnly ? 'My Staff Portal' : 'Staff Portal & Helpdesk'}
        subtitle={
          isEmployeeOnly
            ? 'Submit HR queries, generate official employment letters, and track advance requests.'
            : 'Manage employee helpdesk tickets, company letter issuance, and advance requests.'
        }
        actions={
          <>
            <button type="button" className="hrBtnSecondary" onClick={() => openLetterModalForType('Salary Verification Letter')}>
              <FileText size={14} /> Request Official Letter
            </button>
            <button type="button" className="hrBtnPrimary" onClick={() => setShowTicketModal(true)}>
              <Plus size={14} /> Ask HR / New Ticket
            </button>
          </>
        }
        workspaceControls={workspaceControls}
      />

      {isEmployeeOnly ? (
        <HrMetricStrip
          items={[
            {
              label: 'Late Arrivals (Month)',
              value: `${totalLateCount}`,
              hint: `${totalLateMinutes} cumulative mins`,
              tone: totalLateCount > 2 ? 'warning' : 'neutral',
            },
            {
              label: 'Leave Balance',
              value: `${totalLeaveRemaining} days`,
              hint: 'Annual · Casual · Sick available',
              tone: 'primary',
            },
            {
              label: 'Next Salary Date',
              value: nextPayDate,
              hint: 'Direct IBAN payroll transfer',
              tone: 'success',
            },
            {
              label: 'Open HR Tickets',
              value: openTicketCount,
              hint: `${resolvedTicketCount} resolved on record`,
              tone: openTicketCount > 0 ? 'warning' : 'neutral',
            },
          ]}
        />
      ) : (
        <HrMetricStrip
          items={[
            {
              label: 'Open HR Requests',
              value: openTicketCount,
              hint: 'Awaiting HR action or reply',
              tone: openTicketCount > 0 ? 'warning' : 'neutral',
            },
            {
              label: 'Resolved Tickets',
              value: resolvedTicketCount,
              hint: 'Closed support inquiries',
              tone: 'success',
            },
            {
              label: 'Official Letters Issued',
              value: issuedLetters.length,
              hint: 'Digitally stamped registry',
              tone: 'primary',
            },
            {
              label: 'Advances & Loans',
              value: advances.length,
              hint: `${advances.filter((a) => a.status === 'Pending Approval').length} pending review`,
              tone: 'neutral',
            },
          ]}
        />
      )}

      <HrSubNav
        tabs={[
          { id: 'tickets', label: 'HR Helpdesk Queue', count: myTickets.length },
          { id: 'letters', label: 'Official Company Letters', count: issuedLetters.length },
          { id: 'advances', label: 'Salary Advances & Loans', count: advances.length },
          { id: 'undertakings', label: 'Undertakings (F04–F08, F14)', count: undertakingRecords.length },
        ]}
        activeTab={activeSubTab}
        onChange={(id) => setActiveSubTab(id as typeof activeSubTab)}
        rightSlot={
          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="button" className="hrBtnGhost hrBtnSm" onClick={() => switchTab('performance')}>
              Performance Reviews
            </button>
            <button type="button" className="hrBtnGhost hrBtnSm" onClick={() => switchTab('training')}>
              Training &amp; Skills
            </button>
          </div>
        }
      />

      {activeSubTab === 'tickets' && (
        <section className="hrPanel">
          <HrFilterToolbar
            left={
              <>
                <div className="hrSearchField">
                  <Search size={14} />
                  <input
                    type="text"
                    value={ticketSearch}
                    onChange={(e) => {
                      setTicketSearch(e.target.value);
                      setTicketPage(1);
                    }}
                    placeholder="Search tickets by subject, category, or employee..."
                  />
                </div>
                <select
                  className="hrSelectCompact"
                  value={ticketStatusFilter}
                  onChange={(e) => {
                    setTicketStatusFilter(e.target.value as typeof ticketStatusFilter);
                    setTicketPage(1);
                  }}
                >
                  <option value="ALL">All Statuses</option>
                  <option value="OPEN">Open / In Progress</option>
                  <option value="RESOLVED">Resolved</option>
                </select>
              </>
            }
            right={
              <button type="button" className="hrBtnSecondary hrBtnSm" onClick={() => setShowTicketModal(true)}>
                <HelpCircle size={13} /> Submit Ticket
              </button>
            }
          />

          {pagedTickets.length === 0 ? (
            <HrEmptyState
              title="No HR helpdesk tickets found"
              description={
                isEmployeeOnly
                  ? 'You have not submitted any HR support queries matching the current filter.'
                  : 'No employee tickets match your current search or filter criteria.'
              }
              action={
                <button type="button" className="hrBtnPrimary hrBtnSm" onClick={() => setShowTicketModal(true)}>
                  New Support Query
                </button>
              }
            />
          ) : (
            <div className="hrTableWrap">
              <table className="hrDataTable">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Employee</th>
                    <th>Category</th>
                    <th>Subject &amp; Details</th>
                    <th>Priority</th>
                    <th>Submitted</th>
                    <th>Status</th>
                    <th>HR Response</th>
                    {isHrOperator && <th>Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {pagedTickets.map((tkt) => (
                    <tr key={tkt.id}>
                      <td className="nowrap"><strong>{tkt.ticketNo || `#${tkt.id}`}</strong></td>
                      <td className="nowrap">{tkt.employeeName || 'Staff Member'}</td>
                      <td className="nowrap"><span className="hrBadge neutral">{tkt.category}</span></td>
                      <td style={{ minWidth: '240px', maxWidth: '340px' }}>
                        <strong style={{ display: 'block', marginBottom: 2 }}>{tkt.subject}</strong>
                        <span style={{ fontSize: 11.5, color: 'var(--hr-muted)' }}>{tkt.description}</span>
                      </td>
                      <td className="nowrap">
                        <span className={`hrBadge ${tkt.priority === 'High' || tkt.priority === 'Urgent' ? 'danger' : 'info'}`}>
                          {tkt.priority}
                        </span>
                      </td>
                      <td className="nowrap" style={{ color: 'var(--hr-muted)' }}>{tkt.createdAt}</td>
                      <td className="nowrap">
                        <span className={`hrBadge ${tkt.status === 'Resolved' ? 'success' : 'warning'}`}>
                          {tkt.status}
                        </span>
                      </td>
                      <td style={{ minWidth: '170px', maxWidth: '250px' }}>
                        {tkt.resolutionNote ? (
                          <span style={{ fontSize: 12, color: 'var(--hr-success)' }}>{tkt.resolutionNote}</span>
                        ) : (
                          <span style={{ fontSize: 12, color: 'var(--hr-warning)' }}>Awaiting HR response</span>
                        )}
                      </td>
                      {isHrOperator && (
                        <td style={{ minWidth: '220px' }}>
                          {tkt.status !== 'Resolved' ? (
                            <div style={{ display: 'grid', gap: 6 }}>
                              <textarea
                                rows={2}
                                className="hrInput"
                                style={{ height: 'auto', padding: '6px 8px' }}
                                value={ticketReplies[tkt.id] ?? tkt.resolutionNote ?? ''}
                                onChange={(event) =>
                                  setTicketReplies((current) => ({ ...current, [tkt.id]: event.target.value }))
                                }
                                placeholder="Write response to employee..."
                              />
                              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                {tkt.status === 'Open' && (
                                  <button
                                    type="button"
                                    className="hrBtnSecondary hrBtnSm"
                                    disabled={updatingTicketId === tkt.id}
                                    onClick={() => void updateTicket(tkt, 'In Progress')}
                                  >
                                    Start Handling
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="hrBtnPrimary hrBtnSm"
                                  disabled={updatingTicketId === tkt.id}
                                  onClick={() => void updateTicket(tkt, 'Resolved')}
                                >
                                  <CheckCircle size={12} /> {updatingTicketId === tkt.id ? 'Saving…' : 'Resolve'}
                                </button>
                              </div>
                            </div>
                          ) : (
                            <span className="hrBadge success">Resolved</span>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <HrPagination
            page={ticketPage}
            totalPages={ticketTotalPages}
            totalItems={filteredTickets.length}
            pageSize={pageSize}
            onPageChange={setTicketPage}
          />
        </section>
      )}

      {activeSubTab === 'letters' && (
        <section className="hrPanel">
          <div className="hrPanelHead">
            <div className="hrPanelTitleWrap">
              <h3>Official Company Letter Generator</h3>
              <p>Generate verifiable employment, salary, visa NOC, or experience letters with digital HR endorsement.</p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {[
                { label: 'Salary Verification', value: 'Salary Verification Letter' },
                { label: 'Employment Certificate', value: 'Employment Certificate (Bonafide)' },
                { label: 'Visa / Embassy NOC', value: 'Embassy / Visa No Objection Certificate (NOC)' },
                { label: 'Experience Certificate', value: 'Experience & Relieving Certificate' },
              ].map((tpl) => (
                <button
                  key={tpl.value}
                  type="button"
                  className="hrBtnSecondary hrBtnSm"
                  onClick={() => openLetterModalForType(tpl.value)}
                >
                  <Plus size={12} /> {tpl.label}
                </button>
              ))}
            </div>
          </div>

          {issuedLetters.length === 0 ? (
            <HrEmptyState
              title="No company letters generated yet"
              description="Select one of the official templates above to generate a verified letter."
            />
          ) : (
            <div className="hrTableWrap">
              <table className="hrDataTable">
                <thead>
                  <tr>
                    <th>Reference</th>
                    <th>Letter Type</th>
                    <th>Employee</th>
                    <th>Recipient</th>
                    <th>Issued Date</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {issuedLetters.map((letter) => (
                    <tr key={letter.id}>
                      <td className="nowrap"><strong>{letter.letterRef}</strong></td>
                      <td>{letter.letterType}</td>
                      <td>{letter.employeeName}</td>
                      <td>{letter.recipient}</td>
                      <td className="nowrap" style={{ color: 'var(--hr-muted)' }}>
                        {new Date(letter.issuedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </td>
                      <td className="nowrap">
                        <button
                          type="button"
                          className="hrBtnSecondary hrBtnSm"
                          onClick={() => {
                            setActiveLetter(letter);
                            setLetterType(letter.letterType);
                            setLetterRecipient(letter.recipient);
                            setLetterReason(letter.purpose);
                            setPreviewLetter(true);
                            setShowLetterModal(true);
                          }}
                        >
                          View &amp; Print
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {activeSubTab === 'advances' && (
        <section className="hrPanel">
          <div className="hrPanelHead">
            <div className="hrPanelTitleWrap">
              <h3>Salary Advances &amp; Employee Loans</h3>
              <p>Track advance salary requests, installments, and approval status. Submit new requests in Payroll &amp; Payslips.</p>
            </div>
            <button type="button" className="hrBtnSecondary hrBtnSm" onClick={() => switchTab('payroll')}>
              Open Payroll Workspace
            </button>
          </div>

          {advances.length === 0 ? (
            <HrEmptyState
              title="No salary advance records found"
              description="Approved or pending advance salary applications will appear here."
            />
          ) : (
            <div className="hrTableWrap">
              <table className="hrDataTable">
                <thead>
                  <tr>
                    <th>Advance ID</th>
                    <th>Employee</th>
                    <th className="num">Amount (PKR)</th>
                    <th>Installments</th>
                    <th>Reason</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {advances.map((adv) => (
                    <tr key={adv.id}>
                      <td className="nowrap"><strong>{adv.advance_no}</strong></td>
                      <td>{adv.employee_name || 'Employee'}</td>
                      <td className="nowrap num"><strong>PKR {Number(adv.amount || 0).toLocaleString()}</strong></td>
                      <td className="nowrap">{adv.repayment_months} mo</td>
                      <td>{adv.purpose || '—'}</td>
                      <td className="nowrap">
                        <span
                          className={`hrBadge ${
                            adv.status === 'Disbursed' || adv.status === 'Approved'
                              ? 'success'
                              : adv.status === 'Rejected'
                                ? 'danger'
                                : 'warning'
                          }`}
                        >
                          {adv.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* MODAL: OFFICIAL LETTER PREVIEW & GENERATION */}
      {showLetterModal && (
        <div className="hrModalOverlay" onClick={() => setShowLetterModal(false)}>
          <div className="hrModalContent" style={{ maxWidth: previewLetter ? '860px' : '650px' }} onClick={(e) => e.stopPropagation()}>
            <div className="hrModalHeader">
              <h3>Generate Official Company Letter</h3>
              <button type="button" className="hrBtnIcon" style={{ width: 28, height: 28 }} onClick={() => setShowLetterModal(false)}>
                <X size={16} />
              </button>
            </div>

            <div className="hrModalBody">
              {!previewLetter ? (
                <>
                  <div className="hrFormGroup">
                    <label>Document Type *</label>
                    <select
                      value={letterType}
                      onChange={(e) => {
                        const nextType = e.target.value;
                        setLetterType(nextType);
                        if (nextType === 'Embassy / Visa No Objection Certificate (NOC)') {
                          setLetterRecipient('The Visa Officer, Concerned Embassy / Consulate');
                          setLetterReason('Visa application and temporary international travel');
                        } else if (nextType === 'Employment Certificate (Bonafide)') {
                          setLetterRecipient('To Whom It May Concern');
                          setLetterReason('Official employment verification');
                        } else if (nextType === 'Experience & Relieving Certificate') {
                          setLetterRecipient('To Whom It May Concern');
                          setLetterReason('Career record and future employment verification');
                        } else {
                          setLetterRecipient('To Whom It May Concern');
                          setLetterReason('Personal bank account and credit evaluation');
                        }
                      }}
                    >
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
                      onChange={(e) => setLetterRecipient(e.target.value)}
                      placeholder="e.g. The Manager, Meezan Bank Limited OR Visa Officer, Embassy of Turkey"
                      required
                    />
                  </div>

                  <div className="hrFormGroup">
                    <label>Purpose of Request *</label>
                    <input
                      type="text"
                      value={letterReason}
                      onChange={(e) => setLetterReason(e.target.value)}
                      placeholder="e.g. Applying for auto lease / official conference travel"
                      required
                    />
                  </div>
                </>
              ) : (
                <OfficialLetterheadSheet
                  sheetRef={letterSheetRef}
                  documentTitle={(activeLetter?.letterType || letterType).toUpperCase()}
                  documentSubtitle="Official Human Resources Directorate Communication"
                  referenceLabel="Ref"
                  referenceValue={activeLetter?.letterRef || 'ARG-HR-2026-PENDING'}
                  dateValue={
                    activeLetter
                      ? new Date(activeLetter.issuedAt).toLocaleDateString('en-GB', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric'
                        })
                      : new Date().toLocaleDateString('en-GB', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric'
                        })
                  }
                >
                  <div style={{ fontSize: '13px', lineHeight: 1.65, color: '#0f172a' }}>
                    <p style={{ margin: '0 0 10px 0' }}><b>{activeLetter?.recipient || letterRecipient}</b></p>
                    <p style={{ margin: '0 0 16px 0' }}><u><b>SUBJECT: {(activeLetter?.letterType || letterType).toUpperCase()}</b></u></p>

                    {(() => {
                      const docType = activeLetter?.letterType || letterType;
                      const empName = currentEmployee?.name ?? (activeLetter?.employeeName || currentUserName || 'the employee');
                      const empCnic = currentEmployee?.cnic ? ` (CNIC: ${currentEmployee.cnic})` : '';
                      const empType = currentEmployee?.employmentType ?? 'full-time';
                      const empRole = currentEmployee?.designation ?? 'Staff Member';
                      const empDept = currentEmployee?.department ?? (activeLetter?.department || 'Operations');
                      const empJoin = currentEmployee?.joiningDate
                        ? new Date(`${currentEmployee.joiningDate}T00:00:00`).toLocaleDateString('en-GB', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })
                        : 'record date';
                      const empSalary = currentEmployee?.baseSalary ? `PKR ${currentEmployee.baseSalary.toLocaleString()}/-` : 'on payroll record';
                      const empStatus = currentEmployee?.status ?? 'Active';
                      const purposeText = activeLetter?.purpose || letterReason;

                      if (docType.includes('NOC') || docType.includes('Embassy')) {
                        return (
                          <>
                            <p>
                              This is to formally confirm that <b>{empName}</b>{empCnic} is a bonafide {empType} employee of{' '}
                              <b>{OFFICIAL_COMPANY_NAME}</b>, currently serving as <b>{empRole}</b> in our <b>{empDept}</b> Department since{' '}
                              <b>{empJoin}</b>.
                            </p>
                            <p>
                              The management of <b>{OFFICIAL_COMPANY_NAME}</b> has <b>No Objection</b> to {empName} applying for a visa and
                              undertaking international travel for <i>{purposeText}</i>. His/her leave for the travel period stands approved as per
                              company policy, and he/she is expected to resume official duties upon return.
                            </p>
                            <p>
                              All travel, accommodation, and personal expenses shall be borne solely by the applicant without any financial liability
                              or third-party guarantee on the part of {OFFICIAL_COMPANY_NAME}.
                            </p>
                          </>
                        );
                      }

                      if (docType.includes('Experience')) {
                        return (
                          <>
                            <p>
                              This is to certify that <b>{empName}</b>{empCnic} served with <b>{OFFICIAL_COMPANY_NAME}</b> in the capacity of{' '}
                              <b>{empRole}</b> in our <b>{empDept}</b> Department from <b>{empJoin}</b>.
                            </p>
                            <p>
                              During his/her tenure with the organization, {empName} demonstrated strong professional competence, integrity, and
                              dedication in fulfilling all assigned operational and departmental responsibilities.
                            </p>
                            <p>
                              This certificate is issued upon request for <i>{purposeText}</i>. We wish {empName} continued success in all future
                              professional endeavors.
                            </p>
                          </>
                        );
                      }

                      if (docType.includes('Employment Certificate')) {
                        return (
                          <>
                            <p>
                              This is to formally certify that <b>{empName}</b>{empCnic} is a bonafide {empType} employee of{' '}
                              <b>{OFFICIAL_COMPANY_NAME}</b>, holding the position of <b>{empRole}</b> in our <b>{empDept}</b> Department since{' '}
                              <b>{empJoin}</b>.
                            </p>
                            <p>
                              His/her current employment status with the company is <b>{empStatus}</b>, and his/her conduct and performance record
                              remain in good standing.
                            </p>
                            <p>
                              This employment certificate is issued upon request for <i>{purposeText}</i> without any financial liability or
                              third-party obligation on the part of the company.
                            </p>
                          </>
                        );
                      }

                      return (
                        <>
                          <p>
                            This is to formally certify that <b>{empName}</b>{empCnic} is a bonafide {empType} employee of{' '}
                            <b>{OFFICIAL_COMPANY_NAME}</b>, currently working as <b>{empRole}</b> in our <b>{empDept}</b> Department since{' '}
                            <b>{empJoin}</b>.
                          </p>
                          <p>
                            His/her current gross monthly remuneration is <b>{empSalary}</b>. Employment status with our organization is{' '}
                            <b>{empStatus}</b>.
                          </p>
                          <p>
                            This salary verification certificate is issued upon specific request for <i>{purposeText}</i> without any financial
                            liability or third-party guarantee on the part of the company.
                          </p>
                        </>
                      );
                    })()}

                    <div className="official-print-avoid-break" style={{ marginTop: '28px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
                      <div>
                        <p style={{ margin: 0, fontWeight: 700 }}>Syed Ali Shah</p>
                        <small style={{ color: '#64748b' }}>Senior Administration &amp; HR Officer</small>
                      </div>
                      <div style={{ border: '1px dashed #cbd5e1', padding: '10px 14px', borderRadius: '4px', textAlign: 'center' }}>
                        <span className="hrBadge success" style={{ fontSize: '10px' }}>OFFICIAL COMPANY SEAL</span>
                        <small style={{ display: 'block', fontSize: '9px', color: '#64748b', marginTop: '2px' }}>{OFFICIAL_COMPANY_NAME}</small>
                      </div>
                    </div>

                    <div style={{ marginTop: '18px', borderTop: '1px solid #e2e8f0', paddingTop: '8px', fontSize: '10px', color: '#64748b', textAlign: 'center' }}>
                      This document is digitally registered in ARG ERP. For verification, contact {OFFICIAL_COMPANY_EMAIL} quoting Ref: {activeLetter?.letterRef || 'ARG-HR-2026-PENDING'}.
                    </div>
                  </div>
                </OfficialLetterheadSheet>
              )}
            </div>

            <div className="hrModalFooter">
              {!previewLetter ? (
                <>
                  <button type="button" className="hrBtnSecondary" onClick={() => setShowLetterModal(false)}>
                    Cancel
                  </button>
                  <button type="button" className="hrBtnPrimary" disabled={generatingLetter} onClick={handleIssueLetter}>
                    {generatingLetter ? 'Generating…' : 'Generate & Issue Official Letter'}
                  </button>
                </>
              ) : (
                <>
                  <button type="button" className="hrBtnSecondary" onClick={() => { setPreviewLetter(false); setActiveLetter(null); }}>
                    New Request
                  </button>
                  <button
                    type="button"
                    className="hrBtnPrimary"
                    onClick={() => {
                      printOfficialSheetElement(letterSheetRef.current, {
                        title: `${activeLetter?.letterType || letterType} - ${activeLetter?.letterRef || 'Draft'} | ${OFFICIAL_COMPANY_NAME}`,
                        onError: notify
                      });
                      notify('Print dialog opened. Choose Save as PDF to download the letter.');
                    }}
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
          <div className="hrModalContent" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleTicketSubmit}>
              <div className="hrModalHeader">
                <h3>Submit HR Query or Workplace Grievance</h3>
                <button type="button" className="hrBtnIcon" style={{ width: 28, height: 28 }} onClick={() => setShowTicketModal(false)}>
                  <X size={16} />
                </button>
              </div>

              <div className="hrModalBody">
                <div className="hrFormGroup">
                  <label>Inquiry Category *</label>
                  <select value={ticketCategory} onChange={(e) => setTicketCategory(e.target.value as HrHelpdeskTicket['category'])}>
                    <option value="Payroll & Tax">Payroll &amp; Tax Deduction Discrepancy</option>
                    <option value="Leaves & Attendance">Leaves Accrual &amp; Missed Attendance</option>
                    <option value="Company Letters">Letter / Embassy NOC Issuance</option>
                    <option value="Benefits & Insurance">Jubilee Health Insurance Card / Claims</option>
                    <option value="Workplace Conduct">Workplace Conduct &amp; Confidential Grievance</option>
                    <option value="General Query">General HR Policy Query</option>
                  </select>
                </div>

                <div className="hrFormGroup">
                  <label>Priority Level</label>
                  <select value={ticketPriority} onChange={(e) => setTicketPriority(e.target.value as HrHelpdeskTicket['priority'])}>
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
                    onChange={(e) => setTicketSubject(e.target.value)}
                    placeholder="Brief summary of your query or grievance..."
                    required
                  />
                </div>

                <div className="hrFormGroup">
                  <label>Detailed Description &amp; Facts *</label>
                  <textarea
                    rows={4}
                    value={ticketDesc}
                    onChange={(e) => setTicketDesc(e.target.value)}
                    placeholder="Describe specific dates, amounts, or individuals involved..."
                    required
                  />
                  <small style={{ color: 'var(--hr-muted)' }}>All grievance submissions are confidentially routed to HR.</small>
                </div>
              </div>

              <div className="hrModalFooter">
                <button type="button" className="hrBtnSecondary" disabled={submittingTicket} onClick={() => setShowTicketModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="hrBtnPrimary" disabled={submittingTicket}>
                  {submittingTicket ? 'Submitting…' : 'Submit Ticket to HR'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {activeSubTab === 'undertakings' && (
        <section className="hrPanel">
          <div className="hrPanelHead">
            <div className="hrPanelTitleWrap">
              <h3>Onboarding &amp; Annual Employee Undertakings (F04–F08, F14)</h3>
              <p>Review, digitally sign, and print official declarations saved to your HR personnel file.</p>
            </div>
          </div>

          <div className="hrPanelBody" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 14 }}>
            {UNDERTAKINGS_DEFS.map((def) => {
              const signed = undertakingRecords.find((r) => r.form_code === def.code);
              return (
                <div key={def.code} style={{ border: '1px solid var(--hr-border)', borderRadius: 8, padding: 14, background: 'var(--hr-surface-alt)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10 }}>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                      <span className="hrBadge info">{def.code}</span>
                      {signed ? (
                        <span className="hrBadge success">Signed</span>
                      ) : (
                        <span className="hrBadge warning">Pending Signature</span>
                      )}
                    </div>
                    <strong style={{ display: 'block', fontSize: 13.5, marginBottom: 4 }}>{def.title}</strong>
                    <p style={{ margin: 0, fontSize: 12, color: 'var(--hr-muted)', lineHeight: 1.45 }}>{def.summary}</p>
                  </div>

                  <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', paddingTop: 8, borderTop: '1px solid var(--hr-border-subtle)' }}>
                    {signed ? (
                      <button type="button" className="hrBtnSecondary hrBtnSm" onClick={() => printGovernanceForm(signed, notify)}>
                        <Download size={13} /> Print Signed Copy
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="hrBtnPrimary hrBtnSm"
                        onClick={() => {
                          setSelectedUndertaking(def);
                          setUndertakingAgreed(true);
                          setCoiHasConflict('none');
                          setCoiDetails('');
                        }}
                      >
                        Review &amp; Sign
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {selectedUndertaking && (
        <div className="hrModalOverlay" onClick={() => setSelectedUndertaking(null)}>
          <div className="hrModalContent" style={{ maxWidth: 600 }} onClick={(e) => e.stopPropagation()}>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!undertakingAgreed) {
                  notify('Please check the confirmation box to sign this undertaking.');
                  return;
                }
                setSavingUndertaking(true);
                try {
                  await createGovernanceForm({
                    form_code: selectedUndertaking.code,
                    title: selectedUndertaking.title,
                    subject_name: currentEmployee?.name || currentUserName || 'ERP Employee',
                    subject_code: currentEmployee?.code || currentUserId,
                    department: currentEmployee?.department || 'General',
                    status: 'Signed',
                    payload: {
                      cnicOrPassport: undertakingCnic || currentEmployee?.cnic || 'On File',
                      designation: currentEmployee?.designation || 'Staff',
                      declarationText: selectedUndertaking.declarationText,
                      ...(selectedUndertaking.code === 'ARG-HR-F06'
                        ? {
                            conflictDeclaration:
                              coiHasConflict === 'none'
                                ? 'No conflict of interest to declare.'
                                : `Declared: ${coiDetails}`,
                          }
                        : {}),
                      signedDate: new Date().toLocaleDateString('en-GB'),
                    },
                  });
                  notify(`${selectedUndertaking.code} signed and saved to HR records.`);
                  setSelectedUndertaking(null);
                  await loadUndertakings();
                } catch (err: any) {
                  notify(err?.message || 'Failed to save undertaking');
                } finally {
                  setSavingUndertaking(false);
                }
              }}
            >
              <div className="hrModalHeader">
                <h3>{selectedUndertaking.code}: {selectedUndertaking.title}</h3>
                <button type="button" className="hrBtnIcon" style={{ width: 28, height: 28 }} onClick={() => setSelectedUndertaking(null)}><X size={16} /></button>
              </div>
              <div className="hrModalBody">
                <div style={{ padding: 12, borderRadius: 6, background: 'var(--hr-surface-alt)', border: '1px solid var(--hr-border)', fontSize: 12.5, lineHeight: 1.55 }}>
                  {selectedUndertaking.declarationText}
                </div>
                <div className="hrFormGroup">
                  <label>CNIC / Passport No. (optional if on file)</label>
                  <input value={undertakingCnic} onChange={(e) => setUndertakingCnic(e.target.value)} placeholder={currentEmployee?.cnic || '42101-xxxxxxx-x'} />
                </div>
                {selectedUndertaking.code === 'ARG-HR-F06' && (
                  <div className="hrFormGroup">
                    <label>Conflict of Interest Declaration *</label>
                    <select value={coiHasConflict} onChange={(e) => setCoiHasConflict(e.target.value as 'none' | 'declared')}>
                      <option value="none">I have no conflict of interest to declare.</option>
                      <option value="declared">I declare a conflict of interest (specify below)</option>
                    </select>
                    {coiHasConflict === 'declared' && (
                      <textarea rows={3} required value={coiDetails} onChange={(e) => setCoiDetails(e.target.value)} placeholder="Describe relationship, nature of interest, and parties involved..." style={{ marginTop: 8 }} />
                    )}
                  </div>
                )}
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, fontWeight: 600 }}>
                  <input type="checkbox" checked={undertakingAgreed} onChange={(e) => setUndertakingAgreed(e.target.checked)} />
                  I confirm I have read, understood, and digitally sign this undertaking ({currentEmployee?.name || currentUserName}).
                </label>
              </div>
              <div className="hrModalFooter">
                <button type="button" className="hrBtnSecondary" onClick={() => setSelectedUndertaking(null)}>Cancel</button>
                <button type="submit" className="hrBtnPrimary" disabled={savingUndertaking}>{savingUndertaking ? 'Signing...' : 'Sign & Save Undertaking'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
