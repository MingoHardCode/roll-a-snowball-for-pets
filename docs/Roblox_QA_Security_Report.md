# Roblox Studio V6.6 QA & Red-Team Security Verification Report

- **Project**: 《滚雪球粘万兽！》 (`Roll A Snowball For Pets!`)
- **Plugin Version**: `roblox-game-studio` **v3.1.0** (16 Specialists · 5 Core Skills · Ultimate Lean Stack · 5-Layer Financial Zero-Data-Loss & Zero-Dropped-Payment Protocol)
- **Workspace**: `d:\RobloxGameDev`
- **Release Gatekeeper**: `security-verifier` (Red-Team QA & Release Gatekeeper)
- **Overall Gate Status**: **100% PASS — ALL 5/5 LIVE ROBLOX CLI GATES (`-StrictAllTools`, 0 Skipped) + 18/18 LIVE LUNE TESTS + PLUGIN v3.1.0 AUDIT + WEB 25/25 REGRESSION GREEN**

---

## 1. Local Windows Host Toolchain Audit (7 / 7 Live & Verified)

| Tool | Status on Host | Observed Version | Observed Path / Pin |
| :--- | :---: | :--- | :--- |
| **`rokit`** | **FOUND** | `rokit 1.2.0` | `C:\Users\WIN10\.rokit\bin\rokit.exe` |
| **`rojo`** | **FOUND** | `Rojo 7.7.1` | `C:\Users\WIN10\.rokit\bin\rojo.exe` (`rojo-rbx/rojo@7.7.1`) |
| **`wally`** | **FOUND** | `wally 0.3.2` | `C:\Users\WIN10\.rokit\bin\wally.exe` (`UpliftGames/wally@0.3.2`) |
| **`selene`** | **FOUND** | `selene 0.32.0` | `C:\Users\WIN10\.rokit\bin\selene.exe` (`Kampfkarren/selene@0.32.0`) |
| **`stylua`** | **FOUND** | `stylua 2.6.0` | `C:\Users\WIN10\.rokit\bin\stylua.exe` (`JohnnyMorganz/StyLua@2.6.0`) |
| **`luau-lsp`** | **FOUND** | `1.42.0` | `C:\Users\WIN10\.rokit\bin\luau-lsp.exe` (`JohnnyMorganz/luau-lsp@1.42.0` + `roblox/globalTypes.d.luau`) |
| **`lune`** | **FOUND** | `lune 0.10.2` | `C:\Users\WIN10\.rokit\bin\lune.exe` (`lune-org/lune@0.10.2`) |
| **`node` / `npm.cmd`** | **FOUND** | Node `v26.13.1` | `C:\Users\WIN10\AppData\Local\Programs\node-v26.13.1-win-x64\node.exe` |

---

## 2. Red-Team Defects Found, Remediated & Re-Verified

Every defect caught during static review, `luau-lsp` strict analysis, and live Lune execution was resolved and re-verified with 0 remaining failures:

