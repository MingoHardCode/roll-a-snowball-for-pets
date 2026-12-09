import {
  getRebirthMultiplier,
  getSprintCooldownSec,
  getTreeCoinsMultiplier,
  getTreeHeightMeters,
  getTreeUpgradeCost,
  getUpgradeCost,
  getUpgradeValue,
  SNOWBALL_ONLY_UPGRADE_IDS,
  SNOWBALL_UPGRADES,
  STAMINA_UPGRADE_IDS,
  TREE_UPGRADE_CONFIG,
} from '../config/upgrades';
import type {
  GameStateSnapshot,
  UIActionCallbacks,
  UpgradeId,
  UpgradeTabId,
} from '../shared/types';
import { formatCompactNumber, safeText, UI_ICONS } from './uiUtils';

export class UpgradeModal {
  private activeTab: UpgradeTabId = 'snowball';
  private lastSig = '';

  constructor(
    private readonly callbacks: UIActionCallbacks,
    private readonly onToast: (msg: string, tone?: 'info' | 'success' | 'warn' | 'error') => void,
    private readonly onCloseModal: () => void
  ) {}

  public setTab(tab: UpgradeTabId): void {
    if (this.activeTab !== tab) {
      this.activeTab = tab;
      this.lastSig = '';
    }
  }

  public resetSignature(): void {
    this.lastSig = '';
  }

  public render(containerEl: HTMLElement, snapshot: GameStateSnapshot, force = false): void {
    const up = snapshot.save.upgrades;
    const sig = [
      this.activeTab,
      Math.floor(snapshot.save.coins),
      up.initialRadiusLevel,
      up.rollGrowthLevel,
      up.moveSpeedLevel,
      up.staminaBootsLevel ?? 1,
      snapshot.save.treeLevel,
      snapshot.save.rebirthCount,
      snapshot.save.firstPopCompleted ? 1 : 0,
      snapshot.save.unlockedWorlds.length,
    ].join('|');

    if (!force && sig === this.lastSig) return;
    this.lastSig = sig;

    const curTreeH = getTreeHeightMeters(snapshot.save.treeLevel);
    const roadmapHtml = this.renderRoadmap(snapshot);

    const tabsHtml = `
      <div class="modal-tabs">
        <button type="button" class="modal-tab ${this.activeTab === 'snowball' ? 'is-active' : ''}" data-u-tab="snowball">
          ${UI_ICONS.snowball} 雪球工坊 (左前台)
        </button>
        <button type="button" class="modal-tab ${this.activeTab === 'stamina' ? 'is-active' : ''}" data-u-tab="stamina">
          ${UI_ICONS.bolt} 人物体力 (右前台)
        </button>
        <button type="button" class="modal-tab ${this.activeTab === 'tree' ? 'is-active' : ''}" data-u-tab="tree">
          ${UI_ICONS.upgrade} 圣诞树 & 无损转生 (后方)
        </button>
      </div>
    `;

    const bodyHtml =
      this.activeTab === 'snowball'
        ? this.renderUpgradeCardsTab(snapshot, SNOWBALL_ONLY_UPGRADE_IDS)
        : this.activeTab === 'stamina'
          ? this.renderUpgradeCardsTab(snapshot, STAMINA_UPGRADE_IDS)
          : this.renderTreeTab(snapshot);

    containerEl.innerHTML = `
      <div class="modal-header modal-header--green">
        <div>
          <h2 class="modal-title rbx-stroke-sm">${UI_ICONS.upgrade} 雪球工坊 · 圣诞树增高 & 无损转生</h2>
          <div class="modal-subtitle">当前金币：${UI_ICONS.coinSm} ${formatCompactNumber(snapshot.save.coins)} · 圣诞树高度 ${curTreeH}m</div>
        </div>
        <button type="button" class="modal-close-btn" data-close="1">${UI_ICONS.closeX}</button>
      </div>
      ${tabsHtml}
      <div class="modal-body">
        ${roadmapHtml}
        ${bodyHtml}
      </div>
    `;

    this.bindEvents(containerEl);
  }

