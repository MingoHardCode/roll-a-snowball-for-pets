import * as THREE from 'three';
import { FREE_BASELINE_CONFIG } from '../config/shop';
import type {
  BallSkinId,
  MutationType,
  PlayerLocomotionMode,
  PrestigeTier,
  TrackPowerUpId,
} from '../shared/types';
import { animatePet, createPetMeshById } from './PetFactory';

export interface SnowballAttachmentSpec {
  speciesId: string;
  mutation?: MutationType;
  normal?: THREE.Vector3;
}

export type SnowballAttachmentInput = THREE.Object3D | SnowballAttachmentSpec;

const MAX_ATTACHMENTS = FREE_BASELINE_CONFIG.maxVisualBallAttachments;
const FAIRY_COLORS = ['#ff3b30', '#ffd60a', '#34c759', '#38bdf8', '#e879f9', '#fb923c'];

// ============================================================================
// 程序化球面纹理生成（零外部资源依赖）
// ============================================================================

let cachedBeachTex: THREE.CanvasTexture | null = null;
function getBeachBallTexture(): THREE.CanvasTexture {
  if (cachedBeachTex) return cachedBeachTex;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const stripes = ['#ffffff', '#ef4444', '#ffffff', '#facc15', '#ffffff', '#06b6d4'];
  const stripeW = canvas.width / stripes.length;
  for (let i = 0; i < stripes.length; i++) {
    ctx.fillStyle = stripes[i]!;
    ctx.fillRect(i * stripeW, 0, stripeW + 1, canvas.height);
  }
  // 黄金椰子腰带环纹
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, canvas.height * 0.45, canvas.width, canvas.height * 0.1);
  // 极点白色圆盖
  ctx.fillStyle = '#fef9c3';
  ctx.fillRect(0, 0, canvas.width, 28);
  ctx.fillRect(0, canvas.height - 28, canvas.width, 28);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  cachedBeachTex = tex;
  return tex;
}

let cachedNebulaTex: THREE.CanvasTexture | null = null;
function getNebulaTexture(): THREE.CanvasTexture {
  if (cachedNebulaTex) return cachedNebulaTex;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  grad.addColorStop(0, '#09021a');
  grad.addColorStop(0.28, '#581c87');
  grad.addColorStop(0.55, '#0891b2');
  grad.addColorStop(0.8, '#c026d3');
  grad.addColorStop(1, '#09021a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = 0; i < 110; i++) {
    const x = (Math.sin(i * 78.233) * 0.5 + 0.5) * canvas.width;
    const y = (Math.cos(i * 45.164) * 0.5 + 0.5) * canvas.height;
    const r = 1 + (i % 3);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedNebulaTex = tex;
  return tex;
}

let cachedSnowCrystalTex: THREE.CanvasTexture | null = null;
function getSnowCrystalTexture(): THREE.CanvasTexture {
  if (cachedSnowCrystalTex) return cachedSnowCrystalTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.55, '#f0f9ff');
  grad.addColorStop(1, '#dbeafe');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // 晶莹雪花碎钻光斑与柔和冰蓝雪纹
  for (let i = 0; i < 65; i++) {
    const x = ((i * 73 + 19) % 256);
    const y = ((i * 137 + 41) % 256);
    const r = 4 + (i % 6) * 2.2;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 255, 255, 0.92)' : 'rgba(186, 230, 253, 0.42)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  cachedSnowCrystalTex = tex;
  return tex;
}

