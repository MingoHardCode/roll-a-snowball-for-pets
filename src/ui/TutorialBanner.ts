import type { GameStateSnapshot, UIActionCallbacks } from '../shared/types';
import { setTextIfChanged, UI_ICONS } from './uiUtils';

type TutorialStep = 'food' | 'stick' | 'pop' | 'upgrade';

export class TutorialBanner {
  public readonly el: HTMLElement;

  private stepBadgeEl: HTMLElement;
  private textEl: HTMLElement;
  private actionBtnEl: HTMLButtonElement;
  private finishBtnEl: HTMLButtonElement;
  private skipBtnEl: HTMLButtonElement;

  private dismissed = false;
  private currentStep: TutorialStep = 'food';
  private lastVisible = false;

  constructor(
    private readonly callbacks: UIActionCallbacks,
    private readonly onOpenUpgrades: () => void
  ) {
    this.el = document.createElement('div');
    this.el.className = 'tutorial-banner is-hidden';
    this.el.innerHTML = `
      <div class="tutorial-head">
        <span class="tutorial-tag" data-el="step-badge">${UI_ICONS.snowball} 新手引导 1/4</span>
        <button type="button" class="tutorial-skip-btn" data-el="skip-btn">跳过</button>
      </div>
      <div class="tutorial-text" data-el="text">
        推着雪球吃掉地上的圣诞糖果，雪球就会越滚越大！
      </div>
      <div class="tutorial-actions">
        <button type="button" class="rbx-btn rbx-btn--sm rbx-btn--green" data-el="action-btn" style="display:none;">
          立刻回家炸宠 [R]
        </button>
        <button type="button" class="rbx-btn rbx-btn--sm rbx-btn--blue" data-el="finish-btn" style="display:none;">
          完成引导
        </button>
      </div>
    `;

    this.stepBadgeEl = this.el.querySelector('[data-el="step-badge"]')!;
    this.textEl = this.el.querySelector('[data-el="text"]')!;
    this.actionBtnEl = this.el.querySelector('[data-el="action-btn"]')!;
    this.finishBtnEl = this.el.querySelector('[data-el="finish-btn"]')!;
    this.skipBtnEl = this.el.querySelector('[data-el="skip-btn"]')!;

    this.skipBtnEl.addEventListener('click', () => {
      this.dismissed = true;
      this.el.classList.add('is-hidden');
    });

    this.finishBtnEl.addEventListener('click', () => {
      this.dismissed = true;
      this.el.classList.add('is-hidden');
    });

    this.actionBtnEl.addEventListener('click', () => {
      if (this.currentStep === 'pop') {
        this.callbacks.onRecallAndPop();
      } else if (this.currentStep === 'upgrade') {
        this.onOpenUpgrades();
      }
    });
  }

  public reset(): void {
    this.dismissed = false;
    this.currentStep = 'food';
  }

  public update(snapshot: GameStateSnapshot, isModalOpen: boolean): void {
    const up = snapshot.save.upgrades;
    const hasUpgraded =
      up.initialRadiusLevel + up.rollGrowthLevel + up.moveSpeedLevel > 0 ||
      snapshot.save.treeLevel > 0 ||
      snapshot.save.rebirthCount > 0;

    // 若玩家执行了重置存档（零升级/零炸宠/零金币），恢复引导可见
    if (
      !snapshot.save.firstPopCompleted &&
      !hasUpgraded &&
      snapshot.save.pets.length === 0 &&
      snapshot.save.coins === 0 &&
      snapshot.snowball.stuckPetCount === 0 &&
      snapshot.snowball.stuckFoodCount === 0
    ) {
      this.currentStep = 'food';
    }

    if (
      !snapshot.hasEnteredGame ||
      this.dismissed ||
      isModalOpen ||
      (snapshot.save.firstPopCompleted && hasUpgraded)
    ) {
      if (this.lastVisible) {
        this.lastVisible = false;
        this.el.classList.add('is-hidden');
      }
      return;
    }

    const { stuckFoodCount, diameter, stuckPetCount, maxStickCapacity } = snapshot.snowball;
    let step: TutorialStep = 'food';
    if (snapshot.save.firstPopCompleted) {
      step = 'upgrade';
    } else if (stuckPetCount >= 3 || stuckPetCount >= maxStickCapacity) {
      step = 'pop';
    } else if (stuckFoodCount >= 1 || diameter >= 1.35 || stuckPetCount >= 1) {
      step = 'stick';
    }

    this.currentStep = step;

    if (!this.lastVisible) {
      this.lastVisible = true;
      this.el.classList.remove('is-hidden');
    }

    if (step === 'food') {
      setTextIfChanged(this.stepBadgeEl, '新手引导 1/4 · 吃糖果变大');
      setTextIfChanged(
        this.textEl,
        '新手引导 1/4：推着雪球吃掉地上的圣诞糖果，雪球就会越滚越大！'
      );
      this.actionBtnEl.style.display = 'none';
      this.finishBtnEl.style.display = 'none';
    } else if (step === 'stick') {
      const clampedCount = Math.min(3, stuckPetCount);
      setTextIfChanged(this.stepBadgeEl, '新手引导 2/4 · 粘小动物');
      setTextIfChanged(
        this.textEl,
        `新手引导 2/4：继续滚过小动物，把它们粘到雪球上！（已粘 ${clampedCount}/3 只）`
      );
      this.actionBtnEl.style.display = 'none';
      this.finishBtnEl.style.display = 'none';
    } else if (step === 'pop') {
      setTextIfChanged(this.stepBadgeEl, '新手引导 3/4 · 回家炸宠');
      setTextIfChanged(
        this.textEl,
        '新手引导 3/4：粘够啦！按 R 键或点右下【回家炸宠】，立刻回基地圆盘炸开收钱！'
      );
      this.actionBtnEl.style.display = 'inline-flex';
      setTextIfChanged(this.actionBtnEl, '立刻回家炸宠 [R]');
      this.finishBtnEl.style.display = 'none';
    } else {
      setTextIfChanged(this.stepBadgeEl, '新手引导 4/4 · 升级闯世界');
      setTextIfChanged(
        this.textEl,
        '新手引导 4/4：太棒了！神兽已自动上展台每秒产钱！快去升级雪球/圣诞树，攒金币撞破北边 W2 大门！'
      );
      this.actionBtnEl.style.display = 'inline-flex';
      setTextIfChanged(this.actionBtnEl, '去升级强化');
      this.finishBtnEl.style.display = 'inline-flex';
    }
  }
}
