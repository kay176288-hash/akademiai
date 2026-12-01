import { motion } from 'framer-motion';
import {
  Award,
  BookMarked,
  BookOpen,
  CalendarDays,
  FolderKanban,
  LayoutDashboard,
  Palette,
  Settings,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { useCampusStore } from '../store/useCampusStore';
import type { CampusRoute } from '../types';
import { translate } from '../utils/i18n';
import { AxiomLogo, AxiomWordmark } from './AxiomLogo';

interface NavItem {
  id: CampusRoute;
  label: string;
  icon: typeof LayoutDashboard;
}

export function CampusSidebar() {
  const {
    activeRoute,
    navigate,
    language,
    sidebarCollapsed,
    mobileSidebarOpen,
    setMobileSidebarOpen,
    setSettingsOpen,
    openAiDrawer,
  } = useCampusStore();

  const primaryItems: NavItem[] = [
    { id: 'command', label: translate(language, 'nav.dashboard'), icon: LayoutDashboard },
    { id: 'notes', label: translate(language, 'nav.notes'), icon: BookMarked },
    { id: 'calendar', label: translate(language, 'nav.calendar'), icon: CalendarDays },
    { id: 'library', label: translate(language, 'nav.library'), icon: BookOpen },
    { id: 'projects', label: translate(language, 'nav.projects'), icon: FolderKanban },
    { id: 'rooms', label: translate(language, 'nav.rooms'), icon: Users },
    { id: 'studio', label: translate(language, 'nav.studio'), icon: Palette },
  ];

  const utilityItems: NavItem[] = [
    { id: 'profile', label: translate(language, 'nav.portfolio'), icon: Award },
  ];

  const renderNavButton = (item: NavItem) => {
    const Icon = item.icon;
    const active =
      activeRoute === item.id ||
      (item.id === 'rooms' &&
        (activeRoute === 'community' || activeRoute === 'feed' || activeRoute === 'chat'));
    return (
      <button
        type="button"
        key={item.id}
        onClick={() => navigate(item.id)}
        className={`relative flex w-full items-center justify-between gap-2.5 rounded-[10px] px-3 py-2.5 text-[13.5px] transition-colors duration-150 ${
          active
            ? 'font-semibold text-white'
            : 'font-medium text-[var(--sidebar-ink)] hover:bg-[var(--sidebar-hover)] hover:text-white'
        }`}
      >
        {active && (
          <motion.span
            layoutId="akademiai-sidebar-active-pill"
            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
            className="absolute inset-0 rounded-[10px] bg-[var(--sidebar-active)] shadow-xs ring-1 ring-white/15"
          />
        )}
        <span className="relative z-10 flex min-w-0 items-center gap-3">
          <Icon className={`h-[17px] w-[17px] shrink-0 ${active ? 'text-white' : 'opacity-75'}`} />
          <span className="truncate">{item.label}</span>
        </span>
      </button>
    );
  };

  const sidebarContent = (
    <div className="axiom-sidebar flex h-full w-[236px] flex-col">
      {/* Brand Header */}
      <div className="flex h-16 items-center justify-between px-5">
        <div
          className="flex select-none items-center gap-2.5"
          aria-label="akademiai"
        >
          <AxiomLogo size={34} variant="on-brand" />
          <AxiomWordmark height={19} variant="on-brand" className="mt-[1px]" />
        </div>

        <button
          onClick={() => setMobileSidebarOpen(false)}
          className="rounded-lg p-1.5 text-white/75 hover:bg-white/10 hover:text-white lg:hidden"
          aria-label="Close Menu"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Primary Navigation */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3.5 py-2" aria-label="Workspace navigation">
        {primaryItems.map(renderNavButton)}
      </nav>

      {/* Bottom Utility Section */}
      <div className="space-y-1 border-t border-[var(--sidebar-border)] px-3.5 py-4">
        {utilityItems.map(renderNavButton)}

        <button
          onClick={() => {
            setMobileSidebarOpen(false);
            setSettingsOpen(true);
          }}
          className="flex w-full items-center gap-3 rounded-[10px] px-3 py-2.5 text-[13.5px] font-medium text-[var(--sidebar-ink)] transition-all hover:bg-[var(--sidebar-hover)] hover:text-white"
        >
          <Settings className="h-[17px] w-[17px] shrink-0 opacity-75" />
          <span className="truncate">{translate(language, 'nav.settings')}</span>
        </button>

        <button
          onClick={() => openAiDrawer()}
          className="mt-2.5 flex w-full items-center justify-between rounded-[11px] bg-white/12 px-3 py-2.5 text-left ring-1 ring-white/18 transition-all hover:bg-white/18"
          title="Ask akademiai Co-Pilot anything or edit your workspace (Ctrl+J)"
        >
          <span className="flex items-center gap-2.5">
            <Sparkles className="h-4 w-4 shrink-0 text-[var(--sidebar-spark)]" />
            <span className="leading-tight">
              <span className="block text-[12.5px] font-semibold text-white">
                {translate(language, 'nav.copilot')}
              </span>
              <span className="block text-[10.5px] text-white/65">
                {translate(language, 'nav.copilotSub')}
              </span>
            </span>
          </span>
          <kbd className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
            ⌘J
          </kbd>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {!sidebarCollapsed && (
        <aside className="no-print z-30 hidden shrink-0 lg:block">{sidebarContent}</aside>
      )}

      {mobileSidebarOpen && (
        <div
          className="no-print fixed inset-0 z-[55] flex bg-black/50 lg:hidden"
          onClick={() => setMobileSidebarOpen(false)}
        >
          <div onClick={(e) => e.stopPropagation()}>{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
