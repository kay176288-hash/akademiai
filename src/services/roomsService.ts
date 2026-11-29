import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  CampusUser,
  ChatMessage,
  ChatParticipantMeta,
  ChatRoom,
  FriendshipDoc,
  RoomActiveCall,
  RoomBadgeColor,
  SharedCardPayload,
  UserPresence,
  UserPresenceStatus,
} from '../types';
import { db } from './firebase';

function toMillis(ts: unknown): number {
  if (!ts) return 0;
  if (ts instanceof Timestamp) return ts.toMillis();
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'object' && ts !== null && 'seconds' in ts) {
    return Number((ts as { seconds: number }).seconds) * 1000;
  }
  return 0;
}

export interface DefaultPublicRoomSpec {
  id: string;
  roomCode: string;
  name: string;
  topic: string;
  roomColor: RoomBadgeColor;
  channels: string[];
}

export const DEFAULT_PUBLIC_ROOMS: DefaultPublicRoomSpec[] = [
  {
    id: 'public_general',
    roomCode: 'GN',
    name: 'General',
    topic: 'Open campus lounge for all students — homework help, study sessions, and live calls',
    roomColor: 'cobalt',
    channels: [],
  },
];

export const LEGACY_SUBJECT_PUBLIC_ROOM_IDS = new Set([
  'public_ma',
  'public_cs',
  'public_ch',
  'public_ph',
  'public_en',
]);

/**
 * Ensures the single shared General Public Room exists in Cloud Firestore so all students
 * connect into the exact same live campus lounge.
 */
export async function ensureDefaultPublicRooms(user: CampusUser): Promise<void> {
  await Promise.all(
    DEFAULT_PUBLIC_ROOMS.map(async (spec) => {
      try {
        const ref = doc(db, 'chats', spec.id);
        const snap = await getDoc(ref);
        if (!snap.exists()) {
          await setDoc(ref, {
            type: 'study_group',
            isPublic: true,
            roomCode: spec.roomCode,
            roomColor: spec.roomColor,
            name: spec.name,
            topic: spec.topic,
            channels: spec.channels,
            participantUids: [user.uid],
            participantsMeta: [
              {
                uid: user.uid,
                name: user.name,
                handle: user.handle,
                avatarUrl: user.avatarUrl ?? null,
              },
            ],
            pendingInviteUids: [],
            pendingInvitesMeta: [],
            lastMessageText: `Welcome to the ${spec.name} Public Room`,
            lastMessageAt: serverTimestamp(),
            createdBy: user.uid,
            activeCall: null,
          });
        }
      } catch {
        // Ignore race condition or rules conflict if another client seeded simultaneously
      }
    })
  );
}

/**
 * Subscribes to rooms where the current user has a pending invitation awaiting Accept/Decline.
 */
export function subscribePendingRoomInvites(
  uid: string,
  cb: (invites: ChatRoom[]) => void
): Unsubscribe {
  const q = query(collection(db, 'chats'), where('pendingInviteUids', 'array-contains', uid));
  return onSnapshot(q, (snap) => {
    const list = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ChatRoom, 'id'>) }))
      .filter((r) => !r.participantUids.includes(uid))
      .sort((a, b) => toMillis(b.lastMessageAt) - toMillis(a.lastMessageAt));
    cb(list);
  });
}

/**
 * Subscribes to ALL rooms accessible to the student:
 * - DMs & Private Study Groups (participantUids array-contains uid)
 * - Public Subject Study Rooms (isPublic == true)
 */
export function subscribeAllRooms(uid: string, cb: (rooms: ChatRoom[]) => void): Unsubscribe {
  let myRooms: ChatRoom[] = [];
  let publicRooms: ChatRoom[] = [];

  const emit = () => {
    const byId = new Map<string, ChatRoom>();
    publicRooms.forEach((r) => byId.set(r.id, r));
    myRooms.forEach((r) => byId.set(r.id, r));
    const list = Array.from(byId.values()).sort(
      (a, b) => toMillis(b.lastMessageAt) - toMillis(a.lastMessageAt)
    );
    cb(list);
  };

  const qMine = query(collection(db, 'chats'), where('participantUids', 'array-contains', uid));
  const unsubMine = onSnapshot(qMine, (snap) => {
    myRooms = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChatRoom, 'id'>) }));
    emit();
  });

  const qPublic = query(collection(db, 'chats'), where('isPublic', '==', true));
  const unsubPublic = onSnapshot(qPublic, (snap) => {
    publicRooms = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChatRoom, 'id'>) }));
    emit();
  });

  return () => {
    unsubMine();
    unsubPublic();
  };
}

