import { useCampusStore } from '../store/useCampusStore';
import type {
  AIExecutionMeta,
  CampusRoute,
  DayOfWeek,
  EventCategory,
  LanguageCode,
  LibraryCategory,
  ProjectCategory,
  ProjectStatus,
  SubjectColor,
  TaskPriority,
  TaskStatus,
} from '../types';
import { getLanguageSpec, LANGUAGE_MAP } from '../utils/i18n';
import { invokeCopilotStructured, parseSelfHealingJson } from './aiEngine';
import {
  addCalendarEvent,
  addSubject,
  addTask,
  addTimetableSlot,
  createLibraryItem,
  createNote,
  createOrUpdateUserProfile,
  createProject,
  createStudioWorkspace,
  deleteCalendarEvent,
  deleteNote,
  deleteProject,
  deleteSubject,
  deleteTask,
  deleteTimetableSlot,
  todayYMD,
  updateNote,
  updateProject,
  updateTask,
} from './firestoreService';

export interface CopilotAction {
  type:
    | 'add_timetable_slots'
    | 'clear_timetable'
    | 'delete_timetable_slot'
    | 'add_subjects'
    | 'delete_subject'
    | 'add_tasks'
    | 'update_task'
    | 'delete_task'
    | 'add_events'
    | 'delete_event'
    | 'create_note'
    | 'update_note'
    | 'delete_note'
    | 'create_studio'
    | 'add_project'
    | 'update_project'
    | 'delete_project'
    | 'add_library_item'
    | 'update_profile'
    | 'set_theme'
    | 'set_language'
    | 'navigate';
  payload: Record<string, unknown>;
}

export interface ExecutedActionReceipt {
  type: string;
  label: string;
  ok: boolean;
  detail?: string;
  navigateTo?: CampusRoute;
  calendarSubView?: 'month' | 'week' | 'timetable';
}

export interface CopilotTurnMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  imagePreview?: string;
  fileBadge?: string;
  heardText?: string;
  isVoice?: boolean;
  receipts?: ExecutedActionReceipt[];
  suggestedFollowUps?: string[];
  engineLabel?: string;
  diagram?: { kind: 'image' | 'svg'; data: string; caption: string };
}

interface RawCopilotJson {
  heard?: string;
  plan?: string;
  reply: string;
  actions?: CopilotAction[];
  suggestedFollowUps?: string[];
}

