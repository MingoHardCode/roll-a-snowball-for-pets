import * as THREE from 'three';
import { EASTER_EGG_CONFIGS } from '../config/easterEggs';
import { HOME_BASE_PLOTS, PLAZA_CONFIG, UNIFIED_WORLD_BOUNDS, WORLDS_CONFIG } from '../config/worlds';
import type {
  BossState,
  BouncePadConfig,
  EasterEggConfig,
  EasterEggId,
  FireworkLauncherConfig,
  IceWallGateConfig,
  PlayableWorldId,
  PrestigeTier,
  ServerEventId,
  SpeedBoostZoneConfig,
  WorldConfig,
  WorldId,
  WorldPortalConfig,
  WorldUnlockGateConfig,
} from '../shared/types';
import {
  BaseBuilder,
  BasePlotHandle,
  Top3PodiumHandle,
  TopGifterStatueHandle,
  type Top3PodiumEntry,
} from './BaseBuilder';

// ============================================================================
// 程序化地面/装饰纹理（零外部依赖）
// ============================================================================

function createStripeCandyTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#ef4444';
  for (let i = -128; i < 256; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 16, 0);
    ctx.lineTo(i + 144, 128);
    ctx.lineTo(i + 128, 128);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 4);
  return tex;
}

function createCyberGridTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#24104f';
  ctx.fillRect(0, 0, 256, 256);

  // 高对比度糖果霓虹电路地砖
  ctx.strokeStyle = '#6d28d9';
  ctx.lineWidth = 4;
  for (let i = 0; i <= 256; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }

  // PCB 荧光导线与节点
  ctx.strokeStyle = '#22d3ee';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, 64);
  ctx.lineTo(96, 64);
  ctx.lineTo(128, 96);
  ctx.lineTo(256, 96);
  ctx.stroke();

  ctx.strokeStyle = '#f0abfc';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(64, 0);
  ctx.lineTo(64, 160);
  ctx.lineTo(112, 208);
  ctx.lineTo(256, 208);
  ctx.stroke();

  ctx.fillStyle = '#fde047';
  for (const [nx, ny] of [
    [96, 64],
    [128, 96],
    [64, 160],
    [112, 208],
  ] as const) {
    ctx.beginPath();
    ctx.arc(nx, ny, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = '#22d3ee';
  ctx.lineWidth = 5;
  ctx.strokeRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(20, 22);
  return tex;
}

function createW1SnowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f6fbff';
  ctx.fillRect(0, 0, 256, 256);

  // 柔和浅冰蓝雪丘波纹
  ctx.fillStyle = '#e0f2fe';
  for (let y = 0; y < 256; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y + 26);
    ctx.bezierCurveTo(64, y + 8, 192, y + 44, 256, y + 26);
    ctx.lineTo(256, y + 48);
    ctx.bezierCurveTo(192, y + 64, 64, y + 28, 0, y + 48);
    ctx.closePath();
    ctx.fill();
  }

  // 双轨雪橇压痕
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.45)';
  ctx.lineWidth = 4;
  for (const sx of [104, 152]) {
    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx, 256);
    ctx.stroke();
  }

  // 闪亮冰晶星点
  ctx.fillStyle = '#ffffff';
  for (const [x, y] of [
    [32, 22],
    [82, 118],
    [194, 48],
    [224, 188],
    [54, 216],
    [144, 156],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(x, y - 6);
    ctx.lineTo(x + 4, y);
    ctx.lineTo(x, y + 6);
    ctx.lineTo(x - 4, y);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 12);
  return tex;
}

function createWovenCarpetTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#e11d48';
  ctx.fillRect(0, 0, 256, 256);

  // 节庆菱格织纹
  ctx.strokeStyle = 'rgba(254, 240, 138, 0.35)';
  ctx.lineWidth = 4;
  for (let i = -256; i < 512; i += 48) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 256, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i + 256, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
  }

  // 两侧金丝织边
  ctx.fillStyle = '#fde047';
  ctx.fillRect(0, 0, 18, 256);
  ctx.fillRect(238, 0, 18, 256);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(18, 0, 6, 256);
  ctx.fillRect(232, 0, 6, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 8);
  return tex;
}

function createW2SandTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fef3c7';
  ctx.fillRect(0, 0, 256, 256);

  // 柔化低对比浅暖沙浪纹（错行交错，自然通透不抢眼）
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.16)';
  ctx.lineWidth = 2.4;
  for (let row = 0; row < 8; row++) {
    const y = row * 32 + 16;
    const xOff = row % 2 === 0 ? 0 : 32;
    for (let x = -64; x < 320; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x + xOff, y);
      ctx.quadraticCurveTo(x + xOff + 16, y + 6, x + xOff + 32, y);
      ctx.quadraticCurveTo(x + xOff + 48, y - 6, x + xOff + 64, y);
      ctx.stroke();
    }
  }

  // 细碎暖沙粒与零星淡色小贝壳点缀
  ctx.fillStyle = 'rgba(217, 119, 6, 0.14)';
  for (let i = 0; i < 28; i++) {
    ctx.beginPath();
    ctx.arc((i * 47 + 13) % 248 + 4, (i * 89 + 29) % 248 + 4, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  const shellColors = ['rgba(251, 113, 133, 0.45)', 'rgba(56, 189, 248, 0.45)', 'rgba(255, 255, 255, 0.6)'];
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = shellColors[i % shellColors.length]!;
    ctx.beginPath();
    ctx.arc((i * 79 + 19) % 240 + 8, (i * 61 + 23) % 240 + 8, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 12);
  return tex;
}

function createW2FoamTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#06b6d4';
  ctx.fillRect(0, 0, 256, 256);

  // 绿松石海浪白沫带
  ctx.fillStyle = '#ecfeff';
  for (let x = 0; x < 256; x += 64) {
    ctx.beginPath();
    ctx.arc(x + 32, 32, 34, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.fillRect(0, 0, 256, 28);
  ctx.fillStyle = '#22d3ee';
  for (let y = 96; y < 256; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(85, y - 14, 170, y + 14, 256, y);
    ctx.lineTo(256, y + 14);
    ctx.lineTo(0, y + 14);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 14);
  return tex;
}

function createClockFaceTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fffdf8';
  ctx.beginPath();
  ctx.arc(128, 128, 122, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 12;
  ctx.strokeStyle = '#dc2626';
  ctx.stroke();

  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(128, 128, 108, 0, Math.PI * 2);
  ctx.stroke();

  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.strokeStyle = i % 3 === 0 ? '#dc2626' : '#1e293b';
    ctx.lineWidth = i % 3 === 0 ? 7 : 4;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * 84, 128 + Math.sin(a) * 84);
    ctx.lineTo(128 + Math.cos(a) * 100, 128 + Math.sin(a) * 100);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPlazaMosaicTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // 明亮 Toy-Box 雪地青白石砖
  ctx.fillStyle = '#f0f9ff';
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = 'rgba(125, 211, 252, 0.45)';
  ctx.lineWidth = 3;
  for (let y = 0; y < 512; y += 32) {
    const offset = (y / 32) % 2 === 0 ? 0 : 16;
    for (let x = -32; x < 512; x += 32) {
      ctx.fillStyle = (x + y) % 64 === 0 ? 'rgba(224, 242, 254, 0.72)' : 'rgba(255, 255, 255, 0.88)';
      ctx.fillRect(x + offset + 2, y + 2, 28, 28);
      ctx.strokeRect(x + offset, y, 32, 32);
    }
  }

  // 中央同心圣诞红金糖果星芒圆环
  const cx = 256;
  const cy = 256;
  const rings: Array<{ r: number; w: number; color: string }> = [
    { r: 225, w: 18, color: '#ef4444' },
    { r: 205, w: 8, color: '#facc15' },
    { r: 155, w: 14, color: '#38bdf8' },
    { r: 138, w: 6, color: '#ffffff' },
    { r: 82, w: 12, color: '#ef4444' },
    { r: 68, w: 6, color: '#facc15' },
  ];
  for (const ring of rings) {
    ctx.beginPath();
    ctx.arc(cx, cy, ring.r, 0, Math.PI * 2);
    ctx.strokeStyle = ring.color;
    ctx.lineWidth = ring.w;
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(250, 204, 21, 0.65)';
  ctx.lineWidth = 4;
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * 40, cy + Math.sin(ang) * 40);
    ctx.lineTo(cx + Math.cos(ang) * 215, cy + Math.sin(ang) * 215);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createW4MosaicTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#991b1b';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 4;
  for (let y = 0; y < 256; y += 64) {
    for (let x = 0; x < 256; x += 64) {
      ctx.fillStyle = (x + y) % 128 === 0 ? '#b91c1c' : '#dc2626';
      ctx.fillRect(x + 3, y + 3, 58, 58);
      ctx.strokeRect(x + 2, y + 2, 60, 60);
      // 祥云金元宝纹饰
      ctx.fillStyle = 'rgba(253, 224, 71, 0.55)';
      ctx.beginPath();
      ctx.arc(x + 32, y + 32, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(x + 28, y + 28, 8, 8);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 16);
  return tex;
}

function createCountdown2027Sprite(): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 10, 0, 182);
  grad.addColorStop(0, '#fffdf5');
  grad.addColorStop(1, '#fef3c7');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(10, 10, 748, 172, 30);
  ctx.fill();

  ctx.lineWidth = 10;
  ctx.strokeStyle = '#dc2626';
  ctx.stroke();

  ctx.lineWidth = 4;
  ctx.strokeStyle = '#facc15';
  ctx.beginPath();
  ctx.roundRect(20, 20, 728, 152, 22);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 62px "Segoe UI", "Microsoft YaHei", sans-serif';
  ctx.fillStyle = '#b91c1c';
  ctx.fillText('2027 跨年狂欢 HAPPY NEW YEAR!', 384, 96, 690);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(34, 8.5, 1);
  return sprite;
}

function drawBadgeCanvas(
  canvas: HTMLCanvasElement,
  title: string,
  subtitle: string,
  borderColor: string
): void {
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Modern Toy-Box 奶油白圆角底板（彻底淘汰深黑灰底）
  const bg = ctx.createLinearGradient(0, 8, 0, canvas.height - 8);
  bg.addColorStop(0, '#fffdf9');
  bg.addColorStop(1, '#eef8ff');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(8, 8, canvas.width - 16, canvas.height - 16, 26);
  ctx.fill();

  // 顶部糖果亮色装饰条
  ctx.fillStyle = borderColor;
  ctx.beginPath();
  ctx.roundRect(20, 14, canvas.width - 40, 10, 5);
  ctx.fill();

  ctx.lineWidth = 8;
  ctx.strokeStyle = borderColor;
  ctx.beginPath();
  ctx.roundRect(8, 8, canvas.width - 16, canvas.height - 16, 26);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (subtitle) {
    ctx.font = '900 30px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#0f172a';
    ctx.fillText(title, canvas.width / 2, canvas.height * 0.4, canvas.width - 48);

    // 柔和彩色糖果胶囊副标题底
    const pillW = Math.min(canvas.width - 52, 468);
    const pillH = 38;
    const pillX = (canvas.width - pillW) / 2;
    const pillY = canvas.height * 0.72 - pillH / 2;
    ctx.save();
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = borderColor;
    ctx.beginPath();
    ctx.roundRect(pillX, pillY, pillW, pillH, 16);
    ctx.fill();
    ctx.restore();

    ctx.lineWidth = 2.5;
    ctx.strokeStyle = borderColor;
    ctx.beginPath();
    ctx.roundRect(pillX, pillY, pillW, pillH, 16);
    ctx.stroke();

    ctx.font = '800 22px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#1e293b';
    ctx.fillText(subtitle, canvas.width / 2, canvas.height * 0.72, pillW - 22);
  } else {
    ctx.font = '900 34px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#0f172a';
    ctx.fillText(title, canvas.width / 2, canvas.height * 0.54, canvas.width - 48);
  }
}

function createMutableBadgeSprite(
  initialTitle: string,
  initialSubtitle: string,
  color: string,
  scaleX = 16,
  scaleY = 4.2
): {
  sprite: THREE.Sprite;
  update: (title: string, subtitle: string, borderColor: string) => void;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 560;
  canvas.height = 148;
  drawBadgeCanvas(canvas, initialTitle, initialSubtitle, color);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(scaleX, scaleY, 1);

  let lastKey = `${initialTitle}|${initialSubtitle}|${color}`;
  return {
    sprite,
    update(title: string, subtitle: string, borderColor: string) {
      const key = `${title}|${subtitle}|${borderColor}`;
      if (key === lastKey) return;
      lastKey = key;
      drawBadgeCanvas(canvas, title, subtitle, borderColor);
      tex.needsUpdate = true;
    },
  };
}

function createWallBadgeSprite(label: string, color: string): THREE.Sprite {
  return createMutableBadgeSprite(label, '', color, 16, 4).sprite;
}

// ============================================================================
// V2 透明水晶拱门 / 实体 3D 传送门 / 45m 天空黄金巨像句柄
// ============================================================================

export class CrystalGateHandle {
  public readonly root = new THREE.Group();
  public readonly wall: IceWallGateConfig;
  private readonly curtainMat: THREE.MeshStandardMaterial;
  private readonly badge: ReturnType<typeof createMutableBadgeSprite>;

  constructor(worldId: WorldId, wall: IceWallGateConfig) {
    this.wall = wall;
    this.root.name = `icewall_${wall.id}`;
    this.root.position.set(wall.position.x, wall.position.y, wall.position.z);

    // V2 高透发光水晶能量幕帘（opacity = 0.24，玩家一眼穿透看见后方神龙与传送门）
    this.curtainMat = new THREE.MeshStandardMaterial({
      color: wall.color,
      emissive: wall.color,
      emissiveIntensity: worldId === 'w3' ? 0.85 : 0.45,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      roughness: 0.15,
    });
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(wall.size.x, wall.size.y, Math.min(1.6, wall.size.z)),
      this.curtainMat
    );
    this.root.add(slab);

    // 两侧与中央大道边框的发光水晶拱柱 + 横梁
    const pillarMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: wall.color,
      emissiveIntensity: 0.9,
      transparent: true,
      opacity: 0.78,
      roughness: 0.15,
    });
    for (const px of [-18, 18, -68, 68, -118, 118]) {
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(1.4, 2.0, wall.size.y + 2.5, 6),
        pillarMat
      );
      pillar.position.set(px, 0.5, 0);
      const tip = new THREE.Mesh(new THREE.OctahedronGeometry(2.1, 0), pillarMat);
      tip.position.set(px, wall.size.y * 0.5 + 2.4, 0);
      this.root.add(pillar, tip);
    }

    const lintel = new THREE.Mesh(
      new THREE.BoxGeometry(40, 1.3, 1.8),
      pillarMat
    );
    lintel.position.set(0, wall.size.y * 0.5 + 0.5, 0);
    this.root.add(lintel);

    this.badge = createMutableBadgeSprite(
      wall.label,
      `当前 1.0m / 需 ${wall.requiredDiameter.toFixed(1)}m`,
      wall.color,
      15.5,
      4.1
    );
    this.badge.sprite.position.set(0, wall.size.y * 0.5 + 3.6, 0);
    this.root.add(this.badge.sprite);
  }

  public updateProgress(currentDiameter: number, requiredDiameter = this.wall.requiredDiameter): void {
    const ready = currentDiameter >= requiredDiameter;
    const statusColor = ready ? '#4ade80' : this.wall.color;
    this.curtainMat.color.set(statusColor);
    this.curtainMat.emissive.set(statusColor);
    this.curtainMat.emissiveIntensity = ready ? 0.95 : 0.42;

    this.badge.update(
      ready ? `✅ 已达标! 直接撞破冲刺!` : this.wall.label,
      `当前雪球 ${currentDiameter.toFixed(1)}m / 需 ${requiredDiameter.toFixed(1)}m`,
      ready ? '#4ade80' : '#f43f5e'
    );
  }
}

export class WorldPortalHandle {
  public readonly root = new THREE.Group();
  public readonly config: WorldPortalConfig;
  private readonly vortexRing: THREE.Mesh;
  private readonly innerDiscMat: THREE.MeshStandardMaterial;
  private readonly sign: ReturnType<typeof createMutableBadgeSprite>;
  private elapsed = 0;

  constructor(config: WorldPortalConfig) {
    this.config = config;
    this.root.name = `world_portal_${config.id}`;
    this.root.position.set(config.position.x, config.position.y, config.position.z);

    const frameMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: config.accentColor,
      emissiveIntensity: 0.45,
      metalness: 0.7,
      roughness: 0.25,
    });
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(config.radius, config.radius * 1.15, 0.45, 24),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.3 })
    );
    pad.position.y = 0.22;

    const ringH = config.radius * 1.25;
    this.vortexRing = new THREE.Mesh(
      new THREE.TorusGeometry(config.radius * 0.85, 0.45, 10, 32),
      new THREE.MeshStandardMaterial({
        color: config.accentColor,
        emissive: config.accentColor,
        emissiveIntensity: 1.25,
      })
    );
    this.vortexRing.position.y = ringH;

    this.innerDiscMat = new THREE.MeshStandardMaterial({
      color: config.accentColor,
      emissive: config.accentColor,
      emissiveIntensity: 0.9,
      transparent: true,
      opacity: 0.46,
      side: THREE.DoubleSide,
    });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(config.radius * 0.82, 24), this.innerDiscMat);
    disc.position.y = ringH;

    for (const s of [-1, 1] as const) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, ringH * 1.1, 8), frameMat);
      col.position.set(s * config.radius * 0.92, ringH * 0.55, 0);
      this.root.add(col);
    }

    this.sign = createMutableBadgeSprite(
      `🌀 ${config.label}`,
      '滚入或点击传送',
      config.accentColor,
      11.5,
      3.1
    );
    this.sign.sprite.position.set(0, ringH + config.radius * 1.15 + 1.8, 0);

    this.root.add(pad, this.vortexRing, disc, this.sign.sprite);
  }

  public updateStatus(title: string, subtitle: string, unlocked: boolean, canAfford: boolean): void {
    const color = unlocked ? '#4ade80' : canAfford ? '#facc15' : this.config.accentColor;
    this.innerDiscMat.emissive.set(color);
    this.sign.update(title, subtitle, color);
  }

  public update(dt: number): void {
    this.elapsed += dt;
    this.vortexRing.rotation.z += dt * 1.9;
    this.innerDiscMat.opacity = 0.38 + Math.sin(this.elapsed * 4) * 0.1;
  }
}

export class SkyColossusHandle {
  public readonly root = new THREE.Group();
  private readonly bodyGroup = new THREE.Group();
  private readonly haloRing: THREE.Mesh;
  private readonly goldMat: THREE.MeshStandardMaterial;
  private readonly sign: ReturnType<typeof createMutableBadgeSprite>;
  private elapsed = 0;
  private targetScale = 3.5;

  constructor() {
    this.root.name = 'sky_gold_colossus';
    this.root.position.set(0, 14, -155);
    this.root.visible = false;

    this.goldMat = new THREE.MeshStandardMaterial({
      color: '#fde047',
      emissive: '#f59e0b',
      emissiveIntensity: 1.05,
      metalness: 0.85,
      roughness: 0.18,
    });

    // 合并低模黄金 Blocky 巨像（约 9 个部件，60 FPS 零压力）
    const torso = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.6, 1.8), this.goldMat);
    torso.position.y = 3.0;
    const head = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.2, 2.2), this.goldMat);
    head.position.y = 6.2;
    const crown = new THREE.Mesh(new THREE.ConeGeometry(1.5, 1.8, 5), this.goldMat);
    crown.position.y = 8.1;
    const armL = new THREE.Mesh(new THREE.BoxGeometry(1.1, 3.4, 1.1), this.goldMat);
    armL.position.set(-2.6, 4.4, 0.8);
    armL.rotation.set(-0.85, 0, 0.45);
    const armR = new THREE.Mesh(new THREE.BoxGeometry(1.1, 3.4, 1.1), this.goldMat);
    armR.position.set(2.6, 4.4, 0.8);
    armR.rotation.set(-0.85, 0, -0.45);
    const legs = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.6, 1.6), this.goldMat);
    legs.position.y = 0.2;

    this.haloRing = new THREE.Mesh(
      new THREE.TorusGeometry(4.6, 0.32, 8, 28),
      new THREE.MeshStandardMaterial({
        color: '#facc15',
        emissive: '#fef08a',
        emissiveIntensity: 1.45,
      })
    );
    this.haloRing.position.set(0, 5.8, -1.2);

    this.bodyGroup.add(torso, head, crown, armL, armR, legs, this.haloRing);
    this.root.add(this.bodyGroup);

    this.sign = createMutableBadgeSprite(
      '👑 全服黄金神恩降临!',
      '点击顶部横幅 🙏 发 ty!! 领谢礼',
      '#facc15',
      32,
      8.0
    );
    this.sign.sprite.position.set(0, 26, 4);
    this.root.add(this.sign.sprite);
  }

  public setState(
    active: boolean,
    buyerName: string,
    prestigeTier: PrestigeTier,
    heightMeters = 35,
    eventId?: ServerEventId,
    anchorZ?: number
  ): void {
    this.root.visible = active;
    if (!active) return;

    this.root.position.z = anchorZ ?? -155;
    this.targetScale = Math.max(2.0, Math.min(3.4, heightMeters / 13));
    this.bodyGroup.scale.setScalar(this.targetScale);

    if (eventId === 'aurora_party') {
      this.goldMat.color.set('#67e8f9');
      this.goldMat.emissive.set('#a855f7');
    } else if (eventId === 'wish_star') {
      this.goldMat.color.set('#fde047');
      this.goldMat.emissive.set('#f43f5e');
    } else {
      this.goldMat.color.set('#fde047');
      this.goldMat.emissive.set('#f59e0b');
    }

    const tierTag = prestigeTier >= 4 ? '👑 神皇 ' : prestigeTier >= 2 ? '✨ ' : '';
    const borderCol = eventId === 'aurora_party' ? '#22d3ee' : '#facc15';
    this.sign.update(
      `👑 ${tierTag}${buyerName} 降下全服神恩！`,
      `${heightMeters}m 天空巨像驻留赐福中`,
      borderCol
    );
  }

  public update(dt: number): void {
    if (!this.root.visible) return;
    this.elapsed += dt;
    this.root.position.y = 14 + Math.sin(this.elapsed * 1.4) * 1.4;
    this.haloRing.rotation.z += dt * 1.2;
    this.bodyGroup.rotation.y = Math.sin(this.elapsed * 0.5) * 0.16;
  }
}

