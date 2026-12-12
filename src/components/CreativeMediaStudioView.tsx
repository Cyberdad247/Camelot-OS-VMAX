import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import DOMPurify from 'dompurify';
import { GoogleGenAI } from '@google/genai';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Compass,
  Download,
  Eye,
  EyeOff,
  Film,
  Gamepad2,
  Image as ImageIcon,
  Layers,
  Loader2,
  Music,
  Palette,
  Play,
  Send,
  Sparkles,
  Square,
  Trash2,
  Type as TypeIcon,
  Upload,
} from 'lucide-react';
import { WorkspaceHeaderBanner } from './BrandChrome.tsx';

type StudioTab = 'layers' | 'photo' | 'video' | 'music' | 'genie';

interface SvgLayerItem {
  id: string;
  label: string;
  visible: boolean;
  fill: string;
}

interface SvgTextItem {
  index: number;
  value: string;
}

interface SavedSvgAsset {
  id: string;
  title: string;
  svg: string;
  createdAt: string;
}

const SAVED_SVGS_KEY = 'camelot_studio_saved_svgs_v1';

const STARTER_CREST_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450" width="800" height="450">
  <g id="layer_sky_backdrop">
    <rect x="0" y="0" width="800" height="450" fill="#090d14"/>
    <circle cx="400" cy="210" r="195" fill="#131c2b" opacity="0.9"/>
  </g>
  <g id="layer_citadel_rings">
    <circle cx="400" cy="210" r="158" fill="none" stroke="#d4af37" stroke-width="2" opacity="0.75"/>
    <circle cx="400" cy="210" r="126" fill="none" stroke="#38bdf8" stroke-width="1.5" stroke-dasharray="6 6" opacity="0.65"/>
  </g>
  <g id="layer_obsidian_shield">
    <polygon points="400,72 510,126 488,274 400,342 312,274 290,126" fill="#111827" stroke="#d4af37" stroke-width="3"/>
    <polygon points="400,104 476,142 460,254 400,304 340,254 324,142" fill="#1e293b" stroke="#94a3b8" stroke-width="1"/>
  </g>
  <g id="layer_excalibur_blade">
    <polygon points="400,118 412,222 400,282 388,222" fill="#d4af37"/>
    <rect x="356" y="198" width="88" height="10" rx="2" fill="#f8fafc"/>
    <circle cx="400" cy="203" r="8" fill="#10b981"/>
  </g>
  <g id="layer_title_typography">
    <text x="400" y="388" text-anchor="middle" fill="#f8fafc" font-family="sans-serif" font-size="24" font-weight="700" letter-spacing="6">CAMELOT-OS SOVEREIGN SPIRE</text>
    <text x="400" y="416" text-anchor="middle" fill="#d4af37" font-family="monospace" font-size="13" letter-spacing="3">EDITABLE VECTOR LAYER STACK</text>
  </g>
