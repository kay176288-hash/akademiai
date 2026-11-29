import type {
  CalendarEvent,
  DayOfWeek,
  EventCategory,
  NoteDoc,
  SubjectColor,
  SubjectDoc,
  TimetableSlot,
} from '../types';

const DOW_TO_ICS: Record<DayOfWeek, string> = {
  Mon: 'MO',
  Tue: 'TU',
  Wed: 'WE',
  Thu: 'TH',
  Fri: 'FR',
  Sat: 'SA',
  Sun: 'SU',
};

const ICS_TO_DOW: Record<string, DayOfWeek> = {
  MO: 'Mon',
  TU: 'Tue',
  WE: 'Wed',
  TH: 'Thu',
  FR: 'Fri',
  SA: 'Sat',
  SU: 'Sun',
};

const JS_TO_DOW: DayOfWeek[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const SLOT_COLORS: SubjectColor[] = ['cobalt', 'emerald', 'amber', 'orange', 'slate'];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function unescapeIcsText(text: string): string {
  return text
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

function getNextDateForDow(dow: DayOfWeek): string {
  const targetIdx = JS_TO_DOW.indexOf(dow);
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  const diff = (targetIdx - d.getDay() + 7) % 7;
  d.setDate(d.getDate() + diff);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function addOneDayYmd(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const next = new Date(y, (m || 1) - 1, (d || 1) + 1, 12, 0, 0);
  return `${next.getFullYear()}${pad2(next.getMonth() + 1)}${pad2(next.getDate())}`;
}

function compactDateTime(ymd: string, hhmm: string): string {
  const cleanDate = ymd.replace(/-/g, '');
  const [h = '09', m = '00'] = hhmm.split(':');
  return `${cleanDate}T${pad2(Number(h))}${pad2(Number(m))}00`;
}

/**
 * Generates an official pre-filled Google Calendar event/class/deadline URL.
 */
export function buildGoogleCalendarUrl(params: {
  title: string;
  date?: string; // YYYY-MM-DD (optional if dayOfWeek is provided)
  startTime?: string; // HH:mm
  endTime?: string; // HH:mm
  allDay?: boolean;
  dayOfWeek?: DayOfWeek;
  location?: string;
  details?: string;
}): string {
  const dateStr =
    params.date ||
    (params.dayOfWeek ? getNextDateForDow(params.dayOfWeek) : getNextDateForDow('Mon'));

  let datesParam: string;
  if (params.allDay || (!params.startTime && !params.endTime)) {
    datesParam = `${dateStr.replace(/-/g, '')}/${addOneDayYmd(dateStr)}`;
  } else {
    const start = compactDateTime(dateStr, params.startTime || '09:00');
    const end = compactDateTime(dateStr, params.endTime || '10:00');
    datesParam = `${start}/${end}`;
  }

  const query = new URLSearchParams({
    action: 'TEMPLATE',
    text: params.title,
    dates: datesParam,
  });

  if (params.dayOfWeek) {
    query.set('recur', `RRULE:FREQ=WEEKLY;BYDAY=${DOW_TO_ICS[params.dayOfWeek]}`);
  }
  if (params.location) query.set('location', params.location);
  if (params.details) query.set('details', params.details);

  return `https://calendar.google.com/calendar/render?${query.toString()}`;
}

/**
 * Generates an RFC 5545 .ics calendar file containing weekly classes and events.
 * Works directly with Google Calendar, Apple Calendar, and Microsoft Outlook.
 */
export function generateWorkspaceIcs(params: {
  timetable: TimetableSlot[];
  events: CalendarEvent[];
}): string {
  const nowStamp = new Date()
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d+Z$/, 'Z');

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//akademiai//Student Schedule//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:akademiai Schedule',
  ];

  params.timetable.forEach((slot) => {
    const anchorYmd = getNextDateForDow(slot.dayOfWeek);
    lines.push(
      'BEGIN:VEVENT',
      `UID:akademiai-tt-${slot.id}@akademiai-app.web.app`,
      `DTSTAMP:${nowStamp}`,
      `DTSTART:${compactDateTime(anchorYmd, slot.startTime)}`,
      `DTEND:${compactDateTime(anchorYmd, slot.endTime)}`,
      `RRULE:FREQ=WEEKLY;BYDAY=${DOW_TO_ICS[slot.dayOfWeek]}`,
      `SUMMARY:${escapeIcsText(slot.subjectName)}`,
      ...(slot.roomOrLink ? [`LOCATION:${escapeIcsText(slot.roomOrLink)}`] : []),
      'DESCRIPTION:Weekly class exported from akademiai',
      'END:VEVENT'
    );
  });

  params.events.forEach((ev) => {
    if (!ev.date) return;
    lines.push(
      'BEGIN:VEVENT',
      `UID:akademiai-ev-${ev.id}@akademiai-app.web.app`,
      `DTSTAMP:${nowStamp}`,
      `DTSTART:${compactDateTime(ev.date, ev.startTime || '09:00')}`,
      `DTEND:${compactDateTime(ev.date, ev.endTime || '10:00')}`,
      `SUMMARY:${escapeIcsText(ev.title)}`,
      ...(ev.notes ? [`DESCRIPTION:${escapeIcsText(ev.notes)}`] : []),
      'END:VEVENT'
    );
  });

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export function triggerTextFileDownload(filename: string, content: string, mime = 'text/calendar') {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface ParsedIcsResult {
  events: Array<{
    title: string;
    date: string;
    startTime: string;
    endTime: string;
    category: EventCategory;
    notes: string;
  }>;
  timetableSlots: Array<{
    dayOfWeek: DayOfWeek;
    startTime: string;
    endTime: string;
    subjectName: string;
    roomOrLink: string;
    color: SubjectColor;
  }>;
}

function parseIcsDateValue(raw: string): { ymd: string; hhmm: string; dow: DayOfWeek } | null {
  const val = raw.trim();
  // Format: YYYYMMDDTHHMMSSZ or YYYYMMDDTHHMMSS
  const dtMatch = val.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/);
  if (dtMatch) {
    const [, y, m, d, hh, mm, , isUtc] = dtMatch;
    if (isUtc) {
      const utc = new Date(
        Date.UTC(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), 0)
      );
      return {
        ymd: `${utc.getFullYear()}-${pad2(utc.getMonth() + 1)}-${pad2(utc.getDate())}`,
        hhmm: `${pad2(utc.getHours())}:${pad2(utc.getMinutes())}`,
        dow: JS_TO_DOW[utc.getDay()],
      };
    }
    const local = new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), 0);
    return {
      ymd: `${y}-${m}-${d}`,
      hhmm: `${hh}:${mm}`,
      dow: JS_TO_DOW[local.getDay()],
    };
  }

  // Format: YYYYMMDD (all-day)
  const dMatch = val.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (dMatch) {
    const [, y, m, d] = dMatch;
    const local = new Date(Number(y), Number(m) - 1, Number(d), 12, 0, 0);
    return {
      ymd: `${y}-${m}-${d}`,
      hhmm: '09:00',
      dow: JS_TO_DOW[local.getDay()],
    };
  }
  return null;
}

