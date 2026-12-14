import type {
  CashoutRewardSummary,
  GameStateSnapshot,
  ModalId,
  ShopTabId,
  UIActionCallbacks,
  UpgradeTabId,
} from '../shared/types';
import { CalendarModal } from './CalendarModal';
import { CashoutRewardModal } from './CashoutRewardModal';
import { ChatFeed } from './ChatFeed';
import { CodesModal } from './CodesModal';
import { HUD } from './HUD';
import { MobileControls, type JoystickVector } from './MobileControls';
import { NeighborInspectModal } from './NeighborInspectModal';
import { PetsModal } from './PetsModal';
import { PlaytimeModal } from './PlaytimeModal';
import { QuestsModal } from './QuestsModal';
import { SettingsModal } from './SettingsModal';
import { ShopModal } from './ShopModal';
import { StartOverlay } from './StartOverlay';
import { TutorialBanner } from './TutorialBanner';
import { escapeHtml, formatCompactNumber, safeText, UI_ICONS } from './uiUtils';
import { UpgradeModal } from './UpgradeModal';
import { WheelModal } from './WheelModal';
import { WorldModal } from './WorldModal';

export type ToastTone = 'info' | 'success' | 'warn' | 'error';

export class UIManager {
  public readonly hud: HUD;
  public readonly chatFeed: ChatFeed;
  public readonly mobileControls: MobileControls;
  public readonly startOverlay: StartOverlay;
  public readonly tutorialBanner: TutorialBanner;

  private readonly shopModal: ShopModal;
  private readonly petsModal: PetsModal;
  private readonly worldModal: WorldModal;
  private readonly upgradeModal: UpgradeModal;
  private readonly questsModal: QuestsModal;
  private readonly calendarModal: CalendarModal;
  private readonly settingsModal: SettingsModal;
  private readonly neighborInspectModal: NeighborInspectModal;
  private readonly playtimeModal: PlaytimeModal;
  private readonly wheelModal: WheelModal;
  private readonly codesModal: CodesModal;
  private readonly cashoutRewardModal: CashoutRewardModal;

  private readonly middleLayerEl: HTMLElement;
  private readonly leftColEl: HTMLElement;
  private readonly modalBackdropEl: HTMLElement;
  private readonly modalBoxEl: HTMLElement;
  private readonly toastStackEl: HTMLElement;
  private readonly easterEggBannerEl: HTMLElement;

  private activeModal: ModalId = 'none';
  private latestSnapshot: GameStateSnapshot | null = null;
  private lastHudUpdateMs = 0;
  private lastModalUpdateMs = 0;
  private autoShownOfflinePinata = false;
  private autoShownStarterOffer = false;
  private bossRewardInfo: { coins: number; contributionPct: number } | null = null;
  private cashoutRewardSummary: CashoutRewardSummary | null = null;
  private cashoutOpenedAtMs = 0;
  private inspectedNeighborId: string | null = null;
  private lastEasterEggKey = '';
  private easterEggTimer: number | null = null;
  private disposed = false;

  private readonly handleKeyDown = (e: KeyboardEvent) => {
    if (this.chatFeed.isInputFocused()) return;
    if (this.latestSnapshot && !this.latestSnapshot.hasEnteredGame) return;
    if (this.activeModal === 'cashout_reward') {
      if (e.code === 'Space' || e.code === 'Enter' || e.key === 'Escape') {
        e.preventDefault();
        if (performance.now() - this.cashoutOpenedAtMs >= 350) {
          this.closeModal();
        }
      }
      return;
    }
    if (e.key === 'Escape' && this.activeModal !== 'none') {
      if (this.activeModal === 'starter_pack') {
        this.callbacks.onDismissStarterOffer();
      }
      this.closeModal();
      return;
    }
    if (this.activeModal === 'none') {
      if (e.code === 'KeyF') {
        this.callbacks.onToggleAutoRoll();
      } else if (e.code === 'KeyR') {
        this.callbacks.onRecallAndPop();
      } else if (
        e.code === 'KeyT' &&
        this.latestSnapshot &&
        this.latestSnapshot.canLaunchFrontline &&
        (!this.latestSnapshot.isOnFloatingIsland ||
          (this.latestSnapshot.hasPortableBeamAccess &&
            this.latestSnapshot.frontlineWorldId !== this.latestSnapshot.save.currentWorld))
      ) {
        this.callbacks.onLaunchFrontline?.(this.latestSnapshot.frontlineWorldId);
      } else if (
        e.code === 'KeyH' &&
        this.latestSnapshot?.isOnFloatingIsland &&
        this.latestSnapshot.hasPortableBeamAccess
      ) {
        this.callbacks.onReturnToHub?.();
      }
    }
  };

