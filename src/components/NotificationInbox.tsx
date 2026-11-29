import {
  Bell,
  BellOff,
  BellRing,
  Check,
  CheckCheck,
  MessageSquare,
  Palette,
  PhoneCall,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  acceptFriendRequest,
  acceptRoomInvite,
  declineRoomInvite,
  removeOrDeclineFriendship,
} from '../services/roomsService';
import { useCampusStore } from '../store/useCampusStore';
import type { InboxNotification } from '../types';
import { translate } from '../utils/i18n';

function toMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'object' && ts !== null && 'toMillis' in ts) {
    return (ts as { toMillis: () => number }).toMillis();
  }
  if (typeof ts === 'object' && ts !== null && 'seconds' in ts) {
    return Number((ts as { seconds: number }).seconds) * 1000;
  }
  return 0;
}

function formatRelative(ms: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function playSubtleChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.09);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.08, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.26);
    window.setTimeout(() => void ctx.close().catch(() => {}), 400);
  } catch {
    // Ignore autoplay restrictions before user gesture
  }
}

export function NotificationInbox() {
  const {
    authUid,
    userProfile,
    language,
    activeRoute,
    activeChatId,
    chatRooms,
    pendingRoomInvites,
    friendships,
    pendingStudioInvites,
    presenceMap,
    inboxNotifications,
    desktopNotificationsEnabled,
    pushInboxNotification,
    markInboxRead,
    markAllInboxRead,
    dismissInboxNotification,
    clearInboxNotifications,
    setDesktopNotificationsEnabled,
    setActiveChatId,
    setActiveStudioId,
    requestJoinCall,
    navigate,
    pushToast,
  } = useCampusStore();

  const [open, setOpen] = useState(false);
  const [filterTab, setFilterTab] = useState<'all' | 'unread' | 'invites'>('all');
  const [permission, setPermission] = useState<NotificationPermission>(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? window.Notification.permission
      : 'denied'
  );
  const [dismissedInviteIds, setDismissedInviteIds] = useState<string[]>([]);
  const popoverRef = useRef<HTMLDivElement>(null);
  const hoverCloseTimerRef = useRef<number | null>(null);

  const handleHoverEnter = () => {
    if (hoverCloseTimerRef.current) {
      window.clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
    setOpen(true);
  };

  const handleHoverLeave = () => {
    if (hoverCloseTimerRef.current) window.clearTimeout(hoverCloseTimerRef.current);
    hoverCloseTimerRef.current = window.setTimeout(() => {
      setOpen(false);
    }, 220);
  };

  // Refs for real-time diffing (prevents spamming old history on initial page load)
  const mountedAtRef = useRef<number>(Date.now());
  const seenMsgMsRef = useRef<Map<string, number>>(new Map());
  const seenCallIdRef = useRef<Map<string, string>>(new Map());
  const seenFriendReqIdsRef = useRef<Set<string>>(new Set());
  const seenStudioInviteIdsRef = useRef<Set<string>>(new Set());
  const seenRoomInviteIdsRef = useRef<Set<string>>(new Set());
  const roomsInitializedRef = useRef(false);
  const friendsInitializedRef = useRef(false);
  const studiosInitializedRef = useRef(false);
  const roomInvitesInitializedRef = useRef(false);

  // Reset tracking cleanly when auth user switches
  useEffect(() => {
    mountedAtRef.current = Date.now();
    seenMsgMsRef.current = new Map();
    seenCallIdRef.current = new Map();
    seenFriendReqIdsRef.current = new Set();
    seenStudioInviteIdsRef.current = new Set();
    seenRoomInviteIdsRef.current = new Set();
    roomsInitializedRef.current = false;
    friendsInitializedRef.current = false;
    studiosInitializedRef.current = false;
    roomInvitesInitializedRef.current = false;
  }, [authUid]);

  // Close popover on outside click
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [open]);

  const fireLaptopNotification = useCallback(
    (opts: { title: string; body: string; tag: string; onClick: () => void }) => {
      if (!desktopNotificationsEnabled) return;
      playSubtleChime();
      if (
        typeof window === 'undefined' ||
        !('Notification' in window) ||
        window.Notification.permission !== 'granted'
      ) {
        return;
      }
      try {
        const nativeNotif = new window.Notification(opts.title, {
          body: opts.body,
          tag: opts.tag,
        });
        nativeNotif.onclick = () => {
          window.focus();
          opts.onClick();
          nativeNotif.close();
        };
      } catch {
        // Ignore OS notification runtime restriction
      }
    },
    [desktopNotificationsEnabled]
  );

  const handleRequestPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      pushToast({
        title: 'Desktop notifications unsupported',
        detail: 'Your browser does not support native OS notifications.',
        tone: 'warning',
      });
      return;
    }
    try {
      const result = await window.Notification.requestPermission();
      setPermission(result);
      if (result === 'granted') {
        setDesktopNotificationsEnabled(true);
        try {
          new window.Notification('akademiai', {
            body: 'Laptop notifications are enabled! New messages and invites will appear here.',
            icon: '/favicon.png',
            tag: 'akademiai-welcome',
          });
        } catch {
          // ignore
        }
        pushToast({
          title: 'Laptop notifications enabled!',
          detail: 'You will get real OS alerts whenever classmates message or call you.',
          tone: 'success',
        });
      } else {
        pushToast({
          title: 'Notifications not allowed',
          detail: 'You can enable them anytime in your browser address bar.',
          tone: 'info',
        });
      }
    } catch {
      pushToast({ title: 'Could not request notification permission', tone: 'error' });
    }
  };

  // 1) Watch real-time Messages & Calls across joined Rooms & DMs
  useEffect(() => {
    if (!authUid) return;
    const myJoinedRooms = chatRooms.filter((r) => r.participantUids.includes(authUid));

    if (!roomsInitializedRef.current) {
      myJoinedRooms.forEach((r) => {
        seenMsgMsRef.current.set(r.id, toMillis(r.lastMessageAt));
        if (r.activeCall?.callId) seenCallIdRef.current.set(r.id, r.activeCall.callId);
      });
      if (chatRooms.length > 0 || Date.now() - mountedAtRef.current > 2500) {
        roomsInitializedRef.current = true;
      }
      return;
    }

    myJoinedRooms.forEach((room) => {
      const msgMs = toMillis(room.lastMessageAt);
      const prevMs = seenMsgMsRef.current.get(room.id) ?? 0;

      // Detect genuinely new incoming message
      if (msgMs > prevMs) {
        seenMsgMsRef.current.set(room.id, msgMs);
        const isFresh = msgMs >= mountedAtRef.current - 4000;
        const fromMe = room.lastMessageSenderUid === authUid;
        const currentlyViewingThisChat =
          activeRoute === 'rooms' &&
          activeChatId === room.id &&
          typeof document !== 'undefined' &&
          document.visibilityState === 'visible';

        if (isFresh && !fromMe && !currentlyViewingThisChat && room.lastMessageText) {
          const otherMeta = room.participantsMeta.find((p) => p.uid !== authUid);
          const senderUid = room.lastMessageSenderUid || otherMeta?.uid || '';
          const senderPres = senderUid ? presenceMap[senderUid] : undefined;
          const senderName =
            room.lastMessageSenderName ||
            senderPres?.name ||
            otherMeta?.name ||
            room.name;
          const senderAvatarUrl =
            senderPres?.avatarUrl ?? otherMeta?.avatarUrl ?? null;

          const title =
            room.type === 'dm' ? senderName : `${senderName} in ${room.name}`;
          const body = room.lastMessageText;

          pushInboxNotification({
            kind: 'message',
            title,
            body,
            senderName,
            senderAvatarUrl,
            chatId: room.id,
            createdAtMs: msgMs || Date.now(),
          });

          fireLaptopNotification({
            title,
            body,
            tag: `msg_${room.id}_${msgMs}`,
            onClick: () => {
              setActiveChatId(room.id);
              navigate('rooms');
            },
          });
        }
      }

      // Detect genuinely new incoming voice/video call
      const callId = room.activeCall?.callId || '';
      const prevCallId = seenCallIdRef.current.get(room.id) || '';
      if (callId && callId !== prevCallId) {
        seenCallIdRef.current.set(room.id, callId);
        const startedByMe = room.activeCall?.startedByUid === authUid;
        if (!startedByMe && room.activeCall) {
          const callerName = room.activeCall.startedByName || 'A classmate';
          const title = `Incoming ${room.activeCall.mode === 'video' ? 'Video' : 'Voice'} Call`;
          const body =
            room.type === 'dm'
              ? `${callerName} is calling you`
              : `${callerName} started a study call in ${room.name}`;

          pushInboxNotification({
            kind: 'call',
            title,
            body,
            senderName: callerName,
            chatId: room.id,
            createdAtMs: Date.now(),
          });
          // Note: IncomingCallOverlay owns the persistent clickable Chrome call notification & continuous ringtone!
        }
      } else if (!callId && prevCallId) {
        seenCallIdRef.current.delete(room.id);
      }
    });
  }, [
    authUid,
    chatRooms,
    activeRoute,
    activeChatId,
    presenceMap,
    pushInboxNotification,
    fireLaptopNotification,
    setActiveChatId,
    navigate,
  ]);

  // 2) Watch real-time incoming Friend Requests
  useEffect(() => {
    if (!authUid) return;
    const incoming = friendships.filter(
      (f) => f.status === 'pending' && f.recipientUid === authUid
    );

    if (!friendsInitializedRef.current) {
      incoming.forEach((f) => seenFriendReqIdsRef.current.add(f.id));
      friendsInitializedRef.current = true;
      return;
    }

    incoming.forEach((req) => {
      if (seenFriendReqIdsRef.current.has(req.id)) return;
      seenFriendReqIdsRef.current.add(req.id);
      const sender = req.participantsMeta.find((m) => m.uid === req.requesterUid);
      const name = sender?.name || 'A classmate';
      const title = 'New Friend Request';
      const body = `${name} (@${sender?.handle || 'student'}) wants to be friends on akademiai.`;

      pushInboxNotification({
        kind: 'friend_request',
        title,
        body,
        senderName: name,
        senderAvatarUrl: sender?.avatarUrl ?? null,
        friendshipId: req.id,
        createdAtMs: Date.now(),
      });

      fireLaptopNotification({
        title,
        body,
        tag: `friend_${req.id}`,
        onClick: () => navigate('rooms'),
      });
    });
  }, [authUid, friendships, pushInboxNotification, fireLaptopNotification, navigate]);

  // 3) Watch real-time incoming Studio Invitations
  useEffect(() => {
    if (!authUid) return;
    if (!studiosInitializedRef.current) {
      pendingStudioInvites.forEach((s) => seenStudioInviteIdsRef.current.add(s.id));
      studiosInitializedRef.current = true;
      return;
    }

    pendingStudioInvites.forEach((st) => {
      if (seenStudioInviteIdsRef.current.has(st.id)) return;
      seenStudioInviteIdsRef.current.add(st.id);
      const owner = st.collaboratorsMeta?.find((m) => m.uid === st.ownerUid);
      const ownerName = owner?.name || 'A classmate';
      const title = 'Studio Collaboration Invite';
      const body = `${ownerName} invited you to co-edit "${st.title}"`;

      pushInboxNotification({
        kind: 'studio_invite',
        title,
        body,
        senderName: ownerName,
        senderAvatarUrl: owner?.avatarUrl ?? null,
        studioId: st.id,
        createdAtMs: Date.now(),
      });

      fireLaptopNotification({
        title,
        body,
        tag: `studio_${st.id}`,
        onClick: () => {
          setActiveStudioId(st.id);
          navigate('studio');
        },
      });
    });
  }, [
    authUid,
    pendingStudioInvites,
    pushInboxNotification,
    fireLaptopNotification,
    setActiveStudioId,
    navigate,
  ]);

  // 4) Watch real-time incoming Room Invitations
  useEffect(() => {
    if (!authUid) return;
    if (!roomInvitesInitializedRef.current) {
      pendingRoomInvites.forEach((r) => seenRoomInviteIdsRef.current.add(r.id));
      roomInvitesInitializedRef.current = true;
      return;
    }

    pendingRoomInvites.forEach((room) => {
      if (seenRoomInviteIdsRef.current.has(room.id)) return;
      seenRoomInviteIdsRef.current.add(room.id);
      const creator = room.participantsMeta.find((m) => m.uid === room.createdBy);
      const creatorName = creator?.name || 'A classmate';
      const title = 'Study Room Invitation';
      const body = `${creatorName} invited you to join "${room.name}"`;

      pushInboxNotification({
        kind: 'room_invite',
        title,
        body,
        senderName: creatorName,
        senderAvatarUrl: creator?.avatarUrl ?? null,
        chatId: room.id,
        createdAtMs: Date.now(),
      });

      fireLaptopNotification({
        title,
        body,
        tag: `room_inv_${room.id}`,
        onClick: () => navigate('rooms'),
      });
    });
  }, [authUid, pendingRoomInvites, pushInboxNotification, fireLaptopNotification, navigate]);

  // Live pending invites (also surfaced in the Inbox even if sent before this session)
  const pendingFriendRequests = useMemo(
    () =>
      friendships.filter(
        (f) =>
          f.status === 'pending' &&
          f.recipientUid === authUid &&
          !dismissedInviteIds.includes(`fr_${f.id}`)
      ),
    [friendships, authUid, dismissedInviteIds]
  );

  const visibleStudioInvites = useMemo(
    () =>
      pendingStudioInvites.filter((s) => !dismissedInviteIds.includes(`st_${s.id}`)),
    [pendingStudioInvites, dismissedInviteIds]
  );

  const visibleRoomInvites = useMemo(
    () =>
      pendingRoomInvites.filter((r) => !dismissedInviteIds.includes(`rm_${r.id}`)),
    [pendingRoomInvites, dismissedInviteIds]
  );

  const unreadMessageCount = useMemo(
    () => inboxNotifications.filter((n) => !n.read).length,
    [inboxNotifications]
  );

  const pendingInvitesCount =
    pendingFriendRequests.length + visibleStudioInvites.length + visibleRoomInvites.length;
  const totalUnreadBadge = unreadMessageCount + pendingInvitesCount;

  const filteredMessages = useMemo(() => {
    if (filterTab === 'unread') return inboxNotifications.filter((n) => !n.read);
    if (filterTab === 'invites') {
      return inboxNotifications.filter(
        (n) =>
          n.kind === 'friend_request' ||
          n.kind === 'studio_invite' ||
          n.kind === 'room_invite'
      );
    }
    return inboxNotifications;
  }, [inboxNotifications, filterTab]);

  const handleOpenNotification = (item: InboxNotification) => {
    markInboxRead(item.id);
    setOpen(false);
    if (item.chatId) {
      const targetRoom = chatRooms.find((r) => r.id === item.chatId);
      if (item.kind === 'call' && targetRoom?.activeCall) {
        requestJoinCall(item.chatId, targetRoom.activeCall.mode === 'video');
        return;
      }
      setActiveChatId(item.chatId);
      navigate('rooms');
    } else if (item.studioId) {
      setActiveStudioId(item.studioId);
      navigate('studio');
    } else if (item.friendshipId) {
      navigate('rooms');
    }
  };

  return (
    <div
      className="relative"
      ref={popoverRef}
      onMouseEnter={handleHoverEnter}
      onMouseLeave={handleHoverLeave}
    >
      {/* Top-Bar Inbox Bell Button */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`relative flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-150 active:scale-95 ${
          open
            ? 'bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)] ring-1 ring-[var(--accent-cobalt)]/30'
            : 'text-secondary hover:bg-[var(--accent-cobalt-soft)] hover:text-[var(--accent-cobalt)] hover:ring-1 hover:ring-[var(--accent-cobalt)]/25'
        }`}
        title={translate(language, 'topbar.inbox')}
        aria-label="Inbox and Notifications"
      >
        {totalUnreadBadge > 0 ? (
          <BellRing className="h-[17px] w-[17px] text-[var(--accent-cobalt)]" />
        ) : (
          <Bell className="h-[17px] w-[17px]" />
        )}
        {totalUnreadBadge > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--accent-rose)] px-1 font-mono text-[9.5px] font-bold text-white shadow-xs">
            {totalUnreadBadge > 9 ? '9+' : totalUnreadBadge}
          </span>
        )}
      </button>

      {/* Inbox Dropdown Popover (z-50 + solid opaque bg-surface so it NEVER glitches over FaceTime!) */}
      {open && (
        <div className="axiom-panel absolute right-0 top-full z-50 mt-2 flex w-[360px] max-w-[92vw] flex-col overflow-hidden bg-surface">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-subtle px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="font-display text-[14.5px] font-extrabold text-primary">
                {translate(language, 'topbar.inbox')}
              </span>
              {totalUnreadBadge > 0 && (
                <span className="rounded-full bg-[var(--accent-cobalt-soft)] px-2 py-0.5 font-mono text-[10.5px] font-bold text-[var(--accent-cobalt)]">
                  {totalUnreadBadge} new
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              {unreadMessageCount > 0 && (
                <button
                  type="button"
                  onClick={markAllInboxRead}
                  className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-secondary transition-colors hover:bg-elevated hover:text-primary"
                  title="Mark all as read"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  <span>Read all</span>
                </button>
              )}
              {inboxNotifications.length > 0 && (
                <button
                  type="button"
                  onClick={clearInboxNotifications}
                  className="rounded-lg p-1 text-muted transition-colors hover:bg-elevated hover:text-[var(--accent-rose)]"
                  title="Clear inbox"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Native Laptop Notification Permission Prompt */}
          {typeof window !== 'undefined' && 'Notification' in window && permission === 'default' && (
            <div className="flex items-center justify-between gap-2.5 border-b border-subtle bg-[var(--accent-cobalt-soft)]/55 px-4 py-2.5">
              <div className="min-w-0">
                <div className="text-[12px] font-bold text-primary">
                  Enable Laptop Notifications
                </div>
                <div className="text-[11px] text-secondary">
                  Get real OS pop-up alerts when classmates write you.
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleRequestPermission()}
                className="shrink-0 rounded-lg bg-[var(--accent-cobalt)] px-3 py-1.5 text-[11.5px] font-semibold text-white hover:opacity-95"
              >
                Enable
              </button>
            </div>
          )}

          {typeof window !== 'undefined' && 'Notification' in window && permission === 'denied' && (
            <div className="flex items-center gap-2 border-b border-subtle bg-amber-500/10 px-4 py-2 text-[11px] text-amber-800 dark:text-amber-200">
              <BellOff className="h-3.5 w-3.5 shrink-0" />
              <span>Laptop pop-ups are blocked in browser site permissions.</span>
            </div>
          )}

          {/* Filter Tabs */}
          <div className="flex gap-1 border-b border-subtle bg-canvas/60 px-3 py-2">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'unread', label: `Unread (${unreadMessageCount})` },
                { id: 'invites', label: `Invites (${pendingInvitesCount})` },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilterTab(t.id)}
                className={`rounded-lg px-2.5 py-1 text-[11.5px] font-semibold transition-all duration-150 ${
                  filterTab === t.id
                    ? 'bg-surface text-[var(--accent-cobalt)] shadow-2xs'
                    : 'text-secondary hover:bg-surface/75 hover:text-[var(--accent-cobalt)]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Scrollable Inbox Body */}
          <div className="max-h-[380px] divide-y divide-[var(--border-subtle)] overflow-y-auto">
            {/* Live Actionable Friend Requests */}
            {(filterTab === 'all' || filterTab === 'invites') &&
              pendingFriendRequests.map((req) => {
                const sender = req.participantsMeta.find((m) => m.uid === req.requesterUid);
                return (
                  <div
                    key={`fr_${req.id}`}
                    className="flex items-start gap-2.5 bg-[var(--accent-cobalt-soft)]/25 px-4 py-3"
                  >
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]">
                      <UserPlus className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[12.5px] font-bold text-primary">
                        {sender?.name || 'Classmate'} sent a friend request
                      </div>
                      <div className="text-[11px] text-muted">@{sender?.handle}</div>
                      <div className="mt-2 flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            await acceptFriendRequest(req.id);
                            pushToast({
                              title: `Accepted ${sender?.name || 'friend'}!`,
                              tone: 'success',
                            });
                          }}
                          className="flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                        >
                          <Check className="h-3 w-3" />
                          <span>Accept</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await removeOrDeclineFriendship(req.id);
                            pushToast({ title: 'Declined friend request', tone: 'info' });
                          }}
                          className="rounded-lg border border-subtle bg-surface px-2.5 py-1 text-[11px] font-semibold text-secondary hover:text-[var(--accent-rose)]"
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDismissedInviteIds((p) => [...p, `fr_${req.id}`])}
                      className="rounded p-1 text-muted hover:text-primary"
                      title="Hide from inbox"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}

            {/* Live Actionable Room Invitations */}
            {(filterTab === 'all' || filterTab === 'invites') &&
              visibleRoomInvites.map((room) => {
                const creator = room.participantsMeta.find((m) => m.uid === room.createdBy);
                return (
                  <div
                    key={`rm_${room.id}`}
                    className="flex items-start gap-2.5 bg-[var(--accent-cobalt-soft)]/30 px-4 py-3"
                  >
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]">
                      <Users className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[12.5px] font-bold text-primary">
                        Room invite: {room.name}
                      </div>
                      <div className="text-[11px] text-secondary">
                        From {creator?.name || 'a classmate'} ·{' '}
                        {room.isPublic ? 'Public Room' : 'Private Study Group'}
                      </div>
                      <div className="mt-2 flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            if (!userProfile) return;
                            await acceptRoomInvite(room, userProfile);
                            setOpen(false);
                            setActiveChatId(room.id);
                            navigate('rooms');
                            pushToast({ title: `Joined "${room.name}"!`, tone: 'success' });
                          }}
                          className="flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                        >
                          <Check className="h-3 w-3" />
                          <span>{translate(language, 'common.accept')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!authUid) return;
                            await declineRoomInvite(room, authUid);
                            pushToast({ title: `Declined "${room.name}"`, tone: 'info' });
                          }}
                          className="rounded-lg border border-subtle bg-surface px-2.5 py-1 text-[11px] font-semibold text-secondary hover:text-[var(--accent-rose)]"
                        >
                          {translate(language, 'common.decline')}
                        </button>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDismissedInviteIds((p) => [...p, `rm_${room.id}`])}
                      className="rounded p-1 text-muted hover:text-primary"
                      title="Hide from inbox"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}

            {/* Live Actionable Studio Invites */}
            {(filterTab === 'all' || filterTab === 'invites') &&
              visibleStudioInvites.map((st) => {
                const owner = st.collaboratorsMeta?.find((m) => m.uid === st.ownerUid);
                return (
                  <div
                    key={`st_${st.id}`}
                    className="flex items-start gap-2.5 bg-amber-500/10 px-4 py-3"
                  >
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300">
                      <Palette className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[12.5px] font-bold text-primary">
                        Studio invite: {st.title}
                      </div>
                      <div className="text-[11px] text-secondary">
                        From {owner?.name || 'a classmate'} · {st.subjectName}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          setActiveStudioId(st.id);
                          navigate('studio');
                        }}
                        className="mt-2 rounded-lg bg-[var(--accent-cobalt)] px-2.5 py-1 text-[11px] font-semibold text-white hover:opacity-95"
                      >
                        Review in Studio →
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDismissedInviteIds((p) => [...p, `st_${st.id}`])}
                      className="rounded p-1 text-muted hover:text-primary"
                      title="Hide from inbox"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}

            {/* Message & Call Notifications */}
            {filteredMessages.map((item) => (
              <div
                key={item.id}
                className={`group flex items-start gap-2.5 px-4 py-3 transition-colors hover:bg-canvas ${
                  !item.read ? 'bg-[var(--accent-cobalt-soft)]/25' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleOpenNotification(item)}
                  className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
                >
                  <div
                    className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                      item.kind === 'call'
                        ? 'bg-emerald-500/15 text-emerald-600'
                        : item.kind === 'studio_invite'
                          ? 'bg-amber-500/15 text-amber-600'
                          : 'bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]'
                    }`}
                  >
                    {item.kind === 'call' ? (
                      <PhoneCall className="h-4 w-4" />
                    ) : item.kind === 'studio_invite' ? (
                      <Palette className="h-4 w-4" />
                    ) : item.kind === 'friend_request' ? (
                      <UserPlus className="h-4 w-4" />
                    ) : (
                      <MessageSquare className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      {!item.read && (
                        <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--accent-cobalt)]" />
                      )}
                      <span className="truncate text-[12.5px] font-bold text-primary">
                        {item.title}
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[12px] text-secondary">{item.body}</p>
                    <div className="mt-1 text-[10.5px] text-muted">
                      {formatRelative(item.createdAtMs)}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => dismissInboxNotification(item.id)}
                  className="rounded p-1 text-muted opacity-0 transition-opacity hover:text-[var(--accent-rose)] group-hover:opacity-100"
                  title="Dismiss"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}

            {filteredMessages.length === 0 &&
              (filterTab === 'unread' ||
                (pendingFriendRequests.length === 0 &&
                  visibleStudioInvites.length === 0 &&
                  visibleRoomInvites.length === 0)) && (
                <div className="px-4 py-10 text-center">
                  <Bell className="mx-auto h-7 w-7 text-muted opacity-60" />
                  <div className="mt-2 text-[13px] font-semibold text-primary">
                    You&apos;re all caught up
                  </div>
                  <p className="mt-0.5 text-[11.5px] text-muted">
                    New messages, calls, friend requests, and Studio invites will appear here.
                  </p>
                </div>
              )}
          </div>

          {/* Footer Toggle for Laptop Desktop Alerts */}
          {typeof window !== 'undefined' && 'Notification' in window && permission === 'granted' && (
            <div className="flex items-center justify-between border-t border-subtle bg-canvas/70 px-4 py-2 text-[11.5px]">
              <span className="font-medium text-secondary">Laptop OS Notifications</span>
              <button
                type="button"
                onClick={() => setDesktopNotificationsEnabled(!desktopNotificationsEnabled)}
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold transition-colors ${
                  desktopNotificationsEnabled
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'bg-elevated text-muted'
                }`}
              >
                {desktopNotificationsEnabled ? 'On' : 'Muted'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
