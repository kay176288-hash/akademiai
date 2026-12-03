import { AuthError, verifyFirebaseIdToken } from './firebaseAuth';
import { checkRateLimit } from './rateLimit';
import type { Env, R2ObjectBody, VerifiedFirebaseUser, WorkerExecutionContext } from './types';

const DEFAULT_ALLOWED_ORIGINS = new Set<string>([
  'https://akademiai-app.web.app',
  'https://akademiai-app.firebaseapp.com',
  'https://axiom-campus.web.app',
  'https://axiom-campus.firebaseapp.com',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
]);

const ALLOWED_FOLDERS = new Set<string>([
  'library',
  'rooms',
  'avatars',
  'banners',
  'projects',
  'blogs',
  'community',
  'chat',
  'studio',
  'general',
]);

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB
const MAX_AI_BODY_BYTES = 12 * 1024 * 1024; // 12 MB (supports screenshots, PDFs & voice clips)

const ALLOWED_GEMINI_MODELS = new Set<string>([
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-image',
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-2.0-flash',
]);

const ALLOWED_OPENROUTER_MODELS = new Set<string>([
  'nvidia/nemotron-3.5-lightning:free',
  'openrouter/free',
  'google/gemini-2.0-flash-exp:free',
  'meta-llama/llama-3.3-70b-instruct:free',
]);

const ALLOWED_GROQ_MODELS = new Set<string>([
  'openai/gpt-oss-120b',
  'openai/gpt-oss-20b',
  'llama-3.3-70b-versatile',
  'llama-3.1-8b-instant',
]);

const INLINE_SAFE_MIME_PREFIXES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif', 'application/pdf', 'audio/', 'video/'];

const BLOCKED_UPLOAD_MIME_TYPES = new Set<string>([
  'text/html',
  'application/xhtml+xml',
  'application/javascript',
  'text/javascript',
  'application/x-msdownload',
  'application/x-sh',
]);

function resolveAllowedOrigins(env: Env): Set<string> {
  if (!env.ALLOWED_ORIGINS) return DEFAULT_ALLOWED_ORIGINS;
  const merged = new Set(DEFAULT_ALLOWED_ORIGINS);
  for (const item of env.ALLOWED_ORIGINS.split(',')) {
    const trimmed = item.trim();
    if (trimmed) merged.add(trimmed);
  }
  return merged;
}

function buildCorsHeaders(request: Request, env: Env, allowAnyOriginForPublicMedia = false): Headers {
  const headers = new Headers();
  const origin = request.headers.get('Origin');
  const allowed = resolveAllowedOrigins(env);

  if (origin && allowed.has(origin)) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Vary', 'Origin');
  } else if (allowAnyOriginForPublicMedia) {
    headers.set('Access-Control-Allow-Origin', '*');
  }

  headers.set('Access-Control-Allow-Methods', 'GET, HEAD, POST, DELETE, OPTIONS');
  headers.set(
    'Access-Control-Allow-Headers',
    'Authorization, Content-Type, X-File-Name, X-Folder, Range'
  );
  headers.set('Access-Control-Expose-Headers', 'Content-Length, Content-Range, ETag, Retry-After');
  headers.set('Access-Control-Max-Age', '86400');
  return headers;
}

function jsonResponse(
  data: unknown,
  status: number,
  corsHeaders: Headers,
  extraHeaders?: Record<string, string>
): Response {
  const headers = new Headers(corsHeaders);
  headers.set('Content-Type', 'application/json; charset=utf-8');
  headers.set('X-Content-Type-Options', 'nosniff');
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) {
      headers.set(k, v);
    }
  }
  return new Response(JSON.stringify(data), { status, headers });
}

function sanitizeFileName(raw: string): string {
  const base = raw.split(/[\\/]/).pop() ?? 'file';
  const cleaned = base
    .normalize('NFKD')
    .replace(/[^\w.\-() ]+/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^\.+/, '')
    .slice(0, 110);
  return cleaned || 'attachment';
}

function sanitizeFolder(raw: string | null | undefined): string {
  const cleaned = (raw ?? 'general').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
  return ALLOWED_FOLDERS.has(cleaned) ? cleaned : 'general';
}

function isInlineSafeMime(mime: string): boolean {
  const lower = mime.toLowerCase().split(';')[0].trim();
  if (lower === 'image/svg+xml' || lower === 'text/html') return false;
  return INLINE_SAFE_MIME_PREFIXES.some((prefix) =>
    prefix.endsWith('/') ? lower.startsWith(prefix) : lower === prefix
  );
}

