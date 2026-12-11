# PROP_W1_16_starter_pet_pedestal — W1 First-3s Runway Starter Pet Spawn Marker

| Property | Value |
| :--- | :--- |
| **Asset ID** | `PROP_W1_16_starter_pet_pedestal` |
| **Zone** | `w1_xmas_track` (W1 Initial Rolling Runway Pet Spawn Pad) |
| **Build Type** | `mesh_tripo_meshy` (Tripo3D / Meshy Multi-View `.glb` -> Roblox `MeshPart`) |
| **Priority** | `P2` (Empty Spawn Pad Marker) |
| **Exact Size (`size_studs`)** | `[6, 4, 6]` studs (`1.5m W × 1.0m H × 1.5m D`) |
| **Pivot** | `bottom_center` (`(0, minY, 0)` at ground contact `y = 0`) |
| **Front Axis** | `-Z` (Front golden paw-emblem crest & beveled chevron notch face `-Z`) |
| **Target Tri Budget** | `<= 750 tris` |
| **CollisionFidelity** | `Box` (`CanCollide = false`) |
| **StreamingMode** | `Default` |
| **Instance Count** | `3` |
| **Tags** | `["WildPet"]` |

## Visual & Material Specification (V6.6 Toy-Box Standard)
- **Silhouette**: Strictly **EMPTY** low-poly snow-ringed ice-blue & gold circular/octagonal pet spawn pedestal (`6` studs wide × `4` studs tall × `6` studs deep) — featuring a puffed white faceted snow ring base (`#F8FAFC`), stepped ice-blue crystal plinth (`#38BDF8` / `#BAE6FD`), brushed royal-gold trim collar (`#FACC15` / `#F59E0B`) with a distinct raised golden paw-print plaque on the `-Z` front rim, and a flat clean glowing ice-cyan top disc (`#E0F2FE`) ready for runtime pet spawning.
- **8-View Modeling Notes**:
  - **STRICTLY ZERO PET AND ZERO ROBLOX AVATAR ON TOP!** Both `views_8dir_sheet.png` and `concept_r15_scale.png` MUST depict the pedestal completely empty on top (runtime Lua spawns the starter penguin/husky/golden dragon pets dynamically).
  - `views_8dir_sheet.png` contains ONLY the empty pedestal on pure `#FFFFFF` with flat shadowless lighting (NO pet, NO hologram, NO text, NO R15 avatar).
  - `concept_r15_scale.png` verifies the `4-stud` pedestal height beside a `5.5-stud` blocky R15 avatar standing cleanly on the floor off to the right side.
