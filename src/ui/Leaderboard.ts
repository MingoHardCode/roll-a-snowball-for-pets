import { TITLE_CONFIGS } from '../config/achievements';
import { getPetSpecies, MUTATION_CONFIGS } from '../config/pets';
import { PRESTIGE_TIERS_CONFIG } from '../config/shop';
import { getTreeHeightMeters } from '../config/upgrades';
import type {
  GameStateSnapshot,
  MutationType,
  PlayableWorldId,
  PrestigeTier,
  SizeTier,
  TitleId,
  UIActionCallbacks,
  WorldId,
} from '../shared/types';
import {
  escapeHtml,
  formatCompactNumber,
  getPetPortraitHtml,
  getWorldBadgeMeta,
  safeText,
  setTextIfChanged,
  UI_ICONS,
} from './uiUtils';

export type LeaderboardTab = 'coins' | 'tree' | 'cps' | 'gifter';

interface LeaderboardRow {
  id: string;
  name: string;
  color: string;
  coins: number;
  coinsPerSec: number;
  treeLevel: number;
  totalRobuxSpent: number;
  equippedTitle: TitleId;
  hasVipPass: boolean;
  prestigeTier: PrestigeTier;
  isTopGifter: boolean;
  isSelf: boolean;
  bestPetSpeciesId: string | null;
  bestPetMutation: MutationType;
  bestPetSizeTier: SizeTier;
  currentWorld: WorldId;
}

export class Leaderboard {
  public readonly el: HTMLElement;
  private cardEl: HTMLElement;
  private listEl: HTMLElement;
  private toggleBtnEl: HTMLElement;

  private activeTab: LeaderboardTab = 'coins';
  private lastCompactSig = '';
  private lastModalSig = '';
  private userToggled = false;
  private readonly handleResize: () => void;

  constructor(
    private readonly callbacks: UIActionCallbacks,
    private readonly onOpenLeaderboardModal: () => void,
    private readonly onCloseModal: () => void,
    private readonly onInspectNeighbor?: (neighborId: string) => void
  ) {
    this.el = document.createElement('div');
    this.el.className = 'hud-right-col';
    this.el.innerHTML = `
      <div class="leaderboard-card" data-el="lb-card">
        <div class="leaderboard-head">
          <span class="leaderboard-head-title" data-el="lb-expand-area" title="点击展开 4 页签全服多维排行榜">
            ${UI_ICONS.trophy}
            <span>6人榜</span>
          </span>
          <span class="leaderboard-head-actions">
            <button type="button" class="lb-mini-btn" data-el="lb-detail">详榜</button>
            <button type="button" class="lb-mini-btn" data-el="lb-toggle">收起</button>
          </span>
        </div>
        <div class="leaderboard-list" data-el="lb-list"></div>
      </div>
    `;

    this.cardEl = this.el.querySelector('[data-el="lb-card"]')!;
    this.listEl = this.el.querySelector('[data-el="lb-list"]')!;
    this.toggleBtnEl = this.el.querySelector('[data-el="lb-toggle"]')!;

    this.el.querySelector('[data-el="lb-expand-area"]')!.addEventListener('click', () => {
      this.onOpenLeaderboardModal();
    });
    this.el.querySelector('[data-el="lb-detail"]')!.addEventListener('click', () => {
      this.onOpenLeaderboardModal();
    });

    this.toggleBtnEl.addEventListener('click', () => {
      this.userToggled = true;
      const collapsed = this.cardEl.classList.toggle('is-collapsed');
      setTextIfChanged(this.toggleBtnEl, collapsed ? '展开' : '收起');
    });

    this.handleResize = () => {
      if (this.userToggled) return;
      const shouldCollapse = window.innerWidth <= 860 || window.innerHeight <= 480;
      this.cardEl.classList.toggle('is-collapsed', shouldCollapse);
      setTextIfChanged(this.toggleBtnEl, shouldCollapse ? '展开' : '收起');
    };
    this.handleResize();
    window.addEventListener('resize', this.handleResize);
  }

  public dispose(): void {
    window.removeEventListener('resize', this.handleResize);
  }

  public resetModalSignature(): void {
    this.lastModalSig = '';
  }

