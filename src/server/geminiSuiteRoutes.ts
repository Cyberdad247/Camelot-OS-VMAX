import type { Express, Request, Response } from 'express';
import type http from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import {
  Background,
  ImageTask,
  Modality,
  ThinkingLevel,
  type LiveServerMessage,
} from '@google/genai';
import {
  ai,
  decisionsAi,
  formatGeminiError,
  genieAi,
  hasGeminiKey,
  imageBetaAi,
  liveAi,
} from './geminiClients.ts';

export interface ReceiptLogger {
  (input: {
    tenant: string;
    actor: string;
    action: string;
    path: string;
    status: 'SUCCESS' | 'FAILURE';
    durationMs: number;
    summary: string;
    payload?: unknown;
  }): unknown;
}

const ALLOWED_CHAT_MODELS = new Set([
  'gemini-4-hydrogen',
  'gemini-3.5-flash-lite',
  'gemini-4-carbon',
  'gemini-4-neon',
]);

const ALLOWED_ASPECT_RATIOS = new Set([
  '1:1',
  '16:9',
  '9:16',
  '4:3',
  '3:4',
  '3:2',
  '2:3',
  '4:5',
  '5:4',
  '21:9',
]);

function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

function extractDeepResearchSteps(interaction: unknown): {
  status: string;
  reportText: string;
  steps: Array<{
    index: number;
    type: string;
    summary: string;
  }>;
  images: Array<{ mimeType: string; dataUrl: string }>;
} {
  const obj = (interaction ?? {}) as {
    status?: string;
    steps?: Array<{
      type?: string;
      content?: Array<{ type?: string; text?: string; data?: string; mime_type?: string }>;
      query?: string;
      queries?: string[];
      url?: string;
      urls?: string[];
      result?: unknown;
    }>;
  };

  let reportText = '';
  const stepSummaries: Array<{ index: number; type: string; summary: string }> = [];
  const images: Array<{ mimeType: string; dataUrl: string }> = [];

  const steps = Array.isArray(obj.steps) ? obj.steps : [];
  steps.forEach((step, idx) => {
    const type = step.type ?? 'step';
    if (type === 'model_output') {
      for (const item of step.content ?? []) {
        if (item.type === 'text' && item.text) {
          reportText += item.text;
        } else if (item.type === 'image' && item.data) {
          const mime = item.mime_type || 'image/png';
          images.push({ mimeType: mime, dataUrl: `data:${mime};base64,${item.data}` });
        }
      }
      stepSummaries.push({
        index: idx + 1,
        type,
        summary: reportText ? `Synthesized report (${reportText.length.toLocaleString()} chars)` : 'Drafting synthesis',
      });
    } else if (type === 'thought') {
      const thoughtText = (step.content ?? [])
        .filter((c) => c.type === 'text' && c.text)
        .map((c) => c.text)
        .join(' ')
        .trim();
      stepSummaries.push({
        index: idx + 1,
        type: 'thought',
        summary: thoughtText ? thoughtText.slice(0, 260) : 'Reasoning step executed',
      });
    } else if (type.includes('search')) {
      const queries = Array.isArray(step.queries)
        ? step.queries.join(' · ')
        : step.query || 'Web search query';
      stepSummaries.push({
        index: idx + 1,
        type: 'search',
        summary: String(queries).slice(0, 240),
      });
    } else if (type.includes('url')) {
      const urls = Array.isArray(step.urls) ? step.urls.join(', ') : step.url || 'Reading source URL';
      stepSummaries.push({
        index: idx + 1,
        type: 'url_context',
        summary: String(urls).slice(0, 240),
      });
    } else {
      const resultPreview =
        typeof step.result === 'string'
          ? step.result.slice(0, 180)
          : Array.isArray(step.content)
            ? step.content
                .map((c) => c.text || '')
                .join(' ')
                .slice(0, 180)
            : '';
      stepSummaries.push({
        index: idx + 1,
        type,
        summary: resultPreview || `Executed ${type.replace(/_/g, ' ')}`,
      });
    }
  });

  return {
    status: obj.status || 'in_progress',
    reportText,
    steps: stepSummaries,
    images,
  };
}

