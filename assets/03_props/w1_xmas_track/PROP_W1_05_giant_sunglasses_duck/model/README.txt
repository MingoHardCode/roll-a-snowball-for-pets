PROP_W1_05_giant_sunglasses_duck — Tripo3D / Meshy & Roblox Studio Import Guide
=================================================================================

1. MULTI-VIEW UPLOAD (Tripo3D v2.5+ or Meshy Multi-View):
   - Primary 4 Cardinal Views (inside ../views_8dir/):
     * Front (-Z): 000_front.png
     * Right (+X): 090_right.png
     * Back  (+Z): 180_back.png
     * Left  (-X): 270_left.png
   - Optional Diagonal Views:
     * 045_front_right.png, 135_back_right.png, 225_back_left.png, 315_front_left.png
   - Topology: Low-Poly Stylized, Target <= 4,200 tris, Single 1024x1024 Albedo PNG.

2. BLENDER NORMALIZATION:
   - Orient duck bill & sunglasses toward -Z (+Y up, +X right).
   - Set origin/pivot to Bottom-Center of disc base: (centerX, minY, centerZ) -> (0, 0, 0).
   - Scale bounding box to exact Roblox dimensions: 24.0 x 24.0 x 26.0 studs (1 Blender unit = 1 stud).
   - Apply All Transforms (Ctrl+A) and export as:
     PROP_W1_05_giant_sunglasses_duck.glb

3. ROBLOX STUDIO IMPORT:
   - Asset Manager -> Bulk Import -> Select PROP_W1_05_giant_sunglasses_duck.glb
   - Scale Unit: Studs
   - Expected MeshPart.Size: Vector3.new(24, 24, 26)
   - CollisionFidelity: Enum.CollisionFidelity.Hull
   - CanCollide: true, Anchored: true
   - ModelStreamingMode: Enum.ModelStreamingMode.Atomic
   - Store normalized template at: ServerStorage/AssetKit/PROP_W1_05_giant_sunglasses_duck
   - SceneReconstructor.luau places W1_EGG_GIANT_DUCK at (-96, 0, -384) rot (0, 25, 0) via PivotTo().
