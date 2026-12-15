import type { Express, Request, Response } from 'express';
import { ai, formatGeminiError, hasGeminiKey, ttsAi } from './geminiClients.ts';
import type { ReceiptLogger } from './geminiSuiteRoutes.ts';
import type {
  AgentVideoBrandTheme,
  AgentVideoProject,
  AgentVideoScene,
  AgentVideoSceneType,
  AgentVideoTransition,
  AgentVideoVoiceName,
} from '../shared/types.ts';

const ALLOWED_TRANSITIONS = new Set<AgentVideoTransition>([
  'blur-fade',
  'glitch',
  'light-leak',
  'slide-up',
  'zoom',
  'checkerboard',
]);

const ALLOWED_SCENE_TYPES = new Set<AgentVideoSceneType>(['title', 'demo', 'stats', 'outro']);

const ALLOWED_THEMES = new Set<AgentVideoBrandTheme>([
  'sovereign-gold',
  'excalibur-cyan',
  'openliberty-emerald',
]);

const ALLOWED_VOICES = new Set<AgentVideoVoiceName>(['Charon', 'Fenrir', 'Zephyr', 'Kore', 'Puck']);

function buildDefaultProject(): AgentVideoProject {
  return {
    id: 'camelot-sovereign-intro-v1',
    title: 'Camelot Sovereign Citadel',
    brief:
      'Introduce the Camelot-OS PWA Shell, Hardware Empire Triad (Cybertronia, Excalibur S26, Camelot-VPS), live telemetry defense, and biometric gate authentication.',
    fps: 30,
    brandTheme: 'sovereign-gold',
    showLogoWatermark: true,
    showVignette: true,
    showCaptions: true,
    duckMusicOnVoice: true,
    backdropMode: 'programmatic',
    voiceName: 'Charon',
    soundtrackVolume: 0.72,
    scenes: [
      {
        id: 'scene-title',
        type: 'title',
        kicker: 'Camelot-OS PWA Shell',
        headline: 'Sovereign Hardware Citadel',
        body: 'Authorize your terminal to mount hardware nodes and verified execution cartridges.',
        durationSec: 5,
        transition: 'light-leak',
        voiceoverLine:
          'Welcome to Camelot O S. Verify your seal to unlock your sovereign hardware nodes.',
        metrics: [
          { label: 'Architecture', value: '5 Pillars' },
          { label: 'Gate', value: 'Zero-Trust' },
        ],
      },
      {
        id: 'scene-demo',
        type: 'demo',
        kicker: 'Tailscale Mesh Triad',
        headline: 'Cybertronia · Excalibur S26 · VPS Hub',
        body: 'Encrypted peer routing links local workstations, mobile edge rigs, and cloud relays.',
        durationSec: 6,
        transition: 'glitch',
        voiceoverLine:
          'Cybertronia, Excalibur S twenty six, and Camelot VPS synchronize across an encrypted mesh.',
        metrics: [
          { label: 'Local Primary', value: 'Cybertronia' },
          { label: 'Edge Rig', value: 'Excalibur S26' },
          { label: 'Relay Hub', value: 'Camelot-VPS' },
        ],
      },
      {
        id: 'scene-stats',
        type: 'stats',
        kicker: 'OpenLiberty Runtime & Watchtower',
        headline: 'Live Telemetry & Cartridge Isolation',
        body: 'Continuous latency probes, World Tree Open Notebook grounding, and Avatar Knight orchestration.',
        durationSec: 6,
        transition: 'slide-up',
        voiceoverLine:
          'Live runtime telemetry, Watchtower sweeps, and your World Tree notebooks stay synchronized.',
        metrics: [
          { label: 'Shield Integrity', value: '99.4%' },
          { label: 'Mesh Latency', value: '14 ms' },
          { label: 'Cartridges', value: '12 Mounted' },
        ],
      },
      {
        id: 'scene-outro',
        type: 'outro',
        kicker: 'Excalibur Bio-Auth Gate',
        headline: 'Place Seal or Passkey to Enter',
        body: 'Model selects · Camelot resolves · Camelot authorizes · Camelot renders.',
        durationSec: 5,
        transition: 'blur-fade',
        voiceoverLine: 'Place your biometric seal or device passkey to enter your tenant empire.',
        metrics: [
          { label: 'Session', value: 'Ed25519' },
          { label: 'Mode', value: 'PWA Shell' },
        ],
      },
    ],
    updatedAt: new Date().toISOString(),
  };
}

