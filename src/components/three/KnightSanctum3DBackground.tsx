import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { KnightVisualStyle } from '../../shared/types.ts';

interface KnightSanctum3DBackgroundProps {
  visualStyle: KnightVisualStyle;
  isSpeaking: boolean;
  accentHex?: string;
}

const STYLE_ATMOSPHERE: Record<
  KnightVisualStyle,
  { bg: number; fog: number; key: number; rim: number; ring: number }
> = {
  realistic: {
    bg: 0x06080c,
    fog: 0x06080c,
    key: 0xffd18a,
    rim: 0xd4af37,
    ring: 0xd4af37,
  },
  'hyper-realistic': {
    bg: 0x050911,
    fog: 0x050911,
    key: 0xe6f7ff,
    rim: 0x22d3ee,
    ring: 0x22d3ee,
  },
  anime: {
    bg: 0x080712,
    fog: 0x080712,
    key: 0xfde68a,
    rim: 0x38bdf8,
    ring: 0xf59e0b,
  },
};

const _dummy = new THREE.Object3D();
const _targetColor = new THREE.Color();

export function KnightSanctum3DBackground({
  visualStyle,
  isSpeaking,
  accentHex = '#d4af37',
}: KnightSanctum3DBackgroundProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef({ visualStyle, isSpeaking, accentHex });
  stateRef.current = { visualStyle, isSpeaking, accentHex };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || 560;
    renderer.setSize(width, height);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const initialAtmo = STYLE_ATMOSPHERE[stateRef.current.visualStyle];
    scene.background = new THREE.Color(initialAtmo.bg);
    scene.fog = new THREE.FogExp2(initialAtmo.fog, 0.042);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 120);
    camera.position.set(0, 5.2, 13.5);
    camera.lookAt(0, 0.8, 0);

    // Three-point warm/cool Arthurian studio lighting
    const hemiLight = new THREE.HemisphereLight(0x88b4e8, 0x11131a, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(initialAtmo.key, 1.85);
    keyLight.position.set(6, 11, 8);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.PointLight(initialAtmo.rim, 28, 32, 1.6);
    rimLight.position.set(-7, 4.5, -6);
    scene.add(rimLight);

    const backLight = new THREE.PointLight(0xd4af37, 22, 30, 1.6);
    backLight.position.set(7, 3.8, -7);
    scene.add(backLight);

    // Disposables tracking
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      materials.push(m);
      return m;
    };

    // Ground floor plane
    const floorMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x090d14,
        roughness: 0.72,
        metalness: 0.35,
      }),
    );
    const floor = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(36, 48)), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.04;
    floor.receiveShadow = !isSoftwareGl;
    scene.add(floor);

    // Composite Procedural Round Table Sanctum Pedestal (6 distinct parts)
    const sanctumGroup = new THREE.Group();
    scene.add(sanctumGroup);

    const stoneMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x121824,
        roughness: 0.68,
        metalness: 0.28,
      }),
    );
    const goldMetalMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xd4af37,
        metalness: 0.92,
        roughness: 0.22,
        clearcoat: 0.4,
      }),
    );
    const ringGlowMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: initialAtmo.ring,
        emissive: initialAtmo.ring,
        emissiveIntensity: 0.9,
        roughness: 0.25,
        metalness: 0.7,
      }),
    );
    const innerRingMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x22d3ee,
        emissiveIntensity: 0.75,
        roughness: 0.2,
        metalness: 0.75,
      }),
    );

    // 1. Stepped octagonal dais
    const daisBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(5.6, 6.2, 0.28, 12)), stoneMat);
    daisBase.position.y = 0.14;
    sanctumGroup.add(daisBase);

    // 2. Inner forged iron slab
    const daisTop = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(4.4, 4.7, 0.18, 12)), stoneMat);
    daisTop.position.y = 0.37;
    sanctumGroup.add(daisTop);

    // 3. Burnished gold outer bezel ring
    const outerBezel = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(5.55, 0.06, 12, 64)), goldMetalMat);
    outerBezel.rotation.x = Math.PI / 2;
    outerBezel.position.y = 0.3;
    sanctumGroup.add(outerBezel);

    // 4. Primary orbital runic ring (rotates)
    const orbitalRingA = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(4.8, 0.035, 10, 72)), ringGlowMat);
    orbitalRingA.rotation.x = Math.PI / 2;
    orbitalRingA.position.y = 0.55;
    sanctumGroup.add(orbitalRingA);

    // 5. Secondary counter-rotating cybernetic ring
    const orbitalRingB = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(3.4, 0.028, 10, 64)), innerRingMat);
    orbitalRingB.rotation.x = Math.PI / 2;
    orbitalRingB.position.y = 0.82;
    sanctumGroup.add(orbitalRingB);

    // 6. Central holographic crest prism
    const coreCrest = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.55, 0)), goldMetalMat);
    coreCrest.position.y = 1.65;
    sanctumGroup.add(coreCrest);

    // Ring of 8 Cathedral Obsidian Monoliths (InstancedMesh)
    const pillarGeo = trackGeo(new THREE.BoxGeometry(0.68, 7.2, 0.68));
    const pillarMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x0e141f,
        roughness: 0.52,
        metalness: 0.58,
      }),
    );
    const pillarCount = 8;
    const pillars = new THREE.InstancedMesh(pillarGeo, pillarMat, pillarCount);
    for (let i = 0; i < pillarCount; i++) {
      const angle = (i / pillarCount) * Math.PI * 2 + Math.PI / 8;
      const radius = 10.6;
      _dummy.position.set(Math.cos(angle) * radius, 3.6, Math.sin(angle) * radius - 1.5);
      _dummy.rotation.set(0, -angle, 0);
      _dummy.scale.set(1, 0.85 + (i % 3) * 0.14, 1);
      _dummy.updateMatrix();
      pillars.setMatrixAt(i, _dummy.matrix);
    }
    pillars.instanceMatrix.needsUpdate = true;
    pillars.computeBoundingSphere();
    scene.add(pillars);

    // Floating Citadel Embers / Data Sparks (InstancedMesh)
    const emberCount = 56;
    const emberGeo = trackGeo(new THREE.OctahedronGeometry(0.055, 0));
    const emberMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
      }),
    );
    const embers = new THREE.InstancedMesh(emberGeo, emberMat, emberCount);
    embers.frustumCulled = false;
    const emberSeeds = Array.from({ length: emberCount }, (_, i) => ({
      angle: (i / emberCount) * Math.PI * 2,
      radius: 2.2 + (i % 9) * 0.95,
      height: 0.4 + Math.random() * 5.2,
      speed: (0.14 + Math.random() * 0.25) * (i % 2 === 0 ? 1 : -1),
      bob: Math.random() * Math.PI * 2,
    }));
    const goldCol = new THREE.Color(0xd4af37);
    const cyanCol = new THREE.Color(0x22d3ee);
    for (let i = 0; i < emberCount; i++) {
      embers.setColorAt(i, i % 3 === 0 ? cyanCol : goldCol);
    }
    if (embers.instanceColor) embers.instanceColor.needsUpdate = true;
    scene.add(embers);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.getElapsedTime();
      const { visualStyle: style, isSpeaking: speaking } = stateRef.current;
      const atmo = STYLE_ATMOSPHERE[style];

      // Smooth atmospheric color interpolation
      _targetColor.setHex(atmo.bg);
      (scene.background as THREE.Color).lerp(_targetColor, 1 - Math.exp(-3 * delta));
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.copy(scene.background as THREE.Color);
      }
      _targetColor.setHex(atmo.ring);
      ringGlowMat.color.lerp(_targetColor, 1 - Math.exp(-4 * delta));
      ringGlowMat.emissive.lerp(_targetColor, 1 - Math.exp(-4 * delta));
      _targetColor.setHex(atmo.rim);
      rimLight.color.lerp(_targetColor, 1 - Math.exp(-4 * delta));

      const excite = speaking ? 2.1 : 1.0;
      const speedMul = prefersReduced ? 0 : excite;

      orbitalRingA.rotation.z += delta * 0.22 * speedMul;
      orbitalRingB.rotation.z -= delta * 0.34 * speedMul;
      coreCrest.rotation.y += delta * 0.55 * speedMul;
      coreCrest.position.y = 1.65 + (prefersReduced ? 0 : Math.sin(elapsed * 1.6) * 0.18);

      const pulseScale = speaking ? 1 + Math.sin(elapsed * 9) * 0.045 : 1;
      orbitalRingA.scale.set(pulseScale, pulseScale, 1);
      orbitalRingB.scale.set(1 / pulseScale, 1 / pulseScale, 1);
      ringGlowMat.emissiveIntensity = speaking
        ? 1.45 + Math.sin(elapsed * 10) * 0.35
        : 0.85;

      // Update floating embers
      for (let i = 0; i < emberCount; i++) {
        const seed = emberSeeds[i];
        const a = seed.angle + elapsed * seed.speed * (prefersReduced ? 0 : 1);
        const y = seed.height + (prefersReduced ? 0 : Math.sin(elapsed * 1.2 + seed.bob) * 0.35);
        _dummy.position.set(Math.cos(a) * seed.radius, y, Math.sin(a) * seed.radius);
        _dummy.rotation.set(a, a * 0.7, 0);
        const sc = speaking ? 1.25 : 0.9;
        _dummy.scale.setScalar(sc);
        _dummy.updateMatrix();
        embers.setMatrixAt(i, _dummy.matrix);
      }
      embers.instanceMatrix.needsUpdate = true;

      // Subtle camera breathing sway
      if (!prefersReduced) {
        camera.position.x = Math.sin(elapsed * 0.18) * 1.1;
        camera.position.y = 5.15 + Math.cos(elapsed * 0.22) * 0.22;
        camera.lookAt(0, 1.0, 0);
      }

      renderer.render(scene, camera);

      if (prefersReduced) return;
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    const handleResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || 560;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (prefersReduced) renderer.render(scene, camera);
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
    };
    const onContextRestored = () => {
      if (!disposed) tick();
    };

    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);
    window.addEventListener('resize', handleResize);
    tick();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className="absolute inset-0 w-full h-full pointer-events-none"
    />
  );
}
