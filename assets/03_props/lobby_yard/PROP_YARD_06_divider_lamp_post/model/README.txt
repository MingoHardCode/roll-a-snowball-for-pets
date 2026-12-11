PROP_YARD_06_divider_lamp_post — Tripo3D / Meshy & Roblox Studio Import Guide
===============================================================================

1. MULTI-VIEW UPLOAD (Tripo3D v2.5+ or Meshy Multi-View):
   - Primary 4 Cardinal Views (inside ../views_8dir/):
     * Front (-Z): 000_front.png
     * Right (+X): 090_right.png
     * Back  (+Z): 180_back.png
     * Left  (-X): 270_left.png
   - Optional Diagonal Views:
     * 045_front_right.png, 135_back_right.png, 225_back_left.png, 315_front_left.png
   - Topology: Low-Poly Stylized, Target <= 1,400 tris, Single 512x512 Albedo PNG.
   - Optional: Separate glowing lantern cube core as native Roblox Neon part for PointLight/BloomEffect.

2. BLENDER NORMALIZATION:
   - Orient front face to -Z (+Y up, +X right).
   - Set origin/pivot to Bottom-Center: (centerX, minY, centerZ) -> (0, 0, 0).
   - Scale bounding box to exact Roblox dimensions: 3.2 x 7.2 x 3.2 studs.
   - Apply All Transforms (Ctrl+A) and export as:
     PROP_YARD_06_divider_lamp_post.glb

3. ROBLOX STUDIO IMPORT:
   - Asset Manager -> Bulk Import -> Select PROP_YARD_06_divider_lamp_post.glb
   - Scale Unit: Studs
   - Expected MeshPart.Size: Vector3.new(3.2, 7.2, 3.2)
   - CollisionFidelity: Enum.CollisionFidelity.Box
   - CanCollide: true, Anchored: true
   - ModelStreamingMode: Enum.ModelStreamingMode.Default
   - Store normalized template at: ServerStorage/AssetKit/PROP_YARD_06_divider_lamp_post
   - SceneReconstructor.luau places 2 instances at (-22.4, 0, -180) and (22.4, 0, -180) via PivotTo().