let activeIntroProject: AgentVideoProject = buildDefaultProject();

function sanitizeScenes(rawScenes: unknown): AgentVideoScene[] {
  if (!Array.isArray(rawScenes) || rawScenes.length === 0) {
    return activeIntroProject.scenes;
  }

  return rawScenes.slice(0, 8).map((item, idx) => {
    const obj = (item ?? {}) as Record<string, unknown>;
    const type = ALLOWED_SCENE_TYPES.has(obj.type as AgentVideoSceneType)
      ? (obj.type as AgentVideoSceneType)
      : idx === 0
        ? 'title'
        : idx === rawScenes.length - 1
          ? 'outro'
          : 'demo';
    const transition = ALLOWED_TRANSITIONS.has(obj.transition as AgentVideoTransition)
      ? (obj.transition as AgentVideoTransition)
      : 'blur-fade';
    const durationRaw = Number(obj.durationSec);
    const durationSec = Number.isFinite(durationRaw)
      ? Math.max(3, Math.min(12, Math.round(durationRaw)))
      : 5;

    const metrics = Array.isArray(obj.metrics)
      ? obj.metrics
          .slice(0, 4)
          .map((m) => {
            const mo = (m ?? {}) as Record<string, unknown>;
            return {
              label: String(mo.label || 'Metric').slice(0, 32),
              value: String(mo.value || 'Active').slice(0, 28),
            };
          })
          .filter((m) => m.label.trim().length > 0)
      : undefined;

    return {
      id: String(obj.id || `scene-${idx + 1}`).slice(0, 40),
      type,
      kicker: String(obj.kicker || `Scene ${idx + 1}`).slice(0, 64),
      headline: String(obj.headline || 'Camelot-OS Scene').slice(0, 96),
      body: String(obj.body || '').slice(0, 240),
      durationSec,
      transition,
      voiceoverLine: String(obj.voiceoverLine || obj.body || obj.headline || '').slice(0, 320),
      metrics,
    };
  });
}

