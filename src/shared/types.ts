/**
 * 《滚雪球粘万兽！圣诞多世界》 (Roll A Snowball For Pets! [🎄4 WORLDS])
 * 全项目强类型共享接口定义（与 Roblox Luau 数据结构 1:1 对齐）
 *
 * 注意：本文件仅包含纯 TypeScript 类型与接口，禁止引入 Three.js 或 DOM 运行时依赖，
 * 以便 Core / Systems / Art3D / VFX / UI / Tests 全模块无缝共用。
 */

// ============================================================================
// 1. 基础枚举与标识类型
// ============================================================================

/** 4 个拥有独立赛道/基地/图鉴的可游玩主世界 */
export type PlayableWorldId = 'w1' | 'w2' | 'w3' | 'w4';

/** 游戏全部区域 ID：4 个可切换主世界 + 1 个中央狂欢广场 */
export type WorldId = PlayableWorldId | 'plaza';

/** 10 套通用 Low-Poly 动物骨架标识（零新增骨骼复用 42 只全图鉴） */
export type PetSkeletonId =
  | 'penguin'
  | 'snowfox'
  | 'shiba'
  | 'reindeer'
  | 'polarbear'
  | 'sheep'
  | 'monkey'
  | 'dino'
  | 'yeti'
  | 'dragon';

/** 动物饰品挂载标识（供 artist-3d 按世界与物种挂件） */
export type PetAccessoryId =
  | 'scarf_red'
  | 'bell_collar'
  | 'gingerbread_bow'
  | 'santa_hat'
  | 'knit_beanie'
  | 'candy_cane'
  | 'ice_crown'
  | 'frost_horns'
  | 'surf_sunglasses'
  | 'straw_hat'
  | 'flower_lei'
  | 'coconut_drink'
  | 'snorkel_mask'
  | 'coral_crown'
  | 'cyber_visor'
  | 'astro_helmet'
  | 'neon_antenna'
  | 'holo_cape'
  | 'pixel_collar'
  | 'nebula_halo'
  | 'golden_bell'
  | 'red_lantern'
  | 'gold_ingot_hat'
  | 'firework_crown'
  | 'lion_dance_hood'
  | 'lucky_coin_collar'
  | 'dragon_pearl';

/** 稀有度分级 */
export type RarityTier = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'mythic';

/** 4 档变异类型 */
export type MutationType = 'normal' | 'gold' | 'aurora' | 'mega_rgb';

/** 5 档宠物喂胖体型（S -> Titan） */
export type SizeTier = 'S' | 'L' | 'XL' | 'Mega' | 'Titan';

/** 3 合 1 升星等级（0=无星, 1=★, 2=★★, 3=★★★宇宙满星） */
export type StarLevel = 0 | 1 | 2 | 3;

/** 雪球外观皮肤 ID */
export type BallSkinId =
  | 'snow_white'
  | 'beach_coconut'
  | 'cyber_blackhole'
  | 'aurora_nebula'
  | 'newyear_gold_firework';

/** V6.6 十字交叉 4 臂索引：0=North(-Z), 1=East(+X), 2=South(+Z), 3=West(-X) */
export type ArmIndex = 0 | 1 | 2 | 3;

/** V6.6 中央广场环形子区 */
export type HubSubzone = 'center_fountain' | 'inner_market' | 'boost_avenue';

/** V6.6 O(1) 三步空间分区 */
export type ZoneType =
  | 'hub'
  | 'boss_bridge'
  | 'boss_arena'
  | 'yard_zone_a'
  | 'yard_divider'
  | 'yard_zone_b'
  | 'apron'
  | 'track'
  | 'cloud_sea_oob';

/** V6.6 worldToArmLocal 坐标投影结果 */
export interface ArmLocalResult {
  zone: ZoneType;
  hubSubzone: HubSubzone | null;
  armIndex: ArmIndex | null;
  localForward: number;
  localLateral: number;
  radialDistance: number;
  halfWidth: number;
}

/** 宠物动画状态（供 artist-3d animatePet 使用） */
export type PetAnimMode = 'idle' | 'run' | 'stuck' | 'panic' | 'sleep' | 'slap' | 'trip';

/** V6.6 赛道宠物 3 种趣味行为性格 */
export type PetBehaviorType = 'timid_huddle' | 'fleeing_egg' | 'sleepy_slap';

/** V6.6 赛道 10 秒临时神庙跑酷道具 ID */
export type TrackPowerUpId = 'super_magnet' | 'turbo_rocket' | 'golden_fever';

/** V6.6 激活中的赛道限时道具状态 */
export interface ActiveTrackPowerUp {
  id: TrackPowerUpId;
  label: string;
  remainingSec: number;
  durationSec: number;
  color: string;
}

/** V6.6 回城 0.6s 神秘金蛋破壳高光事件 */
export interface MysteryEggRevealEvent {
  id: string;
  speciesId: string;
  displayName: string;
  rarity: RarityTier;
  mutation: MutationType;
  coinsBonus: number;
  isNewDiscovery: boolean;
}

/** 粒子画质等级 */
export type ParticlesQuality = 'low' | 'medium' | 'high';

/** V2 5 档圣诞荣耀阶梯 (0..4) */
export type PrestigeTier = 0 | 1 | 2 | 3 | 4;

/** 荣耀聊天昵称样式 */
export type PrestigeChatStyle =
  | 'normal'
  | 'gold_vip'
  | 'amber_lord'
  | 'aurora_gradient'
  | 'rainbow_sovereign';

/** 商店弹窗页签 ID */
export type ShopTabId = 'prestige' | 'passes' | 'events' | 'starter';

/** 升级弹窗页签 ID */
export type UpgradeTabId = 'snowball' | 'stamina' | 'tree';

/** 玩家运动姿态：广场纯步行逛展 vs 赛道/浮岛推球开滚 */
export type PlayerLocomotionMode = 'walking' | 'rolling';

/** 先爽后买免费限时体验券 ID */
export type TrialVoucherId = 'portable_beam' | 'super_magnet';

