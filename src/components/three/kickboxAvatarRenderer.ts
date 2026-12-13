import type { KickboxAvatarClass, KickboxAvatarState } from '../../shared/types.ts';

export interface KickboxAvatarTheme {
  primary: string;
  secondary: string;
  accent: string;
  glow: string;
  bgGradientStart: string;
  bgGradientEnd: string;
  title: string;
}

export const KICKBOX_AVATAR_THEMES: Record<KickboxAvatarClass, KickboxAvatarTheme> = {
  Knight_Cyber: {
    primary: '#00F0FF',
    secondary: '#D4AF37',
    accent: '#38BDF8',
    glow: 'rgba(0, 240, 255, 0.42)',
    bgGradientStart: '#07111a',
    bgGradientEnd: '#04070c',
    title: 'SIR_CODEX [CYBER]',
  },
  Knight_Arcane: {
    primary: '#D946EF',
    secondary: '#A855F7',
    accent: '#D4AF37',
    glow: 'rgba(217, 70, 239, 0.42)',
    bgGradientStart: '#140819',
    bgGradientEnd: '#06040a',
    title: 'MERLIN_Ω [ARCANE]',
  },
  Knight_Data: {
    primary: '#10B981',
    secondary: '#D4AF37',
    accent: '#38BDF8',
    glow: 'rgba(16, 185, 129, 0.42)',
    bgGradientStart: '#061510',
    bgGradientEnd: '#040806',
    title: 'SIR_SENTINEL [DATA]',
  },
};

