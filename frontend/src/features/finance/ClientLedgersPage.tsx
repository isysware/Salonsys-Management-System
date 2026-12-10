/**
 * SalonSys SaaS Platform Portal — Client Ledgers & Khata Page
 * 
 * Replaces route placeholder at /finance/client-ledgers:
 * - Double-entry client statements for every salon tenant in the SaaS portfolio
 * - Separate sub-ledgers: Accounts Receivable vs Unapplied Customer Advance Khata (never silently netted)
 * - Chronological Debit/Credit transaction log with running balance calculation
 * - Audit actor attribution, source account tracking, and 0 paisa reconciliation check
 * - Date filters (All, This Month, Last 30, Last 90, Custom) and sub-ledger tabs
 * - Seamless integration with Printable Statement, Invoice Drawer, Receive Payment, and Credit Note modals
 */

import React, { useState, useMemo } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import {
  BookOpen,
  Search,
  Filter,
  Calendar,
  Printer,
  CreditCard,
  Building2,
  ExternalLink,
  FileText,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  RotateCcw,
  Receipt,
  Wallet,
  ChevronRight,
  Info,
  Sparkles,
  ShieldCheck,
  Scale,
  ArrowDownLeft,
  ArrowUpRight,
  Layers,
  ArrowUpDown,
  Download,
  DollarSign,
  UserCheck,
} from 'lucide-react';
import { usePlatformStore } from '../../store/PlatformStore';
import { khataApi } from '../../api/finance';
import {
  calculateClientLedger,
  reconcileAllClientLedgers,
  ClientLedgerEntry,
  ClientLedgerSummary,
  LedgerCategory,
} from '../../domain/calculations/clientLedger';
import { formatPKR, subtractPaisa, addPaisa } from '../../domain/calculations/money';
import { formatDisplayDate, parseISODate, formatISODate, addDays } from '../../domain/calculations/dates';
import { selectEffectiveCompanyProfile } from '../../domain/selectors';
import { Invoice, Payment, Tenant } from '../../domain/types';
import { PrintClientStatementModal } from './components/PrintClientStatementModal';
import { InvoiceDetailDrawer } from '../billing/components/InvoiceDetailDrawer';
import { ReceivePaymentModal } from '../billing/components/ReceivePaymentModal';
import { ApplyCreditNoteModal } from '../billing/components/ApplyCreditNoteModal';

type DatePreset = 'ALL' | 'THIS_MONTH' | 'LAST_30' | 'LAST_90' | 'CUSTOM';
type SubLedgerFilter = 'ALL' | 'RECEIVABLE' | 'ADVANCE';
type SortOrder = 'desc' | 'asc';

