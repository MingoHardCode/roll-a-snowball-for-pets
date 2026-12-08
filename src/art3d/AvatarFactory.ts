import * as THREE from 'three';
import type { PrestigeTier } from '../shared/types';

export interface CreateAvatarOptions {
  displayName?: string;
  shirtColor?: string;
  pantsColor?: string;
  skinColor?: string;
  hasSantaHat?: boolean;
  hasCrown?: boolean;
  prestigeTier?: PrestigeTier;
}

export interface AvatarAnimState {
  isMoving: boolean;
  isPushingBall: boolean;
  speedMultiplier?: number;
}

interface BlockyRig {
  bodyPivot: THREE.Group;
  headGroup: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  shirtMat: THREE.MeshStandardMaterial;
  hatConeMat?: THREE.MeshStandardMaterial;
  nameTag: ReturnType<typeof createMutableNameTagSprite>;
  bigHeadEnabled: boolean;
  prestigeTier: PrestigeTier;
  tier1Group: THREE.Group;
  tier2Group: THREE.Group;
  tier3Group: THREE.Group;
  tier4Group: THREE.Group;
  floatingHalo?: THREE.Mesh;
  floatingDiamond?: THREE.Mesh;
  groundAura?: THREE.Mesh;
  capeMesh?: THREE.Mesh;
  elapsed: number;
}

const SHARED_SHADOW_GEO = new THREE.CircleGeometry(1, 18);
const SHARED_SHADOW_MAT = new THREE.MeshBasicMaterial({
  color: '#0f172a',
  transparent: true,
  opacity: 0.22,
  depthWrite: false,
});

function createGroundShadowDisc(radius: number): THREE.Mesh {
  const disc = new THREE.Mesh(SHARED_SHADOW_GEO, SHARED_SHADOW_MAT);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.03;
  disc.scale.setScalar(radius);
  return disc;
}

interface ThiefBearRig {
  hipsGroup: THREE.Group;
  upperGroup: THREE.Group;
  giftGroup: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  elapsed: number;
}

function drawNameTagCanvas(
  canvas: HTMLCanvasElement,
  name: string,
  accentColor: string
): void {
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Modern Toy-Box 亮白糖果贴纸名牌（淘汰暗黑底框）
  const borderColor =
    accentColor.toLowerCase() === '#ffffff' ? '#0284c7' : accentColor;
  ctx.fillStyle = '#fffdf8';
  ctx.beginPath();
  ctx.roundRect(14, 14, 356, 68, 22);
  ctx.fill();

  ctx.lineWidth = 6;
  ctx.strokeStyle = borderColor;
  ctx.stroke();

  ctx.font = 'bold 30px "Segoe UI", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#0f172a';
  ctx.fillText(name, 192, 49, 316);
}

function createMutableNameTagSprite(
  initialName: string,
  accentColor = '#ffffff'
): {
  sprite: THREE.Sprite;
  update: (name: string, color?: string) => void;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 96;
  drawNameTagCanvas(canvas, initialName, accentColor);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(4.2, 1.05, 1);
  sprite.visible = initialName.trim().length > 0;

  let lastKey = `${initialName}|${accentColor}`;
  let lastAccent = accentColor;
  return {
    sprite,
    update(name: string, color?: string) {
      const nextColor = color ?? lastAccent;
      lastAccent = nextColor;
      const trimmed = name.trim();
      sprite.visible = trimmed.length > 0;
      if (!trimmed) return;
      const key = `${trimmed}|${nextColor}`;
      if (key === lastKey) return;
      lastKey = key;
      drawNameTagCanvas(canvas, trimmed, nextColor);
      tex.needsUpdate = true;
    },
  };
}

// ============================================================================
// 1. 经典 Roblox Blocky 玩家 / 邻居角色
// ============================================================================

