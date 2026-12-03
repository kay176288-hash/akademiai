import { signOut } from 'firebase/auth';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Award,
  BookMarked,
  BookOpen,
  CalendarDays,
  Check,
  CheckSquare,
  ChevronDown,
  FolderKanban,
  Globe,
  HelpCircle,
  LogOut,
  Menu,
  Mic,
  Moon,
  Palette,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Users,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { auth } from '../services/firebase';
import { useCampusStore } from '../store/useCampusStore';
import type { CampusRoute, QuickCreateAction } from '../types';
import { getLanguageSpec, SUPPORTED_LANGUAGES, translate } from '../utils/i18n';
import { COLOR_PALETTES } from '../utils/palettes';
import { NotificationInbox } from './NotificationInbox';

const ROUTE_HELP: Record<CampusRoute, { page: string; summary: string }> = {
  command: {
    page: 'Dashboard',
    summary:
      'Your daily academic hub: workspace metrics, subject grades, community highlights, quick notes, to-do tasks, and interactive weekly planner.',
  },
  studio: {
    page: 'Visual Study Studio',
    summary:
      'Study visually with an infinite Whiteboard Canvas, interactive AI Concept Mindmaps, and Active Recall Flashcards with AI conceptual grading—plus Full Screen immersive mode.',
  },
  rooms: {
    page: 'Rooms',
    summary:
      'Study together in real-time Public & Private Rooms, discover student rooms, manage friend requests, and hop on live Voice, Video & Screen-Share calls.',
  },
  community: {
    page: 'Rooms',
    summary:
      'Study together in Public & Private Rooms, message friends directly, and join live Voice & Video study calls.',
  },
  feed: {
    page: 'Rooms',
    summary:
      'Study together in Public & Private Rooms, connect with friends, and join live Voice & Video calls.',
  },
  chat: {
    page: 'Rooms · Messages',
    summary:
      'Message friends or study rooms, attach photos or Studio cards, hop on Voice/Video calls, and type "@ai <question>" for instant tutoring.',
  },
  library: {
    page: 'My Library',
    summary:
      'Store PDFs, Google Drive / YouTube / arXiv links, and Markdown guides—or save public study resources from Campus Library.',
  },
  calendar: {
    page: 'Calendar & Timetable',
    summary:
      'Switch between Month, Week, and your recurring Class Timetable. Ask akademiai Co-Pilot or use Ctrl+Shift+G Voice AI to schedule events hands-free.',
  },
  notes: {
    page: 'Subjects & Notes',
    summary:
      'Browse all your subjects in a clean grid, filter notes per subject, or open the full-screen Markdown writing studio with auto-save.',
  },
  projects: {
    page: 'Project Vault',
    summary:
      'Track coding, research, design, and club projects with custom image aspect ratios. Toggle "On Portfolio" to showcase builds on your public student profile.',
  },
  integrations: {
    page: 'Dashboard',
    summary:
      'Your daily academic hub: workspace metrics, subject grades, quick notes, to-do tasks, and interactive weekly planner.',
  },
  profile: {
    page: 'My Portfolio',
    summary:
      'Your shareable student portfolio (/u/handle) with custom background banner, photo positioning, Honors, Projects, Blogs, and Print-to-PDF export.',
  },
  admin: {
    page: 'Founder Admin Panel',
    summary:
      'Owner-only console to monitor students, approve Plus/Pro storage upgrades, moderate cloud files, and publish live campus announcements.',
  },
};

type TopBarMenuKey = 'new' | 'help' | 'settings' | 'profile';

