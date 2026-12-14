import { MUTATION_CONFIGS } from '../config/pets';
import { PRESTIGE_TIERS_CONFIG } from '../config/shop';
import { getSnowballMaxCap } from '../config/upgrades';
import { getWorldConfig } from '../config/worlds';
import type {
  ActiveTrackPowerUp,
  DiscoveryHighlightEvent,
  GameStateSnapshot,
  ModalId,
  MysteryEggRevealEvent,
  NextGoalInfo,
  ShopTabId,
  TrackPowerUpId,
  UIActionCallbacks,
  UpgradeTabId,
} from '../shared/types';
import { Leaderboard } from './Leaderboard';
import {
  escapeHtml,
  formatCompactNumber,
  formatCountdown,
  formatMmSs,
  getPetPortraitHtml,
  getWorldBadgeMeta,
  RARITY_COLORS,
  safeText,
  setTextIfChanged,
  setWidthPctIfChanged,
  stripEmoji,
  UI_ICONS,
} from './uiUtils';

export interface HUDOptions {
  callbacks: UIActionCallbacks;
  onOpenModal: (modal: ModalId, subTab?: ShopTabId | UpgradeTabId) => void;
  onInspectNeighbor?: (neighborId: string) => void;
}

export class HUD {
  public readonly topEl: HTMLElement;
  public readonly dockEl: HTMLElement;
  public readonly feverVignetteEl: HTMLElement;
  public readonly discoveryBannerEl: HTMLElement;
  public readonly eggRevealBannerEl: HTMLElement;
  public readonly leaderboard: Leaderboard;

  public get rightEl(): HTMLElement {
    return this.leaderboard.el;
  }

  private coinsValueEl: HTMLElement;
  private coinsRateEl: HTMLElement;
  private multChipEl: HTMLElement;
  private potionChipsEl: HTMLElement;
  private worldPillEl: HTMLElement;
  private worldDotEl: HTMLElement;
  private worldNameEl: HTMLElement;
  private radarPinsEl: HTMLElement;
  private radarPctEl: HTMLElement;
  private robuxValEl: HTMLElement;
  private muteBtnEl: HTMLButtonElement;
  private settingsBtnEl: HTMLButtonElement;
  private drawerToggleEl: HTMLButtonElement;
  private drawerBadgeEl: HTMLElement;

  private snowballBarEl: HTMLElement;
  private ballFillEl: HTMLElement;
  private ballLabelEl: HTMLElement;
  private heatPillEl: HTMLElement;
  private powerupsWrapEl: HTMLElement;
  private modeBadgeEl: HTMLElement;
  private priorityWrapEl: HTMLElement;

  private petsBadgeEl: HTMLElement;
  private shopBadgeEl: HTMLElement;
  private upgradesBadgeEl: HTMLElement;
  private questsBadgeEl: HTMLElement;
  private calendarBadgeEl: HTMLElement;
  private playtimeBadgeEl: HTMLElement;
  private wheelBadgeEl: HTMLElement;

  private displayedCoins = 0;
  private lastCoinsTarget = -1;
  private popTimer: number | null = null;
  private lastMutedState: boolean | null = null;
  private lastPotionsSig = '';
  private lastRadarSig = '';
  private lastPrioritySig = '';
  private lastHeatSig = '';
  private lastPowerUpsSig = '';
  private lastDiscoveryId = '';
  private discoveryTimer: number | null = null;
  private lastEggRevealId = '';
  private eggRevealTimer: number | null = null;
  private currentNextGoal: NextGoalInfo | null = null;

