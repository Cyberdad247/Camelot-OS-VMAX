import { useEffect, useRef, useState } from 'react';
import type { KickboxAvatarClass, KickboxAvatarState } from '../shared/types.ts';
import { KICKBOX_AVATAR_CLASSES } from '../data/kickboxAvatarArchitecture.ts';
import { KickboxAvatarRendererCore } from './three/kickboxAvatarRenderer.ts';
import type { KickboxAvatarWorkerMessage } from './three/kickboxAvatar.worker.ts';

interface KickboxKnightAvatarHUDProps {
  avatarClass: KickboxAvatarClass;
  state: KickboxAvatarState;
  audioClock?: number;
  viseme?: number;
  forgeHeat?: number;
  size?: number;
  compact?: boolean;
  onClick?: () => void;
}

export function KickboxKnightAvatarHUD({
  avatarClass,
  state,
  audioClock = 0,
  viseme = 0,
  forgeHeat = 0,
  size = 156,
  compact = false,
  onClick,
}: KickboxKnightAvatarHUDProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const fallbackCoreRef = useRef<KickboxAvatarRendererCore | null>(null);
  const lastCursorPostRef = useRef(0);
  const [renderMode, setRenderMode] = useState<'worker' | 'local'>('worker');

  const meta = KICKBOX_AVATAR_CLASSES[avatarClass] ?? KICKBOX_AVATAR_CLASSES.Knight_Cyber;

  // Boot OffscreenCanvas Web Worker on a fresh canvas per effect lifecycle
  // (immune to React StrictMode double-mount InvalidStateError on transferred canvases)
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let fallbackRaf = 0;

    const mountFreshCanvas = (): HTMLCanvasElement => {
      container.replaceChildren();
      const el = document.createElement('canvas');
      el.style.width = `${size}px`;
      el.style.height = `${size}px`;
      el.style.display = 'block';
      el.setAttribute('aria-label', `${meta.name} (${state})`);
      container.appendChild(el);
      canvasRef.current = el;
      return el;
    };

    const startLocalFallback = () => {
      const localCanvas = mountFreshCanvas();
      setRenderMode('local');
      localCanvas.width = Math.max(1, Math.round(size * dpr));
      localCanvas.height = Math.max(1, Math.round(size * dpr));
      const ctx = localCanvas.getContext('2d');
      if (!ctx) return;
      const core = new KickboxAvatarRendererCore();
      core.attach(ctx, size, size, dpr, avatarClass, state);
      fallbackCoreRef.current = core;
      let lastTs = performance.now();
      const loop = (now: number) => {
        const dt = (now - lastTs) / 1000;
        lastTs = now;
        core.stepAndRender(dt);
        fallbackRaf = requestAnimationFrame(loop);
      };
      fallbackRaf = requestAnimationFrame(loop);
    };

    const workerCanvas = mountFreshCanvas();

    if (
      typeof workerCanvas.transferControlToOffscreen === 'function' &&
      typeof Worker !== 'undefined'
    ) {
      try {
        const worker = new Worker(
          new URL('./three/kickboxAvatar.worker.ts', import.meta.url),
          { type: 'module' },
        );
        const offscreen = workerCanvas.transferControlToOffscreen();
        workerRef.current = worker;
        setRenderMode('worker');

        const initMsg: KickboxAvatarWorkerMessage = {
          type: 'INIT',
          canvas: offscreen,
          width: size,
          height: size,
          dpr,
          avatarClass,
          state,
        };
        worker.postMessage(initMsg, [offscreen]);
      } catch {
        startLocalFallback();
      }
    } else {
      startLocalFallback();
    }

    return () => {
      if (fallbackRaf) cancelAnimationFrame(fallbackRaf);
      fallbackCoreRef.current = null;
      if (workerRef.current) {
        const destroyMsg: KickboxAvatarWorkerMessage = { type: 'DESTROY' };
        workerRef.current.postMessage(destroyMsg);
        workerRef.current.terminate();
        workerRef.current = null;
      }
      canvasRef.current = null;
      container.replaceChildren();
    };
    // Mount once per size lifecycle; state updates flow via UPDATE_STATE below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size]);

  // Push live state / class / audioClock / viseme / forgeHeat updates
  useEffect(() => {
    if (canvasRef.current) {
      canvasRef.current.setAttribute('aria-label', `${meta.name} (${state})`);
    }
    if (workerRef.current) {
      const msg: KickboxAvatarWorkerMessage = {
        type: 'UPDATE_STATE',
        state,
        audioClock,
        viseme,
        avatarClass,
        forgeHeat,
      };
      workerRef.current.postMessage(msg);
    } else if (fallbackCoreRef.current) {
      fallbackCoreRef.current.updateState(state, audioClock, viseme, avatarClass, forgeHeat);
    }
  }, [avatarClass, state, audioClock, viseme, forgeHeat, meta.name]);

  // Cursor gaze tracking (throttled ~30Hz)
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastCursorPostRef.current < 32) return;
      lastCursorPostRef.current = now;
      const host = containerRef.current;
      if (!host) return;
      const rect = host.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const nx = Math.max(-1, Math.min(1, (e.clientX - cx) / 280));
      const ny = Math.max(-1, Math.min(1, (e.clientY - cy) / 280));
      if (workerRef.current) {
        const msg: KickboxAvatarWorkerMessage = { type: 'UPDATE_CURSOR', x: nx, y: ny };
        workerRef.current.postMessage(msg);
      } else if (fallbackCoreRef.current) {
        fallbackCoreRef.current.updateCursor(nx, ny);
      }
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    return () => window.removeEventListener('pointermove', handlePointerMove);
  }, []);

  return (
    <div
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className={`border border-white/12 bg-[#080b10] flex flex-col items-center ${
        compact ? 'p-2 gap-1.5' : 'p-3 gap-2.5'
      } ${onClick ? 'cursor-pointer hover:border-[#d4af37]/60 transition-colors' : ''}`}
    >
      <div
        ref={containerRef}
        className="relative flex items-center justify-center"
        style={{ width: size, height: size }}
      />

      <div className="w-full flex items-center justify-between gap-2 border-t border-white/10 pt-1.5 font-mono text-[10px]">
        <div className="min-w-0">
          <div className="text-white font-semibold truncate">{meta.name}</div>
          {!compact && <div className="text-neutral-500 truncate">{meta.title}</div>}
        </div>
        <div className="text-right shrink-0 tabular-nums">
          <div style={{ color: meta.primaryColor }} className="uppercase tracking-wider">
            {state}
          </div>
          {!compact && (
            <div className="text-[9px] text-neutral-500 uppercase">
              {renderMode === 'worker' ? 'Offscreen' : 'Canvas'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
