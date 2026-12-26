import React from 'react';
import {
  Calendar,
  Filter,
  X,
  Download,
  FileSpreadsheet,
  FileText,
  Printer,
  Lock,
  Layers,
} from 'lucide-react';
import { ReportDatePreset } from '../../../domain/types';

export interface AnalyticsFilterState {
  preset: ReportDatePreset;
  startDate?: string;
  endDate?: string;
  planCode?: string;
}

interface AnalyticsFilterToolbarProps {
  filters: AnalyticsFilterState;
  onFilterChange: (filters: AnalyticsFilterState) => void;
  onResetFilters: () => void;
  onExportCSV: () => void;
  onExportExcel: () => void;
  onExportPDF: () => void;
  onPrint: () => void;
  canExport: boolean;
}

export const AnalyticsFilterToolbar: React.FC<AnalyticsFilterToolbarProps> = ({
  filters,
  onFilterChange,
  onResetFilters,
  onExportCSV,
  onExportExcel,
  onExportPDF,
  onPrint,
  canExport,
}) => {
  const hasActiveFilters =
    filters.preset !== 'ALL_TIME' ||
    Boolean(filters.planCode && filters.planCode !== 'ALL') ||
    Boolean(filters.startDate) ||
    Boolean(filters.endDate);

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm space-y-3 font-sans">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Date Presets and Filters */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {/* Preset Selector */}
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-700">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-slate-400 font-medium text-[11px]">Period:</span>
            <select
              value={filters.preset}
              onChange={(e) =>
                onFilterChange({
                  ...filters,
                  preset: e.target.value as ReportDatePreset,
                })
              }
              className="bg-transparent font-bold text-slate-900 focus:outline-none cursor-pointer"
            >
              <option value="ALL_TIME">All Time</option>
              <option value="TODAY">Today</option>
              <option value="THIS_WEEK">This Week (Last 7d)</option>
              <option value="THIS_MONTH">This Month</option>
              <option value="LAST_MONTH">Last Month</option>
              <option value="THIS_YEAR">This Year (YTD)</option>
              <option value="CUSTOM">Custom Range</option>
            </select>
          </div>

          {/* Plan Code Filter */}
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-700">
            <Layers className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-slate-400 font-medium text-[11px]">Tier:</span>
            <select
              value={filters.planCode || 'ALL'}
              onChange={(e) =>
                onFilterChange({
                  ...filters,
                  planCode: e.target.value,
                })
              }
              className="bg-transparent font-bold text-slate-900 focus:outline-none cursor-pointer"
            >
              <option value="ALL">All Tiers</option>
              <option value="BASIC">Basic Solo</option>
              <option value="STANDARD">Standard Growth</option>
              <option value="PRO">Pro Flagship</option>
              <option value="ENTERPRISE">Custom Enterprise</option>
            </select>
          </div>

          {/* Reset Filters Button */}
          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="px-2.5 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition-colors flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Reset Filters</span>
            </button>
          )}
        </div>

        {/* Multi-format Export Actions */}
        <div className="flex items-center gap-2 pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-100">
          <button
            type="button"
            onClick={onExportCSV}
            disabled={!canExport}
            title={canExport ? 'Export analytics summary as CSV' : 'Export permission required'}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 border ${
              canExport
                ? 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100 cursor-pointer'
                : 'bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed opacity-60'
            }`}
          >
            {canExport ? <Download className="w-3.5 h-3.5 text-emerald-600" /> : <Lock className="w-3 h-3 text-slate-400" />}
            <span>CSV</span>
          </button>

          <button
            type="button"
            onClick={onExportExcel}
            disabled={!canExport}
            title={canExport ? 'Export high-fidelity Excel workbook' : 'Export permission required'}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 border ${
              canExport
                ? 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100 cursor-pointer'
                : 'bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed opacity-60'
            }`}
          >
            {canExport ? <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" /> : <Lock className="w-3 h-3 text-slate-400" />}
            <span>Excel</span>
          </button>

          <button
            type="button"
            onClick={onExportPDF}
            disabled={!canExport}
            title={canExport ? 'Export vector PDF document' : 'Export permission required'}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 border ${
              canExport
                ? 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100 cursor-pointer'
                : 'bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed opacity-60'
            }`}
          >
            {canExport ? <FileText className="w-3.5 h-3.5 text-rose-600" /> : <Lock className="w-3 h-3 text-slate-400" />}
            <span>PDF</span>
          </button>

          <button
            type="button"
            onClick={onPrint}
            title="Print analytics report"
            className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-50 text-slate-700 border border-slate-200 hover:bg-slate-100 transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-slate-600" />
            <span className="hidden sm:inline">Print</span>
          </button>
        </div>
      </div>

      {/* Custom Date Pickers Sub-row */}
      {filters.preset === 'CUSTOM' && (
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
        </div>
      )}
    </div>
  );
};
