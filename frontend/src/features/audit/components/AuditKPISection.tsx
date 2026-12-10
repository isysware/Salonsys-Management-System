import React from 'react';
import { History, ShieldCheck, Receipt, Building2, UserCheck, Layers } from 'lucide-react';
import { AuditKPISummary } from '../../../domain/selectors/audit';

interface AuditKPISectionProps {
  kpis: AuditKPISummary;
}

export const AuditKPISection: React.FC<AuditKPISectionProps> = ({ kpis }) => {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {/* Card 1: Total Forensic Records */}
      <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-sm flex flex-col justify-between hover:border-[#9D2558]/30 transition-all">
        <div className="flex items-center justify-between text-slate-500 mb-1.5">
          <span className="text-[11px] font-bold uppercase tracking-wider">Total Audit Records</span>
          <History className="w-4 h-4 text-[#9D2558]" />
        </div>
        <div>
          <div className="text-xl font-bold text-slate-900 tabular-nums">
            {kpis.totalEvents.toLocaleString()} Events
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Immutable chronological forensic trail
          </div>
        </div>
        <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-[10px]">
          <span className="font-bold px-2 py-0.5 rounded-md bg-purple-50 text-purple-700 border border-purple-200 flex items-center gap-1">
            <Layers className="w-2.5 h-2.5" />
            <span>Forensic Ledger</span>
          </span>
          <span className="text-slate-400 font-medium">All Modules</span>
        </div>
      </div>

      {/* Card 2: Security & Governance */}
      <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-sm flex flex-col justify-between hover:border-[#9D2558]/30 transition-all">
        <div className="flex items-center justify-between text-slate-500 mb-1.5">
          <span className="text-[11px] font-bold uppercase tracking-wider">Security &amp; Governance</span>
          <ShieldCheck className="w-4 h-4 text-[#9D2558]" />
        </div>
        <div>
          <div className="text-xl font-bold text-slate-900 tabular-nums">
            {kpis.securityEvents.toLocaleString()} Actions
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Settings, portal roles &amp; auth policies
          </div>
        </div>
        <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-[10px]">
          <span className="font-bold px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200">
            RBAC Governed
          </span>
          <span className="text-slate-400 font-medium">Tamper-Evident</span>
        </div>
      </div>

      {/* Card 3: Financial & Invoicing */}
      <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-sm flex flex-col justify-between hover:border-[#9D2558]/30 transition-all">
        <div className="flex items-center justify-between text-slate-500 mb-1.5">
          <span className="text-[11px] font-bold uppercase tracking-wider">Financial Modifications</span>
          <Receipt className="w-4 h-4 text-[#9D2558]" />
        </div>
        <div>
          <div className="text-xl font-bold text-slate-900 tabular-nums">
            {kpis.financialEvents.toLocaleString()} Operations
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Invoices, proofs, receipts &amp; refunds
          </div>
        </div>
        <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-[10px]">
          <span className="font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
            Khata Mirrored
          </span>
          <span className="text-slate-400 font-medium">Reconciled</span>
        </div>
      </div>

      {/* Card 4: Tenant & Infrastructure */}
      <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-sm flex flex-col justify-between hover:border-[#9D2558]/30 transition-all">
        <div className="flex items-center justify-between text-slate-500 mb-1.5">
          <span className="text-[11px] font-bold uppercase tracking-wider">Tenant &amp; Infrastructure</span>
          <Building2 className="w-4 h-4 text-[#9D2558]" />
        </div>
        <div>
          <div className="text-xl font-bold text-slate-900 tabular-nums">
            {kpis.tenantEvents.toLocaleString()} Operations
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Onboarding, lifecycle, domains &amp; SSL
          </div>
        </div>
        <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-[10px]">
          <span className="font-bold px-2 py-0.5 rounded-md bg-rose-50 text-[#801D48] border border-rose-200 flex items-center gap-1">
            <UserCheck className="w-2.5 h-2.5" />
            <span>{kpis.uniqueActors} Active Actors</span>
          </span>
          <span className="text-slate-400 font-medium">Fleet Ops</span>
        </div>
      </div>
    </div>
  );
};