// ============================================================================
// 中央广场 50m 级矮胖坐姿巨型大嘴圣诞雪怪 Boss（全景震撼构图，绝不挡脸）
// ============================================================================

export class PlazaBossHandle {
  public readonly root = new THREE.Group();
  private readonly bodyGroup = new THREE.Group();
  private readonly jawPivot = new THREE.Group();
  private readonly bellyMesh: THREE.Mesh;
  private readonly bellyMat: THREE.MeshStandardMaterial;
  private readonly auraRing: THREE.Mesh;
  private readonly eyeMats: THREE.MeshStandardMaterial[] = [];
  private readonly baseScale = 3.2;

  private elapsed = 0;
  private explodeAnim = 0;
  private readonly colorWhite = new THREE.Color('#ffffff');
  private readonly colorPink = new THREE.Color('#ff2d55');
  private readonly colorEmissiveBase = new THREE.Color('#fb7185');
  private readonly colorEmissiveRage = new THREE.Color('#ef4444');

  constructor(position: { x: number; y: number; z: number }, heightMeters = 50) {
    this.root.name = 'plaza_50m_boss';
    this.root.position.set(position.x, position.y, position.z);

    // 将胖墩 Boss 置于北侧石台（相对碰撞中心 z=-14），玩家在广场挂机圈/出生点一眼看清完整大嘴全身！
    const scaleFactor = Math.max(2.9, Math.min(3.4, heightMeters / 15));
    this.bodyGroup.scale.setScalar(scaleFactor);
    this.bodyGroup.position.set(0, 1.4, -14);
    this.root.add(this.bodyGroup);

    const furMat = new THREE.MeshStandardMaterial({ color: '#f0f9ff', roughness: 0.72 });
    const blueFurMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.58 });
    const redMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.42 });
    const lipMat = new THREE.MeshStandardMaterial({
      color: '#f43f5e',
      emissive: '#be123c',
      emissiveIntensity: 0.35,
      roughness: 0.35,
    });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.65 });
    const scarfGreenMat = new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.55 });

    // 北侧亮白大理石底座（位于 Boss 身下）
    const stage = new THREE.Mesh(
      new THREE.CylinderGeometry(16, 18.5, 1.6, 20),
      new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.45 })
    );
    stage.position.set(0, 0.8, -14);
    const stageRim = new THREE.Mesh(
      new THREE.TorusGeometry(16.2, 0.55, 8, 32),
      new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#f59e0b', emissiveIntensity: 0.55 })
    );
    stageRim.rotation.x = Math.PI / 2;
    stageRim.position.set(0, 1.55, -14);
    this.root.add(stage, stageRim);

    // 矮胖坐姿大粗腿与雪地大脚掌（向左右外八坐开，不遮挡身体）
    for (const s of [-1, 1] as const) {
      const thigh = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.5, 2.8), blueFurMat);
      thigh.position.set(s * 2.5, 0.75, 1.4);
      thigh.rotation.y = s * -0.35;
      const foot = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.9, 1.6), whiteMat);
      foot.position.set(s * 3.1, 0.45, 2.7);
      foot.rotation.y = s * -0.35;
      this.bodyGroup.add(thigh, foot);

      // 粗壮双臂张开拍地/欢呼
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.65, 3.4, 1.65), furMat);
      arm.position.set(s * 4.1, 2.6, 0.5);
      arm.rotation.z = s * 0.48;
      arm.rotation.x = -0.25;
      const fist = new THREE.Mesh(new THREE.SphereGeometry(1.05, 10, 8), blueFurMat);
      fist.position.set(s * 5.0, 1.1, 1.0);
      this.bodyGroup.add(arm, fist);
    }

    // 宽厚微俯身躯干
    const torso = new THREE.Mesh(new THREE.IcosahedronGeometry(3.4, 1), furMat);
    torso.scale.set(1.25, 0.95, 0.95);
    torso.position.set(0, 2.8, 0);
    this.bodyGroup.add(torso);

    // 会随受伤胀红膨胀的大肚子！
    this.bellyMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#fb7185',
      emissiveIntensity: 0.2,
      roughness: 0.42,
    });
    this.bellyMesh = new THREE.Mesh(new THREE.SphereGeometry(2.35, 16, 12), this.bellyMat);
    this.bellyMesh.position.set(0, 2.35, 1.6);
    this.bodyGroup.add(this.bellyMesh);

    // 红白条纹圣诞大围巾（围在脖颈）
    const scarfRing = new THREE.Mesh(new THREE.TorusGeometry(2.7, 0.55, 8, 22), redMat);
    scarfRing.rotation.x = Math.PI / 2;
    scarfRing.position.set(0, 4.75, 0.35);
    const scarfStripe = new THREE.Mesh(new THREE.TorusGeometry(2.74, 0.26, 6, 22), whiteMat);
    scarfStripe.rotation.x = Math.PI / 2;
    scarfStripe.position.set(0, 4.75, 0.35);
    const scarfTail1 = new THREE.Mesh(new THREE.BoxGeometry(0.85, 2.1, 0.35), redMat);
    scarfTail1.position.set(1.9, 3.7, 2.3);
    scarfTail1.rotation.z = 0.25;
    const scarfTail2 = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.55, 0.38), scarfGreenMat);
    scarfTail2.position.set(2.15, 2.9, 2.32);
    scarfTail2.rotation.z = 0.25;
    this.bodyGroup.add(scarfRing, scarfStripe, scarfTail1, scarfTail2);

    // 巨大雪怪头颅 + 巨型红唇上颚 + 发光黄金眼
    const upperHead = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.5, 4.0), furMat);
    upperHead.position.set(0, 6.65, 0.45);
    this.bodyGroup.add(upperHead);

    // 巨型红上唇与上排白牙
    const upperLip = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.55, 1.2), lipMat);
    upperLip.position.set(0, 5.55, 2.25);
    this.bodyGroup.add(upperLip);
    for (let t = -2; t <= 2; t++) {
      const upperTooth = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.65, 6), whiteMat);
      upperTooth.rotation.x = Math.PI;
      upperTooth.position.set(t * 0.82, 5.15, 2.55);
      this.bodyGroup.add(upperTooth);
    }

    // 发光金黄双眼 + 粗浓眉毛
    for (const s of [-1, 1] as const) {
      const eyeMat = new THREE.MeshStandardMaterial({
        color: '#fde047',
        emissive: '#f59e0b',
        emissiveIntensity: 1.6,
      });
      this.eyeMats.push(eyeMat);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.46, 10, 8), eyeMat);
      eye.position.set(s * 1.25, 6.95, 2.42);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.32, 0.45), blueFurMat);
      brow.position.set(s * 1.25, 7.55, 2.45);
      brow.rotation.z = s * -0.22;
      this.bodyGroup.add(eye, brow);
    }

    // 标志性巨型圣诞红帽
    const hatBrim = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.52, 8, 22), whiteMat);
    hatBrim.rotation.x = Math.PI / 2;
    hatBrim.position.set(0, 7.9, 0.45);
    const hatCone = new THREE.Mesh(new THREE.ConeGeometry(2.35, 3.0, 10), redMat);
    hatCone.position.set(0, 9.2, 0.25);
    hatCone.rotation.z = 0.16;
    const hatPom = new THREE.Mesh(new THREE.SphereGeometry(0.65, 10, 8), whiteMat);
    hatPom.position.set(-0.48, 10.65, 0.2);
    this.bodyGroup.add(hatBrim, hatCone, hatPom);

    // 可张嘴大嚼的铰链巨型下巴（带大红唇与尖牙）
    this.jawPivot.position.set(0, 5.35, 0.1);
    const jawMesh = new THREE.Mesh(new THREE.BoxGeometry(4.5, 1.05, 3.8), blueFurMat);
    jawMesh.position.set(0, -0.5, 1.35);
    const lowerLip = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.48, 1.0), lipMat);
    lowerLip.position.set(0, -0.1, 2.95);
    const mouthVoid = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 0.75, 2.8),
      new THREE.MeshStandardMaterial({ color: '#450a0a', emissive: '#991b1b', emissiveIntensity: 0.75 })
    );
    mouthVoid.position.set(0, 0.1, 1.35);
    this.jawPivot.add(jawMesh, lowerLip, mouthVoid);

    for (let t = -2; t <= 2; t++) {
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.68, 6), whiteMat);
      tooth.position.set(t * 0.82, 0.42, 2.95);
      this.jawPivot.add(tooth);
    }
    this.bodyGroup.add(this.jawPivot);

    // 碰撞靶心光圈留在 PLAZA_CONFIG.bossPosition (z=-38)，让雪球顺畅撞击
    this.auraRing = new THREE.Mesh(
      new THREE.TorusGeometry(15, 0.48, 8, 40),
      new THREE.MeshStandardMaterial({
        color: '#fb7185',
        emissive: '#f43f5e',
        emissiveIntensity: 1.1,
      })
    );
    this.auraRing.rotation.x = Math.PI / 2;
    this.auraRing.position.y = 0.35;
    this.root.add(this.auraRing);
  }

  public triggerHitFlash(): void {
    this.bellyMat.emissiveIntensity = 2.4;
  }

  public triggerExplode(): void {
    this.explodeAnim = 1.6;
  }

  public update(dt: number, bossState?: BossState): void {
    this.elapsed += dt;

    const hpRatio = bossState ? THREE.MathUtils.clamp(bossState.hp / Math.max(1, bossState.maxHp), 0, 1) : 1;
    const damageRatio = 1 - hpRatio;

    // 肚子越被打越胀红（0-GC 复用 Color）！
    const swell = 1 + damageRatio * 0.65 + Math.sin(this.elapsed * (3 + damageRatio * 8)) * 0.06;
    this.bellyMesh.scale.set(swell, swell * 0.96, swell * 1.15);
    this.bellyMat.color.lerpColors(this.colorWhite, this.colorPink, damageRatio);
    this.bellyMat.emissive.lerpColors(this.colorEmissiveBase, this.colorEmissiveRage, damageRatio);
    this.bellyMat.emissiveIntensity = THREE.MathUtils.lerp(
      this.bellyMat.emissiveIntensity,
      0.25 + damageRatio * 1.6,
      Math.min(1, dt * 6)
    );

    // 张嘴疯狂咀嚼动作（平时也微张大嘴展示尖牙，开战后张得更大更快）
    const chompSpeed = bossState?.active ? 4.8 : 2.4;
    const chompAmp = bossState?.active ? 0.65 : 0.36;
    this.jawPivot.rotation.x = Math.max(0.14, (Math.sin(this.elapsed * chompSpeed) * 0.5 + 0.5) * chompAmp);

    // 爆炸弹飞动画
    if (this.explodeAnim > 0) {
      this.explodeAnim = Math.max(0, this.explodeAnim - dt);
      const s = 1 + Math.sin((this.explodeAnim / 1.6) * Math.PI) * 0.35;
      this.bodyGroup.scale.setScalar(this.baseScale * s);
    } else {
      this.bodyGroup.scale.setScalar(this.baseScale);
    }

    this.auraRing.rotation.z += dt * (bossState?.active ? 1.5 : 0.45);
  }
}

// ============================================================================
// 一体化无缝大陆：横跨 176m 的主题大道解锁门（W2 / W3 / W4 分界拱门 + 能量屏障）
// ============================================================================

export class WorldUnlockGateHandle {
  public readonly root = new THREE.Group();
  public readonly worldId: PlayableWorldId;
  public readonly config: WorldUnlockGateConfig;

  private readonly pillarMat: THREE.MeshStandardMaterial;
  private readonly barrierMesh: THREE.Mesh;
  private readonly barrierMat: THREE.MeshBasicMaterial;
  private readonly crystals: THREE.Mesh[] = [];
  private readonly sign: ReturnType<typeof createMutableBadgeSprite>;

  private elapsed = 0;
  private lastKey = '';
  private isUnlocked = false;
  private canAfford = false;

  constructor(worldId: PlayableWorldId, config: WorldUnlockGateConfig) {
    this.worldId = worldId;
    this.config = config;
    this.root.name = `world_unlock_gate_${worldId}`;
    this.root.position.set(0, 0, config.z);

    const halfSpan = config.width * 0.44;
    this.pillarMat = new THREE.MeshStandardMaterial({
      color: config.accentColor,
      emissive: config.accentColor,
      emissiveIntensity: 0.7,
      roughness: 0.25,
      metalness: 0.35,
    });

    const goldTrimMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#f59e0b',
      emissiveIntensity: 0.75,
      metalness: 0.75,
      roughness: 0.22,
    });

    for (const side of [-1, 1] as const) {
      const px = side * halfSpan;
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(9, 2.5, 9), goldTrimMat);
      plinth.position.set(px, 1.25, 0);
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.8, 24, 10), this.pillarMat);
      pillar.position.set(px, 14.5, 0);
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(3.4, 0), goldTrimMat);
      crystal.position.set(px, 28.5, 0);
      this.crystals.push(crystal);
      this.root.add(plinth, pillar, crystal);
    }

    // 跨道巨型横梁拱顶（底缘 y=22m，绝不挡巨型雪球通过）
    const lintel = new THREE.Mesh(
      new THREE.BoxGeometry(config.width * 0.94, 3.4, 4.4),
      this.pillarMat
    );
    lintel.position.set(0, 24.5, 0);
    const crownRim = new THREE.Mesh(
      new THREE.BoxGeometry(config.width * 0.9, 0.9, 4.8),
      goldTrimMat
    );
    crownRim.position.set(0, 26.5, 0);
    this.root.add(lintel, crownRim);

    // 能量解锁屏障幕布（未解锁时阻挡，解锁后立刻隐藏）
    this.barrierMat = new THREE.MeshBasicMaterial({
      color: config.accentColor,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.barrierMesh = new THREE.Mesh(
      new THREE.BoxGeometry(config.width * 0.88, 19, 1.4),
      this.barrierMat
    );
    this.barrierMesh.position.set(0, 9.6, 0);
    this.root.add(this.barrierMesh);

    this.sign = createMutableBadgeSprite(
      `🔒 ${config.label}`,
      '收集雪球解锁下一主题大道',
      config.accentColor,
      46,
      10.2
    );
    this.sign.sprite.position.set(0, 32.5, 0);
    this.root.add(this.sign.sprite);

    this.root.traverse((obj) => {
      Object.assign(obj.userData, {
        interactiveKind: 'world_gate',
        worldId,
      });
    });
  }

  public setState(unlocked: boolean, canAfford: boolean, subtitle: string): void {
    const key = `${unlocked}|${canAfford}|${subtitle}`;
    if (key === this.lastKey) return;
    this.lastKey = key;
    this.isUnlocked = unlocked;
    this.canAfford = canAfford;

    if (unlocked) {
      this.barrierMesh.visible = false;
      this.pillarMat.color.set('#22c55e');
      this.pillarMat.emissive.set('#16a34a');
      this.pillarMat.emissiveIntensity = 0.85;
      this.sign.update(`✅ ${this.config.label} · 已开放`, subtitle, '#4ade80');
      return;
    }

    this.barrierMesh.visible = true;
    if (canAfford) {
      this.pillarMat.color.set('#4ade80');
      this.pillarMat.emissive.set('#22c55e');
      this.pillarMat.emissiveIntensity = 1.1;
      this.barrierMat.color.set('#4ade80');
      this.sign.update(`🔓 可解锁 · ${this.config.label}`, subtitle, '#4ade80');
    } else {
      this.pillarMat.color.set(this.config.accentColor);
      this.pillarMat.emissive.set(this.config.accentColor);
      this.pillarMat.emissiveIntensity = 0.72;
      this.barrierMat.color.set(this.config.accentColor);
      this.sign.update(`🔒 ${this.config.label}`, subtitle, '#fb7185');
    }
  }

  public update(dt: number): void {
    this.elapsed += dt;
    for (let i = 0; i < this.crystals.length; i++) {
      this.crystals[i]!.rotation.y += dt * (1.2 + i * 0.25);
    }
    if (!this.isUnlocked && this.barrierMesh.visible) {
      const baseOp = this.canAfford ? 0.36 : 0.28;
      this.barrierMat.opacity = baseOp + Math.sin(this.elapsed * (this.canAfford ? 5 : 2.6)) * 0.08;
    }
  }
}

// ============================================================================
// 单个世界运行期句柄（供 WorldManager 裁剪休眠 & 更新特效）
// ============================================================================

export interface BuiltWorldHandle {
  readonly worldId: WorldId;
  readonly config: WorldConfig;
  readonly root: THREE.Group;
  readonly basePlots: BasePlotHandle[];
  readonly iceWallMeshes: Map<string, THREE.Group>;
  readonly crystalGates: Map<string, CrystalGateHandle>;
  readonly worldPortalMeshes: Map<string, WorldPortalHandle>;
  readonly bouncePadMeshes: Map<string, THREE.Group>;
  readonly fireworkLauncherMeshes: Map<string, THREE.Group>;
  readonly boostZoneMeshes: THREE.Group[];
  readonly bossHandle?: PlazaBossHandle;
  readonly topGifterStatue?: TopGifterStatueHandle;
  readonly top3Podium?: Top3PodiumHandle;
  readonly skyColossus: SkyColossusHandle;
  setIceWallBroken: (wallId: string, broken: boolean) => void;
  updateCrystalGateProgress: (wallId: string, currentDiameter: number, requiredDiameter?: number) => void;
  updateWorldPortal: (
    portalId: string,
    title: string,
    subtitle: string,
    unlocked: boolean,
    canAfford: boolean
  ) => void;
  setSkyColossus: (
    active: boolean,
    buyerName: string,
    prestigeTier: PrestigeTier,
    heightMeters?: number,
    eventId?: ServerEventId,
    anchorZ?: number
  ) => void;
  triggerBouncePad: (padId: string) => void;
  triggerFireworkLauncher: (launcherId: string) => void;
  update: (
    dt: number,
    options?: {
      bossState?: BossState;
      tideActive?: boolean;
      topGifterName?: string;
      top3Entries?: Top3PodiumEntry[];
    }
  ) => void;
}

// ============================================================================
// 一体化无缝大陆总控句柄（Plan 1：South Showcase Avenue + Plaza + W1..W4）
// ============================================================================

interface AnimatedLandmarksState {
  w1FerrisWheel?: THREE.Group;
  w1FerrisCabins: THREE.Group[];
  w1ClockHands: Array<{ hour: THREE.Mesh; minute: THREE.Mesh }>;
  w1ClockStar?: THREE.Mesh;
  w1TrainGroup?: THREE.Group;
  w1TrainPuffs: THREE.Mesh[];
  w2LighthouseBeam?: THREE.Group;
  w2VolcanoOrbs: THREE.Mesh[];
  w3MechaHead?: THREE.Group;
  w3MechaRings: THREE.Mesh[];
  w4PagodaRings: THREE.Group[];
  w4SkyLanterns: THREE.Group[];
  w2FoamTex?: THREE.CanvasTexture;
}

interface EasterEggVisualRuntime {
  readonly id: EasterEggId;
  readonly root: THREE.Group;
  triggerTimer: number;
  readonly update: (dt: number, elapsed: number, triggerProgress: number) => void;
}

