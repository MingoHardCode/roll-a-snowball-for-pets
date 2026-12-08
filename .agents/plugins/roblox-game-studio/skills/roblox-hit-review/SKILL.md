---
name: roblox-hit-review
description: 5-dimension scored pre-release quality review (0-100 with concrete pass/fail thresholds) for Roll A Snowball For Pets! across QCTR Thumbnail Pop, First-60s Hook, 19+ min Retention Loop, Social/Shorts Virality, and Monetization & PolicyService Compliance. Load before feature lock, major biome/economy updates, or final release sign-off.
---

# Roblox Hit Review (`roblox-hit-review`)

Pre-release front-page hit scorecard for 《滚雪球粘万兽！》 (`Roll A Snowball For Pets!`). Both `growth-monetization` (Pre-Release Veto holder) and `playtest-critic` / `qa-tester` use this rubric before feature lock or shipping a release.

## When to Load This Skill
- Before locking `src/shared/types.ts` / `src/config/*` for a new world, event, pass, or Easter egg drop.
- Before final release sign-off (`qa-tester` gate) to obtain mandatory `growth-monetization` + `playtest-critic` approval.
- Whenever onboarding, pacing, HUD clarity, or monetization conversion is under audit.

---

## Pass / Fail Gate Rules
- **Total Score**: `0–100` (5 dimensions × `0–20` points each).
- **PASS**: Total `>= 80 / 100` **AND** every single dimension `>= 14 / 20` **AND** **0 Hard-Fail Veto Flags**.
- **VETOED (BLOCK SHIP)**: Total `< 80`, OR any dimension `< 14`, OR any Hard-Fail Veto Flag triggered.

---

## 5-Dimension Scored Checklist

### 1. QCTR Thumbnail Pop & Title Hook (`0–20 pts`, min `14`)
- **20/20 Standard**: Mobile `160x90` card reads in `<0.5s` with `<= 2` focal silhouettes (e.g., giant snowball bursting with oversized pets or 45m Sky Colossus), saturated toy-box foreground separated from clean sky/snow/beach backdrop, and honest action title (`Roll A Snowball For Pets!`) matching Frame 0.
- **Checklist**:
  - [ ] `<= 2` primary focal points visible at `160x90` thumbnail scale (no micro-UI or crowded text banners).
  - [ ] High-contrast silhouette & hue separation against biome backdrop (`w1` icy blue, `w2` warm gold beach, `w3`/`w4` vivid contrast).
  - [ ] Title/event tag promises match actual Frame 0 gameplay (zero clickbait mismatch).
- **Hard-Fail Veto**: Thumbnail has `>= 4` competing focal points, illegible tiny text, or misleads about core loop.

### 2. First-60s Hook & Onboarding Funnel (`0–20 pts`, min `14`)
- **20/20 Standard**: Frame 0 at `Slot 0` (`{0, 0, 122}`) frames `Slot 1` (`{34, 0, 76}`, Tier 4 Palace) + `Slot 2` (`{-34, 0, 76}`, Tier 3 Palace); first roll/pet stick `< 5s`; first cash-in `< 15s`; first slope boost (`1.5x`) or early Easter egg `< 45s`; zero blocking tutorial text walls; `<= 2` top HUD rows and `>= 44x44px` mobile touch targets.
- **Checklist**:
  - [ ] Frame 0 sightline immediately showcases aspirational Prestige Tier 3/4 palaces and Plaza Boss (`{102, 0, 46}`).
  - [ ] First candy pickup & pet stick takes `<= 5s` from spawn with tactile SFX/VFX pop.
  - [ ] First pinata/sleigh coin payout takes `<= 15s` without multi-step modal tutorials.
  - [ ] Mobile HUD stays `<= 2` top rows (`0/0/0` UI hygiene) and world affordances read cleanly without reading paragraphs.
- **Hard-Fail Veto**: `> 15s` to first reward pop, blocking modal wall at spawn, or broken controls/camera sightline.

### 3. 19+ Min Retention Loop & D1 (`>12%`) Pacing (`0–20 pts`, min `14`)
- **20/20 Standard**: Zero dead zones across the `940m` unified continent (`x in [-125, 145], z in [-785, 155]`); smooth W1 (`1x`) -> W2 (`6x`, `15,000` gate w/ `8`-codex `30%` discount) -> W3 (`48x`) -> W4 (`300x`) seams (`z = -175 / -375 / -575`); `CORE_CODEX_SPECIES.length === 40` (`isSpecial: true, spawnWeight: 0` on specials); synced cadence of 8-min Server Boss (`480s`), 5-min Spin Wheel (`300s`) & Campfire airdrop (`300s`), 8-tier Playtime Gifts, 3-to-1 Merge, and Offline Pinata (`3h @ 0.5x` free / `12h` Pass B).
- **Checklist**:
  - [ ] No empty travel stretch `> 10s` without pickups, slopes/pads, thief bears, or landmarks.
  - [ ] `CORE_CODEX_SPECIES.length === 40` intact; all event/Easter egg pets carry `isSpecial: true, spawnWeight: 0`.
  - [ ] Active loop + timed server events (Boss `480s`, Wheel/Campfire `300s`, 90s W2 Tide) sustain `19+ min` session rhythm.
  - [ ] Return reason (Playtime Gifts, Offline Pinata cap, Rebirth/Prestige) drives `>12%` D1 intent without punishing offline players.