export async function createRoomSpace(params: {
  creator: CampusUser;
  name: string;
  topic: string;
  isPublic: boolean;
  roomCode: string;
  roomColor: RoomBadgeColor;
  members: CampusUser[];
}): Promise<string> {
  const invitedFriends = params.members.filter((m) => m.uid !== params.creator.uid);
  const participantsMeta: ChatParticipantMeta[] = [
    {
      uid: params.creator.uid,
      name: params.creator.name,
      handle: params.creator.handle,
      avatarUrl: params.creator.avatarUrl ?? null,
    },
  ];
  const pendingInviteUids = invitedFriends.map((u) => u.uid);
  const pendingInvitesMeta: ChatParticipantMeta[] = invitedFriends.map((u) => ({
    uid: u.uid,
    name: u.name,
    handle: u.handle,
    avatarUrl: u.avatarUrl ?? null,
  }));

  const ref = await addDoc(collection(db, 'chats'), {
    type: 'study_group',
    isPublic: params.isPublic,
    roomCode: params.roomCode.toUpperCase().slice(0, 2) || params.name.slice(0, 2).toUpperCase(),
    roomColor: params.roomColor,
    name: params.name.trim().slice(0, 80),
    topic: params.topic.trim().slice(0, 200) || null,
    channels: [],
    participantUids: [params.creator.uid],
    participantsMeta,
    pendingInviteUids,
    pendingInvitesMeta,
    lastMessageText: `${params.isPublic ? 'Public' : 'Private'} room "${params.name.trim()}" created`,
    lastMessageAt: serverTimestamp(),
    createdBy: params.creator.uid,
    activeCall: null,
  });
  return ref.id;
}

/**
 * Invites a classmate to a Room (NEVER auto-adds — classmate must explicitly Accept).
 */
export async function inviteUserToRoom(room: ChatRoom, target: CampusUser): Promise<void> {
  if (room.participantUids.includes(target.uid)) return;
  const existingPendingUids = room.pendingInviteUids || [];
  if (existingPendingUids.includes(target.uid)) return;
  const existingPendingMeta = room.pendingInvitesMeta || [];

  await updateDoc(doc(db, 'chats', room.id), {
    pendingInviteUids: [...existingPendingUids, target.uid],
    pendingInvitesMeta: [
      ...existingPendingMeta,
      {
        uid: target.uid,
        name: target.name,
        handle: target.handle,
        avatarUrl: target.avatarUrl ?? null,
      },
    ],
  });
}

export async function cancelRoomInvite(room: ChatRoom, targetUid: string): Promise<void> {
  const nextPendingUids = (room.pendingInviteUids || []).filter((id) => id !== targetUid);
  const nextPendingMeta = (room.pendingInvitesMeta || []).filter((m) => m.uid !== targetUid);
  await updateDoc(doc(db, 'chats', room.id), {
    pendingInviteUids: nextPendingUids,
    pendingInvitesMeta: nextPendingMeta,
  });
}

/**
 * Pending invitee explicitly accepts their own Room invite (strict Firestore rule fields only).
 */
export async function acceptRoomInvite(room: ChatRoom, me: CampusUser): Promise<void> {
  const nextPendingUids = (room.pendingInviteUids || []).filter((id) => id !== me.uid);
  const nextPendingMeta = (room.pendingInvitesMeta || []).filter((m) => m.uid !== me.uid);
  const nextParticipantUids = room.participantUids.includes(me.uid)
    ? room.participantUids
    : [...room.participantUids, me.uid];
  const nextParticipantsMeta: ChatParticipantMeta[] = room.participantsMeta.some(
    (m) => m.uid === me.uid
  )
    ? room.participantsMeta
    : [
        ...room.participantsMeta,
        {
          uid: me.uid,
          name: me.name,
          handle: me.handle,
          avatarUrl: me.avatarUrl ?? null,
        },
      ];

  await updateDoc(doc(db, 'chats', room.id), {
    pendingInviteUids: nextPendingUids,
    pendingInvitesMeta: nextPendingMeta,
    participantUids: nextParticipantUids,
    participantsMeta: nextParticipantsMeta,
  });
}

/**
 * Pending invitee explicitly declines their own Room invite (strict Firestore rule fields only).
 */
