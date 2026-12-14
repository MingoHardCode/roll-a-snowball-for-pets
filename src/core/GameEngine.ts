import * as THREE from 'three';
import { armLocalToWorld, worldToArmLocal } from '../shared/ArmCoordinateUtil';
import type {
  ActiveServerEventState,
  AvatarPresetId,
  BallSkinId,
  CashoutRewardItem,
  CashoutRewardSummary,
  ChatMessage,
  EasterEggId,
  GameSettings,
  GameStateSnapshot,
  HitchhikeState,
  MutationType,
  MysteryEggRevealEvent,
  NeighborShowcasePet,
  PetSpecies,
  PlayableWorldId,
  PlayerSaveData,
  PotionId,
  PrestigeTier,
  RarityTier,
  ServerEventId,
  ShopSkuId,
  SizeTier,
  StarLevel,
  TitleId,
  TrialVoucherId,
  UIActionCallbacks,
  UpgradeId,
  Vec3,
  WorldId,
} from '../shared/types';
import { TITLE_CONFIGS } from '../config/achievements';
import { EASTER_EGG_CONFIGS, getEasterEggConfig } from '../config/easterEggs';
import { AVATAR_PRESET_MAP } from '../config/liveops';
import { MUTATION_CONFIGS, getPetSpecies, getSpeciesByWorld, rollMutation } from '../config/pets';
import { PASS_CONFIGS, PRESTIGE_TIERS_CONFIG } from '../config/shop';
import {
  SNOWBALL_UPGRADES,
  getSnowballMaxCap,
  getTreeHeightMeters,
  getTreeUpgradeCost,
  getUpgradeCost,
} from '../config/upgrades';
import {
  HOME_BASE_PLOTS,
  PLAZA_CONFIG,
  WORLDS_CONFIG,
  getWorldIdForPosition,
} from '../config/worlds';
import {
  animateAvatar,
  animatePet,
  animateThiefBear,
  attachReadabilityRing,
  createBlockyAvatar,
  createMysteryEggCritterMesh,
  createPetMeshById,
  createRibbonTrapCage,
  createThiefSnowBear,
  createTrackPowerUpMesh,
  disposeObject3DTree,
  getPrestigeFollowerOffsets,
  setAvatarPrestige,
  setBigHeadMode,
  setReadabilityRingState,
  SnowballMesh,
  updateAvatarAppearance,
  WorldBuilder,
  type Top3PodiumEntry,
  type UnifiedWorldHandle,
} from '../art3d';
import {
  AchievementManager,
  CalendarManager,
  EasterEggManager,
  EconomyManager,
  EventManager,
  FarmManager,
  LiveOpsManager,
  MonetizationManager,
  PetManager,
  QuestManager,
} from '../systems';
import { JuiceEffects, ParticleSystem, SoundEngine } from '../vfx';
import { UIManager } from '../ui/UIManager';
import { AIAgentsManager, type BasePlotVisualAdapter } from './AIAgents';
import { InputManager } from './InputManager';
import { SaveManager } from './SaveManager';
import {
  SnowballController,
  type PetVisualAdapter,
  type SnowballVisualAdapter,
} from './SnowballController';
import { TutorialGuide } from './TutorialGuide';
import { WorldManager } from './WorldManager';

const MAX_CHAT_HISTORY = 45;

function createSnowballVisualAdapter(skinId: BallSkinId): SnowballVisualAdapter {
  const sbMesh = new SnowballMesh(skinId, 0.5);
  return {
    root: sbMesh.root,
    shell: sbMesh.spinGroup,
    setDiameter(diameter: number) {
      sbMesh.setRadius(diameter * 0.5);
    },
    setSkin(nextSkin) {
      sbMesh.setSkin(nextSkin);
    },
    setOpacity(opacity: number) {
      sbMesh.setOpacity(opacity);
    },
    addPetAttachment(mesh, normal) {
      return sbMesh.addAttachment(mesh, normal);
    },
    clearPetAttachments() {
      sbMesh.clearAttachments();
    },
    updateVisual(dt, isBoosting) {
      sbMesh.update(dt, isBoosting);
    },
    setLocomotionMode(mode) {
      sbMesh.setLocomotionMode(mode);
    },
  };
}

function formatShortCoins(n: number): string {
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return `${Math.round(n)}`;
}

/**
 * 全项目核心游戏总控引擎（V2 终极版）：
 * 串联 Core / Systems / Art3D / VFX-Audio / UI，驱动 60 FPS 主循环、Sticky Fever 8s 暴走、
 * 80ms Hitstop 破拱门喷金、双 3D 升级台、实体 3D 世界传送门、5 档荣耀阶梯与天空黄金巨像。
 */
