import { motion } from 'framer-motion';
import {
  ArrowRight,
  BookMarked,
  BookOpen,
  CalendarClock,
  CalendarDays,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  Flag,
  Flame,
  FolderKanban,
  Layers,
  MessageSquare,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  addTask,
  deleteTask,
  todayYMD,
  toMillis,
  updateTask,
} from '../../services/firestoreService';
import { useCampusStore } from '../../store/useCampusStore';
import type { DayOfWeek, TaskPriority, TaskStatus } from '../../types';
import { getLanguageSpec, translate } from '../../utils/i18n';
import { SUBJECT_COLOR_STYLES } from '../../utils/subjectColors';

const JS_DAY_TO_DOW: DayOfWeek[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const SHORT_DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function formatYMD(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getIsoWeekNumber(date: Date): number {
  const tmp = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = tmp.getUTCDay() || 7;
  tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
  return Math.ceil(((tmp.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

function stripMarkdownPreview(md: string): string {
  return md
    .replace(/\$\$[\s\S]*?\$\$/g, ' [formula] ')
    .replace(/\$[^$\n]+\$/g, ' ')
    .replace(/^\|.*\|$/gm, ' ')
    .replace(/^#+\s*/gm, '')
    .replace(/[*_`~>#|-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatHumanDueDate(ymd: string, todayYmd: string, locale: string): string {
  if (ymd === todayYmd) return 'Today';
  const [ty, tm, td] = todayYmd.split('-').map(Number);
  const tDate = new Date(ty, (tm || 1) - 1, td || 1, 12, 0, 0);
  const [y, m, d] = ymd.split('-').map(Number);
  const target = new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
  const diffDays = Math.round((target.getTime() - tDate.getTime()) / 86_400_000);
  if (diffDays === 1) return 'Tomorrow';
  if (diffDays === -1) return 'Yesterday';
  return target.toLocaleDateString(locale, { month: 'short', day: 'numeric' });
}

export function CommandCenter() {
  const {
    authUid,
    userProfile,
    language,
    subjects,
    notes,
    tasks,
    events,
    timetable,
    studios,
    myProjects,
    chatRooms,
    posts,
    navigate,
    openAiDrawer,
    setActiveNoteId,
    setActiveSubjectFilterId,
    setActiveChatId,
    setActiveStudioId,
    pendingQuickAction,
    clearPendingQuickAction,
    focusSecondsLeft,
    focusRunning,
    setFocusRunning,
    resetFocusTimer,
    pushToast,
  } = useCampusStore();

  const tasksCardRef = useRef<HTMLDivElement>(null);

  const today = todayYMD();
  const locale = getLanguageSpec(language).speechLocale;

  // To-Do Task card tabs, quick-add & inline-edit state
  const [taskTab, setTaskTab] = useState<'all' | TaskStatus>('all');
  const [addingTask, setAddingTask] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskPriority, setNewTaskPriority] = useState<TaskPriority>('medium');
  const [newTaskDue, setNewTaskDue] = useState('');
  const [newTaskSubjectId, setNewTaskSubjectId] = useState('');
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editTaskTitle, setEditTaskTitle] = useState('');
  const [editTaskDue, setEditTaskDue] = useState('');

  // Interactive My Planner 7-day strip state
  const [plannerWeekOffset, setPlannerWeekOffset] = useState(0);
  const [selectedYmd, setSelectedYmd] = useState(today);

  // Consume "+ New -> New Task" quick action from Top Bar
  useEffect(() => {
    if (pendingQuickAction === 'new_task') {
      setAddingTask(true);
      clearPendingQuickAction();
      window.setTimeout(() => {
        tasksCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 60);
    }
  }, [pendingQuickAction, clearPendingQuickAction]);

  const openTasks = useMemo(() => tasks.filter((t) => t.status !== 'done'), [tasks]);

  const upcomingDeadlinesCount = useMemo(() => {
    const taskDue = openTasks.filter((t) => t.dueDate && t.dueDate >= today).length;
    const evDue = events.filter((e) => !e.completed && e.date >= today).length;
    return taskDue + evDue;
  }, [openTasks, events, today]);

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const noteCountBySubject = useMemo(() => {
    const map = new Map<string, number>();
    notes.forEach((n) => map.set(n.subjectId, (map.get(n.subjectId) ?? 0) + 1));
    return map;
  }, [notes]);

  const filteredTasks = useMemo(() => {
    const list = taskTab === 'all' ? tasks : tasks.filter((t) => t.status === taskTab);
    return [...list].sort((a, b) => {
      if (a.status === 'done' && b.status !== 'done') return 1;
      if (a.status !== 'done' && b.status === 'done') return -1;
      if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
      if (a.dueDate) return -1;
      if (b.dueDate) return 1;
      return 0;
    });
  }, [tasks, taskTab]);

  // 7-day week array starting Sunday for My Planner
  const plannerWeekDays = useMemo(() => {
    const base = new Date();
    base.setHours(12, 0, 0, 0);
    base.setDate(base.getDate() - base.getDay() + plannerWeekOffset * 7);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(base);
      d.setDate(base.getDate() + i);
      return {
        date: d,
        ymd: formatYMD(d),
        dayNum: d.getDate(),
        letter: SHORT_DAY_LETTERS[i],
        dow: JS_DAY_TO_DOW[i],
      };
    });
  }, [plannerWeekOffset]);

  const selectedDateObj = useMemo(() => {
    const [y, m, d] = selectedYmd.split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
  }, [selectedYmd]);

  const selectedDow = JS_DAY_TO_DOW[selectedDateObj.getDay()];

  // Combined schedule for the selected planner date
  const selectedDayAgenda = useMemo(() => {
    const slots = timetable
      .filter((s) => s.dayOfWeek === selectedDow)
      .map((s) => ({
        id: `tt_${s.id}`,
        title: s.subjectName,
        time: `${s.startTime} – ${s.endTime}`,
        meta: s.roomOrLink || 'Class Timetable',
        color: s.color,
        sortKey: s.startTime,
      }));

    const dayEvents = events
      .filter((e) => e.date === selectedYmd)
      .map((e) => ({
        id: `ev_${e.id}`,
        title: e.title,
        time: `${e.startTime} – ${e.endTime}`,
        meta: e.category === 'focus_block' ? 'Study Session' : e.category.replace('_', ' '),
        color:
          e.category === 'exam' || e.category === 'university_deadline'
            ? ('orange' as const)
            : ('cobalt' as const),
        sortKey: e.startTime,
      }));

    return [...slots, ...dayEvents].sort((a, b) => a.sortKey.localeCompare(b.sortKey));
  }, [timetable, events, selectedDow, selectedYmd]);

  const datesWithItems = useMemo(() => {
    const set = new Set<string>();
    events.forEach((e) => set.add(e.date));
    tasks.forEach((t) => {
      if (t.dueDate && t.status !== 'done') set.add(t.dueDate);
    });
    return set;
  }, [events, tasks]);

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUid || !newTaskTitle.trim()) return;
    try {
      await addTask(authUid, {
        title: newTaskTitle.trim(),
        status: 'todo',
        priority: newTaskPriority,
        dueDate: newTaskDue || null,
        subjectId: newTaskSubjectId || null,
        projectId: null,
      });
      setNewTaskTitle('');
      setNewTaskDue('');
      setNewTaskSubjectId('');
      setAddingTask(false);
    } catch (err) {
      pushToast({
        title: 'Could not save task',
        detail: err instanceof Error ? err.message : 'Please check your connection and try again.',
        tone: 'error',
      });
    }
  };

  const handleToggleTaskDone = async (id: string, currentStatus: TaskStatus) => {
    if (!authUid) return;
    const next: TaskStatus = currentStatus === 'done' ? 'todo' : 'done';
    await updateTask(authUid, id, { status: next });
  };

  const handleCycleStatus = async (id: string, currentStatus: TaskStatus) => {
    if (!authUid) return;
    const next: TaskStatus =
      currentStatus === 'todo' ? 'doing' : currentStatus === 'doing' ? 'done' : 'todo';
    await updateTask(authUid, id, { status: next });
  };

  const handleSaveTaskEdit = async (taskId: string) => {
    if (!authUid) return;
    const clean = editTaskTitle.trim();
    if (clean) {
      await updateTask(authUid, taskId, {
        title: clean,
        dueDate: editTaskDue || null,
      });
    }
    setEditingTaskId(null);
  };

  // RevisionDojo-style live mastery & resume target
  const studyMomentum = useMemo(() => {
    const allCards = studios.flatMap((s) => s.flashcards || []);
    const mastered = allCards.filter((c) => c.mastery === 'mastered').length;
    const masteryPct = allCards.length > 0 ? Math.round((mastered / allCards.length) * 100) : 0;
    const latestStudio = studios[0] ?? null;
    const latestNote = notes[0] ?? null;
    return {
      totalCards: allCards.length,
      masteredCards: mastered,
      masteryPct,
      streak: Math.max(1, userProfile?.streakDays || 1),
      latestStudio,
      latestNote,
    };
  }, [studios, notes, userProfile?.streakDays]);

  const greetingText = useMemo(() => {
    const hr = new Date().getHours();
    const first = (userProfile?.name || '').trim().split(/\s+/)[0];
    const part = hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
    return first ? `${part}, ${first}` : part;
  }, [userProfile?.name]);

  const overviewStats = [
    {
      label: translate(language, 'dashboard.openTasks'),
      value: openTasks.length,
      icon: CheckSquare,
      circleBg: 'bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]',
      onClick: () => setTaskTab('todo'),
    },
    {
      label: translate(language, 'dashboard.upcomingDeadlines'),
      value: upcomingDeadlinesCount,
      icon: CalendarClock,
      circleBg: 'bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]',
      onClick: () => navigate('calendar'),
    },
    {
      label: translate(language, 'notes.subjects'),
      value: subjects.length,
      icon: BookOpen,
      circleBg: 'bg-[var(--accent-violet-soft)] text-[var(--accent-violet)]',
      onClick: () => navigate('notes'),
    },
    {
      label: translate(language, 'notes.notes'),
      value: notes.length,
      icon: FileText,
      circleBg: 'bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)]',
      onClick: () => navigate('notes'),
    },
    {
      label: translate(language, 'nav.projects'),
      value: myProjects.length,
      icon: FolderKanban,
      circleBg: 'bg-[var(--accent-rose-soft)] text-[var(--accent-rose)]',
      onClick: () => navigate('projects'),
    },
  ];

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 px-4 py-6 pb-14 sm:px-7">
      {/* Page Title Bar + Study Momentum Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-[24px] font-extrabold tracking-tight text-primary">
            {greetingText}
          </h1>
          <p className="mt-0.5 text-[13px] text-secondary">
            {new Date().toLocaleDateString(locale, {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
            })}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Interactive Cross-Tab Pomodoro Focus Sprint */}
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-subtle bg-surface px-2.5 py-1 text-[12px] font-semibold text-primary shadow-2xs">
            <Timer className="h-3.5 w-3.5 text-[var(--accent-cobalt)]" />
            <span className="font-mono tabular-nums">
              {`${String(Math.floor(Math.max(0, focusSecondsLeft) / 60)).padStart(2, '0')}:${String(
                Math.max(0, focusSecondsLeft) % 60
              ).padStart(2, '0')}`}
            </span>
            <button
              type="button"
              onClick={() => setFocusRunning(!focusRunning)}
              title={focusRunning ? 'Pause Focus Sprint' : 'Start 25m Focus Sprint'}
              className="flex h-6 w-6 items-center justify-center rounded-lg bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)] transition-colors hover:bg-[var(--accent-cobalt)] hover:text-white"
            >
              {focusRunning ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            </button>
            <button
              type="button"
              onClick={() => resetFocusTimer()}
              title="Reset Focus Timer"
              className="flex h-6 w-6 items-center justify-center rounded-lg text-muted hover:bg-elevated hover:text-primary"
            >
              <RotateCcw className="h-3 w-3" />
            </button>
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-xl border border-subtle bg-surface px-3 py-1.5 text-[12px] font-semibold text-primary shadow-2xs">
            <Flame className="h-3.5 w-3.5 text-[var(--accent-orange)]" />
            <span className="tabular-nums">{studyMomentum.streak}d streak</span>
          </div>

          {studyMomentum.totalCards > 0 && (
            <button
              type="button"
              onClick={() => {
                if (studyMomentum.latestStudio) setActiveStudioId(studyMomentum.latestStudio.id);
                navigate('studio');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-subtle bg-surface px-3 py-1.5 text-[12px] font-semibold text-primary shadow-2xs transition-colors hover:border-[var(--accent-emerald)] hover:text-[var(--accent-emerald)]"
            >
              <Layers className="h-3.5 w-3.5 text-[var(--accent-emerald)]" />
              <span className="tabular-nums">
                {studyMomentum.masteryPct}% mastery ({studyMomentum.masteredCards}/{studyMomentum.totalCards})
              </span>
            </button>
          )}

          {studyMomentum.latestStudio ? (
            <button
              type="button"
              onClick={() => {
                setActiveStudioId(studyMomentum.latestStudio!.id);
                navigate('studio');
              }}
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-[var(--accent-cobalt)]/35 bg-[var(--accent-cobalt-soft)] px-3 py-1.5 text-[12.5px] font-semibold text-[var(--accent-cobalt)] transition-all hover:bg-[var(--accent-cobalt)] hover:text-white active:scale-95"
            >
              <span data-no-translate="true" className="max-w-[160px] truncate">
                Resume {studyMomentum.latestStudio.title}
              </span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" />
            </button>
          ) : studyMomentum.latestNote ? (
            <button
              type="button"
              onClick={() => {
                setActiveNoteId(studyMomentum.latestNote!.id);
                navigate('notes');
              }}
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-[var(--accent-cobalt)]/35 bg-[var(--accent-cobalt-soft)] px-3 py-1.5 text-[12.5px] font-semibold text-[var(--accent-cobalt)] transition-all hover:bg-[var(--accent-cobalt)] hover:text-white active:scale-95"
            >
              <span data-no-translate="true" className="max-w-[160px] truncate">
                Resume {studyMomentum.latestNote.title}
              </span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" />
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => openAiDrawer()}
            className="flex items-center gap-1.5 rounded-[10px] bg-[var(--accent-cobalt)] px-3.5 py-1.5 text-[12.5px] font-semibold text-white shadow-xs transition-all hover:opacity-95 active:scale-95"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{translate(language, 'nav.copilot')}</span>
          </button>
        </div>
      </div>

      {/* ROW 1: Workspace Overview 5-Column Strip */}
      <section className="axiom-card p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="font-display text-[15px] font-bold text-primary">Workspace Overview</h2>
          <button
            type="button"
            onClick={() => navigate('calendar')}
            className="shrink-0 whitespace-nowrap text-[12px] font-medium text-secondary hover:text-[var(--accent-cobalt)]"
          >
            Open Full Schedule →
          </button>
        </div>

        <div className="grid grid-cols-2 divide-y divide-[var(--border-subtle)] sm:grid-cols-3 md:grid-cols-5 md:divide-x md:divide-y-0">
          {overviewStats.map((stat) => {
            const Icon = stat.icon;
            return (
              <button
                type="button"
                key={stat.label}
                onClick={stat.onClick}
                className="group flex flex-col items-center justify-center rounded-xl px-3 py-3 text-center transition-colors hover:bg-canvas/75"
              >
                <div
                  className={`flex h-11 w-11 items-center justify-center rounded-full transition-transform duration-150 group-hover:scale-105 ${stat.circleBg}`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <div className="mt-3 font-display text-[28px] font-extrabold leading-none tracking-tight text-primary tabular-nums">
                  {stat.value}
                </div>
                <div className="mt-1.5 text-[12px] font-medium text-secondary">{stat.label}</div>
              </button>
            );
          })}
        </div>
      </section>

      {/* ROW 2: 3-Column Bento Row (My Subjects | Latest Discussions | My Notes) */}
      <section className="grid gap-5 lg:grid-cols-3">
        {/* Card 1: My Subjects */}
        <div className="axiom-card flex flex-col justify-between p-5">
          <div>
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-[15px] font-bold text-primary">My Subjects</h2>
                <span className="rounded-full bg-[var(--accent-cobalt-soft)] px-2 py-0.5 font-mono text-[11px] font-bold text-[var(--accent-cobalt)]">
                  {subjects.length}
                </span>
              </div>
              <button
                onClick={() => navigate('notes')}
                className="text-[12px] font-semibold text-[var(--accent-cobalt)] hover:underline"
              >
                Manage
              </button>
            </div>

            {subjects.length === 0 ? (
              <div className="rounded-xl border border-dashed border-subtle bg-canvas/50 py-10 text-center">
                <BookOpen className="mx-auto h-6 w-6 text-muted" />
                <p className="mt-2 text-[12.5px] font-medium text-secondary">No subjects added yet</p>
                <button
                  onClick={() => navigate('notes')}
                  className="mt-2.5 rounded-lg border border-[var(--accent-cobalt)]/35 px-3 py-1 text-[12px] font-semibold text-[var(--accent-cobalt)] hover:bg-[var(--accent-cobalt-soft)]"
                >
                  + Add Subjects
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)]">
                {subjects.slice(0, 4).map((subj) => {
                  const style = SUBJECT_COLOR_STYLES[subj.color] ?? SUBJECT_COLOR_STYLES.cobalt;
                  const nCount = noteCountBySubject.get(subj.id) ?? 0;
                  return (
                    <button
                      key={subj.id}
                      onClick={() => {
                        setActiveNoteId(null);
                        setActiveSubjectFilterId(subj.id);
                        navigate('notes');
                      }}
                      className="flex w-full items-center justify-between gap-3 rounded-xl px-2 py-3 text-left transition-all duration-150 hover:bg-[var(--accent-cobalt-soft)]/50"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[13px] font-bold ${style.bgSoft} ${style.text}`}
                        >
                          {subj.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-[13.5px] font-semibold text-primary">
                            {subj.name}
                          </div>
                          <div className="truncate text-[11.5px] text-muted">
                            {subj.teacherOrSource || `${nCount} note${nCount === 1 ? '' : 's'}`}
                          </div>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <span className="font-display text-[13.5px] font-bold text-primary">
                          {subj.currentGrade || `${nCount} notes`}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="mt-4 flex justify-end border-t border-subtle pt-3">
            <button
              onClick={() => navigate('notes')}
              className="text-[12px] font-semibold text-[var(--accent-cobalt)] hover:underline"
            >
              View All Subjects
            </button>
          </div>
        </div>

        {/* Card 2: Latest Discussions */}
        <div className="axiom-card flex flex-col justify-between p-5">
          <div>
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="truncate font-display text-[15px] font-bold text-primary">
                Latest Discussions
              </h2>
              <button
                type="button"
                onClick={() => navigate('chat')}
                className="shrink-0 whitespace-nowrap text-[12px] font-semibold text-[var(--accent-cobalt)] hover:underline"
              >
                New Chat
              </button>
            </div>

            {chatRooms.length === 0 && posts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-subtle bg-canvas/50 py-10 text-center">
                <MessageSquare className="mx-auto h-6 w-6 text-muted" />
                <p className="mt-2 text-[12.5px] font-medium text-secondary">
                  No discussions yet
                </p>
                <button
                  onClick={() => navigate('chat')}
                  className="mt-2.5 rounded-lg border border-[var(--accent-cobalt)]/35 px-3 py-1 text-[12px] font-semibold text-[var(--accent-cobalt)] hover:bg-[var(--accent-cobalt-soft)]"
                >
                  + Start a Study Room
                </button>
              </div>
            ) : chatRooms.length > 0 ? (
              <div className="divide-y divide-[var(--border-subtle)]">
                {chatRooms.slice(0, 3).map((room) => (
                  <button
                    key={room.id}
                    onClick={() => {
                      setActiveChatId(room.id);
                      navigate('chat');
                    }}
                    className="flex w-full items-start justify-between gap-3 py-3 text-left transition-colors hover:bg-canvas/60"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13.5px] font-semibold text-primary">
                        {room.name}
                      </div>
                      <div className="mt-0.5 truncate text-[12px] text-secondary">
                        {room.lastMessageText || room.topic || 'Open room'}
                      </div>
                      <div className="mt-1 text-[11px] text-muted">
                        {room.type === 'study_group' ? 'Study Room' : 'Direct Message'}
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <div className="flex -space-x-1.5">
                        {room.participantsMeta.slice(0, 3).map((p) => (
                          <span
                            key={p.uid}
                            className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-[var(--bg-surface)] bg-[var(--accent-cobalt-soft)] text-[9.5px] font-bold text-[var(--accent-cobalt)]"
                            title={p.name}
                          >
                            {p.name.slice(0, 1).toUpperCase()}
                          </span>
                        ))}
                      </div>
                      <span className="whitespace-nowrap rounded-md bg-[var(--accent-cobalt-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--accent-cobalt)]">
                        {`${room.participantUids.length} ${
                          room.participantUids.length === 1 ? 'member' : 'members'
                        }`}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)]">
                {posts.slice(0, 3).map((post) => (
                  <button
                    key={post.id}
                    onClick={() => navigate('feed')}
                    className="flex w-full items-start justify-between gap-3 py-3 text-left transition-colors hover:bg-canvas/60"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13.5px] font-semibold text-primary">
                        {post.title || post.contentMarkdown.slice(0, 48)}
                      </div>
                      <div className="mt-0.5 truncate text-[11.5px] text-muted">
                        {post.authorName} · {post.circle}
                      </div>
                    </div>
                    <span className="shrink-0 rounded-md bg-[var(--accent-cobalt-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--accent-cobalt)]">
                      {post.commentCount} replies
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="mt-4 flex justify-end border-t border-subtle pt-3">
            <button
              onClick={() => navigate('rooms')}
              className="text-[12px] font-semibold text-[var(--accent-cobalt)] hover:underline"
            >
              Open Rooms →
            </button>
          </div>
        </div>

        {/* Card 3: My Notes (With Count Pill + Outlined "+ Add Notes" Button) */}
        <div className="axiom-card flex flex-col justify-between p-5">
          <div>
            <div className="mb-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-[15px] font-bold text-primary">My Notes</h2>
                <span className="rounded-full bg-[var(--accent-cobalt)] px-2 py-0.5 font-mono text-[10.5px] font-bold text-white">
                  {notes.length}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveNoteId(null);
                  navigate('notes');
                }}
                className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-[var(--accent-cobalt)]/45 bg-surface px-2.5 py-1 text-[12px] font-semibold text-[var(--accent-cobalt)] transition-colors hover:bg-[var(--accent-cobalt-soft)]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Notes</span>
              </button>
            </div>

            {notes.length === 0 ? (
              <div className="rounded-xl border border-dashed border-subtle bg-canvas/50 py-10 text-center">
                <BookMarked className="mx-auto h-6 w-6 text-muted" />
                <p className="mt-2 text-[12.5px] font-medium text-secondary">No notes written yet</p>
                <p className="mt-0.5 text-[11.5px] text-muted">
                  Write clean Markdown notes in your full-screen studio.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)]">
                {notes.slice(0, 3).map((note) => {
                  const preview = stripMarkdownPreview(note.contentMarkdown);
                  const dt = toMillis(note.updatedAt);
                  return (
                    <button
                      key={note.id}
                      onClick={() => {
                        setActiveNoteId(note.id);
                        navigate('notes');
                      }}
                      className="flex w-full items-start gap-3 py-3 text-left transition-colors hover:bg-canvas/60"
                    >
                      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]">
                        <FileText className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13.5px] font-semibold text-primary">
                          {note.title}
                        </div>
                        <p className="mt-0.5 line-clamp-1 text-[12px] text-secondary">
                          {preview || 'Empty note draft'}
                        </p>
                        {dt > 0 && (
                          <div className="mt-1 text-[11px] text-muted">
                            {new Date(dt).toLocaleDateString(locale, {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="mt-4 flex justify-end border-t border-subtle pt-3">
            <button
              onClick={() => navigate('notes')}
              className="text-[12px] font-semibold text-[var(--accent-cobalt)] hover:underline"
            >
              View All Notes
            </button>
          </div>
        </div>
      </section>

      {/* ROW 3: 2-Column Split (To Do Tasks | My Planner) */}
      <section className="grid gap-5 lg:grid-cols-[1.55fr_1fr]">
        {/* Left: To Do Tasks */}
        <div ref={tasksCardRef} className="axiom-card p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <h2 className="font-display text-[16px] font-bold text-primary">To Do Tasks</h2>
              <span className="rounded-full bg-[var(--accent-cobalt)] px-2.5 py-0.5 font-mono text-[11px] font-bold text-white">
                {openTasks.length}
              </span>
            </div>

            <button
              onClick={() => setAddingTask((v) => !v)}
              className="flex items-center gap-1 rounded-lg border border-[var(--accent-cobalt)]/45 bg-surface px-3 py-1.5 text-[12px] font-semibold text-[var(--accent-cobalt)] transition-colors hover:bg-[var(--accent-cobalt-soft)]"
            >
              {addingTask ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              <span>{addingTask ? 'Cancel' : 'Add Task'}</span>
            </button>
          </div>

          {/* Underline Filter Tabs with Sliding Indicator */}
          <div className="mt-4 flex items-center gap-1.5 overflow-x-auto border-b border-subtle pb-1.5">
            {(
              [
                { id: 'all', label: 'All Tasks' },
                { id: 'todo', label: 'To Do' },
                { id: 'doing', label: 'In Progress' },
                { id: 'done', label: 'Completed' },
              ] as const
            ).map((tab) => {
              const active = taskTab === tab.id;
              return (
                <button
                  type="button"
                  key={tab.id}
                  onClick={() => setTaskTab(tab.id)}
                  className={`relative shrink-0 rounded-lg px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${
                    active
                      ? 'text-[var(--accent-cobalt)]'
                      : 'text-secondary hover:bg-elevated hover:text-primary'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="dashboard-task-tab-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-lg bg-[var(--accent-cobalt-soft)]/70"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Inline Add Task Form */}
          {addingTask && (
            <form
              onSubmit={handleAddTask}
              className="mt-4 grid gap-2.5 rounded-xl border border-subtle bg-canvas p-3.5 sm:grid-cols-12"
            >
              <input
                required
                autoFocus
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                placeholder="What do you need to finish? (e.g., Problem Set 4, Lab Report)"
                className="rounded-lg border border-subtle bg-surface px-3 py-2 text-[13px] text-primary sm:col-span-5 focus:border-[var(--accent-cobalt)] focus:outline-none"
              />
              <select
                value={newTaskSubjectId}
                onChange={(e) => setNewTaskSubjectId(e.target.value)}
                className="rounded-lg border border-subtle bg-surface px-2.5 py-2 text-[12.5px] text-primary sm:col-span-3"
              >
                <option value="">No Subject</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={newTaskDue}
                onChange={(e) => setNewTaskDue(e.target.value)}
                className="rounded-lg border border-subtle bg-surface px-2.5 py-2 font-mono text-[12px] text-primary sm:col-span-2"
              />
              <div className="flex gap-1.5 sm:col-span-2">
                <select
                  value={newTaskPriority}
                  onChange={(e) => setNewTaskPriority(e.target.value as TaskPriority)}
                  className="w-full rounded-lg border border-subtle bg-surface px-2 py-2 text-[12px] text-primary"
                >
                  <option value="low">Low</option>
                  <option value="medium">Med</option>
                  <option value="high">High</option>
                </select>
                <button
                  type="submit"
                  className="shrink-0 rounded-lg bg-[var(--accent-cobalt)] px-3 py-2 text-[12.5px] font-semibold text-white"
                >
                  Add
                </button>
              </div>
            </form>
          )}

          {/* Task List */}
          <div className="mt-3 divide-y divide-[var(--border-subtle)]">
            {filteredTasks.length === 0 ? (
              <div className="py-10 text-center">
                <CheckSquare className="mx-auto h-7 w-7 text-muted" />
                <p className="mt-2 text-[13px] font-medium text-secondary">
                  {taskTab === 'done' ? 'No completed tasks yet' : 'All caught up! Add a task anytime.'}
                </p>
              </div>
            ) : (
              filteredTasks.slice(0, 8).map((task) => {
                const subj = task.subjectId ? subjectMap.get(task.subjectId) : null;
                const isOverdue = Boolean(task.dueDate && task.dueDate < today && task.status !== 'done');
                const isDone = task.status === 'done';
                const isEditing = editingTaskId === task.id;

                return (
                  <div
                    key={task.id}
                    className="group flex flex-wrap items-center justify-between gap-2.5 py-3"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <button
                        type="button"
                        onClick={() => void handleToggleTaskDone(task.id, task.status)}
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-all active:scale-90 ${
                          isDone
                            ? 'border-[var(--accent-emerald)] bg-[var(--accent-emerald)] text-white'
                            : 'border-strong bg-surface hover:border-[var(--accent-cobalt)]'
                        }`}
                        title={isDone ? 'Mark as To Do' : 'Mark Complete'}
                      >
                        {isDone && <Check className="h-3.5 w-3.5" />}
                      </button>

                      {isEditing ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            void handleSaveTaskEdit(task.id);
                          }}
                          className="flex min-w-0 flex-1 flex-wrap items-center gap-2"
                        >
                          <input
                            autoFocus
                            value={editTaskTitle}
                            onChange={(e) => setEditTaskTitle(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') setEditingTaskId(null);
                            }}
                            className="min-w-[160px] flex-1 rounded-lg border border-[var(--accent-cobalt)] bg-canvas px-2.5 py-1 text-[13px] font-medium text-primary focus:outline-none"
                          />
                          <input
                            type="date"
                            value={editTaskDue}
                            onChange={(e) => setEditTaskDue(e.target.value)}
                            className="rounded-lg border border-subtle bg-canvas px-2 py-1 font-mono text-[11.5px] text-primary"
                          />
                          <button
                            type="submit"
                            className="rounded-lg bg-[var(--accent-cobalt)] px-2.5 py-1 text-[11.5px] font-semibold text-white"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingTaskId(null)}
                            className="rounded-lg px-2 py-1 text-[11.5px] text-secondary hover:bg-elevated"
                          >
                            Cancel
                          </button>
                        </form>
                      ) : (
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              data-no-translate="true"
                              onDoubleClick={() => {
                                setEditingTaskId(task.id);
                                setEditTaskTitle(task.title);
                                setEditTaskDue(task.dueDate || '');
                              }}
                              className={`truncate text-[13.5px] font-semibold ${
                                isDone ? 'text-muted line-through' : 'text-primary'
                              }`}
                            >
                              {task.title}
                            </span>
                            {subj && (
                              <span
                                data-no-translate="true"
                                className="rounded-md bg-elevated px-2 py-0.5 text-[11px] font-medium text-secondary"
                              >
                                {subj.name}
                              </span>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    {!isEditing && (
                      <div className="flex shrink-0 items-center gap-2">
                        {/* Always-visible status cycle pill so In Progress is 1 click away */}
                        <button
                          type="button"
                          onClick={() => void handleCycleStatus(task.id, task.status)}
                          title="Click to cycle status: To Do → In Progress → Done"
                          className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition-all active:scale-95 ${
                            task.status === 'doing'
                              ? 'bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)] ring-1 ring-[var(--accent-cobalt)]/25'
                              : task.status === 'done'
                                ? 'bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)]'
                                : 'bg-elevated text-secondary hover:bg-[var(--accent-cobalt-soft)] hover:text-[var(--accent-cobalt)]'
                          }`}
                        >
                          {task.status === 'todo'
                            ? 'To Do'
                            : task.status === 'doing'
                              ? 'In Progress'
                              : 'Done'}
                        </button>

                        {isOverdue ? (
                          <span className="flex items-center gap-1 text-[11.5px] font-semibold text-[var(--accent-rose)]">
                            <Flag className="h-3 w-3" />
                            <span>{formatHumanDueDate(task.dueDate!, today, locale)}</span>
                          </span>
                        ) : task.dueDate ? (
                          <span className="rounded-md bg-canvas px-2 py-0.5 text-[11.5px] font-medium text-secondary tabular-nums">
                            {formatHumanDueDate(task.dueDate, today, locale)}
                          </span>
                        ) : (
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10.5px] font-semibold capitalize ${
                              task.priority === 'high'
                                ? 'bg-[var(--accent-rose-soft)] text-[var(--accent-rose)]'
                                : task.priority === 'medium'
                                  ? 'bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]'
                                  : 'bg-elevated text-muted'
                            }`}
                          >
                            {task.priority}
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setEditingTaskId(task.id);
                            setEditTaskTitle(task.title);
                            setEditTaskDue(task.dueDate || '');
                          }}
                          className="rounded p-1 text-muted opacity-60 transition-opacity hover:text-primary group-hover:opacity-100"
                          title="Edit task"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => authUid && void deleteTask(authUid, task.id)}
                          className="rounded p-1 text-muted opacity-60 transition-opacity hover:text-[var(--accent-rose)] group-hover:opacity-100"
                          title="Delete task"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right: My Planner (7-Day Strip + Live Daily Schedule) */}
        <div className="axiom-card flex flex-col justify-between p-5 sm:p-6">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="font-display text-[16px] font-bold text-primary">My Planner</h2>
              <span className="text-[12.5px] font-medium text-secondary">
                {selectedDateObj.toLocaleDateString(getLanguageSpec(language).speechLocale, {
                  month: 'short',
                  year: 'numeric',
                })}
              </span>
            </div>

            {/* Selected Date + Week Stepper */}
            <div className="mt-3 flex items-center justify-between">
              <div className="text-[14px]">
                <span className="font-display font-bold text-primary">
                  {selectedDateObj.toLocaleDateString(getLanguageSpec(language).speechLocale, {
                    month: 'short',
                    day: 'numeric',
                  })}
                  ,
                </span>{' '}
                <span className="text-secondary">
                  {selectedDateObj.toLocaleDateString(getLanguageSpec(language).speechLocale, {
                    weekday: 'long',
                  })}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-[12px] font-semibold text-secondary">
                <button
                  onClick={() => setPlannerWeekOffset((w) => w - 1)}
                  className="rounded-md p-1 hover:bg-elevated hover:text-primary"
                  aria-label="Previous week"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  onClick={() => {
                    setPlannerWeekOffset(0);
                    setSelectedYmd(today);
                  }}
                  className="rounded-md px-1.5 py-0.5 font-mono text-[11.5px] hover:bg-elevated hover:text-primary"
                  title="Jump to today"
                >
                  W{getIsoWeekNumber(plannerWeekDays[3].date)}
                </button>
                <button
                  onClick={() => setPlannerWeekOffset((w) => w + 1)}
                  className="rounded-md p-1 hover:bg-elevated hover:text-primary"
                  aria-label="Next week"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* 7-Day Interactive Strip (S M T W T F S) */}
            <div className="mt-4 grid grid-cols-7 gap-1 border-b border-subtle pb-4 text-center">
              {plannerWeekDays.map((day) => {
                const isSelected = day.ymd === selectedYmd;
                const isToday = day.ymd === today;
                const hasItems = datesWithItems.has(day.ymd);
                return (
                  <button
                    key={day.ymd}
                    onClick={() => setSelectedYmd(day.ymd)}
                    className="flex flex-col items-center gap-1.5 py-1"
                  >
                    <span className="text-[11px] font-medium text-muted">{day.letter}</span>
                    <span
                      className={`flex h-8 w-8 items-center justify-center rounded-full text-[12.5px] font-bold transition-all ${
                        isSelected
                          ? 'bg-[var(--accent-amber)] text-white shadow-sm'
                          : isToday
                            ? 'bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]'
                            : 'text-primary hover:bg-elevated'
                      }`}
                    >
                      {day.dayNum}
                    </span>
                    <span
                      className={`h-1 w-1 rounded-full ${
                        hasItems ? 'bg-[var(--accent-cobalt)]' : 'bg-transparent'
                      }`}
                    />
                  </button>
                );
              })}
            </div>

            {/* Selected Day Live Schedule */}
            <div className="mt-4 max-h-[260px] space-y-2 overflow-y-auto pr-0.5">
              {selectedDayAgenda.length === 0 ? (
                <div className="rounded-xl border border-dashed border-subtle bg-canvas/60 py-8 text-center">
                  <CalendarDays className="mx-auto h-6 w-6 text-muted" />
                  <p className="mt-1.5 text-[12.5px] font-medium text-secondary">
                    No classes or events scheduled
                  </p>
                  <button
                    onClick={() => navigate('calendar')}
                    className="mt-2 text-[12px] font-semibold text-[var(--accent-cobalt)] hover:underline"
                  >
                    + Add to Schedule
                  </button>
                </div>
              ) : (
                selectedDayAgenda.map((item) => {
                  const st = SUBJECT_COLOR_STYLES[item.color] ?? SUBJECT_COLOR_STYLES.cobalt;
                  return (
                    <div
                      key={item.id}
                      className="flex items-center gap-3 rounded-xl border border-subtle bg-canvas/70 px-3 py-2.5"
                    >
                      <span className={`h-8 w-1 shrink-0 rounded-full ${st.dot}`} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13px] font-semibold text-primary">
                          {item.title}
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 text-[11px] text-secondary">
                          <span className="flex items-center gap-1 font-mono">
                            <Clock className="h-3 w-3 text-muted" />
                            {item.time}
                          </span>
                          <span className="truncate text-muted">· {item.meta}</span>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="mt-4 flex justify-end border-t border-subtle pt-3">
            <button
              onClick={() => navigate('calendar')}
              className="text-[12px] font-semibold text-[var(--accent-cobalt)] hover:underline"
            >
              Full Calendar →
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
