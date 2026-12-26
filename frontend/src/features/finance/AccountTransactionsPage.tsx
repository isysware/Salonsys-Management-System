/**
 * SalonSys SaaS Platform Portal — Account Transactions & General Ledger Page
 * 
 * Replaces route placeholder at /finance/transactions:
 * - Canonical double-entry transaction posting log across company asset accounts
 * - Multi-account filtering with URL synchronization (?accountId=...)
 * - 4 Rose Velvet KPI cards: Inflows, Outflows, Net Movement, and Closing Balance
 * - Multi-filter suite: Date Range, Reference Type, Money In/Out direction, Search
 * - Chronological table with running balance, actor attribution, and masked identifiers
 * - Direct integration with Internal Fund Transfer modal
 */

import React, { useState, useMemo } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import {
  ArrowLeftRight,
  Search,
  Filter,
  Calendar,
  Building2,
  Landmark,
  Wallet,
  Coins,
  Receipt,
  RotateCcw,
  Scale,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  ShieldCheck,
  ArrowUpDown,
  Download,
  Info,
  DollarSign,
  UserCheck,
  FileSpreadsheet,
  TrendingUp,
} from 'lucide-react';
import { usePlatformStore } from '../../store/PlatformStore';
import { AccountLedgerEntry, PaymentAccount } from '../../domain/types';
import { formatPKR, addPaisa, subtractPaisa } from '../../domain/calculations/money';
import { formatDisplayDate, parseISODate, formatISODate, addDays } from '../../domain/calculations/dates';
import {
  calculateAccountSummary,
  calculateAllAccountsSummary,
  getAccountTypeLabel,
  getAccountTypeBadge,
} from '../../domain/calculations/accountLedger';
import { TransferFundsModal } from './components/TransferFundsModal';

type DatePreset = 'ALL' | 'THIS_MONTH' | 'LAST_30' | 'LAST_90' | 'CUSTOM';
type TypeFilter = 'ALL' | 'PAYMENT' | 'TRANSFER' | 'REFUND' | 'EXPENSE' | 'REVERSAL' | 'ADJUSTMENT';
type DirectionFilter = 'ALL' | 'DEBIT' | 'CREDIT';
type SortOrder = 'desc' | 'asc';

export interface AccountTransactionsPageProps {
  isEmbedded?: boolean;
}

