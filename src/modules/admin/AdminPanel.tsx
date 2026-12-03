import { collection, getDocs, limit, query } from 'firebase/firestore';
import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  Cloud,
  Crown,
  DollarSign,
  ExternalLink,
  FileText,
  HardDrive,
  Image as ImageIcon,
  Loader2,
  Megaphone,
  RefreshCw,
  Search,
  Server,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  type AdminBillingOverview,
  type EdgeCapabilities,
  type PlanId,
  adminDismissUpgradeRequest,
  adminSetSiteAnnouncement,
  adminSetUserPlan,
  deleteEdgeR2File,
  fetchAdminBillingOverview,
  formatBytes,
  getEdgeCapabilities,
} from '../../services/edgeApi';
import { db } from '../../services/firebase';
import { useCampusStore } from '../../store/useCampusStore';
import type { CampusUser } from '../../types';

type AdminTab = 'overview' | 'users' | 'files' | 'system';

const PLAN_PRICES: Record<PlanId, number> = {
  free: 0,
  plus: 4,
  pro: 9,
};

function formatDateShort(raw: unknown): string {
  if (!raw) return '—';
  if (typeof raw === 'string') {
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString();
  }
  if (typeof raw === 'object' && raw !== null && 'seconds' in raw) {
    const sec = Number((raw as { seconds: number }).seconds);
    if (Number.isFinite(sec)) return new Date(sec * 1000).toLocaleDateString();
  }
  if (typeof raw === 'object' && raw !== null && 'toDate' in raw) {
    try {
      return ((raw as { toDate: () => Date }).toDate()).toLocaleDateString();
    } catch {
      return '—';
    }
  }
  return '—';
}

