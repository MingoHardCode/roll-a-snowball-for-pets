import * as THREE from 'three';
import { getPetSpecies, SIZE_TIER_CONFIGS } from '../config/pets';
import type {
  MutationType,
  PetAccessoryId,
  PetAnimMode,
  PetSkeletonId,
  PetSpecies,
  RarityTier,
  SizeTier,
  TrackPowerUpId,
} from '../shared/types';

export interface CreatePetMeshOptions {
  mutation?: MutationType;
  sizeTier?: SizeTier;
  scaleMultiplier?: number;
}

interface LimbRig {
  pivot: THREE.Object3D;
  side: -1 | 1;
  isFront: boolean;
  baseRotX: number;
  baseRotZ: number;
}

interface PetRigData {
  skeleton: PetSkeletonId;
  mutation: MutationType;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  dizzyGroup: THREE.Group;
  tailGroup?: THREE.Group;
  duckBillPivot?: THREE.Group;
  isDuckBoss?: boolean;
  wings: Array<{ pivot: THREE.Object3D; side: -1 | 1; baseRotZ: number }>;
  limbs: LimbRig[];
  rgbBulbs: THREE.Mesh[];
  mutationHalo?: THREE.Mesh;
  auroraMats: THREE.MeshStandardMaterial[];
  contactShadow?: THREE.Mesh;
  phase: number;
  baseBodyY: number;
  elapsed: number;
}

// ============================================================================
// 共享几何体与材质缓存（保持低内存与 60 FPS）
// ============================================================================

function markSharedGeo<T extends THREE.BufferGeometry>(geo: T): T {
  geo.userData.sharedResource = true;
  return geo;
}

function markSharedMat<T extends THREE.Material>(mat: T): T {
  mat.userData.sharedResource = true;
  return mat;
}

const sharedGeos = {
  box: markSharedGeo(new THREE.BoxGeometry(1, 1, 1)),
  sphere: markSharedGeo(new THREE.IcosahedronGeometry(0.5, 1)),
  smoothSphere: markSharedGeo(new THREE.SphereGeometry(0.5, 10, 8)),
  cylinder: markSharedGeo(new THREE.CylinderGeometry(0.5, 0.5, 1, 8)),
  cone: markSharedGeo(new THREE.ConeGeometry(0.5, 1, 7)),
  torus: markSharedGeo(new THREE.TorusGeometry(0.5, 0.14, 6, 14)),
  octa: markSharedGeo(new THREE.OctahedronGeometry(0.5, 0)),
};

const SHARED_CONTACT_SHADOW_GEO = markSharedGeo(new THREE.CircleGeometry(0.56, 14));
const SHARED_CONTACT_SHADOW_MAT = markSharedMat(
  new THREE.MeshBasicMaterial({
    color: '#0f172a',
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  })
);

const SHARED_READABILITY_RING_GEO = markSharedGeo(new THREE.RingGeometry(0.76, 1.0, 24));
const SHARED_READABILITY_GREEN_MAT = markSharedMat(
  new THREE.MeshBasicMaterial({
    color: '#22c55e',
    transparent: true,
    opacity: 0.88,
    side: THREE.DoubleSide,
    depthWrite: false,
  })
);
const SHARED_READABILITY_RED_MAT = markSharedMat(
  new THREE.MeshBasicMaterial({
    color: '#ef4444',
    transparent: true,
    opacity: 0.82,
    side: THREE.DoubleSide,
    depthWrite: false,
  })
);

const eyeMat = markSharedMat(
  new THREE.MeshStandardMaterial({
    color: '#0f172a',
    roughness: 0.08,
    metalness: 0.22,
  })
);
const eyeHighlightMat = markSharedMat(
  new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#ffffff',
    emissiveIntensity: 0.95,
    roughness: 0.06,
  })
);
const dizzyStarMat = markSharedMat(
  new THREE.MeshStandardMaterial({
    color: '#fde047',
    emissive: '#facc15',
    emissiveIntensity: 1.4,
    roughness: 0.15,
  })
);
const blushMat = markSharedMat(
  new THREE.MeshStandardMaterial({
    color: '#fb7185',
    emissive: '#f43f5e',
    emissiveIntensity: 0.18,
    roughness: 0.5,
  })
);

const darkGlassMat = markSharedMat(
  new THREE.MeshStandardMaterial({
    color: '#090d16',
    roughness: 0.1,
    metalness: 0.7,
  })
);
const snorkelGlassMat = markSharedMat(
  new THREE.MeshStandardMaterial({
    color: '#67e8f9',
    transparent: true,
    opacity: 0.65,
    roughness: 0.1,
  })
);
const astroDomeMat = markSharedMat(
  new THREE.MeshStandardMaterial({
    color: '#bae6fd',
    transparent: true,
    opacity: 0.36,
    roughness: 0.08,
    metalness: 0.2,
  })
);
const holoCapeMat = markSharedMat(
  new THREE.MeshStandardMaterial({
    color: '#a855f7',
    emissive: '#38bdf8',
    emissiveIntensity: 0.55,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
  })
);

const goldHaloMat = markSharedMat(
  new THREE.MeshStandardMaterial({
    color: '#fde047',
    emissive: '#facc15',
    emissiveIntensity: 0.7,
    roughness: 0.2,
  })
);
const auroraHaloMat = markSharedMat(
  new THREE.MeshStandardMaterial({
    color: '#2dd4bf',
    emissive: '#a855f7',
    emissiveIntensity: 0.9,
    transparent: true,
    opacity: 0.58,
    roughness: 0.15,
  })
);
const rgbWireMat = markSharedMat(
  new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5 })
);

const RGB_COLORS = ['#ff3b30', '#ffd60a', '#34c759', '#38bdf8', '#c084fc', '#ff2d55'];
const rgbBulbMats: THREE.MeshStandardMaterial[] = Array.from({ length: 8 }, (_, i) => {
  const col = RGB_COLORS[i % RGB_COLORS.length]!;
  return markSharedMat(
    new THREE.MeshStandardMaterial({
      color: col,
      emissive: col,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    })
  );
});

const petMatCache = new Map<string, THREE.MeshStandardMaterial>();
let lastAuroraAnimTickMs = 0;
let lastRgbAnimTickMs = 0;

function makeMat(
  colorHex: string,
  mutation: MutationType,
  emissiveHex?: string,
  roughness = 0.5
): THREE.MeshStandardMaterial {
  const cacheKey = `${colorHex.toLowerCase()}|${mutation}|${emissiveHex ? emissiveHex.toLowerCase() : ''}|${roughness.toFixed(2)}`;
  const cached = petMatCache.get(cacheKey);
  if (cached) return cached;

  const baseColor = new THREE.Color(colorHex);
  let mat: THREE.MeshStandardMaterial;
  if (mutation === 'gold') {
    baseColor.lerp(new THREE.Color('#ffd700'), 0.68);
    mat = new THREE.MeshStandardMaterial({
      color: baseColor,
      metalness: 0.86,
      roughness: 0.18,
      emissive: new THREE.Color('#b45309'),
      emissiveIntensity: 0.25,
    });
  } else if (mutation === 'aurora') {
    baseColor.lerp(new THREE.Color('#2dd4bf'), 0.45);
    mat = new THREE.MeshStandardMaterial({
      color: baseColor,
      metalness: 0.35,
      roughness: 0.22,
      emissive: new THREE.Color('#7c3aed'),
      emissiveIntensity: 0.55,
    });
  } else if (mutation === 'mega_rgb') {
    mat = new THREE.MeshStandardMaterial({
      color: baseColor,
      metalness: 0.25,
      roughness: 0.28,
      emissive: new THREE.Color(emissiveHex ?? colorHex),
      emissiveIntensity: 0.35,
    });
  } else {
    mat = new THREE.MeshStandardMaterial({
      color: baseColor,
      roughness,
      metalness: 0.08,
      emissive: emissiveHex ? new THREE.Color(emissiveHex) : new THREE.Color('#000000'),
      emissiveIntensity: emissiveHex ? 0.38 : 0,
    });
  }

  markSharedMat(mat);
  petMatCache.set(cacheKey, mat);
  return mat;
}

function makePart(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  sx: number,
  sy: number,
  sz: number,
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  m.castShadow = false;
  m.receiveShadow = false;
  return m;
}

function addCuteEyes(
  head: THREE.Group,
  eyeY: number,
  eyeZ: number,
  eyeSpacing: number,
  eyeScale = 0.095,
  addBlush = true
): void {
  const bigScale = eyeScale * 1.24;
  for (const side of [-1, 1] as const) {
    // 眼白底衬 + 亮黑瞳孔 + 双高光点，打造 Roblox 萌系大眼睛
    const sclera = makePart(
      sharedGeos.smoothSphere,
      eyeHighlightMat,
      bigScale * 1.12,
      bigScale * 1.28,
      bigScale * 0.56,
      side * eyeSpacing,
      eyeY,
      eyeZ - bigScale * 0.06
    );
    const eye = makePart(
      sharedGeos.smoothSphere,
      eyeMat,
      bigScale,
      bigScale * 1.16,
      bigScale * 0.72,
      side * eyeSpacing,
      eyeY,
      eyeZ
    );
    const sparkle = makePart(
      sharedGeos.smoothSphere,
      eyeHighlightMat,
      bigScale * 0.4,
      bigScale * 0.4,
      bigScale * 0.32,
      side * eyeSpacing + bigScale * 0.16,
      eyeY + bigScale * 0.2,
      eyeZ + bigScale * 0.26
    );
    const microSparkle = makePart(
      sharedGeos.smoothSphere,
      eyeHighlightMat,
      bigScale * 0.2,
      bigScale * 0.2,
      bigScale * 0.2,
      side * eyeSpacing - bigScale * 0.16,
      eyeY - bigScale * 0.16,
      eyeZ + bigScale * 0.26
    );
    head.add(sclera, eye, sparkle, microSparkle);

    if (addBlush) {
      const cheek = makePart(
        sharedGeos.smoothSphere,
        blushMat,
        bigScale * 0.95,
        bigScale * 0.58,
        bigScale * 0.42,
        side * (eyeSpacing + bigScale * 0.56),
        eyeY - bigScale * 0.92,
        eyeZ - bigScale * 0.12
      );
      head.add(cheek);
    }
  }
}

