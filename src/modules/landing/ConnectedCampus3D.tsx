import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion';
import {
  BookOpen,
  CalendarDays,
  FileText,
  FolderKanban,
  Globe,
  Layers,
  Mic,
  Palette,
  Sparkles,
  Users,
} from 'lucide-react';
import { useState } from 'react';

interface ConnectedCampus3DProps {
  reducedMotion: boolean;
}

type NodeId = 'notes' | 'calendar' | 'studio' | 'library' | 'rooms' | 'portfolio';
type FlowId = 'master' | 'collaborate' | 'publish';

const NODES: {
  id: NodeId;
  label: string;
  sub: string;
  icon: typeof FileText;
  col: number;
  row: number;
  accent: string;
}[] = [
  { id: 'notes', label: 'Notes & LaTeX', sub: 'Markdown + KaTeX', icon: FileText, col: 0, row: 0, accent: '#6366F1' },
  { id: 'library', label: 'My Library', sub: 'Split-pane PDF', icon: BookOpen, col: 1, row: 0, accent: '#38BDF8' },
  { id: 'studio', label: 'Visual Studio', sub: '3D Cards + Mindmap', icon: Layers, col: 2, row: 0, accent: '#818CF8' },
  { id: 'calendar', label: 'Hourly Calendar', sub: 'Week Grid + .ics', icon: CalendarDays, col: 0, row: 1, accent: '#34D399' },
  { id: 'rooms', label: 'Study Rooms', sub: 'Voice, Video & @ai', icon: Users, col: 1, row: 1, accent: '#60A5FA' },
  { id: 'portfolio', label: 'Portfolio', sub: '/u/handle + PDF', icon: FolderKanban, col: 2, row: 1, accent: '#10B981' },
];

const WORKFLOWS: {
  id: FlowId;
  title: string;
  summary: string;
  nodes: NodeId[];
  path: string;
  stroke: string;
}[] = [
  {
    id: 'master',
    title: 'Read, drill, remember',
    summary: 'Annotate readings in My Library, practice with 3D SM-2 flashcards in Studio, and block exam review on your Calendar.',
    nodes: ['library', 'studio', 'calendar'],
    path: 'M 250 78 C 310 78, 360 78, 412 78 C 412 162, 160 158, 92 222',
    stroke: '#38BDF8',
  },
  {
    id: 'collaborate',
    title: 'Think together live',
    summary: 'Write LaTeX lecture outlines in Notes, share a live Whiteboard in Studio, and hop on voice or video inside Study Rooms.',
    nodes: ['notes', 'studio', 'rooms'],
    path: 'M 92 78 C 190 30, 310 30, 412 78 C 390 165, 315 215, 250 222',
    stroke: '#818CF8',
  },
  {
    id: 'publish',
    title: 'Turn coursework into proof',
    summary: 'Document coursework in Notes, share project drafts in Study Rooms, and publish one clean /u/handle portfolio or PDF.',
    nodes: ['notes', 'rooms', 'portfolio'],
    path: 'M 92 78 C 130 155, 190 208, 250 222 C 312 222, 362 222, 412 222',
    stroke: '#34D399',
  },
];

const REAL_FACTS = [
  { icon: Sparkles, label: 'Free for students' },
  { icon: Palette, label: '5 Palettes · Light & Dark' },
  { icon: Globe, label: 'Multi-language UI' },
  { icon: Mic, label: 'Ctrl+Shift+G Voice AI' },
];

