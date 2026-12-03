/**
 * SalonSys SaaS Platform Portal — Company Expenses Management Page
 *
 * Mounts at `/finance/expenses` to govern company expenditures:
 * - 4 Rose Velvet Hero KPI Cards (Recognized Expenses, Disbursed Cash, Accrued Payables, Top Category).
 * - Multi-category distribution strip with live percentages.
 * - Multi-filter toolbar (Search, Category, Status, Disbursing Account, Date Presets, Sorting).
 * - High-density responsive table (`.platform-records`) and mobile view.
 * - Complete modal workflows (Record Expense, New Draft, Edit, Approve, Pay, Reverse, Print Voucher).
 * - Double-entry asset account reconciliation banner (0 paisa discrepancy).
 */

import React, { useState, useMemo } from 'react';
import {
  TrendingDown,
  Plus,
  Search,
  Filter,
  CreditCard,
  Receipt,
  RotateCcw,
  Printer,
  Calendar,
  Building2,
  CheckCircle2,
  AlertTriangle,
  Clock,
  ShieldCheck,
  Tag,
  ArrowUpDown,
  Landmark,
  Eye,
  Edit2,
  Sparkles,
} from 'lucide-react';
import { usePlatformStore } from '../../store/PlatformStore';
import {
  CompanyExpense,
  ExpenseCategory,
  ExpenseStatus,
  PaymentAccount,
  DateRangeFilter,
} from '../../domain/types';
import { formatPKR } from '../../domain/calculations/money';
import { formatDisplayDate } from '../../domain/calculations/dates';
import { selectEffectiveCompanyProfile } from '../../domain/selectors';
import {
  calculateExpenseSummary,
  EXPENSE_CATEGORIES,
  getExpenseCategoryMeta,
  getExpenseStatusBadge,
} from '../../domain/calculations/companyExpenses';
import { verifyLedgerReconciliation } from '../../domain/selectors';
import { ExpenseFormModal } from './components/ExpenseFormModal';
import { PayExpenseModal } from './components/PayExpenseModal';
import { ReverseExpenseModal } from './components/ReverseExpenseModal';
import { ExpenseDetailDrawer } from './components/ExpenseDetailDrawer';
import { PrintExpenseVoucherModal } from './components/PrintExpenseVoucherModal';

type DateFilterPreset = 'ALL' | 'THIS_MONTH' | 'LAST_30' | 'LAST_90' | 'CUSTOM';
type StatusFilter = 'ALL' | 'PAID' | 'PARTIALLY_PAID' | 'APPROVED' | 'DRAFT' | 'REVERSED';
type SortField = 'DATE_DESC' | 'DATE_ASC' | 'AMOUNT_DESC' | 'AMOUNT_ASC' | 'PAYEE_ASC';

