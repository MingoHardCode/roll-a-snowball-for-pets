import type {
  DevProductConfig,
  DevProductId,
  PassConfig,
  PassId,
  PrestigeTier,
  PrestigeTierConfig,
  StarterPackConfig,
} from '../shared/types';

/** 新玩家默认赠送的模拟体验 Robux 钱包余额 */
export const INITIAL_SIMULATED_ROBUX = 1000;

/** 免费发车与离线基础参数 */
export const FREE_BASELINE_CONFIG = {
  /** 免费自动发车冷却（秒） */
  freeAutoSleighCooldownSec: 45,
  /** 免费自动发车收益折扣（60%） */
  freeAutoSleighYieldRate: 0.6,
  /** 手动摇铃发车额外红包加成（+50%） */
  manualSleighBonusMultiplier: 1.5,
  /** 免费离线收益保底倍率（0.5x） */
  offlineYieldMultiplier: 0.5,
  /** 免费离线最高累计小时数（3h） */
  freeOfflineCapHours: 3,
  /** 免费单球粘宠上限（12 只） */
  freeMaxStickCapacity: 12,
  /** 单个雪球最大视觉挂载宠物模型数（Roblox 性能铁律：封顶 25 个） */
  maxVisualBallAttachments: 25,
  /** 偷货雪熊捕获金币倍率（5x） */
  thiefBearRewardMultiplier: 5,
  /** 偷货雪熊手动狂点封箱次数 */
  thiefBearClicksToTrap: 4,
} as const;

/** 49 R$ 破冰首充包（购买即直达 Prestige Tier 1） */
export const STARTER_PACK_CONFIG: StarterPackConfig = {
  id: 'starter_pack',
  name: '极速大雪球启航包',
  priceRobux: 49,
  triggerAfterSec: 90,
  bonusSpeciesId: 'w1_golden_reindeer',
  initialDiameterBonusPct: 0.5,
  badgeLabel: '首充直达 Tier 1 · 金星树顶 & 永久 +10% 金币 · 送 10 分钟 P1 随身光束体验券',
};

/**
 * V4 正交 5 Pass 商业化矩阵（全部 < 400 R$，乘法互锁，零互噬，零 P2W 锁图）
 * - Pass E (149 R$): P1 随身光束 & 0CD 瞬移
 * - Pass B (199 R$): P2 超导自动捕获 & 双精灵无人机
 * - Pass A (149 R$): 手操暴风胀球
 * - Pass C (299 R$): 全局 2x VIP & 容量
 * - Pass D (249 R$): 极光幸运 & 巨神皇冠
 */
export const PASS_CONFIGS: Record<PassId, PassConfig> = {
  pass_e: {
    id: 'pass_e',
    code: 'E',
    name: 'P1 · 随身光束 & 0CD 瞬移',
    englishName: 'Portable Beam & Instant Recall',
    priceRobux: 149,
    tagline: '随时原地彩虹光束炸宠留 30% 球径！0 秒回大厅/飞任何岛 + 砸晕 +50%',
    highlights: [
      '随时按 R 原地彩虹螺旋光束炸宠 (12s CD)',
      '原地炸宠保留 30% 热启动球径 + 满球爆6颗纯胀金糖',
      '随时按 H 0秒回大厅 / 按 T 0秒飞最高岛',
      '空降炮落地砸晕范围 +50%',
    ],
    accentColor: '#06b6d4',
    effects: {
      portableBeamPop: true,
      instantRecallTeleport: true,
      hotStartDiameterPct: 0.3,
      dropCannonStunRadiusBonusPct: 0.5,
    },
  },
  pass_a: {
    id: 'pass_a',
    code: 'A',
    name: 'Pass A · 磁力暴风雪球',
    englishName: 'Magnetic Blizzard Ball',
    priceRobux: 149,
    tagline: '手操滚球爽感倍增！膨胀 2x · 吸附 +50% · 粘熊 1.5x',
    highlights: [
      '手推起始球径永久 +30%',
      '吃糖果与粘宠膨胀速度 2x',
      '广域吸附磁力半径 +50%',
      '顺路粘捕偷货雪熊收益 1.5x',
    ],
    accentColor: '#38bdf8',
    effects: {
      initialDiameterBonusPct: 0.3,
      manualGrowthMultiplier: 2.0,
      magnetRadiusBonusPct: 0.5,
      thiefBearMultiplier: 1.5,
    },
  },
  pass_b: {
    id: 'pass_b',
    code: 'B',
    name: 'P2 · 超导自动捕获 & 双精灵无人机',
    englishName: 'Super Magnet & Elf Drones Auto-Catch',
    priceRobux: 199,
    tagline: '双精灵无人机超导磁吸 +65%！Auto 2x 浮岛全托管闭环 + 0CD 满额雪橇 + 12h 离线',
    highlights: [
      '双 3D 圣诞精灵无人机环绕，超导磁吸半径 +65% 自动捕获死角稀宠/雪熊',
      '【Auto 滚球机】巡航速度 2x + 自动浮岛闭环托管续刷',
      '解除 45s CD 与 60% 折扣 → 0 CD 100% 自动满额发车',
      '广场暖心篝火上限翻倍 (+100%) · 离线蓄水延至 12h',
    ],
    accentColor: '#4ade80',
    effects: {
      noCooldownAutoSleigh: true,
      autoSleighRatePct: 1.0,
      autoRollSpeedMultiplier: 2.0,
      afkCircleMaxBonusPct: 1.0,
      offlineCapHours: 12,
      superMagnetDrones: true,
      superMagnetRadiusBonusPct: 0.65,
      autoIslandLoopEnabled: true,
    },
  },
  pass_c: {
    id: 'pass_c',
    code: 'C',
    name: 'Pass C · 黄金巨球 2x VIP',
    englishName: 'Golden Giant 2x VIP',
    priceRobux: 299,
    tagline: '全维度产能翻倍！全 4 世界 2x Coins · 单球粘宠 +50% · 出战位 +2',
    highlights: [
      '全 4 世界永久 2x Coins 加成',
      '单球最大粘宠上限 +50% (12 → 18 只)',
      '全基地通用宠物出战槽位 +2',
      '解锁【一键批量 3 合 1】+ 离线蓄水产量 2x',
    ],
    accentColor: '#facc15',
    effects: {
      globalCoinsMultiplier: 2.0,
      ballPetCapacityBonusPct: 0.5,
      extraEquipSlots: 2,
      batchMergeEnabled: true,
      offlineStorageMultiplier: 2.0,
    },
  },
  pass_d: {
    id: 'pass_d',
    code: 'D',
    name: 'Pass D · 极光引力与巨神皇冠',
    englishName: 'Aurora Titan Crown',
    priceRobux: 249,
    tagline: '全房最霸气神兽炫耀！2x 变异 · 15% 跳星 · Titan 泰坦 · 黑洞极光皮',
    highlights: [
      '全图稀有变异率 2x (Gold / Aurora / Mega RGB)',
      '3 合 1 升星触发 15% 概率直接跳升两星暴击',
      '解锁终极【Titan 泰坦巨神】喂胖体型 (4.0x)',
      '专属【彩虹极光黑洞】炫彩球皮与彩虹尾迹',
    ],
    accentColor: '#e879f9',
    effects: {
      mutationLuckMultiplier: 2.0,
      mergeJumpStarChance: 0.15,
      unlockTitanSize: true,
      unlockAuroraSkin: true,
    },
  },
};

