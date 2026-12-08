import * as THREE from 'three';
import type {
  ActiveServerEventState,
  AvatarPresetId,
  BallSkinId,
  ChatMessage,
  EasterEggId,
  GameSettings,
  GameStateSnapshot,
  MutationType,
  NeighborShowcasePet,
  OwnedPet,
  PlayableWorldId,
  PlayerSaveData,
  PotionId,
  PrestigeTier,
  ServerEventId,
  ShopSkuId,
  SizeTier,
  StarLevel,
  TitleId,
  UIActionCallbacks,
  UpgradeId,
  Vec3,
  WorldId,
} from '../shared/types';
import { TITLE_CONFIGS } from '../config/achievements';
import { EASTER_EGG_CONFIGS, getEasterEggConfig } from '../config/easterEggs';
import { AVATAR_PRESET_MAP } from '../config/liveops';
import { getPetSpecies } from '../config/pets';
import { PASS_CONFIGS, PRESTIGE_TIERS_CONFIG } from '../config/shop';
import { getTreeHeightMeters, getTreeUpgradeCost } from '../config/upgrades';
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
  createBlockyAvatar,
  createPetMeshById,
  createRibbonTrapCage,
  createThiefSnowBear,
  getPrestigeFollowerOffsets,
  setAvatarPrestige,
  setBigHeadMode,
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
  private readonly camDesiredPos = new THREE.Vector3();
  private readonly prevBallPos = new THREE.Vector3();

  private rafId = 0;
  private lastFrameMs = 0;
  private elapsedSessionSec = 0;
  private enteredElapsedSec = 0;
  private hasEnteredGame = false;
  private autoSaveTimer = 0;
  private baseSyncTimer = 0;
  private eventParticleTimer = 0;
  private stationProximityCooldown = 0;
  private starterShownToast = false;
  private fullBallHintShown = false;
  private lastNearbyNeighborId: string | null = null;
  private lastBigHeadActive = false;
  private readonly eggProximityUntil: Partial<Record<EasterEggId, number>> = {};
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

    // 4. 构建方案 1 一体化无缝大陆（南端 6 人炫耀大道 + 东西翼广场 + W1..W4 纵深赛道）并挂载至 WorldManager
    this.worldManager = new WorldManager(this.scene, this.ambientLight, this.sunLight);
    this.unifiedWorld = WorldBuilder.buildUnifiedContinent();
    this.worldManager.registerUnifiedWorld(this.unifiedWorld);

    // 5. 构建玩家滚球、Q 版角色、随行冠军神兽仪仗、偷货雪熊与 3D 宠物适配器
    const petAdapter: PetVisualAdapter = {
      createPetMesh: (speciesId, mutation, sizeTier: SizeTier) =>
        createPetMeshById(speciesId, { mutation, sizeTier }),
      animatePet: (mesh, dt, mode) => animatePet(mesh, dt, mode),
    };

    const initialTier = this.monetization.getPrestigeTier();
    this.playerSnowballMesh = new SnowballMesh(
      this.save.ownedPasses.includes('pass_d') ? 'aurora_nebula' : 'snow_white',
      0.5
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
    };

    this.input = new InputManager(this.canvas);
    this.input.setEnabled(false);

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
              this.saveManager.save(this.save);
              this.ui.showToast(`🚀 解锁并冲入【${WORLDS_CONFIG[gate.worldId].name}】！`, 'success');
              this.pushChat({
                sender: '全服快讯',
                senderColor: '#4ade80',
                text: `🚀 你当场买通并轰开了【${WORLDS_CONFIG[gate.worldId].name}】世界大门，全线北上！`,
                kind: 'event',
              });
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
        onSprintStart: () => {
          this.sound.playSprintWhoosh();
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
          this.particles.showPopup(
            '雪球满啦！按 R 回家炸宠！',
            { x: pos.x, y: pos.y + 1.8, z: pos.z },
            '#f59e0b',
            true,
            1.25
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
      (msg) => this.pushChat(msg)
    );
    this.aiAgents.setOtherBallsVisible(this.save.settings.showOtherBalls);

    // 注入 Economy 外部乘区（含全房共享荣耀光环）
    this.economy.setExternalHooks({
      getAfkStacks: () => this.events.getAfkStacks(),
      isEventActive: (id) => this.events.isEventActive(id),
      getAchievementGlobalBonusPct: () => this.achievements.getGlobalCoinsBonusPct(),
      getRoomServerAuraPct: () => this.computeRoomServerAuraPct(),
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

    // 10. 同步初始状态并切入玩家存档所在世界
    this.syncSnowballModifiers();
    this.switchWorldInternal(this.save.currentWorld);
    this.snowball.setAutoRolling(this.save.autoRollEnabled);
    this.prevBallPos.copy(this.snowball.position);

    // 11. 欢迎语（热闹初始聊天氛围）
    this.pushChat({
      sender: '圣诞向导',
      senderColor: '#4ade80',
      text: '欢迎来到一体化无缝大世界！左右两侧即是神兽炫耀大道，向北一路滚穿 W2/W3/W4 主题大门！',
      kind: 'system',
    });
    this.pushChat({
      sender: 'FrostyBloxer',
      senderColor: '#22c55e',
      text: '右前展台已摆满 8 只黄金巨兽🐉，连粘 5 只引爆 Sticky Fever 暴走冲呀！',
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
        const anchorZ = Math.min(-60, this.snowball.position.z - 115);
        const skyPos: Vec3 = { x: 0, y: 42, z: anchorZ };
        this.particles.setAuroraSkyActive(
          true,
          { x: 0, y: 0, z: this.snowball.position.z - 40 },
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

  private handleRecallPop(payload: {
    stuckPets: { speciesId: string; mutation: MutationType }[];
    stuckFoodCount: number;
    hasStuckThiefBear: boolean;
    diameter: number;
    padWorldPos: THREE.Vector3;
    isFirstPop: boolean;
    feverActive: boolean;
  }): void {
    if (payload.isFirstPop) {
      this.save.firstPopCompleted = true;
    }

    const summary = this.pets.capturePetsFromBall(payload.stuckPets);
    this.quests.recordStat('pop_count', 1);
    if (summary.mergedCount > 0) {
      this.quests.recordStat('merge_count', summary.mergedCount);
    }

    const activeWorldId = this.worldManager.getActiveWorldId();
    const worldTierMult = WORLDS_CONFIG[activeWorldId].economyTierMultiplier;

    // 统一交由 FarmManager 结算皮纳塔爆球收益（Fever 暴走额外 +25% 狂热赏金并自动入雪橇 35%）
    const popResult = this.farm.collectPinataPop({
      stuckPetCount: payload.stuckPets.length,
      stuckFoodCount: payload.stuckFoodCount,
      diameter: payload.diameter,
      worldTierMult,
      feverActive: payload.feverActive,
    });

    // 烟花、音效、屏幕微震、Hitstop 与喷金跳字
    const hasMega =
      payload.feverActive ||
      payload.stuckPets.some((p) => p.mutation !== 'normal') ||
      payload.stuckPets.length >= 6;
    this.particles.emitPinataExplosion(payload.padWorldPos, payload.stuckPets.length, hasMega);
    if (payload.feverActive) {
      this.particles.emitGoldCoinFountain(payload.padWorldPos, 30, 1.4);
      this.sound.playJackpotRain();
      this.juice.triggerHitstop(0.08);
    } else {
      this.particles.emitCoinFountain(
        payload.padWorldPos,
        Math.min(28, 8 + payload.stuckPets.length * 2),
        1.25
      );
      this.sound.playPinataBoom(payload.stuckPets.length);
    }
    this.juice.triggerShake('pinata_pop');
    this.juice.triggerBallSquash(0.45, 0.38);

    const totalCoinsShown = popResult.totalCoins + summary.meltCoinsGained;
    const label = payload.feverActive
      ? `🔥 FEVER +${totalCoinsShown.toLocaleString()}!`
      : `🎉 +${totalCoinsShown.toLocaleString()} Coins!`;
    this.particles.showPopup(
      label,
      { x: payload.padWorldPos.x, y: 3.4, z: payload.padWorldPos.z },
      payload.feverActive ? '#fbbf24' : '#facc15',
      true,
      payload.feverActive ? 1.55 : 1.4
    );
    this.ui.showToast(
      `炸宠大丰收！获得 +${totalCoinsShown.toLocaleString()} 金币，更强神兽已上展台每秒产钱！`,
      'success'
    );

    if (summary.newDiscoveries.length > 0) {
      this.sound.playNewPetFanfare();
      const firstSp = getPetSpecies(summary.newDiscoveries[0]!);
      this.ui.showToast(`✨ 图鉴解锁：${firstSp.displayName} (+${summary.newDiscoveries.length})`, 'success');
      this.pushChat({
        sender: '图鉴',
        senderColor: '#4ade80',
        text: `✨ 解锁了新图鉴【${firstSp.displayName}】！`,
        kind: 'system',
      });
    }

    if (summary.mergedCount > 0) {
      this.ui.showToast(
        `⭐ 自动 3 合 1 升星 ×${summary.mergedCount}${summary.jumpCrits > 0 ? ` (跳星暴击×${summary.jumpCrits}!)` : ''}`,
        'success'
      );
    }

    // 抛物线金币流飞向自家雪橇 + 触发高光发现贴纸横幅
    this.particles.emitCoinArcToTarget(
      payload.padWorldPos,
      this.getHomeSleighWorldPos(),
      Math.min(18, 6 + payload.stuckPets.length)
    );
    let recordedDiscovery = false;
    for (const stuck of payload.stuckPets) {
      const isNewCodex = summary.newDiscoveries.includes(stuck.speciesId);
      const evt = this.liveops.maybeRecordPetDiscovery(stuck.speciesId, stuck.mutation, isNewCodex);
      if (evt && !recordedDiscovery) {
        recordedDiscovery = true;
        this.sound.playRareDiscovery();
        this.particles.emitDiscoveryBurst(
          payload.padWorldPos,
          getPetSpecies(stuck.speciesId).colors.accent
        );
      }
    }

    this.checkAchievementsAndNotify();
    this.syncPlayerBaseVisual();
    this.saveManager.save(this.save);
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
      hasPassA: this.economy.hasPass('pass_a'),
      hasPassB: this.economy.hasPass('pass_b'),
      hasPassC: this.economy.hasPass('pass_c'),
      hasPassD: this.economy.hasPass('pass_d'),
      starterPackPurchased: this.save.starterPackPurchased,
      auroraPartyActive: this.events.isEventActive('aurora_party'),
      goldRainActive: this.events.isEventActive('gold_rain'),
      firstPopCompleted: this.save.firstPopCompleted,
      luckPotionActive: this.liveops.isPotionActive('luck_2x'),
      growthPotionActive: this.liveops.isPotionActive('growth_2x'),
    });
  }

  private switchWorldInternal(worldId: WorldId, customOffset?: Vec3, customYaw = 0): void {
    this.save.currentWorld = worldId;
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
    this.sound.setBgmWorld(worldId);
    this.aiAgents.onPlayerWorldChanged(worldId);

    const defaultPitch = worldId === 'plaza' ? 0.36 : 0.42;
    this.input.resetCameraOrientation(customYaw, defaultPitch);

    // 同步天空黄金巨像与全服氛围到玩家前景
    const skyEvent = this.getActiveSkyPartyEvent();
    const anchorZ = Math.min(-60, this.snowball.position.z - 115);
    if (skyEvent) {
      const mode =
        skyEvent.id === 'wish_star' ? 'wish' : skyEvent.id === 'gold_rain' ? 'gold' : 'aurora';
      this.particles.setAuroraSkyActive(true, { x: 0, y: 0, z: this.snowball.position.z - 40 }, mode);
      this.unifiedWorld.setSkyColossus(
        true,
        skyEvent.triggeredBy,
        skyEvent.buyerPrestigeTier ?? 1,
        skyEvent.colossusHeightMeters ?? 35,
        skyEvent.id,
        anchorZ
      );
    } else {
      this.unifiedWorld.setSkyColossus(false, '', 0);
    }

    this.syncPlayerBaseVisual();
    this.prevBallPos.copy(this.snowball.position);

    // 瞬移时立即对齐相机位置与朝向，确保 0 秒无黑屏/无镜头飞越
    const angles = this.input.getCameraAngles();
    const centerPos = this.snowball.getWorldCenterPosition();
    const lookUpOffset = worldId === 'plaza' ? 2.6 : 0.8;
    const plazaBonusDist = worldId === 'plaza' ? 10 : 0;
    const portraitDistBonus = (this.camera.aspect || 1) < 0.85 ? 11 : 0;
    const dist = angles.distance + plazaBonusDist + portraitDistBonus;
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
    const chosen: OwnedPet[] =
      equipped.length > 0 ? equipped.slice(0, maxParade) : fallback ? [fallback] : [];

    const sig = chosen
      .map((p) => `${p.uid}:${p.speciesId}:${p.mutation}:${p.sizeTier}`)
      .join('|');
    if (sig === this.paradeSignature) return;
    this.paradeSignature = sig;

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
        ? '可强化雪球三维!'
        : `直径Lv.${this.save.upgrades.initialRadiusLevel}`;
      plot.updateUpgradeStations(
        snowballLabel,
        flags.canUpgradeAnySnowball,
        treeLabel,
        flags.canUpgradeTree || flags.canRebirthTree
      );

      const topGifter = this.monetization.getTopGifterName();
      const playerName = this.save.playerName || 'Snowballer';
      plot.setSignboard({
        ownerName: playerName,
        isLocalPlayer: true,
        currentWorld: this.save.currentWorld,
        treeLevel: this.save.treeLevel,
        isTopGifter: topGifter === playerName || topGifter === 'You' || topGifter === '你 (You)',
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
      onToggleAutoRoll: () => {
        this.sound.unlock();
        this.sound.playUiClick();
        this.save.autoRollEnabled = !this.save.autoRollEnabled;
        this.snowball.setAutoRolling(this.save.autoRollEnabled);
        this.ui.showToast(
          this.save.autoRollEnabled ? '🤖 已开启【Auto 自动滚球】安全巡航' : '🖐 已切回手动推球',
          'info'
        );
      },
      onRecallAndPop: () => {
        this.sound.unlock();
        const popped = this.snowball.recallAndPop();
        if (!popped) {
          this.sound.playUiClick();
          this.ui.showToast('🏠 已瞬移回到基地圆盘！', 'info');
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
          this.ui.showToast('请先解锁该世界后再传送！', 'warn');
          return;
        }
        this.sound.playUiClick();
        this.switchWorldInternal(worldId);
        this.saveManager.save(this.save);
        this.ui.showToast(`🌍 0秒瞬移抵达：${WORLDS_CONFIG[worldId].name}`, 'success');
      },
      onUnlockWorld: (worldId: PlayableWorldId) => {
        this.sound.unlock();
        const ok = this.economy.unlockWorld(worldId);
        if (ok) {
          this.snowball.setUnlockedWorlds(this.save.unlockedWorlds);
          this.quests.setStatMax('unlock_world_count', this.save.unlockedWorlds.length);
          this.checkAchievementsAndNotify();
          this.sound.playUpgradeHolyChord(true);
          this.switchWorldInternal(worldId);
          this.particles.emitPinataExplosion(this.snowball.getWorldCenterPosition(), 16, true);
          this.saveManager.save(this.save);
          this.pushChat({
            sender: '全服快讯',
            senderColor: '#4ade80',
            text: `🚀 你成功解锁并打通了【${WORLDS_CONFIG[worldId].name}】！`,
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
        this.switchWorldInternal('plaza', PLAZA_CONFIG.bossPosition.x > 0 ? { x: 76, y: 1.5, z: 68 } : undefined, -0.86);
        this.ui.showToast('👹 已传送至东翼广场 50m 大嘴 Boss 战场！直接往前推球撞它！', 'success');
      },
      onVisitNeighborBase: (neighborId: string) => {
        this.sound.unlock();
        const target = this.aiAgents.getNeighborWorldSpawnOffset(neighborId);
        if (!target) return;
        const snap = this.aiAgents.getSnapshots().find((n) => n.id === neighborId);
        const plot = snap ? HOME_BASE_PLOTS[snap.slotIndex] : undefined;
        const lookYaw = plot ? plot.facingAngleY + Math.PI : Math.PI;
        this.sound.playUiClick();
        this.switchWorldInternal('w1', { x: target.x, y: 1.5, z: target.z }, lookYaw);
        if (plot) {
          this.playerAvatar.rotation.y = plot.facingAngleY;
        }
        if (snap) {
          this.ui.showToast(`📍 已瞬移到【${snap.displayName}】展台前围观神兽！`, 'info');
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
        this.ui.showToast(`欢迎加入雪球大冒险，${profile.playerName}！`, 'success');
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
      onSpinWheel: (mode: 'free' | 'ticket' | 'robux') => {
        this.sound.unlock();
        const res = this.liveops.spinWheel(mode);
        if (res.ok) {
          this.sound.playWheelTick();
          const pos = this.snowball.getWorldCenterPosition();
          window.setTimeout(() => {
            if (this.disposed) return;
            this.sound.playWheelJackpot();
            this.particles.emitQuestOrAchievementBurst(pos);
            if (res.isGrandPrize) {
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

    // 统一 3D 场景直接射线点击交互（依托 BaseBuilder / WorldBuilder / AvatarFactory 挂载的 userData.interactiveKind）
    const targets: THREE.Object3D[] = [];
    if (this.thiefBearMesh.visible) {
      targets.push(this.thiefBearMesh);
    }
    for (const plot of this.unifiedWorld.basePlots) {
      targets.push(plot.root);
    }
    for (const gate of this.unifiedWorld.worldUnlockGates.values()) {
      targets.push(gate.root);
    }
    for (const eggRoot of this.unifiedWorld.easterEggHandles.values()) {
      targets.push(eggRoot);
    }
    targets.push(this.unifiedWorld.bossHandle.root, this.unifiedWorld.top3Podium.root);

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
        if (kind === 'upgrade_station' && cur.userData?.slotIndex === 0) {
          this.sound.playUiClick();
          this.ui.openUpgradeModal(cur.userData?.tab === 'tree' ? 'tree' : 'snowball');
          return;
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
        if (kind === 'world_gate') {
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
    this.input.update(dt);
    this.easterEggs.tick();

    const isBigHead = this.easterEggs.getBigHeadRemainingSec() > 0;
    if (isBigHead !== this.lastBigHeadActive) {
      this.lastBigHeadActive = isBigHead;
      setBigHeadMode(this.playerAvatar, isBigHead);
    }

    // 2. 更新正式版 LiveOps 在线计时、到期药水转化提示、首充延迟触发与农场/事件系统
    const liveTick = this.liveops.tick(dt, this.hasEnteredGame);
    for (const expired of liveTick.expiredPotions) {
      this.ui.showToast(expired.message, 'info');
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
    this.syncSnowballModifiers();

    // 3. 更新玩家假物理滚球（或烟囱大炮/UFO 整活特技）+ 拖尾粒子
    const hasRainbowTrail =
      this.economy.hasPass('pass_d') || this.save.calendar.unlockedRainbowTrail;
    const preZoneId = getWorldIdForPosition(this.snowball.position.x, this.snowball.position.z);
    this.prevBallPos.copy(this.snowball.position);
    if (this.activeEggStunt) {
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

    // 实时判定当前所处区域并无缝切换天空/雾效/BGM + 同步同区活跃玩家
    const activeWorldId = getWorldIdForPosition(this.snowball.position.x, this.snowball.position.z);
    if (this.worldManager.setActiveZoneWithoutTeleport(activeWorldId)) {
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

    // 踩到南端 Slot 0 自家基地左右 3D 升级台时自动弹出对应 Tab（冷却 6s，不打断 Auto 滚球）
    if (!this.ui.isModalOpen() && !sbState.isAutoRolling && this.stationProximityCooldown <= 0) {
      const plot = this.unifiedWorld.basePlots[0];
      if (plot) {
        const st = plot.getInteractiveStationWorldPositions();
        const snowDistSq =
          Math.pow(this.snowball.position.x - st.snowballStation.x, 2) +
          Math.pow(this.snowball.position.z - st.snowballStation.z, 2);
        const treeDistSq =
          Math.pow(this.snowball.position.x - st.treeStation.x, 2) +
          Math.pow(this.snowball.position.z - st.treeStation.z, 2);
        if (snowDistSq < 2.9 * 2.9) {
          this.stationProximityCooldown = 6.0;
          this.sound.playUiClick();
          this.ui.openUpgradeModal('snowball');
        } else if (treeDistSq < 2.9 * 2.9) {
          this.stationProximityCooldown = 6.0;
          this.sound.playUiClick();
          this.ui.openUpgradeModal('tree');
        }
      }
    }

    // 走近南端炫耀大道 Slot 1..5 邻居展台时激活快捷【🔍 围观 XXX 的 N 只神兽】交互条
    let nearbyNeighbor: { id: string; displayName: string; petCount: number } | null = null;
    if (this.snowball.position.z > 10) {
      let bestDistSq = 24 * 24;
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

    // 新手地面发光箭头 + 每次满球常驻回家炸宠流光指引
    this.tutorialGuide.update(dt, {
      firstPopCompleted: this.save.firstPopCompleted,
      activeWorldId,
      ballPos: this.snowball.position,
      ballDiameter: sbState.diameter,
      stuckPetCount: sbState.stuckPetCount,
      stuckFoodCount: sbState.stuckFoodCount,
      fieldFoods: this.snowball.getFieldFoods(),
      fieldPets: this.snowball.getFieldPets(),
      isFullSnowball: sbState.stuckPetCount >= sbState.maxStickCapacity,
    });

    // 首次粘满雪球时弹出轻量回盘引导
    if (
      !this.save.firstPopCompleted &&
      !this.fullBallHintShown &&
      sbState.stuckPetCount >= sbState.maxStickCapacity
    ) {
      this.fullBallHintShown = true;
      this.ui.showToast('🎉 雪球已粘满！按 R 或点右下【回盘炸开】立刻暴富！', 'success');
    }

    // 4. 更新玩家 Q 版方块人跟跑推球动作 & 1–4 只冠军神兽随行巡游
    const movedX = this.snowball.position.x - this.prevBallPos.x;
    const movedZ = this.snowball.position.z - this.prevBallPos.z;
    const movedDist = Math.hypot(movedX, movedZ);
    const isMoving = movedDist > 0.008;
    if (isMoving) {
      const heading = Math.atan2(movedX, movedZ);
      this.playerAvatar.rotation.y = heading;
    }
    const backOffset = sbState.radius + 1.35;
    const yawAngle = this.playerAvatar.rotation.y;
    const avatarY = this.snowball.getActiveVerticalOffset();
    this.playerAvatar.position.set(
      this.snowball.position.x - Math.sin(yawAngle) * backOffset,
      avatarY,
      this.snowball.position.z - Math.cos(yawAngle) * backOffset
    );
    animateAvatar(this.playerAvatar, dt, {
      isMoving,
      isPushingBall: isMoving,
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
      const targetAnchorZ = Math.min(-60, this.snowball.position.z - 115);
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

    // 10. 相机平滑跟随 + 雪球膨胀(1m→22m)动态后拉景深 + Q/E/右键丝滑偏航旋转 + FOV 拉伸
    const angles = this.input.getCameraAngles();
    const plazaBonusDist = activeWorldId === 'plaza' ? 10 : 0;
    const portraitDistBonus = (this.camera.aspect || 1) < 0.85 ? 11 : 0;
    const ballZoomOut = Math.min(30, Math.max(0, sbState.diameter - 1.5) * 1.18);
    const dynamicDist = angles.distance + plazaBonusDist + portraitDistBonus + ballZoomOut;
    const centerPos = this.snowball.getWorldCenterPosition();
    const lookUpOffset = activeWorldId === 'plaza' ? 2.6 : 0.8;

    this.camLookTarget.lerp(
      new THREE.Vector3(centerPos.x, centerPos.y + lookUpOffset, centerPos.z),
      1 - Math.exp(-12 * dt)
    );

    const horizDist = Math.cos(angles.pitch) * dynamicDist;
    const vertDist = Math.sin(angles.pitch) * dynamicDist;
    this.camDesiredPos.set(
      this.camLookTarget.x + Math.sin(angles.yaw) * horizDist,
      this.camLookTarget.y + vertDist,
      this.camLookTarget.z + Math.cos(angles.yaw) * horizDist
    );

    this.camera.position.lerp(this.camDesiredPos, 1 - Math.exp(-14 * dt));
    this.camera.lookAt(this.camLookTarget);

    this.juice.setSprintFov(sbState.boostRemainingSec > 0 || sbState.fever.active, 10);
    this.juice.applyToCamera(this.camera, 62);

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
    const continentProgressPct = Math.max(
      0,
      Math.min(100, Math.round(((113 - this.snowball.position.z) / 888) * 100))
    );
    const continentRadar = this.aiAgents.getRadarPositions();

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
        const targetZone = getWorldIdForPosition(x, z);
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
