PROP_YARD_05_terrace_railing — Tripo3D / Meshy & Roblox Studio Import Guide
=============================================================================

1. MULTI-VIEW UPLOAD (Tripo3D v2.5+ or Meshy Multi-View):
   - Primary 4 Cardinal Views (inside ../views_8dir/):
     * Front (-Z): 000_front.png
     * Right (+X): 090_right.png
     * Back  (+Z): 180_back.png
     * Left  (-X): 270_left.png
   - Optional Diagonal Views:
     * 045_front_right.png, 135_back_right.png, 225_back_left.png, 315_front_left.png
   - Topology: Low-Poly Stylized, Target <= 1,100 tris, Single 512x512 Albedo PNG.

2. BLENDER NORMALIZATION:
   - Orient long 14-stud rail axis along Z (-Z end post forward, +Y up, +X thickness).
   - Set origin/pivot to Bottom-Center: (centerX, minY, centerZ) -> (0, 0, 0).
   - Scale bounding box to exact Roblox dimensions: 2.0 x 4.0 x 14.0 studs.
   - Apply All Transforms (Ctrl+A) and export as:
     PROP_YARD_05_terrace_railing.glb

3. ROBLOX STUDIO IMPORT:
   - Asset Manager -> Bulk Import -> Select PROP_YARD_05_terrace_railing.glb
   - Scale Unit: Studs
   - Expected MeshPart.Size: Vector3.new(2, 4, 14)
   - CollisionFidelity: Enum.CollisionFidelity.Box
   - CanCollide: true, Anchored: true
   - ModelStreamingMode: Enum.ModelStreamingMode.Default
   - Store normalized template at: ServerStorage/AssetKit/PROP_YARD_05_terrace_railing
   - SceneReconstructor.luau places 4 instances along Zone A Tier 3 edges via PivotTo().
