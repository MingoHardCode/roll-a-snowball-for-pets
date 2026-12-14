import type { GameStateSnapshot, PlayableWorldId, UIActionCallbacks } from '../shared/types';
import {
  formatCompactNumber,
  formatCountdown,
  formatMmSs,
  getWorldBadgeMeta,
  setTextIfChanged,
  UI_ICONS,
} from './uiUtils';

export interface JoystickVector {
  /** -1 (左) .. +1 (右) */
  x: number;
  /** +1 (上/前推) .. -1 (下/后拉)，与 InputManager.setVirtualJoystick 约定一致 */
  y: number;
}

export class MobileControls {
  public readonly el: HTMLElement;

  private joystickZoneEl: HTMLElement;
  private joystickKnobEl: HTMLElement;
  private promptContainerEl: HTMLElement;
  private sprintBtnEl: HTMLButtonElement;
  private sprintSubEl: HTMLElement;
  private dashChargeCircleEl: SVGCircleElement;
  private dashPressed = false;
  private dashPointerId: number | null = null;
  private dashHandledByPointer = false;
  private autoBtnEl: HTMLButtonElement;
  private autoSubEl: HTMLElement;
  private autoVoucherBadgeEl: HTMLElement;
  private popBtnEl: HTMLButtonElement;
  private popLabelEl: HTMLElement;
  private popSubEl: HTMLElement;
  private popVoucherBadgeEl: HTMLElement;

  private sleighPromptBtn: HTMLButtonElement;
  private bearPromptBtn: HTMLButtonElement;
  private offlinePromptBtn: HTMLButtonElement;
  private inspectPromptBtn: HTMLButtonElement;
  private inspectTextEl: HTMLElement;
  private nearbyHitchhikeBtn: HTMLButtonElement;
  private nearbyHitchhikeTextEl: HTMLElement;
  private launchFrontlineBtn: HTMLButtonElement;
  private launchFrontlineTextEl: HTMLElement;
  private returnHubBtn: HTMLButtonElement;
  private returnHubTextEl: HTMLElement;
  private freeIslandGuideEl: HTMLElement;
  private freeGuideTextEl: HTMLElement;
  private fullPopPromptBtn: HTMLButtonElement;
  private fullPopTextEl: HTMLElement;
  private nearbyNeighbor: { id: string; displayName: string; petCount: number } | null = null;
  private latestSnapshot: GameStateSnapshot | null = null;
  private latestFrontlineWorldId: PlayableWorldId = 'w2';

  private vector: JoystickVector = { x: 0, y: 0 };
  private activePointerId: number | null = null;
  private joystickListener: ((vec: JoystickVector) => void) | null = null;

