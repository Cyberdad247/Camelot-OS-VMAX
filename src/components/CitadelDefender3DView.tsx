import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Pause,
  Play,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { useAssimilationHud } from '../context/AssimilationHudContext.tsx';

type GamePhase = 'title' | 'playing' | 'paused' | 'victory' | 'gameover' | 'studio';
type LightingMood = 'gold' | 'cyan' | 'emerald';
type CameraPreset = 'orbital' | 'bastion' | 'hero';

const BEST_SCORE_KEY = 'camelot_citadel_defender_best_v1';

const LIGHTING_PRESETS: Record<
  LightingMood,
  { key: number; fill: number; rim: number; bg: number; fog: number; core: number; label: string }
> = {
  gold: {
    key: 0xffe4a8,
    fill: 0x3b82f6,
    rim: 0xd4af37,
    bg: 0x070a10,
    fog: 0x070a10,
    core: 0xd4af37,
    label: 'Obsidian Gold',
  },
  cyan: {
    key: 0xcffafe,
    fill: 0x6366f1,
    rim: 0x38bdf8,
    bg: 0x050912,
    fog: 0x050912,
    core: 0x38bdf8,
    label: 'Bifrost Cyan',
  },
  emerald: {
    key: 0xd1fae5,
    fill: 0x0ea5e9,
    rim: 0x10b981,
    bg: 0x050c0b,
    fog: 0x050c0b,
    core: 0x10b981,
    label: 'Emerald Siege',
  },
};

function createSfxEngine() {
  let ctx: AudioContext | null = null;
  const ensure = () => {
    if (!ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) ctx = new AudioCtx();
    }
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume();
    }
    return ctx;
  };

  const playTone = (
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    gainPeak: number,
  ) => {
    const audio = ensure();
    if (!audio) return;
    const now = audio.currentTime;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  };

  return {
    laser: () => playTone(760, 190, 0.13, 'sawtooth', 0.11),
    hit: () => playTone(210, 58, 0.18, 'triangle', 0.16),
    nova: () => {
      playTone(180, 620, 0.34, 'sine', 0.16);
      playTone(90, 42, 0.42, 'triangle', 0.18);
    },
    damage: () => playTone(120, 45, 0.25, 'square', 0.15),
    victory: () => {
      playTone(392, 392, 0.18, 'triangle', 0.13);
      setTimeout(() => playTone(523.25, 523.25, 0.22, 'triangle', 0.13), 120);
      setTimeout(() => playTone(659.25, 783.99, 0.36, 'sine', 0.14), 250);
    },
    dispose: () => {
      if (ctx) {
        void ctx.close();
        ctx = null;
      }
    },
  };
}

function buildCitadelSpireGroup(accentColor: number): {
  group: THREE.Group;
  crownRing: THREE.Mesh;
  coreCrystal: THREE.Mesh;
  shieldMesh: THREE.Mesh;
} {
  const group = new THREE.Group();

  const obsidianMat = new THREE.MeshStandardMaterial({
    color: 0x111722,
    metalness: 0.78,
    roughness: 0.28,
  });
  const slateMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.6,
    roughness: 0.4,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    metalness: 0.92,
    roughness: 0.18,
    emissive: accentColor,
    emissiveIntensity: 0.25,
  });
  const crystalMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 1.4,
    metalness: 0.2,
    roughness: 0.1,
  });

  // 1. Stepped octagonal foundation plinth
  const baseLower = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.3, 0.45, 8), slateMat);
  baseLower.position.y = 0.22;
  group.add(baseLower);

  const baseUpper = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.5, 0.4, 8), obsidianMat);
  baseUpper.position.y = 0.65;
  group.add(baseUpper);

  // 2. Central tapered obsidian citadel tower
  const towerCore = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.45, 3.6, 8), obsidianMat);
  towerCore.position.y = 2.6;
  group.add(towerCore);

  // 3. Four structural armored buttresses around spire
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2 + Math.PI / 4;
    const buttress = new THREE.Mesh(new THREE.BoxGeometry(0.42, 2.7, 0.72), slateMat);
    buttress.position.set(Math.cos(angle) * 1.32, 1.8, Math.sin(angle) * 1.32);
    buttress.rotation.y = -angle;
    group.add(buttress);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.5, 0.78), goldMat);
    trim.position.set(Math.cos(angle) * 1.38, 1.85, Math.sin(angle) * 1.38);
    trim.rotation.y = -angle;
    group.add(trim);
  }

  // 4. Upper spire finial & glowing sovereign core crystal
  const crownRing = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.08, 12, 36), goldMat);
  crownRing.position.y = 3.7;
  crownRing.rotation.x = Math.PI / 2;
  group.add(crownRing);

  const coreCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), crystalMat);
  coreCrystal.position.y = 5.05;
  group.add(coreCrystal);

  // 5. Semi-transparent perimeter energy barrier halo
  const shieldMesh = new THREE.Mesh(
    new THREE.SphereGeometry(3.45, 24, 18),
    new THREE.MeshBasicMaterial({
      color: accentColor,
      wireframe: true,
      transparent: true,
      opacity: 0.08,
    }),
  );
  shieldMesh.position.y = 2.4;
  group.add(shieldMesh);

  return { group, crownRing, coreCrystal, shieldMesh };
}

