import {
  ArrowLeft,
  ArrowUp,
  BookmarkPlus,
  BookOpen,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Globe,
  Highlighter,
  Layers,
  Link2,
  Loader2,
  Lock,
  Plus,
  Search,
  Send,
  Sparkles,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { MarkdownView } from '../../components/MarkdownView';
import { explainWithAI } from '../../services/aiEngine';
import {
  createLibraryItem,
  createStudioWorkspace,
  deleteLibraryItem,
  savePublicLibraryItemToMyShelf,
  toggleLibraryUpvote,
  updateLibraryItem,
} from '../../services/firestoreService';
import { EdgeApiError, formatBytes } from '../../services/edgeApi';
import { resolveEmbedInfo, uploadSparkSafeLibraryFile } from '../../services/mediaService';
import { useCampusStore } from '../../store/useCampusStore';
import type {
  LibraryCategory,
  LibraryClip,
  LibraryItem,
  LibraryResourceType,
  ReadingStatus,
} from '../../types';
import { downloadFileSafely, openFileSafely } from '../../utils/fileHelpers';
import { translate } from '../../utils/i18n';

const LIBRARY_CATEGORIES: Array<'All' | LibraryCategory> = [
  'All',
  'Mathematics',
  'Economics',
  'Computer Science',
  'Languages & IELTS',
  'Sciences',
  'Admissions',
  'General',
];

export function StudentLibrary() {
  const {
    authUid,
    userProfile,
    language,
    subjects,
    myLibrary,
    publicLibrary,
    activeLibraryItemId,
    setActiveLibraryItemId,
    activeSharedLibraryItem,
    setActiveSharedLibraryItem,
    aiSettings,
    tripGroqCircuitBreaker,
    openAiDrawer,
    setActiveStudioId,
    setStudioMode,
    navigate,
    pendingQuickAction,
    clearPendingQuickAction,
    pushToast,
    storageUsage,
    openUpgradeModal,
    refreshStorageUsage,
  } = useCampusStore();

  const [convertingToDeck, setConvertingToDeck] = useState(false);

  const [shelfTab, setShelfTab] = useState<'my_shelf' | 'campus'>('my_shelf');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ReadingStatus>('all');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<'All' | LibraryCategory>('All');

  // Add Resource Modal
  const [addOpen, setAddOpen] = useState(false);
  const [addMode, setAddMode] = useState<'upload' | 'link' | 'markdown'>('link');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<LibraryCategory>('General');
  const [subjectId, setSubjectId] = useState('');
  const [resourceType, setResourceType] = useState<LibraryResourceType>('link');
  const [fileUrl, setFileUrl] = useState('');
  const [contentMarkdown, setContentMarkdown] = useState('');
  const [totalPages, setTotalPages] = useState(1);
  const [isPublic, setIsPublic] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Consume "+ New -> Add Library Resource" quick action from Top Bar
  useEffect(() => {
    if (pendingQuickAction === 'new_library') {
      setAddOpen(true);
      clearPendingQuickAction();
    }
  }, [pendingQuickAction, clearPendingQuickAction]);

  // Reader state
  const [clipQuote, setClipQuote] = useState('');
  const [clipNote, setClipNote] = useState('');
  const [clipPageRef, setClipPageRef] = useState('');
  const [sideAiOpen, setSideAiOpen] = useState(false);
  const [sideAiPrompt, setSideAiPrompt] = useState('');
  const [sideAiLoading, setSideAiLoading] = useState(false);
  const [sideAiReply, setSideAiReply] = useState<string | null>(null);

  const openItem: LibraryItem | null = useMemo(() => {
    if (activeLibraryItemId) {
      const found =
        myLibrary.find((i) => i.id === activeLibraryItemId) ??
        publicLibrary.find((i) => i.id === activeLibraryItemId) ??
        null;
      if (found) return found;
    }
    if (activeSharedLibraryItem) return activeSharedLibraryItem;
    return null;
  }, [activeLibraryItemId, activeSharedLibraryItem, myLibrary, publicLibrary]);

  const filteredMyShelf = useMemo(() => {
    const q = search.trim().toLowerCase();
    return myLibrary.filter((item) => {
      if (statusFilter !== 'all' && item.readingStatus !== statusFilter) return false;
      if (subjectFilter !== 'all' && item.subjectId !== subjectFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [myLibrary, search, statusFilter, subjectFilter]);

  const filteredCampus = useMemo(() => {
    const q = search.trim().toLowerCase();
    return publicLibrary.filter((item) => {
      if (categoryFilter !== 'All' && item.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.ownerName.toLowerCase().includes(q)
      );
    });
  }, [publicLibrary, search, categoryFilter]);

  const handleFileUpload = async (file: File) => {
    if (!authUid) return;
    setUploading(true);
    try {
      const res = await uploadSparkSafeLibraryFile(
        file,
        `library/${authUid}/${Date.now()}_${file.name}`
      );
      setFileUrl(res.url);
      if (!title) setTitle(file.name.replace(/\.[^.]+$/, ''));
      setResourceType(file.type.startsWith('image/') ? 'image' : 'pdf');
      void refreshStorageUsage();
      pushToast({
        title: `Attached ${file.name}`,
        detail: res.viaStorage
          ? 'Saved to Cloudflare Cloud Storage.'
          : 'Ready inside your Study Library.',
        tone: 'success',
      });
    } catch (err) {
      if (
        err instanceof EdgeApiError &&
        (err.code === 'STORAGE_QUOTA_EXCEEDED' || err.code === 'FILE_TOO_LARGE_FOR_PLAN')
      ) {
        openUpgradeModal(err.message, 'plans');
        return;
      }
      pushToast({
        title: 'Use Smart Link for Large PDFs',
        detail: err instanceof Error ? err.message : 'Upload skipped.',
        tone: 'warning',
      });
      setAddMode('link');
    } finally {
      setUploading(false);
    }
  };

  const handleCreateResource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUid || !userProfile || !title.trim()) return;
    setSaving(true);
    try {
      const resolvedType: LibraryResourceType =
        addMode === 'markdown'
          ? resourceType === 'cheat_sheet'
            ? 'cheat_sheet'
            : 'markdown_guide'
          : addMode === 'upload'
            ? resourceType
            : fileUrl.includes('youtube') || fileUrl.includes('youtu.be')
              ? 'video'
              : fileUrl.includes('.pdf') || fileUrl.includes('drive.google.com') || fileUrl.includes('arxiv.org')
                ? 'pdf'
                : 'link';

      const newId = await createLibraryItem({
        ownerUid: authUid,
        ownerName: userProfile.name,
        ownerHandle: userProfile.handle,
        title: title.trim(),
        description: description.trim(),
        resourceType: resolvedType,
        category,
        subjectId: subjectId || null,
        fileUrl: addMode === 'markdown' ? null : fileUrl.trim() || null,
        contentMarkdown: addMode === 'markdown' ? contentMarkdown : null,
        isPublic,
        readingStatus: 'to_read',
        currentPage: 1,
        totalPages: Math.max(1, Number(totalPages) || 1),
        clips: [],
        upvotedBy: [],
        savedCount: 0,
        clonedFromId: null,
      });

      setTitle('');
      setDescription('');
      setFileUrl('');
      setContentMarkdown('');
      setIsPublic(false);
      setAddOpen(false);
      setActiveLibraryItemId(newId);
      pushToast({
        title: 'Resource added to Library',
        detail: isPublic ? 'Visible in My Shelf & Public Campus Library.' : 'Saved privately to My Shelf.',
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Could not save resource',
        detail: err instanceof Error ? err.message : 'Please check your connection and try again.',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveClip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!openItem || !authUid || openItem.ownerUid !== authUid) return;
    if (!clipQuote.trim() && !clipNote.trim()) return;
    const newClip: LibraryClip = {
      id: `clip_${Date.now().toString(36)}`,
      quote: clipQuote.trim(),
      note: clipNote.trim(),
      pageRef: clipPageRef.trim() || `p.${openItem.currentPage}`,
      createdAt: new Date().toISOString(),
    };
    await updateLibraryItem(openItem.id, { clips: [newClip, ...openItem.clips] });
    setClipQuote('');
    setClipNote('');
    setClipPageRef('');
    pushToast({ title: 'Clip saved to resource', tone: 'success' });
  };

  const handleAskSideAi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!openItem || !sideAiPrompt.trim()) return;
    setSideAiLoading(true);
    try {
      const ctx = [
        openItem.description,
        openItem.contentMarkdown || '',
        openItem.clips.map((c) => `Clip (${c.pageRef}): ${c.quote} — ${c.note}`).join('\n'),
      ]
        .filter(Boolean)
        .join('\n\n');

      const res = await explainWithAI({
        question: sideAiPrompt.trim(),
        contextTitle: openItem.title,
        contextText: ctx,
        settings: aiSettings,
        onCircuitTrip: tripGroqCircuitBreaker,
      });
      setSideAiReply(res.data);
    } catch (err) {
      pushToast({
        title: 'AI Explainer error',
        detail: err instanceof Error ? err.message : 'Check provider settings.',
        tone: 'error',
      });
    } finally {
      setSideAiLoading(false);
    }
  };

  /* ---------------- SPLIT-PANE IN-APP READER VIEW ---------------- */
  if (openItem) {
    const isOwner = openItem.ownerUid === authUid;
    const embed = resolveEmbedInfo(openItem.fileUrl);
    const pct = Math.min(
      100,
      Math.round((openItem.currentPage / Math.max(1, openItem.totalPages)) * 100)
    );

    return (
      <div className="flex h-full min-h-0 flex-col overflow-hidden bg-canvas">
        {/* Reader Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-subtle bg-surface px-5 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <button
              onClick={() => {
                setActiveLibraryItemId(null);
                setActiveSharedLibraryItem(null);
                setSideAiReply(null);
              }}
              className="flex items-center gap-1.5 rounded-lg border border-subtle bg-elevated px-2.5 py-1.5 text-[12px] font-semibold text-primary hover:border-strong"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{translate(language, 'nav.library')}</span>
            </button>
            <div className="min-w-0">
              <h1 data-no-translate="true" className="truncate font-display text-[15.5px] font-extrabold text-primary">
                {openItem.title}
              </h1>
              <div className="flex items-center gap-2 font-mono text-[10.5px] text-muted">
                <span>{openItem.category}</span>
                <span>·</span>
                <span>by @{openItem.ownerHandle}</span>
                <span>·</span>
                <span>{openItem.isPublic ? 'Public Campus' : 'Private Shelf'}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!isOwner && userProfile && (
              <button
                onClick={async () => {
                  const clonedId = await savePublicLibraryItemToMyShelf(openItem, userProfile);
                  setActiveLibraryItemId(clonedId);
                  pushToast({
                    title: 'Saved to My Shelf!',
                    detail: 'You now have your own personal reading progress & highlight clips.',
                    tone: 'success',
                  });
                }}
                className="flex items-center gap-1.5 rounded-[9px] bg-[var(--accent-emerald)] px-3 py-1.5 text-[12px] font-semibold text-white"
              >
                <BookmarkPlus className="h-3.5 w-3.5" />
                <span>Save to My Shelf</span>
              </button>
            )}

            {isOwner && (
              <button
                onClick={() =>
                  void updateLibraryItem(openItem.id, { isPublic: !openItem.isPublic })
                }
                className={`flex items-center gap-1.5 rounded-[9px] border px-3 py-1.5 text-[12px] font-semibold ${
                  openItem.isPublic
                    ? 'border-[var(--accent-emerald)]/40 bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)]'
                    : 'border-subtle bg-elevated text-secondary'
                }`}
              >
                {openItem.isPublic ? <Globe className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                <span>{openItem.isPublic ? 'Public' : 'Private'}</span>
              </button>
            )}

            <button
              onClick={() => setSideAiOpen((v) => !v)}
              className={`flex items-center gap-1.5 rounded-[9px] border px-3 py-1.5 text-[12px] font-semibold ${
                sideAiOpen
                  ? 'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt)] text-white'
                  : 'border-[var(--accent-cobalt)]/35 bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Side-by-Side AI</span>
            </button>
          </div>
        </div>

        {/* Split-Pane Body */}
        <div className="grid flex-1 overflow-hidden md:grid-cols-[minmax(0,1fr)_350px]">
          {/* Left: Document / Embed / Markdown Viewport */}
          <div className="flex flex-col overflow-y-auto bg-canvas p-5">
            {openItem.contentMarkdown ? (
              <div data-no-translate="true" className="axiom-card mx-auto w-full max-w-3xl p-7">
                <MarkdownView content={openItem.contentMarkdown} />
              </div>
            ) : embed?.kind === 'iframe' ? (
              <div className="flex flex-1 flex-col overflow-hidden rounded-[12px] border border-subtle bg-surface">
                <div className="flex items-center justify-between gap-2 border-b border-subtle bg-elevated/50 px-4 py-2 font-mono text-[11px] text-secondary">
                  <span>{embed.providerLabel}</span>
                  {openItem.fileUrl && (
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => openFileSafely(openItem.fileUrl!, openItem.title)}
                        className="flex items-center gap-1 font-sans text-[11.5px] font-semibold text-[var(--accent-cobalt)] hover:underline"
                      >
                        <span>Open</span>
                        <ExternalLink className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void downloadFileSafely(openItem.fileUrl!, openItem.title)}
                        className="flex items-center gap-1 font-sans text-[11.5px] font-semibold text-primary hover:text-[var(--accent-cobalt)]"
                      >
                        <Download className="h-3 w-3" />
                        <span>Download</span>
                      </button>
                    </div>
                  )}
                </div>
                <iframe
                  src={embed.embedUrl}
                  title={openItem.title}
                  className="min-h-[520px] w-full flex-1 border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
            ) : embed?.kind === 'image' ? (
              <div className="axiom-card flex flex-1 flex-col items-center justify-center gap-3 p-5">
                <img
                  src={embed.embedUrl}
                  alt={openItem.title}
                  className="max-h-[70vh] rounded-lg object-contain"
                />
                {openItem.fileUrl && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openFileSafely(openItem.fileUrl!, openItem.title)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-subtle bg-canvas px-3 py-1.5 text-[12px] font-semibold text-primary hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Open Full Size</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void downloadFileSafely(openItem.fileUrl!, openItem.title)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-cobalt)] px-3 py-1.5 text-[12px] font-semibold text-white hover:opacity-95"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Download</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="axiom-card mx-auto max-w-xl p-8 text-center">
                <Link2 className="mx-auto h-8 w-8 text-[var(--accent-cobalt)]" />
                <h3 className="mt-3 font-display text-[17px] font-bold text-primary">
                  {openItem.title}
                </h3>
                <p className="mt-1 text-[13px] text-secondary">{openItem.description}</p>
                {openItem.fileUrl && (
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => openFileSafely(openItem.fileUrl!, openItem.title)}
                      className="inline-flex items-center gap-2 rounded-[10px] bg-[var(--accent-cobalt)] px-4 py-2 text-[13px] font-semibold text-white hover:opacity-95"
                    >
                      <span>Open Resource</span>
                      <ExternalLink className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void downloadFileSafely(openItem.fileUrl!, openItem.title)}
                      className="inline-flex items-center gap-2 rounded-[10px] border border-strong bg-surface px-4 py-2 text-[13px] font-semibold text-primary hover:bg-elevated"
                    >
                      <Download className="h-4 w-4" />
                      <span>Download</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right: Reading Progress + Highlight & Note Clips + Side-by-Side AI */}
          <aside className="flex flex-col overflow-y-auto border-l border-subtle bg-surface p-4 space-y-5">
            {/* Reading Progress */}
            {isOwner && (
              <div className="space-y-3 rounded-[11px] border border-subtle bg-canvas p-3.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10.5px] font-bold uppercase text-muted">
                    Reading Progress
                  </span>
                  <span className="font-mono text-[11px] font-bold text-[var(--accent-emerald)]">
                    {pct}%
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'to_read', label: 'To Read' },
                      { id: 'reading', label: 'Reading' },
                      { id: 'finished', label: 'Finished' },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.id}
                      onClick={() => void updateLibraryItem(openItem.id, { readingStatus: st.id })}
                      className={`rounded-md py-1 text-[11px] font-semibold ${
                        openItem.readingStatus === st.id
                          ? 'bg-[var(--accent-cobalt)] text-white'
                          : 'border border-subtle bg-surface text-secondary hover:text-primary'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <label className="font-mono text-[11px] text-secondary">Page</label>
                  <input
                    type="number"
                    min={1}
                    max={Math.max(1, openItem.totalPages)}
                    value={openItem.currentPage}
                    onChange={(e) =>
                      void updateLibraryItem(openItem.id, {
                        currentPage: Math.max(1, Number(e.target.value) || 1),
                      })
                    }
                    className="w-16 rounded border border-subtle bg-surface px-2 py-1 font-mono text-[12px] text-primary"
                  />
                  <span className="font-mono text-[11px] text-muted">/</span>
                  <input
                    type="number"
                    min={1}
                    value={openItem.totalPages}
                    onChange={(e) =>
                      void updateLibraryItem(openItem.id, {
                        totalPages: Math.max(1, Number(e.target.value) || 1),
                      })
                    }
                    className="w-16 rounded border border-subtle bg-surface px-2 py-1 font-mono text-[12px] text-primary"
                  />
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-[var(--border-subtle)]">
                  <div
                    className="h-full rounded-full bg-[var(--accent-emerald)] transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            )}

            {/* Side-by-Side AI Explainer */}
            {sideAiOpen && (
              <div className="space-y-2.5 rounded-[11px] border border-[var(--accent-cobalt)]/40 bg-[var(--accent-cobalt-soft)]/50 p-3.5">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-mono text-[10.5px] font-bold uppercase text-[var(--accent-cobalt)]">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Reader AI Explainer</span>
                  </span>
                  <button
                    onClick={() =>
                      openAiDrawer({
                        contextTitle: openItem.title,
                        contextText: openItem.contentMarkdown || openItem.description,
                      })
                    }
                    className="text-[11px] font-semibold text-[var(--accent-cobalt)] hover:underline"
                  >
                    Expand ⌘J
                  </button>
                </div>

                <form onSubmit={handleAskSideAi} className="flex gap-1.5">
                  <input
                    value={sideAiPrompt}
                    onChange={(e) => setSideAiPrompt(e.target.value)}
                    placeholder="Ask about a theorem, page, or formula..."
                    className="flex-1 rounded-lg border border-subtle bg-surface px-2.5 py-1.5 text-[12px] text-primary"
                  />
                  <button
                    type="submit"
                    disabled={sideAiLoading || !sideAiPrompt.trim()}
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-cobalt)] text-white disabled:opacity-45"
                  >
                    {sideAiLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                  </button>
                </form>

                {sideAiReply && (
                  <div className="max-h-60 overflow-y-auto rounded-lg border border-subtle bg-surface p-3">
                    <MarkdownView content={sideAiReply} className="text-[12px]" />
                  </div>
                )}
              </div>
            )}

            {/* Highlight & Note Clips + Connected Study Loop */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-mono text-[10.5px] font-bold uppercase text-muted">
                  <Highlighter className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
                  <span>Highlight &amp; Note Clips ({openItem.clips.length})</span>
                </div>
                {userProfile && (
                  <button
                    type="button"
                    disabled={convertingToDeck}
                    onClick={async () => {
                      if (!userProfile || convertingToDeck) return;
                      setConvertingToDeck(true);
                      try {
                        const subj = subjects.find((s) => s.id === openItem.subjectId);
                        const clipsCards = openItem.clips.map((c, idx) => ({
                          id: `fc_clip_${Date.now().toString(36)}_${idx}`,
                          front: c.note
                            ? `${c.note} (${c.pageRef})`
                            : `Recall key passage from "${openItem.title}" (${c.pageRef})`,
                          back: c.quote || c.note,
                          topic: subj?.name || openItem.category || 'Library',
                          sourceLabel: `${openItem.title} · ${c.pageRef}`,
                          mastery: 'new' as const,
                        }));

                        const fallbackText =
                          openItem.contentMarkdown || openItem.description || openItem.title;
                        const newStudioId = await createStudioWorkspace(userProfile, {
                          title: `${openItem.title} — Clips Deck`,
                          subjectId: openItem.subjectId || null,
                          subjectName: subj?.name || openItem.category || 'Library',
                          materials: [
                            {
                              id: `mat_lib_${Date.now().toString(36)}`,
                              kind: 'library',
                              refId: openItem.id,
                              title: openItem.title,
                              excerpt: [
                                fallbackText,
                                ...openItem.clips.map((c) => `${c.pageRef}: ${c.quote} — ${c.note}`),
                              ]
                                .filter(Boolean)
                                .join('\n\n')
                                .slice(0, 12000),
                            },
                          ],
                          strokes: [],
                          items: [],
                          mindmapNodes: [
                            {
                              id: 'root',
                              parentId: null,
                              label: openItem.title,
                              notes: openItem.category,
                              x: 360,
                              y: 220,
                              color: 'cobalt',
                            },
                          ],
                          flashcards:
                            clipsCards.length > 0
                              ? clipsCards
                              : [
                                  {
                                    id: `fc_lib_${Date.now().toString(36)}`,
                                    front: `What are the main takeaways from "${openItem.title}"?`,
                                    back: fallbackText.slice(0, 260),
                                    topic: subj?.name || openItem.category || 'Library',
                                    sourceLabel: openItem.title,
                                    mastery: 'new',
                                  },
                                ],
                        });
                        setActiveLibraryItemId(null);
                        setActiveStudioId(newStudioId);
                        setStudioMode('flashcards');
                        navigate('studio');
                        pushToast({
                          title: 'Created 3D Flashcards from Library',
                          detail: `${Math.max(1, clipsCards.length)} card${clipsCards.length === 1 ? '' : 's'} ready to drill in Studio.`,
                          tone: 'success',
                        });
                      } catch {
                        pushToast({ title: 'Could not convert to Flashcards', tone: 'error' });
                      } finally {
                        setConvertingToDeck(false);
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-cobalt)] px-2.5 py-1 text-[11px] font-semibold text-white shadow-2xs transition-opacity hover:opacity-95 disabled:opacity-50"
                    title="Turn your highlight clips directly into a 3D SM-2 Flashcard deck"
                  >
                    {convertingToDeck ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Layers className="h-3 w-3" />
                    )}
                    <span>→ 3D Flashcards</span>
                  </button>
                )}
              </div>

              {isOwner && (
                <form onSubmit={handleSaveClip} className="space-y-2 rounded-[10px] border border-subtle bg-canvas p-3">
                  <textarea
                    rows={2}
                    value={clipQuote}
                    onChange={(e) => setClipQuote(e.target.value)}
                    placeholder="Quote, formula, or key excerpt..."
                    className="w-full rounded-lg border border-subtle bg-surface p-2 text-[12px] text-primary"
                  />
                  <input
                    value={clipNote}
                    onChange={(e) => setClipNote(e.target.value)}
                    placeholder="Your synthesis / takeaway..."
                    className="w-full rounded-lg border border-subtle bg-surface px-2.5 py-1.5 text-[12px] text-primary"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <input
                      value={clipPageRef}
                      onChange={(e) => setClipPageRef(e.target.value)}
                      placeholder={`p.${openItem.currentPage} or 04:12`}
                      className="w-28 rounded-lg border border-subtle bg-surface px-2 py-1 font-mono text-[11px] text-primary"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-[var(--ink-primary)] px-3 py-1 text-[11.5px] font-semibold text-[var(--bg-surface)]"
                    >
                      Save Clip
                    </button>
                  </div>
                </form>
              )}

              <div className="space-y-2">
                {openItem.clips.length === 0 ? (
                  <p className="py-4 text-center text-[12px] text-muted">
                    No highlight clips saved yet.
                  </p>
                ) : (
                  openItem.clips.map((clip) => (
                    <div
                      key={clip.id}
                      className="group rounded-[10px] border border-subtle bg-canvas p-3 text-[12px]"
                    >
                      <div className="flex items-center justify-between font-mono text-[10px] text-muted">
                        <span className="rounded bg-[var(--accent-amber-soft)] px-1.5 py-0.5 font-semibold text-[var(--accent-amber)]">
                          {clip.pageRef}
                        </span>
                        {isOwner && (
                          <button
                            onClick={() =>
                              void updateLibraryItem(openItem.id, {
                                clips: openItem.clips.filter((c) => c.id !== clip.id),
                              })
                            }
                            className="text-muted opacity-0 hover:text-[var(--accent-rose)] group-hover:opacity-100"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                      {clip.quote && (
                        <blockquote className="mt-1.5 border-l-2 border-[var(--accent-amber)] pl-2 italic text-primary">
                          "{clip.quote}"
                        </blockquote>
                      )}
                      {clip.note && <p className="mt-1 text-secondary">{clip.note}</p>}
                    </div>
                  ))
                )}
              </div>
            </div>
          </aside>
        </div>
      </div>
    );
  }

  /* ---------------- DUAL-SHELF LIBRARY BROWSER ---------------- */
  const displayedItems = shelfTab === 'my_shelf' ? filteredMyShelf : filteredCampus;

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 px-5 py-6 pb-14">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-primary">
            {translate(language, 'nav.library')}
          </h1>
          <p className="mt-0.5 text-[13px] text-secondary">
            Store private PDFs, links, and Markdown cheat sheets—or discover public resources shared by students on Campus.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="flex gap-0.5 rounded-[10px] border border-subtle bg-elevated p-1">
            <button
              onClick={() => setShelfTab('my_shelf')}
              className={`flex items-center gap-1.5 rounded-[7px] px-3.5 py-1.5 text-[12.5px] font-semibold transition-all duration-150 active:scale-[0.98] ${
                shelfTab === 'my_shelf'
                  ? 'border border-subtle bg-surface text-primary shadow-xs'
                  : 'border border-transparent text-secondary hover:bg-surface/75 hover:text-[var(--accent-cobalt)] hover:shadow-2xs'
              }`}
            >
              <Lock className="h-3.5 w-3.5 text-[var(--accent-cobalt)]" />
              <span>
                {translate(language, 'library.myShelf')} ({myLibrary.length})
              </span>
            </button>
            <button
              onClick={() => setShelfTab('campus')}
              className={`flex items-center gap-1.5 rounded-[7px] px-3.5 py-1.5 text-[12.5px] font-semibold transition-all duration-150 active:scale-[0.98] ${
                shelfTab === 'campus'
                  ? 'border border-subtle bg-surface text-primary shadow-xs'
                  : 'border border-transparent text-secondary hover:bg-surface/75 hover:text-[var(--accent-cobalt)] hover:shadow-2xs'
              }`}
            >
              <Globe className="h-3.5 w-3.5 text-[var(--accent-emerald)]" />
              <span>
                {translate(language, 'library.campusLibrary')} ({publicLibrary.length})
              </span>
            </button>
          </div>

          <button
            onClick={() => setAddOpen(true)}
            className="flex items-center gap-1.5 rounded-[9px] bg-[var(--accent-cobalt)] px-3.5 py-2 text-[12.5px] font-semibold text-white hover:opacity-95"
          >
            <Plus className="h-4 w-4" />
            <span>{translate(language, 'library.addResource')}</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-[240px] flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search PDFs, cheat sheets, lectures, arXiv..."
            className="w-full rounded-[9px] border border-subtle bg-surface py-2 pl-9 pr-3 text-[13px] text-primary focus:border-[var(--accent-cobalt)] focus:outline-none"
          />
        </div>

        {shelfTab === 'my_shelf' ? (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              className="rounded-[9px] border border-subtle bg-surface px-3 py-1.5 text-[12.5px] text-primary"
            >
              <option value="all">All Subjects</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <div className="flex gap-0.5 rounded-full border border-subtle bg-surface p-0.5">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'to_read', label: 'To Read' },
                  { id: 'reading', label: 'Reading' },
                  { id: 'finished', label: 'Finished' },
                ] as const
              ).map((st) => (
                <button
                  key={st.id}
                  onClick={() => setStatusFilter(st.id)}
                  className={`rounded-full px-3 py-1 text-[11.5px] font-semibold transition-all duration-150 active:scale-[0.98] ${
                    statusFilter === st.id
                      ? 'bg-[var(--ink-primary)] text-[var(--bg-surface)] shadow-2xs'
                      : 'text-secondary hover:bg-[var(--accent-cobalt-soft)]/55 hover:text-[var(--accent-cobalt)]'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {LIBRARY_CATEGORIES.map((cat) => (
              <button
                key={cat}
                onClick={() => setCategoryFilter(cat)}
                className={`rounded-full border px-3 py-1 text-[11.5px] font-medium transition-all duration-150 active:scale-[0.98] ${
                  categoryFilter === cat
                    ? 'border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--bg-surface)] shadow-2xs'
                    : 'border-subtle bg-surface text-secondary hover:border-[var(--accent-cobalt)]/50 hover:bg-[var(--accent-cobalt-soft)]/55 hover:text-[var(--accent-cobalt)]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Items Grid or Empty State */}
      {displayedItems.length === 0 ? (
        <div className="axiom-card py-16 text-center">
          <BookOpen className="mx-auto h-9 w-9 text-muted" />
          <h3 className="mt-3 font-display text-[17px] font-bold text-primary">
            {shelfTab === 'my_shelf'
              ? 'Your personal shelf is clean and ready'
              : 'No public resources in this category yet'}
          </h3>
          <p className="mt-1 text-[13px] text-secondary">
            {shelfTab === 'my_shelf'
              ? 'Upload PDFs, link Google Drive / YouTube / arXiv papers, or write Markdown cheat sheets.'
              : 'Be the first student on Campus to toggle a helpful study guide or formula sheet to Public!'}
          </p>
          <button
            onClick={() => setAddOpen(true)}
            className="mt-4 inline-flex items-center gap-1.5 rounded-[10px] bg-[var(--accent-cobalt)] px-4 py-2 text-[13px] font-semibold text-white"
          >
            <Plus className="h-4 w-4" />
            <span>Upload or link your first Library resource</span>
          </button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {displayedItems.map((item) => {
            const isOwner = item.ownerUid === authUid;
            const upvoted = authUid ? item.upvotedBy.includes(authUid) : false;
            const TypeIcon =
              item.resourceType === 'video'
                ? Video
                : item.resourceType === 'link'
                  ? Link2
                  : FileText;

            return (
              <div
                key={item.id}
                className="axiom-card group flex flex-col justify-between p-4 transition-all hover:border-strong"
              >
                <div onClick={() => setActiveLibraryItemId(item.id)} className="cursor-pointer">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1 rounded bg-elevated px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-secondary">
                      <TypeIcon className="h-3 w-3 text-[var(--accent-cobalt)]" />
                      {item.resourceType.replace('_', ' ')}
                    </span>
                    <span className="rounded bg-canvas px-2 py-0.5 font-mono text-[10px] text-muted border border-subtle">
                      {item.category}
                    </span>
                  </div>

                  <h3 data-no-translate="true" className="mt-2.5 font-display text-[15px] font-bold text-primary group-hover:text-[var(--accent-cobalt)]">
                    {item.title}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-[12.5px] text-secondary">
                    {item.description ||
                      (item.contentMarkdown
                        ? item.contentMarkdown
                            .replace(/[#>*`[\]()$_]/g, ' ')
                            .replace(/\s+/g, ' ')
                            .trim()
                            .slice(0, 140)
                        : item.clips[0]?.quote ||
                          (item.fileUrl && item.fileUrl.startsWith('http')
                            ? (() => {
                                try {
                                  return `Linked resource · ${new URL(item.fileUrl).hostname}`;
                                } catch {
                                  return `${item.category} study resource`;
                                }
                              })()
                            : `${item.category} · ${item.resourceType.replace('_', ' ')}`))}
                  </p>

                  {shelfTab === 'my_shelf' && (() => {
                    const cardPct = Math.min(
                      100,
                      Math.round((item.currentPage / Math.max(1, item.totalPages)) * 100)
                    );
                    return (
                      <div className="mt-3 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 font-mono text-[10.5px] text-muted tabular-nums">
                          <span
                            className={`rounded px-1.5 py-0.5 font-semibold uppercase ${
                              item.readingStatus === 'finished'
                                ? 'bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)]'
                                : item.readingStatus === 'reading'
                                  ? 'bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]'
                                  : 'bg-elevated text-secondary'
                            }`}
                          >
                            {item.readingStatus.replace('_', ' ')}
                          </span>
                          <span>
                            p.{item.currentPage}/{item.totalPages} · {item.clips.length}{' '}
                            {item.clips.length === 1 ? 'clip' : 'clips'}
                          </span>
                        </div>
                        <div className="h-1 overflow-hidden rounded-full bg-[var(--border-subtle)]">
                          <div
                            className="h-full rounded-full bg-[var(--accent-emerald)] transition-all"
                            style={{ width: `${item.readingStatus === 'finished' ? 100 : cardPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })()}
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-subtle pt-3">
                  <span className="font-mono text-[10.5px] text-muted">
                    @{item.ownerHandle} · {item.savedCount}{' '}
                    {item.savedCount === 1 ? 'save' : 'saves'}
                  </span>

                  <div className="flex items-center gap-1.5">
                    {shelfTab === 'campus' && authUid && (
                      <>
                        <button
                          onClick={() => void toggleLibraryUpvote(item.id, authUid, upvoted)}
                          className={`flex items-center gap-1 rounded-md border px-2 py-1 font-mono text-[11px] font-semibold ${
                            upvoted
                              ? 'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]'
                              : 'border-subtle bg-canvas text-secondary hover:text-primary'
                          }`}
                        >
                          <ArrowUp className="h-3 w-3" />
                          <span>{item.upvotedBy.length}</span>
                        </button>
                        {!isOwner && userProfile && (
                          <button
                            onClick={async () => {
                              await savePublicLibraryItemToMyShelf(item, userProfile);
                              pushToast({
                                title: 'Cloned to My Shelf!',
                                detail: `"${item.title}" is now on your personal shelf.`,
                                tone: 'success',
                              });
                            }}
                            className="flex items-center gap-1 rounded-md bg-[var(--accent-emerald)] px-2.5 py-1 text-[11px] font-semibold text-white"
                          >
                            <BookmarkPlus className="h-3 w-3" />
                            <span>Save</span>
                          </button>
                        )}
                      </>
                    )}

                    {isOwner && (
                      <button
                        onClick={() => void deleteLibraryItem(item.id)}
                        className="rounded p-1 text-muted hover:text-[var(--accent-rose)]"
                        title="Delete Resource"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}

                    <button
                      onClick={() => setActiveLibraryItemId(item.id)}
                      className="rounded-md border border-strong bg-surface px-2.5 py-1 text-[11.5px] font-semibold text-primary hover:bg-elevated"
                    >
                      Read
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ADD RESOURCE MODAL */}
      {addOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
          onClick={() => setAddOpen(false)}
        >
          <form
            onSubmit={handleCreateResource}
            onClick={(e) => e.stopPropagation()}
            className="axiom-panel max-h-[90vh] w-full max-w-xl overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-[17px] font-extrabold text-primary">
                Add Library Resource
              </h2>
              <button type="button" onClick={() => setAddOpen(false)}>
                <X className="h-4 w-4 text-secondary" />
              </button>
            </div>

            {/* 3 Source Mode Tabs */}
            <div className="grid grid-cols-3 gap-1.5 rounded-[10px] border border-subtle bg-elevated p-1">
              {(
                [
                  { id: 'link', label: 'Smart Link', icon: Link2 },
                  { id: 'upload', label: 'Upload PDF / Img', icon: Upload },
                  { id: 'markdown', label: 'Markdown Guide', icon: FileText },
                ] as const
              ).map((m) => {
                const Icon = m.icon;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setAddMode(m.id)}
                    className={`flex items-center justify-center gap-1.5 rounded-[7px] py-1.5 text-[12px] font-semibold ${
                      addMode === m.id
                        ? 'border border-subtle bg-surface text-primary shadow-xs'
                        : 'text-secondary hover:text-primary'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-primary">Title *</label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Linear Algebra Midterm Formula Sheet"
                  className="w-full rounded-lg border border-subtle bg-canvas px-3 py-2 text-[13px] text-primary"
                />
              </div>

              <div>
                <label className="mb-1 block text-[12px] font-semibold text-primary">
                  Short Description
                </label>
                <input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="What chapters, concepts, or exam prep does this cover?"
                  className="w-full rounded-lg border border-subtle bg-canvas px-3 py-2 text-[12.5px] text-primary"
                />
              </div>

              <div className="grid gap-2.5 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-primary">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as LibraryCategory)}
                    className="w-full rounded-lg border border-subtle bg-canvas px-2.5 py-2 text-[12px] text-primary"
                  >
                    {LIBRARY_CATEGORIES.filter((c) => c !== 'All').map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-primary">Subject</label>
                  <select
                    value={subjectId}
                    onChange={(e) => setSubjectId(e.target.value)}
                    className="w-full rounded-lg border border-subtle bg-canvas px-2.5 py-2 text-[12px] text-primary"
                  >
                    <option value="">None</option>
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-primary">
                    Total Pages
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={totalPages}
                    onChange={(e) => setTotalPages(Number(e.target.value))}
                    className="w-full rounded-lg border border-subtle bg-canvas px-2.5 py-2 font-mono text-[12px] text-primary"
                  />
                </div>
              </div>

              {addMode === 'link' && (
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-primary">
                    Resource URL (Google Drive PDF, YouTube, arXiv, GitHub, or Web) *
                  </label>
                  <input
                    required
                    type="url"
                    value={fileUrl}
                    onChange={(e) => setFileUrl(e.target.value)}
                    placeholder="https://drive.google.com/file/d/.../view or https://arxiv.org/abs/..."
                    className="w-full rounded-lg border border-subtle bg-canvas px-3 py-2 font-mono text-[12px] text-primary"
                  />
                  {fileUrl && resolveEmbedInfo(fileUrl) && (
                    <div className="mt-1.5 flex items-center gap-1.5 font-mono text-[11px] text-[var(--accent-emerald)]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Auto-embed ready: {resolveEmbedInfo(fileUrl)!.providerLabel}</span>
                    </div>
                  )}
                </div>
              )}

              {addMode === 'upload' && (
                <div className="rounded-[10px] border border-dashed border-strong bg-canvas p-4 text-center">
                  {uploading ? (
                    <Loader2 className="mx-auto h-6 w-6 animate-spin text-[var(--accent-cobalt)]" />
                  ) : (
                    <Upload className="mx-auto h-6 w-6 text-[var(--accent-cobalt)]" />
                  )}
                  <p className="mt-1.5 text-[12.5px] font-semibold text-primary">
                    Upload PDF or Diagram Image
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted">
                    {storageUsage?.planLabel || 'Student Free'}: up to{' '}
                    {formatBytes(storageUsage?.maxFileBytes ?? 5 * 1024 * 1024)}/file ·{' '}
                    {formatBytes(storageUsage?.remainingBytes ?? 25 * 1024 * 1024)} free{' '}
                    {storageUsage?.plan !== 'pro' && (
                      <button
                        type="button"
                        onClick={() => openUpgradeModal(null, 'plans')}
                        className="ml-1 font-semibold text-[var(--accent-cobalt)] hover:underline"
                      >
                        Increase limit
                      </button>
                    )}
                  </p>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-2 rounded-lg border border-strong bg-surface px-3 py-1.5 text-[12px] font-semibold text-primary"
                  >
                    Choose File
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/pdf,image/*"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleFileUpload(f);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                  {fileUrl && (
                    <p className="mt-2 font-mono text-[11px] text-[var(--accent-emerald)]">
                      File ready to save ✓
                    </p>
                  )}
                </div>
              )}

              {addMode === 'markdown' && (
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-primary">
                    Markdown Study Guide / Cheat Sheet *
                  </label>
                  <textarea
                    required
                    rows={6}
                    value={contentMarkdown}
                    onChange={(e) => setContentMarkdown(e.target.value)}
                    placeholder="# Exam Formula Sheet&#10;&#10;- Key theorem 1..."
                    className="w-full rounded-lg border border-subtle bg-canvas p-3 font-mono text-[12px] text-primary"
                  />
                </div>
              )}

              {/* Private vs Public Toggle */}
              <label className="flex cursor-pointer items-center justify-between rounded-[10px] border border-subtle bg-elevated/55 px-3.5 py-2.5">
                <div>
                  <div className="text-[12.5px] font-semibold text-primary">
                    Share publicly in Campus Library
                  </div>
                  <div className="text-[11px] text-secondary">
                    Other verified students can read, upvote, and save a copy to their shelf.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={isPublic}
                  onChange={(e) => setIsPublic(e.target.checked)}
                  className="h-4 w-4 accent-[var(--accent-emerald)]"
                />
              </label>
            </div>

            <div className="flex justify-end gap-2 border-t border-subtle pt-3">
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="rounded-lg border border-subtle px-3.5 py-2 text-[12.5px] text-secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || uploading}
                className="flex items-center gap-1.5 rounded-lg bg-[var(--accent-cobalt)] px-4 py-2 text-[12.5px] font-semibold text-white disabled:opacity-55"
              >
                {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Save to Library</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
