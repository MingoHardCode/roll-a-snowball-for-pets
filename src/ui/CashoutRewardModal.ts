import { MUTATION_CONFIGS } from '../config/pets';
import type { CashoutRewardItem, CashoutRewardSummary } from '../shared/types';
import {
  escapeHtml,
  formatCompactNumber,
  getPetPortraitHtml,
  RARITY_COLORS,
  safeText,
  UI_ICONS,
} from './uiUtils';

export class CashoutRewardModal {
  constructor(
    private readonly onCloseModal: () => void,
    private readonly onOpenSizeUpgrade: () => void
  ) {}

  public render(containerEl: HTMLElement, summary: CashoutRewardSummary): void {
    const heatBadge =
      summary.heatMultiplier > 1
        ? `<span class="rbx-tag" style="background:#fef08a;color:#92400e;">HEAT x${summary.heatMultiplier}</span>`
        : '';
    const feverBadge = summary.feverActive
      ? `<span class="rbx-tag" style="background:#fed7aa;color:#9a3412;">FEVER 狂热</span>`
      : '';
    const mergeBadge =
      summary.mergedCount > 0
        ? `<span class="rbx-tag" style="background:#bbf7d0;color:#166534;">自动 3 合 1 升星 ×${summary.mergedCount}</span>`
        : '';

    const cardsHtml =
      summary.items.length > 0
        ? summary.items.map((item) => this.renderItemCard(item)).join('')
        : `
          <div class="cashout-empty-note">
            本趟带回 ${summary.foodCount} 颗糖果能量，已全部折算成金币！下次试试粘住满地乱窜的萌宠和长腿金光蛋！
          </div>
        `;

    const upgradeBtnHtml = summary.canAffordSizeUpgrade
      ? `<button type="button" class="rbx-btn rbx-btn--green cashout-action-btn" data-cashout-upgrade="1">
          ${UI_ICONS.upgrade} 立刻升雪球 Lv.${summary.nextSizeLevel} (上限 ${summary.nextSizeCap.toFixed(1)}m · ${formatCompactNumber(summary.nextSizeCost)} 金币)
        </button>`
      : '';

    containerEl.innerHTML = `
      <div class="modal-header modal-header--gold">
        <div>
          <h2 class="modal-title rbx-stroke-sm">${UI_ICONS.trophy} 恭喜获得！</h2>
          <div class="modal-subtitle">本趟滚球大丰收 · 宠物已自动入队产金</div>
        </div>
        <button type="button" class="modal-close-btn" data-close="1">${UI_ICONS.closeX}</button>
      </div>
      <div class="modal-body">
        <div class="cashout-coin-hero">
          <div class="cashout-coin-main">
            ${UI_ICONS.coinLg}
            <span class="cashout-coin-num">+${formatCompactNumber(summary.totalCoins)}</span>
            <span class="cashout-coin-unit">金币</span>
          </div>
          <div class="cashout-badges-row">
            ${heatBadge}
            ${feverBadge}
            ${mergeBadge}
          </div>
        </div>

        <div class="cashout-pets-grid">
          ${cardsHtml}
        </div>

        <div class="cashout-footer-actions">
          ${upgradeBtnHtml}
          <button type="button" class="rbx-btn rbx-btn--gold cashout-action-btn" data-close="1">
            ${UI_ICONS.check} 开心收下 · 继续开滚!
          </button>
        </div>
      </div>
    `;

    containerEl.querySelectorAll('[data-close]').forEach((el) => {
      el.addEventListener('click', () => this.onCloseModal());
    });
    containerEl.querySelector('[data-cashout-upgrade]')?.addEventListener('click', () => {
      this.onOpenSizeUpgrade();
    });
  }

  private renderItemCard(item: CashoutRewardItem): string {
    const rarityMeta = RARITY_COLORS[item.rarity];
    const mutCfg = MUTATION_CONFIGS[item.mutation];
    const eggBadge = item.isFromMysteryEgg
      ? `<span class="rbx-tag" style="background:#fde68a;color:#92400e;">神秘金蛋!</span>`
      : '';
    const newBadge = item.isNewDiscovery
      ? `<span class="rbx-tag" style="background:#bbf7d0;color:#166534;">新图鉴!</span>`
      : '';
    const mutBadge =
      item.mutation !== 'normal'
        ? `<span class="rbx-tag" style="background:${escapeHtml(mutCfg.badgeColor)};color:#ffffff;">${safeText(mutCfg.label)}</span>`
        : '';
    const countBadge =
      item.count > 1
        ? `<span class="cashout-count-chip">x${item.count}</span>`
        : '';

    return `
      <div class="cashout-pet-card ${item.isFromMysteryEgg ? 'is-mystery-egg' : ''}" style="border-color:${escapeHtml(rarityMeta.ink)};">
        ${countBadge}
        <div class="cashout-pet-portrait" style="background:${escapeHtml(rarityMeta.color)};border-color:${escapeHtml(rarityMeta.ink)};">
          ${getPetPortraitHtml(item.speciesId)}
        </div>
        <div class="cashout-pet-name">${safeText(item.displayName)}</div>
        <div class="cashout-pet-tags">
          <span class="rbx-tag" style="background:${escapeHtml(rarityMeta.color)};color:${escapeHtml(rarityMeta.ink)};">${safeText(rarityMeta.label)}</span>
          ${eggBadge}
          ${newBadge}
          ${mutBadge}
        </div>
        <div class="cashout-pet-rate">+${formatCompactNumber(item.coinsPerSec)}/s</div>
      </div>
    `;
  }
}
