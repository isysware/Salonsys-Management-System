/**
 * SalonSys SaaS Platform Portal — Printable Official Report Modal
 *
 * Renders an official printable report document formatted for printing/PDF:
 * - Verified configured corporate header (no unverified addresses or details)
 * - Active reporting date range and filter metadata
 * - High-density tabular layout with grand totals and double-underline styling
 * - Dual signature authorization block
 */

import React from 'react';
import {
  Printer,
  X,
  FileText,
  Building2,
  Calendar,
  CheckCircle2,
  Download,
  FileSpreadsheet,
} from 'lucide-react';
import { CONFIGURED_COMPANY_PROFILE, CompanyProfile } from '../../../domain/constants/companyProfile';

export interface ReportExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  periodLabel: string;
  asOfDate?: string;
  summaryKPIs?: { label: string; value: string }[];
  headers: string[];
  rows: (string | number)[][];
  grandTotals?: (string | number)[];
  onDownloadPDF?: () => void;
  onDownloadExcel?: () => void;
  onDownloadCSV?: () => void;
  companyProfile?: CompanyProfile;
}

export function ReportExportModal({
  isOpen,
  onClose,
  title,
  periodLabel,
  asOfDate,
  summaryKPIs,
  headers,
  rows,
  grandTotals,
  onDownloadPDF,
  onDownloadExcel,
  onDownloadCSV,
  companyProfile,
}: ReportExportModalProps) {
  if (!isOpen) return null;

  const profile = companyProfile || CONFIGURED_COMPANY_PROFILE;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md overflow-y-auto print:p-0 print:bg-white print:static">
      <div className="relative w-full max-w-5xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-auto print:shadow-none print:border-none print:max-w-full">
        {/* Top Control Bar (Hidden in Print) */}
        <div className="px-6 py-4 bg-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-[#9D2558] text-white flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold">{title}</h3>
              <p className="text-[11px] text-slate-300">
                Official Business & Financial Statement • {periodLabel}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {onDownloadExcel && (
              <button
                type="button"
                onClick={onDownloadExcel}
                className="px-3 py-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
                title="Download genuine Excel workbook (.xlsx)"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                <span>Excel (.xlsx)</span>
              </button>
            )}

            {onDownloadPDF && (
              <button
                type="button"
                onClick={onDownloadPDF}
                className="px-3 py-1.5 rounded-xl border border-rose-500/40 bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
                title="Download genuine vector PDF document (.pdf)"
              >
                <Download className="w-3.5 h-3.5 text-rose-400" />
                <span>PDF (.pdf)</span>
              </button>
            )}

            {onDownloadCSV && (
              <button
                type="button"
                onClick={onDownloadCSV}
                className="px-3 py-1.5 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
                title="Download RFC 4180 CSV (.csv)"
              >
                <Download className="w-3.5 h-3.5 text-slate-400" />
                <span>CSV</span>
              </button>
            )}

            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-2 rounded-xl bg-[#9D2558] hover:bg-[#801D48] text-white text-xs font-bold shadow-md transition-all flex items-center gap-2 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print Statement</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Document Body */}
        <div className="p-8 sm:p-12 space-y-6 text-slate-900 font-sans print:p-0">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b pb-6 border-slate-200">
            <div>
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-[#9D2558]" />
                <h1 className="text-xl font-bold tracking-tight text-slate-900 uppercase">
                  {profile.legalName}
                </h1>
              </div>
              <p className="text-xs text-slate-600 mt-1 font-medium">
                {profile.tradeName} — {profile.operatingPortal}
              </p>
              <p className="text-xs text-slate-500 font-mono">
                {profile.supportEmail} • {profile.country}
              </p>
            </div>

            <div className="sm:text-right space-y-1">
              <div className="inline-block px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-rose-50 text-[#9D2558] border border-rose-200">
                {title}
              </div>
              <p className="text-xs text-slate-600">
                Reporting Window: <strong className="font-mono">{periodLabel}</strong>
              </p>
              {asOfDate && (
                <p className="text-xs text-slate-500">
                  As-Of Cutoff: <strong className="font-mono">{asOfDate}</strong>
                </p>
              )}
              <p className="text-[11px] text-slate-400">
                Generated: {new Date().toISOString().slice(0, 10)} by Super Administrator
              </p>
            </div>
          </div>

          {/* KPI Strip (if provided) */}
          {summaryKPIs && summaryKPIs.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {summaryKPIs.map((kpi) => (
                <div key={kpi.label} className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-xs">
                  <div className="text-[10px] uppercase font-bold text-slate-500">{kpi.label}</div>
                  <div className="text-base font-bold font-mono text-slate-900 mt-1 tabular-nums">{kpi.value}</div>
                </div>
              ))}
            </div>
          )}

          {/* Table */}
          <div className="border border-slate-200 rounded-2xl overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200 uppercase tracking-wider text-[11px]">
                  {headers.map((h, i) => (
                    <th key={i} className="py-2.5 px-3">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={headers.length} className="py-8 text-center text-slate-400">
                      No records match the active report filters.
                    </td>
                  </tr>
                ) : (
                  rows.map((row, rIndex) => (
                    <tr key={rIndex} className="hover:bg-slate-50/50">
                      {row.map((cell, cIndex) => (
                        <td key={cIndex} className="py-2 px-3 font-medium text-slate-800">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
              {grandTotals && grandTotals.length > 0 && (
                <tfoot>
                  <tr className="bg-slate-900 text-white font-bold text-xs border-t-2 border-slate-900">
                    {grandTotals.map((t, i) => (
                      <td key={i} className="py-2.5 px-3 font-mono tabular-nums border-b-4 border-double border-emerald-400">
                        {t}
                      </td>
                    ))}
                  </tr>
                </tfoot>
              )}
            </table>
          </div>

          {/* Signatures */}
          <div className="pt-8 border-t border-slate-200 grid grid-cols-2 gap-8 text-center text-xs text-slate-600">
            <div>
              <div className="border-b border-slate-300 w-48 mx-auto mb-2" />
              <p className="font-bold text-slate-800">Prepared By</p>
              <p className="text-[11px]">Reporting Analyst / Finance Controller</p>
            </div>
            <div>
              <div className="border-b border-slate-300 w-48 mx-auto mb-2" />
              <p className="font-bold text-slate-800">Approved By</p>
              <p className="text-[11px]">Chief Financial Officer</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
