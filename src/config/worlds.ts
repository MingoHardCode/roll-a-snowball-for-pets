import {
  HYSTERESIS,
  TRACK_BELLY_HALF_WIDTH,
  TRACK_END_FORWARD,
  worldToArmLocal,
} from '../shared/ArmCoordinateUtil';
import type {
  BasePlotLayout,
  NorthGateConfig,
  PlayableWorldId,
  PlazaConfig,
  WorldConfig,
  WorldId,
} from '../shared/types';

/**
 * V6.6 十字辐射 4 臂基地布局（每座基地 32×32m，localForward 26..58m，原点 fwd=42m）：
 * - Slot 0 (你 · Arm 0 North -Z): origin { x: 0, y: 0, z: -42 }, facingAngleY: 0
 * - Slot 1 (#1 · Arm 1 East +X):  origin { x: 42, y: 0, z: 0 }, facingAngleY: -Math.PI / 2
 * - Slot 2 (#2 · Arm 2 South +Z): origin { x: 0, y: 0, z: 42 }, facingAngleY: Math.PI
 * - Slot 3 (#3 · Arm 3 West -X):  origin { x: -42, y: 0, z: 0 }, facingAngleY: Math.PI / 2
 */
const COMMON_PLOT_OFFSETS = {
  snowballStationOffset: { x: -9.8, y: 0.2, z: -5.6 }, // L-1 SIZE
  starterCartOffset: { x: -11.6, y: 0.2, z: -8.8 }, // L-2 启航/药水
  crateStationOffset: { x: -9.8, y: 0.2, z: -11.8 }, // L-3 转盘/开箱
  worldSignOffset: { x: -11.2, y: 0.2, z: -14.6 }, // L-4 世界解锁路牌
  pinataPadOffset: { x: 10.2, y: 0.15, z: -6.2 }, // R-1 雪橇/砸奖台
  staminaStationOffset: { x: 10.4, y: 0.2, z: -9.6 }, // R-2 SPEED
  vipEaselOffset: { x: 10.8, y: 0.2, z: -13.0 }, // R-3 VIP/商城
  treeStationOffset: { x: 11.5, y: 0.2, z: 0.5 }, // Zone A 右侧许愿树
  championOffset: { x: -11.5, y: 0.2, z: 0.5 }, // Zone A 左侧泰坦祭坛
  offlineBallOffset: { x: -8.5, y: 0, z: 6.0 }, // Zone A 离线大雪球
  portalCannonOffset: { x: -11.2, y: 0.2, z: -14.6 },
  sleighOffset: { x: 10.2, y: 0, z: -6.2 },
  treeOffset: { x: 11.5, y: 0, z: 0.5 },
} as const;

export const HOME_BASE_PLOTS: BasePlotLayout[] = [
  {
    slotIndex: 0,
    armIndex: 0,
    origin: { x: 0, y: 0, z: -42 },
    facingAngleY: 0,
    ...COMMON_PLOT_OFFSETS,
  },
  {
    slotIndex: 1,
    armIndex: 1,
    origin: { x: 42, y: 0, z: 0 },
    facingAngleY: -Math.PI / 2,
    ...COMMON_PLOT_OFFSETS,
  },
  {
    slotIndex: 2,
    armIndex: 2,
    origin: { x: 0, y: 0, z: 42 },
    facingAngleY: Math.PI,
    ...COMMON_PLOT_OFFSETS,
  },
  {
    slotIndex: 3,
    armIndex: 3,
    origin: { x: -42, y: 0, z: 0 },
    facingAngleY: Math.PI / 2,
    ...COMMON_PLOT_OFFSETS,
  },
];

/** V6.6 Arm 0 North (-Z) 62m 起跑门 & 204m 主题世界门参考（兼容旧模块引用） */
export const NORTH_WORLD_GATES: NorthGateConfig[] = [
  {
    id: 'north_gate_w1_start',
    worldId: 'w1',
    position: { x: 0, y: 0, z: -62 },
    label: '62m 通用星光起跑门 · 过线开滚',
    accentColor: '#fbbf24',
    isStartArch: true,
  },
  {
    id: 'north_gate_w2',
    worldId: 'w2',
    position: { x: 0, y: 0, z: -204 },
    label: 'W2 · 阳光珊瑚海滩 (6x)',
    accentColor: '#f59e0b',
  },
  {
    id: 'north_gate_w3',
    worldId: 'w3',
    position: { x: 0, y: 0, z: -204 },
    label: 'W3 · 明亮粉彩赛博 (48x)',
    accentColor: '#22d3ee',
  },
  {
    id: 'north_gate_w4',
    worldId: 'w4',
    position: { x: 0, y: 0, z: -204 },
    label: 'W4 · 金红庆典新年 (300x)',
    accentColor: '#f43f5e',
  },
];