  private buildRows(snapshot: GameStateSnapshot): LeaderboardRow[] {
    const selfName = snapshot.playerName || snapshot.save.playerName || 'Snowballer';
    const isSelfTopGifter =
      snapshot.topGifterName === selfName ||
      snapshot.topGifterName === 'You' ||
      snapshot.topGifterName === '你' ||
      snapshot.topGifterName === 'Player';

    const hasSelfVip = snapshot.save.ownedPasses.includes('pass_c');

    return [
      {
        id: 'self',
        name: `${selfName} (你)`,
        color: '#0284c7',
        coins: snapshot.save.coins,
        coinsPerSec: snapshot.coinsPerSec,
        treeLevel: snapshot.save.treeLevel,
        totalRobuxSpent: snapshot.save.totalRobuxSpent,
        equippedTitle: snapshot.save.equippedTitle,
        hasVipPass: hasSelfVip,
        prestigeTier: snapshot.prestigeTier ?? 0,
        isTopGifter: isSelfTopGifter,
        isSelf: true,
        bestPetSpeciesId: snapshot.playerBestPet?.speciesId ?? null,
        bestPetMutation: snapshot.playerBestPet?.mutation ?? 'normal',
        bestPetSizeTier: snapshot.playerBestPet?.sizeTier ?? 'S',
        currentWorld: snapshot.save.currentWorld,
      },
      ...snapshot.neighbors.map((n) => ({
        id: n.id,
        name: n.displayName,
        color: n.avatarColor,
        coins: n.coins,
        coinsPerSec: n.coinsPerSec,
        treeLevel: n.treeLevel,
        totalRobuxSpent: n.totalRobuxSpent,
        equippedTitle: n.equippedTitle,
        hasVipPass: n.hasVipPass,
        prestigeTier: n.prestigeTier ?? 0,
        isTopGifter: n.isTopGifter,
        isSelf: false,
        bestPetSpeciesId: n.bestPetSpeciesId || null,
        bestPetMutation: n.bestPetMutation,
        bestPetSizeTier: n.bestPetSizeTier,
        currentWorld: n.currentWorld,
      })),
    ];
  }

  private sortRows(rows: LeaderboardRow[], tab: LeaderboardTab): LeaderboardRow[] {
    const copy = [...rows];
    copy.sort((a, b) => {
      if (tab === 'tree') return b.treeLevel - a.treeLevel || b.coins - a.coins;
      if (tab === 'cps') return b.coinsPerSec - a.coinsPerSec || b.coins - a.coins;
      if (tab === 'gifter') return b.totalRobuxSpent - a.totalRobuxSpent || b.coins - a.coins;
      return b.coins - a.coins;
    });
    return copy;
  }

