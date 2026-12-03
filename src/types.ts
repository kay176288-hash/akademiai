export type ThemeMode = 'light' | 'dark';

export type ColorPaletteId = 'crimson' | 'maritime' | 'midnight' | 'botanical' | 'indigo';

export type LanguageCode =
  | 'en'
  | 'es'
  | 'ar'
  | 'da'
  | 'de'
  | 'fr'
  | 'it'
  | 'tl'
  | 'hi'
  | 'nl'
  | 'pt'
  | 'cs'
  | 'pl'
  | 'he'
  | 'id'
  | 'ja'
  | 'ko'
  | 'zh'
  | 'ru'
  | 'el'
  | 'hr'
  | 'tr'
  | 'fa'
  | 'sv'
  | 'th';

export type QuickCreateAction =
  | 'new_task'
  | 'new_note'
  | 'new_event'
  | 'new_library'
  | 'new_project'
  | 'new_studio'
  | 'new_room';

export type CampusRoute =
  | 'command'
  | 'studio'
  | 'rooms'
  | 'community'
  | 'feed'
  | 'chat'
  | 'library'
  | 'calendar'
  | 'notes'
  | 'projects'
  | 'integrations'
  | 'profile'
  | 'admin';

export interface ConnectedAppsConfig {
  googleCalendarUrl?: string;
  githubUsername?: string;
  googleDriveUrl?: string;
  notionWorkspaceUrl?: string;
  lastCalendarSyncAt?: string;
}

export type SubjectColor = 'cobalt' | 'emerald' | 'amber' | 'orange' | 'slate';

export interface TestScoreItem {
  id: string;
  label: string;
  current: string;
  target: string;
}

export interface HonorItem {
  id: string;
  title: string;
  issuer: string;
  date: string;
}

export interface CampusUser {
  uid: string;
  name: string;
  handle: string;
  email: string;
  avatarUrl: string | null;
  bannerUrl?: string | null;
  bannerPreset?: string | null;
  bannerPositionY?: number;
  headline: string;
  bio: string;
  school: string;
  graduationYear: number;
  gpa: string;
  testScores: TestScoreItem[];
  honors: HonorItem[];
  connectedApps?: ConnectedAppsConfig;
  focusMinutesTotal: number;
  streakDays: number;
  lastFocusDate: string | null;
  onboardingCompleted: boolean;
  createdAt?: unknown;
}

export interface SubjectDoc {
  id: string;
  name: string;
  teacherOrSource: string;
  currentGrade: string;
  color: SubjectColor;
  createdAt?: unknown;
}

export interface NoteDoc {
  id: string;
  subjectId: string;
  title: string;
  contentMarkdown: string;
  tags: string[];
  linkedLibraryIds?: string[];
  updatedAt?: unknown;
}

export type TaskStatus = 'todo' | 'doing' | 'done';
export type TaskPriority = 'low' | 'medium' | 'high';

export interface TaskItem {
  id: string;
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null; // YYYY-MM-DD
  subjectId: string | null;
  projectId: string | null;
  createdAt?: unknown;
}

export type EventCategory =
  | 'class'
  | 'exam'
  | 'assignment'
  | 'university_deadline'
  | 'club'
  | 'focus_block';

export interface CalendarEvent {
  id: string;
  title: string;
  category: EventCategory;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  subjectId: string | null;
  linkedUniversityId: string | null;
  notes: string;
  completed: boolean;
}

export type DayOfWeek = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';

export interface TimetableSlot {
  id: string;
  dayOfWeek: DayOfWeek;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  subjectName: string;
  roomOrLink: string;
  color: SubjectColor;
}

export interface FocusLog {
  id: string; // YYYY-MM-DD
  date: string; // YYYY-MM-DD
  minutes: number;
  sessions: number;
}

export type ProjectCategory =
  | 'code'
  | 'research'
  | 'design'
  | 'presentation'
  | 'competition'
  | 'club';

export type ProjectStatus = 'idea' | 'building' | 'completed';

export interface ProjectLink {
  label: string;
  url: string;
}

export interface ProjectDoc {
  id: string;
  ownerUid: string;
  ownerName: string;
  ownerHandle: string;
  title: string;
  tagline: string;
  descriptionMarkdown: string;
  category: ProjectCategory;
  status: ProjectStatus;
  skills: string[];
  links: ProjectLink[];
  thumbnailUrl: string | null;
  thumbnailAspect?: 'auto' | '16:9' | '4:3' | '1:1';
  thumbnailFit?: 'contain' | 'cover';
  thumbnailPositionY?: number;
  showInPortfolio: boolean;
  updatedAt?: unknown;
}

