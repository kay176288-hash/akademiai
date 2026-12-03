import type {
  AIExecutionMeta,
  AIProviderId,
  AISettings,
  ChatMessage,
  ProviderDiagnosticResult,
} from '../types';
import { edgeAuthFetch, isEdgeApiConfigured } from './edgeApi';

/**
 * Exact verified AI routing rules:
 * - Default (Production): Authenticated Cloudflare Edge AI Proxy (`akademiai-api`) holds all
 *   provider API keys as encrypted Cloudflare Worker Secrets — zero API keys ship in browser JS.
 * - Optional Override: If a user explicitly supplies their own personal API key, calls route
 *   directly to the provider endpoint.
 * - Primary (Gemini): gemini-3.5-flash -> gemini-3.5-flash-lite auto-fallback.
 * - Secondary Failover (OpenRouter): models ["nvidia/nemotron-3.5-lightning:free", "openrouter/free"], 12s timeout.
 * - Groq: disabled by default, 3000ms AbortController timeout + 30-min circuit breaker.
 */
export const AI_ENDPOINTS = {
  GEMINI_BASE: 'https://generativelanguage.googleapis.com/v1beta',
  OPENROUTER_CHAT: 'https://openrouter.ai/api/v1/chat/completions',
  GROQ_CHAT: 'https://api.groq.com/openai/v1/chat/completions',
} as const;

function shouldUseEdgeProxy(customApiKey: string): boolean {
  return isEdgeApiConfigured() && !customApiKey.trim();
}

function hasProviderAccess(customApiKey: string): boolean {
  return Boolean(customApiKey.trim() || isEdgeApiConfigured());
}

export const AI_MODELS = {
  gemini: {
    reasoning: 'gemini-3.5-flash',
    fast: 'gemini-3.5-flash-lite',
    vision: 'gemini-3.5-flash',
    audio: 'gemini-3.5-flash-lite',
    imageGen: 'gemini-3.1-flash-image',
  },
  openrouter: {
    fallbackArray: ['nvidia/nemotron-3.5-lightning:free', 'openrouter/free'],
  },
  groq: {
    reasoning: 'openai/gpt-oss-120b',
    fast: 'openai/gpt-oss-20b',
    speechToText: 'whisper-large-v3-turbo',
  },
} as const;

const TIMEOUTS = {
  gemini: 22000,
  openrouter: 12000,
  groq: 3000,
} as const;

const GROQ_COOLDOWN_MS = 30 * 60 * 1000;

type CircuitTripCallback = (untilEpochMs: number) => void;

export interface AIResult<T> {
  data: T;
  meta: AIExecutionMeta;
}

async function fetchWithTimeout(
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

interface GeminiPart {
  text?: string;
  inlineData?: { mimeType: string; data: string };
}

interface GeminiResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
        inlineData?: { mimeType?: string; data?: string };
      }>;
    };
  }>;
}

