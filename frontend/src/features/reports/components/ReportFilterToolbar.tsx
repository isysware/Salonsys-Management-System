/**
 * SalonSys SaaS Platform Portal — Standard Report Filter Toolbar
 *
 * Provides a standardized filter suite for all 6 dedicated business reports:
 * - Date presets: Today, Yesterday, This Month, Last Month, This Year, All Time, Custom Range
 * - Explicit start/end date inputs
 * - Search bar and secondary filter slots
 * - Export CSV and Print/PDF actions
 */

import React from 'react';
import {
  Calendar,
  Search,
  Filter,
  Download,
  Printer,
  ChevronDown,
  FileSpreadsheet,
} from 'lucide-react';
import { ReportDatePreset, ReportDateFilter } from '../../../domain/types';

export interface ReportFilterToolbarProps {
  filter: ReportDateFilter;
  onFilterChange: (next: ReportDateFilter) => void;
  searchTerm?: string;
  onSearchChange?: (val: string) => void;
  searchPlaceholder?: string;
  onExportExcel?: () => void;
  onExportPDF?: () => void;
  onExportCSV?: () => void;
  onPrint?: () => void;
  children?: React.ReactNode; // Optional extra select dropdowns
}

export function ReportFilterToolbar({
  filter,
  onFilterChange,
  searchTerm,
  onSearchChange,
  searchPlaceholder = 'Search report data...',
  onExportExcel,
  onExportPDF,
  onExportCSV,
  onPrint,
  children,
}: ReportFilterToolbarProps) {
  const handlePresetSelect = (preset: ReportDatePreset) => {
    onFilterChange({
      ...filter,
      preset,
    });
  };

  const handleStartDateChange = (startDate: string) => {
    onFilterChange({
      ...filter,
      preset: 'CUSTOM',
      startDate,
    });
  };

  const handleEndDateChange = (endDate: string) => {
    onFilterChange({
      ...filter,
      preset: 'CUSTOM',
      endDate,
    });
  };

  const presets: { value: ReportDatePreset; label: string }[] = [
    { value: 'TODAY', label: 'Today' },
    { value: 'YESTERDAY', label: 'Yesterday' },
    { value: 'THIS_WEEK', label: 'This Week' },
    { value: 'THIS_MONTH', label: 'This Month' },
    { value: 'LAST_MONTH', label: 'Last Month' },
    { value: 'THIS_YEAR', label: 'This Year' },
    { value: 'ALL_TIME', label: 'All Time' },
    { value: 'CUSTOM', label: 'Custom' },
  ];

  return (
    <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm space-y-3 font-sans min-w-0">
      {/* Top Row: Date Presets & Export Actions */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 min-w-0">
        {/* Date Preset Pills */}
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          {presets.map((p) => {
            const isSelected = filter.preset === p.value;
            return (
              <button
                key={p.value}
                type="button"
                onClick={() => handlePresetSelect(p.value)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${isSelected
                    ? 'bg-[#9D2558] text-white shadow-sm shadow-[#9D2558]/20'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        {/* Export Actions: Excel (.xlsx), PDF (.pdf), CSV, Print */}
        <div className="flex flex-wrap items-center gap-2 self-start xl:self-auto shrink-0">
          {onExportExcel && (
            <button
              type="button"
              onClick={onExportExcel}
              className="px-3 py-1.5 rounded-xl border border-emerald-200 bg-emerald-50/60 hover:bg-emerald-100 text-emerald-800 text-xs font-bold shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
              title="Download Microsoft Excel Spreadsheet (.xlsx)"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>Excel (.xlsx)</span>
            </button>
          )}

          {onExportPDF && (
            <button
              type="button"
              onClick={onExportPDF}
              className="px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50/60 hover:bg-rose-100 text-rose-800 text-xs font-bold shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
              title="Download Official PDF Document (.pdf)"
            >
              <Download className="w-3.5 h-3.5 text-rose-600" />
              <span>PDF (.pdf)</span>
            </button>
          )}

          {onExportCSV && (
            <button
              type="button"
              onClick={onExportCSV}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
              title="Download Plain CSV Text File (.csv)"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              <span>CSV</span>
            </button>
          )}

          {onPrint && (
            <button
              type="button"
              onClick={onPrint}
              className="px-3.5 py-1.5 rounded-xl bg-[#9D2558] hover:bg-[#801D48] text-white text-xs font-bold shadow-md shadow-[#9D2558]/20 transition-all flex items-center gap-1.5 cursor-pointer"
              title="Open Printable Official Statement"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
          )}
        </div>
      </div>

      {/* Bottom Row: Date Pickers, Custom Dropdown Filters & Search */}
      <div className="pt-2 border-t border-slate-100 flex flex-col xl:flex-row xl:items-center justify-between gap-3 min-w-0">
        {/* Custom Start & End Date Inputs */}
        <div className="flex items-center gap-2 flex-wrap text-xs text-slate-600 min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-[11px] uppercase tracking-wider text-slate-500">From:</span>
            <input
              type="date"
              value={filter.startDate || ''}
              onChange={(e) => handleStartDateChange(e.target.value)}
              className="p-1.5 rounded-xl border border-slate-200 bg-white font-mono text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <span className="font-bold text-[11px] uppercase tracking-wider text-slate-500">To:</span>
            <input
              type="date"
              value={filter.endDate || ''}
              onChange={(e) => handleEndDateChange(e.target.value)}
              className="p-1.5 rounded-xl border border-slate-200 bg-white font-mono text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
            />
          </div>

          {/* Extra Dropdown Slots */}
          {children && (
            <div className="flex items-center gap-2 flex-wrap min-w-0">
              {children}
            </div>
          )}
        </div>

        {/* Free-text Search */}
        {onSearchChange && (
          <div className="relative w-full xl:w-64 shrink-0">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm || ''}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-full text-xs pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
            />
          </div>
        )}
      </div>
    </div>
  );
}
