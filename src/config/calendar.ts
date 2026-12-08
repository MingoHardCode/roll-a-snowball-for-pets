import type { CalendarDayConfig } from '../shared/types';

/** 补签单日花费（模拟体验 R$） */
export const CALENDAR_CATCH_UP_COST_ROBUX = 29;

/** 每日自动推进或离线跨天秒数（默认 12 小时解锁新一天，且支持日历内一键测试推进/补签） */
export const CALENDAR_DAY_INTERVAL_SEC = 43200;

/**
 * 12 日圣诞签到日历配置
 * 亮点节点：
 * - Day 3：永久解锁【🌈 彩虹拖尾特效】
 * - Day 7：极光变异【雪地白狐】(4x 产速)
 * - Day 12：绝版神话【星云冰龙】+ 炫耀称号【🎆跨年传奇】
 */
export const CALENDAR_DAYS_CONFIG: CalendarDayConfig[] = [
  {
    day: 1,
    title: '圣诞启程金币礼',
    subtitle: '+2,500 Coins 起步资金',
    rewardType: 'coins',
    coinsAmount: 2500,
    badgeText: 'D1',
    isHighlight: false,
  },
  {
    day: 2,
    title: '节日体验 Robux 券',
    subtitle: '+100 R$ 体验钱包',
    rewardType: 'robux_tickets',
    robuxAmount: 100,
    badgeText: 'D2',
    isHighlight: false,
  },
  {
    day: 3,
    title: '彩虹雪球拖尾特效',
    subtitle: '滚球永久飘洒炫彩极光拖尾！',
    rewardType: 'rainbow_trail',
    badgeText: 'D3 大奖',
    isHighlight: true,
  },
  {
    day: 4,
    title: '雪橇满载金币袋',
    subtitle: '+15,000 Coins 加速解锁海岛',
    rewardType: 'coins',
    coinsAmount: 15000,
    badgeText: 'D4',
    isHighlight: false,
  },
  {
    day: 5,
    title: '精灵 Robux 惊喜红包',
    subtitle: '+150 R$ 体验钱包',
    rewardType: 'robux_tickets',
    robuxAmount: 150,
    badgeText: 'D5',
    isHighlight: false,
  },
  {
    day: 6,
    title: '神兽超级饱腹餐',
    subtitle: '全出战宠立刻 +500 喂胖 EXP',
    rewardType: 'feast_exp',
    feastExpAmount: 500,
    badgeText: 'D6',
    isHighlight: false,
  },
  {
    day: 7,
    title: '极光变异 · 雪地白狐',
    subtitle: '直接入库 4x 极光变异雪狐！',
    rewardType: 'species',
    speciesId: 'w1_snowfox',
    speciesMutation: 'aurora',
    badgeText: 'D7 神兽',
    isHighlight: true,
  },
  {
    day: 8,
    title: '海岛金贝壳宝箱',
    subtitle: '+120,000 Coins',
    rewardType: 'coins',
    coinsAmount: 120000,
    badgeText: 'D8',
    isHighlight: false,
  },
  {
    day: 9,
    title: '圣诞老人 Robux 赠礼',
    subtitle: '+200 R$ 体验钱包',
    rewardType: 'robux_tickets',
    robuxAmount: 200,
    badgeText: 'D9',
    isHighlight: false,
  },
  {
    day: 10,
    title: '巨神冲刺能量宴',
    subtitle: '全出战宠立刻 +1,200 喂胖 EXP',
    rewardType: 'feast_exp',
    feastExpAmount: 1200,
    badgeText: 'D10',
    isHighlight: false,
  },
  {
    day: 11,
    title: '跨年烟花基金箱',
    subtitle: '+2,500,000 Coins 冲刺宇宙/烟花城',
    rewardType: 'coins',
    coinsAmount: 2500000,
    badgeText: 'D11',
    isHighlight: false,
  },
  {
    day: 12,
    title: '绝版神话·星云冰龙',
    subtitle: '极光星云冰龙 + 绝版【跨年传奇】称号！',
    rewardType: 'species',
    speciesId: 'calendar_nebula_dragon',
    speciesMutation: 'aurora',
    bonusTitleId: 'title_newyear_legend',
    badgeText: 'D12 终极绝版',
    isHighlight: true,
  },
];
