---
name: roblox-monetization-liveops
description: Financial-grade 5-Layer Zero-Data-Loss and Zero-Dropped-Payment architecture for Roll A Snowball For Pets! (V6.6 Roblox Studio --!strict Luau). Use when implementing or auditing ProfileStore session locking, the single ProcessReceipt 3-stage transaction (ReceiptProcessor.luau), GamePass A-E monotonic union, PolicyService global compliance, Studio_Dev vs Prod_V1 DataStore isolation, 30-day rollback hooks, AnalyticsService economy/funnel telemetry, or Top Gifter leaderboards.
---

# Roblox Monetization, Persistence & LiveOps Protocol (`Roll A Snowball For Pets!` · V6.6)

Use this skill whenever designing, implementing, or auditing Roblox `DataStoreService` persistence, `MarketplaceService` Robux monetization, `PolicyService` compliance, disaster recovery, or LiveOps telemetry in `--!strict` Luau.

Cross-references:
- `roblox-luau-porting` — 1:1 TypeScript-to-Luau module mapping, `ArmCoordinateUtil`, and anti-exploit contracts
- `roblox-studio-toolchain` — Ultimate Lean Stack (`Init -> Start`, Core 4 Wally libs, 7-tool Rokit CLI, 5-Gate pipeline)
- `roblox-asset-hotswap` — V6.6 `AssetContract` (`SW-B` 4.5m Top Gifter statue, `NW-A`/`NW-B` 3D compliance signage)

---

## Financial-Grade 5-Layer Zero-Data-Loss & Zero-Dropped-Payment Charter

In live Roblox production, **lost veteran saves** and **charged-but-ungranted Robux receipts** are P0 game-killing incidents. Every server build MUST enforce all 5 layers below without exception.

---

### Layer 1: `ProfileStore` Session Locking & Never-Overwrite Iron Law (`DataService.luau`)

- **Key Schema**: Always key player profiles strictly by `"User_" .. tostring(player.UserId)` (never username).
- **Session Lock Acquisition**:
  ```luau
  local profile = PlayerStore:StartSessionAsync("User_" .. tostring(player.UserId), {
      Cancel = function()
          return not player:IsDescendantOf(Players)
      end,
  })
  ```
- **IRON LAW — Never Overwrite on Load Failure**:
  - If `profile == nil` (DataStore outage, timeout, or unresolved remote lock), **kick the player cleanly** (`"Unable to load your save safely. Please rejoin in a moment."`).
  - **NEVER** spawn an empty/default fallback profile and save it over an existing player key — doing so permanently wipes veteran inventories, Robux passes, and pet collections.
- **Session-End Lock Freeze (`OnSessionEnd`)**:
  - Immediately connect `profile.OnSessionEnd`: freeze mutating gameplay actions for that player, release per-player `Janitor` connections, clear `activeProfiles[player]`, and kick if `player:IsDescendantOf(Players)` (handles server steal / hop safely).
- **Schema Versioning & Lossless Migration (`SaveCompat.luau`)**:
  - Run `profile:Reconcile()` followed by deterministic `schemaVersion` (`CURRENT_SAVE_VERSION = 2`) migrations and `_saveCompat` sanitization on every load:
    - Migrate V5 / V6.2 saves to **V6.6 Yard fields**:
      - `yardShowcaseLevel: number` (`1..10`, clamped default `1`)
      - `activeYardSkin: YardSkinId` (`"default" | "arctic_xmas" | "tropical_resort" | "pastel_cyber" | "festive_newyear"`)
      - `ownedYardSkins: { YardSkinId }`
      - `unlockedSkyIslands: { SkyIslandId }` (`"L1" | "R1" | "L2" | "R2"`)
    - Ensure `Meta.ProcessedPurchaseIds` (`{ string }`) and `Meta.PurchaseAuditLog` (`{ PurchaseAuditEntry }`) exist.
    - Scrub `NaN` (`v ~= v`), `±inf`, negative balances, duplicate IDs, and invalid Easter egg / species IDs.