function isR2ObjectBody(obj: unknown): obj is R2ObjectBody {
  return Boolean(obj && typeof obj === 'object' && 'body' in obj && (obj as R2ObjectBody).body);
}

async function requireUser(request: Request, env: Env): Promise<VerifiedFirebaseUser> {
  const projectId = (env.FIREBASE_PROJECT_ID ?? 'axiom-campus').trim();
  return verifyFirebaseIdToken(request, projectId);
}

function enforceRateLimit(
  scope: string,
  uid: string,
  limit: number,
  windowMs: number,
  corsHeaders: Headers
): Response | null {
  const result = checkRateLimit(scope, uid, limit, windowMs);
  if (result.allowed) return null;
  return jsonResponse(
    {
      error: 'Rate limit exceeded. Please wait a few seconds before trying again.',
      retryAfterSeconds: result.retryAfterSeconds,
    },
    429,
    corsHeaders,
    { 'Retry-After': String(result.retryAfterSeconds) }
  );
}

/* ===========================
   1. R2 FILE STORAGE HANDLERS
   =========================== */

async function handleFileUpload(
  request: Request,
  env: Env,
  user: VerifiedFirebaseUser,
  corsHeaders: Headers,
  url: URL
): Promise<Response> {
  if (!env.FILES_BUCKET) {
    return jsonResponse(
      {
        error: 'Cloudflare R2 storage bucket is not bound on this Worker yet.',
        code: 'R2_UNBOUND',
      },
      503,
      corsHeaders
    );
  }

  const limited = enforceRateLimit('upload', user.uid, 30, 60_000, corsHeaders);
  if (limited) return limited;

  const contentTypeHeader = request.headers.get('Content-Type') ?? '';
  const contentLengthHeader = request.headers.get('Content-Length');
  const declaredLen = contentLengthHeader ? Number.parseInt(contentLengthHeader, 10) : 0;
  if (Number.isFinite(declaredLen) && declaredLen > MAX_UPLOAD_BYTES + 1024 * 64) {
    return jsonResponse(
      { error: `File exceeds the maximum allowed size of ${Math.round(MAX_UPLOAD_BYTES / 1024 / 1024)} MB.` },
      413,
      corsHeaders
    );
  }

  let folder = sanitizeFolder(request.headers.get('X-Folder') ?? url.searchParams.get('folder'));
  let originalName = sanitizeFileName(
    decodeURIComponent(request.headers.get('X-File-Name') ?? url.searchParams.get('name') ?? 'upload.bin')
  );
  let mimeType = 'application/octet-stream';
  let payload: ReadableStream<Uint8Array> | ArrayBuffer;
  let sizeBytes = 0;

  if (contentTypeHeader.toLowerCase().includes('multipart/form-data')) {
    const form = await request.formData();
    const fileEntry = form.get('file');
    const folderEntry = form.get('folder');
    if (typeof folderEntry === 'string' && folderEntry.trim()) {
      folder = sanitizeFolder(folderEntry);
    }
    if (!fileEntry || typeof fileEntry === 'string') {
      return jsonResponse({ error: 'Missing "file" field in multipart upload.' }, 400, corsHeaders);
    }
    const fileBlob = fileEntry as File;
    if (fileBlob.size <= 0) {
      return jsonResponse({ error: 'Uploaded file is empty.' }, 400, corsHeaders);
    }
    if (fileBlob.size > MAX_UPLOAD_BYTES) {
      return jsonResponse(
        { error: `File exceeds the maximum allowed size of ${Math.round(MAX_UPLOAD_BYTES / 1024 / 1024)} MB.` },
        413,
        corsHeaders
      );
    }
    originalName = sanitizeFileName(fileBlob.name || originalName);
    mimeType = (fileBlob.type || 'application/octet-stream').split(';')[0].trim().toLowerCase();
    sizeBytes = fileBlob.size;
    payload = fileBlob.stream();
  } else {
    if (!request.body) {
      return jsonResponse({ error: 'Empty upload request body.' }, 400, corsHeaders);
    }
    mimeType = (contentTypeHeader || 'application/octet-stream').split(';')[0].trim().toLowerCase();
    if (Number.isFinite(declaredLen) && declaredLen > 0) {
      if (declaredLen > MAX_UPLOAD_BYTES) {
        return jsonResponse(
          { error: `File exceeds the maximum allowed size of ${Math.round(MAX_UPLOAD_BYTES / 1024 / 1024)} MB.` },
          413,
          corsHeaders
        );
      }
      sizeBytes = declaredLen;
      payload = request.body;
    } else {
      const buf = await request.arrayBuffer();
      if (buf.byteLength === 0) {
        return jsonResponse({ error: 'Uploaded file is empty.' }, 400, corsHeaders);
      }
      if (buf.byteLength > MAX_UPLOAD_BYTES) {
        return jsonResponse(
          { error: `File exceeds the maximum allowed size of ${Math.round(MAX_UPLOAD_BYTES / 1024 / 1024)} MB.` },
          413,
          corsHeaders
        );
      }
      sizeBytes = buf.byteLength;
      payload = buf;
    }
  }

  if (BLOCKED_UPLOAD_MIME_TYPES.has(mimeType)) {
    return jsonResponse(
      { error: `Uploads with MIME type "${mimeType}" are blocked for security.` },
      415,
      corsHeaders
    );
  }

  const uniqueId = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  const key = `${folder}/${user.uid}/${Date.now()}_${uniqueId}_${originalName}`;

  const putObj = await env.FILES_BUCKET.put(key, payload, {
    httpMetadata: {
      contentType: mimeType,
      cacheControl: 'public, max-age=31536000, immutable',
    },
    customMetadata: {
      ownerUid: user.uid,
      originalName,
      folder,
    },
  });

  const encodedKey = key
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  const publicUrl = `${url.origin}/api/files/${encodedKey}`;

  return jsonResponse(
    {
      key,
      url: publicUrl,
      size: putObj?.size ?? sizeBytes,
      contentType: mimeType,
      originalName,
      folder,
      etag: putObj?.etag ?? null,
    },
    201,
    corsHeaders
  );
}

