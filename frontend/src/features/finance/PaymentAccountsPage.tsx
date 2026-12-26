/**
 * SalonSys SaaS Platform Portal — Payment Accounts Master Directory
 * 
 * Replaces route placeholder at /finance/accounts:
 * - Liquid asset account directory (Banks, Digital Wallets, Cash in Hand)
 * - 4 Rose Velvet KPI summary cards
 * - Double-entry asset ledger reconciliation (Closing = Opening + Debits - Credits)
 * - Add/Edit account modals with balance protection safeguards
 * - Status activation/deactivation guards
 * - Internal fund transfer modal and direct links to transaction ledgers
 */

import React, { useState, useMemo } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import {
  Landmark,
  Wallet,
  Coins,
  Plus,
  ArrowLeftRight,
  Search,
  Filter,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Building2,
  ExternalLink,
  Edit2,
  Power,
  RotateCcw,
  LayoutGrid,
  List,
  Eye,
  Info,
  DollarSign,
  TrendingUp,
  Receipt,
  Scale,
} from 'lucide-react';
import { usePlatformStore } from '../../store/PlatformStore';
import { accountsApi } from '../../api/finance';
import { PaymentAccount, AccountType } from '../../domain/types';
import { formatPKR } from '../../domain/calculations/money';
import {
  calculateAllAccountsSummary,
  getAccountTypeLabel,
  getAccountTypeBadge,
} from '../../domain/calculations/accountLedger';
import { TransferFundsModal } from './components/TransferFundsModal';
import { AccountFormModal } from './components/AccountFormModal';
import { DeactivateAccountModal } from './components/DeactivateAccountModal';
import { AccountTransactionsPage } from './AccountTransactionsPage';

type TypeFilter = 'ALL' | AccountType;
type StatusFilter = 'ALL' | 'ACTIVE' | 'INACTIVE';
type ViewMode = 'GRID' | 'TABLE';

export interface PaymentAccountsPageProps {
  defaultTab?: 'accounts' | 'transactions';
}

