import React, { useState, useMemo } from 'react';
import {
  History,
  ShieldCheck,
  ShieldAlert,
  Info,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Layers,
  Sparkles,
} from 'lucide-react';
import { usePlatformStore } from '../../store/PlatformStore';
import { auditApi } from '../../api/domain';
import { useOptionalAuth } from '../../context/AuthContext';
import {
  selectAuditEvents,
  selectAuditKPIs,
  filterAuditEvents,
  AuditFilterCriteria,
} from '../../domain/selectors/audit';
import {
  selectCurrentPortalUser,
  selectPortalUsers,
  selectHasPermission,
} from '../../domain/selectors';
import { PlatformAuditEvent } from '../../domain/types';
import { ROLE_META, PortalRole } from '../../domain/constants/portalUsers';
import { AuditKPISection } from './components/AuditKPISection';
import { AuditFilterToolbar } from './components/AuditFilterToolbar';
import { AuditTable } from './components/AuditTable';
import { AuditDetailDrawer } from './components/AuditDetailDrawer';
import { exportToCSV, exportToPDF } from '../reports/utils/exportUtils';
import { formatAuditAction, redactSensitiveAuditDetails } from '../../domain/selectors/audit';

export const AuditCenterPage: React.FC = () => {
  const { state, dispatch } = usePlatformStore();
  const auth = useOptionalAuth();
  const fallbackActor = selectCurrentPortalUser(state);
  const currentActor = auth?.user
    ? {
        id: auth.user.id,
        name: auth.user.fullName || auth.user.email || 'Portal User',
        role: (auth.user.roleCode || 'AUDITOR') as PortalRole,
      }
    : fallbackActor;
  const portalUsers = selectPortalUsers(state);

  // RBAC Permission checks
  const canViewAudit = auth ? auth.can('audit_center', 'view') : selectHasPermission(state, 'ADMINISTRATION', 'view');
  const canExportAudit = auth ? auth.can('audit_center', 'export') : selectHasPermission(state, 'ADMINISTRATION', 'export');

  const [backendEvents, setBackendEvents] = useState<PlatformAuditEvent[] | null>(null);

  React.useEffect(() => {
    if (!canViewAudit) return;
    auditApi
      .list()
      .then((res) => {
        if (Array.isArray(res)) {
          setBackendEvents(res as PlatformAuditEvent[]);
        } else if (res && typeof res === 'object' && Array.isArray((res as { items?: unknown[] }).items)) {
          setBackendEvents((res as { items: PlatformAuditEvent[] }).items);
        }
      })
      .catch(() => {});
  }, [canViewAudit]);

  // Filter State
  const [filters, setFilters] = useState<AuditFilterCriteria>({
    search: '',
    type: 'ALL',
    actorRole: 'ALL',
    dateRange: 'ALL',
  });

  // Selected event for detail drawer
  const [selectedEvent, setSelectedEvent] = useState<PlatformAuditEvent | null>(null);

  // Toast feedback
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(
    null
  );

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => setToastMessage(null), 3500);
  };

  // 1. All Audit Events
  const allEvents = useMemo(() => selectAuditEvents(state), [state.auditEvents]);

  // 2. Computed KPIs
  const kpis = useMemo(() => selectAuditKPIs(state), [state.auditEvents]);

  // 3. Filtered Audit Events
  const filteredEvents = useMemo(() => {
    return filterAuditEvents(allEvents, filters, state.simulationSettings?.currentDate || '2026-11-02');
  }, [allEvents, filters, state.simulationSettings?.currentDate]);

  // Handle Reset Filters
  const handleResetFilters = () => {
    setFilters({
      search: '',
      type: 'ALL',
      actorRole: 'ALL',
      dateRange: 'ALL',
    });
    showToast('Filters reset to default view.');
  };

  // Export CSV Handler
  const handleExportCSV = () => {
    if (!canExportAudit) {
      showToast('Export capability restricted for your current portal role.', 'error');
      return;
    }

    try {
      const headers = [
        'Event ID',
        'Timestamp (ISO)',
        'Actor Name',
        'Actor ID',
        'Actor Role',
        'Category',
        'Action Name',
        'Action Enum',
        'Target Entity',
        'Entity ID',
        'Operational Reason',
        'Redacted Payload',
      ];

      const rows = filteredEvents.map((e) => {
        const redacted = redactSensitiveAuditDetails(e.details || {});
        return [
          e.id,
          e.timestamp,
          e.actorName || 'Super Administrator',
          e.actorId || 'usr-system',
          e.actorRole || 'SYSTEM',
          e.type,
          formatAuditAction(e.action),
          e.action,
          e.entity,
          e.entityId,
          String(e.details?.reason || ''),
          JSON.stringify(redacted),
        ];
      });

      const todayStr = state.simulationSettings?.currentDate || '2026-11-02';
      exportToCSV(`salonsys-audit-log-${todayStr}`, headers, rows, {
        title: 'Platform Forensic Audit Trail Statement',
        dateRange: filters.dateRange || 'All Time',
        asOfDate: todayStr,
        generatedBy: `${currentActor.name} (${ROLE_META[currentActor.role].label})`,
      });

      showToast(`Exported ${filteredEvents.length.toLocaleString()} audit records to CSV.`);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    }
  };

  // Export PDF Handler
  const handleExportPDF = () => {
    if (!canExportAudit) {
      showToast('Export capability restricted for your current portal role.', 'error');
      return;
    }

    try {
      const headers = ['Timestamp', 'Actor', 'Category', 'Action', 'Target Entity & ID', 'Summary'];
      const rows = filteredEvents.map((e) => {
        const d = new Date(e.timestamp);
        const dateStr = !isNaN(d.getTime())
          ? d.toLocaleDateString('en-PK', { timeZone: 'Asia/Karachi', day: '2-digit', month: 'short', year: 'numeric' })
          : e.timestamp.slice(0, 10);

        let summary = String(e.details?.reason || '');
        if (!summary && e.details?.tenantName) summary = String(e.details.tenantName);
        if (!summary && e.details?.domain) summary = String(e.details.domain);

        return [
          dateStr,
          `${e.actorName} (${e.actorRole})`,
          e.type.toUpperCase(),
          formatAuditAction(e.action),
          `${e.entity}: ${e.entityId}`,
          summary || 'Logged action',
        ];
      });

      const todayStr = state.simulationSettings?.currentDate || '2026-11-02';
      exportToPDF(
        `salonsys-audit-log-${todayStr}`,
        headers,
        rows,
        {
          title: 'Forensic Audit Trail & Activity Monitoring Statement',
          dateRange: filters.dateRange || 'All Time',
          asOfDate: todayStr,
          generatedBy: `${currentActor.name} (${ROLE_META[currentActor.role].label})`,
        },
        undefined,
        [
          { label: 'Total Events', value: kpis.totalEvents.toLocaleString() },
          { label: 'Security Actions', value: kpis.securityEvents.toLocaleString() },
          { label: 'Financial Modifications', value: kpis.financialEvents.toLocaleString() },
          { label: 'Tenant Lifecycle', value: kpis.tenantEvents.toLocaleString() },
        ]
      );

      showToast(`Generated PDF document with ${filteredEvents.length.toLocaleString()} audit records.`);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    }
  };

  // Print Handler
  const handlePrint = () => {
    window.print();
  };

  // Persona Switcher Component (disabled in live authenticated mode)
  const PersonaSwitcher = auth?.user ? null : (
    <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
      <span className="text-slate-400 font-medium text-[11px]">Active Persona:</span>
      <select
        value={currentActor.id}
        onChange={(e) => {
          dispatch({
            type: 'SWITCH_ACTIVE_DEMO_USER',
            payload: { userId: e.target.value },
          });
          const target = portalUsers.find((u) => u.id === e.target.value);
          showToast(`Switched active session to ${target?.name} (${ROLE_META[target?.role || 'SUPER_ADMIN'].label})`);
        }}
        className="bg-transparent font-bold text-slate-900 focus:outline-none cursor-pointer"
      >
        {portalUsers.map((u) => (
          <option key={u.id} value={u.id}>
            {u.name} ({ROLE_META[u.role].label})
          </option>
        ))}
      </select>
    </div>
  );

  // If user does not have view permission for ADMINISTRATION module
  if (!canViewAudit) {
    return (
      <div className="space-y-6 max-w-7xl mx-auto pb-12 font-sans">
        {/* Header with Switcher */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2.5">
              <span>Platform Forensic Audit Logs</span>
              <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-[#9D2558]/10 text-[#9D2558] border border-[#9D2558]/20">
                Batch 10C
              </span>
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Tamper-evident forensic ledger and platform governance tracking.
            </p>
          </div>
          <div>{PersonaSwitcher}</div>
        </div>

        {/* Access Restricted Alert */}
        <div className="bg-white rounded-2xl border border-rose-200 shadow-sm p-8 text-center max-w-xl mx-auto my-12 space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center mx-auto text-rose-600">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h2 className="text-base font-bold text-slate-900">
            Access Restricted — Audit Inspection Required
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Your currently active portal persona (
            <strong className="text-slate-900">{currentActor.name}</strong> —{' '}
            <span className="font-semibold text-rose-800">{ROLE_META[currentActor.role].label}</span>
            ) does not possess the mandatory <code className="text-[11px] bg-slate-100 px-1 py-0.5 rounded font-mono">ADMINISTRATION:view</code> capability to inspect forensic platform audit trails.
          </p>
          <div className="p-3 bg-slate-50 rounded-xl text-left text-xs text-slate-600 border border-slate-200 space-y-1">
            <span className="font-bold text-slate-800 block text-[11px] uppercase tracking-wider">
              Authorized Governance Roles:
            </span>
            <div className="flex flex-wrap gap-1.5 mt-1">
              <span className="px-2 py-0.5 rounded-md bg-purple-50 text-purple-900 border border-purple-200 font-bold text-[10px]">
                Super Administrator
              </span>
              <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-900 border border-indigo-200 font-bold text-[10px]">
                System Administrator
              </span>
              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 border border-slate-200 font-bold text-[10px]">
                Compliance Auditor
              </span>
            </div>
          </div>
          <p className="text-[11px] text-slate-400">
            Use the active persona switcher in the header to switch to an authorized role for demonstration verification.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12 font-sans">
      {/* 1. Header & Active Persona Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2.5">
            <span>Platform Forensic Audit Logs</span>
            <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-[#9D2558]/10 text-[#9D2558] border border-[#9D2558]/20">
              Batch 10C
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Immutable forensic ledger recording tenant onboarding, billing actions, security updates, and infrastructure changes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {PersonaSwitcher}
        </div>
      </div>

      {/* 2. Simulated Audit Integrity Disclaimer */}
      <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 text-xs text-slate-600 flex items-start gap-3">
        <Info className="w-4 h-4 text-[#9D2558] flex-shrink-0 mt-0.5" />
        <div className="leading-relaxed">
          <strong className="text-slate-900 font-bold">Simulated Forensic Audit Trail:</strong> SalonSys maintains a tamper-evident, append-only audit trail for all multi-tenant SaaS actions. In this client-side demonstration, events are mirrored in canonical local state with sensitive secret masking (<code>••••••••</code>). In production, audit events stream to write-once WORM cloud storage and cryptographic SIEM log sinks.
        </div>
      </div>

      {/* Toast Feedback */}
      {toastMessage && (
        <div
          className={`flex items-center gap-2 px-4 py-3 rounded-2xl text-xs shadow-sm border ${
            toastMessage.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
              : 'bg-rose-50 text-rose-900 border-rose-200'
          }`}
        >
          {toastMessage.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0" />
          )}
          <span>{toastMessage.text}</span>
        </div>
      )}

      {/* 3. Top 4 Rose Velvet KPI Cards */}
      <AuditKPISection kpis={kpis} />

      {/* 4. Multi-dimensional Filter Toolbar */}
      <AuditFilterToolbar
        filters={filters}
        onFilterChange={setFilters}
        onResetFilters={handleResetFilters}
        onExportCSV={handleExportCSV}
        onExportPDF={handleExportPDF}
        onPrint={handlePrint}
        canExport={canExportAudit}
        totalFilteredCount={filteredEvents.length}
      />

      {/* 5. Unified Audit History Table */}
      <AuditTable
        events={filteredEvents}
        onSelectEvent={setSelectedEvent}
        onResetFilters={handleResetFilters}
      />

      {/* 6. Event Details Slide-over Drawer */}
      <AuditDetailDrawer
        event={selectedEvent}
        onClose={() => setSelectedEvent(null)}
      />
    </div>
  );
};

export default AuditCenterPage;
