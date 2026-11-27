import React, { useState } from 'react';
import {
  CreditCard,
  Plus,
  Plane,
  FileText,
  DollarSign,
  CheckCircle,
  X,
  Upload,
  Receipt
} from 'lucide-react';
import { BusinessTravel, ExpenseClaim } from '../hrService';
import { api } from '../../../services/api';

interface Props {
  expenses: ExpenseClaim[];
  travels: BusinessTravel[];
  currentRole: string;
  onRefresh: () => void;
  notify: (msg: string) => void;
  currentUserId?: string;
}

export const ExpenseTravelTab: React.FC<Props> = ({
  expenses,
  travels,
  currentRole,
  onRefresh,
  notify,
  currentUserId = 'emp-001'
}) => {
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [showTravelModal, setShowTravelModal] = useState(false);

  // Form states
  const [category, setCategory] = useState<ExpenseClaim['category']>('Fuel & Transport');
  const [amount, setAmount] = useState('7500');
  const [description, setDescription] = useState('');
  const [receiptName, setReceiptName] = useState('fuel-slip.pdf');

  // Travel Form states
  const [travelDestination, setTravelDestination] = useState('Karachi Regional Plant');
  const [travelStartDate, setTravelStartDate] = useState('2026-12-02');
  const [travelEndDate, setTravelEndDate] = useState('2026-12-05');
  const [travelPurpose, setTravelPurpose] = useState('Annual quality audit and weaving loom maintenance review');
  const [travelEstimated, setTravelEstimated] = useState('45000');
  const [travelAdvance, setTravelAdvance] = useState('25000');

  const isEmployeeOnly = currentRole === 'EMPLOYEE';
  const isFinanceOrManager =
    currentRole === 'FINANCE' ||
    currentRole === 'CFO' ||
    currentRole === 'HR_OFFICER' ||
    currentRole === 'HR_MANAGER' ||
    currentRole === 'FINANCE_HEAD' ||
    currentRole === 'CEO' ||
    currentRole === 'ADMIN' ||
    currentRole === 'SUPERADMIN';

  const displayExpenses = expenses.filter(e => {
    if (isEmployeeOnly) return e.employeeId === currentUserId;
    return true;
  });

  const totalClaimed = displayExpenses.reduce((sum, e) => sum + e.amount, 0);

  const handleSubmitExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) {
      notify('Please enter a description for the expense');
      return;
    }
    try {
      await api<ExpenseClaim>('/api/hr/expense-claims', {
        method: 'POST',
        body: JSON.stringify({
          expense_date: new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' }),
          category,
          amount: parseFloat(amount) || 0,
          description: description.trim(),
          has_receipt: Boolean(receiptName.trim()),
          receipt_name: receiptName.trim() || null,
        }),
      });
      notify(`Expense claim of PKR ${Number(amount).toLocaleString()} submitted for review.`);
      setShowExpenseModal(false);
      setDescription('');
      await onRefresh();
    } catch (error) {
      notify(error instanceof Error ? `Expense claim could not be submitted: ${error.message}` : 'Expense claim could not be submitted');
    }
  };

  const handleSubmitTravel = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api<BusinessTravel>('/api/hr/travel-requests', {
        method: 'POST',
        body: JSON.stringify({
          destination: travelDestination,
          start_date: travelStartDate,
          end_date: travelEndDate,
          purpose: travelPurpose,
          estimated_expense: parseFloat(travelEstimated) || 0,
          advance_requested: parseFloat(travelAdvance) || 0,
        }),
      });
      notify(`Business travel request to ${travelDestination} submitted for approval.`);
      setShowTravelModal(false);
      await onRefresh();
    } catch (error) {
      notify(error instanceof Error ? `Travel request could not be submitted: ${error.message}` : 'Travel request could not be submitted');
    }
  };

  const reviewRequest = async (path: string, id: string, status: 'Approved' | 'Rejected') => {
    try {
      await api(`${path}/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      notify(`${status === 'Approved' ? 'Request approved' : 'Request rejected'}.`);
      await onRefresh();
    } catch (error) {
      notify(error instanceof Error ? `Request could not be updated: ${error.message}` : 'Request could not be updated');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* KPI METRICS */}
      <div className="hrKpiGrid">
        <div className="hrKpiCard kpiBlue">
          <span className="hrKpiLabel">Total Expense Claims</span>
          <span className="hrKpiValue">PKR {totalClaimed.toLocaleString()}</span>
          <span className="hrKpiSub">{displayExpenses.length} Claims Lodged</span>
        </div>
        <div className="hrKpiCard kpiGreen">
          <span className="hrKpiLabel">Reimbursed / Disbursed</span>
          <span className="hrKpiValue">PKR 14,200</span>
          <span className="hrKpiSub">Settled via Direct Bank Deposit</span>
        </div>
        <div className="hrKpiCard kpiAmber">
          <span className="hrKpiLabel">Pending HR Review</span>
          <span className="hrKpiValue">PKR 6,800</span>
          <span className="hrKpiSub">Awaiting HR sign-off</span>
        </div>
        <div className="hrKpiCard kpiPurple">
          <span className="hrKpiLabel">Business Travel Desk</span>
          <span className="hrKpiValue">{travels.length} Trips Active</span>
          <span className="hrKpiSub">Advance Settlement on return</span>
        </div>
      </div>

      {/* ACTION BAR */}
      <div className="hrSectionCard" style={{ padding: '16px 20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '16px' }}>Expense Reimbursements & Travel Desk</h3>
            <p style={{ margin: '2px 0 0', fontSize: '13px', color: '#64748b' }}>
              Claim official out-of-pocket expenses and book company business travel itineraries.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              type="button"
              className="button secondary"
              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
              onClick={() => setShowTravelModal(true)}
            >
              <Plane size={15} /> Request Business Travel
            </button>
            <button
              type="button"
              className="button primary"
              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
              onClick={() => setShowExpenseModal(true)}
            >
              <Plus size={16} /> Submit Expense Claim
            </button>
          </div>
        </div>
      </div>

      {/* EXPENSE CLAIMS TABLE */}
      <div className="hrSectionCard">
        <div className="hrSectionHead">
          <div>
            <h3>{isEmployeeOnly ? 'My Expense Reimbursement Claims' : 'All Employee Expense Claims'}</h3>
            <p>Official receipts and payment status.</p>
          </div>
        </div>

        <div className="hrTableContainer">
          <table className="hrTable">
            <thead>
              <tr>
                <th style={{ minWidth: '95px' }}>Claim No</th>
                <th style={{ minWidth: '140px' }}>Employee</th>
                <th style={{ minWidth: '110px' }}>Expense Date</th>
                <th style={{ minWidth: '100px' }}>Category</th>
                <th style={{ minWidth: '120px' }}>Amount (PKR)</th>
                <th style={{ minWidth: '220px' }}>Description</th>
                <th style={{ minWidth: '140px' }}>Receipt</th>
                <th style={{ minWidth: '100px' }}>Status</th>
                {isFinanceOrManager && <th style={{ minWidth: '90px' }}>Action</th>}
              </tr>
            </thead>
            <tbody>
              {displayExpenses.map(exp => (
                <tr key={exp.id}>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <strong style={{ color: '#123f91' }}>{exp.claimNo}</strong>
                  </td>
                  <td>
                    <strong>{exp.employeeName}</strong>
                    <br />
                    <small style={{ color: '#64748b' }}>{exp.department}</small>
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>{exp.date}</td>
                  <td>
                    <span className="hrBadge info">{exp.category}</span>
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <strong>PKR {exp.amount.toLocaleString()}</strong>
                  </td>
                  <td style={{ minWidth: '220px', maxWidth: '340px', whiteSpace: 'normal', wordBreak: 'break-word' }}>
                    {exp.description}
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {exp.hasReceipt ? (
                      <span style={{ color: '#059669', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <Receipt size={13} /> {exp.receiptName || 'receipt.pdf'}
                      </span>
                    ) : (
                      <span style={{ color: '#64748b', fontSize: '12px' }}>No receipt</span>
                    )}
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <span className={`hrBadge ${exp.status === 'Approved' ? 'success' : exp.status === 'Submitted' ? 'warning' : 'neutral'}`}>
                      {exp.status}
                    </span>
                  </td>
                  {isFinanceOrManager && (
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {exp.status === 'Submitted' && (
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button
                            type="button"
                            className="button primary"
                            style={{ padding: '3px 8px', fontSize: '11px', background: '#059669', borderColor: '#059669', whiteSpace: 'nowrap' }}
                            onClick={() => reviewRequest('/api/hr/expense-claims', exp.id, 'Approved')}
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            className="button secondary"
                            style={{ padding: '3px 8px', fontSize: '11px', color: '#dc2626', borderColor: '#fca5a5', whiteSpace: 'nowrap' }}
                            onClick={() => reviewRequest('/api/hr/expense-claims', exp.id, 'Rejected')}
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* BUSINESS TRAVEL DESK */}
      <div className="hrSectionCard">
        <div className="hrSectionHead">
          <div>
            <h3>Authorized Business Travel & Outstation Tours</h3>
            <p>Official travel desk with ticket booking, hotel accommodation, and daily per diem allowance.</p>
          </div>
        </div>

        <div className="hrTableContainer">
          <table className="hrTable">
            <thead>
              <tr>
                <th style={{ minWidth: '95px' }}>Travel No</th>
                <th style={{ minWidth: '130px' }}>Traveler</th>
                <th style={{ minWidth: '120px' }}>Destination</th>
                <th style={{ minWidth: '170px' }}>Dates</th>
                <th style={{ minWidth: '220px' }}>Purpose</th>
                <th style={{ minWidth: '130px' }}>Estimated Budget</th>
                <th style={{ minWidth: '130px' }}>Advance Issued</th>
                <th style={{ minWidth: '110px' }}>Approval Status</th>
                {isFinanceOrManager && <th style={{ minWidth: '150px' }}>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {travels.map(t => (
                <tr key={t.id}>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <strong style={{ color: '#123f91' }}>{t.travelNo}</strong>
                  </td>
                  <td>
                    <strong>{t.employeeName}</strong>
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <span style={{ fontWeight: 600 }}>{t.destination}</span>
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {t.startDate} &rarr; {t.endDate}
                  </td>
                  <td style={{ minWidth: '220px', maxWidth: '340px', whiteSpace: 'normal', wordBreak: 'break-word' }}>
                    {t.purpose}
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>PKR {t.estimatedExpense.toLocaleString()}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <strong style={{ color: '#059669' }}>PKR {t.advanceRequested.toLocaleString()}</strong>
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <span className="hrBadge success">{t.status}</span>
                  </td>
                  {isFinanceOrManager && <td style={{ whiteSpace: 'nowrap' }}>
                    {t.status === 'Pending Approval' && <div style={{ display: 'flex', gap: '6px' }}>
                      <button type="button" className="button primary" onClick={() => reviewRequest('/api/hr/travel-requests', t.id, 'Approved')}>Approve</button>
                      <button type="button" className="button secondary" onClick={() => reviewRequest('/api/hr/travel-requests', t.id, 'Rejected')}>Reject</button>
                    </div>}
                  </td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL: SUBMIT EXPENSE */}
      {showExpenseModal && (
        <div className="hrModalOverlay" onClick={() => setShowExpenseModal(false)}>
          <div className="hrModalContent" onClick={e => e.stopPropagation()}>
            <form onSubmit={handleSubmitExpense}>
              <div className="hrModalHeader">
                <h3>Submit Expense Reimbursement Claim</h3>
                <button type="button" onClick={() => setShowExpenseModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                  <X size={18} />
                </button>
              </div>

              <div className="hrModalBody">
                <div className="hrFormGroup">
                  <label>Expense Category *</label>
                  <select value={category} onChange={e => setCategory(e.target.value as any)}>
                    <option value="Fuel & Transport">Fuel & Transport / Mileage</option>
                    <option value="Client Meeting">Client / Vendor Business Lunch</option>
                    <option value="Travel & Lodging">Outstation Hotel & Lodging</option>
                    <option value="Office Supplies">Stationery & Emergency Tools</option>
                    <option value="Meals">Overtime Meal Allowance</option>
                  </select>
                </div>

                <div className="hrFormGroup">
                  <label>Amount (PKR) *</label>
                  <input
                    type="number"
                    value={amount}
                    onChange={e => setAmount(e.target.value)}
                    required
                  />
                </div>

                <div className="hrFormGroup">
                  <label>Business Description / Justification *</label>
                  <textarea
                    rows={3}
                    value={description}
                    onChange={e => setDescription(e.target.value)}
                    placeholder="e.g. Fuel purchased for company vehicle to deliver samples to Faisalabad buyer..."
                    required
                  />
                </div>

                <div className="hrFormGroup">
                  <label>Attach Bill / Receipt Name *</label>
                  <input
                    type="text"
                    value={receiptName}
                    onChange={e => setReceiptName(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="hrModalFooter">
                <button type="button" className="button secondary" onClick={() => setShowExpenseModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="button primary">
                  Submit Claim to HR
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: SUBMIT TRAVEL REQUEST */}
      {showTravelModal && (
        <div className="hrModalOverlay" onClick={() => setShowTravelModal(false)}>
          <div className="hrModalContent" onClick={e => e.stopPropagation()}>
            <form onSubmit={handleSubmitTravel}>
              <div className="hrModalHeader">
                <h3>Request Official Business Travel Authorization</h3>
                <button type="button" onClick={() => setShowTravelModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                  <X size={18} />
                </button>
              </div>

              <div className="hrModalBody">
                <div className="hrFormGroup">
                  <label>Destination City / Plant *</label>
                  <input
                    type="text"
                    value={travelDestination}
                    onChange={e => setTravelDestination(e.target.value)}
                    required
                  />
                </div>

                <div className="hrFormRow">
                  <div className="hrFormGroup">
                    <label>Departure Date *</label>
                    <input
                      type="date"
                      value={travelStartDate}
                      onChange={e => setTravelStartDate(e.target.value)}
                      required
                    />
                  </div>
                  <div className="hrFormGroup">
                    <label>Return Date *</label>
                    <input
                      type="date"
                      value={travelEndDate}
                      onChange={e => setTravelEndDate(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="hrFormGroup">
                  <label>Official Travel Purpose *</label>
                  <textarea
                    rows={3}
                    value={travelPurpose}
                    onChange={e => setTravelPurpose(e.target.value)}
                    required
                  />
                </div>

                <div className="hrFormRow">
                  <div className="hrFormGroup">
                    <label>Estimated Total Cost (PKR)</label>
                    <input
                      type="number"
                      value={travelEstimated}
                      onChange={e => setTravelEstimated(e.target.value)}
                    />
                  </div>
                  <div className="hrFormGroup">
                    <label>Travel Advance Required (PKR)</label>
                    <input
                      type="number"
                      value={travelAdvance}
                      onChange={e => setTravelAdvance(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div className="hrModalFooter">
                <button type="button" className="button secondary" onClick={() => setShowTravelModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="button primary">
                  Submit Travel Request to HR
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
