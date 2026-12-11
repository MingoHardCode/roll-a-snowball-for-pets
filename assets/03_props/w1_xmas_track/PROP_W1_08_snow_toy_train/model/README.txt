PROP_W1_08_snow_toy_train — Tripo3D / Meshy & Roblox Studio Import Guide
=============================================================================

1. MULTI-VIEW UPLOAD (Tripo3D v2.5+ or Meshy Multi-View):
   - Primary 4 Cardinal Views (inside ../views_8dir/):
     * Front (-Z): 000_front.png  (locomotive nose/cowcatcher facing viewer)
     * Right (+X): 090_right.png  (full side profile showing engine + 2 cargo cars)
     * Back  (+Z): 180_back.png   (rear snowball cargo car facing viewer)
     * Left  (-X): 270_left.png
   - Optional Diagonal Views:
     * 045_front_right.png, 135_back_right.png, 225_back_left.png, 315_front_left.png
   - Topology: Low-Poly Stylized, Target <= 5,200 tris, Single 1024x1024 Albedo PNG.

2. BLENDER NORMALIZATION:
   - Orient locomotive front cowcatcher toward -Z (+Y up, +Z trailing cars).
   - Set origin/pivot to Bottom-Center of wheel contact plane: (centerX, minY, centerZ) -> (0, 0, 0).
   - Scale bounding box to exact Roblox dimensions: 16.0 x 14.0 x 52.0 studs (1 Blender unit = 1 stud).
   - Apply All Transforms (Ctrl+A) and export as:
     PROP_W1_08_snow_toy_train.glb

3. ROBLOX STUDIO IMPORT:
   - Asset Manager -> Bulk Import -> Select PROP_W1_08_snow_toy_train.glb
   - Scale Unit: Studs
   - Expected MeshPart.Size: Vector3.new(16, 14, 52)
   - CollisionFidelity: Enum.CollisionFidelity.Box (or Hull)
   - CanCollide: false, Anchored: true
   - ModelStreamingMode: Enum.ModelStreamingMode.Atomic
   - Store normalized template at: ServerStorage/AssetKit/PROP_W1_08_snow_toy_train
   - SceneReconstructor.luau places W1_SNOW_TOY_TRAIN at (0, -18.5, -818) rot (0, 90, 0) via PivotTo().
