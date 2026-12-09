import type {
  GameSettings,
  GameStateSnapshot,
  ParticlesQuality,
  RarityTier,
  UIActionCallbacks,
} from '../shared/types';
import { escapeHtml, RARITY_COLORS, UI_ICONS } from './uiUtils';

export class SettingsModal {
  private lastSig = '';
  private confirmResetArmed = false;

  constructor(
    private readonly callbacks: UIActionCallbacks,
    private readonly onToast: (msg: string, tone?: 'info' | 'success' | 'warn' | 'error') => void,
    private readonly onCloseModal: () => void
  ) {}

  public resetSignature(): void {
    this.lastSig = '';
    this.confirmResetArmed = false;
  }

  public render(containerEl: HTMLElement, snapshot: GameStateSnapshot, force = false): void {
    const s = snapshot.save.settings;
    const sig = [
      Math.round(s.bgmVolume * 100),
      Math.round(s.sfxVolume * 100),
      s.particlesQuality,
      s.showOtherBalls ? 1 : 0,
      s.autoMeltMaxRarity,
      snapshot.save.muted ? 1 : 0,
      this.confirmResetArmed ? 1 : 0,
    ].join('|');

    if (!force && sig === this.lastSig) return;
    this.lastSig = sig;

    const qualityOptions: { id: ParticlesQuality; label: string }[] = [
      { id: 'low', label: '流畅 Low' },
      { id: 'medium', label: '均衡 Med' },
      { id: 'high', label: '炫彩 High' },
    ];

    const rarityOptions: RarityTier[] = ['common', 'uncommon', 'rare', 'epic', 'legendary'];

    containerEl.innerHTML = `
      <div class="modal-header">
        <div>
          <h2 class="modal-title rbx-stroke-sm">${UI_ICONS.gear} 系统设置与画质调优</h2>
          <div class="modal-subtitle">实时生效：音量、粒子画质、同房他球显隐与 Auto-Melt 熔炼稀有度过滤</div>
        </div>
        <button type="button" class="modal-close-btn" data-close="1">${UI_ICONS.closeX}</button>
      </div>
      <div class="modal-body">
        <div class="setting-row">
          <div>
            <div style="font-size:14px;font-weight:900;color:#075985;">BGM 节日背景音乐音量</div>
            <div style="font-size:11px;color:#475569;">当前：<span data-el="bgm-pct">${Math.round(s.bgmVolume * 100)}%</span> ${snapshot.save.muted ? '(全局静音中)' : ''}</div>
          </div>
          <input
            type="range"
            class="setting-slider"
            min="0"
            max="100"
            value="${Math.round(s.bgmVolume * 100)}"
            data-setting-range="bgmVolume"
          />
        </div>

        <div class="setting-row">
          <div>
            <div style="font-size:14px;font-weight:900;color:#075985;">SFX Q弹音效音量</div>
            <div style="font-size:11px;color:#475569;">粘宠啵唧、碎冰、炸开烟花、铃铛与金币声效 (<span data-el="sfx-pct">${Math.round(s.sfxVolume * 100)}%</span>)</div>
          </div>
          <input
            type="range"
            class="setting-slider"
            min="0"
            max="100"
            value="${Math.round(s.sfxVolume * 100)}"
            data-setting-range="sfxVolume"
          />
        </div>

        <div class="setting-row">
          <div>
            <div style="font-size:14px;font-weight:900;color:#075985;">3D 粒子与天气特效画质</div>
            <div style="font-size:11px;color:#475569;">低配手机可切至 Low 稳跑 60 FPS</div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${qualityOptions
              .map(
                (opt) => `
                  <button
                    type="button"
                    class="rbx-btn rbx-btn--sm ${s.particlesQuality === opt.id ? 'rbx-btn--blue' : 'rbx-btn--dark'}"
                    data-quality="${opt.id}"
                  >
                    ${escapeHtml(opt.label)}
                  </button>`
              )
              .join('')}
          </div>
        </div>

        <div class="setting-row">
          <div>
            <div style="font-size:14px;font-weight:900;color:#075985;">显示其他玩家雪球 (5 名 AI 邻居)</div>
            <div style="font-size:11px;color:#475569;">关闭可获得最纯净的赛道视野（基地与排行榜不受影响）</div>
          </div>
          <button
            type="button"
            class="rbx-btn rbx-btn--sm ${s.showOtherBalls ? 'rbx-btn--green' : 'rbx-btn--dark'}"
            data-toggle-other-balls="1"
          >
            ${s.showOtherBalls ? '显示他人球' : '已隐藏他人球'}
          </button>
        </div>

        <div class="setting-row">
          <div>
            <div style="font-size:14px;font-weight:900;color:#075985;">Auto-Melt 自动熔炼最高稀有度</div>
            <div style="font-size:11px;color:#475569;">开启自动熔炼时，仅熔炼不超过所选稀有度的多余重复宠</div>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:5px;">
            ${rarityOptions
              .map((tier) => {
                const cfg = RARITY_COLORS[tier];
                const active = s.autoMeltMaxRarity === tier;
                return `
                  <button
                    type="button"
                    class="rbx-btn rbx-btn--sm ${active ? 'rbx-btn--gold' : 'rbx-btn--dark'}"
                    data-melt-rarity="${tier}"
                  >
                    ≤ ${escapeHtml(cfg.label)}
                  </button>`;
              })
              .join('')}
          </div>
        </div>

        <div class="setting-row">
          <div>
            <div style="font-size:14px;font-weight:900;color:#075985;">物理卡死脱困</div>
            <div style="font-size:11px;color:#475569;">若角色或雪球卡在地形边缘，可一键安全重置回广场出生点</div>
          </div>
          <button type="button" class="rbx-btn rbx-btn--sm rbx-btn--blue" data-unstuck-hub="1">
            卡死脱困 · 返回出生点
          </button>
        </div>

        <div class="setting-row" style="border-color:#d97706;background:#fffbeb;">
          <div>
            <div style="font-size:14px;font-weight:900;color:#92400e;">网页体验调试：一键解锁全 4 世界</div>
            <div style="font-size:11px;color:#475569;">立刻解锁 W1~W4 全部传送门，方便直接体验海岛、赛博宇宙与跨年烟花城！</div>
          </div>
          <button type="button" class="rbx-btn rbx-btn--sm rbx-btn--gold" data-unlock-all-preview="1">
            一键解锁全 4 世界
          </button>
        </div>

        <div class="setting-row" style="border-color:#e11d48;background:#fff1f2;">
          <div>
            <div style="font-size:14px;font-weight:900;color:#9f1239;">存档管理（重置游戏进度）</div>
            <div style="font-size:11px;color:#475569;">清空本地 localStorage 存档，从 W1 北极新手 1.0m 雪球重新开玩</div>
          </div>
          <button type="button" class="rbx-btn rbx-btn--sm rbx-btn--red" data-reset-save="1">
            ${this.confirmResetArmed ? `${UI_ICONS.warning} 再次点击确认清空!` : '重置本地存档'}
          </button>
        </div>
      </div>
    `;

    this.bindEvents(containerEl, s);
  }

