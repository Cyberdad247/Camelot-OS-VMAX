import type { KickboxAvatarClass, KickboxAvatarState } from '../../shared/types.ts';
import { KickboxAvatarRendererCore } from './kickboxAvatarRenderer.ts';

export type KickboxAvatarWorkerMessage =
  | {
      type: 'INIT';
      canvas: OffscreenCanvas;
      width: number;
      height: number;
      dpr: number;
      avatarClass: KickboxAvatarClass;
      state: KickboxAvatarState;
    }
  | {
      type: 'UPDATE_STATE';
      state: KickboxAvatarState;
      audioClock?: number;
      viseme?: number;
      avatarClass?: KickboxAvatarClass;
      forgeHeat?: number;
    }
  | { type: 'UPDATE_CURSOR'; x: number; y: number }
  | { type: 'RESIZE'; width: number; height: number; dpr: number }
  | { type: 'DESTROY' };

const core = new KickboxAvatarRendererCore();
let offscreenCanvas: OffscreenCanvas | null = null;
let rafHandle: number | null = null;
let lastTimestamp = 0;

function stopLoop(): void {
  if (rafHandle !== null) {
    cancelAnimationFrame(rafHandle);
    rafHandle = null;
  }
}

function startLoop(): void {
  stopLoop();
  lastTimestamp = performance.now();
  const tick = (now: number) => {
    const dt = (now - lastTimestamp) / 1000;
    lastTimestamp = now;
    core.stepAndRender(dt);
    rafHandle = requestAnimationFrame(tick);
  };
  rafHandle = requestAnimationFrame(tick);
}

const workerScope = self as unknown as {
  onmessage: ((evt: MessageEvent<KickboxAvatarWorkerMessage>) => void) | null;
};

workerScope.onmessage = (evt: MessageEvent<KickboxAvatarWorkerMessage>) => {
  const msg = evt.data;
  switch (msg.type) {
    case 'INIT': {
      offscreenCanvas = msg.canvas;
      offscreenCanvas.width = Math.max(1, Math.round(msg.width * msg.dpr));
      offscreenCanvas.height = Math.max(1, Math.round(msg.height * msg.dpr));
      const ctx = offscreenCanvas.getContext('2d');
      if (ctx) {
        core.attach(ctx, msg.width, msg.height, msg.dpr, msg.avatarClass, msg.state);
        startLoop();
      }
      break;
    }
    case 'UPDATE_STATE': {
      core.updateState(msg.state, msg.audioClock, msg.viseme, msg.avatarClass, msg.forgeHeat);
      break;
    }
    case 'UPDATE_CURSOR': {
      core.updateCursor(msg.x, msg.y);
      break;
    }
    case 'RESIZE': {
      if (offscreenCanvas) {
        offscreenCanvas.width = Math.max(1, Math.round(msg.width * msg.dpr));
        offscreenCanvas.height = Math.max(1, Math.round(msg.height * msg.dpr));
      }
      core.resize(msg.width, msg.height, msg.dpr);
      break;
    }
    case 'DESTROY': {
      stopLoop();
      offscreenCanvas = null;
      break;
    }
  }
};