let cachedCyberHexTex: THREE.CanvasTexture | null = null;
function getCyberHexTexture(): THREE.CanvasTexture {
  if (cachedCyberHexTex) return cachedCyberHexTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#1e1b4b');
  grad.addColorStop(0.5, '#581c87');
  grad.addColorStop(1, '#0e7490');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(34, 211, 238, 0.52)';
  ctx.lineWidth = 3;
  const step = 32;
  for (let y = 0; y < 256; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  for (let x = 0; x < 256; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(232, 121, 249, 0.72)';
  for (let x = 16; x < 256; x += 64) {
    for (let y = 16; y < 256; y += 64) {
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  cachedCyberHexTex = tex;
  return tex;
}

let cachedNewYearGoldTex: THREE.CanvasTexture | null = null;
function getNewYearGoldTexture(): THREE.CanvasTexture {
  if (cachedNewYearGoldTex) return cachedNewYearGoldTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#fde047');
  grad.addColorStop(0.5, '#f59e0b');
  grad.addColorStop(1, '#fbbf24');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(220, 38, 38, 0.55)';
  ctx.lineWidth = 4;
  for (let x = 32; x < 256; x += 64) {
    for (let y = 32; y < 256; y += 64) {
      ctx.beginPath();
      ctx.arc(x, y, 20, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 251, 235, 0.45)';
      ctx.fillRect(x - 6, y - 6, 12, 12);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  cachedNewYearGoldTex = tex;
  return tex;
}

function createFluffySnowGeometry(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const bump = 1 + 0.045 * Math.sin(vx * 7.2 + vy * 5.4) * Math.cos(vz * 6.8);
    pos.setXYZ(i, vx * bump, vy * bump, vz * bump);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * 黄金螺旋均匀球面方向（保证粘上去的小动物铺满球面不重叠）
 */
function goldenSpiralDirection(index: number, total: number): THREE.Vector3 {
  const n = Math.max(1, total);
  const y = 1 - ((index + 0.5) / n) * 2;
  const r = Math.sqrt(Math.max(0, 1 - y * y));
  const theta = index * 2.399963229728653; // golden angle
  return new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r).normalize();
}

const UP_VEC = new THREE.Vector3(0, 1, 0);

// ============================================================================
// SnowballMesh 类
// ============================================================================

export class SnowballMesh {
  public readonly root = new THREE.Group();
  public readonly spinGroup = new THREE.Group();
  public readonly attachmentsGroup = new THREE.Group();

  private readonly skinGroup = new THREE.Group();
  private readonly auraGroup = new THREE.Group();
  private readonly persistentAuraGroup = new THREE.Group();
  private readonly prestigeRing: THREE.Mesh;
  private readonly feverGroup = new THREE.Group();
  private readonly feverRing1: THREE.Mesh;
  private readonly feverRing2: THREE.Mesh;
  private readonly shadowDisc: THREE.Mesh;

  // V6.6 0-GC 体型阶环 / 冲刺蓄力圈 / 滚烫连击光环 / 10秒跑酷道具视觉
  private readonly sizeRingGroup = new THREE.Group();
  private readonly sizeRingMesh: THREE.Mesh;
  private readonly sizeRingMat: THREE.MeshStandardMaterial;
  private readonly sizeRingAccent: THREE.Mesh;
  private readonly sizeRingAccentMat: THREE.MeshStandardMaterial;
  private sizeRingTier: 1 | 2 | 3 | 4 = 1;

  private readonly dashChargeGroup = new THREE.Group();
  private readonly dashChargeRing: THREE.Mesh;
  private readonly dashChargeMat: THREE.MeshBasicMaterial;
  private readonly dashChargeArrow: THREE.Mesh;
  private readonly dashChargeArrowMat: THREE.MeshBasicMaterial;
  private dashChargePct = 0;

  private readonly heatGroup = new THREE.Group();
  private readonly heatRing1: THREE.Mesh;
  private readonly heatRing2: THREE.Mesh;
  private readonly maxChargeRing: THREE.Mesh;
  private heatLevel: 1 | 2 | 3 = 1;
  private isMaxCharged = false;

  private readonly rocketBoostGroup = new THREE.Group();
  private readonly goldenFeverGroup = new THREE.Group();
  private activePowerUp: TrackPowerUpId | null = null;
  private readonly colorCyan = new THREE.Color('#22d3ee');
  private readonly colorGold = new THREE.Color('#facc15');

  // V4 步行/滚球双态 + P4 超级磁铁精灵无人机 + P1 彩虹光柱 0-GC 预分配组件
  private readonly superMagnetGroup = new THREE.Group();
  private readonly superMagnetDrones: THREE.Group[] = [];
  private readonly superMagnetRings: THREE.Mesh[] = [];
  private readonly beamPopGroup = new THREE.Group();
  private readonly beamPopOuterMat: THREE.MeshBasicMaterial;
  private readonly beamPopInnerMat: THREE.MeshBasicMaterial;
  private readonly beamPopRing: THREE.Mesh;
  private readonly beamPopRingMat: THREE.MeshBasicMaterial;

  private skinId: BallSkinId;
  private prestigeTier: PrestigeTier = 0;
  private feverActive = false;
  private superMagnetActive = false;
  private locomotionMode: PlayerLocomotionMode = 'rolling';
  private walkBlend = 0;
  private beamPopTimer = 0;
  private radius = 0.5;
  private opacity = 1.0;
  private elapsed = 0;

  private fairyBulbs: THREE.Mesh[] = [];
  private lightsWrapGroup: THREE.Group | null = null;
  private orbitRings: THREE.Mesh[] = [];
  private coreMesh: THREE.Mesh | null = null;
  private outerShellMesh: THREE.Mesh | null = null;
  private opacityMaterials: THREE.Material[] = [];

  private attachedVisuals: Array<{ obj: THREE.Object3D; normal: THREE.Vector3; isPet: boolean }> = [];

  constructor(initialSkin: BallSkinId = 'snow_white', initialRadius = 0.5) {
    this.skinId = initialSkin;
    this.radius = Math.max(0.25, initialRadius);

    this.root.name = 'snowball_root';
    this.spinGroup.name = 'snowball_spin';
    this.attachmentsGroup.name = 'snowball_attachments';

    this.spinGroup.add(this.skinGroup);
    this.spinGroup.add(this.attachmentsGroup);
    this.root.add(this.spinGroup);
    this.root.add(this.auraGroup);
    this.root.add(this.persistentAuraGroup);

    // 地面柔和接触阴影环（假物理滚球强烈贴地感）
    const shadowMat = new THREE.MeshBasicMaterial({
      color: '#0f172a',
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    this.shadowDisc = new THREE.Mesh(new THREE.CircleGeometry(1, 24), shadowMat);
    this.shadowDisc.rotation.x = -Math.PI / 2;
    this.shadowDisc.position.y = 0.04;
    this.root.add(this.shadowDisc);

    // V2 荣耀阶梯光环（0-GC 显隐）
    this.prestigeRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.18, 0.036, 8, 32),
      new THREE.MeshStandardMaterial({
        color: '#facc15',
        emissive: '#f59e0b',
        emissiveIntensity: 1.2,
        transparent: true,
        opacity: 0.85,
      })
    );
    this.prestigeRing.rotation.x = Math.PI / 2;
    this.prestigeRing.visible = false;
    this.persistentAuraGroup.add(this.prestigeRing);

    // V2 Sticky Fever 8秒暴走双层火焰光环（0-GC 显隐）
    this.feverRing1 = new THREE.Mesh(
      new THREE.TorusGeometry(1.26, 0.052, 8, 32),
      new THREE.MeshStandardMaterial({
        color: '#facc15',
        emissive: '#ef4444',
        emissiveIntensity: 1.85,
        transparent: true,
        opacity: 0.92,
      })
    );
    this.feverRing1.rotation.x = Math.PI / 2.2;
    this.feverRing2 = new THREE.Mesh(
      new THREE.TorusGeometry(1.36, 0.04, 8, 32),
      new THREE.MeshStandardMaterial({
        color: '#fb923c',
        emissive: '#f97316',
        emissiveIntensity: 1.7,
        transparent: true,
        opacity: 0.85,
      })
    );
    this.feverRing2.rotation.set(Math.PI / 3, 0.6, 0);
    this.feverGroup.add(this.feverRing1, this.feverRing2);
    this.feverGroup.visible = false;
    this.persistentAuraGroup.add(this.feverGroup);

    // V6.6 0-GC 体型阶环 (tier 1..4)
    this.sizeRingMat = new THREE.MeshStandardMaterial({
      color: '#bae6fd',
      emissive: '#38bdf8',
      emissiveIntensity: 0.9,
      transparent: true,
      opacity: 0.5,
    });
    this.sizeRingMesh = new THREE.Mesh(new THREE.TorusGeometry(1.14, 0.034, 8, 32), this.sizeRingMat);
    this.sizeRingMesh.rotation.x = Math.PI / 2;
    this.sizeRingAccentMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#f59e0b',
      emissiveIntensity: 1.15,
      transparent: true,
      opacity: 0.85,
    });
    this.sizeRingAccent = new THREE.Mesh(
      new THREE.TorusGeometry(1.26, 0.026, 6, 32),
      this.sizeRingAccentMat
    );
    this.sizeRingAccent.rotation.x = Math.PI / 2.3;
    this.sizeRingAccent.visible = false;
    this.sizeRingGroup.add(this.sizeRingMesh, this.sizeRingAccent);
    this.persistentAuraGroup.add(this.sizeRingGroup);

    // V6.6 0-GC 冲刺蓄力光环 & 瞄准箭头
    this.dashChargeMat = new THREE.MeshBasicMaterial({
      color: '#22d3ee',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.dashChargeRing = new THREE.Mesh(new THREE.RingGeometry(1.12, 1.32, 32), this.dashChargeMat);
    this.dashChargeRing.rotation.x = -Math.PI / 2;
    this.dashChargeRing.position.y = 0.08;
    this.dashChargeArrowMat = new THREE.MeshBasicMaterial({
      color: '#fde047',
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    this.dashChargeArrow = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.72, 4), this.dashChargeArrowMat);
    this.dashChargeArrow.rotation.x = -Math.PI / 2;
    this.dashChargeArrow.position.set(0, 0.14, -1.55);
    this.dashChargeGroup.add(this.dashChargeRing, this.dashChargeArrow);
    this.dashChargeGroup.visible = false;
    this.root.add(this.dashChargeGroup);

    // V6.6 0-GC 滚烫连击光环 (Heat x1/x2/x3 + MAX! 金环)
    this.heatRing1 = new THREE.Mesh(
      new THREE.TorusGeometry(1.24, 0.042, 8, 32),
      new THREE.MeshStandardMaterial({
        color: '#fb923c',
        emissive: '#f97316',
        emissiveIntensity: 1.45,
        transparent: true,
        opacity: 0.85,
      })
    );
    this.heatRing1.rotation.x = Math.PI / 2.15;
    this.heatRing1.visible = false;
    this.heatRing2 = new THREE.Mesh(
      new THREE.TorusGeometry(1.38, 0.048, 8, 32),
      new THREE.MeshStandardMaterial({
        color: '#ef4444',
        emissive: '#facc15',
        emissiveIntensity: 1.75,
        transparent: true,
        opacity: 0.9,
      })
    );
    this.heatRing2.rotation.set(Math.PI / 2.6, 0.4, 0);
    this.heatRing2.visible = false;
    this.maxChargeRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.48, 0.056, 8, 36),
      new THREE.MeshStandardMaterial({
        color: '#fde047',
        emissive: '#facc15',
        emissiveIntensity: 1.9,
        transparent: true,
        opacity: 0.95,
      })
    );
    this.maxChargeRing.rotation.x = Math.PI / 2;
    this.maxChargeRing.visible = false;
    this.heatGroup.add(this.heatRing1, this.heatRing2, this.maxChargeRing);
    this.persistentAuraGroup.add(this.heatGroup);

    // V6.6 0-GC 10秒跑酷道具视觉（Turbo Rocket 双侧喷射器 + Golden Fever 黄金星环）
    const rocketBodyMat = new THREE.MeshStandardMaterial({
      color: '#f97316',
      emissive: '#ef4444',
      emissiveIntensity: 0.75,
    });
    const rocketFlameMat = new THREE.MeshStandardMaterial({
      color: '#fde047',
      emissive: '#38bdf8',
      emissiveIntensity: 1.5,
    });
    for (const s of [-1, 1] as const) {
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.72, 8), rocketBodyMat);
      pod.rotation.x = Math.PI / 2;
      pod.position.set(s * 1.15, 0, 0.1);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.52, 6), rocketFlameMat);
      flame.rotation.x = Math.PI / 2;
      flame.position.set(s * 1.15, 0, 0.68);
      this.rocketBoostGroup.add(pod, flame);
    }
    this.rocketBoostGroup.visible = false;
    this.persistentAuraGroup.add(this.rocketBoostGroup);

    const gfMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#fbbf24',
      emissiveIntensity: 1.65,
      transparent: true,
      opacity: 0.9,
    });
    const gfRing = new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.045, 8, 32), gfMat);
    gfRing.rotation.x = Math.PI / 2.2;
    this.goldenFeverGroup.add(gfRing);
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2;
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), gfMat);
      star.position.set(Math.cos(ang) * 1.32, 0.15, Math.sin(ang) * 1.32);
      this.goldenFeverGroup.add(star);
    }
    this.goldenFeverGroup.visible = false;
    this.persistentAuraGroup.add(this.goldenFeverGroup);

    // V4 P4 超级磁铁：双圣诞小精灵浮动无人机 + 青金双螺旋磁力环（0-GC 预分配）
    this.superMagnetGroup.name = 'snowball_super_magnet_vfx';
    this.superMagnetGroup.visible = false;
    const elfSuitMat = new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.4 });
    const elfHatMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.4 });
    const elfSkinMat = new THREE.MeshStandardMaterial({ color: '#fde68a', roughness: 0.5 });
    const elfCyanMat = new THREE.MeshStandardMaterial({
      color: '#22d3ee',
      emissive: '#06b6d4',
      emissiveIntensity: 1.55,
    });
    const elfGoldMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#f59e0b',
      emissiveIntensity: 1.45,
    });
    for (let d = 0; d < 2; d++) {
      const drone = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.24), elfSuitMat);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), elfSkinMat);
      head.position.y = 0.32;
      const hat = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.36, 8), elfHatMat);
      hat.position.y = 0.56;
      const pom = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), elfGoldMat);
      pom.position.y = 0.74;
      const magnetWand = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.04, 6, 14, Math.PI), elfCyanMat);
      magnetWand.position.set(d === 0 ? 0.24 : -0.24, 0.14, 0.14);
      drone.add(body, head, hat, pom, magnetWand);
      this.superMagnetDrones.push(drone);
      this.superMagnetGroup.add(drone);
    }
    const helixMat1 = new THREE.MeshStandardMaterial({
      color: '#22d3ee',
      emissive: '#06b6d4',
      emissiveIntensity: 1.45,
      transparent: true,
      opacity: 0.82,
    });
    const helixMat2 = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#f59e0b',
      emissiveIntensity: 1.45,
      transparent: true,
      opacity: 0.82,
    });
    const helix1 = new THREE.Mesh(new THREE.TorusGeometry(1.38, 0.045, 8, 32), helixMat1);
    helix1.rotation.x = Math.PI / 2.6;
    const helix2 = new THREE.Mesh(new THREE.TorusGeometry(1.48, 0.038, 8, 32), helixMat2);
    helix2.rotation.set(-Math.PI / 2.6, 0.5, 0);
    this.superMagnetRings.push(helix1, helix2);
    this.superMagnetGroup.add(helix1, helix2);
    this.root.add(this.superMagnetGroup);

    // V4 P1 彩虹螺旋冲天光柱（0-GC 预分配）
    this.beamPopGroup.name = 'snowball_beam_pop_vfx';
    this.beamPopGroup.visible = false;
    this.beamPopOuterMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.beamPopInnerMat = new THREE.MeshBasicMaterial({
      color: '#fde047',
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.beamPopRingMat = new THREE.MeshBasicMaterial({
      color: '#f472b6',
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const outerBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.3, 2.6, 36, 12, 1, true),
      this.beamPopOuterMat
    );
    outerBeam.position.y = 18;
    const innerBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.95, 36, 10, 1, true),
      this.beamPopInnerMat
    );
    innerBeam.position.y = 18;
    this.beamPopRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.4, 0.18, 8, 28),
      this.beamPopRingMat
    );
    this.beamPopRing.rotation.x = Math.PI / 2;
    this.beamPopRing.position.y = 0.22;
    this.beamPopGroup.add(outerBeam, innerBeam, this.beamPopRing);
    this.root.add(this.beamPopGroup);

    this.rebuildSkinVisuals();
    this.setRadius(this.radius);
  }

  public setSizeRingTier(tier: 1 | 2 | 3 | 4): void {
    if (this.sizeRingTier === tier) return;
    this.sizeRingTier = tier;
    if (tier === 1) {
      this.sizeRingMat.color.set('#bae6fd');
      this.sizeRingMat.emissive.set('#38bdf8');
      this.sizeRingMat.opacity = 0.45;
      this.sizeRingAccent.visible = false;
    } else if (tier === 2) {
      this.sizeRingMat.color.set('#38bdf8');
      this.sizeRingMat.emissive.set('#0ea5e9');
      this.sizeRingMat.opacity = 0.78;
      this.sizeRingAccent.visible = false;
    } else if (tier === 3) {
      this.sizeRingMat.color.set('#facc15');
      this.sizeRingMat.emissive.set('#f59e0b');
      this.sizeRingMat.opacity = 0.9;
      this.sizeRingAccentMat.color.set('#fde047');
      this.sizeRingAccentMat.emissive.set('#f59e0b');
      this.sizeRingAccent.visible = true;
    } else {
      this.sizeRingMat.color.set('#f43f5e');
      this.sizeRingMat.emissive.set('#facc15');
      this.sizeRingMat.opacity = 0.95;
      this.sizeRingAccentMat.color.set('#22d3ee');
      this.sizeRingAccentMat.emissive.set('#f43f5e');
      this.sizeRingAccent.visible = true;
    }
  }

  public setDashCharge(pct: number): void {
    const clamped = THREE.MathUtils.clamp(pct, 0, 1);
    this.dashChargePct = clamped;
    const active = clamped > 0.02;
    this.dashChargeGroup.visible = active;
    if (active) {
      this.dashChargeMat.color.lerpColors(this.colorCyan, this.colorGold, clamped);
      this.dashChargeMat.opacity = 0.55 + clamped * 0.4;
      this.dashChargeArrowMat.color.lerpColors(this.colorCyan, this.colorGold, clamped);
      const ringScale = 1.0 + clamped * 0.35;
      this.dashChargeRing.scale.setScalar(ringScale);
      this.dashChargeArrow.scale.set(1 + clamped * 0.35, 1 + clamped * 0.65, 1);
    }
  }

  public setHeatLevel(level: 1 | 2 | 3, isMaxCharged: boolean): void {
    if (this.heatLevel === level && this.isMaxCharged === isMaxCharged) return;
    this.heatLevel = level;
    this.isMaxCharged = isMaxCharged;
    this.heatRing1.visible = level >= 2;
    this.heatRing2.visible = level >= 3;
    this.maxChargeRing.visible = isMaxCharged;
  }

  public setPowerUpVisual(id: TrackPowerUpId | null): void {
    if (this.activePowerUp === id) return;
    this.activePowerUp = id;
    this.rocketBoostGroup.visible = id === 'turbo_rocket';
    this.goldenFeverGroup.visible = id === 'golden_fever';
    this.superMagnetGroup.visible = this.superMagnetActive || id === 'super_magnet';
  }

  public setPrestigeVisual(tier: PrestigeTier): void {
    if (this.prestigeTier === tier) return;
    this.prestigeTier = tier;
    this.prestigeRing.visible = tier >= 2;
    if (tier >= 2) {
      const mat = this.prestigeRing.material as THREE.MeshStandardMaterial;
      if (tier >= 4) {
        mat.color.set('#f43f5e');
        mat.emissive.set('#facc15');
      } else if (tier === 3) {
        mat.color.set('#22d3ee');
        mat.emissive.set('#a855f7');
      } else {
        mat.color.set('#facc15');
        mat.emissive.set('#f59e0b');
      }
    }
  }

  public setFeverVisual(active: boolean): void {
    this.feverActive = active;
    this.feverGroup.visible = active;
  }

  public getSkin(): BallSkinId {
    return this.skinId;
  }

  public getRadius(): number {
    return this.radius;
  }

  public setSkin(skinId: BallSkinId): void {
    if (this.skinId === skinId && this.skinGroup.children.length > 0) return;
    this.skinId = skinId;
    this.rebuildSkinVisuals();
    this.setRadius(this.radius);
    this.setOpacity(this.opacity, true);
  }

  public setRadius(r: number): void {
    this.radius = Math.max(0.25, r);

    // 当雪球变大时，W1 圣诞彩灯自动点亮并展开！
    if (this.lightsWrapGroup) {
      const lightsUnlocked = this.radius >= 1.15;
      this.lightsWrapGroup.visible = lightsUnlocked;
    }

    this.repositionAttachments();
    this.applyLocomotionTransform();
  }

  /**
   * V4 步行/滚球双态切换：
   * - 'walking': 0.18s 内平滑缩为 0.45m 迷你透明雪球悬停玩家身侧
   * - 'rolling': 0.18s 内弹回物理大雪球尺寸并贴地滚雪
   */
  public setLocomotionMode(mode: PlayerLocomotionMode): void {
    this.locomotionMode = mode;
  }

  /**
   * V4 P4 超级磁铁：切换双圣诞小精灵无人机 + 青金双螺旋磁力环
   */
  public setSuperMagnetVisual(active: boolean): void {
    if (this.superMagnetActive === active) return;
    this.superMagnetActive = active;
    this.superMagnetGroup.visible = active || this.activePowerUp === 'super_magnet';
  }

  /**
   * V4 P1 彩虹螺旋冲天光柱（0-GC 触发动画）
   */
  public triggerBeamPopVisual(): void {
    this.beamPopTimer = 1.4;
    this.beamPopGroup.visible = true;
    this.beamPopGroup.scale.set(1, 1, 1);
    this.beamPopRing.scale.setScalar(1);
    this.beamPopOuterMat.opacity = 0.62;
    this.beamPopInnerMat.opacity = 0.88;
    this.beamPopRingMat.opacity = 0.92;
  }

  private applyLocomotionTransform(): void {
    const walkMiniRadius = 0.225; // 0.45m 直径
    const blend = this.walkBlend;
    const effectiveRadius = THREE.MathUtils.lerp(this.radius, walkMiniRadius, blend);
    const hoverX = blend * 1.15;
    const hoverY = blend > 0.001 ? blend * (1.15 + Math.sin(this.elapsed * 3.4) * 0.12) : 0;
    const hoverZ = blend * 0.25;

    this.spinGroup.position.set(hoverX, effectiveRadius + hoverY, hoverZ);
    this.auraGroup.position.set(hoverX, effectiveRadius + hoverY, hoverZ);
    this.persistentAuraGroup.position.set(hoverX, effectiveRadius + hoverY, hoverZ);
    this.skinGroup.scale.setScalar(effectiveRadius);
    this.auraGroup.scale.setScalar(effectiveRadius);
    this.persistentAuraGroup.scale.setScalar(effectiveRadius);
    this.dashChargeGroup.position.set(hoverX, 0, hoverZ);
    this.dashChargeGroup.scale.setScalar(effectiveRadius);

    // 步行迷你态按比例收拢粘附动物，避免重新挂载导致 GC
    const attachScale = this.radius > 0.001 ? effectiveRadius / this.radius : 1;
    this.attachmentsGroup.scale.setScalar(attachScale);

    this.shadowDisc.position.set(hoverX, 0.04, hoverZ);
    this.shadowDisc.scale.setScalar(effectiveRadius * 1.05);
  }

  /**
   * 靠近他人基地时支持 40% 半透明化防止遮挡
   */
  public setOpacity(opacity: number, force = false): void {
    const clamped = THREE.MathUtils.clamp(opacity, 0.15, 1);
    if (!force && Math.abs(clamped - this.opacity) < 0.004) return;
    this.opacity = clamped;
    for (const mat of this.opacityMaterials) {
      if ('opacity' in mat && 'transparent' in mat) {
        const stdMat = mat as THREE.MeshStandardMaterial;
        const baseOpacity = (stdMat.userData.baseOpacity as number | undefined) ?? 1;
        const target = baseOpacity * this.opacity;
        const nextTransparent = target < 0.99;
        if (stdMat.transparent !== nextTransparent) {
          stdMat.transparent = nextTransparent;
          stdMat.needsUpdate = true;
        }
        stdMat.opacity = target;
      }
    }
  }

  /**
   * 根据传入列表（最多 25 只）批量重建球面粘附视觉模型，脚朝外贴在球壳表面
   */
  public updateVisualAttachments(items: SnowballAttachmentInput[], overrideRadius?: number): void {
    if (overrideRadius !== undefined) {
      this.radius = Math.max(0.25, overrideRadius);
      this.applyLocomotionTransform();
    }

    this.clearAttachments();
    const capped = items.slice(0, MAX_ATTACHMENTS);
    for (let i = 0; i < capped.length; i++) {
      const entry = capped[i]!;
      let obj: THREE.Object3D;
      let normal: THREE.Vector3;
      let isPet = false;

      if (entry instanceof THREE.Object3D) {
        obj = entry;
        normal = goldenSpiralDirection(i, capped.length);
        isPet = Boolean(obj.userData.petRig);
      } else {
        obj = createPetMeshById(entry.speciesId, {
          mutation: entry.mutation ?? 'normal',
          sizeTier: 'S',
        });
        normal = entry.normal ? entry.normal.clone().normalize() : goldenSpiralDirection(i, capped.length);
        isPet = true;
      }

      this.attachedVisuals.push({ obj, normal, isPet });
      this.attachmentsGroup.add(obj);
    }

    this.repositionAttachments();
  }

  /**
   * 增量向球面粘附单个模型（超出 25 只视觉上限时忽略视觉挂载）
   */
  public addAttachment(obj: THREE.Object3D, normalDir?: THREE.Vector3): boolean {
    if (this.attachedVisuals.length >= MAX_ATTACHMENTS) {
      return false;
    }
    const index = this.attachedVisuals.length;
    const normal = normalDir
      ? normalDir.clone().normalize()
      : goldenSpiralDirection(index, Math.max(index + 1, 8));
    const isPet = Boolean(obj.userData.petRig);
    this.attachedVisuals.push({ obj, normal, isPet });
    this.attachmentsGroup.add(obj);
    this.placeAttachment(obj, normal);
    return true;
  }

  public clearAttachments(): void {
    for (const item of this.attachedVisuals) {
      this.attachmentsGroup.remove(item.obj);
    }
    this.attachedVisuals.length = 0;
  }

  public getAttachmentCount(): number {
    return this.attachedVisuals.length;
  }

  /**
   * 每帧驱动彩灯闪烁、黑洞/极光光环自转、以及球面所有动物疯狂蹬腿动画
   */
  public update(dt: number, isBoosting = false): void {
    this.elapsed += dt;

    // 0.18s 平滑步行迷你态 <-> 滚球物理态插值
    const targetBlend = this.locomotionMode === 'walking' ? 1 : 0;
    if (Math.abs(this.walkBlend - targetBlend) > 0.0001 || targetBlend > 0) {
      const step = dt / 0.18;
      if (this.walkBlend < targetBlend) {
        this.walkBlend = Math.min(targetBlend, this.walkBlend + step);
      } else if (this.walkBlend > targetBlend) {
        this.walkBlend = Math.max(targetBlend, this.walkBlend - step);
      }
      this.applyLocomotionTransform();
    }

    if (this.fairyBulbs.length > 0 && this.lightsWrapGroup?.visible) {
      for (let i = 0; i < this.fairyBulbs.length; i++) {
        const bulb = this.fairyBulbs[i]!;
        const mat = bulb.material as THREE.MeshStandardMaterial;
        const blink = 0.85 + 1.35 * Math.max(0, Math.sin(this.elapsed * 7 + i * 0.85));
        mat.emissiveIntensity = blink;
      }
    }

    for (let i = 0; i < this.orbitRings.length; i++) {
      const ring = this.orbitRings[i]!;
      const speed = (i % 2 === 0 ? 1 : -1) * (isBoosting ? 3.2 : 1.5);
      ring.rotation.z += dt * speed;
      ring.rotation.y += dt * speed * 0.4;
    }

    if (this.coreMesh) {
      this.coreMesh.rotation.y += dt * 1.8;
    }
    if (this.outerShellMesh && this.skinId === 'aurora_nebula') {
      const mat = this.outerShellMesh.material as THREE.MeshStandardMaterial;
      mat.emissive.setHSL((this.elapsed * 0.25) % 1, 0.9, 0.55);
    }

    if (this.prestigeRing.visible) {
      this.prestigeRing.rotation.z += dt * 1.4;
      if (this.prestigeTier >= 4) {
        const mat = this.prestigeRing.material as THREE.MeshStandardMaterial;
        mat.emissive.setHSL((this.elapsed * 0.45) % 1, 0.95, 0.55);
      }
    }
    if (this.feverActive) {
      this.feverRing1.rotation.z += dt * 5.2;
      this.feverRing2.rotation.z -= dt * 4.4;
      this.feverRing2.rotation.y += dt * 2.6;
      const pulse = 1 + Math.sin(this.elapsed * 14) * 0.06;
      this.feverGroup.scale.setScalar(pulse);
    }

    if (this.sizeRingAccent.visible) {
      this.sizeRingAccent.rotation.z += dt * 1.8;
      if (this.sizeRingTier >= 4) {
        this.sizeRingMat.emissive.setHSL((this.elapsed * 0.5) % 1, 0.95, 0.58);
      }
    }
    if (this.dashChargeGroup.visible && this.dashChargePct > 0.02) {
      this.dashChargeRing.rotation.z += dt * (2.5 + this.dashChargePct * 4.5);
    }
    if (this.heatRing1.visible) {
      this.heatRing1.rotation.z += dt * 3.8;
    }
    if (this.heatRing2.visible) {
      this.heatRing2.rotation.z -= dt * 4.6;
      this.heatRing2.rotation.y += dt * 2.1;
    }
    if (this.maxChargeRing.visible) {
      this.maxChargeRing.rotation.z += dt * 5.2;
      const maxPulse = 1 + Math.sin(this.elapsed * 10) * 0.06;
      this.maxChargeRing.scale.setScalar(maxPulse);
    }
    if (this.rocketBoostGroup.visible) {
      const fPulse = 0.85 + Math.sin(this.elapsed * 22) * 0.25;
      this.rocketBoostGroup.scale.set(1, 1, fPulse);
    }
    if (this.goldenFeverGroup.visible) {
      this.goldenFeverGroup.rotation.y += dt * 4.0;
    }

    // V4 P4 超级磁铁：双圣诞小精灵环绕 + 双螺旋磁环反转
    if ((this.superMagnetActive || this.activePowerUp === 'super_magnet') && this.superMagnetGroup.visible) {
      const effectiveR = THREE.MathUtils.lerp(this.radius, 0.225, this.walkBlend);
      const basePos = this.spinGroup.position;
      this.superMagnetGroup.position.set(basePos.x, basePos.y, basePos.z);

      const orbitR = Math.max(1.25, effectiveR * 1.45);
      for (let i = 0; i < this.superMagnetDrones.length; i++) {
        const drone = this.superMagnetDrones[i]!;
        const ang = this.elapsed * 2.8 + i * Math.PI;
        drone.position.set(
          Math.cos(ang) * orbitR,
          Math.max(0.95, effectiveR * 0.85) + Math.sin(this.elapsed * 5 + i * 2) * 0.22,
          Math.sin(ang) * orbitR
        );
        drone.rotation.y = -ang + Math.PI / 2;
      }

      const ringScale = Math.max(0.9, effectiveR);
      for (let i = 0; i < this.superMagnetRings.length; i++) {
        const rMesh = this.superMagnetRings[i]!;
        rMesh.scale.setScalar(ringScale);
        rMesh.rotation.z += dt * (i === 0 ? 4.4 : -3.9);
        rMesh.rotation.y += dt * (i === 0 ? 1.8 : -2.2);
      }
    }

    // V4 P1 彩虹螺旋冲天光柱 0-GC 动画
    if (this.beamPopTimer > 0) {
      this.beamPopTimer = Math.max(0, this.beamPopTimer - dt);
      const t = 1 - this.beamPopTimer / 1.4;
      const fade = Math.max(0, 1 - t * t);
      this.beamPopOuterMat.color.setHSL((this.elapsed * 0.9) % 1, 0.95, 0.62);
      this.beamPopInnerMat.color.setHSL((this.elapsed * 0.9 + 0.35) % 1, 1.0, 0.72);
      this.beamPopRingMat.color.setHSL((this.elapsed * 0.9 + 0.65) % 1, 0.95, 0.65);

      this.beamPopOuterMat.opacity = 0.62 * fade;
      this.beamPopInnerMat.opacity = 0.88 * fade;
      this.beamPopRingMat.opacity = 0.92 * fade;

      const beamScaleXZ = Math.max(1, this.radius * 0.55) * (1 + Math.sin(t * Math.PI) * 0.35);
      this.beamPopGroup.scale.set(beamScaleXZ, 1, beamScaleXZ);
      this.beamPopGroup.rotation.y += dt * 4.5;
      this.beamPopRing.scale.setScalar(1 + t * 2.8);

      if (this.beamPopTimer <= 0) {
        this.beamPopGroup.visible = false;
      }
    }

    // 所有被粘住的动物疯狂乱蹬扑腾！
    for (const item of this.attachedVisuals) {
      if (item.isPet) {
        animatePet(item.obj, dt, 'stuck');
      }
    }
  }

  // --------------------------------------------------------------------------
  // 内部构建与对齐逻辑
  // --------------------------------------------------------------------------

  private repositionAttachments(): void {
    for (const item of this.attachedVisuals) {
      this.placeAttachment(item.obj, item.normal);
    }
  }

  private placeAttachment(obj: THREE.Object3D, normal: THREE.Vector3): void {
    // 球体直径变大时按球径再放大 1.2x，并将锚点置于球壳外表面之外，确保全身、晕眩星星与四肢清晰伸出球面乱蹬
    const petScale = THREE.MathUtils.clamp(Math.max(0.78, this.radius * 0.29), 0.78, 3.6);
    const petHalfHeight = petScale * 0.52;
    const attachRadius = this.radius * 1.02 + petHalfHeight * 0.92;
    obj.position.copy(normal).multiplyScalar(attachRadius);

    // 侧仰 ~112° 贴合球壳外表面：头部贴近雪面、身躯与四条小短腿完全露在球壳外面疯狂乱蹬
    const quat = new THREE.Quaternion().setFromUnitVectors(UP_VEC, normal);
    const tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI * 0.62, 0, 0));
    obj.quaternion.copy(quat).multiply(tilt);

    obj.scale.setScalar(petScale);
  }

  private rebuildSkinVisuals(): void {
    this.skinGroup.clear();
    this.auraGroup.clear();
    this.fairyBulbs = [];
    this.lightsWrapGroup = null;
    this.orbitRings = [];
    this.coreMesh = null;
    this.outerShellMesh = null;
    this.opacityMaterials = [];

    // V6.6 锁死纯白冰霜雪球本体 (#f8fafc)，保证全 4 臂与日光沙盘下的最高辨识度
    const snowGeo = createFluffySnowGeometry();
    const snowMat = new THREE.MeshStandardMaterial({
      map: getSnowCrystalTexture(),
      color: '#f8fafc',
      roughness: 0.56,
      metalness: 0.04,
      emissive: '#e0f2fe',
      emissiveIntensity: 0.16,
    });
    snowMat.userData.baseOpacity = 1;
    this.opacityMaterials.push(snowMat);

    const sphere = new THREE.Mesh(snowGeo, snowMat);
    sphere.castShadow = true;
    sphere.receiveShadow = true;
    this.skinGroup.add(sphere);

    if (this.skinId === 'beach_coconut') {
      const goldBandMat = new THREE.MeshStandardMaterial({
        color: '#fbbf24',
        emissive: '#f59e0b',
        emissiveIntensity: 0.45,
        metalness: 0.7,
        roughness: 0.22,
      });
      goldBandMat.userData.baseOpacity = 1;
      this.opacityMaterials.push(goldBandMat);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.045, 8, 28), goldBandMat);
      ring.rotation.x = Math.PI / 2;
      this.auraGroup.add(ring);
      this.orbitRings.push(ring);
    } else if (this.skinId === 'cyber_blackhole') {
      const ring1Mat = new THREE.MeshStandardMaterial({
        color: '#22d3ee',
        emissive: '#22d3ee',
        emissiveIntensity: 1.0,
        transparent: true,
        opacity: 0.8,
      });
      const ring2Mat = new THREE.MeshStandardMaterial({
        color: '#f472b6',
        emissive: '#e879f9',
        emissiveIntensity: 0.95,
        transparent: true,
        opacity: 0.75,
      });
      ring1Mat.userData.baseOpacity = 0.8;
      ring2Mat.userData.baseOpacity = 0.75;
      this.opacityMaterials.push(ring1Mat, ring2Mat);
      const ring1 = new THREE.Mesh(new THREE.TorusGeometry(1.28, 0.042, 8, 32), ring1Mat);
      ring1.rotation.x = Math.PI / 2.2;
      const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.036, 8, 28), ring2Mat);
      ring2.rotation.set(Math.PI / 3, 0.5, 0);
      this.auraGroup.add(ring1, ring2);
      this.orbitRings.push(ring1, ring2);
    } else if (this.skinId === 'newyear_gold_firework') {
      const orbitRingMat = new THREE.MeshStandardMaterial({
        color: '#fde047',
        emissive: '#f43f5e',
        emissiveIntensity: 1.05,
        transparent: true,
        opacity: 0.82,
      });
      orbitRingMat.userData.baseOpacity = 0.82;
      this.opacityMaterials.push(orbitRingMat);
      const orbitRing = new THREE.Mesh(new THREE.TorusGeometry(1.26, 0.042, 8, 32), orbitRingMat);
      orbitRing.rotation.x = Math.PI / 2.4;
      this.auraGroup.add(orbitRing);
      this.orbitRings.push(orbitRing);
    } else if (this.skinId === 'aurora_nebula') {
      const ringColors = ['#2dd4bf', '#facc15', '#f43f5e'];
      ringColors.forEach((rc, idx) => {
        const rMat = new THREE.MeshStandardMaterial({
          color: rc,
          emissive: rc,
          emissiveIntensity: 1.15,
          transparent: true,
          opacity: 0.84,
        });
        rMat.userData.baseOpacity = 0.84;
        this.opacityMaterials.push(rMat);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(1.18 + idx * 0.14, 0.04, 8, 32), rMat);
        ring.rotation.set(0.8 + idx * 0.65, idx * 0.7, 0);
        this.auraGroup.add(ring);
        this.orbitRings.push(ring);
      });
    }
  }
}
