import {
  getPetSpecies,
  MUTATION_CONFIGS,
  PET_SPECIES_LIST,
  SIZE_TIER_CONFIGS,
  STAR_CONFIGS,
} from '../config/pets';
import { FEED_PET_CONFIG, getFeedCostCoins } from '../config/upgrades';
import type {
  GameStateSnapshot,
  MutationType,
  OwnedPet,
  PlayableWorldId,
  StarLevel,
  UIActionCallbacks,
} from '../shared/types';
import {
  escapeHtml,
  formatCompactNumber,
  getPetPortraitHtml,
  getPetUnitCoinsPerSec,
  RARITY_COLORS,
  safeText,
  UI_ICONS,
} from './uiUtils';

type PetsTab = 'bag' | 'codex';

interface MergeGroup {
  speciesId: string;
  mutation: MutationType;
  star: StarLevel;
  count: number;
}

export class PetsModal {
  private activeTab: PetsTab = 'bag';
  private codexWorldFilter: PlayableWorldId | 'all' = 'all';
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
    const petsSig = snapshot.save.pets
      .map((p) => `${p.uid}:${p.isEquipped ? 1 : 0}:${p.star}:${p.sizeTier}:${p.feedExp}`)
      .join(',');
    const sig = [
      this.activeTab,
      this.codexWorldFilter,
      Math.floor(snapshot.save.coins),
      snapshot.maxEquipSlots,
      snapshot.save.autoMeltEnabled ? '1' : '0',
      snapshot.save.settings.autoMeltMaxRarity,
      snapshot.save.ownedPasses.includes('pass_c') ? '1' : '0',
      snapshot.save.discoveredSpeciesIds.length,
      snapshot.save.maxStarSpeciesIds.length,
      petsSig,
    ].join('|');

    if (!force && sig === this.lastSig) return;
    this.lastSig = sig;

    const equippedCount = snapshot.save.pets.filter((p) => p.isEquipped).length;
    const totalGlobalMaxStarBonus = snapshot.save.maxStarSpeciesIds.length * 5;

    const tabsHtml = `
      <div class="modal-tabs">
        <button type="button" class="modal-tab ${this.activeTab === 'bag' ? 'is-active' : ''}" data-tab="bag">
          ${UI_ICONS.pets} 我的神兽 (${snapshot.save.pets.length}/${snapshot.inventoryCapacity})
        </button>
        <button type="button" class="modal-tab ${this.activeTab === 'codex' ? 'is-active' : ''}" data-tab="codex">
          ${UI_ICONS.star} ${PET_SPECIES_LIST.length}只图鉴 (${snapshot.save.discoveredSpeciesIds.length}/${PET_SPECIES_LIST.length})
        </button>
      </div>
    `;

    const bodyHtml =
      this.activeTab === 'bag'
        ? this.renderBagTab(snapshot, equippedCount)
        : this.renderCodexTab(snapshot, totalGlobalMaxStarBonus);

    containerEl.innerHTML = `
      <div class="modal-header modal-header--pink">
        <div>
          <h2 class="modal-title rbx-stroke-sm">${UI_ICONS.pets} 宠物牧场 · 3合1升星 & 喂胖进化</h2>
          <div class="modal-subtitle">
            出战槽位：${equippedCount}/${snapshot.maxEquipSlots} · 满星图鉴永久加成：+${totalGlobalMaxStarBonus}%
          </div>
        </div>
        <button type="button" class="modal-close-btn" data-close="1">${UI_ICONS.closeX}</button>
      </div>
      ${tabsHtml}
      <div class="modal-body">${bodyHtml}</div>
    `;

