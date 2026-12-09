import type {
  BasePlotLayout,
  FloatingIslandPadConfig,
  NorthGateConfig,
  PlayableWorldId,
  PlazaConfig,
  WorldConfig,
  WorldId,
} from '../shared/types';

/**
 * V5 一排 4 户联排前院 × 横向商业街（单座基地规整 28×28m，half = 14m，全朝正北 -Z）：
 * - Slot 0 (你): {-17, 0, 44} 中偏左，直视起跑线与 W1 雪坡，右侧紧邻 Tier 4 黄金宫殿
 * - Slot 1 (#1 Tier 4 黄金神皇 FrostyBloxer): {17, 0, 44}
 * - Slot 2 (#2 Tier 3 极光大亨 SantaClaus_Pro): {-51, 0, 44}
 * - Slot 3 (#3 Tier 2 鎏金领主 xX_IceDragon_Xx): {51, 0, 44}
 */
const COMMON_PLOT_OFFSETS = {
  pinataPadOffset: { x: 0, y: 0.15, z: -10.5 },
  snowballStationOffset: { x: -8.5, y: 0.2, z: -5.5 },
  staminaStationOffset: { x: 8.5, y: 0.2, z: -5.5 },
  treeStationOffset: { x: -9, y: 0.2, z: 9 },
  portalCannonOffset: { x: 9.5, y: 0.2, z: 0.5 },
  offlineBallOffset: { x: -9.5, y: 0, z: 0.5 },
  treeOffset: { x: -9, y: 0, z: 9 },
  championOffset: { x: 0, y: 0.2, z: 9.5 },
  sleighOffset: { x: 9, y: 0, z: 9 },
} as const;

export const HOME_BASE_PLOTS: BasePlotLayout[] = [
  {
    slotIndex: 0,
    origin: { x: -17, y: 0, z: 44 },
    facingAngleY: 0,
    ...COMMON_PLOT_OFFSETS,
  },
  {
    slotIndex: 1,
    origin: { x: 17, y: 0, z: 44 },
    facingAngleY: 0,
    ...COMMON_PLOT_OFFSETS,
  },
  {
    slotIndex: 2,
    origin: { x: -51, y: 0, z: 44 },
    facingAngleY: 0,
    ...COMMON_PLOT_OFFSETS,
  },
  {
    slotIndex: 3,
    origin: { x: 51, y: 0, z: 44 },
    facingAngleY: 0,
    ...COMMON_PLOT_OFFSETS,
  },
];

/** V4 广场北墙 z = 2 五座世界巨门（中央 W1 起跑大门 + 两侧 W2/W3/W4/W5+ 传送枢纽） */
export const NORTH_WORLD_GATES: NorthGateConfig[] = [
  {
    id: 'north_gate_w3',
    worldId: 'w3',
    position: { x: -54, y: 0, z: 2 },
    label: 'W3 · 赛博玩具浮岛',
    accentColor: '#c084fc',
  },
  {
    id: 'north_gate_w5_future',
    worldId: 'w5_future',
    position: { x: -28, y: 0, z: 2 },
    label: 'W5+ 星际枢纽 · 敬请期待',
    accentColor: '#38bdf8',
    isComingSoon: true,
  },
  {
    id: 'north_gate_w1_start',
    worldId: 'w1',
    position: { x: 0, y: 0, z: 2 },
    label: 'W1 起跑大门 · 过线开滚',
    accentColor: '#ef4444',
    isStartArch: true,
  },
  {
    id: 'north_gate_w2',
    worldId: 'w2',
    position: { x: 28, y: 0, z: 2 },
    label: 'W2 · 热带圣诞浮岛',
    accentColor: '#f59e0b',
  },
  {
    id: 'north_gate_w4',
    worldId: 'w4',
    position: { x: 54, y: 0, z: 2 },
    label: 'W4 · 跨年烟花神龙浮岛',
    accentColor: '#f43f5e',
  },
];

/** 中心广场 + W1 中心岛全域活动边界 */
export const UNIFIED_WORLD_BOUNDS = {
  minX: -92,
  maxX: 118,
  minZ: -200,
  maxZ: 96,
} as const;

export const PLAYABLE_WORLD_IDS: readonly PlayableWorldId[] = ['w1', 'w2', 'w3', 'w4'] as const;