/** 正式版欢迎捏脸预设 ID */
export type AvatarPresetId =
  | 'classic_santa'
  | 'frost_elf'
  | 'ginger_chef'
  | 'tropical_surfer'
  | 'cyber_neon'
  | 'gold_vip';

/** 5 分钟增益药水 ID */
export type PotionId = 'coins_2x' | 'luck_2x' | 'growth_2x';

/** 可穿戴炫耀称号 ID */
export type TitleId =
  | 'title_none'
  | 'title_icebreaker'
  | 'title_bear_hunter'
  | 'title_room_tycoon'
  | 'title_aurora_king'
  | 'title_newyear_legend'
  | 'title_codex_master'
  | 'title_prank_master';

/** 8 大病毒式整活彩蛋 ID */
export type EasterEggId =
  | 'egg_do_not_press'
  | 'egg_dj_yeti'
  | 'egg_giant_duck'
  | 'egg_chimney_cannon'
  | 'egg_banana_slip'
  | 'egg_ufo_abduct'
  | 'egg_fortune_gong'
  | 'egg_developer_bench';

/** 基础三维坐标 / 向量 */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

// ============================================================================
// 2. 宠物与图鉴配置类型
// ============================================================================

/** 宠物视觉配色方案 */
export interface PetColorScheme {
  primary: string;
  secondary: string;
  accent: string;
  belly?: string;
  emissive?: string;
}

/** 单只宠物物种静态配置（40 只 4 世界图鉴 + 2 只特殊限定神兽 = 42 只） */
export interface PetSpecies {
  id: string;
  skeleton: PetSkeletonId;
  worldId: PlayableWorldId;
  displayName: string;
  englishName: string;
  rarity: RarityTier;
  /** 粘取所需的最小雪球直径（米 / studs） */
  minBallDiameter: number;
  /** 粘取该宠物后雪球增加的基础直径 */
  ballGrowthGain: number;
  /** 基础每秒产出 Coins/s（W1=1x, W2=6x, W3=48x, W4=300x） */
  baseCoinsPerSec: number;
  /** 野外刷新权重 */
  spawnWeight: number;
  /** 所属区域层级：0=安全内圈（Auto机可粘），1=中区，2=深区（需破墙/大球） */
  zoneTier: 0 | 1 | 2;
  colors: PetColorScheme;
  accessory: PetAccessoryId;
  /** 是否属于首充/签到限定（不计入基础 10 图鉴解锁门槛，但计入全图鉴） */
  isSpecial?: boolean;
}

/** 变异倍率与视觉定义 */
export interface MutationConfig {
  id: MutationType;
  label: string;
  englishLabel: string;
  multiplier: number;
  /** 基础抽取权重（会被 Pass D 2x 与极光派对 2x 放大非 normal 概率） */
  baseProbability: number;
  badgeColor: string;
}

/** 星级倍率定义 */
export interface StarConfig {
  star: StarLevel;
  label: string;
  multiplier: number;
  /** 满星（3星）时解锁的永久全世界全局金币加成（+0.05 = +5%） */
  globalMaxStarBonus: number;
}

/** 喂胖体型配置 */
export interface SizeTierConfig {
  tier: SizeTier;
  label: string;
  visualScale: number;
  coinsMultiplier: number;
  /** 达到该体型所需的累计喂养经验 */
  requiredExp: number;
  /** 是否需要 Pass D 才能突破至该体型（Titan 为 Pass D 专属炫耀） */
  requiresPassD: boolean;
}

/** 玩家实际拥有的单只宠物实例 */
export interface OwnedPet {
  uid: string;
  speciesId: string;
  mutation: MutationType;
  star: StarLevel;
  sizeTier: SizeTier;
  feedExp: number;
  isEquipped: boolean;
  /** 上阵展台槽位下标（0..maxSlots-1），未上阵为 null */
  equipSlotIndex: number | null;
  obtainedAt: number;
}

// ============================================================================
// 3. 世界与场景配置类型
// ============================================================================

/** 世界光照与天空盒参数 */
export interface WorldLightingConfig {
  skyTopColor: string;
  skyBottomColor: string;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  ambientColor: string;
  ambientIntensity: number;
  sunColor: string;
  sunIntensity: number;
  sunDirection: Vec3;
  groundColor: string;
}

/** 冰墙 / 透明分界水晶拱门配置 */
export interface IceWallGateConfig {
  id: string;
  position: Vec3;
  size: Vec3;
  /** 撞碎所需的最小球径（米） */
  requiredDiameter: number;
  label: string;
  color: string;
  /** V2 视觉类型：默认透明分界水晶拱门 */
  kind?: 'crystal_arch' | 'ice_wall';
}

/** 实体 3D 下一世界传送门配置 */
export interface WorldPortalConfig {
  id: string;
  targetWorldId: WorldId;
  position: Vec3;
  radius: number;
  label: string;
  accentColor: string;
}

/** 世界解锁门槛与图鉴折扣配置 */
export interface WorldUnlockRequirement {
  coinsCost: number;
  previousWorldId: PlayableWorldId | null;
  /** V2 金币主导解锁：设为 0，不再硬卡图鉴 */
  requiredCodexCount: number;
  /** 集齐指定前序图鉴数量后触发金币折扣（默认 8） */
  discountCodexCount?: number;
  /** 触发图鉴折扣后的减免比例（如 0.30 = 7 折） */
  codexDiscountRate?: number;
}

/** 加速斜坡 / 霓虹光门配置 */
export interface SpeedBoostZoneConfig {
  id: string;
  position: Vec3;
  size: Vec3;
  rotationY: number;
  speedMultiplier: number;
  durationSec: number;
  kind: 'snow_slope' | 'neon_gate' | 'dragon_ramp';
}

/** W2 椰林弹跳垫配置 */
export interface BouncePadConfig {
  id: string;
  position: Vec3;
  radius: number;
  launchHeight: number;
  stunRadius: number;
}