export const PASS_LIST: PassConfig[] = [
  PASS_CONFIGS.pass_e,
  PASS_CONFIGS.pass_b,
  PASS_CONFIGS.pass_a,
  PASS_CONFIGS.pass_c,
  PASS_CONFIGS.pass_d,
];

/**
 * 3 个全服共生 Dev Product + 1 个 49 R$ 超级饱腹大餐
 */
export const DEV_PRODUCT_CONFIGS: Record<DevProductId, DevProductConfig> = {
  dev_gold_rain: {
    id: 'dev_gold_rain',
    name: '全服暴雪黄金球雨',
    englishName: 'Server Gold Blizzard Rain',
    priceRobux: 79,
    isServerWide: true,
    durationSec: 60,
    description:
      '全服四岛天降黄金食物 (3x 膨胀)，天空降临 28m 鎏金神鹿巨像，中央广场刷出共享金熊分红！',
    highlights: ['60s 全服 3x 膨胀黄金食雨', '28m 天空鎏金神鹿巨像降临', '全房邻居领谢礼狂刷 ty!!'],
    accentColor: '#fbbf24',
  },
  dev_aurora_party: {
    id: 'dev_aurora_party',
    name: '全服极光顺风 Party',
    englishName: 'Aurora Tailwind Party',
    priceRobux: 99,
    isServerWide: true,
    durationSec: 900, // 15 分钟
    description:
      '15 分钟全房 2x 产速与 2x 变异率，全员滚速膨胀 +30%，天空降临 35m 极光圣诞巨像！',
    highlights: ['15 分钟全房 2x Coins & 变异', '35m 天空极光巨像降临', '全员领谢礼 + 召唤者彩虹光环'],
    accentColor: '#2dd4bf',
  },
  dev_wish_star: {
    id: 'dev_wish_star',
    name: '世界奇观祈愿星',
    englishName: 'World Wonder Wish Star',
    priceRobux: 149,
    isServerWide: true,
    durationSec: 120,
    description:
      '天空降临 45m 纯金神皇巨像，向 5 位邻居空投黄金礼包，自己圣诞树 +2 级并争夺广场 Top Gifter 金雕像！',
    highlights: ['45m 纯金神皇天空巨像降临', '5 邻居空投 + 圣诞树 +2 级暴击', '冲击广场 Top Gifter 金雕像'],
    accentColor: '#f43f5e',
  },
  dev_feast_meal: {
    id: 'dev_feast_meal',
    name: '超级神兽饱腹大餐',
    englishName: 'Mega Pet Feast Meal',
    priceRobux: 49,
    isServerWide: false,
    durationSec: 0,
    description: '立刻为当前所有上阵宠物狂喂 +600 喂胖经验，瞬间冲刺 Mega / Titan 巨神体型！',
    highlights: ['全出战宠立刻 +600 喂胖 EXP', '快速直冲 4.0x Titan 巨神'],
    accentColor: '#fb923c',
  },
};

