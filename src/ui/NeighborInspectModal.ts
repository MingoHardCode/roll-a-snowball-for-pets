import { TITLE_CONFIGS } from '../config/achievements';
import {
  getPetSpecies,
  MUTATION_CONFIGS,
  SIZE_TIER_CONFIGS,
  STAR_CONFIGS,
} from '../config/pets';
import { PRESTIGE_TIERS_CONFIG } from '../config/shop';
import { getTreeHeightMeters } from '../config/upgrades';
import type {
  GameStateSnapshot,
  NeighborShowcasePet,
  UIActionCallbacks,
} from '../shared/types';
import {
  escapeHtml,
  formatCompactNumber,
  getPetPortraitHtml,
  RARITY_COLORS,
  safeText,
  UI_ICONS,
} from './uiUtils';

export class NeighborInspectModal {
  private lastSig = '';

  constructor(
    private readonly callbacks: UIActionCallbacks,
    private readonly onCloseModal: () => void
  ) {}

  public resetSignature(): void {
    this.lastSig = '';
  }

  public render(
    containerEl: HTMLElement,
    snapshot: GameStateSnapshot,
    neighborId: string,
    force = false
  ): void {
    const neighbor = snapshot.neighbors.find((n) => n.id === neighborId);
    if (!neighbor) {
      this.onCloseModal();
      return;
    }

    const showcase: NeighborShowcasePet[] =
      neighbor.showcasePets && neighbor.showcasePets.length > 0
        ? neighbor.showcasePets
        : neighbor.bestPetSpeciesId
          ? [
              {
                speciesId: neighbor.bestPetSpeciesId,
                mutation: neighbor.bestPetMutation,
                star: 2,
                sizeTier: neighbor.bestPetSizeTier,
                coinsPerSec: getPetSpecies(neighbor.bestPetSpeciesId).baseCoinsPerSec,
              },
            ]
          : [];

    const sig = [
      neighbor.id,
      Math.floor(neighbor.coins),
      Math.floor(neighbor.coinsPerSec),
      neighbor.treeLevel,
      neighbor.prestigeTier,
      neighbor.equippedTitle,
      neighbor.totalRobuxSpent,
      showcase.map((p) => `${p.speciesId}:${p.mutation}:${p.star}:${p.sizeTier}`).join(','),
    ].join('|');

    if (!force && sig === this.lastSig) return;
    this.lastSig = sig;

    const tierCfg = PRESTIGE_TIERS_CONFIG[neighbor.prestigeTier] ?? PRESTIGE_TIERS_CONFIG[0]!;
    const titleCfg =
      neighbor.equippedTitle !== 'title_none' ? TITLE_CONFIGS[neighbor.equippedTitle] : null;
    const treeH = getTreeHeightMeters(neighbor.treeLevel);

    const petsGridHtml =
      showcase.length === 0
        ? `<div class="hero-showcase">该玩家暂未摆出展示神兽</div>`
        : showcase
            .map((pet, idx) => {
              const sp = getPetSpecies(pet.speciesId);
              const rarity = RARITY_COLORS[sp.rarity];
              const mut = MUTATION_CONFIGS[pet.mutation];
              const starCfg = STAR_CONFIGS[pet.star];
              const sizeCfg = SIZE_TIER_CONFIGS[pet.sizeTier];
              const isChampion = idx === 0;

              return `
                <div class="rbx-card ${isChampion ? 'is-highlight' : ''}">
                  <div class="pet-card-top">
                    <div class="pet-avatar" style="background:linear-gradient(180deg, ${escapeHtml(sp.colors.secondary)}, #ffffff)">
                      ${getPetPortraitHtml(sp.id)}
                    </div>
                    <div class="pet-meta">
                      <div class="pet-name">
                        ${isChampion ? '[C位冠军] ' : ''}${safeText(sp.displayName)}
                      </div>
                      <div style="display:flex;flex-wrap:wrap;gap:4px;margin:3px 0;">
                        <span class="rbx-tag" style="background:${rarity.color};color:${rarity.ink};">${escapeHtml(rarity.label)}</span>
                        <span class="rbx-tag" style="background:${mut.badgeColor};color:#1e293b;">${escapeHtml(mut.label)}</span>
                        <span class="rbx-tag" style="background:#fde047;color:#92400e;">${escapeHtml(starCfg.label)}</span>
                        <span class="rbx-tag" style="background:#bae6fd;color:#075985;">${escapeHtml(sizeCfg.tier)}</span>
                      </div>
                      <div class="pet-stats">+${formatCompactNumber(pet.coinsPerSec)}/s</div>
                    </div>
                  </div>
                </div>
              `;
            })
            .join('');

    containerEl.innerHTML = `
      <div class="modal-header modal-header--purple">
        <div>
          <h2 class="modal-title rbx-stroke-sm">${UI_ICONS.inspect} 围观 ${escapeHtml(neighbor.displayName)} 的神兽展厅</h2>
          <div class="modal-subtitle">
            荣耀 Tier ${tierCfg.tier} · ${safeText(tierCfg.name)} | 圣诞树 Lv.${neighbor.treeLevel} (${treeH}m) | 累计消费 ${neighbor.totalRobuxSpent.toLocaleString('en-US')} R$
          </div>
        </div>
        <button type="button" class="modal-close-btn" data-close="1">${UI_ICONS.closeX}</button>
      </div>
      <div class="modal-body">
        <div class="rbx-section-bar">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span class="rbx-tag" style="background:${escapeHtml(tierCfg.accentColor)};color:#1e293b;">
              T${tierCfg.tier} ${safeText(tierCfg.name)}
            </span>
            ${
              titleCfg
                ? `<span class="rbx-tag" style="background:${escapeHtml(titleCfg.bgColor)};color:${escapeHtml(titleCfg.color)};">${safeText(titleCfg.label)}</span>`
                : ''
            }
            <span style="font-size:12px;font-weight:900;color:#92400e;" class="rbx-num">
              总金币 ${formatCompactNumber(neighbor.coins)} · 秒产 +${formatCompactNumber(neighbor.coinsPerSec)}/s
            </span>
          </div>
          <span style="font-size:12px;font-weight:900;color:#166534;">
            共展示 ${showcase.length} 只巨兽
          </span>
        </div>

        <div class="card-grid card-grid--two-col">${petsGridHtml}</div>

        <div style="display:flex;justify-content:center;gap:10px;padding-top:4px;flex-wrap:wrap;">
          <button type="button" class="rbx-btn rbx-btn--gold" data-teleport-neighbor="${escapeHtml(neighbor.id)}">
            瞬移到他基地前围观
          </button>
          <button type="button" class="rbx-btn rbx-btn--dark" data-close="1">返回</button>
        </div>
      </div>
    `;

    containerEl.querySelectorAll('[data-close]').forEach((el) => {
      el.addEventListener('click', () => this.onCloseModal());
    });

    containerEl.querySelector('[data-teleport-neighbor]')?.addEventListener('click', () => {
      this.callbacks.onVisitNeighborBase(neighbor.id);
      this.onCloseModal();
    });
  }
}
