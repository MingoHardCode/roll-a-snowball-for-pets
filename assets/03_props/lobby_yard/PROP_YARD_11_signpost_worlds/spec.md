# PROP_YARD_11_signpost_worlds — Zone B L-4 4-World Switch & Codex Signpost

| Property | Value |
| :--- | :--- |
| **Asset ID** | `PROP_YARD_11_signpost_worlds` |
| **Zone** | `player_yard` (`lobby_yard` folder, Zone B Left-4 `YARD_ARM0_CART_L4` at `(-46, 0, -226.4)`, rot `[0, 90, 0]`) |
| **Build Type** | `mesh_tripo_meshy` (Tripo3D / Meshy Multi-View `.glb` -> Roblox `MeshPart`) |
| **Priority** | `P1` |
| **Exact Size (`size_studs`)** | `[8.0, 6.4, 6.0]` studs (`2.0m W × 1.6m H × 1.5m D`) |
| **Pivot** | `bottom_center` (`(0, minY, 0)` at base contact `y = 0`) |
| **Front Axis** | `-Z` (Front face with gold Codex book/star emblem & angled arrow signs faces `-Z`) |
| **Target Tri Budget** | `<= 2,100 tris` (single `MeshPart`) |
| **CollisionFidelity** | `Box` (`CanCollide = true`) |
| **StreamingMode** | `Atomic` |
| **Tags** | `["StreetStall", "ZoneBCart", "WorldsSignpost"]` |

## Visual & Material Specification (V6.6 Toy-Box Standard)
- **Strict Zero-Avatar & Zero-Canopy Rule**: Modeled **100% EMPTY of Roblox characters/NPCs** (`PROP_YARD_15_neutral_vendor_npc` stands beside it at runtime). **ZERO canopy, ZERO roof** (`<= 6.4` studs total height).
- **100% Universal Toy-Box Neutral**: Zero Christmas ornaments, zero holly, zero snow caps.
- **Silhouette**: Chunky low-poly Roblox `SmoothPlastic` octagonal cream-stone & honey-wood base pedestal (`#FFFDF7` / `#D97706` / `#FACC15`) supporting a sturdy timber signpost column capped with a glowing sky-cyan globe finial (`#38BDF8`), featuring **4 colorful blank directional arrow plaques** (sky blue `#38BDF8`, emerald mint `#10B981`, coral pink `#FB7185`, and sunny gold `#FACC15`) fanned cleanly in distinct directions, plus a sculpted faceted royal-gold (`#FACC15`) open-book Codex badge mounted on the `-Z` front post.
- **8-View Modeling Notes**: Pure `#FFFFFF` studio backdrop, flat shadowless diffuse lighting, **STRICTLY ZERO text/letters/numbers** on any arrow plaque (world names added via Studio SurfaceGui), ZERO labels/watermarks, ZERO Roblox R15 avatars in `views_8dir_sheet.png` and `views_8dir/*.png`.