  constructor(
    private readonly rootEl: HTMLElement,
    private readonly callbacks: UIActionCallbacks
  ) {
    this.rootEl.innerHTML = '';

    const showToast = (msg: string, tone: ToastTone = 'info') => this.showToast(msg, tone);
    const closeModal = () => this.closeModal();

    const handleInspectNeighbor = (neighborId: string) => {
      this.openNeighborInspect(neighborId);
      callbacks.onInspectNeighbor?.(neighborId);
    };

    this.hud = new HUD({
      callbacks,
      onOpenModal: (modal, subTab) => this.openModal(modal, subTab),
      onInspectNeighbor: handleInspectNeighbor,
    });

    this.chatFeed = new ChatFeed((text) => callbacks.onSendChat(text));

    this.mobileControls = new MobileControls(
      callbacks,
      () => {
        if (this.latestSnapshot?.pendingOfflinePinata) {
          this.openModal('offline_pinata');
        }
      },
      handleInspectNeighbor
    );

    this.startOverlay = new StartOverlay(callbacks);
    this.tutorialBanner = new TutorialBanner(callbacks, () => this.openModal('upgrades', 'snowball'));

    this.shopModal = new ShopModal(callbacks, showToast, closeModal);
    this.petsModal = new PetsModal(callbacks, showToast, closeModal);
    this.worldModal = new WorldModal(callbacks, showToast, closeModal);
    this.upgradeModal = new UpgradeModal(callbacks, showToast, closeModal);
    this.questsModal = new QuestsModal(callbacks, showToast, closeModal);
    this.calendarModal = new CalendarModal(callbacks, showToast, closeModal);
    this.settingsModal = new SettingsModal(callbacks, showToast, closeModal);
    this.neighborInspectModal = new NeighborInspectModal(callbacks, closeModal);
    this.playtimeModal = new PlaytimeModal(callbacks, showToast, closeModal);
    this.wheelModal = new WheelModal(callbacks, showToast, closeModal, () => {
      this.openModal('shop', 'passes');
    });
    this.codesModal = new CodesModal(callbacks, showToast, closeModal);
    this.cashoutRewardModal = new CashoutRewardModal(closeModal, () => {
      this.openUpgradeModal('snowball');
    });

    // 组装 HUD 层次结构
    this.middleLayerEl = document.createElement('div');
    this.middleLayerEl.className = 'hud-middle-layer';

    this.leftColEl = document.createElement('div');
    this.leftColEl.className = 'hud-left-col';
    this.leftColEl.appendChild(this.chatFeed.el);
    this.leftColEl.appendChild(this.hud.dockEl);

    this.middleLayerEl.appendChild(this.leftColEl);
    this.middleLayerEl.appendChild(this.hud.rightEl);

    this.rootEl.appendChild(this.hud.feverVignetteEl);
    this.rootEl.appendChild(this.hud.topEl);
    this.rootEl.appendChild(this.hud.discoveryBannerEl);
    this.rootEl.appendChild(this.hud.eggRevealBannerEl);
    this.rootEl.appendChild(this.middleLayerEl);
    this.rootEl.appendChild(this.mobileControls.el);
    this.rootEl.appendChild(this.tutorialBanner.el);
    this.rootEl.appendChild(this.startOverlay.el);

    // 弹窗背景与容器
    this.modalBackdropEl = document.createElement('div');
    this.modalBackdropEl.className = 'modal-backdrop is-hidden';
    this.modalBoxEl = document.createElement('div');
    this.modalBoxEl.className = 'rbx-modal';
    this.modalBackdropEl.appendChild(this.modalBoxEl);
    this.rootEl.appendChild(this.modalBackdropEl);

    this.modalBackdropEl.addEventListener('click', (e) => {
      if (e.target === this.modalBackdropEl) {
        if (this.activeModal === 'starter_pack') {
          this.callbacks.onDismissStarterOffer();
        }
        this.closeModal();
      }
    });

    this.modalBoxEl.addEventListener('rbx-rerender-modal', () => {
      if (this.latestSnapshot) {
        this.renderActiveModal(this.latestSnapshot, true);
      }
    });

    this.toastStackEl = document.createElement('div');
    this.toastStackEl.className = 'toast-stack';
    this.rootEl.appendChild(this.toastStackEl);

    this.easterEggBannerEl = document.createElement('div');
    this.easterEggBannerEl.className = 'easter-egg-banner is-hidden';
    this.rootEl.appendChild(this.easterEggBannerEl);

    window.addEventListener('keydown', this.handleKeyDown);
  }

