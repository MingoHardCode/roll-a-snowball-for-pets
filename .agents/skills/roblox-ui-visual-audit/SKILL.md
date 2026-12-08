---
name: roblox-ui-visual-audit
description: >-
  Runs static UI hygiene scans, 2025-2026 Roblox UI modernization checks, and
  3-viewport live browser visual audits to catch tofu glyphs, edge clipping,
  HUD row bloat, theme-vs-world clash, legacy plastic gloss bars, uncollapsed
  mobile clutter, <44px touch targets, grid orphans, and overflow.
  执行静态 UI 卫生扫描、2025-2026 Roblox 界面现代化检查与三视口浏览器视觉审计，
  用于上线前 QA 验收、布局排障及风格一致性核验。Use during QA reviews,
  pre-release UI sign-off, post-polish visual verification, or when auditing
  Roblox-style HUDs and modals.
---

# Roblox UI Visual Audit

Catch both **layout/rendering defects** (tofu boxes, clipping, overlaps, grid orphans, extreme-value overflow) and **outdated/mismatched UI patterns** (4-row HUD bloat, dark Tailwind Slate panels over bright worlds, heavy Web 2.0 gloss bars, `<44px` mobile touch targets) before shipping.

## Audit Workflow

### Phase 1: Static Pre-Flight Scan

Run the zero-dependency ESM scanner before launching a browser:

```powershell
node .agents/skills/roblox-ui-visual-audit/scripts/check_ui_hygiene.mjs src/ui
```

Use `--strict` to exit `1` when `ERROR` findings (`zwj-emoji`, `high-risk-emoji`) exist. Default mode exits `0` and reports per-rule counts across:
- `ERROR`: `zwj-emoji`, `high-risk-emoji` — fix before visual inspection.
- `WARN`: `emoji-in-ui`, `backdrop-filter`, `legacy-plastic-gloss` (`35%–55%` white gloss pseudo-element bars).
- `INFO`: `dark-slate-panel` (`#0f172a`/`#1e293b` backgrounds), `small-touch-target` (`<44px` button dimensions), `innerhtml-interpolation`.

### Phase 2: Objective Fit vs. Mismatch Rubric

Grade style choices against the target game world—never apply blanket rules blindly:

| Game Genre / World | Expected Style | Audit Pass | Flag as P1 Mismatch |
| :--- | :--- | :--- | :--- |
| **Bright Comedy Pet / Snow / Toy Simulator** | **Modern Toy-Box** | Light ice/cream cards, vivid colored headers, colored-ink + white sticker rims, `1.5px–2px` top rim, sunburst/halftone accents | Dark Tailwind Slate `#0f172a`/`#1e293b` cards/modals over snow/beach worlds; 44% plastic gloss strips; universal pure-black strokes |
| **Cozy Idle / Farming / Atmospheric** | **Cozy Pastel / Clean Minimal** | Soft parchment/cream surfaces, generous breathing room, diegetic prompts | Loud neon Toy-Box stickers or thick aggressive outlines |
| **Sci-Fi / Cyber / Horror / Dark RPG** | **Dark Frosted / Sleek Tech** | Controlled dark obsidian panels, crisp `1px–2px` accent borders | Heavy `backdrop-filter: blur` over WebGL, bubbly candy stickers |
| **2018–2021 Retro Simulator Homage** | **Classic Glossy Candy** | Intentional nostalgia event (`44%` gloss strips, `#0f172a` strokes) | Defaulting to this style for 2025–2026 flagship UI |

**Hard Anti-Mix Rule**: Never combine dark Tailwind Slate card bodies with Toy-Box candy headers, and never place 44% white gloss strips on flat/minimal icons.

### Phase 3: 3-Viewport Live Browser Matrix

Start the production preview (`npm.cmd run build ; npx.cmd vite preview --port 4173`) and inspect screenshots/DOM across all three viewports:

1. **Desktop (`1280×720`)**:
   - Default HUD with active Boss/Global Event banner + World theme check.
   - Every primary modal (`Shop`, `Pets`, `Worlds`, `Upgrades`, `Quests`, `Calendar`) and sub-tabs.
