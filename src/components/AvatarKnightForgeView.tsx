import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  AudioLines,
  Camera,
  ChevronDown,
  ChevronUp,
  Flame,
  Orbit,
  QrCode,
  RotateCcw,
  Save,
  Shield,
  Sliders,
  Sparkles,
  Volume2,
} from 'lucide-react';
import type {
  ArmorAlloyId,
  AvatarKnightSpec,
  CoreColorId,
  EcosystemSnapshot,
  ForgedKnightArmor,
  GenesisKnightJsonLd,
  HelmStyleId,
  KickboxAvatarClass,
  KickboxAvatarState,
  NodeRecord,
  VoicePersonaId,
  WorkspaceSectionId,
} from '../shared/types.ts';
import { createAvatarKnightAssembly, type KnightAssemblyHandle } from './three/knightBuilder.ts';
import { BRAND_LOGO_IMG, CITADEL_BG_IMG, CROWN_FAVICON_IMG } from '../assets/brandAssets.ts';
import { KNIGHT_ARMOR_ARCHETYPES } from '../data/kickboxAvatarArchitecture.ts';
import { KickboxArmorCruciblePanel } from './KickboxArmorCruciblePanel.tsx';
import { KickboxKnightAvatarHUD } from './KickboxKnightAvatarHUD.tsx';

interface AvatarKnightForgeViewProps {
  snapshot: EcosystemSnapshot;
  onRefresh: () => Promise<void>;
  onNavigate: (view: WorkspaceSectionId) => void;
}

type DockTab = 'armor' | 'helm' | 'orbit' | 'camera';
type CameraPresetId = 'full' | 'helm' | 'core' | 'orbital';

const ALLOY_OPTIONS: Array<{ id: ArmorAlloyId; label: string; swatch: string }> = [
  { id: 'obsidian-steel', label: 'Obsidian Steel', swatch: '#1e2531' },
  { id: 'burnished-gold', label: 'Burnished Gold', swatch: '#c29b38' },
  { id: 'titanium-slate', label: 'Titanium Slate', swatch: '#627084' },
  { id: 'emerald-plate', label: 'Emerald Plate', swatch: '#143d34' },
];

const HELM_OPTIONS: Array<{ id: HelmStyleId; label: string; tag: string }> = [
  { id: 'sovereign', label: 'Sovereign Crown', tag: 'Diadem Crest' },
  { id: 'sentinel', label: 'Sentinel Visor', tag: 'Tactical Ridge' },
  { id: 'archsage', label: 'Arch-Sage Cowl', tag: 'Arcane Hood' },
  { id: 'valkyrie', label: 'Valkyrie Wing', tag: 'Twin Plumes' },
];

const CORE_OPTIONS: Array<{ id: CoreColorId; label: string; swatch: string }> = [
  { id: 'luxora-gold', label: 'Luxora Gold', swatch: '#f0c954' },
  { id: 'emerald-pulse', label: 'Emerald Pulse', swatch: '#10b981' },
  { id: 'crimson-guard', label: 'Crimson Guard', swatch: '#ef4444' },
  { id: 'frost-silver', label: 'Frost Silver', swatch: '#93c5fd' },
];

const CAMERA_PRESETS: Record<
  CameraPresetId,
  { label: string; pos: [number, number, number]; target: [number, number, number] }
> = {
  full: { label: 'Full Knight', pos: [0.4, 2.35, 5.45], target: [0, 1.55, 0] },
  helm: { label: 'Helm Detail', pos: [0.55, 2.95, 2.05], target: [0, 2.75, 0] },
  core: { label: 'Excalibur Core', pos: [1.35, 2.1, 2.75], target: [0.15, 1.85, 0.1] },
  orbital: { label: 'Node Orbit', pos: [0, 4.4, 6.2], target: [0, 1.65, 0] },
};

