import React, { useState, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  FileSearch,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  XCircle,
  AlertTriangle,
  ArrowUpDown,
  Building2,
  Calendar,
  X,
  RotateCcw,
  Layers,
  Sparkles,
  CreditCard,
  Eye,
  FileText,
  Landmark,
  ShieldCheck,
  ChevronRight,
} from 'lucide-react';
import { usePlatformStore } from '../../store/PlatformStore';
import { paymentProofsApi } from '../../api/finance';
import { PaymentProof, PaymentProofStatus } from '../../domain/types';
import { formatPKR, addPaisa } from '../../domain/calculations/money';
import { formatDisplayDate } from '../../domain/calculations/dates';
import { PaymentProofReviewModal } from './components/PaymentProofReviewModal';

type StatusFilterTab = 'ALL' | PaymentProofStatus;
type SortField = 'submittedAt' | 'claimedAmountPaisa' | 'tenantName' | 'referenceNumber';
type SortDirection = 'asc' | 'desc';

export function PaymentProofsDirectoryPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { state } = usePlatformStore();
  React.useEffect(() => {
    void paymentProofsApi.list().catch(() => {});
  }, []);
  const currentDate = state.simulationSettings?.currentDate || '2026-11-02';

  // Filters state
  const [searchTerm, setSearchTerm] = useState(searchParams.get('search') || '');
  const [statusTab, setStatusTab] = useState<StatusFilterTab>('ALL');
  const [bankFilter, setBankFilter] = useState<string>('ALL');
  const [tenantFilter, setTenantFilter] = useState<string>('ALL');
  const [dateFilter, setDateFilter] = useState<string>('ALL');

  // Sorting state
  const [sortField, setSortField] = useState<SortField>('submittedAt');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');

  // Review Modal state
  const [selectedProof, setSelectedProof] = useState<PaymentProof | null>(null);
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);

  // 1. KPI Calculations
  const allProofs = state.paymentProofs || [];
  const pendingProofs = allProofs.filter((p) => p.status === 'PENDING_VERIFICATION');
  const verifiedProofs = allProofs.filter((p) => p.status === 'VERIFIED');
  const rejectedProofs = allProofs.filter((p) => p.status === 'REJECTED');

  const pendingAmountPaisa = pendingProofs.reduce((sum, p) => addPaisa(sum, p.claimedAmountPaisa), 0);
  const verifiedAmountPaisa = verifiedProofs.reduce((sum, p) => addPaisa(sum, p.claimedAmountPaisa), 0);
  const rejectedAmountPaisa = rejectedProofs.reduce((sum, p) => addPaisa(sum, p.claimedAmountPaisa), 0);

  const decidedCount = verifiedProofs.length + rejectedProofs.length;
  const approvalRatePercent =
    decidedCount > 0 ? Math.round((verifiedProofs.length / decidedCount) * 100) : 100;

  // Extract unique bank names
  const uniqueBanks = useMemo(() => {
    const set = new Set<string>();
    allProofs.forEach((p) => {
      if (p.bankName) set.add(p.bankName);
    });
    return Array.from(set);
  }, [allProofs]);

  // Filtered proofs
  const filteredProofs = useMemo(() => {
    return allProofs.filter((proof) => {
      const tenant = state.tenants.find((t) => t.id === proof.tenantId);
      const tenantName = tenant ? tenant.name.toLowerCase() : '';
      const tenantSlug = tenant ? tenant.slug.toLowerCase() : '';
      const ref = (proof.referenceNumber || '').toLowerCase();
      const bank = (proof.bankName || '').toLowerCase();
      const id = proof.id.toLowerCase();
      const search = searchTerm.trim().toLowerCase();

      // Search match
      if (search) {
        const matches =
          ref.includes(search) ||
          bank.includes(search) ||
          tenantName.includes(search) ||
          tenantSlug.includes(search) ||
          id.includes(search);
        if (!matches) return false;
      }

      // Status tab
      if (statusTab !== 'ALL' && proof.status !== statusTab) {
        return false;
      }

      // Bank filter
      if (bankFilter !== 'ALL' && proof.bankName !== bankFilter) {
        return false;
      }

      // Tenant filter
      if (tenantFilter !== 'ALL' && proof.tenantId !== tenantFilter) {
        return false;
      }

      // Date filter
      if (dateFilter === 'TODAY') {
        if (!proof.submittedAt.startsWith(currentDate)) return false;
      } else if (dateFilter === 'THIS_MONTH') {
        const prefix = currentDate.slice(0, 7);
        if (!proof.submittedAt.startsWith(prefix)) return false;
      }

      return true;
    });
  }, [allProofs, state.tenants, searchTerm, statusTab, bankFilter, tenantFilter, dateFilter, currentDate]);

  // Sorted proofs
  const sortedProofs = useMemo(() => {
    return [...filteredProofs].sort((a, b) => {
      let cmp = 0;
      if (sortField === 'submittedAt') {
        cmp = a.submittedAt.localeCompare(b.submittedAt);
      } else if (sortField === 'claimedAmountPaisa') {
        cmp = a.claimedAmountPaisa - b.claimedAmountPaisa;
      } else if (sortField === 'referenceNumber') {
        cmp = a.referenceNumber.localeCompare(b.referenceNumber);
      } else if (sortField === 'tenantName') {
        const nameA = state.tenants.find((t) => t.id === a.tenantId)?.name || '';
        const nameB = state.tenants.find((t) => t.id === b.tenantId)?.name || '';
        cmp = nameA.localeCompare(nameB);
      }
      return sortDirection === 'asc' ? cmp : -cmp;
    });
  }, [filteredProofs, sortField, sortDirection, state.tenants]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('desc');
    }
  };

  const resetFilters = () => {
    setSearchTerm('');
    setStatusTab('ALL');
    setBankFilter('ALL');
    setTenantFilter('ALL');
    setDateFilter('ALL');
  };

  const isFiltered =
    searchTerm !== '' ||
    statusTab !== 'ALL' ||
    bankFilter !== 'ALL' ||
    tenantFilter !== 'ALL' ||
    dateFilter !== 'ALL';

  return (
    <div className="w-full min-w-0 space-y-6 pb-12">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-400">
            <span>Billing &amp; Collections</span>
            <span>/</span>
            <span className="text-[#9D2558]">Payment Proof Verification Desk</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-1 flex items-center gap-3">
            <span>Payment Proof Verification Desk</span>
            <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-[#9D2558]/10 text-[#9D2558] border border-[#9D2558]/20">
              {pendingProofs.length} Pending
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Split-screen bank transfer slip review, reference reconciliation, and 1-click ledger postings.
          </p>
        </div>
      </div>

      {/* 4 Rose Velvet KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* KPI 1: Pending Queue */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white/80 backdrop-blur-md border border-slate-200/80 shadow-xs relative overflow-hidden min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider truncate">
              Pending Queue
            </span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-xl sm:text-2xl font-bold text-amber-900 tracking-tight font-mono tabular-nums truncate">
            {pendingProofs.length}{' '}
            <span className="text-xs font-sans text-slate-400 font-normal">
              ({formatPKR(pendingAmountPaisa)})
            </span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1 truncate">
            Bank transfer slips awaiting finance desk audit
          </div>
          <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-400 to-amber-600" />
        </div>

        {/* KPI 2: Verified & Credited */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white/80 backdrop-blur-md border border-slate-200/80 shadow-xs relative overflow-hidden min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider truncate">
              Verified &amp; Credited
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-xl sm:text-2xl font-bold text-emerald-900 tracking-tight font-mono tabular-nums truncate">
            {verifiedProofs.length}{' '}
            <span className="text-xs font-sans text-slate-400 font-normal">
              ({formatPKR(verifiedAmountPaisa)})
            </span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1 truncate">
            Approved and credited to company accounts
          </div>
          <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-emerald-500 to-teal-500" />
        </div>

        {/* KPI 3: Rejected Submissions */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white/80 backdrop-blur-md border border-slate-200/80 shadow-xs relative overflow-hidden min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider truncate">
              Rejected Submissions
            </span>
            <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
              <XCircle className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-xl sm:text-2xl font-bold text-rose-900 tracking-tight font-mono tabular-nums truncate">
            {rejectedProofs.length}{' '}
            <span className="text-xs font-sans text-slate-400 font-normal">
              ({formatPKR(rejectedAmountPaisa)})
            </span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1 truncate">
            Rejected slips with mandatory audit reasons
          </div>
          <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-rose-400 to-rose-600" />
        </div>

        {/* KPI 4: Approval Pass Rate */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white/80 backdrop-blur-md border border-slate-200/80 shadow-xs relative overflow-hidden min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider truncate">
              Verification Pass Rate
            </span>
            <div className="w-8 h-8 rounded-xl bg-[#9D2558]/10 text-[#9D2558] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-xl sm:text-2xl font-bold text-[#9D2558] tracking-tight font-mono tabular-nums truncate">
            {approvalRatePercent}%
          </div>
          <div className="text-[11px] text-slate-500 mt-1 truncate">
            {verifiedProofs.length} approved out of {decidedCount} decided
          </div>
          <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-[#9D2558] to-[#601235]" />
        </div>
      </div>

      {/* Main Content & Filter Card */}
      <div className="rounded-3xl bg-white/90 backdrop-blur-xl border border-slate-200/80 shadow-sm overflow-hidden">
        {/* Status Tabs Bar */}
        <div className="p-4 sm:px-6 border-b border-slate-200/80 bg-slate-50/50 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
            {(
              [
                { id: 'ALL', label: 'All Submissions', count: allProofs.length },
                {
                  id: 'PENDING_VERIFICATION',
                  label: 'Pending Queue',
                  count: pendingProofs.length,
                },
                {
                  id: 'VERIFIED',
                  label: 'Verified & Cleared',
                  count: verifiedProofs.length,
                },
                {
                  id: 'REJECTED',
                  label: 'Rejected',
                  count: rejectedProofs.length,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusTab(tab.id as StatusFilterTab)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                  statusTab === tab.id
                    ? 'bg-gradient-to-r from-[#9D2558] to-[#801D48] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                    statusTab === tab.id ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          {isFiltered && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-semibold text-rose-600 hover:text-rose-800 flex items-center gap-1 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Filters</span>
            </button>
          )}
        </div>

        {/* Filter Toolbar */}
        <div className="p-4 sm:px-6 border-b border-slate-100 flex flex-wrap items-center gap-3">
          {/* Search Bar */}
          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search reference #, bank, salon name or slug..."
              className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/30 focus:border-[#9D2558]"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Bank Dropdown */}
          <div className="min-w-[160px]">
            <select
              value={bankFilter}
              onChange={(e) => setBankFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/30 font-medium"
            >
              <option value="ALL">All Banks</option>
              {uniqueBanks.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>

          {/* Salon Client Filter */}
          <div className="min-w-[160px]">
            <select
              value={tenantFilter}
              onChange={(e) => setTenantFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/30 font-medium"
            >
              <option value="ALL">All Clients</option>
              {state.tenants.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          {/* Date Filter */}
          <div className="min-w-[140px]">
            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/30 font-medium"
            >
              <option value="ALL">All Dates</option>
              <option value="TODAY">Today ({currentDate})</option>
              <option value="THIS_MONTH">This Month</option>
            </select>
          </div>
        </div>

        {/* High-Density Desktop Table */}
        <div className="overflow-x-auto hidden md:block">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500 uppercase text-[10px] font-bold tracking-wider">
                <th
                  className="py-3 px-6 cursor-pointer hover:text-slate-900"
                  onClick={() => handleSort('referenceNumber')}
                >
                  <div className="flex items-center gap-1.5">
                    <span>Proof ID & Reference</span>
                    <ArrowUpDown className="w-3 h-3 text-slate-400" />
                  </div>
                </th>
                <th
                  className="py-3 px-4 cursor-pointer hover:text-slate-900"
                  onClick={() => handleSort('submittedAt')}
                >
                  <div className="flex items-center gap-1.5">
                    <span>Submitted</span>
                    <ArrowUpDown className="w-3 h-3 text-slate-400" />
                  </div>
                </th>
                <th
                  className="py-3 px-4 cursor-pointer hover:text-slate-900"
                  onClick={() => handleSort('tenantName')}
                >
                  <div className="flex items-center gap-1.5">
                    <span>Salon Client</span>
                    <ArrowUpDown className="w-3 h-3 text-slate-400" />
                  </div>
                </th>
                <th className="py-3 px-4">Bank & Slip</th>
                <th
                  className="py-3 px-4 text-right cursor-pointer hover:text-slate-900"
                  onClick={() => handleSort('claimedAmountPaisa')}
                >
                  <div className="flex items-center justify-end gap-1.5">
                    <span>Claimed Amount</span>
                    <ArrowUpDown className="w-3 h-3 text-slate-400" />
                  </div>
                </th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4">Review Audit</th>
                <th className="py-3 px-6 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-sans">
              {sortedProofs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400 text-xs">
                    No payment proof submissions match active filters.
                  </td>
                </tr>
              ) : (
                sortedProofs.map((proof) => {
                  const tenant = state.tenants.find((t) => t.id === proof.tenantId);

                  return (
                    <tr
                      key={proof.id}
                      className="hover:bg-slate-50/70 transition-colors group cursor-pointer"
                      onClick={() => {
                        setSelectedProof(proof);
                        setIsReviewModalOpen(true);
                      }}
                    >
                      {/* Proof ID & Ref */}
                      <td className="py-3.5 px-6">
                        <div className="font-mono font-bold text-slate-900 flex items-center gap-1.5">
                          <span>{proof.referenceNumber}</span>
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          Business ID: {proof.publicId ? `PROOF-${proof.publicId}` : 'Pending assignment'}
                        </div>
                      </td>

                      {/* Submitted At */}
                      <td className="py-3.5 px-4 font-medium text-slate-800 whitespace-nowrap">
                        {formatDisplayDate(proof.submittedAt.slice(0, 10))}
                        <div className="text-[10px] text-slate-400 font-mono">
                          {proof.submittedAt.slice(11, 16)} UTC
                        </div>
                      </td>

                      {/* Salon Client */}
                      <td className="py-3.5 px-4">
                        <Link
                          to={`/tenants/${proof.tenantId}`}
                          onClick={(e) => e.stopPropagation()}
                          className="font-bold text-slate-900 hover:text-[#9D2558] flex items-center gap-1 group-hover:underline"
                        >
                          <span>{tenant?.name || proof.tenantId}</span>
                        </Link>
                        <div className="text-[10px] text-slate-400">
                          {tenant?.owner?.city || 'Pakistan'}
                        </div>
                      </td>

                      {/* Bank & Slip */}
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-800">{proof.bankName}</div>
                        <div className="text-[10px] text-slate-400 flex items-center gap-1">
                          <FileText className="w-3 h-3 text-[#9D2558]" />
                          <span>Slip Document Attached</span>
                        </div>
                      </td>

                      {/* Claimed Amount */}
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-900 tabular-nums">
                        {formatPKR(proof.claimedAmountPaisa)}
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4 text-center">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            proof.status === 'VERIFIED'
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : proof.status === 'REJECTED'
                              ? 'bg-rose-50 text-rose-800 border border-rose-200'
                              : 'bg-amber-50 text-amber-800 border border-amber-200'
                          }`}
                        >
                          {proof.status === 'VERIFIED' ? (
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          ) : proof.status === 'REJECTED' ? (
                            <XCircle className="w-3 h-3 text-rose-600" />
                          ) : (
                            <Clock className="w-3 h-3 text-amber-600" />
                          )}
                          <span>{proof.status.replace(/_/g, ' ')}</span>
                        </span>
                      </td>

                      {/* Review Audit */}
                      <td className="py-3.5 px-4 text-[11px] text-slate-500">
                        {proof.status === 'PENDING_VERIFICATION' ? (
                          <span className="text-amber-700 italic">Awaiting Audit</span>
                        ) : proof.status === 'VERIFIED' ? (
                          <div>
                            <span className="text-emerald-700 font-semibold">{proof.verifiedBy}</span>
                            <div className="text-[10px] text-slate-400">{proof.verifiedAt?.slice(0, 10)}</div>
                          </div>
                        ) : (
                          <div className="text-rose-700 max-w-[180px] truncate" title={proof.rejectionReason}>
                            Reason: {proof.rejectionReason}
                          </div>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-6 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedProof(proof);
                            setIsReviewModalOpen(true);
                          }}
                          className={`px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                            proof.status === 'PENDING_VERIFICATION'
                              ? 'bg-gradient-to-r from-[#9D2558] to-[#801D48] text-white shadow-xs hover:opacity-95'
                              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                          }`}
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>{proof.status === 'PENDING_VERIFICATION' ? 'Review & Decide' : 'View Audit'}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Responsive Mobile Cards View */}
        <div className="md:hidden divide-y divide-slate-100">
          {sortedProofs.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              No proofs match active filters.
            </div>
          ) : (
            sortedProofs.map((proof) => {
              const tenant = state.tenants.find((t) => t.id === proof.tenantId);

              return (
                <div
                  key={proof.id}
                  onClick={() => {
                    setSelectedProof(proof);
                    setIsReviewModalOpen(true);
                  }}
                  className="p-4 space-y-2.5 hover:bg-slate-50 active:bg-slate-100 cursor-pointer"
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <div className="font-mono font-bold text-xs text-slate-900">
                        {proof.referenceNumber}
                      </div>
                      <div className="text-[10px] text-slate-400">{proof.bankName}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono font-bold text-sm text-[#9D2558]">
                        {formatPKR(proof.claimedAmountPaisa)}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {formatDisplayDate(proof.submittedAt.slice(0, 10))}
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-between items-center text-xs">
                    <span className="font-bold text-slate-800">{tenant?.name}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        proof.status === 'VERIFIED'
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : proof.status === 'REJECTED'
                          ? 'bg-rose-50 text-rose-800 border border-rose-200'
                          : 'bg-amber-50 text-amber-800 border border-amber-200'
                      }`}
                    >
                      {proof.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer Summary */}
        <div className="px-6 py-3.5 border-t border-slate-200/80 bg-slate-50/50 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <div>
            Showing <strong className="text-slate-800">{sortedProofs.length}</strong> of{' '}
            <strong className="text-slate-800">{allProofs.length}</strong> submitted payment proofs
          </div>
          <div className="font-mono text-slate-700 font-semibold">
            Filtered Claimed Total:{' '}
            <span className="text-[#9D2558] font-bold">
              {formatPKR(sortedProofs.reduce((s, p) => addPaisa(s, p.claimedAmountPaisa), 0))}
            </span>
          </div>
        </div>
      </div>

      {/* Proof Review Modal */}
      <PaymentProofReviewModal
        proof={selectedProof}
        isOpen={isReviewModalOpen}
        onClose={() => setIsReviewModalOpen(false)}
        onDecided={(proofId, decision) => {
          // Re-fetch proof from latest state to update modal view
          const updated = state.paymentProofs.find((p) => p.id === proofId);
          if (updated) setSelectedProof(updated);
        }}
      />
    </div>
  );
}
