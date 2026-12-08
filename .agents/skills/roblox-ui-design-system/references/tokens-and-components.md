# Roblox UI Tokens & Component Patterns (2025–2026 Modern Toy-Box)

Copy-ready CSS tokens, component templates, and Roblox `StyleSheet` mapping patterns aligned with `src/ui/styles.css` and `src/ui/uiUtils.ts`.

---

## 1. Compact Style-Fit Comparison Table

| Style Preset | Target Genres | Surfaces & Borders | Highlight & Depth | HUD Density | Avoid / Never Mix |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Modern Toy-Box** *(Default)* | Bright Pet / Snowball / Toy Simulators (*PS99*, *Adopt Me*, *Roll A Snowball*) | Ice-white/cream (`#f8fafc`, `#fffdf7`), vivid headers, colored-ink borders + `#ffffff` sticker rims | `1.5px–2px` crisp top rim + bottom lip (`0 4px 0 <ink>`) + halftone/sunburst motifs | `<= 2` persistent top rows + collapsible mobile rail (`>= 44px` touch) | Dark Tailwind Slate `#0f172a` card bodies; `40%–44%` plastic gloss bars |
| **Clean Minimal / Cozy Acrylic** | Cozy Idle, Farming, Social (*Grow a Garden*, *Fisch*) | Warm parchment/cream/sage (`#fdfbf7`), soft `1.5px` muted strokes | Subtle `1px` inner highlight, gentle elevation shadow (static acrylic `<=8px` max) | Contextual/diegetic `BillboardGui` + minimal corner pills | Thick black cartoon ink strokes; neon arcade sticker clutter; heavy WebGL blur |
| **Dark Frosted / Sleek Tech** | Sci-Fi, Competitive Shooter, Dark Horror, Cyber | Obsidian/navy (`rgba(15, 23, 42, 0.88)`), `1.5px` crisp neon/cyan edge | Thin specular rim (`1px`), sharp corners or `8px–12px` radius | Minimal corner telemetry | Bubbly cream stickers; heavy `backdrop-filter: blur` over 3D WebGL |
| **Classic Glossy Candy** | Retro 2018–2021 Homage Events Only | Dark/saturated fills with universal `#0f172a` borders | `40%–44%` white gloss strip (`::before`) | Legacy multi-row dock | Using as default for 2025–2026 flagship UIs |

---

## 2. Copy-Ready Modern Toy-Box `:root` Tokens

Map these CSS custom properties 1:1 to Roblox Studio `StyleSheet` attributes (`BaseHUDSheet` → `MobileHUDSheet` via `StyleDerive`).

```css
:root {
  /* Typography */
  --rbx-font: 'PingFang SC', 'Microsoft YaHei', 'Hiragino Sans GB', 'Segoe UI Rounded',
    'Arial Rounded MT Bold', system-ui, -apple-system, sans-serif;

  /* Light Toy-Box Surfaces (replaces gloomy #0f172a card bodies) */
  --rbx-surface-card: #ffffff;
  --rbx-surface-ice: #f0f9ff;
  --rbx-surface-cream: #fffdf7;
  --rbx-surface-muted: #e2e8f0;
  --rbx-text-dark: #0f172a;
  --rbx-text-body: #334155;
  --rbx-text-muted: #64748b;

  /* Floating HUD Pill (high-contrast over bright snow/sand without heavy gloom) */
  --rbx-hud-pill-bg: rgba(255, 255, 255, 0.94);
  --rbx-hud-pill-ink: #1e40af;

  /* Colored-Ink Borders & Sticker Rim */
  --rbx-sticker-rim: #ffffff;
  --rbx-radius-card: 18px;
  --rbx-radius-btn: 14px;
  --rbx-radius-pill: 999px;

  /* Hue-Matched Accent + Deep Ink Pairs */
  --rbx-gold: #fbbf24;
  --rbx-gold-deep: #d97706;
  --rbx-gold-ink: #92400e;

  --rbx-green: #22c55e;
  --rbx-green-deep: #16a34a;
  --rbx-green-ink: #166534;

  --rbx-blue: #38bdf8;
  --rbx-blue-deep: #0284c7;
  --rbx-blue-ink: #075985;

  --rbx-rose: #fb7185;
  --rbx-rose-deep: #e11d48;
  --rbx-rose-ink: #9f1239;

  --rbx-purple: #c084fc;
  --rbx-purple-deep: #9333ea;
  --rbx-purple-ink: #581c87;

  /* Motion */
  --rbx-spring: cubic-bezier(0.34, 1.56, 0.64, 1);
}
```

---

