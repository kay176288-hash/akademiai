import {
  ArrowLeft,
  BookMarked,
  BookOpen,
  Check,
  Columns2,
  Edit3,
  Eye,
  FileText,
  FolderOpen,
  Plus,
  Search,
  Sparkles,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { MarkdownView } from '../../components/MarkdownView';
import {
  addSubject,
  createNote,
  deleteNote,
  deleteSubject,
  toMillis,
  updateNote,
  updateSubject,
} from '../../services/firestoreService';
import { useCampusStore } from '../../store/useCampusStore';
import type { SubjectColor, SubjectDoc } from '../../types';
import { getLanguageSpec, translate } from '../../utils/i18n';
import { SUBJECT_COLOR_STYLES } from '../../utils/subjectColors';

const SUBJECT_SWATCHES: Array<{ id: SubjectColor; label: string; hex: string }> = [
  { id: 'cobalt', label: 'Blue', hex: '#3B5BDB' },
  { id: 'emerald', label: 'Green', hex: '#0F9F6E' },
  { id: 'amber', label: 'Amber', hex: '#D98A0E' },
  { id: 'orange', label: 'Orange', hex: '#EA6A25' },
  { id: 'slate', label: 'Slate', hex: '#64748B' },
];

export function SubjectsNotesWorkspace() {
  const {
    authUid,
    language,
    subjects,
    notes,
    myLibrary,
    activeNoteId,
    setActiveNoteId,
    activeSharedNote,
    setActiveSharedNote,
    activeSubjectFilterId,
    setActiveSubjectFilterId,
    pendingQuickAction,
    clearPendingQuickAction,
    setActiveLibraryItemId,
    navigate,
    openAiDrawer,
    pushToast,
  } = useCampusStore();

  // Clean separated view state:
  // 'subjects' = full-width multi-column Subjects Grid
  // 'notes'    = full-width Notes browser (optionally filtered to one subject)
  // 'editor'   = full-width distraction-free Note Writing Studio
  const [section, setSection] = useState<'subjects' | 'notes'>('subjects');
  const [filterSubjectId, setFilterSubjectId] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [editorMode, setEditorMode] = useState<'edit' | 'split' | 'preview'>('split');

  // Add / Edit Subject modal
  const [addSubjOpen, setAddSubjOpen] = useState(false);
  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [subjName, setSubjName] = useState('');
  const [subjTeacher, setSubjTeacher] = useState('');
  const [subjGrade, setSubjGrade] = useState('');
  const [subjColor, setSubjColor] = useState<SubjectColor>('cobalt');

  const openAddSubjectModal = () => {
    setEditingSubjectId(null);
    setSubjName('');
    setSubjTeacher('');
    setSubjGrade('');
    setSubjColor('cobalt');
    setAddSubjOpen(true);
  };

  const openEditSubjectModal = (subj: SubjectDoc) => {
    setEditingSubjectId(subj.id);
    setSubjName(subj.name);
    setSubjTeacher(subj.teacherOrSource || '');
    setSubjGrade(subj.currentGrade || '');
    setSubjColor(subj.color || 'cobalt');
    setAddSubjOpen(true);
  };

  // Active note drafts (only active when user clicks into a note!)
  const activeNote = useMemo(
    () => (activeNoteId ? notes.find((n) => n.id === activeNoteId) ?? null : null),
    [notes, activeNoteId]
  );

  const [titleDraft, setTitleDraft] = useState('');
  const [contentDraft, setContentDraft] = useState('');
  const [tagInput, setTagInput] = useState('');
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');

  // Highlight-to-Ask Co-Pilot pill
  const [selectionPill, setSelectionPill] = useState<{ text: string; top: number; left: number } | null>(
    null
  );
  const editorContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (activeNote) {
      setTitleDraft(activeNote.title);
      setContentDraft(activeNote.contentMarkdown);
      setSaveState('saved');
    }
  }, [activeNote?.id]);

  // Jump directly into a specific subject's Notes when clicked from Dashboard "My Subjects"
  useEffect(() => {
    if (activeSubjectFilterId) {
      setActiveNoteId(null);
      setFilterSubjectId(activeSubjectFilterId);
      setSection('notes');
      setActiveSubjectFilterId(null);
    }
  }, [activeSubjectFilterId, setActiveNoteId, setActiveSubjectFilterId]);

  // Consume "+ New -> New Study Note" quick action from Top Bar
  useEffect(() => {
    if (pendingQuickAction === 'new_note' && authUid) {
      clearPendingQuickAction();
      setSection('notes');
      void handleCreateNote();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingQuickAction, authUid]);

  // Debounced auto-save
  useEffect(() => {
    if (!authUid || !activeNote) return;
    if (titleDraft === activeNote.title && contentDraft === activeNote.contentMarkdown) return;
    setSaveState('saving');
    const timer = window.setTimeout(() => {
      void updateNote(authUid, activeNote.id, {
        title: titleDraft.trim() || 'Untitled Note',
        contentMarkdown: contentDraft,
      }).then(() => setSaveState('saved'));
    }, 650);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [titleDraft, contentDraft, activeNote?.id, authUid]);

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const filteredSubjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return subjects;
    return subjects.filter(
      (s) =>
        s.name.toLowerCase().includes(q) || s.teacherOrSource.toLowerCase().includes(q)
    );
  }, [subjects, search]);

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notes.filter((n) => {
      if (filterSubjectId !== 'all' && n.subjectId !== filterSubjectId) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.contentMarkdown.toLowerCase().includes(q) ||
        n.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [notes, filterSubjectId, search]);

  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUid || !subjName.trim()) return;
    if (editingSubjectId) {
      await updateSubject(authUid, editingSubjectId, {
        name: subjName.trim(),
        teacherOrSource: subjTeacher.trim(),
        currentGrade: subjGrade.trim(),
        color: subjColor,
      });
      pushToast({ title: 'Subject updated', tone: 'success' });
    } else {
      await addSubject(authUid, {
        name: subjName.trim(),
        teacherOrSource: subjTeacher.trim(),
        currentGrade: subjGrade.trim(),
        color: subjColor,
      });
      pushToast({ title: 'Subject added', tone: 'success' });
    }
    setEditingSubjectId(null);
    setSubjName('');
    setSubjTeacher('');
    setSubjGrade('');
    setSubjColor('cobalt');
    setAddSubjOpen(false);
  };

  const handleCreateNote = async (explicitSubjectId?: string) => {
    if (!authUid) return;
    const targetSubj =
      explicitSubjectId !== undefined
        ? explicitSubjectId
        : filterSubjectId !== 'all'
          ? filterSubjectId
          : subjects[0]?.id || '';
    const newId = await createNote(authUid, {
      subjectId: targetSubj,
      title: 'Untitled Study Note',
      contentMarkdown: '## Key Takeaways\n\n- ',
      tags: [],
      linkedLibraryIds: [],
    });
    setActiveNoteId(newId);
  };

  const handleAddTag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUid || !activeNote) return;
    const clean = tagInput.trim().toLowerCase().replace(/^#/, '').replace(/\s+/g, '-');
    if (!clean || activeNote.tags.includes(clean)) {
      setTagInput('');
      return;
    }
    await updateNote(authUid, activeNote.id, { tags: [...activeNote.tags, clean] });
    setTagInput('');
  };

  const handleToggleLibraryLink = async (libId: string) => {
    if (!authUid || !activeNote) return;
    const current = activeNote.linkedLibraryIds ?? [];
    const next = current.includes(libId)
      ? current.filter((x) => x !== libId)
      : [...current, libId];
    await updateNote(authUid, activeNote.id, { linkedLibraryIds: next });
  };

  const checkTextSelection = () => {
    const sel = window.getSelection();
    const selectedText = sel?.toString().trim() ?? '';
    const container = editorContainerRef.current;

    if (!container || selectedText.length < 4) {
      const activeEl = document.activeElement;
      if (activeEl instanceof HTMLTextAreaElement && container?.contains(activeEl)) {
        const sub = activeEl.value
          .slice(activeEl.selectionStart, activeEl.selectionEnd)
          .trim();
        if (sub.length >= 4) {
          const rect = activeEl.getBoundingClientRect();
          const cRect = container.getBoundingClientRect();
          setSelectionPill({
            text: sub,
            top: Math.max(8, rect.top - cRect.top + 10),
            left: Math.min(cRect.width - 170, Math.max(12, rect.width / 2 - 70)),
          });
          return;
        }
      }
      setSelectionPill(null);
      return;
    }

    if (sel && sel.rangeCount > 0) {
      const rangeRect = sel.getRangeAt(0).getBoundingClientRect();
      const cRect = container.getBoundingClientRect();
      setSelectionPill({
        text: selectedText,
        top: Math.max(8, rangeRect.top - cRect.top - 40),
        left: Math.min(cRect.width - 175, Math.max(12, rangeRect.left - cRect.left)),
      });
    }
  };

  if (activeSharedNote && !activeNote) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 px-5 py-6 pb-14">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setActiveSharedNote(null)}
            className="flex items-center gap-1.5 rounded-lg border border-subtle bg-elevated px-3 py-1.5 text-[12px] font-semibold text-primary hover:border-strong"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{translate(language, 'notes.notes')}</span>
          </button>
          <button
            type="button"
            onClick={async () => {
              if (!authUid) return;
              const newId = await createNote(authUid, {
                subjectId: subjects[0]?.id || '',
                title: activeSharedNote.title,
                contentMarkdown: activeSharedNote.contentMarkdown,
                tags: activeSharedNote.tags || [],
              });
              setActiveSharedNote(null);
              setActiveNoteId(newId);
              pushToast({ title: 'Saved copy to My Notes', tone: 'success' });
            }}
            className="flex items-center gap-1.5 rounded-[9px] bg-[var(--accent-cobalt)] px-3.5 py-2 text-[12.5px] font-semibold text-white shadow-xs hover:opacity-95"
          >
            <Plus className="h-4 w-4" />
            <span>Save Copy to My Notes</span>
          </button>
        </div>

        <div className="axiom-panel space-y-3 p-6">
          <div className="font-mono text-[10.5px] font-bold uppercase text-[var(--accent-cobalt)]">
            Shared Study Note
          </div>
          <h1 className="font-display text-2xl font-extrabold text-primary">
            {activeSharedNote.title}
          </h1>
          {activeSharedNote.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {activeSharedNote.tags.map((t) => (
                <span
                  key={t}
                  className="rounded bg-elevated px-2 py-0.5 font-mono text-[11px] text-secondary"
                >
                  #{t}
                </span>
              ))}
            </div>
          )}
          <div className="border-t border-subtle pt-4">
            <MarkdownView content={activeSharedNote.contentMarkdown || '*Empty note.*'} />
          </div>
        </div>
      </div>
    );
  }

  /* =====================================================================
     MODE 3: DEDICATED FULL-WIDTH NOTE WRITING STUDIO (ZERO CLUTTER)
     ===================================================================== */
  if (activeNote) {
    return (
      <div
        ref={editorContainerRef}
        onMouseUp={checkTextSelection}
        onKeyUp={checkTextSelection}
        className="relative flex h-[calc(100vh-56px)] flex-col overflow-hidden bg-surface"
      >
        {/* Floating Highlight-to-Ask Co-Pilot Pill */}
        {selectionPill && (
          <button
            onMouseDown={(e) => {
              e.preventDefault();
              openAiDrawer({
                contextTitle: activeNote.title,
                contextText: selectionPill.text,
                presetPrompt: 'Explain this highlighted excerpt clearly with an intuition and example.',
              });
              setSelectionPill(null);
            }}
            style={{ top: selectionPill.top, left: selectionPill.left }}
            className="absolute z-30 flex items-center gap-1.5 rounded-full bg-[var(--accent-cobalt)] px-3.5 py-1.5 text-[12px] font-semibold text-white shadow-lg transition-transform hover:scale-105"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Ask Co-Pilot</span>
          </button>
        )}

        {/* Top Studio Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-subtle px-6 py-3">
          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                setActiveNoteId(null);
                setSection('notes');
              }}
              className="flex items-center gap-1.5 rounded-lg border border-subtle bg-elevated px-3 py-1.5 text-[12px] font-semibold text-primary hover:border-strong"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>All Notes</span>
            </button>

            <select
              value={activeNote.subjectId}
              onChange={(e) =>
                authUid && void updateNote(authUid, activeNote.id, { subjectId: e.target.value })
              }
              className="rounded-lg border border-subtle bg-canvas px-2.5 py-1.5 text-[12px] font-semibold text-primary"
            >
              <option value="">General Subject</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>

            <span className="flex items-center gap-1 text-[11.5px] text-muted">
              <Check className="h-3.5 w-3.5 text-[var(--accent-emerald)]" />
              {saveState === 'saving' ? 'Saving...' : 'Saved'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() =>
                openAiDrawer({
                  contextTitle: titleDraft,
                  contextText: contentDraft,
                  presetPrompt:
                    'Summarize the key concepts in this note and quiz me on what could show up on a test.',
                })
              }
              className="flex items-center gap-1.5 rounded-[9px] border border-[var(--accent-cobalt)]/35 bg-[var(--accent-cobalt-soft)] px-3 py-1.5 text-[12px] font-semibold text-[var(--accent-cobalt)]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Ask Co-Pilot</span>
            </button>

            <div className="flex gap-0.5 rounded-lg border border-subtle bg-elevated p-0.5">
              {(
                [
                  { id: 'edit', icon: Edit3, label: 'Write' },
                  { id: 'split', icon: Columns2, label: 'Split' },
                  { id: 'preview', icon: Eye, label: 'Read' },
                ] as const
              ).map((m) => {
                const Icon = m.icon;
                return (
                  <button
                    key={m.id}
                    onClick={() => setEditorMode(m.id)}
                    className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-[11.5px] font-semibold transition-all duration-150 active:scale-[0.98] ${
                      editorMode === m.id
                        ? 'bg-surface text-primary shadow-xs'
                        : 'text-muted hover:bg-surface/75 hover:text-[var(--accent-cobalt)] hover:shadow-2xs'
                    }`}
                  >
                    <Icon className="h-3 w-3" />
                    <span className="hidden sm:inline">{m.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              onClick={async () => {
                if (!authUid) return;
                await deleteNote(authUid, activeNote.id);
                setActiveNoteId(null);
                setSection('notes');
                pushToast({ title: 'Note deleted', tone: 'info' });
              }}
              className="rounded-lg border border-subtle p-1.5 text-muted hover:text-[var(--accent-rose)]"
              title="Delete note"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Title, Tags & Linked Resources */}
        <div className="border-b border-subtle bg-canvas/35 px-6 py-4">
          <div className="mx-auto max-w-5xl space-y-2.5">
            <input
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              placeholder="Note title..."
              className="w-full bg-transparent font-display text-2xl font-extrabold text-primary placeholder:text-muted focus:outline-none"
            />
            <div className="flex flex-wrap items-center gap-2">
              {activeNote.tags.map((t) => (
                <span
                  key={t}
                  className="flex items-center gap-1 rounded-full border border-subtle bg-surface px-2.5 py-0.5 font-mono text-[11px] text-secondary"
                >
                  <Tag className="h-2.5 w-2.5 text-muted" />
                  #{t}
                  <button
                    onClick={() =>
                      authUid &&
                      void updateNote(authUid, activeNote.id, {
                        tags: activeNote.tags.filter((x) => x !== t),
                      })
                    }
                    className="ml-0.5 text-muted hover:text-[var(--accent-rose)]"
                  >
                    ×
                  </button>
                </span>
              ))}
              <form onSubmit={handleAddTag}>
                <input
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  placeholder="+ #tag"
                  className="w-24 rounded-full border border-dashed border-strong bg-transparent px-2.5 py-0.5 font-mono text-[11px] text-primary placeholder:text-muted focus:border-[var(--accent-cobalt)] focus:outline-none"
                />
              </form>

              {myLibrary.length > 0 && (
                <select
                  value=""
                  onChange={(e) => {
                    if (e.target.value) void handleToggleLibraryLink(e.target.value);
                  }}
                  className="ml-auto rounded-lg border border-subtle bg-surface px-2.5 py-1 text-[11.5px] text-secondary"
                >
                  <option value="">+ Link Library PDF / Guide</option>
                  {myLibrary.map((lib) => (
                    <option key={lib.id} value={lib.id}>
                      {lib.title}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {(activeNote.linkedLibraryIds?.length ?? 0) > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {activeNote.linkedLibraryIds!.map((lid) => {
                  const item = myLibrary.find((l) => l.id === lid);
                  if (!item) return null;
                  return (
                    <button
                      key={lid}
                      onClick={() => {
                        setActiveLibraryItemId(lid);
                        navigate('library');
                      }}
                      className="flex items-center gap-1.5 rounded-md border border-[var(--accent-emerald)]/35 bg-[var(--accent-emerald-soft)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--accent-emerald)]"
                    >
                      <BookOpen className="h-3 w-3" />
                      <span>{item.title}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Full-Width Editor & Preview */}
        <div
          className={`grid flex-1 overflow-hidden ${
            editorMode === 'split'
              ? 'md:grid-cols-2 md:divide-x md:divide-[var(--border-subtle)]'
              : 'grid-cols-1'
          }`}
        >
          {(editorMode === 'edit' || editorMode === 'split') && (
            <textarea
              value={contentDraft}
              onChange={(e) => setContentDraft(e.target.value)}
              placeholder="Write your notes in clean Markdown... Highlight any confusing phrase to ask Co-Pilot."
              className={`h-full w-full resize-none bg-surface p-7 font-mono text-[13.5px] leading-relaxed text-primary placeholder:text-muted focus:outline-none ${
                editorMode === 'edit' ? 'mx-auto max-w-4xl' : ''
              }`}
            />
          )}
          {(editorMode === 'preview' || editorMode === 'split') && (
            <div className="h-full overflow-y-auto bg-canvas/40 p-7">
              <div data-no-translate="true" className={editorMode === 'preview' ? 'mx-auto max-w-3xl' : ''}>
                <MarkdownView
                  content={contentDraft || '*Start typing to preview formatted Markdown...*'}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  /* =====================================================================
     MODES 1 & 2: CLEAN SEPARATED SUBJECTS GRID vs NOTES BROWSER
     ===================================================================== */
  const activeFilterSubject =
    filterSubjectId !== 'all' ? subjectMap.get(filterSubjectId) ?? null : null;

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 px-6 py-6 pb-16">
      {/* Top Bar with Clean Segmented Switch between Subjects and Notes */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-primary">
            {translate(language, 'notes.title')}
          </h1>
          <p className="mt-0.5 text-[13px] text-secondary">
            Browse all your classes at a glance, then jump into a clean distraction-free writing canvas for notes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Separated Section Switcher */}
          <div className="flex gap-0.5 rounded-[11px] border border-subtle bg-elevated p-1">
            <button
              onClick={() => {
                setSection('subjects');
                setFilterSubjectId('all');
              }}
              className={`flex items-center gap-1.5 rounded-[8px] px-4 py-1.5 text-[12.5px] font-semibold transition-all duration-150 active:scale-[0.98] ${
                section === 'subjects'
                  ? 'bg-surface text-primary shadow-xs ring-1 ring-[var(--border-subtle)]'
                  : 'text-secondary hover:bg-[var(--accent-cobalt-soft)]/70 hover:text-[var(--accent-cobalt)] hover:shadow-2xs'
              }`}
            >
              <FolderOpen className="h-3.5 w-3.5" />
              <span>{translate(language, 'notes.subjects')} ({subjects.length})</span>
            </button>
            <button
              onClick={() => setSection('notes')}
              className={`flex items-center gap-1.5 rounded-[8px] px-4 py-1.5 text-[12.5px] font-semibold transition-all duration-150 active:scale-[0.98] ${
                section === 'notes'
                  ? 'bg-surface text-primary shadow-xs ring-1 ring-[var(--border-subtle)]'
                  : 'text-secondary hover:bg-[var(--accent-cobalt-soft)]/70 hover:text-[var(--accent-cobalt)] hover:shadow-2xs'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              <span>{translate(language, 'notes.notes')} ({notes.length})</span>
            </button>
          </div>

          {section === 'subjects' ? (
            <button
              onClick={openAddSubjectModal}
              className="flex items-center gap-1.5 rounded-[10px] bg-[var(--accent-cobalt)] px-3.5 py-2 text-[12.5px] font-semibold text-white shadow-xs transition-all duration-150 hover:opacity-95 hover:shadow-md active:scale-95"
            >
              <Plus className="h-4 w-4" />
              <span>{translate(language, 'notes.addSubject')}</span>
            </button>
          ) : (
            <button
              onClick={() => void handleCreateNote()}
              className="flex items-center gap-1.5 rounded-[10px] bg-[var(--accent-cobalt)] px-3.5 py-2 text-[12.5px] font-semibold text-white shadow-xs transition-all duration-150 hover:opacity-95 hover:shadow-md active:scale-95"
            >
              <Plus className="h-4 w-4" />
              <span>{translate(language, 'notes.newNote')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Search & Subject Context Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              section === 'subjects'
                ? 'Search subjects or teachers...'
                : 'Search notes or #tags...'
            }
            className="w-full rounded-[10px] border border-subtle bg-surface py-2 pl-9 pr-3 text-[13px] text-primary placeholder:text-muted focus:border-[var(--accent-cobalt)] focus:outline-none"
          />
        </div>

        {section === 'notes' && (
          <div className="flex flex-wrap items-center gap-2">
            {activeFilterSubject && (
              <button
                onClick={() => setFilterSubjectId('all')}
                className="flex items-center gap-1.5 rounded-full border border-[var(--accent-cobalt)]/35 bg-[var(--accent-cobalt-soft)] px-3 py-1 text-[12px] font-semibold text-[var(--accent-cobalt)]"
              >
                <span>Filtered: {activeFilterSubject.name}</span>
                <X className="h-3 w-3" />
              </button>
            )}
            <select
              value={filterSubjectId}
              onChange={(e) => setFilterSubjectId(e.target.value)}
              className="rounded-[10px] border border-subtle bg-surface px-3 py-1.5 text-[12.5px] font-medium text-primary"
            >
              <option value="all">All Subjects</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* VIEW A: SPACIOUS MULTI-COLUMN SUBJECTS GRID (ALL SUBJECTS VISIBLE AT ONCE!) */}
      {section === 'subjects' && (
        <>
          {filteredSubjects.length === 0 ? (
            <div className="axiom-card py-16 text-center">
              <BookMarked className="mx-auto h-9 w-9 text-muted" />
              <h3 className="mt-3 font-display text-[17px] font-bold text-primary">
                No subjects yet
              </h3>
              <p className="mt-1 text-[13px] text-secondary">
                Add your school subjects manually or upload your timetable photo in Co-Pilot (`⌘J`) to auto-import all of them.
              </p>
              <button
                onClick={() => setAddSubjOpen(true)}
                className="mt-4 inline-flex items-center gap-1.5 rounded-[10px] bg-[var(--accent-cobalt)] px-4 py-2 text-[13px] font-semibold text-white"
              >
                <Plus className="h-4 w-4" />
                <span>Add Your First Subject</span>
              </button>
            </div>
          ) : (
            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredSubjects.map((s) => {
                const count = notes.filter((n) => n.subjectId === s.id).length;
                const style = SUBJECT_COLOR_STYLES[s.color];
                return (
                  <div
                    key={s.id}
                    onClick={() => {
                      setFilterSubjectId(s.id);
                      setSection('notes');
                    }}
                    className={`axiom-card group flex cursor-pointer flex-col justify-between border-l-[3.5px] p-4 transition-all duration-150 hover:-translate-y-0.5 hover:border-[var(--accent-cobalt)]/60 hover:bg-[var(--accent-cobalt-soft)]/20 hover:shadow-md ${style.border}`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${style.dot}`} />
                          <h3 data-no-translate="true" className="truncate font-display text-[15px] font-bold text-primary">
                            {s.name}
                          </h3>
                        </div>
                        <div className="flex shrink-0 items-center gap-0.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditSubjectModal(s);
                            }}
                            className="rounded p-1 text-muted opacity-60 transition-opacity hover:text-[var(--accent-cobalt)] group-hover:opacity-100"
                            title="Edit subject"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (authUid) void deleteSubject(authUid, s.id);
                            }}
                            className="rounded p-1 text-muted opacity-60 transition-opacity hover:text-[var(--accent-rose)] group-hover:opacity-100"
                            title="Delete subject"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <p className="mt-1 truncate text-[12.5px] text-secondary">
                        {s.teacherOrSource || 'No teacher listed'}
                      </p>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-subtle pt-3">
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-elevated px-2 py-0.5 font-mono text-[11px] font-semibold text-secondary">
                          {count} note{count === 1 ? '' : 's'}
                        </span>
                        {s.currentGrade && (
                          <span className="rounded-md bg-[var(--accent-emerald-soft)] px-2 py-0.5 font-mono text-[11px] font-bold text-[var(--accent-emerald)]">
                            {s.currentGrade}
                          </span>
                        )}
                      </div>

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleCreateNote(s.id);
                        }}
                        className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] font-semibold text-[var(--accent-cobalt)] hover:bg-[var(--accent-cobalt-soft)]"
                      >
                        <Plus className="h-3 w-3" />
                        <span>Write Note</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* VIEW B: SPACIOUS NOTES CARDS GRID */}
      {section === 'notes' && (
        <>
          {filteredNotes.length === 0 ? (
            <div className="axiom-card py-16 text-center">
              <FileText className="mx-auto h-9 w-9 text-muted" />
              <h3 className="mt-3 font-display text-[17px] font-bold text-primary">
                {activeFilterSubject
                  ? `No notes yet in ${activeFilterSubject.name}`
                  : 'No study notes yet'}
              </h3>
              <p className="mt-1 text-[13px] text-secondary">
                Open a clean, full-screen Markdown writing studio with auto-save and highlight-to-ask AI.
              </p>
              <button
                onClick={() => void handleCreateNote()}
                className="mt-4 inline-flex items-center gap-1.5 rounded-[10px] bg-[var(--accent-cobalt)] px-4 py-2 text-[13px] font-semibold text-white"
              >
                <Plus className="h-4 w-4" />
                <span>Create First Study Note</span>
              </button>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filteredNotes.map((note) => {
                const subj = note.subjectId ? subjectMap.get(note.subjectId) : null;
                return (
                  <div
                    key={note.id}
                    onClick={() => setActiveNoteId(note.id)}
                    className="axiom-card group flex cursor-pointer flex-col justify-between p-5 transition-all duration-150 hover:-translate-y-0.5 hover:border-[var(--accent-cobalt)] hover:bg-[var(--accent-cobalt-soft)]/20 hover:shadow-md"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        {subj ? (
                          <span
                            className={`flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-semibold ${SUBJECT_COLOR_STYLES[subj.color].bgSoft} ${SUBJECT_COLOR_STYLES[subj.color].text}`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${SUBJECT_COLOR_STYLES[subj.color].dot}`}
                            />
                            {subj.name}
                          </span>
                        ) : (
                          <span className="rounded-md bg-elevated px-2 py-0.5 text-[11px] font-medium text-muted">
                            General
                          </span>
                        )}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            if (authUid) void deleteNote(authUid, note.id);
                          }}
                          className="rounded p-1 text-muted opacity-0 hover:text-[var(--accent-rose)] group-hover:opacity-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <h3 className="mt-2.5 font-display text-[16px] font-bold text-primary group-hover:text-[var(--accent-cobalt)]">
                        {note.title}
                      </h3>
                      <p className="mt-1.5 line-clamp-3 text-[12.5px] leading-relaxed text-secondary">
                        {note.contentMarkdown.replace(/[#*`>]/g, '').slice(0, 160) || 'Empty note'}
                      </p>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-subtle pt-3">
                      <div className="flex flex-wrap gap-1">
                        {note.tags.slice(0, 3).map((t) => (
                          <span
                            key={t}
                            className="rounded bg-elevated px-1.5 py-0.5 font-mono text-[10px] text-muted"
                          >
                            #{t}
                          </span>
                        ))}
                      </div>
                      <span className="font-mono text-[10.5px] text-muted">
                        {new Date(toMillis(note.updatedAt)).toLocaleDateString(
                          getLanguageSpec(language).speechLocale,
                          { day: '2-digit', month: 'short', year: 'numeric' }
                        )}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Add Subject Modal */}
      {addSubjOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]"
          onClick={() => setAddSubjOpen(false)}
        >
          <form
            onSubmit={handleAddSubject}
            onClick={(e) => e.stopPropagation()}
            className="axiom-panel w-full max-w-md space-y-4 p-6"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-[16px] font-bold text-primary">
                {editingSubjectId ? 'Edit Subject' : 'Add Subject'}
              </h3>
              <button type="button" onClick={() => setAddSubjOpen(false)}>
                <X className="h-4 w-4 text-secondary" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-primary">
                  Subject Name *
                </label>
                <input
                  required
                  value={subjName}
                  onChange={(e) => setSubjName(e.target.value)}
                  placeholder="e.g., Chemistry SL, Macroeconomics"
                  className="w-full rounded-[9px] border border-subtle bg-canvas px-3 py-2 text-[13px] text-primary"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-primary">
                    Teacher / Course
                  </label>
                  <input
                    value={subjTeacher}
                    onChange={(e) => setSubjTeacher(e.target.value)}
                    placeholder="Optional"
                    className="w-full rounded-[9px] border border-subtle bg-canvas px-3 py-2 text-[12.5px] text-primary"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-primary">
                    Current Grade
                  </label>
                  <input
                    value={subjGrade}
                    onChange={(e) => setSubjGrade(e.target.value)}
                    placeholder="e.g., A or 7"
                    className="w-full rounded-[9px] border border-subtle bg-canvas px-3 py-2 font-mono text-[12.5px] text-primary"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-[12px] font-semibold text-primary">
                  Accent Color
                </label>
                <div className="flex items-center gap-2.5 py-1">
                  {SUBJECT_SWATCHES.map((sw) => {
                    const active = subjColor === sw.id;
                    return (
                      <button
                        key={sw.id}
                        type="button"
                        onClick={() => setSubjColor(sw.id)}
                        title={sw.label}
                        style={{ backgroundColor: sw.hex }}
                        className={`flex h-7 w-7 items-center justify-center rounded-full transition-transform ${
                          active
                            ? 'scale-110 ring-2 ring-[var(--ink-primary)] ring-offset-2 ring-offset-[var(--bg-surface)]'
                            : 'opacity-80 hover:scale-105 hover:opacity-100'
                        }`}
                      >
                        {active && <Check className="h-3.5 w-3.5 text-white" strokeWidth={3} />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAddSubjOpen(false)}
                className="rounded-[9px] border border-subtle px-3.5 py-2 text-[12.5px] text-secondary hover:bg-elevated"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-[9px] bg-[var(--accent-cobalt)] px-4 py-2 text-[12.5px] font-semibold text-white hover:opacity-95"
              >
                {editingSubjectId ? 'Save Changes' : 'Add Subject'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
