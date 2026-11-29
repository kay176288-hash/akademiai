import {
  BarChart3,
  Bookmark,
  BookOpen,
  ExternalLink,
  FileText,
  FolderKanban,
  Heart,
  Image as ImageIcon,
  Loader2,
  MessageCircle,
  Newspaper,
  Plus,
  Search,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { MarkdownView } from '../../components/MarkdownView';
import { polishStudentBlog } from '../../services/aiEngine';
import {
  addPostComment,
  createCampusPost,
  deleteCampusPost,
  deletePostComment,
  getProjectById,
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
  PollOption,
  PostComment,
  PostType,
  ProjectDoc,
} from '../../types';

const CIRCLES: Array<'All Campus' | CampusCircle> = [
  'All Campus',
  'General Campus',
  'Admissions 2027',
  'CS & Builders',
  'Economics & Finance',
  'Study Tips',
  'Teammate Radar',
];

function PostCommentsPanel({ postId }: { postId: string }) {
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
    <div className="mt-3 space-y-2.5 border-t border-subtle pt-3">
      {comments.length === 0 ? (
        <p className="text-[12px] text-muted">No comments yet. Start the discussion!</p>
      ) : (
        <div className="space-y-2">
          {comments.map((c) => (
            <div key={c.id} className="group rounded-[9px] border border-subtle bg-canvas px-3 py-2">
              <div className="flex items-center justify-between gap-2">
                <button
                  onClick={() => openPublicProfile(c.authorHandle)}
                  className="text-[12px] font-semibold text-primary hover:text-[var(--accent-cobalt)] hover:underline"
                >
                  {c.authorName}{' '}
                  <span className="font-mono text-[10.5px] font-normal text-muted">
                    @{c.authorHandle}
                  </span>
                </button>
                {c.authorUid === authUid && (
                  <button
                    onClick={() => void deletePostComment(postId, c.id)}
                    className="text-muted opacity-0 hover:text-[var(--accent-rose)] group-hover:opacity-100"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
              <p className="mt-0.5 text-[12.5px] text-secondary">{c.content}</p>
            </div>
          ))}
        </div>
      )}

      <form onSubmit={handleSend} className="flex gap-2">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Write a helpful reply..."
          className="flex-1 rounded-lg border border-subtle bg-canvas px-3 py-1.5 text-[12.5px] text-primary focus:border-[var(--accent-cobalt)] focus:outline-none"
        />
        <button
          type="submit"
          disabled={sending || !draft.trim()}
          className="flex items-center gap-1 rounded-lg bg-[var(--ink-primary)] px-3 py-1.5 text-[12px] font-semibold text-[var(--bg-surface)] disabled:opacity-45"
        >
          <Send className="h-3 w-3" />
          <span>Reply</span>
        </button>
      </form>
    </div>
  );
}

function EmbeddedProjectBadge({ projectId }: { projectId: string }) {
  const { myProjects } = useCampusStore();
  const [proj, setProj] = useState<ProjectDoc | null>(
    () => myProjects.find((p) => p.id === projectId) ?? null
  );

  useEffect(() => {
    const local = myProjects.find((p) => p.id === projectId);
    if (local) {
      setProj(local);
      return;
    }
    void getProjectById(projectId).then(setProj).catch(() => {});
  }, [projectId, myProjects]);

  if (!proj) return null;

  return (
    <div className="mt-3 rounded-[10px] border border-[var(--accent-cobalt)]/30 bg-[var(--accent-cobalt-soft)]/50 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase text-[var(--accent-cobalt)]">
          <FolderKanban className="h-3.5 w-3.5" />
          <span>Project Showcase · {proj.category}</span>
        </span>
        <span className="rounded bg-surface px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-secondary">
          {proj.status}
        </span>
      </div>
      <div className="mt-1.5 flex items-start gap-3">
        {proj.thumbnailUrl && (
          <img
            src={proj.thumbnailUrl}
            alt={proj.title}
            className="h-16 w-24 shrink-0 rounded-lg border border-subtle object-cover"
          />
        )}
        <div className="min-w-0 flex-1">
          <h4 className="font-display text-[14.5px] font-bold text-primary">{proj.title}</h4>
          <p className="mt-0.5 text-[12px] text-secondary">{proj.tagline}</p>
          <div className="mt-1.5 flex flex-wrap gap-1">
            {proj.skills.slice(0, 4).map((s) => (
              <span
                key={s}
                className="rounded border border-subtle bg-surface px-1.5 py-0.5 font-mono text-[9.5px] text-muted"
              >
                {s}
              </span>
            ))}
          </div>
          {proj.links[0] && (
            <a
              href={proj.links[0].url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex items-center gap-1 text-[11.5px] font-semibold text-[var(--accent-cobalt)] hover:underline"
            >
              <span>{proj.links[0].label || 'Open Project'}</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}

export function CampusFeed() {
  const {
    authUid,
    userProfile,
    posts,
    myProjects,
    myLibrary,
    publicLibrary,
    aiSettings,
    pendingShareProjectId,
    setPendingShareProjectId,
    setActiveLibraryItemId,
    navigate,
    openPublicProfile,
    tripGroqCircuitBreaker,
    pushToast,
  } = useCampusStore();

  const [circleFilter, setCircleFilter] = useState<'All Campus' | CampusCircle>('All Campus');
  const [typeFilter, setTypeFilter] = useState<'all' | PostType>('all');
  const [search, setSearch] = useState('');

  // Composer State
  const [composerOpen, setComposerOpen] = useState(false);
  const [composeType, setComposeType] = useState<PostType>('thought');
  const [circle, setCircle] = useState<CampusCircle>('General Campus');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [attachedProjectId, setAttachedProjectId] = useState('');
  const [attachedLibraryId, setAttachedLibraryId] = useState('');
  const [pollDrafts, setPollDrafts] = useState<string[]>(['', '']);
  const [blogPreview, setBlogPreview] = useState(false);
  const [polishing, setPolishing] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const coverRef = useRef<HTMLInputElement>(null);

  // Feed UI state
  const [openCommentsId, setOpenCommentsId] = useState<string | null>(null);
  const [readingBlog, setReadingBlog] = useState<CampusPost | null>(null);

  // Auto-open Project Share composer if navigated from Project Vault / Command Center
  useEffect(() => {
    if (pendingShareProjectId) {
      setComposerOpen(true);
      setComposeType('project_share');
      setAttachedProjectId(pendingShareProjectId);
      const p = myProjects.find((x) => x.id === pendingShareProjectId);
      if (p) {
        setTitle(`Shipped: ${p.title}`);
        setContent(`Excited to share **${p.title}** — ${p.tagline}\n\nFeedback & questions welcome!`);
      }
      setPendingShareProjectId(null);
    }
  }, [pendingShareProjectId, myProjects, setPendingShareProjectId]);

  const allLibraryLookup = useMemo(() => {
    const map = new Map<string, { id: string; title: string; category: string }>();
    [...publicLibrary, ...myLibrary].forEach((i) =>
      map.set(i.id, { id: i.id, title: i.title, category: i.category })
    );
    return map;
  }, [publicLibrary, myLibrary]);

  const filteredPosts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return posts.filter((p) => {
      if (circleFilter !== 'All Campus' && p.circle !== circleFilter) return false;
      if (typeFilter !== 'all' && p.type !== typeFilter) return false;
      if (!q) return true;
      return (
        (p.title?.toLowerCase().includes(q) ?? false) ||
        p.contentMarkdown.toLowerCase().includes(q) ||
        p.authorName.toLowerCase().includes(q) ||
        p.authorHandle.toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q.replace(/^#/, '')))
      );
    });
  }, [posts, circleFilter, typeFilter, search]);

  const handleCoverUpload = async (file: File) => {
    if (!authUid) return;
    setUploadingCover(true);
    try {
      const res = await uploadSparkSafeImage(file, `blogs/${authUid}/${Date.now()}_${file.name}`);
      setCoverUrl(res.url);
    } finally {
      setUploadingCover(false);
    }
  };

  const handlePolishBlog = async () => {
    if (!content.trim()) return;
    setPolishing(true);
    try {
      const res = await polishStudentBlog(
        title || 'Student Blog Post',
        content,
        aiSettings,
        tripGroqCircuitBreaker
      );
      setContent(res.data);
      pushToast({
        title: 'Blog polished for clarity',
        detail: 'Updated your draft with tighter flow and headings.',
        tone: 'success',
      });
    } catch {
      pushToast({
        title: 'Could not polish right now',
        detail: 'Please try again in a moment.',
        tone: 'warning',
      });
    } finally {
      setPolishing(false);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUid || !userProfile) return;
    if (!content.trim() && composeType !== 'poll') return;

    setPublishing(true);
    try {
      const tags = tagsInput
        .split(/[,\s]+/)
        .map((t) => t.trim().toLowerCase().replace(/^#/, ''))
        .filter(Boolean);

      const pollOptions: PollOption[] | null =
        composeType === 'poll'
          ? pollDrafts
              .map((label, idx) => ({
                id: `opt_${idx + 1}`,
                label: label.trim(),
                voterUids: [],
              }))
              .filter((o) => o.label.length > 0)
          : null;

      if (composeType === 'poll' && (!pollOptions || pollOptions.length < 2)) {
        pushToast({ title: 'Add at least 2 poll options', tone: 'warning' });
        setPublishing(false);
        return;
      }

      await createCampusPost({
        authorUid: authUid,
        authorName: userProfile.name,
        authorHandle: userProfile.handle,
        authorBadge: userProfile.school
          ? `${userProfile.school} '${String(userProfile.graduationYear).slice(-2)}`
          : `Class of ${userProfile.graduationYear}`,
        circle,
        type: composeType,
        title: title.trim() || null,
        contentMarkdown: content.trim(),
        coverImageUrl: composeType === 'blog' ? coverUrl : null,
        attachedProjectId: composeType === 'project_share' && attachedProjectId ? attachedProjectId : null,
        attachedLibraryId: attachedLibraryId || null,
        tags,
        pollOptions,
        likedBy: [],
        bookmarkedBy: [],
        commentCount: 0,
      });

      setTitle('');
      setContent('');
      setTagsInput('');
      setCoverUrl(null);
      setAttachedProjectId('');
      setAttachedLibraryId('');
      setPollDrafts(['', '']);
      setComposerOpen(false);
      pushToast({ title: 'Published to Campus Feed!', tone: 'success' });
    } catch (err) {
      pushToast({
        title: 'Failed to publish post',
        detail: err instanceof Error ? err.message : 'Please check your connection and try again.',
        tone: 'error',
      });
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-6 pb-16">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-primary">
            Campus Feed & Student Blogs
          </h1>
          <p className="mt-0.5 text-[13px] text-secondary">
            Live student community: publish long-form blogs, ask study questions, share builds, and run polls.
          </p>
        </div>

        <button
          onClick={() => setComposerOpen((v) => !v)}
          className="flex items-center gap-1.5 rounded-[10px] bg-[var(--accent-cobalt)] px-4 py-2 text-[13px] font-semibold text-white shadow-xs hover:opacity-95"
        >
          <Plus className="h-4 w-4" />
          <span>{composerOpen ? 'Close Composer' : 'New Post / Blog'}</span>
        </button>
      </div>

      {/* Multi-Mode Composer */}
      {composerOpen && (
        <form onSubmit={handlePublish} className="axiom-panel space-y-4 p-5">
          {/* Post Mode Switch */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'thought', label: 'Thought', icon: MessageCircle },
                  { id: 'study_question', label: 'Study Question', icon: Sparkles },
                  { id: 'blog', label: 'Long-Form Blog', icon: FileText },
                  { id: 'project_share', label: 'Project Showcase', icon: FolderKanban },
                  { id: 'poll', label: 'Community Poll', icon: BarChart3 },
                ] as const
              ).map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setComposeType(t.id)}
                    className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[12px] font-semibold ${
                      composeType === t.id
                        ? 'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]'
                        : 'border-subtle bg-canvas text-secondary hover:text-primary'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            <select
              value={circle}
              onChange={(e) => setCircle(e.target.value as CampusCircle)}
              className="rounded-lg border border-subtle bg-canvas px-2.5 py-1.5 text-[12px] font-semibold text-primary"
            >
              {CIRCLES.filter((c) => c !== 'All Campus').map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {(composeType === 'blog' || composeType === 'study_question' || composeType === 'project_share' || composeType === 'poll') && (
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required={composeType === 'blog'}
              placeholder={
                composeType === 'blog'
                  ? 'Blog Headline (e.g., How I Built My First Compiler in 2 Weeks)'
                  : composeType === 'poll'
                    ? 'Poll Question...'
                    : 'Title (optional)'
              }
              className="w-full rounded-[9px] border border-subtle bg-canvas px-3.5 py-2 font-display text-[15px] font-bold text-primary focus:border-[var(--accent-cobalt)] focus:outline-none"
            />
          )}

          {/* Blog Cover Upload & AI Polish Row */}
          {composeType === 'blog' && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[9px] border border-subtle bg-elevated/50 px-3 py-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={uploadingCover}
                  onClick={() => coverRef.current?.click()}
                  className="flex items-center gap-1.5 rounded-md border border-strong bg-surface px-2.5 py-1 text-[11.5px] font-semibold text-primary"
                >
                  <ImageIcon className="h-3.5 w-3.5 text-[var(--accent-cobalt)]" />
                  <span>{uploadingCover ? 'Uploading...' : coverUrl ? 'Change Cover' : 'Add Cover Image'}</span>
                </button>
                <input
                  ref={coverRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleCoverUpload(f);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => setBlogPreview((p) => !p)}
                  className="rounded-md border border-subtle bg-surface px-2.5 py-1 text-[11.5px] font-medium text-secondary hover:text-primary"
                >
                  {blogPreview ? 'Edit Markdown' : 'Live Preview'}
                </button>
              </div>

              <button
                type="button"
                disabled={polishing || content.trim().length < 20}
                onClick={() => void handlePolishBlog()}
                className="flex items-center gap-1.5 rounded-md border border-[var(--accent-cobalt)]/35 bg-[var(--accent-cobalt-soft)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--accent-cobalt)] disabled:opacity-45"
              >
                {polishing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                <span>AI Polish Clarity</span>
              </button>
            </div>
          )}

          {coverUrl && composeType === 'blog' && (
            <img
              src={coverUrl}
              alt="Blog cover"
              className="max-h-48 w-full rounded-[10px] border border-subtle object-cover"
            />
          )}

          {/* Markdown Body or Preview */}
          {composeType === 'blog' && blogPreview ? (
            <div className="min-h-[160px] rounded-[10px] border border-subtle bg-canvas p-4">
              <MarkdownView content={content || '*Nothing written yet...*'} />
            </div>
          ) : (
            <textarea
              rows={composeType === 'blog' ? 8 : 3}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder={
                composeType === 'blog'
                  ? 'Write your long-form essay or tutorial in Markdown...'
                  : composeType === 'study_question'
                    ? 'Explain what concept or problem you are working through...'
                    : 'Share an insight, milestone, or teammate callout with Campus...'
              }
              className="w-full rounded-[10px] border border-subtle bg-canvas p-3 text-[13.5px] leading-relaxed text-primary focus:border-[var(--accent-cobalt)] focus:outline-none"
            />
          )}

          {/* Project Selector for project_share */}
          {composeType === 'project_share' && (
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-primary">
                Embed a Project from Your Project Vault
              </label>
              <select
                value={attachedProjectId}
                onChange={(e) => setAttachedProjectId(e.target.value)}
                className="w-full rounded-lg border border-subtle bg-canvas px-3 py-2 text-[12.5px] text-primary"
              >
                <option value="">Select a project...</option>
                {myProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title} ({p.status})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Poll Options */}
          {composeType === 'poll' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-[12px] font-semibold text-primary">Poll Options (2–4)</label>
                {pollDrafts.length < 4 && (
                  <button
                    type="button"
                    onClick={() => setPollDrafts((p) => [...p, ''])}
                    className="text-[11.5px] font-semibold text-[var(--accent-cobalt)]"
                  >
                    + Add Option
                  </button>
                )}
              </div>
              {pollDrafts.map((opt, idx) => (
                <input
                  key={idx}
                  value={opt}
                  onChange={(e) =>
                    setPollDrafts((arr) => arr.map((v, i) => (i === idx ? e.target.value : v)))
                  }
                  placeholder={`Option ${idx + 1}`}
                  className="w-full rounded-lg border border-subtle bg-canvas px-3 py-1.5 text-[12.5px] text-primary"
                />
              ))}
            </div>
          )}

          {/* Footer: #Tags + Optional Library Attachment + Publish */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-subtle pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                placeholder="#tags (e.g., ielts, calculus, hackathon)"
                className="w-56 rounded-lg border border-subtle bg-canvas px-2.5 py-1.5 font-mono text-[11.5px] text-primary"
              />
              {publicLibrary.length > 0 && (
                <select
                  value={attachedLibraryId}
                  onChange={(e) => setAttachedLibraryId(e.target.value)}
                  className="max-w-[200px] rounded-lg border border-subtle bg-canvas px-2.5 py-1.5 text-[11.5px] text-secondary"
                >
                  <option value="">+ Attach Public Library Item</option>
                  {publicLibrary.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.title}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <button
              type="submit"
              disabled={publishing}
              className="flex items-center gap-1.5 rounded-[9px] bg-[var(--accent-cobalt)] px-4 py-2 text-[13px] font-semibold text-white disabled:opacity-55"
            >
              {publishing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Publish Live</span>
            </button>
          </div>
        </form>
      )}

      {/* Goal Circles Filter Bar */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {CIRCLES.map((c) => (
          <button
            key={c}
            onClick={() => setCircleFilter(c)}
            className={`shrink-0 rounded-full border px-3.5 py-1.5 text-[12px] font-semibold transition-colors ${
              circleFilter === c
                ? 'border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--bg-surface)]'
                : 'border-subtle bg-surface text-secondary hover:border-strong hover:text-primary'
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      {/* Type Filter & #Tag Search */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap gap-1">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'blog', label: 'Blogs' },
              { id: 'thought', label: 'Thoughts' },
              { id: 'project_share', label: 'Projects' },
              { id: 'study_question', label: 'Questions' },
              { id: 'poll', label: 'Polls' },
            ] as const
          ).map((tf) => (
            <button
              key={tf.id}
              onClick={() => setTypeFilter(tf.id)}
              className={`rounded-lg px-2.5 py-1 text-[11.5px] font-semibold ${
                typeFilter === tf.id
                  ? 'bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]'
                  : 'text-secondary hover:bg-elevated hover:text-primary'
              }`}
            >
              {tf.label}
            </button>
          ))}
        </div>

        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search posts or #tags..."
            className="w-full rounded-lg border border-subtle bg-surface py-1.5 pl-8 pr-3 text-[12.5px] text-primary focus:border-[var(--accent-cobalt)] focus:outline-none"
          />
        </div>
      </div>

      {/* Live Feed Stream or Empty State */}
      {filteredPosts.length === 0 ? (
        <div className="axiom-card py-16 text-center">
          <Newspaper className="mx-auto h-9 w-9 text-muted" />
          <h3 className="mt-3 font-display text-[17px] font-bold text-primary">
            Campus Feed is live & waiting for the first post
          </h3>
          <p className="mt-1 text-[13px] text-secondary">
            Zero fake posts here—every blog, study question, project showcase, and poll comes from real students.
          </p>
          <button
            onClick={() => setComposerOpen(true)}
            className="mt-4 inline-flex items-center gap-1.5 rounded-[10px] bg-[var(--accent-cobalt)] px-4 py-2 text-[13px] font-semibold text-white"
          >
            <Plus className="h-4 w-4" />
            <span>Publish the first Campus post</span>
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredPosts.map((post) => {
            const liked = authUid ? post.likedBy.includes(authUid) : false;
            const bookmarked = authUid ? post.bookmarkedBy.includes(authUid) : false;
            const totalVotes =
              post.pollOptions?.reduce((sum, opt) => sum + opt.voterUids.length, 0) ?? 0;
            const attachedLib = post.attachedLibraryId
              ? allLibraryLookup.get(post.attachedLibraryId)
              : null;

            return (
              <article key={post.id} className="axiom-card p-5">
                {/* Author Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <button
                      onClick={() => openPublicProfile(post.authorHandle)}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--ink-primary)] font-mono text-[12px] font-bold text-[var(--bg-surface)]"
                    >
                      {post.authorName
                        .split(' ')
                        .map((w) => w[0])
                        .join('')
                        .slice(0, 2)
                        .toUpperCase()}
                    </button>
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          onClick={() => openPublicProfile(post.authorHandle)}
                          className="text-[13.5px] font-bold text-primary hover:text-[var(--accent-cobalt)] hover:underline"
                        >
                          {post.authorName}
                        </button>
                        <button
                          onClick={() => openPublicProfile(post.authorHandle)}
                          className="font-mono text-[11px] text-muted hover:text-primary"
                        >
                          @{post.authorHandle}
                        </button>
                        {post.authorBadge && (
                          <span className="rounded bg-elevated px-1.5 py-0.5 font-mono text-[10px] text-secondary">
                            {post.authorBadge}
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-[10.5px] text-muted">
                        {post.circle} · {new Date(toMillis(post.createdAt)).toLocaleDateString()}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="rounded-md border border-subtle bg-canvas px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-secondary">
                      {post.type.replace('_', ' ')}
                    </span>
                    {post.authorUid === authUid && (
                      <button
                        onClick={() => void deleteCampusPost(post.id)}
                        className="rounded p-1 text-muted hover:text-[var(--accent-rose)]"
                        title="Delete Post"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Cover Image for Blog */}
                {post.coverImageUrl && (
                  <img
                    src={post.coverImageUrl}
                    alt={post.title || 'Cover'}
                    onClick={() => setReadingBlog(post)}
                    className="mt-3.5 max-h-64 w-full cursor-pointer rounded-[11px] border border-subtle object-cover"
                  />
                )}

                {/* Title & Content */}
                {post.title && (
                  <h3
                    onClick={() => post.type === 'blog' && setReadingBlog(post)}
                    className={`mt-3 font-display text-[18px] font-extrabold text-primary ${
                      post.type === 'blog' ? 'cursor-pointer hover:text-[var(--accent-cobalt)]' : ''
                    }`}
                  >
                    {post.title}
                  </h3>
                )}

                {post.contentMarkdown && (
                  <div className="mt-2">
                    <MarkdownView
                      content={
                        post.type === 'blog' && post.contentMarkdown.length > 420
                          ? `${post.contentMarkdown.slice(0, 420)}...`
                          : post.contentMarkdown
                      }
                    />
                    {post.type === 'blog' && post.contentMarkdown.length > 420 && (
                      <button
                        onClick={() => setReadingBlog(post)}
                        className="mt-2 text-[12.5px] font-semibold text-[var(--accent-cobalt)] hover:underline"
                      >
                        Read full article in Editorial Reader →
                      </button>
                    )}
                  </div>
                )}

                {/* Embedded Project Card */}
                {post.attachedProjectId && (
                  <EmbeddedProjectBadge projectId={post.attachedProjectId} />
                )}

                {/* Attached Library Card */}
                {attachedLib && (
                  <button
                    onClick={() => {
                      setActiveLibraryItemId(attachedLib.id);
                      navigate('library');
                    }}
                    className="mt-3 flex w-full items-center justify-between rounded-[10px] border border-[var(--accent-emerald)]/35 bg-[var(--accent-emerald-soft)] px-3.5 py-2.5 text-left"
                  >
                    <div className="flex items-center gap-2">
                      <BookOpen className="h-4 w-4 text-[var(--accent-emerald)]" />
                      <div>
                        <div className="text-[12.5px] font-bold text-primary">
                          {attachedLib.title}
                        </div>
                        <div className="font-mono text-[10px] text-secondary">
                          Library Resource · {attachedLib.category}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono text-[11px] font-semibold text-[var(--accent-emerald)]">
                      Open →
                    </span>
                  </button>
                )}

                {/* Interactive Poll Bars */}
                {post.pollOptions && post.pollOptions.length > 0 && authUid && (
                  <div className="mt-3 space-y-2">
                    {post.pollOptions.map((opt) => {
                      const votes = opt.voterUids.length;
                      const pct = totalVotes > 0 ? Math.round((votes / totalVotes) * 100) : 0;
                      const picked = opt.voterUids.includes(authUid);
                      return (
                        <button
                          key={opt.id}
                          onClick={() =>
                            void voteOnPostPoll(post.id, post.pollOptions!, opt.id, authUid)
                          }
                          className={`relative w-full overflow-hidden rounded-[9px] border px-3.5 py-2 text-left transition-colors ${
                            picked
                              ? 'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)]/50'
                              : 'border-subtle bg-canvas hover:border-strong'
                          }`}
                        >
                          <div
                            className="absolute inset-y-0 left-0 bg-[var(--accent-cobalt)]/15 transition-all"
                            style={{ width: `${pct}%` }}
                          />
                          <div className="relative flex items-center justify-between text-[13px]">
                            <span className="font-semibold text-primary">{opt.label}</span>
                            <span className="font-mono text-[11px] font-bold text-secondary">
                              {pct}% ({votes})
                            </span>
                          </div>
                        </button>
                      );
                    })}
                    <div className="font-mono text-[10.5px] text-muted">
                      {totalVotes} total vote{totalVotes === 1 ? '' : 's'} · live results
                    </div>
                  </div>
                )}

                {/* Tags */}
                {post.tags.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {post.tags.map((t) => (
                      <button
                        key={t}
                        onClick={() => setSearch(`#${t}`)}
                        className="rounded-full border border-subtle bg-canvas px-2.5 py-0.5 font-mono text-[10.5px] text-secondary hover:border-strong hover:text-primary"
                      >
                        #{t}
                      </button>
                    ))}
                  </div>
                )}

                {/* Action Bar */}
                <div className="mt-4 flex items-center justify-between border-t border-subtle pt-3">
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => authUid && void togglePostLike(post.id, authUid, liked)}
                      className={`flex items-center gap-1.5 rounded-lg px-2 py-1 text-[12px] font-semibold transition-colors ${
                        liked
                          ? 'bg-[var(--accent-rose-soft)] text-[var(--accent-rose)]'
                          : 'text-secondary hover:bg-elevated hover:text-primary'
                      }`}
                    >
                      <Heart className={`h-3.5 w-3.5 ${liked ? 'fill-current' : ''}`} />
                      <span className="font-mono">{post.likedBy.length}</span>
                    </button>

                    <button
                      onClick={() =>
                        setOpenCommentsId((cur) => (cur === post.id ? null : post.id))
                      }
                      className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-[12px] font-semibold text-secondary hover:bg-elevated hover:text-primary"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span className="font-mono">{post.commentCount}</span>
                    </button>
                  </div>

                  <button
                    onClick={() => authUid && void togglePostBookmark(post.id, authUid, bookmarked)}
                    className={`rounded-lg p-1.5 transition-colors ${
                      bookmarked
                        ? 'text-[var(--accent-cobalt)]'
                        : 'text-muted hover:bg-elevated hover:text-primary'
                    }`}
                    title="Bookmark Post"
                  >
                    <Bookmark className={`h-4 w-4 ${bookmarked ? 'fill-current' : ''}`} />
                  </button>
                </div>

                {/* Expandable Live Comments */}
                {openCommentsId === post.id && <PostCommentsPanel postId={post.id} />}
              </article>
            );
          })}
        </div>
      )}

      {/* Editorial Blog Reader Modal */}
      {readingBlog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
          onClick={() => setReadingBlog(null)}
        >
          <div
            className="axiom-panel max-h-[88vh] w-full max-w-3xl overflow-y-auto p-7"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-mono text-[11px] uppercase text-[var(--accent-cobalt)]">
                  {readingBlog.circle} · Editorial Student Blog
                </div>
                <h2 className="mt-1 font-display text-2xl font-extrabold text-primary">
                  {readingBlog.title}
                </h2>
                <div className="mt-1 text-[12.5px] text-secondary">
                  By{' '}
                  <button
                    onClick={() => {
                      setReadingBlog(null);
                      openPublicProfile(readingBlog.authorHandle);
                    }}
                    className="font-semibold text-primary hover:underline"
                  >
                    {readingBlog.authorName} (@{readingBlog.authorHandle})
                  </button>{' '}
                  · {new Date(toMillis(readingBlog.createdAt)).toLocaleDateString()}
                </div>
              </div>
              <button onClick={() => setReadingBlog(null)} className="rounded-lg p-1.5 hover:bg-elevated">
                <X className="h-4 w-4 text-secondary" />
              </button>
            </div>

            {readingBlog.coverImageUrl && (
              <img
                src={readingBlog.coverImageUrl}
                alt={readingBlog.title || 'Cover'}
                className="my-5 max-h-72 w-full rounded-xl border border-subtle object-cover"
              />
            )}

            <div className="mt-5">
              <MarkdownView content={readingBlog.contentMarkdown} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
