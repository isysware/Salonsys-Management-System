import React from 'react';
import { useNavigate } from 'react-router-dom';
import { User, Shield, Building, Key, LogOut, X, Info } from 'lucide-react';
import { GlassCard } from '../ui/GlassCard';
import { PrimaryButton } from '../ui/PrimaryButton';
import { SecondaryButton } from '../ui/SecondaryButton';
import { usePlatformStore } from '../../store/PlatformStore';
import { selectCurrentPortalUser, selectPortalUsers } from '../../domain/selectors';
import { ROLE_META } from '../../domain/constants/portalUsers';
import { cn } from '../../lib/utils';

export interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({ isOpen, onClose }) => {
  const navigate = useNavigate();
  const { state, dispatch } = usePlatformStore();
  const currentActor = selectCurrentPortalUser(state);
  const portalUsers = selectPortalUsers(state);

  if (!isOpen) return null;

  const roleMeta = ROLE_META[currentActor.role] || { label: currentActor.role };
  const initials = currentActor.name.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Platform User Profile"
      className="fixed inset-0 z-50 flex items-start justify-end pt-16 pr-4 sm:pr-8 bg-black/20 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm bg-white/95 backdrop-blur-2xl rounded-2xl sm:rounded-3xl border border-white shadow-[0_20px_50px_rgba(35,21,29,0.12)] overflow-hidden animate-in fade-in slide-in-from-top-4 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Profile Card Header */}
        <div className="p-5 bg-gradient-to-br from-[#9D2558] via-[#851C47] to-[#550C2C] text-white relative">
          <button
            onClick={onClose}
            className="absolute top-3.5 right-3.5 p-1 rounded-full text-white/70 hover:text-white hover:bg-white/10 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-md border border-white/30 flex items-center justify-center font-bold text-lg text-white shadow-xs">
              {initials}
            </div>
            <div>
              <h3 className="text-base font-bold text-white leading-tight">{currentActor.name}</h3>
              <p className="text-xs text-white/80 mt-0.5">{currentActor.email}</p>
              <div className="inline-flex items-center gap-1.5 mt-2 px-2 py-0.5 rounded-full bg-white/20 text-[11px] font-semibold text-white backdrop-blur-xs">
                <Shield className="w-3 h-3" />
                {roleMeta.label}
              </div>
            </div>
          </div>
        </div>

        {/* Account Details */}
        <div className="p-4 space-y-2 text-xs text-[#55424E]">
          <div className="flex items-center justify-between p-2 rounded-xl bg-slate-50 border border-slate-100">
            <span className="flex items-center gap-2 text-[#78616C]">
              <Building className="w-3.5 h-3.5 text-[#B82E69]" />
              Organization:
            </span>
            <span className="font-semibold text-[#18191B]">{currentActor.department}</span>
          </div>

          <div className="flex items-center justify-between p-2 rounded-xl bg-slate-50 border border-slate-100">
            <span className="flex items-center gap-2 text-[#78616C]">
              <Key className="w-3.5 h-3.5 text-[#B82E69]" />
              Control Plane Role:
            </span>
            <span className="font-semibold text-emerald-700">{currentActor.role}</span>
          </div>

          {/* Demo Info Note */}
          <div className="p-3 rounded-xl bg-[#FDF2F5] border border-[#FCE8EC] text-[11px] text-[#55424E] leading-relaxed flex items-start gap-2">
            <Info className="w-4 h-4 text-[#B82E69] shrink-0 mt-0.5" />
            <div>
              <strong>Frontend Demo Environment:</strong> Real production login sessions and JWT auth will be attached in future backend phases. All admin controls operate safely in local simulation.
            </div>
          </div>
        </div>

        {/* Quick Demo Role Switcher */}
        <div className="p-4 pt-2.5 space-y-2 border-t border-slate-100 bg-slate-50/40">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-[#9D2558]" />
              Switch Simulation Role
            </span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200 font-semibold">
              RBAC Persona
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1.5 max-h-36 overflow-y-auto pr-0.5">
            {portalUsers.map((u) => {
              const isSelected = u.id === currentActor.id;
              const meta = ROLE_META[u.role] || { label: u.role };
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => {
                    dispatch({
                      type: 'SWITCH_ACTIVE_DEMO_USER',
                      payload: { userId: u.id },
                    });
                  }}
                  className={cn(
                    'text-left p-2 rounded-xl border text-xs transition-all cursor-pointer flex flex-col justify-between',
                    isSelected
                      ? 'bg-[#9D2558]/10 border-[#9D2558]/40 text-[#9D2558] font-bold shadow-2xs ring-1 ring-[#9D2558]/30'
                      : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
                  )}
                  title={`Simulate ${meta.label} (${u.name})`}
                >
                  <span className="truncate text-[11px] font-bold leading-tight">{meta.label}</span>
                  <span className="text-[10px] text-slate-400 truncate mt-0.5">{u.name.split(' ')[0]}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-3 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                navigate('/users');
                onClose();
              }}
              className="text-xs font-semibold text-[#B82E69] hover:text-[#851C47] transition-colors cursor-pointer"
            >
              Users &amp; Roles
            </button>
            <span className="text-slate-300">•</span>
            <button
              onClick={() => {
                navigate('/settings');
                onClose();
              }}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
            >
              Settings
            </button>
          </div>

          <button
            onClick={() => {
              onClose();
            }}
            className="text-xs font-semibold text-slate-600 hover:text-slate-800 transition-colors inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