  private bindEvents(containerEl: HTMLElement, current: GameSettings): void {
    containerEl.querySelector('[data-close]')?.addEventListener('click', () => this.onCloseModal());

    containerEl.querySelectorAll<HTMLInputElement>('[data-setting-range]').forEach((input) => {
      input.addEventListener('input', () => {
        const key = input.dataset.settingRange as 'bgmVolume' | 'sfxVolume';
        const val = Math.max(0, Math.min(1, Number(input.value) / 100));
        const label = containerEl.querySelector(
          key === 'bgmVolume' ? '[data-el="bgm-pct"]' : '[data-el="sfx-pct"]'
        );
        if (label) label.textContent = `${Math.round(val * 100)}%`;
        this.callbacks.onUpdateSettings({ [key]: val });
      });
    });

    containerEl.querySelectorAll<HTMLElement>('[data-quality]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const q = btn.dataset.quality as ParticlesQuality;
        this.callbacks.onUpdateSettings({ particlesQuality: q });
        this.onToast(`粒子画质已切换为 ${q.toUpperCase()}`, 'info');
      });
    });

    containerEl.querySelector('[data-toggle-other-balls]')?.addEventListener('click', () => {
      this.callbacks.onUpdateSettings({ showOtherBalls: !current.showOtherBalls });
    });

    containerEl.querySelectorAll<HTMLElement>('[data-melt-rarity]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tier = btn.dataset.meltRarity as RarityTier;
        this.callbacks.onUpdateSettings({ autoMeltMaxRarity: tier });
        this.onToast(`Auto-Melt 上限已设为 ≤ ${RARITY_COLORS[tier].label}`, 'info');
      });
    });

    containerEl.querySelector('[data-unstuck-hub]')?.addEventListener('click', () => {
      if (this.callbacks.onUnstuckToHub) {
        this.callbacks.onUnstuckToHub();
        this.onToast('已安全重置回广场出生点！', 'success');
        this.onCloseModal();
      } else {
        this.callbacks.onReturnToHub?.();
        this.onCloseModal();
      }
    });

    containerEl.querySelector('[data-unlock-all-preview]')?.addEventListener('click', () => {
      if (this.callbacks.onUnlockAllWorldsPreview) {
        this.callbacks.onUnlockAllWorldsPreview();
        this.onCloseModal();
      } else {
        this.onToast('全 4 世界预览解锁接口尚未连接', 'warn');
      }
    });

    containerEl.querySelector('[data-reset-save]')?.addEventListener('click', () => {
      if (!this.confirmResetArmed) {
        this.confirmResetArmed = true;
        this.lastSig = '';
        containerEl.dispatchEvent(new CustomEvent('rbx-rerender-modal', { bubbles: true }));
        this.onToast('再次点击重置按钮即可清空本地存档！', 'warn');
        return;
      }
      this.confirmResetArmed = false;
      this.callbacks.onResetSave();
      this.onToast('存档已重置，祝你新周目玩得开心！', 'info');
      this.onCloseModal();
    });
  }
}
