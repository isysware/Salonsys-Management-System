import React, { useState } from 'react';
import {
  Eye,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Shield,
  Clock,
  ArrowUpRight,
  FileQuestion,
} from 'lucide-react';
import { PlatformAuditEvent } from '../../../domain/types';
import {
  formatAuditAction,
  getAuditCategoryMeta,
  getAuditEntityRoute,
} from '../../../domain/selectors/audit';
import { ROLE_META, PortalRole } from '../../../domain/constants/portalUsers';

interface AuditTableProps {
  events: PlatformAuditEvent[];
  onSelectEvent: (event: PlatformAuditEvent) => void;
  onResetFilters: () => void;
}

export const AuditTable: React.FC<AuditTableProps> = ({
  events,
  onSelectEvent,
  onResetFilters,
}) => {
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('salonsys_audit_page_size');
      const parsed = Number(saved);
      return [10, 15, 25, 50, 100].includes(parsed) ? parsed : 15;
    } catch {
      return 15;
    }
  });

  const handlePageSizeChange = (newSize: number) => {
    setPageSize(newSize);
    setCurrentPage(1);
    try {
      localStorage.setItem('salonsys_audit_page_size', String(newSize));
    } catch {
      // ignore
    }
  };

  const totalPages = Math.max(1, Math.ceil(events.length / pageSize));
  const validPage = Math.min(currentPage, totalPages);
  const startIndex = (validPage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, events.length);
  const paginatedEvents = events.slice(startIndex, endIndex);

  const formatTimestamp = (isoString: string) => {
    try {
      const d = new Date(isoString);
      if (isNaN(d.getTime())) return isoString;
      return d.toLocaleString('en-PK', {
        timeZone: 'Asia/Karachi',
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      });
    } catch {
      return isoString;
    }
  };

  const formatSummary = (event: PlatformAuditEvent) => {
    const details = event.details || {};
    if (details.reason) return String(details.reason);
    if (details.tenantName && details.amountPaisa) {
      return `${details.tenantName} — PKR ${(Number(details.amountPaisa) / 100).toLocaleString()}`;
    }
    if (details.tenantName) return String(details.tenantName);
    if (details.domain) return `Domain: ${details.domain}`;
    if (details.planCode) return `Plan: ${details.planCode}`;
    if (details.modifiedSections) {
      return `Updated: ${(details.modifiedSections as string[]).join(', ')}`;
    }
    return 'Administrative transaction logged';
  };

  if (events.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center shadow-sm">
        <div className="w-12 h-12 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-center mx-auto text-slate-400 mb-3">
          <FileQuestion className="w-6 h-6" />
        </div>
        <h3 className="text-sm font-bold text-slate-900 mb-1">No Audit Records Found</h3>
        <p className="text-xs text-slate-500 max-w-sm mx-auto mb-4">
          No forensic audit events matched your search query or filter combination.
        </p>
        <button
          type="button"
          onClick={onResetFilters}
          className="px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#9D2558] to-[#801D48] rounded-xl hover:opacity-95 shadow-sm transition-all cursor-pointer"
        >
          Reset All Filters
        </button>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden flex flex-col justify-between">
      {/* Table Container */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold text-slate-600 uppercase tracking-wider">
              <th className="py-3 px-4 min-w-[170px]">Timestamp (PKT)</th>
              <th className="py-3 px-3 min-w-[160px]">Actor / Role</th>
              <th className="py-3 px-3 min-w-[140px]">Category</th>
              <th className="py-3 px-3 min-w-[180px]">Action</th>
              <th className="py-3 px-3 min-w-[150px]">Target Entity</th>
              <th className="py-3 px-3 min-w-[220px]">Operational Summary</th>
              <th className="py-3 px-4 text-right min-w-[90px]">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {paginatedEvents.map((evt) => {
              const categoryMeta = getAuditCategoryMeta(evt.type);
              const roleMeta = ROLE_META[evt.actorRole as PortalRole] || {
                label: evt.actorRole || 'System',
                badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
              };
              const humanAction = formatAuditAction(evt.action);
              const entityRoute = getAuditEntityRoute(evt.entity, evt.entityId);

              return (
                <tr
                  key={evt.id}
                  className="hover:bg-[#FAF8F9]/60 transition-colors group cursor-pointer"
                  onClick={() => onSelectEvent(evt)}
                >
                  {/* Timestamp */}
                  <td className="py-3 px-4">
                    <div className="font-mono text-[11px] font-semibold text-slate-900 tabular-nums">
                      {formatTimestamp(evt.timestamp)}
                    </div>
                    <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                      ID: {evt.id}
                    </div>
                  </td>

                  {/* Actor & Role */}
                  <td className="py-3 px-3">
                    <div className="font-bold text-slate-900 truncate max-w-[150px]">
                      {evt.actorName || 'Super Administrator'}
                    </div>
                    <div className="mt-1 flex items-center gap-1">
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md border ${roleMeta.badgeClass}`}
                      >
                        {roleMeta.label}
                      </span>
                    </div>
                  </td>

                  {/* Category */}
                  <td className="py-3 px-3">
                    <span
                      className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-md border ${categoryMeta.badgeClass}`}
                    >
                      {categoryMeta.label}
                    </span>
                  </td>

                  {/* Action */}
                  <td className="py-3 px-3">
                    <div className="font-bold text-slate-900">{humanAction}</div>
                    <div className="text-[10px] font-mono text-slate-400 mt-0.5 truncate max-w-[170px]">
                      {evt.action}
                    </div>
                  </td>

                  {/* Target Entity */}
                  <td className="py-3 px-3">
                    <div className="font-bold text-slate-800">{evt.entity}</div>
                    <div className="text-[11px] font-mono text-slate-500 mt-0.5 truncate max-w-[140px]">
                      {evt.entityId}
                    </div>
                  </td>

                  {/* Operational Summary */}
                  <td className="py-3 px-3">
                    <p className="text-slate-600 line-clamp-2 leading-relaxed text-[11px]">
                      {formatSummary(evt)}
                    </p>
                  </td>

                  {/* Inspect Button */}
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectEvent(evt);
                      }}
                      className="px-2.5 py-1 text-xs font-bold text-slate-700 bg-slate-50 hover:bg-[#9D2558]/10 hover:text-[#9D2558] border border-slate-200 rounded-lg transition-all inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Diff</span>
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      <div className="px-4 py-3 bg-slate-50/70 border-t border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500">
        <div className="flex items-center gap-3">
          <span className="tabular-nums font-medium">
            Showing <strong className="text-slate-900">{startIndex + 1}</strong> to{' '}
            <strong className="text-slate-900">{endIndex}</strong> of{' '}
            <strong className="text-slate-900">{events.length.toLocaleString()}</strong> events
          </span>
          <div className="flex items-center gap-1.5">
            <span className="text-[11px]">Page size:</span>
            <select
              value={pageSize}
              onChange={(e) => handlePageSizeChange(Number(e.target.value))}
              aria-label="Audit events per page"
              className="px-2 py-0.5 rounded-lg border border-slate-200 bg-white font-bold text-slate-800 focus:outline-none cursor-pointer"
            >
              <option value={10}>10</option>
              <option value={15}>15</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setCurrentPage(1)}
            disabled={validPage === 1}
            className="p-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed"
            title="First page"
          >
            <ChevronsLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            disabled={validPage === 1}
            className="p-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed"
            title="Previous page"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <span className="px-3 py-1 font-bold text-slate-800 tabular-nums">
            Page {validPage} of {totalPages}
          </span>

          <button
            type="button"
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            disabled={validPage === totalPages}
            className="p-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed"
            title="Next page"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setCurrentPage(totalPages)}
            disabled={validPage === totalPages}
            className="p-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed"
            title="Last page"
          >
            <ChevronsRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
