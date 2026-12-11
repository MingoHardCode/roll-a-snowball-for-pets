# PROP_YARD_09_cart_49r_potions — Zone B L-2 49 R$ & 2x Potions Open Mini Cart

| Property | Value |
| :--- | :--- |
| **Asset ID** | `PROP_YARD_09_cart_49r_potions` |
| **Zone** | `player_yard` (`lobby_yard` folder, Zone B Left-2 `YARD_ARM0_CART_L2` at `(-47, 0, -203.2)`, rot `[0, 90, 0]`) |
| **Build Type** | `mesh_tripo_meshy` (Tripo3D / Meshy Multi-View `.glb` -> Roblox `MeshPart`) |
| **Priority** | `P0` |
| **Exact Size (`size_studs`)** | `[8.8, 6.4, 6.8]` studs (`2.2m W × 1.6m H × 1.7m D`) |
| **Pivot** | `bottom_center` (`(0, minY, 0)` at wheel/stand ground contact `y = 0`) |
| **Front Axis** | `-Z` (Front display face with potion flasks & feast bone faces `-Z`) |
| **Target Tri Budget** | `<= 2,800 tris` (single `MeshPart` + optional native `Neon` potion cores) |
| **CollisionFidelity** | `Box` (`CanCollide = true`) |
| **StreamingMode** | `Atomic` |
| **Tags** | `["StreetStall", "ZoneBCart", "StarterPack49R"]` |

## Visual & Material Specification (V6.6 Toy-Box Standard)
- **Strict Zero-Avatar & Zero-Canopy Rule**: Modeled **100% EMPTY of Roblox characters/NPCs** (`PROP_YARD_15_neutral_vendor_npc` stands beside it at runtime using a native R15 rig). **ZERO canopy, ZERO umbrella, ZERO roof, ZERO overhead poles** (`<= 6.4` studs total height).
- **100% Universal Toy-Box Neutral**: Zero Christmas hats, zero holly, zero candy canes, zero snow.
- **Silhouette**: Chunky low-poly Roblox `SmoothPlastic` crimson-red & warm-wood (`#EF4444` / `#D97706`) open mini pushcart trimmed with royal gold (`#FACC15`) rails & 4 wooden-and-gold spoke wheels, rear push handles (`+Z`), filled with oversized faceted glowing potion flasks in sky cyan (`#38BDF8`), bright magenta-pink (`#EC4899`), and royal gold (`#FACC15`) with cork stoppers, plus a chunky cream-white & gold-banded feast bone (`#FFFDF7` / `#FACC15`) propped on the front `-Z` side.
- **8-View Modeling Notes**: Pure `#FFFFFF` studio backdrop, flat shadowless diffuse lighting, ZERO text (`49 R$` / `2x` added via Studio SurfaceGui), ZERO labels/watermarks, ZERO Roblox R15 avatars in `views_8dir_sheet.png` and `views_8dir/*.png`.