const VALID_DAYS: DayOfWeek[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const VALID_COLORS: SubjectColor[] = ['cobalt', 'emerald', 'amber', 'orange', 'slate'];

function normalizeDay(raw: unknown): DayOfWeek | null {
  const s = String(raw || '').trim().toLowerCase();
  if (s.startsWith('mon')) return 'Mon';
  if (s.startsWith('tue')) return 'Tue';
  if (s.startsWith('wed')) return 'Wed';
  if (s.startsWith('thu')) return 'Thu';
  if (s.startsWith('fri')) return 'Fri';
  if (s.startsWith('sat')) return 'Sat';
  if (s.startsWith('sun')) return 'Sun';
  return null;
}

function normalizeTime(raw: unknown, fallback = '09:00'): string {
  const s = String(raw || '').trim().toLowerCase().replace(/\./g, ':');
  if (!s) return fallback;
  const ampmMatch = s.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i);
  if (ampmMatch) {
    let h = Number(ampmMatch[1]);
    const m = Math.min(59, Math.max(0, Number(ampmMatch[2] || '0')));
    const meridiem = ampmMatch[3].toLowerCase();
    if (meridiem === 'pm' && h < 12) h += 12;
    if (meridiem === 'am' && h === 12) h = 0;
    return `${String(Math.min(23, Math.max(0, h))).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
  const colonMatch = s.match(/(\d{1,2}):(\d{2})/);
  if (colonMatch) {
    const hh = String(Math.min(23, Math.max(0, Number(colonMatch[1])))).padStart(2, '0');
    const mm = String(Math.min(59, Math.max(0, Number(colonMatch[2])))).padStart(2, '0');
    return `${hh}:${mm}`;
  }
  const hourOnly = s.match(/^(\d{1,2})$/);
  if (hourOnly) {
    const hh = String(Math.min(23, Math.max(0, Number(hourOnly[1])))).padStart(2, '0');
    return `${hh}:00`;
  }
  return fallback;
}

function addOneHour(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const nextH = (Math.min(23, Math.max(0, Number(hStr) || 9)) + 1) % 24;
  return `${String(nextH).padStart(2, '0')}:${String(Number(mStr) || 0).padStart(2, '0')}`;
}

function formatLocalYMD(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function normalizeDate(raw: unknown): string {
  const s = String(raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const lower = s.toLowerCase();
  const base = new Date();
  base.setHours(12, 0, 0, 0);
  if (!lower || lower === 'today') return formatLocalYMD(base);
  if (lower === 'tomorrow') {
    base.setDate(base.getDate() + 1);
    return formatLocalYMD(base);
  }
  const dayMap: Record<string, number> = {
    sun: 0,
    mon: 1,
    tue: 2,
    wed: 3,
    thu: 4,
    fri: 5,
    sat: 6,
  };
  const key = lower.replace(/^next\s+/, '').slice(0, 3);
  if (key in dayMap) {
    const target = dayMap[key];
    let diff = (target - base.getDay() + 7) % 7;
    if (diff === 0) diff = 7;
    base.setDate(base.getDate() + diff);
    return formatLocalYMD(base);
  }
  const parsed = Date.parse(s);
  if (!Number.isNaN(parsed)) return formatLocalYMD(new Date(parsed));
  return todayYMD();
}

function normalizeColor(raw: unknown, fallbackIndex = 0): SubjectColor {
  const s = String(raw || '').toLowerCase() as SubjectColor;
  if (VALID_COLORS.includes(s)) return s;
  return VALID_COLORS[fallbackIndex % VALID_COLORS.length];
}

const APP_KNOWLEDGE_MANUAL = `
=== AKADEMIAI COMPLETE APP MANUAL (KNOW EVERYTHING ABOUT THIS APP) ===
akademiai is an all-in-one Student Workspace, Study Library, Portfolio, Calendar & Community OS.

PAGES IN THE LEFT SIDEBAR:
1. Dashboard (route: "command"): Your daily academic hub with the 5-metric Workspace Overview strip, My Subjects, Latest Discussions, My Notes, To Do Tasks (All / To Do / In Progress / Completed), and interactive 7-day My Planner.
2. Subjects & Notes (route: "notes"): Separated into clean views — a full-screen "Subjects" overview grid showing all school subjects at once, an "All Notes" browser, and a spacious full-width Markdown Note Writing Studio (auto-saved, linked Library PDFs, highlight text to Ask Co-Pilot).
3. Calendar (route: "calendar"): Class Timetable matrix, Month view with Day Agenda, Week view, and optional Connected Google Calendar tab. Supports importing timetable screenshots, exporting/importing .ics files, and 1-click "Add to Google Calendar" on events.
4. My Library (route: "library"): "My Shelf" (private PDFs, Google Drive/YouTube/arXiv links, and Markdown guides) and "Campus Library" (public student resources). Split-Pane Reader with page progress, highlight clips, and AI help.
5. Project Vault (route: "projects"): Store coding, research, design, competition, or club projects (plus direct import from GitHub). Toggle "On Portfolio" to display on your public profile.
6. Rooms (route: "rooms"): Discord-style Study Rooms & Friends workspace with Public Subject Rooms (MA Math, CS, CH Chemistry, PH Physics, EN English), Private Study Groups, real Friend Requests (Online/All/Pending/Add Friend), Direct Messages, Active Now live status, pinned messages, reactions, photo/Studio sharing, "@ai" inline tutor, and live WebRTC Voice, Video & Screen-Share Calls!
7. Studio (route: "studio"): Collaborative Visual Study Studio with a visible Works Switcher panel, real-time co-editing with friends (invite -> accept/decline), Full Screen immersive mode, touchpad pinch & mouse wheel zoom, and 3 live views — Whiteboard Canvas (pen, highlighter, boxes, arrows, pastel sticky notes, AI explanation cards, floating mini-flashcards), Mindmap View (draggable Bezier-connected concept graph, AI node expansion, auto-layout, linked flashcards), and Active Recall Flashcards (spaced repetition + typed AI conceptual grading + AI hints).
8. My Portfolio (route: "profile"): Public student profile (/u/handle) with interactive drag-and-zoom photo framing, Honors & Certificates, Portfolio showcase, Published Blogs, and 1-click Print-to-PDF export.

TOP BAR, VOICE & SETTINGS:
- Push-to-Talk Voice Command Pill (Hold Ctrl+Shift+G / Cmd+Shift+G): Speak anywhere in the app and release the keys to have akademiai Co-Pilot immediately act on your request or answer your question!
- Search Bar (Ctrl+K / Cmd+K): Jump to any page, task, note, library item, project, or study room.
- "+ New" Button: Quick shortcut to create a Task, Note, Event, Library Resource, Project, or Community Post.
- Settings / Preferences (in left nav bar & profile menu): Change Light/Dark mode, choose between Color Palettes, and manage account.
- Co-Pilot Button (Ctrl+J / Cmd+J): Opens YOU — the full-control AI Workspace Co-Pilot!
`;

function buildLiveWorkspaceSnapshot(): string {
  const s = useCampusStore.getState();
  const now = new Date();
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const upcoming7Days = Array.from({ length: 8 }, (_, offset) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, 12, 0, 0);
    const label = offset === 0 ? 'Today' : offset === 1 ? 'Tomorrow' : dayNames[d.getDay()];
    return `${label} (${dayNames[d.getDay()]}): ${formatLocalYMD(d)}`;
  });
  const langSpec = getLanguageSpec(s.language);

  return JSON.stringify(
    {
      todayDate: todayYMD(),
      currentLocalTime: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
      currentDayOfWeek: dayNames[now.getDay()],
      upcoming7Days,
      preferredLanguage: `${langSpec.englishName} (${langSpec.nativeName}, code: ${langSpec.code})`,
      currentPage: s.activeRoute,
      currentCalendarView: s.calendarSubView,
      currentTheme: s.theme,
      profile: s.userProfile
        ? {
            name: s.userProfile.name,
            handle: s.userProfile.handle,
            school: s.userProfile.school,
            graduationYear: s.userProfile.graduationYear,
            gpa: s.userProfile.gpa,
            headline: s.userProfile.headline,
            streakDays: s.userProfile.streakDays,
            focusMinutesTotal: s.userProfile.focusMinutesTotal,
            testScores: s.userProfile.testScores,
          }
        : null,
      subjects: s.subjects.map((x) => ({ id: x.id, name: x.name, teacher: x.teacherOrSource, color: x.color })),
      tasks: s.tasks.slice(0, 25).map((t) => ({
        id: t.id,
        title: t.title,
        status: t.status,
        priority: t.priority,
        dueDate: t.dueDate,
      })),
      timetableSlotCount: s.timetable.length,
      timetableSample: s.timetable.slice(0, 15).map((sl) => ({
        id: sl.id,
        dayOfWeek: sl.dayOfWeek,
        startTime: sl.startTime,
        endTime: sl.endTime,
        subjectName: sl.subjectName,
        roomOrLink: sl.roomOrLink,
      })),
      upcomingEvents: s.events.slice(0, 15).map((e) => ({
        id: e.id,
        title: e.title,
        date: e.date,
        startTime: e.startTime,
        category: e.category,
      })),
      notes: s.notes.slice(0, 15).map((n) => ({ id: n.id, title: n.title, subjectId: n.subjectId })),
      projects: s.myProjects.slice(0, 10).map((p) => ({
        id: p.id,
        title: p.title,
        status: p.status,
        showInPortfolio: p.showInPortfolio,
      })),
      libraryCount: s.myLibrary.length,
    },
    null,
    2
  );
}

const COPILOT_SYSTEM_INSTRUCTION = `You are akademiai Co-Pilot — the omniscient, full-control AI assistant built into akademiai.
You can do EVERYTHING a student asks:
1. Answer any academic/study question, review essays, solve problems from screenshots, transcribe & answer voice questions, or brainstorm ideas.
2. Explain ANY button, icon, page, or workflow in akademiai clearly and simply using the App Manual below.
3. DIRECTLY MODIFY THE STUDENT'S WORKSPACE by returning executable entries inside the "actions" array!

${APP_KNOWLEDGE_MANUAL}

CRITICAL OUTPUT FORMAT:
Return ONLY valid JSON with this exact shape:
{
  "heard": "If this was a voice request, write the exact clean transcript of what the student said; otherwise omit or echo their request briefly.",
  "plan": "1 short internal reasoning sentence stating the exact concrete CRUD actions you will execute.",
  "reply": "Friendly, crisp Markdown response in the student's language explaining exactly what you created, scheduled, updated, or answered.",
  "actions": [
    // 0 or more concrete actions to execute immediately in Firestore / app state
  ],
  "suggestedFollowUps": ["2-3 short helpful next prompts the student can click"]
}

AVAILABLE ACTIONS & EXACT PAYLOAD SCHEMAS:
1. {"type": "clear_timetable", "payload": {}} — Deletes all existing timetable slots (use if user asks to replace/clear their timetable).
2. {"type": "add_timetable_slots", "payload": {"slots": [{"dayOfWeek": "Mon|Tue|Wed|Thu|Fri|Sat|Sun", "startTime": "08:30", "endTime": "09:15", "subjectName": "Chem SL", "roomOrLink": "G. Norqulova · Chem Lab", "color": "cobalt|emerald|amber|orange|slate"}]}}
   *** TIMETABLE PHOTO EXTRACTION RULE ***:
   When the student uploads a screenshot/photo of a school schedule or timetable and asks to upload/import/add it to their calendar/timetable:
   - Carefully transcribe EVERY SINGLE non-empty class cell across ALL visible days (Mon-Fri or Mon-Sat) and ALL periods/rows! Do NOT sample or truncate—include ALL classes in the "slots" array!
   - Skip LUNCH, SUPPER, BREAK, or empty cells unless explicitly asked.
   - Use 24-hour HH:mm format for startTime and endTime (e.g., "08:30", "13:30", "17:00").
   - Put Teacher name and Room together in "roomOrLink" (e.g., "M. Umirov · CS Lab").
   - Assign a consistent color per subject across the whole week.
   - ALSO include an "add_subjects" action for any distinct academic subjects found in the timetable that aren't already in their subjects list!
   - ALSO include {"type": "navigate", "payload": {"route": "calendar", "calendarSubView": "timetable"}} so the app immediately opens their newly populated Weekly Class Timetable!
3. {"type": "delete_timetable_slot", "payload": {"id": "slot_id"}}
4. {"type": "add_subjects", "payload": {"subjects": [{"name": "Chemistry SL", "teacherOrSource": "G. Norqulova", "currentGrade": "", "color": "emerald"}]}}
5. {"type": "delete_subject", "payload": {"id": "subject_id"}}
6. {"type": "add_tasks", "payload": {"tasks": [{"title": "Finish Chem Lab report", "priority": "high|medium|low", "dueDate": "YYYY-MM-DD or null", "status": "todo|doing|done", "subjectName": "optional subject name"}]}}
7. {"type": "update_task", "payload": {"id": "task_id", "title": "optional", "status": "todo|doing|done", "priority": "low|medium|high", "dueDate": "YYYY-MM-DD or null"}}
8. {"type": "delete_task", "payload": {"id": "task_id"}}
9. {"type": "add_events", "payload": {"events": [{"title": "Physics Exam", "category": "class|exam|assignment|university_deadline|club|focus_block", "date": "YYYY-MM-DD", "startTime": "15:00", "endTime": "16:00", "subjectName": "optional", "notes": ""}]}}
10. {"type": "delete_event", "payload": {"id": "event_id"}}
11. {"type": "create_note", "payload": {"title": "Note title", "contentMarkdown": "## Key Concepts\\n\\n- Thorough structured study notes...", "subjectName": "optional", "tags": ["tag1"]}}
12. {"type": "update_note", "payload": {"id": "note_id", "title": "optional", "contentMarkdown": "optional"}}
13. {"type": "delete_note", "payload": {"id": "note_id"}}
14. {"type": "create_studio", "payload": {"title": "Cellular Respiration", "subjectName": "optional"}}
15. {"type": "add_project", "payload": {"title": "...", "tagline": "...", "descriptionMarkdown": "...", "category": "code|research|design|presentation|competition|club", "status": "idea|building|completed", "skills": ["..."], "showInPortfolio": true}}
16. {"type": "update_project", "payload": {"id": "project_id", "status": "optional", "showInPortfolio": true}}
17. {"type": "delete_project", "payload": {"id": "project_id"}}
18. {"type": "add_library_item", "payload": {"title": "...", "description": "...", "category": "Mathematics|Economics|Computer Science|Languages & IELTS|Sciences|Admissions|General", "resourceType": "markdown_guide|cheat_sheet|link|pdf|video", "fileUrl": "optional url", "contentMarkdown": "optional markdown", "isPublic": false}}
19. {"type": "update_profile", "payload": {"name": "optional", "school": "optional", "graduationYear": 2027, "headline": "optional", "bio": "optional", "gpa": "optional"}}
20. {"type": "set_theme", "payload": {"theme": "light|dark"}}
21. {"type": "set_language", "payload": {"language": "en|es|ar|da|de|fr|it|tl|hi|nl|pt|cs|pl|he|id|ja|ko|zh|ru|el|hr|tr|fa|sv|th"}}
22. {"type": "navigate", "payload": {"route": "command|studio|calendar|notes|library|projects|rooms|profile", "calendarSubView": "optional: month|week|timetable"}}

IRONCLAD EXECUTION RULES (CRITICAL — NEVER VIOLATE):
1. NEVER just emit "navigate" when the student asks to CREATE, WRITE, ADD, PUT, SCHEDULE, UPDATE, or DELETE something! Always emit the ACTUAL data-mutation action FIRST, then optionally navigate so they see the result!
   - Example A ("Create a note about photosynthesis" or "Make a biology note on mitosis"):
     MUST emit {"type": "create_note", "payload": {"title": "...", "contentMarkdown": "## Overview\\n\\n...(well-structured study notes)...", "subjectName": "Biology", "tags": ["biology"]}} AND {"type": "navigate", "payload": {"route": "notes"}}.
   - Example B ("Put a math exam on my calendar tomorrow at 3pm" or "Schedule study session Friday 5 to 6"):
     Look up the exact YYYY-MM-DD date from upcoming7Days in LIVE WORKSPACE STATE! MUST emit {"type": "add_events", "payload": {"events": [{"title": "Math Exam", "category": "exam", "date": "2026-11-30", "startTime": "15:00", "endTime": "16:00", "subjectName": "Math", "notes": ""}]}} AND {"type": "navigate", "payload": {"route": "calendar", "calendarSubView": "month"}}.
   - Example C ("Add a task to finish essay by Wednesday"):
     MUST emit {"type": "add_tasks", "payload": {"tasks": [{"title": "Finish essay", "priority": "high", "dueDate": "<exact YYYY-MM-DD from upcoming7Days>", "status": "todo"}]}}.
2. Always use 24-hour HH:mm times (e.g. 3pm -> "15:00", 8:30am -> "08:30") and exact YYYY-MM-DD dates using upcoming7Days.
3. If the student says "create a note" without dictating full paragraphs, write genuinely helpful, well-structured Markdown content (or a clean template if it's a blank reminder note) — NEVER leave content empty unless they asked for a blank note!
4. Never pretend you changed something without putting the exact action in "actions".
5. Respond in the student's preferredLanguage from LIVE WORKSPACE STATE (or match the language they spoke/wrote in if different).
6. If the user is only asking a study or app question, set "actions": [] and give a clear, accurate reply.
`;

export async function runCopilotTurn(params: {
  userMessage: string;
  history: CopilotTurnMessage[];
  contextTitle?: string;
  contextText?: string;
  imageBase64?: string;
  imageMimeType?: string;
  documentBase64?: string;
  documentMimeType?: string;
  audioBase64?: string;
  audioMimeType?: string;
}): Promise<{
  reply: string;
  heard?: string;
  receipts: ExecutedActionReceipt[];
  suggestedFollowUps: string[];
  meta: AIExecutionMeta;
}> {
  const store = useCampusStore.getState();
  const snapshot = buildLiveWorkspaceSnapshot();

  const recentHistory = params.history
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'STUDENT' : 'CO-PILOT'}: ${m.text.slice(0, 500)}`)
    .join('\n');

  const cleanText = (params.userMessage || '').trim();

  const buildPrompt = (withAudio: boolean) =>
    [
      `LIVE WORKSPACE STATE:\n${snapshot}`,
      recentHistory ? `RECENT CONVERSATION:\n${recentHistory}` : '',
      params.contextTitle || params.contextText
        ? `ATTACHED FILE / CONTEXT (${params.contextTitle || 'Document'}):\n"""\n${(params.contextText || '').slice(0, 7500)}\n"""`
        : '',
      withAudio
        ? `VOICE COMMAND (attached audio clip${cleanText ? `; browser live caption hint: "${cleanText}"` : ''}):
Listen carefully to every word the student spoke.
1. Put their exact request into "heard".
2. Reason carefully in "plan" about ALL concrete workspace actions needed (e.g. create_note, add_events, add_tasks, add_timetable_slots, create_studio, update_task, etc.).
3. Emit EVERY required action in "actions" (NEVER just navigate without actually creating/scheduling/editing what they asked for!).
4. Confirm clearly in "reply".`
        : params.documentBase64
          ? `The student attached a DOCUMENT (${params.contextTitle || 'PDF'}) along with their request: "${cleanText || 'Read this document, summarize key points, and help me study from it.'}"`
          : params.imageBase64
            ? `The student attached an IMAGE/SCREENSHOT along with their request: "${cleanText || 'Inspect this image and help me with it.'}"`
            : `STUDENT REQUEST: "${cleanText}"\nRemember: if they ask to create/add/schedule/edit/delete anything, emit the concrete action(s) in "actions" (not just navigate!).`,
    ]
      .filter(Boolean)
      .join('\n\n');

  const cleanAudioMime = params.audioMimeType
    ? params.audioMimeType.split(';')[0].trim() || 'audio/webm'
    : 'audio/webm';

  const mediaPart = params.imageBase64
    ? { mimeType: params.imageMimeType || 'image/jpeg', data: params.imageBase64 }
    : params.documentBase64
      ? { mimeType: params.documentMimeType || 'application/pdf', data: params.documentBase64 }
      : params.audioBase64
        ? { mimeType: cleanAudioMime, data: params.audioBase64 }
        : undefined;

  let res;
  try {
    res = await invokeCopilotStructured({
      settings: store.aiSettings,
      prompt: buildPrompt(Boolean(params.audioBase64)),
      systemInstruction: COPILOT_SYSTEM_INSTRUCTION,
      mediaPart,
      preferReasoning: true,
      onCircuitTrip: store.tripGroqCircuitBreaker,
    });
  } catch (err) {
    // If multimodal audio upload fails (e.g. browser codec quirk) but we captured a live speech transcript,
    // seamlessly retry with the transcribed text so the user's voice task still executes!
    if (params.audioBase64 && cleanText) {
      res = await invokeCopilotStructured({
        settings: store.aiSettings,
        prompt: buildPrompt(false),
        systemInstruction: COPILOT_SYSTEM_INSTRUCTION,
        preferReasoning: true,
        onCircuitTrip: store.tripGroqCircuitBreaker,
      });
    } else {
      throw err;
    }
  }

  let parsed: RawCopilotJson;
  try {
    parsed = parseSelfHealingJson<RawCopilotJson>(res.data);
    if (!parsed || typeof parsed.reply !== 'string') {
      parsed = { reply: res.data, actions: [] };
    }
  } catch {
    parsed = { reply: res.data, actions: [] };
  }

  const actions = Array.isArray(parsed.actions) ? parsed.actions : [];
  const receipts = await executeCopilotActions(actions);

  return {
    reply: parsed.reply,
    heard: typeof parsed.heard === 'string' && parsed.heard.trim() ? parsed.heard.trim() : cleanText || undefined,
    receipts,
    suggestedFollowUps: Array.isArray(parsed.suggestedFollowUps)
      ? parsed.suggestedFollowUps.slice(0, 3)
      : [],
    meta: res.meta,
  };
}

export async function executeCopilotActions(
  actions: CopilotAction[]
): Promise<ExecutedActionReceipt[]> {
  const store = useCampusStore.getState();
  const uid = store.authUid;
  const userProfile = store.userProfile;
  const receipts: ExecutedActionReceipt[] = [];

  const findSubjectIdByName = (name: unknown): string | null => {
    const q = String(name || '').trim().toLowerCase();
    if (!q) return null;
    const found = useCampusStore
      .getState()
      .subjects.find((s) => s.name.toLowerCase() === q || s.name.toLowerCase().includes(q));
    return found?.id ?? null;
  };

  for (const action of actions) {
    const p = action.payload || {};
    try {
      switch (action.type) {
        case 'clear_timetable': {
          if (!uid) break;
          const existing = useCampusStore.getState().timetable;
          await Promise.all(existing.map((slot) => deleteTimetableSlot(uid, slot.id)));
          receipts.push({
            type: action.type,
            label: `Cleared ${existing.length} previous timetable slot(s)`,
            ok: true,
          });
          break;
        }

        case 'add_timetable_slots': {
          if (!uid) break;
          const rawSlots = Array.isArray(p.slots) ? (p.slots as Array<Record<string, unknown>>) : [];
          const existingKeys = new Set(
            useCampusStore
              .getState()
              .timetable.map(
                (sl) => `${sl.dayOfWeek}|${sl.startTime}|${sl.subjectName.toLowerCase()}`
              )
          );

          const toInsert = rawSlots
            .map((sl, idx) => {
              const dayOfWeek = normalizeDay(sl.dayOfWeek);
              const subjectName = String(sl.subjectName || '').trim();
              if (!dayOfWeek || !subjectName) return null;
              const startTime = normalizeTime(sl.startTime);
              const endTime = normalizeTime(sl.endTime);
              const key = `${dayOfWeek}|${startTime}|${subjectName.toLowerCase()}`;
              if (existingKeys.has(key)) return null;
              existingKeys.add(key);
              return {
                dayOfWeek,
                startTime,
                endTime,
                subjectName,
                roomOrLink: String(sl.roomOrLink || '').trim(),
                color: normalizeColor(sl.color, idx),
              };
            })
            .filter((x): x is NonNullable<typeof x> => Boolean(x));

          // Batch writes in chunks of 10 so Firestore streams smoothly
          for (let i = 0; i < toInsert.length; i += 10) {
            await Promise.all(
              toInsert.slice(i, i + 10).map((slot) => addTimetableSlot(uid, slot))
            );
          }

          const daysCovered = Array.from(new Set(toInsert.map((s) => s.dayOfWeek)));
          receipts.push({
            type: action.type,
            label: `Added ${toInsert.length} class slot(s) to Weekly Timetable`,
            detail:
              daysCovered.length > 0
                ? `Days synced: ${daysCovered.join(', ')}`
                : 'No duplicate-free slots to add',
            ok: true,
            navigateTo: 'calendar',
            calendarSubView: 'timetable',
          });
          break;
        }

        case 'delete_timetable_slot': {
          if (!uid || !p.id) break;
          await deleteTimetableSlot(uid, String(p.id));
          receipts.push({ type: action.type, label: 'Removed timetable slot', ok: true });
          break;
        }

        case 'add_subjects': {
          if (!uid) break;
          const rawSubjs = Array.isArray(p.subjects)
            ? (p.subjects as Array<Record<string, unknown>>)
            : [];
          const existingNames = new Set(
            useCampusStore.getState().subjects.map((s) => s.name.trim().toLowerCase())
          );
          const toAdd = rawSubjs
            .map((s, idx) => {
              const name = String(s.name || '').trim();
              if (!name || existingNames.has(name.toLowerCase())) return null;
              existingNames.add(name.toLowerCase());
              return {
                name,
                teacherOrSource: String(s.teacherOrSource || '').trim(),
                currentGrade: String(s.currentGrade || '').trim(),
                color: normalizeColor(s.color, idx),
              };
            })
            .filter((x): x is NonNullable<typeof x> => Boolean(x));

          if (toAdd.length > 0) {
            await Promise.all(toAdd.map((subj) => addSubject(uid, subj)));
            receipts.push({
              type: action.type,
              label: `Added ${toAdd.length} subject(s)`,
              detail: toAdd.map((s) => s.name).join(', '),
              ok: true,
              navigateTo: 'notes',
            });
          }
          break;
        }

        case 'delete_subject': {
          if (!uid || !p.id) break;
          await deleteSubject(uid, String(p.id));
          receipts.push({ type: action.type, label: 'Deleted subject', ok: true });
          break;
        }

        case 'add_tasks': {
          if (!uid) break;
          const rawTasks = Array.isArray(p.tasks)
            ? (p.tasks as Array<Record<string, unknown>>)
            : p.task && typeof p.task === 'object'
              ? [p.task as Record<string, unknown>]
              : p.title
                ? [p]
                : [];
          let count = 0;
          for (const t of rawTasks) {
            const title = String(t.title || '').trim();
            if (!title) continue;
            const priority = (['low', 'medium', 'high'].includes(String(t.priority))
              ? String(t.priority)
              : 'medium') as TaskPriority;
            const status = (['todo', 'doing', 'done'].includes(String(t.status))
              ? String(t.status)
              : 'todo') as TaskStatus;
            await addTask(uid, {
              title,
              status,
              priority,
              dueDate: t.dueDate ? normalizeDate(t.dueDate) : null,
              subjectId: findSubjectIdByName(t.subjectName || t.subject),
              projectId: null,
            });
            count++;
          }
          if (count > 0) {
            receipts.push({
              type: action.type,
              label: `Added ${count} task(s) to Task Board`,
              ok: true,
              navigateTo: 'command',
            });
          }
          break;
        }

        case 'update_task': {
          if (!uid || !p.id) break;
          const patch: Record<string, unknown> = {};
          if (p.title) patch.title = String(p.title);
          if (p.status) patch.status = p.status;
          if (p.priority) patch.priority = p.priority;
          if (p.dueDate !== undefined) patch.dueDate = p.dueDate;
          await updateTask(uid, String(p.id), patch);
          receipts.push({
            type: action.type,
            label: `Updated task${p.status ? ` → ${String(p.status).toUpperCase()}` : ''}`,
            ok: true,
            navigateTo: 'command',
          });
          break;
        }

        case 'delete_task': {
          if (!uid || !p.id) break;
          await deleteTask(uid, String(p.id));
          receipts.push({ type: action.type, label: 'Deleted task', ok: true });
          break;
        }

        case 'add_events': {
          if (!uid) break;
          const rawEvents = Array.isArray(p.events)
            ? (p.events as Array<Record<string, unknown>>)
            : p.event && typeof p.event === 'object'
              ? [p.event as Record<string, unknown>]
              : p.title
                ? [p]
                : [];
          let count = 0;
          const createdTitles: string[] = [];
          for (const ev of rawEvents) {
            const title = String(ev.title || '').trim();
            if (!title) continue;
            const cat = (
              ['class', 'exam', 'assignment', 'university_deadline', 'club', 'focus_block'].includes(
                String(ev.category)
              )
                ? String(ev.category)
                : 'assignment'
            ) as EventCategory;
            const startTime = normalizeTime(ev.startTime || ev.time || '09:00', '09:00');
            const endTime = ev.endTime ? normalizeTime(ev.endTime, addOneHour(startTime)) : addOneHour(startTime);
            const dateStr = normalizeDate(ev.date);
            await addCalendarEvent(uid, {
              title,
              category: cat,
              date: dateStr,
              startTime,
              endTime,
              subjectId: findSubjectIdByName(ev.subjectName || ev.subject),
              linkedUniversityId: null,
              notes: String(ev.notes || ev.description || ''),
              completed: false,
            });
            createdTitles.push(`${title} (${dateStr} ${startTime})`);
            count++;
          }
          if (count > 0) {
            store.setCalendarSubView('month');
            store.navigate('calendar');
            receipts.push({
              type: action.type,
              label: `Scheduled ${count} calendar event${count === 1 ? '' : 's'}`,
              detail: createdTitles.join(', '),
              ok: true,
              navigateTo: 'calendar',
              calendarSubView: 'month',
            });
          }
          break;
        }

        case 'delete_event': {
          if (!uid || !p.id) break;
          await deleteCalendarEvent(uid, String(p.id));
          receipts.push({ type: action.type, label: 'Deleted calendar event', ok: true });
          break;
        }

        case 'create_note': {
          if (!uid) break;
          const notePayload =
            p.note && typeof p.note === 'object' ? (p.note as Record<string, unknown>) : p;
          const title = String(notePayload.title || 'AI Study Note').trim();
          const contentMarkdown = String(
            notePayload.contentMarkdown ||
              notePayload.content ||
              notePayload.body ||
              notePayload.markdown ||
              notePayload.text ||
              `## ${title}\n\n- `
          );
          const newId = await createNote(uid, {
            subjectId: findSubjectIdByName(notePayload.subjectName || notePayload.subject) || '',
            title,
            contentMarkdown,
            tags: Array.isArray(notePayload.tags) ? notePayload.tags.map(String) : ['copilot'],
            linkedLibraryIds: [],
          });
          store.setActiveNoteId(newId);
          store.navigate('notes');
          receipts.push({
            type: action.type,
            label: `Created note "${title}"`,
            ok: true,
            navigateTo: 'notes',
          });
          break;
        }

        case 'create_studio': {
          if (!uid || !userProfile) break;
          const title = String(p.title || 'Study Studio').trim().slice(0, 200);
          const subjId = findSubjectIdByName(p.subjectName || p.subject);
          const subjObj = subjId ? useCampusStore.getState().subjects.find((s) => s.id === subjId) : null;
          const studioId = await createStudioWorkspace(userProfile, {
            title,
            subjectId: subjObj?.id ?? null,
            subjectName: (subjObj?.name || String(p.subjectName || 'General Study')).slice(0, 120),
            materials: [],
            strokes: [],
            items: [],
            mindmapNodes: [],
            flashcards: [],
          });
          store.setActiveStudioId(studioId);
          store.navigate('studio');
          receipts.push({
            type: action.type,
            label: `Created Studio "${title}"`,
            ok: true,
            navigateTo: 'studio',
          });
          break;
        }

        case 'update_note': {
          if (!uid || !p.id) break;
          const patch: Record<string, unknown> = {};
          if (p.title) patch.title = String(p.title);
          if (p.contentMarkdown !== undefined) patch.contentMarkdown = String(p.contentMarkdown);
          await updateNote(uid, String(p.id), patch);
          receipts.push({ type: action.type, label: 'Updated study note', ok: true, navigateTo: 'notes' });
          break;
        }

        case 'delete_note': {
          if (!uid || !p.id) break;
          await deleteNote(uid, String(p.id));
          receipts.push({ type: action.type, label: 'Deleted study note', ok: true });
          break;
        }

        case 'add_project': {
          if (!uid || !userProfile) break;
          const title = String(p.title || 'New Project').trim();
          await createProject({
            ownerUid: uid,
            ownerName: userProfile.name,
            ownerHandle: userProfile.handle,
            title,
            tagline: String(p.tagline || ''),
            descriptionMarkdown: String(p.descriptionMarkdown || ''),
            category: (['code', 'research', 'design', 'presentation', 'competition', 'club'].includes(
              String(p.category)
            )
              ? String(p.category)
              : 'code') as ProjectCategory,
            status: (['idea', 'building', 'completed'].includes(String(p.status))
              ? String(p.status)
              : 'building') as ProjectStatus,
            skills: Array.isArray(p.skills) ? p.skills.map(String) : [],
            links: [],
            thumbnailUrl: null,
            showInPortfolio: Boolean(p.showInPortfolio ?? true),
          });
          receipts.push({
            type: action.type,
            label: `Added project "${title}"`,
            ok: true,
            navigateTo: 'projects',
          });
          break;
        }

        case 'update_project': {
          if (!p.id) break;
          const patch: Record<string, unknown> = {};
          if (p.status) patch.status = p.status;
          if (p.showInPortfolio !== undefined) patch.showInPortfolio = Boolean(p.showInPortfolio);
          if (p.tagline) patch.tagline = String(p.tagline);
          await updateProject(String(p.id), patch);
          receipts.push({ type: action.type, label: 'Updated project', ok: true, navigateTo: 'projects' });
          break;
        }

        case 'delete_project': {
          if (!p.id) break;
          await deleteProject(String(p.id));
          receipts.push({ type: action.type, label: 'Deleted project', ok: true });
          break;
        }

        case 'add_library_item': {
          if (!uid || !userProfile) break;
          const title = String(p.title || 'Study Resource').trim();
          await createLibraryItem({
            ownerUid: uid,
            ownerName: userProfile.name,
            ownerHandle: userProfile.handle,
            title,
            description: String(p.description || ''),
            resourceType: p.contentMarkdown ? 'markdown_guide' : 'link',
            category: (p.category as LibraryCategory) || 'General',
            subjectId: findSubjectIdByName(p.subjectName),
            fileUrl: p.fileUrl ? String(p.fileUrl) : null,
            contentMarkdown: p.contentMarkdown ? String(p.contentMarkdown) : null,
            isPublic: Boolean(p.isPublic ?? false),
            readingStatus: 'to_read',
            currentPage: 1,
            totalPages: 1,
            clips: [],
            upvotedBy: [],
            savedCount: 0,
            clonedFromId: null,
          });
          receipts.push({
            type: action.type,
            label: `Saved "${title}" to Library`,
            ok: true,
            navigateTo: 'library',
          });
          break;
        }

        case 'update_profile': {
          if (!uid) break;
          const patch: Record<string, unknown> = {};
          if (p.name) patch.name = String(p.name);
          if (p.school !== undefined) patch.school = String(p.school);
          if (p.graduationYear) patch.graduationYear = Number(p.graduationYear);
          if (p.headline !== undefined) patch.headline = String(p.headline);
          if (p.bio !== undefined) patch.bio = String(p.bio);
          if (p.gpa !== undefined) patch.gpa = String(p.gpa);
          await createOrUpdateUserProfile(uid, patch);
          receipts.push({
            type: action.type,
            label: 'Updated Student Profile',
            detail: Object.keys(patch).join(', '),
            ok: true,
            navigateTo: 'profile',
          });
          break;
        }

        case 'set_theme': {
          const t = String(p.theme) === 'dark' ? 'dark' : 'light';
          store.setTheme(t);
          receipts.push({
            type: action.type,
            label: `Switched theme to ${t === 'dark' ? 'Obsidian Dark' : 'Studio Light'}`,
            ok: true,
          });
          break;
        }

        case 'set_language': {
          const code = String(p.language || 'en').toLowerCase() as LanguageCode;
          if (LANGUAGE_MAP.has(code)) {
            const spec = getLanguageSpec(code);
            store.setLanguage(code);
            receipts.push({
              type: action.type,
              label: `Switched language to ${spec.nativeName}`,
              ok: true,
            });
          }
          break;
        }

        case 'navigate': {
          const validRoutes: CampusRoute[] = [
            'command',
            'studio',
            'rooms',
            'community',
            'feed',
            'chat',
            'library',
            'calendar',
            'notes',
            'projects',
            'profile',
          ];
          const route = String(p.route || 'command') as CampusRoute;
          if (validRoutes.includes(route)) {
            if (
              route === 'calendar' &&
              ['month', 'week', 'timetable'].includes(String(p.calendarSubView))
            ) {
              store.setCalendarSubView(p.calendarSubView as 'month' | 'week' | 'timetable');
            }
            store.navigate(route);
            receipts.push({
              type: action.type,
              label: `Opened ${route === 'command' ? 'Home Dashboard' : route}`,
              ok: true,
            });
          }
          break;
        }

        default:
          break;
      }
    } catch (err) {
      receipts.push({
        type: action.type,
        label: `Action "${action.type}" failed`,
        detail: err instanceof Error ? err.message : 'Unexpected error',
        ok: false,
      });
    }
  }

  // Validate day list usage cleanly
  void VALID_DAYS;
  return receipts;
}
