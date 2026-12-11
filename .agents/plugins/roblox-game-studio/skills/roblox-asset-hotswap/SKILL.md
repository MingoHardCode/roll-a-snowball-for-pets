---
name: roblox-asset-hotswap
description: V6.6 Parallel 3D Art and Luau Code Hot-Swap Contract (AssetContract) for Roll A Snowball For Pets!. Use when building greybox placeholders, modeling Blender/Studio MeshParts, wiring ReplicatedStorage/Assets or ServerStorage TrackThemes/YardStageModels, pairing Studio MCP with Rojo, or validating plug-and-play asset replacements.
---

# V6.6 Parallel 3D Art & Luau Hot-Swap Contract (`AssetContract`)

Use this skill whenever programmers build greybox gameplay in parallel with 3D artists creating Blender/Roblox Studio `MeshPart` assets, or when swapping finished art models into the live Rojo/Studio project.

Cross-references:
- `roblox-studio-toolchain` — Ultimate Lean Stack, Rojo + Roblox Studio MCP Server pairing, and 5-Gate + Studio verification runbook
- `roblox-luau-porting` — 1:1 TypeScript-to-Luau module architecture, `ByteNet` ID-only replication, and `StreamingEnabled` setup
- `roblox-monetization-liveops` — `NW-A`/`NW-B` 3D `PolicyService` compliance signage and `SW-B` 4.5m Top Gifter golden statue

---

## 1. Golden Rule of Parallel Development

- **Programmers never wait for 3D art**: `roblox-client-dev` builds full V6.6 gameplay, physics, and UI against `ReplicatedStorage/Shared/AssetContract.luau` IDs using deterministic greybox placeholders generated at runtime by `AssetFallbackBuilder.luau`.
- **3D artists drop assets into standardized containers for zero-code hot-swap**: As soon as a finished `Model` is placed in `ReplicatedStorage/Assets/...` or `ServerStorage/TrackThemes|YardStageModels/...` with matching ID and contract structure, `AssetFallbackBuilder` automatically yields to the real model with **zero code edits**.
- **ID-Only Network Replication (`ByteNet`)**: Server-to-client `ByteNet` packets transmit only compact config IDs (`SpeciesId`, `CandyId`, `StallId`, `PlayableWorldId`, `YardSkinId`, `SkyIslandId`)—never raw geometry or instance paths—so hot-swapping 3D visuals never breaks network schemas.
- **Rojo + Studio MCP Boundary**: Rojo owns `AssetContract.luau` / `AssetFallbackBuilder.luau` code; artists & Roblox Studio MCP Server inspect/place 3D `MeshPart` hierarchies inside `ReplicatedStorage/Assets` and `ServerStorage/*` without editing synced `.luau` scripts.

---

## 2. Canonical Folder & ID Naming Tree

Every asset ID MUST match `ReplicatedStorage/Config/*` (`SpeciesId`, `CandyId`, `StallId`, `PropId`, `PlayableWorldId`, `YardSkinId`, `SkyIslandId`) 1:1:

| Asset Category | Canonical Studio Container Path | Naming Convention / Keys |
| :--- | :--- | :--- |
| **Pets (40 Core + Specials)** | `ReplicatedStorage/Assets/Pets/<SpeciesId>` | Exact `SpeciesId` (e.g., `w1_candy_bunny`, `secret_sunglasses_duck`) |
| **Candies / Pickups** | `ReplicatedStorage/Assets/Candies/<CandyId>` | Exact `CandyId` from `Config/WorldConfig` |
| **Stalls & Carts** | `ReplicatedStorage/Assets/Stalls/<StallId>` | Zone B 7 open carts + Hub 8 open canopies (`NW-A`, `NW-B`, `NE-A`, `NE-B`, `SE-A`, `SE-B`, `SW-A`, `SW-B`) |
| **Props & Setpieces** | `ReplicatedStorage/Assets/Props/<PropId>` | `62m` Start Arch, fragile walls (`118m`/`170m`), portals (`204m`), 8 Easter egg setpieces, Boss dragon/arena props |
| **Dynamic Track Themes** | `ServerStorage/TrackThemes/<WorldId>` | `W1`, `W2`, `W3`, `W4` — authored in **canonical North (`Arm_0`, `-Z`)** with origin `(0, 0, 0)` |
| **Yard Stage Models** | `ServerStorage/YardStageModels/` | `Stage1_Plots/Lv1..Lv3`, `Stage2_Terraces/Lv4..Lv6`, `Stage2_Skins/Skin_{ArcticXmas,TropicalResort,PastelCyber,FestiveNewYear}`, `Stage3_SkyIslands/{Island_L1,Island_R1,Island_L2,Island_R2,Bridge_1,Bridge_2,RainbowAura}` |

