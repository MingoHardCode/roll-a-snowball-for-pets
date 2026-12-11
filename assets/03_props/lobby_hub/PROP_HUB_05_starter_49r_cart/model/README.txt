PROP_HUB_05_starter_49r_cart — Tripo3D / Meshy & Roblox Studio Import Guide
============================================================================

1. MULTI-VIEW UPLOAD (Tripo3D v2.5+ or Meshy Multi-View):
   - Primary 4 Cardinal Views (inside ../views_8dir/):
     * Front (-Z): 000_front.png
     * Right (+X): 090_right.png
     * Back  (+Z): 180_back.png
     * Left  (-X): 270_left.png
   - Optional Diagonal Views:
     * 045_front_right.png, 135_back_right.png, 225_back_left.png, 315_front_left.png
   - Topology: Low-Poly Stylized, Target <= 4,500 tris, Single 1024x1024 Albedo PNG.
   - STRICTLY EMPTY OF CHARACTERS: Native R15 NPC (PROP_HUB_10_vendor_npc) stands beside it in Studio.

2. BLENDER NORMALIZATION:
   - Orient cart display front (golden reindeer facing outward) to -Z (+Y up, +X right).
   - Set origin/pivot to Bottom-Center: (centerX, minY, centerZ) -> (0, 0, 0).
   - Scale bounding box to exact Roblox dimensions: 10.0 x 10.8 x 8.0 studs (1 Blender unit = 1 stud).
   - Apply All Transforms (Ctrl+A) and export as:
     PROP_HUB_05_starter_49r_cart.glb

3. ROBLOX STUDIO IMPORT:
   - Asset Manager -> Bulk Import -> Select PROP_HUB_05_starter_49r_cart.glb
   - Scale Unit: Studs
   - Expected MeshPart.Size: Vector3.new(10, 10.8, 8)
   - CollisionFidelity: Enum.CollisionFidelity.Box
   - CanCollide: true, Anchored: true
   - ModelStreamingMode: Enum.ModelStreamingMode.Atomic
   - Store normalized template at: ServerStorage/AssetKit/PROP_HUB_05_starter_49r_cart