export const DEV_PRODUCT_LIST: DevProductConfig[] = [
  DEV_PRODUCT_CONFIGS.dev_gold_rain,
  DEV_PRODUCT_CONFIGS.dev_aurora_party,
  DEV_PRODUCT_CONFIGS.dev_wish_star,
  DEV_PRODUCT_CONFIGS.dev_feast_meal,
];

// ============================================================================
// V2 5 档圣诞荣耀阶梯（Prestige Tiers 0..4）配置
// ============================================================================

export const PRESTIGE_TIERS_CONFIG: PrestigeTierConfig[] = [
  {
    tier: 0,
    minRobuxSpent: 0,
    name: '冰雪新兵',
    englishName: 'Frost Rookie',
    accentColor: '#94a3b8',
    baseEvolutionLabel: '低矮微光底座 + 基础圣诞树',
    sleighLabel: '经典红木雪橇',
    crownLabel: '常规装扮',
    pedestalScale: 1.0,
    paradePetCount: 1,
    chatStyle: 'normal',
    globalCoinsBonus: 0,
    petRateBonus: 0,
    serverAuraBonus: 0,
    bossDamageBonus: 0,
  },
  {
    tier: 1,
    minRobuxSpent: 49,
    name: '星耀新星',
    englishName: 'Starlight Rising',
    accentColor: '#fbbf24',
    baseEvolutionLabel: '屋顶金边 + 金星树顶 + 门前双星柱',
    sleighLabel: '金铃红木雪橇',
    crownLabel: '金星发箍 + 微光环',
    pedestalScale: 1.25,
    paradePetCount: 1,
    chatStyle: 'gold_vip',
    globalCoinsBonus: 0.1,
    petRateBonus: 0,
    serverAuraBonus: 0,
    bossDamageBonus: 0,
  },
  {
    tier: 2,
    minRobuxSpent: 249,
    name: '鎏金领主',
    englishName: 'Gilded Lord',
    accentColor: '#f59e0b',
    baseEvolutionLabel: '糖果柱 + 鎏金大理石地台 + 冠军双聚光灯',
    sleighLabel: '鎏金雪橇',
    crownLabel: '金边短披风 + 贵族胸徽',
    pedestalScale: 1.6,
    paradePetCount: 2,
    chatStyle: 'amber_lord',
    globalCoinsBonus: 0.25,
    petRateBonus: 0.1,
    serverAuraBonus: 0,
    bossDamageBonus: 0,
  },
  {
    tier: 3,
    minRobuxSpent: 599,
    name: '极光大亨',
    englishName: 'Aurora Tycoon',
    accentColor: '#22d3ee',
    baseEvolutionLabel: '极光穹顶底座 + 旋转极光全息环 + 霓虹金匾',
    sleighLabel: '双驯鹿黄金飞翼雪橇',
    crownLabel: '极光棱镜皇冠 + 飞翼长披风',
    pedestalScale: 2.0,
    paradePetCount: 3,
    chatStyle: 'aurora_gradient',
    globalCoinsBonus: 0.5,
    petRateBonus: 0.1,
    serverAuraBonus: 0.05,
    bossDamageBonus: 0,
  },
  {
    tier: 4,
    minRobuxSpent: 1000,
    name: '圣诞神皇',
    englishName: 'Xmas Sovereign',
    accentColor: '#f43f5e',
    baseEvolutionLabel: '黄金水晶宫殿天幕 + 悬浮皇冠 + 冲天极光柱',
    sleighLabel: '皇家黄金神鹿飞翼雪橇',
    crownLabel: '七彩神皇冠 + 星辰拖尾披风',
    pedestalScale: 2.2,
    paradePetCount: 4,
    chatStyle: 'rainbow_sovereign',
    globalCoinsBonus: 1.0,
    petRateBonus: 0.1,
    serverAuraBonus: 0.1,
    bossDamageBonus: 0.25,
  },
];

/**
 * 根据累计 Robux 消费获取当前所属的圣诞荣耀阶梯配置
 */
export function getPrestigeTierForSpent(totalRobuxSpent: number): PrestigeTierConfig {
  let matched = PRESTIGE_TIERS_CONFIG[0]!;
  for (const cfg of PRESTIGE_TIERS_CONFIG) {
    if (totalRobuxSpent >= cfg.minRobuxSpent) {
      matched = cfg;
    }
  }
  return matched;
}

/**
 * 获取下一档圣诞荣耀阶梯配置（若已达 Tier 4 返回 null）
 */
export function getNextPrestigeTier(currentTier: PrestigeTier): PrestigeTierConfig | null {
  const nextIndex = currentTier + 1;
  return PRESTIGE_TIERS_CONFIG[nextIndex] ?? null;
}
