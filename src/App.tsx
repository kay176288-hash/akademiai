import { onAuthStateChanged } from 'firebase/auth';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AiExplainerDrawer } from './components/AiExplainerDrawer';
import { CampusSidebar } from './components/CampusSidebar';
import { CampusTopBar } from './components/CampusTopBar';
import { CommandPalette } from './components/CommandPalette';
import { IncomingCallOverlay } from './components/IncomingCallOverlay';
import { MobileBottomNav } from './components/MobileBottomNav';
import { PlansUpgradeModal } from './components/PlansUpgradeModal';
import { SettingsDrawer } from './components/SettingsDrawer';
import { SiteAnnouncementBanner } from './components/SiteAnnouncementBanner';
import { ToastStack } from './components/ToastStack';
import { UiLanguageSync } from './components/UiLanguageSync';
import { VoiceCommandPill } from './components/VoiceCommandPill';
import { AdminPanel } from './modules/admin/AdminPanel';
import { AuthGate } from './modules/auth/AuthGate';
import { EmailVerificationGate } from './modules/auth/EmailVerificationGate';
import { OnboardingModal } from './modules/auth/OnboardingModal';
import { CalendarTimetable } from './modules/calendar/CalendarTimetable';
import { CommandCenter } from './modules/command/CommandCenter';
import { LandingPage } from './modules/landing/LandingPage';
import { StudentLibrary } from './modules/library/StudentLibrary';
import { SubjectsNotesWorkspace } from './modules/notes/SubjectsNotesWorkspace';
import { StudentProfilePortfolio } from './modules/profile/StudentProfilePortfolio';
import { ProjectVault } from './modules/projects/ProjectVault';
import { RoomsHub } from './modules/rooms/RoomsHub';
import { StudioHub } from './modules/studio/StudioHub';
import { analyticsPromise, auth } from './services/firebase';
import {
  subscribeCampusPosts,
  subscribeEvents,
  subscribeMyLibrary,
  subscribeMyProjects,
  subscribeNotes,
  subscribePublicCampusLibrary,
  subscribeStudioInvites,
  subscribeStudios,
  subscribeSubjects,
  subscribeTasks,
  subscribeTimetable,
  subscribeUserProfile,
} from './services/firestoreService';
import {
  publishMyPresence,
  subscribeAllPresence,
  subscribeAllRooms,
  subscribeFriendships,
  subscribePendingRoomInvites,
} from './services/roomsService';
import { resolveRouteFromPathname, useCampusStore } from './store/useCampusStore';
import { unlockCallAudio } from './utils/callSounds';
import { applyLanguageToDocument } from './utils/i18n';

