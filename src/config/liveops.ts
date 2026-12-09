import type {
  AvatarPresetConfig,
  AvatarPresetId,
  PlaytimeRewardConfig,
  PotionConfig,
  PotionId,
  RedeemCodeConfig,
  WheelSectorConfig,
} from '../shared/types';

/** 幸运大转盘免费冷却时间（秒） */
export const FREE_SPIN_COOLDOWN_SEC = 300;

/** 单种增益药水最长叠加持续时间（秒） */
export const POTION_MAX_DURATION_SEC = 1800;

/** 幸运大转盘 / 幸运开箱 R$ 单抽与 10 连价格 */
export const WHEEL_ROBUX_SPIN_COST = 29;
export const WHEEL_ROBUX_TEN_SPIN_COST = 249;

/**
 * 6 套正式版节日角色捏脸预设
 */
export const AVATAR_PRESETS: AvatarPresetConfig[] = [
  {
    id: 'classic_santa',
    name: '经典圣诞红帽',
    skinColor: '#fde68a',
    torsoColor: '#ef4444',
    hatColor: '#dc2626',
    accentColor: '#ffffff',
    badgeText: '经典红',
  },
  {
    id: 'frost_elf',
    name: '极光冰雪精灵',
    skinColor: '#fef3c7',
    torsoColor: '#0ea5e9',
    hatColor: '#38bdf8',
    accentColor: '#e0f2fe',
    badgeText: '极光蓝',
  },
  {
    id: 'ginger_chef',
    name: '姜饼甜点师',
    skinColor: '#fed7aa',
    torsoColor: '#d97706',
    hatColor: '#b45309',
    accentColor: '#fef3c7',
    badgeText: '焦糖橙',
  },
  {
    id: 'tropical_surfer',
    name: '海岛冲浪派对',
    skinColor: '#fdba74',
    torsoColor: '#fb7185',
    hatColor: '#f59e0b',
    accentColor: '#fef08a',
    badgeText: '珊瑚粉',
  },
  {
    id: 'cyber_neon',
    name: '赛博霓虹旅者',
    skinColor: '#e2e8f0',
    torsoColor: '#7e22ce',
    hatColor: '#c084fc',
    accentColor: '#22d3ee',
    badgeText: '赛博紫',
  },
  {
    id: 'gold_vip',
    name: '鎏金皇家贵族',
    skinColor: '#fef08a',
    torsoColor: '#f59e0b',
    hatColor: '#facc15',
    accentColor: '#fffbeb',
    badgeText: '皇家金',
  },
];

export const AVATAR_PRESET_MAP: Record<AvatarPresetId, AvatarPresetConfig> = Object.fromEntries(
  AVATAR_PRESETS.map((preset) => [preset.id, preset])
) as Record<AvatarPresetId, AvatarPresetConfig>;

/**
 * 3 种 5 分钟双倍增益药水（与 Pass C/D/A 乘法正交，作为免费体验样板引导 Pass 转化）
 */
export const POTIONS_CONFIG: Record<PotionId, PotionConfig> = {
  coins_2x: {
    id: 'coins_2x',
    name: '2x 金币狂潮药水',
    description: '5 分钟内全基地全局金币收益 x2.0（可与 Pass C / 荣耀阶梯乘法叠加）',
    durationSec: 300,
    multiplier: 2.0,
    accentColor: '#f59e0b',
    upsellPassId: 'pass_c',
  },
  luck_2x: {
    id: 'luck_2x',
    name: '2x 极光幸运药水',
    description: '5 分钟内野外捕获稀有变异概率 x2.0（可与 Pass D / 极光派对叠加）',
    durationSec: 300,
    multiplier: 2.0,
    accentColor: '#10b981',
    upsellPassId: 'pass_d',
  },
  growth_2x: {
    id: 'growth_2x',
    name: '2x 巨球暴涨药水',
    description: '5 分钟内吃食物与粘宠雪球直径膨胀速率 x2.0（可与 Pass A 叠加）',
    durationSec: 300,
    multiplier: 2.0,
    accentColor: '#0284c7',
    upsellPassId: 'pass_a',
  },
};

