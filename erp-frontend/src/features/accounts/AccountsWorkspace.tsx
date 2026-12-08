import React, { useEffect, useMemo, useState } from 'react';
import './accounts.css';
import { OFFICIAL_COMPANY_NAME, openOfficialHtmlPrintWindow } from '../../components/OfficialLetterhead';
import {
  Activity,
  AlertCircle,
  ArrowDownLeft,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  Eye,
  FileCheck2,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  Filter,
  Folder,
  FolderOpen,
  Layers,
  Landmark,
  Plus,
  Printer,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import {
  AccountItem,
  ARAPRow,
  BalanceSheetReport,
  createAccount,
  createJournalEntry,
  DashboardSummary,
  deleteAccount,
  deleteJournalEntry,
  fetchAccountsPayable,
  fetchAccountsReceivable,
  fetchBalanceSheet,
  fetchChartOfAccounts,
  fetchDashboardSummary,
  fetchGeneralLedger,
  fetchJournalEntries,
  fetchJournalEntry,
  fetchProfitLoss,
  fetchTrialBalance,
  GeneralLedgerRow,
  JournalEntry,
  ProfitLossReport,
  submitJournalEntry,
  cancelJournalEntry,
  TrialBalanceRow,
  updateAccount,
} from './api';

const money = (n: number) =>
  new Intl.NumberFormat('en-PK', {
    style: 'currency',
    currency: 'PKR',
    maximumFractionDigits: 0,
  }).format(n);

// Baseline initial data so UI is instantly responsive even before API responds
const DEFAULT_DASHBOARD: DashboardSummary = {
  kpis: {
    total_liquidity: 42200000,
    total_receivable: 18750000,
    total_payable: 11650000,
    total_revenue: 74950000,
    total_expenses: 62800000,
    net_profit: 12150000,
    gross_margin_pct: 36.5,
  },
  monthly_trend: [
    { month: 'Jul', income: 5800000, expense: 4200000, profit: 1600000 },
    { month: 'Aug', income: 6400000, expense: 4500000, profit: 1900000 },
    { month: 'Sep', income: 7100000, expense: 4900000, profit: 2200000 },
    { month: 'Oct', income: 7800000, expense: 5300000, profit: 2500000 },
    { month: 'Nov', income: 8200000, expense: 5700000, profit: 2500000 },
    { month: 'Dec', income: 8900000, expense: 6100000, profit: 2800000 },
  ],
  recent_vouchers: [
    { id: 1, entry_number: 'JV-2026-0001', voucher_type: 'Opening Entry', posting_date: '2026-07-01', total_amount: 75500000, status: 'Submitted', remarks: 'Fiscal Year 2026-27 Opening Balances' },
    { id: 2, entry_number: 'JV-2026-0002', voucher_type: 'Bank Entry', posting_date: '2026-08-15', total_amount: 945000, status: 'Submitted', remarks: 'Customer payment received Nexa Retail' },
    { id: 3, entry_number: 'JV-2026-0003', voucher_type: 'Cash Entry', posting_date: '2026-09-10', total_amount: 320000, status: 'Submitted', remarks: 'Factory emergency maintenance & spare parts' },
    { id: 4, entry_number: 'JV-2026-0004', voucher_type: 'Journal Entry', posting_date: '2026-10-25', total_amount: 1450000, status: 'Submitted', remarks: 'Monthly electricity accrual LESCO Unit 3' },
    { id: 5, entry_number: 'JV-2026-0005', voucher_type: 'Bank Entry', posting_date: '2026-11-02', total_amount: 156700, status: 'Draft', remarks: 'Supplier payment disbursed to Northstar Packaging' },
  ],
  total_accounts_count: 36,
  total_vouchers_count: 5,
};

const DEFAULT_ACCOUNTS_SEED: AccountItem[] = [
  { id: 1, account_code: '1000', account_name: 'Assets', parent_code: null, parent_name: null, root_type: 'Asset', account_type: 'Group', currency: 'PKR', is_group: true, balance: 0, company: 'Al-Rahim Group of Companies', status: 'Active', created_at: '', updated_at: '' },
  { id: 2, account_code: '1100', account_name: 'Current Assets', parent_code: '1000', parent_name: 'Assets', root_type: 'Asset', account_type: 'Current Asset', currency: 'PKR', is_group: true, balance: 0, company: 'Al-Rahim Group of Companies', status: 'Active', created_at: '', updated_at: '' },
  { id: 3, account_code: '1110', account_name: 'Cash in Hand', parent_code: '1100', parent_name: 'Current Assets', root_type: 'Asset', account_type: 'Cash', currency: 'PKR', is_group: false, balance: 4850000, company: 'Al-Rahim Group of Companies', status: 'Active', created_at: '', updated_at: '' },
  { id: 4, account_code: '1120', account_name: 'HBL Main Operating A/C', parent_code: '1100', parent_name: 'Current Assets', root_type: 'Asset', account_type: 'Bank', currency: 'PKR', is_group: false, balance: 24500000, company: 'Al-Rahim Group of Companies', status: 'Active', created_at: '', updated_at: '' },
  { id: 5, account_code: '1125', account_name: 'Meezan Islamic Banking A/C', parent_code: '1100', parent_name: 'Current Assets', root_type: 'Asset', account_type: 'Bank', currency: 'PKR', is_group: false, balance: 12850000, company: 'Al-Rahim Group of Companies', status: 'Active', created_at: '', updated_at: '' },
  { id: 6, account_code: '1130', account_name: 'Accounts Receivable (Debtors)', parent_code: '1100', parent_name: 'Current Assets', root_type: 'Asset', account_type: 'Receivable', currency: 'PKR', is_group: false, balance: 18750000, company: 'Al-Rahim Group of Companies', status: 'Active', created_at: '', updated_at: '' },
  { id: 7, account_code: '1140', account_name: 'Raw Cotton & Yarn Inventory', parent_code: '1100', parent_name: 'Current Assets', root_type: 'Asset', account_type: 'Stock', currency: 'PKR', is_group: false, balance: 14200000, company: 'Al-Rahim Group of Companies', status: 'Active', created_at: '', updated_at: '' },
  { id: 8, account_code: '1200', account_name: 'Fixed Assets', parent_code: '1000', parent_name: 'Assets', root_type: 'Asset', account_type: 'Fixed Asset', currency: 'PKR', is_group: true, balance: 0, company: 'Al-Rahim Group of Companies', status: 'Active', created_at: '', updated_at: '' },
  { id: 9, account_code: '1210', account_name: 'Plant & Weaving Machinery', parent_code: '1200', parent_name: 'Fixed Assets', root_type: 'Asset', account_type: 'Fixed Asset', currency: 'PKR', is_group: false, balance: 45000000, company: 'Al-Rahim Group of Companies', status: 'Active', created_at: '', updated_at: '' },
  { id: 10, account_code: '2000', account_name: 'Liabilities', parent_code: null, parent_name: null, root_type: 'Liability', account_type: 'Group', currency: 'PKR', is_group: true, balance: 0, company: 'Al-Rahim Group of Companies', status: 'Active', created_at: '', updated_at: '' },
  { id: 11, account_code: '2100', account_name: 'Current Liabilities', parent_code: '2000', parent_name: 'Liabilities', root_type: 'Liability', account_type: 'Current Liability', currency: 'PKR', is_group: true, balance: 0, company: 'Al-Rahim Group of Companies', status: 'Active', created_at: '', updated_at: '' },
  { id: 12, account_code: '2110', account_name: 'Accounts Payable (Creditors)', parent_code: '2100', parent_name: 'Current Liabilities', root_type: 'Liability', account_type: 'Payable', currency: 'PKR', is_group: false, balance: 11650000, company: 'Al-Rahim Group of Companies', status: 'Active', created_at: '', updated_at: '' },
  { id: 13, account_code: '3000', account_name: 'Equity', parent_code: null, parent_name: null, root_type: 'Equity', account_type: 'Group', currency: 'PKR', is_group: true, balance: 0, company: 'Al-Rahim Group of Companies', status: 'Active', created_at: '', updated_at: '' },
  { id: 14, account_code: '3100', account_name: 'Paid-up Share Capital', parent_code: '3000', parent_name: 'Equity', root_type: 'Equity', account_type: 'Equity', currency: 'PKR', is_group: false, balance: 60000000, company: 'Al-Rahim Group of Companies', status: 'Active', created_at: '', updated_at: '' },
  { id: 15, account_code: '4000', account_name: 'Income', parent_code: null, parent_name: null, root_type: 'Income', account_type: 'Group', currency: 'PKR', is_group: true, balance: 0, company: 'Al-Rahim Group of Companies', status: 'Active', created_at: '', updated_at: '' },
  { id: 16, account_code: '4100', account_name: 'Textile Domestic Sales Revenue', parent_code: '4000', parent_name: 'Income', root_type: 'Income', account_type: 'Income Account', currency: 'PKR', is_group: false, balance: 48500000, company: 'Al-Rahim Group of Companies', status: 'Active', created_at: '', updated_at: '' },
  { id: 17, account_code: '5000', account_name: 'Expenses', parent_code: null, parent_name: null, root_type: 'Expense', account_type: 'Group', currency: 'PKR', is_group: true, balance: 0, company: 'Al-Rahim Group of Companies', status: 'Active', created_at: '', updated_at: '' },
  { id: 18, account_code: '5100', account_name: 'Cost of Goods Sold (COGS)', parent_code: '5000', parent_name: 'Expenses', root_type: 'Expense', account_type: 'Cost of Goods Sold', currency: 'PKR', is_group: false, balance: 38200000, company: 'Al-Rahim Group of Companies', status: 'Active', created_at: '', updated_at: '' },
];

const DEFAULT_BALANCE_SHEET: BalanceSheetReport = {
  as_of_date: new Date().toISOString().slice(0, 10),
  assets: [
    {
      title: 'Current Assets',
      total: 84750000,
      items: [
        { account_code: '1110', account_name: 'Cash in Hand', amount: 4850000 },
        { account_code: '1120', account_name: 'HBL Main Operating A/C', amount: 24500000 },
        { account_code: '1125', account_name: 'Meezan Islamic Banking A/C', amount: 12850000 },
        { account_code: '1130', account_name: 'Accounts Receivable (Debtors)', amount: 18750000 },
        { account_code: '1140', account_name: 'Raw Cotton & Yarn Inventory', amount: 14200000 },
        { account_code: '1150', account_name: 'Finished Textile Goods Inventory', amount: 9600000 },
      ],
    },
    {
      title: 'Fixed & Non-Current Assets',
      total: 48250000,
      items: [
        { account_code: '1210', account_name: 'Plant & Weaving Machinery', amount: 45000000 },
        { account_code: '1220', account_name: 'Commercial Logistics Vehicles', amount: 8500000 },
        { account_code: '1230', account_name: 'IT & Data Center Equipment', amount: 4200000 },
        { account_code: '1240', account_name: 'Accumulated Depreciation', amount: -9450000 },
      ],
    },
  ],
  total_assets: 133000000,
  liabilities: [
    {
      title: 'Current Liabilities',
      total: 18410000,
      items: [
        { account_code: '2110', account_name: 'Accounts Payable (Creditors)', amount: 11650000 },
        { account_code: '2120', account_name: 'Sales Tax / GST Payable (18%)', amount: 3420000 },
        { account_code: '2130', account_name: 'Withholding Tax Payable', amount: 890000 },
        { account_code: '2140', account_name: 'Accrued Salaries & Wages', amount: 2450000 },
      ],
    },
    {
      title: 'Long-Term Liabilities',
      total: 18500000,
      items: [
        { account_code: '2210', account_name: 'Bank Term Financing Facility', amount: 18500000 },
      ],
    },
  ],
  total_liabilities: 36910000,
  equity: [
    {
      title: "Shareholders' Equity & Reserves",
      total: 96090000,
      items: [
        { account_code: '3100', account_name: 'Paid-up Share Capital', amount: 60000000 },
        { account_code: '3200', account_name: 'Retained Earnings', amount: 23940000 },
        { account_code: '3300', account_name: 'Current Period Net Profit', amount: 12150000 },
      ],
    },
  ],
  total_equity: 96090000,
  total_liabilities_and_equity: 133000000,
  is_balanced: true,
};

const DEFAULT_PNL: ProfitLossReport = {
  period: '01 Jul 2026 – 30 Jun 2027',
  from_date: '2026-07-01',
  to_date: new Date().toISOString().slice(0, 10),
  revenue_sections: [
    {
      title: 'Operating Sales & Revenue',
      total: 74950000,
      items: [
        { account_code: '4100', account_name: 'Textile Domestic Sales Revenue', amount: 48500000 },
        { account_code: '4200', account_name: 'Export Fabric Sales Revenue', amount: 24800000 },
        { account_code: '4300', account_name: 'Scrap & Cotton Waste Sales', amount: 1650000 },
      ],
    },
  ],
  total_revenue: 74950000,
  cogs_sections: [
    {
      title: 'Direct Cost of Goods Sold & Production',
      total: 47600000,
      items: [
        { account_code: '5100', account_name: 'Cost of Goods Sold (COGS)', amount: 38200000 },
        { account_code: '5200', account_name: 'Direct Factory Labor & Wages', amount: 9400000 },
      ],
    },
  ],
  total_cogs: 47600000,
  gross_profit: 27350000,
  gross_margin_pct: 36.5,
  expense_sections: [
    {
      title: 'Operating & Administrative Expenses',
      total: 15200000,
      items: [
        { account_code: '5300', account_name: 'Factory Electricity & Power (LESCO)', amount: 6800000 },
        { account_code: '5400', account_name: 'Administrative & Office Salaries', amount: 4100000 },
        { account_code: '5500', account_name: 'Logistics & Freight Outward', amount: 2350000 },
        { account_code: '5600', account_name: 'Depreciation Expense', amount: 1950000 },
      ],
    },
  ],
  total_expenses: 62800000,
  operating_profit: 12150000,
  net_profit: 12150000,
};

interface AccountsWorkspaceProps {
  currentTab: string;
  onNavigate: (path: string) => void;
  notify: (msg: string) => void;
}

export default function AccountsWorkspace({
  currentTab,
  onNavigate,
  notify,
}: AccountsWorkspaceProps) {
  const tabs = [
    { key: 'dashboard', label: 'Dashboard', icon: BarChart3 },
    { key: 'chart-of-accounts', label: 'Chart of Accounts', icon: Folder },
    { key: 'journal-entry', label: 'Journal Entry', icon: FilePlus2 },
    { key: 'general-ledger', label: 'General Ledger', icon: BookOpen },
    { key: 'trial-balance', label: 'Trial Balance', icon: Layers },
    { key: 'balance-sheet', label: 'Balance Sheet', icon: Landmark },
    { key: 'profit-and-loss', label: 'Profit and Loss', icon: TrendingUp },
    { key: 'accounts-receivable', label: 'Accounts Receivable', icon: ArrowDownLeft },
    { key: 'accounts-payable', label: 'Accounts Payable', icon: ArrowUpRight },
  ];

  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState(currentTab || 'dashboard');

  useEffect(() => {
    setActiveTab(currentTab || 'dashboard');
  }, [currentTab]);

  const switchTab = (key: string) => {
    setActiveTab(key);
    onNavigate(`/accounts/${key}`);
  };

  // State with baseline fallbacks
  const [dashboardData, setDashboardData] = useState<DashboardSummary>(DEFAULT_DASHBOARD);
  const [accounts, setAccounts] = useState<AccountItem[]>(DEFAULT_ACCOUNTS_SEED);
  const [coaFilter, setCoaFilter] = useState<'All' | 'Asset' | 'Liability' | 'Equity' | 'Income' | 'Expense'>('All');
  const [coaSearch, setCoaSearch] = useState('');
  const [coaViewMode, setCoaViewMode] = useState<'tree' | 'table'>('tree');
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<AccountItem | null>(null);
  const [accountForm, setAccountForm] = useState({
    account_code: '',
    account_name: '',
    root_type: 'Asset' as const,
    parent_code: '1100',
    parent_name: 'Current Assets',
    account_type: 'Current Asset',
    is_group: false,
    balance: 0,
  });

  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>([]);
  const [jvStatusFilter, setJvStatusFilter] = useState('All');
  const [jvTypeFilter, setJvTypeFilter] = useState('All');
  const [jvSearch, setJvSearch] = useState('');
  const [jvModalOpen, setJvModalOpen] = useState(false);
  const [selectedVoucher, setSelectedVoucher] = useState<JournalEntry | null>(null);
  const [jvForm, setJvForm] = useState({
    voucher_type: 'Journal Entry',
    posting_date: new Date().toISOString().slice(0, 10),
    reference_no: '',
    user_remarks: '',
    items: [
      { account_code: '1120', account_name: 'HBL Main Operating A/C', party_type: '', party: '', debit: 0, credit: 0, user_remark: '' },
      { account_code: '5100', account_name: 'Cost of Goods Sold (COGS)', party_type: '', party: '', debit: 0, credit: 0, user_remark: '' },
    ],
  });

  const [glRows, setGlRows] = useState<GeneralLedgerRow[]>([]);
  const [glAccountFilter, setGlAccountFilter] = useState('All');
  const [glVoucherType, setGlVoucherType] = useState('All');
  const [glSearch, setGlSearch] = useState('');
  const [glFromDate, setGlFromDate] = useState('2026-07-01');
  const [glToDate, setGlToDate] = useState(new Date().toISOString().slice(0, 10));

  const [tbRows, setTbRows] = useState<TrialBalanceRow[]>([]);
  const [tbAsOfDate, setTbAsOfDate] = useState(new Date().toISOString().slice(0, 10));

  const [balanceSheet, setBalanceSheet] = useState<BalanceSheetReport>(DEFAULT_BALANCE_SHEET);
  const [bsAsOfDate, setBsAsOfDate] = useState(new Date().toISOString().slice(0, 10));

  const [pnlReport, setPnlReport] = useState<ProfitLossReport>(DEFAULT_PNL);
  const [pnlFromDate, setPnlFromDate] = useState('2026-07-01');
  const [pnlToDate, setPnlToDate] = useState(new Date().toISOString().slice(0, 10));

  const [arRows, setArRows] = useState<ARAPRow[]>([]);
  const [arSearch, setArSearch] = useState('');
  const [arStatusFilter, setArStatusFilter] = useState('All');

  const [apRows, setApRows] = useState<ARAPRow[]>([]);
  const [apSearch, setApSearch] = useState('');
  const [apStatusFilter, setApStatusFilter] = useState('All');

  // Load functions with graceful fallback
  const loadDashboard = async () => {
    try {
      setLoading(true);
      const data = await fetchDashboardSummary();
      setDashboardData(data);
    } catch {
      // keep initial fallback
    } finally {
      setLoading(false);
    }
  };

  const loadChart = async () => {
    try {
      setLoading(true);
      const data = await fetchChartOfAccounts({ root_type: coaFilter, search: coaSearch });
      if (data && data.length > 0) setAccounts(data);
    } catch {
      // keep fallback
    } finally {
      setLoading(false);
    }
  };

  const loadJournalEntries = async () => {
    try {
      setLoading(true);
      const data = await fetchJournalEntries({
        status_filter: jvStatusFilter,
        voucher_type: jvTypeFilter,
        search: jvSearch,
      });
      setJournalEntries(data);
    } catch {
      // keep fallback
    } finally {
      setLoading(false);
    }
  };

  const loadGeneralLedger = async () => {
    try {
      setLoading(true);
      const data = await fetchGeneralLedger({
        account_code: glAccountFilter,
        voucher_type: glVoucherType,
        search: glSearch,
        from_date: glFromDate,
        to_date: glToDate,
      });
      setGlRows(data);
    } catch {
      // fallback
    } finally {
      setLoading(false);
    }
  };

  const loadTrialBalance = async () => {
    try {
      setLoading(true);
      const data = await fetchTrialBalance(tbAsOfDate);
      setTbRows(data);
    } catch {
      // fallback
    } finally {
      setLoading(false);
    }
  };

  const loadBalanceSheet = async () => {
    try {
      setLoading(true);
      const data = await fetchBalanceSheet(bsAsOfDate);
      setBalanceSheet(data);
    } catch {
      // keep fallback
    } finally {
      setLoading(false);
    }
  };

  const loadProfitLoss = async () => {
    try {
      setLoading(true);
      const data = await fetchProfitLoss(pnlFromDate, pnlToDate);
      setPnlReport(data);
    } catch {
      // keep fallback
    } finally {
      setLoading(false);
    }
  };

  const loadAR = async () => {
    try {
      setLoading(true);
      const data = await fetchAccountsReceivable();
      setArRows(data);
    } catch {
      // fallback
    } finally {
      setLoading(false);
    }
  };

  const loadAP = async () => {
    try {
      setLoading(true);
      const data = await fetchAccountsPayable();
      setApRows(data);
    } catch {
      // fallback
    } finally {
      setLoading(false);
    }
  };

  // Auto load active tab
  useEffect(() => {
    if (activeTab === 'dashboard') void loadDashboard();
    else if (activeTab === 'chart-of-accounts') void loadChart();
    else if (activeTab === 'journal-entry') void loadJournalEntries();
    else if (activeTab === 'general-ledger') {
      void loadGeneralLedger();
      void loadChart();
    } else if (activeTab === 'trial-balance') void loadTrialBalance();
    else if (activeTab === 'balance-sheet') void loadBalanceSheet();
    else if (activeTab === 'profit-and-loss') void loadProfitLoss();
    else if (activeTab === 'accounts-receivable') void loadAR();
    else if (activeTab === 'accounts-payable') void loadAP();
  }, [activeTab]);

  const jvTotals = useMemo(() => {
    const dr = jvForm.items.reduce((s, i) => s + (Number(i.debit) || 0), 0);
    const cr = jvForm.items.reduce((s, i) => s + (Number(i.credit) || 0), 0);
    return { debit: dr, credit: cr, diff: dr - cr, isBalanced: Math.abs(dr - cr) < 0.01 };
  }, [jvForm.items]);

  const tbTotals = useMemo(() => {
    const totDr = tbRows.reduce((s, r) => s + r.debit, 0);
    const totCr = tbRows.reduce((s, r) => s + r.credit, 0);
    return { debit: totDr, credit: totCr, isBalanced: Math.abs(totDr - totCr) < 1.0 };
  }, [tbRows]);

  const handleSaveAccount = async () => {
    if (!accountForm.account_code || !accountForm.account_name) {
      notify('Account code and name are required.');
      return;
    }
    try {
      if (editingAccount) {
        await updateAccount(editingAccount.id, accountForm);
        notify(`Account ${accountForm.account_code} updated successfully.`);
      } else {
        await createAccount(accountForm);
        notify(`Account ${accountForm.account_code} created successfully.`);
      }
      setAccountModalOpen(false);
      setEditingAccount(null);
      void loadChart();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save account');
    }
  };

  const handleDeleteAccount = async (id: number, code: string) => {
    if (!confirm(`Are you sure you want to delete account ${code}?`)) return;
    try {
      await deleteAccount(id);
      notify(`Account ${code} deleted.`);
      void loadChart();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to delete account');
    }
  };

  const handleSaveJournalEntry = async (autoSubmit: boolean) => {
    if (autoSubmit && !jvTotals.isBalanced) {
      notify(`Cannot submit unbalanced entry! Difference: PKR ${jvTotals.diff.toLocaleString()}`);
      return;
    }
    try {
      await createJournalEntry(jvForm, autoSubmit);
      notify(autoSubmit ? 'Journal Voucher submitted and posted to General Ledger.' : 'Draft Journal Voucher saved.');
      setJvModalOpen(false);
      setJvForm({
        voucher_type: 'Journal Entry',
        posting_date: new Date().toISOString().slice(0, 10),
        reference_no: '',
        user_remarks: '',
        items: [
          { account_code: '1120', account_name: 'HBL Main Operating A/C', party_type: '', party: '', debit: 0, credit: 0, user_remark: '' },
          { account_code: '5100', account_name: 'Cost of Goods Sold (COGS)', party_type: '', party: '', debit: 0, credit: 0, user_remark: '' },
        ],
      });
      void loadJournalEntries();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save voucher');
    }
  };

  const handleSubmitVoucher = async (id: number) => {
    try {
      await submitJournalEntry(id);
      notify('Voucher successfully submitted and posted to ledger.');
      if (selectedVoucher) {
        const updated = await fetchJournalEntry(id);
        setSelectedVoucher(updated);
      }
      void loadJournalEntries();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Submission failed');
    }
  };

  const handleCancelVoucher = async (id: number) => {
    if (!confirm('Are you sure you want to cancel this voucher?')) return;
    try {
      await cancelJournalEntry(id);
      notify('Voucher cancelled.');
      if (selectedVoucher) {
        const updated = await fetchJournalEntry(id);
        setSelectedVoucher(updated);
      }
      void loadJournalEntries();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Cancel failed');
    }
  };

  const handleDeleteVoucher = async (id: number) => {
    if (!confirm('Delete this draft voucher?')) return;
    try {
      await deleteJournalEntry(id);
      notify('Voucher deleted.');
      setSelectedVoucher(null);
      void loadJournalEntries();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const exportCSV = (filename: string, headers: string[], rows: (string | number)[][]) => {
    const csvContent = [headers.join(','), ...rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${filename}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify(`Exported ${filename}.csv`);
  };

  return (
    <div className="accountsModule">
      {/* Main Tab Content */}
      <div className="accountsContentArea">
        {/* ======================================================================= */}
        {/* TAB 1: FINANCIAL DASHBOARD */}
        {/* ======================================================================= */}
        {activeTab === 'dashboard' && (
          <div className="accountsDashboardView">
            {/* KPI Cards Strip */}
            <div className="metricGrid">
              <div className="metric card">
                <div className="metricTop">
                  <span className="metricIcon"><Wallet size={19} /></span>
                  <span className="delta">Live Ledger</span>
                </div>
                <small>Total Cash & Bank Liquidity</small>
                <strong>{money(dashboardData.kpis.total_liquidity)}</strong>
                <div className="metricFoot"><span>Available across active bank & cash accounts</span></div>
              </div>

              <div className="metric card">
                <div className="metricTop">
                  <span className="metricIcon"><ArrowDownLeft size={19} /></span>
                  <span className="delta">Receivables</span>
                </div>
                <small>Accounts Receivable (Debtors)</small>
                <strong>{money(dashboardData.kpis.total_receivable)}</strong>
                <div className="metricFoot"><span>Customer dues from active sales</span></div>
              </div>

              <div className="metric card">
                <div className="metricTop">
                  <span className="metricIcon"><ArrowUpRight size={19} /></span>
                  <span className="delta negative">Payables</span>
                </div>
                <small>Accounts Payable (Creditors)</small>
                <strong>{money(dashboardData.kpis.total_payable)}</strong>
                <div className="metricFoot"><span>Supplier liabilities due</span></div>
              </div>

              <div className="metric card">
                <div className="metricTop">
                  <span className="metricIcon"><TrendingUp size={19} /></span>
                  <span className="delta">{dashboardData.kpis.gross_margin_pct}% Margin</span>
                </div>
                <small>Fiscal Net Profit YTD</small>
                <strong>{money(dashboardData.kpis.net_profit)}</strong>
                <div className="metricFoot"><span>Revenue: {money(dashboardData.kpis.total_revenue)}</span></div>
              </div>
            </div>

            {/* Middle Grid: Monthly Chart & Quick Links */}
            <div className="accountsDashGrid">
              <section className="card pnlCard">
                <div className="cardHead">
                  <div>
                    <h2>Fiscal Income & Expense Trend</h2>
                    <p>Monthly financial movements for FY 2026-27 (PKR)</p>
                  </div>
                  <div className="cardTools">
                    <button className="textButton" onClick={() => switchTab('profit-and-loss')}>
                      Full P&L <ArrowRight size={14} />
                    </button>
                  </div>
                </div>

                <div className="summaryStrip">
                  <div className="summaryPrimary">
                    <small>YTD Net Profit</small>
                    <b>{money(dashboardData.kpis.net_profit)}</b>
                  </div>
                  <div>
                    <small>YTD Operating Revenue</small>
                    <b>{money(dashboardData.kpis.total_revenue)}</b>
                  </div>
                  <div>
                    <small>YTD Total Expenses</small>
                    <b>{money(dashboardData.kpis.total_expenses)}</b>
                  </div>
                </div>

                <div className="accountsBarGraph">
                  {dashboardData.monthly_trend.map((m, idx) => (
                    <div key={idx} className="accountsBarCol">
                      <div className="accountsBarGroup">
                        <div
                          className="barIncome"
                          style={{ height: `${Math.min(160, (m.income / 10000000) * 160)}px` }}
                          title={`${m.month} Revenue: ${money(m.income)}`}
                        />
                        <div
                          className="barExpense"
                          style={{ height: `${Math.min(160, (m.expense / 10000000) * 160)}px` }}
                          title={`${m.month} Expense: ${money(m.expense)}`}
                        />
                      </div>
                      <span className="accountsBarMonth">{m.month}</span>
                    </div>
                  ))}
                </div>
                <div className="accountsBarLegend">
                  <span><i className="legendBlue" /> Operating Revenue</span>
                  <span><i className="legendGold" /> Total Operating Expenses</span>
                </div>
              </section>

              {/* Quick Workflows & Liquidity Breakdown */}
              <section className="card accountsQuickNavCard">
                <div className="cardHead">
                  <div>
                    <h2>Quick Accounting Actions</h2>
                    <p>Fast access to everyday bookkeeping tasks</p>
                  </div>
                </div>

                <div className="quickActionsList">
                  <button className="quickActionBtn" onClick={() => switchTab('journal-entry')}>
                    <span className="actionIcon"><FilePlus2 size={18} /></span>
                    <div>
                      <b>Post Journal Entry</b>
                      <small>Record manual adjustments, bank or cash entries</small>
                    </div>
                    <ChevronRight size={16} />
                  </button>

                  <button className="quickActionBtn" onClick={() => switchTab('general-ledger')}>
                    <span className="actionIcon"><BookOpen size={18} /></span>
                    <div>
                      <b>Inspect General Ledger</b>
                      <small>Trace detailed transaction history and running balances</small>
                    </div>
                    <ChevronRight size={16} />
                  </button>

                  <button className="quickActionBtn" onClick={() => switchTab('trial-balance')}>
                    <span className="actionIcon"><Layers size={18} /></span>
                    <div>
                      <b>Run Trial Balance</b>
                      <small>Verify debit and credit ledger equality</small>
                    </div>
                    <ChevronRight size={16} />
                  </button>

                  <button className="quickActionBtn" onClick={() => switchTab('balance-sheet')}>
                    <span className="actionIcon"><Landmark size={18} /></span>
                    <div>
                      <b>View Balance Sheet</b>
                      <small>Inspect Assets, Liabilities and Shareholders Equity</small>
                    </div>
                    <ChevronRight size={16} />
                  </button>

                  <button className="quickActionBtn" onClick={() => switchTab('accounts-receivable')}>
                    <span className="actionIcon"><ArrowDownLeft size={18} /></span>
                    <div>
                      <b>Accounts Receivable Ageing</b>
                      <small>Monitor overdue customer invoices and collections</small>
                    </div>
                    <ChevronRight size={16} />
                  </button>
                </div>
              </section>
            </div>

            {/* Recent Journal Entries Table */}
            <div className="sectionTitle">
              <div>
                <h2>Recent Financial Vouchers</h2>
                <p>Latest posted and draft journal transactions</p>
              </div>
              <button className="textButton" onClick={() => switchTab('journal-entry')}>
                View all vouchers <ArrowUpRight size={15} />
              </button>
            </div>

            <div className="card accountsTableCard">
              <table className="accountsDataTable">
                <thead>
                  <tr>
                    <th>Voucher Number</th>
                    <th>Voucher Type</th>
                    <th>Posting Date</th>
                    <th>Description / Remarks</th>
                    <th style={{ textAlign: 'right' }}>Total Amount</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'center' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {dashboardData.recent_vouchers.map(v => (
                    <tr key={v.id}>
                      <td>
                        <strong className="voucherCode">{v.entry_number}</strong>
                      </td>
                      <td>{v.voucher_type}</td>
                      <td>{v.posting_date}</td>
                      <td className="descCell">{v.remarks}</td>
                      <td style={{ textAlign: 'right', fontWeight: 600 }}>{money(v.total_amount)}</td>
                      <td>
                        <span className={`statusBadge ${v.status.toLowerCase()}`}>{v.status}</span>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <button
                          className="textButton"
                          onClick={async () => {
                            try {
                              const full = await fetchJournalEntry(v.id);
                              setSelectedVoucher(full);
                            } catch {
                              setSelectedVoucher({
                                id: v.id,
                                entry_number: v.entry_number,
                                voucher_type: v.voucher_type,
                                posting_date: v.posting_date,
                                company: OFFICIAL_COMPANY_NAME,
                                reference_no: null,
                                reference_date: null,
                                total_debit: v.total_amount,
                                total_credit: v.total_amount,
                                difference: 0,
                                user_remarks: v.remarks,
                                status: v.status as any,
                                created_at: '',
                                updated_at: '',
                                items: [
                                  { account_code: '1120', account_name: 'HBL Main Operating A/C', debit: v.total_amount, credit: 0, user_remark: v.remarks },
                                  { account_code: '5100', account_name: 'Cost of Goods Sold (COGS)', debit: 0, credit: v.total_amount, user_remark: 'Ledger settlement' },
                                ],
                              });
                            }
                          }}
                        >
                          <Eye size={15} /> View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ======================================================================= */}
        {/* TAB 2: CHART OF ACCOUNTS */}
        {/* ======================================================================= */}
        {activeTab === 'chart-of-accounts' && (
          <div className="coaWorkspace">
            <div className="accountsFilterBar card">
              <div className="filterPills">
                {(['All', 'Asset', 'Liability', 'Equity', 'Income', 'Expense'] as const).map(rt => (
                  <button
                    key={rt}
                    className={`filterPill ${coaFilter === rt ? 'active' : ''}`}
                    onClick={() => {
                      setCoaFilter(rt);
                      void fetchChartOfAccounts({ root_type: rt, search: coaSearch }).then(data => {
                        if (data && data.length > 0) setAccounts(data);
                      });
                    }}
                  >
                    {rt}
                  </button>
                ))}
              </div>

              <div className="filterInputs">
                <label className="accountsSearchWrap">
                  <Search size={16} />
                  <input
                    placeholder="Search accounts by code, name, category…"
                    value={coaSearch}
                    onChange={e => setCoaSearch(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') void loadChart();
                    }}
                  />
                </label>

                <div className="viewToggle">
                  <button
                    className={`viewToggleBtn ${coaViewMode === 'tree' ? 'active' : ''}`}
                    onClick={() => setCoaViewMode('tree')}
                  >
                    Hierarchy
                  </button>
                  <button
                    className={`viewToggleBtn ${coaViewMode === 'table' ? 'active' : ''}`}
                    onClick={() => setCoaViewMode('table')}
                  >
                    Table
                  </button>
                </div>

                <button
                  className="button secondary"
                  onClick={() =>
                    exportCSV(
                      'arg_chart_of_accounts',
                      ['Account Code', 'Account Name', 'Root Type', 'Account Type', 'Parent', 'Balance', 'Status'],
                      accounts.map(a => [a.account_code, a.account_name, a.root_type, a.account_type, a.parent_name || '', a.balance, a.status])
                    )
                  }
                >
                  <Download size={15} /> Export
                </button>

                <button
                  className="button primary"
                  onClick={() => {
                    setEditingAccount(null);
                    setAccountForm({
                      account_code: '',
                      account_name: '',
                      root_type: 'Asset',
                      parent_code: '1100',
                      parent_name: 'Current Assets',
                      account_type: 'Current Asset',
                      is_group: false,
                      balance: 0,
                    });
                    setAccountModalOpen(true);
                  }}
                >
                  <Plus size={16} /> New Account
                </button>
              </div>
            </div>

            <div className="card accountsTableCard">
              <table className="accountsDataTable">
                <thead>
                  <tr>
                    <th>Account Code</th>
                    <th>Account Name</th>
                    <th>Root Type</th>
                    <th>Account Type</th>
                    <th>Parent Group</th>
                    <th style={{ textAlign: 'right' }}>Current Balance</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'center' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {accounts
                    .filter(
                      a =>
                        (coaFilter === 'All' || a.root_type === coaFilter) &&
                        (!coaSearch ||
                          `${a.account_code} ${a.account_name} ${a.account_type}`
                            .toLowerCase()
                            .includes(coaSearch.toLowerCase()))
                    )
                    .map(acc => {
                      const isGroup = acc.is_group;
                      return (
                        <tr key={acc.id} className={isGroup ? 'groupRow' : ''}>
                          <td>
                            <span className="accCodeWrap">
                              {isGroup ? <FolderOpen size={16} className="groupFolder" /> : <i className="ledgerDot" />}
                              <b>{acc.account_code}</b>
                            </span>
                          </td>
                          <td>
                            <span style={{ fontWeight: isGroup ? 700 : 500 }}>{acc.account_name}</span>
                          </td>
                          <td>
                            <span className={`rootBadge ${acc.root_type.toLowerCase()}`}>{acc.root_type}</span>
                          </td>
                          <td>{acc.account_type}</td>
                          <td className="mutedCell">{acc.parent_name || '—'}</td>
                          <td style={{ textAlign: 'right', fontWeight: 600 }}>
                            {isGroup ? '—' : money(Number(acc.balance))}
                          </td>
                          <td>
                            <span className={`statusBadge ${acc.status.toLowerCase()}`}>{acc.status}</span>
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <div className="actionRow">
                              <button
                                className="iconActionBtn"
                                title="Edit account"
                                onClick={() => {
                                  setEditingAccount(acc);
                                  setAccountForm({
                                    account_code: acc.account_code,
                                    account_name: acc.account_name,
                                    root_type: acc.root_type as any,
                                    parent_code: acc.parent_code || '',
                                    parent_name: acc.parent_name || '',
                                    account_type: acc.account_type,
                                    is_group: acc.is_group,
                                    balance: Number(acc.balance),
                                  });
                                  setAccountModalOpen(true);
                                }}
                              >
                                <FileText size={15} />
                              </button>
                              {!isGroup && (
                                <button
                                  className="iconActionBtn delete"
                                  title="Delete account"
                                  onClick={() => handleDeleteAccount(acc.id, acc.account_code)}
                                >
                                  <Trash2 size={15} />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ======================================================================= */}
        {/* TAB 3: JOURNAL ENTRY */}
        {/* ======================================================================= */}
        {activeTab === 'journal-entry' && (
          <div className="jvWorkspace">
            <div className="accountsFilterBar card">
              <div className="filterPills">
                {['All', 'Draft', 'Submitted', 'Cancelled'].map(st => (
                  <button
                    key={st}
                    className={`filterPill ${jvStatusFilter === st ? 'active' : ''}`}
                    onClick={() => {
                      setJvStatusFilter(st);
                      void fetchJournalEntries({ status_filter: st, voucher_type: jvTypeFilter, search: jvSearch }).then(setJournalEntries);
                    }}
                  >
                    {st}
                  </button>
                ))}
              </div>

              <div className="filterInputs">
                <select
                  className="selectControl"
                  value={jvTypeFilter}
                  onChange={e => {
                    setJvTypeFilter(e.target.value);
                    void fetchJournalEntries({ status_filter: jvStatusFilter, voucher_type: e.target.value, search: jvSearch }).then(setJournalEntries);
                  }}
                >
                  <option value="All">All Voucher Types</option>
                  <option value="Journal Entry">Journal Entry</option>
                  <option value="Bank Entry">Bank Entry</option>
                  <option value="Cash Entry">Cash Entry</option>
                  <option value="Opening Entry">Opening Entry</option>
                </select>

                <label className="accountsSearchWrap">
                  <Search size={16} />
                  <input
                    placeholder="Search by JV #, cheque, remarks…"
                    value={jvSearch}
                    onChange={e => setJvSearch(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') void loadJournalEntries();
                    }}
                  />
                </label>

                <button
                  className="button secondary"
                  onClick={() =>
                    exportCSV(
                      'arg_journal_entries',
                      ['Voucher Number', 'Type', 'Posting Date', 'Reference No', 'Total Debit', 'Total Credit', 'Status', 'Remarks'],
                      journalEntries.map(j => [j.entry_number, j.voucher_type, j.posting_date, j.reference_no || '', j.total_debit, j.total_credit, j.status, j.user_remarks || ''])
                    )
                  }
                >
                  <Download size={15} /> Export
                </button>

                <button
                  className="button primary"
                  onClick={() => {
                    setJvModalOpen(true);
                  }}
                >
                  <Plus size={16} /> New Journal Voucher
                </button>
              </div>
            </div>

            <div className="card accountsTableCard">
              <table className="accountsDataTable">
                <thead>
                  <tr>
                    <th>Voucher Number</th>
                    <th>Entry Type</th>
                    <th>Posting Date</th>
                    <th>Reference / Cheque</th>
                    <th>User Remarks</th>
                    <th style={{ textAlign: 'right' }}>Total Debit</th>
                    <th style={{ textAlign: 'right' }}>Total Credit</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'center' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {journalEntries.length === 0 ? (
                    <tr>
                      <td colSpan={9} style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted, #64748b)' }}>
                        No vouchers found. Click "New Journal Voucher" above to record entries.
                      </td>
                    </tr>
                  ) : (
                    journalEntries.map(j => (
                      <tr key={j.id}>
                        <td>
                          <strong className="voucherCode">{j.entry_number}</strong>
                        </td>
                        <td>{j.voucher_type}</td>
                        <td>{j.posting_date}</td>
                        <td className="mutedCell">{j.reference_no || '—'}</td>
                        <td className="descCell">{j.user_remarks || '—'}</td>
                        <td style={{ textAlign: 'right', fontWeight: 600 }}>{money(j.total_debit)}</td>
                        <td style={{ textAlign: 'right', fontWeight: 600 }}>{money(j.total_credit)}</td>
                        <td>
                          <span className={`statusBadge ${j.status.toLowerCase()}`}>{j.status}</span>
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <button
                            className="button secondary smBtn"
                            onClick={() => setSelectedVoucher(j)}
                          >
                            <Eye size={14} /> View
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ======================================================================= */}
        {/* TAB 4: GENERAL LEDGER */}
        {/* ======================================================================= */}
        {activeTab === 'general-ledger' && (
          <div className="glWorkspace">
            <div className="accountsFilterBar card">
              <div className="glFiltersRow">
                <label className="fieldLabelSm">
                  <span>Account</span>
                  <select
                    className="selectControl"
                    value={glAccountFilter}
                    onChange={e => setGlAccountFilter(e.target.value)}
                  >
                    <option value="All">All Ledger Accounts</option>
                    {accounts.filter(a => !a.is_group).map(a => (
                      <option key={a.id} value={a.account_code}>
                        {a.account_code} - {a.account_name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="fieldLabelSm">
                  <span>From Date</span>
                  <input
                    type="date"
                    value={glFromDate}
                    onChange={e => setGlFromDate(e.target.value)}
                    className="inputControlSm"
                  />
                </label>

                <label className="fieldLabelSm">
                  <span>To Date</span>
                  <input
                    type="date"
                    value={glToDate}
                    onChange={e => setGlToDate(e.target.value)}
                    className="inputControlSm"
                  />
                </label>

                <label className="fieldLabelSm">
                  <span>Voucher Type</span>
                  <select
                    className="selectControl"
                    value={glVoucherType}
                    onChange={e => setGlVoucherType(e.target.value)}
                  >
                    <option value="All">All Types</option>
                    <option value="Journal Entry">Journal Entry</option>
                    <option value="Bank Entry">Bank Entry</option>
                    <option value="Cash Entry">Cash Entry</option>
                    <option value="Opening Entry">Opening Entry</option>
                    <option value="Sales Invoice">Sales Invoice</option>
                    <option value="Purchase Invoice">Purchase Invoice</option>
                  </select>
                </label>

                <button className="button primary" onClick={loadGeneralLedger}>
                  <Filter size={15} /> Apply Filter
                </button>

                <button
                  className="button secondary"
                  onClick={() =>
                    exportCSV(
                      'arg_general_ledger',
                      ['Posting Date', 'Account Code', 'Account Name', 'Voucher Type', 'Voucher No', 'Party', 'Remarks', 'Debit', 'Credit', 'Balance'],
                      glRows.map(r => [r.posting_date, r.account_code, r.account_name, r.voucher_type, r.voucher_no, r.party || '', r.remarks || '', r.debit, r.credit, r.balance])
                    )
                  }
                >
                  <Download size={15} /> Export CSV
                </button>
              </div>
            </div>

            <div className="card accountsTableCard">
              <table className="accountsDataTable">
                <thead>
                  <tr>
                    <th>Posting Date</th>
                    <th>Account</th>
                    <th>Voucher Type</th>
                    <th>Voucher No</th>
                    <th>Party / Description</th>
                    <th style={{ textAlign: 'right' }}>Debit (PKR)</th>
                    <th style={{ textAlign: 'right' }}>Credit (PKR)</th>
                    <th style={{ textAlign: 'right' }}>Balance (PKR)</th>
                  </tr>
                </thead>
                <tbody>
                  {glRows.length === 0 ? (
                    <tr>
                      <td colSpan={8} style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted, #64748b)' }}>
                        No general ledger movements found for selected criteria.
                      </td>
                    </tr>
                  ) : (
                    glRows.map((r, idx) => (
                      <tr key={idx}>
                        <td>{r.posting_date}</td>
                        <td>
                          <b>{r.account_code}</b> · {r.account_name}
                        </td>
                        <td>
                          <span className="voucherTypePill">{r.voucher_type}</span>
                        </td>
                        <td>
                          <strong className="voucherCode">{r.voucher_no}</strong>
                        </td>
                        <td className="descCell">{r.remarks || r.party || '—'}</td>
                        <td style={{ textAlign: 'right', fontWeight: r.debit > 0 ? 600 : 400, color: r.debit > 0 ? 'var(--brand-primary, #0284c7)' : 'inherit' }}>
                          {r.debit > 0 ? money(r.debit) : '—'}
                        </td>
                        <td style={{ textAlign: 'right', fontWeight: r.credit > 0 ? 600 : 400 }}>
                          {r.credit > 0 ? money(r.credit) : '—'}
                        </td>
                        <td style={{ textAlign: 'right', fontWeight: 700 }}>
                          {money(r.balance)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ======================================================================= */}
        {/* TAB 5: TRIAL BALANCE */}
        {/* ======================================================================= */}
        {activeTab === 'trial-balance' && (
          <div className="tbWorkspace">
            <div className="accountsFilterBar card">
              <div className="filterInputs">
                <label className="fieldLabelSm">
                  <span>As of Date:</span>
                  <input
                    type="date"
                    value={tbAsOfDate}
                    onChange={e => setTbAsOfDate(e.target.value)}
                    className="inputControlSm"
                  />
                </label>
                <button className="button primary" onClick={loadTrialBalance}>
                  Run Report
                </button>
                <button
                  className="button secondary"
                  onClick={() =>
                    exportCSV(
                      'arg_trial_balance',
                      ['Account Code', 'Account Name', 'Root Type', 'Opening Balance', 'Debit', 'Credit', 'Closing Balance'],
                      tbRows.map(r => [r.account_code, r.account_name, r.root_type, r.opening_balance, r.debit, r.credit, r.closing_balance])
                    )
                  }
                >
                  <Download size={15} /> Export
                </button>
              </div>

              <div className="tbBalanceBanner">
                {tbTotals.isBalanced ? (
                  <span className="balancedPill positive">
                    <CheckCircle2 size={16} /> Trial Balance Verified: Total Debits equal Total Credits
                  </span>
                ) : (
                  <span className="balancedPill warning">
                    <AlertCircle size={16} /> Difference: PKR {Math.abs(tbTotals.debit - tbTotals.credit).toLocaleString()}
                  </span>
                )}
              </div>
            </div>

            <div className="card accountsTableCard">
              <table className="accountsDataTable">
                <thead>
                  <tr>
                    <th>Account Code</th>
                    <th>Account Name</th>
                    <th>Type</th>
                    <th style={{ textAlign: 'right' }}>Opening (PKR)</th>
                    <th style={{ textAlign: 'right' }}>Debit (PKR)</th>
                    <th style={{ textAlign: 'right' }}>Credit (PKR)</th>
                    <th style={{ textAlign: 'right' }}>Closing (PKR)</th>
                  </tr>
                </thead>
                <tbody>
                  {tbRows.length === 0 ? (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted, #64748b)' }}>
                        Running trial balance calculation...
                      </td>
                    </tr>
                  ) : (
                    tbRows.map(r => (
                      <tr key={r.account_code} className={r.is_group ? 'groupRow' : ''}>
                        <td><b>{r.account_code}</b></td>
                        <td>{r.account_name}</td>
                        <td><span className={`rootBadge ${r.root_type.toLowerCase()}`}>{r.root_type}</span></td>
                        <td style={{ textAlign: 'right' }}>{money(r.opening_balance)}</td>
                        <td style={{ textAlign: 'right', fontWeight: r.debit > 0 ? 600 : 400 }}>{money(r.debit)}</td>
                        <td style={{ textAlign: 'right', fontWeight: r.credit > 0 ? 600 : 400 }}>{money(r.credit)}</td>
                        <td style={{ textAlign: 'right', fontWeight: 700 }}>{money(r.closing_balance)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
                <tfoot>
                  <tr className="grandTotalRow">
                    <td colSpan={4} style={{ fontWeight: 700 }}>Grand Totals (Debits & Credits)</td>
                    <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--brand-primary, #0284c7)' }}>
                      {money(tbTotals.debit)}
                    </td>
                    <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--brand-primary, #0284c7)' }}>
                      {money(tbTotals.credit)}
                    </td>
                    <td></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        )}

        {/* ======================================================================= */}
        {/* TAB 6: BALANCE SHEET */}
        {/* ======================================================================= */}
        {activeTab === 'balance-sheet' && (
          <div className="bsWorkspace">
            <div className="accountsFilterBar card">
              <div className="filterInputs">
                <label className="fieldLabelSm">
                  <span>As of Date:</span>
                  <input
                    type="date"
                    value={bsAsOfDate}
                    onChange={e => setBsAsOfDate(e.target.value)}
                    className="inputControlSm"
                  />
                </label>
                <button className="button primary" onClick={loadBalanceSheet}>
                  Refresh Statement
                </button>
                <button
                  className="button secondary"
                  onClick={() => {
                    const renderSection = (secTitle: string, sections: { title: string; total: number; items: { account_code: string; account_name: string; amount: number }[] }[]) => `
                      <h4 style="margin:12px 0 6px;font-size:12px;color:#1b5fb2;text-transform:uppercase;border-bottom:1px solid #cbd5e1;padding-bottom:4px;">${secTitle}</h4>
                      <table style="width:100%;border-collapse:collapse;font-size:11px;margin-bottom:8px;">
                        ${sections.map((s) => `
                          <tr style="background:#f8fafc;"><td colspan="2" style="padding:5px 8px;font-weight:700;">${s.title}</td><td style="padding:5px 8px;text-align:right;font-weight:700;">${money(s.total)}</td></tr>
                          ${s.items.map((it) => `<tr><td style="padding:4px 8px;width:18%;">${it.account_code}</td><td style="padding:4px 8px;width:54%;">${it.account_name}</td><td style="padding:4px 8px;text-align:right;width:28%;">${money(it.amount)}</td></tr>`).join('')}
                        `).join('')}
                      </table>
                    `;
                    openOfficialHtmlPrintWindow({
                      title: `Balance Sheet (${bsAsOfDate}) | ${OFFICIAL_COMPANY_NAME}`,
                      documentHeading: 'Statement of Financial Position (Balance Sheet)',
                      documentSubtitle: `As of ${bsAsOfDate}`,
                      documentMetaLines: [
                        `<strong>Total Assets:</strong> ${money(balanceSheet.total_assets)}`,
                        `<strong>Liabilities & Equity:</strong> ${money(balanceSheet.total_liabilities_and_equity)}`,
                      ],
                      bodyHtml:
                        renderSection(`Assets (Total: ${money(balanceSheet.total_assets)})`, balanceSheet.assets) +
                        renderSection(`Liabilities (Total: ${money(balanceSheet.total_liabilities)})`, balanceSheet.liabilities) +
                        renderSection(`Equity (Total: ${money(balanceSheet.total_equity)})`, balanceSheet.equity),
                    });
                  }}
                >
                  <Printer size={15} /> Print
                </button>
              </div>

              <div className="bsEqualityBanner">
                {balanceSheet.is_balanced ? (
                  <span className="balancedPill positive">
                    <CheckCircle2 size={16} /> Balanced: Total Assets ({money(balanceSheet.total_assets)}) = Total Liabilities & Equity ({money(balanceSheet.total_liabilities_and_equity)})
                  </span>
                ) : (
                  <span className="balancedPill warning">
                    <AlertCircle size={16} /> Difference: {money(Math.abs(balanceSheet.total_assets - balanceSheet.total_liabilities_and_equity))}
                  </span>
                )}
              </div>
            </div>

            <div className="financialStatementGrid">
              {/* ASSETS COLUMN */}
              <div className="card statementColumn">
                <div className="statementHead">
                  <h2>Assets</h2>
                  <b>{money(balanceSheet.total_assets)}</b>
                </div>

                {balanceSheet.assets.map((sec, i) => (
                  <div key={i} className="statementSection">
                    <div className="secHeader">
                      <span>{sec.title}</span>
                      <b>{money(sec.total)}</b>
                    </div>
                    <div className="secItems">
                      {sec.items.map(item => (
                        <div key={item.account_code} className="secLine">
                          <span>{item.account_code} · {item.account_name}</span>
                          <b>{money(item.amount)}</b>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}

                <div className="statementFinalRow">
                  <span>Total Assets</span>
                  <strong>{money(balanceSheet.total_assets)}</strong>
                </div>
              </div>

              {/* LIABILITIES & EQUITY COLUMN */}
              <div className="card statementColumn">
                <div className="statementHead">
                  <h2>Liabilities & Equity</h2>
                  <b>{money(balanceSheet.total_liabilities_and_equity)}</b>
                </div>

                {balanceSheet.liabilities.map((sec, i) => (
                  <div key={i} className="statementSection">
                    <div className="secHeader">
                      <span>{sec.title}</span>
                      <b>{money(sec.total)}</b>
                    </div>
                    <div className="secItems">
                      {sec.items.map(item => (
                        <div key={item.account_code} className="secLine">
                          <span>{item.account_code} · {item.account_name}</span>
                          <b>{money(item.amount)}</b>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}

                <div className="subTotalRow">
                  <span>Total Liabilities</span>
                  <b>{money(balanceSheet.total_liabilities)}</b>
                </div>

                {balanceSheet.equity.map((sec, i) => (
                  <div key={i} className="statementSection">
                    <div className="secHeader">
                      <span>{sec.title}</span>
                      <b>{money(sec.total)}</b>
                    </div>
                    <div className="secItems">
                      {sec.items.map(item => (
                        <div key={item.account_code} className="secLine">
                          <span>{item.account_code} · {item.account_name}</span>
                          <b>{money(item.amount)}</b>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}

                <div className="subTotalRow">
                  <span>Total Equity</span>
                  <b>{money(balanceSheet.total_equity)}</b>
                </div>

                <div className="statementFinalRow">
                  <span>Total Liabilities & Equity</span>
                  <strong>{money(balanceSheet.total_liabilities_and_equity)}</strong>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ======================================================================= */}
        {/* TAB 7: PROFIT AND LOSS */}
        {/* ======================================================================= */}
        {activeTab === 'profit-and-loss' && (
          <div className="pnlWorkspace">
            <div className="accountsFilterBar card">
              <div className="filterInputs">
                <label className="fieldLabelSm">
                  <span>From:</span>
                  <input
                    type="date"
                    value={pnlFromDate}
                    onChange={e => setPnlFromDate(e.target.value)}
                    className="inputControlSm"
                  />
                </label>
                <label className="fieldLabelSm">
                  <span>To:</span>
                  <input
                    type="date"
                    value={pnlToDate}
                    onChange={e => setPnlToDate(e.target.value)}
                    className="inputControlSm"
                  />
                </label>
                <button className="button primary" onClick={loadProfitLoss}>
                  Compute P&L
                </button>
                <button
                  className="button secondary"
                  onClick={() => {
                    const rowsHtml = [
                      ...pnlReport.revenue_sections.flatMap((s) => s.items.map((i) => `<tr><td style="padding:5px 8px;">Operating Revenue</td><td style="padding:5px 8px;">${i.account_code} · ${i.account_name}</td><td style="padding:5px 8px;text-align:right;">${money(i.amount)}</td></tr>`)),
                      `<tr style="background:#f8fafc;font-weight:700;"><td colspan="2" style="padding:6px 8px;">Total Operating Revenue</td><td style="padding:6px 8px;text-align:right;">${money(pnlReport.total_revenue)}</td></tr>`,
                      ...pnlReport.cogs_sections.flatMap((s) => s.items.map((i) => `<tr><td style="padding:5px 8px;">Cost of Goods Sold</td><td style="padding:5px 8px;">${i.account_code} · ${i.account_name}</td><td style="padding:5px 8px;text-align:right;">(${money(i.amount)})</td></tr>`)),
                      `<tr style="background:#ecfdf5;font-weight:700;"><td colspan="2" style="padding:6px 8px;">Gross Profit (${pnlReport.gross_margin_pct}%)</td><td style="padding:6px 8px;text-align:right;">${money(pnlReport.gross_profit)}</td></tr>`,
                      ...pnlReport.expense_sections.flatMap((s) => s.items.map((i) => `<tr><td style="padding:5px 8px;">Operating Expense</td><td style="padding:5px 8px;">${i.account_code} · ${i.account_name}</td><td style="padding:5px 8px;text-align:right;">(${money(i.amount)})</td></tr>`)),
                      `<tr style="background:#eff6ff;font-weight:700;color:#1b5fb2;"><td colspan="2" style="padding:6px 8px;">Net Profit for the Period</td><td style="padding:6px 8px;text-align:right;">${money(pnlReport.net_profit)}</td></tr>`,
                    ].join('');
                    openOfficialHtmlPrintWindow({
                      title: `Profit and Loss Statement (${pnlReport.period}) | ${OFFICIAL_COMPANY_NAME}`,
                      documentHeading: 'Statement of Profit and Loss',
                      documentSubtitle: `For the period: ${pnlReport.period}`,
                      documentMetaLines: [`<strong>Net Profit:</strong> ${money(pnlReport.net_profit)}`],
                      bodyHtml: `<table style="width:100%;border-collapse:collapse;font-size:11px;border:1px solid #cbd5e1;"><thead><tr style="background:#1b5fb2;color:#fff;"><th style="padding:7px 8px;text-align:left;">Category</th><th style="padding:7px 8px;text-align:left;">Account</th><th style="padding:7px 8px;text-align:right;">Amount (PKR)</th></tr></thead><tbody>${rowsHtml}</tbody></table>`,
                    });
                  }}
                >
                  <Printer size={15} /> Print
                </button>
              </div>

              <div className="pnlSummaryTag">
                <span>Period Net Profit: <b>{money(pnlReport.net_profit)}</b></span>
              </div>
            </div>

            {/* Income Statement Document Card */}
            <div className="card pnlReportCard">
              <div className="reportHeading">
                <h2>{OFFICIAL_COMPANY_NAME}</h2>
                <h3>Statement of Profit and Loss</h3>
                <p>For the period: {pnlReport.period}</p>
              </div>

              {/* 1. Operating Revenue */}
              <div className="pnlBlock">
                <div className="pnlBlockHeader">
                  <span>1. Operating Sales & Revenue</span>
                  <b>{money(pnlReport.total_revenue)}</b>
                </div>
                {pnlReport.revenue_sections[0]?.items.map(i => (
                  <div key={i.account_code} className="pnlRowItem">
                    <span>{i.account_code} · {i.account_name}</span>
                    <span>{money(i.amount)}</span>
                  </div>
                ))}
              </div>

              {/* 2. Cost of Goods Sold */}
              <div className="pnlBlock">
                <div className="pnlBlockHeader">
                  <span>2. Cost of Goods Sold & Direct Production</span>
                  <b>({money(pnlReport.total_cogs)})</b>
                </div>
                {pnlReport.cogs_sections[0]?.items.map(i => (
                  <div key={i.account_code} className="pnlRowItem">
                    <span>{i.account_code} · {i.account_name}</span>
                    <span>{money(i.amount)}</span>
                  </div>
                ))}
              </div>

              {/* Gross Profit Callout */}
              <div className="pnlHighlightRow grossProfit">
                <div>
                  <strong>Gross Profit</strong>
                  <small>Gross Margin: {pnlReport.gross_margin_pct}%</small>
                </div>
                <strong>{money(pnlReport.gross_profit)}</strong>
              </div>

              {/* 3. Operating & Admin Expenses */}
              <div className="pnlBlock">
                <div className="pnlBlockHeader">
                  <span>3. Operating & Administrative Expenses</span>
                  <b>({money(pnlReport.expense_sections[0]?.total || 0)})</b>
                </div>
                {pnlReport.expense_sections[0]?.items.map(i => (
                  <div key={i.account_code} className="pnlRowItem">
                    <span>{i.account_code} · {i.account_name}</span>
                    <span>{money(i.amount)}</span>
                  </div>
                ))}
              </div>

              {/* Net Profit Callout */}
              <div className="pnlHighlightRow netProfit">
                <div>
                  <strong>Net Profit for the Period</strong>
                  <small>Pre-tax Operating Surplus</small>
                </div>
                <strong>{money(pnlReport.net_profit)}</strong>
              </div>
            </div>
          </div>
        )}

        {/* ======================================================================= */}
        {/* TAB 8: ACCOUNTS RECEIVABLE */}
        {/* ======================================================================= */}
        {activeTab === 'accounts-receivable' && (
          <div className="arWorkspace">
            <div className="accountsFilterBar card">
              <div className="filterInputs">
                <label className="accountsSearchWrap">
                  <Search size={16} />
                  <input
                    placeholder="Search by customer name…"
                    value={arSearch}
                    onChange={e => setArSearch(e.target.value)}
                  />
                </label>

                <select
                  className="selectControl"
                  value={arStatusFilter}
                  onChange={e => setArStatusFilter(e.target.value)}
                >
                  <option value="All">All Customer Statuses</option>
                  <option value="Current">Current</option>
                  <option value="Overdue">Overdue Only</option>
                </select>

                <button
                  className="button secondary"
                  onClick={() =>
                    exportCSV(
                      'arg_accounts_receivable',
                      ['Customer', 'Account', 'Total Invoiced', 'Paid Amount', 'Outstanding', '0-30 Days', '31-60 Days', '61-90 Days', '90+ Days', 'Status'],
                      arRows.map(r => [r.party_name, r.account_name, r.total_amount, r.paid_amount, r.outstanding_amount, r.age_0_30, r.age_31_60, r.age_61_90, r.age_90_plus, r.status])
                    )
                  }
                >
                  <Download size={15} /> Export
                </button>
              </div>
            </div>

            <div className="card accountsTableCard">
              <table className="accountsDataTable">
                <thead>
                  <tr>
                    <th>Customer Name</th>
                    <th>Receivable Account</th>
                    <th style={{ textAlign: 'right' }}>Total Invoiced</th>
                    <th style={{ textAlign: 'right' }}>Paid to Date</th>
                    <th style={{ textAlign: 'right' }}>Outstanding</th>
                    <th style={{ textAlign: 'right' }}>0–30 Days</th>
                    <th style={{ textAlign: 'right' }}>31–60 Days</th>
                    <th style={{ textAlign: 'right' }}>61–90 Days</th>
                    <th style={{ textAlign: 'right' }}>90+ Days</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {arRows.length === 0 ? (
                    <tr>
                      <td colSpan={10} style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted, #64748b)' }}>
                        Loading customer receivables data...
                      </td>
                    </tr>
                  ) : (
                    arRows
                      .filter(
                        r =>
                          (!arSearch || r.party_name.toLowerCase().includes(arSearch.toLowerCase())) &&
                          (arStatusFilter === 'All' || r.status === arStatusFilter)
                      )
                      .map((r, i) => (
                        <tr key={i}>
                          <td><b>{r.party_name}</b></td>
                          <td className="mutedCell">{r.account_name}</td>
                          <td style={{ textAlign: 'right' }}>{money(r.total_amount)}</td>
                          <td style={{ textAlign: 'right' }}>{money(r.paid_amount)}</td>
                          <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--brand-primary, #0284c7)' }}>
                            {money(r.outstanding_amount)}
                          </td>
                          <td style={{ textAlign: 'right' }}>{r.age_0_30 > 0 ? money(r.age_0_30) : '—'}</td>
                          <td style={{ textAlign: 'right', color: r.age_31_60 > 0 ? '#d97706' : 'inherit' }}>
                            {r.age_31_60 > 0 ? money(r.age_31_60) : '—'}
                          </td>
                          <td style={{ textAlign: 'right', color: r.age_61_90 > 0 ? '#ea580c' : 'inherit' }}>
                            {r.age_61_90 > 0 ? money(r.age_61_90) : '—'}
                          </td>
                          <td style={{ textAlign: 'right', color: r.age_90_plus > 0 ? '#dc2626' : 'inherit', fontWeight: 600 }}>
                            {r.age_90_plus > 0 ? money(r.age_90_plus) : '—'}
                          </td>
                          <td>
                            <span className={`statusBadge ${r.status.toLowerCase()}`}>{r.status}</span>
                          </td>
                        </tr>
                      ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ======================================================================= */}
        {/* TAB 9: ACCOUNTS PAYABLE */}
        {/* ======================================================================= */}
        {activeTab === 'accounts-payable' && (
          <div className="apWorkspace">
            <div className="accountsFilterBar card">
              <div className="filterInputs">
                <label className="accountsSearchWrap">
                  <Search size={16} />
                  <input
                    placeholder="Search by supplier name…"
                    value={apSearch}
                    onChange={e => setApSearch(e.target.value)}
                  />
                </label>

                <select
                  className="selectControl"
                  value={apStatusFilter}
                  onChange={e => setApStatusFilter(e.target.value)}
                >
                  <option value="All">All Supplier Statuses</option>
                  <option value="Current">Current</option>
                  <option value="Overdue">Overdue Only</option>
                </select>

                <button
                  className="button secondary"
                  onClick={() =>
                    exportCSV(
                      'arg_accounts_payable',
                      ['Supplier', 'Account', 'Total Billed', 'Paid Amount', 'Outstanding', '0-30 Days', '31-60 Days', '61-90 Days', '90+ Days', 'Status'],
                      apRows.map(r => [r.party_name, r.account_name, r.total_amount, r.paid_amount, r.outstanding_amount, r.age_0_30, r.age_31_60, r.age_61_90, r.age_90_plus, r.status])
                    )
                  }
                >
                  <Download size={15} /> Export
                </button>
              </div>
            </div>

            <div className="card accountsTableCard">
              <table className="accountsDataTable">
                <thead>
                  <tr>
                    <th>Supplier / Vendor Name</th>
                    <th>Payable Account</th>
                    <th style={{ textAlign: 'right' }}>Total Billed</th>
                    <th style={{ textAlign: 'right' }}>Paid to Date</th>
                    <th style={{ textAlign: 'right' }}>Outstanding</th>
                    <th style={{ textAlign: 'right' }}>0–30 Days</th>
                    <th style={{ textAlign: 'right' }}>31–60 Days</th>
                    <th style={{ textAlign: 'right' }}>61–90 Days</th>
                    <th style={{ textAlign: 'right' }}>90+ Days</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {apRows.length === 0 ? (
                    <tr>
                      <td colSpan={10} style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted, #64748b)' }}>
                        Loading supplier payables data...
                      </td>
                    </tr>
                  ) : (
                    apRows
                      .filter(
                        r =>
                          (!apSearch || r.party_name.toLowerCase().includes(apSearch.toLowerCase())) &&
                          (apStatusFilter === 'All' || r.status === apStatusFilter)
                      )
                      .map((r, i) => (
                        <tr key={i}>
                          <td><b>{r.party_name}</b></td>
                          <td className="mutedCell">{r.account_name}</td>
                          <td style={{ textAlign: 'right' }}>{money(r.total_amount)}</td>
                          <td style={{ textAlign: 'right' }}>{money(r.paid_amount)}</td>
                          <td style={{ textAlign: 'right', fontWeight: 700, color: '#dc2626' }}>
                            {money(r.outstanding_amount)}
                          </td>
                          <td style={{ textAlign: 'right' }}>{r.age_0_30 > 0 ? money(r.age_0_30) : '—'}</td>
                          <td style={{ textAlign: 'right', color: r.age_31_60 > 0 ? '#d97706' : 'inherit' }}>
                            {r.age_31_60 > 0 ? money(r.age_31_60) : '—'}
                          </td>
                          <td style={{ textAlign: 'right', color: r.age_61_90 > 0 ? '#ea580c' : 'inherit' }}>
                            {r.age_61_90 > 0 ? money(r.age_61_90) : '—'}
                          </td>
                          <td style={{ textAlign: 'right', color: r.age_90_plus > 0 ? '#dc2626' : 'inherit', fontWeight: 600 }}>
                            {r.age_90_plus > 0 ? money(r.age_90_plus) : '—'}
                          </td>
                          <td>
                            <span className={`statusBadge ${r.status.toLowerCase()}`}>{r.status}</span>
                          </td>
                        </tr>
                      ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* ======================================================================= */}
      {/* MODAL 1: CREATE / EDIT ACCOUNT */}
      {/* ======================================================================= */}
      {accountModalOpen && (
        <div className="modalShade" onClick={() => setAccountModalOpen(false)}>
          <section className="modal accountModal" onClick={e => e.stopPropagation()}>
            <header>
              <div>
                <span className="modalIcon"><Folder size={19} /></span>
                <div>
                  <h2>{editingAccount ? 'Edit Account' : 'New Chart of Account'}</h2>
                  <p>Configure general ledger code and classification</p>
                </div>
              </div>
              <button className="iconButton" onClick={() => setAccountModalOpen(false)}><X size={18} /></button>
            </header>

            <div className="formRow">
              <label className="fieldLabel">
                Account Code <span>*</span>
                <input
                  value={accountForm.account_code}
                  onChange={e => setAccountForm({ ...accountForm, account_code: e.target.value })}
                  placeholder="e.g. 1145"
                  disabled={!!editingAccount}
                />
              </label>
              <label className="fieldLabel">
                Account Name <span>*</span>
                <input
                  value={accountForm.account_name}
                  onChange={e => setAccountForm({ ...accountForm, account_name: e.target.value })}
                  placeholder="e.g. Faisalabad Regional Bank A/C"
                />
              </label>
            </div>

            <div className="formRow">
              <label className="fieldLabel">
                Root Type
                <select
                  value={accountForm.root_type}
                  onChange={e => setAccountForm({ ...accountForm, root_type: e.target.value as any })}
                >
                  <option value="Asset">Asset</option>
                  <option value="Liability">Liability</option>
                  <option value="Equity">Equity</option>
                  <option value="Income">Income</option>
                  <option value="Expense">Expense</option>
                </select>
              </label>
              <label className="fieldLabel">
                Account Type
                <select
                  value={accountForm.account_type}
                  onChange={e => setAccountForm({ ...accountForm, account_type: e.target.value })}
                >
                  <option value="Cash">Cash</option>
                  <option value="Bank">Bank</option>
                  <option value="Receivable">Receivable</option>
                  <option value="Payable">Payable</option>
                  <option value="Stock">Stock / Inventory</option>
                  <option value="Current Asset">Current Asset</option>
                  <option value="Fixed Asset">Fixed Asset</option>
                  <option value="Current Liability">Current Liability</option>
                  <option value="Long Term Liability">Long Term Liability</option>
                  <option value="Equity">Equity</option>
                  <option value="Cost of Goods Sold">Cost of Goods Sold</option>
                  <option value="Expense Account">Expense Account</option>
                  <option value="Income Account">Income Account</option>
                </select>
              </label>
            </div>

            <div className="formRow">
              <label className="fieldLabel">
                Parent Account Code
                <input
                  value={accountForm.parent_code}
                  onChange={e => setAccountForm({ ...accountForm, parent_code: e.target.value })}
                  placeholder="e.g. 1100"
                />
              </label>
              <label className="fieldLabel">
                Opening Balance (PKR)
                <input
                  type="number"
                  value={accountForm.balance}
                  onChange={e => setAccountForm({ ...accountForm, balance: parseFloat(e.target.value) || 0 })}
                />
              </label>
            </div>

            <div className="modalActions">
              <button className="button secondary" onClick={() => setAccountModalOpen(false)}>Cancel</button>
              <button className="button primary" onClick={handleSaveAccount}><Check size={16} /> Save Account</button>
            </div>
          </section>
        </div>
      )}

      {/* ======================================================================= */}
      {/* MODAL 2: CREATE JOURNAL VOUCHER */}
      {/* ======================================================================= */}
      {jvModalOpen && (
        <div className="modalShade" onClick={() => setJvModalOpen(false)}>
          <section className="modal jvModal" onClick={e => e.stopPropagation()}>
            <header>
              <div>
                <span className="modalIcon"><FilePlus2 size={19} /></span>
                <div>
                  <h2>Create Journal Voucher</h2>
                  <p>Double-entry bookkeeping voucher. Debit must equal Credit.</p>
                </div>
              </div>
              <button className="iconButton" onClick={() => setJvModalOpen(false)}><X size={18} /></button>
            </header>

            <div className="formRow">
              <label className="fieldLabel">
                Voucher Type
                <select
                  value={jvForm.voucher_type}
                  onChange={e => setJvForm({ ...jvForm, voucher_type: e.target.value })}
                >
                  <option value="Journal Entry">Journal Entry</option>
                  <option value="Bank Entry">Bank Entry</option>
                  <option value="Cash Entry">Cash Entry</option>
                  <option value="Opening Entry">Opening Entry</option>
                </select>
              </label>
              <label className="fieldLabel">
                Posting Date
                <input
                  type="date"
                  value={jvForm.posting_date}
                  onChange={e => setJvForm({ ...jvForm, posting_date: e.target.value })}
                />
              </label>
              <label className="fieldLabel">
                Reference / Cheque No
                <input
                  value={jvForm.reference_no}
                  onChange={e => setJvForm({ ...jvForm, reference_no: e.target.value })}
                  placeholder="e.g. CHQ-99120"
                />
              </label>
            </div>

            <label className="fieldLabel">
              User Remarks / Description
              <input
                value={jvForm.user_remarks}
                onChange={e => setJvForm({ ...jvForm, user_remarks: e.target.value })}
                placeholder="e.g. Adjustment for freight outward charges Oct 2026"
              />
            </label>

            <div className="jvLinesSection">
              <div className="jvLinesHeader">
                <b>Accounting Entries (Debit & Credit Lines)</b>
                <button
                  type="button"
                  className="button secondary smBtn"
                  onClick={() =>
                    setJvForm({
                      ...jvForm,
                      items: [
                        ...jvForm.items,
                        { account_code: '1120', account_name: 'HBL Main Operating A/C', party_type: '', party: '', debit: 0, credit: 0, user_remark: '' },
                      ],
                    })
                  }
                >
                  <Plus size={14} /> Add Row
                </button>
              </div>

              <div className="jvLinesTableWrap">
                <table className="jvLinesTable">
                  <thead>
                    <tr>
                      <th style={{ width: '35%' }}>Account</th>
                      <th style={{ width: '20%' }}>Party (Optional)</th>
                      <th style={{ width: '20%' }}>Debit (PKR)</th>
                      <th style={{ width: '20%' }}>Credit (PKR)</th>
                      <th style={{ width: '5%' }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {jvForm.items.map((row, idx) => (
                      <tr key={idx}>
                        <td>
                          <select
                            className="selectControl lineAccountSelect"
                            value={row.account_code}
                            onChange={e => {
                              const found = accounts.find(a => a.account_code === e.target.value);
                              const updated = [...jvForm.items];
                              updated[idx].account_code = e.target.value;
                              updated[idx].account_name = found?.account_name || '';
                              setJvForm({ ...jvForm, items: updated });
                            }}
                          >
                            {accounts.filter(a => !a.is_group).map(a => (
                              <option key={a.id} value={a.account_code}>
                                {a.account_code} - {a.account_name} ({a.root_type})
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <input
                            placeholder="e.g. Nexa Retail"
                            value={row.party || ''}
                            onChange={e => {
                              const updated = [...jvForm.items];
                              updated[idx].party = e.target.value;
                              setJvForm({ ...jvForm, items: updated });
                            }}
                          />
                        </td>
                        <td>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={row.debit}
                            onChange={e => {
                              const updated = [...jvForm.items];
                              updated[idx].debit = parseFloat(e.target.value) || 0;
                              setJvForm({ ...jvForm, items: updated });
                            }}
                          />
                        </td>
                        <td>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={row.credit}
                            onChange={e => {
                              const updated = [...jvForm.items];
                              updated[idx].credit = parseFloat(e.target.value) || 0;
                              setJvForm({ ...jvForm, items: updated });
                            }}
                          />
                        </td>
                        <td>
                          {jvForm.items.length > 2 && (
                            <button
                              type="button"
                              className="iconActionBtn delete"
                              onClick={() => {
                                const updated = jvForm.items.filter((_, i) => i !== idx);
                                setJvForm({ ...jvForm, items: updated });
                              }}
                            >
                              <X size={15} />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="jvBalanceStrip">
                <div>
                  <span>Total Debit: <b>{money(jvTotals.debit)}</b></span>
                  <span>Total Credit: <b>{money(jvTotals.credit)}</b></span>
                </div>
                <div>
                  {jvTotals.isBalanced ? (
                    <span className="balanceCheck positive">
                      <CheckCircle2 size={16} /> Balanced ✓
                    </span>
                  ) : (
                    <span className="balanceCheck warning">
                      <AlertCircle size={16} /> Difference: {money(jvTotals.diff)}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="modalActions">
              <button className="button secondary" onClick={() => setJvModalOpen(false)}>Cancel</button>
              <button
                className="button secondary"
                onClick={() => handleSaveJournalEntry(false)}
              >
                Save as Draft
              </button>
              <button
                className="button primary"
                disabled={!jvTotals.isBalanced}
                onClick={() => handleSaveJournalEntry(true)}
              >
                <Check size={16} /> Submit & Post
              </button>
            </div>
          </section>
        </div>
      )}

      {/* ======================================================================= */}
      {/* MODAL 3: VIEW VOUCHER DETAIL */}
      {/* ======================================================================= */}
      {selectedVoucher && (
        <div className="modalShade" onClick={() => setSelectedVoucher(null)}>
          <section className="modal voucherViewModal" onClick={e => e.stopPropagation()}>
            <header>
              <div>
                <span className="modalIcon"><FileText size={19} /></span>
                <div>
                  <h2>{selectedVoucher.entry_number}</h2>
                  <p>{selectedVoucher.voucher_type} · Posting Date: {selectedVoucher.posting_date}</p>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className={`statusBadge ${selectedVoucher.status.toLowerCase()}`}>
                  {selectedVoucher.status}
                </span>
                <button className="iconButton" onClick={() => setSelectedVoucher(null)}><X size={18} /></button>
              </div>
            </header>

            <div className="voucherViewBody">
              <div className="voucherInfoRow">
                <div>
                  <small>Company</small>
                  <b>{selectedVoucher.company}</b>
                </div>
                <div>
                  <small>Reference / Cheque</small>
                  <b>{selectedVoucher.reference_no || '—'}</b>
                </div>
                <div>
                  <small>Remarks</small>
                  <b>{selectedVoucher.user_remarks || '—'}</b>
                </div>
              </div>

              <table className="voucherLinesTable">
                <thead>
                  <tr>
                    <th>Account</th>
                    <th>Party</th>
                    <th>Line Remark</th>
                    <th style={{ textAlign: 'right' }}>Debit (PKR)</th>
                    <th style={{ textAlign: 'right' }}>Credit (PKR)</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedVoucher.items?.map((item, idx) => (
                    <tr key={idx}>
                      <td><b>{item.account_code}</b> · {item.account_name}</td>
                      <td>{item.party || '—'}</td>
                      <td className="descCell">{item.user_remark || '—'}</td>
                      <td style={{ textAlign: 'right', fontWeight: item.debit > 0 ? 600 : 400 }}>
                        {item.debit > 0 ? money(Number(item.debit)) : '—'}
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: item.credit > 0 ? 600 : 400 }}>
                        {item.credit > 0 ? money(Number(item.credit)) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={3} style={{ fontWeight: 700 }}>Total</td>
                    <td style={{ textAlign: 'right', fontWeight: 700 }}>{money(Number(selectedVoucher.total_debit))}</td>
                    <td style={{ textAlign: 'right', fontWeight: 700 }}>{money(Number(selectedVoucher.total_credit))}</td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <div className="modalActions">
              <button
                className="button secondary"
                onClick={() => {
                  const linesHtml = (selectedVoucher.items || []).map((item) => `
                    <tr>
                      <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;"><b>${item.account_code}</b> · ${item.account_name}</td>
                      <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;">${item.party || '—'}</td>
                      <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;">${item.user_remark || '—'}</td>
                      <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;text-align:right;">${item.debit > 0 ? money(Number(item.debit)) : '—'}</td>
                      <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;text-align:right;">${item.credit > 0 ? money(Number(item.credit)) : '—'}</td>
                    </tr>
                  `).join('');
                  openOfficialHtmlPrintWindow({
                    title: `${selectedVoucher.entry_number} - Journal Voucher | ${OFFICIAL_COMPANY_NAME}`,
                    documentHeading: `${selectedVoucher.voucher_type} Voucher`,
                    documentSubtitle: `Remarks: ${selectedVoucher.user_remarks || '—'}`,
                    documentMetaLines: [
                      `<strong>Voucher #:</strong> ${selectedVoucher.entry_number}`,
                      `<strong>Posting Date:</strong> ${selectedVoucher.posting_date}`,
                      `<strong>Status:</strong> ${selectedVoucher.status}`,
                    ],
                    bodyHtml: `
                      <table style="width:100%;border-collapse:collapse;font-size:11px;border:1px solid #cbd5e1;">
                        <thead>
                          <tr style="background:#1b5fb2;color:#fff;">
                            <th style="padding:7px 8px;text-align:left;">Account</th>
                            <th style="padding:7px 8px;text-align:left;">Party</th>
                            <th style="padding:7px 8px;text-align:left;">Line Remark</th>
                            <th style="padding:7px 8px;text-align:right;">Debit (PKR)</th>
                            <th style="padding:7px 8px;text-align:right;">Credit (PKR)</th>
                          </tr>
                        </thead>
                        <tbody>${linesHtml}</tbody>
                        <tfoot>
                          <tr style="background:#f8fafc;font-weight:700;">
                            <td colspan="3" style="padding:7px 8px;">Total</td>
                            <td style="padding:7px 8px;text-align:right;">${money(Number(selectedVoucher.total_debit))}</td>
                            <td style="padding:7px 8px;text-align:right;">${money(Number(selectedVoucher.total_credit))}</td>
                          </tr>
                        </tfoot>
                      </table>
                    `,
                  });
                }}
              >
                <Printer size={15} /> Print Voucher
              </button>

              {selectedVoucher.status === 'Draft' && (
                <>
                  <button
                    className="button secondary"
                    style={{ color: '#dc2626' }}
                    onClick={() => handleDeleteVoucher(selectedVoucher.id)}
                  >
                    <Trash2 size={15} /> Delete Draft
                  </button>
                  <button
                    className="button primary"
                    onClick={() => handleSubmitVoucher(selectedVoucher.id)}
                  >
                    <Check size={16} /> Submit & Post Voucher
                  </button>
                </>
              )}

              {selectedVoucher.status === 'Submitted' && (
                <button
                  className="button secondary"
                  style={{ color: '#dc2626' }}
                  onClick={() => handleCancelVoucher(selectedVoucher.id)}
                >
                  <X size={15} /> Cancel Voucher
                </button>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
