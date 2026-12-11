# PROP_YARD_13_cart_treadmill_train — Zone B R-2 Fitness Treadmill & Dumbbells Cart

| Property | Value |
| :--- | :--- |
| **Asset ID** | `PROP_YARD_13_cart_treadmill_train` |
| **Zone** | `player_yard` (`lobby_yard` folder, Zone B Right-2 `YARD_ARM0_CART_R2` at `(41.6, 0, -206.4)`, rot `[0, -90, 0]`) |
| **Build Type** | `mesh_tripo_meshy` (Tripo3D / Meshy Multi-View `.glb` -> Roblox `MeshPart`) |
| **Priority** | `P1` |
| **Exact Size (`size_studs`)** | `[8.4, 6.0, 6.4]` studs (`2.1m W × 1.5m H × 1.6m D`) |
| **Pivot** | `bottom_center` (`(0, minY, 0)` at wheel/stand ground contact `y = 0`) |
| **Front Axis** | `-Z` (Front display face with mini treadmill console, dumbbells & winged boots faces `-Z`) |
| **Target Tri Budget** | `<= 2,500 tris` (single `MeshPart`) |
| **CollisionFidelity** | `Box` (`CanCollide = true`) |
| **StreamingMode** | `Atomic` |
| **Tags** | `["StreetStall", "ZoneBCart"]` |

## Visual & Material Specification (V6.6 Toy-Box Standard)
- **Strict Zero-Avatar & Zero-Canopy Rule**: Modeled **100% EMPTY of Roblox characters/NPCs** (`PROP_YARD_15_neutral_vendor_npc` stands beside it at runtime). **ZERO canopy, ZERO umbrella, ZERO roof, ZERO overhead poles** (`<= 6.0` studs total height).
- **100% Universal Toy-Box Neutral**: Zero Christmas ornaments, zero holly, zero snow.
- **Silhouette**: Chunky low-poly Roblox `SmoothPlastic` slatted honey-wood (`#D97706`) & sky-cyan trim (`#38BDF8`) open four-wheeled pushcart with royal-gold (`#FACC15`) wheel hubs and rear push handles (`+Z`), carrying a compact Toy-Box sky-cyan & gold mini treadmill (`#38BDF8` / `#FACC15` / `#1E293B` belt), two chunky cyan-gold hexagonal dumbbells, and a pair of crisp cream-white & gold-winged speed boots (`#FFFDF7` / `#FACC15` / `#38BDF8`) arranged visibly inside the open bed.
- **8-View Modeling Notes**: Pure `#FFFFFF` studio backdrop, flat shadowless diffuse lighting, ZERO text/labels/gridlines/watermarks, ZERO Roblox R15 avatars in `views_8dir_sheet.png` and `views_8dir/*.png`.
