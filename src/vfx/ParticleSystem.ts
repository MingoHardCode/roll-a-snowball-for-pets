import * as THREE from 'three';
import type {
  EasterEggId,
  FloatingPopupEvent,
  ParticlesQuality,
  ServerEventId,
  Vec3,
  WorldId,
} from '../shared/types';

type ParticlePoolKind = 'sphere' | 'shard' | 'coin';
export type SkyBeamMode = 'aurora' | 'wish' | 'gold';

interface PooledParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  vrz: number;
  /** 基础比例系数（用于做扁平彩带 / 细长冰晶等非均匀缩放） */
  ax: number;
  ay: number;
  az: number;
  scaleStart: number;
  scaleEnd: number;
  life: number;
  maxLife: number;
  gravity: number;
  drag: number;
  bounce: number;
  groundY: number;
  r: number;
  g: number;
  b: number;
  /** 弧线导引模式（用于金币飞向雪橇/底座） */
  isArc: boolean;
  startX: number;
  startY: number;
  startZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  arcHeight: number;
}

interface PooledPopup {
  active: boolean;
  sprite: THREE.Sprite;
  material: THREE.SpriteMaterial;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  startX: number;
  startY: number;
  startZ: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  baseWidth: number;
  baseHeight: number;
  isCritical: boolean;
}

const SPHERE_POOL_SIZE = 112;
const SHARD_POOL_SIZE = 92;
const COIN_POOL_SIZE = 52;
// Total pooled particles = 256 (< 260 active budget)
const POPUP_POOL_SIZE = 26;
const AURORA_BEAM_COUNT = 10;
const MAX_SCHEDULED_FIREWORKS = 24;

interface ScheduledFireworkShot {
  active: boolean;
  delayRemaining: number;
  x: number;
  y: number;
  z: number;
  count: number;
}

const RAINBOW_HEX: readonly number[] = [
  0xff4d6d,
  0xff9e00,
  0xffe600,
  0x38ef7d,
  0x00d2ff,
  0xa855f7,
  0xf472b6,
];

const PINATA_HEX: readonly number[] = [
  0xff3b7f,
  0xffbe0b,
  0x3a86ff,
  0x06d6a0,
  0xc77dff,
  0xff6b35,
  0x4cc9f0,
];

const NEW_YEAR_HEX: readonly number[] = [
  0xfacc15,
  0xf43f5e,
  0xfb923c,
  0x38bdf8,
  0x34d399,
  0xe879f9,
];

const QUALITY_SCALE: Record<ParticlesQuality, number> = {
  low: 0.35,
  medium: 0.68,
  high: 1.0,
};

/**
 * 对象池化 Three.js 3D 粒子与跳字系统（零外部纹理依赖）
 * - 使用 InstancedMesh 合批渲染，单帧更新零 GC 分配
 * - 支持 4 世界专属天气（W1 飘雪 / W2 阳光光斑与水花 / W3 赛博星尘 / W4 高空循环烟花）
 * - 支持 W4 烟花炮台爆发、连粘 Combo 彩色跳字、全服黄金雨/极光/祈愿星冲天光柱及实时粒子画质调节
 */
export class ParticleSystem {
  private readonly root = new THREE.Group();

  private readonly sphereMesh: THREE.InstancedMesh;
  private readonly shardMesh: THREE.InstancedMesh;
  private readonly coinMesh: THREE.InstancedMesh;

  private readonly spheres: PooledParticle[];
  private readonly shards: PooledParticle[];
  private readonly coins: PooledParticle[];

  private sphereCursor = 0;
  private shardCursor = 0;
  private coinCursor = 0;

  private readonly popups: PooledPopup[] = [];
  private popupCursor = 0;

  private readonly auroraGroup = new THREE.Group();
  private readonly auroraBeams: Array<{
    mesh: THREE.Mesh;
    coreMesh: THREE.Mesh;
    material: THREE.MeshBasicMaterial;
    coreMaterial: THREE.MeshBasicMaterial;
    angle: number;
    radius: number;
    phase: number;
  }> = [];
  private auroraActive = false;
  private auroraElapsed = 0;
  private auroraMode: SkyBeamMode = 'aurora';

  // 画质与运行时节流累加器
  private particlesQuality: ParticlesQuality = 'high';
  private trailCooldown = 0;
  private feverFountainCooldown = 0;
  private rainbowHue = 0;
  private serverRainAccumulator = 0;
  private weatherAccumulator = 0;
  private w4SkyFireworkTimer = 0;
  private readonly scheduledFireworks: ScheduledFireworkShot[] = [];
  private fireworkCursor = 0;

  // 零分配复用临时对象
  private readonly _matrix = new THREE.Matrix4();
  private readonly _pos = new THREE.Vector3();
  private readonly _euler = new THREE.Euler();
  private readonly _quat = new THREE.Quaternion();
  private readonly _scale = new THREE.Vector3();
  private readonly _color = new THREE.Color();

  private disposed = false;