export function AdminPanel() {
  const {
    authEmail,
    storageUsage,
    refreshStorageUsage,
    presenceMap,
    chatRooms,
    publicLibrary,
    posts,
    navigate,
    openPublicProfile,
    pushToast,
  } = useCampusStore();

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<AdminBillingOverview | null>(null);
  const [edgeCaps, setEdgeCaps] = useState<EdgeCapabilities | null>(null);
  const [directoryUsers, setDirectoryUsers] = useState<CampusUser[]>([]);

  // Search & Filters
  const [userSearch, setUserSearch] = useState('');
  const [planFilter, setPlanFilter] = useState<'all' | PlanId | 'has_files'>('all');
  const [fileSearch, setFileSearch] = useState('');

  // Quick plan form
  const [quickTarget, setQuickTarget] = useState('');
  const [quickPlan, setQuickPlan] = useState<PlanId>('plus');
  const [quickNote, setQuickNote] = useState('');
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);

  // Announcement composer
  const [announceMsg, setAnnounceMsg] = useState('');
  const [announceTone, setAnnounceTone] = useState<'info' | 'success' | 'warning'>('info');
  const [announceCtaLabel, setAnnounceCtaLabel] = useState('');
  const [announceCtaUrl, setAnnounceCtaUrl] = useState('');
  const [savingAnnouncement, setSavingAnnouncement] = useState(false);

  const isOwner = Boolean(storageUsage?.isOwner);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [usageSnap, caps] = await Promise.all([
        refreshStorageUsage(),
        getEdgeCapabilities(true),
      ]);
      setEdgeCaps(caps);

      if (!usageSnap?.isOwner) {
        setLoading(false);
        return;
      }

      const [adminRes, usersSnap] = await Promise.all([
        fetchAdminBillingOverview(),
        getDocs(query(collection(db, 'users'), limit(500))),
      ]);

      setOverview(adminRes);
      if (adminRes.announcement) {
        setAnnounceMsg(adminRes.announcement.message || '');
        setAnnounceTone(adminRes.announcement.tone || 'info');
        setAnnounceCtaLabel(adminRes.announcement.ctaLabel || '');
        setAnnounceCtaUrl(adminRes.announcement.ctaUrl || '');
      }

      const users: CampusUser[] = usersSnap.docs.map((d) => ({
        ...(d.data() as CampusUser),
        uid: d.id,
      }));
      setDirectoryUsers(users);
    } catch (err) {
      pushToast({
        title: 'Admin load error',
        detail: err instanceof Error ? err.message : 'Could not fetch admin telemetry.',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [refreshStorageUsage, pushToast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const userByUid = useMemo(() => {
    const map = new Map<string, CampusUser>();
    for (const u of directoryUsers) {
      map.set(u.uid, u);
    }
    return map;
  }, [directoryUsers]);

  const mergedStudents = useMemo(() => {
    const usageMap = overview?.userUsage ?? {};
    const seen = new Set<string>();
    const rows: Array<{
      uid: string;
      name: string;
      handle: string;
      email: string;
      university: string;
      major: string;
      avatarUrl: string | null;
      plan: PlanId;
      usedBytes: number;
      quotaBytes: number;
      fileCount: number;
      online: boolean;
      joinedLabel: string;
    }> = [];

    for (const u of directoryUsers) {
      seen.add(u.uid);
      const usage = usageMap[u.uid];
      const plan: PlanId = usage?.plan ?? 'free';
      const defaultQuota =
        plan === 'pro'
          ? 1024 * 1024 * 1024
          : plan === 'plus'
            ? 250 * 1024 * 1024
            : 25 * 1024 * 1024;
      const pres = presenceMap[u.uid];
      rows.push({
        uid: u.uid,
        name: u.name || 'Unnamed Student',
        handle: u.handle || '',
        email: u.email || '',
        university: u.school || '',
        major: u.headline || '',
        avatarUrl: u.avatarUrl || null,
        plan,
        usedBytes: usage?.usedBytes ?? 0,
        quotaBytes: usage?.quotaBytes ?? defaultQuota,
        fileCount: usage?.fileCount ?? 0,
        online: Boolean(pres && pres.status !== 'offline'),
        joinedLabel: formatDateShort(u.createdAt),
      });
    }

    // Include any KV-tracked UID that hasn't completed a Firestore profile doc yet
    for (const [uid, usage] of Object.entries(usageMap)) {
      if (seen.has(uid)) continue;
      const paidRec = overview?.paidUsers.find((p) => p.uid === uid);
      rows.push({
        uid,
        name: paidRec?.email || `User ${uid.slice(0, 8)}`,
        handle: '',
        email: paidRec?.email || '',
        university: '',
        major: '',
        avatarUrl: null,
        plan: usage.plan,
        usedBytes: usage.usedBytes,
        quotaBytes: usage.quotaBytes,
        fileCount: usage.fileCount,
        online: false,
        joinedLabel: formatDateShort(usage.updatedAt),
      });
    }

    rows.sort((a, b) => {
      const rank = (p: PlanId) => (p === 'pro' ? 3 : p === 'plus' ? 2 : 1);
      if (rank(b.plan) !== rank(a.plan)) return rank(b.plan) - rank(a.plan);
      if (b.usedBytes !== a.usedBytes) return b.usedBytes - a.usedBytes;
      return a.name.localeCompare(b.name);
    });
    return rows;
  }, [directoryUsers, overview, presenceMap]);

  const filteredStudents = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return mergedStudents.filter((s) => {
      if (planFilter === 'has_files' && s.fileCount === 0) return false;
      if (planFilter !== 'all' && planFilter !== 'has_files' && s.plan !== planFilter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        s.handle.toLowerCase().includes(q) ||
        s.university.toLowerCase().includes(q) ||
        s.uid.toLowerCase().includes(q)
      );
    });
  }, [mergedStudents, userSearch, planFilter]);

  const filteredFiles = useMemo(() => {
    const all = overview?.allFiles ?? [];
    const q = fileSearch.trim().toLowerCase();
    if (!q) return all;
    return all.filter((f) => {
      const owner = userByUid.get(f.ownerUid);
      return (
        f.originalName.toLowerCase().includes(q) ||
        f.folder.toLowerCase().includes(q) ||
        f.ownerUid.toLowerCase().includes(q) ||
        (owner?.name || '').toLowerCase().includes(q) ||
        (owner?.email || '').toLowerCase().includes(q)
      );
    });
  }, [overview, fileSearch, userByUid]);

  const pendingRequests = useMemo(
    () => (overview?.requests ?? []).filter((r) => r.status === 'pending'),
    [overview]
  );

  const mrrUsd = useMemo(
    () => (overview?.paidUsers ?? []).reduce((sum, u) => sum + (PLAN_PRICES[u.plan] || 0), 0),
    [overview]
  );

  const onlineNowCount = useMemo(
    () => Object.values(presenceMap).filter((p) => p && p.status !== 'offline').length,
    [presenceMap]
  );

  const handleSetPlan = async (params: {
    uid?: string;
    email?: string;
    plan: PlanId;
    note?: string;
  }) => {
    const keyId = params.uid || params.email || 'quick';
    setBusyUid(keyId);
    try {
      const res = await adminSetUserPlan(params);
      pushToast({
        title: `Plan updated to ${res.plan.toUpperCase()}`,
        detail: `Storage limit is now ${formatBytes(res.quotaBytes)} · ${res.aiDailyLimit} AI calls/day.`,
        tone: 'success',
      });
      await loadAll();
    } catch (err) {
      pushToast({
        title: 'Plan update failed',
        detail: err instanceof Error ? err.message : 'Could not update plan.',
        tone: 'error',
      });
    } finally {
      setBusyUid(null);
    }
  };

  const handleQuickPlanSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = quickTarget.trim();
    if (!raw) return;
    const isEmail = raw.includes('@');
    const matched = directoryUsers.find(
      (u) => u.email?.toLowerCase() === raw.toLowerCase() || u.uid === raw
    );
    await handleSetPlan({
      uid: matched?.uid || (isEmail ? undefined : raw),
      email: matched?.email || (isEmail ? raw : undefined),
      plan: quickPlan,
      note: quickNote.trim() || undefined,
    });
    setQuickTarget('');
    setQuickNote('');
  };

  const handleDismissReq = async (uid: string) => {
    setBusyUid(uid);
    try {
      const ok = await adminDismissUpgradeRequest(uid);
      if (ok) {
        pushToast({ title: 'Upgrade request dismissed', tone: 'info' });
        await loadAll();
      }
    } finally {
      setBusyUid(null);
    }
  };

  const handleAdminDeleteFile = async (key: string, name: string) => {
    setDeletingKey(key);
    try {
      const res = await deleteEdgeR2File(key);
      if (res.ok) {
        pushToast({
          title: 'Cloud file deleted',
          detail: `Removed "${name}" and refunded student quota.`,
          tone: 'success',
        });
        await loadAll();
      } else {
        pushToast({ title: 'Delete failed', tone: 'error' });
      }
    } finally {
      setDeletingKey(null);
    }
  };

  const handleSaveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAnnouncement(true);
    try {
      const saved = await adminSetSiteAnnouncement({
        message: announceMsg.trim(),
        tone: announceTone,
        ctaLabel: announceCtaLabel.trim() || undefined,
        ctaUrl: announceCtaUrl.trim() || undefined,
      });
      await loadAll();
      pushToast({
        title: saved ? 'Campus announcement published live' : 'Announcement cleared',
        detail: saved ? 'All students will see the banner at the top of akademiai.' : undefined,
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Could not save announcement',
        detail: err instanceof Error ? err.message : 'Please try again.',
        tone: 'error',
      });
    } finally {
      setSavingAnnouncement(false);
    }
  };

  const handleClearAnnouncement = async () => {
    setSavingAnnouncement(true);
    try {
      await adminSetSiteAnnouncement({ message: '' });
      setAnnounceMsg('');
      setAnnounceCtaLabel('');
      setAnnounceCtaUrl('');
      await loadAll();
      pushToast({ title: 'Campus announcement cleared', tone: 'info' });
    } finally {
      setSavingAnnouncement(false);
    }
  };

  if (!loading && !isOwner) {
    return (
      <div className="mx-auto flex max-w-lg flex-col items-center justify-center px-6 py-20 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-rose-soft)] text-[var(--accent-rose)]">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="mt-4 font-display text-[20px] font-bold text-primary">
          Owner Access Required
        </h1>
        <p className="mt-1.5 text-[13px] text-secondary">
          The Admin Panel is locked server-side to verified akademiai founder accounts. Signed in as{' '}
          <span className="font-mono font-semibold text-primary">{authEmail || 'guest'}</span>.
        </p>
        <button
          type="button"
          onClick={() => navigate('command')}
          className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-cobalt)] px-4 py-2 text-[12.5px] font-semibold text-white hover:brightness-110"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Dashboard</span>
        </button>
      </div>
    );
  }

  const totalCloudBytes = overview?.totalCloudBytes ?? 0;
  const capacityBytes = overview?.storageCapacityBytes ?? 1024 * 1024 * 1024;
  const capacityPct = Math.min(100, Math.round((totalCloudBytes / Math.max(1, capacityBytes)) * 100));

  return (
    <div className="mx-auto max-w-[1380px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)] ring-1 ring-[var(--accent-emerald)]/25">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-[22px] font-extrabold tracking-tight text-primary">
                Founder Admin Panel
              </h1>
              <span className="rounded-full bg-[var(--accent-emerald-soft)] px-2.5 py-0.5 font-mono text-[10.5px] font-bold uppercase text-[var(--accent-emerald)]">
                Owner Verified
              </span>
            </div>
            <p className="text-[12.5px] text-muted">
              Signed in as <span className="font-mono text-secondary">{authEmail}</span> · Manage
              students, storage tiers, cloud files, and live announcements.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl border border-subtle bg-surface px-3.5 py-2 text-[12.5px] font-semibold text-primary shadow-2xs transition-colors hover:bg-elevated disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Live Data</span>
        </button>
      </div>

      {/* Live KPI Cards */}
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-subtle bg-surface p-4 shadow-2xs">
          <div className="flex items-center justify-between text-[12px] font-semibold text-secondary">
            <span>Registered Students</span>
            <Users className="h-4 w-4 text-[var(--accent-cobalt)]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-display text-[28px] font-extrabold tabular-nums text-primary">
              {mergedStudents.length}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-emerald-soft)] px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[var(--accent-emerald)]">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-emerald)]" />
              {onlineNowCount} online
            </span>
          </div>
          <p className="mt-1 text-[11px] text-muted">
            {chatRooms.length} rooms · {publicLibrary.length} library items · {posts.length} posts
          </p>
        </div>

        <div className="rounded-2xl border border-subtle bg-surface p-4 shadow-2xs">
          <div className="flex items-center justify-between text-[12px] font-semibold text-secondary">
            <span>Monthly Revenue (MRR)</span>
            <DollarSign className="h-4 w-4 text-[var(--accent-emerald)]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-display text-[28px] font-extrabold tabular-nums text-primary">
              ${mrrUsd}
            </span>
            <span className="text-[12px] text-muted">/ mo</span>
          </div>
          <p className="mt-1 text-[11px] text-muted">
            {overview?.paidUsers.length ?? 0} active paid subscriber
            {(overview?.paidUsers.length ?? 0) === 1 ? '' : 's'}
          </p>
        </div>

        <div className="rounded-2xl border border-subtle bg-surface p-4 shadow-2xs">
          <div className="flex items-center justify-between text-[12px] font-semibold text-secondary">
            <span>Pending Upgrades</span>
            <Crown className="h-4 w-4 text-[var(--accent-amber)]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-display text-[28px] font-extrabold tabular-nums text-primary">
              {pendingRequests.length}
            </span>
            {pendingRequests.length > 0 && (
              <span className="rounded-full bg-[var(--accent-amber-soft)] px-2 py-0.5 text-[10.5px] font-bold text-[var(--accent-amber)]">
                Action needed
              </span>
            )}
          </div>
          <p className="mt-1 text-[11px] text-muted">
            {overview?.requests.length ?? 0} total requests logged
          </p>
        </div>

        <div className="rounded-2xl border border-subtle bg-surface p-4 shadow-2xs">
          <div className="flex items-center justify-between text-[12px] font-semibold text-secondary">
            <span>Cloud Storage ({(overview?.storageBackend || 'kv').toUpperCase()})</span>
            <HardDrive className="h-4 w-4 text-[var(--accent-cobalt)]" />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="font-display text-[22px] font-extrabold tabular-nums text-primary">
              {formatBytes(totalCloudBytes)}
            </span>
            <span className="font-mono text-[11px] text-muted">/ {formatBytes(capacityBytes)}</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-elevated">
            <div
              className="h-full rounded-full bg-[var(--accent-cobalt)] transition-all"
              style={{ width: `${Math.max(totalCloudBytes > 0 ? 3 : 0, capacityPct)}%` }}
            />
          </div>
          <p className="mt-1 text-[11px] text-muted">
            {overview?.totalCloudFiles ?? 0} cloud files stored
          </p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-subtle pb-3">
        {(
          [
            { id: 'overview', label: 'Upgrades & Billing', icon: Crown, count: pendingRequests.length },
            { id: 'users', label: 'Students Directory', icon: Users, count: mergedStudents.length },
            { id: 'files', label: 'Cloud Files', icon: HardDrive, count: overview?.totalCloudFiles ?? 0 },
            { id: 'system', label: 'Broadcast & System', icon: Megaphone },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-[12.5px] font-semibold transition-all ${
                active
                  ? 'bg-[var(--accent-cobalt)] text-white shadow-xs'
                  : 'border border-subtle bg-surface text-secondary hover:bg-elevated hover:text-primary'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
              {'count' in tab && tab.count > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                    active ? 'bg-white/20 text-white' : 'bg-elevated text-primary'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {loading && !overview ? (
        <div className="flex items-center justify-center py-16 text-muted">
          <Loader2 className="h-5 w-5 animate-spin text-[var(--accent-cobalt)]" />
          <span className="ml-2 text-[13px]">Loading live platform telemetry...</span>
        </div>
      ) : (
        <>
          {/* TAB 1: UPGRADES & BILLING */}
          {activeTab === 'overview' && (
            <div className="grid gap-6 lg:grid-cols-[1.25fr_0.95fr]">
              {/* Pending & Recent Requests */}
              <div className="space-y-3 rounded-2xl border border-subtle bg-surface p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-display text-[15px] font-bold text-primary">
                      Student Upgrade Requests
                    </h2>
                    <p className="text-[12px] text-muted">
                      Approve after payment confirmation to immediately raise storage &amp; AI limits.
                    </p>
                  </div>
                </div>

                {!overview?.requests.length ? (
                  <div className="rounded-xl border border-dashed border-subtle bg-canvas px-4 py-10 text-center">
                    <Crown className="mx-auto h-6 w-6 text-muted" />
                    <p className="mt-2 text-[13px] font-semibold text-primary">
                      No upgrade requests yet
                    </p>
                    <p className="mt-1 text-[12px] text-muted">
                      When students click &ldquo;Upgrade to Plus/Pro&rdquo; inside the app, their request
                      appears right here for 1-click approval.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {overview.requests.map((req) => (
                      <div
                        key={req.uid}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-subtle bg-canvas p-3.5"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[13px] font-bold text-primary">
                              {req.displayName || req.email || req.uid}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                                req.status === 'pending'
                                  ? 'bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]'
                                  : req.status === 'approved'
                                    ? 'bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)]'
                                    : 'bg-elevated text-muted'
                              }`}
                            >
                              {req.status} · wants {req.targetPlan}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[11.5px] text-muted">
                            {req.email || req.uid} · {req.contactNote || 'No note provided'} ·{' '}
                            {formatDateShort(req.updatedAt)}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busyUid === req.uid}
                            onClick={() =>
                              void handleSetPlan({
                                uid: req.uid,
                                email: req.email || undefined,
                                plan: 'plus',
                              })
                            }
                            className="rounded-lg bg-[var(--accent-cobalt)] px-2.5 py-1.5 text-[11.5px] font-semibold text-white hover:brightness-110 disabled:opacity-50"
                          >
                            Approve Plus ($4)
                          </button>
                          <button
                            type="button"
                            disabled={busyUid === req.uid}
                            onClick={() =>
                              void handleSetPlan({
                                uid: req.uid,
                                email: req.email || undefined,
                                plan: 'pro',
                              })
                            }
                            className="rounded-lg bg-[var(--accent-emerald)] px-2.5 py-1.5 text-[11.5px] font-semibold text-white hover:brightness-110 disabled:opacity-50"
                          >
                            Approve Pro ($9)
                          </button>
                          {req.status === 'pending' && (
                            <button
                              type="button"
                              disabled={busyUid === req.uid}
                              onClick={() => void handleDismissReq(req.uid)}
                              title="Dismiss request"
                              className="rounded-lg border border-subtle bg-surface p-1.5 text-secondary hover:text-primary"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Right Column: Instant Plan Manager + Active Paid Users */}
              <div className="space-y-5">
                <form
                  onSubmit={(e) => void handleQuickPlanSubmit(e)}
                  className="rounded-2xl border border-subtle bg-surface p-5"
                >
                  <h2 className="font-display text-[15px] font-bold text-primary">
                    Instant Student Tier Override
                  </h2>
                  <p className="mt-0.5 text-[12px] text-muted">
                    Pick any student by email or Firebase UID to instantly change their quota.
                  </p>
                  <div className="mt-3.5 space-y-2.5">
                    <div>
                      <input
                        required
                        list="admin-students-datalist"
                        value={quickTarget}
                        onChange={(e) => setQuickTarget(e.target.value)}
                        placeholder="student@university.edu or Firebase UID"
                        className="w-full rounded-xl border border-subtle bg-canvas px-3 py-2 text-[12.5px] text-primary focus:border-[var(--accent-cobalt)] focus:outline-none"
                      />
                      <datalist id="admin-students-datalist">
                        {mergedStudents.map((s) => (
                          <option key={s.uid} value={s.email || s.uid}>
                            {s.name} ({s.plan})
                          </option>
                        ))}
                      </datalist>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'free', label: 'Free', sub: '25 MB' },
                          { id: 'plus', label: 'Plus ($4)', sub: '250 MB' },
                          { id: 'pro', label: 'Pro ($9)', sub: '1 GB' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setQuickPlan(opt.id)}
                          className={`rounded-xl border px-2.5 py-2 text-left transition-all ${
                            quickPlan === opt.id
                              ? 'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]'
                              : 'border-subtle bg-canvas text-primary hover:bg-elevated'
                          }`}
                        >
                          <div className="text-[12px] font-bold">{opt.label}</div>
                          <div className="font-mono text-[10px] opacity-75">{opt.sub}</div>
                        </button>
                      ))}
                    </div>
                    <input
                      value={quickNote}
                      onChange={(e) => setQuickNote(e.target.value)}
                      placeholder="Optional note (e.g. Paid May via card / scholarship)"
                      className="w-full rounded-xl border border-subtle bg-canvas px-3 py-2 text-[12px] text-primary placeholder:text-muted focus:border-[var(--accent-cobalt)] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={Boolean(busyUid)}
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-cobalt)] py-2.5 text-[12.5px] font-semibold text-white hover:brightness-110 disabled:opacity-60"
                    >
                      {busyUid && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      <span>Apply Plan Instantly</span>
                    </button>
                  </div>
                </form>

                {/* Active Paid Users */}
                <div className="rounded-2xl border border-subtle bg-surface p-5">
                  <h2 className="font-display text-[15px] font-bold text-primary">
                    Active Paid Subscribers ({overview?.paidUsers.length ?? 0})
                  </h2>
                  {!overview?.paidUsers.length ? (
                    <p className="mt-2 text-[12px] text-muted">
                      No paid students yet. Upgrade any student above or approve a request.
                    </p>
                  ) : (
                    <div className="mt-3 divide-y divide-[var(--border-subtle)] rounded-xl border border-subtle bg-canvas">
                      {overview.paidUsers.map((u) => {
                        const prof = userByUid.get(u.uid);
                        return (
                          <div
                            key={u.uid}
                            className="flex items-center justify-between gap-2 px-3 py-2.5 text-[12px]"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="truncate font-semibold text-primary">
                                  {prof?.name || u.email || u.uid}
                                </span>
                                <span className="rounded-full bg-[var(--accent-cobalt-soft)] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[var(--accent-cobalt)]">
                                  {u.plan}
                                </span>
                              </div>
                              <div className="truncate text-[11px] text-muted">
                                {prof?.email || u.email || u.uid}
                                {u.note ? ` · ${u.note}` : ''}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={busyUid === u.uid}
                              onClick={() =>
                                void handleSetPlan({
                                  uid: u.uid,
                                  email: prof?.email || u.email || undefined,
                                  plan: 'free',
                                })
                              }
                              className="shrink-0 text-[11px] font-semibold text-[var(--accent-rose)] hover:underline"
                            >
                              Set Free
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: STUDENTS DIRECTORY */}
          {activeTab === 'users' && (
            <div className="space-y-4 rounded-2xl border border-subtle bg-surface p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative min-w-[240px] flex-1 max-w-md">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
                  <input
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search by name, @handle, email, university, or UID..."
                    className="w-full rounded-xl border border-subtle bg-canvas py-2 pl-9 pr-3 text-[12.5px] text-primary placeholder:text-muted focus:border-[var(--accent-cobalt)] focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'free', label: 'Free' },
                      { id: 'plus', label: 'Plus' },
                      { id: 'pro', label: 'Pro' },
                      { id: 'has_files', label: 'Using Storage' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setPlanFilter(f.id)}
                      className={`rounded-lg px-2.5 py-1.5 text-[11.5px] font-semibold transition-colors ${
                        planFilter === f.id
                          ? 'bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]'
                          : 'bg-canvas text-secondary hover:bg-elevated hover:text-primary'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-subtle">
                <table className="w-full text-left text-[12.5px]">
                  <thead className="border-b border-subtle bg-canvas text-[11px] font-semibold uppercase tracking-wide text-muted">
                    <tr>
                      <th className="px-4 py-3">Student</th>
                      <th className="px-4 py-3">University / Major</th>
                      <th className="px-4 py-3">Cloud Storage</th>
                      <th className="px-4 py-3">Plan Tier</th>
                      <th className="px-4 py-3">Joined</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)] bg-surface">
                    {filteredStudents.map((s) => {
                      const pct = Math.min(
                        100,
                        Math.round((s.usedBytes / Math.max(1, s.quotaBytes)) * 100)
                      );
                      return (
                        <tr key={s.uid} className="hover:bg-canvas/60">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2.5">
                              <div className="relative h-8 w-8 shrink-0">
                                {s.avatarUrl ? (
                                  <img
                                    src={s.avatarUrl}
                                    alt={s.name}
                                    className="h-8 w-8 rounded-full border border-subtle object-cover"
                                  />
                                ) : (
                                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-elevated text-[11px] font-bold text-primary">
                                    {(s.name || 'S').slice(0, 2).toUpperCase()}
                                  </div>
                                )}
                                {s.online && (
                                  <span
                                    title="Online now"
                                    className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[var(--bg-surface)] bg-[var(--accent-emerald)]"
                                  />
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  {s.handle ? (
                                    <button
                                      type="button"
                                      onClick={() => openPublicProfile(s.handle)}
                                      className="truncate font-semibold text-primary hover:text-[var(--accent-cobalt)] hover:underline"
                                    >
                                      {s.name}
                                    </button>
                                  ) : (
                                    <span className="truncate font-semibold text-primary">
                                      {s.name}
                                    </span>
                                  )}
                                  {s.handle && (
                                    <span className="font-mono text-[10.5px] text-muted">
                                      @{s.handle}
                                    </span>
                                  )}
                                </div>
                                <div className="truncate font-mono text-[10.5px] text-muted">
                                  {s.email || s.uid}
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="px-4 py-3 text-[12px] text-secondary">
                            <div>{s.university || '—'}</div>
                            {s.major && <div className="text-[11px] text-muted">{s.major}</div>}
                          </td>

                          <td className="px-4 py-3">
                            <div className="w-36">
                              <div className="flex items-center justify-between font-mono text-[10.5px]">
                                <span className="font-semibold text-primary">
                                  {formatBytes(s.usedBytes)}
                                </span>
                                <span className="text-muted">/ {formatBytes(s.quotaBytes)}</span>
                              </div>
                              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-elevated">
                                <div
                                  className="h-full rounded-full bg-[var(--accent-cobalt)]"
                                  style={{ width: `${Math.max(s.usedBytes > 0 ? 5 : 0, pct)}%` }}
                                />
                              </div>
                              <div className="mt-0.5 text-[10px] text-muted">
                                {s.fileCount} file{s.fileCount === 1 ? '' : 's'}
                              </div>
                            </div>
                          </td>

                          <td className="px-4 py-3">
                            <select
                              value={s.plan}
                              disabled={busyUid === s.uid}
                              onChange={(e) =>
                                void handleSetPlan({
                                  uid: s.uid,
                                  email: s.email || undefined,
                                  plan: e.target.value as PlanId,
                                })
                              }
                              aria-label={`Change plan for ${s.name}`}
                              className={`rounded-lg border px-2.5 py-1 text-[11.5px] font-bold focus:outline-none ${
                                s.plan === 'pro'
                                  ? 'border-[var(--accent-emerald)]/40 bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)]'
                                  : s.plan === 'plus'
                                    ? 'border-[var(--accent-cobalt)]/40 bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]'
                                    : 'border-subtle bg-canvas text-primary'
                              }`}
                            >
                              <option value="free">Free (25 MB)</option>
                              <option value="plus">Plus ($4 · 250 MB)</option>
                              <option value="pro">Pro ($9 · 1 GB)</option>
                            </select>
                          </td>

                          <td className="px-4 py-3 font-mono text-[11px] text-muted">
                            {s.joinedLabel}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {filteredStudents.length === 0 && (
                  <div className="py-10 text-center text-[12.5px] text-muted">
                    No students match this search or filter.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: CLOUD FILES MODERATION */}
          {activeTab === 'files' && (
            <div className="space-y-4 rounded-2xl border border-subtle bg-surface p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-[15px] font-bold text-primary">
                    All Uploaded Cloud Files ({filteredFiles.length})
                  </h2>
                  <p className="text-[12px] text-muted">
                    Inspect or remove any file stored in Cloudflare KV/R2 across all students.
                  </p>
                </div>
                <div className="relative min-w-[220px] max-w-xs flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
                  <input
                    value={fileSearch}
                    onChange={(e) => setFileSearch(e.target.value)}
                    placeholder="Filter by file name, folder, or student..."
                    className="w-full rounded-xl border border-subtle bg-canvas py-1.5 pl-8 pr-3 text-[12px] text-primary placeholder:text-muted focus:border-[var(--accent-cobalt)] focus:outline-none"
                  />
                </div>
              </div>

              {filteredFiles.length === 0 ? (
                <div className="rounded-xl border border-dashed border-subtle bg-canvas px-4 py-12 text-center">
                  <Cloud className="mx-auto h-7 w-7 text-muted" />
                  <p className="mt-2 text-[13px] font-semibold text-primary">No cloud files found</p>
                  <p className="mt-1 text-[12px] text-muted">
                    Uploaded PDFs, lecture slides, and Room photos appear here automatically.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-xl border border-subtle bg-canvas">
                  {filteredFiles.map((f) => {
                    const owner = userByUid.get(f.ownerUid);
                    const isImg = f.contentType.startsWith('image/');
                    return (
                      <div
                        key={f.key}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface text-[var(--accent-cobalt)]">
                            {isImg ? (
                              <ImageIcon className="h-4 w-4" />
                            ) : (
                              <FileText className="h-4 w-4" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-[13px] font-semibold text-primary">
                              {f.originalName}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 font-mono text-[10.5px] text-muted">
                              <span>{formatBytes(f.size)}</span>
                              <span>·</span>
                              <span className="uppercase">{f.folder}</span>
                              <span>·</span>
                              <span>{owner?.name || owner?.email || f.ownerUid}</span>
                              <span>·</span>
                              <span>{formatDateShort(f.uploadedAt)}</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <a
                            href={f.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-subtle bg-surface px-2.5 py-1.5 text-[11.5px] font-semibold text-primary hover:bg-elevated"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            <span>Open</span>
                          </a>
                          <button
                            type="button"
                            disabled={deletingKey === f.key}
                            onClick={() => void handleAdminDeleteFile(f.key, f.originalName)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--accent-rose)]/30 bg-[var(--accent-rose-soft)] px-2.5 py-1.5 text-[11.5px] font-semibold text-[var(--accent-rose)] hover:brightness-95 disabled:opacity-50"
                          >
                            {deletingKey === f.key ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="h-3.5 w-3.5" />
                            )}
                            <span>Delete</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: BROADCAST ANNOUNCEMENT & SYSTEM HEALTH */}
          {activeTab === 'system' && (
            <div className="grid gap-6 lg:grid-cols-2">
              {/* Campus-Wide Announcement Banner */}
              <form
                onSubmit={(e) => void handleSaveAnnouncement(e)}
                className="space-y-4 rounded-2xl border border-subtle bg-surface p-5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Megaphone className="h-4.5 w-4.5 text-[var(--accent-cobalt)]" />
                    <h2 className="font-display text-[15px] font-bold text-primary">
                      Campus-Wide Announcement Banner
                    </h2>
                  </div>
                  {overview?.announcement && (
                    <span className="rounded-full bg-[var(--accent-emerald-soft)] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[var(--accent-emerald)]">
                      Live now
                    </span>
                  )}
                </div>
                <p className="text-[12px] text-muted">
                  Publish a slim top banner to every signed-in student (great for launch updates,
                  exam tips, or promo offers).
                </p>

                <div className="space-y-3">
                  <div>
                    <label className="mb-1 block text-[11.5px] font-semibold text-secondary">
                      Message (max 280 chars)
                    </label>
                    <textarea
                      rows={3}
                      maxLength={280}
                      value={announceMsg}
                      onChange={(e) => setAnnounceMsg(e.target.value)}
                      placeholder="e.g. New: Upload up to 25 MB lecture PDFs & study live in Rooms with HD Voice!"
                      className="w-full rounded-xl border border-subtle bg-canvas p-3 text-[12.5px] text-primary placeholder:text-muted focus:border-[var(--accent-cobalt)] focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'info', label: 'Info (Blue)' },
                        { id: 'success', label: 'Launch (Green)' },
                        { id: 'warning', label: 'Notice (Amber)' },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setAnnounceTone(t.id)}
                        className={`rounded-xl border py-2 text-[12px] font-semibold transition-colors ${
                          announceTone === t.id
                            ? 'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]'
                            : 'border-subtle bg-canvas text-secondary hover:text-primary'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2">
                    <input
                      value={announceCtaLabel}
                      onChange={(e) => setAnnounceCtaLabel(e.target.value)}
                      placeholder="Optional button text (e.g. Join Telegram)"
                      className="rounded-xl border border-subtle bg-canvas px-3 py-2 text-[12px] text-primary placeholder:text-muted focus:border-[var(--accent-cobalt)] focus:outline-none"
                    />
                    <input
                      value={announceCtaUrl}
                      onChange={(e) => setAnnounceCtaUrl(e.target.value)}
                      placeholder="Optional https:// link"
                      className="rounded-xl border border-subtle bg-canvas px-3 py-2 text-[12px] text-primary placeholder:text-muted focus:border-[var(--accent-cobalt)] focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="submit"
                      disabled={savingAnnouncement || !announceMsg.trim()}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-cobalt)] px-4 py-2 text-[12.5px] font-semibold text-white hover:brightness-110 disabled:opacity-50"
                    >
                      {savingAnnouncement ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      <span>Publish Live Banner</span>
                    </button>
                    {overview?.announcement && (
                      <button
                        type="button"
                        disabled={savingAnnouncement}
                        onClick={() => void handleClearAnnouncement()}
                        className="rounded-xl border border-[var(--accent-rose)]/35 bg-[var(--accent-rose-soft)] px-4 py-2 text-[12.5px] font-semibold text-[var(--accent-rose)] hover:brightness-95"
                      >
                        Clear Banner
                      </button>
                    )}
                  </div>
                </div>
              </form>

              {/* Infrastructure Health & Founder Quick Links */}
              <div className="space-y-4 rounded-2xl border border-subtle bg-surface p-5">
                <div className="flex items-center gap-2">
                  <Server className="h-4.5 w-4.5 text-[var(--accent-emerald)]" />
                  <h2 className="font-display text-[15px] font-bold text-primary">
                    Cloudflare Edge &amp; Platform Health
                  </h2>
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-[12px]">
                  {[
                    {
                      label: 'Cloud Storage Backend',
                      ok: Boolean(edgeCaps?.storage),
                      detail: edgeCaps?.r2 ? 'Cloudflare R2' : edgeCaps?.kv ? 'Cloudflare KV (1 GB)' : 'Offline',
                    },
                    {
                      label: 'Gemini AI Proxy',
                      ok: Boolean(edgeCaps?.aiGemini),
                      detail: 'Encrypted Worker Secret',
                    },
                    {
                      label: 'OpenRouter Failover',
                      ok: Boolean(edgeCaps?.aiOpenRouter),
                      detail: 'Encrypted Worker Secret',
                    },
                    {
                      label: 'Realtime TURN Relay',
                      ok: Boolean(edgeCaps?.turn),
                      detail: '1,000 GB/mo free',
                    },
                  ].map((svc) => (
                    <div
                      key={svc.label}
                      className="rounded-xl border border-subtle bg-canvas p-3"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-semibold text-primary">{svc.label}</span>
                        <CheckCircle2
                          className={`h-3.5 w-3.5 shrink-0 ${
                            svc.ok ? 'text-[var(--accent-emerald)]' : 'text-muted'
                          }`}
                        />
                      </div>
                      <div className="mt-1 font-mono text-[10.5px] text-muted">{svc.detail}</div>
                    </div>
                  ))}
                </div>

                <div className="border-t border-subtle pt-4">
                  <div className="mb-2.5 flex items-center gap-1.5 text-[12px] font-semibold text-secondary">
                    <Activity className="h-3.5 w-3.5 text-[var(--accent-cobalt)]" />
                    <span>Founder Dashboards</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[12px]">
                    {[
                      {
                        label: 'Cloudflare Workers & KV',
                        url: 'https://dash.cloudflare.com/4fe13655e3bb03851710634b754ad2f7/workers-and-pages',
                      },
                      {
                        label: 'Firebase Console',
                        url: 'https://console.firebase.google.com/project/axiom-campus/overview',
                      },
                      {
                        label: 'Google Search Console',
                        url: 'https://search.google.com/search-console?resource_id=https%3A%2F%2Fakademiai-app.web.app%2F',
                      },
                      {
                        label: 'Bing Webmaster Tools',
                        url: 'https://www.bing.com/webmasters/home?siteUrl=https://akademiai-app.web.app/',
                      },
                    ].map((link) => (
                      <a
                        key={link.label}
                        href={link.url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center justify-between gap-2 rounded-xl border border-subtle bg-canvas px-3 py-2 font-semibold text-primary transition-colors hover:border-[var(--accent-cobalt)] hover:bg-[var(--accent-cobalt-soft)]/35"
                      >
                        <span className="truncate">{link.label}</span>
                        <ExternalLink className="h-3.5 w-3.5 shrink-0 text-muted" />
                      </a>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
