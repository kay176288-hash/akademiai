import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  ChevronDown,
  ExternalLink,
  FileText,
  FlaskConical,
  FolderKanban,
  GitBranch,
  Mic,
  Palette,
  Sparkles,
  Users,
} from 'lucide-react';
import { useState } from 'react';

export interface LandingPageProps {
  onOpenAuth: (mode: 'signin' | 'signup') => void;
}

type PillarKey = 'notes' | 'calendar' | 'library' | 'portfolio';
type RailKey = PillarKey | 'rooms';

const RAIL_MODULES: { id: RailKey; label: string; icon: typeof FileText }[] = [
  { id: 'notes', label: 'Subjects & Notes', icon: FileText },
  { id: 'calendar', label: 'Calendar & Timetable', icon: CalendarDays },
  { id: 'library', label: 'Campus Library', icon: BookOpen },
  { id: 'portfolio', label: 'Student Portfolio', icon: FolderKanban },
  { id: 'rooms', label: 'Study Rooms', icon: Users },
];

const PILLARS: {
  id: PillarKey;
  title: string;
  summary: string;
}[] = [
  {
    id: 'notes',
    title: 'Subjects & Notes',
    summary:
      'Keep lecture outlines, formulas, and course tasks filed under each subject instead of scattered folders.',
  },
  {
    id: 'calendar',
    title: 'Calendar & Weekly Timetable',
    summary:
      'See repeating classes alongside assignment deadlines with automatic Google Calendar sync.',
  },
  {
    id: 'library',
    title: 'Campus Library',
    summary:
      'Store private PDFs and browse shared campus readings inside a calm split-pane reader with notes.',
  },
  {
    id: 'portfolio',
    title: 'Project Vault & Portfolio',
    summary:
      'Import repositories from GitHub, document coursework, and share one clean link at /u/your-handle.',
  },
];

const SAMPLE_COURSES = [
  {
    code: 'CHEM 204',
    shortName: 'Organic Chem',
    name: 'Organic Chemistry',
    updated: 'Updated today',
    heading: 'Lecture 14 — Reaction Mechanisms',
    bullets: [
      'SN2 proceeds via concerted backside attack with inversion of stereochemistry.',
      'Polar aprotic solvents (DMSO, acetone) accelerate bimolecular substitution.',
      'SN1 rate depends solely on substrate concentration and carbocation stability.',
    ],
    tasks: [
      { id: 't1', label: 'Complete chirality problem set #4', done: true },
      { id: 't2', label: 'Prepare recrystallization table for Lab 04', done: false },
    ],
  },
  {
    code: 'CS 210',
    shortName: 'Algorithms',
    name: 'Algorithms & Data Structures',
    updated: 'Updated yesterday',
    heading: 'Week 07 — Shortest Path Graphs',
    bullets: [
      'Dijkstra greedily relaxes minimum-distance vertices using a binary min-heap.',
      'Negative edge weights require Bellman-Ford across V − 1 relaxation passes.',
      'Topological ordering enables linear-time shortest paths on weighted DAGs.',
    ],
    tasks: [
      { id: 't3', label: 'Trace priority queue invariants on Lab 3', done: true },
      { id: 't4', label: 'Benchmark adjacency list vs matrix runtime', done: false },
    ],
  },
  {
    code: 'BIO 201',
    shortName: 'Cell Biology',
    name: 'Cell Biology',
    updated: 'Updated Tue',
    heading: 'Chapter 09 — Cellular Respiration',
    bullets: [
      'Glycolysis splits six-carbon glucose into two pyruvate molecules in the cytosol.',
      'Phosphofructokinase acts as the primary allosteric pacemaker enzyme.',
      'Proton gradient across the inner mitochondrial membrane drives ATP synthase.',
    ],
    tasks: [
      { id: 't5', label: 'Review citric acid cycle cofactor yields', done: true },
      { id: 't6', label: 'Annotate Campbell Fig. 9.15 for Friday quiz', done: false },
    ],
  },
];

const TIMETABLE_DAYS = [
  {
    day: 'Mon',
    date: '14',
    blocks: [
      { time: '09:00', title: 'Organic Chem', room: 'Hall 204', tone: 'blue' as const },
      { time: '11:00', title: 'Linear Algebra', room: 'Math 118', tone: 'green' as const },
    ],
  },
  {
    day: 'Tue',
    date: '15',
    blocks: [
      { time: '10:00', title: 'Algorithms', room: 'CS 302', tone: 'blue' as const },
      { time: '14:00', title: 'Lab Seminar', room: 'Chem 108', tone: 'amber' as const },
    ],
  },
  {
    day: 'Wed',
    date: '16',
    blocks: [
      { time: '09:00', title: 'Organic Chem', room: 'Hall 204', tone: 'blue' as const },
      { time: '11:00', title: 'Linear Algebra', room: 'Math 118', tone: 'green' as const },
      { time: '16:30', title: 'Problem Set 4 Due', room: 'Synced', tone: 'amber' as const },
    ],
  },
  {
    day: 'Thu',
    date: '17',
    blocks: [
      { time: '10:00', title: 'Algorithms', room: 'CS 302', tone: 'blue' as const },
      { time: '13:30', title: 'Cell Bio Lab', room: 'Bio 210', tone: 'green' as const },
    ],
  },
  {
    day: 'Fri',
    date: '18',
    blocks: [
      { time: '09:00', title: 'Organic Chem', room: 'Hall 204', tone: 'blue' as const },
      { time: '14:00', title: 'Midterm Review', room: 'Library B2', tone: 'amber' as const },
    ],
  },
];