  private renderRoadmap(snapshot: GameStateSnapshot): string {
    const step1Done = snapshot.save.firstPopCompleted;
    const totalSnowLv =
      snapshot.save.upgrades.initialRadiusLevel +
      snapshot.save.upgrades.rollGrowthLevel +
      snapshot.save.upgrades.moveSpeedLevel +
      (snapshot.save.upgrades.staminaBootsLevel ?? 1);
    const step2Done = totalSnowLv >= 6;
    const step3Done = snapshot.save.rebirthCount >= 1 || snapshot.save.treeLevel >= 25;
    const step4Done = snapshot.save.unlockedWorlds.length >= 2;

    const steps = [
      {
        num: '1',
        title: '滚粘回盘炸金',
        desc: '粘宠触发 Sticky Fever',
        done: step1Done,
        current: !step1Done,
      },
      {
        num: '2',
        title: '雪球3维强化',
        desc: '滚更快、更早粘大宠',
        done: step2Done,
        current: step1Done && !step2Done,
      },
      {
        num: '3',
        title: '圣诞树Lv.25转生',
        desc: '永久+100%金币 & +1槽',
        done: step3Done,
        current: step2Done && !step3Done,
      },
      {
        num: '4',
        title: '闯进下世界(7折)',
        desc: '6x→48x→300x 产值暴涨',
        done: step4Done,
        current: step3Done && !step4Done,
      },
    ];

    return `
      <div class="roadmap-bar">
        ${steps
          .map(
            (s) => `
            <div class="roadmap-step ${s.done ? 'is-done' : s.current ? 'is-current' : ''}">
              <div style="font-weight:900;">${s.done ? '[完成] ' : ''}步骤 ${s.num} · ${safeText(s.title)}</div>
              <div style="font-size:10px;opacity:0.9;">${safeText(s.desc)}</div>
            </div>`
          )
          .join('')}
      </div>
    `;
  }

  private renderUpgradeCardsTab(snapshot: GameStateSnapshot, upgradeIds: UpgradeId[]): string {
    const up = snapshot.save.upgrades;
    const levelLookup: Record<UpgradeId, number> = {
      initial_radius: up.initialRadiusLevel,
      roll_growth: up.rollGrowthLevel,
      move_speed: up.moveSpeedLevel,
      stamina_boots: up.staminaBootsLevel ?? 1,
    };

    const getVal = (id: UpgradeId, level: number): number =>
      id === 'stamina_boots' ? getSprintCooldownSec(level) : getUpgradeValue(id, level);

    const cards = upgradeIds
      .map((uid) => {
        const cfg = SNOWBALL_UPGRADES[uid];
        const lv = levelLookup[uid];
        const isMax = lv >= cfg.maxLevel;
        const cost = getUpgradeCost(uid, lv);
        const curVal = getVal(uid, lv);
        const nextVal = isMax ? curVal : getVal(uid, lv + 1);
        const canAfford = !isMax && snapshot.save.coins >= cost;

        return `
          <div class="rbx-card ${canAfford ? 'is-equipped' : ''}">
            <div style="display:flex;align-items:center;justify-content:space-between;">
              <span class="rbx-tag" style="background:#bae6fd;color:#075985;">Lv.${lv}/${cfg.maxLevel}</span>
              <span style="font-size:12px;font-weight:900;color:#166534;" class="rbx-num">
                ${curVal}${safeText(cfg.unitLabel)}${isMax ? ' (MAX)' : ` → ${nextVal}${safeText(cfg.unitLabel)}`}
              </span>
            </div>
            <div style="font-size:15px;font-weight:900;color:#075985;">${safeText(cfg.name)}</div>
            <div style="font-size:12px;color:#475569;line-height:1.35;">${safeText(cfg.description)}</div>
            <button
              type="button"
              class="rbx-btn ${isMax ? 'rbx-btn--dark' : canAfford ? 'rbx-btn--blue' : 'rbx-btn--red'}"
              data-buy-upgrade="${cfg.id}"
              ${isMax || !canAfford ? 'disabled' : ''}
            >
              ${isMax ? '已满级' : `${UI_ICONS.coinSm} ${formatCompactNumber(cost)} 升级`}
            </button>
          </div>
        `;
      })
      .join('');

    return `<div class="card-grid card-grid--two-col">${cards}</div>`;
  }

