import * as THREE from 'three';
import type { Vec3 } from '../shared/types';

export type ShakePreset =
  | 'ice_break'
  | 'crystal_shatter'
  | 'pinata_pop'
  | 'boss_hit'
  | 'boss_explode'
  | 'bounce_land'
  | 'firework_launch'
  | 'fever_trigger'
  | 'colossus_arrival'
  | 'cannon_launch'
  | 'gong_boom'
  | 'disco_drop'
  | 'stick_rare'
  | 'bowling_strike'
  | 'egg_crack'
  | 'powerup_pickup'
  | 'wall_crack';

interface ActiveSquash {
  target: THREE.Object3D;
  elapsed: number;
  duration: number;
  intensity: number;
  baseScaleX: number;
  baseScaleY: number;
  baseScaleZ: number;
}

const SHAKE_PRESET_TRAUMA: Record<ShakePreset, number> = {
  stick_rare: 0.22,
  bounce_land: 0.34,
  disco_drop: 0.36,
  fever_trigger: 0.38,
  firework_launch: 0.44,
  ice_break: 0.48,
  cannon_launch: 0.54,
  colossus_arrival: 0.55,
  gong_boom: 0.62,
  crystal_shatter: 0.64,
  boss_hit: 0.38,
  pinata_pop: 0.58,
  boss_explode: 0.92,
  bowling_strike: 0.52,
  egg_crack: 0.42,
  powerup_pickup: 0.28,
  wall_crack: 0.30,
};

/**
 * 纯函数：计算 Q 弹 Squash & Stretch 体积守恒缩放曲线
 * @param elapsed 经过时间（秒）
 * @param duration 持续时间（秒，默认 0.36）
 * @param intensity 初始形变强度（默认 0.32，正值先压扁再拉高弹回）
 */
export function evaluateSquashStretch(
  elapsed: number,
  duration = 0.36,
  intensity = 0.32
): Vec3 {
  if (elapsed <= 0 || elapsed >= duration || duration <= 0) {
    return { x: 1, y: 1, z: 1 };
  }
  const t = elapsed / duration;
  const damping = Math.exp(-5.5 * t);
  const osc = Math.cos(t * Math.PI * 3.5);
  // 第一瞬间向下压扁 (1 - intensity)，随后回弹拉长再收敛至 1
  const sy = Math.max(0.45, 1 - intensity * damping * osc);
  const sxz = 1 / Math.sqrt(sy);
  return { x: sxz, y: sy, z: sxz };
}

/**
 * 纯函数：Q 弹 Pop-In 出现曲线 (0 -> ~1.22 -> 0.95 -> 1.0)
 * @param t 归一化进度 [0, 1]
 */
export function evaluatePopElastic(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const c4 = (2 * Math.PI) / 3;
  return Math.pow(2, -9 * t) * Math.sin((t * 10 - 0.75) * c4) + 1;
}

/**
 * 纯函数：抛物线弹跳进度曲线 [0, 1] -> [0, 1, 0]
 */
export function evaluateBounceArc(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 4 * clamped * (1 - clamped);
}

/**
 * 多巴胺视效冲击力工具：
 * - 屏幕微震（破冰墙 / 皮纳塔炸开 / Boss 爆炸 / W2 弹跳落地）
 * - 冲刺与加速门 FOV 动态拉伸
 * - Object3D Q 弹 Squash & Stretch 弹簧驱动器
 * - 可选微顿帧 (Hitstop) 时间缩放
 */
export class JuiceEffects {
  // 屏幕震动状态
  private trauma = 0;
  private shakeTime = 0;
  private shakeDecayPerSec = 3.6;
  private maxOffset = 0.28;
  private maxRollRad = 0;
  private readonly currentShakeOffset: Vec3 = { x: 0, y: 0, z: 0 };
  private currentShakeRoll = 0;
  private readonly appliedCameraOffset = new THREE.Vector3();
  private appliedCameraRoll = 0;

  // FOV 拉伸状态
  private targetFovOffset = 0;
  private currentFovOffset = 0;
  private lastAppliedFov = -1;

  // 雪球自身 Q 弹脉冲通道（避免直接修改未知的 baseScale）
  private ballSquashElapsed = 1;
  private ballSquashDuration = 0.32;
  private ballSquashIntensity = 0;

  // 独立 Object3D Q 弹动画列表
  private readonly activeSquashes: ActiveSquash[] = [];

  // 极短顿帧（用于超大破坏瞬间增强打击感）
  private hitstopRemaining = 0;

