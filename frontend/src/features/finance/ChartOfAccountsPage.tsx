/**
 * SalonSys SaaS Platform Portal — Chart of Accounts (COA) Master Page
 *
 * Implements enterprise Chart of Accounts directory:
 * - 4 Rose Velvet KPI cards (Total Accounts, Balance Sheet Accounts, Income Statement Accounts, Protected Controls)
 * - Category tabs (Assets, Liabilities, Equity, Revenue, Expenses) with count badges
 * - Account search & status filtering
 * - High-density responsive table with live GL balance reflection and deep links to General Ledger
 * - Add Custom GL Account modal integration with system account protections
 */

import React, { useState, useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  BookOpen,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Scale,
  Eye,
  Lock,
  ArrowRight,
  TrendingUp,
  Receipt,
  Landmark,
  Layers,
} from 'lucide-react';
import { usePlatformStore } from '../../store/PlatformStore';
import {
  GLAccount,
  GLAccountCategory,
} from '../../domain/types';
import {
  STANDARD_CHART_OF_ACCOUNTS,
  GL_CATEGORY_META,
} from '../../domain/constants/chartOfAccounts';
import {
  generateGeneralJournal,
  calculateGeneralLedger,
} from '../../domain/calculations/generalLedger';
import { formatPKR } from '../../domain/calculations/money';
import { AddGLAccountModal } from './components/AddGLAccountModal';

type CategoryFilter = 'ALL' | GLAccountCategory;