async function callGeminiModel(
  apiKey: string,
  model: string,
  parts: GeminiPart[],
  options?: {
    systemInstruction?: string;
    jsonMode?: boolean;
    temperature?: number;
    responseModalities?: string[];
    timeoutMs?: number;
  }
): Promise<{ text: string; inlineImage?: { mimeType: string; data: string } }> {
  const url = `${AI_ENDPOINTS.GEMINI_BASE}/models/${model}:generateContent`;
  const generationConfig: Record<string, unknown> = {
    temperature: options?.temperature ?? 0.4,
  };
  if (options?.jsonMode) generationConfig.responseMimeType = 'application/json';
  if (options?.responseModalities) {
    generationConfig.responseModalities = options.responseModalities;
  }

  const body: Record<string, unknown> = {
    contents: [{ role: 'user', parts }],
    generationConfig,
  };
  if (options?.systemInstruction) {
    body.systemInstruction = { parts: [{ text: options.systemInstruction }] };
  }

  const timeoutMs = options?.timeoutMs ?? TIMEOUTS.gemini;
  const res = shouldUseEdgeProxy(apiKey)
    ? await edgeAuthFetch(
        '/api/ai/gemini',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model, ...body }),
        },
        timeoutMs
      )
    : await fetchWithTimeout(
        url,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey.trim(),
          },
          body: JSON.stringify(body),
        },
        timeoutMs
      );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    if (res.status === 429 && errText.includes('AI_DAILY_QUOTA_EXCEEDED')) {
      let friendly = 'Daily AI limit reached on your current plan. Upgrade for more daily AI calls.';
      try {
        const parsed = JSON.parse(errText) as { error?: string };
        if (parsed.error) friendly = parsed.error;
      } catch {
        // use default
      }
      const quotaErr = new Error(friendly) as Error & { httpStatus?: number; code?: string };
      quotaErr.httpStatus = 429;
      quotaErr.code = 'AI_DAILY_QUOTA_EXCEEDED';
      throw quotaErr;
    }
    const err = new Error(`Gemini ${model} HTTP ${res.status}: ${errText.slice(0, 160)}`) as Error & {
      httpStatus?: number;
    };
    err.httpStatus = res.status;
    throw err;
  }

  const json = (await res.json()) as GeminiResponse;
  const respParts = json.candidates?.[0]?.content?.parts ?? [];
  const text = respParts
    .map((p) => p.text ?? '')
    .join('\n')
    .trim();
  const imgPart = respParts.find((p) => p.inlineData?.data);

  return {
    text,
    inlineImage: imgPart?.inlineData?.data
      ? { mimeType: imgPart.inlineData.mimeType || 'image/png', data: imgPart.inlineData.data }
      : undefined,
  };
}

