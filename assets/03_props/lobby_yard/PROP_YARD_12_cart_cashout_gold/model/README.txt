PROP_YARD_12_cart_cashout_gold — Tripo3D / Meshy & Roblox Studio Import Guide
============================================================================

1. MULTI-VIEW UPLOAD (Tripo3D v2.5+ or Meshy Multi-View):
   - Primary 4 Cardinal Views (inside ../views_8dir/):
     * Front (-Z): 000_front.png
     * Right (+X): 090_right.png
     * Back  (+Z): 180_back.png
     * Left  (-X): 270_left.png
   - Optional Diagonal Views:
     * 045_front_right.png, 135_back_right.png, 225_back_left.png, 315_front_left.png
   - Topology: Low-Poly Stylized, Target <= 2,800 tris, Single 512x512 Albedo PNG.
   - STRICTLY EMPTY OF CHARACTERS, ZERO CANOPY, ZERO CHRISTMAS SLEIGH/MOTIFS.

2. BLENDER NORMALIZATION:
   - Orient front coin & parcel display face to -Z (+Y up, +X right); rear push handles at +Z.
   - Set origin/pivot to Bottom-Center: (centerX, minY, centerZ) -> (0, 0, 0).
   - Scale bounding box to exact Roblox dimensions: 9.6 x 6.2 x 7.0 studs (1 Blender unit = 1 stud).
   - Apply All Transforms (Ctrl+A) and export as:
     PROP_YARD_12_cart_cashout_gold.glb

3. ROBLOX STUDIO IMPORT:
   - Asset Manager -> Bulk Import -> Select PROP_YARD_12_cart_cashout_gold.glb
   - Scale Unit: Studs
   - Expected MeshPart.Size: Vector3.new(9.6, 6.2, 7.0)
   - CollisionFidelity: Enum.CollisionFidelity.Box
   - CanCollide: true, Anchored: true
   - ModelStreamingMode: Enum.ModelStreamingMode.Atomic
   - Store normalized template at: ServerStorage/AssetKit/PROP_YARD_12_cart_cashout_gold