  /**
   * 触发预设或自定义强度的屏幕微震
   */
  public triggerShake(presetOrAmount: ShakePreset | number): void {
    const amount =
      typeof presetOrAmount === 'number'
        ? presetOrAmount
        : SHAKE_PRESET_TRAUMA[presetOrAmount];
    this.trauma = Math.min(1, Math.max(this.trauma, amount));
  }

  /**
   * 叠加微震（适合连续撞击）
   */
  public addTrauma(amount: number): void {
    this.trauma = Math.min(1, this.trauma + Math.max(0, amount));
  }

  /**
   * 设置冲刺 / 加速状态对应的目标 FOV 增量（度）
   */
  public setSprintFov(active: boolean, extraFov = 11): void {
    this.targetFovOffset = active ? Math.max(0, extraFov) : 0;
  }

  /**
   * 触发雪球 Q 弹脉冲（粘宠/吃食物/弹跳落地时调用）
   */
  public triggerBallSquash(intensity = 0.24, duration = 0.3): void {
    this.ballSquashElapsed = 0;
    this.ballSquashDuration = Math.max(0.1, duration);
    this.ballSquashIntensity = Math.min(0.55, Math.max(this.ballSquashIntensity * 0.5, intensity));
  }

  /**
   * 获取当前帧雪球应叠加的 Q 弹比例系数
   */
  public getBallSquashScale(): Vec3 {
    if (this.ballSquashElapsed >= this.ballSquashDuration) {
      return { x: 1, y: 1, z: 1 };
    }
    return evaluateSquashStretch(
      this.ballSquashElapsed,
      this.ballSquashDuration,
      this.ballSquashIntensity
    );
  }

  /**
   * 为任意 Three.js 物体触发一次 Q 弹形变（如宠物落地、礼盒弹出、雪橇摇晃）
   */
  public triggerObjectSquash(
    target: THREE.Object3D,
    intensity = 0.32,
    duration = 0.36,
    baseScale?: Vec3
  ): void {
    for (let i = 0; i < this.activeSquashes.length; i++) {
      const item = this.activeSquashes[i];
      if (item.target === target) {
        item.elapsed = 0;
        item.duration = duration;
        item.intensity = intensity;
        if (baseScale) {
          item.baseScaleX = baseScale.x;
          item.baseScaleY = baseScale.y;
          item.baseScaleZ = baseScale.z;
        }
        return;
      }
    }

    this.activeSquashes.push({
      target,
      elapsed: 0,
      duration: Math.max(0.08, duration),
      intensity,
      baseScaleX: baseScale ? baseScale.x : target.scale.x,
      baseScaleY: baseScale ? baseScale.y : target.scale.y,
      baseScaleZ: baseScale ? baseScale.z : target.scale.z,
    });
  }

  /**
   * 触发极短微顿帧（支持 80ms Hitstop 爆破打击感）
   */
  public triggerHitstop(durationSec = 0.08): void {
    this.hitstopRemaining = Math.max(this.hitstopRemaining, Math.min(0.12, durationSec));
  }

  /**
   * V6.6 保龄球猛冲撞击组合反馈（微震 + Q弹 + 可选 60ms Hitstop）
   */
  public triggerBowlingImpact(isStrike = true): void {
    this.triggerShake(isStrike ? 'bowling_strike' : 'bounce_land');
    this.triggerBallSquash(isStrike ? 0.34 : 0.22, 0.28);
    if (isStrike) {
      this.triggerHitstop(0.06);
    }
  }

  /**
   * V6.6 神秘金蛋破壳震动与弹跳反馈
   */
  public triggerEggCrackJuice(isRare = false): void {
    this.triggerShake('egg_crack');
    this.triggerBallSquash(isRare ? 0.36 : 0.25, 0.32);
  }

  /**
   * 返回经过微顿帧调制后的逻辑 dt
   */
  public consumeEffectiveDt(rawDt: number): number {
    const safeDt = Math.min(0.05, Math.max(0, rawDt));
    if (this.hitstopRemaining > 0) {
      this.hitstopRemaining = Math.max(0, this.hitstopRemaining - safeDt);
      return safeDt * 0.12;
    }
    return safeDt;
  }

