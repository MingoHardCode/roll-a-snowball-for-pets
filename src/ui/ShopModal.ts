import { getPetSpecies } from '../config/pets';
import {
  DEV_PRODUCT_LIST,
  getNextPrestigeTier,
  getPrestigeTierForSpent,
  PASS_LIST,
  PRESTIGE_TIERS_CONFIG,
  STARTER_PACK_CONFIG,
} from '../config/shop';
import type {
  GameStateSnapshot,
  OfflinePinataState,
  PassId,
  ShopSkuId,
  ShopTabId,
  UIActionCallbacks,
} from '../shared/types';
import {
  escapeHtml,
  formatCompactNumber,
  formatCountdown,
  formatMmSs,
  getPetPortraitHtml,
  safeText,
  UI_ICONS,
} from './uiUtils';

export type ShopTab = ShopTabId;

export class ShopModal {
  private activeTab: ShopTabId = 'prestige';
  private lastSig = '';

  constructor(
    private readonly callbacks: UIActionCallbacks,
    private readonly onToast: (msg: string, tone?: 'info' | 'success' | 'warn' | 'error') => void,
    private readonly onCloseModal: () => void
  ) {}

  public setTab(tab: ShopTabId): void {
    if (this.activeTab !== tab) {
      this.activeTab = tab;
      this.lastSig = '';
    }
  }

  public resetSignature(): void {
    this.lastSig = '';
  }

  public render(containerEl: HTMLElement, snapshot: GameStateSnapshot, force = false): void {
    const eventsSig = snapshot.activeEvents.map((e) => `${e.id}:${Math.ceil(e.remainingSec)}`).join(',');
    const beamVoucherSec = Math.ceil(snapshot.trialVouchersRemainingSec?.portable_beam ?? 0);
    const magnetVoucherSec = Math.ceil(snapshot.trialVouchersRemainingSec?.super_magnet ?? 0);
    const sig = [
      this.activeTab,
      snapshot.save.robuxBalance,
      snapshot.save.totalRobuxSpent,
      snapshot.prestigeTier,
      snapshot.save.ownedPasses.join(','),
      snapshot.save.starterPackPurchased ? '1' : '0',
      snapshot.topGifterName,
      eventsSig,
      beamVoucherSec,
      magnetVoucherSec,
    ].join('|');

    if (!force && sig === this.lastSig) return;
    this.lastSig = sig;

    const curPrestige = getPrestigeTierForSpent(snapshot.save.totalRobuxSpent);
    const nextPrestige = getNextPrestigeTier(curPrestige.tier);
    const prevMin = curPrestige.minRobuxSpent;
    const nextMin = nextPrestige ? nextPrestige.minRobuxSpent : curPrestige.minRobuxSpent;
    const stripPct = nextPrestige
      ? Math.min(100, ((snapshot.save.totalRobuxSpent - prevMin) / Math.max(1, nextMin - prevMin)) * 100)
      : 100;

    const tabsHtml = `
      <div class="modal-tabs">
        <button type="button" class="modal-tab ${this.activeTab === 'prestige' ? 'is-active' : ''}" data-tab="prestige">${UI_ICONS.trophy} 荣耀阶梯 (T${curPrestige.tier})</button>
        <button type="button" class="modal-tab ${this.activeTab === 'passes' ? 'is-active' : ''}" data-tab="passes">${UI_ICONS.crown} 5大黄金 Pass</button>
        <button type="button" class="modal-tab ${this.activeTab === 'events' ? 'is-active' : ''}" data-tab="events">${UI_ICONS.party} 全服派对 & 大餐</button>
        <button type="button" class="modal-tab ${this.activeTab === 'starter' ? 'is-active' : ''}" data-tab="starter">${UI_ICONS.bolt} 49 R$ 首充 & 充值</button>
      </div>
      <div class="shop-prestige-strip">
        <span>
          当前荣耀：Tier ${curPrestige.tier} · ${safeText(curPrestige.name)} (累计 ${snapshot.save.totalRobuxSpent} R$)
        </span>
        <div style="display:flex;align-items:center;gap:8px;flex:1;min-width:180px;max-width:340px;">
          <div class="rbx-progress-track" style="flex:1;">
            <div class="rbx-progress-fill" style="width:${stripPct.toFixed(1)}%;background:linear-gradient(90deg,#fde047,#fdba74);"></div>
            <span class="rbx-progress-text">
              ${
                nextPrestige
                  ? `距 Tier ${nextPrestige.tier} (${safeText(nextPrestige.name)}) 差 ${Math.max(0, nextPrestige.minRobuxSpent - snapshot.save.totalRobuxSpent)} R$`
                  : '已登顶至尊 Tier 4 圣诞神皇!'
              }
            </span>
          </div>
        </div>
      </div>
    `;

    let bodyHtml = '';
    if (this.activeTab === 'prestige') {
      bodyHtml = this.renderPrestigeTab(snapshot);
    } else if (this.activeTab === 'passes') {
      bodyHtml = this.renderPassesTab(snapshot);
    } else if (this.activeTab === 'events') {
      bodyHtml = this.renderEventsTab(snapshot);
    } else {
      bodyHtml = this.renderStarterAndTopupTab(snapshot);
    }

    containerEl.innerHTML = `
      <div class="modal-header modal-header--gold">
        <div>
          <h2 class="modal-title rbx-stroke-sm">${UI_ICONS.shop} 圣诞狂欢商店 · 荣耀阶梯</h2>
          <div class="modal-subtitle">当前余额：${UI_ICONS.gem} ${snapshot.save.robuxBalance.toLocaleString('en-US')} R$（支持免费体验充值测试全功能）</div>
        </div>
        <button type="button" class="modal-close-btn" data-close="1">${UI_ICONS.closeX}</button>
      </div>
      ${tabsHtml}
      <div class="modal-body">${bodyHtml}</div>
    `;

    this.bindEvents(containerEl);
  }