  constructor(
    private readonly callbacks: UIActionCallbacks,
    private readonly onOpenOfflinePinata: () => void,
    private readonly onInspectNeighbor?: (neighborId: string) => void
  ) {
    this.el = document.createElement('div');
    this.el.className = 'hud-bottom-layer';

    this.el.innerHTML = `
      <div class="joystick-zone" data-el="joy-zone" title="拖动虚拟摇杆控制滚球（桌面端支持 WASD / 方向键）">
        <div class="joystick-knob" data-el="joy-knob"></div>
        <div class="joystick-hint">摇杆 / WASD</div>
      </div>

      <div class="context-prompts" data-el="prompts">
        <button type="button" class="prompt-pill-btn prompt-pill-btn--fullpop" data-el="btn-full-pop" style="display:none;">
          ${UI_ICONS.bolt}
          <span data-el="full-pop-text"></span>
        </button>
        <button type="button" class="prompt-pill-btn prompt-pill-btn--frontline" data-el="btn-launch-frontline" style="display:none;">
          ${UI_ICONS.cannon}
          <span data-el="launch-frontline-text">空降前线 W2 (T)</span>
        </button>
        <button type="button" class="prompt-pill-btn prompt-pill-btn--hub" data-el="btn-return-hub" style="display:none;">
          ${UI_ICONS.home}
          <span data-el="return-hub-text">0秒回大厅 (H)</span>
        </button>
        <div class="context-guide-pill" data-el="free-island-guide" style="display:none;">
          ${UI_ICONS.world}
          <span data-el="free-guide-text">滚入南端免费回收圈 / 传送门返回</span>
        </div>
        <button type="button" class="prompt-pill-btn prompt-pill-btn--inspect" data-el="btn-inspect" style="display:none;">
          ${UI_ICONS.inspect}
          <span data-el="inspect-text"></span>
        </button>
        <button type="button" class="prompt-pill-btn prompt-pill-btn--hitchhike" data-el="btn-nearby-hitchhike" style="display:none;">
          ${UI_ICONS.cannon}
          <span data-el="nearby-hitchhike-text"></span>
        </button>
        <button type="button" class="prompt-pill-btn" data-el="btn-sleigh" style="display:none;"></button>
        <button type="button" class="prompt-pill-btn prompt-pill-btn--bear" data-el="btn-bear" style="display:none;"></button>
        <button type="button" class="prompt-pill-btn" data-el="btn-offline" style="display:none;"></button>
      </div>

      <div class="action-buttons-cluster">
        <button type="button" class="round-action-btn round-action-btn--sprint" data-el="btn-sprint" title="点按猛冲 / 长按蓄力保龄球撞击">
          <svg class="dash-charge-ring" viewBox="0 0 80 80" aria-hidden="true">
            <circle class="dash-charge-track" cx="40" cy="40" r="35" />
            <circle class="dash-charge-progress" data-el="dash-charge-circle" cx="40" cy="40" r="35" />
          </svg>
          <span class="action-hotkey">Space</span>
          <span class="action-icon">
            <svg class="action-icon-svg" viewBox="0 0 24 24" aria-hidden="true">
              <polygon points="13,2 4,14 11,14 9,22 20,10 13,10" fill="#fde047" stroke="#92400e" stroke-width="2" stroke-linejoin="round"/>
            </svg>
          </span>
          <span class="action-label">猛冲蓄撞</span>
          <span class="action-sub" data-el="sprint-sub">点按/长按</span>
        </button>

        <button type="button" class="round-action-btn round-action-btn--auto" data-el="btn-auto">
          <span class="action-hotkey">F</span>
          <span class="action-voucher-badge" data-el="auto-voucher-badge" style="display:none;"></span>
          <span class="action-icon">
            <svg class="action-icon-svg" viewBox="0 0 24 24" aria-hidden="true">
              <rect x="4" y="6" width="16" height="13" rx="4" fill="#e0f2fe" stroke="#075985" stroke-width="2"/>
              <line x1="12" y1="2" x2="12" y2="6" stroke="#075985" stroke-width="2.2" stroke-linecap="round"/>
              <circle cx="12" cy="2" r="1.7" fill="#fde047" stroke="#075985" stroke-width="1.2"/>
              <circle cx="9.2" cy="12" r="1.8" fill="#0ea5e9" stroke="#075985" stroke-width="1.2"/>
              <circle cx="14.8" cy="12" r="1.8" fill="#0ea5e9" stroke="#075985" stroke-width="1.2"/>
              <line x1="9" y1="15.8" x2="15" y2="15.8" stroke="#075985" stroke-width="1.8" stroke-linecap="round"/>
            </svg>
          </span>
          <span class="action-label">Auto滚球</span>
          <span class="action-sub" data-el="auto-sub">关闭</span>
        </button>

        <button type="button" class="round-action-btn round-action-btn--pop" data-el="btn-pop">
          <span class="action-hotkey">R</span>
          <span class="action-voucher-badge" data-el="pop-voucher-badge" style="display:none;"></span>
          <span class="action-icon">
            <svg class="action-icon-svg" viewBox="0 0 24 24" aria-hidden="true">
              <rect x="4" y="9" width="16" height="12" rx="2.5" fill="#fff1f2" stroke="#9f1239" stroke-width="2"/>
              <rect x="3" y="6" width="18" height="4" rx="1.5" fill="#fde047" stroke="#92400e" stroke-width="2"/>
              <line x1="12" y1="6" x2="12" y2="21" stroke="#fbbf24" stroke-width="2.4"/>
              <path d="M12 6c-2.5-3-5-2-4.5 0M12 6c2.5-3 5-2 4.5 0" fill="none" stroke="#9f1239" stroke-width="2" stroke-linecap="round"/>
            </svg>
          </span>
          <span class="action-label" data-el="pop-label">回家炸宠</span>
          <span class="action-sub" data-el="pop-sub">0 只</span>
        </button>
      </div>
    `;

    this.joystickZoneEl = this.el.querySelector('[data-el="joy-zone"]')!;
    this.joystickKnobEl = this.el.querySelector('[data-el="joy-knob"]')!;
    this.promptContainerEl = this.el.querySelector('[data-el="prompts"]')!;
    this.sprintBtnEl = this.el.querySelector('[data-el="btn-sprint"]')!;
    this.sprintSubEl = this.el.querySelector('[data-el="sprint-sub"]')!;
    this.dashChargeCircleEl = this.el.querySelector('[data-el="dash-charge-circle"]')!;
    this.autoBtnEl = this.el.querySelector('[data-el="btn-auto"]')!;
    this.autoSubEl = this.el.querySelector('[data-el="auto-sub"]')!;
    this.autoVoucherBadgeEl = this.el.querySelector('[data-el="auto-voucher-badge"]')!;
    this.popBtnEl = this.el.querySelector('[data-el="btn-pop"]')!;
    this.popLabelEl = this.el.querySelector('[data-el="pop-label"]')!;
    this.popSubEl = this.el.querySelector('[data-el="pop-sub"]')!;
    this.popVoucherBadgeEl = this.el.querySelector('[data-el="pop-voucher-badge"]')!;

    this.fullPopPromptBtn = this.promptContainerEl.querySelector('[data-el="btn-full-pop"]')!;
    this.fullPopTextEl = this.promptContainerEl.querySelector('[data-el="full-pop-text"]')!;
    this.launchFrontlineBtn = this.promptContainerEl.querySelector('[data-el="btn-launch-frontline"]')!;
    this.launchFrontlineTextEl = this.promptContainerEl.querySelector('[data-el="launch-frontline-text"]')!;
    this.returnHubBtn = this.promptContainerEl.querySelector('[data-el="btn-return-hub"]')!;
    this.returnHubTextEl = this.promptContainerEl.querySelector('[data-el="return-hub-text"]')!;
    this.freeIslandGuideEl = this.promptContainerEl.querySelector('[data-el="free-island-guide"]')!;
    this.freeGuideTextEl = this.promptContainerEl.querySelector('[data-el="free-guide-text"]')!;
    this.sleighPromptBtn = this.promptContainerEl.querySelector('[data-el="btn-sleigh"]')!;
    this.bearPromptBtn = this.promptContainerEl.querySelector('[data-el="btn-bear"]')!;
    this.offlinePromptBtn = this.promptContainerEl.querySelector('[data-el="btn-offline"]')!;
    this.inspectPromptBtn = this.promptContainerEl.querySelector('[data-el="btn-inspect"]')!;
    this.inspectTextEl = this.promptContainerEl.querySelector('[data-el="inspect-text"]')!;
    this.nearbyHitchhikeBtn = this.promptContainerEl.querySelector('[data-el="btn-nearby-hitchhike"]')!;
    this.nearbyHitchhikeTextEl = this.promptContainerEl.querySelector('[data-el="nearby-hitchhike-text"]')!;

    this.bindDashChargeEvents();
    this.autoBtnEl.addEventListener('click', () => this.callbacks.onToggleAutoRoll());
    this.popBtnEl.addEventListener('click', () => this.callbacks.onRecallAndPop());
    this.fullPopPromptBtn.addEventListener('click', () => this.callbacks.onRecallAndPop());
    this.launchFrontlineBtn.addEventListener('click', () => {
      this.callbacks.onLaunchFrontline?.(this.latestFrontlineWorldId);
    });
    this.returnHubBtn.addEventListener('click', () => {
      this.callbacks.onReturnToHub?.();
    });

    this.sleighPromptBtn.addEventListener('click', () => this.callbacks.onManualDispatchSleigh());
    this.bearPromptBtn.addEventListener('click', () => this.callbacks.onClickThiefBear());
    this.offlinePromptBtn.addEventListener('click', () => this.onOpenOfflinePinata());
    this.inspectPromptBtn.addEventListener('click', () => {
      if (this.nearbyNeighbor) {
        this.onInspectNeighbor?.(this.nearbyNeighbor.id);
      }
    });
    this.nearbyHitchhikeBtn.addEventListener('click', () => {
      if (this.nearbyNeighbor) {
        this.callbacks.onHitchhikeNeighbor?.(this.nearbyNeighbor.id);
      }
    });

    this.bindJoystickEvents();
  }

