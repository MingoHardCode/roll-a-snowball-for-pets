import * as THREE from 'three';
import type { PlayableWorldId, Vec3, WorldConfig, WorldId } from '../shared/types';
import { HOME_BASE_PLOTS, WORLDS_CONFIG } from '../config/worlds';
import { createSkyDome, type SkyDomeHandle } from '../art3d';

export interface WorldSwitchResult {
  worldId: WorldId;
  spawnPosition: THREE.Vector3;
  config: WorldConfig;
}

export interface UnifiedContinentAdapter {
  root: THREE.Group;
  updateVisibilityForZ(playerZ: number): void;
  ensureFloatingIsland?(worldId: PlayableWorldId): void;
  unloadFloatingIslandsExcept?(keepWorldId: PlayableWorldId | null): void;
  updateVisibilityForWorld?(activeWorldId: WorldId): void;
}

/**
 * 方案 1 一体化无缝大世界管理器：
 * - 单 Three.js Scene 托管 1 座连续 940m 南北贯通大陆（南端 6 人炫耀大道 + 东西翼广场 + W1/W2/W3/W4 纵深赛道）
 * - 玩家跑过 z = -175 / -375 / -575 分界大门时，自动平滑插值天空色/雾效/环境光/日光
 * - 按玩家实时 Z 坐标调用 updateVisibilityForZ 裁剪 ±380m 以外的遥远装饰组，确保稳定 60 FPS
 */
export class WorldManager {
  private readonly scene: THREE.Scene;
  private readonly ambientLight: THREE.HemisphereLight;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly fog: THREE.Fog;

  private unifiedContinent: UnifiedContinentAdapter | null = null;
  private readonly skyDome: SkyDomeHandle;
  private readonly worldGroups = new Map<WorldId, THREE.Group>();
  private activeWorldId: WorldId = 'w1';
  private lastVisibilityWorldId: WorldId | null = null;

  // 光照平滑插值状态
  private transitionProgress = 1;
  private readonly transitionDuration = 0.55;
  private readonly fromBgColor = new THREE.Color();
  private readonly toBgColor = new THREE.Color();
  private readonly fromSkyBottomColor = new THREE.Color();
  private readonly toSkyBottomColor = new THREE.Color();
  private readonly curSkyTopColor = new THREE.Color();
  private readonly curSkyMidColor = new THREE.Color();
  private readonly curSkyBottomColor = new THREE.Color();
  private cachedTopHex = '#0ea5e9';
  private cachedMidHex = '#7dd3fc';
  private cachedBottomHex = '#e0f2fe';
  private readonly fromFogColor = new THREE.Color();
  private readonly toFogColor = new THREE.Color();
  private fromFogNear = 120;
  private toFogNear = 120;
  private fromFogFar = 460;
  private toFogFar = 460;

  private readonly fromAmbientColor = new THREE.Color();
  private readonly toAmbientColor = new THREE.Color();
  private readonly fromGroundAmbientColor = new THREE.Color();
  private readonly toGroundAmbientColor = new THREE.Color();
  private fromAmbientIntensity = 0.85;
  private toAmbientIntensity = 0.85;

  private readonly fromSunColor = new THREE.Color();
  private readonly toSunColor = new THREE.Color();
  private fromSunIntensity = 1.35;
  private toSunIntensity = 1.35;
  private readonly fromSunDir = new THREE.Vector3(0.45, 0.8, 0.38);
  private readonly toSunDir = new THREE.Vector3(0.45, 0.8, 0.38);
  private readonly currentSunDir = new THREE.Vector3(0.45, 0.8, 0.38);
  private readonly sunFocusPos = new THREE.Vector3(0, 0, 50);

  // W2 90 秒潮汐状态
  private w2TideTimerSec = 0;

  constructor(
    scene: THREE.Scene,
    ambientLight: THREE.HemisphereLight,
    sunLight: THREE.DirectionalLight
  ) {
    this.scene = scene;
    this.ambientLight = ambientLight;
    this.sunLight = sunLight;

    const initialCfg = WORLDS_CONFIG.w1;
    this.fog = new THREE.Fog(
      initialCfg.lighting.fogColor,
      initialCfg.lighting.fogNear,
      initialCfg.lighting.fogFar
    );
    this.scene.fog = this.fog;
    this.scene.background = new THREE.Color(initialCfg.lighting.skyTopColor);

    this.skyDome = createSkyDome();
    this.scene.add(this.skyDome.root);

    this.applyLightingImmediate('w1');
  }

