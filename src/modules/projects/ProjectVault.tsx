import {
  BookmarkPlus,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FolderKanban,
  Grid2x2,
  Image as ImageIcon,
  List,
  Loader2,
  Pencil,
  Plus,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { MarkdownView } from '../../components/MarkdownView';
import {
  createProject,
  deleteProject,
  updateProject,
} from '../../services/firestoreService';
import { uploadSparkSafeImage } from '../../services/mediaService';
import { useCampusStore } from '../../store/useCampusStore';
import type { ProjectCategory, ProjectDoc, ProjectLink, ProjectStatus } from '../../types';
import { downloadFileSafely, openFileSafely } from '../../utils/fileHelpers';
import { translate } from '../../utils/i18n';

const PROJECT_CATEGORIES: Array<'all' | ProjectCategory> = [
  'all',
  'code',
  'research',
  'design',
  'presentation',
  'competition',
  'club',
];

type ThumbAspect = 'auto' | '16:9' | '4:3' | '1:1';
type ThumbFit = 'contain' | 'cover';

function aspectClass(aspect?: ThumbAspect): string {
  if (aspect === '16:9') return 'aspect-video';
  if (aspect === '4:3') return 'aspect-[4/3]';
  if (aspect === '1:1') return 'aspect-square max-h-64';
  return 'max-h-56';
}

export function ProjectVault() {
  const {
    authUid,
    userProfile,
    language,
    myProjects,
    navigate,
    setPendingShareProjectId,
    activeSharedProject,
    setActiveSharedProject,
    pendingQuickAction,
    clearPendingQuickAction,
    pushToast,
  } = useCampusStore();

  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [statusFilter, setStatusFilter] = useState<'all' | ProjectStatus>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ProjectCategory>('all');

  // Create / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [tagline, setTagline] = useState('');
  const [descriptionMarkdown, setDescriptionMarkdown] = useState('');
  const [category, setCategory] = useState<ProjectCategory>('code');
  const [status, setStatus] = useState<ProjectStatus>('building');
  const [skillsInput, setSkillsInput] = useState('');
  const [links, setLinks] = useState<ProjectLink[]>([{ label: 'GitHub', url: '' }]);
  const [thumbnailUrl, setThumbnailUrl] = useState<string | null>(null);
  const [thumbnailAspect, setThumbnailAspect] = useState<ThumbAspect>('16:9');
  const [thumbnailFit, setThumbnailFit] = useState<ThumbFit>('contain');
  const [thumbnailPositionY, setThumbnailPositionY] = useState<number>(50);
  const [showInPortfolio, setShowInPortfolio] = useState(true);
  const [uploadingThumb, setUploadingThumb] = useState(false);
  const [saving, setSaving] = useState(false);
  const thumbRef = useRef<HTMLInputElement>(null);

  // Detail reader panel (supports own projects AND projects shared from Rooms chat!)
  const [inspectProject, setInspectProject] = useState<ProjectDoc | null>(null);
  const [savingSharedCopy, setSavingSharedCopy] = useState(false);

  // Automatically open a project in Project Vault when opened from a Rooms Shared Project card
  useEffect(() => {
    if (!activeSharedProject) return;
    const ownedMatch = myProjects.find((p) => p.id === activeSharedProject.id);
    setInspectProject(ownedMatch ?? activeSharedProject);
  }, [activeSharedProject, myProjects]);

  const closeInspectProject = () => {
    setInspectProject(null);
    if (activeSharedProject) setActiveSharedProject(null);
  };

  const handleSaveSharedProjectToMyVault = async (proj: ProjectDoc) => {
    if (!authUid || !userProfile || savingSharedCopy) return;
    setSavingSharedCopy(true);
    try {
      await createProject({
        ownerUid: authUid,
        ownerName: userProfile.name,
        ownerHandle: userProfile.handle,
        title: proj.title,
        tagline: proj.tagline || '',
        descriptionMarkdown: proj.descriptionMarkdown || '',
        category: proj.category || 'code',
        status: proj.status || 'building',
        skills: proj.skills || [],
        links: proj.links || [],
        thumbnailUrl: proj.thumbnailUrl ?? null,
        thumbnailAspect: proj.thumbnailAspect || '16:9',
        thumbnailFit: proj.thumbnailFit || 'contain',
        thumbnailPositionY: typeof proj.thumbnailPositionY === 'number' ? proj.thumbnailPositionY : 50,
        showInPortfolio: false,
      });
      pushToast({
        title: 'Saved to your Project Vault',
        detail: `"${proj.title}" has been added to your vault.`,
        tone: 'success',
      });
    } catch {
      pushToast({ title: 'Could not save project copy', tone: 'error' });
    } finally {
      setSavingSharedCopy(false);
    }
  };

  const filtered = useMemo(() => {
    return myProjects.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      return true;
    });
  }, [myProjects, statusFilter, categoryFilter]);

  const openCreateModal = () => {
    setEditingId(null);
    setTitle('');
    setTagline('');
    setDescriptionMarkdown('');
    setCategory('code');
    setStatus('building');
    setSkillsInput('');
    setLinks([{ label: 'GitHub', url: '' }]);
    setThumbnailUrl(null);
    setThumbnailAspect('16:9');
    setThumbnailFit('contain');
    setThumbnailPositionY(50);
    setShowInPortfolio(true);
    setModalOpen(true);
  };

  // Consume "+ New -> New Project" quick action from Top Bar
  useEffect(() => {
    if (pendingQuickAction === 'new_project') {
      openCreateModal();
      clearPendingQuickAction();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingQuickAction]);

  const openEditModal = (p: ProjectDoc) => {
    setEditingId(p.id);
    setTitle(p.title);
    setTagline(p.tagline);
    setDescriptionMarkdown(p.descriptionMarkdown);
    setCategory(p.category);
    setStatus(p.status);
    setSkillsInput(p.skills.join(', '));
    setLinks(p.links.length > 0 ? p.links : [{ label: 'Live Demo', url: '' }]);
    setThumbnailUrl(p.thumbnailUrl);
    setThumbnailAspect(p.thumbnailAspect || '16:9');
    setThumbnailFit(p.thumbnailFit || 'contain');
    setThumbnailPositionY(typeof p.thumbnailPositionY === 'number' ? p.thumbnailPositionY : 50);
    setShowInPortfolio(p.showInPortfolio);
    setModalOpen(true);
  };

  const handleThumbUpload = async (file: File) => {
    if (!authUid) return;
    setUploadingThumb(true);
    try {
      const res = await uploadSparkSafeImage(
        file,
        `projects/${authUid}/${Date.now()}_${file.name}`
      );
      setThumbnailUrl(res.url);
    } catch (err) {
      pushToast({
        title: 'Image compression error',
        detail: err instanceof Error ? err.message : 'Try another image.',
        tone: 'error',
      });
    } finally {
      setUploadingThumb(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUid || !userProfile || !title.trim()) return;
    setSaving(true);
    try {
      const skills = skillsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const cleanLinks = links.filter((l) => l.url.trim().length > 0);

      if (editingId) {
        await updateProject(editingId, {
          title: title.trim(),
          tagline: tagline.trim(),
          descriptionMarkdown,
          category,
          status,
          skills,
          links: cleanLinks,
          thumbnailUrl,
          thumbnailAspect,
          thumbnailFit,
          thumbnailPositionY,
          showInPortfolio,
        });
        pushToast({ title: 'Project updated', tone: 'success' });
      } else {
        await createProject({
          ownerUid: authUid,
          ownerName: userProfile.name,
          ownerHandle: userProfile.handle,
          title: title.trim(),
          tagline: tagline.trim(),
          descriptionMarkdown,
          category,
          status,
          skills,
          links: cleanLinks,
          thumbnailUrl,
          thumbnailAspect,
          thumbnailFit,
          thumbnailPositionY,
          showInPortfolio,
        });
        pushToast({
          title: 'Project added to Vault',
          detail: showInPortfolio ? 'Live on your Public Portfolio.' : 'Saved privately.',
          tone: 'success',
        });
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 px-5 py-6 pb-14">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-primary">
            {translate(language, 'projects.title')}
          </h1>
          <p className="mt-0.5 text-[13px] text-secondary">
            Track your code builds, research papers, designs & competitions—publish favorites to your Portfolio or Campus Feed.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex gap-0.5 rounded-lg border border-subtle bg-elevated p-0.5">
            <button
              onClick={() => setViewMode('grid')}
              className={`rounded-md p-1.5 transition-all duration-150 ${
                viewMode === 'grid'
                  ? 'bg-surface text-primary shadow-xs'
                  : 'text-muted hover:bg-[var(--accent-cobalt-soft)]/70 hover:text-[var(--accent-cobalt)]'
              }`}
              title="Grid View"
            >
              <Grid2x2 className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`rounded-md p-1.5 transition-all duration-150 ${
                viewMode === 'list'
                  ? 'bg-surface text-primary shadow-xs'
                  : 'text-muted hover:bg-[var(--accent-cobalt-soft)]/70 hover:text-[var(--accent-cobalt)]'
              }`}
              title="List View"
            >
              <List className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            onClick={openCreateModal}
            className="flex items-center gap-1.5 rounded-[9px] bg-[var(--accent-cobalt)] px-3.5 py-2 text-[12.5px] font-semibold text-white shadow-xs transition-all duration-150 hover:opacity-95 hover:shadow-md active:scale-95"
          >
            <Plus className="h-4 w-4" />
            <span>{translate(language, 'projects.newProject')}</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {PROJECT_CATEGORIES.map((c) => (
            <button
              key={c}
              onClick={() => setCategoryFilter(c)}
              className={`rounded-full border px-3 py-1 text-[11.5px] font-medium capitalize transition-all duration-150 active:scale-[0.98] ${
                categoryFilter === c
                  ? 'border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--bg-surface)] shadow-2xs'
                  : 'border-subtle bg-surface text-secondary hover:border-[var(--accent-cobalt)]/50 hover:bg-[var(--accent-cobalt-soft)]/55 hover:text-[var(--accent-cobalt)]'
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        <div className="flex gap-0.5 rounded-full border border-subtle bg-surface p-0.5">
          {(['all', 'idea', 'building', 'completed'] as const).map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`rounded-full px-3 py-1 text-[11.5px] font-semibold capitalize transition-all duration-150 active:scale-[0.98] ${
                statusFilter === st
                  ? 'bg-[var(--accent-cobalt)] text-white shadow-2xs'
                  : 'text-secondary hover:bg-[var(--accent-cobalt-soft)]/60 hover:text-[var(--accent-cobalt)]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Empty State or Cards */}
      {filtered.length === 0 ? (
        <div className="axiom-card py-16 text-center">
          <FolderKanban className="mx-auto h-9 w-9 text-muted" />
          <h3 className="mt-3 font-display text-[17px] font-bold text-primary">
            Your Project Vault is ready for your first build
          </h3>
          <p className="mt-1 max-w-md mx-auto text-[13px] text-secondary">
            Every project marked "Visible on Portfolio" appears on your public student profile and powers the AI Admissions Coach.
          </p>
          <button
            onClick={openCreateModal}
            className="mt-4 inline-flex items-center gap-1.5 rounded-[10px] bg-[var(--accent-cobalt)] px-4 py-2 text-[13px] font-semibold text-white"
          >
            <Plus className="h-4 w-4" />
            <span>Create your first project</span>
          </button>
        </div>
      ) : (
        <div
          className={
            viewMode === 'grid'
              ? 'grid gap-4 md:grid-cols-2 xl:grid-cols-3'
              : 'space-y-3'
          }
        >
          {filtered.map((p) => {
            const fitMode = p.thumbnailFit || 'contain';
            const posY = typeof p.thumbnailPositionY === 'number' ? p.thumbnailPositionY : 50;
            return (
              <div
                key={p.id}
                className={`axiom-card group flex justify-between p-4 transition-all duration-150 hover:-translate-y-0.5 hover:border-[var(--accent-cobalt)]/60 hover:bg-[var(--accent-cobalt-soft)]/15 hover:shadow-md ${
                  viewMode === 'grid' ? 'flex-col' : 'flex-col gap-4 sm:flex-row sm:items-center'
                }`}
              >
                <div
                  onClick={() => setInspectProject(p)}
                  className={`cursor-pointer ${viewMode === 'list' ? 'flex flex-1 items-center gap-4' : ''}`}
                >
                  {p.thumbnailUrl && (
                    <div
                      className={
                        viewMode === 'grid'
                          ? `mb-3 flex w-full items-center justify-center overflow-hidden rounded-[10px] border border-subtle bg-canvas ${aspectClass(
                              p.thumbnailAspect || '16:9'
                            )}`
                          : 'flex h-20 w-28 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-subtle bg-canvas'
                      }
                    >
                      <img
                        src={p.thumbnailUrl}
                        alt={p.title}
                        style={
                          fitMode === 'cover' ? { objectPosition: `50% ${posY}%` } : undefined
                        }
                        className={`h-full w-full ${
                          fitMode === 'cover' ? 'object-cover' : 'object-contain'
                        }`}
                      />
                    </div>
                  )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded bg-elevated px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-secondary">
                      {p.category}
                    </span>
                    <span
                      className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                        p.status === 'completed'
                          ? 'bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)]'
                          : p.status === 'building'
                            ? 'bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]'
                            : 'bg-elevated text-muted'
                      }`}
                    >
                      {p.status}
                    </span>
                  </div>
                  <h3 data-no-translate="true" className="mt-2 font-display text-[16px] font-bold text-primary">
                    {p.title}
                  </h3>
                  <p data-no-translate="true" className="mt-0.5 text-[12.5px] text-secondary">{p.tagline}</p>

                  {p.skills.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1">
                      {p.skills.map((sk) => (
                        <span
                          key={sk}
                          className="rounded border border-subtle bg-canvas px-2 py-0.5 font-mono text-[10px] text-secondary"
                        >
                          {sk}
                        </span>
                      ))}
                    </div>
                  )}

                  {p.links.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {p.links.map((lk, i) => (
                        <a
                          key={i}
                          href={lk.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="flex items-center gap-1 text-[11.5px] font-semibold text-[var(--accent-cobalt)] hover:underline"
                        >
                          <span>{lk.label || 'Link'}</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div
                className={`flex flex-wrap items-center justify-between gap-2 ${
                  viewMode === 'grid' ? 'mt-4 border-t border-subtle pt-3' : 'shrink-0'
                }`}
              >
                <button
                  onClick={() =>
                    void updateProject(p.id, { showInPortfolio: !p.showInPortfolio })
                  }
                  className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-[11.5px] font-semibold ${
                    p.showInPortfolio
                      ? 'bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)]'
                      : 'bg-elevated text-muted hover:text-primary'
                  }`}
                >
                  {p.showInPortfolio ? (
                    <Eye className="h-3.5 w-3.5" />
                  ) : (
                    <EyeOff className="h-3.5 w-3.5" />
                  )}
                  <span>{p.showInPortfolio ? 'On Portfolio' : 'Hidden'}</span>
                </button>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => {
                      setPendingShareProjectId(p.id);
                      navigate('feed');
                    }}
                    className="flex items-center gap-1 rounded-md border border-[var(--accent-cobalt)]/35 bg-[var(--accent-cobalt-soft)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--accent-cobalt)]"
                  >
                    <Share2 className="h-3 w-3" />
                    <span>Share</span>
                  </button>
                  <button
                    onClick={() => openEditModal(p)}
                    className="rounded-md border border-subtle bg-elevated p-1.5 text-secondary hover:text-primary"
                    title="Edit"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => void deleteProject(p.id)}
                    className="rounded-md border border-subtle bg-elevated p-1.5 text-muted hover:text-[var(--accent-rose)]"
                    title="Delete"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
            );
          })}
        </div>
      )}

      {/* Inspect Project Panel (works for own projects & shared projects opened from Rooms!) */}
      {inspectProject && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
          onClick={closeInspectProject}
        >
          <div
            className="axiom-panel max-h-[88vh] w-full max-w-3xl space-y-4 overflow-y-auto bg-surface p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[10.5px] uppercase text-[var(--accent-cobalt)]">
                    {inspectProject.category} · {inspectProject.status}
                  </span>
                  {inspectProject.ownerUid && inspectProject.ownerUid !== authUid && (
                    <span className="rounded-full bg-[var(--accent-cobalt-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--accent-cobalt)]">
                      Shared by {inspectProject.ownerName || 'Classmate'}
                      {inspectProject.ownerHandle ? ` (@${inspectProject.ownerHandle})` : ''}
                    </span>
                  )}
                </div>
                <h2 className="mt-1 font-display text-xl font-extrabold text-primary">
                  {inspectProject.title}
                </h2>
                {inspectProject.tagline && (
                  <p className="mt-0.5 text-[13px] text-secondary">{inspectProject.tagline}</p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {inspectProject.ownerUid && inspectProject.ownerUid !== authUid && (
                  <button
                    type="button"
                    disabled={savingSharedCopy}
                    onClick={() => void handleSaveSharedProjectToMyVault(inspectProject)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-cobalt)] px-3 py-1.5 text-[12px] font-semibold text-white shadow-xs transition-opacity hover:opacity-95 disabled:opacity-50"
                  >
                    {savingSharedCopy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <BookmarkPlus className="h-3.5 w-3.5" />
                    )}
                    <span>Save to My Vault</span>
                  </button>
                )}
                {inspectProject.ownerUid === authUid && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = inspectProject;
                      closeInspectProject();
                      openEditModal(target);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-subtle bg-canvas px-2.5 py-1.5 text-[12px] font-semibold text-primary hover:border-strong"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>Edit</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={closeInspectProject}
                  className="rounded-lg p-1.5 text-secondary transition-colors hover:bg-elevated hover:text-primary"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {inspectProject.skills && inspectProject.skills.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {inspectProject.skills.map((skill) => (
                  <span
                    key={skill}
                    className="rounded-md bg-elevated px-2 py-0.5 font-mono text-[11px] font-medium text-secondary"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            )}

            {inspectProject.thumbnailUrl && (
              <div className="space-y-2">
                <div className="flex w-full items-center justify-center overflow-hidden rounded-xl border border-subtle bg-canvas p-1.5">
                  <img
                    src={inspectProject.thumbnailUrl}
                    alt={inspectProject.title}
                    className="max-h-[420px] w-full rounded-lg object-contain"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => openFileSafely(inspectProject.thumbnailUrl!, `${inspectProject.title}.png`)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-subtle bg-canvas px-2.5 py-1 text-[11.5px] font-semibold text-primary transition-colors hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Open Image</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void downloadFileSafely(inspectProject.thumbnailUrl!, `${inspectProject.title}.png`)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-subtle bg-canvas px-2.5 py-1 text-[11.5px] font-semibold text-primary transition-colors hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download Image</span>
                  </button>
                </div>
              </div>
            )}

            {inspectProject.links && inspectProject.links.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {inspectProject.links.map((lk, idx) => (
                  <a
                    key={`${lk.label}_${idx}`}
                    href={lk.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-subtle bg-canvas px-3 py-1.5 text-[12px] font-semibold text-[var(--accent-cobalt)] transition-colors hover:border-[var(--accent-cobalt)] hover:bg-[var(--accent-cobalt-soft)]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>{lk.label || 'Open Link'}</span>
                  </a>
                ))}
              </div>
            )}

            <div className="rounded-xl border border-subtle bg-canvas/60 p-4">
              <MarkdownView
                content={inspectProject.descriptionMarkdown || '*No detailed write-up added yet.*'}
              />
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Project Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 p-4"
          onClick={() => setModalOpen(false)}
        >
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="axiom-panel flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden bg-surface"
          >
            <div className="flex shrink-0 items-center justify-between border-b border-subtle px-6 py-4">
              <h2 className="font-display text-[17px] font-extrabold text-primary">
                {editingId ? 'Edit Project' : 'Add Project to Vault'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="h-4 w-4 text-secondary" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto px-6 py-4">
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-primary">Title *</label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Autonomous Drone Vision Pipeline"
                  className="w-full rounded-lg border border-subtle bg-canvas px-3 py-2 text-[13px] text-primary"
                />
              </div>

              <div>
                <label className="mb-1 block text-[12px] font-semibold text-primary">
                  One-Line Tagline *
                </label>
                <input
                  required
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  placeholder="What problem does it solve and what impact did it achieve?"
                  className="w-full rounded-lg border border-subtle bg-canvas px-3 py-2 text-[12.5px] text-primary"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-primary">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ProjectCategory)}
                    className="w-full rounded-lg border border-subtle bg-canvas px-2.5 py-2 text-[12.5px] text-primary capitalize"
                  >
                    {PROJECT_CATEGORIES.filter((c) => c !== 'all').map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-primary">Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                    className="w-full rounded-lg border border-subtle bg-canvas px-2.5 py-2 text-[12.5px] text-primary capitalize"
                  >
                    <option value="idea">Idea</option>
                    <option value="building">Building</option>
                    <option value="completed">Completed</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[12px] font-semibold text-primary">
                  Skills & Tools (comma-separated)
                </label>
                <input
                  value={skillsInput}
                  onChange={(e) => setSkillsInput(e.target.value)}
                  placeholder="TypeScript, Python, Figma, Econometrics"
                  className="w-full rounded-lg border border-subtle bg-canvas px-3 py-2 text-[12.5px] text-primary"
                />
              </div>

              <div>
                <label className="mb-1 block text-[12px] font-semibold text-primary">
                  Detailed Write-Up (Markdown)
                </label>
                <textarea
                  rows={4}
                  value={descriptionMarkdown}
                  onChange={(e) => setDescriptionMarkdown(e.target.value)}
                  placeholder="Architecture, results, metrics, and lessons learned..."
                  className="w-full rounded-lg border border-subtle bg-canvas p-3 font-mono text-[12px] text-primary"
                />
              </div>

              {/* Thumbnail Upload + Aspect Ratio & Framing Controls */}
              <div className="space-y-3 rounded-[10px] border border-subtle bg-canvas p-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    {thumbnailUrl ? (
                      <img
                        src={thumbnailUrl}
                        alt="Thumb"
                        className="h-12 w-16 rounded-md border border-subtle bg-surface object-contain"
                      />
                    ) : (
                      <div className="flex h-12 w-16 items-center justify-center rounded-md border border-dashed border-strong bg-surface text-muted">
                        <ImageIcon className="h-4 w-4" />
                      </div>
                    )}
                    <div>
                      <div className="text-[12px] font-semibold text-primary">Project Thumbnail</div>
                      <div className="text-[11px] text-muted">Auto-compressed (&lt;180KB)</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={uploadingThumb}
                    onClick={() => thumbRef.current?.click()}
                    className="rounded-lg border border-strong bg-surface px-3 py-1.5 text-[12px] font-semibold text-primary transition-colors hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)]"
                  >
                    {uploadingThumb ? 'Compressing...' : thumbnailUrl ? 'Replace' : 'Upload'}
                  </button>
                  <input
                    ref={thumbRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleThumbUpload(f);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                </div>

                {thumbnailUrl && (
                  <div className="space-y-2.5 border-t border-subtle pt-2.5">
                    <div
                      className={`flex w-full items-center justify-center overflow-hidden rounded-lg border border-subtle bg-surface ${aspectClass(
                        thumbnailAspect
                      )}`}
                    >
                      <img
                        src={thumbnailUrl}
                        alt="Framing preview"
                        style={
                          thumbnailFit === 'cover'
                            ? { objectPosition: `50% ${thumbnailPositionY}%` }
                            : undefined
                        }
                        className={`h-full w-full ${
                          thumbnailFit === 'cover' ? 'object-cover' : 'object-contain'
                        }`}
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-secondary">
                          Aspect Ratio
                        </label>
                        <div className="grid grid-cols-4 gap-1">
                          {(['auto', '16:9', '4:3', '1:1'] as const).map((ar) => (
                            <button
                              key={ar}
                              type="button"
                              onClick={() => setThumbnailAspect(ar)}
                              className={`rounded-md border py-1 font-mono text-[10.5px] font-semibold transition-colors ${
                                thumbnailAspect === ar
                                  ? 'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]'
                                  : 'border-subtle bg-surface text-secondary hover:border-strong'
                              }`}
                            >
                              {ar === 'auto' ? 'Auto' : ar}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-secondary">
                          Image Fit
                        </label>
                        <div className="grid grid-cols-2 gap-1">
                          {(
                            [
                              { id: 'contain', label: 'Full Slide' },
                              { id: 'cover', label: 'Crop Fill' },
                            ] as const
                          ).map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => setThumbnailFit(m.id)}
                              className={`rounded-md border py-1 text-[11px] font-semibold transition-colors ${
                                thumbnailFit === m.id
                                  ? 'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]'
                                  : 'border-subtle bg-surface text-secondary hover:border-strong'
                              }`}
                            >
                              {m.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {thumbnailFit === 'cover' && (
                      <div>
                        <div className="mb-1 flex justify-between text-[11px] font-medium text-secondary">
                          <span>Vertical Focal Position</span>
                          <span className="font-mono">{thumbnailPositionY}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={thumbnailPositionY}
                          onChange={(e) => setThumbnailPositionY(Number(e.target.value))}
                          className="w-full accent-[var(--accent-cobalt)]"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* External Links */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[12px] font-semibold text-primary">External Links</label>
                  <button
                    type="button"
                    onClick={() => setLinks((l) => [...l, { label: 'Demo', url: '' }])}
                    className="text-[11.5px] font-semibold text-[var(--accent-cobalt)] hover:underline"
                  >
                    + Add Link
                  </button>
                </div>
                {links.map((lk, idx) => (
                  <div key={idx} className="grid grid-cols-[120px_1fr_auto] gap-2">
                    <input
                      value={lk.label}
                      onChange={(e) =>
                        setLinks((arr) =>
                          arr.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x))
                        )
                      }
                      placeholder="GitHub / Figma"
                      className="rounded-lg border border-subtle bg-canvas px-2.5 py-1.5 text-[12px] text-primary"
                    />
                    <input
                      value={lk.url}
                      onChange={(e) =>
                        setLinks((arr) =>
                          arr.map((x, i) => (i === idx ? { ...x, url: e.target.value } : x))
                        )
                      }
                      placeholder="https://..."
                      className="rounded-lg border border-subtle bg-canvas px-2.5 py-1.5 font-mono text-[12px] text-primary"
                    />
                    <button
                      type="button"
                      onClick={() => setLinks((arr) => arr.filter((_, i) => i !== idx))}
                      className="rounded p-1.5 text-muted hover:text-[var(--accent-rose)]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <label className="flex cursor-pointer items-center justify-between rounded-[10px] border border-subtle bg-elevated/55 px-3.5 py-2.5">
                <div>
                  <div className="text-[12.5px] font-semibold text-primary">
                    Visible on Public Portfolio
                  </div>
                  <div className="text-[11px] text-secondary">
                    Showcase this project on your shareable{' '}
                    <code className="rounded bg-surface px-1 py-0.5 font-mono text-[10.5px] text-primary">
                      /u/{userProfile?.handle}
                    </code>{' '}
                    profile.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={showInPortfolio}
                  onChange={(e) => setShowInPortfolio(e.target.checked)}
                  className="h-4 w-4 accent-[var(--accent-emerald)]"
                />
              </label>
            </div>

            <div className="flex shrink-0 justify-end gap-2 border-t border-subtle bg-surface px-6 py-3.5">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg border border-subtle px-3.5 py-2 text-[12.5px] text-secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex items-center gap-1.5 rounded-lg bg-[var(--accent-cobalt)] px-4 py-2 text-[12.5px] font-semibold text-white disabled:opacity-55"
              >
                {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{editingId ? 'Save Changes' : 'Create Project'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
