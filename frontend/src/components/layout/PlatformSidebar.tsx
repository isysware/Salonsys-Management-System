import React, { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  Sparkles,
  ChevronDown,
  ChevronRight,
  Settings,
  Shield,
} from 'lucide-react';
import { NAVIGATION_GROUPS, getActiveNavItemId } from '../../routes/navigation';
import { getPageKeyForPath } from '../../routes/pageKeyMap';
import { useAuth } from '../../context/AuthContext';
import { cn } from '../../lib/utils';
import { usePlatformStore } from '../../store/PlatformStore';
import { selectDynamicNavBadges } from '../../domain/selectors';

export interface PlatformSidebarProps {
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  onOpenProfile: () => void;
}

export const PlatformSidebar: React.FC<PlatformSidebarProps> = ({
  isCollapsed,
  onToggleCollapse,
  onOpenProfile,
}) => {
  const location = useLocation();
  const { can } = useAuth();
  const { state } = usePlatformStore();
  const dynamicBadges = selectDynamicNavBadges(state);
  const activeItemId = getActiveNavItemId(location.pathname);

  // Track collapsed navigation groups in expanded mode (all open by default)
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  const toggleGroup = (groupId: string) => {
    setCollapsedGroups((prev) => ({
      ...prev,
      [groupId]: !prev[groupId],
    }));
  };

  // Tooltip hover state for collapsed dock mode
  const [hoveredItem, setHoveredItem] = useState<{
    id: string;
    label: string;
    top: number;
  } | null>(null);

  return (
    <aside
      className={cn(
        'h-full select-none flex flex-col shrink-0',
        'bg-white/80 backdrop-blur-2xl border-r border-white/80',
        'shadow-[4px_0_30px_rgba(35,21,29,0.03)]',
        'transition-[width] duration-300 ease-in-out',
        isCollapsed ? 'w-20' : 'w-72'
      )}
    >
      {/* 1. BRAND HEADER */}
      <div
        className={cn(
          'h-16 flex items-center border-b border-white/70 px-4 shrink-0',
          isCollapsed ? 'justify-center' : 'justify-between'
        )}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#B82E69] to-[#851C47] text-white flex items-center justify-center shrink-0 shadow-[0_2px_10px_rgba(184,46,105,0.28)]">
            <Sparkles className="w-5 h-5" strokeWidth={1.8} />
          </div>

          {!isCollapsed && (
            <div className="min-w-0 overflow-hidden">
              <div className="text-[15px] font-bold text-[#18191B] tracking-tight truncate leading-tight">
                SalonSys Platform
              </div>
              <div className="text-[11px] text-[#78616C] font-medium tracking-wide truncate">
                iSysware SaaS Control Center
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 2. SCROLLABLE NAVIGATION AREA */}
      <div className="flex-1 min-h-0 overflow-y-auto px-2.5 py-3 space-y-4">
        {NAVIGATION_GROUPS.map((group) => {
          const visibleItems = group.items.filter((item) => {
            const pk = getPageKeyForPath(item.path);
            return !pk || can(pk, 'view');
          });
          if (visibleItems.length === 0) return null;
          const isGroupCollapsed = !!collapsedGroups[group.id];

          return (
            <div key={group.id} className="space-y-1">
              {/* Group Header (Expanded mode only) */}
              {!isCollapsed && (
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  className="w-full flex items-center justify-between px-3 py-1 text-[11px] font-bold tracking-wider text-[#A38D98] uppercase hover:text-[#78616C] transition-colors cursor-pointer"
                >
                  <span>{group.title}</span>
                  {isGroupCollapsed ? (
                    <ChevronRight className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              )}

              {/* Group Items */}
              {(!isGroupCollapsed || isCollapsed) && (
                <div className="space-y-0.5">
                  {visibleItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = item.id === activeItemId;

                    const dynamicInfo = dynamicBadges[item.id];
                    const badge = dynamicInfo?.badge !== undefined ? dynamicInfo.badge : item.badge;
                    const badgeVariant = dynamicInfo?.badgeVariant || item.badgeVariant;

                    return (
                      <NavLink
                        key={item.id}
                        to={item.path}
                        onMouseEnter={(e) => {
                          if (isCollapsed) {
                            const rect = e.currentTarget.getBoundingClientRect();
                            setHoveredItem({
                              id: item.id,
                              label: item.label,
                              top: rect.top + rect.height / 2,
                            });
                          }
                        }}
                        onMouseLeave={() => {
                          if (isCollapsed) setHoveredItem(null);
                        }}
                        className={({ isActive: navActive }) => {
                          const active = navActive || isActive;
                          return cn(
                            'group relative flex items-center rounded-xl transition-all duration-150',
                            isCollapsed
                              ? 'justify-center w-12 h-12 mx-auto my-1'
                              : 'px-3 py-2 text-[13px] font-medium gap-3',
                            active
                              ? 'bg-[#B82E69] text-white shadow-[0_2px_10px_rgba(184,46,105,0.25)] font-semibold'
                              : 'text-[#55424E] hover:text-[#18191B] hover:bg-[#FDF2F5]'
                          );
                        }}
                      >
                        {/* Icon */}
                        <div className="shrink-0 relative">
                          <Icon
                            className={cn(
                              'transition-transform duration-150 group-hover:scale-105',
                              isCollapsed ? 'w-5 h-5' : 'w-4 h-4',
                              isActive ? 'text-white' : 'text-[#78616C] group-hover:text-[#B82E69]'
                            )}
                            strokeWidth={isActive ? 1.8 : 1.6}
                          />

                          {/* Collapsed dot badge for alerts */}
                          {isCollapsed && badge && (
                            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-500 ring-2 ring-white" />
                          )}
                        </div>

                        {/* Label & Badges in Expanded Mode */}
                        {!isCollapsed && (
                          <div className="flex-1 min-w-0 flex items-center justify-between gap-2">
                            <span className="truncate">{item.label}</span>
                            {badge !== undefined && (
                              <span
                                className={cn(
                                  'text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0',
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
                          </div>
                        )}
                      </NavLink>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* 3. BOTTOM UTILITY & PROFILE AREA */}
      <div className="p-3 border-t border-white/70 shrink-0 bg-white/40">
        {!isCollapsed ? (
          <div className="space-y-2">
            <button
              onClick={onOpenProfile}
              className="w-full flex items-center justify-between p-2 rounded-xl bg-white/70 hover:bg-white border border-white/80 shadow-2xs hover:shadow-xs transition-all cursor-pointer text-left"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#9D2558] to-[#550C2C] text-white flex items-center justify-center font-bold text-xs shrink-0">
                  SA
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#18191B] truncate leading-tight">
                    Super Admin
                  </div>
                  <div className="text-[10px] text-[#78616C] truncate flex items-center gap-1">
                    <Shield className="w-2.5 h-2.5 text-emerald-600 inline" />
                    Platform Admin
                  </div>
                </div>
              </div>
              <Settings className="w-4 h-4 text-[#78616C] hover:text-[#B82E69] shrink-0" />
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <button
              onClick={onOpenProfile}
              className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#9D2558] to-[#550C2C] text-white flex items-center justify-center font-bold text-xs shadow-xs hover:scale-105 transition-transform cursor-pointer"
              title="Super Administrator Profile"
            >
              SA
            </button>
          </div>
        )}
      </div>

      {/* Floating Tooltip for Collapsed Mode */}
      {isCollapsed && hoveredItem && (
        <div
          style={{ top: hoveredItem.top }}
          className="fixed left-22 -translate-y-1/2 z-50 px-3 py-1.5 rounded-xl bg-[#18191B] text-white text-xs font-medium shadow-xl pointer-events-none whitespace-nowrap animate-in fade-in zoom-in-95 duration-100"
        >
          {hoveredItem.label}
          <div className="absolute -left-1 top-1/2 -translate-y-1/2 w-2 h-2 bg-[#18191B] rotate-45" />
        </div>
      )}
    </aside>
  );
};
