import * as THREE from 'three';
import type {
  ArmorAlloyId,
  AvatarKnightSpec,
  CoreColorId,
  HelmStyleId,
  KickboxAvatarState,
  NodeRecord,
} from '../../shared/types.ts';

interface AlloyMaterialSet {
  primaryColor: number;
  primaryMetalness: number;
  primaryRoughness: number;
  trimColor: number;
  trimMetalness: number;
  trimRoughness: number;
  undersuitColor: number;
  undersuitMetalness: number;
  undersuitRoughness: number;
  mantleColor: number;
}

const ALLOY_PRESETS: Record<ArmorAlloyId, AlloyMaterialSet> = {
  'obsidian-steel': {
    primaryColor: 0x1e2531,
    primaryMetalness: 0.88,
    primaryRoughness: 0.25,
    trimColor: 0xd4af37,
    trimMetalness: 0.94,
    trimRoughness: 0.17,
    undersuitColor: 0x0b0f16,
    undersuitMetalness: 0.22,
    undersuitRoughness: 0.66,
    mantleColor: 0x10151f,
  },
  'burnished-gold': {
    primaryColor: 0xc29b38,
    primaryMetalness: 0.92,
    primaryRoughness: 0.22,
    trimColor: 0x1a212c,
    trimMetalness: 0.84,
    trimRoughness: 0.34,
    undersuitColor: 0x0e1118,
    undersuitMetalness: 0.2,
    undersuitRoughness: 0.68,
    mantleColor: 0x1b1510,
  },
  'titanium-slate': {
    primaryColor: 0x627084,
    primaryMetalness: 0.86,
    primaryRoughness: 0.24,
    trimColor: 0xe2c46c,
    trimMetalness: 0.92,
    trimRoughness: 0.18,
    undersuitColor: 0x111722,
    undersuitMetalness: 0.24,
    undersuitRoughness: 0.64,
    mantleColor: 0x141b26,
  },
  'emerald-plate': {
    primaryColor: 0x143d34,
    primaryMetalness: 0.86,
    primaryRoughness: 0.26,
    trimColor: 0xd4af37,
    trimMetalness: 0.93,
    trimRoughness: 0.18,
    undersuitColor: 0x091311,
    undersuitMetalness: 0.2,
    undersuitRoughness: 0.68,
    mantleColor: 0x0c1e1a,
  },
};

const CORE_COLORS: Record<CoreColorId, number> = {
  'luxora-gold': 0xf0c954,
  'emerald-pulse': 0x10b981,
  'crimson-guard': 0xef4444,
  'frost-silver': 0x93c5fd,
};

export interface ExplodablePart {
  object: THREE.Object3D;
  basePos: THREE.Vector3;
  explodeOffset: THREE.Vector3;
}

export interface OrbitNodeEntry {
  nodeId: string;
  group: THREE.Group;
  coreMesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
  angleOffset: number;
  radius: number;
  height: number;
  speed: number;
  status: NodeRecord['status'];
}

export interface KnightAssemblyHandle {
  root: THREE.Group;
  orbitGroup: THREE.Group;
  explodableParts: ExplodablePart[];
  orbitEntries: OrbitNodeEntry[];
  coreLight: THREE.PointLight;
  applySpec: (spec: AvatarKnightSpec) => void;
  setForgePhysics: (heat: number, impactPulse: number) => void;
  setCognitiveState: (state: KickboxAvatarState, viseme?: number) => void;
  syncOrbitNodes: (nodes: NodeRecord[]) => void;
  updateAnimation: (
    elapsed: number,
    dt: number,
    explodeTarget: number,
    selectedNodeId: string | null,
  ) => void;
  dispose: () => void;
}

function createBrushedMetalTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#c8ced8';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 2) {
      const shade = 188 + Math.floor(((Math.sin(y * 0.37) + 1) * 0.5) * 32);
      ctx.fillStyle = `rgb(${shade}, ${shade + 2}, ${shade + 6})`;
      ctx.fillRect(0, y, 256, 1);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 42; i++) {
      const y = (i * 29) % 256;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y + ((i % 3) - 1) * 4);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = Math.min(4, maxAnisotropy);
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 18, 128, 128, 122);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.32)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCrestGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.24);
  shape.lineTo(0.16, 0.08);
  shape.lineTo(0.1, -0.2);
  shape.lineTo(0, -0.28);
  shape.lineTo(-0.1, -0.2);
  shape.lineTo(-0.16, 0.08);
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.014,
    bevelSegments: 2,
  });
  geom.center();
  return geom;
}

function createSwordBladeGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 1.55);
  shape.lineTo(0.068, 1.28);
  shape.lineTo(0.056, 0);
  shape.lineTo(-0.056, 0);
  shape.lineTo(-0.068, 1.28);
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 1,
  });
  geom.translate(0, 0, -0.011);
  return geom;
}

function createWingGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(0.28, 0.16);
  shape.lineTo(0.36, 0.34);
  shape.lineTo(0.14, 0.22);
  shape.lineTo(0.02, 0.12);
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 1,
  });
  geom.translate(0, 0, -0.011);
  return geom;
}

export function createAvatarKnightAssembly(
  initialSpec: AvatarKnightSpec,
  initialNodes: NodeRecord[],
  maxAnisotropy: number,
  enableShadows: boolean,
): KnightAssemblyHandle {
  const root = new THREE.Group();
  root.name = 'AvatarKnightRoot';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const explodableParts: ExplodablePart[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const brushedTex = createBrushedMetalTexture(maxAnisotropy);
  const shadowTex = createContactShadowTexture();
  textures.push(brushedTex, shadowTex);

  const primaryMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e2531,
      metalness: 0.88,
      roughness: 0.25,
      roughnessMap: brushedTex,
    }),
  );
  const trimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd4af37,
      metalness: 0.94,
      roughness: 0.17,
    }),
  );
  const undersuitMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0b0f16,
      metalness: 0.22,
      roughness: 0.66,
    }),
  );
  const mantleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x10151f,
      metalness: 0.14,
      roughness: 0.82,
      side: THREE.DoubleSide,
    }),
  );
  const coreMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf0c954,
      emissive: 0xf0c954,
      emissiveIntensity: 1.5,
      metalness: 0.35,
      roughness: 0.14,
    }),
  );
  const pedestalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0d121a,
      metalness: 0.58,
      roughness: 0.44,
    }),
  );
  const bladeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9aa6b8,
      metalness: 0.94,
      roughness: 0.14,
      roughnessMap: brushedTex,
    }),
  );

  const setShadow = (mesh: THREE.Mesh, cast = true, receive = true) => {
    mesh.castShadow = enableShadows && cast;
    mesh.receiveShadow = enableShadows && receive;
    return mesh;
  };

  const registerExplodable = (
    object: THREE.Object3D,
    explodeOffset: [number, number, number],
  ) => {
    explodableParts.push({
      object,
      basePos: object.position.clone(),
      explodeOffset: new THREE.Vector3(...explodeOffset),
    });
  };

  // --- Contact shadow plane (grounded at y = 0.002) ---
  const contactPlane = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(4.6, 4.6)),
    trackMat(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
      }),
    ),
  );
  contactPlane.rotation.x = -Math.PI / 2;
  contactPlane.position.y = 0.002;
  root.add(contactPlane);

  // --- 1. Obsidian Spire Octagonal Pedestal (y: 0 -> 0.24) ---
  const pedestalGroup = new THREE.Group();
  const baseTier = setShadow(
    new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.36, 1.52, 0.14, 8)), pedestalMat),
    false,
    true,
  );
  baseTier.position.y = 0.07;
  pedestalGroup.add(baseTier);

  const upperTier = setShadow(
    new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.06, 1.24, 0.1, 8)), primaryMat),
    false,
    true,
  );
  upperTier.position.y = 0.19;
  pedestalGroup.add(upperTier);

  const runeRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.16, 0.016, 10, 48)),
    coreMat,
  );
  runeRing.rotation.x = Math.PI / 2;
  runeRing.position.y = 0.15;
  pedestalGroup.add(runeRing);

  const trimCollar = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.03, 0.014, 8, 8)),
    trimMat,
  );
  trimCollar.rotation.x = Math.PI / 2;
  trimCollar.rotation.z = Math.PI / 8;
  trimCollar.position.y = 0.245;
  pedestalGroup.add(trimCollar);
  root.add(pedestalGroup);

  // --- Knight Body Group seated cleanly at y = 0.24 ---
  const knightBody = new THREE.Group();
  knightBody.position.y = 0.24;
  root.add(knightBody);

  // --- 2. Articulated Legs, Greaves & Sabatons ---
  const legsGroup = new THREE.Group();
  const legGeoThigh = trackGeo(new THREE.CylinderGeometry(0.14, 0.12, 0.56, 8));
  const legGeoGreave = trackGeo(new THREE.CylinderGeometry(0.135, 0.105, 0.62, 8));
  const kneeGeo = trackGeo(new THREE.OctahedronGeometry(0.11, 0));
  const bootGeo = trackGeo(new THREE.BoxGeometry(0.22, 0.14, 0.38));

  for (const side of [-1, 1] as const) {
    const leg = new THREE.Group();
    leg.position.set(side * 0.23, 0, 0);

    const boot = setShadow(new THREE.Mesh(bootGeo, primaryMat));
    boot.position.set(0, 0.07, 0.05);
    leg.add(boot);

    const toeCap = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.08, 0.14)), trimMat),
    );
    toeCap.position.set(0, 0.055, 0.24);
    leg.add(toeCap);

    const greave = setShadow(new THREE.Mesh(legGeoGreave, primaryMat));
    greave.position.set(0, 0.44, 0);
    leg.add(greave);

    const knee = setShadow(new THREE.Mesh(kneeGeo, trimMat));
    knee.position.set(0, 0.77, 0.1);
    knee.scale.set(1, 1.15, 0.75);
    leg.add(knee);

    const thigh = setShadow(new THREE.Mesh(legGeoThigh, undersuitMat));
    thigh.position.set(0, 1.05, 0);
    leg.add(thigh);

    const cuisse = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.2, 0.42, 0.24)), primaryMat),
    );
    cuisse.position.set(side * 0.03, 1.06, 0.02);
    leg.add(cuisse);

    legsGroup.add(leg);
  }
  knightBody.add(legsGroup);
  registerExplodable(legsGroup, [0, -0.14, 0]);

  // --- 3. Pelvis, Armored Belt & Tassets ---
  const waistGroup = new THREE.Group();
  waistGroup.position.set(0, 1.36, 0);
  const pelvis = setShadow(
    new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.28, 0.25, 0.22, 8)), undersuitMat),
  );
  waistGroup.add(pelvis);

  const belt = setShadow(
    new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.31, 0.1, 8)), trimMat),
  );
  belt.position.y = 0.05;
  waistGroup.add(belt);

  const buckle = setShadow(
    new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.075, 0)), coreMat),
  );
  buckle.position.set(0, 0.05, 0.31);
  buckle.scale.set(1.1, 1.1, 0.5);
  waistGroup.add(buckle);

  for (const side of [-1, 1] as const) {
    const tasset = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.34, 0.28)), primaryMat),
    );
    tasset.position.set(side * 0.29, -0.13, 0.02);
    tasset.rotation.z = side * 0.18;
    waistGroup.add(tasset);
  }
  knightBody.add(waistGroup);

  // --- 4. Sculpted Cuirass, Beveled Arthurian Crest & Sovereign Core ---
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 1.88, 0);

  const coreSpine = setShadow(
    new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.24, 0.22, 0.72, 8)), undersuitMat),
  );
  torsoGroup.add(coreSpine);

  const chestPlate = setShadow(
    new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.42, 0.31, 0.68, 8)), primaryMat),
  );
  chestPlate.position.set(0, 0.04, 0.03);
  chestPlate.scale.set(1.06, 1, 0.84);
  torsoGroup.add(chestPlate);

  const gorget = setShadow(
    new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.22, 0.32, 0.16, 8)), trimMat),
  );
  gorget.position.set(0, 0.42, 0.01);
  torsoGroup.add(gorget);

  // Beveled ExtrudeGeometry Breastplate Crest
  const crestPlate = setShadow(new THREE.Mesh(trackGeo(createCrestGeometry()), trimMat));
  crestPlate.position.set(0, 0.08, 0.35);
  torsoGroup.add(crestPlate);

  const coreReactor = new THREE.Mesh(
    trackGeo(new THREE.OctahedronGeometry(0.095, 0)),
    coreMat,
  );
  coreReactor.position.set(0, 0.08, 0.4);
  coreReactor.scale.set(0.95, 1.35, 0.45);
  torsoGroup.add(coreReactor);

  const backPack = setShadow(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.56, 0.22)), primaryMat),
  );
  backPack.position.set(0, 0.08, -0.32);
  torsoGroup.add(backPack);

  const spineVents = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.1, 0.42, 0.04)),
    coreMat,
  );
  spineVents.position.set(0, 0.08, -0.43);
  torsoGroup.add(spineVents);

  knightBody.add(torsoGroup);
  registerExplodable(torsoGroup, [0, 0.12, 0.12]);

  // --- 5. Sovereign Cape / Rear Mantle ---
  const mantleGroup = new THREE.Group();
  mantleGroup.position.set(0, 2.22, -0.34);
  const mantleGeo = trackGeo(new THREE.PlaneGeometry(0.92, 1.85, 6, 8));
  const posAttr = mantleGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const t = (0.925 - y) / 1.85; // 0 at shoulders, 1 at hem
    const flare = 1 + t * 0.35;
    posAttr.setX(i, x * flare);
    posAttr.setZ(i, -t * 0.28 + Math.cos(x * 3.8) * 0.045 * t);
  }
  mantleGeo.computeVertexNormals();
  const mantleMesh = setShadow(new THREE.Mesh(mantleGeo, mantleMat), true, true);
  mantleMesh.position.set(0, -0.92, -0.06);
  mantleGroup.add(mantleMesh);
  knightBody.add(mantleGroup);
  registerExplodable(mantleGroup, [0, 0.05, -0.42]);

  // --- 6. Layered Articulated Pauldrons & Arms (L / R) ---
  const leftArmGroup = new THREE.Group();
  leftArmGroup.position.set(-0.56, 2.18, 0);
  const rightArmGroup = new THREE.Group();
  rightArmGroup.position.set(0.56, 2.18, 0);

  const buildPauldronAndArm = (side: -1 | 1, targetGroup: THREE.Group) => {
    const pauldronMain = setShadow(
      new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.27, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62)),
        primaryMat,
      ),
    );
    pauldronMain.rotation.z = side * -0.45;
    pauldronMain.position.set(side * 0.06, 0.04, 0);
    targetGroup.add(pauldronMain);

    const pauldronTrim = setShadow(
      new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.245, 0.022, 8, 20)), trimMat),
    );
    pauldronTrim.rotation.x = Math.PI / 2;
    pauldronTrim.rotation.y = side * 0.45;
    pauldronTrim.position.set(side * 0.08, -0.02, 0);
    targetGroup.add(pauldronTrim);

    const upperArm = setShadow(
      new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.095, 0.46, 8)), undersuitMat),
    );
    upperArm.position.set(side * 0.06, -0.28, 0);
    upperArm.rotation.z = side * 0.08;
    targetGroup.add(upperArm);

    const elbow = setShadow(
      new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.095, 0)), trimMat),
    );
    elbow.position.set(side * 0.08, -0.52, 0.03);
    targetGroup.add(elbow);

    const vambrace = setShadow(
      new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.085, 0.44, 8)), primaryMat),
    );
    if (side === 1) {
      // Right arm angles forward to clasp Excalibur's hilt
      vambrace.position.set(0.06, -0.7, 0.16);
      vambrace.rotation.x = -0.68;
      vambrace.rotation.z = -0.18;
    } else {
      vambrace.position.set(-0.08, -0.74, 0.04);
      vambrace.rotation.x = -0.15;
    }
    targetGroup.add(vambrace);

    const gauntlet = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.16, 0.16)), trimMat),
    );
    if (side === 1) {
      gauntlet.position.set(-0.02, -0.84, 0.34);
    } else {
      gauntlet.position.set(-0.09, -0.98, 0.08);
    }
    targetGroup.add(gauntlet);
  };

  buildPauldronAndArm(-1, leftArmGroup);
  buildPauldronAndArm(1, rightArmGroup);
  knightBody.add(leftArmGroup, rightArmGroup);
  registerExplodable(leftArmGroup, [-0.48, 0.12, 0]);
  registerExplodable(rightArmGroup, [0.48, 0.12, 0]);

  // --- 7. Excalibur Runic Greatsword planted on right side ---
  const swordGroup = new THREE.Group();
  swordGroup.position.set(0.5, 0.02, 0.36);

  const blade = setShadow(new THREE.Mesh(trackGeo(createSwordBladeGeometry()), bladeMat));
  swordGroup.add(blade);

  const fuller = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.02, 1.15, 0.038)), coreMat);
  fuller.position.set(0, 0.68, 0);
  swordGroup.add(fuller);

  const crossguard = setShadow(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.065, 0.085)), trimMat),
  );
  crossguard.position.set(0, 1.56, 0);
  swordGroup.add(crossguard);

  const hilt = setShadow(
    new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.032, 0.036, 0.34, 8)), undersuitMat),
  );
  hilt.position.set(0, 1.75, 0);
  swordGroup.add(hilt);

  const pommel = setShadow(
    new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.065, 0)), trimMat),
  );
  pommel.position.set(0, 1.95, 0);
  swordGroup.add(pommel);

  knightBody.add(swordGroup);
  registerExplodable(swordGroup, [0.42, 0.15, 0.34]);

  // --- 8. Interchangeable 4-Style 3D Helms ---
  const helmContainer = new THREE.Group();
  helmContainer.position.set(0, 2.52, 0.02);
  knightBody.add(helmContainer);
  registerExplodable(helmContainer, [0, 0.45, 0]);

  // Shared inner neck & cranium core
  const neck = setShadow(
    new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.13, 0.2, 8)), undersuitMat),
  );
  neck.position.y = -0.12;
  helmContainer.add(neck);

  const helmVariants: Record<HelmStyleId, THREE.Group> = {
    sovereign: new THREE.Group(),
    sentinel: new THREE.Group(),
    archsage: new THREE.Group(),
    valkyrie: new THREE.Group(),
  };

  // (a) Sovereign Crown Helm
  {
    const g = helmVariants.sovereign;
    const shell = setShadow(
      new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.2, 0.22, 0.38, 8)), primaryMat),
    );
    shell.position.y = 0.08;
    g.add(shell);

    const dome = setShadow(
      new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.2, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2)),
        primaryMat,
      ),
    );
    dome.position.y = 0.27;
    g.add(dome);

    const visorH = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.042, 0.05)), coreMat);
    visorH.position.set(0, 0.12, 0.2);
    g.add(visorH);

    const visorV = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.045, 0.18, 0.05)), coreMat);
    visorV.position.set(0, 0.04, 0.2);
    g.add(visorV);

    const crownBand = setShadow(
      new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.205, 0.02, 8, 8)), trimMat),
    );
    crownBand.rotation.x = Math.PI / 2;
    crownBand.position.y = 0.28;
    g.add(crownBand);

    for (let i = 0; i < 5; i++) {
      const a = -0.9 + i * 0.45;
      const spike = setShadow(
        new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.032, 0.15, 4)), trimMat),
      );
      spike.position.set(Math.sin(a) * 0.2, 0.36, Math.cos(a) * 0.2);
      g.add(spike);
    }
  }

  // (b) Sentinel Tactical Visor Helm
  {
    const g = helmVariants.sentinel;
    const base = setShadow(
      new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.24, 1)), primaryMat),
    );
    base.scale.set(0.92, 1.12, 1.08);
    base.position.y = 0.11;
    g.add(base);

    const ridge = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.07, 0.16, 0.44)), trimMat),
    );
    ridge.position.set(0, 0.32, 0.01);
    g.add(ridge);

    const visorBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.065, 0.08)), coreMat);
    visorBar.position.set(0, 0.13, 0.22);
    g.add(visorBar);

    const chinGuard = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 0.11, 0.22)), trimMat),
    );
    chinGuard.position.set(0, -0.04, 0.12);
    g.add(chinGuard);
  }

  // (c) Arch-Sage Hooded Arcane Helm
  {
    const g = helmVariants.archsage;
    const cowl = setShadow(
      new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.32, 0.56, 7)), mantleMat),
    );
    cowl.position.set(0, 0.18, -0.04);
    cowl.rotation.x = -0.18;
    g.add(cowl);

    const mask = setShadow(
      new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.16, 0.12, 0.34, 6)), primaryMat),
    );
    mask.position.set(0, 0.08, 0.06);
    g.add(mask);

    const runeEye = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.065, 0)), coreMat);
    runeEye.position.set(0, 0.14, 0.2);
    runeEye.scale.set(1.4, 0.65, 0.45);
    g.add(runeEye);

    const hoodTrim = setShadow(
      new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.24, 0.018, 8, 24)), trimMat),
    );
    hoodTrim.position.set(0, 0.12, 0.13);
    g.add(hoodTrim);
  }

  // (d) Valkyrie Winged Crest Helm
  {
    const g = helmVariants.valkyrie;
    const cranium = setShadow(
      new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.19, 0.17, 0.36, 8)), primaryMat),
    );
    cranium.position.y = 0.09;
    g.add(cranium);

    const brow = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.3, 0.055, 0.1)), trimMat),
    );
    brow.position.set(0, 0.2, 0.17);
    g.add(brow);

    const visorGlow = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.045, 0.05)), coreMat);
    visorGlow.position.set(0, 0.13, 0.19);
    g.add(visorGlow);

    const wingGeo = trackGeo(createWingGeometry());
    for (const side of [-1, 1] as const) {
      const wing = setShadow(new THREE.Mesh(wingGeo, trimMat));
      wing.position.set(side * 0.19, 0.16, -0.02);
      wing.scale.x = side;
      wing.rotation.y = side * -0.35;
      g.add(wing);
    }
  }

  for (const variant of Object.values(helmVariants)) {
    helmContainer.add(variant);
  }

  // Subtle internal core point light
  const coreLight = new THREE.PointLight(0xf0c954, 1.4, 5.5, 2);
  coreLight.position.set(0, 2.2, 0.72);
  root.add(coreLight);

  // --- 9. Interactive Spatial Node Orbit ---
  const orbitGroup = new THREE.Group();
  orbitGroup.position.set(0, 1.85, 0);
  root.add(orbitGroup);

  const ringMatPrimary = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b485b,
      metalness: 0.85,
      roughness: 0.3,
    }),
  );
  const ringMatGold = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd4af37,
      metalness: 0.9,
      roughness: 0.22,
    }),
  );

  const outerOrbitTrack = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(2.35, 0.011, 8, 96)),
    ringMatPrimary,
  );
  outerOrbitTrack.rotation.x = Math.PI / 2 + 0.22;
  outerOrbitTrack.rotation.y = 0.12;
  orbitGroup.add(outerOrbitTrack);

  const innerOrbitTrack = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.92, 0.008, 8, 84)),
    ringMatGold,
  );
  innerOrbitTrack.rotation.x = Math.PI / 2 - 0.18;
  innerOrbitTrack.rotation.y = -0.24;
  orbitGroup.add(innerOrbitTrack);

  const nodeSatelliteGeo = trackGeo(new THREE.OctahedronGeometry(0.145, 0));
  const nodeRingGeo = trackGeo(new THREE.TorusGeometry(0.22, 0.015, 8, 24));
  const orbitEntries: OrbitNodeEntry[] = [];
  const dynamicNodeMaterials: THREE.Material[] = [];

  const clearOrbitEntries = () => {
    for (const entry of orbitEntries) {
      orbitGroup.remove(entry.group);
    }
    orbitEntries.length = 0;
    for (const mat of dynamicNodeMaterials) {
      mat.dispose();
    }
    dynamicNodeMaterials.length = 0;
  };

  const syncOrbitNodes = (nodes: NodeRecord[]) => {
    clearOrbitEntries();
    const list = nodes.slice(0, 12);
    list.forEach((node, idx) => {
      const g = new THREE.Group();
      const statusColor =
        node.status === 'ACTIVE' || node.status === 'online'
          ? 0x10b981
          : node.status === 'syncing'
            ? 0xd4af37
            : 0xef4444;

      const nodeMat = new THREE.MeshStandardMaterial({
        color: statusColor,
        emissive: statusColor,
        emissiveIntensity: 0.75,
        metalness: 0.65,
        roughness: 0.22,
      });
      const collarMat = new THREE.MeshStandardMaterial({
        color: 0xd4af37,
        metalness: 0.9,
        roughness: 0.22,
      });
      dynamicNodeMaterials.push(nodeMat, collarMat);

      const coreMesh = new THREE.Mesh(nodeSatelliteGeo, nodeMat);
      coreMesh.userData.nodeId = node.id;
      coreMesh.layers.enable(1); // Raycast layer 1
      g.add(coreMesh);

      const ringMesh = new THREE.Mesh(nodeRingGeo, collarMat);
      ringMesh.rotation.x = Math.PI / 2.4;
      ringMesh.userData.nodeId = node.id;
      ringMesh.layers.enable(1);
      g.add(ringMesh);

      const radius = idx % 2 === 0 ? 2.35 : 1.92;
      const height = idx % 2 === 0 ? 0.35 : -0.25;
      const angleOffset = (idx / Math.max(1, list.length)) * Math.PI * 2;
      const speed = idx % 2 === 0 ? 0.24 : -0.31;

      orbitGroup.add(g);
      orbitEntries.push({
        nodeId: node.id,
        group: g,
        coreMesh,
        ringMesh,
        angleOffset,
        radius,
        height,
        speed,
        status: node.status,
      });
    });
  };

  let baseCoreEmissive = 1.4;
  let baseCoreLightIntensity = 1.4;
  let targetForgeHeat = 0;
  let currentForgeHeat = 0;
  let impactImpulse = 0;
  let cognitiveState: KickboxAvatarState = 'idle';
  let cognitiveViseme = 0;

  const applySpec = (spec: AvatarKnightSpec) => {
    const alloy = ALLOY_PRESETS[spec.armorAlloy] || ALLOY_PRESETS['obsidian-steel'];
    primaryMat.color.setHex(alloy.primaryColor);
    primaryMat.metalness = alloy.primaryMetalness;
    primaryMat.roughness = alloy.primaryRoughness;

    trimMat.color.setHex(alloy.trimColor);
    trimMat.metalness = alloy.trimMetalness;
    trimMat.roughness = alloy.trimRoughness;

    undersuitMat.color.setHex(alloy.undersuitColor);
    undersuitMat.metalness = alloy.undersuitMetalness;
    undersuitMat.roughness = alloy.undersuitRoughness;

    mantleMat.color.setHex(alloy.mantleColor);

    const coreHex = CORE_COLORS[spec.coreColor] || CORE_COLORS['luxora-gold'];
    coreMat.color.setHex(coreHex);
    coreMat.emissive.setHex(coreHex);
    baseCoreEmissive = 0.7 + spec.auraIntensity * 1.45;
    baseCoreLightIntensity = 0.65 + spec.auraIntensity * 1.4;
    coreMat.emissiveIntensity = baseCoreEmissive;
    coreLight.color.setHex(coreHex);
    coreLight.intensity = baseCoreLightIntensity;

    (Object.keys(helmVariants) as HelmStyleId[]).forEach((style) => {
      helmVariants[style].visible = style === spec.helmStyle;
    });
  };

  const setForgePhysics = (heat: number, impactPulse: number) => {
    targetForgeHeat = Math.max(0, Math.min(1, heat));
    if (impactPulse > 0) {
      impactImpulse = Math.min(1, impactImpulse + impactPulse);
    }
  };

  const setCognitiveState = (state: KickboxAvatarState, viseme = 0) => {
    cognitiveState = state;
    cognitiveViseme = Math.max(0, Math.min(1, viseme));
  };

  // Pre-allocated temp vector & color for zero-GC animation tick
  const _targetPos = new THREE.Vector3();
  const _forgeEmissiveColor = new THREE.Color(0xd97706);
  const _quenchEmissiveColor = new THREE.Color(0x00e5ff);
  const _zeroColor = new THREE.Color(0x000000);

  const updateAnimation = (
    elapsed: number,
    dt: number,
    explodeTarget: number,
    selectedNodeId: string | null,
  ) => {
    // Gentle sovereign idle float on helmet & core breathing
    const breatheFreq =
      cognitiveState === 'speaking' ? 4.2 : cognitiveState === 'thinking' ? 2.8 : 1.65;
    const breathe = Math.sin(elapsed * breatheFreq) * 0.015;
    torsoGroup.scale.y = 1 + breathe * 0.45;

    // Damp Kickbox Crucible Forge thermal emissive & anvil strike recoil
    currentForgeHeat = THREE.MathUtils.damp(currentForgeHeat, targetForgeHeat, 5, dt);
    impactImpulse = THREE.MathUtils.damp(impactImpulse, 0, 12, dt);

    if (currentForgeHeat > 0.01) {
      primaryMat.emissive.copy(
        currentForgeHeat > 0.85 ? _quenchEmissiveColor : _forgeEmissiveColor,
      );
      primaryMat.emissiveIntensity = currentForgeHeat * 0.65 + impactImpulse * 0.45;
    } else if (primaryMat.emissiveIntensity > 0) {
      primaryMat.emissive.copy(_zeroColor);
      primaryMat.emissiveIntensity = 0;
    }

    if (impactImpulse > 0.004) {
      root.position.x = Math.sin(elapsed * 78) * impactImpulse * 0.045;
      root.position.z = Math.cos(elapsed * 64) * impactImpulse * 0.03;
    } else if (root.position.x !== 0 || root.position.z !== 0) {
      root.position.x = 0;
      root.position.z = 0;
    }

    // Cognitive / Acoustic Core Modulation (idle | listening | thinking | speaking)
    let stateEmissiveBoost = 0;
    let orbitSpeedScale = 1;
    if (cognitiveState === 'speaking') {
      const voiceWave = (Math.sin(elapsed * 16) * 0.5 + 0.5) * Math.max(0.4, cognitiveViseme);
      stateEmissiveBoost = 0.45 + voiceWave * 1.15;
      orbitSpeedScale = 1.35;
    } else if (cognitiveState === 'thinking') {
      stateEmissiveBoost = 0.35 + Math.sin(elapsed * 5.2) * 0.35;
      orbitSpeedScale = 2.4;
    } else if (cognitiveState === 'listening') {
      stateEmissiveBoost = 0.25 + Math.sin(elapsed * 3.1) * 0.2;
      orbitSpeedScale = 1.5;
    }

    coreMat.emissiveIntensity =
      baseCoreEmissive + stateEmissiveBoost + currentForgeHeat * 0.85 + impactImpulse * 0.9;
    coreLight.intensity =
      baseCoreLightIntensity + stateEmissiveBoost * 0.9 + currentForgeHeat * 1.1;

    // Smoothly damp exploded assembly parts
    for (const part of explodableParts) {
      _targetPos.copy(part.basePos).addScaledVector(part.explodeOffset, explodeTarget);
      part.object.position.x = THREE.MathUtils.damp(part.object.position.x, _targetPos.x, 7, dt);
      part.object.position.y = THREE.MathUtils.damp(part.object.position.y, _targetPos.y, 7, dt);
      part.object.position.z = THREE.MathUtils.damp(part.object.position.z, _targetPos.z, 7, dt);
    }

    // Orbit hardware node satellites
    for (const entry of orbitEntries) {
      const theta = entry.angleOffset + elapsed * entry.speed * orbitSpeedScale;
      entry.group.position.set(
        Math.cos(theta) * entry.radius,
        entry.height + Math.sin(theta * 2 + entry.angleOffset) * 0.18,
        Math.sin(theta) * entry.radius,
      );
      entry.coreMesh.rotation.y = elapsed * 0.85 * orbitSpeedScale;
      entry.ringMesh.rotation.z = elapsed * 0.6 * orbitSpeedScale;
      const isSelected = entry.nodeId === selectedNodeId;
      const targetScale = isSelected ? 1.48 : 1.0;
      const s = THREE.MathUtils.damp(entry.group.scale.x, targetScale, 8, dt);
      entry.group.scale.setScalar(s);
    }
  };

  applySpec(initialSpec);
  syncOrbitNodes(initialNodes);

  const dispose = () => {
    clearOrbitEntries();
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
    for (const t of textures) t.dispose();
  };

  return {
    root,
    orbitGroup,
    explodableParts,
    orbitEntries,
    coreLight,
    applySpec,
    setForgePhysics,
    setCognitiveState,
    syncOrbitNodes,
    updateAnimation,
    dispose,
  };
}
