import { motion, useMotionValue, useScroll, useSpring, useTransform } from 'framer-motion';
import {
  BookOpen,
  CalendarDays,
  Check,
  FileText,
  FolderKanban,
  Layers,
  Mic,
  RotateCw,
  Search,
  Sparkles,
  Users,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { MathFormula } from './MathInline';

export type LandingModuleId = 'notes' | 'calendar' | 'studio' | 'rooms';

interface HeroStage3DProps {
  activeModule: LandingModuleId;
  onSelectModule: (id: LandingModuleId) => void;
  reducedMotion: boolean;
}

const RAIL_ITEMS: { id: LandingModuleId; label: string; icon: typeof FileText }[] = [
  { id: 'notes', label: 'Subjects & Notes', icon: FileText },
  { id: 'calendar', label: 'Calendar & Timetable', icon: CalendarDays },
  { id: 'studio', label: 'Visual Studio & 3D Flashcards', icon: Layers },
  { id: 'rooms', label: 'Study Rooms & Portfolio', icon: Users },
];

const HERO_TIMETABLE = [
  { time: '09:00', title: 'Organic Chem', room: 'Hall 204', top: '8%', height: '27%', tone: 'cobalt' as const },
  { time: '11:00', title: 'Linear Algebra', room: 'Math 118', top: '40%', height: '25%', tone: 'emerald' as const },
  { time: '13:30', title: 'Lab Seminar', room: 'Chem 108', top: '71%', height: '23%', tone: 'amber' as const },
];

const SRS_INTERVALS = [
  { label: 'Again', span: '1m', tone: 'text-[#B91C1C] bg-[#FEF2F2] border-[#FECACA] hover:bg-[#FEE2E2]' },
  { label: 'Hard', span: '10m', tone: 'text-[#92400E] bg-[#FFFBEB] border-[#FDE68A] hover:bg-[#FEF3C7]' },
  { label: 'Good', span: '1d', tone: 'text-[#1E40AF] bg-[#EFF6FF] border-[#BFDBFE] hover:bg-[#DBEAFE]' },
  { label: 'Easy', span: '4d', tone: 'text-[#065F46] bg-[#ECFDF5] border-[#A7F3D0] hover:bg-[#D1FAE5]' },
];

export function HeroStage3D({ activeModule, onSelectModule, reducedMotion }: HeroStage3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [cardFlipped, setCardFlipped] = useState(false);
  const [ratedSpan, setRatedSpan] = useState<string | null>(null);
  const [heroTaskDone, setHeroTaskDone] = useState(false);

  // Pointer-driven subtle 3D tilt (Stripe-style physical desk parallax)
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const smoothRotateY = useSpring(useTransform(pointerX, [-0.5, 0.5], [-4.5, 4.5]), {
    stiffness: 170,
    damping: 26,
    mass: 0.6,
  });
  const smoothRotateX = useSpring(useTransform(pointerY, [-0.5, 0.5], [4.2, -3.5]), {
    stiffness: 170,
    damping: 26,
    mass: 0.6,
  });

  // Scroll-linked subtle 3D elevation unwind as the visitor scrolls past the horizon
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start end', 'end start'],
  });
  const scrollTiltX = useTransform(scrollYProgress, [0.15, 0.55, 0.9], [4, 0, -2.5]);
  const combinedRotateX = useTransform([smoothRotateX, scrollTiltX], ([p, s]: number[]) =>
    reducedMotion ? 0 : p + s * 0.45
  );

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reducedMotion || e.pointerType !== 'mouse') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / Math.max(rect.width, 1) - 0.5;
    const ny = (e.clientY - rect.top) / Math.max(rect.height, 1) - 0.5;
    pointerX.set(nx);
    pointerY.set(ny);
  };

  const handlePointerLeave = () => {
    pointerX.set(0);
    pointerY.set(0);
  };

  const handleRateFlashcard = (e: React.MouseEvent, span: string) => {
    e.stopPropagation();
    setRatedSpan(span);
    window.setTimeout(() => {
      setCardFlipped(false);
    }, 320);
  };

  return (
    <div
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className="landing-stage-3d relative mx-auto w-full max-w-[1180px] select-none"
    >
      <motion.div
        style={
          reducedMotion
            ? undefined
            : {
                rotateX: combinedRotateX,
                rotateY: smoothRotateY,
                transformStyle: 'preserve-3d',
              }
        }
        className="landing-preserve-3d relative"
      >
        {/* Floating 3D Foreground Pill: Live Study Room Voice Lounge (floats cleanly above workspace chrome on lg+) */}
        <motion.div
          animate={reducedMotion ? undefined : { y: [0, -4, 0] }}
          transition={{ duration: 4.6, repeat: Infinity, ease: 'easeInOut' }}
          style={{ transform: 'translateZ(56px)' }}
          className="relative z-30 mb-3 ml-auto hidden w-fit items-center gap-3 rounded-[13px] border border-white/25 bg-[#0F1B3D]/92 px-3.5 py-2 text-white shadow-[0_18px_40px_rgba(6,13,34,0.38)] backdrop-blur-md lg:absolute lg:-top-[62px] lg:right-3 lg:mb-0 lg:flex"
        >
          <div className="relative h-8 w-8 shrink-0">
            <img
              src="/landing-avatar.png"
              alt="Study room participant"
              className="h-8 w-8 rounded-full object-cover ring-2 ring-[#34D399]"
              draggable={false}
            />
            <span
              aria-hidden="true"
              className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#0F1B3D] bg-[#10B981]"
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] font-semibold text-white">#calc-201</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#EF4444]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[#FCA5A5]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#F87171]" />
                REC
              </span>
            </div>
            <div className="text-[11px] text-[#B7C4E0]">Voice study call · @ai ready</div>
          </div>
          <div aria-hidden="true" className="ml-1 flex h-4 items-end gap-[2.5px]">
            {[0.45, 0.95, 0.65, 1, 0.55].map((h, i) => (
              <span
                key={i}
                className="landing-eq-bar w-[2.5px] rounded-full bg-[#34D399]"
                style={{
                  height: `${Math.round(h * 14)}px`,
                  animationDelay: `${i * 0.14}s`,
                }}
              />
            ))}
          </div>
        </motion.div>

        {/* Base 3D Plane: Real akademiai Workspace Window */}
        <div
          style={{ transform: 'translateZ(0px)' }}
          className="flex overflow-hidden rounded-[18px] border border-white/25 bg-[#F4F7FB] shadow-[0_32px_80px_rgba(7,14,36,0.34),0_6px_20px_rgba(15,23,42,0.12)]"
        >
          {/* Midnight Indigo Sidebar Rail (exact workspace chrome) */}
          <aside
            aria-label="Preview workspace modules"
            className="hidden w-[60px] shrink-0 flex-col items-center justify-between bg-gradient-to-b from-[#1F3264] to-[#14224A] py-4 sm:flex"
          >
            <div className="flex flex-col items-center gap-5">
              <div className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-white/12 ring-1 ring-white/20">
                <img
                  src="/axiom-logo.png"
                  alt=""
                  aria-hidden="true"
                  className="axiom-logo-on-brand h-[19px] w-auto object-contain"
                  draggable={false}
                />
              </div>

              <div className="flex flex-col items-center gap-2">
                {RAIL_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = activeModule === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectModule(item.id)}
                      title={item.label}
                      aria-label={item.label}
                      className={`flex h-9 w-9 items-center justify-center rounded-[10px] transition-all duration-150 ${
                        active
                          ? 'bg-white/18 text-white ring-1 ring-white/25 shadow-xs'
                          : 'text-[#9BAAD0] hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <Icon className="h-[17px] w-[17px]" strokeWidth={1.85} />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col items-center gap-2 text-[#A5B4FC]">
              <button
                type="button"
                onClick={() => onSelectModule('studio')}
                title="AI Co-Pilot (Ctrl+Shift+G)"
                aria-label="AI Co-Pilot"
                className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-white/12 ring-1 ring-white/18 transition-colors hover:bg-white/20"
              >
                <Sparkles className="h-4 w-4" />
              </button>
            </div>
          </aside>

          {/* Daylight Paper Workspace Interior */}
          <div className="flex min-w-0 flex-1 flex-col bg-[#F4F7FB]">
            {/* Workspace Top Bar */}
            <div className="flex h-[52px] items-center justify-between gap-3 border-b border-[#E2E8F0] bg-white px-4 sm:px-5">
              <div className="flex min-w-0 items-center gap-3">
                <img
                  src="/akademiai-wordmark.png"
                  alt="akademiai"
                  className="h-[16px] w-auto shrink-0 object-contain"
                  draggable={false}
                />
                <div className="hidden items-center gap-2 rounded-[9px] border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[12px] text-[#64748B] md:flex">
                  <Search className="h-3.5 w-3.5" />
                  <span>Search notes, calendar, studio...</span>
                  <kbd className="ml-2 rounded-[4px] border border-[#DCE3EE] bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#475569]">
                    ⌘K
                  </kbd>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2.5">
                <span className="hidden items-center gap-1.5 rounded-[7px] border border-[#C7D2FE] bg-[#EEF2FF] px-2.5 py-1 font-mono text-[11px] font-medium text-[#3730A3] sm:inline-flex">
                  <Mic className="h-3 w-3" />
                  Ctrl+Shift+G
                </span>
                <img
                  src="/landing-avatar.png"
                  alt="Student workspace profile"
                  className="h-7 w-7 rounded-full object-cover ring-1 ring-[#CBD5E1]"
                  draggable={false}
                />
              </div>
            </div>

            {/* Workspace Live Body: Notes + KaTeX | Hourly Timetable | Library & Portfolio */}
            <div className="grid grid-cols-1 gap-3.5 p-3.5 sm:p-4 lg:grid-cols-[1.22fr_0.92fr_0.98fr] lg:gap-4 lg:p-5">
              {/* Column 1: Notes & KaTeX Math */}
              <div
                onClick={() => onSelectModule('notes')}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectModule('notes');
                  }
                }}
                className="flex cursor-pointer flex-col justify-between rounded-[14px] border border-[#DCE3EE] bg-white p-4 text-left shadow-[0_2px_10px_rgba(15,23,42,0.035)] transition-all duration-150 hover:border-[#93B0F8]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold text-[#3B5BDB]">
                      MATH 204 · Lecture 12
                    </span>
                    <span className="rounded-[5px] bg-[#EEF2FF] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#3730A3]">
                      LaTeX
                    </span>
                  </div>
                  <h3 className="mt-1.5 font-display text-[16.5px] font-bold tracking-[-0.015em] text-[#0F172A]">
                    Gaussian Integrals &amp; Polar Coordinates
                  </h3>
                  <p className="mt-1.5 text-[12.5px] leading-[1.52] text-[#475569]">
                    Square the improper integral and transform <MathFormula tex="dx\,dy = r\,dr\,d\theta" /> to evaluate in closed form:
                  </p>

                  <div className="mt-3">
                    <MathFormula
                      display
                      tex="\int_{-\infty}^{\infty} e^{-x^2}\,dx = \sqrt{\pi}"
                      className="text-[13px]"
                    />
                  </div>
                </div>

                <div className="mt-3.5 border-t border-[#EEF2F7] pt-3">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setHeroTaskDone((v) => !v);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-[8px] px-1.5 py-1 text-left transition-colors hover:bg-[#F8FAFC]"
                  >
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border transition-colors ${
                        heroTaskDone
                          ? 'border-[#0F9F6E] bg-[#0F9F6E] text-white'
                          : 'border-[#CBD5E1] bg-white'
                      }`}
                    >
                      {heroTaskDone && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
                    </span>
                    <span
                      className={`text-[12.5px] ${
                        heroTaskDone ? 'text-[#64748B] line-through' : 'font-medium text-[#1E293B]'
                      }`}
                    >
                      Verify Jacobian determinant for Problem Set 5
                    </span>
                  </button>
                </div>
              </div>

              {/* Column 2: Hourly Calendar Grid (matching upgraded 07:00-22:00 timetable) */}
              <div
                onClick={() => onSelectModule('calendar')}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectModule('calendar');
                  }
                }}
                className="flex cursor-pointer flex-col rounded-[14px] border border-[#DCE3EE] bg-white p-4 text-left shadow-[0_2px_10px_rgba(15,23,42,0.035)] transition-all duration-150 hover:border-[#93B0F8]"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-[15px] font-bold text-[#0F172A]">
                    Hourly Week Grid
                  </h3>
                  <span className="font-mono text-[10.5px] font-medium text-[#0F9F6E]">
                    .ics ready
                  </span>
                </div>

                <div className="relative mt-3 h-[196px] rounded-[10px] border border-[#EEF2F7] bg-[#FAFBFD] px-2 py-2 tabular-nums">
                  {['09:00', '11:00', '13:00', '15:00'].map((hr, idx) => (
                    <div
                      key={hr}
                      style={{ top: `${idx * 26 + 8}%` }}
                      className="pointer-events-none absolute inset-x-2 flex items-center gap-2"
                    >
                      <span className="w-9 font-mono text-[10px] text-[#94A3B8]">{hr}</span>
                      <div className="h-px flex-1 bg-[#E6ECF5]" />
                    </div>
                  ))}

                  {/* Live current-time red hairline */}
                  <div
                    aria-hidden="true"
                    style={{ top: '37%' }}
                    className="pointer-events-none absolute inset-x-2 z-10 flex items-center"
                  >
                    <span className="ml-9 h-2 w-2 rounded-full bg-[#E0485A]" />
                    <div className="h-[1.5px] flex-1 bg-[#E0485A]" />
                  </div>

                  {HERO_TIMETABLE.map((block) => (
                    <div
                      key={block.title}
                      style={{ top: block.top, height: block.height }}
                      className={`absolute left-[50px] right-2 flex flex-col justify-center rounded-[8px] border px-2.5 ${
                        block.tone === 'cobalt'
                          ? 'border-[#C6D5F6] bg-[#E8EFFD] text-[#132245]'
                          : block.tone === 'emerald'
                            ? 'border-[#B4E7CC] bg-[#E3F7EC] text-[#0E3625]'
                            : 'border-[#F3D7A0] bg-[#FDF1D7] text-[#3F2C0A]'
                      }`}
                    >
                      <div className="truncate text-[12px] font-semibold leading-tight">
                        {block.title}
                      </div>
                      <div className="truncate font-mono text-[10px] opacity-80">
                        {block.time} · {block.room}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Column 3: Split Library & Portfolio Preview + Space for Floating 3D Flashcard */}
              <div className="flex flex-col gap-3">
                {/* Compact Portfolio & Library Summary */}
                <div
                  onClick={() => onSelectModule('rooms')}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectModule('rooms');
                    }
                  }}
                  className="cursor-pointer rounded-[14px] border border-[#DCE3EE] bg-white p-3.5 text-left shadow-[0_2px_10px_rgba(15,23,42,0.035)] transition-all duration-150 hover:border-[#93B0F8]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-[#0F172A]">
                      <FolderKanban className="h-4 w-4 text-[#3B5BDB]" />
                      <span className="font-display text-[14px] font-bold">Public Portfolio</span>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-[6px] border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 font-mono text-[10.5px] font-medium text-[#065F46]">
                      <Check className="h-2.5 w-2.5" strokeWidth={3} />
                      /u/maya
                    </span>
                  </div>
                  <div className="mt-2.5 flex items-center gap-2.5 rounded-[10px] border border-[#EEF2F7] bg-[#F8FAFC] p-2">
                    <img
                      src="/auth-library.jpg"
                      alt="Campus study archive preview"
                      className="h-11 w-14 shrink-0 rounded-[7px] object-cover ring-1 ring-[#DCE3EE]"
                      draggable={false}
                    />
                    <div className="min-w-0">
                      <div className="truncate text-[12.5px] font-semibold text-[#0F172A]">
                        CHEM 204 Synthesis Atlas
                      </div>
                      <div className="truncate text-[11px] text-[#475569]">
                        GitHub linked · PDF export ready
                      </div>
                    </div>
                  </div>
                </div>

                {/* Live Interactive 3D Flippable SM-2 Flashcard (Elevated in Z-Space!) */}
                <div
                  style={{ transform: 'translateZ(36px)' }}
                  className="card-3d-scene relative flex-1"
                >
                  <div
                    role="button"
                    tabIndex={0}
                    aria-label="Flip interactive 3D flashcard"
                    onClick={() => {
                      setRatedSpan(null);
                      setCardFlipped((f) => !f);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setRatedSpan(null);
                        setCardFlipped((f) => !f);
                      }
                    }}
                    className={`card-3d-inner min-h-[126px] w-full cursor-pointer ${
                      cardFlipped ? 'is-flipped' : ''
                    }`}
                  >
                    {/* Front Face */}
                    <div className="card-3d-face absolute inset-0 flex flex-col justify-between rounded-[14px] border border-[#C7D4FA] bg-gradient-to-br from-[#FFFFFF] to-[#F4F7FF] p-3.5 text-left shadow-[0_14px_30px_rgba(30,58,138,0.12)]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-semibold text-[#3B5BDB]">
                          <BookOpen className="h-3.5 w-3.5" />
                          3D Flashcard · SM-2
                        </span>
                        <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[#475569]">
                          <RotateCw className="h-3 w-3" />
                          Click to flip
                        </span>
                      </div>
                      <div className="my-1.5 text-[13.5px] font-semibold leading-snug text-[#0F172A]">
                        What is the rate law for an <MathFormula tex="\text{S}_{\text{N}}2" /> reaction?
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-[#475569]">
                        <span>Organic Chemistry</span>
                        {ratedSpan ? (
                          <span className="font-mono font-semibold text-[#0F9F6E]">
                            Next review: {ratedSpan}
                          </span>
                        ) : (
                          <span className="font-mono text-[#3B5BDB]">Tap card ↻</span>
                        )}
                      </div>
                    </div>

                    {/* Back Face */}
                    <div className="card-3d-back absolute inset-0 flex flex-col justify-between rounded-[14px] border border-[#A5B4FC] bg-[#0F1B3D] p-3.5 text-left text-white shadow-[0_18px_36px_rgba(7,14,36,0.28)]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10.5px] font-semibold text-[#A5B4FC]">
                          Answer
                        </span>
                        <span className="text-[10.5px] text-[#CBD5E1]">Bimolecular · 1 step</span>
                      </div>
                      <div className="landing-katex-dark my-1 text-center text-[13px]">
                        <MathFormula tex="r = k\,[\text{RX}][\text{Nu}^-]" />
                      </div>
                      <div className="grid grid-cols-4 gap-1">
                        {SRS_INTERVALS.map((btn) => (
                          <button
                            key={btn.label}
                            type="button"
                            onClick={(e) => handleRateFlashcard(e, btn.span)}
                            className={`rounded-[6px] border px-1 py-1 text-center text-[10px] font-semibold leading-tight transition-colors ${btn.tone}`}
                          >
                            <div>{btn.label}</div>
                            <div className="font-mono text-[9px] opacity-80">{btn.span}</div>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