  private renderPrestigeTab(snapshot: GameStateSnapshot): string {
    const spent = snapshot.save.totalRobuxSpent;
    const curCfg = getPrestigeTierForSpent(spent);
    const nextCfg = getNextPrestigeTier(curCfg.tier);
    const gap = nextCfg ? Math.max(0, nextCfg.minRobuxSpent - spent) : 0;

    let recommendSku: { id: ShopSkuId; label: string; price: number } | null = null;
    if (nextCfg) {
      if (!snapshot.save.starterPackPurchased && gap <= STARTER_PACK_CONFIG.priceRobux) {
        recommendSku = {
          id: 'starter_pack',
          label: STARTER_PACK_CONFIG.name,
          price: STARTER_PACK_CONFIG.priceRobux,
        };
      } else {
        const unownedPass =
          PASS_LIST.find((p) => !snapshot.save.ownedPasses.includes(p.id) && p.priceRobux >= gap) ??
          PASS_LIST.find((p) => !snapshot.save.ownedPasses.includes(p.id));
        if (unownedPass) {
          recommendSku = { id: unownedPass.id, label: unownedPass.name, price: unownedPass.priceRobux };
        } else {
          const ev = DEV_PRODUCT_LIST.find((d) => d.priceRobux >= gap) ?? DEV_PRODUCT_LIST[0]!;
          recommendSku = { id: ev.id, label: ev.name, price: ev.priceRobux };
        }
      }
    }

    const heroHtml = `
      <div class="rbx-section-bar" style="background:#fffbeb;border-color:#d97706;">
        <div>
          <div style="font-size:15px;font-weight:900;color:#92400e;display:flex;align-items:center;gap:6px;">
            ${UI_ICONS.crown} 当前荣耀：Tier ${curCfg.tier} · ${safeText(curCfg.name)}（基地：${safeText(curCfg.baseEvolutionLabel)}）
          </div>
          <div style="font-size:12px;color:#475569;margin-top:3px;">
            ${
              nextCfg
                ? `再消费 <b>${gap} R$</b> 即可进化 <b>Tier ${nextCfg.tier} ${safeText(nextCfg.name)}</b>（${safeText(nextCfg.baseEvolutionLabel)} + ${safeText(nextCfg.sleighLabel)}）`
                : '你已解锁全服最高 Tier 4 至尊圣诞神皇：黄金水晶宫殿 + 2.2x 展台 + 4 宠仪仗 + 全服彩虹字体！'
            }
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
          ${
            recommendSku && nextCfg
              ? `<button type="button" class="rbx-btn rbx-btn--sm rbx-btn--gold" data-buy-sku="${recommendSku.id}">
                  买 ${safeText(recommendSku.label)} (${recommendSku.price} R$) 直冲 Tier ${nextCfg.tier}
                </button>`
              : ''
          }
          <button type="button" class="rbx-btn rbx-btn--sm rbx-btn--green" data-grant-robux="1000">+1,000 体验 R$</button>
        </div>
      </div>
    `;

    const tierCards = PRESTIGE_TIERS_CONFIG.map((t) => {
      const unlocked = spent >= t.minRobuxSpent;
      const isCurrent = curCfg.tier === t.tier;
      const isNext = nextCfg?.tier === t.tier;

      const spanCls = t.tier === 4 ? 'rbx-card--span2' : '';

      return `
        <div class="rbx-card ${spanCls} ${isCurrent ? 'is-equipped' : isNext ? 'is-highlight' : ''}">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
            <span class="rbx-tag" style="background:${escapeHtml(t.accentColor)};color:#1e293b;">
              Tier ${t.tier} · ${safeText(t.name)}
            </span>
            <span style="font-size:11px;font-weight:900;color:${unlocked ? '#166534' : '#92400e'};">
              ${unlocked ? '已激活' : `需累计 ${t.minRobuxSpent} R$`}
            </span>
          </div>
          <div style="font-size:12px;color:#334155;line-height:1.5;">
            <div>• <b>基地进化</b>：${safeText(t.baseEvolutionLabel)}</div>
            <div>• <b>雪橇/装扮</b>：${safeText(t.sleighLabel)} · ${safeText(t.crownLabel)}</div>
            <div>• <b>展台/巡游</b>：<b>${t.pedestalScale}x</b> 冠军台 · <b>${t.paradePetCount} 只</b>随行巡游</div>
            <div>• <b>永久加成</b>：+${Math.round(t.globalCoinsBonus * 100)}% 全局金币${t.serverAuraBonus > 0 ? ` · 全房共享 +${Math.round(t.serverAuraBonus * 100)}%` : ''}${t.bossDamageBonus > 0 ? ` · +${Math.round(t.bossDamageBonus * 100)}% Boss伤` : ''}</div>
          </div>
        </div>
      `;
    }).join('');

    return `${heroHtml}<div class="card-grid">${tierCards}</div>`;
  }

