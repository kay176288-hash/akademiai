import { motion } from 'framer-motion';
import {
  Award,
  BookMarked,
  BookOpen,
  CalendarDays,
  Crown,
  FolderKanban,
  HardDrive,
  Headphones,
  LayoutDashboard,
  Moon,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Pause,
  Play,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Timer,
  Users,
  X,
} from 'lucide-react';
import { formatBytes } from '../services/edgeApi';
import { useCampusStore } from '../store/useCampusStore';
import type { CampusRoute } from '../types';
import { translate } from '../utils/i18n';
import { AxiomLogo, AxiomWordmark } from './AxiomLogo';

interface NavItem {
  id: CampusRoute;
  label: string;
  icon: typeof LayoutDashboard;
  badge?: number;
  liveDot?: boolean;
}

const DEEP_CANVAS_ROUTES = new Set<CampusRoute>([
  'rooms',
  'community',
  'feed',
  'chat',
  'notes',
  'calendar',
  'studio',
]);

function formatClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function CampusSidebar() {
  const {
    activeRoute,
    navigate,
    language,
    theme,
    toggleTheme,
    sidebarCollapsed,
    sidebarMode,
    toggleSidebarRail,
    mobileSidebarOpen,
    setMobileSidebarOpen,
    setCommandPaletteOpen,
    setSettingsOpen,
    openUpgradeModal,
    storageUsage,
    openAiDrawer,
    pendingRoomInvites,
    inboxNotifications,
    tasks,
    studios,
    activeCallRoomId,
    chatRooms,
    focusRunning,
    focusSecondsLeft,
    focusPresetMinutes,
    setFocusRunning,
    resetFocusTimer,
  } = useCampusStore();

  const isAutoSlimRoute = DEEP_CANVAS_ROUTES.has(activeRoute);
  const isSlim =
    sidebarMode === 'slim' || (sidebarMode === 'auto' && isAutoSlimRoute);

  const isRoomsRoute =
    activeRoute === 'rooms' ||
    activeRoute === 'community' ||
    activeRoute === 'feed' ||
    activeRoute === 'chat';

  const openTasksCount = tasks.filter((t) => t.status !== 'done').length;
  const roomsAlertCount =
    pendingRoomInvites.length +
    inboxNotifications.filter((n) => !n.read && (n.kind === 'room_invite' || n.kind === 'message'))
      .length;
  const dueCardsCount = studios.reduce(
    (sum, s) => sum + (s.flashcards || []).filter((c) => c.mastery !== 'mastered').length,
    0
  );

  const activeCallRoom = activeCallRoomId
    ? chatRooms.find((r) => r.id === activeCallRoomId) ?? null
    : null;
  const focusDirty = focusRunning || focusSecondsLeft !== focusPresetMinutes * 60;

  const primaryItems: NavItem[] = [
    {
      id: 'command',
      label: translate(language, 'nav.dashboard'),
      icon: LayoutDashboard,
      badge: openTasksCount > 0 ? openTasksCount : undefined,
    },
    { id: 'notes', label: translate(language, 'nav.notes'), icon: BookMarked },
    { id: 'calendar', label: translate(language, 'nav.calendar'), icon: CalendarDays },
    { id: 'library', label: translate(language, 'nav.library'), icon: BookOpen },
    { id: 'projects', label: translate(language, 'nav.projects'), icon: FolderKanban },
    {
      id: 'rooms',
      label: translate(language, 'nav.rooms'),
      icon: Users,
      badge: roomsAlertCount > 0 ? roomsAlertCount : undefined,
      liveDot: Boolean(activeCallRoomId),
    },
    {
      id: 'studio',
      label: translate(language, 'nav.studio'),
      icon: Palette,
      badge: dueCardsCount > 0 ? dueCardsCount : undefined,
    },
  ];

  const utilityItems: NavItem[] = [
    { id: 'profile', label: translate(language, 'nav.portfolio'), icon: Award },
    ...(storageUsage?.isOwner
      ? [{ id: 'admin' as CampusRoute, label: 'Admin Panel', icon: ShieldCheck }]
      : []),
  ];

  const renderNavButton = (item: NavItem, slimMode: boolean) => {
    const Icon = item.icon;
    const active = activeRoute === item.id || (item.id === 'rooms' && isRoomsRoute);
    return (
      <button
        type="button"
        key={item.id}
        onClick={() => navigate(item.id)}
        title={slimMode ? item.label : undefined}
        aria-label={item.label}
        className={`group relative flex w-full items-center rounded-[10px] text-[13px] transition-colors duration-150 ${
          slimMode ? 'justify-center px-0 py-2.5' : 'justify-between gap-2.5 px-3 py-2'
        } ${
          active
            ? 'font-semibold text-white'
            : 'font-medium text-[var(--sidebar-ink)] hover:bg-[var(--sidebar-hover)] hover:text-white'
        }`}
      >
        {active && (
          <motion.span
            layoutId={slimMode ? 'akademiai-rail-active-pill' : 'akademiai-sidebar-active-pill'}
            transition={{ type: 'spring', stiffness: 460, damping: 34 }}
            className="absolute inset-0 rounded-[10px] bg-[var(--sidebar-active)] shadow-xs ring-1 ring-white/15"
          />
        )}

        <span className={`relative z-10 flex min-w-0 items-center ${slimMode ? '' : 'gap-2.5'}`}>
          <span className="relative flex shrink-0 items-center justify-center">
            <Icon className={`h-[17px] w-[17px] ${active ? 'text-white' : 'opacity-80'}`} />
            {slimMode && item.liveDot && (
              <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border-2 border-[var(--sidebar-bg)] bg-[#10B981]" />
            )}
            {slimMode && !item.liveDot && item.badge && item.badge > 0 ? (
              <span className="absolute -right-2 -top-1.5 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-[#F43F5E] px-1 font-mono text-[8.5px] font-bold text-white">
                {item.badge > 9 ? '9+' : item.badge}
              </span>
            ) : null}
          </span>
          {!slimMode && <span className="truncate">{item.label}</span>}
        </span>

        {!slimMode && item.liveDot && (
          <span className="relative z-10 inline-flex items-center gap-1 rounded-full bg-[#10B981]/25 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-[#6EE7B7]">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#34D399]" />
            LIVE
          </span>
        )}

        {!slimMode && !item.liveDot && item.badge && item.badge > 0 ? (
          <span
            className={`relative z-10 rounded-full px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${
              item.id === 'rooms'
                ? 'bg-[#F43F5E] text-white'
                : 'bg-white/12 text-white/85'
            }`}
          >
            {item.badge > 99 ? '99+' : item.badge}
          </span>
        ) : null}
      </button>
    );
  };

  const renderSidebarBody = (slimMode: boolean, isMobileDrawer = false) => (
    <div
      className={`axiom-sidebar flex h-full flex-col border-r border-white/8 transition-[width] duration-200 ease-out ${
        slimMode ? 'w-[64px]' : 'w-[224px]'
      }`}
    >
      {/* Brand Header + Rail Collapse Toggle */}
      <div
        className={`flex h-[52px] shrink-0 items-center border-b border-[var(--sidebar-border)] ${
          slimMode ? 'justify-center px-2' : 'justify-between px-4'
        }`}
      >
        <button
          type="button"
          onClick={() => navigate('command')}
          className="flex select-none items-center gap-2 focus-visible:rounded-lg"
          aria-label="akademiai home"
          title="akademiai"
        >
          <AxiomLogo size={slimMode ? 32 : 30} variant="on-brand" />
          {!slimMode && <AxiomWordmark height={17} variant="on-brand" className="mt-[1px]" />}
        </button>

        {isMobileDrawer ? (
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(false)}
            className="rounded-lg p-1.5 text-white/75 hover:bg-white/10 hover:text-white lg:hidden"
            aria-label="Close Menu"
          >
            <X className="h-4 w-4" />
          </button>
        ) : !slimMode ? (
          <button
            type="button"
            onClick={() => toggleSidebarRail(false)}
            title="Slim sidebar rail (Ctrl+\)"
            aria-label="Slim sidebar rail"
            className="hidden h-7 w-7 items-center justify-center rounded-lg text-white/65 transition-colors hover:bg-white/10 hover:text-white lg:flex"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      {/* Slim-Mode Quick Search (especially valuable in full-bleed Rooms!) */}
      {slimMode && (
        <div className="flex flex-col items-center gap-1 border-b border-[var(--sidebar-border)] px-2 py-2">
          <button
            type="button"
            onClick={() => setCommandPaletteOpen(true)}
            title="Search & Commands (⌘K)"
            aria-label="Search workspace"
            className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-white/10 text-white/85 transition-colors hover:bg-white/18 hover:text-white"
          >
            <Search className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Primary Navigation */}
      <nav
        className={`flex-1 space-y-1 overflow-y-auto py-2.5 ${slimMode ? 'px-2' : 'px-3'}`}
        aria-label="Workspace navigation"
      >
        {primaryItems.map((item) => renderNavButton(item, slimMode))}
      </nav>

      {/* Persistent Cross-Tab Live Voice Call & Focus Timer Dock */}
      {(activeCallRoomId && !isRoomsRoute) || focusDirty ? (
        <div className={`space-y-1.5 border-t border-[var(--sidebar-border)] py-2.5 ${slimMode ? 'px-2' : 'px-3'}`}>
          {activeCallRoomId && !isRoomsRoute && (
            <button
              type="button"
              onClick={() => navigate('rooms')}
              title={`Return to active call${activeCallRoom ? ` in ${activeCallRoom.name}` : ''}`}
              className={`flex w-full items-center rounded-[10px] bg-[#10B981]/20 text-[#6EE7B7] ring-1 ring-[#34D399]/35 transition-colors hover:bg-[#10B981]/30 ${
                slimMode ? 'justify-center py-2' : 'justify-between gap-2 px-2.5 py-2'
              }`}
            >
              <span className="flex min-w-0 items-center gap-2">
                <Headphones className="h-4 w-4 shrink-0 animate-pulse" />
                {!slimMode && (
                  <span className="truncate text-[11.5px] font-semibold">
                    {activeCallRoom?.name || 'Voice Connected'}
                  </span>
                )}
              </span>
              {!slimMode && <span className="font-mono text-[10px] font-bold">Return</span>}
            </button>
          )}

          {focusDirty && (
            <div
              className={`rounded-[10px] bg-white/10 ring-1 ring-white/15 ${
                slimMode ? 'flex flex-col items-center gap-1 py-1.5' : 'px-2.5 py-2'
              }`}
            >
              {slimMode ? (
                <>
                  <button
                    type="button"
                    onClick={() => setFocusRunning(!focusRunning)}
                    title={focusRunning ? 'Pause Focus Timer' : 'Resume Focus Timer'}
                    className="flex flex-col items-center text-white"
                  >
                    <Timer className="h-3.5 w-3.5 text-[#A5B4FC]" />
                    <span className="mt-0.5 font-mono text-[9.5px] font-bold tabular-nums">
                      {formatClock(focusSecondsLeft)}
                    </span>
                  </button>
                </>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-white">
                    <Timer className="h-3.5 w-3.5 text-[#A5B4FC]" />
                    <span className="font-mono text-[12px] font-bold tabular-nums">
                      {formatClock(focusSecondsLeft)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setFocusRunning(!focusRunning)}
                      title={focusRunning ? 'Pause timer' : 'Resume timer'}
                      className="flex h-6 w-6 items-center justify-center rounded-md bg-white/15 text-white hover:bg-white/25"
                    >
                      {focusRunning ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => resetFocusTimer()}
                      title="Reset focus timer"
                      className="flex h-6 w-6 items-center justify-center rounded-md text-white/70 hover:bg-white/15 hover:text-white"
                    >
                      <RotateCcw className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      ) : null}

      {/* Bottom Utility Section */}
      <div
        className={`space-y-1 border-t border-[var(--sidebar-border)] py-3 ${
          slimMode ? 'px-2' : 'px-3'
        }`}
      >
        {utilityItems.map((item) => renderNavButton(item, slimMode))}

        {/* Cloud Storage & Tier Pill */}
        <button
          type="button"
          onClick={() => {
            setMobileSidebarOpen(false);
            openUpgradeModal(null, 'plans');
          }}
          title={
            storageUsage
              ? `${storageUsage.planLabel}: ${formatBytes(storageUsage.usedBytes)} / ${formatBytes(storageUsage.quotaBytes)} used`
              : 'Cloud Storage & Plans'
          }
          aria-label="Cloud Storage and Plans"
          className={`flex w-full items-center rounded-[10px] text-left text-[var(--sidebar-ink)] transition-colors hover:bg-[var(--sidebar-hover)] hover:text-white ${
            slimMode ? 'justify-center py-2.5' : 'flex-col items-stretch gap-1.5 px-3 py-2'
          }`}
        >
          {slimMode ? (
            <HardDrive className="h-[17px] w-[17px] shrink-0 opacity-85" />
          ) : (
            <>
              <div className="flex w-full items-center justify-between gap-2 text-[11.5px]">
                <span className="flex items-center gap-1.5 font-semibold text-white/90">
                  <Crown className="h-3.5 w-3.5 text-[#FCD34D]" />
                  <span>{storageUsage?.planLabel || 'Student Free'}</span>
                </span>
                <span className="rounded bg-white/12 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-white/90">
                  {storageUsage?.plan === 'pro' ? 'PRO' : 'Upgrade'}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-[#60A5FA] transition-all"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.max(
                        storageUsage && storageUsage.usedBytes > 0 ? 4 : 0,
                        Math.round(
                          ((storageUsage?.usedBytes ?? 0) /
                            Math.max(1, storageUsage?.quotaBytes ?? 25 * 1024 * 1024)) *
                            100
                        )
                      )
                    )}%`,
                  }}
                />
              </div>
              <div className="flex w-full items-center justify-between font-mono text-[9.5px] text-white/65">
                <span>
                  {formatBytes(storageUsage?.usedBytes ?? 0)} /{' '}
                  {formatBytes(storageUsage?.quotaBytes ?? 25 * 1024 * 1024)}
                </span>
                <span>{storageUsage?.aiDailyLimit ?? 30} AI/day</span>
              </div>
            </>
          )}
        </button>

        {slimMode && isRoomsRoute && (
          <button
            type="button"
            onClick={toggleTheme}
            title={`Switch to ${theme === 'light' ? 'Dark' : 'Light'} mode`}
            aria-label="Toggle theme"
            className="flex w-full items-center justify-center rounded-[10px] py-2 text-[var(--sidebar-ink)] transition-colors hover:bg-[var(--sidebar-hover)] hover:text-white"
          >
            {theme === 'light' ? (
              <Moon className="h-[17px] w-[17px] opacity-80" />
            ) : (
              <Sun className="h-[17px] w-[17px] opacity-80" />
            )}
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            setMobileSidebarOpen(false);
            setSettingsOpen(true);
          }}
          title={slimMode ? translate(language, 'nav.settings') : undefined}
          aria-label={translate(language, 'nav.settings')}
          className={`flex w-full items-center rounded-[10px] text-[13px] font-medium text-[var(--sidebar-ink)] transition-colors hover:bg-[var(--sidebar-hover)] hover:text-white ${
            slimMode ? 'justify-center py-2.5' : 'gap-2.5 px-3 py-2'
          }`}
        >
          <Settings className="h-[17px] w-[17px] shrink-0 opacity-80" />
          {!slimMode && <span className="truncate">{translate(language, 'nav.settings')}</span>}
        </button>

        <button
          type="button"
          onClick={() => openAiDrawer()}
          className={`mt-1.5 flex w-full items-center rounded-[10px] bg-white/12 text-left ring-1 ring-white/18 transition-all hover:bg-white/20 ${
            slimMode ? 'justify-center py-2.5' : 'justify-between px-2.5 py-2'
          }`}
          title="Ask akademiai Co-Pilot anything or edit your workspace (⌘J)"
          aria-label="Open akademiai Co-Pilot"
        >
          <span className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 shrink-0 text-[var(--sidebar-spark)]" />
            {!slimMode && (
              <span className="leading-tight">
                <span className="block text-[12px] font-semibold text-white">
                  {translate(language, 'nav.copilot')}
                </span>
                <span className="block text-[10px] text-white/65">
                  {translate(language, 'nav.copilotSub')}
                </span>
              </span>
            )}
          </span>
          {!slimMode && (
            <kbd className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-white">
              ⌘J
            </kbd>
          )}
        </button>

        {slimMode && !isMobileDrawer && (
          <button
            type="button"
            onClick={() => toggleSidebarRail(true)}
            title="Expand sidebar (Ctrl+\)"
            aria-label="Expand sidebar"
            className="mt-1 hidden w-full items-center justify-center rounded-[10px] py-2 text-white/60 transition-colors hover:bg-white/10 hover:text-white lg:flex"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      {!sidebarCollapsed && (
        <aside className="no-print z-30 hidden shrink-0 lg:block">
          {renderSidebarBody(isSlim, false)}
        </aside>
      )}

      {mobileSidebarOpen && (
        <div
          className="no-print fixed inset-0 z-[55] flex bg-black/50 backdrop-blur-[2px] lg:hidden"
          onClick={() => setMobileSidebarOpen(false)}
        >
          <div onClick={(e) => e.stopPropagation()}>{renderSidebarBody(false, true)}</div>
        </div>
      )}
    </>
  );
}
