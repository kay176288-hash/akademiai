import { Check, CheckCircle2, Loader2, Sparkles, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  addSubject,
  createNote,
  createOrUpdateUserProfile,
  createStudioWorkspace,
  isHandleAvailable,
} from '../../services/firestoreService';
import { useCampusStore } from '../../store/useCampusStore';
import type { SubjectColor } from '../../types';

const STARTER_SUBJECT_PRESETS: Array<{ name: string; color: SubjectColor }> = [
  { name: 'Calculus', color: 'cobalt' },
  { name: 'Organic Chemistry', color: 'emerald' },
  { name: 'Computer Science', color: 'slate' },
  { name: 'Biology', color: 'emerald' },
  { name: 'Physics', color: 'cobalt' },
  { name: 'Economics', color: 'amber' },
  { name: 'History', color: 'orange' },
  { name: 'SAT / IB / AP Prep', color: 'amber' },
];

export function OnboardingModal() {
  const { authUid, authEmail, authDisplayName, userProfile, pushToast } = useCampusStore();

  const [name, setName] = useState(userProfile?.name || authDisplayName || '');
  const [handle, setHandle] = useState(
    userProfile?.handle ||
      (authDisplayName || authEmail?.split('@')[0] || '')
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, '_')
        .replace(/_+/g, '_')
        .slice(0, 20)
  );
  const [school, setSchool] = useState(userProfile?.school || '');
  const [graduationYear, setGraduationYear] = useState(
    userProfile?.graduationYear || new Date().getFullYear() + 2
  );
  const [headline, setHeadline] = useState(userProfile?.headline || '');
  const [pickedSubjects, setPickedSubjects] = useState<string[]>([
    'Calculus',
    'Computer Science',
  ]);
  const [seedStarterKit, setSeedStarterKit] = useState(true);

  const [handleState, setHandleState] = useState<'idle' | 'checking' | 'available' | 'taken'>(
    'idle'
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const clean = handle.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
    if (!authUid || clean.length < 3) {
      setHandleState('idle');
      return;
    }
    let cancelled = false;
    setHandleState('checking');
    const timer = window.setTimeout(async () => {
      try {
        const ok = await isHandleAvailable(clean, authUid);
        if (!cancelled) setHandleState(ok ? 'available' : 'taken');
      } catch {
        if (!cancelled) setHandleState('available');
      }
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [handle, authUid]);

  if (!authUid) return null;

  const cleanHandle = handle.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
  const canLaunch =
    name.trim().length >= 2 &&
    cleanHandle.length >= 3 &&
    handleState !== 'taken' &&
    handleState !== 'checking';

  const togglePreset = (subjName: string) => {
    setPickedSubjects((prev) =>
      prev.includes(subjName) ? prev.filter((x) => x !== subjName) : [...prev, subjName].slice(0, 6)
    );
  };

  const handleFinish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canLaunch) return;
    setSaving(true);
    try {
      const savedProfile = {
        uid: authUid,
        name: name.trim(),
        handle: cleanHandle,
        email: authEmail || '',
        school: school.trim(),
        graduationYear: Number(graduationYear) || new Date().getFullYear() + 2,
        headline: headline.trim(),
        onboardingCompleted: true,
      };
      await createOrUpdateUserProfile(authUid, savedProfile);

      // Zero-Blank-Screen Starter Kit: create chosen subjects + 1 KaTeX note + 1 3D flashcard studio
      if (seedStarterKit) {
        try {
          const subjectsToCreate =
            pickedSubjects.length > 0 ? pickedSubjects : ['General Studies'];
          let firstSubjId = '';
          for (const subjName of subjectsToCreate) {
            const preset = STARTER_SUBJECT_PRESETS.find((p) => p.name === subjName);
            const sid = await addSubject(authUid, {
              name: subjName,
              teacherOrSource: '',
              currentGrade: '',
              color: preset?.color || 'cobalt',
            });
            if (!firstSubjId) firstSubjId = sid;
          }

          const leadSubj = subjectsToCreate[0];
          await createNote(authUid, {
            subjectId: firstSubjId,
            title: `Welcome to ${leadSubj} — Quick Guide`,
            contentMarkdown:
              `## Fast Study Tips\n\n- Type \`/\` on a new line to insert **LaTeX math**, tables, checklists, or exam callouts.\n- Click **Make 3D Flashcards** in the right sidebar to turn any note into an active-recall deck.\n\n$$\n\\int_{-\\infty}^{\\infty} e^{-x^2}\\,dx = \\sqrt{\\pi}\n$$\n\n- [ ] Add your weekly classes in Calendar\n- [ ] Invite a classmate to a Study Room\n`,
            tags: ['getting-started'],
            linkedLibraryIds: [],
          });

          await createStudioWorkspace(
            {
              ...savedProfile,
              avatarUrl: null,
              bannerUrl: null,
              bannerPreset: null,
              bannerPositionY: 50,
              bio: '',
              gpa: '',
              testScores: [],
              honors: [],
              streakDays: 1,
              focusMinutesTotal: 0,
              lastFocusDate: null,
            },
            {
              title: `${leadSubj} — Starter Deck`,
              subjectId: firstSubjId || null,
              subjectName: leadSubj,
              materials: [],
              strokes: [],
              items: [],
              mindmapNodes: [
                {
                  id: 'root',
                  parentId: null,
                  label: leadSubj,
                  notes: 'Press Tab to add a child branch, Enter for a sibling',
                  x: 360,
                  y: 220,
                  color: 'cobalt',
                },
                {
                  id: 'n1',
                  parentId: 'root',
                  label: 'Core Concepts',
                  notes: 'Double-click any node to edit inline',
                  x: 680,
                  y: 160,
                  color: 'emerald',
                },
              ],
              flashcards: [
                {
                  id: `fc_starter_1`,
                  front: 'What is the Gaussian integral $\\int_{-\\infty}^{\\infty} e^{-x^2}\\,dx$?',
                  back: '$\\sqrt{\\pi}$ — press Space to flip and 1–4 to rate recall (SM-2).',
                  topic: leadSubj,
                  sourceLabel: 'Starter Deck',
                  mastery: 'new',
                },
                {
                  id: `fc_starter_2`,
                  front: 'How do you summon Voice AI anywhere in akademiai?',
                  back: 'Hold `Ctrl+Shift+G` to speak naturally, or press `⌘K` for Command Search.',
                  topic: 'Workspace Tips',
                  sourceLabel: 'Starter Deck',
                  mastery: 'new',
                },
              ],
            }
          );
        } catch {
          // Non-fatal: profile is already saved cleanly
        }
      }

      pushToast({
        title: `Welcome to akademiai, ${name.trim().split(' ')[0]}!`,
        detail: seedStarterKit
          ? `Your starter workspace and @${cleanHandle} profile are ready.`
          : `Your profile @${cleanHandle} is ready.`,
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Could not save profile',
        detail: err instanceof Error ? err.message : 'Please check your connection and try again.',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-canvas/95 p-4 backdrop-blur-sm">
      <div className="axiom-panel my-auto w-full max-w-xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-subtle bg-elevated/60 px-6 py-4">
          <div>
            <h2 className="font-display text-[19px] font-extrabold text-primary">
              Set up your akademiai workspace
            </h2>
            <p className="mt-0.5 text-[12.5px] text-secondary">
              Takes 20 seconds — pick your subjects so your workspace starts ready to study.
            </p>
          </div>
          {cleanHandle.length >= 3 && (
            <span className="inline-flex items-center gap-1 rounded-lg border border-[var(--accent-emerald)]/35 bg-[var(--accent-emerald-soft)] px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--accent-emerald)]">
              /u/{cleanHandle}
            </span>
          )}
        </div>

        <form onSubmit={handleFinish} className="space-y-4 p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-primary">
                Full Name *
              </label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alex Chen"
                className="w-full rounded-[9px] border border-subtle bg-canvas px-3 py-2 text-[13.5px] text-primary focus:border-[var(--accent-cobalt)] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-primary">
                Unique @handle *
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-[13px] text-muted">
                  @
                </span>
                <input
                  required
                  value={handle}
                  onChange={(e) =>
                    setHandle(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))
                  }
                  placeholder="alex_chen"
                  className="w-full rounded-[9px] border border-subtle bg-canvas py-2 pl-7 pr-8 font-mono text-[13px] text-primary focus:border-[var(--accent-cobalt)] focus:outline-none"
                />
                <span className="absolute right-2.5 top-1/2 -translate-y-1/2">
                  {handleState === 'checking' && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-muted" />
                  )}
                  {handleState === 'available' && (
                    <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent-emerald)]" />
                  )}
                  {handleState === 'taken' && (
                    <XCircle className="h-3.5 w-3.5 text-[var(--accent-rose)]" />
                  )}
                </span>
              </div>
              {handleState === 'taken' && (
                <p className="mt-1 text-[11px] text-[var(--accent-rose)]">
                  @{cleanHandle} is already taken. Try adding numbers or initials.
                </p>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-primary">
                School / University
              </label>
              <input
                value={school}
                onChange={(e) => setSchool(e.target.value)}
                placeholder="e.g., Presidential School / Stanford"
                className="w-full rounded-[9px] border border-subtle bg-canvas px-3 py-2 text-[13.5px] text-primary focus:border-[var(--accent-cobalt)] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-primary">
                Grad Year
              </label>
              <input
                type="number"
                min={2024}
                max={2036}
                value={graduationYear}
                onChange={(e) => setGraduationYear(Number(e.target.value))}
                className="w-full rounded-[9px] border border-subtle bg-canvas px-3 py-2 font-mono text-[13.5px] text-primary focus:border-[var(--accent-cobalt)] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[12px] font-semibold text-primary">
              Short Headline
            </label>
            <input
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              placeholder="e.g., CS & Math Student · Class of 2027"
              className="w-full rounded-[9px] border border-subtle bg-canvas px-3 py-2 text-[13.5px] text-primary focus:border-[var(--accent-cobalt)] focus:outline-none"
            />
          </div>

          {/* RevisionDojo-Style 1-Click Subject Selector */}
          <div className="rounded-xl border border-subtle bg-canvas/70 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-bold text-primary">
                Pick subjects for this semester
              </span>
              <span className="font-mono text-[10.5px] text-muted">
                {pickedSubjects.length} selected
              </span>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {STARTER_SUBJECT_PRESETS.map((preset) => {
                const selected = pickedSubjects.includes(preset.name);
                return (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => togglePreset(preset.name)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[12px] font-semibold transition-all ${
                      selected
                        ? 'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt)] text-white shadow-2xs'
                        : 'border-subtle bg-surface text-secondary hover:border-strong hover:text-primary'
                    }`}
                  >
                    {selected && <Check className="h-3 w-3" strokeWidth={3} />}
                    <span>{preset.name}</span>
                  </button>
                );
              })}
            </div>

            <label className="mt-3 flex cursor-pointer items-center gap-2 text-[12px] text-secondary">
              <input
                type="checkbox"
                checked={seedStarterKit}
                onChange={(e) => setSeedStarterKit(e.target.checked)}
                className="h-4 w-4 rounded accent-[var(--accent-cobalt)]"
              />
              <span className="flex items-center gap-1">
                <Sparkles className="h-3.5 w-3.5 text-[var(--accent-cobalt)]" />
                Include starter KaTeX note &amp; 3D flashcard deck (no empty screen)
              </span>
            </label>
          </div>

          <div className="flex justify-end border-t border-subtle pt-4">
            <button
              type="submit"
              disabled={!canLaunch || saving}
              className="flex items-center gap-2 rounded-[10px] bg-[var(--accent-cobalt)] px-5 py-2.5 text-[13.5px] font-semibold text-white hover:opacity-95 disabled:opacity-45"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Launch My Workspace</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