  public updateCompact(snapshot: GameStateSnapshot): void {
    const sorted = this.sortRows(this.buildRows(snapshot), 'coins');
    const hitchHostId = snapshot.hitchhike?.active ? snapshot.hitchhike.hostNeighborId ?? '' : '';
    const sig = [
      snapshot.save.unlockedWorlds.join(','),
      hitchHostId,
      sorted
        .map(
          (r) =>
            `${r.id}:${r.name}:${r.currentWorld}:${Math.floor(r.coins)}:${r.treeLevel}:${r.prestigeTier}:${r.hasVipPass ? 1 : 0}:${r.isTopGifter ? 1 : 0}`
        )
        .join('|'),
    ].join('#');
    if (sig === this.lastCompactSig) return;
    this.lastCompactSig = sig;

    this.listEl.innerHTML = sorted
      .map((r, idx) => {
        const rank = idx + 1;
        const cls = r.isSelf ? 'lb-row is-self' : 'lb-row';
        const title = r.isSelf ? '这是你' : `点击围观 ${r.name} 的神兽展厅`;
        const crownSvg = r.isTopGifter
          ? '<svg width="11" height="11" viewBox="0 0 24 24" style="flex-shrink:0;" aria-hidden="true"><polygon points="2,18 4,7 9,12 12,5 15,12 20,7 22,18" fill="#fde047" stroke="#92400e" stroke-width="2" stroke-linejoin="round"/></svg>'
          : '';
        const isGoldenName = r.hasVipPass || r.prestigeTier >= 1;
        const worldMeta = getWorldBadgeMeta(r.currentWorld);
        const worldTagHtml = `<span class="lb-world-tag" style="background:${escapeHtml(worldMeta.bg)};border-color:${escapeHtml(worldMeta.border)};color:${escapeHtml(worldMeta.color)};">${escapeHtml(worldMeta.shortLabel)}</span>`;

        const isLockedIsland =
          worldMeta.isFloatingIsland &&
          !snapshot.save.unlockedWorlds.includes(r.currentWorld as PlayableWorldId);
        const isCurrentlyHitchhiking = hitchHostId === r.id;
        const actionLabel = isCurrentlyHitchhiking
          ? '同刷中'
          : isLockedIsland
            ? '蹭车'
            : '同刷';
        const hitchBtnHtml = r.isSelf
          ? ''
          : `<button type="button" class="lb-hitch-btn ${isLockedIsland ? 'is-hitchhike' : 'is-cofarm'} ${isCurrentlyHitchhiking ? 'is-active' : ''}" data-hitch-id="${escapeHtml(r.id)}" title="${escapeHtml(isLockedIsland ? `免费蹭车空降到 ${r.name} 所在的 ${worldMeta.shortLabel}` : `与 ${r.name} 在 ${worldMeta.shortLabel} 同刷`)}">${escapeHtml(actionLabel)}</button>`;

        return `
          <div class="${cls}" data-neighbor-id="${escapeHtml(r.id)}" title="${escapeHtml(title)}">
            <div class="lb-row-info">
              <div class="lb-row-top">
                <span class="lb-rank">${rank}</span>
                <span class="lb-name ${isGoldenName ? 'lb-name--vip' : ''}">
                  <span class="lb-dot" style="background:${escapeHtml(r.color)}"></span>
                  ${crownSvg}
                  <span class="lb-name-text">${escapeHtml(r.name)}</span>
                </span>
                <span class="lb-coins">${formatCompactNumber(r.coins)}</span>
              </div>
              <div class="lb-row-meta">
                <span class="lb-tree">Lv.${r.treeLevel}</span>
                ${worldTagHtml}
              </div>
            </div>
            ${hitchBtnHtml}
          </div>
        `;
      })
      .join('');

    this.listEl.querySelectorAll<HTMLElement>('[data-hitch-id]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const nid = btn.dataset.hitchId;
        if (nid) {
          this.callbacks.onHitchhikeNeighbor?.(nid);
        }
      });
    });

    this.listEl.querySelectorAll<HTMLElement>('.lb-row:not(.is-self)').forEach((el) => {
      el.addEventListener('click', (e) => {
        if ((e.target as HTMLElement | null)?.closest('[data-hitch-id]')) return;
        const nid = el.dataset.neighborId;
        if (!nid) return;
        if (this.onInspectNeighbor) {
          this.onInspectNeighbor(nid);
        } else if (this.callbacks.onInspectNeighbor) {
          this.callbacks.onInspectNeighbor(nid);
        } else {
          this.callbacks.onVisitNeighborBase(nid);
        }
      });
    });
  }

  public renderModal(containerEl: HTMLElement, snapshot: GameStateSnapshot, force = false): void {
    const rows = this.sortRows(this.buildRows(snapshot), this.activeTab);
    const hitchHostId = snapshot.hitchhike?.active ? snapshot.hitchhike.hostNeighborId ?? '' : '';
    const sig = [
      this.activeTab,
      snapshot.save.unlockedWorlds.join(','),
      hitchHostId,
      rows
        .map(
          (r) =>
            `${r.id}:${r.name}:${r.currentWorld}:${Math.floor(r.coins)}:${Math.floor(r.coinsPerSec)}:${r.treeLevel}:${r.totalRobuxSpent}:${r.prestigeTier}:${r.equippedTitle}:${r.hasVipPass ? 1 : 0}:${r.bestPetSpeciesId ?? ''}`
        )
        .join(','),
    ].join('|');

    if (!force && sig === this.lastModalSig) return;
    this.lastModalSig = sig;

    const tabs: { id: LeaderboardTab; label: string }[] = [
      { id: 'coins', label: '富豪榜 Coins' },
      { id: 'tree', label: '树高榜 Tree' },
      { id: 'cps', label: '秒产榜 CPS' },
      { id: 'gifter', label: '豪掷榜 Top Gifter' },
    ];

    const formatMetric = (r: LeaderboardRow): string => {
      switch (this.activeTab) {
        case 'tree':
          return `Lv.${r.treeLevel} (${getTreeHeightMeters(r.treeLevel)}m)`;
        case 'cps':
          return `+${formatCompactNumber(r.coinsPerSec)}/s`;
        case 'gifter':
          return `${r.totalRobuxSpent.toLocaleString('en-US')} R$`;
        default:
          return `${formatCompactNumber(r.coins)} Coins`;
      }
    };

    const top3Html = rows
      .slice(0, 3)
      .map((r, idx) => {
        const rank = idx + 1;
        const titleCfg = r.equippedTitle !== 'title_none' ? TITLE_CONFIGS[r.equippedTitle] : null;
        const tierCfg = PRESTIGE_TIERS_CONFIG[r.prestigeTier] ?? PRESTIGE_TIERS_CONFIG[0]!;
        const petSp = r.bestPetSpeciesId ? getPetSpecies(r.bestPetSpeciesId) : null;
        const mutCfg = MUTATION_CONFIGS[r.bestPetMutation];
        const medal = rank === 1 ? '#1 冠军' : rank === 2 ? '#2 亚军' : '#3 季军';

        return `
          <div class="lb-podium-card lb-podium-card--${rank}">
            <span class="rbx-tag" style="background:${rank === 1 ? '#fde047' : rank === 2 ? '#e2e8f0' : '#fed7aa'};color:#92400e;">
              ${medal}
            </span>
            <div style="font-size:15px;font-weight:900;color:#075985;" class="${r.hasVipPass || r.prestigeTier >= 1 ? 'lb-name--vip' : ''}">
              ${r.hasVipPass ? '[VIP] ' : ''}${escapeHtml(r.name)}
            </div>
            <div style="display:flex;gap:4px;flex-wrap:wrap;justify-content:center;">
              <span class="rbx-tag" style="background:${escapeHtml(tierCfg.accentColor)};color:#1e293b;">T${tierCfg.tier} ${safeText(tierCfg.name)}</span>
              ${
                titleCfg
                  ? `<span class="rbx-tag" style="background:${escapeHtml(titleCfg.bgColor)};color:${escapeHtml(titleCfg.color)};">${safeText(titleCfg.label)}</span>`
                  : ''
              }
            </div>
            <div style="font-size:16px;font-weight:900;color:#b45309;" class="rbx-num">
              ${escapeHtml(formatMetric(r))}
            </div>
            <div style="display:flex;align-items:center;gap:6px;font-size:11px;color:#475569;font-weight:800;">
              ${
                petSp
                  ? `<span style="width:26px;height:26px;display:inline-block;">${getPetPortraitHtml(petSp.id)}</span>
                     <span>${safeText(petSp.displayName)} (${escapeHtml(mutCfg.label)} · ${escapeHtml(r.bestPetSizeTier)})</span>`
                  : '<span>主力：暂无上阵神兽</span>'
              }
            </div>
          </div>
        `;
      })
      .join('');

    const tableHtml = rows
      .map((r, idx) => {
        const rank = idx + 1;
        const titleCfg = r.equippedTitle !== 'title_none' ? TITLE_CONFIGS[r.equippedTitle] : null;
        const tierCfg = PRESTIGE_TIERS_CONFIG[r.prestigeTier] ?? PRESTIGE_TIERS_CONFIG[0]!;
        const worldMeta = getWorldBadgeMeta(r.currentWorld);
        const isLockedIsland =
          worldMeta.isFloatingIsland &&
          !snapshot.save.unlockedWorlds.includes(r.currentWorld as PlayableWorldId);
        const isCurrentlyHitchhiking = hitchHostId === r.id;
        const hitchLabel = isCurrentlyHitchhiking
          ? '同刷中'
          : isLockedIsland
            ? '蹭车'
            : '同刷';
        return `
          <div class="lb-table-row ${r.isSelf ? 'is-self' : ''}">
            <span class="lb-rank">#${rank}</span>
            <span style="display:flex;align-items:center;gap:6px;min-width:0;flex-wrap:wrap;">
              <span class="lb-dot" style="background:${escapeHtml(r.color)}"></span>
              <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" class="${r.hasVipPass || r.prestigeTier >= 1 ? 'lb-name--vip' : ''}">
                ${r.hasVipPass ? '[VIP] ' : ''}${escapeHtml(r.name)}
              </span>
              <span class="lb-world-tag" style="background:${escapeHtml(worldMeta.bg)};border-color:${escapeHtml(worldMeta.border)};color:${escapeHtml(worldMeta.color)};">${escapeHtml(worldMeta.shortLabel)}</span>
              <span class="lb-title-chip" style="background:${escapeHtml(tierCfg.accentColor)};color:#1e293b;">T${tierCfg.tier}</span>
              ${
                titleCfg
                  ? `<span class="lb-title-chip" style="background:${escapeHtml(titleCfg.bgColor)};color:${escapeHtml(titleCfg.color)};">${safeText(titleCfg.label)}</span>`
                  : ''
              }
            </span>
            <span class="rbx-num" style="color:#b45309;">${escapeHtml(formatMetric(r))}</span>
            <span class="rbx-num" style="color:#166534;">Lv.${r.treeLevel}</span>
            <span style="display:flex;gap:4px;justify-content:flex-end;flex-wrap:wrap;">
              ${
                r.isSelf
                  ? '<span style="font-size:11px;color:#0284c7;white-space:nowrap;">本人</span>'
                  : `<button type="button" class="rbx-btn rbx-btn--sm ${isLockedIsland ? 'rbx-btn--green' : 'rbx-btn--gold'} lb-visit-btn" data-hitch-id="${escapeHtml(r.id)}">${escapeHtml(hitchLabel)}</button>
                     <button type="button" class="rbx-btn rbx-btn--sm rbx-btn--purple lb-visit-btn" data-inspect-id="${escapeHtml(r.id)}">看神兽</button>
                     <button type="button" class="rbx-btn rbx-btn--sm rbx-btn--blue lb-visit-btn" data-visit-id="${escapeHtml(r.id)}">去基地</button>`
              }
            </span>
          </div>
        `;
      })
      .join('');

    containerEl.innerHTML = `
      <div class="modal-header modal-header--gold">
        <div>
          <h2 class="modal-title rbx-stroke-sm">${UI_ICONS.trophy} 6人同房实时多维排行榜</h2>
          <div class="modal-subtitle">广场 Top-3 3D 荣耀领奖台同步展示前三名雕像、荣耀阶梯与最强巨兽</div>
        </div>
        <button type="button" class="modal-close-btn" data-close="1">${UI_ICONS.closeX}</button>
      </div>
      <div class="modal-tabs">
        ${tabs
          .map(
            (t) =>
              `<button type="button" class="modal-tab ${this.activeTab === t.id ? 'is-active' : ''}" data-lb-tab="${t.id}">${escapeHtml(t.label)}</button>`
          )
          .join('')}
      </div>
      <div class="modal-body">
        <div class="lb-modal-podium">${top3Html}</div>
        <div style="display:flex;flex-direction:column;gap:6px;">${tableHtml}</div>
      </div>
    `;

    containerEl.querySelector('[data-close]')?.addEventListener('click', () => this.onCloseModal());
    containerEl.querySelectorAll<HTMLElement>('[data-lb-tab]').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => {
        const next = tabBtn.dataset.lbTab as LeaderboardTab;
        if (next && next !== this.activeTab) {
          this.activeTab = next;
          this.lastModalSig = '';
          tabBtn.dispatchEvent(new CustomEvent('rbx-rerender-modal', { bubbles: true }));
        }
      });
    });

    containerEl.querySelectorAll<HTMLElement>('[data-inspect-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nid = btn.dataset.inspectId;
        if (!nid) return;
        if (this.onInspectNeighbor) {
          this.onInspectNeighbor(nid);
        } else {
          this.callbacks.onInspectNeighbor?.(nid);
        }
      });
    });

    containerEl.querySelectorAll<HTMLElement>('[data-hitch-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nid = btn.dataset.hitchId;
        if (nid) {
          this.callbacks.onHitchhikeNeighbor?.(nid);
          this.onCloseModal();
        }
      });
    });

    containerEl.querySelectorAll<HTMLElement>('[data-visit-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nid = btn.dataset.visitId;
        if (nid) {
          this.callbacks.onVisitNeighborBase(nid);
          this.onCloseModal();
        }
      });
    });
  }
}
