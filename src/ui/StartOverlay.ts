import { AVATAR_PRESET_MAP, AVATAR_PRESETS } from '../config/liveops';
import type { AvatarPresetId, GameStateSnapshot, UIActionCallbacks } from '../shared/types';
import { escapeHtml, getAvatarBadgeSvg, UI_ICONS } from './uiUtils';

export class StartOverlay {
  public readonly el: HTMLElement;

  private selectedPresetId: AvatarPresetId = 'classic_santa';
  private draftName = 'Snowballer';
  private initializedFromSnapshot = false;
  private confirmedLocal = false;

  private previewAvatarEl: HTMLElement;
  private previewNameEl: HTMLElement;
  private previewTagEl: HTMLElement;
  private nameInputEl: HTMLInputElement;
  private presetsWrapEl: HTMLElement;
  private startBtnEl: HTMLButtonElement;

  constructor(private readonly callbacks: UIActionCallbacks) {
    this.el = document.createElement('div');
    this.el.className = 'start-overlay';
    this.el.innerHTML = `
      <div class="start-card">
        <div class="start-banner">
          <div style="font-size:12px;font-weight:900;letter-spacing:0.6px;opacity:0.95;">
            PUBLIC LAUNCH EDITION · 4 WORLDS
          </div>
          <h1 style="margin:4px 0 0;font-size:24px;font-weight:900;" class="rbx-stroke">
            滚雪球粘万兽！圣诞大冒险
          </h1>
          <div style="font-size:12px;font-weight:700;opacity:0.95;margin-top:4px;">
            定制你的专属节日雪球手形象与全服昵称，即刻进服开启暴富之旅！
          </div>
        </div>
        <div class="start-body">
          <div class="start-preview-box">
            <div data-el="preview-avatar"></div>
            <div style="flex:1;min-width:190px;display:flex;flex-direction:column;gap:6px;">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <span style="font-size:18px;font-weight:900;color:#075985;" data-el="preview-name">Snowballer</span>
                <span class="rbx-tag" style="background:#fef08a;color:#92400e;" data-el="preview-tag">经典圣诞红帽</span>
              </div>
              <label style="font-size:12px;font-weight:900;color:#475569;">
                全服显示昵称（限 16 字，同步至排行榜、底座牌匾与聊天框）
              </label>
              <input
                type="text"
                class="start-name-input"
                maxlength="16"
                value="Snowballer"
                placeholder="输入你的游戏昵称..."
                data-el="name-input"
              />
            </div>
          </div>

          <div>
            <div style="font-size:13px;font-weight:900;color:#075985;margin-bottom:8px;">
              选择 6 套节日外观涂装：
            </div>
            <div class="start-presets-grid" data-el="presets"></div>
          </div>

          <div class="rbx-section-bar" style="background:#f0fdf4;border-color:#16a34a;">
            <span style="font-size:12px;font-weight:900;color:#166534;display:inline-flex;align-items:center;gap:6px;">
              ${UI_ICONS.check} 开局即送 1 次免费幸运大转盘 + 3 瓶 5 分钟双倍增益药水！
            </span>
          </div>

          <button type="button" class="rbx-btn rbx-btn--green" style="width:100%;min-height:54px;font-size:18px;" data-el="start-btn">
            ${UI_ICONS.snowball} 开始滚雪球！
          </button>
        </div>
      </div>
    `;

    this.previewAvatarEl = this.el.querySelector('[data-el="preview-avatar"]')!;
    this.previewNameEl = this.el.querySelector('[data-el="preview-name"]')!;
    this.previewTagEl = this.el.querySelector('[data-el="preview-tag"]')!;
    this.nameInputEl = this.el.querySelector('[data-el="name-input"]')!;
    this.presetsWrapEl = this.el.querySelector('[data-el="presets"]')!;
    this.startBtnEl = this.el.querySelector('[data-el="start-btn"]')!;

    this.nameInputEl.addEventListener('keydown', (e) => e.stopPropagation());
    this.nameInputEl.addEventListener('input', () => {
      this.draftName = this.nameInputEl.value.trim() || 'Snowballer';
      this.previewNameEl.textContent = this.draftName;
    });

    this.startBtnEl.addEventListener('click', () => {
      const cleaned = this.nameInputEl.value.trim().slice(0, 16) || 'Snowballer';
      this.confirmedLocal = true;
      this.el.classList.add('is-hidden');
      this.callbacks.onConfirmStartProfile(cleaned, this.selectedPresetId);
    });

    this.renderPresets();
    this.updatePreview();
  }

  public update(snapshot: GameStateSnapshot): void {
    if (!this.initializedFromSnapshot) {
      this.initializedFromSnapshot = true;
      if (snapshot.playerName) {
        this.draftName = snapshot.playerName;
        this.nameInputEl.value = snapshot.playerName;
      }
      if (snapshot.avatarPresetId && AVATAR_PRESET_MAP[snapshot.avatarPresetId]) {
        this.selectedPresetId = snapshot.avatarPresetId;
      }
      this.renderPresets();
      this.updatePreview();
    }

    const shouldHide = this.confirmedLocal || snapshot.hasEnteredGame;
    this.el.classList.toggle('is-hidden', shouldHide);
  }

  private renderPresets(): void {
    this.presetsWrapEl.innerHTML = AVATAR_PRESETS.map((preset) => {
      const selected = preset.id === this.selectedPresetId;
      return `
        <button
          type="button"
          class="start-preset-btn ${selected ? 'is-selected' : ''}"
          data-preset-id="${escapeHtml(preset.id)}"
        >
          ${getAvatarBadgeSvg(preset, 'rbx-avatar-svg')}
          <div>
            <div>${escapeHtml(preset.name)}</div>
            <div style="font-size:10px;opacity:0.75;">${escapeHtml(preset.badgeText)}</div>
          </div>
        </button>
      `;
    }).join('');

    this.presetsWrapEl.querySelectorAll<HTMLButtonElement>('[data-preset-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.presetId as AvatarPresetId;
        if (pid && AVATAR_PRESET_MAP[pid]) {
          this.selectedPresetId = pid;
          this.renderPresets();
          this.updatePreview();
        }
      });
    });
  }

  private updatePreview(): void {
    const preset = AVATAR_PRESET_MAP[this.selectedPresetId] ?? AVATAR_PRESETS[0]!;
    this.previewAvatarEl.innerHTML = getAvatarBadgeSvg(preset, 'rbx-avatar-svg rbx-avatar-svg--lg');
    this.previewNameEl.textContent = this.draftName;
    this.previewTagEl.textContent = preset.name;
  }
}
