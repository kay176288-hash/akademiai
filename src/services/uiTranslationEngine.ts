import type { LanguageCode } from '../types';

const CACHE_PREFIX = 'akademiai_ui_tr_v1_';
const MAX_CACHE_ENTRIES = 1800;

// In-memory translation caches per language: original English string -> translated string
const memCache = new Map<LanguageCode, Map<string, string>>();
const inFlightKeys = new Map<string, Promise<string>>();

// Map our LanguageCode to Google Translate language codes where they differ
function toGoogleLangCode(lang: LanguageCode): string {
  if (lang === 'zh') return 'zh-CN';
  if (lang === 'he') return 'iw';
  return lang;
}

function getLangMap(lang: LanguageCode): Map<string, string> {
  let map = memCache.get(lang);
  if (map) return map;
  map = new Map<string, string>();
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(`${CACHE_PREFIX}${lang}`);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, string>;
        Object.entries(parsed).forEach(([k, v]) => {
          if (typeof v === 'string' && v.trim()) map!.set(k, v);
        });
      }
    } catch {
      // ignore corrupted cache
    }
  }
  memCache.set(lang, map);
  return map;
}

const persistTimers = new Map<LanguageCode, number>();

function schedulePersistCache(lang: LanguageCode) {
  if (typeof window === 'undefined') return;
  const existing = persistTimers.get(lang);
  if (existing) window.clearTimeout(existing);
  const id = window.setTimeout(() => {
    persistTimers.delete(lang);
    const map = memCache.get(lang);
    if (!map) return;
    try {
      // Keep most recent MAX_CACHE_ENTRIES entries
      const entries = Array.from(map.entries()).slice(-MAX_CACHE_ENTRIES);
      window.localStorage.setItem(
        `${CACHE_PREFIX}${lang}`,
        JSON.stringify(Object.fromEntries(entries))
      );
    } catch {
      // ignore storage quota
    }
  }, 450);
  persistTimers.set(lang, id);
}

const SKIP_EXACT = new Set([
  'akademiai',
  'akademiai AI',
  'akademiai Co-Pilot',
  'akademiai Voice Co-Pilot',
  'GitHub',
  'Google',
  'PDF',
  'URL',
  'AI',
  'arXiv',
  'YouTube',
  'Markdown',
  'LaTeX',
  'REC',
  'DM',
  'DMs',
  'Ctrl+J',
  'Ctrl+K',
  'Ctrl+Shift+G',
  '⌘K',
  '⌘J',
  'Esc',
  'Tab',
  'Enter',
  'Space',
]);

/**
 * Decides whether a short UI string should be translated (skips numbers, handles,
 * URLs, shortcuts, codes, and non-English strings).
 */
