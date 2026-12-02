import React, { useState, useMemo } from 'react';
import { Plus, Plane, X, Search } from 'lucide-react';
import { BusinessTravel, ExpenseClaim } from '../hrService';
import { api } from '../../../services/api';
import {
  HrPageHeader,
  HrMetricStrip,
  HrSubNav,
  HrFilterToolbar,
  HrPagination,
  HrEmptyState,
} from './HrUiPrimitives';

interface Props {
  expenses: ExpenseClaim[];
  travels: BusinessTravel[];
  currentRole: string;
  onRefresh: () => void;
  notify: (msg: string) => void;
  currentUserId?: string;
  workspaceControls?: React.ReactNode;
}

export const ExpenseTravelTab: React.FC<Props> = ({
  expenses,
  travels,
  currentRole,
  onRefresh,
  notify,
  currentUserId = 'emp-001',
  workspaceControls,
}) => {
  const [activeTab, setActiveTab] = useState<'expenses' | 'travel'>('expenses');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [page, setPage] = useState(1);
  const pageSize = 12;

  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [showTravelModal, setShowTravelModal] = useState(false);

  const [category, setCategory] = useState<ExpenseClaim['category']>('Fuel & Transport');
  const [amount, setAmount] = useState('7500');
  const [description, setDescription] = useState('');
  const [receiptName, setReceiptName] = useState('fuel-slip.pdf');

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

  const scopedExpenses = useMemo(
    () => expenses.filter((e) => (isEmployeeOnly ? e.employeeId === currentUserId : true)),
    [expenses, isEmployeeOnly, currentUserId]
  );

  const filteredExpenses = useMemo(() => {
    const q = search.toLowerCase();
    return scopedExpenses.filter((e) => {
      if (statusFilter !== 'All' && e.status !== statusFilter) return false;
      if (
        q &&
        !e.employeeName.toLowerCase().includes(q) &&
        !e.category.toLowerCase().includes(q) &&
        !e.description.toLowerCase().includes(q) &&
        !e.claimNo.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [scopedExpenses, search, statusFilter]);

  const filteredTravels = useMemo(() => {
    const q = search.toLowerCase();
    return travels.filter((t) => {
      if (statusFilter !== 'All' && t.status !== statusFilter) return false;
      if (
        q &&
        !t.employeeName.toLowerCase().includes(q) &&
        !t.destination.toLowerCase().includes(q) &&
        !t.purpose.toLowerCase().includes(q) &&
        !t.travelNo.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [travels, search, statusFilter]);

  const currentItemsCount = activeTab === 'expenses' ? filteredExpenses.length : filteredTravels.length;
  const totalPages = Math.max(1, Math.ceil(currentItemsCount / pageSize));
  const pagedExpenses = useMemo(
    () => filteredExpenses.slice((page - 1) * pageSize, page * pageSize),
    [filteredExpenses, page]
  );
  const pagedTravels = useMemo(
    () => filteredTravels.slice((page - 1) * pageSize, page * pageSize),
    [filteredTravels, page]
  );

  const totalClaimed = scopedExpenses.reduce((sum, e) => sum + e.amount, 0);
  const pendingClaimsCount = scopedExpenses.filter((e) => e.status === 'Submitted').length;
  const approvedClaimsAmount = scopedExpenses
    .filter((e) => e.status === 'Approved')
    .reduce((sum, e) => sum + e.amount, 0);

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
    <>
      <HrPageHeader
        eyebrow="Reimbursements & Travel"
        title="Expense Claims &amp; Travel Desk"
        subtitle="Out-of-pocket reimbursement claims, digital receipts, and official outstation travel requests."
        actions={
          <>
            <button type="button" className="hrBtnSecondary" onClick={() => setShowTravelModal(true)}>
              <Plane size={14} /> Request Travel
            </button>
            <button type="button" className="hrBtnPrimary" onClick={() => setShowExpenseModal(true)}>
              <Plus size={14} /> New Expense Claim
            </button>
          </>
        }
        workspaceControls={workspaceControls}
      />

      <HrMetricStrip
        items={[
          { label: 'Total Claimed', value: `PKR ${totalClaimed.toLocaleString()}`, hint: `${scopedExpenses.length} claims filed`, tone: 'primary' },
          { label: 'Pending Review', value: pendingClaimsCount, hint: 'Awaiting manager or finance check', tone: pendingClaimsCount > 0 ? 'warning' : 'neutral' },
          { label: 'Approved Payouts', value: `PKR ${approvedClaimsAmount.toLocaleString()}`, hint: 'Cleared for reimbursement', tone: 'success' },
          { label: 'Travel Authorizations', value: travels.length, hint: `${travels.filter((t) => t.status === 'Pending Approval').length} pending approval`, tone: 'neutral' },
        ]}
      />

      <HrSubNav
        tabs={[
          { id: 'expenses', label: 'Expense Claims', count: scopedExpenses.length },
          { id: 'travel', label: 'Business Travel', count: travels.length },
        ]}
        activeTab={activeTab}
        onChange={(id) => {
          setActiveTab(id as typeof activeTab);
          setStatusFilter('All');
          setPage(1);
        }}
      />

      <section className="hrPanel">
        <HrFilterToolbar
          left={
            <>
              <div className="hrSearchField">
                <Search size={14} />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder={activeTab === 'expenses' ? 'Search claim ref, employee, category...' : 'Search travel ref, destination, traveler...'}
                />
              </div>
              <select
                className="hrSelectCompact"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="All">All Statuses</option>
                {activeTab === 'expenses' ? (
                  <>
                    <option value="Submitted">Submitted</option>
                    <option value="Approved">Approved</option>
                    <option value="Rejected">Rejected</option>
                  </>
                ) : (
                  <>
                    <option value="Pending Approval">Pending Approval</option>
                    <option value="Approved">Approved</option>
                    <option value="Rejected">Rejected</option>
                  </>
                )}
              </select>
            </>
          }
        />

        {activeTab === 'expenses' ? (
          pagedExpenses.length === 0 ? (
            <HrEmptyState
              title="No expense claims found"
              description="Submit a reimbursement claim with receipt details or clear the filter."
              action={
                <button type="button" className="hrBtnPrimary hrBtnSm" onClick={() => setShowExpenseModal(true)}>
                  Submit Expense Claim
                </button>
              }
            />
          ) : (
            <div className="hrTableWrap">
              <table className="hrDataTable">
                <thead>
                  <tr>
                    <th>Claim Ref</th>
                    <th>Employee</th>
                    <th>Category</th>
                    <th>Description</th>
                    <th>Date</th>
                    <th className="num">Amount (PKR)</th>
                    <th>Receipt</th>
                    <th>Status</th>
                    {isFinanceOrManager && <th>Review</th>}
                  </tr>
                </thead>
                <tbody>
                  {pagedExpenses.map((exp) => (
                    <tr key={exp.id}>
                      <td className="nowrap"><strong>{exp.claimNo}</strong></td>
                      <td className="nowrap">
                        <strong>{exp.employeeName}</strong>
                        <div style={{ fontSize: 11, color: 'var(--hr-muted)' }}>{exp.department}</div>
                      </td>
                      <td className="nowrap"><span className="hrBadge neutral">{exp.category}</span></td>
                      <td style={{ minWidth: 200, maxWidth: 320 }}>{exp.description}</td>
                      <td className="nowrap" style={{ color: 'var(--hr-muted)' }}>{exp.date}</td>
                      <td className="nowrap num"><strong>PKR {exp.amount.toLocaleString()}</strong></td>
                      <td className="nowrap" style={{ fontSize: 12, color: 'var(--hr-muted)' }}>{exp.receiptName || 'Attached'}</td>
                      <td className="nowrap">
                        <span
                          className={`hrBadge ${
                            exp.status === 'Approved' ? 'success' : exp.status === 'Rejected' ? 'danger' : 'warning'
                          }`}
                        >
                          {exp.status}
                        </span>
                      </td>
                      {isFinanceOrManager && (
                        <td className="nowrap">
                          {exp.status === 'Submitted' ? (
                            <div style={{ display: 'flex', gap: 6 }}>
                              <button type="button" className="hrBtnPrimary hrBtnSm" onClick={() => reviewRequest('/api/hr/expense-claims', exp.id, 'Approved')}>
                                Approve
                              </button>
                              <button type="button" className="hrBtnDanger hrBtnSm" onClick={() => reviewRequest('/api/hr/expense-claims', exp.id, 'Rejected')}>
                                Reject
                              </button>
                            </div>
                          ) : (
                            <span style={{ fontSize: 12, color: 'var(--hr-muted)' }}>Reviewed</span>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : pagedTravels.length === 0 ? (
          <HrEmptyState
            title="No travel requests found"
            description="Request official travel authorization before outstation trips."
            action={
              <button type="button" className="hrBtnPrimary hrBtnSm" onClick={() => setShowTravelModal(true)}>
                Request Travel
              </button>
            }
          />
        ) : (
          <div className="hrTableWrap">
            <table className="hrDataTable">
              <thead>
                <tr>
                  <th>Travel Ref</th>
                  <th>Traveler</th>
                  <th>Destination</th>
                  <th>Dates</th>
                  <th>Purpose</th>
                  <th className="num">Estimated Cost</th>
                  <th className="num">Advance</th>
                  <th>Status</th>
                  {isFinanceOrManager && <th>Review</th>}
                </tr>
              </thead>
              <tbody>
                {pagedTravels.map((t) => (
                  <tr key={t.id}>
                    <td className="nowrap"><strong>{t.travelNo}</strong></td>
                    <td className="nowrap"><strong>{t.employeeName}</strong></td>
                    <td className="nowrap">{t.destination}</td>
                    <td className="nowrap">{t.startDate} → {t.endDate}</td>
                    <td style={{ minWidth: 200, maxWidth: 320 }}>{t.purpose}</td>
                    <td className="nowrap num">PKR {t.estimatedExpense.toLocaleString()}</td>
                    <td className="nowrap num"><strong style={{ color: 'var(--hr-success)' }}>PKR {t.advanceRequested.toLocaleString()}</strong></td>
                    <td className="nowrap">
                      <span
                        className={`hrBadge ${
                          t.status === 'Approved' ? 'success' : t.status === 'Rejected' ? 'danger' : 'warning'
                        }`}
                      >
                        {t.status}
                      </span>
                    </td>
                    {isFinanceOrManager && (
                      <td className="nowrap">
                        {t.status === 'Pending Approval' ? (
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button type="button" className="hrBtnPrimary hrBtnSm" onClick={() => reviewRequest('/api/hr/travel-requests', t.id, 'Approved')}>
                              Approve
                            </button>
                            <button type="button" className="hrBtnDanger hrBtnSm" onClick={() => reviewRequest('/api/hr/travel-requests', t.id, 'Rejected')}>
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span style={{ fontSize: 12, color: 'var(--hr-muted)' }}>Reviewed</span>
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
          page={page}
          totalPages={totalPages}
          totalItems={currentItemsCount}
          pageSize={pageSize}
          onPageChange={setPage}
        />
      </section>

      {/* MODAL: SUBMIT EXPENSE */}
      {showExpenseModal && (
        <div className="hrModalOverlay" onClick={() => setShowExpenseModal(false)}>
          <div className="hrModalContent" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleSubmitExpense}>
              <div className="hrModalHeader">
                <h3>Submit Expense Reimbursement Claim</h3>
                <button type="button" className="hrBtnIcon" style={{ width: 28, height: 28 }} onClick={() => setShowExpenseModal(false)}>
                  <X size={16} />
                </button>
              </div>

              <div className="hrModalBody">
                <div className="hrFormGroup">
                  <label>Expense Category *</label>
                  <select value={category} onChange={(e) => setCategory(e.target.value as ExpenseClaim['category'])}>
                    <option value="Fuel & Transport">Fuel &amp; Transport / Mileage</option>
                    <option value="Client Meeting">Client / Vendor Business Lunch</option>
                    <option value="Travel & Lodging">Outstation Hotel &amp; Lodging</option>
                    <option value="Office Supplies">Stationery &amp; Emergency Tools</option>
                    <option value="Meals">Overtime Meal Allowance</option>
                  </select>
                </div>

                <div className="hrFormGroup">
                  <label>Amount (PKR) *</label>
                  <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} required />
                </div>

                <div className="hrFormGroup">
                  <label>Business Description / Justification *</label>
                  <textarea
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="e.g. Fuel purchased for company vehicle to deliver samples to Faisalabad buyer..."
                    required
                  />
                </div>

                <div className="hrFormGroup">
                  <label>Attach Bill / Receipt Name *</label>
                  <input type="text" value={receiptName} onChange={(e) => setReceiptName(e.target.value)} required />
                </div>
              </div>

              <div className="hrModalFooter">
                <button type="button" className="hrBtnSecondary" onClick={() => setShowExpenseModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="hrBtnPrimary">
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
          <div className="hrModalContent" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleSubmitTravel}>
              <div className="hrModalHeader">
                <h3>Request Official Business Travel Authorization</h3>
                <button type="button" className="hrBtnIcon" style={{ width: 28, height: 28 }} onClick={() => setShowTravelModal(false)}>
                  <X size={16} />
                </button>
              </div>

              <div className="hrModalBody">
                <div className="hrFormGroup">
                  <label>Destination City / Plant *</label>
                  <input type="text" value={travelDestination} onChange={(e) => setTravelDestination(e.target.value)} required />
                </div>

                <div className="hrFormRow">
                  <div className="hrFormGroup">
                    <label>Departure Date *</label>
                    <input type="date" value={travelStartDate} onChange={(e) => setTravelStartDate(e.target.value)} required />
                  </div>
                  <div className="hrFormGroup">
                    <label>Return Date *</label>
                    <input type="date" value={travelEndDate} onChange={(e) => setTravelEndDate(e.target.value)} required />
                  </div>
                </div>

                <div className="hrFormGroup">
                  <label>Official Travel Purpose *</label>
                  <textarea rows={3} value={travelPurpose} onChange={(e) => setTravelPurpose(e.target.value)} required />
                </div>

                <div className="hrFormRow">
                  <div className="hrFormGroup">
                    <label>Estimated Total Cost (PKR)</label>
                    <input type="number" value={travelEstimated} onChange={(e) => setTravelEstimated(e.target.value)} />
                  </div>
                  <div className="hrFormGroup">
                    <label>Travel Advance Required (PKR)</label>
                    <input type="number" value={travelAdvance} onChange={(e) => setTravelAdvance(e.target.value)} />
                  </div>
                </div>
              </div>

              <div className="hrModalFooter">
                <button type="button" className="hrBtnSecondary" onClick={() => setShowTravelModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="hrBtnPrimary">
                  Submit Travel Request to HR
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