export function App() {
  const {
    theme,
    palette,
    language,
    authReady,
    authUid,
    authEmailVerified,
    authCheckInProgress,
    userProfile,
    profileLoaded,
    activeRoute,
    navigate,
    setAuthUser,
    setAuthEmailVerified,
    setUserProfile,
    setSubjects,
    setNotes,
    setTasks,
    setEvents,
    setTimetable,
    setMyProjects,
    setMyLibrary,
    setPublicLibrary,
    setPosts,
    setChatRooms,
    setPendingRoomInvites,
    setFriendships,
    setPresenceMap,
    myPresenceStatus,
    setStudios,
    setPendingStudioInvites,
    setActiveStudioId,
    activeNoteId,
    clearSignedOutData,
    sidebarMode,
    toggleSidebarRail,
    focusRunning,
    tickFocusTimer,
    pushToast,
    refreshStorageUsage,
  } = useCampusStore();

  const prefersReducedMotion = useReducedMotion();

  const [guestAuthView, setGuestAuthView] = useState<'landing' | 'signin' | 'signup'>(() => {
    const p = window.location.pathname;
    if (p === '/login' || p === '/signin') return 'signin';
    if (p === '/signup' || p === '/register') return 'signup';
    return 'landing';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', authUid ? theme : 'light');
  }, [theme, authUid]);

  useEffect(() => {
    document.documentElement.setAttribute('data-palette', authUid ? palette : 'indigo');
  }, [palette, authUid]);

  useEffect(() => {
    applyLanguageToDocument(language);
  }, [language]);

  useEffect(() => {
    void analyticsPromise;
    unlockCallAudio();
  }, []);

  // Global cross-tab Pomodoro Focus Timer ticker
  useEffect(() => {
    if (!focusRunning) return;
    const id = window.setInterval(() => {
      const finished = tickFocusTimer();
      if (finished) {
        pushToast({
          title: 'Focus session complete',
          detail: 'Nice work — take a short break before the next sprint.',
          tone: 'success',
        });
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [focusRunning, tickFocusTimer, pushToast]);

  // Global keyboard shortcut: Ctrl+\ / Cmd+\ toggles slim/expanded app rail
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === '\\') {
        e.preventDefault();
        const isDeep =
          activeRoute === 'rooms' ||
          activeRoute === 'community' ||
          activeRoute === 'feed' ||
          activeRoute === 'chat' ||
          activeRoute === 'notes' ||
          activeRoute === 'calendar' ||
          activeRoute === 'studio';
        const currentlySlim = sidebarMode === 'slim' || (sidebarMode === 'auto' && isDeep);
        toggleSidebarRail(currentlySlim);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeRoute, sidebarMode, toggleSidebarRail]);

  useEffect(() => {
    const onPopState = () => {
      const resolved = resolveRouteFromPathname(window.location.pathname);
      if (resolved.studioId) setActiveStudioId(resolved.studioId);
      navigate(resolved.route, { publicHandle: resolved.publicHandle });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [navigate, setActiveStudioId]);

  // Live Firebase Authentication State
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      if (fbUser) {
        setAuthUser({
          uid: fbUser.uid,
          email: fbUser.email,
          displayName: fbUser.displayName,
          emailVerified: fbUser.emailVerified,
        });
        // If user just clicked their email verification link and returned, reload & refresh ID token
        if (!fbUser.emailVerified) {
          void fbUser
            .reload()
            .then(async () => {
              if (auth.currentUser?.emailVerified) {
                try {
                  await auth.currentUser.getIdToken(true);
                } catch {
                  // ignore token refresh fallback
                }
                setAuthEmailVerified(true);
              }
            })
            .catch(() => {});
        }
      } else {
        clearSignedOutData();
        setAuthUser(null);
      }
    });
    return () => unsub();
  }, [setAuthUser, setAuthEmailVerified, clearSignedOutData]);

  // Live Cloud Firestore Subscriptions (only after auth + email verification)
  useEffect(() => {
    if (!authUid || !authEmailVerified) return;

    const unsubs = [
      subscribeUserProfile(authUid, setUserProfile),
      subscribeSubjects(authUid, setSubjects),
      subscribeNotes(authUid, setNotes),
      subscribeTasks(authUid, setTasks),
      subscribeEvents(authUid, setEvents),
      subscribeTimetable(authUid, setTimetable),
      subscribeMyProjects(authUid, setMyProjects),
      subscribeMyLibrary(authUid, setMyLibrary),
      subscribePublicCampusLibrary(setPublicLibrary),
      subscribeCampusPosts(setPosts),
      subscribeAllRooms(authUid, setChatRooms),
      subscribePendingRoomInvites(authUid, setPendingRoomInvites),
      subscribeFriendships(authUid, setFriendships),
      subscribeAllPresence(setPresenceMap),
      subscribeStudios(authUid, setStudios),
      subscribeStudioInvites(authUid, setPendingStudioInvites),
    ];

    // Fetch live Cloudflare Edge storage usage & active tier quota
    void refreshStorageUsage();

    return () => {
      unsubs.forEach((u) => {
        try {
          u();
        } catch {
          // ignore cleanup errors
        }
      });
    };
  }, [
    authUid,
    authEmailVerified,
    setUserProfile,
    setSubjects,
    setNotes,
    setTasks,
    setEvents,
    setTimetable,
    setMyProjects,
    setMyLibrary,
    setPublicLibrary,
    setPosts,
    setChatRooms,
    setPendingRoomInvites,
    setFriendships,
    setPresenceMap,
    setStudios,
    setPendingStudioInvites,
  ]);

  // Real-time online presence heartbeat across the app
  useEffect(() => {
    if (!authUid || !authEmailVerified || !userProfile) return;
    const beat = () => {
      void publishMyPresence(userProfile, {
        status: myPresenceStatus,
        activityText: activeRoute === 'studio' ? 'Studying in Studio' : '',
        activeRoomId: null,
      }).catch(() => {});
    };
    beat();
    const timer = window.setInterval(beat, 120_000);
    const onUnload = () => {
      void publishMyPresence(userProfile, {
        status: 'offline',
        activityText: '',
        activeRoomId: null,
      }).catch(() => {});
    };
    window.addEventListener('beforeunload', onUnload);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [authUid, authEmailVerified, userProfile, myPresenceStatus, activeRoute]);

  if (!authReady) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-canvas text-secondary">
        <Loader2 className="h-6 w-6 animate-spin text-[var(--accent-cobalt)]" />
        <p className="mt-3 font-mono text-[12px]">Connecting to akademiai...</p>
      </div>
    );
  }

  if (!authUid || authCheckInProgress) {
    if (guestAuthView === 'landing' && !authCheckInProgress) {
      return (
        <>
          <LandingPage
            onOpenAuth={(mode) => {
              setGuestAuthView(mode);
              window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
            }}
          />
          <ToastStack />
        </>
      );
    }

    return (
      <>
        <AuthGate
          initialMode={guestAuthView === 'signup' ? 'signup' : 'signin'}
          onBack={() => setGuestAuthView('landing')}
        />
        <ToastStack />
      </>
    );
  }

  if (!authEmailVerified) {
    return (
      <>
        <EmailVerificationGate />
        <ToastStack />
      </>
    );
  }

  // Wait until userProfile snapshot resolves so Onboarding never flashes over Dashboard
  if (!profileLoaded) {
    return (
      <div className="flex h-screen overflow-hidden bg-canvas text-primary">
        <CampusSidebar />
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <CampusTopBar />
          <div className="mx-auto w-full max-w-[1440px] space-y-5 px-5 py-7 sm:px-7">
            <div className="skeleton-shimmer h-8 w-44 rounded-xl" />
            <div className="skeleton-shimmer h-36 w-full rounded-2xl" />
            <div className="grid gap-5 lg:grid-cols-3">
              <div className="skeleton-shimmer h-56 rounded-2xl" />
              <div className="skeleton-shimmer h-56 rounded-2xl" />
              <div className="skeleton-shimmer h-56 rounded-2xl" />
            </div>
          </div>
        </div>
        <ToastStack />
      </div>
    );
  }

  const needsOnboarding = !userProfile || !userProfile.onboardingCompleted;

  const renderPage = () => {
    switch (activeRoute) {
      case 'studio':
        return <StudioHub />;
      case 'rooms':
      case 'community':
      case 'feed':
      case 'chat':
        return <RoomsHub />;
      case 'library':
        return <StudentLibrary />;
      case 'calendar':
        return <CalendarTimetable />;
      case 'notes':
        return <SubjectsNotesWorkspace />;
      case 'projects':
        return <ProjectVault />;
      case 'profile':
        return <StudentProfilePortfolio />;
      case 'admin':
        return <AdminPanel />;
      case 'command':
      default:
        return <CommandCenter />;
    }
  };

  const normalizedRouteKey =
    activeRoute === 'community' || activeRoute === 'feed' || activeRoute === 'chat'
      ? 'rooms'
      : activeRoute;

  const isFullHeightCanvas =
    normalizedRouteKey === 'rooms' ||
    normalizedRouteKey === 'studio' ||
    (normalizedRouteKey === 'notes' && Boolean(activeNoteId));

  return (
    <div className="flex h-screen overflow-hidden bg-canvas text-primary">
      <CampusSidebar />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden pb-[58px] lg:pb-0">
        <CampusTopBar />
        <SiteAnnouncementBanner />
        <main
          className={`print-full-width min-h-0 flex-1 ${
            isFullHeightCanvas ? 'overflow-hidden' : 'overflow-y-auto'
          }`}
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={normalizedRouteKey}
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -3 }}
              transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
              className="h-full min-h-0"
            >
              {renderPage()}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      <MobileBottomNav />
      {needsOnboarding && <OnboardingModal />}
      <UiLanguageSync />
      <IncomingCallOverlay />
      <CommandPalette />
      <SettingsDrawer />
      <PlansUpgradeModal />
      <AiExplainerDrawer />
      <VoiceCommandPill />
      <ToastStack />
    </div>
  );
}