export async function declineRoomInvite(room: ChatRoom, myUid: string): Promise<void> {
  const nextPendingUids = (room.pendingInviteUids || []).filter((id) => id !== myUid);
  const nextPendingMeta = (room.pendingInvitesMeta || []).filter((m) => m.uid !== myUid);
  await updateDoc(doc(db, 'chats', room.id), {
    pendingInviteUids: nextPendingUids,
    pendingInvitesMeta: nextPendingMeta,
  });
}

export async function addRoomChannel(room: ChatRoom, rawName: string): Promise<string> {
  const slug = rawName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s-_]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
  if (!slug) throw new Error('Enter a valid channel name.');
  const existing = room.channels || [];
  if (existing.includes(slug)) return slug;
  await updateDoc(doc(db, 'chats', room.id), {
    channels: [...existing, slug],
  });
  return slug;
}

export async function removeRoomChannel(room: ChatRoom, channelName: string): Promise<void> {
  const existing = room.channels || [];
  const next = existing.filter((c) => c !== channelName);
  await updateDoc(doc(db, 'chats', room.id), {
    channels: next,
  });
}

export async function joinPublicOrAddMember(room: ChatRoom, user: CampusUser): Promise<void> {
  if (room.participantUids.includes(user.uid)) return;
  const nextUids = [...room.participantUids, user.uid];
  const nextMeta: ChatParticipantMeta[] = [
    ...room.participantsMeta,
    {
      uid: user.uid,
      name: user.name,
      handle: user.handle,
      avatarUrl: user.avatarUrl ?? null,
    },
  ];
  await updateDoc(doc(db, 'chats', room.id), {
    participantUids: nextUids,
    participantsMeta: nextMeta,
  });
}

export async function leaveStudyRoom(room: ChatRoom, uid: string): Promise<void> {
  if (!room.participantUids.includes(uid)) return;
  const nextUids = room.participantUids.filter((id) => id !== uid);
  const nextMeta = room.participantsMeta.filter((m) => m.uid !== uid);
  await updateDoc(doc(db, 'chats', room.id), {
    participantUids: nextUids,
    participantsMeta: nextMeta,
  });
}

export async function updateRoomActiveCall(
  chatId: string,
  activeCall: RoomActiveCall | null
): Promise<void> {
  await updateDoc(doc(db, 'chats', chatId), {
    activeCall: activeCall
      ? {
          ...activeCall,
          startedAt: activeCall.startedAt ?? serverTimestamp(),
        }
      : null,
  });
}

export async function sendRoomMessage(params: {
  chatId: string;
  senderUid: string;
  senderName: string;
  senderBadge?: string | null;
  content: string;
  channel?: string;
  isAi?: boolean;
  isCallEvent?: boolean;
  imageUrl?: string | null;
  sharedCard?: SharedCardPayload | null;
}): Promise<void> {
  await addDoc(collection(db, 'chats', params.chatId, 'messages'), {
    senderUid: params.senderUid,
    senderName: params.senderName,
    senderBadge: params.senderBadge ?? null,
    isAi: Boolean(params.isAi),
    isCallEvent: Boolean(params.isCallEvent),
    channel: params.channel || 'general',
    pinned: false,
    reactions: {},
    content: params.content,
    imageUrl: params.imageUrl ?? null,
    sharedCard: params.sharedCard ?? null,
    createdAt: serverTimestamp(),
  });
  await updateDoc(doc(db, 'chats', params.chatId), {
    lastMessageText: params.isCallEvent
      ? params.content.slice(0, 90)
      : params.isAi
        ? `AI: ${params.content.slice(0, 80)}`
        : params.sharedCard
          ? params.sharedCard.type === 'file'
            ? `File: ${params.sharedCard.fileName || params.sharedCard.title}`
            : `Shared ${params.sharedCard.type}: ${params.sharedCard.title}`
          : params.imageUrl
            ? params.content
              ? `Photo: ${params.content.slice(0, 75)}`
              : 'Sent a photo'
            : params.content.slice(0, 90),
    lastMessageSenderUid: params.senderUid,
    lastMessageSenderName: params.senderName.slice(0, 120),
    lastMessageAt: serverTimestamp(),
  });
}

export async function togglePinMessage(
  chatId: string,
  messageId: string,
  nextPinned: boolean
): Promise<void> {
  await updateDoc(doc(db, 'chats', chatId, 'messages', messageId), {
    pinned: nextPinned,
  });
}