/**
 * Parses an exported .ics file from Google Calendar, Apple Calendar, or Outlook into AXIOM events & weekly classes.
 */
export function parseIcsFile(icsText: string): ParsedIcsResult {
  const unfolded = icsText.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '');
  const blocks = unfolded.split(/BEGIN:VEVENT/i).slice(1);

  const events: ParsedIcsResult['events'] = [];
  const timetableSlots: ParsedIcsResult['timetableSlots'] = [];
  const subjectColorMap = new Map<string, SubjectColor>();

  const getColorForName = (name: string): SubjectColor => {
    const key = name.toLowerCase();
    const existing = subjectColorMap.get(key);
    if (existing) return existing;
    const chosen = SLOT_COLORS[subjectColorMap.size % SLOT_COLORS.length];
    subjectColorMap.set(key, chosen);
    return chosen;
  };

  for (const block of blocks) {
    const body = block.split(/END:VEVENT/i)[0] || '';
    const lines = body.split(/\r?\n/);
    let summary = '';
    let dtStartRaw = '';
    let dtEndRaw = '';
    let location = '';
    let description = '';
    let rrule = '';

    for (const line of lines) {
      const colonIdx = line.indexOf(':');
      if (colonIdx <= 0) continue;
      const prop = line.slice(0, colonIdx).toUpperCase();
      const val = line.slice(colonIdx + 1).trim();

      if (prop === 'SUMMARY' || prop.startsWith('SUMMARY;')) summary = unescapeIcsText(val);
      else if (prop === 'DTSTART' || prop.startsWith('DTSTART;')) dtStartRaw = val;
      else if (prop === 'DTEND' || prop.startsWith('DTEND;')) dtEndRaw = val;
      else if (prop === 'LOCATION' || prop.startsWith('LOCATION;')) location = unescapeIcsText(val);
      else if (prop === 'DESCRIPTION' || prop.startsWith('DESCRIPTION;'))
        description = unescapeIcsText(val);
      else if (prop === 'RRULE' || prop.startsWith('RRULE;')) rrule = val.toUpperCase();
    }

    if (!summary || !dtStartRaw) continue;
    const startParsed = parseIcsDateValue(dtStartRaw);
    if (!startParsed) continue;
    const endParsed = dtEndRaw ? parseIcsDateValue(dtEndRaw) : null;
    const endTime = endParsed?.hhmm || startParsed.hhmm;

    if (rrule.includes('FREQ=WEEKLY')) {
      const byDayMatch = rrule.match(/BYDAY=([A-Z,]+)/);
      const dows: DayOfWeek[] = byDayMatch
        ? byDayMatch[1]
            .split(',')
            .map((code) => ICS_TO_DOW[code.trim()])
            .filter(Boolean)
        : [startParsed.dow];

      dows.forEach((dow) => {
        timetableSlots.push({
          dayOfWeek: dow,
          startTime: startParsed.hhmm,
          endTime,
          subjectName: summary,
          roomOrLink: location,
          color: getColorForName(summary),
        });
      });
    } else {
      const lower = `${summary} ${description}`.toLowerCase();
      let category: EventCategory = 'class';
      if (lower.includes('exam') || lower.includes('quiz') || lower.includes('midterm') || lower.includes('final')) {
        category = 'exam';
      } else if (lower.includes('due') || lower.includes('homework') || lower.includes('assignment') || lower.includes('deadline')) {
        category = 'assignment';
      } else if (lower.includes('club') || lower.includes('meeting')) {
        category = 'club';
      }

      events.push({
        title: summary,
        date: startParsed.ymd,
        startTime: startParsed.hhmm,
        endTime,
        category,
        notes: [location, description].filter(Boolean).join(' · ').slice(0, 300),
      });
    }
  }

  return { events, timetableSlots };
}