    this.bindEvents(containerEl);
  }

  private renderBagTab(snapshot: GameStateSnapshot, equippedCount: number): string {
    const hasPassC = snapshot.save.ownedPasses.includes('pass_c');
    const mergeGroups = this.findMergeableGroups(snapshot.save.pets);
    const maxMeltLabel = RARITY_COLORS[snapshot.save.settings.autoMeltMaxRarity].label;

    const mergeBarHtml =
      mergeGroups.length > 0
        ? `
        <div class="rbx-section-bar" style="background:#faf5ff;border-color:#9333ea;">
          <div style="font-size:12px;font-weight:900;color:#581c87;">
            发现 ${mergeGroups.length} 组可进行【3 合 1 升星】！(1x → 2.5x → 6x → 15x)
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;">
            ${mergeGroups
              .slice(0, 4)
              .map((g) => {
                const sp = getPetSpecies(g.speciesId);
                const mut = MUTATION_CONFIGS[g.mutation];
                return `
                  <button
                    type="button"
                    class="rbx-btn rbx-btn--sm rbx-btn--purple"
                    data-merge-species="${escapeHtml(g.speciesId)}"
                    data-merge-mut="${g.mutation}"
                    data-merge-star="${g.star}"
                  >
                    ${safeText(sp.displayName)} (${escapeHtml(mut.label)} ${g.star}★) ×${g.count} → 合成
                  </button>
                `;
              })
              .join('')}
          </div>
        </div>
      `
        : '';

    const sortedPets = [...snapshot.save.pets].sort((a, b) => {
      if (a.isEquipped !== b.isEquipped) return a.isEquipped ? -1 : 1;
      return getPetUnitCoinsPerSec(b) - getPetUnitCoinsPerSec(a);
    });

    const cardsHtml =
      sortedPets.length === 0
        ? `<div class="hero-showcase">还没有宠物！快去草坪推雪球粘住可爱动物，回基地圆盘炸开吧！</div>`
        : sortedPets
            .map((pet) => {
              const sp = getPetSpecies(pet.speciesId);
              const mut = MUTATION_CONFIGS[pet.mutation];
              const starCfg = STAR_CONFIGS[pet.star];
              const sizeCfg = SIZE_TIER_CONFIGS[pet.sizeTier];
              const rarity = RARITY_COLORS[sp.rarity];
              const unitIncome = getPetUnitCoinsPerSec(pet);
              const feedCost = getFeedCostCoins(pet);
              const canFeed = snapshot.save.coins >= feedCost;
              const isFullEquipped = equippedCount >= snapshot.maxEquipSlots && !pet.isEquipped;

              return `
                <div class="rbx-card ${pet.isEquipped ? 'is-equipped' : ''}">
                  <div class="pet-card-top">
                    <div class="pet-avatar" style="background:linear-gradient(180deg, ${escapeHtml(sp.colors.secondary)}, #ffffff)">
                      ${getPetPortraitHtml(sp.id)}
                    </div>
                    <div class="pet-meta">
                      <div class="pet-name" title="${safeText(sp.displayName)}">
                        ${safeText(sp.displayName)}
                      </div>
                      <div style="display:flex;flex-wrap:wrap;gap:3px;margin:2px 0;">
                        <span class="rbx-tag" style="background:${rarity.color};color:${rarity.ink};">${escapeHtml(rarity.label)}</span>
                        <span class="rbx-tag" style="background:${mut.badgeColor};color:#1e293b;">${escapeHtml(mut.label)}</span>
                      </div>
                      <div class="pet-stats">
                        +${formatCompactNumber(unitIncome)}/s · ${escapeHtml(starCfg.label)} · ${escapeHtml(sizeCfg.tier)}
                      </div>
                    </div>
                  </div>
                  <div style="font-size:11px;color:#475569;font-weight:700;">
                    体型进度：EXP ${pet.feedExp} (${escapeHtml(sizeCfg.label)} ${sizeCfg.coinsMultiplier}x)
                  </div>
                  <div class="pet-actions">
                    <button
                      type="button"
                      class="rbx-btn rbx-btn--sm ${pet.isEquipped ? 'rbx-btn--dark' : 'rbx-btn--green'}"
                      data-toggle-equip="${escapeHtml(pet.uid)}"
                      data-equipped="${pet.isEquipped ? '1' : '0'}"
                      ${isFullEquipped ? 'disabled title="出战位已满，可先卸下弱宠或转生扩位"' : ''}
                    >
                      ${pet.isEquipped ? '卸下' : '上阵'}
                    </button>
                    <button
                      type="button"
                      class="rbx-btn rbx-btn--sm ${canFeed ? 'rbx-btn--blue' : 'rbx-btn--dark'}"
                      data-feed-pet="${escapeHtml(pet.uid)}"
                      ${canFeed ? '' : 'disabled'}
                      title="花费金币喂胖宠物 (+${FEED_PET_CONFIG.expPerFeed} EXP)，S→L→XL→Mega→Titan"
                    >
                      ${UI_ICONS.feed} ${formatCompactNumber(feedCost)}
                    </button>
                    ${
                      !pet.isEquipped
                        ? `<button type="button" class="rbx-btn rbx-btn--sm rbx-btn--red" data-melt-pet="${escapeHtml(pet.uid)}" title="熔炼成主力宠物经验与金币">熔炼</button>`
                        : ''
                    }
                  </div>
                </div>
              `;
            })
            .join('');

    return `
      <div class="rbx-section-bar">
        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
          <button type="button" class="rbx-btn rbx-btn--sm rbx-btn--green" data-auto-equip="1">${UI_ICONS.bolt} 一键上最强</button>
          <button
            type="button"
            class="rbx-btn rbx-btn--sm ${hasPassC ? 'rbx-btn--purple' : 'rbx-btn--dark'}"
            data-batch-merge="1"
            title="${hasPassC ? '一键合并所有可 3 合 1 的宠物' : 'Pass C 专属功能，也可上方逐组点击合成'}"
          >
            一键批量 3合1 ${hasPassC ? '' : '(Pass C)'}
          </button>
          <button
            type="button"
            class="rbx-btn rbx-btn--sm ${snapshot.save.autoMeltEnabled ? 'rbx-btn--gold' : 'rbx-btn--dark'}"
            data-toggle-automelt="1"
            title="在设置弹窗可调整 Auto-Melt 稀有度过滤上限"
          >
            自动熔炼(≤${escapeHtml(maxMeltLabel)})：${snapshot.save.autoMeltEnabled ? '开启' : '关闭'}
          </button>
        </div>
      </div>
      ${mergeBarHtml}
      <div class="card-grid card-grid--pets">${cardsHtml}</div>
    `;
  }

  private renderCodexTab(snapshot: GameStateSnapshot, totalBonusPct: number): string {
    const filtered = PET_SPECIES_LIST.filter(
      (sp) => this.codexWorldFilter === 'all' || sp.worldId === this.codexWorldFilter
    );

    const cards = filtered
      .map((sp) => {
        const discovered = snapshot.save.discoveredSpeciesIds.includes(sp.id);
        const maxStar = snapshot.save.maxStarSpeciesIds.includes(sp.id);
        const rarity = RARITY_COLORS[sp.rarity];
        return `
          <div class="rbx-card ${discovered ? '' : 'is-locked'} ${maxStar ? 'is-equipped' : ''}">
            <div class="pet-card-top">
              <div class="pet-avatar" style="background:${discovered ? escapeHtml(sp.colors.secondary) : '#e2e8f0'}">
                ${discovered ? getPetPortraitHtml(sp.id) : '<span style="font-size:20px;font-weight:900;color:#64748b;">?</span>'}
              </div>
              <div class="pet-meta">
                <div class="pet-name">
                  ${discovered ? safeText(sp.displayName) : '??? (未发现)'}
                </div>
                <div style="display:flex;gap:4px;margin:2px 0;flex-wrap:wrap;">
                  <span class="rbx-tag" style="background:${rarity.color};color:${rarity.ink};">${escapeHtml(sp.worldId.toUpperCase())} · ${escapeHtml(rarity.label)}</span>
                  ${sp.isSpecial ? '<span class="rbx-tag" style="background:#fde68a;color:#92400e;">限定</span>' : ''}
                  ${maxStar ? '<span class="rbx-tag" style="background:#fde047;color:#92400e;">★★★ +5%</span>' : ''}
                </div>
                <div style="font-size:11px;color:#475569;font-weight:700;">
                  需球径 ≥ ${sp.minBallDiameter}m · 基础 ${formatCompactNumber(sp.baseCoinsPerSec)}/s
                </div>
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    return `
      <div class="rbx-section-bar">
        <div style="font-size:12px;font-weight:900;color:#92400e;">
          每集齐 1 种 ★★★ 满星宠物，永久 +5% 全世界金币！（当前已 +${totalBonusPct}%）
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          ${(['all', 'w1', 'w2', 'w3', 'w4'] as const)
            .map(
              (w) => `
              <button
                type="button"
                class="rbx-btn rbx-btn--sm ${this.codexWorldFilter === w ? 'rbx-btn--blue' : 'rbx-btn--dark'}"
                data-codex-filter="${w}"
              >
                ${w === 'all' ? `全部(${PET_SPECIES_LIST.length})` : w.toUpperCase()}
              </button>`
            )
            .join('')}
        </div>
      </div>
      <div class="card-grid card-grid--pets">${cards}</div>
    `;
  }

  private findMergeableGroups(pets: OwnedPet[]): MergeGroup[] {
    const map = new Map<string, MergeGroup>();
    for (const p of pets) {
      if (p.star >= 3) continue;
      const key = `${p.speciesId}|${p.mutation}|${p.star}`;
      const existing = map.get(key);
      if (existing) {
        existing.count++;
      } else {
        map.set(key, { speciesId: p.speciesId, mutation: p.mutation, star: p.star, count: 1 });
      }
    }
    return Array.from(map.values()).filter((g) => g.count >= 3);
  }

  private bindEvents(containerEl: HTMLElement): void {
    containerEl.querySelector('[data-close]')?.addEventListener('click', () => this.onCloseModal());

    containerEl.querySelectorAll<HTMLElement>('[data-tab]').forEach((tabEl) => {
      tabEl.addEventListener('click', () => {
        this.activeTab = tabEl.dataset.tab as PetsTab;
        this.lastSig = '';
        tabEl.dispatchEvent(new CustomEvent('rbx-rerender-modal', { bubbles: true }));
      });
    });

    containerEl.querySelectorAll<HTMLElement>('[data-codex-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.codexWorldFilter = btn.dataset.codexFilter as PlayableWorldId | 'all';
        this.lastSig = '';
        btn.dispatchEvent(new CustomEvent('rbx-rerender-modal', { bubbles: true }));
      });
    });

    containerEl.querySelector('[data-auto-equip]')?.addEventListener('click', () => {
      this.callbacks.onAutoEquipBest();
      this.onToast('已自动挑选最强神兽上阵展台！', 'success');
    });

    containerEl.querySelector('[data-batch-merge]')?.addEventListener('click', () => {
      const merged = this.callbacks.onBatchMergeAll();
      if (merged > 0) {
        this.onToast(`批量升星成功！完成了 ${merged} 次 3 合 1！`, 'success');
      } else {
        this.onToast('暂无可用批量合成（需拥有 Pass C 且凑满 3 只同款同星）', 'warn');
      }
    });

    containerEl.querySelector('[data-toggle-automelt]')?.addEventListener('click', () => {
      this.callbacks.onToggleAutoMelt();
    });

    containerEl.querySelectorAll<HTMLElement>('[data-merge-species]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const speciesId = btn.dataset.mergeSpecies!;
        const mutation = btn.dataset.mergeMut as MutationType;
        const star = Number(btn.dataset.mergeStar) as StarLevel;
        const ok = this.callbacks.onMergePetThreeToOne(speciesId, mutation, star);
        if (ok) {
          this.onToast('3 合 1 升星成功！战力大幅飙升！', 'success');
        }
      });
    });

    containerEl.querySelectorAll<HTMLElement>('[data-toggle-equip]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const uid = btn.dataset.toggleEquip!;
        const isEquipped = btn.dataset.equipped === '1';
        if (isEquipped) {
          this.callbacks.onUnequipPet(uid);
        } else {
          this.callbacks.onEquipPet(uid);
        }
      });
    });

    containerEl.querySelectorAll<HTMLElement>('[data-feed-pet]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const uid = btn.dataset.feedPet!;
        const ok = this.callbacks.onFeedPet(uid);
        if (ok) {
          this.onToast('喂胖成功！体型与产速提升！', 'success');
        } else {
          this.onToast('金币不足，快去推雪球赚金币吧！', 'warn');
        }
      });
    });

    containerEl.querySelectorAll<HTMLElement>('[data-melt-pet]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const uid = btn.dataset.meltPet!;
        const ok = this.callbacks.onMeltPet(uid);
        if (ok) {
          this.onToast('已熔炼为经验与金币！', 'info');
        }
      });
    });
  }
}
