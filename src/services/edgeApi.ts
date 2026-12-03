import { auth } from './firebase';

const DEFAULT_EDGE_API_URL = 'https://akademiai-api.akademiai-edge.workers.dev';

export const EDGE_API_URL: string = (
  (import.meta.env.VITE_EDGE_API_URL as string | undefined) || DEFAULT_EDGE_API_URL
)
  .trim()
  .replace(/\/+$/, '');

export function isEdgeApiConfigured(): boolean {
  return EDGE_API_URL.startsWith('http://') || EDGE_API_URL.startsWith('https://');
}

export type PlanId = 'free' | 'plus' | 'pro';

export interface PlanSpec {
  id: PlanId;
  label: string;
  priceMonthlyUsd: number;
  quotaBytes: number;
  maxFileBytes: number;
  aiDailyLimit: number;
  highlights: string[];
}

export interface CloudFileRecord {
  key: string;
  url: string;
  originalName: string;
  contentType: string;
  size: number;
  folder: string;
  uploadedAt: string;
  backend: 'r2' | 'kv';
}

export interface UpgradeRequestDoc {
  uid: string;
  email: string | null;
  displayName: string | null;
  currentPlan: PlanId;
  targetPlan: 'plus' | 'pro';
  contactNote: string;
  status: 'pending' | 'approved' | 'dismissed';
  createdAt: string;
  updatedAt: string;
}

export interface SiteAnnouncementDoc {
  id: string;
  message: string;
  tone: 'info' | 'success' | 'warning';
  ctaLabel?: string;
  ctaUrl?: string;
  updatedAt: string;
  updatedBy: string;
}

export interface StorageUsageSnapshot {
  uid: string;
  email: string | null;
  plan: PlanId;
  planLabel: string;
  priceMonthlyUsd: number;
  storageBackend: 'r2' | 'kv' | 'none';
  usedBytes: number;
  quotaBytes: number;
  remainingBytes: number;
  maxFileBytes: number;
  fileCount: number;
  aiUsedToday: number;
  aiDailyLimit: number;
  isOwner: boolean;
  pendingUpgrade: UpgradeRequestDoc | null;
  announcement: SiteAnnouncementDoc | null;
  files: CloudFileRecord[];
  plans: PlanSpec[];
}

export interface AdminBillingOverview {
  requests: UpgradeRequestDoc[];
  paidUsers: Array<{
    uid: string;
    plan: PlanId;
    email?: string | null;
    updatedAt: string;
    updatedBy: string;
    note?: string;
  }>;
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
  allFiles: Array<CloudFileRecord & { ownerUid: string }>;
  totalCloudBytes: number;
  totalCloudFiles: number;
  storageCapacityBytes: number;
  storageBackend: 'r2' | 'kv' | 'none';
  announcement: SiteAnnouncementDoc | null;
}

export interface EdgeCapabilities {
  storage: boolean;
  storageBackend: 'r2' | 'kv' | 'none';
  r2: boolean;
  kv: boolean;
  aiGemini: boolean;
  aiOpenRouter: boolean;
  aiGroq: boolean;
  turn: boolean;
  tiers: boolean;
}

let capabilitiesCache: { data: EdgeCapabilities; fetchedAt: number } | null = null;
const CAPABILITIES_TTL_MS = 60_000;

let turnIceCache: { iceServers: RTCIceServer[]; expiresAt: number } | null = null;

export interface EdgeApiErrorMeta {
  plan?: PlanId;
  maxFileBytes?: number;
  usedBytes?: number;
  quotaBytes?: number;
  upgradeRequired?: boolean;
}

export class EdgeApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly meta?: EdgeApiErrorMeta;

  constructor(message: string, status: number, code?: string, meta?: EdgeApiErrorMeta) {
    super(message);
    this.name = 'EdgeApiError';
    this.status = status;
    this.code = code;
    this.meta = meta;
  }
}

export function formatBytes(bytes: number): string {
  const safe = Math.max(0, Number(bytes) || 0);
  if (safe >= 1024 * 1024 * 1024) {
    const gb = safe / (1024 * 1024 * 1024);
    return `${gb.toFixed(gb % 1 === 0 ? 0 : 1)} GB`;
  }
  if (safe >= 1024 * 1024) {
    const mb = safe / (1024 * 1024);
    return `${mb.toFixed(mb >= 10 ? 0 : 1)} MB`;
  }
  if (safe >= 1024) {
    return `${Math.round(safe / 1024)} KB`;
  }
  return `${safe} B`;
}