async function handleFileRead(
  request: Request,
  env: Env,
  rawKeyPath: string,
  url: URL
): Promise<Response> {
  const corsHeaders = buildCorsHeaders(request, env, true);
  if (!env.FILES_BUCKET) {
    return jsonResponse({ error: 'R2 storage is not bound yet.', code: 'R2_UNBOUND' }, 503, corsHeaders);
  }

  const key = rawKeyPath
    .split('/')
    .map((segment) => {
      try {
        return decodeURIComponent(segment);
      } catch {
        return segment;
      }
    })
    .join('/');

  if (!key || key.includes('..') || key.startsWith('/')) {
    return jsonResponse({ error: 'Invalid file key.' }, 400, corsHeaders);
  }

  if (request.method === 'HEAD') {
    const head = await env.FILES_BUCKET.head(key);
    if (!head) return jsonResponse({ error: 'File not found.' }, 404, corsHeaders);
    const headers = new Headers(corsHeaders);
    head.writeHttpMetadata(headers);
    headers.set('ETag', head.httpEtag);
    headers.set('Content-Length', String(head.size));
    headers.set('Accept-Ranges', 'bytes');
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('Cross-Origin-Resource-Policy', 'cross-origin');
    return new Response(null, { status: 200, headers });
  }

  const rangeHeader = request.headers.get('Range');
  const object = await env.FILES_BUCKET.get(key, {
    onlyIf: request.headers,
    range: rangeHeader ? request.headers : undefined,
  });

  if (!object) {
    return jsonResponse({ error: 'File not found.' }, 404, corsHeaders);
  }

  const headers = new Headers(corsHeaders);
  object.writeHttpMetadata(headers);
  headers.set('ETag', object.httpEtag);
  headers.set('Accept-Ranges', 'bytes');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Cross-Origin-Resource-Policy', 'cross-origin');
  if (!headers.get('Cache-Control')) {
    headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  }

  const contentType = headers.get('Content-Type') || 'application/octet-stream';
  const forceDownload = url.searchParams.get('download') === '1';
  const fileName = sanitizeFileName(object.customMetadata?.originalName || key.split('/').pop() || 'file');
  const disposition = !forceDownload && isInlineSafeMime(contentType) ? 'inline' : 'attachment';
  headers.set('Content-Disposition', `${disposition}; filename="${fileName}"`);

  if (!isInlineSafeMime(contentType)) {
    headers.set('Content-Security-Policy', 'sandbox');
  }

  if (!isR2ObjectBody(object)) {
    return new Response(null, { status: 304, headers });
  }

  if (rangeHeader && object.range) {
    const offset = object.range.offset ?? 0;
    const length = object.range.length ?? Math.max(0, object.size - offset);
    const end = Math.min(object.size - 1, offset + length - 1);
    headers.set('Content-Range', `bytes ${offset}-${end}/${object.size}`);
    headers.set('Content-Length', String(end - offset + 1));
    return new Response(object.body, { status: 206, headers });
  }

  headers.set('Content-Length', String(object.size));
  return new Response(object.body, { status: 200, headers });
}