---

## 3. Scale, Pivot & Orientation Contract (`1m = 4 studs`)

- **Scale Standard**: `1m = 4 studs`; standard Roblox R15 character height = `5 studs (1.25m)`.
- **Orientation**: All directional models MUST face **canonical North (`-Z`)** with `+Y` up.
- **PrimaryPart Pivot**:
  - Grounded props, pets, carts, and canopies: `PrimaryPart` centered horizontally at `(0, 0, 0)` with bottom flush on the ground plane (`y = 0`).
  - `TrackThemes/{W1..W4}` and `YardStageModels/*`: `PrimaryPart` / `WorldPivot` locked at Arm 0 origin `(0, 0, 0)` so `model:PivotTo(ARM_ORIGIN_CFRAMES[armIndex])` snaps all 4 `90°`-rotated arms in `< 4ms`.
- **V6.6 Spatial Envelope Caps** (preventing camera clipping & red-carpet clutter):
  - Zone B carts (`46–58m`, spawn at `46.5m`, `44–46m` Divider Band): **zero roof/canopy**, height `<= 1.6m` (`6.4 studs`), clear of `|lat| < 5m` red carpet.
  - Zone A (`26–44m`): **zero ceilings/roofs** over any pet; open-air terraces & sky islands only (Euclidean clearance `>= 4.28m`).
  - Central Hub market canopies (`r = 7–16m`): open 4-pillar striped canopies `<= 3.2m` (`12.8 studs`); `SW-B` Top Gifter golden statue `4.5m` (`18 studs`) off-axis; `NW-A`/`NW-B` carry `PolicyService` swappable `SurfaceGui` / `BillboardGui` frames (`"FREE TICKETS"` fallback).
  - `62m` Universal Cream-Gold Star Start Arch: clear span `22m` (`88 studs`) wide, pure visual (`CanCollide = false`).
  - Track end landmarks (`214–228m`): `45–55m` (`180–220 studs`) tall for QCTR silhouette pop.

---

## 4. Trigger vs Visual Decoupling

Never bind gameplay logic directly to decorative artist parts:
1. Programmers own the root container's invisible `Hitbox` / `TriggerZone` `BasePart`s (carrying `Attribute`s and `CollectionService` tags such as `StepOnPad`, `CashoutPad`, `FragileWall`, `EasterEggTrigger`, `TeleportPortal`).
2. Artists place all visible `MeshPart`s, decals, and `SurfaceGui` frames strictly inside a child `Visual` `Folder` or `Model`.
3. Non-structural decorative `Visual` parts MUST have `CanCollide = false` (and `CanQuery = false` where not raycasted) so giant snowballs (`10m+`) never snag on trims, lanterns, or arch pillars.
4. Replacing or remodeling anything inside `Visual` preserves 100% of gameplay behavior.

---

## 5. Pet Rigging Contract (Zero `Humanoid`)

