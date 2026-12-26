/**
 * SalonSys SaaS Platform Portal — Configure & Inspect Provider Modal
 *
 * Batch 10H: Hosting, Domains & Infrastructure Management
 */

import React, { useState } from 'react';
import {
  X,
  Server,
  Activity,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  ShieldCheck,
  Cpu,
  Info,
} from 'lucide-react';
import { InfrastructureProvider } from '../../domain/types/infrastructure';
import { usePlatformStore } from '../../store/PlatformStore';
import { simulateProviderDiagnostic, MockConnectionDiagnostic } from '../../domain/services/infrastructureAdapters';

interface ConfigureProviderModalProps {
  provider: InfrastructureProvider | null;
  isOpen: boolean;
  onClose: () => void;
  onConnectionTested?: () => void;
}

export const ConfigureProviderModal: React.FC<ConfigureProviderModalProps> = ({
  provider,
  isOpen,
  onClose,
  onConnectionTested,
}) => {
  const { state, dispatch } = usePlatformStore();
  const [isTesting, setIsTesting] = useState<boolean>(false);
  const [diagnosticResult, setDiagnosticResult] = useState<MockConnectionDiagnostic | null>(null);

  if (!isOpen || !provider) return null;

  const handleTestConnection = () => {
    setIsTesting(true);
    setDiagnosticResult(null);

    setTimeout(() => {
      const result = simulateProviderDiagnostic(provider);
      setDiagnosticResult(result);
      setIsTesting(false);

      dispatch({
        type: 'TEST_PROVIDER_CONNECTION',
        payload: {
          providerId: provider.id,
          actor: state.currentPortalUser?.name || 'Super Administrator',
        },
      });

      if (onConnectionTested) {
        onConnectionTested();
      }
    }, 700);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
      <div className="w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-[#FAF8F9] to-white border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#B82E69]/10 text-[#B82E69] flex items-center justify-center">
              <Server className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-slate-900">{provider.name}</h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                  {provider.providerType}
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                  Demo Simulation Mode • No Live External API
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Environment: <span className="font-semibold text-slate-700">{provider.environment}</span> • Account: {provider.accountLabel}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5 overflow-y-auto flex-1 text-xs">
          {/* Mock Transparency Alert */}
          <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3.5 flex items-start gap-2.5 text-amber-900">
            <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold text-xs text-amber-950">Zero-Secret Client-Side Architecture</p>
              <p className="text-[11px] text-amber-800 leading-relaxed">
                In compliance with strict platform security guidelines, no production API tokens, private keys, or credentials are stored or evaluated on the frontend client. Diagnostic pings use mock connection simulation with realistic latency profiles.
              </p>
            </div>
          </div>

          {/* Provider Roles */}
          <div>
            <h4 className="font-bold text-slate-900 uppercase tracking-wider text-[11px] mb-2">
              Assigned Operational Roles
            </h4>
            <div className="flex flex-wrap gap-2">
              {provider.roles.map((role) => (
                <span
                  key={role}
                  className="px-2.5 py-1 rounded-lg bg-[#FAF8F9] text-[#801D48] border border-[#B82E69]/20 font-semibold text-[11px]"
                >
                  {role.replace('_', ' ')}
                </span>
              ))}
            </div>
          </div>

          {/* Demo Metadata */}
          <div>
            <h4 className="font-bold text-slate-900 uppercase tracking-wider text-[11px] mb-2">
              Configuration Coordinates & Metadata
            </h4>
            <div className="bg-slate-50 border border-slate-200 rounded-xl divide-y divide-slate-200 font-mono text-[11px]">
              <div className="p-2.5 flex items-center justify-between">
                <span className="text-slate-500 font-sans">API Endpoint</span>
                <span className="text-slate-800 font-bold">{provider.apiEndpoint || 'Edge Gateway / Native'}</span>
              </div>
              {provider.configMetadata &&
                Object.entries(provider.configMetadata).map(([key, val]) => (
                  <div key={key} className="p-2.5 flex items-center justify-between gap-4">
                    <span className="text-slate-500 font-sans shrink-0">{key}</span>
                    <span className="text-slate-800 truncate text-right font-medium">{val}</span>
                  </div>
                ))}
              <div className="p-2.5 flex items-center justify-between">
                <span className="text-slate-500 font-sans">Last Verified</span>
                <span className="text-slate-800 font-medium">{provider.lastVerifiedAt || 'Never'}</span>
              </div>
            </div>
          </div>

          {/* Diagnostic Result */}
          {diagnosticResult && (
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl space-y-2 animate-fadeIn">
              <div className="flex items-center justify-between">
                <span className="font-bold text-emerald-900 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  Diagnostic Ping Succeeded
                </span>
                <span className="font-mono text-xs font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded">
                  {diagnosticResult.latencyMs}ms RTT
                </span>
              </div>
              <p className="text-[11px] text-emerald-800">{diagnosticResult.details}</p>
              <div className="text-[10px] text-emerald-700 flex items-center gap-1">
                <Cpu className="w-3.5 h-3.5" />
                <span>Responsive Edge Nodes: {diagnosticResult.edgeRegions.join(', ')}</span>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-200 rounded-xl transition-colors"
          >
            Dismiss
          </button>
          <button
            onClick={handleTestConnection}
            disabled={isTesting}
            className="px-5 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#B82E69] to-[#801D48] hover:opacity-90 rounded-xl transition-all shadow-sm flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isTesting ? 'animate-spin' : ''}`} />
            {isTesting ? 'Pinging Provider API...' : 'Run Connectivity Diagnostic'}
          </button>
        </div>
      </div>
    </div>
  );
};
