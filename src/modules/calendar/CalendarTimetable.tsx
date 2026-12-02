import {
  Calendar as CalendarIcon,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  GraduationCap,
  GripVertical,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  addCalendarEvent,
  addTimetableSlot,
  deleteCalendarEvent,
  deleteTimetableSlot,
  todayYMD,
  updateCalendarEvent,
  updateTask,
} from '../../services/firestoreService';
import {
  buildGoogleCalendarUrl,
  generateWorkspaceIcs,
  triggerTextFileDownload,
} from '../../services/integrationsService';
import { useCampusStore } from '../../store/useCampusStore';
import type { DayOfWeek, EventCategory, SubjectColor, TimetableSlot } from '../../types';
import { getLanguageSpec, translate } from '../../utils/i18n';
import { getTodayWeekday, SUBJECT_COLOR_STYLES } from '../../utils/subjectColors';

const ALL_DAYS: DayOfWeek[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const WEEKDAYS: DayOfWeek[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const WEEK_START_HOUR = 7;
const WEEK_END_HOUR = 22;
const WEEK_HOURS = Array.from(
  { length: WEEK_END_HOUR - WEEK_START_HOUR + 1 },
  (_, i) => WEEK_START_HOUR + i
);
const HOUR_ROW_PX = 56;

const SWATCH_OPTIONS: Array<{ id: SubjectColor; label: string; hex: string }> = [
  { id: 'cobalt', label: 'Blue', hex: '#3B5BDB' },
  { id: 'emerald', label: 'Green', hex: '#0F9F6E' },
  { id: 'amber', label: 'Amber', hex: '#D98A0E' },
  { id: 'orange', label: 'Orange', hex: '#EA6A25' },
  { id: 'slate', label: 'Slate', hex: '#64748B' },
];

function parseTimeToMinutes(hhmm: string | undefined, fallbackMin: number): number {
  if (!hhmm || !hhmm.includes(':')) return fallbackMin;
  const [h, m] = hhmm.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return fallbackMin;
  return h * 60 + m;
}

interface UnifiedEntry {
  id: string;
  source: 'event' | 'task';
  title: string;
  date: string;
  startTime?: string;
  endTime?: string;
  timeLabel: string;
  category: EventCategory;
  completed?: boolean;
  rawEventId?: string;
}

const SOFT_CELL_TINT: Record<SubjectColor, string> = {
  cobalt: 'bg-[var(--accent-cobalt-soft)] border-l-[var(--accent-cobalt)]',
  emerald: 'bg-[var(--accent-emerald-soft)] border-l-[var(--accent-emerald)]',
  amber: 'bg-[var(--accent-amber-soft)] border-l-[var(--accent-amber)]',
  orange: 'bg-[var(--accent-orange-soft)] border-l-[var(--accent-orange)]',
  slate: 'bg-[var(--accent-slate-soft)] border-l-[var(--accent-slate)]',
};

export function CalendarTimetable() {
  const {
    authUid,
    language,
    events,
    tasks,
    timetable,
    subjects,
    calendarSubView,
    setCalendarSubView,
    pendingQuickAction,
    clearPendingQuickAction,
    pushToast,
  } = useCampusStore();

  const view = calendarSubView;
  const setView = (next: 'month' | 'week' | 'timetable') => {
    setCalendarSubView(next);
  };

  const today = todayYMD();
  const todayDay = getTodayWeekday();

  const [cursorDate, setCursorDate] = useState(() => new Date());
  const [selectedYmd, setSelectedYmd] = useState(today);

  // Modals (supports both creating & editing existing events)
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [slotModalOpen, setSlotModalOpen] = useState(false);

  // Notion Calendar / Cron drag-and-drop rescheduling & task time-blocking
  const [dragItem, setDragItem] = useState<
    { kind: 'event'; eventId: string } | { kind: 'task'; taskId: string } | null
  >(null);
  const [dragHoverKey, setDragHoverKey] = useState<string | null>(null);

  const handleDropOnHourSlot = async (targetYmd: string, hour: number) => {
    setDragHoverKey(null);
    if (!authUid || !dragItem) return;
    const startH = Math.min(22, Math.max(7, hour));
    const startStr = `${String(startH).padStart(2, '0')}:00`;

    if (dragItem.kind === 'event') {
      const ev = events.find((e) => e.id === dragItem.eventId);
      setDragItem(null);
      if (!ev) return;
      const oldStart = parseTimeToMinutes(ev.startTime, 9 * 60);
      const oldEnd = parseTimeToMinutes(ev.endTime, oldStart + 60);
      const durMin = Math.max(30, oldEnd - oldStart);
      const newEndMin = Math.min(23 * 60 + 30, startH * 60 + durMin);
      const endStr = `${String(Math.floor(newEndMin / 60)).padStart(2, '0')}:${String(
        newEndMin % 60
      ).padStart(2, '0')}`;
      await updateCalendarEvent(authUid, ev.id, {
        date: targetYmd,
        startTime: startStr,
        endTime: endStr,
      });
      pushToast({
        title: `Moved "${ev.title}"`,
        detail: `${targetYmd} · ${startStr}–${endStr}`,
        tone: 'success',
      });
    } else {
      const tk = tasks.find((t) => t.id === dragItem.taskId);
      setDragItem(null);
      if (!tk) return;
      const endH = Math.min(23, startH + 1);
      const endStr = `${String(endH).padStart(2, '0')}:00`;
      await addCalendarEvent(authUid, {
        title: tk.title,
        category: 'focus_block',
        date: targetYmd,
        startTime: startStr,
        endTime: endStr,
        subjectId: tk.subjectId || null,
        linkedUniversityId: null,
        notes: 'Time-blocked from task list',
        completed: false,
      });
      if (!tk.dueDate) {
        await updateTask(authUid, tk.id, { dueDate: targetYmd });
      }
      pushToast({
        title: `Time-blocked "${tk.title}"`,
        detail: `${targetYmd} · ${startStr}–${endStr}`,
        tone: 'success',
      });
    }
  };

  const handleExportIcs = () => {
    const ics = generateWorkspaceIcs({ timetable, events });
    triggerTextFileDownload('akademiai-schedule.ics', ics, 'text/calendar');
    pushToast({
      title: 'Exported akademiai-schedule.ics',
      detail: 'Import directly into Google Calendar, Apple Calendar, or Outlook.',
      tone: 'success',
    });
  };

  // Close open modals on Escape
  useEffect(() => {
    if (!eventModalOpen && !slotModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setEventModalOpen(false);
        setEditingEventId(null);
        setSlotModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [eventModalOpen, slotModalOpen]);

  // Consume "+ New -> New Calendar Event" quick action from Top Bar
  useEffect(() => {
    if (pendingQuickAction === 'new_event') {
      setEditingEventId(null);
      setEvTitle('');
      setEvNotes('');
      setEventModalOpen(true);
      clearPendingQuickAction();
    }
  }, [pendingQuickAction, clearPendingQuickAction]);

  // Event form
  const [evTitle, setEvTitle] = useState('');
  const [evCategory, setEvCategory] = useState<EventCategory>('exam');
  const [evDate, setEvDate] = useState(today);
  const [evStart, setEvStart] = useState('09:00');
  const [evEnd, setEvEnd] = useState('10:30');
  const [evNotes, setEvNotes] = useState('');
  const [evSubjectId, setEvSubjectId] = useState('');
  const [evCompleted, setEvCompleted] = useState(false);

  // Timetable slot form
  const [slotDay, setSlotDay] = useState<DayOfWeek>('Mon');
  const [slotStart, setSlotStart] = useState('08:30');
  const [slotEnd, setSlotEnd] = useState('09:15');
  const [slotSubject, setSlotSubject] = useState('');
  const [slotRoom, setSlotRoom] = useState('');
  const [slotColor, setSlotColor] = useState<SubjectColor>('cobalt');

  const openNewEventAt = (dateYmd: string, startHour?: number) => {
    setEditingEventId(null);
    setEvTitle('');
    setEvNotes('');
    setEvCategory('exam');
    setEvSubjectId('');
    setEvCompleted(false);
    setEvDate(dateYmd);
    if (typeof startHour === 'number') {
      const sh = String(Math.max(0, Math.min(23, startHour))).padStart(2, '0');
      const eh = String(Math.max(0, Math.min(23, startHour + 1))).padStart(2, '0');
      setEvStart(`${sh}:00`);
      setEvEnd(`${eh}:00`);
    } else {
      setEvStart('09:00');
      setEvEnd('10:00');
    }
    setEventModalOpen(true);
  };

  const openEditEvent = (eventId: string) => {
    const found = events.find((e) => e.id === eventId);
    if (!found) return;
    setEditingEventId(found.id);
    setEvTitle(found.title);
    setEvCategory(found.category);
    setEvDate(found.date);
    setEvStart(found.startTime || '09:00');
    setEvEnd(found.endTime || '10:00');
    setEvNotes(found.notes || '');
    setEvSubjectId(found.subjectId || '');
    setEvCompleted(Boolean(found.completed));
    setEventModalOpen(true);
  };

  const unifiedEntries = useMemo<UnifiedEntry[]>(() => {
    const fromEvents: UnifiedEntry[] = events.map((e) => ({
      id: `ev_${e.id}`,
      source: 'event',
      title: e.title,
      date: e.date,
      startTime: e.startTime,
      endTime: e.endTime,
      timeLabel: `${e.startTime}–${e.endTime}`,
      category: e.category,
      completed: e.completed,
      rawEventId: e.id,
    }));

    const fromTasks: UnifiedEntry[] = tasks
      .filter((t) => Boolean(t.dueDate))
      .map((t) => ({
        id: `tk_${t.id}`,
        source: 'task',
        title: t.title,
        date: t.dueDate!,
        timeLabel: `Task · ${t.priority}`,
        category: 'assignment',
        completed: t.status === 'done',
      }));

    return [...fromEvents, ...fromTasks];
  }, [events, tasks]);

  const entriesByDate = useMemo(() => {
    const map = new Map<string, UnifiedEntry[]>();
    unifiedEntries.forEach((entry) => {
      const list = map.get(entry.date) ?? [];
      list.push(entry);
      map.set(entry.date, list);
    });
    return map;
  }, [unifiedEntries]);

  // Period-aligned matrix rows for Class Timetable
  const visibleDays: DayOfWeek[] = useMemo(() => {
    const hasWeekend = timetable.some((s) => s.dayOfWeek === 'Sat' || s.dayOfWeek === 'Sun');
    return hasWeekend ? ALL_DAYS : WEEKDAYS;
  }, [timetable]);

  const periodRows = useMemo(() => {
    const map = new Map<string, { startTime: string; endTime: string }>();
    timetable.forEach((s) => {
      const key = `${s.startTime}-${s.endTime}`;
      if (!map.has(key)) map.set(key, { startTime: s.startTime, endTime: s.endTime });
    });
    return Array.from(map.entries())
      .map(([key, val]) => ({ key, ...val }))
      .sort((a, b) => a.startTime.localeCompare(b.startTime) || a.endTime.localeCompare(b.endTime));
  }, [timetable]);

  const slotsByPeriodAndDay = useMemo(() => {
    const lookup = new Map<string, TimetableSlot[]>();
    timetable.forEach((slot) => {
      const k = `${slot.startTime}-${slot.endTime}|${slot.dayOfWeek}`;
      const list = lookup.get(k) ?? [];
      list.push(slot);
      lookup.set(k, list);
    });
    return lookup;
  }, [timetable]);

  // Month Grid (42 days)
  const monthDays = useMemo(() => {
    const year = cursorDate.getFullYear();
    const month = cursorDate.getMonth();
    const first = new Date(year, month, 1);
    const startOffset = (first.getDay() + 6) % 7; // Start on Monday
    const gridStart = new Date(year, month, 1 - startOffset);

    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
      const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      return { date: d, ymd, inMonth: d.getMonth() === month };
    });
  }, [cursorDate]);

  // Week View (Mon–Sun)
  const weekDays = useMemo(() => {
    const cur = new Date(cursorDate);
    const diffToMon = (cur.getDay() + 6) % 7;
    const mon = new Date(cur.getFullYear(), cur.getMonth(), cur.getDate() - diffToMon);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i);
      const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      return { date: d, ymd, dayLabel: ALL_DAYS[i] };
    });
  }, [cursorDate]);

  // Day Inspector details for Month View
  const selectedDayMeta = useMemo(() => {
    const parsed = new Date(`${selectedYmd}T12:00:00`);
    const dayNames: DayOfWeek[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const weekday = dayNames[parsed.getDay()];
    const classes = timetable
      .filter((s) => s.dayOfWeek === weekday)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
    const items = entriesByDate.get(selectedYmd) ?? [];
    const locale = getLanguageSpec(language).speechLocale;
    return {
      label: parsed.toLocaleDateString(locale, {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
      }),
      classes,
      items,
    };
  }, [selectedYmd, timetable, entriesByDate, language]);

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUid || !evTitle.trim()) return;
    if (editingEventId) {
      await updateCalendarEvent(authUid, editingEventId, {
        title: evTitle.trim(),
        category: evCategory,
        date: evDate,
        startTime: evStart,
        endTime: evEnd,
        subjectId: evSubjectId || null,
        notes: evNotes.trim(),
        completed: evCompleted,
      });
      pushToast({ title: 'Event updated', tone: 'success' });
    } else {
      await addCalendarEvent(authUid, {
        title: evTitle.trim(),
        category: evCategory,
        date: evDate,
        startTime: evStart,
        endTime: evEnd,
        subjectId: evSubjectId || null,
        linkedUniversityId: null,
        notes: evNotes.trim(),
        completed: false,
      });
      pushToast({ title: 'Event scheduled', tone: 'success' });
    }
    setEditingEventId(null);
    setEvTitle('');
    setEvNotes('');
    setEventModalOpen(false);
  };

  const handleSaveSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUid || !slotSubject.trim()) return;
    await addTimetableSlot(authUid, {
      dayOfWeek: slotDay,
      startTime: slotStart,
      endTime: slotEnd,
      subjectName: slotSubject.trim(),
      roomOrLink: slotRoom.trim(),
      color: slotColor,
    });
    setSlotSubject('');
    setSlotRoom('');
    setSlotModalOpen(false);
    pushToast({ title: 'Class added to timetable', tone: 'success' });
  };

  const openSlotModalAt = (day: DayOfWeek, start: string, end: string) => {
    setSlotDay(day);
    setSlotStart(start);
    setSlotEnd(end);
    setSlotModalOpen(true);
  };

  const categoryDotColor = (cat: EventCategory) => {
    if (cat === 'exam' || cat === 'university_deadline') return 'bg-[#EA580C]';
    if (cat === 'focus_block') return 'bg-[#059669]';
    if (cat === 'assignment') return 'bg-[#D97706]';
    return 'bg-[#2563EB]';
  };

  const categoryPillClass = (cat: EventCategory) => {
    if (cat === 'exam' || cat === 'university_deadline')
      return 'bg-[var(--accent-orange-soft)] text-[var(--accent-orange)]';
    if (cat === 'focus_block')
      return 'bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)]';
    if (cat === 'assignment')
      return 'bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]';
    return 'bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]';
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 px-6 py-6 pb-16">
      {/* Clean Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-primary">
            {translate(language, 'calendar.title')}
          </h1>
          <p className="mt-0.5 text-[13px] text-secondary">
            Weekly school classes, calendar events, task due dates & exam deadlines in one place.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Segmented View Switch */}
          <div className="flex gap-0.5 rounded-[11px] border border-subtle bg-elevated p-1">
            {(
              [
                { id: 'timetable', label: translate(language, 'calendar.timetable') },
                { id: 'month', label: translate(language, 'calendar.month') },
                { id: 'week', label: translate(language, 'calendar.week') },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                onClick={() => setView(tab.id)}
                className={`rounded-[8px] px-3.5 py-1.5 text-[12.5px] font-semibold transition-all duration-150 active:scale-[0.98] ${
                  view === tab.id
                    ? 'bg-surface text-primary shadow-xs'
                    : 'text-secondary hover:bg-surface/75 hover:text-[var(--accent-cobalt)] hover:shadow-2xs'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {view === 'timetable' ? (
            <button
              onClick={() => setSlotModalOpen(true)}
              className="flex items-center gap-1.5 rounded-[10px] bg-[var(--accent-cobalt)] px-3.5 py-2 text-[12.5px] font-semibold text-white shadow-xs hover:opacity-95"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Class</span>
            </button>
          ) : (
            <button
              onClick={() => {
                setEvDate(selectedYmd);
                setEventModalOpen(true);
              }}
              className="flex items-center gap-1.5 rounded-[10px] bg-[var(--accent-cobalt)] px-3.5 py-2 text-[12.5px] font-semibold text-white shadow-xs hover:opacity-95"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Event</span>
            </button>
          )}
        </div>
      </div>

      {/* ================================================================
          VIEW 1: PRECISION TIME-ALIGNED WEEKLY CLASS TIMETABLE MATRIX
         ================================================================ */}
      {view === 'timetable' && (
        <>
          {timetable.length === 0 ? (
            <div className="axiom-card py-16 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-elevated text-secondary">
                <CalendarIcon className="h-6 w-6" />
              </div>
              <h3 className="mt-4 font-display text-[17px] font-bold text-primary">
                Your weekly class timetable is empty
              </h3>
              <p className="mx-auto mt-1 max-w-md text-[13px] text-secondary">
                Add your recurring school classes below, or ask akademiai Co-Pilot (Ctrl+J / Ctrl+Shift+G) to populate your timetable for you.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  onClick={() => setSlotModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-[10px] bg-[var(--accent-cobalt)] px-4 py-2 text-[13px] font-semibold text-white hover:opacity-95"
                >
                  <Plus className="h-4 w-4" />
                  <span>Add Class Slot</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="axiom-card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] border-collapse">
                  <thead>
                    <tr className="border-b border-subtle bg-elevated/60">
                      <th className="w-[116px] px-4 py-3 text-left font-mono text-[11px] font-semibold uppercase tracking-wider text-muted">
                        Period / Time
                      </th>
                      {visibleDays.map((day) => {
                        const isToday = day === todayDay;
                        return (
                          <th
                            key={day}
                            className={`border-l border-subtle px-3 py-3 text-left ${
                              isToday ? 'bg-[var(--accent-cobalt-soft)]/50' : ''
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span
                                className={`font-display text-[13.5px] font-bold ${
                                  isToday ? 'text-[var(--accent-cobalt)]' : 'text-primary'
                                }`}
                              >
                                {day}
                              </span>
                              {isToday && (
                                <span className="rounded-full bg-[var(--accent-cobalt)] px-2 py-0.5 text-[10px] font-semibold text-white">
                                  Today
                                </span>
                              )}
                            </div>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {periodRows.map((period, pIdx) => (
                      <tr key={period.key} className="group/row">
                        <td className="bg-canvas/40 px-4 py-3 align-top">
                          <div className="font-mono text-[11px] font-semibold text-primary">
                            {period.startTime}
                          </div>
                          <div className="font-mono text-[10.5px] text-muted">
                            {period.endTime}
                          </div>
                          <div className="mt-1 text-[10px] font-medium text-muted">
                            Period {pIdx + 1}
                          </div>
                        </td>

                        {visibleDays.map((day) => {
                          const cellSlots =
                            slotsByPeriodAndDay.get(`${period.key}|${day}`) ?? [];
                          const isToday = day === todayDay;

                          return (
                            <td
                              key={day}
                              className={`border-l border-subtle p-1.5 align-top ${
                                isToday ? 'bg-[var(--accent-cobalt-soft)]/20' : ''
                              }`}
                            >
                              {cellSlots.length === 0 ? (
                                <button
                                  onClick={() =>
                                    openSlotModalAt(day, period.startTime, period.endTime)
                                  }
                                  className="flex h-[68px] w-full items-center justify-center rounded-[10px] text-transparent transition-colors hover:bg-elevated/70 hover:text-muted"
                                  title={`Add class on ${day} (${period.startTime}–${period.endTime})`}
                                >
                                  <Plus className="h-4 w-4" />
                                </button>
                              ) : (
                                <div className="space-y-1.5">
                                  {cellSlots.map((slot) => (
                                    <div
                                      key={slot.id}
                                      className={`group/cell relative min-h-[68px] rounded-[10px] border border-subtle border-l-[3.5px] px-2.5 py-2 transition-shadow hover:shadow-sm ${SOFT_CELL_TINT[slot.color]}`}
                                    >
                                      <button
                                        onClick={() =>
                                          authUid && void deleteTimetableSlot(authUid, slot.id)
                                        }
                                        className="absolute right-1.5 top-1.5 rounded-md bg-surface/80 p-1 text-muted opacity-0 transition-opacity hover:text-[var(--accent-rose)] group-hover/cell:opacity-100"
                                        title="Remove class"
                                      >
                                        <Trash2 className="h-3 w-3" />
                                      </button>
                                      <div className="pr-5 text-[12.5px] font-bold leading-snug text-primary">
                                        {slot.subjectName}
                                      </div>
                                      {slot.roomOrLink && (
                                        <div className="mt-1 line-clamp-2 text-[11px] leading-snug text-secondary">
                                          {slot.roomOrLink}
                                        </div>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* ================================================================
          MONTH & WEEK TOOLBAR
         ================================================================ */}
      {view !== 'timetable' && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              onClick={() =>
                setCursorDate(
                  (d) =>
                    new Date(
                      d.getFullYear(),
                      view === 'month' ? d.getMonth() - 1 : d.getMonth(),
                      view === 'week' ? d.getDate() - 7 : 1
                    )
                )
              }
              className="rounded-[9px] border border-subtle bg-surface p-1.5 text-secondary hover:border-strong hover:text-primary"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-[180px] text-center font-display text-[15.5px] font-bold text-primary">
              {view === 'week' && weekDays.length === 7
                ? `${weekDays[0].date.toLocaleDateString(getLanguageSpec(language).speechLocale, {
                    month: 'short',
                    day: 'numeric',
                  })} – ${weekDays[6].date.toLocaleDateString(
                    getLanguageSpec(language).speechLocale,
                    { month: 'short', day: 'numeric', year: 'numeric' }
                  )}`
                : cursorDate.toLocaleDateString(getLanguageSpec(language).speechLocale, {
                    month: 'long',
                    year: 'numeric',
                  })}
            </span>
            <button
              onClick={() =>
                setCursorDate(
                  (d) =>
                    new Date(
                      d.getFullYear(),
                      view === 'month' ? d.getMonth() + 1 : d.getMonth(),
                      view === 'week' ? d.getDate() + 7 : 1
                    )
                )
              }
              className="rounded-[9px] border border-subtle bg-surface p-1.5 text-secondary hover:border-strong hover:text-primary"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              onClick={() => {
                setCursorDate(new Date());
                setSelectedYmd(today);
              }}
              className="rounded-[9px] border border-subtle bg-surface px-3 py-1.5 text-[12px] font-semibold text-primary hover:bg-elevated"
            >
              Today
            </button>
          </div>
        </div>
      )}

      {/* ================================================================
          VIEW 2: AIRY APPLE-STYLE MONTH GRID + DAY AGENDA PANEL
         ================================================================ */}
      {view === 'month' && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_330px]">
          <div className="axiom-card overflow-hidden">
            <div className="grid grid-cols-7 border-b border-subtle bg-elevated/55">
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
                <div
                  key={d}
                  className="px-3 py-2.5 text-center text-[11px] font-semibold text-muted"
                >
                  {d}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 divide-x divide-y divide-[var(--border-subtle)]">
              {monthDays.map((cell) => {
                const items = entriesByDate.get(cell.ymd) ?? [];
                const isToday = cell.ymd === today;
                const isSelected = cell.ymd === selectedYmd;

                return (
                  <button
                    key={cell.ymd}
                    type="button"
                    onClick={() => setSelectedYmd(cell.ymd)}
                    className={`flex min-h-[96px] flex-col p-2 text-left transition-colors ${
                      isSelected
                        ? 'bg-[var(--accent-cobalt-soft)]/55'
                        : cell.inMonth
                          ? 'bg-surface hover:bg-elevated/45'
                          : 'bg-canvas/60 opacity-50 hover:opacity-80'
                    }`}
                  >
                    <span
                      className={`flex h-6 w-6 items-center justify-center rounded-full font-mono text-[11.5px] font-semibold ${
                        isToday
                          ? 'bg-[var(--accent-cobalt)] text-white'
                          : isSelected
                            ? 'bg-[var(--ink-primary)] text-[var(--bg-surface)]'
                            : 'text-secondary'
                      }`}
                    >
                      {cell.date.getDate()}
                    </span>

                    <div className="mt-1.5 w-full space-y-1">
                      {items.slice(0, 2).map((it) => (
                        <div
                          key={it.id}
                          className={`flex items-center gap-1.5 truncate rounded-md px-1.5 py-0.5 text-[10.5px] font-medium ${categoryPillClass(
                            it.category
                          )}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${categoryDotColor(
                              it.category
                            )}`}
                          />
                          <span className={`truncate ${it.completed ? 'line-through opacity-65' : ''}`}>
                            {it.title}
                          </span>
                        </div>
                      ))}
                      {items.length > 2 && (
                        <div className="pl-1 text-[10px] font-medium text-muted">
                          +{items.length - 2} more
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Day Clean Agenda Panel */}
          <aside className="axiom-card flex flex-col p-5">
            <div className="flex items-center justify-between border-b border-subtle pb-3">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Day Agenda
                </div>
                <h3 className="mt-0.5 font-display text-[16px] font-bold text-primary">
                  {selectedDayMeta.label}
                </h3>
              </div>
              <button
                onClick={() => {
                  setEvDate(selectedYmd);
                  setEventModalOpen(true);
                }}
                className="rounded-lg bg-[var(--accent-cobalt)] p-1.5 text-white hover:opacity-95"
                title="Schedule event on this day"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex-1 space-y-4 overflow-y-auto">
              {/* Scheduled Events, Tasks & Deadlines */}
              <div className="space-y-2">
                <div className="text-[11px] font-semibold text-muted">
                  Events & Deadlines ({selectedDayMeta.items.length})
                </div>
                {selectedDayMeta.items.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-subtle py-4 text-center text-[12px] text-muted">
                    No events or deadlines on this date.
                  </p>
                ) : (
                  selectedDayMeta.items.map((it) => (
                    <div
                      key={it.id}
                      className="flex items-start justify-between gap-2 rounded-[10px] border border-subtle bg-canvas p-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`h-2 w-2 rounded-full ${categoryDotColor(it.category)}`}
                          />
                          <span className="font-mono text-[10.5px] text-muted">{it.timeLabel}</span>
                        </div>
                        <div
                          className={`mt-0.5 text-[13px] font-semibold text-primary ${
                            it.completed ? 'line-through opacity-60' : ''
                          }`}
                        >
                          {it.title}
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        {it.rawEventId && (
                          <button
                            type="button"
                            onClick={() => openEditEvent(it.rawEventId!)}
                            className="rounded p-1 text-muted hover:text-[var(--accent-cobalt)]"
                            title="Edit event"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <a
                          href={buildGoogleCalendarUrl({
                            title: it.title,
                            date: it.date,
                            allDay: it.source !== 'event',
                            startTime: it.source === 'event' ? it.timeLabel.split('–')[0] : undefined,
                            endTime: it.source === 'event' ? it.timeLabel.split('–')[1] : undefined,
                          })}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded p-1 text-muted hover:text-[var(--accent-cobalt)]"
                          title="Add to Google Calendar"
                        >
                          <CalendarPlus className="h-3.5 w-3.5" />
                        </a>
                        {it.rawEventId && authUid && (
                          <>
                            <button
                              onClick={() =>
                              void updateCalendarEvent(authUid, it.rawEventId!, {
                                completed: !it.completed,
                              })
                            }
                            className="rounded p-1 text-muted hover:text-[var(--accent-emerald)]"
                            title="Toggle completed"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => void deleteCalendarEvent(authUid, it.rawEventId!)}
                            className="rounded p-1 text-muted hover:text-[var(--accent-rose)]"
                            title="Delete"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Recurring Classes on this Weekday */}
              {selectedDayMeta.classes.length > 0 && (
                <div className="space-y-2 border-t border-subtle pt-4">
                  <div className="text-[11px] font-semibold text-muted">
                    Recurring Classes ({selectedDayMeta.classes.length})
                  </div>
                  <div className="space-y-1.5">
                    {selectedDayMeta.classes.map((cls) => (
                      <div
                        key={cls.id}
                        className={`rounded-[9px] border border-subtle border-l-[3px] bg-canvas px-3 py-2 ${SUBJECT_COLOR_STYLES[cls.color].border}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[12.5px] font-semibold text-primary">
                            {cls.subjectName}
                          </span>
                          <span className="font-mono text-[10px] text-muted">
                            {cls.startTime}–{cls.endTime}
                          </span>
                        </div>
                        {cls.roomOrLink && (
                          <div className="mt-0.5 text-[11px] text-secondary">{cls.roomOrLink}</div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* ================================================================
          VIEW 3: GOOGLE-CALENDAR-GRADE HOURLY WEEK TIME-GRID (07:00–22:00)
         ================================================================ */}
      {view === 'week' && (() => {
        const now = new Date();
        const nowMinutes = now.getHours() * 60 + now.getMinutes();
        const startMin = WEEK_START_HOUR * 60;
        const endMin = (WEEK_END_HOUR + 1) * 60;
        const nowOffsetPx =
          nowMinutes >= startMin && nowMinutes <= endMin
            ? ((nowMinutes - startMin) / 60) * HOUR_ROW_PX
            : null;
        const totalGridPx = WEEK_HOURS.length * HOUR_ROW_PX;
        const anyAllDayTasks = weekDays.some((d) =>
          (entriesByDate.get(d.ymd) ?? []).some((it) => it.source === 'task')
        );

        const openTasksList = tasks.filter((t) => t.status !== 'done');

        return (
          <div className="grid gap-4 xl:grid-cols-[232px_minmax(0,1fr)]">
            {/* Left Notion-Calendar Rail: Unscheduled Tasks Time-Blocking + .ics Export */}
            <aside className="axiom-card hidden flex-col justify-between p-3.5 xl:flex">
              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-muted">
                      Drag Tasks to Schedule
                    </span>
                    <span className="rounded-full bg-elevated px-1.5 py-0.5 font-mono text-[10px] font-bold text-secondary tabular-nums">
                      {openTasksList.length}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-secondary">
                    Drag any open task or existing event onto an hour slot to time-block it.
                  </p>

                  <div className="mt-2.5 max-h-[420px] space-y-1.5 overflow-y-auto pr-0.5">
                    {openTasksList.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-subtle bg-canvas/70 px-3 py-4 text-center text-[11.5px] text-muted">
                        All tasks done! Drag any event on the grid to reschedule it.
                      </div>
                    ) : (
                      openTasksList.slice(0, 14).map((tk) => (
                        <div
                          key={tk.id}
                          draggable
                          onDragStart={() => setDragItem({ kind: 'task', taskId: tk.id })}
                          onDragEnd={() => {
                            setDragItem(null);
                            setDragHoverKey(null);
                          }}
                          className="group flex cursor-grab items-center gap-2 rounded-xl border border-subtle bg-canvas px-2.5 py-2 text-left transition-all hover:border-[var(--accent-cobalt)] hover:bg-surface active:cursor-grabbing"
                          title="Drag onto an hour slot on the week grid"
                        >
                          <GripVertical className="h-3.5 w-3.5 shrink-0 text-muted group-hover:text-[var(--accent-cobalt)]" />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[12px] font-semibold text-primary">
                              {tk.title}
                            </div>
                            <div className="font-mono text-[10px] text-muted">
                              {tk.dueDate ? `Due ${tk.dueDate}` : 'Unscheduled'}
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              <div className="mt-4 border-t border-subtle pt-3">
                <button
                  type="button"
                  onClick={handleExportIcs}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-subtle bg-canvas px-3 py-2 text-[12px] font-semibold text-primary transition-colors hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)]"
                >
                  <Download className="h-3.5 w-3.5 text-[var(--accent-emerald)]" />
                  <span>Export Google / .ics</span>
                </button>
              </div>
            </aside>

            <div className="axiom-card min-w-0 overflow-hidden">
            <div className="overflow-x-auto">
              <div className="min-w-[760px]">
                {/* Sticky Day Column Headers */}
                <div className="grid grid-cols-[64px_repeat(7,minmax(0,1fr))] border-b border-subtle bg-elevated/60">
                  <div className="flex items-center justify-center border-r border-subtle px-2 py-3 font-mono text-[10px] font-semibold uppercase text-muted">
                    Time
                  </div>
                  {weekDays.map((day) => {
                    const isToday = day.ymd === today;
                    return (
                      <div
                        key={day.ymd}
                        className={`flex items-center justify-between border-r border-subtle px-2.5 py-2.5 last:border-r-0 ${
                          isToday ? 'bg-[var(--accent-cobalt-soft)]/55' : ''
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-[11px] font-semibold uppercase ${
                              isToday ? 'text-[var(--accent-cobalt)]' : 'text-muted'
                            }`}
                          >
                            {day.date.toLocaleDateString(getLanguageSpec(language).speechLocale, {
                              weekday: 'short',
                            })}
                          </span>
                          <span
                            className={`flex h-7 w-7 items-center justify-center rounded-full font-display text-[13.5px] font-extrabold tabular-nums ${
                              isToday
                                ? 'bg-[var(--accent-cobalt)] text-white shadow-xs'
                                : 'text-primary'
                            }`}
                          >
                            {day.date.getDate()}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => openNewEventAt(day.ymd)}
                          className="rounded-md p-1 text-muted transition-colors hover:bg-surface hover:text-[var(--accent-cobalt)]"
                          title="Schedule event on this day"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* All-Day / Task Deadlines Strip */}
                {anyAllDayTasks && (
                  <div className="grid grid-cols-[64px_repeat(7,minmax(0,1fr))] border-b border-subtle bg-canvas/55">
                    <div className="flex items-center justify-center border-r border-subtle px-1 py-2 font-mono text-[9.5px] font-semibold uppercase text-muted">
                      Tasks
                    </div>
                    {weekDays.map((day) => {
                      const dayTasks = (entriesByDate.get(day.ymd) ?? []).filter(
                        (it) => it.source === 'task'
                      );
                      return (
                        <div
                          key={day.ymd}
                          className="space-y-1 border-r border-subtle p-1.5 last:border-r-0"
                        >
                          {dayTasks.map((tk) => (
                            <div
                              key={tk.id}
                              className={`truncate rounded-md px-2 py-0.5 text-[10.5px] font-semibold ${categoryPillClass(
                                tk.category
                              )} ${tk.completed ? 'line-through opacity-60' : ''}`}
                              title={tk.title}
                            >
                              {tk.title}
                            </div>
                          ))}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Scrollable Hourly Timeline Grid */}
                <div className="max-h-[640px] overflow-y-auto">
                  <div
                    className="relative grid grid-cols-[64px_repeat(7,minmax(0,1fr))]"
                    style={{ height: totalGridPx }}
                  >
                    {/* Left Hourly Axis Gutter */}
                    <div className="relative border-r border-subtle bg-canvas/35">
                      {WEEK_HOURS.map((hr) => (
                        <div
                          key={hr}
                          style={{ height: HOUR_ROW_PX }}
                          className="relative border-b border-subtle/60 pr-2 text-right"
                        >
                          <span className="relative -top-2 font-mono text-[10.5px] font-medium text-muted tabular-nums">
                            {String(hr).padStart(2, '0')}:00
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* 7 Interactive Day Columns */}
                    {weekDays.map((day) => {
                      const isToday = day.ymd === today;
                      const dayEvents = (entriesByDate.get(day.ymd) ?? []).filter(
                        (it) => it.source === 'event'
                      );
                      const dayClasses = timetable.filter((s) => s.dayOfWeek === day.dayLabel);

                      return (
                        <div
                          key={day.ymd}
                          className={`relative border-r border-subtle last:border-r-0 ${
                            isToday ? 'bg-[var(--accent-cobalt-soft)]/15' : ''
                          }`}
                        >
                          {/* Clickable & Drag-Droppable Hour Slots */}
                          {WEEK_HOURS.map((hr) => {
                            const slotKey = `${day.ymd}_${hr}`;
                            const isHoveringDrop = dragHoverKey === slotKey;
                            return (
                              <button
                                key={hr}
                                type="button"
                                onClick={() => openNewEventAt(day.ymd, hr)}
                                onDragOver={(e) => {
                                  if (!dragItem) return;
                                  e.preventDefault();
                                  if (dragHoverKey !== slotKey) setDragHoverKey(slotKey);
                                }}
                                onDragLeave={() => {
                                  if (dragHoverKey === slotKey) setDragHoverKey(null);
                                }}
                                onDrop={(e) => {
                                  e.preventDefault();
                                  void handleDropOnHourSlot(day.ymd, hr);
                                }}
                                style={{ height: HOUR_ROW_PX }}
                                className={`group block w-full border-b border-subtle/60 text-left transition-colors ${
                                  isHoveringDrop
                                    ? 'bg-[var(--accent-cobalt-soft)] ring-1 ring-inset ring-[var(--accent-cobalt)]'
                                    : 'hover:bg-[var(--accent-cobalt-soft)]/35'
                                }`}
                                title={`Click or drop here to schedule at ${String(hr).padStart(2, '0')}:00`}
                              >
                                <span className="ml-1.5 mt-1 hidden rounded bg-[var(--accent-cobalt)] px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-white group-hover:inline-block">
                                  + {String(hr).padStart(2, '0')}:00
                                </span>
                              </button>
                            );
                          })}

                          {/* Live Current-Time Indicator Line */}
                          {isToday && nowOffsetPx !== null && (
                            <div
                              style={{ top: nowOffsetPx }}
                              className="pointer-events-none absolute inset-x-0 z-20 flex items-center"
                            >
                              <span className="-ml-1.5 h-2.5 w-2.5 rounded-full bg-[var(--accent-rose)] shadow-xs" />
                              <div className="h-[2px] flex-1 bg-[var(--accent-rose)]" />
                            </div>
                          )}

                          {/* Recurring Class Blocks */}
                          {dayClasses.map((cls) => {
                            const sMin = parseTimeToMinutes(cls.startTime, 9 * 60);
                            const eMin = Math.max(sMin + 35, parseTimeToMinutes(cls.endTime, sMin + 50));
                            const topPx = Math.max(0, ((sMin - startMin) / 60) * HOUR_ROW_PX);
                            const heightPx = Math.max(30, ((eMin - sMin) / 60) * HOUR_ROW_PX - 3);
                            return (
                              <div
                                key={cls.id}
                                style={{ top: topPx + 1, height: heightPx }}
                                onClick={(e) => e.stopPropagation()}
                                className={`absolute inset-x-1 z-10 overflow-hidden rounded-lg border border-subtle border-l-[3px] px-2 py-1 shadow-2xs transition-shadow hover:z-20 hover:shadow-md ${SOFT_CELL_TINT[cls.color]}`}
                                title={`${cls.subjectName} (${cls.startTime}–${cls.endTime})${
                                  cls.roomOrLink ? ` · ${cls.roomOrLink}` : ''
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1 font-mono text-[9.5px] text-secondary tabular-nums">
                                  <span className="truncate">
                                    {cls.startTime}–{cls.endTime}
                                  </span>
                                </div>
                                <div className="truncate text-[11.5px] font-bold leading-tight text-primary">
                                  {cls.subjectName}
                                </div>
                                {cls.roomOrLink && heightPx >= 46 && (
                                  <div className="truncate text-[10px] text-secondary">
                                    {cls.roomOrLink}
                                  </div>
                                )}
                              </div>
                            );
                          })}

                          {/* Scheduled Calendar Event Blocks (Click to Edit / Complete / Delete!) */}
                          {dayEvents.map((ev) => {
                            const sMin = parseTimeToMinutes(ev.startTime, 10 * 60);
                            const eMin = Math.max(sMin + 35, parseTimeToMinutes(ev.endTime, sMin + 60));
                            const topPx = Math.max(0, ((sMin - startMin) / 60) * HOUR_ROW_PX);
                            const heightPx = Math.max(32, ((eMin - sMin) / 60) * HOUR_ROW_PX - 3);
                            return (
                              <button
                                key={ev.id}
                                type="button"
                                draggable={Boolean(ev.rawEventId)}
                                onDragStart={(e) => {
                                  e.stopPropagation();
                                  if (ev.rawEventId) {
                                    setDragItem({ kind: 'event', eventId: ev.rawEventId });
                                  }
                                }}
                                onDragEnd={() => {
                                  setDragItem(null);
                                  setDragHoverKey(null);
                                }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (ev.rawEventId) openEditEvent(ev.rawEventId);
                                }}
                                style={{ top: topPx + 1, height: heightPx }}
                                className={`absolute inset-x-1 z-10 cursor-grab overflow-hidden rounded-lg border border-black/10 px-2 py-1 text-left shadow-xs transition-all hover:z-30 hover:ring-2 hover:ring-[var(--accent-cobalt)] active:cursor-grabbing ${categoryPillClass(
                                  ev.category
                                )} ${ev.completed ? 'opacity-65' : ''}`}
                                title={`Click to edit or drag to move: ${ev.title} (${ev.timeLabel})`}
                              >
                                <div className="font-mono text-[9.5px] font-semibold opacity-85 tabular-nums">
                                  {ev.timeLabel}
                                </div>
                                <div
                                  className={`truncate text-[11.5px] font-bold leading-tight ${
                                    ev.completed ? 'line-through' : ''
                                  }`}
                                >
                                  {ev.title}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
          </div>
        );
      })()}

      {/* Subtle Sync Summary */}
      {(() => {
        const dueTaskCount = tasks.filter((t) => t.dueDate).length;
        return (
          <div className="flex items-center gap-2 text-[11.5px] text-muted">
            <GraduationCap className="h-3.5 w-3.5 text-[var(--accent-cobalt)]" />
            <span>
              Synced with {timetable.length} recurring{' '}
              {timetable.length === 1 ? 'class' : 'classes'}, {events.length}{' '}
              {events.length === 1 ? 'event' : 'events'}, and {dueTaskCount} task{' '}
              {dueTaskCount === 1 ? 'deadline' : 'deadlines'}.
            </span>
          </div>
        );
      })()}

      {/* Add Event Modal */}
      {eventModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]"
          onClick={() => setEventModalOpen(false)}
        >
          <form
            onSubmit={handleSaveEvent}
            onClick={(e) => e.stopPropagation()}
            className="axiom-panel w-full max-w-md space-y-4 p-6"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-[16px] font-bold text-primary">
                {editingEventId ? 'Edit Event' : 'Schedule Event'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setEventModalOpen(false);
                  setEditingEventId(null);
                }}
              >
                <X className="h-4 w-4 text-secondary" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-primary">Title *</label>
                <input
                  required
                  value={evTitle}
                  onChange={(e) => setEvTitle(e.target.value)}
                  placeholder="e.g., Chemistry Lab Exam, Club Meeting"
                  className="w-full rounded-[9px] border border-subtle bg-canvas px-3 py-2 text-[13px] text-primary"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-primary">Category</label>
                  <select
                    value={evCategory}
                    onChange={(e) => setEvCategory(e.target.value as EventCategory)}
                    className="w-full rounded-[9px] border border-subtle bg-canvas px-2.5 py-2 text-[12.5px] text-primary"
                  >
                    <option value="exam">Exam</option>
                    <option value="assignment">Assignment</option>
                    <option value="class">Class</option>
                    <option value="club">Club / Activity</option>
                    <option value="focus_block">Study Session</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-primary">Date *</label>
                  <input
                    type="date"
                    required
                    value={evDate}
                    onChange={(e) => setEvDate(e.target.value)}
                    className="w-full rounded-[9px] border border-subtle bg-canvas px-2.5 py-2 font-mono text-[12.5px] text-primary"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-primary">Start</label>
                  <input
                    type="time"
                    value={evStart}
                    onChange={(e) => setEvStart(e.target.value)}
                    className="w-full rounded-[9px] border border-subtle bg-canvas px-2.5 py-2 font-mono text-[12.5px] text-primary"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-primary">End</label>
                  <input
                    type="time"
                    value={evEnd}
                    onChange={(e) => setEvEnd(e.target.value)}
                    className="w-full rounded-[9px] border border-subtle bg-canvas px-2.5 py-2 font-mono text-[12.5px] text-primary"
                  />
                </div>
              </div>

              {subjects.length > 0 && (
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-primary">Subject</label>
                  <select
                    value={evSubjectId}
                    onChange={(e) => setEvSubjectId(e.target.value)}
                    className="w-full rounded-[9px] border border-subtle bg-canvas px-2.5 py-2 text-[12.5px] text-primary"
                  >
                    <option value="">None</option>
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="mb-1 block text-[12px] font-semibold text-primary">Notes</label>
                <textarea
                  rows={2}
                  value={evNotes}
                  onChange={(e) => setEvNotes(e.target.value)}
                  placeholder="Room, topics, or link..."
                  className="w-full rounded-[9px] border border-subtle bg-canvas p-2.5 text-[12.5px] text-primary"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              {editingEventId && authUid ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEvCompleted((c) => !c)}
                    className={`inline-flex items-center gap-1 rounded-[9px] border px-2.5 py-1.5 text-[12px] font-semibold transition-colors ${
                      evCompleted
                        ? 'border-[var(--accent-emerald)] bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)]'
                        : 'border-subtle bg-canvas text-secondary hover:text-primary'
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{evCompleted ? 'Completed' : 'Mark Done'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteCalendarEvent(authUid, editingEventId);
                      setEditingEventId(null);
                      setEventModalOpen(false);
                      pushToast({ title: 'Event deleted', tone: 'info' });
                    }}
                    className="inline-flex items-center gap-1 rounded-[9px] border border-[var(--accent-rose)]/35 bg-[var(--accent-rose-soft)] px-2.5 py-1.5 text-[12px] font-semibold text-[var(--accent-rose)] hover:opacity-90"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              ) : (
                <div />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEventModalOpen(false);
                    setEditingEventId(null);
                  }}
                  className="rounded-[9px] border border-subtle px-3.5 py-2 text-[12.5px] text-secondary hover:bg-elevated"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-[9px] bg-[var(--accent-cobalt)] px-4 py-2 text-[12.5px] font-semibold text-white hover:opacity-95"
                >
                  {editingEventId ? 'Save Changes' : 'Save Event'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Add Timetable Slot Modal */}
      {slotModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]"
          onClick={() => setSlotModalOpen(false)}
        >
          <form
            onSubmit={handleSaveSlot}
            onClick={(e) => e.stopPropagation()}
            className="axiom-panel w-full max-w-md space-y-4 p-6"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-[var(--accent-cobalt)]" />
                <h3 className="font-display text-[16px] font-bold text-primary">
                  Add Weekly Class
                </h3>
              </div>
              <button type="button" onClick={() => setSlotModalOpen(false)}>
                <X className="h-4 w-4 text-secondary" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-primary">
                  Class / Subject *
                </label>
                <input
                  required
                  value={slotSubject}
                  onChange={(e) => setSlotSubject(e.target.value)}
                  placeholder="e.g., Chem SL, Maths AA SL"
                  className="w-full rounded-[9px] border border-subtle bg-canvas px-3 py-2 text-[13px] text-primary"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-primary">Day</label>
                  <select
                    value={slotDay}
                    onChange={(e) => setSlotDay(e.target.value as DayOfWeek)}
                    className="w-full rounded-[9px] border border-subtle bg-canvas px-2 py-2 text-[12.5px] text-primary"
                  >
                    {ALL_DAYS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-primary">Start</label>
                  <input
                    type="time"
                    value={slotStart}
                    onChange={(e) => setSlotStart(e.target.value)}
                    className="w-full rounded-[9px] border border-subtle bg-canvas px-2 py-2 font-mono text-[12px] text-primary"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-primary">End</label>
                  <input
                    type="time"
                    value={slotEnd}
                    onChange={(e) => setSlotEnd(e.target.value)}
                    className="w-full rounded-[9px] border border-subtle bg-canvas px-2 py-2 font-mono text-[12px] text-primary"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-primary">
                    Teacher & Room
                  </label>
                  <input
                    value={slotRoom}
                    onChange={(e) => setSlotRoom(e.target.value)}
                    placeholder="Room 6 or Lab"
                    className="w-full rounded-[9px] border border-subtle bg-canvas px-3 py-2 text-[12.5px] text-primary"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[12px] font-semibold text-primary">Color</label>
                  <div className="flex items-center gap-2 py-1">
                    {SWATCH_OPTIONS.map((sw) => {
                      const active = slotColor === sw.id;
                      return (
                        <button
                          key={sw.id}
                          type="button"
                          onClick={() => setSlotColor(sw.id)}
                          title={sw.label}
                          style={{ backgroundColor: sw.hex }}
                          className={`flex h-7 w-7 items-center justify-center rounded-full transition-transform ${
                            active
                              ? 'scale-110 ring-2 ring-[var(--ink-primary)] ring-offset-2 ring-offset-[var(--bg-surface)]'
                              : 'opacity-80 hover:scale-105 hover:opacity-100'
                          }`}
                        >
                          {active && <Check className="h-3.5 w-3.5 text-white" strokeWidth={3} />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSlotModalOpen(false)}
                className="rounded-[9px] border border-subtle px-3.5 py-2 text-[12.5px] text-secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-[9px] bg-[var(--accent-cobalt)] px-4 py-2 text-[12.5px] font-semibold text-white"
              >
                Save Class
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
