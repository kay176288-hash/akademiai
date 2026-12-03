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

export interface WorkerExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

export interface Env {
  /** R2 object storage bucket for student PDFs, images, and attachments */
  FILES_BUCKET?: R2BucketBinding;
  /** Firebase project ID (e.g., "axiom-campus") for verifying ID tokens */
  FIREBASE_PROJECT_ID?: string;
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
