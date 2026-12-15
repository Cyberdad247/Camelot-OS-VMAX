import { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import type { RefObject } from 'react';
import type { AgentVideoBrandTheme, AgentVideoProject, AgentVideoScene } from '../shared/types.ts';

export interface AgentIntroVideoStageHandle {
  exportWebm: () => Promise<void>;
}

interface AgentIntroVideoStageProps {
  project: AgentVideoProject;
  mode: 'ambient-intro' | 'studio-preview';
  playing: boolean;
  currentTimeSec: number;
  soundEnabled: boolean;
  onTimeChange?: (nextTimeSec: number, activeSceneIndex: number) => void;
  onPlayingChange?: (playing: boolean) => void;
  onExportProgress?: (state: { active: boolean; pct: number; error?: string }) => void;
  stageRef?: RefObject<AgentIntroVideoStageHandle | null>;
  className?: string;
}

interface ThemePalette {
  bgTop: string;
  bgBottom: string;
  surface: string;
  primary: string;
  secondary: string;
  text: string;
  muted: string;
}

const THEME_PALETTES: Record<AgentVideoBrandTheme, ThemePalette> = {
  'sovereign-gold': {
    bgTop: '#06080d',
    bgBottom: '#0b1019',
    surface: 'rgba(13, 18, 25, 0.84)',
    primary: '#d4af37',
    secondary: '#22d3ee',
    text: '#f8fafc',
    muted: '#94a3b8',
  },
  'excalibur-cyan': {
    bgTop: '#050912',
    bgBottom: '#091526',
    surface: 'rgba(9, 17, 30, 0.84)',
    primary: '#22d3ee',
    secondary: '#d4af37',
    text: '#f8fafc',
    muted: '#94a3b8',
  },
  'openliberty-emerald': {
    bgTop: '#050b09',
    bgBottom: '#0a1813',
    surface: 'rgba(10, 22, 18, 0.84)',
    primary: '#10b981',
    secondary: '#d4af37',
    text: '#f8fafc',
    muted: '#94a3b8',
  },
};

export function computeTotalDuration(scenes: AgentVideoScene[]): number {
  return Math.max(
    1,
    scenes.reduce((acc, s) => acc + Math.max(2, s.durationSec), 0),
  );
}

export function resolveSceneAtTime(
  scenes: AgentVideoScene[],
  timeSec: number,
): { scene: AgentVideoScene; index: number; localTime: number; sceneDuration: number } {
  if (!scenes.length) {
    return {
      scene: {
        id: 'fallback',
        type: 'title',
        kicker: 'Camelot-OS',
        headline: 'Sovereign Citadel',
        body: 'Ready to configure.',
        durationSec: 5,
        transition: 'blur-fade',
        voiceoverLine: '',
      },
      index: 0,
      localTime: 0,
      sceneDuration: 5,
    };
  }
  let elapsed = 0;
  for (let i = 0; i < scenes.length; i++) {
    const dur = Math.max(2, scenes[i].durationSec);
    if (timeSec < elapsed + dur || i === scenes.length - 1) {
      return {
        scene: scenes[i],
        index: i,
        localTime: Math.max(0, Math.min(dur, timeSec - elapsed)),
        sceneDuration: dur,
      };
    }
    elapsed += dur;
  }
  const last = scenes[scenes.length - 1];
  return {
    scene: last,
    index: scenes.length - 1,
    localTime: 0,
    sceneDuration: Math.max(2, last.durationSec),
  };
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  align: CanvasTextAlign = 'center',
) {
  ctx.textAlign = align;
  const words = text.split(/\s+/).filter(Boolean);
  let line = '';
  let curY = y;

  for (let n = 0; n < words.length; n++) {
    const testLine = line ? `${line} ${words[n]}` : words[n];
    const metrics = ctx.measureText(testLine);
    if (metrics.width > maxWidth && n > 0) {
      ctx.fillText(line, x, curY);
      line = words[n];
      curY += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) ctx.fillText(line, x, curY);
}

export function AgentIntroVideoStage({
  project,
  mode,
  playing,
  currentTimeSec,
  soundEnabled,
  onTimeChange,
  onPlayingChange,
  onExportProgress,
  stageRef,
  className = '',
}: AgentIntroVideoStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgVideoRef = useRef<HTMLVideoElement | null>(null);
  const voiceAudioRef = useRef<HTMLAudioElement | null>(null);
  const musicAudioRef = useRef<HTMLAudioElement | null>(null);
  const timeRef = useRef(currentTimeSec);
  const lastReportedSceneRef = useRef(-1);
  const [videoReady, setVideoReady] = useState(false);

  const totalDurationSec = useMemo(() => computeTotalDuration(project.scenes), [project.scenes]);

  // Keep internal ref aligned when external caller scrubs
  useEffect(() => {
    if (Math.abs(timeRef.current - currentTimeSec) > 0.08) {
      timeRef.current = currentTimeSec;
    }
  }, [currentTimeSec]);

  // Sync voiceover & soundtrack audio playback with ducking
  useEffect(() => {
    const voiceEl = voiceAudioRef.current;
    const musicEl = musicAudioRef.current;

    const syncAudio = () => {
      const shouldPlayAudio = playing && soundEnabled;
      const voicePlaying =
        Boolean(voiceEl && project.voiceoverAudioDataUrl && !voiceEl.paused && !voiceEl.ended);

      if (voiceEl && project.voiceoverAudioDataUrl) {
        if (shouldPlayAudio) {
          if (timeRef.current < voiceEl.duration || Number.isNaN(voiceEl.duration)) {
            if (Math.abs(voiceEl.currentTime - timeRef.current) > 0.45) {
              try {
                voiceEl.currentTime = Math.min(timeRef.current, Math.max(0, (voiceEl.duration || 30) - 0.1));
              } catch {
                // ignore seek errors before metadata loads
              }
            }
            if (voiceEl.paused && timeRef.current < (voiceEl.duration || 999)) {
              void voiceEl.play().catch(() => {});
            }
          }
        } else if (!voiceEl.paused) {
          voiceEl.pause();
        }
      }

      if (musicEl && project.soundtrackAudioDataUrl) {
        const targetVol =
          project.duckMusicOnVoice && voicePlaying
            ? Math.max(0.06, project.soundtrackVolume * 0.24)
            : project.soundtrackVolume;
        musicEl.volume = targetVol;
        if (shouldPlayAudio) {
          if (musicEl.paused) {
            void musicEl.play().catch(() => {});
          }
        } else if (!musicEl.paused) {
          musicEl.pause();
        }
      }
    };

    syncAudio();
    const id = window.setInterval(syncAudio, 250);
    return () => window.clearInterval(id);
  }, [
    playing,
    soundEnabled,
    project.voiceoverAudioDataUrl,
    project.soundtrackAudioDataUrl,
    project.duckMusicOnVoice,
    project.soundtrackVolume,
  ]);

  // Pause audio cleanly on unmount
  useEffect(() => {
    return () => {
      voiceAudioRef.current?.pause();
      musicAudioRef.current?.pause();
    };
  }, []);

  // Main 30fps canvas composition render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let lastFrameTs = performance.now();

    const particles = Array.from({ length: 36 }, (_, i) => ({
      x: ((i * 197) % 1280) / 1280,
      y: ((i * 313) % 720) / 720,
      speed: 0.014 + (i % 5) * 0.005,
      size: 1.2 + (i % 3) * 0.9,
      accent: i % 3 === 0,
    }));

    const renderFrame = (now: number) => {
      const dt = Math.min(0.1, (now - lastFrameTs) / 1000);
      lastFrameTs = now;

      if (playing && !prefersReduced) {
        timeRef.current = (timeRef.current + dt) % totalDurationSec;
      }

      const t = timeRef.current;
      const { scene, index: sceneIdx, localTime, sceneDuration } = resolveSceneAtTime(
        project.scenes,
        t,
      );
      if (onTimeChange && (playing || lastReportedSceneRef.current !== sceneIdx)) {
        lastReportedSceneRef.current = sceneIdx;
        onTimeChange(t, sceneIdx);
      }

      const w = canvas.width;
      const h = canvas.height;
      const palette = THEME_PALETTES[project.brandTheme] ?? THEME_PALETTES['sovereign-gold'];

      // 1. Background Base Gradient
      const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
      bgGrad.addColorStop(0, palette.bgTop);
      bgGrad.addColorStop(1, palette.bgBottom);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // 2. Optional Custom B-Roll / Omni Video Composite Layer
      const bgVid = bgVideoRef.current;
      if (
        project.backdropMode === 'custom-video' &&
        project.customVideoUrl &&
        bgVid &&
        videoReady &&
        bgVid.readyState >= 2
      ) {
        ctx.save();
        ctx.globalAlpha = mode === 'ambient-intro' ? 0.42 : 0.62;
        const vidAspect = bgVid.videoWidth / Math.max(1, bgVid.videoHeight);
        const canvasAspect = w / h;
        let dw = w;
        let dh = h;
        let dx = 0;
        let dy = 0;
        if (vidAspect > canvasAspect) {
          dw = h * vidAspect;
          dx = (w - dw) / 2;
        } else {
          dh = w / vidAspect;
          dy = (h - dh) / 2;
        }
        ctx.drawImage(bgVid, dx, dy, dw, dh);
        ctx.restore();

        // Contrast scrim
        const scrim = ctx.createLinearGradient(0, 0, 0, h);
        scrim.addColorStop(0, 'rgba(6, 8, 13, 0.72)');
        scrim.addColorStop(0.5, 'rgba(6, 8, 13, 0.48)');
        scrim.addColorStop(1, 'rgba(6, 8, 13, 0.85)');
        ctx.fillStyle = scrim;
        ctx.fillRect(0, 0, w, h);
      } else {
        // Subtle architectural grid + drifting embers
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
        ctx.lineWidth = 1;
        for (let gx = 0; gx < w; gx += 64) {
          ctx.beginPath();
          ctx.moveTo(gx, 0);
          ctx.lineTo(gx, h);
          ctx.stroke();
        }
        for (let gy = 0; gy < h; gy += 64) {
          ctx.beginPath();
          ctx.moveTo(0, gy);
          ctx.lineTo(w, gy);
          ctx.stroke();
        }

        // Horizon glow arc
        const glow = ctx.createRadialGradient(w / 2, h * 0.62, 40, w / 2, h * 0.62, w * 0.55);
        glow.addColorStop(0, `${palette.primary}1f`);
        glow.addColorStop(0.55, `${palette.secondary}10`);
        glow.addColorStop(1, 'transparent');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, w, h);

        for (const p of particles) {
          const py = ((p.y - t * p.speed) % 1 + 1) % 1;
          const px = p.x + Math.sin(t * 0.8 + p.y * 8) * 0.008;
          ctx.beginPath();
          ctx.arc(px * w, py * h, p.size, 0, Math.PI * 2);
          ctx.fillStyle = p.accent ? palette.secondary : palette.primary;
          ctx.globalAlpha = 0.36;
          ctx.fill();
        }
        ctx.restore();
      }

      // 3. Transition timing progress (first 0.55s of scene)
      const transProgress = easeOutCubic(Math.min(1, localTime / 0.55));

      ctx.save();
      if (scene.transition === 'slide-up') {
        ctx.translate(0, (1 - transProgress) * 34);
        ctx.globalAlpha = transProgress;
      } else if (scene.transition === 'zoom') {
        const scale = 1.07 - transProgress * 0.07;
        ctx.translate(w / 2, h / 2);
        ctx.scale(scale, scale);
        ctx.translate(-w / 2, -h / 2);
        ctx.globalAlpha = transProgress;
      } else {
        ctx.globalAlpha = Math.max(0.25, transProgress);
      }

      // 4. Scene-Specific Visual Graphics
      if (scene.type === 'title') {
        // Heraldic dual rings
        ctx.save();
        ctx.translate(w / 2, h * 0.45);
        ctx.rotate(t * 0.14);
        ctx.strokeStyle = `${palette.primary}55`;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([18, 10, 4, 10]);
        ctx.beginPath();
        ctx.arc(0, 0, 210, 0, Math.PI * 2);
        ctx.stroke();

        ctx.rotate(-t * 0.28);
        ctx.strokeStyle = `${palette.secondary}44`;
        ctx.lineWidth = 1;
        ctx.setLineDash([8, 12]);
        ctx.beginPath();
        ctx.arc(0, 0, 170, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (scene.type === 'demo') {
        // 3-Node Tailscale Mesh Diagram across lower-mid stage
        const nodes = [
          { label: 'CYBERTRONIA', sub: 'Primary Local Host', x: w * 0.24, y: h * 0.64 },
          { label: 'EXCALIBUR S26', sub: 'Tactical Edge Rig', x: w * 0.5, y: h * 0.56 },
          { label: 'CAMELOT-VPS', sub: 'Bifrost Relay Hub', x: w * 0.76, y: h * 0.64 },
        ];

        ctx.save();
        ctx.strokeStyle = `${palette.secondary}70`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(nodes[0].x, nodes[0].y);
        ctx.lineTo(nodes[1].x, nodes[1].y);
        ctx.lineTo(nodes[2].x, nodes[2].y);
        ctx.stroke();

        // Moving packet pulse along edges
        const pulsePos = (t * 0.7) % 1;
        const px =
          pulsePos < 0.5
            ? nodes[0].x + (nodes[1].x - nodes[0].x) * (pulsePos * 2)
            : nodes[1].x + (nodes[2].x - nodes[1].x) * ((pulsePos - 0.5) * 2);
        const py =
          pulsePos < 0.5
            ? nodes[0].y + (nodes[1].y - nodes[0].y) * (pulsePos * 2)
            : nodes[1].y + (nodes[2].y - nodes[1].y) * ((pulsePos - 0.5) * 2);
        ctx.fillStyle = palette.primary;
        ctx.beginPath();
        ctx.arc(px, py, 5, 0, Math.PI * 2);
        ctx.fill();

        for (const n of nodes) {
          ctx.fillStyle = palette.surface;
          ctx.strokeStyle = `${palette.primary}88`;
          ctx.lineWidth = 1.5;
          ctx.fillRect(n.x - 108, n.y - 34, 216, 68);
          ctx.strokeRect(n.x - 108, n.y - 34, 216, 68);

          ctx.fillStyle = palette.primary;
          ctx.font = '600 13px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillText(n.label, n.x, n.y - 4);
          ctx.fillStyle = palette.muted;
          ctx.font = '400 12px "Plus Jakarta Sans", sans-serif';
          ctx.fillText(n.sub, n.x, n.y + 18);
        }
        ctx.restore();
      } else if (scene.type === 'stats') {
        const metrics = scene.metrics?.length
          ? scene.metrics
          : [
              { label: 'Shield Integrity', value: '99.4%' },
              { label: 'Mesh Latency', value: '14 ms' },
              { label: 'Mounted Cartridges', value: '12' },
            ];
        const cardW = 240;
        const gap = 24;
        const startX = w / 2 - (metrics.length * cardW + (metrics.length - 1) * gap) / 2;
        const cardY = h * 0.55;

        metrics.forEach((m, idx) => {
          const cx = startX + idx * (cardW + gap);
          const barFill = easeOutCubic(Math.min(1, (localTime - idx * 0.12) / 0.9));
          ctx.fillStyle = palette.surface;
          ctx.strokeStyle = 'rgba(255,255,255,0.16)';
          ctx.lineWidth = 1;
          ctx.fillRect(cx, cardY, cardW, 108);
          ctx.strokeRect(cx, cardY, cardW, 108);

          ctx.fillStyle = palette.muted;
          ctx.font = '500 12px "JetBrains Mono", monospace';
          ctx.textAlign = 'left';
          ctx.fillText(m.label.toUpperCase(), cx + 18, cardY + 30);

          ctx.fillStyle = palette.text;
          ctx.font = '700 26px "JetBrains Mono", monospace';
          ctx.fillText(m.value, cx + 18, cardY + 66);

          ctx.fillStyle = 'rgba(255,255,255,0.08)';
          ctx.fillRect(cx + 18, cardY + 84, cardW - 36, 5);
          ctx.fillStyle = idx % 2 === 0 ? palette.primary : palette.secondary;
          ctx.fillRect(cx + 18, cardY + 84, (cardW - 36) * Math.max(0.2, barFill * 0.86), 5);
        });
      } else if (scene.type === 'outro') {
        ctx.save();
        ctx.translate(w / 2, h * 0.64);
        const pulse = 1 + Math.sin(t * 3.2) * 0.03;
        ctx.scale(pulse, pulse);
        ctx.strokeStyle = palette.primary;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 62, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = palette.secondary;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, 44, 0, Math.PI * 1.45);
        ctx.stroke();
        ctx.restore();
      }

      // 5. Scene Typography (in studio-preview renders crisp full focal text; in ambient-intro renders subtle atmospheric stage behind Biometric Gate)
      if (mode === 'studio-preview') {
        ctx.fillStyle = palette.primary;
        ctx.font = '600 15px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(scene.kicker.toUpperCase(), w / 2, h * 0.22);

        ctx.fillStyle = palette.text;
        ctx.font = '700 46px "Cinzel", Georgia, serif';
        wrapText(ctx, scene.headline, w / 2, h * 0.31, w * 0.78, 54, 'center');

        ctx.fillStyle = '#cbd5e1';
        ctx.font = '400 20px "Plus Jakarta Sans", sans-serif';
        wrapText(ctx, scene.body, w / 2, h * 0.42, w * 0.68, 28, 'center');
      } else {
        // In ambient-intro mode, push subtle architectural telemetry framing cleanly near edges so center Biometric Gate has clean contrast
        ctx.fillStyle = `${palette.primary}cc`;
        ctx.font = '600 13px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillText(`SCENE 0${sceneIdx + 1} · ${scene.kicker.toUpperCase()}`, 44, h - 94);

        ctx.fillStyle = 'rgba(248, 250, 252, 0.72)';
        ctx.font = '500 15px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(scene.headline, 44, h - 68);
      }

      ctx.restore();

      // 6. Agent Video Toolkit Transition Overlays (first 0.5s of scene)
      if (localTime < 0.5) {
        const p = localTime / 0.5;
        if (scene.transition === 'light-leak') {
          ctx.save();
          const lx = -w * 0.4 + p * w * 1.8;
          const leak = ctx.createLinearGradient(lx - 180, 0, lx + 180, h);
          leak.addColorStop(0, 'transparent');
          leak.addColorStop(0.5, `${palette.primary}44`);
          leak.addColorStop(1, 'transparent');
          ctx.fillStyle = leak;
          ctx.fillRect(0, 0, w, h);
          ctx.restore();
        } else if (scene.transition === 'glitch') {
          ctx.save();
          ctx.fillStyle = `${palette.secondary}35`;
          const sliceY = ((Math.sin(p * 47) + 1) / 2) * h;
          ctx.fillRect(0, sliceY, w, 12);
          ctx.fillStyle = `${palette.primary}30`;
          ctx.fillRect(0, (sliceY + 90) % h, w, 6);
          ctx.restore();
        } else if (scene.transition === 'checkerboard') {
          ctx.save();
          const cols = 8;
          const rows = 5;
          const cw = w / cols;
          const ch = h / rows;
          ctx.fillStyle = palette.bgTop;
          for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
              const threshold = ((r + c) / (rows + cols)) * 0.6;
              if (p < threshold + 0.35) {
                ctx.globalAlpha = Math.max(0, 1 - p * 2.2);
                ctx.fillRect(c * cw, r * ch, cw + 1, ch + 1);
              }
            }
          }
          ctx.restore();
        }
      }

      // 7. Brand Watermark & Vignette Shared Layers
      if (project.showVignette) {
        const vig = ctx.createRadialGradient(w / 2, h / 2, w * 0.25, w / 2, h / 2, w * 0.72);
        vig.addColorStop(0, 'transparent');
        vig.addColorStop(1, 'rgba(3, 5, 9, 0.72)');
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, w, h);
      }

      if (project.showLogoWatermark) {
        ctx.save();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.font = '600 12px "JetBrains Mono", monospace';
        ctx.textAlign = 'right';
        ctx.fillText(project.title.toUpperCase(), w - 36, 44);
        ctx.restore();
      }

      // 8. Synchronized Voiceover Captions
      if (project.showCaptions && scene.voiceoverLine && mode === 'studio-preview') {
        ctx.save();
        ctx.fillStyle = 'rgba(6, 8, 13, 0.78)';
        ctx.fillRect(w * 0.14, h - 78, w * 0.72, 46);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.strokeRect(w * 0.14, h - 78, w * 0.72, 46);
        ctx.fillStyle = '#f8fafc';
        ctx.font = '500 15px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(scene.voiceoverLine.slice(0, 92), w / 2, h - 49);
        ctx.restore();
      }

      // 9. Progress Thin Horizon Hairline at bottom
      const ratio = t / totalDurationSec;
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(0, h - 3, w, 3);
      ctx.fillStyle = palette.primary;
      ctx.fillRect(0, h - 3, w * ratio, 3);

      // Keep local scene duration marker crisp
      void sceneDuration;

      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [project, mode, playing, totalDurationSec, videoReady, onTimeChange]);

  // Real client-side WebM recording from the Canvas composition
  useImperativeHandle(
    stageRef,
    () => ({
      exportWebm: async () => {
        const canvas = canvasRef.current;
        if (!canvas || typeof MediaRecorder === 'undefined') {
          onExportProgress?.({
            active: false,
            pct: 0,
            error: 'Browser MediaRecorder is unavailable for WebM export.',
          });
          return;
        }

        const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
          ? 'video/webm;codecs=vp9'
          : 'video/webm';

        try {
          onExportProgress?.({ active: true, pct: 2 });
          timeRef.current = 0;
          onTimeChange?.(0, 0);
          onPlayingChange?.(true);

          const stream = canvas.captureStream(30);
          const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4_500_000 });
          const chunks: BlobPart[] = [];

          recorder.ondataavailable = (ev) => {
            if (ev.data && ev.data.size > 0) chunks.push(ev.data);
          };

          const finished = new Promise<Blob>((resolve) => {
            recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
          });

          recorder.start(200);

          const exportStart = performance.now();
          const totalMs = totalDurationSec * 1000;
          await new Promise<void>((resolve) => {
            const tick = () => {
              const elapsed = performance.now() - exportStart;
              const pct = Math.min(99, Math.round((elapsed / totalMs) * 100));
              onExportProgress?.({ active: true, pct });
              if (elapsed >= totalMs) {
                resolve();
              } else {
                window.setTimeout(tick, 180);
              }
            };
            tick();
          });

          recorder.stop();
          const blob = await finished;
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${project.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'camelot-intro'}.webm`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          URL.revokeObjectURL(url);

          onExportProgress?.({ active: false, pct: 100 });
        } catch (err) {
          onExportProgress?.({
            active: false,
            pct: 0,
            error: err instanceof Error ? err.message : 'WebM export failed.',
          });
        }
      },
    }),
    [project.title, totalDurationSec, onExportProgress, onTimeChange, onPlayingChange],
  );

  return (
    <div className={`relative w-full h-full overflow-hidden bg-[#06080d] ${className}`}>
      <canvas
        ref={canvasRef}
        width={1280}
        height={720}
        className="w-full h-full object-cover block"
      />

      {project.backdropMode === 'custom-video' && project.customVideoUrl && (
        <video
          ref={bgVideoRef}
          src={project.customVideoUrl}
          autoPlay
          loop
          muted
          playsInline
          crossOrigin="anonymous"
          onCanPlay={() => setVideoReady(true)}
          onError={() => setVideoReady(false)}
          className="hidden"
        />
      )}

      {project.voiceoverAudioDataUrl && (
        <audio ref={voiceAudioRef} src={project.voiceoverAudioDataUrl} preload="auto" />
      )}
      {project.soundtrackAudioDataUrl && (
        <audio ref={musicAudioRef} src={project.soundtrackAudioDataUrl} loop preload="auto" />
      )}
    </div>
  );
}
