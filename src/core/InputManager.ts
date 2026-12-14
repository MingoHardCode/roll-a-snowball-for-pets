export interface MoveInput {
  /** 世界空间 X 方向输入（已按相机偏航角旋转，[-1, 1]） */
  x: number;
  /** 世界空间 Z 方向输入（已按相机偏航角旋转，[-1, 1]） */
  z: number;
  /** 原始水平轴（右为正） */
  rawX: number;
  /** 原始垂直轴（前/上为正） */
  rawY: number;
  /** 是否有主动方向输入 */
  hasInput: boolean;
}

export interface CameraAngles {
  yaw: number;
  pitch: number;
  distance: number;
}

export interface InputShortcutCallbacks {
  onLaunchFrontline?: () => void;
  onReturnToHub?: () => void;
}

export interface DashReleaseEvent {
  type: 'tap' | 'slam';
  chargePct: number;
}

/**
 * 统一输入管理器：
 * - PC：WASD / 方向键移动、Space/Shift 短按猛冲/长按蓄力保龄球猛砸、Q/E 与鼠标右键/左键拖拽平滑旋转偏航角、滚轮平滑缩放距离
 * - 手机端：接收 MobileControls 注入的虚拟摇杆二维向量与 Dash 按住/松开回调
 */
export class InputManager {
  private keysDown = new Set<string>();
  private virtualX = 0;
  private virtualY = 0;
  private sprintQueued = false;
  private isDashHeld = false;
  private dashPressStartMs = 0;
  private pendingDashRelease: DashReleaseEvent | null = null;
  private enabled = true;
  private shortcutCallbacks: InputShortcutCallbacks = {};

  private cameraYaw = 0;
  private targetCameraYaw = 0;
  private cameraPitch = 0.42;
  private targetCameraPitch = 0.42;
  private cameraDistance = 24;
  private targetCameraDistance = 24;

  private isDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private dragTotalPx = 0;
  private lastDragEndedAtMs = 0;
  private activePointerId: number | null = null;

  private readonly domElement: HTMLElement;

  private readonly onKeyDownBound: (e: KeyboardEvent) => void;
  private readonly onKeyUpBound: (e: KeyboardEvent) => void;
  private readonly onBlurBound: () => void;
  private readonly onPointerDownBound: (e: PointerEvent) => void;
  private readonly onPointerMoveBound: (e: PointerEvent) => void;
  private readonly onPointerUpBound: (e: PointerEvent) => void;
  private readonly onWheelBound: (e: WheelEvent) => void;
  private readonly onContextMenuBound: (e: MouseEvent) => void;

  constructor(domElement: HTMLElement) {
    this.domElement = domElement;

    this.onKeyDownBound = this.handleKeyDown.bind(this);
    this.onKeyUpBound = this.handleKeyUp.bind(this);
    this.onBlurBound = this.handleBlur.bind(this);
    this.onPointerDownBound = this.handlePointerDown.bind(this);
    this.onPointerMoveBound = this.handlePointerMove.bind(this);
    this.onPointerUpBound = this.handlePointerUp.bind(this);
    this.onWheelBound = this.handleWheel.bind(this);
    this.onContextMenuBound = (e: MouseEvent) => e.preventDefault();

    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('blur', this.onBlurBound);

    this.domElement.addEventListener('pointerdown', this.onPointerDownBound);
    window.addEventListener('pointermove', this.onPointerMoveBound);
    window.addEventListener('pointerup', this.onPointerUpBound);
    window.addEventListener('pointercancel', this.onPointerUpBound);
    this.domElement.addEventListener('wheel', this.onWheelBound, { passive: true });
    this.domElement.addEventListener('contextmenu', this.onContextMenuBound);
  }

  private isTypingInInput(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable;
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (this.isTypingInInput(e.target)) return;

    const code = e.code;
    this.keysDown.add(code);

    if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
      if (code === 'Space') e.preventDefault();
      if (!e.repeat && this.enabled) {
        this.triggerDashPress();
      }
      return;
    }