  /**
   * 每帧更新所有 Juice 曲线状态
   */
  public update(dt: number): void {
    const safeDt = Math.min(0.05, Math.max(0, dt));
    if (safeDt <= 0) return;

    // 1. 更新屏幕微震
    this.shakeTime += safeDt * 34;
    if (this.trauma > 0) {
      const shakePower = this.trauma * this.trauma;
      this.currentShakeOffset.x =
        (Math.sin(this.shakeTime * 1.13) + Math.cos(this.shakeTime * 2.31) * 0.5) *
        0.67 *
        this.maxOffset *
        shakePower;
      this.currentShakeOffset.y =
        (Math.cos(this.shakeTime * 1.47) + Math.sin(this.shakeTime * 2.79) * 0.5) *
        0.67 *
        this.maxOffset *
        shakePower;
      this.currentShakeOffset.z =
        Math.sin(this.shakeTime * 1.89) * 0.45 * this.maxOffset * shakePower;
      this.currentShakeRoll =
        Math.sin(this.shakeTime * 1.63) * this.maxRollRad * shakePower;

      this.trauma = Math.max(0, this.trauma - this.shakeDecayPerSec * safeDt);
    } else {
      this.currentShakeOffset.x = 0;
      this.currentShakeOffset.y = 0;
      this.currentShakeOffset.z = 0;
      this.currentShakeRoll = 0;
    }

    // 2. 平滑插值 FOV 拉伸（柔和防晕动）
    const lerpSpeed = this.targetFovOffset > this.currentFovOffset ? 5 : 4.5;
    const alpha = 1 - Math.exp(-lerpSpeed * safeDt);
    this.currentFovOffset += (this.targetFovOffset - this.currentFovOffset) * alpha;
    if (Math.abs(this.targetFovOffset - this.currentFovOffset) < 0.01) {
      this.currentFovOffset = this.targetFovOffset;
    }

    // 3. 更新雪球脉冲通道
    if (this.ballSquashElapsed < this.ballSquashDuration) {
      this.ballSquashElapsed += safeDt;
      if (this.ballSquashElapsed >= this.ballSquashDuration) {
        this.ballSquashIntensity = 0;
      }
    }

    // 4. 更新独立 Object3D Squash & Stretch 队列
    for (let i = this.activeSquashes.length - 1; i >= 0; i--) {
      const item = this.activeSquashes[i];
      item.elapsed += safeDt;
      if (item.elapsed >= item.duration) {
        item.target.scale.set(item.baseScaleX, item.baseScaleY, item.baseScaleZ);
        this.activeSquashes.splice(i, 1);
        continue;
      }
      const s = evaluateSquashStretch(item.elapsed, item.duration, item.intensity);
      item.target.scale.set(
        item.baseScaleX * s.x,
        item.baseScaleY * s.y,
        item.baseScaleZ * s.z
      );
    }
  }

  /**
   * 在镜头跟随计算之前调用，撤销上一帧施加的震动偏移，确保零镜头漂移
   */
  public restoreCamera(camera: THREE.PerspectiveCamera): void {
    if (
      this.appliedCameraOffset.x !== 0 ||
      this.appliedCameraOffset.y !== 0 ||
      this.appliedCameraOffset.z !== 0
    ) {
      camera.position.sub(this.appliedCameraOffset);
      this.appliedCameraOffset.set(0, 0, 0);
    }
    if (this.appliedCameraRoll !== 0) {
      camera.rotation.z -= this.appliedCameraRoll;
      this.appliedCameraRoll = 0;
    }
  }

  /**
   * 在镜头跟随计算之后调用，叠加屏幕震动与冲刺 FOV 拉伸
   */
  public applyToCamera(camera: THREE.PerspectiveCamera, baseFov = 60): void {
    // 施加微震位移与微倾角
    this.appliedCameraOffset.set(
      this.currentShakeOffset.x,
      this.currentShakeOffset.y,
      this.currentShakeOffset.z
    );
    if (
      this.appliedCameraOffset.x !== 0 ||
      this.appliedCameraOffset.y !== 0 ||
      this.appliedCameraOffset.z !== 0
    ) {
      camera.position.add(this.appliedCameraOffset);
    }
    if (this.currentShakeRoll !== 0) {
      camera.rotation.z += this.currentShakeRoll;
      this.appliedCameraRoll = this.currentShakeRoll;
    }

    // 仅当 FOV 有实质变化时刷新投影矩阵
    const desiredFov = baseFov + this.currentFovOffset;
    if (Math.abs(desiredFov - this.lastAppliedFov) > 0.02) {
      camera.fov = desiredFov;
      camera.updateProjectionMatrix();
      this.lastAppliedFov = desiredFov;
    }
  }

  public getShakeOffset(): Vec3 {
    return { ...this.currentShakeOffset };
  }

  public getFovOffset(): number {
    return this.currentFovOffset;
  }

  public clear(): void {
    this.trauma = 0;
    this.targetFovOffset = 0;
    this.currentFovOffset = 0;
    this.hitstopRemaining = 0;
    this.ballSquashElapsed = 1;
    this.ballSquashIntensity = 0;
    this.activeSquashes.length = 0;
    this.currentShakeOffset.x = 0;
    this.currentShakeOffset.y = 0;
    this.currentShakeOffset.z = 0;
    this.currentShakeRoll = 0;
  }
}
