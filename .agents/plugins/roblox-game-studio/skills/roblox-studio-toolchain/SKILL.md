---
name: roblox-studio-toolchain
description: Ultimate Lean Roblox Studio engineering stack and verification runbook for Roll A Snowball For Pets! (V6.6). Covers the 60-line Init-to-Start two-phase bootstrapper (explicitly NO Knit, NO heavy ECS, NO React-Lua), Core 4 Wally libraries (ProfileStore, ByteNet, Janitor, GoodSignal), 7-tool Rokit CLI stack with Windows PowerShell 5.1 commands, 5-Gate CLI verification pipeline, Roblox Studio MicroProfiler/Local Server/2GB RAM checks, and Roblox Studio MCP Server pairing with Rojo.
---

# Roblox Studio Ultimate Lean Stack & Toolchain Runbook (`V6.6`)

Use this skill when bootstrapping `roblox/`, configuring `rokit.toml` / `wally.toml` / `default.project.json`, enforcing the **Ultimate Lean Stack**, running the **5-Gate CLI verification pipeline** on Windows PowerShell 5.1, or executing Roblox Studio performance & multiplayer verification.

Cross-references:
- `roblox-luau-porting` — 1:1 TypeScript-to-Luau architecture & porting steps
- `roblox-monetization-liveops` — 5-Layer Zero-Data-Loss & Zero-Dropped-Payment protocol
- `roblox-asset-hotswap` — V6.6 parallel 3D asset & greybox fallback contract

---

## 1. The Ultimate Lean Stack Philosophy (Why Less Beats Framework Bloat)

`Roll A Snowball For Pets!` targets **60 FPS on 2GB RAM mobile devices (`< 500 MB` RAM)** with strict `--!strict` Luau type safety and rapid iteration. We enforce a zero-bloat architecture:

- **60-Line `Init() -> Start()` Two-Phase Bootstrapper** (`server/init.server.luau`, `client/init.client.luau`, `gui/init.client.luau`):
  - **Phase 1 (`Init`)**: Require modules in explicit dependency order; allocate internal tables, `ByteNet` packets, `ProfileStore` handles, `CollisionGroups`, and `Janitor` scopes. **No yielding network calls or cross-service dispatches yet.**
  - **Phase 2 (`Start`)**: Connect `Players.PlayerAdded`, `MarketplaceService.ProcessReceipt` (`ReceiptProcessor` only), `RunService.Heartbeat`, and live loops via `task.spawn`.
- **Explicit Anti-Bloat Bans**:
  - **NO Knit**: Archived upstream, breaks `--!strict` inference with dynamic string-indexed service lookups, and adds unnecessary middleware indirection over direct `require()`.
  - **NO Heavy ECS (Matter / Jecs)**: V6.6 caps active arm pools at **`<= 28` candies + `<= 28` wild pets per active arm** (`<= 4` players/server). Simple typed arrays + `CollectionService` tag batching are faster, zero-GC, and trivially debuggable.
  - **NO React-Lua / Roact**: Native Roblox `StyleSheet` / `StyleRule` / `StyleDerive` + `Janitor`-scoped UI controllers deliver lower memory overhead, native Studio Designer previewing, and full `--!strict` typing without virtual DOM reconciliation cost.

---

## 2. Core 4 Wally Libraries (`roblox/wally.toml`)

Keep third-party dependencies razor-thin:

| Library | Scope | Purpose in V6.6 |
| :--- | :--- | :--- |
| **`ProfileStore`** | Server | Session-locked `DataStoreService` persistence, `StartSessionAsync`, `Reconcile`, `Save`, `EndSession` (see `roblox-monetization-liveops`). |
| **`ByteNet`** *(or optional **`Blink`** IDL)* | Shared | Buffer-based binary packet serialization with automatic schema & `NaN`/type validation; cuts `20 Hz` snapshot & pickup replication bandwidth by **70–90%** vs raw `RemoteEvent` tables. *(Optional `Blink` codegen is acceptable if team adopts compile-time IDL.)* |
| **`Janitor`** | Shared | Deterministic cleanup of `RBXScriptConnection`s, spawned `task` threads, tween handles, and cloned instances on `PlayerRemoving` / `TrackMount` swap / modal close. |
| **`GoodSignal`** | Shared | Fast, zero-memory-leak Lua-side decoupled signals between `Services` and `Controllers` without `BindableEvent` serialization overhead. |
| **`Promise`** *(optional)* | Shared | Optional structured async combinator for multi-step retries (`UserOwnsGamePassAsync`, `PolicyService`, `OrderedDataStore`) if preferred over direct `pcall` + `task.wait` backoff helpers. |

