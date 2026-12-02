import {
  ArrowUpRight,
  Eraser,
  GripHorizontal,
  Hand,
  Highlighter,
  Layers,
  MousePointer2,
  Pencil,
  RotateCcw,
  RotateCw,
  Sparkles,
  Square,
  StickyNote,
  Trash2,
  Type,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { MarkdownView } from '../../components/MarkdownView';
import type {
  FlashcardMastery,
  StudioFlashcard,
  WhiteboardCardColor,
  WhiteboardItem,
  WhiteboardStroke,
} from '../../types';

type DrawTool =
  | 'select'
  | 'pan'
  | 'pen'
  | 'highlighter'
  | 'rect'
  | 'arrow'
  | 'text'
  | 'sticky'
  | 'eraser';

interface WhiteboardCanvasProps {
  strokes: WhiteboardStroke[];
  items: WhiteboardItem[];
  flashcards: StudioFlashcard[];
  studioTitle: string;
  onChange: (next: { strokes: WhiteboardStroke[]; items: WhiteboardItem[] }) => void;
  onRateFlashcard: (cardId: string, mastery: FlashcardMastery, intervalLabel: string) => void;
  onOpenFlashcardsMode: () => void;
}

const PEN_COLORS = [
  { id: 'ink', hex: '#1E293B', label: 'Ink' },
  { id: 'cobalt', hex: '#3B5BDB', label: 'Blue' },
  { id: 'crimson', hex: '#E0485A', label: 'Red' },
  { id: 'emerald', hex: '#0F9F6E', label: 'Green' },
  { id: 'amber', hex: '#D98A0E', label: 'Amber' },
  { id: 'violet', hex: '#7048E8', label: 'Violet' },
];

const STICKY_THEMES: Record<
  WhiteboardCardColor,
  { bg: string; border: string; text: string; swatch: string }
> = {
  yellow: {
    bg: 'bg-[#FEF08A] dark:bg-[#4A3D12]',
    border: 'border-[#EAB308]/60 dark:border-[#A1811A]',
    text: 'text-[#2E2405] dark:text-[#FEF9C3] placeholder:text-[#715B12]/65 dark:placeholder:text-[#FEF08A]/50',
    swatch: '#FACC15',
  },
  rose: {
    bg: 'bg-[#FECDD3] dark:bg-[#4C1A24]',
    border: 'border-[#FB7185]/60 dark:border-[#9F2E46]',
    text: 'text-[#3F0D18] dark:text-[#FFE4E6] placeholder:text-[#881337]/60 dark:placeholder:text-[#FECDD3]/50',
    swatch: '#FB7185',
  },
  mint: {
    bg: 'bg-[#BBF7D0] dark:bg-[#134229]',
    border: 'border-[#4ADE80]/60 dark:border-[#247A4C]',
    text: 'text-[#0B331C] dark:text-[#DCFCE7] placeholder:text-[#166534]/60 dark:placeholder:text-[#BBF7D0]/50',
    swatch: '#4ADE80',
  },
  sky: {
    bg: 'bg-[#BAE6FD] dark:bg-[#123652]',
    border: 'border-[#38BDF8]/60 dark:border-[#24699C]',
    text: 'text-[#0B2A42] dark:text-[#E0F2FE] placeholder:text-[#075985]/60 dark:placeholder:text-[#BAE6FD]/50',
    swatch: '#38BDF8',
  },
  violet: {
    bg: 'bg-[#E9D5FF] dark:bg-[#321B54]',
    border: 'border-[#C084FC]/60 dark:border-[#6D38B8]',
    text: 'text-[#2B104A] dark:text-[#F3E8FF] placeholder:text-[#6B21A8]/60 dark:placeholder:text-[#E9D5FF]/50',
    swatch: '#C084FC',
  },
  slate: {
    bg: 'bg-surface',
    border: 'border-strong',
    text: 'text-primary placeholder:text-muted',
    swatch: '#94A3B8',
  },
};

const STICKY_CYCLE: WhiteboardCardColor[] = ['yellow', 'rose', 'mint', 'sky', 'violet'];

function pointsToSvgPath(pts: Array<{ x: number; y: number }>): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y} L ${pts[0].x + 0.5} ${pts[0].y + 0.5}`;
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const midX = (pts[i].x + pts[i + 1].x) / 2;
    const midY = (pts[i].y + pts[i + 1].y) / 2;
    d += ` Q ${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)}, ${midX.toFixed(1)} ${midY.toFixed(1)}`;
  }
  const last = pts[pts.length - 1];
  d += ` L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;
  return d;
}

