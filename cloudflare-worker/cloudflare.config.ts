/**
 * Cloudflare Workers configuration for akademiai-api
 * Provides:
 *  1) Cloud Student File Storage (Cloudflare KV active now + automatic R2 upgrade when bound)
 *  2) Server-enforced User Plan Tiers (Free / Scholar Plus / Campus Pro) & Storage Quotas
 *  3) Authenticated AI Proxy (Gemini, OpenRouter, Groq keys stored as encrypted Worker secrets)
 *  4) Cloudflare Realtime TURN Relay credential issuer for Rooms WebRTC calls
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
    ADMIN_EMAILS: 'j40610024@gmail.com,kay176288@gmail.com,mirsulton.2004@gmail.com',
  },
  kv_namespaces: [
    {
      binding: 'FILES_KV',
      id: 'a808fa0ac1394eba94f36128206bf149',
    },
  ],
};