export function createBlockyAvatar(options: CreateAvatarOptions = {}): THREE.Group {
  const root = new THREE.Group();
  root.name = `avatar_${options.displayName ?? 'player'}`;

  const skinMat = new THREE.MeshStandardMaterial({
    color: options.skinColor ?? '#fde047',
    roughness: 0.45,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: options.shirtColor ?? '#ef4444',
    roughness: 0.5,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: options.pantsColor ?? '#1d4ed8',
    roughness: 0.55,
  });
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.2 });

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);
  root.add(createGroundShadowDisc(0.85));

  // 腿部（轴心在髋部 y=0.95）
  const legL = new THREE.Group();
  legL.position.set(-0.28, 0.95, 0);
  const legLMesh = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.95, 0.5), pantsMat);
  legLMesh.position.y = -0.475;
  legLMesh.castShadow = true;
  legL.add(legLMesh);

  const legR = new THREE.Group();
  legR.position.set(0.28, 0.95, 0);
  const legRMesh = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.95, 0.5), pantsMat);
  legRMesh.position.y = -0.475;
  legRMesh.castShadow = true;
  legR.add(legRMesh);
  bodyPivot.add(legL, legR);

  // 躯干
  const torso = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.05, 0.56), shirtMat);
  torso.position.y = 1.48;
  torso.castShadow = true;
  bodyPivot.add(torso);

  // 圣诞白围领点缀
  const collar = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 0.16, 0.6),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6 })
  );
  collar.position.y = 1.94;
  bodyPivot.add(collar);

  // 手臂（轴心在肩部 y=1.92）
  const armL = new THREE.Group();
  armL.position.set(-0.78, 1.92, 0);
  const armLMesh = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.96, 0.44), skinMat);
  armLMesh.position.y = -0.42;
  armLMesh.castShadow = true;
  armL.add(armLMesh);

  const armR = new THREE.Group();
  armR.position.set(0.78, 1.92, 0);
  const armRMesh = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.96, 0.44), skinMat);
  armRMesh.position.y = -0.42;
  armRMesh.castShadow = true;
  armR.add(armRMesh);
  bodyPivot.add(armL, armR);

  // 经典 Roblox 方圆头 + 笑脸
  const headGroup = new THREE.Group();
  headGroup.position.y = 2.42;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.82, 0.84), skinMat);
  head.castShadow = true;
  headGroup.add(head);

  for (const s of [-1, 1] as const) {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, 0.06), eyeMat);
    eye.position.set(s * 0.18, 0.07, 0.43);
    headGroup.add(eye);
  }
  const smile = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.07, 0.06), eyeMat);
  smile.position.set(0, -0.14, 0.43);
  headGroup.add(smile);

  let hatConeMat: THREE.MeshStandardMaterial | undefined;
  if (options.hasSantaHat !== false) {
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6 });
    const redMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.45 });
    hatConeMat = redMat;
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.18, 0.94), whiteMat);
    brim.position.y = 0.44;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.48, 0.7, 8), redMat);
    cone.position.set(0, 0.82, -0.05);
    cone.rotation.x = -0.18;
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), whiteMat);
    pom.position.set(0, 1.15, -0.16);
    headGroup.add(brim, cone, pom);
  }

  if (options.hasCrown) {
    const crownMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#f59e0b',
      emissiveIntensity: 0.6,
      metalness: 0.8,
      roughness: 0.2,
    });
    const crown = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.5, 5), crownMat);
    crown.position.y = 0.72;
    headGroup.add(crown);
  }

  bodyPivot.add(headGroup);

  const nameTag = createMutableNameTagSprite(
    options.displayName ?? '',
    options.hasCrown ? '#fde047' : '#ffffff'
  );
  nameTag.sprite.position.set(0, 3.85, 0);
  root.add(nameTag.sprite);

  // --------------------------------------------------------------------------
  // V2 5 档圣诞荣耀阶梯（Prestige Tiers 0..4）预建切换组（0-GC 运行时切换）
  // --------------------------------------------------------------------------
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#facc15',
    emissive: '#f59e0b',
    emissiveIntensity: 0.75,
    metalness: 0.85,
    roughness: 0.18,
  });
  const auroraMat = new THREE.MeshStandardMaterial({
    color: '#22d3ee',
    emissive: '#a855f7',
    emissiveIntensity: 1.05,
    roughness: 0.15,
  });
  const capeShortMat = new THREE.MeshStandardMaterial({
    color: '#dc2626',
    emissive: '#991b1b',
    emissiveIntensity: 0.25,
    roughness: 0.45,
    side: THREE.DoubleSide,
  });
  const capeRoyalMat = new THREE.MeshStandardMaterial({
    color: '#7c3aed',
    emissive: '#ec4899',
    emissiveIntensity: 0.45,
    roughness: 0.3,
    side: THREE.DoubleSide,
  });

  // Tier 1: 金星发箍 + 脚下星尘微光环
  const tier1Group = new THREE.Group();
  const starBand = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.045, 6, 18), goldMat);
  starBand.rotation.x = Math.PI / 2;
  starBand.position.y = 0.42;
  const starGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), goldMat);
  starGem.position.set(0, 0.56, 0.42);
  headGroup.add(tier1Group);
  tier1Group.add(starBand, starGem);

  const groundAura = new THREE.Mesh(
    new THREE.TorusGeometry(0.92, 0.05, 6, 24),
    new THREE.MeshStandardMaterial({
      color: '#fde047',
      emissive: '#f59e0b',
      emissiveIntensity: 0.9,
      transparent: true,
      opacity: 0.72,
    })
  );
  groundAura.rotation.x = Math.PI / 2;
  groundAura.position.y = 0.06;
  root.add(groundAura);

  // Tier 2: 金边短披风 + 贵族胸徽
  const tier2Group = new THREE.Group();
  const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), goldMat);
  crest.position.set(0, 1.58, 0.32);
  const shortCape = new THREE.Mesh(new THREE.BoxGeometry(0.98, 1.05, 0.06), capeShortMat);
  shortCape.position.set(0, 1.38, -0.38);
  shortCape.rotation.x = 0.22;
  tier2Group.add(crest, shortCape);
  bodyPivot.add(tier2Group);

  // Tier 3: 极光棱镜皇冠 + 飞翼长披风
  const tier3Group = new THREE.Group();
  const prismCrown = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.48, 6), auroraMat);
  prismCrown.position.y = 0.78;
  headGroup.add(prismCrown);
  const longCape = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.55, 0.07), capeRoyalMat);
  longCape.position.set(0, 1.18, -0.45);
  longCape.rotation.x = 0.34;
  tier3Group.add(longCape);
  for (const s of [-1, 1] as const) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.38, 0.06), auroraMat);
    wing.position.set(s * 0.72, 1.68, -0.35);
    wing.rotation.z = s * 0.42;
    wing.rotation.y = -s * 0.35;
    tier3Group.add(wing);
  }
  bodyPivot.add(tier3Group);
  // Keep prismCrown visibility linked to tier3Group
  tier3Group.userData.headPart = prismCrown;

  // Tier 4: 七彩神皇冠（浮空星钻 + 旋转神环）
  const tier4Group = new THREE.Group();
  const floatingHalo = new THREE.Mesh(
    new THREE.TorusGeometry(0.68, 0.06, 8, 28),
    new THREE.MeshStandardMaterial({
      color: '#f43f5e',
      emissive: '#facc15',
      emissiveIntensity: 1.4,
    })
  );
  floatingHalo.rotation.x = Math.PI / 2;
  floatingHalo.position.y = 1.08;
  const floatingDiamond = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.26, 0),
    new THREE.MeshStandardMaterial({
      color: '#22d3ee',
      emissive: '#e879f9',
      emissiveIntensity: 1.5,
    })
  );
  floatingDiamond.position.y = 1.38;
  tier4Group.add(floatingHalo, floatingDiamond);
  headGroup.add(tier4Group);

  const rig: BlockyRig = {
    bodyPivot,
    headGroup,
    armL,
    armR,
    legL,
    legR,
    shirtMat,
    hatConeMat,
    nameTag,
    bigHeadEnabled: false,
    prestigeTier: 0,
    tier1Group,
    tier2Group,
    tier3Group,
    tier4Group,
    floatingHalo,
    floatingDiamond,
    groundAura,
    capeMesh: longCape,
    elapsed: Math.random() * Math.PI * 2,
  };
  root.userData.avatarRig = rig;
  setAvatarPrestige(root, options.prestigeTier ?? (options.hasCrown ? 2 : 0));
  return root;
}