export function WhiteboardCanvas({
  strokes,
  items,
  flashcards,
  studioTitle,
  onChange,
  onRateFlashcard,
  onOpenFlashcardsMode,
}: WhiteboardCanvasProps) {
  const [tool, setTool] = useState<DrawTool>('select');
  const [penColor, setPenColor] = useState(PEN_COLORS[0].hex);
  const [stickyColorIdx, setStickyColorIdx] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const viewRef = useRef({ zoom: 1, pan: { x: 0, y: 0 } });
  viewRef.current = { zoom, pan };
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isPanning, setIsPanning] = useState(false);
  const [draggingItemId, setDraggingItemId] = useState<string | null>(null);

  // Keep global moving / panning cursor rock-solid while dragging
  useEffect(() => {
    if (draggingItemId) {
      document.body.style.cursor = 'move';
    } else if (isPanning) {
      document.body.style.cursor = 'grabbing';
    } else {
      document.body.style.cursor = '';
    }
    return () => {
      document.body.style.cursor = '';
    };
  }, [draggingItemId, isPanning]);

  // Undo / Redo local snapshot stack
  const [undoStack, setUndoStack] = useState<
    Array<{ strokes: WhiteboardStroke[]; items: WhiteboardItem[] }>
  >([]);
  const [redoStack, setRedoStack] = useState<
    Array<{ strokes: WhiteboardStroke[]; items: WhiteboardItem[] }>
  >([]);

  // Live drawing / dragging refs
  const stageRef = useRef<HTMLDivElement>(null);
  const [activeStroke, setActiveStroke] = useState<WhiteboardStroke | null>(null);
  const [activeShape, setActiveShape] = useState<WhiteboardItem | null>(null);
  const panStartRef = useRef<{ ptrX: number; ptrY: number; panX: number; panY: number } | null>(
    null
  );
  const dragItemRef = useRef<{
    id: string;
    ptrX: number;
    ptrY: number;
    origX: number;
    origY: number;
  } | null>(null);

  // Floating Mini-Flashcard Review Overlay (like Images 1 & 2)
  const [showMiniDeck, setShowMiniDeck] = useState(true);
  const [miniIndex, setMiniIndex] = useState(0);
  const [miniFlipped, setMiniFlipped] = useState(false);

  useEffect(() => {
    if (miniIndex >= flashcards.length) {
      setMiniIndex(0);
      setMiniFlipped(false);
    }
  }, [flashcards.length, miniIndex]);

  // Native non-passive touchpad pinch-to-zoom & mouse wheel cursor-centered zoom
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      // Allow normal scrolling inside scrollable textareas/AI cards unless Ctrl/pinch is active
      const target = e.target as HTMLElement | null;
      if (!e.ctrlKey && !e.metaKey && target?.closest('textarea')) return;

      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const cursorX = e.clientX - rect.left;
      const cursorY = e.clientY - rect.top;
      const { zoom: curZoom, pan: curPan } = viewRef.current;

      // Trackpad 2-finger horizontal pan when Shift held or clearly horizontal swipe
      if (!e.ctrlKey && !e.metaKey && (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.25)) {
        setPan({ x: curPan.x - e.deltaX, y: curPan.y - e.deltaY });
        return;
      }

      // Smooth cursor-centered zoom for touchpad pinch (ctrlKey) AND mouse/touchpad wheel
      const sensitivity = e.ctrlKey || e.metaKey ? 0.01 : 0.0022;
      const factor = Math.exp(-e.deltaY * sensitivity);
      const nextZoom = Math.max(0.35, Math.min(2.5, Number((curZoom * factor).toFixed(3))));
      const ratio = nextZoom / curZoom;

      setZoom(nextZoom);
      setPan({
        x: cursorX - (cursorX - curPan.x) * ratio,
        y: cursorY - (cursorY - curPan.y) * ratio,
      });
    };

    let pinchStartDist: number | null = null;
    let pinchStartZoom = 1;
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        pinchStartDist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        pinchStartZoom = viewRef.current.zoom;
      }
    };
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && pinchStartDist) {
        e.preventDefault();
        const dist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        const nextZoom = Math.max(
          0.35,
          Math.min(2.5, Number((pinchStartZoom * (dist / pinchStartDist)).toFixed(3)))
        );
        setZoom(nextZoom);
      }
    };
    const onTouchEnd = () => {
      pinchStartDist = null;
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
    };
  }, []);

  const commitChange = (nextStrokes: WhiteboardStroke[], nextItems: WhiteboardItem[]) => {
    setUndoStack((prev) => [...prev.slice(-24), { strokes, items }]);
    setRedoStack([]);
    onChange({ strokes: nextStrokes, items: nextItems });
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setRedoStack((r) => [...r, { strokes, items }]);
    setUndoStack((u) => u.slice(0, -1));
    onChange(previous);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setUndoStack((u) => [...u, { strokes, items }]);
    setRedoStack((r) => r.slice(0, -1));
    onChange(next);
  };

  const toWorldPoint = (clientX: number, clientY: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: (clientX - rect.left - pan.x) / zoom,
      y: (clientY - rect.top - pan.y) / zoom,
    };
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button === 1 || tool === 'pan') {
      panStartRef.current = {
        ptrX: e.clientX,
        ptrY: e.clientY,
        panX: pan.x,
        panY: pan.y,
      };
      setIsPanning(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      return;
    }

    const pt = toWorldPoint(e.clientX, e.clientY);

    if (tool === 'select') {
      setSelectedId(null);
      panStartRef.current = {
        ptrX: e.clientX,
        ptrY: e.clientY,
        panX: pan.x,
        panY: pan.y,
      };
      setIsPanning(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      return;
    }

    if (tool === 'pen' || tool === 'highlighter') {
      const stroke: WhiteboardStroke = {
        id: `st_${Date.now().toString(36)}`,
        tool,
        color: tool === 'highlighter' ? '#FDE047' : penColor,
        width: tool === 'highlighter' ? 18 : 2.6,
        points: [pt],
      };
      setActiveStroke(stroke);
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    if (tool === 'rect' || tool === 'arrow') {
      const shape: WhiteboardItem = {
        id: `it_${Date.now().toString(36)}`,
        kind: tool,
        x: pt.x,
        y: pt.y,
        w: 4,
        h: 4,
        endX: pt.x,
        endY: pt.y,
        text: '',
        color: 'sky',
      };
      setActiveShape(shape);
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    if (tool === 'sticky') {
      const color = STICKY_CYCLE[stickyColorIdx % STICKY_CYCLE.length];
      setStickyColorIdx((i) => i + 1);
      const nextItem: WhiteboardItem = {
        id: `it_${Date.now().toString(36)}`,
        kind: 'sticky',
        x: Math.round(pt.x - 95),
        y: Math.round(pt.y - 60),
        w: 196,
        h: 136,
        text: '',
        color,
      };
      commitChange(strokes, [...items, nextItem]);
      setSelectedId(nextItem.id);
      setTool('select');
      return;
    }

    if (tool === 'text') {
      const nextItem: WhiteboardItem = {
        id: `it_${Date.now().toString(36)}`,
        kind: 'text',
        x: Math.round(pt.x - 10),
        y: Math.round(pt.y - 16),
        w: 220,
        h: 48,
        text: 'Double-click or type note...',
        color: 'slate',
      };
      commitChange(strokes, [...items, nextItem]);
      setSelectedId(nextItem.id);
      setTool('select');
    }
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragItemRef.current) {
      const dx = (e.clientX - dragItemRef.current.ptrX) / zoom;
      const dy = (e.clientY - dragItemRef.current.ptrY) / zoom;
      const id = dragItemRef.current.id;
      const nx = Math.round(dragItemRef.current.origX + dx);
      const ny = Math.round(dragItemRef.current.origY + dy);
      onChange({
        strokes,
        items: items.map((it) => (it.id === id ? { ...it, x: nx, y: ny } : it)),
      });
      return;
    }

    if (panStartRef.current) {
      setPan({
        x: panStartRef.current.panX + (e.clientX - panStartRef.current.ptrX),
        y: panStartRef.current.panY + (e.clientY - panStartRef.current.ptrY),
      });
      return;
    }

    if (activeStroke) {
      const pt = toWorldPoint(e.clientX, e.clientY);
      setActiveStroke((prev) =>
        prev ? { ...prev, points: [...prev.points, pt] } : null
      );
      return;
    }

    if (activeShape) {
      const pt = toWorldPoint(e.clientX, e.clientY);
      if (activeShape.kind === 'arrow') {
        setActiveShape((prev) => (prev ? { ...prev, endX: pt.x, endY: pt.y } : null));
      } else {
        setActiveShape((prev) =>
          prev
            ? {
                ...prev,
                w: Math.max(20, Math.round(pt.x - prev.x)),
                h: Math.max(20, Math.round(pt.y - prev.y)),
              }
            : null
        );
      }
    }
  };

  const handleStagePointerUp = () => {
    panStartRef.current = null;
    dragItemRef.current = null;
    setIsPanning(false);
    setDraggingItemId(null);

    if (activeStroke) {
      if (activeStroke.points.length > 1) {
        commitChange([...strokes, activeStroke], items);
      }
      setActiveStroke(null);
    }

    if (activeShape) {
      const valid =
        activeShape.kind === 'arrow'
          ? Math.hypot(
              (activeShape.endX ?? activeShape.x) - activeShape.x,
              (activeShape.endY ?? activeShape.y) - activeShape.y
            ) > 16
          : activeShape.w > 24 && activeShape.h > 20;
      if (valid) {
        commitChange(strokes, [...items, activeShape]);
        setSelectedId(activeShape.id);
      }
      setActiveShape(null);
      setTool('select');
    }
  };

  const deleteStroke = (id: string) => {
    commitChange(
      strokes.filter((s) => s.id !== id),
      items
    );
  };

  const deleteItem = (id: string) => {
    commitChange(
      strokes,
      items.filter((it) => it.id !== id)
    );
    if (selectedId === id) setSelectedId(null);
  };

  const updateItemPatch = (id: string, patch: Partial<WhiteboardItem>) => {
    onChange({
      strokes,
      items: items.map((it) => (it.id === id ? { ...it, ...patch } : it)),
    });
  };

  const activeMiniCard = flashcards[miniIndex] ?? null;

  const cursorClass = draggingItemId
    ? 'cursor-move'
    : isPanning
      ? 'cursor-grabbing'
      : tool === 'pan'
        ? 'cursor-grab'
        : tool === 'pen' || tool === 'highlighter' || tool === 'rect' || tool === 'arrow'
          ? 'cursor-crosshair'
          : tool === 'eraser'
            ? 'cursor-cell'
            : 'cursor-default';

  const dotGap = Math.max(8, 22 * zoom);
  const dotRadius = Math.max(0.85, Math.min(2, 1.15 * zoom));

  const renderedStrokes = activeStroke ? [...strokes, activeStroke] : strokes;
  const renderedArrows = [
    ...items.filter((i) => i.kind === 'arrow'),
    ...(activeShape?.kind === 'arrow' ? [activeShape] : []),
  ];
  const renderedCards = [
    ...items.filter((i) => i.kind !== 'arrow'),
    ...(activeShape && activeShape.kind !== 'arrow' ? [activeShape] : []),
  ];

  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* Infinite Dotted Interactive Canvas (background dots pan & zoom in sync) */}
      <div
        ref={stageRef}
        onPointerDown={handleStagePointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerUp={handleStagePointerUp}
        onPointerCancel={handleStagePointerUp}
        style={{
          backgroundImage: `radial-gradient(var(--border-strong) ${dotRadius}px, transparent ${dotRadius}px)`,
          backgroundSize: `${dotGap}px ${dotGap}px`,
          backgroundPosition: `${pan.x}px ${pan.y}px`,
        }}
        className={`studio-dot-grid relative h-full w-full touch-none select-none overflow-hidden ${cursorClass}`}
      >
        {/* Subtle Empty Hint */}
        {strokes.length === 0 && items.length === 0 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
            <div className="max-w-sm rounded-2xl border border-dashed border-strong bg-surface/80 px-6 py-5 text-center backdrop-blur-xs">
              <Sparkles className="mx-auto h-6 w-6 text-[var(--accent-cobalt)]" />
              <div className="mt-2 font-display text-[15px] font-bold text-primary">
                Visual Study Whiteboard
              </div>
              <p className="mt-1 text-[12.5px] leading-relaxed text-secondary">
                Sketch with the Pen or Highlighter, drop Sticky Notes, or click{' '}
                <strong className="text-primary">Explain on Whiteboard</strong> on the left to drop
                AI visual study cards here.
              </p>
            </div>
          </div>
        )}

        {/* World Space Layer */}
        <div
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: '0 0',
          }}
          className="absolute inset-0"
        >
          {/* SVG Layer for Strokes & Arrows */}
          <svg className="pointer-events-none absolute inset-0 h-[4000px] w-[4000px] overflow-visible">
            <defs>
              <marker
                id="wb-arrowhead"
                markerWidth="10"
                markerHeight="8"
                refX="8"
                refY="4"
                orient="auto"
              >
                <polygon points="0 0, 10 4, 0 8" fill="var(--accent-cobalt)" />
              </marker>
            </defs>

            {renderedStrokes.map((st) => (
              <path
                key={st.id}
                d={pointsToSvgPath(st.points)}
                fill="none"
                stroke={st.color}
                strokeWidth={st.width}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={st.tool === 'highlighter' ? 0.42 : 0.94}
                onClick={(e) => {
                  if (tool === 'eraser') {
                    e.stopPropagation();
                    deleteStroke(st.id);
                  }
                }}
                style={{ pointerEvents: tool === 'eraser' ? 'stroke' : 'none' }}
                className={
                  tool === 'eraser'
                    ? 'cursor-pointer transition-all duration-150 hover:stroke-rose-500 hover:opacity-45'
                    : ''
                }
              />
            ))}

            {renderedArrows.map((arr) => (
              <line
                key={arr.id}
                x1={arr.x}
                y1={arr.y}
                x2={arr.endX ?? arr.x + 80}
                y2={arr.endY ?? arr.y}
                stroke="var(--accent-cobalt)"
                strokeWidth={2.5}
                markerEnd="url(#wb-arrowhead)"
                onClick={(e) => {
                  if (tool === 'eraser') {
                    e.stopPropagation();
                    deleteItem(arr.id);
                  }
                }}
                style={{ pointerEvents: tool === 'eraser' ? 'stroke' : 'none' }}
                className={
                  tool === 'eraser'
                    ? 'cursor-pointer transition-all duration-150 hover:stroke-rose-500 hover:opacity-45'
                    : ''
                }
              />
            ))}
          </svg>

          {/* Draggable Sticky Notes, Shapes, Text & AI Visual Cards */}
          {renderedCards.map((item) => {
            const isSelected = selectedId === item.id;
            const isDragging = draggingItemId === item.id;
            const theme = STICKY_THEMES[item.color] ?? STICKY_THEMES.yellow;
            const itemInteractionCursor =
              tool === 'eraser'
                ? 'cursor-pointer'
                : tool === 'pan'
                  ? 'cursor-grab'
                  : tool === 'select'
                    ? 'cursor-move'
                    : '';

            const startDrag = (e: React.PointerEvent) => {
              if (tool === 'eraser') {
                e.stopPropagation();
                deleteItem(item.id);
                return;
              }
              if (tool !== 'select') return;
              e.stopPropagation();
              setSelectedId(item.id);
              setDraggingItemId(item.id);
              dragItemRef.current = {
                id: item.id,
                ptrX: e.clientX,
                ptrY: e.clientY,
                origX: item.x,
                origY: item.y,
              };
              try {
                stageRef.current?.setPointerCapture(e.pointerId);
              } catch {
                // ignore
              }
            };

            if (item.kind === 'rect') {
              return (
                <div
                  key={item.id}
                  onPointerDown={startDrag}
                  style={{ left: item.x, top: item.y, width: item.w, height: item.h }}
                  className={`group absolute rounded-2xl border-2 border-[var(--accent-cobalt)]/65 bg-[var(--accent-cobalt-soft)]/30 p-2 transition-all duration-150 ${itemInteractionCursor} ${
                    tool === 'eraser'
                      ? 'hover:border-rose-500 hover:bg-rose-500/15 hover:ring-2 hover:ring-rose-500/60'
                      : isDragging
                        ? 'z-30 scale-[1.01] border-[var(--accent-cobalt)] shadow-xl ring-2 ring-[var(--accent-cobalt)]'
                        : isSelected
                          ? 'z-20 border-[var(--accent-cobalt)] shadow-md ring-2 ring-[var(--accent-cobalt)]'
                          : 'hover:border-[var(--accent-cobalt)] hover:bg-[var(--accent-cobalt-soft)]/45 hover:shadow-md'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    {tool === 'select' && (
                      <GripHorizontal className="h-3.5 w-3.5 shrink-0 text-[var(--accent-cobalt)]/65 opacity-0 transition-opacity group-hover:opacity-100" />
                    )}
                    <input
                      value={item.text}
                      onPointerDown={(e) => e.stopPropagation()}
                      onChange={(e) => updateItemPatch(item.id, { text: e.target.value })}
                      placeholder="Label frame..."
                      className="w-full cursor-text bg-transparent text-[12px] font-semibold text-primary placeholder:text-muted/60 focus:outline-none"
                    />
                  </div>
                  {isSelected && (
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => deleteItem(item.id)}
                      className="absolute -right-2.5 -top-2.5 rounded-full bg-surface p-1 text-[var(--accent-rose)] shadow-sm ring-1 ring-black/10 transition-transform hover:scale-110"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              );
            }

            if (item.kind === 'text') {
              return (
                <div
                  key={item.id}
                  onPointerDown={startDrag}
                  style={{ left: item.x, top: item.y, minWidth: item.w }}
                  className={`group absolute rounded-xl px-2.5 pb-1.5 pt-1 transition-all duration-150 ${itemInteractionCursor} ${
                    tool === 'eraser'
                      ? 'hover:bg-rose-500/15 hover:ring-2 hover:ring-rose-500/70'
                      : isDragging
                        ? 'z-30 scale-[1.02] bg-surface/95 shadow-xl ring-2 ring-[var(--accent-cobalt)]'
                        : isSelected
                          ? 'z-20 bg-surface/90 shadow-sm ring-2 ring-[var(--accent-cobalt)]'
                          : 'hover:bg-surface/80 hover:shadow-sm hover:ring-1 hover:ring-[var(--accent-cobalt)]/50'
                  }`}
                >
                  {tool === 'select' && (
                    <div className="mb-0.5 flex items-center justify-center opacity-0 transition-opacity group-hover:opacity-75">
                      <GripHorizontal className="h-3 w-3 text-muted" />
                    </div>
                  )}
                  <textarea
                    rows={2}
                    value={item.text}
                    onPointerDown={(e) => e.stopPropagation()}
                    onChange={(e) => updateItemPatch(item.id, { text: e.target.value })}
                    className="w-full cursor-text resize-none bg-transparent font-display text-[14px] font-semibold text-primary focus:outline-none"
                  />
                  {isSelected && (
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => deleteItem(item.id)}
                      className="absolute -right-2.5 -top-2.5 rounded-full bg-surface p-1 text-[var(--accent-rose)] shadow-sm ring-1 ring-black/10 transition-transform hover:scale-110"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              );
            }

            if (item.kind === 'ai_card') {
              const headerAccent: Record<WhiteboardCardColor, string> = {
                slate: 'bg-[var(--accent-cobalt-soft)]/70 text-[var(--accent-cobalt)]',
                sky: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
                mint: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
                yellow: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
                violet: 'bg-violet-500/15 text-violet-700 dark:text-violet-300',
                rose: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
              };
              const accentClass = headerAccent[item.color] ?? headerAccent.slate;
              return (
                <div
                  key={item.id}
                  onPointerDown={startDrag}
                  style={{ left: item.x, top: item.y, width: item.w || 340 }}
                  className={`axiom-card group absolute overflow-hidden transition-all duration-150 ${itemInteractionCursor} ${
                    tool === 'eraser'
                      ? 'hover:opacity-80 hover:ring-2 hover:ring-rose-500/75'
                      : isDragging
                        ? 'z-30 scale-[1.015] shadow-xl ring-2 ring-[var(--accent-cobalt)]'
                        : isSelected
                          ? 'z-20 shadow-lg ring-2 ring-[var(--accent-cobalt)]'
                          : 'hover:-translate-y-0.5 hover:shadow-xl hover:ring-2 hover:ring-[var(--accent-cobalt)]/45'
                  }`}
                >
                  <div className={`flex items-center justify-between gap-2 border-b border-subtle px-3.5 py-2 ${accentClass}`}>
                    <span className="flex min-w-0 items-center gap-1.5 text-[12.5px] font-bold">
                      <GripHorizontal className="h-3.5 w-3.5 shrink-0 opacity-60 transition-opacity group-hover:opacity-100" />
                      <Sparkles className="h-3.5 w-3.5 shrink-0" />
                      <span data-no-translate="true" className="truncate">
                        {item.title || 'AI Visual Concept'}
                      </span>
                    </span>
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => deleteItem(item.id)}
                      className="rounded p-0.5 text-muted transition-colors hover:text-[var(--accent-rose)]"
                      title="Remove card"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div
                    data-no-translate="true"
                    className="cursor-text p-3.5 text-[12.5px] leading-relaxed"
                    onPointerDown={(e) => e.stopPropagation()}
                  >
                    <MarkdownView content={item.text} className="text-[12.5px]" />
                  </div>
                </div>
              );
            }

            // Sticky Note
            return (
              <div
                key={item.id}
                onPointerDown={startDrag}
                style={{ left: item.x, top: item.y, width: item.w, minHeight: item.h }}
                className={`group absolute flex flex-col rounded-xl border p-3 shadow-sm transition-all duration-150 ${itemInteractionCursor} ${
                  theme.bg
                } ${theme.border} ${
                  tool === 'eraser'
                    ? 'hover:opacity-75 hover:ring-2 hover:ring-rose-500/80'
                    : isDragging
                      ? 'z-30 scale-[1.025] shadow-xl ring-2 ring-[var(--accent-cobalt)]'
                      : isSelected
                        ? 'z-20 shadow-md ring-2 ring-[var(--accent-cobalt)]'
                        : 'hover:-translate-y-0.5 hover:shadow-lg hover:ring-2 hover:ring-[var(--accent-cobalt)]/45'
                }`}
              >
                <div className="mb-1.5 flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                    {STICKY_CYCLE.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={() => updateItemPatch(item.id, { color: c })}
                        style={{ backgroundColor: STICKY_THEMES[c].swatch }}
                        className="h-3.5 w-3.5 rounded-full border border-black/20 transition-transform hover:scale-125"
                      />
                    ))}
                  </div>
                  <GripHorizontal
                    className={`h-3.5 w-3.5 opacity-30 transition-opacity group-hover:opacity-75 ${theme.text}`}
                  />
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => deleteItem(item.id)}
                    className={`rounded p-0.5 opacity-0 transition-opacity hover:text-[var(--accent-rose)] group-hover:opacity-100 ${theme.text}`}
                    title="Delete sticky"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
                <textarea
                  rows={4}
                  value={item.text}
                  onPointerDown={(e) => e.stopPropagation()}
                  onChange={(e) => updateItemPatch(item.id, { text: e.target.value })}
                  placeholder="Write a quick note..."
                  className={`flex-1 cursor-text resize-none bg-transparent text-[13px] font-medium leading-snug focus:outline-none ${theme.text}`}
                />
              </div>
            );
          })}
        </div>
      </div>

      {/* Floating Mini-Flashcard Preview Card (Right side, like Images 1 & 2) */}
      {flashcards.length > 0 && showMiniDeck && activeMiniCard && (
        <div className="axiom-panel absolute right-4 top-4 z-20 hidden w-[290px] overflow-hidden md:block">
          <div className="flex items-center justify-between border-b border-subtle px-4 py-2.5">
            <span className="truncate font-display text-[13px] font-bold text-primary">
              {studioTitle} Flashcards
            </span>
            <button
              type="button"
              onClick={() => setShowMiniDeck(false)}
              className="rounded p-0.5 text-muted hover:text-primary"
              title="Hide card preview"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="p-4 text-center">
            <div className="text-[11px] font-semibold text-muted">
              Active Recall · Card {miniIndex + 1} of {flashcards.length}
            </div>
            <div className="mt-2 min-h-[68px] text-[13.5px] font-semibold leading-snug text-primary">
              {miniFlipped ? (
                <div className="text-left text-[12.5px] font-normal">
                  <MarkdownView content={activeMiniCard.back} className="text-[12.5px]" />
                </div>
              ) : (
                activeMiniCard.front
              )}
            </div>

            <button
              type="button"
              onClick={() => setMiniFlipped((f) => !f)}
              className="mt-3 w-full rounded-xl border border-subtle bg-canvas py-1.5 text-[12px] font-semibold text-primary hover:border-strong"
            >
              {miniFlipped ? 'Show Question' : 'Flip Card / Show Answer'}
            </button>

            <div className="mt-3 grid grid-cols-3 gap-1.5 border-t border-subtle pt-2.5 text-[11.5px] font-semibold">
              <button
                type="button"
                onClick={() => {
                  onRateFlashcard(activeMiniCard.id, 'review', '1 min');
                  setMiniFlipped(false);
                  setMiniIndex((i) => (i + 1) % flashcards.length);
                }}
                className="rounded-lg bg-[var(--accent-rose-soft)] py-1 text-[var(--accent-rose)] hover:brightness-95"
              >
                Hard
              </button>
              <button
                type="button"
                onClick={() => {
                  onRateFlashcard(activeMiniCard.id, 'learning', '12 hr');
                  setMiniFlipped(false);
                  setMiniIndex((i) => (i + 1) % flashcards.length);
                }}
                className="rounded-lg bg-[var(--accent-amber-soft)] py-1 text-[var(--accent-amber)] hover:brightness-95"
              >
                Good
              </button>
              <button
                type="button"
                onClick={() => {
                  onRateFlashcard(activeMiniCard.id, 'mastered', '3 days');
                  setMiniFlipped(false);
                  setMiniIndex((i) => (i + 1) % flashcards.length);
                }}
                className="rounded-lg bg-[var(--accent-emerald-soft)] py-1 text-[var(--accent-emerald)] hover:brightness-95"
              >
                Easy
              </button>
            </div>

            <button
              type="button"
              onClick={onOpenFlashcardsMode}
              className="mt-2 text-[11px] font-semibold text-[var(--accent-cobalt)] hover:underline"
            >
              Open Full Flashcard Session →
            </button>
          </div>
        </div>
      )}

      {flashcards.length > 0 && !showMiniDeck && (
        <button
          type="button"
          onClick={() => setShowMiniDeck(true)}
          className="axiom-card absolute right-4 top-4 z-20 hidden items-center gap-1.5 px-3 py-1.5 text-[12px] font-semibold text-primary hover:border-[var(--accent-cobalt)] md:flex"
        >
          <Layers className="h-3.5 w-3.5 text-[var(--accent-cobalt)]" />
          <span>Cards ({flashcards.length})</span>
        </button>
      )}

      {/* Bottom Floating Tool Dock (Single-Line Excalidraw Ergonomics) */}
      <div className="absolute bottom-4 left-1/2 z-20 flex max-w-[calc(100%-24px)] -translate-x-1/2 flex-nowrap items-center gap-1 overflow-x-auto rounded-2xl border border-subtle bg-surface/95 px-2.5 py-1.5 shadow-lg backdrop-blur-md [scrollbar-width:none]">
        {(
          [
            { id: 'select', icon: MousePointer2, label: 'Select & Move' },
            { id: 'pan', icon: Hand, label: 'Pan Canvas' },
            { id: 'pen', icon: Pencil, label: 'Pen' },
            { id: 'highlighter', icon: Highlighter, label: 'Highlighter' },
            { id: 'rect', icon: Square, label: 'Box / Frame' },
            { id: 'arrow', icon: ArrowUpRight, label: 'Arrow' },
            { id: 'text', icon: Type, label: 'Text' },
            { id: 'sticky', icon: StickyNote, label: 'Sticky Note' },
            { id: 'eraser', icon: Eraser, label: 'Eraser (click item/stroke)' },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = tool === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTool(t.id)}
              title={t.label}
              className={`flex h-8 w-8 items-center justify-center rounded-xl transition-all duration-150 hover:scale-105 ${
                active
                  ? 'bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)] ring-1 ring-[var(--accent-cobalt)]/35 shadow-2xs'
                  : 'text-secondary hover:bg-elevated hover:text-primary'
              }`}
            >
              <Icon className="h-4 w-4" />
            </button>
          );
        })}

        {/* Color Swatches when Pen active */}
        {tool === 'pen' && (
          <>
            <span className="mx-1 h-5 w-px bg-[var(--border-subtle)]" />
            <div className="flex items-center gap-1 px-1">
              {PEN_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setPenColor(c.hex)}
                  style={{ backgroundColor: c.hex }}
                  title={c.label}
                  className={`h-4 w-4 rounded-full transition-transform ${
                    penColor === c.hex ? 'scale-125 ring-2 ring-[var(--accent-cobalt)] ring-offset-1' : ''
                  }`}
                />
              ))}
            </div>
          </>
        )}

        <span className="mx-1 h-5 w-px bg-[var(--border-subtle)]" />

        <button
          type="button"
          disabled={undoStack.length === 0}
          onClick={handleUndo}
          title="Undo"
          className="flex h-8 w-8 items-center justify-center rounded-xl text-secondary hover:bg-elevated hover:text-primary disabled:opacity-35"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          disabled={redoStack.length === 0}
          onClick={handleRedo}
          title="Redo"
          className="flex h-8 w-8 items-center justify-center rounded-xl text-secondary hover:bg-elevated hover:text-primary disabled:opacity-35"
        >
          <RotateCw className="h-3.5 w-3.5" />
        </button>

        <span className="mx-1 h-5 w-px bg-[var(--border-subtle)]" />

        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.4, Number((z - 0.1).toFixed(2))))}
          title="Zoom Out"
          className="flex h-8 w-7 items-center justify-center rounded-lg text-secondary hover:bg-elevated hover:text-primary"
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => {
            setZoom(1);
            setPan({ x: 0, y: 0 });
          }}
          title="Reset View"
          className="rounded-lg px-1.5 py-1 font-mono text-[11px] font-semibold text-secondary hover:bg-elevated hover:text-primary"
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(2, Number((z + 0.1).toFixed(2))))}
          title="Zoom In"
          className="flex h-8 w-7 items-center justify-center rounded-lg text-secondary hover:bg-elevated hover:text-primary"
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
