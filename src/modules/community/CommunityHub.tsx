import {
  Award,
  BarChart3,
  Bookmark,
  BookOpen,
  Compass,
  ExternalLink,
  FileText,
  FolderKanban,
  Globe,
  GraduationCap,
  Hash,
  HelpCircle,
  Home,
  Image as ImageIcon,
  Loader2,
  MessageCircle,
  MessageSquare,
  Plus,
  Search,
  Send,
  Share2,
  Sparkles,
  ThumbsUp,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { MarkdownView } from '../../components/MarkdownView';
import { polishStudentBlog } from '../../services/aiEngine';
import {
  addPostComment,
  createCampusPost,
  createOrFindDirectMessage,
  deleteCampusPost,
  deletePostComment,
  getProjectById,
  searchRegisteredStudents,
  sendChatMessage,
  subscribePostComments,
  togglePostBookmark,
  togglePostLike,
  toMillis,
  voteOnPostPoll,
} from '../../services/firestoreService';
import { uploadSparkSafeImage } from '../../services/mediaService';
import { useCampusStore } from '../../store/useCampusStore';
import type {
  CampusCircle,
  CampusPost,
  CampusUser,
  PollOption,
  PostComment,
  PostType,
  ProjectDoc,
} from '../../types';
import { StudyRoomsChat } from '../chat/StudyRoomsChat';
import { FloatingMiniChat } from './FloatingMiniChat';

const CIRCLES: Array<{ id: 'All Campus' | CampusCircle; label: string }> = [
  { id: 'All Campus', label: 'All Campus' },
  { id: 'General Campus', label: 'General Campus' },
  { id: 'Admissions 2027', label: 'Admissions 2027' },
  { id: 'CS & Builders', label: 'CS & Builders' },
  { id: 'Economics & Finance', label: 'Economics & Finance' },
  { id: 'Study Tips', label: 'Study Tips' },
  { id: 'Teammate Radar', label: 'Teammate Radar' },
];

function formatRelativeTime(ms: number): string {
  if (!ms) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function getInitials(name: string): string {
  return (name || 'S')
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function UserAvatar({
  name,
  avatarUrl,
  size = 'md',
}: {
  name: string;
  avatarUrl?: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}) {
  const dims =
    size === 'sm'
      ? 'h-7 w-7 text-[10.5px]'
      : size === 'lg'
        ? 'h-12 w-12 text-[15px]'
        : size === 'xl'
          ? 'h-16 w-16 text-[19px]'
          : 'h-10 w-10 text-[13px]';

  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        className={`${dims} shrink-0 rounded-full border border-subtle object-cover`}
      />
    );
  }
  return (
    <div
      className={`${dims} flex shrink-0 items-center justify-center rounded-full bg-[var(--accent-cobalt)] font-display font-bold text-white`}
    >
      {getInitials(name)}
    </div>
  );
}

/* =====================================================================
   INLINE THREADED COMMENTS PANEL (Facebook / LinkedIn style)
   ===================================================================== */
function PostCommentsPanel({
  postId,
  usersByUid,
}: {
  postId: string;
  usersByUid: Map<string, CampusUser>;
}) {
  const { authUid, userProfile, openPublicProfile } = useCampusStore();
  const [comments, setComments] = useState<PostComment[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const unsub = subscribePostComments(postId, setComments);
    return () => unsub();
  }, [postId]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile || !draft.trim()) return;
    setSending(true);
    try {
      await addPostComment(postId, userProfile, draft.trim());
      setDraft('');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="mt-3 space-y-3 border-t border-subtle pt-3.5">
      {/* Write a comment bar first (LinkedIn style) */}
      <form onSubmit={handleSend} className="flex items-center gap-2.5">
        <UserAvatar
          name={userProfile?.name || 'Student'}
          avatarUrl={userProfile?.avatarUrl}
          size="sm"
        />
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Add a comment..."
          className="flex-1 rounded-full border border-subtle bg-canvas px-3.5 py-2 text-[12.5px] text-primary placeholder:text-muted focus:border-[var(--accent-cobalt)] focus:outline-none"
        />
        <button
          type="submit"
          disabled={sending || !draft.trim()}
          className="flex h-8 items-center gap-1 rounded-full bg-[var(--accent-cobalt)] px-3.5 text-[12px] font-semibold text-white disabled:opacity-45"
        >
          {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3 w-3" />}
          <span>Reply</span>
        </button>
      </form>

      {comments.length === 0 ? (
        <p className="py-1 text-center text-[12px] text-muted">
          Be the first to comment on this post.
        </p>
      ) : (
        <div className="space-y-2.5">
          {comments.map((c) => {
            const authorUser = usersByUid.get(c.authorUid);
            return (
              <div key={c.id} className="group flex items-start gap-2.5">
                <button onClick={() => openPublicProfile(c.authorHandle)}>
                  <UserAvatar name={c.authorName} avatarUrl={authorUser?.avatarUrl} size="sm" />
                </button>
                <div className="min-w-0 flex-1 rounded-2xl bg-canvas px-3.5 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      onClick={() => openPublicProfile(c.authorHandle)}
                      className="text-left text-[12.5px] font-bold text-primary hover:text-[var(--accent-cobalt)] hover:underline"
                    >
                      {c.authorName}{' '}
                      <span className="font-mono text-[10.5px] font-normal text-muted">
                        @{c.authorHandle}
                      </span>
                    </button>
                    <div className="flex items-center gap-2">
                      <span className="text-[10.5px] text-muted">
                        {formatRelativeTime(toMillis(c.createdAt))}
                      </span>
                      {c.authorUid === authUid && (
                        <button
                          onClick={() => void deletePostComment(postId, c.id)}
                          className="text-muted opacity-0 hover:text-[var(--accent-rose)] group-hover:opacity-100"
                          title="Delete comment"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="mt-0.5 whitespace-pre-wrap text-[13px] leading-relaxed text-secondary">
                    {c.content}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* =====================================================================
   ATTACHED PROJECT SHOWCASE CARD INSIDE POSTS
   ===================================================================== */
function AttachedProjectCard({ projectId }: { projectId: string }) {
  const { myProjects, openPublicProfile } = useCampusStore();
  const [project, setProject] = useState<ProjectDoc | null>(
    () => myProjects.find((p) => p.id === projectId) ?? null
  );

  useEffect(() => {
    const local = myProjects.find((p) => p.id === projectId);
    if (local) {
      setProject(local);
      return;
    }
    let cancelled = false;
    void getProjectById(projectId).then((res) => {
      if (!cancelled) setProject(res);
    });
    return () => {
      cancelled = true;
    };
  }, [projectId, myProjects]);

  if (!project) return null;

  return (
    <div className="mt-3 overflow-hidden rounded-2xl border border-subtle bg-canvas">
      {project.thumbnailUrl && (
        <img
          src={project.thumbnailUrl}
          alt={project.title}
          className="max-h-56 w-full border-b border-subtle object-cover"
        />
      )}
      <div className="p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--accent-cobalt)]">
            <FolderKanban className="h-3.5 w-3.5" />
            <span>{project.category} Project</span>
          </span>
          <span className="rounded-full bg-[var(--accent-emerald-soft)] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[var(--accent-emerald)]">
            {project.status}
          </span>
        </div>
        <h4 className="mt-1.5 font-display text-[15.5px] font-bold text-primary">
          {project.title}
        </h4>
        {project.tagline && (
          <p className="mt-0.5 text-[12.5px] text-secondary">{project.tagline}</p>
        )}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {project.skills.slice(0, 5).map((s) => (
              <span
                key={s}
                className="rounded-md border border-subtle bg-surface px-2 py-0.5 font-mono text-[10.5px] text-secondary"
              >
                {s}
              </span>
            ))}
          </div>
          <div className="flex items-center gap-3">
            {project.links[0] && (
              <a
                href={project.links[0].url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 text-[12px] font-semibold text-[var(--accent-cobalt)] hover:underline"
              >
                <span>{project.links[0].label || 'Open Link'}</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
            <button
              onClick={() => openPublicProfile(project.ownerHandle)}
              className="text-[12px] font-semibold text-secondary hover:text-primary"
            >
              Portfolio →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* =====================================================================
   UNIFIED FACEBOOK + LINKEDIN COMMUNITY HUB
   ===================================================================== */
export function CommunityHub() {
  const {
    authUid,
    userProfile,
    posts,
    chatRooms,
    myProjects,
    myLibrary,
    publicLibrary,
    pendingShareProjectId,
    setPendingShareProjectId,
    communitySubTab,
    setCommunitySubTab,
    setActiveChatId,
    setActiveLibraryItemId,
    navigate,
    openPublicProfile,
    aiSettings,
    tripGroqCircuitBreaker,
    pushToast,
  } = useCampusStore();

  // Directory of real registered students from Firestore (for Network tab, avatars & instant DMs)
  const [directoryUsers, setDirectoryUsers] = useState<CampusUser[]>([]);
  const [loadingDirectory, setLoadingDirectory] = useState(false);

  // Feed filters & search
  const [activeCircle, setActiveCircle] = useState<'All Campus' | CampusCircle>('All Campus');
  const [typeFilter, setTypeFilter] = useState<'all' | PostType>('all');
  const [sortBy, setSortBy] = useState<'latest' | 'top'>('latest');
  const [searchQuery, setSearchQuery] = useState('');
  const [tagFilter, setTagFilter] = useState<string | null>(null);

  // Expanded comments, share popover, and photo lightbox
  const [openCommentsId, setOpenCommentsId] = useState<string | null>(null);
  const [sharePostId, setSharePostId] = useState<string | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  // Floating Mini Chat Dock (Facebook / LinkedIn Messenger popout)
  const [floatingChatId, setFloatingChatId] = useState<string | null>(null);

  // Rich Composer State (Facebook + LinkedIn modal/inline card)
  const [composerOpen, setComposerOpen] = useState(false);
  const [postType, setPostType] = useState<PostType>('thought');
  const [circle, setCircle] = useState<CampusCircle>('General Campus');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [tagsRaw, setTagsRaw] = useState('');
  const [coverImageUrl, setCoverImageUrl] = useState<string | null>(null);
  const [attachedProjectId, setAttachedProjectId] = useState<string>('');
  const [attachedLibraryId, setAttachedLibraryId] = useState<string>('');
  const [pollDrafts, setPollDrafts] = useState<string[]>(['', '']);
  const [publishing, setPublishing] = useState(false);
  const [polishing, setPolishing] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const coverRef = useRef<HTMLInputElement>(null);

  // Load real registered students directory once
  useEffect(() => {
    if (!authUid) return;
    let cancelled = false;
    setLoadingDirectory(true);
    void searchRegisteredStudents('')
      .then((list) => {
        if (!cancelled) setDirectoryUsers(list);
      })
      .finally(() => {
        if (!cancelled) setLoadingDirectory(false);
      });
    return () => {
      cancelled = true;
    };
  }, [authUid]);

  // Pre-fill composer if triggered via "Share to Community" from Project Vault
  useEffect(() => {
    if (!pendingShareProjectId) return;
    const proj = myProjects.find((p) => p.id === pendingShareProjectId);
    if (proj) {
      setCommunitySubTab('feed');
      setPostType('project_share');
      setTitle(`Sharing my project: ${proj.title}`);
      setContent(
        proj.tagline
          ? `${proj.tagline}\n\nWould love feedback or collaborators from campus!`
          : 'Just shipped a new project in my Portfolio—would love your thoughts!'
      );
      setAttachedProjectId(proj.id);
      setCircle('CS & Builders');
      setComposerOpen(true);
    }
    setPendingShareProjectId(null);
  }, [pendingShareProjectId, myProjects, setPendingShareProjectId, setCommunitySubTab]);

  // Escape closes lightbox
  useEffect(() => {
    if (!lightboxUrl) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxUrl(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxUrl]);

  const usersByUid = useMemo(() => {
    const map = new Map<string, CampusUser>();
    directoryUsers.forEach((u) => map.set(u.uid, u));
    if (userProfile) map.set(userProfile.uid, userProfile);
    return map;
  }, [directoryUsers, userProfile]);

  const otherStudents = useMemo(
    () => directoryUsers.filter((u) => u.uid !== authUid),
    [directoryUsers, authUid]
  );

  const filteredNetworkStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return otherStudents;
    return otherStudents.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.handle.toLowerCase().includes(q) ||
        u.school.toLowerCase().includes(q) ||
        u.headline.toLowerCase().includes(q)
    );
  }, [otherStudents, searchQuery]);

  const allLibraryMap = useMemo(() => {
    const map = new Map<string, { title: string; category: string }>();
    [...myLibrary, ...publicLibrary].forEach((item) =>
      map.set(item.id, { title: item.title, category: item.category })
    );
    return map;
  }, [myLibrary, publicLibrary]);

  const circleCounts = useMemo(() => {
    const counts = new Map<string, number>();
    counts.set('All Campus', posts.length);
    posts.forEach((p) => counts.set(p.circle, (counts.get(p.circle) ?? 0) + 1));
    return counts;
  }, [posts]);

  const trendingTags = useMemo(() => {
    const freq = new Map<string, number>();
    posts.forEach((p) => {
      p.tags.forEach((t) => {
        const clean = t.toLowerCase();
        freq.set(clean, (freq.get(clean) ?? 0) + 1);
      });
    });
    return Array.from(freq.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);
  }, [posts]);

  const savedPosts = useMemo(
    () => (authUid ? posts.filter((p) => p.bookmarkedBy.includes(authUid)) : []),
    [posts, authUid]
  );

  const myPostCount = useMemo(
    () => (authUid ? posts.filter((p) => p.authorUid === authUid).length : 0),
    [posts, authUid]
  );

  const visibleFeedPosts = useMemo(() => {
    const base = communitySubTab === 'saved' ? savedPosts : posts;
    const q = searchQuery.trim().toLowerCase();

    const filtered = base.filter((p) => {
      if (communitySubTab === 'feed' && activeCircle !== 'All Campus' && p.circle !== activeCircle) {
        return false;
      }
      if (communitySubTab === 'feed' && typeFilter !== 'all' && p.type !== typeFilter) {
        return false;
      }
      if (tagFilter && !p.tags.some((t) => t.toLowerCase() === tagFilter.toLowerCase())) {
        return false;
      }
      if (!q) return true;
      return (
        (p.title || '').toLowerCase().includes(q) ||
        p.contentMarkdown.toLowerCase().includes(q) ||
        p.authorName.toLowerCase().includes(q) ||
        p.authorHandle.toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q))
      );
    });

    if (sortBy === 'top') {
      return [...filtered].sort(
        (a, b) => b.likedBy.length + b.commentCount - (a.likedBy.length + a.commentCount)
      );
    }
    return filtered;
  }, [posts, savedPosts, communitySubTab, activeCircle, typeFilter, tagFilter, searchQuery, sortBy]);

  const floatingRoom = useMemo(
    () => chatRooms.find((r) => r.id === floatingChatId) ?? null,
    [chatRooms, floatingChatId]
  );

  /* ---- Composer Actions ---- */
  const openComposerMode = (mode: PostType, triggerPhotoPicker = false) => {
    setPostType(mode);
    setComposerOpen(true);
    if (triggerPhotoPicker) {
      window.setTimeout(() => coverRef.current?.click(), 80);
    }
  };

  const handleUploadCover = async (file: File) => {
    if (!authUid) return;
    setUploadingCover(true);
    try {
      const res = await uploadSparkSafeImage(file, `community/${authUid}/${Date.now()}_${file.name}`);
      setCoverImageUrl(res.url);
    } catch (err) {
      pushToast({
        title: 'Photo upload failed',
        detail: err instanceof Error ? err.message : 'Try another image.',
        tone: 'error',
      });
    } finally {
      setUploadingCover(false);
    }
  };

  const handlePolishDraft = async () => {
    if (!content.trim()) return;
    setPolishing(true);
    try {
      const res = await polishStudentBlog(
        title || 'Student Post',
        content,
        aiSettings,
        tripGroqCircuitBreaker
      );
      setContent(res.data);
      pushToast({ title: 'Draft polished with Co-Pilot!', tone: 'success' });
    } catch (err) {
      pushToast({
        title: 'Could not polish draft',
        detail: err instanceof Error ? err.message : 'Please try again.',
        tone: 'warning',
      });
    } finally {
      setPolishing(false);
    }
  };

  const handlePublishPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUid || !userProfile) return;
    if (!content.trim() && !coverImageUrl && postType !== 'poll') return;

    let pollOptions: PollOption[] | null = null;
    if (postType === 'poll') {
      const cleanOpts = pollDrafts.map((s) => s.trim()).filter(Boolean);
      if (cleanOpts.length < 2) {
        pushToast({ title: 'Add at least 2 poll options', tone: 'warning' });
        return;
      }
      pollOptions = cleanOpts.map((label, idx) => ({
        id: `opt_${idx + 1}`,
        label,
        voterUids: [],
      }));
    }

    setPublishing(true);
    try {
      const tags = tagsRaw
        .split(/[\s,]+/)
        .map((t) => t.replace(/^#/, '').trim())
        .filter(Boolean)
        .slice(0, 6);

      await createCampusPost({
        authorUid: authUid,
        authorName: userProfile.name,
        authorHandle: userProfile.handle,
        authorBadge:
          userProfile.headline ||
          (userProfile.school
            ? `${userProfile.school} '${String(userProfile.graduationYear).slice(-2)}`
            : 'Student'),
        circle,
        type: postType,
        title: title.trim() || null,
        contentMarkdown: content.trim(),
        coverImageUrl,
        attachedProjectId: attachedProjectId || null,
        attachedLibraryId: attachedLibraryId || null,
        tags,
        pollOptions,
        likedBy: [],
        bookmarkedBy: [],
        commentCount: 0,
      });

      setTitle('');
      setContent('');
      setTagsRaw('');
      setCoverImageUrl(null);
      setAttachedProjectId('');
      setAttachedLibraryId('');
      setPollDrafts(['', '']);
      setComposerOpen(false);
      setCommunitySubTab('feed');
      pushToast({ title: 'Published to Community!', tone: 'success' });
    } catch (err) {
      pushToast({
        title: 'Could not publish post',
        detail: err instanceof Error ? err.message : 'Please check your connection.',
        tone: 'error',
      });
    } finally {
      setPublishing(false);
    }
  };

  /* ---- Social Messaging Shortcuts ---- */
  const handleQuickMessageStudent = async (target: CampusUser) => {
    if (!userProfile) return;
    const chatId = await createOrFindDirectMessage(userProfile, target, chatRooms);
    setActiveChatId(chatId);
    if (communitySubTab === 'feed') {
      setFloatingChatId(chatId);
    } else {
      setCommunitySubTab('messages');
    }
  };

  const handleSharePostToChat = async (post: CampusPost, chatId: string) => {
    if (!authUid || !userProfile) return;
    const snippet = post.title
      ? `Shared Community post: "${post.title}" by @${post.authorHandle}`
      : `Shared a Community post by @${post.authorHandle}: "${post.contentMarkdown.slice(0, 90)}"`;
    await sendChatMessage({
      chatId,
      senderUid: authUid,
      senderName: userProfile.name,
      content: snippet,
    });
    setSharePostId(null);
    pushToast({ title: 'Shared to chat!', tone: 'success' });
  };

  const getRoomLabel = (room: (typeof chatRooms)[number]) => {
    if (room.type === 'study_group') return room.name;
    return room.participantsMeta.find((p) => p.uid !== authUid)?.name || room.name;
  };

  /* ---- Reusable Post Card Renderer (Used in Feed & Saved tabs) ---- */
  const renderPostCard = (post: CampusPost) => {
    const authorUser = usersByUid.get(post.authorUid);
    const liked = Boolean(authUid && post.likedBy.includes(authUid));
    const saved = Boolean(authUid && post.bookmarkedBy.includes(authUid));
    const commentsOpen = openCommentsId === post.id;
    const attachedLib = post.attachedLibraryId ? allLibraryMap.get(post.attachedLibraryId) : null;
    const totalPollVotes = post.pollOptions
      ? post.pollOptions.reduce((sum, o) => sum + o.voterUids.length, 0)
      : 0;

    return (
      <article key={post.id} className="axiom-card overflow-hidden">
        <div className="p-5 pb-3">
          {/* Author Header (LinkedIn / Facebook Style) */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-3">
              <button onClick={() => openPublicProfile(post.authorHandle)}>
                <UserAvatar
                  name={post.authorName}
                  avatarUrl={authorUser?.avatarUrl}
                  size="md"
                />
              </button>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    onClick={() => openPublicProfile(post.authorHandle)}
                    className="font-display text-[14.5px] font-bold text-primary hover:text-[var(--accent-cobalt)] hover:underline"
                  >
                    {post.authorName}
                  </button>
                  <span className="font-mono text-[11px] text-muted">@{post.authorHandle}</span>
                  <span className="rounded-full bg-[var(--accent-cobalt-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--accent-cobalt)]">
                    {post.circle}
                  </span>
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12px] text-secondary">
                  {post.authorBadge && <span className="truncate">{post.authorBadge}</span>}
                  <span>·</span>
                  <span className="text-muted">{formatRelativeTime(toMillis(post.createdAt))}</span>
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              {post.type === 'study_question' && (
                <span className="rounded-full bg-[var(--accent-amber-soft)] px-2.5 py-0.5 text-[10.5px] font-bold text-[var(--accent-amber)]">
                  Question
                </span>
              )}
              {post.type === 'blog' && (
                <span className="rounded-full bg-[var(--accent-violet-soft)] px-2.5 py-0.5 text-[10.5px] font-bold text-[var(--accent-violet)]">
                  Article
                </span>
              )}
              {post.authorUid !== authUid && authorUser && (
                <button
                  onClick={() => void handleQuickMessageStudent(authorUser)}
                  className="rounded-lg p-1.5 text-secondary hover:bg-elevated hover:text-[var(--accent-cobalt)]"
                  title={`Message ${post.authorName}`}
                >
                  <MessageSquare className="h-4 w-4" />
                </button>
              )}
              {post.authorUid === authUid && (
                <button
                  onClick={() => void deleteCampusPost(post.id)}
                  className="rounded-lg p-1.5 text-muted hover:bg-[var(--accent-rose-soft)] hover:text-[var(--accent-rose)]"
                  title="Delete post"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {/* Post Title & Markdown Body */}
          {post.title && (
            <h3 className="mt-3 font-display text-[17.5px] font-bold leading-snug text-primary">
              {post.title}
            </h3>
          )}
          {post.contentMarkdown && (
            <div className="mt-2">
              <MarkdownView content={post.contentMarkdown} className="text-[14px] leading-relaxed" />
            </div>
          )}

          {/* Hashtags */}
          {post.tags.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {post.tags.map((tag) => (
                <button
                  key={tag}
                  onClick={() => setTagFilter((cur) => (cur === tag ? null : tag))}
                  className="text-[12px] font-semibold text-[var(--accent-cobalt)] hover:underline"
                >
                  #{tag}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Full-bleed Photo Attachment (Facebook / LinkedIn style) */}
        {post.coverImageUrl && (
          <button
            type="button"
            onClick={() => setLightboxUrl(post.coverImageUrl!)}
            className="block w-full overflow-hidden border-y border-subtle bg-canvas"
          >
            <img
              src={post.coverImageUrl}
              alt={post.title || 'Community post photo'}
              className="max-h-[440px] w-full object-cover transition-transform duration-200 hover:scale-[1.005]"
            />
          </button>
        )}

        <div className="px-5 pb-3 pt-2">
          {/* Attached Project Card */}
          {post.attachedProjectId && <AttachedProjectCard projectId={post.attachedProjectId} />}

          {/* Attached Library Resource Card */}
          {post.attachedLibraryId && attachedLib && (
            <button
              onClick={() => {
                setActiveLibraryItemId(post.attachedLibraryId!);
                navigate('library');
              }}
              className="mt-3 flex w-full items-center gap-3 rounded-2xl border border-subtle bg-canvas p-3.5 text-left transition-colors hover:border-[var(--accent-cobalt)]"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]">
                <BookOpen className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--accent-cobalt)]">
                  Study Library · {attachedLib.category}
                </div>
                <div className="truncate text-[13.5px] font-bold text-primary">
                  {attachedLib.title}
                </div>
              </div>
              <ExternalLink className="h-4 w-4 shrink-0 text-muted" />
            </button>
          )}

          {/* Interactive Live Poll */}
          {post.pollOptions && post.pollOptions.length > 0 && (
            <div className="mt-3 space-y-2 rounded-2xl border border-subtle bg-canvas p-4">
              {post.pollOptions.map((opt) => {
                const voted = Boolean(authUid && opt.voterUids.includes(authUid));
                const pct = totalPollVotes
                  ? Math.round((opt.voterUids.length / totalPollVotes) * 100)
                  : 0;
                return (
                  <button
                    key={opt.id}
                    onClick={() =>
                      authUid && void voteOnPostPoll(post.id, post.pollOptions!, opt.id, authUid)
                    }
                    className={`relative w-full overflow-hidden rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                      voted
                        ? 'border-[var(--accent-cobalt)] bg-surface'
                        : 'border-subtle bg-surface hover:border-strong'
                    }`}
                  >
                    <div
                      className="pointer-events-none absolute inset-y-0 left-0 bg-[var(--accent-cobalt-soft)] transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                    <div className="relative flex items-center justify-between gap-2 text-[13px]">
                      <span className={`font-semibold ${voted ? 'text-[var(--accent-cobalt)]' : 'text-primary'}`}>
                        {voted ? '✓ ' : ''}
                        {opt.label}
                      </span>
                      <span className="font-mono text-[11.5px] font-bold text-secondary">
                        {pct}%
                      </span>
                    </div>
                  </button>
                );
              })}
              <div className="pt-0.5 text-[11.5px] text-muted">
                {totalPollVotes} vote{totalPollVotes === 1 ? '' : 's'} · live results
              </div>
            </div>
          )}

          {/* Engagement Counts Strip */}
          {(post.likedBy.length > 0 || post.commentCount > 0) && (
            <div className="mt-3 flex items-center justify-between text-[12px] text-secondary">
              <span className="flex items-center gap-1.5">
                {post.likedBy.length > 0 && (
                  <>
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--accent-cobalt)] text-white">
                      <ThumbsUp className="h-2.5 w-2.5 fill-current" />
                    </span>
                    <span>
                      {post.likedBy.length} {post.likedBy.length === 1 ? 'like' : 'likes'}
                    </span>
                  </>
                )}
              </span>
              {post.commentCount > 0 && (
                <button
                  onClick={() => setOpenCommentsId(commentsOpen ? null : post.id)}
                  className="hover:text-primary hover:underline"
                >
                  {post.commentCount} comment{post.commentCount === 1 ? '' : 's'}
                </button>
              )}
            </div>
          )}

          {/* 4-Button Facebook/LinkedIn Action Bar */}
          <div className="relative mt-2.5 grid grid-cols-4 gap-1 border-t border-subtle pt-1.5">
            <button
              onClick={() => authUid && void togglePostLike(post.id, authUid, liked)}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-[12.5px] font-semibold transition-colors ${
                liked
                  ? 'bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]'
                  : 'text-secondary hover:bg-elevated hover:text-primary'
              }`}
            >
              <ThumbsUp className={`h-4 w-4 ${liked ? 'fill-current' : ''}`} />
              <span>{liked ? 'Liked' : 'Like'}</span>
            </button>

            <button
              onClick={() => setOpenCommentsId(commentsOpen ? null : post.id)}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-[12.5px] font-semibold transition-colors ${
                commentsOpen
                  ? 'bg-elevated text-primary'
                  : 'text-secondary hover:bg-elevated hover:text-primary'
              }`}
            >
              <MessageCircle className="h-4 w-4" />
              <span>Comment</span>
            </button>

            <button
              onClick={() => authUid && void togglePostBookmark(post.id, authUid, saved)}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-[12.5px] font-semibold transition-colors ${
                saved
                  ? 'bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]'
                  : 'text-secondary hover:bg-elevated hover:text-primary'
              }`}
            >
              <Bookmark className={`h-4 w-4 ${saved ? 'fill-current' : ''}`} />
              <span>{saved ? 'Saved' : 'Save'}</span>
            </button>

            <button
              onClick={() => setSharePostId(sharePostId === post.id ? null : post.id)}
              className="flex items-center justify-center gap-1.5 rounded-xl py-2 text-[12.5px] font-semibold text-secondary transition-colors hover:bg-elevated hover:text-primary"
            >
              <Share2 className="h-4 w-4" />
              <span>Share</span>
            </button>

            {/* Share Popover (Copy or Send to Study Room/DM) */}
            {sharePostId === post.id && (
              <div className="axiom-panel absolute bottom-12 right-0 z-20 w-64 space-y-2 p-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11.5px] font-bold text-primary">Share Post</span>
                  <button onClick={() => setSharePostId(null)}>
                    <X className="h-3.5 w-3.5 text-muted" />
                  </button>
                </div>
                <button
                  onClick={() => {
                    const txt = `${post.title ? `${post.title} — ` : ''}${post.contentMarkdown.slice(
                      0,
                      140
                    )} (via akademiai @${post.authorHandle})`;
                    void navigator.clipboard?.writeText(txt);
                    setSharePostId(null);
                    pushToast({ title: 'Copied post snippet to clipboard', tone: 'success' });
                  }}
                  className="w-full rounded-lg border border-subtle bg-canvas px-3 py-1.5 text-left text-[12px] font-semibold text-primary hover:border-strong"
                >
                  Copy Post Snippet
                </button>
                {chatRooms.length > 0 && (
                  <div className="space-y-1 border-t border-subtle pt-2">
                    <div className="text-[10.5px] font-semibold uppercase text-muted">
                      Send to Chat
                    </div>
                    {chatRooms.slice(0, 4).map((r) => (
                      <button
                        key={r.id}
                        onClick={() => void handleSharePostToChat(post, r.id)}
                        className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-[12px] font-medium text-primary hover:bg-elevated"
                      >
                        <span className="truncate">{getRoomLabel(r)}</span>
                        <Send className="h-3 w-3 shrink-0 text-[var(--accent-cobalt)]" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {commentsOpen && <PostCommentsPanel postId={post.id} usersByUid={usersByUid} />}
        </div>
      </article>
    );
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 px-4 py-5 pb-16 sm:px-6">
      {/* =================================================================
          TOP FACEBOOK / LINKEDIN COMMUNITY SUB-NAVIGATION BAR
         ================================================================= */}
      <div className="axiom-card flex flex-wrap items-center justify-between gap-3 px-3 py-2 sm:px-4">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: 'feed', label: 'Home Feed', icon: Home, badge: undefined },
              {
                id: 'network',
                label: 'Network',
                icon: Users,
                badge: otherStudents.length || undefined,
              },
              {
                id: 'messages',
                label: 'Messages',
                icon: MessageSquare,
                badge: chatRooms.length || undefined,
              },
              {
                id: 'saved',
                label: 'Saved',
                icon: Bookmark,
                badge: savedPosts.length || undefined,
              },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = communitySubTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setCommunitySubTab(t.id)}
                className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-[13px] font-semibold transition-all duration-150 active:scale-[0.98] ${
                  active
                    ? 'bg-[var(--accent-cobalt)] text-white shadow-xs'
                    : 'text-secondary hover:bg-[var(--accent-cobalt-soft)]/60 hover:text-[var(--accent-cobalt)] hover:shadow-2xs'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{t.label}</span>
                {t.badge !== undefined && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-elevated text-secondary'
                    }`}
                  >
                    {t.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {communitySubTab !== 'messages' && (
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                communitySubTab === 'network'
                  ? 'Search classmates, school, @handle...'
                  : 'Search posts, articles, #tags...'
              }
              className="w-full rounded-xl border border-subtle bg-canvas py-1.5 pl-9 pr-3 text-[12.5px] text-primary placeholder:text-muted focus:border-[var(--accent-cobalt)] focus:outline-none"
            />
          </div>
        )}
      </div>

      {/* =================================================================
          SUB-TAB 1: HOME FEED (3-COLUMN FACEBOOK + LINKEDIN EXPERIENCE)
         ================================================================= */}
      {communitySubTab === 'feed' && (
        <div className="grid items-start gap-5 lg:grid-cols-[1fr_290px] xl:grid-cols-[260px_1fr_290px]">
          {/* LEFT STICKY RAIL: LinkedIn Mini Profile Card + Circles */}
          <aside className="hidden space-y-4 xl:sticky xl:top-20 xl:block">
            {/* LinkedIn-Style Mini Identity Card */}
            <div className="axiom-card overflow-hidden">
              <div className="axiom-sidebar h-16 w-full" />
              <div className="px-4 pb-4">
                <div className="-mt-8 flex items-end justify-between">
                  <button onClick={() => navigate('profile')}>
                    <div className="rounded-full ring-4 ring-[var(--bg-surface)]">
                      <UserAvatar
                        name={userProfile?.name || 'Student'}
                        avatarUrl={userProfile?.avatarUrl}
                        size="xl"
                      />
                    </div>
                  </button>
                  <button
                    onClick={() => navigate('profile')}
                    className="rounded-lg border border-subtle bg-canvas px-2.5 py-1 text-[11px] font-semibold text-secondary hover:border-strong hover:text-primary"
                  >
                    Portfolio →
                  </button>
                </div>

                <div className="mt-2.5">
                  <button
                    onClick={() => navigate('profile')}
                    className="font-display text-[15.5px] font-bold text-primary hover:text-[var(--accent-cobalt)]"
                  >
                    {userProfile?.name || 'Student'}
                  </button>
                  <div className="font-mono text-[11px] text-muted">
                    @{userProfile?.handle || 'student'}
                  </div>
                  {userProfile?.headline && (
                    <p className="mt-1.5 line-clamp-2 text-[12px] leading-snug text-secondary">
                      {userProfile.headline}
                    </p>
                  )}
                  {userProfile?.school && (
                    <div className="mt-2 flex items-center gap-1.5 text-[11.5px] text-muted">
                      <GraduationCap className="h-3.5 w-3.5 text-[var(--accent-cobalt)]" />
                      <span className="truncate">
                        {userProfile.school} · '{String(userProfile.graduationYear).slice(-2)}
                      </span>
                    </div>
                  )}
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2 border-t border-subtle pt-3 text-center">
                  <div className="rounded-xl bg-canvas py-2">
                    <div className="font-display text-[16px] font-extrabold text-primary">
                      {myPostCount}
                    </div>
                    <div className="text-[10.5px] text-muted">My Posts</div>
                  </div>
                  <button
                    onClick={() => setCommunitySubTab('saved')}
                    className="rounded-xl bg-canvas py-2 transition-colors hover:bg-elevated"
                  >
                    <div className="font-display text-[16px] font-extrabold text-primary">
                      {savedPosts.length}
                    </div>
                    <div className="text-[10.5px] text-muted">Saved</div>
                  </button>
                </div>
              </div>
            </div>

            {/* Facebook-Style Communities / Circles Rail */}
            <div className="axiom-card p-3.5">
              <div className="mb-2 flex items-center gap-1.5 px-2 text-[11.5px] font-bold uppercase tracking-wider text-muted">
                <Compass className="h-3.5 w-3.5 text-[var(--accent-cobalt)]" />
                <span>Campus Circles</span>
              </div>
              <div className="space-y-0.5">
                {CIRCLES.map((c) => {
                  const active = activeCircle === c.id;
                  const count = circleCounts.get(c.id) ?? 0;
                  return (
                    <button
                      key={c.id}
                      onClick={() => setActiveCircle(c.id)}
                      className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-[13px] transition-colors ${
                        active
                          ? 'bg-[var(--accent-cobalt-soft)] font-bold text-[var(--accent-cobalt)]'
                          : 'font-medium text-secondary hover:bg-elevated hover:text-primary'
                      }`}
                    >
                      <span className="flex items-center gap-2 truncate">
                        <Hash className="h-3.5 w-3.5 shrink-0 opacity-70" />
                        <span className="truncate">{c.label}</span>
                      </span>
                      <span className="font-mono text-[10.5px] opacity-70">{count}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </aside>

          {/* CENTER FEED STREAM */}
          <div className="mx-auto w-full max-w-[680px] space-y-4">
            {/* Mobile / Tablet Circle Pills */}
            <div className="flex gap-1.5 overflow-x-auto pb-1 xl:hidden">
              {CIRCLES.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setActiveCircle(c.id)}
                  className={`shrink-0 rounded-full px-3 py-1 text-[12px] font-semibold ${
                    activeCircle === c.id
                      ? 'bg-[var(--accent-cobalt)] text-white'
                      : 'border border-subtle bg-surface text-secondary'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            {/* LinkedIn / Facebook "Start a Post" Card */}
            <section className="axiom-card p-4 sm:p-5">
              <div className="flex items-center gap-3">
                <UserAvatar
                  name={userProfile?.name || 'Student'}
                  avatarUrl={userProfile?.avatarUrl}
                  size="md"
                />
                <button
                  type="button"
                  onClick={() => openComposerMode('thought')}
                  className="flex-1 rounded-full border border-strong bg-canvas px-4 py-2.5 text-left text-[13.5px] text-secondary transition-colors hover:bg-elevated hover:text-primary"
                >
                  Start a post, ask a question, or share a project...
                </button>
              </div>

              <div className="mt-3 grid grid-cols-4 gap-1 border-t border-subtle pt-2.5">
                <button
                  type="button"
                  onClick={() => openComposerMode('thought', true)}
                  className="flex items-center justify-center gap-1.5 rounded-xl py-2 text-[12.5px] font-semibold text-secondary transition-colors hover:bg-elevated hover:text-primary"
                >
                  <ImageIcon className="h-4 w-4 text-[var(--accent-cobalt)]" />
                  <span>Photo</span>
                </button>
                <button
                  type="button"
                  onClick={() => openComposerMode('blog')}
                  className="flex items-center justify-center gap-1.5 rounded-xl py-2 text-[12.5px] font-semibold text-secondary transition-colors hover:bg-elevated hover:text-primary"
                >
                  <FileText className="h-4 w-4 text-[var(--accent-violet)]" />
                  <span>Article</span>
                </button>
                <button
                  type="button"
                  onClick={() => openComposerMode('project_share')}
                  className="flex items-center justify-center gap-1.5 rounded-xl py-2 text-[12.5px] font-semibold text-secondary transition-colors hover:bg-elevated hover:text-primary"
                >
                  <FolderKanban className="h-4 w-4 text-[var(--accent-emerald)]" />
                  <span>Project</span>
                </button>
                <button
                  type="button"
                  onClick={() => openComposerMode('poll')}
                  className="flex items-center justify-center gap-1.5 rounded-xl py-2 text-[12.5px] font-semibold text-secondary transition-colors hover:bg-elevated hover:text-primary"
                >
                  <BarChart3 className="h-4 w-4 text-[var(--accent-amber)]" />
                  <span>Poll</span>
                </button>
              </div>
            </section>

            {/* Active Tag Filter Banner */}
            {tagFilter && (
              <div className="flex items-center justify-between rounded-xl border border-[var(--accent-cobalt)]/30 bg-[var(--accent-cobalt-soft)] px-4 py-2 text-[12.5px] font-semibold text-[var(--accent-cobalt)]">
                <span>Showing posts tagged #{tagFilter}</span>
                <button onClick={() => setTagFilter(null)} className="hover:underline">
                  Clear filter ×
                </button>
              </div>
            )}

            {/* Feed Type & Sort Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'blog', label: 'Articles' },
                    { id: 'project_share', label: 'Projects' },
                    { id: 'study_question', label: 'Questions' },
                    { id: 'poll', label: 'Polls' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setTypeFilter(f.id)}
                    className={`rounded-full px-3 py-1 text-[12px] font-semibold transition-colors ${
                      typeFilter === f.id
                        ? 'bg-[var(--ink-primary)] text-[var(--bg-surface)]'
                        : 'text-secondary hover:bg-elevated hover:text-primary'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 text-[12px]">
                <span className="text-muted">Sort:</span>
                <button
                  onClick={() => setSortBy(sortBy === 'latest' ? 'top' : 'latest')}
                  className="font-semibold text-primary hover:text-[var(--accent-cobalt)]"
                >
                  {sortBy === 'latest' ? 'Most Recent' : 'Top Posts'}
                </button>
              </div>
            </div>

            {/* Feed Stream */}
            {visibleFeedPosts.length === 0 ? (
              <div className="axiom-card py-14 text-center">
                <Globe className="mx-auto h-9 w-9 text-muted" />
                <h3 className="mt-3 font-display text-[16px] font-bold text-primary">
                  Your Campus Community starts here
                </h3>
                <p className="mx-auto mt-1 max-w-md text-[13px] text-secondary">
                  Share an update, publish a study article, ask classmates a question, or showcase a build from your Project Vault.
                </p>
                <button
                  onClick={() => openComposerMode('thought')}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-cobalt)] px-4 py-2 text-[13px] font-semibold text-white"
                >
                  <Plus className="h-4 w-4" />
                  <span>Create First Post</span>
                </button>
              </div>
            ) : (
              <div className="space-y-4">{visibleFeedPosts.map(renderPostCard)}</div>
            )}
          </div>

          {/* RIGHT STICKY RAIL: Facebook Messenger Quick Chats + LinkedIn People + Trending */}
          <aside className="hidden space-y-4 lg:sticky lg:top-20 lg:block">
            {/* Messenger Active Chats Widget */}
            <div className="axiom-card p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-display text-[14px] font-bold text-primary">
                  Messenger & Study Rooms
                </h3>
                <button
                  onClick={() => setCommunitySubTab('messages')}
                  className="text-[11.5px] font-semibold text-[var(--accent-cobalt)] hover:underline"
                >
                  Open All
                </button>
              </div>

              {chatRooms.length === 0 ? (
                <div className="rounded-xl border border-dashed border-subtle bg-canvas py-6 text-center">
                  <MessageSquare className="mx-auto h-5 w-5 text-muted" />
                  <p className="mt-1.5 text-[12px] text-secondary">No active chats yet</p>
                  <button
                    onClick={() => setCommunitySubTab('messages')}
                    className="mt-2 text-[11.5px] font-semibold text-[var(--accent-cobalt)] hover:underline"
                  >
                    + Start a Study Room
                  </button>
                </div>
              ) : (
                <div className="space-y-1">
                  {chatRooms.slice(0, 5).map((room) => (
                    <button
                      key={room.id}
                      onClick={() => setFloatingChatId(room.id)}
                      className={`flex w-full items-center gap-2.5 rounded-xl p-2 text-left transition-colors ${
                        floatingChatId === room.id
                          ? 'bg-[var(--accent-cobalt-soft)]'
                          : 'hover:bg-elevated'
                      }`}
                    >
                      <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]">
                        {room.type === 'study_group' ? (
                          <Hash className="h-4 w-4" />
                        ) : (
                          <Users className="h-4 w-4" />
                        )}
                        <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-[var(--accent-emerald)] ring-2 ring-[var(--bg-surface)]" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13px] font-semibold text-primary">
                          {getRoomLabel(room)}
                        </div>
                        <div className="truncate text-[11.5px] text-muted">
                          {room.lastMessageText || 'Click to open chat'}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* LinkedIn "People on Campus" Widget */}
            <div className="axiom-card p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-display text-[14px] font-bold text-primary">
                  People on Campus
                </h3>
                <button
                  onClick={() => setCommunitySubTab('network')}
                  className="text-[11.5px] font-semibold text-[var(--accent-cobalt)] hover:underline"
                >
                  See All
                </button>
              </div>

              {loadingDirectory ? (
                <div className="flex justify-center py-6">
                  <Loader2 className="h-4 w-4 animate-spin text-muted" />
                </div>
              ) : otherStudents.length === 0 ? (
                <p className="rounded-xl bg-canvas p-3 text-center text-[12px] text-muted">
                  Invite classmates to akademiai to grow your study network.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {otherStudents.slice(0, 4).map((stu) => (
                    <div key={stu.uid} className="flex items-center justify-between gap-2.5">
                      <button
                        onClick={() => openPublicProfile(stu.handle)}
                        className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                      >
                        <UserAvatar name={stu.name} avatarUrl={stu.avatarUrl} size="sm" />
                        <div className="min-w-0">
                          <div className="truncate text-[12.5px] font-bold text-primary hover:text-[var(--accent-cobalt)]">
                            {stu.name}
                          </div>
                          <div className="truncate text-[11px] text-muted">
                            {stu.school || `@${stu.handle}`}
                          </div>
                        </div>
                      </button>
                      <button
                        onClick={() => void handleQuickMessageStudent(stu)}
                        className="shrink-0 rounded-lg border border-subtle bg-canvas px-2.5 py-1 text-[11px] font-semibold text-primary hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)]"
                      >
                        Message
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Trending Campus Hashtags (Real posts only) */}
            {trendingTags.length > 0 && (
              <div className="axiom-card p-4">
                <h3 className="mb-2.5 font-display text-[14px] font-bold text-primary">
                  Trending Topics
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {trendingTags.map(([tag, count]) => (
                    <button
                      key={tag}
                      onClick={() => setTagFilter((cur) => (cur === tag ? null : tag))}
                      className={`rounded-full px-2.5 py-1 text-[11.5px] font-semibold transition-colors ${
                        tagFilter === tag
                          ? 'bg-[var(--accent-cobalt)] text-white'
                          : 'bg-canvas text-secondary hover:bg-elevated hover:text-primary'
                      }`}
                    >
                      #{tag} <span className="opacity-65">({count})</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* =================================================================
          SUB-TAB 2: MY NETWORK (LINKEDIN STUDENT DIRECTORY)
         ================================================================= */}
      {communitySubTab === 'network' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-[19px] font-bold text-primary">
                Campus Network ({filteredNetworkStudents.length})
              </h2>
              <p className="text-[12.5px] text-secondary">
                Connect with classmates, explore student portfolios, and message study partners directly.
              </p>
            </div>
            <button
              onClick={() => setCommunitySubTab('messages')}
              className="flex items-center gap-1.5 rounded-xl bg-[var(--accent-cobalt)] px-4 py-2 text-[12.5px] font-semibold text-white hover:opacity-95"
            >
              <UserPlus className="h-4 w-4" />
              <span>Create Study Group</span>
            </button>
          </div>

          {loadingDirectory ? (
            <div className="axiom-card flex items-center justify-center py-16">
              <Loader2 className="h-6 w-6 animate-spin text-[var(--accent-cobalt)]" />
            </div>
          ) : filteredNetworkStudents.length === 0 ? (
            <div className="axiom-card py-16 text-center">
              <Users className="mx-auto h-9 w-9 text-muted" />
              <h3 className="mt-3 font-display text-[16px] font-bold text-primary">
                {searchQuery ? 'No classmates match your search' : 'No other students registered yet'}
              </h3>
              <p className="mt-1 text-[13px] text-secondary">
                Share <span className="font-mono font-semibold text-primary">akademiai-app.web.app</span> with your classmates to study together!
              </p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredNetworkStudents.map((stu) => (
                <div key={stu.uid} className="axiom-card flex flex-col justify-between overflow-hidden">
                  <div>
                    <div className="axiom-sidebar h-14 w-full" />
                    <div className="px-4 pb-4">
                      <div className="-mt-7">
                        <button onClick={() => openPublicProfile(stu.handle)}>
                          <div className="inline-block rounded-full ring-4 ring-[var(--bg-surface)]">
                            <UserAvatar name={stu.name} avatarUrl={stu.avatarUrl} size="lg" />
                          </div>
                        </button>
                      </div>
                      <button
                        onClick={() => openPublicProfile(stu.handle)}
                        className="mt-2 block font-display text-[15px] font-bold text-primary hover:text-[var(--accent-cobalt)]"
                      >
                        {stu.name}
                      </button>
                      <div className="font-mono text-[11px] text-muted">@{stu.handle}</div>
                      {stu.headline && (
                        <p className="mt-1.5 line-clamp-2 text-[12.5px] leading-snug text-secondary">
                          {stu.headline}
                        </p>
                      )}
                      <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px] text-muted">
                        {stu.school && (
                          <span className="flex items-center gap-1 rounded-md bg-canvas px-2 py-0.5">
                            <GraduationCap className="h-3 w-3 text-[var(--accent-cobalt)]" />
                            {stu.school}
                          </span>
                        )}
                        {stu.honors && stu.honors.length > 0 && (
                          <span className="flex items-center gap-1 rounded-md bg-canvas px-2 py-0.5">
                            <Award className="h-3 w-3 text-[var(--accent-amber)]" />
                            {stu.honors.length} honors
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 border-t border-subtle bg-canvas/50 p-3">
                    <button
                      onClick={() => openPublicProfile(stu.handle)}
                      className="rounded-xl border border-subtle bg-surface py-1.5 text-[12px] font-semibold text-primary hover:border-strong"
                    >
                      View Profile
                    </button>
                    <button
                      onClick={() => void handleQuickMessageStudent(stu)}
                      className="rounded-xl bg-[var(--accent-cobalt)] py-1.5 text-[12px] font-semibold text-white hover:opacity-95"
                    >
                      Message
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* =================================================================
          SUB-TAB 3: FULL MESSENGER (STUDY ROOMS & DMs WITH PHOTOS + @AI)
         ================================================================= */}
      {communitySubTab === 'messages' && <StudyRoomsChat embedded />}

      {/* =================================================================
          SUB-TAB 4: SAVED POSTS
         ================================================================= */}
      {communitySubTab === 'saved' && (
        <div className="mx-auto max-w-[680px] space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-[19px] font-bold text-primary">
              Saved Posts ({savedPosts.length})
            </h2>
            <button
              onClick={() => setCommunitySubTab('feed')}
              className="text-[12.5px] font-semibold text-[var(--accent-cobalt)] hover:underline"
            >
              Back to Home Feed →
            </button>
          </div>
          {visibleFeedPosts.length === 0 ? (
            <div className="axiom-card py-14 text-center">
              <Bookmark className="mx-auto h-8 w-8 text-muted" />
              <p className="mt-2.5 font-display text-[15px] font-bold text-primary">
                No saved posts yet
              </p>
              <p className="mt-1 text-[12.5px] text-secondary">
                Click "Save" on any post, article, or study question in the feed to bookmark it here.
              </p>
            </div>
          ) : (
            visibleFeedPosts.map(renderPostCard)
          )}
        </div>
      )}

      {/* =================================================================
          RICH POST COMPOSER MODAL (LinkedIn / Facebook Create Post Modal)
         ================================================================= */}
      {composerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
          onClick={() => !publishing && setComposerOpen(false)}
        >
          <form
            onSubmit={handlePublishPost}
            onClick={(e) => e.stopPropagation()}
            className="axiom-panel flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-subtle px-5 py-4">
              <div className="flex items-center gap-3">
                <UserAvatar
                  name={userProfile?.name || 'Student'}
                  avatarUrl={userProfile?.avatarUrl}
                  size="md"
                />
                <div>
                  <div className="font-display text-[15px] font-bold text-primary">
                    {userProfile?.name || 'Student'}
                  </div>
                  <select
                    value={circle}
                    onChange={(e) => setCircle(e.target.value as CampusCircle)}
                    className="mt-0.5 rounded-lg border border-subtle bg-canvas px-2 py-0.5 text-[11.5px] font-semibold text-secondary"
                  >
                    {CIRCLES.filter((c) => c.id !== 'All Campus').map((c) => (
                      <option key={c.id} value={c.id}>
                        Post to: {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="rounded-lg p-1.5 text-secondary hover:bg-elevated"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Post Type Selector Bar */}
            <div className="flex flex-wrap items-center gap-1.5 border-b border-subtle bg-canvas/60 px-5 py-2.5">
              {(
                [
                  { id: 'thought', label: 'Post', icon: Home },
                  { id: 'blog', label: 'Article', icon: FileText },
                  { id: 'project_share', label: 'Project', icon: FolderKanban },
                  { id: 'study_question', label: 'Question', icon: HelpCircle },
                  { id: 'poll', label: 'Poll', icon: BarChart3 },
                ] as const
              ).map((pt) => {
                const Icon = pt.icon;
                const active = postType === pt.id;
                return (
                  <button
                    key={pt.id}
                    type="button"
                    onClick={() => setPostType(pt.id)}
                    className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-semibold transition-colors ${
                      active
                        ? 'bg-[var(--accent-cobalt)] text-white'
                        : 'border border-subtle bg-surface text-secondary hover:text-primary'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{pt.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 space-y-3.5 overflow-y-auto p-5">
              {(postType === 'blog' || postType === 'project_share' || postType === 'study_question') && (
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    postType === 'blog'
                      ? 'Article headline...'
                      : postType === 'study_question'
                        ? 'Question summary...'
                        : 'Post headline (optional)...'
                  }
                  className="w-full rounded-xl border border-subtle bg-canvas px-3.5 py-2.5 font-display text-[15px] font-bold text-primary focus:border-[var(--accent-cobalt)] focus:outline-none"
                />
              )}

              <textarea
                rows={postType === 'blog' ? 7 : 4}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder={
                  postType === 'poll'
                    ? 'Ask your poll question...'
                    : postType === 'blog'
                      ? 'Write your article in Markdown...'
                      : 'What would you like to share with campus?'
                }
                className="w-full rounded-xl border border-subtle bg-canvas p-3.5 text-[13.5px] leading-relaxed text-primary focus:border-[var(--accent-cobalt)] focus:outline-none"
              />

              {/* Attached Cover Photo Preview */}
              {coverImageUrl && (
                <div className="relative overflow-hidden rounded-xl border border-subtle">
                  <img
                    src={coverImageUrl}
                    alt="Attachment preview"
                    className="max-h-56 w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setCoverImageUrl(null)}
                    className="absolute right-2 top-2 rounded-full bg-black/65 p-1.5 text-white hover:bg-black"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {/* Project Selector */}
              {postType === 'project_share' && (
                <select
                  value={attachedProjectId}
                  onChange={(e) => setAttachedProjectId(e.target.value)}
                  className="w-full rounded-xl border border-subtle bg-canvas px-3 py-2 text-[12.5px] text-primary"
                >
                  <option value="">Attach a Project from your Project Vault...</option>
                  {myProjects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title} ({p.category})
                    </option>
                  ))}
                </select>
              )}

              {/* Poll Builder */}
              {postType === 'poll' && (
                <div className="space-y-2 rounded-xl border border-subtle bg-canvas p-3.5">
                  <div className="text-[11.5px] font-bold text-secondary">Poll Options</div>
                  {pollDrafts.map((opt, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <input
                        value={opt}
                        onChange={(e) =>
                          setPollDrafts((prev) =>
                            prev.map((val, idx) => (idx === i ? e.target.value : val))
                          )
                        }
                        placeholder={`Option ${i + 1}`}
                        className="flex-1 rounded-lg border border-subtle bg-surface px-3 py-1.5 text-[12.5px] text-primary"
                      />
                      {pollDrafts.length > 2 && (
                        <button
                          type="button"
                          onClick={() => setPollDrafts((prev) => prev.filter((_, idx) => idx !== i))}
                          className="text-muted hover:text-[var(--accent-rose)]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                  {pollDrafts.length < 4 && (
                    <button
                      type="button"
                      onClick={() => setPollDrafts((prev) => [...prev, ''])}
                      className="text-[12px] font-semibold text-[var(--accent-cobalt)] hover:underline"
                    >
                      + Add option
                    </button>
                  )}
                </div>
              )}

              {/* Optional Library Resource & Tags */}
              <div className="grid gap-2.5 sm:grid-cols-2">
                <select
                  value={attachedLibraryId}
                  onChange={(e) => setAttachedLibraryId(e.target.value)}
                  className="rounded-xl border border-subtle bg-canvas px-3 py-2 text-[12px] text-primary"
                >
                  <option value="">Optional: Attach Study Library item</option>
                  {myLibrary.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.title}
                    </option>
                  ))}
                </select>
                <input
                  value={tagsRaw}
                  onChange={(e) => setTagsRaw(e.target.value)}
                  placeholder="Tags (e.g., calculus, hackathon, admissions)"
                  className="rounded-xl border border-subtle bg-canvas px-3 py-2 text-[12px] text-primary"
                />
              </div>
            </div>

            {/* Footer Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-subtle bg-canvas/50 px-5 py-3.5">
              <div className="flex items-center gap-2">
                <input
                  ref={coverRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleUploadCover(f);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingCover}
                  onClick={() => coverRef.current?.click()}
                  className="flex items-center gap-1.5 rounded-xl border border-subtle bg-surface px-3 py-1.5 text-[12px] font-semibold text-primary hover:border-strong"
                >
                  {uploadingCover ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ImageIcon className="h-3.5 w-3.5 text-[var(--accent-cobalt)]" />
                  )}
                  <span>{coverImageUrl ? 'Change Photo' : 'Add Photo'}</span>
                </button>

                {content.trim().length > 20 && (
                  <button
                    type="button"
                    disabled={polishing}
                    onClick={() => void handlePolishDraft()}
                    className="flex items-center gap-1.5 rounded-xl border border-subtle bg-surface px-3 py-1.5 text-[12px] font-semibold text-[var(--accent-cobalt)] hover:border-[var(--accent-cobalt)] disabled:opacity-50"
                  >
                    {polishing ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    <span>Polish with AI</span>
                  </button>
                )}
              </div>

              <button
                type="submit"
                disabled={publishing || (!content.trim() && !coverImageUrl && postType !== 'poll')}
                className="flex items-center gap-1.5 rounded-xl bg-[var(--accent-cobalt)] px-5 py-2 text-[13px] font-semibold text-white hover:opacity-95 disabled:opacity-45"
              >
                {publishing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Publish Post</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Full-Screen Photo Lightbox */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            onClick={() => setLightboxUrl(null)}
            className="absolute right-5 top-5 rounded-full bg-white/15 p-2 text-white hover:bg-white/25"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={lightboxUrl}
            alt="Full size"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[86vh] max-w-[92vw] rounded-xl object-contain shadow-2xl"
          />
        </div>
      )}

      {/* Floating Facebook / LinkedIn Messenger Dock (when browsing Feed or Network) */}
      {floatingRoom && communitySubTab !== 'messages' && (
        <FloatingMiniChat
          room={floatingRoom}
          onClose={() => setFloatingChatId(null)}
          onExpandFull={() => {
            setActiveChatId(floatingRoom.id);
            setFloatingChatId(null);
            setCommunitySubTab('messages');
          }}
        />
      )}
    </div>
  );
}