export function CompanyExpensesPage() {
  const { state, dispatch } = usePlatformStore();
  const simulationDate = state.simulationSettings.currentDate;

  // Filter States
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<StatusFilter>('ALL');
  const [selectedAccountId, setSelectedAccountId] = useState<string>('ALL');
  const [datePreset, setDatePreset] = useState<DateFilterPreset>('ALL');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [sortOrder, setSortOrder] = useState<SortField>('DATE_DESC');

  // Modal States
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<CompanyExpense | null>(null);

  const [isPayModalOpen, setIsPayModalOpen] = useState(false);
  const [payingExpense, setPayingExpense] = useState<CompanyExpense | null>(null);

  const [isReverseModalOpen, setIsReverseModalOpen] = useState(false);
  const [reversingExpense, setReversingExpense] = useState<CompanyExpense | null>(null);

  const [isDetailDrawerOpen, setIsDetailDrawerOpen] = useState(false);
  const [selectedExpense, setSelectedExpense] = useState<CompanyExpense | null>(null);

  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [printingExpense, setPrintingExpense] = useState<CompanyExpense | null>(null);

  // Date Range Filtering
  const dateRangeFilter: DateRangeFilter | undefined = useMemo(() => {
    if (datePreset === 'ALL') return undefined;
    if (datePreset === 'THIS_MONTH') {
      const monthPrefix = simulationDate.substring(0, 7); // '2026-11'
      return { startDate: `${monthPrefix}-01`, endDate: simulationDate };
    }
    if (datePreset === 'LAST_30') {
      const d = new Date(simulationDate);
      d.setDate(d.getDate() - 30);
      return { startDate: d.toISOString().substring(0, 10), endDate: simulationDate };
    }
    if (datePreset === 'LAST_90') {
      const d = new Date(simulationDate);
      d.setDate(d.getDate() - 90);
      return { startDate: d.toISOString().substring(0, 10), endDate: simulationDate };
    }
    if (datePreset === 'CUSTOM' && (customStartDate || customEndDate)) {
      return {
        startDate: customStartDate || undefined,
        endDate: customEndDate || undefined,
      };
    }
    return undefined;
  }, [datePreset, simulationDate, customStartDate, customEndDate]);

  // Comprehensive Metrics
  const summary = useMemo(() => {
    return calculateExpenseSummary(state.expenses, state.accounts, dateRangeFilter);
  }, [state.expenses, state.accounts, dateRangeFilter]);

  // Asset Ledger Reconciliation
  const ledgerReconciliation = useMemo(() => {
    return verifyLedgerReconciliation(state);
  }, [state]);

  // Top Category
  const topCategory = summary.byCategory.length > 0 ? summary.byCategory[0] : null;

  // Filtered & Sorted Expenses List
  const filteredExpenses = useMemo(() => {
    let result = state.expenses;

    // Date Filter
    if (dateRangeFilter?.startDate) {
      result = result.filter((e) => e.expenseDate >= dateRangeFilter.startDate!);
    }
    if (dateRangeFilter?.endDate) {
      result = result.filter((e) => e.expenseDate <= dateRangeFilter.endDate!);
    }

    // Category Filter
    if (selectedCategory !== 'ALL') {
      result = result.filter((e) => e.category === selectedCategory);
    }

    // Status Filter
    if (selectedStatus !== 'ALL') {
      result = result.filter((e) => (e.status || 'PAID') === selectedStatus);
    }

    // Account Filter
    if (selectedAccountId !== 'ALL') {
      result = result.filter((e) => e.accountId === selectedAccountId);
    }

    // Search Query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter((e) => {
        const payee = (e.payee || e.vendor || '').toLowerCase();
        const desc = (e.description || '').toLowerCase();
        const ref = (e.referenceNumber || '').toLowerCase();
        const num = (e.expenseNumber || e.id).toLowerCase();
        return (
          payee.includes(q) ||
          desc.includes(q) ||
          ref.includes(q) ||
          num.includes(q)
        );
      });
    }

    // Sorting
    return [...result].sort((a, b) => {
      if (sortOrder === 'DATE_DESC') {
        return b.expenseDate.localeCompare(a.expenseDate);
      }
      if (sortOrder === 'DATE_ASC') {
        return a.expenseDate.localeCompare(b.expenseDate);
      }
      if (sortOrder === 'AMOUNT_DESC') {
        return b.amountPaisa - a.amountPaisa;
      }
      if (sortOrder === 'AMOUNT_ASC') {
        return a.amountPaisa - b.amountPaisa;
      }
      if (sortOrder === 'PAYEE_ASC') {
        const nameA = a.payee || a.vendor || '';
        const nameB = b.payee || b.vendor || '';
        return nameA.localeCompare(nameB);
      }
      return 0;
    });
  }, [
    state.expenses,
    dateRangeFilter,
    selectedCategory,
    selectedStatus,
    selectedAccountId,
    searchQuery,
    sortOrder,
  ]);

  // Dispatch Handlers
  const handleCreateExpense = (payload: any) => {
    dispatch({ type: 'CREATE_EXPENSE', payload });
  };

  const handleUpdateExpense = (payload: any) => {
    dispatch({ type: 'UPDATE_EXPENSE_DRAFT', payload });
  };

  const handleApproveExpense = (expenseId: string) => {
    dispatch({
      type: 'APPROVE_EXPENSE',
      payload: { expenseId, actor: 'Super Administrator' },
    });
  };

  const handlePayExpense = (
    expenseId: string,
    accountId: string,
    amountPaisa: number,
    referenceNumber?: string
  ) => {
    dispatch({
      type: 'PAY_EXPENSE',
      payload: {
        expenseId,
        accountId,
        amountPaisa,
        referenceNumber,
        actor: 'Super Administrator',
      },
    });
  };

  const handleReverseExpense = (
    expenseId: string,
    reason: string,
    recoveryOptions?: {
      recoveryReceived?: boolean;
      recoveryAccountId?: string;
      recoveryReference?: string;
    }
  ) => {
    dispatch({
      type: 'REVERSE_EXPENSE',
      payload: {
        expenseId,
        reason,
        actor: 'Super Administrator',
        recoveryReceived: recoveryOptions?.recoveryReceived,
        recoveryAccountId: recoveryOptions?.recoveryAccountId,
        recoveryReference: recoveryOptions?.recoveryReference,
      },
    });
  };

  return (
    <div className="w-full min-w-0 space-y-6 pb-12 font-sans">
      {/* 1. Header & Actions Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 min-w-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 truncate">
              Company Expenses &amp; Operational Costs
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#9D2558]/10 text-[#9D2558] border border-[#9D2558]/20 shrink-0">
              Batch 8C
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1 truncate">
            Track SaaS operational expenditures, manage vendor liabilities, approve disbursements, and reconcile asset cash outflows.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setEditingExpense(null);
              setIsFormModalOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-gradient-to-r from-[#9D2558] to-[#801D48] hover:opacity-95 text-white text-xs font-bold shadow-md shadow-[#9D2558]/20 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Record Expense</span>
          </button>
        </div>
      </div>

      {/* 2. Four Signature Rose Velvet Hero KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* KPI 1: Recognized Incurred Expenses */}
        <div className="relative overflow-hidden rounded-2xl p-4 sm:p-5 bg-gradient-to-br from-[#9D2558] via-[#851C47] to-[#550C2C] text-white shadow-xl shadow-[#9D2558]/15 border border-white/20 min-w-0">
          <div className="relative z-10 space-y-1 min-w-0">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-pink-200/90 truncate">
                Recognized Expenses (P&amp;L)
              </span>
              <span className="p-1.5 rounded-xl bg-white/10 backdrop-blur-md shrink-0 ml-1">
                <TrendingDown className="w-4 h-4 text-pink-200" />
              </span>
            </div>
            <div className="text-xl sm:text-2xl font-bold font-mono tracking-tight tabular-nums truncate">
              {formatPKR(summary.totalRecognizedPaisa)}
            </div>
            <p className="text-[11px] text-pink-200/80 truncate">
              {summary.paidCount + summary.partiallyPaidCount + summary.unpaidCount} Recognized Costs
            </p>
          </div>
          <TrendingDown className="absolute -right-3 -bottom-3 w-28 h-28 opacity-10 text-white pointer-events-none" />
        </div>

        {/* KPI 2: Cash Disbursed */}
        <div className="relative overflow-hidden rounded-2xl p-4 sm:p-5 bg-gradient-to-br from-[#B82E69] via-[#9B2A5A] to-[#801D48] text-white shadow-xl shadow-[#B82E69]/15 border border-white/20 min-w-0">
          <div className="relative z-10 space-y-1 min-w-0">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-pink-200/90 truncate">
                Cash Disbursed (Paid)
              </span>
              <span className="p-1.5 rounded-xl bg-white/10 backdrop-blur-md shrink-0 ml-1">
                <CreditCard className="w-4 h-4 text-pink-200" />
              </span>
            </div>
            <div className="text-xl sm:text-2xl font-bold font-mono tracking-tight tabular-nums truncate">
              {formatPKR(summary.totalPaidPaisa)}
            </div>
            <p className="text-[11px] text-pink-200/80 truncate">
              {summary.paidCount} Fully Settled • Cash Deducted
            </p>
          </div>
          <CreditCard className="absolute -right-3 -bottom-3 w-28 h-28 opacity-10 text-white pointer-events-none" />
        </div>

        {/* KPI 3: Accrued Liabilities / Payables */}
        <div className="relative overflow-hidden rounded-2xl p-4 sm:p-5 bg-gradient-to-br from-[#A84B68] via-[#8F3B54] to-[#752B41] text-white shadow-xl shadow-[#A84B68]/15 border border-white/20 min-w-0">
          <div className="relative z-10 space-y-1 min-w-0">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-pink-200/90 truncate">
                Accrued Payables
              </span>
              <span className="p-1.5 rounded-xl bg-white/10 backdrop-blur-md shrink-0 ml-1">
                <Receipt className="w-4 h-4 text-pink-200" />
              </span>
            </div>
            <div className="text-xl sm:text-2xl font-bold font-mono tracking-tight tabular-nums truncate">
              {formatPKR(summary.totalUnpaidLiabilityPaisa)}
            </div>
            <p className="text-[11px] text-pink-200/80 truncate">
              {summary.unpaidCount + summary.partiallyPaidCount} Unpaid Obligations
            </p>
          </div>
          <Receipt className="absolute -right-3 -bottom-3 w-28 h-28 opacity-10 text-white pointer-events-none" />
        </div>

        {/* KPI 4: Top Category */}
        <div className="relative overflow-hidden rounded-2xl p-4 sm:p-5 bg-gradient-to-br from-[#851C47] via-[#6F1339] to-[#450821] text-white shadow-xl shadow-[#851C47]/15 border border-white/20 min-w-0">
          <div className="relative z-10 space-y-1 min-w-0">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-pink-200/90 truncate">
                Top Spending Area
              </span>
              <span className="p-1.5 rounded-xl bg-white/10 backdrop-blur-md shrink-0 ml-1">
                <Tag className="w-4 h-4 text-pink-200" />
              </span>
            </div>
            <div className="text-xl sm:text-2xl font-bold tracking-tight truncate">
              {topCategory ? topCategory.label.split('&')[0].trim() : 'Hosting'}
            </div>
            <p className="text-[11px] text-pink-200/80 font-mono truncate">
              {topCategory ? `${formatPKR(topCategory.amountPaisa)} (${topCategory.percentage}%)` : '—'}
            </p>
          </div>
          <Tag className="absolute -right-3 -bottom-3 w-28 h-28 opacity-10 text-white pointer-events-none" />
        </div>
      </div>

      {/* 3. Double-Entry Reconciliation & Category Distribution Strip */}
      <div className="p-4 rounded-3xl bg-white/80 backdrop-blur-md border border-slate-200/80 shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-bold text-slate-800">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Double-Entry Asset Ledger Verification</span>
            <span className="px-2 py-0.5 rounded-full text-[10px] bg-emerald-100 text-emerald-800 font-mono">
              {ledgerReconciliation.isReconciled ? '100% Balanced (0 Paisa Variance)' : 'Reconciliation Discrepancy'}
            </span>
          </div>

          <div className="flex items-center gap-3 text-slate-500 text-[11px]">
            <span>Total Records: <strong className="text-slate-800">{state.expenses.length}</strong></span>
            <span>•</span>
            <span>Drafts: <strong className="text-slate-800">{summary.draftCount}</strong></span>
            <span>•</span>
            <span>Reversed: <strong className="text-slate-800">{summary.reversedCount}</strong></span>
          </div>
        </div>

        {/* Visual Category Progress Chips */}
        {summary.byCategory.length > 0 && (
          <div className="pt-2 border-t border-slate-100">
            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">
              Expense Distribution by Category
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              {summary.byCategory.map((cat) => (
                <button
                  type="button"
                  key={cat.category}
                  onClick={() => setSelectedCategory(selectedCategory === cat.category ? 'ALL' : cat.category)}
                  className={`p-2.5 rounded-2xl border text-left transition-all cursor-pointer ${
                    selectedCategory === cat.category
                      ? 'border-[#9D2558] bg-[#9D2558]/5 ring-1 ring-[#9D2558]'
                      : 'border-slate-200 bg-slate-50/70 hover:bg-slate-100'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-800">
                    <span className="truncate">{cat.label.split('&')[0].trim()}</span>
                    <span className="font-mono text-[#9D2558]">{cat.percentage}%</span>
                  </div>
                  <div className="text-xs font-bold font-mono text-slate-900 mt-1 tabular-nums">
                    {formatPKR(cat.amountPaisa)}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    {cat.count} expense{cat.count === 1 ? '' : 's'}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 4. Multi-Filter & Search Toolbar */}
      <div className="p-4 rounded-3xl bg-white/80 backdrop-blur-md border border-slate-200/80 shadow-sm space-y-3">
        {/* Row 1: Search & Status Tabs */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by payee, description, reference, or expense #..."
              className="w-full pl-10 pr-4 py-2 text-xs rounded-2xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558] bg-white font-sans"
            />
          </div>

          {/* Status Tabs */}
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-2xl bg-slate-100 border border-slate-200 shrink-0">
            {(
              [
                { id: 'ALL', label: 'All Statuses' },
                { id: 'PAID', label: 'Paid' },
                { id: 'PARTIALLY_PAID', label: 'Partial' },
                { id: 'APPROVED', label: 'Unpaid / Approved' },
                { id: 'DRAFT', label: 'Drafts' },
                { id: 'REVERSED', label: 'Reversed' },
              ] as { id: StatusFilter; label: string }[]
            ).map((tab) => (
              <button
                type="button"
                key={tab.id}
                onClick={() => setSelectedStatus(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  selectedStatus === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Row 2: Category, Account, Date Presets & Sort */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 pt-2 border-t border-slate-100 text-xs min-w-0">
          {/* Category Dropdown */}
          <div className="space-y-1">
            <label className="text-[10px] font-bold uppercase text-slate-400 tracking-wider">
              Filter by Category:
            </label>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full text-xs p-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558] cursor-pointer"
            >
              <option value="ALL">All Categories ({state.expenses.length})</option>
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c.category} value={c.category}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          {/* Disbursing Account Dropdown */}
          <div className="space-y-1">
            <label className="text-[10px] font-bold uppercase text-slate-400 tracking-wider">
              Paying Asset Account:
            </label>
            <select
              value={selectedAccountId}
              onChange={(e) => setSelectedAccountId(e.target.value)}
              className="w-full text-xs p-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558] cursor-pointer"
            >
              <option value="ALL">All Accounts</option>
              {state.accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.bankName || a.type})
                </option>
              ))}
            </select>
          </div>

          {/* Date Filter Preset */}
          <div className="space-y-1">
            <label className="text-[10px] font-bold uppercase text-slate-400 tracking-wider">
              Date Horizon:
            </label>
            <select
              value={datePreset}
              onChange={(e) => setDatePreset(e.target.value as DateFilterPreset)}
              className="w-full text-xs p-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558] cursor-pointer"
            >
              <option value="ALL">All Recorded Dates</option>
              <option value="THIS_MONTH">This Month (Nov 2026)</option>
              <option value="LAST_30">Last 30 Days</option>
              <option value="LAST_90">Last 90 Days</option>
              <option value="CUSTOM">Custom Range</option>
            </select>
          </div>

          {/* Sort Order */}
          <div className="space-y-1">
            <label className="text-[10px] font-bold uppercase text-slate-400 tracking-wider">
              Sort Records:
            </label>
            <select
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as SortField)}
              className="w-full text-xs p-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558] cursor-pointer"
            >
              <option value="DATE_DESC">Date (Newest First)</option>
              <option value="DATE_ASC">Date (Oldest First)</option>
              <option value="AMOUNT_DESC">Amount (Highest First)</option>
              <option value="AMOUNT_ASC">Amount (Lowest First)</option>
              <option value="PAYEE_ASC">Payee (A to Z)</option>
            </select>
          </div>
        </div>

        {/* Custom Date Range Pickers (if chosen) */}
        {datePreset === 'CUSTOM' && (
          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100 text-xs">
            <div>
              <label className="text-[10px] font-bold text-slate-500 block mb-1">From Date:</label>
              <input
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="w-full text-xs p-2 rounded-xl border border-slate-200 font-mono"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold text-slate-500 block mb-1">To Date:</label>
              <input
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="w-full text-xs p-2 rounded-xl border border-slate-200 font-mono"
              />
            </div>
          </div>
        )}
      </div>

      {/* 5. Main Expenses High-Density Table View */}
      <div className="bg-white rounded-3xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-slate-900 tracking-tight">
              Company Expense Records
            </h2>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 font-bold font-mono">
              {filteredExpenses.length} record{filteredExpenses.length === 1 ? '' : 's'}
            </span>
          </div>

          <span className="text-xs text-slate-400 hidden sm:inline font-mono">
            Amounts in PKR (Integer Paisa)
          </span>
        </div>

        {filteredExpenses.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
              <TrendingDown className="w-6 h-6" />
            </div>
            <div className="text-sm font-bold text-slate-800">No company expenses found</div>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              No expenditure entries match your active search and filter parameters. Try clearing filters or recording a new expense.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs platform-records">
              <thead>
                <tr className="bg-slate-50/80 text-[10px] uppercase font-bold text-slate-500 border-b border-slate-200">
                  <th className="py-3 px-4">Ref # & Date</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Payee & Purpose</th>
                  <th className="py-3 px-4 text-right">Incurred Total</th>
                  <th className="py-3 px-4 text-right">Cash Disbursed</th>
                  <th className="py-3 px-4 text-right">Balance Due</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4">Disbursing Account</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-sans">
                {filteredExpenses.map((exp) => {
                  const catMeta = getExpenseCategoryMeta(exp.category);
                  const statusMeta = getExpenseStatusBadge(exp.status);
                  const payeeName = exp.payee || exp.vendor || 'Vendor';

                  const paid = exp.paidAmountPaisa !== undefined
                    ? exp.paidAmountPaisa
                    : (exp.status === 'PAID' || !exp.status ? exp.amountPaisa : 0);
                  const unpaid = Math.max(0, exp.amountPaisa - paid);

                  const payingAcc = exp.accountId
                    ? state.accounts.find((a) => a.id === exp.accountId)
                    : undefined;

                  const canPay = (exp.status === 'APPROVED' || exp.status === 'PARTIALLY_PAID') && unpaid > 0;
                  const canApprove = exp.status === 'DRAFT';
                  const canReverse = exp.status !== 'REVERSED' && exp.status !== 'CANCELLED';

                  return (
                    <tr
                      key={exp.id}
                      className="hover:bg-slate-50/80 transition-colors group cursor-pointer"
                      onClick={() => {
                        setSelectedExpense(exp);
                        setIsDetailDrawerOpen(true);
                      }}
                    >
                      {/* Ref & Date */}
                      <td className="py-3.5 px-4">
                        <div className="font-mono font-bold text-slate-900">
                          {exp.expenseNumber || exp.id}
                        </div>
                        <div className="text-[10px] text-slate-500 flex items-center gap-1 font-mono mt-0.5">
                          <Calendar className="w-3 h-3 text-slate-400" />
                          <span>{formatDisplayDate(exp.expenseDate)}</span>
                        </div>
                      </td>

                      {/* Category */}
                      <td className="py-3.5 px-4">
                        <span className={`inline-block px-2.5 py-1 rounded-lg text-[10px] font-bold border ${catMeta.badgeClass}`}>
                          {catMeta.label}
                        </span>
                      </td>

                      {/* Payee & Description */}
                      <td className="py-3.5 px-4 max-w-xs">
                        <div className="font-bold text-slate-900 truncate">
                          {payeeName}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate" title={exp.description}>
                          {exp.description}
                        </div>
                        {exp.referenceNumber && (
                          <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                            Ref: {exp.referenceNumber}
                          </div>
                        )}
                      </td>

                      {/* Incurred Total */}
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-900 tabular-nums">
                        {formatPKR(exp.amountPaisa)}
                      </td>

                      {/* Cash Disbursed */}
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-emerald-700 tabular-nums">
                        {paid > 0 ? formatPKR(paid) : '—'}
                      </td>

                      {/* Balance Due */}
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-rose-700 tabular-nums">
                        {unpaid > 0 ? formatPKR(unpaid) : '—'}
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4 text-center">
                        <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${statusMeta.badgeClass}`}>
                          {statusMeta.label}
                        </span>
                      </td>

                      {/* Disbursing Account */}
                      <td className="py-3.5 px-4">
                        {payingAcc ? (
                          <div>
                            <div className="font-semibold text-slate-800 text-[11px]">
                              {payingAcc.name}
                            </div>
                            <div className="text-[10px] font-mono text-slate-500">
                              {payingAcc.accountNumberMasked}
                            </div>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400 italic">Unpaid</span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Pay Button */}
                          {canPay && (
                            <button
                              type="button"
                              onClick={() => {
                                setPayingExpense(exp);
                                setIsPayModalOpen(true);
                              }}
                              title="Disburse Payment"
                              className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1"
                            >
                              <CreditCard className="w-3 h-3 text-emerald-600" />
                              <span>Pay</span>
                            </button>
                          )}

                          {/* Approve Button (Draft) */}
                          {canApprove && (
                            <button
                              type="button"
                              onClick={() => handleApproveExpense(exp.id)}
                              title="Approve Draft"
                              className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1"
                            >
                              <CheckCircle2 className="w-3 h-3 text-blue-600" />
                              <span>Approve</span>
                            </button>
                          )}

                          {/* Voucher Print */}
                          <button
                            type="button"
                            onClick={() => {
                              setPrintingExpense(exp);
                              setIsPrintModalOpen(true);
                            }}
                            title="Print Expense Voucher"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>

                          {/* Reversal */}
                          {canReverse && (
                            <button
                              type="button"
                              onClick={() => {
                                setReversingExpense(exp);
                                setIsReverseModalOpen(true);
                              }}
                              title="Reverse Expense"
                              className="p-1.5 rounded-lg text-rose-400 hover:text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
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
        )}
      </div>

      {/* 6. Modals & Drawers */}
      {/* A. Create / Edit Expense Form Modal */}
      <ExpenseFormModal
        isOpen={isFormModalOpen}
        editExpense={editingExpense}
        accounts={state.accounts}
        simulationDate={simulationDate}
        onClose={() => {
          setIsFormModalOpen(false);
          setEditingExpense(null);
        }}
        onCreate={handleCreateExpense}
        onUpdate={handleUpdateExpense}
      />

      {/* B. Pay Expense Modal */}
      <PayExpenseModal
        isOpen={isPayModalOpen}
        expense={payingExpense}
        accounts={state.accounts}
        simulationDate={simulationDate}
        onClose={() => {
          setIsPayModalOpen(false);
          setPayingExpense(null);
        }}
        onPay={handlePayExpense}
      />

      {/* C. Reverse Expense Modal */}
      <ReverseExpenseModal
        isOpen={isReverseModalOpen}
        expense={reversingExpense}
        accounts={state.accounts}
        onClose={() => {
          setIsReverseModalOpen(false);
          setReversingExpense(null);
        }}
        onReverse={handleReverseExpense}
      />

      {/* D. Expense Detail Drawer */}
      <ExpenseDetailDrawer
        isOpen={isDetailDrawerOpen}
        expense={selectedExpense}
        accounts={state.accounts}
        onClose={() => {
          setIsDetailDrawerOpen(false);
          setSelectedExpense(null);
        }}
        onOpenPayModal={(exp) => {
          setPayingExpense(exp);
          setIsPayModalOpen(true);
        }}
        onOpenReverseModal={(exp) => {
          setReversingExpense(exp);
          setIsReverseModalOpen(true);
        }}
        onOpenPrintModal={(exp) => {
          setPrintingExpense(exp);
          setIsPrintModalOpen(true);
        }}
        onOpenEditModal={(exp) => {
          setEditingExpense(exp);
          setIsFormModalOpen(true);
        }}
        onApprove={handleApproveExpense}
      />

      {/* E. Print Expense Voucher Modal */}
      {printingExpense && (
        <PrintExpenseVoucherModal
          isOpen={isPrintModalOpen}
          expense={printingExpense}
          account={state.accounts.find((a) => a.id === printingExpense.accountId)}
          simulationDate={simulationDate}
          companyProfile={selectEffectiveCompanyProfile(state)}
          onClose={() => {
            setIsPrintModalOpen(false);
            setPrintingExpense(null);
          }}
        />
      )}
    </div>
  );
}
