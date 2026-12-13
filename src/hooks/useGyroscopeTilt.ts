import { useCallback, useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';

export type GyroSensorState =
  | 'hardware'
  | 'pointer'
  | 'permission-required'
  | 'denied'
  | 'off';

interface UseGyroscopeTiltOptions {
  maxTiltDeg?: number;
  maxParallaxPx?: number;
  damping?: number;
}

interface DeviceOrientationEventWithPermission {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function getScreenOrientationAngle(): number {
  if (typeof window === 'undefined') return 0;
  if (window.screen?.orientation && typeof window.screen.orientation.angle === 'number') {
    return window.screen.orientation.angle;
  }
  const legacyAngle = (window as unknown as { orientation?: number }).orientation;
  return typeof legacyAngle === 'number' ? legacyAngle : 0;
}

function requiresIosMotionPermission(): boolean {
  if (typeof window === 'undefined' || typeof DeviceOrientationEvent === 'undefined') {
    return false;
  }
  const ctor = DeviceOrientationEvent as unknown as DeviceOrientationEventWithPermission;
  return typeof ctor.requestPermission === 'function';
}

export function useGyroscopeTilt(
  targetRef: RefObject<HTMLElement | null>,
  options: UseGyroscopeTiltOptions = {},
) {
  const maxTiltDeg = options.maxTiltDeg ?? 14;
  const maxParallaxPx = options.maxParallaxPx ?? 8;
  const damping = options.damping ?? 0.14;

  const [enabled, setEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  });

  const [sensorState, setSensorState] = useState<GyroSensorState>(() => {
    if (typeof window === 'undefined') return 'off';
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return 'off';
    return requiresIosMotionPermission() ? 'permission-required' : 'pointer';
  });

  const permissionGrantedRef = useRef<boolean>(!requiresIosMotionPermission());
  const hardwareActiveRef = useRef<boolean>(false);
  const baselineRef = useRef<{ beta: number; gamma: number } | null>(null);
  const latestRawRef = useRef<{ beta: number; gamma: number } | null>(null);

  // Target & smoothed state kept in refs to maintain 60fps with zero React re-renders
  const targetTiltRef = useRef({ rx: 0, ry: 0, gx: 50, gy: 35, go: 0, px: 0, py: 0 });
  const currentTiltRef = useRef({ rx: 0, ry: 0, gx: 50, gy: 35, go: 0, px: 0, py: 0 });

  const recalibrate = useCallback(() => {
    if (latestRawRef.current) {
      baselineRef.current = {
        beta: latestRawRef.current.beta,
        gamma: latestRawRef.current.gamma,
      };
    } else {
      baselineRef.current = null;
    }
    targetTiltRef.current = { rx: 0, ry: 0, gx: 50, gy: 35, go: 0, px: 0, py: 0 };
  }, []);

  const toggleGyro = useCallback(async () => {
    if (enabled && sensorState !== 'permission-required') {
      setEnabled(false);
      setSensorState('off');
      hardwareActiveRef.current = false;
      baselineRef.current = null;
      return;
    }

    if (requiresIosMotionPermission() && !permissionGrantedRef.current) {
      try {
        const ctor = DeviceOrientationEvent as unknown as DeviceOrientationEventWithPermission;
        const result = await ctor.requestPermission?.();
        if (result === 'granted') {
          permissionGrantedRef.current = true;
          baselineRef.current = null;
          setEnabled(true);
          setSensorState('hardware');
        } else {
          setEnabled(true);
          setSensorState('denied');
        }
      } catch {
        setEnabled(true);
        setSensorState('denied');
      }
      return;
    }

    baselineRef.current = null;
    setEnabled(true);
    setSensorState(hardwareActiveRef.current ? 'hardware' : 'pointer');
  }, [enabled, sensorState]);

  useEffect(() => {
    const el = targetRef.current;
    if (!enabled) {
      if (el) {
        el.style.setProperty('--gyro-rx', '0deg');
        el.style.setProperty('--gyro-ry', '0deg');
        el.style.setProperty('--gyro-tz', '0px');
        el.style.setProperty('--gyro-glare-x', '50%');
        el.style.setProperty('--gyro-glare-y', '35%');
        el.style.setProperty('--gyro-glare-o', '0');
        el.style.setProperty('--gyro-px', '0px');
        el.style.setProperty('--gyro-py', '0px');
        el.dataset.gyroSource = 'off';
      }
      return;
    }

    let rafId = 0;

    const handleDeviceOrientation = (event: DeviceOrientationEvent) => {
      if (event.beta === null || event.gamma === null) return;

      const angle = getScreenOrientationAngle();
      let beta = event.beta;
      let gamma = event.gamma;

      // Remap axes cleanly when device is rotated into landscape
      if (angle === 90) {
        const tmp = beta;
        beta = -gamma;
        gamma = tmp;
      } else if (angle === -90 || angle === 270) {
        const tmp = beta;
        beta = gamma;
        gamma = -tmp;
      } else if (angle === 180) {
        beta = -beta;
        gamma = -gamma;
      }

      latestRawRef.current = { beta, gamma };

      if (!baselineRef.current) {
        baselineRef.current = { beta, gamma };
      }

      if (!hardwareActiveRef.current) {
        hardwareActiveRef.current = true;
        setSensorState('hardware');
      }

      const deltaBeta = clamp(beta - baselineRef.current.beta, -28, 28);
      const deltaGamma = clamp(gamma - baselineRef.current.gamma, -28, 28);

      const normX = deltaGamma / 28; // -1..1 left-right
      const normY = deltaBeta / 28; // -1..1 front-back

      const ry = normX * maxTiltDeg;
      const rx = -normY * maxTiltDeg;
      const magnitude = Math.min(1, Math.hypot(normX, normY));

      targetTiltRef.current = {
        rx,
        ry,
        gx: 50 + normX * 42,
        gy: 50 + normY * 42,
        go: 0.14 + magnitude * 0.42,
        px: -normX * maxParallaxPx,
        py: -normY * maxParallaxPx,
      };
    };

    const handleWindowPointerMove = (event: globalThis.PointerEvent) => {
      if (hardwareActiveRef.current) return;
      const vw = window.innerWidth || 1;
      const vh = window.innerHeight || 1;
      const normX = clamp((event.clientX / vw) * 2 - 1, -1, 1);
      const normY = clamp((event.clientY / vh) * 2 - 1, -1, 1);

      // Gentle ambient gyro-like response across the deck on desktop
      const ambientScale = 0.45;
      const ry = normX * maxTiltDeg * ambientScale;
      const rx = -normY * maxTiltDeg * ambientScale;
      const magnitude = Math.min(1, Math.hypot(normX, normY));

      targetTiltRef.current = {
        rx,
        ry,
        gx: 50 + normX * 36,
        gy: 50 + normY * 36,
        go: 0.08 + magnitude * 0.24,
        px: -normX * maxParallaxPx * ambientScale,
        py: -normY * maxParallaxPx * ambientScale,
      };
    };

    const handleWindowPointerLeave = () => {
      if (hardwareActiveRef.current) return;
      targetTiltRef.current = { rx: 0, ry: 0, gx: 50, gy: 35, go: 0, px: 0, py: 0 };
    };

    const handleOrientationChange = () => {
      baselineRef.current = null;
    };

    const canListenGyro =
      typeof DeviceOrientationEvent !== 'undefined' && permissionGrantedRef.current;

    if (canListenGyro) {
      window.addEventListener('deviceorientation', handleDeviceOrientation, { passive: true });
      window.addEventListener('orientationchange', handleOrientationChange);
    }
    window.addEventListener('pointermove', handleWindowPointerMove, { passive: true });
    document.addEventListener('mouseleave', handleWindowPointerLeave);

    const tick = () => {
      const curr = currentTiltRef.current;
      const tgt = targetTiltRef.current;

      curr.rx += (tgt.rx - curr.rx) * damping;
      curr.ry += (tgt.ry - curr.ry) * damping;
      curr.gx += (tgt.gx - curr.gx) * damping;
      curr.gy += (tgt.gy - curr.gy) * damping;
      curr.go += (tgt.go - curr.go) * damping;
      curr.px += (tgt.px - curr.px) * damping;
      curr.py += (tgt.py - curr.py) * damping;

      const node = targetRef.current;
      if (node) {
        node.style.setProperty('--gyro-rx', `${curr.rx.toFixed(2)}deg`);
        node.style.setProperty('--gyro-ry', `${curr.ry.toFixed(2)}deg`);
        node.style.setProperty(
          '--gyro-tz',
          `${(Math.min(1, Math.hypot(curr.rx, curr.ry) / maxTiltDeg) * 10).toFixed(1)}px`,
        );
        node.style.setProperty('--gyro-glare-x', `${curr.gx.toFixed(1)}%`);
        node.style.setProperty('--gyro-glare-y', `${curr.gy.toFixed(1)}%`);
        node.style.setProperty('--gyro-glare-o', curr.go.toFixed(3));
        node.style.setProperty('--gyro-px', `${curr.px.toFixed(2)}px`);
        node.style.setProperty('--gyro-py', `${curr.py.toFixed(2)}px`);
        node.dataset.gyroSource = hardwareActiveRef.current ? 'hardware' : 'pointer';
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      if (canListenGyro) {
        window.removeEventListener('deviceorientation', handleDeviceOrientation);
        window.removeEventListener('orientationchange', handleOrientationChange);
      }
      window.removeEventListener('pointermove', handleWindowPointerMove);
      document.removeEventListener('mouseleave', handleWindowPointerLeave);
    };
  }, [enabled, sensorState, targetRef, maxTiltDeg, maxParallaxPx, damping]);

  return {
    enabled,
    sensorState,
    toggleGyro,
    recalibrate,
  };
}