async function callOpenRouter(
  apiKey: string,
  prompt: string,
  systemInstruction?: string
): Promise<{ text: string; modelUsed: string }> {
  const messages: Array<{ role: string; content: string }> = [];
  if (systemInstruction) messages.push({ role: 'system', content: systemInstruction });
  messages.push({ role: 'user', content: prompt });

  const openRouterPayload = {
    models: [...AI_MODELS.openrouter.fallbackArray],
    messages,
    temperature: 0.4,
  };

  const res = shouldUseEdgeProxy(apiKey)
    ? await edgeAuthFetch(
        '/api/ai/openrouter',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(openRouterPayload),
        },
        TIMEOUTS.openrouter
      )
    : await fetchWithTimeout(
        AI_ENDPOINTS.OPENROUTER_CHAT,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey.trim()}`,
            'HTTP-Referer': typeof window !== 'undefined' ? window.location.origin : 'https://akademiai-app.web.app',
            'X-Title': 'akademiai',
          },
          body: JSON.stringify(openRouterPayload),
        },
        TIMEOUTS.openrouter
      );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`OpenRouter HTTP ${res.status}: ${errText.slice(0, 160)}`);
  }

  const json = (await res.json()) as {
    model?: string;
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = json.choices?.[0]?.message?.content?.trim() ?? '';
  if (!text) throw new Error('OpenRouter returned empty content');
  return { text, modelUsed: json.model || AI_MODELS.openrouter.fallbackArray[0] };
}

async function callGroq(
  apiKey: string,
  model: string,
  prompt: string,
  systemInstruction?: string,
  onCircuitTrip?: CircuitTripCallback
): Promise<{ text: string; modelUsed: string }> {
  const messages: Array<{ role: string; content: string }> = [];
  if (systemInstruction) messages.push({ role: 'system', content: systemInstruction });
  messages.push({ role: 'user', content: prompt });

  try {
    const groqPayload = { model, messages, temperature: 0.4 };
    const res = shouldUseEdgeProxy(apiKey)
      ? await edgeAuthFetch(
          '/api/ai/groq',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(groqPayload),
          },
          TIMEOUTS.groq
        )
      : await fetchWithTimeout(
          AI_ENDPOINTS.GROQ_CHAT,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${apiKey.trim()}`,
            },
            body: JSON.stringify(groqPayload),
          },
          TIMEOUTS.groq
        );
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Groq HTTP ${res.status}: ${errText.slice(0, 160)}`);
    }
    const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const text = json.choices?.[0]?.message?.content?.trim() ?? '';
    if (!text) throw new Error('Groq returned empty content');
    return { text, modelUsed: model };
  } catch (err) {
    if (onCircuitTrip) onCircuitTrip(Date.now() + GROQ_COOLDOWN_MS);
    throw err;
  }
}

function isGroqAvailable(settings: AISettings): boolean {
  if (!settings.groqEnabled || !hasProviderAccess(settings.groqApiKey)) return false;
  if (settings.groqCircuitBrokenUntil && Date.now() < settings.groqCircuitBrokenUntil) {
    return false;
  }
  return true;
}

export function parseSelfHealingJson<T>(raw: string): T {
  let cleaned = raw.trim();
  cleaned = cleaned.replace(/^```(?:json|JSON)?\s*/i, '').replace(/\s*```\s*$/i, '').trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const firstObj = cleaned.indexOf('{');
    const firstArr = cleaned.indexOf('[');
    let start = -1;
    let end = -1;
    if (firstObj !== -1 && (firstArr === -1 || firstObj < firstArr)) {
      start = firstObj;
      end = cleaned.lastIndexOf('}');
    } else if (firstArr !== -1) {
      start = firstArr;
      end = cleaned.lastIndexOf(']');
    }
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1).replace(/,\s*([}\]])/g, '$1')) as T;
    }
    throw new Error('Malformed JSON output');
  }
}

export async function invokeTextTask(params: {
  profile: 'reasoning' | 'fast' | 'vision' | 'audio';
  settings: AISettings;
  prompt: string;
  systemInstruction: string;
  jsonMode?: boolean;
  mediaPart?: GeminiPart['inlineData'];
  onCircuitTrip?: CircuitTripCallback;
}): Promise<AIResult<string>> {
  const { profile, settings, prompt, systemInstruction, jsonMode, mediaPart, onCircuitTrip } =
    params;
  const started = performance.now();

  // 1. Primary: Google AI Studio (Gemini) via secure Cloudflare Edge AI Proxy
  if (settings.geminiEnabled && hasProviderAccess(settings.geminiApiKey)) {
    const primary =
      profile === 'fast' || profile === 'audio'
        ? AI_MODELS.gemini.fast
        : AI_MODELS.gemini.reasoning;
    const chain =
      primary === AI_MODELS.gemini.reasoning
        ? [AI_MODELS.gemini.reasoning, AI_MODELS.gemini.fast]
        : [AI_MODELS.gemini.fast, AI_MODELS.gemini.reasoning];

    const cleanMediaPart = mediaPart
      ? {
          mimeType: (mediaPart.mimeType || 'application/octet-stream').split(';')[0].trim(),
          data: mediaPart.data,
        }
      : undefined;

    const parts: GeminiPart[] = cleanMediaPart
      ? [{ text: prompt }, { inlineData: cleanMediaPart }]
      : [{ text: prompt }];

    for (let i = 0; i < chain.length; i++) {
      const model = chain[i];
      try {
        const res = await callGeminiModel(settings.geminiApiKey, model, parts, {
          systemInstruction,
          jsonMode,
          timeoutMs: cleanMediaPart ? 45000 : TIMEOUTS.gemini,
        });
        if (res.text) {
          return {
            data: res.text,
            meta: {
              provider: 'gemini',
              model,
              latencyMs: Math.round(performance.now() - started),
              usedFallback: i > 0,
            },
          };
        }
      } catch (err) {
        if ((err as { code?: string })?.code === 'AI_DAILY_QUOTA_EXCEEDED') {
          throw err;
        }
        continue;
      }
    }
  }

  // 2. Optional Groq (text-only, disabled by default)
  if (!mediaPart && isGroqAvailable(settings)) {
    const groqModel = profile === 'fast' ? AI_MODELS.groq.fast : AI_MODELS.groq.reasoning;
    try {
      const res = await callGroq(
        settings.groqApiKey,
        groqModel,
        prompt,
        systemInstruction,
        onCircuitTrip
      );
      return {
        data: res.text,
        meta: {
          provider: 'groq',
          model: res.modelUsed,
          latencyMs: Math.round(performance.now() - started),
          usedFallback: true,
        },
      };
    } catch {
      // Circuit breaker tripped; proceed to OpenRouter
    }
  }

  // 3. Secondary Failover: OpenRouter (text-only)
  if (!mediaPart && settings.openrouterEnabled && hasProviderAccess(settings.openrouterApiKey)) {
    try {
      const res = await callOpenRouter(settings.openrouterApiKey, prompt, systemInstruction);
      return {
        data: res.text,
        meta: {
          provider: 'openrouter',
          model: res.modelUsed,
          latencyMs: Math.round(performance.now() - started),
          usedFallback: true,
        },
      };
    } catch {
      // Fall through to error message
    }
  }

  throw new Error(
    'AI assistant is temporarily unreachable. Please check your internet connection and try again.'
  );
}

/**
 * High-capacity structured JSON invocation for the Agentic Workspace Co-Pilot.
 * Uses gemini-3.5-flash (45s timeout for dense Vision screenshots like full weekly timetables),
 * auto-falls back to gemini-3.5-flash-lite, then OpenRouter for text-only tasks.
 */
export async function invokeCopilotStructured(params: {
  settings: AISettings;
  prompt: string;
  systemInstruction: string;
  mediaPart?: { mimeType: string; data: string };
  preferReasoning?: boolean;
  onCircuitTrip?: CircuitTripCallback;
}): Promise<AIResult<string>> {
  const { settings, prompt, systemInstruction, mediaPart, onCircuitTrip } = params;
  const started = performance.now();
  const cleanMediaPart = mediaPart
    ? {
        mimeType: (mediaPart.mimeType || 'application/octet-stream').split(';')[0].trim(),
        data: mediaPart.data,
      }
    : undefined;
  const isHeavyMedia = Boolean(
    cleanMediaPart?.mimeType?.startsWith('image/') ||
      cleanMediaPart?.mimeType === 'application/pdf' ||
      cleanMediaPart?.mimeType?.startsWith('audio/')
  );

  if (settings.geminiEnabled && hasProviderAccess(settings.geminiApiKey)) {
    // Always prioritize the full reasoning model first so Voice commands, PDFs, screenshots,
    // and multi-step workspace actions execute accurately (never degrade voice to flash-lite first).
    const chain = [AI_MODELS.gemini.reasoning, AI_MODELS.gemini.fast];

    const parts: GeminiPart[] = cleanMediaPart
      ? [{ text: prompt }, { inlineData: cleanMediaPart }]
      : [{ text: prompt }];

    for (let i = 0; i < chain.length; i++) {
      const model = chain[i];
      try {
        const res = await callGeminiModel(settings.geminiApiKey, model, parts, {
          systemInstruction,
          jsonMode: true,
          temperature: 0.2,
          timeoutMs: isHeavyMedia ? 45000 : 30000,
        });
        if (res.text) {
          return {
            data: res.text,
            meta: {
              provider: 'gemini',
              model,
              latencyMs: Math.round(performance.now() - started),
              usedFallback: i > 0,
            },
          };
        }
      } catch (err) {
        if ((err as { code?: string })?.code === 'AI_DAILY_QUOTA_EXCEEDED') {
          throw err;
        }
        continue;
      }
    }
  }

  if (!mediaPart && isGroqAvailable(settings)) {
    try {
      const res = await callGroq(
        settings.groqApiKey,
        AI_MODELS.groq.reasoning,
        prompt,
        systemInstruction,
        onCircuitTrip
      );
      return {
        data: res.text,
        meta: {
          provider: 'groq',
          model: res.modelUsed,
          latencyMs: Math.round(performance.now() - started),
          usedFallback: true,
        },
      };
    } catch {
      // fall through
    }
  }

  if (!mediaPart && settings.openrouterEnabled && hasProviderAccess(settings.openrouterApiKey)) {
    try {
      const res = await callOpenRouter(settings.openrouterApiKey, prompt, systemInstruction);
      return {
        data: res.text,
        meta: {
          provider: 'openrouter',
          model: res.modelUsed,
          latencyMs: Math.round(performance.now() - started),
          usedFallback: true,
        },
      };
    } catch {
      // fall through
    }
  }

  throw new Error(
    'Co-Pilot could not connect right now. Please check your internet connection and try again.'
  );
}

/* ---------------- Live Provider Ping Diagnostics ---------------- */

export async function pingProvider(
  provider: AIProviderId,
  settings: AISettings,
  options?: { forceGroq?: boolean; onCircuitTrip?: CircuitTripCallback }
): Promise<ProviderDiagnosticResult> {
  const checkedAt = new Date().toISOString();

  if (provider === 'gemini') {
    if (!settings.geminiEnabled) {
      return {
        provider: 'gemini',
        label: 'Google AI Studio (Primary)',
        model: AI_MODELS.gemini.reasoning,
        status: 'disabled',
        latencyMs: null,
        message: 'Disabled in Settings.',
        checkedAt,
      };
    }
    if (!hasProviderAccess(settings.geminiApiKey)) {
      return {
        provider: 'gemini',
        label: 'Google AI Studio (Primary)',
        model: AI_MODELS.gemini.reasoning,
        status: 'offline',
        latencyMs: null,
        message: 'AI Edge Proxy and Gemini key are unconfigured.',
        checkedAt,
      };
    }
    const start = performance.now();
    try {
      await callGeminiModel(settings.geminiApiKey, AI_MODELS.gemini.reasoning, [{ text: 'OK' }], {
        temperature: 0,
      });
      return {
        provider: 'gemini',
        label: 'Google AI Studio (Primary)',
        model: AI_MODELS.gemini.reasoning,
        status: 'online',
        latencyMs: Math.round(performance.now() - start),
        message: shouldUseEdgeProxy(settings.geminiApiKey)
          ? 'Verified live via Cloudflare Edge AI Proxy'
          : 'Verified live via generativelanguage.googleapis.com/v1beta',
        checkedAt,
      };
    } catch (primaryErr) {
      const startLite = performance.now();
      try {
        await callGeminiModel(settings.geminiApiKey, AI_MODELS.gemini.fast, [{ text: 'OK' }], {
          temperature: 0,
        });
        return {
          provider: 'gemini',
          label: 'Google AI Studio (Primary)',
          model: AI_MODELS.gemini.fast,
          status: 'degraded',
          latencyMs: Math.round(performance.now() - startLite),
          message: `Auto-fallback active (${AI_MODELS.gemini.fast})`,
          checkedAt,
        };
      } catch {
        return {
          provider: 'gemini',
          label: 'Google AI Studio (Primary)',
          model: AI_MODELS.gemini.reasoning,
          status: 'offline',
          latencyMs: Math.round(performance.now() - start),
          message: primaryErr instanceof Error ? primaryErr.message.slice(0, 110) : 'Unreachable',
          checkedAt,
        };
      }
    }
  }

  if (provider === 'openrouter') {
    if (!settings.openrouterEnabled) {
      return {
        provider: 'openrouter',
        label: 'OpenRouter (Secondary Failover)',
        model: AI_MODELS.openrouter.fallbackArray[0],
        status: 'disabled',
        latencyMs: null,
        message: 'Disabled in Settings.',
        checkedAt,
      };
    }
    const start = performance.now();
    try {
      const res = await callOpenRouter(settings.openrouterApiKey, 'Reply with OK');
      return {
        provider: 'openrouter',
        label: 'OpenRouter (Secondary Failover)',
        model: res.modelUsed,
        status: 'online',
        latencyMs: Math.round(performance.now() - start),
        message: 'Failover ready (12s timeout).',
        checkedAt,
      };
    } catch (err) {
      return {
        provider: 'openrouter',
        label: 'OpenRouter (Secondary Failover)',
        model: AI_MODELS.openrouter.fallbackArray[0],
        status: 'offline',
        latencyMs: Math.round(performance.now() - start),
        message: err instanceof Error ? err.message.slice(0, 110) : 'Failover unreachable',
        checkedAt,
      };
    }
  }

  // Groq
  if (!settings.groqEnabled && !options?.forceGroq) {
    return {
      provider: 'groq',
      label: 'Groq (Optional Turbo)',
      model: AI_MODELS.groq.fast,
      status: 'disabled',
      latencyMs: null,
      message: 'Disabled by default (3000ms cap + 30m circuit breaker).',
      checkedAt,
    };
  }
  if (
    settings.groqCircuitBrokenUntil &&
    Date.now() < settings.groqCircuitBrokenUntil &&
    !options?.forceGroq
  ) {
    const mins = Math.ceil((settings.groqCircuitBrokenUntil - Date.now()) / 60000);
    return {
      provider: 'groq',
      label: 'Groq (Optional Turbo)',
      model: AI_MODELS.groq.fast,
      status: 'circuit_open',
      latencyMs: null,
      message: `Circuit breaker open (${mins}m remaining).`,
      checkedAt,
    };
  }

  const start = performance.now();
  try {
    await callGroq(
      settings.groqApiKey,
      AI_MODELS.groq.fast,
      'Reply with OK',
      undefined,
      options?.onCircuitTrip
    );
    return {
      provider: 'groq',
      label: 'Groq (Optional Turbo)',
      model: AI_MODELS.groq.fast,
      status: 'online',
      latencyMs: Math.round(performance.now() - start),
      message: 'Turbo online (<3s).',
      checkedAt,
    };
  } catch (err) {
    return {
      provider: 'groq',
      label: 'Groq (Optional Turbo)',
      model: AI_MODELS.groq.fast,
      status: 'circuit_open',
      latencyMs: Math.round(performance.now() - start),
      message: `Timed out / unreachable (3000ms cap) — 30m circuit breaker tripped. ${
        err instanceof Error ? err.message.slice(0, 50) : ''
      }`,
      checkedAt,
    };
  }
}

export async function pingAllProviders(
  settings: AISettings,
  onCircuitTrip?: CircuitTripCallback
): Promise<ProviderDiagnosticResult[]> {
  return Promise.all([
    pingProvider('gemini', settings, { onCircuitTrip }),
    pingProvider('openrouter', settings, { onCircuitTrip }),
    pingProvider('groq', settings, { onCircuitTrip }),
  ]);
}

/* ---------------- Campus AI Workflows ---------------- */

export async function explainWithAI(params: {
  question: string;
  contextTitle?: string;
  contextText?: string;
  imageBase64?: string;
  imageMimeType?: string;
  audioBase64?: string;
  audioMimeType?: string;
  settings: AISettings;
  onCircuitTrip?: CircuitTripCallback;
}): Promise<AIResult<string>> {
  const {
    question,
    contextTitle,
    contextText,
    imageBase64,
    imageMimeType,
    audioBase64,
    audioMimeType,
    settings,
    onCircuitTrip,
  } = params;

  const isVision = Boolean(imageBase64);
  const isAudio = Boolean(audioBase64);

  const composedPrompt = [
    contextTitle ? `Context Source: ${contextTitle}` : '',
    contextText ? `Relevant Excerpt:\n"""\n${contextText.slice(0, 4500)}\n"""` : '',
    isAudio
      ? `The student asked a VOICE QUESTION in the attached audio clip.${question ? ` Extra note: ${question}` : ''} First briefly restate what they asked in one line, then give a crisp, clear Markdown explanation.`
      : `Student Question: ${question || 'Analyze the attached screenshot step by step and clarify any errors or key concepts.'}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  return invokeTextTask({
    profile: isVision ? 'vision' : isAudio ? 'audio' : 'fast',
    settings,
    prompt: composedPrompt,
    systemInstruction:
      'You are akademiai AI Study Co-Pilot. Give sharp, structured, college-level Markdown explanations with clear headings, bullet points, formulas/code where helpful, and zero fluff.',
    mediaPart: imageBase64
      ? { mimeType: imageMimeType || 'image/png', data: imageBase64 }
      : audioBase64
        ? { mimeType: audioMimeType || 'audio/webm', data: audioBase64 }
        : undefined,
    onCircuitTrip,
  });
}