    if (this.enabled && !e.repeat) {
      if (code === 'KeyT') {
        this.shortcutCallbacks.onLaunchFrontline?.();
      } else if (code === 'KeyH') {
        this.shortcutCallbacks.onReturnToHub?.();
      }
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    const code = e.code;
    this.keysDown.delete(code);
    if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
      if (
        !this.keysDown.has('Space') &&
        !this.keysDown.has('ShiftLeft') &&
        !this.keysDown.has('ShiftRight')
      ) {
        this.triggerDashRelease();
      }
    }
  }

  private handleBlur(): void {
    this.keysDown.clear();
    this.isDashHeld = false;
    this.dashPressStartMs = 0;
    this.pendingDashRelease = null;
    this.isDragging = false;
    this.activePointerId = null;
  }

  private handlePointerDown(e: PointerEvent): void {
    // 仅响应直接在 3D 画布上的拖拽，避免抢占 UI 控件事件
    if (e.target !== this.domElement) return;
    if (e.button !== 0 && e.button !== 2) return;

    this.isDragging = true;
    this.activePointerId = e.pointerId;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.dragTotalPx = 0;
  }

  private handlePointerMove(e: PointerEvent): void {
    if (!this.isDragging) return;
    if (this.activePointerId !== null && e.pointerId !== this.activePointerId) return;

    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.dragTotalPx += Math.hypot(dx, dy);

    this.targetCameraYaw -= dx * 0.0038;
    this.targetCameraPitch = Math.max(
      0.24,
      Math.min(1.15, this.targetCameraPitch + dy * 0.0032)
    );
  }

  private handlePointerUp(e: PointerEvent): void {
    if (this.activePointerId !== null && e.pointerId !== this.activePointerId) return;
    if (this.dragTotalPx > 6) {
      this.lastDragEndedAtMs = performance.now();
    }
    this.isDragging = false;
    this.activePointerId = null;
  }

  private handleWheel(e: WheelEvent): void {
    this.targetCameraDistance = Math.max(
      12,
      Math.min(62, this.targetCameraDistance + e.deltaY * 0.025)
    );
  }

  /** 判断刚刚是否完成了一次拖拽视角（避免拖拽松手误触 3D 点击） */
  public didDragRecently(): boolean {
    return performance.now() - this.lastDragEndedAtMs < 180;
  }

  /** 由 MobileControls 注入虚拟摇杆状态（x: 右为正[-1,1], y: 上为正[-1,1]） */
  public setVirtualJoystick(x: number, y: number): void {
    this.virtualX = Math.max(-1, Math.min(1, x));
    this.virtualY = Math.max(-1, Math.min(1, y));
  }

  /** 外部按钮（如手机冲刺按钮）触发冲刺 */
  public triggerSprint(): void {
    this.sprintQueued = true;
    this.pendingDashRelease = { type: 'tap', chargePct: 0 };
  }

  /** V6.6 按下猛冲键/按钮，开始 0.4s 保龄球蓄力 */
  public triggerDashPress(): void {
    if (!this.enabled) return;
    if (!this.isDashHeld) {
      this.isDashHeld = true;
      this.dashPressStartMs = performance.now();
    }
  }

  /** V6.6 松开猛冲键/按钮，按蓄力时长派发 tap 或 slam */
  public triggerDashRelease(): void {
    if (!this.isDashHeld) return;
    const chargePct = this.getDashChargePct();
    this.isDashHeld = false;
    this.dashPressStartMs = 0;
    this.pendingDashRelease = {
      type: chargePct >= 0.55 ? 'slam' : 'tap',
      chargePct,
    };
    this.sprintQueued = true;
  }

  /** 获取当前蓄力进度 [0..1]（0.36s 满蓄力） */
  public getDashChargePct(): number {
    if (!this.enabled || !this.isDashHeld || this.dashPressStartMs <= 0) {
      return 0;
    }
    const elapsedSec = Math.max(0, (performance.now() - this.dashPressStartMs) / 1000);
    return Math.min(1, elapsedSec / 0.36);
  }

  /** 消费一次猛冲释放事件 */
  public consumeDashRelease(): DashReleaseEvent | null {
    if (!this.enabled) {
      this.pendingDashRelease = null;
      return null;
    }
    const evt = this.pendingDashRelease;
    this.pendingDashRelease = null;
    if (evt) {
      this.sprintQueued = false;
    }
    return evt;
  }

  public setShortcutCallbacks(callbacks: InputShortcutCallbacks): void {
    this.shortcutCallbacks = callbacks;
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.keysDown.clear();
      this.sprintQueued = false;
      this.isDashHeld = false;
      this.dashPressStartMs = 0;
      this.pendingDashRelease = null;
    }
  }

  /** 消费一次冲刺触发脉冲 */
  public consumeSprintPressed(): boolean {
    if (!this.enabled) {
      this.sprintQueued = false;
      return false;
    }
    if (!this.sprintQueued) return false;
    this.sprintQueued = false;
    return true;
  }

  /** 支持 Q/E 平滑微调视角及右键拖拽惯性阻尼（每帧调用） */
  public update(dt: number): void {
    if (this.keysDown.has('KeyQ')) {
      this.targetCameraYaw += 1.95 * dt;
    }
    if (this.keysDown.has('KeyE')) {
      this.targetCameraYaw -= 1.95 * dt;
    }

    const smooth = 1 - Math.exp(-15 * Math.min(0.05, dt));
    this.cameraYaw += (this.targetCameraYaw - this.cameraYaw) * smooth;
    this.cameraPitch += (this.targetCameraPitch - this.cameraPitch) * smooth;
    this.cameraDistance += (this.targetCameraDistance - this.cameraDistance) * smooth;
  }

  /** 重置相机朝向（例如世界切换或前往邻居基地后） */
  public resetCameraOrientation(yaw = 0, pitch = 0.31): void {
    this.cameraYaw = yaw;
    this.targetCameraYaw = yaw;
    this.cameraPitch = pitch;
    this.targetCameraPitch = pitch;
  }

  public getCameraYawOffset(): number {
    return this.cameraYaw;
  }

  public getCameraAngles(): CameraAngles {
    return {
      yaw: this.cameraYaw,
      pitch: this.cameraPitch,
      distance: this.cameraDistance,
    };
  }

  /** 获取合并键盘 + 虚拟摇杆后的世界 XZ 移动向量 */
  public getMoveInput(): MoveInput {
    if (!this.enabled) {
      return { x: 0, z: 0, rawX: 0, rawY: 0, hasInput: false };
    }
    let kbX = 0;
    let kbY = 0;

    if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) kbX -= 1;
    if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) kbX += 1;
    if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) kbY += 1;
    if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) kbY -= 1;

    let rawX = Math.abs(this.virtualX) > 0.05 ? this.virtualX : kbX;
    let rawY = Math.abs(this.virtualY) > 0.05 ? this.virtualY : kbY;

    const len = Math.hypot(rawX, rawY);
    if (len > 1) {
      rawX /= len;
      rawY /= len;
    }

    if (len < 0.02) {
      return { x: 0, z: 0, rawX: 0, rawY: 0, hasInput: false };
    }

    const cos = Math.cos(this.cameraYaw);
    const sin = Math.sin(this.cameraYaw);
    const forwardX = -sin;
    const forwardZ = -cos;
    const rightX = cos;
    const rightZ = -sin;

    const worldX = rightX * rawX + forwardX * rawY;
    const worldZ = rightZ * rawX + forwardZ * rawY;

    return {
      x: worldX,
      z: worldZ,
      rawX,
      rawY,
      hasInput: true,
    };
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('blur', this.onBlurBound);
    this.domElement.removeEventListener('pointerdown', this.onPointerDownBound);
    window.removeEventListener('pointermove', this.onPointerMoveBound);
    window.removeEventListener('pointerup', this.onPointerUpBound);
    window.removeEventListener('pointercancel', this.onPointerUpBound);
    this.domElement.removeEventListener('wheel', this.onWheelBound);
    this.domElement.removeEventListener('contextmenu', this.onContextMenuBound);
  }
}