  private renderTreeTab(snapshot: GameStateSnapshot): string {
    const treeLv = snapshot.save.treeLevel;
    const treeIsMax = treeLv >= TREE_UPGRADE_CONFIG.maxLevel;
    const treeCost = getTreeUpgradeCost(treeLv);
    const canUpgradeTree = !treeIsMax && snapshot.save.coins >= treeCost;
    const curTreeH = getTreeHeightMeters(treeLv);
    const curTreeMult = getTreeCoinsMultiplier(treeLv);

    const rebirths = snapshot.save.rebirthCount;
    const canRebirth = treeLv >= TREE_UPGRADE_CONFIG.rebirthRequiredTreeLevel;
    const curRebirthMult = getRebirthMultiplier(rebirths);

    return `
      <div class="card-grid card-grid--two-col">
        <div class="rbx-card ${canUpgradeTree ? 'is-equipped' : ''}" style="border-color:#16a34a;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="rbx-tag" style="background:#bbf7d0;color:#166534;">基地圣诞树 Lv.${treeLv}/${TREE_UPGRADE_CONFIG.maxLevel}</span>
            <span style="font-size:12px;font-weight:900;color:#92400e;">高度：${curTreeH}m</span>
          </div>
          <div style="font-size:15px;font-weight:900;color:#166534;">圣诞树长高与全局产金加成</div>
          <div style="font-size:12px;color:#475569;line-height:1.4;">
            当前加成：<b>${curTreeMult.toFixed(1)}x 全局金币</b>（每升 1 级 +10% 金币且树身拔节长高 0.45m，全房 6 人肉眼可见）
          </div>
          <button
            type="button"
            class="rbx-btn ${treeIsMax ? 'rbx-btn--dark' : canUpgradeTree ? 'rbx-btn--green' : 'rbx-btn--red'}"
            data-upgrade-tree="1"
            ${treeIsMax || !canUpgradeTree ? 'disabled' : ''}
          >
            ${treeIsMax ? '圣诞树已达巅峰' : `升至 Lv.${treeLv + 1} · ${UI_ICONS.coinSm} ${formatCompactNumber(treeCost)}`}
          </button>
        </div>

        <div class="rbx-card is-highlight" style="border-color:#9333ea;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="rbx-tag" style="background:#e9d5ff;color:#581c87;">无损转生 ×${rebirths}</span>
            <span style="font-size:12px;font-weight:900;color:#581c87;">当前倍率：${curRebirthMult.toFixed(1)}x</span>
          </div>
          <div style="font-size:15px;font-weight:900;color:#581c87;">神圣无损转生（零痛感暴涨）</div>
          <div style="font-size:12px;color:#475569;line-height:1.45;">
            需圣诞树达 <b>Lv.${TREE_UPGRADE_CONFIG.rebirthRequiredTreeLevel}</b>（1/3/5 转免费解锁银星转生光环与 1.4x 银座）。<br/>
            • <b>100% 保留</b> 所有宠物、图鉴、已解锁世界与雪球升级！<br/>
            • 永久获得 <b>+100% 全局金币</b> & <b>+1 出战槽位</b>！
          </div>
          <button
            type="button"
            class="rbx-btn ${canRebirth ? 'rbx-btn--gold' : 'rbx-btn--dark'}"
            data-rebirth-tree="1"
            ${canRebirth ? '' : 'disabled'}
          >
            ${canRebirth ? '立即无损转生 (+100% & +1槽位)' : `需圣诞树 Lv.${TREE_UPGRADE_CONFIG.rebirthRequiredTreeLevel} (当前 Lv.${treeLv})`}
          </button>
        </div>
      </div>
    `;
  }

  private bindEvents(containerEl: HTMLElement): void {
    containerEl.querySelector('[data-close]')?.addEventListener('click', () => this.onCloseModal());

    containerEl.querySelectorAll<HTMLElement>('[data-u-tab]').forEach((tabEl) => {
      tabEl.addEventListener('click', () => {
        const next = tabEl.dataset.uTab as UpgradeTabId;
        if (next && next !== this.activeTab) {
          this.activeTab = next;
          this.lastSig = '';
          tabEl.dispatchEvent(new CustomEvent('rbx-rerender-modal', { bubbles: true }));
        }
      });
    });

    containerEl.querySelectorAll<HTMLElement>('[data-buy-upgrade]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.buyUpgrade as UpgradeId;
        const ok = this.callbacks.onBuySnowballUpgrade(id);
        if (ok) {
          this.onToast(
            id === 'move_speed' || id === 'stamina_boots'
              ? '人物体力与冲刺属性升级成功！'
              : '雪球属性升级成功！',
            'success'
          );
        }
      });
    });

    containerEl.querySelector('[data-upgrade-tree]')?.addEventListener('click', () => {
      const ok = this.callbacks.onUpgradeTree();
      if (ok) {
        this.onToast('圣诞树拔节长高！全局金币倍率提升！', 'success');
      }
    });

    containerEl.querySelector('[data-rebirth-tree]')?.addEventListener('click', () => {
      const ok = this.callbacks.onRebirthTree();
      if (ok) {
        this.onToast('无损转生成功！永久 +100% 金币 & +1 上阵槽位！', 'success');
      }
    });
  }
}
