---
name: roblox-luau-porting
description: Step-by-step TypeScript-to-Roblox Studio Luau and Rojo porting guide for Roll A Snowball For Pets! (V6.6 Crossroad Hub & 4-Arm Dynamic Racetrack, Ultimate Lean Stack). Use when scaffolding Rojo/Rokit/Wally with the Init-to-Start bootstrapper (NO Knit/ECS/React-Lua), mapping src/* to --!strict Luau modules, wiring ProfileStore (Studio_Dev vs Prod_V1) + 3-stage ProcessReceipt + ByteNet/Janitor/GoodSignal, or auditing anti-exploit remotes, PolicyService, and StreamingEnabled mobile budgets.
---

# Roblox Luau & Rojo Porting Guide (`Roll A Snowball For Pets!` · V6.6)

Use this skill when designing TypeScript prototype code that must stay 1:1 portable to Roblox Studio, or when authoring/porting `roblox/` `--!strict` Luau + Rojo production modules aligned with `docs/ROBLOX_REAL_MAP_DESIGN_BIBLE.md` (**V6.6**: 4-Player Crossroad Hub + 4-Arm Dynamic Racetrack, `~456m / 1,824 studs`, `1m = 4 studs`).

Cross-references (load alongside this skill as needed):
- `roblox-monetization-liveops` — Financial-grade 5-Layer Zero-Data-Loss & Zero-Dropped-Payment protocol (`ProfileStore`, single `ReceiptProcessor.luau`, GamePass A–E monotonic union, `PolicyService`, 30-day rollback, `AnalyticsService`, Top Gifter)
- `roblox-studio-toolchain` — Ultimate Lean Stack (`Init -> Start`, Core 4 Wally libs, 7-tool Rokit CLI, Windows PowerShell 5.1 5-Gate pipeline, Studio MicroProfiler / 4-player Local Server / MCP + Rojo pairing)
- `roblox-asset-hotswap` — V6.6 parallel 3D art & greybox fallback contract (`AssetContract`, `ServerStorage/TrackThemes`, `ServerStorage/YardStageModels`, `ReplicatedStorage/Assets`)

---

## 1. Ultimate Lean Stack, Rojo Tree & Core Dependencies

Follow `roblox-studio-toolchain` strictly:
- **Bootstrap Architecture**: 60-line two-phase **`Init() -> Start()`** bootstrapper (`server/init.server.luau`, `client/init.client.luau`, `gui/init.client.luau`).
  - **Explicitly NO Knit** (archived, breaks `--!strict` typing), **NO heavy ECS** (per-arm cap is `<= 28/28`), **NO React-Lua / Roact** (native `StyleSheet` + `Janitor` is lighter and strict-typed).
- **7-Tool Rokit CLI Stack (`roblox/rokit.toml`)**: `rokit`, `rojo`, `wally`, `selene`, `stylua`, `luau-lsp`, `lune`.
- **Core 4 Wally Libraries (`roblox/wally.toml`)**:
  - `ProfileStore` — session-locked `DataStoreService` persistence
  - `ByteNet` *(or optional `Blink` IDL)* — buffer binary serialization with automatic schema & `NaN`/type validation (`70–90%` bandwidth savings over raw `RemoteEvent` tables)
  - `Janitor` — deterministic cleanup of connections, tasks, and instances
  - `GoodSignal` *(+ optional `Promise`)* — fast, zero-leak decoupled Lua signals
- **Rojo DataModel Tree (`roblox/default.project.json`)**:
  - `roblox/src/shared` -> `ReplicatedStorage/Shared` (`Types`, `NetContract`, `AssetContract`, `ArmCoordinateUtil`, `AssetFallbackBuilder`)
  - `roblox/src/config` -> `ReplicatedStorage/Config` (`WorldConfig`, `ShopConfig`, `init`, etc.)
  - `roblox/src/server` -> `ServerScriptService/Server` (`init.server.luau`, `core/*`, `services/*`)
  - `roblox/src/client` -> `StarterPlayer/StarterPlayerScripts/Client` (`init.client.luau`, `controllers/*`, `vfx/*`)
  - `roblox/src/gui` -> `StarterGui/ToyBoxGui` (`init.client.luau`, `ToyBoxStyleSheet`, `HudController`, `ModalController`, `WorldSignageController`, `PolicyVisualGate`)

---

## 2. 1:1 TypeScript -> Roblox Luau / Rojo Module Mapping (V6.6)

| Web Prototype (`src/`) | Roblox Studio / Rojo Target (`roblox/src/`) | Porting & Authority Notes |
| :--- | :--- | :--- |
| `src/shared/types.ts` | `shared/Types.luau` + `NetContract.luau` + `AssetContract.luau` | Pure `--!strict` exported `type` contracts (`PlayerSaveData`, `PurchaseAuditEntry`, `PolicySnapshot`, `ReceiptDecision`, `StateSnapshot`, `YardSkinId`, `SkyIslandId`). Zero runtime side effects. |
| `src/config/*.ts` (`worlds`, `pets`, `upgrades`, `shop`, `quests`, `calendar`, `achievements`, `liveops`, `easterEggs`, `index`) | `config/*.luau` (`WorldConfig`, `ShopConfig`, etc.) | Pure `ModuleScript` data tables wrapped in `table.freeze`. Preserve `CORE_CODEX_SPECIES == 40`, V6.6 4-Arm envelope (`62–228m`), `8` Easter eggs, 5 orthogonal Passes, `49 R$` starter, and `Lv.1–10` Yard stages. |
| `src/systems/*` (`EconomyManager`, `PetManager`, `FarmManager`, `MonetizationManager`, `QuestManager`, `CalendarManager`, `AchievementManager`, `LiveOpsManager`, `EventManager`, `EasterEggManager`, `_saveCompat`, `index`) | `server/services/*.luau` (`+ YardService`, `TrackService`, `BossService`) + `server/core/SaveCompat.luau` + `server/core/ReceiptProcessor.luau` | Headless pure modules keyed by `(profileData, now)` for Lune testability. Server is sole authority; client NEVER mutates economy, pets, yards, passes, or eggs. |
| `src/core/SaveManager.ts` + `src/systems/_saveCompat.ts` | `server/core/DataService.luau` + `server/core/SaveCompat.luau` | `ProfileStore` (`"User_" .. tostring(player.UserId)`) with `Studio_Dev` vs `Prod_V1` isolation, load-fail Kick (never overwrite), `Reconcile()`, `CURRENT_SAVE_VERSION = 2` + V5/V6.2->V6.6 Yard migrations, `SaveNow(player)`, `PlayerRemoving`, `BindToClose()` 30s-safe drain, and 30-day `RestoreSnapshot`. |
| `src/core/*` (`GameEngine`, `SnowballController`, `WorldManager`, `InputManager`, `TutorialGuide`, `main.ts`) | Split: `server/core/*` (`WorldBootstrap`, `NetRouter`, `PolicyGate`) + `shared/ArmCoordinateUtil.luau` + `client/controllers/*` | `ArmCoordinateUtil.worldToArmLocal(x, z)` O(1) zero-GC mapping; server owns cashout/gate/boss/thief-bear & `20 Hz` (`50ms`) `ByteNet` snapshot replication; client owns `RunService.Heartbeat` roll feel, `59/62/65/68m` hysteresis, `PivotTo()` track/yard swaps, and orbit camera. |
| `src/core/AIAgents.ts` | Native Multiplayer (`Players.MaxPlayers = 4`) | Real players occupy the 4 radially symmetric arms (`Arm_0` `-Z`, `Arm_1` `+X`, `Arm_2` `+Z`, `Arm_3` `-X`). Optionally keep lightweight showcase fill only when arm slots are vacant. |
| `src/art3d/*` | `ReplicatedStorage/Assets/*` + `ServerStorage/TrackThemes/{W1..W4}` + `ServerStorage/YardStageModels/*` + `shared/AssetFallbackBuilder.luau` | Canonical North (`-Z`) models with `< 4ms` `PivotTo()` swaps, single `256×256` 2D Stud `MaterialVariant`, 0 Pet `Humanoid`s, 25-pet Fibonacci `WeldConstraint` via `StickAttachment`, and automatic greybox fallback (`roblox-asset-hotswap`). |
| `src/vfx/*` (`ParticleSystem`, `SoundEngine`, `JuiceEffects`) | `client/vfx/*` (`SoundController`, `ParticlePoolController`, `JuiceController`) | Server broadcasts compact ID-only cues via `ByteNet` unreliable packets (`UnreliableRemoteEvent`); client triggers pooled `ParticleEmitter`s (`<= 28` emitters, `< 260` active particles), golden cashout arcs (`+0.05` pitch/pet), and `80ms` fragile-wall hitstop + micro-shake. |
| `src/ui/*` (`styles.css`, `HUD.ts`, modals, `svgIcons.ts`) | `gui/*` (`ToyBoxStyleSheet`, `HudController`, `ModalController`, `WorldSignageController`, `PolicyVisualGate`) | Map `:root` light-surface & colored-ink tokens to native `StyleSheet`/`StyleRule`/`StyleDerive` + `Janitor` (NO React-Lua); enforce `<= 2` HUD rows, `>= 44x44` targets, V6.6 3D `BillboardGui`/`SurfaceGui`, and `PolicyService` 3D/2D gates. |

---

## 3. Step-by-Step Porting Sequence (V6.6)

### Step 1: Lock `Types.luau`, `ArmCoordinateUtil.luau`, `NetContract.luau`, and `Config/*.luau` (`--!strict`)
1. Port union types (`PlayableWorldId`, `ArmIndex`, `ZoneType`, `RarityTier`, `MutationType`, `SizeTier`, `EasterEggId`, `PrestigeTier`, `YardSkinId`, `SkyIslandId`) as strict Luau literal unions in `Types.luau`.
2. Implement `ArmCoordinateUtil.worldToArmLocal(x, z)` as a 3-step O(1) zero-GC pipeline:
   - **Step 1 (Hub)**: `r^2 <= 26^2` (`676`) -> `zone = "hub"` (center `r <= 7`, market `7 < r <= 16`, `1.35x` boost avenue `16 < r <= 26`).
   - **Step 2 (NE Boss Bridge & Arena)**: First-quadrant `45°` OBB check for `boss_bridge` (`r in [25.0, 50.5]`, `|perp| <= 3.0`) and `boss_arena` (`(x - 52)^2 + (z + 52)^2 <= 24^2`).
   - **Step 3 (Arm & Cloud Sea OOB)**: `|z| >= |x|` quadrant lock (`armIndex 0..3`) + precomputed `COS/SIN` transform to `(localForward, localLateral)`; if `|localLateral| > trackHalfWidth(localForward)` or `localForward > 228`, return `cloud_sea_oob`.
3. **0-Index vs 1-Index Trap**: `armIndex` (`0..3`), `PrestigeTier` (`0..4`), and `StarLevel` (`0..3`) are `0`-based in TS. Use explicit `[0] = ...` dictionary keys or normalize `index + 1` at array boundaries—never mix `#arr` length checks with `0`-indexed tables.

### Step 2: Port Persistence (`DataService.luau` + `SaveCompat.luau` + `ProfileStore`)
Follow Layer 1 & Layer 5 of `roblox-monetization-liveops`:
1. **Hard DataStore Environment Isolation**: Select store name via `RunService:IsStudio()` -> **`"Studio_Dev"`** in Studio vs **`"Prod_V1"`** in live published servers.
2. **Session-Locked Load & Never-Overwrite Iron Law**:
   - Call `PlayerStore:StartSessionAsync("User_" .. tostring(player.UserId), { Cancel = function() return not player:IsDescendantOf(Players) end })`.
   - If `profile == nil`, **kick cleanly** (`"Unable to load save data safely. Please rejoin."`). **NEVER** create or save an empty default profile on load failure.
   - Connect `profile.OnSessionEnd` to freeze mutations, clean up player `Janitor`, remove from `activeProfiles`, and kick if still connected.
   - Run `profile:Reconcile()` + `SaveCompat` (`CURRENT_SAVE_VERSION = 2`) migrating V5/V6.2 -> V6.6 Yard fields (`yardShowcaseLevel`, `activeYardSkin`, `ownedYardSkins`, `unlockedSkyIslands`), `Meta.ProcessedPurchaseIds`, and `Meta.PurchaseAuditLog`.
3. **Critical Active Saves & 30s-Safe Exit**:
   - Call `DataService.SaveNow(player)` (`profile:Save()`) immediately on Robux purchase, Rebirth, World unlock, mythic merge, and Yard/Sky Island unlocks.
   - On `PlayerRemoving`: clean `Janitor`, flush dirty state, call `profile:EndSession()`, clear `activeProfiles[player]`.
   - In `game:BindToClose`: iterate all remaining `activeProfiles`, call `profile:EndSession()`, and yield within Roblox's `30s` shutdown ceiling until drained.
   - Expose an audited 30-day `RestoreSnapshot` rollback hook (`ListVersionsAsync`/`GetVersionAsync`) for LiveOps recovery.

### Step 3: Port Services, Single 3-Stage `ProcessReceipt`, GamePasses & `PolicyService`
Follow Layers 2, 3, and 4 of `roblox-monetization-liveops`:
1. Port every `src/systems/*` manager plus V6.6 `YardService` (`Lv.1–10` deterministic Coin/Robux upgrades, Stage 2 skins, Stage 3 sky islands, visit red-envelope `max(150, round(visitorCoinsPerSec * 12 * (1 + 0.08 * hostYardLevel)))`), `TrackService` (`PivotTo()` theme swaps + `<= 28/28` per-arm pools), and `BossService` into pure `--!strict` `ModuleScript`s accepting `(profileData, now)`.
2. **Single `MarketplaceService.ProcessReceipt` (`ReceiptProcessor.luau`) — 3-Stage Confirm-Write Transaction**:
   - Strictly **ONE** `ProcessReceipt` assignment in the entire repository (`ReceiptProcessor.luau`).
   - **Stage A**: If player/profile is not loaded/active -> return `NotProcessedYet`.
   - **Stage B**: Check persistent **200-entry `Meta.ProcessedPurchaseIds` ring buffer** + in-memory re-entrancy lock; if already recorded -> return `PurchaseGranted` with zero double-grant.
   - **Stage C**: Snapshot rollback state -> grant reward from server `Config/ShopConfig` + push `PurchaseId` + append `Meta.PurchaseAuditLog` (last 50 entries) -> call `DataService.SaveNow(player)` (`profile:Save()`) and await confirmed DataStore write -> **ONLY return `PurchaseGranted` after write succeeds**; on write failure, rollback memory mutations cleanly and return `NotProcessedYet`.
3. **GamePass A–E Monotonic Union**: Query `UserOwnsGamePassAsync` with exponential backoff retry + `PromptGamePassPurchaseFinished` live listener + monotonic union with `profile.Data.ownedPasses` (never revoke on transient API timeout).
4. **Server-Side `PolicyGate.luau`**: Cache `PolicyService:GetPolicyInfoForPlayerAsync(player)` on join (fail-safe restricted), replicate read-only `PolicySnapshot`, hard-block paid RNG when `ArePaidRandomItemsRestricted == true`, and flip `NW-A`/`NW-B` 3D/2D signage to `"FREE TICKETS"` while passing deterministic `Lv.1–10` Yard/Skin/SkyIsland SKUs globally.

### Step 4: Wire `ByteNet` Intents, Rate Limits, Hysteresis & `Janitor`
1. Define typed binary packets in `NetContract.luau` backed by **`ByteNet`** (or fallback `RemoteEvent` with identical runtime validators for headless Lune testing) and route through `NetRouter.luau`.
2. **NEVER call `RemoteFunction:InvokeClient()`**.
3. Throttle server-to-client `StateSnapshot` pushes to `50ms` (`20 Hz`) or dirty deltas; broadcast VFX/SFX cues via unreliable packets (`UnreliableRemoteEvent`).
4. Enforce V6.6 directional hysteresis on arm transitions (`59m` cashout / `62m` start arch / `65m` walk-to-roll / `68m` no-spawn buffer) and bind every connection/task to `Janitor` + `GoodSignal`.

### Step 5: Port V6.6 Dynamic Continent, Hot-Swap Assets & `StarterGui` `StyleSheet`
1. Bootstrap `Workspace` via `WorldBootstrap.luau` into `Hub`, `ArmsFolder/Arm_0..3` (`Yard_i` + `TrackMount_i`), `CloudSea`, and `ActivePools` (`<= 28` candies + `<= 28` wild pets per active arm), plus `AnalyticsService` economy/funnel helpers.
2. Keep `ServerStorage/TrackThemes/{W1..W4}` and `ServerStorage/YardStageModels/*` in canonical North (`Arm_0`, `-Z`) so `< 4ms` `PivotTo()` swaps work seamlessly with `AssetFallbackBuilder.luau` greybox fallbacks (see `roblox-asset-hotswap`).
3. Convert `src/ui/styles.css` `:root` tokens into `ToyBoxStyleSheet.luau` (`StyleSheet` / `StyleRule` / `StyleDerive`) plus V6.6 `BillboardGui`/`SurfaceGui` signage and `PolicyVisualGate`.

---

## 4. Anti-Exploit & Server-Authority Checklist
- [ ] **No Client-Trusted Numbers**: Client NEVER sends coin deltas, pet `coinsPerSec`, snowball radius rewards, or drop results; server derives all values from `ReplicatedStorage/Config/*`.
- [ ] **Runtime Payload Validation**: Every `NetRouter` / `ByteNet` handler validates `typeof`, rejects `NaN` (`v ~= v`) and `±inf` (`math.abs(v) == math.huge`), bounds-checks strings (`#str <= 64`), and validates IDs against config allowlists.
- [ ] **Cooldown & Idempotency Enforcement**: Per-player timestamps enforce `EasterEggService` cooldowns, `LiveOpsService` free spin timer, `redeemCode` once-per-account set, and `8/8` Prank Master single-grant flag.
- [ ] **Rate Limiting**: Each player channel enforces a token-bucket rate limit (e.g., max `10–15` intents/sec) and drops floods cleanly.
- [ ] **Zero `InvokeClient`**: No server script calls `RemoteFunction:InvokeClient()`.
- [ ] **Financial 3-Stage `ProcessReceipt` & Store Isolation**: Strictly 1 `ProcessReceipt` handler (`ReceiptProcessor.luau`), confirmed `SaveNow` before `PurchaseGranted`, rollback on write failure, load-fail Kick (never overwrite), and `Studio_Dev` vs `Prod_V1` isolation.
- [ ] **Server-Enforced `PolicyService`**: `ArePaidRandomItemsRestricted` blocks paid RNG intents on the server AND flips `NW-A`/`NW-B` 3D/2D signage to `"FREE TICKETS"`.

---

## 5. `StreamingEnabled` & Mobile 2GB RAM (`< 500 MB`) Checklist
- [ ] **`Workspace.StreamingEnabled = true`**: `StreamingMinRadius = 160` studs (`40m`), `StreamingTargetRadius = 768` studs (`192m`).
- [ ] **`Persistent` & `Atomic` Streaming Modes**: `Persistent` on the 4 track end landmarks + central Hub fountain; `Atomic` on `Yard_0..3`, `62m` Start Arches, Hub/Zone B stalls, and Boss podium.
- [ ] **Zero 3D Stud Brick Meshes & Zero Pet `Humanoid`s**: Use single `256×256` 2D Stud `MaterialVariant` (`< 0.5 MB` VRAM) and lightweight `Model` + `CFrame` pets (`0` `Humanoid`s).
- [ ] **Per-Arm Pool & Render Caps**: `<= 28` candies + `<= 28` wild pets per active arm; `< 300k tris` single view; `<= 130` DrawCalls; steady-state RAM `< 500 MB`.
- [ ] **Client-Side VFX & Audio Only**: `ParticleEmitter <= 28`, `< 260` active particles (50% high-concurrency downsampling), all triggered locally on clients and cleaned via `Janitor`.
- [ ] **Mobile Safe-Area & Touch Targets**: `StarterGui` respects `ScreenInsets.CoreUISafeInsets`, keeps top HUD `<= 2` rows, collapses secondary actions on compact screens, and maintains `>= 44x44` px-equivalent hitboxes.

---

## 6. Roblox 5-Gate CLI Verification Pipeline (PowerShell 5.1 `;`)

Run via `roblox/scripts/verify_luau.ps1` (see `roblox-studio-toolchain` for full setup & Studio runbook):
1. `selene src tests` -> `0` lint errors
2. `stylua --check src tests` -> `0` formatting diffs
3. `luau-lsp analyze --sourcemap=sourcemap.json src tests` -> `0` `--!strict` type errors
4. `lune run tests/run_all.luau` -> `100%` headless unit + financial red-team tests PASS
5. `rojo build default.project.json -o build.rbxlx` -> clean Rojo build
