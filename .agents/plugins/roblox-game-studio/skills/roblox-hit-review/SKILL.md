---
name: roblox-hit-review
description: 5-dimension scored pre-release quality review (0-100 with concrete pass/fail thresholds) for Roll A Snowball For Pets! across QCTR Thumbnail Pop, First-60s Hook, 19+ min Retention Loop, Social/Shorts Virality, and Monetization & PolicyService Compliance. Load before feature lock, major biome/economy updates, or final release sign-off.
---

# Roblox Hit Review (`roblox-hit-review`)

Pre-release all-ages front-page hit & commercialization scorecard for 《滚雪球粘万兽！》 (`Roll A Snowball For Pets!`). Coordinates the **Tri-Gate Pre-Release Review**: `playtest-critic` (all-ages gameplay & craft), `spender-critic` (paying-player conversion, value feel & whale flex), and `growth-monetization` (KPIs, economy math & `PolicyService` veto holder), verified by `qa-tester`.

## When to Load This Skill
- Before locking `src/shared/types.ts` / `src/config/*` for a new world, event, pass, or Easter egg drop.
- Before final release sign-off (`qa-tester` gate) to obtain mandatory `playtest-critic` + `spender-critic` + `growth-monetization` approval.
- Whenever onboarding, all-ages appeal, pacing, HUD clarity, or monetization conversion & purchase payoff are under audit.

---

## Pass / Fail Gate Rules
- **Total Score**: `0–100` (5 dimensions × `0–20` points each).
- **PASS**: Total `>= 80 / 100` **AND** every single dimension `>= 14 / 20` **AND** **0 Hard-Fail Veto Flags**.
- **VETOED (BLOCK SHIP)**: Total `< 80`, OR any dimension `< 14`, OR any Hard-Fail Veto Flag triggered.

---

## 5-Dimension Scored Checklist

### 1. QCTR Thumbnail Pop & All-Ages Visual Appeal (`0–20 pts`, min `14`)
- **20/20 Standard**: Mobile `160x90` card reads in `<0.5s` with `<= 2` focal silhouettes (e.g., giant snowball bursting with oversized pets or 45m Sky Colossus), saturated Toy-Box / Pixar-pop craft separated from clean sky/snow/beach backdrop (appeals to 7–11 kids AND 12–30+ teens/adults with zero "cheap baby-game" look), and honest action title (`Roll A Snowball For Pets!`) matching Frame 0.
- **Checklist**:
  - [ ] `<= 2` primary focal points visible at `160x90` thumbnail scale (no micro-UI or crowded text banners).
  - [ ] High-contrast silhouette & hue separation against biome backdrop (`w1` icy blue, `w2` warm gold beach, `w3`/`w4` vivid contrast).
  - [ ] High-craft Modern Toy-Box / stylized low-poly polish that attracts all ages (zero stiff programmer art or juvenile slop).
  - [ ] Title/event tag promises match actual Frame 0 gameplay (zero clickbait mismatch).
- **Hard-Fail Veto**: Thumbnail has `>= 4` competing focal points, illegible tiny text, cheap/juvenile visual quality, or misleads about core loop.

### 2. First-60s Hook & All-Ages Onboarding Funnel (`0–20 pts`, min `14`)
- **20/20 Standard**: Frame 0 at `SPAWN 46.5m` directly faces the `62m` Universal Cream-Gold Star Start Arch & `67–84m` First-3s Dopamine Track, flanked by open Zone B carts (`<= 1.6m`, clear of `|lat| < 5m` red carpet), with the `44–46m` Divider Band and Zone A open-air terraces + Stage 3 sky islands behind and the Central Hub / NE `45°` Boss Bridge & Arena beyond; first candy pickup `< 3s`, first pet stick `< 5s`, first auto pet-burst cash-in `< 15s` (`57m`/`59m` cashout), first slope boost (`1.5x`) or early Easter egg `< 45s`; zero-reading intuition for 7–11 kids alongside crisp tactile juice and clear progression hooks for 18+ players; `<= 2` top HUD rows and `>= 44x44px` mobile touch targets.
- **Checklist**:
  - [ ] Frame 0 sightline at `46.5m` immediately frames the `62m` Star Start Arch, `45–55m` track-end QCTR landmark, Zone B carts, and Crossroad Hub / NE `45°` Boss Bridge (`6.0m` width, `>= 4.07m` corner clearance).
  - [ ] First candy pickup (`<= 3s`) & pet stick (`<= 5s`) pop with tactile SFX/VFX on the `67–84m` track opening.
  - [ ] First pinata/sleigh coin payout takes `<= 15s` with zero-reading visual signifiers (kids 7–11 understand instantly).
  - [ ] Mobile HUD stays `<= 2` top rows (`0/0/0` UI hygiene) and signals deeper Codex/Merge/Yard/World goals cleanly for older players.
