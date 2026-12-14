import * as THREE from 'three';
import { EASTER_EGG_CONFIGS } from '../config/easterEggs';
import {
  HOME_BASE_PLOTS,
  NORTH_WORLD_GATES,
  PLAZA_CONFIG,
  UNIFIED_WORLD_BOUNDS,
  WORLDS_CONFIG,
} from '../config/worlds';
import type {
  ArmIndex,
  BossState,
  BouncePadConfig,
  EasterEggConfig,
  EasterEggId,
  FireworkLauncherConfig,
  FloatingIslandPadConfig,
  FragileWallConfig,
  IceWallGateConfig,
  NorthGateConfig,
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
import { buildCrossroadUnifiedWorld } from './CrossroadWorldBuilder';

// ============================================================================
// 通用安全销毁工具（严格跳过 userData.sharedResource === true 的共享资源）
// ============================================================================

function disposeMaterialAndTextures(mat: THREE.Material): void {
  if (mat.userData?.sharedResource === true) return;
  const matAny = mat as unknown as Record<string, unknown>;
  for (const key of ['map', 'emissiveMap', 'alphaMap', 'roughnessMap', 'metalnessMap', 'normalMap']) {
    const tex = matAny[key];
    if (tex instanceof THREE.Texture && tex.userData?.sharedResource !== true) {
      tex.dispose();
    }
  }
  mat.dispose();
}

export function disposeObject3DTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj.userData?.sharedResource === true) return;

    if (obj instanceof THREE.InstancedMesh) {
      if (obj.geometry && obj.geometry.userData?.sharedResource !== true) {
        obj.geometry.dispose();
      }
      if (Array.isArray(obj.material)) {
        for (const m of obj.material) disposeMaterialAndTextures(m);
      } else if (obj.material) {
        disposeMaterialAndTextures(obj.material);
      }
      if (typeof obj.dispose === 'function') {
        obj.dispose();
      }
      return;
    }

    if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
      if (obj.geometry && obj.geometry.userData?.sharedResource !== true) {
        obj.geometry.dispose();
      }
      if (Array.isArray(obj.material)) {
        for (const m of obj.material) disposeMaterialAndTextures(m);
      } else if (obj.material) {
        disposeMaterialAndTextures(obj.material);
      }
      return;
    }

    if (obj instanceof THREE.Sprite) {
      if (obj.material) {
        disposeMaterialAndTextures(obj.material);
      }
    }
  });
}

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
  private readonly wingL = new THREE.Group();
  private readonly wingR = new THREE.Group();
  private readonly bellyMesh: THREE.Mesh;
  private readonly bellyMat: THREE.MeshStandardMaterial;
  private readonly auraRing: THREE.Mesh;
  private readonly baseScale = 2.0;

  private elapsed = 0;
  private explodeAnim = 0;
  private readonly colorIce = new THREE.Color('#bae6fd');
  private readonly colorGold = new THREE.Color('#facc15');
  private readonly colorEmissiveBase = new THREE.Color('#38bdf8');
  private readonly colorEmissiveRage = new THREE.Color('#f59e0b');

  constructor(position: { x: number; y: number; z: number }, heightMeters = 22) {
    this.root.name = 'ne_ice_dragon_boss';
    this.root.position.set(position.x, position.y, position.z);

    const scaleFactor = Math.max(1.75, Math.min(2.25, heightMeters / 11));
    this.bodyGroup.scale.setScalar(scaleFactor);
    this.bodyGroup.position.set(0, 0.8, 0);
    this.root.add(this.bodyGroup);

    const frostMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.45 });
    const cyanScaleMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0ea5e9',
      emissiveIntensity: 0.28,
      roughness: 0.3,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#f59e0b',
      emissiveIntensity: 0.55,
      metalness: 0.72,
      roughness: 0.22,
    });

    // Bright cyan-gold pedestal
    const stage = new THREE.Mesh(
      new THREE.CylinderGeometry(7.2, 8.0, 0.9, 20),
      new THREE.MeshStandardMaterial({ color: '#fffdf7', roughness: 0.35 })
    );
    stage.position.y = 0.45;
    const stageRim = new THREE.Mesh(new THREE.TorusGeometry(7.4, 0.32, 8, 28), goldMat);
    stageRim.rotation.x = Math.PI / 2;
    stageRim.position.y = 0.92;
    this.root.add(stage, stageRim);

    // Legs & Tail
    for (const s of [-1, 1] as const) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.2, 1.8), cyanScaleMat);
      leg.position.set(s * 1.9, 1.2, 0.8);
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.9, 5), goldMat);
      claw.rotation.x = Math.PI / 2;
      claw.position.set(s * 1.9, 0.45, 2.0);
      this.bodyGroup.add(leg, claw);
    }
    const tail = new THREE.Mesh(new THREE.ConeGeometry(1.6, 5.2, 7), cyanScaleMat);
    tail.rotation.x = -Math.PI / 2.2;
    tail.position.set(0, 1.8, -3.2);
    const tailTip = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), goldMat);
    tailTip.position.set(0, 2.2, -5.8);
    this.bodyGroup.add(tail, tailTip);

    // Dragon Torso + Glowing Chest Core
    const torso = new THREE.Mesh(new THREE.IcosahedronGeometry(2.6, 1), cyanScaleMat);
    torso.scale.set(1.05, 1.18, 1.0);
    torso.position.set(0, 3.2, 0);
    this.bodyGroup.add(torso);

    this.bellyMat = new THREE.MeshStandardMaterial({
      color: '#bae6fd',
      emissive: '#38bdf8',
      emissiveIntensity: 0.55,
      roughness: 0.22,
    });
    this.bellyMesh = new THREE.Mesh(new THREE.OctahedronGeometry(1.65, 1), this.bellyMat);
    this.bellyMesh.position.set(0, 3.1, 1.55);
    this.bodyGroup.add(this.bellyMesh);

    // Neck & Dragon Head
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.55, 2.4, 8), frostMat);
    neck.position.set(0, 5.4, 0.4);
    neck.rotation.x = 0.2;
    const upperHead = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.6, 3.2), cyanScaleMat);
    upperHead.position.set(0, 6.9, 1.1);
    const snout = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.9, 1.6), frostMat);
    snout.position.set(0, 6.75, 2.9);
    this.bodyGroup.add(neck, upperHead, snout);

    // Royal Gold Horns & Glowing Eyes
    for (const s of [-1, 1] as const) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.4, 6), goldMat);
      horn.position.set(s * 1.15, 8.3, 0.1);
      horn.rotation.x = -0.55;
      horn.rotation.z = -s * 0.28;
      const eye = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 8, 6),
        new THREE.MeshStandardMaterial({ color: '#fde047', emissive: '#facc15', emissiveIntensity: 1.5 })
      );
      eye.position.set(s * 0.95, 7.15, 2.68);
      this.bodyGroup.add(horn, eye);
    }

    // Hinged Roaring Jaw
    this.jawPivot.position.set(0, 6.05, 1.0);
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.65, 2.4), frostMat);
    jaw.position.set(0, -0.3, 1.4);
    this.jawPivot.add(jaw);
    this.bodyGroup.add(this.jawPivot);

    // Articulated Ice-Gold Dragon Wings
    for (const s of [-1, 1] as const) {
      const wingPivot = s < 0 ? this.wingL : this.wingR;
      wingPivot.position.set(s * 1.6, 4.4, -0.5);
      const wingArm = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.45, 0.5), goldMat);
      wingArm.position.set(s * 2.1, 0.8, 0);
      wingArm.rotation.z = s * 0.35;
      const wingMembrane = new THREE.Mesh(new THREE.BoxGeometry(4.0, 2.4, 0.18), frostMat);
      wingMembrane.position.set(s * 2.2, 0.1, -0.2);
      wingMembrane.rotation.z = s * 0.28;
      wingPivot.add(wingArm, wingMembrane);
      this.bodyGroup.add(wingPivot);
    }

    // 22m Arena Target Ring
    this.auraRing = new THREE.Mesh(
      new THREE.TorusGeometry(19.5, 0.45, 8, 40),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#facc15', emissiveIntensity: 0.95 })
    );
    this.auraRing.rotation.x = Math.PI / 2;
    this.auraRing.position.y = 0.25;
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

    const swell = 1 + damageRatio * 0.45 + Math.sin(this.elapsed * (3 + damageRatio * 7)) * 0.06;
    this.bellyMesh.scale.setScalar(swell);
    this.bellyMat.color.lerpColors(this.colorIce, this.colorGold, damageRatio);
    this.bellyMat.emissive.lerpColors(this.colorEmissiveBase, this.colorEmissiveRage, damageRatio);
    this.bellyMat.emissiveIntensity = THREE.MathUtils.lerp(
      this.bellyMat.emissiveIntensity,
      0.5 + damageRatio * 1.4,
      Math.min(1, dt * 6)
    );

    const roarSpeed = bossState?.active ? 4.4 : 2.0;
    this.jawPivot.rotation.x = Math.max(0.12, (Math.sin(this.elapsed * roarSpeed) * 0.5 + 0.5) * 0.52);

    const flap = Math.sin(this.elapsed * (bossState?.active ? 5.2 : 2.4)) * 0.22;
    this.wingL.rotation.z = flap;
    this.wingR.rotation.z = -flap;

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
// V4 北墙 5 门阵列（W1 开放起跑拱门 + W2/W3/W4 浮岛传送门 + W5 预告门）
// ============================================================================

export class NorthWorldGateHandle {
  public readonly root = new THREE.Group();
  public readonly config: NorthGateConfig;

  private readonly pillarMat: THREE.MeshStandardMaterial;
  private readonly swirlRing?: THREE.Mesh;
  private readonly barrierMesh?: THREE.Mesh;
  private readonly barrierMat?: THREE.MeshBasicMaterial;
  private readonly startLineMat?: THREE.MeshStandardMaterial;
  private readonly sign: ReturnType<typeof createMutableBadgeSprite>;

  private elapsed = 0;
  private lastKey = '';
  private isUnlocked = false;
  private canAfford = false;