To stay under the **2GB RAM mobile `< 500 MB` steady-state budget**:
- **STRICTLY ZERO `Humanoid` instances** inside any pet model.
- Required hierarchy for `ReplicatedStorage/Assets/Pets/<SpeciesId>`:
  - `Model.PrimaryPart = Root` (anchored at ground foot center `(0, 0, 0)`, facing `-Z`).
  - Child `Attachment` named `StickAttachment` on `Root` (defines the snowball surface mount & kick-animation pivot).
  - Optional `Attachment`s: `EyesMount`, `CrownMount`, `AuraMount`.
- **Material & Triangle Budget**: `< 400–800 tris` per pet; `SmoothPlastic` body + `Neon` accents (eyes, halos, crowns); **no** high-res PBR maps or multi-part 3D stud bricks (use the single shared `256×256` 2D Stud `MaterialVariant`).

---

## 6. Tag-Driven Motion & Zero Embedded Scripts

- **ZERO `Script` or `LocalScript` instances** inside any model in `ReplicatedStorage/Assets` or `ServerStorage/TrackThemes|YardStageModels`.
- Artists/builders attach `CollectionService` tags so `TagAnimatorController.luau` and `InteractionController.luau` drive motion/logic in batched client loops (cleaned via `Janitor`):
  - **Motion Tags**: `Anim_SpinY`, `Anim_FloatBob`, `Anim_NeonPulse`
  - **Gameplay Tags**: `CandyPickup`, `WildPet`, `FragileWall`, `SpeedRing`, `CashoutPad`, `ShowcaseSlot`, `TerraceSlot`, `SkyIslandSlot`, `StreetStall`, `StepOnPad`, `VendorNPC`, `EasterEggTrigger`, `TeleportPortal`

---

## 7. CollisionGroups & `StreamingEnabled` Pre-Flight Table

| CollisionGroup | Collides With | Purpose |
| :--- | :--- | :--- |
| `Players` | `TrackFloor`, `CloudSeaWall` | Players never collide with each other (prevents gate jamming) |
| `Snowballs` | `TrackFloor`, `FragileWalls`, `CloudSeaWall` | Snowballs smash fragile walls and stay inside track; ignore `StartArchVisual` |
| `PetsAndCandies` | *(None)* | `CanCollide = false`, `CanQuery = false`; collected via spatial distance batching |
| `StartArchVisual` | *(None)* | `CanCollide = false`; giant snowballs never snag on the `62m` start arch |
| `CloudSeaWall` | `Players`, `Snowballs` | Invisible boundary preventing cross-arm leaps into the cloud sea |

**`StreamingEnabled` Defaults**:
- `Workspace.StreamingEnabled = true`, `StreamingMinRadius = 160` studs (`40m`), `StreamingTargetRadius = 768` studs (`192m`).
- **`ModelStreamingMode = Enum.ModelStreamingMode.Persistent`**: 4 track end landmarks + central Hub fountain (guarantees QCTR Frame-0 horizon silhouettes).
- **`ModelStreamingMode = Enum.ModelStreamingMode.Atomic`**: `Yard_0..3`, `62m` Start Arches, Hub/Zone B stalls, and Boss podium.

---

## 8. Hot-Swap Verification Checklist

Before signing off any swapped 3D asset batch (using Roblox Studio MCP Server / Studio runbook from `roblox-studio-toolchain`):
- [ ] Asset ID matches `AssetContract.luau` / `Config/*.luau` exactly and overrides the greybox fallback cleanly with zero code edits.
- [ ] Faces `-Z` (North), `PrimaryPart` at ground `(0, 0, 0)` (or Arm 0 origin `(0, 0, 0)` for `TrackThemes`/`YardStageModels`), within V6.6 height/width envelope.
- [ ] `Visual` hierarchy decoupled from programmer `Hitbox` / `TriggerZone` parts; decorative parts have `CanCollide = false`.
- [ ] Zero `Humanoid` on pets, zero embedded `Script`/`LocalScript`, `StickAttachment` present on every pet.
- [ ] `CollisionGroups` & `ModelStreamingMode` (`Persistent` / `Atomic`) applied; verified `< 300k tris` view / `<= 130` DrawCalls / `< 500 MB` steady-state RAM.