- **Immediate Active Save (`DataService.SaveNow(player)` / `profile:Save()`)**:
  - Do NOT rely solely on ProfileStore's background autosave loop for high-value milestones. Immediately call `profile:Save()` on:
    1. Any Robux Dev Product or GamePass grant
    2. Rebirth / Prestige tier promotion
    3. World unlock (`W2` / `W3` / `W4`)
    4. Mythic pet merge / Titan unlock
    5. Deterministic Yard Stage upgrade (`Lv.1–10`), skin purchase, or Sky Island unlock (`L1`/`R1`/`L2`/`R2`)
- **Graceful Exit & 30s-Safe `BindToClose()` Drain**:
  - `Players.PlayerRemoving`: tear down player `Janitor`, flush dirty transient state, call `profile:EndSession()`, remove from `activeProfiles`.
  - `game:BindToClose`: iterate all remaining `activeProfiles`, call `profile:EndSession()`, and yield with a bounded safety ceiling (`<= 28s`, staying safely inside Roblox's hard `30s` shutdown budget) until all active sessions finish draining.

---

### Layer 2: Single `ProcessReceipt` 3-Stage Transaction (`ReceiptProcessor.luau`)

- **Single-Assignment Iron Law**: There MUST be **strictly ONE** `MarketplaceService.ProcessReceipt = ...` assignment in the entire game, owned exclusively by `roblox/src/server/core/ReceiptProcessor.luau`. Multiple assignments silently overwrite each other and drop paid Robux products.
- **3-Stage Confirm-Write-Before-Grant Transaction**:
  1. **Stage A — Profile Availability Guard**:
     - Resolve `player = Players:GetPlayerByUserId(receiptInfo.PlayerId)` and check `DataService.GetActiveProfile(player)`.
     - If the player is offline or their `profile` is not loaded/active, return `Enum.ProductPurchaseDecision.NotProcessedYet` immediately. Roblox will safely retry when the player loads or rejoins.
  2. **Stage B — Persistent Idempotency Ring Buffer & Re-Entrancy Lock**:
     - Check an in-memory per-`PurchaseId` lock (rejects concurrent overlapping invocations with `NotProcessedYet`).
     - Check `profile.Data.Meta.ProcessedPurchaseIds` (persistent **200-entry FIFO ring buffer**).
     - If `receiptInfo.PurchaseId` is already recorded, return `Enum.ProductPurchaseDecision.PurchaseGranted` **without granting a second time**.
  3. **Stage C — Atomic Grant + Confirmed DataStore Commit + Rollback on Failure**:
     - Look up the SKU strictly from server-authoritative `ReplicatedStorage/Config/ShopConfig` (`starter_pack` 49 R$, `dev_gold_rain` 79 R$, `dev_aurora_party` 99 R$, `dev_wish_star` 149 R$, `dev_feast_meal` 49 R$, deterministic Yard `Lv.1–10` / Skin / SkyIsland SKUs). Reject unknown `ProductId` with `NotProcessedYet` + server alert.
     - Capture a clean rollback snapshot of mutated save fields before applying changes.
     - Apply the reward in memory, push `receiptInfo.PurchaseId` into the 200-entry `Meta.ProcessedPurchaseIds` ring buffer (evicting oldest beyond 200), and append a structured entry to `Meta.PurchaseAuditLog` (capped at the **last 50 entries**: `purchaseId`, `productId`, `skuId`, `robuxSpent`, `timestamp`).
     - Call `DataService.SaveNow(player)` (`profile:Save()`) and **await confirmed DataStore persistence**.
     - **ONLY return `Enum.ProductPurchaseDecision.PurchaseGranted` after the DataStore write succeeds.**
     - If `SaveNow` fails or throws, **roll back all in-memory reward, `ProcessedPurchaseIds`, and `PurchaseAuditLog` mutations**, release the re-entrancy lock, log a critical alert, and return `Enum.ProductPurchaseDecision.NotProcessedYet` so Roblox safely retries without double-granting or dropping the purchase.

---

### Layer 3: GamePass A–E Monotonic Union (`ReceiptProcessor.luau` / `MonetizationService`)

Orthogonal 5-Pass lineup (all `< 400 R$`, zero P2W world locks):
- `pass_a` (`149 R$`): Magnetic Blizzard Ball (manual roll boost)
- `pass_b` (`199 R$`): Super Magnet & Elf Drones Auto-Catch (AFK/auto loop + 12h offline)
- `pass_c` (`299 R$`): Golden Giant 2x VIP (2x Coins, +50% ball cap, +2 equip slots, batch merge)
- `pass_d` (`249 R$`): Aurora Titan Crown (2x mutation luck, 15% jump-star, Titan size)
- `pass_e` (`149 R$`): Portable Beam & Instant Recall (`0s` fly to deep track `180m` / unlocked world + vertical meteor stun `+50%`)

**Monotonic Union Ownership Protocol**:
1. On `PlayerAdded` (after `profile` loads), query `MarketplaceService:UserOwnsGamePassAsync(player.UserId, passAssetId)` wrapped in **exponential backoff retry** (e.g., 3 attempts: `0.5s`, `1.5s`, `3.5s`).
2. Connect `MarketplaceService.PromptGamePassPurchaseFinished` live listener so in-server purchases activate within `< 1s` with celebratory VFX/SFX and immediate `DataService.SaveNow(player)`.
3. Compute ownership as the **monotonic union**: `effectiveOwned = apiOwned or profile.Data.ownedPasses[passId]`.
   - Whenever `apiOwned == true` (including web-page purchases made outside the game or gifted passes), persist `profile.Data.ownedPasses[passId] = true` and flush via `SaveNow`.
   - **NEVER revoke** an already-persisted `ownedPasses[passId]` when `UserOwnsGamePassAsync` throws a transient HTTP/API timeout.

---

### Layer 4: `PolicyService` Global Compliance (`PolicyGate.luau`)

1. **Server-Side Join Cache**: On `PlayerAdded`, call `PolicyService:GetPolicyInfoForPlayerAsync(player)` inside `pcall` (with retry; fail-safe to **restricted** defaults if the API fails so no region ever receives illegal paid RNG).
2. **Read-Only Client Replication**: Send a minimal `PolicySnapshot` (`arePaidRandomItemsRestricted`, `isPaidItemTradingAllowed`, `allowedExternalLinkReferences`) to the player so `PolicyVisualGate` updates 2D modals and 3D `NW-A`/`NW-B` market stall signage immediately.
3. **Hard Server-Side Paid-RNG Gate**:
   - When `ArePaidRandomItemsRestricted == true`, the server **hard-blocks** all Robux-funded random wheel spins (`29 R$` wheel) and paid RNG crates in `NetRouter` / `ReceiptProcessor`.
   - Simultaneously flip `NW-A`/`NW-B` 3D stall signs and 2D UI buttons to the compliant **`"FREE TICKETS"`** pathway (daily/playtime free wheel tickets & coin crates remain playable).
4. **Global Deterministic SKUs (Pass Everywhere)**:
   - Deterministic V6.6 Yard upgrades (**Stage 1 `Lv.1–3` `79 R$`**, **Stage 2 `Lv.4–6` `149 R$` + `99–149 R$` biome skins**, **Stage 3 `Lv.7–10` `199/299 R$` Sky Islands `Island_L1/R1/L2/R2`**), 5 GamePasses, `49 R$` Starter Pack, and server-wide Dev Products contain **zero paid randomness** and remain 100% compliant globally.

---

### Layer 5: LiveOps Disaster Recovery, Observability & Cross-Server Leaderboards

1. **Environment DataStore Hard Isolation**:
   - Switch store name strictly via `RunService:IsStudio()`:
     - Studio testing: **`"Studio_Dev"`**
     - Published live servers: **`"Prod_V1"`**
   - Prevents Studio QA tests or mock currency edits from ever contaminating live production player saves.
2. **30-Day DataStore Version History Rollback Hook**:
   - Expose an audited admin-only server utility (`DataService.RestoreSnapshot(targetUserId, targetTimestampOrVersion)`) backed by `DataStore:ListVersionsAsync(key, Enum.SortDirection.Descending, minDate, maxDate)` and `DataStore:GetVersionAsync(key, version)`.
   - Must force-release or verify no live active session lock before committing the restored snapshot, writing a rollback entry into `Meta.PurchaseAuditLog`.
3. **Roblox `AnalyticsService` Telemetry & Anomaly Alerts**:
   - **`LogFunnelStepEvent`**: Track onboarding & retention funnels:
     - First-60s funnel (`Spawn_46.5m` -> `First_Candy_3s` -> `First_Pet_Stick_5s` -> `First_Cashout_15s` -> `First_Upgrade_45s`)
     - `49 R$` Starter Pack trigger (`>= 90s` / first pet-burst spotlight) -> prompt -> conversion
     - World progression drop-off (`W1` -> `W2` -> `W3` -> `W4` unlock timings)
   - **`LogEconomyEvent`**: Record every Coins source (`Cashout`, `Boss`, `VisitRedEnvelope`, `OfflinePinata`, `EasterEgg`) and sink (`YardUpgrade`, `WorldUnlock`, `PetMerge`, `SnowballUpgrade`), tagging virtual currency flow to flag **inflation anomalies** (e.g., coins-per-minute spike `> 5x` expected curve).
4. **Cross-Server Top Gifter Leaderboard (`SW-B` 4.5m Golden Statue)**:
   - Track cumulative gift/server-event Robux contributions (`dev_gold_rain`, `dev_aurora_party`, `dev_wish_star`, neighbor gifts) in a throttled `OrderedDataStore` (weekly/all-time scopes) paired with `MemoryStoreService` sorted map for low-latency cross-server sync (`60–120s` refresh cadence to respect DataStore budgets).
   - Broadcast the #1 donor `UserId` + display metadata to drive the **`SW-B` `4.5m` (`18 studs`) Golden Top Gifter Statue** (`Players:GetHumanoidDescriptionFromUserIdAsync` applied safely inside `pcall` with fallback rig).

---

## Pre-Release Financial & LiveOps Audit Checklist

- [ ] **Single `ProcessReceipt`**: `rg "ProcessReceipt" roblox/src` returns **exact count = 1** (`ReceiptProcessor.luau`).
- [ ] **No Load-Fail Wipe**: Automated Lune test proves DataStore load failure kicks the player and **never** writes an empty default over an existing save.
- [ ] **3-Stage Commit & Rollback**: Automated Lune tests prove: unloaded profile -> `NotProcessedYet`; duplicate `PurchaseId` -> `PurchaseGranted` with 0 double-grant; DataStore write failure -> full memory rollback + `NotProcessedYet`; ring buffer caps at `200` IDs; audit log caps at `50` entries.
- [ ] **GamePass A–E Monotonic Union**: Automated test proves transient `UserOwnsGamePassAsync` error never revokes an owned pass and web/gifted pass merges cleanly.
- [ ] **`PolicyService` Fail-Safe**: `ArePaidRandomItemsRestricted == true` hard-blocks paid RNG on server AND flips `NW-A`/`NW-B` 3D/2D UI to `"FREE TICKETS"`, while allowing deterministic Yard `Lv.1–10` / skin / sky island SKUs.
- [ ] **Store Isolation & Recovery**: `Studio_Dev` vs `Prod_V1` verified; 30-day `ListVersionsAsync`/`GetVersionAsync` rollback hook present; `AnalyticsService` funnels & economy events wired; Top Gifter `OrderedDataStore`/`MemoryStoreService` refresh throttled (`>= 60s`).