const LIBRARY_READINGS = [
  {
    id: 'bio',
    label: 'Campbell Biology · Ch. 9',
    scope: 'Private Shelf',
    title: 'Oxidative Phosphorylation & Chemiosmosis',
    paragraphs: [
      'Electrons extracted from glucose during glycolysis and the citric acid cycle transfer via NADH and FADH2 into a chain of inner-membrane protein complexes.',
      'As electrons step down in free energy, complexes pump protons into the intermembrane space, storing energy as a proton-motive force that powers ATP synthase.',
    ],
    notes: [
      {
        lead: 'Core exam distinction:',
        highlight: 'substrate-level phosphorylation makes 4 ATP; oxidative phosphorylation yields ~28.',
      },
      {
        lead: 'Lab connection:',
        highlight: 'uncoupling proteins dissipate the proton gradient as heat instead of ATP.',
      },
    ],
  },
  {
    id: 'linalg',
    label: 'Linear Algebra · Ch. 4',
    scope: 'Campus Library',
    title: 'Vector Spaces, Basis & Linear Independence',
    paragraphs: [
      'A nonempty subset W of a vector space V is a subspace whenever it contains the zero vector and remains closed under both vector addition and scalar multiplication.',
      'Every finite-dimensional vector space admits a basis whose cardinality — the dimension of the space — uniquely fixes the coordinate representation of every vector.',
    ],
    notes: [
      {
        lead: 'Three-step subspace check:',
        highlight: 'verify zero vector, closure under u + v, and closure under c · u.',
      },
      {
        lead: 'Rank-nullity link:',
        highlight: 'dim(col A) + dim(null A) always equals the number of columns of A.',
      },
    ],
  },
];

const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];

const NOCTURNE_GRAIN_SVG =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.55'/%3E%3C/svg%3E\")";