export function ChartOfAccountsPage() {
  const navigate = useNavigate();
  const { state, dispatch } = usePlatformStore();

  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('ALL');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  // Combine standard and custom accounts
  const allAccounts: GLAccount[] = useMemo(() => {
    return [...STANDARD_CHART_OF_ACCOUNTS, ...(state.customGLAccounts || [])];
  }, [state.customGLAccounts]);

  // Compute live GL balances for all accounts
  const glAccountBalances = useMemo(() => {
    const journal = generateGeneralJournal(state, state.customGLAccounts);
    const gl = calculateGeneralLedger(journal, allAccounts);
    const balanceMap: Record<string, number> = {};
    for (const a of gl) {
      balanceMap[a.account.code] = a.closingBalancePaisa;
    }
    return balanceMap;
  }, [state, allAccounts]);

  // KPIs
  const totalAccountsCount = allAccounts.length;
  const balanceSheetAccountsCount = allAccounts.filter(
    (a) => a.category === 'ASSET' || a.category === 'LIABILITY' || a.category === 'EQUITY'
  ).length;
  const incomeStatementAccountsCount = allAccounts.filter(
    (a) => a.category === 'REVENUE' || a.category === 'EXPENSE'
  ).length;
  const systemAccountsCount = allAccounts.filter((a) => a.isSystem).length;

  // Filtered accounts
  const filteredAccounts = useMemo(() => {
    return allAccounts.filter((account) => {
      if (categoryFilter !== 'ALL' && account.category !== categoryFilter) {
        return false;
      }
      if (searchTerm.trim()) {
        const query = searchTerm.toLowerCase().trim();
        const matchesCode = account.code.toLowerCase().includes(query);
        const matchesName = account.name.toLowerCase().includes(query);
        const matchesDesc = account.description?.toLowerCase().includes(query);
        if (!matchesCode && !matchesName && !matchesDesc) {
          return false;
        }
      }
      return true;
    });
  }, [allAccounts, categoryFilter, searchTerm]);

  const handleCreateGLAccount = (payload: any) => {
    dispatch({
      type: 'CREATE_GL_ACCOUNT',
      payload,
    });
  };

  return (
    <div className="w-full min-w-0 space-y-6 pb-12 font-sans">
      {/* 1. Header & Actions Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 min-w-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 truncate">
              Chart of Accounts (COA)
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#9D2558]/10 text-[#9D2558] border border-[#9D2558]/20 shrink-0">
              Batch 8.5
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1 truncate">
            Master double-entry ledger classification across Assets, Liabilities, Equity, Revenue, and Operating Expenses.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link
            to="/finance/general-ledger"
            className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold shadow-sm transition-all flex items-center gap-2 cursor-pointer"
          >
            <BookOpen className="w-4 h-4 text-[#9D2558]" />
            <span>General Ledger</span>
          </Link>
          <Link
            to="/finance/trial-balance"
            className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold shadow-sm transition-all flex items-center gap-2 cursor-pointer"
          >
            <Scale className="w-4 h-4 text-[#9D2558]" />
            <span>Trial Balance</span>
          </Link>
          <button
            type="button"
            onClick={() => setIsAddModalOpen(true)}
            className="px-4 py-2.5 rounded-xl bg-[#9D2558] hover:bg-[#801D48] text-white text-xs font-bold shadow-md shadow-[#9D2558]/20 transition-all flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add GL Account</span>
          </button>
        </div>
      </div>

      {/* 2. Rose Velvet KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Card 1: Total Accounts */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm relative overflow-hidden group hover:border-[#9D2558]/30 transition-all min-w-0">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 truncate">
              Total GL Accounts
            </span>
            <div className="w-8 h-8 rounded-xl bg-rose-50 text-[#9D2558] flex items-center justify-center font-bold shrink-0 ml-1">
              <Layers className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 min-w-0">
            <div className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight font-mono tabular-nums truncate">
              {totalAccountsCount}
            </div>
            <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-1.5 min-w-0">
              <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block shrink-0" />
              <span className="truncate">{allAccounts.filter((a) => a.isActive).length} active codes</span>
            </div>
          </div>
        </div>

        {/* Card 2: Balance Sheet Accounts */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm relative overflow-hidden group hover:border-[#9D2558]/30 transition-all min-w-0">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 truncate">
              Balance Sheet
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold shrink-0 ml-1">
              <Landmark className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 min-w-0">
            <div className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight font-mono tabular-nums truncate">
              {balanceSheetAccountsCount}
            </div>
            <div className="text-[11px] text-slate-500 mt-1 truncate">
              Assets, Liabilities &amp; Equity
            </div>
          </div>
        </div>

        {/* Card 3: Income Statement Accounts */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm relative overflow-hidden group hover:border-[#9D2558]/30 transition-all min-w-0">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 truncate">
              Income Statement
            </span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center font-bold shrink-0 ml-1">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 min-w-0">
            <div className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight font-mono tabular-nums truncate">
              {incomeStatementAccountsCount}
            </div>
            <div className="text-[11px] text-slate-500 mt-1 truncate">
              Revenue &amp; Operating Expenses
            </div>
          </div>
        </div>

        {/* Card 4: System Protection */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm relative overflow-hidden group hover:border-[#9D2558]/30 transition-all min-w-0">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 truncate">
              System Control Rules
            </span>
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center font-bold shrink-0 ml-1">
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 min-w-0">
            <div className="text-xl sm:text-2xl font-bold tracking-tight font-mono text-blue-700 tabular-nums truncate">
              {systemAccountsCount}
            </div>
            <div className="text-[11px] text-emerald-700 font-semibold mt-1 flex items-center gap-1 min-w-0">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">100% Protected</span>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Category Filter Tabs & Search Suite */}
      <div className="p-4 rounded-3xl bg-white border border-slate-200/80 shadow-sm space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Category Tabs */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCategoryFilter('ALL')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                categoryFilter === 'ALL'
                  ? 'bg-[#9D2558] text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              All Categories ({allAccounts.length})
            </button>
            {(['ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE'] as GLAccountCategory[]).map(
              (cat) => {
                const count = allAccounts.filter((a) => a.category === cat).length;
                const isSelected = categoryFilter === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#9D2558] text-white shadow-sm'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {GL_CATEGORY_META[cat].label} ({count})
                  </button>
                );
              }
            )}
          </div>

          {/* Search Input */}
          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search code, title, or scope..."
              className="w-full text-xs pl-9 pr-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
            />
          </div>
        </div>
      </div>

      {/* 4. Chart of Accounts Table */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/80 text-slate-600 font-bold border-b border-slate-200 uppercase tracking-wider text-[11px]">
                <th className="py-3 px-4 w-20">Code</th>
                <th className="py-3 px-4">Account Title & Description</th>
                <th className="py-3 px-4 w-32">Category</th>
                <th className="py-3 px-4 w-24 text-center">Normal</th>
                <th className="py-3 px-4 w-28 text-center">Type</th>
                <th className="py-3 px-4 w-36 text-right">GL Balance</th>
                <th className="py-3 px-4 w-28 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredAccounts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    No accounts found matching your query.
                  </td>
                </tr>
              ) : (
                filteredAccounts.map((account) => {
                  const meta = GL_CATEGORY_META[account.category];
                  const closingPaisa = glAccountBalances[account.code] ?? 0;

                  return (
                    <tr
                      key={account.code}
                      className="hover:bg-rose-50/30 transition-colors group"
                    >
                      {/* Code */}
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">
                        <span className="px-2 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-800">
                          {account.code}
                        </span>
                      </td>

                      {/* Title & Description */}
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900 group-hover:text-[#9D2558] transition-colors">
                          {account.name}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                          {account.description}
                        </div>
                      </td>

                      {/* Category */}
                      <td className="py-3 px-4">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${meta.badgeColor}`}
                        >
                          {meta.label}
                        </span>
                      </td>

                      {/* Normal Balance */}
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`inline-block font-mono font-bold text-[10px] px-2 py-0.5 rounded ${
                            account.normalBalance === 'DEBIT'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}
                        >
                          {account.normalBalance === 'DEBIT' ? 'Dr (Debit)' : 'Cr (Credit)'}
                        </span>
                      </td>

                      {/* System / Custom */}
                      <td className="py-3 px-4 text-center">
                        {account.isSystem ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                            <Lock className="w-3 h-3 text-slate-500" />
                            <span>System</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-50 text-[#9D2558] border border-rose-200">
                            <span>Custom</span>
                          </span>
                        )}
                      </td>

                      {/* GL Balance */}
                      <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-slate-900">
                        {formatPKR(closingPaisa)}
                      </td>

                      {/* Action */}
                      <td className="py-3 px-4 text-center">
                        <Link
                          to={`/finance/general-ledger?accountCode=${account.code}`}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#9D2558] hover:text-[#801D48] transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Ledger</span>
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 5. Add Custom GL Account Modal */}
      <AddGLAccountModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onSave={handleCreateGLAccount}
      />
    </div>
  );
}