export function ConnectedCampus3D({ reducedMotion }: ConnectedCampus3DProps) {
  const [activeFlowId, setActiveFlowId] = useState<FlowId>('master');

  const activeFlow = WORKFLOWS.find((f) => f.id === activeFlowId) ?? WORKFLOWS[0];

  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const isoRotateZ = useSpring(useTransform(px, [-0.5, 0.5], [-21, -11]), {
    stiffness: 150,
    damping: 24,
  });
  const isoRotateX = useSpring(useTransform(py, [-0.5, 0.5], [46, 36]), {
    stiffness: 150,
    damping: 24,
  });

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reducedMotion || e.pointerType !== 'mouse') return;
    const rect = e.currentTarget.getBoundingClientRect();
    px.set((e.clientX - rect.left) / Math.max(rect.width, 1) - 0.5);
    py.set((e.clientY - rect.top) / Math.max(rect.height, 1) - 0.5);
  };

  const handleLeave = () => {
    px.set(0);
    py.set(0);
  };

  return (
    <section
      id="connected-architecture"
      className="relative overflow-hidden bg-[#09122B] text-white"
    >
      {/* Top architectural diagonal transition from daylight paper */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-14 bg-[#F4F7FB] sm:h-20"
        style={{ clipPath: 'polygon(0 0, 100% 0, 100% 10%, 0 100%)' }}
      />

      {/* Subtle architectural guide lines & calm radial zenith light */}
      <div
        aria-hidden="true"
        className="landing-architectural-grid-dark pointer-events-none absolute inset-0 opacity-70"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 68% 58% at 74% 48%, rgba(59, 91, 219, 0.24) 0%, rgba(15, 29, 68, 0.08) 54%, transparent 100%)',
        }}
      />

      <div className="relative z-10 mx-auto max-w-[1204px] px-5 pb-28 pt-28 sm:px-8 lg:pb-36 lg:pt-36 xl:px-0">
        <div className="grid items-center gap-12 lg:grid-cols-[420px_1fr] lg:gap-16">
          {/* Left: Concise Editorial Thesis & Interactive Workflow Selector */}
          <div>
            <h2 className="font-display text-[32px] font-bold leading-[1.12] tracking-[-0.025em] text-[#F8FAFC] sm:text-[40px]">
              One backbone where every tool connects.
            </h2>
            <p className="mt-4 text-[16px] leading-[1.6] text-[#B3C0DB]">
              Notes, schedules, visual recall, and classmate rooms share the same workspace — so
              nothing gets lost across five browser tabs.
            </p>

            <div className="mt-8 space-y-2.5" role="tablist" aria-label="Connected study workflows">
              {WORKFLOWS.map((flow) => {
                const selected = flow.id === activeFlowId;
                return (
                  <button
                    key={flow.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveFlowId(flow.id)}
                    className={`w-full rounded-[12px] border px-4 py-3.5 text-left transition-all duration-200 ${
                      selected
                        ? 'border-[#6366F1]/70 bg-white/[0.08] shadow-[0_12px_28px_rgba(6,12,32,0.38)]'
                        : 'border-white/10 bg-white/[0.025] hover:border-white/20 hover:bg-white/[0.05]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-display text-[15.5px] font-bold text-white">
                        {flow.title}
                      </span>
                      <span
                        className="h-2 w-2 shrink-0 rounded-full transition-opacity"
                        style={{
                          backgroundColor: flow.stroke,
                          opacity: selected ? 1 : 0.35,
                        }}
                      />
                    </div>
                    <p
                      className={`mt-1.5 text-[13.5px] leading-[1.52] transition-colors ${
                        selected ? 'text-[#D6E0F5]' : 'text-[#9AA8C7]'
                      }`}
                    >
                      {flow.summary}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: True 3D Isometric Elevated Module Deck */}
          <div
            onPointerMove={handleMove}
            onPointerLeave={handleLeave}
            className="landing-stage-3d relative flex min-h-[340px] items-center justify-center py-6 sm:min-h-[410px]"
          >
            <motion.div
              style={
                reducedMotion
                  ? { transform: 'rotateX(24deg) rotateZ(-8deg)', transformStyle: 'preserve-3d' }
                  : {
                      rotateX: isoRotateX,
                      rotateZ: isoRotateZ,
                      transformStyle: 'preserve-3d',
                    }
              }
              className="landing-preserve-3d relative w-full max-w-[520px] rounded-[22px] border border-white/15 bg-[#0F1B3D]/85 p-4 shadow-[0_38px_80px_rgba(2,6,20,0.65)] sm:p-6"
            >
              {/* Isometric Surface Coordinate Grid */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-[22px] opacity-30"
                style={{
                  backgroundImage:
                    'linear-gradient(rgba(165,180,252,0.22) 1px, transparent 1px), linear-gradient(90deg, rgba(165,180,252,0.22) 1px, transparent 1px)',
                  backgroundSize: '32px 32px',
                }}
              />

              {/* Animated Luminous Data Spline Connecting the Active Modules */}
              <svg
                aria-hidden="true"
                viewBox="0 0 504 300"
                className="pointer-events-none absolute inset-0 z-10 h-full w-full"
              >
                <path
                  d={activeFlow.path}
                  fill="none"
                  stroke={activeFlow.stroke}
                  strokeOpacity="0.28"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
                <path
                  d={activeFlow.path}
                  fill="none"
                  stroke={activeFlow.stroke}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  className="landing-dash-flow"
                />
              </svg>

              {/* 6 Real akademiai Module Tiles in 3D Z-Space */}
              <div className="landing-preserve-3d relative z-20 grid grid-cols-3 gap-x-3 gap-y-5 sm:gap-x-4 sm:gap-y-6">
                {NODES.map((node) => {
                  const Icon = node.icon;
                  const isActive = activeFlow.nodes.includes(node.id);
                  const stepOrder = activeFlow.nodes.indexOf(node.id);
                  return (
                    <motion.div
                      key={node.id}
                      animate={{
                        z: isActive ? (reducedMotion ? 0 : 28) : 0,
                        y: isActive ? (reducedMotion ? 0 : -3) : 0,
                      }}
                      transition={{ duration: reducedMotion ? 0.15 : 0.42, ease: [0.22, 1, 0.36, 1] }}
                      style={{
                        transformStyle: 'preserve-3d',
                      }}
                      className={`relative flex min-h-[112px] flex-col justify-between rounded-[14px] border p-3 transition-colors duration-200 sm:min-h-[124px] sm:p-3.5 ${
                        isActive
                          ? 'border-white/40 bg-[#172858] shadow-[0_22px_40px_rgba(3,8,24,0.68)]'
                          : 'border-white/12 bg-[#0D1734]/90 opacity-78'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="flex h-8 w-8 items-center justify-center rounded-[9px]"
                          style={{
                            backgroundColor: isActive ? `${node.accent}28` : 'rgba(255,255,255,0.06)',
                            color: isActive ? node.accent : '#94A3B8',
                          }}
                        >
                          <Icon className="h-4 w-4" strokeWidth={2} />
                        </span>
                        {isActive && (
                          <span
                            className="flex h-5 w-5 items-center justify-center rounded-full font-mono text-[10px] font-bold text-[#09122B]"
                            style={{ backgroundColor: activeFlow.stroke }}
                          >
                            {stepOrder + 1}
                          </span>
                        )}
                      </div>

                      <div className="mt-3">
                        <div className="font-display text-[12.5px] font-bold leading-tight text-white sm:text-[13.5px]">
                          {node.label}
                        </div>
                        <div className="mt-0.5 font-mono text-[10px] text-[#9BAAD0] sm:text-[10.5px]">
                          {node.sub}
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </motion.div>
          </div>
        </div>

        {/* Single-Row Factual Capabilities Strip (Zero Fake Numbers) */}
        <div className="mt-14 grid grid-cols-2 gap-3 border-t border-white/12 pt-8 sm:grid-cols-4 sm:gap-6">
          {REAL_FACTS.map((fact) => {
            const Icon = fact.icon;
            return (
              <div key={fact.label} className="flex items-center gap-2.5 text-[13.5px] text-[#CBD5E1]">
                <Icon className="h-4 w-4 shrink-0 text-[#818CF8]" strokeWidth={1.9} />
                <span className="font-medium">{fact.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom architectural diagonal transition */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-[#F4F7FB] sm:h-20"
        style={{ clipPath: 'polygon(0 90%, 100% 0, 100% 100%, 0 100%)' }}
      />
    </section>
  );
}
