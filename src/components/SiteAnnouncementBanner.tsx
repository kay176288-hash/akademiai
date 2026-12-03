import { AlertTriangle, CheckCircle2, ExternalLink, Megaphone, X } from 'lucide-react';
import { useState } from 'react';
import { useCampusStore } from '../store/useCampusStore';

const DISMISSED_KEY = 'akademiai_dismissed_announcement_id';

export function SiteAnnouncementBanner() {
  const announcement = useCampusStore((s) => s.storageUsage?.announcement ?? null);
  const [dismissedId, setDismissedId] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem(DISMISSED_KEY);
    } catch {
      return null;
    }
  });

  if (!announcement || !announcement.message || dismissedId === announcement.id) {
    return null;
  }

  const toneStyles =
    announcement.tone === 'warning'
      ? 'border-[var(--accent-amber)]/35 bg-[var(--accent-amber-soft)] text-primary'
      : announcement.tone === 'success'
        ? 'border-[var(--accent-emerald)]/35 bg-[var(--accent-emerald-soft)] text-primary'
        : 'border-[var(--accent-cobalt)]/30 bg-[var(--accent-cobalt-soft)] text-primary';

  const Icon =
    announcement.tone === 'warning'
      ? AlertTriangle
      : announcement.tone === 'success'
        ? CheckCircle2
        : Megaphone;

  const iconColor =
    announcement.tone === 'warning'
      ? 'text-[var(--accent-amber)]'
      : announcement.tone === 'success'
        ? 'text-[var(--accent-emerald)]'
        : 'text-[var(--accent-cobalt)]';

  const handleDismiss = () => {
    setDismissedId(announcement.id);
    try {
      window.localStorage.setItem(DISMISSED_KEY, announcement.id);
    } catch {
      // ignore storage restriction
    }
  };

  return (
    <div
      className={`no-print flex items-center justify-between gap-3 border-b px-4 py-2 text-[12px] ${toneStyles}`}
    >
      <div className="flex min-w-0 items-center gap-2">
        <Icon className={`h-3.5 w-3.5 shrink-0 ${iconColor}`} />
        <p className="truncate font-medium">{announcement.message}</p>
        {announcement.ctaUrl && (
          <a
            href={announcement.ctaUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex shrink-0 items-center gap-1 rounded-md bg-surface/85 px-2 py-0.5 text-[11px] font-semibold text-[var(--accent-cobalt)] ring-1 ring-black/5 hover:bg-surface"
          >
            <span>{announcement.ctaLabel || 'Learn more'}</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </div>
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Dismiss announcement"
        className="shrink-0 rounded-md p-1 text-secondary transition-colors hover:bg-black/10 hover:text-primary"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
