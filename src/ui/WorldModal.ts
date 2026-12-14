import {
  PLAYABLE_WORLD_IDS,
  PLAZA_CONFIG,
  WORLDS_CONFIG,
} from '../config/worlds';
import type {
  GameStateSnapshot,
  PlayableWorldId,
  UIActionCallbacks,
  WorldId,
} from '../shared/types';
import { escapeHtml, formatCompactNumber, formatCountdown, safeText, UI_ICONS } from './uiUtils';

export class WorldModal {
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
    const costSig = PLAYABLE_WORLD_IDS.map((w) => {
      const c = snapshot.worldUnlockCosts?.[w];
      return c ? `${c.effectiveCost}:${c.discountActive ? 1 : 0}` : '';
    }).join(',');

    const neighborWorldSig = snapshot.neighbors
      .map((n) => `${n.id}:${n.currentWorld}`)
      .join(',');

    const sig = [
      snapshot.save.currentWorld,
      snapshot.save.unlockedWorlds.join(','),
      Math.floor(snapshot.save.coins),
      snapshot.worldCodexProgress.w1.discovered,
      snapshot.worldCodexProgress.w2.discovered,
      snapshot.worldCodexProgress.w3.discovered,
      snapshot.worldCodexProgress.w4.discovered,
      costSig,
      snapshot.boss.active ? 1 : 0,
      Math.ceil(snapshot.boss.nextSpawnInSec / 5),
      neighborWorldSig,
      snapshot.hitchhike?.active ? snapshot.hitchhike.targetWorldId ?? '' : '',
    ].join('|');

    if (!force && sig === this.lastSig) return;
    this.lastSig = sig;

    const plazaCfg = WORLDS_CONFIG.plaza;
    const isInPlaza = snapshot.save.currentWorld === 'plaza';

    const plazaBannerHtml = `
      <div class="rbx-card is-highlight" style="gap:8px;">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span class="rbx-tag" style="background:${escapeHtml(plazaCfg.themeAccentColor)};color:#1e293b;">十字中央环岛 · 全服共享</span>
            <span style="font-size:16px;font-weight:900;color:#92400e;">${safeText(plazaCfg.name)}</span>
          </div>
          <span style="font-size:12px;font-weight:900;color:#9f1239;">
            Boss ${snapshot.boss.active ? '激战中!' : `${formatCountdown(snapshot.boss.nextSpawnInSec)}后降临`}
          </span>
        </div>
        <div style="font-size:12px;color:#475569;">
          十字中央环岛市集 + 4 臂开放前院直连自家动态主题赛道；NE 45° 木桥通往大嘴 Boss 独立擂台 · L-4 路牌一键切换 W1–W4 赛道主题
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="rbx-btn rbx-btn--sm rbx-btn--gold" data-return-hub="1">
            ${UI_ICONS.home} 0秒回前院 · 出生点
          </button>
          <button
            type="button"
            class="rbx-btn rbx-btn--sm ${isInPlaza ? 'rbx-btn--dark' : 'rbx-btn--blue'}"
            data-switch-world="plaza"
            ${isInPlaza ? 'disabled' : ''}
          >
            ${isInPlaza ? '当前已在十字广场' : '0秒瞬移中央环岛'}
          </button>
          <button type="button" class="rbx-btn rbx-btn--sm rbx-btn--red" data-join-boss="1">
            ${snapshot.boss.active ? '立刻合撞大嘴 Boss' : '召唤 / 前往 Boss 擂台'}
          </button>
        </div>
      </div>
    `;