  /**
   * 统一接收高频状态快照（内部节流 + 差量 DOM 更新，确保 60 FPS 丝滑不掉帧）
   */
  public update(snapshot: GameStateSnapshot): void {
    if (this.disposed) return;
    this.latestSnapshot = snapshot;
    this.startOverlay.update(snapshot);

    const now = performance.now();
    if (now - this.lastHudUpdateMs >= 50) {
      this.lastHudUpdateMs = now;
      this.hud.update(snapshot);
      this.chatFeed.update(snapshot.chatMessages);
      this.mobileControls.update(snapshot);
      this.tutorialBanner.update(snapshot, this.isModalOpen());
      this.updateEasterEggBanner(snapshot);
    }

    // 仅在玩家点击正式进入游戏且当前无弹窗时，温和触发离线皮纳塔或 49 R$ 首充弹窗（绝不撞车）
    if (snapshot.hasEnteredGame && this.activeModal === 'none') {
      if (
        !this.autoShownOfflinePinata &&
        snapshot.pendingOfflinePinata &&
        snapshot.pendingOfflinePinata.accumulatedCoins > 0
      ) {
        this.autoShownOfflinePinata = true;
        this.openModal('offline_pinata');
      } else if (
        !this.autoShownStarterOffer &&
        snapshot.pendingStarterOffer &&
        !snapshot.save.starterPackPurchased &&
        !snapshot.save.starterOfferShown &&
        !snapshot.pendingOfflinePinata
      ) {
        this.autoShownStarterOffer = true;
        this.openModal('starter_pack');
      }
    }

    if (this.activeModal !== 'none' && now - this.lastModalUpdateMs >= 120) {
      this.lastModalUpdateMs = now;
      this.renderActiveModal(snapshot, false);
    }
  }

  public openModal(modalId: ModalId, subTab?: ShopTabId | UpgradeTabId | string): void {
    if (modalId === 'none') {
      this.closeModal();
      return;
    }
    this.activeModal = modalId;
    if (
      modalId === 'shop' &&
      (subTab === 'prestige' || subTab === 'passes' || subTab === 'events' || subTab === 'starter')
    ) {
      this.shopModal.setTab(subTab);
    }
    if (
      modalId === 'upgrades' &&
      (subTab === 'snowball' || subTab === 'stamina' || subTab === 'tree')
    ) {
      this.upgradeModal.setTab(subTab);
    }
    if (modalId === 'inspect_neighbor' && typeof subTab === 'string') {
      this.inspectedNeighborId = subTab;
      this.neighborInspectModal.resetSignature();
    }

    const isCompact =
      modalId === 'starter_pack' ||
      modalId === 'offline_pinata' ||
      modalId === 'boss_reward' ||
      modalId === 'cashout_reward' ||
      modalId === 'codes';
    this.modalBoxEl.classList.toggle('rbx-modal--compact', isCompact);
    this.modalBackdropEl.classList.remove('is-hidden');

    if (this.latestSnapshot) {
      this.tutorialBanner.update(this.latestSnapshot, true);
      this.renderActiveModal(this.latestSnapshot, true);
    }
  }

  public openUpgradeModal(tab: UpgradeTabId = 'snowball'): void {
    this.openModal('upgrades', tab);
  }

  public openNeighborInspect(neighborId: string): void {
    this.inspectedNeighborId = neighborId;
    this.neighborInspectModal.resetSignature();
    this.openModal('inspect_neighbor');
  }

