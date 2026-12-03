import {
  BookMarked,
  BookOpen,
  Check,
  Compass,
  Copy,
  CornerUpLeft,
  Download,
  ExternalLink,
  FileText,
  FolderKanban,
  Globe,
  Hash,
  HeadphoneOff,
  Headphones,
  Image as ImageIcon,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  MoreVertical,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Paperclip,
  Phone,
  PhoneCall,
  Pin,
  Plus,
  Search,
  Send,
  Settings,
  Smile,
  Sparkles,
  Sticker,
  Trash2,
  Upload,
  UserCheck,
  UserCircle,
  UserMinus,
  UserPlus,
  Users,
  Video,
  Volume2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MarkdownView } from '../../components/MarkdownView';
import { invokeTextTask } from '../../services/aiEngine';
import {
  createOrFindDirectMessage,
  getProjectById,
  searchRegisteredStudents,
} from '../../services/firestoreService';
import { compressImageClientSide, uploadSparkSafeImage } from '../../services/mediaService';
import {
  EdgeApiError,
  MAX_EDGE_UPLOAD_BYTES,
  getEdgeCapabilities,
  uploadFileToEdgeR2,
} from '../../services/edgeApi';
import {
  acceptFriendRequest,
  acceptRoomInvite,
  addRoomChannel,
  cancelRoomInvite,
  createRoomSpace,
  declineRoomInvite,
  DEFAULT_PUBLIC_ROOMS,
  deleteChatOrRoom,
  deleteRoomMessage,
  ensureDefaultPublicRooms,
  inviteUserToRoom,
  joinPublicOrAddMember,
  leaveStudyRoom,
  LEGACY_SUBJECT_PUBLIC_ROOM_IDS,
  publishMyPresence,
  removeOrDeclineFriendship,
  removeRoomChannel,
  resolveEffectivePresenceStatus,
  sendFriendRequest,
  sendRoomMessage,
  subscribeChatMessagesSorted,
  toggleMessageReaction,
  togglePinMessage,
  updateRoomActiveCall,
} from '../../services/roomsService';
import { WebRtcCallSession } from '../../services/webrtcCallManager';
import { useCampusStore } from '../../store/useCampusStore';
import type {
  CallPeerDoc,
  CampusUser,
  ChatMessage,
  ChatRoom,
  LibraryItem,
  NoteDoc,
  ProjectDoc,
  RoomBadgeColor,
  SharedCardPayload,
  UserPresenceStatus,
} from '../../types';
import {
  playCallConnectedChime,
  playCallEndedTone,
  startOutgoingDialTone,
  stopIncomingRingtone,
  stopOutgoingDialTone,
} from '../../utils/callSounds';
import {
  downloadFileSafely,
  fileToDataUrl,
  formatFileSize,
  openFileSafely,
} from '../../utils/fileHelpers';
import { getLanguageSpec, translate } from '../../utils/i18n';
import { RoomCallStage, type CallReactionBurst } from './RoomCallStage';
import { RoomImageLightbox } from './RoomImageLightbox';

const ROOM_COLOR_STYLES: Record<
  RoomBadgeColor,
  { idle: string; active: string; dot: string }
> = {
  violet: {
    idle: 'bg-[#E5D4FF] text-[#4C1D95] dark:bg-[#3B1F6E] dark:text-[#E9D5FF]',
    active: 'bg-[#6D28D9] text-white',
    dot: '#8B5CF6',
  },
  sky: {
    idle: 'bg-[#CDE5FF] text-[#1E3A8A] dark:bg-[#16365C] dark:text-[#BAE6FD]',
    active: 'bg-[#2563EB] text-white',
    dot: '#38BDF8',
  },
  mint: {
    idle: 'bg-[#C9F4D6] text-[#14532D] dark:bg-[#144329] dark:text-[#BBF7D0]',
    active: 'bg-[#059669] text-white',
    dot: '#34D399',
  },
  cobalt: {
    idle: 'bg-[#CED8FF] text-[#1E3A8A] dark:bg-[#1F2D66] dark:text-[#C7D2FE]',
    active: 'bg-[var(--accent-cobalt)] text-white',
    dot: '#4F46E5',
  },
  amber: {
    idle: 'bg-[#FDE4B4] text-[#78350F] dark:bg-[#52340D] dark:text-[#FDE68A]',
    active: 'bg-[#D97706] text-white',
    dot: '#F59E0B',
  },
  slate: {
    idle: 'bg-[#CBD5E1] text-[#1E293B] dark:bg-[#334155] dark:text-[#E2E8F0]',
    active: 'bg-[#475569] text-white',
    dot: '#64748B',
  },
  rose: {
    idle: 'bg-[#FECDD3] text-[#881337] dark:bg-[#521827] dark:text-[#FECDD3]',
    active: 'bg-[#E11D48] text-white',
    dot: '#F43F5E',
  },
};

const QUICK_EMOJIS = ['👍', '🔥', '💡', '🎉', '❤️', '😂', '👏', '🤯', '✅', '📚', '🧠', '🚀'];

const STUDY_STICKERS = [
  { label: 'Locked In', text: '🔥 **Locked in!** Time to crush this study session.' },
  { label: 'Aha Moment', text: '💡 **Aha moment!** That step just clicked.' },
  { label: 'Solved It', text: '✅ **Solved it!** Moving on to the next problem.' },
  { label: 'Hop on Call?', text: '🎧 **Want to hop on a quick study call** to compare steps?' },
  { label: 'Good Luck', text: '🎯 **Good luck on the quiz/exam!** You got this.' },
  { label: 'Study Break', text: '☕ **Quick 5-min stretch break** — back soon!' },
];

const STATUS_META: Record<
  UserPresenceStatus,
  { label: string; dotClass: string }
> = {
  online: { label: 'Online', dotClass: 'bg-emerald-500' },
  idle: { label: 'Idle', dotClass: 'bg-amber-400' },
  dnd: { label: 'Do Not Disturb', dotClass: 'bg-rose-500' },
  offline: { label: 'Offline', dotClass: 'bg-slate-400' },
};

function getInitials(name: string): string {
  const parts = (name || 'U').trim().split(/\s+/);
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || 'U';
}

function toDateObj(ts: unknown): Date | null {
  if (!ts) return null;
  if (typeof ts === 'number') return new Date(ts);
  if (typeof ts === 'object' && ts !== null && 'toDate' in ts) {
    return (ts as { toDate: () => Date }).toDate();
  }
  if (typeof ts === 'object' && ts !== null && 'seconds' in ts) {
    return new Date(Number((ts as { seconds: number }).seconds) * 1000);
  }
  return null;
}

function formatDateHeading(d: Date, locale: string): string {
  return d.toLocaleDateString(locale, { month: 'long', day: 'numeric', year: 'numeric' });
}

function formatMessageTime(ts: unknown, locale: string): string {
  const d = toDateObj(ts);
  if (!d) return 'Just now';
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  const timeStr = d.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' });
  if (sameDay) return `Today at ${timeStr}`;
  return `${d.toLocaleDateString(locale, { month: 'short', day: 'numeric', year: 'numeric' })} · ${timeStr}`;
}

function formatShortTime(ts: unknown, locale: string): string {
  const d = toDateObj(ts);
  if (!d) return '';
  return d.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' });
}

function AvatarWithPresence({
  name,
  avatarUrl,
  status,
  size = 'md',
}: {
  name: string;
  avatarUrl?: string | null;
  status?: UserPresenceStatus;
  size?: 'sm' | 'md' | 'lg';
}) {
  const dims =
    size === 'sm'
      ? 'h-8 w-8 text-[11px]'
      : size === 'lg'
        ? 'h-10 w-10 text-[13px]'
        : 'h-9 w-9 text-[12px]';
  const dotSize = size === 'sm' ? 'h-2.5 w-2.5' : 'h-3 w-3';

  return (
    <div className="relative shrink-0">
      {avatarUrl ? (
        <img
          src={avatarUrl}
          alt={name}
          className={`${dims} rounded-full border border-subtle object-cover`}
        />
      ) : (
        <div
          className={`${dims} flex items-center justify-center rounded-full bg-[var(--accent-cobalt-soft)] font-display font-bold text-[var(--accent-cobalt)]`}
        >
          {getInitials(name)}
        </div>
      )}
      {status && (
        <span
          className={`absolute -bottom-0.5 -right-0.5 ${dotSize} rounded-full border-2 border-[var(--bg-surface)] ${STATUS_META[status].dotClass}`}
        />
      )}
    </div>
  );
}