  constructor(scene: THREE.Scene, initialQuality: ParticlesQuality = 'high') {
    this.particlesQuality = initialQuality;
    this.root.name = 'VFX_ParticleSystem';
    scene.add(this.root);

    // 1. 球体粒子池（雪花、水珠、霓虹星尘、彩虹拖尾、烟花光点）
    const sphereGeo = new THREE.IcosahedronGeometry(0.45, 1);
    const sphereMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      toneMapped: false,
    });
    this.sphereMesh = this.createInstancedPool(sphereGeo, sphereMat, SPHERE_POOL_SIZE, 'VFX_SpherePool');
    this.spheres = this.createParticleArray(SPHERE_POOL_SIZE);

    // 2. 晶体/碎片/彩带池（碎冰、五角星感、皮纳塔彩带、红丝带封箱、烟花流苏）
    const shardGeo = new THREE.OctahedronGeometry(0.45, 0);
    const shardMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      toneMapped: false,
    });
    this.shardMesh = this.createInstancedPool(shardGeo, shardMat, SHARD_POOL_SIZE, 'VFX_ShardPool');
    this.shards = this.createParticleArray(SHARD_POOL_SIZE);

    // 3. 金币圆饼池（金币喷泉、全服黄金雨）
    const coinGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.11, 12);
    coinGeo.rotateX(Math.PI * 0.5);
    const coinMat = new THREE.MeshStandardMaterial({
      color: 0xffd700,
      emissive: 0x8a5a00,
      emissiveIntensity: 0.55,
      metalness: 0.65,
      roughness: 0.25,
      toneMapped: false,
    });
    this.coinMesh = this.createInstancedPool(coinGeo, coinMat, COIN_POOL_SIZE, 'VFX_CoinPool');
    this.coins = this.createParticleArray(COIN_POOL_SIZE);

    // 4. 升级版冲天光柱（支持极光派对 / 祈愿星 / 黄金雨三种天幕光柱）
    this.auroraGroup.name = 'VFX_AuroraSky';
    this.auroraGroup.visible = false;
    this.root.add(this.auroraGroup);

    const outerBeamGeo = new THREE.CylinderGeometry(2.0, 5.4, 96, 12, 1, true);
    outerBeamGeo.translate(0, 48, 0);
    const coreBeamGeo = new THREE.CylinderGeometry(0.65, 1.8, 98, 10, 1, true);
    coreBeamGeo.translate(0, 49, 0);

    for (let i = 0; i < AURORA_BEAM_COUNT; i++) {
      const outerMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0x22d3ee : 0xc084fc,
        transparent: true,
        opacity: 0.2,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      });
      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.24,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      });

      const mesh = new THREE.Mesh(outerBeamGeo, outerMat);
      mesh.frustumCulled = false;
      const coreMesh = new THREE.Mesh(coreBeamGeo, coreMat);
      coreMesh.frustumCulled = false;

      const angle = (i / AURORA_BEAM_COUNT) * Math.PI * 2;
      const radius = 52 + (i % 2) * 30;
      const bx = Math.cos(angle) * radius;
      const bz = Math.sin(angle) * radius;
      mesh.position.set(bx, 0, bz);
      coreMesh.position.set(bx, 0, bz);

      this.auroraGroup.add(mesh);
      this.auroraGroup.add(coreMesh);

      this.auroraBeams.push({
        mesh,
        coreMesh,
        material: outerMat,
        coreMaterial: coreMat,
        angle,
        radius,
        phase: i * 0.72,
      });
    }

    for (let i = 0; i < MAX_SCHEDULED_FIREWORKS; i++) {
      this.scheduledFireworks.push({
        active: false,
        delayRemaining: 0,
        x: 0,
        y: 0,
        z: 0,
        count: 20,
      });
    }

    // 5. 3D 漂浮跳字 Sprite 池
    if (typeof document !== 'undefined') {
      for (let i = 0; i < POPUP_POOL_SIZE; i++) {
        const canvas = document.createElement('canvas');
        canvas.width = 384;
        canvas.height = 128;
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;
        const texture = new THREE.CanvasTexture(canvas);
        texture.minFilter = THREE.LinearFilter;
        texture.magFilter = THREE.LinearFilter;

        const material = new THREE.SpriteMaterial({
          map: texture,
          transparent: true,
          depthTest: false,
          depthWrite: false,
          toneMapped: false,
        });
        const sprite = new THREE.Sprite(material);
        sprite.visible = false;
        sprite.renderOrder = 999;
        sprite.frustumCulled = false;
        this.root.add(sprite);

        this.popups.push({
          active: false,
          sprite,
          material,
          canvas,
          ctx,
          texture,
          startX: 0,
          startY: 0,
          startZ: 0,
          vx: 0,
          vy: 3.6,
          life: 0,
          maxLife: 1.15,
          baseWidth: 5.5,
          baseHeight: 1.85,
          isCritical: false,
        });
      }
    }
  }

  public setParticlesQuality(quality: ParticlesQuality): void {
    this.particlesQuality = quality;
  }

  public getParticlesQuality(): ParticlesQuality {
    return this.particlesQuality;
  }

  private scaledCount(baseCount: number, minCount = 1): number {
    return Math.max(minCount, Math.round(baseCount * QUALITY_SCALE[this.particlesQuality]));
  }

  private createInstancedPool(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    capacity: number,
    name: string
  ): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(geometry, material, capacity);
    mesh.name = name;
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const initColor = new THREE.Color(0xffffff);
    for (let i = 0; i < capacity; i++) {
      mesh.setColorAt(i, initColor);
      mesh.setMatrixAt(i, this._matrix.identity());
    }
    if (mesh.instanceColor) {
      mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      mesh.instanceColor.needsUpdate = true;
    }
    this.root.add(mesh);
    return mesh;
  }

  private createParticleArray(size: number): PooledParticle[] {
    const list: PooledParticle[] = new Array(size);
    for (let i = 0; i < size; i++) {
      list[i] = {
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        rz: 0,
        vrx: 0,
        vry: 0,
        vrz: 0,
        ax: 1,
        ay: 1,
        az: 1,
        scaleStart: 1,
        scaleEnd: 0,
        life: 0,
        maxLife: 1,
        gravity: 9.8,
        drag: 0.98,
        bounce: 0,
        groundY: 0.1,
        r: 1,
        g: 1,
        b: 1,
        isArc: false,
        startX: 0,
        startY: 0,
        startZ: 0,
        targetX: 0,
        targetY: 0,
        targetZ: 0,
        arcHeight: 0,
      };
    }
    return list;
  }

  private acquireParticle(kind: ParticlePoolKind): PooledParticle {
    if (kind === 'sphere') {
      const idx = this.sphereCursor;
      this.sphereCursor = (this.sphereCursor + 1) % SPHERE_POOL_SIZE;
      return this.spheres[idx];
    }
    if (kind === 'shard') {
      const idx = this.shardCursor;
      this.shardCursor = (this.shardCursor + 1) % SHARD_POOL_SIZE;
      return this.shards[idx];
    }
    const idx = this.coinCursor;
    this.coinCursor = (this.coinCursor + 1) % COIN_POOL_SIZE;
    return this.coins[idx];
  }

  private spawnParticle(
    kind: ParticlePoolKind,
    opts: {
      x: number;
      y: number;
      z: number;
      vx: number;
      vy: number;
      vz: number;
      colorHex: number;
      scaleStart: number;
      scaleEnd?: number;
      maxLife: number;
      gravity?: number;
      drag?: number;
      bounce?: number;
      groundY?: number;
      ax?: number;
      ay?: number;
      az?: number;
      vrx?: number;
      vry?: number;
      vrz?: number;
    }
  ): void {
    const p = this.acquireParticle(kind);
    p.active = true;
    p.x = opts.x;
    p.y = opts.y;
    p.z = opts.z;
    p.vx = opts.vx;
    p.vy = opts.vy;
    p.vz = opts.vz;
    p.rx = Math.random() * Math.PI * 2;
    p.ry = Math.random() * Math.PI * 2;
    p.rz = Math.random() * Math.PI * 2;
    p.vrx = opts.vrx ?? (Math.random() - 0.5) * 8;
    p.vry = opts.vry ?? (Math.random() - 0.5) * 8;
    p.vrz = opts.vrz ?? (Math.random() - 0.5) * 8;
    p.ax = opts.ax ?? 1;
    p.ay = opts.ay ?? 1;
    p.az = opts.az ?? 1;
    p.scaleStart = opts.scaleStart;
    p.scaleEnd = opts.scaleEnd ?? 0;
    p.life = 0;
    p.maxLife = Math.max(0.05, opts.maxLife);
    p.gravity = opts.gravity ?? 12;
    p.drag = opts.drag ?? 0.97;
    p.bounce = opts.bounce ?? 0;
    p.groundY = opts.groundY ?? 0.15;
    p.isArc = false;
    p.startX = opts.x;
    p.startY = opts.y;
    p.startZ = opts.z;
    p.targetX = opts.x;
    p.targetY = opts.y;
    p.targetZ = opts.z;
    p.arcHeight = 0;

    this._color.setHex(opts.colorHex);
    p.r = this._color.r;
    p.g = this._color.g;
    p.b = this._color.b;
  }

  private spawnArcCoin(
    from: Vec3,
    to: Vec3,
    colorHex: number,
    maxLife: number,
    arcHeight: number,
    scaleStart: number
  ): void {
    const p = this.acquireParticle('coin');
    p.active = true;
    p.isArc = true;
    p.startX = from.x;
    p.startY = from.y;
    p.startZ = from.z;
    p.targetX = to.x;
    p.targetY = to.y;
    p.targetZ = to.z;
    p.arcHeight = arcHeight;
    p.x = from.x;
    p.y = from.y;
    p.z = from.z;
    p.vx = 0;
    p.vy = 0;
    p.vz = 0;
    p.rx = Math.random() * Math.PI * 2;
    p.ry = Math.random() * Math.PI * 2;
    p.rz = Math.random() * Math.PI * 2;
    p.vrx = 2.0;
    p.vry = 14 + Math.random() * 6;
    p.vrz = 2.0;
    p.ax = 1;
    p.ay = 1;
    p.az = 1;
    p.scaleStart = scaleStart;
    p.scaleEnd = scaleStart * 0.35;
    p.life = 0;
    p.maxLife = Math.max(0.25, maxLife);
    p.gravity = 0;
    p.drag = 1;
    p.bounce = 0;
    p.groundY = -999;

    this._color.setHex(colorHex);
    p.r = this._color.r;
    p.g = this._color.g;
    p.b = this._color.b;
  }

  // ============================================================================
  // 对外 VFX 触发接口
  // ============================================================================

  /**
   * 4 世界专属全局环境天气粒子（每帧在 activeWorld 下调用即可，内置画质与频率节流）
   */
  public emitWorldWeatherStep(worldId: WorldId, anchorPos: Vec3, dt: number): void {
    const safeDt = Math.min(0.05, Math.max(0, dt));
    if (safeDt <= 0) return;

    this.weatherAccumulator += safeDt;

    if (worldId === 'w4') {
      this.w4SkyFireworkTimer += safeDt;
      const interval = this.particlesQuality === 'low' ? 2.4 : this.particlesQuality === 'medium' ? 1.6 : 1.15;
      if (this.w4SkyFireworkTimer >= interval) {
        this.w4SkyFireworkTimer = 0;
        const fx = anchorPos.x + (Math.random() - 0.5) * 90;
        const fy = anchorPos.y + 28 + Math.random() * 14;
        const fz = anchorPos.z + (Math.random() - 0.5) * 90;
        this.emitSkyFireworkRing({ x: fx, y: fy, z: fz }, this.scaledCount(20, 8));
      }
    }

    const stepInterval =
      this.particlesQuality === 'low' ? 0.18 : this.particlesQuality === 'medium' ? 0.1 : 0.065;
    if (this.weatherAccumulator < stepInterval) return;
    this.weatherAccumulator = 0;

    if (worldId === 'w1') {
      // W1 北极：蓬松飘雪
      const count = this.particlesQuality === 'high' ? 2 : 1;
      for (let i = 0; i < count; i++) {
        this.spawnParticle('sphere', {
          x: anchorPos.x + (Math.random() - 0.5) * 74,
          y: anchorPos.y + 20 + Math.random() * 8,
          z: anchorPos.z + (Math.random() - 0.5) * 74,
          vx: (Math.random() - 0.5) * 2.2 + 0.8,
          vy: -3.2 - Math.random() * 1.8,
          vz: (Math.random() - 0.5) * 2.2,
          colorHex: i === 0 ? 0xffffff : 0xdbeafe,
          scaleStart: 0.34 + Math.random() * 0.22,
          scaleEnd: 0.08,
          maxLife: 3.4,
          gravity: 0.4,
          drag: 0.99,
        });
      }
      return;
    }

    if (worldId === 'w2') {
      // W2 海岛：阳光金色光斑 + 晶莹海风蓝水花
      const isSpray = Math.random() < 0.35;
      this.spawnParticle('sphere', {
        x: anchorPos.x + (Math.random() - 0.5) * 72,
        y: isSpray ? anchorPos.y + 0.5 : anchorPos.y + 4 + Math.random() * 14,
        z: anchorPos.z + (Math.random() - 0.5) * 72,
        vx: (Math.random() - 0.5) * 2.6,
        vy: isSpray ? 3.4 + Math.random() * 2.5 : (Math.random() - 0.5) * 0.8,
        vz: (Math.random() - 0.5) * 2.6,
        colorHex: isSpray ? 0x38bdf8 : Math.random() > 0.4 ? 0xfef08a : 0xfde047,
        scaleStart: isSpray ? 0.42 : 0.32,
        scaleEnd: 0.04,
        maxLife: isSpray ? 1.1 : 2.2,
        gravity: isSpray ? 7.5 : -0.35,
      });
      return;
    }

    if (worldId === 'w3') {
      // W3 赛博宇宙：失重悬浮霓虹星尘
      const palette = [0x22d3ee, 0xc084fc, 0xf472b6];
      this.spawnParticle(Math.random() > 0.45 ? 'shard' : 'sphere', {
        x: anchorPos.x + (Math.random() - 0.5) * 76,
        y: anchorPos.y + 1.5 + Math.random() * 18,
        z: anchorPos.z + (Math.random() - 0.5) * 76,
        vx: (Math.random() - 0.5) * 2.8,
        vy: 0.9 + Math.random() * 1.6,
        vz: (Math.random() - 0.5) * 2.8,
        colorHex: palette[(Math.random() * palette.length) | 0],
        scaleStart: 0.36 + Math.random() * 0.22,
        scaleEnd: 0.03,
        maxLife: 2.3,
        gravity: -0.45,
        drag: 0.98,
      });
      return;
    }

    if (worldId === 'w4') {
      // W4 跨年烟花城：飘升金灯火点与元宝星辉
      this.spawnParticle(Math.random() > 0.5 ? 'shard' : 'sphere', {
        x: anchorPos.x + (Math.random() - 0.5) * 76,
        y: anchorPos.y + 1.2 + Math.random() * 8,
        z: anchorPos.z + (Math.random() - 0.5) * 76,
        vx: (Math.random() - 0.5) * 1.8,
        vy: 2.4 + Math.random() * 2.4,
        vz: (Math.random() - 0.5) * 1.8,
        colorHex: Math.random() > 0.35 ? 0xfacc15 : 0xf43f5e,
        scaleStart: 0.4,
        scaleEnd: 0.04,
        maxLife: 2.0,
        gravity: -0.6,
      });
      return;
    }

    // 中央狂欢广场：柔和白雪 + 暖橙节庆光点
    const warm = Math.random() < 0.4;
    this.spawnParticle('sphere', {
      x: anchorPos.x + (Math.random() - 0.5) * 68,
      y: warm ? anchorPos.y + 1 + Math.random() * 5 : anchorPos.y + 20 + Math.random() * 6,
      z: anchorPos.z + (Math.random() - 0.5) * 68,
      vx: (Math.random() - 0.5) * 1.6,
      vy: warm ? 2.1 + Math.random() * 1.8 : -2.6 - Math.random() * 1.2,
      vz: (Math.random() - 0.5) * 1.6,
      colorHex: warm ? 0xfbbf24 : 0xe0f2fe,
      scaleStart: 0.34,
      scaleEnd: 0.05,
      maxLife: 2.4,
      gravity: warm ? -0.4 : 0.35,
    });
  }

  private emitSkyFireworkRing(center: Vec3, count: number): void {
    const mainColor = NEW_YEAR_HEX[(Math.random() * NEW_YEAR_HEX.length) | 0];
    const subColor = NEW_YEAR_HEX[(Math.random() * NEW_YEAR_HEX.length) | 0];

    for (let i = 0; i < count; i++) {
      const theta = (i / count) * Math.PI * 2 + Math.random() * 0.25;
      const phi = (Math.random() - 0.5) * Math.PI * 0.75;
      const speed = 10 + Math.random() * 9;
      this.spawnParticle(i % 2 === 0 ? 'sphere' : 'shard', {
        x: center.x,
        y: center.y,
        z: center.z,
        vx: Math.cos(theta) * Math.cos(phi) * speed,
        vy: Math.sin(phi) * speed + 2.5,
        vz: Math.sin(theta) * Math.cos(phi) * speed,
        colorHex: i % 3 === 0 ? 0xffffff : i % 2 === 0 ? mainColor : subColor,
        scaleStart: 0.65,
        scaleEnd: 0.04,
        maxLife: 1.05 + Math.random() * 0.45,
        gravity: 7.5,
        drag: 0.94,
      });
    }
  }

  /**
   * W4 烟花炮台冲天弹射爆发特效
   */
  public emitFireworkLauncherBurst(pos: Vec3): void {
    const jetCount = this.scaledCount(28, 10);
    for (let i = 0; i < jetCount; i++) {
      const angle = (i / jetCount) * Math.PI * 2;
      const horiz = 3 + Math.random() * 8;
      this.spawnParticle(i % 2 === 0 ? 'shard' : 'sphere', {
        x: pos.x + Math.cos(angle) * 0.8,
        y: pos.y + 0.8,
        z: pos.z + Math.sin(angle) * 0.8,
        vx: Math.cos(angle) * horiz,
        vy: 14 + Math.random() * 14,
        vz: Math.sin(angle) * horiz,
        colorHex: NEW_YEAR_HEX[i % NEW_YEAR_HEX.length],
        scaleStart: 0.85,
        scaleEnd: 0.06,
        maxLife: 1.05 + Math.random() * 0.35,
        gravity: 13,
        ax: 1.4,
        ay: 0.5,
        az: 1.4,
      });
    }
    this.emitSkyFireworkRing({ x: pos.x, y: pos.y + 12, z: pos.z }, this.scaledCount(24, 10));
  }

  /**
   * 雪球滚动拖尾（W1 雪花 / W2 沙花水珠 / W3 霓虹星尘 / W4 金元宝火花 / Pass D & D3 彩虹尾迹）
   */
  public emitRollTrail(
    pos: Vec3,
    radius: number,
    worldId: WorldId,
    hasRainbowTrail: boolean,
    speedRatio = 1
  ): void {
    if (this.trailCooldown > 0) return;
    const clampedSpeed = Math.max(0.3, Math.min(2.5, speedRatio));
    const qMult = this.particlesQuality === 'low' ? 1.8 : this.particlesQuality === 'medium' ? 1.25 : 1;
    this.trailCooldown = (hasRainbowTrail ? 0.026 : 0.042) * qMult;

    const spread = Math.max(0.45, radius * 0.65);
    const count = this.particlesQuality === 'low' ? 1 : hasRainbowTrail ? 3 : 2;

    if (hasRainbowTrail) {
      this.rainbowHue = (this.rainbowHue + 0.09) % 1;
      this._color.setHSL(this.rainbowHue, 0.95, 0.58);
      const rainbowHex = this._color.getHex();
      for (let i = 0; i < count; i++) {
        this.spawnParticle('sphere', {
          x: pos.x + (Math.random() - 0.5) * spread,
          y: Math.max(0.25, pos.y - radius * 0.45 + Math.random() * radius * 0.5),
          z: pos.z + (Math.random() - 0.5) * spread,
          vx: (Math.random() - 0.5) * 2.4,
          vy: 1.5 + Math.random() * 2.2 * clampedSpeed,
          vz: (Math.random() - 0.5) * 2.4,
          colorHex: i === 0 ? rainbowHex : RAINBOW_HEX[(Math.random() * RAINBOW_HEX.length) | 0],
          scaleStart: Math.min(1.18, 0.34 + radius * 0.08),
          scaleEnd: 0.02,
          maxLife: 0.55 + Math.random() * 0.25,
          gravity: 2.5,
          drag: 0.94,
        });
      }
      return;
    }

    if (worldId === 'w2') {
      for (let i = 0; i < count; i++) {
        const isWater = i % 2 === 0;
        this.spawnParticle('sphere', {
          x: pos.x + (Math.random() - 0.5) * spread,
          y: Math.max(0.18, pos.y - radius * 0.65),
          z: pos.z + (Math.random() - 0.5) * spread,
          vx: (Math.random() - 0.5) * 3.2 * clampedSpeed,
          vy: (2.2 + Math.random() * 2.5) * clampedSpeed,
          vz: (Math.random() - 0.5) * 3.2 * clampedSpeed,
          colorHex: isWater ? 0x38bdf8 : 0xfde047,
          scaleStart: Math.min(0.95, 0.26 + radius * 0.06),
          scaleEnd: 0.04,
          maxLife: 0.45 + Math.random() * 0.2,
          gravity: 14,
          bounce: 0.25,
        });
      }
      return;
    }

    if (worldId === 'w3') {
      for (let i = 0; i < count; i++) {
        const isCyan = i % 2 === 0;
        this.spawnParticle(isCyan ? 'shard' : 'sphere', {
          x: pos.x + (Math.random() - 0.5) * spread,
          y: Math.max(0.2, pos.y - radius * 0.5 + Math.random() * radius * 0.4),
          z: pos.z + (Math.random() - 0.5) * spread,
          vx: (Math.random() - 0.5) * 2.2,
          vy: 1.0 + Math.random() * 1.8,
          vz: (Math.random() - 0.5) * 2.2,
          colorHex: isCyan ? 0x22d3ee : 0xd946ef,
          scaleStart: Math.min(0.85, 0.25 + radius * 0.055),
          scaleEnd: 0.02,
          maxLife: 0.5 + Math.random() * 0.25,
          gravity: -0.6,
          drag: 0.95,
        });
      }
      return;
    }

    if (worldId === 'w4') {
      for (let i = 0; i < count; i++) {
        const isGold = i % 2 === 0;
        this.spawnParticle(isGold ? 'shard' : 'sphere', {
          x: pos.x + (Math.random() - 0.5) * spread,
          y: Math.max(0.2, pos.y - radius * 0.55 + Math.random() * radius * 0.35),
          z: pos.z + (Math.random() - 0.5) * spread,
          vx: (Math.random() - 0.5) * 3.0 * clampedSpeed,
          vy: (2.0 + Math.random() * 2.4) * clampedSpeed,
          vz: (Math.random() - 0.5) * 3.0 * clampedSpeed,
          colorHex: isGold ? 0xfacc15 : 0xf43f5e,
          scaleStart: Math.min(0.98, 0.28 + radius * 0.065),
          scaleEnd: 0.03,
          maxLife: 0.52 + Math.random() * 0.24,
          gravity: 8.5,
          drag: 0.95,
        });
      }
      return;
    }

    // W1 & Plaza：蓬松雪花碎粒
    for (let i = 0; i < count; i++) {
      this.spawnParticle('sphere', {
        x: pos.x + (Math.random() - 0.5) * spread,
        y: Math.max(0.18, pos.y - radius * 0.65),
        z: pos.z + (Math.random() - 0.5) * spread,
        vx: (Math.random() - 0.5) * 2.8 * clampedSpeed,
        vy: (1.8 + Math.random() * 2.2) * clampedSpeed,
        vz: (Math.random() - 0.5) * 2.8 * clampedSpeed,
        colorHex: i === 0 ? 0xffffff : 0xbbeeff,
        scaleStart: Math.min(0.9, 0.25 + radius * 0.06),
        scaleEnd: 0.02,
        maxLife: 0.45 + Math.random() * 0.22,
        gravity: 9.5,
      });
    }
  }

  /**
   * 粘宠“啵唧”爆星特效
   */
  public emitPetStickBurst(pos: Vec3, colorHex = '#ffe066', isRare = false): void {
    this._color.set(colorHex);
    const tintHex = this._color.getHex();
    const count = this.scaledCount(isRare ? 18 : 11, 4);

    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.35;
      const speed = (isRare ? 7.5 : 5.2) + Math.random() * 3.5;
      const isShard = i % 2 === 0;
      this.spawnParticle(isShard ? 'shard' : 'sphere', {
        x: pos.x,
        y: pos.y + 0.4,
        z: pos.z,
        vx: Math.cos(angle) * speed,
        vy: 3.8 + Math.random() * 4.5,
        vz: Math.sin(angle) * speed,
        colorHex: isRare && i % 3 === 0 ? 0xffd700 : i % 3 === 1 ? 0xffffff : tintHex,
        scaleStart: isRare ? 0.65 : 0.48,
        scaleEnd: 0.03,
        maxLife: 0.55 + Math.random() * 0.25,
        gravity: 11,
        ax: isShard ? 1.35 : 1,
        ay: isShard ? 0.45 : 1,
        az: isShard ? 1.35 : 1,
      });
    }
  }

  /**
   * 连粘 Combo 彩色跳字（例如 `3x COMBO!`、`5x COMBO!`、`10x MEGA!`）
   */
  public emitComboPopup(comboCount: number, worldPos: Vec3): void {
    if (comboCount < 2) return;
    const isMilestone = comboCount >= 5;
    const color =
      comboCount >= 10
        ? '#f43f5e'
        : comboCount >= 5
          ? '#facc15'
          : comboCount >= 3
            ? '#38bdf8'
            : '#4ade80';
    const label =
      comboCount >= 10
        ? `🔥 ${comboCount}x MEGA COMBO!`
        : comboCount >= 5
          ? `⚡ ${comboCount}x COMBO!`
          : `${comboCount}x COMBO!`;
    this.showPopup(label, { x: worldPos.x, y: worldPos.y + 1.8, z: worldPos.z }, color, isMilestone, isMilestone ? 1.35 : 1.08);
  }

  /**
   * 撞碎冰墙 / 水晶分界拱门碎裂爆散（默认复用同一核心实现，支持 80ms Hitstop 大场面碎晶）
   */
  public emitCrystalShatter(pos: Vec3, size?: Vec3, colorHex = '#38bdf8'): void {
    this._color.set(colorHex);
    const baseHex = this._color.getHex();
    const spanX = size ? Math.min(20, size.x * 0.42) : 7;
    const spanY = size ? Math.min(10, size.y * 0.7) : 5;

    const shardCount = this.scaledCount(48, 16);
    for (let i = 0; i < shardCount; i++) {
      const spreadX = (Math.random() - 0.5) * spanX;
      const spreadY = Math.random() * spanY;
      this.spawnParticle('shard', {
        x: pos.x + spreadX,
        y: Math.max(0.6, pos.y - spanY * 0.25 + spreadY),
        z: pos.z + (Math.random() - 0.5) * 3.5,
        vx: (Math.random() - 0.5) * 22,
        vy: 5 + Math.random() * 13,
        vz: (Math.random() - 0.5) * 22,
        colorHex:
          i % 4 === 0
            ? 0xffffff
            : i % 4 === 1
              ? baseHex
              : i % 4 === 2
                ? 0x67e8f9
                : 0xfde047,
        scaleStart: 0.85 + Math.random() * 0.95,
        scaleEnd: 0.08,
        maxLife: 0.95 + Math.random() * 0.5,
        gravity: 22,
        bounce: 0.45,
        ax: 0.75 + Math.random() * 0.85,
        ay: 1.35 + Math.random() * 0.8,
        az: 0.6 + Math.random() * 0.5,
      });
    }

    const mistCount = this.scaledCount(20, 6);
    for (let i = 0; i < mistCount; i++) {
      this.spawnParticle('sphere', {
        x: pos.x + (Math.random() - 0.5) * spanX,
        y: pos.y + Math.random() * 2.5,
        z: pos.z + (Math.random() - 0.5) * 3,
        vx: (Math.random() - 0.5) * 10,
        vy: 2 + Math.random() * 5,
        vz: (Math.random() - 0.5) * 10,
        colorHex: i % 3 === 0 ? 0xfef08a : 0xe0f2fe,
        scaleStart: 1.3,
        scaleEnd: 0.05,
        maxLife: 0.65 + Math.random() * 0.3,
        gravity: 2.2,
      });
    }
  }

  /**
   * 兼容旧调用：撞碎冰墙碎冰飞溅
   */
  public emitIceWallShatter(pos: Vec3, size?: Vec3, colorHex = '#7dd3fc'): void {
    this.emitCrystalShatter(pos, size, colorHex);
  }

  /**
   * Sticky Fever 8 秒暴走激活爆发特效
   */
  public emitFeverBurst(pos: Vec3, radius = 1.6): void {
    const burstCount = this.scaledCount(36, 12);
    for (let i = 0; i < burstCount; i++) {
      const angle = (i / burstCount) * Math.PI * 2;
      const speed = 7 + Math.random() * 9;
      this.spawnParticle(i % 2 === 0 ? 'shard' : 'sphere', {
        x: pos.x + Math.cos(angle) * radius * 0.6,
        y: pos.y + 0.5,
        z: pos.z + Math.sin(angle) * radius * 0.6,
        vx: Math.cos(angle) * speed,
        vy: 6 + Math.random() * 8,
        vz: Math.sin(angle) * speed,
        colorHex: i % 3 === 0 ? 0xfacc15 : i % 3 === 1 ? 0xf43f5e : 0xfb923c,
        scaleStart: 0.82,
        scaleEnd: 0.04,
        maxLife: 0.78 + Math.random() * 0.3,
        gravity: 10,
        ax: i % 2 === 0 ? 1.5 : 1,
        ay: i % 2 === 0 ? 0.5 : 1,
        az: i % 2 === 0 ? 1.5 : 1,
      });
    }
    this.showPopup('🔥 STICKY FEVER!!', { x: pos.x, y: pos.y + 2.2, z: pos.z }, '#fb7185', true, 1.45);
  }

  /**
   * Sticky Fever 期间持续暴走粒子喷泉（每帧调用，内部自带节流）
   */
  public emitFeverTrailStep(pos: Vec3, radius: number, _dt?: number): void {
    if (this.feverFountainCooldown > 0) return;
    const qMult = this.particlesQuality === 'low' ? 2.0 : this.particlesQuality === 'medium' ? 1.35 : 1;
    this.feverFountainCooldown = 0.045 * qMult;

    const count = this.particlesQuality === 'low' ? 1 : 3;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const horiz = 1.8 + Math.random() * 4.2;
      this.spawnParticle(i % 2 === 0 ? 'shard' : 'sphere', {
        x: pos.x + (Math.random() - 0.5) * radius * 0.9,
        y: pos.y + radius * 0.3,
        z: pos.z + (Math.random() - 0.5) * radius * 0.9,
        vx: Math.cos(angle) * horiz,
        vy: 5.5 + Math.random() * 4.5,
        vz: Math.sin(angle) * horiz,
        colorHex: i === 0 ? 0xfacc15 : i === 1 ? 0xf43f5e : 0x38bdf8,
        scaleStart: Math.min(0.95, 0.38 + radius * 0.07),
        scaleEnd: 0.03,
        maxLife: 0.58 + Math.random() * 0.22,
        gravity: 11,
      });
    }
  }

  /**
   * 基地皮纳塔彩虹烟花大爆炸
   */
  public emitPinataExplosion(pos: Vec3, petCount = 6, hasMega = false): void {
    const rawCount = Math.min(72, 28 + petCount * 3 + (hasMega ? 16 : 0));
    const burstCount = this.scaledCount(rawCount, 14);

    for (let i = 0; i < burstCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.58;
      const speed = (hasMega ? 15 : 11) + Math.random() * 9;
      const colorHex = PINATA_HEX[i % PINATA_HEX.length];
      const isConfetti = i % 2 === 0;

      this.spawnParticle(isConfetti ? 'shard' : 'sphere', {
        x: pos.x,
        y: pos.y + 1.2,
        z: pos.z,
        vx: Math.cos(theta) * Math.sin(phi) * speed,
        vy: Math.cos(phi) * speed + 4.5,
        vz: Math.sin(theta) * Math.sin(phi) * speed,
        colorHex,
        scaleStart: isConfetti ? 0.85 : 0.72,
        scaleEnd: 0.04,
        maxLife: 0.95 + Math.random() * 0.55,
        gravity: isConfetti ? 9.5 : 13,
        drag: isConfetti ? 0.94 : 0.97,
        bounce: isConfetti ? 0.2 : 0.35,
        ax: isConfetti ? 1.5 : 1,
        ay: isConfetti ? 0.22 : 1,
        az: isConfetti ? 0.95 : 1,
      });
    }

    this.emitCoinFountain(pos, Math.min(26, 10 + petCount), hasMega ? 1.35 : 1.0);
  }

  /**
   * 金币喷泉雨（弹跳旋转的 3D 金币）
   */
  public emitCoinFountain(pos: Vec3, count = 16, intensity = 1): void {
    const clamped = this.scaledCount(Math.min(45, Math.max(3, count)), 3);
    for (let i = 0; i < clamped; i++) {
      const angle = Math.random() * Math.PI * 2;
      const horiz = (2.5 + Math.random() * 6.5) * intensity;
      this.spawnParticle('coin', {
        x: pos.x + (Math.random() - 0.5) * 1.2,
        y: pos.y + 1.0,
        z: pos.z + (Math.random() - 0.5) * 1.2,
        vx: Math.cos(angle) * horiz,
        vy: (8.5 + Math.random() * 6.5) * intensity,
        vz: Math.sin(angle) * horiz,
        colorHex: i % 4 === 0 ? 0xfff08a : 0xffd700,
        scaleStart: 0.75 + Math.random() * 0.25,
        scaleEnd: 0.1,
        maxLife: 1.15 + Math.random() * 0.45,
        gravity: 24,
        bounce: 0.52,
        groundY: 0.35,
        vrx: 1.5,
        vry: 12 + Math.random() * 8,
        vrz: 1.5,
      });
    }
  }

  /**
   * Jackpot 喷金雨（Fever 炸盘 / 高额暴击专属：大流量喷金 + 金辉星光）
   */
  public emitGoldCoinFountain(pos: Vec3, count = 30, intensity = 1.45): void {
    this.emitCoinFountain(pos, count, intensity);
    const sparkleCount = this.scaledCount(24, 8);
    for (let i = 0; i < sparkleCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const horiz = (3.0 + Math.random() * 7.5) * intensity;
      this.spawnParticle(i % 2 === 0 ? 'shard' : 'sphere', {
        x: pos.x + (Math.random() - 0.5) * 1.6,
        y: pos.y + 1.2,
        z: pos.z + (Math.random() - 0.5) * 1.6,
        vx: Math.cos(angle) * horiz,
        vy: (9.0 + Math.random() * 7.0) * intensity,
        vz: Math.sin(angle) * horiz,
        colorHex: i % 3 === 0 ? 0xffffff : i % 3 === 1 ? 0xfacc15 : 0xfde047,
        scaleStart: 0.72,
        scaleEnd: 0.04,
        maxLife: 0.95 + Math.random() * 0.35,
        gravity: 16,
      });
    }
  }

  /**
   * 天空黄金巨像降临星光爆发
   */
  public emitSkyColossusArrival(pos: Vec3, prestigeTier = 4, heightMeters = 45): void {
    const ringCount = this.scaledCount(52, 18);
    const spread = Math.max(8, heightMeters * 0.35);
    for (let i = 0; i < ringCount; i++) {
      const angle = (i / ringCount) * Math.PI * 2;
      const speed = 10 + Math.random() * 14;
      const colorHex =
        prestigeTier >= 4
          ? i % 3 === 0
            ? 0xfacc15
            : i % 3 === 1
              ? 0x22d3ee
              : 0xf472b6
          : i % 2 === 0
            ? 0xfde047
            : 0xfbbf24;
      this.spawnParticle(i % 2 === 0 ? 'shard' : 'sphere', {
        x: pos.x + Math.cos(angle) * (spread * 0.25),
        y: pos.y + heightMeters * 0.45,
        z: pos.z + Math.sin(angle) * (spread * 0.25),
        vx: Math.cos(angle) * speed,
        vy: (Math.random() - 0.3) * 10,
        vz: Math.sin(angle) * speed,
        colorHex,
        scaleStart: 1.45,
        scaleEnd: 0.08,
        maxLife: 1.5 + Math.random() * 0.5,
        gravity: 4.5,
        drag: 0.95,
      });
    }
    this.emitCoinFountain({ x: pos.x, y: pos.y + 4, z: pos.z }, 28, 1.5);
  }

  /**
   * 全服派对感谢红心粒子（点击【🙏 发 ty!! 领谢礼】时飞出粉金爱意光效）
   */
  public emitServerThanksHearts(pos: Vec3, count = 16): void {
    const scaled = this.scaledCount(count, 6);
    for (let i = 0; i < scaled; i++) {
      const angle = (i / scaled) * Math.PI * 2;
      const horiz = 1.6 + Math.random() * 3.4;
      this.spawnParticle(i % 3 === 0 ? 'shard' : 'sphere', {
        x: pos.x + Math.cos(angle) * 0.5,
        y: pos.y + 1.4,
        z: pos.z + Math.sin(angle) * 0.5,
        vx: Math.cos(angle) * horiz,
        vy: 5.5 + Math.random() * 4.5,
        vz: Math.sin(angle) * horiz,
        colorHex: i % 4 === 0 ? 0xfde047 : i % 2 === 0 ? 0xf43f5e : 0xfb7185,
        scaleStart: 0.65,
        scaleEnd: 0.04,
        maxLife: 1.0 + Math.random() * 0.35,
        gravity: 2.8,
        drag: 0.96,
      });
    }
  }

  /**
   * 偷货雪熊红丝带封箱光效
   */
  public emitBearSealBox(pos: Vec3, isFinalSeal = true): void {
    const count = this.scaledCount(isFinalSeal ? 32 : 10, 4);
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const speed = isFinalSeal ? 6 + Math.random() * 7 : 3 + Math.random() * 3;
      const isGold = i % 3 === 0;
      this.spawnParticle('shard', {
        x: pos.x + Math.cos(angle) * 0.6,
        y: pos.y + 1.2 + Math.random() * 1.2,
        z: pos.z + Math.sin(angle) * 0.6,
        vx: Math.cos(angle) * speed,
        vy: isFinalSeal ? 6 + Math.random() * 6 : 3 + Math.random() * 3,
        vz: Math.sin(angle) * speed,
        colorHex: isGold ? 0xfbbf24 : 0xef4444,
        scaleStart: isFinalSeal ? 0.9 : 0.55,
        scaleEnd: 0.05,
        maxLife: isFinalSeal ? 0.95 : 0.45,
        gravity: 11,
        ax: 1.8,
        ay: 0.28,
        az: 0.75,
      });
    }

    if (isFinalSeal) {
      this.emitCoinFountain(pos, 18, 1.15);
    }
  }

  /**
   * 开关极光 / 祈愿星 / 黄金雨冲天光柱
   */
  public setAuroraSkyActive(
    active: boolean,
    worldCenter?: Vec3,
    mode: SkyBeamMode = 'aurora'
  ): void {
    this.auroraActive = active;
    this.auroraMode = mode;
    this.auroraGroup.visible = active;
    if (worldCenter) {
      this.auroraGroup.position.set(worldCenter.x, worldCenter.y, worldCenter.z);
    }
    for (let i = 0; i < this.auroraBeams.length; i++) {
      const beam = this.auroraBeams[i];
      if (mode === 'wish') {
        beam.material.color.setHex(i % 2 === 0 ? 0xfde047 : 0xf472b6);
        beam.coreMaterial.color.setHex(0xfffbeb);
      } else if (mode === 'gold') {
        beam.material.color.setHex(i % 2 === 0 ? 0xfacc15 : 0xfb923c);
        beam.coreMaterial.color.setHex(0xfef08a);
      } else {
        beam.material.color.setHex(i % 3 === 0 ? 0x22d3ee : i % 3 === 1 ? 0x34d399 : 0xc084fc);
        beam.coreMaterial.color.setHex(0xe0f2fe);
      }
    }
  }

  /**
   * 全服活动每帧环境粒子步进（黄金雨 / 极光天幕飘星 / 祈愿流星 / W2 潮汐水花）
   */
  public emitServerEventStep(eventId: ServerEventId, anchorPos: Vec3, dt: number): void {
    this.serverRainAccumulator += dt;
    const qualityMult = this.particlesQuality === 'low' ? 1.9 : this.particlesQuality === 'medium' ? 1.3 : 1;

    if (eventId === 'gold_rain') {
      if (this.serverRainAccumulator < 0.055 * qualityMult) return;
      this.serverRainAccumulator = 0;
      const dropCount = this.particlesQuality === 'low' ? 1 : 2;
      for (let i = 0; i < dropCount; i++) {
        this.spawnParticle('coin', {
          x: anchorPos.x + (Math.random() - 0.5) * 52,
          y: anchorPos.y + 28 + Math.random() * 10,
          z: anchorPos.z + (Math.random() - 0.5) * 52,
          vx: (Math.random() - 0.5) * 1.5,
          vy: -15 - Math.random() * 6,
          vz: (Math.random() - 0.5) * 1.5,
          colorHex: i === 0 ? 0xffd700 : 0xfff08a,
          scaleStart: 0.85,
          scaleEnd: 0.25,
          maxLife: 2.0,
          gravity: 8,
          bounce: 0.5,
          groundY: 0.35,
          vry: 11,
        });
      }
      if (Math.random() < 0.45) {
        this.spawnParticle('sphere', {
          x: anchorPos.x + (Math.random() - 0.5) * 48,
          y: anchorPos.y + 1 + Math.random() * 6,
          z: anchorPos.z + (Math.random() - 0.5) * 48,
          vx: (Math.random() - 0.5) * 2,
          vy: 4 + Math.random() * 4,
          vz: (Math.random() - 0.5) * 2,
          colorHex: 0xfef08a,
          scaleStart: 0.55,
          scaleEnd: 0.04,
          maxLife: 1.2,
          gravity: -1.5,
        });
      }
      return;
    }

    if (eventId === 'aurora_party') {
      if (this.serverRainAccumulator < 0.07 * qualityMult) return;
      this.serverRainAccumulator = 0;
      const palette = [0x22d3ee, 0x34d399, 0xc084fc, 0xf472b6];
      this.spawnParticle('sphere', {
        x: anchorPos.x + (Math.random() - 0.5) * 52,
        y: anchorPos.y + 0.5 + Math.random() * 5,
        z: anchorPos.z + (Math.random() - 0.5) * 52,
        vx: (Math.random() - 0.5) * 2.0,
        vy: 4.5 + Math.random() * 4.5,
        vz: (Math.random() - 0.5) * 2.0,
        colorHex: palette[(Math.random() * palette.length) | 0],
        scaleStart: 0.72,
        scaleEnd: 0.05,
        maxLife: 1.9,
        gravity: -2.0,
      });
      return;
    }

    if (eventId === 'wish_star') {
      if (this.serverRainAccumulator < 0.065 * qualityMult) return;
      this.serverRainAccumulator = 0;
      this.spawnParticle('shard', {
        x: anchorPos.x + (Math.random() - 0.5) * 50,
        y: anchorPos.y + 30 + Math.random() * 8,
        z: anchorPos.z + (Math.random() - 0.5) * 50,
        vx: -9 + (Math.random() - 0.5) * 4,
        vy: -19 - Math.random() * 6,
        vz: -4 + (Math.random() - 0.5) * 4,
        colorHex: Math.random() > 0.35 ? 0xfef08a : 0xf472b6,
        scaleStart: 0.95,
        scaleEnd: 0.05,
        maxLife: 1.55,
        gravity: 4,
        ax: 2.0,
        ay: 0.42,
        az: 0.42,
      });
      return;
    }

    if (eventId === 'w2_tide') {
      if (this.serverRainAccumulator < 0.09 * qualityMult) return;
      this.serverRainAccumulator = 0;
      this.spawnParticle('sphere', {
        x: anchorPos.x + (Math.random() - 0.5) * 42,
        y: anchorPos.y + 0.5,
        z: anchorPos.z + (Math.random() - 0.5) * 42,
        vx: (Math.random() - 0.5) * 4,
        vy: 3 + Math.random() * 4,
        vz: (Math.random() - 0.5) * 4,
        colorHex: Math.random() > 0.35 ? 0x38bdf8 : 0xffffff,
        scaleStart: 0.72,
        scaleEnd: 0.05,
        maxLife: 0.8,
        gravity: 12,
      });
    }
  }

  /**
   * 圣诞树升级 / 无损转生圣光粒子
   */
  public emitUpgradeSparkle(pos: Vec3, isRebirth = false): void {
    const count = this.scaledCount(isRebirth ? 48 : 20, 8);
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const r = isRebirth ? 2 + Math.random() * 4 : 1 + Math.random() * 2;
      this.spawnParticle(i % 2 === 0 ? 'shard' : 'sphere', {
        x: pos.x + Math.cos(angle) * r,
        y: pos.y + 0.6 + Math.random() * 2,
        z: pos.z + Math.sin(angle) * r,
        vx: Math.cos(angle) * (isRebirth ? 5 : 2.5),
        vy: (isRebirth ? 9 : 5) + Math.random() * 6,
        vz: Math.sin(angle) * (isRebirth ? 5 : 2.5),
        colorHex: isRebirth
          ? i % 3 === 0
            ? 0xfef08a
            : i % 3 === 1
              ? 0x38bdf8
              : 0xf472b6
          : i % 2 === 0
            ? 0xfde047
            : 0xffffff,
        scaleStart: isRebirth ? 0.95 : 0.6,
        scaleEnd: 0.04,
        maxLife: isRebirth ? 1.45 : 0.95,
        gravity: 2.5,
      });
    }
  }

  /**
   * 弧线金币流（从炸盘/领奖位置沿抛物线飞向底座或雪橇）
   */
  public emitCoinArcToTarget(from: Vec3, to: Vec3, count = 12): void {
    const scaled = this.scaledCount(Math.min(32, Math.max(4, count)), 4);
    for (let i = 0; i < scaled; i++) {
      const jitterX = (Math.random() - 0.5) * 1.8;
      const jitterZ = (Math.random() - 0.5) * 1.8;
      const startPos: Vec3 = {
        x: from.x + jitterX,
        y: from.y + 0.8 + Math.random() * 0.8,
        z: from.z + jitterZ,
      };
      const endPos: Vec3 = {
        x: to.x + (Math.random() - 0.5) * 0.9,
        y: to.y + 1.0,
        z: to.z + (Math.random() - 0.5) * 0.9,
      };
      this.spawnArcCoin(
        startPos,
        endPos,
        i % 3 === 0 ? 0xfff08a : 0xffd700,
        0.48 + (i / scaled) * 0.3 + Math.random() * 0.12,
        4.5 + Math.random() * 4.0,
        0.78 + Math.random() * 0.22
      );
    }
  }

  /**
   * 新图鉴 / 史诗以上神宠高光发现爆发光效
   */
  public emitDiscoveryBurst(pos: Vec3, colorHex = '#facc15'): void {
    this._color.set(colorHex);
    const tintHex = this._color.getHex();
    const count = this.scaledCount(34, 12);

    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const speed = 5.5 + Math.random() * 7.5;
      const isShard = i % 2 === 0;
      this.spawnParticle(isShard ? 'shard' : 'sphere', {
        x: pos.x + Math.cos(angle) * 0.7,
        y: pos.y + 1.1,
        z: pos.z + Math.sin(angle) * 0.7,
        vx: Math.cos(angle) * speed,
        vy: 6.5 + Math.random() * 6.5,
        vz: Math.sin(angle) * speed,
        colorHex: i % 4 === 0 ? 0xffffff : i % 3 === 0 ? 0xfde047 : tintHex,
        scaleStart: isShard ? 0.88 : 0.72,
        scaleEnd: 0.04,
        maxLife: 0.95 + Math.random() * 0.35,
        gravity: 7.5,
        drag: 0.95,
        ax: isShard ? 1.45 : 1,
        ay: isShard ? 0.55 : 1,
        az: isShard ? 1.45 : 1,
      });
    }
  }

  /**
   * 漫天高饱和五彩纸屑大喷发（彩蛋 / 庆典专属）
   */
  public emitConfettiExplosion(pos: Vec3, intensity = 1.0): void {
    const count = this.scaledCount(Math.round(38 * Math.max(0.5, intensity)), 12);
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const horiz = (4.0 + Math.random() * 9.0) * intensity;
      this.spawnParticle('shard', {
        x: pos.x + (Math.random() - 0.5) * 1.4,
        y: pos.y + 1.2 + Math.random() * 1.2,
        z: pos.z + (Math.random() - 0.5) * 1.4,
        vx: Math.cos(theta) * horiz,
        vy: (8.0 + Math.random() * 8.0) * intensity,
        vz: Math.sin(theta) * horiz,
        colorHex: PINATA_HEX[i % PINATA_HEX.length],
        scaleStart: 0.78 + Math.random() * 0.3,
        scaleEnd: 0.14,
        maxLife: 1.35 + Math.random() * 0.55,
        gravity: 6.5,
        drag: 0.93,
        bounce: 0.15,
        ax: 1.65,
        ay: 0.2,
        az: 1.0,
      });
    }
  }

  /**
   * 清凉大水花四溅爆发（墨镜巨鸭皇 / 海岛香蕉滑倒）
   */
  public emitWaterSplashBurst(pos: Vec3, intensity = 1.0): void {
    const count = this.scaledCount(Math.round(32 * Math.max(0.5, intensity)), 10);
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.3;
      const horiz = (4.5 + Math.random() * 7.5) * intensity;
      this.spawnParticle('sphere', {
        x: pos.x + Math.cos(angle) * 0.6,
        y: pos.y + 0.6,
        z: pos.z + Math.sin(angle) * 0.6,
        vx: Math.cos(angle) * horiz,
        vy: (7.0 + Math.random() * 6.5) * intensity,
        vz: Math.sin(angle) * horiz,
        colorHex: i % 3 === 0 ? 0xffffff : i % 3 === 1 ? 0x38bdf8 : 0x67e8f9,
        scaleStart: 0.68 + Math.random() * 0.28,
        scaleEnd: 0.05,
        maxLife: 0.85 + Math.random() * 0.35,
        gravity: 19,
        bounce: 0.35,
      });
    }
  }

  /**
   * 十连发烟花（0-GC 内部定时器序列，自动在周围高空连爆 10 朵双色礼花）
   */
  public emitTenShotFireworks(centerPos: Vec3): void {
    const shotShardCount = this.scaledCount(24, 10);
    // 第 1 发立即在中上方爆开
    this.emitSkyFireworkRing(
      { x: centerPos.x, y: centerPos.y + 18, z: centerPos.z },
      shotShardCount
    );
    // 第 2~10 发排入定长零分配序列
    for (let i = 1; i < 10; i++) {
      const slot = this.scheduledFireworks[this.fireworkCursor];
      this.fireworkCursor = (this.fireworkCursor + 1) % MAX_SCHEDULED_FIREWORKS;
      const angle = (i / 9) * Math.PI * 2 + Math.random() * 0.5;
      const dist = 8 + Math.random() * 18;
      slot.active = true;
      slot.delayRemaining = i * 0.16;
      slot.x = centerPos.x + Math.cos(angle) * dist;
      slot.y = centerPos.y + 16 + Math.random() * 16;
      slot.z = centerPos.z + Math.sin(angle) * dist;
      slot.count = shotShardCount;
    }
  }

  /**
   * 霓虹蹦迪舞池光环爆发（DJ 雪怪彩蛋专属）
   */
  public emitDiscoDanceFloorBurst(pos: Vec3): void {
    const ringCount = this.scaledCount(36, 14);
    for (let i = 0; i < ringCount; i++) {
      const angle = (i / ringCount) * Math.PI * 2;
      const radius = i % 2 === 0 ? 4.2 : 2.4;
      this.spawnParticle(i % 2 === 0 ? 'shard' : 'sphere', {
        x: pos.x + Math.cos(angle) * radius,
        y: pos.y + 0.45,
        z: pos.z + Math.sin(angle) * radius,
        vx: Math.cos(angle) * 4.5,
        vy: 5.5 + (i % 3) * 2.2,
        vz: Math.sin(angle) * 4.5,
        colorHex: RAINBOW_HEX[i % RAINBOW_HEX.length],
        scaleStart: 0.78,
        scaleEnd: 0.04,
        maxLife: 1.05 + Math.random() * 0.35,
        gravity: 6,
      });
    }
    this.emitConfettiExplosion(pos, 0.9);
  }

  /**
   * 外星飞碟 UFO 牵引光束悬浮青紫光粒
   */
  public emitUfoAbductionBeam(pos: Vec3): void {
    const count = this.scaledCount(38, 14);
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 4;
      const radius = 0.8 + (i / count) * 3.0;
      this.spawnParticle(i % 2 === 0 ? 'sphere' : 'shard', {
        x: pos.x + Math.cos(angle) * radius,
        y: pos.y + 0.5 + (i / count) * 10,
        z: pos.z + Math.sin(angle) * radius,
        vx: -Math.sin(angle) * 3.2,
        vy: 6.5 + Math.random() * 4.5,
        vz: Math.cos(angle) * 3.2,
        colorHex: i % 3 === 0 ? 0x22d3ee : i % 3 === 1 ? 0xa855f7 : 0x34d399,
        scaleStart: 0.65,
        scaleEnd: 0.04,
        maxLife: 1.15 + Math.random() * 0.35,
        gravity: -2.2,
        drag: 0.96,
      });
    }
  }

  /**
   * 按彩蛋 ID 统一触发对应爆发粒子与 3D 搞笑跳字
   */
  public triggerEasterEggParticles(eggId: EasterEggId, pos: Vec3): void {
    switch (eggId) {
      case 'egg_do_not_press':
        this.emitConfettiExplosion(pos, 1.35);
        this.showPopup('警报! 全员大头整活!', pos, '#ef4444', true, 1.35);
        break;
      case 'egg_dj_yeti':
        this.emitDiscoDanceFloorBurst(pos);
        this.showPopup('DROP THE BEAT!!', pos, '#c084fc', true, 1.3);
        break;
      case 'egg_giant_duck':
        this.emitWaterSplashBurst(pos, 1.3);
        this.emitDiscoveryBurst(pos, '#facc15');
        this.showPopup('嘎嘎嘎! 鸭皇驾到!', pos, '#facc15', true, 1.35);
        break;
      case 'egg_chimney_cannon':
        this.emitFireworkLauncherBurst(pos);
        this.emitConfettiExplosion({ x: pos.x, y: pos.y + 8, z: pos.z }, 1.05);
        this.showPopup('咻砰! 雪球炸弹!', pos, '#fb923c', true, 1.35);
        break;
      case 'egg_banana_slip':
        this.emitConfettiExplosion(pos, 1.25);
        this.emitWaterSplashBurst(pos, 1.05);
        this.showPopup('滑溜 720 度!!', pos, '#facc15', true, 1.3);
        break;
      case 'egg_ufo_abduct':
        this.emitUfoAbductionBeam(pos);
        this.showPopup('UFO 紧急退货!!', pos, '#22d3ee', true, 1.35);
        break;
      case 'egg_fortune_gong':
        this.emitTenShotFireworks(pos);
        this.emitGoldCoinFountain(pos, 32, 1.5);
        this.showPopup('一鸣惊人! 十连烟花!', pos, '#fbbf24', true, 1.45);
        break;
      case 'egg_developer_bench':
        this.emitConfettiExplosion(pos, 1.15);
        this.emitCoinFountain(pos, 18, 1.2);
        this.showPopup('抓包策划! 拿封口费!', pos, '#34d399', true, 1.3);
        break;
    }
  }

  /**
   * 任务领奖 / 签到 / 成就解锁欢庆光效
   */
  public emitQuestOrAchievementBurst(pos: Vec3): void {
    const count = this.scaledCount(22, 8);
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const speed = 4 + Math.random() * 5;
      this.spawnParticle(i % 2 === 0 ? 'shard' : 'sphere', {
        x: pos.x,
        y: pos.y + 1.5,
        z: pos.z,
        vx: Math.cos(angle) * speed,
        vy: 5 + Math.random() * 5,
        vz: Math.sin(angle) * speed,
        colorHex: i % 3 === 0 ? 0x4ade80 : i % 3 === 1 ? 0xfacc15 : 0x38bdf8,
        scaleStart: 0.72,
        scaleEnd: 0.04,
        maxLife: 0.95,
        gravity: 8,
      });
    }
  }

  /**
   * W2 椰林弹跳垫震晕冲击波粒子
   */
  public emitBounceShockwave(pos: Vec3, radius = 8): void {
    const count = this.scaledCount(24, 10);
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const speed = Math.max(6, radius * 1.15);
      this.spawnParticle('sphere', {
        x: pos.x + Math.cos(angle) * 0.8,
        y: pos.y + 0.5,
        z: pos.z + Math.sin(angle) * 0.8,
        vx: Math.cos(angle) * speed,
        vy: 1.8 + Math.random() * 1.5,
        vz: Math.sin(angle) * speed,
        colorHex: i % 2 === 0 ? 0x38bdf8 : 0xfde047,
        scaleStart: 0.78,
        scaleEnd: 0.04,
        maxLife: 0.55,
        gravity: 6,
      });
    }
  }

  /**
   * 50m 大嘴 Boss 受击 / 爆炸特效
   */
  public emitBossExplosion(pos: Vec3, isDefeat = true): void {
    if (!isDefeat) {
      this.emitPinataExplosion(pos, 4, false);
      return;
    }
    const count = this.scaledCount(90, 28);
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.65;
      const speed = 16 + Math.random() * 18;
      this.spawnParticle(i % 2 === 0 ? 'shard' : 'sphere', {
        x: pos.x + (Math.random() - 0.5) * 6,
        y: pos.y + 6 + Math.random() * 8,
        z: pos.z + (Math.random() - 0.5) * 6,
        vx: Math.cos(theta) * Math.sin(phi) * speed,
        vy: Math.cos(phi) * speed + 8,
        vz: Math.sin(theta) * Math.sin(phi) * speed,
        colorHex: PINATA_HEX[i % PINATA_HEX.length],
        scaleStart: 1.35,
        scaleEnd: 0.08,
        maxLife: 1.4 + Math.random() * 0.6,
        gravity: 14,
        bounce: 0.35,
      });
    }
    this.emitCoinFountain({ x: pos.x, y: pos.y + 4, z: pos.z }, 36, 1.8);
  }

  /**
   * V6.6 当前活跃粒子总数（严格 < 260 预算上限）
   */
  public getActiveParticleCount(): number {
    return this.sphereMesh.count + this.shardMesh.count + this.coinMesh.count;
  }

  /**
   * V6.6 保龄球蓄力猛冲 STRIKE! 爆发粒子（星芒碎片 + 冲击波 + 跳字）
   */
  public emitBowlingStrikeBurst(pos: Vec3, strikeCount = 1, chargePct = 1): void {
    const clampedCharge = Math.max(0.25, Math.min(1, chargePct));
    const count = this.scaledCount(Math.min(26, 12 + Math.max(0, strikeCount) * 3), 6);

    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.25;
      const speed = (8 + Math.random() * 7) * (0.75 + clampedCharge * 0.45);
      const isShard = i % 2 === 0;
      this.spawnParticle(isShard ? 'shard' : 'sphere', {
        x: pos.x + Math.cos(angle) * 0.65,
        y: pos.y + 0.65,
        z: pos.z + Math.sin(angle) * 0.65,
        vx: Math.cos(angle) * speed,
        vy: 4.5 + Math.random() * 5.5,
        vz: Math.sin(angle) * speed,
        colorHex: i % 3 === 0 ? 0xfacc15 : i % 3 === 1 ? 0x38bdf8 : 0xffffff,
        scaleStart: isShard ? 0.85 : 0.68,
        scaleEnd: 0.04,
        maxLife: 0.62 + Math.random() * 0.24,
        gravity: 12,
        ax: isShard ? 1.45 : 1,
        ay: isShard ? 0.55 : 1,
        az: isShard ? 1.45 : 1,
      });
    }

    if (strikeCount >= 2) {
      this.emitCoinFountain(pos, Math.min(12, 4 + strikeCount * 2), 1.05);
    }

    const label =
      strikeCount >= 3
        ? `MEGA STRIKE x${strikeCount}!`
        : strikeCount >= 1
          ? 'STRIKE!'
          : 'SLAM!';
    this.showPopup(label, { x: pos.x, y: pos.y + 2.0, z: pos.z }, '#facc15', true, 1.32);
  }

  /**
   * V6.6 神秘金蛋破壳爆发粒子（蛋壳碎片 + 稀有度光辉）
   */
  public emitMysteryEggCrackBurst(
    pos: Vec3,
    rarityColorHex = '#facc15',
    isRareOrAbove = false
  ): void {
    this._color.set(rarityColorHex);
    const tintHex = this._color.getHex();
    const count = this.scaledCount(isRareOrAbove ? 26 : 18, 8);

    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.3;
      const speed = (isRareOrAbove ? 7.2 : 5.2) + Math.random() * 4.5;
      const isShell = i % 2 === 0;
      this.spawnParticle(isShell ? 'shard' : 'sphere', {
        x: pos.x + Math.cos(angle) * 0.4,
        y: pos.y + 1.1,
        z: pos.z + Math.sin(angle) * 0.4,
        vx: Math.cos(angle) * speed,
        vy: 6.0 + Math.random() * 5.8,
        vz: Math.sin(angle) * speed,
        colorHex: isShell ? (i % 4 === 0 ? 0xfef08a : 0xffffff) : tintHex,
        scaleStart: isShell ? 0.72 : 0.58,
        scaleEnd: 0.04,
        maxLife: 0.75 + Math.random() * 0.28,
        gravity: 10.5,
        bounce: 0.25,
        ax: isShell ? 1.35 : 1,
        ay: isShell ? 0.6 : 1,
        az: isShell ? 1.35 : 1,
      });
    }
  }

  /**
   * V6.6 赛道 10 秒神庙跑酷道具拾取光环爆发
   */
  public emitPowerUpPickupBurst(pos: Vec3, colorHex = '#38bdf8', label?: string): void {
    this._color.set(colorHex);
    const tintHex = this._color.getHex();
    const count = this.scaledCount(20, 8);

    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const speed = 4.2 + Math.random() * 3.8;
      this.spawnParticle(i % 2 === 0 ? 'shard' : 'sphere', {
        x: pos.x + Math.cos(angle) * 0.9,
        y: pos.y + 0.8,
        z: pos.z + Math.sin(angle) * 0.9,
        vx: Math.cos(angle) * speed,
        vy: 5.5 + Math.random() * 4.5,
        vz: Math.sin(angle) * speed,
        colorHex: i % 3 === 0 ? 0xffffff : tintHex,
        scaleStart: 0.68,
        scaleEnd: 0.04,
        maxLife: 0.68 + Math.random() * 0.22,
        gravity: 5.5,
      });
    }

    if (label) {
      this.showPopup(label, { x: pos.x, y: pos.y + 2.1, z: pos.z }, colorHex, true, 1.25);
    }
  }

  /**
   * V6.6 冰墙受击裂纹飞溅火星（轻撞提示或极限破墙前奏）
   */
  public emitWallCrackSparks(pos: Vec3, colorHex = '#7dd3fc', intensity = 1.0): void {
    this._color.set(colorHex);
    const tintHex = this._color.getHex();
    const count = this.scaledCount(Math.round(14 * Math.max(0.5, Math.min(1.5, intensity))), 5);

    for (let i = 0; i < count; i++) {
      const angle = (Math.random() - 0.5) * Math.PI * 1.4;
      const speed = (6 + Math.random() * 8) * Math.max(0.6, intensity);
      this.spawnParticle('shard', {
        x: pos.x + (Math.random() - 0.5) * 2.4,
        y: pos.y + 0.8 + Math.random() * 1.8,
        z: pos.z + (Math.random() - 0.5) * 0.8,
        vx: Math.sin(angle) * speed,
        vy: 3.5 + Math.random() * 5.5,
        vz: Math.cos(angle) * speed * 0.6,
        colorHex: i % 3 === 0 ? 0xffffff : i % 2 === 0 ? tintHex : 0xfef08a,
        scaleStart: 0.62,
        scaleEnd: 0.05,
        maxLife: 0.5 + Math.random() * 0.25,
        gravity: 16,
        bounce: 0.35,
        ax: 1.2,
        ay: 0.7,
        az: 1.2,
      });
    }
  }

  /**
   * 3D 漂浮跳字 Sprite（支持 `+250 Coins`、`5x BEAR!`、`5x COMBO!`、`NEW PET!`、`MEGA!` 等）
   */
  public spawnFloatingText(
    event:
      | FloatingPopupEvent
      | {
          text: string;
          color?: string;
          worldPosition?: Vec3;
          scale?: number;
          isCritical?: boolean;
        }
  ): void {
    if (this.popups.length === 0) return;
    const p = this.popups[this.popupCursor];
    this.popupCursor = (this.popupCursor + 1) % this.popups.length;

    const text = event.text;
    const fillColor = event.color || '#ffe600';
    const scaleFactor = event.scale ?? (event.isCritical ? 1.35 : 1.0);
    const pos = event.worldPosition ?? { x: 0, y: 3, z: 0 };

    const { ctx, canvas } = p;
    const maxTextWidth = canvas.width - 28;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const fontSize = event.isCritical ? 50 : 42;
    ctx.font = `900 ${fontSize}px "Fredoka", "Nunito", "Arial Rounded MT Bold", "Microsoft YaHei", sans-serif`;

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 4;

    ctx.lineJoin = 'round';
    ctx.lineWidth = 11;
    ctx.strokeStyle = '#141b2d';
    ctx.strokeText(text, canvas.width * 0.5, canvas.height * 0.52, maxTextWidth);
    ctx.restore();

    const grad = ctx.createLinearGradient(0, canvas.height * 0.25, 0, canvas.height * 0.8);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.32, fillColor);
    grad.addColorStop(1, fillColor);
    ctx.fillStyle = grad;
    ctx.fillText(text, canvas.width * 0.5, canvas.height * 0.52, maxTextWidth);

    p.texture.needsUpdate = true;

    p.active = true;
    p.life = 0;
    p.maxLife = event.isCritical ? 1.35 : 1.05;
    p.startX = pos.x + (Math.random() - 0.5) * 1.1;
    p.startY = pos.y + 1.4;
    p.startZ = pos.z + (Math.random() - 0.5) * 1.1;
    p.vx = (Math.random() - 0.5) * 0.9;
    p.vy = event.isCritical ? 4.4 : 3.4;
    p.baseWidth = 5.8 * scaleFactor;
    p.baseHeight = 1.93 * scaleFactor;
    p.isCritical = Boolean(event.isCritical);

    p.material.opacity = 1;
    p.sprite.position.set(p.startX, p.startY, p.startZ);
    p.sprite.scale.set(p.baseWidth * 0.3, p.baseHeight * 0.3, 1);
    p.sprite.visible = true;
  }

  public showPopup(
    text: string,
    worldPosition: Vec3,
    color = '#ffe600',
    isCritical = false,
    scale?: number
  ): void {
    this.spawnFloatingText({
      text,
      worldPosition,
      color,
      isCritical,
      scale,
    });
  }

  // ============================================================================
  // 每帧更新与销毁
  // ============================================================================

  public update(dt: number): void {
    if (this.disposed) return;
    const safeDt = Math.min(0.05, Math.max(0, dt));
    if (safeDt <= 0) return;

    if (this.trailCooldown > 0) {
      this.trailCooldown = Math.max(0, this.trailCooldown - safeDt);
    }
    if (this.feverFountainCooldown > 0) {
      this.feverFountainCooldown = Math.max(0, this.feverFountainCooldown - safeDt);
    }

    // 处理十连发烟花定长序列
    for (let i = 0; i < this.scheduledFireworks.length; i++) {
      const shot = this.scheduledFireworks[i];
      if (!shot.active) continue;
      shot.delayRemaining -= safeDt;
      if (shot.delayRemaining <= 0) {
        shot.active = false;
        this.emitSkyFireworkRing({ x: shot.x, y: shot.y, z: shot.z }, shot.count);
      }
    }

    this.updatePool(this.spheres, this.sphereMesh, safeDt);
    this.updatePool(this.shards, this.shardMesh, safeDt);
    this.updatePool(this.coins, this.coinMesh, safeDt);
    this.updatePopups(safeDt);
    this.updateAuroraBeams(safeDt);
  }

  private updatePool(
    particles: PooledParticle[],
    mesh: THREE.InstancedMesh,
    dt: number
  ): void {
    let drawIdx = 0;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (!p.active) continue;

      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }

      if (p.isArc) {
        const t = Math.min(1, p.life / p.maxLife);
        const u = t * (0.3 + 0.7 * t);
        p.x = p.startX + (p.targetX - p.startX) * u;
        p.z = p.startZ + (p.targetZ - p.startZ) * u;
        p.y = p.startY + (p.targetY - p.startY) * u + 4 * t * (1 - t) * p.arcHeight;
      } else {
        const dragPow = Math.pow(p.drag, dt * 60);
        p.vx *= dragPow;
        p.vz *= dragPow;
        p.vy -= p.gravity * dt;

        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;

        if (p.y < p.groundY) {
          p.y = p.groundY;
          if (p.bounce > 0 && p.vy < -0.8) {
            p.vy = -p.vy * p.bounce;
            p.vx *= 0.8;
            p.vz *= 0.8;
          } else {
            p.vy = 0;
          }
        }
      }

      p.rx += p.vrx * dt;
      p.ry += p.vry * dt;
      p.rz += p.vrz * dt;

      const t = p.life / p.maxLife;
      const sBase =
        t < 0.12
          ? p.scaleStart * (0.45 + 0.55 * (t / 0.12))
          : p.scaleStart + (p.scaleEnd - p.scaleStart) * ((t - 0.12) / 0.88);
      const s = Math.max(0.001, sBase);

      this._pos.set(p.x, p.y, p.z);
      this._euler.set(p.rx, p.ry, p.rz);
      this._quat.setFromEuler(this._euler);
      this._scale.set(s * p.ax, s * p.ay, s * p.az);
      this._matrix.compose(this._pos, this._quat, this._scale);

      mesh.setMatrixAt(drawIdx, this._matrix);
      this._color.setRGB(p.r, p.g, p.b);
      mesh.setColorAt(drawIdx, this._color);
      drawIdx++;
    }

    mesh.count = drawIdx;
    if (drawIdx > 0) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) {
        mesh.instanceColor.needsUpdate = true;
      }
    }
  }

  private updatePopups(dt: number): void {
    for (let i = 0; i < this.popups.length; i++) {
      const p = this.popups[i];
      if (!p.active) continue;

      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        p.sprite.visible = false;
        continue;
      }

      const t = p.life / p.maxLife;
      let popScale = 1;
      if (t < 0.18) {
        const k = t / 0.18;
        popScale = 0.35 + Math.sin(k * Math.PI * 0.65) * 0.92;
      } else if (t < 0.32) {
        const k = (t - 0.18) / 0.14;
        popScale = 1.22 - 0.22 * k;
      } else {
        popScale = 1.0;
      }

      const riseProgress = 1 - Math.pow(1 - t, 2.2);
      p.sprite.position.set(
        p.startX + p.vx * p.life,
        p.startY + p.vy * riseProgress,
        p.startZ
      );
      p.sprite.scale.set(p.baseWidth * popScale, p.baseHeight * popScale, 1);
      p.material.opacity = t > 0.7 ? Math.max(0, 1 - (t - 0.7) / 0.3) : 1;
    }
  }

  private updateAuroraBeams(dt: number): void {
    if (!this.auroraActive) return;
    this.auroraElapsed += dt;

    for (let i = 0; i < this.auroraBeams.length; i++) {
      const b = this.auroraBeams[i];
      const wave = Math.sin(this.auroraElapsed * 1.65 + b.phase);
      b.mesh.rotation.y = this.auroraElapsed * 0.3 + b.phase;
      b.coreMesh.rotation.y = -this.auroraElapsed * 0.45 + b.phase;

      const xzScale = 1 + wave * 0.16;
      const yScale = 0.92 + wave * 0.14;
      b.mesh.scale.set(xzScale, yScale, xzScale);
      b.coreMesh.scale.set(xzScale, yScale, xzScale);

      const baseOpacity = this.auroraMode === 'gold' ? 0.21 : this.auroraMode === 'wish' ? 0.22 : 0.18;
      b.material.opacity = baseOpacity + wave * 0.06;
      b.coreMaterial.opacity = 0.24 + wave * 0.08;
    }
  }

  public clearParticles(): void {
    for (let i = 0; i < this.spheres.length; i++) this.spheres[i].active = false;
    for (let i = 0; i < this.shards.length; i++) this.shards[i].active = false;
    for (let i = 0; i < this.coins.length; i++) this.coins[i].active = false;
    for (let i = 0; i < this.scheduledFireworks.length; i++) {
      this.scheduledFireworks[i].active = false;
    }
    for (let i = 0; i < this.popups.length; i++) {
      this.popups[i].active = false;
      this.popups[i].sprite.visible = false;
    }
    this.sphereMesh.count = 0;
    this.shardMesh.count = 0;
    this.coinMesh.count = 0;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    this.sphereMesh.geometry.dispose();
    (this.sphereMesh.material as THREE.Material).dispose();
    this.shardMesh.geometry.dispose();
    (this.shardMesh.material as THREE.Material).dispose();
    this.coinMesh.geometry.dispose();
    (this.coinMesh.material as THREE.Material).dispose();

    if (this.auroraBeams.length > 0) {
      this.auroraBeams[0].mesh.geometry.dispose();
      this.auroraBeams[0].coreMesh.geometry.dispose();
      for (const b of this.auroraBeams) {
        b.material.dispose();
        b.coreMaterial.dispose();
      }
    }

    for (const p of this.popups) {
      p.texture.dispose();
      p.material.dispose();
    }

    this.root.removeFromParent();
  }
}