/** W4 跨年烟花炮台冲天弹射器配置 */
export interface FireworkLauncherConfig {
  id: string;
  position: Vec3;
  radius: number;
  launchHeight: number;
  speedBoostMultiplier: number;
  boostDurationSec: number;
  /** 触发烟花弹射后额外膨胀的球径 */
  bonusDiameterGain: number;
}

/** 区内可再生半宽脆障墙配置（两侧可绕行，达标球径撞碎享喷金+加速） */
export interface FragileWallConfig {
  id: string;
  position: Vec3;
  size: Vec3;
  requiredDiameter: number;
  label: string;
  color: string;
  boostDurationSec: number;
  boostMultiplier: number;
}

/** V4 广场北墙 5 座世界传送/起跑巨门配置 */
export interface NorthGateConfig {
  id: string;
  worldId: PlayableWorldId | 'w5_future';
  position: Vec3;
  label: string;
  accentColor: string;
  isStartArch?: boolean;
  isComingSoon?: boolean;
}

/** 浮岛免费物理回收盘与回大厅传送圈配置 */
export interface FloatingIslandPadConfig {
  recyclePadOffset: Vec3;
  recyclePadRadius: number;
  returnPortalOffset: Vec3;
  returnPortalRadius: number;
}

/** 基地槽位坐标配置（每岛 6 块基地，V4 28×28m 规整外环底座） */
export interface BasePlotLayout {
  slotIndex: number;
  origin: Vec3;
  facingAngleY: number;
  pinataPadOffset: Vec3;
  treeOffset: Vec3;
  sleighOffset: Vec3;
  offlineBallOffset: Vec3;
  championOffset: Vec3;
  snowballStationOffset: Vec3;
  /** 人物冲刺/体能靴升级台局部偏移（V4 新增，可选向后兼容） */
  staminaStationOffset?: Vec3;
  treeStationOffset: Vec3;
  /** 个人最高关生态拱门与空降发射炮局部偏移（位于基地前侧翼，不放屋后） */
  portalCannonOffset?: Vec3;
  /** V6.6 所在十字臂索引 (0..3) */
  armIndex?: ArmIndex;
  /** V6.6 Zone B L-3 开箱/转盘摊车局部偏移 */
  crateStationOffset?: Vec3;
  /** V6.6 Zone B L-4 世界解锁路牌局部偏移 */
  worldSignOffset?: Vec3;
  /** V6.6 Zone B R-3 VIP/商城摊车局部偏移 */
  vipEaselOffset?: Vec3;
  /** V6.6 Zone B L-2 启航/药水摊车局部偏移 */
  starterCartOffset?: Vec3;
}

/** 世界物理与规则微差参数 */
export interface WorldMechanicConfig {
  ballSkin: BallSkinId;
  /** 默认滚球速度倍率 */
  baseMoveSpeed: number;
  /** 斜坡/光门加速倍率（W1=1.5x, W3=2.0x, W4=2.2x） */
  boostSpeedMultiplier: number;
  /** 广域引力吸附加成（W3=+0.40 即 +40% 吸附半径） */
  gravityMagnetBonus: number;
  /** 潮汐周期（秒，仅 W2 为 90s，其余为 0） */
  tideCycleSeconds: number;
  /** 食物基础膨胀量 */
  foodDiameterGain: number;
}

/** 单个世界完整配置 */
export interface WorldZoneRange {
  minZ: number;
  maxZ: number;
}

/** 方案 1 主题世界解锁大门配置（全图仅保留 3 座大世界门：W2 / W3 / W4） */
export interface WorldUnlockGateConfig {
  worldId: PlayableWorldId;
  z: number;
  width: number;
  label: string;
  accentColor: string;
}

/** 单个世界完整配置 */
export interface WorldConfig {
  id: WorldId;
  name: string;
  englishName: string;
  subtitle: string;
  /** 方案 1 一体化无缝大世界：统一原点 {0, 0, 0} */
  center: Vec3;
  /** 区域 Z 轴区间（一体化向北贯通） */
  zRange: WorldZoneRange;
  /** 主题世界解锁大门（W1 与 Plaza 为 null） */
  unlockGate: WorldUnlockGateConfig | null;
  /** 赛道半长/半宽（用于边界与生成分布） */
  boundsHalfSize: Vec3;
  /** 玩家传送出生点（相对世界中心） */
  spawnOffset: Vec3;
  /** 产值基础倍率（W1=1, W2=6, W3=48, W4=300, plaza=1） */
  economyTierMultiplier: number;
  /** 解锁条件（W1 免费解锁，V2 金币主导 + 前序图鉴满额 7 折） */
  unlockRequirement: WorldUnlockRequirement;
  lighting: WorldLightingConfig;
  mechanics: WorldMechanicConfig;
  basePlots: BasePlotLayout[];
  iceWalls: IceWallGateConfig[];
  boostZones: SpeedBoostZoneConfig[];
  bouncePads: BouncePadConfig[];
  fireworkLaunchers: FireworkLauncherConfig[];
  /** 实体 3D 下一世界传送门列表 */
  worldPortals: WorldPortalConfig[];
  /** 是否为远距流式独立浮岛（W2/W3/W4 为 true，中心大厅+W1 为 false） */
  isFloatingIsland?: boolean;
  /** 传送/炸宠重生时的世界入口保底球径（米） */
  entryFloorDiameter?: number;
  /** 区内半宽可绕行可再生脆障墙列表 */
  fragileWalls?: FragileWallConfig[];
  /** 浮岛免费物理回收盘与回大厅传送圈配置 */
  islandPads?: FloatingIslandPadConfig;
  themeAccentColor: string;
}