- **Hard-Fail Veto**: `CORE_CODEX_SPECIES.length !== 40`, dead-locked `0 Coins` state, overlapping world coordinates, or `> 3 min` flat grind wall.

### 4. Social, Friend Boost & Shorts Virality (`0–20 pts`, min `14`)
- **20/20 Standard**: All 8 Easter eggs (`EASTER_EGG_CONFIGS` 1..8) deliver readable 3-second muted visual comedy (`egg_do_not_press` 15s Big Head, `egg_dj_yeti`, `egg_giant_duck`, `egg_chimney_cannon`, `egg_banana_slip`, `egg_ufo_abduct`, `egg_fortune_gong`, `egg_developer_bench`); Server Dev Products summon `28m / 35m / 45m` Sky Colossi + `ty!!` neighbor gifts; Prestige Tiers 0–4 scale `pedestalScale` (`1.0x–2.2x`) and `1–4` Parade Pets visibly across South Showcase Avenue.
- **Checklist**:
  - [ ] At least 2 loud, clip-worthy visual gags reachable within first 2 minutes of play.
  - [ ] Server-wide events (`dev_gold_rain`, `dev_aurora_party`, `dev_wish_star`) reward free neighbors (`ty!!` aura) so big spenders create excitement, not resentment.
  - [ ] Prestige flex (`Pedestal Scale`, `Parade Pets`, chat badge, Top Gifter statue) is legible from neighbor plots without opening menus.
- **Hard-Fail Veto**: Easter egg overlap/broken idempotency, muted visual gags unreadable without text, or toxic zero-sum PvP griefing.

### 5. Monetization Orthogonality & `PolicyService` Compliance (`0–20 pts`, min `14`)
- **20/20 Standard**: 4 Passes (`pass_a` 149 R$, `pass_b` 199 R$, `pass_c` 299 R$, `pass_d` 249 R$; all `< 400 R$`) multiply cleanly with zero cannibalization and zero P2W world locks; `starter_pack` (`49 R$`) waits until `triggerAfterSec: 90`; visual attachments stay `<= 25` (`maxVisualBallAttachments: 25`); explicit odds disclosure & `PolicyService` compliance verified.
- **Checklist**:
  - [ ] 4 Passes are strictly orthogonal (Manual Roll vs Auto/AFK vs Global 2x/Slots vs Luck/Titan) with zero P2W world gates.
  - [ ] `starter_pack` (`49 R$`) triggers after `>= 90s` and promotes directly to Prestige Tier 1 (`minRobuxSpent: 49`).
  - [ ] **Roblox Studio / Luau production builds**: `PolicyService:GetPolicyInfoForPlayerAsync()` verified (`ArePaidRandomItemsRestricted` gates `WHEEL_ROBUX_SPIN_COST` `29 R$` / paid RNG; `IsPaidItemTradingAllowed` & `AllowedExternalLinkReferences` obeyed).
  - [ ] **Web Three.js prototype stage**: Simulated R$ purchase modals clearly disclose non-real currency, Wheel slice odds, and mutation probabilities (zero fake urgency timers or misleading prompts).
- **Hard-Fail Veto**: On Roblox Studio / Luau production builds, any `PolicyService` violation (paid random items exposed to restricted regions or disallowed external links); on any build, P2W world lock, broken Pass math, missing RNG odds disclosure, or `starter_pack` popup at `t = 0s`.

---

## Scorecard Output Template
When running `roblox-hit-review`, output this exact summary block:

```markdown
## Roblox Hit Review Scorecard
- **Candidate / Scope**: <feature or release tag>
- **1. QCTR Thumbnail & Title Pop**: XX / 20
- **2. First-60s Hook & Onboarding**: XX / 20
- **3. 19+ Min Retention Loop & D1**: XX / 20
- **4. Social & Shorts Virality**: XX / 20
- **5. Monetization & PolicyService**: XX / 20
- **Total Score**: XX / 100
- **Hard-Fail Veto Flags**: None | <list>
- **Verdict**: APPROVED | VETOED
- **Blocking Defects (if VETOED)**:
  1. ...
```