  /**
   * 注册一体化无缝大世界句柄
   */
  public registerUnifiedWorld(handle: UnifiedContinentAdapter): void {
    this.unifiedContinent = handle;
    handle.root.visible = true;
    if (!handle.root.parent) {
      this.scene.add(handle.root);
    }
    handle.updateVisibilityForWorld?.(this.activeWorldId);
    this.lastVisibilityWorldId = this.activeWorldId;
    handle.updateVisibilityForZ(113);
  }

  /**
   * 兼容旧多岛注册接口（若以独立组挂入场景）
   */
  public registerWorldGroup(worldId: WorldId, group: THREE.Group): void {
    const cfg = WORLDS_CONFIG[worldId];
    group.position.set(cfg.center.x, cfg.center.y, cfg.center.z);
    group.visible = true;
    this.worldGroups.set(worldId, group);
    if (!group.parent) {
      this.scene.add(group);
    }
  }

  public getWorldGroup(worldId: WorldId): THREE.Group | undefined {
    return this.unifiedContinent?.root ?? this.worldGroups.get(worldId);
  }

  public getActiveWorldId(): WorldId {
    return this.activeWorldId;
  }

  public getActiveWorldConfig(): WorldConfig {
    return WORLDS_CONFIG[this.activeWorldId];
  }

  /**
   * 玩家跨过中心岛区域边界时，原地无瞬移平滑过渡天空、雾效与光照
   */
  public setActiveZoneWithoutTeleport(worldId: WorldId): boolean {
    if (this.activeWorldId === worldId) return false;
    const prevWorld = this.activeWorldId;
    this.activeWorldId = worldId;

    const isFloatingSwap =
      Boolean(WORLDS_CONFIG[worldId].isFloatingIsland) ||
      Boolean(WORLDS_CONFIG[prevWorld]?.isFloatingIsland);
    if (isFloatingSwap) {
      if (worldId === 'w2' || worldId === 'w3' || worldId === 'w4') {
        this.unifiedContinent?.ensureFloatingIsland?.(worldId);
        this.unifiedContinent?.unloadFloatingIslandsExcept?.(worldId);
      } else {
        this.unifiedContinent?.unloadFloatingIslandsExcept?.(null);
      }
      this.applyLightingImmediate(worldId);
    } else {
      this.beginLightingTransition(worldId);
    }
    this.unifiedContinent?.updateVisibilityForWorld?.(worldId);
    this.lastVisibilityWorldId = worldId;
    return true;
  }

  /**
   * 快捷传送到指定主题区出生点或自定义局部偏移（含浮岛按需加载/卸载与纯净天空切换）
   */
  public switchWorld(worldId: WorldId, customLocalOffset?: Vec3): WorldSwitchResult {
    const prevWorld = this.activeWorldId;
    this.activeWorldId = worldId;

    const cfg = WORLDS_CONFIG[worldId];
    const offset = customLocalOffset ?? cfg.spawnOffset;
    const spawnPosition = new THREE.Vector3(
      cfg.center.x + offset.x,
      cfg.center.y + offset.y,
      cfg.center.z + offset.z
    );

    this.sunFocusPos.set(spawnPosition.x, 0, spawnPosition.z);

    if (worldId === 'w2' || worldId === 'w3' || worldId === 'w4') {
      this.unifiedContinent?.ensureFloatingIsland?.(worldId);
      this.unifiedContinent?.unloadFloatingIslandsExcept?.(worldId);
    } else {
      this.unifiedContinent?.unloadFloatingIslandsExcept?.(null);
    }
    this.unifiedContinent?.updateVisibilityForWorld?.(worldId);
    this.lastVisibilityWorldId = worldId;
    this.unifiedContinent?.updateVisibilityForZ(spawnPosition.z);

    const isFloatingTransition =
      Boolean(cfg.isFloatingIsland) || Boolean(WORLDS_CONFIG[prevWorld]?.isFloatingIsland);
    if (isFloatingTransition) {
      this.applyLightingImmediate(worldId);
    } else if (prevWorld !== worldId) {
      this.beginLightingTransition(worldId);
    }

    return {
      worldId,
      spawnPosition,
      config: cfg,
    };
  }