  public getVector(): JoystickVector {
    return { x: this.vector.x, y: this.vector.y };
  }

  public setJoystickListener(listener: ((vec: JoystickVector) => void) | null): void {
    this.joystickListener = listener;
  }

  public setNearbyNeighborInspect(
    neighbor: { id: string; displayName: string; petCount: number } | null
  ): void {
    this.nearbyNeighbor = neighbor;
    if (neighbor) {
      this.inspectPromptBtn.style.display = 'inline-flex';
      setTextIfChanged(
        this.inspectTextEl,
        `围观 ${neighbor.displayName} 的 ${neighbor.petCount} 只神兽`
      );
    } else {
      this.inspectPromptBtn.style.display = 'none';
    }
    this.updateNearbyHitchhikePrompt();
  }

  private updateNearbyHitchhikePrompt(): void {
    const neighbor = this.nearbyNeighbor;
    const snapshot = this.latestSnapshot;
    if (!neighbor || !snapshot) {
      this.nearbyHitchhikeBtn.style.display = 'none';
      return;
    }

    const nSnap = snapshot.neighbors.find((n) => n.id === neighbor.id);
    const targetWorld = nSnap?.currentWorld;
    const isNeighborOnIsland =
      targetWorld === 'w2' || targetWorld === 'w3' || targetWorld === 'w4';

    if (
      !nSnap ||
      !isNeighborOnIsland ||
      (snapshot.hitchhike.active && snapshot.hitchhike.hostNeighborId === nSnap.id)
    ) {
      this.nearbyHitchhikeBtn.style.display = 'none';
      return;
    }

    const isUnlocked = snapshot.save.unlockedWorlds.includes(targetWorld);
    const worldTag = getWorldBadgeMeta(targetWorld).shortLabel;
    this.nearbyHitchhikeBtn.style.display = 'inline-flex';
    setTextIfChanged(
      this.nearbyHitchhikeTextEl,
      isUnlocked
        ? `同刷 ${nSnap.displayName} (${worldTag})`
        : `免费蹭车 ${nSnap.displayName} (${worldTag})`
    );
  }