export async function generateConceptDiagram(
  topic: string,
  settings: AISettings
): Promise<AIResult<{ kind: 'image' | 'svg'; data: string; caption: string }>> {
  const started = performance.now();

  if (settings.geminiEnabled && hasProviderAccess(settings.geminiApiKey)) {
    try {
      const imgRes = await callGeminiModel(
        settings.geminiApiKey,
        AI_MODELS.gemini.imageGen,
        [
          {
            text: `Create a clean, minimalist Swiss-editorial educational diagram illustrating: "${topic}". Crisp white background, sharp dark ink lines, cobalt blue (#2563EB) and emerald (#059669) accents, legible labels, flat vector style.`,
          },
        ],
        { responseModalities: ['IMAGE', 'TEXT'], temperature: 0.3 }
      );
      if (imgRes.inlineImage?.data) {
        return {
          data: {
            kind: 'image',
            data: `data:${imgRes.inlineImage.mimeType};base64,${imgRes.inlineImage.data}`,
            caption: `Concept diagram for "${topic}"`,
          },
          meta: {
            provider: 'gemini',
            model: AI_MODELS.gemini.imageGen,
            latencyMs: Math.round(performance.now() - started),
            usedFallback: false,
          },
        };
      }
    } catch {
      // Auto-fallback to clean inline SVG via gemini-3.5-flash-lite
    }

    try {
      const svgRes = await callGeminiModel(
        settings.geminiApiKey,
        AI_MODELS.gemini.fast,
        [
          {
            text: `Generate a compact, clean inline <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 680 300"> diagram (3-4 labeled boxes + arrows, under 1800 chars) explaining "${topic}". Style: #F8F8F7 canvas, #FFFFFF cards, #111110 text, #2563EB cobalt accents. Return ONLY valid JSON: { "svg": "<svg ...>...</svg>", "caption": "short caption" }`,
          },
        ],
        { jsonMode: true, temperature: 0.2 }
      );
      const parsed = parseSelfHealingJson<{ svg?: string; caption?: string }>(svgRes.text);
      if (parsed.svg && parsed.svg.includes('<svg')) {
        return {
          data: {
            kind: 'svg',
            data: parsed.svg.replace(/<script[\s\S]*?<\/script>/gi, ''),
            caption: parsed.caption || `Diagram for "${topic}"`,
          },
          meta: {
            provider: 'gemini',
            model: AI_MODELS.gemini.fast,
            latencyMs: Math.round(performance.now() - started),
            usedFallback: true,
          },
        };
      }
    } catch {
      // Fall through
    }
  }

  throw new Error('Could not generate a visual diagram right now. Please try again in a moment.');
}