export function AvatarKnightForgeView({
  snapshot,
  onRefresh,
  onNavigate,
}: AvatarKnightForgeViewProps) {
  const [draftSpec, setDraftSpec] = useState<AvatarKnightSpec>(() => ({
    ...snapshot.nodeShell.avatar,
  }));
  const [dockOpen, setDockOpen] = useState(true);
  const [dockTab, setDockTab] = useState<DockTab>('armor');
  const [explodeAmount, setExplodeAmount] = useState(0);
  const [autoRotate, setAutoRotate] = useState(true);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    snapshot.nodes[0]?.id ?? null,
  );
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [saving, setSaving] = useState(false);
  const [minting, setMinting] = useState(false);
  const [auditioning, setAuditioning] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null);

  // Kickbox Audio Avatar Knight Architecture state (Worker HUD + Crucible Forge + Genesis JSON-LD)
  const [crucibleOpen, setCrucibleOpen] = useState(false);
  const [avatarClass, setAvatarClass] = useState<KickboxAvatarClass>(
    snapshot.nodeShell.avatar.avatarClass || 'Knight_Cyber',
  );
  const [avatarState, setAvatarState] = useState<KickboxAvatarState>('idle');
  const [visemeLevel, setVisemeLevel] = useState(0);
  const [audioClock, setAudioClock] = useState(0);
  const [forgeHeatHud, setForgeHeatHud] = useState(0);

  // Sync draft when server nodeShell profile changes externally (e.g., Passport hydration)
  useEffect(() => {
    setDraftSpec({ ...snapshot.nodeShell.avatar });
    if (snapshot.nodeShell.avatar.avatarClass) {
      setAvatarClass(snapshot.nodeShell.avatar.avatarClass);
    }
  }, [snapshot.nodeShell.updatedAt, snapshot.nodeShell.avatar]);

  // Refs shared with persistent Three.js loop (avoids WebGL teardown on UI edits)
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const assemblyRef = useRef<KnightAssemblyHandle | null>(null);
  const specRef = useRef<AvatarKnightSpec>(draftSpec);
  const nodesRef = useRef<NodeRecord[]>(snapshot.nodes);
  const explodeRef = useRef<number>(explodeAmount);
  const autoRotateRef = useRef<boolean>(autoRotate);
  const selectedNodeIdRef = useRef<string | null>(selectedNodeId);
  const cameraGoalRef = useRef<{
    pos: THREE.Vector3;
    target: THREE.Vector3;
    active: boolean;
  }>({
    pos: new THREE.Vector3(...CAMERA_PRESETS.full.pos),
    target: new THREE.Vector3(...CAMERA_PRESETS.full.target),
    active: false,
  });

  useEffect(() => {
    specRef.current = draftSpec;
    assemblyRef.current?.applySpec(draftSpec);
  }, [draftSpec]);

  useEffect(() => {
    nodesRef.current = snapshot.nodes;
    assemblyRef.current?.syncOrbitNodes(snapshot.nodes);
  }, [snapshot.nodes]);

  useEffect(() => {
    explodeRef.current = explodeAmount;
  }, [explodeAmount]);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    selectedNodeIdRef.current = selectedNodeId;
  }, [selectedNodeId]);

  useEffect(() => {
    assemblyRef.current?.setCognitiveState(avatarState, visemeLevel);
  }, [avatarState, visemeLevel]);

  // Drive live viseme/audioClock ticks whenever speaking mode is active
  useEffect(() => {
    if (avatarState !== 'speaking') {
      setVisemeLevel(0);
      return;
    }
    let tick = 0;
    const timer = window.setInterval(() => {
      tick += 1;
      setAudioClock(tick);
      setVisemeLevel(0.45 + Math.abs(Math.sin(tick * 0.72)) * 0.55);
    }, 85);
    return () => window.clearInterval(timer);
  }, [avatarState]);

  const handleForgePhysicsChange = useCallback((heat: number, impactPulse: number) => {
    setForgeHeatHud(heat);
    assemblyRef.current?.setForgePhysics(heat, impactPulse);
  }, []);

  const handleEquipForgedArmor = useCallback((armor: ForgedKnightArmor) => {
    setDraftSpec((prev) => ({
      ...prev,
      armorAlloy: armor.armorAlloy,
      helmStyle: armor.helmStyle,
      coreColor: armor.coreColor,
      archetypeId: armor.archetypeId,
      sigil: armor.sigil,
      visor: armor.visor,
      kineticDef: armor.kineticDef,
      elementalRes: armor.elementalRes,
      weightKg: armor.weightKg,
      enchantment: armor.enchantment,
      provenanceHash: armor.hash,
    }));
    setNotice({
      tone: 'ok',
      text: `Equipped ${armor.title} (${armor.kineticDef}% Kinetic Def · ${armor.hash}) onto 3D Knight.`,
    });
  }, []);

  const handleLoadGenesisKnight = useCallback((gk: GenesisKnightJsonLd) => {
    const archetype =
      KNIGHT_ARMOR_ARCHETYPES.find((a) => a.id === gk.archetypeId) ?? KNIGHT_ARMOR_ARCHETYPES[0];
    setAvatarClass(gk.avatarClass);
    setDraftSpec((prev) => ({
      ...prev,
      name: gk.name,
      callsign: gk.knight_id,
      division: gk.division,
      voicePersonaId: gk.voicePersonaId,
      armorAlloy: archetype.armorAlloy,
      helmStyle: archetype.helmStyle,
      coreColor: archetype.coreColor,
      archetypeId: archetype.id,
      avatarClass: gk.avatarClass,
      sigil: archetype.sigil,
      visor: archetype.visor,
      kineticDef: archetype.kineticDef,
      elementalRes: archetype.elementalRes,
      weightKg: archetype.weightKg,
      enchantment: archetype.enchantment,
      emblemCode: gk.knight_id,
    }));
    setNotice({
      tone: 'ok',
      text: `Mounted Kickbox Genesis JSON-LD Knight ${gk.knight_id} (${gk.name} · ${gk.logic_framework}).`,
    });
  }, []);

  const applyCameraPreset = (presetId: CameraPresetId) => {
    const preset = CAMERA_PRESETS[presetId];
    cameraGoalRef.current.pos.set(...preset.pos);
    cameraGoalRef.current.target.set(...preset.target);
    cameraGoalRef.current.active = true;
  };

  // Single persistent Three.js lifecycle
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      // Detect software WebGL strictly for rendering cost scaling
      const probeCanvas = document.createElement('canvas');
      const probeGl =
        probeCanvas.getContext('webgl2') ||
        (probeCanvas.getContext('webgl') as WebGLRenderingContext | null);
      if (!probeGl) {
        setWebglUnavailable(true);
        return;
      }
      const debugExt = probeGl.getExtension('WEBGL_debug_renderer_info');
      const gpuName = debugExt
        ? String(probeGl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL) || '')
        : '';
      const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpuName);

      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: false,
        powerPreference: isSoftwareGl ? 'low-power' : 'high-performance',
      });
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.shadowMap.enabled = !isSoftwareGl;
      if (renderer.shadowMap.enabled) {
        renderer.shadowMap.type = THREE.PCFShadowMap;
      }

      const width = Math.max(320, container.clientWidth);
      const height = Math.max(360, container.clientHeight);
      renderer.setSize(width, height, false);
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';
      container.replaceChildren(renderer.domElement);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x080b10);
      scene.fog = new THREE.FogExp2(0x080b10, 0.042);

      // Studio IBL via RoomEnvironment on all GPUs so metallic armor has crisp specular highlights
      const pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      const envRT = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = envRT.texture;
      scene.environmentIntensity = 0.85;
      roomEnv.dispose();
      pmrem.dispose();

      // 3-Point Obsidian Spire Studio Rig
      const hemiLight = new THREE.HemisphereLight(0xb8cbe8, 0x0c1119, 0.65);
      scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.35);
      keyLight.position.set(4.5, 7.2, 5.4);
      keyLight.castShadow = !isSoftwareGl;
      if (keyLight.castShadow) {
        keyLight.shadow.mapSize.set(1024, 1024);
        keyLight.shadow.camera.near = 1;
        keyLight.shadow.camera.far = 18;
        keyLight.shadow.camera.left = -4;
        keyLight.shadow.camera.right = 4;
        keyLight.shadow.camera.top = 5;
        keyLight.shadow.camera.bottom = -2;
        keyLight.shadow.bias = -0.0005;
      }
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0x88b4e8, 1.35);
      rimLight.position.set(-5.2, 4.2, -4.6);
      scene.add(rimLight);

      // Subtle architectural Spire floor grid disc
      const floorDisc = new THREE.Mesh(
        new THREE.CircleGeometry(6.5, 48),
        new THREE.MeshStandardMaterial({
          color: 0x090d14,
          metalness: 0.45,
          roughness: 0.68,
        }),
      );
      floorDisc.rotation.x = -Math.PI / 2;
      floorDisc.receiveShadow = !isSoftwareGl;
      scene.add(floorDisc);

      const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 45);
      camera.position.set(...CAMERA_PRESETS.full.pos);
      camera.layers.enable(1);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.set(...CAMERA_PRESETS.full.target);
      controls.enableDamping = true;
      controls.dampingFactor = 0.06;
      controls.enablePan = false;
      controls.minDistance = 2.0;
      controls.maxDistance = 9.5;
      controls.maxPolarAngle = Math.PI * 0.49;
      controls.minPolarAngle = 0.25;
      controls.autoRotate = autoRotateRef.current;
      controls.autoRotateSpeed = 0.85;
      controls.update();

      // Cancel scripted camera transition immediately when user interacts
      const handleControlStart = () => {
        cameraGoalRef.current.active = false;
      };
      controls.addEventListener('start', handleControlStart);

      // Build procedural composite 3D Avatar Knight + Orbiting Hardware Nodes
      const assembly = createAvatarKnightAssembly(
        specRef.current,
        nodesRef.current,
        renderer.capabilities.getMaxAnisotropy(),
        !isSoftwareGl,
      );
      assemblyRef.current = assembly;
      scene.add(assembly.root);

      // Raycasting on layer 1 for clickable orbiting hardware nodes
      const raycaster = new THREE.Raycaster();
      raycaster.layers.set(1);
      const pointer = new THREE.Vector2();
      let pointerDownPos = { x: 0, y: 0 };

      const onPointerDown = (e: PointerEvent) => {
        pointerDownPos = { x: e.clientX, y: e.clientY };
      };
      const onPointerUp = (e: PointerEvent) => {
        const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
        if (dist > 6 || !renderer) return; // drag, not click
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(assembly.orbitGroup.children, true);
        const firstHit = hits.find((h) => typeof h.object.userData?.nodeId === 'string');
        if (firstHit) {
          const hitId = firstHit.object.userData.nodeId as string;
          setSelectedNodeId(hitId);
          setDockTab('orbit');
          setDockOpen(true);
        }
      };
      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointerup', onPointerUp);

      // WebGL context loss/restore guard
      const onContextLost = (e: Event) => {
        e.preventDefault();
        setWebglUnavailable(true);
      };
      const onContextRestored = () => {
        setWebglUnavailable(false);
      };
      renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);
      renderer.domElement.addEventListener('webglcontextrestored', onContextRestored, false);

      // Responsive ResizeObserver
      const resizeObserver = new ResizeObserver((entries) => {
        if (!renderer) return;
        for (const entry of entries) {
          const w = Math.max(320, Math.floor(entry.contentRect.width));
          const h = Math.max(360, Math.floor(entry.contentRect.height));
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h, false);
        }
      });
      resizeObserver.observe(container);

      // GPU-paced software-WebGL helper
      const glCtx = renderer.getContext();
      const gl2 = glCtx instanceof WebGL2RenderingContext ? glCtx : null;
      let stopped = false;
      let rafId = 0;
      let timeoutId = 0;

      const scheduleAfterDraw = (fn: () => void) => {
        if (stopped) return;
        if (!isSoftwareGl) {
          rafId = window.requestAnimationFrame(fn);
          return;
        }
        const fence = gl2?.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
        const wait = () => {
          if (stopped) return;
          if (!fence || !gl2) {
            timeoutId = window.setTimeout(fn, 80);
            return;
          }
          const status = gl2.clientWaitSync(fence, 0, 0);
          if (status === gl2.ALREADY_SIGNALED || status === gl2.CONDITION_SATISFIED) {
            gl2.deleteSync(fence);
            timeoutId = window.setTimeout(fn, 80);
          } else {
            rafId = window.requestAnimationFrame(wait);
          }
        };
        rafId = window.requestAnimationFrame(wait);
      };

      const startTime = performance.now();
      let prevTime = startTime;

      const tick = () => {
        if (stopped || !renderer) return;
        const now = performance.now();
        const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
        prevTime = now;
        const elapsed = (now - startTime) / 1000;

        controls.autoRotate = autoRotateRef.current && !cameraGoalRef.current.active;

        if (cameraGoalRef.current.active) {
          camera.position.x = THREE.MathUtils.damp(
            camera.position.x,
            cameraGoalRef.current.pos.x,
            6,
            dt,
          );
          camera.position.y = THREE.MathUtils.damp(
            camera.position.y,
            cameraGoalRef.current.pos.y,
            6,
            dt,
          );
          camera.position.z = THREE.MathUtils.damp(
            camera.position.z,
            cameraGoalRef.current.pos.z,
            6,
            dt,
          );
          controls.target.x = THREE.MathUtils.damp(
            controls.target.x,
            cameraGoalRef.current.target.x,
            6,
            dt,
          );
          controls.target.y = THREE.MathUtils.damp(
            controls.target.y,
            cameraGoalRef.current.target.y,
            6,
            dt,
          );
          controls.target.z = THREE.MathUtils.damp(
            controls.target.z,
            cameraGoalRef.current.target.z,
            6,
            dt,
          );
          if (
            camera.position.distanceTo(cameraGoalRef.current.pos) < 0.03 &&
            controls.target.distanceTo(cameraGoalRef.current.target) < 0.03
          ) {
            cameraGoalRef.current.active = false;
          }
        }

        assembly.updateAnimation(elapsed, dt, explodeRef.current, selectedNodeIdRef.current);
        controls.update();
        renderer.render(scene, camera);
        scheduleAfterDraw(tick);
      };

      scheduleAfterDraw(tick);

      return () => {
        stopped = true;
        window.cancelAnimationFrame(rafId);
        window.clearTimeout(timeoutId);
        resizeObserver.disconnect();
        controls.removeEventListener('start', handleControlStart);
        controls.dispose();
        renderer?.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer?.domElement.removeEventListener('pointerup', onPointerUp);
        renderer?.domElement.removeEventListener('webglcontextlost', onContextLost);
        renderer?.domElement.removeEventListener('webglcontextrestored', onContextRestored);
        assembly.dispose();
        assemblyRef.current = null;
        floorDisc.geometry.dispose();
        (floorDisc.material as THREE.Material).dispose();
        envRT.dispose();
        renderer?.dispose();
        container.replaceChildren();
      };
    } catch {
      setWebglUnavailable(true);
      renderer?.dispose();
    }
  }, []);

  const selectedNode = useMemo(
    () => snapshot.nodes.find((n) => n.id === selectedNodeId) ?? snapshot.nodes[0] ?? null,
    [snapshot.nodes, selectedNodeId],
  );

  const handleSaveAvatar = async () => {
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch('/api/node-shell/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...snapshot.nodeShell,
          avatar: draftSpec,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setNotice({
        tone: 'ok',
        text: `Forged ${draftSpec.name} (${draftSpec.callsign}) saved to Cybertronia Hub.`,
      });
      await onRefresh();
    } catch (err) {
      setNotice({
        tone: 'warn',
        text: err instanceof Error ? err.message : 'Unable to save Avatar Knight.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleMintPassportAndOpen = async () => {
    setMinting(true);
    setNotice(null);
    try {
      const res = await fetch('/api/node-shell/passports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shellConfig: {
            ...snapshot.nodeShell,
            avatar: draftSpec,
          },
          originUrl: window.location.origin,
          targetHardwareHint: `${snapshot.nodeShell.nodeLabel} · Cross-Hardware Handoff`,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      await onRefresh();
      onNavigate('shell');
    } catch (err) {
      setNotice({
        tone: 'warn',
        text: err instanceof Error ? err.message : 'Unable to mint signed Node Passport.',
      });
    } finally {
      setMinting(false);
    }
  };

  const handleAuditionKnightVoice = async () => {
    setAuditioning(true);
    setNotice(null);
    try {
      const res = await fetch('/api/voice/synthesize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          personaId: draftSpec.voicePersonaId,
          text: `${draftSpec.name}, callsign ${draftSpec.callsign}, standing ready on the 3D Forge orbital array.`,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      const mime = data.mimeType || 'audio/wav';
      const audio = new Audio(`data:${mime};base64,${data.audioBase64}`);
      setAvatarState('speaking');
      audio.onended = () => setAvatarState('idle');
      audio.onerror = () => setAvatarState('idle');
      void audio.play().catch(() => setAvatarState('idle'));
      setNotice({
        tone: 'ok',
        text: `Playing live ${draftSpec.name} (${data.persona?.voiceName || draftSpec.voicePersonaId}) voice audition.`,
      });
    } catch (err) {
      setAvatarState('idle');
      setNotice({
        tone: 'warn',
        text: err instanceof Error ? err.message : 'Unable to audition Knight voice.',
      });
    } finally {
      setAuditioning(false);
    }
  };

  return (
    <div className="relative w-full h-[calc(100vh-8.5rem)] min-h-[580px] border border-white/10 bg-[#080b10] overflow-hidden select-none">
      {/* Dedicated Full-Bleed Unobstructed WebGL Canvas Container */}
      {webglUnavailable ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center p-8 text-center bg-[#080b10]">
          <div className="w-24 h-24 border border-[#d4af37]/40 bg-[#0d1219] flex items-center justify-center mb-5">
            <Shield className="w-10 h-10 text-[#d4af37]" />
          </div>
          <h2 className="font-display text-2xl text-white tracking-wide">{draftSpec.name}</h2>
          <p className="mt-2 max-w-md text-sm text-neutral-400">
            WebGL hardware context is unavailable in this viewport. You can still customize your
            Avatar Knight specification below and mint a signed Cross-Hardware Node Passport.
          </p>
        </div>
      ) : (
        <div
          ref={canvasMountRef}
          className="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing"
          aria-label="Interactive 3D Avatar Knight Forge and Orbiting Hardware Nodes"
        />
      )}

      {/* Official Branded Corner Title Overlay (Non-occluding, pointer-events-none) */}
      <div className="pointer-events-none absolute top-4 left-4 sm:left-5 z-10 max-w-md overflow-hidden border border-white/10 bg-[#080b10]/90">
        <img
          src={CITADEL_BG_IMG}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover object-center opacity-[0.22]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#080b10]/95 via-[#080b10]/85 to-[#080b10]/70"
        />
        <div className="relative z-10 flex items-center gap-3 px-3.5 py-2.5">
          <div className="w-11 h-11 shrink-0 overflow-hidden border border-[#d4af37]/45 bg-[#080b10]">
            <img
              src={BRAND_LOGO_IMG}
              alt="Invisioned Marketing"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover object-top scale-105"
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.22em] text-[#d4af37]">
              <img
                src={CROWN_FAVICON_IMG}
                alt="Camelot-OS Crown Crest"
                referrerPolicy="no-referrer"
                className="w-3.5 h-3.5 shrink-0 object-cover border border-[#d4af37]/40 bg-[#080b10]"
              />
              <span className="truncate">Invisioned Marketing · 3D Knight Forge</span>
            </div>
            <h1 className="mt-0.5 font-display text-xl sm:text-2xl font-semibold text-white tracking-wide truncate">
              {draftSpec.name}
            </h1>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] font-mono text-neutral-400 tabular-nums">
              <span className="text-neutral-200">{draftSpec.callsign}</span>
              <span>·</span>
              <span>{snapshot.nodes.length} Orbiting Nodes</span>
              <span>·</span>
              <span>Voice: {draftSpec.voicePersonaId}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Compact Live Kickbox OffscreenCanvas Worker Avatar HUD (top-left below title) */}
      {!crucibleOpen && (
        <div className="hidden sm:block absolute top-[7.5rem] left-4 sm:left-5 z-10 w-[132px]">
          <KickboxKnightAvatarHUD
            avatarClass={avatarClass}
            state={avatarState}
            audioClock={audioClock}
            viseme={visemeLevel}
            forgeHeat={forgeHeatHud}
            size={104}
            compact
            onClick={() => setCrucibleOpen(true)}
          />
        </div>
      )}

      {/* Minimal Top-Right Controls Toggle & View Reset (No backdrop-filter over WebGL) */}
      <div className="absolute top-5 right-5 z-10 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setCrucibleOpen((open) => !open)}
          className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
            crucibleOpen
              ? 'bg-[#d4af37] text-[#080b10] border-[#d4af37] font-semibold'
              : 'bg-[#0d1219] hover:bg-[#141c27] text-[#d4af37] border-[#d4af37]/45'
          }`}
          title="Open Kickbox Audio Armor Crucible, Worker Avatar HUD & Genesis JSON-LD Registry"
        >
          <Flame className="w-3.5 h-3.5" />
          Kickbox Crucible
        </button>
        <button
          type="button"
          onClick={() => applyCameraPreset('full')}
          className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#0d1219] hover:bg-[#141c27] text-neutral-200 border border-white/15 transition-colors whitespace-nowrap cursor-pointer"
          title="Reset camera angle"
        >
          <RotateCcw className="w-3.5 h-3.5 text-[#d4af37]" />
          Reset View
        </button>
        <button
          type="button"
          onClick={() => setDockOpen((open) => !open)}
          className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#0d1219] hover:bg-[#141c27] text-white border border-white/15 transition-colors whitespace-nowrap cursor-pointer"
        >
          {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          {dockOpen ? 'Hide Controls' : 'Show Controls'}
        </button>
      </div>

      {/* Assimilated Kickbox Audio Avatar Knight Crucible & Worker HUD Drawer */}
      {crucibleOpen && (
        <KickboxArmorCruciblePanel
          draftSpec={draftSpec}
          avatarClass={avatarClass}
          avatarState={avatarState}
          viseme={visemeLevel}
          audioClock={audioClock}
          onChangeAvatarClass={(cls) => {
            setAvatarClass(cls);
            setDraftSpec((prev) => ({ ...prev, avatarClass: cls }));
          }}
          onChangeAvatarState={setAvatarState}
          onForgePhysicsChange={handleForgePhysicsChange}
          onEquipArmorTo3D={handleEquipForgedArmor}
          onLoadGenesisKnight={handleLoadGenesisKnight}
          onTestVoice={() => void handleAuditionKnightVoice()}
          testingVoice={auditioning}
          onClose={() => setCrucibleOpen(false)}
        />
      )}

      {/* Transient Feedback Banner */}
      {notice && (
        <div
          className={`absolute top-20 right-5 z-20 max-w-sm px-4 py-2.5 text-xs border ${
            notice.tone === 'ok'
              ? 'bg-[#0b1915] border-emerald-500/40 text-emerald-200'
              : 'bg-[#1f0e12] border-rose-500/40 text-rose-200'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Single Collapsible Bottom Control Dock (Solid Obsidian Spire Surface — Zero backdrop-filter) */}
      {dockOpen && (
        <div className="absolute bottom-4 left-4 right-4 z-20 mx-auto max-w-5xl bg-[#0d1219] border border-white/15 shadow-2xl">
          {/* Dock Header Bar: 4 Tabs + Primary Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-b border-white/10">
            <div className="flex items-center gap-1 overflow-x-auto">
              {(
                [
                  { id: 'armor', label: 'Armor & Identity', icon: Shield },
                  { id: 'helm', label: 'Helm & Core', icon: Sparkles },
                  { id: 'orbit', label: `Orbit Nodes (${snapshot.nodes.length})`, icon: Orbit },
                  { id: 'camera', label: 'Camera & Explode', icon: Camera },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = dockTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setDockTab(tab.id)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[#16202e] text-white border-b-2 border-[#d4af37]'
                        : 'text-neutral-400 hover:text-neutral-100'
                    }`}
                  >
                    <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#d4af37]' : 'text-neutral-500'}`} />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={auditioning}
                onClick={() => void handleAuditionKnightVoice()}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#080b10] hover:bg-[#141c27] text-neutral-200 border border-white/15 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                <Volume2 className="w-3.5 h-3.5 text-[#d4af37]" />
                {auditioning ? 'Speaking…' : 'Test Voice'}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('voice')}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#080b10] hover:bg-[#141c27] text-neutral-200 border border-white/15 transition-colors whitespace-nowrap cursor-pointer"
              >
                <AudioLines className="w-3.5 h-3.5 text-[#d4af37]" />
                Voice Citadel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveAvatar()}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#141c27] hover:bg-[#1c2736] text-neutral-100 border border-white/15 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5 text-[#d4af37]" />
                {saving ? 'Saving…' : 'Save Knight'}
              </button>
              <button
                type="button"
                disabled={minting}
                onClick={() => void handleMintPassportAndOpen()}
                className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                <QrCode className="w-3.5 h-3.5" />
                {minting ? 'Signing…' : 'Mint Passport'}
              </button>
            </div>
          </div>

          {/* Dock Body Content */}
          <div className="p-4">
            {dockTab === 'armor' && (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
                <div className="md:col-span-3 space-y-1">
                  <label className="block text-[11px] font-mono uppercase tracking-wider text-neutral-400">
                    Knight Name
                  </label>
                  <input
                    type="text"
                    value={draftSpec.name}
                    onChange={(e) => setDraftSpec((prev) => ({ ...prev, name: e.target.value }))}
                    className="w-full px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
                    maxLength={64}
                  />
                </div>
                <div className="md:col-span-2 space-y-1">
                  <label className="block text-[11px] font-mono uppercase tracking-wider text-neutral-400">
                    Callsign
                  </label>
                  <input
                    type="text"
                    value={draftSpec.callsign}
                    onChange={(e) =>
                      setDraftSpec((prev) => ({ ...prev, callsign: e.target.value.toUpperCase() }))
                    }
                    className="w-full px-3 py-2 text-xs font-mono bg-[#080b10] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
                    maxLength={24}
                  />
                </div>
                <div className="md:col-span-2 space-y-1">
                  <label className="block text-[11px] font-mono uppercase tracking-wider text-neutral-400">
                    Voice Persona
                  </label>
                  <select
                    value={draftSpec.voicePersonaId}
                    onChange={(e) =>
                      setDraftSpec((prev) => ({
                        ...prev,
                        voicePersonaId: e.target.value as VoicePersonaId,
                      }))
                    }
                    className="w-full px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
                  >
                    {snapshot.voicePersonas.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.voiceName})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-5 space-y-1">
                  <span className="block text-[11px] font-mono uppercase tracking-wider text-neutral-400">
                    Armor Alloy Finish
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {ALLOY_OPTIONS.map((opt) => {
                      const active = draftSpec.armorAlloy === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            setDraftSpec((prev) => ({ ...prev, armorAlloy: opt.id }))
                          }
                          className={`flex items-center gap-2 px-2.5 py-2 text-xs border transition-colors whitespace-nowrap cursor-pointer ${
                            active
                              ? 'bg-[#16202e] border-[#d4af37] text-white'
                              : 'bg-[#080b10] border-white/10 text-neutral-400 hover:text-white'
                          }`}
                        >
                          <span
                            className="w-3 h-3 shrink-0 border border-white/25"
                            style={{ backgroundColor: opt.swatch }}
                          />
                          <span className="truncate">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {dockTab === 'helm' && (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                <div className="md:col-span-5 space-y-1.5">
                  <span className="block text-[11px] font-mono uppercase tracking-wider text-neutral-400">
                    Helm Silhouette
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {HELM_OPTIONS.map((opt) => {
                      const active = draftSpec.helmStyle === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            setDraftSpec((prev) => ({ ...prev, helmStyle: opt.id }))
                          }
                          className={`px-2.5 py-2 text-left border transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#16202e] border-[#d4af37] text-white'
                              : 'bg-[#080b10] border-white/10 text-neutral-400 hover:text-white'
                          }`}
                        >
                          <div className="text-xs font-medium truncate">{opt.label}</div>
                          <div className="text-[10px] font-mono text-neutral-500">{opt.tag}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="md:col-span-4 space-y-1.5">
                  <span className="block text-[11px] font-mono uppercase tracking-wider text-neutral-400">
                    Core &amp; Visor Conduit
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {CORE_OPTIONS.map((opt) => {
                      const active = draftSpec.coreColor === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            setDraftSpec((prev) => ({ ...prev, coreColor: opt.id }))
                          }
                          className={`flex items-center gap-2 px-2.5 py-2 text-xs border transition-colors whitespace-nowrap cursor-pointer ${
                            active
                              ? 'bg-[#16202e] border-[#d4af37] text-white'
                              : 'bg-[#080b10] border-white/10 text-neutral-400 hover:text-white'
                          }`}
                        >
                          <span
                            className="w-2.5 h-2.5 shrink-0"
                            style={{ backgroundColor: opt.swatch }}
                          />
                          <span className="truncate">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="md:col-span-3 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-mono text-neutral-400">
                    <span className="uppercase tracking-wider">Core Luminance</span>
                    <span className="text-neutral-200 tabular-nums">
                      {Math.round(draftSpec.auraIntensity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={1}
                    step={0.05}
                    value={draftSpec.auraIntensity}
                    onChange={(e) =>
                      setDraftSpec((prev) => ({
                        ...prev,
                        auraIntensity: Number(e.target.value),
                      }))
                    }
                    className="w-full accent-[#d4af37] cursor-pointer"
                  />
                </div>
              </div>
            )}

            {dockTab === 'orbit' && (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                <div className="md:col-span-7 flex flex-wrap gap-2">
                  {snapshot.nodes.map((node) => {
                    const active = selectedNode?.id === node.id;
                    const healthy = node.status === 'ACTIVE' || node.status === 'online';
                    return (
                      <button
                        key={node.id}
                        type="button"
                        onClick={() => setSelectedNodeId(node.id)}
                        className={`px-3 py-2 text-left border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#16202e] border-[#d4af37] text-white'
                            : 'bg-[#080b10] border-white/10 text-neutral-400 hover:text-white'
                        }`}
                      >
                        <div className="flex items-center gap-2 text-xs font-medium">
                          <span
                            className={`w-2 h-2 ${
                              healthy
                                ? 'bg-emerald-400'
                                : node.status === 'syncing'
                                  ? 'bg-[#d4af37]'
                                  : 'bg-rose-400'
                            }`}
                          />
                          {node.name}
                        </div>
                        <div className="mt-0.5 text-[10px] font-mono text-neutral-500 tabular-nums">
                          {node.ip} · Load {node.load}%
                        </div>
                      </button>
                    );
                  })}
                </div>

                {selectedNode && (
                  <div className="md:col-span-5 flex items-center justify-between gap-3 px-3.5 py-2.5 bg-[#080b10] border border-white/10">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-white truncate">
                        {selectedNode.name}
                      </div>
                      <div className="text-[11px] text-neutral-400 truncate">
                        {selectedNode.role}
                      </div>
                      <div className="mt-1 text-[11px] font-mono text-emerald-400 tabular-nums">
                        {selectedNode.status} · {selectedNode.ip} · {selectedNode.load}% CPU
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('shell')}
                      className="px-3 py-1.5 text-xs font-medium bg-[#141c27] hover:bg-[#1e2a3a] text-white border border-white/15 whitespace-nowrap cursor-pointer"
                    >
                      Pair Hardware
                    </button>
                  </div>
                )}
              </div>
            )}

            {dockTab === 'camera' && (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                <div className="md:col-span-5 flex flex-wrap items-center gap-2">
                  {(Object.keys(CAMERA_PRESETS) as CameraPresetId[]).map((presetId) => (
                    <button
                      key={presetId}
                      type="button"
                      onClick={() => applyCameraPreset(presetId)}
                      className="px-3 py-2 text-xs font-medium bg-[#080b10] hover:bg-[#16202e] text-neutral-200 border border-white/15 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {CAMERA_PRESETS[presetId].label}
                    </button>
                  ))}
                </div>

                <div className="md:col-span-4 space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-mono text-neutral-400">
                    <span className="flex items-center gap-1.5 uppercase tracking-wider">
                      <Sliders className="w-3 h-3 text-[#d4af37]" />
                      Exploded Assembly
                    </span>
                    <span className="text-neutral-200 tabular-nums">
                      {Math.round(explodeAmount * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={explodeAmount}
                    onChange={(e) => setExplodeAmount(Number(e.target.value))}
                    className="w-full accent-[#d4af37] cursor-pointer"
                  />
                </div>

                <div className="md:col-span-3 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setAutoRotate((prev) => !prev)}
                    className={`px-3.5 py-2 text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                      autoRotate
                        ? 'bg-[#16202e] border-[#d4af37] text-white'
                        : 'bg-[#080b10] border-white/15 text-neutral-400 hover:text-white'
                    }`}
                  >
                    Auto-Orbit: {autoRotate ? 'On' : 'Off'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