  public setNearbyNeighborInspect(
    neighbor: { id: string; displayName: string; petCount: number } | null
  ): void {
    this.mobileControls.setNearbyNeighborInspect(neighbor);
  }

  public closeModal(): void {
    this.activeModal = 'none';
    this.modalBackdropEl.classList.add('is-hidden');
    if (this.latestSnapshot) {
      this.tutorialBanner.update(this.latestSnapshot, false);
    }
  }

  public isModalOpen(): boolean {
    return this.activeModal !== 'none';
  }

  public isChatFocused(): boolean {
    return this.chatFeed.isInputFocused();
  }

  public getMoveVector(): JoystickVector {
    return this.mobileControls.getVector();
  }

  public setJoystickListener(listener: ((vec: JoystickVector) => void) | null): void {
    this.mobileControls.setJoystickListener(listener);
  }

  public showBossReward(coinsEarned: number, contributionPct: number): void {
    this.bossRewardInfo = { coins: coinsEarned, contributionPct };
    this.openModal('boss_reward');
  }

  public openCashoutReward(summary: CashoutRewardSummary): void {
    this.cashoutRewardSummary = summary;
    this.cashoutOpenedAtMs = performance.now();
    this.openModal('cashout_reward');
  }

  public showToast(message: string, tone: ToastTone = 'info'): void {
    const item = document.createElement('div');
    item.className = `toast-item toast-item--${tone}`;
    item.textContent = message;
    this.toastStackEl.appendChild(item);

    while (this.toastStackEl.children.length > 3) {
      this.toastStackEl.firstElementChild?.remove();
    }

    window.setTimeout(() => {
      item.remove();
    }, 2400);
  }

  private renderActiveModal(snapshot: GameStateSnapshot, force: boolean): void {
    switch (this.activeModal) {
      case 'shop':
        this.shopModal.render(this.modalBoxEl, snapshot, force);
        break;
      case 'pets':
        this.petsModal.render(this.modalBoxEl, snapshot, force);
        break;
      case 'worlds':
        this.worldModal.render(this.modalBoxEl, snapshot, force);
        break;
      case 'upgrades':
        this.upgradeModal.render(this.modalBoxEl, snapshot, force);
        break;
      case 'quests':
        this.questsModal.render(this.modalBoxEl, snapshot, force);
        break;
      case 'calendar':
        this.calendarModal.render(this.modalBoxEl, snapshot, force);
        break;
      case 'settings':
        this.settingsModal.render(this.modalBoxEl, snapshot, force);
        break;
      case 'playtime':
        this.playtimeModal.render(this.modalBoxEl, snapshot, force);
        break;
      case 'wheel':
        this.wheelModal.render(this.modalBoxEl, snapshot, force);
        break;
      case 'codes':
        this.codesModal.render(this.modalBoxEl, snapshot, force);
        break;
      case 'leaderboard':
        this.hud.leaderboard.renderModal(this.modalBoxEl, snapshot, force);
        break;
      case 'inspect_neighbor':
        if (this.inspectedNeighborId) {
          this.neighborInspectModal.render(this.modalBoxEl, snapshot, this.inspectedNeighborId, force);
        } else {
          this.closeModal();
        }
        break;
      case 'starter_pack':
        if (force) {
          this.shopModal.renderStandaloneStarterModal(this.modalBoxEl, snapshot);
        }
        break;
      case 'offline_pinata':
        if (force && snapshot.pendingOfflinePinata) {
          this.shopModal.renderOfflinePinataModal(this.modalBoxEl, snapshot.pendingOfflinePinata);
        } else if (!snapshot.pendingOfflinePinata) {
          this.closeModal();
        }
        break;
      case 'boss_reward':
        if (force && this.bossRewardInfo) {
          this.renderBossRewardModal(this.bossRewardInfo.coins, this.bossRewardInfo.contributionPct);
        }
        break;
      case 'cashout_reward':
        if (force && this.cashoutRewardSummary) {
          this.cashoutRewardModal.render(this.modalBoxEl, this.cashoutRewardSummary);
        }
        break;
      default:
        break;
    }
  }