function addQuadLimb(
  parent: THREE.Group,
  limbs: LimbRig[],
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  side: -1 | 1,
  isFront: boolean
): void {
  const pivot = new THREE.Group();
  pivot.position.set(x, y, z);
  const legMesh = makePart(sharedGeos.box, mat, w, h, d, 0, -h * 0.5, 0);
  pivot.add(legMesh);
  parent.add(pivot);
  limbs.push({ pivot, side, isFront, baseRotX: 0, baseRotZ: 0 });
}

// ============================================================================
// 21 种世界主题挂件构建器
// ============================================================================

function attachAccessory(
  accessory: PetAccessoryId,
  headGroup: THREE.Group,
  bodyGroup: THREE.Group,
  accentHex: string,
  mutation: MutationType,
  headTopY: number,
  headZ: number,
  neckY: number,
  neckZ: number
): void {
  const accentMat = makeMat(accentHex, mutation, undefined, 0.4);
  const redMat = makeMat('#ef4444', mutation);
  const whiteMat = makeMat('#ffffff', mutation);
  const goldMat = makeMat('#facc15', mutation, '#fbbf24');

  switch (accessory) {
    case 'scarf_red': {
      const ring = makePart(sharedGeos.torus, redMat, 0.58, 0.58, 0.7, 0, neckY, neckZ, Math.PI / 2, 0, 0);
      const tail = makePart(sharedGeos.box, redMat, 0.18, 0.42, 0.08, 0.22, neckY - 0.18, neckZ + 0.25, 0.25, 0, -0.2);
      const stripe = makePart(sharedGeos.box, whiteMat, 0.19, 0.08, 0.09, 0.22, neckY - 0.3, neckZ + 0.27, 0.25, 0, -0.2);
      bodyGroup.add(ring, tail, stripe);
      break;
    }
    case 'bell_collar':
    case 'golden_bell': {
      const bandMat = accessory === 'golden_bell' ? redMat : accentMat;
      const collar = makePart(sharedGeos.torus, bandMat, 0.54, 0.54, 0.55, 0, neckY, neckZ, Math.PI / 2, 0, 0);
      const bell = makePart(sharedGeos.smoothSphere, goldMat, 0.2, 0.2, 0.2, 0, neckY - 0.12, neckZ + 0.34);
      bodyGroup.add(collar, bell);
      break;
    }
    case 'gingerbread_bow': {
      const bowL = makePart(sharedGeos.cone, redMat, 0.18, 0.24, 0.1, -0.11, neckY - 0.04, neckZ + 0.32, 0, 0, -Math.PI / 2);
      const bowR = makePart(sharedGeos.cone, redMat, 0.18, 0.24, 0.1, 0.11, neckY - 0.04, neckZ + 0.32, 0, 0, Math.PI / 2);
      const knot = makePart(sharedGeos.smoothSphere, whiteMat, 0.11, 0.11, 0.11, 0, neckY - 0.04, neckZ + 0.34);
      bodyGroup.add(bowL, bowR, knot);
      break;
    }
    case 'santa_hat': {
      const brim = makePart(sharedGeos.torus, whiteMat, 0.48, 0.48, 0.6, 0, headTopY + 0.02, headZ, Math.PI / 2, 0, 0);
      const cone = makePart(sharedGeos.cone, redMat, 0.48, 0.52, 0.48, 0, headTopY + 0.24, headZ - 0.03, -0.15, 0, 0.1);
      const pom = makePart(sharedGeos.smoothSphere, whiteMat, 0.16, 0.16, 0.16, -0.04, headTopY + 0.48, headZ - 0.08);
      headGroup.add(brim, cone, pom);
      break;
    }
    case 'knit_beanie': {
      const cuff = makePart(sharedGeos.cylinder, whiteMat, 0.54, 0.12, 0.54, 0, headTopY, headZ);
      const dome = makePart(sharedGeos.smoothSphere, redMat, 0.5, 0.38, 0.5, 0, headTopY + 0.1, headZ);
      const pom = makePart(sharedGeos.smoothSphere, whiteMat, 0.18, 0.18, 0.18, 0, headTopY + 0.32, headZ);
      headGroup.add(cuff, dome, pom);
      break;
    }
    case 'candy_cane': {
      const stick = makePart(sharedGeos.cylinder, whiteMat, 0.07, 0.55, 0.07, 0.36, neckY + 0.08, neckZ + 0.16, 0.2, 0, -0.3);
      const hook = makePart(sharedGeos.torus, redMat, 0.18, 0.18, 0.18, 0.44, neckY + 0.32, neckZ + 0.16, 0, 0, -0.3);
      bodyGroup.add(stick, hook);
      break;
    }
    case 'ice_crown':
    case 'coral_crown': {
      const crownMat =
        accessory === 'ice_crown'
          ? makeMat('#67e8f9', mutation, '#22d3ee', 0.2)
          : makeMat('#fb7185', mutation, '#f43f5e', 0.25);
      const band = makePart(sharedGeos.torus, crownMat, 0.4, 0.4, 0.45, 0, headTopY + 0.04, headZ, Math.PI / 2, 0, 0);
      headGroup.add(band);
      for (let i = 0; i < 5; i++) {
        const angle = (i / 5) * Math.PI * 2;
        const spike = makePart(
          sharedGeos.cone,
          i % 2 === 0 ? crownMat : goldMat,
          0.11,
          0.22,
          0.11,
          Math.cos(angle) * 0.2,
          headTopY + 0.16,
          headZ + Math.sin(angle) * 0.2
        );
        headGroup.add(spike);
      }
      break;
    }
    case 'frost_horns': {
      const iceHornMat = makeMat('#7dd3fc', mutation, '#38bdf8', 0.2);
      for (const s of [-1, 1] as const) {
        const horn = makePart(
          sharedGeos.cone,
          iceHornMat,
          0.14,
          0.38,
          0.14,
          s * 0.28,
          headTopY + 0.14,
          headZ,
          -0.2,
          0,
          -s * 0.45
        );
        headGroup.add(horn);
      }
      break;
    }
    case 'surf_sunglasses': {
      const frameMat = makeMat('#f43f5e', mutation);
      const lensL = makePart(sharedGeos.box, darkGlassMat, 0.2, 0.12, 0.06, -0.14, headTopY - 0.17, headZ + 0.29);
      const lensR = makePart(sharedGeos.box, darkGlassMat, 0.2, 0.12, 0.06, 0.14, headTopY - 0.17, headZ + 0.29);
      const bridge = makePart(sharedGeos.box, frameMat, 0.5, 0.04, 0.07, 0, headTopY - 0.14, headZ + 0.28);
      headGroup.add(lensL, lensR, bridge);
      break;
    }
    case 'straw_hat': {
      const strawMat = makeMat('#fde047', mutation);
      const brim = makePart(sharedGeos.cylinder, strawMat, 0.92, 0.05, 0.92, 0, headTopY + 0.03, headZ);
      const crown = makePart(sharedGeos.cylinder, strawMat, 0.5, 0.22, 0.5, 0, headTopY + 0.15, headZ);
      const ribbon = makePart(sharedGeos.cylinder, redMat, 0.52, 0.06, 0.52, 0, headTopY + 0.08, headZ);
      headGroup.add(brim, crown, ribbon);
      break;
    }
    case 'flower_lei': {
      const leiColors = ['#f43f5e', '#facc15', '#ec4899', '#38bdf8', '#4ade80'];
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        const fl = makePart(
          sharedGeos.smoothSphere,
          makeMat(leiColors[i % leiColors.length]!, mutation),
          0.14,
          0.1,
          0.14,
          Math.cos(ang) * 0.3,
          neckY,
          neckZ + Math.sin(ang) * 0.3
        );
        bodyGroup.add(fl);
      }
      break;
    }
    case 'coconut_drink': {
      const cocoMat = makeMat('#78350f', mutation);
      const coco = makePart(sharedGeos.smoothSphere, cocoMat, 0.24, 0.26, 0.24, 0.38, neckY - 0.05, neckZ + 0.22);
      const straw = makePart(sharedGeos.cylinder, accentMat, 0.03, 0.26, 0.03, 0.4, neckY + 0.12, neckZ + 0.24, 0.15, 0, -0.35);
      bodyGroup.add(coco, straw);
      break;
    }
    case 'snorkel_mask': {
      const goggles = makePart(sharedGeos.box, snorkelGlassMat, 0.46, 0.15, 0.1, 0, headTopY - 0.17, headZ + 0.29);
      const rim = makePart(sharedGeos.box, accentMat, 0.5, 0.18, 0.06, 0, headTopY - 0.17, headZ + 0.26);
      const tube = makePart(sharedGeos.cylinder, accentMat, 0.06, 0.4, 0.06, 0.29, headTopY - 0.02, headZ + 0.1);
      headGroup.add(rim, goggles, tube);
      break;
    }
    case 'cyber_visor': {
      const neonVisorMat = makeMat('#22d3ee', mutation, '#06b6d4', 0.15);
      const visor = makePart(sharedGeos.box, neonVisorMat, 0.54, 0.14, 0.14, 0, headTopY - 0.16, headZ + 0.27);
      headGroup.add(visor);
      break;
    }
    case 'astro_helmet': {
      const dome = makePart(sharedGeos.smoothSphere, astroDomeMat, 0.72, 0.72, 0.72, 0, headTopY - 0.16, headZ);
      const ring = makePart(sharedGeos.torus, whiteMat, 0.62, 0.62, 0.55, 0, neckY + 0.05, headZ, Math.PI / 2, 0, 0);
      headGroup.add(dome, ring);
      break;
    }
    case 'neon_antenna': {
      const neonMat = makeMat('#e879f9', mutation, '#e879f9', 0.2);
      const stem = makePart(sharedGeos.cylinder, whiteMat, 0.04, 0.34, 0.04, 0, headTopY + 0.16, headZ);
      const orb = makePart(sharedGeos.smoothSphere, neonMat, 0.14, 0.14, 0.14, 0, headTopY + 0.34, headZ);
      headGroup.add(stem, orb);
      break;
    }
    case 'holo_cape': {
      const cape = makePart(sharedGeos.box, holoCapeMat, 0.64, 0.62, 0.05, 0, neckY - 0.2, -0.34, 0.42, 0, 0);
      bodyGroup.add(cape);
      break;
    }
    case 'pixel_collar': {
      const neonCyan = makeMat('#22d3ee', mutation, '#22d3ee', 0.2);
      const band = makePart(sharedGeos.box, neonCyan, 0.56, 0.1, 0.56, 0, neckY, neckZ);
      const tag = makePart(sharedGeos.box, goldMat, 0.14, 0.14, 0.1, 0, neckY - 0.06, neckZ + 0.3);
      bodyGroup.add(band, tag);
      break;
    }
    case 'nebula_halo': {
      const haloMat = makeMat('#facc15', mutation, '#e879f9', 0.15);
      const halo = makePart(sharedGeos.torus, haloMat, 0.56, 0.56, 0.42, 0, headTopY + 0.22, headZ, Math.PI / 2, 0, 0);
      headGroup.add(halo);
      break;
    }
    case 'red_lantern': {
      const glowRed = makeMat('#ef4444', mutation, '#dc2626', 0.25);
      const stick = makePart(sharedGeos.cylinder, goldMat, 0.04, 0.46, 0.04, 0.34, neckY + 0.22, neckZ + 0.12, 0.25, 0, -0.25);
      const lantern = makePart(sharedGeos.smoothSphere, glowRed, 0.24, 0.28, 0.24, 0.42, neckY + 0.08, neckZ + 0.22);
      const capTop = makePart(sharedGeos.cylinder, goldMat, 0.14, 0.05, 0.14, 0.42, neckY + 0.23, neckZ + 0.22);
      const tassel = makePart(sharedGeos.cone, goldMat, 0.08, 0.16, 0.08, 0.42, neckY - 0.12, neckZ + 0.22);
      bodyGroup.add(stick, lantern, capTop, tassel);
      break;
    }
    case 'gold_ingot_hat': {
      const ingotBoat = makePart(sharedGeos.box, goldMat, 0.52, 0.16, 0.28, 0, headTopY + 0.08, headZ);
      const ingotBump = makePart(sharedGeos.smoothSphere, goldMat, 0.24, 0.2, 0.22, 0, headTopY + 0.18, headZ);
      const earL = makePart(sharedGeos.box, goldMat, 0.14, 0.16, 0.24, -0.26, headTopY + 0.14, headZ, 0, 0, -0.4);
      const earR = makePart(sharedGeos.box, goldMat, 0.14, 0.16, 0.24, 0.26, headTopY + 0.14, headZ, 0, 0, 0.4);
      headGroup.add(ingotBoat, ingotBump, earL, earR);
      break;
    }
    case 'firework_crown': {
      const band = makePart(sharedGeos.torus, redMat, 0.42, 0.42, 0.45, 0, headTopY + 0.04, headZ, Math.PI / 2, 0, 0);
      headGroup.add(band);
      const sparkColors = ['#fde047', '#f43f5e', '#38bdf8', '#e879f9', '#4ade80'];
      for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * Math.PI * 2;
        const colMat = makeMat(sparkColors[i % sparkColors.length]!, mutation, sparkColors[i % sparkColors.length]!, 0.2);
        const ray = makePart(
          sharedGeos.cylinder,
          goldMat,
          0.035,
          0.26,
          0.035,
          Math.cos(ang) * 0.18,
          headTopY + 0.18,
          headZ + Math.sin(ang) * 0.18,
          Math.sin(ang) * 0.35,
          0,
          -Math.cos(ang) * 0.35
        );
        const star = makePart(
          sharedGeos.octa,
          colMat,
          0.12,
          0.12,
          0.12,
          Math.cos(ang) * 0.24,
          headTopY + 0.32,
          headZ + Math.sin(ang) * 0.24
        );
        headGroup.add(ray, star);
      }
      break;
    }
    case 'lion_dance_hood': {
      const hood = makePart(sharedGeos.box, redMat, 0.66, 0.26, 0.56, 0, headTopY + 0.06, headZ - 0.03);
      const ruff = makePart(sharedGeos.torus, goldMat, 0.54, 0.54, 0.5, 0, headTopY - 0.02, headZ + 0.04, Math.PI / 2, 0, 0);
      const horn = makePart(sharedGeos.cone, goldMat, 0.14, 0.26, 0.14, 0, headTopY + 0.28, headZ + 0.08);
      const pomL = makePart(sharedGeos.smoothSphere, whiteMat, 0.18, 0.18, 0.18, -0.26, headTopY + 0.2, headZ);
      const pomR = makePart(sharedGeos.smoothSphere, whiteMat, 0.18, 0.18, 0.18, 0.26, headTopY + 0.2, headZ);
      headGroup.add(hood, ruff, horn, pomL, pomR);
      break;
    }
    case 'lucky_coin_collar': {
      const band = makePart(sharedGeos.torus, redMat, 0.56, 0.56, 0.55, 0, neckY, neckZ, Math.PI / 2, 0, 0);
      const coin = makePart(sharedGeos.cylinder, goldMat, 0.24, 0.06, 0.24, 0, neckY - 0.1, neckZ + 0.34, Math.PI / 2, 0, 0);
      const hole = makePart(sharedGeos.box, redMat, 0.08, 0.08, 0.08, 0, neckY - 0.1, neckZ + 0.34);
      bodyGroup.add(band, coin, hole);
      break;
    }
    case 'dragon_pearl': {
      const pearlMat = makeMat('#22d3ee', mutation, '#facc15', 0.15);
      const pearl = makePart(sharedGeos.smoothSphere, pearlMat, 0.22, 0.22, 0.22, 0, headTopY + 0.26, headZ + 0.28);
      const ring = makePart(sharedGeos.torus, goldMat, 0.34, 0.34, 0.3, 0, headTopY + 0.26, headZ + 0.28, Math.PI / 3, 0.4, 0);
      headGroup.add(pearl, ring);
      break;
    }
  }
}

