import {
  BookMarked,
  CalendarDays,
  LayoutDashboard,
  Menu,
  Palette,
  Users,
} from 'lucide-react';
import { useCampusStore } from '../store/useCampusStore';
import type { CampusRoute } from '../types';
import { translate } from '../utils/i18n';

export function MobileBottomNav() {
  const {
    activeRoute,
    navigate,
    language,
    setMobileSidebarOpen,
    pendingRoomInvites,
    inboxNotifications,
    studios,
    activeCallRoomId,
  } = useCampusStore();

  const roomsBadgeCount =
    pendingRoomInvites.length +
    inboxNotifications.filter((n) => !n.read && (n.kind === 'room_invite' || n.kind === 'message'))
      .length;

  const dueCardsCount = studios.reduce(
    (sum, s) => sum + (s.flashcards || []).filter((c) => c.mastery !== 'mastered').length,
    0
  );

  const normalizedRoute: CampusRoute =
    activeRoute === 'community' || activeRoute === 'feed' || activeRoute === 'chat'
      ? 'rooms'
      : activeRoute;

  const tabs: Array<{
    id: CampusRoute;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
    liveDot?: boolean;
  }> = [
    { id: 'command', label: translate(language, 'nav.dashboard'), icon: LayoutDashboard },
    { id: 'notes', label: 'Notes', icon: BookMarked },
    { id: 'calendar', label: translate(language, 'nav.calendar'), icon: CalendarDays },
    {
      id: 'rooms',
      label: translate(language, 'nav.rooms'),
      icon: Users,
      badge: roomsBadgeCount,
      liveDot: Boolean(activeCallRoomId),
    },
    {
      id: 'studio',
      label: translate(language, 'nav.studio'),
      icon: Palette,
      badge: dueCardsCount > 0 ? Math.min(dueCardsCount, 99) : undefined,
    },
  ];

  return (
    <nav
      aria-label="Mobile workspace navigation"
      className="no-print fixed inset-x-0 bottom-0 z-40 flex h-[58px] items-stretch border-t border-subtle bg-surface/95 px-1 backdrop-blur-md lg:hidden"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const active = normalizedRoute === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => navigate(tab.id)}
            className={`relative flex flex-1 flex-col items-center justify-center gap-0.5 rounded-lg text-[10.5px] font-semibold transition-colors ${
              active ? 'text-[var(--accent-cobalt)]' : 'text-secondary hover:text-primary'
            }`}
          >
            {active && (
              <span
                aria-hidden="true"
                className="absolute top-0 h-[2.5px] w-8 rounded-b-full bg-[var(--accent-cobalt)]"
              />
            )}
            <span className="relative">
              <Icon className="h-[19px] w-[19px]" strokeWidth={active ? 2.2 : 1.85} />
              {tab.liveDot && (
                <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border-2 border-[var(--bg-surface)] bg-[var(--accent-emerald)]" />
              )}
              {!tab.liveDot && tab.badge && tab.badge > 0 ? (
                <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--accent-rose)] px-1 font-mono text-[9px] font-bold text-white">
                  {tab.badge > 9 ? '9+' : tab.badge}
                </span>
              ) : null}
            </span>
            <span className="max-w-[60px] truncate leading-none">{tab.label}</span>
          </button>
        );
      })}

      <button
        type="button"
        onClick={() => setMobileSidebarOpen(true)}
        className="flex flex-1 flex-col items-center justify-center gap-0.5 rounded-lg text-[10.5px] font-semibold text-secondary transition-colors hover:text-primary"
        aria-label="More workspace pages"
      >
        <Menu className="h-[19px] w-[19px]" strokeWidth={1.85} />
        <span className="leading-none">More</span>
      </button>
    </nav>
  );
}
