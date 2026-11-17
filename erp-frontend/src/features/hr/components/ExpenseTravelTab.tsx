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
import { BusinessTravel, ExpenseClaim, hrService } from '../hrService';

interface Props {
  expenses: ExpenseClaim[];
  currentRole: string;
  onRefresh: () => void;
  notify: (msg: string) => void;
  currentUserId?: string;
}

export const ExpenseTravelTab: React.FC<Props> = ({
  expenses,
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

  const [travels, setTravels] = useState<BusinessTravel[]>([
    {
      id: 'trv-1',
      travelNo: 'TRV-2026-018',
      employeeId: 'emp-001',
      employeeName: 'Tariq Khan',
      department: 'Manufacturing',
      destination: 'Faisalabad Textile Expo',
      startDate: '2026-11-20',
      endDate: '2026-11-22',
      purpose: 'Technical session on high-speed rapier loom maintenance',
      estimatedExpense: 32000,
      advanceRequested: 20000,
      status: 'Approved'
    }
  ]);

  const isEmployeeOnly = currentRole === 'EMPLOYEE';
  const isFinanceOrManager =
    currentRole === 'DEPT_HEAD' ||
    currentRole === 'FINANCE' ||
    currentRole === 'CFO' ||
    currentRole === 'ADMIN' ||
    currentRole === 'SUPERADMIN';

  const displayExpenses = expenses.filter(e => {
    if (isEmployeeOnly) return e.employeeId === currentUserId;
    return true;
  });

  const totalClaimed = displayExpenses.reduce((sum, e) => sum + e.amount, 0);

  const handleSubmitExpense = (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) {
      notify('Please enter a description for the expense');
      return;
    }
    hrService.submitExpense({
      employeeId: currentUserId,
      employeeName: 'Tariq Khan',
      department: 'Manufacturing',
      date: new Date().toISOString().split('T')[0],
      category,
      amount: parseFloat(amount) || 0,
      description: description.trim(),
      hasReceipt: true,
      receiptName
    });
    notify(`Expense claim of PKR ${Number(amount).toLocaleString()} submitted to Line Manager for approval.`);
    setShowExpenseModal(false);
    setDescription('');
    onRefresh();
  };

  const handleSubmitTravel = (e: React.FormEvent) => {
    e.preventDefault();
    const newTrv: BusinessTravel = {
      id: 'trv-' + Date.now(),
      travelNo: 'TRV-2026-' + String(travels.length + 20).padStart(3, '0'),
      employeeId: currentUserId,
      employeeName: 'Tariq Khan',
      department: 'Manufacturing',
      destination: travelDestination,
      startDate: travelStartDate,
      endDate: travelEndDate,
      purpose: travelPurpose,
      estimatedExpense: parseFloat(travelEstimated) || 0,
      advanceRequested: parseFloat(travelAdvance) || 0,
      status: 'Pending Approval'
    };
    setTravels([newTrv, ...travels]);
    notify(`Business travel request to ${travelDestination} submitted to Admin & CFO.`);
    setShowTravelModal(false);
  };

  const handleApproveExpense = (id: string) => {
    hrService.updateExpenseStatus(id, 'Approved');
    notify('Expense claim approved and cleared for reimbursement.');
    onRefresh();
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
          <span className="hrKpiLabel">Pending Manager Review</span>
          <span className="hrKpiValue">PKR 6,800</span>
          <span className="hrKpiSub">Awaiting Line Manager sign-off</span>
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
                        <button
                          type="button"
                          className="button primary"
                          style={{ padding: '3px 8px', fontSize: '11px', background: '#059669', borderColor: '#059669', whiteSpace: 'nowrap' }}
                          onClick={() => handleApproveExpense(exp.id)}
                        >
                          Approve
                        </button>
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
                  Submit Claim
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
                  Submit Travel Authorization
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
