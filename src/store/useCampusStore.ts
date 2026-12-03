import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  AIExplainerPayload,
  AISettings,
  CalendarEvent,
  CampusPost,
  CampusRoute,
  CampusUser,
  ChatRoom,
  ColorPaletteId,
  FocusLog,
  FriendshipDoc,
  InboxNotification,
  LanguageCode,
  LibraryItem,
  NoteDoc,
  ProjectDoc,
  ProviderDiagnosticResult,
  QuickCreateAction,
  StudioMode,
  StudioWorkspace,
  SubjectDoc,
  TaskItem,
  ThemeMode,
  TimetableSlot,
  UserPresence,
  UserPresenceStatus,
} from '../types';
import { fetchStorageUsage, type StorageUsageSnapshot } from '../services/edgeApi';
import { applyLanguageToDocument } from '../utils/i18n';

export function getEnvDefaultAISettings(): AISettings {
  return {
    // AI provider keys live exclusively as encrypted Cloudflare Worker Secrets (`akademiai-api`).
    // Keeping these empty ensures zero API secrets ship in the browser JS bundle.
    geminiApiKey: '',
    openrouterApiKey: '',
    groqApiKey: '',
    geminiEnabled: true,
    openrouterEnabled: true,
    groqEnabled: false,
    groqCircuitBrokenUntil: null,
    lastActiveEngine: 'gemini:gemini-3.5-flash',
  };
}

export interface ToastMessage {
  id: string;
  title: string;
  detail?: string;
  tone: 'info' | 'success' | 'warning' | 'error';
}

export function resolveRouteFromPathname(pathname: string): {
  route: CampusRoute;
  publicHandle: string | null;
  studioId: string | null;
} {
  if (pathname.startsWith('/u/')) {
    const handle = decodeURIComponent(pathname.slice(3).split('/')[0] || '').trim();
    return { route: 'profile', publicHandle: handle || null, studioId: null };
  }
  if (pathname.startsWith('/studio/')) {
    const studioId = decodeURIComponent(pathname.slice(8).split('/')[0] || '').trim();
    return { route: 'studio', publicHandle: null, studioId: studioId || null };
  }
  if (pathname.startsWith('/studio')) return { route: 'studio', publicHandle: null, studioId: null };
  if (
    pathname.startsWith('/rooms') ||
    pathname.startsWith('/community') ||
    pathname.startsWith('/feed') ||
    pathname.startsWith('/chat')
  ) {
    return { route: 'rooms', publicHandle: null, studioId: null };
  }
  if (pathname.startsWith('/library')) return { route: 'library', publicHandle: null, studioId: null };
  if (pathname.startsWith('/calendar')) return { route: 'calendar', publicHandle: null, studioId: null };
  if (pathname.startsWith('/notes')) return { route: 'notes', publicHandle: null, studioId: null };
  if (pathname.startsWith('/projects')) return { route: 'projects', publicHandle: null, studioId: null };
  if (pathname.startsWith('/connections') || pathname.startsWith('/integrations')) {
    return { route: 'command', publicHandle: null, studioId: null };
  }
  if (pathname.startsWith('/profile')) return { route: 'profile', publicHandle: null, studioId: null };
  if (pathname.startsWith('/admin')) return { route: 'admin', publicHandle: null, studioId: null };
  return { route: 'command', publicHandle: null, studioId: null };
}

function routeToPath(route: CampusRoute, publicHandle?: string | null): string {
  if (route === 'profile' && publicHandle) return `/u/${encodeURIComponent(publicHandle)}`;
  if (route === 'rooms' || route === 'community' || route === 'feed' || route === 'chat') {
    return '/rooms';
  }
  if (route === 'integrations') return '/';
  if (route === 'command') return '/';
  return `/${route}`;
}

interface CampusState {
  // Persisted lightweight preferences ONLY (ZERO demo user/workspace data)
  theme: ThemeMode;
  palette: ColorPaletteId;
  paletteCustomized: boolean;
  language: LanguageCode;
  aiSettings: AISettings;

  // Real Firebase Auth & Live Firestore Data
  authReady: boolean;
  authUid: string | null;
  authEmail: string | null;
  authDisplayName: string | null;
  authEmailVerified: boolean;
  authCheckInProgress: boolean;
  userProfile: CampusUser | null;
  profileLoaded: boolean;

