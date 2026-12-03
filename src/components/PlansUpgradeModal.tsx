import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Crown,
  ExternalLink,
  FileText,
  HardDrive,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  type AdminBillingOverview,
  type PlanId,
  adminSetUserPlan,
  deleteEdgeR2File,
  fetchAdminBillingOverview,
  formatBytes,
  requestPlanUpgrade,
} from '../services/edgeApi';
import { useCampusStore } from '../store/useCampusStore';

export function PlansUpgradeModal() {
  const {
    upgradeModalOpen,
    upgradeModalReason,
    upgradeModalTab,
    closeUpgradeModal,
    setUpgradeModalTab,
    storageUsage,
    refreshStorageUsage,
    userProfile,
    pushToast,
  } = useCampusStore();

  const [loadingUsage, setLoadingUsage] = useState(false);
  const [selectedUpgradePlan, setSelectedUpgradePlan] = useState<'plus' | 'pro' | null>(null);
  const [contactNote, setContactNote] = useState('');
  const [submittingRequest, setSubmittingRequest] = useState(false);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);

  // Owner billing console state
  const [adminOverview, setAdminOverview] = useState<AdminBillingOverview | null>(null);
  const [loadingAdmin, setLoadingAdmin] = useState(false);
  const [targetEmail, setTargetEmail] = useState('');
  const [targetPlan, setTargetPlan] = useState<PlanId>('plus');
  const [adminNote, setAdminNote] = useState('');
  const [savingAdminPlan, setSavingAdminPlan] = useState(false);

  const loadUsage = useCallback(async () => {
    setLoadingUsage(true);
    try {
      await refreshStorageUsage();
    } finally {
      setLoadingUsage(false);
    }
  }, [refreshStorageUsage]);

  const loadAdmin = useCallback(async () => {
    setLoadingAdmin(true);
    try {
      const overview = await fetchAdminBillingOverview();
      setAdminOverview(overview);
    } catch {
      // ignore if non-owner
    } finally {
      setLoadingAdmin(false);
    }
  }, []);

  useEffect(() => {
    if (!upgradeModalOpen) return;
    void loadUsage();
  }, [upgradeModalOpen, loadUsage]);

  useEffect(() => {
    if (!upgradeModalOpen) return;
    if (upgradeModalTab === 'owner' && storageUsage?.isOwner) {
      void loadAdmin();
    }
  }, [upgradeModalOpen, upgradeModalTab, storageUsage?.isOwner, loadAdmin]);

  const handleRequestUpgrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUpgradePlan) return;
    setSubmittingRequest(true);
    try {
      await requestPlanUpgrade(
        selectedUpgradePlan,
        contactNote.trim(),
        userProfile?.name || undefined
      );
      await refreshStorageUsage();
      setSelectedUpgradePlan(null);
      setContactNote('');
      pushToast({
        title: `Upgrade request submitted (${selectedUpgradePlan === 'pro' ? 'Campus Pro' : 'Scholar Plus'})`,
        detail: 'Your storage and AI limits unlock automatically once confirmed.',
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Could not submit request',
        detail: err instanceof Error ? err.message : 'Please try again.',
        tone: 'error',
      });
    } finally {
      setSubmittingRequest(false);
    }
  };

  const handleDeleteCloudFile = async (key: string, originalName: string) => {
    setDeletingKey(key);
    try {
      const res = await deleteEdgeR2File(key);
      if (res.ok) {
        await refreshStorageUsage();
        pushToast({
          title: 'File removed from cloud storage',
          detail: `Freed space from "${originalName}".`,
          tone: 'success',
        });
      } else {
        pushToast({ title: 'Could not delete file', tone: 'error' });
      }
    } finally {
      setDeletingKey(null);
    }
  };

  const handleAdminApplyPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetEmail.trim()) return;
    setSavingAdminPlan(true);
    try {
      const isEmail = targetEmail.includes('@');
      const res = await adminSetUserPlan({
        email: isEmail ? targetEmail.trim() : undefined,
        uid: isEmail ? undefined : targetEmail.trim(),
        plan: targetPlan,
        note: adminNote.trim() || undefined,
      });
      pushToast({
        title: `Updated student to ${res.plan.toUpperCase()}`,
        detail: `New quota: ${formatBytes(res.quotaBytes)} storage · ${res.aiDailyLimit} AI/day.`,
        tone: 'success',
      });
      setTargetEmail('');
      setAdminNote('');
      await Promise.all([loadAdmin(), refreshStorageUsage()]);
    } catch (err) {
      pushToast({
        title: 'Plan update failed',
        detail: err instanceof Error ? err.message : 'Check the email or UID.',
        tone: 'error',
      });
    } finally {
      setSavingAdminPlan(false);
    }
  };

  const handleQuickApprove = async (uid: string, email: string | null, plan: PlanId) => {
    setSavingAdminPlan(true);
    try {
      const res = await adminSetUserPlan({ uid, email: email || undefined, plan });
      pushToast({
        title: `Plan set to ${res.plan.toUpperCase()}`,
        detail: `${email || uid} now has ${formatBytes(res.quotaBytes)} storage.`,
        tone: 'success',
      });
      await Promise.all([loadAdmin(), refreshStorageUsage()]);
    } catch (err) {
      pushToast({
        title: 'Could not update plan',
        detail: err instanceof Error ? err.message : 'Try again.',
        tone: 'error',
      });
    } finally {
      setSavingAdminPlan(false);
    }
  };

  const usedBytes = storageUsage?.usedBytes ?? 0;
  const quotaBytes = storageUsage?.quotaBytes ?? 25 * 1024 * 1024;
  const usedPct = Math.min(100, Math.round((usedBytes / Math.max(1, quotaBytes)) * 100));
  const aiUsed = storageUsage?.aiUsedToday ?? 0;
  const aiLimit = storageUsage?.aiDailyLimit ?? 30;
  const aiPct = Math.min(100, Math.round((aiUsed / Math.max(1, aiLimit)) * 100));
  const currentPlan = storageUsage?.plan ?? 'free';

  return (
    <AnimatePresence>
      {upgradeModalOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="no-print fixed inset-0 z-[75] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
          onClick={closeUpgradeModal}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-subtle bg-surface shadow-2xl"
          >
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-subtle px-5 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]">
                  <HardDrive className="h-4.5 w-4.5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-[16px] font-bold text-primary">
                      Cloud Storage &amp; Plans
                    </h2>
                    <span className="rounded-full bg-[var(--accent-cobalt-soft)] px-2 py-0.5 font-mono text-[10.5px] font-bold uppercase text-[var(--accent-cobalt)]">
                      {storageUsage?.planLabel || 'Student Free'}
                    </span>
                  </div>
                  <p className="text-[12px] text-muted">
                    Store lecture PDFs, diagrams, and Room attachments on Cloudflare Edge Cloud.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void loadUsage()}
                  disabled={loadingUsage}
                  title="Refresh storage usage"
                  className="rounded-lg border border-subtle bg-canvas p-1.5 text-secondary transition-colors hover:bg-elevated hover:text-primary"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingUsage ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={closeUpgradeModal}
                  aria-label="Close Plans & Storage"
                  className="rounded-lg p-1.5 text-secondary transition-colors hover:bg-elevated hover:text-primary"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Navigation Tabs */}
            <div className="flex items-center gap-1 border-b border-subtle bg-canvas/60 px-5 py-2">
              <button
                type="button"
                onClick={() => setUpgradeModalTab('plans')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${
                  upgradeModalTab === 'plans'
                    ? 'bg-surface text-primary shadow-2xs ring-1 ring-black/5'
                    : 'text-secondary hover:bg-elevated hover:text-primary'
                }`}
              >
                <Crown className="h-3.5 w-3.5 text-[var(--accent-cobalt)]" />
                <span>Plans &amp; Upgrade</span>
              </button>
              <button
                type="button"
                onClick={() => setUpgradeModalTab('files')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${
                  upgradeModalTab === 'files'
                    ? 'bg-surface text-primary shadow-2xs ring-1 ring-black/5'
                    : 'text-secondary hover:bg-elevated hover:text-primary'
                }`}
              >
                <HardDrive className="h-3.5 w-3.5" />
                <span>My Cloud Files ({storageUsage?.fileCount ?? 0})</span>
              </button>
              {storageUsage?.isOwner && (
                <button
                  type="button"
                  onClick={() => setUpgradeModalTab('owner')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${
                    upgradeModalTab === 'owner'
                      ? 'bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)] ring-1 ring-[var(--accent-emerald)]/30'
                      : 'text-secondary hover:bg-elevated hover:text-primary'
                  }`}
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>Owner Billing Console</span>
                </button>
              )}
            </div>

            {/* Body */}
            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              {/* Contextual Limit Alert */}
              {upgradeModalReason && (
                <div className="flex items-start gap-2.5 rounded-xl border border-[var(--accent-amber)]/35 bg-[var(--accent-amber-soft)] px-3.5 py-3 text-[12.5px] text-primary">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-amber)]" />
                  <div>
                    <div className="font-semibold">Plan limit reached</div>
                    <p className="mt-0.5 text-[12px] text-secondary">{upgradeModalReason}</p>
                  </div>
                </div>
              )}

              {/* Live Storage & AI Meters */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-subtle bg-canvas p-3.5">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="font-semibold text-primary">Cloud Storage Used</span>
                    <span className="font-mono font-bold text-primary">
                      {formatBytes(usedBytes)} / {formatBytes(quotaBytes)}
                    </span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-elevated">
                    <div
                      className={`h-full rounded-full transition-all ${
                        usedPct >= 90
                          ? 'bg-[var(--accent-rose)]'
                          : usedPct >= 70
                            ? 'bg-[var(--accent-amber)]'
                            : 'bg-[var(--accent-cobalt)]'
                      }`}
                      style={{ width: `${Math.max(usedBytes > 0 ? 3 : 0, usedPct)}%` }}
                    />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-muted">
                    <span>Max single file: {formatBytes(storageUsage?.maxFileBytes ?? 5 * 1024 * 1024)}</span>
                    <span>{usedPct}% used</span>
                  </div>
                </div>

                <div className="rounded-xl border border-subtle bg-canvas p-3.5">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="flex items-center gap-1.5 font-semibold text-primary">
                      <Sparkles className="h-3.5 w-3.5 text-[var(--accent-cobalt)]" />
                      AI Co-Pilot Today
                    </span>
                    <span className="font-mono font-bold text-primary">
                      {aiUsed} / {aiLimit} calls
                    </span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-elevated">
                    <div
                      className={`h-full rounded-full transition-all ${
                        aiPct >= 90 ? 'bg-[var(--accent-rose)]' : 'bg-[var(--accent-emerald)]'
                      }`}
                      style={{ width: `${Math.max(aiUsed > 0 ? 3 : 0, aiPct)}%` }}
                    />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-muted">
                    <span>Resets daily at 00:00 UTC</span>
                    <span>{Math.max(0, aiLimit - aiUsed)} left today</span>
                  </div>
                </div>
              </div>

              {/* TAB 1: PLANS & UPGRADE */}
              {upgradeModalTab === 'plans' && (
                <div className="space-y-4">
                  {storageUsage?.pendingUpgrade?.status === 'pending' && (
                    <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--accent-cobalt)]/35 bg-[var(--accent-cobalt-soft)] px-4 py-3">
                      <div className="flex items-center gap-2.5 text-[12.5px]">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--accent-cobalt)]" />
                        <div>
                          <span className="font-semibold text-primary">
                            Upgrade to{' '}
                            {storageUsage.pendingUpgrade.targetPlan === 'pro'
                              ? 'Campus Pro ($9/mo)'
                              : 'Scholar Plus ($4/mo)'}{' '}
                            is pending activation.
                          </span>
                          <p className="text-[11.5px] text-secondary">
                            Once confirmed, your expanded cloud storage &amp; AI limits activate automatically.
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="grid gap-3.5 md:grid-cols-3">
                    {(storageUsage?.plans ?? [
                      {
                        id: 'free' as PlanId,
                        label: 'Student Free',
                        priceMonthlyUsd: 0,
                        quotaBytes: 25 * 1024 * 1024,
                        maxFileBytes: 5 * 1024 * 1024,
                        aiDailyLimit: 30,
                        highlights: [
                          '25 MB cloud storage for PDFs & HD photos',
                          'Up to 5 MB per uploaded file',
                          '30 AI Co-Pilot & Studio generations / day',
                          'HD Rooms Voice & Video with TURN relay',
                        ],
                      },
                      {
                        id: 'plus' as PlanId,
                        label: 'Scholar Plus',
                        priceMonthlyUsd: 4,
                        quotaBytes: 250 * 1024 * 1024,
                        maxFileBytes: 15 * 1024 * 1024,
                        aiDailyLimit: 150,
                        highlights: [
                          '250 MB cloud storage (10x Free tier)',
                          'Up to 15 MB per lecture PDF / slide deck',
                          '150 AI Co-Pilot & Flashcard generations / day',
                          'Priority HD Rooms attachments & support',
                        ],
                      },
                      {
                        id: 'pro' as PlanId,
                        label: 'Campus Pro',
                        priceMonthlyUsd: 9,
                        quotaBytes: 1024 * 1024 * 1024,
                        maxFileBytes: 25 * 1024 * 1024,
                        aiDailyLimit: 500,
                        highlights: [
                          '1 GB cloud storage (40x Free tier)',
                          'Up to 25 MB per file (full textbooks & decks)',
                          '500 AI Co-Pilot, Studio & Vision calls / day',
                          'Early access to new akademiai tools',
                        ],
                      },
                    ]).map((plan) => {
                      const isCurrent = currentPlan === plan.id;
                      const isPopular = plan.id === 'plus';
                      const canUpgrade =
                        (plan.id === 'plus' && currentPlan === 'free') ||
                        (plan.id === 'pro' && currentPlan !== 'pro');

                      return (
                        <div
                          key={plan.id}
                          className={`relative flex flex-col rounded-2xl border p-4 transition-all ${
                            isPopular
                              ? 'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)]/35 shadow-sm'
                              : isCurrent
                                ? 'border-[var(--accent-emerald)]/50 bg-canvas'
                                : 'border-subtle bg-canvas'
                          }`}
                        >
                          {isPopular && (
                            <span className="absolute -top-2.5 right-3 rounded-full bg-[var(--accent-cobalt)] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                              Most Popular
                            </span>
                          )}
                          <div className="flex items-center justify-between">
                            <h3 className="font-display text-[15px] font-bold text-primary">
                              {plan.label}
                            </h3>
                            {isCurrent && (
                              <span className="rounded-full bg-[var(--accent-emerald-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--accent-emerald)]">
                                Active
                              </span>
                            )}
                          </div>

                          <div className="mt-2 flex items-baseline gap-1">
                            <span className="font-display text-[28px] font-extrabold tracking-tight text-primary">
                              ${plan.priceMonthlyUsd}
                            </span>
                            <span className="text-[12px] text-muted">/ month</span>
                          </div>

                          <div className="mt-2 flex flex-wrap gap-1.5 font-mono text-[10.5px]">
                            <span className="rounded-md border border-subtle bg-surface px-2 py-0.5 font-semibold text-primary">
                              {formatBytes(plan.quotaBytes)} storage
                            </span>
                            <span className="rounded-md border border-subtle bg-surface px-2 py-0.5 text-secondary">
                              {formatBytes(plan.maxFileBytes)}/file
                            </span>
                            <span className="rounded-md border border-subtle bg-surface px-2 py-0.5 text-secondary">
                              {plan.aiDailyLimit} AI/day
                            </span>
                          </div>

                          <ul className="mt-4 flex-1 space-y-2 text-[12px] text-secondary">
                            {plan.highlights.map((item) => (
                              <li key={item} className="flex items-start gap-2">
                                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-emerald)]" />
                                <span>{item}</span>
                              </li>
                            ))}
                          </ul>

                          <div className="mt-5">
                            {isCurrent ? (
                              <button
                                type="button"
                                disabled
                                className="w-full rounded-xl border border-subtle bg-surface py-2 text-[12.5px] font-semibold text-muted"
                              >
                                Current Plan
                              </button>
                            ) : canUpgrade ? (
                              <button
                                type="button"
                                onClick={() => setSelectedUpgradePlan(plan.id as 'plus' | 'pro')}
                                className={`flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-[12.5px] font-semibold transition-all ${
                                  isPopular
                                    ? 'bg-[var(--accent-cobalt)] text-white hover:brightness-110'
                                    : 'border border-strong bg-surface text-primary hover:bg-elevated'
                                }`}
                              >
                                <Zap className="h-3.5 w-3.5" />
                                <span>Upgrade to {plan.label}</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled
                                className="w-full rounded-xl border border-subtle bg-surface py-2 text-[12.5px] font-semibold text-muted"
                              >
                                Included in your plan
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Inline Upgrade Checkout / Request Drawer */}
                  {selectedUpgradePlan && (
                    <form
                      onSubmit={(e) => void handleRequestUpgrade(e)}
                      className="rounded-2xl border border-[var(--accent-cobalt)]/40 bg-[var(--accent-cobalt-soft)]/30 p-4"
                    >
                      <div className="flex items-center justify-between">
                        <h4 className="text-[13.5px] font-bold text-primary">
                          Activate {selectedUpgradePlan === 'pro' ? 'Campus Pro ($9/mo)' : 'Scholar Plus ($4/mo)'}
                        </h4>
                        <button
                          type="button"
                          onClick={() => setSelectedUpgradePlan(null)}
                          className="text-[11.5px] font-semibold text-muted hover:text-primary"
                        >
                          Cancel
                        </button>
                      </div>
                      <p className="mt-1 text-[12px] text-secondary">
                        Leave your Telegram username, email, or payment reference below. Your
                        storage quota ({selectedUpgradePlan === 'pro' ? '1 GB' : '250 MB'}) and AI
                        daily limit unlock instantly upon confirmation.
                      </p>
                      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                        <input
                          value={contactNote}
                          onChange={(e) => setContactNote(e.target.value)}
                          placeholder="e.g. Telegram @yourhandle or payment confirmation note"
                          className="flex-1 rounded-xl border border-subtle bg-surface px-3 py-2 text-[12.5px] text-primary placeholder:text-muted focus:border-[var(--accent-cobalt)] focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={submittingRequest}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-cobalt)] px-4 py-2 text-[12.5px] font-semibold text-white transition-all hover:brightness-110 disabled:opacity-60"
                        >
                          {submittingRequest ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Crown className="h-3.5 w-3.5" />
                          )}
                          <span>Submit Upgrade Request</span>
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}

              {/* TAB 2: MY CLOUD FILES */}
              {upgradeModalTab === 'files' && (
                <div className="space-y-3">
                  {!storageUsage?.files?.length ? (
                    <div className="rounded-xl border border-dashed border-subtle bg-canvas px-4 py-10 text-center">
                      <HardDrive className="mx-auto h-7 w-7 text-muted" />
                      <p className="mt-2 text-[13px] font-semibold text-primary">
                        No cloud files uploaded yet
                      </p>
                      <p className="mt-1 text-[12px] text-muted">
                        PDFs, lecture slides, and photos you upload in My Library or Study Rooms
                        appear here so you can manage your storage space anytime.
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-xl border border-subtle bg-canvas">
                      {storageUsage.files.map((file) => {
                        const isImg = file.contentType.startsWith('image/');
                        return (
                          <div
                            key={file.key}
                            className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface text-[var(--accent-cobalt)]">
                                {isImg ? (
                                  <ImageIcon className="h-4 w-4" />
                                ) : (
                                  <FileText className="h-4 w-4" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="truncate text-[12.5px] font-semibold text-primary">
                                  {file.originalName}
                                </div>
                                <div className="flex items-center gap-2 font-mono text-[10.5px] text-muted">
                                  <span>{formatBytes(file.size)}</span>
                                  <span>·</span>
                                  <span className="uppercase">{file.folder}</span>
                                  <span>·</span>
                                  <span>{new Date(file.uploadedAt).toLocaleDateString()}</span>
                                </div>
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5">
                              <a
                                href={file.url}
                                target="_blank"
                                rel="noreferrer"
                                className="rounded-lg border border-subtle bg-surface p-1.5 text-secondary hover:bg-elevated hover:text-primary"
                                title="Open file"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                              <button
                                type="button"
                                disabled={deletingKey === file.key}
                                onClick={() =>
                                  void handleDeleteCloudFile(file.key, file.originalName)
                                }
                                title="Delete file & reclaim storage"
                                className="rounded-lg border border-[var(--accent-rose)]/30 bg-[var(--accent-rose-soft)] p-1.5 text-[var(--accent-rose)] hover:brightness-95 disabled:opacity-50"
                              >
                                {deletingKey === file.key ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="h-3.5 w-3.5" />
                                )}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: OWNER BILLING CONSOLE */}
              {upgradeModalTab === 'owner' && storageUsage?.isOwner && (
                <div className="space-y-5">
                  {/* Direct Upgrade by Email / UID */}
                  <form
                    onSubmit={(e) => void handleAdminApplyPlan(e)}
                    className="rounded-xl border border-subtle bg-canvas p-4"
                  >
                    <h3 className="text-[13px] font-bold text-primary">
                      Upgrade or Change Any Student&apos;s Tier
                    </h3>
                    <p className="mt-0.5 text-[11.5px] text-muted">
                      Enter a student&apos;s email (after they&apos;ve logged in once) or Firebase UID
                      to instantly unlock their storage &amp; AI limits.
                    </p>
                    <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_150px_auto]">
                      <input
                        required
                        value={targetEmail}
                        onChange={(e) => setTargetEmail(e.target.value)}
                        placeholder="student@university.edu or UID"
                        className="rounded-xl border border-subtle bg-surface px-3 py-2 text-[12.5px] text-primary focus:border-[var(--accent-cobalt)] focus:outline-none"
                      />
                      <select
                        value={targetPlan}
                        onChange={(e) => setTargetPlan(e.target.value as PlanId)}
                        className="rounded-xl border border-subtle bg-surface px-3 py-2 text-[12.5px] font-semibold text-primary focus:border-[var(--accent-cobalt)] focus:outline-none"
                      >
                        <option value="free">Free (25 MB)</option>
                        <option value="plus">Scholar Plus ($4)</option>
                        <option value="pro">Campus Pro ($9)</option>
                      </select>
                      <button
                        type="submit"
                        disabled={savingAdminPlan}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-cobalt)] px-4 py-2 text-[12.5px] font-semibold text-white hover:brightness-110 disabled:opacity-60"
                      >
                        {savingAdminPlan && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        <span>Apply Plan</span>
                      </button>
                    </div>
                    <input
                      value={adminNote}
                      onChange={(e) => setAdminNote(e.target.value)}
                      placeholder="Optional internal note (e.g. Paid May 2026 via Click)"
                      className="mt-2 w-full rounded-xl border border-subtle bg-surface px-3 py-1.5 text-[12px] text-primary placeholder:text-muted focus:border-[var(--accent-cobalt)] focus:outline-none"
                    />
                  </form>

                  {/* Upgrade Requests Queue */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h3 className="text-[13px] font-bold text-primary">
                        Student Upgrade Requests ({adminOverview?.requests.length ?? 0})
                      </h3>
                      <button
                        type="button"
                        onClick={() => void loadAdmin()}
                        className="text-[11.5px] font-semibold text-[var(--accent-cobalt)] hover:underline"
                      >
                        Refresh
                      </button>
                    </div>
                    {loadingAdmin ? (
                      <div className="flex items-center justify-center py-6 text-muted">
                        <Loader2 className="h-4 w-4 animate-spin" />
                      </div>
                    ) : !adminOverview?.requests.length ? (
                      <div className="rounded-xl border border-subtle bg-canvas p-4 text-center text-[12px] text-muted">
                        No upgrade requests yet. When students click Upgrade, they appear right here.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {adminOverview.requests.map((req) => (
                          <div
                            key={req.uid}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-subtle bg-canvas p-3"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-[12.5px] font-bold text-primary">
                                  {req.displayName || req.email || req.uid}
                                </span>
                                <span
                                  className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                                    req.status === 'pending'
                                      ? 'bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]'
                                      : 'bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)]'
                                  }`}
                                >
                                  {req.status} → {req.targetPlan}
                                </span>
                              </div>
                              <div className="text-[11.5px] text-muted">
                                {req.email} · {req.contactNote || 'No contact note'}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={savingAdminPlan}
                                onClick={() => void handleQuickApprove(req.uid, req.email, 'plus')}
                                className="rounded-lg bg-[var(--accent-cobalt)] px-2.5 py-1 text-[11.5px] font-semibold text-white hover:brightness-110"
                              >
                                Approve Plus
                              </button>
                              <button
                                type="button"
                                disabled={savingAdminPlan}
                                onClick={() => void handleQuickApprove(req.uid, req.email, 'pro')}
                                className="rounded-lg bg-[var(--accent-emerald)] px-2.5 py-1 text-[11.5px] font-semibold text-white hover:brightness-110"
                              >
                                Approve Pro
                              </button>
                              <button
                                type="button"
                                disabled={savingAdminPlan}
                                onClick={() => void handleQuickApprove(req.uid, req.email, 'free')}
                                className="rounded-lg border border-subtle bg-surface px-2.5 py-1 text-[11.5px] font-semibold text-secondary hover:text-primary"
                              >
                                Free
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Active Paid Students */}
                  {adminOverview && adminOverview.paidUsers.length > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-[13px] font-bold text-primary">
                        Active Paid Students ({adminOverview.paidUsers.length})
                      </h3>
                      <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-subtle bg-canvas">
                        {adminOverview.paidUsers.map((u) => (
                          <div
                            key={u.uid}
                            className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-[12px]"
                          >
                            <div>
                              <span className="font-semibold text-primary">
                                {u.email || u.uid}
                              </span>
                              <span className="ml-2 rounded-full bg-[var(--accent-cobalt-soft)] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[var(--accent-cobalt)]">
                                {u.plan}
                              </span>
                              {u.note && <span className="ml-2 text-muted">· {u.note}</span>}
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleQuickApprove(u.uid, u.email ?? null, 'free')}
                              className="text-[11px] font-semibold text-[var(--accent-rose)] hover:underline"
                            >
                              Downgrade to Free
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