export type LibraryResourceType =
  | 'pdf'
  | 'markdown_guide'
  | 'link'
  | 'video'
  | 'image'
  | 'cheat_sheet';

export type LibraryCategory =
  | 'Mathematics'
  | 'Economics'
  | 'Computer Science'
  | 'Languages & IELTS'
  | 'Sciences'
  | 'Admissions'
  | 'General';

export type ReadingStatus = 'to_read' | 'reading' | 'finished';

export interface LibraryClip {
  id: string;
  quote: string;
  note: string;
  pageRef: string;
  createdAt: string;
}

export interface LibraryItem {
  id: string;
  ownerUid: string;
  ownerName: string;
  ownerHandle: string;
  title: string;
  description: string;
  resourceType: LibraryResourceType;
  category: LibraryCategory;
  subjectId: string | null;
  fileUrl: string | null;
  contentMarkdown: string | null;
  isPublic: boolean;
  readingStatus: ReadingStatus;
  currentPage: number;
  totalPages: number;
  clips: LibraryClip[];
  upvotedBy: string[];
  savedCount: number;
  clonedFromId: string | null;
  createdAt?: unknown;
}

export type CampusCircle =
  | 'General Campus'
  | 'Admissions 2027'
  | 'CS & Builders'
  | 'Economics & Finance'
  | 'Study Tips'
  | 'Teammate Radar';

export type PostType = 'thought' | 'blog' | 'project_share' | 'study_question' | 'poll';

export interface PollOption {
  id: string;
  label: string;
  voterUids: string[];
}

export interface CampusPost {
  id: string;
  authorUid: string;
  authorName: string;
  authorHandle: string;
  authorBadge: string;
  circle: CampusCircle;
  type: PostType;
  title: string | null;
  contentMarkdown: string;
  coverImageUrl: string | null;
  attachedProjectId: string | null;
  attachedLibraryId: string | null;
  tags: string[];
  pollOptions: PollOption[] | null;
  likedBy: string[];
  bookmarkedBy: string[];
  commentCount: number;
  createdAt?: unknown;
}

export interface PostComment {
  id: string;
  authorUid: string;
  authorName: string;
  authorHandle: string;
  content: string;
  createdAt?: unknown;
}

export interface ChatParticipantMeta {
  uid: string;
  name: string;
  handle: string;
  avatarUrl?: string | null;
}

export type RoomBadgeColor = 'violet' | 'sky' | 'mint' | 'cobalt' | 'amber' | 'slate' | 'rose';

export interface RoomActiveCall {
  callId: string;
  startedByUid: string;
  startedByName: string;
  mode: 'voice' | 'video';
  participantUids: string[];
  startedAt?: unknown;
}

export interface ChatRoom {
  id: string;
  type: 'dm' | 'study_group';
  name: string;
  topic: string | null;
  participantUids: string[];
  participantsMeta: ChatParticipantMeta[];
  pendingInviteUids?: string[];
  pendingInvitesMeta?: ChatParticipantMeta[];
  lastMessageText: string;
  lastMessageAt?: unknown;
  lastMessageSenderUid?: string;
  lastMessageSenderName?: string;
  createdBy: string;
  isPublic?: boolean;
  roomCode?: string;
  roomColor?: RoomBadgeColor;
  channels?: string[];
  activeCall?: RoomActiveCall | null;
}

export interface SharedCardPayload {
  type: 'project' | 'note' | 'library' | 'event' | 'studio' | 'file';
  refId: string;
  title: string;
  subtitle: string;
  ownerUid?: string;
  ownerName?: string;
  ownerHandle?: string;
  fileUrl?: string | null;
  fileName?: string | null;
  fileType?: string | null;
  fileSize?: number | null;
  snapshot?: Record<string, unknown> | null;
}

export interface ChatMessage {
  id: string;
  senderUid: string;
  senderName: string;
  senderBadge?: string | null;
  isAi: boolean;
  isCallEvent?: boolean;
  channel?: string;
  pinned?: boolean;
  reactions?: Record<string, string[]>;
  content: string;
  imageUrl?: string | null;
  sharedCard: SharedCardPayload | null;
  createdAt?: unknown;
}

export type UserPresenceStatus = 'online' | 'idle' | 'dnd' | 'offline';

export interface UserPresence {
  uid: string;
  name: string;
  handle: string;
  avatarUrl: string | null;
  status: UserPresenceStatus;
  activityText: string;
  activeRoomId: string | null;
  lastSeenAt?: unknown;
}

export interface FriendshipParticipantMeta {
  uid: string;
  name: string;
  handle: string;
  avatarUrl?: string | null;
}

