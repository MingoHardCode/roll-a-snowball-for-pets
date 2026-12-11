PROP_YARD_08_cart_snowball_upgrade — Tripo3D / Meshy & Roblox Studio Import Guide
==================================================================================

1. MULTI-VIEW UPLOAD (Tripo3D v2.5+ or Meshy Multi-View):
   - Primary 4 Cardinal Views (inside ../views_8dir/):
     * Front (-Z): 000_front.png
     * Right (+X): 090_right.png
     * Back  (+Z): 180_back.png
     * Left  (-X): 270_left.png
   - Optional Diagonal Views:
     * 045_front_right.png, 135_back_right.png, 225_back_left.png, 315_front_left.png
   - Topology: Low-Poly Stylized, Target <= 2,400 tris, Single 512x512 Albedo PNG.
   - STRICTLY EMPTY OF CHARACTERS & ZERO CANOPY: Native R15 NPC (PROP_YARD_15_neutral_vendor_npc) stands beside it in Studio.

2. BLENDER NORMALIZATION:
   - Orient front display face (upgrade wrench/caliper side) to -Z (+Y up, +X right); rear push handles at +Z.
   - Set origin/pivot to Bottom-Center: (centerX, minY, centerZ) -> (0, 0, 0).
   - Scale bounding box to exact Roblox dimensions: 8.4 x 6.2 x 6.4 studs (1 Blender unit = 1 stud).
   - Apply All Transforms (Ctrl+A) and export as:
     PROP_YARD_08_cart_snowball_upgrade.glb

3. ROBLOX STUDIO IMPORT:
   - Asset Manager -> Bulk Import -> Select PROP_YARD_08_cart_snowball_upgrade.glb
   - Scale Unit: Studs
   - Expected MeshPart.Size: Vector3.new(8.4, 6.2, 6.4)
   - CollisionFidelity: Enum.CollisionFidelity.Box
   - CanCollide: true, Anchored: true
   - ModelStreamingMode: Enum.ModelStreamingMode.Atomic
   - Store normalized template at: ServerStorage/AssetKit/PROP_YARD_08_cart_snowball_upgrade