function buildKnightTurretGroup(accentColor: number): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x162032,
    metalness: 0.8,
    roughness: 0.25,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    metalness: 0.9,
    roughness: 0.2,
    emissive: accentColor,
    emissiveIntensity: 0.5,
  });

  const body = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 1), hullMat);
  body.scale.set(1.1, 0.7, 1.3);
  g.add(body);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.05, 8, 24), trimMat);
  ring.rotation.x = Math.PI / 2;
  g.add(ring);

  const barrelL = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.8, 8), trimMat);
  barrelL.rotation.x = Math.PI / 2;
  barrelL.position.set(-0.22, 0.04, 0.45);
  g.add(barrelL);

  const barrelR = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.8, 8), trimMat);
  barrelR.rotation.x = Math.PI / 2;
  barrelR.position.set(0.22, 0.04, 0.45);
  g.add(barrelR);

  return g;
}

function buildRogueDroneGroup(elite: boolean): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: elite ? 0x3b0764 : 0x1f2937,
    metalness: 0.72,
    roughness: 0.3,
  });
  const eyeColor = elite ? 0xf97316 : 0xf43f5e;
  const glowMat = new THREE.MeshStandardMaterial({
    color: eyeColor,
    emissive: eyeColor,
    emissiveIntensity: 1.5,
    roughness: 0.15,
  });

  const chassis = new THREE.Mesh(new THREE.DodecahedronGeometry(elite ? 0.62 : 0.46, 0), bodyMat);
  g.add(chassis);

  const eye = new THREE.Mesh(new THREE.SphereGeometry(elite ? 0.26 : 0.2, 12, 10), glowMat);
  eye.position.z = elite ? 0.48 : 0.36;
  g.add(eye);

  const rotor = new THREE.Mesh(
    new THREE.TorusGeometry(elite ? 0.86 : 0.66, 0.055, 8, 24),
    glowMat,
  );
  rotor.rotation.x = Math.PI / 2;
  g.add(rotor);

  const finL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 0.28), bodyMat);
  finL.position.set(-0.55, 0, -0.1);
  finL.rotation.z = 0.25;
  g.add(finL);

  const finR = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 0.28), bodyMat);
  finR.position.set(0.55, 0, -0.1);
  finR.rotation.z = -0.25;
  g.add(finR);

  return g;
}

interface ActiveDrone {
  id: number;
  group: THREE.Group;
  hp: number;
  maxHp: number;
  speed: number;
  elite: boolean;
  hitFlash: number;
}

interface ImpactBurst {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
}

interface LaserBeam {
  line: THREE.Line;
  age: number;
  maxAge: number;
}

