import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  Check,
  ExternalLink,
  GitBranch,
  Hash,
  RotateCw,
  Sparkles,
  Video,
} from 'lucide-react';
import { useState } from 'react';
import { ConnectedCampus3D } from './ConnectedCampus3D';
import { HeroMeshCanvas } from './HeroMeshCanvas';
import { HeroStage3D, type LandingModuleId } from './HeroStage3D';
import { MathFormula } from './MathInline';

export interface LandingPageProps {
  onOpenAuth: (mode: 'signin' | 'signup') => void;
}

const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];

const NAV_LINKS: { id: LandingModuleId; label: string }[] = [
  { id: 'notes', label: 'Notes' },
  { id: 'calendar', label: 'Calendar' },
  { id: 'studio', label: 'Studio' },
  { id: 'rooms', label: 'Rooms' },
];

const SUITE_PILLARS: { id: LandingModuleId; title: string; summary: string }[] = [
  {
    id: 'notes',
    title: 'Notes, Math & Library',
    summary: 'Write Markdown with live KaTeX formulas, annotate PDFs in split view, and export clean .md files.',
  },
  {
    id: 'calendar',
    title: 'Hourly Calendar & Timetable',
    summary: 'Plan repeating classes and deadlines on a 07:00–22:00 week grid with Google Calendar .ics support.',
  },
  {
    id: 'studio',
    title: 'Visual Studio & 3D Flashcards',
    summary: 'Sketch on an infinite whiteboard, branch mindmaps with Tab/Enter, and review SM-2 flashcards.',
  },
  {
    id: 'rooms',
    title: 'Study Rooms & Portfolio',
    summary: 'Host channels, recorded calls, and @ai help — then publish coursework at /u/your-handle or PDF.',
  },
];

const SAMPLE_COURSES = [
  {
    code: 'MATH 204',
    name: 'Multivariable Calculus',
    heading: 'Divergence & Flux Integrals',
    formula: '\\iint_{\\partial V} \\mathbf{F}\\cdot d\\mathbf{S} = \\iiint_{V} (\\nabla \\cdot \\mathbf{F})\\,dV',
    bullets: [
      'Converts a closed surface flux integral into a triple integral over the enclosed volume.',
      'Requires continuously differentiable vector fields across the bounded region V.',
    ],
    tasks: [
      { id: 'm1', label: 'Complete spherical coordinates proof set', done: true },
      { id: 'm2', label: 'Upload annotated lecture PDF to Library', done: false },
    ],
  },
  {
    code: 'CHEM 204',
    name: 'Organic Chemistry',
    heading: 'SN1 vs SN2 Reaction Kinetics',
    formula: '\\text{Rate}_{\\text{SN2}} = k[\\text{R–X}][\\text{Nu}^-]',
    bullets: [
      'Polar aprotic solvents (DMSO, acetone) leave nucleophiles unsolvated and speed up SN2.',
      'Concerted backside attack produces clean stereochemical inversion at the chiral center.',
    ],
    tasks: [
      { id: 'c1', label: 'Finish chirality mechanism sheet #4', done: true },
      { id: 'c2', label: 'Prep Lab 04 recrystallization yield table', done: false },
    ],
  },
];

const WEEK_GRID_DAYS = [
  {
    day: 'Mon',
    date: '01',
    blocks: [
      { top: 10, height: 28, title: 'Organic Chem', time: '09:00', tone: 'cobalt' as const },
      { top: 48, height: 26, title: 'Linear Algebra', time: '11:30', tone: 'emerald' as const },
    ],
  },
  {
    day: 'Tue',
    date: '02',
    blocks: [
      { top: 22, height: 30, title: 'Algorithms', time: '10:00', tone: 'cobalt' as const },
      { top: 64, height: 26, title: 'Lab Seminar', time: '13:30', tone: 'amber' as const },
    ],
  },
  {
    day: 'Wed',
    date: '03',
    blocks: [
      { top: 10, height: 28, title: 'Organic Chem', time: '09:00', tone: 'cobalt' as const },
      { top: 48, height: 26, title: 'Linear Algebra', time: '11:30', tone: 'emerald' as const },
      { top: 80, height: 17, title: 'Problem Set Due', time: '16:00', tone: 'amber' as const },
    ],
  },
  {
    day: 'Thu',
    date: '04',
    blocks: [
      { top: 22, height: 30, title: 'Algorithms', time: '10:00', tone: 'cobalt' as const },
      { top: 62, height: 26, title: 'Cell Bio Lab', time: '13:00', tone: 'emerald' as const },
    ],
  },
  {
    day: 'Fri',
    date: '05',
    blocks: [
      { top: 10, height: 28, title: 'Organic Chem', time: '09:00', tone: 'cobalt' as const },
      { top: 56, height: 28, title: 'Midterm Review', time: '12:30', tone: 'amber' as const },
    ],
  },
];

