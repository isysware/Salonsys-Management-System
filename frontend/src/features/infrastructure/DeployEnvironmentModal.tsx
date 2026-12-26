/**
 * SalonSys SaaS Platform Portal — Deploy Environment Rollout Modal
 *
 * Batch 10H: Hosting, Domains & Infrastructure Management
 */

import React, { useState } from 'react';
import { X, Rocket, Check, GitCommit, AlertTriangle } from 'lucide-react';
import { HostingEnvironment } from '../../domain/types/infrastructure';
import { usePlatformStore } from '../../store/PlatformStore';

interface DeployEnvironmentModalProps {
  environment: HostingEnvironment | null;
  isOpen: boolean;
  onClose: () => void;
  onDeployed?: () => void;
}

export const DeployEnvironmentModal: React.FC<DeployEnvironmentModalProps> = ({
  environment,
  isOpen,
  onClose,
  onDeployed,
}) => {
  const { state, dispatch } = usePlatformStore();
  const [releaseTag, setReleaseTag] = useState<string>('v2.4.2-patch1');
  const [notes, setNotes] = useState<string>('Batch 10H Infrastructure release & Anycast edge router updates');
  const [isDeploying, setIsDeploying] = useState<boolean>(false);

  if (!isOpen || !environment) return null;

  const handleDeploy = (e: React.FormEvent) => {
    e.preventDefault();
    if (!releaseTag.trim()) return;

    setIsDeploying(true);

    setTimeout(() => {
      try {
        dispatch({
          type: 'DEPLOY_HOSTING_ENVIRONMENT',
          payload: {
            environmentId: environment.id,
            deploymentReference: releaseTag.trim(),
            actor: state.currentPortalUser?.name || 'Super Administrator',
          },
        });
        setIsDeploying(false);
        if (onDeployed) onDeployed();
        onClose();
      } catch (err: unknown) {
        setIsDeploying(false);
        alert(err instanceof Error ? err.message : String(err));
      }
    }, 600);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
      <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-[#FAF8F9] to-white border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#B82E69]/10 text-[#B82E69] flex items-center justify-center">
              <Rocket className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Deploy Cluster Release</h3>
              <p className="text-xs text-slate-500">
                Target: <span className="font-semibold text-slate-700">{environment.name}</span> ({environment.environmentType})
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

        {/* Form Body */}
        <form onSubmit={handleDeploy} className="p-6 space-y-4 text-xs">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Release Tag / Git Reference <span className="text-[#B82E69]">*</span>
            </label>
            <div className="relative">
              <input
                type="text"
                value={releaseTag}
                onChange={(e) => setReleaseTag(e.target.value)}
                placeholder="e.g. v2.4.2-patch1 or 8f2a1b9"
                className="w-full pl-9 pr-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#B82E69]/20 focus:border-[#B82E69]"
                required
              />
              <GitCommit className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Rollout Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3.5 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#B82E69]/20 focus:border-[#B82E69]"
            />
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-slate-600 space-y-1">
            <p className="font-bold text-slate-800">Multi-Tenant Zero-Downtime Rollout</p>
            <p className="text-[11px] leading-relaxed">
              Deploying to this cluster automatically rolls out updates to all {environment.assignedTenantCount} routed salons with zero disruption to active point-of-sale transactions.
            </p>
          </div>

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
              disabled={isDeploying || !releaseTag.trim()}
              className="px-5 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#B82E69] to-[#801D48] hover:opacity-90 rounded-xl transition-all shadow-sm flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Rocket className={`w-3.5 h-3.5 ${isDeploying ? 'animate-bounce' : ''}`} />
              {isDeploying ? 'Deploying to Edge...' : 'Execute Edge Rollout'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
