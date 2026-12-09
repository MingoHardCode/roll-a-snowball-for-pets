import {
  POTION_LIST,
  POTION_MAX_DURATION_SEC,
  WHEEL_ROBUX_SPIN_COST,
  WHEEL_ROBUX_TEN_SPIN_COST,
  WHEEL_SECTORS_CONFIG,
} from '../config/liveops';
import type { GameStateSnapshot, PotionId, UIActionCallbacks } from '../shared/types';
import {
  escapeHtml,
  formatCountdown,
  getPotionSvg,
  safeText,
  UI_ICONS,
} from './uiUtils';

export class WheelModal {
  private lastSig = '';
  private currentDeg = 0;
  private isSpinning = false;
  private lastResultText = '';
  private lastBatchResults: NonNullable<ReturnType<UIActionCallbacks['onSpinWheel']>['batchResults']> = [];
  private spinTimer: number | null = null;

  constructor(
    private readonly callbacks: UIActionCallbacks,
    private readonly onToast: (msg: string, tone?: 'info' | 'success' | 'warn' | 'error') => void,
    private readonly onCloseModal: () => void,
    private readonly onOpenShopPasses: () => void
  ) {}

  public resetSignature(): void {
    this.lastSig = '';
  }

  private buildWheelSvg(): string {
    const cx = 120;
    const cy = 120;
    const r = 112;
    const step = 360 / WHEEL_SECTORS_CONFIG.length;

    const slices = WHEEL_SECTORS_CONFIG.map((sector, idx) => {
      // 将扇区 idx 中心对齐 12 点钟方向 (-90deg) + idx * 45deg
      const startAngle = (-90 - step / 2 + idx * step) * (Math.PI / 180);
      const endAngle = (-90 + step / 2 + idx * step) * (Math.PI / 180);
      const x1 = cx + r * Math.cos(startAngle);
      const y1 = cy + r * Math.sin(startAngle);
      const x2 = cx + r * Math.cos(endAngle);
      const y2 = cy + r * Math.sin(endAngle);
      const midDeg = idx * step;
      const textColor = sector.isGrandPrize ? '#ffffff' : '#1e293b';

      return `
        <g>
          <path
            d="M ${cx} ${cy} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z"
            fill="${escapeHtml(sector.accentColor)}"
            stroke="#1e293b"
            stroke-width="2"
          />
          <text
            x="${cx}"
            y="${cy - 72}"
            text-anchor="middle"
            fill="${textColor}"
            font-size="10"
            font-weight="900"
            transform="rotate(${midDeg} ${cx} ${cy})"
          >${escapeHtml(sector.shortLabel)}</text>
        </g>
      `;
    }).join('');

    return `
      <svg class="wheel-spinner-svg" viewBox="0 0 240 240" data-el="wheel-svg" style="transform:rotate(${this.currentDeg}deg);">
        <circle cx="${cx}" cy="${cy}" r="${r + 4}" fill="#ffffff" stroke="#581c87" stroke-width="4"/>
        ${slices}
        <circle cx="${cx}" cy="${cy}" r="22" fill="#fde047" stroke="#581c87" stroke-width="3"/>
        <text x="${cx}" y="${cy + 4}" text-anchor="middle" fill="#581c87" font-size="11" font-weight="900">SPIN</text>
      </svg>
    `;
  }

