---
name: roblox-luau-porting
description: Step-by-step TypeScript-to-Roblox Studio Luau and Rojo porting guide for Roll A Snowball For Pets!. Use when scaffolding Rojo/Aftman/Wally, mapping src/shared, src/config, src/systems, src/core, src/art3d, src/vfx, and src/ui to --!strict Luau modules, wiring ProfileStore session locking and ProcessReceipt, or auditing anti-exploit RemoteEvents, PolicyService, and StreamingEnabled mobile budgets.
---

# Roblox Luau & Rojo Porting Guide (`Roll A Snowball For Pets!`)

Use this skill when designing TypeScript prototype code that must stay 1:1 portable to Roblox Studio, or when porting `src/` modules into a production `--!strict` Luau + Rojo project.

---

## 1. Rojo, Toolchain & Wally Dependencies

Pin CLI tools in `aftman.toml` (or `rokit.toml`) and packages in `wally.toml`:
- **CLI Tools**: `rojo`, `wally`, `selene` (static analyzer), `stylua` (formatter), `luau-lsp`.
- **Wally Packages** (`server-dependencies` / `dependencies`):
  - `ProfileStore` (or `ProfileService`) for session-locked `DataStoreService` persistence
  - `Janitor` (or `Maid`) for scoped connection/instance/task cleanup
  - `Signal` for decoupled server/client events
- **Rojo Tree (`default.project.json`)**:
  - `src/shared` -> `ReplicatedStorage/Shared`
  - `src/config` -> `ReplicatedStorage/Config`
  - `src/server` -> `ServerScriptService/Services`
  - `src/client` -> `StarterPlayer/StarterPlayerScripts/Controllers`
  - `src/gui` -> `StarterGui`

---

## 2. 1:1 TypeScript -> Roblox Luau / Rojo Module Mapping

| Web Prototype (`src/`) | Roblox Studio / Rojo Target | Porting & Authority Notes |
| :--- | :--- | :--- |
| `src/shared/types.ts` | `ReplicatedStorage/Shared/Types.luau` | Pure `--!strict` exported `type` contracts (`PlayerSaveData`, `GameStateSnapshot`, `PetInstance`, `EasterEggId`). Zero runtime side effects. |
| `src/config/*.ts` (`worlds`, `pets`, `upgrades`, `shop`, `quests`, `calendar`, `achievements`, `liveops`, `easterEggs`, `index`) | `ReplicatedStorage/Config/*.luau` | Pure `ModuleScript` data tables wrapped in `table.freeze`. Preserve `CORE_CODEX_SPECIES == 40`, `UNIFIED_WORLD_BOUNDS`, `HOME_BASE_PLOTS` (slots `0..5`), and `EASTER_EGG_CONFIGS` (`8` eggs). |
| `src/systems/*` (`EconomyManager`, `PetManager`, `FarmManager`, `MonetizationManager`, `QuestManager`, `CalendarManager`, `AchievementManager`, `LiveOpsManager`, `EventManager`, `EasterEggManager`, `_saveCompat`, `index`) | `ServerScriptService/Services/*.luau` | Headless pure-TS managers port 1:1 into server-authoritative Luau services keyed by `Player`. Client NEVER runs or mutates economy/pet/egg state. |
| `src/core/SaveManager.ts` + `src/systems/_saveCompat.ts` | `ServerScriptService/Services/DataService.luau` | Replace `localStorage` with `ProfileStore` (`"User_" .. tostring(player.UserId)`), `Reconcile()`, `CURRENT_SAVE_VERSION = 2` migrations, `PlayerRemoving`, and `BindToClose`. |
| `src/core/GameEngine.ts` + `SnowballController.ts` + `WorldManager.ts` + `InputManager.ts` + `TutorialGuide.ts` + `src/main.ts` | Split: `ServerScriptService/Services/*` + `StarterPlayerScripts/Controllers/*` | Server owns snowball pop/gate/boss/thief-bear authority & `50ms` (`20 Hz`) snapshot pushes. Client (`SnowballClient.client.luau`, `CameraController.luau`, `SkyController.luau`) owns `RunService.Heartbeat` roll interpolation, CFrame spin, orbit camera, and raycast intents. |
| `src/core/AIAgents.ts` | Native Multiplayer (`Players.MaxPlayers = 6`) | Real players occupy the 6 `HOME_BASE_PLOTS` slots (`slotIndex` `0..5`; normalize via `slotIndex + 1` at Luau array boundaries or expand `HOME_BASE_PLOTS` before raising `MaxPlayers` to 8–10). Optionally keep `1..2` showcase NPCs only when slots are vacant. |
| `src/art3d/*` (`SkyDomeBuilder`, `WorldBuilder`, `BaseBuilder`, `PetFactory`, `SnowballMesh`, `AvatarFactory`, `index`) | `Workspace/UnifiedContinent` + `ReplicatedStorage/Assets` | 6-face `Sky` + `Lighting.Atmosphere` (`Future`), `MeshPart` (`SmoothPlastic`/`Neon`), 25-pet Fibonacci `WeldConstraint` mounts on snowball, `BasePlot` Tier `0..4` visibility toggles. |
| `src/vfx/*` (`ParticleSystem`, `SoundEngine`, `JuiceEffects`, `index`) | Client `SoundService`, `ParticleEmitter`, `TweenService`, `Camera` | Server broadcasts compact VFX cues via `RemoteEvent`; client triggers pooled `ParticleEmitter:Emit()`, pitch-scaled Sticky Fever audio, and `80ms` camera micro-shake. |
| `src/ui/*` (`styles.css`, `HUD.ts`, modals, `svgIcons.ts`) | `StarterGui` + `StyleSheet` / `StyleRule` / `StyleDerive` | Map `:root` light-surface & colored-ink tokens to `StyleSheet:SetAttribute`, `UICorner`, `UIStroke`, `UIGradient`, and crisp vector `ImageLabel` icons (`>= 44x44` touch parity). |