const MINDMAP_BRANCHES = [
  { id: 'glycolysis', label: 'Glycolysis', detail: 'Cytosol · Net 2 ATP + 2 NADH' },
  { id: 'citric', label: 'Citric Acid Cycle', detail: 'Mitochondrial matrix · 6 NADH, 2 FADH₂' },
  { id: 'etc', label: 'Oxidative Phos.', detail: 'Proton gradient drives ATP synthase (~28 ATP)' },
];

export function LandingPage({ onOpenAuth }: LandingPageProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [activeModule, setActiveModule] = useState<LandingModuleId>('notes');
  const [selectedCourseIdx, setSelectedCourseIdx] = useState(0);
  const [completedTasks, setCompletedTasks] = useState<Record<string, boolean>>({
    m1: true,
    c1: true,
  });
  const [studioCardFlipped, setStudioCardFlipped] = useState(false);
  const [studioRating, setStudioRating] = useState<string | null>(null);
  const [selectedBranchId, setSelectedBranchId] = useState('etc');

  const jumpToModule = (id: LandingModuleId, scroll = false) => {
    setActiveModule(id);
    if (scroll) {
      document
        .getElementById('workspace-pillars')
        ?.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' });
    }
  };

  const activeCourse = SAMPLE_COURSES[selectedCourseIdx];
  const activeBranch =
    MINDMAP_BRANCHES.find((b) => b.id === selectedBranchId) ?? MINDMAP_BRANCHES[2];

  return (
    <div id="top" className="min-h-screen overflow-x-hidden bg-[#F4F7FB] text-[#162033]">
      {/* ===================================================================
          SECTION 1 — LIVING WEBGL HORIZON & 3D INTERACTIVE WORKSPACE STAGE
          =================================================================== */}
      <section className="relative bg-[#F4F7FB] pb-16 lg:pb-24">
        {/* Flowing 3D WebGL Indigo-Cobalt-Emerald Ribbon Horizon with Stripe Diagonal Cut */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[560px] sm:h-[600px] lg:h-[645px]"
          style={{ clipPath: 'polygon(0 0, 100% 0, 100% 79%, 0 98%)' }}
        >
          <HeroMeshCanvas
            reducedMotion={prefersReducedMotion}
            variant="hero"
            className="h-full w-full"
          />
          <div className="landing-architectural-grid-dark absolute inset-0 opacity-60" />
        </div>

        {/* Top Navigation Bar */}
        <header className="relative z-20 mx-auto flex h-[74px] max-w-[1260px] items-center justify-between gap-3 px-4 sm:px-8 lg:h-[84px]">
          <a
            href="#top"
            aria-label="akademiai home"
            className="flex shrink-0 items-center gap-2 whitespace-nowrap text-white focus-visible:rounded-lg sm:gap-2.5"
          >
            <img
              src="/axiom-logo.png"
              alt=""
              aria-hidden="true"
              className="axiom-logo-on-brand h-[24px] w-auto shrink-0 select-none object-contain sm:h-[26px] lg:h-[29px]"
              draggable={false}
            />
            <img
              src="/akademiai-wordmark.png"
              alt="akademiai"
              className="axiom-logo-on-brand mt-[1px] h-[16px] w-auto shrink-0 select-none object-contain sm:h-[18px] lg:h-[20px]"
              draggable={false}
            />
          </a>

          <nav
            aria-label="Primary sections"
            className="hidden items-center gap-8 md:flex lg:gap-10"
          >
            {NAV_LINKS.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  jumpToModule(item.id, true);
                }}
                className="whitespace-nowrap text-[14.5px] font-medium text-[#CBD5E8] transition-colors duration-150 hover:text-white lg:text-[15px]"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="flex shrink-0 items-center gap-2 sm:gap-4">
            <button
              type="button"
              onClick={() => onOpenAuth('signin')}
              className="min-h-[38px] whitespace-nowrap px-2 text-[13.5px] font-medium text-[#CBD5E8] transition-colors duration-150 hover:text-white sm:text-[14.5px]"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="inline-flex h-[38px] shrink-0 items-center justify-center whitespace-nowrap rounded-[9px] border border-white/30 bg-white/10 px-3.5 text-[13px] font-semibold text-white backdrop-blur-xs transition-all duration-150 hover:border-white/55 hover:bg-white/18 sm:px-4 sm:text-[14px]"
            >
              <span className="sm:hidden">Get Started</span>
              <span className="hidden sm:inline">Get Started Free</span>
            </button>
          </div>
        </header>

        {/* Focused Hero Thesis & Primary CTAs */}
        <div className="relative z-10 mx-auto max-w-[1204px] px-5 pt-6 text-center sm:px-8 sm:pt-8 lg:pt-9">
          <h1 className="mx-auto max-w-[780px] text-balance font-display text-[40px] font-bold leading-[1.06] tracking-[-0.03em] text-[#F8FAFC] sm:text-[54px] lg:text-[66px]">
            One calm workspace for every semester.
          </h1>

          <p className="mx-auto mt-4 max-w-[580px] text-[16px] font-normal leading-[1.52] text-[#D3DCF0] sm:text-[18.5px] lg:text-[19.5px]">
            LaTeX notes, hourly timetable, 3D flashcards, study rooms, and a shareable portfolio —
            free for students.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3.5 sm:gap-4 lg:mt-7">
            <button
              id="hero-primary-cta"
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="group inline-flex h-[48px] min-w-[184px] items-center justify-center gap-2 rounded-[10px] bg-[#3D67EA] px-6 text-[15.5px] font-semibold text-white shadow-[0_12px_28px_rgba(9,18,48,0.45)] transition-all duration-150 hover:bg-[#325CE0] active:scale-[0.985]"
            >
              <span>Get Started Free</span>
              <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('signin')}
              className="inline-flex h-[48px] items-center justify-center rounded-[10px] border border-white/25 bg-white/[0.06] px-5 text-[15px] font-medium text-[#E8EEFA] backdrop-blur-xs transition-all duration-150 hover:border-white/50 hover:bg-white/14"
            >
              Sign In
            </button>
          </div>
        </div>

        {/* True 3D Interactive akademiai Workspace Stage Straddling the Horizon */}
        <div className="relative z-10 mx-auto mt-10 px-4 sm:px-8 lg:mt-[72px]">
          <HeroStage3D
            activeModule={activeModule}
            onSelectModule={(id) => jumpToModule(id, false)}
            reducedMotion={prefersReducedMotion}
          />
        </div>
      </section>

      {/* ===================================================================
          SECTION 2 — MODULAR INTERACTIVE SUITE (CONCISE, 3D DEPTH SWITCHER)
          =================================================================== */}
      <section
        id="workspace-pillars"
        className="landing-architectural-grid relative mx-auto max-w-[1204px] px-5 pb-20 pt-10 sm:px-8 lg:pb-28 lg:pt-14 xl:px-0"
      >
        <span id="notes" className="sr-only" />
        <span id="calendar" className="sr-only" />
        <span id="studio" className="sr-only" />
        <span id="rooms" className="sr-only" />

        <div className="max-w-[600px]">
          <h2 className="font-display text-[32px] font-bold leading-[1.12] tracking-[-0.026em] text-[#0F172A] sm:text-[40px]">
            Four everyday tools, built to replace five tabs.
          </h2>
          <p className="mt-3.5 text-[16.5px] leading-[1.58] text-[#475569]">
            Click any module below to test the real study workflows waiting inside akademiai.
          </p>
        </div>

        <div className="mt-10 grid items-start gap-8 lg:mt-12 lg:grid-cols-[380px_1fr] lg:gap-12">
          {/* Left Hairline Interactive Index */}
          <div role="tablist" aria-label="Core akademiai modules" className="border-t border-[#DCE3EE]">
            {SUITE_PILLARS.map((pillar) => {
              const selected = activeModule === pillar.id;
              return (
                <button
                  key={pillar.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveModule(pillar.id)}
                  className="group relative flex w-full flex-col border-b border-[#DCE3EE] py-4 text-left transition-colors"
                >
                  {selected && (
                    <motion.span
                      layoutId="stripe-pillar-rule"
                      transition={{
                        duration: prefersReducedMotion ? 0 : 0.28,
                        ease: EASE_OUT_EXPO,
                      }}
                      className="absolute inset-x-0 -top-px h-[2px] bg-[#3B5BDB]"
                    />
                  )}
                  <div className="flex items-center justify-between gap-3">
                    <span
                      className={`font-display text-[18.5px] font-bold tracking-[-0.015em] transition-colors ${
                        selected ? 'text-[#0F172A]' : 'text-[#334155] group-hover:text-[#0F172A]'
                      }`}
                    >
                      {pillar.title}
                    </span>
                    <ArrowRight
                      className={`h-4 w-4 shrink-0 transition-transform duration-150 ${
                        selected
                          ? 'translate-x-0 text-[#3B5BDB]'
                          : '-translate-x-1 text-[#64748B] opacity-0 group-hover:translate-x-0 group-hover:opacity-100'
                      }`}
                    />
                  </div>
                  <p className="mt-1.5 text-[14px] leading-[1.55] text-[#475569]">
                    {pillar.summary}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Right Interactive 3D-Transitioning Product Stage */}
          <div className="landing-stage-3d">
            <div className="overflow-hidden rounded-[18px] border border-[#D8DFEA] bg-white shadow-[0_22px_54px_rgba(15,23,42,0.08)]">
              <AnimatePresence mode="wait">
                {activeModule === 'notes' && (
                  <motion.div
                    key="pillar-notes"
                    initial={prefersReducedMotion ? false : { opacity: 0.4, rotateY: -6, y: 8 }}
                    animate={{ opacity: 1, rotateY: 0, y: 0 }}
                    exit={prefersReducedMotion ? undefined : { opacity: 0, rotateY: 5, y: -6 }}
                    transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
                    className="grid min-h-[410px] sm:grid-cols-[190px_1fr]"
                  >
                    <div className="border-b border-[#E6EBF2] bg-[#F8FAFC] p-4 sm:border-b-0 sm:border-r">
                      <div className="text-[12px] font-semibold text-[#475569]">Subjects</div>
                      <div className="mt-3 flex flex-wrap gap-2 sm:flex-col sm:gap-1.5">
                        {SAMPLE_COURSES.map((course, idx) => (
                          <button
                            key={course.code}
                            type="button"
                            onClick={() => setSelectedCourseIdx(idx)}
                            className={`rounded-[9px] px-3 py-2.5 text-left transition-colors sm:w-full ${
                              selectedCourseIdx === idx
                                ? 'bg-[#0F1B3D] text-white'
                                : 'bg-[#EEF2F7] text-[#334155] hover:bg-[#E2E8F0] sm:bg-transparent sm:hover:bg-[#EBF0F7]'
                            }`}
                          >
                            <div className="font-mono text-[11px] opacity-80">{course.code}</div>
                            <div className="mt-0.5 text-[13.5px] font-semibold leading-snug">
                              {course.name}
                            </div>
                          </button>
                        ))}
                      </div>
                      <div className="mt-5 hidden rounded-[10px] border border-[#DCE3EE] bg-white p-3 text-[11.5px] leading-relaxed text-[#475569] sm:block">
                        <div className="font-semibold text-[#0F172A]">Split-Pane Library</div>
                        Keep PDF readings open beside your notes and export standard <code className="font-mono text-[#3B5BDB]">.md</code> anytime.
                      </div>
                    </div>

                    <div className="flex flex-col justify-between p-6">
                      <div>
                        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#EEF2F7] pb-3.5">
                          <h3 className="font-display text-[20px] font-bold tracking-[-0.02em] text-[#0F172A]">
                            {activeCourse.heading}
                          </h3>
                          <span className="font-mono text-[11.5px] text-[#475569]">
                            {activeCourse.code} · KaTeX
                          </span>
                        </div>

                        <div className="mt-4">
                          <MathFormula display tex={activeCourse.formula} className="text-[14px]" />
                        </div>

                        <ul className="mt-4 space-y-2.5 text-[14px] leading-[1.58] text-[#334155]">
                          {activeCourse.bullets.map((line) => (
                            <li key={line} className="flex items-start gap-2.5">
                              <span
                                aria-hidden="true"
                                className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#3B5BDB]"
                              />
                              <span>{line}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="mt-6 border-t border-[#EEF2F7] pt-4">
                        <div className="space-y-1.5">
                          {activeCourse.tasks.map((task) => {
                            const checked = Boolean(completedTasks[task.id]);
                            return (
                              <button
                                key={task.id}
                                type="button"
                                onClick={() =>
                                  setCompletedTasks((prev) => ({
                                    ...prev,
                                    [task.id]: !prev[task.id],
                                  }))
                                }
                                className="flex w-full items-center gap-2.5 rounded-[8px] px-2 py-1.5 text-left text-[13.5px] transition-colors hover:bg-[#F5F7FB]"
                              >
                                <span
                                  className={`flex h-[17px] w-[17px] shrink-0 items-center justify-center rounded-[5px] border transition-colors ${
                                    checked
                                      ? 'border-[#0F9F6E] bg-[#0F9F6E] text-white'
                                      : 'border-[#CBD5E1] bg-white'
                                  }`}
                                >
                                  {checked && <Check className="h-3 w-3" strokeWidth={3} />}
                                </span>
                                <span
                                  className={
                                    checked
                                      ? 'text-[#64748B] line-through'
                                      : 'font-medium text-[#1E293B]'
                                  }
                                >
                                  {task.label}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}

                {activeModule === 'calendar' && (
                  <motion.div
                    key="pillar-calendar"
                    initial={prefersReducedMotion ? false : { opacity: 0.4, rotateY: -6, y: 8 }}
                    animate={{ opacity: 1, rotateY: 0, y: 0 }}
                    exit={prefersReducedMotion ? undefined : { opacity: 0, rotateY: 5, y: -6 }}
                    transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
                    className="min-h-[410px] p-6"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EEF2F7] pb-4">
                      <div>
                        <h3 className="font-display text-[19px] font-bold tracking-[-0.02em] text-[#0F172A]">
                          Weekly Hourly Grid
                        </h3>
                        <p className="mt-0.5 text-[13px] text-[#475569]">
                          Repeating lectures, exams, and click-to-edit events
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-2 rounded-[8px] border border-[#9CD9B8] bg-[#E3F8EC] px-3 py-1.5 text-[12.5px] font-medium text-[#155940]">
                        <span className="h-2 w-2 rounded-full bg-[#0F9F6E]" />
                        Google Calendar &amp; .ics
                      </span>
                    </div>

                    <div className="mt-5 grid grid-cols-2 gap-2.5 tabular-nums sm:grid-cols-5">
                      {WEEK_GRID_DAYS.map((col) => (
                        <div key={col.day} className="flex flex-col">
                          <div className="mb-2 flex items-baseline justify-between border-b border-[#EEF2F7] pb-1.5">
                            <span className="text-[11.5px] font-semibold text-[#475569]">
                              {col.day}
                            </span>
                            <span className="font-display text-[15px] font-bold text-[#0F172A]">
                              {col.date}
                            </span>
                          </div>
                          <div className="relative h-[235px] rounded-[10px] border border-[#EEF2F7] bg-[#FAFBFD]">
                            {[25, 50, 75].map((pct) => (
                              <div
                                key={pct}
                                style={{ top: `${pct}%` }}
                                className="pointer-events-none absolute inset-x-0 h-px bg-[#EDF1F7]"
                              />
                            ))}
                            {col.day === 'Wed' && (
                              <div
                                aria-hidden="true"
                                style={{ top: '42%' }}
                                className="pointer-events-none absolute inset-x-0 z-10 flex items-center"
                              >
                                <span className="h-2 w-2 -translate-x-1 rounded-full bg-[#E0485A]" />
                                <div className="h-[1.5px] flex-1 bg-[#E0485A]" />
                              </div>
                            )}
                            {col.blocks.map((slot) => (
                              <div
                                key={`${col.day}-${slot.time}`}
                                style={{ top: `${slot.top}%`, height: `${slot.height}%` }}
                                className={`absolute inset-x-1.5 flex flex-col justify-center overflow-hidden rounded-[7px] border px-2 ${
                                  slot.tone === 'cobalt'
                                    ? 'border-[#C6D5F6] bg-[#E8EFFD] text-[#132245]'
                                    : slot.tone === 'emerald'
                                      ? 'border-[#B4E7CC] bg-[#E3F7EC] text-[#0E3625]'
                                      : 'border-[#F3D7A0] bg-[#FDF1D7] text-[#3F2C0A]'
                                }`}
                              >
                                <div className="truncate font-mono text-[9.5px] opacity-80">
                                  {slot.time}
                                </div>
                                <div className="truncate text-[11.5px] font-semibold leading-tight">
                                  {slot.title}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                )}

                {activeModule === 'studio' && (
                  <motion.div
                    key="pillar-studio"
                    initial={prefersReducedMotion ? false : { opacity: 0.4, rotateY: -6, y: 8 }}
                    animate={{ opacity: 1, rotateY: 0, y: 0 }}
                    exit={prefersReducedMotion ? undefined : { opacity: 0, rotateY: 5, y: -6 }}
                    transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
                    className="grid min-h-[410px] gap-5 p-6 sm:grid-cols-2"
                  >
                    {/* Live Interactive 3D Flashcard */}
                    <div className="flex flex-col justify-between">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-display text-[17px] font-bold text-[#0F172A]">
                          3D Spaced-Repetition Deck
                        </h3>
                        <span className="font-mono text-[11px] font-semibold text-[#3B5BDB]">
                          SM-2
                        </span>
                      </div>

                      <div className="card-3d-scene my-4 flex-1">
                        <div
                          role="button"
                          tabIndex={0}
                          aria-label="Flip Studio 3D flashcard"
                          onClick={() => {
                            setStudioRating(null);
                            setStudioCardFlipped((v) => !v);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setStudioRating(null);
                              setStudioCardFlipped((v) => !v);
                            }
                          }}
                          className={`card-3d-inner min-h-[210px] w-full cursor-pointer ${
                            studioCardFlipped ? 'is-flipped' : ''
                          }`}
                        >
                          <div className="card-3d-face absolute inset-0 flex flex-col justify-between rounded-[14px] border border-[#C7D4FA] bg-[#F8FAFF] p-5 shadow-xs">
                            <div className="flex items-center justify-between text-[11.5px] text-[#475569]">
                              <span className="font-mono font-semibold text-[#3B5BDB]">
                                PHYS 102 · Card 4/12
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <RotateCw className="h-3 w-3" />
                                Flip
                              </span>
                            </div>
                            <p className="font-display text-[17px] font-bold leading-snug text-[#0F172A]">
                              State Gauss&apos;s Law for electric fields in differential form.
                            </p>
                            <div className="text-[12px] text-[#475569]">
                              {studioRating ? (
                                <span className="font-mono font-semibold text-[#0F9F6E]">
                                  Scheduled next review in {studioRating}
                                </span>
                              ) : (
                                'Click card to reveal answer & rate recall'
                              )}
                            </div>
                          </div>

                          <div className="card-3d-back absolute inset-0 flex flex-col justify-between rounded-[14px] border border-[#818CF8] bg-[#0F1B3D] p-5 text-white">
                            <div className="font-mono text-[11px] font-semibold text-[#A5B4FC]">
                              Differential Form
                            </div>
                            <div className="landing-katex-dark py-2 text-center text-[17px]">
                              <MathFormula tex="\nabla \cdot \mathbf{E} = \frac{\rho}{\varepsilon_0}" />
                            </div>
                            <div className="grid grid-cols-4 gap-1.5">
                              {[
                                { label: 'Again', span: '1m' },
                                { label: 'Hard', span: '10m' },
                                { label: 'Good', span: '1d' },
                                { label: 'Easy', span: '4d' },
                              ].map((opt) => (
                                <button
                                  key={opt.label}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setStudioRating(opt.span);
                                    window.setTimeout(() => setStudioCardFlipped(false), 300);
                                  }}
                                  className="rounded-[7px] border border-white/20 bg-white/10 py-1.5 text-center text-[11px] font-semibold text-white transition-colors hover:bg-white/20"
                                >
                                  <div>{opt.label}</div>
                                  <div className="font-mono text-[9.5px] text-[#A5B4FC]">
                                    {opt.span}
                                  </div>
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="text-[12.5px] text-[#475569]">
                        Generate decks from notes or PDFs with AI Co-Pilot.
                      </div>
                    </div>

                    {/* Interactive Mindmap & Whiteboard Preview */}
                    <div className="studio-dot-grid flex flex-col justify-between rounded-[14px] border border-[#DCE3EE] p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-[15px] font-bold text-[#0F172A]">
                          Keyboard Mindmap
                        </span>
                        <div className="flex items-center gap-1.5 font-mono text-[10.5px] text-[#475569]">
                          <kbd className="rounded-[4px] border border-[#CBD5E1] bg-white px-1.5 py-0.5">
                            Tab
                          </kbd>
                          <span>child</span>
                          <kbd className="ml-1 rounded-[4px] border border-[#CBD5E1] bg-white px-1.5 py-0.5">
                            Enter
                          </kbd>
                          <span>sibling</span>
                        </div>
                      </div>

                      <div className="my-4 space-y-2.5">
                        <div className="w-fit rounded-[10px] bg-[#0F1B3D] px-3.5 py-2 text-[13px] font-semibold text-white shadow-xs">
                          Cellular Respiration
                        </div>
                        <div className="ml-5 space-y-2 border-l-2 border-[#CBD5E1] pl-4">
                          {MINDMAP_BRANCHES.map((branch) => {
                            const active = branch.id === selectedBranchId;
                            return (
                              <button
                                key={branch.id}
                                type="button"
                                onClick={() => setSelectedBranchId(branch.id)}
                                className={`block w-full rounded-[9px] border px-3 py-2 text-left transition-all ${
                                  active
                                    ? 'border-[#3B5BDB] bg-white shadow-xs'
                                    : 'border-[#DCE3EE] bg-white/80 hover:bg-white'
                                }`}
                              >
                                <div className="text-[13px] font-semibold text-[#0F172A]">
                                  {branch.label}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="rounded-[9px] border border-[#DCE3EE] bg-white px-3 py-2 text-[12px] text-[#334155]">
                        <span className="font-semibold text-[#0F172A]">{activeBranch.label}:</span>{' '}
                        {activeBranch.detail}
                      </div>
                    </div>
                  </motion.div>
                )}

                {activeModule === 'rooms' && (
                  <motion.div
                    key="pillar-rooms"
                    initial={prefersReducedMotion ? false : { opacity: 0.4, rotateY: -6, y: 8 }}
                    animate={{ opacity: 1, rotateY: 0, y: 0 }}
                    exit={prefersReducedMotion ? undefined : { opacity: 0, rotateY: 5, y: -6 }}
                    transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
                    className="grid min-h-[410px] gap-5 p-6 sm:grid-cols-2"
                  >
                    {/* Live Study Room Preview */}
                    <div className="flex flex-col justify-between rounded-[14px] border border-[#1E2B50] bg-[#0F172A] p-4 text-white">
                      <div>
                        <div className="flex items-center justify-between border-b border-white/10 pb-3">
                          <div className="flex items-center gap-1.5 font-mono text-[13px] font-semibold">
                            <Hash className="h-4 w-4 text-[#818CF8]" />
                            organic-chem
                          </div>
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#10B981]/18 px-2.5 py-0.5 text-[11px] font-medium text-[#6EE7B7]">
                            <Video className="h-3 w-3" />
                            Call + Record
                          </span>
                        </div>

                        <div className="mt-4 space-y-3.5 text-[12.5px]">
                          <div className="flex items-start gap-2.5">
                            <img
                              src="/landing-avatar.png"
                              alt="Classmate avatar"
                              className="h-7 w-7 shrink-0 rounded-full object-cover ring-1 ring-white/20"
                              draggable={false}
                            />
                            <div>
                              <div className="flex items-baseline gap-2">
                                <span className="font-semibold text-white">Maya</span>
                                <span className="font-mono text-[10px] text-[#94A3B8]">14:22</span>
                              </div>
                              <p className="mt-0.5 text-[#CBD5E1]">
                                <span className="font-mono text-[#93C5FD]">@ai</span> why does DMSO
                                accelerate SN2 over ethanol?
                              </p>
                            </div>
                          </div>

                          <div className="rounded-[10px] border border-[#6366F1]/35 bg-[#1B2552] p-3 text-[#E2E8F0]">
                            <div className="flex items-center gap-1.5 font-mono text-[10.5px] font-semibold text-[#A5B4FC]">
                              <Sparkles className="h-3 w-3" />
                              akademiai Tutor
                            </div>
                            <p className="mt-1 leading-[1.5]">
                              DMSO is polar aprotic: it solvates cations without hydrogen-bonding
                              to the nucleophile, leaving it free to attack quickly.
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="mt-4 rounded-[9px] border border-white/10 bg-white/[0.04] px-3 py-2 text-[11.5px] text-[#94A3B8]">
                        Public &amp; private servers · Direct messages · File sharing
                      </div>
                    </div>

                    {/* Public Student Portfolio Preview */}
                    <div className="flex flex-col justify-between rounded-[14px] border border-[#DCE3EE] bg-[#FAFBFD] p-4">
                      <div>
                        <div className="flex items-center justify-between gap-2 border-b border-[#E6EBF2] pb-3">
                          <div className="flex items-center gap-2.5">
                            <img
                              src="/landing-avatar.png"
                              alt="Sample portfolio owner"
                              className="h-9 w-9 rounded-full object-cover ring-1 ring-[#CBD5E1]"
                              draggable={false}
                            />
                            <div>
                              <div className="font-display text-[15px] font-bold text-[#0F172A]">
                                Maya Lin
                              </div>
                              <div className="text-[11.5px] text-[#475569]">
                                Sample Student Profile
                              </div>
                            </div>
                          </div>
                          <span className="inline-flex items-center gap-1 rounded-[6px] border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-1 font-mono text-[10.5px] font-medium text-[#065F46]">
                            <Check className="h-2.5 w-2.5" strokeWidth={3} />
                            /u/maya
                          </span>
                        </div>

                        <div className="mt-3.5 overflow-hidden rounded-[11px] border border-[#DCE3EE] bg-white">
                          <img
                            src="/auth-library.jpg"
                            alt="Coursework showcase project cover"
                            className="h-[104px] w-full object-cover"
                            draggable={false}
                          />
                          <div className="p-3">
                            <div className="font-display text-[14px] font-bold text-[#0F172A]">
                              Campus Study Planner
                            </div>
                            <p className="mt-0.5 text-[12px] text-[#475569]">
                              Constraint-based schedule builder imported directly from GitHub.
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="mt-3.5 flex flex-wrap items-center gap-2 text-[11.5px] font-medium text-[#334155]">
                        <span className="inline-flex items-center gap-1.5 rounded-[7px] border border-[#DCE3EE] bg-white px-2.5 py-1">
                          <GitBranch className="h-3.5 w-3.5 text-[#3B5BDB]" />
                          GitHub Import
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-[7px] border border-[#DCE3EE] bg-white px-2.5 py-1">
                          <ExternalLink className="h-3.5 w-3.5 text-[#475569]" />
                          Print PDF Export
                        </span>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </section>

      {/* ===================================================================
          SECTION 3 — STRIPE-GRADE 3D ISOMETRIC CONNECTED ARCHITECTURE
          =================================================================== */}
      <ConnectedCampus3D reducedMotion={prefersReducedMotion} />

      {/* ===================================================================
          SECTION 4 — CLOSING HORIZON CTA & MINIMAL FOOTER
          =================================================================== */}
      <section className="relative overflow-hidden bg-[#09122B] text-white">
        <HeroMeshCanvas
          reducedMotion={prefersReducedMotion}
          variant="closing"
          className="absolute inset-0 h-full w-full"
        />

        <div className="relative z-10 mx-auto max-w-[1204px] px-5 py-20 text-center sm:px-8 lg:py-28 xl:px-0">
          <h2 className="mx-auto max-w-[600px] font-display text-[34px] font-bold leading-[1.1] tracking-[-0.026em] text-[#F8FAFC] sm:text-[46px]">
            Built for focused semesters.
          </h2>
          <p className="mx-auto mt-4 max-w-[470px] text-[16.5px] leading-[1.56] text-[#C5D1EA]">
            Free for university and high-school students. Sign up with Google or email and start in
            minutes.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5 sm:gap-4">
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="group inline-flex h-[48px] min-w-[184px] items-center justify-center gap-2 rounded-[10px] bg-[#3D67EA] px-6 text-[15.5px] font-semibold text-white shadow-[0_12px_28px_rgba(6,14,42,0.48)] transition-all duration-150 hover:bg-[#325CE0] active:scale-[0.985]"
            >
              <span>Get Started Free</span>
              <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('signin')}
              className="inline-flex h-[48px] items-center justify-center rounded-[10px] border border-white/28 bg-white/[0.06] px-5 text-[15px] font-medium text-[#E8EEFA] backdrop-blur-xs transition-all duration-150 hover:border-white/55 hover:bg-white/14"
            >
              Sign In
            </button>
          </div>
        </div>

        <footer className="relative z-10 border-t border-white/12">
          <div className="mx-auto flex max-w-[1204px] flex-col items-center justify-between gap-4 px-5 py-7 text-[13.5px] text-[#B3C0DB] sm:flex-row sm:px-8 xl:px-0">
            <div className="flex items-center gap-2.5">
              <img
                src="/axiom-logo.png"
                alt=""
                aria-hidden="true"
                className="axiom-logo-on-brand h-[20px] w-auto shrink-0 select-none object-contain"
                draggable={false}
              />
              <img
                src="/akademiai-wordmark.png"
                alt="akademiai"
                className="axiom-logo-on-brand mt-[1px] h-[15.5px] w-auto shrink-0 select-none object-contain"
                draggable={false}
              />
            </div>

            <div className="flex flex-wrap items-center justify-center gap-6">
              {NAV_LINKS.map((item) => (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    jumpToModule(item.id, true);
                  }}
                  className="transition-colors hover:text-white"
                >
                  {item.label}
                </a>
              ))}
            </div>

            <div className="flex items-center gap-2 text-[13px] text-[#88D8B0]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Free for students</span>
            </div>
          </div>
        </footer>
      </section>
    </div>
  );
}