  public render(containerEl: HTMLElement, snapshot: GameStateSnapshot, force = false): void {
    if (this.isSpinning && !force) return;

    const live = snapshot.liveops;
    const sig = [
      live.spinTickets,
      Math.ceil(live.freeSpinCooldownSec),
      snapshot.save.robuxBalance,
      live.potionInventory.coins_2x,
      live.potionInventory.luck_2x,
      live.potionInventory.growth_2x,
      Math.ceil(live.activePotions.coins_2x),
      Math.ceil(live.activePotions.luck_2x),
      Math.ceil(live.activePotions.growth_2x),
      live.paidRandomItemsRestricted ? 1 : 0,
      this.isSpinning ? 1 : 0,
      this.lastResultText,
      this.lastBatchResults.length,
    ].join('|');

    if (!force && sig === this.lastSig) return;
    this.lastSig = sig;

    const freeReady = live.freeSpinCooldownSec <= 0;
    const canTicket = live.spinTickets >= 1;
    const isRestricted = Boolean(live.paidRandomItemsRestricted);
    const canRobux = !isRestricted && snapshot.save.robuxBalance >= WHEEL_ROBUX_SPIN_COST;
    const canRobux10 = !isRestricted && snapshot.save.robuxBalance >= WHEEL_ROBUX_TEN_SPIN_COST;

    const oddsHtml = WHEEL_SECTORS_CONFIG.map(
      (s) =>
        `<span class="rbx-tag" style="background:#f8fafc;color:#1e293b;border:1.5px solid ${escapeHtml(s.accentColor)};font-size:10px;font-weight:900;">${safeText(s.shortLabel)} ${Math.round(s.weight * 100)}%</span>`
    ).join('');

    const batchHtml =
      this.lastBatchResults.length > 0
        ? `<div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:6px;">${this.lastBatchResults
            .map(
              (r) =>
                `<span class="rbx-tag" style="background:${r.isGrandPrize ? '#fee2e2' : '#ffffff'};color:${r.isGrandPrize ? '#b91c1c' : '#334155'};border:1px solid #cbd5e1;font-size:10px;font-weight:800;">${safeText(r.shortLabel)}</span>`
            )
            .join('')}</div>`
        : '';

    const potionsHtml = POTION_LIST.map((p) => {
      const count = live.potionInventory[p.id] ?? 0;
      const activeSec = live.activePotions[p.id] ?? 0;
      const maxCapReached = activeSec >= POTION_MAX_DURATION_SEC - 10;
      return `
        <div class="rbx-card ${activeSec > 0 ? 'is-equipped' : ''}">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <div style="display:flex;align-items:center;gap:8px;">
              ${getPotionSvg(p.id)}
              <div>
                <div style="font-size:14px;font-weight:900;color:#075985;">${safeText(p.name)}</div>
                <div style="font-size:11px;font-weight:800;color:#64748b;">库存：${count} 瓶</div>
              </div>
            </div>
            <span class="rbx-tag" style="background:${activeSec > 0 ? '#bbf7d0' : '#e2e8f0'};color:${activeSec > 0 ? '#166534' : '#334155'};">
              ${activeSec > 0 ? `生效中 ${formatCountdown(activeSec)}` : '未激活'}
            </span>
          </div>
          <div style="font-size:11px;color:#475569;line-height:1.35;">${safeText(p.description)}</div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:auto;">
            <button
              type="button"
              class="rbx-btn rbx-btn--sm ${count > 0 && !maxCapReached ? 'rbx-btn--green' : 'rbx-btn--dark'}"
              data-use-potion="${p.id}"
              ${count > 0 && !maxCapReached ? '' : 'disabled'}
            >
              喝下 (+5 分钟)
            </button>
            <button
              type="button"
              class="rbx-btn rbx-btn--sm rbx-btn--gold"
              data-upsell-pass="1"
            >
              想永久 2x? 看 Pass
            </button>
          </div>
        </div>
      `;
    }).join('');

    containerEl.innerHTML = `
      <div class="modal-header modal-header--purple">
        <div>
          <h2 class="modal-title rbx-stroke-sm">${UI_ICONS.wheel} 幸运开箱 & 幸运转盘 · 增益药水背包</h2>
          <div class="modal-subtitle">
            开箱券：${live.spinTickets} 张 · 2% 头奖【极光冰晶恐龙】· 10 连必出保底大奖!
          </div>
        </div>
        <button type="button" class="modal-close-btn" data-close="1">${UI_ICONS.closeX}</button>
      </div>
      <div class="modal-body">
        <div class="wheel-layout">
          <div class="wheel-stage">
            <div class="wheel-frame">
              <div class="wheel-pointer"></div>
              ${this.buildWheelSvg()}
            </div>
            ${
              this.lastResultText
                ? `<div class="rbx-section-bar" style="width:100%;background:#fef9c3;border-color:#d97706;flex-direction:column;align-items:flex-start;">
                    <span style="font-size:12px;font-weight:900;color:#92400e;">${safeText(this.lastResultText)}</span>
                    ${batchHtml}
                   </div>`
                : ''
            }
            <div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:center;width:100%;">
              <button
                type="button"
                class="rbx-btn rbx-btn--sm ${freeReady && !this.isSpinning ? 'rbx-btn--green' : 'rbx-btn--dark'}"
                data-spin-mode="free"
                ${freeReady && !this.isSpinning ? '' : 'disabled'}
              >
                ${freeReady ? '免费抽 1 次!' : `免费冷却 ${formatCountdown(live.freeSpinCooldownSec)}`}
              </button>
              <button
                type="button"
                class="rbx-btn rbx-btn--sm ${canTicket && !this.isSpinning ? 'rbx-btn--purple' : 'rbx-btn--dark'}"
                data-spin-mode="ticket"
                ${canTicket && !this.isSpinning ? '' : 'disabled'}
              >
                用券开箱 (${live.spinTickets})
              </button>
              ${
                isRestricted
                  ? `<span class="rbx-tag" style="background:#fef3c7;color:#92400e;border:1.5px solid #f59e0b;font-size:11px;font-weight:800;">当前地区受 PolicyService 限制，仅开放免费冷却与开箱券抽取</span>`
                  : `<button
                      type="button"
                      class="rbx-btn rbx-btn--sm ${canRobux && !this.isSpinning ? 'rbx-btn--gold' : 'rbx-btn--dark'}"
                      data-spin-mode="robux"
                      ${canRobux && !this.isSpinning ? '' : 'disabled'}
                    >
                      ${WHEEL_ROBUX_SPIN_COST} R$ 单抽
                    </button>
                    <button
                      type="button"
                      class="rbx-btn rbx-btn--sm ${canRobux10 && !this.isSpinning ? 'rbx-btn--gold' : 'rbx-btn--dark'}"
                      data-spin-mode="robux_10"
                      ${canRobux10 && !this.isSpinning ? '' : 'disabled'}
                    >
                      ${WHEEL_ROBUX_TEN_SPIN_COST} R$ 10连开箱(保底)
                    </button>`
              }
            </div>
            <div style="width:100%;display:flex;flex-wrap:wrap;gap:4px;justify-content:center;padding-top:4px;">
              ${oddsHtml}
            </div>
          </div>

          <div style="display:flex;flex-direction:column;gap:10px;">
            <div class="rbx-section-bar">
              <span style="font-size:13px;font-weight:900;color:#581c87;">
                3 种 5 分钟双倍药水（同瓶叠加最长 30 分钟）
              </span>
            </div>
            ${potionsHtml}
          </div>
        </div>
      </div>
    `;

    this.bindEvents(containerEl);
  }

