import { TITLE_CONFIGS } from '../config/achievements';
import { EASTER_EGG_CONFIGS } from '../config/easterEggs';
import { getPetSpecies } from '../config/pets';
import { getWorldConfig } from '../config/worlds';
import type { GameStateSnapshot, PlayableWorldId, TitleId, UIActionCallbacks } from '../shared/types';
import { escapeHtml, formatCompactNumber, formatCountdown, getPetPortraitHtml, safeText, UI_ICONS } from './uiUtils';

type QuestsTab = 'quests' | 'achievements' | 'easter_eggs';

export class QuestsModal {
  private activeTab: QuestsTab = 'quests';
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
    const qSig = snapshot.quests
      .map((q) => `${q.config.id}:${Math.floor(q.currentValue)}:${q.completed ? 1 : 0}:${q.claimed ? 1 : 0}`)
      .join(',');
    const aSig = snapshot.achievements
      .map((a) => `${a.config.id}:${Math.floor(a.currentValue)}:${a.unlocked ? 1 : 0}`)
      .join(',');
    const discoveredEggs = snapshot.easterEggs?.discoveredIds ?? [];
    const bigHeadSec = Math.ceil(snapshot.easterEggs?.bigHeadRemainingSec ?? 0);

    const sig = [
      this.activeTab,
      snapshot.save.equippedTitle,
      snapshot.save.unlockedTitleIds.join(','),
      snapshot.claimableQuestCount,
      discoveredEggs.join(','),
      bigHeadSec,
      snapshot.save.unlockedWorlds.join(','),
      qSig,
      aSig,
    ].join('|');

    if (!force && sig === this.lastSig) return;
    this.lastSig = sig;

    const totalEggs = snapshot.easterEggs?.totalCount ?? EASTER_EGG_CONFIGS.length;

    const tabsHtml = `
      <div class="modal-tabs">
        <button type="button" class="modal-tab ${this.activeTab === 'quests' ? 'is-active' : ''}" data-q-tab="quests">
          ${UI_ICONS.quest} 成长任务 (${snapshot.claimableQuestCount > 0 ? `${snapshot.claimableQuestCount} 可领` : '进行中'})
        </button>
        <button type="button" class="modal-tab ${this.activeTab === 'achievements' ? 'is-active' : ''}" data-q-tab="achievements">
          ${UI_ICONS.trophy} 成就 & 炫耀称号 (+${snapshot.achievementGlobalBonusPct}%)
        </button>
        <button type="button" class="modal-tab ${this.activeTab === 'easter_eggs' ? 'is-active' : ''}" data-q-tab="easter_eggs">
          ${UI_ICONS.egg} 搞笑彩蛋 (${discoveredEggs.length}/${totalEggs})
        </button>
      </div>
    `;

    let bodyHtml = '';
    if (this.activeTab === 'quests') {
      bodyHtml = this.renderQuestsTab(snapshot);
    } else if (this.activeTab === 'achievements') {
      bodyHtml = this.renderAchievementsTab(snapshot);
    } else {
      bodyHtml = this.renderEasterEggsTab(snapshot);
    }

    containerEl.innerHTML = `
      <div class="modal-header modal-header--orange">
        <div>
          <h2 class="modal-title rbx-stroke-sm">${UI_ICONS.quest} 成长任务 · 称号与搞笑彩蛋</h2>
          <div class="modal-subtitle">完成目标、解锁炫耀称号，并集齐 8 大整活彩蛋抱走墨镜鸭皇</div>
        </div>
        <button type="button" class="modal-close-btn" data-close="1">${UI_ICONS.closeX}</button>
      </div>
      ${tabsHtml}
      <div class="modal-body">${bodyHtml}</div>
    `;