export async function polishStudentBlog(
  title: string,
  markdown: string,
  settings: AISettings,
  onCircuitTrip?: CircuitTripCallback
): Promise<AIResult<string>> {
  return invokeTextTask({
    profile: 'reasoning',
    settings,
    prompt: `Polish this student blog draft for clarity, tight structure, and crisp editorial flow while keeping the author's authentic voice and Markdown formatting. Return ONLY the improved Markdown body (no meta preamble).\n\nTitle: ${title}\n\nDraft:\n${markdown}`,
    systemInstruction:
      'You are a thoughtful university editorial mentor. Tighten prose, improve heading scannability, fix grammar, and preserve the student’s personal insights.',
    onCircuitTrip,
  });
}

export async function answerChatAiMention(params: {
  roomName: string;
  recentMessages: ChatMessage[];
  userQuestion: string;
  imageBase64?: string;
  imageMimeType?: string;
  settings: AISettings;
  onCircuitTrip?: CircuitTripCallback;
}): Promise<AIResult<string>> {
  const thread = params.recentMessages
    .slice(-8)
    .map((m) => `${m.isAi ? 'akademiai AI' : m.senderName}: ${m.content || (m.imageUrl ? '[Photo]' : '')}`)
    .join('\n');

  return invokeTextTask({
    profile: params.imageBase64 ? 'vision' : 'fast',
    settings: params.settings,
    prompt: `Study Room: ${params.roomName}\nRecent Conversation:\n${thread}\n\nLatest @ai request: ${params.userQuestion || 'Help explain the attached photo clearly.'}\n\nReply concisely (under 180 words) with high-signal clarity for everyone in the study room.`,
    systemInstruction:
      'You are @ai inside an akademiai student study room. Be accurate, concise, collaborative, and direct.',
    mediaPart: params.imageBase64
      ? { mimeType: params.imageMimeType || 'image/jpeg', data: params.imageBase64 }
      : undefined,
    onCircuitTrip: params.onCircuitTrip,
  });
}
