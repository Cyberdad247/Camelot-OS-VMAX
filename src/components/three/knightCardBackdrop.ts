import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { KnightDivision, SwarmKnight } from '../../shared/types.ts';

export interface KnightCardRenderTarget {
  id: string;
  knight: SwarmKnight;
  canvas: HTMLCanvasElement;
  selected: boolean;
  hovered: boolean;
  pointerX: number; // -1..1
  pointerY: number; // -1..1
  visible: boolean;
  renderedOnce: boolean;
}

interface DivisionVisualTheme {
  bgHex: number;
  primaryHex: number;
  trimHex: number;
  coreHex: number;
  rimHex: number;
  variant: 'crown' | 'obelisk' | 'signal' | 'bastion' | 'conduit';
}

export const DIVISION_THEMES: Record<KnightDivision, DivisionVisualTheme> = {
  'Authority Chain': {
    bgHex: 0x070a10,
    primaryHex: 0x1e2634,
    trimHex: 0xd4af37,
    coreHex: 0xf0c954,
    rimHex: 0x8bb4e8,
    variant: 'crown',
  },
  'Executive Knights': {
    bgHex: 0x09090d,
    primaryHex: 0x262119,
    trimHex: 0xe0ba52,
    coreHex: 0xf59e0b,
    rimHex: 0xd4af37,
    variant: 'obelisk',
  },
  'Streaming & Customer Ops': {
    bgHex: 0x060d0c,
    primaryHex: 0x142c28,
    trimHex: 0x34d399,
    coreHex: 0x10b981,
    rimHex: 0x5eead4,
    variant: 'signal',
  },
  'Property & Asset Logistics': {
    bgHex: 0x090b10,
    primaryHex: 0x242830,
    trimHex: 0xc99a5b,
    coreHex: 0xeab308,
    rimHex: 0x94a3b8,
    variant: 'bastion',
  },
  'Core Engineering Vanguard': {
    bgHex: 0x070b12,
    primaryHex: 0x1c293a,
    trimHex: 0x93c5fd,
    coreHex: 0x38bdf8,
    rimHex: 0xd4af37,
    variant: 'conduit',
  },
};

function hashKnightId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

class SharedKnightCard3DEngine {
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private primaryMat: THREE.MeshStandardMaterial | null = null;
  private trimMat: THREE.MeshStandardMaterial | null = null;
  private coreMat: THREE.MeshStandardMaterial | null = null;
  private gridMat: THREE.MeshStandardMaterial | null = null;
  private keyLight: THREE.DirectionalLight | null = null;
  private rimLight: THREE.DirectionalLight | null = null;
  private coreLight: THREE.PointLight | null = null;