export interface UnifiedWorldHandle {
  readonly root: THREE.Group;
  readonly southAvenueGroup: THREE.Group;
  readonly plazaGroup: THREE.Group;
  readonly zoneGroups: Record<PlayableWorldId, THREE.Group>;
  readonly basePlots: BasePlotHandle[];
  readonly worldUnlockGates: Map<PlayableWorldId, WorldUnlockGateHandle>;
  readonly bouncePadMeshes: Map<string, THREE.Group>;
  readonly fireworkLauncherMeshes: Map<string, THREE.Group>;
  readonly boostZoneMeshes: THREE.Group[];
  readonly easterEggHandles: Map<EasterEggId, THREE.Group>;
  readonly bossHandle: PlazaBossHandle;
  readonly topGifterStatue: TopGifterStatueHandle;
  readonly top3Podium: Top3PodiumHandle;
  readonly skyColossus: SkyColossusHandle;
  triggerEasterEggVisual: (id: EasterEggId) => void;
  setWorldGateState: (
    worldId: PlayableWorldId,
    unlocked: boolean,
    canAfford: boolean,
    subtitle: string
  ) => void;
  setSkyColossus: (
    active: boolean,
    buyerName: string,
    prestigeTier: PrestigeTier,
    heightMeters?: number,
    eventId?: ServerEventId,
    anchorZ?: number
  ) => void;
  triggerBouncePad: (padId: string) => void;
  triggerFireworkLauncher: (launcherId: string) => void;
  updateVisibilityForZ: (playerZ: number) => void;
  update: (
    dt: number,
    options?: {
      bossState?: BossState;
      tideActive?: boolean;
      topGifterName?: string;
      top3Entries?: Top3PodiumEntry[];
    }
  ) => void;
}

// ============================================================================
// WorldBuilder 工厂主类
// ============================================================================

export class WorldBuilder {
  private static candyTex: THREE.CanvasTexture | null = null;
  private static cyberGridTex: THREE.CanvasTexture | null = null;
  private static plazaMosaicTex: THREE.CanvasTexture | null = null;
  private static w4MosaicTex: THREE.CanvasTexture | null = null;
  private static w1SnowTex: THREE.CanvasTexture | null = null;
  private static wovenCarpetTex: THREE.CanvasTexture | null = null;
  private static w2SandTex: THREE.CanvasTexture | null = null;
  private static w2FoamTex: THREE.CanvasTexture | null = null;
  private static clockFaceTex: THREE.CanvasTexture | null = null;

  private static getCandyTex(): THREE.CanvasTexture {
    if (!this.candyTex) this.candyTex = createStripeCandyTexture();
    return this.candyTex;
  }

  private static getCyberGridTex(): THREE.CanvasTexture {
    if (!this.cyberGridTex) this.cyberGridTex = createCyberGridTexture();
    return this.cyberGridTex;
  }

  private static getPlazaMosaicTex(): THREE.CanvasTexture {
    if (!this.plazaMosaicTex) this.plazaMosaicTex = createPlazaMosaicTexture();
    return this.plazaMosaicTex;
  }

  private static getW4MosaicTex(): THREE.CanvasTexture {
    if (!this.w4MosaicTex) this.w4MosaicTex = createW4MosaicTexture();
    return this.w4MosaicTex;
  }

  private static getW1SnowTex(): THREE.CanvasTexture {
    if (!this.w1SnowTex) this.w1SnowTex = createW1SnowTexture();
    return this.w1SnowTex;
  }

  private static getWovenCarpetTex(): THREE.CanvasTexture {
    if (!this.wovenCarpetTex) this.wovenCarpetTex = createWovenCarpetTexture();
    return this.wovenCarpetTex;
  }

  private static getW2SandTex(): THREE.CanvasTexture {
    if (!this.w2SandTex) this.w2SandTex = createW2SandTexture();
    return this.w2SandTex;
  }

  private static getW2FoamTex(): THREE.CanvasTexture {
    if (!this.w2FoamTex) this.w2FoamTex = createW2FoamTexture();
    return this.w2FoamTex;
  }

  private static getClockFaceTex(): THREE.CanvasTexture {
    if (!this.clockFaceTex) this.clockFaceTex = createClockFaceTexture();
    return this.clockFaceTex;
  }

  public static buildAllWorlds(): Record<WorldId, BuiltWorldHandle> {
    return {
      w1: this.buildWorld('w1'),
      w2: this.buildWorld('w2'),
      w3: this.buildWorld('w3'),
      w4: this.buildWorld('w4'),
      plaza: this.buildWorld('plaza'),
    };
  }

  /**
   * 构建 Plan 1 一体化无缝大陆：
   * - 南端 6 人神兽炫耀大道（z∈[+25,+160]，永久含 6 座 BasePlotHandle）
   * - 东西双翼狂欢广场（Top-3 领奖台 / 篝火挂机圈 / TopGifter 金雕像 / 50m 年兽雪怪 Boss）
   * - 北侧 4 大连续主题赛道（W1→W2→W3→W4，z∈[-785,+25]，严禁 Z-fighting 重叠）
   * - 3 道横跨 176m 的主题解锁拱门（z=-175 / -375 / -575）
   */
  public static buildUnifiedContinent(): UnifiedWorldHandle {
    const root = new THREE.Group();
    root.name = 'unified_continent_root';

    const southAvenueGroup = new THREE.Group();
    southAvenueGroup.name = 'south_showcase_avenue';
    const plazaGroup = new THREE.Group();
    plazaGroup.name = 'unified_social_plaza';
    const zoneGroups: Record<PlayableWorldId, THREE.Group> = {
      w1: new THREE.Group(),
      w2: new THREE.Group(),
      w3: new THREE.Group(),
      w4: new THREE.Group(),
    };
    zoneGroups.w1.name = 'unified_zone_w1';
    zoneGroups.w2.name = 'unified_zone_w2';
    zoneGroups.w3.name = 'unified_zone_w3';
    zoneGroups.w4.name = 'unified_zone_w4';

    root.add(
      southAvenueGroup,
      plazaGroup,
      zoneGroups.w1,
      zoneGroups.w2,
      zoneGroups.w3,
      zoneGroups.w4
    );

    // 1. 南端神兽炫耀大道地板（z∈[+25,+160], x∈[-135,+145]，严格与 W1 z=+25 对接不重叠）
    this.buildSouthAvenueFloorAndProps(southAvenueGroup);

    // 2. 6 块玩家基地（采用 HOME_BASE_PLOTS，八字朝向炫耀大道中心）
    const basePlots = HOME_BASE_PLOTS.map((plot) => new BasePlotHandle('w1', plot));
    for (const plot of basePlots) {
      southAvenueGroup.add(plot.root);
    }

    // 3. 东西双翼狂欢广场（篝火圈 / 50m Boss / TopGifter 金雕像 / Top-3 领奖台）
    const campfireFlames = this.buildPlazaCampfire(plazaGroup);
    this.buildUnifiedPlazaAccents(plazaGroup);
    const bossHandle = new PlazaBossHandle(
      PLAZA_CONFIG.bossPosition,
      PLAZA_CONFIG.bossHeightMeters
    );
    const topGifterStatue = BaseBuilder.buildTopGifterStatue(
      PLAZA_CONFIG.topGifterStatuePosition
    );
    const top3Podium = BaseBuilder.buildTop3Podium(PLAZA_CONFIG.podiumPosition);
    bossHandle.root.traverse((obj) => {
      Object.assign(obj.userData, { interactiveKind: 'plaza_boss' });
    });
    top3Podium.root.traverse((obj) => {
      Object.assign(obj.userData, { interactiveKind: 'plaza_podium' });
    });
    topGifterStatue.root.traverse((obj) => {
      Object.assign(obj.userData, { interactiveKind: 'top_gifter' });
    });
    plazaGroup.add(bossHandle.root, topGifterStatue.root, top3Podium.root);

    // 4. 北向 4 大无缝主题赛道（X∈[-92,+92]，各自独立 zRange 零重叠）+ 4 大高耸动态地标
    const bouncePadMeshes = new Map<string, THREE.Group>();
    const fireworkLauncherMeshes = new Map<string, THREE.Group>();
    const boostZoneMeshes: THREE.Group[] = [];
    const neonGateRings: THREE.Mesh[] = [];
    const padAnimations = new Map<string, number>();
    const launcherAnimations = new Map<string, number>();
    const landmarks: AnimatedLandmarksState = {
      w1FerrisCabins: [],
      w1ClockHands: [],
      w1TrainPuffs: [],
      w2VolcanoOrbs: [],
      w3MechaRings: [],
      w4PagodaRings: [],
      w4SkyLanterns: [],
    };

    this.buildUnifiedW1Zone(zoneGroups.w1, landmarks);
    const tideWaveMesh = this.buildUnifiedW2Zone(zoneGroups.w2, landmarks);
    this.buildUnifiedW3Zone(zoneGroups.w3, landmarks);
    const w4FireworkClusters = this.buildUnifiedW4Zone(zoneGroups.w4, landmarks);

    // 4.5 8 大搞笑病毒式彩蛋 3D 场景道具（按 z 归属挂载南大道或对应主题区，全子网格挂 userData.easterEggId）
    const easterEggHandles = new Map<EasterEggId, THREE.Group>();
    const easterEggRuntimes = new Map<EasterEggId, EasterEggVisualRuntime>();
    for (const eggCfg of EASTER_EGG_CONFIGS) {
      const runtime = this.buildEasterEggSetpiece(eggCfg);
      easterEggHandles.set(eggCfg.id, runtime.root);
      easterEggRuntimes.set(eggCfg.id, runtime);
      if (eggCfg.position.z >= 25) {
        southAvenueGroup.add(runtime.root);
      } else {
        zoneGroups[eggCfg.worldId].add(runtime.root);
      }
    }

    // 挂载各世界的加速带/旋转光门/弹跳海星垫/跨年烟花炮台（直接以世界坐标落位）
    const playableIds: PlayableWorldId[] = ['w1', 'w2', 'w3', 'w4'];
    for (const wid of playableIds) {
      const cfg = WORLDS_CONFIG[wid];
      const zg = zoneGroups[wid];

      for (const zone of cfg.boostZones) {
        const { group, spinningRing } = this.buildBoostZone(zone);
        zg.add(group);
        boostZoneMeshes.push(group);
        if (spinningRing) neonGateRings.push(spinningRing);
      }

      for (const pad of cfg.bouncePads) {
        const pg = this.buildBouncePad(pad);
        zg.add(pg);
        bouncePadMeshes.set(pad.id, pg);
        padAnimations.set(pad.id, 0);
      }

      for (const launcher of cfg.fireworkLaunchers) {
        const lg = this.buildFireworkLauncher(launcher);
        zg.add(lg);
        fireworkLauncherMeshes.set(launcher.id, lg);
        launcherAnimations.set(launcher.id, 0);
      }
    }

    // 5. 3 道横跨 176m 的主题解锁拱门（z = -175 / -375 / -575）
    const worldUnlockGates = new Map<PlayableWorldId, WorldUnlockGateHandle>();
    for (const wid of ['w2', 'w3', 'w4'] as PlayableWorldId[]) {
      const gateCfg = WORLDS_CONFIG[wid].unlockGate;
      if (!gateCfg) continue;
      const gate = new WorldUnlockGateHandle(wid, gateCfg);
      root.add(gate.root);
      worldUnlockGates.set(wid, gate);
    }

    // 6. 动态全服天空巨像（支持随玩家所在 Z 动态前移锚点）
    const skyColossus = new SkyColossusHandle();
    root.add(skyColossus.root);

    let elapsed = 0;

    return {
      root,
      southAvenueGroup,
      plazaGroup,
      zoneGroups,
      basePlots,
      worldUnlockGates,
      bouncePadMeshes,
      fireworkLauncherMeshes,
      boostZoneMeshes,
      easterEggHandles,
      bossHandle,
      topGifterStatue,
      top3Podium,
      skyColossus,

      triggerEasterEggVisual(id: EasterEggId) {
        const runtime = easterEggRuntimes.get(id);
        if (runtime) {
          runtime.triggerTimer = 2.4;
        }
      },

      setWorldGateState(
        worldId: PlayableWorldId,
        unlocked: boolean,
        canAfford: boolean,
        subtitle: string
      ) {
        worldUnlockGates.get(worldId)?.setState(unlocked, canAfford, subtitle);
      },

      setSkyColossus(
        active: boolean,
        buyerName: string,
        prestigeTier: PrestigeTier,
        heightMeters = 35,
        eventId?: ServerEventId,
        anchorZ?: number
      ) {
        skyColossus.setState(active, buyerName, prestigeTier, heightMeters, eventId, anchorZ);
      },

      triggerBouncePad(padId: string) {
        if (padAnimations.has(padId)) {
          padAnimations.set(padId, 0.55);
        }
      },

      triggerFireworkLauncher(launcherId: string) {
        if (launcherAnimations.has(launcherId)) {
          launcherAnimations.set(launcherId, 0.65);
        }
      },

      updateVisibilityForZ(playerZ: number) {
        southAvenueGroup.visible = true;
        plazaGroup.visible = true;
        for (const wid of playableIds) {
          const zr = WORLDS_CONFIG[wid].zRange;
          const dist =
            playerZ < zr.minZ
              ? zr.minZ - playerZ
              : playerZ > zr.maxZ
                ? playerZ - zr.maxZ
                : 0;
          zoneGroups[wid].visible = dist <= 380;
        }
      },

      update(dt: number, options) {
        elapsed += dt;

        for (const plot of basePlots) {
          plot.update(dt);
        }
        for (const gate of worldUnlockGates.values()) {
          gate.update(dt);
        }
        skyColossus.update(dt);

        if (zoneGroups.w1.visible) {
          if (landmarks.w1FerrisWheel) {
            landmarks.w1FerrisWheel.rotation.z += dt * 0.28;
            const counterRot = -landmarks.w1FerrisWheel.rotation.z;
            for (let i = 0; i < landmarks.w1FerrisCabins.length; i++) {
              landmarks.w1FerrisCabins[i]!.rotation.z = counterRot;
            }
          }
          for (let i = 0; i < landmarks.w1ClockHands.length; i++) {
            const pair = landmarks.w1ClockHands[i]!;
            pair.minute.rotation.z -= dt * 1.1;
            pair.hour.rotation.z -= dt * 0.18;
          }
          if (landmarks.w1ClockStar) {
            landmarks.w1ClockStar.rotation.y += dt * 1.6;
          }
          if (landmarks.w1TrainGroup) {
            const tAng = elapsed * 0.36;
            const rx = 102;
            const rz = 13;
            const tx = Math.cos(tAng) * rx;
            const tz = -148 + Math.sin(tAng) * rz;
            const dx = -Math.sin(tAng) * rx;
            const dz = Math.cos(tAng) * rz;
            landmarks.w1TrainGroup.position.set(tx, 25.4, tz);
            landmarks.w1TrainGroup.rotation.y = Math.atan2(dx, dz);
            for (let p = 0; p < landmarks.w1TrainPuffs.length; p++) {
              const puff = landmarks.w1TrainPuffs[p]!;
              const cycle = (elapsed * 1.8 + p * 0.33) % 1;
              puff.position.y = 3.8 + cycle * 4.2;
              puff.position.z = -1.5 - cycle * 3.5;
              const s = 0.55 + cycle * 0.9;
              puff.scale.setScalar(s);
            }
          }
        }

        if (zoneGroups.w3.visible) {
          for (const ring of neonGateRings) {
            ring.rotation.z += dt * 2.2;
          }
          if (landmarks.w3MechaHead) {
            landmarks.w3MechaHead.position.y = 42 + Math.sin(elapsed * 1.6) * 1.8;
            landmarks.w3MechaHead.rotation.y = Math.sin(elapsed * 0.65) * 0.18;
          }
          for (let i = 0; i < landmarks.w3MechaRings.length; i++) {
            const ring = landmarks.w3MechaRings[i]!;
            ring.rotation.z += dt * (0.9 + i * 0.45) * (i % 2 === 0 ? 1 : -1);
          }
        }

        if (zoneGroups.w2.visible) {
          if (landmarks.w2FoamTex) {
            landmarks.w2FoamTex.offset.x = Math.sin(elapsed * 1.35) * 0.08;
            landmarks.w2FoamTex.offset.y = (elapsed * 0.12) % 1;
          }
          if (landmarks.w2LighthouseBeam) {
            landmarks.w2LighthouseBeam.rotation.y += dt * 1.15;
          }
          for (let i = 0; i < landmarks.w2VolcanoOrbs.length; i++) {
            const orb = landmarks.w2VolcanoOrbs[i]!;
            const cyc = (elapsed * 0.65 + i * 0.2) % 1;
            orb.position.y = 45 + cyc * 14;
            orb.scale.setScalar(1.1 - cyc * 0.45);
          }
          for (const [padId, timer] of padAnimations.entries()) {
            const mesh = bouncePadMeshes.get(padId);
            if (!mesh) continue;
            if (timer > 0) {
              const next = Math.max(0, timer - dt);
              padAnimations.set(padId, next);
              const p = next / 0.55;
              const sy = 1 + Math.sin(p * Math.PI * 2) * 0.45;
              mesh.scale.set(1 + (1 - sy) * 0.25, sy, 1 + (1 - sy) * 0.25);
            } else {
              mesh.scale.setScalar(1 + Math.sin(elapsed * 3.5) * 0.03);
            }
          }

          if (options?.tideActive) {
            tideWaveMesh.visible = true;
            tideWaveMesh.position.z = -360 + ((elapsed * 46) % 175);
            tideWaveMesh.position.y = 1.3 + Math.sin(elapsed * 6) * 0.35;
          } else {
            tideWaveMesh.visible = true;
            tideWaveMesh.position.z = -355 + Math.sin(elapsed * 1.2) * 5;
            tideWaveMesh.position.y = 0.7 + Math.sin(elapsed * 2) * 0.2;
          }
        }

        if (zoneGroups.w4.visible) {
          for (const [lid, timer] of launcherAnimations.entries()) {
            const mesh = fireworkLauncherMeshes.get(lid);
            if (!mesh) continue;
            if (timer > 0) {
              const next = Math.max(0, timer - dt);
              launcherAnimations.set(lid, next);
              const p = next / 0.65;
              const s = 1 + Math.sin(p * Math.PI * 3) * 0.28;
              mesh.scale.set(s, 2 - s, s);
            } else {
              mesh.scale.setScalar(1 + Math.sin(elapsed * 4) * 0.03);
            }
          }
          for (let i = 0; i < w4FireworkClusters.length; i++) {
            const cluster = w4FireworkClusters[i]!;
            const pulse = 0.75 + Math.max(0, Math.sin(elapsed * 2.4 + i * 1.4)) * 0.65;
            cluster.scale.setScalar(pulse);
            cluster.rotation.y += dt * 0.8;
          }
          for (let i = 0; i < landmarks.w4PagodaRings.length; i++) {
            landmarks.w4PagodaRings[i]!.rotation.y += dt * (i % 2 === 0 ? 0.65 : -0.85);
          }
          for (let i = 0; i < landmarks.w4SkyLanterns.length; i++) {
            const lan = landmarks.w4SkyLanterns[i]!;
            const rise = (elapsed * 3.8 + i * 3.1) % 34;
            lan.position.y = 14 + rise;
            lan.rotation.y += dt * 0.4;
          }
        }

        // 更新 8 大彩蛋整活动画（0-GC）
        for (const egg of easterEggRuntimes.values()) {
          if (egg.triggerTimer > 0) {
            egg.triggerTimer = Math.max(0, egg.triggerTimer - dt);
          }
          const tp = egg.triggerTimer > 0 ? egg.triggerTimer / 2.4 : 0;
          egg.update(dt, elapsed, tp);
        }

        for (let i = 0; i < campfireFlames.length; i++) {
          const flame = campfireFlames[i]!;
          flame.scale.y = 0.85 + Math.sin(elapsed * 11 + i * 1.7) * 0.28;
          flame.rotation.y += dt * 1.8;
        }

        bossHandle.update(dt, options?.bossState);
        if (options?.topGifterName) {
          topGifterStatue.setTopGifterName(options.topGifterName);
        }
        topGifterStatue.update(dt);
        if (options?.top3Entries) {
          top3Podium.setTop3(options.top3Entries);
        }
        top3Podium.update(dt);
      },
    };
  }

