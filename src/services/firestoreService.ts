import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  CalendarEvent,
  CampusPost,
  CampusUser,
  ChatMessage,
  ChatParticipantMeta,
  ChatRoom,
  FocusLog,
  LibraryItem,
  NoteDoc,
  PollOption,
  PostComment,
  ProjectDoc,
  SharedCardPayload,
  StudioCollaboratorMeta,
  StudioWorkspace,
  SubjectDoc,
  TaskItem,
  TimetableSlot,
} from '../types';
import { db } from './firebase';

/** Safe timestamp -> milliseconds helper for client-side sorting without requiring composite indexes */
export function toMillis(ts: unknown): number {
  if (!ts) return Date.now();
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'string') {
    const parsed = Date.parse(ts);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (typeof ts === 'object' && ts !== null && 'toMillis' in ts && typeof (ts as { toMillis: () => number }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  if (typeof ts === 'object' && ts !== null && 'seconds' in ts) {
    return Number((ts as { seconds: number }).seconds) * 1000;
  }
  return 0;
}

export function todayYMD(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function yesterdayYMD(): string {
  const prev = new Date(Date.now() - 86_400_000);
  const y = prev.getFullYear();
  const m = String(prev.getMonth() + 1).padStart(2, '0');
  const d = String(prev.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/* =====================================================================
   USERS & ONBOARDING
   ===================================================================== */

export async function getUserProfile(uid: string): Promise<CampusUser | null> {
  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) return null;
  return snap.data() as CampusUser;
}

export function subscribeUserProfile(
  uid: string,
  cb: (profile: CampusUser | null) => void
): Unsubscribe {
  return onSnapshot(doc(db, 'users', uid), (snap) => {
    cb(snap.exists() ? (snap.data() as CampusUser) : null);
  });
}

export async function isHandleAvailable(rawHandle: string, myUid: string): Promise<boolean> {
  const clean = rawHandle.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
  if (clean.length < 3) return false;
  const q = query(collection(db, 'users'), where('handle', '==', clean));
  const snap = await getDocs(q);
  if (snap.empty) return true;
  return snap.docs.every((d) => d.id === myUid);
}

export async function createOrUpdateUserProfile(
  uid: string,
  data: Partial<CampusUser>
): Promise<void> {
  const ref = doc(db, 'users', uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    await setDoc(ref, {
      uid,
      name: data.name || 'Student',
      handle: (data.handle || `student_${uid.slice(0, 6)}`).toLowerCase(),
      email: data.email || '',
      avatarUrl: data.avatarUrl ?? null,
      headline: data.headline || '',
      bio: data.bio || '',
      school: data.school || '',
      graduationYear: data.graduationYear || new Date().getFullYear() + 2,
      gpa: data.gpa || '',
      testScores: data.testScores || [],
      honors: data.honors || [],
      focusMinutesTotal: 0,
      streakDays: 0,
      lastFocusDate: null,
      onboardingCompleted: data.onboardingCompleted ?? false,
      createdAt: serverTimestamp(),
    });
  } else {
    await updateDoc(ref, { ...data });
  }
}

export async function getUserByHandle(handle: string): Promise<CampusUser | null> {
  const clean = handle.trim().toLowerCase().replace(/^@/, '');
  const q = query(collection(db, 'users'), where('handle', '==', clean));
  const snap = await getDocs(q);
  if (snap.empty) return null;
  return snap.docs[0].data() as CampusUser;
}

export async function searchRegisteredStudents(term: string, excludeUid?: string): Promise<CampusUser[]> {
  const snap = await getDocs(collection(db, 'users'));
  const lower = term.trim().toLowerCase();
  return snap.docs
    .map((d) => d.data() as CampusUser)
    .filter((u) => {
      if (excludeUid && u.uid === excludeUid) return false;
      if (!lower) return true;
      return (
        u.name.toLowerCase().includes(lower) ||
        u.handle.toLowerCase().includes(lower) ||
        u.school.toLowerCase().includes(lower)
      );
    })
    .slice(0, 20);
}

/* =====================================================================
   PRIVATE WORKSPACE: SUBJECTS, NOTES, TASKS, EVENTS, TIMETABLE, UNIVERSITIES, FOCUS LOGS
   ===================================================================== */

export function subscribeSubjects(uid: string, cb: (items: SubjectDoc[]) => void): Unsubscribe {
  return onSnapshot(collection(db, 'users', uid, 'subjects'), (snap) => {
    const list = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<SubjectDoc, 'id'>) }))
      .sort((a, b) => toMillis(a.createdAt) - toMillis(b.createdAt));
    cb(list);
  });
}