---

## 3. Step-by-Step Porting Sequence

### Step 1: Lock `Types.luau` and `Config/*.luau` (`--!strict`)
1. Port union types (`PlayableWorldId`, `RarityTier`, `MutationType`, `SizeTier`, `EasterEggId`, `PrestigeTier`) as strict Luau string/number literal unions in `Types.luau`.
2. Port all `src/config/*.ts` tables and pure formula helpers (`getWorldIdForPosition`, `getWorldEffectiveUnlockCost`, `getFeedCostCoins`).
3. **0-Index vs 1-Index Trap**: `HOME_BASE_PLOTS` uses `slotIndex` `0..5` and `StarLevel` uses `0..3`. Store explicit `[0] = ...` dictionary keys or normalize `slotIndex + 1` at the array boundary—never mix `#arr` length checks with `0`-indexed tables!

### Step 2: Port Persistence (`DataService.luau` + `ProfileStore`)
1. Create a `ProfileStore` using template `createDefaultSaveData()` matching `PlayerSaveData` (`version = 2`).
2. On `PlayerAdded`:
   - Call `ProfileStore:StartSessionAsync("User_" .. player.UserId, { Cancel = function() return not player:IsDescendantOf(Players) end })`.
   - If `profile == nil`, kick player cleanly (`"Unable to load save data. Please rejoin."`).
   - Connect `profile.OnSessionEnd` to clean up `Janitor` and kick if still in server.
   - Run `profile:Reconcile()` + `_saveCompat` migration (`sanitizeEasterEggIds`, `discoveredSpeciesIds`, `unlockedWorlds`), then store in `activeProfiles[player]`.
3. On `PlayerRemoving`: cancel pending tasks via player `Janitor`, flush dirty transient state, call `profile:EndSession()`, clear `activeProfiles[player]`.
4. In `game:BindToClose`: loop all remaining `activeProfiles`, call `profile:EndSession()`, and yield until all sessions finish closing.

### Step 3: Port `src/systems/*` & Monetization / Policy Gates
1. Port each manager in `src/systems/` to a server `ModuleScript` accepting `(profileData, now)` where `now = workspace:GetServerTimeNow()` (or `os.time()`).
2. Wire `MarketplaceService.ProcessReceipt`:
   - Look up `receiptInfo.PlayerId` -> loaded `profile`. If not loaded yet, return `Enum.ProductPurchaseDecision.NotProcessedYet`.
   - Check `processedReceiptIds` inside `profile.Data` (keep last ~100 IDs). If already present, return `PurchaseGranted` without double-granting.
   - Grant the Dev Product (`starter_pack`, `server_event_*`, `calendar_catchup`, `wheel_spin`), record `PurchaseId`, and return `PurchaseGranted`.
3. Wire `PolicyService:GetPolicyInfoForPlayerAsync(player)` on join:
   - Cache `policyInfo` in player session state.
   - If `policyInfo.ArePaidRandomItemsRestricted == true`, disable Robux-purchased random wheel spins (`mode == 'robux'`) while keeping earned ticket / free timer spins compliant.