  subjects: SubjectDoc[];
  notes: NoteDoc[];
  tasks: TaskItem[];
  events: CalendarEvent[];
  timetable: TimetableSlot[];
  focusLogs: FocusLog[];
  myProjects: ProjectDoc[];
  myLibrary: LibraryItem[];
  publicLibrary: LibraryItem[];
  posts: CampusPost[];
  chatRooms: ChatRoom[];
  pendingRoomInvites: ChatRoom[];
  friendships: FriendshipDoc[];
  presenceMap: Record<string, UserPresence>;
  myPresenceStatus: UserPresenceStatus;
  studios: StudioWorkspace[];
  pendingStudioInvites: StudioWorkspace[];

  // Navigation & Global UI
  activeRoute: CampusRoute;
  publicProfileHandle: string | null;
  sidebarCollapsed: boolean;
  sidebarMode: 'auto' | 'expanded' | 'slim';
  mobileSidebarOpen: boolean;
  commandPaletteOpen: boolean;
  settingsOpen: boolean;
  upgradeModalOpen: boolean;
  upgradeModalReason: string | null;
  upgradeModalTab: 'plans' | 'files' | 'owner';
  storageUsage: StorageUsageSnapshot | null;
  aiDrawerOpen: boolean;
  aiDrawerPayload: AIExplainerPayload | null;
  providerDiagnostics: ProviderDiagnosticResult[];
  toasts: ToastMessage[];
  inboxNotifications: InboxNotification[];
  desktopNotificationsEnabled: boolean;

  // Cross-module quick trigger (e.g., Share Project to Feed, Jump to Note/Library/Chat/Subject, + New modals)
  pendingShareProjectId: string | null;
  pendingQuickAction: QuickCreateAction | null;
  activeChatId: string | null;
  activeNoteId: string | null;
  activeSharedNote: NoteDoc | null;
  activeSubjectFilterId: string | null;
  activeLibraryItemId: string | null;
  activeSharedLibraryItem: LibraryItem | null;
  activeSharedProject: ProjectDoc | null;
  activeCallRoomId: string | null;
  pendingJoinCall: { roomId: string; video: boolean; nonce: number } | null;
  calendarSubView: 'month' | 'week' | 'timetable';
  communitySubTab: 'feed' | 'network' | 'messages' | 'saved';
  activeStudioId: string | null;
  studioMode: StudioMode;
  guideDismissed: boolean;

  // Global Focus Timer
  focusPresetMinutes: number;
  focusSecondsLeft: number;
  focusRunning: boolean;

  // Actions
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  setPalette: (palette: ColorPaletteId) => void;
  setLanguage: (language: LanguageCode) => void;
  navigate: (route: CampusRoute, opts?: { publicHandle?: string | null }) => void;
  openPublicProfile: (handle: string) => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  toggleSidebarCollapsed: () => void;
  setSidebarMode: (mode: 'auto' | 'expanded' | 'slim') => void;
  toggleSidebarRail: (currentlySlim: boolean) => void;
  setMobileSidebarOpen: (open: boolean) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setSettingsOpen: (open: boolean) => void;
  openUpgradeModal: (reason?: string | null, tab?: 'plans' | 'files' | 'owner') => void;
  closeUpgradeModal: () => void;
  setUpgradeModalTab: (tab: 'plans' | 'files' | 'owner') => void;
  setStorageUsage: (usage: StorageUsageSnapshot | null) => void;
  refreshStorageUsage: () => Promise<StorageUsageSnapshot | null>;
  openAiDrawer: (payload?: AIExplainerPayload | null) => void;
  closeAiDrawer: () => void;
  setPendingShareProjectId: (projectId: string | null) => void;
  triggerQuickAction: (action: QuickCreateAction) => void;
  clearPendingQuickAction: () => void;
  setActiveChatId: (chatId: string | null) => void;
  setActiveNoteId: (noteId: string | null) => void;
  setActiveSharedNote: (note: NoteDoc | null) => void;
  setActiveSubjectFilterId: (subjectId: string | null) => void;
  setActiveLibraryItemId: (itemId: string | null) => void;
  setActiveSharedLibraryItem: (item: LibraryItem | null) => void;
  setActiveSharedProject: (project: ProjectDoc | null) => void;
  setActiveCallRoomId: (roomId: string | null) => void;
  requestJoinCall: (roomId: string, video: boolean) => void;
  clearPendingJoinCall: () => void;
  setCalendarSubView: (view: 'month' | 'week' | 'timetable') => void;
  setCommunitySubTab: (tab: 'feed' | 'network' | 'messages' | 'saved') => void;
  setActiveStudioId: (id: string | null) => void;
  setStudioMode: (mode: StudioMode) => void;
  setGuideDismissed: (dismissed: boolean) => void;

