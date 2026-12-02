import { AnimatePresence, motion } from 'framer-motion';
import {
  Award,
  BookMarked,
  BookOpen,
  CalendarDays,
  CheckSquare,
  CornerDownLeft,
  FolderKanban,
  LayoutDashboard,
  MessageSquare,
  Moon,
  Palette,
  PanelLeft,
  Play,
  Plus,
  Search,
  Settings,
  Sparkles,
  Sun,
  Timer,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useCampusStore } from '../store/useCampusStore';
import { COLOR_PALETTES } from '../utils/palettes';

interface PaletteItem {
  id: string;
  group: string;
  label: string;
  sublabel?: string;
  icon: typeof LayoutDashboard;
  run: () => void;
}

export function CommandPalette() {
  const {
    commandPaletteOpen,
    setCommandPaletteOpen,
    theme,
    toggleTheme,
    setPalette,
    navigate,
    openAiDrawer,
    setSettingsOpen,
    setActiveNoteId,
    setActiveLibraryItemId,
    setActiveChatId,
    setActiveStudioId,
    triggerQuickAction,
    focusRunning,
    setFocusRunning,
    sidebarMode,
    toggleSidebarRail,
    notes,
    myProjects,
    myLibrary,
    tasks,
    chatRooms,
    studios,
  } = useCampusStore();

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen(!commandPaletteOpen);
      } else if (e.key === 'Escape' && commandPaletteOpen) {
        setCommandPaletteOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [commandPaletteOpen, setCommandPaletteOpen]);

  useEffect(() => {
    if (commandPaletteOpen) {
      setQuery('');
      setSelectedIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [commandPaletteOpen]);

  const actions = useMemo<PaletteItem[]>(() => {
    const closeAnd = (fn: () => void) => () => {
      setCommandPaletteOpen(false);
      fn();
    };

    const list: PaletteItem[] = [
      { id: 'nav-cmd', group: 'Pages', label: 'Dashboard', sublabel: 'Overview, tasks, notes, community & planner', icon: LayoutDashboard, run: closeAnd(() => navigate('command')) },
      { id: 'nav-studio', group: 'Pages', label: 'Studio (Whiteboard, Mindmap & Flashcards)', sublabel: 'Visual study canvas, AI mindmaps & active recall grading', icon: Palette, run: closeAnd(() => navigate('studio')) },
      { id: 'nav-comm', group: 'Pages', label: 'Rooms (Study Rooms, Friends & Calls)', sublabel: 'Public & private subject rooms, friends, DMs & live voice/video calls', icon: Users, run: closeAnd(() => navigate('rooms')) },
      { id: 'nav-msg', group: 'Pages', label: 'Rooms → Direct Messages', sublabel: 'Real-time DMs, voice/video calls, photos & @ai tutor', icon: MessageSquare, run: closeAnd(() => navigate('rooms')) },
      { id: 'nav-lib', group: 'Pages', label: 'My Library (Shelf & Campus)', sublabel: 'PDFs, guides, clips & reader', icon: BookOpen, run: closeAnd(() => navigate('library')) },
      { id: 'nav-cal', group: 'Pages', label: 'Calendar & Weekly Timetable', sublabel: 'Month, Week, Class Timetable & .ics export', icon: CalendarDays, run: closeAnd(() => navigate('calendar')) },
      { id: 'nav-notes', group: 'Pages', label: 'Subjects & Notes', sublabel: 'Subject grid & full-screen Markdown studio', icon: BookMarked, run: closeAnd(() => navigate('notes')) },
      { id: 'nav-proj', group: 'Pages', label: 'Project Vault', sublabel: 'Manage projects & portfolio visibility', icon: FolderKanban, run: closeAnd(() => navigate('projects')) },
      { id: 'nav-prof', group: 'Pages', label: 'My Portfolio & Student Profile', sublabel: 'Public showcase & Print-to-PDF export', icon: Award, run: closeAnd(() => navigate('profile')) },
      { id: 'act-ai', group: 'Actions', label: 'Open akademiai Co-Pilot (⌘J)', sublabel: 'Ask questions, hold Ctrl+Shift+G for voice, or edit workspace', icon: Sparkles, run: closeAnd(() => openAiDrawer()) },
      { id: 'act-focus', group: 'Actions', label: focusRunning ? 'Pause Focus Sprint Timer' : 'Start 25m Focus Sprint Timer', sublabel: 'Stays pinned in your sidebar rail across every tab', icon: focusRunning ? Timer : Play, run: closeAnd(() => setFocusRunning(!focusRunning)) },
      { id: 'act-new-note', group: 'Actions', label: 'Create New Study Note', sublabel: 'Open a blank Markdown + KaTeX note in Subjects & Notes', icon: Plus, run: closeAnd(() => triggerQuickAction('new_note')) },
      { id: 'act-new-event', group: 'Actions', label: 'Schedule New Calendar Event', sublabel: 'Jump to Calendar & open event creator', icon: Plus, run: closeAnd(() => triggerQuickAction('new_event')) },
      { id: 'act-rail', group: 'Actions', label: 'Toggle Slim / Expanded Sidebar Rail (Ctrl+\\)', sublabel: 'Switch between full-bleed 64px icon rail and 224px sidebar', icon: PanelLeft, run: closeAnd(() => toggleSidebarRail(sidebarMode === 'slim')) },
      { id: 'act-diag', group: 'Actions', label: 'Open Preferences', sublabel: 'Appearance, color palettes & account', icon: Settings, run: closeAnd(() => setSettingsOpen(true)) },
      { id: 'act-theme', group: 'Actions', label: `Switch to ${theme === 'light' ? 'Dark' : 'Light'} Mode`, icon: theme === 'light' ? Moon : Sun, run: closeAnd(() => toggleTheme()) },
      ...COLOR_PALETTES.map((p) => ({
        id: `pal-${p.id}`,
        group: 'Color Palettes',
        label: `Palette ${p.badge === '0' ? 'Original' : p.badge}: ${p.name}`,
        sublabel: p.subtitle,
        icon: Palette,
        run: closeAnd(() => setPalette(p.id)),
      })),
    ];

    notes.slice(0, 8).forEach((n) => {
      list.push({
        id: `note-${n.id}`,
        group: 'Your Notes',
        label: n.title,
        sublabel: n.tags.map((t) => `#${t}`).join(' '),
        icon: BookMarked,
        run: closeAnd(() => {
          setActiveNoteId(n.id);
          navigate('notes');
        }),
      });
    });

    myLibrary.slice(0, 6).forEach((item) => {
      list.push({
        id: `lib-${item.id}`,
        group: 'Your Library',
        label: item.title,
        sublabel: `${item.category} · ${item.resourceType.replace('_', ' ')}`,
        icon: BookOpen,
        run: closeAnd(() => {
          setActiveLibraryItemId(item.id);
          navigate('library');
        }),
      });
    });

    myProjects.slice(0, 6).forEach((p) => {
      list.push({
        id: `proj-${p.id}`,
        group: 'Your Projects',
        label: p.title,
        sublabel: `${p.status} · ${p.category}`,
        icon: FolderKanban,
        run: closeAnd(() => navigate('projects')),
      });
    });

    tasks.slice(0, 6).forEach((t) => {
      list.push({
        id: `task-${t.id}`,
        group: 'Tasks',
        label: t.title,
        sublabel: `${t.status.toUpperCase()} · ${t.priority}${t.dueDate ? ` · Due ${t.dueDate}` : ''}`,
        icon: CheckSquare,
        run: closeAnd(() => navigate('command')),
      });
    });

    chatRooms.slice(0, 6).forEach((r) => {
      list.push({
        id: `chat-${r.id}`,
        group: 'Study Rooms & DMs',
        label: r.name,
        sublabel: r.lastMessageText,
        icon: MessageSquare,
        run: closeAnd(() => {
          setActiveChatId(r.id);
          navigate('chat');
        }),
      });
    });

    studios.slice(0, 6).forEach((st) => {
      list.push({
        id: `studio-${st.id}`,
        group: 'Visual Studios & Decks',
        label: st.title,
        sublabel: `${st.subjectName} · ${(st.flashcards || []).length} flashcards · ${(st.mindmapNodes || []).length} nodes`,
        icon: Palette,
        run: closeAnd(() => {
          setActiveStudioId(st.id);
          navigate('studio');
        }),
      });
    });

    return list;
  }, [
    notes,
    myLibrary,
    myProjects,
    tasks,
    chatRooms,
    studios,
    theme,
    focusRunning,
    sidebarMode,
    navigate,
    openAiDrawer,
    setActiveChatId,
    setActiveLibraryItemId,
    setActiveNoteId,
    setActiveStudioId,
    setCommandPaletteOpen,
    setSettingsOpen,
    setFocusRunning,
    toggleSidebarRail,
    triggerQuickAction,
    toggleTheme,
    setPalette,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.group.toLowerCase().includes(q) ||
        (a.sublabel?.toLowerCase().includes(q) ?? false)
    );
  }, [actions, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((i) => (filtered.length ? (i + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((i) => (filtered.length ? (i - 1 + filtered.length) % filtered.length : 0));
    } else if (e.key === 'Enter' && filtered[selectedIndex]) {
      e.preventDefault();
      filtered[selectedIndex].run();
    }
  };

  return (
    <AnimatePresence>
      {commandPaletteOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="no-print fixed inset-0 z-50 flex items-start justify-center bg-black/45 px-4 pt-[12vh] backdrop-blur-[2px]"
          onClick={() => setCommandPaletteOpen(false)}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -8 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            className="axiom-panel w-full max-w-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-subtle px-4 py-3">
              <Search className="h-4 w-4 text-muted" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={onKeyDown}
                placeholder="Jump to any page, note, project, library item, or study room..."
                className="w-full bg-transparent text-[14px] text-primary placeholder:text-muted focus:outline-none"
              />
              <kbd className="rounded border border-subtle bg-elevated px-1.5 py-0.5 font-mono text-[10px] text-muted">
                ESC
              </kbd>
            </div>

            <div className="max-h-[380px] overflow-y-auto p-2">
              {filtered.length === 0 ? (
                <div className="py-10 text-center text-[13px] text-secondary">
                  No results for "{query}".
                </div>
              ) : (
                filtered.map((item, idx) => {
                  const Icon = item.icon;
                  const active = idx === selectedIndex;
                  const showHeader = idx === 0 || filtered[idx - 1].group !== item.group;
                  return (
                    <div key={item.id}>
                      {showHeader && (
                        <div className="px-2.5 pb-1 pt-2.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-muted">
                          {item.group}
                        </div>
                      )}
                      <button
                        onMouseEnter={() => setSelectedIndex(idx)}
                        onClick={item.run}
                        className={`flex w-full items-center justify-between gap-3 rounded-[9px] px-2.5 py-2 text-left transition-colors ${
                          active
                            ? 'bg-[var(--accent-cobalt-soft)] text-primary'
                            : 'text-secondary hover:bg-elevated'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Icon
                            className={`h-4 w-4 shrink-0 ${
                              active ? 'text-[var(--accent-cobalt)]' : 'text-muted'
                            }`}
                          />
                          <div className="min-w-0">
                            <div className="truncate text-[13px] font-medium text-primary">
                              {item.label}
                            </div>
                            {item.sublabel && (
                              <div className="truncate text-[11.5px] text-muted">
                                {item.sublabel}
                              </div>
                            )}
                          </div>
                        </div>
                        {active && (
                          <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-[var(--accent-cobalt)]" />
                        )}
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            <div className="flex items-center justify-between border-t border-subtle bg-elevated/60 px-4 py-2 font-mono text-[10.5px] text-muted">
              <span>↑↓ Navigate · ↵ Open · Esc Close</span>
              <span>akademiai</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
