import React from 'react';
import {
  Search,
  Filter,
  X,
  Download,
  FileText,
  Printer,
  Calendar,
  Lock,
  ChevronDown,
} from 'lucide-react';
import { AuditFilterCriteria } from '../../../domain/selectors/audit';
import { PortalRole, ROLE_META } from '../../../domain/constants/portalUsers';

interface AuditFilterToolbarProps {
  filters: AuditFilterCriteria;
  onFilterChange: (newFilters: AuditFilterCriteria) => void;
  onResetFilters: () => void;
  onExportCSV: () => void;
  onExportPDF: () => void;
  onPrint: () => void;
  canExport: boolean;
  totalFilteredCount: number;
}

export const AuditFilterToolbar: React.FC<AuditFilterToolbarProps> = ({
  filters,
  onFilterChange,
  onResetFilters,
  onExportCSV,
  onExportPDF,
  onPrint,
  canExport,
  totalFilteredCount,
}) => {
  const hasActiveFilters =
    Boolean(filters.search?.trim()) ||
    (filters.type && filters.type !== 'ALL') ||
    (filters.actorRole && filters.actorRole !== 'ALL') ||
    (filters.dateRange && filters.dateRange !== 'ALL') ||
    Boolean(filters.startDate) ||
    Boolean(filters.endDate);

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm space-y-3">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Search Bar */}
        <div className="relative flex-1 min-w-[280px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={filters.search || ''}
            onChange={(e) => onFilterChange({ ...filters, search: e.target.value })}
            placeholder="Search by actor, action name, entity ID, or forensic details..."
            className="w-full pl-9.5 pr-8 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50/50 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558] transition-all"
          />
          {filters.search && (
            <button
              type="button"
              onClick={() => onFilterChange({ ...filters, search: '' })}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Filter Dropdowns */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {/* Category / Module Dropdown */}
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-700">
            <span className="text-slate-400 font-medium text-[11px]">Category:</span>
            <select
              value={filters.type || 'ALL'}
              onChange={(e) => onFilterChange({ ...filters, type: e.target.value })}
              className="bg-transparent font-bold text-slate-900 focus:outline-none cursor-pointer"
            >
              <option value="ALL">All Categories</option>
              <option value="tenant">Salon Clients</option>
              <option value="subscription">Subscriptions</option>
              <option value="billing">Billing &amp; Invoices</option>
              <option value="payment">Payments &amp; Collections</option>
              <option value="account">Accounts &amp; Khata</option>
              <option value="security">System &amp; Security</option>
              <option value="infrastructure">Hosting &amp; Domains</option>
              <option value="plan">SaaS Plans</option>
            </select>
          </div>

          {/* Actor Role Dropdown */}
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-700">
            <span className="text-slate-400 font-medium text-[11px]">Role:</span>
            <select
              value={filters.actorRole || 'ALL'}
              onChange={(e) => onFilterChange({ ...filters, actorRole: e.target.value })}
              className="bg-transparent font-bold text-slate-900 focus:outline-none cursor-pointer"
            >
              <option value="ALL">All Roles</option>
              <option value="SUPER_ADMIN">Super Administrator</option>
              <option value="ADMIN">System Administrator</option>
              <option value="BILLING_FINANCE">Billing &amp; Finance</option>
              <option value="AUDITOR">Compliance Auditor</option>
              <option value="SUPPORT_SPECIALIST">Support Specialist</option>
              <option value="SALES_ONBOARDING">Sales &amp; Onboarding</option>
            </select>
          </div>

          {/* Date Range Preset */}
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-700">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={filters.dateRange || 'ALL'}
              onChange={(e) =>
                onFilterChange({
                  ...filters,
                  dateRange: e.target.value as AuditFilterCriteria['dateRange'],
                })
              }
              className="bg-transparent font-bold text-slate-900 focus:outline-none cursor-pointer"
            >
              <option value="ALL">All Time</option>
              <option value="TODAY">Today</option>
              <option value="LAST_7_DAYS">Last 7 Days</option>
              <option value="LAST_30_DAYS">Last 30 Days</option>
              <option value="CUSTOM">Custom Range</option>
            </select>
          </div>

          {/* Clear Filters Button */}
          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="px-2.5 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition-colors flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>

        {/* Export Actions */}
        <div className="flex items-center gap-2 pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-100">
          <div className="relative group">
            <button
              type="button"
              onClick={onExportCSV}
              disabled={!canExport}
              title={canExport ? 'Export filtered records as CSV' : 'Export permission required'}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 border ${
                canExport
                  ? 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100 cursor-pointer'
                  : 'bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed opacity-60'
              }`}
            >
              {canExport ? <Download className="w-3.5 h-3.5 text-emerald-600" /> : <Lock className="w-3 h-3 text-slate-400" />}
              <span>CSV</span>
            </button>
          </div>

          <div className="relative group">
            <button
              type="button"
              onClick={onExportPDF}
              disabled={!canExport}
              title={canExport ? 'Export filtered records as PDF' : 'Export permission required'}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 border ${
                canExport
                  ? 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100 cursor-pointer'
                  : 'bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed opacity-60'
              }`}
            >
              {canExport ? <FileText className="w-3.5 h-3.5 text-rose-600" /> : <Lock className="w-3 h-3 text-slate-400" />}
              <span>PDF</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onPrint}
            title="Print audit trail report"
            className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-50 text-slate-700 border border-slate-200 hover:bg-slate-100 transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-slate-600" />
            <span className="hidden sm:inline">Print</span>
          </button>
        </div>
      </div>

      {/* Custom Date Pickers Sub-row */}
      {filters.dateRange === 'CUSTOM' && (
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100 text-xs">
          <span className="text-slate-500 font-medium">Custom Range:</span>
          <div className="flex items-center gap-2">
            <label className="text-slate-400 text-[11px]">From:</label>
            <input
              type="date"
              value={filters.startDate || ''}
              onChange={(e) => onFilterChange({ ...filters, startDate: e.target.value })}
              className="px-2.5 py-1 text-xs rounded-lg border border-slate-200 bg-slate-50 text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#9D2558]"
            />
          </div>
          <div className="flex items-center gap-2">
            <label className="text-slate-400 text-[11px]">To:</label>
            <input
              type="date"
              value={filters.endDate || ''}
              onChange={(e) => onFilterChange({ ...filters, endDate: e.target.value })}
              className="px-2.5 py-1 text-xs rounded-lg border border-slate-200 bg-slate-50 text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#9D2558]"
            />
          </div>
          <span className="text-[11px] text-slate-400 italic">
            Matching {totalFilteredCount.toLocaleString()} events
          </span>
        </div>
      )}
    </div>
  );
};