// ============================================================================
// 10 套高辨识度动物骨架构建器
// ============================================================================

function buildSkeletonParts(
  skeleton: PetSkeletonId,
  species: PetSpecies,
  mutation: MutationType,
  bodyGroup: THREE.Group,
  headGroup: THREE.Group,
  limbs: LimbRig[],
  wings: Array<{ pivot: THREE.Object3D; side: -1 | 1; baseRotZ: number }>
): {
  tailGroup?: THREE.Group;
  duckBillPivot?: THREE.Group;
  headTopY: number;
  headZ: number;
  neckY: number;
  neckZ: number;
} {
  const c = species.colors;
  const primaryMat = makeMat(c.primary, mutation, c.emissive);
  const secondaryMat = makeMat(c.secondary, mutation, c.emissive);
  const accentMat = makeMat(c.accent, mutation);
  const bellyMat = makeMat(c.belly ?? '#ffffff', mutation);

  let tailGroup: THREE.Group | undefined;
  let duckBillPivot: THREE.Group | undefined;
  let headTopY = 0.72;
  let headZ = 0.2;
  let neckY = 0.4;
  let neckZ = 0.15;

  // 第 44 只彩蛋专属：墨镜整活鸭皇（Boss Shades Duck）
  if (species.id === 'secret_sunglasses_duck') {
    const goldMat = makeMat('#facc15', mutation, '#f59e0b', 0.2);
    const lensMat = makeMat('#0f172a', mutation, undefined, 0.08);
    const shineMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#ffffff',
      emissiveIntensity: 0.85,
      roughness: 0.1,
    });

    const torso = makePart(sharedGeos.smoothSphere, primaryMat, 0.78, 0.68, 0.84, 0, 0.44, -0.02);
    const belly = makePart(sharedGeos.smoothSphere, bellyMat, 0.6, 0.52, 0.42, 0, 0.4, 0.22);
    bodyGroup.add(torso, belly);

    // 炫耀黄金大粗链 + 金币吊坠
    const chain = makePart(sharedGeos.torus, goldMat, 0.6, 0.6, 0.65, 0, 0.68, 0.06, Math.PI / 2.2, 0, 0);
    const medal = makePart(sharedGeos.cylinder, goldMat, 0.22, 0.07, 0.22, 0, 0.56, 0.38, Math.PI / 2, 0, 0);
    bodyGroup.add(chain, medal);

    // 翘屁股鸭尾
    tailGroup = new THREE.Group();
    tailGroup.position.set(0, 0.52, -0.44);
    tailGroup.add(makePart(sharedGeos.cone, primaryMat, 0.24, 0.38, 0.24, 0, 0.1, -0.1, -0.95, 0, 0));
    bodyGroup.add(tailGroup);

    // 鸭皇大脑袋 + 扁平大鸭嘴（上下开合嘎嘎叫）+ 皇冠 + 大号墨镜
    headGroup.position.set(0, 0.88, 0.12);
    const head = makePart(sharedGeos.smoothSphere, primaryMat, 0.58, 0.52, 0.56);
    const upperBill = makePart(sharedGeos.box, secondaryMat, 0.44, 0.1, 0.34, 0, -0.04, 0.34);
    duckBillPivot = new THREE.Group();
    duckBillPivot.position.set(0, -0.1, 0.22);
    const lowerBill = makePart(sharedGeos.box, secondaryMat, 0.38, 0.08, 0.28, 0, -0.02, 0.12);
    duckBillPivot.add(lowerBill);

    // 皇冠底座
    const crownBase = makePart(sharedGeos.cylinder, goldMat, 0.34, 0.12, 0.34, 0, 0.32, 0);
    headGroup.add(head, upperBill, duckBillPivot, crownBase);
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
      headGroup.add(
        makePart(
          sharedGeos.cone,
          goldMat,
          0.1,
          0.18,
          0.1,
          Math.cos(ang) * 0.12,
          0.44,
          Math.sin(ang) * 0.12
        )
      );
    }

    // 鸭皇霸气黑超双镜框 + 斜向高光
    const bridge = makePart(sharedGeos.box, goldMat, 0.54, 0.05, 0.06, 0, 0.08, 0.28);
    headGroup.add(bridge);
    for (const s of [-1, 1] as const) {
      const lens = makePart(sharedGeos.box, lensMat, 0.22, 0.15, 0.08, s * 0.15, 0.07, 0.3);
      const shine = makePart(sharedGeos.box, shineMat, 0.04, 0.12, 0.02, s * 0.13, 0.08, 0.345, 0, 0, 0.45);
      headGroup.add(lens, shine);
    }

    // 扇动小鸭翅 + 橙色扁脚掌
    for (const s of [-1, 1] as const) {
      const wingPivot = new THREE.Group();
      wingPivot.position.set(s * 0.38, 0.54, -0.02);
      const wing = makePart(sharedGeos.box, primaryMat, 0.12, 0.36, 0.3, s * 0.06, -0.14, 0);
      wingPivot.add(wing);
      wingPivot.rotation.z = s * 0.38;
      bodyGroup.add(wingPivot);
      wings.push({ pivot: wingPivot, side: s, baseRotZ: s * 0.38 });

      const footPivot = new THREE.Group();
      footPivot.position.set(s * 0.18, 0.12, 0.06);
      const foot = makePart(sharedGeos.box, secondaryMat, 0.22, 0.07, 0.3, 0, -0.04, 0.07);
      footPivot.add(foot);
      bodyGroup.add(footPivot);
      limbs.push({ pivot: footPivot, side: s, isFront: false, baseRotX: 0, baseRotZ: 0 });
    }

    return {
      tailGroup,
      duckBillPivot,
      headTopY: 0.32,
      headZ: 0,
      neckY: 0.64,
      neckZ: 0.08,
    };
  }

  switch (skeleton) {
    case 'penguin': {
      const torso = makePart(sharedGeos.smoothSphere, primaryMat, 0.72, 0.85, 0.68, 0, 0.48, 0);
      const belly = makePart(sharedGeos.smoothSphere, bellyMat, 0.56, 0.68, 0.35, 0, 0.45, 0.22);
      bodyGroup.add(torso, belly);

      headGroup.position.set(0, 0.92, 0.05);
      const head = makePart(sharedGeos.smoothSphere, primaryMat, 0.56, 0.52, 0.54);
      const beak = makePart(sharedGeos.cone, accentMat, 0.16, 0.22, 0.16, 0, -0.03, 0.3, Math.PI / 2, 0, 0);
      headGroup.add(head, beak);
      addCuteEyes(headGroup, 0.06, 0.24, 0.13, 0.085);

      // Flippers + webbed feet
      for (const s of [-1, 1] as const) {
        const wingPivot = new THREE.Group();
        wingPivot.position.set(s * 0.36, 0.6, 0);
        const flipper = makePart(sharedGeos.box, primaryMat, 0.12, 0.42, 0.22, s * 0.05, -0.18, 0);
        wingPivot.add(flipper);
        wingPivot.rotation.z = s * 0.32;
        bodyGroup.add(wingPivot);
        wings.push({ pivot: wingPivot, side: s, baseRotZ: s * 0.32 });

        const footPivot = new THREE.Group();
        footPivot.position.set(s * 0.16, 0.1, 0.08);
        const foot = makePart(sharedGeos.box, accentMat, 0.18, 0.08, 0.26, 0, -0.04, 0.06);
        footPivot.add(foot);
        bodyGroup.add(footPivot);
        limbs.push({ pivot: footPivot, side: s, isFront: false, baseRotX: 0, baseRotZ: 0 });
      }
      headTopY = 0.26;
      headZ = 0;
      neckY = 0.72;
      neckZ = 0.02;
      break;
    }

    case 'snowfox': {
      const torso = makePart(sharedGeos.box, primaryMat, 0.52, 0.44, 0.78, 0, 0.38, -0.05);
      const chest = makePart(sharedGeos.smoothSphere, bellyMat, 0.48, 0.44, 0.34, 0, 0.4, 0.28);
      bodyGroup.add(torso, chest);

      headGroup.position.set(0, 0.62, 0.38);
      const head = makePart(sharedGeos.box, primaryMat, 0.5, 0.42, 0.44);
      const snout = makePart(sharedGeos.cone, bellyMat, 0.24, 0.28, 0.24, 0, -0.06, 0.28, Math.PI / 2, 0, 0);
      const nose = makePart(sharedGeos.smoothSphere, eyeMat, 0.08, 0.07, 0.08, 0, -0.04, 0.41);
      headGroup.add(head, snout, nose);
      for (const s of [-1, 1] as const) {
        const ear = makePart(sharedGeos.cone, primaryMat, 0.18, 0.28, 0.14, s * 0.17, 0.32, -0.02, 0, 0, -s * 0.15);
        const inner = makePart(sharedGeos.cone, secondaryMat, 0.1, 0.18, 0.08, s * 0.17, 0.3, 0.03, 0, 0, -s * 0.15);
        headGroup.add(ear, inner);
      }
      addCuteEyes(headGroup, 0.04, 0.22, 0.13, 0.08);

      tailGroup = new THREE.Group();
      tailGroup.position.set(0, 0.45, -0.44);
      const tailBase = makePart(sharedGeos.smoothSphere, primaryMat, 0.3, 0.32, 0.56, 0, 0.1, -0.22, 0.55, 0, 0);
      const tailTip = makePart(sharedGeos.smoothSphere, bellyMat, 0.24, 0.24, 0.28, 0, 0.24, -0.42);
      tailGroup.add(tailBase, tailTip);
      bodyGroup.add(tailGroup);

      for (const s of [-1, 1] as const) {
        addQuadLimb(bodyGroup, limbs, primaryMat, s * 0.18, 0.22, 0.22, 0.14, 0.22, 0.14, s, true);
        addQuadLimb(bodyGroup, limbs, secondaryMat, s * 0.18, 0.22, -0.26, 0.14, 0.22, 0.14, s, false);
      }
      headTopY = 0.22;
      headZ = 0;
      neckY = 0.5;
      neckZ = 0.28;
      break;
    }

    case 'shiba': {
      const torso = makePart(sharedGeos.smoothSphere, primaryMat, 0.62, 0.52, 0.84, 0, 0.4, -0.04);
      const belly = makePart(sharedGeos.smoothSphere, bellyMat, 0.48, 0.4, 0.64, 0, 0.34, 0.06);
      bodyGroup.add(torso, belly);

      headGroup.position.set(0, 0.64, 0.36);
      const head = makePart(sharedGeos.smoothSphere, primaryMat, 0.58, 0.5, 0.52);
      const cheeks = makePart(sharedGeos.smoothSphere, bellyMat, 0.52, 0.28, 0.3, 0, -0.08, 0.15);
      const snout = makePart(sharedGeos.box, bellyMat, 0.24, 0.16, 0.2, 0, -0.08, 0.25);
      const nose = makePart(sharedGeos.smoothSphere, eyeMat, 0.085, 0.07, 0.08, 0, -0.03, 0.35);
      headGroup.add(head, cheeks, snout, nose);
      for (const s of [-1, 1] as const) {
        const ear = makePart(sharedGeos.cone, primaryMat, 0.16, 0.22, 0.14, s * 0.19, 0.29, 0.02, 0.1, 0, -s * 0.2);
        const brow = makePart(sharedGeos.smoothSphere, bellyMat, 0.08, 0.045, 0.04, s * 0.12, 0.12, 0.24);
        headGroup.add(ear, brow);
      }
      addCuteEyes(headGroup, 0.03, 0.24, 0.13, 0.08);

      // Curled Shiba donut tail
      tailGroup = new THREE.Group();
      tailGroup.position.set(0, 0.52, -0.4);
      const donutTail = makePart(sharedGeos.torus, primaryMat, 0.28, 0.28, 0.34, 0, 0.12, -0.08, 0, Math.PI / 2, 0);
      tailGroup.add(donutTail);
      bodyGroup.add(tailGroup);

      for (const s of [-1, 1] as const) {
        addQuadLimb(bodyGroup, limbs, primaryMat, s * 0.19, 0.22, 0.22, 0.15, 0.22, 0.15, s, true);
        addQuadLimb(bodyGroup, limbs, bellyMat, s * 0.19, 0.22, -0.24, 0.15, 0.22, 0.15, s, false);
      }
      headTopY = 0.24;
      headZ = 0;
      neckY = 0.52;
      neckZ = 0.24;
      break;
    }

    case 'reindeer': {
      const torso = makePart(sharedGeos.box, primaryMat, 0.52, 0.46, 0.82, 0, 0.44, -0.04);
      const belly = makePart(sharedGeos.box, bellyMat, 0.4, 0.18, 0.68, 0, 0.28, -0.02);
      bodyGroup.add(torso, belly);

      headGroup.position.set(0, 0.74, 0.36);
      const head = makePart(sharedGeos.box, primaryMat, 0.46, 0.44, 0.46);
      const snout = makePart(sharedGeos.box, bellyMat, 0.3, 0.24, 0.22, 0, -0.08, 0.24);
      const glowNoseMat = makeMat(species.colors.accent, mutation, species.colors.accent, 0.22);
      const shinyNose = makePart(sharedGeos.smoothSphere, glowNoseMat, 0.17, 0.17, 0.17, 0, -0.04, 0.38);
      headGroup.add(head, snout, shinyNose);

      const antlerMat = makeMat('#fde68a', mutation);
      for (const s of [-1, 1] as const) {
        const ear = makePart(sharedGeos.box, primaryMat, 0.18, 0.08, 0.1, s * 0.27, 0.14, -0.02, 0, 0, s * 0.3);
        const mainAntler = makePart(sharedGeos.cylinder, antlerMat, 0.06, 0.42, 0.06, s * 0.16, 0.38, -0.04, 0, 0, -s * 0.25);
        const fork = makePart(sharedGeos.cylinder, antlerMat, 0.045, 0.24, 0.045, s * 0.25, 0.44, 0.02, 0.4, 0, -s * 0.6);
        headGroup.add(ear, mainAntler, fork);
      }
      addCuteEyes(headGroup, 0.07, 0.23, 0.13, 0.085);

      tailGroup = new THREE.Group();
      tailGroup.position.set(0, 0.54, -0.45);
      tailGroup.add(makePart(sharedGeos.smoothSphere, bellyMat, 0.18, 0.2, 0.18, 0, 0.04, -0.04));
      bodyGroup.add(tailGroup);

      for (const s of [-1, 1] as const) {
        addQuadLimb(bodyGroup, limbs, primaryMat, s * 0.18, 0.25, 0.24, 0.13, 0.25, 0.13, s, true);
        addQuadLimb(bodyGroup, limbs, primaryMat, s * 0.18, 0.25, -0.26, 0.13, 0.25, 0.13, s, false);
      }
      headTopY = 0.24;
      headZ = 0;
      neckY = 0.58;
      neckZ = 0.25;
      break;
    }

    case 'polarbear': {
      const torso = makePart(sharedGeos.box, primaryMat, 0.74, 0.58, 0.92, 0, 0.44, -0.05);
      const belly = makePart(sharedGeos.smoothSphere, bellyMat, 0.56, 0.44, 0.62, 0, 0.38, 0.05);
      bodyGroup.add(torso, belly);

      headGroup.position.set(0, 0.66, 0.42);
      const head = makePart(sharedGeos.box, primaryMat, 0.56, 0.48, 0.48);
      const muzzle = makePart(sharedGeos.box, bellyMat, 0.28, 0.2, 0.18, 0, -0.08, 0.26);
      const nose = makePart(sharedGeos.smoothSphere, eyeMat, 0.1, 0.08, 0.08, 0, -0.04, 0.36);
      headGroup.add(head, muzzle, nose);
      for (const s of [-1, 1] as const) {
        const ear = makePart(sharedGeos.smoothSphere, primaryMat, 0.18, 0.18, 0.12, s * 0.22, 0.25, 0.02);
        const earIn = makePart(sharedGeos.smoothSphere, secondaryMat, 0.1, 0.1, 0.08, s * 0.22, 0.25, 0.06);
        headGroup.add(ear, earIn);
      }
      addCuteEyes(headGroup, 0.06, 0.24, 0.14, 0.085);

      tailGroup = new THREE.Group();
      tailGroup.position.set(0, 0.46, -0.52);
      tailGroup.add(makePart(sharedGeos.smoothSphere, bellyMat, 0.2, 0.2, 0.2));
      bodyGroup.add(tailGroup);

      for (const s of [-1, 1] as const) {
        addQuadLimb(bodyGroup, limbs, primaryMat, s * 0.23, 0.22, 0.24, 0.19, 0.22, 0.19, s, true);
        addQuadLimb(bodyGroup, limbs, primaryMat, s * 0.23, 0.22, -0.26, 0.19, 0.22, 0.19, s, false);
      }
      headTopY = 0.24;
      headZ = 0;
      neckY = 0.56;
      neckZ = 0.28;
      break;
    }

    case 'sheep': {
      // Fluffy cloud wool body
      const puffOffsets: Array<[number, number, number, number]> = [
        [0, 0.45, 0, 0.62],
        [0.2, 0.48, 0.12, 0.44],
        [-0.2, 0.48, 0.12, 0.44],
        [0.18, 0.44, -0.2, 0.44],
        [-0.18, 0.44, -0.2, 0.44],
        [0, 0.56, -0.06, 0.48],
      ];
      for (const [px, py, pz, ps] of puffOffsets) {
        bodyGroup.add(makePart(sharedGeos.sphere, primaryMat, ps, ps * 0.92, ps, px, py, pz));
      }

      headGroup.position.set(0, 0.6, 0.38);
      const faceMat = makeMat('#334155', mutation);
      const head = makePart(sharedGeos.smoothSphere, faceMat, 0.42, 0.4, 0.42);
      const woolCrown = makePart(sharedGeos.sphere, primaryMat, 0.44, 0.26, 0.38, 0, 0.22, -0.02);
      headGroup.add(head, woolCrown);
      for (const s of [-1, 1] as const) {
        const ear = makePart(sharedGeos.box, faceMat, 0.2, 0.1, 0.12, s * 0.26, 0.04, 0, 0, 0, -s * 0.45);
        headGroup.add(ear);
      }
      addCuteEyes(headGroup, 0.02, 0.2, 0.11, 0.08);

      for (const s of [-1, 1] as const) {
        addQuadLimb(bodyGroup, limbs, faceMat, s * 0.18, 0.2, 0.18, 0.13, 0.2, 0.13, s, true);
        addQuadLimb(bodyGroup, limbs, faceMat, s * 0.18, 0.2, -0.2, 0.13, 0.2, 0.13, s, false);
      }
      tailGroup = new THREE.Group();
      tailGroup.position.set(0, 0.48, -0.44);
      tailGroup.add(makePart(sharedGeos.sphere, primaryMat, 0.22, 0.22, 0.22));
      bodyGroup.add(tailGroup);
      headTopY = 0.3;
      headZ = 0;
      neckY = 0.5;
      neckZ = 0.22;
      break;
    }

    case 'monkey': {
      const torso = makePart(sharedGeos.smoothSphere, primaryMat, 0.52, 0.58, 0.48, 0, 0.44, 0);
      const belly = makePart(sharedGeos.smoothSphere, bellyMat, 0.38, 0.44, 0.24, 0, 0.42, 0.16);
      bodyGroup.add(torso, belly);

      headGroup.position.set(0, 0.82, 0.08);
      const head = makePart(sharedGeos.smoothSphere, primaryMat, 0.5, 0.48, 0.48);
      const faceMask = makePart(sharedGeos.smoothSphere, bellyMat, 0.42, 0.34, 0.24, 0, -0.04, 0.17);
      const hairTuft = makePart(sharedGeos.cone, primaryMat, 0.14, 0.2, 0.14, 0, 0.28, 0.02);
      headGroup.add(head, faceMask, hairTuft);
      for (const s of [-1, 1] as const) {
        const ear = makePart(sharedGeos.smoothSphere, primaryMat, 0.2, 0.22, 0.1, s * 0.28, 0.04, 0);
        const earIn = makePart(sharedGeos.smoothSphere, bellyMat, 0.12, 0.14, 0.08, s * 0.28, 0.04, 0.04);
        headGroup.add(ear, earIn);
      }
      addCuteEyes(headGroup, 0.04, 0.23, 0.11, 0.08);

      tailGroup = new THREE.Group();
      tailGroup.position.set(0, 0.35, -0.24);
      const t1 = makePart(sharedGeos.cylinder, primaryMat, 0.07, 0.48, 0.07, 0, 0.18, -0.18, -0.7, 0, 0);
      const t2 = makePart(sharedGeos.torus, primaryMat, 0.22, 0.22, 0.22, 0, 0.42, -0.34, 0, Math.PI / 2, 0);
      tailGroup.add(t1, t2);
      bodyGroup.add(tailGroup);

      for (const s of [-1, 1] as const) {
        addQuadLimb(bodyGroup, limbs, primaryMat, s * 0.26, 0.54, 0.06, 0.12, 0.34, 0.12, s, true);
        addQuadLimb(bodyGroup, limbs, primaryMat, s * 0.16, 0.2, 0.02, 0.13, 0.2, 0.15, s, false);
      }
      headTopY = 0.25;
      headZ = 0;
      neckY = 0.64;
      neckZ = 0.05;
      break;
    }

    case 'dino': {
      const torso = makePart(sharedGeos.box, primaryMat, 0.58, 0.54, 0.68, 0, 0.45, -0.02);
      const belly = makePart(sharedGeos.box, bellyMat, 0.44, 0.44, 0.24, 0, 0.42, 0.24);
      bodyGroup.add(torso, belly);

      // Back spikes
      for (let i = 0; i < 3; i++) {
        bodyGroup.add(
          makePart(
            sharedGeos.cone,
            secondaryMat,
            0.14,
            0.22,
            0.14,
            0,
            0.76 - i * 0.12,
            -0.08 - i * 0.2,
            -0.4,
            0,
            0
          )
        );
      }

      headGroup.position.set(0, 0.82, 0.24);
      const head = makePart(sharedGeos.box, primaryMat, 0.52, 0.44, 0.62, 0, 0, 0.08);
      const teethMat = makeMat('#ffffff', mutation);
      for (const s of [-1, 1] as const) {
        headGroup.add(makePart(sharedGeos.cone, teethMat, 0.06, 0.1, 0.06, s * 0.14, -0.2, 0.3, Math.PI, 0, 0));
      }
      headGroup.add(head);
      addCuteEyes(headGroup, 0.08, 0.32, 0.16, 0.09);

      tailGroup = new THREE.Group();
      tailGroup.position.set(0, 0.36, -0.35);
      const tailCone = makePart(sharedGeos.cone, primaryMat, 0.34, 0.68, 0.34, 0, -0.04, -0.3, -Math.PI / 2.2, 0, 0);
      tailGroup.add(tailCone);
      bodyGroup.add(tailGroup);

      for (const s of [-1, 1] as const) {
        // Tiny T-Rex arms + sturdy legs
        addQuadLimb(bodyGroup, limbs, primaryMat, s * 0.27, 0.52, 0.26, 0.1, 0.18, 0.16, s, true);
        addQuadLimb(bodyGroup, limbs, primaryMat, s * 0.22, 0.22, -0.05, 0.18, 0.22, 0.22, s, false);
      }
      headTopY = 0.24;
      headZ = 0.05;
      neckY = 0.66;
      neckZ = 0.16;
      break;
    }

    case 'yeti': {
      // Chunky muscular Yeti
      const torso = makePart(sharedGeos.box, primaryMat, 0.88, 0.68, 0.64, 0, 0.54, 0);
      const chest = makePart(sharedGeos.smoothSphere, bellyMat, 0.68, 0.54, 0.32, 0, 0.52, 0.22);
      bodyGroup.add(torso, chest);

      headGroup.position.set(0, 0.94, 0.12);
      const head = makePart(sharedGeos.box, primaryMat, 0.58, 0.48, 0.5);
      const face = makePart(sharedGeos.box, secondaryMat, 0.44, 0.32, 0.14, 0, -0.02, 0.22);
      const whiteTuskMat = makeMat('#ffffff', mutation);
      for (const s of [-1, 1] as const) {
        headGroup.add(makePart(sharedGeos.cone, whiteTuskMat, 0.08, 0.14, 0.08, s * 0.14, -0.14, 0.28));
      }
      headGroup.add(head, face);
      addCuteEyes(headGroup, 0.06, 0.27, 0.13, 0.085, false);

      for (const s of [-1, 1] as const) {
        addQuadLimb(bodyGroup, limbs, primaryMat, s * 0.48, 0.68, 0.06, 0.22, 0.5, 0.22, s, true);
        addQuadLimb(bodyGroup, limbs, secondaryMat, s * 0.24, 0.22, 0, 0.22, 0.22, 0.24, s, false);
      }
      headTopY = 0.24;
      headZ = 0;
      neckY = 0.76;
      neckZ = 0.1;
      break;
    }

    case 'dragon': {
      const torso = makePart(sharedGeos.smoothSphere, primaryMat, 0.64, 0.56, 0.86, 0, 0.46, -0.04);
      const belly = makePart(sharedGeos.smoothSphere, bellyMat, 0.48, 0.42, 0.64, 0, 0.38, 0.08);
      bodyGroup.add(torso, belly);

      headGroup.position.set(0, 0.76, 0.38);
      const head = makePart(sharedGeos.box, primaryMat, 0.5, 0.44, 0.52);
      const snout = makePart(sharedGeos.box, primaryMat, 0.34, 0.26, 0.26, 0, -0.06, 0.28);
      headGroup.add(head, snout);
      for (const s of [-1, 1] as const) {
        const horn = makePart(sharedGeos.cone, accentMat, 0.12, 0.32, 0.12, s * 0.16, 0.3, -0.06, -0.35, 0, -s * 0.2);
        headGroup.add(horn);
      }
      addCuteEyes(headGroup, 0.07, 0.25, 0.14, 0.085, false);

      // Dragon wings!
      for (const s of [-1, 1] as const) {
        const wingPivot = new THREE.Group();
        wingPivot.position.set(s * 0.24, 0.64, -0.06);
        const wingPlate = makePart(sharedGeos.box, secondaryMat, 0.62, 0.36, 0.05, s * 0.32, 0.1, -0.08, 0.2, 0, s * 0.28);
        const wingTip = makePart(sharedGeos.cone, primaryMat, 0.14, 0.36, 0.08, s * 0.56, 0.22, -0.1, 0, 0, -s * 1.1);
        wingPivot.add(wingPlate, wingTip);
        bodyGroup.add(wingPivot);
        wings.push({ pivot: wingPivot, side: s, baseRotZ: s * 0.2 });
      }

      tailGroup = new THREE.Group();
      tailGroup.position.set(0, 0.42, -0.44);
      const tailBody = makePart(sharedGeos.cone, primaryMat, 0.26, 0.72, 0.26, 0, 0.02, -0.34, -Math.PI / 2.2, 0, 0);
      const tailSpade = makePart(sharedGeos.octa, accentMat, 0.24, 0.24, 0.24, 0, 0.08, -0.68);
      tailGroup.add(tailBody, tailSpade);
      bodyGroup.add(tailGroup);

      for (const s of [-1, 1] as const) {
        addQuadLimb(bodyGroup, limbs, primaryMat, s * 0.22, 0.22, 0.22, 0.16, 0.22, 0.16, s, true);
        addQuadLimb(bodyGroup, limbs, primaryMat, s * 0.22, 0.22, -0.26, 0.16, 0.22, 0.16, s, false);
      }
      headTopY = 0.24;
      headZ = 0;
      neckY = 0.6;
      neckZ = 0.26;
      break;
    }
  }

  return { tailGroup, headTopY, headZ, neckY, neckZ };
}