  public static buildWorld(worldId: WorldId): BuiltWorldHandle {
    const config = WORLDS_CONFIG[worldId];
    const root = new THREE.Group();
    root.name = `world_${worldId}`;
    root.position.set(config.center.x, config.center.y, config.center.z);

    const iceWallMeshes = new Map<string, THREE.Group>();
    const crystalGates = new Map<string, CrystalGateHandle>();
    const worldPortalMeshes = new Map<string, WorldPortalHandle>();
    const bouncePadMeshes = new Map<string, THREE.Group>();
    const fireworkLauncherMeshes = new Map<string, THREE.Group>();
    const boostZoneMeshes: THREE.Group[] = [];
    const neonGateRings: THREE.Mesh[] = [];
    const padAnimations = new Map<string, number>();
    const launcherAnimations = new Map<string, number>();

    // 1. 地面与海面/星空基底
    this.buildTerrain(worldId, config, root);

    // 2. 世界特色场景景观（木屋彩灯/海岛椰树/赛博城堡/跨年烟花城/广场篝火与领奖台）
    let campfireFlames: THREE.Mesh[] = [];
    let tideWaveMesh: THREE.Mesh | undefined;
    let w4FireworkClusters: THREE.Group[] = [];
    let bossHandle: PlazaBossHandle | undefined;
    let topGifterStatue: TopGifterStatueHandle | undefined;
    let top3Podium: Top3PodiumHandle | undefined;
    const skyColossus = new SkyColossusHandle();
    root.add(skyColossus.root);

    if (worldId === 'w1') {
      this.buildW1Decor(root);
    } else if (worldId === 'w2') {
      tideWaveMesh = this.buildW2Decor(root);
    } else if (worldId === 'w3') {
      this.buildW3Decor(root);
    } else if (worldId === 'w4') {
      w4FireworkClusters = this.buildW4Decor(root);
    } else {
      campfireFlames = this.buildPlazaCampfire(root);
      bossHandle = new PlazaBossHandle(PLAZA_CONFIG.bossPosition, PLAZA_CONFIG.bossHeightMeters);
      root.add(bossHandle.root);

      topGifterStatue = BaseBuilder.buildTopGifterStatue(PLAZA_CONFIG.topGifterStatuePosition);
      root.add(topGifterStatue.root);

      // 中央广场 3D Top-3 领奖台（放在 PLAZA_CONFIG.podiumPosition，面向出生点玩家）
      top3Podium = BaseBuilder.buildTop3Podium(PLAZA_CONFIG.podiumPosition);
      root.add(top3Podium.root);
    }

    // 3. 高透分界水晶拱门
    for (const wall of config.iceWalls) {
      const gate = new CrystalGateHandle(worldId, wall);
      root.add(gate.root);
      iceWallMeshes.set(wall.id, gate.root);
      crystalGates.set(wall.id, gate);
    }

    // 3.5 实体 3D 下一世界传送门
    for (const portal of config.worldPortals) {
      const ph = new WorldPortalHandle(portal);
      root.add(ph.root);
      worldPortalMeshes.set(portal.id, ph);
    }

    // 4. 加速斜坡 & 旋转霓虹光门 & 赤金龙道
    for (const zone of config.boostZones) {
      const { group, spinningRing } = this.buildBoostZone(zone);
      root.add(group);
      boostZoneMeshes.push(group);
      if (spinningRing) neonGateRings.push(spinningRing);
    }

    // 5. W2 弹跳海星垫
    for (const pad of config.bouncePads) {
      const pg = this.buildBouncePad(pad);
      root.add(pg);
      bouncePadMeshes.set(pad.id, pg);
      padAnimations.set(pad.id, 0);
    }

    // 6. W4 跨年烟花炮台冲天弹射器
    for (const launcher of config.fireworkLaunchers) {
      const lg = this.buildFireworkLauncher(launcher);
      root.add(lg);
      fireworkLauncherMeshes.set(launcher.id, lg);
      launcherAnimations.set(launcher.id, 0);
    }

    // 7. 6 块玩家基地（仅 playable 世界）
    const basePlots: BasePlotHandle[] =
      worldId !== 'plaza' ? BaseBuilder.buildWorldBases(worldId, config.basePlots) : [];
    for (const plot of basePlots) {
      root.add(plot.root);
    }

    let elapsed = 0;

    return {
      worldId,
      config,
      root,
      basePlots,
      iceWallMeshes,
      crystalGates,
      worldPortalMeshes,
      bouncePadMeshes,
      fireworkLauncherMeshes,
      boostZoneMeshes,
      bossHandle,
      topGifterStatue,
      top3Podium,
      skyColossus,

      setIceWallBroken(wallId: string, broken: boolean) {
        const wg = iceWallMeshes.get(wallId);
        if (wg) {
          wg.visible = !broken;
        }
      },

      updateCrystalGateProgress(wallId: string, currentDiameter: number, requiredDiameter?: number) {
        crystalGates.get(wallId)?.updateProgress(currentDiameter, requiredDiameter);
      },

      updateWorldPortal(
        portalId: string,
        title: string,
        subtitle: string,
        unlocked: boolean,
        canAfford: boolean
      ) {
        worldPortalMeshes.get(portalId)?.updateStatus(title, subtitle, unlocked, canAfford);
      },

      setSkyColossus(
        active: boolean,
        buyerName: string,
        prestigeTier: PrestigeTier,
        heightMeters = 35,
        eventId?: ServerEventId,
        anchorZ?: number
      ) {
        skyColossus.setState(active, buyerName, prestigeTier, heightMeters, eventId, anchorZ);
      },

      triggerBouncePad(padId: string) {
        if (padAnimations.has(padId)) {
          padAnimations.set(padId, 0.55);
        }
      },

      triggerFireworkLauncher(launcherId: string) {
        if (launcherAnimations.has(launcherId)) {
          launcherAnimations.set(launcherId, 0.65);
        }
      },

      update(dt: number, options) {
        elapsed += dt;

        for (const plot of basePlots) {
          plot.update(dt);
        }
        for (const ph of worldPortalMeshes.values()) {
          ph.update(dt);
        }
        skyColossus.update(dt);

        // 霓虹加速门旋转
        for (const ring of neonGateRings) {
          ring.rotation.z += dt * 2.2;
        }

        // 弹跳垫回弹动效
        for (const [padId, timer] of padAnimations.entries()) {
          const mesh = bouncePadMeshes.get(padId);
          if (!mesh) continue;
          if (timer > 0) {
            const next = Math.max(0, timer - dt);
            padAnimations.set(padId, next);
            const p = next / 0.55;
            const sy = 1 + Math.sin(p * Math.PI * 2) * 0.45;
            mesh.scale.set(1 + (1 - sy) * 0.25, sy, 1 + (1 - sy) * 0.25);
          } else {
            mesh.scale.setScalar(1 + Math.sin(elapsed * 3.5) * 0.03);
          }
        }

        // W4 烟花炮台发射抖动与冲天星簇脉动
        for (const [lid, timer] of launcherAnimations.entries()) {
          const mesh = fireworkLauncherMeshes.get(lid);
          if (!mesh) continue;
          if (timer > 0) {
            const next = Math.max(0, timer - dt);
            launcherAnimations.set(lid, next);
            const p = next / 0.65;
            const s = 1 + Math.sin(p * Math.PI * 3) * 0.28;
            mesh.scale.set(s, 2 - s, s);
          } else {
            mesh.scale.setScalar(1 + Math.sin(elapsed * 4) * 0.03);
          }
        }
        for (let i = 0; i < w4FireworkClusters.length; i++) {
          const cluster = w4FireworkClusters[i]!;
          const pulse = 0.75 + Math.max(0, Math.sin(elapsed * 2.4 + i * 1.4)) * 0.65;
          cluster.scale.setScalar(pulse);
          cluster.rotation.y += dt * 0.8;
        }

        // W2 90秒潮汐波浪推进与退潮起伏
        if (tideWaveMesh) {
          if (options?.tideActive) {
            tideWaveMesh.visible = true;
            tideWaveMesh.position.z = -120 + ((elapsed * 48) % 210);
            tideWaveMesh.position.y = 1.3 + Math.sin(elapsed * 6) * 0.35;
          } else {
            tideWaveMesh.visible = true;
            tideWaveMesh.position.z = -142 + Math.sin(elapsed * 1.2) * 5;
            tideWaveMesh.position.y = 0.7 + Math.sin(elapsed * 2) * 0.2;
          }
        }

        // 广场篝火跳动
        for (let i = 0; i < campfireFlames.length; i++) {
          const flame = campfireFlames[i]!;
          flame.scale.y = 0.85 + Math.sin(elapsed * 11 + i * 1.7) * 0.28;
          flame.rotation.y += dt * 1.8;
        }

        if (bossHandle) {
          bossHandle.update(dt, options?.bossState);
        }
        if (topGifterStatue) {
          if (options?.topGifterName) {
            topGifterStatue.setTopGifterName(options.topGifterName);
          }
          topGifterStatue.update(dt);
        }
        if (top3Podium) {
          if (options?.top3Entries) {
            top3Podium.setTop3(options.top3Entries);
          }
          top3Podium.update(dt);
        }
      },
    };
  }

