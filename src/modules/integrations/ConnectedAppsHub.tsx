import {
  BookOpen,
  CalendarDays,
  CalendarPlus,
  Check,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  FolderGit2,
  FolderOpen,
  Globe,
  Link2,
  Loader2,
  Plug,
  RefreshCw,
  Star,
  Upload,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  addCalendarEvent,
  addTimetableSlot,
  createLibraryItem,
  createNote,
  createOrUpdateUserProfile,
  createProject,
} from '../../services/firestoreService';
import {
  buildNotesMarkdownExport,
  fetchPublicGitHubRepos,
  generateWorkspaceIcs,
  parseIcsFile,
  parseMarkdownNoteUpload,
  resolveGoogleCalendarEmbedUrl,
  triggerTextFileDownload,
  type GitHubRepoSummary,
  type ParsedIcsResult,
} from '../../services/integrationsService';
import { useCampusStore } from '../../store/useCampusStore';

export function ConnectedAppsHub() {
  const {
    authUid,
    userProfile,
    timetable,
    events,
    subjects,
    notes,
    myProjects,
    navigate,
    pushToast,
  } = useCampusStore();

  const savedApps = userProfile?.connectedApps || {};

  // Google Calendar Embed URL state
  const [gcalInput, setGcalInput] = useState(savedApps.googleCalendarUrl || '');
  const [savingGcal, setSavingGcal] = useState(false);

  // .ics Calendar Import state
  const icsInputRef = useRef<HTMLInputElement>(null);
  const [icsPreview, setIcsPreview] = useState<ParsedIcsResult | null>(null);
  const [importingIcs, setImportingIcs] = useState(false);

  // GitHub Live Repo Sync state
  const [githubInput, setGithubInput] = useState(savedApps.githubUsername || '');
  const [loadingRepos, setLoadingRepos] = useState(false);
  const [githubRepos, setGithubRepos] = useState<GitHubRepoSummary[]>([]);
  const [githubError, setGithubError] = useState<string | null>(null);
  const [importingRepoId, setImportingRepoId] = useState<number | null>(null);

  // Notion / Obsidian Markdown Sync state
  const [notionUrlInput, setNotionUrlInput] = useState(savedApps.notionWorkspaceUrl || '');
  const [mdSubjectId, setMdSubjectId] = useState(subjects[0]?.id || '');
  const [importingMd, setImportingMd] = useState(false);
  const mdInputRef = useRef<HTMLInputElement>(null);

  // Google Drive Workspace state
  const [driveFolderInput, setDriveFolderInput] = useState(savedApps.googleDriveUrl || '');
  const [quickDriveTitle, setQuickDriveTitle] = useState('');
  const [quickDriveLink, setQuickDriveLink] = useState('');
  const [savingDriveItem, setSavingDriveItem] = useState(false);

  useEffect(() => {
    setGcalInput(savedApps.googleCalendarUrl || '');
    setGithubInput(savedApps.githubUsername || '');
    setNotionUrlInput(savedApps.notionWorkspaceUrl || '');
    setDriveFolderInput(savedApps.googleDriveUrl || '');
  }, [
    savedApps.googleCalendarUrl,
    savedApps.githubUsername,
    savedApps.notionWorkspaceUrl,
    savedApps.googleDriveUrl,
  ]);

  useEffect(() => {
    if (!mdSubjectId && subjects.length > 0) {
      setMdSubjectId(subjects[0].id);
    }
  }, [subjects, mdSubjectId]);

  // Auto-load repos if user already linked a GitHub username
  useEffect(() => {
    if (!savedApps.githubUsername || githubRepos.length > 0) return;
    let cancelled = false;
    setLoadingRepos(true);
    void fetchPublicGitHubRepos(savedApps.githubUsername)
      .then((repos) => {
        if (!cancelled) setGithubRepos(repos);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingRepos(false);
      });
    return () => {
      cancelled = true;
    };
  }, [savedApps.githubUsername]);

  const updateConnectedApps = async (patch: Record<string, string | undefined>) => {
    if (!authUid) return;
    const next = { ...(userProfile?.connectedApps || {}), ...patch };
    Object.keys(next).forEach((k) => {
      if (!next[k as keyof typeof next]) delete next[k as keyof typeof next];
    });
    await createOrUpdateUserProfile(authUid, { connectedApps: next });
  };

  /* ---- 1. Calendar (.ics Export / Import + Google Calendar Embed) ---- */
  const handleExportIcs = async () => {
    const totalItems = timetable.length + events.length;
    if (totalItems === 0) {
      pushToast({
        title: 'Nothing to export yet',
        detail: 'Add classes or calendar events first.',
        tone: 'warning',
      });
      return;
    }
    const ics = generateWorkspaceIcs({ timetable, events });
    triggerTextFileDownload('akademiai-schedule.ics', ics, 'text/calendar');
    await updateConnectedApps({ lastCalendarSyncAt: new Date().toISOString() });
    pushToast({
      title: 'Exported akademiai-schedule.ics',
      detail: `Included ${timetable.length} weekly classes and ${events.length} events.`,
      tone: 'success',
    });
  };

  const handleSelectIcsFile = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = parseIcsFile(text);
      if (parsed.events.length === 0 && parsed.timetableSlots.length === 0) {
        pushToast({
          title: 'No calendar events found',
          detail: 'Make sure the file is a valid .ics export from Google, Apple, or Outlook Calendar.',
          tone: 'warning',
        });
        return;
      }
      setIcsPreview(parsed);
    } catch {
      pushToast({ title: 'Could not read .ics file', tone: 'error' });
    }
  };

  const handleConfirmIcsImport = async () => {
    if (!authUid || !icsPreview) return;
    setImportingIcs(true);
    try {
      for (const slot of icsPreview.timetableSlots.slice(0, 60)) {
        await addTimetableSlot(authUid, slot);
      }
      for (const ev of icsPreview.events.slice(0, 80)) {
        await addCalendarEvent(authUid, {
          ...ev,
          subjectId: null,
          linkedUniversityId: null,
          completed: false,
        });
      }
      await updateConnectedApps({ lastCalendarSyncAt: new Date().toISOString() });
      pushToast({
        title: 'Calendar imported!',
        detail: `Added ${icsPreview.timetableSlots.length} recurring classes and ${icsPreview.events.length} events.`,
        tone: 'success',
      });
      setIcsPreview(null);
    } catch (err) {
      pushToast({
        title: 'Import failed',
        detail: err instanceof Error ? err.message : 'Please try again.',
        tone: 'error',
      });
    } finally {
      setImportingIcs(false);
    }
  };

  const handleSaveGoogleCalendarEmbed = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gcalInput.trim()) {
      await updateConnectedApps({ googleCalendarUrl: '' });
      pushToast({ title: 'Disconnected Google Calendar view', tone: 'info' });
      return;
    }
    const resolved = resolveGoogleCalendarEmbedUrl(gcalInput);
    if (!resolved) {
      pushToast({
        title: 'Invalid Google Calendar link',
        detail: 'Paste your Google Calendar embed URL, iframe code, or public calendar email address.',
        tone: 'warning',
      });
      return;
    }
    setSavingGcal(true);
    try {
      await updateConnectedApps({ googleCalendarUrl: resolved });
      setGcalInput(resolved);
      pushToast({ title: 'Google Calendar connected!', tone: 'success' });
    } finally {
      setSavingGcal(false);
    }
  };

  /* ---- 2. GitHub Live Repository Importer ---- */
  const handleConnectGitHub = async (e: React.FormEvent) => {
    e.preventDefault();
    setGithubError(null);
    const clean = githubInput
      .trim()
      .replace(/^@/, '')
      .replace(/^https?:\/\/github\.com\//i, '')
      .split('/')[0];

    if (!clean) {
      await updateConnectedApps({ githubUsername: '' });
      setGithubRepos([]);
      pushToast({ title: 'GitHub disconnected', tone: 'info' });
      return;
    }

    setLoadingRepos(true);
    try {
      const repos = await fetchPublicGitHubRepos(clean);
      setGithubRepos(repos);
      await updateConnectedApps({ githubUsername: clean });
      pushToast({
        title: `Connected GitHub (@${clean})`,
        detail: `Loaded ${repos.length} public repositories ready to import.`,
        tone: 'success',
      });
    } catch (err) {
      setGithubError(err instanceof Error ? err.message : 'Could not fetch GitHub repos.');
    } finally {
      setLoadingRepos(false);
    }
  };

  const handleImportRepoToVault = async (repo: GitHubRepoSummary) => {
    if (!authUid || !userProfile) return;
    setImportingRepoId(repo.id);
    try {
      const links = [{ label: 'GitHub Repo', url: repo.htmlUrl }];
      if (repo.homepage && repo.homepage.startsWith('http')) {
        links.push({ label: 'Live Demo', url: repo.homepage });
      }
      const skills = Array.from(
        new Set([repo.language, ...repo.topics].filter(Boolean) as string[])
      ).slice(0, 6);

      await createProject({
        ownerUid: authUid,
        ownerName: userProfile.name,
        ownerHandle: userProfile.handle,
        title: repo.name,
        tagline: repo.description || `Open-source repository (${repo.language || 'Code'})`,
        descriptionMarkdown: `Imported from GitHub (${repo.htmlUrl}).\n\n${repo.description || ''}`,
        category: 'code',
        status: 'completed',
        skills: skills.length ? skills : ['GitHub'],
        links,
        thumbnailUrl: null,
        showInPortfolio: true,
      });
      pushToast({
        title: `Imported "${repo.name}" to Project Vault`,
        detail: 'Added with live repo link and Portfolio visibility enabled.',
        tone: 'success',
      });
    } finally {
      setImportingRepoId(null);
    }
  };

  /* ---- 3. Notion / Obsidian Markdown Sync ---- */
  const handleExportAllNotesMd = () => {
    if (notes.length === 0) {
      pushToast({ title: 'No study notes to export yet', tone: 'warning' });
      return;
    }
    const bundle = buildNotesMarkdownExport(notes, subjects);
    triggerTextFileDownload('akademiai-study-notes.md', bundle, 'text/markdown');
    pushToast({
      title: `Exported ${notes.length} note(s) as Markdown`,
      detail: 'Ready to import into Notion or Obsidian.',
      tone: 'success',
    });
  };

  const handleImportMarkdownFiles = async (files: FileList) => {
    if (!authUid || files.length === 0) return;
    setImportingMd(true);
    try {
      let count = 0;
      for (const file of Array.from(files).slice(0, 15)) {
        const text = await file.text();
        const parsed = parseMarkdownNoteUpload(file.name, text);
        await createNote(authUid, {
          subjectId: mdSubjectId || subjects[0]?.id || '',
          title: parsed.title,
          contentMarkdown: parsed.contentMarkdown,
          tags: parsed.tags.length ? parsed.tags : ['imported'],
          linkedLibraryIds: [],
        });
        count++;
      }
      pushToast({
        title: `Imported ${count} Markdown note${count === 1 ? '' : 's'}`,
        detail: 'View and edit them inside Subjects & Notes.',
        tone: 'success',
      });
    } finally {
      setImportingMd(false);
    }
  };

  const handleSaveNotionUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateConnectedApps({ notionWorkspaceUrl: notionUrlInput.trim() });
    pushToast({
      title: notionUrlInput.trim() ? 'Notion workspace linked' : 'Notion link removed',
      tone: 'success',
    });
  };

  /* ---- 4. Google Drive Workspace & Quick Add to Library ---- */
  const handleSaveDriveFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateConnectedApps({ googleDriveUrl: driveFolderInput.trim() });
    pushToast({
      title: driveFolderInput.trim() ? 'Google Drive folder linked' : 'Google Drive unlinked',
      tone: 'success',
    });
  };

  const handleAddDriveResourceToLibrary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUid || !userProfile || !quickDriveLink.trim()) return;
    setSavingDriveItem(true);
    try {
      await createLibraryItem({
        ownerUid: authUid,
        ownerName: userProfile.name,
        ownerHandle: userProfile.handle,
        title: quickDriveTitle.trim() || 'Google Drive Document',
        description: 'Linked from Google Drive',
        resourceType: 'pdf',
        category: 'General',
        subjectId: null,
        fileUrl: quickDriveLink.trim(),
        contentMarkdown: null,
        isPublic: false,
        readingStatus: 'to_read',
        currentPage: 0,
        totalPages: 0,
        clips: [],
        upvotedBy: [],
        savedCount: 0,
        clonedFromId: null,
      });
      setQuickDriveTitle('');
      setQuickDriveLink('');
      pushToast({
        title: 'Saved Google Drive file to My Library',
        detail: 'Opens directly in your Split-Pane Reader.',
        tone: 'success',
      });
    } finally {
      setSavingDriveItem(false);
    }
  };

  const activeConnections = [
    savedApps.googleCalendarUrl,
    savedApps.githubUsername,
    savedApps.googleDriveUrl,
    savedApps.notionWorkspaceUrl,
  ].filter(Boolean).length;

  const existingProjectTitles = new Set(myProjects.map((p) => p.title.toLowerCase()));

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 px-5 py-6 pb-16 sm:px-7">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-[24px] font-bold tracking-tight text-primary">
            Connected Apps & Sync
          </h1>
          <p className="mt-0.5 text-[13px] text-secondary">
            Connect Google Calendar, Apple & Outlook calendars, GitHub repositories, Google Drive, and Notion or Obsidian notes.
          </p>
        </div>

        <span className="flex items-center gap-2 rounded-full border border-subtle bg-surface px-3.5 py-1.5 text-[12px] font-semibold text-primary shadow-xs">
          <Plug className="h-3.5 w-3.5 text-[var(--accent-emerald)]" />
          <span>{activeConnections} Active Connection{activeConnections === 1 ? '' : 's'}</span>
        </span>
      </div>

      {/* SECTION 1: GOOGLE CALENDAR, APPLE CALENDAR & OUTLOOK SYNC */}
      <section className="axiom-card overflow-hidden">
        <div className="border-b border-subtle p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]">
                <CalendarDays className="h-6 w-6" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-[17px] font-bold text-primary">
                    Google Calendar, Apple Calendar & Outlook
                  </h2>
                  {savedApps.googleCalendarUrl && (
                    <span className="flex items-center gap-1 rounded-full bg-[var(--accent-emerald-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--accent-emerald)]">
                      <CheckCircle2 className="h-3 w-3" />
                      Connected
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[13px] text-secondary">
                  Two-way calendar sync via universal <code className="rounded bg-elevated px-1 py-0.5 font-mono text-[11.5px]">.ics</code> files, 1-click Google Calendar event actions, and an optional live Google Calendar viewer.
                </p>
              </div>
            </div>

            <button
              onClick={() => navigate('calendar')}
              className="flex items-center gap-1.5 rounded-xl border border-subtle bg-canvas px-3 py-1.5 text-[12px] font-semibold text-primary hover:border-strong"
            >
              <span>Open akademiai Calendar</span>
              <ExternalLink className="h-3.5 w-3.5 text-muted" />
            </button>
          </div>

          {/* Action Grid: Export .ics + Import .ics */}
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            {/* Export to Google / Apple / Outlook */}
            <div className="flex flex-col justify-between rounded-2xl border border-subtle bg-canvas p-4">
              <div>
                <div className="flex items-center gap-2 text-[13.5px] font-bold text-primary">
                  <Download className="h-4 w-4 text-[var(--accent-cobalt)]" />
                  <span>Export Schedule to Google / Apple / Outlook</span>
                </div>
                <p className="mt-1 text-[12.5px] leading-relaxed text-secondary">
                  Download a single <span className="font-mono font-semibold text-primary">.ics</span> file with all{' '}
                  <strong>{timetable.length}</strong> recurring weekly classes and{' '}
                  <strong>{events.length}</strong> calendar events.
                </p>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  onClick={() => void handleExportIcs()}
                  className="flex items-center gap-1.5 rounded-xl bg-[var(--accent-cobalt)] px-3.5 py-2 text-[12.5px] font-semibold text-white hover:opacity-95"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download .ics Schedule</span>
                </button>
                <a
                  href="https://calendar.google.com/calendar/u/0/r/settings/export"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 rounded-xl border border-subtle bg-surface px-3 py-2 text-[12px] font-semibold text-secondary hover:border-strong hover:text-primary"
                >
                  <span>Open Google Calendar Import</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>

            {/* Import .ics into AXIOM */}
            <div className="flex flex-col justify-between rounded-2xl border border-subtle bg-canvas p-4">
              <div>
                <div className="flex items-center gap-2 text-[13.5px] font-bold text-primary">
                  <Upload className="h-4 w-4 text-[var(--accent-emerald)]" />
                  <span>Import Events & Classes from .ics</span>
                </div>
                <p className="mt-1 text-[12.5px] leading-relaxed text-secondary">
                  Export your calendar from Google Calendar, Apple Calendar, or Outlook as an <span className="font-mono font-semibold text-primary">.ics</span> file and upload it here. Weekly classes go straight to your Timetable!
                </p>
              </div>

              <div className="mt-4">
                <input
                  ref={icsInputRef}
                  type="file"
                  accept=".ics,text/calendar"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleSelectIcsFile(f);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
                <button
                  onClick={() => icsInputRef.current?.click()}
                  className="flex items-center gap-1.5 rounded-xl border border-strong bg-surface px-3.5 py-2 text-[12.5px] font-semibold text-primary hover:bg-elevated"
                >
                  <Upload className="h-3.5 w-3.5 text-[var(--accent-emerald)]" />
                  <span>Upload .ics File</span>
                </button>
              </div>
            </div>
          </div>

          {/* .ics Import Preview Banner */}
          {icsPreview && (
            <div className="mt-4 rounded-2xl border border-[var(--accent-emerald)]/40 bg-[var(--accent-emerald-soft)]/60 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[13.5px] font-bold text-primary">
                    Ready to import {icsPreview.timetableSlots.length} recurring classes &{' '}
                    {icsPreview.events.length} calendar events
                  </div>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {icsPreview.timetableSlots.slice(0, 5).map((s, i) => (
                      <span
                        key={`tt_${i}`}
                        className="rounded-md bg-surface px-2 py-0.5 text-[11px] font-medium text-primary"
                      >
                        {s.dayOfWeek} {s.startTime} · {s.subjectName}
                      </span>
                    ))}
                    {icsPreview.events.slice(0, 5).map((e, i) => (
                      <span
                        key={`ev_${i}`}
                        className="rounded-md bg-surface px-2 py-0.5 text-[11px] font-medium text-secondary"
                      >
                        {e.date} · {e.title}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setIcsPreview(null)}
                    className="rounded-xl border border-subtle bg-surface px-3 py-1.5 text-[12px] font-semibold text-secondary"
                  >
                    Cancel
                  </button>
                  <button
                    disabled={importingIcs}
                    onClick={() => void handleConfirmIcsImport()}
                    className="flex items-center gap-1.5 rounded-xl bg-[var(--accent-emerald)] px-4 py-1.5 text-[12.5px] font-semibold text-white"
                  >
                    {importingIcs ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Check className="h-3.5 w-3.5" />
                    )}
                    <span>Import All Now</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Live Google Calendar Embed Connection */}
          <form
            onSubmit={handleSaveGoogleCalendarEmbed}
            className="mt-4 rounded-2xl border border-subtle bg-canvas p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[13px] font-bold text-primary">
                <CalendarPlus className="h-4 w-4 text-[var(--accent-cobalt)]" />
                <span>Live Google Calendar View (Optional)</span>
              </div>
              <span className="text-[11.5px] text-muted">
                Google Calendar → Settings → Integrate calendar → paste embed URL or public Gmail
              </span>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <input
                value={gcalInput}
                onChange={(e) => setGcalInput(e.target.value)}
                placeholder="Paste Google Calendar embed URL, <iframe> code, or public calendar email..."
                className="min-w-[260px] flex-1 rounded-xl border border-subtle bg-surface px-3 py-2 text-[12.5px] text-primary focus:border-[var(--accent-cobalt)] focus:outline-none"
              />
              <button
                type="submit"
                disabled={savingGcal}
                className="rounded-xl bg-[var(--accent-cobalt)] px-4 py-2 text-[12.5px] font-semibold text-white hover:opacity-95 disabled:opacity-50"
              >
                {savingGcal ? 'Saving...' : savedApps.googleCalendarUrl ? 'Update Link' : 'Connect'}
              </button>
              {savedApps.googleCalendarUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setGcalInput('');
                    void updateConnectedApps({ googleCalendarUrl: '' });
                    pushToast({ title: 'Disconnected Google Calendar view', tone: 'info' });
                  }}
                  className="rounded-xl border border-subtle bg-surface px-3 py-2 text-[12px] font-semibold text-secondary hover:text-[var(--accent-rose)]"
                >
                  Disconnect
                </button>
              )}
            </div>
          </form>
        </div>

        {/* Live Embedded Google Calendar Frame */}
        {savedApps.googleCalendarUrl && (
          <div className="bg-canvas p-4">
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-[12px] font-semibold text-secondary">
                Live Google Calendar Preview
              </span>
              <a
                href={savedApps.googleCalendarUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 text-[11.5px] font-semibold text-[var(--accent-cobalt)] hover:underline"
              >
                <span>Open in Google Calendar</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <iframe
              src={savedApps.googleCalendarUrl}
              title="Connected Google Calendar"
              className="h-[460px] w-full rounded-xl border border-subtle bg-white"
            />
          </div>
        )}
      </section>

      {/* SECTION 2: GITHUB -> PROJECT VAULT & PORTFOLIO */}
      <section className="axiom-card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent-violet-soft)] text-[var(--accent-violet)]">
              <FolderGit2 className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-[17px] font-bold text-primary">
                  GitHub Repository Sync
                </h2>
                {savedApps.githubUsername && (
                  <span className="flex items-center gap-1 rounded-full bg-[var(--accent-emerald-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--accent-emerald)]">
                    <CheckCircle2 className="h-3 w-3" />@{savedApps.githubUsername}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-[13px] text-secondary">
                Fetch your real public GitHub repositories and import any build straight into your Project Vault & admissions portfolio in one click.
              </p>
            </div>
          </div>

          <form onSubmit={handleConnectGitHub} className="flex flex-wrap items-center gap-2">
            <input
              value={githubInput}
              onChange={(e) => setGithubInput(e.target.value)}
              placeholder="GitHub username (e.g., octocat)"
              className="w-56 rounded-xl border border-subtle bg-canvas px-3 py-2 text-[12.5px] text-primary focus:border-[var(--accent-cobalt)] focus:outline-none"
            />
            <button
              type="submit"
              disabled={loadingRepos}
              className="flex items-center gap-1.5 rounded-xl bg-[var(--accent-cobalt)] px-4 py-2 text-[12.5px] font-semibold text-white hover:opacity-95 disabled:opacity-50"
            >
              {loadingRepos ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              <span>{savedApps.githubUsername ? 'Sync Repos' : 'Connect GitHub'}</span>
            </button>
          </form>
        </div>

        {githubError && (
          <div className="mt-3 rounded-xl border border-[var(--accent-rose)]/30 bg-[var(--accent-rose-soft)] px-3.5 py-2 text-[12.5px] text-[var(--accent-rose)]">
            {githubError}
          </div>
        )}

        {githubRepos.length > 0 && (
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {githubRepos.slice(0, 9).map((repo) => {
              const alreadyImported = existingProjectTitles.has(repo.name.toLowerCase());
              return (
                <div
                  key={repo.id}
                  className="flex flex-col justify-between rounded-2xl border border-subtle bg-canvas p-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <a
                        href={repo.htmlUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="truncate font-display text-[14px] font-bold text-primary hover:text-[var(--accent-cobalt)]"
                      >
                        {repo.name}
                      </a>
                      <span className="flex shrink-0 items-center gap-1 font-mono text-[11px] text-muted">
                        <Star className="h-3 w-3 text-[var(--accent-amber)]" />
                        {repo.stars}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[12px] text-secondary">
                      {repo.description || 'No description provided on GitHub.'}
                    </p>
                  </div>

                  <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-subtle pt-3">
                    <span className="rounded-md bg-surface px-2 py-0.5 font-mono text-[10.5px] font-semibold text-secondary">
                      {repo.language || 'Code'}
                    </span>
                    <button
                      disabled={alreadyImported || importingRepoId === repo.id}
                      onClick={() => void handleImportRepoToVault(repo)}
                      className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11.5px] font-semibold transition-colors ${
                        alreadyImported
                          ? 'bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)]'
                          : 'bg-[var(--accent-cobalt)] text-white hover:opacity-95 disabled:opacity-50'
                      }`}
                    >
                      {importingRepoId === repo.id ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : alreadyImported ? (
                        <Check className="h-3 w-3" />
                      ) : (
                        <Download className="h-3 w-3" />
                      )}
                      <span>{alreadyImported ? 'In Vault' : 'Import to Vault'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* SECTION 3 & 4: NOTION/OBSIDIAN MARKDOWN + GOOGLE DRIVE */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Notion & Obsidian Notes Sync */}
        <section className="axiom-card flex flex-col justify-between p-5 sm:p-6">
          <div>
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)]">
                <FileText className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-[16px] font-bold text-primary">
                  Notion & Obsidian Markdown
                </h2>
                <p className="mt-0.5 text-[12.5px] text-secondary">
                  Import <code className="rounded bg-elevated px-1 py-0.5 font-mono text-[11px]">.md</code> pages exported from Notion or Obsidian, or export all your akademiai study notes with YAML frontmatter.
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-3 rounded-2xl border border-subtle bg-canvas p-4">
              <div className="flex flex-wrap items-center gap-2">
                {subjects.length > 0 && (
                  <select
                    value={mdSubjectId}
                    onChange={(e) => setMdSubjectId(e.target.value)}
                    className="rounded-xl border border-subtle bg-surface px-2.5 py-2 text-[12px] text-primary"
                  >
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        Subject: {s.name}
                      </option>
                    ))}
                  </select>
                )}

                <input
                  ref={mdInputRef}
                  type="file"
                  accept=".md,.markdown,.txt"
                  multiple
                  onChange={(e) => {
                    if (e.target.files?.length) void handleImportMarkdownFiles(e.target.files);
                    e.target.value = '';
                  }}
                  className="hidden"
                />

                <button
                  disabled={importingMd}
                  onClick={() => mdInputRef.current?.click()}
                  className="flex items-center gap-1.5 rounded-xl bg-[var(--accent-cobalt)] px-3.5 py-2 text-[12px] font-semibold text-white hover:opacity-95 disabled:opacity-50"
                >
                  {importingMd ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Upload className="h-3.5 w-3.5" />
                  )}
                  <span>Import .md Notes</span>
                </button>

                <button
                  onClick={handleExportAllNotesMd}
                  className="flex items-center gap-1.5 rounded-xl border border-subtle bg-surface px-3 py-2 text-[12px] font-semibold text-primary hover:border-strong"
                >
                  <Download className="h-3.5 w-3.5 text-secondary" />
                  <span>Export All ({notes.length})</span>
                </button>
              </div>

              <form onSubmit={handleSaveNotionUrl} className="flex gap-2 border-t border-subtle pt-3">
                <input
                  value={notionUrlInput}
                  onChange={(e) => setNotionUrlInput(e.target.value)}
                  placeholder="Optional: Link your Notion workspace URL..."
                  className="flex-1 rounded-xl border border-subtle bg-surface px-3 py-1.5 text-[12px] text-primary focus:border-[var(--accent-cobalt)] focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-xl border border-subtle bg-surface px-3 py-1.5 text-[12px] font-semibold text-primary hover:border-strong"
                >
                  Save
                </button>
                {savedApps.notionWorkspaceUrl && (
                  <a
                    href={savedApps.notionWorkspaceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center rounded-xl bg-[var(--accent-cobalt-soft)] px-2.5 text-[var(--accent-cobalt)]"
                    title="Open Notion Workspace"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </form>
            </div>
          </div>
        </section>

        {/* Google Drive & Docs Study Workspace */}
        <section className="axiom-card flex flex-col justify-between p-5 sm:p-6">
          <div>
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]">
                <FolderOpen className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-[16px] font-bold text-primary">
                  Google Drive & Docs
                </h2>
                <p className="mt-0.5 text-[12.5px] text-secondary">
                  Pin your main Google Drive study folder or drop any Drive PDF/Docs share link straight into your in-app Study Library reader.
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-3 rounded-2xl border border-subtle bg-canvas p-4">
              <form onSubmit={handleSaveDriveFolder} className="flex gap-2">
                <input
                  value={driveFolderInput}
                  onChange={(e) => setDriveFolderInput(e.target.value)}
                  placeholder="Paste your Google Drive study folder URL..."
                  className="flex-1 rounded-xl border border-subtle bg-surface px-3 py-1.5 text-[12px] text-primary focus:border-[var(--accent-cobalt)] focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-xl border border-subtle bg-surface px-3 py-1.5 text-[12px] font-semibold text-primary hover:border-strong"
                >
                  Pin Folder
                </button>
                {savedApps.googleDriveUrl && (
                  <a
                    href={savedApps.googleDriveUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center rounded-xl bg-[var(--accent-amber-soft)] px-2.5 text-[var(--accent-amber)]"
                    title="Open Google Drive Folder"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </form>

              <form
                onSubmit={handleAddDriveResourceToLibrary}
                className="space-y-2 border-t border-subtle pt-3"
              >
                <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-secondary">
                  <Link2 className="h-3.5 w-3.5 text-[var(--accent-cobalt)]" />
                  <span>Quick-Add Google Drive PDF / Doc to My Library</span>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <input
                    value={quickDriveTitle}
                    onChange={(e) => setQuickDriveTitle(e.target.value)}
                    placeholder="Title (e.g., Physics Lab Guide)"
                    className="rounded-xl border border-subtle bg-surface px-3 py-1.5 text-[12px] text-primary"
                  />
                  <input
                    required
                    value={quickDriveLink}
                    onChange={(e) => setQuickDriveLink(e.target.value)}
                    placeholder="https://drive.google.com/file/d/..."
                    className="rounded-xl border border-subtle bg-surface px-3 py-1.5 text-[12px] text-primary"
                  />
                </div>
                <div className="flex items-center justify-between pt-0.5">
                  <button
                    type="button"
                    onClick={() => navigate('library')}
                    className="flex items-center gap-1 text-[11.5px] font-semibold text-[var(--accent-cobalt)] hover:underline"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>Open My Library</span>
                  </button>
                  <button
                    type="submit"
                    disabled={savingDriveItem}
                    className="flex items-center gap-1 rounded-xl bg-[var(--accent-cobalt)] px-3.5 py-1.5 text-[12px] font-semibold text-white hover:opacity-95 disabled:opacity-50"
                  >
                    {savingDriveItem ? <Loader2 className="h-3 w-3 animate-spin" /> : <Globe className="h-3 w-3" />}
                    <span>Save to Library</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