## 3. Colored-Ink Buttons (`1.5px–2px` Top Rim, Zero 44% Gloss)

```css
.rbx-stroke {
  text-shadow:
    -1.5px -1.5px 0 #0f172a,
    1.5px -1.5px 0 #0f172a,
    -1.5px 1.5px 0 #0f172a,
    1.5px 1.5px 0 #0f172a,
    0 3px 0 rgba(15, 23, 42, 0.55);
}

.rbx-btn {
  pointer-events: auto;
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 44px;
  padding: 9px 16px;
  border-radius: var(--rbx-radius-btn);
  border: 3px solid var(--btn-ink, #075985);
  background: linear-gradient(180deg, var(--btn-top, #38bdf8) 0%, var(--btn-bot, #0284c7) 100%);
  /* Crisp 2px top rim + extruded bottom bevel (replaces 44% plastic ::before bar) */
  box-shadow:
    inset 0 2px 0 rgba(255, 255, 255, 0.48),
    0 4px 0 var(--btn-ink, #075985),
    0 6px 14px rgba(15, 23, 42, 0.22);
  font-family: var(--rbx-font);
  font-weight: 900;
  font-size: 14px;
  color: #ffffff;
  text-shadow: 0 1.5px 0 var(--btn-ink, #075985);
  cursor: pointer;
  transition: transform 0.12s var(--rbx-spring), filter 0.12s ease, box-shadow 0.08s ease;
}

.rbx-btn:hover:not(:disabled) {
  filter: brightness(1.06);
  transform: translateY(-1px);
}

.rbx-btn:active:not(:disabled) {
  transform: translateY(3px);
  box-shadow:
    inset 0 2px 0 rgba(255, 255, 255, 0.3),
    0 1px 0 var(--btn-ink, #075985);
}

/* Optional die-cut outer white sticker rim for focal CTAs */
.rbx-btn--sticker {
  outline: 2.5px solid var(--rbx-sticker-rim);
}

.rbx-btn--green { --btn-top: #4ade80; --btn-bot: #16a34a; --btn-ink: var(--rbx-green-ink); }
.rbx-btn--gold  { --btn-top: #fde047; --btn-bot: #f59e0b; --btn-ink: var(--rbx-gold-ink); }
.rbx-btn--blue  { --btn-top: #38bdf8; --btn-bot: #0284c7; --btn-ink: var(--rbx-blue-ink); }
.rbx-btn--rose  { --btn-top: #fb7185; --btn-bot: #e11d48; --btn-ink: var(--rbx-rose-ink); }
.rbx-btn--purple{ --btn-top: #d8b4fe; --btn-bot: #9333ea; --btn-ink: var(--rbx-purple-ink); }
```

---

## 4. Light Card + Vivid Colored Header + Subtle Pattern Motif

```css
.rbx-card {
  position: relative;
  overflow: hidden;
  border-radius: var(--rbx-radius-card);
  background: var(--rbx-surface-cream);
  border: 3px solid var(--card-ink, var(--rbx-blue-ink));
  box-shadow:
    0 5px 0 var(--card-ink, var(--rbx-blue-ink)),
    0 10px 22px rgba(15, 23, 42, 0.16);
  color: var(--rbx-text-dark);
}

/* Subtle halftone dot motif on light cards (zero image asset cost) */
.rbx-card--halftone::before {
  content: '';
  position: absolute;
  inset: 0;
  background-image: radial-gradient(rgba(56, 189, 248, 0.14) 1.5px, transparent 1.5px);
  background-size: 12px 12px;
  pointer-events: none;
}

.rbx-card__header {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 14px;
  background: linear-gradient(180deg, var(--hdr-top, #38bdf8) 0%, var(--hdr-bot, #0284c7) 100%);
  border-bottom: 3px solid var(--card-ink, var(--rbx-blue-ink));
  box-shadow: inset 0 2px 0 rgba(255, 255, 255, 0.45);
  color: #ffffff;
  font-weight: 900;
}

/* Subtle diagonal candy stripe overlay for Shop / Event headers */
.rbx-card__header--striped {
  background-image:
    repeating-linear-gradient(
      -45deg,
      rgba(255, 255, 255, 0.12) 0 10px,
      transparent 10px 20px
    ),
    linear-gradient(180deg, var(--hdr-top, #fde047) 0%, var(--hdr-bot, #f59e0b) 100%);
}

.rbx-card__body {
  position: relative;
  padding: 12px 14px;
  color: var(--rbx-text-body);
}
```

---

## 5. Rarity Ladder, Sticker Badge & Sunburst Glow