  private renderPassesTab(snapshot: GameStateSnapshot): string {
    const passIconMap: Record<PassId, string> = {
      pass_e: UI_ICONS.beam,
      pass_b: UI_ICONS.drone,
      pass_a: UI_ICONS.snowball,
      pass_c: UI_ICONS.crown,
      pass_d: UI_ICONS.sparkleStar,
    };
    const voucherSecMap: Partial<Record<PassId, number>> = {
      pass_e: Math.ceil(snapshot.trialVouchersRemainingSec?.portable_beam ?? 0),
      pass_b: Math.ceil(snapshot.trialVouchersRemainingSec?.super_magnet ?? 0),
    };

    const cards = PASS_LIST.map((pass) => {
      const owned = snapshot.save.ownedPasses.includes(pass.id);
      const canAfford = snapshot.save.robuxBalance >= pass.priceRobux;
      const voucherSec = voucherSecMap[pass.id] ?? 0;
      const isVoucherActive = !owned && voucherSec > 0;
      const spanCls = pass.id === 'pass_e' ? 'rbx-card--span2' : '';
      const highlightsHtml = pass.highlights
        .map((h) => `<li style="margin:2px 0;color:#166534;font-weight:800;">• ${safeText(h)}</li>`)
        .join('');

      const statusBadgeHtml = isVoucherActive
        ? `<span class="shop-voucher-badge rbx-num">${UI_ICONS.check} 体验券生效中 ${formatMmSs(voucherSec)}</span>`
        : `<span style="font-size:12px;font-weight:900;color:${owned ? '#166534' : '#075985'};">${owned ? '已永久激活' : `${pass.priceRobux} R$`}</span>`;

      return `
        <div class="rbx-card ${spanCls} ${owned ? 'is-equipped' : isVoucherActive ? 'is-highlight' : ''}">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">
            <span class="rbx-tag" style="background:${escapeHtml(pass.accentColor)};color:#1e293b;">
              ${passIconMap[pass.id]} PASS ${pass.code}
            </span>
            ${statusBadgeHtml}
          </div>
          <div style="font-size:15px;font-weight:900;color:#075985;display:flex;align-items:center;gap:6px;">
            ${passIconMap[pass.id]} <span>${safeText(pass.name)}</span>
          </div>
          <div style="font-size:12px;color:#475569;line-height:1.35;">${safeText(pass.tagline)}</div>
          <ul style="margin:4px 0 6px;padding-left:0;font-size:11px;list-style:none;">
            ${highlightsHtml}
          </ul>
          <button
            type="button"
            class="rbx-btn ${owned ? 'rbx-btn--dark' : canAfford ? 'rbx-btn--green' : 'rbx-btn--red'}"
            data-buy-sku="${pass.id}"
            ${owned ? 'disabled' : ''}
          >
            ${owned ? '已拥有 (永久生效)' : isVoucherActive ? `永久解锁留住特权 · ${pass.priceRobux} R$` : `立即解锁 · ${pass.priceRobux} R$`}
          </button>
        </div>
      `;
    }).join('');

    return `
      <div class="rbx-section-bar">
        <span style="font-size:12px;color:#075985;font-weight:900;">正交 5 大黄金 Pass 乘法叠加，绝无互噬！全 4 世界免费开放，购买同步累计荣耀阶梯！</span>
        <button type="button" class="rbx-btn rbx-btn--sm rbx-btn--green" data-grant-robux="1000">+1,000 体验 R$</button>
      </div>
      <div class="card-grid card-grid--two-col">${cards}</div>
    `;
  }