export class GameEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly uiRoot: HTMLElement;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly ambientLight: THREE.HemisphereLight;
  private readonly sunLight: THREE.DirectionalLight;

  private readonly saveManager: SaveManager;
  private readonly save: PlayerSaveData;

  private readonly economy: EconomyManager;
  private readonly pets: PetManager;
  private readonly farm: FarmManager;
  private readonly events: EventManager;
  private readonly monetization: MonetizationManager;
  private readonly quests: QuestManager;
  private readonly calendar: CalendarManager;
  private readonly achievements: AchievementManager;
  private readonly liveops: LiveOpsManager;
  private readonly easterEggs: EasterEggManager;

  private readonly input: InputManager;
  private readonly worldManager: WorldManager;
  private readonly unifiedWorld: UnifiedWorldHandle;
  private readonly playerSnowballMesh: SnowballMesh;
  private readonly snowball: SnowballController;
  private readonly tutorialGuide: TutorialGuide;
  private readonly playerAvatar: THREE.Group;
  private readonly thiefBearMesh: THREE.Group;
  private readonly thiefCageMesh: THREE.Group;
  private thiefCageTimer = 0;

  // 1~4 只冠军神兽随行巡游网格缓存
  private readonly paradeGroup = new THREE.Group();
  private paradePets: Array<{ mesh: THREE.Object3D; currentPos: THREE.Vector3 }> = [];
  private paradeSignature = '';

  private readonly aiAgents: AIAgentsManager;
  private readonly particles: ParticleSystem;
  private readonly sound: SoundEngine;
  private readonly juice: JuiceEffects;
  private readonly uiCallbacks: UIActionCallbacks;
  private readonly ui: UIManager;

  private readonly chatMessages: ChatMessage[] = [];
  private chatSeq = 1;

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();

  private readonly camLookTarget = new THREE.Vector3();
  private readonly tmpCamTarget = new THREE.Vector3();
  private readonly camDesiredPos = new THREE.Vector3();
  private readonly prevBallPos = new THREE.Vector3();

  private rafId = 0;
  private lastFrameMs = 0;
  private elapsedSessionSec = 0;
  private enteredElapsedSec = 0;
  private hasEnteredGame = false;
  private autoSaveTimer = 0;
  private baseSyncTimer = 0;
  private modifierSyncTimer = 0;
  private eventParticleTimer = 0;
  private stationProximityCooldown = 0;
  private fitnessWarmupDwellSec = 0;
  private launchCannonDwellSec = 0;
  private launchCannonCooldownSec = 0;
  private frontlineCannonGuideSec = 0;
  private neighborPortalDwellSec = 0;
  private neighborPortalTargetId: string | null = null;
  private starterShownToast = false;
  private fullBallHintShown = false;
  private lastNearbyNeighborId: string | null = null;
  private lastBigHeadActive = false;
  private lastHadTrialPet = false;
  private readonly eggProximityUntil: Partial<Record<EasterEggId, number>> = {};
  private latestEggReveal: MysteryEggRevealEvent | null = null;
  private latestEggRevealRemainingSec = 0;
  private eggRevealSeq = 1;
  private pendingEggReveals: Array<{
    delaySec: number;
    event: MysteryEggRevealEvent;
    pos: Vec3;
    accentColor: string;
    isRare: boolean;
  }> = [];
  private dashChargeSoundCooldownSec = 0;
  private avatarHeadingRad = Math.PI;
  private currentBackOffset = 0;
  private smoothCamDist = 24;
  private cashoutModalSeq = 1;
  private hitchhikeState: HitchhikeState = {
    active: false,
    targetWorldId: null,
    hostNeighborId: null,
    hostName: null,
    rewardCapMultiplier: 1,
  };
  private dropCannonFlight: {
    targetWorldId: PlayableWorldId;
    elapsed: number;
    duration: number;
    switchedAtMidpoint: boolean;
    burstCount: number;
    startX: number;
    startZ: number;
    endX: number;
    endZ: number;
  } | null = null;
  private activeEggStunt:
    | {
        kind: 'cannon';
        elapsed: number;
        duration: number;
        startX: number;
        startZ: number;
        endX: number;
        endZ: number;
      }
    | {
        kind: 'ufo';
        elapsed: number;
        duration: number;
      }
    | null = null;
  private disposed = false;

  private readonly onResizeBound: () => void;
  private readonly onBeforeUnloadBound: () => void;
  private readonly onCanvasClickBound: (e: MouseEvent) => void;

  constructor(canvas: HTMLCanvasElement, uiRoot: HTMLElement) {
    this.canvas = canvas;
    this.uiRoot = uiRoot;

    // 1. 初始化 Three.js 渲染管线
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      62,
      Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight),
      0.5,
      980
    );

    this.ambientLight = new THREE.HemisphereLight('#d9f0ff', '#f3f9ff', 0.85);
    this.scene.add(this.ambientLight);

    this.sunLight = new THREE.DirectionalLight('#fff2d6', 1.35);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 420;
    this.sunLight.shadow.camera.left = -165;
    this.sunLight.shadow.camera.right = 165;
    this.sunLight.shadow.camera.top = 165;
    this.sunLight.shadow.camera.bottom = -165;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // 2. 初始化存档与经济/宠物/农场/事件/商业化/任务/签到/成就系统
    this.saveManager = new SaveManager();
    this.save = this.saveManager.load();

    this.economy = new EconomyManager(this.save);
    this.pets = new PetManager(this.save, this.economy);
    this.farm = new FarmManager(this.save, this.economy);
    this.farm.setPetManager(this.pets);
    this.events = new EventManager(this.save, this.economy, this.pets);
    this.quests = new QuestManager(this.save, this.economy, this.pets);
    this.calendar = new CalendarManager(this.save, this.economy, this.pets);
    this.achievements = new AchievementManager(this.save, this.quests);
    this.monetization = new MonetizationManager(
      this.save,
      this.pets,
      this.farm,
      this.events
    );
    this.liveops = new LiveOpsManager(this.save, this.economy, this.pets);
    this.easterEggs = new EasterEggManager(
      this.save,
      this.economy,
      this.pets,
      this.liveops,
      this.achievements
    );

    // 3. 初始化 VFX 与 Web Audio 音效（应用本地保存的音量与画质设置）
    this.particles = new ParticleSystem(this.scene, this.save.settings.particlesQuality);
    this.sound = new SoundEngine(
      this.save.muted,
      this.save.settings.bgmVolume,
      this.save.settings.sfxVolume
    );
    this.juice = new JuiceEffects();

    // 4. 构建 V6.6 十字交叉中心岛 + 4 臂动态换皮赛道并挂载至 WorldManager
    this.worldManager = new WorldManager(this.scene, this.ambientLight, this.sunLight);
    this.unifiedWorld = WorldBuilder.buildUnifiedWorld();
    this.unifiedWorld.setPolicyRestricted?.(
      Boolean(this.save.settings.paidRandomItemsRestricted)
    );
    this.worldManager.registerUnifiedWorld(this.unifiedWorld);

    // 5. 构建玩家滚球、Q 版角色、随行冠军神兽仪仗、偷货雪熊与 3D 宠物适配器
    const petAdapter: PetVisualAdapter = {
      createPetMesh: (speciesId, mutation, sizeTier: SizeTier) =>
        createPetMeshById(speciesId, { mutation, sizeTier }),
      animatePet: (mesh, dt, mode) => animatePet(mesh, dt, mode),
      createMysteryEggCritterMesh: (rarityTier) =>
        createMysteryEggCritterMesh(rarityTier),
      createTrackPowerUpMesh: (id) => createTrackPowerUpMesh(id),
      attachReadabilityRing: (mesh, radius) => attachReadabilityRing(mesh, radius),
      setReadabilityRingState: (mesh, canCatch) => setReadabilityRingState(mesh, canCatch),
    };

    const initialTier = this.monetization.getPrestigeTier();
    this.playerSnowballMesh = new SnowballMesh(
      this.save.ownedPasses.includes('pass_d') ? 'aurora_nebula' : 'snow_white',
      0.6
    );
    this.playerSnowballMesh.setPrestigeVisual(initialTier);

    const playerBallAdapter: SnowballVisualAdapter = {
      root: this.playerSnowballMesh.root,
      shell: this.playerSnowballMesh.spinGroup,
      setDiameter: (d) => this.playerSnowballMesh.setRadius(d * 0.5),
      setSkin: (skinId) => this.playerSnowballMesh.setSkin(skinId),
      setOpacity: (opacity) => this.playerSnowballMesh.setOpacity(opacity),
      addPetAttachment: (mesh, normal) => this.playerSnowballMesh.addAttachment(mesh, normal),
      clearPetAttachments: () => this.playerSnowballMesh.clearAttachments(),
      updateVisual: (dt, isBoosting) => this.playerSnowballMesh.update(dt, isBoosting),
      setLocomotionMode: (mode) => this.playerSnowballMesh.setLocomotionMode(mode),
      setSuperMagnetVisual: (active) => this.playerSnowballMesh.setSuperMagnetVisual(active),
      triggerBeamPopVisual: () => this.playerSnowballMesh.triggerBeamPopVisual(),
      setSizeRingTier: (tier) => this.playerSnowballMesh.setSizeRingTier(tier),
      setDashCharge: (pct) => this.playerSnowballMesh.setDashCharge(pct),
      setHeatLevel: (level, isMax) => this.playerSnowballMesh.setHeatLevel(level, isMax),
      setPowerUpVisual: (id) => this.playerSnowballMesh.setPowerUpVisual(id),
    };

    this.input = new InputManager(this.canvas);
    this.input.setEnabled(false);
    this.input.setShortcutCallbacks({
      onLaunchFrontline: () => {
        if (!this.hasEnteredGame || this.ui.isModalOpen()) return;
        this.launchFrontline(undefined, false);
      },
      onReturnToHub: () => {
        if (!this.hasEnteredGame || this.ui.isModalOpen()) return;
        this.uiCallbacks.onReturnToHub?.();
      },
    });

    this.snowball = new SnowballController(
      this.scene,
      this.worldManager,
      playerBallAdapter,
      petAdapter,
      {
        onStickPet: (species, mutation, pos, comboIndex) => {
          this.quests.recordStat('stick_pet_count', 1);
          const isRare =
            species.rarity === 'rare' ||
            species.rarity === 'epic' ||
            species.rarity === 'legendary' ||
            species.rarity === 'mythic' ||
            mutation !== 'normal';
          this.particles.emitPetStickBurst(pos, species.colors.primary, isRare);
          if (comboIndex >= 2) {
            this.sound.playStickCombo(comboIndex);
            this.particles.emitComboPopup(comboIndex, pos);
          } else {
            this.sound.playStickPop(comboIndex);
          }
          this.juice.triggerBallSquash(0.28, 0.28);
          if (isRare || this.snowball.getFeverState().active) {
            if (isRare) this.juice.triggerShake('stick_rare');
            const mutPrefix = mutation === 'normal' ? '' : `[${mutation.toUpperCase()}] `;
            const feverPrefix = this.snowball.getFeverState().active ? '🔥2x ' : '';
            this.particles.showPopup(
              `${feverPrefix}${mutPrefix}${species.displayName}!`,
              { x: pos.x, y: pos.y + 1.8, z: pos.z },
              species.colors.accent,
              true,
              1.15
            );
          }
        },
        onFeverTriggered: (pos) => {
          const r = this.snowball.getState().radius;
          this.particles.emitFeverBurst(pos, r);
          this.sound.playFeverTrigger();
          this.juice.triggerShake('fever_trigger');
          this.ui.showToast('🔥 STICKY FEVER 8s 暴走！移速+35% · 膨胀1.6x · 炸盘+25%！', 'success');
        },
        onEatFood: (isGolden, pos) => {
          this.sound.playFoodPickup(isGolden ? 4 : 1);
          this.juice.triggerBallSquash(0.16, 0.2);
          if (isGolden) {
            this.particles.showPopup('✨ 3x 黄金膨胀!', pos, '#facc15', true, 1.05);
          }
        },
        onHitWorldGate: (gate, pos) => {
          const check = this.economy.checkWorldUnlock(gate.worldId);
          if (check.canUnlock) {
            const ok = this.economy.unlockWorld(gate.worldId);
            if (ok) {
              this.snowball.setUnlockedWorlds(this.save.unlockedWorlds);
              this.quests.setStatMax('unlock_world_count', this.save.unlockedWorlds.length);
              this.checkAchievementsAndNotify();
              this.particles.emitCrystalShatter(pos, { x: 24, y: 12, z: 4 }, gate.accentColor);
              this.particles.emitGoldCoinFountain(pos, 24, 1.3);
              this.sound.playCrystalShatter();
              this.sound.playUpgradeHolyChord(true);
              this.juice.triggerShake('crystal_shatter');
              this.juice.triggerHitstop(0.08);
              this.particles.showPopup(
                `🔓 轰破【${WORLDS_CONFIG[gate.worldId].name}】大门!`,
                pos,
                '#4ade80',
                true,
                1.45
              );
              this.syncWorldGatesVisual();
              if (gate.worldId === 'w2') {
                this.grantW2UnlockTrialVoucher();
              }
              this.saveManager.save(this.save);
              this.ui.showToast(`🚀 解锁并空降【${WORLDS_CONFIG[gate.worldId].name}】！`, 'success');
              this.pushChat({
                sender: '全服快讯',
                senderColor: '#4ade80',
                text: `🚀 你当场买通并轰开了【${WORLDS_CONFIG[gate.worldId].name}】世界大门，飞赴新浮岛！`,
                kind: 'event',
              });
              this.startDropCannonFlight(gate.worldId);
              return true;
            }
          }
          this.sound.playErrorBuzz();
          const missing = formatShortCoins(check.missingCoins);
          this.particles.showPopup(`🔒 还差 ${missing} 金币!`, pos, '#fb7185', true, 1.2);
          this.ui.showToast(
            `🔒 解锁【${WORLDS_CONFIG[gate.worldId].name}】还差 ${missing} 金币！（8/10图鉴享7折）`,
            'warn'
          );
          return false;
        },
        onEnterUnlockedWorldGate: (targetWorldId) => {
          this.startDropCannonFlight(targetWorldId);
        },
        onBoostTriggered: (zone, pos) => {
          this.sound.playSprintWhoosh();
          const msg =
            zone.kind === 'neon_gate'
              ? '⚡ 2x 激光加速!'
              : zone.kind === 'dragon_ramp'
                ? '🐉 2.2x 金龙疾冲!'
                : '🛷 1.5x 雪坡冲刺!';
          this.particles.showPopup(msg, pos, '#fde047', true, 1.15);
        },
        onBouncePadLaunch: (pad, pos) => {
          this.unifiedWorld.triggerBouncePad(pad.id);
          this.sound.playBounceBoing();
          this.particles.showPopup('🌴 弹跳起飞!', pos, '#fb7185', true, 1.15);
        },
        onBouncePadStun: (pad, stunnedCount, pos) => {
          this.particles.emitBounceShockwave(pos, pad.stunRadius);
          this.juice.triggerShake('bounce_land');
          if (stunnedCount > 0) {
            this.particles.showPopup(
              `💫 震晕 ${stunnedCount} 只宠!`,
              pos,
              '#facc15',
              true,
              1.2
            );
          }
        },
        onFireworkLaunch: (launcher, pos) => {
          this.unifiedWorld.triggerFireworkLauncher(launcher.id);
          this.particles.emitFireworkLauncherBurst(pos);
          this.sound.playFireworkLaunch();
          this.juice.triggerShake('firework_launch');
          this.particles.showPopup('🎆 烟花冲天膨胀!', pos, '#facc15', true, 1.35);
        },
        onSprintStart: (_pos, dashType) => {
          this.sound.playSprintWhoosh();
          if (dashType === 'slam') {
            this.juice.triggerBowlingImpact(false);
          }
        },
        onBowlingStrike: (pos, struckCount) => {
          this.particles.emitBowlingStrikeBurst(pos, Math.max(1, struckCount), 1);
          this.sound.playBowlingStrike(Math.max(1, struckCount));
          this.juice.triggerBowlingImpact(struckCount > 0);
          if (struckCount > 0) {
            this.particles.showPopup(
              `STRIKE! x${struckCount}`,
              { x: pos.x, y: pos.y + 2.4, z: pos.z },
              '#facc15',
              true,
              1.4
            );
          }
        },
        onGroundSlamImpact: (pos, stunnedCount) => {
          this.particles.emitBounceShockwave(pos, 14);
          this.sound.playBowlingStrike(Math.max(1, stunnedCount));
          this.juice.triggerBowlingImpact(true);
          if (stunnedCount > 0) {
            this.particles.showPopup(
              `SLAM! 震晕 ${stunnedCount} 只!`,
              { x: pos.x, y: pos.y + 2.2, z: pos.z },
              '#38bdf8',
              true,
              1.3
            );
          }
        },
        onPowerUpPickup: (id, label, pos) => {
          const color =
            id === 'super_magnet' ? '#38bdf8' : id === 'turbo_rocket' ? '#f97316' : '#facc15';
          this.particles.emitPowerUpPickupBurst(pos, color, label);
          this.sound.playPowerUpPickup(id);
          this.juice.triggerShake('powerup_pickup');
          this.ui.showToast(`赛道道具激活：${label}!`, 'success');
        },
        onMysteryEggTrip: (pos) => {
          this.sound.playEggTripBoing();
          this.particles.showPopup('跌倒啦!', { x: pos.x, y: 2.0, z: pos.z }, '#facc15', true, 1.0);
        },
        onStickMysteryEgg: (rarityTier, pos, comboIndex) => {
          this.quests.recordStat('stick_pet_count', 1);
          this.particles.emitPetStickBurst(pos, '#facc15', true);
          this.sound.playStickCombo(comboIndex);
          this.juice.triggerBallSquash(0.3, 0.28);
          this.particles.showPopup(
            `神秘金蛋 [${rarityTier.toUpperCase()}]!`,
            { x: pos.x, y: pos.y + 2.0, z: pos.z },
            '#facc15',
            true,
            1.25
          );
        },
        onSleepySlap: (species, pos) => {
          this.sound.playErrorBuzz();
          this.juice.triggerShake('ice_break');
          this.particles.showPopup(
            `醒来一巴掌! 需 ${species.minBallDiameter.toFixed(1)}m`,
            { x: pos.x, y: 2.2, z: pos.z },
            '#fb7185',
            true,
            1.15
          );
        },
        onCatapultLaunch: (pos) => {
          this.sound.playCannonLaunchWhistle();
          this.particles.emitFireworkLauncherBurst(pos);
          this.juice.triggerShake('cannon_launch');
          this.ui.showToast('FLY HOME! 弹射直飞 59m 黄金奖杯靶盘!', 'success');
        },
        onW3TurboArch: (pos) => {
          this.sound.playSprintWhoosh();
          this.particles.emitPowerUpPickupBurst(pos, '#22d3ee', '3s 零CD涡轮冲刺!');
        },
        onMaxCandyBurst: (coinsAwarded, pos) => {
          this.economy.addCoins(coinsAwarded);
          this.sound.playCoinJingle(2);
          this.particles.emitCoinFountain(pos, 5, 0.9);
          this.particles.showPopup(
            `MAX! +${coinsAwarded}`,
            { x: pos.x, y: pos.y + 1.5, z: pos.z },
            '#facc15',
            false,
            0.95
          );
        },
        onFragileWallReadyCheck: (wallId, canBreak) => {
          this.unifiedWorld.setFragileWallReady(wallId, canBreak);
        },
        onRecallPop: (payload) => this.handleRecallPop(payload),
        onHitBoss: (damage, pos) => {
          this.events.damageBoss(damage, true);
          this.quests.recordStat('boss_damage', damage);
          this.sound.playBossHit(false);
          this.juice.triggerShake('boss_hit');
          this.particles.showPopup(`-${damage} HP!`, pos, '#f43f5e', true, 1.35);
        },
        onCatchThiefBear: (pos) => {
          const res = this.events.catchThiefBearBySnowball(true);
          this.quests.recordStat('catch_thief_bear', 1);
          this.checkAchievementsAndNotify();
          this.particles.emitBearSealBox(pos, true);
          this.particles.emitCoinFountain(pos, 18, 1.2);
          this.sound.playBearSeal(0);
          this.juice.triggerShake('stick_rare');
          if (res.coinsAwarded > 0) {
            this.particles.showPopup(
              `🐻 碾粘 5x! +${res.coinsAwarded.toLocaleString()}`,
              pos,
              '#fbbf24',
              true,
              1.35
            );
            this.pushChat({
              sender: '系统',
              senderColor: '#fbbf24',
              text: `雪球顺路碾粘偷货雪熊！收获 5x 巨款 +${res.coinsAwarded.toLocaleString()} Coins！`,
              kind: 'event',
            });
          }
        },
        onFullStickBump: (pos) => {
          this.sound.playErrorBuzz();
          const isFloating = this.isFloatingWorldId(this.worldManager.getActiveWorldId());
          const msg = isFloating
            ? this.economy.hasPortableBeamAccess()
              ? '雪球满啦！按 R 原地光束炸宠！'
              : '雪球满啦！滚入南端发光【免费回收炸宠圈】！'
            : '雪球满啦！滚回南端起跑线自动炸宠！';
          this.particles.showPopup(
            msg,
            { x: pos.x, y: pos.y + 1.8, z: pos.z },
            '#f59e0b',
            true,
            1.25
          );
        },
        onLocomotionModeChanged: (mode) => {
          this.sound.playStickPop(mode === 'rolling' ? 3 : 0);
          if (mode === 'rolling') {
            this.juice.triggerBallSquash(0.24, 0.24);
          }
        },
        onEnterFreeRecyclePad: (_worldId, worldPos) => {
          this.particles.emitBounceShockwave(worldPos, 9.5);
          this.ui.showToast('🌀 踏入南端免费回收圈，已结算送宠回大厅！', 'success');
        },
        onEnterFreeReturnPortal: () => {
          this.returnToHubFromFreePortal();
        },
        onBreakFragileWall: (wall, worldPos) => {
          this.unifiedWorld.setFragileWallBroken(wall.id, true);
          this.particles.emitWallCrackSparks(worldPos, wall.color, 1.3);
          this.particles.emitCrystalShatter(worldPos, wall.size, wall.color);
          this.particles.emitGoldCoinFountain(worldPos, 16, 1.2);
          this.sound.playCrystalShatter();
          this.juice.triggerShake('wall_crack');
          this.particles.showPopup(`撞碎 ${wall.label}!`, worldPos, wall.color, true, 1.35);
        },
        onResetFragileWall: (wallId) => {
          this.unifiedWorld.setFragileWallBroken(wallId, false);
        },
        onRejectObstacle: (requiredDiameter, currentDiameter, worldPos) => {
          this.sound.playErrorBuzz();
          this.particles.emitWallCrackSparks(worldPos, '#fb7185', 0.65);
          this.juice.triggerShake('ice_break');
          this.particles.showPopup(
            `全宽阻挡: 需 ${requiredDiameter.toFixed(1)}m (当前 ${currentDiameter.toFixed(1)}m · 蓄力猛砸+0.2m!)`,
            worldPos,
            '#fb7185',
            true,
            1.15
          );
        },
        onSmartReplacePet: (replaced, picked, worldPos) => {
          this.sound.playStickCombo(5);
          this.juice.triggerBallSquash(0.32, 0.28);
          this.particles.emitPetStickBurst(worldPos, picked.colors.accent, true);
          this.particles.showPopup(
            `⚡ 挤出 ${replaced.displayName} → 换粘 ${picked.displayName}!`,
            { x: worldPos.x, y: worldPos.y + 2.2, z: worldPos.z },
            '#4ade80',
            true,
            1.25
          );
        },
        onPetTooBigReject: (species, currentDiameter, worldPos) => {
          this.sound.playErrorBuzz();
          this.particles.showPopup(
            `🔒 ${species.displayName} 需 ${species.minBallDiameter.toFixed(1)}m (当前 ${currentDiameter.toFixed(1)}m)`,
            { x: worldPos.x, y: worldPos.y + 1.8, z: worldPos.z },
            '#fb7185',
            true,
            1.05
          );
        },
      }
    );

    this.tutorialGuide = new TutorialGuide(this.scene);

    const initPreset = AVATAR_PRESET_MAP[this.save.avatarPresetId ?? 'classic_santa'];
    this.playerAvatar = createBlockyAvatar({
      displayName: this.save.playerName || 'Snowballer',
      shirtColor: initPreset.torsoColor,
      pantsColor: initPreset.hatColor,
      skinColor: initPreset.skinColor,
      hasSantaHat: true,
      prestigeTier: initialTier,
    });
    this.scene.add(this.playerAvatar);
    this.scene.add(this.paradeGroup);

    this.thiefBearMesh = createThiefSnowBear();
    this.thiefBearMesh.visible = false;
    this.scene.add(this.thiefBearMesh);

    this.thiefCageMesh = createRibbonTrapCage();
    this.thiefCageMesh.visible = false;
    this.scene.add(this.thiefCageMesh);

    // 6. 5 名同房 AI 邻居（对称布局 + Prestige 0..4 底座/皇冠/披风/雪橇）
    this.aiAgents = new AIAgentsManager(
      this.scene,
      () => createSnowballVisualAdapter('snow_white'),
      petAdapter,
      {
        createAvatarMesh: (displayName, bodyColor, hatColor, prestigeTier) =>
          createBlockyAvatar({
            displayName,
            shirtColor: bodyColor,
            pantsColor: hatColor,
            hasSantaHat: true,
            prestigeTier,
          }),
      },
      (msg) => this.pushChat(msg),
      (slotIndex, worldId, accentColor) => {
        const plot = this.unifiedWorld.basePlots[slotIndex];
        if (!plot) return;
        plot.triggerSkyBeamArrival(accentColor);
        if (this.unifiedWorld.southAvenueGroup.visible) {
          const skyPos = this.unifiedWorld.getSkyIslandWorldPosition(worldId);
          const padPos = plot.getInteractiveStationWorldPositions().pinataPad;
          this.particles.emitFireworkLauncherBurst(skyPos);
          this.particles.emitCoinArcToTarget(skyPos, padPos, 12);
          this.particles.emitPinataExplosion(padPos, 6, true);
        }
      }
    );
    this.aiAgents.setOtherBallsVisible(this.save.settings.showOtherBalls);

    // 注入 Economy 外部乘区（含全房共享荣耀光环、蹭车试用神龙与 V4 先爽后买体验券）
    this.economy.setExternalHooks({
      getAfkStacks: () => this.events.getAfkStacks(),
      isEventActive: (id) => this.events.isEventActive(id),
      getAchievementGlobalBonusPct: () => this.achievements.getGlobalCoinsBonusPct(),
      getRoomServerAuraPct: () => this.computeRoomServerAuraPct(),
      getActiveTrialPet: () => this.liveops.getActiveTrialPet(),
      getTrialVoucherRemainingSec: (id: TrialVoucherId) =>
        this.liveops.getTrialVoucherRemainingSec(id),
    });
    this.monetization.setTrialVoucherGranter((voucherId, durationSec) => {
      this.liveops.grantTrialVoucher(voucherId, durationSec);
      this.syncSnowballModifiers();
    });

    // 7. 绑定系统回调
    this.bindSystemCallbacks();

    // 8. 评估离线巨型雪球皮纳塔
    this.farm.evaluateOfflinePinata(Date.now());

    // 9. 缓存交互回调并初始化 Roblox 风格 UI
    this.uiCallbacks = this.createUICallbacks();
    this.ui = new UIManager(this.uiRoot, this.uiCallbacks);
    this.ui.setJoystickListener((vec) => {
      this.input.setVirtualJoystick(vec.x, vec.y);
    });

    // 10. V6.6 初始出生在 Arm 0 Zone B (0, 1.5, -46.5) 朝北 (-Z) 步行态
    this.syncSnowballModifiers();
    const initArm0: PlayableWorldId = this.save.unlockedWorlds.includes(
      this.save.currentWorld as PlayableWorldId
    )
      ? (this.save.currentWorld as PlayableWorldId)
      : 'w1';
    if (initArm0 !== 'w1') {
      this.worldManager.switchWorld(initArm0);
    }
    this.switchWorldInternal('plaza');
    this.playerAvatar.rotation.y = Math.PI;
    this.snowball.setAutoRolling(this.save.autoRollEnabled);
    this.prevBallPos.copy(this.snowball.position);

    // 11. 欢迎语（热闹初始聊天氛围）
    this.pushChat({
      sender: '赛道向导',
      senderColor: '#4ade80',
      text: '欢迎来到滚雪球大冒险！冲过前方 62m 星光起跑门开滚膨胀，按住 Space 蓄力保龄球猛砸，冲回 59m 黄金靶盘开金蛋!',
      kind: 'system',
    });
    this.pushChat({
      sender: 'FrostyBloxer',
      senderColor: '#22c55e',
      text: '南翼 Arm 2 展台已摆满 8 只黄金巨兽！去深区追逃跑金蛋 + Heat x3 暴富吧!',
      kind: 'ai',
      prestigeTier: 4,
    });

    // 12. 绑定全局事件与启动 60 FPS 主循环
    this.onResizeBound = this.handleResize.bind(this);
    this.onBeforeUnloadBound = () => this.saveManager.save(this.save);
    this.onCanvasClickBound = this.handleCanvasClick.bind(this);

    window.addEventListener('resize', this.onResizeBound);
    window.addEventListener('beforeunload', this.onBeforeUnloadBound);
    this.canvas.addEventListener('click', this.onCanvasClickBound);

    this.mountDebugHandle();

    this.lastFrameMs = performance.now();
    this.loop(this.lastFrameMs);
  }

  private computeRoomServerAuraPct(): number {
    const playerAura =
      PRESTIGE_TIERS_CONFIG[this.monetization.getPrestigeTier()]?.serverAuraBonus ?? 0;
    let neighborsAura = 0;
    for (const n of this.aiAgents.getSnapshots()) {
      neighborsAura += PRESTIGE_TIERS_CONFIG[n.prestigeTier]?.serverAuraBonus ?? 0;
    }
    return Number((playerAura + neighborsAura).toFixed(4));
  }

  private bindSystemCallbacks(): void {
    this.farm.setCallbacks({
      onSleighDispatched: (res) => {
        if (!res.dispatched) return;
        this.sound.playSleighBells();
        this.sound.playCoinJingle(Math.min(5, Math.max(1, res.giftCount)));
        const plot = HOME_BASE_PLOTS[0];
        if (plot) {
          const worldPos: Vec3 = {
            x: plot.origin.x + plot.sleighOffset.x,
            y: 2,
            z: plot.origin.z + plot.sleighOffset.z,
          };
          this.particles.emitCoinFountain(worldPos, 14, 1.0);
          this.particles.showPopup(
            `🛷 +${res.coinsAwarded.toLocaleString()} Coins!`,
            worldPos,
            res.mode === 'manual' ? '#4ade80' : '#facc15',
            res.mode === 'manual',
            1.15
          );
        }
        this.unifiedWorld.basePlots[0]?.triggerSleighDispatch();
      },
    });

    this.events.setCallbacks({
      onThiefBearSpawned: (bear) => {
        const worldPos: Vec3 = {
          x: bear.position.x,
          y: 0,
          z: bear.position.z,
        };
        this.snowball.setThiefBearTarget(true, bear.worldId, worldPos);
        this.pushChat({
          sender: '警报',
          senderColor: '#fbbf24',
          text: `🐻 偷货雪熊潜入炫耀大道前方！用雪球碾粘或狂点 4 下封箱领 5x 巨款！`,
          kind: 'event',
        });
      },
      onThiefBearCaught: (res) => {
        this.snowball.setThiefBearTarget(false, 'w1');
        if (res.mode !== 'snowball') {
          this.quests.recordStat('catch_thief_bear', 1);
          this.checkAchievementsAndNotify();
          const pos = this.thiefBearMesh.position.clone();
          this.thiefCageMesh.position.copy(pos);
          this.thiefCageMesh.visible = true;
          this.thiefCageTimer = 1.6;
          this.particles.emitBearSealBox(pos, true);
          this.particles.emitCoinFountain(pos, 16, 1.15);
          this.sound.playBearSeal(0);
          this.particles.showPopup(
            `🎁 封箱 5x! +${res.coinsAwarded.toLocaleString()}`,
            { x: pos.x, y: pos.y + 2.5, z: pos.z },
            '#fbbf24',
            true,
            1.3
          );
        }
      },
      onThiefBearEscaped: () => {
        this.snowball.setThiefBearTarget(false, 'w1');
      },
      onAfkAirdrop: (res) => {
        const sp = getPetSpecies(res.petSpeciesId);
        this.sound.playNewPetFanfare();
        const center = this.snowball.getWorldCenterPosition();
        this.particles.emitCoinFountain(center, 16, 1.2);
        this.particles.showPopup(
          `🎁 AFK 扭蛋: ${sp.displayName}!`,
          { x: center.x, y: center.y + 2.5, z: center.z },
          '#4ade80',
          true,
          1.3
        );
        this.pushChat({
          sender: '暖心空投',
          senderColor: '#4ade80',
          text: `暖心挂机 5 分钟空投降临！获赠 ${sp.displayName} & +${res.coinsAwarded.toLocaleString()} Coins！`,
          kind: 'event',
        });
      },
      onW2TideTriggered: () => {
        this.pushChat({
          sender: '海岛播报',
          senderColor: '#38bdf8',
          text: '🌊 W2 热带潮汐浪潮来袭！深区珊瑚海兽活跃度飙升！',
          kind: 'event',
        });
      },
      onBossSpawned: () => {
        this.snowball.setBossActive(true);
        this.sound.playBossHit(false);
        this.pushChat({
          sender: '广场 Boss',
          senderColor: '#f43f5e',
          text: '👹 50m 贪吃大嘴 Boss 现身中央广场！全服玩家快来合撞分礼盒雨！',
          kind: 'event',
        });
      },
      onBossDefeated: (res) => {
        this.snowball.setBossActive(false);
        const bossWorldPos = PLAZA_CONFIG.bossPosition;
        this.particles.emitBossExplosion(bossWorldPos, true);
        this.particles.emitCoinFountain(bossWorldPos, 35, 1.5);
        this.juice.triggerShake('boss_explode');
        this.sound.playBossHit(true);
        this.unifiedWorld.bossHandle.triggerExplode();

        const bonusSp = getPetSpecies(res.bonusPetSpeciesId);
        this.pushChat({
          sender: '全服战报',
          senderColor: '#facc15',
          text: `🎉 ${res.participantsCount} 人合力炸爆 50m 大嘴 Boss！你贡献 ${res.contributionPct}% 分得 +${res.coinsAwarded.toLocaleString()} Coins & ${bonusSp.displayName}！`,
          kind: 'event',
        });
        this.ui.showBossReward(res.coinsAwarded, res.contributionPct);
      },
      onBossExpired: () => {
        this.snowball.setBossActive(false);
      },
      onServerEventEnded: (id) => {
        if (id === 'aurora_party' || id === 'wish_star' || id === 'gold_rain') {
          if (
            !this.events.isEventActive('aurora_party') &&
            !this.events.isEventActive('wish_star') &&
            !this.events.isEventActive('gold_rain')
          ) {
            this.particles.setAuroraSkyActive(false);
            this.unifiedWorld.setSkyColossus(false, '', 0);
          }
        }
      },
    });

    this.monetization.setCallbacks({
      onTrialVoucherGranted: (voucherId, durationSec) => {
        this.syncSnowballModifiers();
        const mins = Math.max(1, Math.round(durationSec / 60));
        const label =
          voucherId === 'portable_beam' ? 'P1 随身光束 & 0CD 瞬移' : 'P2 双精灵超导自动捕获';
        this.ui.showToast(`🎁 获赠 ${mins} 分钟【${label}】体验券！`, 'success');
      },
      onPrestigeTierUp: ({ newTier, config }) => {
        this.syncPlayerBaseVisual();
        setAvatarPrestige(this.playerAvatar, newTier);
        this.playerSnowballMesh.setPrestigeVisual(newTier);
        this.sound.playUpgradeHolyChord(true);
        this.particles.emitQuestOrAchievementBurst(this.snowball.getWorldCenterPosition());
        this.ui.showToast(`👑 荣耀晋升 Tier ${newTier} · ${config.name}！基地与展台全面进化！`, 'success');
        this.pushChat({
          sender: '全服荣耀',
          senderColor: config.accentColor,
          text: `👑 恭喜晋升【${config.name} (Tier ${newTier})】！解锁 ${config.baseEvolutionLabel}！`,
          kind: 'event',
          prestigeTier: newTier,
        });
      },
      onServerSymbiosisEvent: (broadcast) => {
        const eventId =
          broadcast.productId === 'dev_gold_rain'
            ? 'gold_rain'
            : broadcast.productId === 'dev_aurora_party'
              ? 'aurora_party'
              : 'wish_star';
        const activeWorldId = this.worldManager.getActiveWorldId();
        const centerX = WORLDS_CONFIG[activeWorldId].center.x;
        const anchorZ = this.snowball.position.z - 115;
        const skyPos: Vec3 = { x: centerX, y: 42, z: anchorZ };
        this.particles.setAuroraSkyActive(
          true,
          { x: centerX, y: 0, z: this.snowball.position.z - 40 },
          eventId === 'wish_star' ? 'wish' : eventId === 'gold_rain' ? 'gold' : 'aurora'
        );

        this.unifiedWorld.setSkyColossus(
          true,
          broadcast.triggeredBy,
          broadcast.buyerPrestigeTier,
          broadcast.colossusHeightMeters,
          eventId,
          anchorZ
        );
        this.unifiedWorld.skyColossus.root.position.x = centerX;
        this.particles.emitSkyColossusArrival(
          skyPos,
          broadcast.buyerPrestigeTier,
          broadcast.colossusHeightMeters
        );
        this.sound.playColossusArrival();
        this.juice.triggerShake('colossus_arrival');

        this.pushChat({
          sender: '全服喇叭',
          senderColor: '#facc15',
          text: `🌟 ${broadcast.triggeredBy} 降临 ${broadcast.colossusHeightMeters}m 天空黄金巨像并开启【${broadcast.name}】！点击顶部横幅领谢礼！`,
          kind: 'event',
          prestigeTier: broadcast.buyerPrestigeTier,
        });
        this.aiAgents.triggerServerEventReaction(eventId, broadcast.triggeredBy);
        this.syncSnowballModifiers();
      },
      onPassPurchased: (passId) => {
        this.syncSnowballModifiers();
        this.sound.playUpgradeHolyChord(true);
        const cfg = PASS_CONFIGS[passId];
        this.particles.emitUpgradeSparkle(this.snowball.getWorldCenterPosition(), true);
        this.pushChat({
          sender: '系统',
          senderColor: cfg.accentColor,
          text: `🎉 已激活【${cfg.name}】！永久特权已全面生效！`,
          kind: 'system',
          prestigeTier: this.monetization.getPrestigeTier(),
        });
      },
      onStarterPackPurchased: () => {
        this.syncSnowballModifiers();
        this.sound.playNewPetFanfare();
        this.particles.emitPinataExplosion(this.snowball.getWorldCenterPosition(), 14, true);
        this.pushChat({
          sender: '系统',
          senderColor: '#fbbf24',
          text: '🎁 启航破冰成功！获得限定【金铃圣诞神鹿】与 +50% 初始大雪球！',
          kind: 'system',
          prestigeTier: this.monetization.getPrestigeTier(),
        });
      },
      onFeastMealPurchased: (res) => {
        this.sound.playUpgradeHolyChord(false);
        this.particles.emitUpgradeSparkle(this.snowball.getWorldCenterPosition(), false);
        this.ui.showToast(`🍗 ${res.affectedCount} 只出战宠狂涨 +600 EXP！`, 'success');
      },
    });
  }

  private rollSpeciesForMysteryEgg(worldId: PlayableWorldId, rarityTier: RarityTier): PetSpecies {
    const pool = getSpeciesByWorld(worldId, false);
    const matching = pool.filter((sp) => sp.rarity === rarityTier);
    if (matching.length > 0) {
      return matching[Math.floor(Math.random() * matching.length)]!;
    }
    const fallback = pool.filter((sp) => sp.rarity !== 'common');
    const source = fallback.length > 0 ? fallback : pool;
    return source[Math.floor(Math.random() * source.length)]!;
  }

  private handleRecallPop(payload: {
    stuckPets: { speciesId: string; mutation: MutationType }[];
    stuckMysteryEggs?: { rarityTier: RarityTier }[];
    stuckFoodCount: number;
    hasStuckThiefBear: boolean;
    diameter: number;
    padWorldPos: THREE.Vector3;
    isFirstPop: boolean;
    feverActive: boolean;
    heatMultiplier?: 1 | 2 | 3;
    heatComboCount?: number;
    isBeamPop?: boolean;
    popWorldPos?: THREE.Vector3;
    sourceWorldId?: WorldId;
  }): void {
    if (payload.isFirstPop) {
      this.save.firstPopCompleted = true;
    }

    const activeArm0 = this.worldManager.getActiveArm0WorldId();
    const sourceWorld: PlayableWorldId =
      payload.sourceWorldId && payload.sourceWorldId !== 'plaza'
        ? payload.sourceWorldId
        : activeArm0;
    const hitchTarget = this.hitchhikeState.targetWorldId;
    const isHitchhikingUnowned =
      this.hitchhikeState.active &&
      hitchTarget !== null &&
      !this.save.unlockedWorlds.includes(hitchTarget);

    // V6.6 神秘金蛋仅在回 59m 靶盘砸奖瞬间现场随机抽取物种与变异！
    let eggLuck = 1;
    if (this.economy.hasPass('pass_d')) eggLuck *= PASS_CONFIGS.pass_d.effects.mutationLuckMultiplier ?? 2;
    if (this.events.isEventActive('aurora_party')) eggLuck *= 2;
    if (this.liveops.isPotionActive('luck_2x')) eggLuck *= 2;
    if (payload.feverActive) eggLuck *= 1.5;

    const resolvedEggs: Array<{
      speciesId: string;
      mutation: MutationType;
      rarity: RarityTier;
    }> = [];
    for (const egg of payload.stuckMysteryEggs ?? []) {
      const sp = this.rollSpeciesForMysteryEgg(sourceWorld, egg.rarityTier);
      const mut = rollMutation(eggLuck);
      resolvedEggs.push({
        speciesId: sp.id,
        mutation: mut,
        rarity: sp.rarity,
      });
    }

    const allStuckPets = [
      ...payload.stuckPets,
      ...resolvedEggs.map((e) => ({ speciesId: e.speciesId, mutation: e.mutation })),
    ];

    // 蹭车未解锁世界时严禁把未解锁世界宠物永久入库或写入 40 图鉴
    const capturablePets = isHitchhikingUnowned
      ? []
      : allStuckPets.filter((p) => {
          const spWorld = getPetSpecies(p.speciesId).worldId;
          return this.save.unlockedWorlds.includes(spWorld);
        });

    const summary =
      capturablePets.length > 0
        ? this.pets.capturePetsFromBall(capturablePets)
        : {
            addedCount: 0,
            newDiscoveries: [] as string[],
            autoEquippedCount: 0,
            mergedCount: 0,
            jumpCrits: 0,
            meltedCount: 0,
            meltExpGained: 0,
            meltCoinsGained: 0,
            newlyMaxedSpecies: [] as string[],
          };

    this.quests.recordStat('pop_count', 1);
    if (this.save.quests.stats.pop_count % 3 === 0) {
      this.save.spinTickets = (this.save.spinTickets ?? 0) + 1;
      this.ui.showToast('滚球满载奖励 +1 幸运开箱券！去 L-3 摊位开箱抽奖！', 'info');
    }
    if (summary.mergedCount > 0) {
      this.quests.recordStat('merge_count', summary.mergedCount);
    }

    const fallbackWorldMult = WORLDS_CONFIG[sourceWorld].economyTierMultiplier;
    const worldTierMult = this.farm.computeEffectiveWorldMultiplier(
      allStuckPets,
      fallbackWorldMult
    );

    const hitchhikeCapMult = isHitchhikingUnowned
      ? this.hitchhikeState.rewardCapMultiplier
      : undefined;

    const heatMultiplier = payload.heatMultiplier ?? 1;
    // 统一交由 FarmManager 结算价值加权收益 × Heat 倍率
    const popResult = this.farm.collectPinataPop({
      stuckPetCount: allStuckPets.length,
      stuckPets: allStuckPets,
      stuckFoodCount: payload.stuckFoodCount,
      diameter: payload.diameter,
      worldTierMult,
      feverActive: payload.feverActive,
      heatMultiplier,
      hitchhikeCapMult,
    });

    // 蹭车带飞奖励：发放 10 分钟黄金神龙试用（不写入 save.pets，不污染 40 图鉴）
    if (isHitchhikingUnowned && hitchTarget) {
      const mythicSpeciesId =
        hitchTarget === 'w4' ? 'w4_dragon' : hitchTarget === 'w3' ? 'w3_dragon' : 'w2_dragon';
      const hostName = this.hitchhikeState.hostName ?? '同服大佬';
      this.liveops.grantTrialPet(mythicSpeciesId, 'gold', hitchTarget, hostName, 600);
      this.ui.showToast(
        `蹭车红包 ${this.hitchhikeState.rewardCapMultiplier.toFixed(1)}x！获赠【${getPetSpecies(mythicSpeciesId).displayName} (黄金)】10分钟试用！`,
        'success'
      );
    }

    // 烟花、音效、屏幕微震、80ms Hitstop 与喷金跳字
    const effectPos = payload.popWorldPos ?? payload.padWorldPos;
    const hasMega =
      payload.feverActive ||
      heatMultiplier >= 2 ||
      allStuckPets.some((p) => p.mutation !== 'normal') ||
      allStuckPets.length >= 6;
    this.particles.emitPinataExplosion(effectPos, allStuckPets.length, hasMega);

    if (payload.isBeamPop) {
      this.particles.emitSkyColossusArrival(
        { x: effectPos.x, y: effectPos.y + 4, z: effectPos.z },
        this.monetization.getPrestigeTier(),
        26
      );
      this.particles.emitGoldCoinFountain(effectPos, payload.feverActive ? 32 : 20, 1.4);
      this.unifiedWorld.basePlots[0]?.triggerSkyBeamArrival(
        WORLDS_CONFIG[sourceWorld].themeAccentColor
      );
    } else if (payload.feverActive || heatMultiplier >= 2) {
      this.particles.emitGoldCoinFountain(effectPos, 28, 1.4);
    } else {
      this.particles.emitCoinFountain(
        effectPos,
        Math.min(28, 8 + allStuckPets.length * 2),
        1.25
      );
    }

    // 80ms Hitstop + Target Pad 砸盘音效
    if (allStuckPets.length > 0 || payload.feverActive) {
      this.juice.triggerHitstop(0.08);
    }
    const hasEggs = resolvedEggs.length > 0;
    const hasRareEgg = resolvedEggs.some(
      (e) => e.rarity === 'legendary' || e.rarity === 'mythic' || e.mutation !== 'normal'
    );
    if (hasEggs) {
      this.sound.playTargetPadSmashAndEggCrack(true, hasRareEgg);
      this.juice.triggerEggCrackJuice(hasRareEgg);
    } else if (payload.feverActive) {
      this.sound.playJackpotRain();
    } else {
      this.sound.playTargetPadSmashAndEggCrack(false, hasMega);
    }
    this.juice.triggerShake('pinata_pop');
    this.juice.triggerBallSquash(0.45, 0.38);

    // 0.6s 神秘金蛋破壳高光揭示（非阻塞顶部横幅）
    if (hasEggs) {
      const sortedEggs = [...resolvedEggs].sort((a, b) => {
        const wa = getPetSpecies(a.speciesId).baseCoinsPerSec;
        const wb = getPetSpecies(b.speciesId).baseCoinsPerSec;
        return wb - wa;
      });
      const heroEgg = sortedEggs[0]!;
      const heroSp = getPetSpecies(heroEgg.speciesId);
      const isNewDisc = summary.newDiscoveries.includes(heroEgg.speciesId);
      const revealEvent: MysteryEggRevealEvent = {
        id: `egg_reveal_${this.eggRevealSeq++}`,
        speciesId: heroEgg.speciesId,
        displayName: heroSp.displayName,
        rarity: heroSp.rarity,
        mutation: heroEgg.mutation,
        coinsBonus: popResult.totalCoins,
        isNewDiscovery: isNewDisc,
      };
      this.pendingEggReveals.push({
        delaySec: 0.6,
        event: revealEvent,
        pos: { x: effectPos.x, y: 2.4, z: effectPos.z },
        accentColor: heroSp.colors.accent,
        isRare: hasRareEgg,
      });
    }

    const totalCoinsShown = popResult.totalCoins + summary.meltCoinsGained;
    const heatTag = heatMultiplier > 1 ? ` · HEAT x${heatMultiplier}` : '';
    const label = payload.isBeamPop
      ? `光束炸宠${heatTag} +${totalCoinsShown.toLocaleString()}!`
      : payload.feverActive
        ? `FEVER${heatTag} +${totalCoinsShown.toLocaleString()}!`
        : `TARGET HIT${heatTag} +${totalCoinsShown.toLocaleString()}!`;
    this.particles.showPopup(
      label,
      { x: effectPos.x, y: 3.4, z: effectPos.z },
      payload.feverActive || payload.isBeamPop ? '#fbbf24' : '#facc15',
      true,
      payload.feverActive || payload.isBeamPop ? 1.55 : 1.4
    );
    this.ui.showToast(
      isHitchhikingUnowned
        ? `蹭车砸奖 +${totalCoinsShown.toLocaleString()} 金币！`
        : hasEggs
          ? `靶盘爆金 +${totalCoinsShown.toLocaleString()} 金币（${heatTag || 'x1'}）！神秘金蛋正在破壳！`
          : `靶盘结算 +${totalCoinsShown.toLocaleString()} 金币（${heatTag || 'x1'}）！去 L-1 / R-2 升级更强！`,
      'success'
    );

    if (summary.newDiscoveries.length > 0) {
      this.sound.playNewPetFanfare();
      const firstSp = getPetSpecies(summary.newDiscoveries[0]!);
      this.ui.showToast(`图鉴解锁：${firstSp.displayName} (+${summary.newDiscoveries.length})`, 'success');
      this.pushChat({
        sender: '图鉴',
        senderColor: '#4ade80',
        text: `解锁了新图鉴【${firstSp.displayName}】！`,
        kind: 'system',
      });
    }

    if (summary.mergedCount > 0) {
      this.ui.showToast(
        `自动 3 合 1 升星 ×${summary.mergedCount}${summary.jumpCrits > 0 ? ` (跳星暴击×${summary.jumpCrits}!)` : ''}`,
        'success'
      );
    }

    if (!payload.isBeamPop) {
      this.particles.emitCoinArcToTarget(
        effectPos,
        this.getHomeSleighWorldPos(),
        Math.min(18, 6 + allStuckPets.length)
      );
    }
    let recordedDiscovery = false;
    for (const stuck of capturablePets) {
      const isNewCodex = summary.newDiscoveries.includes(stuck.speciesId);
      const evt = this.liveops.maybeRecordPetDiscovery(stuck.speciesId, stuck.mutation, isNewCodex);
      if (evt && !recordedDiscovery) {
        recordedDiscovery = true;
        this.sound.playRareDiscovery();
        this.particles.emitDiscoveryBurst(
          effectPos,
          getPetSpecies(stuck.speciesId).colors.accent
        );
      }
    }

    this.checkAchievementsAndNotify();
    this.syncPlayerBaseVisual();
    this.saveManager.save(this.save);

    // 回家砸靶盘「恭喜获得！」结算大弹窗（Auto 挂机模式下不弹出打断）
    if (!this.snowball.getState().isAutoRolling && (allStuckPets.length > 0 || totalCoinsShown > 0)) {
      const rarityRank: Record<RarityTier, number> = {
        common: 0,
        uncommon: 1,
        rare: 2,
        epic: 3,
        legendary: 4,
        mythic: 5,
      };
      const grouped = new Map<string, CashoutRewardItem>();
      const pushRewardEntry = (
        speciesId: string,
        mutation: MutationType,
        isFromMysteryEgg: boolean
      ) => {
        const sp = getPetSpecies(speciesId);
        if (!isHitchhikingUnowned && !this.save.unlockedWorlds.includes(sp.worldId)) return;
        const key = `${speciesId}:${mutation}:${isFromMysteryEgg ? 1 : 0}`;
        const existing = grouped.get(key);
        const unitCps = Math.round(sp.baseCoinsPerSec * MUTATION_CONFIGS[mutation].multiplier);
        const isNewDisc = summary.newDiscoveries.includes(speciesId);
        if (existing) {
          existing.count += 1;
          existing.isNewDiscovery = existing.isNewDiscovery || isNewDisc;
        } else {
          grouped.set(key, {
            speciesId,
            displayName: sp.displayName,
            rarity: sp.rarity,
            mutation,
            coinsPerSec: unitCps,
            isFromMysteryEgg,
            isNewDiscovery: isNewDisc,
            count: 1,
          });
        }
      };

      if (!isHitchhikingUnowned) {
        for (const egg of resolvedEggs) {
          pushRewardEntry(egg.speciesId, egg.mutation, true);
        }
        for (const pet of payload.stuckPets) {
          pushRewardEntry(pet.speciesId, pet.mutation, false);
        }
      }

      const items = Array.from(grouped.values()).sort((a, b) => {
        if (a.isFromMysteryEgg !== b.isFromMysteryEgg) {
          return a.isFromMysteryEgg ? -1 : 1;
        }
        const rDiff = rarityRank[b.rarity] - rarityRank[a.rarity];
        if (rDiff !== 0) return rDiff;
        return b.coinsPerSec - a.coinsPerSec;
      });

      const sizeLv = this.save.upgrades.initialRadiusLevel;
      const maxSizeLv = SNOWBALL_UPGRADES.initial_radius.maxLevel;
      const nextSizeLevel = Math.min(maxSizeLv, sizeLv + 1);
      const nextSizeCost = getUpgradeCost('initial_radius', sizeLv);
      const canAffordSizeUpgrade = sizeLv < maxSizeLv && this.save.coins >= nextSizeCost;
      const nextSizeCap = getSnowballMaxCap(nextSizeLevel);

      const rewardSummary: CashoutRewardSummary = {
        id: `cashout_${this.cashoutModalSeq++}`,
        totalCoins: totalCoinsShown,
        heatMultiplier,
        feverActive: payload.feverActive,
        foodCount: payload.stuckFoodCount,
        items,
        mergedCount: summary.mergedCount,
        canAffordSizeUpgrade,
        nextSizeLevel,
        nextSizeCost,
        nextSizeCap,
      };
      this.stationProximityCooldown = Math.max(this.stationProximityCooldown, 1.5);
      this.ui.openCashoutReward(rewardSummary);
    }
  }

  private getHomeSleighWorldPos(): Vec3 {
    const plot = HOME_BASE_PLOTS[0];
    if (!plot) return { x: 8, y: 1.5, z: 118 };
    return {
      x: plot.origin.x + plot.sleighOffset.x,
      y: 1.8,
      z: plot.origin.z + plot.sleighOffset.z,
    };
  }

  private checkAchievementsAndNotify(): void {
    const newlyUnlocked = this.achievements.evaluateAchievements();
    if (newlyUnlocked.length === 0) return;

    const pos = this.snowball.getWorldCenterPosition();
    this.particles.emitQuestOrAchievementBurst(pos);
    this.sound.playQuestClaim();
    for (const ach of newlyUnlocked) {
      const titleCfg = TITLE_CONFIGS[ach.rewardTitleId];
      this.ui.showToast(`🏆 达成成就【${ach.name}】！解锁称号 ${titleCfg.label} (${ach.badgeText})`, 'success');
      this.pushChat({
        sender: '成就',
        senderColor: '#facc15',
        text: `🏆 解锁成就【${ach.name}】（${ach.badgeText}）并获赠称号 ${titleCfg.label}！`,
        kind: 'event',
      });
    }
  }

  private syncSnowballModifiers(): void {
    this.snowball.setUnlockedWorlds(this.save.unlockedWorlds);
    this.snowball.setModifiers({
      initialRadiusLevel: this.save.upgrades.initialRadiusLevel,
      rollGrowthLevel: this.save.upgrades.rollGrowthLevel,
      moveSpeedLevel: this.save.upgrades.moveSpeedLevel,
      staminaBootsLevel: this.save.upgrades.staminaBootsLevel ?? 1,
      hasPassA: this.economy.hasPass('pass_a'),
      hasPassB: this.economy.hasPass('pass_b'),
      hasPassC: this.economy.hasPass('pass_c'),
      hasPassD: this.economy.hasPass('pass_d'),
      hasPortableBeamAccess: this.economy.hasPortableBeamAccess(),
      hasSuperMagnetAccess: this.economy.hasSuperMagnetAccess(),
      starterPackPurchased: this.save.starterPackPurchased,
      auroraPartyActive: this.events.isEventActive('aurora_party'),
      goldRainActive: this.events.isEventActive('gold_rain'),
      firstPopCompleted: this.save.firstPopCompleted,
      luckPotionActive: this.liveops.isPotionActive('luck_2x'),
      growthPotionActive: this.liveops.isPotionActive('growth_2x'),
    });
  }

  private grantW2UnlockTrialVoucher(): void {
    this.liveops.grantTrialVoucher('portable_beam', 300);
    this.syncSnowballModifiers();
    this.ui.showToast(
      '🎉 解锁 W2！额外赠送 5 分钟【P1 随身光束 & 0CD 瞬移】体验券！',
      'success'
    );
  }

  private isFloatingWorldId(_worldId: WorldId): _worldId is PlayableWorldId {
    return false;
  }

  private getFrontlineWorldId(): PlayableWorldId {
    return this.worldManager.getActiveArm0WorldId();
  }

  private startDropCannonFlight(
    targetWorldId: PlayableWorldId,
    hitchhikeHost?: { neighborId?: string; hostName?: string }
  ): void {
    if (this.dropCannonFlight) return;

    const isUnlocked = this.save.unlockedWorlds.includes(targetWorldId);
    if (hitchhikeHost && !isUnlocked) {
      let maxUnlockedMult = 1;
      for (const w of this.save.unlockedWorlds) {
        const m = WORLDS_CONFIG[w]?.economyTierMultiplier ?? 1;
        if (m > maxUnlockedMult) maxUnlockedMult = m;
      }
      this.hitchhikeState = {
        active: true,
        targetWorldId,
        hostNeighborId: hitchhikeHost.neighborId ?? null,
        hostName: hitchhikeHost.hostName ?? '同服大佬',
        rewardCapMultiplier: Number((maxUnlockedMult * 1.5).toFixed(2)),
      };
    } else {
      this.hitchhikeState = {
        active: false,
        targetWorldId: null,
        hostNeighborId: null,
        hostName: null,
        rewardCapMultiplier: 1,
      };
    }

    const cfg = WORLDS_CONFIG[targetWorldId];
    this.dropCannonFlight = {
      targetWorldId,
      elapsed: 0,
      duration: 0.6,
      switchedAtMidpoint: false,
      burstCount: 0,
      startX: this.snowball.position.x,
      startZ: this.snowball.position.z,
      endX: cfg.center.x + cfg.spawnOffset.x,
      endZ: cfg.center.z + cfg.spawnOffset.z,
    };

    this.sound.playCannonLaunchWhistle();
    this.juice.triggerShake('cannon_launch');
  }

  private updateDropCannonFlight(dt: number): void {
    const flight = this.dropCannonFlight;
    if (!flight) return;

    flight.elapsed += dt;
    const t = Math.min(1, flight.elapsed / flight.duration);
    const arcY = 4 * 28 * t * (1 - t);

    // 飞行途中 3 次空中星币弹出
    if (flight.burstCount < 3 && flight.elapsed >= (flight.burstCount + 1) * 0.15) {
      flight.burstCount += 1;
      const pos = this.snowball.getWorldCenterPosition();
      this.particles.emitCoinFountain(pos, 10, 1.15);
      this.sound.playCoinJingle(2);
    }

    if (!flight.switchedAtMidpoint && flight.elapsed >= 0.3) {
      flight.switchedAtMidpoint = true;
      this.switchWorldInternal(flight.targetWorldId);
      this.snowball.addDiameterBonus(1.5);
    }

    if (!flight.switchedAtMidpoint) {
      const preT = t * 2;
      this.snowball.position.x = THREE.MathUtils.lerp(
        flight.startX,
        flight.startX,
        preT
      );
      this.snowball.position.z = THREE.MathUtils.lerp(
        flight.startZ,
        flight.startZ - 12,
        preT
      );
    }

    this.snowball.setForcedVerticalOffset(arcY);
    this.playerSnowballMesh.spinGroup.rotation.x -= dt * 10;

    if (t >= 1) {
      this.dropCannonFlight = null;
      this.snowball.setForcedVerticalOffset(null);
      const landingPos = this.snowball.position;
      const stunRadius = this.economy.hasPortableBeamAccess() ? 27 : 18;
      const stunned = this.snowball.stunNearbyPets(landingPos, stunRadius, 4.0);
      this.particles.emitBounceShockwave(landingPos, stunRadius);
      this.juice.triggerShake('bounce_land');
      this.sound.playBounceBoing();
      const targetName = WORLDS_CONFIG[flight.targetWorldId].name;
      this.particles.showPopup(
        stunned > 0 ? `💥 空降冲击波! 震晕 ${stunned} 只宠!` : `🚀 空降抵达 ${targetName}!`,
        { x: landingPos.x, y: 3.0, z: landingPos.z },
        '#facc15',
        true,
        1.4
      );
      if (this.isFloatingWorldId(flight.targetWorldId)) {
        this.save.lastActiveIslandWorldId = flight.targetWorldId;
      }
      this.saveManager.save(this.save);
      this.pushSnapshotNow();
    }
  }

  private launchFrontline(requestedWorldId?: PlayableWorldId, _fromPhysicalCannon = false): void {
    if (this.dropCannonFlight) return;

    const candidate =
      requestedWorldId && this.save.unlockedWorlds.includes(requestedWorldId)
        ? requestedWorldId
        : this.getFrontlineWorldId();

    if (candidate !== this.worldManager.getActiveArm0WorldId()) {
      this.switchWorldInternal(candidate);
    }
    this.sound.playCannonLaunchWhistle();
    this.juice.triggerShake('cannon_launch');
    this.snowball.position.set(0, 0, -66);
    this.snowball.setLocomotionMode('rolling', true);
    this.snowball.applyTempBoost(1.5, 4.5);
    this.ui.showToast(`冲刺发射至 ${WORLDS_CONFIG[candidate].name} 赛道前线!`, 'info');
  }

  private returnToHubFromFreePortal(): void {
    this.returnToHub();
  }

  private returnToHub(): void {
    if (this.dropCannonFlight) return;
    const sb = this.snowball.getState();
    if (
      sb.locomotionMode === 'rolling' &&
      (sb.stuckPetCount > 0 || (sb.stuckMysteryEggCount ?? 0) > 0 || sb.stuckFoodCount > 0 || sb.hasStuckThiefBear)
    ) {
      this.snowball.recallAndPop();
    }
    this.sound.playUiClick();
    this.switchWorldInternal('plaza');
    this.ui.showToast('已回到 Arm 0 前院起点 (0, -46.5)!', 'info');
  }

  private hitchhikeNeighbor(neighborId: string): void {
    if (this.dropCannonFlight) return;
    const snap = this.aiAgents.getSnapshots().find((n) => n.id === neighborId);
    if (!snap) return;
    const targetWorld: PlayableWorldId =
      snap.currentWorld === 'plaza' ? 'w1' : snap.currentWorld;
    if (!this.isFloatingWorldId(targetWorld)) {
      this.uiCallbacks.onVisitNeighborBase(neighborId);
      return;
    }
    this.startDropCannonFlight(targetWorld, {
      neighborId: snap.id,
      hostName: snap.displayName,
    });
    this.ui.showToast(
      `🚀 免费蹭车空降【${snap.displayName}】所在的 ${WORLDS_CONFIG[targetWorld].name}！`,
      'success'
    );
  }

  private hitchhikeWorld(worldId: PlayableWorldId, hostName?: string): void {
    if (this.dropCannonFlight) return;
    if (!this.isFloatingWorldId(worldId)) {
      this.switchWorldInternal(worldId);
      return;
    }
    const snapshots = this.aiAgents.getSnapshots();
    const host =
      snapshots.find((n) => (hostName ? n.displayName === hostName : n.currentWorld === worldId)) ??
      snapshots.find((n) => n.currentWorld === worldId);
    this.startDropCannonFlight(worldId, {
      neighborId: host?.id,
      hostName: hostName ?? host?.displayName ?? '同服大佬',
    });
    this.ui.showToast(`🚀 免费蹭车空降 ${WORLDS_CONFIG[worldId].name}！`, 'success');
  }

  private switchWorldInternal(worldId: WorldId, customOffset?: Vec3, customYaw = 0): void {
    this.save.currentWorld = worldId;
    if (this.isFloatingWorldId(worldId)) {
      this.save.lastActiveIslandWorldId = worldId;
    }
    if (
      this.hitchhikeState.active &&
      worldId !== this.hitchhikeState.targetWorldId
    ) {
      this.hitchhikeState = {
        active: false,
        targetWorldId: null,
        hostNeighborId: null,
        hostName: null,
        rewardCapMultiplier: 1,
      };
    }

    this.worldManager.switchWorld(worldId, customOffset);
    this.snowball.resetToWorldSpawn(worldId);
    if (customOffset) {
      const cfg = WORLDS_CONFIG[worldId];
      this.snowball.position.set(
        cfg.center.x + customOffset.x,
        0,
        cfg.center.z + customOffset.z
      );
    }
    this.snowball.ensureFieldPopulation(worldId, (isGolden, wId) =>
      WorldBuilder.createFoodMesh(wId, isGolden)
    );
    this.sound.setBgmWorld(worldId);
    this.aiAgents.onPlayerWorldChanged(worldId);

    const defaultPitch = 0.34;
    const effectiveYaw = customYaw ?? 0;
    this.input.resetCameraOrientation(effectiveYaw, defaultPitch);
    if (!customOffset) {
      this.playerAvatar.rotation.y = Math.PI;
    }

    // 同步天空黄金巨像与全服氛围到玩家前景
    const skyEvent = this.getActiveSkyPartyEvent();
    const anchorZ = this.snowball.position.z - 115;
    if (skyEvent) {
      const mode =
        skyEvent.id === 'wish_star' ? 'wish' : skyEvent.id === 'gold_rain' ? 'gold' : 'aurora';
      this.particles.setAuroraSkyActive(
        true,
        {
          x: WORLDS_CONFIG[worldId].center.x,
          y: 0,
          z: this.snowball.position.z - 40,
        },
        mode
      );
      this.unifiedWorld.setSkyColossus(
        true,
        skyEvent.triggeredBy,
        skyEvent.buyerPrestigeTier ?? 1,
        skyEvent.colossusHeightMeters ?? 35,
        skyEvent.id,
        anchorZ
      );
      this.unifiedWorld.skyColossus.root.position.x = WORLDS_CONFIG[worldId].center.x;
    } else {
      this.unifiedWorld.setSkyColossus(false, '', 0);
    }

    this.syncPlayerBaseVisual();
    this.prevBallPos.copy(this.snowball.position);
    this.avatarHeadingRad = Math.PI;
    this.currentBackOffset = 0;

    // 瞬移时立即对齐相机位置与朝向，确保 0 秒无黑屏/无镜头飞越
    const angles = this.input.getCameraAngles();
    const centerPos = this.snowball.getWorldCenterPosition();
    const lookUpOffset = 1.5 + Math.min(2.2, this.snowball.getState().radius * 0.35);
    const portraitDistBonus = (this.camera.aspect || 1) < 0.85 ? 11 : 0;
    const dist = angles.distance + portraitDistBonus;
    this.smoothCamDist = dist;
    this.camLookTarget.set(centerPos.x, centerPos.y + lookUpOffset, centerPos.z);
    this.camera.position.set(
      this.camLookTarget.x + Math.sin(angles.yaw) * Math.cos(angles.pitch) * dist,
      this.camLookTarget.y + Math.sin(angles.pitch) * dist,
      this.camLookTarget.z + Math.cos(angles.yaw) * Math.cos(angles.pitch) * dist
    );
    this.camera.lookAt(this.camLookTarget);
  }

  private getActiveSkyPartyEvent(): ActiveServerEventState | undefined {
    return this.events
      .getActiveEvents()
      .find(
        (ev) =>
          ev.remainingSec > 0 &&
          (ev.id === 'gold_rain' || ev.id === 'aurora_party' || ev.id === 'wish_star')
      );
  }

  private syncParadePets(): void {
    const tier = this.monetization.getPrestigeTier();
    const maxParade = PRESTIGE_TIERS_CONFIG[tier]?.paradePetCount ?? 1;
    const equipped = this.pets.getEquippedPets();
    const fallback = this.pets.getStrongestPet(false);
    const chosen: Array<{
      key: string;
      speciesId: string;
      mutation: MutationType;
      sizeTier: SizeTier;
    }> = (equipped.length > 0 ? equipped.slice(0, maxParade) : fallback ? [fallback] : []).map(
      (p) => ({
        key: p.uid,
        speciesId: p.speciesId,
        mutation: p.mutation,
        sizeTier: p.sizeTier,
      })
    );

    const activeTrial = this.liveops.getActiveTrialPet();
    this.lastHadTrialPet = Boolean(activeTrial);
    if (activeTrial) {
      chosen.push({
        key: `trial_${activeTrial.speciesId}_${activeTrial.expiresAt}`,
        speciesId: activeTrial.speciesId,
        mutation: activeTrial.mutation,
        sizeTier: 'Mega',
      });
    }

    const sig = chosen
      .map((p) => `${p.key}:${p.speciesId}:${p.mutation}:${p.sizeTier}`)
      .join('|');
    if (sig === this.paradeSignature) return;
    this.paradeSignature = sig;

    for (let i = 0; i < this.paradeGroup.children.length; i++) {
      disposeObject3DTree(this.paradeGroup.children[i]!);
    }
    this.paradeGroup.clear();
    this.paradePets = [];

    const offsets = getPrestigeFollowerOffsets(chosen.length);
    chosen.forEach((pet, idx) => {
      const mesh = createPetMeshById(pet.speciesId, {
        mutation: pet.mutation,
        sizeTier: pet.sizeTier,
        scaleMultiplier: 0.78,
      });
      const off = offsets[idx] ?? { x: 0, z: 2.5 };
      const initPos = new THREE.Vector3(
        this.playerAvatar.position.x + off.x,
        0,
        this.playerAvatar.position.z + off.z
      );
      mesh.position.copy(initPos);
      this.paradeGroup.add(mesh);
      this.paradePets.push({ mesh, currentPos: initPos });
    });
  }

  private syncWorldGatesVisual(): void {
    for (const targetId of ['w2', 'w3', 'w4'] as const) {
      const check = this.economy.checkWorldUnlock(targetId);
      const subtitle = check.alreadyUnlocked
        ? '已解锁 · 全速冲刺直通!'
        : check.canUnlock
          ? `金币已够! 撞门当场解锁 (${formatShortCoins(check.effectiveCost)})`
          : check.discountActive
            ? `7折特惠 · 需 ${formatShortCoins(check.effectiveCost)} 金币`
            : `需 ${formatShortCoins(check.effectiveCost)} 金币 (8/10图鉴7折)`;
      this.unifiedWorld.setWorldGateState(
        targetId,
        check.alreadyUnlocked,
        check.canUnlock,
        subtitle
      );
    }
  }

  private syncPlayerBaseVisual(): void {
    const tier = this.monetization.getPrestigeTier();
    setAvatarPrestige(this.playerAvatar, tier);
    this.playerSnowballMesh.setPrestigeVisual(tier);
    this.syncParadePets();

    const plot = this.unifiedWorld.basePlots[0];
    if (plot) {
      const sleigh = this.farm.getSleighState();
      const offline = this.farm.getPendingOfflinePinata();
      const sbState = this.snowball.getState();
      const flags = this.economy.computeUpgradeFlags();

      plot.setPrestigeTier(tier, this.save.rebirthCount);
      plot.setTreeLevel(this.save.treeLevel, this.save.rebirthCount, this.save.starterPackPurchased);
      plot.setEquippedPets(this.pets.getEquippedPets(), this.economy.getMaxEquipSlots());
      plot.setChampionPet(this.pets.getStrongestPet(false) ?? null);
      plot.setPadHighlight(sbState.isNearHomePad);
      plot.setSleighState(sleigh.pendingGiftCount, sleigh.isSleighOut);
      plot.setOfflinePinata(offline?.accumulatedCoins ?? 0, offline?.ballDiameter ?? 0);

      const rawTreeCost = getTreeUpgradeCost(this.save.treeLevel);
      const treeCost = Number.isFinite(rawTreeCost) ? formatShortCoins(rawTreeCost) : 'MAX';
      const treeLabel = flags.canRebirthTree
        ? `Lv.${this.save.treeLevel} 可无损转生!`
        : Number.isFinite(rawTreeCost)
          ? `Lv.${this.save.treeLevel} (${treeCost} 金币)`
          : `Lv.${this.save.treeLevel} MAX`;
      const snowballLabel = flags.canUpgradeAnySnowball
        ? '可升级雪球尺寸!'
        : `SIZE Lv.${this.save.upgrades.initialRadiusLevel}`;
      const canUpgradeStamina =
        this.economy.canAffordCoins(this.economy.getSnowballUpgradeCost('move_speed'));
      plot.updateUpgradeStations(
        snowballLabel,
        flags.canUpgradeAnySnowball,
        treeLabel,
        flags.canUpgradeTree || flags.canRebirthTree,
        canUpgradeStamina
      );

      const topGifter = this.monetization.getTopGifterName();
      const playerName = this.save.playerName || 'Snowballer';
      plot.setSignboard({
        ownerName: playerName,
        isLocalPlayer: true,
        currentWorld: this.save.currentWorld,
        treeLevel: this.save.treeLevel,
        isTopGifter: topGifter === playerName || topGifter === 'You' || topGifter === '你 (You)',
        highestUnlockedWorld: this.getFrontlineWorldId(),
      });
    }

    // 同步 3 座主题世界解锁大门动态文案与锁定屏障
    this.syncWorldGatesVisual();
  }

  private createUICallbacks(): UIActionCallbacks {
    return {
      onSprint: () => {
        this.sound.unlock();
        this.input.triggerSprint();
      },
      onDashPress: () => {
        this.sound.unlock();
        this.input.triggerDashPress();
      },
      onDashRelease: () => {
        this.sound.unlock();
        this.input.triggerDashRelease();
      },
      onToggleAutoRoll: () => {
        this.sound.unlock();
        this.sound.playUiClick();
        this.save.autoRollEnabled = !this.save.autoRollEnabled;
        this.snowball.setAutoRolling(this.save.autoRollEnabled);
        this.ui.showToast(
          this.save.autoRollEnabled ? '已开启【Auto 自动滚球】安全巡航' : '已切回手动推球',
          'info'
        );
      },
      onRecallAndPop: () => {
        this.sound.unlock();
        const activeArm0 = this.worldManager.getActiveArm0WorldId();
        const sbState = this.snowball.getState();

        if (
          this.economy.hasPortableBeamAccess() &&
          sbState.locomotionMode === 'rolling' &&
          (sbState.stuckPetCount > 0 ||
            (sbState.stuckMysteryEggCount ?? 0) > 0 ||
            sbState.stuckFoodCount > 0 ||
            sbState.hasStuckThiefBear)
        ) {
          this.snowball.beamPopInPlace(activeArm0);
          return;
        }

        const popped = this.snowball.recallAndPop();
        if (!popped) {
          this.sound.playUiClick();
          this.ui.showToast('已在前院！向北跨过 62m 星光起跑门即可开滚!', 'info');
        }
      },
      onManualDispatchSleigh: () => {
        this.sound.unlock();
        const res = this.farm.manualDispatchSleigh();
        if (!res.dispatched) {
          this.sound.playErrorBuzz();
          this.ui.showToast('雪橇暂空，先让基地宠物吐点礼盒吧！', 'warn');
        } else {
          this.ui.showToast(`🔔 +50% 红包发车！入账 +${res.coinsAwarded.toLocaleString()} Coins`, 'success');
        }
      },
      onClickThiefBear: () => {
        this.sound.unlock();
        const res = this.events.clickThiefBear();
        if (!res.caught && res.clicksRemaining > 0) {
          this.sound.playBearSeal(res.clicksRemaining);
          this.particles.emitBearSealBox(this.thiefBearMesh.position, false);
          this.particles.showPopup(
            `封箱! 还差 ${res.clicksRemaining} 下`,
            {
              x: this.thiefBearMesh.position.x,
              y: this.thiefBearMesh.position.y + 2.3,
              z: this.thiefBearMesh.position.z,
            },
            '#fb7185',
            true,
            1.1
          );
        } else if (res.caught) {
          this.ui.showToast(`🎁 封箱成功！获 5x 巨款 +${res.coinsAwarded.toLocaleString()} Coins！`, 'success');
        }
      },
      onKickOfflinePinata: () => {
        this.sound.unlock();
        const res = this.farm.kickOfflinePinata();
        if (res.success) {
          const homeCenter = this.snowball.getWorldCenterPosition();
          this.particles.emitPinataExplosion(homeCenter, 16, true);
          this.particles.emitCoinFountain(homeCenter, 28, 1.4);
          this.sound.playPinataBoom(15);
          this.juice.triggerShake('pinata_pop');
          this.particles.showPopup(
            `🦵💥 +${res.coinsAwarded.toLocaleString()} Coins!`,
            { x: homeCenter.x, y: 3.8, z: homeCenter.z },
            '#facc15',
            true,
            1.5
          );
          this.syncPlayerBaseVisual();
          this.saveManager.save(this.save);
        }
      },
      onSwitchWorld: (worldId: WorldId) => {
        this.sound.unlock();
        if (worldId !== 'plaza' && !this.save.unlockedWorlds.includes(worldId)) {
          this.sound.playErrorBuzz();
          this.ui.showToast('请先解锁该世界后再切换 Arm 0 赛道主题!', 'warn');
          return;
        }
        this.sound.playUiClick();
        this.switchWorldInternal(worldId);
        this.saveManager.save(this.save);
        this.ui.showToast(`Arm 0 已切换至：${WORLDS_CONFIG[worldId].name}`, 'success');
      },
      onUnlockWorld: (worldId: PlayableWorldId) => {
        this.sound.unlock();
        const ok = this.economy.unlockWorld(worldId);
        if (ok) {
          this.snowball.setUnlockedWorlds(this.save.unlockedWorlds);
          this.quests.setStatMax('unlock_world_count', this.save.unlockedWorlds.length);
          this.checkAchievementsAndNotify();
          this.sound.playUpgradeHolyChord(true);
          if (worldId === 'w2') {
            this.grantW2UnlockTrialVoucher();
          }
          this.switchWorldInternal(worldId);
          this.particles.emitPinataExplosion(this.snowball.getWorldCenterPosition(), 16, true);
          this.saveManager.save(this.save);
          this.pushChat({
            sender: '全服快讯',
            senderColor: '#4ade80',
            text: `成功解锁【${WORLDS_CONFIG[worldId].name}】！Arm 0 赛道已焕新切换！`,
            kind: 'event',
          });
        } else {
          this.sound.playErrorBuzz();
        }
        return ok;
      },
      onSummonOrJoinBoss: () => {
        this.sound.unlock();
        this.events.summonOrJoinBoss();
        this.snowball.setBossActive(true);
        this.switchWorldInternal('plaza', { x: 40, y: 1.5, z: -40 }, -Math.PI * 0.25);
        this.snowball.setLocomotionMode('rolling', true);
        this.ui.showToast('已传送至 NE Boss 独立擂台 (52, -52)！直接推球撞它!', 'success');
      },
      onVisitNeighborBase: (neighborId: string) => {
        this.sound.unlock();
        const target = this.aiAgents.getNeighborWorldSpawnOffset(neighborId);
        if (!target) return;
        const snap = this.aiAgents.getSnapshots().find((n) => n.id === neighborId);
        const plot = snap ? HOME_BASE_PLOTS[snap.slotIndex] : undefined;
        const lookYaw = plot ? plot.facingAngleY : 0;
        this.sound.playUiClick();
        this.switchWorldInternal('plaza', { x: target.x, y: 1.5, z: target.z }, lookYaw);
        if (plot) {
          this.playerAvatar.rotation.y = plot.facingAngleY + Math.PI;
        }
        if (snap) {
          this.ui.showToast(`已瞬移到【${snap.displayName}】前院围观神兽！`, 'info');
        }
      },
      onInspectNeighbor: (neighborId: string) => {
        this.sound.unlock();
        this.sound.playUiClick();
        this.ui.openNeighborInspect(neighborId);
      },
      onEquipPet: (petUid: string) => {
        this.sound.unlock();
        this.sound.playUiClick();
        this.pets.equipPet(petUid);
        this.syncPlayerBaseVisual();
      },
      onUnequipPet: (petUid: string) => {
        this.sound.unlock();
        this.sound.playUiClick();
        this.pets.unequipPet(petUid);
        this.syncPlayerBaseVisual();
      },
      onAutoEquipBest: () => {
        this.sound.unlock();
        this.sound.playUiClick();
        this.pets.autoEquipBest();
        this.syncPlayerBaseVisual();
        this.ui.showToast('⚡ 已自动挑选最强阵容上展台！', 'success');
      },
      onMergePetThreeToOne: (speciesId: string, mutation: MutationType, star: StarLevel) => {
        this.sound.unlock();
        const res = this.pets.mergeThreeToOne(speciesId, mutation, star);
        if (res) {
          this.quests.recordStat('merge_count', 1);
          this.checkAchievementsAndNotify();
          this.sound.playUpgradeHolyChord(res.newStar === 3);
          this.particles.emitUpgradeSparkle(this.snowball.getWorldCenterPosition(), res.newStar === 3);
          this.syncPlayerBaseVisual();
          return true;
        }
        this.sound.playErrorBuzz();
        return false;
      },
      onBatchMergeAll: () => {
        this.sound.unlock();
        const res = this.pets.batchMergeAll();
        if (res.totalMerges > 0) {
          this.quests.recordStat('merge_count', res.totalMerges);
          this.checkAchievementsAndNotify();
          this.sound.playUpgradeHolyChord(true);
          this.particles.emitUpgradeSparkle(this.snowball.getWorldCenterPosition(), true);
          this.syncPlayerBaseVisual();
        }
        return res.totalMerges;
      },
      onFeedPet: (petUid: string) => {
        this.sound.unlock();
        const res = this.pets.feedPet(petUid);
        if (res.success) {
          this.quests.recordStat('feed_pet_count', 1);
          this.sound.playStickPop(res.evolved ? 6 : 2);
          if (res.evolved) {
            this.particles.emitUpgradeSparkle(this.snowball.getWorldCenterPosition(), false);
            this.ui.showToast(`🍖 喂胖进化至 ${res.newTier} 体型！`, 'success');
          }
          this.syncPlayerBaseVisual();
          return true;
        }
        this.sound.playErrorBuzz();
        return false;
      },
      onMeltPet: (petUid: string) => {
        this.sound.unlock();
        const res = this.pets.meltPet(petUid);
        if (res.success) {
          this.sound.playCoinJingle(2);
          this.syncPlayerBaseVisual();
          return true;
        }
        this.sound.playErrorBuzz();
        return false;
      },
      onToggleAutoMelt: () => {
        this.sound.unlock();
        this.sound.playUiClick();
        this.pets.toggleAutoMelt();
      },
      onBuySnowballUpgrade: (upgradeId: UpgradeId) => {
        this.sound.unlock();
        const res = this.economy.buySnowballUpgrade(upgradeId);
        if (res.success) {
          this.sound.playUpgradeHolyChord(false);
          this.particles.emitUpgradeSparkle(this.snowball.getWorldCenterPosition(), false);
          this.syncSnowballModifiers();
          this.syncPlayerBaseVisual();
          this.saveManager.save(this.save);
          return true;
        }
        this.sound.playErrorBuzz();
        return false;
      },
      onUpgradeTree: () => {
        this.sound.unlock();
        const res = this.farm.upgradeTree();
        if (res.success) {
          this.quests.setStatMax('tree_level', res.newLevel);
          this.checkAchievementsAndNotify();
          this.sound.playUpgradeHolyChord(false);
          this.particles.emitUpgradeSparkle(this.snowball.getWorldCenterPosition(), false);
          this.syncPlayerBaseVisual();
          this.saveManager.save(this.save);
          return true;
        }
        this.sound.playErrorBuzz();
        return false;
      },
      onRebirthTree: () => {
        this.sound.unlock();
        const res = this.farm.rebirthTree();
        if (res.success) {
          this.checkAchievementsAndNotify();
          this.sound.playUpgradeHolyChord(true);
          this.particles.emitPinataExplosion(this.snowball.getWorldCenterPosition(), 16, true);
          this.juice.triggerShake('pinata_pop');
          this.syncPlayerBaseVisual();
          this.saveManager.save(this.save);
          this.pushChat({
            sender: '系统',
            senderColor: '#e879f9',
            text: `✨ 完成第 ${res.newRebirthCount} 次【无损转生】！永久全局 +100% 金币 & 出战槽位增至 ${res.newMaxEquipSlots} 格！`,
            kind: 'event',
          });
          return true;
        }
        this.sound.playErrorBuzz();
        return false;
      },
      onClaimQuest: (questId: string) => {
        this.sound.unlock();
        const res = this.quests.claimQuest(questId);
        if (res.success) {
          this.sound.playQuestClaim();
          this.particles.emitQuestOrAchievementBurst(this.snowball.getWorldCenterPosition());
          this.checkAchievementsAndNotify();
          this.syncPlayerBaseVisual();
          this.saveManager.save(this.save);
          return true;
        }
        this.sound.playErrorBuzz();
        return false;
      },
      onClaimAllQuests: () => {
        this.sound.unlock();
        const res = this.quests.claimAllQuests();
        if (res.claimedCount > 0) {
          this.sound.playQuestClaim();
          this.particles.emitQuestOrAchievementBurst(this.snowball.getWorldCenterPosition());
          this.checkAchievementsAndNotify();
          this.syncPlayerBaseVisual();
          this.saveManager.save(this.save);
        } else {
          this.sound.playErrorBuzz();
        }
        return res.claimedCount;
      },
      onClaimCalendarDay: (day: number, useCatchUp = false) => {
        this.sound.unlock();
        const res = this.calendar.claimDay(day, useCatchUp);
        if (res.success) {
          this.sound.playNewPetFanfare();
          this.particles.emitQuestOrAchievementBurst(this.snowball.getWorldCenterPosition());
          if (res.speciesGranted) {
            const sp = getPetSpecies(res.speciesGranted);
            this.ui.showToast(`🐉 签到入库神兽：【${sp.displayName}】!`, 'success');
          } else if (res.unlockedRainbowTrail) {
            this.ui.showToast('🌈 永久解锁【彩虹雪球拖尾特效】!', 'success');
          }
          this.checkAchievementsAndNotify();
          this.syncPlayerBaseVisual();
          this.saveManager.save(this.save);
          return true;
        }
        this.sound.playErrorBuzz();
        return false;
      },
      onUnlockNextCalendarDay: () => {
        this.sound.unlock();
        this.sound.playUiClick();
        this.calendar.unlockNextDay();
        this.saveManager.save(this.save);
      },
      onEquipTitle: (titleId: TitleId) => {
        this.sound.unlock();
        this.sound.playUiClick();
        this.achievements.equipTitle(titleId);
        this.saveManager.save(this.save);
      },
      onUpdateSettings: (patch: Partial<GameSettings>) => {
        this.sound.unlock();
        const next = this.economy.updateSettings(patch);
        this.sound.applySettings(next);
        this.particles.setParticlesQuality(next.particlesQuality);
        this.aiAgents.setOtherBallsVisible(next.showOtherBalls);
        this.unifiedWorld.setPolicyRestricted?.(Boolean(next.paidRandomItemsRestricted));
        this.saveManager.save(this.save);
      },
      onUnlockAllWorldsPreview: () => {
        this.sound.unlock();
        this.economy.unlockAllWorldsForPreview();
        this.snowball.setUnlockedWorlds(this.save.unlockedWorlds);
        this.quests.setStatMax('unlock_world_count', this.save.unlockedWorlds.length);
        this.checkAchievementsAndNotify();
        this.sound.playUpgradeHolyChord(true);
        this.particles.emitQuestOrAchievementBurst(this.snowball.getWorldCenterPosition());
        this.syncPlayerBaseVisual();
        this.saveManager.save(this.save);
        this.ui.showToast('🧪 已解锁全部 4 大主题区！3 座世界大门已全面敞开！', 'success');
        this.ui.openModal('worlds');
      },
      onResetSave: () => {
        this.sound.unlock();
        window.removeEventListener('beforeunload', this.onBeforeUnloadBound);
        this.saveManager.reset();
        window.location.reload();
      },
      onBuySku: (skuId: ShopSkuId) => {
        this.sound.unlock();
        const res = this.monetization.buySku(skuId);
        if (res.success) {
          this.checkAchievementsAndNotify();
          this.syncPlayerBaseVisual();
          this.saveManager.save(this.save);
          return true;
        }
        this.sound.playErrorBuzz();
        return false;
      },
      onGrantTestRobux: (amount: number) => {
        this.sound.unlock();
        this.sound.playCoinJingle(3);
        this.monetization.grantTestRobux(amount);
        this.ui.showToast(`💎 体验钱包已到账 +${amount} R$`, 'success');
      },
      onDismissStarterOffer: () => {
        this.monetization.dismissStarterOffer();
      },
      onThankServerEvent: () => {
        this.sound.unlock();
        const res = this.monetization.thankCurrentServerEvent();
        if (res.success) {
          this.sound.playThankChime();
          this.particles.emitServerThanksHearts(this.snowball.getWorldCenterPosition(), 16);
          this.pushChat({
            sender: this.save.playerName || 'Snowballer',
            senderColor: '#4ade80',
            text: 'ty!! 感谢大佬降下全服福泽！',
            kind: 'player',
            prestigeTier: this.monetization.getPrestigeTier(),
          });
          this.ui.showToast(
            `已致谢！领谢礼 +${res.coinsAwarded.toLocaleString()} 金币 & +${res.feastExpAwarded} EXP！`,
            'success'
          );
          this.saveManager.save(this.save);
        } else {
          this.sound.playErrorBuzz();
          this.ui.showToast('本场派对已经感谢过啦！', 'info');
        }
      },
      onToggleMute: () => {
        this.sound.unlock();
        const muted = this.sound.toggleMute();
        this.save.muted = muted;
      },
      onSendChat: (text: string) => {
        const cleaned = text.trim().slice(0, 120);
        if (!cleaned) return;
        this.pushChat({
          sender: this.save.playerName || 'Snowballer',
          senderColor: '#4ade80',
          text: cleaned,
          kind: 'player',
          prestigeTier: this.monetization.getPrestigeTier(),
        });
      },
      onConfirmStartProfile: (playerName: string, presetId: AvatarPresetId) => {
        this.sound.unlock();
        this.sound.playUiClick();
        const profile = this.liveops.updateProfile(playerName, presetId);
        const preset = AVATAR_PRESET_MAP[profile.avatarPresetId];
        updateAvatarAppearance(
          this.playerAvatar,
          profile.playerName,
          preset.torsoColor,
          preset.hatColor
        );
        this.hasEnteredGame = true;
        this.input.setEnabled(true);
        this.syncPlayerBaseVisual();
        this.saveManager.save(this.save);
        const frontline = this.getFrontlineWorldId();
        if (frontline !== 'w1') {
          this.frontlineCannonGuideSec = 6.0;
          const frontlineName = WORLDS_CONFIG[frontline].name;
          this.pushChat({
            sender: '全服快讯',
            senderColor: '#facc15',
            text: `👑 【${frontlineName} 大佬】${profile.playerName} 降临居民区！右转 3 步专属空降炮直飞前线！`,
            kind: 'event',
          });
          this.ui.showToast(
            `👑 欢迎归来，${profile.playerName}！收完菜右转 3 步踩专属空降炮直飞 ${frontlineName}！`,
            'success'
          );
        } else {
          this.ui.showToast(`欢迎加入雪球大冒险，${profile.playerName}！`, 'success');
        }
      },
      onClaimPlaytimeReward: (tierId: string) => {
        this.sound.unlock();
        const res = this.liveops.claimPlaytimeReward(tierId);
        if (res.ok) {
          this.sound.playGiftClaim();
          const pos = this.snowball.getWorldCenterPosition();
          this.particles.emitCoinArcToTarget(pos, this.getHomeSleighWorldPos(), 10);
          if (res.speciesGranted) {
            this.sound.playRareDiscovery();
            this.particles.emitDiscoveryBurst(pos, '#f43f5e');
          }
          this.syncSnowballModifiers();
          this.syncPlayerBaseVisual();
          this.saveManager.save(this.save);
        } else {
          this.sound.playErrorBuzz();
        }
        return { ok: res.ok, message: res.message };
      },
      onSpinWheel: (mode: 'free' | 'ticket' | 'robux' | 'robux_10') => {
        this.sound.unlock();
        const res = this.liveops.spinWheel(mode, Date.now(), {
          paidRandomItemsRestricted: Boolean(this.save.settings.paidRandomItemsRestricted),
        });
        if (res.ok) {
          this.sound.playWheelTick();
          const pos = this.snowball.getWorldCenterPosition();
          window.setTimeout(() => {
            if (this.disposed) return;
            this.sound.playWheelJackpot();
            this.particles.emitQuestOrAchievementBurst(pos);
            if (res.isGrandPrize || mode === 'robux_10') {
              this.sound.playRareDiscovery();
              this.particles.emitDiscoveryBurst(pos, '#22d3ee');
            }
          }, 2400);
          this.syncSnowballModifiers();
          this.syncPlayerBaseVisual();
          this.saveManager.save(this.save);
        } else {
          this.sound.playErrorBuzz();
        }
        return res;
      },
      onUsePotion: (potionId: PotionId) => {
        this.sound.unlock();
        const res = this.liveops.usePotion(potionId);
        if (res.ok) {
          this.sound.playPotionActivate();
          this.particles.emitUpgradeSparkle(this.snowball.getWorldCenterPosition(), true);
          this.syncSnowballModifiers();
          this.saveManager.save(this.save);
        } else {
          this.sound.playErrorBuzz();
        }
        return { ok: res.ok, message: res.message };
      },
      onRedeemCode: (code: string) => {
        this.sound.unlock();
        const res = this.liveops.redeemCode(code);
        if (res.ok) {
          this.sound.playGiftClaim();
          this.particles.emitQuestOrAchievementBurst(this.snowball.getWorldCenterPosition());
          this.syncSnowballModifiers();
          this.syncPlayerBaseVisual();
          this.saveManager.save(this.save);
        } else {
          this.sound.playErrorBuzz();
        }
        return res;
      },
      onDismissDiscovery: () => {
        this.liveops.dismissDiscovery();
      },
      onTriggerEasterEgg: (eggId: EasterEggId) => {
        this.sound.unlock();
        this.triggerEasterEgg(eggId, true);
      },
      onDismissEasterEggBanner: () => {
        this.easterEggs.dismissBanner();
      },
      onReturnToHub: () => {
        this.sound.unlock();
        this.returnToHub();
      },
      onUnstuckToHub: () => {
        this.sound.unlock();
        this.dropCannonFlight = null;
        this.activeEggStunt = null;
        this.snowball.setForcedVerticalOffset(null);
        this.hitchhikeState = {
          active: false,
          targetWorldId: null,
          hostNeighborId: null,
          hostName: null,
          rewardCapMultiplier: 1,
        };
        this.sound.playUiClick();
        this.switchWorldInternal('plaza');
        this.snowball.setLocomotionMode('walking', true);
        if (this.getFrontlineWorldId() !== 'w1') {
          this.frontlineCannonGuideSec = 4.5;
        }
        this.saveManager.save(this.save);
        this.pushSnapshotNow();
        this.ui.showToast('🛟 已安全脱离卡死并返回中心广场出生点！', 'info');
      },
      onLaunchFrontline: (worldId) => {
        this.sound.unlock();
        this.launchFrontline(worldId, false);
      },
      onHitchhikeNeighbor: (neighborId) => {
        this.sound.unlock();
        this.hitchhikeNeighbor(neighborId);
      },
      onHitchhikeWorld: (worldId, hostName) => {
        this.sound.unlock();
        this.hitchhikeWorld(worldId, hostName);
      },
    };
  }

  private pushSnapshotNow(): void {
    this.ui.update(this.buildSnapshot(this.events.getActiveEvents(), this.snowball.getState()));
  }

  private triggerEasterEgg(eggId: EasterEggId, fromClick = false): void {
    const curWorld = getWorldIdForPosition(this.snowball.position.x, this.snowball.position.z);
    const worldMult = WORLDS_CONFIG[curWorld].economyTierMultiplier;
    const outcome = this.easterEggs.triggerEgg(eggId, worldMult);

    if (!outcome.ok) {
      if (fromClick && outcome.reason === 'cooldown') {
        this.sound.playUiClick();
        this.ui.showToast(`彩蛋冷却中... 还剩 ${outcome.cooldownRemainingSec}s`, 'info');
      }
      return;
    }

    const cfg = getEasterEggConfig(eggId);
    this.unifiedWorld.triggerEasterEggVisual(eggId);
    this.sound.playEasterEggSfx(eggId, outcome.isFirstDiscovery, outcome.discoveredCount);
    this.particles.triggerEasterEggParticles(eggId, cfg.position);

    if (eggId === 'egg_chimney_cannon') {
      this.juice.triggerShake('cannon_launch');
      this.activeEggStunt = {
        kind: 'cannon',
        elapsed: 0,
        duration: 2.2,
        startX: this.snowball.position.x,
        startZ: this.snowball.position.z,
        endX: -24,
        endZ: -48,
      };
    } else if (eggId === 'egg_fortune_gong') {
      this.juice.triggerShake('gong_boom');
    } else if (eggId === 'egg_dj_yeti') {
      this.juice.triggerShake('disco_drop');
    } else if (eggId === 'egg_ufo_abduct') {
      this.juice.triggerShake('bounce_land');
      this.activeEggStunt = {
        kind: 'ufo',
        elapsed: 0,
        duration: 2.0,
      };
    } else {
      this.juice.triggerShake('stick_rare');
    }

    if (outcome.bonusDiameterGain > 0) {
      this.snowball.addDiameterBonus(outcome.bonusDiameterGain);
    }

    if (eggId === 'egg_giant_duck' && outcome.speciesGranted) {
      this.sound.playRareDiscovery();
    }

    const isBigHead = this.easterEggs.getBigHeadRemainingSec() > 0;
    if (isBigHead !== this.lastBigHeadActive) {
      this.lastBigHeadActive = isBigHead;
      setBigHeadMode(this.playerAvatar, isBigHead);
    }

    this.pushChat({
      sender: cfg.title,
      senderColor: cfg.accentColor,
      text: cfg.punchline,
      kind: 'event',
    });

    if (outcome.completedAllEight) {
      this.sound.playUpgradeHolyChord(true);
      this.ui.showToast('【整活大师】达成! 解锁 +15% 永久全局金币 & 墨镜整活鸭皇!', 'success');
      this.pushChat({
        sender: '全服金榜',
        senderColor: '#facc15',
        text: '【整活大师】达成! 解锁 +15% 永久全局金币 & 墨镜整活鸭皇!',
        kind: 'event',
      });
    }

    this.checkAchievementsAndNotify();
    this.syncSnowballModifiers();
    this.syncPlayerBaseVisual();
    this.saveManager.save(this.save);
    this.pushSnapshotNow();
  }

  private updateEasterEggStunt(dt: number): void {
    const stunt = this.activeEggStunt;
    if (!stunt) return;

    stunt.elapsed += dt;
    const t = Math.min(1, stunt.elapsed / stunt.duration);

    if (stunt.kind === 'cannon') {
      this.snowball.position.x = THREE.MathUtils.lerp(stunt.startX, stunt.endX, t);
      this.snowball.position.z = THREE.MathUtils.lerp(stunt.startZ, stunt.endZ, t);
      const arcY = 4 * 32 * t * (1 - t);
      this.snowball.setForcedVerticalOffset(arcY);
      this.playerSnowballMesh.spinGroup.rotation.x -= dt * 8.5;
      if (Math.random() < 0.65) {
        this.particles.emitRollTrail(
          this.snowball.getWorldCenterPosition(),
          this.snowball.getState().radius,
          'w1',
          true,
          1.8
        );
      }
      if (t >= 1) {
        this.activeEggStunt = null;
        this.snowball.setForcedVerticalOffset(null);
        this.particles.emitBounceShockwave({ x: stunt.endX, y: 0.4, z: stunt.endZ }, 16);
        this.juice.triggerShake('bounce_land');
      }
    } else {
      const hoverY = Math.sin(t * Math.PI) * 11;
      this.snowball.setForcedVerticalOffset(hoverY);
      this.playerSnowballMesh.spinGroup.rotation.y += dt * 12;
      if (t >= 1) {
        this.activeEggStunt = null;
        this.snowball.setForcedVerticalOffset(null);
        this.snowball.applyTempBoost(1.6, 4.0);
        this.particles.showPopup('外星退货喷射 +60%!', this.snowball.getWorldCenterPosition(), '#22d3ee', true, 1.2);
      }
    }
  }

  private pushChat(msg: Omit<ChatMessage, 'id' | 'timestamp'>): void {
    this.chatMessages.push({
      ...msg,
      id: `chat_${this.chatSeq++}`,
      timestamp: Date.now(),
    });
    if (this.chatMessages.length > MAX_CHAT_HISTORY) {
      this.chatMessages.splice(0, this.chatMessages.length - MAX_CHAT_HISTORY);
    }
  }

  private handleCanvasClick(e: MouseEvent): void {
    if (!this.hasEnteredGame || this.input.didDragRecently()) return;
    this.sound.unlock();
    const rect = this.canvas.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    // 统一 3D 场景直接射线点击交互（依托 BaseBuilder / CrossroadWorldBuilder / WorldBuilder / AvatarFactory 的 interactiveKind）
    const targets: THREE.Object3D[] = [this.unifiedWorld.root];
    if (this.thiefBearMesh.visible) {
      targets.push(this.thiefBearMesh);
    }

    const hits = this.raycaster.intersectObjects(targets, true);
    for (const hit of hits) {
      let cur: THREE.Object3D | null = hit.object;
      while (cur) {
        const kind = cur.userData?.interactiveKind as string | undefined;
        if (kind === 'easter_egg' && typeof cur.userData?.easterEggId === 'string') {
          const eggId = cur.userData.easterEggId as EasterEggId;
          const cfg = getEasterEggConfig(eggId);
          const dist = Math.hypot(
            this.snowball.position.x - cfg.position.x,
            this.snowball.position.z - cfg.position.z
          );
          if (dist <= 28) {
            this.triggerEasterEgg(eggId, true);
          } else {
            this.sound.playUiClick();
            this.ui.showToast(`再靠近一点 (${Math.round(dist)}m) 即可整活【${cfg.title}】！`, 'info');
          }
          return;
        }
        if (kind === 'thief_bear') {
          this.uiCallbacks.onClickThiefBear();
          return;
        }
        if (kind === 'offline_pinata' && cur.userData?.slotIndex === 0) {
          if (this.farm.getPendingOfflinePinata()) {
            this.sound.playUiClick();
            this.ui.openModal('offline_pinata');
            return;
          }
        }
        if (kind === 'sleigh_bell' && cur.userData?.slotIndex === 0) {
          this.uiCallbacks.onManualDispatchSleigh();
          return;
        }
        if (kind === 'snowball_station' && cur.userData?.slotIndex === 0) {
          this.sound.playUiClick();
          this.ui.openUpgradeModal('snowball');
          return;
        }
        if (kind === 'stamina_station' && cur.userData?.slotIndex === 0) {
          this.sound.playUiClick();
          this.ui.openUpgradeModal('stamina');
          return;
        }
        if (kind === 'starter_cart') {
          this.sound.playUiClick();
          this.ui.openModal('shop', this.save.starterPackPurchased ? 'passes' : 'starter');
          return;
        }
        if (kind === 'crate_station' && cur.userData?.slotIndex === 0) {
          this.sound.playUiClick();
          this.ui.openModal('wheel');
          return;
        }
        if (kind === 'world_sign' && cur.userData?.slotIndex === 0) {
          this.sound.playUiClick();
          this.ui.openModal('worlds');
          return;
        }
        if (kind === 'vip_easel' && cur.userData?.slotIndex === 0) {
          this.sound.playUiClick();
          this.ui.openModal('shop', 'passes');
          return;
        }
        if (kind === 'cashout_target_pad' && cur.userData?.slotIndex === 0) {
          this.uiCallbacks.onRecallAndPop();
          return;
        }
        if (kind === 'fly_home_catapult') {
          this.sound.playUiClick();
          this.ui.showToast('滚入 FLY HOME! 弹射台即可直接飞回 59m 黄金靶盘砸奖!', 'info');
          return;
        }
        if (kind === 'fragile_wall') {
          this.sound.playUiClick();
          this.ui.showToast('球径达标可正面撞碎全宽脆障墙！长按 Space 蓄力猛砸还享 +0.2m 破墙加成!', 'info');
          return;
        }
        if (kind === 'tree_station' && cur.userData?.slotIndex === 0) {
          this.sound.playUiClick();
          this.ui.openUpgradeModal('tree');
          return;
        }
        if (kind === 'upgrade_station' && cur.userData?.slotIndex === 0) {
          this.sound.playUiClick();
          const tab = cur.userData?.tab;
          this.ui.openUpgradeModal(
            tab === 'tree' ? 'tree' : tab === 'stamina' ? 'stamina' : 'snowball'
          );
          return;
        }
        if (kind === 'portal_cannon') {
          const slotIdx = cur.userData?.slotIndex as number | undefined;
          if (slotIdx === 0 || cur.userData?.isPlayerCannon) {
            this.sound.playUiClick();
            this.launchFrontline(undefined, true);
            return;
          }
          if (typeof slotIdx === 'number' && slotIdx > 0) {
            const neighbor = this.aiAgents.getSnapshots().find((n) => n.slotIndex === slotIdx);
            if (neighbor) {
              this.hitchhikeNeighbor(neighbor.id);
              return;
            }
          }
        }
        if (kind === 'player_launch_cannon') {
          this.sound.playUiClick();
          this.launchFrontline(undefined, true);
          return;
        }
        if (kind === 'neighbor_portal' && typeof cur.userData?.neighborSlot === 'number') {
          const slotIdx = cur.userData.neighborSlot as number;
          const neighbor = this.aiAgents.getSnapshots().find((n) => n.slotIndex === slotIdx);
          if (neighbor) {
            this.hitchhikeNeighbor(neighbor.id);
            return;
          }
        }
        if (kind === 'neighbor_base' && typeof cur.userData?.slotIndex === 'number') {
          const slotIdx = cur.userData.slotIndex as number;
          if (slotIdx > 0) {
            const neighbor = this.aiAgents.getSnapshots().find((n) => n.slotIndex === slotIdx);
            if (neighbor) {
              this.sound.playUiClick();
              this.ui.openNeighborInspect(neighbor.id);
              return;
            }
          }
        }
        if (kind === 'plaza_shop_wheel') {
          this.sound.playUiClick();
          this.ui.openModal('wheel');
          return;
        }
        if (kind === 'plaza_pass_showcase') {
          this.sound.playUiClick();
          this.ui.openModal('shop', 'passes');
          return;
        }
        if (kind === 'plaza_party_altar' || kind === 'top_gifter_statue' || kind === 'top_gifter') {
          this.sound.playUiClick();
          this.ui.openModal('shop', 'events');
          return;
        }
        if (kind === 'island_return_portal') {
          this.returnToHub();
          return;
        }
        if (kind === 'north_start_arch') {
          this.sound.playUiClick();
          this.ui.showToast('冲过 62m 星光起跑门即刻展开大雪球开滚！', 'info');
          return;
        }
        if (kind === 'north_world_gate' || kind === 'sky_island_lod' || kind === 'world_gate') {
          this.sound.playUiClick();
          this.ui.openModal('worlds');
          return;
        }
        if (kind === 'plaza_podium') {
          this.sound.playUiClick();
          this.ui.openModal('leaderboard');
          return;
        }
        if (kind === 'plaza_boss') {
          this.uiCallbacks.onSummonOrJoinBoss();
          return;
        }
        cur = cur.parent;
      }
    }
  }

  private handleResize(): void {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private loop = (nowMs: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const rawDt = Math.min(0.06, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;

    // 1. 恢复相机基准态再更新系统
    this.juice.restoreCamera(this.camera);
    const dt = this.juice.consumeEffectiveDt(rawDt);

    this.elapsedSessionSec += dt;
    this.stationProximityCooldown = Math.max(0, this.stationProximityCooldown - dt);
    this.launchCannonCooldownSec = Math.max(0, this.launchCannonCooldownSec - dt);
    this.dashChargeSoundCooldownSec = Math.max(0, this.dashChargeSoundCooldownSec - dt);
    if (this.hasEnteredGame && this.frontlineCannonGuideSec > 0) {
      this.frontlineCannonGuideSec = Math.max(0, this.frontlineCannonGuideSec - dt);
    }

    // 处理 0.6s 神秘金蛋破壳高光揭示队列与横幅倒计时
    if (this.latestEggRevealRemainingSec > 0) {
      this.latestEggRevealRemainingSec = Math.max(0, this.latestEggRevealRemainingSec - dt);
      if (this.latestEggRevealRemainingSec <= 0) {
        this.latestEggReveal = null;
      }
    }
    for (let i = this.pendingEggReveals.length - 1; i >= 0; i--) {
      const item = this.pendingEggReveals[i]!;
      item.delaySec -= dt;
      if (item.delaySec <= 0) {
        this.pendingEggReveals.splice(i, 1);
        this.latestEggReveal = item.event;
        this.latestEggRevealRemainingSec = 4.8;
        this.particles.emitMysteryEggCrackBurst(item.pos, item.accentColor, item.isRare);
        this.particles.showPopup(
          `${item.event.displayName}!`,
          { x: item.pos.x, y: item.pos.y + 1.5, z: item.pos.z },
          item.accentColor,
          true,
          1.45
        );
        this.pushSnapshotNow();
      }
    }

    this.input.setEnabled(this.hasEnteredGame && !this.ui.isModalOpen());
    this.input.update(dt);
    this.easterEggs.tick();

    const isBigHead = this.easterEggs.getBigHeadRemainingSec() > 0;
    if (isBigHead !== this.lastBigHeadActive) {
      this.lastBigHeadActive = isBigHead;
      setBigHeadMode(this.playerAvatar, isBigHead);
    }

    // 2. 更新正式版 LiveOps 在线计时、到期药水/体验券转化提示、首充延迟触发与农场/事件系统
    const liveTick = this.liveops.tick(dt, this.hasEnteredGame);
    for (const expired of liveTick.expiredPotions) {
      this.ui.showToast(expired.message, 'info');
    }
    for (const expiredVoucher of liveTick.expiredVouchers) {
      this.syncSnowballModifiers();
      const voucherMsg =
        expiredVoucher === 'portable_beam'
          ? '⏱️ 5分钟【随身光束 & 0CD 瞬移】体验券已到期！商城 5 大 Pass 可永久解锁！'
          : '⏱️ 5分钟【双精灵超导自动捕获】体验券已到期！商城 P2 Pass 可永久解锁！';
      this.ui.showToast(voucherMsg, 'info');
    }
    const hasTrialNow = Boolean(this.liveops.getActiveTrialPet());
    if (hasTrialNow !== this.lastHadTrialPet) {
      this.syncParadePets();
    }
    if (this.hasEnteredGame) {
      this.enteredElapsedSec += dt;
      this.monetization.updateStarterOfferTrigger(this.enteredElapsedSec);
      if (!this.starterShownToast && this.monetization.isPendingStarterOffer()) {
        this.starterShownToast = true;
      }
    }

    // 检查是否在西翼广场暖心篝火圈内（一体化大世界直达 {-82, 0, 78}）
    const campDx = this.snowball.position.x - PLAZA_CONFIG.campfirePosition.x;
    const campDz = this.snowball.position.z - PLAZA_CONFIG.campfirePosition.z;
    const inAfkCircle =
      campDx * campDx + campDz * campDz <= PLAZA_CONFIG.campfireRadius * PLAZA_CONFIG.campfireRadius;
    this.events.setInAfkCircle(inAfkCircle);

    const sbStatePre = this.snowball.getState();
    this.farm.update(dt, { isPlayerNearHome: sbStatePre.isNearHomePad });
    this.events.update(dt, { aiParticipantsCount: 4 });
    this.modifierSyncTimer += dt;
    if (this.modifierSyncTimer >= 0.25) {
      this.modifierSyncTimer = 0;
      this.syncSnowballModifiers();
    }

    // 3. 更新玩家假物理滚球 + 拖尾粒子
    const activeArm0World = this.worldManager.getActiveArm0WorldId();
    const hasRainbowTrail =
      this.economy.hasPass('pass_d') || this.save.calendar.unlockedRainbowTrail;
    const preZoneId = getWorldIdForPosition(
      this.snowball.position.x,
      this.snowball.position.z,
      activeArm0World
    );
    this.prevBallPos.copy(this.snowball.position);
    if (this.dropCannonFlight) {
      this.updateDropCannonFlight(dt);
    } else if (this.activeEggStunt) {
      this.updateEasterEggStunt(dt);
    } else {
      this.snowball.update(
        dt,
        this.input,
        (isGolden, worldId) => WorldBuilder.createFoodMesh(worldId, isGolden),
        (worldPos, speed) => {
          this.particles.emitRollTrail(
            worldPos,
            this.snowball.getState().radius,
            preZoneId,
            hasRainbowTrail,
            Math.min(2, speed / 18)
          );
        }
      );
    }

    // 实时判定当前所处区域并平滑同步统一明亮昼光/BGM
    const activeWorldId = this.dropCannonFlight
      ? this.worldManager.getActiveWorldId()
      : getWorldIdForPosition(this.snowball.position.x, this.snowball.position.z, activeArm0World);
    if (!this.dropCannonFlight && this.worldManager.setActiveZoneWithoutTeleport(activeWorldId)) {
      this.save.currentWorld = activeWorldId;
      this.sound.setBgmWorld(activeWorldId);
      this.aiAgents.onPlayerWorldChanged(activeWorldId);
    }

    // 滚球靠近 8 大病毒式整活彩蛋自动触发判定（0-GC 坐标平方距离 + 本地防抖）
    if (this.hasEnteredGame && !this.activeEggStunt) {
      const nowEggMs = Date.now();
      for (const eggCfg of EASTER_EGG_CONFIGS) {
        const debounceUntil = this.eggProximityUntil[eggCfg.id] ?? 0;
        if (nowEggMs < debounceUntil) continue;
        const dx = this.snowball.position.x - eggCfg.position.x;
        const dz = this.snowball.position.z - eggCfg.position.z;
        if (dx * dx + dz * dz <= eggCfg.triggerRadius * eggCfg.triggerRadius) {
          this.eggProximityUntil[eggCfg.id] = nowEggMs + 1500;
          this.triggerEasterEgg(eggCfg.id, false);
          break;
        }
      }
    }

    const sbState = this.snowball.getState();
    this.playerSnowballMesh.setFeverVisual(sbState.fever.active);
    this.playerSnowballMesh.update(dt, sbState.boostRemainingSec > 0 || sbState.fever.active);

    if ((sbState.dashChargePct ?? 0) > 0.05 && this.dashChargeSoundCooldownSec <= 0) {
      this.dashChargeSoundCooldownSec = 0.09;
      this.sound.playDashChargeRise(sbState.dashChargePct ?? 0);
    }

    // Arm 0 Zone B 7 大开放摊位 + Zone A 许愿树踩踏交互 + 邻居展台快捷查看
    const armLoc = worldToArmLocal(this.snowball.position.x, this.snowball.position.z);
    const inPlayerYard = armLoc.armIndex === 0 && (armLoc.zone === 'yard_zone_a' || armLoc.zone === 'yard_divider' || armLoc.zone === 'yard_zone_b');
    if (
      inPlayerYard &&
      this.snowball.getLocomotionMode() === 'walking' &&
      !this.dropCannonFlight &&
      !this.ui.isModalOpen() &&
      !sbState.isAutoRolling
    ) {
      const plot = this.unifiedWorld.basePlots[0];
      if (plot && this.stationProximityCooldown <= 0) {
        const st = plot.getStationWorldPositions();
        const px = this.snowball.position.x;
        const pz = this.snowball.position.z;
        const nearDistSq = (pos: Vec3, r = 2.4) =>
          (px - pos.x) * (px - pos.x) + (pz - pos.z) * (pz - pos.z) < r * r;

        if (nearDistSq(st.l1Size)) {
          this.stationProximityCooldown = 5.0;
          this.sound.playUiClick();
          this.ui.openUpgradeModal('snowball');
        } else if (nearDistSq(st.r2Speed)) {
          this.stationProximityCooldown = 5.0;
          this.sound.playUiClick();
          this.ui.openUpgradeModal('stamina');
        } else if (nearDistSq(st.l3Crates)) {
          this.stationProximityCooldown = 5.0;
          this.sound.playUiClick();
          this.ui.openModal('wheel');
        } else if (nearDistSq(st.l4Worlds)) {
          this.stationProximityCooldown = 5.0;
          this.sound.playUiClick();
          this.ui.openModal('worlds');
        } else if (nearDistSq(st.l2Starter)) {
          this.stationProximityCooldown = 5.0;
          this.sound.playUiClick();
          this.ui.openModal('shop', this.save.starterPackPurchased ? 'passes' : 'starter');
        } else if (nearDistSq(st.r3Vip)) {
          this.stationProximityCooldown = 5.0;
          this.sound.playUiClick();
          this.ui.openModal('shop', 'passes');
        } else if (nearDistSq(st.r1Sell, 2.6) && this.farm.getSleighState().pendingGiftCount > 0) {
          this.stationProximityCooldown = 3.0;
          this.uiCallbacks.onManualDispatchSleigh();
        } else if (nearDistSq(st.treeStation, 2.6)) {
          this.stationProximityCooldown = 5.0;
          this.sound.playUiClick();
          this.ui.openUpgradeModal('tree');
        }
      }
    }

    // 走近 Arm 1/2/3 邻居前院时激活快捷【围观】交互条
    let nearbyNeighbor: { id: string; displayName: string; petCount: number } | null = null;
    if (armLoc.zone !== 'track') {
      let bestDistSq = 22 * 22;
      for (const n of this.aiAgents.getSnapshots()) {
        const nPlot = HOME_BASE_PLOTS[n.slotIndex];
        if (!nPlot) continue;
        const dx = this.snowball.position.x - nPlot.origin.x;
        const dz = this.snowball.position.z - nPlot.origin.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          nearbyNeighbor = {
            id: n.id,
            displayName: n.displayName,
            petCount: n.showcasePets.length,
          };
        }
      }
    }
    const nextNearbyId = nearbyNeighbor?.id ?? null;
    if (nextNearbyId !== this.lastNearbyNeighborId) {
      this.lastNearbyNeighborId = nextNearbyId;
      this.ui.setNearbyNeighborInspect(nearbyNeighbor);
    }

    // 新手地面发光箭头 + 满球/MAX! 回 59m 靶盘绿色指引
    this.tutorialGuide.update(dt, {
      firstPopCompleted: this.save.firstPopCompleted,
      activeWorldId,
      activeTrackWorldId: activeArm0World,
      ballPos: this.snowball.position,
      ballDiameter: sbState.diameter,
      stuckPetCount: sbState.stuckPetCount,
      stuckFoodCount: sbState.stuckFoodCount,
      fieldFoods: this.snowball.getFieldFoods(),
      fieldPets: this.snowball.getFieldPets(),
      isFullSnowball: sbState.stuckPetCount >= sbState.maxStickCapacity,
      isMaxCharged: sbState.isMaxCharged,
      locomotionMode: sbState.locomotionMode,
      hasPortableBeamAccess: this.economy.hasPortableBeamAccess(),
      highestUnlockedWorld: activeArm0World,
    });

    // 首次粘满雪球或达到 MAX! 时弹出回盘引导
    if (
      !this.save.firstPopCompleted &&
      !this.fullBallHintShown &&
      (sbState.stuckPetCount >= sbState.maxStickCapacity || sbState.isMaxCharged)
    ) {
      this.fullBallHintShown = true;
      this.ui.showToast('雪球已满载/MAX! 顺着绿色箭头冲回 59m 黄金靶盘砸奖开蛋!', 'success');
    }

    // 4. 更新玩家 Q 版方块人（最短弧平滑转向 + 平滑贴球距 + 720° 无害陀螺受击旋转）& 冠军神兽随行巡游
    const movedX = this.snowball.position.x - this.prevBallPos.x;
    const movedZ = this.snowball.position.z - this.prevBallPos.z;
    const movedDist = Math.hypot(movedX, movedZ);
    const isMoving = movedDist > 0.008;
    const spinRad = this.snowball.getPlayerSpinRotationRad();
    this.playerSnowballMesh.root.rotation.y = 0;
    if (isMoving && spinRad <= 0) {
      const targetHeading = Math.atan2(movedX, movedZ);
      const diff = Math.atan2(
        Math.sin(targetHeading - this.avatarHeadingRad),
        Math.cos(targetHeading - this.avatarHeadingRad)
      );
      this.avatarHeadingRad += diff * (1 - Math.exp(-10 * dt));
    }
    if (spinRad > 0) {
      this.playerAvatar.rotation.y += spinRad * dt * 8;
    } else {
      this.playerAvatar.rotation.y = this.avatarHeadingRad;
    }
    const isWalkingMode = sbState.locomotionMode === 'walking';
    const targetBackOffset = isWalkingMode ? 0 : sbState.radius + 1.15;
    this.currentBackOffset = THREE.MathUtils.lerp(
      this.currentBackOffset,
      targetBackOffset,
      1 - Math.exp(-10 * dt)
    );
    const yawAngle = this.avatarHeadingRad;
    const avatarY = this.snowball.getActiveVerticalOffset();
    this.playerAvatar.position.set(
      this.snowball.position.x - Math.sin(yawAngle) * this.currentBackOffset,
      avatarY,
      this.snowball.position.z - Math.cos(yawAngle) * this.currentBackOffset
    );
    animateAvatar(this.playerAvatar, dt, {
      isMoving,
      isPushingBall: isMoving && !isWalkingMode,
      speedMultiplier: sbState.boostRemainingSec > 0 || sbState.fever.active ? 1.5 : 1,
    });

    if (this.paradePets.length > 0) {
      const offsets = getPrestigeFollowerOffsets(this.paradePets.length);
      const cosY = Math.cos(yawAngle);
      const sinY = Math.sin(yawAngle);
      this.paradePets.forEach((entry, idx) => {
        const off = offsets[idx] ?? { x: 0, z: 2.5 };
        // 按角色朝向旋转编队偏移，紧跟在角色身后与两翼
        const rx = off.x * cosY + off.z * sinY;
        const rz = -off.x * sinY + off.z * cosY;
        const tx = this.playerAvatar.position.x + rx;
        const tz = this.playerAvatar.position.z + rz;
        entry.currentPos.x = THREE.MathUtils.lerp(entry.currentPos.x, tx, 1 - Math.exp(-8 * dt));
        entry.currentPos.z = THREE.MathUtils.lerp(entry.currentPos.z, tz, 1 - Math.exp(-8 * dt));
        entry.mesh.position.set(entry.currentPos.x, 0, entry.currentPos.z);
        entry.mesh.rotation.y = yawAngle;
        animatePet(entry.mesh, dt, isMoving ? 'run' : 'idle');
      });
    }

    // 5. 更新偷货雪熊与封箱笼视觉（一体化大陆同图显隐）
    const bear = this.events.getThiefBearState();
    if (bear.active) {
      this.thiefBearMesh.visible = true;
      this.thiefBearMesh.position.set(bear.position.x, 0, bear.position.z);
      animateThiefBear(this.thiefBearMesh, dt);
      this.snowball.setThiefBearTarget(true, bear.worldId, this.thiefBearMesh.position);
    } else {
      this.thiefBearMesh.visible = false;
    }

    if (this.thiefCageTimer > 0) {
      this.thiefCageTimer -= dt;
      if (this.thiefCageTimer <= 0) {
        this.thiefCageMesh.visible = false;
      }
    }

    // 6. 更新 5 名 AI 邻居与南端神兽炫耀大道基地展示（含 6~8 只全编大号神兽 + 通天光柱 + Prestige 基地进化）
    const baseAdapter: BasePlotVisualAdapter = {
      updateBaseVisual: (
        slotIndex,
        treeLevel,
        ownerName,
        ownerColor,
        showcasePets: NeighborShowcasePet[],
        sleighProgress,
        agentCurrentWorld,
        prestigeTier,
        isTopGifter
      ) => {
        const plot = this.unifiedWorld.basePlots[slotIndex];
        if (!plot) return;
        plot.setPrestigeTier(prestigeTier, 0);
        plot.setTreeLevel(treeLevel, 0, false);
        plot.setSleighState(Math.round(sleighProgress * 6), sleighProgress > 0.94);
        plot.setSignboard({
          ownerName,
          isLocalPlayer: false,
          currentWorld: agentCurrentWorld,
          treeLevel,
          isTopGifter,
        });
        plot.setNeighborShowcasePets(showcasePets);
        void ownerColor;
      },
    };
    const bossState = this.events.getBossState();
    this.aiAgents.update(dt, bossState.active, baseAdapter);

    // 7. 天空黄金巨像跟随玩家前景天际线，并驱动全大陆弹跳垫/Boss/W2潮汐/TopGifter雕像/Top3领奖台动画
    if (this.unifiedWorld.skyColossus.root.visible) {
      const targetAnchorX = WORLDS_CONFIG[activeWorldId].center.x;
      const targetAnchorZ = this.snowball.position.z - 115;
      this.unifiedWorld.skyColossus.root.position.x = THREE.MathUtils.lerp(
        this.unifiedWorld.skyColossus.root.position.x,
        targetAnchorX,
        1 - Math.exp(-4 * dt)
      );
      this.unifiedWorld.skyColossus.root.position.z = THREE.MathUtils.lerp(
        this.unifiedWorld.skyColossus.root.position.z,
        targetAnchorZ,
        1 - Math.exp(-3 * dt)
      );
    }
    this.unifiedWorld.update(dt, {
      bossState,
      tideActive: this.events.isEventActive('w2_tide'),
      topGifterName: this.monetization.getTopGifterName(),
      top3Entries: this.buildTop3PodiumEntries(),
    });
    this.unifiedWorld.updateSkyIslands(dt, this.save.unlockedWorlds);

    // 8. 周期性同步自家基地、全球天气粒子、Fever 粒子喷泉与全服事件粒子
    this.baseSyncTimer += dt;
    if (this.baseSyncTimer >= 0.35) {
      this.baseSyncTimer = 0;
      this.syncPlayerBaseVisual();
    }

    const ballCenter = this.snowball.getWorldCenterPosition();
    this.particles.emitWorldWeatherStep(activeWorldId, ballCenter, dt);
    if (sbState.fever.active) {
      this.particles.emitFeverTrailStep(ballCenter, sbState.radius, dt);
    }

    const activeEvents = this.events.getActiveEvents();
    this.eventParticleTimer += dt;
    if (this.eventParticleTimer >= 0.08 && activeEvents.length > 0) {
      const stepDt = this.eventParticleTimer;
      this.eventParticleTimer = 0;
      for (const ev of activeEvents) {
        this.particles.emitServerEventStep(ev.id, ballCenter, stepDt);
      }
    }

    // 9. 更新粒子与 Juice 曲线，并将 Squash 缩放作用于球壳
    this.particles.update(dt);
    this.juice.update(dt);
    const sq = this.juice.getBallSquashScale();
    this.playerSnowballMesh.root.scale.set(sq.x, sq.y, sq.z);

    // 10. 相机平滑跟随 + 连续景深缩放（无广场/赛道边界跳跃、零滚转防晕）
    const angles = this.input.getCameraAngles();
    const portraitDistBonus = (this.camera.aspect || 1) < 0.85 ? 11 : 0;
    const ballZoomOut =
      sbState.locomotionMode === 'walking'
        ? 0
        : Math.min(24, Math.max(0, sbState.diameter - 1.5) * 1.1);
    const targetDynamicDist = angles.distance + portraitDistBonus + ballZoomOut;
    this.smoothCamDist = THREE.MathUtils.lerp(
      this.smoothCamDist,
      targetDynamicDist,
      1 - Math.exp(-8 * dt)
    );
    const centerPos = this.snowball.getWorldCenterPosition();
    const lookUpOffset = 1.5 + Math.min(2.2, sbState.radius * 0.35);

    this.camLookTarget.lerp(
      this.tmpCamTarget.set(centerPos.x, centerPos.y + lookUpOffset, centerPos.z),
      1 - Math.exp(-8 * dt)
    );

    const horizDist = Math.cos(angles.pitch) * this.smoothCamDist;
    const vertDist = Math.sin(angles.pitch) * this.smoothCamDist;
    this.camDesiredPos.set(
      this.camLookTarget.x + Math.sin(angles.yaw) * horizDist,
      this.camLookTarget.y + vertDist,
      this.camLookTarget.z + Math.cos(angles.yaw) * horizDist
    );

    this.camera.position.lerp(this.camDesiredPos, 1 - Math.exp(-9 * dt));
    this.camera.lookAt(this.camLookTarget);

    this.juice.setSprintFov(sbState.boostRemainingSec > 0, 3.5);
    this.juice.applyToCamera(this.camera, 58);

    // 同步 3-Stop 渐变天空穹顶（跟随相机坐标）、云朵、天象、阴影与远端区域裁剪
    this.worldManager.update(dt, this.snowball.position, this.camera.position);

    // 11. 推送节流 UI 状态快照
    this.ui.update(this.buildSnapshot(activeEvents, sbState));

    // 12. 定期自动存档
    this.autoSaveTimer += dt;
    if (this.autoSaveTimer >= 8) {
      this.autoSaveTimer = 0;
      this.saveManager.save(this.save);
    }

    // 13. 渲染帧
    this.renderer.render(this.scene, this.camera);
  };

  private buildTop3PodiumEntries(): Top3PodiumEntry[] {
    const playerBest = this.pets.getBestPetSummary();
    const candidates = [
      {
        displayName: this.save.playerName || 'Snowballer',
        avatarColor: AVATAR_PRESET_MAP[this.save.avatarPresetId ?? 'classic_santa'].torsoColor,
        coins: Math.round(this.save.coins),
        treeLevel: this.save.treeLevel,
        bestPetSpeciesId: playerBest?.speciesId,
        bestPetMutation: playerBest?.mutation,
        bestPetSizeTier: playerBest?.sizeTier,
      },
      ...this.aiAgents.getSnapshots().map((n) => ({
        displayName: n.displayName,
        avatarColor: n.avatarColor,
        coins: n.coins,
        treeLevel: n.treeLevel,
        bestPetSpeciesId: n.bestPetSpeciesId,
        bestPetMutation: n.bestPetMutation,
        bestPetSizeTier: n.bestPetSizeTier,
      })),
    ].sort((a, b) => b.coins - a.coins);

    return candidates.slice(0, 3).map((item, idx) => ({
      rank: (idx + 1) as 1 | 2 | 3,
      displayName: item.displayName,
      avatarColor: item.avatarColor,
      subtitle: `${item.coins.toLocaleString()} 金币 · Lv.${item.treeLevel}`,
      bestPetSpeciesId: item.bestPetSpeciesId,
      bestPetMutation: item.bestPetMutation,
      bestPetSizeTier: item.bestPetSizeTier,
    }));
  }

  private buildSnapshot(
    activeEvents: ActiveServerEventState[],
    snowballState = this.snowball.getState()
  ): GameStateSnapshot {
    const prestigeTier: PrestigeTier = this.monetization.getPrestigeTier();
    const roomServerAuraPct = this.computeRoomServerAuraPct();
    const nextGoal = this.economy.computeNextGoal(snowballState);
    const hasUpgradeableAction = this.economy.hasUpgradeableAction();
    const worldUnlockCosts = this.economy.getWorldUnlockCostsMap();
    const activeWorldId = this.worldManager.getActiveWorldId();
    const isOnFloatingIsland = this.isFloatingWorldId(activeWorldId);
    const frontlineWorldId = this.getFrontlineWorldId();
    const hasPortableBeamAccess = this.economy.hasPortableBeamAccess();
    const hasSuperMagnetAccess = this.economy.hasSuperMagnetAccess();
    const plot0 = this.unifiedWorld.basePlots[0];
    let nearSlot0Cannon = false;
    if (plot0 && !isOnFloatingIsland) {
      const cp = plot0.getLaunchCannonWorldPosition();
      const dx = this.snowball.position.x - cp.x;
      const dz = this.snowball.position.z - cp.z;
      nearSlot0Cannon = dx * dx + dz * dz < 6.0 * 6.0;
    }
    const canLaunchFrontline = false;
    const armLocSnap = worldToArmLocal(this.snowball.position.x, this.snowball.position.z);
    const continentProgressPct =
      armLocSnap.zone === 'track'
        ? Math.max(0, Math.min(100, Math.round(((armLocSnap.localForward - 62) / (228 - 62)) * 100)))
        : 0;
    const continentRadar = this.aiAgents.getRadarPositions();
    const activeTrialPet = this.liveops.getActiveTrialPet();
    const trialPetRemainingSec = this.liveops.getTrialPetRemainingSec();
    const trialVouchersRemainingSec = this.liveops.getAllTrialVouchersRemainingSec();

    return {
      save: this.save,
      coinsPerSec: this.economy.getTotalCoinsPerSec(),
      globalMultiplier: this.economy.getGlobalMultiplier(),
      maxEquipSlots: this.economy.getMaxEquipSlots(),
      inventoryCapacity: 100,
      snowball: snowballState,
      sleigh: this.farm.getSleighState(),
      thiefBear: this.events.getThiefBearState(),
      boss: this.events.getBossState(),
      afkCircle: this.events.getAfkCircleState(),
      activeEvents,
      neighbors: this.aiAgents.getSnapshots(),
      chatMessages: this.chatMessages,
      worldCodexProgress: {
        w1: this.economy.getWorldCodexCount('w1'),
        w2: this.economy.getWorldCodexCount('w2'),
        w3: this.economy.getWorldCodexCount('w3'),
        w4: this.economy.getWorldCodexCount('w4'),
      },
      treeHeightMeters: getTreeHeightMeters(this.save.treeLevel),
      pendingStarterOffer: this.monetization.isPendingStarterOffer(),
      pendingOfflinePinata: this.farm.getPendingOfflinePinata(),
      topGifterName: this.monetization.getTopGifterName(),
      w2TideCountdownSec: this.events.getW2TideCountdownSec(),
      mergeableGroupCount: this.pets.getMergeableGroupCount(),
      quests: this.quests.getQuestSnapshots(),
      claimableQuestCount: this.quests.getClaimableQuestCount(),
      calendar: this.calendar.getSnapshot(),
      achievements: this.achievements.getAchievementSnapshots(),
      achievementGlobalBonusPct: this.achievements.getGlobalCoinsBonusPct(),
      playerBestPet: this.pets.getBestPetSummary(),
      fever: snowballState.fever,
      prestigeTier,
      roomServerAuraPct,
      hasUpgradeableAction,
      nextGoal,
      worldUnlockCosts,
      hasEnteredGame: this.hasEnteredGame,
      playerName: this.save.playerName || 'Snowballer',
      avatarPresetId: this.save.avatarPresetId ?? 'classic_santa',
      liveops: this.liveops.getSnapshot(continentProgressPct, continentRadar),
      easterEggs: this.easterEggs.getSnapshot(),
      hitchhike: this.hitchhikeState,
      trialPetRemainingSec,
      activeTrialPet,
      lastActiveIslandWorldId: this.save.lastActiveIslandWorldId ?? 'w1',
      isOnFloatingIsland,
      canLaunchFrontline,
      frontlineWorldId,
      hasPortableBeamAccess,
      hasSuperMagnetAccess,
      trialVouchersRemainingSec,
      latestEggReveal: this.latestEggReveal,
    };
  }

  private mountDebugHandle(): void {
    const win = window as unknown as {
      __gameDebug?: {
        teleportToWorld: (worldId: WorldId) => void;
        teleportToPos: (x: number, z: number) => void;
        triggerEasterEgg: (eggId: EasterEggId) => void;
        getEasterEggStatus: () => ReturnType<EasterEggManager['getSnapshot']>;
        dismissTutorial: () => void;
      };
    };

    win.__gameDebug = {
      teleportToWorld: (worldId: WorldId) => {
        if (!this.hasEnteredGame) {
          this.hasEnteredGame = true;
          this.input.setEnabled(true);
        }
        if (worldId !== 'plaza' && !this.save.unlockedWorlds.includes(worldId)) {
          this.save.unlockedWorlds.push(worldId);
          this.syncSnowballModifiers();
          this.syncWorldGatesVisual();
        }
        this.switchWorldInternal(worldId);
        this.worldManager.update(0.016, this.snowball.position, this.camera.position);
        this.pushSnapshotNow();
      },
      teleportToPos: (x: number, z: number) => {
        if (!this.hasEnteredGame) {
          this.hasEnteredGame = true;
          this.input.setEnabled(true);
        }
        const targetZone = getWorldIdForPosition(
          x,
          z,
          this.worldManager.getActiveArm0WorldId()
        );
        if (targetZone !== 'plaza' && !this.save.unlockedWorlds.includes(targetZone)) {
          this.save.unlockedWorlds.push(targetZone);
          this.syncSnowballModifiers();
          this.syncWorldGatesVisual();
        }
        this.snowball.position.set(x, 0, z);
        this.snowball.setForcedVerticalOffset(null);
        this.snowball.refreshBallSkin();
        this.prevBallPos.copy(this.snowball.position);
        this.worldManager.setActiveZoneWithoutTeleport(targetZone);
        this.save.currentWorld = targetZone;
        const angles = this.input.getCameraAngles();
        const centerPos = this.snowball.getWorldCenterPosition();
        this.camLookTarget.set(centerPos.x, centerPos.y + 0.8, centerPos.z);
        this.camera.position.set(
          this.camLookTarget.x + Math.sin(angles.yaw) * Math.cos(angles.pitch) * angles.distance,
          this.camLookTarget.y + Math.sin(angles.pitch) * angles.distance,
          this.camLookTarget.z + Math.cos(angles.yaw) * Math.cos(angles.pitch) * angles.distance
        );
        this.camera.lookAt(this.camLookTarget);
        this.worldManager.update(0.016, this.snowball.position, this.camera.position);
        this.pushSnapshotNow();
      },
      triggerEasterEgg: (eggId: EasterEggId) => {
        if (!this.hasEnteredGame) {
          this.hasEnteredGame = true;
          this.input.setEnabled(true);
        }
        this.triggerEasterEgg(eggId, true);
      },
      getEasterEggStatus: () => this.easterEggs.getSnapshot(),
      dismissTutorial: () => {
        this.save.firstPopCompleted = true;
        const skipBtn = this.uiRoot.querySelector('.tutorial-skip-btn') as HTMLButtonElement | null;
        skipBtn?.click();
        this.pushSnapshotNow();
      },
    };
  }

  public dispose(): void {
    this.disposed = true;
    const win = window as unknown as { __gameDebug?: unknown };
    delete win.__gameDebug;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('beforeunload', this.onBeforeUnloadBound);
    this.canvas.removeEventListener('click', this.onCanvasClickBound);
    this.saveManager.save(this.save);
    this.input.dispose();
    this.particles.dispose();
    this.sound.dispose();
    this.ui.dispose();
    this.renderer.dispose();
  }
}