export function updateAvatarAppearance(
  avatar: THREE.Object3D,
  displayName: string,
  bodyColor: string,
  hatColor: string
): void {
  const rig = avatar.userData.avatarRig as BlockyRig | undefined;
  if (!rig) return;
  rig.shirtMat.color.set(bodyColor);
  if (rig.hatConeMat) {
    rig.hatConeMat.color.set(hatColor);
  }
  const tagAccent = rig.prestigeTier >= 2 ? '#f59e0b' : '#0284c7';
  rig.nameTag.update(displayName, tagAccent);
  avatar.name = `avatar_${displayName || 'player'}`;
}

/**
 * 整活大头模式（0-GC 缩放头颅至 2.35x 并上抬名牌防穿模）
 */
export function setBigHeadMode(avatar: THREE.Object3D, enabled: boolean): void {
  const rig = avatar.userData.avatarRig as BlockyRig | undefined;
  if (!rig) return;
  if (rig.bigHeadEnabled === enabled) return;
  rig.bigHeadEnabled = enabled;
  rig.headGroup.scale.setScalar(enabled ? 2.35 : 1.0);
  rig.nameTag.sprite.position.y = enabled ? 5.15 : 3.85;
}

export function setAvatarPrestige(avatar: THREE.Object3D, tier: PrestigeTier): void {
  const rig = avatar.userData.avatarRig as BlockyRig | undefined;
  if (!rig) return;
  rig.prestigeTier = tier;
  rig.tier1Group.visible = tier === 1;
  rig.tier2Group.visible = tier === 2;
  rig.tier3Group.visible = tier >= 3;
  const headPart = rig.tier3Group.userData.headPart as THREE.Object3D | undefined;
  if (headPart) headPart.visible = tier >= 3;
  rig.tier4Group.visible = tier >= 4;

  if (rig.groundAura) {
    rig.groundAura.visible = tier >= 1;
    const mat = rig.groundAura.material as THREE.MeshStandardMaterial;
    if (tier >= 4) {
      mat.color.set('#f43f5e');
      mat.emissive.set('#e879f9');
      rig.groundAura.scale.setScalar(1.35);
    } else if (tier === 3) {
      mat.color.set('#22d3ee');
      mat.emissive.set('#a855f7');
      rig.groundAura.scale.setScalar(1.2);
    } else if (tier === 2) {
      mat.color.set('#f59e0b');
      mat.emissive.set('#facc15');
      rig.groundAura.scale.setScalar(1.08);
    } else {
      mat.color.set('#fde047');
      mat.emissive.set('#f59e0b');
      rig.groundAura.scale.setScalar(0.95);
    }
  }
}