/**
 * Normalizes a pasted Google Calendar embed URL, iframe snippet, or Gmail calendar address into an embeddable URL.
 */
export function resolveGoogleCalendarEmbedUrl(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  // If user pasted full <iframe> snippet from Google Calendar Settings
  const iframeMatch = trimmed.match(/src=["']([^"']+)["']/i);
  const candidate = iframeMatch ? iframeMatch[1] : trimmed;

  if (candidate.startsWith('https://calendar.google.com/calendar/embed')) {
    return candidate;
  }

  // If user pasted a direct email / Google Calendar ID
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(candidate)) {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    return `https://calendar.google.com/calendar/embed?src=${encodeURIComponent(
      candidate
    )}&ctz=${encodeURIComponent(tz)}&mode=WEEK&showTitle=0&showPrint=0&showTabs=1`;
  }

  if (candidate.startsWith('https://calendar.google.com/')) {
    return candidate;
  }

  return null;
}

export interface GitHubRepoSummary {
  id: number;
  name: string;
  description: string;
  htmlUrl: string;
  homepage: string;
  language: string | null;
  stars: number;
  topics: string[];
  updatedAt: string;
}

/**
 * Fetches real public repositories for any GitHub username (public REST API, zero auth keys required).
 */
export async function fetchPublicGitHubRepos(username: string): Promise<GitHubRepoSummary[]> {
  const clean = username.trim().replace(/^@/, '').replace(/^https?:\/\/github\.com\//i, '').split('/')[0];
  if (!clean) throw new Error('Enter a valid GitHub username.');

  const res = await fetch(
    `https://api.github.com/users/${encodeURIComponent(clean)}/repos?sort=updated&per_page=15`,
    { headers: { Accept: 'application/vnd.github+json' } }
  );

  if (res.status === 404) {
    throw new Error(`GitHub user "@${clean}" was not found.`);
  }
  if (!res.ok) {
    throw new Error(`Could not load repositories from GitHub (${res.status}).`);
  }

  const data = (await res.json()) as Array<{
    id: number;
    name: string;
    description: string | null;
    html_url: string;
    homepage: string | null;
    language: string | null;
    stargazers_count: number;
    topics?: string[];
    updated_at: string;
    fork?: boolean;
  }>;

  return data.map((r) => ({
    id: r.id,
    name: r.name,
    description: r.description || '',
    htmlUrl: r.html_url,
    homepage: r.homepage || '',
    language: r.language,
    stars: r.stargazers_count || 0,
    topics: Array.isArray(r.topics) ? r.topics : [],
    updatedAt: r.updated_at,
  }));
}

/**
 * Exports all AXIOM study notes into a Notion/Obsidian-friendly Markdown bundle.
 */
export function buildNotesMarkdownExport(notes: NoteDoc[], subjects: SubjectDoc[]): string {
  const subjMap = new Map(subjects.map((s) => [s.id, s.name]));
  return notes
    .map((n) => {
      const subjectName = subjMap.get(n.subjectId) || 'General';
      const tags = n.tags.length ? n.tags.map((t) => `#${t}`).join(' ') : '';
      return `---\ntitle: "${n.title.replace(/"/g, '\\"')}"\nsubject: "${subjectName}"\ntags: [${n.tags.join(', ')}]\n---\n\n# ${n.title}\n${tags ? `\n*${tags}*\n` : ''}\n${n.contentMarkdown.trim()}\n`;
    })
    .join('\n\n---\n\n');
}

/**
 * Parses an imported Markdown file from Notion or Obsidian into a clean note payload.
 */
export function parseMarkdownNoteUpload(
  filename: string,
  rawText: string
): { title: string; contentMarkdown: string; tags: string[] } {
  let content = rawText.trim();
  let title = filename.replace(/\.(md|markdown|txt)$/i, '').trim() || 'Imported Note';
  const tags: string[] = [];

  // Strip optional YAML frontmatter and extract title/tags
  const fmMatch = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (fmMatch) {
    const fm = fmMatch[1];
    const titleLine = fm.match(/^title:\s*["']?(.+?)["']?$/m);
    if (titleLine) title = titleLine[1].trim();
    const tagsLine = fm.match(/^tags:\s*\[([^\]]*)\]/m);
    if (tagsLine) {
      tagsLine[1]
        .split(',')
        .map((t) => t.trim().replace(/^["'#]+|["']+$/g, ''))
        .filter(Boolean)
        .forEach((t) => tags.push(t));
    }
    content = content.slice(fmMatch[0].length).trim();
  }

  // Fallback to first H1 heading if present
  const h1Match = content.match(/^#\s+(.+)$/m);
  if (h1Match && !fmMatch) {
    title = h1Match[1].trim();
  }

  return { title, contentMarkdown: content, tags };
}
