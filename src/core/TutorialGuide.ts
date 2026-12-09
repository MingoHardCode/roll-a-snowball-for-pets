import * as THREE from 'three';
import { HOME_BASE_PLOTS, PLAZA_CONFIG, WORLDS_CONFIG } from '../config/worlds';
import type { PlayableWorldId, PlayerLocomotionMode, WorldId } from '../shared/types';
import type { FieldFoodEntity, FieldPetEntity } from './SnowballController';

/**
 * 新手前 30 秒地面发光引导箭头：
 * 出生 -> 糖果膨胀 -> 粘首宠 -> 回盘炸开，首次炸开（firstPopCompleted）后自动隐藏。
 */
export class TutorialGuide {
  public readonly root = new THREE.Group();
  private readonly arrows: THREE.Mesh[] = [];
  private readonly targetRing: THREE.Mesh;
  private readonly arrowMat: THREE.MeshStandardMaterial;
  private readonly ringMat: THREE.MeshStandardMaterial;
  private elapsed = 0;

  constructor(scene: THREE.Scene) {
    this.root.name = 'tutorial_ground_guide';

    this.arrowMat = new THREE.MeshStandardMaterial({
      color: '#fde047',
      emissive: '#facc15',
      emissiveIntensity: 1.15,
      transparent: true,
      opacity: 0.92,
      roughness: 0.25,
    });

    const arrowGeo = new THREE.ConeGeometry(0.62, 1.35, 3);
    arrowGeo.rotateX(Math.PI / 2);
    arrowGeo.scale(1, 0.28, 1);

    for (let i = 0; i < 4; i++) {
      const arrow = new THREE.Mesh(arrowGeo, this.arrowMat);
      arrow.position.y = 0.22;
      this.arrows.push(arrow);
      this.root.add(arrow);
    }

    this.ringMat = new THREE.MeshStandardMaterial({
      color: '#4ade80',
      emissive: '#22c55e',
      emissiveIntensity: 1.25,
      transparent: true,
      opacity: 0.88,
      roughness: 0.2,
    });
    this.targetRing = new THREE.Mesh(new THREE.TorusGeometry(1.8, 0.16, 8, 24), this.ringMat);
    this.targetRing.rotation.x = Math.PI / 2;
    this.targetRing.position.y = 0.2;
    this.root.add(this.targetRing);

    scene.add(this.root);
  }

  public update(
    dt: number,
    params: {
      firstPopCompleted: boolean;
      activeWorldId: WorldId;
      ballPos: THREE.Vector3;
      ballDiameter: number;
      stuckPetCount: number;
      stuckFoodCount: number;
      fieldFoods: readonly FieldFoodEntity[];
      fieldPets: readonly FieldPetEntity[];
      isFullSnowball?: boolean;
      locomotionMode?: PlayerLocomotionMode;
      hasPortableBeamAccess?: boolean;
      highestUnlockedWorld?: PlayableWorldId;
      frontlineCannonWorldPos?: THREE.Vector3 | null;
      frontlineGuideRemainingSec?: number;
    }
  ): void {
    const highestWorld = params.highestUnlockedWorld ?? 'w1';
    const isFloatingIsland =
      params.activeWorldId === 'w2' ||
      params.activeWorldId === 'w3' ||
      params.activeWorldId === 'w4';
    const showFullGuide = Boolean(params.isFullSnowball);
    const showFrontlineCannonGuide =
      highestWorld !== 'w1' &&
      !isFloatingIsland &&
      params.locomotionMode === 'walking' &&
      !showFullGuide &&
      (params.frontlineGuideRemainingSec ?? 0) > 0 &&
      Boolean(params.frontlineCannonWorldPos);
    const showBeginnerGuide = !params.firstPopCompleted && highestWorld === 'w1';

    if (!showFullGuide && !showFrontlineCannonGuide && !showBeginnerGuide) {
      this.root.visible = false;
      return;
    }

    this.elapsed += dt;

    // 浮岛满球：若持有 P1 随身光束则在球旁绕圈高亮绿环；否则指引滚向南端免费回收炸宠圈
    if (isFloatingIsland && showFullGuide) {
      if (params.hasPortableBeamAccess) {
        this.root.visible = true;
        this.arrowMat.color.set('#4ade80');
        this.arrowMat.emissive.set('#22c55e');
        this.ringMat.color.set('#4ade80');

        const orbitRadius = Math.max(2.4, params.ballDiameter * 0.5 + 1.8);
        for (let i = 0; i < this.arrows.length; i++) {
          const arrow = this.arrows[i]!;
          const angle = this.elapsed * 2.2 + (i / this.arrows.length) * Math.PI * 2;
          arrow.position.set(
            params.ballPos.x + Math.cos(angle) * orbitRadius,
            0.48,
            params.ballPos.z + Math.sin(angle) * orbitRadius
          );
          arrow.rotation.y = Math.atan2(-Math.sin(angle), Math.cos(angle));
          const pulse = 0.88 + Math.sin(this.elapsed * 6 + i * 1.1) * 0.18;
          arrow.scale.setScalar(pulse);
        }

        this.targetRing.position.set(params.ballPos.x, 0.48, params.ballPos.z);
        const ringBase = Math.max(1.2, (params.ballDiameter * 0.5 + 1.2) / 1.8);
        this.targetRing.scale.setScalar(ringBase * (1 + Math.sin(this.elapsed * 5.5) * 0.12));
        return;
      }
    }

    let targetX: number | null = null;
    let targetZ: number | null = null;
    let targetIsHomePad = false;

    // 已解锁 W2+ 的大佬在居民区步行时：前数秒鎏金光箭直指自家右侧空降炮（绝不再指 W1 新手村）
    if (showFrontlineCannonGuide && params.frontlineCannonWorldPos) {
      targetX = params.frontlineCannonWorldPos.x;
      targetZ = params.frontlineCannonWorldPos.z;
    }

    if (targetX === null && isFloatingIsland && showFullGuide) {
      const cfg = WORLDS_CONFIG[params.activeWorldId];
      if (cfg.islandPads) {
        targetX = cfg.center.x + cfg.islandPads.recyclePadOffset.x;
        targetZ = cfg.center.z + cfg.islandPads.recyclePadOffset.z;
        targetIsHomePad = true;
      }
    }

    // 满球常驻指引 OR 新手阶段 3（已粘 >=3 只宠）-> 绿色流光箭头直指起跑线南侧/Slot 0 回家自动炸宠！
    if (targetX === null && (showFullGuide || params.stuckPetCount >= 3)) {
      const home = HOME_BASE_PLOTS[0];
      if (home) {
        targetX = home.origin.x + home.pinataPadOffset.x;
        targetZ = home.origin.z + home.pinataPadOffset.z;
        targetIsHomePad = true;
      }
    }

    // 新手阶段 0：尚在广场步行态 -> 引导直奔 Slot 0 门前红色加速通道北上穿过起跑线
    if (
      targetX === null &&
      params.locomotionMode === 'walking' &&
      params.ballPos.z > PLAZA_CONFIG.startLineZ
    ) {
      targetX = HOME_BASE_PLOTS[0]?.origin.x ?? -17;
      targetZ = -8;
    }

    // 阶段 2：已有食物/初始球径足够 -> 引导最近的可粘宠物
    if (targetX === null && (params.stuckFoodCount >= 1 || params.ballDiameter >= 1.35)) {
      let bestDistSq = Infinity;
      for (const pet of params.fieldPets) {
        if (pet.worldId !== 'w1') continue;
        if (params.ballDiameter < pet.species.minBallDiameter) continue;
        const dx = pet.position.x - params.ballPos.x;
        const dz = pet.position.z - params.ballPos.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          targetX = pet.position.x;
          targetZ = pet.position.z;
        }
      }
    }

