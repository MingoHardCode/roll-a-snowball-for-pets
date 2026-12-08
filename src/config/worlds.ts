import type {
  BasePlotLayout,
  PlayableWorldId,
  PlazaConfig,
  WorldConfig,
  WorldId,
} from '../shared/types';

/**
 * 方案 1 一体化无缝大世界：全服 6 名玩家永久共用一套南端神兽炫耀大道 (z = +155 .. +25)
 * - Slot 0 (你): {0, 0, 122} 正对 -Z 笔直黄金大道
 * - Slot 1 (#1 Tier 4 圣诞神皇 FrostyBloxer): {34, 0, 76}，出生右前方第 0 帧直视黄金水晶宫殿 + 8 只发光巨兽
 * - Slot 2 (#2 Tier 3 极光大亨 SantaClaus_Pro): {-34, 0, 76}，出生左前方第 0 帧直视极光宫殿 + 6 只发光巨兽
 * - Slot 3/4/5: 翼侧排布
 */
export const HOME_BASE_PLOTS: BasePlotLayout[] = [
  {
    slotIndex: 0,
    origin: { x: 0, y: 0, z: 122 },
    facingAngleY: 0,
    pinataPadOffset: { x: 0, y: 0.15, z: -12 },
    snowballStationOffset: { x: -11.5, y: 0.2, z: -14 },
    treeStationOffset: { x: 11.5, y: 0.2, z: -14 },
    championOffset: { x: 0, y: 0.2, z: -20.5 },
    offlineBallOffset: { x: -6.5, y: 0, z: -19 },
    treeOffset: { x: -8.5, y: 0, z: 5 },
    sleighOffset: { x: 9.5, y: 0, z: -3 },
  },
  {
    slotIndex: 1,
    origin: { x: 34, y: 0, z: 76 },
    facingAngleY: -0.48,
    pinataPadOffset: { x: 0, y: 0.15, z: -12 },
    snowballStationOffset: { x: -11.5, y: 0.2, z: -14 },
    treeStationOffset: { x: 11.5, y: 0.2, z: -14 },
    championOffset: { x: 0, y: 0.2, z: -20.5 },
    offlineBallOffset: { x: -6.5, y: 0, z: -19 },
    treeOffset: { x: -8.5, y: 0, z: 5 },
    sleighOffset: { x: 9.5, y: 0, z: -3 },
  },
  {
    slotIndex: 2,
    origin: { x: -34, y: 0, z: 76 },
    facingAngleY: 0.48,
    pinataPadOffset: { x: 0, y: 0.15, z: -12 },
    snowballStationOffset: { x: -11.5, y: 0.2, z: -14 },
    treeStationOffset: { x: 11.5, y: 0.2, z: -14 },
    championOffset: { x: 0, y: 0.2, z: -20.5 },
    offlineBallOffset: { x: -6.5, y: 0, z: -19 },
    treeOffset: { x: -8.5, y: 0, z: 5 },
    sleighOffset: { x: 9.5, y: 0, z: -3 },
  },
  {
    slotIndex: 3,
    origin: { x: 46, y: 0, z: 120 },
    facingAngleY: -0.18,
    pinataPadOffset: { x: 0, y: 0.15, z: -12 },
    snowballStationOffset: { x: -11.5, y: 0.2, z: -14 },
    treeStationOffset: { x: 11.5, y: 0.2, z: -14 },
    championOffset: { x: 0, y: 0.2, z: -20.5 },
    offlineBallOffset: { x: -6.5, y: 0, z: -19 },
    treeOffset: { x: -8.5, y: 0, z: 5 },
    sleighOffset: { x: 9.5, y: 0, z: -3 },
  },
  {
    slotIndex: 4,
    origin: { x: -46, y: 0, z: 120 },
    facingAngleY: 0.18,
    pinataPadOffset: { x: 0, y: 0.15, z: -12 },
    snowballStationOffset: { x: -11.5, y: 0.2, z: -14 },
    treeStationOffset: { x: 11.5, y: 0.2, z: -14 },
    championOffset: { x: 0, y: 0.2, z: -20.5 },
    offlineBallOffset: { x: -6.5, y: 0, z: -19 },
    treeOffset: { x: -8.5, y: 0, z: 5 },
    sleighOffset: { x: 9.5, y: 0, z: -3 },
  },
  {
    slotIndex: 5,
    origin: { x: -38, y: 0, z: 36 },
    facingAngleY: 0.35,
    pinataPadOffset: { x: 0, y: 0.15, z: -12 },
    snowballStationOffset: { x: -11.5, y: 0.2, z: -14 },
    treeStationOffset: { x: 11.5, y: 0.2, z: -14 },
    championOffset: { x: 0, y: 0.2, z: -20.5 },
    offlineBallOffset: { x: -6.5, y: 0, z: -19 },
    treeOffset: { x: -8.5, y: 0, z: 5 },
    sleighOffset: { x: 9.5, y: 0, z: -3 },
  },
];