/** W2/W3/W4 浮岛通用免费物理回收盘与回大厅传送圈配置 */
const STANDARD_FLOATING_ISLAND_PADS: FloatingIslandPadConfig = {
  recyclePadOffset: { x: 0, y: 0.2, z: 86 },
  recyclePadRadius: 9.5,
  returnPortalOffset: { x: -36, y: 0.2, z: 96 },
  returnPortalRadius: 6.5,
};

export const PLAZA_CONFIG: PlazaConfig = {
  center: { x: 0, y: 0, z: 0 },
  campfirePosition: { x: 54, y: 0, z: 16 },
  campfireRadius: 9.5,
  afkStackIntervalSec: 60,
  afkPerStackBonus: 0.05,
  afkMaxStacksFree: 10, // +50%
  afkMaxStacksPassB: 20, // +100%
  afkAirdropIntervalSec: 300, // 5 分钟挂机空投
  bossPosition: { x: 96, y: 0, z: -34 }, // 东侧 Boss 独立开滚擂台，与 W1 +64 边界留 14m+ 净距
  bossMaxHp: 50000,
  bossCycleSeconds: 480, // 每 8 分钟一轮
  bossHeightMeters: 50,
  topGifterStatuePosition: { x: 26, y: 0, z: 16 },
  podiumPosition: { x: -56, y: 0, z: 16 },
  shopWheelPosition: { x: -34, y: 0, z: 16 },
  partyAltarPosition: { x: 26, y: 0, z: 16 },
  startLineZ: 2,
  hysteresisWalkZ: 4,
  hysteresisRollZ: -2,
  boulevardSpeedMultiplier: 1.35,
  boulevardHalfWidth: 64,
};

