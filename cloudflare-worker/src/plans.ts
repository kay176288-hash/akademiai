import type {
  Env,
  PlanId,
  PlanSpec,
  SiteAnnouncementDoc,
  UpgradeRequestDoc,
  UserFileRecord,
  UserPlanDoc,
  UserQuotaDoc,
  VerifiedFirebaseUser,
} from './types';

const MB = 1024 * 1024;
const GB = 1024 * MB;

const DEFAULT_ADMIN_EMAILS = [
  'j40610024@gmail.com',
  'kay176288@gmail.com',
  'mirsulton.2004@gmail.com',
];

export function isOwnerUser(user: VerifiedFirebaseUser, env: Env): boolean {
  if (!user.email || !user.emailVerified) return false;
  const emailLower = user.email.trim().toLowerCase();
  const configured = (env.ADMIN_EMAILS ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  const allowlist = configured.length > 0 ? configured : DEFAULT_ADMIN_EMAILS;
  return allowlist.includes(emailLower);
}

export function getPlanCatalog(hasR2: boolean): Record<PlanId, PlanSpec> {
  return {
    free: {
      id: 'free',
      label: 'Student Free',
      priceMonthlyUsd: 0,
      quotaBytes: 25 * MB,
      maxFileBytes: 5 * MB,
      aiDailyLimit: 30,
      highlights: [
        '25 MB cloud storage for PDFs & HD photos',
        'Up to 5 MB per uploaded file',
        '30 AI Co-Pilot & Studio generations / day',
        'HD Rooms Voice & Video with TURN relay',
      ],
    },
    plus: {
      id: 'plus',
      label: 'Scholar Plus',
      priceMonthlyUsd: 4,
      quotaBytes: 250 * MB,
      maxFileBytes: 15 * MB,
      aiDailyLimit: 150,
      highlights: [
        '250 MB cloud storage (10x Free tier)',
        'Up to 15 MB per lecture PDF / slide deck',
        '150 AI Co-Pilot & Flashcard generations / day',
        'Priority HD Rooms attachments & support',
      ],
    },
    pro: {
      id: 'pro',
      label: 'Campus Pro',
      priceMonthlyUsd: 9,
      quotaBytes: hasR2 ? 5 * GB : 1 * GB,
      maxFileBytes: 25 * MB,
      aiDailyLimit: 500,
      highlights: [
        hasR2 ? '5 GB cloud storage for full semesters' : '1 GB cloud storage (40x Free tier)',
        'Up to 25 MB per file (full textbooks & decks)',
        '500 AI Co-Pilot, Studio & Vision calls / day',
        'Early access to new akademiai tools',
      ],
    },
  };
}

export function getPlanSpec(plan: PlanId, hasR2: boolean): PlanSpec {
  const catalog = getPlanCatalog(hasR2);
  return catalog[plan] ?? catalog.free;
}

export function normalizePlanId(raw: unknown): PlanId {
  if (raw === 'plus' || raw === 'pro' || raw === 'free') return raw;
  return 'free';
}

export function formatBytesCompact(bytes: number): string {
  if (bytes >= GB) return `${(bytes / GB).toFixed(bytes % GB === 0 ? 0 : 1)} GB`;
  if (bytes >= MB) return `${(bytes / MB).toFixed(bytes >= 10 * MB ? 0 : 1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

export async function recordUserEmailIndex(env: Env, user: VerifiedFirebaseUser): Promise<void> {
  if (!env.FILES_KV || !user.email) return;
  const normalized = user.email.trim().toLowerCase();
  const key = `email_uid:${normalized}`;
  try {
    const existing = await env.FILES_KV.get<{ uid?: string }>(key, { type: 'json' });
    if (existing?.uid === user.uid) return;
    await env.FILES_KV.put(
      key,
      JSON.stringify({ uid: user.uid, email: normalized, updatedAt: new Date().toISOString() })
    );
  } catch {
    // Non-critical lookup index
  }
}

export async function resolveUidByEmail(env: Env, email: string): Promise<string | null> {
  if (!env.FILES_KV) return null;
  const normalized = email.trim().toLowerCase();
  if (!normalized) return null;
  const rec = await env.FILES_KV.get<{ uid?: string }>(`email_uid:${normalized}`, { type: 'json' });
  return typeof rec?.uid === 'string' && rec.uid ? rec.uid : null;
}

export async function getUserPlan(env: Env, uid: string): Promise<PlanId> {
  if (!env.FILES_KV) return 'free';
  const doc = await env.FILES_KV.get<UserPlanDoc>(`plan:${uid}`, { type: 'json' });
  return normalizePlanId(doc?.plan);
}

export async function setUserPlan(
  env: Env,
  uid: string,
  plan: PlanId,
  updatedBy: string,
  email?: string | null,
  note?: string
): Promise<UserPlanDoc> {
  if (!env.FILES_KV) {
    throw new Error('Plan store (KV) is not bound.');
  }
  const now = new Date().toISOString();
  const doc: UserPlanDoc = {
    plan,
    email: email ?? null,
    updatedAt: now,
    updatedBy,
    note: note?.slice(0, 200),
  };
  await env.FILES_KV.put(`plan:${uid}`, JSON.stringify(doc), {
    metadata: { plan, email: email ?? '', updatedAt: now },
  });

  // Mark any pending upgrade request for this UID as approved
  const pending = await env.FILES_KV.get<UpgradeRequestDoc>(`upgrade:${uid}`, { type: 'json' });
  if (pending && pending.status === 'pending') {
    const updatedReq: UpgradeRequestDoc = {
      ...pending,
      status: plan === 'free' ? 'dismissed' : 'approved',
      currentPlan: plan,
      updatedAt: now,
    };
    await env.FILES_KV.put(`upgrade:${uid}`, JSON.stringify(updatedReq), {
      metadata: {
        status: updatedReq.status,
        targetPlan: updatedReq.targetPlan,
        email: updatedReq.email ?? '',
        updatedAt: now,
      },
    });
  }

  return doc;
}

export async function getUserQuota(env: Env, uid: string): Promise<UserQuotaDoc> {
  if (!env.FILES_KV) {
    return { usedBytes: 0, fileCount: 0, files: [], updatedAt: new Date().toISOString() };
  }
  const doc = await env.FILES_KV.get<UserQuotaDoc>(`quota:${uid}`, { type: 'json' });
  if (!doc || !Array.isArray(doc.files)) {
    return { usedBytes: 0, fileCount: 0, files: [], updatedAt: new Date().toISOString() };
  }
  const recomputedBytes = doc.files.reduce((acc, f) => acc + (Number(f.size) || 0), 0);
  return {
    usedBytes: recomputedBytes,
    fileCount: doc.files.length,
    files: doc.files,
    updatedAt: doc.updatedAt || new Date().toISOString(),
  };
}

export async function addFileToUserQuota(
  env: Env,
  uid: string,
  fileRec: UserFileRecord
): Promise<UserQuotaDoc> {
  const current = await getUserQuota(env, uid);
  const filtered = current.files.filter((f) => f.key !== fileRec.key);
  const nextFiles = [fileRec, ...filtered];
  const next: UserQuotaDoc = {
    usedBytes: nextFiles.reduce((acc, f) => acc + (Number(f.size) || 0), 0),
    fileCount: nextFiles.length,
    files: nextFiles,
    updatedAt: new Date().toISOString(),
  };
  if (env.FILES_KV) {
    await env.FILES_KV.put(`quota:${uid}`, JSON.stringify(next));
  }
  return next;
}

export async function removeFileFromUserQuota(
  env: Env,
  uid: string,
  key: string
): Promise<UserQuotaDoc> {
  const current = await getUserQuota(env, uid);
  const nextFiles = current.files.filter((f) => f.key !== key);
  const next: UserQuotaDoc = {
    usedBytes: nextFiles.reduce((acc, f) => acc + (Number(f.size) || 0), 0),
    fileCount: nextFiles.length,
    files: nextFiles,
    updatedAt: new Date().toISOString(),
  };
  if (env.FILES_KV) {
    await env.FILES_KV.put(`quota:${uid}`, JSON.stringify(next));
  }
  return next;
}

export async function getUserUpgradeRequest(
  env: Env,
  uid: string
): Promise<UpgradeRequestDoc | null> {
  if (!env.FILES_KV) return null;
  return env.FILES_KV.get<UpgradeRequestDoc>(`upgrade:${uid}`, { type: 'json' });
}

export async function submitUserUpgradeRequest(
  env: Env,
  user: VerifiedFirebaseUser,
  currentPlan: PlanId,
  targetPlan: 'plus' | 'pro',
  contactNote: string,
  displayName: string | null
): Promise<UpgradeRequestDoc> {
  if (!env.FILES_KV) {
    throw new Error('Upgrade request store (KV) is not bound.');
  }
  const now = new Date().toISOString();
  const doc: UpgradeRequestDoc = {
    uid: user.uid,
    email: user.email,
    displayName,
    currentPlan,
    targetPlan,
    contactNote: contactNote.trim().slice(0, 300),
    status: 'pending',
    createdAt: now,
    updatedAt: now,
  };
  await env.FILES_KV.put(`upgrade:${user.uid}`, JSON.stringify(doc), {
    metadata: {
      status: 'pending',
      targetPlan,
      email: user.email ?? '',
      updatedAt: now,
    },
  });
  await recordUserEmailIndex(env, user);
  return doc;
}

export async function dismissUpgradeRequest(env: Env, uid: string): Promise<boolean> {
  if (!env.FILES_KV) return false;
  const existing = await env.FILES_KV.get<UpgradeRequestDoc>(`upgrade:${uid}`, { type: 'json' });
  if (!existing) return false;
  const now = new Date().toISOString();
  const updated: UpgradeRequestDoc = {
    ...existing,
    status: 'dismissed',
    updatedAt: now,
  };
  await env.FILES_KV.put(`upgrade:${uid}`, JSON.stringify(updated), {
    metadata: {
      status: 'dismissed',
      targetPlan: updated.targetPlan,
      email: updated.email ?? '',
      updatedAt: now,
    },
  });
  return true;
}

export async function getSiteAnnouncement(env: Env): Promise<SiteAnnouncementDoc | null> {
  if (!env.FILES_KV) return null;
  const doc = await env.FILES_KV.get<SiteAnnouncementDoc>('site:announcement', { type: 'json' });
  if (!doc || !doc.message) return null;
  return doc;
}

export async function setSiteAnnouncement(
  env: Env,
  doc: SiteAnnouncementDoc | null
): Promise<SiteAnnouncementDoc | null> {
  if (!env.FILES_KV) throw new Error('KV store is not bound.');
  if (!doc || !doc.message.trim()) {
    await env.FILES_KV.delete('site:announcement');
    return null;
  }
  await env.FILES_KV.put('site:announcement', JSON.stringify(doc));
  return doc;
}

export async function listAdminBillingOverview(env: Env): Promise<{
  requests: UpgradeRequestDoc[];
  paidUsers: Array<UserPlanDoc & { uid: string }>;
  userUsage: Record<
    string,
    {
      plan: PlanId;
      usedBytes: number;
      quotaBytes: number;
      fileCount: number;
      updatedAt: string;
    }
  >;
  allFiles: Array<UserFileRecord & { ownerUid: string }>;
  totalCloudBytes: number;
  totalCloudFiles: number;
  storageCapacityBytes: number;
  storageBackend: 'r2' | 'kv' | 'none';
  announcement: SiteAnnouncementDoc | null;
}> {
  const hasR2 = Boolean(env.FILES_BUCKET);
  const storageBackend: 'r2' | 'kv' | 'none' = hasR2 ? 'r2' : env.FILES_KV ? 'kv' : 'none';
  const storageCapacityBytes = hasR2 ? 10 * GB : 1 * GB;

  if (!env.FILES_KV) {
    return {
      requests: [],
      paidUsers: [],
      userUsage: {},
      allFiles: [],
      totalCloudBytes: 0,
      totalCloudFiles: 0,
      storageCapacityBytes,
      storageBackend,
      announcement: null,
    };
  }

  const [reqList, planList, quotaList, announcement] = await Promise.all([
    env.FILES_KV.list({ prefix: 'upgrade:', limit: 100 }),
    env.FILES_KV.list({ prefix: 'plan:', limit: 200 }),
    env.FILES_KV.list({ prefix: 'quota:', limit: 200 }),
    getSiteAnnouncement(env),
  ]);

  const requests: UpgradeRequestDoc[] = [];
  for (const item of reqList.keys) {
    const doc = await env.FILES_KV.get<UpgradeRequestDoc>(item.name, { type: 'json' });
    if (doc) requests.push(doc);
  }
  requests.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  const planByUid = new Map<string, UserPlanDoc>();
  const paidUsers: Array<UserPlanDoc & { uid: string }> = [];
  for (const item of planList.keys) {
    const uid = item.name.slice('plan:'.length);
    const doc = await env.FILES_KV.get<UserPlanDoc>(item.name, { type: 'json' });
    if (doc) {
      planByUid.set(uid, doc);
      if (doc.plan !== 'free') {
        paidUsers.push({ ...doc, uid });
      }
    }
  }
  paidUsers.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  const userUsage: Record<
    string,
    {
      plan: PlanId;
      usedBytes: number;
      quotaBytes: number;
      fileCount: number;
      updatedAt: string;
    }
  > = {};
  const allFiles: Array<UserFileRecord & { ownerUid: string }> = [];
  let totalCloudBytes = 0;

  for (const item of quotaList.keys) {
    const uid = item.name.slice('quota:'.length);
    const qDoc = await env.FILES_KV.get<UserQuotaDoc>(item.name, { type: 'json' });
    const plan = normalizePlanId(planByUid.get(uid)?.plan);
    const spec = getPlanSpec(plan, hasR2);
    const files = Array.isArray(qDoc?.files) ? qDoc.files : [];
    const usedBytes = files.reduce((acc, f) => acc + (Number(f.size) || 0), 0);
    totalCloudBytes += usedBytes;
    userUsage[uid] = {
      plan,
      usedBytes,
      quotaBytes: spec.quotaBytes,
      fileCount: files.length,
      updatedAt: qDoc?.updatedAt || new Date().toISOString(),
    };
    for (const f of files) {
      allFiles.push({ ...f, ownerUid: uid });
    }
  }

  for (const [uid, pDoc] of planByUid.entries()) {
    if (!userUsage[uid]) {
      const plan = normalizePlanId(pDoc.plan);
      const spec = getPlanSpec(plan, hasR2);
      userUsage[uid] = {
        plan,
        usedBytes: 0,
        quotaBytes: spec.quotaBytes,
        fileCount: 0,
        updatedAt: pDoc.updatedAt,
      };
    }
  }

  allFiles.sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));

  return {
    requests,
    paidUsers,
    userUsage,
    allFiles,
    totalCloudBytes,
    totalCloudFiles: allFiles.length,
    storageCapacityBytes,
    storageBackend,
    announcement,
  };
}

/* ===========================
   DAILY AI QUOTA TRACKER
   (In-memory per isolate: zero KV writes per AI message)
   =========================== */

const dailyAiCounts = new Map<string, number>();
let lastAiDateKey = '';

function todayUtcKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function ensureDailyMapFresh(): string {
  const day = todayUtcKey();
  if (lastAiDateKey && lastAiDateKey !== day) {
    dailyAiCounts.clear();
  }
  lastAiDateKey = day;
  return day;
}

export function getDailyAiUsed(uid: string): number {
  const day = ensureDailyMapFresh();
  return dailyAiCounts.get(`${day}:${uid}`) ?? 0;
}

export function consumeDailyAiQuota(
  uid: string,
  limit: number
): { allowed: boolean; used: number; limit: number } {
  const day = ensureDailyMapFresh();
  const key = `${day}:${uid}`;
  const current = dailyAiCounts.get(key) ?? 0;
  if (current >= limit) {
    return { allowed: false, used: current, limit };
  }
  const next = current + 1;
  dailyAiCounts.set(key, next);
  return { allowed: true, used: next, limit };
}