export function getPrestigeFollowerOffsets(count: number): Array<{ x: number; z: number }> {
  const presets: Array<{ x: number; z: number }> = [
    { x: -2.4, z: 2.2 },
    { x: 2.4, z: 2.2 },
    { x: -3.8, z: 4.0 },
    { x: 3.8, z: 4.0 },
  ];
  return presets.slice(0, Math.max(0, Math.min(4, count)));
}

export function animateAvatar(
  avatar: THREE.Object3D,
  dt: number,
  state: AvatarAnimState
): void {
  const rig = avatar.userData.avatarRig as BlockyRig | undefined;
  if (!rig) return;

  const mult = state.speedMultiplier ?? 1;
  rig.elapsed += dt * mult;
  const t = rig.elapsed;

  if (state.isPushingBall) {
    // 推球动作：身体前倾，双臂前伸抵住雪球，双腿有力迈步
    const stride = state.isMoving ? 10.5 : 4.0;
    const legAmp = state.isMoving ? 0.72 : 0.12;
    rig.bodyPivot.rotation.x = 0.28;
    rig.bodyPivot.position.y = state.isMoving ? Math.abs(Math.sin(t * stride)) * 0.09 : 0;
    rig.armL.rotation.x = -1.35 + (state.isMoving ? Math.sin(t * stride) * 0.12 : 0);
    rig.armR.rotation.x = -1.35 - (state.isMoving ? Math.sin(t * stride) * 0.12 : 0);
    rig.legL.rotation.x = Math.sin(t * stride) * legAmp;
    rig.legR.rotation.x = -Math.sin(t * stride) * legAmp;
    rig.headGroup.rotation.x = -0.18;
  } else if (state.isMoving) {
    const walkFreq = 9.5;
    rig.bodyPivot.rotation.x = 0.08;
    rig.bodyPivot.position.y = Math.abs(Math.sin(t * walkFreq)) * 0.08;
    rig.armL.rotation.x = -Math.sin(t * walkFreq) * 0.7;
    rig.armR.rotation.x = Math.sin(t * walkFreq) * 0.7;
    rig.legL.rotation.x = Math.sin(t * walkFreq) * 0.75;
    rig.legR.rotation.x = -Math.sin(t * walkFreq) * 0.75;
    rig.headGroup.rotation.x = 0;
  } else {
    rig.bodyPivot.rotation.x = 0;
    rig.bodyPivot.position.y = Math.sin(t * 3) * 0.04;
    rig.armL.rotation.x = Math.sin(t * 2.2) * 0.08;
    rig.armR.rotation.x = -Math.sin(t * 2.2) * 0.08;
    rig.legL.rotation.x = 0;
    rig.legR.rotation.x = 0;
    rig.headGroup.rotation.x = Math.sin(t * 2.2) * 0.04;
  }

  // 荣耀光环/神钻实时动画
  if (rig.groundAura?.visible) {
    rig.groundAura.rotation.z += dt * (rig.prestigeTier >= 4 ? 2.4 : 1.1);
  }
  if (rig.tier4Group.visible && rig.floatingHalo && rig.floatingDiamond) {
    rig.floatingHalo.rotation.z += dt * 2.0;
    rig.floatingDiamond.rotation.y += dt * 2.8;
    rig.floatingDiamond.position.y = 1.38 + Math.sin(t * 3.5) * 0.1;
  }
  if (rig.capeMesh && rig.tier3Group.visible) {
    rig.capeMesh.rotation.x = (state.isMoving ? 0.52 : 0.28) + Math.sin(t * 7) * 0.08;
  }
}