/** V6.6 全域十字交叉大世界边界（±232m） */
export const UNIFIED_WORLD_BOUNDS = {
  minX: -232,
  maxX: 232,
  minZ: -232,
  maxZ: 232,
} as const;

export const PLAYABLE_WORLD_IDS: readonly PlayableWorldId[] = ['w1', 'w2', 'w3', 'w4'] as const;

export const PLAZA_CONFIG: PlazaConfig = {
  center: { x: 0, y: 0, z: 0 },
  campfirePosition: { x: 11, y: 0, z: 9.6 },
  campfireRadius: 5.5,
  afkStackIntervalSec: 60,
  afkPerStackBonus: 0.05,
  afkMaxStacksFree: 10, // +50%
  afkMaxStacksPassB: 20, // +100%
  afkAirdropIntervalSec: 300, // 5 分钟挂机空投
  bossPosition: { x: 52, y: 0, z: -52 }, // NE 45° 木桥尽头独立擂台
  bossMaxHp: 50000,
  bossCycleSeconds: 480, // 每 8 分钟一轮
  bossHeightMeters: 22,
  topGifterStatuePosition: { x: -10.8, y: 0, z: 7.6 },
  podiumPosition: { x: -7.6, y: 0, z: 10.2 },
  shopWheelPosition: { x: -8.6, y: 0, z: -8.6 },
  partyAltarPosition: { x: 7.2, y: 0, z: 9.8 },
  startLineZ: -62,
  hysteresisWalkZ: -59,
  hysteresisRollZ: -65,
  boulevardSpeedMultiplier: 1.35,
  boulevardHalfWidth: 26,
};

const BRIGHT_DAYLIGHT_COMMON = {
  skyTopColor: '#3b82f6',
  skyBottomColor: '#e0f2fe',
  fogColor: '#e0f2fe',
  fogNear: 180,
  fogFar: 560,
  ambientColor: '#ffffff',
  ambientIntensity: 1.1,
  sunColor: '#fff7ed',
  sunIntensity: 1.6,
  sunDirection: { x: 0.45, y: 0.85, z: 0.38 },
} as const;

