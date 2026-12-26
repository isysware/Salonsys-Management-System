/**
 * SalonSys SaaS Platform Portal — DNS Setup & Verification Instructions Modal
 *
 * Batch 10H: Hosting, Domains & Infrastructure Management
 */

import React, { useState } from 'react';
import {
  X,
  Copy,
  Check,
  ShieldCheck,
  AlertTriangle,
  RefreshCw,
  ExternalLink,
  Lock,
  Server,
} from 'lucide-react';
import { SalonDomainMapping } from '../../domain/types/infrastructure';
import { usePlatformStore } from '../../store/PlatformStore';

interface DnsInstructionsModalProps {
  domain: SalonDomainMapping | null;
  isOpen: boolean;
  onClose: () => void;
  onVerified?: () => void;
}

export const DnsInstructionsModal: React.FC<DnsInstructionsModalProps> = ({
  domain,
  isOpen,
  onClose,
  onVerified,
}) => {
  const { state, dispatch } = usePlatformStore();
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState<boolean>(false);
  const [verificationFeedback, setVerificationFeedback] = useState<string | null>(null);

  if (!isOpen || !domain) return null;

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleRunVerification = () => {
    setIsVerifying(true);
    setVerificationFeedback(null);

    setTimeout(() => {
      try {
        dispatch({
          type: 'VERIFY_SALON_DOMAIN_DNS',
          payload: {
            domainId: domain.id,
            actor: state.currentPortalUser?.name || 'Super Administrator',
          },
        });
        setIsVerifying(false);
        setVerificationFeedback('DNS records verified successfully! Let\'s Encrypt SSL active.');
        if (onVerified) {
          onVerified();
        }
      } catch (err: unknown) {
        setIsVerifying(false);
        setVerificationFeedback(err instanceof Error ? err.message : String(err));
      }
    }, 800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
      <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-[#FAF8F9] to-white border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#B82E69]/10 text-[#B82E69] flex items-center justify-center">
              <Server className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-slate-900">{domain.domain}</h3>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                    domain.verificationStatus === 'VERIFIED'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-amber-50 text-amber-700 border-amber-200'
                  }`}
                >
                  {domain.verificationStatus}
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-[#9D2558] border border-[#9D2558]/20">
                  Demo Sandbox Mode
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Salon: <span className="font-semibold text-slate-700">{domain.tenantName}</span> • Assigned Edge Cluster: Vercel Anycast Edge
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
        <div className="p-6 space-y-5 overflow-y-auto flex-1">
          {/* SSL Status Card */}
          <div className="bg-[#FAF8F9] rounded-xl p-4 border border-[#B82E69]/20 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <Lock className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-bold text-slate-800">
                  Automated Edge SSL/TLS Certificate: {domain.sslStatus}
                </p>
                <p className="text-[11px] text-slate-500">
                  {domain.sslExpiresAt
                    ? `Issued by Let's Encrypt Authority. Valid until ${domain.sslExpiresAt}`
                    : 'Auto-provisions instantly once DNS CNAME or TXT record propagates'}
                </p>
              </div>
            </div>
            <div className="text-right">
              <span className="text-[11px] font-mono text-slate-500">
                Provider: Cloudflare / Vercel Edge
              </span>
            </div>
          </div>

          {/* DNS Records Table */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#B82E69]" />
                Required DNS Records
              </h4>
              <span className="text-[11px] text-slate-500">TTL: 300s / 5 mins (recommended)</span>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-200">
              {(domain.expectedDnsRecords || domain.expectedRecords || []).map((record, index) => (
                <div key={index} className="p-3.5 bg-white hover:bg-slate-50 transition-colors">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold bg-[#B82E69]/10 text-[#801D48] px-2 py-0.5 rounded border border-[#B82E69]/20">
                        {record.type}
                      </span>
                      <span className="text-xs font-medium text-slate-700">{record.purpose}</span>
                    </div>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                        record.status === 'VERIFIED' || record.isConfigured
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-amber-50 text-amber-700 border-amber-200'
                      }`}
                    >
                      {record.status || (record.isConfigured ? 'VERIFIED' : 'UNVERIFIED')}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono">
                    {/* Host Field */}
                    <div className="bg-slate-50 rounded-lg p-2 border border-slate-200 flex items-center justify-between">
                      <div className="min-w-0 pr-2">
                        <span className="text-[10px] uppercase font-sans text-slate-400 block font-semibold">
                          Host / Name
                        </span>
                        <span className="text-slate-800 font-bold truncate block">{record.host}</span>
                      </div>
                      <button
                        onClick={() => handleCopy(record.host, `host-${index}`)}
                        className="p-1 text-slate-400 hover:text-slate-700 rounded hover:bg-white"
                        title="Copy Host"
                      >
                        {copiedKey === `host-${index}` ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>

                    {/* Value Field */}
                    <div className="bg-slate-50 rounded-lg p-2 border border-slate-200 flex items-center justify-between">
                      <div className="min-w-0 pr-2">
                        <span className="text-[10px] uppercase font-sans text-slate-400 block font-semibold">
                          Target / Value
                        </span>
                        <span className="text-slate-800 font-bold truncate block">{record.value || record.target}</span>
                      </div>
                      <button
                        onClick={() => handleCopy(record.value || record.target || '', `target-${index}`)}
                        className="p-1 text-slate-400 hover:text-slate-700 rounded hover:bg-white"
                        title="Copy Target"
                      >
                        {copiedKey === `target-${index}` ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Verification Feedback Banner */}
          {verificationFeedback && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-2 text-xs text-emerald-800 font-medium">
              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{verificationFeedback}</span>
            </div>
          )}

          {/* Registrar Instructions Accordion / Explainer */}
          <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 text-xs text-slate-600 space-y-2">
            <h5 className="font-bold text-slate-800">How to configure at your registrar:</h5>
            <ol className="list-decimal list-inside space-y-1 text-slate-600">
              <li>Log in to your domain registrar (Namecheap, GoDaddy, Cloudflare, etc.).</li>
              <li>Navigate to Advanced DNS / DNS Management for <strong>{domain.domain}</strong>.</li>
              <li>Add the CNAME or A records specified above.</li>
              <li>DNS changes typically propagate within 5-15 minutes across worldwide Anycast resolvers.</li>
            </ol>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
          <span className="text-xs text-slate-500">
            Last checked: {domain.verifiedAt || 'Pending verification'}
          </span>
          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-200 rounded-xl transition-colors"
            >
              Close
            </button>
            <button
              onClick={handleRunVerification}
              disabled={isVerifying}
              className="px-5 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#B82E69] to-[#801D48] hover:opacity-90 rounded-xl transition-all shadow-sm flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isVerifying ? 'animate-spin' : ''}`} />
              {isVerifying ? 'Querying DNS Resolvers...' : 'Verify DNS & Provision SSL'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