export const POTION_LIST: PotionConfig[] = [
  POTIONS_CONFIG.coins_2x,
  POTIONS_CONFIG.luck_2x,
  POTIONS_CONFIG.growth_2x,
];

/**
 * 8 档在线时长礼包（1 / 3 / 5 / 10 / 15 / 25 / 40 / 60 分钟）
 */
export const PLAYTIME_REWARDS_CONFIG: PlaytimeRewardConfig[] = [
  {
    id: 'pt_1',
    order: 1,
    requiredSeconds: 60,
    label: '1 分钟',
    rewardSummary: '+1,200 金币 + 1 张转盘券',
    coins: 1200,
    spinTickets: 1,
  },
  {
    id: 'pt_2',
    order: 2,
    requiredSeconds: 180,
    label: '3 分钟',
    rewardSummary: '2x 膨胀药水 x1 + 2,500 金币 + 5分钟随身光束体验券',
    coins: 2500,
    potionId: 'growth_2x',
    potionCount: 1,
    trialVoucherId: 'portable_beam',
    trialVoucherDurationSec: 300,
  },
  {
    id: 'pt_3',
    order: 3,
    requiredSeconds: 300,
    label: '5 分钟',
    rewardSummary: '+40 体验 R$ + 2 张转盘券 + 5分钟双精灵超导磁吸体验券',
    robuxTickets: 40,
    spinTickets: 2,
    trialVoucherId: 'super_magnet',
    trialVoucherDurationSec: 300,
  },
  {
    id: 'pt_4',
    order: 4,
    requiredSeconds: 600,
    label: '10 分钟',
    rewardSummary: '2x 金币药水 x1 + 15,000 金币',
    coins: 15000,
    potionId: 'coins_2x',
    potionCount: 1,
  },
  {
    id: 'pt_5',
    order: 5,
    requiredSeconds: 900,
    label: '15 分钟',
    rewardSummary: '+80 体验 R$ + 3 张转盘券',
    robuxTickets: 80,
    spinTickets: 3,
  },
  {
    id: 'pt_6',
    order: 6,
    requiredSeconds: 1500,
    label: '25 分钟',
    rewardSummary: '2x 幸运药水 x1 + 150,000 金币',
    coins: 150000,
    potionId: 'luck_2x',
    potionCount: 1,
  },
  {
    id: 'pt_7',
    order: 7,
    requiredSeconds: 2400,
    label: '40 分钟',
    rewardSummary: '+150 体验 R$ + 5 张转盘券 + 800 喂胖 EXP',
    robuxTickets: 150,
    spinTickets: 5,
    feastExp: 800,
  },
  {
    id: 'pt_8',
    order: 8,
    requiredSeconds: 3600,
    label: '60 分钟',
    rewardSummary: '绝版神兽【姜饼糖霜翼龙 (极光)】+ 200 体验 R$',
    robuxTickets: 200,
    speciesId: 'playtime_ginger_dragon',
    speciesMutation: 'aurora',
  },
];

/**
 * 8 扇区幸运大转盘配置（概率权重严格相加 = 1.00）
 */