  constructor(config: NorthGateConfig) {
    this.config = config;
    this.root.name = `north_gate_${config.worldId}`;
    this.root.position.set(config.position.x, config.position.y, config.position.z);

    const gateWidth = config.isStartArch ? 30 : 14;
    const defaultSubtitle = config.isStartArch
      ? '过线即出雪球 · ROLL!'
      : config.isComingSoon
        ? '星际新赛季筹备中'
        : '点击或撞门传送浮岛';

    this.pillarMat = new THREE.MeshStandardMaterial({
      color: config.accentColor,
      emissive: config.accentColor,
      emissiveIntensity: 0.65,
      roughness: 0.28,
      metalness: 0.3,
    });

    const goldMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#f59e0b',
      emissiveIntensity: 0.75,
      metalness: 0.72,
      roughness: 0.22,
    });

    if (config.isStartArch) {
      // W1 开放式 30m 糖果起跑拱门（零阻挡屏障 + 发光起跑线）
      const halfSpan = gateWidth * 0.5 + 0.6;
      const whiteRedMat = new THREE.MeshStandardMaterial({
        color: '#ffffff',
        emissive: '#ef4444',
        emissiveIntensity: 0.28,
        roughness: 0.4,
      });
      for (const side of [-1, 1] as const) {
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.4, 2.8), goldMat);
        plinth.position.set(side * halfSpan, 0.7, 0);
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, 12.5, 10), whiteRedMat);
        pillar.position.set(side * halfSpan, 7.2, 0);
        const finial = new THREE.Mesh(new THREE.OctahedronGeometry(1.3, 0), goldMat);
        finial.position.set(side * halfSpan, 14.3, 0);
        this.root.add(plinth, pillar, finial);
      }

      const lintel = new THREE.Mesh(
        new THREE.BoxGeometry(gateWidth + 2.4, 2.1, 2.2),
        this.pillarMat
      );
      lintel.position.set(0, 13.8, 0);
      const topTrim = new THREE.Mesh(
        new THREE.BoxGeometry(gateWidth + 2.0, 0.55, 2.5),
        goldMat
      );
      topTrim.position.set(0, 15.0, 0);
      this.root.add(lintel, topTrim);

      this.startLineMat = new THREE.MeshStandardMaterial({
        color: '#ef4444',
        emissive: '#facc15',
        emissiveIntensity: 0.9,
        roughness: 0.3,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const startLine = new THREE.Mesh(
        new THREE.BoxGeometry(gateWidth, 0.08, 1.6),
        this.startLineMat
      );
      startLine.position.set(0, 0.05, 0);
      this.root.add(startLine);

      this.sign = createMutableBadgeSprite(
        `❄️ ${config.label}`,
        defaultSubtitle,
        config.accentColor,
        18,
        4.3
      );
      this.sign.sprite.position.set(0, 17.8, 0);
      this.root.add(this.sign.sprite);

      this.root.traverse((obj) => {
        Object.assign(obj.userData, {
          interactiveKind: 'north_start_arch',
          targetWorldId: config.worldId,
        });
      });
      return;
    }

    // W2/W3/W4/W5 紧凑北墙传送门（宽 14m）
    const halfSpan = gateWidth * 0.44;
    for (const side of [-1, 1] as const) {
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.2, 2.4), goldMat);
      plinth.position.set(side * halfSpan, 0.6, 0);
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.05, 10.2, 10), this.pillarMat);
      pillar.position.set(side * halfSpan, 6.2, 0);
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(1.1, 0), goldMat);
      gem.position.set(side * halfSpan, 12.1, 0);
      this.root.add(plinth, pillar, gem);
    }

    const lintel = new THREE.Mesh(
      new THREE.BoxGeometry(gateWidth * 0.94, 1.8, 2.1),
      this.pillarMat
    );
    lintel.position.set(0, 11.4, 0);
    this.root.add(lintel);

    this.barrierMat = new THREE.MeshBasicMaterial({
      color: config.accentColor,
      transparent: true,
      opacity: config.isComingSoon ? 0.24 : 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.barrierMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(gateWidth * 0.78, 9.5),
      this.barrierMat
    );
    this.barrierMesh.position.set(0, 5.2, 0);
    this.root.add(this.barrierMesh);

    this.swirlRing = new THREE.Mesh(
      new THREE.TorusGeometry(4.1, 0.32, 8, 24),
      new THREE.MeshStandardMaterial({
        color: config.accentColor,
        emissive: config.accentColor,
        emissiveIntensity: 1.25,
      })
    );
    this.swirlRing.position.set(0, 5.3, 0);
    this.swirlRing.visible = false;
    this.root.add(this.swirlRing);

    this.sign = createMutableBadgeSprite(
      config.isComingSoon ? config.label : `🔒 ${config.label}`,
      defaultSubtitle,
      config.accentColor,
      12.4,
      3.2
    );
    this.sign.sprite.position.set(0, 14.4, 0);
    this.root.add(this.sign.sprite);

    this.root.traverse((obj) => {
      Object.assign(obj.userData, {
        interactiveKind: 'north_world_gate',
        targetWorldId: config.worldId,
      });
    });
  }

  public setState(unlocked: boolean, canAfford: boolean, subtitle: string): void {
    if (this.config.isStartArch || this.config.worldId === 'w5_future') return;
    const key = `${unlocked}|${canAfford}|${subtitle}`;
    if (key === this.lastKey) return;
    this.lastKey = key;
    this.isUnlocked = unlocked;
    this.canAfford = canAfford;

    if (unlocked) {
      if (this.swirlRing) this.swirlRing.visible = true;
      if (this.barrierMat) {
        this.barrierMat.color.set('#38bdf8');
        this.barrierMat.opacity = 0.28;
      }
      this.pillarMat.color.set('#22c55e');
      this.pillarMat.emissive.set('#16a34a');
      this.pillarMat.emissiveIntensity = 0.95;
      this.sign.update(`✨ ${this.config.label} · 点击/撞门直飞`, subtitle || '浮岛已解锁', '#4ade80');
      return;
    }

    if (this.swirlRing) this.swirlRing.visible = false;
    if (canAfford) {
      this.pillarMat.color.set('#4ade80');
      this.pillarMat.emissive.set('#22c55e');
      this.pillarMat.emissiveIntensity = 1.05;
      this.barrierMat?.color.set('#4ade80');
      this.sign.update(`🔓 可解锁 · ${this.config.label}`, subtitle, '#4ade80');
    } else {
      this.pillarMat.color.set(this.config.accentColor);
      this.pillarMat.emissive.set(this.config.accentColor);
      this.pillarMat.emissiveIntensity = 0.72;
      this.barrierMat?.color.set(this.config.accentColor);
      this.sign.update(`🔒 ${this.config.label}`, subtitle || '未解锁 · 收集雪球开启', '#fb7185');
    }
  }

  public update(dt: number): void {
    this.elapsed += dt;
    if (this.startLineMat) {
      this.startLineMat.emissiveIntensity = 0.75 + Math.sin(this.elapsed * 4.2) * 0.25;
      return;
    }
    if (this.swirlRing && this.swirlRing.visible) {
      this.swirlRing.rotation.z += dt * 2.1;
      const s = 0.94 + Math.sin(this.elapsed * 3.6) * 0.08;
      this.swirlRing.scale.setScalar(s);
    }
    if (this.barrierMat) {
      const baseOp = this.isUnlocked ? 0.24 : this.canAfford ? 0.36 : 0.26;
      this.barrierMat.opacity = baseOp + Math.sin(this.elapsed * 3.2) * 0.08;
    }
  }
}

// ============================================================================
// 云端 3 岛高空轻量 LOD 天际线（严格 fog:false + 全3岛总计 <= 18 DrawCall）
// ============================================================================

export class SkyIslandLodHandle {
  public readonly root = new THREE.Group();
  public readonly worldId: PlayableWorldId;

  private readonly baseY: number;
  private readonly heroAccent: THREE.Mesh;
  private readonly lockMist: THREE.Mesh;
  private readonly unlockArc: THREE.Mesh;
  private elapsed = 0;
  private unlocked = false;

  constructor(worldId: PlayableWorldId) {
    this.worldId = worldId;
    this.root.name = `sky_island_lod_${worldId}`;

    const coords: Record<'w2' | 'w3' | 'w4', [number, number, number]> = {
      w2: [105, 50, -225],
      w3: [-108, 56, -245],
      w4: [8, 72, -285],
    };
    const [x, y, z] = coords[worldId as 'w2' | 'w3' | 'w4'] ?? [105, 50, -225];
    this.baseY = y;
    this.root.position.set(x, y, z);

    const noFogMat = (params: THREE.MeshStandardMaterialParameters) =>
      new THREE.MeshStandardMaterial({ ...params, fog: false });

    if (worldId === 'w2') {
      // W2 热带火山浮岛（6 个 Mesh，无雾）
      const underCone = new THREE.Mesh(
        new THREE.ConeGeometry(34, 26, 7),
        noFogMat({ color: '#78350f', roughness: 0.85 })
      );
      underCone.rotation.x = Math.PI;
      underCone.position.y = -15;

      const deck = new THREE.Mesh(
        new THREE.CylinderGeometry(36, 33, 4.5, 10),
        noFogMat({ color: '#fde68a', emissive: '#f59e0b', emissiveIntensity: 0.16, roughness: 0.65 })
      );
      deck.position.y = 0;

      const volcano = new THREE.Mesh(
        new THREE.ConeGeometry(16, 26, 8),
        noFogMat({ color: '#451a03', roughness: 0.8 })
      );
      volcano.position.y = 14;

      this.heroAccent = new THREE.Mesh(
        new THREE.SphereGeometry(6.8, 10, 8),
        noFogMat({ color: '#fb923c', emissive: '#ef4444', emissiveIntensity: 1.5 })
      );
      this.heroAccent.position.y = 26.5;

      this.lockMist = new THREE.Mesh(
        new THREE.TorusGeometry(28, 7.5, 6, 16),
        new THREE.MeshBasicMaterial({
          color: '#e2e8f0',
          transparent: true,
          opacity: 0.52,
          fog: false,
        })
      );
      this.lockMist.rotation.x = Math.PI / 2;
      this.lockMist.position.y = 9;

      this.unlockArc = new THREE.Mesh(
        new THREE.TorusGeometry(42, 1.7, 6, 24, Math.PI),
        noFogMat({ color: '#38bdf8', emissive: '#22d3ee', emissiveIntensity: 1.25 })
      );
      this.unlockArc.position.y = 6;
      this.unlockArc.visible = false;

      this.root.add(underCone, deck, volcano, this.heroAccent, this.lockMist, this.unlockArc);
    } else if (worldId === 'w3') {
      // W3 赛博霓虹浮岛（6 个 Mesh，无雾）
      const underCone = new THREE.Mesh(
        new THREE.ConeGeometry(34, 26, 6),
        noFogMat({ color: '#1e1b4b', roughness: 0.6, metalness: 0.35 })
      );
      underCone.rotation.x = Math.PI;
      underCone.position.y = -15;

      const deck = new THREE.Mesh(
        new THREE.CylinderGeometry(36, 32, 4.5, 6),
        noFogMat({ color: '#0f172a', emissive: '#0ea5e9', emissiveIntensity: 0.35, roughness: 0.35 })
      );
      deck.position.y = 0;

      const cyberSpire = new THREE.Mesh(
        new THREE.OctahedronGeometry(15.5, 0),
        noFogMat({ color: '#22d3ee', emissive: '#06b6d4', emissiveIntensity: 0.85, roughness: 0.2 })
      );
      cyberSpire.scale.set(0.85, 1.85, 0.85);
      cyberSpire.position.y = 19;

      this.heroAccent = new THREE.Mesh(
        new THREE.TorusGeometry(26, 1.5, 6, 24),
        noFogMat({ color: '#e879f9', emissive: '#d946ef', emissiveIntensity: 1.5 })
      );
      this.heroAccent.rotation.x = Math.PI / 2.6;
      this.heroAccent.position.y = 18;

      this.lockMist = new THREE.Mesh(
        new THREE.TorusGeometry(28, 7.5, 6, 16),
        new THREE.MeshBasicMaterial({
          color: '#cbd5e1',
          transparent: true,
          opacity: 0.48,
          fog: false,
        })
      );
      this.lockMist.rotation.x = Math.PI / 2;
      this.lockMist.position.y = 10;

      this.unlockArc = new THREE.Mesh(
        new THREE.TorusGeometry(42, 1.7, 6, 24, Math.PI),
        noFogMat({ color: '#22d3ee', emissive: '#e879f9', emissiveIntensity: 1.3 })
      );
      this.unlockArc.position.y = 6;
      this.unlockArc.visible = false;

      this.root.add(underCone, deck, cyberSpire, this.heroAccent, this.lockMist, this.unlockArc);
    } else {
      // W4 金龙宝塔浮岛（6 个 Mesh，无雾）
      const underCone = new THREE.Mesh(
        new THREE.ConeGeometry(36, 28, 7),
        noFogMat({ color: '#7f1d1d', roughness: 0.78 })
      );
      underCone.rotation.x = Math.PI;
      underCone.position.y = -16;

      const deck = new THREE.Mesh(
        new THREE.CylinderGeometry(38, 34, 4.8, 10),
        noFogMat({ color: '#991b1b', emissive: '#dc2626', emissiveIntensity: 0.25, roughness: 0.45 })
      );
      deck.position.y = 0;

      const pagoda = new THREE.Mesh(
        new THREE.ConeGeometry(16, 36, 8),
        noFogMat({
          color: '#facc15',
          emissive: '#f59e0b',
          emissiveIntensity: 0.72,
          metalness: 0.65,
          roughness: 0.25,
        })
      );
      pagoda.position.y = 20;

      this.heroAccent = new THREE.Mesh(
        new THREE.TorusGeometry(22, 1.8, 6, 20),
        noFogMat({ color: '#fde047', emissive: '#fbbf24', emissiveIntensity: 1.55 })
      );
      this.heroAccent.rotation.x = Math.PI / 2;
      this.heroAccent.position.y = 24;

      this.lockMist = new THREE.Mesh(
        new THREE.TorusGeometry(30, 7.5, 6, 16),
        new THREE.MeshBasicMaterial({
          color: '#fef08a',
          transparent: true,
          opacity: 0.45,
          fog: false,
        })
      );
      this.lockMist.rotation.x = Math.PI / 2;
      this.lockMist.position.y = 12;

      this.unlockArc = new THREE.Mesh(
        new THREE.TorusGeometry(44, 1.8, 6, 24, Math.PI),
        noFogMat({ color: '#facc15', emissive: '#f97316', emissiveIntensity: 1.35 })
      );
      this.unlockArc.position.y = 7;
      this.unlockArc.visible = false;

      this.root.add(underCone, deck, pagoda, this.heroAccent, this.lockMist, this.unlockArc);
    }

    this.root.traverse((obj) => {
      Object.assign(obj.userData, {
        interactiveKind: 'sky_island_lod',
        targetWorldId: worldId,
      });
    });
  }

  public setUnlocked(unlocked: boolean): void {
    if (this.unlocked === unlocked) return;
    this.unlocked = unlocked;
    this.lockMist.visible = !unlocked;
    this.unlockArc.visible = unlocked;
  }

