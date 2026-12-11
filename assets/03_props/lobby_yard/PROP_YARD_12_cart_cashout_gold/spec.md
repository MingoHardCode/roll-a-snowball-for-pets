# PROP_YARD_12_cart_cashout_gold — Zone B R-1 Universal Gold-Haul Delivery Pushcart

| Property | Value |
| :--- | :--- |
| **Asset ID** | `PROP_YARD_12_cart_cashout_gold` |
| **Zone** | `player_yard` (`lobby_yard` folder, Zone B Right-1 `YARD_ARM0_CART_R1` at `(42.8, 0, -192.8)`, rot `[0, -90, 0]`) |
| **Build Type** | `mesh_tripo_meshy` (Tripo3D / Meshy Multi-View `.glb` -> Roblox `MeshPart`) |
| **Priority** | `P0` |
| **Exact Size (`size_studs`)** | `[9.6, 6.2, 7.0]` studs (`2.4m W × 1.55m H × 1.75m D`) |
| **Pivot** | `bottom_center` (`(0, minY, 0)` at wheel/stand ground contact `y = 0`) |
| **Front Axis** | `-Z` (Front display face with overflowing gold coin stacks & star parcels faces `-Z`) |
| **Target Tri Budget** | `<= 2,800 tris` (single `MeshPart`) |
| **CollisionFidelity** | `Box` (`CanCollide = true`) |
| **StreamingMode** | `Atomic` |
| **Tags** | `["StreetStall", "ZoneBCart", "CashoutCart"]` |

## Visual & Material Specification (V6.6 Toy-Box Standard)
- **Strict Zero-Avatar, Zero-Canopy & Zero-Sleigh Rule**:
  - Modeled **100% EMPTY of Roblox characters/NPCs** (`PROP_YARD_15_neutral_vendor_npc` stands beside it at runtime).
  - **ZERO canopy, ZERO umbrella, ZERO roof, ZERO overhead poles** (`<= 6.2` studs total height).
  - **STRICTLY ZERO Christmas sleigh runners, ZERO reindeer, ZERO holly, ZERO Xmas hats, ZERO snow!** Must be a universal four-wheeled delivery pushcart.
- **Silhouette**: Chunky low-poly Roblox `SmoothPlastic` warm honey-wood (`#D97706`) & royal-gold (`#FACC15`) open delivery pushcart with 4 round wooden-and-gold spoke wheels, rear push handles (`+Z`), overflowing with chunky faceted gold coin stacks (`#FACC15`) and colorful universal star-emblem gift parcels in coral-pink (`#FB7185`), sky-blue (`#38BDF8`), and cream-gold (`#FFFDF7` / `#FACC15`).
- **8-View Modeling Notes**: Pure `#FFFFFF` studio backdrop, flat shadowless diffuse lighting, ZERO text/labels/gridlines/watermarks, ZERO Roblox R15 avatars in `views_8dir_sheet.png` and `views_8dir/*.png`.
