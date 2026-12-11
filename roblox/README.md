# Roll A Snowball For Pets! — Roblox V6.6 Lean `--!strict` Luau Foundation

Rojo + `--!strict` Luau production architecture for **Roll A Snowball For Pets!** (V6.6 Crossroad Hub + 4-Arm Dynamic Racetrack, Zero-Data-Loss, Zero-Dropped-Payment).

## Local Toolchain Readiness Audit (Observed on Host)

| Tool | Status | Observed Version / Path |
| :--- | :--- | :--- |
| `rokit` | **INSTALLED** | `rokit 1.2.0` (`C:\Users\WIN10\.rokit\bin\rokit.exe`) |
| `rojo` | **INSTALLED** | `Rojo 7.7.1` (`C:\Users\WIN10\.rokit\bin\rojo.exe`) |
| `wally` | **INSTALLED** | `wally 0.3.2` (`C:\Users\WIN10\.rokit\bin\wally.exe`) |
| `selene` | **INSTALLED** | `selene 0.32.0` (`C:\Users\WIN10\.rokit\bin\selene.exe`) |
| `stylua` | **INSTALLED** | `stylua 2.6.0` (`C:\Users\WIN10\.rokit\bin\stylua.exe`) |
| `RobloxStudio` | **INSTALLED** | `RobloxStudioBeta.exe` (`%LOCALAPPDATA%\Roblox\Versions\version-1c723b482cbb4ba4`) |
| `luau-lsp` | **INSTALLED** | `1.42.0` (`C:\Users\WIN10\.rokit\bin\luau-lsp.exe`, pinned in `rokit.toml`) |
| `lune` | **INSTALLED** | `lune 0.10.2` (`C:\Users\WIN10\.rokit\bin\lune.exe`, pinned in `rokit.toml`) |
| `aftman` | **MISSING** | Legacy manager; replaced by Rokit 1.2.0 |

## Quickstart (Windows PowerShell 5.1)

```powershell
# 1. Install missing Rokit tools (luau-lsp, lune) from roblox/rokit.toml
.\roblox\scripts\setup_toolchain.ps1

# 2. Run the 5-Gate Luau verification pipeline
.\roblox\scripts\verify_luau.ps1

# 3. Sync with Roblox Studio
cd roblox; rojo serve default.project.json
```

## Architecture & DataModel Mapping (`default.project.json`)

- `src/shared` -> `ReplicatedStorage/Shared`
  - `Types.luau`: Strict exported type contracts (`PlayableWorldId`, `ArmIndex`, `ZoneType`, `YardSkinId`, `SkyIslandId`, `PlayerSaveData`, `PurchaseAuditEntry`, `PolicySnapshot`, `ReceiptDecision`, `StateSnapshot`, etc.)
  - `ArmCoordinateUtil.luau`: O(1) zero-GC 3-step `worldToArmLocal(x, z)` (Hub -> NE 45° Boss Bridge/Arena -> Arm 0..3 + `trackHalfWidth` + `cloud_sea_oob` + `59/62/65/68m` hysteresis)
  - `NetContract.luau`: Channel registry & strict runtime validators (`isFiniteNumber`, `isValidId`, `isValidString`) ready for `ByteNet` or `RemoteEvent`
  - `AssetContract.luau`: Canonical `ReplicatedStorage/Assets/*`, `ServerStorage/TrackThemes/{W1..W4}`, `ServerStorage/YardStageModels/*`, 5 `CollisionGroups`, `CollectionService` tags, and mobile memory caps
  - `AssetFallbackBuilder.luau`: Deterministic greybox `Model` builder (decoupled `Hitbox`/`Visual`, `PrimaryPart`, `StickAttachment`, zero `Humanoid`, zero scripts)
- `src/config` -> `ReplicatedStorage/Config`
  - `WorldConfig.luau`: Frozen V6.6 W1–W4 worlds, arm layout, fragile walls, `CORE_CODEX_SPECIES_COUNT = 40`
  - `ShopConfig.luau`: Frozen 5 orthogonal GamePasses, 49 R$ Starter Pack, Dev Products, deterministic Yard Lv.1–10 & biome skin / sky-island SKUs
- `src/server` -> `ServerScriptService/Server`
  - `init.server.luau`: Lean two-phase `Init()` -> `Start()` bootstrapper (zero Knit bloat)
  - `core/SaveCompat.luau`: Pure default save factory (`CURRENT_SAVE_VERSION = 2`), V5/V6.2 -> V6.6 lossless migration, NaN/Inf scrubbing
  - `core/DataService.luau`: `ProfileStore` wrapper with `Studio_Dev` vs `Prod_V1` isolation, session locking + freeze/kick on `OnSessionEnd`, never-overwrite-on-load-fail kick policy, `SaveNow`, `BindToClose`, `RestoreSnapshot`, and injectable mock store adapter for headless Lune tests
  - `core/ReceiptProcessor.luau`: **Single authoritative `MarketplaceService.ProcessReceipt` owner** implementing the 3-stage financial transaction (unloaded -> `NotProcessedYet`, 200-ID persistent ring-buffer + re-entrancy idempotency, snapshot-rollback on write failure) + monotonic union `SyncGamePasses`
  - `core/PolicyGate.luau`: Server-side `PolicyService` cache (`CanUsePaidRandom`, read-only `PolicySnapshot`)
  - `core/NetRouter.luau`: Zero-client-trust intent router, per-player token bucket rate limiter, runtime validation, zero `InvokeClient`
  - `core/WorldBootstrap.luau`: 5 `CollisionGroups`, `StreamingEnabled` (`160/768`), canonical Workspace folders, `AnalyticsService` helper
- `src/client` -> `StarterPlayer/StarterPlayerScripts/Client`
- `src/gui` -> `StarterGui/ToyBoxGui`