// ============================================================================
// 4 档变异特效装饰（黄金金箔 / 极光霓虹环 / RGB 缠绕闪烁彩灯球）
// ============================================================================

function applyMutationDecor(
  root: THREE.Group,
  bodyGroup: THREE.Group,
  mutation: MutationType
): { rgbBulbs: THREE.Mesh[]; mutationHalo?: THREE.Mesh; auroraMats: THREE.MeshStandardMaterial[] } {
  const rgbBulbs: THREE.Mesh[] = [];
  const auroraMats: THREE.MeshStandardMaterial[] = [];
  let mutationHalo: THREE.Mesh | undefined;

  if (mutation === 'gold') {
    mutationHalo = makePart(sharedGeos.torus, goldHaloMat, 1.05, 1.05, 0.5, 0, 0.08, 0, Math.PI / 2, 0, 0);
    root.add(mutationHalo);
  } else if (mutation === 'aurora') {
    auroraMats.push(auroraHaloMat);
    mutationHalo = makePart(sharedGeos.torus, auroraHaloMat, 1.18, 1.18, 0.7, 0, 0.45, 0, Math.PI / 2.6, 0.3, 0);
    root.add(mutationHalo);
  } else if (mutation === 'mega_rgb') {
    // 缠绕躯干的闪烁 RGB 彩灯球链
    const wire = makePart(sharedGeos.torus, rgbWireMat, 0.95, 0.95, 0.35, 0, 0.45, 0, Math.PI / 2.5, 0.25, 0);
    bodyGroup.add(wire);

    const bulbCount = 8;
    for (let i = 0; i < bulbCount; i++) {
      const ang = (i / bulbCount) * Math.PI * 2;
      const bulbMat = rgbBulbMats[i % rgbBulbMats.length]!;
      const bulb = makePart(
        sharedGeos.smoothSphere,
        bulbMat,
        0.13,
        0.13,
        0.13,
        Math.cos(ang) * 0.44,
        0.45 + Math.sin(ang) * 0.14,
        Math.sin(ang) * 0.44
      );
      bodyGroup.add(bulb);
      rgbBulbs.push(bulb);
    }
  }

  return { rgbBulbs, mutationHalo, auroraMats };
}

