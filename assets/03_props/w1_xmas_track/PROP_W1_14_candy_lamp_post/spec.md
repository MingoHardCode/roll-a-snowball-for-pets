# PROP_W1_14_candy_lamp_post — W1 Modular Candy-Stripe Trackside Lamp Post

| Property | Value |
| :--- | :--- |
| **Asset ID** | `PROP_W1_14_candy_lamp_post` |
| **Zone** | `w1_xmas_track` (W1 Trackside Lighting) |
| **Build Type** | `mesh_tripo_meshy` (Tripo3D / Meshy Multi-View `.glb` -> Roblox `MeshPart`) |
| **Priority** | `P2` (Modular Trackside Prop) |
| **Exact Size (`size_studs`)** | `[4, 14, 4]` studs (`1.0m W × 3.5m H × 1.0m D`) |
| **Pivot** | `bottom_center` (`(0, minY, 0)` at ground contact `y = 0`) |
| **Front Axis** | `-Z` (Curved shepherd-crook lantern arm overhangs forward toward `-Z`) |
| **Target Tri Budget** | `<= 1,100 tris` |
| **CollisionFidelity** | `Box` (`CanCollide = false`, perimeter non-jamming) |
| **StreamingMode** | `Default` |
| **Instance Count** | `8` |
| **Tags** | `["W1Lamp"]` |

## Visual & Material Specification (V6.6 Toy-Box Standard)
- **Silhouette**: Whimsical Toy-Box street lamp (`4` studs wide × `14` studs tall × `4` studs deep) with a flared faceted cream-gold octagonal base plinth (`#FFFDF7` / `#FACC15`) dusted with white snow, a vertical red-and-white diagonal candy-striped pole (`#EF4444` / `#FFFFFF`) curving at the top into a candy-cane shepherd's crook facing `-Z`, and a hanging low-poly faceted golden-framed lantern (`#F59E0B`) with a warm glowing yellow core (`#FDE047`).
- **8-View Modeling Notes**:
  - `views_8dir_sheet.png` contains ONLY the lamp post on pure `#FFFFFF` with flat shadowless lighting (NO floating light rays/halo sprites, NO text, NO R15 avatar).
  - `concept_r15_scale.png` verifies the `14-stud` lamp height (`~2.55×` taller than the `5.5-stud` blocky R15 avatar standing cleanly on the right side).