  private bindDashChargeEvents(): void {
    const releaseDash = () => {
      if (!this.dashPressed) return;
      this.dashPressed = false;
      this.dashPointerId = null;
      this.sprintBtnEl.classList.remove('is-pressed');
      if (this.callbacks.onDashRelease) {
        this.callbacks.onDashRelease();
      } else {
        this.callbacks.onSprint();
      }
    };

    this.sprintBtnEl.addEventListener('pointerdown', (e: PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      this.dashPressed = true;
      this.dashPointerId = e.pointerId;
      this.dashHandledByPointer = true;
      this.sprintBtnEl.classList.add('is-pressed');
      try {
        this.sprintBtnEl.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture errors on synthetic events
      }
      this.callbacks.onDashPress?.();
    });

    this.sprintBtnEl.addEventListener('pointerup', (e: PointerEvent) => {
      if (this.dashPointerId !== null && e.pointerId !== this.dashPointerId) return;
      e.preventDefault();
      releaseDash();
    });

    this.sprintBtnEl.addEventListener('pointercancel', (e: PointerEvent) => {
      if (this.dashPointerId !== null && e.pointerId !== this.dashPointerId) return;
      releaseDash();
    });

    // Keyboard / synthetic click fallback
    this.sprintBtnEl.addEventListener('click', () => {
      if (this.dashHandledByPointer) {
        this.dashHandledByPointer = false;
        return;
      }
      if (this.callbacks.onDashPress && this.callbacks.onDashRelease) {
        this.callbacks.onDashPress();
        this.callbacks.onDashRelease();
      } else {
        this.callbacks.onSprint();
      }
    });
  }