// ============================================================================
// 公共导出 API
// ============================================================================

/**
 * 程序化构建任意图鉴物种的 3D 模型（含世界换色、挂件、4 档变异与体型缩放）
 */
export function createPetMesh(
  species: PetSpecies,
  options: CreatePetMeshOptions = {}
): THREE.Group {
  const mutation: MutationType = options.mutation ?? 'normal';
  const sizeTier: SizeTier = options.sizeTier ?? 'S';
  const sizeScale = SIZE_TIER_CONFIGS[sizeTier].visualScale * (options.scaleMultiplier ?? 1);

  const root = new THREE.Group();
  root.name = `pet_${species.id}_${mutation}`;

  const bodyGroup = new THREE.Group();
  const headGroup = new THREE.Group();
  bodyGroup.add(headGroup);
  root.add(bodyGroup);

  const limbs: LimbRig[] = [];
  const wings: Array<{ pivot: THREE.Object3D; side: -1 | 1; baseRotZ: number }> = [];

  const { tailGroup, duckBillPivot, headTopY, headZ, neckY, neckZ } = buildSkeletonParts(
    species.skeleton,
    species,
    mutation,
    bodyGroup,
    headGroup,
    limbs,
    wings
  );

  // 鸭皇自带霸气黑超与金皇冠，不重复叠加默认 surf_sunglasses
  if (species.id !== 'secret_sunglasses_duck') {
    attachAccessory(
      species.accessory,
      headGroup,
      bodyGroup,
      species.colors.accent,
      mutation,
      headTopY,
      headZ,
      neckY,
      neckZ
    );
  }

  const { rgbBulbs, mutationHalo, auroraMats } = applyMutationDecor(root, bodyGroup, mutation);

  // 被粘在雪球上时头顶冒出的搞笑晕眩旋转小金星（默认隐藏，stuck 时激活）
  const dizzyGroup = new THREE.Group();
  dizzyGroup.position.set(0, headTopY + 0.56, headZ);
  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * Math.PI * 2;
    const star = makePart(
      sharedGeos.octa,
      dizzyStarMat,
      0.16,
      0.16,
      0.16,
      Math.cos(ang) * 0.36,
      0,
      Math.sin(ang) * 0.36
    );
    dizzyGroup.add(star);
  }
  dizzyGroup.visible = false;
  headGroup.add(dizzyGroup);

  const contactShadow = new THREE.Mesh(SHARED_CONTACT_SHADOW_GEO, SHARED_CONTACT_SHADOW_MAT);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.02;
  contactShadow.castShadow = false;
  contactShadow.receiveShadow = false;
  contactShadow.userData.sharedResource = true;
  root.add(contactShadow);

  root.scale.setScalar(sizeScale);

  const rig: PetRigData = {
    skeleton: species.skeleton,
    mutation,
    bodyGroup,
    headGroup,
    dizzyGroup,
    tailGroup,
    duckBillPivot,
    isDuckBoss: species.id === 'secret_sunglasses_duck',
    wings,
    limbs,
    rgbBulbs,
    mutationHalo,
    auroraMats,
    contactShadow,
    phase: Math.random() * Math.PI * 2,
    baseBodyY: 0,
    elapsed: 0,
  };
  root.userData.petRig = rig;
  root.userData.speciesId = species.id;

  return root;
}

