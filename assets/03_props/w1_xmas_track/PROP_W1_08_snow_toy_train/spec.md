# PROP_W1_08_snow_toy_train — W1 End-Zone Snow Toy Train Engine & Cargo Cars

| Property | Value |
| :--- | :--- |
| **Asset ID** | `PROP_W1_08_snow_toy_train` |
| **Zone** | `w1_xmas_track` (`w1_end_landmarks` at `(0, -18.5, -818)`, rot `[0, 90, 0]`) |
| **Build Type** | `mesh_tripo_meshy` (Tripo3D / Meshy Multi-View `.glb` -> Roblox `MeshPart`) |
| **Priority** | `P1` (W1 End-Zone Dynamic Toy Prop) |
| **Exact Size (`size_studs`)** | `[16, 14, 52]` studs (`4.0m W × 3.5m H × 13.0m L`) |
| **Pivot** | `bottom_center` (`(0, minY, 0)` resting on track bed `y = 1.5`) |
| **Front Axis** | `-Z` (Locomotive headlamp & cowcatcher point forward along `-Z`; 2 cargo cars trail along `+Z`) |
| **Target Tri Budget** | `<= 5,200 tris` (single `MeshPart` or `Locomotive + 2 Cargo Cars` split for curved spline riding) |
| **CollisionFidelity** | `Box` (catalog) / `Hull` (placement), `CanCollide = false` (non-jamming animated patrol) |
| **StreamingMode** | `Atomic` |
| **Tags** | `["W1ToyTrain"]` |

## Visual & Material Specification (V6.6 Toy-Box Standard)
- **Silhouette**: Chunky low-poly Toy-Box festive steam locomotive in bright candy-red (`#EF4444`) and royal-gold (`#FACC15`) with glowing yellow headlamp, flared dark-slate/gold smokestack, sky-cyan (`#38BDF8`) cab trim, red-and-gold wheels, and gold cowcatcher, coupled along `+Z` to **2 colorful open-top cargo cars** (1 sky-cyan `#38BDF8` car + 1 sunny-yellow `#FACC15` car with red/pink trim wheels) overflowing with stacked white faceted snowballs (`#F8FAFC` / `#E0F2FE`).
- **8-View Modeling Notes**:
  - `views_8dir_sheet.png` contains ONLY the connected locomotive + 2 snowball cargo cars on pure `#FFFFFF` with flat shadowless lighting (NO floating smoke puffs, NO rails/ground base, NO text, NO R15 avatars).
  - `concept_r15_scale.png` shows the `52-stud` long, `14-stud` tall toy train with one `5.5-stud` R15 avatar standing off to the right side for scale (~2.5× taller than R15).