export interface FriendshipDoc {
  id: string;
  participantUids: string[];
  requesterUid: string;
  recipientUid: string;
  participantsMeta: FriendshipParticipantMeta[];
  status: 'pending' | 'accepted';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CallPeerReaction {
  id: string;
  emoji: string;
  senderName: string;
  createdAtMs: number;
}

export interface CallPeerDoc {
  uid: string;
  name: string;
  handle: string;
  avatarUrl: string | null;
  micMuted: boolean;
  cameraOn: boolean;
  screenSharing: boolean;
  sessionId?: string;
  lastPingAt?: unknown;
  lastReaction?: CallPeerReaction | null;
  joinedAt?: unknown;
}

export interface CallSignalDoc {
  id: string;
  fromUid: string;
  toUid: string;
  kind: 'offer' | 'answer' | 'ice';
  payload: string;
  sessionId?: string;
  createdAt?: unknown;
}

export interface InboxNotification {
  id: string;
  kind: 'message' | 'call' | 'friend_request' | 'studio_invite' | 'room_invite';
  title: string;
  body: string;
  senderName: string;
  senderAvatarUrl?: string | null;
  chatId?: string;
  studioId?: string;
  friendshipId?: string;
  createdAtMs: number;
  read: boolean;
}

/* ---------------- AI Provider & Diagnostics ---------------- */

export type AIProviderId = 'gemini' | 'openrouter' | 'groq';

export interface AISettings {
  geminiApiKey: string;
  openrouterApiKey: string;
  groqApiKey: string;
  geminiEnabled: boolean;
  openrouterEnabled: boolean;
  groqEnabled: boolean; // Disabled by default per spec
  groqCircuitBrokenUntil: number | null;
  lastActiveEngine: string;
}

export interface ProviderDiagnosticResult {
  provider: AIProviderId;
  label: string;
  model: string;
  status: 'online' | 'degraded' | 'offline' | 'disabled' | 'circuit_open';
  latencyMs: number | null;
  message: string;
  checkedAt: string;
}

export interface AIExecutionMeta {
  provider: 'gemini' | 'openrouter' | 'groq' | 'offline';
  model: string;
  latencyMs: number;
  usedFallback: boolean;
}

export interface AIExplainerPayload {
  contextTitle?: string;
  contextText?: string;
  presetPrompt?: string;
  mode?: 'text' | 'vision' | 'voice';
}

/* ---------------- Visual Study Studio ---------------- */

export type StudioMode = 'whiteboard' | 'mindmap' | 'flashcards';

export interface StudioMaterialRef {
  id: string;
  kind: 'note' | 'library' | 'custom';
  refId?: string;
  title: string;
  excerpt: string;
}

export interface WhiteboardStroke {
  id: string;
  tool: 'pen' | 'highlighter';
  color: string;
  width: number;
  points: Array<{ x: number; y: number }>;
}

export type WhiteboardCardColor = 'yellow' | 'rose' | 'mint' | 'sky' | 'violet' | 'slate';

export interface WhiteboardItem {
  id: string;
  kind: 'sticky' | 'text' | 'rect' | 'arrow' | 'ai_card';
  x: number;
  y: number;
  w: number;
  h: number;
  text: string;
  title?: string;
  color: WhiteboardCardColor;
  endX?: number;
  endY?: number;
}

export type MindmapNodeColor = 'brand' | 'cobalt' | 'amber' | 'violet' | 'emerald' | 'slate';

export interface MindmapNode {
  id: string;
  parentId: string | null;
  label: string;
  notes?: string;
  x: number;
  y: number;
  color: MindmapNodeColor;
}

export type FlashcardMastery = 'new' | 'learning' | 'review' | 'mastered';

export interface StudioFlashcard {
  id: string;
  front: string;
  back: string;
  topic: string;
  sourceLabel?: string;
  linkedNodeId?: string | null;
  mastery: FlashcardMastery;
  intervalLabel?: string;
  flagged?: boolean;
  personalNote?: string;
}

export interface StudioCollaboratorMeta {
  uid: string;
  name: string;
  handle: string;
  avatarUrl?: string | null;
}

export interface StudioWorkspace {
  id: string;
  ownerUid?: string;
  collaboratorUids?: string[];
  collaboratorsMeta?: StudioCollaboratorMeta[];
  pendingInviteUids?: string[];
  pendingInvitesMeta?: StudioCollaboratorMeta[];
  lastEditedBy?: string;
  title: string;
  subjectId: string | null;
  subjectName: string;
  materials: StudioMaterialRef[];
  strokes: WhiteboardStroke[];
  items: WhiteboardItem[];
  mindmapNodes: MindmapNode[];
  flashcards: StudioFlashcard[];
  _legacyPath?: boolean;
  updatedAt?: unknown;
  createdAt?: unknown;
}