export function registerAgentVideoRoutes(app: Express, appendReceipt: ReceiptLogger) {
  app.get('/api/agent-video/project', (_req: Request, res: Response) => {
    res.json({
      project: activeIntroProject,
      geminiConfigured: hasGeminiKey(),
    });
  });

  app.put('/api/agent-video/project', (req: Request, res: Response) => {
    const start = Date.now();
    const body = (req.body ?? {}) as Partial<AgentVideoProject>;

    const nextTheme = ALLOWED_THEMES.has(body.brandTheme as AgentVideoBrandTheme)
      ? (body.brandTheme as AgentVideoBrandTheme)
      : activeIntroProject.brandTheme;
    const nextVoice = ALLOWED_VOICES.has(body.voiceName as AgentVideoVoiceName)
      ? (body.voiceName as AgentVideoVoiceName)
      : activeIntroProject.voiceName;
    const nextBackdropMode =
      body.backdropMode === 'custom-video' ? 'custom-video' : 'programmatic';

    const customUrl =
      typeof body.customVideoUrl === 'string' &&
      /^https?:\/\/|^data:video\/|^blob:/i.test(body.customVideoUrl.trim())
        ? body.customVideoUrl.trim().slice(0, 4000)
        : body.customVideoUrl === ''
          ? undefined
          : activeIntroProject.customVideoUrl;

    activeIntroProject = {
      ...activeIntroProject,
      title:
        typeof body.title === 'string' && body.title.trim()
          ? body.title.trim().slice(0, 80)
          : activeIntroProject.title,
      brief:
        typeof body.brief === 'string' && body.brief.trim()
          ? body.brief.trim().slice(0, 800)
          : activeIntroProject.brief,
      brandTheme: nextTheme,
      voiceName: nextVoice,
      showLogoWatermark:
        typeof body.showLogoWatermark === 'boolean'
          ? body.showLogoWatermark
          : activeIntroProject.showLogoWatermark,
      showVignette:
        typeof body.showVignette === 'boolean' ? body.showVignette : activeIntroProject.showVignette,
      showCaptions:
        typeof body.showCaptions === 'boolean' ? body.showCaptions : activeIntroProject.showCaptions,
      duckMusicOnVoice:
        typeof body.duckMusicOnVoice === 'boolean'
          ? body.duckMusicOnVoice
          : activeIntroProject.duckMusicOnVoice,
      backdropMode: nextBackdropMode,
      customVideoUrl: customUrl,
      voiceoverAudioDataUrl:
        typeof body.voiceoverAudioDataUrl === 'string'
          ? body.voiceoverAudioDataUrl
          : activeIntroProject.voiceoverAudioDataUrl,
      soundtrackAudioDataUrl:
        typeof body.soundtrackAudioDataUrl === 'string'
          ? body.soundtrackAudioDataUrl
          : activeIntroProject.soundtrackAudioDataUrl,
      soundtrackVolume:
        typeof body.soundtrackVolume === 'number' && Number.isFinite(body.soundtrackVolume)
          ? Math.max(0, Math.min(1, body.soundtrackVolume))
          : activeIntroProject.soundtrackVolume,
      scenes: body.scenes ? sanitizeScenes(body.scenes) : activeIntroProject.scenes,
      updatedAt: new Date().toISOString(),
    };

    const receipt = appendReceipt({
      tenant: 'camelot-media',
      actor: 'agent-video-toolkit',
      action: 'AGENT_VIDEO_PROJECT_SAVED',
      path: '/api/agent-video/project',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Updated programmatic intro video (${activeIntroProject.scenes.length} scenes · ${activeIntroProject.brandTheme}).`,
    });

    res.json({ project: activeIntroProject, receipt });
  });

  // /video storyboard compiler powered by Gemini 4 Hydrogen Interactions API
  app.post('/api/agent-video/compile-storyboard', async (req: Request, res: Response) => {
    const start = Date.now();
    try {
      const {
        brief,
        brandTheme = activeIntroProject.brandTheme,
        targetDurationSec = 22,
      } = req.body as {
        brief?: string;
        brandTheme?: AgentVideoBrandTheme;
        targetDurationSec?: number;
      };

      const trimmedBrief = String(brief || activeIntroProject.brief).trim().slice(0, 1200);
      if (trimmedBrief.length < 8) {
        res.status(400).json({ error: 'Provide a brief of at least 8 characters to compile a storyboard.' });
        return;
      }

      const safeTheme = ALLOWED_THEMES.has(brandTheme) ? brandTheme : 'sovereign-gold';
      const safeDuration = Math.max(12, Math.min(48, Math.round(Number(targetDurationSec) || 22)));

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction:
          'You are the Agent Video Toolkit programmatic Remotion storyboard compiler inside Camelot-OS. Given a product or hardware-cluster brief, author a concise 4-scene intro video storyboard (title, demo, stats, outro) optimized for a 30fps live canvas composition and crisp voiceover pacing (~2.2 words per second). Never use code comments like // in headlines or kickers.',
        input: `Compile a ${safeDuration}-second programmatic intro video storyboard for the following brief:\n\n${trimmedBrief}\n\nVisual brand preset: ${safeTheme}.`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string', description: 'Short 2-5 word video title.' },
              scenes: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    type: {
                      type: 'string',
                      description: 'One of: title, demo, stats, outro',
                    },
                    kicker: { type: 'string', description: 'Short 2-4 word scene kicker.' },
                    headline: { type: 'string', description: 'Crisp scene headline under 44 chars.' },
                    body: { type: 'string', description: '1-sentence visual subtitle under 120 chars.' },
                    durationSec: { type: 'integer', description: 'Scene duration between 4 and 9 seconds.' },
                    transition: {
                      type: 'string',
                      description: 'One of: blur-fade, glitch, light-leak, slide-up, zoom, checkerboard',
                    },
                    voiceoverLine: {
                      type: 'string',
                      description: 'Spoken narration sentence matching the scene duration.',
                    },
                    metrics: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          label: { type: 'string' },
                          value: { type: 'string' },
                        },
                        required: ['label', 'value'],
                      },
                    },
                  },
                  required: [
                    'type',
                    'kicker',
                    'headline',
                    'body',
                    'durationSec',
                    'transition',
                    'voiceoverLine',
                  ],
                },
              },
            },
            required: ['title', 'scenes'],
          },
        },
      });

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        res.status(502).json({ error: 'Storyboard compiler returned an empty payload.' });
        return;
      }

      const parsed = JSON.parse(rawJson) as {
        title?: string;
        scenes?: unknown[];
      };

      const compiledScenes = sanitizeScenes(parsed.scenes);
      activeIntroProject = {
        ...activeIntroProject,
        title: parsed.title?.trim().slice(0, 80) || activeIntroProject.title,
        brief: trimmedBrief,
        brandTheme: safeTheme,
        scenes: compiledScenes,
        updatedAt: new Date().toISOString(),
      };

      const receipt = appendReceipt({
        tenant: 'camelot-media',
        actor: 'gemini-4-hydrogen',
        action: 'AGENT_VIDEO_STORYBOARD_COMPILED',
        path: '/api/agent-video/compile-storyboard',
        status: 'SUCCESS',
        durationMs: Date.now() - start,
        summary: `Compiled ${compiledScenes.length}-scene Agent Video Toolkit storyboard (${safeTheme}).`,
      });

      res.json({ project: activeIntroProject, receipt });
    } catch (error) {
      const formatted = formatGeminiError(error, 'Agent Video Storyboard Compiler');
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // /generate-voiceover pipeline using Gemini 3.8 Flash Lite TTS (v1beta audioAi)
  app.post('/api/agent-video/voiceover', async (req: Request, res: Response) => {
    const start = Date.now();
    try {
      const {
        voice = activeIntroProject.voiceName,
        script,
      } = req.body as {
        voice?: AgentVideoVoiceName;
        script?: string;
      };

      const safeVoice = ALLOWED_VOICES.has(voice) ? voice : 'Charon';
      const combinedScript =
        (typeof script === 'string' && script.trim()) ||
        activeIntroProject.scenes
          .map((s) => s.voiceoverLine.trim())
          .filter(Boolean)
          .join(' ');

      if (!combinedScript) {
        res.status(400).json({ error: 'A voiceover script is required.' });
        return;
      }

      const interaction = await ttsAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text: combinedScript.slice(0, 2400),
            annotations: [
              {
                type: 'speech_metadata',
                style: 'Crisp, authoritative architectural narrator with measured pacing',
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: 'en-US',
              voice: safeVoice,
            },
          ],
        },
        store: false,
      });

      const audioData = interaction.output_audio?.data;
      if (!audioData) {
        res.status(502).json({ error: 'Gemini TTS completed without returning WAV audio bytes.' });
        return;
      }

      const audioDataUrl = `data:audio/wav;base64,${audioData}`;
      activeIntroProject = {
        ...activeIntroProject,
        voiceName: safeVoice,
        voiceoverAudioDataUrl: audioDataUrl,
        updatedAt: new Date().toISOString(),
      };

      const wordCount = combinedScript.split(/\s+/).filter(Boolean).length;
      const durationEstimateSec = Math.max(4, Math.round(wordCount / 2.3));

      const receipt = appendReceipt({
        tenant: 'camelot-media',
        actor: 'gemini-3.8-flash-lite-tts',
        action: 'AGENT_VIDEO_VOICEOVER_GENERATED',
        path: '/api/agent-video/voiceover',
        status: 'SUCCESS',
        durationMs: Date.now() - start,
        summary: `Synthesized ${safeVoice} intro voiceover (${wordCount} words · ~${durationEstimateSec}s).`,
      });

      res.json({
        project: activeIntroProject,
        audioDataUrl,
        voice: safeVoice,
        scriptText: combinedScript,
        durationEstimateSec,
        receipt,
      });
    } catch (error) {
      const formatted = formatGeminiError(error, 'Agent Video Voiceover TTS');
      res.status(formatted.status).json({ error: formatted.message });
    }
  });
}