async function handleFileDelete(
  env: Env,
  user: VerifiedFirebaseUser,
  rawKeyPath: string,
  corsHeaders: Headers
): Promise<Response> {
  if (!env.FILES_BUCKET) {
    return jsonResponse({ error: 'R2 storage is not bound yet.', code: 'R2_UNBOUND' }, 503, corsHeaders);
  }

  const key = rawKeyPath
    .split('/')
    .map((segment) => {
      try {
        return decodeURIComponent(segment);
      } catch {
        return segment;
      }
    })
    .join('/');

  if (!key || key.includes('..') || key.startsWith('/')) {
    return jsonResponse({ error: 'Invalid file key.' }, 400, corsHeaders);
  }

  const head = await env.FILES_BUCKET.head(key);
  if (!head) {
    return jsonResponse({ ok: true, deleted: false, key }, 200, corsHeaders);
  }

  const pathParts = key.split('/');
  const ownerMatchesMetadata = head.customMetadata?.ownerUid === user.uid;
  const ownerMatchesPath = pathParts.length >= 3 && pathParts[1] === user.uid;
  if (!ownerMatchesMetadata && !ownerMatchesPath) {
    return jsonResponse({ error: 'You can only delete files that you uploaded.' }, 403, corsHeaders);
  }

  await env.FILES_BUCKET.delete(key);
  return jsonResponse({ ok: true, deleted: true, key }, 200, corsHeaders);
}

/* ===========================
   2. SECURE AI PROXY HANDLERS
   =========================== */

async function readBoundedJson<T>(request: Request, maxBytes: number): Promise<T> {
  const lenHeader = request.headers.get('Content-Length');
  const declared = lenHeader ? Number.parseInt(lenHeader, 10) : 0;
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw new AuthError('Request payload too large.', 413);
  }
  const text = await request.text();
  if (text.length > maxBytes) {
    throw new AuthError('Request payload too large.', 413);
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new AuthError('Invalid JSON request body.', 400);
  }
}

interface GeminiProxyBody {
  model?: string;
  contents?: unknown;
  generationConfig?: unknown;
  systemInstruction?: unknown;
}

async function handleGeminiProxy(
  request: Request,
  env: Env,
  user: VerifiedFirebaseUser,
  corsHeaders: Headers
): Promise<Response> {
  if (!env.GEMINI_API_KEY) {
    return jsonResponse({ error: 'Gemini server key is not configured.' }, 503, corsHeaders);
  }

  const limited = enforceRateLimit('ai', user.uid, 60, 60_000, corsHeaders);
  if (limited) return limited;

  const body = await readBoundedJson<GeminiProxyBody>(request, MAX_AI_BODY_BYTES);
  const model = typeof body.model === 'string' && ALLOWED_GEMINI_MODELS.has(body.model)
    ? body.model
    : 'gemini-3.5-flash';

  if (!Array.isArray(body.contents) || body.contents.length === 0) {
    return jsonResponse({ error: 'Missing Gemini "contents" array.' }, 400, corsHeaders);
  }

  const upstreamPayload: Record<string, unknown> = {
    contents: body.contents,
  };
  if (body.generationConfig && typeof body.generationConfig === 'object') {
    upstreamPayload.generationConfig = body.generationConfig;
  }
  if (body.systemInstruction && typeof body.systemInstruction === 'object') {
    upstreamPayload.systemInstruction = body.systemInstruction;
  }

  const upstream = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': env.GEMINI_API_KEY.trim(),
      },
      body: JSON.stringify(upstreamPayload),
    }
  );

  const respHeaders = new Headers(corsHeaders);
  respHeaders.set('Content-Type', upstream.headers.get('Content-Type') || 'application/json; charset=utf-8');
  respHeaders.set('X-Content-Type-Options', 'nosniff');
  return new Response(upstream.body, {
    status: upstream.status,
    headers: respHeaders,
  });
}

