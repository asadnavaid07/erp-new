// Accounts & Financial Reports API Service
import { API_BASE as BACKEND_BASE } from '../../services/api';
const API_BASE = `${BACKEND_BASE}/api/accounts`;

export type AccountItem = {
  id: number;
  account_code: string;
  account_name: string;
  parent_code: string | null;
  parent_name: string | null;
  root_type: 'Asset' | 'Liability' | 'Equity' | 'Income' | 'Expense';
  account_type: string;
  currency: string;
  is_group: boolean;
  balance: number;
  company: string;
  status: string;
  created_at: string;
  updated_at: string;
};

export type JournalEntryItem = {
  id?: number;
  account_code: string;
  account_name: string;
  party_type?: string | null;
  party?: string | null;
  debit: number;
  credit: number;
  user_remark?: string | null;
};

export type JournalEntry = {
  id: number;
  entry_number: string;
  voucher_type: string;
  posting_date: string;
  company: string;
  reference_no: string | null;
  reference_date: string | null;
  total_debit: number;
  total_credit: number;
  difference: number;
  user_remarks: string | null;
  status: 'Draft' | 'Submitted' | 'Cancelled';
  created_at: string;
  updated_at: string;
  items: JournalEntryItem[];
};

export type GeneralLedgerRow = {
  posting_date: string;
  account_code: string;
  account_name: string;
  voucher_type: string;
  voucher_no: string;
  party: string | null;
  remarks: string | null;
  debit: number;
  credit: number;
  balance: number;
};

export type TrialBalanceRow = {
  account_code: string;
  account_name: string;
  root_type: string;
  is_group: boolean;
  opening_balance: number;
  debit: number;
  credit: number;
  closing_balance: number;
};

export type BalanceSheetLine = {
  account_code: string;
  account_name: string;
  amount: number;
};

export type BalanceSheetSection = {
  title: string;
  items: BalanceSheetLine[];
  total: number;
};

export type BalanceSheetReport = {
  as_of_date: string;
  assets: BalanceSheetSection[];
  total_assets: number;
  liabilities: BalanceSheetSection[];
  total_liabilities: number;
  equity: BalanceSheetSection[];
  total_equity: number;
  total_liabilities_and_equity: number;
  is_balanced: boolean;
};

export type ProfitLossSection = {
  title: string;
  items: BalanceSheetLine[];
  total: number;
};

export type ProfitLossReport = {
  period: string;
  from_date: string;
  to_date: string;
  revenue_sections: ProfitLossSection[];
  total_revenue: number;
  cogs_sections: ProfitLossSection[];
  total_cogs: number;
  gross_profit: number;
  gross_margin_pct: number;
  expense_sections: ProfitLossSection[];
  total_expenses: number;
  operating_profit: number;
  net_profit: number;
};

export type ARAPRow = {
  party_name: string;
  account_name: string;
  total_amount: number;
  paid_amount: number;
  outstanding_amount: number;
  age_0_30: number;
  age_31_60: number;
  age_61_90: number;
  age_90_plus: number;
  status: string;
};

export type DashboardSummary = {
  kpis: {
    total_liquidity: number;
    total_receivable: number;
    total_payable: number;
    total_revenue: number;
    total_expenses: number;
    net_profit: number;
    gross_margin_pct: number;
  };
  monthly_trend: Array<{ month: string; income: number; expense: number; profit: number }>;
  recent_vouchers: Array<{
    id: number;
    entry_number: string;
    voucher_type: string;
    posting_date: string;
    total_amount: number;
    status: string;
    remarks: string;
  }>;
  total_accounts_count: number;
  total_vouchers_count: number;
};

export async function fetchChartOfAccounts(params?: { root_type?: string; search?: string }): Promise<AccountItem[]> {
  const query = new URLSearchParams();
  if (params?.root_type && params.root_type !== 'All') query.append('root_type', params.root_type);
  if (params?.search) query.append('search', params.search);

  const res = await fetch(`${API_BASE}/chart?${query.toString()}`);
  if (!res.ok) throw new Error('Failed to load Chart of Accounts');
  return res.json();
}

export async function createAccount(data: Partial<AccountItem>): Promise<AccountItem> {
  const res = await fetch(`${API_BASE}/chart`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || 'Failed to create account');
  }
  return res.json();
}