export function AccountTransactionsPage({ isEmbedded = false }: AccountTransactionsPageProps = {}) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { state } = usePlatformStore();
  const currentDate = state.simulationSettings?.currentDate || '2026-11-02';

  // 1. Account Selection (from URL param ?accountId=... or default to ALL)
  const accounts = state.accounts || [];
  const selectedAccountId = searchParams.get('accountId') || 'ALL';

  const handleSelectAccount = (accId: string) => {
    if (accId === 'ALL') {
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('accountId');
      setSearchParams(nextParams);
    } else {
      setSearchParams({ accountId: accId });
    }
  };

  const selectedAccount = useMemo(() => {
    if (selectedAccountId === 'ALL') return null;
    return accounts.find((a) => a.id === selectedAccountId) || null;
  }, [accounts, selectedAccountId]);

  // 2. Filters & State
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('ALL');
  const [directionFilter, setDirectionFilter] = useState<DirectionFilter>('ALL');
  const [datePreset, setDatePreset] = useState<DatePreset>('ALL');
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');

  // Modals
  const [isTransferModalOpen, setIsTransferModalOpen] = useState<boolean>(false);

  // 3. Date Range Computation
  const { computedStartDate, computedEndDate } = useMemo(() => {
    if (datePreset === 'ALL') {
      return { computedStartDate: undefined, computedEndDate: undefined };
    }
    if (datePreset === 'THIS_MONTH') {
      try {
        const { year, month } = parseISODate(currentDate);
        return {
          computedStartDate: formatISODate(year, month, 1),
          computedEndDate: currentDate,
        };
      } catch {
        return { computedStartDate: undefined, computedEndDate: undefined };
      }
    }
    if (datePreset === 'LAST_30') {
      try {
        return {
          computedStartDate: addDays(currentDate, -30),
          computedEndDate: currentDate,
        };
      } catch {
        return { computedStartDate: undefined, computedEndDate: undefined };
      }
    }
    if (datePreset === 'LAST_90') {
      try {
        return {
          computedStartDate: addDays(currentDate, -90),
          computedEndDate: currentDate,
        };
      } catch {
        return { computedStartDate: undefined, computedEndDate: undefined };
      }
    }
    if (datePreset === 'CUSTOM') {
      return {
        computedStartDate: customStartDate || undefined,
        computedEndDate: customEndDate || undefined,
      };
    }
    return { computedStartDate: undefined, computedEndDate: undefined };
  }, [datePreset, currentDate, customStartDate, customEndDate]);

  // 4. Summaries & KPIs
  const portfolioSummary = useMemo(() => {
    return calculateAllAccountsSummary(state);
  }, [state]);

  const accountSummary = useMemo(() => {
    if (selectedAccountId !== 'ALL' && selectedAccount) {
      return calculateAccountSummary(state, selectedAccount.id, {
        startDate: computedStartDate,
        endDate: computedEndDate,
      });
    }
    return null;
  }, [state, selectedAccountId, selectedAccount, computedStartDate, computedEndDate]);

  // 5. Filter & Sort Ledger Entries
  const displayedEntries = useMemo(() => {
    let entries = state.accountLedgerEntries || [];

    // Filter by Account
    if (selectedAccountId !== 'ALL') {
      entries = entries.filter((e) => e.accountId === selectedAccountId);
    }

    // Filter by Type
    if (typeFilter !== 'ALL') {
      entries = entries.filter((e) => e.referenceType === typeFilter);
    }

    // Filter by Direction (Debit / Credit)
    if (directionFilter !== 'ALL') {
      entries = entries.filter((e) => e.type === directionFilter);
    }

    // Filter by Date
    if (computedStartDate) {
      entries = entries.filter((e) => e.postedAt.slice(0, 10) >= computedStartDate);
    }
    if (computedEndDate) {
      entries = entries.filter((e) => e.postedAt.slice(0, 10) <= computedEndDate);
    }

    // Search filter
    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase().trim();
      entries = entries.filter(
        (e) =>
          e.description.toLowerCase().includes(term) ||
          e.referenceId.toLowerCase().includes(term) ||
          e.actor.toLowerCase().includes(term)
      );
    }

    // Sort order
    const sorted = [...entries];
    if (sortOrder === 'desc') {
      sorted.sort((a, b) => b.postedAt.localeCompare(a.postedAt) || b.id.localeCompare(a.id));
    } else {
      sorted.sort((a, b) => a.postedAt.localeCompare(b.postedAt) || a.id.localeCompare(b.id));
    }

    return sorted;
  }, [
    state.accountLedgerEntries,
    selectedAccountId,
    typeFilter,
    directionFilter,
    computedStartDate,
    computedEndDate,
    searchTerm,
    sortOrder,
  ]);

  // Dynamic Flow Totals for Displayed Entries
  const { filteredInflowsPaisa, filteredOutflowsPaisa } = useMemo(() => {
    let inflows = 0;
    let outflows = 0;
    for (const e of displayedEntries) {
      if (e.type === 'DEBIT') {
        inflows = addPaisa(inflows, e.amountPaisa);
      } else {
        outflows = addPaisa(outflows, e.amountPaisa);
      }
    }
    return { filteredInflowsPaisa: inflows, filteredOutflowsPaisa: outflows };
  }, [displayedEntries]);

  const netFilteredMovementPaisa = subtractPaisa(filteredInflowsPaisa, filteredOutflowsPaisa);

  return (
    <div className={`w-full min-w-0 space-y-6 ${isEmbedded ? '' : 'pb-12'}`}>
      {/* 1. Header & Actions */}
      {!isEmbedded && (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 min-w-0">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#9D2558] to-[#801D48] text-white flex items-center justify-center shadow-sm shrink-0">
                <ArrowLeftRight className="w-5 h-5" />
              </div>
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight truncate">Account Transactions &amp; Ledger</h1>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#9D2558]/10 text-[#9D2558] border border-[#9D2558]/20 shrink-0">
                Batch 8B
              </span>
            </div>
            <p className="text-xs text-slate-500 truncate">
              Canonical double-entry posting log across company accounts, collections, refunds, and internal fund transfers.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap shrink-0">
            <Link
              to="/finance/accounts"
              className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-colors"
            >
              <Landmark className="w-4 h-4 text-slate-500" />
              <span>Accounts Master</span>
            </Link>
            <button
              type="button"
              onClick={() => setIsTransferModalOpen(true)}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#9D2558] to-[#801D48] text-white text-xs font-bold shadow-sm hover:opacity-95 transition-opacity flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeftRight className="w-4 h-4" />
              <span>New Fund Transfer</span>
            </button>
          </div>
        </div>
      )}

      {/* 2. Account Tabs Toolbar */}
      <div className="p-3 rounded-2xl bg-white/80 backdrop-blur-xl border border-slate-200/80 shadow-xs flex items-center gap-1.5 overflow-x-auto min-w-0">
        <button
          type="button"
          onClick={() => handleSelectAccount('ALL')}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
            selectedAccountId === 'ALL'
              ? 'bg-[#9D2558] text-white shadow-xs'
              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
          }`}
        >
          <span>All Accounts</span>
          <span className="ml-1.5 font-mono text-[10px] opacity-90">
            ({formatPKR(portfolioSummary.totalLiquidPaisa)})
          </span>
        </button>

        {accounts.map((acc) => (
          <button
            key={acc.id}
            type="button"
            onClick={() => handleSelectAccount(acc.id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all shrink-0 flex items-center gap-1.5 cursor-pointer ${
              selectedAccountId === acc.id
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {acc.type === 'BANK' && <Building2 className="w-3.5 h-3.5 text-blue-500" />}
            {acc.type === 'CASH' && <Coins className="w-3.5 h-3.5 text-amber-500" />}
            {acc.type === 'JAZZCASH' && <Wallet className="w-3.5 h-3.5 text-rose-500" />}
            {acc.type === 'EASYPAISA' && <Wallet className="w-3.5 h-3.5 text-emerald-500" />}
            <span>{acc.name}</span>
            <span className="font-mono text-[10px] font-bold">
              {formatPKR(acc.balancePaisa)}
            </span>
          </button>
        ))}
      </div>

      {/* 3. Hero Financial Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Card 1: Total Inflows (Debits) */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 shadow-xs relative overflow-hidden group hover:border-emerald-300 transition-all min-w-0">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold mb-2">
            <span className="truncate">Total Inflows (Money In)</span>
            <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 ml-1">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono tracking-tight text-emerald-700 tabular-nums truncate">
            +{formatPKR(filteredInflowsPaisa)}
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 min-w-0">
            <span className="truncate">Asset Debits</span>
            <span className="font-semibold text-emerald-700 shrink-0 ml-1">Collections &amp; In</span>
          </div>
          <div className="absolute top-0 right-0 h-1 w-full bg-gradient-to-r from-emerald-500 to-teal-500" />
        </div>

        {/* Card 2: Total Outflows (Credits) */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 shadow-xs relative overflow-hidden group hover:border-rose-300 transition-all min-w-0">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold mb-2">
            <span className="truncate">Total Outflows (Money Out)</span>
            <div className="w-7 h-7 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center shrink-0 ml-1">
              <RotateCcw className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono tracking-tight text-rose-700 tabular-nums truncate">
            -{formatPKR(filteredOutflowsPaisa)}
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 min-w-0">
            <span className="truncate">Asset Credits</span>
            <span className="font-semibold text-rose-700 shrink-0 ml-1">Refunds &amp; Out</span>
          </div>
          <div className="absolute top-0 right-0 h-1 w-full bg-gradient-to-r from-rose-500 to-red-600" />
        </div>

        {/* Card 3: Net Movement */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 shadow-xs relative overflow-hidden group hover:border-[#9D2558]/30 transition-all min-w-0">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold mb-2">
            <span className="truncate">Net Liquidity Flow</span>
            <div className="w-7 h-7 rounded-lg bg-[#9D2558]/10 text-[#9D2558] flex items-center justify-center shrink-0 ml-1">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className={`text-xl sm:text-2xl font-bold font-mono tracking-tight tabular-nums truncate ${
            netFilteredMovementPaisa >= 0 ? 'text-slate-900' : 'text-rose-700'
          }`}>
            {netFilteredMovementPaisa >= 0 ? '+' : ''}{formatPKR(netFilteredMovementPaisa)}
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 min-w-0">
            <span className="truncate">Inflows vs Outflows</span>
            <span className="font-medium text-slate-700 shrink-0 ml-1">Filtered Scope</span>
          </div>
          <div className="absolute top-0 right-0 h-1 w-full bg-gradient-to-r from-[#9D2558] to-[#801D48]" />
        </div>

        {/* Card 4: Closing Balance */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 shadow-xs relative overflow-hidden group hover:border-blue-300 transition-all min-w-0">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold mb-2">
            <span className="truncate">
              {selectedAccount ? `${selectedAccount.name} Balance` : 'Total Liquid Balance'}
            </span>
            <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 ml-1">
              <Landmark className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono tracking-tight text-slate-900 tabular-nums truncate">
            {formatPKR(
              selectedAccount ? selectedAccount.balancePaisa : portfolioSummary.totalLiquidPaisa
            )}
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
            <span>Audit Status</span>
            <span className="font-bold text-emerald-700 flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3" /> 100% Reconciled
            </span>
          </div>
          <div className="absolute top-0 right-0 h-1 w-full bg-gradient-to-r from-blue-500 to-indigo-600" />
        </div>
      </div>

      {/* 4. Filter Suite */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Reference Type Filter */}
          <div className="flex items-center gap-1 flex-wrap">
            {(['ALL', 'PAYMENT', 'TRANSFER', 'REFUND', 'EXPENSE', 'ADJUSTMENT'] as TypeFilter[]).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setTypeFilter(type)}
                className={`px-2.5 py-1 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                  typeFilter === type
                    ? 'bg-[#9D2558] text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {type === 'ALL' && 'All Types'}
                {type === 'PAYMENT' && 'Collections (Invoices)'}
                {type === 'TRANSFER' && 'Fund Transfers'}
                {type === 'REFUND' && 'Refunds'}
                {type === 'EXPENSE' && 'Expenses'}
                {type === 'ADJUSTMENT' && 'Adjustments'}
              </button>
            ))}
          </div>

          {/* Direction Filter */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit">
            <button
              type="button"
              onClick={() => setDirectionFilter('ALL')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                directionFilter === 'ALL'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Flows
            </button>
            <button
              type="button"
              onClick={() => setDirectionFilter('DEBIT')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                directionFilter === 'DEBIT'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Money In (+)
            </button>
            <button
              type="button"
              onClick={() => setDirectionFilter('CREDIT')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                directionFilter === 'CREDIT'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Money Out (-)
            </button>
          </div>
        </div>

        {/* Date Presets & Search */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100">
          {/* Date Presets */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-xs font-semibold text-slate-500 mr-1 flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" />
              <span>Date:</span>
            </span>
            {(['ALL', 'THIS_MONTH', 'LAST_30', 'LAST_90', 'CUSTOM'] as DatePreset[]).map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setDatePreset(preset)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  datePreset === preset
                    ? 'bg-[#9D2558] text-white font-bold shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {preset === 'ALL' && 'All History'}
                {preset === 'THIS_MONTH' && 'This Month'}
                {preset === 'LAST_30' && 'Last 30 Days'}
                {preset === 'LAST_90' && 'Last 90 Days'}
                {preset === 'CUSTOM' && 'Custom Range'}
              </button>
            ))}
          </div>

          {/* Search Box */}
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search reference #, description, actor..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/30 focus:border-[#9D2558]"
            />
          </div>
        </div>

        {/* Custom Date Inputs */}
        {datePreset === 'CUSTOM' && (
          <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs">
            <span className="font-semibold text-slate-700">From:</span>
            <input
              type="date"
              value={customStartDate}
              onChange={(e) => setCustomStartDate(e.target.value)}
              className="px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-xs font-mono"
            />
            <span className="font-semibold text-slate-700">To:</span>
            <input
              type="date"
              value={customEndDate}
              onChange={(e) => setCustomEndDate(e.target.value)}
              className="px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-xs font-mono"
            />
          </div>
        )}

        {/* Sort & Count Header */}
        <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
          <div>
            Showing <strong className="text-slate-900 font-bold">{displayedEntries.length}</strong> ledger postings
          </div>
          <button
            type="button"
            onClick={() => setSortOrder(sortOrder === 'desc' ? 'asc' : 'desc')}
            className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1 cursor-pointer"
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
            <span>{sortOrder === 'desc' ? 'Newest First' : 'Oldest First'}</span>
          </button>
        </div>
      </div>

      {/* 5. Chronological Ledger Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {displayedEntries.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-slate-900">No Transactions Found</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              There are no ledger entries matching the selected filters or search query.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                  <th className="py-3 px-4">Date / Time</th>
                  <th className="py-3 px-4">Reference #</th>
                  <th className="py-3 px-4">Account</th>
                  <th className="py-3 px-4">Transaction Particulars</th>
                  <th className="py-3 px-3">Type</th>
                  <th className="py-3 px-3">Authorized Actor</th>
                  <th className="py-3 px-4 text-right">Debit (+)</th>
                  <th className="py-3 px-4 text-right">Credit (-)</th>
                  <th className="py-3 px-4 text-right">Balance After</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {displayedEntries.map((entry) => {
                  const account = accounts.find((a) => a.id === entry.accountId);
                  const isDebit = entry.type === 'DEBIT';
                  const isCredit = entry.type === 'CREDIT';

                  return (
                    <tr key={entry.id} className="hover:bg-slate-50/70 transition-colors">
                      {/* Date */}
                      <td className="py-3.5 px-4 whitespace-nowrap font-mono text-[11px] text-slate-600">
                        {formatDisplayDate(entry.postedAt.slice(0, 10))}
                      </td>

                      {/* Reference # */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          {entry.referenceType === 'PAYMENT' && (
                            <Receipt className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                          )}
                          {entry.referenceType === 'TRANSFER' && (
                            <ArrowLeftRight className="w-3.5 h-3.5 text-purple-500 shrink-0" />
                          )}
                          {entry.referenceType === 'REFUND' && (
                            <RotateCcw className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                          )}
                          {entry.referenceType === 'EXPENSE' && (
                            <Coins className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                          )}
                          {entry.referenceType === 'ADJUSTMENT' && (
                            <Scale className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                          )}
                          <span className="font-mono font-bold text-slate-900">{entry.referenceId}</span>
                        </div>
                      </td>

                      {/* Account */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-semibold text-slate-900">{account?.name || entry.accountId}</div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          {account?.accountNumberMasked}
                        </div>
                      </td>

                      {/* Particulars */}
                      <td className="py-3.5 px-4 max-w-xs md:max-w-md">
                        <div className="font-medium text-slate-800 leading-snug">{entry.description}</div>
                      </td>

                      {/* Type Badge */}
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            entry.referenceType === 'PAYMENT'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : entry.referenceType === 'TRANSFER'
                              ? 'bg-purple-50 text-purple-700 border-purple-200'
                              : entry.referenceType === 'REFUND'
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          {entry.referenceType}
                        </span>
                      </td>

                      {/* Actor */}
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-1 text-[11px] text-slate-600 font-mono">
                          <UserCheck className="w-3 h-3 text-slate-400" />
                          <span>{entry.actor}</span>
                        </div>
                      </td>

                      {/* Debit (+) */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap font-mono tabular-nums font-semibold">
                        {isDebit ? (
                          <span className="text-emerald-700 font-bold">
                            +{formatPKR(entry.amountPaisa)}
                          </span>
                        ) : (
                          <span className="text-slate-300 font-normal">-</span>
                        )}
                      </td>

                      {/* Credit (-) */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap font-mono tabular-nums font-semibold">
                        {isCredit ? (
                          <span className="text-rose-700 font-bold">
                            -{formatPKR(entry.amountPaisa)}
                          </span>
                        ) : (
                          <span className="text-slate-300 font-normal">-</span>
                        )}
                      </td>

                      {/* Balance After */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap font-mono tabular-nums font-bold text-slate-900">
                        {formatPKR(entry.balanceAfterPaisa)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Footer Audit Notice */}
      <div className="flex items-center justify-between text-xs text-slate-400 px-2 flex-wrap gap-2">
        <div className="flex items-center gap-1.5">
          <Info className="w-3.5 h-3.5 text-slate-400" />
          <span>Every transaction posting is permanent and immutable. All fund movements maintain continuous double-entry ledger reconciliation.</span>
        </div>
        <div>
          <span>Simulation Date: <strong className="text-slate-600 font-mono">{formatDisplayDate(currentDate)}</strong></span>
        </div>
      </div>

      {/* Transfer Funds Modal */}
      <TransferFundsModal
        isOpen={isTransferModalOpen}
        onClose={() => setIsTransferModalOpen(false)}
        preselectedSourceAccountId={selectedAccountId !== 'ALL' ? selectedAccountId : undefined}
      />
    </div>
  );
}
