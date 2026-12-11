PROP_W1_02_fragile_ice_wall — Tripo3D / Meshy & Roblox Studio Import Guide
=============================================================================

1. MULTI-VIEW UPLOAD (Tripo3D v2.5+ or Meshy Multi-View):
   - Primary 4 Cardinal Views (inside ../views_8dir/):
     * Front (-Z): 000_front.png
     * Right (+X): 090_right.png
     * Back  (+Z): 180_back.png
     * Left  (-X): 270_left.png
   - Optional Diagonal Views:
     * 045_front_right.png, 135_back_right.png, 225_back_left.png, 315_front_left.png
   - Topology: Low-Poly Stylized, Target <= 3,200 tris, Single 1024x1024 Albedo PNG.

2. BLENDER NORMALIZATION:
   - Orient broad wall face along X/Y plane with thickness along Z (-Z front).
   - Set origin/pivot to Bottom-Center: (centerX, minY, centerZ) -> (0, 0, 0).
   - Scale bounding box to exact Roblox dimensions: 96.0 x 28.0 x 12.0 studs (1 Blender unit = 1 stud).
   - Apply All Transforms (Ctrl+A) and export as:
     PROP_W1_02_fragile_ice_wall.glb

3. ROBLOX STUDIO IMPORT:
   - Asset Manager -> Bulk Import -> Select PROP_W1_02_fragile_ice_wall.glb
   - Scale Unit: Studs
   - Expected MeshPart.Size: Vector3.new(96, 28, 12)
   - CollisionFidelity: Enum.CollisionFidelity.Box
   - CanCollide: true, Anchored: true (script toggles CanCollide/Transparency on shatter)
   - ModelStreamingMode: Enum.ModelStreamingMode.Atomic
   - Store normalized template at: ServerStorage/AssetKit/PROP_W1_02_fragile_ice_wall
   - SceneReconstructor.luau places W1_FRAGILE_WALL_MID_L/R (±50, -12.14, -472) & W1_FRAGILE_WALL_DEEP_L/C/R (-100/0/+100, -20, -680).
