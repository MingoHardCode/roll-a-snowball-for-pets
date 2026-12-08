import { CALENDAR_CATCH_UP_COST_ROBUX, CALENDAR_DAYS_CONFIG } from '../config/calendar';
import { getPetSpecies } from '../config/pets';
import type { GameStateSnapshot, UIActionCallbacks } from '../shared/types';
import { escapeHtml, formatCountdown, getPetPortraitHtml, safeText, UI_ICONS } from './uiUtils';

export class CalendarModal {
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
    const cal = snapshot.calendar;
    const sig = [
      cal.claimedDays.join(','),
      cal.unlockedDayCount,
      cal.canClaimToday ? 1 : 0,
      Math.ceil(cal.nextUnlockInSec / 10),
      cal.unlockedRainbowTrail ? 1 : 0,
      snapshot.save.robuxBalance,
    ].join('|');

    if (!force && sig === this.lastSig) return;
    this.lastSig = sig;

    const d12Species = getPetSpecies('calendar_nebula_dragon');
    const cardsHtml = CALENDAR_DAYS_CONFIG.map((dayCfg) => {
      const claimed = cal.claimedDays.includes(dayCfg.day);
      const unlocked = dayCfg.day <= cal.unlockedDayCount;
      const canClaimFree = unlocked && !claimed;
      const canCatchUp = !unlocked && !claimed;

      let iconHtml: string = UI_ICONS.coin;
      if (dayCfg.rewardType === 'robux_tickets') iconHtml = UI_ICONS.gem;
      else if (dayCfg.rewardType === 'rainbow_trail') iconHtml = UI_ICONS.party;
      else if (dayCfg.rewardType === 'species' && dayCfg.speciesId) {
        iconHtml = `<span style="width:28px;height:28px;display:inline-block;">${getPetPortraitHtml(dayCfg.speciesId)}</span>`;
      } else if (dayCfg.rewardType === 'feast_exp') {
        iconHtml = UI_ICONS.feed;
      }

      let btnHtml = `<button type="button" class="rbx-btn rbx-btn--sm rbx-btn--dark" disabled>${UI_ICONS.check} 已领取</button>`;
      if (canClaimFree) {
        btnHtml = `<button type="button" class="rbx-btn rbx-btn--sm rbx-btn--green" data-claim-day="${dayCfg.day}">免费签到</button>`;
      } else if (canCatchUp) {
        btnHtml = `<button type="button" class="rbx-btn rbx-btn--sm rbx-btn--gold" data-catchup-day="${dayCfg.day}">补签 ${CALENDAR_CATCH_UP_COST_ROBUX} R$</button>`;
      }

      return `
        <div class="rbx-card ${claimed ? 'is-equipped' : dayCfg.isHighlight ? 'is-highlight' : ''}">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:4px;">
            <span class="rbx-tag" style="background:${dayCfg.isHighlight ? '#fde047' : '#bae6fd'};color:${dayCfg.isHighlight ? '#92400e' : '#075985'};">
              ${safeText(dayCfg.badgeText)}
            </span>
            ${iconHtml}
          </div>
          <div style="font-size:13px;font-weight:900;color:#075985;">${safeText(dayCfg.title)}</div>
          <div style="font-size:11px;color:#475569;line-height:1.3;">${safeText(dayCfg.subtitle)}</div>
          <div style="margin-top:auto;">${btnHtml}</div>
        </div>
      `;
    }).join('');

    containerEl.innerHTML = `
      <div class="modal-header modal-header--red">
        <div>
          <h2 class="modal-title rbx-stroke-sm">${UI_ICONS.calendar} 12日圣诞狂欢签到日历</h2>
          <div class="modal-subtitle">
            已签到 ${cal.claimedDays.length}/12 天 · 已解锁至第 ${cal.unlockedDayCount} 天
            ${cal.unlockedDayCount < 12 ? `· 下日倒计时 ${formatCountdown(cal.nextUnlockInSec)}` : '· 全部天数已解锁'}
          </div>
        </div>
        <button type="button" class="modal-close-btn" data-close="1">${UI_ICONS.closeX}</button>
      </div>
      <div class="modal-body">
        <div class="rbx-section-bar" style="background:#fffbeb;border-color:#d97706;">
          <div style="display:flex;align-items:center;gap:10px;">
            <div style="width:48px;height:48px;flex-shrink:0;">${getPetPortraitHtml(d12Species.id)}</div>
            <div>
              <div style="font-size:14px;font-weight:900;color:#92400e;">
                终极大奖预览：D3 彩虹拖尾 · D7 极光雪狐 · D12 绝版【${safeText(d12Species.displayName)}】
              </div>
              <div style="font-size:11px;color:#475569;">
                基础产出 ${d12Species.baseCoinsPerSec} Coins/s × 极光 4x 变异 = 开局即神兽！支持 ${CALENDAR_CATCH_UP_COST_ROBUX} R$ 体验补签直接带走！
              </div>
            </div>
          </div>
          ${
            this.callbacks.onUnlockNextCalendarDay && cal.unlockedDayCount < 12
              ? `<button type="button" class="rbx-btn rbx-btn--sm rbx-btn--purple" data-unlock-next-day="1">体验加速：解锁下一天</button>`
              : ''
          }
        </div>
        <div class="card-grid card-grid--calendar">${cardsHtml}</div>
      </div>
    `;

    containerEl.querySelector('[data-close]')?.addEventListener('click', () => this.onCloseModal());

    containerEl.querySelector('[data-unlock-next-day]')?.addEventListener('click', () => {
      this.callbacks.onUnlockNextCalendarDay?.();
      this.onToast('已解锁下一天签到奖励！', 'info');
    });

    containerEl.querySelectorAll<HTMLElement>('[data-claim-day]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const day = Number(btn.dataset.claimDay);
        if (this.callbacks.onClaimCalendarDay(day, false)) {
          this.onToast(`成功签到领取第 ${day} 天礼物！`, 'success');
        }
      });
    });

    containerEl.querySelectorAll<HTMLElement>('[data-catchup-day]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const day = Number(btn.dataset.catchupDay);
        if (this.callbacks.onClaimCalendarDay(day, true)) {
          this.onToast(`补签成功！第 ${day} 天大奖已入库！`, 'success');
        } else {
          this.onToast('R$ 余额不足，点击顶部 +500 免费领取体验币即可补签！', 'warn');
        }
      });
    });
  }
}