export const CitadelDefender3DView: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [phase, setPhase] = useState<GamePhase>('title');
  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState<number>(() => {
    try {
      return Number(localStorage.getItem(BEST_SCORE_KEY) || 0) || 0;
    } catch {
      return 0;
    }
  });
  const [wave, setWave] = useState(1);
  const [integrity, setIntegrity] = useState(100);
  const [combo, setCombo] = useState(0);
  const [novaCharge, setNovaCharge] = useState(100);
  const [muted, setMuted] = useState(false);

  // Studio Dock controls
  const [dockOpen, setDockOpen] = useState(false);
  const [lightingMood, setLightingMood] = useState<LightingMood>('gold');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('orbital');
  const [autoRotate, setAutoRotate] = useState(true);
  const [wireframeMode, setWireframeMode] = useState(false);
  const [softwareWebGl, setSoftwareWebGl] = useState(false);

  // Mutable refs for 60fps Three.js game loop (avoid React closure staleness)
  const phaseRef = useRef<GamePhase>(phase);
  const mutedRef = useRef<boolean>(muted);
  const autoRotateRef = useRef<boolean>(autoRotate);
  const scoreRef = useRef(0);
  const waveRef = useRef(1);
  const integrityRef = useRef(100);
  const comboRef = useRef(0);
  const novaChargeRef = useRef(100);
  const bestScoreRef = useRef(bestScore);
  const { dispatchAssimilation } = useAssimilationHud();
  const dispatchAssimRef = useRef(dispatchAssimilation);
  useEffect(() => {
    dispatchAssimRef.current = dispatchAssimilation;
  }, [dispatchAssimilation]);

  const actionsRef = useRef<{
    startGame: () => void;
    triggerNova: () => void;
    applyMood: (mood: LightingMood) => void;
    applyCamera: (preset: CameraPreset) => void;
    applyWireframe: (enabled: boolean) => void;
  } | null>(null);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  const updateBestScore = useCallback((nextScore: number) => {
    if (nextScore > bestScoreRef.current) {
      bestScoreRef.current = nextScore;
      setBestScore(nextScore);
      try {
        localStorage.setItem(BEST_SCORE_KEY, String(nextScore));
      } catch {
        // ignore storage quota
      }
    }
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const sfx = createSfxEngine();

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });

    const handleContextLost = (ev: Event) => {
      ev.preventDefault();
    };
    canvas.addEventListener('webglcontextlost', handleContextLost);

    // Software WebGL detection per threejs skill guidelines
    const gl = renderer.getContext();
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = debugInfo ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL)) : '';
    const isSoftwareGl = /swiftshader|llvmpipe|software|angle.*swiftshader/i.test(rendererStr);
    setSoftwareWebGl(isSoftwareGl);

    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth || 960, container.clientHeight || 580, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = new THREE.Scene();
    const initialPreset = LIGHTING_PRESETS.gold;
    scene.background = new THREE.Color(initialPreset.bg);
    scene.fog = new THREE.FogExp2(initialPreset.fog, 0.024);

    // PMREM Studio Environment reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTex = pmrem.fromScene(roomEnv, 0.04).texture;
    scene.environment = envTex;

    const camera = new THREE.PerspectiveCamera(
      48,
      (container.clientWidth || 960) / (container.clientHeight || 580),
      0.1,
      140,
    );
    camera.position.set(0, 11.5, 16.5);

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 7;
    controls.maxDistance = 30;
    controls.maxPolarAngle = Math.PI / 2.15;
    controls.target.set(0, 2.2, 0);

    // Three-point studio lighting
    const hemiLight = new THREE.HemisphereLight(0xcbd5e1, 0x0f172a, 0.65);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(initialPreset.key, 2.2);
    keyLight.position.set(10, 18, 12);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
    }
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(initialPreset.fill, 0.9);
    fillLight.position.set(-12, 8, -10);
    scene.add(fillLight);

    const rimLight = new THREE.PointLight(initialPreset.rim, 18, 32, 1.5);
    rimLight.position.set(0, 6.2, 0);
    scene.add(rimLight);

    // Tactical obsidian ground platform & concentric defense grid
    const floorGroup = new THREE.Group();
    const floorDisk = new THREE.Mesh(
      new THREE.CylinderGeometry(16, 16.4, 0.3, 48),
      new THREE.MeshStandardMaterial({ color: 0x0b1018, metalness: 0.7, roughness: 0.45 }),
    );
    floorDisk.position.y = -0.15;
    floorDisk.receiveShadow = !isSoftwareGl;
    floorGroup.add(floorDisk);

    const gridHelper = new THREE.PolarGridHelper(15.5, 12, 6, 48, 0x334155, 0x1e293b);
    gridHelper.position.y = 0.02;
    floorGroup.add(gridHelper);
    scene.add(floorGroup);

    // Build Citadel Spire composite assembly
    const citadel = buildCitadelSpireGroup(initialPreset.core);
    scene.add(citadel.group);

    // Build 3 orbiting Knight Defense Turrets
    const turrets: THREE.Group[] = [];
    for (let i = 0; i < 3; i++) {
      const t = buildKnightTurretGroup(initialPreset.core);
      scene.add(t);
      turrets.push(t);
    }

    // Starfield dust particles
    const starCount = isSoftwareGl ? 140 : 320;
    const starGeo = new THREE.BufferGeometry();
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 18 + Math.random() * 28;
      const theta = Math.random() * Math.PI * 2;
      starPositions[i * 3] = Math.cos(theta) * r;
      starPositions[i * 3 + 1] = 2 + Math.random() * 18;
      starPositions[i * 3 + 2] = Math.sin(theta) * r;
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xd4af37,
      size: 0.14,
      transparent: true,
      opacity: 0.55,
    });
    const starField = new THREE.Points(starGeo, starMat);
    scene.add(starField);

    // Dynamic Gameplay Entities
    const drones: ActiveDrone[] = [];
    const bursts: ImpactBurst[] = [];
    const beams: LaserBeam[] = [];
    let nextDroneId = 1;
    let spawnTimer = 0;
    let spawnedThisWave = 0;
    let killedThisWave = 0;
    let hitstopTimer = 0;
    let shakeIntensity = 0;
    const MAX_WAVES = 5;

    const clearEntities = () => {
      for (const d of drones) scene.remove(d.group);
      drones.length = 0;
      for (const b of bursts) scene.remove(b.mesh);
      bursts.length = 0;
      for (const l of beams) scene.remove(l.line);
      beams.length = 0;
    };

    const spawnBurst = (pos: THREE.Vector3, color: number, scale = 1) => {
      const mesh = new THREE.Mesh(
        new THREE.RingGeometry(0.18 * scale, 0.36 * scale, 20),
        new THREE.MeshBasicMaterial({
          color,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.92,
        }),
      );
      mesh.position.copy(pos);
      mesh.lookAt(camera.position);
      scene.add(mesh);
      bursts.push({ mesh, age: 0, maxAge: 0.38 });
    };

    const spawnBeam = (from: THREE.Vector3, to: THREE.Vector3, color: number) => {
      const geo = new THREE.BufferGeometry().setFromPoints([from, to]);
      const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.95 });
      const line = new THREE.Line(geo, mat);
      scene.add(line);
      beams.push({ line, age: 0, maxAge: 0.14 });
    };

    const spawnDrone = () => {
      const currentWave = waveRef.current;
      const elite = currentWave >= 2 && Math.random() < 0.25 + currentWave * 0.05;
      const angle = Math.random() * Math.PI * 2;
      const radius = 14.5 + Math.random() * 2.5;
      const group = buildRogueDroneGroup(elite);
      group.position.set(
        Math.cos(angle) * radius,
        2.1 + Math.random() * 2.8,
        Math.sin(angle) * radius,
      );
      const id = nextDroneId++;
      group.userData = { droneId: id };
      group.traverse((child) => {
        child.userData = { droneId: id };
      });
      scene.add(group);
      drones.push({
        id,
        group,
        hp: elite ? 2 : 1,
        maxHp: elite ? 2 : 1,
        speed: (1.55 + currentWave * 0.32) * (elite ? 0.85 : 1.05),
        elite,
        hitFlash: 0,
      });
      spawnedThisWave++;
    };

    const destroyDrone = (idx: number) => {
      const d = drones[idx];
      if (!d) return;
      spawnBurst(d.group.position, d.elite ? 0xf97316 : 0xd4af37, d.elite ? 1.5 : 1.0);
      scene.remove(d.group);
      drones.splice(idx, 1);
      killedThisWave++;

      comboRef.current += 1;
      setCombo(comboRef.current);
      const pts = (d.elite ? 250 : 100) + Math.min(comboRef.current * 25, 250);
      scoreRef.current += pts;
      setScore(scoreRef.current);
      updateBestScore(scoreRef.current);

      novaChargeRef.current = Math.min(100, novaChargeRef.current + (d.elite ? 22 : 14));
      setNovaCharge(novaChargeRef.current);

      hitstopTimer = 0.032;
      shakeIntensity = Math.min(0.45, shakeIntensity + 0.16);
      if (!mutedRef.current) sfx.hit();
      dispatchAssimRef.current({
        kind: 'combat',
        label: d.elite ? 'Elite Drone Intercepted' : 'Drone Intercepted',
        xpBase: d.elite ? 35 : 20,
        shieldDelta: 1,
      });

      const waveTarget = 5 + waveRef.current * 3;
      if (killedThisWave >= waveTarget) {
        if (waveRef.current >= MAX_WAVES) {
          setPhase('victory');
          if (!mutedRef.current) sfx.victory();
          dispatchAssimRef.current({
            kind: 'combat',
            label: 'Citadel Siege Victory!',
            xpBase: 120,
            shieldDelta: 15,
          });
        } else {
          const clearedWave = waveRef.current;
          waveRef.current += 1;
          setWave(waveRef.current);
          spawnedThisWave = 0;
          killedThisWave = 0;
          spawnTimer = 1.0;
          integrityRef.current = Math.min(100, integrityRef.current + 12);
          setIntegrity(integrityRef.current);
          dispatchAssimRef.current({
            kind: 'combat',
            label: `Wave ${clearedWave} Cleared`,
            xpBase: 75,
            shieldDelta: 8,
          });
        }
      }
    };

    const triggerNova = () => {
      if (phaseRef.current !== 'playing' || novaChargeRef.current < 100) return;
      novaChargeRef.current = 0;
      setNovaCharge(0);
      spawnBurst(new THREE.Vector3(0, 2.4, 0), 0x38bdf8, 4.5);
      shakeIntensity = 0.5;
      hitstopTimer = 0.05;
      if (!mutedRef.current) sfx.nova();
      dispatchAssimRef.current({
        kind: 'combat',
        label: 'Aegis Nova Burst',
        xpBase: 45,
        shieldDelta: 6,
      });

      for (let i = drones.length - 1; i >= 0; i--) {
        destroyDrone(i);
      }
    };

    const startGame = () => {
      clearEntities();
      scoreRef.current = 0;
      waveRef.current = 1;
      integrityRef.current = 100;
      comboRef.current = 0;
      novaChargeRef.current = 100;
      spawnedThisWave = 0;
      killedThisWave = 0;
      spawnTimer = 0.5;
      setScore(0);
      setWave(1);
      setIntegrity(100);
      setCombo(0);
      setNovaCharge(100);
      setPhase('playing');
    };

    const applyMood = (mood: LightingMood) => {
      const p = LIGHTING_PRESETS[mood];
      scene.background = new THREE.Color(p.bg);
      scene.fog = new THREE.FogExp2(p.fog, 0.024);
      keyLight.color.setHex(p.key);
      fillLight.color.setHex(p.fill);
      rimLight.color.setHex(p.rim);
      (citadel.coreCrystal.material as THREE.MeshStandardMaterial).color.setHex(p.core);
      (citadel.coreCrystal.material as THREE.MeshStandardMaterial).emissive.setHex(p.core);
      (citadel.shieldMesh.material as THREE.MeshBasicMaterial).color.setHex(p.core);
    };

    const applyCamera = (preset: CameraPreset) => {
      if (preset === 'orbital') {
        camera.position.set(0, 11.5, 16.5);
        controls.target.set(0, 2.2, 0);
      } else if (preset === 'bastion') {
        camera.position.set(11.5, 5.2, 11.5);
        controls.target.set(0, 2.8, 0);
      } else {
        camera.position.set(-7.5, 3.2, 9.5);
        controls.target.set(0, 3.6, 0);
      }
      controls.update();
    };

    const applyWireframe = (enabled: boolean) => {
      citadel.group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh && obj !== citadel.shieldMesh) {
          const mat = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial;
          if (mat && 'wireframe' in mat) mat.wireframe = enabled;
        }
      });
    };

    actionsRef.current = { startGame, triggerNova, applyMood, applyCamera, applyWireframe };

    // Raycast click / tap targeting during Playing phase
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const handlePointerDown = (e: PointerEvent) => {
      if (phaseRef.current !== 'playing') return;
      const rect = canvas.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const droneGroups = drones.map((d) => d.group);
      const hits = raycaster.intersectObjects(droneGroups, true);
      if (hits.length === 0) return;

      const hitDroneId = hits[0].object.userData?.droneId as number | undefined;
      if (!hitDroneId) return;
      const idx = drones.findIndex((d) => d.id === hitDroneId);
      if (idx === -1) return;

      const target = drones[idx];
      // Nearest turret fires a beam
      let nearestTurret = turrets[0];
      let minDist = Infinity;
      for (const t of turrets) {
        const dist = t.position.distanceTo(target.group.position);
        if (dist < minDist) {
          minDist = dist;
          nearestTurret = t;
        }
      }
      nearestTurret.lookAt(target.group.position);
      spawnBeam(nearestTurret.position.clone(), target.group.position.clone(), 0xd4af37);
      if (!mutedRef.current) sfx.laser();

      target.hp -= 1;
      target.hitFlash = 0.16;
      if (target.hp <= 0) {
        destroyDrone(idx);
      } else {
        spawnBurst(target.group.position, 0x38bdf8, 0.7);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && phaseRef.current === 'playing') {
        e.preventDefault();
        triggerNova();
      } else if (e.code === 'KeyP' && (phaseRef.current === 'playing' || phaseRef.current === 'paused')) {
        setPhase((prev) => (prev === 'playing' ? 'paused' : 'playing'));
      }
    };

    canvas.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);

    const resizeObserver = new ResizeObserver(() => {
      const w = container.clientWidth || 960;
      const h = container.clientHeight || 580;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });
    resizeObserver.observe(container);

    // 60fps animation loop with clamped dt
    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    const citadelTarget = new THREE.Vector3(0, 2.5, 0);

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(rawDt, 0.05);

      if (hitstopTimer > 0) {
        hitstopTimer -= dt;
        renderer.render(scene, camera);
        return;
      }

      elapsed += dt;

      // Ambient spire animation
      citadel.crownRing.rotation.z = elapsed * 0.45;
      citadel.coreCrystal.rotation.y = elapsed * 1.1;
      citadel.coreCrystal.position.y = 5.05 + Math.sin(elapsed * 2.2) * 0.14;
      citadel.shieldMesh.rotation.y = -elapsed * 0.15;
      starField.rotation.y = elapsed * 0.025;

      // Orbit the 3 Knight Defense Turrets
      turrets.forEach((t, i) => {
        const orbitAngle = elapsed * 0.65 + (i * Math.PI * 2) / 3;
        t.position.set(
          Math.cos(orbitAngle) * 4.4,
          2.7 + Math.sin(elapsed * 2 + i) * 0.25,
          Math.sin(orbitAngle) * 4.4,
        );
        if (drones.length > 0 && phaseRef.current === 'playing') {
          t.lookAt(drones[0].group.position);
        } else {
          t.rotation.y = -orbitAngle;
        }
      });

      // Active gameplay wave loop
      if (phaseRef.current === 'playing') {
        const waveTarget = 5 + waveRef.current * 3;
        spawnTimer -= dt;
        if (spawnTimer <= 0 && spawnedThisWave < waveTarget && drones.length < 7) {
          spawnDrone();
          spawnTimer = Math.max(0.55, 1.85 - waveRef.current * 0.22);
        }

        for (let i = drones.length - 1; i >= 0; i--) {
          const d = drones[i];
          const dir = citadelTarget.clone().sub(d.group.position);
          const dist = dir.length();
          dir.normalize();
          d.group.position.addScaledVector(dir, d.speed * dt);
          d.group.position.y += Math.sin(elapsed * 4 + d.id) * 0.008;
          d.group.lookAt(citadelTarget);

          if (d.hitFlash > 0) {
            d.hitFlash -= dt;
            d.group.scale.setScalar(1.18);
          } else {
            d.group.scale.setScalar(1);
          }

          if (dist < 3.35) {
            // Drone impacts Citadel shield
            spawnBurst(d.group.position, 0xf43f5e, 1.4);
            scene.remove(d.group);
            drones.splice(i, 1);
            comboRef.current = 0;
            setCombo(0);
            const dmg = d.elite ? 22 : 14;
            integrityRef.current = Math.max(0, integrityRef.current - dmg);
            setIntegrity(integrityRef.current);
            shakeIntensity = 0.4;
            if (!mutedRef.current) sfx.damage();
            dispatchAssimRef.current({
              kind: 'shield',
              label: 'Citadel Shield Impact',
              xpBase: 0,
              shieldDelta: -(d.elite ? 12 : 8),
            });

            if (integrityRef.current <= 0) {
              setPhase('gameover');
              break;
            }
          }
        }
      }

      // Animate bursts & beams
      for (let i = bursts.length - 1; i >= 0; i--) {
        const b = bursts[i];
        b.age += dt;
        const t = b.age / b.maxAge;
        b.mesh.scale.setScalar(1 + t * 3.8);
        (b.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - t);
        if (b.age >= b.maxAge) {
          scene.remove(b.mesh);
          b.mesh.geometry.dispose();
          (b.mesh.material as THREE.Material).dispose();
          bursts.splice(i, 1);
        }
      }

      for (let i = beams.length - 1; i >= 0; i--) {
        const l = beams[i];
        l.age += dt;
        (l.line.material as THREE.LineBasicMaterial).opacity = Math.max(0, 1 - l.age / l.maxAge);
        if (l.age >= l.maxAge) {
          scene.remove(l.line);
          l.line.geometry.dispose();
          (l.line.material as THREE.Material).dispose();
          beams.splice(i, 1);
        }
      }

      controls.autoRotate = phaseRef.current !== 'playing' && autoRotateRef.current;
      controls.autoRotateSpeed = 0.7;
      controls.update();

      // Subtle screen shake decay
      if (shakeIntensity > 0.005) {
        camera.position.x += (Math.random() - 0.5) * shakeIntensity;
        camera.position.y += (Math.random() - 0.5) * shakeIntensity * 0.6;
        shakeIntensity *= 0.85;
      }

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      canvas.removeEventListener('pointerdown', handlePointerDown);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      window.removeEventListener('keydown', handleKeyDown);
      clearEntities();
      controls.dispose();
      envTex.dispose();
      roomEnv.dispose();
      pmrem.dispose();
      starGeo.dispose();
      starMat.dispose();
      renderer.dispose();
      sfx.dispose();
    };
  }, [updateBestScore]);

  const handleSelectMood = (mood: LightingMood) => {
    setLightingMood(mood);
    actionsRef.current?.applyMood(mood);
  };

  const handleSelectCamera = (preset: CameraPreset) => {
    setCameraPreset(preset);
    actionsRef.current?.applyCamera(preset);
  };

  const handleToggleWireframe = () => {
    setWireframeMode((prev) => {
      const next = !prev;
      actionsRef.current?.applyWireframe(next);
      return next;
    });
  };

  return (
    <div className="space-y-4">
      {/* Full-Viewport 3D Game & Studio Stage (Zero backdrop-filter over WebGL) */}
      <div
        ref={containerRef}
        className="relative w-full h-[76vh] min-h-[540px] border border-white/15 bg-[#070a10] overflow-hidden select-none"
      >
        <canvas ref={canvasRef} className="block w-full h-full cursor-crosshair" />

        {/* TOP HUD BAR (Playing / Paused / Studio) */}
        {phase !== 'title' && (
          <div className="pointer-events-none absolute top-3 left-3 right-3 flex items-start justify-between gap-3">
            {/* Score & Integrity Cluster */}
            <div className="pointer-events-auto flex flex-wrap items-center gap-3 bg-[#080b10]/92 border border-white/15 px-3.5 py-2 font-mono text-xs">
              {phase === 'studio' ? (
                <span className="text-[#d4af37] uppercase tracking-wider">
                  Three.js Studio Showcase · Drag to Orbit
                </span>
              ) : (
                <>
                  <div>
                    <span className="text-neutral-500 mr-1.5">SCORE</span>
                    <span className="text-white font-semibold tabular-nums">
                      {score.toLocaleString()}
                    </span>
                  </div>
                  <div className="h-3.5 w-px bg-white/15" />
                  <div>
                    <span className="text-neutral-500 mr-1.5">WAVE</span>
                    <span className="text-[#d4af37] font-semibold tabular-nums">{wave}/5</span>
                  </div>
                  <div className="h-3.5 w-px bg-white/15" />
                  <div className="flex items-center gap-1.5">
                    <Shield className="w-3.5 h-3.5 text-emerald-400" />
                    <span
                      className={`font-semibold tabular-nums ${
                        integrity > 45 ? 'text-emerald-300' : 'text-rose-400'
                      }`}
                    >
                      {integrity}%
                    </span>
                  </div>
                  {combo > 1 && (
                    <>
                      <div className="h-3.5 w-px bg-white/15" />
                      <span className="text-cyan-300 font-semibold tabular-nums">x{combo}</span>
                    </>
                  )}
                </>
              )}
            </div>

            {/* Right Controls */}
            <div className="pointer-events-auto flex items-center gap-1.5">
              {phase === 'playing' && (
                <button
                  type="button"
                  disabled={novaCharge < 100}
                  onClick={() => actionsRef.current?.triggerNova()}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono border cursor-pointer ${
                    novaCharge >= 100
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200 hover:bg-cyan-500/35'
                      : 'bg-[#080b10]/90 border-white/10 text-neutral-500 cursor-not-allowed'
                  }`}
                  title="Pulse Nova (Spacebar)"
                >
                  <Zap className="w-3.5 h-3.5" />
                  NOVA {novaCharge}%
                </button>
              )}

              {(phase === 'playing' || phase === 'paused') && (
                <button
                  type="button"
                  onClick={() => setPhase((p) => (p === 'playing' ? 'paused' : 'playing'))}
                  aria-label={phase === 'playing' ? 'Pause game' : 'Resume game'}
                  className="p-2 bg-[#080b10]/92 border border-white/15 text-neutral-200 hover:border-[#d4af37]/60 cursor-pointer"
                >
                  {phase === 'playing' ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                </button>
              )}

              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                className="p-2 bg-[#080b10]/92 border border-white/15 text-neutral-200 hover:border-[#d4af37]/60 cursor-pointer"
              >
                {muted ? <VolumeX className="w-4 h-4 text-neutral-500" /> : <Volume2 className="w-4 h-4 text-[#d4af37]" />}
              </button>

              <button
                type="button"
                onClick={() => {
                  if (phase === 'studio') {
                    setPhase('title');
                  } else {
                    setPhase('studio');
                    setDockOpen(true);
                  }
                }}
                className="px-3 py-2 text-xs font-mono bg-[#080b10]/92 border border-white/15 text-neutral-200 hover:border-[#d4af37]/60 cursor-pointer"
              >
                {phase === 'studio' ? 'Game Menu' : '3D Studio'}
              </button>
            </div>
          </div>
        )}

        {/* TITLE SCREEN OVERLAY WITH BESPOKE SVG TITLE LOCKUP */}
        {phase === 'title' && (
          <div className="absolute inset-0 bg-[#05080e]/78 flex flex-col items-center justify-center p-6 text-center">
            <svg
              viewBox="0 0 420 120"
              className="w-full max-w-md h-auto mb-3"
              role="img"
              aria-label="Citadel Defender 3D"
            >
              <polygon
                points="210,8 232,26 226,56 210,68 194,56 188,26"
                fill="#111827"
                stroke="#d4af37"
                strokeWidth="2.5"
              />
              <polygon points="210,18 216,44 210,58 204,44" fill="#d4af37" />
              <line x1="70" y1="40" x2="174" y2="40" stroke="#d4af37" strokeOpacity="0.45" strokeWidth="1" />
              <line x1="246" y1="40" x2="350" y2="40" stroke="#d4af37" strokeOpacity="0.45" strokeWidth="1" />
              <text
                x="210"
                y="94"
                textAnchor="middle"
                fill="#f8fafc"
                fontFamily="sans-serif"
                fontSize="24"
                fontWeight="700"
                letterSpacing="5"
              >
                CITADEL DEFENDER
              </text>
              <text
                x="210"
                y="114"
                textAnchor="middle"
                fill="#d4af37"
                fontFamily="monospace"
                fontSize="11"
                letterSpacing="4"
              >
                OBSIDIAN SPIRE · THREE.JS TACTICAL 3D
              </text>
            </svg>

            <p className="text-xs text-neutral-300 max-w-md mb-6 leading-relaxed">
              Click or tap incoming rogue drones to lock Knight Turret railguns before they breach
              the Obsidian Spire. Trigger <strong className="text-cyan-300">SPACE</strong> when Nova
              hits 100% to purge the entire orbital perimeter.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => actionsRef.current?.startGame()}
                className="inline-flex items-center gap-2 px-6 py-2.5 text-xs font-semibold uppercase tracking-wider bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] cursor-pointer"
              >
                <Crosshair className="w-4 h-4" />
                Deploy Defense (5 Waves)
              </button>
              <button
                type="button"
                onClick={() => {
                  setPhase('studio');
                  setDockOpen(true);
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium uppercase tracking-wider bg-[#121924] hover:bg-[#1a2433] border border-white/15 text-neutral-100 cursor-pointer"
              >
                <Camera className="w-4 h-4 text-[#d4af37]" />
                Inspect 3D Studio Scene
              </button>
            </div>

            {bestScore > 0 && (
              <div className="mt-5 inline-flex items-center gap-2 font-mono text-xs text-neutral-400">
                <Trophy className="w-3.5 h-3.5 text-[#d4af37]" />
                BEST SCORE: <span className="text-white tabular-nums">{bestScore.toLocaleString()}</span>
              </div>
            )}
          </div>
        )}

        {/* PAUSE / VICTORY / GAMEOVER OVERLAYS */}
        {(phase === 'paused' || phase === 'victory' || phase === 'gameover') && (
          <div className="absolute inset-0 bg-[#05080e]/82 flex flex-col items-center justify-center p-6 text-center space-y-4">
            <div className="font-mono text-xs uppercase tracking-[0.2em] text-[#d4af37]">
              {phase === 'paused'
                ? 'Tactical Simulation Paused'
                : phase === 'victory'
                  ? 'All 5 Waves Neutralized'
                  : 'Citadel Perimeter Breached'}
            </div>
            <div className="font-display text-3xl font-semibold text-white">
              {phase === 'paused'
                ? 'Hold Position'
                : phase === 'victory'
                  ? 'Sovereign Spire Secured'
                  : 'Defense Fallen'}
            </div>
            <div className="font-mono text-sm text-neutral-300 tabular-nums">
              Score: <span className="text-white font-semibold">{score.toLocaleString()}</span> ·
              Best: <span className="text-[#d4af37] font-semibold">{bestScore.toLocaleString()}</span>
            </div>
            <div className="flex items-center gap-3 pt-2">
              {phase === 'paused' && (
                <button
                  type="button"
                  onClick={() => setPhase('playing')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold bg-[#d4af37] text-[#080b10] cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  Resume
                </button>
              )}
              <button
                type="button"
                onClick={() => actionsRef.current?.startGame()}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold bg-[#121924] border border-[#d4af37]/50 text-white hover:bg-[#1a2433] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#d4af37]" />
                {phase === 'paused' ? 'Restart' : 'Play Again'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPhase('studio');
                  setDockOpen(true);
                }}
                className="px-4 py-2.5 text-xs font-mono border border-white/15 bg-[#080b10] text-neutral-300 hover:text-white cursor-pointer"
              >
                Studio View
              </button>
            </div>
          </div>
        )}

        {/* COLLAPSIBLE BOTTOM DOCK FOR THREE.JS STUDIO CONTROLS (ZERO BACKDROP-FILTER) */}
        <div className="absolute bottom-3 left-3 right-3 flex flex-col items-center pointer-events-none">
          <div className="pointer-events-auto bg-[#080b10]/94 border border-white/15 max-w-2xl w-full">
            <button
              type="button"
              onClick={() => setDockOpen((o) => !o)}
              className="w-full px-3.5 py-2 flex items-center justify-between text-[11px] font-mono text-neutral-300 hover:text-white cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#d4af37]" />
                Three.js Studio Dock · ACESFilmic · RoomEnvironment PBR
                {softwareWebGl ? ' · Software GL Safe Mode' : ''}
              </span>
              {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
            </button>

            {dockOpen && (
              <div className="px-3.5 pb-3 pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-[10px] uppercase text-neutral-500 mr-1">
                    Lighting
                  </span>
                  {(['gold', 'cyan', 'emerald'] as LightingMood[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => handleSelectMood(m)}
                      className={`px-2 py-1 text-[11px] font-mono border cursor-pointer ${
                        lightingMood === m
                          ? 'bg-[#121924] text-[#d4af37] border-[#d4af37]/60'
                          : 'bg-[#0b1017] text-neutral-400 border-white/10 hover:text-white'
                      }`}
                    >
                      {LIGHTING_PRESETS[m].label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-[10px] uppercase text-neutral-500 mr-1">
                    Camera
                  </span>
                  {(['orbital', 'bastion', 'hero'] as CameraPreset[]).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => handleSelectCamera(c)}
                      className={`px-2 py-1 text-[11px] font-mono border capitalize cursor-pointer ${
                        cameraPreset === c
                          ? 'bg-[#121924] text-white border-[#d4af37]/60'
                          : 'bg-[#0b1017] text-neutral-400 border-white/10 hover:text-white'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAutoRotate((a) => !a)}
                    className={`px-2 py-1 text-[11px] font-mono border cursor-pointer ${
                      autoRotate
                        ? 'bg-emerald-950/40 text-emerald-300 border-emerald-500/40'
                        : 'bg-[#0b1017] text-neutral-400 border-white/10'
                    }`}
                  >
                    Orbit {autoRotate ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleWireframe}
                    className={`px-2 py-1 text-[11px] font-mono border cursor-pointer ${
                      wireframeMode
                        ? 'bg-cyan-950/40 text-cyan-300 border-cyan-500/40'
                        : 'bg-[#0b1017] text-neutral-400 border-white/10'
                    }`}
                  >
                    Wireframe
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