| Tier | Hex Color | Ink Stroke | Card / Reward Motif |
| :--- | :--- | :--- | :--- |
| `common` | `#94a3b8` | `#475569` | Clean slate trim on ice-white card |
| `uncommon` | `#22c55e` | `#166534` | Bright emerald pill + soft dot tint |
| `rare` | `#38bdf8` | `#075985` | Sky-blue header + subtle sunburst |
| `epic` | `#c084fc` | `#581c87` | Vivid violet header + rotating sunburst |
| `legendary` | `#f59e0b` | `#92400e` | Gold header + warm sunburst + white sticker badge |
| `mythic` | `#f43f5e` | `#9f1239` | Crimson-rose header + dual-tone sunburst + shimmer |

```css
.rbx-sticker-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 9px;
  border-radius: var(--rbx-radius-pill);
  background: linear-gradient(180deg, #fde047 0%, #f59e0b 100%);
  border: 2.5px solid var(--rbx-gold-ink);
  box-shadow: 0 0 0 2.5px var(--rbx-sticker-rim), 0 3px 0 var(--rbx-gold-ink);
  color: #ffffff;
  font-size: 11px;
  font-weight: 900;
  text-shadow: 0 1px 0 var(--rbx-gold-ink);
}

.rbx-rarity-sunburst {
  position: absolute;
  inset: -35%;
  background: repeating-conic-gradient(
    from 0deg,
    rgba(251, 191, 36, 0.22) 0deg 15deg,
    transparent 15deg 30deg
  );
  animation: rbxSunburstSpin 18s linear infinite;
  pointer-events: none;
}

@keyframes rbxSunburstSpin {
  to { transform: rotate(360deg); }
}

@media (prefers-reduced-motion: reduce) {
  .rbx-rarity-sunburst {
    animation: none;
  }
  .rbx-btn,
  .rbx-modal {
    transition: none;
    animation: none;
  }
}
```

---

## 6. `<= 2` Row Top HUD & Collapsible Mobile Utility Rail

Keep at most **2 persistent top rows** (Row 1: Coins/Gems/World + Mute; Row 2: Snowball Progress OR Priority-Merged Banner). Collapse secondary dock buttons behind a `>= 44×44px` drawer toggle on mobile:

```css
.hud-top-stack {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  pointer-events: none;
}

/* Mobile secondary menu drawer: collapsed by default on <= 860px or short landscape */
.hud-utility-toggle {
  pointer-events: auto;
  display: none;
  min-width: 44px;
  min-height: 44px;
}

@media (max-width: 860px), (max-height: 460px) {
  .hud-utility-toggle {
    display: inline-flex;
  }
  .hud-dock {
    display: none;
  }
  .hud-dock.is-open {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, auto));
    gap: 6px;
  }
}
```

---

## 7. Zero-Tofu Icons, Symmetrical Grids & Safe Helpers

```css
.rbx-coin-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: 2px solid var(--rbx-gold-ink);
  background: radial-gradient(circle at 32% 28%, #fef08a 0%, #facc15 52%, #d97706 100%);
  box-shadow: inset 0 -2px 0 rgba(146, 64, 14, 0.45), 0 2px 0 var(--rbx-gold-ink);
  color: var(--rbx-gold-ink);
  font-size: 12px;
  font-weight: 900;
  line-height: 1;
  flex-shrink: 0;
}

/* Balanced 2x2 grid for 4-item sets (prevents 3+1 orphan cards) */
.card-grid--two-col {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

/* Dynamic pet/item inventory grid */
.card-grid--pets {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(175px, 1fr));
  gap: 10px;
}

/* Joystick label ABOVE the ring so it never clips at bottom viewport edges */
.joystick-hint {
  position: absolute;
  top: -22px;
  left: 50%;
  transform: translateX(-50%);
  white-space: nowrap;
  pointer-events: none;
}
```

- **Inline SVG Icons**: Use `16×16` or `20×20` `<svg viewBox="0 0 24 24">` with `stroke-linecap="round"`, `stroke-linejoin="round"`, and hue-matched ink strokes instead of risky emojis (`🪙`, `📖`, `🐻‍❄️`, `🛷`).
- **`src/ui/uiUtils.ts` Contract**:
  - `formatCompactNumber(num)` — `K / M / B / T / Qa / Qi` with `tabular-nums` and `white-space: nowrap`.
  - `setTextIfChanged(el, val)` / `setWidthPctIfChanged(el, pct)` — diffed DOM updates on ~50ms HUD ticks.
  - `escapeHtml(str)` — mandatory before interpolating any user/chat text into HTML templates.