  // Auth & Live Data Setters
  setAuthUser: (
    auth: {
      uid: string;
      email: string | null;
      displayName: string | null;
      emailVerified: boolean;
    } | null
  ) => void;
  setAuthEmailVerified: (verified: boolean) => void;
  setAuthCheckInProgress: (busy: boolean) => void;
  setUserProfile: (profile: CampusUser | null) => void;
  setSubjects: (items: SubjectDoc[]) => void;
  setNotes: (items: NoteDoc[]) => void;
  setTasks: (items: TaskItem[]) => void;
  setEvents: (items: CalendarEvent[]) => void;
  setTimetable: (items: TimetableSlot[]) => void;
  setFocusLogs: (items: FocusLog[]) => void;
  setMyProjects: (items: ProjectDoc[]) => void;
  setMyLibrary: (items: LibraryItem[]) => void;
  setPublicLibrary: (items: LibraryItem[]) => void;
  setPosts: (items: CampusPost[]) => void;
  setChatRooms: (items: ChatRoom[]) => void;
  setPendingRoomInvites: (items: ChatRoom[]) => void;
  setFriendships: (items: FriendshipDoc[]) => void;
  setPresenceMap: (map: Record<string, UserPresence>) => void;
  setMyPresenceStatus: (status: UserPresenceStatus) => void;
  setStudios: (items: StudioWorkspace[]) => void;
  setPendingStudioInvites: (items: StudioWorkspace[]) => void;
  clearSignedOutData: () => void;

  // Focus Timer Controls
  setFocusPreset: (minutes: number) => void;
  setFocusRunning: (running: boolean) => void;
  tickFocusTimer: () => boolean; // returns true when session reaches 0
  resetFocusTimer: () => void;

  // AI Settings & Diagnostics
  updateAISettings: (patch: Partial<AISettings>) => void;
  resetAISettingsToEnv: () => void;
  tripGroqCircuitBreaker: (untilEpochMs: number) => void;
  resetGroqCircuitBreaker: () => void;
  setProviderDiagnostics: (results: ProviderDiagnosticResult[]) => void;

  // Toasts & Inbox Notifications
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
  pushInboxNotification: (item: Omit<InboxNotification, 'id' | 'read'>) => void;
  markInboxRead: (id: string) => void;
  markAllInboxRead: () => void;
  dismissInboxNotification: (id: string) => void;
  clearInboxNotifications: () => void;
  setDesktopNotificationsEnabled: (enabled: boolean) => void;
}

const initialUrl =
  typeof window !== 'undefined'
    ? resolveRouteFromPathname(window.location.pathname)
    : { route: 'command' as CampusRoute, publicHandle: null, studioId: null };