/** 中央广场专项配置 */
export interface PlazaConfig {
  center: Vec3;
  campfirePosition: Vec3;
  campfireRadius: number;
  afkStackIntervalSec: number;
  afkPerStackBonus: number;
  afkMaxStacksFree: number;
  afkMaxStacksPassB: number;
  afkAirdropIntervalSec: number;
  bossPosition: Vec3;
  bossMaxHp: number;
  bossCycleSeconds: number;
  bossHeightMeters: number;
  topGifterStatuePosition: Vec3;
  /** 中央广场 3D Top-3 荣耀领奖台坐标 */
  podiumPosition: Vec3;
  /** V4 中央商业广场：西侧转盘+Pass 橱窗亭坐标 */
  shopWheelPosition: Vec3;
  /** V4 中央商业广场：东侧全服派对祭坛坐标 */
  partyAltarPosition: Vec3;
  /** V4 起跑分界线 Z 坐标 */
  startLineZ: number;
  /** 退回广场切换步行态的迟滞 Z 阈值 */
  hysteresisWalkZ: number;
  /** 跨过起跑线展开推球态的迟滞 Z 阈值 */
  hysteresisRollZ: number;
  /** 中轴红毯步行免费加速倍率 */
  boulevardSpeedMultiplier: number;
  /** 中轴红毯无阻通道半宽（米） */
  boulevardHalfWidth: number;
}

// ============================================================================
// 4. 升级、圣诞树、转生、任务、签到、成就与商业化配置类型
// ============================================================================

export type UpgradeId = 'initial_radius' | 'roll_growth' | 'move_speed' | 'stamina_boots';

/** 雪球基础属性升级曲线 */
export interface UpgradeCurveConfig {
  id: UpgradeId;
  name: string;
  description: string;
  maxLevel: number;
  baseCost: number;
  costGrowthFactor: number;
  baseValue: number;
  perLevelIncrement: number;
  unitLabel: string;
}

/** 圣诞树与无损转生配置 */
export interface TreeUpgradeConfig {
  maxLevel: number;
  baseUpgradeCost: number;
  costGrowthFactor: number;
  perLevelCoinsBonus: number;
  perLevelHeightGain: number;
  rebirthRequiredTreeLevel: number;
  rebirthGlobalCoinsBonus: number;
  rebirthExtraEquipSlots: number;
  baseEquipSlots: number;
}

/** 喂胖宠物经验与消耗配置 */
export interface FeedPetConfig {
  baseCoinsPerFeed: number;
  expPerFeed: number;
  autoMeltExpPerPet: number;
  autoMeltCoinsBase: number;
  maxInventoryCapacity: number;
}

/** 任务与成就统计指标 */
export type QuestMetric =
  | 'pop_count'
  | 'stick_pet_count'
  | 'catch_thief_bear'
  | 'tree_level'
  | 'merge_count'
  | 'discover_species'
  | 'unlock_world_count'
  | 'boss_damage'
  | 'feed_pet_count'
  | 'total_coins';

/** 任务奖励内容 */
export interface QuestReward {
  coins?: number;
  robuxTickets?: number;
  feastExp?: number;
  titleId?: TitleId;
}

/** 单条递进任务配置 */
export interface QuestConfig {
  id: string;
  order: number;
  category: 'starter' | 'growth' | 'mastery';
  title: string;
  description: string;
  metric: QuestMetric;
  targetValue: number;
  reward: QuestReward;
}

/** 12 日圣诞签到奖励类型 */
export type CalendarRewardType =
  | 'coins'
  | 'robux_tickets'
  | 'feast_exp'
  | 'rainbow_trail'
  | 'species';

/** 12 日圣诞签到单日配置 */
export interface CalendarDayConfig {
  day: number;
  title: string;
  subtitle: string;
  rewardType: CalendarRewardType;
  coinsAmount?: number;
  robuxAmount?: number;
  feastExpAmount?: number;
  speciesId?: string;
  speciesMutation?: MutationType;
  bonusTitleId?: TitleId;
  badgeText: string;
  isHighlight: boolean;
}

/** 称号配置 */
export interface TitleConfig {
  id: TitleId;
  label: string;
  color: string;
  bgColor: string;
  description: string;
}

/** 成就统计维度 */
export type AchievementMetric =
  | QuestMetric
  | 'max_star_species'
  | 'rebirth_count'
  | 'robux_spent'
  | 'easter_egg_count';

/** 成就配置 */
export interface AchievementConfig {
  id: string;
  name: string;
  description: string;
  metric: AchievementMetric;
  targetValue: number;
  rewardTitleId: TitleId;
  globalCoinsBonusPct: number;
  badgeText: string;
}

/** 玩家系统设置 */
export interface GameSettings {
  bgmVolume: number;
  sfxVolume: number;
  particlesQuality: ParticlesQuality;
  showOtherBalls: boolean;
  autoMeltMaxRarity: RarityTier;
  paidRandomItemsRestricted?: boolean;
}

export type PassId = 'pass_a' | 'pass_b' | 'pass_c' | 'pass_d' | 'pass_e';

export type DevProductId =
  | 'dev_gold_rain'
  | 'dev_aurora_party'
  | 'dev_wish_star'
  | 'dev_feast_meal';

export type ShopSkuId = 'starter_pack' | PassId | DevProductId;

/** 49 R$ 破冰首充配置 */
export interface StarterPackConfig {
  id: 'starter_pack';
  name: string;
  priceRobux: number;
  triggerAfterSec: number;
  bonusSpeciesId: string;
  initialDiameterBonusPct: number;
  badgeLabel: string;
}

/** 正交 5 Pass 数值定义 */
export interface PassConfig {
  id: PassId;
  code: 'A' | 'B' | 'C' | 'D' | 'E';
  name: string;
  englishName: string;
  priceRobux: number;
  tagline: string;
  highlights: string[];
  accentColor: string;
  effects: {
    initialDiameterBonusPct?: number;
    manualGrowthMultiplier?: number;
    magnetRadiusBonusPct?: number;
    thiefBearMultiplier?: number;
    noCooldownAutoSleigh?: boolean;
    autoSleighRatePct?: number;
    autoRollSpeedMultiplier?: number;
    afkCircleMaxBonusPct?: number;
    offlineCapHours?: number;
    globalCoinsMultiplier?: number;
    ballPetCapacityBonusPct?: number;
    extraEquipSlots?: number;
    batchMergeEnabled?: boolean;
    offlineStorageMultiplier?: number;
    mutationLuckMultiplier?: number;
    mergeJumpStarChance?: number;
    unlockTitanSize?: boolean;
    unlockAuroraSkin?: boolean;
    /** V4 P1 随身光束 & 0CD 瞬移特权 */
    portableBeamPop?: boolean;
    instantRecallTeleport?: boolean;
    hotStartDiameterPct?: number;
    dropCannonStunRadiusBonusPct?: number;
    /** V4 P2 超导自动捕获 & 双精灵无人机特权 */
    superMagnetDrones?: boolean;
    superMagnetRadiusBonusPct?: number;
    autoIslandLoopEnabled?: boolean;
  };
}