### Step 4: Wire `RemoteEvent` Intents, Rate Limits & `Janitor`
1. Group remotes under `ReplicatedStorage/Remotes` (`Intent` `RemoteEvent`s or typed per-domain remotes: `WorldIntent`, `PetIntent`, `UpgradeIntent`, `ShopIntent`, `LiveOpsIntent`, `EasterEggIntent`, `StateSnapshot`).
2. Never use `RemoteFunction:InvokeClient()`.
3. Throttle server-to-client `StateSnapshot` replication to `50ms` (`20 Hz`) or dirty-field deltas; send VFX/popups via an `UnreliableRemoteEvent` where packet drop is acceptable (floating coin popups, confetti bursts).
4. Bind every connection (`PlayerAdded`, `CharacterAdded`, `ProximityPrompt.Triggered`, `Heartbeat`) into a `Janitor` so disconnects leave zero lingering references.

### Step 5: Port 3D Continent & `StarterGui` `StyleSheet`
1. Place `Workspace/UnifiedContinent` zones inside explicit `Model` containers matching `W1`..`W4` and `Plaza` `zRange` bounds.
2. Convert `src/ui/styles.css` `:root` tokens into a root `StyleSheet` (`Studio`) using `StyleRule` selectors and `StyleDerive` per modal/HUD `ScreenGui`.

---

## 4. Anti-Exploit & Server-Authority Checklist
- [ ] **No Client-Trusted Numbers**: Client NEVER sends coin deltas, pet `coinsPerSec`, snowball radius rewards, or drop results; server derives all values from `ReplicatedStorage/Config/*`.
- [ ] **Runtime Payload Validation**: Every `OnServerEvent` checks `typeof`, rejects `NaN` (`v ~= v`) and `±inf` (`math.abs(v) == math.huge`), bounds-checks strings (`#str <= 64`), and validates IDs against config dictionaries.
- [ ] **Cooldown & Idempotency Enforcement**: Per-player timestamps enforce `EasterEggManager` per-egg cooldowns, `LiveOpsManager` free spin timer, `redeemCode` once-per-account set, and `8/8` Prank Master single-grant flag.
- [ ] **Rate Limiting**: Each player remote channel enforces a minimum interval / token bucket (e.g., max 10–15 intents/sec) and drops/logs floods without crashing.
- [ ] **Zero `InvokeClient`**: No server script calls `RemoteFunction:InvokeClient()`.
- [ ] **Idempotent `ProcessReceipt`**: `PurchaseId` is checked and stored inside `ProfileStore` before returning `PurchaseGranted`.
- [ ] **PolicyService Gate**: `ArePaidRandomItemsRestricted` blocks paid RNG purchases cleanly per player policy.

---

## 5. `StreamingEnabled` & Mobile 2GB Memory Budget Checklist
- [ ] **`Workspace.StreamingEnabled = true`**: Enabled for the 940m unified continent (`StreamingIntegrityMode = PauseOutsideLoadedArea` only if needed around world gates; prefer smooth `MinimumRadius`/`TargetRadius` tuning).
- [ ] **`ModelStreamingMode = Atomic`**: Set on `HOME_BASE_PLOTS`, the 3 world gates, boss podium, and 4 towering biome landmarks so props never stream in half-missing.
- [ ] **Shared Meshes & Zero Per-Part Scripts**: Reuse `MeshPart` IDs and drive animated props (Ferris wheel, W3 mecha rings, dragon pagoda lanterns) via client-side `CollectionService` tags rather than 100+ server `Script`s.
- [ ] **Client-Side VFX & Audio Only**: All `ParticleEmitter` bursts, `SoundService` SFX, and `TweenService` UI popups execute locally on clients; server never creates `ParticleEmitter` instances per coin pop.
- [ ] **Strict `Janitor` Cleanup**: `PlayerRemoving` destroys player `BasePlot` pets, snowball welds, and `Janitor` tasks—verify `Stats` -> `Memory` stays flat across repeated joins/leaves and world teleports.
- [ ] **Mobile Safe-Area & Touch Targets**: `StarterGui` respects `ScreenInsets.CoreUISafeInsets`, keeps top HUD `<= 2` rows, collapses secondary actions on `< 768px` / `390x844`, and maintains `>= 44x44` px-equivalent hitboxes.