export const useCampusStore = create<CampusState>()(
  persist(
    (set, get) => ({
      theme: 'light',
      palette: 'indigo',
      paletteCustomized: false,
      language: 'en',
      aiSettings: getEnvDefaultAISettings(),

      authReady: false,
      authUid: null,
      authEmail: null,
      authDisplayName: null,
      authEmailVerified: false,
      authCheckInProgress: false,
      userProfile: null,
      profileLoaded: false,

      subjects: [],
      notes: [],
      tasks: [],
      events: [],
      timetable: [],
      focusLogs: [],
      myProjects: [],
      myLibrary: [],
      publicLibrary: [],
      posts: [],
      chatRooms: [],
      pendingRoomInvites: [],
      friendships: [],
      presenceMap: {},
      myPresenceStatus: 'online',
      studios: [],
      pendingStudioInvites: [],

      activeRoute: initialUrl.route,
      publicProfileHandle: initialUrl.publicHandle,
      sidebarCollapsed: false,
      sidebarMode: 'auto',
      mobileSidebarOpen: false,
      commandPaletteOpen: false,
      settingsOpen: false,
      upgradeModalOpen: false,
      upgradeModalReason: null,
      upgradeModalTab: 'plans',
      storageUsage: null,
      aiDrawerOpen: false,
      aiDrawerPayload: null,
      providerDiagnostics: [],
      toasts: [],
      inboxNotifications: [],
      desktopNotificationsEnabled: true,

      pendingShareProjectId: null,
      pendingQuickAction: null,
      activeChatId: null,
      activeNoteId: null,
      activeSharedNote: null,
      activeSubjectFilterId: null,
      activeLibraryItemId: null,
      activeSharedLibraryItem: null,
      activeSharedProject: null,
      activeCallRoomId: null,
      pendingJoinCall: null,
      calendarSubView: 'week',
      communitySubTab: 'feed',
      activeStudioId: initialUrl.studioId,
      studioMode: 'whiteboard',
      guideDismissed: false,

      focusPresetMinutes: 25,
      focusSecondsLeft: 25 * 60,
      focusRunning: false,

      setTheme: (theme) => {
        if (typeof document !== 'undefined') {
          document.documentElement.setAttribute('data-theme', theme);
        }
        set({ theme });
      },

      toggleTheme: () => {
        const next: ThemeMode = get().theme === 'light' ? 'dark' : 'light';
        get().setTheme(next);
      },

      setPalette: (palette) => {
        if (typeof document !== 'undefined') {
          document.documentElement.setAttribute('data-palette', palette);
        }
        set({ palette, paletteCustomized: true });
      },

      setLanguage: (language) => {
        applyLanguageToDocument(language);
        set({ language });
      },

      navigate: (route, opts) => {
        const publicHandle = opts?.publicHandle !== undefined ? opts.publicHandle : null;
        const normalizedRoute: CampusRoute =
          route === 'community' || route === 'feed' || route === 'chat'
            ? 'rooms'
            : route === 'integrations'
              ? 'command'
              : route;
        const nextCommunityTab =
          route === 'chat' ? 'messages' : route === 'feed' ? 'feed' : get().communitySubTab;

        if (typeof window !== 'undefined') {
          const nextPath = routeToPath(normalizedRoute, publicHandle);
          if (window.location.pathname !== nextPath) {
            try {
              window.history.pushState({ route: normalizedRoute, publicHandle }, '', nextPath);
            } catch {
              // ignore sandbox history restriction
            }
          }
        }
        set({
          activeRoute: normalizedRoute,
          communitySubTab: nextCommunityTab,
          publicProfileHandle: publicHandle,
          mobileSidebarOpen: false,
        });
      },

      openPublicProfile: (handle) => {
        const myHandle = get().userProfile?.handle?.toLowerCase();
        const target = handle.trim().toLowerCase().replace(/^@/, '');
        if (myHandle && target === myHandle) {
          get().navigate('profile', { publicHandle: null });
        } else {
          get().navigate('profile', { publicHandle: target });
        }
      },

      setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),
      toggleSidebarCollapsed: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      setSidebarMode: (sidebarMode) => set({ sidebarMode, sidebarCollapsed: false }),
      toggleSidebarRail: (currentlySlim) =>
        set({ sidebarMode: currentlySlim ? 'expanded' : 'slim', sidebarCollapsed: false }),
      setMobileSidebarOpen: (open) => set({ mobileSidebarOpen: open }),
      setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),
      setSettingsOpen: (open) => set({ settingsOpen: open }),
      openUpgradeModal: (reason = null, tab = 'plans') =>
        set({
          upgradeModalOpen: true,
          upgradeModalReason: reason ?? null,
          upgradeModalTab: tab,
        }),
      closeUpgradeModal: () =>
        set({ upgradeModalOpen: false, upgradeModalReason: null }),
      setUpgradeModalTab: (upgradeModalTab) => set({ upgradeModalTab }),
      setStorageUsage: (storageUsage) => set({ storageUsage }),
      refreshStorageUsage: async () => {
        const snapshot = await fetchStorageUsage();
        if (snapshot) set({ storageUsage: snapshot });
        return snapshot;
      },

      openAiDrawer: (payload = null) =>
        set({ aiDrawerOpen: true, aiDrawerPayload: payload ?? null }),
      closeAiDrawer: () => set({ aiDrawerOpen: false }),

      setPendingShareProjectId: (projectId) => set({ pendingShareProjectId: projectId }),
      triggerQuickAction: (action) => {
        const routeByAction: Record<QuickCreateAction, CampusRoute> = {
          new_task: 'command',
          new_note: 'notes',
          new_event: 'calendar',
          new_library: 'library',
          new_project: 'projects',
          new_studio: 'studio',
          new_room: 'rooms',
        };
        set({ pendingQuickAction: action });
        get().navigate(routeByAction[action]);
      },
      clearPendingQuickAction: () => set({ pendingQuickAction: null }),
      setActiveChatId: (chatId) => set({ activeChatId: chatId }),
      setActiveNoteId: (noteId) => set({ activeNoteId: noteId }),
      setActiveSharedNote: (activeSharedNote) => set({ activeSharedNote }),
      setActiveSubjectFilterId: (activeSubjectFilterId) => set({ activeSubjectFilterId }),
      setActiveLibraryItemId: (itemId) => set({ activeLibraryItemId: itemId }),
      setActiveSharedLibraryItem: (activeSharedLibraryItem) => set({ activeSharedLibraryItem }),
      setActiveSharedProject: (activeSharedProject) => set({ activeSharedProject }),
      setActiveCallRoomId: (activeCallRoomId) => set({ activeCallRoomId }),
      requestJoinCall: (roomId, video) => {
        set((s) => ({
          activeChatId: roomId,
          pendingJoinCall: { roomId, video, nonce: (s.pendingJoinCall?.nonce ?? 0) + 1 },
        }));
        get().navigate('rooms');
      },
      clearPendingJoinCall: () => set({ pendingJoinCall: null }),
      setCalendarSubView: (calendarSubView) => set({ calendarSubView }),
      setCommunitySubTab: (communitySubTab) => set({ communitySubTab }),
      setActiveStudioId: (activeStudioId) => set({ activeStudioId }),
      setStudioMode: (studioMode) => set({ studioMode }),
      setGuideDismissed: (guideDismissed) => set({ guideDismissed }),

      setAuthUser: (authInfo) =>
        set({
          authReady: true,
          authUid: authInfo?.uid ?? null,
          authEmail: authInfo?.email ?? null,
          authDisplayName: authInfo?.displayName ?? null,
          authEmailVerified: authInfo?.emailVerified ?? false,
          profileLoaded: authInfo ? get().profileLoaded : false,
        }),

      setAuthEmailVerified: (verified) => set({ authEmailVerified: verified }),
      setAuthCheckInProgress: (busy) => set({ authCheckInProgress: busy }),
      setUserProfile: (profile) => set({ userProfile: profile, profileLoaded: true }),
      setSubjects: (subjects) => set({ subjects }),
      setNotes: (notes) => set({ notes }),
      setTasks: (tasks) => set({ tasks }),
      setEvents: (events) => set({ events }),
      setTimetable: (timetable) => set({ timetable }),
      setFocusLogs: (focusLogs) => set({ focusLogs }),
      setMyProjects: (myProjects) => set({ myProjects }),
      setMyLibrary: (myLibrary) => set({ myLibrary }),
      setPublicLibrary: (publicLibrary) => set({ publicLibrary }),
      setPosts: (posts) => set({ posts }),
      setChatRooms: (chatRooms) => set({ chatRooms }),
      setPendingRoomInvites: (pendingRoomInvites) => set({ pendingRoomInvites }),
      setFriendships: (friendships) => set({ friendships }),
      setPresenceMap: (presenceMap) => set({ presenceMap }),
      setMyPresenceStatus: (myPresenceStatus) => set({ myPresenceStatus }),
      setStudios: (studios) => set({ studios }),
      setPendingStudioInvites: (pendingStudioInvites) => set({ pendingStudioInvites }),

      clearSignedOutData: () =>
        set({
          authUid: null,
          authEmail: null,
          authDisplayName: null,
          authEmailVerified: false,
          userProfile: null,
          profileLoaded: false,
          subjects: [],
          notes: [],
          tasks: [],
          events: [],
          timetable: [],
          focusLogs: [],
          myProjects: [],
          myLibrary: [],
          publicLibrary: [],
          posts: [],
          chatRooms: [],
          pendingRoomInvites: [],
          friendships: [],
          presenceMap: {},
          studios: [],
          pendingStudioInvites: [],
          inboxNotifications: [],
          activeChatId: null,
          activeNoteId: null,
          activeSubjectFilterId: null,
          activeLibraryItemId: null,
          activeStudioId: null,
          pendingQuickAction: null,
          focusRunning: false,
          storageUsage: null,
          upgradeModalOpen: false,
          upgradeModalReason: null,
        }),

      setFocusPreset: (minutes) => {
        const clamped = Math.max(1, Math.min(180, Math.round(minutes)));
        set({
          focusPresetMinutes: clamped,
          focusSecondsLeft: clamped * 60,
          focusRunning: false,
        });
      },

      setFocusRunning: (running) => set({ focusRunning: running }),

      tickFocusTimer: () => {
        const cur = get().focusSecondsLeft;
        if (cur <= 1) {
          set({
            focusSecondsLeft: get().focusPresetMinutes * 60,
            focusRunning: false,
          });
          return true;
        }
        set({ focusSecondsLeft: cur - 1 });
        return false;
      },

      resetFocusTimer: () =>
        set((s) => ({
          focusSecondsLeft: s.focusPresetMinutes * 60,
          focusRunning: false,
        })),

      updateAISettings: (patch) =>
        set((s) => ({ aiSettings: { ...s.aiSettings, ...patch } })),

      resetAISettingsToEnv: () => set({ aiSettings: getEnvDefaultAISettings() }),

      tripGroqCircuitBreaker: (untilEpochMs) => {
        set((s) => ({
          aiSettings: { ...s.aiSettings, groqCircuitBrokenUntil: untilEpochMs },
        }));
        get().pushToast({
          title: 'Groq Circuit Breaker Tripped (30 min)',
          detail: 'Timeout/network error detected. Automatically routed to Gemini/OpenRouter.',
          tone: 'warning',
        });
      },

      resetGroqCircuitBreaker: () =>
        set((s) => ({ aiSettings: { ...s.aiSettings, groqCircuitBrokenUntil: null } })),

      setProviderDiagnostics: (results) => set({ providerDiagnostics: results }),

      pushToast: (toast) => {
        const id = `t_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
        set((s) => ({ toasts: [...s.toasts.slice(-3), { ...toast, id }] }));
        window.setTimeout(() => get().dismissToast(id), 4200);
      },

      dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

      pushInboxNotification: (item) => {
        const id = `inb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
        set((s) => ({
          inboxNotifications: [{ ...item, id, read: false }, ...s.inboxNotifications].slice(0, 40),
        }));
      },

      markInboxRead: (id) =>
        set((s) => ({
          inboxNotifications: s.inboxNotifications.map((n) =>
            n.id === id ? { ...n, read: true } : n
          ),
        })),

      markAllInboxRead: () =>
        set((s) => ({
          inboxNotifications: s.inboxNotifications.map((n) => ({ ...n, read: true })),
        })),

      dismissInboxNotification: (id) =>
        set((s) => ({
          inboxNotifications: s.inboxNotifications.filter((n) => n.id !== id),
        })),

      clearInboxNotifications: () => set({ inboxNotifications: [] }),

      setDesktopNotificationsEnabled: (desktopNotificationsEnabled) =>
        set({ desktopNotificationsEnabled }),
    }),
    {
      name: 'axiom_campus_prefs_v3',
      version: 2,
      migrate: (persistedState: unknown, version: number) => {
        const state = (persistedState && typeof persistedState === 'object'
          ? { ...(persistedState as Record<string, unknown>) }
          : {}) as Record<string, unknown>;
        if (version < 1) {
          state.palette = 'indigo';
          state.paletteCustomized = false;
        }
        if (version < 2 && state.aiSettings && typeof state.aiSettings === 'object') {
          // Clear legacy browser-cached env keys so returning users automatically use the
          // authenticated Cloudflare Edge AI Proxy.
          state.aiSettings = {
            ...(state.aiSettings as Record<string, unknown>),
            geminiApiKey: '',
            openrouterApiKey: '',
            groqApiKey: '',
          };
        }
        return state;
      },
      partialize: (s) => ({
        theme: s.theme,
        palette: s.palette,
        paletteCustomized: s.paletteCustomized,
        language: s.language,
        aiSettings: s.aiSettings,
        focusPresetMinutes: s.focusPresetMinutes,
        sidebarMode: s.sidebarMode,
        guideDismissed: s.guideDismissed,
        desktopNotificationsEnabled: s.desktopNotificationsEnabled,
      }),
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        const effectivePalette: ColorPaletteId = state.paletteCustomized
          ? state.palette || 'indigo'
          : 'indigo';
        if (typeof document !== 'undefined') {
          document.documentElement.setAttribute('data-theme', state.theme || 'light');
          document.documentElement.setAttribute('data-palette', effectivePalette);
        }
        applyLanguageToDocument(state.language || 'en');
        state.focusSecondsLeft = (state.focusPresetMinutes || 25) * 60;
      },
    }
  )
);
