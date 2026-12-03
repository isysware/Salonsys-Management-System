import React, { useEffect } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { Sparkles, X, Shield, Settings } from 'lucide-react';
import { NAVIGATION_GROUPS, getActiveNavItemId } from '../../routes/navigation';
import { cn } from '../../lib/utils';
import { usePlatformStore } from '../../store/PlatformStore';
import { selectDynamicNavBadges } from '../../domain/selectors';

export interface MobileSidebarDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenProfile: () => void;
}

export const MobileSidebarDrawer: React.FC<MobileSidebarDrawerProps> = ({
  isOpen,
  onClose,
  onOpenProfile,
}) => {
  const location = useLocation();
  const { state } = usePlatformStore();
  const dynamicBadges = selectDynamicNavBadges(state);
  const activeItemId = getActiveNavItemId(location.pathname);

  // Prevent background scrolling when open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      const handleEscape = (e: KeyboardEvent) => {
        if (e.key === 'Escape') onClose();
      };
      window.addEventListener('keydown', handleEscape);
      return () => {
        document.body.style.overflow = '';
        window.removeEventListener('keydown', handleEscape);
      };
    }
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Mobile Navigation Menu"
      className="fixed inset-0 z-50 md:hidden bg-black/40 backdrop-blur-sm animate-in fade-in duration-200 cursor-pointer"
      onClick={onClose}
    >
      {/* Explicit clickable backdrop dismiss button */}
      <button
        type="button"
        onClick={onClose}
        aria-label="Dismiss navigation overlay"
        className="absolute inset-0 w-full h-full cursor-pointer bg-transparent border-0 p-0 m-0"
      />

      <div
        className="fixed inset-y-0 left-0 w-80 max-w-[85vw] bg-white/95 backdrop-blur-2xl border-r border-white/90 shadow-2xl flex flex-col animate-in slide-in-from-left duration-200 cursor-default"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="h-16 flex items-center justify-between px-5 border-b border-slate-100 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#B82E69] to-[#851C47] text-white flex items-center justify-center shrink-0 shadow-xs">
              <Sparkles className="w-5 h-5" strokeWidth={1.8} />
            </div>
            <div>
              <div className="text-sm font-bold text-[#18191B] leading-tight">SalonSys Platform</div>
              <div className="text-[11px] text-[#78616C]">iSysware SaaS Admin</div>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2.5 rounded-xl bg-slate-100 text-slate-600 hover:text-slate-900 hover:bg-slate-200 transition-colors cursor-pointer"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Groups */}
        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-4">
          {NAVIGATION_GROUPS.map((group) => (
            <div key={group.id} className="space-y-1">
              <div className="px-3 py-1 text-[11px] font-bold tracking-wider text-[#A38D98] uppercase">
                {group.title}
              </div>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = item.id === activeItemId;

                  const dynamicInfo = dynamicBadges[item.id];
                  const badge = dynamicInfo?.badge !== undefined ? dynamicInfo.badge : item.badge;
                  const badgeVariant = dynamicInfo?.badgeVariant || item.badgeVariant;

                  return (
                    <NavLink
                      key={item.id}
                      to={item.path}
                      onClick={onClose}
                      className={cn(
                        'flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-150',
                        isActive
                          ? 'bg-[#B82E69] text-white font-semibold shadow-xs'
                          : 'text-[#55424E] hover:bg-[#FDF2F5] hover:text-[#18191B]'
                      )}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Icon className={cn('w-4 h-4 shrink-0', isActive ? 'text-white' : 'text-[#78616C]')} strokeWidth={isActive ? 1.8 : 1.6} />
                        <span className="truncate">{item.label}</span>
                      </div>

                      {badge !== undefined && (
                        <span
                          className={cn(
                            'text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0',
                            isActive
                              ? 'bg-white/25 text-white'
                              : badgeVariant === 'amber'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-[#FCE8EC] text-[#9D2558]'
                          )}
                        >
                          {badge}
                        </span>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Footer Profile & Close */}
        <div className="p-3.5 border-t border-slate-100 bg-slate-50/70 shrink-0 space-y-2">
          <button
            onClick={() => {
              onClose();
              onOpenProfile();
            }}
            className="w-full flex items-center justify-between p-2.5 rounded-xl bg-white border border-slate-100 shadow-2xs text-left cursor-pointer hover:border-slate-300 transition-colors"
          >
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#9D2558] to-[#550C2C] text-white flex items-center justify-center font-bold text-xs">
                SA
              </div>
              <div>
                <div className="text-xs font-bold text-[#18191B]">Super Administrator</div>
                <div className="text-[10px] text-emerald-700 font-medium">Platform Super Admin</div>
              </div>
            </div>
            <Settings className="w-4 h-4 text-slate-400" />
          </button>

          <button
            type="button"
            onClick={onClose}
            className="w-full py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>Close Navigation</span>
          </button>
        </div>
      </div>
    </div>
  );
};
