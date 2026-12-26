/**
 * SalonSys SaaS Platform Portal — Renewals & Billing Calendar
 * 
 * Interactive upcoming renewal pipeline, anniversary renewal forecast,
 * and overdue grace tracking across 7-day, 15-day, and 30-day horizons.
 */

import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { usePlatformStore } from '../../store/PlatformStore';
import {
  selectUpcomingRenewals,
  getEffectiveSubscriptionForTenant,
  getTenantEffectiveLifecycleStatus,
  selectTenantInvoices,
} from '../../domain/selectors';
import { formatPKR } from '../../domain/calculations/money';
import {
  formatDisplayDate,
  calculateDaysRemaining,
  parseISODate,
  getDaysInMonth,
} from '../../domain/calculations/dates';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { cn } from '../../lib/utils';
import { SubscriptionDetailDrawer } from './components/SubscriptionDetailDrawer';
import { GenerateRenewalInvoiceModal } from './components/GenerateRenewalInvoiceModal';
import { BatchRenewalBillingModal } from './components/BatchRenewalBillingModal';
import { Subscription, Invoice } from '../../domain/types';
import {
  CalendarClock,
  Calendar as CalendarIcon,
  Clock,
  AlertTriangle,
  FileCheck2,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  Filter,
  CheckCircle2,
  TrendingUp,
  CreditCard,
  Building2,
  Layers,
  ArrowRight,
  Receipt,
  Play,
} from 'lucide-react';

export interface RenewalsCalendarPageProps {
  isEmbedded?: boolean;
}

