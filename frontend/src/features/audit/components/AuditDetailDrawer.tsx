import React, { useState } from 'react';
import {
  X,
  Copy,
  Check,
  ShieldAlert,
  ArrowUpRight,
  Clock,
  User,
  Layers,
  Code,
  List,
  AlertCircle,
  FileCheck2,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { PlatformAuditEvent } from '../../../domain/types';
import {
  formatAuditAction,
  getAuditCategoryMeta,
  getAuditEntityRoute,
  redactSensitiveAuditDetails,
} from '../../../domain/selectors/audit';
import { ROLE_META, PortalRole } from '../../../domain/constants/portalUsers';

interface AuditDetailDrawerProps {
  event: PlatformAuditEvent | null;
  onClose: () => void;
}

export const AuditDetailDrawer: React.FC<AuditDetailDrawerProps> = ({ event, onClose }) => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'structured' | 'json'>('structured');
  const [isCopied, setIsCopied] = useState(false);
  const [isJsonCopied, setIsJsonCopied] = useState(false);

  if (!event) return null;

  const categoryMeta = getAuditCategoryMeta(event.type);
  const roleMeta = ROLE_META[event.actorRole as PortalRole] || {
    label: event.actorRole || 'System',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  };
  const humanAction = formatAuditAction(event.action);
  const entityRoute = getAuditEntityRoute(event.entity, event.entityId);

  // Apply sensitive redaction to details payload
  const redactedDetails = redactSensitiveAuditDetails(event.details || {});

  const handleCopyId = () => {
    navigator.clipboard.writeText(event.id);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };

  const handleCopyJson = () => {
    navigator.clipboard.writeText(JSON.stringify(redactedDetails, null, 2));
    setIsJsonCopied(true);
    setTimeout(() => setIsJsonCopied(false), 2000);
  };

  const formatTimestamp = (isoString: string) => {
    try {
      const d = new Date(isoString);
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

  // Helper to render structured key-values
  const renderDetailValue = (key: string, val: unknown): React.ReactNode => {
    if (val === null || val === undefined) {
      return <span className="text-slate-400 italic">null</span>;
    }

    if (val === '••••••••') {
      return (
        <span className="font-mono text-xs px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 font-bold">
          •••••••• (Redacted)
        </span>
      );
    }

    if (typeof val === 'boolean') {
      return (
        <span
          className={`font-mono text-xs px-2 py-0.5 rounded font-bold ${
            val ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'
          }`}
        >
          {val ? 'TRUE' : 'FALSE'}
        </span>
      );
    }

    if (typeof val === 'number') {
      if (key.toLowerCase().endsWith('paisa')) {
        const pkr = val / 100;
        return (
          <span className="font-mono text-xs text-slate-900 font-bold tabular-nums">
            PKR {pkr.toLocaleString()} ({val.toLocaleString()} paisa)
          </span>
        );
      }
      return <span className="font-mono text-xs text-slate-900 tabular-nums">{val}</span>;
    }

    if (typeof val === 'object') {
      return (
        <pre className="font-mono text-[11px] bg-slate-50 p-2 rounded-lg border border-slate-200 text-slate-800 overflow-x-auto">
          {JSON.stringify(val, null, 2)}
        </pre>
      );
    }

    return <span className="text-xs text-slate-900 break-all">{String(val)}</span>;
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      {/* Slide-over Content Drawer */}
      <div className="relative w-full max-w-2xl bg-white shadow-2xl h-full flex flex-col justify-between z-10 font-sans border-l border-slate-200">
        {/* Drawer Header */}
        <div className="p-6 border-b border-slate-200 flex items-start justify-between bg-slate-50/50">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${categoryMeta.badgeClass}`}
              >
                {categoryMeta.label}
              </span>
              <span className="text-xs text-slate-400 font-mono">
                {event.id}
              </span>
              <button
                type="button"
                onClick={handleCopyId}
                className="text-slate-400 hover:text-slate-600 p-0.5 transition-colors"
                title="Copy Event ID"
              >
                {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
            <h2 className="text-lg font-bold text-slate-900 tracking-tight">
              {humanAction}
            </h2>
            <p className="text-xs text-slate-500 font-mono mt-0.5">
              Action: <strong className="text-slate-700">{event.action}</strong>
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Drawer Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Cryptographic Redaction Notice */}
          <div className="p-3.5 rounded-xl bg-purple-50/60 border border-purple-200 text-xs text-purple-900 flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 text-purple-700 flex-shrink-0 mt-0.5" />
            <div className="leading-relaxed">
              <strong>Redaction Policy Enforced:</strong> All sensitive credentials, tokens, verification secrets, and passwords in this payload are masked (<code>••••••••</code>) before presentation and export.
            </div>
          </div>

          {/* Forensic Metadata Coordinates */}
          <div className="bg-slate-50 rounded-2xl border border-slate-200 p-4 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              <span>Forensic Coordinates</span>
            </h3>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-slate-400 text-[11px] block">Actor Name:</span>
                <span className="font-bold text-slate-900">{event.actorName || 'Super Administrator'}</span>
              </div>
              <div>
                <span className="text-slate-400 text-[11px] block">Actor Role:</span>
                <span
                  className={`inline-block mt-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-md border ${roleMeta.badgeClass}`}
                >
                  {roleMeta.label}
                </span>
              </div>
              <div>
                <span className="text-slate-400 text-[11px] block">Actor ID:</span>
                <span className="font-mono text-slate-700">{event.actorId || 'usr-system'}</span>
              </div>
              <div>
                <span className="text-slate-400 text-[11px] block">Timestamp (PKT):</span>
                <span className="font-mono text-slate-900 font-bold tabular-nums">
                  {formatTimestamp(event.timestamp)}
                </span>
              </div>
              <div>
                <span className="text-slate-400 text-[11px] block">Target Entity:</span>
                <span className="font-bold text-slate-900">{event.entity}</span>
              </div>
              <div>
                <span className="text-slate-400 text-[11px] block">Entity Identifier:</span>
                <span className="font-mono text-slate-800 font-bold truncate block">
                  {event.entityId}
                </span>
              </div>
            </div>
          </div>

          {/* Operational Justification / Reason */}
          {Boolean(event.details?.reason) && (
            <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                <AlertCircle className="w-4 h-4 text-amber-700" />
                <span>Operational Justification</span>
              </div>
              <p className="text-xs text-amber-950 font-medium leading-relaxed italic bg-white/60 p-2.5 rounded-xl border border-amber-200/60">
                "{String(event.details.reason)}"
              </p>
            </div>
          )}

          {/* Payload View Tabs */}
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('structured')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                    activeTab === 'structured'
                      ? 'bg-[#9D2558] text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  <span>Structured Attributes</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('json')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                    activeTab === 'json'
                      ? 'bg-[#9D2558] text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Code className="w-3.5 h-3.5" />
                  <span>Raw JSON Payload</span>
                </button>
              </div>

              {activeTab === 'json' && (
                <button
                  type="button"
                  onClick={handleCopyJson}
                  className="px-2.5 py-1 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center gap-1 transition-colors"
                >
                  {isJsonCopied ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-600" />
                      <span className="text-emerald-700">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Copy JSON</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {/* Tab 1: Structured Attributes */}
            {activeTab === 'structured' && (
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden divide-y divide-slate-100">
                {Object.keys(redactedDetails).length === 0 ? (
                  <div className="p-4 text-center text-xs text-slate-400">
                    No additional metadata attached to this audit record.
                  </div>
                ) : (
                  Object.entries(redactedDetails).map(([key, val]) => (
                    <div
                      key={key}
                      className="p-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-2 hover:bg-slate-50/50 transition-colors"
                    >
                      <span className="font-mono text-xs font-semibold text-slate-600 shrink-0 min-w-[160px]">
                        {key}
                      </span>
                      <div className="flex-1 text-left sm:text-right">
                        {renderDetailValue(key, val)}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Tab 2: Raw JSON */}
            {activeTab === 'json' && (
              <pre className="p-4 rounded-2xl bg-slate-900 text-slate-100 font-mono text-xs leading-relaxed overflow-x-auto max-h-[350px]">
                {JSON.stringify(redactedDetails, null, 2)}
              </pre>
            )}
          </div>
        </div>

        {/* Drawer Footer Actions */}
        <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
          {entityRoute ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                navigate(entityRoute);
              }}
              className="px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#9D2558] to-[#801D48] hover:opacity-95 rounded-xl shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <span>Inspect {event.entity}</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <div className="text-xs text-slate-400 italic">No direct navigation target for {event.entity}</div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-xl transition-all cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
