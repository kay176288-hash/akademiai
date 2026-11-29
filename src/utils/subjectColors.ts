import type { SubjectColor } from '../types';

export const SUBJECT_COLOR_STYLES: Record<
  SubjectColor,
  { border: string; bgSoft: string; text: string; dot: string; hex: string }
> = {
  cobalt: {
    border: 'border-l-[var(--accent-cobalt)]',
    bgSoft: 'bg-[var(--accent-cobalt-soft)]',
    text: 'text-[var(--accent-cobalt)]',
    dot: 'bg-[var(--accent-cobalt)]',
    hex: 'var(--accent-cobalt)',
  },
  emerald: {
    border: 'border-l-[var(--accent-emerald)]',
    bgSoft: 'bg-[var(--accent-emerald-soft)]',
    text: 'text-[var(--accent-emerald)]',
    dot: 'bg-[var(--accent-emerald)]',
    hex: 'var(--accent-emerald)',
  },
  amber: {
    border: 'border-l-[var(--accent-amber)]',
    bgSoft: 'bg-[var(--accent-amber-soft)]',
    text: 'text-[var(--accent-amber)]',
    dot: 'bg-[var(--accent-amber)]',
    hex: 'var(--accent-amber)',
  },
  orange: {
    border: 'border-l-[var(--accent-orange)]',
    bgSoft: 'bg-[var(--accent-orange-soft)]',
    text: 'text-[var(--accent-orange)]',
    dot: 'bg-[var(--accent-orange)]',
    hex: 'var(--accent-orange)',
  },
  slate: {
    border: 'border-l-[var(--accent-slate)]',
    bgSoft: 'bg-[var(--accent-slate-soft)]',
    text: 'text-[var(--accent-slate)]',
    dot: 'bg-[var(--accent-slate)]',
    hex: 'var(--accent-slate)',
  },
};

export function getTodayWeekday(): 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun' {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
  return days[new Date().getDay()];
}

export function daysUntil(ymd: string | null | undefined): number | null {
  if (!ymd) return null;
  const target = new Date(`${ymd}T23:59:59`).getTime();
  if (Number.isNaN(target)) return null;
  return Math.ceil((target - Date.now()) / 86_400_000);
}
