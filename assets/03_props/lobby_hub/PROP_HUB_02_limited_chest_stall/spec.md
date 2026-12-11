# PROP_HUB_02_limited_chest_stall — NW-A Purple-Gold Limited Vault Canopy Stall

| Property | Value |
| :--- | :--- |
| **Asset ID** | `PROP_HUB_02_limited_chest_stall` |
| **Zone** | `lobby_hub` (NW-A Quadrant) |
| **Build Type** | `mesh_tripo_meshy` (Tripo3D / Meshy Multi-View `.glb` -> Roblox `MeshPart`) |
| **Priority** | `P0` (Wave A Batch 1) |
| **Exact Size (`size_studs`)** | `[10, 12.4, 9]` studs (`2.5m W × 3.1m H × 2.25m D`, canopy underside `>= 9.6 studs`) |
| **Pivot** | `bottom_center` (`(0, minY, 0)` at ground contact `y = 0`) |
| **Front Axis** | `-Z` (Customer counter & overflowing vault chest face `-Z`) |
| **Target Tri Budget** | `<= 5,500 tris` |
| **CollisionFidelity** | `Box` (`CanCollide = true`) |
| **StreamingMode** | `Atomic` |
| **Tags** | `["StreetStall", "PolicyServiceGate"]` |

## Visual & Material Specification (V6.6 Toy-Box Standard)
- **Strict Zero-Avatar Rule**: Modeled **100% EMPTY of Roblox characters/NPCs** (`PROP_HUB_10_vendor_npc` is spawned separately at runtime using a native R15 rig).
- **Silhouette**: Open 4-post wooden stall frame (`>= 9.6 studs` underside clearance, zero back walls or enclosed glass), topped with a purple-and-cream-white (`#A855F7` / `#FFFDF7`) striped scalloped fabric canopy, honey-wood sales counter (`~3.4 studs` waist height), and a gleaming purple-and-gold (`#9333EA` / `#FACC15`) neon Limited Vault Chest + stacked mini wooden crates overflowing on/beside the front counter.
- **8-View Modeling Notes**: Pure `#FFFFFF` studio backdrop, flat shadowless diffuse lighting, ZERO text/labels/watermarks, ZERO Roblox R15 avatars in `views_8dir_sheet.png` and `views_8dir/*.png`.