export const WORLDS_CONFIG: Record<WorldId, WorldConfig> = {
  w1: {
    id: 'w1',
    name: 'W1 · 北极圣诞斜坡',
    englishName: 'North Pole Xmas Slopes',
    subtitle: '跨过 z=2 起跑门展开雪球 · 1.5x 雪坡冲刺 · 连破两道脆障直通 W2 浮岛',
    center: { x: 0, y: 0, z: 0 },
    isFloatingIsland: false,
    zRange: { minZ: -198, maxZ: -4 },
    unlockGate: null,
    boundsHalfSize: { x: 64, y: 50, z: 100 },
    spawnOffset: { x: -17, y: 1.5, z: 28 },
    entryFloorDiameter: 1.2,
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
    fragileWalls: [
      {
        id: 'w1_fw_mid',
        position: { x: 0, y: 0, z: -82 },
        size: { x: 36, y: 7, z: 3.5 },
        requiredDiameter: 4.5,
        label: '糖果脆障 · 4.5m 撞碎喷金',
        color: '#38bdf8',
        boostMultiplier: 1.45,
        boostDurationSec: 2.5,
      },
      {
        id: 'w1_fw_deep',
        position: { x: 0, y: 0, z: -142 },
        size: { x: 38, y: 8.5, z: 3.5 },
        requiredDiameter: 11.0,
        label: '冰龙脆障 · 11m 撞碎喷金',
        color: '#0ea5e9',
        boostMultiplier: 1.55,
        boostDurationSec: 3.0,
      },
    ],
    boostZones: [
      {
        id: 'w1_slope_welcome',
        position: { x: 0, y: 0.25, z: -24 },
        size: { x: 28, y: 1.2, z: 16 },
        rotationY: 0,
        speedMultiplier: 1.5,
        durationSec: 4.5,
        kind: 'snow_slope',
      },
      {
        id: 'w1_slope_left_loop',
        position: { x: -48, y: 0.25, z: -96 },
        size: { x: 22, y: 1.2, z: 48 },
        rotationY: 0,
        speedMultiplier: 1.5,
        durationSec: 4.5,
        kind: 'snow_slope',
      },
      {
        id: 'w1_slope_right_loop',
        position: { x: 48, y: 0.25, z: -96 },
        size: { x: 22, y: 1.2, z: 48 },
        rotationY: 0,
        speedMultiplier: 1.5,
        durationSec: 4.5,
        kind: 'snow_slope',
      },
      {
        id: 'w1_slope_center_deep',
        position: { x: 0, y: 0.25, z: -115 },
        size: { x: 30, y: 1.2, z: 36 },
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
    subtitle: '独立宽阔浮岛 8 字双环 · 椰林弹跳垫震晕吸宠 · 90s 潮汐海兽浪潮',
    center: { x: 2400, y: 0, z: 0 },
    isFloatingIsland: true,
    zRange: { minZ: -110, maxZ: 110 },
    unlockGate: {
      worldId: 'w2',
      z: -182,
      width: 64,
      label: '🌴 W2 · 热带圣诞浮岛 (6x 产值)',
      accentColor: '#f59e0b',
    },
    boundsHalfSize: { x: 90, y: 50, z: 110 },
    spawnOffset: { x: 0, y: 1.5, z: 80 },
    entryFloorDiameter: 2.0,
    islandPads: STANDARD_FLOATING_ISLAND_PADS,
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
    fragileWalls: [
      {
        id: 'w2_fw_mid',
        position: { x: 0, y: 0, z: 35 },
        size: { x: 42, y: 7.5, z: 3.5 },
        requiredDiameter: 6.0,
        label: '椰林脆障 · 6.0m 撞碎喷金',
        color: '#f59e0b',
        boostMultiplier: 1.55,
        boostDurationSec: 2.5,
      },
      {
        id: 'w2_fw_deep',
        position: { x: 0, y: 0, z: -35 },
        size: { x: 44, y: 9.0, z: 3.5 },
        requiredDiameter: 13.0,
        label: '珊瑚龙门脆障 · 13m 撞碎喷金',
        color: '#fb7185',
        boostMultiplier: 1.65,
        boostDurationSec: 3.0,
      },
    ],
    boostZones: [
      {
        id: 'w2_welcome_ramp',
        position: { x: 0, y: 0.25, z: 62 },
        size: { x: 34, y: 1.2, z: 28 },
        rotationY: 0,
        speedMultiplier: 1.65,
        durationSec: 4.5,
        kind: 'snow_slope',
      },
      {
        id: 'w2_loop_left',
        position: { x: -68, y: 0.25, z: 0 },
        size: { x: 26, y: 1.2, z: 110 },
        rotationY: 0,
        speedMultiplier: 1.6,
        durationSec: 4.5,
        kind: 'snow_slope',
      },
      {
        id: 'w2_loop_right',
        position: { x: 68, y: 0.25, z: 0 },
        size: { x: 26, y: 1.2, z: 110 },
        rotationY: 0,
        speedMultiplier: 1.6,
        durationSec: 4.5,
        kind: 'snow_slope',
      },
    ],
    bouncePads: [
      { id: 'w2_pad_1', position: { x: -44, y: 0.4, z: 10 }, radius: 5.5, launchHeight: 11, stunRadius: 18 },
      { id: 'w2_pad_2', position: { x: 44, y: 0.4, z: 10 }, radius: 5.5, launchHeight: 11, stunRadius: 18 },
      { id: 'w2_pad_3', position: { x: -40, y: 0.4, z: -55 }, radius: 6.0, launchHeight: 13, stunRadius: 22 },
      { id: 'w2_pad_4', position: { x: 40, y: 0.4, z: -55 }, radius: 6.0, launchHeight: 13, stunRadius: 22 },
    ],
    fireworkLaunchers: [],
    worldPortals: [],
    themeAccentColor: '#f59e0b',
  },

  w3: {
    id: 'w3',
    name: 'W3 · 赛博玩具宇宙',
    englishName: 'Cyber Toy Cosmos',
    subtitle: '黑洞引力浮岛 +40% 广域吸附 · 旋转霓虹光门 2x 激光极速',
    center: { x: 0, y: 0, z: -2400 },
    isFloatingIsland: true,
    zRange: { minZ: -110, maxZ: 110 },
    unlockGate: {
      worldId: 'w3',
      z: -100,
      width: 64,
      label: '🛸 W3 · 赛博玩具浮岛 (48x 产值)',
      accentColor: '#c084fc',
    },
    boundsHalfSize: { x: 90, y: 50, z: 110 },
    spawnOffset: { x: 0, y: 1.5, z: 80 },
    entryFloorDiameter: 2.8,
    islandPads: STANDARD_FLOATING_ISLAND_PADS,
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
    fragileWalls: [
      {
        id: 'w3_fw_mid',
        position: { x: 0, y: 0, z: 35 },
        size: { x: 42, y: 7.5, z: 3.5 },
        requiredDiameter: 6.0,
        label: '霓虹脆障 · 6.0m 撞碎喷金',
        color: '#c084fc',
        boostMultiplier: 1.7,
        boostDurationSec: 2.5,
      },
      {
        id: 'w3_fw_deep',
        position: { x: 0, y: 0, z: -35 },
        size: { x: 44, y: 9.0, z: 3.5 },
        requiredDiameter: 13.0,
        label: '星云龙门脆障 · 13m 撞碎喷金',
        color: '#22d3ee',
        boostMultiplier: 1.85,
        boostDurationSec: 3.0,
      },
    ],
    boostZones: [
      {
        id: 'w3_welcome_gate',
        position: { x: 0, y: 4, z: 62 },
        size: { x: 24, y: 12, z: 10 },
        rotationY: 0,
        speedMultiplier: 2.0,
        durationSec: 5.5,
        kind: 'neon_gate',
      },
      {
        id: 'w3_neon_gate_left',
        position: { x: -36, y: 4, z: 0 },
        size: { x: 18, y: 12, z: 8 },
        rotationY: 0,
        speedMultiplier: 2.0,
        durationSec: 5.5,
        kind: 'neon_gate',
      },
      {
        id: 'w3_neon_gate_right',
        position: { x: 36, y: 4, z: 0 },
        size: { x: 18, y: 12, z: 8 },
        rotationY: 0,
        speedMultiplier: 2.0,
        durationSec: 5.5,
        kind: 'neon_gate',
      },
      {
        id: 'w3_loop_left',
        position: { x: -68, y: 0.25, z: 0 },
        size: { x: 26, y: 1.2, z: 110 },
        rotationY: 0,
        speedMultiplier: 1.75,
        durationSec: 4.5,
        kind: 'neon_gate',
      },
      {
        id: 'w3_loop_right',
        position: { x: 68, y: 0.25, z: 0 },
        size: { x: 26, y: 1.2, z: 110 },
        rotationY: 0,
        speedMultiplier: 1.75,
        durationSec: 4.5,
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
    subtitle: '发光金元宝迪斯科球 · 烟花炮台冲天弹射暴涨 · 300x 巅峰产值浮岛',
    center: { x: -2400, y: 0, z: 0 },
    isFloatingIsland: true,
    zRange: { minZ: -110, maxZ: 110 },
    unlockGate: {
      worldId: 'w4',
      z: -100,
      width: 64,
      label: '🎆 W4 · 跨年烟花神龙浮岛 (300x 产值)',
      accentColor: '#f43f5e',
    },
    boundsHalfSize: { x: 90, y: 50, z: 110 },
    spawnOffset: { x: 0, y: 1.5, z: 80 },
    entryFloorDiameter: 3.6,
    islandPads: STANDARD_FLOATING_ISLAND_PADS,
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
    fragileWalls: [
      {
        id: 'w4_fw_mid',
        position: { x: 0, y: 0, z: 35 },
        size: { x: 42, y: 7.5, z: 3.5 },
        requiredDiameter: 6.0,
        label: '元宝脆障 · 6.0m 撞碎喷金',
        color: '#facc15',
        boostMultiplier: 1.85,
        boostDurationSec: 2.5,
      },
      {
        id: 'w4_fw_deep',
        position: { x: 0, y: 0, z: -35 },
        size: { x: 44, y: 9.0, z: 3.5 },
        requiredDiameter: 13.0,
        label: '九霄龙门脆障 · 13m 撞碎喷金',
        color: '#f43f5e',
        boostMultiplier: 2.0,
        boostDurationSec: 3.0,
      },
    ],
    boostZones: [
      {
        id: 'w4_welcome_ramp',
        position: { x: 0, y: 0.3, z: 62 },
        size: { x: 34, y: 1.4, z: 28 },
        rotationY: 0,
        speedMultiplier: 2.2,
        durationSec: 5.5,
        kind: 'dragon_ramp',
      },
      {
        id: 'w4_dragon_ramp_mid',
        position: { x: 0, y: 0.3, z: 0 },
        size: { x: 34, y: 1.4, z: 38 },
        rotationY: 0,
        speedMultiplier: 2.2,
        durationSec: 5.5,
        kind: 'dragon_ramp',
      },
      {
        id: 'w4_loop_left',
        position: { x: -68, y: 0.3, z: 0 },
        size: { x: 26, y: 1.4, z: 110 },
        rotationY: 0,
        speedMultiplier: 1.85,
        durationSec: 4.5,
        kind: 'dragon_ramp',
      },
      {
        id: 'w4_loop_right',
        position: { x: 68, y: 0.3, z: 0 },
        size: { x: 26, y: 1.4, z: 110 },
        rotationY: 0,
        speedMultiplier: 1.85,
        durationSec: 4.5,
        kind: 'dragon_ramp',
      },
    ],
    bouncePads: [],
    fireworkLaunchers: [
      {
        id: 'w4_fw_1',
        position: { x: -44, y: 0.5, z: 10 },
        radius: 5.5,
        launchHeight: 15,
        speedBoostMultiplier: 2.2,
        boostDurationSec: 4.5,
        bonusDiameterGain: 0.85,
      },
      {
        id: 'w4_fw_2',
        position: { x: 44, y: 0.5, z: 10 },
        radius: 5.5,
        launchHeight: 15,
        speedBoostMultiplier: 2.2,
        boostDurationSec: 4.5,
        bonusDiameterGain: 0.85,
      },
      {
        id: 'w4_fw_3',
        position: { x: -40, y: 0.5, z: -55 },
        radius: 6.2,
        launchHeight: 17,
        speedBoostMultiplier: 2.35,
        boostDurationSec: 5.0,
        bonusDiameterGain: 1.15,
      },
      {
        id: 'w4_fw_4',
        position: { x: 40, y: 0.5, z: -55 },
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
    subtitle: '一排 4 户联排前院 × 横向商业开箱长街 · 过线开滚回头秒炸宠 · 东侧 50m Boss 擂台',
    center: { x: 0, y: 0, z: 0 },
    isFloatingIsland: false,
    zRange: { minZ: 2, maxZ: 96 },
    unlockGate: null,
    boundsHalfSize: { x: 105, y: 55, z: 96 },
    spawnOffset: { x: -17, y: 1.5, z: 28 },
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
    fragileWalls: [],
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
 * V4 远距流式浮岛 + 外环中央大广场空间判定：
 * - W2 位于 (2400, 0, 0)、W3 位于 (0, 0, -2400)、W4 位于 (-2400, 0, 0)
 * - 中心岛：位于起跑线南侧 (z >= startLineZ) 或东侧 50m Boss 擂台 22m 内归属 'plaza'，其余北侧赛道归属 'w1'
 */
export function getWorldIdForPosition(x: number, z: number): WorldId {
  if (Math.abs(x - 2400) < 260 && Math.abs(z) < 260) return 'w2';
  if (Math.abs(x) < 260 && Math.abs(z + 2400) < 260) return 'w3';
  if (Math.abs(x + 2400) < 260 && Math.abs(z) < 260) return 'w4';
  if (
    Math.hypot(x - PLAZA_CONFIG.bossPosition.x, z - PLAZA_CONFIG.bossPosition.z) <= 22 ||
    z >= PLAZA_CONFIG.startLineZ
  ) {
    return 'plaza';
  }
  return 'w1';
}

/**
 * 获取指定世界（V4 中心岛或远距独立浮岛）的世界坐标活动边界
 */
export function getWorldBounds(
  worldId: WorldId
): { minX: number; maxX: number; minZ: number; maxZ: number } {
  if (worldId === 'w2' || worldId === 'w3' || worldId === 'w4') {
    const cfg = WORLDS_CONFIG[worldId];
    return {
      minX: cfg.center.x - cfg.boundsHalfSize.x,
      maxX: cfg.center.x + cfg.boundsHalfSize.x,
      minZ: cfg.center.z - cfg.boundsHalfSize.z,
      maxZ: cfg.center.z + cfg.boundsHalfSize.z,
    };
  }
  return {
    minX: -92,
    maxX: 118,
    minZ: -200,
    maxZ: 96,
  };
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
