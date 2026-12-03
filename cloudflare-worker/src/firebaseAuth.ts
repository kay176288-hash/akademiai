import type { VerifiedFirebaseUser } from './types';

const GOOGLE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

interface GoogleJwk extends JsonWebKey {
  kid: string;
  alg?: string;
  kty: string;
  n: string;
  e: string;
}

interface JwksPayload {
  keys?: GoogleJwk[];
}

interface JwtHeader {
  alg?: string;
  kid?: string;
  typ?: string;
}

interface FirebaseJwtPayload {
  aud?: string;
  iss?: string;
  sub?: string;
  exp?: number;
  iat?: number;
  auth_time?: number;
  email?: string;
  email_verified?: boolean;
}

interface CachedKeyEntry {
  keys: Map<string, CryptoKey>;
  expiresAtMs: number;
}

let jwksCache: CachedKeyEntry | null = null;

export class AuthError extends Error {
  readonly status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.name = 'AuthError';
    this.status = status;
  }
}

function base64UrlToUint8Array(input: string): Uint8Array {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + '='.repeat(padLen);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function decodeJsonSegment<T>(segment: string): T {
  const bytes = base64UrlToUint8Array(segment);
  const text = new TextDecoder().decode(bytes);
  return JSON.parse(text) as T;
}

function parseMaxAgeSeconds(cacheControl: string | null): number {
  if (!cacheControl) return 3600;
  const match = cacheControl.match(/max-age=(\d+)/i);
  if (!match) return 3600;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isFinite(parsed) && parsed > 60 ? Math.min(parsed, 21600) : 3600;
}

async function getGoogleSigningKeys(forceRefresh = false): Promise<Map<string, CryptoKey>> {
  const now = Date.now();
  if (!forceRefresh && jwksCache && jwksCache.expiresAtMs > now) {
    return jwksCache.keys;
  }

  const res = await fetch(GOOGLE_JWKS_URL, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new AuthError(`Unable to fetch Firebase public signing keys (HTTP ${res.status})`, 503);
  }

  const maxAgeSec = parseMaxAgeSeconds(res.headers.get('cache-control'));
  const data = (await res.json()) as JwksPayload;
  const map = new Map<string, CryptoKey>();

  for (const jwk of data.keys ?? []) {
    if (!jwk.kid || jwk.kty !== 'RSA') continue;
    const cryptoKey = await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify']
    );
    map.set(jwk.kid, cryptoKey);
  }

  jwksCache = {
    keys: map,
    expiresAtMs: now + maxAgeSec * 1000,
  };
  return map;
}

export async function verifyFirebaseIdToken(
  request: Request,
  projectId: string
): Promise<VerifiedFirebaseUser> {
  const authHeader = request.headers.get('Authorization') ?? '';
  if (!authHeader.startsWith('Bearer ')) {
    throw new AuthError('Missing Bearer authentication token.', 401);
  }

  const token = authHeader.slice(7).trim();
  const segments = token.split('.');
  if (segments.length !== 3) {
    throw new AuthError('Malformed JWT token.', 401);
  }

  const [headerB64, payloadB64, signatureB64] = segments;

  let header: JwtHeader;
  let payload: FirebaseJwtPayload;
  try {
    header = decodeJsonSegment<JwtHeader>(headerB64);
    payload = decodeJsonSegment<FirebaseJwtPayload>(payloadB64);
  } catch {
    throw new AuthError('Invalid JWT encoding.', 401);
  }

  if (header.alg !== 'RS256' || !header.kid) {
    throw new AuthError('Unsupported token algorithm or missing key ID.', 401);
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;

  if (payload.aud !== projectId) {
    throw new AuthError('Token audience mismatch.', 401);
  }
  if (payload.iss !== expectedIssuer) {
    throw new AuthError('Token issuer mismatch.', 401);
  }
  if (!payload.sub || typeof payload.sub !== 'string' || payload.sub.length > 128) {
    throw new AuthError('Invalid token subject.', 401);
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec - 30) {
    throw new AuthError('Authentication token expired.', 401);
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new AuthError('Invalid token issued-at timestamp.', 401);
  }
  if (typeof payload.auth_time === 'number' && payload.auth_time > nowSec + 300) {
    throw new AuthError('Invalid token auth_time.', 401);
  }

  let keys = await getGoogleSigningKeys(false);
  let verifyKey = keys.get(header.kid);
  if (!verifyKey) {
    // Handle key rotation cleanly once
    keys = await getGoogleSigningKeys(true);
    verifyKey = keys.get(header.kid);
  }
  if (!verifyKey) {
    throw new AuthError('Unknown signing key ID.', 401);
  }

  const signingInput = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
  const signatureBytes = base64UrlToUint8Array(signatureB64);
  const valid = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    verifyKey,
    signatureBytes,
    signingInput
  );

  if (!valid) {
    throw new AuthError('Invalid token signature.', 401);
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : null,
    emailVerified: Boolean(payload.email_verified),
  };
}