---

## 3. 7-Tool Rokit CLI Stack (`roblox/rokit.toml`)

Pin all 7 tools in `roblox/rokit.toml` (replacing legacy Aftman):

1. **`rokit`** — Fast Rust toolchain manager (`rokit.toml` version locking across machines/CI)
2. **`rojo`** — Two-way / build sync from `roblox/src` to Roblox Studio DataModel (`default.project.json`)
3. **`wally`** — Luau package manager (`wally.toml` -> `Packages/` & `ServerPackages/`)
4. **`selene`** — Static linter catching Roblox/Luau footguns, unused variables, and shadowed globals (`selene.toml`)
5. **`stylua`** — Deterministic Luau code formatter (`stylua.toml`)
6. **`luau-lsp`** — Full `--!strict` static typechecker and IDE language server (`.luaurc` `"languageMode": "strict"`)
7. **`lune`** — Standalone headless Luau runtime for sub-second unit, financial, and red-team fuzz testing (`roblox/tests/run_all.luau`)

### Canonical Rojo DataModel Map (`roblox/default.project.json`)
- `roblox/src/shared` -> `ReplicatedStorage/Shared`
- `roblox/src/config` -> `ReplicatedStorage/Config`
- `roblox/src/server` -> `ServerScriptService/Server`
- `roblox/src/client` -> `StarterPlayer/StarterPlayerScripts/Client`
- `roblox/src/gui` -> `StarterGui/ToyBoxGui`

---

## 4. Windows PowerShell 5.1 Setup & 5-Gate CLI Pipeline

> **Shell Rule**: Windows PowerShell 5.1 does **NOT** support `&&` or `||`. Always chain commands with `;` and check `$LASTEXITCODE`.

### One-Time Machine Setup (PowerShell 5.1)
```powershell
Set-Location d:\RobloxGameDev\roblox
# Or run the bundled helper script:
# powershell -ExecutionPolicy Bypass -File d:\RobloxGameDev\roblox\scripts\setup_toolchain.ps1

rokit install; if ($LASTEXITCODE -ne 0) { throw "rokit install failed" }
wally install; if ($LASTEXITCODE -ne 0) { throw "wally install failed" }
```

### The Mandatory 5-Gate CLI Verification Pipeline (PowerShell 5.1)
Run after every `roblox/` code change (also automated via `roblox/scripts/verify_luau.ps1`):

```powershell
Set-Location d:\RobloxGameDev\roblox

# Gate 1: Static Lint (0 errors)
selene src tests; if ($LASTEXITCODE -ne 0) { throw "Gate 1 (selene) failed" }

# Gate 2: Formatting Check (0 diffs)
stylua --check src tests; if ($LASTEXITCODE -ne 0) { throw "Gate 2 (stylua) failed" }

# Gate 3: --!strict Type Analysis (0 type errors)
luau-lsp analyze --sourcemap=sourcemap.json src tests; if ($LASTEXITCODE -ne 0) { throw "Gate 3 (luau-lsp) failed" }

# Gate 4: Headless Lune Unit + Financial Red-Team Suite (100% PASS)
lune run tests/run_all.luau; if ($LASTEXITCODE -ne 0) { throw "Gate 4 (lune) failed" }

# Gate 5: Clean Rojo Place Build (.rbxlx)
rojo build default.project.json -o build.rbxlx; if ($LASTEXITCODE -ne 0) { throw "Gate 5 (rojo build) failed" }
```

*Tip*: Regenerate `sourcemap.json` before `luau-lsp analyze` whenever new modules are added:
```powershell
rojo sourcemap default.project.json -o sourcemap.json; if ($LASTEXITCODE -ne 0) { throw "rojo sourcemap failed" }
```

---

## 5. Roblox Studio Verification Runbook

Before any Playtest / Milestone / Release sign-off, execute all 5 live Studio checks:

