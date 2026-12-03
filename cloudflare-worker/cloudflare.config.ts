/**
 * Cloudflare Workers configuration for akademiai-api
 * Provides:
 *  1) R2 Student File Storage (PDFs, images, attachments up to 25 MB, $0 egress)
 *  2) Authenticated AI Proxy (Gemini, OpenRouter, Groq keys stored as encrypted Worker secrets)
 *  3) Cloudflare Realtime TURN Relay credential issuer for Rooms WebRTC calls
 */
export default {
  name: 'akademiai-api',
  main: 'src/index.ts',
  compatibility_date: '2026-03-01',
  observability: {
    enabled: true,
    traces: {
      enabled: true,
    },
  },
  vars: {
    FIREBASE_PROJECT_ID: 'axiom-campus',
  },
  r2_buckets: [
    {
      binding: 'FILES_BUCKET',
      bucket_name: 'akademiai-files',
    },
  ],
};
