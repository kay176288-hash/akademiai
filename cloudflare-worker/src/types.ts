export interface R2HTTPMetadata {
  contentType?: string;
  contentLanguage?: string;
  contentDisposition?: string;
  contentEncoding?: string;
  cacheControl?: string;
  cacheExpiry?: Date;
}

export interface R2Range {
  offset?: number;
  length?: number;
  suffix?: number;
}

export interface R2Object {
  key: string;
  version: string;
  size: number;
  etag: string;
  httpEtag: string;
  uploaded: Date;
  httpMetadata?: R2HTTPMetadata;
  customMetadata?: Record<string, string>;
  range?: R2Range;
  writeHttpMetadata(headers: Headers): void;
}

export interface R2ObjectBody extends R2Object {
  body: ReadableStream<Uint8Array>;
  bodyUsed: boolean;
  arrayBuffer(): Promise<ArrayBuffer>;
  text(): Promise<string>;
}

export interface R2PutOptions {
  httpMetadata?: R2HTTPMetadata | Headers;
  customMetadata?: Record<string, string>;
}

export interface R2GetOptions {
  onlyIf?: Headers;
  range?: Headers | R2Range;
}

export interface R2BucketBinding {
  head(key: string): Promise<R2Object | null>;
  get(key: string, options?: R2GetOptions): Promise<R2ObjectBody | R2Object | null>;
  put(
    key: string,
    value: ReadableStream<Uint8Array> | ArrayBuffer | ArrayBufferView | string | Blob | null,
    options?: R2PutOptions
  ): Promise<R2Object | null>;
  delete(keys: string | string[]): Promise<void>;
}

export interface KVListKey<Metadata = Record<string, unknown>> {
  name: string;
  expiration?: number;
  metadata?: Metadata;
}

export interface KVListResult<Metadata = Record<string, unknown>> {
  keys: KVListKey<Metadata>[];
  list_complete: boolean;
  cursor?: string;
}

export interface KVNamespaceBinding {
  get(key: string, options?: { type?: 'text' }): Promise<string | null>;
  get<T = unknown>(key: string, options: { type: 'json' }): Promise<T | null>;
  get(key: string, options: { type: 'arrayBuffer' }): Promise<ArrayBuffer | null>;
  get(key: string, options: { type: 'stream' }): Promise<ReadableStream<Uint8Array> | null>;
  getWithMetadata<Metadata = Record<string, unknown>>(
    key: string,
    options: { type: 'stream' }
  ): Promise<{ value: ReadableStream<Uint8Array> | null; metadata: Metadata | null }>;
  getWithMetadata<Metadata = Record<string, unknown>>(
    key: string,
    options?: { type?: 'text' }
  ): Promise<{ value: string | null; metadata: Metadata | null }>;
  put(
    key: string,
    value: string | ArrayBuffer | ArrayBufferView | ReadableStream<Uint8Array>,
    options?: { expirationTtl?: number; metadata?: Record<string, unknown> }
  ): Promise<void>;
  delete(key: string): Promise<void>;
  list<Metadata = Record<string, unknown>>(options?: {
    prefix?: string;
    limit?: number;
    cursor?: string;
  }): Promise<KVListResult<Metadata>>;
}

export interface WorkerExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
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

export interface UserFileRecord {
  key: string;
  url: string;
  originalName: string;
  contentType: string;
  size: number;
  folder: string;
  uploadedAt: string;
  backend: 'r2' | 'kv';
}

export interface UserQuotaDoc {
  usedBytes: number;
  fileCount: number;
  files: UserFileRecord[];
  updatedAt: string;
}

export interface UserPlanDoc {
  plan: PlanId;
  email?: string | null;
  updatedAt: string;
  updatedBy: string;
  note?: string;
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

export interface KVBlobMetadata {
  ownerUid: string;
  originalName: string;
  contentType: string;
  size: number;
  folder: string;
  uploadedAt: string;
  etag: string;
}

export interface Env {
  /** Optional R2 object storage bucket (used automatically when enabled on the account) */
  FILES_BUCKET?: R2BucketBinding;
  /** Cloudflare Workers KV namespace for student files, tier plans, and storage quotas */
  FILES_KV?: KVNamespaceBinding;
  /** Firebase project ID (e.g., "axiom-campus") for verifying ID tokens */
  FIREBASE_PROJECT_ID?: string;
  /** Comma-separated owner emails authorized to approve plan upgrades */
  ADMIN_EMAILS?: string;
  /** Comma-separated extra CORS origins */
  ALLOWED_ORIGINS?: string;
  /** Encrypted secret: Google AI Studio Gemini API key */
  GEMINI_API_KEY?: string;
  /** Encrypted secret: OpenRouter API key */
  OPENROUTER_API_KEY?: string;
  /** Encrypted secret: Groq API key */
  GROQ_API_KEY?: string;
  /** Encrypted secret: Cloudflare Realtime TURN Key ID */
  TURN_KEY_ID?: string;
  /** Encrypted secret: Cloudflare Realtime TURN Key API Token */
  TURN_API_TOKEN?: string;
}

export interface VerifiedFirebaseUser {
  uid: string;
  email: string | null;
  emailVerified: boolean;
}
