import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  ArrowRight,
  ArrowUpRight,
  Award,
  Briefcase,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Globe,
  GraduationCap,
  Image as ImageIcon,
  Layers,
  LayoutDashboard,
  Mail,
  MapPin,
  Phone,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
} from 'lucide-react';
import type {
  AvatarKnightSpec,
  EcosystemSnapshot,
  HeroVisualMode,
  NodeRecord,
  PortfolioProject,
  PortfolioSkill,
} from '../shared/types.ts';
import {
  BRAND_LOGO_IMG,
  CITADEL_BG_IMG,
  CROWN_FAVICON_IMG,
  resolvePortfolioImageUrl,
} from '../assets/brandAssets.ts';
import { BrandedModalFrame } from './BrandChrome.tsx';
import { PWAInstallButton } from './PWAInstallButton.tsx';
import { createAvatarKnightAssembly } from './three/knightBuilder.ts';
import { renderExpressionEngineTemplate } from './ExpressionEngineTenantProfilePanel.tsx';

interface PublicPortfolioViewProps {
  snapshot: EcosystemSnapshot;
  onSwitchToAdmin: () => void;
  onRefresh: () => Promise<void>;
}

/**
 * Interactive 3D Hero Stage supporting both:
 * 1) Holographic Crystal Cube on a glowing neon pedestal (matching the showcase aesthetic)
 * 2) Forged 3D Sovereign Knight Sculpture
 */