export function RoomsHub() {
  const {
    authUid,
    userProfile,
    language,
    chatRooms,
    pendingRoomInvites,
    activeChatId,
    setActiveChatId,
    friendships,
    presenceMap,
    myPresenceStatus,
    setMyPresenceStatus,
    notes,
    myProjects,
    myLibrary,
    studios,
    aiSettings,
    tripGroqCircuitBreaker,
    openPublicProfile,
    navigate,
    setActiveNoteId,
    setActiveSharedNote,
    setActiveLibraryItemId,
    setActiveSharedLibraryItem,
    setActiveSharedProject,
    setActiveStudioId,
    setActiveCallRoomId,
    pendingJoinCall,
    clearPendingJoinCall,
    setSettingsOpen,
    sidebarCollapsed,
    setSidebarCollapsed,
    toggleSidebarCollapsed,
    pendingQuickAction,
    clearPendingQuickAction,
    pushToast,
  } = useCampusStore();

  // Primary navigation inside Rooms
  const [spaceMode, setSpaceMode] = useState<'home' | 'room' | 'discover'>(() => {
    if (activeChatId) {
      const target = chatRooms.find((c) => c.id === activeChatId);
      if (target && target.type === 'study_group') return 'room';
    }
    return 'home';
  });
  const [discoverQuery, setDiscoverQuery] = useState('');
  const [discoverFilter, setDiscoverFilter] = useState<'all' | 'community' | 'joined'>('all');
  const [joiningRoomId, setJoiningRoomId] = useState<string | null>(null);
  const [homeView, setHomeView] = useState<'friends' | 'dm'>(() =>
    activeChatId && chatRooms.some((c) => c.id === activeChatId && c.type === 'dm') ? 'dm' : 'friends'
  );
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(() => {
    const target = chatRooms.find((c) => c.id === activeChatId && c.type === 'study_group');
    return target?.id ?? null;
  });
  const [activeChannel, setActiveChannel] = useState('');
  const [addingChannel, setAddingChannel] = useState(false);
  const [newChannelDraft, setNewChannelDraft] = useState('');
  const [hiddenDmIds, setHiddenDmIds] = useState<string[]>([]);

  // Friends sub-tabs (Online | All | Pending | Add Friend)
  const [friendsTab, setFriendsTab] = useState<'online' | 'all' | 'pending' | 'add'>('online');
  const [friendsSearch, setFriendsSearch] = useState('');
  const [directoryQuery, setDirectoryQuery] = useState('');
  const [directoryUsers, setDirectoryUsers] = useState<CampusUser[]>([]);
  const [loadingDirectory, setLoadingDirectory] = useState(false);
  const [friendActionUid, setFriendActionUid] = useState<string | null>(null);
  const [openFriendMenuUid, setOpenFriendMenuUid] = useState<string | null>(null);

  // User Audio / Presence Controls (Bottom Dock)
  const [micMuted, setMicMuted] = useState(false);
  const [deafened, setDeafened] = useState(false);
  const [statusMenuOpen, setStatusMenuOpen] = useState(false);

  // Live WebRTC Call State
  const callSessionRef = useRef<WebRtcCallSession | null>(null);
  const [callRoomId, setCallRoomId] = useState<string | null>(null);
  const [callPeers, setCallPeers] = useState<CallPeerDoc[]>([]);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [cameraOn, setCameraOn] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [localSpeaking, setLocalSpeaking] = useState(false);
  const [callStartedAtMs, setCallStartedAtMs] = useState<number>(Date.now());
  const [callStageMinimized, setCallStageMinimized] = useState(false);
  const [callExpanded, setCallExpanded] = useState(false);
  const [roomsFullScreen, setRoomsFullScreen] = useState(false);
  const [mobileRoomsNavOpen, setMobileRoomsNavOpen] = useState(false);
  const [dmSearchQuery, setDmSearchQuery] = useState('');
  const [dmFolderTab, setDmFolderTab] = useState<'all' | 'pinned'>('all');
  const [pinnedDmIds, setPinnedDmIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('akademiai_pinned_dms');
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [replyTarget, setReplyTarget] = useState<{
    id: string;
    senderName: string;
    excerpt: string;
  } | null>(null);
  const [isDragOverChat, setIsDragOverChat] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<{ url: string; fileName: string } | null>(
    null
  );
  const [reactionBursts, setReactionBursts] = useState<CallReactionBurst[]>([]);

  const togglePinDm = useCallback((dmId: string) => {
    setPinnedDmIds((prev) => {
      const next = prev.includes(dmId) ? prev.filter((id) => id !== dmId) : [dmId, ...prev];
      try {
        localStorage.setItem('akademiai_pinned_dms', JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }, []);
  const [respondingRoomInviteId, setRespondingRoomInviteId] = useState<string | null>(null);
  const locale = getLanguageSpec(language).speechLocale;

  // Toggle Rooms Full Screen cleanly (never call external store setState inside a state updater!)
  const toggleRoomsFullScreen = useCallback((next?: boolean) => {
    setRoomsFullScreen((prev) => (next !== undefined ? next : !prev));
  }, []);

  // Sync sidebar collapse safely in an effect whenever roomsFullScreen changes
  useEffect(() => {
    setSidebarCollapsed(roomsFullScreen);
  }, [roomsFullScreen, setSidebarCollapsed]);

  // Restore sidebar cleanly when navigating away from Rooms
  useEffect(() => {
    return () => {
      setSidebarCollapsed(false);
    };
  }, [setSidebarCollapsed]);

  // Esc exits Rooms Full Screen
  useEffect(() => {
    if (!roomsFullScreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !callExpanded) {
        toggleRoomsFullScreen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [roomsFullScreen, callExpanded, toggleRoomsFullScreen]);

  // Consume "+ New -> New Study Room" quick action from Top Bar
  useEffect(() => {
    if (pendingQuickAction === 'new_room') {
      setCreateRoomOpen(true);
      clearPendingQuickAction();
    }
  }, [pendingQuickAction, clearPendingQuickAction]);

  // Chat Messages, Composer & Popovers
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [msgSearch, setMsgSearch] = useState('');
  const [sending, setSending] = useState(false);
  const [aiThinking, setAiThinking] = useState(false);
  const [pendingPhoto, setPendingPhoto] = useState<{ dataUrl: string; name: string } | null>(null);
  const [pendingCard, setPendingCard] = useState<SharedCardPayload | null>(null);
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [emojiMenuOpen, setEmojiMenuOpen] = useState(false);
  const [stickerMenuOpen, setStickerMenuOpen] = useState(false);
  const [sharePickerOpen, setSharePickerOpen] = useState(false);
  const [pinsPopoverOpen, setPinsPopoverOpen] = useState(false);
  const [infoPanelOpen, setInfoPanelOpen] = useState(false);
  const [reactionTargetMsgId, setReactionTargetMsgId] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [imageHoverOpen, setImageHoverOpen] = useState(false);
  const [fileHoverOpen, setFileHoverOpen] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Modals: Quick Conversation Finder, Create Room, Invite Friend to Room
  const [finderOpen, setFinderOpen] = useState(false);
  const [finderQuery, setFinderQuery] = useState('');
  const [createRoomOpen, setCreateRoomOpen] = useState(false);
  const [newRoomPublic, setNewRoomPublic] = useState(false);
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomCode, setNewRoomCode] = useState('');
  const [newRoomTopic, setNewRoomTopic] = useState('');
  const [newRoomColor, setNewRoomColor] = useState<RoomBadgeColor>('cobalt');
  const [newRoomSelectedUids, setNewRoomSelectedUids] = useState<string[]>([]);
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [inviteModalOpen, setInviteModalOpen] = useState(false);

  // Ensure 5 default public rooms exist once profile loads
  const seededPublicRef = useRef(false);
  useEffect(() => {
    if (!userProfile || seededPublicRef.current) return;
    seededPublicRef.current = true;
    void ensureDefaultPublicRooms(userProfile);
  }, [userProfile]);

  // Load classmate directory for Friends, DM creation, and Room Invites
  useEffect(() => {
    if (!authUid) return;
    let active = true;
    setLoadingDirectory(true);
    const timer = window.setTimeout(() => {
      void searchRegisteredStudents(directoryQuery, authUid)
        .then((users) => {
          if (active) setDirectoryUsers(users);
        })
        .catch(() => {
          if (active) setDirectoryUsers([]);
        })
        .finally(() => {
          if (active) setLoadingDirectory(false);
        });
    }, 150);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [authUid, directoryQuery]);

  // Partition rooms cleanly:
  // - allPublicRooms: searchable in Discover Public Rooms
  // - publicRooms (rail): ONLY core 5 default rooms + user-created public rooms THIS user joined/created!
  const defaultPublicIds = useMemo(
    () => new Set(DEFAULT_PUBLIC_ROOMS.map((r) => r.id)),
    []
  );

  const allPublicRooms = useMemo(() => {
    const orderMap = new Map(DEFAULT_PUBLIC_ROOMS.map((r, i) => [r.id, i]));
    return chatRooms
      .filter(
        (r) =>
          r.type === 'study_group' &&
          r.isPublic &&
          !LEGACY_SUBJECT_PUBLIC_ROOM_IDS.has(r.id)
      )
      .sort((a, b) => {
        const oa = orderMap.has(a.id) ? orderMap.get(a.id)! : 99;
        const ob = orderMap.has(b.id) ? orderMap.get(b.id)! : 99;
        if (oa !== ob) return oa - ob;
        return (b.participantUids?.length || 0) - (a.participantUids?.length || 0) || a.name.localeCompare(b.name);
      });
  }, [chatRooms]);

  const publicRooms = useMemo(
    () =>
      allPublicRooms.filter(
        (r) =>
          defaultPublicIds.has(r.id) ||
          (authUid ? r.participantUids.includes(authUid) || r.createdBy === authUid : false)
      ),
    [allPublicRooms, defaultPublicIds, authUid]
  );

  const filteredDiscoverRooms = useMemo(() => {
    const q = discoverQuery.trim().toLowerCase();
    return allPublicRooms.filter((r) => {
      const isDefault = defaultPublicIds.has(r.id);
      const isJoined =
        isDefault || (authUid ? r.participantUids.includes(authUid) || r.createdBy === authUid : false);
      if (discoverFilter === 'community' && isDefault) return false;
      if (discoverFilter === 'joined' && !isJoined) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        (r.topic || '').toLowerCase().includes(q) ||
        (r.roomCode || '').toLowerCase().includes(q)
      );
    });
  }, [allPublicRooms, defaultPublicIds, authUid, discoverFilter, discoverQuery]);

  const privateRooms = useMemo(
    () => chatRooms.filter((r) => r.type === 'study_group' && !r.isPublic),
    [chatRooms]
  );

  const dmRooms = useMemo(
    () => chatRooms.filter((r) => r.type === 'dm' && !hiddenDmIds.includes(r.id)),
    [chatRooms, hiddenDmIds]
  );

  // Determine the currently open conversation (DM or Room)
  const activeConversation: ChatRoom | null = useMemo(() => {
    if (spaceMode === 'room') {
      return chatRooms.find((r) => r.id === selectedRoomId) ?? null;
    }
    if (homeView === 'dm') {
      return chatRooms.find((r) => r.id === activeChatId && r.type === 'dm') ?? dmRooms[0] ?? null;
    }
    return null;
  }, [spaceMode, homeView, selectedRoomId, activeChatId, chatRooms, dmRooms]);

  // Sync external navigation into a DM or Room (e.g. from Dashboard / CommandPalette)
  useEffect(() => {
    if (!activeChatId) return;
    const found = chatRooms.find((r) => r.id === activeChatId);
    if (!found) return;
    if (found.type === 'dm') {
      setSpaceMode('home');
      setHomeView('dm');
      setHiddenDmIds((prev) => prev.filter((id) => id !== found.id));
    } else {
      setSpaceMode('room');
      setSelectedRoomId(found.id);
    }
  }, [activeChatId, chatRooms]);

  // Publish live activity presence when switching rooms or calls
  useEffect(() => {
    if (!userProfile) return;
    const callRoom = callRoomId ? chatRooms.find((r) => r.id === callRoomId) : null;
    const activityText = callRoom
      ? `In Call · ${callRoom.type === 'dm' ? 'Direct Call' : `${callRoom.name} Room`}`
      : spaceMode === 'room' && activeConversation
        ? `In ${activeConversation.name} Room`
        : '';
    void publishMyPresence(userProfile, {
      status: myPresenceStatus,
      activityText,
      activeRoomId: callRoom?.id ?? (spaceMode === 'room' ? activeConversation?.id ?? null : null),
    }).catch(() => {});
  }, [userProfile, myPresenceStatus, spaceMode, activeConversation?.id, activeConversation?.name, callRoomId, chatRooms]);

  // Subscribe to live messages for the active DM or Room
  useEffect(() => {
    if (!activeConversation) {
      setMessages([]);
      setActiveChannel('');
      setAddingChannel(false);
      return;
    }
    const channels = activeConversation.type === 'study_group' ? activeConversation.channels || [] : [];
    setActiveChannel((prev) => {
      if (channels.length === 0) return '';
      return channels.includes(prev) ? prev : channels[0];
    });
    const unsub = subscribeChatMessagesSorted(activeConversation.id, setMessages);
    return () => unsub();
  }, [activeConversation?.id, activeConversation?.channels]);

  // Auto-scroll messages smoothly
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeConversation?.id, activeChannel]);

  // Cleanup active WebRTC call on unmount
  useEffect(() => {
    return () => {
      if (callSessionRef.current) {
        void callSessionRef.current.leave();
        callSessionRef.current = null;
      }
    };
  }, []);

  // Derived Friend Lists (100% real Firestore friendships!)
  const acceptedFriends = useMemo(() => {
    if (!authUid) return [];
    return friendships
      .filter((f) => f.status === 'accepted')
      .map((f) => {
        const other = f.participantsMeta.find((m) => m.uid !== authUid);
        const pres = other ? presenceMap[other.uid] : undefined;
        const status = resolveEffectivePresenceStatus(pres);
        return {
          friendshipId: f.id,
          uid: other?.uid || '',
          name: pres?.name || other?.name || 'Classmate',
          handle: pres?.handle || other?.handle || 'student',
          avatarUrl: pres?.avatarUrl ?? other?.avatarUrl ?? null,
          status,
          activityText: pres?.activityText || '',
          activeRoomId: pres?.activeRoomId || null,
        };
      })
      .filter((f) => Boolean(f.uid));
  }, [friendships, authUid, presenceMap]);

  const incomingFriendRequests = useMemo(
    () => friendships.filter((f) => f.status === 'pending' && f.recipientUid === authUid),
    [friendships, authUid]
  );

  const outgoingFriendRequests = useMemo(
    () => friendships.filter((f) => f.status === 'pending' && f.requesterUid === authUid),
    [friendships, authUid]
  );

  const friendshipByOtherUid = useMemo(() => {
    const map = new Map<string, (typeof friendships)[number]>();
    friendships.forEach((f) => {
      const otherUid = f.participantUids.find((id) => id !== authUid);
      if (otherUid) map.set(otherUid, f);
    });
    return map;
  }, [friendships, authUid]);

  const onlineFriends = useMemo(
    () => acceptedFriends.filter((f) => f.status !== 'offline'),
    [acceptedFriends]
  );

  const activeNowFriends = useMemo(
    () => acceptedFriends.filter((f) => f.status !== 'offline' && Boolean(f.activityText)),
    [acceptedFriends]
  );

  const displayedFriends = useMemo(() => {
    const base = friendsTab === 'online' ? onlineFriends : acceptedFriends;
    const q = friendsSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (f) => f.name.toLowerCase().includes(q) || f.handle.toLowerCase().includes(q)
    );
  }, [friendsTab, onlineFriends, acceptedFriends, friendsSearch]);

  // Helper: Resolve other participant info for a DM
  const getDmOther = useCallback(
    (room: ChatRoom) => {
      const meta = room.participantsMeta.find((p) => p.uid !== authUid);
      const pres = meta ? presenceMap[meta.uid] : undefined;
      return {
        uid: meta?.uid || '',
        name: pres?.name || meta?.name || room.name,
        handle: pres?.handle || meta?.handle || '',
        avatarUrl: pres?.avatarUrl ?? meta?.avatarUrl ?? null,
        status: resolveEffectivePresenceStatus(pres),
        activityText: pres?.activityText || '',
      };
    },
    [authUid, presenceMap]
  );

  /* =====================================================================
     WEBRTC CALL LIFECYCLE (Voice, Video, Screen Share, Mute, Deafen)
     ===================================================================== */
  const handleEndCall = useCallback(async () => {
    const prevRoomId = callRoomId;
    const session = callSessionRef.current;
    const durationSec = Math.max(1, Math.floor((Date.now() - callStartedAtMs) / 1000));
    stopOutgoingDialTone();
    if (prevRoomId) playCallEndedTone();
    callSessionRef.current = null;
    setCallRoomId(null);
    setActiveCallRoomId(null);
    setCallPeers([]);
    setLocalStream(null);
    setRemoteStreams({});
    setCameraOn(false);
    setScreenSharing(false);
    setLocalSpeaking(false);
    setCallStageMinimized(false);
    setCallExpanded(false);

    if (session && prevRoomId && userProfile) {
      const remaining = session.getRemainingPeerUids();
      await session.leave();
      if (remaining.length === 0) {
        await updateRoomActiveCall(prevRoomId, null).catch(() => {});
        const mins = Math.max(1, Math.round(durationSec / 60));
        await sendRoomMessage({
          chatId: prevRoomId,
          senderUid: userProfile.uid,
          senderName: userProfile.name,
          isCallEvent: true,
          channel: activeChannel,
          content: `${userProfile.name} ended the call (${durationSec < 60 ? `${durationSec}s` : `${mins} min`}).`,
        }).catch(() => {});
      } else {
        const roomObj = chatRooms.find((r) => r.id === prevRoomId);
        if (roomObj?.activeCall) {
          await updateRoomActiveCall(prevRoomId, {
            ...roomObj.activeCall,
            participantUids: remaining,
          }).catch(() => {});
        }
      }
    }
  }, [callRoomId, callStartedAtMs, userProfile, activeChannel, chatRooms]);

  const handleStartOrJoinCall = async (room: ChatRoom, initialVideo: boolean) => {
    if (!userProfile) return;

    // Silence any incoming ringtone immediately when answering/starting a call
    stopIncomingRingtone();

    // Gently prompt Chrome desktop notification permission on a genuine call click if not asked yet
    if (
      typeof window !== 'undefined' &&
      'Notification' in window &&
      window.Notification.permission === 'default'
    ) {
      void window.Notification.requestPermission().catch(() => {});
    }

    // Already in this call? Just un-minimize and toggle camera if requested
    if (callRoomId === room.id && callSessionRef.current) {
      setCallStageMinimized(false);
      if (initialVideo && !cameraOn) {
        const on = await callSessionRef.current.toggleCamera();
        setCameraOn(on);
      }
      return;
    }

    // Leave any previous call cleanly first
    if (callSessionRef.current) {
      await handleEndCall();
    }

    if (room.isPublic && !room.participantUids.includes(userProfile.uid)) {
      await joinPublicOrAddMember(room, userProfile).catch(() => {});
    }

    const session = new WebRtcCallSession(room.id, userProfile, {
      onPeersChange: setCallPeers,
      onRemoteStreamsChange: setRemoteStreams,
      onLocalStreamChange: setLocalStream,
      onLocalSpeakingChange: setLocalSpeaking,
      onReaction: (rx) => {
        const x = 16 + Math.random() * 68;
        setReactionBursts((prev) => [
          ...prev.slice(-10),
          { id: rx.id, emoji: rx.emoji, senderName: rx.senderName, x },
        ]);
        window.setTimeout(() => {
          setReactionBursts((prev) => prev.filter((b) => b.id !== rx.id));
        }, 1900);
      },
      onError: (message) => pushToast({ title: 'Call Notice', detail: message, tone: 'warning' }),
    });

    callSessionRef.current = session;
    setCallRoomId(room.id);
    setActiveCallRoomId(room.id);
    setCallStartedAtMs(Date.now());
    setCallStageMinimized(false);
    setCameraOn(initialVideo);
    setScreenSharing(false);
    setReactionBursts([]);

    try {
      await session.join({ initialVideo, initialMuted: micMuted });

      const existingCall = room.activeCall;
      const nextCallUids = existingCall
        ? Array.from(new Set([...existingCall.participantUids, userProfile.uid]))
        : [userProfile.uid];

      await updateRoomActiveCall(room.id, {
        callId: existingCall?.callId || `call_${Date.now().toString(36)}`,
        startedByUid: existingCall?.startedByUid || userProfile.uid,
        startedByName: existingCall?.startedByName || userProfile.name,
        mode: initialVideo ? 'video' : existingCall?.mode || 'voice',
        participantUids: nextCallUids,
      });

      if (!existingCall) {
        const targetLabel =
          room.type === 'dm' ? getDmOther(room).name : `${room.name} Room`;
        await sendRoomMessage({
          chatId: room.id,
          senderUid: userProfile.uid,
          senderName: userProfile.name,
          isCallEvent: true,
          channel: activeChannel,
          content: `${userProfile.name} started a ${initialVideo ? 'video' : 'voice'} call${
            room.type === 'dm' ? ` with ${targetLabel}` : ` in ${targetLabel}`
          }.`,
        });
      }
    } catch {
      pushToast({ title: 'Could not start call', tone: 'error' });
      await handleEndCall();
    }
  };

  const handleToggleMic = async () => {
    const next = !micMuted;
    setMicMuted(next);
    if (callSessionRef.current) {
      await callSessionRef.current.setMicMuted(next);
    }
  };

  const handleToggleDeafen = async () => {
    // Deafen is completely independent from Mic Mute (only mutes incoming audio)
    setDeafened((prev) => !prev);
  };

  const handleSendCallReaction = (emoji: string) => {
    if (callSessionRef.current) {
      void callSessionRef.current.sendReaction(emoji);
    }
  };

  // Keep global activeCallRoomId synced so IncomingCallOverlay silences immediately when joined
  useEffect(() => {
    setActiveCallRoomId(callRoomId);
    return () => {
      stopOutgoingDialTone();
    };
  }, [callRoomId, setActiveCallRoomId]);

  useEffect(() => {
    return () => {
      setActiveCallRoomId(null);
      stopOutgoingDialTone();
    };
  }, [setActiveCallRoomId]);

  // Play outgoing calling/dialing tone while waiting for the first peer to join; stop + chime when connected!
  const prevRemotePeerCountRef = useRef(0);
  useEffect(() => {
    if (!callRoomId || !authUid) {
      stopOutgoingDialTone();
      prevRemotePeerCountRef.current = 0;
      return;
    }
    const remoteCount = callPeers.filter((p) => p.uid !== authUid).length;
    if (remoteCount === 0) {
      startOutgoingDialTone();
    } else {
      stopOutgoingDialTone();
      if (prevRemotePeerCountRef.current === 0) {
        playCallConnectedChime();
      }
    }
    prevRemotePeerCountRef.current = remoteCount;
  }, [callRoomId, callPeers, authUid]);

  // Sync external activeChatId jumps ONLY when activeChatId changes (never overrides Friends/Discover on room updates!)
  const lastSyncedChatIdRef = useRef<string | null>(activeChatId);
  useEffect(() => {
    if (!activeChatId || activeChatId === lastSyncedChatIdRef.current) return;
    const target = chatRooms.find((r) => r.id === activeChatId);
    if (!target) return;
    lastSyncedChatIdRef.current = activeChatId;
    if (target.type === 'dm') {
      setSpaceMode('home');
      setHomeView('dm');
    } else {
      setSpaceMode('room');
      setSelectedRoomId(target.id);
    }
  }, [activeChatId, chatRooms]);

  // Consume 1-click Join Call requests (from Chrome notification, Floating Incoming Call banner, or Inbox)
  const lastHandledJoinNonceRef = useRef(0);
  useEffect(() => {
    if (!pendingJoinCall || !userProfile) return;
    if (pendingJoinCall.nonce === lastHandledJoinNonceRef.current) return;
    const targetRoom = chatRooms.find((r) => r.id === pendingJoinCall.roomId);
    if (!targetRoom) return;

    lastHandledJoinNonceRef.current = pendingJoinCall.nonce;
    clearPendingJoinCall();

    if (targetRoom.type === 'dm') {
      setSpaceMode('home');
      setHomeView('dm');
      setActiveChatId(targetRoom.id);
    } else {
      setSpaceMode('room');
      setSelectedRoomId(targetRoom.id);
      setActiveChatId(targetRoom.id);
    }

    void handleStartOrJoinCall(targetRoom, pendingJoinCall.video);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingJoinCall, chatRooms, userProfile]);

  const handleAcceptRoomInvite = async (room: ChatRoom) => {
    if (!userProfile) return;
    setRespondingRoomInviteId(room.id);
    try {
      await acceptRoomInvite(room, userProfile);
      setSpaceMode('room');
      setSelectedRoomId(room.id);
      setActiveChatId(room.id);
      pushToast({ title: `Joined "${room.name}"!`, tone: 'success' });
    } catch {
      pushToast({ title: 'Could not accept room invitation', tone: 'error' });
    } finally {
      setRespondingRoomInviteId(null);
    }
  };

  const handleDeclineRoomInvite = async (room: ChatRoom) => {
    if (!authUid) return;
    setRespondingRoomInviteId(room.id);
    try {
      await declineRoomInvite(room, authUid);
      pushToast({ title: `Declined invitation to "${room.name}"`, tone: 'info' });
    } catch {
      pushToast({ title: 'Could not decline room invitation', tone: 'error' });
    } finally {
      setRespondingRoomInviteId(null);
    }
  };

  const handleToggleCamera = async () => {
    if (!callSessionRef.current) return;
    const on = await callSessionRef.current.toggleCamera();
    setCameraOn(on);
  };

  const handleToggleScreenShare = async () => {
    if (!callSessionRef.current) return;
    const sharing = await callSessionRef.current.toggleScreenShare();
    setScreenSharing(sharing);
  };

  /* =====================================================================
     FRIEND & DM ACTIONS
     ===================================================================== */
  const handleStartDmWithUser = async (
    target: Pick<CampusUser, 'uid' | 'name' | 'handle' | 'avatarUrl'>,
    startCallMode?: 'voice' | 'video'
  ) => {
    if (!userProfile || !target.uid) return;
    const targetFull: CampusUser = {
      uid: target.uid,
      name: target.name,
      handle: target.handle,
      email: '',
      avatarUrl: target.avatarUrl ?? null,
      headline: '',
      bio: '',
      school: '',
      graduationYear: new Date().getFullYear() + 2,
      gpa: '',
      testScores: [],
      honors: [],
      focusMinutesTotal: 0,
      streakDays: 0,
      lastFocusDate: null,
      onboardingCompleted: true,
    };
    const chatId = await createOrFindDirectMessage(userProfile, targetFull, chatRooms);
    setHiddenDmIds((prev) => prev.filter((id) => id !== chatId));
    setActiveChatId(chatId);
    setSpaceMode('home');
    setHomeView('dm');
    setFinderOpen(false);
    setOpenFriendMenuUid(null);

    if (startCallMode) {
      const existing = chatRooms.find((r) => r.id === chatId);
      const roomStub: ChatRoom = existing || {
        id: chatId,
        type: 'dm',
        name: target.name,
        topic: null,
        participantUids: [userProfile.uid, target.uid],
        participantsMeta: [
          { uid: userProfile.uid, name: userProfile.name, handle: userProfile.handle, avatarUrl: userProfile.avatarUrl },
          { uid: target.uid, name: target.name, handle: target.handle, avatarUrl: target.avatarUrl ?? null },
        ],
        lastMessageText: '',
        createdBy: userProfile.uid,
      };
      void handleStartOrJoinCall(roomStub, startCallMode === 'video');
    }
  };

  const handleSendFriendRequest = async (target: CampusUser) => {
    if (!userProfile) return;
    setFriendActionUid(target.uid);
    try {
      await sendFriendRequest(userProfile, target);
      pushToast({
        title: `Friend request sent to ${target.name}`,
        detail: 'They will appear in your Friends list once they accept.',
        tone: 'success',
      });
    } catch {
      pushToast({ title: 'Could not send friend request', tone: 'error' });
    } finally {
      setFriendActionUid(null);
    }
  };

  const handleAcceptFriend = async (friendshipId: string, senderName: string) => {
    setFriendActionUid(friendshipId);
    try {
      await acceptFriendRequest(friendshipId);
      pushToast({ title: `You and ${senderName} are now friends!`, tone: 'success' });
    } catch {
      pushToast({ title: 'Could not accept friend request', tone: 'error' });
    } finally {
      setFriendActionUid(null);
    }
  };

  const handleDeclineOrRemoveFriend = async (friendshipId: string, label: string) => {
    setFriendActionUid(friendshipId);
    try {
      await removeOrDeclineFriendship(friendshipId);
      pushToast({ title: label, tone: 'info' });
    } catch {
      pushToast({ title: 'Action failed', tone: 'error' });
    } finally {
      setFriendActionUid(null);
      setOpenFriendMenuUid(null);
    }
  };

  /* =====================================================================
     ROOM CREATION & INVITING
     ===================================================================== */
  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile || !newRoomName.trim()) return;
    setCreatingRoom(true);
    try {
      const selectedMembers = directoryUsers.filter((u) => newRoomSelectedUids.includes(u.uid));
      const roomId = await createRoomSpace({
        creator: userProfile,
        name: newRoomName.trim(),
        topic: newRoomTopic.trim(),
        isPublic: newRoomPublic,
        roomCode:
          newRoomCode.trim() ||
          newRoomName
            .trim()
            .split(/\s+/)
            .map((w) => w[0])
            .join('')
            .slice(0, 2)
            .toUpperCase(),
        roomColor: newRoomColor,
        members: selectedMembers,
      });
      setCreateRoomOpen(false);
      setNewRoomName('');
      setNewRoomCode('');
      setNewRoomTopic('');
      setNewRoomSelectedUids([]);
      setSelectedRoomId(roomId);
      setActiveChatId(roomId);
      setSpaceMode('room');
      pushToast({
        title: `Created ${newRoomPublic ? 'Public' : 'Private'} Room "${newRoomName.trim()}"`,
        detail:
          selectedMembers.length > 0
            ? `Sent ${selectedMembers.length} invite${selectedMembers.length === 1 ? '' : 's'} — friends join after accepting.`
            : undefined,
        tone: 'success',
      });
    } catch {
      pushToast({ title: 'Could not create room', tone: 'error' });
    } finally {
      setCreatingRoom(false);
    }
  };

  const handleOpenRoom = async (room: ChatRoom) => {
    setSpaceMode('room');
    setSelectedRoomId(room.id);
    setActiveChatId(room.id);
    setPinsPopoverOpen(false);
    setMsgSearch('');
    if (userProfile && room.isPublic && !room.participantUids.includes(userProfile.uid)) {
      await joinPublicOrAddMember(room, userProfile).catch(() => {});
    }
  };

  /* =====================================================================
     MESSAGING, PHOTOS, STICKERS, SHARED CARDS & @ai TUTOR
     ===================================================================== */
  const handlePickPhoto = async (file: File) => {
    try {
      const caps = await getEdgeCapabilities();
      if (caps?.storage) {
        const uploaded = await uploadSparkSafeImage(
          file,
          `rooms/${activeConversation?.id || 'general'}/${Date.now()}_${file.name || 'photo.jpg'}`
        );
        setPendingPhoto({ dataUrl: uploaded.url, name: file.name || 'photo.jpg' });
        void useCampusStore.getState().refreshStorageUsage();
        return;
      }
      const compressed = await compressImageClientSide(file, 1400, 340_000);
      setPendingPhoto({ dataUrl: compressed.dataUrl, name: file.name || 'photo.jpg' });
    } catch (err) {
      if (
        err instanceof EdgeApiError &&
        (err.code === 'STORAGE_QUOTA_EXCEEDED' || err.code === 'FILE_TOO_LARGE_FOR_PLAN')
      ) {
        useCampusStore.getState().openUpgradeModal(err.message, 'plans');
        return;
      }
      pushToast({ title: 'Could not load photo', tone: 'error' });
    }
  };

  const handlePickFile = async (file: File) => {
    if (file.type.startsWith('image/')) {
      await handlePickPhoto(file);
      return;
    }

    const caps = await getEdgeCapabilities();
    if (caps?.storage) {
      if (file.size > MAX_EDGE_UPLOAD_BYTES) {
        useCampusStore
          .getState()
          .openUpgradeModal(
            `Selected file is ${formatFileSize(file.size)}. Maximum direct upload size is 25 MB on Campus Pro.`,
            'plans'
          );
        return;
      }
      try {
        const uploaded = await uploadFileToEdgeR2(
          file,
          'rooms',
          file.name,
          file.type || 'application/octet-stream'
        );
        void useCampusStore.getState().refreshStorageUsage();
        setPendingCard({
          type: 'file',
          refId: `file_${Date.now().toString(36)}`,
          title: file.name,
          subtitle: `${formatFileSize(file.size)}${file.type ? ` · ${file.type.split('/').pop()?.toUpperCase()}` : ''}`,
          ownerUid: userProfile?.uid,
          ownerName: userProfile?.name,
          ownerHandle: userProfile?.handle,
          fileUrl: uploaded.url,
          fileName: file.name,
          fileType: file.type || 'application/octet-stream',
          fileSize: file.size,
        });
        return;
      } catch (err) {
        if (
          err instanceof EdgeApiError &&
          (err.code === 'STORAGE_QUOTA_EXCEEDED' || err.code === 'FILE_TOO_LARGE_FOR_PLAN')
        ) {
          useCampusStore.getState().openUpgradeModal(err.message, 'plans');
          return;
        }
        // Fall back to direct small-file attachment below only on transient error
      }
    }

    // Keep base64 payload comfortably under Firestore's 1MB document limit when R2 is not active
    const MAX_BYTES = 620 * 1024;
    if (file.size > MAX_BYTES) {
      pushToast({
        title: 'File too large for direct chat',
        detail: `Please attach files under 620 KB (selected ${formatFileSize(file.size)}), or upload to My Library and share it.`,
        tone: 'warning',
      });
      return;
    }
    try {
      const dataUrl = await fileToDataUrl(file);
      setPendingCard({
        type: 'file',
        refId: `file_${Date.now().toString(36)}`,
        title: file.name,
        subtitle: `${formatFileSize(file.size)}${file.type ? ` · ${file.type.split('/').pop()?.toUpperCase()}` : ''}`,
        ownerUid: userProfile?.uid,
        ownerName: userProfile?.name,
        ownerHandle: userProfile?.handle,
        fileUrl: dataUrl,
        fileName: file.name,
        fileType: file.type || 'application/octet-stream',
        fileSize: file.size,
      });
    } catch {
      pushToast({ title: 'Could not attach file', tone: 'error' });
    }
  };

  const handleSendMessage = async (e?: React.FormEvent, overrideContent?: string) => {
    if (e) e.preventDefault();
    if (!userProfile || !activeConversation) return;
    const text = (overrideContent ?? draft).trim();
    if (!text && !pendingPhoto && !pendingCard) return;

    setSending(true);
    const photoUrl = pendingPhoto?.dataUrl ?? null;
    const card = pendingCard;
    const quotePrefix = replyTarget
      ? `> **${replyTarget.senderName}:** ${replyTarget.excerpt.replace(/\s+/g, ' ').slice(0, 120)}\n\n`
      : '';
    const finalContent = text ? `${quotePrefix}${text}` : quotePrefix.trim();
    if (!overrideContent) setDraft('');
    setReplyTarget(null);
    setPendingPhoto(null);
    setPendingCard(null);
    setEmojiMenuOpen(false);
    setStickerMenuOpen(false);

    try {
      const roomChannels =
        activeConversation.type === 'study_group' ? activeConversation.channels || [] : [];
      const channel =
        activeConversation.type === 'study_group' && roomChannels.length > 0
          ? activeChannel || roomChannels[0]
          : 'general';
      const badge =
        activeConversation.type === 'study_group' && activeConversation.roomCode
          ? activeConversation.roomCode
          : null;

      await sendRoomMessage({
        chatId: activeConversation.id,
        senderUid: userProfile.uid,
        senderName: userProfile.name,
        senderBadge: badge,
        content: finalContent,
        channel,
        imageUrl: photoUrl,
        sharedCard: card,
      });

      // Inline @ai study tutor support inside any DM or Room
      if (text.toLowerCase().includes('@ai')) {
        setAiThinking(true);
        const cleanQ = text.replace(/@ai/gi, '').trim() || 'Help us with this topic!';
        const recentContext = messages
          .slice(-6)
          .map((m) => `${m.senderName}: ${m.content}`)
          .join('\n');
        try {
          const res = await invokeTextTask({
            profile: 'fast',
            settings: aiSettings,
            systemInstruction:
              'You are akademiai AI Study Tutor inside a live student study room. Give concise, super helpful, accurate Markdown explanations.',
            prompt: `Room: ${activeConversation.name}\nRecent context:\n${recentContext}\n\nStudent question: ${cleanQ}`,
            onCircuitTrip: tripGroqCircuitBreaker,
          });
          await sendRoomMessage({
            chatId: activeConversation.id,
            senderUid: userProfile.uid,
            senderName: 'akademiai AI',
            senderBadge: 'AI',
            isAi: true,
            channel,
            content: res.data,
          });
        } finally {
          setAiThinking(false);
        }
      }
    } catch {
      pushToast({ title: 'Could not send message', tone: 'error' });
    } finally {
      setSending(false);
    }
  };

  const activeRoomChannels = useMemo(
    () => (activeConversation?.type === 'study_group' ? activeConversation.channels || [] : []),
    [activeConversation?.type, activeConversation?.channels]
  );

  const handleAddChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConversation || !newChannelDraft.trim()) return;
    try {
      const slug = await addRoomChannel(activeConversation, newChannelDraft);
      setActiveChannel(slug);
      setNewChannelDraft('');
      setAddingChannel(false);
      pushToast({ title: `Created #${slug}`, tone: 'success' });
    } catch (err) {
      pushToast({
        title: 'Could not add channel',
        detail: err instanceof Error ? err.message : 'Enter letters or numbers.',
        tone: 'error',
      });
    }
  };

  const handleRemoveChannel = async (channelName: string) => {
    if (!activeConversation) return;
    try {
      await removeRoomChannel(activeConversation, channelName);
      if (activeChannel === channelName) {
        const remaining = activeRoomChannels.filter((c) => c !== channelName);
        setActiveChannel(remaining[0] || '');
      }
      pushToast({ title: `Removed #${channelName}`, tone: 'info' });
    } catch {
      pushToast({ title: 'Could not remove channel', tone: 'error' });
    }
  };

  // Channel + search filtered messages
  const visibleMessages = useMemo(() => {
    const hasCustomChannels =
      activeConversation?.type === 'study_group' && activeRoomChannels.length > 0;
    const q = msgSearch.trim().toLowerCase();
    return messages.filter((m) => {
      if (hasCustomChannels && activeChannel && (m.channel || 'general') !== activeChannel) {
        return false;
      }
      if (!q) return true;
      return (
        m.content.toLowerCase().includes(q) ||
        m.senderName.toLowerCase().includes(q)
      );
    });
  }, [messages, activeConversation?.type, activeRoomChannels.length, activeChannel, msgSearch]);

  const pinnedMessages = useMemo(
    () => visibleMessages.filter((m) => m.pinned),
    [visibleMessages]
  );

  const handleOpenSharedCard = async (card: SharedCardPayload) => {
    if (card.type === 'file') {
      if (card.fileUrl) {
        const ok = openFileSafely(card.fileUrl, card.fileName || card.title, card.fileType);
        if (!ok) {
          await downloadFileSafely(card.fileUrl, card.fileName || card.title, card.fileType);
        }
      } else {
        pushToast({ title: 'File link is unavailable', tone: 'warning' });
      }
      return;
    }

    if (card.type === 'project') {
      const owned = myProjects.find((p) => p.id === card.refId);
      if (owned) {
        setActiveSharedProject(owned);
        navigate('projects');
        return;
      }

      let resolved: ProjectDoc | null = null;
      try {
        resolved = await getProjectById(card.refId);
      } catch {
        resolved = null;
      }

      if (!resolved && card.snapshot) {
        const s = card.snapshot as Partial<ProjectDoc>;
        resolved = {
          id: card.refId,
          ownerUid: s.ownerUid || card.ownerUid || 'shared',
          ownerName: s.ownerName || card.ownerName || 'Classmate',
          ownerHandle: s.ownerHandle || card.ownerHandle || 'student',
          title: s.title || card.title,
          tagline: s.tagline || card.subtitle || '',
          descriptionMarkdown: s.descriptionMarkdown || '',
          category: s.category || 'code',
          status: s.status || 'building',
          skills: Array.isArray(s.skills) ? s.skills : [],
          links: Array.isArray(s.links) ? s.links : [],
          thumbnailUrl: s.thumbnailUrl ?? null,
          thumbnailAspect: s.thumbnailAspect || '16:9',
          thumbnailFit: s.thumbnailFit || 'contain',
          thumbnailPositionY: typeof s.thumbnailPositionY === 'number' ? s.thumbnailPositionY : 50,
          showInPortfolio: Boolean(s.showInPortfolio),
        };
      }

      if (!resolved) {
        resolved = {
          id: card.refId,
          ownerUid: card.ownerUid || 'shared',
          ownerName: card.ownerName || 'Classmate',
          ownerHandle: card.ownerHandle || 'student',
          title: card.title,
          tagline: card.subtitle || '',
          descriptionMarkdown:
            card.subtitle ||
            'This shared project was sent from Rooms. Ask the owner to re-share or make it visible on their portfolio to inspect full write-up & attachments.',
          category: 'code',
          status: 'building',
          skills: [],
          links: [],
          thumbnailUrl: null,
          showInPortfolio: false,
        };
      }

      setActiveSharedProject(resolved);
      navigate('projects');
      return;
    }

    if (card.type === 'library') {
      const snap = card.snapshot as Partial<LibraryItem> | null | undefined;
      if (snap || card.fileUrl) {
        const sharedLib: LibraryItem = {
          id: card.refId,
          ownerUid: snap?.ownerUid || card.ownerUid || 'shared',
          ownerName: snap?.ownerName || card.ownerName || 'Classmate',
          ownerHandle: snap?.ownerHandle || card.ownerHandle || 'student',
          title: snap?.title || card.title,
          description: snap?.description || card.subtitle || '',
          resourceType: snap?.resourceType || 'pdf',
          category: snap?.category || 'General',
          subjectId: null,
          fileUrl: snap?.fileUrl ?? card.fileUrl ?? null,
          contentMarkdown: snap?.contentMarkdown ?? null,
          isPublic: Boolean(snap?.isPublic),
          readingStatus: 'to_read',
          currentPage: 0,
          totalPages: snap?.totalPages || 1,
          clips: [],
          upvotedBy: [],
          savedCount: 0,
          clonedFromId: null,
        };
        setActiveSharedLibraryItem(sharedLib);
      }
      setActiveLibraryItemId(card.refId);
      navigate('library');
      return;
    }

    if (card.type === 'note') {
      const ownedNote = notes.find((n) => n.id === card.refId);
      if (ownedNote) {
        setActiveSharedNote(null);
        setActiveNoteId(card.refId);
      } else if (card.snapshot) {
        const sn = card.snapshot as Partial<NoteDoc>;
        setActiveSharedNote({
          id: card.refId,
          title: sn.title || card.title,
          subjectId: sn.subjectId || '',
          contentMarkdown: sn.contentMarkdown || '',
          tags: Array.isArray(sn.tags) ? sn.tags : [],
        });
        setActiveNoteId(null);
      } else {
        setActiveNoteId(card.refId);
      }
      navigate('notes');
      return;
    }

    if (card.type === 'studio') {
      setActiveStudioId(card.refId);
      navigate('studio');
    } else {
      navigate('calendar');
    }
  };

  // Call active room reference
  const activeCallRoom = callRoomId ? chatRooms.find((r) => r.id === callRoomId) ?? null : null;
  const isCallInCurrentConversation = Boolean(
    activeConversation && callRoomId === activeConversation.id
  );

  return (
    <div className="h-full min-h-0 w-full overflow-hidden">
      <div className="relative flex h-full w-full overflow-hidden bg-surface">
        {/* Mobile Backdrop when Rooms Nav Drawer is open */}
        {mobileRoomsNavOpen && (
          <div
            onClick={() => setMobileRoomsNavOpen(false)}
            className="fixed inset-0 z-30 bg-black/45 md:hidden"
          />
        )}

        {/* ================================================================
            LEFT COMPOSITE SIDEBAR (Room Rail + Middle List + Pinned User Dock)
           ================================================================ */}
        <div
          className={`fixed bottom-[58px] left-0 top-[52px] z-40 flex w-[292px] shrink-0 flex-col border-r border-subtle bg-canvas transition-transform duration-200 ease-out md:static md:bottom-0 md:top-0 md:z-auto md:w-[304px] md:translate-x-0 md:bg-canvas/75 ${
            mobileRoomsNavOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
          }`}
        >
          <div className="flex min-h-0 flex-1">
            {/* Far-Left Vertical Room Rail (Public & Private Subject Circles) */}
            <div className="flex w-[64px] shrink-0 flex-col items-center gap-2 border-r border-subtle bg-elevated/65 py-3">
              {/* Top Home / Friends & DMs Square Button */}
              <div className="group relative flex w-full items-center justify-center">
                <span
                  className={`absolute left-0 w-1 rounded-r-full bg-[var(--accent-cobalt)] transition-all duration-150 ${
                    spaceMode === 'home' ? 'h-8' : 'h-0 group-hover:h-4'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => {
                    setSpaceMode('home');
                    setHomeView('friends');
                  }}
                  className={`flex h-11 w-11 items-center justify-center transition-all duration-150 active:scale-95 ${
                    spaceMode === 'home'
                      ? 'rounded-2xl bg-[var(--accent-cobalt)] text-white shadow-sm'
                      : 'rounded-full bg-surface text-primary shadow-2xs hover:rounded-2xl hover:bg-[var(--accent-cobalt)] hover:text-white'
                  }`}
                  aria-label="Friends & Direct Messages"
                >
                  <Users className="h-5 w-5" />
                </button>
                <div className="pointer-events-none absolute left-[62px] z-40 hidden whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11.5px] font-semibold text-white shadow-xl group-hover:block">
                  {translate(language, 'rooms.friendsAndDms')}
                </div>
              </div>

              <div className="h-px w-8 bg-[var(--border-subtle)]" />

              {/* PUBLIC ROOMS */}
              <div className="font-mono text-[9px] font-bold uppercase tracking-wider text-muted">
                {translate(language, 'rooms.public')}
              </div>

              <div className="flex w-full flex-1 flex-col items-center gap-2 overflow-y-auto px-1 pb-2 [scrollbar-width:none]">
                {publicRooms.map((room) => {
                  const selected = spaceMode === 'room' && selectedRoomId === room.id;
                  const palette =
                    ROOM_COLOR_STYLES[room.roomColor || 'cobalt'] ?? ROOM_COLOR_STYLES.cobalt;
                  const hasLiveCall = Boolean(
                    room.activeCall && room.activeCall.participantUids.length > 0
                  );
                  return (
                    <div
                      key={room.id}
                      className="group relative flex w-full items-center justify-center"
                    >
                      <span
                        className={`absolute left-0 w-1 rounded-r-full bg-[var(--accent-cobalt)] transition-all duration-150 ${
                          selected ? 'h-7' : 'h-0 group-hover:h-4'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => void handleOpenRoom(room)}
                        className={`relative flex h-11 w-11 items-center justify-center font-display text-[13px] font-extrabold transition-all duration-150 active:scale-95 ${
                          selected
                            ? `rounded-2xl shadow-sm ${palette.active}`
                            : `rounded-full hover:rounded-2xl hover:shadow-xs ${palette.idle}`
                        }`}
                      >
                        {room.roomCode || room.name.slice(0, 2).toUpperCase()}
                        {hasLiveCall && (
                          <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full border-2 border-[var(--bg-elevated)] bg-emerald-500 text-white">
                            <Volume2 className="h-2.5 w-2.5" />
                          </span>
                        )}
                      </button>

                      {/* Floating Dark Tooltip (Matching Image 4!) */}
                      <div className="pointer-events-none absolute left-[62px] z-40 hidden items-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11.5px] font-semibold text-white shadow-xl group-hover:flex">
                        <Globe className="h-3 w-3 text-sky-400" />
                        <span>{room.name} · Public Room</span>
                      </div>
                    </div>
                  );
                })}

                <div className="my-0.5 h-px w-8 shrink-0 bg-[var(--border-subtle)]" />

                {/* PRIVATE STUDY GROUPS */}
                <div className="font-mono text-[9px] font-bold uppercase tracking-wider text-muted">
                  {translate(language, 'rooms.private')}
                </div>

                {privateRooms.map((room) => {
                  const selected = spaceMode === 'room' && selectedRoomId === room.id;
                  const palette =
                    ROOM_COLOR_STYLES[room.roomColor || 'slate'] ?? ROOM_COLOR_STYLES.slate;
                  return (
                    <div
                      key={room.id}
                      className="group relative flex w-full items-center justify-center"
                    >
                      <span
                        className={`absolute left-0 w-1 rounded-r-full bg-[var(--accent-cobalt)] transition-all duration-150 ${
                          selected ? 'h-7' : 'h-0 group-hover:h-4'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => void handleOpenRoom(room)}
                        className={`relative flex h-11 w-11 items-center justify-center font-display text-[13px] font-extrabold transition-all duration-150 active:scale-95 ${
                          selected
                            ? `rounded-2xl shadow-sm ${palette.active}`
                            : `rounded-full hover:rounded-2xl hover:shadow-xs ${palette.idle}`
                        }`}
                      >
                        {room.roomCode || room.name.slice(0, 2).toUpperCase()}
                        <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full border-2 border-[var(--bg-elevated)] bg-slate-700 text-white">
                          <Lock className="h-2.5 w-2.5" />
                        </span>
                      </button>
                      <div className="pointer-events-none absolute left-[62px] z-40 hidden items-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11.5px] font-semibold text-white shadow-xl group-hover:flex">
                        <Lock className="h-3 w-3 text-amber-300" />
                        <span>{room.name} · Private Room</span>
                      </div>
                    </div>
                  );
                })}

                {/* + Create Room Button */}
                <div className="group relative flex w-full items-center justify-center pt-0.5">
                  <button
                    type="button"
                    onClick={() => setCreateRoomOpen(true)}
                    className="flex h-10 w-10 items-center justify-center rounded-full border border-dashed border-strong bg-surface text-secondary transition-all duration-150 hover:rounded-2xl hover:border-[var(--accent-cobalt)] hover:bg-[var(--accent-cobalt-soft)] hover:text-[var(--accent-cobalt)]"
                    aria-label="Create Study Room"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                  <div className="pointer-events-none absolute left-[62px] z-40 hidden whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11.5px] font-semibold text-white shadow-xl group-hover:block">
                    {translate(language, 'rooms.createRoom')}
                  </div>
                </div>

                {/* Discover Public Rooms Compass Button */}
                <div className="group relative flex w-full items-center justify-center pt-0.5">
                  <span
                    className={`absolute left-0 w-1 rounded-r-full bg-[var(--accent-emerald)] transition-all duration-150 ${
                      spaceMode === 'discover' ? 'h-7' : 'h-0 group-hover:h-4'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setSpaceMode('discover')}
                    className={`flex h-10 w-10 items-center justify-center transition-all duration-150 active:scale-95 ${
                      spaceMode === 'discover'
                        ? 'rounded-2xl bg-[var(--accent-emerald)] text-white shadow-sm'
                        : 'rounded-full bg-surface text-[var(--accent-emerald)] shadow-2xs hover:rounded-2xl hover:bg-[var(--accent-emerald)] hover:text-white'
                    }`}
                    aria-label={translate(language, 'rooms.discover')}
                  >
                    <Compass className="h-4 w-4" />
                  </button>
                  <div className="pointer-events-none absolute left-[62px] z-40 hidden whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11.5px] font-semibold text-white shadow-xl group-hover:block">
                    {translate(language, 'rooms.discover')}
                  </div>
                </div>
              </div>
            </div>

            {/* Middle Context Column (Home: Friends & DMs | Discover: Categories | Room: Channels & Voice Lounge) */}
            <div className="flex min-w-0 flex-1 flex-col bg-surface/60">
              {spaceMode === 'discover' ? (
                <>
                  <div className="border-b border-subtle px-3 py-3">
                    <div className="flex items-center gap-2 font-display text-[14px] font-extrabold text-primary">
                      <Compass className="h-4 w-4 text-[var(--accent-emerald)]" />
                      <span>{translate(language, 'rooms.discover')}</span>
                    </div>
                  </div>

                  <div className="flex-1 space-y-1 p-2.5">
                    {(
                      [
                        {
                          id: 'all',
                          label: `${translate(language, 'rooms.allPublic')} (${allPublicRooms.length})`,
                          icon: Globe,
                        },
                        {
                          id: 'community',
                          label: `${translate(language, 'rooms.studentCreated')} (${allPublicRooms.filter((r) => !defaultPublicIds.has(r.id)).length})`,
                          icon: Sparkles,
                        },
                        {
                          id: 'joined',
                          label: `${translate(language, 'rooms.inMyRail')} (${publicRooms.length})`,
                          icon: Check,
                        },
                      ] as const
                    ).map((cat) => {
                      const Icon = cat.icon;
                      const active = discoverFilter === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setDiscoverFilter(cat.id)}
                          className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[12.5px] font-semibold transition-all duration-150 ${
                            active
                              ? 'bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]'
                              : 'text-secondary hover:bg-elevated hover:text-primary'
                          }`}
                        >
                          <Icon className="h-4 w-4 shrink-0" />
                          <span className="truncate">{cat.label}</span>
                        </button>
                      );
                    })}

                    <div className="pt-3">
                      <button
                        type="button"
                        onClick={() => {
                          setNewRoomPublic(true);
                          setCreateRoomOpen(true);
                        }}
                        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-[var(--accent-cobalt)]/50 bg-[var(--accent-cobalt-soft)]/50 py-2 text-[12px] font-semibold text-[var(--accent-cobalt)] transition-colors hover:bg-[var(--accent-cobalt-soft)]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>{translate(language, 'rooms.createPublic')}</span>
                      </button>
                    </div>
                  </div>
                </>
              ) : spaceMode === 'home' ? (
                <>
                  {/* Top Telegram-Style Instant Filter & New Chat */}
                  <div className="space-y-2 border-b border-subtle p-2.5">
                    <div className="flex items-center gap-1.5">
                      <div className="relative min-w-0 flex-1">
                        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
                        <input
                          value={dmSearchQuery}
                          onChange={(e) => setDmSearchQuery(e.target.value)}
                          placeholder={translate(language, 'rooms.findConversation')}
                          className="w-full rounded-lg border border-subtle bg-elevated/80 py-1.5 pl-8 pr-2 text-[12px] text-primary placeholder:text-muted focus:border-[var(--accent-cobalt)] focus:bg-surface focus:outline-none"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => setFinderOpen(true)}
                        title="Start new conversation"
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-subtle bg-surface text-secondary transition-colors hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center gap-1 rounded-lg bg-elevated/70 p-0.5 text-[11px] font-semibold">
                      <button
                        type="button"
                        onClick={() => setDmFolderTab('all')}
                        className={`flex-1 rounded-md py-1 transition-colors ${
                          dmFolderTab === 'all'
                            ? 'bg-surface text-primary shadow-2xs'
                            : 'text-secondary hover:text-primary'
                        }`}
                      >
                        All ({dmRooms.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setDmFolderTab('pinned')}
                        className={`flex-1 rounded-md py-1 transition-colors ${
                          dmFolderTab === 'pinned'
                            ? 'bg-surface text-primary shadow-2xs'
                            : 'text-secondary hover:text-primary'
                        }`}
                      >
                        Pinned ({dmRooms.filter((d) => pinnedDmIds.includes(d.id)).length})
                      </button>
                    </div>
                  </div>

                  <div className="flex-1 space-y-3 overflow-y-auto p-2">
                    {/* Friends Nav Item */}
                    <button
                      type="button"
                      onClick={() => setHomeView('friends')}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-[13px] font-semibold transition-all duration-150 ${
                        homeView === 'friends'
                          ? 'bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]'
                          : 'text-secondary hover:bg-elevated hover:text-primary'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Users className="h-4 w-4" />
                        <span>{translate(language, 'rooms.friends')}</span>
                      </span>
                      {(incomingFriendRequests.length + pendingRoomInvites.length) > 0 && (
                        <span className="rounded-full bg-[var(--accent-rose)] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                          {incomingFriendRequests.length + pendingRoomInvites.length}
                        </span>
                      )}
                    </button>

                    {/* Direct Messages Header */}
                    <div>
                      <div className="mb-1.5 flex items-center justify-between px-2.5">
                        <span className="text-[11.5px] font-bold text-primary">
                          {translate(language, 'rooms.directMessages')}
                        </span>
                        <button
                          type="button"
                          onClick={() => setFinderOpen(true)}
                          title={translate(language, 'rooms.findConversation')}
                          className="rounded p-0.5 text-secondary transition-colors hover:bg-elevated hover:text-primary"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {(() => {
                        const q = dmSearchQuery.trim().toLowerCase();
                        const visibleDms = dmRooms
                          .filter((dm) => {
                            if (dmFolderTab === 'pinned' && !pinnedDmIds.includes(dm.id))
                              return false;
                            if (!q) return true;
                            const other = getDmOther(dm);
                            return (
                              other.name.toLowerCase().includes(q) ||
                              other.handle.toLowerCase().includes(q) ||
                              (dm.lastMessageText || '').toLowerCase().includes(q)
                            );
                          })
                          .sort((a, b) => {
                            const ap = pinnedDmIds.includes(a.id) ? 0 : 1;
                            const bp = pinnedDmIds.includes(b.id) ? 0 : 1;
                            return ap - bp;
                          });

                        if (visibleDms.length === 0) {
                          return (
                            <p className="rounded-xl border border-dashed border-subtle bg-canvas/70 px-3 py-3 text-center text-[11.5px] text-muted">
                              {dmFolderTab === 'pinned'
                                ? 'No pinned chats yet. Hover a DM to pin it.'
                                : translate(language, 'rooms.noMessagesYet')}
                            </p>
                          );
                        }

                        return (
                          <div className="space-y-0.5">
                            {visibleDms.map((dm) => {
                              const other = getDmOther(dm);
                              const selected =
                                homeView === 'dm' && activeConversation?.id === dm.id;
                              const isPinned = pinnedDmIds.includes(dm.id);
                              const hasCall = Boolean(
                                dm.activeCall && dm.activeCall.participantUids.length > 0
                              );
                              return (
                                <div
                                  key={dm.id}
                                  className={`group flex items-center justify-between gap-1.5 rounded-xl px-2 py-1.5 transition-all duration-150 ${
                                    selected
                                      ? 'bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]'
                                      : 'text-secondary hover:bg-elevated hover:text-primary'
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActiveChatId(dm.id);
                                      setHomeView('dm');
                                      setReplyTarget(null);
                                      setMobileRoomsNavOpen(false);
                                    }}
                                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                                  >
                                    <AvatarWithPresence
                                      name={other.name}
                                      avatarUrl={other.avatarUrl}
                                      status={other.status}
                                      size="sm"
                                    />
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-center justify-between gap-1">
                                        <span
                                          data-no-translate="true"
                                          className="truncate text-[12.5px] font-semibold text-primary"
                                        >
                                          {other.name}
                                        </span>
                                        {Boolean(dm.lastMessageAt) && (
                                          <span className="shrink-0 font-mono text-[9.5px] text-muted">
                                            {formatShortTime(dm.lastMessageAt, locale)}
                                          </span>
                                        )}
                                      </div>
                                      <div className="truncate text-[10.5px] text-muted">
                                        {dm.lastMessageText ||
                                          other.activityText ||
                                          STATUS_META[other.status].label}
                                      </div>
                                    </div>
                                  </button>

                                  <div className="flex shrink-0 items-center gap-0.5">
                                    {hasCall && (
                                      <Volume2 className="h-3.5 w-3.5 text-emerald-500" />
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => togglePinDm(dm.id)}
                                      title={isPinned ? 'Unpin chat' : 'Pin chat to top'}
                                      className={`rounded p-0.5 transition-opacity hover:text-[var(--accent-cobalt)] ${
                                        isPinned
                                          ? 'text-[var(--accent-cobalt)] opacity-100'
                                          : 'text-muted opacity-0 group-hover:opacity-100'
                                      }`}
                                    >
                                      <Pin className="h-3 w-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setHiddenDmIds((prev) => [...prev, dm.id])
                                      }
                                      title="Close conversation"
                                      className="rounded p-0.5 text-muted opacity-0 transition-opacity hover:text-primary group-hover:opacity-100"
                                    >
                                      <X className="h-3 w-3" />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                </>
              ) : activeConversation ? (
                <>
                  {/* Room Sidebar Header */}
                  <div className="flex items-center justify-between gap-2 border-b border-subtle px-3 py-2.5">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        {activeConversation.isPublic ? (
                          <Globe className="h-3.5 w-3.5 shrink-0 text-[var(--accent-cobalt)]" />
                        ) : (
                          <Lock className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                        )}
                        <span className="truncate font-display text-[13.5px] font-bold text-primary">
                          {activeConversation.name}
                        </span>
                      </div>
                      <div className="text-[10.5px] text-muted">
                        {activeConversation.isPublic
                          ? translate(language, 'rooms.publicRoom')
                          : translate(language, 'rooms.privateGroup')}
                      </div>
                    </div>
                    {!activeConversation.isPublic && (
                      <button
                        type="button"
                        onClick={() => setInviteModalOpen(true)}
                        title={translate(language, 'call.invite')}
                        className="rounded-lg p-1 text-secondary hover:bg-elevated hover:text-[var(--accent-cobalt)]"
                      >
                        <UserPlus className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  {/* Channels & Voice Lounge */}
                  <div className="flex-1 space-y-4 overflow-y-auto p-2.5">
                    <div>
                      <div className="mb-1 flex items-center justify-between px-2">
                        <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-muted">
                          {translate(language, 'rooms.textChannels')}
                        </span>
                        <button
                          type="button"
                          onClick={() => setAddingChannel((v) => !v)}
                          title={translate(language, 'rooms.addChannel')}
                          className="rounded p-0.5 text-muted transition-colors hover:bg-elevated hover:text-[var(--accent-cobalt)]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {addingChannel && (
                        <form onSubmit={(e) => void handleAddChannel(e)} className="mb-1.5 flex items-center gap-1 px-1">
                          <input
                            autoFocus
                            value={newChannelDraft}
                            onChange={(e) => setNewChannelDraft(e.target.value)}
                            placeholder="channel-name"
                            className="min-w-0 flex-1 rounded-lg border border-[var(--accent-cobalt)] bg-surface px-2 py-1 text-[12px] text-primary placeholder:text-muted focus:outline-none"
                          />
                          <button
                            type="submit"
                            className="rounded-lg bg-[var(--accent-cobalt)] px-2 py-1 text-[11px] font-semibold text-white"
                          >
                            {translate(language, 'common.add')}
                          </button>
                        </form>
                      )}

                      {activeRoomChannels.length === 0 ? (
                        <button
                          type="button"
                          onClick={() => setAddingChannel(true)}
                          className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-subtle bg-canvas/60 px-2.5 py-2 text-[11.5px] font-semibold text-muted transition-colors hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>{translate(language, 'rooms.addChannel')}</span>
                        </button>
                      ) : (
                        <div className="space-y-0.5">
                          {activeRoomChannels.map((ch) => {
                            const selected = activeChannel === ch;
                            return (
                              <div
                                key={ch}
                                className={`group flex items-center justify-between rounded-lg pr-1 transition-all duration-150 ${
                                  selected
                                    ? 'bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]'
                                    : 'text-secondary hover:bg-elevated hover:text-primary'
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => setActiveChannel(ch)}
                                  className="flex min-w-0 flex-1 items-center gap-2 px-2.5 py-1.5 text-left text-[12.5px] font-semibold"
                                >
                                  <Hash className="h-3.5 w-3.5 shrink-0 opacity-75" />
                                  <span className="truncate">{ch}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleRemoveChannel(ch)}
                                  title={`Remove #${ch}`}
                                  className="rounded p-1 text-muted opacity-0 transition-opacity hover:text-[var(--accent-rose)] group-hover:opacity-100"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div>
                      <div className="mb-1 px-2 font-mono text-[10px] font-bold uppercase tracking-wider text-muted">
                        {translate(language, 'rooms.voiceCall')}
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleStartOrJoinCall(activeConversation, false)}
                        className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[12.5px] font-semibold transition-all duration-150 ${
                          callRoomId === activeConversation.id
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'text-secondary hover:bg-elevated hover:text-primary'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <Volume2 className="h-4 w-4 shrink-0 text-emerald-500" />
                          <span>{translate(language, 'rooms.studyLounge')}</span>
                        </span>
                        {activeConversation.activeCall &&
                          activeConversation.activeCall.participantUids.length > 0 && (
                            <span className="rounded-full bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-600 dark:text-emerald-300">
                              {activeConversation.activeCall.participantUids.length}
                            </span>
                          )}
                      </button>

                      {/* Connected Voice Peers preview */}
                      {callRoomId === activeConversation.id && callPeers.length > 0 && (
                        <div className="mt-1 space-y-1 pl-5">
                          {callPeers.map((p) => (
                            <div
                              key={p.uid}
                              className="flex items-center justify-between gap-1.5 rounded-md px-2 py-1 text-[11.5px] text-primary"
                            >
                              <span className="flex min-w-0 items-center gap-1.5">
                                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                                <span className="truncate font-medium">{p.name}</span>
                              </span>
                              {p.micMuted && <MicOff className="h-3 w-3 text-rose-400" />}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Room Members */}
                    <div>
                      <div className="mb-1 px-2 font-mono text-[10px] font-bold uppercase tracking-wider text-muted">
                        {translate(language, 'rooms.members')} ({activeConversation.participantsMeta.length})
                      </div>
                      <div className="space-y-0.5">
                        {activeConversation.participantsMeta.slice(0, 15).map((m) => {
                          const pres = presenceMap[m.uid];
                          const status = resolveEffectivePresenceStatus(pres);
                          return (
                            <button
                              key={m.uid}
                              type="button"
                              onClick={() => openPublicProfile(m.handle)}
                              className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left transition-colors hover:bg-elevated"
                            >
                              <AvatarWithPresence
                                name={pres?.name || m.name}
                                avatarUrl={pres?.avatarUrl ?? m.avatarUrl}
                                status={status}
                                size="sm"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="truncate text-[12px] font-semibold text-primary">
                                  {pres?.name || m.name}
                                </div>
                                <div className="truncate text-[10px] text-muted">@{m.handle}</div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {!defaultPublicIds.has(activeConversation.id) && (
                      <div className="space-y-1.5 pt-2">
                        {activeConversation.createdBy === authUid ? (
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteChatOrRoom(activeConversation.id);
                              setSpaceMode('home');
                              setHomeView('friends');
                              setSelectedRoomId(null);
                              pushToast({ title: 'Room deleted', tone: 'info' });
                            }}
                            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-rose-500/25 py-1.5 text-[11.5px] font-semibold text-[var(--accent-rose)] hover:bg-[var(--accent-rose-soft)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>{translate(language, 'rooms.deleteRoom')}</span>
                          </button>
                        ) : authUid && activeConversation.participantUids.includes(authUid) ? (
                          <button
                            type="button"
                            onClick={async () => {
                              await leaveStudyRoom(activeConversation, authUid);
                              setSpaceMode('discover');
                              setSelectedRoomId(null);
                              pushToast({
                                title: `Left "${activeConversation.name}"`,
                                tone: 'info',
                              });
                            }}
                            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-subtle bg-canvas py-1.5 text-[11.5px] font-semibold text-secondary hover:border-rose-400 hover:text-[var(--accent-rose)]"
                          >
                            <LogOut className="h-3.5 w-3.5" />
                            <span>{translate(language, 'rooms.leaveRoom')}</span>
                          </button>
                        ) : null}
                      </div>
                    )}
                  </div>
                </>
              ) : null}
            </div>
          </div>

          {/* Active Call Mini-Bar (when user switched tabs/channels while staying connected!) */}
          {activeCallRoom && (!isCallInCurrentConversation || callStageMinimized) && (
            <div className="flex items-center justify-between gap-2 border-t border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[11.5px]">
              <button
                type="button"
                onClick={() => {
                  if (activeCallRoom.type === 'dm') {
                    setSpaceMode('home');
                    setHomeView('dm');
                    setActiveChatId(activeCallRoom.id);
                  } else {
                    setSpaceMode('room');
                    setSelectedRoomId(activeCallRoom.id);
                  }
                  setCallStageMinimized(false);
                }}
                className="min-w-0 flex-1 text-left"
              >
                <div className="flex items-center gap-1.5 font-bold text-emerald-700 dark:text-emerald-300">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                  <span>{translate(language, 'rooms.voiceConnected')}</span>
                </div>
                <div className="truncate text-[10.5px] text-secondary">
                  {activeCallRoom.type === 'dm'
                    ? getDmOther(activeCallRoom).name
                    : `${activeCallRoom.name} · Study Lounge`}
                </div>
              </button>
              <button
                type="button"
                onClick={() => void handleEndCall()}
                title="Disconnect call"
                className="rounded-lg bg-rose-500/15 p-1.5 text-rose-600 hover:bg-rose-500 hover:text-white"
              >
                <Phone className="h-3.5 w-3.5 rotate-[135deg]" />
              </button>
            </div>
          )}

          {/* Pinned Bottom User Control Dock (Avatar + Status + Mute + Deafen + Settings — Matching Images 1-4!) */}
          <div className="relative flex items-center justify-between gap-2 border-t border-subtle bg-surface px-2.5 py-2">
            <button
              type="button"
              onClick={() => setStatusMenuOpen((o) => !o)}
              className="flex min-w-0 flex-1 items-center gap-2 rounded-xl px-1.5 py-1 text-left transition-colors hover:bg-elevated"
              title="Change Online Status"
            >
              <AvatarWithPresence
                name={userProfile?.name || 'Student'}
                avatarUrl={userProfile?.avatarUrl}
                status={myPresenceStatus}
                size="sm"
              />
              <div className="min-w-0">
                <div className="truncate text-[12.5px] font-bold leading-tight text-primary">
                  {userProfile?.name || 'Student'}
                </div>
                <div className="truncate text-[10.5px] leading-tight text-muted">
                  {translate(
                    language,
                    myPresenceStatus === 'online'
                      ? 'rooms.statusOnline'
                      : myPresenceStatus === 'idle'
                        ? 'rooms.statusIdle'
                        : myPresenceStatus === 'dnd'
                          ? 'rooms.statusDnd'
                          : 'rooms.statusOffline'
                  )}
                </div>
              </div>
            </button>

            {statusMenuOpen && (
              <div className="axiom-panel absolute bottom-14 left-2 z-40 w-48 space-y-0.5 p-1.5">
                {(['online', 'idle', 'dnd', 'offline'] as UserPresenceStatus[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => {
                      setMyPresenceStatus(st);
                      setStatusMenuOpen(false);
                    }}
                    className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[12px] font-semibold transition-colors ${
                      myPresenceStatus === st
                        ? 'bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]'
                        : 'text-primary hover:bg-elevated'
                    }`}
                  >
                    <span className={`h-2.5 w-2.5 rounded-full ${STATUS_META[st].dotClass}`} />
                    <span>
                      {translate(
                        language,
                        st === 'online'
                          ? 'rooms.statusOnline'
                          : st === 'idle'
                            ? 'rooms.statusIdle'
                            : st === 'dnd'
                              ? 'rooms.statusDnd'
                              : 'rooms.statusOffline'
                      )}
                    </span>
                  </button>
                ))}
              </div>
            )}

            <div className="flex shrink-0 items-center gap-0.5">
              {/* Mute Mic with dark hover tooltip */}
              <div className="group relative">
                <button
                  type="button"
                  onClick={() => void handleToggleMic()}
                  className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                    micMuted
                      ? 'bg-[var(--accent-rose-soft)] text-[var(--accent-rose)]'
                      : 'text-secondary hover:bg-elevated hover:text-primary'
                  }`}
                  aria-label={micMuted ? 'Unmute' : 'Mute'}
                >
                  {micMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                </button>
                <div className="pointer-events-none absolute -top-9 left-1/2 z-40 hidden -translate-x-1/2 whitespace-nowrap rounded-lg bg-slate-900 px-2 py-1 text-[11px] font-semibold text-white shadow-lg group-hover:block">
                  {micMuted ? 'Unmute' : 'Mute'}
                </div>
              </div>

              {/* Deafen Headphones with dark hover tooltip */}
              <div className="group relative">
                <button
                  type="button"
                  onClick={() => void handleToggleDeafen()}
                  className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                    deafened
                      ? 'bg-[var(--accent-rose-soft)] text-[var(--accent-rose)]'
                      : 'text-secondary hover:bg-elevated hover:text-primary'
                  }`}
                  aria-label={deafened ? 'Undeafen' : 'Deafen'}
                >
                  {deafened ? (
                    <HeadphoneOff className="h-4 w-4" />
                  ) : (
                    <Headphones className="h-4 w-4" />
                  )}
                </button>
                <div className="pointer-events-none absolute -top-9 left-1/2 z-40 hidden -translate-x-1/2 whitespace-nowrap rounded-lg bg-slate-900 px-2 py-1 text-[11px] font-semibold text-white shadow-lg group-hover:block">
                  {deafened ? 'Undeafen' : 'Deafen'}
                </div>
              </div>

              {/* Settings Gear */}
              <div className="group relative">
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-secondary transition-colors hover:bg-elevated hover:text-primary"
                  aria-label="User Settings"
                >
                  <Settings className="h-4 w-4" />
                </button>
                <div className="pointer-events-none absolute -top-9 right-0 z-40 hidden whitespace-nowrap rounded-lg bg-slate-900 px-2 py-1 text-[11px] font-semibold text-white shadow-lg group-hover:block">
                  Settings
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ================================================================
            RIGHT MAIN CONTENT AREA (Discover | Friends Dashboard | Chat + Call)
           ================================================================ */}
        {spaceMode === 'discover' ? (
          <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-surface">
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-subtle px-5 py-3.5">
              <div>
                <h2 className="flex items-center gap-2 font-display text-[17px] font-extrabold text-primary">
                  <Compass className="h-4 w-4 text-[var(--accent-emerald)]" />
                  <span>Discover Public Rooms</span>
                </h2>
                <p className="text-[12px] text-secondary">
                  Search public rooms created by students and join the ones you want in your sidebar.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleSidebarCollapsed()}
                  title={sidebarCollapsed ? 'Show akademiai sidebar' : 'Hide akademiai sidebar'}
                  className="hidden h-8 w-8 items-center justify-center rounded-xl border border-subtle bg-canvas text-secondary transition-colors hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)] lg:flex"
                >
                  {sidebarCollapsed ? (
                    <PanelLeftOpen className="h-4 w-4" />
                  ) : (
                    <PanelLeftClose className="h-4 w-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => toggleRoomsFullScreen()}
                  title={roomsFullScreen ? 'Exit Full Screen [Esc]' : 'Full Screen'}
                  className="flex items-center gap-1.5 rounded-xl border border-subtle bg-canvas px-2.5 py-1.5 text-[12px] font-semibold text-primary transition-colors hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)]"
                >
                  {roomsFullScreen ? (
                    <Minimize2 className="h-3.5 w-3.5" />
                  ) : (
                    <Maximize2 className="h-3.5 w-3.5" />
                  )}
                  <span className="hidden sm:inline">
                    {roomsFullScreen ? 'Exit Full Screen' : 'Full Screen'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNewRoomPublic(true);
                    setCreateRoomOpen(true);
                  }}
                  className="flex items-center gap-1.5 rounded-xl bg-[var(--accent-cobalt)] px-3.5 py-2 text-[12.5px] font-semibold text-white shadow-xs hover:opacity-95"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Create Public Room</span>
                </button>
              </div>
            </header>

            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              {/* Prominent Search Box */}
              <div className="relative max-w-xl">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <input
                  autoFocus
                  value={discoverQuery}
                  onChange={(e) => setDiscoverQuery(e.target.value)}
                  placeholder="Search public rooms by name, subject, code, or topic..."
                  className="w-full rounded-xl border border-subtle bg-canvas py-2.5 pl-10 pr-4 text-[13px] text-primary placeholder:text-muted focus:border-[var(--accent-cobalt)] focus:bg-surface focus:outline-none"
                />
              </div>

              {filteredDiscoverRooms.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-subtle bg-canvas p-12 text-center">
                  <Compass className="mx-auto h-8 w-8 text-muted" />
                  <div className="mt-2 font-display text-[15px] font-bold text-primary">
                    No public rooms match &ldquo;{discoverQuery}&rdquo;
                  </div>
                  <p className="mt-1 text-[12.5px] text-secondary">
                    Try another keyword or create your own Public Room for classmates to discover!
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
                  {filteredDiscoverRooms.map((room) => {
                    const isDefault = defaultPublicIds.has(room.id);
                    const isJoined =
                      isDefault ||
                      (authUid
                        ? room.participantUids.includes(authUid) || room.createdBy === authUid
                        : false);
                    const palette =
                      ROOM_COLOR_STYLES[room.roomColor || 'cobalt'] ?? ROOM_COLOR_STYLES.cobalt;
                    const hasCall = Boolean(
                      room.activeCall && room.activeCall.participantUids.length > 0
                    );
                    const busy = joiningRoomId === room.id;

                    return (
                      <div
                        key={room.id}
                        className="flex flex-col justify-between rounded-2xl border border-subtle bg-canvas p-4 transition-all duration-150 hover:-translate-y-0.5 hover:border-[var(--accent-cobalt)]/55 hover:shadow-md"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2.5">
                            <div className="flex min-w-0 items-center gap-3">
                              <div
                                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl font-display text-[14px] font-extrabold ${palette.idle}`}
                              >
                                {room.roomCode || room.name.slice(0, 2).toUpperCase()}
                              </div>
                              <div className="min-w-0">
                                <div className="truncate font-display text-[14.5px] font-bold text-primary">
                                  {room.name}
                                </div>
                                <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted">
                                  <span>{isDefault ? 'Core Subject' : 'Public Room'}</span>
                                  <span>·</span>
                                  <span>{room.participantUids.length} member{room.participantUids.length === 1 ? '' : 's'}</span>
                                </div>
                              </div>
                            </div>

                            {hasCall && (
                              <span className="flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10.5px] font-bold text-emerald-700 dark:text-emerald-300">
                                <Volume2 className="h-3 w-3" />
                                Live
                              </span>
                            )}
                          </div>

                          <p className="mt-3 line-clamp-2 min-h-[34px] text-[12px] leading-relaxed text-secondary">
                            {room.topic || 'Open study room for sharing ideas, questions, and live calls.'}
                          </p>
                        </div>

                        <div className="mt-4 flex items-center gap-2 border-t border-subtle pt-3">
                          {isJoined ? (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleOpenRoom(room)}
                                className="flex-1 rounded-xl bg-[var(--accent-cobalt-soft)] py-1.5 text-[12px] font-semibold text-[var(--accent-cobalt)] transition-colors hover:bg-[var(--accent-cobalt)] hover:text-white"
                              >
                                Open Room
                              </button>
                              {!isDefault && room.createdBy !== authUid && authUid && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await leaveStudyRoom(room, authUid);
                                    pushToast({ title: `Left "${room.name}"`, tone: 'info' });
                                  }}
                                  className="rounded-xl border border-subtle bg-surface px-3 py-1.5 text-[12px] font-semibold text-secondary hover:border-rose-400 hover:text-[var(--accent-rose)]"
                                >
                                  Leave
                                </button>
                              )}
                            </>
                          ) : (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={async () => {
                                if (!userProfile) return;
                                setJoiningRoomId(room.id);
                                try {
                                  await joinPublicOrAddMember(room, userProfile);
                                  setSpaceMode('room');
                                  setSelectedRoomId(room.id);
                                  setActiveChatId(room.id);
                                  pushToast({
                                    title: `Joined "${room.name}"`,
                                    detail: 'Added to your Public Rooms sidebar.',
                                    tone: 'success',
                                  });
                                } finally {
                                  setJoiningRoomId(null);
                                }
                              }}
                              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-cobalt)] py-1.5 text-[12px] font-semibold text-white hover:opacity-95 disabled:opacity-50"
                            >
                              {busy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Plus className="h-3.5 w-3.5" />
                              )}
                              <span>Join Room</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : spaceMode === 'home' && homeView === 'friends' ? (
          <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-surface">
            {/* Friends Top Navbar (Matching Images 3 & 4!) */}
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-subtle px-5 py-3">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2 font-display text-[15px] font-extrabold text-primary">
                  <Users className="h-4 w-4 text-[var(--accent-cobalt)]" />
                  <span>{translate(language, 'rooms.friends')}</span>
                </div>
                <span className="h-5 w-px bg-[var(--border-subtle)]" />

                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'online', label: translate(language, 'rooms.online') },
                      { id: 'all', label: translate(language, 'rooms.all') },
                      {
                        id: 'pending',
                        label: translate(language, 'rooms.pending'),
                        count:
                          incomingFriendRequests.length +
                          outgoingFriendRequests.length +
                          pendingRoomInvites.length,
                      },
                    ] as const
                  ).map((t) => {
                    const active = friendsTab === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setFriendsTab(t.id)}
                        className={`flex items-center gap-1.5 rounded-lg px-3 py-1 text-[12.5px] font-semibold transition-all duration-150 active:scale-[0.98] ${
                          active
                            ? 'bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)] shadow-2xs'
                            : 'text-secondary hover:bg-[var(--accent-cobalt-soft)]/55 hover:text-[var(--accent-cobalt)]'
                        }`}
                      >
                        <span>{t.label}</span>
                        {'count' in t && t.count > 0 && (
                          <span className="rounded-full bg-[var(--accent-rose)] px-1.5 py-0.2 font-mono text-[10px] font-bold text-white">
                            {t.count}
                          </span>
                        )}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => setFriendsTab('add')}
                    className={`ml-1 rounded-lg px-3.5 py-1 text-[12.5px] font-semibold transition-all duration-150 active:scale-[0.98] ${
                      friendsTab === 'add'
                        ? 'bg-[var(--accent-emerald)] text-white shadow-xs'
                        : 'bg-[var(--accent-cobalt)] text-white shadow-xs hover:opacity-92'
                    }`}
                  >
                    {translate(language, 'rooms.addFriend')}
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => toggleSidebarCollapsed()}
                  title={sidebarCollapsed ? 'Show akademiai sidebar' : 'Hide akademiai sidebar'}
                  className="hidden h-8 w-8 items-center justify-center rounded-lg border border-subtle bg-canvas text-secondary transition-colors hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)] lg:flex"
                >
                  {sidebarCollapsed ? (
                    <PanelLeftOpen className="h-4 w-4" />
                  ) : (
                    <PanelLeftClose className="h-4 w-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => toggleRoomsFullScreen()}
                  title={
                    roomsFullScreen
                      ? `${translate(language, 'rooms.exitFullScreen')} [Esc]`
                      : translate(language, 'rooms.fullScreen')
                  }
                  className="flex items-center gap-1.5 rounded-lg border border-subtle bg-canvas px-2.5 py-1.5 text-[12px] font-semibold text-primary transition-colors hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)]"
                >
                  {roomsFullScreen ? (
                    <Minimize2 className="h-3.5 w-3.5" />
                  ) : (
                    <Maximize2 className="h-3.5 w-3.5" />
                  )}
                  <span className="hidden sm:inline">
                    {roomsFullScreen
                      ? translate(language, 'rooms.exitFullScreen')
                      : translate(language, 'rooms.fullScreen')}
                  </span>
                </button>
              </div>
            </header>

            {/* Pending Room Invitations Banner (friends must explicitly Accept before joining!) */}
            {pendingRoomInvites.length > 0 && (
              <div className="border-b border-amber-500/30 bg-amber-500/10 px-5 py-3">
                <div className="mb-2 flex items-center gap-2 text-[12px] font-bold text-amber-800 dark:text-amber-200">
                  <Mail className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    Pending Room Invitation{pendingRoomInvites.length === 1 ? '' : 's'} (
                    {pendingRoomInvites.length})
                  </span>
                </div>
                <div className="space-y-2">
                  {pendingRoomInvites.map((inv) => {
                    const creator = inv.participantsMeta.find((m) => m.uid === inv.createdBy);
                    const busy = respondingRoomInviteId === inv.id;
                    return (
                      <div
                        key={inv.id}
                        className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-subtle bg-surface px-3.5 py-2 shadow-2xs"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[13px] font-bold text-primary">
                            {inv.name}{' '}
                            <span className="font-normal text-secondary">
                              · {inv.isPublic ? 'Public Room' : 'Private Study Group'}
                            </span>
                          </div>
                          <div className="text-[11.5px] text-muted">
                            Invited by{' '}
                            <strong className="text-primary">
                              {creator ? `${creator.name} (@${creator.handle})` : 'a classmate'}
                            </strong>
                            {inv.topic ? ` — ${inv.topic}` : ''}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDeclineRoomInvite(inv)}
                            className="rounded-lg border border-subtle bg-canvas px-2.5 py-1 text-[11.5px] font-semibold text-secondary transition-colors hover:border-rose-400 hover:text-[var(--accent-rose)] disabled:opacity-50"
                          >
                            Decline
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleAcceptRoomInvite(inv)}
                            className="flex items-center gap-1 rounded-lg bg-[var(--accent-cobalt)] px-3 py-1 text-[11.5px] font-semibold text-white hover:opacity-95 disabled:opacity-50"
                          >
                            {busy ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Check className="h-3 w-3" />
                            )}
                            <span>Accept &amp; Join</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Friends Split Body + Right Active Now Panel */}
            <div className="flex min-h-0 flex-1">
              <div className="flex min-w-0 flex-1 flex-col overflow-y-auto p-5">
                {friendsTab === 'add' ? (
                  <div className="space-y-4">
                    <div>
                      <h2 className="font-display text-[16px] font-bold text-primary">
                        Add Friend
                      </h2>
                      <p className="mt-0.5 text-[12.5px] text-secondary">
                        Find registered classmates by name, @handle, or school to send a friend request.
                      </p>
                    </div>

                    <div className="relative">
                      <input
                        autoFocus
                        value={directoryQuery}
                        onChange={(e) => setDirectoryQuery(e.target.value)}
                        placeholder="Search classmates by name, @handle, or school..."
                        className="w-full rounded-xl border border-subtle bg-canvas py-2.5 pl-4 pr-10 text-[13px] text-primary placeholder:text-muted focus:border-[var(--accent-cobalt)] focus:outline-none"
                      />
                      <Search className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                    </div>

                    <div className="space-y-1.5">
                      {loadingDirectory ? (
                        <div className="flex items-center justify-center gap-2 py-10 text-[12.5px] text-muted">
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Searching classmates…</span>
                        </div>
                      ) : directoryUsers.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-subtle bg-canvas p-8 text-center text-[13px] text-muted">
                          No classmates found matching “{directoryQuery}”.
                        </div>
                      ) : (
                        directoryUsers.map((student) => {
                          const existing = friendshipByOtherUid.get(student.uid);
                          const pres = presenceMap[student.uid];
                          const status = resolveEffectivePresenceStatus(pres);
                          return (
                            <div
                              key={student.uid}
                              className="flex items-center justify-between gap-3 rounded-xl border border-subtle bg-canvas px-3.5 py-2.5 transition-colors hover:border-strong"
                            >
                              <div className="flex min-w-0 items-center gap-3">
                                <AvatarWithPresence
                                  name={student.name}
                                  avatarUrl={student.avatarUrl}
                                  status={status}
                                />
                                <div className="min-w-0">
                                  <div className="truncate text-[13.5px] font-bold text-primary">
                                    {student.name}
                                  </div>
                                  <div className="truncate text-[11.5px] text-muted">
                                    @{student.handle}
                                    {student.school ? ` · ${student.school}` : ''}
                                  </div>
                                </div>
                              </div>

                              <div className="flex shrink-0 items-center gap-1.5">
                                {!existing ? (
                                  <button
                                    type="button"
                                    disabled={friendActionUid === student.uid}
                                    onClick={() => void handleSendFriendRequest(student)}
                                    className="flex items-center gap-1.5 rounded-lg bg-[var(--accent-cobalt)] px-3 py-1.5 text-[12px] font-semibold text-white hover:opacity-95 disabled:opacity-50"
                                  >
                                    {friendActionUid === student.uid ? (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                      <UserPlus className="h-3.5 w-3.5" />
                                    )}
                                    <span>Add Friend</span>
                                  </button>
                                ) : existing.status === 'accepted' ? (
                                  <button
                                    type="button"
                                    onClick={() => void handleStartDmWithUser(student)}
                                    className="flex items-center gap-1.5 rounded-lg border border-subtle bg-surface px-3 py-1.5 text-[12px] font-semibold text-primary hover:border-[var(--accent-cobalt)]"
                                  >
                                    <MessageSquare className="h-3.5 w-3.5 text-[var(--accent-cobalt)]" />
                                    <span>Message</span>
                                  </button>
                                ) : existing.recipientUid === authUid ? (
                                  <button
                                    type="button"
                                    onClick={() => void handleAcceptFriend(existing.id, student.name)}
                                    className="flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-[12px] font-semibold text-white"
                                  >
                                    <UserCheck className="h-3.5 w-3.5" />
                                    <span>Accept</span>
                                  </button>
                                ) : (
                                  <span className="rounded-full bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                                    Request Sent
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                ) : friendsTab === 'pending' ? (
                  <div className="space-y-4">
                    <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-muted">
                      Pending — {incomingFriendRequests.length + outgoingFriendRequests.length}
                    </div>

                    {incomingFriendRequests.length === 0 && outgoingFriendRequests.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-subtle bg-canvas p-10 text-center text-[13px] text-muted">
                        No pending friend requests right now.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {incomingFriendRequests.map((req) => {
                          const sender = req.participantsMeta.find((m) => m.uid === req.requesterUid);
                          return (
                            <div
                              key={req.id}
                              className="flex items-center justify-between gap-3 rounded-xl border border-subtle bg-canvas px-3.5 py-2.5"
                            >
                              <div className="flex min-w-0 items-center gap-3">
                                <AvatarWithPresence
                                  name={sender?.name || 'Student'}
                                  avatarUrl={sender?.avatarUrl}
                                />
                                <div className="min-w-0">
                                  <div className="truncate text-[13.5px] font-bold text-primary">
                                    {sender?.name || 'Classmate'}
                                  </div>
                                  <div className="text-[11.5px] text-muted">
                                    Incoming Friend Request · @{sender?.handle}
                                  </div>
                                </div>
                              </div>
                              <div className="flex shrink-0 items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={friendActionUid === req.id}
                                  onClick={() =>
                                    void handleAcceptFriend(req.id, sender?.name || 'friend')
                                  }
                                  title="Accept"
                                  className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 transition-colors hover:bg-emerald-500 hover:text-white"
                                >
                                  <Check className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  disabled={friendActionUid === req.id}
                                  onClick={() =>
                                    void handleDeclineOrRemoveFriend(req.id, 'Declined friend request')
                                  }
                                  title="Decline"
                                  className="flex h-8 w-8 items-center justify-center rounded-full bg-rose-500/15 text-rose-500 transition-colors hover:bg-rose-500 hover:text-white"
                                >
                                  <X className="h-4 w-4" />
                                </button>
                              </div>
                            </div>
                          );
                        })}

                        {outgoingFriendRequests.map((req) => {
                          const target = req.participantsMeta.find((m) => m.uid === req.recipientUid);
                          return (
                            <div
                              key={req.id}
                              className="flex items-center justify-between gap-3 rounded-xl border border-subtle bg-canvas px-3.5 py-2.5"
                            >
                              <div className="flex min-w-0 items-center gap-3">
                                <AvatarWithPresence
                                  name={target?.name || 'Student'}
                                  avatarUrl={target?.avatarUrl}
                                />
                                <div className="min-w-0">
                                  <div className="truncate text-[13.5px] font-bold text-primary">
                                    {target?.name || 'Classmate'}
                                  </div>
                                  <div className="text-[11.5px] text-muted">
                                    Outgoing Friend Request · @{target?.handle}
                                  </div>
                                </div>
                              </div>
                              <button
                                type="button"
                                disabled={friendActionUid === req.id}
                                onClick={() =>
                                  void handleDeclineOrRemoveFriend(req.id, 'Canceled friend request')
                                }
                                title="Cancel Request"
                                className="flex h-8 w-8 items-center justify-center rounded-full bg-elevated text-secondary transition-colors hover:bg-rose-500 hover:text-white"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Search Input (Matching Images 3 & 4!) */}
                    <div className="relative">
                      <input
                        value={friendsSearch}
                        onChange={(e) => setFriendsSearch(e.target.value)}
                        placeholder="Search"
                        className="w-full rounded-xl border border-subtle bg-elevated/70 py-2 pl-4 pr-10 text-[13px] text-primary placeholder:text-muted focus:border-[var(--accent-cobalt)] focus:bg-surface focus:outline-none"
                      />
                      <Search className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                    </div>

                    <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-muted">
                      {friendsTab === 'online' ? 'ONLINE' : 'ALL FRIENDS'} — {displayedFriends.length}
                    </div>

                    {displayedFriends.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-subtle bg-canvas p-10 text-center">
                        <Users className="mx-auto h-8 w-8 text-muted" />
                        <div className="mt-2 font-display text-[15px] font-bold text-primary">
                          {friendsTab === 'online'
                            ? 'No friends online right now'
                            : 'Your Friends list is empty'}
                        </div>
                        <p className="mt-1 text-[12.5px] text-secondary">
                          Click <strong>Add Friend</strong> above to connect with classmates and start study calls together.
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-[var(--border-subtle)] border-t border-subtle">
                        {displayedFriends.map((friend) => (
                          <div
                            key={friend.uid}
                            className="group relative flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-[var(--accent-cobalt-soft)]/45"
                          >
                            <button
                              type="button"
                              onClick={() => void handleStartDmWithUser(friend)}
                              className="flex min-w-0 flex-1 items-center gap-3 text-left"
                            >
                              <AvatarWithPresence
                                name={friend.name}
                                avatarUrl={friend.avatarUrl}
                                status={friend.status}
                              />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="truncate text-[13.5px] font-bold text-primary">
                                    {friend.name}
                                  </span>
                                  <span className="truncate text-[11.5px] text-muted opacity-0 transition-opacity group-hover:opacity-100">
                                    @{friend.handle}
                                  </span>
                                </div>
                                <div className="truncate text-[12px] text-secondary">
                                  {friend.activityText || STATUS_META[friend.status].label}
                                </div>
                              </div>
                            </button>

                            <div className="flex shrink-0 items-center gap-2">
                              {/* Circular Message Button with dark hover tooltip (Matching Image 4!) */}
                              <div className="group/btn relative">
                                <button
                                  type="button"
                                  onClick={() => void handleStartDmWithUser(friend)}
                                  className="flex h-9 w-9 items-center justify-center rounded-full bg-elevated text-secondary transition-all hover:bg-surface hover:text-[var(--accent-cobalt)] hover:shadow-xs"
                                  aria-label={`Message ${friend.name}`}
                                >
                                  <MessageSquare className="h-4 w-4" />
                                </button>
                                <div className="pointer-events-none absolute -top-9 left-1/2 z-40 hidden -translate-x-1/2 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white shadow-lg group-hover/btn:block">
                                  Message
                                </div>
                              </div>

                              {/* More (⋯) Action Menu */}
                              <div className="relative">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setOpenFriendMenuUid((cur) =>
                                      cur === friend.uid ? null : friend.uid
                                    )
                                  }
                                  className="flex h-9 w-9 items-center justify-center rounded-full bg-elevated text-secondary transition-all hover:bg-surface hover:text-primary hover:shadow-xs"
                                  aria-label="More options"
                                >
                                  <MoreVertical className="h-4 w-4" />
                                </button>

                                {openFriendMenuUid === friend.uid && (
                                  <div className="axiom-panel absolute right-0 top-10 z-40 w-44 space-y-0.5 p-1.5">
                                    <button
                                      type="button"
                                      onClick={() => void handleStartDmWithUser(friend, 'voice')}
                                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[12px] font-semibold text-primary hover:bg-elevated"
                                    >
                                      <Phone className="h-3.5 w-3.5 text-emerald-500" />
                                      <span>Start Voice Call</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handleStartDmWithUser(friend, 'video')}
                                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[12px] font-semibold text-primary hover:bg-elevated"
                                    >
                                      <Video className="h-3.5 w-3.5 text-[var(--accent-cobalt)]" />
                                      <span>Start Video Call</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenFriendMenuUid(null);
                                        openPublicProfile(friend.handle);
                                      }}
                                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[12px] font-semibold text-primary hover:bg-elevated"
                                    >
                                      <UserCircle className="h-3.5 w-3.5 text-secondary" />
                                      <span>View Portfolio</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void handleDeclineOrRemoveFriend(
                                          friend.friendshipId,
                                          `Removed ${friend.name} from Friends`
                                        )
                                      }
                                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[12px] font-semibold text-[var(--accent-rose)] hover:bg-[var(--accent-rose-soft)]"
                                    >
                                      <UserMinus className="h-3.5 w-3.5" />
                                      <span>Remove Friend</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Right "Active Now" Sidebar (Matching Images 3 & 4!) */}
              <aside className="hidden w-[268px] shrink-0 flex-col border-l border-subtle bg-canvas/45 p-4 xl:flex">
                <h3 className="font-display text-[15.5px] font-extrabold text-primary">
                  {translate(language, 'rooms.activeNow')}
                </h3>

                {activeNowFriends.length === 0 ? (
                  <div className="mt-3 rounded-2xl border border-subtle bg-surface p-5 text-center shadow-2xs">
                    <div className="font-display text-[13.5px] font-bold text-primary">
                      {translate(language, 'rooms.quietNow')}
                    </div>
                    <p className="mt-1 text-[12px] leading-relaxed text-secondary">
                      {translate(language, 'rooms.quietHint')}
                    </p>
                  </div>
                ) : (
                  <div className="mt-3 space-y-2.5 overflow-y-auto">
                    {activeNowFriends.map((f) => {
                      const activeRoomObj = f.activeRoomId
                        ? chatRooms.find((r) => r.id === f.activeRoomId)
                        : null;
                      return (
                        <div
                          key={f.uid}
                          className="rounded-2xl border border-subtle bg-surface p-3.5 shadow-2xs"
                        >
                          <div className="flex items-center gap-2.5">
                            <AvatarWithPresence
                              name={f.name}
                              avatarUrl={f.avatarUrl}
                              status={f.status}
                              size="sm"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-[13px] font-bold text-primary">
                                {f.name}
                              </div>
                              <div className="truncate text-[11.5px] text-emerald-600 dark:text-emerald-400">
                                {f.activityText}
                              </div>
                            </div>
                          </div>

                          <div className="mt-2.5 flex gap-1.5">
                            {activeRoomObj && activeRoomObj.isPublic && (
                              <button
                                type="button"
                                onClick={() => void handleOpenRoom(activeRoomObj)}
                                className="flex-1 rounded-lg bg-[var(--accent-cobalt)] py-1.5 text-[11.5px] font-semibold text-white hover:opacity-95"
                              >
                                Join Room
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleStartDmWithUser(f)}
                              className="flex-1 rounded-lg border border-subtle bg-canvas py-1.5 text-[11.5px] font-semibold text-primary hover:border-strong"
                            >
                              Message
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </aside>
            </div>
          </div>
        ) : activeConversation ? (
          /* ================================================================
             DM OR ROOM CHAT VIEW + LIVE CALL STAGE (Matching Images 1 & 2!)
             ================================================================ */
          <div
            onDragOver={(e) => {
              e.preventDefault();
              if (!isDragOverChat) setIsDragOverChat(true);
            }}
            onDragLeave={(e) => {
              if (e.currentTarget === e.target) setIsDragOverChat(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragOverChat(false);
              const file = e.dataTransfer?.files?.[0];
              if (file) void handlePickFile(file);
            }}
            className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-surface"
          >
            {isDragOverChat && (
              <div className="pointer-events-none absolute inset-3 z-40 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[var(--accent-cobalt)] bg-[var(--bg-surface)]/92 backdrop-blur-xs">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]">
                  <Upload className="h-6 w-6" />
                </div>
                <div className="mt-2.5 font-display text-[15px] font-bold text-primary">
                  Drop file or photo to attach
                </div>
                <p className="mt-0.5 text-[12px] text-secondary">
                  Images, PDFs, or study documents are ready to send instantly
                </p>
              </div>
            )}
            {/* Conversation Top Bar */}
            <header className="relative flex min-w-0 items-center justify-between gap-2 border-b border-subtle px-3 py-2.5 sm:px-4">
              <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden sm:gap-2.5">
                <button
                  type="button"
                  onClick={() => setMobileRoomsNavOpen((v) => !v)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-subtle bg-canvas text-secondary hover:text-primary md:hidden"
                  title="Rooms & Direct Messages"
                  aria-label="Toggle Rooms list"
                >
                  <PanelLeftOpen className="h-4 w-4" />
                </button>
                {activeConversation.type === 'dm' ? (
                  (() => {
                    const other = getDmOther(activeConversation);
                    return (
                      <button
                        type="button"
                        onClick={() => other.handle && openPublicProfile(other.handle)}
                        className="flex min-w-0 items-center gap-2.5 text-left hover:opacity-85"
                      >
                        <AvatarWithPresence
                          name={other.name}
                          avatarUrl={other.avatarUrl}
                          status={other.status}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div data-no-translate="true" className="truncate font-display text-[14.5px] font-bold text-primary">
                            {other.name}
                          </div>
                          {other.activityText && (
                            <div className="truncate text-[11px] text-emerald-600 dark:text-emerald-400">
                              {other.activityText}
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })()
                ) : (
                  <div className="flex min-w-0 items-center gap-2">
                    {activeChannel ? (
                      <>
                        <Hash className="h-4 w-4 shrink-0 text-[var(--accent-cobalt)]" />
                        <span className="truncate font-display text-[14.5px] font-bold text-primary">
                          {activeChannel}
                        </span>
                        <span className="hidden text-muted sm:inline">·</span>
                        <span className="hidden truncate text-[12px] text-secondary sm:inline">
                          {activeConversation.topic || activeConversation.name}
                        </span>
                      </>
                    ) : (
                      <>
                        {activeConversation.isPublic ? (
                          <Globe className="h-4 w-4 shrink-0 text-[var(--accent-cobalt)]" />
                        ) : (
                          <Lock className="h-4 w-4 shrink-0 text-amber-500" />
                        )}
                        <span className="truncate font-display text-[14.5px] font-bold text-primary">
                          {activeConversation.name}
                        </span>
                        {activeConversation.topic && (
                          <>
                            <span className="hidden text-muted sm:inline">·</span>
                            <span className="hidden truncate text-[12px] text-secondary sm:inline">
                              {activeConversation.topic}
                            </span>
                          </>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Right Call, Pin, Invite, Profile & Message Search Controls */}
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => void handleStartOrJoinCall(activeConversation, false)}
                  title="Start Voice Call"
                  className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                    isCallInCurrentConversation
                      ? 'bg-emerald-500/15 text-emerald-600'
                      : 'text-secondary hover:bg-elevated hover:text-primary'
                  }`}
                >
                  <Phone className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleStartOrJoinCall(activeConversation, true)}
                  title="Start Video Call"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-secondary transition-colors hover:bg-elevated hover:text-primary"
                >
                  <Video className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setPinsPopoverOpen((o) => !o)}
                  title="Pinned Messages"
                  className={`relative flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                    pinsPopoverOpen
                      ? 'bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]'
                      : 'text-secondary hover:bg-elevated hover:text-primary'
                  }`}
                >
                  <Pin className="h-4 w-4" />
                  {pinnedMessages.length > 0 && (
                    <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-[var(--accent-cobalt)]" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setInviteModalOpen(true)}
                  title={
                    activeConversation.type === 'dm'
                      ? 'Start Group Room with Friends'
                      : 'Add Friend to Room'
                  }
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-secondary transition-colors hover:bg-elevated hover:text-primary"
                >
                  <UserPlus className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setInfoPanelOpen((o) => !o)}
                  title={activeConversation.type === 'dm' ? 'User Profile' : 'Room Members'}
                  className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                    infoPanelOpen
                      ? 'bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]'
                      : 'text-secondary hover:bg-elevated hover:text-primary'
                  }`}
                >
                  <UserCircle className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => toggleSidebarCollapsed()}
                  title={sidebarCollapsed ? 'Show akademiai sidebar' : 'Hide akademiai sidebar'}
                  className="hidden h-8 w-8 items-center justify-center rounded-lg text-secondary transition-colors hover:bg-elevated hover:text-[var(--accent-cobalt)] lg:flex"
                >
                  {sidebarCollapsed ? (
                    <PanelLeftOpen className="h-4 w-4" />
                  ) : (
                    <PanelLeftClose className="h-4 w-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => toggleRoomsFullScreen()}
                  title={roomsFullScreen ? 'Exit Full Screen [Esc]' : 'Full Screen Rooms'}
                  className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                    roomsFullScreen
                      ? 'bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]'
                      : 'text-secondary hover:bg-elevated hover:text-primary'
                  }`}
                >
                  {roomsFullScreen ? (
                    <Minimize2 className="h-4 w-4" />
                  ) : (
                    <Maximize2 className="h-4 w-4" />
                  )}
                </button>

                <div className="relative ml-1 hidden xl:block">
                  <input
                    value={msgSearch}
                    onChange={(e) => setMsgSearch(e.target.value)}
                    placeholder={
                      activeConversation.type === 'dm'
                        ? `Search @${getDmOther(activeConversation).handle || 'messages'}`
                        : activeChannel
                          ? `Search #${activeChannel}`
                          : `Search ${activeConversation.name}`
                    }
                    className="w-32 rounded-lg border border-subtle bg-elevated/80 py-1 pl-2.5 pr-7 text-[12px] text-primary placeholder:text-muted transition-all focus:w-44 focus:border-[var(--accent-cobalt)] focus:bg-surface focus:outline-none lg:w-40"
                  />
                  <Search className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
                </div>
              </div>

              {/* Pinned Messages Popover */}
              {pinsPopoverOpen && (
                <div className="axiom-panel absolute right-4 top-12 z-40 w-80 overflow-hidden">
                  <div className="flex items-center justify-between border-b border-subtle px-3.5 py-2.5">
                    <span className="flex items-center gap-1.5 text-[12.5px] font-bold text-primary">
                      <Pin className="h-3.5 w-3.5 text-[var(--accent-cobalt)]" />
                      <span>Pinned Messages ({pinnedMessages.length})</span>
                    </span>
                    <button type="button" onClick={() => setPinsPopoverOpen(false)}>
                      <X className="h-3.5 w-3.5 text-muted" />
                    </button>
                  </div>
                  <div className="max-h-72 space-y-2 overflow-y-auto p-3">
                    {pinnedMessages.length === 0 ? (
                      <p className="py-5 text-center text-[12px] text-muted">
                        No pinned messages yet. Hover any message and click 📌 to pin it.
                      </p>
                    ) : (
                      pinnedMessages.map((pm) => (
                        <div
                          key={pm.id}
                          className="rounded-xl border border-subtle bg-canvas p-2.5 text-[12px]"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-primary">{pm.senderName}</span>
                            <button
                              type="button"
                              onClick={() =>
                                void togglePinMessage(activeConversation.id, pm.id, false)
                              }
                              className="text-[10.5px] font-semibold text-muted hover:text-[var(--accent-rose)]"
                            >
                              Unpin
                            </button>
                          </div>
                          <p className="mt-1 line-clamp-3 text-secondary">{pm.content}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </header>

            {/* Ongoing Call Join Banner (when another classmate started a call here!) */}
            {activeConversation.activeCall &&
              activeConversation.activeCall.participantUids.length > 0 &&
              !isCallInCurrentConversation && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-500/25 bg-emerald-500/10 px-4 py-2">
                  <div className="flex items-center gap-2 text-[12.5px] font-semibold text-emerald-700 dark:text-emerald-300">
                    <PhoneCall className="h-4 w-4 animate-pulse" />
                    <span>
                      {activeConversation.activeCall.startedByName} is in a live{' '}
                      {activeConversation.activeCall.mode} call (
                      {activeConversation.activeCall.participantUids.length} active)
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleStartOrJoinCall(activeConversation, false)}
                      className="rounded-lg bg-emerald-600 px-3 py-1 text-[12px] font-semibold text-white hover:bg-emerald-700"
                    >
                      Join Voice
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleStartOrJoinCall(activeConversation, true)}
                      className="rounded-lg border border-emerald-600/35 bg-surface px-3 py-1 text-[12px] font-semibold text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-300"
                    >
                      Join Video
                    </button>
                  </div>
                </div>
              )}

            {/* LIVE WEBRTC CALL STAGE (Normal Inset View — strictly inside borders!) */}
            {isCallInCurrentConversation && !callStageMinimized && !callExpanded && userProfile && (
              <RoomCallStage
                roomTitle={
                  activeConversation.type === 'dm'
                    ? getDmOther(activeConversation).name
                    : `${activeConversation.name} · Study Lounge`
                }
                myUid={userProfile.uid}
                myName={userProfile.name}
                myAvatarUrl={userProfile.avatarUrl}
                peers={callPeers}
                localStream={localStream}
                remoteStreams={remoteStreams}
                reactionBursts={reactionBursts}
                micMuted={micMuted}
                deafened={deafened}
                cameraOn={cameraOn}
                screenSharing={screenSharing}
                localSpeaking={localSpeaking}
                callStartedAtMs={callStartedAtMs}
                expanded={false}
                onToggleExpanded={() => {
                  setCallExpanded(true);
                  setSidebarCollapsed(true);
                }}
                onToggleMic={() => void handleToggleMic()}
                onToggleCamera={() => void handleToggleCamera()}
                onToggleScreenShare={() => void handleToggleScreenShare()}
                onSendReaction={handleSendCallReaction}
                onInviteClick={() => setInviteModalOpen(true)}
                onHangUp={() => void handleEndCall()}
                onCollapseToggle={() => setCallStageMinimized(true)}
              />
            )}

            {/* Main Chat + Optional Right Profile/Info Drawer */}
            <div className="flex min-h-0 flex-1">
              <div className="flex min-w-0 flex-1 flex-col">
                {/* Scrollable Message Stream */}
                <div className="flex-1 space-y-1 overflow-y-auto px-5 py-4">
                  {visibleMessages.length === 0 ? (
                    <div className="flex h-full flex-col items-center justify-center text-center">
                      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]">
                        {activeConversation.type === 'dm' ? (
                          <MessageSquare className="h-7 w-7" />
                        ) : (
                          <Hash className="h-7 w-7" />
                        )}
                      </div>
                      <h3 className="mt-3 font-display text-[17px] font-extrabold text-primary">
                        {activeConversation.type === 'dm'
                          ? `Start chatting with ${getDmOther(activeConversation).name}`
                          : activeChannel
                            ? `Welcome to #${activeChannel} in ${activeConversation.name}`
                            : `Welcome to ${activeConversation.name}`}
                      </h3>
                      <p className="mt-1 max-w-sm text-[12.5px] text-secondary">
                        Send messages, drop screenshots, share Studio boards or Notes, start a live
                        Voice/Video call, or type <strong>@ai</strong> for instant tutoring.
                      </p>
                    </div>
                  ) : (
                    visibleMessages.map((msg, idx) => {
                      const prev = idx > 0 ? visibleMessages[idx - 1] : null;
                      const curDate = toDateObj(msg.createdAt);
                      const prevDate = prev ? toDateObj(prev.createdAt) : null;
                      const showDateDivider =
                        curDate &&
                        (!prevDate ||
                          curDate.toDateString() !== prevDate.toDateString());

                      const senderPres = presenceMap[msg.senderUid];
                      const senderMeta = activeConversation.participantsMeta.find(
                        (p) => p.uid === msg.senderUid
                      );
                      const senderAvatar =
                        msg.senderUid === authUid
                          ? userProfile?.avatarUrl
                          : senderPres?.avatarUrl ?? senderMeta?.avatarUrl ?? null;

                      const isMine = msg.senderUid === authUid;
                      const reactionEntries = Object.entries(msg.reactions || {}).filter(
                        ([, uids]) => uids.length > 0
                      );

                      // Discord-style consecutive message grouping (same author within 6 minutes)
                      const isGroupedContinuation = Boolean(
                        !msg.isCallEvent &&
                          !showDateDivider &&
                          prev &&
                          !prev.isCallEvent &&
                          prev.senderUid === msg.senderUid &&
                          Boolean(prev.isAi) === Boolean(msg.isAi) &&
                          curDate &&
                          prevDate &&
                          curDate.getTime() - prevDate.getTime() <= 6 * 60_000
                      );

                      return (
                        <div key={msg.id}>
                          {showDateDivider && curDate && (
                            <div className="my-4 flex items-center gap-3">
                              <div className="h-px flex-1 bg-[var(--border-subtle)]" />
                              <span className="rounded-full bg-elevated px-2.5 py-0.5 text-[11px] font-semibold text-muted">
                                {formatDateHeading(curDate, locale)}
                              </span>
                              <div className="h-px flex-1 bg-[var(--border-subtle)]" />
                            </div>
                          )}

                          {msg.isCallEvent ? (
                            <div className="my-1.5 flex items-center justify-center">
                              <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-subtle bg-canvas/85 px-3 py-1 text-[11.5px] text-secondary">
                                <PhoneCall className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                                <span className="font-medium text-primary">{msg.content}</span>
                                <span className="text-[10.5px] text-muted">
                                  {formatShortTime(msg.createdAt, locale)}
                                </span>
                              </div>
                            </div>
                          ) : (
                            <div
                              className={`group relative flex items-start gap-3 rounded-xl px-2.5 transition-colors hover:bg-canvas/85 ${
                                isGroupedContinuation ? 'py-0.5' : 'mt-2 py-1.5'
                              }`}
                            >
                              {isGroupedContinuation ? (
                                <div className="flex w-9 shrink-0 items-center justify-end pr-0.5 pt-1">
                                  <span className="font-mono text-[9.5px] text-muted opacity-0 transition-opacity group-hover:opacity-100">
                                    {formatShortTime(msg.createdAt, locale)}
                                  </span>
                                </div>
                              ) : msg.isAi ? (
                                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent-cobalt)] text-white shadow-xs">
                                  <Sparkles className="h-4 w-4" />
                                </div>
                              ) : (
                                <AvatarWithPresence
                                  name={msg.senderName}
                                  avatarUrl={senderAvatar}
                                  size="md"
                                />
                              )}

                              <div className="min-w-0 flex-1">
                                {!isGroupedContinuation && (
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span
                                      data-no-translate="true"
                                      className="text-[13.5px] font-bold text-primary"
                                    >
                                      {msg.senderName}
                                    </span>
                                    {msg.senderBadge && (
                                      <span className="inline-flex items-center gap-1 rounded-md bg-[var(--accent-cobalt-soft)] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[var(--accent-cobalt)]">
                                        {msg.senderBadge}
                                      </span>
                                    )}
                                    <span className="text-[11px] text-muted">
                                      {formatMessageTime(msg.createdAt, locale)}
                                    </span>
                                    {msg.pinned && (
                                      <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                                        <Pin className="h-2.5 w-2.5" />
                                        Pinned
                                      </span>
                                    )}
                                  </div>
                                )}

                                {msg.content && (
                                  <div
                                    data-no-translate="true"
                                    className="mt-0.5 text-[13.5px] leading-relaxed text-primary"
                                  >
                                    <MarkdownView content={msg.content} className="text-[13.5px]" />
                                  </div>
                                )}

                                {msg.imageUrl && (
                                  <div className="mt-2 inline-block max-w-sm overflow-hidden rounded-xl border border-subtle bg-canvas">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setLightboxImage({
                                            url: msg.imageUrl!,
                                            fileName: `image-${msg.id.slice(-6)}.jpg`,
                                          })
                                        }
                                        className="block w-full text-left focus:outline-none"
                                        title="View full image"
                                      >
                                        <img
                                          src={msg.imageUrl}
                                          alt="Attachment"
                                          className="max-h-72 w-auto object-contain transition-opacity hover:opacity-95"
                                        />
                                      </button>
                                    <div className="flex items-center justify-end gap-1.5 border-t border-subtle bg-surface/90 px-2.5 py-1.5">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          openFileSafely(
                                            msg.imageUrl!,
                                            `image-${msg.id.slice(-6)}.jpg`,
                                            'image/jpeg'
                                          )
                                        }
                                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-secondary transition-colors hover:bg-[var(--accent-cobalt-soft)] hover:text-[var(--accent-cobalt)]"
                                      >
                                        <ExternalLink className="h-3 w-3" />
                                        <span>{translate(language, 'common.open')}</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void downloadFileSafely(
                                            msg.imageUrl!,
                                            `image-${msg.id.slice(-6)}.jpg`,
                                            'image/jpeg'
                                          )
                                        }
                                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-secondary transition-colors hover:bg-[var(--accent-cobalt-soft)] hover:text-[var(--accent-cobalt)]"
                                      >
                                        <Download className="h-3 w-3" />
                                        <span>{translate(language, 'common.download')}</span>
                                      </button>
                                    </div>
                                  </div>
                                )}

                                {msg.sharedCard && msg.sharedCard.type === 'file' ? (
                                  <div className="mt-2 flex w-full max-w-sm items-center gap-3 rounded-xl border border-subtle bg-canvas p-3 transition-all hover:border-[var(--accent-cobalt)]/60">
                                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]">
                                      <FileText className="h-4 w-4" />
                                    </div>
                                    <div className="min-w-0 flex-1">
                                      <div className="font-mono text-[10px] font-bold uppercase text-[var(--accent-cobalt)]">
                                        {translate(language, 'rooms.attachedFile')}
                                      </div>
                                      <div className="truncate text-[13px] font-bold text-primary">
                                        {msg.sharedCard.fileName || msg.sharedCard.title}
                                      </div>
                                      <div className="truncate text-[11px] text-muted">
                                        {msg.sharedCard.subtitle ||
                                          formatFileSize(msg.sharedCard.fileSize)}
                                      </div>
                                    </div>
                                    <div className="flex shrink-0 items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => void handleOpenSharedCard(msg.sharedCard!)}
                                        title={translate(language, 'common.open')}
                                        className="inline-flex items-center gap-1 rounded-lg border border-subtle bg-surface px-2.5 py-1.5 text-[11.5px] font-semibold text-primary transition-colors hover:border-[var(--accent-cobalt)] hover:bg-[var(--accent-cobalt-soft)] hover:text-[var(--accent-cobalt)]"
                                      >
                                        <ExternalLink className="h-3.5 w-3.5" />
                                        <span>{translate(language, 'common.open')}</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          msg.sharedCard?.fileUrl &&
                                          void downloadFileSafely(
                                            msg.sharedCard.fileUrl,
                                            msg.sharedCard.fileName || msg.sharedCard.title,
                                            msg.sharedCard.fileType
                                          )
                                        }
                                        title={translate(language, 'common.download')}
                                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-cobalt)] text-white transition-opacity hover:opacity-90"
                                      >
                                        <Download className="h-3.5 w-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  msg.sharedCard && (
                                    <div className="mt-2 flex w-full max-w-sm items-center gap-3 rounded-xl border border-subtle bg-canvas p-3 text-left transition-all hover:border-[var(--accent-cobalt)] hover:shadow-xs">
                                      <button
                                        type="button"
                                        onClick={() => void handleOpenSharedCard(msg.sharedCard!)}
                                        className="flex min-w-0 flex-1 items-center gap-3 text-left"
                                      >
                                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]">
                                          {msg.sharedCard.type === 'studio' ? (
                                            <Palette className="h-4 w-4" />
                                          ) : msg.sharedCard.type === 'note' ? (
                                            <BookMarked className="h-4 w-4" />
                                          ) : msg.sharedCard.type === 'project' ? (
                                            <FolderKanban className="h-4 w-4" />
                                          ) : (
                                            <BookOpen className="h-4 w-4" />
                                          )}
                                        </div>
                                        <div className="min-w-0 flex-1">
                                          <div className="font-mono text-[10px] font-bold uppercase text-[var(--accent-cobalt)]">
                                            Shared {msg.sharedCard.type}
                                          </div>
                                          <div className="truncate text-[13px] font-bold text-primary">
                                            {msg.sharedCard.title}
                                          </div>
                                          <div className="truncate text-[11px] text-muted">
                                            {msg.sharedCard.subtitle}
                                          </div>
                                        </div>
                                      </button>
                                      {msg.sharedCard.fileUrl && (
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            void downloadFileSafely(
                                              msg.sharedCard!.fileUrl!,
                                              msg.sharedCard!.fileName || msg.sharedCard!.title,
                                              msg.sharedCard!.fileType
                                            );
                                          }}
                                          title={translate(language, 'common.download')}
                                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-subtle bg-surface text-secondary transition-colors hover:border-[var(--accent-cobalt)] hover:bg-[var(--accent-cobalt-soft)] hover:text-[var(--accent-cobalt)]"
                                        >
                                          <Download className="h-3.5 w-3.5" />
                                        </button>
                                      )}
                                    </div>
                                  )
                                )}

                                {/* Emoji Reaction Pills */}
                                {reactionEntries.length > 0 && (
                                  <div className="mt-1.5 flex flex-wrap gap-1">
                                    {reactionEntries.map(([emoji, uids]) => {
                                      const reacted = Boolean(authUid && uids.includes(authUid));
                                      return (
                                        <button
                                          key={emoji}
                                          type="button"
                                          onClick={() =>
                                            authUid &&
                                            void toggleMessageReaction(
                                              activeConversation.id,
                                              msg.id,
                                              emoji,
                                              authUid,
                                              msg.reactions
                                            )
                                          }
                                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11.5px] font-semibold transition-all ${
                                            reacted
                                              ? 'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]'
                                              : 'border-subtle bg-canvas text-secondary hover:border-strong'
                                          }`}
                                        >
                                          <span>{emoji}</span>
                                          <span>{uids.length}</span>
                                        </button>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>

                              {/* Hover Message Action Bar (Telegram & Discord Speed!) */}
                              <div className="absolute -top-2.5 right-2 hidden items-center gap-0.5 rounded-lg border border-subtle bg-surface p-0.5 shadow-sm group-hover:flex">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setReactionTargetMsgId((cur) =>
                                      cur === msg.id ? null : msg.id
                                    )
                                  }
                                  title="Add Reaction"
                                  className="rounded p-1 text-secondary hover:bg-elevated hover:text-primary"
                                >
                                  <Smile className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setReplyTarget({
                                      id: msg.id,
                                      senderName: msg.senderName,
                                      excerpt:
                                        msg.content ||
                                        msg.sharedCard?.title ||
                                        (msg.imageUrl ? 'Photo attachment' : 'Message'),
                                    })
                                  }
                                  title="Reply"
                                  className="rounded p-1 text-secondary hover:bg-elevated hover:text-[var(--accent-cobalt)]"
                                >
                                  <CornerUpLeft className="h-3.5 w-3.5" />
                                </button>
                                {msg.content && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      void navigator.clipboard?.writeText(msg.content);
                                      pushToast({ title: 'Message copied', tone: 'info' });
                                    }}
                                    title="Copy text"
                                    className="rounded p-1 text-secondary hover:bg-elevated hover:text-primary"
                                  >
                                    <Copy className="h-3.5 w-3.5" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    void togglePinMessage(
                                      activeConversation.id,
                                      msg.id,
                                      !msg.pinned
                                    )
                                  }
                                  title={msg.pinned ? 'Unpin Message' : 'Pin Message'}
                                  className="rounded p-1 text-secondary hover:bg-elevated hover:text-[var(--accent-cobalt)]"
                                >
                                  <Pin className="h-3.5 w-3.5" />
                                </button>
                                {isMine && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void deleteRoomMessage(activeConversation.id, msg.id)
                                    }
                                    title="Delete Message"
                                    className="rounded p-1 text-secondary hover:bg-elevated hover:text-[var(--accent-rose)]"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>

                              {reactionTargetMsgId === msg.id && authUid && (
                                <div className="axiom-panel absolute right-2 top-6 z-30 flex items-center gap-1 p-1.5">
                                  {QUICK_EMOJIS.slice(0, 8).map((em) => (
                                    <button
                                      key={em}
                                      type="button"
                                      onClick={() => {
                                        void toggleMessageReaction(
                                          activeConversation.id,
                                          msg.id,
                                          em,
                                          authUid,
                                          msg.reactions
                                        );
                                        setReactionTargetMsgId(null);
                                      }}
                                      className="flex h-7 w-7 items-center justify-center rounded-lg text-base hover:bg-elevated"
                                    >
                                      {em}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}

                  {aiThinking && (
                    <div className="flex items-center gap-2 px-3 py-2 text-[12px] font-medium text-[var(--accent-cobalt)]">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>akademiai AI is replying…</span>
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* Bottom Message Composer Bar (Matching Images 1 & 2!) */}
                <div className="relative border-t border-subtle px-4 py-3">
                  {/* Telegram-Style Quote Reply Banner */}
                  {replyTarget && (
                    <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-[var(--accent-cobalt)]/35 bg-[var(--accent-cobalt-soft)]/55 px-3 py-1.5">
                      <div className="flex min-w-0 items-center gap-2">
                        <CornerUpLeft className="h-3.5 w-3.5 shrink-0 text-[var(--accent-cobalt)]" />
                        <div className="min-w-0 text-[12px]">
                          <span className="font-bold text-[var(--accent-cobalt)]">
                            Replying to {replyTarget.senderName}
                          </span>
                          <p className="truncate text-[11.5px] text-secondary">
                            {replyTarget.excerpt}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setReplyTarget(null)}
                        className="rounded-md p-1 text-muted hover:bg-surface hover:text-primary"
                        aria-label="Cancel reply"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}

                  {/* Attachment Previews */}
                  {(pendingPhoto || pendingCard) && (
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      {pendingPhoto && (
                        <div className="relative inline-flex items-center gap-2 rounded-xl border border-subtle bg-canvas p-1.5 pr-7">
                          <img
                            src={pendingPhoto.dataUrl}
                            alt="Preview"
                            className="h-10 w-10 rounded-lg object-cover"
                          />
                          <span className="max-w-[140px] truncate text-[11.5px] font-medium text-primary">
                            {pendingPhoto.name}
                          </span>
                          <button
                            type="button"
                            onClick={() => setPendingPhoto(null)}
                            className="absolute right-1.5 top-1.5 rounded-full bg-surface p-0.5 text-muted hover:text-primary"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                      {pendingCard && (
                        <div className="relative inline-flex items-center gap-2 rounded-xl border border-[var(--accent-cobalt)]/40 bg-[var(--accent-cobalt-soft)] px-3 py-1.5 pr-7 text-[12px] font-semibold text-[var(--accent-cobalt)]">
                          <span>
                            {pendingCard.type}: {pendingCard.title}
                          </span>
                          <button
                            type="button"
                            onClick={() => setPendingCard(null)}
                            className="absolute right-1.5 top-1.5 rounded-full p-0.5 hover:bg-white/20"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Popovers above composer: + Menu, Stickers, Emoji (Reliable click-to-toggle!) */}
                  {plusMenuOpen && (
                    <div className="axiom-panel absolute bottom-16 left-4 z-30 w-52 space-y-0.5 bg-surface p-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setPlusMenuOpen(false);
                          photoInputRef.current?.click();
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[12.5px] font-semibold text-primary hover:bg-elevated"
                      >
                        <ImageIcon className="h-4 w-4 text-[var(--accent-cobalt)]" />
                        <span>{translate(language, 'rooms.uploadPhoto')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPlusMenuOpen(false);
                          fileInputRef.current?.click();
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[12.5px] font-semibold text-primary hover:bg-elevated"
                      >
                        <Paperclip className="h-4 w-4 text-[var(--accent-amber)]" />
                        <span>{translate(language, 'rooms.uploadFile')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPlusMenuOpen(false);
                          setSharePickerOpen(true);
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[12.5px] font-semibold text-primary hover:bg-elevated"
                      >
                        <Palette className="h-4 w-4 text-[var(--accent-emerald)]" />
                        <span>{translate(language, 'rooms.shareWorkspace')}</span>
                      </button>
                    </div>
                  )}

                  {stickerMenuOpen && (
                    <div className="axiom-panel absolute bottom-16 right-4 z-30 w-72 bg-surface p-3">
                      <div className="mb-2 flex items-center justify-between text-[11.5px] font-bold text-primary">
                        <span>{translate(language, 'rooms.quickReactions')}</span>
                        <button
                          type="button"
                          onClick={() => setStickerMenuOpen(false)}
                          className="rounded p-0.5 text-muted hover:text-primary"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {STUDY_STICKERS.map((st) => (
                          <button
                            key={st.label}
                            type="button"
                            onClick={() => void handleSendMessage(undefined, st.text)}
                            className="rounded-xl border border-subtle bg-canvas px-2.5 py-2 text-left text-[11.5px] font-semibold text-primary transition-colors hover:border-[var(--accent-cobalt)] hover:bg-[var(--accent-cobalt-soft)]"
                          >
                            {st.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {emojiMenuOpen && (
                    <div className="axiom-panel absolute bottom-16 right-4 z-30 grid grid-cols-6 gap-1 bg-surface p-2.5">
                      {QUICK_EMOJIS.map((em) => (
                        <button
                          key={em}
                          type="button"
                          onClick={() => {
                            setDraft((d) => d + em);
                            setEmojiMenuOpen(false);
                          }}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-lg hover:bg-elevated"
                        >
                          {em}
                        </button>
                      ))}
                    </div>
                  )}

                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handlePickPhoto(f);
                      e.target.value = '';
                    }}
                  />
                  <input
                    ref={fileInputRef}
                    type="file"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handlePickFile(f);
                      e.target.value = '';
                    }}
                  />

                  <form
                    onSubmit={(e) => void handleSendMessage(e)}
                    className="flex items-center gap-2 rounded-xl border border-subtle bg-elevated/75 px-2.5 py-1.5 focus-within:border-[var(--accent-cobalt)] focus-within:bg-surface"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setPlusMenuOpen((o) => !o);
                        setEmojiMenuOpen(false);
                        setStickerMenuOpen(false);
                      }}
                      title="Attach photo or workspace card"
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full shadow-2xs transition-colors ${
                        plusMenuOpen
                          ? 'bg-[var(--accent-cobalt)] text-white'
                          : 'bg-surface text-secondary hover:bg-[var(--accent-cobalt-soft)] hover:text-[var(--accent-cobalt)]'
                      }`}
                    >
                      <Plus className="h-4 w-4" />
                    </button>

                    <input
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onPaste={(e) => {
                        const items = e.clipboardData?.items;
                        if (!items) return;
                        for (let i = 0; i < items.length; i++) {
                          if (items[i].type.startsWith('image/')) {
                            const f = items[i].getAsFile();
                            if (f) {
                              e.preventDefault();
                              void handlePickPhoto(f);
                            }
                            break;
                          }
                        }
                      }}
                      placeholder={
                        activeConversation.type === 'dm'
                          ? `Message @${getDmOther(activeConversation).name} (type @ai for tutor)`
                          : activeChannel
                            ? `Message #${activeChannel} (type @ai for tutor)`
                            : `Message ${activeConversation.name} (type @ai for tutor)`
                      }
                      className="min-w-0 flex-1 bg-transparent py-1 text-[13px] text-primary placeholder:text-muted focus:outline-none"
                    />

                    <div className="flex shrink-0 items-center gap-1">
                      <div className="relative hidden sm:block">
                        {fileHoverOpen && (
                          <div className="pointer-events-none absolute -top-9 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-lg border border-subtle bg-surface px-2.5 py-1 text-[11px] font-semibold text-primary shadow-md">
                            {translate(language, 'rooms.attachFile')}
                          </div>
                        )}
                        <button
                          type="button"
                          onMouseEnter={() => {
                            setFileHoverOpen(true);
                            setImageHoverOpen(false);
                            setStickerMenuOpen(false);
                            setEmojiMenuOpen(false);
                            setPlusMenuOpen(false);
                          }}
                          onMouseLeave={() => setFileHoverOpen(false)}
                          onClick={() => fileInputRef.current?.click()}
                          title={translate(language, 'rooms.attachFile')}
                          className="rounded-lg p-1.5 text-secondary transition-all duration-150 hover:bg-[var(--accent-cobalt-soft)] hover:text-[var(--accent-cobalt)] active:scale-95"
                        >
                          <Paperclip className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="relative">
                        {imageHoverOpen && (
                          <div className="pointer-events-none absolute -top-9 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-lg border border-subtle bg-surface px-2.5 py-1 text-[11px] font-semibold text-primary shadow-md">
                            {translate(language, 'rooms.attachImage')}
                          </div>
                        )}
                        <button
                          type="button"
                          onMouseEnter={() => {
                            setImageHoverOpen(true);
                            setFileHoverOpen(false);
                            setStickerMenuOpen(false);
                            setEmojiMenuOpen(false);
                            setPlusMenuOpen(false);
                          }}
                          onMouseLeave={() => setImageHoverOpen(false)}
                          onClick={() => photoInputRef.current?.click()}
                          title={translate(language, 'rooms.attachImage')}
                          className="rounded-lg p-1.5 text-secondary transition-all duration-150 hover:bg-[var(--accent-cobalt-soft)] hover:text-[var(--accent-cobalt)] active:scale-95"
                        >
                          <ImageIcon className="h-4 w-4" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setImageHoverOpen(false);
                          setFileHoverOpen(false);
                          setStickerMenuOpen((o) => !o);
                          setEmojiMenuOpen(false);
                          setPlusMenuOpen(false);
                        }}
                        title={translate(language, 'rooms.studyStickers')}
                        className={`rounded-lg p-1.5 transition-all duration-150 active:scale-95 ${
                          stickerMenuOpen
                            ? 'bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]'
                            : 'text-secondary hover:bg-[var(--accent-cobalt-soft)] hover:text-[var(--accent-cobalt)]'
                        }`}
                      >
                        <Sticker className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setImageHoverOpen(false);
                          setFileHoverOpen(false);
                          setEmojiMenuOpen((o) => !o);
                          setStickerMenuOpen(false);
                          setPlusMenuOpen(false);
                        }}
                        title={translate(language, 'rooms.emoji')}
                        className={`rounded-lg p-1.5 transition-all duration-150 active:scale-95 ${
                          emojiMenuOpen
                            ? 'bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]'
                            : 'text-secondary hover:bg-[var(--accent-cobalt-soft)] hover:text-[var(--accent-cobalt)]'
                        }`}
                      >
                        <Smile className="h-4 w-4" />
                      </button>
                      <button
                        type="submit"
                        disabled={sending || (!draft.trim() && !pendingPhoto && !pendingCard)}
                        title="Send Message"
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-cobalt)] text-white transition-opacity hover:opacity-95 disabled:opacity-40"
                      >
                        {sending ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Send className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </form>
                </div>
              </div>

              {/* Right Info & Members Drawer (Works reliably at ALL viewports!) */}
              {infoPanelOpen && (
                <aside className="absolute inset-y-0 right-0 z-30 flex w-64 shrink-0 flex-col overflow-y-auto border-l border-subtle bg-surface p-4 shadow-xl md:static md:z-auto md:bg-canvas/55 md:shadow-none">
                  <div className="mb-3 flex items-center justify-between md:hidden">
                    <span className="font-display text-[13px] font-bold text-primary">
                      {activeConversation.type === 'dm' ? 'Profile' : 'Room Members'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setInfoPanelOpen(false)}
                      className="rounded p-1 text-muted hover:text-primary"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  {activeConversation.type === 'dm' ? (
                    (() => {
                      const other = getDmOther(activeConversation);
                      return (
                        <div className="space-y-4">
                          <div className="flex flex-col items-center rounded-2xl border border-subtle bg-surface p-4 text-center">
                            <AvatarWithPresence
                              name={other.name}
                              avatarUrl={other.avatarUrl}
                              status={other.status}
                              size="lg"
                            />
                            <div className="mt-2.5 font-display text-[15px] font-bold text-primary">
                              {other.name}
                            </div>
                            <div className="text-[12px] text-muted">@{other.handle}</div>
                            <div className="mt-2 text-[11.5px] font-medium text-secondary">
                              {other.activityText || STATUS_META[other.status].label}
                            </div>
                            <button
                              type="button"
                              onClick={() => other.handle && openPublicProfile(other.handle)}
                              className="mt-3 w-full rounded-xl bg-[var(--accent-cobalt)] py-1.5 text-[12px] font-semibold text-white hover:opacity-95"
                            >
                              View Full Portfolio
                            </button>
                          </div>
                        </div>
                      );
                    })()
                  ) : (
                    <div className="space-y-3">
                      <div className="font-display text-[14px] font-bold text-primary">
                        About {activeConversation.name}
                      </div>
                      <p className="text-[12px] leading-relaxed text-secondary">
                        {activeConversation.topic || 'Collaborative study room on akademiai.'}
                      </p>
                      <div className="border-t border-subtle pt-3">
                        <div className="mb-2 font-mono text-[10px] font-bold uppercase text-muted">
                          Participants ({activeConversation.participantsMeta.length})
                        </div>
                        <div className="space-y-1.5">
                          {activeConversation.participantsMeta.map((p) => {
                            const pres = presenceMap[p.uid];
                            return (
                              <button
                                key={p.uid}
                                type="button"
                                onClick={() => openPublicProfile(p.handle)}
                                className="flex w-full items-center gap-2 rounded-lg p-1 text-left hover:bg-surface"
                              >
                                <AvatarWithPresence
                                  name={pres?.name || p.name}
                                  avatarUrl={pres?.avatarUrl ?? p.avatarUrl}
                                  status={resolveEffectivePresenceStatus(pres)}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <div className="truncate text-[12px] font-semibold text-primary">
                                    {pres?.name || p.name}
                                  </div>
                                  <div className="truncate text-[10.5px] text-muted">@{p.handle}</div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <div className="border-t border-subtle pt-3">
                        <div className="mb-2 font-mono text-[10px] font-bold uppercase text-muted">
                          Shared Media &amp; Study Cards
                        </div>
                        {(() => {
                          const sharedMedia = messages.filter((m) => m.imageUrl || m.sharedCard);
                          if (sharedMedia.length === 0) {
                            return (
                              <p className="text-[11.5px] text-muted">
                                Photos, notes, and files shared here appear automatically.
                              </p>
                            );
                          }
                          return (
                            <div className="space-y-1.5">
                              {sharedMedia.slice(-6).reverse().map((m) =>
                                m.imageUrl ? (
                                  <button
                                    key={m.id}
                                    type="button"
                                    onClick={() =>
                                      setLightboxImage({
                                        url: m.imageUrl!,
                                        fileName: `image-${m.id.slice(-6)}.jpg`,
                                      })
                                    }
                                    className="flex w-full items-center gap-2 rounded-lg border border-subtle bg-surface p-1.5 text-left transition-colors hover:border-[var(--accent-cobalt)]"
                                  >
                                    <img
                                      src={m.imageUrl}
                                      alt="Shared"
                                      className="h-9 w-9 shrink-0 rounded-md object-cover"
                                    />
                                    <div className="min-w-0">
                                      <div className="truncate text-[11.5px] font-semibold text-primary">
                                        Photo by {m.senderName}
                                      </div>
                                      <div className="text-[10px] text-muted">
                                        {formatShortTime(m.createdAt, locale)}
                                      </div>
                                    </div>
                                  </button>
                                ) : m.sharedCard ? (
                                  <button
                                    key={m.id}
                                    type="button"
                                    onClick={() => void handleOpenSharedCard(m.sharedCard!)}
                                    className="flex w-full items-center gap-2 rounded-lg border border-subtle bg-surface px-2 py-1.5 text-left transition-colors hover:border-[var(--accent-cobalt)]"
                                  >
                                    <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--accent-cobalt)]" />
                                    <div className="min-w-0">
                                      <div className="truncate text-[11.5px] font-semibold text-primary">
                                        {m.sharedCard.title}
                                      </div>
                                      <div className="font-mono text-[9.5px] uppercase text-muted">
                                        {m.sharedCard.type}
                                      </div>
                                    </div>
                                  </button>
                                ) : null
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    </div>
                  )}
                </aside>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-1 items-center justify-center p-6 text-center">
            <div>
              <Users className="mx-auto h-8 w-8 text-muted" />
              <p className="mt-2 text-[13.5px] font-semibold text-primary">
                Select a friend, conversation, or study room
              </p>
            </div>
          </div>
        )}

        {/* FULL-ROOMS FULLSCREEN CALL STAGE (Fills 100% of the entire Rooms workspace!) */}
        {callExpanded && activeCallRoom && userProfile && (
          <RoomCallStage
            roomTitle={
              activeCallRoom.type === 'dm'
                ? getDmOther(activeCallRoom).name
                : `${activeCallRoom.name} · Study Lounge`
            }
            myUid={userProfile.uid}
            myName={userProfile.name}
            myAvatarUrl={userProfile.avatarUrl}
            peers={callPeers}
            localStream={localStream}
            remoteStreams={remoteStreams}
            reactionBursts={reactionBursts}
            micMuted={micMuted}
            deafened={deafened}
            cameraOn={cameraOn}
            screenSharing={screenSharing}
            localSpeaking={localSpeaking}
            callStartedAtMs={callStartedAtMs}
            expanded
            onToggleExpanded={() => {
              setCallExpanded(false);
              if (!roomsFullScreen) setSidebarCollapsed(false);
            }}
            onToggleMic={() => void handleToggleMic()}
            onToggleCamera={() => void handleToggleCamera()}
            onToggleScreenShare={() => void handleToggleScreenShare()}
            onSendReaction={handleSendCallReaction}
            onInviteClick={() => setInviteModalOpen(true)}
            onHangUp={() => void handleEndCall()}
          />
        )}
      </div>

      {/* ================================================================
          MODAL 1: FIND OR START A CONVERSATION
         ================================================================ */}
      {finderOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 p-4"
          onClick={() => setFinderOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="axiom-panel w-full max-w-md space-y-3 p-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-[16px] font-bold text-primary">
                Find or Start a Conversation
              </h3>
              <button type="button" onClick={() => setFinderOpen(false)}>
                <X className="h-4 w-4 text-secondary" />
              </button>
            </div>

            <input
              autoFocus
              value={finderQuery}
              onChange={(e) => setFinderQuery(e.target.value)}
              placeholder="Search classmates or rooms..."
              className="w-full rounded-xl border border-subtle bg-canvas px-3.5 py-2 text-[13px] text-primary focus:border-[var(--accent-cobalt)] focus:outline-none"
            />

            <div className="max-h-72 space-y-1 overflow-y-auto">
              {directoryUsers
                .filter((u) => {
                  const q = finderQuery.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    u.name.toLowerCase().includes(q) ||
                    u.handle.toLowerCase().includes(q)
                  );
                })
                .map((u) => (
                  <button
                    key={u.uid}
                    type="button"
                    onClick={() => void handleStartDmWithUser(u)}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition-colors hover:bg-elevated"
                  >
                    <div className="flex items-center gap-2.5">
                      <AvatarWithPresence
                        name={u.name}
                        avatarUrl={u.avatarUrl}
                        status={resolveEffectivePresenceStatus(presenceMap[u.uid])}
                        size="sm"
                      />
                      <div>
                        <div className="text-[13px] font-semibold text-primary">{u.name}</div>
                        <div className="text-[11px] text-muted">@{u.handle}</div>
                      </div>
                    </div>
                    <span className="text-[11.5px] font-semibold text-[var(--accent-cobalt)]">
                      Message →
                    </span>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================
          MODAL 2: CREATE PUBLIC OR PRIVATE STUDY ROOM
         ================================================================ */}
      {createRoomOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 p-4"
          onClick={() => !creatingRoom && setCreateRoomOpen(false)}
        >
          <form
            onSubmit={(e) => void handleCreateRoom(e)}
            onClick={(e) => e.stopPropagation()}
            className="axiom-panel w-full max-w-md space-y-4 p-6"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-[17px] font-bold text-primary">
                Create Study Room
              </h3>
              <button type="button" onClick={() => setCreateRoomOpen(false)}>
                <X className="h-4 w-4 text-secondary" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setNewRoomPublic(false)}
                className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-[12.5px] font-semibold transition-all ${
                  !newRoomPublic
                    ? 'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]'
                    : 'border-subtle bg-canvas text-secondary hover:border-strong'
                }`}
              >
                <Lock className="h-4 w-4" />
                <span>Private Group</span>
              </button>
              <button
                type="button"
                onClick={() => setNewRoomPublic(true)}
                className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-[12.5px] font-semibold transition-all ${
                  newRoomPublic
                    ? 'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]'
                    : 'border-subtle bg-canvas text-secondary hover:border-strong'
                }`}
              >
                <Globe className="h-4 w-4" />
                <span>Public Room</span>
              </button>
            </div>

            <div className="grid grid-cols-[1fr_92px] gap-2.5">
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-primary">
                  Room Name *
                </label>
                <input
                  required
                  value={newRoomName}
                  onChange={(e) => setNewRoomName(e.target.value)}
                  placeholder="e.g., AP Bio Prep"
                  className="w-full rounded-xl border border-subtle bg-canvas px-3 py-2 text-[13px] text-primary focus:border-[var(--accent-cobalt)] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-primary">
                  2-Letter Icon
                </label>
                <input
                  maxLength={2}
                  value={newRoomCode}
                  onChange={(e) => setNewRoomCode(e.target.value.toUpperCase())}
                  placeholder="SG"
                  className="w-full rounded-xl border border-subtle bg-canvas px-3 py-2 text-center font-display text-[13px] font-bold uppercase text-primary focus:border-[var(--accent-cobalt)] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-semibold text-primary">
                Topic / Description
              </label>
              <input
                value={newRoomTopic}
                onChange={(e) => setNewRoomTopic(e.target.value)}
                placeholder="What will you study together here?"
                className="w-full rounded-xl border border-subtle bg-canvas px-3 py-2 text-[13px] text-primary focus:border-[var(--accent-cobalt)] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[12px] font-semibold text-primary">
                Badge Color
              </label>
              <div className="flex items-center gap-2">
                {(Object.keys(ROOM_COLOR_STYLES) as RoomBadgeColor[]).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setNewRoomColor(c)}
                    style={{ backgroundColor: ROOM_COLOR_STYLES[c].dot }}
                    className={`h-6 w-6 rounded-full transition-transform ${
                      newRoomColor === c ? 'scale-125 ring-2 ring-primary ring-offset-2' : ''
                    }`}
                  />
                ))}
              </div>
            </div>

            {!newRoomPublic && directoryUsers.length > 0 && (
              <div>
                <label className="mb-1.5 block text-[12px] font-semibold text-primary">
                  Invite Friends ({newRoomSelectedUids.length} selected)
                </label>
                <div className="max-h-36 space-y-1 overflow-y-auto rounded-xl border border-subtle bg-canvas p-2">
                  {directoryUsers.map((u) => {
                    const checked = newRoomSelectedUids.includes(u.uid);
                    return (
                      <label
                        key={u.uid}
                        className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-[12.5px] hover:bg-surface"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setNewRoomSelectedUids((prev) =>
                              checked ? prev.filter((id) => id !== u.uid) : [...prev, u.uid]
                            )
                          }
                          className="accent-[var(--accent-cobalt)]"
                        />
                        <span className="font-semibold text-primary">{u.name}</span>
                        <span className="text-[11px] text-muted">@{u.handle}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setCreateRoomOpen(false)}
                className="rounded-xl border border-subtle px-3.5 py-2 text-[12.5px] font-semibold text-secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creatingRoom || !newRoomName.trim()}
                className="flex items-center gap-1.5 rounded-xl bg-[var(--accent-cobalt)] px-4 py-2 text-[12.5px] font-semibold text-white disabled:opacity-50"
              >
                {creatingRoom && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Create Room</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================================================================
          MODAL 3: INVITE FRIENDS TO CURRENT ROOM (Accept / Decline Workflow!)
         ================================================================ */}
      {inviteModalOpen && activeConversation && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 p-4"
          onClick={() => setInviteModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="axiom-panel w-full max-w-md space-y-3 bg-surface p-5"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-[16px] font-bold text-primary">
                  {activeConversation.type === 'dm'
                    ? 'Create a Group Room'
                    : `Invite Friends to ${activeConversation.name}`}
                </h3>
                {activeConversation.type !== 'dm' && (
                  <p className="text-[11.5px] text-secondary">
                    Friends receive an invite in Rooms &amp; Inbox and join after clicking Accept.
                  </p>
                )}
              </div>
              <button type="button" onClick={() => setInviteModalOpen(false)}>
                <X className="h-4 w-4 text-secondary" />
              </button>
            </div>

            {activeConversation.type === 'dm' ? (
              <div className="space-y-3 text-[13px] text-secondary">
                <p>
                  Want to study with more classmates? Create a Private Study Group with multiple
                  friends and hop on a group voice/video call together!
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setInviteModalOpen(false);
                    setNewRoomPublic(false);
                    setCreateRoomOpen(true);
                  }}
                  className="w-full rounded-xl bg-[var(--accent-cobalt)] py-2 text-[12.5px] font-semibold text-white"
                >
                  Create Private Study Group
                </button>
              </div>
            ) : (
              <div className="max-h-64 space-y-1.5 overflow-y-auto">
                {directoryUsers
                  .filter((u) => !activeConversation.participantUids.includes(u.uid))
                  .map((u) => {
                    const isPending = Boolean(
                      activeConversation.pendingInviteUids?.includes(u.uid)
                    );
                    return (
                      <div
                        key={u.uid}
                        className="flex items-center justify-between rounded-xl border border-subtle bg-canvas px-3 py-2"
                      >
                        <div className="flex items-center gap-2.5">
                          <AvatarWithPresence name={u.name} avatarUrl={u.avatarUrl} size="sm" />
                          <div>
                            <div className="text-[13px] font-semibold text-primary">{u.name}</div>
                            <div className="text-[11px] text-muted">@{u.handle}</div>
                          </div>
                        </div>
                        {isPending ? (
                          <button
                            type="button"
                            onClick={async () => {
                              await cancelRoomInvite(activeConversation, u.uid);
                              pushToast({
                                title: `Canceled invite for ${u.name}`,
                                tone: 'info',
                              });
                            }}
                            className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-700 hover:bg-amber-500/25 dark:text-amber-300"
                          >
                            Pending · Cancel
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={async () => {
                              await inviteUserToRoom(activeConversation, u);
                              pushToast({
                                title: `Invited ${u.name} to ${activeConversation.name}`,
                                detail: 'They will join once they accept the invitation.',
                                tone: 'success',
                              });
                            }}
                            className="rounded-lg bg-[var(--accent-cobalt)] px-3 py-1 text-[11.5px] font-semibold text-white hover:opacity-95"
                          >
                            Invite
                          </button>
                        )}
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================
          MODAL 4: SHARE WORKSPACE CARD (STUDIO / NOTE / PROJECT / LIBRARY)
         ================================================================ */}
      {sharePickerOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 p-4"
          onClick={() => setSharePickerOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="axiom-panel max-h-[80vh] w-full max-w-md space-y-3 overflow-y-auto p-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-[16px] font-bold text-primary">
                Share From Your Workspace
              </h3>
              <button type="button" onClick={() => setSharePickerOpen(false)}>
                <X className="h-4 w-4 text-secondary" />
              </button>
            </div>

            {studios.length > 0 && (
              <div>
                <div className="mb-1.5 font-mono text-[10.5px] font-bold uppercase text-muted">
                  Visual Study Studios
                </div>
                <div className="space-y-1">
                  {studios.slice(0, 6).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => {
                        setPendingCard({
                          type: 'studio',
                          refId: st.id,
                          title: st.title,
                          subtitle: `${st.subjectName} · ${st.mindmapNodes.length} nodes · ${st.flashcards.length} cards`,
                        });
                        setSharePickerOpen(false);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl border border-subtle bg-canvas px-3 py-2 text-left hover:border-[var(--accent-cobalt)]"
                    >
                      <Palette className="h-4 w-4 text-[var(--accent-cobalt)]" />
                      <div className="min-w-0">
                        <div className="truncate text-[12.5px] font-semibold text-primary">
                          {st.title}
                        </div>
                        <div className="truncate text-[11px] text-muted">{st.subjectName}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {notes.length > 0 && (
              <div>
                <div className="mb-1.5 font-mono text-[10.5px] font-bold uppercase text-muted">
                  Notes
                </div>
                <div className="space-y-1">
                  {notes.slice(0, 6).map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        setPendingCard({
                          type: 'note',
                          refId: n.id,
                          title: n.title,
                          subtitle: n.tags.map((t) => `#${t}`).join(' ') || 'Study Note',
                          ownerUid: userProfile?.uid,
                          ownerName: userProfile?.name,
                          ownerHandle: userProfile?.handle,
                          snapshot: {
                            title: n.title,
                            contentMarkdown: n.contentMarkdown.slice(0, 12000),
                            tags: n.tags,
                          },
                        });
                        setSharePickerOpen(false);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl border border-subtle bg-canvas px-3 py-2 text-left hover:border-[var(--accent-cobalt)]"
                    >
                      <BookMarked className="h-4 w-4 text-[var(--accent-emerald)]" />
                      <span className="truncate text-[12.5px] font-semibold text-primary">
                        {n.title}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {myProjects.length > 0 && (
              <div>
                <div className="mb-1.5 font-mono text-[10.5px] font-bold uppercase text-muted">
                  {translate(language, 'nav.projects')}
                </div>
                <div className="space-y-1">
                  {myProjects.slice(0, 5).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        const safeThumb =
                          p.thumbnailUrl && p.thumbnailUrl.length <= 240_000
                            ? p.thumbnailUrl
                            : null;
                        setPendingCard({
                          type: 'project',
                          refId: p.id,
                          title: p.title,
                          subtitle: p.tagline || p.category,
                          ownerUid: p.ownerUid,
                          ownerName: p.ownerName,
                          ownerHandle: p.ownerHandle,
                          snapshot: {
                            ownerUid: p.ownerUid,
                            ownerName: p.ownerName,
                            ownerHandle: p.ownerHandle,
                            title: p.title,
                            tagline: p.tagline,
                            descriptionMarkdown: (p.descriptionMarkdown || '').slice(0, 10000),
                            category: p.category,
                            status: p.status,
                            skills: p.skills,
                            links: p.links,
                            thumbnailUrl: safeThumb,
                            thumbnailAspect: p.thumbnailAspect || '16:9',
                            thumbnailFit: p.thumbnailFit || 'contain',
                            thumbnailPositionY: p.thumbnailPositionY ?? 50,
                            showInPortfolio: p.showInPortfolio,
                          },
                        });
                        setSharePickerOpen(false);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl border border-subtle bg-canvas px-3 py-2 text-left hover:border-[var(--accent-cobalt)]"
                    >
                      <FolderKanban className="h-4 w-4 text-[var(--accent-amber)]" />
                      <span className="truncate text-[12.5px] font-semibold text-primary">
                        {p.title}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {myLibrary.length > 0 && (
              <div>
                <div className="mb-1.5 font-mono text-[10.5px] font-bold uppercase text-muted">
                  {translate(language, 'nav.library')}
                </div>
                <div className="space-y-1">
                  {myLibrary.slice(0, 5).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        const safeFileUrl =
                          item.fileUrl && item.fileUrl.length <= 600_000 ? item.fileUrl : null;
                        setPendingCard({
                          type: 'library',
                          refId: item.id,
                          title: item.title,
                          subtitle: `${item.category} · ${item.resourceType.replace('_', ' ')}`,
                          ownerUid: item.ownerUid,
                          ownerName: item.ownerName,
                          ownerHandle: item.ownerHandle,
                          fileUrl: safeFileUrl,
                          fileName: item.title,
                          snapshot: {
                            ownerUid: item.ownerUid,
                            ownerName: item.ownerName,
                            ownerHandle: item.ownerHandle,
                            title: item.title,
                            description: item.description,
                            resourceType: item.resourceType,
                            category: item.category,
                            fileUrl: safeFileUrl,
                            contentMarkdown: item.contentMarkdown
                              ? item.contentMarkdown.slice(0, 10000)
                              : null,
                            isPublic: item.isPublic,
                            totalPages: item.totalPages,
                          },
                        });
                        setSharePickerOpen(false);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl border border-subtle bg-canvas px-3 py-2 text-left hover:border-[var(--accent-cobalt)]"
                    >
                      <BookOpen className="h-4 w-4 text-[var(--accent-violet)]" />
                      <span className="truncate text-[12.5px] font-semibold text-primary">
                        {item.title}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      <RoomImageLightbox image={lightboxImage} onClose={() => setLightboxImage(null)} />
    </div>
  );
}
