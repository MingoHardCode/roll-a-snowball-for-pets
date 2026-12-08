---
name: roblox-ui-design-system
description: >-
  Provides 2025-2026 Roblox top-chart UI design system guidelines, objective
  style-fit rubrics, Modern Toy-Box light-surface and colored-ink tokens,
  <=2-row HUD minimalism with collapsible mobile drawers, Zero Tofu SVG/CSS
  hygiene, micro-animation rules, and Roblox Studio StyleSheet portability. Use
  when creating, styling, refactoring, or polishing Roblox-style HUDs, modals,
  pet/shop/world UIs, or game UI CSS and TypeScript.
  提供 2025-2026 Roblox 畅销榜游戏 UI 设计系统规范、客观风格适配判断指南（适合 vs 不适合）、
  Modern Toy-Box 浅色卡片与同色系彩色描边规范、<=2 行顶部精简 HUD 与移动端折叠抽屉布局、
  零豆腐块 SVG/CSS 图标规范、微动效无障碍以及 Roblox Studio StyleSheet Token 移植指导。
  当创建、样式化、重构或打磨 Roblox 风格 HUD、弹窗、商店/宠物/世界 UI 或游戏界面 CSS/TS 时使用。
---

# Roblox UI Design System (2025–2026)

Build crisp, tactile, mobile-first game UIs aligned with modern Roblox top-chart leaders (*Pet Simulator 99*, *Adopt Me*, *Grow a Garden*, *Fisch*), maintaining 60 FPS WebGL performance and clean token portability to Roblox Studio `StyleSheet`s.

## 1. Objective Style-Fit Decision Guide (适合 vs 不适合)

Match the UI style to the game's core loop and world lighting—never force one preset onto every genre.

| Genre / World | Recommended Style | Fits Because (适合) | Do NOT Use / Anti-Mix (不适合) |
| :--- | :--- | :--- | :--- |
| **Bright Comedy / Pet / Snowball / Toy Simulator** (*Roll A Snowball*, *PS99*, *Adopt Me*) | **Modern Toy-Box** | Ice-white/cream cards, vivid colored headers, colored-ink + white sticker rims, `2px` crisp top rim, sunburst/halftone motifs, `<=2` top HUD rows + mobile drawer match bright daytime worlds & instant 3s readability. | Gloomy dark Tailwind Slate (`#0f172a` / `#1e293b`) card bodies, 44% Web 2.0 plastic gloss strips, 4-row stacked top HUDs. |
| **Cozy Idle / Farming / Atmospheric** (*Grow a Garden*, *Fisch*) | **Clean Minimal / Cozy Acrylic** | Warm parchment/cream/sage palettes, soft `1px–2px` borders, subtle static-overlay acrylic (`<=8px` blur max), contextual `BillboardGui` hints protect relaxing mood. | Loud neon Toy-Box stickers, thick cartoon ink outlines, heavy full-screen WebGL blur, aggressive shooter alert badges. |
| **Sci-Fi / Competitive Shooter / Dark Horror / Cyber** | **Dark Frosted / Sleek Tech** | Controlled dark obsidian/navy surfaces (`rgba(15,23,42,0.88)`) with crisp `1px–2px` neon/accent borders preserve night/cyber contrast without blinding players. | Bubbly pastel cream stickers, rounded candy fonts, or heavy full-screen `backdrop-filter: blur` over WebGL. |
| **2018–2021 Retro Simulator Homage** | **Classic Glossy Candy** | Intentional nostalgia events using 44% top white gloss strips and universal `#0f172a` strokes. | Defaulting to this legacy look for 2025–2026 flagship UIs. |

**Hard Anti-Mix Rules (绝不混搭)**:
- **Never** combine Dark Tailwind Slate (`#0f172a`/`#1e293b`) card bodies with bright Toy-Box candy headers in sunny/snowy worlds.
- **Never** add 44% white plastic gloss bars to Modern Toy-Box icons, Clean Minimal panels, or flat typography.
- **Never** run heavy `backdrop-filter: blur(...)` over live 3D WebGL canvases (degrades mobile GPU fill-rate and breaks Roblox parity).

---

## 2. Modern Toy-Box Visual Language (Default for Bright Simulators)

- **Light Ice-White / Cream Surfaces + Vivid Colored Headers**: Use clean light card/modal bodies (`#f8fafc`, `#f0f9ff`, `#fffdf7`) paired with bold colored header banners (`--rbx-blue`, `--rbx-gold`, `--rbx-green`, `--rbx-purple`) and dark slate body ink (`#0f172a` / `#334155`) for effortless daytime readability.
- **Colored-Ink Strokes + Sticker White Rim**: Replace harsh universal `#0f172a` borders on colored buttons and badges with **hue-matched deep ink outlines** (e.g., `#15803d` green, `#b45309` gold, `#0369a1` blue, `#be123c` rose) and an optional `2px–3px` die-cut `#ffffff` outer sticker rim on focal badges/rewards. Keep multi-directional `text-shadow` strokes on white HUD numbers over 3D terrain.
- **Crisp `1.5px–2px` Top Edge Highlight (No 44% Gloss Bars)**: Replace dated `40%–44%` plastic `::before` overlays with a clean `inset 0 2px 0 rgba(255, 255, 255, 0.45)` top bevel highlight plus an extruded bottom lip (`0 4px 0` / `0 5px 0 <deep-ink>`) that compresses on `:active` (`translateY(3px)`).
- **Subtle Motifs & 6-Tier Rarity Escalation**: Layer low-opacity (`0.06–0.14`) CSS halftone dots, diagonal candy stripes, or radial sunburst glows behind reward/pet cards so surfaces feel crafted rather than flat. Preserve the 6-tier rarity ladder (`common` `#94a3b8` → `uncommon` `#22c55e` → `rare` `#38bdf8` → `epic` `#c084fc` → `legendary` `#f59e0b` → `mythic` `#f43f5e`) and compact mutation pills (`Gold`, `Aurora`, `Rainbow`).
- **Juicy Micro-Animations + `prefers-reduced-motion`**: Use snappy spring curves (`cubic-bezier(0.34, 1.56, 0.64, 1)`) for modal pops, counter ticks, and button press bounce, and always include `@media (prefers-reduced-motion: reduce)` to disable infinite rotations/pulses and shorten transitions.