2. **Mobile Landscape (`844×390`)**:
   - Dual-thumb controls (virtual joystick + right action buttons) in the lower 65% thumb zone.
   - Top HUD row count (`<= 2` persistent rows), secondary drawer collapse, and `>= 44×44px` touch targets under tight vertical height.
3. **Mobile Portrait (`390×844`)**:
   - Top HUD wrapping without crowding controls or shrinking center 3D sightline below `65%`.
   - Modal scrollability and reachable `>= 44×44px` close button.

### Phase 4: 12-Point Visual & Modernization Checklist

Verify every item across `1280×720`, `844×390`, and `390×844`:

1. **Top HUD Row Budget (`<= 2` Persistent Rows)**: Top area shows at most 2 persistent rows (e.g., currency/utility row + progress bar); Boss/Global Events merge into a single priority slot instead of stacking 3–4 rows.
2. **Theme-vs-World Fit**: Panel/card surfaces match the active world mood (e.g., light ice/cream cards on bright snow/tropical worlds rather than gloomy dark Tailwind Slate `#0f172a` boxes).
3. **No Legacy Plastic Gloss Bars**: Buttons, progress fills, and dock items use crisp `1.5px–2px` top-edge highlights (`inset 0 2px 0 rgba(255,255,255,0.45)`) instead of dated `35%–55%` white gloss overlays.
4. **Collapsed Mobile Secondary Rail**: Secondary utility buttons (e.g., 7+ dock actions) collapse into a clean drawer/rail on mobile viewports instead of occupying permanent grid real estate.
5. **Micro-Feedback & Reduced Motion**: Interactive buttons show tactile hover/press bevel depression (`translateY`), currencies/modals use snappy spring feedback, and animations respect `@media (prefers-reduced-motion: reduce)`.
6. **Touch Targets `>= 44×44px`**: Every clickable HUD icon, dock action, modal tab, and close button meets the `>= 44×44px` hit-area floor on `844×390` and `390×844`.
7. **Zero Tofu Glyphs**: No missing-glyph squares (`□`), ZWJ sequences, or flaky Extended-A emojis anywhere in HUD, cards, or chat tags.
8. **Zero Edge / Safe-Area Clipping**: `env(safe-area-inset-*)` padding protects top pills, bottom-left joystick labels, and bottom-right action clusters from rounded corners or notches.
9. **No HUD Overlap or Duplicate Banners**: Active Boss HP bar and generic event chips never show the same event twice; right leaderboard never collides with mobile buttons; `>= 65%` center 3D sightline stays clear.
10. **Modal Grid Symmetry & Scroll**: 4-item sets render in balanced `2×2` or `4-col` layouts (zero `3+1` orphan cards); tall modals scroll cleanly with header/close accessible.
11. **Extreme-Value Overflow Stress**: Verify `0` coins empty state, `999.9Qa` compact numbers, long player names, and full-inventory/all-events-active states never wrap awkwardly or overflow containers.
12. **Console & Network Cleanliness**: `0` uncaught JS/runtime errors and `0` failed (`404`) asset requests across all viewports and modal transitions.

## Severity Grading & Report Format

Report each finding with exact file/lines, viewport/state, observed defect, and concrete fix:

```markdown
- **[P0|P1|P2] Short Issue Title**
  - **File**: `path/to/file.ts#L10-L25`
  - **Viewport / State**: e.g. `Mobile Landscape 844×390`, Default HUD
  - **Observed**: Exact layout, glyph, or style-mismatch defect
  - **Fix**: Concrete CSS/TS adjustment
```

- **P0**: Blocker (unclickable controls, clipped modal close, JS/404 errors, tofu boxes on core labels, overlapping HUD).
- **P1**: Major quality/modernization defect (`>2` persistent HUD rows, `<44px` mobile targets, dark-slate vs. bright-world clash, uncollapsed mobile dock, `3+1` orphan grid, extreme-value overflow).
- **P2**: Polish improvement (44% legacy plastic gloss strips, missing micro-feedback/reduced-motion guard, static flat cards needing subtle motif depth).

## Tools

- Static scanner: [./scripts/check_ui_hygiene.mjs](./scripts/check_ui_hygiene.mjs)
  - Usage: `node .agents/skills/roblox-ui-visual-audit/scripts/check_ui_hygiene.mjs [targetDir] [--strict]`