1. **P0 Runtime & `--!strict` Scoping Bug in `roblox/src/server/core/DataService.luau` (Caught #11 -> Fixed by `roblox-core` #12)**:
   - Inside both the `ProfileStore` adapter and the `DataStoreService` fallback adapter, `local handle: SessionHandle = { ... Save = function() ... handle.Data ... EndSession = function() ... handle.Data ... }` referenced `handle` before it entered local scope, resolving `handle` to an undefined global (`nil`) at runtime.
   - **Fix**: Refactored `IsActive`, `Save`, and `EndSession` to `function(self: SessionHandle)` using `self.Data`, and reset `_kickFn` / `_sleepFn` inside `DataService.ResetForTests()` and `ReceiptProcessor.ResetForTests()`.
   - **Follow-Up Hardening (#15)**: Wired a real `cancelFn = function() return not player:IsDescendantOf(Players) end` into `StoreAdapter.StartSessionAsync(storeName, key, cancelFn)` for live Roblox `Instance` players (optional 3rd arg preserves mock adapter compatibility).
2. **Stale V5 References in `.agents/plugins/roblox-game-studio/skills/roblox-hit-review/SKILL.md` (Caught #7 -> Fixed by `skills-lead` #8)**:
   - Removed stale V5 `940m unified continent`, `Slot 0/1/2`, `Plaza Boss ({102, 0, 46})`, `South Showcase Avenue`, `z = -175 / -375 / -575`, and `4 Passes` references and aligned to V6.6 (`~456m / 1,824 studs`, `46.5m` spawn, `62m` Star Start Arch, NE `45°` Boss Bridge & Arena, `SW-B` `4.5m` Top Gifter statue, 5 orthogonal Passes `A–E`, deterministic Yard `Lv.1–10` / Skins / Sky Islands, and `NW-A`/`NW-B` 3D `PolicyService` `"FREE TICKETS"` gate).
3. **Live `luau-lsp` & `lune` Findings Resolved (#15 + Test Fix)**:
   - `roblox-core` resolved strict `luau-lsp` annotations across `roblox/src/` (`0` errors on `luau-lsp analyze --platform roblox --defs globalTypes.d.luau --sourcemap sourcemap.json src`).
   - `security-verifier` fixed Lua chained-call ambiguity on `roblox/tests/run_all.luau` Test 3.7 and 4 strict type annotations in `tests/run_all.luau`, achieving **0 errors** on `luau-lsp analyze ... src tests` and **18 / 18 PASS** on live `lune run tests/run_all.luau`.

---

## 3. Gate-by-Gate Verification Matrix (Directly Observed)

### Gate A: Plugin v3.1.0 Manifest, Frontmatter & Zero-Stale Integrity

| Check | Target | Observed Result | Status |
| :--- | :--- | :--- | :---: |
| **`plugin.json`** | `.agents/plugins/roblox-game-studio/plugin.json` | Valid UTF-8 JSON, `BOM=False`, `version="3.1.0"`, ONLY the 5 allowed keys (`name, displayName, version, description, suggestedPrompts`) | **PASS** |
| **`rules/AGENTS.md`** | `.agents/plugins/roblox-game-studio/rules/AGENTS.md` | Exists (`10,791` chars), plain markdown (`hasFrontmatter=False`) | **PASS** |
| **16 Agents** | `.agents/plugins/roblox-game-studio/agents/*.md` | `16 / 16` valid YAML frontmatter, `name == filename`, `subagent: true`, `mainAgent: false` | **PASS** |
| **Read-Only Critics & Growth** | `playtest-critic`, `spender-critic`, `growth-monetization` | All 3 strictly locked to `tools: [read_file, search_web]` | **PASS** |
| **5 Core Skills** | `.agents/plugins/roblox-game-studio/skills/*/SKILL.md` | `5 / 5` valid YAML frontmatter (`name == folder`, `description` present): `roblox-asset-hotswap`, `roblox-hit-review`, `roblox-luau-porting`, `roblox-monetization-liveops`, `roblox-studio-toolchain` | **PASS** |
| **Zero-Stale V5 Scan** | Entire `.agents/plugins/roblox-game-studio/` tree | **0** hits for `13-specialist`, `13 人`, `13人`, `940m`, `HOME_BASE_PLOTS`, `Slot 0`, `South Showcase` *(only 3 explicit "replacing legacy Aftman" notes)* | **PASS** |

### Gate B: Static Security & `--!strict` Hygiene Audit (`roblox/src/` + `roblox/tests/`)

| Security Invariant | Observed Count / Result | Status |
| :--- | :--- | :---: |
| Total `.luau` files audited | **18** (`17` in `roblox/src/`, `1` in `roblox/tests/run_all.luau`) | **PASS** |
| Line 1 `--!strict` directive | **18 / 18** (`missingStrict = 0`) | **PASS** |
| `ProcessReceipt =` assignments in `roblox/src/` | **Exactly 1** (`ReceiptProcessor.luau` ONLY) | **PASS** |
| `InvokeClient(` calls in `roblox/src/` | **0** | **PASS** |
| `Knit` / `Roact` bloat references in `roblox/src/` | **0** | **PASS** |
| `Instance.new("Humanoid")` in `AssetFallbackBuilder.luau` | **0** | **PASS** |
| Embedded `Script` / `LocalScript` / `ModuleScript` creation in `AssetFallbackBuilder.luau` | **0** | **PASS** |
| JSON manifest validation (`default.project.json`, `.luaurc`, `plugin.json`) | **3 / 3** valid JSON | **PASS** |
| TOML manifest verification (`rokit.toml`, `wally.toml`, `selene.toml`, `stylua.toml`) | **4 / 4** valid manifests | **PASS** |

### Gate C: All 5 Live Roblox CLI Verification Gates (PowerShell 5.1, `0` Skipped)

| CLI Gate | Command Executed | Observed Output / Exit Code | Status |
| :--- | :--- | :--- | :---: |
| **Gate 1: Static Security & `--!strict`** | `verify_luau.ps1` Gate 1 | `17` src files + `1` test file `--!strict`, `1` `ProcessReceipt`, `0` `InvokeClient`, `0` `Humanoid` fallback | **PASS** |
| **Gate 2: Selene Static Linter** | `selene src tests` | `0 errors`, `0 warnings`, `0 parse errors` (`exit 0`) | **PASS** |
| **Gate 3: StyLua Formatting** | `stylua --check src tests` | `0` diffs (`exit 0`) | **PASS** |
| **Gate 4: `luau-lsp` Strict Typecheck** | `luau-lsp analyze --platform roblox --defs globalTypes.d.luau --sourcemap sourcemap.json src tests` | **0 type errors** across all 18 `.luau` files (`exit 0`) | **PASS** |
| **Gate 5a: Live Lune Headless Suite** | `lune run tests/run_all.luau` | **18 PASSED / 0 FAILED** (`exit 0`) | **PASS** |
| **Gate 5b: Rojo Place Build & Sourcemap** | `rojo build default.project.json` + `rojo sourcemap` | Built `RollASnowballForPets` `.rbxl` + valid `sourcemap.json` (`exit 0`) | **PASS** |
| **Unified Strict Pipeline** | `roblox/scripts/verify_luau.ps1 -StrictAllTools` | **`Failures : 0` · `Skipped : none`** (`exit 0`) | **PASS** |

### Gate D: Web Three.js Prototype Non-Regression

| Command | Observed Result | Status |
| :--- | :--- | :---: |
| `npm.cmd run typecheck` | `tsc --noEmit` exited `0` (0 errors) | **PASS** |
| `npm.cmd test` | `node tests/verify_systems.mjs` — **25 / 25 PASS** (`exit 0`) | **PASS** |

---

## 4. Live Lune Test Results (`roblox/tests/run_all.luau` — 18 / 18 PASSED)

Executed live under `lune 0.10.2` (`exit 0`):

| # | Test Case | Status |
| :---: | :--- | :---: |
| 1 | `1.1 ArmCoordinateUtil Hub subzones (center / market / boost avenue)` | **PASS** |
| 2 | `1.2 ArmCoordinateUtil NE 45-deg Boss Bridge OBB & Boss Arena circle` | **PASS** |
| 3 | `1.3 ArmCoordinateUtil all 4 arms (0..3) & round-trip armLocalToWorld` | **PASS** |
| 4 | `1.4 ArmCoordinateUtil trackHalfWidth at 62/84/140/196/228m & cloud_sea_oob` | **PASS** |
| 5 | `1.5 ArmCoordinateUtil 59/62/65/68m directional hysteresis boundaries` | **PASS** |
| 6 | `2.1 SaveCompat V5/V6.2 legacy migration adds V6.6 Yard & Meta fields losslessly` | **PASS** |
| 7 | `2.2 SaveCompat NaN/Inf/negative scrubbing, invalid ID filtering & dedupe` | **PASS** |
| 8 | `3.1 DataService load failure kicks player & NEVER overwrites veteran save` | **PASS** |
| 9 | `3.2 ProcessReceipt while profile unloaded or frozen returns NotProcessedYet` | **PASS** |
| 10 | `3.3 ProcessReceipt happy path grants once, persists & rejects duplicate replay` | **PASS** |
| 11 | `3.4 ProcessReceipt DataStore write failure rolls back cleanly & allows retry` | **PASS** |
| 12 | `3.5 ProcessReceipt ring buffer caps at 200 PurchaseIds without unbounded growth` | **PASS** |
| 13 | `3.6 GamePass A-E monotonic union preserves passes on API timeout & merges web buys` | **PASS** |
| 14 | `3.7 Studio_Dev vs Prod_V1 DataStore isolation, BindToClose drain & RestoreSnapshot` | **PASS** |
| 15 | `4.1 NetContract & NetRouter reject NaN, +/-Inf, wrong types, oversize & bad IDs` | **PASS** |
| 16 | `4.2 NetRouter per-player token-bucket rate-limit flood protection & isolation` | **PASS** |
| 17 | `5.1 PolicyGate fail-safe restricted blocks paid RNG & allows deterministic Yard/Skins` | **PASS** |
| 18 | `6.1 AssetContract, AssetFallbackBuilder (0 Humanoid/Scripts) & WorldConfig invariants` | **PASS** |

---

## 5. Final Release Sign-Off

- **Release Gate Verdict**: **APPROVED — 100% GREEN ACROSS ALL GATES (`0` Failures · `0` Skips)**.
- **Verified Invariants**: Single `ProcessReceipt` 3-stage confirm-write-with-rollback transaction, never-overwrite-on-load-fail Kick protection, real `IsDescendantOf(Players)` session cancel guard, GamePass A–E monotonic union, `Studio_Dev` vs `Prod_V1` DataStore isolation, `PolicyService` fail-safe compliance, zero `InvokeClient`, zero pet `Humanoid`s, zero `Knit`/`Roact` bloat, V6.6 O(1) 4-Arm coordinate geometry & `59/62/65/68m` hysteresis, Plugin v3.1.0 16-specialist + 5-skill integrity, and Web 25/25 non-regression.