  private bindEvents(containerEl: HTMLElement): void {
    containerEl.querySelector('[data-close]')?.addEventListener('click', () => this.onCloseModal());

    containerEl.querySelectorAll<HTMLButtonElement>('[data-spin-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.isSpinning) return;
        const mode = btn.dataset.spinMode as 'free' | 'ticket' | 'robux' | 'robux_10';
        const res = this.callbacks.onSpinWheel(mode);
        if (!res.ok || res.sectorIndex === undefined) {
          this.onToast(res.message, 'warn');
          return;
        }
        const pendingBatch = res.batchResults ?? [];

        const sectorIdx = res.sectorIndex;
        const step = 360 / WHEEL_SECTORS_CONFIG.length;
        const desiredMod = ((360 - sectorIdx * step) % 360 + 360) % 360;
        const currentMod = ((this.currentDeg % 360) + 360) % 360;
        const delta = ((desiredMod - currentMod) + 360) % 360;
        this.currentDeg += 360 * 5 + delta;

        this.isSpinning = true;
        const wheelSvg = containerEl.querySelector<HTMLElement>('[data-el="wheel-svg"]');
        if (wheelSvg) {
          wheelSvg.style.transform = `rotate(${this.currentDeg}deg)`;
        }
        containerEl.querySelectorAll<HTMLButtonElement>('[data-spin-mode]').forEach((b) => {
          b.disabled = true;
        });

        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const delayMs = reducedMotion ? 160 : 2650;
        if (this.spinTimer !== null) window.clearTimeout(this.spinTimer);
        this.spinTimer = window.setTimeout(() => {
          this.isSpinning = false;
          this.lastBatchResults = pendingBatch;
          this.lastResultText =
            pendingBatch.length > 0
              ? res.message
              : `开箱获得：${res.rewardSummary ?? res.message}`;
          this.lastSig = '';
          this.onToast(res.message, 'success');
          containerEl.dispatchEvent(new CustomEvent('rbx-rerender-modal', { bubbles: true }));
        }, delayMs);
      });
    });

    containerEl.querySelectorAll<HTMLElement>('[data-use-potion]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.usePotion as PotionId;
        const res = this.callbacks.onUsePotion(pid);
        this.onToast(res.message, res.ok ? 'success' : 'warn');
        this.lastSig = '';
        btn.dispatchEvent(new CustomEvent('rbx-rerender-modal', { bubbles: true }));
      });
    });

    containerEl.querySelectorAll<HTMLElement>('[data-upsell-pass]').forEach((btn) => {
      btn.addEventListener('click', () => this.onOpenShopPasses());
    });
  }
}