function PortfolioHero3DStage({
  mode,
  avatar,
  nodes,
  onToggleMode,
}: {
  mode: HeroVisualMode;
  avatar: AvatarKnightSpec;
  nodes: NodeRecord[];
  onToggleMode: (next: HeroVisualMode) => void;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [webglFallback, setWebglFallback] = useState(false);

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFallback(true);
      return;
    }

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 380);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.24;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 60);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const keyLight = new THREE.DirectionalLight(0xeef6ff, 2.2);
    keyLight.position.set(3.2, 4.5, 4.0);
    scene.add(keyLight);

    const purpleLight = new THREE.PointLight(0x8b5cf6, 7.5, 16);
    purpleLight.position.set(-2.6, 2.4, 1.4);
    scene.add(purpleLight);

    const cyanLight = new THREE.PointLight(0x06b6d4, 7.0, 16);
    cyanLight.position.set(2.8, 1.8, 1.6);
    scene.add(cyanLight);

    const goldLight = new THREE.PointLight(0xd4af37, 3.0, 12);
    goldLight.position.set(0, -1.2, 2.5);
    scene.add(goldLight);

    const disposables: Array<{ dispose: () => void }> = [];
    let knightHandle: ReturnType<typeof createAvatarKnightAssembly> | null = null;
    const heroGroup = new THREE.Group();
    scene.add(heroGroup);

    // Luminous neon circular pedestal at the base (matching the reference showcase)
    const pedestalGroup = new THREE.Group();
    pedestalGroup.position.y = mode === 'crystal-cube' ? -1.42 : -0.22;
    scene.add(pedestalGroup);

    const baseDiscGeo = new THREE.CylinderGeometry(1.12, 1.25, 0.06, 64);
    const baseDiscMat = new THREE.MeshStandardMaterial({
      color: 0x0b1020,
      metalness: 0.85,
      roughness: 0.25,
      emissive: 0x1e1b4b,
      emissiveIntensity: 0.65,
    });
    pedestalGroup.add(new THREE.Mesh(baseDiscGeo, baseDiscMat));
    disposables.push(baseDiscGeo, baseDiscMat);

    const glowRing1Geo = new THREE.TorusGeometry(1.06, 0.024, 16, 96);
    const glowRing1Mat = new THREE.MeshBasicMaterial({ color: 0x06b6d4 });
    const glowRing1 = new THREE.Mesh(glowRing1Geo, glowRing1Mat);
    glowRing1.rotation.x = Math.PI / 2;
    glowRing1.position.y = 0.04;
    pedestalGroup.add(glowRing1);
    disposables.push(glowRing1Geo, glowRing1Mat);

    const glowRing2Geo = new THREE.TorusGeometry(0.76, 0.014, 12, 80);
    const glowRing2Mat = new THREE.MeshBasicMaterial({
      color: 0x8b5cf6,
      transparent: true,
      opacity: 0.85,
    });
    const glowRing2 = new THREE.Mesh(glowRing2Geo, glowRing2Mat);
    glowRing2.rotation.x = Math.PI / 2;
    glowRing2.position.y = 0.05;
    pedestalGroup.add(glowRing2);
    disposables.push(glowRing2Geo, glowRing2Mat);

    const floatingShards: Array<{ mesh: THREE.Mesh; phase: number; radius: number; yBase: number }> = [];
    let innerCoreMesh: THREE.Mesh | null = null;

    if (mode === 'crystal-cube') {
      camera.position.set(0, 0.35, 5.2);
      camera.lookAt(0, -0.1, 0);

      // Outer translucent violet-cyan glass cube
      const outerGeo = new THREE.BoxGeometry(1.55, 1.55, 1.55);
      const outerMat = new THREE.MeshPhysicalMaterial({
        color: 0x7c3aed,
        emissive: 0x2e1065,
        emissiveIntensity: 0.45,
        metalness: 0.12,
        roughness: 0.08,
        transmission: 0.68,
        thickness: 1.1,
        ior: 1.52,
        transparent: true,
        opacity: 0.84,
      });
      const outerCube = new THREE.Mesh(outerGeo, outerMat);
      outerCube.rotation.set(Math.PI * 0.2, Math.PI * 0.25, Math.PI * 0.18);
      heroGroup.add(outerCube);
      disposables.push(outerGeo, outerMat);

      // Crisp cyan wireframe outline
      const edgesGeo = new THREE.EdgesGeometry(outerGeo);
      const edgesMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9 });
      outerCube.add(new THREE.LineSegments(edgesGeo, edgesMat));
      disposables.push(edgesGeo, edgesMat);

      // Mid faceted crystal cube
      const midGeo = new THREE.BoxGeometry(1.02, 1.02, 1.02);
      const midMat = new THREE.MeshStandardMaterial({
        color: 0x06b6d4,
        emissive: 0x4c1d95,
        emissiveIntensity: 0.75,
        metalness: 0.72,
        roughness: 0.14,
        transparent: true,
        opacity: 0.72,
      });
      const midCube = new THREE.Mesh(midGeo, midMat);
      midCube.rotation.set(-Math.PI * 0.15, Math.PI * 0.3, 0);
      heroGroup.add(midCube);
      disposables.push(midGeo, midMat);

      const midEdgesGeo = new THREE.EdgesGeometry(midGeo);
      const midEdgesMat = new THREE.LineBasicMaterial({ color: 0xd4af37, transparent: true, opacity: 0.85 });
      midCube.add(new THREE.LineSegments(midEdgesGeo, midEdgesMat));
      disposables.push(midEdgesGeo, midEdgesMat);

      // Luminous inner core octahedron
      const coreGeo = new THREE.OctahedronGeometry(0.46, 0);
      const coreMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0x38bdf8,
        emissiveIntensity: 1.8,
        metalness: 0.4,
        roughness: 0.1,
      });
      innerCoreMesh = new THREE.Mesh(coreGeo, coreMat);
      heroGroup.add(innerCoreMesh);
      disposables.push(coreGeo, coreMat);

      // Orbiting tessellated crystal sub-cubes
      const shardGeo = new THREE.BoxGeometry(0.22, 0.22, 0.22);
      const shardMatViolet = new THREE.MeshStandardMaterial({
        color: 0xa78bfa,
        emissive: 0x6d28d9,
        emissiveIntensity: 0.9,
        metalness: 0.7,
        roughness: 0.2,
      });
      const shardMatCyan = new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x0891b2,
        emissiveIntensity: 0.9,
        metalness: 0.7,
        roughness: 0.2,
      });
      disposables.push(shardGeo, shardMatViolet, shardMatCyan);

      for (let i = 0; i < 10; i++) {
        const mesh = new THREE.Mesh(shardGeo, i % 2 === 0 ? shardMatViolet : shardMatCyan);
        const angle = (i / 10) * Math.PI * 2;
        const radius = 1.15 + (i % 3) * 0.18;
        const yBase = ((i % 5) - 2) * 0.34;
        mesh.position.set(Math.cos(angle) * radius, yBase, Math.sin(angle) * radius);
        mesh.rotation.set(angle, angle * 0.7, 0.4);
        heroGroup.add(mesh);
        floatingShards.push({ mesh, phase: angle, radius, yBase });
      }
    } else {
      camera.position.set(0, 1.32, 3.85);
      camera.lookAt(0, 1.0, 0);
      knightHandle = createAvatarKnightAssembly(
        avatar,
        nodes,
        Math.min(renderer.capabilities.getMaxAnisotropy(), 4),
        false,
      );
      knightHandle.root.position.y = -0.14;
      heroGroup.add(knightHandle.root);
    }

    let dragActive = false;
    let lastX = 0;
    let userYaw = 0.28;
    let targetYaw = 0.28;

    const onPointerDown = (e: PointerEvent) => {
      dragActive = true;
      lastX = e.clientX;
      container.setPointerCapture?.(e.pointerId);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragActive) return;
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      targetYaw += dx * 0.009;
    };
    const onPointerUp = (e: PointerEvent) => {
      dragActive = false;
      container.releasePointerCapture?.(e.pointerId);
    };

    container.addEventListener('pointerdown', onPointerDown);
    container.addEventListener('pointermove', onPointerMove);
    container.addEventListener('pointerup', onPointerUp);
    container.addEventListener('pointercancel', onPointerUp);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(Math.floor(entry.contentRect.width), 280);
        const h = Math.max(Math.floor(entry.contentRect.height), 340);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer?.setSize(w, h);
      }
    });
    resizeObserver.observe(container);

    let rafId = 0;
    const clock = new THREE.Clock();

    const tick = () => {
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;
      if (!dragActive && !prefersReducedMotion) {
        targetYaw += 0.004;
      }
      userYaw += (targetYaw - userYaw) * 0.08;
      heroGroup.rotation.y = userYaw;

      if (mode === 'crystal-cube') {
        heroGroup.position.y = prefersReducedMotion ? 0 : Math.sin(elapsed * 1.4) * 0.1;
        if (innerCoreMesh && !prefersReducedMotion) {
          innerCoreMesh.rotation.y = -elapsed * 0.9;
          innerCoreMesh.rotation.x = elapsed * 0.6;
        }
        if (!prefersReducedMotion) {
          for (const shard of floatingShards) {
            shard.mesh.rotation.x += dt * 0.7;
            shard.mesh.rotation.y += dt * 0.5;
            shard.mesh.position.y = shard.yBase + Math.sin(elapsed * 1.6 + shard.phase) * 0.11;
          }
        }
      } else if (knightHandle) {
        knightHandle.updateAnimation(elapsed, dt, 0, null);
      }

      renderer?.render(scene, camera);
      if (!prefersReducedMotion) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      container.removeEventListener('pointerdown', onPointerDown);
      container.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('pointerup', onPointerUp);
      container.removeEventListener('pointercancel', onPointerUp);
      knightHandle?.dispose();
      for (const d of disposables) d.dispose();
      envTex.dispose();
      pmrem.dispose();
      renderer?.dispose();
    };
  }, [mode, avatar, nodes]);

  if (webglFallback) {
    return (
      <div className="relative h-full min-h-[380px] flex items-center justify-center overflow-hidden glass-panel glow-border">
        <img
          src={BRAND_LOGO_IMG}
          alt="Invisioned Marketing Emblem"
          referrerPolicy="no-referrer"
          className="w-56 h-56 object-cover border border-[#d4af37]/50"
        />
      </div>
    );
  }

  return (
    <div className="relative h-full min-h-[380px] lg:min-h-[450px] overflow-hidden glass-panel glow-border">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,rgba(139,92,246,0.28),rgba(6,182,212,0.12)_42%,rgba(5,5,5,0.88)_84%)]"
      />
      <div
        ref={hostRef}
        className="relative z-10 h-full w-full cursor-grab active:cursor-grabbing"
        aria-label="Interactive 3D Portfolio Centerpiece — drag horizontally to rotate"
      />
      <div className="absolute inset-x-4 bottom-3 z-20 flex items-center justify-between gap-2 text-[11px] font-mono border-t border-white/10 pt-2.5 bg-[#080b10]/75 px-3 backdrop-blur-md">
        <span className="text-neutral-300 truncate">Drag to Rotate · Interactive 3D</span>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onToggleMode('crystal-cube')}
            className={`px-2 py-0.5 text-[10px] border cursor-pointer ${
              mode === 'crystal-cube'
                ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                : 'border-white/15 text-neutral-400 hover:text-white'
            }`}
          >
            Crystal Cube
          </button>
          <button
            type="button"
            onClick={() => onToggleMode('sovereign-knight')}
            className={`px-2 py-0.5 text-[10px] border cursor-pointer ${
              mode === 'sovereign-knight'
                ? 'border-[#d4af37] bg-[#d4af37]/20 text-[#d4af37]'
                : 'border-white/15 text-neutral-400 hover:text-white'
            }`}
          >
            3D Knight
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Interactive Radial Orbital Skill Ring matching the glowing circular constellation in the showcase
 */
