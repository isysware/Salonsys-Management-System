/**
 * SalonSys SaaS Platform Portal — Map Custom Domain Modal
 *
 * Batch 10H: Hosting, Domains & Infrastructure Management
 */

import React, { useState, useMemo } from 'react';
import { Globe, X, Check, AlertCircle, Copy, CheckCircle2, ShieldCheck } from 'lucide-react';
import { usePlatformStore } from '../../store/PlatformStore';
import { selectSalonDomains } from '../../domain/selectors';
import { validateCustomDomainInput, generateDomainDnsInstructions } from '../../domain/services/infrastructureAdapters';
import { Tenant } from '../../domain/types';

interface MapCustomDomainModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDomainMapped?: (domainName: string) => void;
}

export const MapCustomDomainModal: React.FC<MapCustomDomainModalProps> = ({
  isOpen,
  onClose,
  onDomainMapped,
}) => {
  const { state, dispatch } = usePlatformStore();
  const existingDomains = selectSalonDomains(state);
  const tenants = state.tenants;

  const [selectedTenantId, setSelectedTenantId] = useState<string>(tenants[0]?.id || '');
  const [domainInput, setDomainInput] = useState<string>('');
  const [isPrimary, setIsPrimary] = useState<boolean>(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const selectedTenant = useMemo(
    () => tenants.find((t) => t.id === selectedTenantId) || tenants[0],
    [tenants, selectedTenantId]
  );

  const validation = useMemo(() => {
    if (!domainInput.trim()) {
      return { valid: false, error: 'Enter a domain to see DNS setup instructions' };
    }
    return validateCustomDomainInput(domainInput, selectedTenantId, existingDomains);
  }, [domainInput, selectedTenantId, existingDomains]);

  const previewRecords = useMemo(() => {
    if (!domainInput.trim() || !validation.valid || !selectedTenant) return [];
    return generateDomainDnsInstructions(validation.normalizedDomain || domainInput.trim().toLowerCase(), selectedTenant.slug);
  }, [domainInput, validation, selectedTenant]);

  if (!isOpen) return null;

  const handleCopy = (text: string, field: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validation.valid || !validation.normalizedDomain || !selectedTenant) return;

    try {
      dispatch({
        type: 'MAP_SALON_DOMAIN',
        payload: {
          tenantId: selectedTenant.id,
          domain: validation.normalizedDomain,
          isPrimary,
          actor: state.currentPortalUser?.name || 'Super Administrator',
        },
      });

      if (onDomainMapped) {
        onDomainMapped(validation.normalizedDomain);
      }
      onClose();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
      <div className="w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-[#FAF8F9] to-white border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#B82E69]/10 text-[#B82E69] flex items-center justify-center">
              <Globe className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Map Salon Custom Domain</h3>
              <p className="text-xs text-slate-500">Route salon branded domain to multi-tenant edge cluster</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5 overflow-y-auto flex-1">
          {/* Tenant Selector */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Select Salon Client <span className="text-[#B82E69]">*</span>
            </label>
            <select
              value={selectedTenantId}
              onChange={(e) => setSelectedTenantId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#B82E69]/20 focus:border-[#B82E69]"
            >
              {tenants.map((tenant: Tenant) => (
                <option key={tenant.id} value={tenant.id}>
                  {tenant.name} ({tenant.slug}.salonsys.pk) — Plan: {tenant.contractPlanCode}
                </option>
              ))}
            </select>
          </div>

          {/* Domain Input */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Custom Domain Name (FQDN) <span className="text-[#B82E69]">*</span>
            </label>
            <div className="relative">
              <input
                type="text"
                placeholder="e.g. glowunisex.pk or salon.luxebeauty.com"
                value={domainInput}
                onChange={(e) => setDomainInput(e.target.value)}
                className={`w-full px-3.5 py-2.5 text-sm border rounded-xl focus:outline-none focus:ring-2 transition-all ${
                  domainInput.trim()
                    ? validation.valid
                      ? 'border-emerald-400 focus:ring-emerald-100 pr-10'
                      : 'border-rose-400 focus:ring-rose-100 pr-10'
                    : 'border-slate-300 focus:ring-[#B82E69]/20 focus:border-[#B82E69]'
                }`}
              />
              {domainInput.trim() && (
                <div className="absolute right-3 top-3">
                  {validation.valid ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  ) : (
                    <AlertCircle className="w-5 h-5 text-rose-500" />
                  )}
                </div>
              )}
            </div>

            {/* Validation Message */}
            {domainInput.trim() && (
              <p className={`mt-1.5 text-xs font-medium flex items-center gap-1 ${
                validation.valid ? 'text-emerald-700' : 'text-rose-600'
              }`}>
                {validation.valid ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    Valid domain: <span className="font-bold">{validation.normalizedDomain}</span> is available for mapping.
                  </>
                ) : (
                  <>
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    {validation.error}
                  </>
                )}
              </p>
            )}
          </div>

          {/* Primary Toggle */}
          <div className="flex items-center gap-2.5 bg-slate-50 p-3 rounded-xl border border-slate-200">
            <input
              type="checkbox"
              id="isPrimaryCheckbox"
              checked={isPrimary}
              onChange={(e) => setIsPrimary(e.target.checked)}
              className="w-4 h-4 text-[#B82E69] rounded focus:ring-[#B82E69]/20 cursor-pointer"
            />
            <label htmlFor="isPrimaryCheckbox" className="text-xs text-slate-700 cursor-pointer select-none">
              <span className="font-semibold block text-slate-800">Set as Primary Brand Domain</span>
              Redirect default subdomain ({selectedTenant?.slug}.salonsys.pk) to this custom domain once verified.
            </label>
          </div>

          {/* DNS Preview */}
          {validation.valid && previewRecords.length > 0 && (
            <div className="bg-[#FAF8F9] rounded-xl p-3.5 border border-[#B82E69]/20 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#801D48] flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4" />
                  Required DNS Instructions Preview
                </span>
                <span className="text-[11px] text-slate-500">Add at domain registrar</span>
              </div>

              <div className="space-y-2">
                {previewRecords.slice(0, 2).map((rec, idx) => (
                  <div key={idx} className="bg-white rounded-lg p-2.5 border border-slate-200 text-xs flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-mono font-bold text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded text-[11px] mr-2">
                        {rec.type}
                      </span>
                      <span className="text-slate-600 font-mono text-[11px] mr-1">Host: {rec.host}</span>
                      <span className="text-slate-400">→</span>
                      <span className="text-slate-900 font-mono text-[11px] ml-1 font-semibold truncate">
                        {rec.value || rec.target}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(rec.value || rec.target || '', `rec-${idx}`)}
                      className="px-2 py-1 text-[11px] text-[#B82E69] hover:bg-[#B82E69]/10 rounded flex items-center gap-1 shrink-0 transition-colors"
                    >
                      {copiedField === `rec-${idx}` ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                      {copiedField === `rec-${idx}` ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Footnote on Architecture */}
          <p className="text-[11px] text-slate-500 leading-relaxed">
            Note: SalonSys utilizes a multi-tenant shared edge architecture. Custom domains route through Cloudflare Anycast edge proxies and auto-provision zero-touch Let's Encrypt SSL.
          </p>

          {/* Modal Actions */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!validation.valid}
              className={`px-5 py-2 text-xs font-bold rounded-xl transition-all shadow-sm ${
                validation.valid
                  ? 'bg-gradient-to-r from-[#B82E69] to-[#801D48] text-white hover:opacity-90 cursor-pointer'
                  : 'bg-slate-200 text-slate-400 cursor-not-allowed'
              }`}
            >
              Map Domain & Generate Records
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