  private renderEventsTab(snapshot: GameStateSnapshot): string {
    const cards = DEV_PRODUCT_LIST.map((prod) => {
      const activeEv = snapshot.activeEvents.find(
        (ev) =>
          (prod.id === 'dev_gold_rain' && ev.id === 'gold_rain') ||
          (prod.id === 'dev_aurora_party' && ev.id === 'aurora_party') ||
          (prod.id === 'dev_wish_star' && ev.id === 'wish_star')
      );
      const canAfford = snapshot.save.robuxBalance >= prod.priceRobux;
      const highlightsHtml = prod.highlights
        .map((h) => `<li style="margin:2px 0;color:#92400e;font-weight:800;">• ${safeText(h)}</li>`)
        .join('');

      return `
        <div class="rbx-card">
          <div style="display:flex;align-items:center;justify-content:space-between;">
            <span class="rbx-tag" style="background:${escapeHtml(prod.accentColor)};color:#1e293b;">
              ${prod.isServerWide ? '全服共生 + 天空巨像' : '个人神兽加速'}
            </span>
            <span style="font-size:12px;font-weight:900;color:#166534;">${prod.priceRobux} R$</span>
          </div>
          <div style="font-size:15px;font-weight:900;color:#581c87;">${safeText(prod.name)}</div>
          <div style="font-size:12px;color:#475569;line-height:1.35;">${safeText(prod.description)}</div>
          <ul style="margin:4px 0 6px;padding-left:0;font-size:11px;list-style:none;">
            ${highlightsHtml}
          </ul>
          ${
            activeEv
              ? `<div style="font-size:11px;color:#166534;font-weight:900;">进行中 · 剩余 ${formatCountdown(activeEv.remainingSec)} (由 ${escapeHtml(activeEv.triggeredBy)} 召唤)</div>`
              : ''
          }
          <button
            type="button"
            class="rbx-btn ${canAfford ? 'rbx-btn--purple' : 'rbx-btn--red'}"
            data-buy-sku="${prod.id}"
          >
            ${prod.isServerWide ? '召唤全服狂欢 & 巨像' : '立即喂食大餐'} · ${prod.priceRobux} R$
          </button>
        </div>
      `;
    }).join('');

    return `
      <div class="rbx-section-bar">
        <span style="font-size:12px;font-weight:900;color:#92400e;display:inline-flex;align-items:center;gap:6px;">
          ${UI_ICONS.crown} 当前广场 Top Gifter 金雕像：<span>${escapeHtml(snapshot.topGifterName || '暂无')}</span>
        </span>
        <button type="button" class="rbx-btn rbx-btn--sm rbx-btn--green" data-grant-robux="500">+500 体验 R$</button>
      </div>
      <div class="card-grid card-grid--two-col">${cards}</div>
    `;
  }

