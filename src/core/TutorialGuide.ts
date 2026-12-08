import * as THREE from 'three';
import { HOME_BASE_PLOTS } from '../config/worlds';
import type { WorldId } from '../shared/types';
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
    }
  ): void {
    const showFullGuide = Boolean(params.isFullSnowball);
    const showBeginnerGuide =
      !params.firstPopCompleted && (params.activeWorldId === 'w1' || params.activeWorldId === 'plaza');

    if (!showFullGuide && !showBeginnerGuide) {
      this.root.visible = false;
      return;
    }

    this.elapsed += dt;
    let targetX: number | null = null;
    let targetZ: number | null = null;
    let targetIsHomePad = false;

    // 满球常驻指引 OR 新手阶段 3（已粘 >=3 只宠）-> 绿色流光箭头直指 Slot 0 皮纳塔圆盘回家炸宠！
    if (showFullGuide || params.stuckPetCount >= 3) {
      const home = HOME_BASE_PLOTS[0];
      if (home) {
        targetX = home.origin.x + home.pinataPadOffset.x;
        targetZ = home.origin.z + home.pinataPadOffset.z;
        targetIsHomePad = true;
      }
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

    const arrowColor = targetIsHomePad ? '#4ade80' : '#fde047';
    this.arrowMat.color.set(arrowColor);
    this.arrowMat.emissive.set(targetIsHomePad ? '#22c55e' : '#f59e0b');
    this.ringMat.color.set(arrowColor);

    const startOffset = Math.max(1.6, params.ballDiameter * 0.5 + 1.0);
    const span = Math.max(2, Math.min(18, dist - startOffset - 1.2));
    const flowPhase = (this.elapsed * 1.4) % 1;

    for (let i = 0; i < this.arrows.length; i++) {
      const arrow = this.arrows[i]!;
      const t = ((i / this.arrows.length) + flowPhase) % 1;
      const along = startOffset + t * span;
      arrow.position.set(
        params.ballPos.x + nx * along,
        0.24,
        params.ballPos.z + nz * along
      );
      arrow.rotation.y = yaw;
      const pulse = 0.85 + Math.sin(this.elapsed * 6 + i * 1.1) * 0.2;
      arrow.scale.setScalar(pulse);
    }

    this.targetRing.position.set(targetX, 0.22, targetZ);
    const ringScale = (targetIsHomePad ? 2.2 : 1.0) * (1 + Math.sin(this.elapsed * 5.5) * 0.14);
    this.targetRing.scale.setScalar(ringScale);
  }
}