// ============================================================================
// 2. 戴墨镜拎假礼盒扭屁股的「偷货雪熊」+ 蝴蝶结红丝带封箱笼子
// ============================================================================

export function createThiefSnowBear(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'thief_snow_bear';

  const furMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.65 });
  const bellyMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.7 });
  const darkGlassMat = new THREE.MeshStandardMaterial({
    color: '#090d16',
    roughness: 0.1,
    metalness: 0.8,
  });
  const redMat = new THREE.MeshStandardMaterial({
    color: '#ef4444',
    emissive: '#dc2626',
    emissiveIntensity: 0.25,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#facc15',
    emissive: '#eab308',
    emissiveIntensity: 0.35,
  });

  const hipsGroup = new THREE.Group();
  root.add(hipsGroup);
  root.add(createGroundShadowDisc(1.05));
  root.userData.interactiveKind = 'thief_bear';

  // 腿
  const legL = new THREE.Group();
  legL.position.set(-0.42, 0.75, 0);
  const legLMesh = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.75, 0.5), furMat);
  legLMesh.position.y = -0.375;
  legL.add(legLMesh);

  const legR = new THREE.Group();
  legR.position.set(0.42, 0.75, 0);
  const legRMesh = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.75, 0.5), furMat);
  legRMesh.position.y = -0.375;
  legR.add(legRMesh);
  hipsGroup.add(legL, legR);

  // 扭屁股的圆滚滚后臀尾球
  const rump = new THREE.Mesh(new THREE.SphereGeometry(0.7, 10, 8), furMat);
  rump.position.set(0, 0.95, -0.15);
  const tail = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), bellyMat);
  tail.position.set(0, 0.95, -0.85);
  hipsGroup.add(rump, tail);

  const upperGroup = new THREE.Group();
  upperGroup.position.y = 0.85;
  hipsGroup.add(upperGroup);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.35, 1.05), furMat);
  torso.position.y = 0.7;
  torso.castShadow = true;
  const belly = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.0, 0.2), bellyMat);
  belly.position.set(0, 0.65, 0.48);
  upperGroup.add(torso, belly);

  // 熊头 + 黑超墨镜 + 坏笑耳朵
  const head = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.96, 1.0), furMat);
  head.position.set(0, 1.85, 0.06);
  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.36, 0.32), bellyMat);
  snout.position.set(0, 1.66, 0.65);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), darkGlassMat);
  nose.position.set(0, 1.75, 0.82);

  for (const s of [-1, 1] as const) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), furMat);
    ear.position.set(s * 0.46, 2.35, 0.04);
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.24, 0.14), darkGlassMat);
    lens.position.set(s * 0.24, 1.94, 0.58);
    upperGroup.add(ear, lens);
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 0.12), goldMat);
  bridge.position.set(0, 1.98, 0.57);
  upperGroup.add(head, snout, nose, bridge);

  // 双手拎着假圣诞礼盒
  const armL = new THREE.Group();
  armL.position.set(-0.82, 1.2, 0.2);
  const armLMesh = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.85, 0.4), furMat);
  armLMesh.position.set(0, -0.2, 0.3);
  armLMesh.rotation.x = -1.1;
  armL.add(armLMesh);

  const armR = new THREE.Group();
  armR.position.set(0.82, 1.2, 0.2);
  const armRMesh = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.85, 0.4), furMat);
  armRMesh.position.set(0, -0.2, 0.3);
  armRMesh.rotation.x = -1.1;
  armR.add(armRMesh);
  upperGroup.add(armL, armR);

  const giftGroup = new THREE.Group();
  giftGroup.position.set(0, 0.95, 0.95);
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.85, 0.9), redMat);
  const rib1 = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.88, 0.18), goldMat);
  const rib2 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.88, 0.94), goldMat);
  giftGroup.add(box, rib1, rib2);
  upperGroup.add(giftGroup);

  // 显眼警示光圈
  const alertRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.5, 0.09, 6, 24),
    new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 1.2 })
  );
  alertRing.rotation.x = Math.PI / 2;
  alertRing.position.y = 0.12;
  root.add(alertRing);

  const rig: ThiefBearRig = {
    hipsGroup,
    upperGroup,
    giftGroup,
    armL,
    armR,
    legL,
    legR,
    elapsed: 0,
  };
  root.userData.thiefBearRig = rig;
  root.scale.setScalar(1.35);
  return root;
}