  private variants: Record<DivisionVisualTheme['variant'], THREE.Group> | null = null;
  private floatingShards: THREE.Mesh[] = [];
  private outerRing: THREE.Mesh | null = null;
  private innerRing: THREE.Mesh | null = null;
  private stageRoot: THREE.Group | null = null;

  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];

  private targets = new Map<string, KnightCardRenderTarget>();
  private rafId = 0;
  private timeoutId = 0;
  private running = false;
  private isSoftwareGl = false;
  private webglFailed = false;
  private startTime = performance.now();

  private readonly renderW = 360;
  private readonly renderH = 220;

  private initIfNeeded(): boolean {
    if (this.webglFailed) return false;
    if (this.renderer && this.scene && this.camera) return true;

    try {
      const probe = document.createElement('canvas');
      const gl =
        probe.getContext('webgl2') ||
        (probe.getContext('webgl') as WebGLRenderingContext | null);
      if (!gl) {
        this.webglFailed = true;
        return false;
      }
      const debugExt = gl.getExtension('WEBGL_debug_renderer_info');
      const gpuName = debugExt
        ? String(gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL) || '')
        : '';
      this.isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpuName);

      const renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        alpha: false,
        powerPreference: this.isSoftwareGl ? 'low-power' : 'high-performance',
        preserveDrawingBuffer: true,
      });
      renderer.setPixelRatio(1);
      renderer.setSize(this.renderW, this.renderH, false);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer = renderer;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x070a10);
      scene.fog = new THREE.FogExp2(0x070a10, 0.14);
      this.scene = scene;

      const pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      const envRT = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = envRT.texture;
      scene.environmentIntensity = 0.9;
      roomEnv.dispose();
      pmrem.dispose();
      this.envRT = envRT;

      const camera = new THREE.PerspectiveCamera(40, this.renderW / this.renderH, 0.1, 30);
      camera.position.set(0.35, 0.65, 4.1);
      camera.lookAt(0.45, 0.05, 0);
      this.camera = camera;

      // 3-point lighting
      scene.add(new THREE.HemisphereLight(0xb8cbe8, 0x080c12, 0.65));
      const keyLight = new THREE.DirectionalLight(0xfff0d4, 2.2);
      keyLight.position.set(3.5, 4.8, 4.2);
      scene.add(keyLight);
      this.keyLight = keyLight;

      const rimLight = new THREE.DirectionalLight(0x8bb4e8, 1.55);
      rimLight.position.set(-4.2, 2.8, -3.5);
      scene.add(rimLight);
      this.rimLight = rimLight;

      const coreLight = new THREE.PointLight(0xf0c954, 1.8, 7.5, 2);
      coreLight.position.set(0.75, 0.35, 1.15);
      scene.add(coreLight);
      this.coreLight = coreLight;

      // Shared PBR materials dynamically tuned per Knight
      const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
        this.geometries.push(g);
        return g;
      };
      const trackMat = <T extends THREE.Material>(m: T): T => {
        this.materials.push(m);
        return m;
      };

      const primaryMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x1e2634,
          metalness: 0.88,
          roughness: 0.24,
        }),
      );
      const trimMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xd4af37,
          metalness: 0.94,
          roughness: 0.18,
        }),
      );
      const coreMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xf0c954,
          emissive: 0xf0c954,
          emissiveIntensity: 1.55,
          metalness: 0.35,
          roughness: 0.14,
        }),
      );
      const gridMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x141c28,
          metalness: 0.72,
          roughness: 0.48,
          wireframe: true,
        }),
      );
      this.primaryMat = primaryMat;
      this.trimMat = trimMat;
      this.coreMat = coreMat;
      this.gridMat = gridMat;

      // Architectural Perspective Floor Plane
      const floorGrid = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(14, 14, 18, 18)), gridMat);
      floorGrid.rotation.x = -Math.PI / 2;
      floorGrid.position.y = -1.35;
      scene.add(floorGrid);

      // Focal 3D Sculpture Group offset to right-center so left-aligned 2D card text stays crisp
      const stageRoot = new THREE.Group();
      stageRoot.position.set(0.85, 0.05, 0);
      scene.add(stageRoot);
      this.stageRoot = stageRoot;

      // Shared Dual Astrolabe Rings
      const outerRing = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(1.22, 0.022, 10, 56)),
        trimMat,
      );
      outerRing.rotation.x = Math.PI / 2.6;
      stageRoot.add(outerRing);
      this.outerRing = outerRing;

      const innerRing = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(0.86, 0.016, 10, 44)),
        coreMat,
      );
      innerRing.rotation.y = Math.PI / 3;
      stageRoot.add(innerRing);
      this.innerRing = innerRing;

      // 5 Distinct Division 3D Sculptures
      const crownGroup = new THREE.Group();
      {
        const spire = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.18, 0.56, 1.65, 8)),
          primaryMat,
        );
        crownGroup.add(spire);
        const crystal = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.32, 0)), coreMat);
        crystal.position.y = 0.95;
        crystal.scale.set(0.85, 1.35, 0.85);
        crownGroup.add(crystal);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const fin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.85, 0.24)), trimMat);
          fin.position.set(Math.cos(a) * 0.44, -0.15, Math.sin(a) * 0.44);
          fin.rotation.y = -a;
          crownGroup.add(fin);
        }
      }

      const obeliskGroup = new THREE.Group();
      {
        const pillar = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.24, 0.46, 1.75, 4)),
          primaryMat,
        );
        obeliskGroup.add(pillar);
        const cap = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.26, 0.42, 4)), trimMat);
        cap.position.y = 1.08;
        obeliskGroup.add(cap);
        const belt = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.55, 0.035, 8, 4)), coreMat);
        belt.rotation.x = Math.PI / 2;
        belt.position.y = 0.25;
        obeliskGroup.add(belt);
      }

      const signalGroup = new THREE.Group();
      {
        const shaft = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 1.8, 12)),
          primaryMat,
        );
        signalGroup.add(shaft);
        for (let i = -2; i <= 2; i++) {
          const disc = new THREE.Mesh(
            trackGeo(new THREE.TorusGeometry(0.34 + (2 - Math.abs(i)) * 0.16, 0.028, 10, 32)),
            i === 0 ? coreMat : trimMat,
          );
          disc.rotation.x = Math.PI / 2;
          disc.position.y = i * 0.32;
          signalGroup.add(disc);
        }
      }

      const bastionGroup = new THREE.Group();
      {
        const coreCube = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.88, 0.88, 0.88)), primaryMat);
        coreCube.rotation.set(0.55, 0.78, 0.2);
        bastionGroup.add(coreCube);
        const frame = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(1.06, 1.06, 1.06)),
          trackMat(
            new THREE.MeshStandardMaterial({
              color: 0xd4af37,
              metalness: 0.9,
              roughness: 0.2,
              wireframe: true,
            }),
          ),
        );
        frame.rotation.set(0.55, 0.78, 0.2);
        bastionGroup.add(frame);
        const gem = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.36, 0)), coreMat);
        bastionGroup.add(gem);
      }

      const conduitGroup = new THREE.Group();
      {
        const icosa = new THREE.Mesh(trackGeo(new THREE.IcosahedronGeometry(0.56, 0)), primaryMat);
        conduitGroup.add(icosa);
        const innerCore = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.34, 0)), coreMat);
        conduitGroup.add(innerCore);
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2;
          const pylon = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 1.35, 0.11)), trimMat);
          pylon.position.set(Math.cos(a) * 0.74, 0, Math.sin(a) * 0.74);
          pylon.rotation.z = Math.cos(a) * 0.22;
          conduitGroup.add(pylon);
        }
      }

      stageRoot.add(crownGroup, obeliskGroup, signalGroup, bastionGroup, conduitGroup);
      this.variants = {
        crown: crownGroup,
        obelisk: obeliskGroup,
        signal: signalGroup,
        bastion: bastionGroup,
        conduit: conduitGroup,
      };

      // Floating peripheral geometric shards for depth parallax
      const shardGeo = trackGeo(new THREE.OctahedronGeometry(0.085, 0));
      for (let i = 0; i < 6; i++) {
        const mesh = new THREE.Mesh(shardGeo, i % 2 === 0 ? trimMat : coreMat);
        stageRoot.add(mesh);
        this.floatingShards.push(mesh);
      }

      return true;
    } catch {
      this.webglFailed = true;
      return false;
    }
  }

  private drawFallbackBackdrop(target: KnightCardRenderTarget) {
    const ctx = target.canvas.getContext('2d');
    if (!ctx) return;
    const w = target.canvas.width;
    const h = target.canvas.height;
    const theme = DIVISION_THEMES[target.knight.division] ?? DIVISION_THEMES['Authority Chain'];
    const coreHex = `#${theme.coreHex.toString(16).padStart(6, '0')}`;
    const bgHex = `#${theme.bgHex.toString(16).padStart(6, '0')}`;

    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, w, h);

    const grad = ctx.createRadialGradient(w * 0.76, h * 0.45, 10, w * 0.76, h * 0.45, w * 0.55);
    grad.addColorStop(0, `${coreHex}40`);
    grad.addColorStop(1, 'rgba(8, 11, 16, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = `${coreHex}55`;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(w * 0.76, h * 0.48, h * 0.34, 0, Math.PI * 2);
    ctx.stroke();
  }

  private renderTarget(target: KnightCardRenderTarget, elapsed: number) {
    if (
      !this.renderer ||
      !this.scene ||
      !this.camera ||
      !this.primaryMat ||
      !this.trimMat ||
      !this.coreMat ||
      !this.gridMat ||
      !this.rimLight ||
      !this.coreLight ||
      !this.variants ||
      !this.stageRoot ||
      !this.outerRing ||
      !this.innerRing
    ) {
      this.drawFallbackBackdrop(target);
      return;
    }

    const theme = DIVISION_THEMES[target.knight.division] ?? DIVISION_THEMES['Authority Chain'];
    const seed = hashKnightId(target.knight.id);
    const phase = seed * Math.PI * 2;
    const speedBoost = target.hovered ? 1.85 : target.selected ? 1.35 : 1.0;

    (this.scene.background as THREE.Color).setHex(theme.bgHex);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setHex(theme.bgHex);
    }

    this.primaryMat.color.setHex(theme.primaryHex);
    this.trimMat.color.setHex(theme.trimHex);
    this.coreMat.color.setHex(theme.coreHex);
    this.coreMat.emissive.setHex(theme.coreHex);
    this.coreMat.emissiveIntensity = target.selected ? 2.1 : target.hovered ? 1.85 : 1.35;
    this.gridMat.color.setHex(theme.primaryHex);
    this.rimLight.color.setHex(theme.rimHex);
    this.coreLight.color.setHex(theme.coreHex);
    this.coreLight.intensity = target.selected ? 2.6 : target.hovered ? 2.2 : 1.5;

    for (const [key, group] of Object.entries(this.variants)) {
      group.visible = key === theme.variant;
      if (group.visible) {
        group.rotation.y = phase + elapsed * (0.34 + seed * 0.2) * speedBoost;
        group.rotation.x = Math.sin(elapsed * 0.5 + phase) * 0.08 + target.pointerY * 0.18;
        group.rotation.z = target.pointerX * -0.14;
      }
    }

    this.outerRing.rotation.z = phase + elapsed * 0.48 * speedBoost;
    this.outerRing.rotation.x = Math.PI / 2.6 + Math.sin(phase + elapsed * 0.4) * 0.12;
    this.innerRing.rotation.x = -phase - elapsed * 0.62 * speedBoost;
    this.innerRing.rotation.y = Math.PI / 3 + elapsed * 0.35;

    for (let i = 0; i < this.floatingShards.length; i++) {
      const shard = this.floatingShards[i];
      const angle = phase + (i / this.floatingShards.length) * Math.PI * 2 + elapsed * (0.28 + (i % 3) * 0.08);
      const radius = 1.05 + (i % 2) * 0.38;
      shard.position.set(
        Math.cos(angle) * radius,
        Math.sin(angle * 1.6 + phase) * 0.62,
        Math.sin(angle) * radius,
      );
      shard.rotation.y = elapsed * 1.1 + i;
      shard.rotation.x = elapsed * 0.7 + phase;
    }

    this.camera.position.x = 0.25 + target.pointerX * 0.38;
    this.camera.position.y = 0.62 + target.pointerY * 0.25;
    this.camera.lookAt(0.42, 0.02, 0);

    this.renderer.render(this.scene, this.camera);

    const ctx = target.canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(this.renderer.domElement, 0, 0, target.canvas.width, target.canvas.height);
    }
    target.renderedOnce = true;
  }

  private tick = () => {
    if (!this.running) return;
    const elapsed = (performance.now() - this.startTime) / 1000;

    for (const target of this.targets.values()) {
      if (target.visible || !target.renderedOnce) {
        this.renderTarget(target, elapsed);
      }
    }

    if (this.isSoftwareGl) {
      this.timeoutId = window.setTimeout(() => {
        this.rafId = window.requestAnimationFrame(this.tick);
      }, 120);
    } else {
      this.rafId = window.requestAnimationFrame(this.tick);
    }
  };

  public register(target: KnightCardRenderTarget) {
    this.targets.set(target.id, target);
    const ok = this.initIfNeeded();
    if (!ok) {
      this.drawFallbackBackdrop(target);
      return;
    }
    // Render immediately so cards appear populated on frame 1
    this.renderTarget(target, (performance.now() - this.startTime) / 1000);

    if (!this.running) {
      this.running = true;
      this.rafId = window.requestAnimationFrame(this.tick);
    }
  }

  public update(id: string, patch: Partial<KnightCardRenderTarget>) {
    const existing = this.targets.get(id);
    if (!existing) return;
    Object.assign(existing, patch);
  }

  public unregister(id: string) {
    this.targets.delete(id);
    if (this.targets.size === 0) {
      this.stopAndDispose();
    }
  }

  private stopAndDispose() {
    this.running = false;
    window.cancelAnimationFrame(this.rafId);
    window.clearTimeout(this.timeoutId);
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    this.geometries = [];
    this.materials = [];
    this.floatingShards = [];
    this.envRT?.dispose();
    this.envRT = null;
    this.renderer?.dispose();
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.variants = null;
  }
}

export const knightCard3DEngine = new SharedKnightCard3DEngine();