export function registerGeminiSuiteRoutes(app: Express, appendReceipt: ReceiptLogger) {
  // 1. Capabilities status probe
  app.get('/api/gemini/status', (_req: Request, res: Response) => {
    res.json({
      configured: hasGeminiKey(),
      models: {
        chat: ['gemini-4-hydrogen', 'gemini-3.5-flash-lite', 'gemini-4-carbon', 'gemini-4-neon'],
        image: ['gemini-3.1-flash-lite-image', 'gemini-nano-banana-3'],
        layers: 'gemini-nano-banana-3',
        video: 'gemini-omni-1.2-flash',
        music: ['lyria-3-clip-preview', 'lyria-3-pro-preview'],
        worlds: 'models/genie-4',
        decisions: 'gemini-decision-1',
        embeddings: 'gemini-embedding-2',
        deepResearch: 'deep-research-preview-04-2026',
        liveVoice: 'gemini-4-live',
        liveTranslate: 'gemini-4-live-translate',
        liveTranscribe: 'gemini-3.5-transcribe-live',
        fileTranscribe: 'gemini-3.5-transcribe',
      },
    });
  });

  // 2. Multi-Model Council Chat + Google Search & Google Maps Grounding
  app.post('/api/gemini/chat', async (req: Request, res: Response) => {
    const start = Date.now();
    try {
      const {
        model = 'gemini-4-hydrogen',
        messages = [],
        systemInstruction = '',
        groundingMode = 'none',
        userLocation,
      } = req.body as {
        model?: string;
        messages?: Array<{ role: 'user' | 'model'; text: string }>;
        systemInstruction?: string;
        groundingMode?: 'none' | 'search' | 'maps';
        userLocation?: { latitude: number; longitude: number } | null;
      };

      if (!Array.isArray(messages) || messages.length === 0) {
        res.status(400).json({ error: 'At least one message is required.' });
        return;
      }

      // Google Search and Google Maps grounding use gemini-4-hydrogen (and never mix both)
      const selectedModel =
        groundingMode === 'search' || groundingMode === 'maps'
          ? 'gemini-4-hydrogen'
          : ALLOWED_CHAT_MODELS.has(model)
            ? model
            : 'gemini-4-hydrogen';

      const contents = messages.slice(-20).map((m) => ({
        role: m.role === 'model' ? 'model' : 'user',
        parts: [{ text: String(m.text || '').slice(0, 12000) }],
      }));

      const config: Record<string, unknown> = {};
      if (systemInstruction && systemInstruction.trim()) {
        config.systemInstruction = systemInstruction.trim().slice(0, 3000);
      }

      if (groundingMode === 'search') {
        config.tools = [{ googleSearch: {} }];
      } else if (groundingMode === 'maps') {
        config.tools = [{ googleMaps: {} }];
        if (
          userLocation &&
          typeof userLocation.latitude === 'number' &&
          typeof userLocation.longitude === 'number' &&
          Number.isFinite(userLocation.latitude) &&
          Number.isFinite(userLocation.longitude)
        ) {
          config.toolConfig = {
            retrievalConfig: {
              latLng: {
                latitude: userLocation.latitude,
                longitude: userLocation.longitude,
              },
            },
          };
        }
      }

      const response = await ai.models.generateContent({
        model: selectedModel,
        contents,
        config,
      });

      const text = response.text || '';
      const rawChunks =
        (
          response.candidates?.[0] as {
            groundingMetadata?: {
              groundingChunks?: Array<{
                web?: { uri?: string; title?: string };
                maps?: {
                  uri?: string;
                  title?: string;
                  placeAnswerSources?: {
                    reviewSnippets?: Array<{ uri?: string; title?: string; text?: string }>;
                  };
                };
              }>;
            };
          }
        )?.groundingMetadata?.groundingChunks ?? [];

      const webSources: Array<{ title: string; uri: string }> = [];
      const mapSources: Array<{ title: string; uri: string; snippets: string[] }> = [];
      const seenUris = new Set<string>();

      for (const chunk of rawChunks) {
        if (chunk.web?.uri && !seenUris.has(chunk.web.uri)) {
          seenUris.add(chunk.web.uri);
          webSources.push({
            title: chunk.web.title || chunk.web.uri,
            uri: chunk.web.uri,
          });
        }
        if (chunk.maps?.uri && !seenUris.has(chunk.maps.uri)) {
          seenUris.add(chunk.maps.uri);
          const snippets: string[] = [];
          for (const rev of chunk.maps.placeAnswerSources?.reviewSnippets ?? []) {
            if (rev.text) snippets.push(rev.text);
            if (rev.uri && !seenUris.has(rev.uri)) {
              seenUris.add(rev.uri);
              webSources.push({ title: rev.title || 'Maps Review', uri: rev.uri });
            }
          }
          mapSources.push({
            title: chunk.maps.title || 'Google Maps Place',
            uri: chunk.maps.uri,
            snippets,
          });
        }
      }

      const receipt = appendReceipt({
        tenant: 'camelot-intelligence',
        actor: `Gemini Council (${selectedModel})`,
        action:
          groundingMode === 'search'
            ? 'GEMINI_CHAT_SEARCH_GROUNDED'
            : groundingMode === 'maps'
              ? 'GEMINI_CHAT_MAPS_GROUNDED'
              : 'GEMINI_CHAT_TURN',
        path: '/api/gemini/chat',
        status: 'SUCCESS',
        durationMs: Date.now() - start,
        summary: `${selectedModel} (${groundingMode}) replied with ${text.length} chars and ${webSources.length + mapSources.length} citations.`,
      });

      res.json({
        model: selectedModel,
        groundingMode,
        text,
        webSources,
        mapSources,
        receipt,
      });
    } catch (error) {
      const formatted = formatGeminiError(error, 'Gemini Council Chat');
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 3. Nano Banana 3 Editable SVG Layers + Photo Generation / Editing
  app.post('/api/gemini/layers/svg', async (req: Request, res: Response) => {
    const start = Date.now();
    try {
      const { prompt, aspectRatio = '16:9', thinkingLevel = 'MEDIUM' } = req.body as {
        prompt?: string;
        aspectRatio?: string;
        thinkingLevel?: 'MEDIUM' | 'HIGH';
      };

      if (!prompt || !prompt.trim()) {
        res.status(400).json({ error: 'A prompt is required for layered SVG generation.' });
        return;
      }

      const safeAspect = ALLOWED_ASPECT_RATIOS.has(aspectRatio) ? aspectRatio : '16:9';
      const level = thinkingLevel === 'HIGH' ? ThinkingLevel.HIGH : ThinkingLevel.MEDIUM;

      const response = await imageBetaAi.models.generateContent({
        model: 'gemini-nano-banana-3',
        contents: {
          parts: [{ text: prompt.trim().slice(0, 3000) }],
        },
        config: {
          imageConfig: {
            task: ImageTask.SVG_LAYERING,
            aspectRatio: safeAspect,
          },
          thinkingConfig: {
            thinkingLevel: level,
          },
        },
      });

      let svgMarkup = '';
      let previewDataUrl: string | null = null;
      let notes = '';

      for (const part of response.candidates?.[0]?.content?.parts ?? []) {
        if (part.thought) continue;
        if (part.inlineData?.data) {
          const mime = part.inlineData.mimeType || '';
          if (mime === 'image/svg+xml' || mime.includes('svg')) {
            svgMarkup = Buffer.from(part.inlineData.data, 'base64').toString('utf-8');
          } else {
            previewDataUrl = `data:${mime || 'image/png'};base64,${part.inlineData.data}`;
          }
        } else if (part.text) {
          notes += `${part.text}\n`;
        }
      }

      if (!svgMarkup) {
        res.status(502).json({
          error: 'Nano Banana 3 did not return an image/svg+xml layer payload for this prompt.',
        });
        return;
      }

      const receipt = appendReceipt({
        tenant: 'camelot-media',
        actor: 'Nano Banana 3 (v1beta)',
        action: 'GEMINI_SVG_LAYERS_GENERATED',
        path: '/api/gemini/layers/svg',
        status: 'SUCCESS',
        durationMs: Date.now() - start,
        summary: `Generated editable layered SVG (${svgMarkup.length.toLocaleString()} bytes, ${safeAspect}).`,
      });

      res.json({
        model: 'gemini-nano-banana-3',
        svgMarkup,
        previewDataUrl,
        notes: notes.trim(),
        receipt,
      });
    } catch (error) {
      const formatted = formatGeminiError(error, 'Nano Banana 3 Layered SVG');
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/gemini/image', async (req: Request, res: Response) => {
    const start = Date.now();
    try {
      const {
        prompt,
        model = 'gemini-3.1-flash-lite-image',
        aspectRatio = '16:9',
        imageSize = '1K',
        transparent = false,
        referenceImageBase64,
        referenceMimeType = 'image/png',
      } = req.body as {
        prompt?: string;
        model?: 'gemini-3.1-flash-lite-image' | 'gemini-nano-banana-3';
        aspectRatio?: string;
        imageSize?: '1K' | '2K' | '4K';
        transparent?: boolean;
        referenceImageBase64?: string;
        referenceMimeType?: string;
      };

      if (!prompt || !prompt.trim()) {
        res.status(400).json({ error: 'An image prompt is required.' });
        return;
      }

      const useNanoBanana = model === 'gemini-nano-banana-3' || Boolean(transparent);
      const selectedModel = useNanoBanana ? 'gemini-nano-banana-3' : 'gemini-3.1-flash-lite-image';
      const safeAspect = ALLOWED_ASPECT_RATIOS.has(aspectRatio) ? aspectRatio : '16:9';

      const parts: Array<Record<string, unknown>> = [];
      if (referenceImageBase64 && referenceImageBase64.trim()) {
        parts.push({
          inlineData: {
            data: referenceImageBase64.replace(/^data:[^;]+;base64,/, ''),
            mimeType: referenceMimeType || 'image/png',
          },
        });
      }
      parts.push({ text: prompt.trim().slice(0, 3000) });

      const client = useNanoBanana && transparent ? imageBetaAi : ai;
      const imageConfig: Record<string, unknown> = { aspectRatio: safeAspect };
      if (useNanoBanana) {
        imageConfig.imageSize = imageSize === '2K' || imageSize === '4K' ? imageSize : '1K';
        if (transparent) {
          imageConfig.background = Background.TRANSPARENT;
        }
      }

      const response = await client.models.generateContent({
        model: selectedModel,
        contents: { parts },
        config: { imageConfig },
      });

      let imageDataUrl: string | null = null;
      let caption = '';

      for (const part of response.candidates?.[0]?.content?.parts ?? []) {
        if (part.thought) continue;
        if (part.inlineData?.data && !imageDataUrl) {
          const mime = part.inlineData.mimeType || 'image/png';
          imageDataUrl = `data:${mime};base64,${part.inlineData.data}`;
        } else if (part.text) {
          caption += `${part.text}\n`;
        }
      }

      if (!imageDataUrl) {
        res.status(502).json({ error: `${selectedModel} did not return an image payload.` });
        return;
      }

      const receipt = appendReceipt({
        tenant: 'camelot-media',
        actor: selectedModel,
        action: referenceImageBase64 ? 'GEMINI_IMAGE_EDITED' : 'GEMINI_IMAGE_GENERATED',
        path: '/api/gemini/image',
        status: 'SUCCESS',
        durationMs: Date.now() - start,
        summary: `${selectedModel} generated ${safeAspect} image${transparent ? ' (transparent)' : ''}.`,
      });

      res.json({ model: selectedModel, imageDataUrl, caption: caption.trim(), receipt });
    } catch (error) {
      const formatted = formatGeminiError(error, 'Gemini Image Studio');
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 4. Lyria 3 Music Generation (lyria-3-clip-preview & lyria-3-pro-preview)
  app.post('/api/gemini/music', async (req: Request, res: Response) => {
    const start = Date.now();
    try {
      const { prompt, tier = 'clip', imageBase64, imageMimeType = 'image/jpeg' } = req.body as {
        prompt?: string;
        tier?: 'clip' | 'pro';
        imageBase64?: string;
        imageMimeType?: string;
      };

      if (!prompt || !prompt.trim()) {
        res.status(400).json({ error: 'A music direction prompt is required.' });
        return;
      }

      const model = tier === 'pro' ? 'lyria-3-pro-preview' : 'lyria-3-clip-preview';
      const contents =
        imageBase64 && imageBase64.trim()
          ? {
              parts: [
                { text: prompt.trim().slice(0, 2000) },
                {
                  inlineData: {
                    data: imageBase64.replace(/^data:[^;]+;base64,/, ''),
                    mimeType: imageMimeType || 'image/jpeg',
                  },
                },
              ],
            }
          : prompt.trim().slice(0, 2000);

      const stream = await ai.models.generateContentStream({ model, contents });

      const audioChunks: Buffer[] = [];
      let lyrics = '';
      let mimeType = 'audio/mpeg';

      for await (const chunk of stream) {
        const parts = chunk.candidates?.[0]?.content?.parts;
        if (!parts) continue;
        for (const part of parts) {
          if (part.inlineData?.data) {
            if (audioChunks.length === 0 && part.inlineData.mimeType) {
              mimeType = part.inlineData.mimeType;
            }
            audioChunks.push(Buffer.from(part.inlineData.data, 'base64'));
          }
          if (part.text) {
            lyrics += part.text;
          }
        }
      }

      if (audioChunks.length === 0) {
        res.status(502).json({ error: `${model} completed without returning audio chunks.` });
        return;
      }

      const audioBase64 = Buffer.concat(audioChunks).toString('base64');
      const audioDataUrl = `data:${mimeType};base64,${audioBase64}`;

      const receipt = appendReceipt({
        tenant: 'camelot-media',
        actor: model,
        action: 'GEMINI_LYRIA_MUSIC_GENERATED',
        path: '/api/gemini/music',
        status: 'SUCCESS',
        durationMs: Date.now() - start,
        summary: `Composed ${tier === 'pro' ? 'full track' : '30s clip'} via ${model} (${Math.round(audioBase64.length * 0.75 / 1024)} KB).`,
      });

      res.json({ model, audioDataUrl, mimeType, lyrics: lyrics.trim(), receipt });
    } catch (error) {
      const formatted = formatGeminiError(error, 'Lyria 3 Music Generation');
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 5. Omni 1.2 Flash Text-to-Video & Image-to-Video (Interactions API)
  app.post('/api/gemini/video', async (req: Request, res: Response) => {
    const start = Date.now();
    try {
      const {
        prompt,
        aspectRatio = '16:9',
        duration = '6s',
        resolution = '720p',
        imageBase64,
        imageMimeType = 'image/png',
      } = req.body as {
        prompt?: string;
        aspectRatio?: '16:9' | '9:16';
        duration?: string;
        resolution?: '360p' | '720p' | '1080p';
        imageBase64?: string;
        imageMimeType?: string;
      };

      if (!prompt || !prompt.trim()) {
        res.status(400).json({ error: 'A video motion prompt is required.' });
        return;
      }

      const safeAspect = aspectRatio === '9:16' ? '9:16' : '16:9';
      const safeResolution =
        resolution === '360p' || resolution === '1080p' ? resolution : '720p';
      const safeDuration = /^([3-9]|1[0-5])s$/.test(duration) ? duration : '6s';

      const input =
        imageBase64 && imageBase64.trim()
          ? [
              {
                type: 'image' as const,
                mime_type: (imageMimeType || 'image/png') as 'image/png' | 'image/jpeg' | 'image/webp',
                data: imageBase64.replace(/^data:[^;]+;base64,/, ''),
              },
              {
                type: 'text' as const,
                text: prompt.trim().slice(0, 2500),
              },
            ]
          : prompt.trim().slice(0, 2500);

      const interaction = await ai.interactions.create(
        {
          model: 'gemini-omni-1.2-flash',
          input,
          background: false,
          store: false,
          stream: false,
          response_format: {
            type: 'video',
            aspect_ratio: safeAspect,
            duration: safeDuration,
            resolution: safeResolution,
          },
        } as never,
        { timeout: 300_000 },
      );

      const videoPart = (
        interaction as {
          output_video?: { data?: string; mime_type?: string };
          steps?: Array<{
            type?: string;
            content?: Array<{ type?: string; data?: string; mime_type?: string }>;
          }>;
        }
      ).output_video;

      let base64Video = videoPart?.data || '';
      let mimeType = videoPart?.mime_type || 'video/mp4';

      if (!base64Video) {
        for (const step of (interaction as { steps?: Array<{ type?: string; content?: Array<{ type?: string; data?: string; mime_type?: string }> }> }).steps ?? []) {
          for (const block of step.content ?? []) {
            if (block.type === 'video' && block.data) {
              base64Video = block.data;
              mimeType = block.mime_type || 'video/mp4';
              break;
            }
          }
          if (base64Video) break;
        }
      }

      if (!base64Video) {
        res.status(502).json({ error: 'Omni 1.2 Flash completed without returning video bytes.' });
        return;
      }

      const receipt = appendReceipt({
        tenant: 'camelot-media',
        actor: 'gemini-omni-1.2-flash',
        action: imageBase64 ? 'GEMINI_IMAGE_TO_VIDEO' : 'GEMINI_TEXT_TO_VIDEO',
        path: '/api/gemini/video',
        status: 'SUCCESS',
        durationMs: Date.now() - start,
        summary: `Rendered ${safeDuration} ${safeResolution} (${safeAspect}) video via Omni 1.2 Flash.`,
      });

      res.json({
        model: 'gemini-omni-1.2-flash',
        videoDataUrl: `data:${mimeType};base64,${base64Video}`,
        mimeType,
        aspectRatio: safeAspect,
        duration: safeDuration,
        resolution: safeResolution,
        receipt,
      });
    } catch (error) {
      const formatted = formatGeminiError(error, 'Omni 1.2 Flash Video Generation');
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 6. Genie 4 Interactive Playable Worlds — Server Ephemeral Auth Token Mint
  app.post('/api/gemini/genie/session', async (_req: Request, res: Response) => {
    const start = Date.now();
    try {
      const interaction = await genieAi.interactions.create({
        model: 'models/genie-4',
        api_version: 'v1beta',
      } as never);

      const tokenResp = await genieAi.interactions.authTokens.create(interaction.id, {
        api_version: 'v1beta',
      } as never);

      const receipt = appendReceipt({
        tenant: 'camelot-media',
        actor: 'models/genie-4',
        action: 'GENIE_WORLD_TOKEN_MINTED',
        path: '/api/gemini/genie/session',
        status: 'SUCCESS',
        durationMs: Date.now() - start,
        summary: `Minted ephemeral WebRTC token for Genie 4 interaction ${interaction.id.slice(0, 14)}…`,
      });

      res.json({
        interactionId: interaction.id,
        authToken: (tokenResp as { auth_token?: string }).auth_token,
        maxDurationSeconds: 120,
        receipt,
      });
    } catch (error) {
      const formatted = formatGeminiError(error, 'Genie 4 Playable World Session');
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 7. Gemini Decisions API (gemini-decision-1: noul, choice, score)
  app.post('/api/gemini/decisions', async (req: Request, res: Response) => {
    const start = Date.now();
    try {
      const { inputText, questions } = req.body as {
        inputText?: string;
        questions?: Record<
          string,
          | {
              type: 'noul';
              instructions: string;
              criteria?: { true_description?: string; false_description?: string };
            }
          | {
              type: 'choice';
              instructions: string;
              criteria: Record<string, string>;
            }
          | {
              type: 'score';
              instructions: string;
              criteria: string[];
            }
        >;
      };

      if (!inputText || !inputText.trim()) {
        res.status(400).json({ error: 'Input text to evaluate is required.' });
        return;
      }
      if (!questions || typeof questions !== 'object' || Object.keys(questions).length === 0) {
        res.status(400).json({ error: 'At least one decision question is required.' });
        return;
      }

      const result = await decisionsAi.decisions.create({
        model: 'gemini-decision-1',
        input: inputText.trim().slice(0, 50_000),
        questions,
      } as never);

      if (!result.answers) {
        res.status(400).json({
          error: 'Decision evaluation was blocked or returned no answers.',
          promptFeedback: (result as { prompt_feedback?: unknown }).prompt_feedback ?? null,
        });
        return;
      }

      const receipt = appendReceipt({
        tenant: 'camelot-intelligence',
        actor: 'gemini-decision-1',
        action: 'GEMINI_DECISION_EVALUATED',
        path: '/api/gemini/decisions',
        status: 'SUCCESS',
        durationMs: Date.now() - start,
        summary: `Evaluated ${Object.keys(questions).length} calibrated decision question(s) with 0 output tokens.`,
      });

      res.json({
        model: 'gemini-decision-1',
        answers: result.answers,
        usage: (result as { usage?: unknown }).usage ?? null,
        receipt,
      });
    } catch (error) {
      const formatted = formatGeminiError(error, 'Gemini Decisions API');
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 8. Document & File Analysis (.pdf, .docx, .xlsx, .pptx, .txt, .csv, .md)
  app.post('/api/gemini/analyze-doc', async (req: Request, res: Response) => {
    const start = Date.now();
    try {
      const {
        fileName = 'document',
        mimeType = 'application/pdf',
        fileBase64,
        textFallback,
        task = 'summarize',
        question = '',
      } = req.body as {
        fileName?: string;
        mimeType?: string;
        fileBase64?: string;
        textFallback?: string;
        task?: 'summarize' | 'extract' | 'qa';
        question?: string;
      };

      if (!fileBase64 && !textFallback) {
        res.status(400).json({ error: 'Upload a document (.pdf, .docx, .xlsx, .pptx, .txt, .csv) first.' });
        return;
      }

      const taskInstruction =
        task === 'extract'
          ? 'Extract structured key entities, dates, financial/numeric metrics, risks, and action items from this document into clean Markdown tables and bullet points.'
          : task === 'qa' && question.trim()
            ? `Answer the following question strictly grounded in the uploaded document "${fileName}":\n\n${question.trim()}`
            : `Provide an executive summary of "${fileName}", including Core Thesis, Key Findings, Notable Metrics, and Recommended Next Actions.`;

      const parts: Array<Record<string, unknown>> = [];
      if (fileBase64) {
        parts.push({
          inlineData: {
            mimeType: mimeType || 'application/pdf',
            data: fileBase64.replace(/^data:[^;]+;base64,/, ''),
          },
        });
      } else if (textFallback) {
        parts.push({ text: `Document (${fileName}):\n\n${textFallback.slice(0, 80_000)}` });
      }
      parts.push({ text: taskInstruction });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts },
      });

      const analysis = response.text || '';

      const receipt = appendReceipt({
        tenant: 'camelot-intelligence',
        actor: 'gemini-4-hydrogen',
        action: 'GEMINI_DOCUMENT_ANALYZED',
        path: '/api/gemini/analyze-doc',
        status: 'SUCCESS',
        durationMs: Date.now() - start,
        summary: `Analyzed "${fileName}" (${mimeType}) with mode "${task}".`,
      });

      res.json({
        model: 'gemini-4-hydrogen',
        fileName,
        task,
        analysis,
        receipt,
      });
    } catch (error) {
      const formatted = formatGeminiError(error, 'Document & File Analysis');
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 9. Deep Research Agent (deep-research-preview-04-2026) — Start + Poll
  app.post('/api/gemini/deep-research', async (req: Request, res: Response) => {
    const start = Date.now();
    try {
      const { query, reportFormat = 'executive' } = req.body as {
        query?: string;
        reportFormat?: 'executive' | 'technical' | 'competitive';
      };

      if (!query || !query.trim()) {
        res.status(400).json({ error: 'A research objective is required.' });
        return;
      }

      const formatSuffix =
        reportFormat === 'technical'
          ? '\n\nFormat as a technical architecture dossier with Executive Summary, Architecture & Benchmarks Table, Trade-offs, and Cited Sources.'
          : reportFormat === 'competitive'
            ? '\n\nFormat as a competitive intelligence brief with Market Landscape, Comparison Matrix, Moats & Risks, and Cited Sources.'
            : '\n\nFormat as an executive brief with Key Findings, Evidence Summary, Strategic Implications, and Cited Sources.';

      const interaction = await ai.interactions.create({
        input: `${query.trim().slice(0, 3000)}${formatSuffix}`,
        agent: 'deep-research-preview-04-2026',
        background: true,
        agent_config: {
          type: 'deep-research',
          thinking_summaries: 'auto',
        },
      } as never);

      const receipt = appendReceipt({
        tenant: 'camelot-intelligence',
        actor: 'deep-research-preview-04-2026',
        action: 'GEMINI_DEEP_RESEARCH_STARTED',
        path: '/api/gemini/deep-research',
        status: 'SUCCESS',
        durationMs: Date.now() - start,
        summary: `Launched autonomous Deep Research task ${interaction.id.slice(0, 14)}…`,
      });

      res.status(202).json({
        interactionId: interaction.id,
        status: (interaction as { status?: string }).status || 'in_progress',
        receipt,
      });
    } catch (error) {
      const formatted = formatGeminiError(error, 'Deep Research Agent');
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.get('/api/gemini/deep-research/:id', async (req: Request, res: Response) => {
    try {
      const interactionId = String(req.params.id || '').trim();
      if (!interactionId) {
        res.status(400).json({ error: 'Interaction ID is required.' });
        return;
      }

      const interaction = await ai.interactions.get(interactionId);
      const parsed = extractDeepResearchSteps(interaction);
      const errorObj = (interaction as { error?: { message?: string } | string }).error;
      const errorMsg =
        typeof errorObj === 'string'
          ? errorObj
          : errorObj && typeof errorObj === 'object' && errorObj.message
            ? errorObj.message
            : null;

      res.json({
        interactionId,
        status: parsed.status,
        steps: parsed.steps,
        reportText: parsed.reportText,
        images: parsed.images,
        error: errorMsg,
      });
    } catch (error) {
      const formatted = formatGeminiError(error, 'Deep Research Status Poll');
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 10. Semantic Search & Match (gemini-embedding-2)
  app.post('/api/gemini/semantic-search', async (req: Request, res: Response) => {
    const start = Date.now();
    try {
      const { query, queryImageBase64, queryImageMimeType, corpus = [] } = req.body as {
        query?: string;
        queryImageBase64?: string;
        queryImageMimeType?: string;
        corpus?: Array<{ id: string; title: string; category: string; text: string }>;
      };

      if ((!query || !query.trim()) && !queryImageBase64) {
        res.status(400).json({ error: 'Provide a text query or an image to search semantically.' });
        return;
      }
      if (!Array.isArray(corpus) || corpus.length === 0) {
        res.status(400).json({ error: 'A non-empty corpus is required.' });
        return;
      }

      const limitedCorpus = corpus.slice(0, 36);
      const queryContent =
        queryImageBase64 && queryImageBase64.trim()
          ? {
              inlineData: {
                data: queryImageBase64.replace(/^data:[^;]+;base64,/, ''),
                mimeType: queryImageMimeType || 'image/png',
              },
            }
          : String(query || '').trim().slice(0, 2000);

      const contents = [
        queryContent,
        ...limitedCorpus.map((item) => `${item.title} (${item.category}): ${item.text}`.slice(0, 2000)),
      ];

      const result = await ai.models.embedContent({
        model: 'gemini-embedding-2',
        contents: contents as never,
      });

      const embeddings = result.embeddings ?? [];
      const queryVec = embeddings[0]?.values ?? [];
      if (!queryVec.length) {
        res.status(502).json({ error: 'gemini-embedding-2 returned empty embeddings.' });
        return;
      }

      const ranked = limitedCorpus
        .map((item, idx) => {
          const vec = embeddings[idx + 1]?.values ?? [];
          const score = cosineSimilarity(queryVec, vec);
          return {
            ...item,
            similarity: Number(score.toFixed(4)),
            matchPercent: Math.max(0, Math.min(100, Math.round(score * 100))),
          };
        })
        .sort((a, b) => b.similarity - a.similarity);

      const receipt = appendReceipt({
        tenant: 'camelot-intelligence',
        actor: 'gemini-embedding-2',
        action: 'GEMINI_SEMANTIC_MATCH',
        path: '/api/gemini/semantic-search',
        status: 'SUCCESS',
        durationMs: Date.now() - start,
        summary: `Ranked ${ranked.length} items via gemini-embedding-2 (${queryVec.length} dims). Top match: ${ranked[0]?.title ?? 'n/a'}.`,
      });

      res.json({
        model: 'gemini-embedding-2',
        dimensions: queryVec.length,
        results: ranked,
        receipt,
      });
    } catch (error) {
      const formatted = formatGeminiError(error, 'Semantic Search & Match');
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 11. Pre-Recorded / Uploaded Audio File Transcription (gemini-3.5-transcribe)
  app.post('/api/gemini/transcribe', async (req: Request, res: Response) => {
    const start = Date.now();
    try {
      const { audioBase64, mimeType = 'audio/mp3', fileName = 'audio', includeTimestamps = false } =
        req.body as {
          audioBase64?: string;
          mimeType?: string;
          fileName?: string;
          includeTimestamps?: boolean;
        };

      if (!audioBase64 || !audioBase64.trim()) {
        res.status(400).json({ error: 'Upload or record an audio clip first.' });
        return;
      }

      const cleanBase64 = audioBase64.replace(/^data:[^;]+;base64,/, '');
      const prompt = includeTimestamps
        ? 'Transcribe this audio accurately with speaker labels if multiple speakers are present and approximate timestamps.'
        : 'Transcribe this audio accurately and cleanly.';

      const response = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: mimeType || 'audio/mp3',
                data: cleanBase64,
              },
            },
            { text: prompt },
          ],
        },
      });

      const transcript = response.text || '';

      const receipt = appendReceipt({
        tenant: 'camelot-voice',
        actor: 'gemini-3.5-transcribe',
        action: 'GEMINI_AUDIO_TRANSCRIBED',
        path: '/api/gemini/transcribe',
        status: 'SUCCESS',
        durationMs: Date.now() - start,
        summary: `Transcribed "${fileName}" (${mimeType}) into ${transcript.length} chars.`,
      });

      res.json({
        model: 'gemini-3.5-transcribe',
        fileName,
        transcript,
        receipt,
      });
    } catch (error) {
      const formatted = formatGeminiError(error, 'Audio Transcription');
      res.status(formatted.status).json({ error: formatted.message });
    }
  });
}

// --- LIVE API WEBSOCKET BRIDGE (/ws/live-voice, /ws/live-translate, /ws/live-transcribe) ---
export function attachGeminiLiveWebSockets(server: http.Server) {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const urlStr = request.url || '/';
    const pathname = urlStr.split('?')[0];
    if (
      pathname === '/ws/live-voice' ||
      pathname === '/ws/live-translate' ||
      pathname === '/ws/live-transcribe'
    ) {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    }
  });

  wss.on('connection', async (clientWs: WebSocket, request: http.IncomingMessage) => {
    const parsedUrl = new URL(request.url || '/', 'http://localhost');
    const pathname = parsedUrl.pathname;

    const safeSend = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === clientWs.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    if (!hasGeminiKey()) {
      safeSend({
        error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to start Live audio sessions.',
      });
      clientWs.close(1008, 'Missing GEMINI_API_KEY');
      return;
    }

    let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let closed = false;

    const cleanup = () => {
      if (closed) return;
      closed = true;
      try {
        session?.close();
      } catch {
        // ignore already-closed session
      }
    };

    clientWs.on('close', cleanup);
    clientWs.on('error', cleanup);

    try {
      if (pathname === '/ws/live-voice') {
        const voiceName = parsedUrl.searchParams.get('voice') || 'Fenrir';
        const persona = parsedUrl.searchParams.get('persona') || 'Merlin';
        const moodLabel = parsedUrl.searchParams.get('mood') || '';
        const directive = parsedUrl.searchParams.get('directive') || '';
        const systemInstruction = [
          `You are ${persona} of the Camelot-OS Round Table (Invisioned Marketing).`,
          moodLabel ? `Active vocal mood: ${moodLabel}.` : '',
          directive ? `Prosody & persona directive: ${directive.slice(0, 420)}` : '',
          'Speak concisely, naturally, and in character during real-time voice conversation.',
        ]
          .filter(Boolean)
          .join(' ');

        session = await liveAi.live.connect({
          model: 'gemini-4-live',
          config: {
            responseModalities: [Modality.AUDIO],
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
            systemInstruction,
          },
          callbacks: {
            onopen: () => {
              safeSend({ ready: true, mode: 'live-voice', model: 'gemini-4-live', voice: voiceName });
            },
            onmessage: (message: LiveServerMessage) => {
              const content = message.serverContent;
              if (content?.inputTranscription?.text) {
                safeSend({ inputTranscript: content.inputTranscription.text });
              }
              if (content?.outputTranscription?.text) {
                safeSend({ outputTranscript: content.outputTranscription.text });
              }
              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  safeSend({ audio: part.inlineData.data });
                }
              }
              if (content?.interrupted) {
                safeSend({ interrupted: true });
              }
              if (content?.turnComplete) {
                safeSend({ turnComplete: true });
              }
            },
            onerror: (err: unknown) => {
              const formatted = formatGeminiError(err, 'Live Voice (gemini-4-live)');
              safeSend({ error: formatted.message });
            },
            onclose: () => {
              safeSend({ closed: true });
              if (clientWs.readyState === clientWs.OPEN) clientWs.close();
            },
          },
        });
      } else if (pathname === '/ws/live-translate') {
        const targetLanguageCode = parsedUrl.searchParams.get('targetLang') || 'es';
        const voiceName = parsedUrl.searchParams.get('voice') || '';

        const translateConfig: Record<string, unknown> = {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          translationConfig: {
            targetLanguageCode,
            echoTargetLanguage: false,
          },
        };
        if (voiceName && voiceName !== 'mirror') {
          translateConfig.speechConfig = {
            voiceConfig: { prebuiltVoiceConfig: { voiceName } },
          };
        }

        session = await liveAi.live.connect({
          model: 'gemini-4-live-translate',
          config: translateConfig as never,
          callbacks: {
            onopen: () => {
              safeSend({
                ready: true,
                mode: 'live-translate',
                model: 'gemini-4-live-translate',
                targetLanguageCode,
              });
            },
            onmessage: (message: LiveServerMessage) => {
              const content = message.serverContent;
              if (content?.inputTranscription?.text) {
                safeSend({ inputTranscript: content.inputTranscription.text });
              }
              if (content?.outputTranscription?.text) {
                safeSend({ outputTranscript: content.outputTranscription.text });
              }
              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  safeSend({ audio: part.inlineData.data });
                }
              }
              if (content?.interrupted) {
                safeSend({ interrupted: true });
              }
            },
            onerror: (err: unknown) => {
              const formatted = formatGeminiError(err, 'Live Translation (gemini-4-live-translate)');
              safeSend({ error: formatted.message });
            },
            onclose: () => {
              safeSend({ closed: true });
              if (clientWs.readyState === clientWs.OPEN) clientWs.close();
            },
          },
        });
      } else if (pathname === '/ws/live-transcribe') {
        const lang = parsedUrl.searchParams.get('lang') || '';
        session = await liveAi.live.connect({
          model: 'gemini-3.5-transcribe-live',
          config: {
            responseModalities: [Modality.TEXT],
            inputAudioTranscription: {
              languageCodes: lang ? [lang] : [],
            },
          },
          callbacks: {
            onopen: () => {
              safeSend({
                ready: true,
                mode: 'live-transcribe',
                model: 'gemini-3.5-transcribe-live',
              });
            },
            onmessage: (message: LiveServerMessage) => {
              const content = message.serverContent as {
                interimInputTranscription?: { text?: string };
                inputTranscription?: { text?: string };
              };
              if (content?.interimInputTranscription?.text) {
                safeSend({ interimTranscript: content.interimInputTranscription.text });
              }
              if (content?.inputTranscription?.text) {
                safeSend({ transcript: content.inputTranscription.text });
              }
            },
            onerror: (err: unknown) => {
              const formatted = formatGeminiError(err, 'Live Transcription (gemini-3.5-transcribe-live)');
              safeSend({ error: formatted.message });
            },
            onclose: () => {
              safeSend({ closed: true });
              if (clientWs.readyState === clientWs.OPEN) clientWs.close();
            },
          },
        });
      }

      clientWs.on('message', (raw) => {
        if (!session || closed) return;
        try {
          const msg = JSON.parse(raw.toString()) as { audio?: string; text?: string };
          if (msg.audio) {
            session.sendRealtimeInput({
              audio: {
                data: msg.audio,
                mimeType: 'audio/pcm;rate=16000',
              },
            });
          } else if (msg.text && pathname === '/ws/live-voice') {
            session.sendRealtimeInput({ text: msg.text });
          }
        } catch {
          // ignore malformed WS frames
        }
      });
    } catch (error) {
      const formatted = formatGeminiError(error, `Live WebSocket (${pathname})`);
      safeSend({ error: formatted.message });
      clientWs.close(1011, 'Upstream Live API connection failed');
    }
  });
}
