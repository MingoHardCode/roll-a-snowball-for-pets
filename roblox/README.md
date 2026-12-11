# Roll A Snowball For Pets! — Roblox V6.6 / V6.7 Lean `--!strict` Luau Foundation

Rojo + `--!strict` Luau production architecture for **Roll A Snowball For Pets!** (V6.6 Crossroad Hub + 4-Arm Dynamic Racetrack, Zero-Data-Loss, Zero-Dropped-Payment), unified with `SceneReconstructor.luau` and the Web Tripo Studio 3D pipeline.

## Local Toolchain Readiness Audit (Observed on Host)

| Tool / Component | Status | Observed Version / Path |
| :--- | :--- | :--- |
| `rokit` | **INSTALLED** | `rokit 1.2.0` (`C:\Users\WIN10\.rokit\bin\rokit.exe`) |
| `rojo` | **INSTALLED** | `Rojo 7.7.1` (`C:\Users\WIN10\.rokit\bin\rojo.exe`) |
| `wally` | **INSTALLED** | `wally 0.3.2` (`C:\Users\WIN10\.rokit\bin\wally.exe`) |
| `selene` | **INSTALLED** | `selene 0.32.0` (`C:\Users\WIN10\.rokit\bin\selene.exe`) |
| `stylua` | **INSTALLED** | `stylua 2.6.0` (`C:\Users\WIN10\.rokit\bin\stylua.exe`) |
| `luau-lsp` | **INSTALLED** | `1.42.0` (`C:\Users\WIN10\.rokit\bin\luau-lsp.exe`) |
| `lune` | **INSTALLED** | `lune 0.10.2` (`C:\Users\WIN10\.rokit\bin\lune.exe`) |
| Wally Core 4 | **INSTALLED** | `ByteNet`, `Janitor`, `GoodSignal` (`roblox/Packages`), `ProfileStore` (`roblox/ServerPackages`) |
| `RobloxStudio` | **INSTALLED** | `RobloxStudioBeta.exe` + Plugins (`Rojo.rbxm`, `RollASnowballSceneBuilder.lua`) |
| `StudioMCP` | **WIRED** | `StudioMCP 1.0.0` via `roblox/scripts/launch_studio_mcp.cmd` -> Antigravity + Codex |
| `Codex CLI` | **WIRED** | `codex-cli 0.174.0-alpha.17` (`Logged in using ChatGPT`) via `roblox/scripts/run_codex.cmd` |
| Web Tripo GLB | **READY** | Zero-Blender `.glb` auditor & normalizer (`assets/04_scene_layout/inspect_and_normalize_glb.mjs`) |

---

## Full-Auto Pipeline & Commands (Windows PowerShell 5.1)

> **Shell Rule**: Windows PowerShell 5.1 does **NOT** support `&&` or `||`. Use `;` and check `$LASTEXITCODE`.
> **Proxy Inheritance**: `setup_toolchain.ps1`, `verify_luau.ps1`, and `autopilot_check.ps1` automatically inherit the Windows system proxy (`HKCU:\...\Internet Settings`) when `HTTP_PROXY`/`HTTPS_PROXY` are unset.

```powershell
# 1. One-command full-auto health doctor (Rokit + Wally + 5-Gate Luau + StudioMCP + Codex + 3D Layout/GLB)
powershell -ExecutionPolicy Bypass -File d:\RobloxGameDev\roblox\scripts\autopilot_check.ps1

# 2. Build the unified Studio Place (Luau + Core 4 Wally + SceneReconstructor + SceneManifests -> RollASnowball_Dev.rbxlx)
powershell -ExecutionPolicy Bypass -File d:\RobloxGameDev\roblox\scripts\start_roblox_dev.ps1 -BuildOnly

# 3. Launch Roblox Studio on RollASnowball_Dev.rbxlx + start Rojo live sync
powershell -ExecutionPolicy Bypass -File d:\RobloxGameDev\roblox\scripts\start_roblox_dev.ps1 -LaunchStudio -ServeRojo

# 4. Run the 5-Gate Luau verification pipeline standalone (Selene + StyLua + luau-lsp + 18 Lune tests + Rojo build)
powershell -ExecutionPolicy Bypass -File d:\RobloxGameDev\roblox\scripts\verify_luau.ps1 -StrictAllTools

# 5. Invoke Codex CLI cleanly (without hardcoding versioned AppData paths)
d:\RobloxGameDev\roblox\scripts\run_codex.cmd --version
```

### Web Tripo Studio -> Roblox Studio Zero-Blender Workflow
1. Generate 3D `.glb` models in **Tripo Studio Web** using the 4 orthogonal views in `assets/03_props/<zone>/<PROP_ID>/views_8dir/{000,090,180,270}.png`.
2. Inspect and normalize `.glb` origin/scale (bottom-center `(0,0,0)`, `1 unit = 1 stud`, optional `--yaw <deg>` to face `-Z`) without Blender:
   ```powershell
   node d:\RobloxGameDev\assets\04_scene_layout\inspect_and_normalize_glb.mjs <path-to.glb> --asset-id <PROP_ID> --normalize
   node d:\RobloxGameDev\assets\04_scene_layout\inspect_and_normalize_glb.mjs --summary
   ```
3. Import normalized `.glb` into Roblox Studio (`ServerStorage/AssetKit/<PROP_ID>`) and click **Rebuild V6.7 Scene** in the `RollASnowball V6.7` Studio plugin toolbar (or trigger via `roblox-studio` MCP).

### One-Time Studio UI Toggle for Live MCP
In Roblox Studio, open **Assistant / MCP Settings** (or Studio Settings) and enable the local MCP server connection while a place (`RollASnowball_Dev.rbxlx`) is open, then reload Antigravity (`MCP Servers`) so Antigravity and Codex can inspect `Workspace`, read `Output`, and run Studio checks directly via `roblox-studio`.

---

## Architecture & DataModel Mapping (`default.project.json`)

- `src/shared` -> `ReplicatedStorage/Shared` (`Types`, `ArmCoordinateUtil`, `NetContract`, `AssetContract`, `AssetFallbackBuilder`)
- `src/config` -> `ReplicatedStorage/Config` (`WorldConfig`, `ShopConfig`)
- `Packages` -> `ReplicatedStorage/Packages` (`ByteNet`, `Janitor`, `GoodSignal`)
- `ServerPackages` -> `ServerScriptService/ServerPackages` (`ProfileStore`)
- `src/server` -> `ServerScriptService/Server` (`init.server.luau`, `SaveCompat`, `DataService`, `ReceiptProcessor`, `PolicyGate`, `NetRouter`, `WorldBootstrap`)
- `../assets/04_scene_layout/SceneReconstructor.luau` -> `ServerScriptService/Tools/SceneReconstructor`
- `../assets/{02_prop_catalog,04_scene_layout}/*.json` -> `ServerStorage/SceneManifests/*`
- `src/client` -> `StarterPlayer/StarterPlayerScripts/Client`
- `src/gui` -> `StarterGui/ToyBoxGui`