export const RenewalsCalendarPage: React.FC<RenewalsCalendarPageProps> = ({ isEmbedded = false }) => {
  const { state } = usePlatformStore();
  const currentDate = state.simulationSettings?.currentDate || '2026-11-02';
  const { year: simYear, month: simMonth, day: simDay } = parseISODate(currentDate);

  // Selected subscription for slide-over drawer
  const [selectedSub, setSelectedSub] = useState<Subscription | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  // Renewal Invoice Modals
  const [invoiceModalSub, setInvoiceModalSub] = useState<Subscription | null>(null);
  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);
  const [isBatchModalOpen, setIsBatchModalOpen] = useState(false);

  const handleOpenInvoiceModal = (sub: Subscription) => {
    setInvoiceModalSub(sub);
    setIsInvoiceModalOpen(true);
  };

  // View state
  const [viewMode, setViewMode] = useState<'PIPELINE' | 'CALENDAR'>('PIPELINE');
  const [timeHorizon, setTimeHorizon] = useState<'ALL' | '7D' | '15D' | '30D' | 'OVERDUE'>('ALL');

  // Compute renewal forecast items across entire tenant fleet
  const renewalItems = useMemo(() => {
    return (state.tenants || [])
      .map((tenant) => {
        const sub = getEffectiveSubscriptionForTenant(state, tenant.id, currentDate);
        if (!sub) return null;

        const effectiveStatus = getTenantEffectiveLifecycleStatus(state, tenant.id, currentDate);
        const daysRemaining = calculateDaysRemaining(sub.currentPeriodEnd, currentDate);
        const isOverdue = daysRemaining < 0;
        const tenantInvoices: Invoice[] = selectTenantInvoices(state, tenant.id);
        const openInvoice = tenantInvoices.find((i) => i.status !== 'PAID' && i.status !== 'VOIDED');

        return {
          tenant,
          sub,
          effectiveStatus,
          daysRemaining,
          isOverdue,
          openInvoice,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }, [state, currentDate]);

  // Aggregate KPI horizon metrics
  const kpis = useMemo(() => {
    const overdueItems = renewalItems.filter(
      (item) => item.isOverdue && item.effectiveStatus !== 'CANCELLED' && item.effectiveStatus !== 'SUSPENDED'
    );
    const in7DaysItems = renewalItems.filter(
      (item) => item.daysRemaining >= 0 && item.daysRemaining <= 7 && item.effectiveStatus !== 'CANCELLED'
    );
    const in15DaysItems = renewalItems.filter(
      (item) => item.daysRemaining >= 0 && item.daysRemaining <= 15 && item.effectiveStatus !== 'CANCELLED'
    );
    const in30DaysItems = renewalItems.filter(
      (item) => item.daysRemaining >= 0 && item.daysRemaining <= 30 && item.effectiveStatus !== 'CANCELLED'
    );

    const calcSum = (items: typeof renewalItems) =>
      items.reduce((sum, item) => sum + item.sub.contractMonthlyPaisa, 0);

    return {
      overdueCount: overdueItems.length,
      overduePaisa: calcSum(overdueItems),
      in7Count: in7DaysItems.length,
      in7Paisa: calcSum(in7DaysItems),
      in15Count: in15DaysItems.length,
      in15Paisa: calcSum(in15DaysItems),
      in30Count: in30DaysItems.length,
      in30Paisa: calcSum(in30DaysItems),
    };
  }, [renewalItems]);

  // Filter items according to timeHorizon
  const filteredRenewals = useMemo(() => {
    return renewalItems
      .filter((item) => {
        // Exclude cancelled salons from forward renewal pipeline
        if (item.effectiveStatus === 'CANCELLED') return false;

        switch (timeHorizon) {
          case '7D':
            return item.daysRemaining >= 0 && item.daysRemaining <= 7;
          case '15D':
            return item.daysRemaining >= 0 && item.daysRemaining <= 15;
          case '30D':
            return item.daysRemaining >= 0 && item.daysRemaining <= 30;
          case 'OVERDUE':
            return item.isOverdue || item.effectiveStatus === 'GRACE';
          case 'ALL':
          default:
            return true;
        }
      })
      .sort((a, b) => a.daysRemaining - b.daysRemaining);
  }, [renewalItems, timeHorizon]);

  // Grouped segments for Pipeline View
  const groupedPipeline = useMemo(() => {
    const overdueAndGrace = filteredRenewals.filter((i) => i.isOverdue || i.effectiveStatus === 'GRACE');
    const within7Days = filteredRenewals.filter((i) => !i.isOverdue && i.daysRemaining <= 7);
    const upcoming8to30 = filteredRenewals.filter((i) => i.daysRemaining > 7 && i.daysRemaining <= 30);
    const futureOrPrepaid = filteredRenewals.filter((i) => i.daysRemaining > 30);

    return {
      overdueAndGrace,
      within7Days,
      upcoming8to30,
      futureOrPrepaid,
    };
  }, [filteredRenewals]);

  // Calendar days generation for current simulation month
  const calendarDays = useMemo(() => {
    const totalDays = getDaysInMonth(simYear, simMonth);
    const days = [];
    for (let d = 1; d <= totalDays; d++) {
      const dayStr = `${simYear}-${String(simMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const itemsOnDay = renewalItems.filter((i) => i.sub.currentPeriodEnd === dayStr);
      days.push({
        dayNumber: d,
        dateStr: dayStr,
        isToday: d === simDay,
        isPast: d < simDay,
        items: itemsOnDay,
      });
    }
    return days;
  }, [simYear, simMonth, simDay, renewalItems]);

  const handleOpenDetail = (sub: Subscription) => {
    setSelectedSub(sub);
    setIsDrawerOpen(true);
  };

  return (
    <div className={cn("w-full min-w-0 space-y-6", !isEmbedded && "pb-12")}>
      {/* Top Header */}
      {!isEmbedded && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#9D2558] bg-[#FDF2F5] px-2.5 py-0.5 rounded-full border border-[#9D2558]/20 shrink-0">
                Billing Pipeline
              </span>
              <span className="text-xs text-slate-400">•</span>
              <span className="text-xs text-slate-500 font-mono truncate">
                Simulation Date: <strong className="text-slate-900">{formatDisplayDate(currentDate)}</strong>
              </span>
            </div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight truncate">
              Renewals &amp; Billing Calendar
            </h1>
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              Forward renewal forecast, anniversary billing schedules, and overdue grace pipeline tracking.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap shrink-0">
            <button
              type="button"
              onClick={() => setIsBatchModalOpen(true)}
              className="px-4 py-2.5 rounded-xl bg-linear-to-r from-[#9D2558] to-[#750D35] hover:from-[#851C47] text-white text-xs font-bold inline-flex items-center gap-2 shadow-2xs hover:shadow-sm transition-all cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 ml-0.5" />
              <span>Batch Billing Run (7-Day Lead)</span>
            </button>
            <Link
              to="/subscriptions"
              className="px-4 py-2.5 rounded-xl bg-white/80 hover:bg-white text-slate-700 hover:text-[#9D2558] border border-slate-200/90 text-xs font-bold inline-flex items-center gap-2 shadow-2xs hover:shadow-sm transition-all"
            >
              <FileCheck2 className="w-4 h-4 text-[#9D2558]" />
              <span>Subscription Register</span>
            </Link>
          </div>
        </div>
      )}

      {/* KPI Forecast Strip (4 Velvet Glass Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* KPI 1: Urgent Overdue / Grace */}
        <div className="p-4 sm:p-5 rounded-2xl bg-linear-to-br from-rose-50/80 via-white to-rose-100/30 border border-rose-200 shadow-2xs space-y-1 min-w-0">
          <div className="flex items-center justify-between text-rose-700">
            <span className="text-xs font-bold uppercase tracking-wider truncate">
              Overdue / In Grace
            </span>
            <div className="w-8 h-8 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center font-bold text-xs shrink-0 ml-1">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl sm:text-2xl font-bold text-rose-900 font-mono tracking-tight tabular-nums truncate">
            {kpis.overdueCount}
            <span className="text-xs font-sans text-rose-600 font-normal ml-2">
              at risk
            </span>
          </div>
          <p className="text-[11px] text-rose-700 font-mono truncate">
            {formatPKR(kpis.overduePaisa)} open renewal
          </p>
        </div>

        {/* KPI 2: Next 7 Days */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white/75 backdrop-blur-2xl backdrop-saturate-150 border border-white/90 shadow-2xs space-y-1 min-w-0">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-700 truncate">
              Next 7 Days
            </span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0 ml-1">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl sm:text-2xl font-bold text-slate-900 font-mono tracking-tight tabular-nums truncate">
            {kpis.in7Count}
            <span className="text-xs font-sans text-slate-400 font-normal ml-2">
              renewals
            </span>
          </div>
          <p className="text-[11px] text-slate-500 font-mono truncate">
            {formatPKR(kpis.in7Paisa)} forecast volume
          </p>
        </div>

        {/* KPI 3: Next 15 Days */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white/75 backdrop-blur-2xl backdrop-saturate-150 border border-white/90 shadow-2xs space-y-1 min-w-0">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-700 truncate">
              Next 15 Days
            </span>
            <div className="w-8 h-8 rounded-xl bg-[#9D2558]/10 text-[#9D2558] flex items-center justify-center shrink-0 ml-1">
              <CalendarClock className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl sm:text-2xl font-bold text-slate-900 font-mono tracking-tight tabular-nums truncate">
            {kpis.in15Count}
            <span className="text-xs font-sans text-slate-400 font-normal ml-2">
              renewals
            </span>
          </div>
          <p className="text-[11px] text-slate-500 font-mono truncate">
            {formatPKR(kpis.in15Paisa)} forecast volume
          </p>
        </div>

        {/* KPI 4: Next 30 Days */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white/75 backdrop-blur-2xl backdrop-saturate-150 border border-white/90 shadow-2xs space-y-1 min-w-0">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-700 truncate">
              Next 30 Days
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 ml-1">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl sm:text-2xl font-bold text-slate-900 font-mono tracking-tight tabular-nums truncate">
            {kpis.in30Count}
            <span className="text-xs font-sans text-slate-400 font-normal ml-2">
              renewals
            </span>
          </div>
          <p className="text-[11px] text-slate-500 font-mono truncate">
            {formatPKR(kpis.in30Paisa)} monthly billing
          </p>
        </div>
      </div>

      {/* View Switcher & Horizon Tabs */}
      <div className="p-5 rounded-2xl bg-white/75 backdrop-blur-2xl backdrop-saturate-150 border border-white/90 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Horizon Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-100/80 border border-slate-200/80">
            <button
              type="button"
              onClick={() => setTimeHorizon('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                timeHorizon === 'ALL'
                  ? 'bg-white text-[#9D2558] shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Renewals ({renewalItems.length})
            </button>
            <button
              type="button"
              onClick={() => setTimeHorizon('7D')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                timeHorizon === '7D'
                  ? 'bg-white text-[#9D2558] shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Next 7 Days ({kpis.in7Count})
            </button>
            <button
              type="button"
              onClick={() => setTimeHorizon('15D')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                timeHorizon === '15D'
                  ? 'bg-white text-[#9D2558] shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Next 15 Days ({kpis.in15Count})
            </button>
            <button
              type="button"
              onClick={() => setTimeHorizon('30D')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                timeHorizon === '30D'
                  ? 'bg-white text-[#9D2558] shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Next 30 Days ({kpis.in30Count})
            </button>
            <button
              type="button"
              onClick={() => setTimeHorizon('OVERDUE')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                timeHorizon === 'OVERDUE'
                  ? 'bg-rose-50 text-rose-700 border border-rose-200 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Overdue &amp; Grace ({kpis.overdueCount})
            </button>
          </div>

          {/* Presentation Switcher (Pipeline vs Calendar) */}
          <div className="inline-flex p-1 rounded-xl bg-slate-100/80 border border-slate-200/80 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setViewMode('PIPELINE')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                viewMode === 'PIPELINE'
                  ? 'bg-white text-[#9D2558] shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Pipeline View</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('CALENDAR')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                viewMode === 'CALENDAR'
                  ? 'bg-white text-[#9D2558] shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarIcon className="w-3.5 h-3.5" />
              <span>Calendar Grid</span>
            </button>
          </div>
        </div>
      </div>

      {/* VIEW MODE 1: PIPELINE VIEW */}
      {viewMode === 'PIPELINE' && (
        <div className="space-y-6">
          {/* Segment 1: Overdue & Grace */}
          {groupedPipeline.overdueAndGrace.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-rose-800">
                <AlertTriangle className="w-4 h-4 text-rose-600" />
                <h3 className="text-xs font-bold uppercase tracking-wider">
                  Urgent Attention: Past Due &amp; In Grace ({groupedPipeline.overdueAndGrace.length})
                </h3>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {groupedPipeline.overdueAndGrace.map((item) => (
                  <div
                    key={item.sub.id}
                    onClick={() => handleOpenDetail(item.sub)}
                    className="p-4 rounded-2xl bg-white/90 border border-rose-200/90 shadow-2xs hover:shadow-md transition-all cursor-pointer space-y-3 group"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-900 group-hover:text-[#9D2558] transition-colors">
                          {item.tenant.name}
                        </div>
                        <div className="text-[11px] font-mono text-slate-400">
                          salonsys.pk/{item.tenant.slug}
                        </div>
                      </div>
                      <StatusBadge status={item.effectiveStatus} size="sm" />
                    </div>

                    <div className="p-2.5 rounded-xl bg-rose-50/80 border border-rose-200/70 text-xs space-y-1">
                      <div className="flex items-center justify-between font-mono">
                        <span className="text-rose-700 font-semibold">Period Ended:</span>
                        <span className="font-bold text-rose-900">{formatDisplayDate(item.sub.currentPeriodEnd)}</span>
                      </div>
                      {item.sub.graceUntil && (
                        <div className="flex items-center justify-between font-mono text-[11px]">
                          <span className="text-amber-700">Grace Until:</span>
                          <span className="font-bold text-amber-900">{formatDisplayDate(item.sub.graceUntil)}</span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100">
                      <div>
                        <span className="text-[10px] text-slate-400 uppercase font-bold block">Contract Rate</span>
                        <span className="font-mono font-bold text-slate-900 tabular-nums">
                          {formatPKR(item.sub.contractMonthlyPaisa)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenInvoiceModal(item.sub);
                          }}
                          className="px-2 py-1 rounded-lg bg-rose-100/70 hover:bg-rose-100 text-rose-700 text-[10px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <Receipt className="w-3 h-3" />
                          <span>Invoice</span>
                        </button>
                        <span className="text-[11px] font-bold text-rose-600 inline-flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                          <span>Review</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Segment 2: Renewing Within 7 Days */}
          {groupedPipeline.within7Days.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-slate-800">
                <Clock className="w-4 h-4 text-amber-600" />
                <h3 className="text-xs font-bold uppercase tracking-wider">
                  Immediate Renewals: Next 7 Days ({groupedPipeline.within7Days.length})
                </h3>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {groupedPipeline.within7Days.map((item) => (
                  <div
                    key={item.sub.id}
                    onClick={() => handleOpenDetail(item.sub)}
                    className="p-4 rounded-2xl bg-white/90 border border-amber-200/80 shadow-2xs hover:shadow-md transition-all cursor-pointer space-y-3 group"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-900 group-hover:text-[#9D2558] transition-colors">
                          {item.tenant.name}
                        </div>
                        <div className="text-[11px] font-mono text-slate-400">
                          {item.sub.planCode} Tier • {item.sub.billingCycle}
                        </div>
                      </div>
                      <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200">
                        {item.daysRemaining === 0 ? 'Today' : `In ${item.daysRemaining}d`}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-600 bg-slate-50/70 p-2.5 rounded-xl border border-slate-200/60">
                      <span>Renewal Date</span>
                      <span className="font-mono font-bold text-slate-900">
                        {formatDisplayDate(item.sub.currentPeriodEnd)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100">
                      <div>
                        <span className="text-[10px] text-slate-400 uppercase font-bold block">Renewal Due</span>
                        <span className="font-mono font-bold text-[#9D2558] tabular-nums">
                          {formatPKR(item.sub.contractMonthlyPaisa)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenInvoiceModal(item.sub);
                          }}
                          className="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-[#9D2558] text-[10px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <Receipt className="w-3 h-3" />
                          <span>Invoice</span>
                        </button>
                        <span className="text-[11px] font-bold text-[#9D2558] inline-flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                          <span>Details</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Segment 3: Upcoming 8 to 30 Days */}
          {groupedPipeline.upcoming8to30.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-slate-800">
                <CalendarClock className="w-4 h-4 text-[#9D2558]" />
                <h3 className="text-xs font-bold uppercase tracking-wider">
                  Upcoming Pipeline: 8 to 30 Days ({groupedPipeline.upcoming8to30.length})
                </h3>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {groupedPipeline.upcoming8to30.map((item) => (
                  <div
                    key={item.sub.id}
                    onClick={() => handleOpenDetail(item.sub)}
                    className="p-4 rounded-2xl bg-white/90 border border-slate-200/80 shadow-2xs hover:shadow-md transition-all cursor-pointer space-y-3 group"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-900 group-hover:text-[#9D2558] transition-colors">
                          {item.tenant.name}
                        </div>
                        <div className="text-[11px] font-mono text-slate-400">
                          {item.sub.planCode} Tier • {item.sub.billingCycle}
                        </div>
                      </div>
                      <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                        In {item.daysRemaining} days
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-600 bg-slate-50/70 p-2.5 rounded-xl border border-slate-200/60">
                      <span>Renewal Date</span>
                      <span className="font-mono font-bold text-slate-900">
                        {formatDisplayDate(item.sub.currentPeriodEnd)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100">
                      <div>
                        <span className="text-[10px] text-slate-400 uppercase font-bold block">Renewal Value</span>
                        <span className="font-mono font-bold text-slate-900 tabular-nums">
                          {formatPKR(item.sub.contractMonthlyPaisa)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenInvoiceModal(item.sub);
                          }}
                          className="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-[#9D2558] text-[10px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <Receipt className="w-3 h-3" />
                          <span>Invoice</span>
                        </button>
                        <span className="text-[11px] font-bold text-slate-600 inline-flex items-center gap-1 group-hover:text-[#9D2558] group-hover:translate-x-0.5 transition-all">
                          <span>Details</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Segment 4: Future Starting / Prepaid Annuals */}
          {groupedPipeline.futureOrPrepaid.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-slate-800">
                <CreditCard className="w-4 h-4 text-violet-600" />
                <h3 className="text-xs font-bold uppercase tracking-wider">
                  Extended &amp; Prepaid Agreements ({groupedPipeline.futureOrPrepaid.length})
                </h3>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {groupedPipeline.futureOrPrepaid.map((item) => (
                  <div
                    key={item.sub.id}
                    onClick={() => handleOpenDetail(item.sub)}
                    className="p-4 rounded-2xl bg-white/90 border border-slate-200/80 shadow-2xs hover:shadow-md transition-all cursor-pointer space-y-3 group"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-900 group-hover:text-[#9D2558] transition-colors">
                          {item.tenant.name}
                        </div>
                        <div className="text-[11px] font-mono text-slate-400">
                          {item.sub.billingCycle === 'ANNUAL' ? '12-Month Prepaid' : 'Future Scheduled'}
                        </div>
                      </div>
                      <StatusBadge status={item.effectiveStatus} size="sm" />
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-600 bg-slate-50/70 p-2.5 rounded-xl border border-slate-200/60">
                      <span>Coverage End</span>
                      <span className="font-mono font-bold text-slate-900">
                        {formatDisplayDate(item.sub.currentPeriodEnd)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100">
                      <div>
                        <span className="text-[10px] text-slate-400 uppercase font-bold block">Contract Rate</span>
                        <span className="font-mono font-bold text-slate-900 tabular-nums">
                          {formatPKR(item.sub.contractMonthlyPaisa)} / mo
                        </span>
                      </div>
                      <span className="text-[11px] font-bold text-slate-600 inline-flex items-center gap-1 group-hover:text-[#9D2558] group-hover:translate-x-0.5 transition-all">
                        <span>Details</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {filteredRenewals.length === 0 && (
            <div className="p-12 text-center rounded-2xl bg-white/75 border border-white/90 space-y-2">
              <CalendarClock className="w-10 h-10 text-slate-400 mx-auto" />
              <h3 className="text-sm font-bold text-slate-900">No renewals found for this filter</h3>
              <p className="text-xs text-slate-500">Try switching to the 'All Renewals' tab.</p>
            </div>
          )}
        </div>
      )}

      {/* VIEW MODE 2: CALENDAR GRID */}
      {viewMode === 'CALENDAR' && (
        <div className="rounded-2xl bg-white/75 backdrop-blur-2xl backdrop-saturate-150 border border-white/90 shadow-2xs p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                November 2026 Billing Agenda
              </h3>
              <p className="text-xs text-slate-500">
                Current simulation date marked with Rose Velvet indicator.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-50 text-[#9D2558] font-bold border border-rose-200">
                <span className="w-2 h-2 rounded-full bg-[#9D2558] animate-pulse"></span>
                Nov 02 (Simulation Baseline)
              </span>
            </div>
          </div>

          {/* Month Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
            {calendarDays.map((day) => (
              <div
                key={day.dateStr}
                className={`p-2.5 rounded-xl border flex flex-col justify-between min-h-[90px] transition-all ${
                  day.isToday
                    ? 'bg-rose-50/70 border-[#9D2558] shadow-xs'
                    : day.items.length > 0
                    ? 'bg-white border-amber-200/80 shadow-2xs hover:border-[#9D2558]/40 cursor-pointer'
                    : 'bg-slate-50/40 border-slate-200/40 opacity-70'
                }`}
                onClick={() => {
                  if (day.items.length > 0) {
                    handleOpenDetail(day.items[0].sub);
                  }
                }}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className={`text-xs font-bold font-mono ${day.isToday ? 'text-[#9D2558]' : 'text-slate-700'}`}>
                    {day.dayNumber}
                  </span>
                  {day.isToday && (
                    <span className="text-[9px] font-bold uppercase tracking-wider text-[#9D2558] bg-white px-1.5 py-0.2 rounded-md border border-[#9D2558]/30">
                      Today
                    </span>
                  )}
                </div>

                {day.items.length > 0 ? (
                  <div className="space-y-1">
                    {day.items.map((item) => (
                      <div
                        key={item.sub.id}
                        className="p-1.5 rounded-lg bg-linear-to-r from-[#9D2558]/10 to-[#851C47]/10 text-[10px] border border-[#9D2558]/20 space-y-0.5"
                      >
                        <div className="font-bold text-slate-900 truncate">
                          {item.tenant.name}
                        </div>
                        <div className="font-mono text-[10px] text-[#9D2558] font-semibold">
                          {formatPKR(item.sub.contractMonthlyPaisa)}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <span className="text-[10px] text-slate-300 self-end">—</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Subscription Detail Slide-Over Drawer */}
      <SubscriptionDetailDrawer
        subscription={selectedSub}
        isOpen={isDrawerOpen}
        onClose={() => {
          setIsDrawerOpen(false);
          setSelectedSub(null);
        }}
      />

      {/* Preview & Generate Renewal Invoice Modal */}
      <GenerateRenewalInvoiceModal
        subscription={invoiceModalSub}
        isOpen={isInvoiceModalOpen}
        onClose={() => {
          setIsInvoiceModalOpen(false);
          setInvoiceModalSub(null);
        }}
      />

      {/* Batch Renewal Billing Simulation Modal */}
      <BatchRenewalBillingModal
        isOpen={isBatchModalOpen}
        onClose={() => setIsBatchModalOpen(false)}
      />
    </div>
  );
};