  private applyLightingImmediate(worldId: WorldId): void {
    const l = WORLDS_CONFIG[worldId].lighting;
    this.scene.background = new THREE.Color(l.skyTopColor);
    this.fog.color.set(l.fogColor);
    this.fog.near = l.fogNear;
    this.fog.far = l.fogFar;

    this.ambientLight.color.set(l.ambientColor);
    this.ambientLight.groundColor.set(l.groundColor);
    this.ambientLight.intensity = l.ambientIntensity;

    this.sunLight.color.set(l.sunColor);
    this.sunLight.intensity = l.sunIntensity;

    this.currentSunDir.set(l.sunDirection.x, l.sunDirection.y, l.sunDirection.z).normalize();
    this.sunLight.target.position.copy(this.sunFocusPos);
    this.sunLight.target.updateMatrixWorld();
    this.sunLight.position
      .copy(this.sunFocusPos)
      .addScaledVector(this.currentSunDir, 160);

    this.curSkyTopColor.set(l.skyTopColor);
    this.curSkyBottomColor.set(l.skyBottomColor);
    this.curSkyMidColor.lerpColors(this.curSkyTopColor, this.curSkyBottomColor, 0.52);
    this.cachedTopHex = `#${this.curSkyTopColor.getHexString()}`;
    this.cachedMidHex = `#${this.curSkyMidColor.getHexString()}`;
    this.cachedBottomHex = `#${this.curSkyBottomColor.getHexString()}`;
    this.transitionProgress = 1;
  }

  private beginLightingTransition(targetWorldId: WorldId): void {
    const l = WORLDS_CONFIG[targetWorldId].lighting;

    if (this.scene.background instanceof THREE.Color) {
      this.fromBgColor.copy(this.scene.background);
    } else {
      this.fromBgColor.set(l.skyTopColor);
      this.scene.background = this.fromBgColor.clone();
    }
    this.toBgColor.set(l.skyTopColor);
    this.fromSkyBottomColor.copy(this.curSkyBottomColor);
    this.toSkyBottomColor.set(l.skyBottomColor);

    this.fromFogColor.copy(this.fog.color);
    this.toFogColor.set(l.fogColor);
    this.fromFogNear = this.fog.near;
    this.toFogNear = l.fogNear;
    this.fromFogFar = this.fog.far;
    this.toFogFar = l.fogFar;

    this.fromAmbientColor.copy(this.ambientLight.color);
    this.toAmbientColor.set(l.ambientColor);
    this.fromGroundAmbientColor.copy(this.ambientLight.groundColor);
    this.toGroundAmbientColor.set(l.groundColor);
    this.fromAmbientIntensity = this.ambientLight.intensity;
    this.toAmbientIntensity = l.ambientIntensity;

    this.fromSunColor.copy(this.sunLight.color);
    this.toSunColor.set(l.sunColor);
    this.fromSunIntensity = this.sunLight.intensity;
    this.toSunIntensity = l.sunIntensity;

    this.fromSunDir.copy(this.currentSunDir);
    this.toSunDir.set(l.sunDirection.x, l.sunDirection.y, l.sunDirection.z).normalize();

    this.transitionProgress = 0;
  }