export async function getFirebaseIdToken(forceRefresh = false): Promise<string> {
  if (!auth.currentUser && typeof auth.authStateReady === 'function') {
    await auth.authStateReady();
  }
  const user = auth.currentUser;
  if (!user) {
    throw new EdgeApiError('Please sign in to use akademiai cloud services.', 401, 'UNAUTHENTICATED');
  }
  return user.getIdToken(forceRefresh);
}

export async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Authenticated fetch against the Cloudflare Edge Worker (`akademiai-api`).
 * Automatically attaches the signed-in student's Firebase ID token and retries once on 401 token refresh.
 */
export async function edgeAuthFetch(
  path: string,
  init: RequestInit = {},
  timeoutMs = 25_000
): Promise<Response> {
  if (!isEdgeApiConfigured()) {
    throw new EdgeApiError('Cloudflare Edge API URL is not configured.', 503, 'NOT_CONFIGURED');
  }

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${EDGE_API_URL}${normalizedPath}`;

  const runWithToken = async (forceRefresh: boolean): Promise<Response> => {
    const token = await getFirebaseIdToken(forceRefresh);
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${token}`);
    return fetchWithTimeout(url, { ...init, headers }, timeoutMs);
  };

  let res = await runWithToken(false);
  if (res.status === 401) {
    try {
      res = await runWithToken(true);
    } catch {
      // Return original 401 response
    }
  }
  return res;
}

/**
 * Fetches live capabilities from GET /health (cached for 60s).
 */
export async function getEdgeCapabilities(forceRefresh = false): Promise<EdgeCapabilities | null> {
  if (!isEdgeApiConfigured()) return null;
  if (!forceRefresh && capabilitiesCache && Date.now() - capabilitiesCache.fetchedAt < CAPABILITIES_TTL_MS) {
    return capabilitiesCache.data;
  }
  try {
    const res = await fetchWithTimeout(`${EDGE_API_URL}/health`, { method: 'GET' }, 4500);
    if (!res.ok) return null;
    const json = (await res.json()) as { ok?: boolean; capabilities?: Partial<EdgeCapabilities> };
    if (json.ok && json.capabilities) {
      const caps: EdgeCapabilities = {
        storage: Boolean(json.capabilities.storage ?? (json.capabilities.r2 || json.capabilities.kv)),
        storageBackend: json.capabilities.storageBackend ?? (json.capabilities.r2 ? 'r2' : json.capabilities.kv ? 'kv' : 'none'),
        r2: Boolean(json.capabilities.r2),
        kv: Boolean(json.capabilities.kv),
        aiGemini: Boolean(json.capabilities.aiGemini),
        aiOpenRouter: Boolean(json.capabilities.aiOpenRouter),
        aiGroq: Boolean(json.capabilities.aiGroq),
        turn: Boolean(json.capabilities.turn),
        tiers: Boolean(json.capabilities.tiers),
      };
      capabilitiesCache = { data: caps, fetchedAt: Date.now() };
      return caps;
    }
    return null;
  } catch {
    return null;
  }
}

export interface EdgeUploadResult {
  key: string;
  url: string;
  size: number;
  contentType: string;
  originalName: string;
  folder: string;
  storageBackend?: 'r2' | 'kv';
  usage?: {
    plan: PlanId;
    usedBytes: number;
    quotaBytes: number;
    remainingBytes: number;
    fileCount: number;
  };
}

export type EdgeUploadFolder =
  | 'library'
  | 'rooms'
  | 'avatars'
  | 'banners'
  | 'projects'
  | 'blogs'
  | 'community'
  | 'chat'
  | 'studio'
  | 'general';

export const MAX_EDGE_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MiB ceiling (enforced per tier on server)

/**
 * Uploads a file to Cloudflare Cloud Storage (KV now, R2 automatically when enabled)
 * with strict server-side per-tier file size & total quota enforcement.
 */