/** 全服共生与消耗型 Dev Product 配置 */
export interface DevProductConfig {
  id: DevProductId;
  name: string;
  englishName: string;
  priceRobux: number;
  isServerWide: boolean;
  durationSec: number;
  description: string;
  highlights: string[];
  accentColor: string;
}

/** V2 5 档圣诞荣耀阶梯配置（Prestige Tiers 0..4） */
export interface PrestigeTierConfig {
  tier: PrestigeTier;
  minRobuxSpent: number;
  name: string;
  englishName: string;
  accentColor: string;
  baseEvolutionLabel: string;
  sleighLabel: string;
  crownLabel: string;
  pedestalScale: number;
  paradePetCount: number;
  chatStyle: PrestigeChatStyle;
  globalCoinsBonus: number;
  petRateBonus: number;
  serverAuraBonus: number;
  bossDamageBonus: number;
}

/** 正式版欢迎角色捏脸预设配置 */
export interface AvatarPresetConfig {
  id: AvatarPresetId;
  name: string;
  skinColor: string;
  torsoColor: string;
  hatColor: string;
  accentColor: string;
  badgeText: string;
}

/** 5 分钟消耗增益药水配置 */
export interface PotionConfig {
  id: PotionId;
  name: string;
  description: string;
  durationSec: number;
  multiplier: number;
  accentColor: string;
  upsellPassId: PassId;
}

/** 8 档在线时长礼包配置 */
export interface PlaytimeRewardConfig {
  id: string;
  order: number;
  requiredSeconds: number;
  label: string;
  rewardSummary: string;
  coins?: number;
  robuxTickets?: number;
  spinTickets?: number;
  potionId?: PotionId;
  potionCount?: number;
  feastExp?: number;
  speciesId?: string;
  speciesMutation?: MutationType;
  /** V4 先爽后买限时体验券奖励（可选） */
  trialVoucherId?: TrialVoucherId;
  trialVoucherDurationSec?: number;
}

/** 8 扇区幸运大转盘配置 */
export interface WheelSectorConfig {
  id: string;
  index: number;
  label: string;
  shortLabel: string;
  weight: number;
  accentColor: string;
  rewardType: 'coins' | 'robux_tickets' | 'spin_tickets' | 'potion' | 'species';
  coinsBase?: number;
  robuxAmount?: number;
  spinTickets?: number;
  potionId?: PotionId;
  potionCount?: number;
  speciesId?: string;
  speciesMutation?: MutationType;
  isGrandPrize?: boolean;
}

/** 正式版节日兑换码配置 */
export interface RedeemCodeConfig {
  code: string;
  label: string;
  rewardSummary: string;
  coins?: number;
  robuxTickets?: number;
  spinTickets?: number;
  potionIds?: PotionId[];
  feastExp?: number;
  speciesId?: string;
  speciesMutation?: MutationType;
  /** V4 先爽后买限时体验券奖励（可选） */
  trialVoucherId?: TrialVoucherId;
  trialVoucherDurationSec?: number;
}

/** 新图鉴/史诗以上宠物高光发现事件 */
export interface DiscoveryHighlightEvent {
  id: string;
  speciesId: string;
  displayName: string;
  rarity: RarityTier;
  mutation: MutationType;
  isNewCodex: boolean;
  timestamp: number;
}

/** 大世界进度雷达邻居位置标记 */
export interface ContinentRadarNeighbor {
  id: string;
  displayName: string;
  z: number;
  progressPct: number;
  color: string;
}

/** 正式版 LiveOps 实时状态快照 */
export interface LiveOpsSnapshot {
  playtimeSeconds: number;
  claimedPlaytimeIds: string[];
  claimablePlaytimeCount: number;
  spinTickets: number;
  freeSpinCooldownSec: number;
  potionInventory: Record<PotionId, number>;
  activePotions: Record<PotionId, number>;
  redeemedCodes: string[];
  continentProgressPct: number;
  totalNotificationCount: number;
  continentRadar: ContinentRadarNeighbor[];
  lastDiscovery?: DiscoveryHighlightEvent;
  paidRandomItemsRestricted?: boolean;
}

// ============================================================================
// 5. 运行时存档与状态快照类型（Core <-> Systems <-> UI 核心契约）
// ============================================================================

/** 全服共享事件 ID */
export type ServerEventId =
  | 'gold_rain'
  | 'aurora_party'
  | 'wish_star'
  | 'boss_battle'
  | 'w2_tide';

/** 任务进度存档 */
export interface QuestProgressSave {
  claimedQuestIds: string[];
  stats: Record<QuestMetric, number>;
}

/** 12 日签到存档 */
export interface CalendarStateSave {
  claimedDays: number[];
  lastClaimDayTimestamp: number;
  unlockedRainbowTrail: boolean;
  /** 本地模拟天数推进（便于 12 日完整可体验） */
  dayIndex: number;
}