  public update(dt: number): void {
    this.elapsed += dt;
    const phase = this.worldId === 'w2' ? 0 : this.worldId === 'w3' ? 2.1 : 4.2;
    this.root.position.y = this.baseY + Math.sin(this.elapsed * 0.75 + phase) * 1.8;
    this.heroAccent.rotation.y += dt * 0.8;
    if (this.lockMist.visible) {
      this.lockMist.rotation.z += dt * 0.25;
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

export class FragileWallHandle {
  public readonly root = new THREE.Group();
  public readonly wall: FragileWallConfig;
  private readonly intactGroup = new THREE.Group();
  private readonly brokenGroup = new THREE.Group();
  private readonly panelMat: THREE.MeshStandardMaterial;
  private readonly pillarMat: THREE.MeshStandardMaterial;
  private readonly lockedBadge: THREE.Sprite;
  private readonly readyBadge: THREE.Sprite;
  private isBroken = false;
  private isReady = false;

  constructor(wall: FragileWallConfig) {
    this.wall = wall;
    this.root.name = `fragile_wall_${wall.id}`;
    this.root.position.set(wall.position.x, wall.position.y, wall.position.z);

    const halfW = wall.size.x * 0.5;
    this.panelMat = new THREE.MeshStandardMaterial({
      color: wall.color,
      emissive: wall.color,
      emissiveIntensity: 0.48,
      transparent: true,
      opacity: 0.52,
      roughness: 0.16,
      depthWrite: false,
    });
    this.pillarMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: wall.color,
      emissiveIntensity: 0.75,
      roughness: 0.25,
    });

    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(wall.size.x, wall.size.y, Math.min(2.2, wall.size.z)),
      this.panelMat
    );
    slab.position.y = wall.size.y * 0.5;
    this.intactGroup.add(slab);

    const pillarGeo = new THREE.CylinderGeometry(0.95, 1.2, wall.size.y + 1.4, 8);
    for (const side of [-1, 1] as const) {
      const pillar = new THREE.Mesh(pillarGeo, this.pillarMat);
      pillar.position.set(side * halfW, (wall.size.y + 1.4) * 0.5, 0);
      this.intactGroup.add(pillar);
    }

    this.lockedBadge = createMutableBadgeSprite(
      wall.label,
      `REQ ${wall.requiredDiameter.toFixed(1)}m`,
      '#f43f5e',
      20,
      4.8
    ).sprite;
    this.lockedBadge.position.set(0, wall.size.y + 3.2, 0);

    this.readyBadge = createMutableBadgeSprite(
      'SMASH! GO!',
      `${wall.requiredDiameter.toFixed(1)}m+ READY!`,
      '#22c55e',
      20,
      4.8
    ).sprite;
    this.readyBadge.position.set(0, wall.size.y + 3.2, 0);
    this.readyBadge.visible = false;

    this.intactGroup.add(this.lockedBadge, this.readyBadge);

    const shardGeo = new THREE.OctahedronGeometry(1.1, 0);
    for (const side of [-1, 1] as const) {
      const stump = new THREE.Mesh(shardGeo, this.pillarMat);
      stump.position.set(side * halfW, 0.75, 0);
      stump.scale.set(1.2, 0.8, 1.2);
      this.brokenGroup.add(stump);
    }
    this.brokenGroup.visible = false;

    this.root.add(this.intactGroup, this.brokenGroup);
    this.root.traverse((obj) => {
      Object.assign(obj.userData, {
        interactiveKind: 'fragile_wall',
        fragileWallId: wall.id,
      });
    });
  }

  public setReady(canBreak: boolean): void {
    if (this.isReady === canBreak) return;
    this.isReady = canBreak;
    this.lockedBadge.visible = !canBreak;
    this.readyBadge.visible = canBreak;
    if (canBreak) {
      this.panelMat.color.set('#4ade80');
      this.panelMat.emissive.set('#22c55e');
      this.panelMat.emissiveIntensity = 0.75;
      this.pillarMat.emissive.set('#22c55e');
    } else {
      this.panelMat.color.set(this.wall.color);
      this.panelMat.emissive.set(this.wall.color);
      this.panelMat.emissiveIntensity = 0.48;
      this.pillarMat.emissive.set(this.wall.color);
    }
  }

  public setBroken(broken: boolean): void {
    if (this.isBroken === broken) return;
    this.isBroken = broken;
    this.intactGroup.visible = !broken;
    this.brokenGroup.visible = broken;
  }
}