export function CampusTopBar() {
  const {
    theme,
    setTheme,
    toggleTheme,
    palette,
    setPalette,
    language,
    setLanguage,
    activeRoute,
    navigate,
    triggerQuickAction,
    userProfile,
    sidebarCollapsed,
    setSidebarCollapsed,
    setMobileSidebarOpen,
    setCommandPaletteOpen,
    setSettingsOpen,
    storageUsage,
    openAiDrawer,
    pushToast,
  } = useCampusStore();

  const [openMenu, setOpenMenu] = useState<TopBarMenuKey | null>(null);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const handleSignOut = async () => {
    setOpenMenu(null);
    await signOut(auth);
    pushToast({ title: 'Signed out', detail: 'See you next study session.', tone: 'info' });
  };

  const initials = (userProfile?.name || 'S')
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const helpInfo = ROUTE_HELP[activeRoute] ?? ROUTE_HELP.command;
  const activeLangSpec = getLanguageSpec(language);

  const quickActions: Array<{
    label: string;
    icon: typeof CheckSquare;
    action: QuickCreateAction;
  }> = [
    { label: translate(language, 'topbar.newTask'), icon: CheckSquare, action: 'new_task' },
    { label: translate(language, 'topbar.newNote'), icon: BookMarked, action: 'new_note' },
    { label: translate(language, 'topbar.newEvent'), icon: CalendarDays, action: 'new_event' },
    { label: translate(language, 'topbar.newLibrary'), icon: BookOpen, action: 'new_library' },
    { label: translate(language, 'topbar.newProject'), icon: FolderKanban, action: 'new_project' },
    { label: translate(language, 'topbar.newStudio'), icon: Palette, action: 'new_studio' },
    { label: translate(language, 'topbar.newRoom'), icon: Users, action: 'new_room' },
  ];

  const isRoomsRoute =
    activeRoute === 'rooms' ||
    activeRoute === 'community' ||
    activeRoute === 'feed' ||
    activeRoute === 'chat';

  return (
    <header
      ref={barRef}
      className={`no-print sticky top-0 z-50 h-[52px] shrink-0 items-center justify-between gap-2 border-b border-subtle bg-surface/95 px-3 backdrop-blur-md sm:gap-3 sm:px-5 ${
        isRoomsRoute ? 'flex lg:hidden' : 'flex'
      }`}
    >
      {/* Left: Mobile Menu / Expand Sidebar Toggle + Tactile Inline Search Bar */}
      <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-2.5">
        <button
          type="button"
          onClick={() => setMobileSidebarOpen(true)}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-secondary transition-colors hover:bg-[var(--accent-cobalt-soft)] hover:text-[var(--accent-cobalt)] lg:hidden"
          aria-label="Open Navigation"
        >
          <Menu className="h-5 w-5" />
        </button>

        {sidebarCollapsed && (
          <button
            type="button"
            onClick={() => setSidebarCollapsed(false)}
            className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-subtle bg-canvas text-secondary transition-all duration-150 hover:border-[var(--accent-cobalt)] hover:bg-[var(--accent-cobalt-soft)] hover:text-[var(--accent-cobalt)] lg:flex"
            title="Show akademiai Sidebar"
            aria-label="Show akademiai Sidebar"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
        )}

        <button
          type="button"
          onClick={() => setCommandPaletteOpen(true)}
          aria-label="Search workspace"
          className="group flex min-w-0 flex-1 max-w-md items-center justify-between gap-2 rounded-xl border border-subtle bg-canvas/70 px-2.5 py-2 text-[13px] text-muted transition-all duration-150 hover:border-[var(--accent-cobalt)]/45 hover:bg-[var(--accent-cobalt-soft)]/45 hover:text-primary hover:shadow-xs sm:gap-3 sm:px-3 sm:text-[13.5px]"
        >
          <span className="flex min-w-0 flex-1 items-center gap-2">
            <Search className="h-4 w-4 shrink-0 text-muted transition-colors group-hover:text-[var(--accent-cobalt)]" />
            <span className="truncate">{translate(language, 'topbar.searchPlaceholder')}</span>
          </span>
          <kbd className="hidden shrink-0 rounded-md border border-subtle bg-surface px-1.5 py-0.5 font-mono text-[10px] font-semibold text-muted transition-colors group-hover:border-[var(--accent-cobalt)]/35 group-hover:text-[var(--accent-cobalt)] md:inline">
            ⌘K
          </kbd>
        </button>
      </div>

      {/* Right: Crisp Tactile Utility Cluster (Reliable Click-to-Toggle Menus) */}
      <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
        {/* Outlined + New Action Button */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu((cur) => (cur === 'new' ? null : 'new'))}
            aria-expanded={openMenu === 'new'}
            className={`flex items-center gap-1.5 rounded-[10px] border px-2.5 py-1.5 text-[12.5px] font-semibold transition-all duration-150 active:scale-95 sm:px-3 ${
              openMenu === 'new'
                ? 'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt)] text-white shadow-sm'
                : 'border-[var(--accent-cobalt)]/40 bg-[var(--accent-cobalt-soft)]/70 text-[var(--accent-cobalt)] hover:bg-[var(--accent-cobalt)] hover:text-white hover:shadow-sm'
            }`}
          >
            <Plus className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">{translate(language, 'topbar.new')}</span>
          </button>

          <AnimatePresence>
            {openMenu === 'new' && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.97 }}
                transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                className="axiom-panel absolute right-0 top-full z-50 mt-2 w-56 bg-surface p-1.5"
              >
                {quickActions.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      type="button"
                      key={item.action}
                      onClick={() => {
                        setOpenMenu(null);
                        triggerQuickAction(item.action);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-left text-[12.5px] font-medium text-primary transition-colors hover:bg-[var(--accent-cobalt-soft)] hover:text-[var(--accent-cobalt)]"
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0 text-[var(--accent-cobalt)]" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Push-to-Talk Voice Command Trigger (Hold Ctrl+Shift+G) */}
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent('axiom:trigger-voice-pill'))}
          className="hidden h-9 w-9 items-center justify-center rounded-xl text-secondary transition-all duration-150 hover:bg-[var(--accent-cobalt-soft)] hover:text-[var(--accent-cobalt)] hover:ring-1 hover:ring-[var(--accent-cobalt)]/25 active:scale-95 sm:flex"
          title="Voice AI Command (Hold Ctrl+Shift+G to speak)"
          aria-label="Voice AI Command"
        >
          <Mic className="h-[17px] w-[17px]" />
        </button>

        {/* Top-Bar Inbox & Real Laptop OS Notifications */}
        <NotificationInbox />

        {/* Contextual Help (click-to-toggle) */}
        <div className="relative hidden sm:block">
          <button
            type="button"
            onClick={() => setOpenMenu((cur) => (cur === 'help' ? null : 'help'))}
            aria-expanded={openMenu === 'help'}
            className={`flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-150 active:scale-95 ${
              openMenu === 'help'
                ? 'bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)] ring-1 ring-[var(--accent-cobalt)]/30'
                : 'text-secondary hover:bg-[var(--accent-cobalt-soft)] hover:text-[var(--accent-cobalt)] hover:ring-1 hover:ring-[var(--accent-cobalt)]/25'
            }`}
            title={translate(language, 'topbar.help')}
            aria-label="Help"
          >
            <HelpCircle className="h-[17px] w-[17px]" />
          </button>

          <AnimatePresence>
            {openMenu === 'help' && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.97 }}
                transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                className="axiom-panel absolute right-0 top-full z-50 mt-2 w-80 space-y-3 bg-surface p-4"
              >
                <div>
                  <div className="text-[12px] font-bold text-[var(--accent-cobalt)]">
                    {helpInfo.page}
                  </div>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-secondary">
                    {helpInfo.summary}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    openAiDrawer({
                      presetPrompt: `Explain everything I can do on the "${helpInfo.page}" page and what each feature does.`,
                    });
                  }}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-cobalt)] py-2 text-[12px] font-semibold text-white transition-opacity hover:opacity-95"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Ask Co-Pilot About This Page</span>
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Light / Dark Toggle */}
        <button
          type="button"
          onClick={toggleTheme}
          className="flex h-9 w-9 items-center justify-center rounded-xl text-secondary transition-all duration-150 hover:bg-[var(--accent-cobalt-soft)] hover:text-[var(--accent-cobalt)] hover:ring-1 hover:ring-[var(--accent-cobalt)]/25 active:scale-95"
          title={`Switch to ${theme === 'light' ? 'Dark' : 'Light'} mode`}
          aria-label="Toggle Theme"
        >
          {theme === 'light' ? (
            <Moon className="h-[17px] w-[17px]" />
          ) : (
            <Sun className="h-[17px] w-[17px]" />
          )}
        </button>

        {/* Settings Button (Click opens Quick Settings popover with All Settings shortcut) */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu((cur) => (cur === 'settings' ? null : 'settings'))}
            aria-expanded={openMenu === 'settings'}
            className={`flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-150 active:scale-95 ${
              openMenu === 'settings'
                ? 'bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)] ring-1 ring-[var(--accent-cobalt)]/30'
                : 'text-secondary hover:bg-[var(--accent-cobalt-soft)] hover:text-[var(--accent-cobalt)] hover:ring-1 hover:ring-[var(--accent-cobalt)]/25'
            }`}
            title={translate(language, 'topbar.settings')}
            aria-label="Settings"
          >
            <Settings className="h-[17px] w-[17px]" />
          </button>

          <AnimatePresence>
            {openMenu === 'settings' && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.97 }}
                transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                className="axiom-panel absolute right-0 top-full z-50 mt-2 w-64 space-y-3 bg-surface p-3.5"
              >
                {/* Theme quick toggle */}
                <div>
                  <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-muted">
                    {translate(language, 'settings.appearance')}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setTheme('light')}
                      className={`flex items-center justify-center gap-1.5 rounded-lg border py-1.5 text-[12px] font-semibold transition-colors ${
                        theme === 'light'
                          ? 'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]'
                          : 'border-subtle bg-canvas text-secondary hover:border-strong hover:text-primary'
                      }`}
                    >
                      <Sun className="h-3.5 w-3.5" />
                      <span>{translate(language, 'settings.light')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setTheme('dark')}
                      className={`flex items-center justify-center gap-1.5 rounded-lg border py-1.5 text-[12px] font-semibold transition-colors ${
                        theme === 'dark'
                          ? 'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]'
                          : 'border-subtle bg-canvas text-secondary hover:border-strong hover:text-primary'
                      }`}
                    >
                      <Moon className="h-3.5 w-3.5" />
                      <span>{translate(language, 'settings.dark')}</span>
                    </button>
                  </div>
                </div>

                {/* Palette quick dots */}
                <div>
                  <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-muted">
                    {translate(language, 'settings.palette')}
                  </div>
                  <div className="flex items-center justify-between gap-1.5">
                    {COLOR_PALETTES.map((p) => {
                      const active = palette === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setPalette(p.id)}
                          title={p.name}
                          className={`flex h-7 flex-1 items-center justify-center rounded-lg border transition-all ${
                            active
                              ? 'border-[var(--accent-cobalt)] ring-2 ring-[var(--accent-cobalt)]/35'
                              : 'border-subtle hover:scale-105'
                          }`}
                          style={{ backgroundColor: p.swatches[0] }}
                        >
                          {active && <Check className="h-3.5 w-3.5 text-white drop-shadow" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Quick Language Switcher */}
                <div>
                  <div className="mb-1 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-muted">
                    <span className="flex items-center gap-1">
                      <Globe className="h-3 w-3 text-[var(--accent-cobalt)]" />
                      {translate(language, 'settings.language')}
                    </span>
                    <span className="font-mono text-[10px] text-primary">
                      {activeLangSpec.countryCode}
                    </span>
                  </div>
                  <select
                    data-no-translate="true"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value as typeof language)}
                    className="w-full rounded-lg border border-subtle bg-canvas px-2.5 py-1.5 text-[12px] font-semibold text-primary focus:border-[var(--accent-cobalt)] focus:outline-none"
                  >
                    {SUPPORTED_LANGUAGES.map((l) => (
                      <option key={l.code} value={l.code}>
                        {l.nativeName} ({l.englishName})
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    setSettingsOpen(true);
                  }}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-cobalt-soft)] py-1.5 text-[12px] font-semibold text-[var(--accent-cobalt)] transition-colors hover:bg-[var(--accent-cobalt)] hover:text-white"
                >
                  <Settings className="h-3.5 w-3.5" />
                  <span>{translate(language, 'settings.openFull')}</span>
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="mx-0.5 hidden h-6 w-px bg-[var(--border-subtle)] sm:block" />

        {/* Student Profile Pill Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu((cur) => (cur === 'profile' ? null : 'profile'))}
            aria-expanded={openMenu === 'profile'}
            className={`flex items-center gap-2 rounded-full py-1 pl-1 pr-1.5 transition-all duration-150 sm:gap-2.5 sm:pr-2.5 ${
              openMenu === 'profile'
                ? 'bg-[var(--accent-cobalt-soft)] ring-1 ring-[var(--accent-cobalt)]/30'
                : 'hover:bg-[var(--accent-cobalt-soft)]/70 hover:ring-1 hover:ring-[var(--accent-cobalt)]/25'
            }`}
          >
            {userProfile?.avatarUrl ? (
              <img
                src={userProfile.avatarUrl}
                alt={userProfile.name}
                className="h-8 w-8 rounded-full border border-subtle object-cover"
              />
            ) : (
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--accent-cobalt)] font-display text-[12px] font-bold text-white">
                {initials}
              </div>
            )}
            <span
              data-no-translate="true"
              className="hidden max-w-[140px] truncate text-[13.5px] font-semibold text-primary sm:inline"
            >
              {userProfile?.name || 'Student'}
            </span>
            <ChevronDown className="hidden h-3.5 w-3.5 text-muted sm:inline" />
          </button>

          <AnimatePresence>
            {openMenu === 'profile' && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.97 }}
                transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                className="axiom-panel absolute right-0 top-full z-50 mt-2 w-56 bg-surface p-1.5"
              >
                <div data-no-translate="true" className="border-b border-subtle px-3 py-2.5">
                  <div className="truncate text-[13px] font-bold text-primary">
                    {userProfile?.name || 'Student'}
                  </div>
                  <div className="truncate font-mono text-[11px] text-muted">
                    @{userProfile?.handle || 'student'}
                  </div>
                </div>
                <div className="py-1">
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      navigate('profile');
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[12.5px] font-medium text-primary transition-colors hover:bg-[var(--accent-cobalt-soft)] hover:text-[var(--accent-cobalt)]"
                  >
                    <Award className="h-4 w-4 text-muted" />
                    <span>{translate(language, 'topbar.profile')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      setSettingsOpen(true);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[12.5px] font-medium text-primary transition-colors hover:bg-[var(--accent-cobalt-soft)] hover:text-[var(--accent-cobalt)]"
                  >
                    <Settings className="h-4 w-4 text-muted" />
                    <span>{translate(language, 'topbar.settings')}</span>
                  </button>
                  {storageUsage?.isOwner && (
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenu(null);
                        navigate('admin');
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[12.5px] font-semibold text-[var(--accent-emerald)] transition-colors hover:bg-[var(--accent-emerald-soft)]"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      <span>Admin Panel</span>
                    </button>
                  )}
                </div>
                <div className="border-t border-subtle pt-1">
                  <button
                    type="button"
                    onClick={() => void handleSignOut()}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[12.5px] font-medium text-[var(--accent-rose)] transition-colors hover:bg-[var(--accent-rose-soft)]"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>{translate(language, 'topbar.signOut')}</span>
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </header>
  );
}
