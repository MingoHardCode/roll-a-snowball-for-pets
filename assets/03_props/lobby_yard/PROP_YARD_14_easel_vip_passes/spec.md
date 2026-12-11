# PROP_YARD_14_easel_vip_passes — Zone B R-3 Open Royal Gold-Wood VIP Easel Stand

| Property | Value |
| :--- | :--- |
| **Asset ID** | `PROP_YARD_14_easel_vip_passes` |
| **Zone** | `player_yard` (`lobby_yard` folder, Zone B Right-3 `YARD_ARM0_CART_R3` at `(44.2, 0, -220)`, rot `[0, -90, 0]`) |
| **Build Type** | `mesh_tripo_meshy` (Tripo3D / Meshy Multi-View `.glb` -> Roblox `MeshPart`) |
| **Priority** | `P1` |
| **Exact Size (`size_studs`)** | `[8.4, 6.3, 6.4]` studs (`2.1m W × 1.575m H × 1.6m D`) |
| **Pivot** | `bottom_center` (`(0, minY, 0)` at stand/crate base contact `y = 0`) |
| **Front Axis** | `-Z` (Front display face with royal easel board, crown & display crate faces `-Z`) |
| **Target Tri Budget** | `<= 2,200 tris` (single `MeshPart`) |
| **CollisionFidelity** | `Box` (`CanCollide = true`) |
| **StreamingMode** | `Atomic` |
| **Tags** | `["StreetStall", "ZoneBCart"]` |

## Visual & Material Specification (V6.6 Toy-Box Standard)
- **Strict Zero-Avatar & Zero-Canopy Rule**: Modeled **100% EMPTY of Roblox characters/NPCs** (`PROP_YARD_15_neutral_vendor_npc` stands beside it at runtime). **ZERO canopy, ZERO umbrella, ZERO roof** (`<= 6.3` studs total height).
- **100% Universal Toy-Box Neutral**: Zero Christmas ornaments, zero holly, zero snow.
- **Silhouette**: Open-top royal gold & warm honey-wood (`#FACC15` / `#D97706`) A-frame exhibition easel resting behind a low front wooden display crate (`-Z` side). The easel holds a clean cream-white & royal-blue (`#FFFDF7` / `#2563EB`) gold-framed display board topped by an oversized faceted 3D Royal Gold Crown (`#FACC15`) and glowing sky-cyan diamond gem (`#38BDF8`) mounted prominently at the top crest; the front wooden crate holds extra faceted gold crown tokens and sky-cyan diamond gems.
- **8-View Modeling Notes**: Pure `#FFFFFF` studio backdrop, flat shadowless diffuse lighting, **ZERO text** (`VIP` / `PASS` added via Studio SurfaceGui), ZERO labels/watermarks, ZERO Roblox R15 avatars in `views_8dir_sheet.png` and `views_8dir/*.png`.