export async function uploadFileToEdgeR2(
  file: Blob,
  folder: EdgeUploadFolder,
  fileName: string,
  contentType?: string
): Promise<EdgeUploadResult> {
  if (file.size > MAX_EDGE_UPLOAD_BYTES) {
    throw new EdgeApiError(
      'Files up to 25 MB are supported on Campus Pro.',
      413,
      'FILE_TOO_LARGE_FOR_PLAN',
      { maxFileBytes: MAX_EDGE_UPLOAD_BYTES, upgradeRequired: false }
    );
  }

  const caps = await getEdgeCapabilities();
  if (caps && !caps.storage) {
    throw new EdgeApiError('Cloud file storage is not bound yet.', 503, 'STORAGE_UNBOUND');
  }

  const mime = (contentType || file.type || 'application/octet-stream').split(';')[0].trim();
  const res = await edgeAuthFetch(
    '/api/files/upload',
    {
      method: 'POST',
      headers: {
        'Content-Type': mime,
        'X-Folder': folder,
        'X-File-Name': encodeURIComponent(fileName || 'attachment'),
      },
      body: file,
    },
    60_000
  );

  if (!res.ok) {
    let message = `Cloud upload failed (HTTP ${res.status}).`;
    let code: string | undefined;
    let meta: EdgeApiErrorMeta | undefined;
    try {
      const errJson = (await res.json()) as {
        error?: string;
        code?: string;
        plan?: PlanId;
        maxFileBytes?: number;
        usedBytes?: number;
        quotaBytes?: number;
        upgradeRequired?: boolean;
      };
      if (errJson.error) message = errJson.error;
      if (errJson.code) code = errJson.code;
      meta = {
        plan: errJson.plan,
        maxFileBytes: errJson.maxFileBytes,
        usedBytes: errJson.usedBytes,
        quotaBytes: errJson.quotaBytes,
        upgradeRequired: errJson.upgradeRequired,
      };
    } catch {
      // ignore parse error
    }
    throw new EdgeApiError(message, res.status, code, meta);
  }

  return (await res.json()) as EdgeUploadResult;
}

/**
 * Deletes a cloud file owned by the currently authenticated student and immediately refunds quota bytes.
 */
export async function deleteEdgeR2File(keyOrUrl: string): Promise<{
  ok: boolean;
  usage?: {
    plan: PlanId;
    usedBytes: number;
    quotaBytes: number;
    remainingBytes: number;
    fileCount: number;
  };
}> {
  if (!keyOrUrl) return { ok: false };
  let key = keyOrUrl;
  const marker = '/api/files/';
  const idx = keyOrUrl.indexOf(marker);
  if (idx !== -1) {
    key = keyOrUrl.slice(idx + marker.length).split('?')[0];
  }
  if (!key) return { ok: false };
  const encodedKey = key
    .split('/')
    .map((segment) => encodeURIComponent(decodeURIComponent(segment)))
    .join('/');
  try {
    const res = await edgeAuthFetch(`/api/files/${encodedKey}`, { method: 'DELETE' }, 12_000);
    if (!res.ok) return { ok: false };
    const json = (await res.json()) as {
      ok?: boolean;
      usage?: {
        plan: PlanId;
        usedBytes: number;
        quotaBytes: number;
        remainingBytes: number;
        fileCount: number;
      };
    };
    return { ok: Boolean(json.ok), usage: json.usage };
  } catch {
    return { ok: false };
  }
}

export async function fetchStorageUsage(): Promise<StorageUsageSnapshot | null> {
  if (!isEdgeApiConfigured()) return null;
  try {
    const res = await edgeAuthFetch('/api/storage/usage', { method: 'GET' }, 10_000);
    if (!res.ok) return null;
    return (await res.json()) as StorageUsageSnapshot;
  } catch {
    return null;
  }
}

export async function requestPlanUpgrade(
  targetPlan: 'plus' | 'pro',
  contactNote: string,
  displayName?: string
): Promise<UpgradeRequestDoc> {
  const res = await edgeAuthFetch(
    '/api/billing/request-upgrade',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetPlan, contactNote, displayName }),
    },
    12_000
  );
  const json = (await res.json().catch(() => ({}))) as {
    error?: string;
    request?: UpgradeRequestDoc;
  };
  if (!res.ok || !json.request) {
    throw new EdgeApiError(json.error || 'Could not submit upgrade request.', res.status);
  }
  return json.request;
}