/**
 * 通过 speciesId 快速生成 3D 宠物网格
 */
export function createPetMeshById(
  speciesId: string,
  options: CreatePetMeshOptions = {}
): THREE.Group {
  return createPetMesh(getPetSpecies(speciesId), options);
}

/**
 * 更新宠物程序化动作：
 * - 'idle' : 基地里开心弹跳 + 轻微摇尾摆头
 * - 'run'  : 赛道奔跑小碎步
 * - 'stuck': 被粘在雪球上时四条小短腿疯狂扑腾乱蹬 + 身体剧烈扭动
 */
export function animatePet(mesh: THREE.Object3D, dt: number, mode: PetAnimMode): void {
  const rig = mesh.userData.petRig as PetRigData | undefined;
  if (!rig) return;

  rig.elapsed += dt;
  const t = rig.elapsed + rig.phase;
  if (rig.contactShadow) {
    rig.contactShadow.visible = mode !== 'stuck';
  }

  if (mode === 'stuck') {
    // 疯狂扑腾乱蹬：高频交替踢腿 + 摇头晃脑 + 晕眩旋转金星
    rig.dizzyGroup.visible = true;
    rig.dizzyGroup.rotation.y += dt * 7.5;
    rig.dizzyGroup.position.y += Math.sin(t * 14) * 0.004;

    const kickFreq = 26;
    rig.bodyGroup.position.y = Math.sin(t * 18) * 0.05;
    rig.bodyGroup.rotation.z = Math.sin(t * 15) * 0.22;
    rig.bodyGroup.rotation.x = Math.cos(t * 13) * 0.16;
    rig.headGroup.rotation.z = Math.sin(t * 19) * 0.32;
    rig.headGroup.rotation.y = Math.cos(t * 12) * 0.28;

    for (let i = 0; i < rig.limbs.length; i++) {
      const limb = rig.limbs[i]!;
      const offset = (limb.isFront ? 0 : Math.PI) + (limb.side > 0 ? 0 : Math.PI * 0.5);
      limb.pivot.rotation.x = Math.sin(t * kickFreq + offset) * 1.28;
      limb.pivot.rotation.z = limb.side * (0.28 + Math.abs(Math.cos(t * kickFreq + offset)) * 0.52);
    }

    for (const w of rig.wings) {
      w.pivot.rotation.z = w.baseRotZ + Math.sin(t * 26) * 0.8 * w.side;
    }
    if (rig.tailGroup) {
      rig.tailGroup.rotation.y = Math.sin(t * 22) * 0.72;
    }
  } else if (mode === 'panic') {
    rig.dizzyGroup.visible = false;
    const panicFreq = 18;
    rig.bodyGroup.position.y = Math.abs(Math.sin(t * panicFreq)) * 0.22;
    rig.bodyGroup.rotation.z = Math.sin(t * panicFreq) * 0.18;
    rig.bodyGroup.rotation.x = -0.06;
    rig.headGroup.rotation.z = Math.sin(t * 20) * 0.22;
    rig.headGroup.rotation.y = Math.sin(t * 14) * 0.45;

    for (const limb of rig.limbs) {
      const phaseShift = (limb.isFront ? 0 : Math.PI) + (limb.side > 0 ? 0 : Math.PI);
      limb.pivot.rotation.x = Math.sin(t * panicFreq + phaseShift) * 1.05;
      limb.pivot.rotation.z = limb.side * 0.22;
    }
    for (const w of rig.wings) {
      w.pivot.rotation.z = w.baseRotZ + Math.sin(t * 24) * 0.75 * w.side;
    }
    if (rig.tailGroup) {
      rig.tailGroup.rotation.y = Math.sin(t * 18) * 0.6;
    }
  } else if (mode === 'sleep') {
    rig.dizzyGroup.visible = false;
    const breath = Math.sin(t * 1.8);
    rig.bodyGroup.position.y = breath * 0.03;
    rig.bodyGroup.rotation.z = breath * 0.03;
    rig.bodyGroup.rotation.x = 0.14;
    rig.headGroup.rotation.z = 0.08 * breath;
    rig.headGroup.rotation.y = 0;
    rig.headGroup.rotation.x = 0.34 + breath * 0.06;

    for (const limb of rig.limbs) {
      limb.pivot.rotation.x = limb.isFront ? -0.35 : 0.35;
      limb.pivot.rotation.z = limb.side * 0.12;
    }
    for (const w of rig.wings) {
      w.pivot.rotation.z = w.baseRotZ * 0.4;
    }
    if (rig.tailGroup) {
      rig.tailGroup.rotation.y = breath * 0.08;
    }
  } else if (mode === 'slap') {
    rig.dizzyGroup.visible = false;
    const slapFreq = 16;
    rig.bodyGroup.position.y = Math.abs(Math.sin(t * slapFreq)) * 0.28;
    rig.bodyGroup.rotation.z = Math.sin(t * slapFreq) * 0.35;
    rig.bodyGroup.rotation.x = -0.18;
    rig.headGroup.rotation.z = -Math.sin(t * slapFreq) * 0.28;
    rig.headGroup.rotation.y = Math.cos(t * slapFreq) * 0.35;
    rig.headGroup.rotation.x = 0;

    for (const limb of rig.limbs) {
      limb.pivot.rotation.x = limb.isFront ? -1.1 + Math.sin(t * slapFreq) * 0.9 : Math.sin(t * 10) * 0.4;
      limb.pivot.rotation.z = limb.side * 0.48;
    }
    for (const w of rig.wings) {
      w.pivot.rotation.z = w.baseRotZ + Math.sin(t * 20) * 0.9 * w.side;
    }
    if (rig.tailGroup) {
      rig.tailGroup.rotation.y = Math.sin(t * 16) * 0.55;
    }
  } else if (mode === 'trip') {
    rig.dizzyGroup.visible = true;
    rig.dizzyGroup.rotation.y += dt * 8.5;
    rig.bodyGroup.position.y = 0.18 + Math.abs(Math.sin(t * 14)) * 0.08;
    rig.bodyGroup.rotation.x = 0.95 + Math.sin(t * 16) * 0.14;
    rig.bodyGroup.rotation.z = Math.sin(t * 12) * 0.28;
    rig.headGroup.rotation.x = 0;
    rig.headGroup.rotation.z = Math.sin(t * 18) * 0.3;
    rig.headGroup.rotation.y = Math.cos(t * 12) * 0.25;

    for (let i = 0; i < rig.limbs.length; i++) {
      const limb = rig.limbs[i]!;
      limb.pivot.rotation.x = Math.sin(t * 22 + i * 1.5) * 1.1;
      limb.pivot.rotation.z = limb.side * 0.35;
    }
    for (const w of rig.wings) {
      w.pivot.rotation.z = w.baseRotZ + Math.sin(t * 22) * 0.7 * w.side;
    }
    if (rig.tailGroup) {
      rig.tailGroup.rotation.y = Math.sin(t * 18) * 0.6;
    }
  } else if (mode === 'run') {
    rig.dizzyGroup.visible = false;
    const runFreq = 11;
    rig.bodyGroup.position.y = Math.abs(Math.sin(t * runFreq)) * 0.12;
    rig.bodyGroup.rotation.z = Math.sin(t * runFreq) * 0.07;
    rig.bodyGroup.rotation.x = 0.08;
    rig.headGroup.rotation.z = 0;
    rig.headGroup.rotation.x = 0;
    rig.headGroup.rotation.y = Math.sin(t * 4) * 0.08;

    for (const limb of rig.limbs) {
      const phaseShift = (limb.isFront ? 0 : Math.PI) + (limb.side > 0 ? 0 : Math.PI);
      limb.pivot.rotation.x = Math.sin(t * runFreq + phaseShift) * 0.65;
      limb.pivot.rotation.z = 0;
    }
    for (const w of rig.wings) {
      w.pivot.rotation.z = w.baseRotZ + Math.sin(t * 10) * 0.35 * w.side;
    }
    if (rig.tailGroup) {
      rig.tailGroup.rotation.y = Math.sin(t * 10) * 0.35;
    }
  } else {
    rig.dizzyGroup.visible = false;
    // 'idle': 基地开心弹跳
    const hop = Math.max(0, Math.sin(t * 4.2));
    rig.bodyGroup.position.y = hop * hop * 0.18;
    rig.bodyGroup.rotation.z = Math.sin(t * 2.1) * 0.05;
    rig.bodyGroup.rotation.x = 0;
    rig.headGroup.rotation.z = Math.sin(t * 2.1) * 0.08;
    rig.headGroup.rotation.x = 0;
    rig.headGroup.rotation.y = Math.sin(t * 1.4) * 0.22;

    for (const limb of rig.limbs) {
      limb.pivot.rotation.x = Math.sin(t * 4.2) * 0.15;
      limb.pivot.rotation.z = 0;
    }
    for (const w of rig.wings) {
      w.pivot.rotation.z = w.baseRotZ + Math.sin(t * 5.5) * 0.22 * w.side;
    }
    if (rig.tailGroup) {
      rig.tailGroup.rotation.y = Math.sin(t * 7) * 0.4;
    }
  }

  // 墨镜鸭皇专属：魔性扭屁股摇摆步 + 扁嘴嘎嘎开合
  if (rig.isDuckBoss) {
    if (mode !== 'stuck') {
      rig.bodyGroup.rotation.z = Math.sin(t * 6.5) * 0.14;
      rig.headGroup.rotation.y = Math.sin(t * 3.2) * 0.24;
    }
    if (rig.duckBillPivot) {
      const quackFreq = mode === 'stuck' ? 20 : 7.5;
      const quackAmp = mode === 'stuck' ? 0.55 : 0.22;
      rig.duckBillPivot.rotation.x = Math.max(0.02, Math.abs(Math.sin(t * quackFreq)) * quackAmp);
    }
  }

  // 变异特效持续动画
  if (rig.mutationHalo) {
    rig.mutationHalo.rotation.z += dt * 1.6;
    if (rig.mutation === 'aurora') {
      rig.mutationHalo.rotation.x = Math.PI / 2.6 + Math.sin(t * 2) * 0.2;
    }
  }
  if (rig.auroraMats.length > 0) {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - lastAuroraAnimTickMs >= 32) {
      lastAuroraAnimTickMs = nowMs;
      const hue = ((nowMs * 0.00018) % 1 + 1) % 1;
      for (const mat of rig.auroraMats) {
        mat.emissive.setHSL(0.45 + Math.sin(hue * Math.PI * 2) * 0.25, 0.9, 0.55);
      }
    }
  }
  if (rig.rgbBulbs.length > 0) {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - lastRgbAnimTickMs >= 32) {
      lastRgbAnimTickMs = nowMs;
      const sec = nowMs * 0.001;
      for (let i = 0; i < rgbBulbMats.length; i++) {
        const mat = rgbBulbMats[i]!;
        const pulse = 0.65 + 0.85 * Math.max(0, Math.sin(sec * 6 + i * 0.9));
        mat.emissiveIntensity = pulse;
        const hue = ((sec * 0.45 + i / rgbBulbMats.length) % 1 + 1) % 1;
        mat.color.setHSL(hue, 0.95, 0.58);
        mat.emissive.setHSL(hue, 0.95, 0.52);
      }
    }
  }
}