/** 持久化存档数据结构（向后兼容旧版存档迁移） */
export interface PlayerSaveData {
  version: number;
  coins: number;
  totalCoinsEarned: number;
  robuxBalance: number;
  totalRobuxSpent: number;
  currentWorld: WorldId;
  unlockedWorlds: PlayableWorldId[];
  pets: OwnedPet[];
  discoveredSpeciesIds: string[];
  maxStarSpeciesIds: string[];
  treeLevel: number;
  rebirthCount: number;
  upgrades: {
    initialRadiusLevel: number;
    rollGrowthLevel: number;
    moveSpeedLevel: number;
    /** V4 疾风冲刺靴等级（旧存档向后兼容，可选，默认 1） */
    staminaBootsLevel?: number;
  };
  ownedPasses: PassId[];
  starterPackPurchased: boolean;
  autoRollEnabled: boolean;
  autoMeltEnabled: boolean;
  muted: boolean;
  lastSaveTimestamp: number;
  firstPopCompleted: boolean;
  starterOfferShown: boolean;
  // Round 1 新增扩展字段（旧存档由 SaveManager 自动补齐默认值）
  quests: QuestProgressSave;
  calendar: CalendarStateSave;
  unlockedAchievementIds: string[];
  unlockedTitleIds: TitleId[];
  equippedTitle: TitleId;
  settings: GameSettings;
  /** V2 已感谢过的全服派对事件实例 ID（向后兼容旧存档，可选） */
  thankedEventIds?: string[];
  // Launch Edition 正式版 LiveOps 存档增量（向下兼容旧存档，可选）
  playerName?: string;
  avatarPresetId?: AvatarPresetId;
  playtimeSeconds?: number;
  claimedPlaytimeIds?: string[];
  spinTickets?: number;
  freeSpinNextAt?: number;
  potionInventory?: Record<PotionId, number>;
  activePotionEndsAt?: Record<PotionId, number>;
  redeemedCodes?: string[];
  // Art & Easter Egg v3.0 存档增量（向下兼容旧存档，可选）
  discoveredEasterEggIds?: EasterEggId[];
  // 100/100 浮岛与蹭车带飞架构存档增量（向下兼容旧存档，可选）
  trialPet?: TrialPetState | null;
  lastActiveIslandWorldId?: PlayableWorldId;
  /** V4 激活中的先爽后买限时体验券到期时间戳（毫秒，旧存档可选） */
  activeTrialVouchers?: Partial<Record<TrialVoucherId, number>>;
}

/** 跨级蹭车带飞赠送的限时试用神龙状态（服务端权威过期，不可合成/交易） */
export interface TrialPetState {
  speciesId: string;
  mutation: MutationType;
  sourceWorldId: PlayableWorldId;
  hostName: string;
  expiresAt: number;
}

/** 跨级蹭车同滚实时状态 */
export interface HitchhikeState {
  active: boolean;
  targetWorldId: PlayableWorldId | null;
  hostNeighborId: string | null;
  hostName: string | null;
  rewardCapMultiplier: number;
}

/** 整活彩蛋配置 */
export interface EasterEggConfig {
  id: EasterEggId;
  order: number;
  worldId: PlayableWorldId;
  position: Vec3;
  triggerRadius: number;
  title: string;
  hint: string;
  punchline: string;
  rewardSummary: string;
  rewardCoins: number;
  repeatCoins: number;
  rewardTickets?: number;
  rewardPotionId?: PotionId;
  rewardSpeciesId?: string;
  rewardSpeciesMutation?: MutationType;
  bonusDiameterGain?: number;
  rewardRobuxTickets?: number;
  bigHeadDurationSec?: number;
  cooldownSec: number;
  accentColor: string;
}

/** 彩蛋触发高光播报事件 */
export interface EasterEggHighlightEvent {
  id: EasterEggId;
  title: string;
  punchline: string;
  rewardSummary: string;
  isFirstDiscovery: boolean;
  timestamp: number;
  accentColor: string;
}

/** 彩蛋实时状态快照 */
export interface EasterEggSnapshot {
  discoveredIds: EasterEggId[];
  totalCount: number;
  bigHeadRemainingSec: number;
  lastTriggeredEgg?: EasterEggHighlightEvent;
}

/** V2 Sticky Fever 8 秒连粘暴走状态 */
export interface FeverState {
  active: boolean;
  chargePct: number;
  comboCount: number;
  remainingSec: number;
  durationSec: number;
}

/** V2 HUD【下一步目标】智能引导类型 */
export type NextGoalActionType =
  | 'pop'
  | 'upgrade_snowball'
  | 'upgrade_tree'
  | 'rebirth'
  | 'unlock_world'
  | 'roll';

/** V2 HUD【下一步目标】结构 */
export interface NextGoalInfo {
  text: string;
  actionType: NextGoalActionType;
  targetWorldId?: PlayableWorldId;
  focusTab?: UpgradeTabId;
}

/** 当前玩家滚球实时状态 */
export interface SnowballState {
  diameter: number;
  radius: number;
  stuckPetCount: number;
  maxStickCapacity: number;
  stuckFoodCount: number;
  hasStuckThiefBear: boolean;
  boostRemainingSec: number;
  sprintCooldownSec: number;
  isAutoRolling: boolean;
  isNearHomePad: boolean;
  skinId: BallSkinId;
  fever: FeverState;
  /** V4 玩家当前运动姿态（广场纯步行 vs 赛道/浮岛推球） */
  locomotionMode: PlayerLocomotionMode;
  /** V5 健身区热身疾跑剩余秒数 */
  fitnessWarmupRemainingSec?: number;
  /** V6.6 10 档 L-1 SIZE 当前单趟最大雪球直径上限 (m) */
  maxSizeCap?: number;
  /** V6.6 雪球是否已滚至当前上限 (MAX! 返程加速+余量爆金) */
  isMaxCharged?: boolean;
  /** V6.6 滚烫连击倍率 (1 / 2 / 3) */
  heatMultiplier?: 1 | 2 | 3;
  /** V6.6 滚烫连击计数 */
  heatComboCount?: number;
  /** V6.6 滚烫连击剩余保鲜秒数 */
  heatRemainingSec?: number;
  /** V6.6 长按保龄球蓄力猛冲进度 (0..1) */
  dashChargePct?: number;
  /** V6.6 当前激活中的赛道限时跑酷道具 */
  activePowerUps?: ActiveTrackPowerUp[];
  /** V6.6 球上粘附的未破壳神秘金蛋数量 */
  stuckMysteryEggCount?: number;
  /** V6.6 当前所在十字臂索引 */
  armIndex?: ArmIndex | null;
  /** V6.6 雪球外观进化环阶 (1..4) */
  sizeRingTier?: 1 | 2 | 3 | 4;
}