  private bindJoystickEvents(): void {
    const updateFromClientPos = (clientX: number, clientY: number) => {
      const rect = this.joystickZoneEl.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const maxRadius = rect.width * 0.36;

      let dx = clientX - centerX;
      let dy = clientY - centerY;
      const dist = Math.hypot(dx, dy);
      if (dist > maxRadius && dist > 0.001) {
        dx = (dx / dist) * maxRadius;
        dy = (dy / dist) * maxRadius;
      }

      this.joystickKnobEl.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
      const normX = dx / maxRadius;
      const normY = -dy / maxRadius;
      this.vector = {
        x: Math.abs(normX) < 0.08 ? 0 : Number(normX.toFixed(3)),
        y: Math.abs(normY) < 0.08 ? 0 : Number(normY.toFixed(3)),
      };
      this.joystickListener?.(this.getVector());
    };

    const resetKnob = () => {
      this.activePointerId = null;
      this.joystickZoneEl.classList.remove('is-dragging');
      this.joystickKnobEl.style.transform = 'translate(0px, 0px)';
      this.vector = { x: 0, y: 0 };
      this.joystickListener?.({ x: 0, y: 0 });
    };

    this.joystickZoneEl.addEventListener('pointerdown', (e: PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      this.activePointerId = e.pointerId;
      this.joystickZoneEl.classList.add('is-dragging');
      try {
        this.joystickZoneEl.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture issues on synthetic events
      }
      updateFromClientPos(e.clientX, e.clientY);
    });

    this.joystickZoneEl.addEventListener('pointermove', (e: PointerEvent) => {
      if (this.activePointerId !== e.pointerId) return;
      e.preventDefault();
      updateFromClientPos(e.clientX, e.clientY);
    });

    const handlePointerEnd = (e: PointerEvent) => {
      if (this.activePointerId !== e.pointerId) return;
      e.preventDefault();
      resetKnob();
    };

    this.joystickZoneEl.addEventListener('pointerup', handlePointerEnd);
    this.joystickZoneEl.addEventListener('pointercancel', handlePointerEnd);
  }

