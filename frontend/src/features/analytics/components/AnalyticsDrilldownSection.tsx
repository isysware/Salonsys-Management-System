import React from 'react';
import {
  FileText,
  Building2,
  Clock,
  Sparkles,
  CalendarClock,
  UserCheck,
  CheckCircle2,
  ArrowUpRight,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export const AnalyticsDrilldownSection: React.FC = () => {
  const navigate = useNavigate();

  const REPORTS = [
    {
      title: 'Detailed Income Report',
      path: '/reports/detailed-income',
      description: 'Itemized invoices, proration, and setup fee recognition ledgers',
      icon: FileText,
      badge: 'Revenue Accrual',
      color: 'text-purple-700 bg-purple-50 border-purple-200',
    },
    {
      title: 'Salon Growth & Status',
      path: '/reports/salon-growth',
      description: 'Fleet expansion trajectory, branch counts, and salon lifecycle cohorts',
      icon: Building2,
      badge: 'Subscriber Growth',
      color: 'text-rose-700 bg-rose-50 border-rose-200',
    },
    {
      title: 'Outstanding & Aging',
      path: '/reports/receivables-aging',
      description: 'Aging schedules (Current, 30d, 60d, 90d+) and overdue tracking',
      icon: Clock,
      badge: 'Receivables Khata',
      color: 'text-amber-700 bg-amber-50 border-amber-200',
    },
    {
      title: 'MRR & ARR Analytics',
      path: '/reports/mrr-arr',
      description: 'Contracted MRR velocity, ARR run rate, and subscription tier bridge',
      icon: Sparkles,
      badge: 'SaaS Recurring',
      color: 'text-indigo-700 bg-indigo-50 border-indigo-200',
    },
    {
      title: 'Renewals & Forecast',
      path: '/reports/renewals-forecast',
      description: '30-day renewals forecast, pipeline values, and auto-renew rates',
      icon: CalendarClock,
      badge: 'Renewal Horizons',
      color: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    },
    {
      title: 'Churn & Client Retention',
      path: '/reports/churn-retention',
      description: 'Logo churn rates, revenue retention (NRR), and tenure analysis',
      icon: UserCheck,
      badge: 'Cohort Retention',
      color: 'text-rose-700 bg-rose-50 border-rose-200',
    },
    {
      title: 'Collections Performance',
      path: '/reports/collections-performance',
      description: 'Cleared collections by channel, float verification, and receipt rates',
      icon: CheckCircle2,
      badge: 'Cash Realization',
      color: 'text-blue-700 bg-blue-50 border-blue-200',
    },
  ];

  return (
    <div className="bg-gradient-to-br from-white/90 via-white/75 to-[#FFF1F5]/60 backdrop-blur-2xl ring-1 ring-inset ring-white/80 rounded-2xl border border-white/70 p-5 shadow-[0_8px_24px_rgba(24,25,27,0.05)] transition-all duration-300 font-sans space-y-3">
      <div className="flex items-center justify-between border-b border-slate-100 pb-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900 tracking-tight">
            Canonical SaaS Reporting Drilldowns
          </h3>
          <p className="text-xs text-slate-500">
            Direct access to dedicated audit-grade analytical reports and raw transaction ledgers
          </p>
        </div>
        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
          7 Dedicated Reports
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 pt-1">
        {REPORTS.map((rep) => {
          const Icon = rep.icon;
          return (
            <div
              key={rep.path}
              onClick={() => navigate(rep.path)}
              className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-200/70 hover:border-[#9D2558]/30 hover:bg-[#FAF8F9]/70 transition-all flex flex-col justify-between group cursor-pointer"
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-[#9D2558] shadow-2xs group-hover:scale-105 transition-transform">
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${rep.color}`}>
                    {rep.badge}
                  </span>
                </div>

                <h4 className="text-xs font-bold text-slate-900 group-hover:text-[#9D2558] transition-colors flex items-center justify-between">
                  <span>{rep.title}</span>
                  <ArrowUpRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity text-[#9D2558]" />
                </h4>
                <p className="text-[11px] text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                  {rep.description}
                </p>
              </div>

              <div className="mt-3 pt-2 border-t border-slate-200/50 flex items-center justify-between text-[10px] text-slate-400 font-mono">
                <span>{rep.path}</span>
                <span className="font-sans font-bold text-[#9D2558] group-hover:underline">Open Report →</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