export async function updateAccount(id: number, data: Partial<AccountItem>): Promise<AccountItem> {
  const res = await fetch(`${API_BASE}/chart/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || 'Failed to update account');
  }
  return res.json();
}

export async function deleteAccount(id: number): Promise<void> {
  const res = await fetch(`${API_BASE}/chart/${id}`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || 'Failed to delete account');
  }
}

export async function fetchJournalEntries(params?: {
  status_filter?: string;
  voucher_type?: string;
  search?: string;
  from_date?: string;
  to_date?: string;
}): Promise<JournalEntry[]> {
  const query = new URLSearchParams();
  if (params?.status_filter && params.status_filter !== 'All') query.append('status_filter', params.status_filter);
  if (params?.voucher_type && params.voucher_type !== 'All') query.append('voucher_type', params.voucher_type);
  if (params?.search) query.append('search', params.search);
  if (params?.from_date) query.append('from_date', params.from_date);
  if (params?.to_date) query.append('to_date', params.to_date);

  const res = await fetch(`${API_BASE}/journal-entries?${query.toString()}`);
  if (!res.ok) throw new Error('Failed to load Journal Entries');
  return res.json();
}

export async function fetchJournalEntry(id: number): Promise<JournalEntry> {
  const res = await fetch(`${API_BASE}/journal-entries/${id}`);
  if (!res.ok) throw new Error('Failed to load Journal Entry details');
  return res.json();
}

export async function createJournalEntry(
  data: {
    voucher_type: string;
    posting_date: string;
    reference_no?: string;
    user_remarks?: string;
    items: Array<{
      account_code: string;
      account_name: string;
      party_type?: string;
      party?: string;
      debit: number;
      credit: number;
      user_remark?: string;
    }>;
  },
  autoSubmit = false
): Promise<JournalEntry> {
  const res = await fetch(`${API_BASE}/journal-entries?auto_submit=${autoSubmit}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || 'Failed to create journal entry');
  }
  return res.json();
}

export async function submitJournalEntry(id: number): Promise<JournalEntry> {
  const res = await fetch(`${API_BASE}/journal-entries/${id}/submit`, {
    method: 'POST',
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || 'Failed to submit journal entry');
  }
  return res.json();
}

export async function cancelJournalEntry(id: number): Promise<JournalEntry> {
  const res = await fetch(`${API_BASE}/journal-entries/${id}/cancel`, {
    method: 'POST',
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || 'Failed to cancel journal entry');
  }
  return res.json();
}

export async function deleteJournalEntry(id: number): Promise<void> {
  const res = await fetch(`${API_BASE}/journal-entries/${id}`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || 'Failed to delete journal entry');
  }
}

export async function fetchGeneralLedger(params?: {
  account_code?: string;
  from_date?: string;
  to_date?: string;
  voucher_type?: string;
  search?: string;
}): Promise<GeneralLedgerRow[]> {
  const query = new URLSearchParams();
  if (params?.account_code && params.account_code !== 'All') query.append('account_code', params.account_code);
  if (params?.from_date) query.append('from_date', params.from_date);
  if (params?.to_date) query.append('to_date', params.to_date);
  if (params?.voucher_type && params.voucher_type !== 'All') query.append('voucher_type', params.voucher_type);
  if (params?.search) query.append('search', params.search);

  const res = await fetch(`${API_BASE}/reports/general-ledger?${query.toString()}`);
  if (!res.ok) throw new Error('Failed to load General Ledger');
  return res.json();
}

export async function fetchTrialBalance(asOfDate?: string): Promise<TrialBalanceRow[]> {
  const query = new URLSearchParams();
  if (asOfDate) query.append('as_of_date', asOfDate);

  const res = await fetch(`${API_BASE}/reports/trial-balance?${query.toString()}`);
  if (!res.ok) throw new Error('Failed to load Trial Balance');
  return res.json();
}

export async function fetchBalanceSheet(asOfDate?: string): Promise<BalanceSheetReport> {
  const query = new URLSearchParams();
  if (asOfDate) query.append('as_of_date', asOfDate);

  const res = await fetch(`${API_BASE}/reports/balance-sheet?${query.toString()}`);
  if (!res.ok) throw new Error('Failed to load Balance Sheet');
  return res.json();
}

export async function fetchProfitLoss(fromDate?: string, toDate?: string): Promise<ProfitLossReport> {
  const query = new URLSearchParams();
  if (fromDate) query.append('from_date', fromDate);
  if (toDate) query.append('to_date', toDate);

  const res = await fetch(`${API_BASE}/reports/profit-and-loss?${query.toString()}`);
  if (!res.ok) throw new Error('Failed to load Profit & Loss Statement');
  return res.json();
}

export async function fetchAccountsReceivable(): Promise<ARAPRow[]> {
  const res = await fetch(`${API_BASE}/reports/accounts-receivable`);
  if (!res.ok) throw new Error('Failed to load Accounts Receivable report');
  return res.json();
}

export async function fetchAccountsPayable(): Promise<ARAPRow[]> {
  const res = await fetch(`${API_BASE}/reports/accounts-payable`);
  if (!res.ok) throw new Error('Failed to load Accounts Payable report');
  return res.json();
}

export async function fetchDashboardSummary(): Promise<DashboardSummary> {
  const res = await fetch(`${API_BASE}/dashboard-summary`);
  if (!res.ok) throw new Error('Failed to load Accounts Dashboard Summary');
  return res.json();
}