/** 方案 1 一体化大世界全域活动边界 */
export const UNIFIED_WORLD_BOUNDS = {
  minX: -125,
  maxX: 145,
  minZ: -785,
  maxZ: 155,
} as const;

export const PLAYABLE_WORLD_IDS: readonly PlayableWorldId[] = ['w1', 'w2', 'w3', 'w4'] as const;

export const PLAZA_CONFIG: PlazaConfig = {
  center: { x: 0, y: 0, z: 0 },
  campfirePosition: { x: -82, y: 0, z: 78 },
  campfireRadius: 16,
  afkStackIntervalSec: 60,
  afkPerStackBonus: 0.05,
  afkMaxStacksFree: 10, // +50%
  afkMaxStacksPassB: 20, // +100%
  afkAirdropIntervalSec: 300, // 5 分钟挂机空投
  bossPosition: { x: 102, y: 0, z: 46 },
  bossMaxHp: 50000,
  bossCycleSeconds: 480, // 每 8 分钟一轮
  bossHeightMeters: 50,
  topGifterStatuePosition: { x: 82, y: 0, z: 96 },
  podiumPosition: { x: 38, y: 0, z: 36 },
};

export const WORLDS_CONFIG: Record<WorldId, WorldConfig> = {
  w1: {
    id: 'w1',
    name: 'W1 · 北极圣诞斜坡',
    englishName: 'North Pole Xmas Slopes',
    subtitle: '雪坡 1.5x 极速冲刺 · 直通北侧世界大门 · 顺路粘捕偷货雪熊',
    center: { x: 0, y: 0, z: 0 },
    zRange: { minZ: -175, maxZ: 25 },
    unlockGate: null,
    boundsHalfSize: { x: 88, y: 50, z: 100 },
    spawnOffset: { x: 0, y: 1.5, z: 113 },
    economyTierMultiplier: 1,
    unlockRequirement: {
      coinsCost: 0,
      previousWorldId: null,
      requiredCodexCount: 0,
    },
    lighting: {
      skyTopColor: '#1d4ed8',
      skyBottomColor: '#e0f2fe',
      fogColor: '#dbeafe',
      fogNear: 130,
      fogFar: 480,
      ambientColor: '#eef8ff',
      ambientIntensity: 1.05,
      sunColor: '#fff7ed',
      sunIntensity: 1.55,
      sunDirection: { x: 0.45, y: 0.8, z: 0.38 },
      groundColor: '#f8fbff',
    },
    mechanics: {
      ballSkin: 'snow_white',
      baseMoveSpeed: 1.0,
      boostSpeedMultiplier: 1.5,
      gravityMagnetBonus: 0,
      tideCycleSeconds: 0,
      foodDiameterGain: 0.45,
    },
    basePlots: HOME_BASE_PLOTS,
    iceWalls: [],
    boostZones: [
      {
        id: 'w1_slope_center_front',
        position: { x: 0, y: 0.25, z: -42 },
        size: { x: 28, y: 1.2, z: 36 },
        rotationY: 0,
        speedMultiplier: 1.5,
        durationSec: 4.5,
        kind: 'snow_slope',
      },
      {
        id: 'w1_slope_left',
        position: { x: -46, y: 0.25, z: -80 },
        size: { x: 24, y: 1.2, z: 38 },
        rotationY: 0,
        speedMultiplier: 1.5,
        durationSec: 4.5,
        kind: 'snow_slope',
      },
      {
        id: 'w1_slope_right',
        position: { x: 46, y: 0.25, z: -80 },
        size: { x: 24, y: 1.2, z: 38 },
        rotationY: 0,
        speedMultiplier: 1.5,
        durationSec: 4.5,
        kind: 'snow_slope',
      },
      {
        id: 'w1_slope_center_deep',
        position: { x: 0, y: 0.25, z: -125 },
        size: { x: 32, y: 1.2, z: 42 },
        rotationY: 0,
        speedMultiplier: 1.5,
        durationSec: 5.0,
        kind: 'snow_slope',
      },
    ],
    bouncePads: [],
    fireworkLaunchers: [],
    worldPortals: [],
    themeAccentColor: '#38bdf8',
  },

  w2: {
    id: 'w2',
    name: 'W2 · 热带圣诞海岛',
    englishName: 'Tropical Xmas Beach',
    subtitle: '巨型沙滩椰子球 · 椰林弹跳垫震晕吸宠 · 90s 潮汐海兽浪潮',
    center: { x: 0, y: 0, z: 0 },
    zRange: { minZ: -375, maxZ: -175 },
    unlockGate: {
      worldId: 'w2',
      z: -175,
      width: 176,
      label: '🌴 W2 · 热带圣诞海岛 (6x 产值)',
      accentColor: '#f59e0b',
    },
    boundsHalfSize: { x: 88, y: 50, z: 100 },
    spawnOffset: { x: 0, y: 1.5, z: -192 },
    economyTierMultiplier: 6,
    unlockRequirement: {
      coinsCost: 15000,
      previousWorldId: 'w1',
      requiredCodexCount: 0,
      discountCodexCount: 8,
      codexDiscountRate: 0.3,
    },
    lighting: {
      skyTopColor: '#0284c7',
      skyBottomColor: '#fef3c7',
      fogColor: '#e0f7ff',
      fogNear: 130,
      fogFar: 480,
      ambientColor: '#fffbeb',
      ambientIntensity: 1.1,
      sunColor: '#fde047',
      sunIntensity: 1.65,
      sunDirection: { x: -0.35, y: 0.88, z: 0.3 },
      groundColor: '#fde68a',
    },
    mechanics: {
      ballSkin: 'beach_coconut',
      baseMoveSpeed: 1.08,
      boostSpeedMultiplier: 1.65,
      gravityMagnetBonus: 0.1,
      tideCycleSeconds: 90,
      foodDiameterGain: 0.55,
    },
    basePlots: HOME_BASE_PLOTS,
    iceWalls: [],
    boostZones: [
      {
        id: 'w2_surf_ramp',
        position: { x: 0, y: 0.25, z: -275 },
        size: { x: 34, y: 1.2, z: 40 },
        rotationY: 0,
        speedMultiplier: 1.65,
        durationSec: 4.5,
        kind: 'snow_slope',
      },
    ],
    bouncePads: [
      { id: 'w2_pad_1', position: { x: -44, y: 0.4, z: -235 }, radius: 5.5, launchHeight: 11, stunRadius: 18 },
      { id: 'w2_pad_2', position: { x: 44, y: 0.4, z: -235 }, radius: 5.5, launchHeight: 11, stunRadius: 18 },
      { id: 'w2_pad_3', position: { x: -36, y: 0.4, z: -320 }, radius: 6.0, launchHeight: 13, stunRadius: 22 },
      { id: 'w2_pad_4', position: { x: 36, y: 0.4, z: -320 }, radius: 6.0, launchHeight: 13, stunRadius: 22 },
    ],
    fireworkLaunchers: [],
    worldPortals: [],
    themeAccentColor: '#f59e0b',
  },

  w3: {
    id: 'w3',
    name: 'W3 · 赛博玩具宇宙',
    englishName: 'Cyber Toy Cosmos',
    subtitle: '黑洞引力球 +40% 广域吸附 · 旋转霓虹光门 2x 激光极速',
    center: { x: 0, y: 0, z: 0 },
    zRange: { minZ: -575, maxZ: -375 },
    unlockGate: {
      worldId: 'w3',
      z: -375,
      width: 176,
      label: '🛸 W3 · 赛博玩具宇宙 (48x 产值)',
      accentColor: '#c084fc',
    },
    boundsHalfSize: { x: 88, y: 50, z: 100 },
    spawnOffset: { x: 0, y: 1.5, z: -392 },
    economyTierMultiplier: 48,
    unlockRequirement: {
      coinsCost: 2500000,
      previousWorldId: 'w2',
      requiredCodexCount: 0,
      discountCodexCount: 8,
      codexDiscountRate: 0.3,
    },
    lighting: {
      skyTopColor: '#312e81',
      skyBottomColor: '#d946ef',
      fogColor: '#4c1d95',
      fogNear: 130,
      fogFar: 480,
      ambientColor: '#e9d5ff',
      ambientIntensity: 1.05,
      sunColor: '#f0abfc',
      sunIntensity: 1.5,
      sunDirection: { x: 0.3, y: 0.75, z: -0.55 },
      groundColor: '#3b0764',
    },
    mechanics: {
      ballSkin: 'cyber_blackhole',
      baseMoveSpeed: 1.16,
      boostSpeedMultiplier: 2.0,
      gravityMagnetBonus: 0.4,
      tideCycleSeconds: 0,
      foodDiameterGain: 0.65,
    },
    basePlots: HOME_BASE_PLOTS,
    iceWalls: [],
    boostZones: [
      {
        id: 'w3_neon_gate_1',
        position: { x: -42, y: 4, z: -435 },
        size: { x: 18, y: 12, z: 8 },
        rotationY: 0,
        speedMultiplier: 2.0,
        durationSec: 5.5,
        kind: 'neon_gate',
      },
      {
        id: 'w3_neon_gate_2',
        position: { x: 42, y: 4, z: -435 },
        size: { x: 18, y: 12, z: 8 },
        rotationY: 0,
        speedMultiplier: 2.0,
        durationSec: 5.5,
        kind: 'neon_gate',
      },
      {
        id: 'w3_neon_gate_deep',
        position: { x: 0, y: 5, z: -515 },
        size: { x: 24, y: 14, z: 8 },
        rotationY: 0,
        speedMultiplier: 2.0,
        durationSec: 6.0,
        kind: 'neon_gate',
      },
    ],
    bouncePads: [],
    fireworkLaunchers: [],
    worldPortals: [],
    themeAccentColor: '#c084fc',
  },

  w4: {
    id: 'w4',
    name: 'W4 · 跨年烟花金元宝城',
    englishName: 'New Year Fireworks Orb City',
    subtitle: '发光金元宝迪斯科球 · 烟花炮台冲天弹射暴涨 · 300x 巅峰产值',
    center: { x: 0, y: 0, z: 0 },
    zRange: { minZ: -775, maxZ: -575 },
    unlockGate: {
      worldId: 'w4',
      z: -575,
      width: 176,
      label: '🎆 W4 · 跨年烟花元宝城 (300x 产值)',
      accentColor: '#f43f5e',
    },
    boundsHalfSize: { x: 88, y: 50, z: 100 },
    spawnOffset: { x: 0, y: 1.5, z: -592 },
    economyTierMultiplier: 300,
    unlockRequirement: {
      coinsCost: 50000000,
      previousWorldId: 'w3',
      requiredCodexCount: 0,
      discountCodexCount: 8,
      codexDiscountRate: 0.3,
    },
    lighting: {
      skyTopColor: '#7f1d1d',
      skyBottomColor: '#fbbf24',
      fogColor: '#991b1b',
      fogNear: 130,
      fogFar: 480,
      ambientColor: '#fef3c7',
      ambientIntensity: 1.08,
      sunColor: '#fde047',
      sunIntensity: 1.65,
      sunDirection: { x: -0.3, y: 0.78, z: 0.52 },
      groundColor: '#b91c1c',
    },
    mechanics: {
      ballSkin: 'newyear_gold_firework',
      baseMoveSpeed: 1.24,
      boostSpeedMultiplier: 2.2,
      gravityMagnetBonus: 0.45,
      tideCycleSeconds: 0,
      foodDiameterGain: 0.78,
    },
    basePlots: HOME_BASE_PLOTS,
    iceWalls: [],
    boostZones: [
      {
        id: 'w4_dragon_ramp_mid',
        position: { x: 0, y: 0.3, z: -645 },
        size: { x: 34, y: 1.4, z: 42 },
        rotationY: 0,
        speedMultiplier: 2.2,
        durationSec: 5.5,
        kind: 'dragon_ramp',
      },
      {
        id: 'w4_dragon_ramp_deep',
        position: { x: 0, y: 0.3, z: -720 },
        size: { x: 36, y: 1.4, z: 44 },
        rotationY: 0,
        speedMultiplier: 2.2,
        durationSec: 6.0,
        kind: 'dragon_ramp',
      },
    ],
    bouncePads: [],
    fireworkLaunchers: [
      {
        id: 'w4_fw_1',
        position: { x: -44, y: 0.5, z: -635 },
        radius: 5.5,
        launchHeight: 15,
        speedBoostMultiplier: 2.2,
        boostDurationSec: 4.5,
        bonusDiameterGain: 0.85,
      },
      {
        id: 'w4_fw_2',
        position: { x: 44, y: 0.5, z: -635 },
        radius: 5.5,
        launchHeight: 15,
        speedBoostMultiplier: 2.2,
        boostDurationSec: 4.5,
        bonusDiameterGain: 0.85,
      },
      {
        id: 'w4_fw_3',
        position: { x: -38, y: 0.5, z: -720 },
        radius: 6.2,
        launchHeight: 17,
        speedBoostMultiplier: 2.35,
        boostDurationSec: 5.0,
        bonusDiameterGain: 1.15,
      },
      {
        id: 'w4_fw_4',
        position: { x: 38, y: 0.5, z: -720 },
        radius: 6.2,
        launchHeight: 17,
        speedBoostMultiplier: 2.35,
        boostDurationSec: 5.0,
        bonusDiameterGain: 1.15,
      },
    ],
    worldPortals: [],
    themeAccentColor: '#facc15',
  },

  plaza: {
    id: 'plaza',
    name: '中央圣诞狂欢广场',
    englishName: 'Central Xmas Carnival Plaza',
    subtitle: '全服 AFK 暖心篝火圈 · Top-3 荣耀领奖台 · 50m 大嘴 Boss 战场',
    center: { x: 0, y: 0, z: 0 },
    zRange: { minZ: 10, maxZ: 115 },
    unlockGate: null,
    boundsHalfSize: { x: 95, y: 55, z: 95 },
    spawnOffset: { x: 76, y: 1.5, z: 68 },
    economyTierMultiplier: 1,
    unlockRequirement: {
      coinsCost: 0,
      previousWorldId: null,
      requiredCodexCount: 0,
    },
    lighting: {
      skyTopColor: '#1d4ed8',
      skyBottomColor: '#fde68a',
      fogColor: '#dbeafe',
      fogNear: 130,
      fogFar: 480,
      ambientColor: '#fff7ed',
      ambientIntensity: 1.05,
      sunColor: '#fde047',
      sunIntensity: 1.55,
      sunDirection: { x: 0.4, y: 0.8, z: 0.4 },
      groundColor: '#f1f5f9',
    },
    mechanics: {
      ballSkin: 'snow_white',
      baseMoveSpeed: 1.15,
      boostSpeedMultiplier: 1.5,
      gravityMagnetBonus: 0.15,
      tideCycleSeconds: 0,
      foodDiameterGain: 0.5,
    },
    basePlots: HOME_BASE_PLOTS,
    iceWalls: [],
    boostZones: [],
    bouncePads: [],
    fireworkLaunchers: [],
    worldPortals: [],
    themeAccentColor: '#fb7185',
  },
};