  /**
   * 创建 3 大世界高饱和食物道具网格（雪球滚动吃掉急速膨大）
   */
  public static createFoodMesh(worldId: WorldId, isGoldRain = false): THREE.Group {
    const g = new THREE.Group();
    if (isGoldRain) {
      const mat = new THREE.MeshStandardMaterial({
        color: '#facc15',
        emissive: '#f59e0b',
        emissiveIntensity: 0.9,
        metalness: 0.75,
        roughness: 0.2,
      });
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.7, 0), mat);
      star.position.y = 0.75;
      g.add(star);
      return g;
    }

    if (worldId === 'w1' || worldId === 'plaza') {
      // 拐杖糖 / 姜饼小饼干
      const cane = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.16, 1.35, 8),
        new THREE.MeshStandardMaterial({ map: this.getCandyTex(), roughness: 0.4 })
      );
      cane.position.y = 0.7;
      cane.rotation.z = 0.2;
      const hook = new THREE.Mesh(
        new THREE.TorusGeometry(0.24, 0.14, 6, 12, Math.PI),
        new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.4 })
      );
      hook.position.set(0.1, 1.32, 0);
      hook.rotation.z = -0.2;
      g.add(cane, hook);
    } else if (worldId === 'w2') {
      // 热带金菠萝 / 椰果糖
      const body = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.52, 0),
        new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#eab308', emissiveIntensity: 0.25 })
      );
      body.position.y = 0.55;
      const leaf = new THREE.Mesh(
        new THREE.ConeGeometry(0.35, 0.55, 5),
        new THREE.MeshStandardMaterial({ color: '#22c55e' })
      );
      leaf.position.y = 1.15;
      g.add(body, leaf);
    } else if (worldId === 'w3') {
      // W3 霓虹能量糖果核心
      const crystal = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.6, 0),
        new THREE.MeshStandardMaterial({
          color: '#22d3ee',
          emissive: '#e879f9',
          emissiveIntensity: 0.9,
          roughness: 0.15,
        })
      );
      crystal.position.y = 0.72;
      g.add(crystal);
    } else {
      // W4 跨年发光金元宝
      const ingotMat = new THREE.MeshStandardMaterial({
        color: '#facc15',
        emissive: '#f59e0b',
        emissiveIntensity: 0.75,
        metalness: 0.85,
        roughness: 0.18,
      });
      const boat = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.38, 0.58), ingotMat);
      boat.position.y = 0.45;
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), ingotMat);
      dome.position.y = 0.72;
      g.add(boat, dome);
    }
    return g;
  }

  // --------------------------------------------------------------------------
  // 内部场景构建细节
  // --------------------------------------------------------------------------

  private static buildTerrain(worldId: WorldId, config: WorldConfig, root: THREE.Group): void {
    const w = config.boundsHalfSize.x * 2;
    const d = config.boundsHalfSize.z * 2;

    if (worldId === 'w3') {
      const mat = new THREE.MeshStandardMaterial({
        map: this.getCyberGridTex(),
        roughness: 0.35,
        metalness: 0.35,
      });
      const floor = new THREE.Mesh(new THREE.BoxGeometry(w, 2, d), mat);
      floor.position.y = -1;
      floor.receiveShadow = true;
      root.add(floor);

      // 赛博边缘霓虹护栏线
      const railMat = new THREE.MeshStandardMaterial({
        color: '#22d3ee',
        emissive: '#22d3ee',
        emissiveIntensity: 1.1,
      });
      const railL = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.4, d), railMat);
      railL.position.set(-w / 2, 0.7, 0);
      const railR = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.4, d), railMat);
      railR.position.set(w / 2, 0.7, 0);
      root.add(railL, railR);
      return;
    }

    if (worldId === 'w4') {
      const mat = new THREE.MeshStandardMaterial({
        map: this.getW4MosaicTex(),
        roughness: 0.55,
        metalness: 0.18,
      });
      const floor = new THREE.Mesh(new THREE.BoxGeometry(w, 2, d), mat);
      floor.position.y = -1;
      floor.receiveShadow = true;
      root.add(floor);

      const goldRailMat = new THREE.MeshStandardMaterial({
        color: '#facc15',
        emissive: '#f59e0b',
        emissiveIntensity: 0.8,
        metalness: 0.7,
        roughness: 0.25,
      });
      const railL = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.5, d), goldRailMat);
      railL.position.set(-w / 2, 0.75, 0);
      const railR = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.5, d), goldRailMat);
      railR.position.set(w / 2, 0.75, 0);
      root.add(railL, railR);
      return;
    }

    if (worldId === 'plaza') {
      const mosaicMat = new THREE.MeshStandardMaterial({
        map: this.getPlazaMosaicTex(),
        roughness: 0.72,
      });
      const floor = new THREE.Mesh(new THREE.BoxGeometry(w, 2, d), mosaicMat);
      floor.position.y = -1;
      floor.receiveShadow = true;
      root.add(floor);

      // 广场周边节庆红金石砖圈 + 圣诞灯柱 + 堆叠礼盒装饰
      const curbMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.55 });
      const goldTrimMat = new THREE.MeshStandardMaterial({
        color: '#facc15',
        emissive: '#f59e0b',
        emissiveIntensity: 0.35,
        roughness: 0.3,
      });
      const outerCurb = new THREE.Mesh(new THREE.TorusGeometry(68, 0.9, 8, 48), curbMat);
      outerCurb.rotation.x = Math.PI / 2;
      outerCurb.position.y = 0.2;
      const innerCurb = new THREE.Mesh(new THREE.TorusGeometry(34, 0.6, 8, 36), goldTrimMat);
      innerCurb.rotation.x = Math.PI / 2;
      innerCurb.position.y = 0.15;
      root.add(outerCurb, innerCurb);

      const postCandyMat = new THREE.MeshStandardMaterial({ map: this.getCandyTex(), roughness: 0.45 });
      const lampGlowMat = new THREE.MeshStandardMaterial({
        color: '#fef08a',
        emissive: '#f59e0b',
        emissiveIntensity: 1.5,
      });
      const giftColors = ['#ef4444', '#22c55e', '#38bdf8', '#facc15', '#e879f9'];
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2 + Math.PI / 8;
        const lx = Math.cos(ang) * 62;
        const lz = Math.sin(ang) * 62;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 8.5, 8), postCandyMat);
        post.position.set(lx, 4.25, lz);
        const lantern = new THREE.Mesh(new THREE.SphereGeometry(1.1, 10, 8), lampGlowMat);
        lantern.position.set(lx, 8.8, lz);
        root.add(post, lantern);

        // 灯柱旁堆放节日礼盒堆
        for (let g = 0; g < 2; g++) {
          const box = new THREE.Mesh(
            new THREE.BoxGeometry(2.0 - g * 0.5, 1.8 - g * 0.4, 2.0 - g * 0.5),
            new THREE.MeshStandardMaterial({ color: giftColors[(i + g) % giftColors.length]! })
          );
          box.position.set(lx + (g === 0 ? 2.4 : -2.2), 0.9 - g * 0.2, lz + 1.5);
          box.rotation.y = ang + g * 0.5;
          root.add(box);
        }
      }
      return;
    }

    const groundMat = new THREE.MeshStandardMaterial({
      color: config.lighting.groundColor,
      roughness: worldId === 'w2' ? 0.85 : 0.75,
    });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(w, 2, d), groundMat);
    floor.position.y = -1;
    floor.receiveShadow = true;
    root.add(floor);

    if (worldId === 'w2') {
      // 四周环绕的碧蓝海洋
      const seaMat = new THREE.MeshStandardMaterial({
        color: '#06b6d4',
        emissive: '#0284c7',
        emissiveIntensity: 0.28,
        roughness: 0.18,
        metalness: 0.15,
      });
      const ocean = new THREE.Mesh(new THREE.PlaneGeometry(w + 420, d + 420), seaMat);
      ocean.rotation.x = -Math.PI / 2;
      ocean.position.y = -0.35;
      root.add(ocean);
    }
  }

  private static buildW1Decor(root: THREE.Group): void {
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.8 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.65 });
    const snowMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 });
    const candyMat = new THREE.MeshStandardMaterial({ map: this.getCandyTex(), roughness: 0.4 });
    const redMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.45 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#f59e0b',
      emissiveIntensity: 1.1,
    });
    const warmLampMat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#f59e0b',
      emissiveIntensity: 1.5,
    });
    const lampPostMat = new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.75 });

    // V2 两侧雪松林、巨型拐杖糖与暖黄路灯（移除长木栅栏，并外移至 x=±138 避开 6 块基地）
    for (let i = -125; i <= 115; i += 28) {
      for (const side of [-1, 1] as const) {
        const x = side * 140;
        const z = i;
        if (Math.abs(i) % 56 === 0) {
          // 拐杖糖巨柱
          const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 11, 10), candyMat);
          stick.position.set(x, 5.5, z);
          const crook = new THREE.Mesh(new THREE.TorusGeometry(1.8, 0.85, 8, 16, Math.PI), redMat);
          crook.position.set(x - side * 1.8, 11, z);
          root.add(stick, crook);
        } else {
          const tree = new THREE.Group();
          tree.position.set(x, 0, z);
          const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.2, 3.2, 7), trunkMat);
          trunk.position.y = 1.6;
          const c1 = new THREE.Mesh(new THREE.ConeGeometry(4.6, 5.5, 7), leafMat);
          c1.position.y = 5.2;
          const c2 = new THREE.Mesh(new THREE.ConeGeometry(3.4, 4.6, 7), leafMat);
          c2.position.y = 8.4;
          const cap = new THREE.Mesh(new THREE.ConeGeometry(2.0, 2.4, 7), snowMat);
          cap.position.y = 9.9;
          tree.add(trunk, c1, c2, cap);
          root.add(tree);
        }

        // 外侧暖黄路灯柱（不设连续木栅栏）
        const postX = side * 132;
        const lampPost = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.35, 6.2, 8), lampPostMat);
        lampPost.position.set(postX, 3.1, z);
        const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.75, 8, 6), warmLampMat);
        lantern.position.set(postX, 6.4, z);
        root.add(lampPost, lantern);
      }
    }

    // 跨赛道拐杖糖圣诞拱门（25m 与 75m 处）
    for (const archZ of [62, -28]) {
      const arch = new THREE.Group();
      arch.position.set(0, 0, archZ);
      for (const side of [-1, 1] as const) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.2, 14, 10), candyMat);
        col.position.set(side * 22, 7, 0);
        arch.add(col);
      }
      const beam = new THREE.Mesh(new THREE.TorusGeometry(22, 1.1, 8, 24, Math.PI), candyMat);
      beam.position.set(0, 14, 0);
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(2.4, 0), goldMat);
      star.position.set(0, 36.5, 0);
      arch.add(beam, star);
      root.add(arch);
    }

    // 发光里程标牌（25m / 50m / 100m）
    const milestones: Array<{ z: number; label: string }> = [
      { z: 58, label: '🚩 25m 雪坡冲刺区' },
      { z: -12, label: '❄️ 50m 中区宝藏带' },
      { z: -92, label: '🐉 100m 深区神龙领地' },
    ];
    for (const ms of milestones) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.4, 6.5, 8), candyMat);
      post.position.set(-24, 3.25, ms.z);
      const badge = createWallBadgeSprite(ms.label, '#38bdf8');
      badge.scale.set(11, 2.8, 1);
      badge.position.set(-24, 7.8, ms.z);
      root.add(post, badge);
    }

    // 可爱呆萌雪人守卫
    const carrotMat = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.5 });
    const coalMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.3 });
    for (const [sx, sz] of [
      [-23, 74],
      [21, 56],
      [-24, -22],
      [24, -22],
    ] as const) {
      const sm = new THREE.Group();
      sm.position.set(sx, 0, sz);
      const b1 = new THREE.Mesh(new THREE.SphereGeometry(1.7, 10, 8), snowMat);
      b1.position.y = 1.5;
      const b2 = new THREE.Mesh(new THREE.SphereGeometry(1.25, 10, 8), snowMat);
      b2.position.y = 3.5;
      const b3 = new THREE.Mesh(new THREE.SphereGeometry(0.9, 10, 8), snowMat);
      b3.position.y = 5.1;
      const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.25, 6, 14), redMat);
      scarf.rotation.x = Math.PI / 2;
      scarf.position.y = 4.25;
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.75, 6), carrotMat);
      nose.rotation.x = Math.PI / 2;
      nose.position.set(0, 5.1, 1.0);
      const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.16, 10), coalMat);
      hatBrim.position.y = 5.95;
      const hatTop = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.72, 1.0, 10), coalMat);
      hatTop.position.y = 6.5;
      sm.add(b1, b2, b3, scarf, nose, hatBrim, hatTop);
      root.add(sm);
    }

    // 北侧终点雪山峰
    for (let i = -90; i <= 90; i += 45) {
      const peak = new THREE.Mesh(new THREE.ConeGeometry(22, 34, 6), snowMat);
      peak.position.set(i, 16, -155);
      root.add(peak);
    }
  }

  private static buildW2Decor(root: THREE.Group): THREE.Mesh {
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.75 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.55 });
    const bulbColors = ['#facc15', '#f43f5e', '#38bdf8', '#e879f9'];
    const umbrellaColors = ['#ef4444', '#06b6d4', '#facc15', '#ec4899'];

    for (let i = -120; i <= 105; i += 32) {
      for (const side of [-1, 1] as const) {
        const palm = new THREE.Group();
        palm.position.set(side * 140, 0, i);
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.05, 11, 8), trunkMat);
        trunk.position.y = 5.4;
        trunk.rotation.z = side * 0.14;
        palm.add(trunk);

        const topPos = new THREE.Vector3(-side * 0.8, 10.6, 0);
        for (let f = 0; f < 5; f++) {
          const ang = (f / 5) * Math.PI * 2;
          const frond = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.25, 5.2), leafMat);
          frond.position.set(
            topPos.x + Math.cos(ang) * 2.2,
            topPos.y,
            topPos.z + Math.sin(ang) * 2.2
          );
          frond.rotation.y = -ang + Math.PI / 2;
          frond.rotation.x = 0.28;
          palm.add(frond);
        }

        // 椰树缠绕圣诞彩灯球
        for (let b = 0; b < 4; b++) {
          const col = bulbColors[b % bulbColors.length]!;
          const bulb = new THREE.Mesh(
            new THREE.SphereGeometry(0.45, 8, 6),
            new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.2 })
          );
          bulb.position.set(topPos.x + Math.cos(b * 1.5) * 1.3, 9.4 - b * 1.5, Math.sin(b * 1.5) * 1.3);
          palm.add(bulb);
        }
        root.add(palm);

        // 沙滩太阳伞 + 热带度假小屋（外移至 x=±133 避开基地）
        if (Math.abs(i) % 64 === 0) {
          const cabana = new THREE.Group();
          cabana.position.set(side * 133, 0, i + 12);
          const hut = new THREE.Mesh(
            new THREE.BoxGeometry(7.2, 4.4, 6.2),
            new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.75 })
          );
          hut.position.y = 2.2;
          const thatch = new THREE.Mesh(
            new THREE.ConeGeometry(6.4, 3.2, 6),
            new THREE.MeshStandardMaterial({ color: '#fde047', roughness: 0.8 })
          );
          thatch.position.y = 5.8;
          cabana.add(hut, thatch);
          root.add(cabana);
        } else {
          const umbrella = new THREE.Group();
          umbrella.position.set(side * 131, 0, i + 10);
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 4.8, 6), trunkMat);
          pole.position.y = 2.4;
          const canopy = new THREE.Mesh(
            new THREE.ConeGeometry(3.2, 1.4, 8),
            new THREE.MeshStandardMaterial({ color: umbrellaColors[Math.abs(i) % umbrellaColors.length]! })
          );
          canopy.position.y = 4.9;
          umbrella.add(pole, canopy);
          root.add(umbrella);
        }
      }
    }

    // 90秒潮汐海浪模型（主浪+白色浪花冠）
    const waveMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0ea5e9',
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.76,
      roughness: 0.15,
    });
    const tideWave = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.8, 220, 12), waveMat);
    tideWave.rotation.z = Math.PI / 2;
    tideWave.position.set(0, 0.8, -140);
    const foam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, 1.8, 220, 10),
      new THREE.MeshStandardMaterial({ color: '#f0f9ff', emissive: '#bae6fd', emissiveIntensity: 0.4 })
    );
    foam.position.set(0, 2.2, 1.8);
    tideWave.add(foam);
    root.add(tideWave);
    return tideWave;
  }

  private static buildW3Decor(root: THREE.Group): void {
    // 悬浮陨石 + 彩色玩具积木城堡 + 全息圣诞树
    const rockMat = new THREE.MeshStandardMaterial({ color: '#4c1d95', roughness: 0.65 });
    const castleColors = ['#f43f5e', '#facc15', '#22d3ee', '#a855f7'];
    const holoTreeMat = new THREE.MeshStandardMaterial({
      color: '#22d3ee',
      emissive: '#38bdf8',
      emissiveIntensity: 1.0,
      wireframe: true,
    });
    const holoStarMat = new THREE.MeshStandardMaterial({
      color: '#e879f9',
      emissive: '#e879f9',
      emissiveIntensity: 1.5,
    });

    for (let i = 0; i < 10; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const z = -125 + Math.floor(i / 2) * 52;
      const asteroid = new THREE.Mesh(new THREE.DodecahedronGeometry(4.5 + (i % 3) * 2.2, 0), rockMat);
      asteroid.position.set(side * 154, 12 + (i % 4) * 5, z);
      root.add(asteroid);

      // 赛博全息圣诞树（外移至 x=±138 避开基地）
      if (i % 2 === 0) {
        for (const s of [-1, 1] as const) {
          const holoTree = new THREE.Group();
          holoTree.position.set(s * 138, 0, z);
          const c1 = new THREE.Mesh(new THREE.ConeGeometry(4.8, 7.5, 8), holoTreeMat);
          c1.position.y = 4.2;
          const c2 = new THREE.Mesh(new THREE.ConeGeometry(3.5, 6.0, 8), holoTreeMat);
          c2.position.y = 8.8;
          const star = new THREE.Mesh(new THREE.OctahedronGeometry(1.1, 0), holoStarMat);
          star.position.y = 12.6;
          holoTree.add(c1, c2, star);
          root.add(holoTree);
        }
      }
    }

    // 深区终极赛博玩具城堡
    const castle = new THREE.Group();
    castle.position.set(0, 0, -142);
    for (let t = -2; t <= 2; t++) {
      const col = castleColors[Math.abs(t) % castleColors.length]!;
      const towerMat = new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 0.35,
        roughness: 0.3,
      });
      const h = t === 0 ? 34 : 22;
      const tower = new THREE.Mesh(new THREE.BoxGeometry(10, h, 10), towerMat);
      tower.position.set(t * 22, h / 2, 0);
      const spire = new THREE.Mesh(new THREE.ConeGeometry(7.2, 10, 6), towerMat);
      spire.position.set(t * 22, h + 5, 0);
      castle.add(tower, spire);
    }
    root.add(castle);
  }

  private static buildPlazaCampfire(root: THREE.Group): THREE.Mesh[] {
    const flames: THREE.Mesh[] = [];
    const pos = PLAZA_CONFIG.campfirePosition;
    const g = new THREE.Group();
    g.position.set(pos.x, pos.y, pos.z);

    // 16m 暖心挂机篝火圈
    const ringMat = new THREE.MeshStandardMaterial({
      color: '#fb923c',
      emissive: '#f97316',
      emissiveIntensity: 0.9,
      transparent: true,
      opacity: 0.72,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(PLAZA_CONFIG.campfireRadius, 0.35, 8, 48), ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.25;
    g.add(ring);

    // 石砌篝火炉圈 + 炭火红光核心
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.85 });
    for (let s = 0; s < 10; s++) {
      const ang = (s / 10) * Math.PI * 2;
      const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.85, 0), stoneMat);
      stone.position.set(Math.cos(ang) * 3.1, 0.45, Math.sin(ang) * 3.1);
      g.add(stone);
    }
    const emberCore = new THREE.Mesh(
      new THREE.CylinderGeometry(2.2, 2.6, 0.45, 12),
      new THREE.MeshStandardMaterial({ color: '#dc2626', emissive: '#f97316', emissiveIntensity: 1.4 })
    );
    emberCore.position.y = 0.22;
    g.add(emberCore);

    const logMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.85 });
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.48, 5.2, 7), logMat);
      log.position.set(Math.cos(ang) * 1.4, 0.55, Math.sin(ang) * 1.4);
      log.rotation.z = Math.PI / 2.3;
      log.rotation.y = ang;
      g.add(log);

      const bench = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.75, 1.3), logMat);
      bench.position.set(Math.cos(ang) * 7.2, 0.38, Math.sin(ang) * 7.2);
      bench.rotation.y = -ang + Math.PI / 2;
      g.add(bench);
    }

    const flameColors = ['#ef4444', '#f97316', '#facc15'];
    for (let i = 0; i < 4; i++) {
      const col = flameColors[i % flameColors.length]!;
      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(1.75 - i * 0.28, 5.2 - i * 0.65, 6),
        new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.55 })
      );
      flame.position.set(((i % 3) - 1) * 0.55, 2.5 - i * 0.15, (i === 3 ? 0.4 : 0));
      g.add(flame);
      flames.push(flame);
    }

    root.add(g);
    return flames;
  }

  private static buildBoostZone(zone: SpeedBoostZoneConfig): {
    group: THREE.Group;
    spinningRing?: THREE.Mesh;
  } {
    const group = new THREE.Group();
    group.name = `boost_${zone.id}`;
    group.position.set(zone.position.x, zone.position.y, zone.position.z);
    group.rotation.y = zone.rotationY;

    if (zone.kind === 'neon_gate') {
      const ringMat = new THREE.MeshStandardMaterial({
        color: '#22d3ee',
        emissive: '#e879f9',
        emissiveIntensity: 1.35,
        roughness: 0.15,
      });
      const outer = new THREE.Mesh(
        new THREE.TorusGeometry(zone.size.x * 0.48, 0.75, 8, 28),
        ringMat
      );
      outer.position.y = zone.size.y * 0.5;
      const inner = new THREE.Mesh(
        new THREE.TorusGeometry(zone.size.x * 0.34, 0.45, 6, 16),
        new THREE.MeshStandardMaterial({
          color: '#facc15',
          emissive: '#facc15',
          emissiveIntensity: 1.2,
        })
      );
      inner.position.y = zone.size.y * 0.5;
      group.add(outer, inner);
      return { group, spinningRing: inner };
    }

    // W1 / W2 / W4 发光斜坡加速带（W4 为赤金龙道）
    const isDragonRamp = zone.kind === 'dragon_ramp';
    const rampMat = new THREE.MeshStandardMaterial({
      color: isDragonRamp ? '#ef4444' : '#38bdf8',
      emissive: isDragonRamp ? '#f59e0b' : '#0ea5e9',
      emissiveIntensity: isDragonRamp ? 0.75 : 0.55,
      transparent: true,
      opacity: 0.85,
      roughness: 0.25,
    });
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(zone.size.x, 0.4, zone.size.z), rampMat);
    group.add(ramp);

    // 箭头指示灯条
    const arrowMat = new THREE.MeshStandardMaterial({
      color: '#fde047',
      emissive: '#facc15',
      emissiveIntensity: 1.2,
    });
    for (let z = -zone.size.z * 0.32; z <= zone.size.z * 0.32; z += 11) {
      const chevron = new THREE.Mesh(new THREE.ConeGeometry(3.2, 4.5, 3), arrowMat);
      chevron.rotation.x = -Math.PI / 2;
      chevron.position.set(0, 0.4, z);
      group.add(chevron);
    }

    return { group };
  }

  private static buildW4Decor(root: THREE.Group): THREE.Group[] {
    const clusters: THREE.Group[] = [];
    const pillarRedMat = new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.45 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#f59e0b',
      emissiveIntensity: 0.75,
      metalness: 0.78,
      roughness: 0.2,
    });
    const lanternMat = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#fb7185',
      emissiveIntensity: 1.4,
    });

    // 两侧鎏金红柱与大红灯笼串（外移至 x=±138 避开基地）
    for (let z = -125; z <= 115; z += 30) {
      for (const side of [-1, 1] as const) {
        const x = side * 138;
        const col = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.35, 13, 10), pillarRedMat);
        col.position.set(x, 6.5, z);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 1.4, 1.4, 8), goldMat);
        cap.position.set(x, 13.4, z);
        const lantern = new THREE.Mesh(new THREE.SphereGeometry(1.6, 10, 8), lanternMat);
        lantern.position.set(x - side * 2.5, 11.2, z);
        root.add(col, cap, lantern);
      }
    }

    // 跨赛道红金灯笼拱门
    for (const archZ of [58, -32]) {
      const arch = new THREE.Group();
      arch.position.set(0, 0, archZ);
      for (const side of [-1, 1] as const) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.4, 15, 10), pillarRedMat);
        col.position.set(side * 24, 7.5, 0);
        arch.add(col);
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(52, 2.2, 2.6), pillarRedMat);
      beam.position.set(0, 15.5, 0);
      const goldTrim = new THREE.Mesh(new THREE.BoxGeometry(54, 0.7, 3.0), goldMat);
      goldTrim.position.set(0, 16.8, 0);
      arch.add(beam, goldTrim);

      for (let lx = -16; lx <= 16; lx += 8) {
        const lan = new THREE.Mesh(new THREE.SphereGeometry(1.15, 8, 6), lanternMat);
        lan.position.set(lx, 13.4, 0);
        arch.add(lan);
      }
      root.add(arch);
    }

    // 深区震撼 `2027 🎆 HAPPY NEW YEAR!` 霓虹倒计时大门
    const gate = new THREE.Group();
    gate.position.set(0, 0, -112);
    for (const side of [-1, 1] as const) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.0, 22, 10), pillarRedMat);
      p.position.set(side * 22, 11, 0);
      const topIngot = new THREE.Mesh(new THREE.OctahedronGeometry(2.6, 0), goldMat);
      topIngot.position.set(side * 22, 23.5, 0);
      gate.add(p, topIngot);
    }
    const banner2027 = createCountdown2027Sprite();
    banner2027.position.set(0, 21, 0);
    gate.add(banner2027);
    root.add(gate);

    // 空中烟花绽放光簇（update 中循环绽放脉动）
    const fwColors = ['#facc15', '#f43f5e', '#38bdf8', '#e879f9', '#4ade80'];
    for (let c = 0; c < 6; c++) {
      const cluster = new THREE.Group();
      cluster.position.set(-75 + c * 30, 34 + (c % 2) * 10, -90 + (c % 3) * 45);
      const col = fwColors[c % fwColors.length]!;
      const mat = new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 1.7,
      });
      for (let s = 0; s < 10; s++) {
        const phi = Math.acos(1 - (2 * (s + 0.5)) / 10);
        const theta = s * 2.4;
        const spark = new THREE.Mesh(new THREE.OctahedronGeometry(0.9, 0), mat);
        spark.position.set(
          Math.sin(phi) * Math.cos(theta) * 5.2,
          Math.cos(phi) * 5.2,
          Math.sin(phi) * Math.sin(theta) * 5.2
        );
        cluster.add(spark);
      }
      root.add(cluster);
      clusters.push(cluster);
    }

    // W4 东西外翼远景（x=±112..±152）：跨年红金重檐宝塔 + 外翼大红灯笼柱阵
    for (let i = 0; i < 4; i++) {
      const z = -755 + i * 52;
      for (const side of [-1, 1] as const) {
        const px = side * (126 + (i % 2) * 16);
        const pagoda = new THREE.Group();
        pagoda.position.set(px, 0, z);
        for (let tier = 0; tier < 3; tier++) {
          const w = 11 - tier * 2.4;
          const h = 7.5 - tier * 1.1;
          const baseY = tier * 7.2;
          const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), pillarRedMat);
          wall.position.y = baseY + h * 0.5;
          const eave = new THREE.Mesh(new THREE.ConeGeometry(w * 0.92, 3.2, 4), goldMat);
          eave.position.y = baseY + h + 1.4;
          eave.rotation.y = Math.PI / 4;
          pagoda.add(wall, eave);
        }
        const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.75, 5.5, 8), goldMat);
        spire.position.y = 24.5;
        pagoda.add(spire);
        root.add(pagoda);

        // 外翼大红灯笼礼柱
        const outerPost = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.3, 15, 8), pillarRedMat);
        outerPost.position.set(side * 110, 7.5, z + 22);
        const outerLantern = new THREE.Mesh(new THREE.SphereGeometry(2.1, 10, 8), lanternMat);
        outerLantern.position.set(side * 110, 16.5, z + 22);
        root.add(outerPost, outerLantern);
      }
    }

    return clusters;
  }

  private static buildFireworkLauncher(launcher: FireworkLauncherConfig): THREE.Group {
    const g = new THREE.Group();
    g.name = `firework_launcher_${launcher.id}`;
    g.position.set(launcher.position.x, launcher.position.y, launcher.position.z);

    const redMat = new THREE.MeshStandardMaterial({
      color: '#dc2626',
      emissive: '#991b1b',
      emissiveIntensity: 0.35,
      roughness: 0.35,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#f59e0b',
      emissiveIntensity: 0.9,
      metalness: 0.75,
      roughness: 0.2,
    });
    const cyanMat = new THREE.MeshStandardMaterial({
      color: '#22d3ee',
      emissive: '#38bdf8',
      emissiveIntensity: 1.2,
    });

    const baseRing = new THREE.Mesh(
      new THREE.CylinderGeometry(launcher.radius, launcher.radius * 1.12, 0.7, 16),
      redMat
    );
    baseRing.position.y = 0.35;
    const goldHalo = new THREE.Mesh(new THREE.TorusGeometry(launcher.radius * 0.92, 0.22, 8, 28), goldMat);
    goldHalo.rotation.x = Math.PI / 2;
    goldHalo.position.y = 0.72;

    // 烟花炮筒阵列（中心大炮+4根外环火箭筒）
    const mainBarrel = new THREE.Mesh(
      new THREE.CylinderGeometry(launcher.radius * 0.26, launcher.radius * 0.32, 2.4, 12),
      goldMat
    );
    mainBarrel.position.y = 1.4;
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(launcher.radius * 0.22, 8, 6), cyanMat);
    muzzle.position.y = 2.65;
    g.add(baseRing, goldHalo, mainBarrel, muzzle);

    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const rDist = launcher.radius * 0.56;
      const rocket = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.45, 1.5, 8), redMat);
      rocket.position.set(Math.cos(ang) * rDist, 1.0, Math.sin(ang) * rDist);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.8, 8), goldMat);
      cone.position.set(Math.cos(ang) * rDist, 2.0, Math.sin(ang) * rDist);
      g.add(rocket, cone);
    }

    return g;
  }

  // --------------------------------------------------------------------------
  // Plan 1 一体化大陆分区搭建细节（零 Z-fighting 重叠）
  // --------------------------------------------------------------------------

  private static buildSouthAvenueFloorAndProps(root: THREE.Group): void {
    const minX = UNIFIED_WORLD_BOUNDS.minX - 10; // -135
    const maxX = UNIFIED_WORLD_BOUNDS.maxX; // +145
    const width = maxX - minX; // 280
    const centerX = (minX + maxX) * 0.5; // +5
    const minZ = 25;
    const maxZ = 160;
    const depth = maxZ - minZ; // 135
    const centerZ = (minZ + maxZ) * 0.5; // 92.5

    const mosaicMat = new THREE.MeshStandardMaterial({
      map: this.getPlazaMosaicTex(),
      roughness: 0.72,
    });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(width, 2, depth), mosaicMat);
    floor.position.set(centerX, -1, centerZ);
    floor.receiveShadow = true;
    root.add(floor);

    // 中央金色“6 人神兽炫耀大道”红金菱格织纹地毯跑道（y 抬高 + polygonOffset 严格零 Z-fighting）
    const carpetMat = new THREE.MeshStandardMaterial({
      map: this.getWovenCarpetTex(),
      roughness: 0.55,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const runway = new THREE.Mesh(new THREE.BoxGeometry(22, 0.06, 122), carpetMat);
    runway.position.set(0, 0.04, 86);
    const goldBorderMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#f59e0b',
      emissiveIntensity: 0.45,
      metalness: 0.65,
      roughness: 0.25,
    });
    for (const side of [-1, 1] as const) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 122), goldBorderMat);
      strip.position.set(side * 11.4, 0.05, 86);
      root.add(strip);
    }
    root.add(runway);

    // 炫耀大道拐杖糖拱门 + 悬垂暖黄彩色灯串（z = 92 / 60 / 30，高净空 16.5m 绝不撞基地或巨球）
    const candyMat = new THREE.MeshStandardMaterial({ map: this.getCandyTex(), roughness: 0.42 });
    const garlandBulbMats = [
      new THREE.MeshStandardMaterial({ color: '#fde047', emissive: '#facc15', emissiveIntensity: 1.5 }),
      new THREE.MeshStandardMaterial({ color: '#fb7185', emissive: '#f43f5e', emissiveIntensity: 1.4 }),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#22d3ee', emissiveIntensity: 1.4 }),
    ];
    const sharedPillarGeo = new THREE.CylinderGeometry(0.95, 1.15, 16, 10);
    const sharedArchGeo = new THREE.TorusGeometry(14.5, 0.95, 8, 24, Math.PI);
    const sharedBulbGeo = new THREE.SphereGeometry(0.58, 8, 6);
    for (const archZ of [92, 60, 30]) {
      for (const side of [-1, 1] as const) {
        const post = new THREE.Mesh(sharedPillarGeo, candyMat);
        post.position.set(side * 14.5, 8, archZ);
        root.add(post);
      }
      const bow = new THREE.Mesh(sharedArchGeo, candyMat);
      bow.position.set(0, 16, archZ);
      root.add(bow);

      // 拱门内缘悬垂彩灯串
      for (let b = -4; b <= 4; b++) {
        const bx = b * 3.1;
        const sag = (1 - (b * b) / 20) * 1.4;
        const bulb = new THREE.Mesh(sharedBulbGeo, garlandBulbMats[Math.abs(b) % garlandBulbMats.length]!);
        bulb.position.set(bx, 15.6 + sag, archZ);
        root.add(bulb);
      }
    }

    // 东西翼导引牌与北上赛道门牌
    const northSign = createMutableBadgeSprite(
      '❄️ 冰雪奇缘滚球赛道 ↑',
      '一直向北冲刺：W1 → W2 → W3 → W4',
      '#38bdf8',
      15,
      3.8
    );
    northSign.sprite.position.set(0, 8.2, 26);
    root.add(northSign.sprite);

    const westSign = createMutableBadgeSprite(
      '🔥 温暖篝火挂机圈 ←',
      '靠近每分钟双倍收益+抽奖券',
      '#fb923c',
      12.5,
      3.2
    );
    westSign.sprite.position.set(-56, 6.2, 82);
    root.add(westSign.sprite);

    const eastSign = createMutableBadgeSprite(
      '🏆 领奖台 & 50m年兽Boss →',
      '撞爆Boss拿全服狂欢钻石',
      '#facc15',
      12.5,
      3.2
    );
    eastSign.sprite.position.set(58, 6.2, 66);
    root.add(eastSign.sprite);

    // 大道外沿圣诞灯柱 + 横向彩灯串
    const lampMat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#f59e0b',
      emissiveIntensity: 1.45,
    });
    const postZList = [34, 68, 102, 136];
    for (let zi = 0; zi < postZList.length; zi++) {
      const z = postZList[zi]!;
      for (const x of [-126, 136]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 8.2, 8), candyMat);
        post.position.set(x, 4.1, z);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(1.05, 10, 8), lampMat);
        bulb.position.set(x, 8.5, z);
        root.add(post, bulb);
        if (zi < postZList.length - 1) {
          const nextZ = postZList[zi + 1]!;
          for (let g = 1; g <= 3; g++) {
            const gz = THREE.MathUtils.lerp(z, nextZ, g / 4);
            const gBulb = new THREE.Mesh(
              sharedBulbGeo,
              garlandBulbMats[(zi + g) % garlandBulbMats.length]!
            );
            gBulb.position.set(x, 7.8 - Math.sin((g / 4) * Math.PI) * 1.1, gz);
            root.add(gBulb);
          }
        }
      }
    }

    // 南端广场边缘暖光姜饼小屋群（严守安全坐标，零碰撞基地/彩蛋）
    const gingerMat = new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.65 });
    const icingMat = new THREE.MeshStandardMaterial({ color: '#fffdf8', roughness: 0.45 });
    const winMat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#f59e0b',
      emissiveIntensity: 1.5,
    });
    const roofRedMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.45 });
    for (const [cx, cz, rotY] of [
      [-118, 134, 0.42],
      [122, 134, -0.42],
      [124, 18, -0.7],
    ] as const) {
      const house = new THREE.Group();
      house.position.set(cx, 0, cz);
      house.rotation.y = rotY;
      const body = new THREE.Mesh(new THREE.BoxGeometry(10, 7.2, 9), gingerMat);
      body.position.y = 3.6;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(8.2, 5.2, 4), roofRedMat);
      roof.position.y = 9.7;
      roof.rotation.y = Math.PI / 4;
      const snowCap = new THREE.Mesh(new THREE.ConeGeometry(7.2, 2.2, 4), icingMat);
      snowCap.position.y = 11.4;
      snowCap.rotation.y = Math.PI / 4;
      const door = new THREE.Mesh(new THREE.BoxGeometry(2.4, 4.0, 0.4), candyMat);
      door.position.set(0, 2.0, 4.55);
      const winL = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.8, 0.35), winMat);
      winL.position.set(-2.8, 4.4, 4.55);
      const winR = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.8, 0.35), winMat);
      winR.position.set(2.8, 4.4, 4.55);
      house.add(body, roof, snowCap, door, winL, winR);
      root.add(house);
    }
  }

  private static buildUnifiedPlazaAccents(root: THREE.Group): void {
    const bossPos = PLAZA_CONFIG.bossPosition;
    const bossStage = new THREE.Mesh(
      new THREE.CylinderGeometry(24, 25, 0.08, 36),
      new THREE.MeshStandardMaterial({
        color: '#e11d48',
        emissive: '#fb7185',
        emissiveIntensity: 0.25,
        roughness: 0.4,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    bossStage.position.set(bossPos.x, 0.05, bossPos.z);
    root.add(bossStage);

    const campPos = PLAZA_CONFIG.campfirePosition;
    const campPad = new THREE.Mesh(
      new THREE.CylinderGeometry(PLAZA_CONFIG.campfireRadius + 2, PLAZA_CONFIG.campfireRadius + 3, 0.08, 36),
      new THREE.MeshStandardMaterial({
        color: '#fef3c7',
        emissive: '#fb923c',
        emissiveIntensity: 0.18,
        roughness: 0.6,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    campPad.position.set(campPos.x, 0.05, campPos.z);
    root.add(campPad);
  }

  private static buildUnifiedW1Zone(root: THREE.Group, landmarks: AnimatedLandmarksState): void {
    // z ∈ [-175, +25]：程序化闪亮雪丘与雪橇压痕纹理地面
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(184, 2, 200),
      new THREE.MeshStandardMaterial({
        map: this.getW1SnowTex(),
        roughness: 0.68,
      })
    );
    floor.position.set(0, -1, -75);
    floor.receiveShadow = true;
    root.add(floor);

    // 起点分界雪金路牙（z=+25）
    const curb = new THREE.Mesh(
      new THREE.BoxGeometry(184, 0.1, 2.2),
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#0284c7',
        emissiveIntensity: 0.45,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    curb.position.set(0, 0.05, 25);
    root.add(curb);

    // 赛道边缘低模闪亮雪堆滚边（x=±82）
    const driftMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.62 });
    const driftGeo = new THREE.SphereGeometry(3.2, 8, 6);
    for (let z = -165; z <= 15; z += 18) {
      for (const side of [-1, 1] as const) {
        const mound = new THREE.Mesh(driftGeo, driftMat);
        mound.scale.set(1.4, 0.42, 2.6);
        mound.position.set(side * 82, 0.15, z);
        root.add(mound);
      }
    }

    const trunkMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.8 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.65 });
    const snowMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 });
    const candyMat = new THREE.MeshStandardMaterial({ map: this.getCandyTex(), roughness: 0.4 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#f59e0b',
      emissiveIntensity: 1.1,
    });
    const bulbMats = [
      new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 1.1 }),
      new THREE.MeshStandardMaterial({ color: '#22d3ee', emissive: '#22d3ee', emissiveIntensity: 1.1 }),
      goldMat,
    ];

    // 两侧圣诞雪松 + 雪人 + 路灯（x=±85，完全留空 x∈[-78,+78] 滚球主航道）
    for (let z = -158; z <= 10; z += 28) {
      for (const side of [-1, 1] as const) {
        const px = side * 85;
        const tree = new THREE.Group();
        tree.position.set(px, 0, z);
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.9, 3.2, 6), trunkMat);
        trunk.position.y = 1.6;
        const c1 = new THREE.Mesh(new THREE.ConeGeometry(3.8, 5.2, 7), leafMat);
        c1.position.y = 5.0;
        const c2 = new THREE.Mesh(new THREE.ConeGeometry(2.8, 4.4, 7), leafMat);
        c2.position.y = 8.4;
        const snowTop = new THREE.Mesh(new THREE.ConeGeometry(1.6, 2.4, 7), snowMat);
        snowTop.position.y = 11.1;
        const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.6, 0), goldMat);
        star.position.y = 12.6;
        tree.add(trunk, c1, c2, snowTop, star);
        for (let b = 0; b < 3; b++) {
          const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 6, 6), bulbMats[b % bulbMats.length]!);
          bulb.position.set(Math.cos(b * 2.1) * 2.1, 4.4 + b * 2.2, Math.sin(b * 2.1) * 2.1);
          tree.add(bulb);
        }
        root.add(tree);
      }
    }

    // 2 座横跨赛道的巨型拐杖糖雪坡拱门（净高 22m，绝不挡球）
    for (const archZ of [-18, -108]) {
      for (const side of [-1, 1] as const) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 22, 10), candyMat);
        post.position.set(side * 83, 11, archZ);
        root.add(post);
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(168, 2.2, 2.6), candyMat);
      beam.position.set(0, 22, archZ);
      root.add(beam);
    }

    // W1 东西外翼远景（x=±108..±155）：北极巍峨雪山山峰 + 积雪外围松林
    const ridgeSnowMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.72 });
    const ridgeRockMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.85 });
    for (let i = 0; i < 6; i++) {
      const z = -162 + i * 32;
      for (const side of [-1, 1] as const) {
        const h = 28 + ((i + (side > 0 ? 1 : 0)) % 3) * 11;
        const mountain = new THREE.Mesh(new THREE.ConeGeometry(16 + (i % 2) * 5, h, 6), ridgeSnowMat);
        mountain.position.set(side * (126 + (i % 2) * 16), h * 0.5 - 1, z);
        mountain.rotation.y = i * 0.6;
        const foothill = new THREE.Mesh(new THREE.ConeGeometry(13, h * 0.58, 6), ridgeRockMat);
        foothill.position.set(side * (114 + (i % 3) * 10), h * 0.28 - 1, z + 10);
        root.add(mountain, foothill);

        // 外翼积雪松林（x=±108..±120）
        const pine = new THREE.Group();
        pine.position.set(side * (108 + (i % 2) * 11), 0, z - 10);
        const pTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.0, 3.6, 6), trunkMat);
        pTrunk.position.y = 1.8;
        const pLeaf = new THREE.Mesh(new THREE.ConeGeometry(4.4, 7.6, 7), leafMat);
        pLeaf.position.y = 6.2;
        const pSnow = new THREE.Mesh(new THREE.ConeGeometry(2.5, 3.8, 7), snowMat);
        pSnow.position.y = 8.9;
        pine.add(pTrunk, pLeaf, pSnow);
        root.add(pine);
      }
    }

    // W1 高耸动态英雄地标（旋转糖果摩天轮 + 糖果大钟楼 + 高架巡航北极特快玩具火车）
    this.buildW1Landmarks(root, landmarks);
  }

  private static buildUnifiedW2Zone(root: THREE.Group, landmarks: AnimatedLandmarksState): THREE.Mesh {
    // z ∈ [-375, -175]：程序化扇贝纹金沙地面
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(184, 2, 200),
      new THREE.MeshStandardMaterial({
        map: this.getW2SandTex(),
        roughness: 0.82,
      })
    );
    floor.position.set(0, -1, -275);
    floor.receiveShadow = true;
    root.add(floor);

    // 东西两侧碧蓝热带海面 + 海岸动态绿松石浪花带（严格错开 y 与 x，零 Z-fighting）
    const seaMat = new THREE.MeshStandardMaterial({
      color: '#06b6d4',
      emissive: '#0284c7',
      emissiveIntensity: 0.32,
      roughness: 0.18,
      metalness: 0.12,
    });
    const foamTex = this.getW2FoamTex();
    landmarks.w2FoamTex = foamTex;
    const foamMat = new THREE.MeshStandardMaterial({
      map: foamTex,
      roughness: 0.25,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    for (const side of [-1, 1] as const) {
      const ocean = new THREE.Mesh(new THREE.PlaneGeometry(260, 200), seaMat);
      ocean.rotation.x = -Math.PI / 2;
      ocean.position.set(side * (92 + 130), -0.35, -275);
      root.add(ocean);

      const foamStrip = new THREE.Mesh(new THREE.PlaneGeometry(14, 200), foamMat);
      foamStrip.rotation.x = -Math.PI / 2;
      foamStrip.position.set(side * 96, -0.18, -275);
      root.add(foamStrip);
    }

    const trunkMat = new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.75 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.55 });
    const bulbColors = ['#facc15', '#f43f5e', '#38bdf8', '#e879f9'];
    const umbrellaColors = ['#ef4444', '#06b6d4', '#facc15', '#ec4899'];

    for (let z = -356; z <= -194; z += 32) {
      for (const side of [-1, 1] as const) {
        const palm = new THREE.Group();
        palm.position.set(side * 86, 0, z);
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.05, 11, 8), trunkMat);
        trunk.position.y = 5.4;
        trunk.rotation.z = side * 0.14;
        palm.add(trunk);

        const topPos = new THREE.Vector3(-side * 0.8, 10.6, 0);
        for (let f = 0; f < 5; f++) {
          const ang = (f / 5) * Math.PI * 2;
          const frond = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.25, 5.2), leafMat);
          frond.position.set(topPos.x + Math.cos(ang) * 2.2, topPos.y, topPos.z + Math.sin(ang) * 2.2);
          frond.rotation.y = -ang + Math.PI / 2;
          frond.rotation.x = 0.28;
          palm.add(frond);
        }
        for (let b = 0; b < 4; b++) {
          const col = bulbColors[b % bulbColors.length]!;
          const bulb = new THREE.Mesh(
            new THREE.SphereGeometry(0.45, 8, 6),
            new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.2 })
          );
          bulb.position.set(topPos.x + Math.cos(b * 1.5) * 1.3, 9.4 - b * 1.5, Math.sin(b * 1.5) * 1.3);
          palm.add(bulb);
        }
        root.add(palm);

        const umbrella = new THREE.Group();
        umbrella.position.set(side * 81, 0, z + 14);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 4.8, 6), trunkMat);
        pole.position.y = 2.4;
        const canopy = new THREE.Mesh(
          new THREE.ConeGeometry(3.2, 1.4, 8),
          new THREE.MeshStandardMaterial({ color: umbrellaColors[Math.abs(z) % umbrellaColors.length]! })
        );
        canopy.position.y = 4.9;
        umbrella.add(pole, canopy);
        root.add(umbrella);
      }
    }

    const waveMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0ea5e9',
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.76,
      roughness: 0.15,
    });
    const tideWave = new THREE.Mesh(new THREE.CylinderGeometry(3.0, 3.6, 174, 12), waveMat);
    tideWave.rotation.z = Math.PI / 2;
    tideWave.position.set(0, 0.8, -355);
    const foam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.3, 1.7, 174, 10),
      new THREE.MeshStandardMaterial({ color: '#f0f9ff', emissive: '#bae6fd', emissiveIntensity: 0.4 })
    );
    foam.position.set(0, 2.0, 1.6);
    tideWave.add(foam);
    root.add(tideWave);

    // W2 东西外翼远景（x=±112..±152）：热带珊瑚小岛 + 椰树丛 + 海上浮标
    const sandIslandMat = new THREE.MeshStandardMaterial({ color: '#fde68a', roughness: 0.86 });
    const coralMat = new THREE.MeshStandardMaterial({
      color: '#fb7185',
      emissive: '#f43f5e',
      emissiveIntensity: 0.25,
      roughness: 0.5,
    });
    const buoyMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#f59e0b',
      emissiveIntensity: 0.65,
    });
    for (let i = 0; i < 4; i++) {
      const z = -352 + i * 50;
      for (const side of [-1, 1] as const) {
        const islandX = side * (126 + (i % 2) * 16);
        const islet = new THREE.Mesh(new THREE.CylinderGeometry(11, 16, 2.4, 10), sandIslandMat);
        islet.position.set(islandX, 0.2, z);
        const coral = new THREE.Mesh(new THREE.DodecahedronGeometry(2.4, 0), coralMat);
        coral.position.set(islandX - side * 5.5, 1.4, z + 3.2);
        const iTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.9, 10, 7), trunkMat);
        iTrunk.position.set(islandX, 5.5, z);
        iTrunk.rotation.z = side * 0.16;
        root.add(islet, coral, iTrunk);

        for (let f = 0; f < 5; f++) {
          const ang = (f / 5) * Math.PI * 2;
          const frond = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.24, 5.0), leafMat);
          frond.position.set(
            islandX - side * 0.8 + Math.cos(ang) * 2.1,
            10.2,
            z + Math.sin(ang) * 2.1
          );
          frond.rotation.y = -ang + Math.PI / 2;
          frond.rotation.x = 0.26;
          root.add(frond);
        }

        // 海上发光浮标
        const buoy = new THREE.Mesh(new THREE.ConeGeometry(1.5, 3.2, 8), buoyMat);
        buoy.position.set(side * 109, 1.1, z + 22);
        root.add(buoy);
      }
    }

    // W2 高耸动态英雄地标（48m 旋转灯塔 + 54m 提基糖果火山）
    this.buildW2Landmarks(root, landmarks);

    return tideWave;
  }

  private static buildUnifiedW3Zone(root: THREE.Group, landmarks: AnimatedLandmarksState): void {
    // z ∈ [-575, -375]
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(184, 2, 200),
      new THREE.MeshStandardMaterial({
        map: this.getCyberGridTex(),
        roughness: 0.35,
        metalness: 0.35,
      })
    );
    floor.position.set(0, -1, -475);
    floor.receiveShadow = true;
    root.add(floor);

    const railMat = new THREE.MeshStandardMaterial({
      color: '#22d3ee',
      emissive: '#22d3ee',
      emissiveIntensity: 1.1,
    });
    for (const side of [-1, 1] as const) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.4, 200), railMat);
      rail.position.set(side * 91.4, 0.7, -475);
      root.add(rail);
    }

    const rockMat = new THREE.MeshStandardMaterial({ color: '#4c1d95', roughness: 0.65 });
    const castleColors = ['#f43f5e', '#facc15', '#22d3ee', '#a855f7'];
    const holoTreeMat = new THREE.MeshStandardMaterial({
      color: '#22d3ee',
      emissive: '#38bdf8',
      emissiveIntensity: 1.0,
      wireframe: true,
    });
    const holoStarMat = new THREE.MeshStandardMaterial({
      color: '#e879f9',
      emissive: '#e879f9',
      emissiveIntensity: 1.5,
    });

    for (let i = 0; i < 6; i++) {
      const z = -556 + i * 32;
      for (const side of [-1, 1] as const) {
        const asteroid = new THREE.Mesh(new THREE.DodecahedronGeometry(4.2 + (i % 3) * 1.8, 0), rockMat);
        asteroid.position.set(side * 105, 13 + ((i + (side > 0 ? 1 : 0)) % 3) * 5, z);
        root.add(asteroid);

        const holoTree = new THREE.Group();
        holoTree.position.set(side * 85, 0, z);
        const c1 = new THREE.Mesh(new THREE.ConeGeometry(4.5, 7.2, 8), holoTreeMat);
        c1.position.y = 4.0;
        const c2 = new THREE.Mesh(new THREE.ConeGeometry(3.2, 5.6, 8), holoTreeMat);
        c2.position.y = 8.4;
        const star = new THREE.Mesh(new THREE.OctahedronGeometry(1.0, 0), holoStarMat);
        star.position.y = 12.1;
        holoTree.add(c1, c2, star);
        root.add(holoTree);
      }
    }

    // W3 双侧赛博玩具积木城堡塔楼（置于赛道左右外沿，留空中心通行去往 W4）
    for (const side of [-1, 1] as const) {
      for (let t = 0; t < 2; t++) {
        const col = castleColors[(t + (side > 0 ? 2 : 0)) % castleColors.length]!;
        const towerMat = new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 0.35,
          roughness: 0.3,
        });
        const h = t === 0 ? 30 : 20;
        const tx = side * (86 + t * 14);
        const tz = -552 + t * 18;
        const tower = new THREE.Mesh(new THREE.BoxGeometry(9, h, 9), towerMat);
        tower.position.set(tx, h / 2, tz);
        const spire = new THREE.Mesh(new THREE.ConeGeometry(6.5, 9, 6), towerMat);
        spire.position.set(tx, h + 4.5, tz);
        root.add(tower, spire);
      }
    }

    // W3 东西外翼远景（x=±112..±152）：悬浮赛博霓虹石柱 + 行星星环陨石
    const monoMat = new THREE.MeshStandardMaterial({
      color: '#1e1b4b',
      emissive: '#312e81',
      emissiveIntensity: 0.45,
      roughness: 0.35,
    });
    const neonEdgeMat = new THREE.MeshStandardMaterial({
      color: '#22d3ee',
      emissive: '#e879f9',
      emissiveIntensity: 1.35,
    });
    for (let i = 0; i < 5; i++) {
      const z = -555 + i * 42;
      for (const side of [-1, 1] as const) {
        const px = side * (118 + (i % 2) * 18);
        const h = 22 + (i % 3) * 8;
        const monolith = new THREE.Mesh(new THREE.BoxGeometry(6.5, h, 6.5), monoMat);
        monolith.position.set(px, 12 + (i % 2) * 6, z);
        const halo = new THREE.Mesh(new THREE.TorusGeometry(6.2, 0.42, 8, 24), neonEdgeMat);
        halo.rotation.x = Math.PI / 2.6;
        halo.rotation.y = side * 0.4;
        halo.position.set(px, 18 + (i % 2) * 6, z);
        const orbRock = new THREE.Mesh(new THREE.DodecahedronGeometry(3.8, 0), rockMat);
        orbRock.position.set(side * 144, 24 + (i % 3) * 5, z - 16);
        const starRing = new THREE.Mesh(new THREE.TorusGeometry(6.8, 0.32, 6, 24), holoStarMat);
        starRing.rotation.x = Math.PI / 2.8;
        starRing.position.copy(orbRock.position);
        root.add(monolith, halo, orbRock, starRing);
      }
    }

    // W3 高耸动态英雄地标（45m 巨型悬浮机甲玩具头像 + 三重旋转霓虹星环）
    this.buildW3Landmarks(root, landmarks);
  }

  private static buildUnifiedW4Zone(root: THREE.Group, landmarks: AnimatedLandmarksState): THREE.Group[] {
    // z ∈ [-785, -575]
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(184, 2, 210),
      new THREE.MeshStandardMaterial({
        map: this.getW4MosaicTex(),
        roughness: 0.55,
        metalness: 0.18,
      })
    );
    floor.position.set(0, -1, -680);
    floor.receiveShadow = true;
    root.add(floor);

    const goldRailMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#f59e0b',
      emissiveIntensity: 0.8,
      metalness: 0.7,
      roughness: 0.25,
    });
    for (const side of [-1, 1] as const) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.5, 210), goldRailMat);
      rail.position.set(side * 91.3, 0.75, -680);
      root.add(rail);
    }

    const clusters: THREE.Group[] = [];
    const pillarRedMat = new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.45 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#f59e0b',
      emissiveIntensity: 0.75,
      metalness: 0.78,
      roughness: 0.2,
    });
    const lanternMat = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#fb7185',
      emissiveIntensity: 1.4,
    });

    for (let z = -755; z <= -595; z += 32) {
      for (const side of [-1, 1] as const) {
        const x = side * 85;
        const col = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.35, 13, 10), pillarRedMat);
        col.position.set(x, 6.5, z);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 1.4, 1.4, 8), goldMat);
        cap.position.set(x, 13.4, z);
        const lantern = new THREE.Mesh(new THREE.SphereGeometry(1.6, 10, 8), lanternMat);
        lantern.position.set(x - side * 2.5, 11.2, z);
        root.add(col, cap, lantern);
      }
    }

    // 2027 跨年霓虹倒计时大门（z=-695）
    const countdownArch = new THREE.Group();
    countdownArch.position.set(0, 0, -695);
    for (const side of [-1, 1] as const) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(4.2, 24, 4.2), pillarRedMat);
      p.position.set(side * 83, 12, 0);
      countdownArch.add(p);
    }
    const headerBar = new THREE.Mesh(new THREE.BoxGeometry(170, 3.2, 4.4), goldMat);
    headerBar.position.set(0, 23.5, 0);
    const countdownSign = createMutableBadgeSprite(
      '🎆 2027 新年狂欢终点大道',
      '金色神龙腾飞 · 百万金雨暴富区',
      '#facc15',
      34,
      8.5
    );
    countdownSign.sprite.position.set(0, 29.5, 0);
    countdownArch.add(headerBar, countdownSign.sprite);
    root.add(countdownArch);

    // 终极紫金跨年烟花神殿背板（z=-778）
    for (let t = -3; t <= 3; t++) {
      const h = t === 0 ? 34 : 22 - Math.abs(t) * 2;
      const tower = new THREE.Mesh(new THREE.BoxGeometry(12, h, 10), t % 2 === 0 ? pillarRedMat : goldMat);
      tower.position.set(t * 22, h / 2, -778);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(8.5, 8, 4), goldMat);
      roof.position.set(t * 22, h + 4, -778);
      roof.rotation.y = Math.PI / 4;
      root.add(tower, roof);
    }

    // 高空绽放烟花星簇（供 update 脉动缩放）
    const fwColors = ['#facc15', '#f43f5e', '#38bdf8', '#c084fc', '#4ade80'];
    for (let c = 0; c < 6; c++) {
      const cluster = new THREE.Group();
      cluster.position.set(-60 + c * 24, 35 + (c % 2) * 9, -620 - (c % 3) * 55);
      const col = fwColors[c % fwColors.length]!;
      const mat = new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 1.7,
      });
      for (let s = 0; s < 10; s++) {
        const phi = Math.acos(1 - (2 * (s + 0.5)) / 10);
        const theta = s * 2.4;
        const spark = new THREE.Mesh(new THREE.OctahedronGeometry(0.9, 0), mat);
        spark.position.set(
          Math.sin(phi) * Math.cos(theta) * 5.2,
          Math.cos(phi) * 5.2,
          Math.sin(phi) * Math.sin(theta) * 5.2
        );
        cluster.add(spark);
      }
      root.add(cluster);
      clusters.push(cluster);
    }

    // W4 东西外翼远景（x=±112..±152）：跨年红金重檐宝塔 + 外翼大红灯笼柱阵
    for (let i = 0; i < 4; i++) {
      const z = -755 + i * 52;
      for (const side of [-1, 1] as const) {
        const px = side * (126 + (i % 2) * 16);
        const pagoda = new THREE.Group();
        pagoda.position.set(px, 0, z);
        for (let tier = 0; tier < 3; tier++) {
          const w = 11 - tier * 2.4;
          const h = 7.5 - tier * 1.1;
          const baseY = tier * 7.2;
          const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), pillarRedMat);
          wall.position.y = baseY + h * 0.5;
          const eave = new THREE.Mesh(new THREE.ConeGeometry(w * 0.92, 3.2, 4), goldMat);
          eave.position.y = baseY + h + 1.4;
          eave.rotation.y = Math.PI / 4;
          pagoda.add(wall, eave);
        }
        const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.75, 5.5, 8), goldMat);
        spire.position.y = 24.5;
        pagoda.add(spire);
        root.add(pagoda);

        // 外翼大红灯笼礼柱
        const outerPost = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.3, 15, 8), pillarRedMat);
        outerPost.position.set(side * 110, 7.5, z + 22);
        const outerLantern = new THREE.Mesh(new THREE.SphereGeometry(2.1, 10, 8), lanternMat);
        outerLantern.position.set(side * 110, 16.5, z + 22);
        root.add(outerPost, outerLantern);
      }
    }

    // W4 高耸动态英雄地标（55m 旋转黄金盘龙五重宝塔 + 18 盏漂浮天灯）
    this.buildW4Landmarks(root, landmarks);

    return clusters;
  }

  // --------------------------------------------------------------------------
  // 4 大生物群落高耸动态英雄地标（60 FPS 共享材质与零分配旋转）
  // --------------------------------------------------------------------------

  private static buildW1Landmarks(root: THREE.Group, landmarks: AnimatedLandmarksState): void {
    const candyMat = new THREE.MeshStandardMaterial({ map: this.getCandyTex(), roughness: 0.4 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#fffdf8', roughness: 0.45 });
    const redMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.42 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#f59e0b',
      emissiveIntensity: 0.85,
      metalness: 0.72,
      roughness: 0.22,
    });
    const cyanMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0ea5e9',
      emissiveIntensity: 0.65,
    });

    // 1. W1 52m 旋转糖果圣诞摩天轮 (-118, 0, -78)
    const ferrisBase = new THREE.Group();
    ferrisBase.name = 'landmark_w1_ferris_wheel';
    ferrisBase.position.set(-118, 0, -78);
    ferrisBase.rotation.y = 0.28;

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(22, 2.2, 16), whiteMat);
    plinth.position.y = 1.1;
    ferrisBase.add(plinth);

    const legGeo = new THREE.CylinderGeometry(0.95, 1.35, 31, 8);
    for (const s of [-1, 1] as const) {
      for (const lz of [-4.2, 4.2]) {
        const leg = new THREE.Mesh(legGeo, candyMat);
        leg.position.set(s * 7.2, 15.5, lz);
        leg.rotation.z = s * 0.24;
        ferrisBase.add(leg);
      }
    }

    const wheelPivot = new THREE.Group();
    wheelPivot.position.set(0, 29, 0);
    const outerRim = new THREE.Mesh(new THREE.TorusGeometry(21, 0.9, 8, 32), redMat);
    const innerRim = new THREE.Mesh(new THREE.TorusGeometry(13.5, 0.55, 6, 24), goldMat);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 6, 12), goldMat);
    hub.rotation.x = Math.PI / 2;
    wheelPivot.add(outerRim, innerRim, hub);

    const spokeGeo = new THREE.CylinderGeometry(0.28, 0.28, 42, 6);
    const cabinBodyGeo = new THREE.BoxGeometry(3.6, 3.4, 3.6);
    const cabinRoofGeo = new THREE.ConeGeometry(2.8, 1.8, 4);
    const cabinColors = ['#ef4444', '#38bdf8', '#22c55e', '#facc15', '#e879f9'];
    const cabinMats = cabinColors.map(
      (col) =>
        new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 0.3,
          roughness: 0.35,
        })
    );

    const CABIN_COUNT = 10;
    for (let i = 0; i < CABIN_COUNT; i++) {
      const ang = (i / CABIN_COUNT) * Math.PI * 2;
      if (i < CABIN_COUNT / 2) {
        const spoke = new THREE.Mesh(spokeGeo, goldMat);
        spoke.rotation.z = ang;
        wheelPivot.add(spoke);
      }
      const cabin = new THREE.Group();
      cabin.position.set(Math.cos(ang) * 21, Math.sin(ang) * 21, 0);
      const box = new THREE.Mesh(cabinBodyGeo, cabinMats[i % cabinMats.length]!);
      box.position.y = -2.2;
      const cap = new THREE.Mesh(cabinRoofGeo, whiteMat);
      cap.position.y = 0.2;
      cap.rotation.y = Math.PI / 4;
      cabin.add(box, cap);
      wheelPivot.add(cabin);
      landmarks.w1FerrisCabins.push(cabin);
    }
    ferrisBase.add(wheelPivot);
    landmarks.w1FerrisWheel = wheelPivot;
    root.add(ferrisBase);

    // 2. W1 48m 糖果圣诞大钟楼 (114, 0, -98)
    const clockBase = new THREE.Group();
    clockBase.name = 'landmark_w1_candy_clocktower';
    clockBase.position.set(114, 0, -98);

    const cPlinth = new THREE.Mesh(new THREE.BoxGeometry(16, 4, 16), redMat);
    cPlinth.position.y = 2;
    const cShaft = new THREE.Mesh(new THREE.BoxGeometry(11.5, 25, 11.5), whiteMat);
    cShaft.position.y = 16.5;
    const cTrim = new THREE.Mesh(new THREE.BoxGeometry(13.2, 2.2, 13.2), candyMat);
    cTrim.position.y = 29;
    const belfry = new THREE.Mesh(new THREE.BoxGeometry(12.2, 9.5, 12.2), redMat);
    belfry.position.y = 34.5;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(9.6, 10, 4), cyanMat);
    roof.position.y = 44;
    roof.rotation.y = Math.PI / 4;
    const starFinial = new THREE.Mesh(new THREE.OctahedronGeometry(2.6, 0), goldMat);
    starFinial.position.y = 50.2;
    clockBase.add(cPlinth, cShaft, cTrim, belfry, roof, starFinial);
    landmarks.w1ClockStar = starFinial;

    const dialMat = new THREE.MeshBasicMaterial({ map: this.getClockFaceTex() });
    const dialGeo = new THREE.CircleGeometry(3.8, 20);
    const handMat = new THREE.MeshBasicMaterial({ color: '#0f172a' });
    const minGeo = new THREE.BoxGeometry(0.32, 2.6, 0.12);
    const hrGeo = new THREE.BoxGeometry(0.42, 1.8, 0.12);
    for (let f = 0; f < 4; f++) {
      const faceGroup = new THREE.Group();
      faceGroup.position.set(0, 34.5, 0);
      faceGroup.rotation.y = (f * Math.PI) / 2;
      const dial = new THREE.Mesh(dialGeo, dialMat);
      dial.position.z = 6.2;
      const minute = new THREE.Mesh(minGeo, handMat);
      minute.position.set(0, 0.9, 6.32);
      const hour = new THREE.Mesh(hrGeo, handMat);
      hour.position.set(0.5, 0.4, 6.34);
      hour.rotation.z = -0.7;
      faceGroup.add(dial, minute, hour);
      clockBase.add(faceGroup);
      landmarks.w1ClockHands.push({ hour, minute });
    }
    root.add(clockBase);

    // 3. W1 高架巡航北极特快玩具火车 (y=24m 椭圆高架桥，零碰撞)
    const viaduct = new THREE.Group();
    viaduct.name = 'landmark_w1_express_train_viaduct';
    const deckMat = new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.55 });
    const trackRing = new THREE.Mesh(new THREE.TorusGeometry(1, 0.16, 6, 48), candyMat);
    trackRing.scale.set(102, 13, 1);
    trackRing.rotation.x = Math.PI / 2;
    trackRing.position.set(0, 24.4, -148);
    const bridgeBeam = new THREE.Mesh(new THREE.BoxGeometry(208, 1.4, 6), deckMat);
    bridgeBeam.position.set(0, 23.6, -161);
    const bridgeBeamFront = new THREE.Mesh(new THREE.BoxGeometry(208, 1.4, 6), deckMat);
    bridgeBeamFront.position.set(0, 23.6, -135);
    viaduct.add(trackRing, bridgeBeam, bridgeBeamFront);

    // 仅在赛道外 x=±96 落柱
    for (const px of [-96, 96]) {
      for (const pz of [-161, -135]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.8, 24, 8), candyMat);
        col.position.set(px, 12, pz);
        viaduct.add(col);
      }
    }
    root.add(viaduct);

    const train = new THREE.Group();
    train.name = 'landmark_w1_express_train';
    const locoBody = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.2, 6.4), redMat);
    locoBody.position.y = 1.6;
    const locoBoiler = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 4.2, 10), goldMat);
    locoBoiler.rotation.x = Math.PI / 2;
    locoBoiler.position.set(0, 2.1, 1.2);
    const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.42, 1.8, 8), whiteMat);
    chimney.position.set(0, 3.3, 2.4);
    train.add(locoBody, locoBoiler, chimney);

    const carColors = ['#38bdf8', '#22c55e', '#facc15'];
    for (let c = 0; c < carColors.length; c++) {
      const car = new THREE.Mesh(
        new THREE.BoxGeometry(3.1, 2.8, 4.8),
        new THREE.MeshStandardMaterial({ color: carColors[c]!, roughness: 0.4 })
      );
      car.position.set(0, 1.4, -6.2 - c * 5.8);
      train.add(car);
    }

    const puffGeo = new THREE.IcosahedronGeometry(0.85, 0);
    for (let p = 0; p < 3; p++) {
      const puff = new THREE.Mesh(puffGeo, whiteMat);
      puff.position.set(0, 4.2 + p * 1.4, 2.2 - p * 1.2);
      train.add(puff);
      landmarks.w1TrainPuffs.push(puff);
    }
    root.add(train);
    landmarks.w1TrainGroup = train;
  }

  private static buildW2Landmarks(root: THREE.Group, landmarks: AnimatedLandmarksState): void {
    const redMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.42 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#fffdf8', roughness: 0.42 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#f59e0b',
      emissiveIntensity: 0.95,
    });

    // 1. W2 48m 热带条纹灯塔 (-118, 0, -265)
    const lh = new THREE.Group();
    lh.name = 'landmark_w2_lighthouse';
    lh.position.set(-118, 0, -265);
    const islet = new THREE.Mesh(
      new THREE.CylinderGeometry(14, 19, 3.6, 10),
      new THREE.MeshStandardMaterial({ color: '#fde68a', roughness: 0.8 })
    );
    islet.position.y = 1.2;
    lh.add(islet);

    for (let seg = 0; seg < 6; seg++) {
      const rBot = 6.2 - seg * 0.52;
      const rTop = 5.68 - seg * 0.52;
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(rTop, rBot, 6.0, 12),
        seg % 2 === 0 ? redMat : whiteMat
      );
      band.position.y = 6 + seg * 6;
      lh.add(band);
    }
    const gallery = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.0, 1.4, 12), goldMat);
    gallery.position.y = 39.5;
    const lanternGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(3.0, 3.0, 4.2, 10),
      new THREE.MeshStandardMaterial({
        color: '#fef08a',
        emissive: '#fde047',
        emissiveIntensity: 1.6,
      })
    );
    lanternGlass.position.y = 42.2;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(4.0, 4.8, 10), redMat);
    cap.position.y = 46.6;
    lh.add(gallery, lanternGlass, cap);

    // 旋转双侧探照光锥
    const beamPivot = new THREE.Group();
    beamPivot.position.y = 42.2;
    const beamGeo = new THREE.ConeGeometry(9.5, 42, 12, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: '#fef08a',
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    for (const dir of [-1, 1] as const) {
      const cone = new THREE.Mesh(beamGeo, beamMat);
      cone.rotation.z = dir * (Math.PI / 2);
      cone.position.x = dir * 21;
      beamPivot.add(cone);
    }
    lh.add(beamPivot);
    landmarks.w2LighthouseBeam = beamPivot;
    root.add(lh);

    // 2. W2 54m 提基笑脸糖果火山 (122, 0, -295)
    const volcano = new THREE.Group();
    volcano.name = 'landmark_w2_tiki_volcano';
    volcano.position.set(122, 0, -295);
    const rockMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.82 });
    const lavaMat = new THREE.MeshStandardMaterial({
      color: '#fb923c',
      emissive: '#f97316',
      emissiveIntensity: 1.45,
    });
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 23, 44, 10), rockMat);
    cone.position.y = 22;
    const craterRim = new THREE.Mesh(new THREE.TorusGeometry(7.0, 1.4, 8, 16), lavaMat);
    craterRim.rotation.x = Math.PI / 2;
    craterRim.position.y = 44;
    const craterPool = new THREE.Mesh(new THREE.CircleGeometry(6.5, 14), lavaMat);
    craterPool.rotation.x = -Math.PI / 2;
    craterPool.position.y = 43.6;

    // 提基图腾笑脸（朝向赛道 -X）
    const maskMat = new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.6 });
    const mask = new THREE.Mesh(new THREE.BoxGeometry(2.4, 16, 12), maskMat);
    mask.position.set(-14.5, 13, 0);
    const eyeMat = new THREE.MeshStandardMaterial({
      color: '#22d3ee',
      emissive: '#38bdf8',
      emissiveIntensity: 1.5,
    });
    for (const ez of [-3.2, 3.2]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.4, 2.8), eyeMat);
      eye.position.set(-15.8, 16.5, ez);
      volcano.add(eye);
    }
    const grin = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.4, 8.2), whiteMat);
    grin.position.set(-15.8, 10.2, 0);
    volcano.add(cone, craterRim, craterPool, mask, grin);

    const orbGeo = new THREE.IcosahedronGeometry(2.2, 0);
    for (let i = 0; i < 5; i++) {
      const orb = new THREE.Mesh(orbGeo, i % 2 === 0 ? lavaMat : goldMat);
      orb.position.set(Math.cos(i * 1.25) * 3.2, 46 + i * 2.2, Math.sin(i * 1.25) * 3.2);
      volcano.add(orb);
      landmarks.w2VolcanoOrbs.push(orb);
    }
    root.add(volcano);
  }

  private static buildW3Landmarks(root: THREE.Group, landmarks: AnimatedLandmarksState): void {
    // 45m 巨型悬浮机甲玩具头像 + 三重倾斜旋转霓虹星环 (0, 42, -532) —— 最远星环止于 z=-560，绝不穿入 W4 边界 (-575)
    const mecha = new THREE.Group();
    mecha.name = 'landmark_w3_mecha_head';
    mecha.position.set(0, 42, -532);

    const armorMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.35,
      metalness: 0.45,
      roughness: 0.25,
    });
    const darkTrimMat = new THREE.MeshStandardMaterial({
      color: '#312e81',
      emissive: '#4c1d95',
      emissiveIntensity: 0.5,
    });
    const visorMat = new THREE.MeshStandardMaterial({
      color: '#fde047',
      emissive: '#facc15',
      emissiveIntensity: 1.6,
    });
    const neonMat = new THREE.MeshStandardMaterial({
      color: '#f0abfc',
      emissive: '#e879f9',
      emissiveIntensity: 1.4,
    });

    const headBox = new THREE.Mesh(new THREE.BoxGeometry(20, 17, 16), armorMat);
    const chin = new THREE.Mesh(new THREE.BoxGeometry(14, 4, 15), darkTrimMat);
    chin.position.y = -9.5;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(16, 4.4, 2.2), visorMat);
    visor.position.set(0, 1.8, 8.2);
    const crest = new THREE.Mesh(new THREE.ConeGeometry(4.2, 8.5, 4), neonMat);
    crest.position.set(0, 12.2, 2);
    crest.rotation.y = Math.PI / 4;
    mecha.add(headBox, chin, visor, crest);

    for (const s of [-1, 1] as const) {
      const ear = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 3.6, 8), neonMat);
      ear.rotation.z = Math.PI / 2;
      ear.position.set(s * 11.5, 1.5, 0);
      mecha.add(ear);
    }

    const ringSpecs: Array<{ r: number; tube: number; rx: number; ry: number; col: string }> = [
      { r: 18, tube: 0.78, rx: 1.1, ry: 0.3, col: '#22d3ee' },
      { r: 23, tube: 0.74, rx: -0.9, ry: 0.55, col: '#e879f9' },
      { r: 28, tube: 0.7, rx: 0.65, ry: -0.7, col: '#facc15' },
    ];
    for (const spec of ringSpecs) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(spec.r, spec.tube, 8, 36),
        new THREE.MeshStandardMaterial({
          color: spec.col,
          emissive: spec.col,
          emissiveIntensity: 1.35,
        })
      );
      ring.rotation.set(spec.rx, spec.ry, 0);
      mecha.add(ring);
      landmarks.w3MechaRings.push(ring);
    }
    root.add(mecha);
    landmarks.w3MechaHead = mecha;
  }

  private static buildW4Landmarks(root: THREE.Group, landmarks: AnimatedLandmarksState): void {
    // 55m 旋转黄金盘龙五重宝塔 (0, 0, -768) + 18 盏漂浮天灯
    const pagoda = new THREE.Group();
    pagoda.name = 'landmark_w4_dragon_pagoda';
    pagoda.position.set(0, 0, -768);

    const redMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.4 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#f59e0b',
      emissiveIntensity: 0.85,
      metalness: 0.78,
      roughness: 0.2,
    });
    const pearlMat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#fde047',
      emissiveIntensity: 1.65,
    });

    const basePlinth = new THREE.Mesh(new THREE.CylinderGeometry(20, 23, 4.5, 8), redMat);
    basePlinth.position.y = 2.25;
    pagoda.add(basePlinth);

    for (let tier = 0; tier < 5; tier++) {
      const w = 16 - tier * 2.2;
      const h = 7.4 - tier * 0.6;
      const yBase = 4.5 + tier * 7.8;
      const body = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.72, w * 0.78, h, 8), redMat);
      body.position.y = yBase + h * 0.5;
      const eave = new THREE.Mesh(new THREE.ConeGeometry(w * 1.05, 3.6, 8), goldMat);
      eave.position.y = yBase + h + 1.4;
      pagoda.add(body, eave);

      if (tier === 2 || tier === 4) {
        const dragonRing = new THREE.Group();
        dragonRing.position.y = yBase + h * 0.5;
        const ring = new THREE.Mesh(new THREE.TorusGeometry(w * 0.96, 0.75, 8, 24), goldMat);
        ring.rotation.x = Math.PI / 2;
        const dragonPearl = new THREE.Mesh(new THREE.SphereGeometry(1.6, 8, 6), pearlMat);
        dragonPearl.position.set(w * 0.96, 0.8, 0);
        dragonRing.add(ring, dragonPearl);
        pagoda.add(dragonRing);
        landmarks.w4PagodaRings.push(dragonRing);
      }
    }

    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.4, 8.5, 8), goldMat);
    spire.position.y = 48.5;
    const topOrb = new THREE.Mesh(new THREE.IcosahedronGeometry(2.8, 1), pearlMat);
    topOrb.position.y = 54.2;
    pagoda.add(spire, topOrb);
    root.add(pagoda);

    // 18 盏漂浮红金天灯
    const lanternBodyMat = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#fb923c',
      emissiveIntensity: 1.35,
    });
    const lanternGeo = new THREE.CylinderGeometry(1.4, 0.95, 2.6, 6);
    const collarGeo = new THREE.TorusGeometry(0.95, 0.14, 6, 12);
    for (let i = 0; i < 18; i++) {
      const lan = new THREE.Group();
      const body = new THREE.Mesh(lanternGeo, lanternBodyMat);
      const collar = new THREE.Mesh(collarGeo, goldMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = -1.25;
      lan.add(body, collar);
      const side = i % 2 === 0 ? -1 : 1;
      lan.position.set(side * (36 + (i % 5) * 14), 16 + (i % 6) * 4, -760 + (i % 9) * 18);
      root.add(lan);
      landmarks.w4SkyLanterns.push(lan);
    }
  }

  // --------------------------------------------------------------------------
  // 8 大病毒式搞笑彩蛋 3D 场景道具（精确绑定 userData.easterEggId + 0-GC 动画）
  // --------------------------------------------------------------------------

  private static buildEasterEggSetpiece(config: EasterEggConfig): EasterEggVisualRuntime {
    const root = new THREE.Group();
    root.name = `easter_egg_${config.id}`;
    root.position.set(config.position.x, config.position.y, config.position.z);

    // 亮白 Toy-Box 底座光圈（指示可撞击/点击热区）
    const padRim = new THREE.Mesh(
      new THREE.TorusGeometry(config.triggerRadius * 0.72, 0.24, 8, 28),
      new THREE.MeshStandardMaterial({
        color: config.accentColor,
        emissive: config.accentColor,
        emissiveIntensity: 0.95,
      })
    );
    padRim.rotation.x = Math.PI / 2;
    padRim.position.y = 0.14;
    const padDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(config.triggerRadius * 0.68, config.triggerRadius * 0.72, 0.12, 24),
      new THREE.MeshStandardMaterial({
        color: '#fffdf8',
        roughness: 0.35,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    padDisc.position.y = 0.06;
    root.add(padDisc, padRim);

    const badge = createMutableBadgeSprite(
      config.title,
      config.hint,
      config.accentColor,
      10.8,
      2.9
    );
    badge.sprite.position.set(0, 7.6, 0);
    root.add(badge.sprite);

    let updateFn: (dt: number, elapsed: number, tp: number) => void = () => {};

    const whiteMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.45 });
    const redMat = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#dc2626',
      emissiveIntensity: 0.45,
      roughness: 0.3,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#f59e0b',
      emissiveIntensity: 0.6,
      metalness: 0.65,
      roughness: 0.25,
    });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.35 });

    if (config.id === 'egg_do_not_press') {
      // 1. “千万别按”核弹红钮
      const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.7, 1.8, 12), goldMat);
      pedestal.position.y = 0.9;
      const collar = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.32, 8, 20), darkMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 1.85;
      const dome = new THREE.Mesh(new THREE.SphereGeometry(1.75, 16, 12), redMat);
      dome.scale.set(1, 0.62, 1);
      dome.position.y = 2.1;
      root.add(pedestal, collar, dome);
      updateFn = (_dt, elapsed, tp) => {
        padRim.rotation.z = elapsed * 1.4;
        if (tp > 0) {
          const bounce = Math.abs(Math.sin(tp * Math.PI * 5)) * 0.65;
          dome.position.y = 1.65 + bounce;
          dome.scale.set(1.18, 0.42 + bounce * 0.5, 1.18);
          redMat.emissiveIntensity = 1.6;
        } else {
          const pulse = 1 + Math.sin(elapsed * 4) * 0.08;
          dome.position.y = 2.05 + Math.sin(elapsed * 4) * 0.12;
          dome.scale.set(pulse, 0.62 * pulse, pulse);
          redMat.emissiveIntensity = 0.55 + Math.sin(elapsed * 4) * 0.25;
        }
      };
    } else if (config.id === 'egg_dj_yeti') {
      // 2. 墨镜雪怪 DJ 蹦迪台
      const booth = new THREE.Mesh(
        new THREE.BoxGeometry(5.6, 2.2, 2.4),
        new THREE.MeshStandardMaterial({ color: '#a855f7', emissive: '#7e22ce', emissiveIntensity: 0.45 })
      );
      booth.position.set(0, 1.1, 1.0);
      const discMat = new THREE.MeshStandardMaterial({ color: '#22d3ee', emissive: '#06b6d4', emissiveIntensity: 0.9 });
      const deckL = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.22, 14), discMat);
      deckL.position.set(-1.3, 2.25, 1.0);
      const deckR = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.22, 14), discMat);
      deckR.position.set(1.3, 2.25, 1.0);

      const yeti = new THREE.Group();
      yeti.position.set(0, 0, -0.9);
      const body = new THREE.Mesh(new THREE.BoxGeometry(2.8, 3.0, 2.0), whiteMat);
      body.position.y = 2.2;
      const head = new THREE.Group();
      head.position.y = 4.3;
      const headBox = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.0, 2.0), whiteMat);
      const shades = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.6, 0.4), darkMat);
      shades.position.set(0, 0.15, 1.05);
      const headphoneBand = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.2, 6, 14, Math.PI), redMat);
      headphoneBand.position.y = 0.45;
      head.add(headBox, shades, headphoneBand);
      yeti.add(body, head);

      const speakers: THREE.Mesh[] = [];
      for (const sx of [-3.6, 3.6]) {
        const spk = new THREE.Mesh(new THREE.BoxGeometry(1.6, 3.8, 1.8), darkMat);
        spk.position.set(sx, 1.9, 0.2);
        root.add(spk);
        speakers.push(spk);
      }
      root.add(booth, deckL, deckR, yeti);
      updateFn = (dt, elapsed, tp) => {
        const beatSpeed = tp > 0 ? 18 : 6.5;
        deckL.rotation.y += dt * (tp > 0 ? 10 : 3);
        deckR.rotation.y -= dt * (tp > 0 ? 10 : 3);
        head.rotation.z = Math.sin(elapsed * beatSpeed) * (tp > 0 ? 0.38 : 0.16);
        yeti.position.y = Math.abs(Math.sin(elapsed * beatSpeed)) * (tp > 0 ? 1.1 : 0.28);
        const sAmp = tp > 0 ? 0.26 : 0.07;
        for (const spk of speakers) {
          spk.scale.setScalar(1 + Math.sin(elapsed * beatSpeed * 2) * sAmp);
        }
      };
    } else if (config.id === 'egg_giant_duck') {
      // 3. 墨镜巨鸭皇本尊
      const duck = new THREE.Group();
      const yellowMat = new THREE.MeshStandardMaterial({ color: '#fde047', roughness: 0.35 });
      const orangeMat = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.4 });
      const body = new THREE.Mesh(new THREE.SphereGeometry(2.3, 14, 10), yellowMat);
      body.scale.set(1.0, 0.88, 1.28);
      body.position.y = 2.0;
      const head = new THREE.Group();
      head.position.set(0, 4.3, 1.1);
      const headBall = new THREE.Mesh(new THREE.SphereGeometry(1.45, 14, 10), yellowMat);
      const bill = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.45, 1.35), orangeMat);
      bill.position.set(0, -0.25, 1.45);
      const shades = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.65, 0.45), darkMat);
      shades.position.set(0, 0.28, 1.32);
      const crown = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.1, 5), goldMat);
      crown.position.set(0, 1.65, 0);
      head.add(headBall, bill, shades, crown);

      const wings: THREE.Mesh[] = [];
      for (const s of [-1, 1] as const) {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.35, 1.9), yellowMat);
        wing.position.set(s * 2.25, 2.3, 0);
        duck.add(wing);
        wings.push(wing);
      }
      duck.add(body, head);
      root.add(duck);
      badge.sprite.position.y = 8.4;
      updateFn = (_dt, elapsed, tp) => {
        const spd = tp > 0 ? 15 : 3.2;
        duck.position.y = tp > 0 ? Math.abs(Math.sin(elapsed * 9)) * 2.2 : 0;
        duck.rotation.z = Math.sin(elapsed * spd) * (tp > 0 ? 0.24 : 0.08);
        head.rotation.y = Math.sin(elapsed * spd * 0.7) * 0.28;
        for (let i = 0; i < wings.length; i++) {
          const s = i === 0 ? -1 : 1;
          wings[i]!.rotation.z = s * (0.25 + Math.abs(Math.sin(elapsed * spd * 1.4)) * (tp > 0 ? 0.95 : 0.35));
        }
      };
    } else if (config.id === 'egg_chimney_cannon') {
      // 4. 圣诞烟囱冲天大炮
      const cannon = new THREE.Group();
      const brickMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.65 });
      const base = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.6, 4.2), brickMat);
      base.position.y = 0.8;
      const barrel = new THREE.Group();
      barrel.position.set(0, 1.6, 0);
      barrel.rotation.x = 0.22;
      const tube = new THREE.Mesh(new THREE.BoxGeometry(2.8, 4.2, 2.8), brickMat);
      tube.position.y = 2.0;
      const rim = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.85, 3.4), whiteMat);
      rim.position.y = 4.2;
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.9, 0), goldMat);
      star.position.set(0, 2.2, 1.65);
      barrel.add(tube, rim, star);
      cannon.add(base, barrel);
      root.add(cannon);
      updateFn = (_dt, elapsed, tp) => {
        if (tp > 0) {
          const recoil = Math.sin(tp * Math.PI * 3);
          barrel.scale.set(1 + Math.max(0, -recoil) * 0.28, 1 + recoil * 0.32, 1 + Math.max(0, -recoil) * 0.28);
        } else {
          barrel.scale.setScalar(1 + Math.sin(elapsed * 2.5) * 0.03);
        }
      };
    } else if (config.id === 'egg_banana_slip') {
      // 5. 巨型香蕉皮滑倒牌
      const spinner = new THREE.Group();
      const bananaMat = new THREE.MeshStandardMaterial({
        color: '#fde047',
        emissive: '#eab308',
        emissiveIntensity: 0.22,
        roughness: 0.35,
      });
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.52, 1.4, 8), darkMat);
      tip.position.y = 3.2;
      spinner.add(tip);
      for (let p = 0; p < 3; p++) {
        const ang = (p / 3) * Math.PI * 2;
        const peel = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.8, 0.45), bananaMat);
        peel.position.set(Math.cos(ang) * 1.2, 1.45, Math.sin(ang) * 1.2);
        peel.rotation.y = -ang + Math.PI / 2;
        peel.rotation.x = 0.65;
        spinner.add(peel);
      }
      const signBoard = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.6, 0.24), goldMat);
      signBoard.position.set(2.8, 1.3, 0);
      signBoard.rotation.z = -0.15;
      root.add(spinner, signBoard);
      updateFn = (dt, elapsed, tp) => {
        if (tp > 0) {
          spinner.rotation.y += dt * 16;
          spinner.position.y = Math.abs(Math.sin(tp * Math.PI * 4)) * 2.0;
        } else {
          spinner.rotation.y += dt * 0.9;
          spinner.position.y = Math.sin(elapsed * 2.8) * 0.12;
        }
      };
    } else if (config.id === 'egg_ufo_abduct') {
      // 6. 外星飞碟吸雪球光束（悬浮 UFO + 牵引光束 + 倒转方块小牛）
      const ufo = new THREE.Group();
      ufo.position.y = 9.2;
      const saucerMat = new THREE.MeshStandardMaterial({
        color: '#22d3ee',
        emissive: '#06b6d4',
        emissiveIntensity: 0.65,
        metalness: 0.45,
        roughness: 0.25,
      });
      const domeMat = new THREE.MeshStandardMaterial({
        color: '#a3e635',
        emissive: '#65a30d',
        emissiveIntensity: 0.75,
      });
      const dish = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.6, 1.1, 16), saucerMat);
      const cockpit = new THREE.Mesh(new THREE.SphereGeometry(2.1, 12, 8), domeMat);
      cockpit.position.y = 0.8;
      ufo.add(dish, cockpit);

      const beamMat = new THREE.MeshBasicMaterial({
        color: '#22d3ee',
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 3.6, 8.8, 14, 1, true), beamMat);
      beam.position.y = 4.5;

      const cow = new THREE.Group();
      cow.position.y = 4.2;
      cow.rotation.z = Math.PI;
      const cowBody = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.2, 2.4), whiteMat);
      const cowSpot = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.65, 1.0), darkMat);
      const cowHead = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.0, 1.0), whiteMat);
      cowHead.position.set(0, 0.35, 1.5);
      cow.add(cowBody, cowSpot, cowHead);
      root.add(ufo, beam, cow);
      badge.sprite.position.y = 13.0;
      updateFn = (dt, elapsed, tp) => {
        ufo.rotation.y += dt * (tp > 0 ? 12 : 2.2);
        ufo.position.y = 9.2 + Math.sin(elapsed * 2.4) * 0.55;
        cow.rotation.y += dt * (tp > 0 ? 9 : 1.6);
        if (tp > 0) {
          const lift = Math.sin(tp * Math.PI) * 3.6;
          cow.position.y = 4.2 + lift;
          beamMat.opacity = 0.48;
        } else {
          cow.position.y = 4.0 + Math.sin(elapsed * 2.8) * 0.45;
          beamMat.opacity = 0.26;
        }
      };
    } else if (config.id === 'egg_fortune_gong') {
      // 7. 暴富黄金大锣
      const archL = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 7.6, 8), redMat);
      archL.position.set(-3.4, 3.8, 0);
      const archR = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 7.6, 8), redMat);
      archR.position.set(3.4, 3.8, 0);
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.9, 1.0), redMat);
      topBar.position.y = 7.6;

      const gongPivot = new THREE.Group();
      gongPivot.position.set(0, 7.2, 0);
      const gongDisc = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 0.48, 22), goldMat);
      gongDisc.rotation.x = Math.PI / 2;
      gongDisc.position.y = -3.4;
      const boss = new THREE.Mesh(new THREE.SphereGeometry(0.95, 12, 8), redMat);
      boss.scale.set(1, 1, 0.45);
      boss.position.set(0, -3.4, 0.25);
      gongPivot.add(gongDisc, boss);
      root.add(archL, archR, topBar, gongPivot);
      badge.sprite.position.y = 9.8;
      updateFn = (_dt, elapsed, tp) => {
        if (tp > 0) {
          gongPivot.rotation.x = Math.sin(tp * Math.PI * 10) * 0.36 * tp;
          gongPivot.scale.setScalar(1 + Math.sin(tp * Math.PI * 8) * 0.08);
        } else {
          gongPivot.rotation.x = Math.sin(elapsed * 1.6) * 0.04;
          gongPivot.scale.setScalar(1);
        }
      };
    } else {
      // 8. 摸鱼策划长椅 (egg_developer_bench)
      const woodMat = new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.72 });
      const seat = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.4, 1.8), woodMat);
      seat.position.y = 1.1;
      const back = new THREE.Mesh(new THREE.BoxGeometry(4.8, 1.4, 0.32), woodMat);
      back.position.set(0, 1.9, -0.78);
      for (const lx of [-2.0, 2.0]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.1, 1.6), darkMat);
        leg.position.set(lx, 0.55, 0);
        root.add(leg);
      }

      const dev = new THREE.Group();
      dev.position.set(-0.7, 1.3, 0);
      const shirtMat = new THREE.MeshStandardMaterial({ color: '#10b981', roughness: 0.45 });
      const skinMat = new THREE.MeshStandardMaterial({ color: '#fed7aa', roughness: 0.55 });
      const torso = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.4, 0.8), shirtMat);
      torso.position.y = 0.7;
      const head = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.05, 1.05), skinMat);
      head.position.y = 1.95;
      const laptop = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.75, 0.12),
        new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#22d3ee', emissiveIntensity: 1.2 })
      );
      laptop.position.set(0, 0.85, 0.85);
      laptop.rotation.x = -0.35;
      dev.add(torso, head, laptop);

      const coffeeMug = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.42, 0.85, 10), whiteMat);
      coffeeMug.position.set(1.5, 1.72, 0.1);
      root.add(seat, back, dev, coffeeMug);
      updateFn = (_dt, elapsed, tp) => {
        if (tp > 0) {
          dev.position.y = 1.3 + Math.abs(Math.sin(tp * Math.PI * 5)) * 2.4;
          dev.rotation.y = Math.sin(tp * Math.PI * 6) * 0.55;
          coffeeMug.position.y = 1.72 + Math.abs(Math.sin(tp * Math.PI * 5)) * 1.4;
        } else {
          dev.position.y = 1.3;
          dev.rotation.y = 0;
          head.rotation.x = Math.sin(elapsed * 8) * 0.08;
          coffeeMug.position.y = 1.72;
        }
      };
    }

    root.traverse((obj) => {
      Object.assign(obj.userData, {
        interactiveKind: 'easter_egg',
        easterEggId: config.id,
      });
    });

    return {
      id: config.id,
      root,
      triggerTimer: 0,
      update: updateFn,
    };
  }

  private static buildBouncePad(pad: BouncePadConfig): THREE.Group {
    const g = new THREE.Group();
    g.name = `bounce_${pad.id}`;
    g.position.set(pad.position.x, pad.position.y, pad.position.z);

    const ring = new THREE.Mesh(
      new THREE.CylinderGeometry(pad.radius, pad.radius * 1.1, 0.6, 16),
      new THREE.MeshStandardMaterial({
        color: '#f43f5e',
        emissive: '#fb7185',
        emissiveIntensity: 0.65,
      })
    );
    ring.position.y = 0.3;
    g.add(ring);

    // 5 角海星弹跳垫核心
    const starMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#f59e0b',
      emissiveIntensity: 0.55,
    });
    const center = new THREE.Mesh(new THREE.SphereGeometry(pad.radius * 0.42, 10, 8), starMat);
    center.scale.set(1, 0.4, 1);
    center.position.y = 0.65;
    g.add(center);

    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2;
      const arm = new THREE.Mesh(new THREE.ConeGeometry(pad.radius * 0.28, pad.radius * 0.72, 6), starMat);
      arm.position.set(Math.cos(ang) * pad.radius * 0.5, 0.62, Math.sin(ang) * pad.radius * 0.5);
      arm.rotation.z = -Math.PI / 2;
      arm.rotation.y = -ang;
      g.add(arm);
    }

    return g;
  }
}