export type AvatarCanvas2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export class KickboxAvatarRendererCore {
  private ctx: AvatarCanvas2D | null = null;
  private width = 180;
  private height = 180;
  private dpr = 1;
  private avatarClass: KickboxAvatarClass = 'Knight_Cyber';
  private state: KickboxAvatarState = 'idle';
  private audioClock = 0;
  private viseme = 0;
  private forgeHeat = 0;

  // Eye tracking & kinematics
  private targetCursorX = 0;
  private targetCursorY = 0;
  private currentEyeX = 0;
  private currentEyeY = 0;

  // Animation counters
  private frameCount = 0;
  private blinkTimer = 0;
  private isBlinking = false;
  private thoughtRotation = 0;
  private ripplePhase = 0;

  attach(
    ctx: AvatarCanvas2D,
    width: number,
    height: number,
    dpr: number,
    avatarClass: KickboxAvatarClass,
    state: KickboxAvatarState,
  ): void {
    this.ctx = ctx;
    this.width = width;
    this.height = height;
    this.dpr = dpr;
    this.avatarClass = avatarClass;
    this.state = state;
  }

  resize(width: number, height: number, dpr: number): void {
    this.width = width;
    this.height = height;
    this.dpr = dpr;
  }

  updateState(
    state: KickboxAvatarState,
    audioClock?: number,
    viseme?: number,
    avatarClass?: KickboxAvatarClass,
    forgeHeat?: number,
  ): void {
    this.state = state;
    if (audioClock !== undefined) this.audioClock = audioClock;
    if (viseme !== undefined) this.viseme = viseme;
    if (avatarClass !== undefined) this.avatarClass = avatarClass;
    if (forgeHeat !== undefined) this.forgeHeat = forgeHeat;
  }

  updateCursor(x: number, y: number): void {
    this.targetCursorX = Math.max(-1, Math.min(1, x));
    this.targetCursorY = Math.max(-1, Math.min(1, y));
  }

  stepAndRender(dtSeconds: number): void {
    const ctx = this.ctx;
    if (!ctx) return;

    const dt = Math.min(0.1, Math.max(0.001, dtSeconds));
    this.frameCount++;

    // Gaze smoothing
    const lerpRate = Math.min(1, dt * 8);
    this.currentEyeX += (this.targetCursorX - this.currentEyeX) * lerpRate;
    this.currentEyeY += (this.targetCursorY - this.currentEyeY) * lerpRate;

    // Natural blink cadence
    this.blinkTimer += dt;
    if (this.isBlinking && this.blinkTimer > 0.14) {
      this.isBlinking = false;
      this.blinkTimer = 0;
    } else if (!this.isBlinking && this.blinkTimer > 3.6 + Math.sin(this.frameCount * 0.1) * 0.9) {
      this.isBlinking = true;
      this.blinkTimer = 0;
    }

    // State motion clocks
    if (this.state === 'thinking') {
      this.thoughtRotation += dt * 1.85;
    } else if (this.state === 'listening' || this.state === 'speaking') {
      this.ripplePhase = (this.ripplePhase + dt * (this.state === 'speaking' ? 3.2 : 1.7)) % (Math.PI * 2);
    }

    const w = this.width * this.dpr;
    const h = this.height * this.dpr;
    const cx = w / 2;
    const cy = h / 2;
    const minDim = Math.min(w, h);
    const theme = KICKBOX_AVATAR_THEMES[this.avatarClass] ?? KICKBOX_AVATAR_THEMES.Knight_Cyber;

    ctx.clearRect(0, 0, w, h);

    // 1. Deep obsidian radial medallion
    const bgGrad = ctx.createRadialGradient(cx, cy, minDim * 0.08, cx, cy, minDim * 0.56);
    bgGrad.addColorStop(0, this.forgeHeat > 0.25 ? '#261408' : theme.bgGradientStart);
    bgGrad.addColorStop(1, theme.bgGradientEnd);
    ctx.fillStyle = bgGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, minDim * 0.48, 0, Math.PI * 2);
    ctx.fill();

    // 2. Clipped technical grid backdrop
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, minDim * 0.47, 0, Math.PI * 2);
    ctx.clip();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
    ctx.lineWidth = 1 * this.dpr;
    const step = 16 * this.dpr;
    for (let x = 0; x < w; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.restore();

    // 3. Arthurian perimeter ring & state ripples
    this.renderAuraRings(ctx, cx, cy, minDim, theme);

    // 4. Main Entity (Spiral of Thought vs Cyber-Knight Helm)
    if (this.state === 'thinking') {
      this.renderThinkingSpiral(ctx, cx, cy, minDim, theme);
    } else {
      this.renderKnightHelm(ctx, cx, cy, minDim, theme);
    }

    // 5. Subtle scanline texture
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
    const scanStep = 4 * this.dpr;
    for (let y = 0; y < h; y += scanStep) {
      ctx.fillRect(0, y, w, 1 * this.dpr);
    }
    ctx.restore();
  }

  private renderAuraRings(
    ctx: AvatarCanvas2D,
    cx: number,
    cy: number,
    minDim: number,
    theme: KickboxAvatarTheme,
  ): void {
    const rBase = minDim * 0.42;
    const ringColor = this.forgeHeat > 0.3 ? '#F59E0B' : theme.primary;
    ctx.save();
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = 1.5 * this.dpr;
    ctx.shadowColor = ringColor;
    ctx.shadowBlur = 8 * this.dpr;
    ctx.beginPath();
    ctx.arc(cx, cy, rBase, 0, Math.PI * 2);
    ctx.stroke();

    // 32 Arthurian radial ticks
    const numTicks = 32;
    for (let i = 0; i < numTicks; i++) {
      const angle =
        (i / numTicks) * Math.PI * 2 + (this.state === 'listening' ? this.ripplePhase * 0.25 : 0);
      const isMajor = i % 4 === 0;
      const tickLen = (isMajor ? 7 : 3.5) * this.dpr;
      const x1 = cx + Math.cos(angle) * (rBase - tickLen);
      const y1 = cy + Math.sin(angle) * (rBase - tickLen);
      const x2 = cx + Math.cos(angle) * rBase;
      const y2 = cy + Math.sin(angle) * rBase;
      ctx.strokeStyle = isMajor ? theme.secondary : 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = (isMajor ? 1.5 : 0.8) * this.dpr;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    // Listening / Speaking acoustic waves
    if (this.state === 'listening' || this.state === 'speaking' || this.forgeHeat > 0.2) {
      const numWaves = 3;
      for (let i = 0; i < numWaves; i++) {
        const offset = (this.ripplePhase + i * ((Math.PI * 2) / numWaves)) % (Math.PI * 2);
        const waveRadius = minDim * 0.24 + (offset / (Math.PI * 2)) * (minDim * 0.22);
        const waveAlpha = Math.max(0, 1 - offset / (Math.PI * 2));
        ctx.strokeStyle =
          this.forgeHeat > 0.2
            ? '#F59E0B'
            : this.state === 'speaking'
              ? theme.primary
              : theme.secondary;
        ctx.globalAlpha = waveAlpha * 0.48;
        ctx.lineWidth = 1.8 * this.dpr;
        ctx.beginPath();
        ctx.arc(cx, cy, waveRadius, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  private renderKnightHelm(
    ctx: AvatarCanvas2D,
    cx: number,
    cy: number,
    minDim: number,
    theme: KickboxAvatarTheme,
  ): void {
    ctx.save();
    const breath = Math.sin(this.frameCount * 0.06) * (1.8 * this.dpr);
    const helmCy = cy + breath;
    const helmRadius = minDim * 0.24;
    const edgeColor = this.forgeHeat > 0.35 ? '#FBBF24' : theme.primary;

    ctx.fillStyle = 'rgba(10, 16, 24, 0.88)';
    ctx.strokeStyle = edgeColor;
    ctx.lineWidth = 2 * this.dpr;
    ctx.shadowColor = this.forgeHeat > 0.35 ? 'rgba(251,191,36,0.55)' : theme.glow;
    ctx.shadowBlur = 12 * this.dpr;

    // Sacred Cyber Helm Polygon
    ctx.beginPath();
    ctx.moveTo(cx, helmCy - helmRadius * 1.24);
    ctx.lineTo(cx + helmRadius * 0.9, helmCy - helmRadius * 0.4);
    ctx.lineTo(cx + helmRadius * 0.8, helmCy + helmRadius * 0.7);
    ctx.lineTo(cx, helmCy + helmRadius * 1.14);
    ctx.lineTo(cx - helmRadius * 0.8, helmCy + helmRadius * 0.7);
    ctx.lineTo(cx - helmRadius * 0.9, helmCy - helmRadius * 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Crown Rune on Forehead
    ctx.strokeStyle = theme.secondary;
    ctx.lineWidth = 1.4 * this.dpr;
    ctx.beginPath();
    ctx.moveTo(cx, helmCy - helmRadius * 1.08);
    ctx.lineTo(cx - helmRadius * 0.34, helmCy - helmRadius * 0.64);
    ctx.lineTo(cx + helmRadius * 0.34, helmCy - helmRadius * 0.64);
    ctx.closePath();
    ctx.stroke();

    // Visor Slot
    const visorWidth = helmRadius * 1.12;
    const visorHeight = helmRadius * 0.32;
    const visorY = helmCy - visorHeight * 0.3;
    ctx.fillStyle = '#030508';
    ctx.strokeStyle = edgeColor;
    ctx.lineWidth = 1 * this.dpr;
    ctx.beginPath();
    ctx.rect(cx - visorWidth / 2, visorY, visorWidth, visorHeight);
    ctx.fill();
    ctx.stroke();

    // Gaze-Tracking Optics
    if (!this.isBlinking) {
      const maxEyeOffset = 7 * this.dpr;
      const eyeX = cx + this.currentEyeX * maxEyeOffset;
      const eyeY = visorY + visorHeight / 2 + this.currentEyeY * (2.6 * this.dpr);
      const eyeSpacing = helmRadius * 0.31;
      const eyeRadius = Math.max(2.2 * this.dpr, helmRadius * 0.085);

      ctx.fillStyle = edgeColor;
      ctx.shadowColor = edgeColor;
      ctx.shadowBlur = 9 * this.dpr;

      ctx.beginPath();
      ctx.arc(eyeX - eyeSpacing, eyeY, eyeRadius, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(eyeX + eyeSpacing, eyeY, eyeRadius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
      ctx.lineWidth = 1 * this.dpr;
      ctx.beginPath();
      ctx.moveTo(eyeX - eyeSpacing, eyeY);
      ctx.lineTo(eyeX + eyeSpacing, eyeY);
      ctx.stroke();
    } else {
      const eyeY = visorY + visorHeight / 2;
      ctx.strokeStyle = edgeColor;
      ctx.lineWidth = 1.2 * this.dpr;
      ctx.beginPath();
      ctx.moveTo(cx - helmRadius * 0.4, eyeY);
      ctx.lineTo(cx + helmRadius * 0.4, eyeY);
      ctx.stroke();
    }

    // Audio-Clock Synchronized Viseme Aperture
    if (this.state === 'speaking') {
      const mouthY = helmCy + helmRadius * 0.56;
      const clockMod = (this.audioClock % 10) / 10;
      const visemeScale = Math.max(0.35, this.viseme || 0.85);
      const speechOpen =
        (Math.sin(this.frameCount * 0.38) * 0.5 + 0.5) * (9 * this.dpr) * visemeScale;
      const mouthWidth = (12 + clockMod * 6) * this.dpr;

      ctx.fillStyle = theme.primary;
      ctx.strokeStyle = theme.secondary;
      ctx.lineWidth = 1.4 * this.dpr;
      ctx.beginPath();
      ctx.ellipse(
        cx,
        mouthY,
        mouthWidth / 2,
        Math.max(1.8 * this.dpr, speechOpen / 2),
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = 1.5 * this.dpr;
      ctx.beginPath();
      ctx.moveTo(cx - helmRadius * 0.45, helmCy + helmRadius * 0.9);
      ctx.lineTo(cx + helmRadius * 0.45, helmCy + helmRadius * 0.9);
      ctx.stroke();
    }

    ctx.restore();
  }

  private renderThinkingSpiral(
    ctx: AvatarCanvas2D,
    cx: number,
    cy: number,
    minDim: number,
    theme: KickboxAvatarTheme,
  ): void {
    ctx.save();
    const spiralRadius = minDim * 0.31;

    ctx.strokeStyle = theme.secondary;
    ctx.lineWidth = 1.4 * this.dpr;
    ctx.shadowColor = theme.secondary;
    ctx.shadowBlur = 12 * this.dpr;
    ctx.beginPath();
    ctx.arc(cx, cy, spiralRadius, 0, Math.PI * 2);
    ctx.stroke();

    // Logarithmic Spiral of Thought
    ctx.translate(cx, cy);
    ctx.rotate(this.thoughtRotation);
    ctx.strokeStyle = theme.primary;
    ctx.lineWidth = 1.8 * this.dpr;
    ctx.shadowColor = theme.primary;
    ctx.shadowBlur = 10 * this.dpr;
    ctx.beginPath();
    const numPoints = 72;
    for (let i = 0; i < numPoints; i++) {
      const angle = 0.16 * i;
      const r = (i / numPoints) * spiralRadius;
      const x = r * Math.cos(angle);
      const y = r * Math.sin(angle);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // 5 Counter-Rotating Arthurian Rune Nodes
    const numRunes = 5;
    for (let k = 0; k < numRunes; k++) {
      const rAngle = (k / numRunes) * Math.PI * 2 - this.thoughtRotation * 1.5;
      const rx = Math.cos(rAngle) * (spiralRadius * 0.7);
      const ry = Math.sin(rAngle) * (spiralRadius * 0.7);
      ctx.fillStyle = theme.accent;
      ctx.beginPath();
      ctx.arc(rx, ry, 3.2 * this.dpr, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}