    const worldCardsHtml = PLAYABLE_WORLD_IDS.map((wid) => {
      const w = WORLDS_CONFIG[wid];
      const isCurrent = snapshot.save.currentWorld === w.id;
      const isUnlocked = snapshot.save.unlockedWorlds.includes(wid);

      const req = w.unlockRequirement;
      const costInfo = snapshot.worldUnlockCosts?.[wid] ?? {
        baseCost: req.coinsCost,
        effectiveCost: req.coinsCost,
        discountActive: false,
      };
      const prevProg = req.previousWorldId
        ? snapshot.worldCodexProgress[req.previousWorldId]
        : null;
      const discountThreshold = req.discountCodexCount ?? 8;
      const canUnlock = !isUnlocked && snapshot.save.coins >= costInfo.effectiveCost;
      const codexInfo = snapshot.worldCodexProgress[wid];

      const hostNeighbor =
        !isUnlocked && wid !== 'w1'
          ? snapshot.neighbors.find((n) => n.currentWorld === wid)
          : undefined;

      let actionBtnHtml = '';
      if (isCurrent) {
        actionBtnHtml = `<button type="button" class="rbx-btn rbx-btn--dark" disabled>当前所在世界</button>`;
      } else if (isUnlocked) {
        actionBtnHtml = `<button type="button" class="rbx-btn rbx-btn--blue" data-switch-world="${w.id}">0秒瞬移前往</button>`;
      } else {
        const priceLabel = costInfo.discountActive
          ? `7折解锁 ${formatCompactNumber(costInfo.effectiveCost)} 金币`
          : `解锁 (${formatCompactNumber(costInfo.effectiveCost)} 金币)`;
        actionBtnHtml = `
          <button type="button" class="rbx-btn ${canUnlock ? 'rbx-btn--green' : 'rbx-btn--dark'}" data-unlock-world="${w.id}" ${canUnlock ? '' : 'disabled'}>
            ${priceLabel}
          </button>
        `;
      }

      const hitchhikeBtnHtml = hostNeighbor
        ? `
          <div class="world-hitchhike-wrap">
            <div class="world-hitchhike-host">
              同服玩家 ${escapeHtml(hostNeighbor.displayName)} 正在此主题赛道刷宠
            </div>
            <button
              type="button"
              class="rbx-btn rbx-btn--purple world-hitchhike-btn"
              data-hitchhike-world="${w.id}"
              data-hitchhike-host="${escapeHtml(hostNeighbor.displayName)}"
            >
              ${UI_ICONS.cannon} 免费蹭车前往 (领 1.5x 红包)
            </button>
          </div>
        `
        : '';

      const discountHintHtml =
        !isUnlocked && req.previousWorldId
          ? costInfo.discountActive
            ? `<div style="font-size:11px;color:#166534;font-weight:900;">
                已享图鉴 7 折优惠！原价 <span style="text-decoration:line-through;opacity:0.7;">${formatCompactNumber(costInfo.baseCost)}</span> → ${formatCompactNumber(costInfo.effectiveCost)} 金币
              </div>`
            : `<div style="font-size:11px;color:#92400e;font-weight:800;">
                金币直接解锁（集齐 ${req.previousWorldId.toUpperCase()} 图鉴 ${prevProg?.discovered ?? 0}/${discountThreshold} 可享 7 折）
              </div>`
          : '';

      return `
        <div class="rbx-card ${isCurrent ? 'is-equipped' : ''}">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
            <span class="rbx-tag" style="background:${escapeHtml(w.themeAccentColor)};color:#1e293b;">
              产值 ${w.economyTierMultiplier}x
            </span>
            <span style="font-size:12px;font-weight:900;color:#075985;" class="rbx-num">
              图鉴 ${codexInfo.discovered}/${codexInfo.total}
            </span>
          </div>
          <div style="font-size:15px;font-weight:900;color:#075985;">${safeText(w.name)}</div>
          <div style="font-size:12px;color:#475569;line-height:1.35;">${safeText(w.subtitle)}</div>
          ${discountHintHtml}
          <div class="world-card-actions">${actionBtnHtml}${hitchhikeBtnHtml}</div>
        </div>
      `;
    }).join('');

    containerEl.innerHTML = `
      <div class="modal-header">
        <div>
          <h2 class="modal-title rbx-stroke-sm">${UI_ICONS.world} 4 大主题赛道 · 十字玩具广场切换台</h2>
          <div class="modal-subtitle">L-4 路牌切换 Arm 0 赛道主题 (W1–W4) · 1.2m–10.0m 连续变大闯关</div>
        </div>
        <button type="button" class="modal-close-btn" data-close="1">${UI_ICONS.closeX}</button>
      </div>
      <div class="modal-body">
        ${plazaBannerHtml}
        <div class="card-grid card-grid--two-col">${worldCardsHtml}</div>
      </div>
    `;

    containerEl.querySelector('[data-close]')?.addEventListener('click', () => this.onCloseModal());

    containerEl.querySelector('[data-return-hub]')?.addEventListener('click', () => {
      if (this.callbacks.onReturnToHub) {
        this.callbacks.onReturnToHub();
      } else {
        this.callbacks.onSwitchWorld('w1');
      }
      this.onCloseModal();
    });

    containerEl.querySelector('[data-join-boss]')?.addEventListener('click', () => {
      this.callbacks.onSummonOrJoinBoss();
      this.onCloseModal();
    });

    containerEl.querySelectorAll<HTMLElement>('[data-switch-world]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const wid = btn.dataset.switchWorld as WorldId;
        this.callbacks.onSwitchWorld(wid);
        this.onCloseModal();
      });
    });

    containerEl.querySelectorAll<HTMLElement>('[data-hitchhike-world]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const wid = btn.dataset.hitchhikeWorld as PlayableWorldId;
        const hostName = btn.dataset.hitchhikeHost;
        this.callbacks.onHitchhikeWorld?.(wid, hostName);
        this.onCloseModal();
      });
    });

    containerEl.querySelectorAll<HTMLElement>('[data-unlock-world]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const wid = btn.dataset.unlockWorld as PlayableWorldId;
        const ok = this.callbacks.onUnlockWorld(wid);
        if (ok) {
          this.onToast(`成功解锁新世界 ${wid.toUpperCase()}！立即开滚！`, 'success');
          this.onCloseModal();
        } else {
          this.onToast('金币不足！多滚雪球或触发 Sticky Fever 暴富即可直接解锁！', 'warn');
        }
      });
    });
  }
}
