/**
 * SalonSys SaaS Platform Portal — Confirm Domain Action Modal
 *
 * Batch 10H: Domain Suspension, Reactivation & Release Safeguards
 */

import React, { useState } from 'react';
import { X, AlertTriangle, ShieldAlert, CheckCircle2, Trash2, Power } from 'lucide-react';
import { SalonDomainMapping } from '../../domain/types/infrastructure';
import { usePlatformStore } from '../../store/PlatformStore';

export type DomainActionType = 'SUSPEND' | 'ACTIVATE' | 'RELEASE';

interface ConfirmActionModalProps {
  domain: SalonDomainMapping | null;
  actionType: DomainActionType | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export const ConfirmActionModal: React.FC<ConfirmActionModalProps> = ({
  domain,
  actionType,
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { state, dispatch } = usePlatformStore();
  const [reason, setReason] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  if (!isOpen || !domain || !actionType) return null;

  const isSuspend = actionType === 'SUSPEND';
  const isActivate = actionType === 'ACTIVATE';
  const isRelease = actionType === 'RELEASE';

  const title = isSuspend
    ? `Suspend Domain: ${domain.domain}`
    : isActivate
    ? `Reactivate Domain: ${domain.domain}`
    : `Release Custom Domain: ${domain.domain}`;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const actor = state.currentPortalUser?.name || 'Super Administrator';
      if (isSuspend) {
        dispatch({
          type: 'SUSPEND_SALON_DOMAIN',
          payload: {
            domainId: domain.id,
            reason: reason.trim() || 'Administrative suspension',
            actor,
          },
        });
      } else if (isActivate) {
        dispatch({
          type: 'ACTIVATE_SALON_DOMAIN',
          payload: {
            domainId: domain.id,
            actor,
          },
        });
      } else if (isRelease) {
        dispatch({
          type: 'RELEASE_SALON_DOMAIN',
          payload: {
            domainId: domain.id,
            reason: reason.trim() || 'Administrative domain release',
            actor,
          },
        });
      }

      setIsSubmitting(false);
      if (onSuccess) onSuccess();
      onClose();
    } catch (err: unknown) {
      setIsSubmitting(false);
      alert(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
      <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-[#FAF8F9] to-white border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                isRelease
                  ? 'bg-rose-100 text-rose-700'
                  : isSuspend
                  ? 'bg-amber-100 text-amber-700'
                  : 'bg-emerald-100 text-emerald-700'
              }`}
            >
              {isRelease ? (
                <Trash2 className="w-5 h-5" />
              ) : isSuspend ? (
                <ShieldAlert className="w-5 h-5" />
              ) : (
                <Power className="w-5 h-5" />
              )}
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">{title}</h3>
              <p className="text-xs text-slate-500">
                Salon: <span className="font-semibold text-slate-700">{domain.tenantName}</span>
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
        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          {/* Isolation Notice Banner */}
          <div
            className={`p-3.5 rounded-xl border flex items-start gap-2.5 ${
              isRelease
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : isSuspend
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-emerald-50 border-emerald-200 text-emerald-900'
            }`}
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold text-xs">
                {isRelease
                  ? 'Permanent Domain Mapping Release'
                  : isSuspend
                  ? 'Temporary Traffic Routing Suspension'
                  : 'Routing Reactivation Confirmation'}
              </p>
              <p className="text-[11px] leading-relaxed">
                {isRelease
                  ? `Releasing ${domain.domain} removes this custom domain binding completely. The salon will immediately revert to its default SaaS subdomain (${domain.tenantSlug}.salonsys.pk). Salon billing, subscriptions, invoices, and Khata ledgers remain 100% unaffected.`
                  : isSuspend
                  ? `Suspending ${domain.domain} halts traffic routing to this custom domain at edge proxies. The salon\'s primary SaaS subdomain (${domain.tenantSlug}.salonsys.pk) and subscription contracts remain active.`
                  : `Reactivating ${domain.domain} will restore edge proxy routing and re-engage active SSL certificate termination.`}
              </p>
            </div>
          </div>

          {(isSuspend || isRelease) && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Reason for {isSuspend ? 'Suspension' : 'Release'} <span className="text-[#B82E69]">*</span>
              </label>
              <textarea
                rows={2}
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={
                  isSuspend
                    ? 'e.g. Client requested temporary brand maintenance or domain re-pointing'
                    : 'e.g. Client branding rebranding or domain ownership transferred'
                }
                className="w-full px-3.5 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#B82E69]/20 focus:border-[#B82E69]"
              />
            </div>
          )}

          {/* Footer Actions */}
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
              disabled={isSubmitting || ((isSuspend || isRelease) && !reason.trim())}
              className={`px-5 py-2 text-xs font-bold text-white rounded-xl transition-all shadow-sm flex items-center gap-2 cursor-pointer disabled:opacity-50 ${
                isRelease
                  ? 'bg-rose-600 hover:bg-rose-700'
                  : isSuspend
                  ? 'bg-amber-600 hover:bg-amber-700'
                  : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              {isSubmitting
                ? 'Processing...'
                : isRelease
                ? 'Confirm & Release Domain'
                : isSuspend
                ? 'Suspend Domain Routing'
                : 'Reactivate Domain Routing'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