function OrbitalSkillsConstellation({
  skills,
  selectedSkill,
  onSelectSkill,
}: {
  skills: PortfolioSkill[];
  selectedSkill: PortfolioSkill | null;
  onSelectSkill: (skill: PortfolioSkill) => void;
}) {
  const displaySkills = skills.slice(0, 8);
  const avgProficiency =
    displaySkills.length > 0
      ? Math.round(
          displaySkills.reduce((sum, s) => sum + s.proficiency, 0) / displaySkills.length,
        )
      : 95;
  const centerSkill = selectedSkill ?? displaySkills[0] ?? null;

  return (
    <div className="relative flex items-center justify-center glass-panel p-6 sm:p-8 border-white/10 overflow-hidden min-h-[380px]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(139,92,246,0.18),rgba(6,182,212,0.06)_45%,transparent_75%)]"
      />

      <div className="relative w-[310px] h-[310px] sm:w-[360px] sm:h-[360px]">
        {/* Concentric Orbital Rings */}
        <svg
          viewBox="0 0 360 360"
          className="pointer-events-none absolute inset-0 w-full h-full"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="orbitalRingGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.6" />
              <stop offset="50%" stopColor="#06b6d4" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#d4af37" stopOpacity="0.5" />
            </linearGradient>
          </defs>
          <circle
            cx="180"
            cy="180"
            r="142"
            fill="none"
            stroke="url(#orbitalRingGrad)"
            strokeWidth="1.2"
            strokeDasharray="4 6"
          />
          <circle
            cx="180"
            cy="180"
            r="96"
            fill="none"
            stroke="rgba(139,92,246,0.28)"
            strokeWidth="1"
          />
          <circle
            cx="180"
            cy="180"
            r="56"
            fill="rgba(17,17,22,0.85)"
            stroke="rgba(6,182,212,0.55)"
            strokeWidth="1.5"
          />
          {displaySkills.map((sk, idx) => {
            const angle = (idx / Math.max(displaySkills.length, 1)) * Math.PI * 2 - Math.PI / 2;
            const x2 = 180 + Math.cos(angle) * 142;
            const y2 = 180 + Math.sin(angle) * 142;
            const isSelected = centerSkill?.id === sk.id;
            return (
              <line
                key={sk.id}
                x1="180"
                y1="180"
                x2={x2}
                y2={y2}
                stroke={isSelected ? '#22d3ee' : 'rgba(139,92,246,0.22)'}
                strokeWidth={isSelected ? '1.6' : '1'}
              />
            );
          })}
        </svg>

        {/* Center Readout Core */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-16">
          <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-cyan-300">
            {centerSkill ? centerSkill.category : 'Core Average'}
          </div>
          <div className="font-display text-3xl font-semibold text-white tabular-nums mt-0.5">
            {centerSkill ? `${centerSkill.proficiency}%` : `${avgProficiency}%`}
          </div>
          <div className="text-[11px] text-[#d4af37] font-medium line-clamp-2 max-w-[105px] mt-0.5">
            {centerSkill ? centerSkill.name : 'Expertise'}
          </div>
        </div>

        {/* Orbiting Interactive Skill Nodes */}
        {displaySkills.map((sk, idx) => {
          const angle = (idx / Math.max(displaySkills.length, 1)) * Math.PI * 2 - Math.PI / 2;
          const pctX = 50 + Math.cos(angle) * 39.5;
          const pctY = 50 + Math.sin(angle) * 39.5;
          const isSelected = centerSkill?.id === sk.id;
          return (
            <button
              key={sk.id}
              type="button"
              onClick={() => onSelectSkill(sk)}
              onMouseEnter={() => onSelectSkill(sk)}
              style={{ left: `${pctX}%`, top: `${pctY}%` }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 w-[74px] sm:w-[82px] py-2 px-1.5 text-center transition-all cursor-pointer backdrop-blur-md border ${
                isSelected
                  ? 'border-cyan-400 bg-[#1a1632]/95 shadow-[0_0_20px_rgba(6,182,212,0.38)] scale-105 z-20'
                  : 'border-[#8b5cf6]/35 bg-[#111116]/90 hover:border-[#d4af37]/70 z-10'
              }`}
            >
              <div className="font-mono text-xs font-semibold text-cyan-300 tabular-nums">
                {sk.proficiency}%
              </div>
              <div className="text-[10px] text-white font-medium truncate mt-0.5">
                {sk.name.split(' ')[0]}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function PublicPortfolioView({
  snapshot,
  onSwitchToAdmin,
  onRefresh,
}: PublicPortfolioViewProps) {
  const cms = snapshot.portfolioCms;
  const [heroMode, setHeroMode] = useState<HeroVisualMode>(cms.profile.heroVisualMode);
  const [skillFilter, setSkillFilter] = useState<string>('All');
  const [selectedSkill, setSelectedSkill] = useState<PortfolioSkill | null>(cms.skills[0] ?? null);
  const [projectFilter, setProjectFilter] = useState<string>('All');
  const [featuredOnly, setFeaturedOnly] = useState(false);
  const [selectedProject, setSelectedProject] = useState<PortfolioProject | null>(null);
  const [lightboxImageIdx, setLightboxImageIdx] = useState(0);

  // Sync hero visual mode when changed in Admin Profile Editor
  useEffect(() => {
    setHeroMode(cms.profile.heroVisualMode);
  }, [cms.profile.heroVisualMode]);

  // Contact form state
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [company, setCompany] = useState('');
  const [budget, setBudget] = useState('$15k – $25k');
  const [serviceFocus, setServiceFocus] = useState('Website & Portfolio Ecosystem');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [contactFeedback, setContactFeedback] = useState<{
    tone: 'ok' | 'err';
    text: string;
    receiptHash?: string;
  } | null>(null);

  const skillCategories = useMemo(
    () => ['All', ...Array.from(new Set(cms.skills.map((s) => s.category)))],
    [cms.skills],
  );

  const visibleSkills = useMemo(
    () =>
      skillFilter === 'All' ? cms.skills : cms.skills.filter((s) => s.category === skillFilter),
    [cms.skills, skillFilter],
  );

  const publicProjects = useMemo(
    () => cms.projects.filter((p) => p.status !== 'Archived'),
    [cms.projects],
  );

  const projectCategories = useMemo(
    () => ['All', ...Array.from(new Set([...cms.categories, ...publicProjects.map((p) => p.category)]))],
    [cms.categories, publicProjects],
  );

  const filteredProjects = useMemo(
    () =>
      publicProjects.filter((p) => {
        if (featuredOnly && !p.featured) return false;
        if (projectFilter !== 'All' && p.category !== projectFilter) return false;
        return true;
      }),
    [publicProjects, projectFilter, featuredOnly],
  );

  const visibleSocials = useMemo(
    () => cms.socialLinks.filter((s) => s.visible),
    [cms.socialLinks],
  );

  const openProjectLightbox = (project: PortfolioProject) => {
    setSelectedProject(project);
    setLightboxImageIdx(0);
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactFeedback(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/portfolio/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          email,
          company,
          budget,
          serviceFocus,
          message,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setContactFeedback({
          tone: 'err',
          text: data.error || 'Could not send your message. Please check the fields and try again.',
        });
        return;
      }
      setContactFeedback({
        tone: 'ok',
        text: `Thank you, ${data.lead?.name}! Your message has been delivered to our inbox.`,
        receiptHash: data.receipt?.receiptHash,
      });
      setName('');
      setEmail('');
      setCompany('');
      setMessage('');
      await onRefresh();
    } catch (err) {
      setContactFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Network error sending message.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const lightboxGallery = selectedProject
    ? selectedProject.galleryImages?.length
      ? selectedProject.galleryImages
      : [selectedProject.imageUrl]
    : [];

  return (
    <div className="relative min-h-screen bg-[#050505] text-white">
      {/* Citadel Atmospheric Backdrop + Deep Violet/Cyan Space Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#050505]"
      >
        <img
          src={CITADEL_BG_IMG}
          alt=""
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover object-center opacity-[0.22] select-none"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#050505]/82 via-[#07070d]/78 to-[#050505]/96" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(139,92,246,0.18),transparent_48%),radial-gradient(ellipse_at_bottom_left,rgba(6,182,212,0.13),transparent_46%)]" />
      </div>

      {/* Sticky Glassmorphic Navigation Bar */}
      <header className="sticky top-0 z-30 glass-panel border-b border-white/10">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <a href="#home" className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 shrink-0 overflow-hidden border border-[#d4af37]/50 bg-[#080b10]">
              <img
                src={BRAND_LOGO_IMG}
                alt="Invisioned Marketing"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-top scale-105"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 font-display text-sm font-semibold tracking-wider text-white truncate">
                <img
                  src={CROWN_FAVICON_IMG}
                  alt="Camelot-OS Crest"
                  referrerPolicy="no-referrer"
                  className="w-3.5 h-3.5 object-cover border border-[#d4af37]/40 shrink-0"
                />
                <span>{cms.profile.brandName}</span>
              </div>
              <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-cyan-300 truncate">
                {cms.profile.architectName}
              </div>
            </div>
          </a>

          <nav
            aria-label="Portfolio Navigation"
            className="hidden md:flex items-center gap-6 text-xs font-mono uppercase tracking-[0.14em] text-neutral-300"
          >
            <a href="#home" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Home
            </a>
            <a href="#about" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              About
            </a>
            <a href="#skills" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Skills
            </a>
            <a href="#projects" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Projects
            </a>
            <a href="#resume" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Resume
            </a>
            <a href="#contact" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Contact
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={onSwitchToAdmin}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#080b10] bg-[#d4af37] hover:bg-[#e5c458] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              Edit Portfolio
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 max-w-7xl mx-auto px-5 sm:px-8 py-12 lg:py-16 space-y-24">
        {/* 1. HOME / HERO — Left Identity + Right 3D Holographic Crystal Cube / Knight + Bottom 4 Stats */}
        <section id="home" className="space-y-8 scroll-mt-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6 glass-panel p-7 sm:p-10 border-white/10">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono uppercase tracking-[0.2em]">
                <span className="text-cyan-300">I&apos;m</span>
                <span className="text-neutral-600">·</span>
                <span className="text-[#d4af37]">{cms.profile.availabilityLabel}</span>
              </div>

              <div className="space-y-2.5">
                <h1 className="font-display text-4xl sm:text-5xl font-semibold tracking-tight text-white leading-[1.08]">
                  {cms.profile.architectName}
                </h1>
                <p
                  className="text-lg sm:text-xl font-semibold bg-clip-text text-transparent"
                  style={{
                    backgroundImage:
                      'linear-gradient(90deg, #a78bfa 0%, #22d3ee 52%, #d4af37 100%)',
                  }}
                >
                  {cms.profile.roleTitle}
                </p>
              </div>

              <p className="text-sm sm:text-base text-neutral-300 leading-relaxed">
                {cms.profile.tagline}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <a
                  href="#projects"
                  className="inline-flex items-center gap-2 px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-white transition-transform hover:scale-[1.01] whitespace-nowrap shrink-0"
                  style={{
                    backgroundImage: 'linear-gradient(135deg, #8b5cf6 0%, #06b6d4 100%)',
                    boxShadow: '0 0 22px rgba(139, 92, 246, 0.35)',
                  }}
                >
                  <Sparkles className="w-4 h-4" />
                  View My Work
                </a>
                <a
                  href="#contact"
                  className="inline-flex items-center gap-2 px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-white border border-white/20 bg-white/[0.04] hover:border-[#d4af37] hover:text-[#d4af37] transition-colors whitespace-nowrap shrink-0"
                >
                  Hire Me
                  <ArrowRight className="w-4 h-4" />
                </a>
              </div>
            </div>

            <div className="lg:col-span-6">
              <PortfolioHero3DStage
                mode={heroMode}
                avatar={snapshot.nodeShell.avatar}
                nodes={snapshot.nodes}
                onToggleMode={setHeroMode}
              />
            </div>
          </div>

          {/* Centered 4-Metric Bar Matching Showcase Hero */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {cms.profile.metrics.map((m) => (
              <div
                key={m.label}
                className="glass-panel p-5 border-white/10 text-center space-y-1"
              >
                <div className="font-display text-3xl sm:text-4xl font-semibold text-white tabular-nums">
                  {m.value}
                </div>
                <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-cyan-300">
                  {m.label}
                </div>
                {m.note && <div className="text-xs text-neutral-400">{m.note}</div>}
              </div>
            ))}
          </div>

          {/* ExpressionEngine Synced Sovereign Tenant Profile Showcase */}
          {cms.syncedTenantProfile && (
            <div className="glass-panel p-6 sm:p-8 border-[#d4af37]/30 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-4">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-[#d4af37]">
                    <Layers className="w-3.5 h-3.5" />
                    <span>
                      Sovereign Tenant Profile · {cms.syncedTenantProfile.eeProfile.channelTitle}
                    </span>
                  </div>
                  <h2 className="font-display text-xl sm:text-2xl font-semibold text-white">
                    {cms.syncedTenantProfile.eeProfile.siteName}
                  </h2>
                </div>
                <div className="font-mono text-xs text-neutral-400">
                  <span>{cms.syncedTenantProfile.tailnetDomain}</span>
                  <span aria-hidden="true"> · </span>
                  <span className="text-cyan-300">
                    {cms.syncedTenantProfile.eeProfile.publishStatus}
                  </span>
                </div>
              </div>

              <p className="text-sm sm:text-base text-neutral-200 leading-relaxed">
                {renderExpressionEngineTemplate(
                  cms.syncedTenantProfile.eeProfile.templateMarkup,
                  cms.syncedTenantProfile.eeProfile.templateVariables,
                  cms.syncedTenantProfile.eeProfile.customFields,
                )}
              </p>

              {cms.syncedTenantProfile.eeProfile.portfolioSync.showCustomFieldsOnPublic &&
                cms.syncedTenantProfile.eeProfile.customFields.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {cms.syncedTenantProfile.eeProfile.customFields.map((field) => (
                      <div
                        key={field.id}
                        className="border border-white/10 bg-[#080d16]/75 px-3.5 py-2.5 space-y-0.5"
                      >
                        <div className="font-mono text-[10px] uppercase tracking-wider text-neutral-400 truncate">
                          {field.label}
                        </div>
                        <div className="text-xs font-medium text-white truncate">{field.value}</div>
                      </div>
                    ))}
                  </div>
                )}

              {cms.syncedTenantProfile.eeProfile.portfolioSync.showMemberGroupsOnPublic &&
                cms.syncedTenantProfile.eeProfile.memberGroups.length > 0 && (
                  <div className="pt-2 border-t border-white/10 font-mono text-xs text-neutral-400">
                    Governance Role Groups:{' '}
                    <span className="text-neutral-200">
                      {cms.syncedTenantProfile.eeProfile.memberGroups
                        .map((g) => g.name)
                        .join(' · ')}
                    </span>
                  </div>
                )}
            </div>
          )}
        </section>

        {/* 2. ABOUT PAGE — "My Story" + Framed Portrait + Horizontal Journey Timeline */}
        <section id="about" className="space-y-8 scroll-mt-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center glass-panel p-7 sm:p-10 border-white/10">
            <div className="lg:col-span-7 space-y-5">
              <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#a78bfa]">
                About Me · My Story
              </div>
              <h2 className="font-display text-2xl sm:text-4xl font-semibold text-white leading-tight">
                {cms.profile.storyHeadline}
              </h2>
              <p className="text-sm sm:text-base text-neutral-300 leading-relaxed">
                {cms.profile.bio}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <a
                  href="#resume"
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#080b10] bg-[#d4af37] hover:bg-[#e5c458] transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  View &amp; Print Resume
                </a>
                <span className="inline-flex items-center gap-1.5 text-xs font-mono text-neutral-400">
                  <MapPin className="w-3.5 h-3.5 text-cyan-300" />
                  {cms.profile.location}
                </span>
              </div>
            </div>

            <div className="lg:col-span-5 flex justify-center">
              <div className="relative w-full max-w-[320px] aspect-[4/4.3] overflow-hidden border border-[#8b5cf6]/45 bg-[#080b10] shadow-[0_0_36px_rgba(139,92,246,0.22)]">
                <img
                  src={resolvePortfolioImageUrl(cms.profile.portraitUrl)}
                  alt={`${cms.profile.architectName} portrait`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-top"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[#050505]/90 via-transparent to-transparent"
                />
                <div className="absolute inset-x-4 bottom-4">
                  <div className="font-display text-base font-semibold text-white">
                    {cms.profile.architectName}
                  </div>
                  <div className="font-mono text-[11px] text-[#d4af37] truncate">
                    {cms.profile.brandName}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Horizontal Journey Timeline */}
          <div className="glass-panel p-6 border-white/10 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-cyan-300">
                Journey Timeline
              </span>
              <span className="text-xs text-neutral-500">Key milestones along the path</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {cms.profile.journeyMilestones.map((ms) => (
                <div
                  key={ms.id}
                  className="relative border-t-2 border-[#8b5cf6]/50 pt-3.5 space-y-1"
                >
                  <div className="font-mono text-xs font-semibold text-[#d4af37] tabular-nums">
                    {ms.year}
                  </div>
                  <div className="text-sm font-semibold text-white">{ms.label}</div>
                  <div className="text-xs text-neutral-400">{ms.caption}</div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 3. SKILLS PAGE — Interactive Radial Orbital Ring + Clear Proficiency Bars */}
        <section id="skills" className="space-y-6 scroll-mt-24">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/10 pb-5">
            <div className="space-y-1.5">
              <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-cyan-300">
                My Expertise
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-white">
                Skills That Drive Digital Excellence
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {skillCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSkillFilter(cat)}
                  className={`px-3 py-1.5 text-xs font-mono transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                    skillFilter === cat
                      ? 'border-[#8b5cf6] bg-[#8b5cf6]/25 text-white'
                      : 'border-white/10 bg-white/[0.02] text-neutral-400 hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-5">
              <OrbitalSkillsConstellation
                skills={visibleSkills}
                selectedSkill={selectedSkill}
                onSelectSkill={setSelectedSkill}
              />
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {visibleSkills.map((skill) => {
                const isSelected = selectedSkill?.id === skill.id;
                return (
                  <button
                    key={skill.id}
                    type="button"
                    onClick={() => setSelectedSkill(skill)}
                    className={`text-left glass-panel p-5 space-y-3 transition-all cursor-pointer border ${
                      isSelected
                        ? 'border-cyan-400/70 bg-[#151524]/90'
                        : 'border-white/10 hover:border-[#8b5cf6]/45'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#d4af37]">
                          {skill.category}
                        </div>
                        <h3 className="text-sm font-semibold text-white mt-0.5">{skill.name}</h3>
                      </div>
                      <span className="font-mono text-sm font-semibold text-cyan-300 tabular-nums shrink-0">
                        {skill.proficiency}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full"
                        style={{
                          width: `${skill.proficiency}%`,
                          backgroundImage:
                            'linear-gradient(90deg, #8b5cf6 0%, #06b6d4 60%, #d4af37 100%)',
                        }}
                      />
                    </div>
                    <p className="text-xs text-neutral-400 leading-relaxed">{skill.detail}</p>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* 4. PROJECTS PAGE — Featured Multi-Image Gallery Grid */}
        <section id="projects" className="space-y-6 scroll-mt-24">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/10 pb-5">
            <div className="space-y-1.5">
              <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#a78bfa]">
                My Work
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-white">
                Featured Projects
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {projectCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setProjectFilter(cat)}
                  className={`px-3 py-1.5 text-xs font-mono transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                    projectFilter === cat
                      ? 'border-[#8b5cf6] bg-[#8b5cf6]/25 text-white'
                      : 'border-white/10 bg-white/[0.02] text-neutral-400 hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setFeaturedOnly((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono border cursor-pointer ${
                  featuredOnly
                    ? 'border-[#d4af37] bg-[#d4af37]/20 text-[#d4af37]'
                    : 'border-white/10 text-neutral-400 hover:text-white'
                }`}
              >
                <Star className="w-3 h-3" />
                Featured
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {filteredProjects.map((project) => {
              const photoCount = project.galleryImages?.length || 1;
              return (
                <article
                  key={project.id}
                  className="group relative flex flex-col overflow-hidden glass-panel transition-all duration-300 hover:border-[#8b5cf6]/60 hover:shadow-[0_0_26px_rgba(139,92,246,0.2)]"
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#050505]">
                    <img
                      src={resolvePortfolioImageUrl(project.imageUrl)}
                      alt={project.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-t from-[#050505] via-[#050505]/25 to-transparent"
                    />
                    {photoCount > 1 && (
                      <div className="absolute top-3 right-3 px-2 py-1 text-[10px] font-mono bg-[#050505]/80 border border-white/15 text-neutral-200 inline-flex items-center gap-1">
                        <ImageIcon className="w-3 h-3 text-cyan-300" />
                        {photoCount} Photos
                      </div>
                    )}
                    <div className="absolute inset-0 flex flex-col justify-end p-4 opacity-0 group-hover:opacity-100 transition-opacity duration-300 bg-[#050505]/78 backdrop-blur-xs">
                      <p className="text-xs text-neutral-200 leading-relaxed line-clamp-3 mb-3">
                        {project.description}
                      </p>
                      <button
                        type="button"
                        onClick={() => openProjectLightbox(project)}
                        className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-[0.14em] text-cyan-300 hover:text-white cursor-pointer"
                      >
                        Open Project Gallery
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex-1 p-5 flex flex-col justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                        <span className="text-[#d4af37] uppercase tracking-wider truncate">
                          {project.category}
                        </span>
                        {project.featured && (
                          <span className="inline-flex items-center gap-1 text-[#a78bfa]">
                            <Star className="w-3 h-3 fill-current" />
                            Featured
                          </span>
                        )}
                      </div>
                      <h3 className="font-display text-lg font-semibold text-white leading-snug">
                        {project.title}
                      </h3>
                      <p className="text-xs text-neutral-300 leading-relaxed">{project.subtitle}</p>
                    </div>

                    <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono text-[11px] text-neutral-400 truncate">
                        {project.tags.slice(0, 3).join(' · ')}
                      </span>
                      <button
                        type="button"
                        onClick={() => openProjectLightbox(project)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-cyan-300 hover:text-[#d4af37] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        View
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* 5. RESUME PAGE — 2-Column Layout: Work Experience (Left) + Education & Certifications (Right) */}
        <section id="resume" className="space-y-6 scroll-mt-24">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/10 pb-5">
            <div className="space-y-1.5">
              <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#d4af37]">
                My Resume
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-white">
                Experience That Shapes Excellence
              </h2>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-mono text-white border border-white/20 hover:border-[#d4af37] hover:text-[#d4af37] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Print / Save PDF
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Work Experience Column */}
            <div className="lg:col-span-7 space-y-4">
              <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.16em] text-cyan-300">
                <Briefcase className="w-4 h-4" />
                Work Experience
              </div>
              <div className="relative pl-5 border-l border-[#8b5cf6]/40 space-y-5">
                {cms.experience.map((exp) => (
                  <div key={exp.id} className="relative glass-panel p-5 border-white/10 space-y-2.5">
                    <div
                      aria-hidden="true"
                      className="absolute -left-[25px] top-6 w-2.5 h-2.5 bg-[#8b5cf6] border border-[#050505]"
                    />
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="font-display text-base sm:text-lg font-semibold text-white">
                        {exp.role}
                      </h3>
                      <span className="font-mono text-xs text-[#d4af37] tabular-nums">
                        {exp.period}
                      </span>
                    </div>
                    <div className="text-xs font-mono text-cyan-300">
                      {exp.organization} · {exp.location}
                    </div>
                    <p className="text-xs sm:text-sm text-neutral-300 leading-relaxed">
                      {exp.summary}
                    </p>
                    <ul className="space-y-1 text-xs text-neutral-400">
                      {exp.highlights.map((h) => (
                        <li key={h} className="flex items-start gap-2">
                          <span className="text-[#a78bfa]">▸</span>
                          <span>{h}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>

            {/* Education & Certifications Column */}
            <div className="lg:col-span-5 space-y-6">
              <div className="space-y-4">
                <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.16em] text-[#a78bfa]">
                  <GraduationCap className="w-4 h-4" />
                  Education
                </div>
                {cms.education.map((edu) => (
                  <div key={edu.id} className="glass-panel p-5 border-white/10 space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="font-display text-base font-semibold text-white">
                        {edu.degree}
                      </h3>
                      <span className="font-mono text-xs text-[#d4af37] tabular-nums shrink-0">
                        {edu.period}
                      </span>
                    </div>
                    <div className="text-xs font-mono text-cyan-300">{edu.institution}</div>
                    {edu.detail && (
                      <p className="text-xs text-neutral-400 leading-relaxed">{edu.detail}</p>
                    )}
                  </div>
                ))}
              </div>

              <div className="space-y-4">
                <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.16em] text-[#d4af37]">
                  <Award className="w-4 h-4" />
                  Certifications
                </div>
                {cms.certifications.map((cert) => (
                  <div key={cert.id} className="glass-panel p-4 border-white/10 space-y-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="text-sm font-semibold text-white">{cert.title}</h3>
                      <span className="font-mono text-xs text-cyan-300 tabular-nums shrink-0">
                        {cert.year}
                      </span>
                    </div>
                    <div className="text-xs text-neutral-400">
                      {cert.issuer} · <span className="font-mono text-neutral-500">{cert.credentialId}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 6. CONTACT PAGE — "Let's Collaborate" + Direct Info & Social Links (Left) + Form (Right) */}
        <section id="contact" className="scroll-mt-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 glass-panel glow-border p-7 sm:p-10">
            <div className="lg:col-span-5 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-cyan-300">
                  Let&apos;s Collaborate
                </div>
                <h2 className="font-display text-2xl sm:text-4xl font-semibold text-white">
                  Start a Project
                </h2>
                <p className="text-xs sm:text-sm text-neutral-300 leading-relaxed">
                  Have an idea, brand redesign, or custom web application in mind? Share a few
                  details and I&apos;ll reply promptly with clear next steps.
                </p>
              </div>

              <div className="space-y-3 text-xs font-mono text-neutral-200 border-t border-white/10 pt-5">
                <div className="flex items-center gap-3">
                  <Mail className="w-4 h-4 text-[#a78bfa] shrink-0" />
                  <span>{cms.profile.contactEmail}</span>
                </div>
                {cms.profile.contactPhone && (
                  <div className="flex items-center gap-3">
                    <Phone className="w-4 h-4 text-cyan-300 shrink-0" />
                    <span>{cms.profile.contactPhone}</span>
                  </div>
                )}
                <div className="flex items-center gap-3">
                  <MapPin className="w-4 h-4 text-[#d4af37] shrink-0" />
                  <span>{cms.profile.location}</span>
                </div>
                <div className="flex items-center gap-3 text-emerald-300">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>{cms.profile.availabilityLabel}</span>
                </div>
              </div>

              {visibleSocials.length > 0 && (
                <div className="space-y-2.5 border-t border-white/10 pt-5">
                  <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-neutral-400">
                    Connect Online
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {visibleSocials.map((soc) => (
                      <a
                        key={soc.id}
                        href={soc.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono text-neutral-200 border border-white/15 hover:border-cyan-400 hover:text-cyan-200 transition-colors"
                      >
                        <Globe className="w-3 h-3 text-[#a78bfa]" />
                        {soc.platform}
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <form onSubmit={handleContactSubmit} className="lg:col-span-7 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1.5">
                  <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-neutral-400">
                    Your Name *
                  </span>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Alex Mercer"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#080b10] border border-white/15 focus:border-[#8b5cf6] focus:outline-none text-white placeholder:text-neutral-600"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-neutral-400">
                    Email Address *
                  </span>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="alex@company.com"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#080b10] border border-white/15 focus:border-[#8b5cf6] focus:outline-none text-white placeholder:text-neutral-600"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <label className="block space-y-1.5">
                  <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-neutral-400">
                    Company / Brand
                  </span>
                  <input
                    type="text"
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    placeholder="Optional"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#080b10] border border-white/15 focus:border-[#8b5cf6] focus:outline-none text-white placeholder:text-neutral-600"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-neutral-400">
                    Project Type
                  </span>
                  <select
                    value={serviceFocus}
                    onChange={(e) => setServiceFocus(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm bg-[#080b10] border border-white/15 focus:border-[#8b5cf6] focus:outline-none text-white"
                  >
                    <option value="Website & Portfolio Ecosystem">Website &amp; Portfolio</option>
                    <option value="Brand Identity & UI/UX">Brand Identity &amp; UI/UX</option>
                    <option value="AI Automation & Dashboard">AI &amp; Admin Dashboard</option>
                    <option value="Interactive 3D Experience">Interactive 3D Web</option>
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-neutral-400">
                    Budget Range
                  </span>
                  <select
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm bg-[#080b10] border border-white/15 focus:border-[#8b5cf6] focus:outline-none text-white"
                  >
                    <option value="Under $10k">Under $10k</option>
                    <option value="$10k – $15k">$10k – $15k</option>
                    <option value="$15k – $25k">$15k – $25k</option>
                    <option value="$25k – $50k">$25k – $50k</option>
                    <option value="$50k+">$50k+</option>
                  </select>
                </label>
              </div>

              <label className="block space-y-1.5">
                <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-neutral-400">
                  Tell Me About Your Project *
                </span>
                <textarea
                  required
                  minLength={10}
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Share your goals, rough timeline, or any inspiration links..."
                  className="w-full px-3.5 py-2.5 text-sm bg-[#080b10] border border-white/15 focus:border-[#8b5cf6] focus:outline-none text-white placeholder:text-neutral-600 resize-y"
                />
              </label>

              {contactFeedback && (
                <div
                  role="status"
                  aria-live="polite"
                  className={`p-3.5 text-xs border flex items-start gap-2.5 ${
                    contactFeedback.tone === 'ok'
                      ? 'bg-emerald-950/35 border-emerald-500/40 text-emerald-200'
                      : 'bg-rose-950/35 border-rose-500/40 text-rose-200'
                  }`}
                >
                  {contactFeedback.tone === 'ok' && (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
                  )}
                  <div className="space-y-0.5">
                    <div>{contactFeedback.text}</div>
                    {contactFeedback.receiptHash && (
                      <div className="font-mono text-[10px] text-emerald-300/80">
                        Confirmation ID: {contactFeedback.receiptHash}
                      </div>
                    )}
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-xs font-semibold uppercase tracking-[0.16em] text-white disabled:opacity-60 transition-opacity cursor-pointer"
                style={{
                  backgroundImage: 'linear-gradient(135deg, #8b5cf6 0%, #06b6d4 100%)',
                  boxShadow: '0 0 20px rgba(139, 92, 246, 0.3)',
                }}
              >
                <Send className="w-3.5 h-3.5" />
                {submitting ? 'Sending Message...' : 'Send Message'}
              </button>
            </form>
          </div>
        </section>

        {/* Footer */}
        <footer className="border-t border-white/10 pt-8 pb-4 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs font-mono text-neutral-500">
          <div className="flex items-center gap-2.5">
            <img
              src={CROWN_FAVICON_IMG}
              alt="Camelot-OS Crest"
              referrerPolicy="no-referrer"
              className="w-4 h-4 object-cover border border-[#d4af37]/40"
            />
            <span>
              {cms.profile.brandName} · Personal Portfolio Ecosystem
            </span>
          </div>
          <button
            type="button"
            onClick={onSwitchToAdmin}
            className="text-[#d4af37] hover:text-cyan-300 transition-colors cursor-pointer"
          >
            Manage in Admin Dashboard →
          </button>
        </footer>
      </main>

      {/* Multi-Image Project Gallery Lightbox using official BrandedModalFrame */}
      {selectedProject && (
        <BrandedModalFrame
          title={selectedProject.title}
          subtitle={`${selectedProject.category} · ${selectedProject.client}`}
          titleId="portfolio-gallery-modal-title"
          onClose={() => setSelectedProject(null)}
          maxWidthClass="max-w-2xl"
          footer={
            <>
              <a
                href={selectedProject.liveUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-cyan-200 border border-cyan-500/35 hover:border-cyan-400 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Visit Live Project
              </a>
              <button
                type="button"
                onClick={() => setSelectedProject(null)}
                className="px-4 py-2 text-xs font-semibold text-[#080b10] bg-[#d4af37] hover:bg-[#e5c458] cursor-pointer"
              >
                Close
              </button>
            </>
          }
        >
          <div className="space-y-4 max-h-[68vh] overflow-y-auto pr-1">
            {/* Gallery Viewer */}
            <div className="relative aspect-[16/9] w-full overflow-hidden border border-white/10 bg-[#050505]">
              <img
                src={resolvePortfolioImageUrl(
                  lightboxGallery[lightboxImageIdx] ?? selectedProject.imageUrl,
                )}
                alt={selectedProject.title}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover object-center"
              />
              {lightboxGallery.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous image"
                    onClick={() =>
                      setLightboxImageIdx(
                        (i) => (i - 1 + lightboxGallery.length) % lightboxGallery.length,
                      )
                    }
                    className="absolute left-3 top-1/2 -translate-y-1/2 p-2 bg-[#050505]/80 border border-white/20 text-white hover:border-cyan-400 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next image"
                    onClick={() => setLightboxImageIdx((i) => (i + 1) % lightboxGallery.length)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-2 bg-[#050505]/80 border border-white/20 text-white hover:border-cyan-400 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <div className="absolute bottom-3 right-3 px-2.5 py-1 text-[11px] font-mono bg-[#050505]/80 border border-white/15 text-neutral-200 tabular-nums">
                    {lightboxImageIdx + 1} / {lightboxGallery.length}
                  </div>
                </>
              )}
            </div>

            {lightboxGallery.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {lightboxGallery.map((img, idx) => (
                  <button
                    key={`${img}-${idx}`}
                    type="button"
                    onClick={() => setLightboxImageIdx(idx)}
                    className={`w-16 h-12 shrink-0 overflow-hidden border cursor-pointer ${
                      idx === lightboxImageIdx
                        ? 'border-cyan-400 ring-1 ring-cyan-400'
                        : 'border-white/15 opacity-60 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={resolvePortfolioImageUrl(img)}
                      alt=""
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                <span className="text-[#d4af37]">{selectedProject.metrics}</span>
                <span className="text-emerald-400">{selectedProject.status}</span>
              </div>
              <p className="text-sm text-neutral-200 leading-relaxed">
                {selectedProject.description}
              </p>
              <div className="text-xs font-mono text-neutral-400">
                Highlights: {selectedProject.tags.join(' · ')}
              </div>
            </div>
          </div>
        </BrandedModalFrame>
      )}
    </div>
  );
}