export async function addSubject(uid: string, subject: Omit<SubjectDoc, 'id' | 'createdAt'>): Promise<string> {
  const ref = await addDoc(collection(db, 'users', uid, 'subjects'), {
    ...subject,
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

export async function updateSubject(uid: string, id: string, patch: Partial<SubjectDoc>): Promise<void> {
  await updateDoc(doc(db, 'users', uid, 'subjects', id), { ...patch });
}

export async function deleteSubject(uid: string, id: string): Promise<void> {
  await deleteDoc(doc(db, 'users', uid, 'subjects', id));
}

/* --- Notes --- */
export function subscribeNotes(uid: string, cb: (items: NoteDoc[]) => void): Unsubscribe {
  return onSnapshot(collection(db, 'users', uid, 'notes'), (snap) => {
    const list = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<NoteDoc, 'id'>) }))
      .sort((a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt));
    cb(list);
  });
}

export async function createNote(
  uid: string,
  note: Omit<NoteDoc, 'id' | 'updatedAt'>
): Promise<string> {
  const ref = await addDoc(collection(db, 'users', uid, 'notes'), {
    ...note,
    updatedAt: serverTimestamp(),
  });
  return ref.id;
}

export async function updateNote(uid: string, id: string, patch: Partial<NoteDoc>): Promise<void> {
  await updateDoc(doc(db, 'users', uid, 'notes', id), {
    ...patch,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteNote(uid: string, id: string): Promise<void> {
  await deleteDoc(doc(db, 'users', uid, 'notes', id));
}

/* --- Tasks --- */
export function subscribeTasks(uid: string, cb: (items: TaskItem[]) => void): Unsubscribe {
  return onSnapshot(collection(db, 'users', uid, 'tasks'), (snap) => {
    const list = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<TaskItem, 'id'>) }))
      .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
    cb(list);
  });
}

