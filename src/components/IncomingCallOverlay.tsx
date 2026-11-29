import { AnimatePresence, motion } from 'framer-motion';
import { BellRing, Phone, PhoneOff, Video, Volume2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useCampusStore } from '../store/useCampusStore';
import type { ChatRoom } from '../types';
import {
  startIncomingRingtone,
  stopIncomingRingtone,
} from '../utils/callSounds';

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

function getInitials(name: string): string {
  const parts = (name || 'U').trim().split(/\s+/);
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || 'U';
}

export function IncomingCallOverlay() {
  const {
    authUid,
    chatRooms,
    presenceMap,
    activeCallRoomId,
    desktopNotificationsEnabled,
    requestJoinCall,
    setDesktopNotificationsEnabled,
    pushToast,
  } = useCampusStore();

  const [dismissedCallIds, setDismissedCallIds] = useState<string[]>([]);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission>(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? window.Notification.permission
      : 'denied'
  );

  const mountedAtRef = useRef<number>(Date.now());
  const notifiedCallIdRef = useRef<string | null>(null);
  const activeNotifRef = useRef<Notification | null>(null);

  // Reset on user switch
  useEffect(() => {
    mountedAtRef.current = Date.now();
    setDismissedCallIds([]);
    notifiedCallIdRef.current = null;
    activeNotifRef.current?.close();
    activeNotifRef.current = null;
    stopIncomingRingtone();
  }, [authUid]);

  // Find any currently ringing incoming call addressed to this user
  const incomingRoom: ChatRoom | null = useMemo(() => {
    if (!authUid) return null;
    const now = Date.now();

    for (const room of chatRooms) {
      if (!room.participantUids.includes(authUid)) continue;
      const call = room.activeCall;
      if (!call || !call.callId) continue;
      if (call.startedByUid === authUid) continue;
      if (call.participantUids?.includes(authUid)) continue;
      if (activeCallRoomId === room.id) continue;
      if (dismissedCallIds.includes(call.callId)) continue;

      // Skip very old ghost calls left open before this session (> 90 seconds old)
      const startedMs = toMillis(call.startedAt);
      if (startedMs > 0 && startedMs < mountedAtRef.current - 90_000 && now - startedMs > 90_000) {
        continue;
      }

      return room;
    }
    return null;
  }, [authUid, chatRooms, activeCallRoomId, dismissedCallIds]);

  const activeCall = incomingRoom?.activeCall ?? null;

  const callerInfo = useMemo(() => {
    if (!incomingRoom || !activeCall) return null;
    const meta = incomingRoom.participantsMeta.find((p) => p.uid === activeCall.startedByUid);
    const pres = presenceMap[activeCall.startedByUid];
    return {
      name: activeCall.startedByName || pres?.name || meta?.name || 'Classmate',
      avatarUrl: pres?.avatarUrl ?? meta?.avatarUrl ?? null,
      isVideo: activeCall.mode === 'video',
      roomLabel: incomingRoom.type === 'dm' ? null : incomingRoom.name,
    };
  }, [incomingRoom, activeCall, presenceMap]);

  // Play continuous incoming ringtone AND show clickable Chrome desktop notification
  useEffect(() => {
    if (!incomingRoom || !activeCall || !callerInfo) {
      stopIncomingRingtone();
      if (activeNotifRef.current) {
        activeNotifRef.current.close();
        activeNotifRef.current = null;
      }
      notifiedCallIdRef.current = null;
      return;
    }

    // Start continuous ringtone while call is ringing
    startIncomingRingtone();

    // Fire persistent Chrome / Desktop notification (click to focus & join directly!)
    if (
      desktopNotificationsEnabled &&
      notifiedCallIdRef.current !== activeCall.callId &&
      typeof window !== 'undefined' &&
      'Notification' in window &&
      window.Notification.permission === 'granted'
    ) {
      notifiedCallIdRef.current = activeCall.callId;
      try {
        activeNotifRef.current?.close();
        const title = callerInfo.isVideo
          ? `Incoming FaceTime Video Call — ${callerInfo.name}`
          : `Incoming Voice Call — ${callerInfo.name}`;
        const body = callerInfo.roomLabel
          ? `Calling in ${callerInfo.roomLabel} · Click to join now`
          : 'Click this notification to answer and join the call';

        const notif = new window.Notification(title, {
          body,
          icon: '/favicon.png',
          badge: '/favicon.png',
          tag: `akademiai_call_${activeCall.callId}`,
          requireInteraction: true,
        });

        notif.onclick = () => {
          window.focus();
          stopIncomingRingtone();
          setDismissedCallIds((prev) =>
            prev.includes(activeCall.callId) ? prev : [...prev, activeCall.callId]
          );
          requestJoinCall(incomingRoom.id, callerInfo.isVideo);
          notif.close();
        };

        activeNotifRef.current = notif;
      } catch {
        // Ignore OS notification runtime restriction
      }
    }

    return () => {
      stopIncomingRingtone();
    };
  }, [incomingRoom, activeCall, callerInfo, desktopNotificationsEnabled, requestJoinCall]);

  const handleAccept = (withVideo: boolean) => {
    if (!incomingRoom || !activeCall) return;
    stopIncomingRingtone();
    activeNotifRef.current?.close();
    activeNotifRef.current = null;
    setDismissedCallIds((prev) =>
      prev.includes(activeCall.callId) ? prev : [...prev, activeCall.callId]
    );
    requestJoinCall(incomingRoom.id, withVideo);
  };

  const handleDecline = () => {
    if (!activeCall) return;
    stopIncomingRingtone();
    activeNotifRef.current?.close();
    activeNotifRef.current = null;
    setDismissedCallIds((prev) =>
      prev.includes(activeCall.callId) ? prev : [...prev, activeCall.callId]
    );
  };

  const handleEnableChromeNotifs = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const res = await window.Notification.requestPermission();
      setNotifPermission(res);
      if (res === 'granted') {
        setDesktopNotificationsEnabled(true);
        pushToast({
          title: 'Chrome call notifications enabled',
          detail: 'Incoming FaceTime & voice calls will alert your computer.',
          tone: 'success',
        });
      }
    } catch {
      // ignore
    }
  };

  return (
    <AnimatePresence>
      {incomingRoom && activeCall && callerInfo && (
        <motion.div
          key={activeCall.callId}
          initial={{ opacity: 0, y: -24, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -20, scale: 0.94 }}
          transition={{ type: 'spring', stiffness: 320, damping: 26 }}
          className="fixed right-4 top-4 z-[90] w-[352px] max-w-[calc(100vw-32px)] overflow-hidden rounded-2xl border border-white/15 bg-[#121B3A]/95 p-4 text-white shadow-[0_24px_60px_rgba(6,12,34,0.62)] backdrop-blur-xl"
        >
          {/* Caller Info Row */}
          <div className="flex items-center gap-3.5">
            <div className="relative shrink-0">
              <span className="absolute -inset-1.5 animate-ping rounded-full bg-emerald-400/35" />
              <span className="absolute -inset-1 rounded-full ring-2 ring-emerald-400/70" />
              {callerInfo.avatarUrl ? (
                <img
                  src={callerInfo.avatarUrl}
                  alt={callerInfo.name}
                  className="relative h-12 w-12 rounded-full object-cover"
                />
              ) : (
                <div className="relative flex h-12 w-12 items-center justify-center rounded-full bg-[var(--accent-cobalt)] font-display text-[15px] font-bold text-white">
                  {getInitials(callerInfo.name)}
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                <Volume2 className="h-3.5 w-3.5 animate-pulse" />
                <span>
                  {callerInfo.isVideo ? 'Incoming FaceTime Call' : 'Incoming Voice Call'}
                </span>
              </div>
              <div data-no-translate="true" className="truncate font-display text-[16px] font-extrabold text-white">
                {callerInfo.name}
              </div>
              {callerInfo.roomLabel && (
                <div className="truncate text-[11.5px] text-white/70">
                  in <span data-no-translate="true">{callerInfo.roomLabel}</span>
                </div>
              )}
            </div>
          </div>

          {/* Action Buttons: Decline | Voice | Join Video */}
          <div className="mt-4 flex items-center gap-2">
            <button
              type="button"
              onClick={handleDecline}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-rose-600/90 py-2.5 text-[12.5px] font-bold text-white transition-all hover:bg-rose-500 active:scale-95"
            >
              <PhoneOff className="h-4 w-4" />
              <span>Decline</span>
            </button>

            {callerInfo.isVideo && (
              <button
                type="button"
                onClick={() => handleAccept(false)}
                title="Join with Audio Only"
                className="flex items-center justify-center gap-1.5 rounded-xl bg-white/12 px-3 py-2.5 text-[12.5px] font-semibold text-white ring-1 ring-white/15 transition-all hover:bg-white/20 active:scale-95"
              >
                <Phone className="h-4 w-4" />
                <span>Audio</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => handleAccept(callerInfo.isVideo)}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-2.5 text-[12.5px] font-bold text-white shadow-[0_8px_20px_rgba(16,185,129,0.4)] transition-all hover:bg-emerald-400 active:scale-95"
            >
              {callerInfo.isVideo ? <Video className="h-4 w-4" /> : <Phone className="h-4 w-4" />}
              <span>{callerInfo.isVideo ? 'Join Video' : 'Join Call'}</span>
            </button>
          </div>

          {notifPermission === 'default' && (
            <button
              type="button"
              onClick={() => void handleEnableChromeNotifs()}
              className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg bg-white/8 px-2.5 py-1.5 text-[11px] font-medium text-white/80 transition-colors hover:bg-white/15 hover:text-white"
            >
              <BellRing className="h-3 w-3 text-amber-300" />
              <span>Enable Chrome desktop call alerts</span>
            </button>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
