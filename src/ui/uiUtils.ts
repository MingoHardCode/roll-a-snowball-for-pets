import {
  getPetSpecies,
  MUTATION_CONFIGS,
  SIZE_TIER_CONFIGS,
  STAR_CONFIGS,
} from '../config/pets';
import type { OwnedPet, RarityTier, WorldId } from '../shared/types';
import { getPetSvg, UI_ICONS } from './svgIcons';

export { UI_ICONS, getAvatarBadgeSvg, getPetSvg, getPotionSvg } from './svgIcons';

export function formatCompactNumber(num: number): string {
  if (!Number.isFinite(num)) return 'MAX';
  const abs = Math.abs(num);
  if (abs < 1000) return Math.floor(num).toLocaleString('en-US');
  const units = ['K', 'M', 'B', 'T', 'Qa', 'Qi'];
  let unitIdx = -1;
  let val = abs;
  while (val >= 1000 && unitIdx < units.length - 1) {
    val /= 1000;
    unitIdx++;
  }
  const sign = num < 0 ? '-' : '';
  const decimals = val >= 100 ? 0 : val >= 10 ? 1 : 2;
  return `${sign}${val.toFixed(decimals).replace(/\.0+$/, '').replace(/(\.\d)0$/, '$1')}${units[unitIdx]}`;
}

export function formatCountdown(totalSec: number): string {
  const sec = Math.max(0, Math.ceil(totalSec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  return m > 0 ? `${m}:${s.toString().padStart(2, '0')}` : `${s}s`;
}

/** 固定两位 mm:ss 倒计时格式（用于试用神龙徽章等紧凑 HUD 标签） */
export function formatMmSs(totalSec: number): string {
  const sec = Math.max(0, Math.ceil(totalSec));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export interface WorldBadgeMeta {
  shortLabel: string;
  hudLabel: string;
  bg: string;
  border: string;
  color: string;
  isFloatingIsland: boolean;
}

const WORLD_BADGE_META_MAP: Record<WorldId, WorldBadgeMeta> = {
  w1: {
    shortLabel: 'W1 雪国',
    hudLabel: 'W1 · 极地雪国',
    bg: '#e0f2fe',
    border: '#0284c7',
    color: '#075985',
    isFloatingIsland: false,
  },
  w2: {
    shortLabel: 'W2 海滩',
    hudLabel: 'W2 · 珊瑚海滩',
    bg: '#fef3c7',
    border: '#d97706',
    color: '#92400e',
    isFloatingIsland: false,
  },
  w3: {
    shortLabel: 'W3 赛博',
    hudLabel: 'W3 · 粉彩赛博',
    bg: '#f3e8ff',
    border: '#9333ea',
    color: '#581c87',
    isFloatingIsland: false,
  },
  w4: {
    shortLabel: 'W4 新年',
    hudLabel: 'W4 · 庆典新年',
    bg: '#ffe4e6',
    border: '#e11d48',
    color: '#9f1239',
    isFloatingIsland: false,
  },
  plaza: {
    shortLabel: '广场',
    hudLabel: '十字玩具广场',
    bg: '#dcfce7',
    border: '#16a34a',
    color: '#166534',
    isFloatingIsland: false,
  },
};

/** 返回各世界对应的纯文本徽章与 Modern Toy-Box 亮色糖果标签配色 */
export function getWorldBadgeMeta(worldId: WorldId): WorldBadgeMeta {
  return WORLD_BADGE_META_MAP[worldId];
}

export const RARITY_COLORS: Record<RarityTier, { label: string; color: string; ink: string }> = {
  common: { label: '普通', color: '#e2e8f0', ink: '#334155' },
  uncommon: { label: '优秀', color: '#86efac', ink: '#166534' },
  rare: { label: '稀有', color: '#7dd3fc', ink: '#075985' },
  epic: { label: '史诗', color: '#e9d5ff', ink: '#581c87' },
  legendary: { label: '传说', color: '#fde68a', ink: '#92400e' },
  mythic: { label: '神话', color: '#fecdd3', ink: '#9f1239' },
};

/** 清理外部配置文案中可能残留的 Emoji，防止系统缺字渲染豆腐块 */
export function stripEmoji(str: string): string {
  return str
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\uFE0F\u200D]/gu, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function getPetPortraitHtml(speciesId: string): string {
  if (speciesId === 'secret_sunglasses_duck') {
    return UI_ICONS.duck;
  }
  const sp = getPetSpecies(speciesId);
  return getPetSvg(sp.skeleton, sp.colors.primary, sp.colors.secondary, sp.colors.accent);
}

/** 计算单只宠物的基础面板产出（不含全局圣诞树/转生/Pass C倍率，方便玩家直观对比宠物强弱） */
export function getPetUnitCoinsPerSec(pet: OwnedPet): number {
  const sp = getPetSpecies(pet.speciesId);
  const mutMult = MUTATION_CONFIGS[pet.mutation].multiplier;
  const starMult = STAR_CONFIGS[pet.star].multiplier;
  const sizeMult = SIZE_TIER_CONFIGS[pet.sizeTier].coinsMultiplier;
  return sp.baseCoinsPerSec * mutMult * starMult * sizeMult;
}

export function setTextIfChanged(el: HTMLElement, value: string): void {
  if (el.textContent !== value) {
    el.textContent = value;
  }
}

export function setWidthPctIfChanged(el: HTMLElement, pct: number): void {
  const clamped = `${Math.max(0, Math.min(100, pct)).toFixed(1)}%`;
  if (el.style.width !== clamped) {
    el.style.width = clamped;
  }
}

export function escapeHtml(str: string): string {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function safeText(str: string): string {
  return escapeHtml(stripEmoji(str));
}

export const CHEVRON_DOWN_SVG = UI_ICONS.chevronDown;