export function shouldTranslateUiText(raw: string): boolean {
  const s = raw.trim();
  if (s.length < 2) return false;
  if (s.length > 260) return false;
  if (SKIP_EXACT.has(s)) return false;

  // Must contain at least two ASCII Latin letters (skip numbers, symbols, already-translated non-Latin scripts)
  const latinLetters = s.match(/[A-Za-z]/g);
  if (!latinLetters || latinLetters.length < 2) return false;

  // Skip handles, hashtags, emails, URLs, file paths, page indicators (p.1/1), week codes (W49)
  if (/^[@#]/.test(s)) return false;
  if (/https?:\/\/|www\.|akademiai-app\.web\.app|@[\w.-]+\.\w+/i.test(s)) return false;
  if (/^(p\.\d+\/\d+|W\d+|\d+[%smhd]?|\d{1,2}:\d{2}(\s?[AP]M)?)$/i.test(s)) return false;
  if (/^[A-Z0-9]{1,3}$/.test(s)) return false; // 2-letter room codes like GN, MA, CS, ME, KK

  return true;
}

export function getCachedUiTranslation(lang: LanguageCode, text: string): string | null {
  if (lang === 'en') return text;
  const trimmed = text.trim();
  const hit = getLangMap(lang).get(trimmed);
  if (!hit) return null;
  // Preserve leading/trailing whitespace around inline React text nodes
  const lead = text.match(/^\s*/)?.[0] ?? '';
  const trail = text.match(/\s*$/)?.[0] ?? '';
  return `${lead}${hit}${trail}`;
}

async function fetchGoogleTranslateBatch(
  lang: LanguageCode,
  phrases: string[]
): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  if (phrases.length === 0) return result;

  const tl = toGoogleLangCode(lang);
  const sanitized = phrases.map((p) => p.replace(/\s*\n+\s*/g, ' '));
  const joined = sanitized.join('\n');
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(
    tl
  )}&dt=t&q=${encodeURIComponent(joined)}`;

  try {
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = (await resp.json()) as [Array<[string, string]>];
    const full = (data?.[0] || []).map((seg) => seg?.[0] || '').join('');
    const lines = full.split('\n');

    if (lines.length === phrases.length) {
      phrases.forEach((orig, idx) => {
        const tr = lines[idx]?.trim();
        if (tr) result.set(orig, tr);
      });
      return result;
    }
  } catch {
    // Fall through to individual fallback if batch split mismatched or throttled
  }

  // Fallback: translate each phrase individually (limited concurrency)
  const smallChunks = phrases.slice(0, 12);
  await Promise.all(
    smallChunks.map(async (orig) => {
      try {
        const singleUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(
          tl
        )}&dt=t&q=${encodeURIComponent(orig)}`;
        const r = await fetch(singleUrl);
        if (!r.ok) return;
        const d = (await r.json()) as [Array<[string, string]>];
        const tr = (d?.[0] || [])
          .map((seg) => seg?.[0] || '')
          .join('')
          .trim();
        if (tr) result.set(orig, tr);
      } catch {
        // ignore single phrase network error
      }
    })
  );

  return result;
}

/**
 * Translates an array of unique English UI phrases into `lang`, caching every result
 * in memory and localStorage so subsequent renders are synchronous and instantaneous.
 */
export async function translateUiPhrasesBatch(
  lang: LanguageCode,
  rawPhrases: string[]
): Promise<Map<string, string>> {
  const map = getLangMap(lang);
  const output = new Map<string, string>();
  if (lang === 'en') {
    rawPhrases.forEach((p) => output.set(p, p));
    return output;
  }

  const uniqueMissing: string[] = [];
  const seen = new Set<string>();

  for (const raw of rawPhrases) {
    const trimmed = raw.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    const cached = map.get(trimmed);
    if (cached) {
      output.set(trimmed, cached);
    } else if (shouldTranslateUiText(trimmed)) {
      uniqueMissing.push(trimmed);
    }
  }

  if (uniqueMissing.length === 0) return output;

  // Group into URL-safe chunks (~1100 chars / 22 phrases each)
  const chunks: string[][] = [];
  const awaitingPromises: Promise<unknown>[] = [];
  let cur: string[] = [];
  let curLen = 0;
  for (const phrase of uniqueMissing) {
    const key = `${lang}::${phrase}`;
    const existing = inFlightKeys.get(key);
    if (existing) {
      awaitingPromises.push(existing);
      continue;
    }
    if (cur.length >= 22 || curLen + phrase.length > 1100) {
      if (cur.length > 0) chunks.push(cur);
      cur = [phrase];
      curLen = phrase.length;
    } else {
      cur.push(phrase);
      curLen += phrase.length + 2;
    }
  }
  if (cur.length > 0) chunks.push(cur);

  await Promise.all([
    ...awaitingPromises,
    ...chunks.map(async (chunk) => {
      const batchPromise = fetchGoogleTranslateBatch(lang, chunk);
      chunk.forEach((p) => {
        const key = `${lang}::${p}`;
        inFlightKeys.set(
          key,
          batchPromise.then((res) => res.get(p) ?? p)
        );
      });

      try {
        const translated = await batchPromise;
        translated.forEach((val, orig) => {
          map.set(orig, val);
          output.set(orig, val);
        });
        if (translated.size > 0) {
          schedulePersistCache(lang);
        }
      } finally {
        chunk.forEach((p) => inFlightKeys.delete(`${lang}::${p}`));
      }
    }),
  ]);

  // Populate output for any phrases that resolved via an existing in-flight request
  for (const phrase of uniqueMissing) {
    const resolved = map.get(phrase);
    if (resolved) output.set(phrase, resolved);
  }

  return output;
}