- **Hard-Fail Veto**: `> 15s` to first reward pop, blocking modal wall at spawn, confusing affordances for young players, or broken controls/camera sightline.

### 3. 19+ Min Retention Loop, Core Depth & D1 (`>12%`) Pacing (`0–20 pts`, min `14`)
- **20/20 Standard**: Zero dead zones across the `~456m` (`1,824 studs`) 4-Arm Crossroad Hub & Dynamic Racetrack (4 radially symmetric arms `0..3`, `62–228m` track envelope, `59/62/65/68m` directional hysteresis, `< 4ms` `PivotTo()` dynamic theme swaps); smooth W1 (`1x`) -> W2 (`6x`, `15,000` gate w/ `8`-codex `30%` discount) -> W3 (`48x`) -> W4 (`300x`) world progression; `CORE_CODEX_SPECIES.length === 40` (`isSpecial: true, spawnWeight: 0` on specials); dual-layer pacing (instant casual fun for 7–11 + satisfying Codex/3-to-1 Merge/Rebirth/Lv.1–10 zero-ceiling Yard growth/AFK optimization for 18+); synced cadence of 8-min Server Boss (`480s`), 5-min Spin Wheel (`300s`) & Campfire airdrop (`300s`), 8-tier Playtime Gifts, and Offline Pinata (`3h @ 0.5x` free / `12h` Pass B).
- **Checklist**:
  - [ ] No empty travel stretch `> 10s` without pickups, slopes/pads, thief bears, or landmarks.
  - [ ] `CORE_CODEX_SPECIES.length === 40` intact; all event/Easter egg pets carry `isSpecial: true, spawnWeight: 0`.
  - [ ] Active loop + timed server events (Boss `480s`, Wheel/Campfire `300s`, 90s W2 Tide) sustain `19+ min` rhythm across both casual and optimizer playstyles.
  - [ ] Return reason (Playtime Gifts, Offline Pinata cap, Lv.1–10 Yard & Stage 3 Sky Islands, Rebirth/Prestige) drives `>12%` D1 intent without punishing non-paying or casual players.
- **Hard-Fail Veto**: `CORE_CODEX_SPECIES.length !== 40`, dead-locked `0 Coins` state, overlapping world coordinates, or `> 3 min` flat grind wall.

### 4. Social, Friend Boost, Whale Flex & Shorts Virality (`0–20 pts`, min `14`)
- **20/20 Standard**: All 8 Easter eggs (`EASTER_EGG_CONFIGS` 1..8) deliver universal all-ages 3-second muted visual comedy (`egg_do_not_press` 15s Big Head, `egg_dj_yeti`, `egg_giant_duck`, `egg_chimney_cannon` `120m->185m` forward stunt arc, `egg_banana_slip`, `egg_ufo_abduct`, `egg_fortune_gong`, `egg_developer_bench`); Server Dev Products summon `28m / 35m / 45m` Sky Colossi with unmistakable buyer attribution + `ty!!` neighbor gifts; cross-arm visiting red-envelopes, Central Hub `SW-B` `4.5m` (`18 studs`) Golden Top Gifter statue, and Prestige Tiers 0–4 + Stage 3 Sky Islands (`pedestalScale` `1.0x–2.2x`, `1–4` Parade Pets) read visibly across the 4-Arm Crossroad Hub.
- **Checklist**:
  - [ ] At least 2 loud, clip-worthy all-ages visual gags reachable within first 2 minutes of play.
  - [ ] Server-wide events (`dev_gold_rain`, `dev_aurora_party`, `dev_wish_star`) spotlight the buyer (`28m/35m/45m` Colossus + `SW-B` `4.5m` Top Gifter statue) AND reward free neighbors (`ty!!` aura) so big spenders feel heroic, driving repeat spend.
  - [ ] Prestige flex (`Pedestal Scale`, `Parade Pets`, Stage 3 Sky Islands, chat badge, `SW-B` `4.5m` Top Gifter statue) is legible across the Crossroad Hub & neighbor arms without opening menus.
- **Hard-Fail Veto**: Easter egg overlap/broken idempotency, muted visual gags unreadable without text, invisible whale attribution on server events, or toxic zero-sum PvP griefing.

