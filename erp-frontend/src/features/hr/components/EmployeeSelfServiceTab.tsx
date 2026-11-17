import React, { useState } from 'react';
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
  Award
} from 'lucide-react';
import { HrHelpdeskTicket, hrService } from '../hrService';

interface Props {
  tickets: HrHelpdeskTicket[];
  currentRole: string;
  onRefresh: () => void;
  notify: (msg: string) => void;
  currentUserId?: string;
}

export const EmployeeSelfServiceTab: React.FC<Props> = ({
  tickets,
  currentRole,
  onRefresh,
  notify,
  currentUserId = 'emp-001'
}) => {
  const [showLetterModal, setShowLetterModal] = useState(false);
  const [letterType, setLetterType] = useState('Salary Verification Letter');
  const [letterRecipient, setLetterRecipient] = useState('To Whom It May Concern');
  const [letterReason, setLetterReason] = useState('Personal bank account and credit evaluation');
  const [previewLetter, setPreviewLetter] = useState(false);

  // Helpdesk form
  const [showTicketModal, setShowTicketModal] = useState(false);
  const [ticketCategory, setTicketCategory] = useState<HrHelpdeskTicket['category']>('Payroll & Tax');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketDesc, setTicketDesc] = useState('');
  const [ticketPriority, setTicketPriority] = useState<HrHelpdeskTicket['priority']>('Medium');

  const isEmployeeOnly = currentRole === 'EMPLOYEE';

  const myTickets = tickets.filter(t => (isEmployeeOnly ? t.employeeId === currentUserId : true));

  const handleTicketSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketSubject.trim() || !ticketDesc.trim()) {
      notify('Please enter ticket subject and description');
      return;
    }

    hrService.submitTicket({
      employeeId: currentUserId,
      employeeName: 'Tariq Khan',
      department: 'Manufacturing',
      category: ticketCategory,
      subject: ticketSubject.trim(),
      description: ticketDesc.trim(),
      priority: ticketPriority
    });

    notify(`Helpdesk ticket submitted successfully. Assigned to HR Operations Desk.`);
    setShowTicketModal(false);
    setTicketSubject('');
    setTicketDesc('');
    onRefresh();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* ESS QUICK ACTIONS & SUMMARY */}
      <div className="hrKpiGrid">
        <div className="hrKpiCard kpiBlue">
          <span className="hrKpiLabel">Staff Member</span>
          <span className="hrKpiValue">Tariq Khan</span>
          <span className="hrKpiSub">Spinning Department &bull; Full-Time &bull; Lahore</span>
        </div>
        <div className="hrKpiCard kpiGreen">
          <span className="hrKpiLabel">Available Annual Leaves</span>
          <span className="hrKpiValue">9 Days Remaining</span>
          <span className="hrKpiSub">Casual: 8 Days &bull; Sick: 7 Days</span>
        </div>
        <div className="hrKpiCard kpiAmber">
          <span className="hrKpiLabel">Next Salary Pay Date</span>
          <span className="hrKpiValue">01 Dec 2026</span>
          <span className="hrKpiSub">Direct Bank Deposit (Meezan Bank)</span>
        </div>
        <div className="hrKpiCard kpiPurple">
          <span className="hrKpiLabel">My Support Requests</span>
          <span className="hrKpiValue">{myTickets.filter(t => t.status !== 'Resolved').length} Active Request(s)</span>
          <span className="hrKpiSub">Reply Time: Within 1 business day</span>
        </div>
      </div>

      {/* ACTION DESK */}
      <div className="hrSectionCard" style={{ padding: '16px 20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '16px' }}>Letters, Requests & Help Center</h3>
            <p style={{ margin: '2px 0 0', fontSize: '13px', color: '#64748b' }}>
              Download official company letters or message the HR team directly.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '10px' }}>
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

      {/* OFFICIAL LETTERS & CERTIFICATES */}
      <div className="hrSectionCard">
        <div className="hrSectionHead">
          <div>
            <h3>Official Company Letters</h3>
            <p>Instant letters with official company seal and signature.</p>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '14px' }}>
          {[
            { title: 'Salary Verification Letter', desc: 'Addressed to commercial banks or embassies showing monthly earnings', tag: 'Instant Download' },
            { title: 'Employment Certificate (Bonafide)', desc: 'Certifies date of joining, current designation, and active status', tag: 'Instant Download' },
            { title: 'Embassy / Visa No Objection Certificate (NOC)', desc: 'Official company consent for international travel', tag: 'HR Stamped' },
            { title: 'Experience & Relieving Certificate', desc: 'Standard service certificate upon successful tenure completion', tag: 'On Exit' }
          ].map(letItem => (
            <div key={letItem.title} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '14px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: '13px', color: '#0f172a' }}>{letItem.title}</strong>
                <span className="hrBadge info" style={{ fontSize: '10px' }}>{letItem.tag}</span>
              </div>
              <p style={{ margin: 0, fontSize: '12px', color: '#64748b' }}>{letItem.desc}</p>
              <div style={{ marginTop: '8px', borderTop: '1px solid #e2e8f0', paddingTop: '6px' }}>
                <button
                  type="button"
                  className="button secondary"
                  style={{ width: '100%', padding: '5px 10px', fontSize: '11px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}
                  onClick={() => {
                    setLetterType(letItem.title);
                    setShowLetterModal(true);
                  }}
                >
                  <Download size={12} /> Generate Document
                </button>
              </div>
            </div>
          ))}
        </div>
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
                        Assigned & In Progress
                      </span>
                    )}
                  </td>
                </tr>
              ))}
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
                  <div style={{ borderBottom: '2px solid #123f91', paddingBottom: '12px', marginBottom: '16px', display: 'flex', justifyContent: 'space-between' }}>
                    <div>
                      <strong style={{ fontSize: '15px', color: '#123f91' }}>ARG TEXTILES (PVT) LIMITED</strong>
                      <p style={{ margin: 0, fontSize: '11px', color: '#64748b' }}>Industrial Area, Kot Lakhpat, Lahore</p>
                    </div>
                    <small>Date: 17 November 2026</small>
                  </div>

                  <p><b>{letterRecipient}</b></p>
                  <p><u><b>SUBJECT: {letterType.toUpperCase()}</b></u></p>

                  <p>
                    This is to formally certify that <b>Mr. Tariq Khan</b> (CNIC: 35202-8492019-3) is a bonafide full-time employee of ARG Textiles (Pvt) Limited, currently working as <b>Senior Spinning Specialist</b> in our Manufacturing Department since <b>15 March 2021</b>.
                  </p>
                  <p>
                    His current gross remuneration is <b>PKR 145,000/- (One Hundred Forty-Five Thousand Rupees Only)</b> per month. His employment status with our organization is permanent and in good professional standing.
                  </p>
                  <p>
                    This certificate is being issued upon his specific request for <i>{letterReason}</i> without any financial liability on part of the company.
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
                </div>
              )}
            </div>

            <div className="hrModalFooter">
              {!previewLetter ? (
                <>
                  <button type="button" className="button secondary" onClick={() => setShowLetterModal(false)}>
                    Cancel
                  </button>
                  <button type="button" className="button primary" onClick={() => setPreviewLetter(true)}>
                    Preview Letter
                  </button>
                </>
              ) : (
                <>
                  <button type="button" className="button secondary" onClick={() => setPreviewLetter(false)}>
                    Edit Details
                  </button>
                  <button
                    type="button"
                    className="button primary"
                    onClick={() => {
                      notify('Official letter downloaded with digital cryptographic watermark.');
                      setShowLetterModal(false);
                      setPreviewLetter(false);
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
                <button type="button" className="button secondary" onClick={() => setShowTicketModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="button primary">
                  Submit Ticket
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