/** 底座雪橇发车状态 */
export interface SleighState {
  pendingCoins: number;
  pendingGiftCount: number;
  autoCooldownRemainingSec: number;
  autoCooldownTotalSec: number;
  isSleighOut: boolean;
}

/** 偷货雪熊事件状态 */
export interface ThiefBearState {
  active: boolean;
  worldId: PlayableWorldId;
  position: Vec3;
  clicksRemaining: number;
  rewardCoins: number;
  remainingSec: number;
}

/** 中央广场 50m 大嘴 Boss 战状态 */
export interface BossState {
  active: boolean;
  hp: number;
  maxHp: number;
  nextSpawnInSec: number;
  remainingSec: number;
  participantsCount: number;
  playerContributionPct: number;
}

/** 离线巨型雪球皮纳塔状态 */
export interface OfflinePinataState {
  offlineSeconds: number;
  cappedHours: number;
  accumulatedCoins: number;
  ballDiameter: number;
  bonusSpeciesId?: string;
  bonusMutation?: MutationType;
}

/** 正在进行中的全服事件 */
export interface ActiveServerEventState {
  id: ServerEventId;
  label: string;
  triggeredBy: string;
  remainingSec: number;
  totalSec: number;
  eventInstanceId?: string;
  buyerPrestigeTier?: PrestigeTier;
  colossusHeightMeters?: number;
  thanksCount?: number;
  playerThanked?: boolean;
}

/** 邻居基地展示神兽条目（用于 6 人神兽炫耀大道与偷看邻居面板） */
export interface NeighborShowcasePet {
  speciesId: string;
  mutation: MutationType;
  star: StarLevel;
  sizeTier: SizeTier;
  coinsPerSec: number;
}

/** 同房 5 名 AI 邻居的状态摘要（防鬼服 + 4 页签排行榜 + 广场 Top-3 3D 领奖台 + 基地神兽炫耀大道） */
export interface NeighborSnapshot {
  id: string;
  displayName: string;
  avatarColor: string;
  slotIndex: number;
  currentWorld: WorldId;
  coins: number;
  coinsPerSec: number;
  treeLevel: number;
  ballDiameter: number;
  totalRobuxSpent: number;
  equippedTitle: TitleId;
  hasVipPass: boolean;
  prestigeTier: PrestigeTier;
  bestPetSpeciesId: string;
  bestPetMutation: MutationType;
  bestPetSizeTier: SizeTier;
  showcasePets: NeighborShowcasePet[];
  isTopGifter: boolean;
}

/** 任务 UI 快照条目 */
export interface QuestSnapshotItem {
  config: QuestConfig;
  currentValue: number;
  completed: boolean;
  claimed: boolean;
}

/** 签到 UI 快照 */
export interface CalendarSnapshot {
  claimedDays: number[];
  unlockedDayCount: number;
  canClaimToday: boolean;
  nextUnlockInSec: number;
  unlockedRainbowTrail: boolean;
  catchUpCostRobux: number;
}

/** 成就 UI 快照条目 */
export interface AchievementSnapshotItem {
  config: AchievementConfig;
  currentValue: number;
  unlocked: boolean;
}

/** 左上角 Roblox 风格聊天消息 */
export interface ChatMessage {
  id: string;
  sender: string;
  senderColor: string;
  text: string;
  kind: 'system' | 'player' | 'ai' | 'event';
  timestamp: number;
  prestigeTier?: PrestigeTier;
}

/** 3D 空间 / 屏幕漂浮跳字事件 */
export interface FloatingPopupEvent {
  id: string;
  text: string;
  color: string;
  worldPosition?: Vec3;
  scale?: number;
  isCritical?: boolean;
}

/** 回家砸靶盘结算恭喜获得弹窗项 */
export interface CashoutRewardItem {
  speciesId: string;
  displayName: string;
  rarity: RarityTier;
  mutation: MutationType;
  coinsPerSec: number;
  isFromMysteryEgg: boolean;
  isNewDiscovery: boolean;
  count: number;
}

/** 回家砸靶盘结算恭喜获得弹窗总览 */
export interface CashoutRewardSummary {
  id: string;
  totalCoins: number;
  heatMultiplier: 1 | 2 | 3;
  feverActive: boolean;
  foodCount: number;
  items: CashoutRewardItem[];
  mergedCount: number;
  canAffordSizeUpgrade: boolean;
  nextSizeLevel: number;
  nextSizeCost: number;
  nextSizeCap: number;
}

/** 弹窗标识 */
export type ModalId =
  | 'none'
  | 'shop'
  | 'pets'
  | 'worlds'
  | 'upgrades'
  | 'starter_pack'
  | 'offline_pinata'
  | 'boss_reward'
  | 'cashout_reward'
  | 'quests'
  | 'calendar'
  | 'settings'
  | 'leaderboard'
  | 'inspect_neighbor'
  | 'playtime'
  | 'wheel'
  | 'codes';