  constructor(private readonly options: HUDOptions) {
    this.feverVignetteEl = document.createElement('div');
    this.feverVignetteEl.className = 'fever-edge-vignette';

    this.topEl = document.createElement('div');
    this.topEl.className = 'hud-top-stack';

    this.topEl.innerHTML = `
      <div class="hud-row-primary">
        <div class="hud-pill hud-pill--coins" title="当前总金币与每秒产速">
          ${UI_ICONS.coin}
          <span class="hud-coins-value" data-el="coins">0</span>
          <span class="hud-coins-rate" data-el="rate">+0/s</span>
          <span class="hud-mult-chip" data-el="mult">1.0x</span>
          <span class="hud-potion-chips" data-el="potion-chips"></span>
        </div>

        <button type="button" class="hud-world-radar-btn" data-el="world-btn" title="点击打开世界传送门与大陆进度雷达">
          <span class="hud-world-dot" data-el="world-dot"></span>
          <span data-el="world-name">W1 北极斜坡</span>
          <span class="hud-radar-strip" aria-hidden="true">
            <span class="hud-radar-track" data-el="radar-pins"></span>
            <span class="hud-radar-pct" data-el="radar-pct">0%</span>
          </span>
        </button>

        <div class="hud-pill hud-pill--robux" title="体验 Robux 钱包（点击 +500 免费领取体验币）">
          ${UI_ICONS.gem}
          <span class="hud-robux-val" data-el="robux">1,000 R$</span>
          <button type="button" class="hud-robux-add-btn" data-el="robux-add">+500</button>
        </div>

        <button type="button" class="hud-icon-btn" data-el="mute-btn" title="切换音效与背景音乐">${UI_ICONS.soundOn}</button>
        <button type="button" class="hud-icon-btn hud-settings-desktop" data-el="settings-btn" title="系统设置与画质">${UI_ICONS.gear}</button>
        <button type="button" class="hud-utility-toggle" data-el="drawer-toggle" title="展开全部功能菜单">
          ${UI_ICONS.menuDrawer}
          <span class="hud-drawer-label">菜单</span>
          <span class="hud-toggle-badge" data-el="drawer-badge" style="display:none;">0</span>
        </button>
      </div>

      <div class="hud-row-secondary">
        <div class="hud-snowball-bar" data-el="ball-bar" title="雪球到达上限 (MAX!) 后冲回 59m 黄金靶盘砸开爆金币">
          <div class="hud-snowball-fill" data-el="ball-fill"></div>
          <div class="hud-snowball-label" data-el="ball-label">1.2m / 2.6m · 0/6 只</div>
        </div>
        <span class="hud-heat-pill" data-el="heat-pill" style="display:none;"></span>
        <span class="hud-powerups-wrap" data-el="powerups-wrap"></span>
        <span class="hud-mode-badge is-walking" data-el="mode-badge">步行广场</span>
        <div class="hud-priority-wrap" data-el="priority-wrap"></div>
      </div>
    `;

    this.coinsValueEl = this.topEl.querySelector('[data-el="coins"]')!;
    this.coinsRateEl = this.topEl.querySelector('[data-el="rate"]')!;
    this.multChipEl = this.topEl.querySelector('[data-el="mult"]')!;
    this.potionChipsEl = this.topEl.querySelector('[data-el="potion-chips"]')!;
    this.worldPillEl = this.topEl.querySelector('[data-el="world-btn"]')!;
    this.worldDotEl = this.topEl.querySelector('[data-el="world-dot"]')!;
    this.worldNameEl = this.topEl.querySelector('[data-el="world-name"]')!;
    this.radarPinsEl = this.topEl.querySelector('[data-el="radar-pins"]')!;
    this.radarPctEl = this.topEl.querySelector('[data-el="radar-pct"]')!;
    this.robuxValEl = this.topEl.querySelector('[data-el="robux"]')!;
    this.muteBtnEl = this.topEl.querySelector('[data-el="mute-btn"]')!;
    this.settingsBtnEl = this.topEl.querySelector('[data-el="settings-btn"]')!;
    this.drawerToggleEl = this.topEl.querySelector('[data-el="drawer-toggle"]')!;
    this.drawerBadgeEl = this.topEl.querySelector('[data-el="drawer-badge"]')!;
    this.snowballBarEl = this.topEl.querySelector('[data-el="ball-bar"]')!;
    this.ballFillEl = this.topEl.querySelector('[data-el="ball-fill"]')!;
    this.ballLabelEl = this.topEl.querySelector('[data-el="ball-label"]')!;
    this.heatPillEl = this.topEl.querySelector('[data-el="heat-pill"]')!;
    this.powerupsWrapEl = this.topEl.querySelector('[data-el="powerups-wrap"]')!;
    this.modeBadgeEl = this.topEl.querySelector('[data-el="mode-badge"]')!;
    this.priorityWrapEl = this.topEl.querySelector('[data-el="priority-wrap"]')!;

    this.worldPillEl.addEventListener('click', () => this.options.onOpenModal('worlds'));
    this.topEl
      .querySelector('[data-el="robux-add"]')!
      .addEventListener('click', () => this.options.callbacks.onGrantTestRobux(500));
    this.muteBtnEl.addEventListener('click', () => this.options.callbacks.onToggleMute());
    this.settingsBtnEl.addEventListener('click', () => this.options.onOpenModal('settings'));

    this.drawerToggleEl.addEventListener('click', () => {
      this.dockEl.classList.toggle('is-drawer-open');
    });

    this.priorityWrapEl.addEventListener('click', (e) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-thank-party]')) {
        this.options.callbacks.onThankServerEvent?.();
      } else if (target?.closest('[data-boss-action]')) {
        this.options.callbacks.onSummonOrJoinBoss();
      } else if (target?.closest('[data-next-goal-btn]')) {
        this.handleNextGoalClick();
      }
    });

    this.discoveryBannerEl = document.createElement('div');
    this.discoveryBannerEl.className = 'hud-discovery-banner is-hidden';

    this.eggRevealBannerEl = document.createElement('div');
    this.eggRevealBannerEl.className = 'hud-egg-reveal-banner is-hidden';

    // 左侧功能图标栏（桌面 2 列常驻，移动端由右上角“菜单”按钮折叠展开）
    this.dockEl = document.createElement('div');
    this.dockEl.className = 'hud-dock';
    this.dockEl.innerHTML = `
      <button type="button" class="dock-btn dock-btn--shop" data-dock="shop">
        ${UI_ICONS.shop}<span class="dock-btn-text">商店</span>
        <span class="dock-badge" data-el="shop-badge" style="display:none;">49R$</span>
      </button>
      <button type="button" class="dock-btn dock-btn--pets" data-dock="pets">
        ${UI_ICONS.pets}<span class="dock-btn-text">宠物/图鉴</span>
        <span class="dock-badge" data-el="pets-badge" style="display:none;">0</span>
      </button>
      <button type="button" class="dock-btn dock-btn--wheel" data-dock="wheel">
        ${UI_ICONS.wheel}<span class="dock-btn-text">转盘/药水</span>
        <span class="dock-badge dock-badge--green" data-el="wheel-badge" style="display:none;">FREE</span>
      </button>
      <button type="button" class="dock-btn dock-btn--playtime" data-dock="playtime">
        ${UI_ICONS.playtime}<span class="dock-btn-text">在线礼包</span>
        <span class="dock-badge" data-el="playtime-badge" style="display:none;">0</span>
      </button>
      <button type="button" class="dock-btn dock-btn--upgrades" data-dock="upgrades">
        ${UI_ICONS.upgrade}<span class="dock-btn-text">升级/转生</span>
        <span class="dock-badge dock-badge--green" data-el="upgrades-badge" style="display:none;">UP</span>
      </button>
      <button type="button" class="dock-btn" data-dock="worlds">
        ${UI_ICONS.world}<span class="dock-btn-text">世界传送</span>
      </button>
      <button type="button" class="dock-btn dock-btn--codes" data-dock="codes">
        ${UI_ICONS.codes}<span class="dock-btn-text">兑换码</span>
      </button>
      <button type="button" class="dock-btn" data-dock="quests">
        ${UI_ICONS.quest}<span class="dock-btn-text">任务/称号</span>
        <span class="dock-badge" data-el="quests-badge" style="display:none;">0</span>
      </button>
      <button type="button" class="dock-btn" data-dock="calendar">
        ${UI_ICONS.calendar}<span class="dock-btn-text">12日签到</span>
        <span class="dock-badge" data-el="calendar-badge" style="display:none;">!</span>
      </button>
      <button type="button" class="dock-btn" data-dock="party">
        ${UI_ICONS.party}<span class="dock-btn-text">全服派对</span>
      </button>
      <button type="button" class="dock-btn dock-btn--settings-mobile" data-dock="settings">
        ${UI_ICONS.gear}<span class="dock-btn-text">设置</span>
      </button>
    `;

    this.petsBadgeEl = this.dockEl.querySelector('[data-el="pets-badge"]')!;
    this.shopBadgeEl = this.dockEl.querySelector('[data-el="shop-badge"]')!;
    this.upgradesBadgeEl = this.dockEl.querySelector('[data-el="upgrades-badge"]')!;
    this.questsBadgeEl = this.dockEl.querySelector('[data-el="quests-badge"]')!;
    this.calendarBadgeEl = this.dockEl.querySelector('[data-el="calendar-badge"]')!;
    this.playtimeBadgeEl = this.dockEl.querySelector('[data-el="playtime-badge"]')!;
    this.wheelBadgeEl = this.dockEl.querySelector('[data-el="wheel-badge"]')!;

    const bindDock = (key: string, modal: ModalId, subTab?: ShopTabId | UpgradeTabId) => {
      this.dockEl.querySelector(`[data-dock="${key}"]`)!.addEventListener('click', () => {
        this.dockEl.classList.remove('is-drawer-open');
        this.options.onOpenModal(modal, subTab);
      });
    };

    bindDock('shop', 'shop', 'prestige');
    bindDock('pets', 'pets');
    bindDock('wheel', 'wheel');
    bindDock('playtime', 'playtime');
    bindDock('upgrades', 'upgrades', 'snowball');
    bindDock('worlds', 'worlds');
    bindDock('codes', 'codes');
    bindDock('quests', 'quests');
    bindDock('calendar', 'calendar');
    bindDock('party', 'shop', 'events');
    bindDock('settings', 'settings');

    this.leaderboard = new Leaderboard(
      options.callbacks,
      () => options.onOpenModal('leaderboard'),
      () => options.onOpenModal('none'),
      options.onInspectNeighbor
    );
  }

  private handleNextGoalClick(): void {
    const goal = this.currentNextGoal;
    if (!goal) return;
    switch (goal.actionType) {
      case 'pop':
        this.options.callbacks.onRecallAndPop();
        break;
      case 'upgrade_snowball':
        this.options.onOpenModal('upgrades', goal.focusTab ?? 'snowball');
        break;
      case 'upgrade_tree':
      case 'rebirth':
        this.options.onOpenModal('upgrades', 'tree');
        break;
      case 'unlock_world':
        this.options.onOpenModal('worlds');
        break;
      default:
        break;
    }
  }

  public update(snapshot: GameStateSnapshot): void {
    const targetCoins = snapshot.save.coins;
    if (this.lastCoinsTarget < 0) {
      this.displayedCoins = targetCoins;
      this.lastCoinsTarget = targetCoins;
    } else {
      const delta = targetCoins - this.lastCoinsTarget;
      if (delta > 5 && delta / Math.max(1, this.lastCoinsTarget) > 0.04) {
        this.coinsValueEl.classList.add('is-popping');
        if (this.popTimer !== null) window.clearTimeout(this.popTimer);
        this.popTimer = window.setTimeout(() => {
          this.coinsValueEl.classList.remove('is-popping');
        }, 160);
      }
      this.displayedCoins += (targetCoins - this.displayedCoins) * 0.45;
      if (Math.abs(targetCoins - this.displayedCoins) < 1) {
        this.displayedCoins = targetCoins;
      }
      this.lastCoinsTarget = targetCoins;
    }

    setTextIfChanged(this.coinsValueEl, formatCompactNumber(this.displayedCoins));
    setTextIfChanged(this.coinsRateEl, `+${formatCompactNumber(snapshot.coinsPerSec)}/s`);
    setTextIfChanged(this.multChipEl, `${snapshot.globalMultiplier.toFixed(1)}x`);

    this.updatePotionChips(snapshot);
    this.updateWorldRadar(snapshot);

    setTextIfChanged(this.robuxValEl, `${snapshot.save.robuxBalance.toLocaleString('en-US')} R$`);

    const isMuted = snapshot.save.muted;
    if (this.lastMutedState !== isMuted) {
      this.lastMutedState = isMuted;
      this.muteBtnEl.classList.toggle('is-muted', isMuted);
      this.muteBtnEl.innerHTML = isMuted ? UI_ICONS.soundOff : UI_ICONS.soundOn;
    }

    const totalNotif = snapshot.liveops?.totalNotificationCount ?? 0;
    if (totalNotif > 0) {
      this.drawerBadgeEl.style.display = 'inline-flex';
      setTextIfChanged(this.drawerBadgeEl, `${totalNotif}`);
    } else {
      this.drawerBadgeEl.style.display = 'none';
    }

    // 第 2 行左侧：雪球进度条 (Size / MaxCap + MAX! 冲回家砸奖! + Sticky Fever)
    const {
      diameter,
      stuckPetCount,
      maxStickCapacity,
      hasStuckThiefBear,
      boostRemainingSec,
      maxSizeCap,
      isMaxCharged,
      stuckMysteryEggCount,
      heatMultiplier,
      heatRemainingSec,
      activePowerUps,
    } = snapshot.snowball;
    const effectiveMaxCap =
      maxSizeCap && maxSizeCap > 0
        ? maxSizeCap
        : getSnowballMaxCap(snapshot.save.upgrades.initialRadiusLevel);
    const maxReached = Boolean(
      isMaxCharged || (effectiveMaxCap > 0 && diameter >= effectiveMaxCap - 0.02)
    );
    const eggCount = stuckMysteryEggCount ?? 0;
    const eggTag = eggCount > 0 ? ` · ${eggCount}金蛋` : '';
    const fever = snapshot.fever ?? snapshot.snowball.fever;
    this.feverVignetteEl.classList.toggle('is-active', Boolean(fever?.active));

    if (fever?.active) {
      this.snowballBarEl.classList.add('is-fever');
      this.snowballBarEl.classList.remove('is-max-charged');
      this.ballFillEl.classList.add('is-fever');
      this.ballFillEl.classList.remove('is-full', 'is-max-charged');
      const fPct = (fever.remainingSec / Math.max(0.1, fever.durationSec)) * 100;
      setWidthPctIfChanged(this.ballFillEl, fPct);
      setTextIfChanged(
        this.ballLabelEl,
        `FEVER! ${diameter.toFixed(1)}m/${effectiveMaxCap.toFixed(1)}m · ${fever.remainingSec.toFixed(1)}s (${stuckPetCount}/${maxStickCapacity})${eggTag}`
      );
    } else if (maxReached) {
      this.snowballBarEl.classList.remove('is-fever');
      this.snowballBarEl.classList.add('is-max-charged');
      this.ballFillEl.classList.remove('is-fever', 'is-full');
      this.ballFillEl.classList.add('is-max-charged');
      setWidthPctIfChanged(this.ballFillEl, 100);
      setTextIfChanged(
        this.ballLabelEl,
        `MAX! 冲回家砸奖! (${diameter.toFixed(1)}m / ${effectiveMaxCap.toFixed(1)}m${eggTag})`
      );
    } else {
      this.snowballBarEl.classList.remove('is-fever', 'is-max-charged');
      this.ballFillEl.classList.remove('is-fever', 'is-max-charged');
      const pct = (diameter / Math.max(0.5, effectiveMaxCap)) * 100;
      setWidthPctIfChanged(this.ballFillEl, pct);
      this.ballFillEl.classList.toggle('is-full', stuckPetCount >= maxStickCapacity);

      const bearTag = hasStuckThiefBear ? ' · 雪熊5x' : '';
      const boostTag = boostRemainingSec > 0.1 ? ` · 极速${boostRemainingSec.toFixed(1)}s` : '';
      setTextIfChanged(
        this.ballLabelEl,
        `${diameter.toFixed(1)}m / ${effectiveMaxCap.toFixed(1)}m · ${stuckPetCount}/${maxStickCapacity}只${eggTag}${bearTag}${boostTag}`
      );
    }

    // 第 2 行中部：Heat Combo 倍率胶囊 (x2 / x3) + 10s 神庙跑酷道具倒计时胶囊
    this.updateHeatPill(heatMultiplier ?? 1, heatRemainingSec ?? 0);
    this.updatePowerUpPills(activePowerUps ?? []);

    // 第 2 行右侧：运动模式轻标签 + 优先级合并单胶囊
    const isRollingMode =
      snapshot.isOnFloatingIsland || snapshot.snowball.locomotionMode === 'rolling';
    this.modeBadgeEl.classList.toggle('is-rolling', isRollingMode);
    this.modeBadgeEl.classList.toggle('is-walking', !isRollingMode);
    setTextIfChanged(this.modeBadgeEl, isRollingMode ? '滚球开粘' : '步行广场');

    this.currentNextGoal = snapshot.nextGoal;
    this.updatePriorityCapsule(snapshot);

    // 左侧角标
    this.updateDockBadges(snapshot);

    // 发现贴纸横幅 & 非阻塞神秘金蛋破壳横幅
    this.updateDiscoveryBanner(snapshot.liveops?.lastDiscovery, snapshot.hasEnteredGame);
    this.updateEggRevealBanner(snapshot.latestEggReveal, snapshot.hasEnteredGame);

    this.leaderboard.updateCompact(snapshot);
  }

  private updateHeatPill(heatMult: 1 | 2 | 3, remainingSec: number): void {
    if (heatMult < 2) {
      if (this.lastHeatSig !== 'off') {
        this.lastHeatSig = 'off';
        this.heatPillEl.style.display = 'none';
        this.heatPillEl.classList.remove('is-heat-2', 'is-heat-3');
      }
      return;
    }

    const secLabel = remainingSec > 0.05 ? `${remainingSec.toFixed(1)}s` : '';
    const sig = `${heatMult}:${secLabel}`;
    if (sig === this.lastHeatSig) return;
    this.lastHeatSig = sig;

    this.heatPillEl.style.display = 'inline-flex';
    this.heatPillEl.classList.toggle('is-heat-2', heatMult === 2);
    this.heatPillEl.classList.toggle('is-heat-3', heatMult === 3);
    this.heatPillEl.innerHTML = `
      ${UI_ICONS.flame}
      <span class="rbx-num">HEAT x${heatMult}</span>
      ${secLabel ? `<span class="hud-heat-timer rbx-num">${escapeHtml(secLabel)}</span>` : ''}
    `;
  }

  private getPowerUpIcon(id: TrackPowerUpId): string {
    if (id === 'super_magnet') return UI_ICONS.magnet;
    if (id === 'turbo_rocket') return UI_ICONS.rocket;
    return UI_ICONS.star;
  }

  private updatePowerUpPills(powerUps: ActiveTrackPowerUp[]): void {
    const activeList = powerUps.filter((p) => p.remainingSec > 0.05);
    if (activeList.length === 0) {
      if (this.lastPowerUpsSig !== '') {
        this.lastPowerUpsSig = '';
        this.powerupsWrapEl.innerHTML = '';
      }
      return;
    }

    const sig = activeList
      .map((p) => `${p.id}:${p.remainingSec.toFixed(1)}`)
      .join('|');
    if (sig === this.lastPowerUpsSig) return;
    this.lastPowerUpsSig = sig;

    this.powerupsWrapEl.innerHTML = activeList
      .map((p) => {
        const pct = Math.max(0, Math.min(100, (p.remainingSec / Math.max(0.1, p.durationSec)) * 100));
        return `
          <span class="hud-powerup-pill" style="border-color:${escapeHtml(p.color)};">
            ${this.getPowerUpIcon(p.id)}
            <span class="hud-powerup-text rbx-num">${safeText(p.label)} ${p.remainingSec.toFixed(1)}s</span>
            <span class="hud-powerup-bar">
              <span class="hud-powerup-bar-fill" style="width:${pct.toFixed(1)}%;background:${escapeHtml(p.color)};"></span>
            </span>
          </span>
        `;
      })
      .join('');
  }

  private updatePotionChips(snapshot: GameStateSnapshot): void {
    const active = snapshot.liveops?.activePotions;
    if (!active) return;
    const chips: Array<{ label: string; isWarmup?: boolean }> = [];
    const warmupSec = Math.ceil(snapshot.snowball.fitnessWarmupRemainingSec ?? 0);
    if (warmupSec > 0) chips.push({ label: `热身+25% ${warmupSec}s`, isWarmup: true });
    if (active.coins_2x > 0) chips.push({ label: `2x金 ${formatCountdown(active.coins_2x)}` });
    if (active.luck_2x > 0) chips.push({ label: `2x幸 ${formatCountdown(active.luck_2x)}` });
    if (active.growth_2x > 0) chips.push({ label: `2x胀 ${formatCountdown(active.growth_2x)}` });
    const sig = chips.map((c) => c.label).join('|');
    if (sig === this.lastPotionsSig) return;
    this.lastPotionsSig = sig;
    this.potionChipsEl.innerHTML = chips
      .map(
        (c) =>
          `<span class="hud-potion-chip${c.isWarmup ? ' hud-potion-chip--warmup' : ''}">${escapeHtml(c.label)}</span>`
      )
      .join('');
  }

  private updateWorldRadar(snapshot: GameStateSnapshot): void {
    const worldCfg = getWorldConfig(snapshot.save.currentWorld);
    const hitchhikeActive = Boolean(snapshot.hitchhike?.active);
    let worldLabel: string;
    if (hitchhikeActive) {
      const targetId = snapshot.hitchhike.targetWorldId ?? snapshot.save.currentWorld;
      worldLabel = `蹭车 ${getWorldBadgeMeta(targetId).shortLabel}`;
    } else {
      worldLabel = getWorldBadgeMeta(snapshot.save.currentWorld).hudLabel;
    }

    setTextIfChanged(this.worldNameEl, stripEmoji(worldLabel));
    this.worldPillEl.classList.toggle('is-hitchhike', hitchhikeActive);
    if (this.worldDotEl.style.backgroundColor !== worldCfg.themeAccentColor) {
      this.worldDotEl.style.backgroundColor = worldCfg.themeAccentColor;
    }

    const live = snapshot.liveops;
    if (!live) return;
    const pct = Math.max(0, Math.min(100, live.continentProgressPct));
    setTextIfChanged(this.radarPctEl, `${Math.round(pct)}%`);

    const sig = [
      Math.round(pct),
      live.continentRadar.map((n) => `${n.id}:${Math.round(n.progressPct)}`).join(','),
    ].join('|');
    if (sig === this.lastRadarSig) return;
    this.lastRadarSig = sig;

    const neighborPins = live.continentRadar
      .map(
        (n) =>
          `<span class="hud-radar-pin" style="left:${Math.max(4, Math.min(96, n.progressPct))}%;background:${escapeHtml(n.color)};"></span>`
      )
      .join('');
    const selfPin = `<span class="hud-radar-pin hud-radar-pin--self" style="left:${Math.max(4, Math.min(96, pct))}%;"></span>`;
    this.radarPinsEl.innerHTML = neighborPins + selfPin;
  }

  private updatePriorityCapsule(snapshot: GameStateSnapshot): void {
    const royalParty = snapshot.activeEvents.find(
      (ev) => ev.id === 'gold_rain' || ev.id === 'aurora_party' || ev.id === 'wish_star'
    );
    const boss = snapshot.boss;
    const hasTrialPet = Boolean(snapshot.trialPetRemainingSec > 0 && snapshot.activeTrialPet);
    const trialSec = hasTrialPet ? Math.ceil(snapshot.trialPetRemainingSec) : 0;
    const beamVoucherSec = Math.ceil(snapshot.trialVouchersRemainingSec?.portable_beam ?? 0);
    const magnetVoucherSec = Math.ceil(snapshot.trialVouchersRemainingSec?.super_magnet ?? 0);

    let sig = '';
    if (royalParty) {
      sig = `royal:${royalParty.eventInstanceId ?? royalParty.id}:${Math.ceil(royalParty.remainingSec)}:${royalParty.playerThanked ? 1 : 0}:${royalParty.thanksCount ?? 0}|trial:${trialSec}|bv:${beamVoucherSec}|mv:${magnetVoucherSec}`;
    } else if (boss.active) {
      sig = `boss_active:${Math.floor(boss.hp)}:${boss.participantsCount}:${Math.ceil(boss.remainingSec)}|trial:${trialSec}|bv:${beamVoucherSec}|mv:${magnetVoucherSec}`;
    } else {
      const nextText = stripEmoji(snapshot.nextGoal.text);
      sig = `goal:${snapshot.nextGoal.actionType}:${nextText}:${Math.ceil(boss.nextSpawnInSec / 5)}|trial:${trialSec}|bv:${beamVoucherSec}|mv:${magnetVoucherSec}`;
    }

    if (sig === this.lastPrioritySig) return;
    this.lastPrioritySig = sig;

    const trialBadgeHtml = hasTrialPet
      ? `<span class="hud-trial-badge" title="跨级蹭车获赠限时试用神龙（不可合成或交易）">${UI_ICONS.dragon}<span class="rbx-num">试用神龙 ${formatMmSs(trialSec)}</span></span>`
      : '';

    const voucherParts: string[] = [];
    if (beamVoucherSec > 0) {
      voucherParts.push(
        `<span class="hud-voucher-badge hud-voucher-badge--beam" title="P1 随身光束体验券生效中">${UI_ICONS.beam}<span class="rbx-num">光束券 ${formatMmSs(beamVoucherSec)}</span></span>`
      );
    }
    if (magnetVoucherSec > 0) {
      voucherParts.push(
        `<span class="hud-voucher-badge hud-voucher-badge--magnet" title="P2 超导磁吸无人机体验券生效中">${UI_ICONS.drone}<span class="rbx-num">磁吸券 ${formatMmSs(magnetVoucherSec)}</span></span>`
      );
    }
    const voucherBadgesHtml = voucherParts.join('');

    if (royalParty) {
      const tierCfg =
        PRESTIGE_TIERS_CONFIG[royalParty.buyerPrestigeTier ?? 0] ?? PRESTIGE_TIERS_CONFIG[0]!;
      const thanked = Boolean(royalParty.playerThanked);
      this.priorityWrapEl.innerHTML = `
        ${trialBadgeHtml}${voucherBadgesHtml}
        <div class="hud-royal-banner">
          <span>[T${tierCfg.tier}] ${escapeHtml(royalParty.triggeredBy)} 召唤 ${safeText(royalParty.label)} (${formatCountdown(royalParty.remainingSec)})</span>
          <button type="button" class="rbx-btn rbx-btn--sm ${thanked ? 'rbx-btn--dark' : 'rbx-btn--gold'}" data-thank-party="1" ${thanked ? 'disabled' : ''}>
            ${thanked ? `已谢 (${royalParty.thanksCount ?? 1})` : '发 ty!! 领谢礼'}
          </button>
        </div>
      `;
      return;
    }

    if (boss.active) {
      const hpPct = (boss.hp / Math.max(1, boss.maxHp)) * 100;
      this.priorityWrapEl.innerHTML = `
        ${trialBadgeHtml}${voucherBadgesHtml}
        <button type="button" class="hud-boss-btn" data-boss-action="1">
          <span class="hud-boss-fill" style="width:${hpPct.toFixed(1)}%;"></span>
          <span class="hud-boss-text rbx-stroke-sm">
            大嘴 Boss ${formatCompactNumber(boss.hp)}/${formatCompactNumber(boss.maxHp)} (${boss.participantsCount}人 · ${formatCountdown(boss.remainingSec)})
          </span>
        </button>
      `;
      return;
    }

    const isPopGoal = snapshot.nextGoal.actionType === 'pop';
    const isActionGoal =
      snapshot.nextGoal.actionType === 'upgrade_snowball' ||
      snapshot.nextGoal.actionType === 'upgrade_tree' ||
      snapshot.nextGoal.actionType === 'rebirth' ||
      snapshot.nextGoal.actionType === 'unlock_world';
    const goalCls = isPopGoal ? 'is-pop' : isActionGoal ? 'is-actionable' : '';

    this.priorityWrapEl.innerHTML = `
      ${trialBadgeHtml}${voucherBadgesHtml}
      <button type="button" class="hud-next-goal-btn ${goalCls}" data-next-goal-btn="1">
        <span class="hud-next-goal-text">目标：${safeText(snapshot.nextGoal.text)}</span>
      </button>
      <button type="button" class="hud-boss-btn hud-boss-standby" data-boss-action="1" title="点击前往东翼广场召唤或参战 Boss">
        <span class="hud-boss-fill" style="width:${Math.max(0, Math.min(100, ((480 - boss.nextSpawnInSec) / 480) * 100)).toFixed(1)}%;"></span>
        <span class="hud-boss-text rbx-stroke-sm">Boss ${formatCountdown(boss.nextSpawnInSec)}后降临</span>
      </button>
    `;
  }

  private updateDockBadges(snapshot: GameStateSnapshot): void {
    if (snapshot.mergeableGroupCount > 0) {
      this.petsBadgeEl.style.display = 'inline-flex';
      setTextIfChanged(this.petsBadgeEl, `${snapshot.mergeableGroupCount}`);
    } else {
      this.petsBadgeEl.style.display = 'none';
    }

    if (!snapshot.save.starterPackPurchased) {
      this.shopBadgeEl.style.display = 'inline-flex';
      setTextIfChanged(this.shopBadgeEl, '49R$');
    } else {
      this.shopBadgeEl.style.display = 'none';
    }

    this.upgradesBadgeEl.style.display = snapshot.hasUpgradeableAction ? 'inline-flex' : 'none';

    if (snapshot.claimableQuestCount > 0) {
      this.questsBadgeEl.style.display = 'inline-flex';
      setTextIfChanged(this.questsBadgeEl, `${snapshot.claimableQuestCount}`);
    } else {
      this.questsBadgeEl.style.display = 'none';
    }

    if (snapshot.calendar.canClaimToday) {
      this.calendarBadgeEl.style.display = 'inline-flex';
      setTextIfChanged(this.calendarBadgeEl, '!');
    } else {
      this.calendarBadgeEl.style.display = 'none';
    }

    const live = snapshot.liveops;
    if (live) {
      if (live.claimablePlaytimeCount > 0) {
        this.playtimeBadgeEl.style.display = 'inline-flex';
        setTextIfChanged(this.playtimeBadgeEl, `${live.claimablePlaytimeCount}`);
      } else {
        this.playtimeBadgeEl.style.display = 'none';
      }

      if (live.freeSpinCooldownSec <= 0) {
        this.wheelBadgeEl.style.display = 'inline-flex';
        setTextIfChanged(this.wheelBadgeEl, 'FREE');
      } else if (live.spinTickets > 0) {
        this.wheelBadgeEl.style.display = 'inline-flex';
        setTextIfChanged(this.wheelBadgeEl, `${live.spinTickets}`);
      } else {
        this.wheelBadgeEl.style.display = 'none';
      }
    }
  }

  private updateDiscoveryBanner(
    discovery: DiscoveryHighlightEvent | undefined,
    hasEnteredGame: boolean
  ): void {
    if (!hasEnteredGame || !discovery) {
      this.discoveryBannerEl.classList.add('is-hidden');
      return;
    }

    if (discovery.id === this.lastDiscoveryId) return;
    this.lastDiscoveryId = discovery.id;

    const rarity = RARITY_COLORS[discovery.rarity];
    const mut = MUTATION_CONFIGS[discovery.mutation];

    this.discoveryBannerEl.innerHTML = `
      <div class="discovery-avatar">${getPetPortraitHtml(discovery.speciesId)}</div>
      <div style="min-width:0;flex:1;">
        <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;">
          ${discovery.isNewCodex ? '<span class="rbx-tag" style="background:#fde047;color:#92400e;">NEW 图鉴收录</span>' : ''}
          <span class="rbx-tag" style="background:${rarity.color};color:${rarity.ink};">${escapeHtml(rarity.label)}</span>
          <span class="rbx-tag" style="background:#e9d5ff;color:#581c87;">${escapeHtml(mut.label)}</span>
        </div>
        <div style="font-size:14px;font-weight:900;color:#92400e;margin-top:2px;">
          捕获高光神兽：${safeText(discovery.displayName)}!
        </div>
      </div>
      <button type="button" class="discovery-close-btn" data-dismiss-discovery="1">${UI_ICONS.closeX}</button>
    `;

    this.discoveryBannerEl.classList.remove('is-hidden');
    this.discoveryBannerEl
      .querySelector('[data-dismiss-discovery]')
      ?.addEventListener('click', () => {
        this.discoveryBannerEl.classList.add('is-hidden');
        this.options.callbacks.onDismissDiscovery();
      });

    if (this.discoveryTimer !== null) window.clearTimeout(this.discoveryTimer);
    this.discoveryTimer = window.setTimeout(() => {
      this.discoveryBannerEl.classList.add('is-hidden');
      this.options.callbacks.onDismissDiscovery();
    }, 3200);
  }

  private updateEggRevealBanner(
    reveal: MysteryEggRevealEvent | null | undefined,
    hasEnteredGame: boolean
  ): void {
    if (!hasEnteredGame || !reveal) {
      return;
    }

    if (reveal.id === this.lastEggRevealId) return;
    this.lastEggRevealId = reveal.id;

    const rarity = RARITY_COLORS[reveal.rarity];
    const mut = MUTATION_CONFIGS[reveal.mutation];

    this.eggRevealBannerEl.style.borderColor = rarity.ink;
    this.eggRevealBannerEl.innerHTML = `
      <div class="egg-reveal-avatar" style="border-color:${escapeHtml(rarity.ink)};background:${escapeHtml(rarity.color)};">
        ${getPetPortraitHtml(reveal.speciesId)}
      </div>
      <div style="min-width:0;flex:1;">
        <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;">
          <span class="rbx-tag" style="background:#fef08a;color:#92400e;">金蛋破壳!</span>
          ${reveal.isNewDiscovery ? '<span class="rbx-tag" style="background:#bbf7d0;color:#166534;">NEW 图鉴</span>' : ''}
          <span class="rbx-tag" style="background:${escapeHtml(rarity.color)};color:${escapeHtml(rarity.ink)};">${escapeHtml(rarity.label)}</span>
          <span class="rbx-tag" style="background:#e9d5ff;color:#581c87;">${escapeHtml(mut.label)}</span>
        </div>
        <div style="font-size:14px;font-weight:900;color:#075985;margin-top:2px;">
          开出：${safeText(reveal.displayName)} · +${formatCompactNumber(reveal.coinsBonus)} 金币!
        </div>
      </div>
      <button type="button" class="discovery-close-btn" data-dismiss-egg-reveal="1">${UI_ICONS.closeX}</button>
    `;

    this.eggRevealBannerEl.classList.remove('is-hidden');
    this.eggRevealBannerEl
      .querySelector('[data-dismiss-egg-reveal]')
      ?.addEventListener('click', () => {
        this.eggRevealBannerEl.classList.add('is-hidden');
      });

    if (this.eggRevealTimer !== null) window.clearTimeout(this.eggRevealTimer);
    this.eggRevealTimer = window.setTimeout(() => {
      this.eggRevealBannerEl.classList.add('is-hidden');
    }, 2900);
  }
}