    // 阶段 1：刚出生 -> 引导最近的糖果食物急速膨胀
    if (targetX === null) {
      let bestDistSq = Infinity;
      for (const food of params.fieldFoods) {
        if (food.worldId !== 'w1') continue;
        const dx = food.position.x - params.ballPos.x;
        const dz = food.position.z - params.ballPos.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          targetX = food.position.x;
          targetZ = food.position.z;
        }
      }
    }

    if (targetX === null || targetZ === null) {
      this.root.visible = false;
      return;
    }

    const dx = targetX - params.ballPos.x;
    const dz = targetZ - params.ballPos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 1.2) {
      this.root.visible = false;
      return;
    }

    this.root.visible = true;
    const yaw = Math.atan2(dx, dz);
    const nx = dx / dist;
    const nz = dz / dist;

    const arrowColor = showFrontlineCannonGuide
      ? '#facc15'
      : targetIsHomePad
        ? '#4ade80'
        : '#fde047';
    const emissiveColor = showFrontlineCannonGuide
      ? '#f59e0b'
      : targetIsHomePad
        ? '#22c55e'
        : '#f59e0b';
    this.arrowMat.color.set(arrowColor);
    this.arrowMat.emissive.set(emissiveColor);
    this.ringMat.color.set(arrowColor);
    this.ringMat.emissive.set(emissiveColor);

    const startOffset = Math.max(1.6, params.ballDiameter * 0.5 + 1.0);
    const span = Math.max(2, Math.min(18, dist - startOffset - 1.2));
    const flowPhase = (this.elapsed * 1.4) % 1;

    for (let i = 0; i < this.arrows.length; i++) {
      const arrow = this.arrows[i]!;
      const t = ((i / this.arrows.length) + flowPhase) % 1;
      const along = startOffset + t * span;
      arrow.position.set(
        params.ballPos.x + nx * along,
        0.48,
        params.ballPos.z + nz * along
      );
      arrow.rotation.y = yaw;
      const pulse = 0.85 + Math.sin(this.elapsed * 6 + i * 1.1) * 0.2;
      arrow.scale.setScalar(pulse);
    }

    this.targetRing.position.set(targetX, 0.46, targetZ);
    const ringScale =
      (targetIsHomePad || showFrontlineCannonGuide ? 2.2 : 1.0) *
      (1 + Math.sin(this.elapsed * 5.5) * 0.14);
    this.targetRing.scale.setScalar(ringScale);
  }
}