export function attachReadabilityRing(mesh: THREE.Object3D, radius = 0.95): void {
  const existing = mesh.userData.readabilityRing as THREE.Mesh | undefined;
  if (existing) {
    existing.scale.setScalar(radius);
    existing.visible = true;
    return;
  }
  const ring = new THREE.Mesh(SHARED_READABILITY_RING_GEO, SHARED_READABILITY_GREEN_MAT);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  ring.scale.setScalar(radius);
  ring.castShadow = false;
  ring.receiveShadow = false;
  ring.userData.sharedResource = true;
  mesh.add(ring);
  mesh.userData.readabilityRing = ring;
}

export function setReadabilityRingState(mesh: THREE.Object3D, canCatch: boolean): void {
  const ring = mesh.userData.readabilityRing as THREE.Mesh | undefined;
  if (!ring) return;
  const targetMat = canCatch ? SHARED_READABILITY_GREEN_MAT : SHARED_READABILITY_RED_MAT;
  if (ring.material !== targetMat) {
    ring.material = targetMat;
  }
}

export function createMysteryEggCritterMesh(rarityTier: RarityTier): THREE.Group {
  const palette: Record<RarityTier, { shell: string; spot: string; glow: string }> = {
    common: { shell: '#fef9c3', spot: '#38bdf8', glow: '#bae6fd' },
    uncommon: { shell: '#dcfce7', spot: '#22c55e', glow: '#4ade80' },
    rare: { shell: '#dbeafe', spot: '#3b82f6', glow: '#38bdf8' },
    epic: { shell: '#f3e8ff', spot: '#a855f7', glow: '#e879f9' },
    legendary: { shell: '#fef08a', spot: '#f59e0b', glow: '#facc15' },
    mythic: { shell: '#ffe4e6', spot: '#f43f5e', glow: '#facc15' },
  };
  const colors = palette[rarityTier] ?? palette.rare;
  const shellMat = makeMat(colors.shell, 'normal', colors.glow, 0.35);
  const spotMat = makeMat(colors.spot, 'normal', colors.glow, 0.25);
  const footMat = makeMat('#fb923c', 'normal', undefined, 0.45);
  const goldMat = makeMat('#facc15', 'normal', '#f59e0b', 0.2);

  const root = new THREE.Group();
  root.name = `mystery_egg_${rarityTier}`;

  const bodyGroup = new THREE.Group();
  const headGroup = new THREE.Group();
  bodyGroup.add(headGroup);
  root.add(bodyGroup);

  const eggMesh = makePart(sharedGeos.smoothSphere, shellMat, 0.92, 1.18, 0.92, 0, 0.68, 0);
  const bandRing = makePart(sharedGeos.torus, spotMat, 0.86, 0.86, 0.42, 0, 0.68, 0, Math.PI / 2, 0, 0);
  bodyGroup.add(eggMesh, bandRing);

  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + 0.4;
    const spot = makePart(
      sharedGeos.smoothSphere,
      spotMat,
      0.24,
      0.24,
      0.16,
      Math.cos(ang) * 0.4,
      0.86 - (i % 2) * 0.34,
      Math.sin(ang) * 0.4
    );
    bodyGroup.add(spot);
  }

  headGroup.position.set(0, 0.72, 0.16);
  addCuteEyes(headGroup, 0.04, 0.3, 0.14, 0.09, true);

  if (rarityTier === 'legendary' || rarityTier === 'mythic') {
    const crown = makePart(sharedGeos.cone, goldMat, 0.34, 0.34, 0.34, 0, 0.62, -0.14);
    headGroup.add(crown);
  }

  const limbs: LimbRig[] = [];
  for (const s of [-1, 1] as const) {
    const footPivot = new THREE.Group();
    footPivot.position.set(s * 0.22, 0.16, 0.06);
    const foot = makePart(sharedGeos.box, footMat, 0.2, 0.12, 0.3, 0, -0.06, 0.06);
    footPivot.add(foot);
    bodyGroup.add(footPivot);
    limbs.push({ pivot: footPivot, side: s, isFront: false, baseRotX: 0, baseRotZ: 0 });
  }

  const dizzyGroup = new THREE.Group();
  dizzyGroup.position.set(0, 0.78, -0.1);
  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * Math.PI * 2;
    dizzyGroup.add(
      makePart(
        sharedGeos.octa,
        dizzyStarMat,
        0.16,
        0.16,
        0.16,
        Math.cos(ang) * 0.38,
        0,
        Math.sin(ang) * 0.38
      )
    );
  }
  dizzyGroup.visible = false;
  headGroup.add(dizzyGroup);

  const contactShadow = new THREE.Mesh(SHARED_CONTACT_SHADOW_GEO, SHARED_CONTACT_SHADOW_MAT);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.02;
  contactShadow.userData.sharedResource = true;
  root.add(contactShadow);

  const rig: PetRigData = {
    skeleton: 'penguin',
    mutation: rarityTier === 'mythic' ? 'aurora' : rarityTier === 'legendary' ? 'gold' : 'normal',
    bodyGroup,
    headGroup,
    dizzyGroup,
    wings: [],
    limbs,
    rgbBulbs: [],
    auroraMats: [],
    contactShadow,
    phase: Math.random() * Math.PI * 2,
    baseBodyY: 0,
    elapsed: 0,
  };
  root.userData.petRig = rig;
  root.userData.isMysteryEgg = true;
  root.userData.rarityTier = rarityTier;
  return root;
}