export const WORLD_LIST: WorldConfig[] = [
  WORLDS_CONFIG.w1,
  WORLDS_CONFIG.w2,
  WORLDS_CONFIG.w3,
  WORLDS_CONFIG.w4,
  WORLDS_CONFIG.plaza,
];

export function getWorldConfig(worldId: WorldId): WorldConfig {
  return WORLDS_CONFIG[worldId];
}

/**
 * 方案 1：根据世界坐标 (x, z) 实时判定玩家当前所处主题区域 / 社交广场
 */
export function getWorldIdForPosition(x: number, z: number): WorldId {
  if (z < -575) return 'w4';
  if (z < -375) return 'w3';
  if (z < -175) return 'w2';
  if ((x > 65 && z > 10 && z < 115) || (x < -65 && z > 40 && z < 115)) {
    return 'plaza';
  }
  return 'w1';
}

/**
 * 计算目标世界实际解锁金币（V2 金币主导解锁：集齐前序世界 >=8/10 图鉴享 7 折减免）
 */
export function getWorldEffectiveUnlockCost(
  worldId: PlayableWorldId,
  previousWorldCodexCount: number
): { baseCost: number; effectiveCost: number; discountActive: boolean } {
  const req = WORLDS_CONFIG[worldId].unlockRequirement;
  const baseCost = req.coinsCost;
  const threshold = req.discountCodexCount ?? 8;
  const rate = req.codexDiscountRate ?? 0;
  const discountActive =
    req.previousWorldId !== null && rate > 0 && previousWorldCodexCount >= threshold;
  const effectiveCost = discountActive ? Math.round(baseCost * (1 - rate)) : baseCost;
  return { baseCost, effectiveCost, discountActive };
}