export async function addTask(uid: string, task: Omit<TaskItem, 'id' | 'createdAt'>): Promise<string> {
  const ref = await addDoc(collection(db, 'users', uid, 'tasks'), {
    ...task,
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

export async function updateTask(uid: string, id: string, patch: Partial<TaskItem>): Promise<void> {
  await updateDoc(doc(db, 'users', uid, 'tasks', id), { ...patch });
}

export async function deleteTask(uid: string, id: string): Promise<void> {
  await deleteDoc(doc(db, 'users', uid, 'tasks', id));
}

/* --- Calendar Events --- */
export function subscribeEvents(uid: string, cb: (items: CalendarEvent[]) => void): Unsubscribe {
  return onSnapshot(collection(db, 'users', uid, 'events'), (snap) => {
    const list = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<CalendarEvent, 'id'>) }))
      .sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`));
    cb(list);
  });
}

export async function addCalendarEvent(uid: string, event: Omit<CalendarEvent, 'id'>): Promise<string> {
  const ref = await addDoc(collection(db, 'users', uid, 'events'), event);
  return ref.id;
}

export async function updateCalendarEvent(
  uid: string,
  id: string,
  patch: Partial<CalendarEvent>
): Promise<void> {
  await updateDoc(doc(db, 'users', uid, 'events', id), { ...patch });
}

export async function deleteCalendarEvent(uid: string, id: string): Promise<void> {
  await deleteDoc(doc(db, 'users', uid, 'events', id));
}

/* --- Weekly Timetable --- */
export function subscribeTimetable(uid: string, cb: (items: TimetableSlot[]) => void): Unsubscribe {
  return onSnapshot(collection(db, 'users', uid, 'timetable'), (snap) => {
    const list = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<TimetableSlot, 'id'>) }))
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
    cb(list);
  });
}

export async function addTimetableSlot(uid: string, slot: Omit<TimetableSlot, 'id'>): Promise<string> {
  const ref = await addDoc(collection(db, 'users', uid, 'timetable'), slot);
  return ref.id;
}

export async function deleteTimetableSlot(uid: string, id: string): Promise<void> {
  await deleteDoc(doc(db, 'users', uid, 'timetable', id));
}

/* --- Visual Study Studios (Real-Time Shared + Legacy Owner Studios) --- */
export function subscribeStudios(
  uid: string,
  cb: (items: StudioWorkspace[]) => void
): Unsubscribe {
  let sharedList: StudioWorkspace[] = [];
  let legacyList: StudioWorkspace[] = [];

  const emit = () => {
    const merged = [...sharedList, ...legacyList].sort(
      (a, b) => toMillis(b.updatedAt ?? b.createdAt) - toMillis(a.updatedAt ?? a.createdAt)
    );
    cb(merged);
  };

  const sharedQuery = query(
    collection(db, 'studios'),
    where('collaboratorUids', 'array-contains', uid)
  );
  const unsubShared = onSnapshot(sharedQuery, (snap) => {
    sharedList = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<StudioWorkspace, 'id'>),
      _legacyPath: false,
    }));
    emit();
  });

  const unsubLegacy = onSnapshot(collection(db, 'users', uid, 'studios'), (snap) => {
    legacyList = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<StudioWorkspace, 'id'>),
      ownerUid: uid,
      collaboratorUids: [uid],
      _legacyPath: true,
    }));
    emit();
  });

  return () => {
    unsubShared();
    unsubLegacy();
  };
}

export function subscribeStudioInvites(
  uid: string,
  cb: (invites: StudioWorkspace[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'studios'),
    where('pendingInviteUids', 'array-contains', uid)
  );
  return onSnapshot(q, (snap) => {
    const list = snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<StudioWorkspace, 'id'>),
        _legacyPath: false,
      }))
      .filter((s) => !(s.collaboratorUids || []).includes(uid))
      .sort((a, b) => toMillis(b.updatedAt ?? b.createdAt) - toMillis(a.updatedAt ?? a.createdAt));
    cb(list);
  });
}

export async function createStudioWorkspace(
  owner: CampusUser,
  studio: {
    title: string;
    subjectId: string | null;
    subjectName: string;
    materials: StudioWorkspace['materials'];
    strokes: StudioWorkspace['strokes'];
    items: StudioWorkspace['items'];
    mindmapNodes: StudioWorkspace['mindmapNodes'];
    flashcards: StudioWorkspace['flashcards'];
  }
): Promise<string> {
  const ownerMeta: StudioCollaboratorMeta = {
    uid: owner.uid,
    name: owner.name,
    handle: owner.handle,
    avatarUrl: owner.avatarUrl ?? null,
  };
  const ref = await addDoc(collection(db, 'studios'), {
    ownerUid: owner.uid,
    collaboratorUids: [owner.uid],
    collaboratorsMeta: [ownerMeta],
    pendingInviteUids: [],
    pendingInvitesMeta: [],
    lastEditedBy: owner.name.slice(0, 120),
    title: studio.title.slice(0, 200),
    subjectId: studio.subjectId,
    subjectName: studio.subjectName.slice(0, 120),
    materials: studio.materials,
    strokes: studio.strokes,
    items: studio.items,
    mindmapNodes: studio.mindmapNodes,
    flashcards: studio.flashcards,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
}

export async function updateStudioWorkspace(
  uid: string,
  studio: StudioWorkspace,
  patch: Partial<StudioWorkspace>,
  editorName?: string
): Promise<void> {
  const cleanPatch: Record<string, unknown> = { ...patch };
  delete cleanPatch.id;
  delete cleanPatch._legacyPath;
  delete cleanPatch.createdAt;
  delete cleanPatch.ownerUid;

  if (studio._legacyPath) {
    delete cleanPatch.collaboratorUids;
    delete cleanPatch.collaboratorsMeta;
    delete cleanPatch.pendingInviteUids;
    delete cleanPatch.pendingInvitesMeta;
    delete cleanPatch.lastEditedBy;
    await updateDoc(doc(db, 'users', uid, 'studios', studio.id), {
      ...cleanPatch,
      updatedAt: serverTimestamp(),
    });
  } else {
    if (editorName) cleanPatch.lastEditedBy = editorName.slice(0, 120);
    await updateDoc(doc(db, 'studios', studio.id), {
      ...cleanPatch,
      updatedAt: serverTimestamp(),
    });
  }
}

export async function deleteStudioWorkspace(uid: string, studio: StudioWorkspace): Promise<void> {
  if (studio._legacyPath) {
    await deleteDoc(doc(db, 'users', uid, 'studios', studio.id));
  } else {
    await deleteDoc(doc(db, 'studios', studio.id));
  }
}

/**
 * Sends a Studio collaboration invitation to a friend (placed in pendingInviteUids until they Accept).
 * If the Studio is still on the legacy private path, upgrades it to top-level `studios/{id}` first.
 */
export async function inviteStudioCollaborator(
  owner: CampusUser,
  studio: StudioWorkspace,
  friend: CampusUser
): Promise<string> {
  const friendMeta: StudioCollaboratorMeta = {
    uid: friend.uid,
    name: friend.name,
    handle: friend.handle,
    avatarUrl: friend.avatarUrl ?? null,
  };

  if (studio._legacyPath) {
    const ownerMeta: StudioCollaboratorMeta = {
      uid: owner.uid,
      name: owner.name,
      handle: owner.handle,
      avatarUrl: owner.avatarUrl ?? null,
    };
    const newRef = await addDoc(collection(db, 'studios'), {
      ownerUid: owner.uid,
      collaboratorUids: [owner.uid],
      collaboratorsMeta: [ownerMeta],
      pendingInviteUids: [friend.uid],
      pendingInvitesMeta: [friendMeta],
      lastEditedBy: owner.name.slice(0, 120),
      title: studio.title.slice(0, 200),
      subjectId: studio.subjectId ?? null,
      subjectName: (studio.subjectName || 'General Study').slice(0, 120),
      materials: studio.materials || [],
      strokes: studio.strokes || [],
      items: studio.items || [],
      mindmapNodes: studio.mindmapNodes || [],
      flashcards: studio.flashcards || [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await deleteDoc(doc(db, 'users', owner.uid, 'studios', studio.id));
    return newRef.id;
  }

  const currentCollabUids = studio.collaboratorUids || [owner.uid];
  const currentPendingUids = studio.pendingInviteUids || [];
  if (currentCollabUids.includes(friend.uid) || currentPendingUids.includes(friend.uid)) {
    return studio.id;
  }
  const currentPendingMeta = studio.pendingInvitesMeta || [];

  await updateDoc(doc(db, 'studios', studio.id), {
    pendingInviteUids: [...currentPendingUids, friend.uid],
    pendingInvitesMeta: [...currentPendingMeta, friendMeta],
    lastEditedBy: owner.name.slice(0, 120),
    updatedAt: serverTimestamp(),
  });
  return studio.id;
}

export async function cancelStudioInvite(
  owner: CampusUser,
  studio: StudioWorkspace,
  targetUid: string
): Promise<void> {
  if (studio._legacyPath) return;
  const nextPendingUids = (studio.pendingInviteUids || []).filter((id) => id !== targetUid);
  const nextPendingMeta = (studio.pendingInvitesMeta || []).filter((m) => m.uid !== targetUid);
  await updateDoc(doc(db, 'studios', studio.id), {
    pendingInviteUids: nextPendingUids,
    pendingInvitesMeta: nextPendingMeta,
    lastEditedBy: owner.name.slice(0, 120),
    updatedAt: serverTimestamp(),
  });
}

export async function acceptStudioInvite(
  me: CampusUser,
  studio: StudioWorkspace
): Promise<void> {
  if (studio._legacyPath) return;
  const nextPendingUids = (studio.pendingInviteUids || []).filter((id) => id !== me.uid);
  const nextPendingMeta = (studio.pendingInvitesMeta || []).filter((m) => m.uid !== me.uid);
  const currentUids = studio.collaboratorUids || [];
  const currentMeta = studio.collaboratorsMeta || [];
  const myMeta: StudioCollaboratorMeta = {
    uid: me.uid,
    name: me.name,
    handle: me.handle,
    avatarUrl: me.avatarUrl ?? null,
  };
  await updateDoc(doc(db, 'studios', studio.id), {
    pendingInviteUids: nextPendingUids,
    pendingInvitesMeta: nextPendingMeta,
    collaboratorUids: currentUids.includes(me.uid) ? currentUids : [...currentUids, me.uid],
    collaboratorsMeta: currentMeta.some((m) => m.uid === me.uid)
      ? currentMeta
      : [...currentMeta, myMeta],
    updatedAt: serverTimestamp(),
  });
}

export async function declineStudioInvite(
  meUid: string,
  studio: StudioWorkspace
): Promise<void> {
  if (studio._legacyPath) return;
  const nextPendingUids = (studio.pendingInviteUids || []).filter((id) => id !== meUid);
  const nextPendingMeta = (studio.pendingInvitesMeta || []).filter((m) => m.uid !== meUid);
  await updateDoc(doc(db, 'studios', studio.id), {
    pendingInviteUids: nextPendingUids,
    pendingInvitesMeta: nextPendingMeta,
    updatedAt: serverTimestamp(),
  });
}

export async function removeStudioCollaborator(
  owner: CampusUser,
  studio: StudioWorkspace,
  removeUid: string
): Promise<void> {
  if (studio._legacyPath || removeUid === studio.ownerUid) return;
  const nextUids = (studio.collaboratorUids || [owner.uid]).filter((id) => id !== removeUid);
  const nextMeta = (studio.collaboratorsMeta || []).filter((m) => m.uid !== removeUid);
  await updateDoc(doc(db, 'studios', studio.id), {
    collaboratorUids: nextUids,
    collaboratorsMeta: nextMeta,
    lastEditedBy: owner.name.slice(0, 120),
    updatedAt: serverTimestamp(),
  });
}

/* --- Focus Logs --- */
export function subscribeFocusLogs(uid: string, cb: (logs: FocusLog[]) => void): Unsubscribe {
  return onSnapshot(collection(db, 'users', uid, 'focusLogs'), (snap) => {
    const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FocusLog, 'id'>) }));
    cb(list);
  });
}

export async function getFocusLogsOnce(uid: string): Promise<FocusLog[]> {
  const snap = await getDocs(collection(db, 'users', uid, 'focusLogs'));
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FocusLog, 'id'>) }));
}

export async function recordCompletedFocusSession(
  user: CampusUser,
  minutes: number
): Promise<{ newStreak: number }> {
  const dateKey = todayYMD();
  const logRef = doc(db, 'users', user.uid, 'focusLogs', dateKey);
  const existing = await getDoc(logRef);
  if (existing.exists()) {
    await updateDoc(logRef, {
      minutes: increment(minutes),
      sessions: increment(1),
    });
  } else {
    await setDoc(logRef, {
      date: dateKey,
      minutes,
      sessions: 1,
    });
  }

  let nextStreak = user.streakDays || 0;
  if (user.lastFocusDate === dateKey) {
    nextStreak = Math.max(1, nextStreak);
  } else if (user.lastFocusDate === yesterdayYMD()) {
    nextStreak = nextStreak + 1;
  } else {
    nextStreak = 1;
  }

  await updateDoc(doc(db, 'users', user.uid), {
    focusMinutesTotal: increment(minutes),
    streakDays: nextStreak,
    lastFocusDate: dateKey,
  });

  return { newStreak: nextStreak };
}

/* =====================================================================
   PROJECTS (Private Vault + Public Portfolio)
   ===================================================================== */

export function subscribeMyProjects(uid: string, cb: (items: ProjectDoc[]) => void): Unsubscribe {
  const q = query(collection(db, 'projects'), where('ownerUid', '==', uid));
  return onSnapshot(q, (snap) => {
    const list = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ProjectDoc, 'id'>) }))
      .sort((a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt));
    cb(list);
  });
}

export async function getPublicPortfolioProjects(targetUid: string): Promise<ProjectDoc[]> {
  const q = query(collection(db, 'projects'), where('showInPortfolio', '==', true));
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<ProjectDoc, 'id'>) }))
    .filter((p) => p.ownerUid === targetUid)
    .sort((a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt));
}

export async function getProjectById(projectId: string): Promise<ProjectDoc | null> {
  const snap = await getDoc(doc(db, 'projects', projectId));
  if (!snap.exists()) return null;
  return { id: snap.id, ...(snap.data() as Omit<ProjectDoc, 'id'>) };
}

export async function createProject(
  project: Omit<ProjectDoc, 'id' | 'updatedAt'>
): Promise<string> {
  const ref = await addDoc(collection(db, 'projects'), {
    ...project,
    updatedAt: serverTimestamp(),
  });
  return ref.id;
}

export async function updateProject(id: string, patch: Partial<ProjectDoc>): Promise<void> {
  await updateDoc(doc(db, 'projects', id), {
    ...patch,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteProject(id: string): Promise<void> {
  await deleteDoc(doc(db, 'projects', id));
}

/* =====================================================================
   STUDENT LIBRARY (My Shelf + Public Campus Library)
   ===================================================================== */

export function subscribeMyLibrary(uid: string, cb: (items: LibraryItem[]) => void): Unsubscribe {
  const q = query(collection(db, 'libraryItems'), where('ownerUid', '==', uid));
  return onSnapshot(q, (snap) => {
    const list = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<LibraryItem, 'id'>) }))
      .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
    cb(list);
  });
}

export function subscribePublicCampusLibrary(cb: (items: LibraryItem[]) => void): Unsubscribe {
  const q = query(collection(db, 'libraryItems'), where('isPublic', '==', true));
  return onSnapshot(q, (snap) => {
    const list = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<LibraryItem, 'id'>) }))
      .sort((a, b) => b.upvotedBy.length - a.upvotedBy.length || toMillis(b.createdAt) - toMillis(a.createdAt));
    cb(list);
  });
}

export async function createLibraryItem(
  item: Omit<LibraryItem, 'id' | 'createdAt'>
): Promise<string> {
  const ref = await addDoc(collection(db, 'libraryItems'), {
    ...item,
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

export async function updateLibraryItem(id: string, patch: Partial<LibraryItem>): Promise<void> {
  await updateDoc(doc(db, 'libraryItems', id), { ...patch });
}

export async function deleteLibraryItem(id: string): Promise<void> {
  await deleteDoc(doc(db, 'libraryItems', id));
}

export async function toggleLibraryUpvote(
  itemId: string,
  uid: string,
  alreadyUpvoted: boolean
): Promise<void> {
  await updateDoc(doc(db, 'libraryItems', itemId), {
    upvotedBy: alreadyUpvoted ? arrayRemove(uid) : arrayUnion(uid),
  });
}

export async function savePublicLibraryItemToMyShelf(
  source: LibraryItem,
  user: CampusUser
): Promise<string> {
  const newId = await createLibraryItem({
    ownerUid: user.uid,
    ownerName: user.name,
    ownerHandle: user.handle,
    title: source.title,
    description: source.description,
    resourceType: source.resourceType,
    category: source.category,
    subjectId: null,
    fileUrl: source.fileUrl,
    contentMarkdown: source.contentMarkdown,
    isPublic: false,
    readingStatus: 'to_read',
    currentPage: 1,
    totalPages: source.totalPages || 1,
    clips: [],
    upvotedBy: [],
    savedCount: 0,
    clonedFromId: source.id,
  });

  await updateDoc(doc(db, 'libraryItems', source.id), {
    savedCount: increment(1),
  });

  return newId;
}

/* =====================================================================
   CAMPUS FEED, STUDENT BLOGS & COMMENTS
   ===================================================================== */

export function subscribeCampusPosts(cb: (posts: CampusPost[]) => void): Unsubscribe {
  return onSnapshot(collection(db, 'posts'), (snap) => {
    const list = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<CampusPost, 'id'>) }))
      .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
    cb(list);
  });
}

export async function createCampusPost(
  post: Omit<CampusPost, 'id' | 'createdAt'>
): Promise<string> {
  const ref = await addDoc(collection(db, 'posts'), {
    ...post,
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

export async function deleteCampusPost(postId: string): Promise<void> {
  await deleteDoc(doc(db, 'posts', postId));
}

export async function togglePostLike(
  postId: string,
  uid: string,
  alreadyLiked: boolean
): Promise<void> {
  await updateDoc(doc(db, 'posts', postId), {
    likedBy: alreadyLiked ? arrayRemove(uid) : arrayUnion(uid),
  });
}

export async function togglePostBookmark(
  postId: string,
  uid: string,
  alreadyBookmarked: boolean
): Promise<void> {
  await updateDoc(doc(db, 'posts', postId), {
    bookmarkedBy: alreadyBookmarked ? arrayRemove(uid) : arrayUnion(uid),
  });
}

export async function voteOnPostPoll(
  postId: string,
  currentOptions: PollOption[],
  optionId: string,
  uid: string
): Promise<void> {
  const nextOptions = currentOptions.map((opt) => {
    const cleaned = opt.voterUids.filter((id) => id !== uid);
    return opt.id === optionId ? { ...opt, voterUids: [...cleaned, uid] } : { ...opt, voterUids: cleaned };
  });
  await updateDoc(doc(db, 'posts', postId), {
    pollOptions: nextOptions,
  });
}

export function subscribePostComments(
  postId: string,
  cb: (comments: PostComment[]) => void
): Unsubscribe {
  return onSnapshot(collection(db, 'posts', postId, 'comments'), (snap) => {
    const list = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<PostComment, 'id'>) }))
      .sort((a, b) => toMillis(a.createdAt) - toMillis(b.createdAt));
    cb(list);
  });
}

export async function addPostComment(
  postId: string,
  user: CampusUser,
  content: string
): Promise<void> {
  await addDoc(collection(db, 'posts', postId, 'comments'), {
    authorUid: user.uid,
    authorName: user.name,
    authorHandle: user.handle,
    content,
    createdAt: serverTimestamp(),
  });
  await updateDoc(doc(db, 'posts', postId), {
    commentCount: increment(1),
  });
}

export async function deletePostComment(postId: string, commentId: string): Promise<void> {
  await deleteDoc(doc(db, 'posts', postId, 'comments', commentId));
  await updateDoc(doc(db, 'posts', postId), {
    commentCount: increment(-1),
  });
}

/* =====================================================================
   REAL-TIME STUDY ROOMS & DIRECT MESSAGES
   ===================================================================== */

export function subscribeMyChatRooms(uid: string, cb: (rooms: ChatRoom[]) => void): Unsubscribe {
  const q = query(collection(db, 'chats'), where('participantUids', 'array-contains', uid));
  return onSnapshot(q, (snap) => {
    const list = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ChatRoom, 'id'>) }))
      .sort((a, b) => toMillis(b.lastMessageAt) - toMillis(a.lastMessageAt));
    cb(list);
  });
}

export async function createOrFindDirectMessage(
  me: CampusUser,
  other: CampusUser,
  existingRooms: ChatRoom[]
): Promise<string> {
  const existing = existingRooms.find(
    (r) =>
      r.type === 'dm' &&
      r.participantUids.length === 2 &&
      r.participantUids.includes(me.uid) &&
      r.participantUids.includes(other.uid)
  );
  if (existing) return existing.id;

  const ref = await addDoc(collection(db, 'chats'), {
    type: 'dm',
    name: other.name,
    topic: null,
    participantUids: [me.uid, other.uid],
    participantsMeta: [
      { uid: me.uid, name: me.name, handle: me.handle },
      { uid: other.uid, name: other.name, handle: other.handle },
    ],
    lastMessageText: 'Direct message started',
    lastMessageAt: serverTimestamp(),
    createdBy: me.uid,
  });
  return ref.id;
}

export async function createStudyGroupRoom(params: {
  creator: CampusUser;
  name: string;
  topic: string;
  members: CampusUser[];
}): Promise<string> {
  const allUsers = [params.creator, ...params.members.filter((m) => m.uid !== params.creator.uid)];
  const participantsMeta: ChatParticipantMeta[] = allUsers.map((u) => ({
    uid: u.uid,
    name: u.name,
    handle: u.handle,
  }));

  const ref = await addDoc(collection(db, 'chats'), {
    type: 'study_group',
    name: params.name.trim(),
    topic: params.topic.trim() || null,
    participantUids: allUsers.map((u) => u.uid),
    participantsMeta,
    lastMessageText: `Study room "${params.name.trim()}" created`,
    lastMessageAt: serverTimestamp(),
    createdBy: params.creator.uid,
  });
  return ref.id;
}

export function subscribeChatMessages(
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

export async function sendChatMessage(params: {
  chatId: string;
  senderUid: string;
  senderName: string;
  content: string;
  isAi?: boolean;
  imageUrl?: string | null;
  sharedCard?: SharedCardPayload | null;
}): Promise<void> {
  await addDoc(collection(db, 'chats', params.chatId, 'messages'), {
    senderUid: params.senderUid,
    senderName: params.senderName,
    isAi: Boolean(params.isAi),
    content: params.content,
    imageUrl: params.imageUrl ?? null,
    sharedCard: params.sharedCard ?? null,
    createdAt: serverTimestamp(),
  });
  await updateDoc(doc(db, 'chats', params.chatId), {
    lastMessageText: params.isAi
      ? `AI: ${params.content.slice(0, 80)}`
      : params.sharedCard
        ? `Shared ${params.sharedCard.type}: ${params.sharedCard.title}`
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