  private renderStarterAndTopupTab(snapshot: GameStateSnapshot): string {
    const sp = getPetSpecies(STARTER_PACK_CONFIG.bonusSpeciesId);
    const bought = snapshot.save.starterPackPurchased;

    return `
      <div class="hero-showcase">
        <div class="hero-icon-wrap" style="width:76px;height:76px;">${getPetPortraitHtml(sp.id)}</div>
        <div style="font-size:20px;font-weight:900;color:#92400e;">
          ${safeText(STARTER_PACK_CONFIG.name)}（仅 ${STARTER_PACK_CONFIG.priceRobux} R$）
        </div>
        <div style="font-size:13px;color:#475569;margin:4px 0 8px;">
          立刻获赠限定传说神宠 <b>【${safeText(sp.displayName)}】</b> (${sp.baseCoinsPerSec} Coins/s) + 起始球径 <b>+50%</b> + <b>10 分钟 P1 随身光束体验券</b> + <b>直达 Tier 1 星耀新星（+10% 全局金币 & 金色VIP名）</b>！
        </div>
        <button
          type="button"
          class="rbx-btn ${bought ? 'rbx-btn--dark' : 'rbx-btn--gold'}"
          data-buy-sku="starter_pack"
          ${bought ? 'disabled' : ''}
        >
          ${bought ? '已购启航包' : `仅 ${STARTER_PACK_CONFIG.priceRobux} R$ 立即抢购`}
        </button>
      </div>

      <div class="rbx-section-bar">
        <div>
          <div style="font-size:14px;font-weight:900;color:#075985;">模拟 Robux 体验充值台</div>
          <div style="font-size:11px;color:#475569;">本地网页版免费充 R$，零门槛畅玩全部 5 Pass、5 档荣耀阶梯与全服天空巨像</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="rbx-btn rbx-btn--sm rbx-btn--green" data-grant-robux="500">+500 R$</button>
          <button type="button" class="rbx-btn rbx-btn--sm rbx-btn--blue" data-grant-robux="2000">+2,000 R$</button>
        </div>
      </div>
    `;
  }

  public renderStandaloneStarterModal(containerEl: HTMLElement, snapshot: GameStateSnapshot): void {
    const sp = getPetSpecies(STARTER_PACK_CONFIG.bonusSpeciesId);
    const bought = snapshot.save.starterPackPurchased;

    containerEl.innerHTML = `
      <div class="modal-header modal-header--gold">
        <div>
          <h2 class="modal-title rbx-stroke-sm">${UI_ICONS.playtime} 破冰首充特惠 · 买即直达 Tier 1</h2>
          <div class="modal-subtitle">超值 49 R$ 起步神鹿 + 基地金星进化 + +10% 全局金币！</div>
        </div>
        <button type="button" class="modal-close-btn" data-dismiss-starter="1">${UI_ICONS.closeX}</button>
      </div>
      <div class="modal-body">
        <div class="hero-showcase">
          <div class="hero-icon-wrap" style="width:76px;height:76px;">${getPetPortraitHtml(sp.id)}</div>
          <div style="font-size:21px;font-weight:900;color:#92400e;">
            ${safeText(STARTER_PACK_CONFIG.name)}
          </div>
          <div style="font-size:13px;color:#334155;margin:6px 0;line-height:1.5;">
            <div>• 限定传说宠：<b>${safeText(sp.displayName)}</b>（75 Coins/s 起步）</div>
            <div>• 出生雪球初始直径永久 <b>+50%</b></div>
            <div>• 赠送 <b>10 分钟 P1 随身光束体验券</b>（随时按 R 原地光束炸宠）</div>
            <div>• 直升 <b>荣耀 Tier 1 星耀新星</b>（金星基地 + 金色聊天名 + <b>+10% 全局金币</b>）</div>
          </div>
          <div style="display:flex;justify-content:center;gap:10px;margin-top:8px;flex-wrap:wrap;">
            <button type="button" class="rbx-btn rbx-btn--gold" data-buy-starter-now="1" ${bought ? 'disabled' : ''}>
              ${bought ? '已拥有' : `${STARTER_PACK_CONFIG.priceRobux} R$ 立即拿下`}
            </button>
            <button type="button" class="rbx-btn rbx-btn--dark" data-dismiss-starter="1">稍后再说</button>
          </div>
        </div>
      </div>
    `;

    containerEl.querySelectorAll('[data-dismiss-starter]').forEach((el) => {
      el.addEventListener('click', () => {
        this.callbacks.onDismissStarterOffer();
        this.onCloseModal();
      });
    });

    const buyBtn = containerEl.querySelector('[data-buy-starter-now]');
    buyBtn?.addEventListener('click', () => {
      const ok = this.callbacks.onBuySku('starter_pack');
      if (ok) {
        this.onToast('购入成功！金铃神鹿已上阵且已升至 Tier 1 星耀新星！', 'success');
        this.onCloseModal();
      } else {
        this.onToast('R$ 不足，可在顶部点击 +500 免费领取体验币！', 'warn');
      }
    });
  }

