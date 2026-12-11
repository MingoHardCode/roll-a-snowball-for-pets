PROP_W1_06_chimney_cannon — Tripo3D / Meshy & Roblox Studio Import Guide
===========================================================================

1. MULTI-VIEW UPLOAD (Tripo3D v2.5+ or Meshy Multi-View):
   - Primary 4 Cardinal Views (inside ../views_8dir/):
     * Front (-Z): 000_front.png  (barrel aimed toward viewer/upward)
     * Right (+X): 090_right.png  (clear side profile showing 45-deg barrel angle)
     * Back  (+Z): 180_back.png
     * Left  (-X): 270_left.png
   - Optional Diagonal Views:
     * 045_front_right.png, 135_back_right.png, 225_back_left.png, 315_front_left.png
   - Topology: Low-Poly Stylized, Target <= 5,500 tris, Single 1024x1024 Albedo PNG.

2. BLENDER NORMALIZATION:
   - Orient cannon barrel aim toward -Z (+Y up, +X right).
   - Set origin/pivot to Bottom-Center: (centerX, minY, centerZ) -> (0, 0, 0).
   - Scale bounding box to exact Roblox dimensions: 14.0 x 18.0 x 14.0 studs (1 Blender unit = 1 stud).
   - Apply All Transforms (Ctrl+A) and export as:
     PROP_W1_06_chimney_cannon.glb

3. ROBLOX STUDIO IMPORT:
   - Asset Manager -> Bulk Import -> Select PROP_W1_06_chimney_cannon.glb
   - Scale Unit: Studs
   - Expected MeshPart.Size: Vector3.new(14, 18, 14)
   - CollisionFidelity: Enum.CollisionFidelity.Hull
   - CanCollide: true, Anchored: true
   - ModelStreamingMode: Enum.ModelStreamingMode.Atomic
   - Store normalized template at: ServerStorage/AssetKit/PROP_W1_06_chimney_cannon
   - SceneReconstructor.luau mounts it inside W1 Track via PivotTo().
