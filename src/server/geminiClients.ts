import { GoogleGenAI } from '@google/genai';

const USER_AGENT_HEADER = { 'User-Agent': 'aistudio-build' };

export function hasGeminiKey(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
}

// Primary v1 Gemini SDK client for text, multimodal chat, grounding, embeddings, docs, Lyria, Omni video, Deep Research
export const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || '',
  httpOptions: {
    headers: USER_AGENT_HEADER,
  },
});

// Dedicated v1beta Gemini SDK client required for speechConfig / multiSpeakerVoiceConfig TTS models
export const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || '',
  apiVersion: 'v1beta',
  httpOptions: {
    headers: USER_AGENT_HEADER,
  },
});

// Dedicated v1beta Gemini SDK client required for Nano Banana 3 layered SVG, transparent PNG, upscale, mask edits
export const imageBetaAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || '',
  httpOptions: {
    apiVersion: 'v1beta',
    timeout: 300_000,
    headers: USER_AGENT_HEADER,
  },
});

// Dedicated v1beta Gemini SDK client required for Gemini Decisions API (gemini-decision-1)
export const decisionsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || '',
  apiVersion: 'v1beta',
  httpOptions: {
    headers: USER_AGENT_HEADER,
  },
});

// Dedicated v1beta Gemini SDK client required for Live API (BidiGenerateContent: live voice, live translate, live transcribe)
export const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || '',
  apiVersion: 'v1beta',
  httpOptions: {
    headers: USER_AGENT_HEADER,
  },
});

// Dedicated v1beta Gemini SDK client required for Genie 4 Live Interactions ephemeral token minting
export const genieAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || '',
  apiVersion: 'v1beta',
  httpOptions: {
    headers: USER_AGENT_HEADER,
  },
});

export interface GeminiErrorResult {
  status: number;
  message: string;
}

export function formatGeminiError(error: unknown, operation: string): GeminiErrorResult {
  if (!hasGeminiKey()) {
    return {
      status: 503,
      message: `${operation} requires GEMINI_API_KEY. Configure it in Settings > Secrets and restart the server.`,
    };
  }

  const raw = error instanceof Error ? error.message : String(error);
  const lower = raw.toLowerCase();

  if (
    lower.includes('api_key') ||
    lower.includes('api key') ||
    lower.includes('unauthenticated') ||
    lower.includes('permission denied') ||
    lower.includes('401') ||
    lower.includes('403')
  ) {
    return {
      status: 503,
      message: `${operation} was rejected due to an invalid or unauthorized GEMINI_API_KEY. Verify your key in Settings > Secrets.`,
    };
  }

  if (
    lower.includes('billing') ||
    lower.includes('paid') ||
    lower.includes('freetier') ||
    lower.includes('free tier')
  ) {
    return {
      status: 402,
      message: `${operation} requires a billing-enabled paid Gemini API key in Settings > Secrets.`,
    };
  }

  if (lower.includes('429') || lower.includes('quota') || lower.includes('resource_exhausted')) {
    return {
      status: 429,
      message: `${operation} hit the Gemini API rate or quota limit (or requires a paid API key for this model).`,
    };
  }

  if (lower.includes('400') || lower.includes('invalid_argument') || lower.includes('safety')) {
    const sanitized = raw.replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED]').slice(0, 260);
    return {
      status: 400,
      message: `${operation} rejected input: ${sanitized}`,
    };
  }

  // Strip any accidental key-like tokens before returning to client
  const sanitized = raw.replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED]').slice(0, 260);
  return {
    status: 502,
    message: `${operation} failed upstream: ${sanitized || 'Unknown Gemini API error.'}`,
  };
}