export const WHEEL_SECTORS_CONFIG: WheelSectorConfig[] = [
  {
    id: 'ws_coins_small',
    index: 0,
    label: '金币小福袋 (5,000 x 世界倍率)',
    shortLabel: '5K+ 金币',
    weight: 0.26,
    accentColor: '#38bdf8',
    rewardType: 'coins',
    coinsBase: 5000,
  },
  {
    id: 'ws_potion_growth',
    index: 1,
    label: '2x 巨球暴涨药水 x1',
    shortLabel: '2x 膨胀',
    weight: 0.18,
    accentColor: '#0ea5e9',
    rewardType: 'potion',
    potionId: 'growth_2x',
    potionCount: 1,
  },
  {
    id: 'ws_robux_50',
    index: 2,
    label: '+50 体验 R$ 礼券',
    shortLabel: '+50 R$',
    weight: 0.15,
    accentColor: '#22c55e',
    rewardType: 'robux_tickets',
    robuxAmount: 50,
  },
  {
    id: 'ws_potion_coins',
    index: 3,
    label: '2x 金币狂潮药水 x1',
    shortLabel: '2x 金币',
    weight: 0.14,
    accentColor: '#f59e0b',
    rewardType: 'potion',
    potionId: 'coins_2x',
    potionCount: 1,
  },
  {
    id: 'ws_tickets_2',
    index: 4,
    label: '幸运转盘券 x2',
    shortLabel: '+2 转盘券',
    weight: 0.1,
    accentColor: '#a855f7',
    rewardType: 'spin_tickets',
    spinTickets: 2,
  },
  {
    id: 'ws_potion_luck',
    index: 5,
    label: '2x 极光幸运药水 x1',
    shortLabel: '2x 幸运',
    weight: 0.09,
    accentColor: '#10b981',
    rewardType: 'potion',
    potionId: 'luck_2x',
    potionCount: 1,
  },
  {
    id: 'ws_coins_jackpot',
    index: 6,
    label: '超级金元宝袋 (50,000 x 世界倍率)',
    shortLabel: '50K+ 暴富',
    weight: 0.06,
    accentColor: '#fbbf24',
    rewardType: 'coins',
    coinsBase: 50000,
  },
  {
    id: 'ws_grand_pet',
    index: 7,
    label: '转盘头奖 · 极光冰晶小恐龙',
    shortLabel: '极光恐龙!',
    weight: 0.02,
    accentColor: '#f43f5e',
    rewardType: 'species',
    speciesId: 'w1_dino',
    speciesMutation: 'aurora',
    isGrandPrize: true,
  },
];

/**
 * 6 枚正式版节日兑换码（大小写不敏感，持久化去重防重领）
 */
export const REDEEM_CODES_CONFIG: RedeemCodeConfig[] = [
  {
    code: 'XMAS2026',
    label: '2026 圣诞首发狂欢码',
    rewardSummary: '+5,000 金币 + 60 体验 R$ + 1 张转盘券',
    coins: 5000,
    robuxTickets: 60,
    spinTickets: 1,
  },
  {
    code: 'SNOWBALL',
    label: '暴风雪球加速码',
    rewardSummary: '+10,000 金币 + 2x 膨胀药水 x1',
    coins: 10000,
    potionIds: ['growth_2x'],
  },
  {
    code: 'FREEPET',
    label: '极光萌宠免费领',
    rewardSummary: '赠送【极光变异 · 雪地白狐】x1',
    speciesId: 'w1_snowfox',
    speciesMutation: 'aurora',
  },
  {
    code: 'LUCKYSPIN',
    label: '幸运转盘狂抽码',
    rewardSummary: '+3 张转盘券 + 2x 幸运药水 x1',
    spinTickets: 3,
    potionIds: ['luck_2x'],
  },
  {
    code: 'BOOST2X',
    label: '双倍增益体验包',
    rewardSummary: '2x 金币药水 x1 + 2x 幸运药水 x1',
    potionIds: ['coins_2x', 'luck_2x'],
  },
  {
    code: 'VIPGIFT',
    label: '荣耀启航尊享礼',
    rewardSummary: '+120 体验 R$ + 500 喂胖 EXP + 5,000 金币',
    coins: 5000,
    robuxTickets: 120,
    feastExp: 500,
  },
];

export const REDEEM_CODE_MAP: Record<string, RedeemCodeConfig> = Object.fromEntries(
  REDEEM_CODES_CONFIG.map((item) => [item.code.toUpperCase(), item])
);