### 5. Monetization Conversion, Perceived Value & `PolicyService` Compliance (`0–20 pts`, min `14`)
- **20/20 Standard**: 5 Orthogonal Passes (`pass_a` 149 R$, `pass_b` 199 R$, `pass_c` 299 R$, `pass_d` 249 R$, `pass_e` 149 R$; all `< 400 R$`) multiply orthogonally with clear player-outcome framing and zero P2W world locks; deterministic zero-RNG V6.6 Yard SKUs (`Lv.1–3` `79 R$`, `Lv.4–6` `149 R$`, biome skins `99–149 R$`, Stage 3 Sky Islands `199/299 R$`) pass globally; `starter_pack` (`49 R$`, synced across Zone B `L-2` cart & Hub `NE-B` stall) fires at a peak-emotion window (`triggerAfterSec: 90`) and promotes directly to Prestige Tier 1; every Pack/Pass/Dev Product delivers instant, celebratory VFX/SFX/3D purchase dopamine (zero silent toggles or buyer's remorse); visual attachments stay `<= 25` (`maxVisualBallAttachments: 25`); parent-safe trust (zero accidental-tap traps, explicit RNG odds, `PolicyService` compliance, and `roblox-monetization-liveops` 5-layer zero-dropped-payment safety).
- **Checklist**:
  - [ ] Natural high-emotion conversion triggers (`starter_pack` `49 R$` feels irresistible at `>= 90s` / `L-2` & `NE-B` carts; contextual shop upsells appear at peak desire without nagging).
  - [ ] Instant, unmistakable purchase dopamine (audio/VFX/3D celebration within 3s on every Pack, Pass, Yard SKU, and Dev Product buy; zero buyer's remorse).
  - [ ] 5 Passes (`Pass A–E`) are strictly orthogonal (Manual Roll vs Auto/AFK vs Global 2x/Slots vs Luck/Titan vs Portable Beam / `0s` Deep-Track Recall) alongside deterministic Yard `Lv.1–10` / Skin / Sky Island SKUs, framed by player-felt outcomes, with zero P2W world gates.
  - [ ] Strong whale repeat-spend appeal (`dev_gold_rain`, `dev_aurora_party`, `dev_wish_star`, `dev_feast_meal`, Stage 3 Sky Islands, Prestige Tier 0–4) + parent-safe purchase confirmation clarity.
  - [ ] **Roblox Studio / Luau production builds**: `PolicyService:GetPolicyInfoForPlayerAsync()` verified (`ArePaidRandomItemsRestricted` hard-blocks `WHEEL_ROBUX_SPIN_COST` `29 R$` / paid RNG server-side AND flips `NW-A`/`NW-B` 3D & 2D signage to `"FREE TICKETS"`; deterministic Yard `Lv.1–10` SKUs stay live; `IsPaidItemTradingAllowed` & `AllowedExternalLinkReferences` obeyed; single 3-stage `ReceiptProcessor.luau` verified).
  - [ ] **Web Three.js prototype stage**: Simulated R$ purchase modals clearly disclose non-real currency, Wheel slice odds, and mutation probabilities (zero fake urgency timers or dark-pattern popups).
- **Hard-Fail Veto**: On Roblox Studio / Luau production builds, any `PolicyService` violation (paid random items exposed to restricted regions or missing `NW-A`/`NW-B` `"FREE TICKETS"` fallback or disallowed external links) or dropped-payment `ProcessReceipt` flaw; on any build, P2W world lock, broken Pass math, silent/unrewarding purchase flow, accidental-tap child trap, missing RNG odds disclosure, or `starter_pack` popup at `t = 0s`.

---

## Scorecard Output Template
When running `roblox-hit-review`, output this exact summary block:

```markdown
## Roblox Hit Review Scorecard
- **Candidate / Scope**: <feature or release tag>
- **Pre-Release Critic Sign-Offs**: `playtest-critic` (All-Ages) [PASS/FAIL] | `spender-critic` (Paying-Player) [PASS/FAIL]
- **1. QCTR Thumbnail & All-Ages Appeal**: XX / 20
- **2. First-60s Hook & All-Ages Onboarding**: XX / 20
- **3. 19+ Min Retention, Depth & D1**: XX / 20
- **4. Social, Whale Flex & Shorts Virality**: XX / 20
- **5. Monetization Conversion, Value & PolicyService**: XX / 20
- **Total Score**: XX / 100
- **Hard-Fail Veto Flags**: None | <list>
- **Verdict**: APPROVED | VETOED
- **Blocking Defects (if VETOED)**:
  1. ...
```