export function ClientLedgersPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { state } = usePlatformStore();
  const currentDate = state.simulationSettings?.currentDate || '2026-11-02';

  // 1. Tenant Selection (from URL param ?tenantId=... or default to first tenant)
  const tenants = state.tenants || [];
  const selectedTenantId = searchParams.get('tenantId') || tenants[0]?.id || 'tnt-basic-01';
  const selectedTenant = tenants.find((t) => t.id === selectedTenantId) || tenants[0] || null;

  const handleSelectTenant = (tenantId: string) => {
    setSearchParams({ tenantId });
  };

  // 2. Filters & View State
  const [subLedgerFilter, setSubLedgerFilter] = useState<SubLedgerFilter>('ALL');
  const [datePreset, setDatePreset] = useState<DatePreset>('ALL');
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');

  // 3. Modals & Drawers State
  const [isPrintModalOpen, setIsPrintModalOpen] = useState<boolean>(false);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [isReceivePaymentOpen, setIsReceivePaymentOpen] = useState<boolean>(false);
  const [creditNotePreselectedInvoice, setCreditNotePreselectedInvoice] = useState<Invoice | null>(null);

  // 4. Compute Date Range based on Preset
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

  // 5. Calculate Client Ledger
  const ledgerSummary: ClientLedgerSummary = useMemo(() => {
    if (!selectedTenantId) {
      return {
        tenantId: '',
        tenantName: 'No Tenant Selected',
        slug: '',
        planCode: 'BASIC',
        openingBalancePaisa: 0,
        totalInvoicedPaisa: 0,
        totalReceiptsPaisa: 0,
        totalCreditNotesPaisa: 0,
        totalReversalsPaisa: 0,
        totalRefundsPaisa: 0,
        closingReceivablesPaisa: 0,
        unappliedAdvancePaisa: 0,
        netPositionPaisa: 0,
        entries: [],
        receivableEntries: [],
        advanceEntries: [],
        reconciliation: {
          isReconciled: true,
          actualReceivablesPaisa: 0,
          expectedReceivablesPaisa: 0,
          receivablesDiscrepancyPaisa: 0,
          actualAdvancePaisa: 0,
          expectedAdvancePaisa: 0,
          advanceDiscrepancyPaisa: 0,
          reconciliationNotes: [],
        },
      };
    }

    return calculateClientLedger(state, selectedTenantId, {
      startDate: computedStartDate,
      endDate: computedEndDate,
      category: subLedgerFilter,
    });
  }, [state, selectedTenantId, computedStartDate, computedEndDate, subLedgerFilter]);

  // 6. Portfolio Reconciliation Audit
  const portfolioReconciliation = useMemo(() => {
    return reconcileAllClientLedgers(state);
  }, [state]);

  // 7. Filter & Sort Ledger Entries for UI Display
  const displayedEntries = useMemo(() => {
    let entries = [...ledgerSummary.entries];

    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase().trim();
      entries = entries.filter(
        (e) =>
          e.referenceNumber.toLowerCase().includes(term) ||
          e.description.toLowerCase().includes(term) ||
          e.actor.toLowerCase().includes(term) ||
          (e.sourceAccountName && e.sourceAccountName.toLowerCase().includes(term))
      );
    }

    // Sort order
    if (sortOrder === 'desc') {
      entries.sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
    } else {
      entries.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
    }

    return entries;
  }, [ledgerSummary.entries, searchTerm, sortOrder]);

  // Helper to open invoice drawer by invoiceId or reference
  const handleOpenInvoice = (invoiceId?: string) => {
    if (!invoiceId) return;
    const inv = state.invoices.find((i) => i.id === invoiceId);
    if (inv) {
      setSelectedInvoice(inv);
    }
  };

  // Helper to trigger credit note for an outstanding invoice of selected tenant
  const handleInitiateCreditNote = () => {
    const candidate = state.invoices.find(
      (inv) => inv.tenantId === selectedTenantId && inv.outstandingPaisa > 0 && inv.status !== 'VOIDED'
    );
    if (candidate) {
      setCreditNotePreselectedInvoice(candidate);
    } else {
      // Pick any non-voided invoice
      const anyInv = state.invoices.find((inv) => inv.tenantId === selectedTenantId && inv.status !== 'VOIDED');
      if (anyInv) {
        setCreditNotePreselectedInvoice(anyInv);
      }
    }
  };

  const primaryBranch = selectedTenant?.branches?.find((b) => b.isPrimary) || selectedTenant?.branches?.[0];

  return (
    <div className="w-full min-w-0 space-y-6 pb-12">
      {/* 1. Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 min-w-0">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#9D2558] to-[#801D48] text-white flex items-center justify-center shadow-sm shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight truncate">Client Ledgers & Khata</h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#9D2558]/10 text-[#9D2558] border border-[#9D2558]/20 shrink-0">
              Batch 8A
            </span>
          </div>
          <p className="text-xs text-slate-500 truncate">
            Double-entry client statements, chronological debit/credit running balances, and segregated advance deposits.
          </p>
        </div>

        {/* Global Actions */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => setIsPrintModalOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Printer className="w-4 h-4 text-slate-500" />
            <span>Print Statement</span>
          </button>
          <button
            type="button"
            onClick={handleInitiateCreditNote}
            className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Scale className="w-4 h-4 text-purple-600" />
            <span>Apply Credit Note</span>
          </button>
          <button
            type="button"
            onClick={() => setIsReceivePaymentOpen(true)}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#9D2558] to-[#801D48] text-white text-xs font-bold shadow-sm hover:opacity-95 transition-opacity flex items-center gap-1.5 cursor-pointer"
          >
            <CreditCard className="w-4 h-4" />
            <span>Receive Payment</span>
          </button>
        </div>
      </div>

      {/* 2. Client Selection & Quick Profile Toolbar */}
      <div className="p-4 rounded-2xl bg-white/80 backdrop-blur-xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3 flex-wrap">
          <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5 whitespace-nowrap">
            <Building2 className="w-4 h-4 text-[#9D2558]" />
            <span>Select Salon Client:</span>
          </label>
          <div className="relative min-w-[260px] md:min-w-[320px]">
            <select
              value={selectedTenantId}
              onChange={(e) => handleSelectTenant(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/30 focus:border-[#9D2558] cursor-pointer"
            >
              {tenants.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.slug}) — Plan: {t.contractPlanCode}
                </option>
              ))}
            </select>
          </div>

          {selectedTenant && (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono font-medium text-[11px]">
                {selectedTenant.contractPlanCode}
              </span>
              <span>•</span>
              <span>{primaryBranch?.city || 'Karachi'}</span>
              <span>•</span>
              <span className="font-mono text-[11px]">{selectedTenant.owner?.phone}</span>
            </div>
          )}
        </div>

        {selectedTenant && (
          <div className="flex items-center gap-2">
            <Link
              to={`/tenants/${selectedTenant.id}`}
              className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium flex items-center gap-1 transition-colors"
            >
              <span>Profile</span>
              <ExternalLink className="w-3 h-3 text-slate-400" />
            </Link>
            <Link
              to={`/billing/invoices?search=${encodeURIComponent(selectedTenant.name)}`}
              className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium flex items-center gap-1 transition-colors"
            >
              <span>Invoices</span>
              <ExternalLink className="w-3 h-3 text-slate-400" />
            </Link>
            <Link
              to={`/billing/receivables?search=${encodeURIComponent(selectedTenant.name)}`}
              className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium flex items-center gap-1 transition-colors"
            >
              <span>Receivables</span>
              <ExternalLink className="w-3 h-3 text-slate-400" />
            </Link>
          </div>
        )}
      </div>

      {/* 3. Hero Financial Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Card 1: Accounts Receivable Due */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 shadow-xs relative overflow-hidden group hover:border-[#9D2558]/30 transition-all min-w-0">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold mb-2">
            <span className="truncate">Accounts Receivable Due</span>
            <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ml-1 ${
              ledgerSummary.closingReceivablesPaisa > 0 ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-600'
            }`}>
              <Receipt className="w-4 h-4" />
            </div>
          </div>
          <div className={`text-xl sm:text-2xl font-bold font-sans tracking-tight tabular-nums truncate ${
            ledgerSummary.closingReceivablesPaisa > 0 ? 'text-rose-700' : 'text-emerald-700'
          }`}>
            {formatPKR(ledgerSummary.closingReceivablesPaisa)}
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 min-w-0">
            <span className="truncate">Open Invoices Debt</span>
            <span className="font-medium text-slate-700 truncate shrink-0 ml-1">
              Total Invoiced: {formatPKR(ledgerSummary.totalInvoicedPaisa)}
            </span>
          </div>
          <div className="absolute top-0 right-0 h-1 w-full bg-gradient-to-r from-rose-500 to-rose-600" />
        </div>

        {/* Card 2: Unapplied Customer Advance (Khata) */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-teal-200 bg-teal-50/15 shadow-xs relative overflow-hidden group hover:border-teal-400 transition-all min-w-0">
          <div className="flex items-center justify-between text-teal-800 text-xs font-semibold mb-2">
            <div className="flex items-center gap-1 min-w-0">
              <span className="truncate">Customer Advance (Khata)</span>
              <span className="px-1.5 py-0.2 rounded text-[10px] bg-teal-100 text-teal-800 font-bold shrink-0">Unnetted</span>
            </div>
            <div className="w-7 h-7 rounded-lg bg-teal-100 text-teal-700 flex items-center justify-center shrink-0 ml-1">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl sm:text-2xl font-bold font-sans tracking-tight text-teal-900 tabular-nums truncate">
            {formatPKR(ledgerSummary.unappliedAdvancePaisa)}
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-teal-700 min-w-0">
            <span className="truncate">Customer Liability Held</span>
            <span className="font-semibold text-teal-900 shrink-0 ml-1">Held on Deposit</span>
          </div>
          <div className="absolute top-0 right-0 h-1 w-full bg-gradient-to-r from-teal-500 to-emerald-600" />
        </div>

        {/* Card 3: Cleared Collections */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 shadow-xs relative overflow-hidden group hover:border-emerald-300 transition-all min-w-0">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold mb-2">
            <span className="truncate">Cleared Collections</span>
            <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 ml-1">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl sm:text-2xl font-bold font-sans tracking-tight text-emerald-700 tabular-nums truncate">
            {formatPKR(ledgerSummary.totalReceiptsPaisa)}
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 min-w-0">
            <span className="truncate">Net Lifetime Receipts</span>
            <span className="font-medium text-emerald-700 shrink-0 ml-1">Verified Cleared</span>
          </div>
          <div className="absolute top-0 right-0 h-1 w-full bg-gradient-to-r from-emerald-500 to-teal-500" />
        </div>

        {/* Card 4: Credit Notes & Adjustments */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 shadow-xs relative overflow-hidden group hover:border-purple-300 transition-all min-w-0">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold mb-2">
            <span className="truncate">Credit Notes Applied</span>
            <div className="w-7 h-7 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center shrink-0 ml-1">
              <Scale className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl sm:text-2xl font-bold font-sans tracking-tight text-purple-700 tabular-nums truncate">
            {formatPKR(ledgerSummary.totalCreditNotesPaisa)}
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 min-w-0">
            <span className="truncate">Concessions &amp; Waivers</span>
            <span className="font-medium text-purple-700 shrink-0 ml-1">Non-Cash Credits</span>
          </div>
          <div className="absolute top-0 right-0 h-1 w-full bg-gradient-to-r from-purple-500 to-indigo-500" />
        </div>
      </div>

      {/* 4. Strict Accounting Constitution & Reconciliation Banner */}
      <div className={`p-4 rounded-2xl border text-xs shadow-xs ${
        ledgerSummary.reconciliation.isReconciled
          ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
          : 'bg-amber-50/70 border-amber-200 text-amber-950'
      }`}>
        <div className="flex items-start gap-3">
          <div className={`w-8 h-8 rounded-xl shrink-0 flex items-center justify-center ${
            ledgerSummary.reconciliation.isReconciled ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
          }`}>
            {ledgerSummary.reconciliation.isReconciled ? (
              <ShieldCheck className="w-5 h-5" />
            ) : (
              <AlertTriangle className="w-5 h-5" />
            )}
          </div>
          <div className="space-y-1 flex-1">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="font-bold flex items-center gap-1.5">
                <span>
                  {ledgerSummary.reconciliation.isReconciled
                    ? '✓ Khata Sub-Ledgers Fully Reconciled (0 Paisa Discrepancy)'
                    : '⚠ Discrepancy Detected in Client Ledger Calculations'}
                </span>
                <span className="px-2 py-0.2 rounded-full text-[10px] font-bold bg-white/80 border border-emerald-300 text-emerald-800">
                  SaaS Rule Compliance
                </span>
              </div>
              <div className="text-[11px] text-slate-500 font-mono">
                Portfolio Balance: {formatPKR(portfolioReconciliation.totalReceivablesPaisa)} Dues | {formatPKR(portfolioReconciliation.totalAdvancesPaisa)} Advance Liabilities
              </div>
            </div>
            <p className="text-[11px] opacity-90 leading-relaxed">
              <strong>Strict SaaS Accounting Rule:</strong> Accounts Receivable ({formatPKR(ledgerSummary.closingReceivablesPaisa)}) and Customer Advance Khata ({formatPKR(ledgerSummary.unappliedAdvancePaisa)}) are maintained as independent sub-ledgers and <strong>never silently netted</strong>. Prepayments remain a balance sheet customer liability until allocated by authorized action.
            </p>
          </div>
        </div>
      </div>

      {/* 5. Sub-Ledger Tabs, Search & Date Presets */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Sub-Ledger Category Tabs */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit">
            <button
              type="button"
              onClick={() => setSubLedgerFilter('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                subLedgerFilter === 'ALL'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>Combined Khata</span>
              <span className="ml-1.5 text-[10px] px-1.5 py-0.2 rounded-full bg-slate-200/70 font-mono font-normal">
                {ledgerSummary.entries.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setSubLedgerFilter('RECEIVABLE')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                subLedgerFilter === 'RECEIVABLE'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>Accounts Receivable</span>
              <span className="ml-1.5 text-[10px] px-1.5 py-0.2 rounded-full bg-rose-100 text-rose-800 font-mono font-normal">
                {ledgerSummary.receivableEntries.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setSubLedgerFilter('ADVANCE')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                subLedgerFilter === 'ADVANCE'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>Customer Advance Khata</span>
              <span className="ml-1.5 text-[10px] px-1.5 py-0.2 rounded-full bg-teal-100 text-teal-800 font-mono font-normal">
                {ledgerSummary.advanceEntries.length}
              </span>
            </button>
          </div>

          {/* Date Presets */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-xs font-semibold text-slate-500 mr-1 flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" />
              <span>Range:</span>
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
                {preset === 'ALL' && 'All Time'}
                {preset === 'THIS_MONTH' && 'This Month'}
                {preset === 'LAST_30' && 'Last 30 Days'}
                {preset === 'LAST_90' && 'Last 90 Days'}
                {preset === 'CUSTOM' && 'Custom Range'}
              </button>
            ))}
          </div>
        </div>

        {/* Custom Date Inputs if CUSTOM is chosen */}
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

        {/* Search & Sort Controls */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search reference #, description, authorized actor..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/30 focus:border-[#9D2558]"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSortOrder(sortOrder === 'desc' ? 'asc' : 'desc')}
              className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
              <span>{sortOrder === 'desc' ? 'Newest First' : 'Oldest First'}</span>
            </button>
            <div className="text-xs text-slate-500 font-mono">
              Showing <strong className="text-slate-900 font-bold">{displayedEntries.length}</strong> entries
            </div>
          </div>
        </div>
      </div>

      {/* 6. Chronological Transaction Ledger Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {displayedEntries.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
              <FileText className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-slate-900">No Transactions Found</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              There are no transactions matching the current filters or search query for {selectedTenant?.name}.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Reference #</th>
                  <th className="py-3 px-4">Particulars / Description</th>
                  <th className="py-3 px-3">Sub-Ledger</th>
                  <th className="py-3 px-3">Authorized Actor</th>
                  <th className="py-3 px-4 text-right">Debit (+)</th>
                  <th className="py-3 px-4 text-right">Credit (-)</th>
                  <th className="py-3 px-4 text-right">Running Balance</th>
                  <th className="py-3 px-3 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {displayedEntries.map((entry) => {
                  const isDebit = entry.debitPaisa > 0;
                  const isCredit = entry.creditPaisa > 0;

                  return (
                    <tr
                      key={entry.id}
                      className="hover:bg-slate-50/70 transition-colors group"
                    >
                      {/* Date */}
                      <td className="py-3.5 px-4 whitespace-nowrap font-mono text-[11px] text-slate-600">
                        {formatDisplayDate(entry.date)}
                      </td>

                      {/* Reference # */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          {entry.referenceType === 'INVOICE' && (
                            <Receipt className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                          )}
                          {entry.referenceType === 'PAYMENT' && (
                            <CreditCard className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                          )}
                          {entry.referenceType === 'CREDIT_NOTE' && (
                            <Scale className="w-3.5 h-3.5 text-purple-500 shrink-0" />
                          )}
                          {entry.referenceType === 'REFUND' && (
                            <RotateCcw className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                          )}
                          {entry.referenceType === 'ADVANCE' && (
                            <Wallet className="w-3.5 h-3.5 text-teal-500 shrink-0" />
                          )}

                          {entry.invoiceId ? (
                            <button
                              type="button"
                              onClick={() => handleOpenInvoice(entry.invoiceId)}
                              className="font-mono font-bold text-blue-600 hover:text-blue-800 hover:underline cursor-pointer"
                            >
                              {entry.referenceNumber}
                            </button>
                          ) : (
                            <span className="font-mono font-bold text-slate-800">
                              {entry.referenceNumber}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Particulars / Description */}
                      <td className="py-3.5 px-4 max-w-xs md:max-w-md">
                        <div className="font-medium text-slate-900 leading-snug">
                          {entry.description}
                        </div>
                        <div className="flex items-center gap-2 mt-1 flex-wrap">
                          {entry.statusBadge && (
                            <span
                              className={`px-1.5 py-0.2 rounded text-[10px] font-semibold border ${entry.statusBadge.bg} ${entry.statusBadge.text} ${entry.statusBadge.border}`}
                            >
                              {entry.statusBadge.label}
                            </span>
                          )}
                          {entry.method && (
                            <span className="text-[10px] text-slate-500 font-mono">
                              via {entry.method.replace(/_/g, ' ')}
                            </span>
                          )}
                          {entry.sourceAccountName && (
                            <span className="text-[10px] text-slate-400 font-mono">
                              ({entry.sourceAccountName})
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Sub-Ledger */}
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            entry.category === 'RECEIVABLE'
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-teal-50 text-teal-700 border-teal-200'
                          }`}
                        >
                          {entry.category === 'RECEIVABLE' ? 'Receivable' : 'Advance Khata'}
                        </span>
                      </td>

                      {/* Authorized Actor */}
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-1 text-[11px] text-slate-600 font-mono">
                          <UserCheck className="w-3 h-3 text-slate-400" />
                          <span>{entry.actor}</span>
                        </div>
                      </td>

                      {/* Debit (+) */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap tabular-nums font-semibold">
                        {isDebit ? (
                          <span className="text-rose-700 font-bold">
                            +{formatPKR(entry.debitPaisa)}
                          </span>
                        ) : (
                          <span className="text-slate-300 font-normal">-</span>
                        )}
                      </td>

                      {/* Credit (-) */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap tabular-nums font-semibold">
                        {isCredit ? (
                          <span className="text-emerald-700 font-bold">
                            -{formatPKR(entry.creditPaisa)}
                          </span>
                        ) : (
                          <span className="text-slate-300 font-normal">-</span>
                        )}
                      </td>

                      {/* Running Balance */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap tabular-nums font-bold">
                        <span
                          className={
                            entry.runningBalancePaisa > 0
                              ? 'text-slate-900'
                              : entry.runningBalancePaisa < 0
                              ? 'text-teal-700'
                              : 'text-slate-400'
                          }
                        >
                          {formatPKR(entry.runningBalancePaisa)}
                        </span>
                        <span className="ml-1 text-[10px] font-normal text-slate-400">
                          {entry.category === 'RECEIVABLE'
                            ? (entry.runningBalancePaisa > 0 ? 'DR' : 'NIL')
                            : (entry.runningBalancePaisa > 0 ? 'CR' : 'NIL')}
                        </span>
                      </td>

                      {/* Action */}
                      <td className="py-3.5 px-3 text-center whitespace-nowrap">
                        {entry.invoiceId ? (
                          <button
                            type="button"
                            onClick={() => handleOpenInvoice(entry.invoiceId)}
                            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold transition-colors cursor-pointer"
                          >
                            View
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 7. Footer Note on Audit Trail */}
      <div className="flex items-center justify-between text-xs text-slate-400 px-2 flex-wrap gap-2">
        <div className="flex items-center gap-1.5">
          <Info className="w-3.5 h-3.5 text-slate-400" />
          <span>All transactions are permanently recorded in chronological sequence with strict audit actor attribution.</span>
        </div>
        <div>
          <span>Simulation Reference Date: <strong className="text-slate-600 font-mono">{formatDisplayDate(currentDate)}</strong></span>
        </div>
      </div>

      {/* =========================================================================
          MODALS & DRAWERS
         ========================================================================= */}

      {/* A. Printable Statement Modal */}
      <PrintClientStatementModal
        summary={ledgerSummary}
        tenant={selectedTenant}
        accounts={state.accounts || []}
        simulationDate={currentDate}
        isOpen={isPrintModalOpen}
        companyProfile={selectEffectiveCompanyProfile(state)}
        onClose={() => setIsPrintModalOpen(false)}
      />

      {/* B. Invoice Detail Drawer */}
      <InvoiceDetailDrawer
        invoice={selectedInvoice}
        isOpen={Boolean(selectedInvoice)}
        onClose={() => setSelectedInvoice(null)}
        onReceivePayment={(inv) => {
          setSelectedInvoice(null);
          setIsReceivePaymentOpen(true);
        }}
      />

      {/* C. Receive Payment Modal */}
      <ReceivePaymentModal
        isOpen={isReceivePaymentOpen}
        onClose={() => setIsReceivePaymentOpen(false)}
        preselectedTenantId={selectedTenantId}
        onSuccess={() => {
          setIsReceivePaymentOpen(false);
        }}
      />

      {/* D. Apply Credit Note Modal */}
      <ApplyCreditNoteModal
        invoice={creditNotePreselectedInvoice}
        isOpen={Boolean(creditNotePreselectedInvoice)}
        onClose={() => setCreditNotePreselectedInvoice(null)}
        onSuccess={() => {
          setCreditNotePreselectedInvoice(null);
        }}
      />
    </div>
  );
}