interface OpenRouterProxyBody {
  models?: string[];
  model?: string;
  messages?: unknown;
  temperature?: number;
}

async function handleOpenRouterProxy(
  request: Request,
  env: Env,
  user: VerifiedFirebaseUser,
  corsHeaders: Headers
): Promise<Response> {
  if (!env.OPENROUTER_API_KEY) {
    return jsonResponse({ error: 'OpenRouter server key is not configured.' }, 503, corsHeaders);
  }

  const limited = enforceRateLimit('ai', user.uid, 60, 60_000, corsHeaders);
  if (limited) return limited;

  const body = await readBoundedJson<OpenRouterProxyBody>(request, 1_500_000);
  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    return jsonResponse({ error: 'Missing OpenRouter "messages" array.' }, 400, corsHeaders);
  }

  const filteredModels = (body.models ?? []).filter((m) => ALLOWED_OPENROUTER_MODELS.has(m));
  const models =
    filteredModels.length > 0
      ? filteredModels
      : ['nvidia/nemotron-3.5-lightning:free', 'openrouter/free'];

  const upstream = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${env.OPENROUTER_API_KEY.trim()}`,
      'HTTP-Referer': 'https://akademiai-app.web.app',
      'X-Title': 'akademiai',
    },
    body: JSON.stringify({
      models,
      messages: body.messages,
      temperature: typeof body.temperature === 'number' ? body.temperature : 0.4,
    }),
  });

  const respHeaders = new Headers(corsHeaders);
  respHeaders.set('Content-Type', upstream.headers.get('Content-Type') || 'application/json; charset=utf-8');
  respHeaders.set('X-Content-Type-Options', 'nosniff');
  return new Response(upstream.body, {
    status: upstream.status,
    headers: respHeaders,
  });
}

interface GroqProxyBody {
  model?: string;
  messages?: unknown;
  temperature?: number;
}

async function handleGroqProxy(
  request: Request,
  env: Env,
  user: VerifiedFirebaseUser,
  corsHeaders: Headers
): Promise<Response> {
  if (!env.GROQ_API_KEY) {
    return jsonResponse({ error: 'Groq server key is not configured.' }, 503, corsHeaders);
  }

  const limited = enforceRateLimit('ai', user.uid, 60, 60_000, corsHeaders);
  if (limited) return limited;

  const body = await readBoundedJson<GroqProxyBody>(request, 1_500_000);
  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    return jsonResponse({ error: 'Missing Groq "messages" array.' }, 400, corsHeaders);
  }

  const model =
    typeof body.model === 'string' && ALLOWED_GROQ_MODELS.has(body.model)
      ? body.model
      : 'openai/gpt-oss-20b';

  const upstream = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${env.GROQ_API_KEY.trim()}`,
    },
    body: JSON.stringify({
      model,
      messages: body.messages,
      temperature: typeof body.temperature === 'number' ? body.temperature : 0.4,
    }),
  });

  const respHeaders = new Headers(corsHeaders);
  respHeaders.set('Content-Type', upstream.headers.get('Content-Type') || 'application/json; charset=utf-8');
  respHeaders.set('X-Content-Type-Options', 'nosniff');
  return new Response(upstream.body, {
    status: upstream.status,
    headers: respHeaders,
  });
}

/* ===========================
   3. REALTIME TURN RELAY
   =========================== */

interface TurnRequestBody {
  ttl?: number;
}

async function handleTurnCredentials(
  request: Request,
  env: Env,
  user: VerifiedFirebaseUser,
  corsHeaders: Headers
): Promise<Response> {
  if (!env.TURN_KEY_ID || !env.TURN_API_TOKEN) {
    return jsonResponse({ error: 'Cloudflare Realtime TURN is not configured.' }, 503, corsHeaders);
  }

  const limited = enforceRateLimit('turn', user.uid, 20, 60_000, corsHeaders);
  if (limited) return limited;

  let ttl = 14_400; // 4 hours default
  try {
    const raw = await request.text();
    if (raw.trim()) {
      const parsed = JSON.parse(raw) as TurnRequestBody;
      if (typeof parsed.ttl === 'number' && Number.isFinite(parsed.ttl)) {
        ttl = Math.max(600, Math.min(86_400, Math.round(parsed.ttl)));
      }
    }
  } catch {
    // Use safe default TTL
  }

  const upstream = await fetch(
    `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(env.TURN_KEY_ID.trim())}/credentials/generate-ice-servers`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.TURN_API_TOKEN.trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        ttl,
        customIdentifier: user.uid,
      }),
    }
  );

  if (!upstream.ok) {
    return jsonResponse(
      { error: `Unable to generate TURN credentials (upstream HTTP ${upstream.status}).` },
      502,
      corsHeaders
    );
  }

  const data = (await upstream.json()) as { iceServers?: unknown };
  return jsonResponse(
    {
      iceServers: data.iceServers ?? [],
      ttl,
      provider: 'cloudflare-realtime-turn',
    },
    200,
    corsHeaders,
    { 'Cache-Control': 'no-store' }
  );
}

