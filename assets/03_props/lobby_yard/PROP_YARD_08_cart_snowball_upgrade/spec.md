# PROP_YARD_08_cart_snowball_upgrade — Zone B L-1 Snowball Upgrade Open Wood Pushcart

| Property | Value |
| :--- | :--- |
| **Asset ID** | `PROP_YARD_08_cart_snowball_upgrade` |
| **Zone** | `player_yard` (`lobby_yard` folder, Zone B Left-1 `YARD_ARM0_CART_L1` at `(-40.2, 0, -190.4)`, rot `[0, 90, 0]`) |
| **Build Type** | `mesh_tripo_meshy` (Tripo3D / Meshy Multi-View `.glb` -> Roblox `MeshPart`) |
| **Priority** | `P0` |
| **Exact Size (`size_studs`)** | `[8.4, 6.2, 6.4]` studs (`2.1m W × 1.55m H × 1.6m D`) |
| **Pivot** | `bottom_center` (`(0, minY, 0)` at wheel/stand ground contact `y = 0`) |
| **Front Axis** | `-Z` (Front display side with oversized upgrade wrench/caliper & overflowing faceted snowballs faces `-Z`) |
| **Target Tri Budget** | `<= 2,400 tris` (single `MeshPart`) |
| **CollisionFidelity** | `Box` (`CanCollide = true`) |
| **StreamingMode** | `Atomic` |
| **Tags** | `["StreetStall", "ZoneBCart"]` |

## Visual & Material Specification (V6.6 Toy-Box Standard)
- **Strict Zero-Avatar & Zero-Canopy Rule**: Modeled **100% EMPTY of Roblox characters/NPCs** (`PROP_YARD_15_neutral_vendor_npc` stands beside it at runtime using a native R15 rig). **ZERO canopy, ZERO umbrella, ZERO roof, ZERO overhead poles** (`<= 6.2` studs total height for unobstructed Yard sightlines).
- **100% Universal Toy-Box Neutral**: Zero Christmas ornaments, zero holly, zero candy canes, zero snow piled on the wood frame or wheels.
- **Silhouette**: Chunky low-poly Roblox `SmoothPlastic` open honey-wood (`#D97706` / `#F59E0B`) slatted pushcart with royal-gold (`#FACC15`) corner brackets & wheel hubs, 4 chunky wooden-and-gold spoke wheels, rear wooden push handles (`+Z`), overflowing mound of crisp faceted white snowballs (`#FFFDF7` / `#F8FAFC`) inside the open bed, and an oversized Toy-Box metallic-silver & sky-cyan (`#94A3B8` / `#38BDF8`) upgrade wrench and caliper prop angled visibly on the `-Z` front rim.
- **8-View Modeling Notes**: Pure `#FFFFFF` studio backdrop, flat shadowless diffuse lighting, ZERO text/labels/gridlines/watermarks, ZERO Roblox R15 avatars in `views_8dir_sheet.png` and `views_8dir/*.png`.