/** UI 渲染所需的完整节流状态快照 */
export interface GameStateSnapshot {
  save: PlayerSaveData;
  coinsPerSec: number;
  globalMultiplier: number;
  maxEquipSlots: number;
  inventoryCapacity: number;
  snowball: SnowballState;
  sleigh: SleighState;
  thiefBear: ThiefBearState;
  boss: BossState;
  afkCircle: {
    inCircle: boolean;
    stacks: number;
    maxStacks: number;
    bonusPct: number;
    nextAirdropInSec: number;
  };
  activeEvents: ActiveServerEventState[];
  neighbors: NeighborSnapshot[];
  chatMessages: ChatMessage[];
  worldCodexProgress: Record<PlayableWorldId, { discovered: number; total: number }>;
  treeHeightMeters: number;
  pendingStarterOffer: boolean;
  pendingOfflinePinata: OfflinePinataState | null;
  topGifterName: string;
  w2TideCountdownSec: number;
  mergeableGroupCount: number;
  // Round 1 新增快照字段
  quests: QuestSnapshotItem[];
  claimableQuestCount: number;
  calendar: CalendarSnapshot;
  achievements: AchievementSnapshotItem[];
  achievementGlobalBonusPct: number;
  playerBestPet: {
    speciesId: string;
    mutation: MutationType;
    sizeTier: SizeTier;
  } | null;
  // V2 终极重构新增快照字段
  fever: FeverState;
  prestigeTier: PrestigeTier;
  roomServerAuraPct: number;
  hasUpgradeableAction: boolean;
  nextGoal: NextGoalInfo;
  worldUnlockCosts: Record<
    PlayableWorldId,
    { baseCost: number; effectiveCost: number; discountActive: boolean }
  >;
  // Launch Edition 正式版快照字段
  hasEnteredGame: boolean;
  playerName: string;
  avatarPresetId: AvatarPresetId;
  liveops: LiveOpsSnapshot;
  // Art & Easter Egg v3.0 快照字段
  easterEggs: EasterEggSnapshot;
  // 100/100 浮岛、原地光束与跨级蹭车快照字段
  hitchhike: HitchhikeState;
  trialPetRemainingSec: number;
  activeTrialPet: TrialPetState | null;
  lastActiveIslandWorldId: PlayableWorldId;
  isOnFloatingIsland: boolean;
  canLaunchFrontline: boolean;
  frontlineWorldId: PlayableWorldId;
  /** V4 随身光束/瞬移 & 超导自动捕获实时可用权与体验券剩余秒数 */
  hasPortableBeamAccess: boolean;
  hasSuperMagnetAccess: boolean;
  trialVouchersRemainingSec: Record<TrialVoucherId, number>;
  /** V6.6 回城 0.6s 神秘金蛋破壳高光提示（非阻塞顶部横幅） */
  latestEggReveal?: MysteryEggRevealEvent | null;
}

// ============================================================================
// 6. UI -> Core/Systems 交互回调契约
// ============================================================================

/** 全部前端交互动作回调（由 GameEngine 实现并注入 UIManager） */
export interface UIActionCallbacks {
  // --- 移动与核心操作 ---
  onSprint: () => void;
  onDashPress?: () => void;
  onDashRelease?: () => void;
  onToggleAutoRoll: () => void;
  onRecallAndPop: () => void;
  onManualDispatchSleigh: () => void;
  onClickThiefBear: () => void;
  onKickOfflinePinata: () => void;

  // --- 世界传送与广场 ---
  onSwitchWorld: (worldId: WorldId) => void;
  onUnlockWorld: (worldId: PlayableWorldId) => boolean;
  onSummonOrJoinBoss: () => void;
  onVisitNeighborBase: (neighborId: string) => void;
  onInspectNeighbor?: (neighborId: string) => void;

  // --- 宠物管理、3合1与喂胖 ---
  onEquipPet: (petUid: string) => void;
  onUnequipPet: (petUid: string) => void;
  onAutoEquipBest: () => void;
  onMergePetThreeToOne: (speciesId: string, mutation: MutationType, star: StarLevel) => boolean;
  onBatchMergeAll: () => number;
  onFeedPet: (petUid: string) => boolean;
  onMeltPet: (petUid: string) => boolean;
  onToggleAutoMelt: () => void;

  // --- 雪球升级与圣诞树转生 ---
  onBuySnowballUpgrade: (upgradeId: UpgradeId) => boolean;
  onUpgradeTree: () => boolean;
  onRebirthTree: () => boolean;

  // --- 任务、12日签到、成就称号与系统设置 (Round 1 新增) ---
  onClaimQuest: (questId: string) => boolean;
  onClaimAllQuests: () => number;
  onClaimCalendarDay: (day: number, useCatchUp?: boolean) => boolean;
  onUnlockNextCalendarDay?: () => void;
  onEquipTitle: (titleId: TitleId) => void;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
  onUnlockAllWorldsPreview?: () => void;
  onResetSave: () => void;

  // --- 商业化与模拟 Robux 体验 ---
  onBuySku: (skuId: ShopSkuId) => boolean;
  onGrantTestRobux: (amount: number) => void;
  onDismissStarterOffer: () => void;
  onThankServerEvent?: () => void;

  // --- 系统与社交 ---
  onToggleMute: () => void;
  onSendChat: (text: string) => void;

  // --- Launch Edition 正式版 LiveOps 回调 ---
  onConfirmStartProfile: (playerName: string, presetId: AvatarPresetId) => void;
  onClaimPlaytimeReward: (tierId: string) => { ok: boolean; message: string };
  onSpinWheel: (mode: 'free' | 'ticket' | 'robux' | 'robux_10') => {
    ok: boolean;
    sectorIndex?: number;
    sectorId?: string;
    rewardSummary?: string;
    message: string;
    batchResults?: Array<{
      sectorIndex: number;
      sectorId: string;
      shortLabel: string;
      rewardSummary: string;
      isGrandPrize?: boolean;
    }>;
  };
  onUsePotion: (potionId: PotionId) => { ok: boolean; message: string };
  onRedeemCode: (code: string) => { ok: boolean; message: string; rewardSummary?: string };
  onDismissDiscovery: () => void;

  // --- Art & Easter Egg v3.0 彩蛋回调 ---
  onTriggerEasterEgg?: (eggId: EasterEggId) => void;
  onDismissEasterEggBanner?: () => void;

  // --- 100/100 浮岛空降与跨级蹭车回调 ---
  onReturnToHub?: () => void;
  onLaunchFrontline?: (worldId?: PlayableWorldId) => void;
  onHitchhikeNeighbor?: (neighborId: string) => void;
  onHitchhikeWorld?: (worldId: PlayableWorldId, hostName?: string) => void;
  /** V4 免费防卡死/读条回城兜底回调 */
  onUnstuckToHub?: () => void;
}
