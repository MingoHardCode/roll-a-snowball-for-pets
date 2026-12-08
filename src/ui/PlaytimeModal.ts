import { PLAYTIME_REWARDS_CONFIG } from '../config/liveops';
import { getPetSpecies } from '../config/pets';
import type { GameStateSnapshot, UIActionCallbacks } from '../shared/types';
import {
  escapeHtml,
  formatCountdown,
  getPetPortraitHtml,
  getPotionSvg,
  safeText,
  UI_ICONS,
} from './uiUtils';

export class PlaytimeModal {
  private lastSig = '';

  constructor(
    private readonly callbacks: UIActionCallbacks,
    private readonly onToast: (msg: string, tone?: 'info' | 'success' | 'warn' | 'error') => void,
    private readonly onCloseModal: () => void
  ) {}

  public resetSignature(): void {
    this.lastSig = '';
  }

  public render(containerEl: HTMLElement, snapshot: GameStateSnapshot, force = false): void {
    const live = snapshot.liveops;
    const sig = [
      Math.floor(live.playtimeSeconds),
      live.claimedPlaytimeIds.join(','),
      live.claimablePlaytimeCount,
    ].join('|');

    if (!force && sig === this.lastSig) return;
    this.lastSig = sig;

    const cardsHtml = PLAYTIME_REWARDS_CONFIG.map((tier) => {
      const claimed = live.claimedPlaytimeIds.includes(tier.id);
      const unlocked = live.playtimeSeconds >= tier.requiredSeconds;
      const canClaim = unlocked && !claimed;
      const remaining = Math.max(0, tier.requiredSeconds - live.playtimeSeconds);
      const pct = Math.min(100, (live.playtimeSeconds / Math.max(1, tier.requiredSeconds)) * 100);

      let iconHtml: string = UI_ICONS.coin;
      if (tier.speciesId) {
        iconHtml = `<div style="width:36px;height:36px;">${getPetPortraitHtml(tier.speciesId)}</div>`;
      } else if (tier.potionId) {
        iconHtml = getPotionSvg(tier.potionId);
      } else if (tier.robuxTickets) {
        iconHtml = UI_ICONS.gem;
      } else if (tier.spinTickets) {
        iconHtml = UI_ICONS.wheel;
      }

      let btnHtml = `<button type="button" class="rbx-btn rbx-btn--sm rbx-btn--dark" disabled>倒计时 ${formatCountdown(remaining)}</button>`;
      if (claimed) {
        btnHtml = `<button type="button" class="rbx-btn rbx-btn--sm rbx-btn--dark" disabled>${UI_ICONS.check} 已领取</button>`;
      } else if (canClaim) {
        btnHtml = `<button type="button" class="rbx-btn rbx-btn--sm rbx-btn--green" data-claim-pt="${escapeHtml(tier.id)}">立即领取!</button>`;
      }

      const speciesNote = tier.speciesId ? getPetSpecies(tier.speciesId).displayName : '';

      return `
        <div class="rbx-card ${claimed ? 'is-equipped' : canClaim ? 'is-highlight' : ''}">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
            <span class="rbx-tag" style="background:${canClaim ? '#fde047' : '#bae6fd'};color:${canClaim ? '#92400e' : '#075985'};">
              第 ${tier.order} 档 · ${escapeHtml(tier.label)}
            </span>
            ${iconHtml}
          </div>
          <div style="font-size:13px;font-weight:900;color:#075985;line-height:1.35;">
            ${safeText(tier.rewardSummary)}
          </div>
          ${
            speciesNote
              ? `<div style="font-size:11px;font-weight:800;color:#9f1239;">限定 60 分钟绝版神兽：${safeText(speciesNote)}</div>`
              : ''
          }
          <div class="rbx-progress-track">
            <div class="rbx-progress-fill" style="width:${pct.toFixed(1)}%;"></div>
            <span class="rbx-progress-text">
              ${claimed ? '已入库' : unlocked ? '可领取!' : `差 ${formatCountdown(remaining)}`}
            </span>
          </div>
          <div style="margin-top:auto;">${btnHtml}</div>
        </div>
      `;
    }).join('');

    containerEl.innerHTML = `
      <div class="modal-header modal-header--green">
        <div>
          <h2 class="modal-title rbx-stroke-sm">${UI_ICONS.playtime} 在线时长礼包（8 档累计不重置）</h2>
          <div class="modal-subtitle">
            已累计在线 ${formatCountdown(live.playtimeSeconds)} · 当前可领 ${live.claimablePlaytimeCount} 档 · 满 60 分钟送绝版神宠！
          </div>
        </div>
        <button type="button" class="modal-close-btn" data-close="1">${UI_ICONS.closeX}</button>
      </div>
      <div class="modal-body">
        <div class="rbx-section-bar">
          <span style="font-size:12px;font-weight:900;color:#166534;">
            边推雪球边计时！1m/3m 送转盘券与加速药水，15m/40m 免费拿体验 R$，60m 抱走【姜饼糖霜翼龙】！
          </span>
          <span class="rbx-tag" style="background:#dcfce7;color:#166534;">
            已领 ${live.claimedPlaytimeIds.length} / ${PLAYTIME_REWARDS_CONFIG.length}
          </span>
        </div>
        <div class="card-grid card-grid--playtime">${cardsHtml}</div>
      </div>
    `;

    containerEl.querySelector('[data-close]')?.addEventListener('click', () => this.onCloseModal());
    containerEl.querySelectorAll<HTMLElement>('[data-claim-pt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tierId = btn.dataset.claimPt!;
        const res = this.callbacks.onClaimPlaytimeReward(tierId);
        this.onToast(res.message, res.ok ? 'success' : 'warn');
        this.lastSig = '';
        btn.dispatchEvent(new CustomEvent('rbx-rerender-modal', { bubbles: true }));
      });
    });
  }
}