export const WORLDS_CONFIG: Record<WorldId, WorldConfig> = {
  w1: {
    id: 'w1',
    name: 'W1 · 极地糖果雪国',
    englishName: 'Candy Arctic Snowland',
    subtitle: '跨过 62m 起跑门展开雪球 · 1.2–4.8m 自由开滚 · 冲破 118m/170m 全宽冰墙',
    center: { x: 0, y: 0, z: 0 },
    isFloatingIsland: false,
    zRange: { minZ: -228, maxZ: -68 },
    unlockGate: null,
    boundsHalfSize: { x: 68, y: 50, z: 80 },
    spawnOffset: { x: 0, y: 1.5, z: -46.5 },
    entryFloorDiameter: 0,
    economyTierMultiplier: 1,
    unlockRequirement: {
      coinsCost: 0,
      previousWorldId: null,
      requiredCodexCount: 0,
    },
    lighting: {
      ...BRIGHT_DAYLIGHT_COMMON,
      groundColor: '#f8fafc',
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
        position: { x: 0, y: 0, z: -118 },
        size: { x: 96, y: 7, z: 3.5 },
        requiredDiameter: 3.0,
        label: '糖果脆冰墙 · 3.0m 撞碎喷金',
        color: '#38bdf8',
        boostMultiplier: 1.45,
        boostDurationSec: 2.5,
      },
      {
        id: 'w1_fw_deep',
        position: { x: 0, y: 0, z: -170 },
        size: { x: 136, y: 8.5, z: 3.5 },
        requiredDiameter: 4.5,
        label: '冰龙巨墙 · 4.5m 撞碎喷金',
        color: '#0ea5e9',
        boostMultiplier: 1.55,
        boostDurationSec: 3.0,
      },
    ],
    boostZones: [
      {
        id: 'w1_slope_welcome',
        position: { x: 0, y: 0.25, z: -76 },
        size: { x: 20, y: 1.2, z: 16 },
        rotationY: 0,
        speedMultiplier: 1.5,
        durationSec: 4.5,
        kind: 'snow_slope',
      },
      {
        id: 'w1_slope_left_loop',
        position: { x: -24, y: 0.25, z: -138 },
        size: { x: 18, y: 1.2, z: 28 },
        rotationY: 0,
        speedMultiplier: 1.5,
        durationSec: 4.5,
        kind: 'snow_slope',
      },
      {
        id: 'w1_slope_right_loop',
        position: { x: 24, y: 0.25, z: -138 },
        size: { x: 18, y: 1.2, z: 28 },
        rotationY: 0,
        speedMultiplier: 1.5,
        durationSec: 4.5,
        kind: 'snow_slope',
      },
      {
        id: 'w1_slope_center_deep',
        position: { x: 0, y: 0.25, z: -186 },
        size: { x: 24, y: 1.2, z: 24 },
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
    name: 'W2 · 阳光珊瑚海滩',
    englishName: 'Sunny Coral Beach',
    subtitle: 'Arm 0 主题切换阳光海滩 · 4 座椰子弹跳垫震晕吸宠 · 90s 热带潮汐 (6x)',
    center: { x: 0, y: 0, z: 0 },
    isFloatingIsland: false,
    zRange: { minZ: -228, maxZ: -68 },
    unlockGate: {
      worldId: 'w2',
      z: -204,
      width: 28,
      label: 'W2 · 阳光珊瑚海滩 (6x 产值)',
      accentColor: '#f59e0b',
    },
    boundsHalfSize: { x: 68, y: 50, z: 80 },
    spawnOffset: { x: 0, y: 1.5, z: -46.5 },
    entryFloorDiameter: 0,
    economyTierMultiplier: 6,
    unlockRequirement: {
      coinsCost: 15000,
      previousWorldId: 'w1',
      requiredCodexCount: 0,
      discountCodexCount: 8,
      codexDiscountRate: 0.3,
    },
    lighting: {
      ...BRIGHT_DAYLIGHT_COMMON,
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
        position: { x: 0, y: 0, z: -118 },
        size: { x: 96, y: 7.5, z: 3.5 },
        requiredDiameter: 5.5,
        label: '椰林木栅墙 · 5.5m 撞碎喷金',
        color: '#f59e0b',
        boostMultiplier: 1.55,
        boostDurationSec: 2.5,
      },
      {
        id: 'w2_fw_deep',
        position: { x: 0, y: 0, z: -170 },
        size: { x: 136, y: 9.0, z: 3.5 },
        requiredDiameter: 6.5,
        label: '珊瑚海星墙 · 6.5m 撞碎喷金',
        color: '#fb7185',
        boostMultiplier: 1.65,
        boostDurationSec: 3.0,
      },
    ],
    boostZones: [
      {
        id: 'w2_welcome_ramp',
        position: { x: 0, y: 0.25, z: -76 },
        size: { x: 20, y: 1.2, z: 16 },
        rotationY: 0,
        speedMultiplier: 1.65,
        durationSec: 4.5,
        kind: 'snow_slope',
      },
      {
        id: 'w2_loop_left',
        position: { x: -26, y: 0.25, z: -144 },
        size: { x: 18, y: 1.2, z: 30 },
        rotationY: 0,
        speedMultiplier: 1.6,
        durationSec: 4.5,
        kind: 'snow_slope',
      },
      {
        id: 'w2_loop_right',
        position: { x: 26, y: 0.25, z: -144 },
        size: { x: 18, y: 1.2, z: 30 },
        rotationY: 0,
        speedMultiplier: 1.6,
        durationSec: 4.5,
        kind: 'snow_slope',
      },
    ],
    bouncePads: [
      { id: 'w2_pad_1', position: { x: -16, y: 0.4, z: -104 }, radius: 5.5, launchHeight: 11, stunRadius: 18 },
      { id: 'w2_pad_2', position: { x: 16, y: 0.4, z: -104 }, radius: 5.5, launchHeight: 11, stunRadius: 18 },
      { id: 'w2_pad_3', position: { x: -36, y: 0.4, z: -154 }, radius: 6.0, launchHeight: 13, stunRadius: 22 },
      { id: 'w2_pad_4', position: { x: 36, y: 0.4, z: -154 }, radius: 6.0, launchHeight: 13, stunRadius: 22 },
    ],
    fireworkLaunchers: [],
    worldPortals: [],
    themeAccentColor: '#f59e0b',
  },

  w3: {
    id: 'w3',
    name: 'W3 · 明亮粉彩赛博',
    englishName: 'Pastel Cyber Toyland',
    subtitle: '双道赛博霓虹拱门 3s 零CD涡轮冲刺 · +40% 广域磁吸 · 48x 产值',
    center: { x: 0, y: 0, z: 0 },
    isFloatingIsland: false,
    zRange: { minZ: -228, maxZ: -68 },
    unlockGate: {
      worldId: 'w3',
      z: -204,
      width: 28,
      label: 'W3 · 明亮粉彩赛博 (48x 产值)',
      accentColor: '#22d3ee',
    },
    boundsHalfSize: { x: 68, y: 50, z: 80 },
    spawnOffset: { x: 0, y: 1.5, z: -46.5 },
    entryFloorDiameter: 0,
    economyTierMultiplier: 48,
    unlockRequirement: {
      coinsCost: 2500000,
      previousWorldId: 'w2',
      requiredCodexCount: 0,
      discountCodexCount: 8,
      codexDiscountRate: 0.3,
    },
    lighting: {
      ...BRIGHT_DAYLIGHT_COMMON,
      groundColor: '#f0fdfa',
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
        position: { x: 0, y: 0, z: -118 },
        size: { x: 96, y: 7.5, z: 3.5 },
        requiredDiameter: 7.5,
        label: '霓虹晶格墙 · 7.5m 撞碎喷金',
        color: '#c084fc',
        boostMultiplier: 1.7,
        boostDurationSec: 2.5,
      },
      {
        id: 'w3_fw_deep',
        position: { x: 0, y: 0, z: -170 },
        size: { x: 136, y: 9.0, z: 3.5 },
        requiredDiameter: 8.2,
        label: '星云棱镜墙 · 8.2m 撞碎喷金',
        color: '#22d3ee',
        boostMultiplier: 1.85,
        boostDurationSec: 3.0,
      },
    ],
    boostZones: [
      {
        id: 'w3_welcome_gate',
        position: { x: 0, y: 4, z: -76 },
        size: { x: 22, y: 12, z: 10 },
        rotationY: 0,
        speedMultiplier: 2.0,
        durationSec: 3.0,
        kind: 'neon_gate',
      },
      {
        id: 'w3_neon_gate_left',
        position: { x: -24, y: 4, z: -146 },
        size: { x: 18, y: 12, z: 8 },
        rotationY: 0,
        speedMultiplier: 2.0,
        durationSec: 3.0,
        kind: 'neon_gate',
      },
      {
        id: 'w3_neon_gate_right',
        position: { x: 24, y: 4, z: -146 },
        size: { x: 18, y: 12, z: 8 },
        rotationY: 0,
        speedMultiplier: 2.0,
        durationSec: 3.0,
        kind: 'neon_gate',
      },
      {
        id: 'w3_loop_left',
        position: { x: -34, y: 0.25, z: -184 },
        size: { x: 20, y: 1.2, z: 24 },
        rotationY: 0,
        speedMultiplier: 1.75,
        durationSec: 4.5,
        kind: 'neon_gate',
      },
      {
        id: 'w3_loop_right',
        position: { x: 0, y: 0.25, z: -184 },
        size: { x: 20, y: 1.2, z: 24 },
        rotationY: 0,
        speedMultiplier: 1.75,
        durationSec: 4.5,
        kind: 'neon_gate',
      },
    ],
    bouncePads: [],
    fireworkLaunchers: [],
    worldPortals: [],
    themeAccentColor: '#22d3ee',
  },

  w4: {
    id: 'w4',
    name: 'W4 · 金红庆典新年',
    englishName: 'Cream-Gold Festive New Year',
    subtitle: '4 座庆典烟花礼炮发射烈焰流星保龄球 · 300x 巅峰产值',
    center: { x: 0, y: 0, z: 0 },
    isFloatingIsland: false,
    zRange: { minZ: -228, maxZ: -68 },
    unlockGate: {
      worldId: 'w4',
      z: -204,
      width: 28,
      label: 'W4 · 金红庆典新年 (300x 产值)',
      accentColor: '#f43f5e',
    },
    boundsHalfSize: { x: 68, y: 50, z: 80 },
    spawnOffset: { x: 0, y: 1.5, z: -46.5 },
    entryFloorDiameter: 0,
    economyTierMultiplier: 300,
    unlockRequirement: {
      coinsCost: 50000000,
      previousWorldId: 'w3',
      requiredCodexCount: 0,
      discountCodexCount: 8,
      codexDiscountRate: 0.3,
    },
    lighting: {
      ...BRIGHT_DAYLIGHT_COMMON,
      groundColor: '#fffbeb',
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
        position: { x: 0, y: 0, z: -118 },
        size: { x: 96, y: 7.5, z: 3.5 },
        requiredDiameter: 9.0,
        label: '金箔窗格墙 · 9.0m 撞碎喷金',
        color: '#facc15',
        boostMultiplier: 1.85,
        boostDurationSec: 2.5,
      },
      {
        id: 'w4_fw_deep',
        position: { x: 0, y: 0, z: -170 },
        size: { x: 136, y: 9.0, z: 3.5 },
        requiredDiameter: 9.5,
        label: '九霄龙门墙 · 9.5m 撞碎喷金',
        color: '#f43f5e',
        boostMultiplier: 2.0,
        boostDurationSec: 3.0,
      },
    ],
    boostZones: [
      {
        id: 'w4_welcome_ramp',
        position: { x: 0, y: 0.3, z: -76 },
        size: { x: 20, y: 1.4, z: 16 },
        rotationY: 0,
        speedMultiplier: 2.2,
        durationSec: 5.5,
        kind: 'dragon_ramp',
      },
      {
        id: 'w4_dragon_ramp_mid',
        position: { x: 0, y: 0.3, z: -148 },
        size: { x: 26, y: 1.4, z: 30 },
        rotationY: 0,
        speedMultiplier: 2.2,
        durationSec: 5.5,
        kind: 'dragon_ramp',
      },
      {
        id: 'w4_loop_left',
        position: { x: -32, y: 0.3, z: -148 },
        size: { x: 18, y: 1.4, z: 30 },
        rotationY: 0,
        speedMultiplier: 1.85,
        durationSec: 4.5,
        kind: 'dragon_ramp',
      },
      {
        id: 'w4_loop_right',
        position: { x: 32, y: 0.3, z: -148 },
        size: { x: 18, y: 1.4, z: 30 },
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
        position: { x: -18, y: 0.5, z: -104 },
        radius: 5.5,
        launchHeight: 15,
        speedBoostMultiplier: 2.2,
        boostDurationSec: 4.5,
        bonusDiameterGain: 0.85,
      },
      {
        id: 'w4_fw_2',
        position: { x: 18, y: 0.5, z: -104 },
        radius: 5.5,
        launchHeight: 15,
        speedBoostMultiplier: 2.2,
        boostDurationSec: 4.5,
        bonusDiameterGain: 0.85,
      },
      {
        id: 'w4_fw_3',
        position: { x: -38, y: 0.5, z: -154 },
        radius: 6.2,
        launchHeight: 17,
        speedBoostMultiplier: 2.35,
        boostDurationSec: 5.0,
        bonusDiameterGain: 1.15,
      },
      {
        id: 'w4_fw_4',
        position: { x: 38, y: 0.5, z: -154 },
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
    name: '中央十字玩具广场',
    englishName: 'Crossroad Toy-Box Hub',
    subtitle: '十字中央环岛市集 × 4 臂无遮挡开放前院 × NE 45° Boss 独立擂台',
    center: { x: 0, y: 0, z: 0 },
    isFloatingIsland: false,
    zRange: { minZ: -62, maxZ: 62 },
    unlockGate: null,
    boundsHalfSize: { x: 64, y: 55, z: 64 },
    spawnOffset: { x: 0, y: 1.5, z: -46.5 },
    economyTierMultiplier: 1,
    unlockRequirement: {
      coinsCost: 0,
      previousWorldId: null,
      requiredCodexCount: 0,
    },
    lighting: {
      ...BRIGHT_DAYLIGHT_COMMON,
      groundColor: '#f8fafc',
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
 * V6.6 O(1) 三步 Arm 坐标分区判定：
 * - Hub / Boss Bridge / Boss Arena / Yard / Apron -> 'plaza'
 * - Track Arm 0 -> activeArm0World (默认 'w1')；Arm 1 -> 'w2'；Arm 2 -> 'w4'；Arm 3 -> 'w3'
 */
export function getWorldIdForPosition(
  x: number,
  z: number,
  activeArm0World: PlayableWorldId = 'w1'
): WorldId {
  const loc = worldToArmLocal(x, z);
  if (loc.zone === 'track') {
    if (loc.armIndex === 0) return activeArm0World;
    if (loc.armIndex === 1) return 'w2';
    if (loc.armIndex === 2) return 'w4';
    if (loc.armIndex === 3) return 'w3';
  }
  return 'plaza';
}

/**
 * 获取指定世界或中心广场的世界坐标活动边界（基于 ArmCoordinateUtil）
 */
export function getWorldBounds(
  worldId: WorldId
): { minX: number; maxX: number; minZ: number; maxZ: number } {
  if (worldId === 'plaza') {
    return { ...UNIFIED_WORLD_BOUNDS };
  }
  return {
    minX: -TRACK_BELLY_HALF_WIDTH,
    maxX: TRACK_BELLY_HALF_WIDTH,
    minZ: -TRACK_END_FORWARD,
    maxZ: -HYSTERESIS.NO_SPAWN_MIN_FORWARD,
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