export async function toggleMessageReaction(
  chatId: string,
  messageId: string,
  emoji: string,
  uid: string,
  currentReactions: Record<string, string[]> = {}
): Promise<void> {
  const existing = currentReactions[emoji] || [];
  const nextList = existing.includes(uid)
    ? existing.filter((id) => id !== uid)
    : [...existing, uid];
  const nextReactions: Record<string, string[]> = { ...currentReactions };
  if (nextList.length === 0) {
    delete nextReactions[emoji];
  } else {
    nextReactions[emoji] = nextList;
  }
  await updateDoc(doc(db, 'chats', chatId, 'messages', messageId), {
    reactions: nextReactions,
  });
}

export async function deleteRoomMessage(chatId: string, messageId: string): Promise<void> {
  await deleteDoc(doc(db, 'chats', chatId, 'messages', messageId));
}

export async function deleteChatOrRoom(chatId: string): Promise<void> {
  await deleteDoc(doc(db, 'chats', chatId));
}

/* =====================================================================
   FRIENDSHIPS (Real Pending Request -> Accept / Decline / Remove)
   ===================================================================== */

export function makeFriendshipId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('_');
}

export function subscribeFriendships(
  uid: string,
  cb: (friendships: FriendshipDoc[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'friendships'),
    where('participantUids', 'array-contains', uid)
  );
  return onSnapshot(q, (snap) => {
    const list = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<FriendshipDoc, 'id'>) }))
      .sort((a, b) => toMillis(b.updatedAt ?? b.createdAt) - toMillis(a.updatedAt ?? a.createdAt));
    cb(list);
  });
}

export async function sendFriendRequest(me: CampusUser, target: CampusUser): Promise<void> {
  if (me.uid === target.uid) return;
  const id = makeFriendshipId(me.uid, target.uid);
  const ref = doc(db, 'friendships', id);
  const existing = await getDoc(ref);
  if (existing.exists()) return;

  await setDoc(ref, {
    participantUids: [me.uid, target.uid],
    requesterUid: me.uid,
    recipientUid: target.uid,
    participantsMeta: [
      { uid: me.uid, name: me.name, handle: me.handle, avatarUrl: me.avatarUrl ?? null },
      {
        uid: target.uid,
        name: target.name,
        handle: target.handle,
        avatarUrl: target.avatarUrl ?? null,
      },
    ],
    status: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function acceptFriendRequest(friendshipId: string): Promise<void> {
  await updateDoc(doc(db, 'friendships', friendshipId), {
    status: 'accepted',
    updatedAt: serverTimestamp(),
  });
}

export async function removeOrDeclineFriendship(friendshipId: string): Promise<void> {
  await deleteDoc(doc(db, 'friendships', friendshipId));
}

/* =====================================================================
   REAL-TIME PRESENCE (Online / Idle / DND / Current Study Room)
   ===================================================================== */

export function subscribeAllPresence(cb: (map: Record<string, UserPresence>) => void): Unsubscribe {
  return onSnapshot(collection(db, 'presence'), (snap) => {
    const next: Record<string, UserPresence> = {};
    snap.docs.forEach((d) => {
      next[d.id] = d.data() as UserPresence;
    });
    cb(next);
  });
}

export async function publishMyPresence(
  user: CampusUser,
  opts: {
    status: UserPresenceStatus;
    activityText?: string;
    activeRoomId?: string | null;
  }
): Promise<void> {
  await setDoc(doc(db, 'presence', user.uid), {
    uid: user.uid,
    name: user.name.slice(0, 120),
    handle: user.handle.slice(0, 64),
    avatarUrl: user.avatarUrl ?? null,
    status: opts.status,
    activityText: (opts.activityText || '').slice(0, 120),
    activeRoomId: opts.activeRoomId ?? null,
    lastSeenAt: serverTimestamp(),
  });
}

export function resolveEffectivePresenceStatus(presence?: UserPresence | null): UserPresenceStatus {
  if (!presence) return 'offline';
  if (presence.status === 'offline') return 'offline';
  const lastMs = toMillis(presence.lastSeenAt);
  if (lastMs > 0 && Date.now() - lastMs > 6 * 60 * 1000) {
    return 'offline';
  }
  return presence.status;
}

export function subscribeChatMessagesSorted(
  chatId: string,
  cb: (messages: ChatMessage[]) => void
): Unsubscribe {
  return onSnapshot(collection(db, 'chats', chatId, 'messages'), (snap) => {
    const list = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessage, 'id'>) }))
      .sort((a, b) => toMillis(a.createdAt) - toMillis(b.createdAt));
    cb(list);
  });
}