export function animateThiefBear(bear: THREE.Object3D, dt: number): void {
  const rig = bear.userData.thiefBearRig as ThiefBearRig | undefined;
  if (!rig) return;

  rig.elapsed += dt;
  const t = rig.elapsed;

  // 贼兮兮扭屁股跳舞：左右大幅扭胯 + 上半身反相晃动 + 假礼盒抖动
  rig.hipsGroup.rotation.y = Math.sin(t * 7.5) * 0.45;
  rig.hipsGroup.rotation.z = Math.sin(t * 7.5) * 0.16;
  rig.hipsGroup.position.y = Math.abs(Math.sin(t * 7.5)) * 0.16;

  rig.upperGroup.rotation.y = -Math.sin(t * 7.5) * 0.3;
  rig.upperGroup.rotation.z = -Math.sin(t * 7.5) * 0.12;

  rig.giftGroup.rotation.z = Math.sin(t * 11) * 0.15;
  rig.legL.rotation.x = Math.sin(t * 7.5) * 0.45;
  rig.legR.rotation.x = -Math.sin(t * 7.5) * 0.45;
}

/**
 * 蝴蝶结红丝带封箱笼子（抓捕偷货雪熊时砸下封箱！）
 */
export function createRibbonTrapCage(): THREE.Group {
  const cage = new THREE.Group();
  cage.name = 'ribbon_trap_cage';

  const glassMat = new THREE.MeshStandardMaterial({
    color: '#bae6fd',
    emissive: '#38bdf8',
    emissiveIntensity: 0.3,
    transparent: true,
    opacity: 0.35,
    roughness: 0.15,
  });
  const goldFrameMat = new THREE.MeshStandardMaterial({
    color: '#facc15',
    metalness: 0.75,
    roughness: 0.25,
  });
  const redRibbonMat = new THREE.MeshStandardMaterial({
    color: '#ef4444',
    emissive: '#dc2626',
    emissiveIntensity: 0.45,
    roughness: 0.35,
  });

  const glassBox = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.6, 3.2), glassMat);
  glassBox.position.y = 1.8;
  cage.add(glassBox);

  // 金色笼柱
  for (const sx of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 3.7, 8), goldFrameMat);
      post.position.set(sx * 1.58, 1.85, sz * 1.58);
      cage.add(post);
    }
  }

  // 红丝带十字包裹
  const ribX = new THREE.Mesh(new THREE.BoxGeometry(3.32, 3.68, 0.42), redRibbonMat);
  ribX.position.y = 1.84;
  const ribZ = new THREE.Mesh(new THREE.BoxGeometry(0.42, 3.68, 3.32), redRibbonMat);
  ribZ.position.y = 1.84;
  cage.add(ribX, ribZ);

  // 顶部大蝴蝶结
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.4, 10, 8), redRibbonMat);
  knot.position.y = 3.85;
  const bowL = new THREE.Mesh(new THREE.ConeGeometry(0.6, 1.1, 6), redRibbonMat);
  bowL.position.set(-0.65, 3.95, 0);
  bowL.rotation.z = -Math.PI / 2.3;
  const bowR = new THREE.Mesh(new THREE.ConeGeometry(0.6, 1.1, 6), redRibbonMat);
  bowR.position.set(0.65, 3.95, 0);
  bowR.rotation.z = Math.PI / 2.3;
  cage.add(knot, bowL, bowR);

  return cage;
}