  public update(snapshot: GameStateSnapshot): void {
    this.latestSnapshot = snapshot;
    this.latestFrontlineWorldId = snapshot.frontlineWorldId;

    const cd = snapshot.snowball.sprintCooldownSec;
    const chargePct = Math.max(0, Math.min(1, snapshot.snowball.dashChargePct ?? 0));
    const ringCircumference = 2 * Math.PI * 35; // r=35
    const offset = ringCircumference * (1 - chargePct);
    this.dashChargeCircleEl.style.strokeDasharray = `${ringCircumference.toFixed(2)}`;
    this.dashChargeCircleEl.style.strokeDashoffset = `${offset.toFixed(2)}`;
    this.sprintBtnEl.classList.toggle('is-charging', chargePct > 0.02);
    this.sprintBtnEl.classList.toggle('is-slam-ready', chargePct >= 0.95);

    if (chargePct >= 0.95) {
      setTextIfChanged(this.sprintSubEl, '蓄满松手!');
      this.sprintBtnEl.style.opacity = '1';
    } else if (chargePct > 0.04) {
      setTextIfChanged(this.sprintSubEl, `蓄力 ${Math.round(chargePct * 100)}%`);
      this.sprintBtnEl.style.opacity = '1';
    } else if (cd > 0.05) {
      setTextIfChanged(this.sprintSubEl, `${cd.toFixed(1)}s`);
      this.sprintBtnEl.style.opacity = '0.78';
    } else {
      setTextIfChanged(this.sprintSubEl, '点冲/长按');
      this.sprintBtnEl.style.opacity = '1';
    }

    const isAuto = snapshot.snowball.isAutoRolling;
    this.autoBtnEl.classList.toggle('is-active', isAuto);
    setTextIfChanged(this.autoSubEl, isAuto ? '巡航中' : '关闭');

    const onIsland = Boolean(snapshot.isOnFloatingIsland);
    const isWalkingInHub = !onIsland && snapshot.snowball.locomotionMode === 'walking';
    const hasBeam = Boolean(snapshot.hasPortableBeamAccess);
    const beamVoucherSec = Math.ceil(snapshot.trialVouchersRemainingSec?.portable_beam ?? 0);
    const magnetVoucherSec = Math.ceil(snapshot.trialVouchersRemainingSec?.super_magnet ?? 0);

    if (magnetVoucherSec > 0) {
      this.autoVoucherBadgeEl.style.display = 'inline-flex';
      setTextIfChanged(this.autoVoucherBadgeEl, `券 ${formatMmSs(magnetVoucherSec)}`);
    } else {
      this.autoVoucherBadgeEl.style.display = 'none';
    }

    const stuck = snapshot.snowball.stuckPetCount;
    const isFull = stuck >= snapshot.snowball.maxStickCapacity && snapshot.snowball.maxStickCapacity > 0;
    const ready = stuck > 0 || snapshot.snowball.hasStuckThiefBear;

    if (isWalkingInHub) {
      this.popBtnEl.style.display = 'none';
      this.popVoucherBadgeEl.style.display = 'none';
    } else {
      this.popBtnEl.style.display = 'flex';
      this.popBtnEl.classList.toggle('is-island', onIsland);

      if (hasBeam) {
        this.popBtnEl.classList.add('is-beam-unlocked');
        this.popBtnEl.classList.remove('is-beam-locked');
        this.popBtnEl.classList.toggle('is-ready', ready);
        setTextIfChanged(this.popLabelEl, onIsland ? '原地光束炸宠' : '光束炸宠');
        setTextIfChanged(
          this.popSubEl,
          snapshot.snowball.hasStuckThiefBear ? `${stuck}只+熊` : `${stuck} 只`
        );
      } else {
        this.popBtnEl.classList.remove('is-beam-unlocked', 'is-ready');
        this.popBtnEl.classList.add('is-beam-locked');
        setTextIfChanged(this.popLabelEl, '光束·P1特权');
        setTextIfChanged(
          this.popSubEl,
          onIsland
            ? stuck > 0
              ? `${stuck}只·去南端`
              : '去南端回收'
            : stuck > 0
              ? `${stuck}只·回南线`
              : '回南线炸宠'
        );
      }

      if (hasBeam && beamVoucherSec > 0) {
        this.popVoucherBadgeEl.style.display = 'inline-flex';
        setTextIfChanged(this.popVoucherBadgeEl, `券 ${formatMmSs(beamVoucherSec)}`);
      } else {
        this.popVoucherBadgeEl.style.display = 'none';
      }
    }

    if (!isWalkingInHub && isFull && hasBeam) {
      this.fullPopPromptBtn.style.display = 'inline-flex';
      setTextIfChanged(
        this.fullPopTextEl,
        onIsland
          ? `雪球装满 ${stuck} 只神兽！按 R 或点此原地光束炸宠！`
          : `雪球装满 ${stuck} 只神兽！按 R 或点此光束炸宠收钱！`
      );
    } else {
      this.fullPopPromptBtn.style.display = 'none';
    }

    const canShowFrontline =
      snapshot.canLaunchFrontline &&
      (!onIsland || (hasBeam && snapshot.frontlineWorldId !== snapshot.save.currentWorld));
    if (canShowFrontline) {
      this.launchFrontlineBtn.style.display = 'inline-flex';
      const voucherSuffix =
        hasBeam && beamVoucherSec > 0 ? ` · 券${formatMmSs(beamVoucherSec)}` : '';
      const prefix = onIsland ? '0秒飞前线' : '空降前线';
      setTextIfChanged(
        this.launchFrontlineTextEl,
        `${prefix} ${snapshot.frontlineWorldId.toUpperCase()} (T)${voucherSuffix}`
      );
    } else {
      this.launchFrontlineBtn.style.display = 'none';
    }

    if (onIsland && hasBeam) {
      this.returnHubBtn.style.display = 'inline-flex';
      const voucherSuffix = beamVoucherSec > 0 ? ` · 券${formatMmSs(beamVoucherSec)}` : '';
      setTextIfChanged(this.returnHubTextEl, `0秒回大厅 (H)${voucherSuffix}`);
    } else {
      this.returnHubBtn.style.display = 'none';
    }

    if (!isWalkingInHub && !hasBeam && (isFull || (onIsland && stuck > 0))) {
      this.freeIslandGuideEl.style.display = 'inline-flex';
      setTextIfChanged(
        this.freeGuideTextEl,
        onIsland
          ? isFull
            ? `雪球装满 ${stuck} 只！滚入南端免费回收圈结算`
            : '滚入南端免费回收圈 / 传送门返回'
          : `雪球装满 ${stuck} 只！滚回 59m 黄金靶盘砸开收金币`
      );
    } else {
      this.freeIslandGuideEl.style.display = 'none';
    }

    this.updateNearbyHitchhikePrompt();

    const sleigh = snapshot.sleigh;
    if (sleigh.pendingCoins > 0 && !sleigh.isSleighOut) {
      this.sleighPromptBtn.style.display = 'inline-flex';
      setTextIfChanged(
        this.sleighPromptBtn,
        `手动摇铃发车 +50% (${formatCompactNumber(sleigh.pendingCoins)} 金币 · 自动${formatCountdown(sleigh.autoCooldownRemainingSec)})`
      );
    } else if (sleigh.isSleighOut) {
      this.sleighPromptBtn.style.display = 'inline-flex';
      setTextIfChanged(this.sleighPromptBtn, '雪橇送货狂飙中...');
    } else {
      this.sleighPromptBtn.style.display = 'none';
    }

    const bear = snapshot.thiefBear;
    if (bear.active && bear.clicksRemaining > 0) {
      this.bearPromptBtn.style.display = 'inline-flex';
      setTextIfChanged(
        this.bearPromptBtn,
        `偷货雪熊潜入！狂点封箱 (${bear.clicksRemaining}下) 爆 ${formatCompactNumber(bear.rewardCoins)}`
      );
    } else {
      this.bearPromptBtn.style.display = 'none';
    }

    if (snapshot.pendingOfflinePinata && snapshot.pendingOfflinePinata.accumulatedCoins > 0) {
      this.offlinePromptBtn.style.display = 'inline-flex';
      setTextIfChanged(
        this.offlinePromptBtn,
        `门口巨型离线雪球！一脚踢爆 ${formatCompactNumber(snapshot.pendingOfflinePinata.accumulatedCoins)}`
      );
    } else {
      this.offlinePromptBtn.style.display = 'none';
    }
  }
}
