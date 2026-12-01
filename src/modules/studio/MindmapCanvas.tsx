import {
  GitBranch,
  GripVertical,
  Hand,
  Layers,
  LayoutTemplate,
  Loader2,
  MousePointer2,
  Plus,
  Sparkles,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { layoutMindmapTree } from '../../services/studioAiService';
import { useCampusStore } from '../../store/useCampusStore';
import type { MindmapNode, MindmapNodeColor, StudioFlashcard } from '../../types';
import { translate } from '../../utils/i18n';

interface MindmapCanvasProps {
  nodes: MindmapNode[];
  flashcards: StudioFlashcard[];
  selectedNodeId: string | null;
  expandingNode: boolean;
  generatingMap: boolean;
  onSelectNode: (id: string | null) => void;
  onChangeNodes: (next: MindmapNode[]) => void;
  onAiGenerateMap: () => void;
  onAiExpandNode: (node: MindmapNode) => void;
  onCreateFlashcardFromNode: (node: MindmapNode) => void;
  onStudyFlashcard: (cardId: string) => void;
}

const NODE_STYLE: Record<MindmapNodeColor, { box: string; stroke: string }> = {
  brand: {
    box: 'axiom-sidebar text-white border-transparent shadow-md',
    stroke: 'var(--sidebar-bg)',
  },
  cobalt: {
    box: 'bg-[var(--accent-cobalt-soft)] text-primary border-[var(--accent-cobalt)]/45',
    stroke: 'var(--accent-cobalt)',
  },
  amber: {
    box: 'bg-[var(--accent-amber-soft)] text-primary border-[var(--accent-amber)]/45',
    stroke: 'var(--accent-amber)',
  },
  violet: {
    box: 'bg-[var(--accent-violet-soft)] text-primary border-[var(--accent-violet)]/45',
    stroke: 'var(--accent-violet)',
  },
  emerald: {
    box: 'bg-[var(--accent-emerald-soft)] text-primary border-[var(--accent-emerald)]/45',
    stroke: 'var(--accent-emerald)',
  },
  slate: {
    box: 'bg-surface text-primary border-strong',
    stroke: 'var(--ink-muted)',
  },
};

const CHILD_COLORS: MindmapNodeColor[] = ['cobalt', 'amber', 'violet', 'emerald', 'slate'];

export function MindmapCanvas({
  nodes,
  flashcards,
  selectedNodeId,
  expandingNode,
  generatingMap,
  onSelectNode,
  onChangeNodes,
  onAiGenerateMap,
  onAiExpandNode,
  onCreateFlashcardFromNode,
  onStudyFlashcard,
}: MindmapCanvasProps) {
  const language = useCampusStore((s) => s.language);
  const [mode, setMode] = useState<'select' | 'pan'>('select');
  const [zoom, setZoom] = useState(0.92);
  const [pan, setPan] = useState({ x: 30, y: 20 });
  const stageRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef({ zoom: 0.92, pan: { x: 30, y: 20 } });
  viewRef.current = { zoom, pan };

  // Direct inline node editing state (ZERO popup modals!)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editFocusField, setEditFocusField] = useState<'label' | 'notes'>('label');
  const titleInputRef = useRef<HTMLInputElement>(null);
  const notesInputRef = useRef<HTMLTextAreaElement>(null);

  const [isPanning, setIsPanning] = useState(false);
  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);

  // Focus inline input cleanly whenever editingId starts
  useEffect(() => {
    if (!editingId) return;
    const id = window.requestAnimationFrame(() => {
      if (editFocusField === 'notes' && notesInputRef.current) {
        notesInputRef.current.focus();
        const len = notesInputRef.current.value.length;
        notesInputRef.current.setSelectionRange(len, len);
      } else if (titleInputRef.current) {
        titleInputRef.current.focus();
        titleInputRef.current.select();
      }
    });
    return () => window.cancelAnimationFrame(id);
  }, [editingId, editFocusField]);

  // Keep global move / grabbing cursor rock-solid during active drags
  useEffect(() => {
    if (draggingNodeId) {
      document.body.style.cursor = 'move';
    } else if (isPanning) {
      document.body.style.cursor = 'grabbing';
    } else {
      document.body.style.cursor = '';
    }
    return () => {
      document.body.style.cursor = '';
    };
  }, [draggingNodeId, isPanning]);

  // Native non-passive touchpad pinch-to-zoom & mouse wheel cursor-centered zoom
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const cursorX = e.clientX - rect.left;
      const cursorY = e.clientY - rect.top;
      const { zoom: curZoom, pan: curPan } = viewRef.current;

      if (!e.ctrlKey && !e.metaKey && (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.25)) {
        setPan({ x: curPan.x - e.deltaX, y: curPan.y - e.deltaY });
        return;
      }

      const sensitivity = e.ctrlKey || e.metaKey ? 0.01 : 0.0022;
      const factor = Math.exp(-e.deltaY * sensitivity);
      const nextZoom = Math.max(0.35, Math.min(2.2, Number((curZoom * factor).toFixed(3))));
      const ratio = nextZoom / curZoom;

      setZoom(nextZoom);
      setPan({
        x: cursorX - (cursorX - curPan.x) * ratio,
        y: cursorY - (cursorY - curPan.y) * ratio,
      });
    };

    let pinchStartDist: number | null = null;
    let pinchStartZoom = 0.92;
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
        setZoom(
          Math.max(0.35, Math.min(2.2, Number((pinchStartZoom * (dist / pinchStartDist)).toFixed(3))))
        );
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
  }, [nodes.length]);

  const panStartRef = useRef<{ ptrX: number; ptrY: number; panX: number; panY: number } | null>(
    null
  );
  const dragNodeRef = useRef<{
    id: string;
    ptrX: number;
    ptrY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const selectedNode = selectedNodeId ? nodeMap.get(selectedNodeId) ?? null : null;

  const linkedFlashcard = useMemo(() => {
    if (!selectedNode) return null;
    const direct = flashcards.find((f) => f.linkedNodeId === selectedNode.id);
    if (direct) return direct;
    const lower = selectedNode.label.toLowerCase();
    return (
      flashcards.find(
        (f) =>
          f.topic.toLowerCase().includes(lower) ||
          f.front.toLowerCase().includes(lower)
      ) ?? null
    );
  }, [selectedNode, flashcards]);

  const startInlineEdit = useCallback((node: MindmapNode, focusField: 'label' | 'notes' = 'label') => {
    onSelectNode(node.id);
    setEditingId(node.id);
    setEditLabel(node.label);
    setEditNotes(node.notes || '');
    setEditFocusField(focusField);
  }, [onSelectNode]);

  const buildNodesWithCurrentEdit = useCallback(
    (sourceNodes: MindmapNode[]): MindmapNode[] => {
      if (!editingId) return sourceNodes;
      return sourceNodes.map((n) =>
        n.id === editingId
          ? { ...n, label: editLabel.trim() || n.label, notes: editNotes.trim() }
          : n
      );
    },
    [editingId, editLabel, editNotes]
  );

  const commitNodeEdit = useCallback(() => {
    if (!editingId) return;
    onChangeNodes(buildNodesWithCurrentEdit(nodes));
    setEditingId(null);
  }, [editingId, nodes, buildNodesWithCurrentEdit, onChangeNodes]);

  const spawnChildNode = useCallback(
    (parent: MindmapNode, commitCurrent = false) => {
      const baseNodes = commitCurrent ? buildNodesWithCurrentEdit(nodes) : nodes;
      const freshParent = baseNodes.find((n) => n.id === parent.id) ?? parent;
      const siblings = baseNodes.filter((n) => n.parentId === freshParent.id);
      const nextColor: MindmapNodeColor =
        freshParent.parentId === null
          ? CHILD_COLORS[siblings.length % CHILD_COLORS.length]
          : freshParent.color;
      const newNode: MindmapNode = {
        id: `nd_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
        parentId: freshParent.id,
        label: 'New Concept',
        notes: '',
        x: freshParent.x + 260,
        y: freshParent.y + siblings.length * 64 - 24,
        color: nextColor,
      };
      const next = layoutMindmapTree([...baseNodes, newNode]);
      onChangeNodes(next);
      onSelectNode(newNode.id);
      setEditingId(newNode.id);
      setEditLabel(newNode.label);
      setEditNotes('');
      setEditFocusField('label');
    },
    [nodes, buildNodesWithCurrentEdit, onChangeNodes, onSelectNode]
  );

  const spawnSiblingNode = useCallback(
    (current: MindmapNode, commitCurrent = false) => {
      const baseNodes = commitCurrent ? buildNodesWithCurrentEdit(nodes) : nodes;
      const freshCurrent = baseNodes.find((n) => n.id === current.id) ?? current;
      // On root node, Enter adds a primary child branch
      if (!freshCurrent.parentId) {
        spawnChildNode(freshCurrent, commitCurrent);
        return;
      }
      const parent = baseNodes.find((n) => n.id === freshCurrent.parentId);
      if (!parent) {
        spawnChildNode(freshCurrent, commitCurrent);
        return;
      }
      const siblings = baseNodes.filter((n) => n.parentId === parent.id);
      const nextColor: MindmapNodeColor =
        parent.parentId === null
          ? CHILD_COLORS[siblings.length % CHILD_COLORS.length]
          : freshCurrent.color;
      const newNode: MindmapNode = {
        id: `nd_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
        parentId: parent.id,
        label: 'New Concept',
        notes: '',
        x: freshCurrent.x,
        y: freshCurrent.y + 72,
        color: nextColor,
      };
      // Insert right after the current sibling for natural tree ordering
      const idx = baseNodes.findIndex((n) => n.id === freshCurrent.id);
      const inserted = [...baseNodes];
      inserted.splice(idx >= 0 ? idx + 1 : inserted.length, 0, newNode);
      const next = layoutMindmapTree(inserted);
      onChangeNodes(next);
      onSelectNode(newNode.id);
      setEditingId(newNode.id);
      setEditLabel(newNode.label);
      setEditNotes('');
      setEditFocusField('label');
    },
    [nodes, buildNodesWithCurrentEdit, onChangeNodes, onSelectNode, spawnChildNode]
  );

  const handleDeleteNodeSubtree = useCallback(
    (targetId: string) => {
      const target = nodeMap.get(targetId);
      if (!target || target.parentId === null) return;
      const toRemove = new Set<string>([targetId]);
      let added = true;
      while (added) {
        added = false;
        nodes.forEach((n) => {
          if (n.parentId && toRemove.has(n.parentId) && !toRemove.has(n.id)) {
            toRemove.add(n.id);
            added = true;
          }
        });
      }
      const remaining = nodes.filter((n) => !toRemove.has(n.id));
      onChangeNodes(remaining.length > 0 ? layoutMindmapTree(remaining) : []);
      if (editingId && toRemove.has(editingId)) setEditingId(null);
      onSelectNode(target.parentId);
    },
    [nodeMap, nodes, editingId, onChangeNodes, onSelectNode]
  );

  // Global keyboard shortcuts when a mindmap node is selected (outside inputs)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);
      if (inInput) return;
      if (!selectedNode) return;

      if (e.key === 'Tab') {
        e.preventDefault();
        spawnChildNode(selectedNode, false);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        spawnSiblingNode(selectedNode, false);
      } else if (e.key === 'F2' || (e.key.toLowerCase() === 'e' && !e.ctrlKey && !e.metaKey)) {
        e.preventDefault();
        startInlineEdit(selectedNode, 'label');
      } else if (
        (e.key === 'Delete' || e.key === 'Backspace') &&
        selectedNode.parentId !== null
      ) {
        e.preventDefault();
        handleDeleteNodeSubtree(selectedNode.id);
      } else if (e.key === 'Escape') {
        onSelectNode(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    selectedNode,
    spawnChildNode,
    spawnSiblingNode,
    startInlineEdit,
    handleDeleteNodeSubtree,
    onSelectNode,
  ]);

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (editingId) {
      commitNodeEdit();
    }
    if (e.button === 1 || mode === 'pan' || mode === 'select') {
      if (mode === 'select') onSelectNode(null);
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
    }
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragNodeRef.current) {
      const dx = (e.clientX - dragNodeRef.current.ptrX) / zoom;
      const dy = (e.clientY - dragNodeRef.current.ptrY) / zoom;
      const id = dragNodeRef.current.id;
      const nx = Math.round(dragNodeRef.current.origX + dx);
      const ny = Math.round(dragNodeRef.current.origY + dy);
      onChangeNodes(nodes.map((n) => (n.id === id ? { ...n, x: nx, y: ny } : n)));
      return;
    }
    if (panStartRef.current) {
      setPan({
        x: panStartRef.current.panX + (e.clientX - panStartRef.current.ptrX),
        y: panStartRef.current.panY + (e.clientY - panStartRef.current.ptrY),
      });
    }
  };

  const handleStagePointerUp = () => {
    dragNodeRef.current = null;
    panStartRef.current = null;
    setDraggingNodeId(null);
    setIsPanning(false);
  };

  const handleStartBlankMap = () => {
    const root: MindmapNode = {
      id: 'root',
      parentId: null,
      label: 'Central Topic',
      notes: 'Press Tab to add a child node or Enter for a sibling.',
      x: 100,
      y: 230,
      color: 'brand',
    };
    onChangeNodes([root]);
    onSelectNode('root');
    setEditingId('root');
    setEditLabel('Central Topic');
    setEditNotes(root.notes || '');
    setEditFocusField('label');
  };

  if (nodes.length === 0) {
    return (
      <div className="studio-dot-grid flex h-full w-full items-center justify-center p-6">
        <div className="axiom-panel max-w-md space-y-4 p-7 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]">
            <GitBranch className="h-6 w-6" />
          </div>
          <div>
            <h3 className="font-display text-[17px] font-bold text-primary">
              {translate(language, 'mindmap.emptyTitle')}
            </h3>
            <p className="mt-1 text-[13px] leading-relaxed text-secondary">
              {translate(language, 'mindmap.emptyDesc')}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              disabled={generatingMap}
              onClick={onAiGenerateMap}
              className="flex items-center gap-1.5 rounded-xl bg-[var(--accent-cobalt)] px-4 py-2 text-[13px] font-semibold text-white hover:opacity-95 disabled:opacity-50"
            >
              {generatingMap ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              <span>
                {generatingMap
                  ? translate(language, 'mindmap.generating')
                  : translate(language, 'mindmap.generateAi')}
              </span>
            </button>
            <button
              type="button"
              onClick={handleStartBlankMap}
              className="flex items-center gap-1.5 rounded-xl border border-strong bg-surface px-4 py-2 text-[13px] font-semibold text-primary hover:bg-elevated"
            >
              <Plus className="h-4 w-4" />
              <span>{translate(language, 'mindmap.startBlank')}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const dotGap = Math.max(8, 22 * zoom);
  const dotRadius = Math.max(0.85, Math.min(2, 1.15 * zoom));
  const stageCursorClass = draggingNodeId
    ? 'cursor-move'
    : isPanning
      ? 'cursor-grabbing'
      : mode === 'pan'
        ? 'cursor-grab'
        : 'cursor-default';

  return (
    <div className="relative h-full w-full overflow-hidden">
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
        className={`studio-dot-grid relative h-full w-full touch-none select-none overflow-hidden ${stageCursorClass}`}
      >
        <div
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: '0 0',
          }}
          className="absolute inset-0"
        >
          {/* Smooth Cubic Bézier Curves Connecting Parent -> Child */}
          <svg className="pointer-events-none absolute inset-0 h-[4000px] w-[4000px] overflow-visible">
            {nodes.map((node) => {
              if (!node.parentId) return null;
              const parent = nodeMap.get(node.parentId);
              if (!parent) return null;
              const x1 = parent.x + (parent.parentId === null ? 224 : 210);
              const y1 = parent.y + 26;
              const x2 = node.x;
              const y2 = node.y + 24;
              const mx = (x1 + x2) / 2;
              const style = NODE_STYLE[node.color] ?? NODE_STYLE.cobalt;
              const isHighlighted =
                hoveredNodeId === node.id ||
                hoveredNodeId === parent.id ||
                selectedNodeId === node.id ||
                selectedNodeId === parent.id;
              return (
                <path
                  key={`edge_${node.id}`}
                  d={`M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`}
                  fill="none"
                  stroke={style.stroke}
                  strokeWidth={isHighlighted ? 3 : 2}
                  opacity={isHighlighted ? 0.98 : 0.65}
                  className="transition-all duration-150"
                />
              );
            })}
          </svg>

          {/* Interactive Mindmap Node Cards with DIRECT INLINE EDITING */}
          {nodes.map((node) => {
            const isRoot = node.parentId === null;
            const isSelected = selectedNodeId === node.id;
            const isEditing = editingId === node.id;
            const isDragging = draggingNodeId === node.id;
            const style = NODE_STYLE[node.color] ?? NODE_STYLE.cobalt;
            const linkedCount = flashcards.filter((f) => f.linkedNodeId === node.id).length;

            return (
              <div
                key={node.id}
                onMouseEnter={() => setHoveredNodeId(node.id)}
                onMouseLeave={() => setHoveredNodeId((cur) => (cur === node.id ? null : cur))}
                onPointerDown={(e) => {
                  if (isEditing) {
                    e.stopPropagation();
                    return;
                  }
                  if (mode === 'pan') return;
                  e.stopPropagation();
                  if (editingId && editingId !== node.id) {
                    commitNodeEdit();
                  }
                  onSelectNode(node.id);
                  setDraggingNodeId(node.id);
                  dragNodeRef.current = {
                    id: node.id,
                    ptrX: e.clientX,
                    ptrY: e.clientY,
                    origX: node.x,
                    origY: node.y,
                  };
                  try {
                    stageRef.current?.setPointerCapture(e.pointerId);
                  } catch {
                    // ignore
                  }
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  startInlineEdit(node, 'label');
                }}
                onBlur={(e) => {
                  if (!isEditing) return;
                  const nextFocused = e.relatedTarget as Node | null;
                  if (nextFocused && e.currentTarget.contains(nextFocused)) return;
                  commitNodeEdit();
                }}
                style={{
                  left: node.x,
                  top: node.y,
                  width: isEditing ? (isRoot ? 256 : 244) : isRoot ? 224 : 210,
                }}
                className={`group absolute rounded-xl border px-3.5 py-2.5 transition-all duration-150 ${
                  isEditing
                    ? 'z-30 cursor-text select-text ring-2 ring-[var(--accent-cobalt)] shadow-xl'
                    : mode === 'pan'
                      ? 'cursor-grab'
                      : 'cursor-move'
                } ${style.box} ${
                  isDragging
                    ? 'z-30 scale-[1.02] ring-2 ring-[var(--accent-cobalt)] shadow-xl'
                    : isSelected && !isEditing
                      ? 'z-20 ring-2 ring-[var(--accent-cobalt)] ring-offset-2 ring-offset-[var(--bg-canvas)] shadow-md'
                      : !isEditing
                        ? 'shadow-xs hover:z-10 hover:-translate-y-0.5 hover:shadow-lg hover:ring-2 hover:ring-[var(--accent-cobalt)]/50'
                        : ''
                }`}
              >
                {isEditing ? (
                  <div className="space-y-1.5" onPointerDown={(e) => e.stopPropagation()}>
                    <input
                      ref={titleInputRef}
                      value={editLabel}
                      onChange={(e) => setEditLabel(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Tab') {
                          e.preventDefault();
                          e.stopPropagation();
                          spawnChildNode(node, true);
                        } else if (e.key === 'Enter') {
                          e.preventDefault();
                          e.stopPropagation();
                          spawnSiblingNode(node, true);
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          e.stopPropagation();
                          commitNodeEdit();
                        }
                      }}
                      placeholder="Concept title..."
                      className={`w-full rounded-md border px-1.5 py-0.5 font-display leading-snug focus:outline-none ${
                        isRoot
                          ? 'border-white/25 bg-white/10 text-[14.5px] font-extrabold text-white placeholder:text-white/60 focus:border-white/60'
                          : 'border-[var(--accent-cobalt)]/40 bg-surface/90 text-[12.5px] font-bold text-primary placeholder:text-muted focus:border-[var(--accent-cobalt)]'
                      }`}
                    />
                    <textarea
                      ref={notesInputRef}
                      rows={2}
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Tab') {
                          e.preventDefault();
                          e.stopPropagation();
                          spawnChildNode(node, true);
                        } else if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          e.stopPropagation();
                          spawnSiblingNode(node, true);
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          e.stopPropagation();
                          commitNodeEdit();
                        }
                      }}
                      placeholder="Write note directly here..."
                      className={`w-full resize-none rounded-md border px-1.5 py-1 text-[11px] leading-snug focus:outline-none ${
                        isRoot
                          ? 'border-white/20 bg-white/10 text-white/95 placeholder:text-white/55 focus:border-white/50'
                          : 'border-subtle bg-surface/85 text-secondary placeholder:text-muted focus:border-[var(--accent-cobalt)]'
                      }`}
                    />

                    {/* Visible Inline Keybinds Hint Bar Directly Under Editing Node */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5 font-mono text-[9.5px] opacity-90">
                      <span
                        className={`inline-flex items-center gap-1 rounded px-1 py-0.5 ${
                          isRoot ? 'bg-white/15 text-white' : 'bg-surface/90 text-primary ring-1 ring-[var(--border-subtle)]'
                        }`}
                      >
                        <strong>Tab</strong> {translate(language, 'mindmap.keyChild')}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded px-1 py-0.5 ${
                          isRoot ? 'bg-white/15 text-white' : 'bg-surface/90 text-primary ring-1 ring-[var(--border-subtle)]'
                        }`}
                      >
                        <strong>Enter</strong> {translate(language, 'mindmap.keySibling')}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded px-1 py-0.5 ${
                          isRoot ? 'bg-white/15 text-white' : 'bg-surface/90 text-primary ring-1 ring-[var(--border-subtle)]'
                        }`}
                      >
                        <strong>Esc</strong> {translate(language, 'mindmap.keyDone')}
                      </span>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-start justify-between gap-1.5" data-no-translate="true">
                      <div
                        className={`font-display leading-snug ${
                          isRoot ? 'text-[14.5px] font-extrabold' : 'text-[12.5px] font-bold'
                        }`}
                      >
                        {node.label}
                      </div>
                      {mode === 'select' && (
                        <GripVertical
                          className={`mt-0.5 h-3.5 w-3.5 shrink-0 transition-opacity ${
                            isDragging || isSelected
                              ? 'opacity-80'
                              : 'opacity-0 group-hover:opacity-65'
                          }`}
                        />
                      )}
                    </div>
                    {node.notes && (
                      <p
                        data-no-translate="true"
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          startInlineEdit(node, 'notes');
                        }}
                        className={`mt-0.5 line-clamp-3 text-[11px] ${
                          isRoot ? 'text-white/80' : 'opacity-80'
                        }`}
                      >
                        {node.notes}
                      </p>
                    )}
                    {linkedCount > 0 && (
                      <div className="mt-1.5 inline-flex items-center gap-1 rounded-md bg-surface/80 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-cobalt)]">
                        <Layers className="h-2.5 w-2.5" />
                        <span>
                          {linkedCount} card{linkedCount === 1 ? '' : 's'}
                        </span>
                      </div>
                    )}

                    {/* Subtle Floating Keybind Pill below Selected Node */}
                    {isSelected && (
                      <div className="pointer-events-none absolute -bottom-7 left-0 flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-subtle bg-surface/95 px-2 py-0.5 font-mono text-[9.5px] text-secondary shadow-sm">
                        <span>
                          <strong className="text-primary">Tab</strong>{' '}
                          {translate(language, 'mindmap.keyChild')}
                        </span>
                        <span>·</span>
                        <span>
                          <strong className="text-primary">Enter</strong>{' '}
                          {translate(language, 'mindmap.keySibling')}
                        </span>
                        <span>·</span>
                        <span>
                          <strong className="text-primary">2×</strong>{' '}
                          {translate(language, 'mindmap.keyEdit')}
                        </span>
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Selected Node Inspector (Direct Inline Editing — NO Popup Windows!) */}
      {selectedNode && (
        <div className="axiom-panel absolute right-4 top-4 z-20 w-[290px] space-y-3 p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--accent-cobalt)]">
                {translate(language, 'mindmap.selectedNode')}
              </div>
              <input
                value={selectedNode.label}
                onChange={(e) =>
                  onChangeNodes(
                    nodes.map((n) =>
                      n.id === selectedNode.id ? { ...n, label: e.target.value } : n
                    )
                  )
                }
                onKeyDown={(e) => {
                  if (e.key === 'Tab') {
                    e.preventDefault();
                    spawnChildNode(selectedNode, false);
                  } else if (e.key === 'Enter') {
                    e.preventDefault();
                    spawnSiblingNode(selectedNode, false);
                  }
                }}
                className="mt-0.5 w-full rounded-lg border border-transparent bg-transparent px-1 py-0.5 font-display text-[14.5px] font-bold text-primary transition-colors hover:border-subtle focus:border-[var(--accent-cobalt)] focus:bg-canvas focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => onSelectNode(null)}
              className="rounded p-1 text-muted hover:text-primary"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <textarea
            rows={2}
            value={selectedNode.notes || ''}
            onChange={(e) =>
              onChangeNodes(
                nodes.map((n) =>
                  n.id === selectedNode.id ? { ...n, notes: e.target.value } : n
                )
              )
            }
            placeholder={translate(language, 'mindmap.notePlaceholder')}
            className="w-full resize-none rounded-xl border border-subtle bg-canvas p-2.5 text-[12px] leading-relaxed text-secondary placeholder:text-muted focus:border-[var(--accent-cobalt)] focus:text-primary focus:outline-none"
          />

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => spawnChildNode(selectedNode, false)}
              className="flex items-center justify-center gap-1 rounded-xl border border-subtle bg-canvas py-1.5 text-[11.5px] font-semibold text-primary hover:border-strong"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{translate(language, 'mindmap.addChild')} (Tab)</span>
            </button>
            <button
              type="button"
              onClick={() => spawnSiblingNode(selectedNode, false)}
              className="flex items-center justify-center gap-1 rounded-xl border border-subtle bg-canvas py-1.5 text-[11.5px] font-semibold text-primary hover:border-strong"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{translate(language, 'mindmap.addSibling')} (↵)</span>
            </button>
          </div>

          <div className="flex items-center justify-between gap-1.5">
            <button
              type="button"
              disabled={expandingNode}
              onClick={() => onAiExpandNode(selectedNode)}
              className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-[var(--accent-cobalt)] py-1.5 text-[11.5px] font-semibold text-white hover:opacity-95 disabled:opacity-50"
            >
              {expandingNode ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              <span>{translate(language, 'mindmap.aiExpand')}</span>
            </button>
            <button
              type="button"
              onClick={() => onCreateFlashcardFromNode(selectedNode)}
              className="flex-1 rounded-xl border border-subtle bg-surface py-1.5 text-[11.5px] font-semibold text-[var(--accent-cobalt)] hover:border-[var(--accent-cobalt)]"
            >
              + {translate(language, 'studio.flashcards')}
            </button>
            {selectedNode.parentId !== null && (
              <button
                type="button"
                onClick={() => handleDeleteNodeSubtree(selectedNode.id)}
                className="rounded-xl border border-subtle bg-surface p-1.5 text-muted hover:text-[var(--accent-rose)]"
                title="Delete node & children"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Linked Flashcard Preview */}
          {linkedFlashcard && (
            <div className="rounded-xl border border-subtle bg-canvas p-3">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-primary">
                <Layers className="h-3.5 w-3.5 text-[var(--accent-cobalt)]" />
                <span>Flashcard Preview</span>
              </div>
              <p className="mt-1.5 text-[12px] leading-snug text-secondary">
                {linkedFlashcard.front}
              </p>
              <button
                type="button"
                onClick={() => onStudyFlashcard(linkedFlashcard.id)}
                className="mt-2.5 w-full rounded-lg border border-strong bg-surface py-1.5 text-[11.5px] font-semibold text-primary hover:bg-elevated"
              >
                Study This Node
              </button>
            </div>
          )}
        </div>
      )}

      {/* Bottom Floating Mindmap Toolbar with Visible Keybind Hints */}
      <div className="absolute bottom-3 left-1/2 z-20 flex max-w-[calc(100%-24px)] -translate-x-1/2 items-center gap-1 overflow-x-auto rounded-2xl border border-subtle bg-surface/95 px-2.5 py-1.5 shadow-lg backdrop-blur-md">
        <button
          type="button"
          onClick={() => setMode('select')}
          title="Select & Drag Nodes"
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
            mode === 'select'
              ? 'bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]'
              : 'text-secondary hover:bg-elevated hover:text-primary'
          }`}
        >
          <MousePointer2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => setMode('pan')}
          title="Pan Mindmap"
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
            mode === 'pan'
              ? 'bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]'
              : 'text-secondary hover:bg-elevated hover:text-primary'
          }`}
        >
          <Hand className="h-4 w-4" />
        </button>

        <span className="mx-1 h-5 w-px shrink-0 bg-[var(--border-subtle)]" />

        <button
          type="button"
          onClick={() => {
            const target = selectedNode ?? nodes[0];
            if (target) spawnChildNode(target, false);
          }}
          className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-1.5 text-[12px] font-semibold text-primary hover:bg-elevated"
          title="Add child node (Tab)"
        >
          <Plus className="h-3.5 w-3.5 shrink-0 text-[var(--accent-cobalt)]" />
          <span className="hidden sm:inline">{translate(language, 'mindmap.addNode')}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onChangeNodes(layoutMindmapTree(nodes));
            setPan({ x: 30, y: 20 });
            setZoom(0.92);
          }}
          className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-1.5 text-[12px] font-semibold text-secondary hover:bg-elevated hover:text-primary"
          title="Auto-arrange mindmap neatly"
        >
          <LayoutTemplate className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden sm:inline">{translate(language, 'mindmap.autoLayout')}</span>
        </button>

        <span className="mx-1 hidden h-5 w-px shrink-0 bg-[var(--border-subtle)] xl:block" />

        {/* Always-Visible Shortcut Legend */}
        <div className="hidden shrink-0 items-center gap-2 whitespace-nowrap px-1.5 font-mono text-[10.5px] text-muted xl:flex">
          <span>
            <kbd className="rounded border border-subtle bg-canvas px-1 py-0.5 text-[10px] font-bold text-primary">
              Tab
            </kbd>{' '}
            {translate(language, 'mindmap.keyChild')}
          </span>
          <span>
            <kbd className="rounded border border-subtle bg-canvas px-1 py-0.5 text-[10px] font-bold text-primary">
              Enter
            </kbd>{' '}
            {translate(language, 'mindmap.keySibling')}
          </span>
        </div>

        <span className="mx-1 h-5 w-px shrink-0 bg-[var(--border-subtle)]" />

        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.45, Number((z - 0.1).toFixed(2))))}
          className="flex h-8 w-7 items-center justify-center rounded-lg text-secondary hover:bg-elevated hover:text-primary"
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => {
            setZoom(0.92);
            setPan({ x: 30, y: 20 });
          }}
          className="rounded-lg px-1.5 py-1 font-mono text-[11px] font-semibold text-secondary hover:bg-elevated"
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.1).toFixed(2))))}
          className="flex h-8 w-7 items-center justify-center rounded-lg text-secondary hover:bg-elevated hover:text-primary"
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