1. **MicroProfiler Frame Budget (`Ctrl + Alt + F6`)**:
   - Record 120 frames during peak action (giant snowball smashing `118m`/`170m` fragile walls + 25 stuck pets + golden cashout arc + Boss bridge fight).
   - Verify frame time stays `< 16.6ms` (60 FPS), `ArmCoordinateUtil.worldToArmLocal` shows **zero GC spikes**, and `TrackMount` `PivotTo()` theme swaps complete in **`< 4ms`**.
2. **4-Player Local Server Multiplayer Test** (`Test` tab -> `Clients and Servers` -> `4 Players` -> `Start`):
   - Confirm all 4 players claim distinct arms (`Arm_0` `-Z`, `Arm_1` `+X`, `Arm_2` `+Z`, `Arm_3` `-X`) with zero gate-jamming (`Players` collision group non-colliding).
   - Test cross-arm visiting through the Hub boost avenue (`r in [16, 26]`) and verify visit red-envelope payouts, `NE` Boss Bridge (`6.0m` width, `>= 4.07m` corner clearance), and `SW-B` Top Gifter statue replication.
   - Force-close one client mid-session and confirm `DataService` `PlayerRemoving` / `OnSessionEnd` drains cleanly with zero duplicate pets or lost coins.
3. **2GB RAM Mobile & Render Budget Audit** (`F9` Developer Console -> `Memory` + `Shift + F2` Render Stats + Device Emulator `iPhone SE / Low-End Android`):
   - Steady-state Client Memory: **`< 500 MB`**
   - Single-view Scene Triangles: **`< 300k tris`**
   - DrawCalls: **`<= 130`**
   - Verify `0` Pet `Humanoid`s, single `256×256` 2D Stud `MaterialVariant` (`< 0.5 MB` VRAM), per-arm caps (`<= 28` candies + `<= 28` wild pets), and `<= 28` active `ParticleEmitter`s / `< 260` active particles.
4. **`StreamingEnabled` Horizon & Integrity Check**:
   - Verify `Workspace.StreamingEnabled = true`, `StreamingMinRadius = 160` studs (`40m`), `StreamingTargetRadius = 768` studs (`192m`).
   - Stand at `SPAWN 46.5m` and Hub center: confirm all **4 track end landmarks (`45–55m`) + central Hub fountain** (`ModelStreamingMode = Persistent`) remain visible on Frame 0 with zero pop-in holes, and `Yard_0..3`, `62m` Start Arches, stalls, and Boss podium stream `Atomic`.
5. **Studio DataStore & Policy Sandbox Verification**:
   - Confirm `F9` server logs show `DataStore = "Studio_Dev"` (never `"Prod_V1"`).
   - Simulate `ArePaidRandomItemsRestricted = true` in `PolicyGate` debug toggle and confirm `NW-A`/`NW-B` 3D signs + 2D wheel flip to `"FREE TICKETS"` while deterministic Yard `Lv.1–10` upgrades remain purchasable.

---

## 6. Official Roblox Studio MCP Server + Rojo Pairing

Pair the **official Roblox Studio MCP Server** with **Rojo** so each tool does what it does best with zero source-of-truth conflict:

- **Rojo owns ALL `.luau` code & config** (`rojo serve default.project.json`):
  - Every `Script`, `LocalScript`, and `ModuleScript` is edited in Git (`roblox/src/`) and synced one-way into Studio. Never hand-edit synced scripts inside Studio.
- **Roblox Studio MCP Server owns live Studio inspection, 3D scene placement, and runtime checks**:
  - Inspect live `Workspace` / `ServerStorage` hierarchies, `ModelStreamingMode`, `CollisionGroups`, and `CollectionService` tags.
  - Validate placed `MeshPart` pivots (`PrimaryPart` at `(0,0,0)` facing `-Z`), triangle counts, and spatial clearances (`44–46m` Divider Band, `46.5m` spawn, `62m` Start Arch `22m` span, `>= 4.07m` Boss Bridge corner clearance).
  - Run targeted Studio playtest/output diagnostics without breaking Rojo's code ownership.
- **Golden Rule**: Never let MCP edits overwrite Rojo-managed `.luau` files; export any Studio-authored 3D model changes back into `ServerStorage` / `.rbxm` asset packages per `roblox-asset-hotswap`.
