# PROP_BOSS_03_candy_ice_dragon — NE Arena Centerpiece Candy Ice Dragon Boss

| Property | Value |
| :--- | :--- |
| **Asset ID** | `PROP_BOSS_03_candy_ice_dragon` |
| **Zone** | `boss_arena` (`(208, 0, -208)`, rot `[0, 135, 0]`, facing SW Boss Bridge) |
| **Build Type** | `mesh_tripo_meshy` (Tripo3D / Meshy Multi-View `.glb` -> Modular Roblox `Model`) |
| **Priority** | `P0` (Wave A Arena Centerpiece Hero) |
| **Exact Size (`size_studs`)** | `[48, 80, 52]` studs (`12.0m W × 20.0m H × 13.0m D`) |
| **Pivot** | `bottom_center` (`(0, minY, 0)` at world `(208, 0, -208)`) |
| **Front Axis** | `-Z` (Dragon head & chest face forward along `-Z`) |
| **Target Tri Budget** | `<= 18,000 tris` total `Model` (split into `<= 10,000 tris` sub-`MeshPart`s) |
| **CollisionFidelity** | `Hull` (`CanCollide = true`) |
| **StreamingMode** | `Persistent` |
| **Tags** | `["BossEntity", "Landmark"]` |

## Sub-MeshPart Split Requirement (Roblox 20k Tri Cap)
- Because Roblox Studio enforces a hard **20,000-triangle** ceiling per single `MeshPart` (and `< 10,000 tris` per `MeshPart` for mobile 2GB RAM performance), split the Blender export into **4 modular sub-`MeshPart`s** inside one `Model` container (`ServerStorage/AssetKit/PROP_BOSS_03_candy_ice_dragon`) with `PrimaryPart` anchored at `bottom_center`:
  1. `Base_IceGoldPedestal` (`<= 3,000 tris`): Circular stepped ice-and-gold pedestal rim with perimeter crystal shards.
  2. `Body_Torso_Head` (`<= 7,500 tris`): Dragon torso, armored chest plates, neck, horned head, and legs/claws.
  3. `Wings_LeftRight` (`<= 4,500 tris`): Swept faceted translucent-blue/cyan bat-like crystal wings with gold leading spines.
  4. `Tail_SpineCrystals` (`<= 3,000 tris`): Curled armored tail and glowing cyan back crystal spikes (`Neon` / `SmoothPlastic`).

## Visual & Material Specification (V6.6 Toy-Box Standard)
- **Silhouette**: Heroic, friendly-fierce stylized low-poly faceted Candy Ice Dragon perched upright in a proud guardian pose on a circular cream-gold & sky-ice stepped boss pedestal, wings spread majestically upward to reach `80 studs` height (`~14.5×` taller than a `5.5-stud` R15 player), leaving a `70-stud` battle ring around the `R = 96 stud` Boss Arena.
- **Color Palette**:
  - Dragon Scales & Wings: Bright Sky Cyan (`#38BDF8`) & Faceted Ice Blue (`#BAE6FD`) (`SmoothPlastic`)
  - Underbelly & Horn Accents: Cream White (`#FFFDF7`) faceted chest/belly segments (`SmoothPlastic`)
  - Royal Armor & Trim: Royal Gold (`#FACC15`) shoulder crests, chest collar, wing rims, claws, and pedestal border (`SmoothPlastic`)
  - Ice Crystals & Eye Glow: Luminous Ice Cyan (`#38BDF8` / `#7DD3FC`) spines, base shards, and glowing eyes (`Neon` / `SmoothPlastic`)
- **8-View Modeling Notes**:
  - `views_8dir_sheet.png` contains 8 orthogonal/telephoto azimuth views (`000°..315°` in 4×2 grid) on pure `#FFFFFF` with flat shadowless lighting, ZERO text/labels, and ZERO Roblox characters.
  - `concept_r15_scale.png` shows the towering `80-stud` dragon boss on its circular ice-gold base with one tiny `5.5-stud` R15 reference figure standing far off to the right side on the floor to verify true colossal `14.5×` boss scale.