  public renderOfflinePinataModal(containerEl: HTMLElement, pinata: OfflinePinataState): void {
    const mins = Math.max(1, Math.round(pinata.offlineSeconds / 60));
    containerEl.innerHTML = `
      <div class="modal-header modal-header--gold">
        <div>
          <h2 class="modal-title rbx-stroke-sm">${UI_ICONS.snowball} 离线黄金巨型雪球降临！</h2>
          <div class="modal-subtitle">离线自动屯球，上线一脚踢爆直接暴富</div>
        </div>
        <button type="button" class="modal-close-btn" data-close="1">${UI_ICONS.closeX}</button>
      </div>
      <div class="modal-body">
        <div class="hero-showcase">
          <div class="hero-icon-wrap">${UI_ICONS.coinLg}</div>
          <div style="font-size:14px;color:#475569;">
            你已离线 <b>${mins} 分钟</b>（保底蓄水上限 ${pinata.cappedHours} 小时），门口聚起一颗 <b>${pinata.ballDiameter.toFixed(1)}m</b> 巨型黄金雪球！
          </div>
          <div class="hero-number">+${formatCompactNumber(pinata.accumulatedCoins)} Coins</div>
          <button type="button" class="rbx-btn rbx-btn--gold" style="font-size:17px;padding:12px 24px;" data-kick-offline="1">
            一脚踢爆领巨款！
          </button>
        </div>
      </div>
    `;

    containerEl.querySelector('[data-close]')?.addEventListener('click', () => this.onCloseModal());
    containerEl.querySelector('[data-kick-offline]')?.addEventListener('click', () => {
      this.callbacks.onKickOfflinePinata();
      this.onToast(`踢爆离线巨球！+${formatCompactNumber(pinata.accumulatedCoins)} Coins!`, 'success');
      this.onCloseModal();
    });
  }

  private bindEvents(containerEl: HTMLElement): void {
    containerEl.querySelector('[data-close]')?.addEventListener('click', () => this.onCloseModal());

    containerEl.querySelectorAll<HTMLElement>('[data-tab]').forEach((tabEl) => {
      tabEl.addEventListener('click', () => {
        const next = tabEl.dataset.tab as ShopTabId;
        if (next && next !== this.activeTab) {
          this.activeTab = next;
          this.lastSig = '';
          tabEl.dispatchEvent(new CustomEvent('rbx-rerender-modal', { bubbles: true }));
        }
      });
    });

    containerEl.querySelectorAll<HTMLElement>('[data-grant-robux]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const amt = Number(btn.dataset.grantRobux ?? '500');
        this.callbacks.onGrantTestRobux(amt);
        this.onToast(`已到账 +${amt} 体验 R$！`, 'success');
      });
    });

    containerEl.querySelectorAll<HTMLElement>('[data-buy-sku]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const skuId = btn.dataset.buySku as ShopSkuId;
        if (!skuId) return;
        const ok = this.callbacks.onBuySku(skuId);
        if (ok) {
          this.onToast('购买/召唤成功！荣耀与增益已立即生效！', 'success');
        } else {
          this.onToast('R$ 余额不足，请点击右上角 +500 免费领取体验币！', 'warn');
        }
      });
    });
  }
}