export function LandingPage({ onOpenAuth }: LandingPageProps) {
  const prefersReducedMotion = useReducedMotion();
  const [heroModule, setHeroModule] = useState<RailKey>('notes');
  const [activePillar, setActivePillar] = useState<PillarKey>('notes');
  const [selectedCourseIdx, setSelectedCourseIdx] = useState(0);
  const [completedTaskIds, setCompletedTaskIds] = useState<Record<string, boolean>>({
    t1: true,
    t3: true,
    t5: true,
  });
  const [selectedReadingIdx, setSelectedReadingIdx] = useState(0);
  const [highlightedDepth, setHighlightedDepth] = useState<'rooms' | null>(null);

  const selectPillarAndJump = (pillar: PillarKey, shouldScroll = false) => {
    setHeroModule(pillar);
    setActivePillar(pillar);
    setHighlightedDepth(null);
    if (shouldScroll) {
      const target = document.getElementById('workspace-pillars');
      target?.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' });
    }
  };

  const handleRailClick = (id: RailKey) => {
    if (id === 'rooms') {
      setHeroModule('rooms');
      setHighlightedDepth('rooms');
      const depthEl = document.getElementById('campus-depth');
      depthEl?.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' });
      return;
    }
    setHeroModule(id);
    setActivePillar(id);
    setHighlightedDepth(null);
  };

  const toggleSampleTask = (taskId: string) => {
    setCompletedTaskIds((prev) => ({ ...prev, [taskId]: !prev[taskId] }));
  };

  const activeCourse = SAMPLE_COURSES[selectedCourseIdx];
  const activeReading = LIBRARY_READINGS[selectedReadingIdx];

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#F4F7FB] text-[#162033]">
      {/* ===================================================================
          FIRST VIEWPORT — NOCTURNE HORIZON
          =================================================================== */}
      <section className="relative bg-[#F4F7FB]">
        {/* Deep midnight-navy horizon field with atmospheric depth & subtle matte grain */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[500px] overflow-hidden sm:h-[530px] lg:h-[567px]"
          style={{
            background:
              'radial-gradient(ellipse 92% 78% at 50% 18%, #15254D 0%, #0E1A3B 58%, #0B1531 100%)',
          }}
        >
          <div
            className="absolute inset-0 opacity-[0.045] mix-blend-soft-light"
            style={{ backgroundImage: NOCTURNE_GRAIN_SVG }}
          />
        </div>

        {/* Top Navigation Bar */}
        <header className="relative z-10 mx-auto flex h-[74px] max-w-[1440px] items-center justify-between gap-2 px-4 sm:px-8 lg:h-[84px] lg:px-[4.65%]">
          <a
            href="#top"
            aria-label="akademiai home"
            className="flex shrink-0 items-center gap-2 whitespace-nowrap text-white focus-visible:rounded-lg sm:gap-2.5 lg:gap-3"
          >
            <img
              src="/axiom-logo.png"
              alt=""
              aria-hidden="true"
              className="axiom-logo-on-brand h-[24px] w-auto shrink-0 select-none object-contain sm:h-[26px] lg:h-[30px]"
              draggable={false}
            />
            <img
              src="/akademiai-wordmark.png"
              alt="akademiai"
              className="axiom-logo-on-brand mt-[1px] h-[16px] w-auto shrink-0 select-none object-contain sm:h-[18.5px] lg:h-[21px]"
              draggable={false}
            />
          </a>

          <nav
            aria-label="Primary sections"
            className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-[36px] md:flex lg:gap-[44px]"
          >
            {(
              [
                { label: 'Notes', id: 'notes' },
                { label: 'Calendar', id: 'calendar' },
                { label: 'Library', id: 'library' },
                { label: 'Portfolio', id: 'portfolio' },
              ] as const
            ).map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  selectPillarAndJump(item.id, true);
                }}
                className="whitespace-nowrap text-[15px] font-normal text-[#A8B2C8] transition-colors duration-150 hover:text-white lg:text-[16px]"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="flex shrink-0 items-center gap-2 sm:gap-5 lg:gap-[26px] lg:pr-[4px] lg:pt-[3px]">
            <button
              type="button"
              onClick={() => onOpenAuth('signin')}
              className="min-h-[40px] whitespace-nowrap px-1.5 text-[13.5px] font-normal text-[#A8B2C8] transition-colors duration-150 hover:text-white sm:px-2 sm:text-[14.5px] lg:text-[15.5px]"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="inline-flex h-[36px] shrink-0 items-center justify-center whitespace-nowrap rounded-[8px] border border-[#5C6A83] bg-transparent px-3 text-[13px] font-normal text-[#E5EBF5] transition-colors duration-150 hover:border-white/70 hover:bg-white/10 sm:h-[38px] sm:px-4 sm:text-[14px] lg:w-[158px] lg:px-0 lg:text-[15px]"
            >
              <span className="sm:hidden">Get Started</span>
              <span className="hidden sm:inline">Get Started Free</span>
            </button>
          </div>
        </header>

        {/* Centered Opening Thesis & Primary Actions */}
        <div
          id="top"
          className="relative z-10 mx-auto max-w-[1440px] px-5 pt-7 text-center sm:px-8 sm:pt-10 lg:pt-[50px]"
        >
          <h1 className="mx-auto max-w-[600px] font-display text-[40px] font-bold leading-[1.09] tracking-[-0.026em] text-[#F7F8FA] sm:text-[54px] lg:text-[69px]">
            Calm order for
            <br />
            every semester.
          </h1>

          <p className="mx-auto mt-3.5 max-w-[552px] text-[16.5px] font-normal leading-[1.46] text-[#B1BBD0] sm:text-[19px] lg:mt-[14px] lg:text-[21px] lg:leading-[1.42]">
            Subjects, Google-synced timetable, split-pane library,
            <br className="hidden sm:inline" /> and exportable portfolio — free for students.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-4 sm:gap-5 lg:mt-[22px]">
            <button
              id="hero-primary-cta"
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="inline-flex h-[48px] min-w-[174px] items-center justify-center rounded-[10px] bg-[#3D67EA] px-6 text-[15.5px] font-semibold text-white shadow-[0_8px_24px_rgba(10,20,56,0.42)] transition-all duration-150 hover:bg-[#325CE0] active:scale-[0.985]"
            >
              Get Started Free
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('signin')}
              className="inline-flex h-[48px] items-center justify-center rounded-[10px] px-3 text-[15.5px] font-medium text-[#C0CAE0] transition-colors duration-150 hover:text-white"
            >
              Sign In
            </button>
          </div>
        </div>

        {/* Elevated AXIOM Campus Workspace Stage Straddling the Horizon */}
        <div className="relative z-10 mx-auto mt-9 w-[92%] max-w-[1204px] sm:mt-10 lg:mt-[39px] lg:w-[87.35%]">
          <div className="flex overflow-hidden rounded-[16px] shadow-[0_22px_60px_rgba(7,14,36,0.22)] lg:min-h-[330px]">
            {/* Slim Midnight-Navy Workspace Rail (flush against navy sky, no bright outer stroke) */}
            <aside
              aria-label="Workspace preview switcher"
              className="hidden w-[56px] shrink-0 flex-col items-center rounded-l-[16px] bg-[#182744] py-4 sm:flex"
            >
              <img
                src="/axiom-logo.png"
                alt=""
                aria-hidden="true"
                className="axiom-logo-on-brand mb-6 h-[20px] w-auto max-w-[34px] select-none object-contain"
                draggable={false}
              />
              <div className="flex flex-col items-center gap-3">
                {RAIL_MODULES.map((item) => {
                  const Icon = item.icon;
                  const active = heroModule === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleRailClick(item.id)}
                      title={item.label}
                      aria-label={item.label}
                      className={`flex h-9 w-9 items-center justify-center rounded-[9px] transition-colors duration-150 ${
                        active
                          ? 'bg-white/14 text-white ring-1 ring-white/20'
                          : 'text-[#8C9AB8] hover:bg-white/8 hover:text-white'
                      }`}
                    >
                      <Icon className="h-[17px] w-[17px]" strokeWidth={1.8} />
                    </button>
                  );
                })}
              </div>
            </aside>

            {/* Daylight Workspace Area */}
            <div className="flex min-w-0 flex-1 flex-col rounded-[16px] border border-[#D8DFEA] bg-[#F5F7FA] sm:rounded-l-none sm:border-l-0">
              {/* Workspace Header Bar */}
              <div className="flex h-[52px] shrink-0 items-center justify-between border-b border-[#E5E9F0] bg-[#FFFFFF] px-4 sm:px-5">
                <div className="flex items-center gap-2.5">
                  <img
                    src="/akademiai-wordmark.png"
                    alt="akademiai"
                    className="h-[15.5px] w-auto shrink-0 select-none object-contain sm:h-[17px]"
                    draggable={false}
                  />
                  <span className="hidden rounded-[6px] bg-[#EEF2F7] px-2 py-0.5 text-[11px] font-medium text-[#526077] sm:inline-block">
                    Sample workspace
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative h-[30px] w-[30px] shrink-0">
                    <img
                      src="/landing-avatar.png"
                      alt="Sample student profile"
                      className="h-[30px] w-[30px] rounded-full object-cover ring-1 ring-[#D8DFEA]"
                      draggable={false}
                    />
                    <span
                      aria-hidden="true"
                      className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#16A34A]"
                    />
                  </div>
                  <ChevronDown className="h-3.5 w-3.5 text-[#64748B]" />
                </div>
              </div>

              {/* Mobile Compact Module Tabs (< 640px) */}
              <div className="flex items-center justify-between gap-2 border-b border-[#E5E9F0] bg-white px-3 py-2 sm:hidden">
                <div className="flex gap-1.5 overflow-x-auto">
                  {(
                    [
                      { id: 'notes', label: 'Notes' },
                      { id: 'calendar', label: 'Calendar' },
                      { id: 'library', label: 'Library' },
                      { id: 'portfolio', label: 'Portfolio' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setHeroModule(tab.id);
                        setActivePillar(tab.id);
                      }}
                      className={`shrink-0 rounded-[7px] px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
                        heroModule === tab.id
                          ? 'bg-[#0E1838] text-white'
                          : 'bg-[#F1F5F9] text-[#475569]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Four Live Academic Pillar Columns */}
              <div className="grid flex-1 grid-cols-1 gap-[14px] p-[12px] sm:grid-cols-2 lg:grid-cols-[254fr_236fr_336fr_254fr] lg:p-[14px]">
                {/* 1. Organic Chemistry — Subjects & Notes */}
                <article
                  onClick={() => {
                    setHeroModule('notes');
                    setActivePillar('notes');
                  }}
                  className={`cursor-pointer rounded-[12px] border bg-white px-[15px] py-[13px] transition-all duration-150 ${
                    heroModule === 'notes'
                      ? 'block border-[#C5D3F3] shadow-[0_4px_14px_rgba(30,58,138,0.06)]'
                      : 'hidden border-[#E4E8F0] hover:border-[#CFD8E8] sm:block'
                  }`}
                >
                  <h2 className="font-display text-[18px] font-bold leading-snug tracking-[-0.015em] text-[#111827]">
                    Organic Chemistry
                  </h2>
                  <ul className="mt-3 space-y-[10px] text-[13px] leading-[21px] text-[#1F2937]">
                    <li>
                      <div className="font-semibold text-[#111827]">
                        • &nbsp;Stereochemistry &amp; Chirality
                      </div>
                      <div className="pl-4 text-[12.5px] text-[#374151]">
                        ◦ &nbsp;Enantiomers &amp; R/S isomers
                      </div>
                    </li>
                    <li>
                      <div className="font-semibold text-[#111827]">
                        • &nbsp;SN1 vs SN2 Reaction Rates
                      </div>
                      <div className="pl-4 text-[12.5px] text-[#374151]">
                        ◦ &nbsp;Carbocation stability rates
                      </div>
                      <div className="pl-4 text-[12.5px] text-[#374151]">
                        ◦ &nbsp;Synthesis mechanisms
                      </div>
                    </li>
                    <li>
                      <div className="font-semibold text-[#111827]">
                        • &nbsp;Lab 04 Synthesis Notes
                      </div>
                      <div className="pl-4 text-[12.5px] text-[#374151]">
                        ◦ &nbsp;Lab 04 recrystallization
                      </div>
                    </li>
                  </ul>
                </article>

                {/* 2. Google Synced — Weekly Timetable */}
                <article
                  onClick={() => {
                    setHeroModule('calendar');
                    setActivePillar('calendar');
                  }}
                  className={`cursor-pointer rounded-[12px] border bg-white px-[15px] py-[13px] transition-all duration-150 ${
                    heroModule === 'calendar'
                      ? 'block border-[#C5D3F3] shadow-[0_4px_14px_rgba(30,58,138,0.06)]'
                      : 'hidden border-[#E4E8F0] hover:border-[#CFD8E8] sm:block'
                  }`}
                >
                  <h2 className="font-display text-[18px] font-bold leading-snug tracking-[-0.015em] text-[#111827]">
                    Google Synced
                  </h2>
                  <div className="mt-3 space-y-2.5 tabular-nums">
                    <div className="rounded-[9px] border border-[#C6D5F6] bg-[#E5ECFA] px-3 py-2">
                      <div className="text-[12.5px] font-semibold text-[#132245]">
                        Organic Chem
                      </div>
                      <div className="text-[11.5px] font-medium text-[#3B5284]">
                        9:00 AM
                      </div>
                    </div>
                    <div className="rounded-[9px] border border-[#BAE7CE] bg-[#DFF5E8] px-3 py-2">
                      <div className="text-[12.5px] font-semibold text-[#103324]">
                        Linear Algebra
                      </div>
                      <div className="text-[11.5px] font-medium text-[#2A684D]">
                        11:00 AM
                      </div>
                    </div>
                    <div className="rounded-[9px] border border-[#F2D9AA] bg-[#FCF0D8] px-3 py-2">
                      <div className="text-[12.5px] font-semibold text-[#3B2A0C]">
                        Lab Seminar
                      </div>
                      <div className="text-[11.5px] font-medium text-[#7A5920]">
                        2:00 PM
                      </div>
                    </div>
                  </div>
                </article>

                {/* 3. Library PDF — Split-Pane Reader */}
                <article
                  onClick={() => {
                    setHeroModule('library');
                    setActivePillar('library');
                  }}
                  className={`cursor-pointer rounded-[12px] border bg-white px-[15px] py-[13px] transition-all duration-150 ${
                    heroModule === 'library'
                      ? 'block border-[#C5D3F3] shadow-[0_4px_14px_rgba(30,58,138,0.06)]'
                      : 'hidden border-[#E4E8F0] hover:border-[#CFD8E8] sm:block'
                  }`}
                >
                  <h2 className="font-display text-[18px] font-bold leading-snug tracking-[-0.015em] text-[#111827]">
                    Library PDF
                  </h2>
                  <div className="mt-3 grid grid-cols-2 gap-2.5">
                    <div className="rounded-[8px] border border-[#E5E9F0] bg-[#FAFBFD] p-2.5 text-[7.5px] leading-[1.45] text-[#475467]">
                      <div className="text-center text-[8px] font-bold text-[#1E293B]">
                        Cellular Respiration &amp; ATP Transfer
                      </div>
                      <p className="mt-1.5">
                        Glycolysis oxidizes six-carbon glucose into two three-carbon pyruvate
                        molecules inside the cytosol, yielding a net gain of two ATP and two NADH.
                      </p>
                      <p className="mt-1.5">
                        Pyruvate then enters the mitochondrial matrix where oxidation links directly
                        into the citric acid cycle and electron transport chain.
                      </p>
                    </div>
                    <div className="rounded-[8px] border border-[#E5E9F0] bg-[#FAFBFD] p-2.5 text-[7.5px] leading-[1.45] text-[#334155]">
                      <div className="text-[8px] font-bold text-[#1E293B]">
                        Study annotations
                      </div>
                      <p className="mt-1.5">
                        Remember key checkpoint:{' '}
                        <mark className="rounded-xs bg-[#F6F1BD] px-0.5 text-[#1E293B]">
                          phosphofructokinase regulates rate-limiting flux
                        </mark>{' '}
                        across anaerobic and aerobic states.
                      </p>
                      <p className="mt-1.5">
                        Exam note:{' '}
                        <mark className="rounded-xs bg-[#F6F1BD] px-0.5 text-[#1E293B]">
                          proton motive force drives ATP synthase
                        </mark>{' '}
                        across the inner membrane.
                      </p>
                    </div>
                  </div>
                </article>

                {/* 4. Portfolio — Public Student Profile */}
                <article
                  onClick={() => {
                    setHeroModule('portfolio');
                    setActivePillar('portfolio');
                  }}
                  className={`cursor-pointer rounded-[12px] border bg-white px-[15px] py-[13px] transition-all duration-150 ${
                    heroModule === 'portfolio'
                      ? 'block border-[#C5D3F3] shadow-[0_4px_14px_rgba(30,58,138,0.06)]'
                      : 'hidden border-[#E4E8F0] hover:border-[#CFD8E8] sm:block'
                  }`}
                >
                  <h2 className="font-display text-[18px] font-bold leading-snug tracking-[-0.015em] text-[#111827]">
                    Portfolio
                  </h2>
                  <div className="mr-[4px] mt-[14px] flex h-[30px] items-center gap-[7px] rounded-[7px] border border-[#8BB6A6] bg-[#E3F8EC] px-[10px] text-[13.5px] font-normal tracking-[-0.01em] text-[#174D38]">
                    <span className="flex h-[16px] w-[16px] shrink-0 items-center justify-center rounded-full bg-[#21986C] text-white">
                      <Check className="h-2.5 w-2.5" strokeWidth={3} />
                    </span>
                    <span className="truncate">akademiai-app.web.app/u/maya</span>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2.5">
                    <div className="overflow-hidden rounded-[10px] border border-[#E4E8F0] bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
                      <div className="flex h-[68px] items-center justify-center bg-[#F1F3F7]">
                        <FlaskConical
                          className="h-8 w-8 text-[#94A3B8]"
                          strokeWidth={1.7}
                        />
                      </div>
                      <div className="px-2 py-2 text-[11.5px] font-semibold leading-[1.28] text-[#111827]">
                        <span className="block whitespace-nowrap">CHEM 204</span>
                        <span className="block whitespace-nowrap">Lab Report</span>
                      </div>
                    </div>
                    <div className="overflow-hidden rounded-[10px] border border-[#E4E8F0] bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
                      <div className="flex h-[68px] items-center justify-center bg-[#E8ECF3] p-1.5">
                        <div className="flex h-full w-full flex-col justify-between rounded-[6px] border border-[#DCE3EE] bg-white p-1.5 text-[6px] leading-tight text-[#334155]">
                          <div className="flex items-center justify-between border-b border-[#EEF2F7] pb-0.5 font-semibold text-[#0F172A]">
                            <span>Fall Week 06</span>
                            <span className="font-mono text-[#1C9968]">Sync</span>
                          </div>
                          <div className="grid grid-cols-3 gap-0.5 tabular-nums">
                            <div className="rounded-[2px] bg-[#E5ECFA] px-0.5 py-0.5 font-medium text-[#132245]">
                              Mon
                              <div className="text-[5px] opacity-80">CHEM</div>
                            </div>
                            <div className="rounded-[2px] bg-[#DFF5E8] px-0.5 py-0.5 font-medium text-[#103324]">
                              Wed
                              <div className="text-[5px] opacity-80">MATH</div>
                            </div>
                            <div className="rounded-[2px] bg-[#FCF0D8] px-0.5 py-0.5 font-medium text-[#3B2A0C]">
                              Fri
                              <div className="text-[5px] opacity-80">LAB</div>
                            </div>
                          </div>
                        </div>
                      </div>
                      <div className="px-2 py-2 text-[11.5px] font-semibold leading-[1.28] text-[#111827]">
                        <span className="block whitespace-nowrap">Campus Study</span>
                        <span className="block whitespace-nowrap">Planner</span>
                      </div>
                    </div>
                  </div>
                </article>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ===================================================================
          SECTION 2 — INTERACTIVE FOUR-PILLAR ACADEMIC WORKFLOW
          =================================================================== */}
      <section
        id="workspace-pillars"
        className="mx-auto max-w-[1204px] px-5 pb-20 pt-24 sm:px-8 lg:px-8 lg:pb-28 lg:pt-32 xl:px-0"
      >
        <span id="notes" className="sr-only" />
        <span id="calendar" className="sr-only" />
        <span id="library" className="sr-only" />
        <span id="portfolio" className="sr-only" />

        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="max-w-[640px]">
            <h2 className="font-display text-[32px] font-bold leading-[1.14] tracking-[-0.024em] text-[#0F172A] sm:text-[40px]">
              Four academic tools that stay in sync.
            </h2>
            <p className="mt-4 text-[17px] leading-[1.6] text-[#475569]">
              One clean workflow from Monday&apos;s first lecture through your finished semester
              portfolio — without switching between five disconnected apps.
            </p>
          </div>
          <span className="w-fit shrink-0 rounded-[7px] border border-[#D8DFEA] bg-white px-3 py-1 text-[12.5px] font-medium text-[#475569]">
            Interactive sample coursework
          </span>
        </div>

        <div className="mt-12 grid items-start gap-10 lg:mt-14 lg:grid-cols-[400px_1fr] lg:gap-14">
          {/* Left Interactive Pillar Index (hairline rows, WCAG AA contrast >= 6:1) */}
          <div role="tablist" aria-label="Core academic modules" className="border-t border-[#DCE3EE]">
            {PILLARS.map((pillar) => {
              const selected = activePillar === pillar.id;
              return (
                <button
                  key={pillar.id}
                  role="tab"
                  aria-selected={selected}
                  type="button"
                  onClick={() => {
                    setActivePillar(pillar.id);
                    setHeroModule(pillar.id);
                  }}
                  className="group relative flex w-full flex-col border-b border-[#DCE3EE] py-5 text-left transition-colors"
                >
                  {selected && (
                    <motion.span
                      layoutId="active-pillar-indicator"
                      transition={{ duration: prefersReducedMotion ? 0 : 0.28, ease: EASE_OUT_EXPO }}
                      className="absolute inset-x-0 -top-px h-[2px] bg-[#3D67EA]"
                    />
                  )}
                  <div className="flex items-center justify-between gap-4">
                    <span
                      className={`font-display text-[19px] font-bold tracking-[-0.015em] transition-colors ${
                        selected ? 'text-[#0F172A]' : 'text-[#334155] group-hover:text-[#0F172A]'
                      }`}
                    >
                      {pillar.title}
                    </span>
                    <ArrowRight
                      className={`h-4 w-4 shrink-0 transition-transform duration-150 ${
                        selected
                          ? 'translate-x-0 text-[#3D67EA]'
                          : '-translate-x-1 text-[#64748B] opacity-0 group-hover:translate-x-0 group-hover:opacity-100'
                      }`}
                    />
                  </div>
                  <p
                    className={`mt-2 text-[14.5px] leading-[1.58] transition-colors ${
                      selected ? 'text-[#334155]' : 'text-[#475569]'
                    }`}
                  >
                    {pillar.summary}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Right Live Interactive Workspace Stage */}
          <div className="overflow-hidden rounded-[16px] border border-[#D8DFEA] bg-white shadow-[0_16px_44px_rgba(15,23,42,0.065)]">
            <AnimatePresence mode="wait">
              {activePillar === 'notes' && (
                <motion.div
                  key="stage-notes"
                  initial={prefersReducedMotion ? false : { opacity: 0.72, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
                  transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
                  className="grid min-h-[420px] sm:grid-cols-[200px_1fr]"
                >
                  <div className="border-b border-[#E6EBF2] bg-[#F8FAFC] p-4 sm:border-b-0 sm:border-r">
                    <div className="text-[12px] font-semibold text-[#475569]">Subjects</div>
                    <div className="mt-3 flex flex-wrap gap-2 sm:flex-col sm:gap-1.5">
                      {SAMPLE_COURSES.map((course, idx) => (
                        <button
                          key={course.code}
                          type="button"
                          onClick={() => setSelectedCourseIdx(idx)}
                          className={`rounded-[9px] px-3 py-2 text-left transition-colors sm:w-full sm:py-2.5 ${
                            selectedCourseIdx === idx
                              ? 'bg-[#0E1838] text-white'
                              : 'bg-[#EEF2F7] text-[#334155] hover:bg-[#E2E8F0] sm:bg-transparent sm:hover:bg-[#EBF0F7]'
                          }`}
                        >
                          <div className="font-mono text-[11px] opacity-80">{course.code}</div>
                          <div className="mt-0.5 text-[13px] font-semibold leading-snug sm:hidden">
                            {course.shortName}
                          </div>
                          <div className="mt-0.5 hidden text-[13.5px] font-semibold leading-snug sm:block">
                            {course.name}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col justify-between p-6 sm:p-7">
                    <div>
                      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#EEF2F7] pb-4">
                        <h3 className="font-display text-[21px] font-bold tracking-[-0.02em] text-[#0F172A]">
                          {activeCourse.heading}
                        </h3>
                        <span className="font-mono text-[12px] text-[#475569]">
                          {activeCourse.code} · {activeCourse.updated}
                        </span>
                      </div>

                      <ul className="mt-5 space-y-3 text-[14.5px] leading-[1.6] text-[#334155]">
                        {activeCourse.bullets.map((line) => (
                          <li key={line} className="flex items-start gap-2.5">
                            <span
                              aria-hidden="true"
                              className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#3D67EA]"
                            />
                            <span>{line}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="mt-7 border-t border-[#EEF2F7] pt-5">
                      <div className="text-[12.5px] font-semibold text-[#475569]">
                        Linked coursework tasks
                      </div>
                      <div className="mt-2.5 space-y-2">
                        {activeCourse.tasks.map((task) => {
                          const checked = Boolean(completedTaskIds[task.id]);
                          return (
                            <button
                              key={task.id}
                              type="button"
                              onClick={() => toggleSampleTask(task.id)}
                              className="flex w-full items-center gap-3 rounded-[9px] px-2.5 py-2 text-left text-[14px] transition-colors hover:bg-[#F5F7FB]"
                            >
                              <span
                                className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border transition-colors ${
                                  checked
                                    ? 'border-[#1C9968] bg-[#1C9968] text-white'
                                    : 'border-[#CBD5E1] bg-white'
                                }`}
                              >
                                {checked && <Check className="h-3 w-3" strokeWidth={3} />}
                              </span>
                              <span
                                className={
                                  checked
                                    ? 'text-[#526077] line-through'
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

              {activePillar === 'calendar' && (
                <motion.div
                  key="stage-calendar"
                  initial={prefersReducedMotion ? false : { opacity: 0.72, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
                  transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
                  className="min-h-[420px] p-6 sm:p-7"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EEF2F7] pb-4">
                    <div>
                      <h3 className="font-display text-[20px] font-bold tracking-[-0.02em] text-[#0F172A]">
                        Weekly Timetable
                      </h3>
                      <p className="mt-0.5 text-[13.5px] text-[#475569]">
                        Recurring classes and upcoming due dates in one view
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-2 rounded-[8px] border border-[#9CD9B8] bg-[#E3F8EC] px-3 py-1.5 text-[13px] font-medium text-[#155940]">
                      <span className="h-2 w-2 rounded-full bg-[#1C9968]" />
                      Google Calendar Synced
                    </span>
                  </div>

                  <div className="mt-5 grid grid-cols-1 gap-3 tabular-nums sm:grid-cols-5">
                    {TIMETABLE_DAYS.map((col) => (
                      <div key={col.day} className="space-y-2.5">
                        <div className="flex items-baseline justify-between border-b border-[#EEF2F7] pb-2 sm:block">
                          <span className="text-[12px] font-semibold text-[#475569]">
                            {col.day}
                          </span>
                          <span className="ml-1.5 font-display text-[17px] font-bold text-[#0F172A]">
                            {col.date}
                          </span>
                        </div>
                        <div className="space-y-2">
                          {col.blocks.map((slot) => (
                            <div
                              key={`${col.day}-${slot.time}`}
                              className={`rounded-[9px] border px-2.5 py-2 ${
                                slot.tone === 'blue'
                                  ? 'border-[#C6D5F6] bg-[#E5ECFA] text-[#132245]'
                                  : slot.tone === 'green'
                                    ? 'border-[#BAE7CE] bg-[#DFF5E8] text-[#103324]'
                                    : 'border-[#F2D9AA] bg-[#FCF0D8] text-[#3B2A0C]'
                              }`}
                            >
                              <div className="font-mono text-[11px] opacity-80">{slot.time}</div>
                              <div className="mt-0.5 text-[12.5px] font-semibold leading-snug">
                                {slot.title}
                              </div>
                              <div className="mt-0.5 text-[11px] opacity-80">{slot.room}</div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}

              {activePillar === 'library' && (
                <motion.div
                  key="stage-library"
                  initial={prefersReducedMotion ? false : { opacity: 0.72, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
                  transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
                  className="min-h-[420px] p-6 sm:p-7"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EEF2F7] pb-4">
                    <div className="flex flex-wrap gap-2">
                      {LIBRARY_READINGS.map((doc, idx) => (
                        <button
                          key={doc.id}
                          type="button"
                          onClick={() => setSelectedReadingIdx(idx)}
                          className={`rounded-[8px] px-3 py-1.5 text-[13.5px] font-medium transition-colors ${
                            selectedReadingIdx === idx
                              ? 'bg-[#0E1838] text-white'
                              : 'bg-[#F1F5F9] text-[#334155] hover:bg-[#E2E8F0]'
                          }`}
                        >
                          {doc.label}
                        </button>
                      ))}
                    </div>
                    <span className="font-mono text-[12px] text-[#475569]">
                      {activeReading.scope} · Split-Pane Reader
                    </span>
                  </div>

                  <div className="mt-5 grid gap-5 sm:grid-cols-2">
                    <div className="rounded-[12px] border border-[#E5E9F0] bg-[#FAFBFD] p-5">
                      <h3 className="font-display text-[16px] font-bold leading-snug text-[#0F172A]">
                        {activeReading.title}
                      </h3>
                      <div className="mt-3 space-y-3 text-[13.5px] leading-[1.65] text-[#475569]">
                        {activeReading.paragraphs.map((p) => (
                          <p key={p}>{p}</p>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-[12px] border border-[#E5E9F0] bg-[#FFFFFF] p-5">
                      <div className="font-display text-[15px] font-bold text-[#0F172A]">
                        Study annotations
                      </div>
                      <div className="mt-3.5 space-y-4 text-[13.5px] leading-[1.6] text-[#334155]">
                        {activeReading.notes.map((n) => (
                          <p key={n.lead}>
                            <span className="font-semibold text-[#0F172A]">{n.lead}</span>{' '}
                            <mark className="rounded-xs bg-[#F6F1BD] px-1 py-0.5 text-[#0F172A]">
                              {n.highlight}
                            </mark>
                          </p>
                        ))}
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}

              {activePillar === 'portfolio' && (
                <motion.div
                  key="stage-portfolio"
                  initial={prefersReducedMotion ? false : { opacity: 0.72, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
                  transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
                  className="min-h-[420px] p-6 sm:p-7"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EEF2F7] pb-5">
                    <div className="flex items-center gap-3.5">
                      <img
                        src="/landing-avatar.png"
                        alt="Sample student profile"
                        className="h-11 w-11 rounded-full object-cover ring-1 ring-[#D8DFEA]"
                        draggable={false}
                      />
                      <div>
                        <h3 className="font-display text-[19px] font-bold text-[#0F172A]">
                          Maya Lin
                        </h3>
                        <p className="text-[13.5px] text-[#475569]">
                          B.S. Biochemistry &amp; Computer Science · Sample Profile
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 rounded-[8px] border border-[#8BB6A6] bg-[#E3F8EC] px-3 py-1.5 text-[13px] font-medium text-[#174D38]">
                      <Check className="h-3.5 w-3.5 text-[#1C9968]" strokeWidth={2.6} />
                      <span className="font-mono text-[12.5px]">akademiai-app.web.app/u/maya</span>
                    </div>
                  </div>

                  <div className="mt-5 divide-y divide-[#EEF2F7]">
                    {[
                      {
                        title: 'CHEM 204 — Aspirin Recrystallization Synthesis Report',
                        detail: 'Lab report, NMR peak analysis, and purity yield notes',
                        tag: 'PDF Export Ready',
                      },
                      {
                        title: 'Campus Study Planner — Constraint-Based Schedule Optimizer',
                        detail: 'TypeScript web tool built from weekly timetable exports',
                        tag: 'Imported from GitHub',
                      },
                      {
                        title: 'BIO 201 — Cellular Respiration Pathway Atlas',
                        detail: 'Visual summary linked directly from semester notes & Studio',
                        tag: 'Public Link',
                      },
                    ].map((proj) => (
                      <div
                        key={proj.title}
                        className="flex flex-col justify-between gap-2 py-4 first:pt-1 last:pb-0 sm:flex-row sm:items-center"
                      >
                        <div>
                          <div className="font-display text-[15.5px] font-bold text-[#0F172A]">
                            {proj.title}
                          </div>
                          <div className="mt-0.5 text-[13.5px] text-[#475569]">{proj.detail}</div>
                        </div>
                        <span className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-[7px] border border-[#DCE3EE] bg-[#F8FAFC] px-2.5 py-1 text-[12px] font-medium text-[#334155]">
                          {proj.tag === 'Imported from GitHub' ? (
                            <GitBranch className="h-3.5 w-3.5 text-[#3D67EA]" />
                          ) : (
                            <ExternalLink className="h-3.5 w-3.5 text-[#475569]" />
                          )}
                          {proj.tag}
                        </span>
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </section>

      {/* ===================================================================
          SECTION 3 — QUIET DEPTH BAND (STUDIO, ROOMS & VOICE CO-PILOT)
          =================================================================== */}
      <section
        id="campus-depth"
        className="border-y border-[#E2E8F0] bg-white py-20 lg:py-24"
      >
        <div className="mx-auto max-w-[1204px] px-5 sm:px-8 lg:px-8 xl:px-0">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <h2 className="max-w-[520px] font-display text-[28px] font-bold leading-[1.18] tracking-[-0.022em] text-[#0F172A] sm:text-[34px]">
              Built-in room to think visually and study with classmates.
            </h2>
            <p className="max-w-[380px] text-[15.5px] leading-[1.58] text-[#475569]">
              Right beside your core notes and calendar whenever a harder exam or group project
              calls for them.
            </p>
          </div>

          <div className="mt-12 grid gap-10 md:grid-cols-3 md:gap-12">
            {[
              {
                key: 'studio' as const,
                icon: Palette,
                title: 'Visual Studio',
                description:
                  'Sketch concepts on an infinite dot-grid whiteboard, map chapters into mindmaps, and drill active-recall flashcards with friends in real time.',
              },
              {
                key: 'rooms' as const,
                icon: Users,
                title: 'Study Rooms',
                description:
                  'Join discoverable subject rooms or invite classmates to private servers with custom channels, voice study lounges, and direct messages.',
              },
              {
                key: 'voice' as const,
                icon: Mic,
                title: 'Voice AI Co-Pilot',
                description:
                  'Hold Ctrl+Shift+G anywhere in your workspace to speak naturally — draft notes, add calendar events, or break down tough topics hands-free.',
              },
            ].map((item) => {
              const Icon = item.icon;
              const isHighlighted = item.key === 'rooms' && highlightedDepth === 'rooms';
              return (
                <div
                  key={item.title}
                  className={`border-t pt-6 transition-colors ${
                    isHighlighted ? 'border-t-2 border-[#3D67EA]' : 'border-[#DCE3EE]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 text-[#0F172A]">
                    <Icon className="h-[19px] w-[19px] text-[#3D67EA]" strokeWidth={1.9} />
                    <h3 className="font-display text-[18px] font-bold tracking-[-0.015em]">
                      {item.title}
                    </h3>
                  </div>
                  <p className="mt-3 text-[15px] leading-[1.62] text-[#475569]">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ===================================================================
          SECTION 4 — CLOSING NOCTURNE HORIZON & FOOTER
          =================================================================== */}
      <section
        className="relative overflow-hidden text-white"
        style={{
          background:
            'radial-gradient(ellipse 90% 80% at 50% 25%, #15254D 0%, #0E1A3B 60%, #0B1430 100%)',
        }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.04] mix-blend-soft-light"
          style={{ backgroundImage: NOCTURNE_GRAIN_SVG }}
        />

        <div className="relative z-10 mx-auto max-w-[1204px] px-5 py-20 text-center sm:px-8 lg:px-8 lg:py-28 xl:px-0">
          <h2 className="mx-auto max-w-[640px] font-display text-[34px] font-bold leading-[1.12] tracking-[-0.025em] text-[#F7F8FA] sm:text-[46px]">
            Start your semester in one quiet place.
          </h2>
          <p className="mx-auto mt-4 max-w-[490px] text-[17px] leading-[1.55] text-[#B1BBD0]">
            Free for university and high-school students. Sign up with Google or email and organize
            your classes in minutes.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="inline-flex h-[48px] min-w-[184px] items-center justify-center gap-2 rounded-[10px] bg-[#3D67EA] px-6 text-[15.5px] font-semibold text-white shadow-[0_8px_24px_rgba(6,14,42,0.45)] transition-all duration-150 hover:bg-[#325CE0] active:scale-[0.985]"
            >
              <span>Get Started Free</span>
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('signin')}
              className="inline-flex h-[48px] items-center justify-center rounded-[10px] border border-[#5C6A83] px-5 text-[15px] font-medium text-[#E5EBF5] transition-colors duration-150 hover:border-white/70 hover:bg-white/10"
            >
              Sign In
            </button>
          </div>
        </div>

        <footer className="relative z-10 border-t border-white/10">
          <div className="mx-auto flex max-w-[1204px] flex-col items-center justify-between gap-4 px-5 py-7 text-[13.5px] text-[#A2B0CC] sm:flex-row sm:px-8 lg:px-8 xl:px-0">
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
              {(
                [
                  { label: 'Notes', id: 'notes' },
                  { label: 'Calendar', id: 'calendar' },
                  { label: 'Library', id: 'library' },
                  { label: 'Portfolio', id: 'portfolio' },
                ] as const
              ).map((item) => (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    selectPillarAndJump(item.id, true);
                  }}
                  className="transition-colors hover:text-white"
                >
                  {item.label}
                </a>
              ))}
            </div>

            <div className="flex items-center gap-3 text-[13px] text-[#A2B0CC]">
              <span className="inline-flex items-center gap-1.5 text-[#88D8B0]">
                <Sparkles className="h-3.5 w-3.5" />
                Free for students
              </span>
            </div>
          </div>
        </footer>
      </section>
    </div>
  );
}
