PROP_YARD_04_aurora_pillar — Tripo3D / Meshy & Roblox Studio Import Guide
===========================================================================

1. MULTI-VIEW UPLOAD (Tripo3D v2.5+ or Meshy Multi-View):
   - Primary 4 Cardinal Views (inside ../views_8dir/):
     * Front (-Z): 000_front.png
     * Right (+X): 090_right.png
     * Back  (+Z): 180_back.png
     * Left  (-X): 270_left.png
   - Optional Diagonal Views:
     * 045_front_right.png, 135_back_right.png, 225_back_left.png, 315_front_left.png
   - Topology: Low-Poly Stylized, Target <= 2,400 tris, Single 1024x1024 Albedo PNG.
   - Optional: Separate cyan spire/channel strips as native Roblox Neon parts for BloomEffect.

2. BLENDER NORMALIZATION:
   - Orient front face to -Z (+Y up, +X right).
   - Set origin/pivot to Bottom-Center: (centerX, minY, centerZ) -> (0, 0, 0).
   - Scale bounding box to exact Roblox dimensions: 6.0 x 48.0 x 6.0 studs.
   - Apply All Transforms (Ctrl+A) and export as:
     PROP_YARD_04_aurora_pillar.glb

3. ROBLOX STUDIO IMPORT:
   - Asset Manager -> Bulk Import -> Select PROP_YARD_04_aurora_pillar.glb
   - Scale Unit: Studs
   - Expected MeshPart.Size: Vector3.new(6, 48, 6)
   - CollisionFidelity: Enum.CollisionFidelity.Box
   - CanCollide: true, Anchored: true
   - ModelStreamingMode: Enum.ModelStreamingMode.Atomic
   - Store normalized template at: ServerStorage/AssetKit/PROP_YARD_04_aurora_pillar
   - SceneReconstructor.luau places 2 instances at (-66, 0, -162) and (66, 0, -162) via PivotTo().