    this.bindEvents(containerEl);
  }

  private renderQuestsTab(snapshot: GameStateSnapshot): string {
    const catLabels: Record<'starter' | 'growth' | 'mastery', { label: string; color: string; ink: string }> = {
      starter: { label: '新手破冰', color: '#bae6fd', ink: '#075985' },
      growth: { label: '中期发育', color: '#bbf7d0', ink: '#166534' },
      mastery: { label: '大师挑战', color: '#fde68a', ink: '#92400e' },
    };

    const cardsHtml = snapshot.quests
      .map((q) => {
        const cfg = q.config;
        const cat = catLabels[cfg.category];
        const pct = Math.min(100, (q.currentValue / Math.max(1, cfg.targetValue)) * 100);
        const rewardChips: string[] = [];
        if (cfg.reward.coins) rewardChips.push(`${UI_ICONS.coinSm} +${formatCompactNumber(cfg.reward.coins)}`);
        if (cfg.reward.robuxTickets) rewardChips.push(`+${cfg.reward.robuxTickets} R$`);
        if (cfg.reward.feastExp) rewardChips.push(`+${cfg.reward.feastExp} 喂胖EXP`);
        if (cfg.reward.titleId) {
          const tCfg = TITLE_CONFIGS[cfg.reward.titleId];
          rewardChips.push(`称号 [${safeText(tCfg.label)}]`);
        }

        let btnHtml = `<button type="button" class="rbx-btn rbx-btn--sm rbx-btn--dark" disabled>进行中</button>`;
        if (q.claimed) {
          btnHtml = `<button type="button" class="rbx-btn rbx-btn--sm rbx-btn--dark" disabled>${UI_ICONS.check} 已领取</button>`;
        } else if (q.completed) {
          btnHtml = `<button type="button" class="rbx-btn rbx-btn--sm rbx-btn--green" data-claim-quest="${escapeHtml(cfg.id)}">立即领奖!</button>`;
        }

        return `
          <div class="rbx-card ${q.completed && !q.claimed ? 'is-equipped' : ''}">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">
              <span class="rbx-tag" style="background:${cat.color};color:${cat.ink};">#${cfg.order} ${cat.label}</span>
              <span style="font-size:11px;font-weight:900;color:#92400e;display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap;">
                ${rewardChips.join(' · ')}
              </span>
            </div>
            <div style="font-size:14px;font-weight:900;color:#075985;">${safeText(cfg.title)}</div>
            <div style="font-size:12px;color:#475569;">${safeText(cfg.description)}</div>
            <div class="rbx-progress-track">
              <div class="rbx-progress-fill" style="width:${pct.toFixed(1)}%;"></div>
              <span class="rbx-progress-text">${formatCompactNumber(Math.min(q.currentValue, cfg.targetValue))} / ${formatCompactNumber(cfg.targetValue)}</span>
            </div>
            <div style="display:flex;justify-content:flex-end;">${btnHtml}</div>
          </div>
        `;
      })
      .join('');

    return `
      <div class="rbx-section-bar">
        <span style="font-size:12px;font-weight:900;color:#92400e;">
          可领取奖励：${snapshot.claimableQuestCount} 项
        </span>
        <button
          type="button"
          class="rbx-btn rbx-btn--sm ${snapshot.claimableQuestCount > 0 ? 'rbx-btn--gold' : 'rbx-btn--dark'}"
          data-claim-all-quests="1"
          ${snapshot.claimableQuestCount > 0 ? '' : 'disabled'}
        >
          一键领取全部奖励 (${snapshot.claimableQuestCount})
        </button>
      </div>
      <div class="card-grid">${cardsHtml}</div>
    `;
  }

  private renderAchievementsTab(snapshot: GameStateSnapshot): string {
    const equippedCfg = TITLE_CONFIGS[snapshot.save.equippedTitle];
    const titleEntries = Object.values(TITLE_CONFIGS);

    const titleChipsHtml = titleEntries
      .map((t) => {
        const unlocked = t.id === 'title_none' || snapshot.save.unlockedTitleIds.includes(t.id);
        const equipped = snapshot.save.equippedTitle === t.id;
        return `
          <button
            type="button"
            class="rbx-btn rbx-btn--sm ${equipped ? 'rbx-btn--green' : unlocked ? 'rbx-btn--blue' : 'rbx-btn--dark'}"
            data-equip-title="${escapeHtml(t.id)}"
            ${unlocked ? '' : 'disabled'}
            title="${safeText(t.description)}"
          >
            ${safeText(t.label)}${equipped ? ' (佩戴中)' : unlocked ? '' : ' [未解锁]'}
          </button>
        `;
      })
      .join('');

    const achCardsHtml = snapshot.achievements
      .map((a) => {
        const cfg = a.config;
        const pct = Math.min(100, (a.currentValue / Math.max(1, cfg.targetValue)) * 100);
        const rewardTitle = TITLE_CONFIGS[cfg.rewardTitleId];
        return `
          <div class="rbx-card ${a.unlocked ? 'is-equipped' : ''}">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
              <span class="rbx-tag" style="background:${a.unlocked ? '#bbf7d0' : '#e2e8f0'};color:${a.unlocked ? '#166534' : '#334155'};">
                ${a.unlocked ? '已达成' : '未达成'}
              </span>
              <span class="rbx-tag" style="background:#fde68a;color:#92400e;">${safeText(cfg.badgeText)}</span>
            </div>
            <div style="font-size:14px;font-weight:900;color:#075985;">${safeText(cfg.name)}</div>
            <div style="font-size:12px;color:#475569;">${safeText(cfg.description)}</div>
            <div style="font-size:11px;color:#581c87;font-weight:800;">解锁称号：${safeText(rewardTitle.label)}</div>
            <div class="rbx-progress-track">
              <div class="rbx-progress-fill" style="width:${pct.toFixed(1)}%;"></div>
              <span class="rbx-progress-text">${formatCompactNumber(Math.min(a.currentValue, cfg.targetValue))} / ${formatCompactNumber(cfg.targetValue)}</span>
            </div>
          </div>
        `;
      })
      .join('');

    return `
      <div class="rbx-section-bar" style="flex-direction:column;align-items:stretch;">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;">
          <span style="font-size:13px;font-weight:900;color:#075985;">
            当前佩戴称号：<span class="rbx-tag" style="background:${escapeHtml(equippedCfg.bgColor)};color:${escapeHtml(equippedCfg.color)};">${safeText(equippedCfg.label)}</span>
          </span>
          <span style="font-size:12px;color:#166534;font-weight:900;">成就累计全局金币：+${snapshot.achievementGlobalBonusPct}%</span>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;">${titleChipsHtml}</div>
      </div>
      <div class="card-grid">${achCardsHtml}</div>
    `;
  }

  private renderEasterEggsTab(snapshot: GameStateSnapshot): string {
    const discoveredIds = snapshot.easterEggs?.discoveredIds ?? [];
    const totalCount = snapshot.easterEggs?.totalCount ?? EASTER_EGG_CONFIGS.length;
    const bigHeadSec = snapshot.easterEggs?.bigHeadRemainingSec ?? 0;
    const duckSpecies = getPetSpecies('secret_sunglasses_duck');
    const allFound = discoveredIds.length >= totalCount;

    const cardsHtml = EASTER_EGG_CONFIGS.map((egg) => {
      const found = discoveredIds.includes(egg.id);
      const worldCfg = getWorldConfig(egg.worldId);
      const worldUnlocked = snapshot.save.unlockedWorlds.includes(egg.worldId);

      return `
        <div class="rbx-card ${found ? 'is-equipped' : ''}">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">
            <span class="rbx-tag" style="background:${escapeHtml(egg.accentColor)};color:#1e293b;">
              #${egg.order} ${escapeHtml(egg.worldId.toUpperCase())} · ${safeText(worldCfg.name)}
            </span>
            <span class="rbx-tag" style="background:${found ? '#bbf7d0' : '#e2e8f0'};color:${found ? '#166534' : '#334155'};">
              ${found ? '已触发' : '未发现'}
            </span>
          </div>
          <div style="font-size:14px;font-weight:900;color:#075985;">${safeText(egg.title)}</div>
          <div style="font-size:12px;color:#475569;line-height:1.35;">
            线索：${safeText(egg.hint)}（坐标 x=${egg.position.x}, z=${egg.position.z}）
          </div>
          ${
            found
              ? `<div style="font-size:11px;font-weight:800;color:#92400e;">整活台词：${safeText(egg.punchline)}</div>`
              : ''
          }
          <div style="font-size:11px;font-weight:900;color:#166534;">奖励：${safeText(egg.rewardSummary)}</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:auto;">
            <button
              type="button"
              class="rbx-btn rbx-btn--sm ${worldUnlocked ? 'rbx-btn--blue' : 'rbx-btn--dark'}"
              data-goto-egg-world="${egg.worldId}"
              ${worldUnlocked ? '' : 'disabled'}
            >
              ${worldUnlocked ? `传送 ${egg.worldId.toUpperCase()} 寻宝` : `需先解锁 ${egg.worldId.toUpperCase()}`}
            </button>
          </div>
        </div>
      `;
    }).join('');

    return `
      <div class="rbx-section-bar" style="background:#fffbeb;border-color:#d97706;">
        <div style="display:flex;align-items:center;gap:10px;">
          <div class="pet-avatar" style="background:#fef9c3;border-color:#d97706;">
            ${getPetPortraitHtml(duckSpecies.id)}
          </div>
          <div>
            <div style="font-size:14px;font-weight:900;color:#92400e;display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              ${UI_ICONS.sparkleStar}
              <span>8/8 全彩蛋终极大奖：【${safeText(duckSpecies.displayName)}】 + 称号【整活大师】(+15% 全局金币)</span>
            </div>
            <div style="font-size:11px;color:#475569;margin-top:2px;">
              已发现 <b>${discoveredIds.length} / ${totalCount}</b> 个整活彩蛋${
                bigHeadSec > 0 ? ` · 当前大头整活模式剩余 ${formatCountdown(bigHeadSec)}` : ''
              }${allFound ? ' · 已集齐全部彩蛋!' : ' · 撞入或直接点击 3D 场景中的搞怪道具即可触发!'}
            </div>
          </div>
        </div>
      </div>
      <div class="card-grid card-grid--two-col">${cardsHtml}</div>
    `;
  }

  private bindEvents(containerEl: HTMLElement): void {
    containerEl.querySelector('[data-close]')?.addEventListener('click', () => this.onCloseModal());

    containerEl.querySelectorAll<HTMLElement>('[data-q-tab]').forEach((tabEl) => {
      tabEl.addEventListener('click', () => {
        const next = tabEl.dataset.qTab as QuestsTab;
        if (next && next !== this.activeTab) {
          this.activeTab = next;
          this.lastSig = '';
          tabEl.dispatchEvent(new CustomEvent('rbx-rerender-modal', { bubbles: true }));
        }
      });
    });

    containerEl.querySelectorAll<HTMLElement>('[data-claim-quest]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const qid = btn.dataset.claimQuest;
        if (qid && this.callbacks.onClaimQuest(qid)) {
          this.onToast('任务奖励已入账！', 'success');
        }
      });
    });

    containerEl.querySelector('[data-claim-all-quests]')?.addEventListener('click', () => {
      const count = this.callbacks.onClaimAllQuests();
      if (count > 0) {
        this.onToast(`一键领取了 ${count} 项任务奖励！`, 'success');
      }
    });

    containerEl.querySelectorAll<HTMLElement>('[data-equip-title]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tid = btn.dataset.equipTitle as TitleId;
        if (tid) {
          this.callbacks.onEquipTitle(tid);
          this.onToast('炫耀称号已更换！全房排行榜与领奖台实时可见！', 'success');
        }
      });
    });

    containerEl.querySelectorAll<HTMLElement>('[data-goto-egg-world]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const wid = btn.dataset.gotoEggWorld as PlayableWorldId;
        if (wid) {
          this.callbacks.onSwitchWorld(wid);
          this.onCloseModal();
          this.onToast(`已传送至 ${wid.toUpperCase()}！快去找搞笑彩蛋互动吧！`, 'info');
        }
      });
    });
  }
}