  public update(dt: number, playerPos?: Vec3, cameraPos?: THREE.Vector3): void {
    if (this.lastVisibilityWorldId !== this.activeWorldId) {
      this.unifiedContinent?.updateVisibilityForWorld?.(this.activeWorldId);
      this.lastVisibilityWorldId = this.activeWorldId;
    }
    if (playerPos) {
      this.sunFocusPos.set(playerPos.x, 0, playerPos.z);
      this.unifiedContinent?.updateVisibilityForZ(playerPos.z);
    }

    // 1. 更新光照/雾效/天空三段渐变平滑插值
    if (this.transitionProgress < 1) {
      this.transitionProgress = Math.min(1, this.transitionProgress + dt / this.transitionDuration);
      const t = 1 - Math.pow(1 - this.transitionProgress, 3); // easeOutCubic

      if (this.scene.background instanceof THREE.Color) {
        this.scene.background.lerpColors(this.fromBgColor, this.toBgColor, t);
      }
      this.curSkyTopColor.lerpColors(this.fromBgColor, this.toBgColor, t);
      this.curSkyBottomColor.lerpColors(this.fromSkyBottomColor, this.toSkyBottomColor, t);
      this.curSkyMidColor.lerpColors(this.curSkyTopColor, this.curSkyBottomColor, 0.52);
      this.cachedTopHex = `#${this.curSkyTopColor.getHexString()}`;
      this.cachedMidHex = `#${this.curSkyMidColor.getHexString()}`;
      this.cachedBottomHex = `#${this.curSkyBottomColor.getHexString()}`;

      this.fog.color.lerpColors(this.fromFogColor, this.toFogColor, t);
      this.fog.near = THREE.MathUtils.lerp(this.fromFogNear, this.toFogNear, t);
      this.fog.far = THREE.MathUtils.lerp(this.fromFogFar, this.toFogFar, t);

      this.ambientLight.color.lerpColors(this.fromAmbientColor, this.toAmbientColor, t);
      this.ambientLight.groundColor.lerpColors(
        this.fromGroundAmbientColor,
        this.toGroundAmbientColor,
        t
      );
      this.ambientLight.intensity = THREE.MathUtils.lerp(
        this.fromAmbientIntensity,
        this.toAmbientIntensity,
        t
      );

      this.sunLight.color.lerpColors(this.fromSunColor, this.toSunColor, t);
      this.sunLight.intensity = THREE.MathUtils.lerp(this.fromSunIntensity, this.toSunIntensity, t);

      this.currentSunDir.lerpVectors(this.fromSunDir, this.toSunDir, t).normalize();
    }

    // 阴影跟随玩家当前坐标移动（确保 940m 大陆从 W1 到 W4 全程清晰投射阴影）
    this.sunLight.target.position.copy(this.sunFocusPos);
    this.sunLight.target.updateMatrixWorld();
    this.sunLight.position
      .copy(this.sunFocusPos)
      .addScaledVector(this.currentSunDir, 160);

    // 更新 3-Stop 渐变天空穹顶、飘浮云朵与生态天象（跟随相机锚定，0-GC）
    this.skyDome.update(
      dt,
      cameraPos ?? this.sunFocusPos,
      this.cachedTopHex,
      this.cachedMidHex,
      this.cachedBottomHex,
      this.activeWorldId
    );

    // 2. 更新 W2 90 秒潮汐周期
    const w2TideCycle = WORLDS_CONFIG.w2.mechanics.tideCycleSeconds;
    if (w2TideCycle > 0) {
      this.w2TideTimerSec = (this.w2TideTimerSec + dt) % w2TideCycle;
    }
  }

  /** 距离下一次 W2 潮汐高潮退潮倒计时（秒） */
  public getW2TideCountdownSec(): number {
    const cycle = WORLDS_CONFIG.w2.mechanics.tideCycleSeconds;
    if (cycle <= 0) return 0;
    return Math.max(0, Math.ceil(cycle - this.w2TideTimerSec));
  }

  /** 是否处于 W2 高潮退潮期（每 90 秒最后 15 秒触发海滩深区宝宠潮汐） */
  public isW2TideSurgeActive(): boolean {
    const cycle = WORLDS_CONFIG.w2.mechanics.tideCycleSeconds;
    if (cycle <= 0) return false;
    return this.w2TideTimerSec >= cycle - 15;
  }

  public localToWorld(worldId: WorldId, local: Vec3): THREE.Vector3 {
    const c = WORLDS_CONFIG[worldId].center;
    return new THREE.Vector3(c.x + local.x, c.y + local.y, c.z + local.z);
  }

  public worldToLocal(worldId: WorldId, worldPos: Vec3): THREE.Vector3 {
    const c = WORLDS_CONFIG[worldId].center;
    return new THREE.Vector3(worldPos.x - c.x, worldPos.y - c.y, worldPos.z - c.z);
  }

  /**
   * 检查给定世界坐标是否处于南端神兽炫耀大道非玩家基地附近（用于球体 40% 半透明防遮挡）
   */
  public isNearOtherBase(_worldId: WorldId, worldPos: Vec3, playerSlotIndex = 0): boolean {
    for (const plot of HOME_BASE_PLOTS) {
      if (plot.slotIndex === playerSlotIndex) continue;
      const dx = worldPos.x - plot.origin.x;
      const dz = worldPos.z - plot.origin.z;
      if (dx * dx + dz * dz < 19 * 19) {
        return true;
      }
    }
    return false;
  }
}