</svg>`;

function sanitizeSvg(raw: string): string {
  return DOMPurify.sanitize(raw, {
    USE_PROFILES: { svg: true, svgFilters: true },
    ADD_TAGS: ['use'],
  });
}

function parseSvgLayersAndTexts(svgString: string): {
  layers: SvgLayerItem[];
  texts: SvgTextItem[];
} {
  if (!svgString.trim()) return { layers: [], texts: [] };
  try {
    const doc = new DOMParser().parseFromString(svgString, 'image/svg+xml');
    const svgEl = doc.querySelector('svg');
    if (!svgEl) return { layers: [], texts: [] };

    const groups = Array.from(svgEl.children).filter((el) => el.tagName.toLowerCase() === 'g');
    const layers: SvgLayerItem[] = groups.map((g, idx) => {
      const id = g.getAttribute('id') || `layer_${idx + 1}`;
      const label = id.replace(/[_-]+/g, ' ');
      const displayAttr = g.getAttribute('display');
      const styleAttr = g.getAttribute('style') || '';
      const visible = displayAttr !== 'none' && !styleAttr.includes('display:none') && !styleAttr.includes('display: none');
      const shape = g.querySelector('[fill]:not([fill="none"])');
      const fill = shape?.getAttribute('fill') || '#d4af37';
      return { id, label, visible, fill: /^#[0-9a-fA-F]{6}$/.test(fill) ? fill : '#d4af37' };
    });

    const textEls = Array.from(svgEl.querySelectorAll('text'));
    const texts: SvgTextItem[] = textEls.map((t, index) => ({
      index,
      value: t.textContent || '',
    }));

    return { layers, texts };
  } catch {
    return { layers: [], texts: [] };
  }
}

function mutateSvgDocument(svgString: string, mutator: (svgEl: SVGSVGElement) => void): string {
  const doc = new DOMParser().parseFromString(svgString, 'image/svg+xml');
  const svgEl = doc.querySelector('svg');
  if (!svgEl) return svgString;
  mutator(svgEl);
  const serialized = new XMLSerializer().serializeToString(svgEl);
  return sanitizeSvg(serialized);
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Unable to read file.'));
    reader.readAsDataURL(file);
  });
}

async function compressImageToGenieJpeg(file: File): Promise<string> {
  const dataUrl = await readFileAsDataUrl(file);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 640;
      canvas.height = 360;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas 2D context unavailable.'));
        return;
      }
      const scale = Math.max(canvas.width / img.width, canvas.height / img.height);
      const w = img.width * scale;
      const h = img.height * scale;
      ctx.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
      let quality = 0.72;
      let output = canvas.toDataURL('image/jpeg', quality);
      while (output.length > 56_000 && quality > 0.25) {
        quality -= 0.1;
        output = canvas.toDataURL('image/jpeg', quality);
      }
      resolve(output.replace(/^data:image\/jpeg;base64,/, ''));
    };
    img.onerror = () => reject(new Error('Could not decode reference image.'));
    img.src = dataUrl;
  });
}

interface CreativeMediaStudioViewProps {
  onRefresh: () => void;
}

const GENIE_KEYS = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);

const CODE_TO_GENIE: Record<
  string,
  'key_w' | 'key_a' | 'key_s' | 'key_d' | 'arrow_up' | 'arrow_down' | 'arrow_left' | 'arrow_right'
> = {
  KeyW: 'key_w',
  KeyA: 'key_a',
  KeyS: 'key_s',
  KeyD: 'key_d',
  ArrowUp: 'arrow_up',
  ArrowDown: 'arrow_down',
  ArrowLeft: 'arrow_left',
  ArrowRight: 'arrow_right',
};

export const CreativeMediaStudioView: React.FC<CreativeMediaStudioViewProps> = ({ onRefresh }) => {
  const [activeTab, setActiveTab] = useState<StudioTab>('layers');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // --- 1. Editable SVG Layers State ---
  const [svgPrompt, setSvgPrompt] = useState(
    'Architectural crest poster for Camelot-OS Sovereign Spire with distinct sky backdrop, geometric citadel rings, obsidian shield, golden blade, and clean title typography layers',
  );
  const [svgAspect, setSvgAspect] = useState('16:9');
  const [svgGenerating, setSvgGenerating] = useState(false);
  const [currentSvg, setCurrentSvg] = useState<string>(() => sanitizeSvg(STARTER_CREST_SVG));
  const [svgPreviewPng, setSvgPreviewPng] = useState<string | null>(null);
  const [svgTitle, setSvgTitle] = useState('Camelot-OS Sovereign Crest (Editable Template)');
  const [savedSvgs, setSavedSvgs] = useState<SavedSvgAsset[]>(() => {
    try {
      const raw = localStorage.getItem(SAVED_SVGS_KEY);
      return raw ? (JSON.parse(raw) as SavedSvgAsset[]) : [];
    } catch {
      return [];
    }
  });

  const { layers: svgLayers, texts: svgTexts } = useMemo(
    () => parseSvgLayersAndTexts(currentSvg),
    [currentSvg],
  );

  // --- 2. Photo Studio State ---
  const [photoPrompt, setPhotoPrompt] = useState(
    'Minimalist obsidian architectural data spire illuminated by warm amber light, ultra-crisp studio photography, dramatic dark slate shadows',
  );
  const [photoModel, setPhotoModel] = useState<'gemini-3.1-flash-lite-image' | 'gemini-nano-banana-3'>(
    'gemini-3.1-flash-lite-image',
  );
  const [photoAspect, setPhotoAspect] = useState('16:9');
  const [photoSize, setPhotoSize] = useState<'1K' | '2K' | '4K'>('1K');
  const [photoTransparent, setPhotoTransparent] = useState(false);
  const [photoRefDataUrl, setPhotoRefDataUrl] = useState<string | null>(null);
  const [photoRefMime, setPhotoRefMime] = useState('image/png');
  const [photoGenerating, setPhotoGenerating] = useState(false);
  const [photoResultUrl, setPhotoResultUrl] = useState<string | null>(null);

  // --- 3. Omni 1.2 Flash Video Studio State ---
  const [videoMode, setVideoMode] = useState<'text' | 'image'>('text');
  const [videoPrompt, setVideoPrompt] = useState(
    'Slow cinematic orbital camera sweep around an obsidian glass citadel tower at twilight, golden perimeter beacons igniting sequentially, crisp volumetric mist.',
  );
  const [videoAspect, setVideoAspect] = useState<'16:9' | '9:16'>('16:9');
  const [videoDuration, setVideoDuration] = useState('6s');
  const [videoResolution, setVideoResolution] = useState<'720p' | '1080p'>('720p');
  const [videoFrameDataUrl, setVideoFrameDataUrl] = useState<string | null>(null);
  const [videoFrameMime, setVideoFrameMime] = useState('image/png');
  const [videoGenerating, setVideoGenerating] = useState(false);
  const [videoResultUrl, setVideoResultUrl] = useState<string | null>(null);

  // --- 4. Lyria 3 Music Studio State ---
  const [musicPrompt, setMusicPrompt] = useState(
    'Generate a 30-second brooding cinematic synthwave and orchestral brass theme for an obsidian high-tech command citadel, 108 BPM, crisp percussion.',
  );
  const [musicTier, setMusicTier] = useState<'clip' | 'pro'>('clip');
  const [musicImageDataUrl, setMusicImageDataUrl] = useState<string | null>(null);
  const [musicImageMime, setMusicImageMime] = useState('image/jpeg');
  const [musicGenerating, setMusicGenerating] = useState(false);
  const [musicResultUrl, setMusicResultUrl] = useState<string | null>(null);
  const [musicLyrics, setMusicLyrics] = useState('');

  // --- 5. Genie 4 Playable Worlds State ---
  const [geniePrompt, setGeniePrompt] = useState(
    'First-person view walking forward across an illuminated obsidian glass bridge toward a sunlit coastal citadel spire at dawn, footsteps echoing crisply on stone, ocean wind and seabirds in the distance, continuous smooth camera motion.',
  );
  const [genieRefB64, setGenieRefB64] = useState<string | null>(null);
  const [genieStatus, setGenieStatus] = useState<'idle' | 'connecting' | 'live' | 'ended'>('idle');
  const [genieSecondsLeft, setGenieSecondsLeft] = useState(120);
  const [genieSteerText, setGenieSteerText] = useState('');
  const [genieSteeringBusy, setGenieSteeringBusy] = useState(false);
  const [activeKeys, setActiveKeys] = useState<string[]>([]);

  const genieVideoRef = useRef<HTMLVideoElement | null>(null);
  const genieControllerRef = useRef<{
    sendKey: (
      action: 'key_down' | 'key_up',
      input:
        | 'key_w'
        | 'key_a'
        | 'key_s'
        | 'key_d'
        | 'arrow_up'
        | 'arrow_down'
        | 'arrow_left'
        | 'arrow_right',
    ) => Promise<void>;
    steerWorld: (text: string) => Promise<void>;
    stop: () => Promise<void>;
  } | null>(null);
  const heldKeysRef = useRef<Set<string>>(new Set());

  const persistSavedSvgs = (next: SavedSvgAsset[]) => {
    setSavedSvgs(next);
    try {
      localStorage.setItem(SAVED_SVGS_KEY, JSON.stringify(next.slice(0, 12)));
    } catch {
      // ignore quota
    }
  };

  // --- SVG Layer Editor Operations ---
  const handleGenerateSvgLayers = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    setSvgGenerating(true);
    try {
      const res = await fetch('/api/gemini/layers/svg', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: svgPrompt, aspectRatio: svgAspect, thinkingLevel: 'MEDIUM' }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || 'Layered SVG generation failed.');
        return;
      }
      const clean = sanitizeSvg(data.svgMarkup || '');
      setCurrentSvg(clean);
      setSvgPreviewPng(data.previewDataUrl || null);
      setSvgTitle(svgPrompt.slice(0, 56));
      setStatusMessage('Generated editable layered SVG via Nano Banana 3 (v1beta).');
      onRefresh();
    } catch {
      setErrorMessage('Network error contacting /api/gemini/layers/svg.');
    } finally {
      setSvgGenerating(false);
    }
  };

  const handleToggleLayer = (layerIndex: number) => {
    setCurrentSvg((prev) =>
      mutateSvgDocument(prev, (svgEl) => {
        const groups = Array.from(svgEl.children).filter((el) => el.tagName.toLowerCase() === 'g');
        const target = groups[layerIndex];
        if (!target) return;
        const hidden = target.getAttribute('display') === 'none';
        if (hidden) {
          target.removeAttribute('display');
        } else {
          target.setAttribute('display', 'none');
        }
      }),
    );
  };

  const handleMoveLayer = (layerIndex: number, direction: -1 | 1) => {
    setCurrentSvg((prev) =>
      mutateSvgDocument(prev, (svgEl) => {
        const groups = Array.from(svgEl.children).filter((el) => el.tagName.toLowerCase() === 'g');
        const nextIdx = layerIndex + direction;
        if (nextIdx < 0 || nextIdx >= groups.length) return;
        const current = groups[layerIndex];
        const swapWith = groups[nextIdx];
        if (direction === -1) {
          svgEl.insertBefore(current, swapWith);
        } else {
          svgEl.insertBefore(swapWith, current);
        }
      }),
    );
  };

  const handleRecolorLayer = (layerIndex: number, newColor: string) => {
    setCurrentSvg((prev) =>
      mutateSvgDocument(prev, (svgEl) => {
        const groups = Array.from(svgEl.children).filter((el) => el.tagName.toLowerCase() === 'g');
        const target = groups[layerIndex];
        if (!target) return;
        const shapes = target.querySelectorAll('path, rect, circle, polygon, ellipse');
        shapes.forEach((shape) => {
          const curFill = shape.getAttribute('fill');
          if (curFill && curFill !== 'none') {
            shape.setAttribute('fill', newColor);
          } else if (shape.getAttribute('stroke') && shape.getAttribute('stroke') !== 'none') {
            shape.setAttribute('stroke', newColor);
          }
        });
      }),
    );
  };

  const handleEditSvgText = (textIndex: number, value: string) => {
    setCurrentSvg((prev) =>
      mutateSvgDocument(prev, (svgEl) => {
        const texts = Array.from(svgEl.querySelectorAll('text'));
        if (texts[textIndex]) {
          texts[textIndex].textContent = value;
        }
      }),
    );
  };

  const handleDownloadSvg = () => {
    const blob = new Blob([currentSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${svgTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'camelot-layers'}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveSvgLocally = () => {
    const entry: SavedSvgAsset = {
      id: `svg_${Date.now().toString(36)}`,
      title: svgTitle || 'Untitled Layered Vector',
      svg: currentSvg,
      createdAt: new Date().toISOString(),
    };
    persistSavedSvgs([entry, ...savedSvgs]);
    setStatusMessage(`Saved "${entry.title}" to local Camelot-OS studio library.`);
  };

  // --- Photo Studio Handler ---
  const handleGeneratePhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    setPhotoGenerating(true);
    try {
      const res = await fetch('/api/gemini/image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: photoPrompt,
          model: photoModel,
          aspectRatio: photoAspect,
          imageSize: photoSize,
          transparent: photoTransparent,
          referenceImageBase64: photoRefDataUrl || undefined,
          referenceMimeType: photoRefMime,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || 'Image generation failed.');
        return;
      }
      setPhotoResultUrl(data.imageDataUrl);
      setStatusMessage(`Rendered ${photoAspect} image with ${data.model}.`);
      onRefresh();
    } catch {
      setErrorMessage('Network error contacting /api/gemini/image.');
    } finally {
      setPhotoGenerating(false);
    }
  };

  // --- Omni Video Handler ---
  const handleGenerateVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    if (videoMode === 'image' && !videoFrameDataUrl) {
      setErrorMessage('Upload a starting frame image for Image-to-Video mode.');
      return;
    }
    setVideoGenerating(true);
    try {
      const res = await fetch('/api/gemini/video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: videoPrompt,
          aspectRatio: videoAspect,
          duration: videoDuration,
          resolution: videoResolution,
          imageBase64: videoMode === 'image' ? videoFrameDataUrl : undefined,
          imageMimeType: videoFrameMime,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || 'Video generation failed.');
        return;
      }
      setVideoResultUrl(data.videoDataUrl);
      setStatusMessage(`Rendered ${data.duration} ${data.resolution} (${data.aspectRatio}) clip via Omni 1.2 Flash.`);
      onRefresh();
    } catch {
      setErrorMessage('Network error contacting /api/gemini/video.');
    } finally {
      setVideoGenerating(false);
    }
  };

  // --- Lyria Music Handler ---
  const handleGenerateMusic = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    setMusicGenerating(true);
    try {
      const res = await fetch('/api/gemini/music', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: musicPrompt,
          tier: musicTier,
          imageBase64: musicImageDataUrl || undefined,
          imageMimeType: musicImageMime,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || 'Lyria music generation failed.');
        return;
      }
      setMusicResultUrl(data.audioDataUrl);
      setMusicLyrics(data.lyrics || '');
      setStatusMessage(`Composed ${musicTier === 'pro' ? 'full track' : '30s clip'} via ${data.model}.`);
      onRefresh();
    } catch {
      setErrorMessage('Network error contacting /api/gemini/music.');
    } finally {
      setMusicGenerating(false);
    }
  };

  // --- Genie 4 Playable Worlds Lifecycle ---
  const stopGenieWorld = useCallback(async () => {
    const ctrl = genieControllerRef.current;
    genieControllerRef.current = null;
    heldKeysRef.current.clear();
    setActiveKeys([]);
    if (ctrl) {
      await ctrl.stop();
    }
    setGenieStatus('idle');
    setGenieSecondsLeft(120);
  }, []);

  // Strict session.complete() cleanup on unmount
  useEffect(() => {
    return () => {
      const ctrl = genieControllerRef.current;
      genieControllerRef.current = null;
      if (ctrl) {
        void ctrl.stop();
      }
    };
  }, []);

  // 120-second session cap countdown while live
  useEffect(() => {
    if (genieStatus !== 'live') return;
    const timer = window.setInterval(() => {
      setGenieSecondsLeft((prev) => {
        if (prev <= 1) {
          void stopGenieWorld();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [genieStatus, stopGenieWorld]);

  // WASD & Arrow key capture while Genie 4 is live
  useEffect(() => {
    if (genieStatus !== 'live') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (!GENIE_KEYS.has(e.code) || e.repeat) return;
      e.preventDefault();
      const mapped = CODE_TO_GENIE[e.code];
      if (!mapped || !genieControllerRef.current) return;
      heldKeysRef.current.add(e.code);
      setActiveKeys(Array.from(heldKeysRef.current));
      void genieControllerRef.current.sendKey('key_down', mapped);
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (!GENIE_KEYS.has(e.code)) return;
      const mapped = CODE_TO_GENIE[e.code];
      if (!mapped || !genieControllerRef.current) return;
      heldKeysRef.current.delete(e.code);
      setActiveKeys(Array.from(heldKeysRef.current));
      void genieControllerRef.current.sendKey('key_up', mapped);
    };

    const handleBlur = () => {
      if (!genieControllerRef.current) return;
      for (const code of heldKeysRef.current) {
        const mapped = CODE_TO_GENIE[code];
        if (mapped) void genieControllerRef.current.sendKey('key_up', mapped);
      }
      heldKeysRef.current.clear();
      setActiveKeys([]);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [genieStatus]);

  const handleLaunchGenieWorld = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    setGenieStatus('connecting');
    try {
      const res = await fetch('/api/gemini/genie/session', { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data.interactionId || !data.authToken) {
        setErrorMessage(data.error || 'Failed to mint ephemeral Genie 4 session token.');
        setGenieStatus('idle');
        return;
      }

      const clientAi = new GoogleGenAI({
        apiKey: data.authToken,
        apiVersion: 'v1beta',
      });

      const session = await (clientAi.interactions as unknown as {
        connect: (
          id: string,
          opts: { transport: 'webrtc' },
        ) => Promise<{
          transport: { setVideoElement: (el: HTMLVideoElement) => void };
          receive: () => AsyncIterable<{ event_type?: string; error?: { message?: string } }>;
          send: (payload: unknown) => Promise<void>;
          complete: () => Promise<void>;
          detach: () => void;
        }>;
      }).connect(data.interactionId, { transport: 'webrtc' });

      if (genieVideoRef.current) {
        session.transport.setVideoElement(genieVideoRef.current);
      }

      const ended = (async () => {
        try {
          for await (const event of session.receive()) {
            if (event.event_type === 'error') {
              setErrorMessage(event.error?.message || 'Genie 4 world stream reported an error.');
              setGenieStatus('ended');
            } else if (event.event_type === 'interaction.completed') {
              setGenieStatus('ended');
            }
          }
        } catch (err) {
          setErrorMessage(err instanceof Error ? err.message : String(err));
          setGenieStatus('ended');
        }
      })();

      const worldSetupPayload: Record<string, unknown> = {
        event_type: 'world_setup',
        world_prompt: { text: geniePrompt.trim() },
      };
      if (genieRefB64) {
        worldSetupPayload.reference_image = {
          mime_type: 'image/jpeg',
          data: genieRefB64,
        };
      }
      await session.send(worldSetupPayload);

      let cooldownUntil = 0;
      genieControllerRef.current = {
        sendKey: async (action, input) => {
          await session.send({ event_type: 'user_action', action, input });
        },
        steerWorld: async (text: string) => {
          if (Date.now() < cooldownUntil) return;
          cooldownUntil = Date.now() + 2000;
          for (let i = 0; i < 10; i++) {
            await session.send(text);
            await new Promise((r) => setTimeout(r, 150));
          }
        },
        stop: async () => {
          try {
            await session.complete();
            await ended;
          } catch {
            session.detach();
          }
        },
      };

      setGenieSecondsLeft(120);
      setGenieStatus('live');
      setStatusMessage('Connected to Genie 4 live WebRTC 720p world. Use WASD & Arrow keys to explore.');
      onRefresh();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to establish Genie 4 WebRTC session.',
      );
      setGenieStatus('idle');
    }
  };

  const handleSteerGenie = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!genieSteerText.trim() || !genieControllerRef.current) return;
    setGenieSteeringBusy(true);
    try {
      await genieControllerRef.current.steerWorld(genieSteerText.trim());
      setGenieSteerText('');
    } finally {
      setGenieSteeringBusy(false);
    }
  };

  const TABS: Array<{ id: StudioTab; label: string; caption: string; icon: typeof Layers }> = [
    { id: 'layers', label: 'Editable SVG Layers', caption: 'Nano Banana 3', icon: Layers },
    { id: 'photo', label: 'Image Studio', caption: 'Flash / Nano Banana 3', icon: ImageIcon },
    { id: 'video', label: 'Omni Video Studio', caption: 'Text & Image → Video', icon: Film },
    { id: 'music', label: 'Lyria 3 Music', caption: 'Clip & Full Tracks', icon: Music },
    { id: 'genie', label: 'Genie 4 Worlds', caption: 'WebRTC Playable 720p', icon: Gamepad2 },
  ];

  return (
    <div className="space-y-6">
      <WorkspaceHeaderBanner
        compact
        kicker="Knights & 3D Studio · Generative Media & Playable Worlds"
        title="Creative Media, Editable Layers & Genie 4 Worlds"
        description="Generate DOM-editable Nano Banana 3 layered SVGs, high-fidelity imagery, Omni 1.2 Flash text/image videos, Lyria 3 soundtracks, and real-time WebRTC Genie 4 interactive worlds."
      />

      {/* Mode Switcher */}
      <div className="flex flex-wrap gap-1.5 border-b border-white/10 pb-3" role="tablist">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setActiveTab(tab.id);
                setErrorMessage(null);
              }}
              className={`flex items-center gap-2 px-3.5 py-2 text-xs font-medium border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#121924] text-white border-[#d4af37]/55'
                  : 'bg-[#0a0e15] text-neutral-400 border-white/10 hover:text-white hover:border-white/20'
              }`}
            >
              <Icon className="w-3.5 h-3.5" style={{ color: active ? '#d4af37' : '#737b8a' }} />
              <span>{tab.label}</span>
              <span className="hidden sm:inline font-mono text-[10px] text-neutral-500">
                · {tab.caption}
              </span>
            </button>
          );
        })}
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-3 border border-rose-500/40 bg-rose-950/25 px-4 py-3 text-sm text-rose-200"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{errorMessage}</span>
        </div>
      )}
      {statusMessage && (
        <div
          aria-live="polite"
          className="flex items-start gap-3 border border-emerald-500/40 bg-emerald-950/20 px-4 py-3 text-sm text-emerald-200"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* TAB 1: EDITABLE SVG LAYERS */}
      {activeTab === 'layers' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-8 space-y-4">
            <form
              onSubmit={handleGenerateSvgLayers}
              className="border border-white/10 bg-[#0b1017]/95 p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-mono uppercase tracking-[0.16em] text-[#d4af37]">
                  Nano Banana 3 · SVG Layering (v1beta)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentSvg(sanitizeSvg(STARTER_CREST_SVG));
                      setSvgTitle('Camelot-OS Sovereign Crest (Editable Template)');
                      setSvgPreviewPng(null);
                    }}
                    className="px-2.5 py-1 text-[11px] font-mono border border-white/15 bg-[#121924] text-neutral-300 hover:text-white cursor-pointer"
                  >
                    Reset Starter Crest
                  </button>
                  <select
                    value={svgAspect}
                    onChange={(e) => setSvgAspect(e.target.value)}
                    aria-label="SVG Aspect Ratio"
                    className="bg-[#080b10] border border-white/15 px-2 py-1 text-xs font-mono text-neutral-200"
                  >
                    <option value="16:9">16:9</option>
                    <option value="1:1">1:1</option>
                    <option value="4:3">4:3</option>
                    <option value="3:4">3:4</option>
                    <option value="9:16">9:16</option>
                  </select>
                </div>
              </div>
              <textarea
                rows={2}
                value={svgPrompt}
                onChange={(e) => setSvgPrompt(e.target.value)}
                placeholder="Describe a poster, diagram, emblem, or UI illustration with distinct semantic layers..."
                className="w-full bg-[#080b10] border border-white/15 px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-[#d4af37]/60"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-[11px] font-mono text-neutral-500">
                  Sanitized via DOMPurify · Toggle &amp; reorder &lt;g&gt; layers, edit &lt;text&gt;, restyle fills, export .svg
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSaveSvgLocally}
                    className="px-3 py-2 text-xs font-medium border border-white/15 bg-[#121924] hover:bg-[#1a2433] text-neutral-100 cursor-pointer"
                  >
                    Save Local
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadSvg}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-white/15 bg-[#121924] hover:bg-[#1a2433] text-neutral-100 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-[#d4af37]" />
                    Export .SVG
                  </button>
                  <button
                    type="submit"
                    disabled={svgGenerating}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] disabled:opacity-60 cursor-pointer"
                  >
                    {svgGenerating ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    Generate Layers
                  </button>
                </div>
              </div>
            </form>

            {/* Interactive SVG Viewport */}
            <div className="border border-white/10 bg-[#070a0f] p-4 space-y-3">
              <div className="flex items-center justify-between text-xs font-mono text-neutral-400">
                <span className="truncate">{svgTitle}</span>
                <span className="tabular-nums">
                  {svgLayers.length} Layers · {svgTexts.length} Text Nodes
                </span>
              </div>
              <div
                className="w-full min-h-[340px] flex items-center justify-center border border-white/10 bg-[#05070b] p-3 overflow-auto [&_svg]:max-w-full [&_svg]:max-h-[460px] [&_svg]:h-auto"
                // Safe: currentSvg is strictly sanitized by DOMPurify with SVG profile on every write
                dangerouslySetInnerHTML={{ __html: currentSvg }}
              />
              {svgPreviewPng && (
                <div className="pt-2 border-t border-white/10 flex items-center gap-3">
                  <img
                    src={svgPreviewPng}
                    alt="Nano Banana 3 raster reference preview"
                    className="h-14 w-auto border border-white/15"
                  />
                  <span className="text-[11px] font-mono text-neutral-400">
                    Nano Banana 3 companion PNG preview returned alongside the editable SVG layer stack.
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Layer & Typography Inspector */}
          <div className="xl:col-span-4 space-y-4">
            <div className="border border-white/10 bg-[#0b1017]/95 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono uppercase tracking-[0.16em] text-neutral-300 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[#d4af37]" />
                  SVG &lt;g&gt; Layer Stack
                </span>
                <span className="text-[11px] font-mono text-neutral-500 tabular-nums">
                  {svgLayers.length}
                </span>
              </div>
              {svgLayers.length === 0 ? (
                <div className="text-xs text-neutral-500 py-4">
                  No top-level &lt;g&gt; layers detected in this SVG.
                </div>
              ) : (
                <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                  {svgLayers.map((layer, idx) => (
                    <div
                      key={`${layer.id}-${idx}`}
                      className="flex items-center justify-between gap-2 px-2.5 py-2 border border-white/10 bg-[#080b10]"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <button
                          type="button"
                          onClick={() => handleToggleLayer(idx)}
                          aria-label={`Toggle visibility for ${layer.label}`}
                          className="text-neutral-400 hover:text-white cursor-pointer"
                        >
                          {layer.visible ? (
                            <Eye className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <EyeOff className="w-3.5 h-3.5 text-neutral-600" />
                          )}
                        </button>
                        <span
                          className={`text-xs truncate capitalize ${
                            layer.visible ? 'text-neutral-200' : 'text-neutral-600 line-through'
                          }`}
                        >
                          {layer.label}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <label
                          className="inline-flex items-center cursor-pointer"
                          title="Restyle layer accent color"
                        >
                          <Palette className="w-3 h-3 text-neutral-500 mr-1" />
                          <input
                            type="color"
                            value={layer.fill}
                            onChange={(e) => handleRecolorLayer(idx, e.target.value)}
                            className="w-5 h-5 bg-transparent border-0 cursor-pointer"
                          />
                        </label>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMoveLayer(idx, -1)}
                          aria-label="Move layer down in paint order"
                          className="p-1 text-neutral-400 hover:text-white disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === svgLayers.length - 1}
                          onClick={() => handleMoveLayer(idx, 1)}
                          aria-label="Move layer up in paint order"
                          className="p-1 text-neutral-400 hover:text-white disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Live Typography Editor */}
            <div className="border border-white/10 bg-[#0b1017]/95 p-4 space-y-3">
              <span className="text-xs font-mono uppercase tracking-[0.16em] text-neutral-300 flex items-center gap-1.5">
                <TypeIcon className="w-3.5 h-3.5 text-[#d4af37]" />
                Live &lt;text&gt; Editor
              </span>
              {svgTexts.length === 0 ? (
                <div className="text-xs text-neutral-500">No &lt;text&gt; nodes in current SVG.</div>
              ) : (
                <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                  {svgTexts.map((t) => (
                    <input
                      key={t.index}
                      type="text"
                      value={t.value}
                      onChange={(e) => handleEditSvgText(t.index, e.target.value)}
                      className="w-full bg-[#080b10] border border-white/15 px-2.5 py-1.5 text-xs text-neutral-100 focus:outline-none focus:border-[#d4af37]/60"
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Saved Local SVG Library */}
            {savedSvgs.length > 0 && (
              <div className="border border-white/10 bg-[#0b1017]/95 p-4 space-y-2">
                <span className="text-xs font-mono uppercase tracking-[0.16em] text-neutral-400">
                  Saved Local Layers ({savedSvgs.length})
                </span>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {savedSvgs.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 border border-white/10 bg-[#080b10]"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setCurrentSvg(sanitizeSvg(item.svg));
                          setSvgTitle(item.title);
                        }}
                        className="text-xs text-neutral-200 hover:text-[#d4af37] truncate text-left cursor-pointer"
                      >
                        {item.title}
                      </button>
                      <button
                        type="button"
                        onClick={() => persistSavedSvgs(savedSvgs.filter((s) => s.id !== item.id))}
                        aria-label="Delete saved SVG"
                        className="text-neutral-500 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: IMAGE STUDIO */}
      {activeTab === 'photo' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleGeneratePhoto}
            className="lg:col-span-5 border border-white/10 bg-[#0b1017]/95 p-5 space-y-4"
          >
            <div className="text-xs font-mono uppercase tracking-[0.16em] text-[#d4af37]">
              Gemini Image Generation &amp; Editing
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1 text-xs text-neutral-400">
                <span className="font-mono uppercase text-[10px]">Model</span>
                <select
                  value={photoModel}
                  onChange={(e) =>
                    setPhotoModel(
                      e.target.value as 'gemini-3.1-flash-lite-image' | 'gemini-nano-banana-3',
                    )
                  }
                  className="w-full bg-[#080b10] border border-white/15 px-2.5 py-2 text-xs text-neutral-100"
                >
                  <option value="gemini-3.1-flash-lite-image">Flash Lite Image (Standard)</option>
                  <option value="gemini-nano-banana-3">Nano Banana 3 (Pro / 4K)</option>
                </select>
              </label>
              <label className="space-y-1 text-xs text-neutral-400">
                <span className="font-mono uppercase text-[10px]">Aspect Ratio</span>
                <select
                  value={photoAspect}
                  onChange={(e) => setPhotoAspect(e.target.value)}
                  className="w-full bg-[#080b10] border border-white/15 px-2.5 py-2 text-xs text-neutral-100"
                >
                  <option value="16:9">16:9 Landscape</option>
                  <option value="1:1">1:1 Square</option>
                  <option value="9:16">9:16 Portrait</option>
                  <option value="4:3">4:3 Classic</option>
                  <option value="21:9">21:9 Ultrawide</option>
                </select>
              </label>
            </div>

            {photoModel === 'gemini-nano-banana-3' && (
              <div className="flex flex-wrap items-center justify-between gap-3 border border-white/10 bg-[#080b10] p-3">
                <label className="flex items-center gap-2 text-xs text-neutral-300">
                  <span className="font-mono text-[10px] uppercase text-neutral-500">Size</span>
                  <select
                    value={photoSize}
                    onChange={(e) => setPhotoSize(e.target.value as '1K' | '2K' | '4K')}
                    className="bg-[#0d1219] border border-white/15 px-2 py-1 text-xs"
                  >
                    <option value="1K">1K</option>
                    <option value="2K">2K</option>
                    <option value="4K">4K</option>
                  </select>
                </label>
                <label className="flex items-center gap-2 text-xs text-neutral-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={photoTransparent}
                    onChange={(e) => setPhotoTransparent(e.target.checked)}
                  />
                  Transparent RGBA PNG
                </label>
              </div>
            )}

            <label className="block space-y-1.5 text-xs text-neutral-400">
              <span className="font-mono uppercase text-[10px]">
                Optional Reference Image (for Editing)
              </span>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-2 px-3 py-2 border border-white/15 bg-[#080b10] hover:border-white/30 text-xs text-neutral-200 cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-[#d4af37]" />
                  {photoRefDataUrl ? 'Replace Image' : 'Upload Base Image'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      setPhotoRefMime(f.type || 'image/png');
                      setPhotoRefDataUrl(await readFileAsDataUrl(f));
                    }}
                  />
                </label>
                {photoRefDataUrl && (
                  <button
                    type="button"
                    onClick={() => setPhotoRefDataUrl(null)}
                    className="text-xs text-neutral-400 hover:text-rose-300 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            </label>

            <textarea
              rows={4}
              value={photoPrompt}
              onChange={(e) => setPhotoPrompt(e.target.value)}
              className="w-full bg-[#080b10] border border-white/15 px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-[#d4af37]/60"
            />

            <button
              type="submit"
              disabled={photoGenerating}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] disabled:opacity-60 cursor-pointer"
            >
              {photoGenerating ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ImageIcon className="w-4 h-4" />
              )}
              {photoRefDataUrl ? 'Edit Image' : 'Generate Image'}
            </button>
          </form>

          <div className="lg:col-span-7 border border-white/10 bg-[#070a0f] p-5 flex flex-col justify-between min-h-[380px]">
            {photoResultUrl ? (
              <div className="space-y-3">
                <img
                  src={photoResultUrl}
                  alt="Generated studio output"
                  className="w-full max-h-[440px] object-contain border border-white/10 bg-[#05070b]"
                />
                <div className="flex justify-end">
                  <a
                    href={photoResultUrl}
                    download="camelot-studio-image.png"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-white/15 bg-[#121924] text-neutral-100 hover:border-[#d4af37]/50"
                  >
                    <Download className="w-3.5 h-3.5 text-[#d4af37]" />
                    Download PNG
                  </a>
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center text-neutral-500 space-y-2">
                <ImageIcon className="w-8 h-8 text-neutral-600" />
                <p className="text-xs font-mono">
                  Render an architectural concept or upload a base image to edit live.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: OMNI 1.2 FLASH VIDEO STUDIO */}
      {activeTab === 'video' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleGenerateVideo}
            className="lg:col-span-5 border border-white/10 bg-[#0b1017]/95 p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono uppercase tracking-[0.16em] text-[#d4af37]">
                Omni 1.2 Flash Video Studio
              </span>
              <div className="flex border border-white/15 bg-[#080b10]">
                <button
                  type="button"
                  onClick={() => setVideoMode('text')}
                  className={`px-2.5 py-1 text-[11px] font-mono cursor-pointer ${
                    videoMode === 'text' ? 'bg-[#d4af37] text-[#080b10] font-semibold' : 'text-neutral-400'
                  }`}
                >
                  Text → Video
                </button>
                <button
                  type="button"
                  onClick={() => setVideoMode('image')}
                  className={`px-2.5 py-1 text-[11px] font-mono cursor-pointer ${
                    videoMode === 'image' ? 'bg-[#d4af37] text-[#080b10] font-semibold' : 'text-neutral-400'
                  }`}
                >
                  Image → Video
                </button>
              </div>
            </div>

            {videoMode === 'image' && (
              <div className="space-y-2 border border-white/10 bg-[#080b10] p-3">
                <label className="inline-flex items-center gap-2 px-3 py-2 border border-white/15 bg-[#121924] text-xs text-neutral-200 cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-[#d4af37]" />
                  {videoFrameDataUrl ? 'Change Starting Frame' : 'Upload Starting Frame'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      setVideoFrameMime(f.type || 'image/png');
                      setVideoFrameDataUrl(await readFileAsDataUrl(f));
                    }}
                  />
                </label>
                {videoFrameDataUrl && (
                  <img
                    src={videoFrameDataUrl}
                    alt="Starting frame"
                    className="h-24 w-auto border border-white/15"
                  />
                )}
              </div>
            )}

            <div className="grid grid-cols-3 gap-2">
              <label className="space-y-1 text-xs text-neutral-400">
                <span className="font-mono uppercase text-[10px]">Aspect</span>
                <select
                  value={videoAspect}
                  onChange={(e) => setVideoAspect(e.target.value as '16:9' | '9:16')}
                  className="w-full bg-[#080b10] border border-white/15 px-2 py-2 text-xs text-neutral-100"
                >
                  <option value="16:9">16:9</option>
                  <option value="9:16">9:16</option>
                </select>
              </label>
              <label className="space-y-1 text-xs text-neutral-400">
                <span className="font-mono uppercase text-[10px]">Duration</span>
                <select
                  value={videoDuration}
                  onChange={(e) => setVideoDuration(e.target.value)}
                  className="w-full bg-[#080b10] border border-white/15 px-2 py-2 text-xs text-neutral-100"
                >
                  <option value="5s">5s</option>
                  <option value="6s">6s</option>
                  <option value="10s">10s</option>
                  <option value="15s">15s</option>
                </select>
              </label>
              <label className="space-y-1 text-xs text-neutral-400">
                <span className="font-mono uppercase text-[10px]">Resolution</span>
                <select
                  value={videoResolution}
                  onChange={(e) => setVideoResolution(e.target.value as '720p' | '1080p')}
                  className="w-full bg-[#080b10] border border-white/15 px-2 py-2 text-xs text-neutral-100"
                >
                  <option value="720p">720p</option>
                  <option value="1080p">1080p</option>
                </select>
              </label>
            </div>

            <textarea
              rows={4}
              value={videoPrompt}
              onChange={(e) => setVideoPrompt(e.target.value)}
              placeholder="Describe camera movement, lighting, and physical motion..."
              className="w-full bg-[#080b10] border border-white/15 px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-[#d4af37]/60"
            />

            <button
              type="submit"
              disabled={videoGenerating}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] disabled:opacity-60 cursor-pointer"
            >
              {videoGenerating ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Film className="w-4 h-4" />
              )}
              {videoGenerating
                ? 'Rendering Video (up to 2 min)…'
                : videoMode === 'image'
                  ? 'Animate Frame with Omni 1.2 Flash'
                  : 'Generate Video with Omni 1.2 Flash'}
            </button>
          </form>

          <div className="lg:col-span-7 border border-white/10 bg-[#070a0f] p-5 flex flex-col justify-between min-h-[380px]">
            {videoResultUrl ? (
              <div className="space-y-3">
                <video
                  src={videoResultUrl}
                  controls
                  loop
                  playsInline
                  className="w-full max-h-[440px] border border-white/10 bg-black"
                />
                <div className="flex justify-end">
                  <a
                    href={videoResultUrl}
                    download="camelot-omni-video.mp4"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-white/15 bg-[#121924] text-neutral-100"
                  >
                    <Download className="w-3.5 h-3.5 text-[#d4af37]" />
                    Download MP4
                  </a>
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center text-neutral-500 space-y-2">
                <Film className="w-8 h-8 text-neutral-600" />
                <p className="text-xs font-mono">
                  Generate 16:9 or 9:16 videos from text or animate a starting frame via gemini-omni-1.2-flash.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: LYRIA 3 MUSIC STUDIO */}
      {activeTab === 'music' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleGenerateMusic}
            className="lg:col-span-5 border border-white/10 bg-[#0b1017]/95 p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono uppercase tracking-[0.16em] text-[#d4af37]">
                Lyria 3 Soundtrack Composer
              </span>
              <div className="flex border border-white/15 bg-[#080b10]">
                <button
                  type="button"
                  onClick={() => setMusicTier('clip')}
                  className={`px-2.5 py-1 text-[11px] font-mono cursor-pointer ${
                    musicTier === 'clip' ? 'bg-[#d4af37] text-[#080b10] font-semibold' : 'text-neutral-400'
                  }`}
                >
                  30s Clip
                </button>
                <button
                  type="button"
                  onClick={() => setMusicTier('pro')}
                  className={`px-2.5 py-1 text-[11px] font-mono cursor-pointer ${
                    musicTier === 'pro' ? 'bg-[#d4af37] text-[#080b10] font-semibold' : 'text-neutral-400'
                  }`}
                >
                  Pro Full Track
                </button>
              </div>
            </div>

            <textarea
              rows={4}
              value={musicPrompt}
              onChange={(e) => setMusicPrompt(e.target.value)}
              placeholder="Specify genre, mood, instrumentation, BPM, and vocal direction..."
              className="w-full bg-[#080b10] border border-white/15 px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-[#d4af37]/60"
            />

            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-2 px-3 py-2 border border-white/15 bg-[#080b10] text-xs text-neutral-200 cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-[#d4af37]" />
                {musicImageDataUrl ? 'Replace Mood Image' : 'Optional Mood Image'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    setMusicImageMime(f.type || 'image/jpeg');
                    setMusicImageDataUrl(await readFileAsDataUrl(f));
                  }}
                />
              </label>
              {musicImageDataUrl && (
                <button
                  type="button"
                  onClick={() => setMusicImageDataUrl(null)}
                  className="text-xs text-neutral-400 hover:text-rose-300 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={musicGenerating}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] disabled:opacity-60 cursor-pointer"
            >
              {musicGenerating ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Music className="w-4 h-4" />
              )}
              {musicGenerating
                ? 'Composing via Lyria 3…'
                : `Compose with ${musicTier === 'pro' ? 'lyria-3-pro-preview' : 'lyria-3-clip-preview'}`}
            </button>
          </form>

          <div className="lg:col-span-7 border border-white/10 bg-[#070a0f] p-5 flex flex-col justify-between min-h-[340px]">
            {musicResultUrl ? (
              <div className="space-y-4">
                <audio src={musicResultUrl} controls className="w-full" />
                {musicLyrics && (
                  <div className="border border-white/10 bg-[#0b1017] p-4 max-h-60 overflow-y-auto">
                    <div className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#d4af37] mb-2">
                      Generated Lyrics &amp; Production Notes
                    </div>
                    <pre className="whitespace-pre-wrap text-xs text-neutral-300 font-sans leading-relaxed">
                      {musicLyrics}
                    </pre>
                  </div>
                )}
                <div className="flex justify-end">
                  <a
                    href={musicResultUrl}
                    download="camelot-lyria-track.mp3"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-white/15 bg-[#121924] text-neutral-100"
                  >
                    <Download className="w-3.5 h-3.5 text-[#d4af37]" />
                    Download Audio
                  </a>
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center text-neutral-500 space-y-2">
                <Music className="w-8 h-8 text-neutral-600" />
                <p className="text-xs font-mono">
                  Compose 30-second cues or full tracks with Lyria 3 directly inside Camelot-OS.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: GENIE 4 PLAYABLE WORLDS */}
      {activeTab === 'genie' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-8 space-y-3">
            <div className="relative border border-white/15 bg-black aspect-video overflow-hidden flex items-center justify-center">
              <video
                ref={genieVideoRef}
                autoPlay
                playsInline
                className="w-full h-full object-cover"
              />
              {genieStatus !== 'live' && (
                <div className="absolute inset-0 bg-[#070a0f]/90 flex flex-col items-center justify-center text-center p-6 space-y-3">
                  <Compass className="w-9 h-9 text-[#d4af37]" />
                  <div className="font-display text-lg font-semibold text-white">
                    Genie 4 Real-Time Interactive World
                  </div>
                  <p className="text-xs text-neutral-400 max-w-md">
                    Streams 720p @ 24 fps steerable video and 48 kHz stereo audio over WebRTC via
                    server-minted ephemeral tokens. Sessions cap at 120 seconds and terminate cleanly
                    via <code className="text-[#d4af37]">session.complete()</code>.
                  </p>
                </div>
              )}

              {genieStatus === 'live' && (
                <div className="absolute top-3 left-3 right-3 flex items-center justify-between pointer-events-none">
                  <div className="px-2.5 py-1 bg-[#080b10]/85 border border-emerald-500/40 font-mono text-[11px] text-emerald-300 tabular-nums">
                    LIVE WEBRTC · {genieSecondsLeft}s REMAINING
                  </div>
                  <div className="px-2.5 py-1 bg-[#080b10]/85 border border-white/15 font-mono text-[11px] text-neutral-300">
                    {activeKeys.length ? `INPUT: ${activeKeys.join(' + ')}` : 'WASD + ARROWS ACTIVE'}
                  </div>
                </div>
              )}
            </div>

            {genieStatus === 'live' && (
              <form onSubmit={handleSteerGenie} className="flex gap-2">
                <input
                  type="text"
                  value={genieSteerText}
                  onChange={(e) => setGenieSteerText(e.target.value)}
                  placeholder="Mid-session steering prompt (e.g., 'Golden storm clouds roll in over the citadel')..."
                  className="flex-1 bg-[#080b10] border border-white/15 px-3 py-2 text-xs text-neutral-100 focus:outline-none focus:border-[#d4af37]/60"
                />
                <button
                  type="submit"
                  disabled={genieSteeringBusy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#121924] border border-[#d4af37]/50 text-[#d4af37] hover:bg-[#d4af37] hover:text-[#080b10] cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  Steer World
                </button>
              </form>
            )}
          </div>

          <div className="xl:col-span-4 border border-white/10 bg-[#0b1017]/95 p-5 space-y-4">
            <div className="text-xs font-mono uppercase tracking-[0.16em] text-[#d4af37]">
              World Setup &amp; Controls
            </div>
            <textarea
              rows={5}
              value={geniePrompt}
              onChange={(e) => setGeniePrompt(e.target.value)}
              disabled={genieStatus === 'live'}
              className="w-full bg-[#080b10] border border-white/15 px-3 py-2 text-xs text-neutral-100 focus:outline-none focus:border-[#d4af37]/60 disabled:opacity-60"
            />
            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 px-3 py-2 border border-white/15 bg-[#080b10] text-xs text-neutral-200 cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-[#d4af37]" />
                {genieRefB64 ? '16:9 Seed Ready (<45KB)' : 'Optional 16:9 Seed Image'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    try {
                      const compressed = await compressImageToGenieJpeg(f);
                      setGenieRefB64(compressed);
                    } catch (err) {
                      setErrorMessage(err instanceof Error ? err.message : 'Seed image compression failed.');
                    }
                  }}
                />
              </label>
              {genieRefB64 && (
                <button
                  type="button"
                  onClick={() => setGenieRefB64(null)}
                  className="text-xs text-neutral-400 hover:text-rose-300 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            {genieStatus === 'live' ? (
              <button
                type="button"
                onClick={() => void stopGenieWorld()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white cursor-pointer"
              >
                <Square className="w-3.5 h-3.5" />
                Stop World &amp; Complete Session
              </button>
            ) : (
              <button
                type="button"
                disabled={genieStatus === 'connecting'}
                onClick={() => void handleLaunchGenieWorld()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] disabled:opacity-60 cursor-pointer"
              >
                {genieStatus === 'connecting' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Play className="w-4 h-4" />
                )}
                {genieStatus === 'connecting' ? 'Minting Token & Connecting…' : 'Launch Playable World'}
              </button>
            )}

            <div className="border-t border-white/10 pt-3 space-y-1.5 text-[11px] font-mono text-neutral-400">
              <div>W / A / S / D — Strafe &amp; Forward Propulsion</div>
              <div>Arrow Keys — Look &amp; Camera Orientation</div>
              <div>Text Steering — 2s cooldown impulse across planner steps</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