export interface UnifiedWorldHandle {
  readonly root: THREE.Group;
  readonly southAvenueGroup: THREE.Group;
  readonly plazaGroup: THREE.Group;
  readonly zoneGroups: Record<PlayableWorldId, THREE.Group>;
  readonly basePlots: BasePlotHandle[];
  readonly worldUnlockGates: Map<PlayableWorldId, WorldUnlockGateHandle>;
  readonly fragileWallHandles: Map<string, FragileWallHandle>;
  readonly bouncePadMeshes: Map<string, THREE.Group>;
  readonly fireworkLauncherMeshes: Map<string, THREE.Group>;
  readonly boostZoneMeshes: THREE.Group[];
  readonly easterEggHandles: Map<EasterEggId, THREE.Group>;
  readonly northGates: Map<NorthGateConfig['worldId'], NorthWorldGateHandle>;
  readonly skyIslands: Map<PlayableWorldId, SkyIslandLodHandle>;
  readonly bossHandle: PlazaBossHandle;
  readonly topGifterStatue: TopGifterStatueHandle;
  readonly top3Podium: Top3PodiumHandle;
  readonly skyColossus: SkyColossusHandle;
  setArmWorldTheme: (armIndex: ArmIndex, worldId: PlayableWorldId) => void;
  setFragileWallReady: (wallId: string, canBreak: boolean) => void;
  setPolicyRestricted?: (restricted: boolean) => void;
  triggerEasterEggVisual: (id: EasterEggId) => void;
  setWorldGateState: (
    worldId: PlayableWorldId,
    unlocked: boolean,
    canAfford: boolean,
    subtitle: string
  ) => void;
  setFragileWallBroken: (wallId: string, broken: boolean) => void;
  ensureFloatingIsland: (worldId: PlayableWorldId) => void;
  unloadFloatingIslandsExcept: (keepWorldId: PlayableWorldId | null) => void;
  updateVisibilityForWorld: (activeWorldId: WorldId) => void;
  updateSkyIslands: (
    dt: number,
    unlockedWorlds?: ReadonlySet<PlayableWorldId> | PlayableWorldId[]
  ) => void;
  getSkyIslandWorldPosition: (worldId: PlayableWorldId) => THREE.Vector3;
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
    if (!this.candyTex) {
      this.candyTex = createStripeCandyTexture();
      this.candyTex.userData.sharedResource = true;
    }
    return this.candyTex;
  }

  private static getCyberGridTex(): THREE.CanvasTexture {
    if (!this.cyberGridTex) {
      this.cyberGridTex = createCyberGridTexture();
      this.cyberGridTex.userData.sharedResource = true;
    }
    return this.cyberGridTex;
  }

  private static getPlazaMosaicTex(): THREE.CanvasTexture {
    if (!this.plazaMosaicTex) {
      this.plazaMosaicTex = createPlazaMosaicTexture();
      this.plazaMosaicTex.userData.sharedResource = true;
    }
    return this.plazaMosaicTex;
  }

  private static getW4MosaicTex(): THREE.CanvasTexture {
    if (!this.w4MosaicTex) {
      this.w4MosaicTex = createW4MosaicTexture();
      this.w4MosaicTex.userData.sharedResource = true;
    }
    return this.w4MosaicTex;
  }

  private static getW1SnowTex(): THREE.CanvasTexture {
    if (!this.w1SnowTex) {
      this.w1SnowTex = createW1SnowTexture();
      this.w1SnowTex.userData.sharedResource = true;
    }
    return this.w1SnowTex;
  }

  private static getWovenCarpetTex(): THREE.CanvasTexture {
    if (!this.wovenCarpetTex) {
      this.wovenCarpetTex = createWovenCarpetTexture();
      this.wovenCarpetTex.userData.sharedResource = true;
    }
    return this.wovenCarpetTex;
  }

  private static getW2SandTex(): THREE.CanvasTexture {
    if (!this.w2SandTex) {
      this.w2SandTex = createW2SandTexture();
      this.w2SandTex.userData.sharedResource = true;
    }
    return this.w2SandTex;
  }

  private static getW2FoamTex(): THREE.CanvasTexture {
    if (!this.w2FoamTex) {
      this.w2FoamTex = createW2FoamTexture();
      this.w2FoamTex.userData.sharedResource = true;
    }
    return this.w2FoamTex;
  }

  private static getClockFaceTex(): THREE.CanvasTexture {
    if (!this.clockFaceTex) {
      this.clockFaceTex = createClockFaceTexture();
      this.clockFaceTex.userData.sharedResource = true;
    }
    return this.clockFaceTex;
  }

  private static foodCache: {
    goldGeo: THREE.OctahedronGeometry;
    goldMat: THREE.MeshStandardMaterial;
    caneGeo: THREE.CylinderGeometry;
    caneMat: THREE.MeshStandardMaterial;
    hookGeo: THREE.TorusGeometry;
    hookMat: THREE.MeshStandardMaterial;
    pineGeo: THREE.IcosahedronGeometry;
    pineMat: THREE.MeshStandardMaterial;
    leafGeo: THREE.ConeGeometry;
    leafMat: THREE.MeshStandardMaterial;
    cyberGeo: THREE.OctahedronGeometry;
    cyberMat: THREE.MeshStandardMaterial;
    ingotBoatGeo: THREE.BoxGeometry;
    ingotDomeGeo: THREE.SphereGeometry;
    ingotMat: THREE.MeshStandardMaterial;
  } | null = null;

  private static getFoodCache() {
    if (this.foodCache) return this.foodCache;
    const markGeo = <T extends THREE.BufferGeometry>(geo: T): T => {
      geo.userData.sharedResource = true;
      return geo;
    };
    const markMat = <T extends THREE.Material>(mat: T): T => {
      mat.userData.sharedResource = true;
      return mat;
    };
    this.foodCache = {
      goldGeo: markGeo(new THREE.OctahedronGeometry(0.7, 0)),
      goldMat: markMat(
        new THREE.MeshStandardMaterial({
          color: '#facc15',
          emissive: '#f59e0b',
          emissiveIntensity: 0.9,
          metalness: 0.75,
          roughness: 0.2,
        })
      ),
      caneGeo: markGeo(new THREE.CylinderGeometry(0.16, 0.16, 1.35, 8)),
      caneMat: markMat(new THREE.MeshStandardMaterial({ map: this.getCandyTex(), roughness: 0.4 })),
      hookGeo: markGeo(new THREE.TorusGeometry(0.24, 0.14, 6, 12, Math.PI)),
      hookMat: markMat(new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.4 })),
      pineGeo: markGeo(new THREE.IcosahedronGeometry(0.52, 0)),
      pineMat: markMat(
        new THREE.MeshStandardMaterial({
          color: '#facc15',
          emissive: '#eab308',
          emissiveIntensity: 0.25,
        })
      ),
      leafGeo: markGeo(new THREE.ConeGeometry(0.35, 0.55, 5)),
      leafMat: markMat(new THREE.MeshStandardMaterial({ color: '#22c55e' })),
      cyberGeo: markGeo(new THREE.OctahedronGeometry(0.6, 0)),
      cyberMat: markMat(
        new THREE.MeshStandardMaterial({
          color: '#22d3ee',
          emissive: '#e879f9',
          emissiveIntensity: 0.9,
          roughness: 0.15,
        })
      ),
      ingotBoatGeo: markGeo(new THREE.BoxGeometry(1.05, 0.38, 0.58)),
      ingotDomeGeo: markGeo(new THREE.SphereGeometry(0.32, 8, 6)),
      ingotMat: markMat(
        new THREE.MeshStandardMaterial({
          color: '#facc15',
          emissive: '#f59e0b',
          emissiveIntensity: 0.75,
          metalness: 0.85,
          roughness: 0.18,
        })
      ),
    };
    return this.foodCache;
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
   * 构建 100/100 中心岛 (Hub + W1) × W2/W3/W4 按需浮岛架构：
   * - 中心岛 (0,0,0)：半圆形 6 人炫耀大厅 (z∈[-10,+60]) 无缝对接 W1 北极雪坡 (z∈[-190,-8])
   *   - 正北 x∈[-14,+14] 28m 黄金大道永久无遮挡
   *   - 东侧 (26,-2) 篝火与 50m Boss / 西侧 (-26,-4) Top-3 领奖台 / (46,16) Top Gifter 雕像
   * - W2 (2400,0,0) / W3 (0,0,-2400) / W4 (-2400,0,0)：按需构建与安全销毁，显存与 DrawCall 始终 O(1)
   */
  /**
   * V6.6 Crossroad Hub + 4-Arm Dynamic Racetrack
   */
  public static buildUnifiedWorld(): UnifiedWorldHandle {
    return buildCrossroadUnifiedWorld({
      createFragileWall: (wall) => new FragileWallHandle(wall),
      createBoss: (pos, heightMeters) => new PlazaBossHandle(pos, heightMeters),
      createSkyColossus: () => new SkyColossusHandle(),
      createEasterEgg: (cfg) => this.buildEasterEggSetpiece(cfg),
      createBouncePad: (pad) => this.buildBouncePad(pad),
      createFireworkLauncher: (ln) => this.buildFireworkLauncher(ln),
      createBoostZone: (bz) => this.buildBoostZone(bz),
      createWorldUnlockGate: (wid) => {
        const cfg = WORLDS_CONFIG[wid].unlockGate ?? {
          worldId: wid,
          z: -204,
          width: 28,
          label: WORLDS_CONFIG[wid].name,
          accentColor: WORLDS_CONFIG[wid].themeAccentColor,
        };
        return new WorldUnlockGateHandle(wid, cfg);
      },
      getCandyTex: () => this.getCandyTex(),
      getW1SnowTex: () => this.getW1SnowTex(),
      getW2SandTex: () => this.getW2SandTex(),
      getClockFaceTex: () => this.getClockFaceTex(),
    });
  }

  public static buildUnifiedContinent(): UnifiedWorldHandle {
    return this.buildUnifiedWorld();
  }

  private static buildLegacyUnifiedContinent(): UnifiedWorldHandle {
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
    zoneGroups.w2.name = 'floating_island_w2';
    zoneGroups.w3.name = 'floating_island_w3';
    zoneGroups.w4.name = 'floating_island_w4';
    zoneGroups.w2.visible = false;
    zoneGroups.w3.visible = false;
    zoneGroups.w4.visible = false;

    root.add(
      southAvenueGroup,
      plazaGroup,
      zoneGroups.w1,
      zoneGroups.w2,
      zoneGroups.w3,
      zoneGroups.w4
    );

    // 1. V4 中心大厅地板（x∈[-92,+118], z∈[-4,+136]，内含 30m 极速黄金大道 + 四大低矮商业角设施）
    this.buildSouthAvenueFloorAndProps(southAvenueGroup);

    // 1.5 北墙 5 门阵列（z = +2: W3 / W5 预告 / W1 起跑拱门 / W2 / W4）
    const northGates = new Map<NorthGateConfig['worldId'], NorthWorldGateHandle>();
    for (const gateCfg of NORTH_WORLD_GATES) {
      const gate = new NorthWorldGateHandle(gateCfg);
      northGates.set(gateCfg.worldId, gate);
      southAvenueGroup.add(gate.root);
    }

    // 1.6 云端 3 岛高空轻量 LOD 天际线（严格 fog:false，总 DrawCall <= 18）
    const skyIslands = new Map<PlayableWorldId, SkyIslandLodHandle>();
    for (const wid of ['w2', 'w3', 'w4'] as const) {
      const island = new SkyIslandLodHandle(wid);
      skyIslands.set(wid, island);
      southAvenueGroup.add(island.root);
    }

    // 2. 6 块外环玩家基地（28×28m U型外环排布）
    const basePlots = HOME_BASE_PLOTS.map((plot) => new BasePlotHandle('w1', plot));
    for (const plot of basePlots) {
      southAvenueGroup.add(plot.root);
    }

    // 3. 狂欢广场（低矮开放四角设施 <=3.5m + 东侧 50m Boss (+96,0,-34)）
    const campfireFlames = this.buildPlazaCampfire(plazaGroup);
    this.buildUnifiedPlazaAccents(plazaGroup);
    const bossHandle = new PlazaBossHandle(
      PLAZA_CONFIG.bossPosition,
      PLAZA_CONFIG.bossHeightMeters
    );
    const topGifterStatue = BaseBuilder.buildTopGifterStatue(
      PLAZA_CONFIG.topGifterStatuePosition
    );
    // 严格控制中央广场高度 <= 3.5m，不挡外环基地视线
    topGifterStatue.root.scale.setScalar(0.39);
    const top3Podium = BaseBuilder.buildTop3Podium(PLAZA_CONFIG.podiumPosition);
    top3Podium.root.scale.setScalar(0.5);
    bossHandle.root.traverse((obj) => {
      Object.assign(obj.userData, { interactiveKind: 'plaza_boss' });
    });
    top3Podium.root.traverse((obj) => {
      Object.assign(obj.userData, { interactiveKind: 'plaza_podium' });
    });
    topGifterStatue.root.traverse((obj) => {
      Object.assign(obj.userData, { interactiveKind: 'plaza_party_altar' });
    });
    plazaGroup.add(bossHandle.root, topGifterStatue.root, top3Podium.root);

    // 4. 运行期状态追踪（按所属世界分组以便浮岛卸载时精准回收）
    const bouncePadMeshes = new Map<string, THREE.Group>();
    const fireworkLauncherMeshes = new Map<string, THREE.Group>();
    const boostZoneMeshes: THREE.Group[] = [];
    const fragileWallHandles = new Map<string, FragileWallHandle>();
    const brokenFragileWalls = new Set<string>();
    const worldUnlockGates = new Map<PlayableWorldId, WorldUnlockGateHandle>();
    const gateCachedStates = new Map<
      PlayableWorldId,
      { unlocked: boolean; canAfford: boolean; subtitle: string }
    >();
    const easterEggHandles = new Map<EasterEggId, THREE.Group>();
    const easterEggRuntimes = new Map<EasterEggId, EasterEggVisualRuntime>();
    const padAnimations = new Map<string, number>();
    const launcherAnimations = new Map<string, number>();
    const neonGateRingsByWorld = new Map<PlayableWorldId, THREE.Mesh[]>();
    const boostZonesByWorld = new Map<PlayableWorldId, THREE.Group[]>();
    const fragileWallsByWorld = new Map<PlayableWorldId, string[]>();
    const bouncePadsByWorld = new Map<PlayableWorldId, string[]>();
    const launchersByWorld = new Map<PlayableWorldId, string[]>();
    const easterEggsByWorld = new Map<PlayableWorldId, EasterEggId[]>();
    const nextGateByHostWorld = new Map<PlayableWorldId, PlayableWorldId>();

    const landmarks: AnimatedLandmarksState = {
      w1FerrisCabins: [],
      w1ClockHands: [],
      w1TrainPuffs: [],
      w2VolcanoOrbs: [],
      w3MechaRings: [],
      w4PagodaRings: [],
      w4SkyLanterns: [],
    };
    let w2TideWaveMesh: THREE.Mesh | null = null;
    let w4FireworkClusters: THREE.Group[] = [];
    const builtFloatingIslands = new Set<PlayableWorldId>();

    // 构建中心岛 W1 北极雪坡 (z∈[-190,-8])
    this.buildUnifiedW1Zone(zoneGroups.w1, landmarks);

    // 挂载中心岛 (W1 + Hub) 彩蛋、脆障墙、加速带与 W2 解锁拱门
    const w1Cfg = WORLDS_CONFIG.w1;
    const w1Boosts: THREE.Group[] = [];
    for (const zone of w1Cfg.boostZones) {
      const { group } = this.buildBoostZone(zone);
      zoneGroups.w1.add(group);
      boostZoneMeshes.push(group);
      w1Boosts.push(group);
    }
    boostZonesByWorld.set('w1', w1Boosts);

    const w1WallIds: string[] = [];
    for (const fw of w1Cfg.fragileWalls ?? []) {
      const handle = new FragileWallHandle(fw);
      zoneGroups.w1.add(handle.root);
      fragileWallHandles.set(fw.id, handle);
      w1WallIds.push(fw.id);
    }
    fragileWallsByWorld.set('w1', w1WallIds);

    for (const eggCfg of EASTER_EGG_CONFIGS) {
      if (eggCfg.worldId !== 'w1') continue;
      const runtime = this.buildEasterEggSetpiece(eggCfg);
      easterEggHandles.set(eggCfg.id, runtime.root);
      easterEggRuntimes.set(eggCfg.id, runtime);
      if (eggCfg.position.z >= PLAZA_CONFIG.startLineZ) {
        southAvenueGroup.add(runtime.root);
      } else {
        zoneGroups.w1.add(runtime.root);
      }
    }

    const w2GateCfg = WORLDS_CONFIG.w2.unlockGate;
    if (w2GateCfg) {
      const gate = new WorldUnlockGateHandle('w2', w2GateCfg);
      zoneGroups.w1.add(gate.root);
      worldUnlockGates.set('w2', gate);
    }

    // 动态全服天空巨像
    const skyColossus = new SkyColossusHandle();
    root.add(skyColossus.root);

    const ensureFloatingIsland = (worldId: PlayableWorldId): void => {
      if (worldId === 'w1' || builtFloatingIslands.has(worldId)) return;
      builtFloatingIslands.add(worldId);

      const cfg = WORLDS_CONFIG[worldId];
      const zg = zoneGroups[worldId];
      zg.position.set(cfg.center.x, cfg.center.y, cfg.center.z);

      if (worldId === 'w2') {
        w2TideWaveMesh = this.buildFloatingW2Island(zg, landmarks);
      } else if (worldId === 'w3') {
        this.buildFloatingW3Island(zg, landmarks);
      } else {
        w4FireworkClusters = this.buildFloatingW4Island(zg, landmarks);
      }

      // 加速坡 / 霓虹光门 / 龙坡
      const worldBoosts: THREE.Group[] = [];
      const worldNeonRings: THREE.Mesh[] = [];
      for (const zone of cfg.boostZones) {
        const { group, spinningRing } = this.buildBoostZone(zone);
        zg.add(group);
        boostZoneMeshes.push(group);
        worldBoosts.push(group);
        if (spinningRing) worldNeonRings.push(spinningRing);
      }
      boostZonesByWorld.set(worldId, worldBoosts);
      neonGateRingsByWorld.set(worldId, worldNeonRings);

      // 弹跳垫 (W2)
      const worldPads: string[] = [];
      for (const pad of cfg.bouncePads) {
        const pg = this.buildBouncePad(pad);
        zg.add(pg);
        bouncePadMeshes.set(pad.id, pg);
        padAnimations.set(pad.id, 0);
        worldPads.push(pad.id);
      }
      bouncePadsByWorld.set(worldId, worldPads);

      // 烟花炮台 (W4)
      const worldLaunchers: string[] = [];
      for (const launcher of cfg.fireworkLaunchers) {
        const lg = this.buildFireworkLauncher(launcher);
        zg.add(lg);
        fireworkLauncherMeshes.set(launcher.id, lg);
        launcherAnimations.set(launcher.id, 0);
        worldLaunchers.push(launcher.id);
      }
      launchersByWorld.set(worldId, worldLaunchers);

      // 2 道半宽可绕行脆障墙
      const wallIds: string[] = [];
      for (const fw of cfg.fragileWalls ?? []) {
        const handle = new FragileWallHandle(fw);
        handle.setBroken(brokenFragileWalls.has(fw.id));
        zg.add(handle.root);
        fragileWallHandles.set(fw.id, handle);
        wallIds.push(fw.id);
      }
      fragileWallsByWorld.set(worldId, wallIds);

      // 该浮岛专属彩蛋（从世界坐标减去 center 转为浮岛局部坐标）
      const worldEggs: EasterEggId[] = [];
      for (const eggCfg of EASTER_EGG_CONFIGS) {
        if (eggCfg.worldId !== worldId) continue;
        const localCfg: EasterEggConfig = {
          ...eggCfg,
          position: {
            x: eggCfg.position.x - cfg.center.x,
            y: eggCfg.position.y - cfg.center.y,
            z: eggCfg.position.z - cfg.center.z,
          },
        };
        const runtime = this.buildEasterEggSetpiece(localCfg);
        easterEggHandles.set(eggCfg.id, runtime.root);
        easterEggRuntimes.set(eggCfg.id, runtime);
        zg.add(runtime.root);
        worldEggs.push(eggCfg.id);
      }
      easterEggsByWorld.set(worldId, worldEggs);

      // 浮岛南端免费回收炸宠圈 & 免费回大厅传送门
      if (cfg.islandPads) {
        this.buildFloatingIslandPads(zg, worldId, cfg.islandPads);
      }

      // 浮岛北端通往下一世界的解锁拱门（W2 岛放 W3 门，W3 岛放 W4 门）
      const nextWorldId: PlayableWorldId | null =
        worldId === 'w2' ? 'w3' : worldId === 'w3' ? 'w4' : null;
      if (nextWorldId) {
        const nextGateCfg = WORLDS_CONFIG[nextWorldId].unlockGate;
        if (nextGateCfg) {
          const gate = new WorldUnlockGateHandle(nextWorldId, nextGateCfg);
          const cached = gateCachedStates.get(nextWorldId);
          if (cached) {
            gate.setState(cached.unlocked, cached.canAfford, cached.subtitle);
          }
          zg.add(gate.root);
          worldUnlockGates.set(nextWorldId, gate);
          nextGateByHostWorld.set(worldId, nextWorldId);
        }
      }
    };

    const unloadFloatingIslandsExcept = (keepWorldId: PlayableWorldId | null): void => {
      for (const wid of ['w2', 'w3', 'w4'] as PlayableWorldId[]) {
        if (wid === keepWorldId || !builtFloatingIslands.has(wid)) continue;
        builtFloatingIslands.delete(wid);

        const zg = zoneGroups[wid];
        zg.visible = false;

        const boosts = boostZonesByWorld.get(wid);
        if (boosts) {
          for (const b of boosts) {
            const idx = boostZoneMeshes.indexOf(b);
            if (idx !== -1) boostZoneMeshes.splice(idx, 1);
          }
          boostZonesByWorld.delete(wid);
        }
        neonGateRingsByWorld.delete(wid);

        for (const padId of bouncePadsByWorld.get(wid) ?? []) {
          bouncePadMeshes.delete(padId);
          padAnimations.delete(padId);
        }
        bouncePadsByWorld.delete(wid);

        for (const lid of launchersByWorld.get(wid) ?? []) {
          fireworkLauncherMeshes.delete(lid);
          launcherAnimations.delete(lid);
        }
        launchersByWorld.delete(wid);

        for (const fwId of fragileWallsByWorld.get(wid) ?? []) {
          fragileWallHandles.delete(fwId);
        }
        fragileWallsByWorld.delete(wid);

        for (const eggId of easterEggsByWorld.get(wid) ?? []) {
          easterEggHandles.delete(eggId);
          easterEggRuntimes.delete(eggId);
        }
        easterEggsByWorld.delete(wid);

        const hostedGateId = nextGateByHostWorld.get(wid);
        if (hostedGateId) {
          worldUnlockGates.delete(hostedGateId);
          nextGateByHostWorld.delete(wid);
        }

        if (wid === 'w2') {
          w2TideWaveMesh = null;
          landmarks.w2LighthouseBeam = undefined;
          landmarks.w2VolcanoOrbs = [];
          landmarks.w2FoamTex = undefined;
        } else if (wid === 'w3') {
          landmarks.w3MechaHead = undefined;
          landmarks.w3MechaRings = [];
        } else {
          w4FireworkClusters = [];
          landmarks.w4PagodaRings = [];
          landmarks.w4SkyLanterns = [];
        }

        disposeObject3DTree(zg);
        zg.clear();
      }
    };

    const updateVisibilityForWorld = (activeWorldId: WorldId): void => {
      if (activeWorldId === 'w1' || activeWorldId === 'plaza') {
        southAvenueGroup.visible = true;
        plazaGroup.visible = true;
        zoneGroups.w1.visible = true;
        unloadFloatingIslandsExcept(null);
      } else {
        southAvenueGroup.visible = false;
        plazaGroup.visible = false;
        zoneGroups.w1.visible = false;
        ensureFloatingIsland(activeWorldId);
        unloadFloatingIslandsExcept(activeWorldId);
        zoneGroups[activeWorldId].visible = true;
      }
    };

    let elapsed = 0;

    const updateSkyIslands = (
      dt: number,
      unlockedWorlds?: ReadonlySet<PlayableWorldId> | PlayableWorldId[]
    ): void => {
      for (const [wid, island] of skyIslands.entries()) {
        if (unlockedWorlds) {
          const isUnlocked =
            unlockedWorlds instanceof Set
              ? unlockedWorlds.has(wid)
              : Array.isArray(unlockedWorlds) && unlockedWorlds.indexOf(wid) !== -1;
          island.setUnlocked(isUnlocked);
        }
        island.update(dt);
      }
    };

    const getSkyIslandWorldPosition = (worldId: PlayableWorldId): THREE.Vector3 => {
      const island = skyIslands.get(worldId);
      if (island) return island.root.position.clone();
      const gate = northGates.get(worldId);
      if (gate) return gate.root.position.clone();
      return new THREE.Vector3(0, 80, -240);
    };

    return {
      root,
      southAvenueGroup,
      plazaGroup,
      zoneGroups,
      basePlots,
      worldUnlockGates,
      fragileWallHandles,
      bouncePadMeshes,
      fireworkLauncherMeshes,
      boostZoneMeshes,
      easterEggHandles,
      northGates,
      skyIslands,
      bossHandle,
      topGifterStatue,
      top3Podium,
      skyColossus,

      setArmWorldTheme() {},
      setFragileWallReady(wallId: string, canBreak: boolean) {
        fragileWallHandles.get(wallId)?.setReady(canBreak);
      },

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
        gateCachedStates.set(worldId, { unlocked, canAfford, subtitle });
        worldUnlockGates.get(worldId)?.setState(unlocked, canAfford, subtitle);
        northGates.get(worldId)?.setState(unlocked, canAfford, subtitle);
        skyIslands.get(worldId)?.setUnlocked(unlocked);
      },

      setFragileWallBroken(wallId: string, broken: boolean) {
        if (broken) brokenFragileWalls.add(wallId);
        else brokenFragileWalls.delete(wallId);
        fragileWallHandles.get(wallId)?.setBroken(broken);
      },

      ensureFloatingIsland,
      unloadFloatingIslandsExcept,
      updateVisibilityForWorld,
      updateSkyIslands,
      getSkyIslandWorldPosition,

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

      updateVisibilityForZ(_playerZ: number) {
        // 兼容旧调用接口；中心岛 × 按需浮岛架构下改由 updateVisibilityForWorld 控制
      },

      update(dt: number, options) {
        elapsed += dt;

        if (southAvenueGroup.visible) {
          for (const plot of basePlots) {
            plot.update(dt);
          }
          for (const gate of northGates.values()) {
            gate.update(dt);
          }
          updateSkyIslands(dt);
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
            const tz = -152 + Math.sin(tAng) * rz;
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
          const w3Rings = neonGateRingsByWorld.get('w3') ?? [];
          for (const ring of w3Rings) {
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

          if (w2TideWaveMesh) {
            if (options?.tideActive) {
              w2TideWaveMesh.visible = true;
              w2TideWaveMesh.position.z = -95 + ((elapsed * 46) % 190);
              w2TideWaveMesh.position.y = 1.3 + Math.sin(elapsed * 6) * 0.35;
            } else {
              w2TideWaveMesh.visible = true;
              w2TideWaveMesh.position.z = -92 + Math.sin(elapsed * 1.2) * 5;
              w2TideWaveMesh.position.y = 0.7 + Math.sin(elapsed * 2) * 0.2;
            }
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

        // 更新可见彩蛋动画（0-GC）
        for (const egg of easterEggRuntimes.values()) {
          if (egg.triggerTimer > 0) {
            egg.triggerTimer = Math.max(0, egg.triggerTimer - dt);
          }
          const tp = egg.triggerTimer > 0 ? egg.triggerTimer / 2.4 : 0;
          egg.update(dt, elapsed, tp);
        }

        if (plazaGroup.visible) {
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
        }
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
   * 创建 4 大世界高饱和食物道具网格（全面复用共享几何与材质，零每次生成分配）
   */
  public static createFoodMesh(worldId: WorldId, isGoldRain = false): THREE.Group {
    const cache = this.getFoodCache();
    const g = new THREE.Group();
    if (isGoldRain) {
      const star = new THREE.Mesh(cache.goldGeo, cache.goldMat);
      star.position.y = 0.75;
      g.add(star);
      return g;
    }

    if (worldId === 'w1' || worldId === 'plaza') {
      const cane = new THREE.Mesh(cache.caneGeo, cache.caneMat);
      cane.position.y = 0.7;
      cane.rotation.z = 0.2;
      const hook = new THREE.Mesh(cache.hookGeo, cache.hookMat);
      hook.position.set(0.1, 1.32, 0);
      hook.rotation.z = -0.2;
      g.add(cane, hook);
    } else if (worldId === 'w2') {
      const body = new THREE.Mesh(cache.pineGeo, cache.pineMat);
      body.position.y = 0.55;
      const leaf = new THREE.Mesh(cache.leafGeo, cache.leafMat);
      leaf.position.y = 1.15;
      g.add(body, leaf);
    } else if (worldId === 'w3') {
      const crystal = new THREE.Mesh(cache.cyberGeo, cache.cyberMat);
      crystal.position.y = 0.72;
      g.add(crystal);
    } else {
      const boat = new THREE.Mesh(cache.ingotBoatGeo, cache.ingotMat);
      boat.position.y = 0.45;
      const dome = new THREE.Mesh(cache.ingotDomeGeo, cache.ingotMat);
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

    // 7m 视觉暖心篝火圈（外圈柔和地面光环 r=11m 在 buildUnifiedPlazaAccents，总高 <= 3.2m）
    const ringMat = new THREE.MeshStandardMaterial({
      color: '#fb923c',
      emissive: '#f97316',
      emissiveIntensity: 0.9,
      transparent: true,
      opacity: 0.78,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(7, 0.28, 8, 40), ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.2;
    g.add(ring);

    // 石砌篝火炉圈 + 炭火红光核心
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.85 });
    for (let s = 0; s < 10; s++) {
      const ang = (s / 10) * Math.PI * 2;
      const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.65, 0), stoneMat);
      stone.position.set(Math.cos(ang) * 2.5, 0.35, Math.sin(ang) * 2.5);
      g.add(stone);
    }
    const emberCore = new THREE.Mesh(
      new THREE.CylinderGeometry(1.8, 2.1, 0.35, 12),
      new THREE.MeshStandardMaterial({ color: '#dc2626', emissive: '#f97316', emissiveIntensity: 1.4 })
    );
    emberCore.position.y = 0.18;
    g.add(emberCore);

    const logMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.85 });
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.38, 4.0, 7), logMat);
      log.position.set(Math.cos(ang) * 1.15, 0.42, Math.sin(ang) * 1.15);
      log.rotation.z = Math.PI / 2.3;
      log.rotation.y = ang;
      g.add(log);

      const bench = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.6, 1.05), logMat);
      bench.position.set(Math.cos(ang) * 5.2, 0.3, Math.sin(ang) * 5.2);
      bench.rotation.y = -ang + Math.PI / 2;
      g.add(bench);
    }

    const flameColors = ['#ef4444', '#f97316', '#facc15'];
    for (let i = 0; i < 4; i++) {
      const col = flameColors[i % flameColors.length]!;
      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(1.3 - i * 0.2, 3.0 - i * 0.35, 6),
        new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.55 })
      );
      flame.position.set(((i % 3) - 1) * 0.45, 1.55 - i * 0.1, i === 3 ? 0.35 : 0);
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
    // V4 中心大厅地板：x ∈ [-92, +118] (宽 210m, 中心 +13), z ∈ [-4, +136] (深 140m, 中心 +66)
    const hubBounds = UNIFIED_WORLD_BOUNDS;
    const hubWidth = hubBounds.maxX - hubBounds.minX;
    const hubDepth = hubBounds.maxZ + 4; // z=-4..136
    const hubCenterX = (hubBounds.minX + hubBounds.maxX) * 0.5;
    const hubCenterZ = (-4 + hubBounds.maxZ) * 0.5;

    const mosaicMat = new THREE.MeshStandardMaterial({
      map: this.getPlazaMosaicTex(),
      roughness: 0.72,
    });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(hubWidth, 2, hubDepth), mosaicMat);
    floor.position.set(hubCenterX, -1.02, hubCenterZ);
    floor.receiveShadow = true;
    root.add(floor);

    const goldBorderMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#f59e0b',
      emissiveIntensity: 0.45,
      metalness: 0.65,
      roughness: 0.25,
    });

    // V5 门前横向商业街长廊（z ∈ [7, 25], x ∈ [-64, +64]）+ 4 户门前短程冲刺红毯
    const carpetMat = new THREE.MeshStandardMaterial({
      map: this.getWovenCarpetTex(),
      roughness: 0.55,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const streetMat = new THREE.MeshStandardMaterial({
      color: '#e0f2fe',
      roughness: 0.62,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const promenade = new THREE.Mesh(new THREE.BoxGeometry(128, 0.06, 18), streetMat);
    promenade.position.set(0, 0.04, 16);
    root.add(promenade);
    for (const borderZ of [7, 25] as const) {
      const borderStrip = new THREE.Mesh(new THREE.BoxGeometry(128, 0.075, 0.7), goldBorderMat);
      borderStrip.position.set(0, 0.048, borderZ);
      root.add(borderStrip);
    }

    const chevronMat = new THREE.MeshStandardMaterial({
      color: '#fde047',
      emissive: '#f59e0b',
      emissiveIntensity: 0.95,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const chevronBarGeo = new THREE.BoxGeometry(3.6, 0.05, 0.55);
    const laneCarpetGeo = new THREE.BoxGeometry(10, 0.065, 28);
    for (const plot of HOME_BASE_PLOTS) {
      const laneX = plot.origin.x;
      const lane = new THREE.Mesh(laneCarpetGeo, carpetMat);
      lane.position.set(laneX, 0.052, 16);
      root.add(lane);
      for (const z of [10, 18, 26] as const) {
        for (const side of [-1, 1] as const) {
          const bar = new THREE.Mesh(chevronBarGeo, chevronMat);
          bar.position.set(laneX + side * 1.45, 0.068, z);
          bar.rotation.y = side * 0.55;
          root.add(bar);
        }
      }
    }

    // 门前横向商业街低矮设施（z=16，高度 <= 3.5m，让开 Slot 0 直视通道 x ∈ [-27.5, +19.5]）
    // 1. 西侧 (-34, 16) 幸运开箱 & 转盘 + 5-Pass 3D 展示亭
    const wheelPos = PLAZA_CONFIG.shopWheelPosition;
    const wheelGroup = new THREE.Group();
    wheelGroup.name = 'plaza_shop_wheel_pavilion';
    wheelGroup.position.set(wheelPos.x, 0, wheelPos.z);
    const wheelBase = new THREE.Mesh(
      new THREE.CylinderGeometry(5.6, 6.2, 0.35, 20),
      new THREE.MeshStandardMaterial({ color: '#fef08a', roughness: 0.5 })
    );
    wheelBase.position.y = 0.18;
    const wheelPedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.75, 1.1, 1.7, 10),
      goldBorderMat
    );
    wheelPedestal.position.set(-1.3, 1.1, 0);
    const wheelDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(1.5, 1.5, 0.35, 16),
      new THREE.MeshStandardMaterial({
        color: '#f43f5e',
        emissive: '#fb7185',
        emissiveIntensity: 0.75,
        roughness: 0.3,
      })
    );
    wheelDisc.rotation.x = Math.PI / 2;
    wheelDisc.position.set(-1.3, 2.25, 0);
    const wheelRim = new THREE.Mesh(
      new THREE.TorusGeometry(1.58, 0.16, 8, 24),
      goldBorderMat
    );
    wheelRim.position.set(-1.3, 2.25, 0);

    // 3D 神秘礼盒抽卡盲盒箱（紧邻转盘，点击同开开箱/转盘弹窗，总高 <= 3.1m）
    const crateBox = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 1.7, 1.7),
      new THREE.MeshStandardMaterial({
        color: '#a855f7',
        emissive: '#9333ea',
        emissiveIntensity: 0.4,
        roughness: 0.32,
      })
    );
    crateBox.position.set(1.6, 1.2, 0.2);
    const crateRibbonX = new THREE.Mesh(new THREE.BoxGeometry(1.76, 1.76, 0.32), goldBorderMat);
    crateRibbonX.position.set(1.6, 1.2, 0.2);
    const crateRibbonZ = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.76, 1.76), goldBorderMat);
    crateRibbonZ.position.set(1.6, 1.2, 0.2);
    const crateStar = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.45, 0),
      new THREE.MeshStandardMaterial({
        color: '#fde047',
        emissive: '#f59e0b',
        emissiveIntensity: 1.1,
      })
    );
    crateStar.position.set(1.6, 2.55, 0.2);

    wheelGroup.add(
      wheelBase,
      wheelPedestal,
      wheelDisc,
      wheelRim,
      crateBox,
      crateRibbonX,
      crateRibbonZ,
      crateStar
    );
    const wheelBadge = createMutableBadgeSprite(
      '🎁 幸运开箱 & 转盘',
      '免费券 / 29 R$ 抽神兽 · 支持 10 连',
      '#f43f5e',
      6.8,
      1.65
    );
    wheelBadge.sprite.position.set(0, 3.3, 0);
    wheelGroup.add(wheelBadge.sprite);
    wheelGroup.traverse((obj) => {
      Object.assign(obj.userData, { interactiveKind: 'plaza_shop_wheel' });
    });

    // 一侧独立 5-Pass 微缩展柜与水晶标牌（点击直开商城 5 Pass 页签，总高 <= 3.3m）
    const passShowcaseGroup = new THREE.Group();
    passShowcaseGroup.name = 'plaza_pass_showcase';
    const passColors = ['#ef4444', '#38bdf8', '#a855f7', '#22c55e', '#facc15'];
    for (let i = 0; i < 5; i++) {
      const ang = -Math.PI * 0.68 + (i / 4) * Math.PI * 1.36;
      const px = Math.cos(ang) * 4.0;
      const pz = Math.sin(ang) * 4.0;
      const plinth = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.5, 0.75, 8),
        goldBorderMat
      );
      plinth.position.set(px, 0.55, pz);
      const gem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.48, 0),
        new THREE.MeshStandardMaterial({
          color: passColors[i]!,
          emissive: passColors[i]!,
          emissiveIntensity: 1.05,
        })
      );
      gem.position.set(px, 1.4, pz);
      passShowcaseGroup.add(plinth, gem);
    }
    const passBadge = createMutableBadgeSprite(
      '👑 5 大黄金 Pass 特权',
      '点击查看 P1 随身光束 / P2 无人机',
      '#facc15',
      6.2,
      1.55
    );
    passBadge.sprite.position.set(3.8, 2.75, 0.8);
    passShowcaseGroup.add(passBadge.sprite);
    passShowcaseGroup.traverse((obj) => {
      Object.assign(obj.userData, { interactiveKind: 'plaza_pass_showcase' });
    });
    wheelGroup.add(passShowcaseGroup);
    root.add(wheelGroup);

    // 2. 东北角 (+26, 21) Party Altar 派对祭坛基座（环绕紧凑 TopGifter 金雕像，高度 <= 3.3m）
    const partyPos = PLAZA_CONFIG.partyAltarPosition;
    const partyGroup = new THREE.Group();
    partyGroup.name = 'plaza_party_altar';
    partyGroup.position.set(partyPos.x, 0, partyPos.z);
    const altarPad = new THREE.Mesh(
      new THREE.CylinderGeometry(5.6, 6.2, 0.25, 24),
      new THREE.MeshStandardMaterial({
        color: '#fef3c7',
        emissive: '#f59e0b',
        emissiveIntensity: 0.3,
        roughness: 0.45,
      })
    );
    altarPad.position.y = 0.12;
    const altarRing = new THREE.Mesh(
      new THREE.TorusGeometry(5.8, 0.22, 8, 32),
      new THREE.MeshStandardMaterial({
        color: '#a855f7',
        emissive: '#c084fc',
        emissiveIntensity: 1.15,
      })
    );
    altarRing.rotation.x = Math.PI / 2;
    altarRing.position.y = 0.22;
    partyGroup.add(altarPad, altarRing);
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 2.3, 8), goldBorderMat);
      col.position.set(Math.cos(ang) * 4.9, 1.15, Math.sin(ang) * 4.9);
      const orb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.4, 0),
        new THREE.MeshStandardMaterial({
          color: '#e879f9',
          emissive: '#d946ef',
          emissiveIntensity: 1.3,
        })
      );
      orb.position.set(Math.cos(ang) * 4.9, 2.65, Math.sin(ang) * 4.9);
      partyGroup.add(col, orb);
    }
    partyGroup.traverse((obj) => {
      Object.assign(obj.userData, { interactiveKind: 'plaza_party_altar' });
    });
    root.add(partyGroup);

    // 大厅外围圣诞灯柱（严避 6 基地、彩蛋与东侧 Boss）
    const candyMat = new THREE.MeshStandardMaterial({ map: this.getCandyTex(), roughness: 0.42 });
    const lampMat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#f59e0b',
      emissiveIntensity: 1.45,
    });
    const postGeo = new THREE.CylinderGeometry(0.38, 0.48, 7.6, 8);
    const lampGeo = new THREE.SphereGeometry(0.95, 10, 8);
    for (const [lx, lz] of [
      [-82, 16],
      [-82, 54],
      [82, 16],
      [82, 54],
      [-48, 86],
      [48, 86],
    ] as const) {
      const post = new THREE.Mesh(postGeo, candyMat);
      post.position.set(lx, 3.8, lz);
      const bulb = new THREE.Mesh(lampGeo, lampMat);
      bulb.position.set(lx, 7.9, lz);
      root.add(post, bulb);
    }

    // 南外角暖光姜饼小屋（适配 maxZ = 96，避开 4 联排基地与彩蛋）
    const gingerMat = new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.65 });
    const icingMat = new THREE.MeshStandardMaterial({ color: '#fffdf8', roughness: 0.45 });
    const winMat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#f59e0b',
      emissiveIntensity: 1.5,
    });
    const roofRedMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.45 });
    for (const [cx, cz, rotY] of [
      [-80, 78, 0.58],
      [80, 78, -0.58],
    ] as const) {
      const house = new THREE.Group();
      house.position.set(cx, 0, cz);
      house.rotation.y = rotY;
      const body = new THREE.Mesh(new THREE.BoxGeometry(9.2, 6.6, 8.2), gingerMat);
      body.position.y = 3.3;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(7.6, 4.8, 4), roofRedMat);
      roof.position.y = 9.0;
      roof.rotation.y = Math.PI / 4;
      const snowCap = new THREE.Mesh(new THREE.ConeGeometry(6.6, 2.0, 4), icingMat);
      snowCap.position.y = 10.6;
      snowCap.rotation.y = Math.PI / 4;
      const door = new THREE.Mesh(new THREE.BoxGeometry(2.2, 3.6, 0.4), candyMat);
      door.position.set(0, 1.8, 4.15);
      const winL = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.6, 0.35), winMat);
      winL.position.set(-2.6, 4.0, 4.15);
      const winR = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.6, 0.35), winMat);
      winR.position.set(2.6, 4.0, 4.15);
      house.add(body, roof, snowCap, door, winL, winR);
      root.add(house);
    }
  }

  private static buildUnifiedPlazaAccents(root: THREE.Group): void {
    // 东侧 50m Boss 竞技场 (+96, 0, -34)，r=18m 警戒圆盘（与 W1 x=64 保持 14m 间距）
    const bossPos = PLAZA_CONFIG.bossPosition;
    const bossStage = new THREE.Mesh(
      new THREE.CylinderGeometry(17.5, 18.2, 0.08, 36),
      new THREE.MeshStandardMaterial({
        color: '#e11d48',
        emissive: '#fb7185',
        emissiveIntensity: 0.28,
        roughness: 0.4,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    bossStage.position.set(bossPos.x, 0.05, bossPos.z);
    root.add(bossStage);

    // 篝火柔和外环挂机区（半径对齐 PLAZA_CONFIG.campfireRadius）
    const campPos = PLAZA_CONFIG.campfirePosition;
    const campR = PLAZA_CONFIG.campfireRadius;
    const campPad = new THREE.Mesh(
      new THREE.CylinderGeometry(campR, campR + 0.4, 0.1, 32),
      new THREE.MeshStandardMaterial({
        color: '#fef3c7',
        emissive: '#fb923c',
        emissiveIntensity: 0.22,
        roughness: 0.6,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    campPad.position.set(campPos.x, 0.06, campPos.z);
    root.add(campPad);
  }

  private static buildUnifiedW1Zone(root: THREE.Group, landmarks: AnimatedLandmarksState): void {
    // V4 W1 北极雪坡：z ∈ [-200, -4] (深 196m, 中心 z=-102), x ∈ [-92, +118] (宽 210m, 中心 +13)
    const hubBounds = UNIFIED_WORLD_BOUNDS;
    const floorWidth = hubBounds.maxX - hubBounds.minX;
    const floorCenterX = (hubBounds.minX + hubBounds.maxX) * 0.5;
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(floorWidth, 2, 196),
      new THREE.MeshStandardMaterial({
        map: this.getW1SnowTex(),
        roughness: 0.68,
      })
    );
    floor.position.set(floorCenterX, -1.0, -102);
    floor.receiveShadow = true;
    root.add(floor);

    // 起点分界雪金路牙（z=-4）
    const curb = new THREE.Mesh(
      new THREE.BoxGeometry(128, 0.08, 1.8),
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#0284c7',
        emissiveIntensity: 0.45,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    curb.position.set(0, 0.04, -4);
    root.add(curb);

    // 30m 黄金大道延伸线 (x=±15) + W1 有效跑道边线 (x=±64.4)
    const laneLineMat = new THREE.MeshStandardMaterial({
      color: '#fde047',
      emissive: '#f59e0b',
      emissiveIntensity: 0.45,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const edgeLineMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.35,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    for (const side of [-1, 1] as const) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.06, 186), laneLineMat);
      strip.position.set(side * 15, 0.04, -97);
      const trackEdge = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.06, 190), edgeLineMat);
      trackEdge.position.set(side * 64.4, 0.04, -99);
      root.add(strip, trackEdge);
    }

    // 1. InstancedMesh 合并赛道雪堆滚边（西侧全长 x=-69；东侧避开 Boss (96,-34,r=18)）
    const driftMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.62 });
    const driftGeo = new THREE.SphereGeometry(3.0, 8, 6);
    const driftPositions: Array<[number, number, number]> = [];
    for (let z = -188; z <= -12; z += 18) {
      driftPositions.push([-69, 0.15, z]);
      if (z <= -60) driftPositions.push([69, 0.15, z]);
    }
    const driftInst = new THREE.InstancedMesh(driftGeo, driftMat, driftPositions.length);
    const dummy = new THREE.Object3D();
    driftPositions.forEach(([x, y, z], idx) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1.35, 0.42, 2.5);
      dummy.updateMatrix();
      driftInst.setMatrixAt(idx, dummy.matrix);
    });
    driftInst.instanceMatrix.needsUpdate = true;
    root.add(driftInst);

    // 2. InstancedMesh 合并 W1 重复圣诞雪松（西翼 -74..-104；东翼避开 Boss (96,-34,r=18)）
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.8 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.65 });
    const snowMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 });
    const candyMat = new THREE.MeshStandardMaterial({ map: this.getCandyTex(), roughness: 0.4 });
    const redMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.42 });

    const treeCoords: Array<{ x: number; z: number; scale: number }> = [];
    for (let z = -182; z <= -18; z += 26) {
      treeCoords.push({ x: -74, z, scale: 1.0 });
      if (z <= -62) treeCoords.push({ x: 74, z, scale: 1.0 });
    }
    for (let i = 0; i < 6; i++) {
      const z = -182 + i * 30;
      treeCoords.push({ x: -(96 + (i % 2) * 10), z: z - 6, scale: 1.25 });
      if (z <= -64) {
        treeCoords.push({ x: 106 + (i % 2) * 10, z: z - 6, scale: 1.25 });
      }
    }

    const tCount = treeCoords.length;
    const pineTrunkInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.65, 0.9, 3.2, 6),
      trunkMat,
      tCount
    );
    const pineCone1Inst = new THREE.InstancedMesh(
      new THREE.ConeGeometry(3.8, 5.2, 7),
      leafMat,
      tCount
    );
    const pineCone2Inst = new THREE.InstancedMesh(
      new THREE.ConeGeometry(2.8, 4.4, 7),
      leafMat,
      tCount
    );
    const pineSnowInst = new THREE.InstancedMesh(
      new THREE.ConeGeometry(1.6, 2.4, 7),
      snowMat,
      tCount
    );

    treeCoords.forEach((tc, idx) => {
      const s = tc.scale;
      dummy.rotation.set(0, idx * 0.5, 0);
      dummy.scale.setScalar(s);

      dummy.position.set(tc.x, 1.6 * s, tc.z);
      dummy.updateMatrix();
      pineTrunkInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(tc.x, 5.0 * s, tc.z);
      dummy.updateMatrix();
      pineCone1Inst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(tc.x, 8.4 * s, tc.z);
      dummy.updateMatrix();
      pineCone2Inst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(tc.x, 11.1 * s, tc.z);
      dummy.updateMatrix();
      pineSnowInst.setMatrixAt(idx, dummy.matrix);
    });
    pineTrunkInst.instanceMatrix.needsUpdate = true;
    pineCone1Inst.instanceMatrix.needsUpdate = true;
    pineCone2Inst.instanceMatrix.needsUpdate = true;
    pineSnowInst.instanceMatrix.needsUpdate = true;
    root.add(pineTrunkInst, pineCone1Inst, pineCone2Inst, pineSnowInst);

    // 3. InstancedMesh 合并 W1 重复拐杖糖柱（西侧 x=-67；东侧 x=+67 北段 z<=-60 避开 Boss）
    const caneCoords: Array<{ x: number; z: number; side: number }> = [];
    for (let z = -172; z <= -24; z += 28) {
      caneCoords.push({ x: -67, z, side: -1 });
      if (z <= -60) caneCoords.push({ x: 67, z, side: 1 });
    }
    const caneStickInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.62, 0.68, 7.6, 8),
      candyMat,
      caneCoords.length
    );
    const caneCrookInst = new THREE.InstancedMesh(
      new THREE.TorusGeometry(1.25, 0.58, 7, 14, Math.PI),
      redMat,
      caneCoords.length
    );
    caneCoords.forEach((cc, idx) => {
      dummy.position.set(cc.x, 3.8, cc.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      caneStickInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(cc.x - cc.side * 1.25, 7.6, cc.z);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      caneCrookInst.setMatrixAt(idx, dummy.matrix);
    });
    caneStickInst.instanceMatrix.needsUpdate = true;
    caneCrookInst.instanceMatrix.needsUpdate = true;
    root.add(caneStickInst, caneCrookInst);

    // 4. 2 座横跨 W1 64m 赛道的巨型拐杖糖拱门（立柱 x=±66, 避开 Boss z∈[-52,-16]）
    for (const archZ of [-64, -132]) {
      for (const side of [-1, 1] as const) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 22, 10), candyMat);
        post.position.set(side * 66, 11, archZ);
        root.add(post);
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(134, 2.2, 2.6), candyMat);
      beam.position.set(0, 22, archZ);
      root.add(beam);
    }

    // 5. InstancedMesh 合并 W1 外翼雪山山峰（西侧 -106..-122；东侧 +126..+142 远避 Boss）
    const ridgeSnowMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.72 });
    const ridgeRockMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.85 });
    const peakCount = 12;
    const peakInst = new THREE.InstancedMesh(new THREE.ConeGeometry(18, 34, 6), ridgeSnowMat, peakCount);
    const foothillInst = new THREE.InstancedMesh(new THREE.ConeGeometry(13, 19, 6), ridgeRockMat, peakCount);
    let pIdx = 0;
    for (let i = 0; i < 6; i++) {
      const z = -176 + i * 32;
      for (const side of [-1, 1] as const) {
        const sy = 0.82 + ((i + (side > 0 ? 1 : 0)) % 3) * 0.32;
        const baseX = side < 0 ? -(112 + (i % 2) * 12) : 130 + (i % 2) * 14;
        dummy.position.set(baseX, 17 * sy - 1, z);
        dummy.rotation.set(0, i * 0.6, 0);
        dummy.scale.set(1 + (i % 2) * 0.25, sy, 1 + (i % 2) * 0.25);
        dummy.updateMatrix();
        peakInst.setMatrixAt(pIdx, dummy.matrix);

        const footX = side < 0 ? -(102 + (i % 3) * 8) : 122 + (i % 3) * 8;
        dummy.position.set(footX, 9.5 * sy - 1, z + 10);
        dummy.rotation.set(0, i * 0.4, 0);
        dummy.scale.set(1, sy, 1);
        dummy.updateMatrix();
        foothillInst.setMatrixAt(pIdx, dummy.matrix);
        pIdx++;
      }
    }
    peakInst.instanceMatrix.needsUpdate = true;
    foothillInst.instanceMatrix.needsUpdate = true;
    root.add(peakInst, foothillInst);

    // W1 高耸动态英雄地标（旋转糖果摩天轮 + 糖果大钟楼 + 高架巡航北极特快玩具火车）
    this.buildW1Landmarks(root, landmarks);
  }

  private static buildFloatingIslandShell(
    root: THREE.Group,
    opts: {
      topMaterial: THREE.Material;
      rockColor: string;
      trimColor: string;
      loopColor: string;
      spawnColor: string;
    }
  ): void {
    // 1. 180×220m 宽阔浮岛主甲板（局部坐标 x ∈ [-90, +90], z ∈ [-110, +110], 顶面 y=0）
    const floor = new THREE.Mesh(new THREE.BoxGeometry(180, 2.4, 220), opts.topMaterial);
    floor.position.set(0, -1.2, 0);
    floor.receiveShadow = true;
    root.add(floor);

    // 浮岛四周发光镶边
    const trimMat = new THREE.MeshStandardMaterial({
      color: opts.trimColor,
      emissive: opts.trimColor,
      emissiveIntensity: 0.8,
      roughness: 0.28,
    });
    for (const side of [-1, 1] as const) {
      const railX = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.3, 220), trimMat);
      railX.position.set(side * 90, 0.55, 0);
      const railZ = new THREE.Mesh(new THREE.BoxGeometry(180, 1.3, 1.4), trimMat);
      railZ.position.set(0, 0.55, side * 110);
      root.add(railX, railZ);
    }

    // 2. 浮岛底部倒悬浮岩底盘 + 卫星浮岩
    const rockMat = new THREE.MeshStandardMaterial({ color: opts.rockColor, roughness: 0.88 });
    const underCone = new THREE.Mesh(new THREE.ConeGeometry(84, 34, 8), rockMat);
    underCone.rotation.x = Math.PI;
    underCone.scale.set(1.06, 1, 1.28);
    underCone.position.set(0, -19.2, 0);
    root.add(underCone);

    const satRockGeo = new THREE.DodecahedronGeometry(6.5, 0);
    const satCoords: Array<[number, number, number, number]> = [
      [-104, -12, -75, 1.2],
      [106, -16, -60, 1.4],
      [-108, -10, 45, 1.1],
      [105, -14, 58, 1.3],
      [-55, -18, -124, 1.25],
      [58, -15, 122, 1.15],
    ];
    const satRocks = new THREE.InstancedMesh(satRockGeo, rockMat, satCoords.length);
    const dummy = new THREE.Object3D();
    satCoords.forEach(([x, y, z, s], idx) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(idx * 0.6, idx * 0.9, 0);
      dummy.scale.set(s, s * 1.4, s);
      dummy.updateMatrix();
      satRocks.setMatrixAt(idx, dummy.matrix);
    });
    satRocks.instanceMatrix.needsUpdate = true;
    root.add(satRocks);

    // 3. 浮岛环绕云环（InstancedMesh 软白云朵）
    const cloudMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#e0f2fe',
      emissiveIntensity: 0.25,
      roughness: 0.85,
    });
    const cloudGeo = new THREE.IcosahedronGeometry(7.5, 1);
    const cloudCount = 24;
    const cloudInst = new THREE.InstancedMesh(cloudGeo, cloudMat, cloudCount);
    for (let i = 0; i < cloudCount; i++) {
      const ang = (i / cloudCount) * Math.PI * 2;
      const rx = 104 + (i % 3) * 9;
      const rz = 124 + (i % 2) * 10;
      dummy.position.set(
        Math.cos(ang) * rx,
        -6.5 + Math.sin(i * 1.7) * 3.5,
        Math.sin(ang) * rz
      );
      dummy.rotation.set(0, ang, 0);
      dummy.scale.set(1.45, 0.58, 1.15);
      dummy.updateMatrix();
      cloudInst.setMatrixAt(i, dummy.matrix);
    }
    cloudInst.instanceMatrix.needsUpdate = true;
    root.add(cloudInst);

    // 4. O 型 / 8 字双向加速回流赛道视觉标线（y = 0.04 + polygonOffset，零 Z-fighting）
    const loopMat = new THREE.MeshStandardMaterial({
      color: opts.loopColor,
      emissive: opts.loopColor,
      emissiveIntensity: 0.45,
      roughness: 0.35,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    for (const side of [-1, 1] as const) {
      const outerLane = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.05, 164), loopMat);
      outerLane.position.set(side * 68, 0.04, 0);
      root.add(outerLane);
    }
    for (const zPos of [-82, 82]) {
      const crossLane = new THREE.Mesh(new THREE.BoxGeometry(139, 0.05, 3.2), loopMat);
      crossLane.position.set(0, 0.04, zPos);
      root.add(crossLane);
    }
    // 8 字交叉对角加速引导条
    for (const angle of [0.58, -0.58]) {
      const diag = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.05, 148), loopMat);
      diag.rotation.y = angle;
      diag.position.set(0, 0.035, 0);
      root.add(diag);
    }

    // 南端 (0, 0, 80) 浮岛空降出生点微环（避开 z=86 回收炸宠圈）
    const spawnPad = new THREE.Mesh(
      new THREE.TorusGeometry(4.4, 0.24, 8, 24),
      new THREE.MeshStandardMaterial({
        color: opts.spawnColor,
        emissive: opts.spawnColor,
        emissiveIntensity: 0.85,
      })
    );
    spawnPad.rotation.x = Math.PI / 2;
    spawnPad.position.set(0, 0.14, 80);
    root.add(spawnPad);
  }

  private static buildFloatingIslandPads(
    root: THREE.Group,
    worldId: PlayableWorldId,
    pads: FloatingIslandPadConfig
  ): void {
    // 1. 免费回收炸宠圈 (0, 0.2, +86, r=9.5m)
    const recycleGroup = new THREE.Group();
    recycleGroup.name = `island_recycle_pad_${worldId}`;
    recycleGroup.position.set(pads.recyclePadOffset.x, 0, pads.recyclePadOffset.z);

    const outerRing = new THREE.Mesh(
      new THREE.TorusGeometry(pads.recyclePadRadius, 0.42, 8, 36),
      new THREE.MeshStandardMaterial({
        color: '#22d3ee',
        emissive: '#06b6d4',
        emissiveIntensity: 1.3,
      })
    );
    outerRing.rotation.x = Math.PI / 2;
    outerRing.position.y = 0.26;

    const innerRing = new THREE.Mesh(
      new THREE.TorusGeometry(pads.recyclePadRadius * 0.72, 0.26, 8, 32),
      new THREE.MeshStandardMaterial({
        color: '#facc15',
        emissive: '#f59e0b',
        emissiveIntensity: 1.25,
      })
    );
    innerRing.rotation.x = Math.PI / 2;
    innerRing.position.y = 0.28;

    const padDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(pads.recyclePadRadius - 0.3, pads.recyclePadRadius, 0.08, 32),
      new THREE.MeshStandardMaterial({
        color: '#cffafe',
        emissive: '#22d3ee',
        emissiveIntensity: 0.32,
        transparent: true,
        opacity: 0.65,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    padDisc.position.y = 0.08;

    const recycleBadge = createMutableBadgeSprite(
      '💥 免费回收炸宠圈',
      '滚入即炸 · 免费送宠回家（不用回大厅）',
      '#22d3ee',
      11.5,
      2.9
    );
    recycleBadge.sprite.position.set(0, 5.2, 0);
    recycleGroup.add(outerRing, innerRing, padDisc, recycleBadge.sprite);
    recycleGroup.traverse((obj) => {
      Object.assign(obj.userData, {
        interactiveKind: 'island_recycle_pad',
        worldId,
      });
    });
    root.add(recycleGroup);

    // 2. 免费回大厅传送门 (-36, 0.2, +96, r=6.5m)
    const retGroup = new THREE.Group();
    retGroup.name = `island_return_portal_${worldId}`;
    retGroup.position.set(pads.returnPortalOffset.x, 0, pads.returnPortalOffset.z);

    const retMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 1.15,
    });
    const retRing = new THREE.Mesh(
      new THREE.TorusGeometry(pads.returnPortalRadius, 0.36, 8, 28),
      retMat
    );
    retRing.rotation.x = Math.PI / 2;
    retRing.position.y = 0.24;

    const retDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(pads.returnPortalRadius - 0.2, pads.returnPortalRadius, 0.08, 28),
      new THREE.MeshStandardMaterial({
        color: '#e0f2fe',
        emissive: '#38bdf8',
        emissiveIntensity: 0.4,
        transparent: true,
        opacity: 0.7,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    retDisc.position.y = 0.08;

    const retArch = new THREE.Mesh(
      new THREE.TorusGeometry(4.4, 0.42, 8, 20, Math.PI),
      retMat
    );
    retArch.position.set(0, 4.2, 0);

    const retBadge = createMutableBadgeSprite(
      '🏠 免费回大厅传送门',
      '点击或走入免费返回中心基地',
      '#38bdf8',
      10.2,
      2.6
    );
    retBadge.sprite.position.set(0, 9.8, 0);
    retGroup.add(retRing, retDisc, retArch, retBadge.sprite);
    retGroup.traverse((obj) => {
      Object.assign(obj.userData, {
        interactiveKind: 'island_return_portal',
        worldId,
      });
    });
    root.add(retGroup);
  }

  private static buildFloatingW2Island(
    root: THREE.Group,
    landmarks: AnimatedLandmarksState
  ): THREE.Mesh {
    this.buildFloatingIslandShell(root, {
      topMaterial: new THREE.MeshStandardMaterial({
        map: this.getW2SandTex(),
        roughness: 0.82,
      }),
      rockColor: '#92400e',
      trimColor: '#38bdf8',
      loopColor: '#f59e0b',
      spawnColor: '#facc15',
    });

    // 浮岛环抱碧蓝海浪边缘（紧凑贴合 180×220 浮岛轮廓）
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
      const seaStrip = new THREE.Mesh(new THREE.BoxGeometry(16, 0.8, 224), seaMat);
      seaStrip.position.set(side * 98, -0.8, 0);
      const foamStrip = new THREE.Mesh(new THREE.PlaneGeometry(12, 220), foamMat);
      foamStrip.rotation.x = -Math.PI / 2;
      foamStrip.position.set(side * 95, -0.35, 0);
      root.add(seaStrip, foamStrip);
    }

    // InstancedMesh 合并椰子树与遮阳伞（x=±85, z∈[-92,+92]）
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.75 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.55 });
    const umbrellaMat = new THREE.MeshStandardMaterial({ color: '#f43f5e', roughness: 0.45 });
    const palmCoords: Array<{ x: number; z: number; side: number }> = [];
    for (let z = -92; z <= 92; z += 30) {
      palmCoords.push({ x: -85, z, side: -1 }, { x: 85, z, side: 1 });
    }
    const trunkInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.65, 1.05, 11, 8),
      trunkMat,
      palmCoords.length
    );
    const frondInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1.4, 0.25, 5.2),
      leafMat,
      palmCoords.length * 5
    );
    const umbPoleInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.18, 0.18, 4.8, 6),
      trunkMat,
      palmCoords.length
    );
    const umbTopInst = new THREE.InstancedMesh(
      new THREE.ConeGeometry(3.2, 1.4, 8),
      umbrellaMat,
      palmCoords.length
    );

    const dummy = new THREE.Object3D();
    let fIdx = 0;
    palmCoords.forEach((pc, idx) => {
      dummy.position.set(pc.x, 5.4, pc.z);
      dummy.rotation.set(0, 0, pc.side * 0.14);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(idx, dummy.matrix);

      const topX = pc.x - pc.side * 0.8;
      for (let f = 0; f < 5; f++) {
        const ang = (f / 5) * Math.PI * 2;
        dummy.position.set(topX + Math.cos(ang) * 2.2, 10.6, pc.z + Math.sin(ang) * 2.2);
        dummy.rotation.set(0.28, -ang + Math.PI / 2, 0);
        dummy.updateMatrix();
        frondInst.setMatrixAt(fIdx++, dummy.matrix);
      }

      dummy.position.set(pc.x - pc.side * 4.5, 2.4, pc.z + 10);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      umbPoleInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(pc.x - pc.side * 4.5, 4.9, pc.z + 10);
      dummy.updateMatrix();
      umbTopInst.setMatrixAt(idx, dummy.matrix);
    });
    trunkInst.instanceMatrix.needsUpdate = true;
    frondInst.instanceMatrix.needsUpdate = true;
    umbPoleInst.instanceMatrix.needsUpdate = true;
    umbTopInst.instanceMatrix.needsUpdate = true;
    root.add(trunkInst, frondInst, umbPoleInst, umbTopInst);

    // W2 90 秒潮汐海浪（横跨 172m 浮岛，局部 z ∈ [-95, +95]）
    const waveMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0ea5e9',
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.76,
      roughness: 0.15,
    });
    const tideWave = new THREE.Mesh(new THREE.CylinderGeometry(3.0, 3.6, 172, 12), waveMat);
    tideWave.rotation.z = Math.PI / 2;
    tideWave.position.set(0, 0.8, -92);
    const foam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.3, 1.7, 172, 10),
      new THREE.MeshStandardMaterial({ color: '#f0f9ff', emissive: '#bae6fd', emissiveIntensity: 0.4 })
    );
    foam.position.set(0, 2.0, 1.6);
    tideWave.add(foam);
    root.add(tideWave);

    // W2 浮岛北端高耸英雄地标（48m 旋转灯塔 + 54m 提基糖果火山）
    this.buildW2Landmarks(root, landmarks);
    return tideWave;
  }

  private static buildFloatingW3Island(
    root: THREE.Group,
    landmarks: AnimatedLandmarksState
  ): void {
    this.buildFloatingIslandShell(root, {
      topMaterial: new THREE.MeshStandardMaterial({
        map: this.getCyberGridTex(),
        roughness: 0.35,
        metalness: 0.35,
      }),
      rockColor: '#312e81',
      trimColor: '#22d3ee',
      loopColor: '#e879f9',
      spawnColor: '#22d3ee',
    });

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
    const treeCoords: Array<[number, number]> = [];
    for (let z = -92; z <= 92; z += 30) {
      treeCoords.push([-85, z], [85, z]);
    }
    const c1Inst = new THREE.InstancedMesh(new THREE.ConeGeometry(4.5, 7.2, 8), holoTreeMat, treeCoords.length);
    const c2Inst = new THREE.InstancedMesh(new THREE.ConeGeometry(3.2, 5.6, 8), holoTreeMat, treeCoords.length);
    const starInst = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1.0, 0), holoStarMat, treeCoords.length);
    const dummy = new THREE.Object3D();
    treeCoords.forEach(([x, z], idx) => {
      dummy.rotation.set(0, idx * 0.4, 0);
      dummy.scale.setScalar(1);
      dummy.position.set(x, 4.0, z);
      dummy.updateMatrix();
      c1Inst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(x, 8.4, z);
      dummy.updateMatrix();
      c2Inst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(x, 12.1, z);
      dummy.updateMatrix();
      starInst.setMatrixAt(idx, dummy.matrix);
    });
    c1Inst.instanceMatrix.needsUpdate = true;
    c2Inst.instanceMatrix.needsUpdate = true;
    starInst.instanceMatrix.needsUpdate = true;
    root.add(c1Inst, c2Inst, starInst);

    // 浮岛北端外侧双侧赛博玩具城堡塔楼
    const castleColors = ['#f43f5e', '#facc15', '#22d3ee', '#a855f7'];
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
        const tz = -96 + t * 18;
        const tower = new THREE.Mesh(new THREE.BoxGeometry(9, h, 9), towerMat);
        tower.position.set(tx, h / 2, tz);
        const spire = new THREE.Mesh(new THREE.ConeGeometry(6.5, 9, 6), towerMat);
        spire.position.set(tx, h + 4.5, tz);
        root.add(tower, spire);
      }
    }

    // W3 浮岛北端高耸动态英雄地标（45m 巨型悬浮机甲头像 + 三重旋转霓虹星环）
    this.buildW3Landmarks(root, landmarks);
  }

  private static buildFloatingW4Island(
    root: THREE.Group,
    landmarks: AnimatedLandmarksState
  ): THREE.Group[] {
    this.buildFloatingIslandShell(root, {
      topMaterial: new THREE.MeshStandardMaterial({
        map: this.getW4MosaicTex(),
        roughness: 0.55,
        metalness: 0.18,
      }),
      rockColor: '#7f1d1d',
      trimColor: '#facc15',
      loopColor: '#facc15',
      spawnColor: '#f43f5e',
    });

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

    // InstancedMesh 合并两侧红金灯笼立柱
    const pillarCoords: Array<[number, number, number]> = [];
    for (let z = -92; z <= 92; z += 30) {
      pillarCoords.push([-85, z, -1], [85, z, 1]);
    }
    const colInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(1.1, 1.35, 13, 10), pillarRedMat, pillarCoords.length);
    const capInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(2.0, 1.4, 1.4, 8), goldMat, pillarCoords.length);
    const lanInst = new THREE.InstancedMesh(new THREE.SphereGeometry(1.6, 10, 8), lanternMat, pillarCoords.length);
    const dummy = new THREE.Object3D();
    pillarCoords.forEach(([x, z, side], idx) => {
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.position.set(x, 6.5, z);
      dummy.updateMatrix();
      colInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(x, 13.4, z);
      dummy.updateMatrix();
      capInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(x - side * 2.5, 11.2, z);
      dummy.updateMatrix();
      lanInst.setMatrixAt(idx, dummy.matrix);
    });
    colInst.instanceMatrix.needsUpdate = true;
    capInst.instanceMatrix.needsUpdate = true;
    lanInst.instanceMatrix.needsUpdate = true;
    root.add(colInst, capInst, lanInst);

    // 2027 跨年霓虹倒计时拱门（北端 z=-90）
    const countdownArch = new THREE.Group();
    countdownArch.position.set(0, 0, -90);
    for (const side of [-1, 1] as const) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(4.2, 24, 4.2), pillarRedMat);
      p.position.set(side * 82, 12, 0);
      countdownArch.add(p);
    }
    const headerBar = new THREE.Mesh(new THREE.BoxGeometry(168, 3.2, 4.4), goldMat);
    headerBar.position.set(0, 23.5, 0);
    const countdownSign = createMutableBadgeSprite(
      '🎆 2027 跨年烟花神龙浮岛',
      '300x 巅峰产值 · 8 字龙坡冲天炮台狂飙',
      '#facc15',
      34,
      8.5
    );
    countdownSign.sprite.position.set(0, 29.5, 0);
    countdownArch.add(headerBar, countdownSign.sprite);
    root.add(countdownArch);

    // 高空绽放烟花星簇（供 update 脉动缩放）
    const fwColors = ['#facc15', '#f43f5e', '#38bdf8', '#c084fc', '#4ade80'];
    for (let c = 0; c < 6; c++) {
      const cluster = new THREE.Group();
      cluster.position.set(-60 + c * 24, 34 + (c % 2) * 9, -65 + (c % 3) * 45);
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

    // W4 浮岛北端高耸动态英雄地标（55m 旋转黄金盘龙五重宝塔 + 18 盏漂浮天灯）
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

    // 1. W1 52m 旋转糖果圣诞摩天轮 (-114, 0, -92)
    const ferrisBase = new THREE.Group();
    ferrisBase.name = 'landmark_w1_ferris_wheel';
    ferrisBase.position.set(-114, 0, -92);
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
    trackRing.position.set(0, 24.4, -152);
    const bridgeBeam = new THREE.Mesh(new THREE.BoxGeometry(208, 1.4, 6), deckMat);
    bridgeBeam.position.set(0, 23.6, -165);
    const bridgeBeamFront = new THREE.Mesh(new THREE.BoxGeometry(208, 1.4, 6), deckMat);
    bridgeBeamFront.position.set(0, 23.6, -139);
    viaduct.add(trackRing, bridgeBeam, bridgeBeamFront);

    for (const px of [-96, 96]) {
      for (const pz of [-165, -139]) {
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

    // 1. W2 浮岛西北侧 48m 热带条纹灯塔 (-112, 0, -48)
    const lh = new THREE.Group();
    lh.name = 'landmark_w2_lighthouse';
    lh.position.set(-112, 0, -48);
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

    // 2. W2 浮岛东北侧 54m 提基笑脸糖果火山 (114, 0, -68)
    const volcano = new THREE.Group();
    volcano.name = 'landmark_w2_tiki_volcano';
    volcano.position.set(114, 0, -68);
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
    // W3 浮岛北端天际线 45m 巨型悬浮机甲玩具头像 + 三重旋转霓虹星环 (0, 42, -132)
    const mecha = new THREE.Group();
    mecha.name = 'landmark_w3_mecha_head';
    mecha.position.set(0, 42, -132);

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
    // W4 浮岛北端 55m 旋转黄金盘龙五重宝塔 (0, 0, -126) + 18 盏漂浮天灯
    const pagoda = new THREE.Group();
    pagoda.name = 'landmark_w4_dragon_pagoda';
    pagoda.position.set(0, 0, -126);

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

    // 18 盏漂浮红金天灯（局部坐标围绕浮岛左右升空）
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
      lan.position.set(side * (36 + (i % 5) * 14), 16 + (i % 6) * 4, -90 + (i % 9) * 20);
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
