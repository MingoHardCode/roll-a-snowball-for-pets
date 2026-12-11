PROP_YARD_16_universal_star_start_arch — Tripo3D / Meshy & Roblox Studio Import Guide
====================================================================================

1. MULTI-VIEW UPLOAD (Tripo3D v2.5+ or Meshy Multi-View):
   - Primary 4 Cardinal Views (inside ../views_8dir/):
     * Front (-Z): 000_front.png
     * Right (+X): 090_right.png
     * Back  (+Z): 180_back.png
     * Left  (-X): 270_left.png
   - Optional Diagonal Views:
     * 045_front_right.png, 135_back_right.png, 225_back_left.png, 315_front_left.png
   - Topology: Low-Poly Stylized, Target <= 7,500 tris, Single 1024x1024 Albedo PNG.
   - Separate/tag the inner cyan neon arch strip if converting to native Roblox Neon for BloomEffect.

2. BLENDER NORMALIZATION:
   - Orient main star front face to -Z (+Y up, +X right).
   - Set origin/pivot to Bottom-Center: (centerX, minY, centerZ) -> (0, 0, 0).
   - Scale bounding box to exact Roblox dimensions: 108.0 x 72.0 x 12.0 studs (1 Blender unit = 1 stud).
   - Verify clear inner opening width >= 88.0 studs (x in [-44, +44]) and inner crown >= 56.0 studs.
   - Apply All Transforms (Ctrl+A) and export as:
     PROP_YARD_16_universal_star_start_arch.glb

3. ROBLOX STUDIO IMPORT:
   - Asset Manager -> Bulk Import -> Select PROP_YARD_16_universal_star_start_arch.glb
   - Scale Unit: Studs
   - Expected MeshPart.Size: Vector3.new(108, 72, 12)
   - CollisionFidelity: Enum.CollisionFidelity.Box
   - CanCollide: false (CRITICAL: prevents giant 52-stud snowballs from jamming!)
   - Anchored: true
   - ModelStreamingMode: Enum.ModelStreamingMode.Persistent
   - Store normalized template at: ServerStorage/AssetKit/PROP_YARD_16_universal_star_start_arch
   - SceneReconstructor.luau places YARD_ARM0_START_ARCH at (0, 0, -248) via PivotTo().
