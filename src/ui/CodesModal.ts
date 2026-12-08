import { REDEEM_CODES_CONFIG } from '../config/liveops';
import type { GameStateSnapshot, UIActionCallbacks } from '../shared/types';
import { escapeHtml, safeText, UI_ICONS } from './uiUtils';

export class CodesModal {
  private lastSig = '';
  private feedback: { ok: boolean; text: string } | null = null;
  private draftCode = '';

  constructor(
    private readonly callbacks: UIActionCallbacks,
    private readonly onToast: (msg: string, tone?: 'info' | 'success' | 'warn' | 'error') => void,
    private readonly onCloseModal: () => void
  ) {}

  public resetSignature(): void {
    this.lastSig = '';
  }

  public render(containerEl: HTMLElement, snapshot: GameStateSnapshot, force = false): void {
    const redeemed = snapshot.liveops.redeemedCodes;
    const sig = [
      redeemed.join(','),
      this.feedback ? `${this.feedback.ok ? 1 : 0}:${this.feedback.text}` : '',
    ].join('|');

    if (!force && sig === this.lastSig) return;
    this.lastSig = sig;

    const codeCardsHtml = REDEEM_CODES_CONFIG.map((cfg) => {
      const isUsed = redeemed.includes(cfg.code.toUpperCase());
      return `
        <div class="rbx-card ${isUsed ? 'is-equipped' : ''}">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
            <span class="rbx-tag" style="background:#e9d5ff;color:#581c87;font-size:12px;">
              ${escapeHtml(cfg.code)}
            </span>
            <span style="font-size:11px;font-weight:900;color:${isUsed ? '#166534' : '#92400e'};">
              ${isUsed ? '已兑换' : '可兑换'}
            </span>
          </div>
          <div style="font-size:13px;font-weight:900;color:#075985;">${safeText(cfg.label)}</div>
          <div style="font-size:11px;color:#475569;line-height:1.35;">${safeText(cfg.rewardSummary)}</div>
          <button
            type="button"
            class="code-chip-btn"
            data-fill-code="${escapeHtml(cfg.code)}"
            ${isUsed ? 'disabled' : ''}
          >
            ${isUsed ? '已完成兑换' : `一键填入 ${escapeHtml(cfg.code)}`}
          </button>
        </div>
      `;
    }).join('');

    containerEl.innerHTML = `
      <div class="modal-header modal-header--purple">
        <div>
          <h2 class="modal-title rbx-stroke-sm">${UI_ICONS.codes} 节日礼包码兑换中心</h2>
          <div class="modal-subtitle">
            已兑换 ${redeemed.length} / ${REDEEM_CODES_CONFIG.length} 枚正式版专属福利码（大小写不敏感）
          </div>
        </div>
        <button type="button" class="modal-close-btn" data-close="1">${UI_ICONS.closeX}</button>
      </div>
      <div class="modal-body">
        <form class="rbx-section-bar" data-el="code-form" style="flex-direction:column;align-items:stretch;">
          <div class="code-input-row">
            <input
              type="text"
              class="code-input"
              maxlength="20"
              value="${escapeHtml(this.draftCode)}"
              placeholder="输入或下方点选礼包码，例如 XMAS2026"
              data-el="code-input"
            />
            <button type="submit" class="rbx-btn rbx-btn--green">立即兑换</button>
          </div>
          ${
            this.feedback
              ? `<div style="font-size:12px;font-weight:900;color:${this.feedback.ok ? '#166534' : '#9f1239'};padding-top:4px;">
                  ${safeText(this.feedback.text)}
                </div>`
              : ''
          }
        </form>

        <div class="card-grid card-grid--two-col">${codeCardsHtml}</div>
      </div>
    `;

    this.bindEvents(containerEl);
  }

  private bindEvents(containerEl: HTMLElement): void {
    containerEl.querySelector('[data-close]')?.addEventListener('click', () => this.onCloseModal());

    const inputEl = containerEl.querySelector<HTMLInputElement>('[data-el="code-input"]');
    inputEl?.addEventListener('keydown', (e) => e.stopPropagation());
    inputEl?.addEventListener('input', () => {
      this.draftCode = inputEl.value;
    });

    containerEl.querySelector('[data-el="code-form"]')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const code = (inputEl?.value ?? '').trim();
      if (!code) {
        this.feedback = { ok: false, text: '请先输入或点击下方福利码！' };
        this.lastSig = '';
        containerEl.dispatchEvent(new CustomEvent('rbx-rerender-modal', { bubbles: true }));
        return;
      }
      const res = this.callbacks.onRedeemCode(code);
      this.feedback = {
        ok: res.ok,
        text: res.rewardSummary ? `${res.message}（${res.rewardSummary}）` : res.message,
      };
      if (res.ok) this.draftCode = '';
      this.onToast(res.message, res.ok ? 'success' : 'warn');
      this.lastSig = '';
      containerEl.dispatchEvent(new CustomEvent('rbx-rerender-modal', { bubbles: true }));
    });

    containerEl.querySelectorAll<HTMLElement>('[data-fill-code]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const code = btn.dataset.fillCode ?? '';
        this.draftCode = code;
        if (inputEl) {
          inputEl.value = code;
          inputEl.focus();
        }
      });
    });
  }
}
