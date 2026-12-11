PROP_W1_13_candy_fence — Tripo3D / Meshy & Roblox Studio Import Guide
=========================================================================

1. MULTI-VIEW UPLOAD (Tripo3D v2.5+ or Meshy Multi-View):
   - Primary 4 Cardinal Views (inside ../views_8dir/):
     * Front (-Z): 000_front.png  (broad 20-stud front face of fence)
     * Right (+X): 090_right.png  (narrow 3-stud end-on post profile)
     * Back  (+Z): 180_back.png
     * Left  (-X): 270_left.png
   - Optional Diagonal Views:
     * 045_front_right.png, 135_back_right.png, 225_back_left.png, 315_front_left.png
   - Topology: Low-Poly Stylized, Target <= 850 tris, Single 512x512 Albedo PNG.

2. BLENDER NORMALIZATION:
   - Orient broad 20-stud panel face along X-axis facing -Z (+Y up, +X right).
   - Set origin/pivot to Bottom-Center: (centerX, minY, centerZ) -> (0, 0, 0).
   - Scale bounding box to exact Roblox dimensions: 20.0 x 6.0 x 3.0 studs (1 Blender unit = 1 stud).
   - Apply All Transforms (Ctrl+A) and export as:
     PROP_W1_13_candy_fence.glb

3. ROBLOX STUDIO IMPORT:
   - Asset Manager -> Bulk Import -> Select PROP_W1_13_candy_fence.glb
   - Scale Unit: Studs
   - Expected MeshPart.Size: Vector3.new(20, 6, 3)
   - CollisionFidelity: Enum.CollisionFidelity.Box
   - CanCollide: true, Anchored: true
   - ModelStreamingMode: Enum.ModelStreamingMode.Default
   - Store normalized template at: ServerStorage/AssetKit/PROP_W1_13_candy_fence
   - SceneReconstructor.luau mounts all 8 instances inside W1 Track via PivotTo().
