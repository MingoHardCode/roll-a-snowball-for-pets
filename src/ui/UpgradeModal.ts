import {
  getRebirthMultiplier,
  getSnowballSizeTier,
  getSpeedTierStats,
  getTreeCoinsMultiplier,
  getTreeHeightMeters,
  getTreeUpgradeCost,
  getUpgradeCost,
  SNOWBALL_SIZE_TIERS,
  SNOWBALL_UPGRADES,
  TREE_UPGRADE_CONFIG,
} from '../config/upgrades';
import { WORLDS_CONFIG } from '../config/worlds';
import type {
  GameStateSnapshot,
  PlayableWorldId,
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
      up.moveSpeedLevel,
      snapshot.save.treeLevel,
      snapshot.save.rebirthCount,
      snapshot.save.currentWorld,
      snapshot.save.firstPopCompleted ? 1 : 0,
      snapshot.save.unlockedWorlds.length,
      snapshot.save.ownedPasses.includes('pass_c') ? 1 : 0,
    ].join('|');

    if (!force && sig === this.lastSig) return;
    this.lastSig = sig;

    const curTreeH = getTreeHeightMeters(snapshot.save.treeLevel);
    const roadmapHtml = this.renderRoadmap(snapshot);

    const tabsHtml = `
      <div class="modal-tabs">
        <button type="button" class="modal-tab ${this.activeTab === 'snowball' ? 'is-active' : ''}" data-u-tab="snowball">
          ${UI_ICONS.snowball} L-1 雪球变大 (SIZE)
        </button>
        <button type="button" class="modal-tab ${this.activeTab === 'stamina' ? 'is-active' : ''}" data-u-tab="stamina">
          ${UI_ICONS.bolt} R-2 提速猛冲 (SPEED)
        </button>
        <button type="button" class="modal-tab ${this.activeTab === 'tree' ? 'is-active' : ''}" data-u-tab="tree">
          ${UI_ICONS.upgrade} 许愿树 & 无损转生
        </button>
      </div>
    `;

    const bodyHtml =
      this.activeTab === 'snowball'
        ? this.renderSnowballSizeTab(snapshot)
        : this.activeTab === 'stamina'
          ? this.renderSpeedTab(snapshot)
          : this.renderTreeTab(snapshot);

    containerEl.innerHTML = `
      <div class="modal-header modal-header--green">
        <div>
          <h2 class="modal-title rbx-stroke-sm">${UI_ICONS.upgrade} 前院双摊强化 · 许愿树与无损转生</h2>
          <div class="modal-subtitle">当前金币：${UI_ICONS.coinSm} ${formatCompactNumber(snapshot.save.coins)} · 许愿树高度 ${curTreeH}m</div>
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
    const step2Done =
      snapshot.save.upgrades.initialRadiusLevel >= 2 ||
      snapshot.save.upgrades.moveSpeedLevel >= 2;
    const step3Done = snapshot.save.rebirthCount >= 1 || snapshot.save.treeLevel >= 25;
    const step4Done = snapshot.save.unlockedWorlds.length >= 2;

    const steps = [
      {
        num: '1',
        title: '滚雪球粘金蛋',
        desc: '滚至 MAX! 回 59m 黄金靶盘砸奖',
        done: step1Done,
        current: !step1Done,
      },
      {
        num: '2',
        title: 'L-1 / R-2 双摊强化',
        desc: '变大撞碎 118m/170m 冰墙 & 加速猛冲',
        done: step2Done,
        current: step1Done && !step2Done,
      },
      {
        num: '3',
        title: '许愿树 Lv.25 转生',
        desc: '永久 +100% 金币 & +1 槽位',
        done: step3Done,
        current: step2Done && !step3Done,
      },
      {
        num: '4',
        title: 'L-4 切换主题赛道',
        desc: '6x -> 48x -> 300x 产值飙升',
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

  private getNextWallMilestoneText(
    snapshot: GameStateSnapshot,
    currentLv: number,
    curMaxCap: number,
    nextMaxCap: number
  ): string {
    const wid: PlayableWorldId =
      snapshot.save.currentWorld === 'plaza' ? 'w1' : snapshot.save.currentWorld;
    const walls = [
      ...(WORLDS_CONFIG[wid]?.fragileWalls ?? WORLDS_CONFIG.w1.fragileWalls ?? []),
    ].sort((a, b) => a.requiredDiameter - b.requiredDiameter);

    const nextWall = walls.find((w) => w.requiredDiameter > curMaxCap + 0.01);
    if (nextWall) {
      const distM = Math.round(Math.abs(nextWall.position.z));
      const unlockTier = SNOWBALL_SIZE_TIERS.find(
        (t) => t.maxSizeCap >= nextWall.requiredDiameter - 0.01
      );
      if (unlockTier && unlockTier.level === currentLv + 1) {
        return `升 Lv.${unlockTier.level} 即可正面撞碎 ${distM}m 冰墙 (${nextWall.requiredDiameter.toFixed(1)}m)!`;
      }
      if (unlockTier) {
        return `目标 Lv.${unlockTier.level} (上限 ${unlockTier.maxSizeCap.toFixed(1)}m) 可正面撞碎 ${distM}m 冰墙 (${nextWall.requiredDiameter.toFixed(1)}m)`;
      }
    }

    if (currentLv < SNOWBALL_UPGRADES.initial_radius.maxLevel) {
      return `本赛道冰墙已全破! 升 Lv.${currentLv + 1} 冲击 ${nextMaxCap.toFixed(1)}m 巨球 & NE Boss 擂台`;
    }
    return '已达 10.0m 巅峰巨球! 全世界冰墙与 Boss 一撞即碎!';
  }

  private renderSnowballSizeTab(snapshot: GameStateSnapshot): string {
    const maxLv = SNOWBALL_UPGRADES.initial_radius.maxLevel;
    const lv = Math.max(1, Math.min(maxLv, snapshot.save.upgrades.initialRadiusLevel));
    const isMax = lv >= maxLv;
    const curTier = getSnowballSizeTier(lv);
    const nextTier = isMax ? curTier : getSnowballSizeTier(lv + 1);
    const cost = getUpgradeCost('initial_radius', lv);
    const canAfford = !isMax && snapshot.save.coins >= cost;
    const hasPassC = snapshot.save.ownedPasses.includes('pass_c');

    const curCarry = hasPassC ? Math.round(curTier.baseCarryCap * 1.5) : curTier.baseCarryCap;
    const nextCarry = hasPassC ? Math.round(nextTier.baseCarryCap * 1.5) : nextTier.baseCarryCap;
    const milestoneText = this.getNextWallMilestoneText(
      snapshot,
      lv,
      curTier.maxSizeCap,
      nextTier.maxSizeCap
    );

    return `
      <div class="upgrade-hero-card ${canAfford ? 'is-affordable' : ''}">
        <div class="upgrade-hero-head">
          <div class="upgrade-hero-title-wrap">
            <span class="upgrade-stall-badge upgrade-stall-badge--blue">L-1</span>
            <div>
              <div class="upgrade-hero-title">L-1 雪球变大 (SIZE)</div>
              <div class="upgrade-hero-sub">1.2m → 10.0m 连续成长 · 撞墙破关 & 多粘神兽金蛋</div>
            </div>
          </div>
          <span class="rbx-tag" style="background:#bae6fd;color:#075985;font-size:13px;padding:4px 12px;">
            Lv.${lv} / ${maxLv}
          </span>
        </div>

        <div class="upgrade-stats-grid">
          <div class="upgrade-stat-box">
            <div class="upgrade-stat-label">最大雪球上限 (MAX)</div>
            <div class="upgrade-stat-val rbx-num">
              ${curTier.maxSizeCap.toFixed(1)}m${isMax ? ' (MAX)' : ` → ${nextTier.maxSizeCap.toFixed(1)}m`}
            </div>
          </div>
          <div class="upgrade-stat-box">
            <div class="upgrade-stat-label">携宠容量 (${hasPassC ? '含 Pass C 1.5x' : '基础上限'})</div>
            <div class="upgrade-stat-val rbx-num">
              ${curCarry} 只${isMax ? ' (MAX)' : ` → ${nextCarry} 只`}
            </div>
          </div>
          <div class="upgrade-stat-box">
            <div class="upgrade-stat-label">出闸起步球径</div>
            <div class="upgrade-stat-val rbx-num">
              ${curTier.startDiameter.toFixed(1)}m${isMax ? '' : ` → ${nextTier.startDiameter.toFixed(1)}m`}
            </div>
          </div>
          <div class="upgrade-stat-box">
            <div class="upgrade-stat-label">外观进化环阶</div>
            <div class="upgrade-stat-val rbx-num">
              Tier ${curTier.visualRingTier}${isMax || nextTier.visualRingTier === curTier.visualRingTier ? '' : ` → Tier ${nextTier.visualRingTier}`}
            </div>
          </div>
        </div>

        <div class="upgrade-milestone-pill">
          ${UI_ICONS.star}
          <span>${safeText(milestoneText)}</span>
        </div>

        <button
          type="button"
          class="rbx-btn upgrade-hero-cta ${isMax ? 'rbx-btn--dark' : canAfford ? 'rbx-btn--blue' : 'rbx-btn--red'}"
          data-buy-upgrade="initial_radius"
          ${isMax || !canAfford ? 'disabled' : ''}
        >
          ${isMax ? 'L-1 雪球尺寸已达巅峰 Lv.10' : `${UI_ICONS.coinSm} ${formatCompactNumber(cost)} 升级至 Lv.${lv + 1}`}
        </button>
      </div>
    `;
  }

  private renderSpeedTab(snapshot: GameStateSnapshot): string {
    const maxLv = SNOWBALL_UPGRADES.move_speed.maxLevel;
    const lv = Math.max(1, Math.min(maxLv, snapshot.save.upgrades.moveSpeedLevel));
    const isMax = lv >= maxLv;
    const curStats = getSpeedTierStats(lv);
    const nextStats = isMax ? curStats : getSpeedTierStats(lv + 1);
    const cost = getUpgradeCost('move_speed', lv);
    const canAfford = !isMax && snapshot.save.coins >= cost;

    return `
      <div class="upgrade-hero-card upgrade-hero-card--amber ${canAfford ? 'is-affordable' : ''}">
        <div class="upgrade-hero-head">
          <div class="upgrade-hero-title-wrap">
            <span class="upgrade-stall-badge upgrade-stall-badge--amber">R-2</span>
            <div>
              <div class="upgrade-hero-title">R-2 提速猛冲 (SPEED)</div>
              <div class="upgrade-hero-sub">点按 Space 轻冲磁吸 · 长按蓄力保龄球暴击撞墙 (+0.2m 极限破墙)</div>
            </div>
          </div>
          <span class="rbx-tag" style="background:#fef08a;color:#92400e;font-size:13px;padding:4px 12px;">
            Lv.${lv} / ${maxLv}
          </span>
        </div>

        <div class="upgrade-stats-grid">
          <div class="upgrade-stat-box">
            <div class="upgrade-stat-label">推球极速 (Push Speed)</div>
            <div class="upgrade-stat-val rbx-num">
              ${curStats.topSpeed.toFixed(1)} m/s${isMax ? ' (MAX)' : ` → ${nextStats.topSpeed.toFixed(1)} m/s`}
            </div>
          </div>
          <div class="upgrade-stat-box">
            <div class="upgrade-stat-label">猛冲推力 (Dash Impulse)</div>
            <div class="upgrade-stat-val rbx-num">
              ${curStats.dashImpulse.toFixed(2)}x${isMax ? '' : ` → ${nextStats.dashImpulse.toFixed(2)}x`}
            </div>
          </div>
          <div class="upgrade-stat-box">
            <div class="upgrade-stat-label">猛冲冷却 (Dash CD)</div>
            <div class="upgrade-stat-val rbx-num">
              ${curStats.dashCooldownSec.toFixed(2)}s${isMax ? ' (MIN)' : ` → ${nextStats.dashCooldownSec.toFixed(2)}s`}
            </div>
          </div>
          <div class="upgrade-stat-box">
            <div class="upgrade-stat-label">吸附磁力延展</div>
            <div class="upgrade-stat-val rbx-num">
              +${curStats.magnetRadiusBonus.toFixed(1)}m${isMax ? '' : ` → +${nextStats.magnetRadiusBonus.toFixed(1)}m`}
            </div>
          </div>
        </div>

        <div class="upgrade-milestone-pill upgrade-milestone-pill--amber">
          ${UI_ICONS.bolt}
          <span>长按猛冲蓄力满格松手，向前打出保龄球暴击 STRIKE! 横扫逃跑金蛋并加速破墙!</span>
        </div>

        <button
          type="button"
          class="rbx-btn upgrade-hero-cta ${isMax ? 'rbx-btn--dark' : canAfford ? 'rbx-btn--gold' : 'rbx-btn--red'}"
          data-buy-upgrade="move_speed"
          ${isMax || !canAfford ? 'disabled' : ''}
        >
          ${isMax ? 'R-2 提速猛冲已达巅峰 Lv.10' : `${UI_ICONS.coinSm} ${formatCompactNumber(cost)} 升级至 Lv.${lv + 1}`}
        </button>
      </div>
    `;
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
            <span class="rbx-tag" style="background:#bbf7d0;color:#166534;">基地许愿树 Lv.${treeLv}/${TREE_UPGRADE_CONFIG.maxLevel}</span>
            <span style="font-size:12px;font-weight:900;color:#92400e;">高度：${curTreeH}m</span>
          </div>
          <div style="font-size:15px;font-weight:900;color:#166534;">许愿树长高与全局产金加成</div>
          <div style="font-size:12px;color:#475569;line-height:1.4;">
            当前加成：<b>${curTreeMult.toFixed(1)}x 全局金币</b>（每升 1 级 +10% 金币且树身拔节长高 0.45m，全房可见）
          </div>
          <button
            type="button"
            class="rbx-btn ${treeIsMax ? 'rbx-btn--dark' : canUpgradeTree ? 'rbx-btn--green' : 'rbx-btn--red'}"
            data-upgrade-tree="1"
            ${treeIsMax || !canUpgradeTree ? 'disabled' : ''}
          >
            ${treeIsMax ? '许愿树已达巅峰' : `升至 Lv.${treeLv + 1} · ${UI_ICONS.coinSm} ${formatCompactNumber(treeCost)}`}
          </button>
        </div>

        <div class="rbx-card is-highlight" style="border-color:#9333ea;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="rbx-tag" style="background:#e9d5ff;color:#581c87;">无损转生 ×${rebirths}</span>
            <span style="font-size:12px;font-weight:900;color:#581c87;">当前倍率：${curRebirthMult.toFixed(1)}x</span>
          </div>
          <div style="font-size:15px;font-weight:900;color:#581c87;">神圣无损转生（零痛感暴涨）</div>
          <div style="font-size:12px;color:#475569;line-height:1.45;">
            需许愿树达 <b>Lv.${TREE_UPGRADE_CONFIG.rebirthRequiredTreeLevel}</b>。<br/>
            • <b>100% 保留</b> 所有宠物、图鉴、已解锁赛道与 L-1/R-2 升级！<br/>
            • 永久获得 <b>+100% 全局金币</b> & <b>+1 出战槽位</b>！
          </div>
          <button
            type="button"
            class="rbx-btn ${canRebirth ? 'rbx-btn--gold' : 'rbx-btn--dark'}"
            data-rebirth-tree="1"
            ${canRebirth ? '' : 'disabled'}
          >
            ${canRebirth ? '立即无损转生 (+100% & +1槽位)' : `需许愿树 Lv.${TREE_UPGRADE_CONFIG.rebirthRequiredTreeLevel} (当前 Lv.${treeLv})`}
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
              ? 'R-2 提速猛冲 (SPEED) 升级成功！'
              : 'L-1 雪球变大 (SIZE) 升级成功！',
            'success'
          );
        }
      });
    });

    containerEl.querySelector('[data-upgrade-tree]')?.addEventListener('click', () => {
      const ok = this.callbacks.onUpgradeTree();
      if (ok) {
        this.onToast('许愿树拔节长高！全局金币倍率提升！', 'success');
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