---

## 3. HUD Layout, Mobile Ergonomics & Sightline Budget

- **65%+ Center Viewport Clear**: Anchor HUD clusters to screen edges inside `#ui-root` (`pointer-events: none`; enable `pointer-events: auto` only on interactive controls) with `env(safe-area-inset-*)` padding and Roblox Topbar clearance.
- **`<= 2` Persistent Top HUD Rows**:
  - **Row 1**: Core resource pills (Coins, Gems/Robux, World switcher) + compact audio/menu controls.
  - **Row 2**: Primary progress bar OR priority-merged status/Boss banner.
  - **Singleton Banner Rule**: Never stack 3–4 persistent top rows, and never render the same global event or Boss HP bar in two HUD slots simultaneously.
- **Collapsible Secondary Utility Rail (Mobile)**: Mobile sessions represent 65–80% of Roblox traffic. Keep primary action/thumb clusters in the lower corners (`>= 44×44px` touch targets), and collapse secondary dock buttons (5+ menus like Quests, Index, Calendar, Codes) into a toggleable drawer/rail on mobile (`<= 860px` or `max-height: 460px`).
- **Dual-Platform Controls**: Display crisp desktop keycap hints (`[Space]`, `[R]`, `[F]`, `[Esc]`), hide hotkeys on touch viewports, and position the virtual joystick label **above** the ring (`top: -22px`) so it never clips at the bottom edge.

---

## 4. Icon Hygiene (Zero Tofu), Grids & State Architecture

- **Zero Tofu Icon Rule**: Ban risky Unicode blocks (`🪙`, `🪪`), ZWJ sequences (`🐻‍❄️`), and Windows-flaky symbols (`🛷`, `📖`) that render as `□` boxes. Use pure CSS badges (`.rbx-coin-icon`) and inline `<svg viewBox="0 0 24 24">` icons with rounded caps and colored/dark ink strokes.
- **Number Formatting**: Format large numbers with `formatCompactNumber` (`K`, `M`, `B`, `T`, `Qa`, `Qi`), `white-space: nowrap`, and `font-variant-numeric: tabular-nums`.
- **Symmetrical Modal Grids & Conversion States**:
  - Use `2×2` (`.card-grid--two-col`) for 4-item sets (no `3+1` orphan cards) and `auto-fill` (`.card-grid--pets`) for dynamic inventories.
  - Visually distinguish `Affordable`, `Locked`, `Owned`/`Equipped`, and `Best Value`/`Popular` tags. Never auto-open popups while `activeModal !== 'none'`.
- **60 FPS Decoupled UI Contract**:
  - UI modules **only read** `GameStateSnapshot` and **dispatch** user intent via `UIActionCallbacks`—never mutate `systems/` or `core/` directly.
  - Throttle HUD ticks (~50ms), use diffed DOM helpers (`setTextIfChanged`, `setWidthPctIfChanged`), and sanitize all user/chat strings with `escapeHtml`.

---

## 5. Roblox Studio `StyleSheet` / `StyleRule` Portability

Author CSS variables and responsive overrides so they map 1:1 to Roblox Studio's native UI styling pipeline (2025–2026):
- **Design Tokens → `StyleSheet` Attributes**: Mirror `:root` tokens (`--rbx-surface-card`, `--rbx-green-ink`, `--rbx-radius-card`) as Roblox `StyleSheet` token attributes (`SetAttribute`).
- **Component Classes → `StyleRule` Selectors**: Express `.rbx-card > .rbx-card__header` and `:hover`/`:active` states cleanly without deep DOM nesting so they port directly to `StyleRule` tags (`.Card`, `.BtnGreen`, `:hover`, `:pressed`) + `UICorner`/`UIStroke`/`UIGradient`.
- **Responsive Breakpoints → `StyleDerive`**: Keep mobile overrides (`<= 860px` collapsible rail, `>= 44px` touch floor) cleanly separated like a derived `MobileHUDSheet` overriding `BaseHUDSheet`.

## Reference

- Copy-ready Modern Toy-Box `:root` tokens, Colored-Ink buttons, light card + colored header templates, sticker badges + sunburst rarity glows, collapsible mobile drawer CSS, and the Style-Fit Comparison Table: [references/tokens-and-components.md](./references/tokens-and-components.md).