export class AvatarFactory {
  static createBlockyAvatar(options?: CreateAvatarOptions): THREE.Group {
    return createBlockyAvatar(options);
  }

  static setAvatarPrestige(avatar: THREE.Object3D, tier: PrestigeTier): void {
    setAvatarPrestige(avatar, tier);
  }

  static updateAvatarAppearance(
    avatar: THREE.Object3D,
    displayName: string,
    bodyColor: string,
    hatColor: string
  ): void {
    updateAvatarAppearance(avatar, displayName, bodyColor, hatColor);
  }

  static setBigHeadMode(avatar: THREE.Object3D, enabled: boolean): void {
    setBigHeadMode(avatar, enabled);
  }

  static getPrestigeFollowerOffsets(count: number): Array<{ x: number; z: number }> {
    return getPrestigeFollowerOffsets(count);
  }

  static animateAvatar(avatar: THREE.Object3D, dt: number, state: AvatarAnimState): void {
    animateAvatar(avatar, dt, state);
  }

  static createThiefSnowBear(): THREE.Group {
    return createThiefSnowBear();
  }

  static animateThiefBear(bear: THREE.Object3D, dt: number): void {
    animateThiefBear(bear, dt);
  }

  static createRibbonTrapCage(): THREE.Group {
    return createRibbonTrapCage();
  }
}