export async function fetchAdminBillingOverview(): Promise<AdminBillingOverview> {
  const res = await edgeAuthFetch('/api/admin/billing', { method: 'GET' }, 15_000);
  const json = (await res.json().catch(() => ({}))) as Partial<AdminBillingOverview> & { error?: string };
  if (!res.ok) {
    throw new EdgeApiError(json.error || 'Could not load owner admin overview.', res.status);
  }
  return {
    requests: Array.isArray(json.requests) ? json.requests : [],
    paidUsers: Array.isArray(json.paidUsers) ? json.paidUsers : [],
    userUsage: json.userUsage && typeof json.userUsage === 'object' ? json.userUsage : {},
    allFiles: Array.isArray(json.allFiles) ? json.allFiles : [],
    totalCloudBytes: Number(json.totalCloudBytes) || 0,
    totalCloudFiles: Number(json.totalCloudFiles) || 0,
    storageCapacityBytes: Number(json.storageCapacityBytes) || 1024 * 1024 * 1024,
    storageBackend: json.storageBackend ?? 'kv',
    announcement: json.announcement ?? null,
  };
}

export async function adminDismissUpgradeRequest(uid: string): Promise<boolean> {
  const res = await edgeAuthFetch(
    '/api/admin/dismiss-request',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ uid }),
    },
    10_000
  );
  return res.ok;
}

export async function adminSetSiteAnnouncement(params: {
  message: string;
  tone?: 'info' | 'success' | 'warning';
  ctaLabel?: string;
  ctaUrl?: string;
}): Promise<SiteAnnouncementDoc | null> {
  const res = await edgeAuthFetch(
    '/api/admin/announcement',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    },
    12_000
  );
  const json = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    announcement?: SiteAnnouncementDoc | null;
    error?: string;
  };
  if (!res.ok) {
    throw new EdgeApiError(json.error || 'Could not update announcement.', res.status);
  }
  return json.announcement ?? null;
}

export async function adminSetUserPlan(params: {
  uid?: string;
  email?: string;
  plan: PlanId;
  note?: string;
}): Promise<{
  ok: boolean;
  uid: string;
  plan: PlanId;
  quotaBytes: number;
  maxFileBytes: number;
  aiDailyLimit: number;
}> {
  const res = await edgeAuthFetch(
    '/api/admin/set-plan',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    },
    12_000
  );
  const json = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    uid?: string;
    plan?: PlanId;
    quotaBytes?: number;
    maxFileBytes?: number;
    aiDailyLimit?: number;
    error?: string;
  };
  if (!res.ok || !json.ok || !json.uid || !json.plan) {
    throw new EdgeApiError(json.error || 'Could not update student plan.', res.status);
  }
  return {
    ok: true,
    uid: json.uid,
    plan: json.plan,
    quotaBytes: json.quotaBytes ?? 0,
    maxFileBytes: json.maxFileBytes ?? 0,
    aiDailyLimit: json.aiDailyLimit ?? 0,
  };
}

/**
 * Fetches short-lived Cloudflare Realtime TURN ICE servers for WebRTC Voice/Video calls.
 * Cached for up to 2 hours per browser session.
 */
export async function fetchEdgeTurnIceServers(ttlSeconds = 14_400): Promise<RTCIceServer[] | null> {
  if (!isEdgeApiConfigured()) return null;
  if (turnIceCache && Date.now() < turnIceCache.expiresAt) {
    return turnIceCache.iceServers;
  }
  try {
    const res = await edgeAuthFetch(
      '/api/turn/credentials',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ttl: ttlSeconds }),
      },
      4500
    );
    if (!res.ok) return null;
    const json = (await res.json()) as { iceServers?: RTCIceServer[]; ttl?: number };
    const servers = Array.isArray(json.iceServers) ? json.iceServers : [];
    if (servers.length === 0) return null;

    const cacheMs = Math.min(2 * 60 * 60 * 1000, ((json.ttl ?? ttlSeconds) * 1000) / 2);
    turnIceCache = {
      iceServers: servers,
      expiresAt: Date.now() + cacheMs,
    };
    return servers;
  } catch {
    return null;
  }
}