/* ===========================
   MAIN WORKER ENTRYPOINT
   =========================== */

export default {
  async fetch(request: Request, env: Env, _ctx: WorkerExecutionContext): Promise<Response> {
    const startedAt = Date.now();
    const requestId = crypto.randomUUID().slice(0, 8);
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method.toUpperCase();
    const isPublicFileRead =
      (method === 'GET' || method === 'HEAD') && path.startsWith('/api/files/');
    const corsHeaders = buildCorsHeaders(request, env, isPublicFileRead || path === '/health');

    if (method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    let response: Response;
    let uidForLog: string | null = null;

    try {
      if (path === '/health' && (method === 'GET' || method === 'HEAD')) {
        response = jsonResponse(
          {
            ok: true,
            service: 'akademiai-api',
            timestamp: new Date().toISOString(),
            capabilities: {
              r2: Boolean(env.FILES_BUCKET),
              aiGemini: Boolean(env.GEMINI_API_KEY),
              aiOpenRouter: Boolean(env.OPENROUTER_API_KEY),
              aiGroq: Boolean(env.GROQ_API_KEY),
              turn: Boolean(env.TURN_KEY_ID && env.TURN_API_TOKEN),
            },
          },
          200,
          corsHeaders,
          { 'Cache-Control': 'no-store' }
        );
      } else if (isPublicFileRead) {
        const keyPath = path.slice('/api/files/'.length);
        response = await handleFileRead(request, env, keyPath, url);
      } else if (path === '/api/files/upload' && method === 'POST') {
        const user = await requireUser(request, env);
        uidForLog = user.uid;
        response = await handleFileUpload(request, env, user, corsHeaders, url);
      } else if (path.startsWith('/api/files/') && method === 'DELETE') {
        const user = await requireUser(request, env);
        uidForLog = user.uid;
        const keyPath = path.slice('/api/files/'.length);
        response = await handleFileDelete(env, user, keyPath, corsHeaders);
      } else if (path === '/api/ai/gemini' && method === 'POST') {
        const user = await requireUser(request, env);
        uidForLog = user.uid;
        response = await handleGeminiProxy(request, env, user, corsHeaders);
      } else if (path === '/api/ai/openrouter' && method === 'POST') {
        const user = await requireUser(request, env);
        uidForLog = user.uid;
        response = await handleOpenRouterProxy(request, env, user, corsHeaders);
      } else if (path === '/api/ai/groq' && method === 'POST') {
        const user = await requireUser(request, env);
        uidForLog = user.uid;
        response = await handleGroqProxy(request, env, user, corsHeaders);
      } else if (path === '/api/turn/credentials' && method === 'POST') {
        const user = await requireUser(request, env);
        uidForLog = user.uid;
        response = await handleTurnCredentials(request, env, user, corsHeaders);
      } else {
        response = jsonResponse({ error: 'Not found' }, 404, corsHeaders);
      }
    } catch (err) {
      if (err instanceof AuthError) {
        response = jsonResponse({ error: err.message }, err.status, corsHeaders);
      } else {
        const msg = err instanceof Error ? err.message : 'Internal server error';
        console.error(
          JSON.stringify({
            level: 'error',
            requestId,
            method,
            path,
            message: msg.slice(0, 200),
          })
        );
        response = jsonResponse({ error: 'Internal edge server error.' }, 500, corsHeaders);
      }
    }

    console.log(
      JSON.stringify({
        level: 'info',
        requestId,
        method,
        path: path.startsWith('/api/files/') && method === 'GET' ? '/api/files/:key' : path,
        status: response.status,
        durationMs: Date.now() - startedAt,
        authed: Boolean(uidForLog),
      })
    );

    return response;
  },
};