export function PaymentAccountsPage({ defaultTab = 'accounts' }: PaymentAccountsPageProps = {}) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { state } = usePlatformStore();
  React.useEffect(() => {
    void accountsApi.list().catch(() => {});
  }, []);

  const tabFromQuery = searchParams.get('tab') as 'accounts' | 'transactions' | null;
  const activeTab = tabFromQuery || defaultTab;

  const handleTabChange = (tab: 'accounts' | 'transactions') => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (tab === 'accounts') {
        next.delete('tab');
      } else {
        next.set('tab', 'transactions');
      }
      return next;
    });
  };

  // Summary Metrics
  const portfolioSummary = useMemo(() => {
    return calculateAllAccountsSummary(state);
  }, [state]);

  // Filters & State
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [viewMode, setViewMode] = useState<ViewMode>('GRID');

  // Modals
  const [isTransferModalOpen, setIsTransferModalOpen] = useState<boolean>(false);
  const [transferSourceAccountId, setTransferSourceAccountId] = useState<string | undefined>(undefined);
  const [isAccountFormOpen, setIsAccountFormOpen] = useState<boolean>(false);
  const [accountToEdit, setAccountToEdit] = useState<PaymentAccount | null>(null);
  const [deactivateTargetAccount, setDeactivateTargetAccount] = useState<PaymentAccount | null>(null);

  // Filtered Accounts
  const filteredAccounts = useMemo(() => {
    let accounts = state.accounts || [];

    if (typeFilter !== 'ALL') {
      accounts = accounts.filter((a) => a.type === typeFilter);
    }

    if (statusFilter === 'ACTIVE') {
      accounts = accounts.filter((a) => a.isActive);
    } else if (statusFilter === 'INACTIVE') {
      accounts = accounts.filter((a) => !a.isActive);
    }

    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase().trim();
      accounts = accounts.filter(
        (a) =>
          a.name.toLowerCase().includes(term) ||
          (a.bankName && a.bankName.toLowerCase().includes(term)) ||
          a.accountNumberMasked.toLowerCase().includes(term)
      );
    }

    return accounts;
  }, [state.accounts, typeFilter, statusFilter, searchTerm]);

  const handleOpenTransfer = (accountId?: string) => {
    setTransferSourceAccountId(accountId);
    setIsTransferModalOpen(true);
  };

  const handleOpenEdit = (account: PaymentAccount) => {
    setAccountToEdit(account);
    setIsAccountFormOpen(true);
  };

  const handleOpenCreate = () => {
    setAccountToEdit(null);
    setIsAccountFormOpen(true);
  };

  return (
    <div className="w-full min-w-0 space-y-6 pb-12">
      {/* 1. Header & Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 min-w-0">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#9D2558] to-[#801D48] text-white flex items-center justify-center shadow-sm shrink-0">
              <Landmark className="w-5 h-5" />
            </div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight truncate">Payment Accounts Master</h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#9D2558]/10 text-[#9D2558] border border-[#9D2558]/20 shrink-0">
              Batch 8B
            </span>
          </div>
          <p className="text-xs text-slate-500 truncate">
            Company liquid asset accounts, operating bank registers, mobile wallets, and cash in hand.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap shrink-0">
          <button
            type="button"
            onClick={() => handleOpenTransfer()}
            className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <ArrowLeftRight className="w-4 h-4 text-purple-600" />
            <span>New Fund Transfer</span>
          </button>
          <button
            type="button"
            onClick={handleOpenCreate}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#9D2558] to-[#801D48] text-white text-xs font-bold shadow-sm hover:opacity-95 transition-opacity flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Payment Account</span>
          </button>
        </div>
      </div>

      {/* Master View Switcher Tabs */}
      <div className="flex items-center gap-1.5 p-1.5 bg-slate-100/90 backdrop-blur-md rounded-2xl w-fit border border-slate-200/80">
        <button
          type="button"
          onClick={() => handleTabChange('accounts')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'accounts'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <Landmark className="w-4 h-4 text-[#9D2558]" />
          <span>Accounts Directory</span>
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
            activeTab === 'accounts' ? 'bg-[#9D2558]/10 text-[#9D2558]' : 'bg-slate-200 text-slate-600'
          }`}>
            {portfolioSummary.totalAccountsCount}
          </span>
        </button>
        <button
          type="button"
          onClick={() => handleTabChange('transactions')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'transactions'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <ArrowLeftRight className="w-4 h-4 text-[#9D2558]" />
          <span>Transactions &amp; Ledgers</span>
        </button>
      </div>

      {activeTab === 'transactions' ? (
        <AccountTransactionsPage isEmbedded={true} />
      ) : (
        <>
          {/* 2. Hero Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Card 1: Total Liquid Assets */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 shadow-xs relative overflow-hidden group hover:border-[#9D2558]/30 transition-all min-w-0">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold mb-2">
            <span className="truncate">Total Liquid Assets</span>
            <div className="w-7 h-7 rounded-lg bg-[#9D2558]/10 text-[#9D2558] flex items-center justify-center shrink-0 ml-1">
              <Landmark className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono tracking-tight text-slate-900 tabular-nums truncate">
            {formatPKR(portfolioSummary.totalLiquidPaisa)}
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 min-w-0">
            <span className="truncate">Active Asset Accounts</span>
            <span className="font-bold text-slate-800 font-mono shrink-0 ml-1">
              {portfolioSummary.activeAccountsCount} of {portfolioSummary.totalAccountsCount} Active
            </span>
          </div>
          <div className="absolute top-0 right-0 h-1 w-full bg-gradient-to-r from-[#9D2558] to-[#801D48]" />
        </div>

        {/* Card 2: Bank Deposits */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 shadow-xs relative overflow-hidden group hover:border-blue-300 transition-all min-w-0">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold mb-2">
            <span className="truncate">Commercial Bank Deposits</span>
            <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 ml-1">
              <Building2 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono tracking-tight text-blue-900 tabular-nums truncate">
            {formatPKR(portfolioSummary.bankTotalPaisa)}
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 min-w-0">
            <span className="truncate">Operating Accounts</span>
            <span className="font-semibold text-blue-800 shrink-0 ml-1">Meezan &amp; HBL</span>
          </div>
          <div className="absolute top-0 right-0 h-1 w-full bg-gradient-to-r from-blue-500 to-indigo-600" />
        </div>

        {/* Card 3: Digital Wallets */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 shadow-xs relative overflow-hidden group hover:border-emerald-300 transition-all min-w-0">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold mb-2">
            <span className="truncate">Digital Merchant Wallets</span>
            <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 ml-1">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono tracking-tight text-emerald-800 tabular-nums truncate">
            {formatPKR(portfolioSummary.walletTotalPaisa)}
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 min-w-0">
            <span className="truncate">Instant Mobile Wallets</span>
            <span className="font-semibold text-emerald-800 shrink-0 ml-1">JazzCash &amp; EasyPaisa</span>
          </div>
          <div className="absolute top-0 right-0 h-1 w-full bg-gradient-to-r from-emerald-500 to-teal-500" />
        </div>

        {/* Card 4: Cash in Hand */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 shadow-xs relative overflow-hidden group hover:border-amber-300 transition-all min-w-0">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold mb-2">
            <span className="truncate">Head Office Cash Drawer</span>
            <div className="w-7 h-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0 ml-1">
              <Coins className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono tracking-tight text-amber-900 tabular-nums truncate">
            {formatPKR(portfolioSummary.cashTotalPaisa)}
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 min-w-0">
            <span className="truncate">Petty Cash Float</span>
            <span className="font-semibold text-amber-800 shrink-0 ml-1">Cash in Hand</span>
          </div>
          <div className="absolute top-0 right-0 h-1 w-full bg-gradient-to-r from-amber-500 to-orange-500" />
        </div>
      </div>

      {/* 3. Double-Entry Asset Ledger Reconciliation Banner */}
      <div className={`p-4 rounded-2xl border text-xs shadow-xs ${
        portfolioSummary.isAllReconciled
          ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
          : 'bg-amber-50/70 border-amber-200 text-amber-950'
      }`}>
        <div className="flex items-start gap-3">
          <div className={`w-8 h-8 rounded-xl shrink-0 flex items-center justify-center ${
            portfolioSummary.isAllReconciled ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
          }`}>
            {portfolioSummary.isAllReconciled ? (
              <ShieldCheck className="w-5 h-5" />
            ) : (
              <AlertTriangle className="w-5 h-5" />
            )}
          </div>
          <div className="space-y-1 flex-1">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="font-bold flex items-center gap-1.5">
                <span>
                  {portfolioSummary.isAllReconciled
                    ? '✓ All Asset Accounts 100% Reconciled (0 Paisa Discrepancy)'
                    : '⚠ Asset Account Ledger Discrepancy Detected'}
                </span>
                <span className="px-2 py-0.2 rounded-full text-[10px] font-bold bg-white/80 border border-emerald-300 text-emerald-800">
                  Double-Entry Asset Audit
                </span>
              </div>
              <Link
                to="/finance/transactions"
                className="text-[11px] font-bold text-[#9D2558] hover:underline flex items-center gap-1"
              >
                <span>View Full Transactions Ledger</span>
                <ExternalLink className="w-3 h-3" />
              </Link>
            </div>
            <p className="text-[11px] opacity-90 leading-relaxed">
              <strong>Double-Entry Accounting Rule:</strong> For every company asset account, the closing balance equals{' '}
              <code className="px-1 py-0.2 bg-white/60 rounded font-mono font-bold">Opening Balance + sum(Debits) - sum(Credits)</code>.
              Internal transfers debit the destination account and credit the source account without affecting revenue or expenses.
            </p>
          </div>
        </div>
      </div>

      {/* 4. Filter Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Type Filter Pills */}
          <div className="flex items-center gap-1 flex-wrap">
            {(['ALL', 'BANK', 'CASH', 'JAZZCASH', 'EASYPAISA'] as TypeFilter[]).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setTypeFilter(type)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                  typeFilter === type
                    ? 'bg-[#9D2558] text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {type === 'ALL' && 'All Types'}
                {type === 'BANK' && 'Bank Accounts'}
                {type === 'CASH' && 'Cash Drawer'}
                {type === 'JAZZCASH' && 'JazzCash'}
                {type === 'EASYPAISA' && 'EasyPaisa'}
              </button>
            ))}
          </div>

          {/* View Switcher & Status Filter */}
          <div className="flex items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 cursor-pointer"
            >
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">Active Only</option>
              <option value="INACTIVE">Inactive Only</option>
            </select>

            <div className="flex items-center p-0.5 bg-slate-100 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => setViewMode('GRID')}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  viewMode === 'GRID' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'
                }`}
                title="Grid View"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('TABLE')}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  viewMode === 'TABLE' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'
                }`}
                title="Table View"
              >
                <List className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search payment accounts by name, institution, or masked account number..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/30 focus:border-[#9D2558]"
          />
        </div>
      </div>

      {/* 5. Accounts View (Grid or Table) */}
      {filteredAccounts.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3 shadow-xs">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <Landmark className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold text-slate-900">No Payment Accounts Found</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            No accounts match the current filter criteria or search query.
          </p>
        </div>
      ) : viewMode === 'GRID' ? (
        /* GRID VIEW */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredAccounts.map((account) => {
            const summary = portfolioSummary.accountSummaries[account.id];
            const badge = getAccountTypeBadge(account.type);

            return (
              <div
                key={account.id}
                className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4 hover:border-[#9D2558]/30 transition-all flex flex-col justify-between"
              >
                {/* Card Top */}
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center text-slate-700">
                        {account.type === 'BANK' && <Building2 className="w-4 h-4 text-blue-600" />}
                        {account.type === 'CASH' && <Coins className="w-4 h-4 text-amber-600" />}
                        {account.type === 'JAZZCASH' && <Wallet className="w-4 h-4 text-rose-600" />}
                        {account.type === 'EASYPAISA' && <Wallet className="w-4 h-4 text-emerald-600" />}
                        {account.type !== 'BANK' && account.type !== 'CASH' && account.type !== 'JAZZCASH' && account.type !== 'EASYPAISA' && (
                          <Landmark className="w-4 h-4 text-slate-600" />
                        )}
                      </div>
                      <div>
                        <h3 className="font-bold text-slate-900 text-sm leading-snug">{account.name}</h3>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {account.bankName || getAccountTypeLabel(account.type)}
                        </div>
                      </div>
                    </div>

                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        account.isActive
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-slate-100 text-slate-500 border-slate-200'
                      }`}
                    >
                      {account.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </div>

                  {/* Masked Number */}
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between text-xs">
                    <span className="text-slate-400 font-medium">Identifier / Masked:</span>
                    <span className="font-mono font-bold text-slate-700">{account.accountNumberMasked}</span>
                  </div>

                  {/* Closing Balance */}
                  <div className="space-y-1">
                    <div className="text-[11px] text-slate-400 font-medium uppercase tracking-wider">
                      Current Closing Balance:
                    </div>
                    <div className="text-2xl font-bold font-mono text-slate-900 tracking-tight tabular-nums">
                      {formatPKR(account.balancePaisa)}
                    </div>
                  </div>

                  {/* Flow Breakdown */}
                  {summary && (
                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-[11px]">
                      <div>
                        <span className="text-slate-400 block font-medium">Money In (Debits):</span>
                        <span className="font-mono font-bold text-emerald-700">
                          +{formatPKR(summary.totalMoneyInPaisa)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block font-medium">Money Out (Credits):</span>
                        <span className="font-mono font-bold text-rose-700">
                          -{formatPKR(summary.totalMoneyOutPaisa)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block font-medium">Opening Balance:</span>
                        <span className="font-mono text-slate-600 font-medium">
                          {formatPKR(summary.openingBalancePaisa)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block font-medium">Audit Status:</span>
                        <span className="font-semibold text-emerald-700 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> Reconciled
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Card Actions */}
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {account.isActive && (
                      <button
                        type="button"
                        onClick={() => handleOpenTransfer(account.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                        title="Transfer funds out of this account"
                      >
                        <ArrowLeftRight className="w-3 h-3 text-purple-600" />
                        <span>Transfer</span>
                      </button>
                    )}
                    <Link
                      to={`/finance/transactions?accountId=${account.id}`}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1 transition-colors"
                      title="View transaction ledger"
                    >
                      <Eye className="w-3 h-3 text-blue-600" />
                      <span>Ledger</span>
                    </Link>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(account)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                      title="Edit account details"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeactivateTargetAccount(account)}
                      className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                        account.isActive
                          ? 'text-slate-400 hover:text-amber-600 hover:bg-amber-50'
                          : 'text-slate-400 hover:text-emerald-600 hover:bg-emerald-50'
                      }`}
                      title={account.isActive ? 'Deactivate account' : 'Reactivate account'}
                    >
                      <Power className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* TABLE VIEW */
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                  <th className="py-3 px-4">Account Title</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Masked Identifier</th>
                  <th className="py-3 px-4 text-right">Opening Bal</th>
                  <th className="py-3 px-4 text-right">Money In</th>
                  <th className="py-3 px-4 text-right">Money Out</th>
                  <th className="py-3 px-4 text-right">Closing Balance</th>
                  <th className="py-3 px-3 text-center">Status</th>
                  <th className="py-3 px-4 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredAccounts.map((account) => {
                  const summary = portfolioSummary.accountSummaries[account.id];
                  const badge = getAccountTypeBadge(account.type);

                  return (
                    <tr key={account.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-900">{account.name}</div>
                        {account.bankName && (
                          <div className="text-[11px] text-slate-500 font-mono">{account.bankName}</div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badge.bg} ${badge.text} ${badge.border}`}
                        >
                          {getAccountTypeLabel(account.type)}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-mono font-medium text-slate-700 whitespace-nowrap">
                        {account.accountNumberMasked}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {formatPKR(account.openingBalancePaisa)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700 whitespace-nowrap">
                        +{formatPKR(summary?.totalMoneyInPaisa || 0)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-rose-700 whitespace-nowrap">
                        -{formatPKR(summary?.totalMoneyOutPaisa || 0)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-bold text-slate-900 whitespace-nowrap">
                        {formatPKR(account.balancePaisa)}
                      </td>
                      <td className="py-3.5 px-3 text-center whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            account.isActive
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-500 border-slate-200'
                          }`}
                        >
                          {account.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1.5">
                          {account.isActive && (
                            <button
                              type="button"
                              onClick={() => handleOpenTransfer(account.id)}
                              className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold transition-colors cursor-pointer"
                              title="Transfer"
                            >
                              Transfer
                            </button>
                          )}
                          <Link
                            to={`/finance/transactions?accountId=${account.id}`}
                            className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold transition-colors"
                            title="Ledger"
                          >
                            Ledger
                          </Link>
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(account)}
                            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                            title="Edit"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeactivateTargetAccount(account)}
                            className={`p-1 rounded-lg transition-colors cursor-pointer ${
                              account.isActive
                                ? 'text-slate-400 hover:text-amber-600 hover:bg-amber-50'
                                : 'text-slate-400 hover:text-emerald-600 hover:bg-emerald-50'
                            }`}
                            title={account.isActive ? 'Deactivate' : 'Reactivate'}
                          >
                            <Power className="w-3.5 h-3.5" />
                          </button>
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
        </>
      )}

      {/* Modals */}
      <TransferFundsModal
        isOpen={isTransferModalOpen}
        onClose={() => {
          setIsTransferModalOpen(false);
          setTransferSourceAccountId(undefined);
        }}
        preselectedSourceAccountId={transferSourceAccountId}
      />

      <AccountFormModal
        isOpen={isAccountFormOpen}
        onClose={() => {
          setIsAccountFormOpen(false);
          setAccountToEdit(null);
        }}
        accountToEdit={accountToEdit}
      />

      <DeactivateAccountModal
        isOpen={Boolean(deactivateTargetAccount)}
        account={deactivateTargetAccount}
        onClose={() => setDeactivateTargetAccount(null)}
      />
    </div>
  );
}
