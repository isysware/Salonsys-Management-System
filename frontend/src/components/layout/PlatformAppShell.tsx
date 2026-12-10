import React, { useState, Suspense } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { PlatformSidebar } from './PlatformSidebar';
import { PlatformHeader } from './PlatformHeader';
import { MobileSidebarDrawer } from './MobileSidebarDrawer';
import { CommandPalette } from './CommandPalette';
import { NotificationsModal } from './NotificationsModal';
import { ProfileModal } from './ProfileModal';
import { RouteLoadingFallback } from '../ui/RouteLoadingFallback';
import { RouteErrorBoundary } from '../ui/RouteErrorBoundary';
import { useAuth } from '../../context/AuthContext';
import { usePlatformStore } from '../../store/PlatformStore';
import { getPageKeyForPath } from '../../routes/pageKeyMap';

export const PlatformAppShell: React.FC = () => {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const location = useLocation();
  const { can } = useAuth();
  const { isLoading, loadErrors, refreshFromBackend } = usePlatformStore();
  const pageKey = getPageKeyForPath(location.pathname);
  const allowed = !pageKey || can(pageKey);
  const mainScrollRef = React.useRef<HTMLElement>(null);

  // Reset scroll position on route navigation so pages start at the top
  React.useEffect(() => {
    mainScrollRef.current?.scrollTo({ top: 0, behavior: 'instant' });
  }, [location.pathname]);

  return (
    <div className="h-[100dvh] w-full bg-[#FAF8F9] text-[#23151D] relative overflow-hidden flex flex-col antialiased selection:bg-[#B82E69]/20 selection:text-[#B82E69]">
      {/* AMBIENT LUXURY BLUR GLOW LIGHTS (Hardware-accelerated from newdesign.md) */}
      <div
        className="fixed -top-24 -left-24 w-[600px] h-[600px] rounded-full bg-gradient-to-br from-[#FCE4EC]/75 via-[#F8BBD0]/45 to-transparent blur-[140px] pointer-events-none z-0"
        aria-hidden="true"
      />
      <div
        className="fixed top-[15%] -right-24 w-[650px] h-[650px] rounded-full bg-gradient-to-bl from-[#FFF0F5]/85 via-[#F8D2DC]/50 to-transparent blur-[150px] pointer-events-none z-0"
        aria-hidden="true"
      />
      <div
        className="fixed top-[50%] left-[15%] w-[550px] h-[550px] rounded-full bg-gradient-to-tr from-[#FCE8EC]/55 via-[#F4DDE5]/45 to-transparent blur-[130px] pointer-events-none z-0"
        aria-hidden="true"
      />
      <div
        className="fixed -bottom-24 right-[20%] w-[700px] h-[500px] rounded-full bg-gradient-to-tr from-[#FAF0F3]/80 via-[#FCE4EC]/40 to-transparent blur-[160px] pointer-events-none z-0"
        aria-hidden="true"
      />

      {/* DESKTOP + TABLET LAYOUT WRAPPER (Fixed 100dvh flex column) */}
      <div className="flex-1 min-h-0 flex w-full relative z-10 overflow-hidden">
        {/* Desktop Sidebar (Hidden on mobile < 768px, full available height) */}
        <div className="hidden md:flex h-full shrink-0 flex-col">
          <PlatformSidebar
            isCollapsed={isSidebarCollapsed}
            onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
            onOpenProfile={() => setIsProfileOpen(true)}
          />
        </div>

        {/* Main Content Column (Full height, header fixed, main viewport scrolls) */}
        <div className="flex-1 min-w-0 min-h-0 flex flex-col h-full overflow-hidden w-full">
          <PlatformHeader
            isSidebarCollapsed={isSidebarCollapsed}
            onToggleSidebar={() => setIsSidebarCollapsed((prev) => !prev)}
            onOpenMobileDrawer={() => setIsMobileDrawerOpen(true)}
            onOpenSearch={() => setIsSearchOpen(true)}
            onOpenNotifications={() => setIsNotificationsOpen(true)}
            onOpenProfile={() => setIsProfileOpen(true)}
          />

          <main ref={mainScrollRef} className="relative flex-1 min-w-0 min-h-0 w-full overflow-y-auto overflow-x-hidden overscroll-contain bg-[radial-gradient(ellipse_80%_60%_at_50%_-10%,rgba(252,228,236,0.65),transparent_75%)]">
            <div className="w-full max-w-[1520px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 min-w-0">
              <Suspense fallback={<RouteLoadingFallback />}>
                {!allowed ? <div role="alert">Access restricted for this page.</div> : <>
                  {isLoading && <div role="status" className="mb-4 text-sm text-slate-600">Loading live platform data...</div>}
                  {loadErrors.length > 0 && <div role="alert" className="mb-4 p-4 rounded-xl bg-rose-50 text-rose-900">
                    <p>Some live data could not be loaded. Previously loaded records may be stale.</p>
                    {loadErrors.map(error => <p key={error} className="text-xs mt-1">{error}</p>)}
                    <button onClick={() => void refreshFromBackend()} className="mt-2 underline">Retry loading</button>
                  </div>}
                  <Outlet />
                </>}
              </Suspense>
            </div>
          </main>
        </div>
      </div>

      {/* Mobile Drawer */}
      <MobileSidebarDrawer
        isOpen={isMobileDrawerOpen}
        onClose={() => setIsMobileDrawerOpen(false)}
        onOpenProfile={() => setIsProfileOpen(true)}
      />

      {/* Global Modals */}
      <CommandPalette
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
      />

      <NotificationsModal
        isOpen={isNotificationsOpen}
        onClose={() => setIsNotificationsOpen(false)}
      />

      <ProfileModal
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
      />

      {/* Developer Simulation Diagnostics Console */}
    </div>
  );
};
