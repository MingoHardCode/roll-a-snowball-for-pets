import type { AvatarPresetConfig, PetSkeletonId, PotionId } from '../shared/types';

/**
 * 纯内联高饱和卡通描边 SVG 图标库（零外部资源、零系统 Emoji / Tofu 方块）
 */
export const UI_ICONS = {
  coin: '<span class="rbx-coin-icon" aria-hidden="true">$</span>',
  coinSm: '<span class="rbx-coin-icon rbx-coin-icon--sm" aria-hidden="true">$</span>',
  coinLg: '<span class="rbx-coin-icon rbx-coin-icon--lg" aria-hidden="true">$</span>',
  gem: `<svg class="rbx-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><polygon points="6,3 18,3 22,9 12,21 2,9" fill="#34d399" stroke="#065f46" stroke-width="2.2" stroke-linejoin="round"/><polyline points="2,9 22,9" fill="none" stroke="#065f46" stroke-width="1.8"/><polyline points="8,3 12,9 16,3" fill="none" stroke="#d1fae5" stroke-width="1.6"/></svg>`,
  soundOn: `<svg class="rbx-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><polygon points="4,9 9,9 15,4 15,20 9,15 4,15" fill="#e0f2fe" stroke="#075985" stroke-width="2" stroke-linejoin="round"/><path d="M18 8a5 5 0 0 1 0 8" fill="none" stroke="#16a34a" stroke-width="2.4" stroke-linecap="round"/></svg>`,
  soundOff: `<svg class="rbx-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><polygon points="4,9 9,9 15,4 15,20 9,15 4,15" fill="#ffe4e6" stroke="#9f1239" stroke-width="2" stroke-linejoin="round"/><line x1="18" y1="9" x2="22" y2="15" stroke="#e11d48" stroke-width="2.4" stroke-linecap="round"/><line x1="22" y1="9" x2="18" y2="15" stroke="#e11d48" stroke-width="2.4" stroke-linecap="round"/></svg>`,
  gear: `<svg class="rbx-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2" fill="#e0f2fe" stroke="#075985" stroke-width="2.2"/><path d="M12 2.5v2.8M12 18.7v2.8M5.2 5.2l2 2M16.8 16.8l2 2M2.5 12h2.8M18.7 12h2.8M5.2 18.8l2-2M16.8 7.2l2-2" stroke="#075985" stroke-width="2.4" stroke-linecap="round"/></svg>`,
  trophy: `<svg class="rbx-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4h10v5a5 5 0 0 1-10 0V4z" fill="#fbbf24" stroke="#92400e" stroke-width="2"/><path d="M7 6H4a2 2 0 0 0 0 4h3M17 6h3a2 2 0 0 1 0 4h-3" fill="none" stroke="#92400e" stroke-width="2"/><path d="M12 14v4M8 20h8" stroke="#92400e" stroke-width="2.4" stroke-linecap="round"/></svg>`,
  quest: `<svg class="rbx-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="4" width="14" height="17" rx="3" fill="#fef08a" stroke="#92400e" stroke-width="2"/><line x1="8" y1="9" x2="16" y2="9" stroke="#92400e" stroke-width="2" stroke-linecap="round"/><line x1="8" y1="13" x2="16" y2="13" stroke="#92400e" stroke-width="2" stroke-linecap="round"/><line x1="8" y1="17" x2="13" y2="17" stroke="#92400e" stroke-width="2" stroke-linecap="round"/></svg>`,
  calendar: `<svg class="rbx-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3" fill="#fff1f2" stroke="#9f1239" stroke-width="2"/><rect x="3" y="5" width="18" height="5" rx="2" fill="#f43f5e" stroke="#9f1239" stroke-width="2"/><circle cx="8" cy="14" r="1.6" fill="#9f1239"/><circle cx="12" cy="14" r="1.6" fill="#9f1239"/><circle cx="16" cy="14" r="1.6" fill="#e11d48"/></svg>`,
  shop: `<svg class="rbx-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9l2-5h12l2 5v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V9z" fill="#fde047" stroke="#92400e" stroke-width="2"/><path d="M9 12a3 3 0 0 0 6 0" fill="none" stroke="#92400e" stroke-width="2" stroke-linecap="round"/></svg>`,
  world: `<svg class="rbx-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="#38bdf8" stroke="#075985" stroke-width="2"/><ellipse cx="12" cy="12" rx="4" ry="9" fill="none" stroke="#075985" stroke-width="1.8"/><line x1="3" y1="12" x2="21" y2="12" stroke="#075985" stroke-width="1.8"/></svg>`,
  upgrade: `<svg class="rbx-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><polygon points="12,3 5,13 9,13 7,19 17,19 15,13 19,13" fill="#4ade80" stroke="#166534" stroke-width="2" stroke-linejoin="round"/><rect x="10.5" y="19" width="3" height="3" fill="#92400e" stroke="#166534" stroke-width="1.4"/></svg>`,
  party: `<svg class="rbx-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><polygon points="12,2 14.8,8.5 22,9.2 16.5,14 18.2,21 12,17.2 5.8,21 7.5,14 2,9.2 9.2,8.5" fill="#facc15" stroke="#92400e" stroke-width="2" stroke-linejoin="round"/></svg>`,
  pets: `<svg class="rbx-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="7" cy="9" r="2.2" fill="#f472b6" stroke="#831843" stroke-width="1.8"/><circle cx="12" cy="6.5" r="2.2" fill="#f472b6" stroke="#831843" stroke-width="1.8"/><circle cx="17" cy="9" r="2.2" fill="#f472b6" stroke="#831843" stroke-width="1.8"/><path d="M7.5 16c0-2.5 2-4.5 4.5-4.5s4.5 2 4.5 4.5c0 2-1.8 3-4.5 3S7.5 18 7.5 16z" fill="#fbcfe8" stroke="#831843" stroke-width="1.8"/></svg>`,
  chat: `<svg class="rbx-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9l-5 3v-3a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z" fill="#bae6fd" stroke="#075985" stroke-width="2" stroke-linejoin="round"/></svg>`,
  inspect: `<svg class="rbx-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="#bae6fd" stroke="#581c87" stroke-width="2.2"/><line x1="15.5" y1="15.5" x2="21" y2="21" stroke="#fbbf24" stroke-width="3" stroke-linecap="round"/></svg>`,
  home: `<svg class="rbx-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><polygon points="12,3 3,11 6,11 6,20 18,20 18,11 21,11" fill="#fde047" stroke="#92400e" stroke-width="2" stroke-linejoin="round"/></svg>`,
  playtime: `<svg class="rbx-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="10" width="16" height="10" rx="2.5" fill="#fb7185" stroke="#9f1239" stroke-width="2"/><rect x="3" y="6.5" width="18" height="4.5" rx="1.5" fill="#fde047" stroke="#92400e" stroke-width="2"/><line x1="12" y1="6.5" x2="12" y2="20" stroke="#fef08a" stroke-width="2.4"/><path d="M12 6.5c-2.2-3-4.6-2-4 0M12 6.5c2.2-3 4.6-2 4 0" fill="none" stroke="#9f1239" stroke-width="2" stroke-linecap="round"/></svg>`,
  wheel: `<svg class="rbx-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="#fde047" stroke="#581c87" stroke-width="2.2"/><path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6L5.6 18.4" stroke="#581c87" stroke-width="1.6"/><circle cx="12" cy="12" r="3" fill="#f43f5e" stroke="#ffffff" stroke-width="1.5"/></svg>`,
  codes: `<svg class="rbx-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4V7z" fill="#c084fc" stroke="#581c87" stroke-width="2" stroke-linejoin="round"/><line x1="9" y1="9" x2="9" y2="15" stroke="#ffffff" stroke-width="2" stroke-dasharray="2 2"/><circle cx="14.5" cy="12" r="1.8" fill="#fde047"/></svg>`,
  menuDrawer: `<svg class="rbx-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="6.5" height="6.5" rx="1.8" fill="#fde047" stroke="#92400e" stroke-width="1.8"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8" fill="#38bdf8" stroke="#075985" stroke-width="1.8"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8" fill="#4ade80" stroke="#166534" stroke-width="1.8"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8" fill="#fb7185" stroke="#9f1239" stroke-width="1.8"/></svg>`,
  bolt: `<svg class="rbx-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><polygon points="13,2 4,14 11,14 9,22 20,10 13,10" fill="#fde047" stroke="#92400e" stroke-width="2" stroke-linejoin="round"/></svg>`,
  crown: `<svg class="rbx-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><polygon points="3,18 5,7 9.5,12 12,5 14.5,12 19,7 21,18" fill="#fde047" stroke="#92400e" stroke-width="2" stroke-linejoin="round"/></svg>`,
  star: `<svg class="rbx-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><polygon points="12,2.5 14.9,8.8 21.8,9.6 16.6,14.2 18.1,21 12,17.4 5.9,21 7.4,14.2 2.2,9.6 9.1,8.8" fill="#fde047" stroke="#92400e" stroke-width="2" stroke-linejoin="round"/></svg>`,
  check: `<svg class="rbx-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="#22c55e" stroke="#166534" stroke-width="2"/><polyline points="7.5,12.5 10.6,15.5 16.5,8.8" fill="none" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  warning: `<svg class="rbx-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><polygon points="12,3 22,20 2,20" fill="#fbbf24" stroke="#92400e" stroke-width="2" stroke-linejoin="round"/><line x1="12" y1="9" x2="12" y2="14" stroke="#92400e" stroke-width="2.4" stroke-linecap="round"/><circle cx="12" cy="17" r="1.3" fill="#92400e"/></svg>`,
  bell: `<svg class="rbx-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 15H6l1.5-3V9a4.5 4.5 0 0 1 9 0v3L18 15z" fill="#fde047" stroke="#92400e" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="18" r="2" fill="#f59e0b" stroke="#92400e" stroke-width="1.6"/></svg>`,
  snowball: `<svg class="rbx-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="#e0f2fe" stroke="#075985" stroke-width="2.2"/><path d="M8 8.5c1.5-1.5 4-2 6-1" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round"/></svg>`,
  feed: `<svg class="rbx-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="13" rx="7" ry="5" fill="#fb923c" stroke="#9a3412" stroke-width="2"/><circle cx="9.5" cy="11.5" r="1.4" fill="#fef3c7"/></svg>`,
  chevronDown: `<svg class="rbx-svg-icon rbx-svg-icon--xs" viewBox="0 0 24 24" aria-hidden="true"><polyline points="6,9 12,15 18,9" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  closeX: `<svg class="rbx-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><line x1="6" y1="6" x2="18" y2="18" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/><line x1="18" y1="6" x2="6" y2="18" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/></svg>`,
  egg: `<svg class="rbx-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5C8 2.5 5 8.5 5 14a7 7 0 0 0 14 0c0-5.5-3-11.5-7-11.5z" fill="#fde047" stroke="#92400e" stroke-width="2.1"/><path d="M5.4 12.5c2.2 1.8 4.4 1.8 6.6 0s4.4-1.8 6.6 0" fill="none" stroke="#f43f5e" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="8.2" r="1.7" fill="#a855f7"/></svg>`,
  duck: `<svg class="pet-svg" viewBox="0 0 48 48" aria-hidden="true"><polygon points="18,12 20,5 24,9 28,5 30,12" fill="#fbbf24" stroke="#92400e" stroke-width="2" stroke-linejoin="round"/><circle cx="24" cy="27" r="14" fill="#fde047" stroke="#1e293b" stroke-width="2.6"/><rect x="11" y="19" width="11" height="7" rx="2.5" fill="#1e293b" stroke="#ffffff" stroke-width="1.4"/><rect x="26" y="19" width="11" height="7" rx="2.5" fill="#1e293b" stroke="#ffffff" stroke-width="1.4"/><line x1="22" y1="22" x2="26" y2="22" stroke="#1e293b" stroke-width="2.2"/><ellipse cx="24" cy="31" rx="7.5" ry="4.5" fill="#f97316" stroke="#1e293b" stroke-width="2"/></svg>`,
  sparkleStar: `<svg class="rbx-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.6 6.8L21.5 11l-6.9 2.2L12 20l-2.6-6.8L2.5 11l6.9-2.2z" fill="#fde047" stroke="#92400e" stroke-width="2" stroke-linejoin="round"/></svg>`,
  cannon: `<svg class="rbx-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 14l9-9 5 5-9 9H5v-5z" fill="#38bdf8" stroke="#075985" stroke-width="2" stroke-linejoin="round"/><polygon points="15,4 20,4 20,9" fill="#fde047" stroke="#92400e" stroke-width="1.8" stroke-linejoin="round"/><circle cx="7" cy="17" r="2.6" fill="#fbbf24" stroke="#92400e" stroke-width="1.8"/><path d="M18 14l3 3M15 17l2.5 2.5" stroke="#f43f5e" stroke-width="2" stroke-linecap="round"/></svg>`,
  dragon: `<svg class="rbx-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><polygon points="5,9 3,3 9,6" fill="#fde047" stroke="#92400e" stroke-width="1.8" stroke-linejoin="round"/><polygon points="19,9 21,3 15,6" fill="#fde047" stroke="#92400e" stroke-width="1.8" stroke-linejoin="round"/><ellipse cx="12" cy="13.5" rx="7.5" ry="6.5" fill="#fb7185" stroke="#9f1239" stroke-width="2"/><ellipse cx="12" cy="16" rx="4.5" ry="3.2" fill="#fef08a"/><circle cx="9.2" cy="12" r="1.4" fill="#fde047" stroke="#9f1239" stroke-width="1"/><circle cx="14.8" cy="12" r="1.4" fill="#fde047" stroke="#9f1239" stroke-width="1"/></svg>`,
  beam: `<svg class="rbx-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 20L10.5 5h3L15 20H9z" fill="#67e8f9" stroke="#0e7490" stroke-width="2" stroke-linejoin="round"/><ellipse cx="12" cy="19.5" rx="7" ry="2.2" fill="#fde047" stroke="#92400e" stroke-width="1.8"/><path d="M6 12c3-2 9-2 12 0M7.5 8c2.5-1.5 6.5-1.5 9 0" fill="none" stroke="#f43f5e" stroke-width="1.8" stroke-linecap="round"/></svg>`,
  drone: `<svg class="rbx-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><line x1="5" y1="6" x2="10" y2="6" stroke="#166534" stroke-width="2.2" stroke-linecap="round"/><line x1="14" y1="6" x2="19" y2="6" stroke="#166534" stroke-width="2.2" stroke-linecap="round"/><rect x="7" y="9" width="10" height="7" rx="3.5" fill="#4ade80" stroke="#166534" stroke-width="2"/><circle cx="10.2" cy="12.5" r="1.2" fill="#ffffff"/><circle cx="13.8" cy="12.5" r="1.2" fill="#ffffff"/><path d="M12 16v4M9.5 18.5L12 21l2.5-2.5" fill="none" stroke="#0284c7" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  flame: `<svg class="rbx-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12.5 2.5c1.2 3.2-1 5.2-1 7.2 0 1.3.9 2.2 2 2.2 1.4 0 2.3-1.4 2.1-3.3 2.5 1.8 3.9 4.5 3.9 7.3a7.5 7.5 0 1 1-15 0c0-4 2.8-7.4 8-13.4z" fill="#fb923c" stroke="#9a3412" stroke-width="2" stroke-linejoin="round"/><path d="M12 11.5c1.8 1.5 2.8 3.2 2.8 4.8a2.8 2.8 0 1 1-5.6 0c0-1.6 1-3.2 2.8-4.8z" fill="#fef08a"/></svg>`,
  rocket: `<svg class="rbx-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3c4 0 7 3 7 7-3 4-6.5 7.5-10.5 9.5L4.5 13.5C6.5 9.5 10 6 14 3z" fill="#38bdf8" stroke="#075985" stroke-width="2" stroke-linejoin="round"/><circle cx="14.5" cy="9.5" r="2.2" fill="#fef08a" stroke="#075985" stroke-width="1.6"/><path d="M4.5 13.5L2.5 17l4.5 4.5 3.5-2" fill="#fb7185" stroke="#9f1239" stroke-width="2" stroke-linejoin="round"/></svg>`,
  magnet: `<svg class="rbx-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4v7a6 6 0 0 0 12 0V4h-3.5v7a2.5 2.5 0 0 1-5 0V4H6z" fill="#f43f5e" stroke="#9f1239" stroke-width="2" stroke-linejoin="round"/><rect x="6" y="4" width="3.5" height="3.2" fill="#e2e8f0" stroke="#475569" stroke-width="1.4"/><rect x="14.5" y="4" width="3.5" height="3.2" fill="#e2e8f0" stroke="#475569" stroke-width="1.4"/></svg>`,
} as const;

/** 药水彩色矢量图标 */
export function getPotionSvg(potionId: PotionId): string {
  const fillMap: Record<PotionId, { body: string; glow: string; stroke: string }> = {
    coins_2x: { body: '#fbbf24', glow: '#fef08a', stroke: '#92400e' },
    luck_2x: { body: '#34d399', glow: '#a7f3d0', stroke: '#065f46' },
    growth_2x: { body: '#38bdf8', glow: '#bae6fd', stroke: '#075985' },
  };
  const c = fillMap[potionId];
  return `<svg class="rbx-svg-icon rbx-svg-icon--lg" viewBox="0 0 28 28" aria-hidden="true">
    <rect x="10" y="3" width="8" height="4" rx="1.5" fill="#d97706" stroke="${c.stroke}" stroke-width="1.8"/>
    <path d="M11 7h6v3l5 7.5A4.5 4.5 0 0 1 18.2 24H9.8A4.5 4.5 0 0 1 6 17.5L11 10V7z" fill="#ffffff" stroke="${c.stroke}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M8 17.5c2-1.5 4.5 1 6 0s4-1.2 6 0l1.2 1.8A3.3 3.3 0 0 1 18.3 23H9.7a3.3 3.3 0 0 1-2.9-3.7L8 17.5z" fill="${c.body}"/>
    <circle cx="11.5" cy="19.5" r="1.4" fill="${c.glow}"/>
    <circle cx="16.5" cy="18.2" r="1" fill="${c.glow}"/>
  </svg>`;
}

/** 6 套正式版角色头像徽章 SVG（用于 StartOverlay 捏脸预览与头像徽章） */
export function getAvatarBadgeSvg(preset: AvatarPresetConfig, sizeClass = 'rbx-avatar-svg'): string {
  return `<svg class="${sizeClass}" viewBox="0 0 48 48" aria-hidden="true">
    <circle cx="24" cy="24" r="22" fill="${preset.accentColor}" stroke="#1e293b" stroke-width="2.6"/>
    <path d="M10 42c2-8 7-11 14-11s12 3 14 11" fill="${preset.torsoColor}" stroke="#1e293b" stroke-width="2.4" stroke-linejoin="round"/>
    <circle cx="24" cy="22" r="9.5" fill="${preset.skinColor}" stroke="#1e293b" stroke-width="2.4"/>
    <circle cx="20.8" cy="22" r="1.4" fill="#1e293b"/>
    <circle cx="27.2" cy="22" r="1.4" fill="#1e293b"/>
    <path d="M21 25.8q3 2.2 6 0" fill="none" stroke="#1e293b" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M13.5 17c1.5-6.5 6.5-10 10.5-10s9 3.5 10.5 10z" fill="${preset.hatColor}" stroke="#1e293b" stroke-width="2.2" stroke-linejoin="round"/>
    <rect x="12" y="15.5" width="24" height="4" rx="2" fill="#ffffff" stroke="#1e293b" stroke-width="1.8"/>
    <circle cx="24" cy="6.5" r="2.8" fill="#ffffff" stroke="#1e293b" stroke-width="1.8"/>
  </svg>`;
}

/** 10 套宠物骨架卡通贴纸 SVG（纯矢量描边，无 Emoji） */
export function getPetSvg(
  skeleton: PetSkeletonId,
  primary = '#38bdf8',
  secondary = '#e0f2fe',
  accent = '#fbbf24'
): string {
  const ink = '#1e293b';
  switch (skeleton) {
    case 'penguin':
      return `<svg class="pet-svg" viewBox="0 0 48 48" aria-hidden="true">
        <ellipse cx="24" cy="27" rx="14" ry="15" fill="${primary}" stroke="${ink}" stroke-width="2.6"/>
        <ellipse cx="24" cy="29" rx="9" ry="11" fill="#ffffff"/>
        <circle cx="19" cy="21" r="2" fill="${ink}"/><circle cx="29" cy="21" r="2" fill="${ink}"/>
        <polygon points="21,24 27,24 24,28" fill="${accent}" stroke="${ink}" stroke-width="1.6" stroke-linejoin="round"/>
        <path d="M15 16c2-5 16-5 18 0" fill="${secondary}" stroke="${ink}" stroke-width="2"/>
      </svg>`;
    case 'snowfox':
      return `<svg class="pet-svg" viewBox="0 0 48 48" aria-hidden="true">
        <polygon points="10,20 14,7 22,16" fill="${primary}" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round"/>
        <polygon points="38,20 34,7 26,16" fill="${primary}" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round"/>
        <ellipse cx="24" cy="27" rx="14" ry="12" fill="${primary}" stroke="${ink}" stroke-width="2.6"/>
        <path d="M12 29c4 6 20 6 24 0-4 8-20 8-24 0z" fill="${secondary}"/>
        <circle cx="18.5" cy="25" r="2" fill="${ink}"/><circle cx="29.5" cy="25" r="2" fill="${ink}"/>
        <circle cx="24" cy="30" r="2.3" fill="${accent}" stroke="${ink}" stroke-width="1.4"/>
      </svg>`;
    case 'shiba':
      return `<svg class="pet-svg" viewBox="0 0 48 48" aria-hidden="true">
        <polygon points="11,20 13,8 21,15" fill="${primary}" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round"/>
        <polygon points="37,20 35,8 27,15" fill="${primary}" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round"/>
        <circle cx="24" cy="27" r="13.5" fill="${primary}" stroke="${ink}" stroke-width="2.6"/>
        <ellipse cx="24" cy="31" rx="8.5" ry="6.5" fill="${secondary}"/>
        <circle cx="19" cy="24" r="2" fill="${ink}"/><circle cx="29" cy="24" r="2" fill="${ink}"/>
        <circle cx="24" cy="29" r="2.2" fill="${ink}"/>
        <rect x="16" y="37" width="16" height="4" rx="2" fill="${accent}" stroke="${ink}" stroke-width="1.6"/>
      </svg>`;
    case 'reindeer':
      return `<svg class="pet-svg" viewBox="0 0 48 48" aria-hidden="true">
        <path d="M15 15l-4-9M13 11l-5 1M33 15l4-9M35 11l5 1" stroke="${accent}" stroke-width="3" stroke-linecap="round"/>
        <ellipse cx="24" cy="28" rx="13" ry="12.5" fill="${primary}" stroke="${ink}" stroke-width="2.6"/>
        <ellipse cx="24" cy="32" rx="8" ry="6" fill="${secondary}"/>
        <circle cx="19" cy="25" r="2" fill="${ink}"/><circle cx="29" cy="25" r="2" fill="${ink}"/>
        <circle cx="24" cy="30.5" r="3.4" fill="#ef4444" stroke="${ink}" stroke-width="1.8"/>
      </svg>`;
    case 'polarbear':
      return `<svg class="pet-svg" viewBox="0 0 48 48" aria-hidden="true">
        <circle cx="13" cy="14" r="5" fill="${primary}" stroke="${ink}" stroke-width="2.4"/>
        <circle cx="35" cy="14" r="5" fill="${primary}" stroke="${ink}" stroke-width="2.4"/>
        <circle cx="24" cy="27" r="14" fill="${primary}" stroke="${ink}" stroke-width="2.6"/>
        <ellipse cx="24" cy="31" rx="7" ry="5.5" fill="${secondary}"/>
        <circle cx="19" cy="24" r="2" fill="${ink}"/><circle cx="29" cy="24" r="2" fill="${ink}"/>
        <polygon points="21.5,29 26.5,29 24,32.5" fill="${ink}"/>
      </svg>`;
    case 'sheep':
      return `<svg class="pet-svg" viewBox="0 0 48 48" aria-hidden="true">
        <circle cx="16" cy="18" r="7" fill="${primary}" stroke="${ink}" stroke-width="2.2"/>
        <circle cx="32" cy="18" r="7" fill="${primary}" stroke="${ink}" stroke-width="2.2"/>
        <circle cx="24" cy="15" r="7.5" fill="${primary}" stroke="${ink}" stroke-width="2.2"/>
        <circle cx="15" cy="28" r="7" fill="${primary}" stroke="${ink}" stroke-width="2.2"/>
        <circle cx="33" cy="28" r="7" fill="${primary}" stroke="${ink}" stroke-width="2.2"/>
        <ellipse cx="24" cy="29" rx="9" ry="8.5" fill="${secondary}" stroke="${ink}" stroke-width="2.4"/>
        <circle cx="20.5" cy="28" r="1.8" fill="${ink}"/><circle cx="27.5" cy="28" r="1.8" fill="${ink}"/>
      </svg>`;
    case 'monkey':
      return `<svg class="pet-svg" viewBox="0 0 48 48" aria-hidden="true">
        <circle cx="10" cy="25" r="5" fill="${primary}" stroke="${ink}" stroke-width="2.2"/>
        <circle cx="38" cy="25" r="5" fill="${primary}" stroke="${ink}" stroke-width="2.2"/>
        <circle cx="24" cy="26" r="13" fill="${primary}" stroke="${ink}" stroke-width="2.6"/>
        <ellipse cx="24" cy="29" rx="9" ry="7.5" fill="${secondary}"/>
        <circle cx="20" cy="24" r="2" fill="${ink}"/><circle cx="28" cy="24" r="2" fill="${ink}"/>
        <path d="M20 31q4 3 8 0" fill="none" stroke="${ink}" stroke-width="2" stroke-linecap="round"/>
      </svg>`;
    case 'dino':
      return `<svg class="pet-svg" viewBox="0 0 48 48" aria-hidden="true">
        <polygon points="15,11 19,6 23,11 27,6 31,11" fill="${accent}" stroke="${ink}" stroke-width="1.8" stroke-linejoin="round"/>
        <rect x="11" y="12" width="26" height="25" rx="9" fill="${primary}" stroke="${ink}" stroke-width="2.6"/>
        <rect x="16" y="25" width="16" height="10" rx="5" fill="${secondary}"/>
        <circle cx="19" cy="20" r="2.2" fill="${ink}"/><circle cx="29" cy="20" r="2.2" fill="${ink}"/>
        <polyline points="18,30 21,32 24,30 27,32 30,30" fill="none" stroke="${ink}" stroke-width="1.8" stroke-linecap="round"/>
      </svg>`;
    case 'yeti':
      return `<svg class="pet-svg" viewBox="0 0 48 48" aria-hidden="true">
        <polygon points="12,17 9,7 18,13" fill="${accent}" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/>
        <polygon points="36,17 39,7 30,13" fill="${accent}" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/>
        <circle cx="24" cy="26" r="14" fill="${primary}" stroke="${ink}" stroke-width="2.6"/>
        <rect x="14" y="20" width="20" height="13" rx="6" fill="${secondary}" stroke="${ink}" stroke-width="1.8"/>
        <circle cx="19.5" cy="25" r="2" fill="#38bdf8"/><circle cx="28.5" cy="25" r="2" fill="#38bdf8"/>
        <path d="M19 30h10" stroke="${ink}" stroke-width="2.2" stroke-linecap="round"/>
      </svg>`;
    case 'dragon':
      return `<svg class="pet-svg" viewBox="0 0 48 48" aria-hidden="true">
        <polygon points="7,28 13,18 16,30" fill="${accent}" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/>
        <polygon points="41,28 35,18 32,30" fill="${accent}" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/>
        <polygon points="16,13 13,5 21,11" fill="${accent}" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/>
        <polygon points="32,13 35,5 27,11" fill="${accent}" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/>
        <ellipse cx="24" cy="27" rx="12.5" ry="13" fill="${primary}" stroke="${ink}" stroke-width="2.6"/>
        <ellipse cx="24" cy="31" rx="7.5" ry="7" fill="${secondary}"/>
        <circle cx="19.5" cy="23" r="2.1" fill="#fef08a" stroke="${ink}" stroke-width="1.2"/>
        <circle cx="28.5" cy="23" r="2.1" fill="#fef08a" stroke="${ink}" stroke-width="1.2"/>
      </svg>`;
  }
}
