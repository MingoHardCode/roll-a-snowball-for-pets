import type {
  AchievementConfig,
  GameSettings,
  TitleConfig,
  TitleId,
} from '../shared/types';

/** 默认系统设置（旧存档升级时自动补齐） */
export const DEFAULT_GAME_SETTINGS: GameSettings = {
  bgmVolume: 0.45,
  sfxVolume: 0.75,
  particlesQuality: 'high',
  showOtherBalls: true,
  autoMeltMaxRarity: 'rare',
};

/** 全部可穿戴炫耀称号配置 */
export const TITLE_CONFIGS: Record<TitleId, TitleConfig> = {
  title_none: {
    id: 'title_none',
    label: '无称号',
    color: '#cbd5e1',
    bgColor: '#334155',
    description: '暂不佩戴头衔徽章',
  },
  title_icebreaker: {
    id: 'title_icebreaker',
    label: '❄️ 破冰先锋',
    color: '#e0f2fe',
    bgColor: '#0284c7',
    description: '完成 10 次基地炸球或突破脆冰墙',
  },
  title_bear_hunter: {
    id: 'title_bear_hunter',
    label: '🐻 抓熊大师',
    color: '#fef3c7',
    bgColor: '#d97706',
    description: '累计捕获 5 只偷货雪熊',
  },
  title_room_tycoon: {
    id: 'title_room_tycoon',
    label: '👑 房内首富',
    color: '#fef08a',
    bgColor: '#b45309',
    description: '累计赚取 1,000,000 Coins',
  },
  title_aurora_king: {
    id: 'title_aurora_king',
    label: '🔥 极光之王',
    color: '#ccfbf1',
    bgColor: '#0f766e',
    description: '触发全服活动消费或成功对 Boss 造成 30,000 伤害',
  },
  title_newyear_legend: {
    id: 'title_newyear_legend',
    label: '🎆 跨年传奇',
    color: '#ffe4e6',
    bgColor: '#be123c',
    description: '解锁 W4 跨年烟花金元宝城或完成 12 日签到终极大奖',
  },
  title_codex_master: {
    id: 'title_codex_master',
    label: '🌟 万兽图鉴王',
    color: '#fae8ff',
    bgColor: '#7e22ce',
    description: '收集 25 种以上不同动物图鉴',
  },
  title_prank_master: {
    id: 'title_prank_master',
    label: '整活大师',
    color: '#fef08a',
    bgColor: '#e11d48',
    description: '发现全部 8 个全图病毒式整活彩蛋',
  },
};

/**
 * 成就系统配置（每达成一项，永久提供全球金币加成并解锁对应炫耀称号）
 */
export const ACHIEVEMENT_LIST: AchievementConfig[] = [
  {
    id: 'ach_icebreaker',
    name: '雪球爆破手',
    description: '累计在皮纳塔圆盘炸球 10 次',
    metric: 'pop_count',
    targetValue: 10,
    rewardTitleId: 'title_icebreaker',
    globalCoinsBonusPct: 0.03,
    badgeText: '+3% 全局金币',
  },
  {
    id: 'ach_bear_hunter',
    name: '雪熊克星',
    description: '累计捕获 5 只偷货墨镜雪熊',
    metric: 'catch_thief_bear',
    targetValue: 5,
    rewardTitleId: 'title_bear_hunter',
    globalCoinsBonusPct: 0.05,
    badgeText: '+5% 全局金币',
  },
  {
    id: 'ach_room_tycoon',
    name: '百万圣诞大亨',
    description: '累计获得 1,000,000 Coins',
    metric: 'total_coins',
    targetValue: 1000000,
    rewardTitleId: 'title_room_tycoon',
    globalCoinsBonusPct: 0.06,
    badgeText: '+6% 全局金币',
  },
  {
    id: 'ach_aurora_king',
    name: '巨嘴 Boss 终结者',
    description: '累计对 50m 大嘴 Boss 造成 30,000 撞击伤害',
    metric: 'boss_damage',
    targetValue: 30000,
    rewardTitleId: 'title_aurora_king',
    globalCoinsBonusPct: 0.06,
    badgeText: '+6% 全局金币',
  },
  {
    id: 'ach_codex_master',
    name: '奇幻万兽收藏家',
    description: '累计点亮 25 种动物图鉴',
    metric: 'discover_species',
    targetValue: 25,
    rewardTitleId: 'title_codex_master',
    globalCoinsBonusPct: 0.08,
    badgeText: '+8% 全局金币',
  },
  {
    id: 'ach_newyear_legend',
    name: '四界制霸传说',
    description: '成功解锁全部 4 座主题世界（含 W4 跨年烟花城）',
    metric: 'unlock_world_count',
    targetValue: 4,
    rewardTitleId: 'title_newyear_legend',
    globalCoinsBonusPct: 0.1,
    badgeText: '+10% 全局金币',
  },
  {
    id: 'ach_star_forger',
    name: '三星璀璨大师',
    description: '累计完成 15 次 3 合 1 升星',
    metric: 'merge_count',
    targetValue: 15,
    rewardTitleId: 'title_icebreaker',
    globalCoinsBonusPct: 0.04,
    badgeText: '+4% 全局金币',
  },
  {
    id: 'ach_rebirth_pioneer',
    name: '圣诞树无损转生者',
    description: '完成至少 1 次圣诞树无损转生',
    metric: 'rebirth_count',
    targetValue: 1,
    rewardTitleId: 'title_aurora_king',
    globalCoinsBonusPct: 0.08,
    badgeText: '+8% 全局金币',
  },
  {
    id: 'ach_prank_master',
    name: '全图整活大师',
    description: '集齐全部 8 个病毒式整活彩蛋',
    metric: 'easter_egg_count',
    targetValue: 8,
    rewardTitleId: 'title_prank_master',
    globalCoinsBonusPct: 0.15,
    badgeText: '+15% 全局金币',
  },
];

export const ACHIEVEMENT_MAP: Record<string, AchievementConfig> = Object.fromEntries(
  ACHIEVEMENT_LIST.map((a) => [a.id, a])
);