export function createTrackPowerUpMesh(id: TrackPowerUpId): THREE.Group {
  const root = new THREE.Group();
  root.name = `track_powerup_${id}`;

  const colorMap: Record<TrackPowerUpId, { main: string; accent: string }> = {
    super_magnet: { main: '#22d3ee', accent: '#ef4444' },
    turbo_rocket: { main: '#f97316', accent: '#fde047' },
    golden_fever: { main: '#facc15', accent: '#fb7185' },
  };
  const cfg = colorMap[id];
  const mainMat = makeMat(cfg.main, 'normal', cfg.main, 0.22);
  const accentMat = makeMat(cfg.accent, 'normal', cfg.accent, 0.25);
  const whiteMat = makeMat('#fffdf7', 'normal', undefined, 0.35);

  const padRing = makePart(sharedGeos.torus, mainMat, 2.2, 2.2, 0.6, 0, 0.14, 0, Math.PI / 2, 0, 0);
  const crate = makePart(sharedGeos.box, whiteMat, 1.35, 1.1, 1.35, 0, 0.62, 0);
  const strap = makePart(sharedGeos.box, mainMat, 1.42, 0.32, 1.42, 0, 0.62, 0);
  root.add(padRing, crate, strap);

  const iconGroup = new THREE.Group();
  iconGroup.position.y = 1.85;
  if (id === 'super_magnet') {
    const arch = makePart(sharedGeos.torus, accentMat, 1.15, 1.15, 0.5, 0, 0.1, 0, 0, 0, Math.PI);
    const tipL = makePart(sharedGeos.box, whiteMat, 0.28, 0.34, 0.28, -0.52, -0.15, 0);
    const tipR = makePart(sharedGeos.box, whiteMat, 0.28, 0.34, 0.28, 0.52, -0.15, 0);
    iconGroup.add(arch, tipL, tipR);
  } else if (id === 'turbo_rocket') {
    const body = makePart(sharedGeos.cylinder, mainMat, 0.48, 1.2, 0.48, 0, 0, 0, 0.35, 0, -0.35);
    const nose = makePart(sharedGeos.cone, accentMat, 0.54, 0.55, 0.54, 0.2, 0.72, 0.2, 0.35, 0, -0.35);
    iconGroup.add(body, nose);
  } else {
    const starA = makePart(sharedGeos.octa, mainMat, 1.1, 1.1, 1.1, 0, 0.1, 0);
    const starRing = makePart(sharedGeos.torus, accentMat, 1.45, 1.45, 0.4, 0, 0.1, 0, Math.PI / 3, 0.4, 0);
    iconGroup.add(starA, starRing);
  }
  root.add(iconGroup);
  root.userData.powerUpId = id;
  root.userData.iconGroup = iconGroup;
  return root;
}

export class PetFactory {
  static createPetMesh(species: PetSpecies, options?: CreatePetMeshOptions): THREE.Group {
    return createPetMesh(species, options);
  }

  static createPetMeshById(speciesId: string, options?: CreatePetMeshOptions): THREE.Group {
    return createPetMeshById(speciesId, options);
  }

  static createMysteryEggCritterMesh(rarityTier: RarityTier): THREE.Group {
    return createMysteryEggCritterMesh(rarityTier);
  }

  static createTrackPowerUpMesh(id: TrackPowerUpId): THREE.Group {
    return createTrackPowerUpMesh(id);
  }

  static attachReadabilityRing(mesh: THREE.Object3D, radius?: number): void {
    attachReadabilityRing(mesh, radius);
  }

  static setReadabilityRingState(mesh: THREE.Object3D, canCatch: boolean): void {
    setReadabilityRingState(mesh, canCatch);
  }

  static animatePet(mesh: THREE.Object3D, dt: number, mode: PetAnimMode): void {
    animatePet(mesh, dt, mode);
  }
}
