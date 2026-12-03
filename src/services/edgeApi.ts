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

export interface EdgeCapabilities {
  r2: boolean;
  aiGemini: boolean;
  aiOpenRouter: boolean;
  aiGroq: boolean;
  turn: boolean;
}

let capabilitiesCache: { data: EdgeCapabilities; fetchedAt: number } | null = null;
const CAPABILITIES_TTL_MS = 60_000;

let turnIceCache: { iceServers: RTCIceServer[]; expiresAt: number } | null = null;

export class EdgeApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'EdgeApiError';
    this.status = status;
    this.code = code;
  }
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
    // Handle expired ID token gracefully with one forced refresh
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
    const json = (await res.json()) as { ok?: boolean; capabilities?: EdgeCapabilities };
    if (json.ok && json.capabilities) {
      capabilitiesCache = { data: json.capabilities, fetchedAt: Date.now() };
      return json.capabilities;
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

export const MAX_EDGE_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB

/**
 * Streams a file directly to Cloudflare R2 via the authenticated Edge Worker.
 * Supports PDFs, images, slides, audio, and video up to 25 MB with $0 egress.
 */
export async function uploadFileToEdgeR2(
  file: Blob,
  folder: EdgeUploadFolder,
  fileName: string,
  contentType?: string
): Promise<EdgeUploadResult> {
  if (file.size > MAX_EDGE_UPLOAD_BYTES) {
    throw new EdgeApiError('File exceeds the 25 MB cloud upload limit.', 413, 'FILE_TOO_LARGE');
  }

  // Skip upload round-trip immediately if we already know R2 is not bound on the Worker
  const caps = await getEdgeCapabilities();
  if (caps && !caps.r2) {
    throw new EdgeApiError('Cloudflare R2 storage bucket is not bound yet.', 503, 'R2_UNBOUND');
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
    try {
      const errJson = (await res.json()) as { error?: string; code?: string };
      if (errJson.error) message = errJson.error;
      if (errJson.code) code = errJson.code;
    } catch {
      // ignore parse error
    }
    if (code === 'R2_UNBOUND' && capabilitiesCache) {
      capabilitiesCache.data = { ...capabilitiesCache.data, r2: false };
    }
    throw new EdgeApiError(message, res.status, code);
  }

  return (await res.json()) as EdgeUploadResult;
}

/**
 * Deletes an R2 object owned by the currently authenticated student.
 */
export async function deleteEdgeR2File(keyOrUrl: string): Promise<boolean> {
  if (!keyOrUrl) return false;
  let key = keyOrUrl;
  const marker = '/api/files/';
  const idx = keyOrUrl.indexOf(marker);
  if (idx !== -1) {
    key = keyOrUrl.slice(idx + marker.length).split('?')[0];
  }
  if (!key) return false;
  try {
    const res = await edgeAuthFetch(`/api/files/${key}`, { method: 'DELETE' }, 10_000);
    return res.ok;
  } catch {
    return false;
  }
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

    // Cache safely for half the issued TTL (capped at 2 hours)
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