  private renderBossRewardModal(coins: number, contributionPct: number): void {
    this.modalBoxEl.innerHTML = `
      <div class="modal-header modal-header--purple">
        <div>
          <h2 class="modal-title rbx-stroke-sm">${UI_ICONS.trophy} 广场大嘴 Boss 已被全房合爆！</h2>
          <div class="modal-subtitle">全服礼盒雨降临，按你的撞击贡献分红！</div>
        </div>
        <button type="button" class="modal-close-btn" data-close="1">${UI_ICONS.closeX}</button>
      </div>
      <div class="modal-body">
        <div class="hero-showcase">
          <div class="hero-icon-wrap">${UI_ICONS.trophy}${UI_ICONS.coinLg}</div>
          <div style="font-size:14px;color:#475569;">
            本轮你的撞击贡献度：<b>${escapeHtml(contributionPct.toFixed(1))}%</b>
          </div>
          <div class="hero-number">+${formatCompactNumber(coins)} Coins</div>
          <button type="button" class="rbx-btn rbx-btn--gold" data-close="1">太爽了！继续开滚！</button>
        </div>
      </div>
    `;

    this.modalBoxEl.querySelectorAll('[data-close]').forEach((el) => {
      el.addEventListener('click', () => this.closeModal());
    });
  }

  private updateEasterEggBanner(snapshot: GameStateSnapshot): void {
    const eggs = snapshot.easterEggs;
    const ev = eggs?.lastTriggeredEgg;
    if (!snapshot.hasEnteredGame || !ev) {
      this.easterEggBannerEl.classList.add('is-hidden');
      return;
    }

    const key = `${ev.id}:${ev.timestamp}`;
    if (key === this.lastEasterEggKey) return;
    this.lastEasterEggKey = key;

    const foundCount = eggs.discoveredIds.length;
    const totalCount = eggs.totalCount;
    const bigHeadTag =
      eggs.bigHeadRemainingSec > 0
        ? `<span class="rbx-tag" style="background:#fecdd3;color:#9f1239;">大头整活 ${Math.ceil(eggs.bigHeadRemainingSec)}s</span>`
        : '';

    this.easterEggBannerEl.style.borderColor = ev.accentColor;
    this.easterEggBannerEl.innerHTML = `
      <div class="easter-egg-icon-wrap" style="background:${escapeHtml(ev.accentColor)};">
        ${ev.id === 'egg_giant_duck' ? UI_ICONS.duck : UI_ICONS.egg}
      </div>
      <div style="min-width:0;flex:1;">
        <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;">
          ${ev.isFirstDiscovery ? '<span class="rbx-tag" style="background:#fde047;color:#92400e;">首次发现!</span>' : ''}
          <span class="rbx-tag" style="background:#e9d5ff;color:#581c87;">彩蛋 ${foundCount}/${totalCount}</span>
          ${bigHeadTag}
        </div>
        <div style="font-size:14px;font-weight:900;color:#075985;margin-top:2px;">
          ${safeText(ev.title)} — ${safeText(ev.punchline)}
        </div>
        <div style="font-size:11px;font-weight:900;color:#166534;">
          ${safeText(ev.rewardSummary)}
        </div>
      </div>
      <button type="button" class="discovery-close-btn" data-dismiss-egg="1">${UI_ICONS.closeX}</button>
    `;

    this.easterEggBannerEl.classList.remove('is-hidden');
    this.easterEggBannerEl.querySelector('[data-dismiss-egg]')?.addEventListener('click', () => {
      this.easterEggBannerEl.classList.add('is-hidden');
      this.callbacks.onDismissEasterEggBanner?.();
    });

    if (this.easterEggTimer !== null) window.clearTimeout(this.easterEggTimer);
    this.easterEggTimer = window.setTimeout(() => {
      this.easterEggBannerEl.classList.add('is-hidden');
      this.callbacks.onDismissEasterEggBanner?.();
    }, 3800);
  }

  public dispose(): void {
    this.disposed = true;
    if (this.easterEggTimer !== null) {
      window.clearTimeout(this.easterEggTimer);
      this.easterEggTimer = null;
    }
    window.removeEventListener('keydown', this.handleKeyDown);
    this.chatFeed.dispose();
    this.hud.leaderboard.dispose();
    this.rootEl.innerHTML = '';
  }
}
