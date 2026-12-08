import { PRESTIGE_TIERS_CONFIG } from '../config/shop';
import type { ChatMessage } from '../shared/types';
import { escapeHtml, safeText, setTextIfChanged, UI_ICONS } from './uiUtils';

export class ChatFeed {
  public readonly el: HTMLElement;
  private messagesEl: HTMLElement;
  private inputEl: HTMLInputElement;
  private toggleBtnEl: HTMLElement;
  private lastMessagesSig = '';
  private userToggled = false;
  private readonly handleResize: () => void;

  constructor(private readonly onSendChat: (text: string) => void) {
    this.el = document.createElement('div');
    this.el.className = 'chat-panel';
    this.el.innerHTML = `
      <div class="chat-header" data-el="header">
        <span style="display:inline-flex;align-items:center;gap:5px;">${UI_ICONS.chat} 全服聊天室</span>
        <button type="button" class="chat-toggle-btn" data-el="toggle">隐藏</button>
      </div>
      <div class="chat-body">
        <div class="chat-messages" data-el="list"></div>
        <form class="chat-input-row" data-el="form">
          <input class="chat-input" type="text" maxlength="60" placeholder="按 Enter 聊天 / 刷 ty!!" data-el="input" />
          <button type="submit" class="chat-send-btn">发送</button>
        </form>
      </div>
    `;

    this.messagesEl = this.el.querySelector('[data-el="list"]')!;
    this.inputEl = this.el.querySelector('[data-el="input"]')!;
    this.toggleBtnEl = this.el.querySelector('[data-el="toggle"]')!;

    this.el.querySelector('[data-el="header"]')!.addEventListener('click', () => {
      this.userToggled = true;
      const collapsed = this.el.classList.toggle('is-collapsed');
      setTextIfChanged(this.toggleBtnEl, collapsed ? '展开' : '隐藏');
    });

    this.el.querySelector('[data-el="form"]')!.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = this.inputEl.value.trim();
      if (!text) return;
      this.onSendChat(text);
      this.inputEl.value = '';
      this.inputEl.blur();
    });

    this.inputEl.addEventListener('keydown', (e) => {
      e.stopPropagation();
    });

    this.handleResize = () => {
      if (this.userToggled) return;
      const shouldCollapse = window.innerWidth <= 860 || window.innerHeight <= 480;
      this.el.classList.toggle('is-collapsed', shouldCollapse);
      setTextIfChanged(this.toggleBtnEl, shouldCollapse ? '展开' : '隐藏');
    };
    this.handleResize();
    window.addEventListener('resize', this.handleResize);
  }

  public update(messages: ChatMessage[]): void {
    const recent = messages.slice(-24);
    const sig = recent.map((m) => `${m.id}:${m.prestigeTier ?? 0}`).join('|');
    if (sig === this.lastMessagesSig) return;
    this.lastMessagesSig = sig;

    this.messagesEl.innerHTML = recent
      .map((msg) => {
        const rowCls = msg.kind === 'event' ? 'chat-msg chat-msg--event' : 'chat-msg';
        const tier = msg.prestigeTier ?? 0;
        const tierCfg = PRESTIGE_TIERS_CONFIG[tier] ?? PRESTIGE_TIERS_CONFIG[0]!;
        const senderCls =
          tier >= 1 && msg.kind !== 'system'
            ? `chat-sender chat-sender--${tierCfg.chatStyle}`
            : 'chat-sender';
        const tierPrefix = tier >= 1 && msg.kind !== 'system' ? `[T${tier}] ` : '';
        const prefix = msg.kind === 'system' ? '[系统]' : `${tierPrefix}[${msg.sender}]`;
        return `
          <div class="${rowCls}">
            <span class="${senderCls}" style="color:${escapeHtml(msg.senderColor)}">${escapeHtml(prefix)}</span>
            <span>${safeText(msg.text)}</span>
          </div>
        `;
      })
      .join('');

    this.messagesEl.scrollTop = this.messagesEl.scrollHeight;
  }

  public isInputFocused(): boolean {
    return document.activeElement === this.inputEl;
  }

  public dispose(): void {
    window.removeEventListener('resize', this.handleResize);
  }
}
