import React from 'react';
import { useLocation, Link } from 'react-router-dom';
import {
  PanelLeft,
  PanelLeftClose,
  Menu,
  Search,
  Bell,
  ChevronDown,
  Calendar,
  Sparkles,
} from 'lucide-react';
import { findNavItemByPath } from '../../routes/navigation';
import { cn } from '../../lib/utils';

import { usePlatformStore } from '../../store/PlatformStore';
import { selectPendingProofsCount } from '../../domain/selectors';

export interface PlatformHeaderProps {
  isSidebarCollapsed: boolean;
  onToggleSidebar: () => void;
  onOpenMobileDrawer: () => void;
  onOpenSearch: () => void;
  onOpenNotifications: () => void;
  onOpenProfile: () => void;
  onOpenDevSimulation?: () => void;
}

export const PlatformHeader: React.FC<PlatformHeaderProps> = ({
  isSidebarCollapsed,
  onToggleSidebar,
  onOpenMobileDrawer,
  onOpenSearch,
  onOpenNotifications,
  onOpenProfile,
  onOpenDevSimulation,
}) => {
  const { state } = usePlatformStore();
  const pendingProofsCount = selectPendingProofsCount(state);
  const location = useLocation();
  const currentNav = findNavItemByPath(location.pathname);

  // Keyboard shortcut listener for Ctrl+K / Cmd+K
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onOpenSearch();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onOpenSearch]);

  return (
    <header className="h-16 shrink-0 z-20 bg-white/75 backdrop-blur-2xl border-b border-white/80 shadow-[0_4px_20px_rgba(35,21,29,0.02)] px-4 sm:px-6 flex items-center justify-between gap-4 select-none">
      {/* LEFT ZONE: Toggle, Breadcrumbs & Page Context */}
      <div className="flex items-center gap-3 sm:gap-4 min-w-0">
        {/* Desktop Sidebar Toggle */}
        <button
          type="button"
          onClick={onToggleSidebar}
          className="hidden md:inline-flex items-center justify-center w-9 h-9 rounded-xl bg-white/80 hover:bg-white text-[#55424E] hover:text-[#B82E69] border border-white/90 shadow-2xs hover:shadow-xs transition-all cursor-pointer"
          title={isSidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar to Capsule Dock'}
          aria-label="Toggle Sidebar"
        >
          {isSidebarCollapsed ? (
            <PanelLeft className="w-4 h-4" />
          ) : (
            <PanelLeftClose className="w-4 h-4" />
          )}
        </button>

        {/* Mobile Menu Trigger */}
        <button
          type="button"
          onClick={onOpenMobileDrawer}
          className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-xl bg-white/80 hover:bg-white text-[#55424E] hover:text-[#B82E69] border border-white/90 shadow-2xs transition-all"
          aria-label="Open Navigation Drawer"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Dynamic Breadcrumbs */}
        <nav aria-label="Breadcrumb" className="min-w-0 flex items-center gap-1.5 text-xs text-[#78616C]">
          <Link
            to="/dashboard"
            className="hover:text-[#B82E69] transition-colors truncate hidden sm:inline"
          >
            SalonSys
          </Link>
          <span className="text-[#A38D98] hidden sm:inline">/</span>
          {currentNav?.group && (
            <>
              <span className="text-[#78616C] truncate hidden lg:inline">
                {currentNav.group.title}
              </span>
              <span className="text-[#A38D98] hidden lg:inline">/</span>
            </>
          )}
          <span className="font-semibold text-[#18191B] truncate text-sm sm:text-xs">
            {currentNav?.item.label || 'Executive Overview'}
          </span>
        </nav>
      </div>

      {/* RIGHT ZONE: Search, Demo Indicators, Alerts & Profile */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {/* Global Search Trigger (Ctrl+K) */}
        <button
          type="button"
          onClick={onOpenSearch}
          className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/80 hover:bg-white border border-white/90 shadow-2xs hover:shadow-xs transition-all text-[#78616C] hover:text-[#18191B] cursor-pointer"
        >
          <Search className="w-4 h-4 text-[#B82E69]" />
          <span className="text-xs hidden md:inline">Search Salons, Invoices...</span>
          <kbd className="hidden md:inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-[#FDF2F5] text-[10px] font-mono text-[#9D2558] border border-[#FCE8EC]">
            <span className="text-xs">⌘</span>K
          </kbd>
        </button>

        {/* Dynamic Simulation Date Badge */}
        <button
          type="button"
          onClick={onOpenDevSimulation}
          className="hidden xl:flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#FDF2F5] hover:bg-[#FCE8EC] border border-[#FCE8EC] text-xs text-[#9D2558] font-medium transition-colors cursor-pointer"
          title="Click to open Simulation & Diagnostics Console"
        >
          <Calendar className="w-3.5 h-3.5 text-[#B82E69]" />
          <span>Date: {state.simulationSettings.currentDate}</span>
        </button>

        {/* DEMO Environment Indicator */}
        <button
          type="button"
          onClick={onOpenDevSimulation}
          className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50/90 hover:bg-amber-100/90 border border-amber-200/90 text-[11px] font-bold text-amber-800 tracking-wider uppercase transition-colors cursor-pointer"
          title="Click to open Simulation & Diagnostics Console"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
          <span>Demo Environment</span>
        </button>

        {/* Notifications Trigger */}
        <button
          type="button"
          onClick={onOpenNotifications}
          className="relative inline-flex items-center justify-center w-9 h-9 rounded-xl bg-white/80 hover:bg-white text-[#55424E] hover:text-[#B82E69] border border-white/90 shadow-2xs hover:shadow-xs transition-all cursor-pointer"
          aria-label="View Platform Notifications"
        >
          <Bell className="w-4 h-4" />
          {pendingProofsCount > 0 && (
            <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#B82E69] text-white text-[10px] font-bold flex items-center justify-center shadow-xs">
              {pendingProofsCount}
            </span>
          )}
        </button>

        {/* Profile Dropdown Trigger */}
        <button
          type="button"
          onClick={onOpenProfile}
          className="flex items-center gap-2 p-1 pl-1.5 sm:pr-2.5 rounded-xl bg-white/80 hover:bg-white border border-white/90 shadow-2xs hover:shadow-xs transition-all cursor-pointer"
          aria-label="Admin Profile Menu"
        >
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#9D2558] to-[#550C2C] text-white font-bold text-xs flex items-center justify-center shadow-2xs">
            SA
          </div>
          <div className="text-left hidden lg:block">
            <div className="text-xs font-bold text-[#18191B] leading-none">Super Administrator</div>
            <div className="text-[10px] text-[#78616C] leading-none mt-0.5">Platform Super Admin</div>
          </div>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
        </button>
      </div>
    </header>
  );
};
