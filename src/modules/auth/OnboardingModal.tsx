import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  createOrUpdateUserProfile,
  isHandleAvailable,
} from '../../services/firestoreService';
import { useCampusStore } from '../../store/useCampusStore';

export function OnboardingModal() {
  const { authUid, authEmail, authDisplayName, userProfile, pushToast } = useCampusStore();

  const [name, setName] = useState(userProfile?.name || authDisplayName || '');
  const [handle, setHandle] = useState(
    userProfile?.handle ||
      (authDisplayName || authEmail?.split('@')[0] || '')
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, '_')
        .replace(/_+/g, '_')
        .slice(0, 20)
  );
  const [school, setSchool] = useState(userProfile?.school || '');
  const [graduationYear, setGraduationYear] = useState(
    userProfile?.graduationYear || new Date().getFullYear() + 2
  );
  const [headline, setHeadline] = useState(userProfile?.headline || '');

  const [handleState, setHandleState] = useState<'idle' | 'checking' | 'available' | 'taken'>(
    'idle'
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const clean = handle.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
    if (!authUid || clean.length < 3) {
      setHandleState('idle');
      return;
    }
    let cancelled = false;
    setHandleState('checking');
    const timer = window.setTimeout(async () => {
      try {
        const ok = await isHandleAvailable(clean, authUid);
        if (!cancelled) setHandleState(ok ? 'available' : 'taken');
      } catch {
        if (!cancelled) setHandleState('available');
      }
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [handle, authUid]);

  if (!authUid) return null;

  const cleanHandle = handle.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
  const canLaunch =
    name.trim().length >= 2 &&
    cleanHandle.length >= 3 &&
    handleState !== 'taken' &&
    handleState !== 'checking';

  const handleFinish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canLaunch) return;
    setSaving(true);
    try {
      await createOrUpdateUserProfile(authUid, {
        uid: authUid,
        name: name.trim(),
        handle: cleanHandle,
        email: authEmail || '',
        school: school.trim(),
        graduationYear: Number(graduationYear) || new Date().getFullYear() + 2,
        headline: headline.trim(),
        onboardingCompleted: true,
      });

      pushToast({
        title: `Welcome to akademiai, ${name.trim().split(' ')[0]}!`,
        detail: `Your profile @${cleanHandle} is ready.`,
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Could not save profile',
        detail: err instanceof Error ? err.message : 'Please check your connection and try again.',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-canvas/95 p-4 backdrop-blur-sm">
      <div className="axiom-panel w-full max-w-xl overflow-hidden">
        <div className="border-b border-subtle bg-elevated/60 px-6 py-4">
          <div className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[var(--accent-cobalt)]">
            Student Profile Setup
          </div>
          <h2 className="mt-0.5 font-display text-[18px] font-extrabold text-primary">
            Claim your Campus Identity
          </h2>
        </div>

        <form onSubmit={handleFinish} className="space-y-4 p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-primary">
                Full Name *
              </label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alex Chen"
                className="w-full rounded-[9px] border border-subtle bg-canvas px-3 py-2 text-[13.5px] text-primary focus:border-[var(--accent-cobalt)] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-primary">
                Unique @handle *
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-[13px] text-muted">
                  @
                </span>
                <input
                  required
                  value={handle}
                  onChange={(e) =>
                    setHandle(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))
                  }
                  placeholder="alex_chen"
                  className="w-full rounded-[9px] border border-subtle bg-canvas py-2 pl-7 pr-8 font-mono text-[13px] text-primary focus:border-[var(--accent-cobalt)] focus:outline-none"
                />
                <span className="absolute right-2.5 top-1/2 -translate-y-1/2">
                  {handleState === 'checking' && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-muted" />
                  )}
                  {handleState === 'available' && (
                    <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent-emerald)]" />
                  )}
                  {handleState === 'taken' && (
                    <XCircle className="h-3.5 w-3.5 text-[var(--accent-rose)]" />
                  )}
                </span>
              </div>
              {handleState === 'taken' && (
                <p className="mt-1 text-[11px] text-[var(--accent-rose)]">
                  @{cleanHandle} is already taken. Try adding numbers or initials.
                </p>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-primary">
                School / Institution
              </label>
              <input
                value={school}
                onChange={(e) => setSchool(e.target.value)}
                placeholder="e.g., Presidential School / Stanford"
                className="w-full rounded-[9px] border border-subtle bg-canvas px-3 py-2 text-[13.5px] text-primary focus:border-[var(--accent-cobalt)] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-primary">
                Grad Year
              </label>
              <input
                type="number"
                min={2024}
                max={2036}
                value={graduationYear}
                onChange={(e) => setGraduationYear(Number(e.target.value))}
                className="w-full rounded-[9px] border border-subtle bg-canvas px-3 py-2 font-mono text-[13.5px] text-primary focus:border-[var(--accent-cobalt)] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[12px] font-semibold text-primary">
              Short Headline (shown on your Portfolio &amp; Community)
            </label>
            <input
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              placeholder="e.g., CS & Economics Student · Building AI Tools · Class of 2027"
              className="w-full rounded-[9px] border border-subtle bg-canvas px-3 py-2 text-[13.5px] text-primary focus:border-[var(--accent-cobalt)] focus:outline-none"
            />
          </div>

          <div className="flex justify-end border-t border-subtle pt-4">
            <button
              type="submit"
              disabled={!canLaunch || saving}
              className="flex items-center gap-2 rounded-[10px] bg-[var(--accent-cobalt)] px-5 py-2.5 text-[13.5px] font-semibold text-white hover:opacity-95 disabled:opacity-45"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Launch My Workspace</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
