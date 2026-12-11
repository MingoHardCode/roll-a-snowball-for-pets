#!/usr/bin/env node
/**
 * inspect_and_normalize_glb.mjs
 * Zero-Blender GLB Auditor & Normalizer for Roll A Snowball For Pets! (V6.6/V6.7)
 *
 * Modes:
 *   node assets/04_scene_layout/inspect_and_normalize_glb.mjs --summary
 *   node assets/04_scene_layout/inspect_and_normalize_glb.mjs --self-test
 *   node assets/04_scene_layout/inspect_and_normalize_glb.mjs <file.glb> [--asset-id PROP_...] [--normalize] [--yaw <deg>] [--out <out.glb>]
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..", "..");
const CATALOG_PATH = path.join(REPO_ROOT, "assets", "02_prop_catalog", "prop_catalog.json");
const PROPS_ROOT = path.join(REPO_ROOT, "assets", "03_props");

const GLB_MAGIC = 0x46546c67; // "glTF"
const GLB_VERSION = 2;
const CHUNK_JSON = 0x4e4f534a; // "JSON"
const CHUNK_BIN = 0x004e4942; // "BIN\0"

const DEFERRED_BOSS_IDS = new Set([
  "PROP_BOSS_01_countdown_arch",
  "PROP_BOSS_02_bridge_rail",
  "PROP_BOSS_04_ice_crystal_cluster",
]);

function parseGlb(buffer) {
  if (buffer.length < 12) {
    throw new Error(`GLB too small (${buffer.length} bytes)`);
  }
  const magic = buffer.readUInt32LE(0);
  const version = buffer.readUInt32LE(4);
  const totalLength = buffer.readUInt32LE(8);
  if (magic !== GLB_MAGIC) {
    throw new Error(`Invalid GLB magic: 0x${magic.toString(16)}`);
  }
  if (version !== GLB_VERSION) {
    throw new Error(`Unsupported GLB version: ${version}`);
  }
  if (totalLength > buffer.length) {
    throw new Error(`Truncated GLB: header length ${totalLength} > file size ${buffer.length}`);
  }

  let offset = 12;
  let gltf = null;
  let binBuffer = Buffer.alloc(0);

  while (offset + 8 <= totalLength) {
    const chunkLen = buffer.readUInt32LE(offset);
    const chunkType = buffer.readUInt32LE(offset + 4);
    const chunkStart = offset + 8;
    const chunkEnd = chunkStart + chunkLen;
    if (chunkEnd > totalLength) {
      throw new Error(`Corrupt GLB chunk extends past totalLength (${chunkEnd} > ${totalLength})`);
    }
    if (chunkType === CHUNK_JSON && gltf === null) {
      const jsonText = buffer.subarray(chunkStart, chunkEnd).toString("utf8").trimEnd();
      gltf = JSON.parse(jsonText);
    } else if (chunkType === CHUNK_BIN && binBuffer.length === 0) {
      binBuffer = Buffer.from(buffer.subarray(chunkStart, chunkEnd));
    }
    offset = chunkEnd;
  }

  if (!gltf) {
    throw new Error("GLB missing JSON chunk");
  }
  return { gltf, binBuffer };
}

function packGlb(gltf, binBuffer = Buffer.alloc(0)) {
  const jsonRaw = Buffer.from(JSON.stringify(gltf), "utf8");
  const jsonPad = (4 - (jsonRaw.length % 4)) % 4;
  const jsonChunk = Buffer.concat([jsonRaw, Buffer.alloc(jsonPad, 0x20)]);

  const hasBin = binBuffer && binBuffer.length > 0;
  const binPad = hasBin ? (4 - (binBuffer.length % 4)) % 4 : 0;
  const binChunk = hasBin ? Buffer.concat([binBuffer, Buffer.alloc(binPad, 0x00)]) : Buffer.alloc(0);

  const totalLength = 12 + 8 + jsonChunk.length + (hasBin ? 8 + binChunk.length : 0);
  const out = Buffer.alloc(totalLength);
  out.writeUInt32LE(GLB_MAGIC, 0);
  out.writeUInt32LE(GLB_VERSION, 4);
  out.writeUInt32LE(totalLength, 8);

  let offset = 12;
  out.writeUInt32LE(jsonChunk.length, offset);
  out.writeUInt32LE(CHUNK_JSON, offset + 4);
  jsonChunk.copy(out, offset + 8);
  offset += 8 + jsonChunk.length;

  if (hasBin) {
    out.writeUInt32LE(binChunk.length, offset);
    out.writeUInt32LE(CHUNK_BIN, offset + 4);
    binChunk.copy(out, offset + 8);
  }
  return out;
}

// Column-major 4x4 matrix helpers (glTF convention)
function mat4Identity() {
  return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}

function mat4Multiply(a, b) {
  const out = new Array(16).fill(0);
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) {
        sum += a[k * 4 + row] * b[col * 4 + k];
      }
      out[col * 4 + row] = sum;
    }
  }
  return out;
}

function mat4FromTranslation(tx, ty, tz) {
  return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, tx, ty, tz, 1];
}

function mat4FromScale(sx, sy, sz) {
  return [sx, 0, 0, 0, 0, sy, 0, 0, 0, 0, sz, 0, 0, 0, 0, 1];
}

function mat4FromRotationY(rad) {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1];
}

function mat4FromQuat(q) {
  const [x, y, z, w] = q;
  const x2 = x + x;
  const y2 = y + y;
  const z2 = z + z;
  const xx = x * x2;
  const xy = x * y2;
  const xz = x * z2;
  const yy = y * y2;
  const yz = y * z2;
  const zz = z * z2;
  const wx = w * x2;
  const wy = w * y2;
  const wz = w * z2;
  return [
    1 - (yy + zz), xy + wz, xz - wy, 0,
    xy - wz, 1 - (xx + zz), yz + wx, 0,
    xz + wy, yz - wx, 1 - (xx + yy), 0,
    0, 0, 0, 1,
  ];
}

function getNodeLocalMatrix(node) {
  if (Array.isArray(node.matrix) && node.matrix.length === 16) {
    return node.matrix;
  }
  const t = Array.isArray(node.translation) ? node.translation : [0, 0, 0];
  const r = Array.isArray(node.rotation) ? node.rotation : [0, 0, 0, 1];
  const s = Array.isArray(node.scale) ? node.scale : [1, 1, 1];
  return mat4Multiply(
    mat4FromTranslation(t[0], t[1], t[2]),
    mat4Multiply(mat4FromQuat(r), mat4FromScale(s[0], s[1], s[2]))
  );
}

function transformPoint(m, p) {
  const [x, y, z] = p;
  return [
    m[0] * x + m[4] * y + m[8] * z + m[12],
    m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14],
  ];
}

function getPositionBounds(accessor, gltf, binBuffer) {
  if (Array.isArray(accessor.min) && accessor.min.length === 3 && Array.isArray(accessor.max) && accessor.max.length === 3) {
    return { min: accessor.min, max: accessor.max };
  }
  if (accessor.bufferView === undefined || accessor.componentType !== 5126 || accessor.type !== "VEC3") {
    return null;
  }
  const bv = gltf.bufferViews?.[accessor.bufferView];
  if (!bv) return null;
  const stride = bv.byteStride || 12;
  const baseOffset = (bv.byteOffset || 0) + (accessor.byteOffset || 0);
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < accessor.count; i++) {
    const pos = baseOffset + i * stride;
    if (pos + 12 > binBuffer.length) break;
    const x = binBuffer.readFloatLE(pos);
    const y = binBuffer.readFloatLE(pos + 4);
    const z = binBuffer.readFloatLE(pos + 8);
    if (x < min[0]) min[0] = x;
    if (y < min[1]) min[1] = y;
    if (z < min[2]) min[2] = z;
    if (x > max[0]) max[0] = x;
    if (y > max[1]) max[1] = y;
    if (z > max[2]) max[2] = z;
  }
  return Number.isFinite(min[0]) ? { min, max } : null;
}

function analyzeGltf(gltf, binBuffer) {
  const nodes = gltf.nodes || [];
  const meshes = gltf.meshes || [];
  const accessors = gltf.accessors || [];
  const scenes = gltf.scenes || [];
  const activeSceneIdx = gltf.scene ?? 0;
  const rootNodes = scenes[activeSceneIdx]?.nodes || (nodes.length > 0 ? [0] : []);

  let triangles = 0;
  let primitiveCount = 0;
  const worldMin = [Infinity, Infinity, Infinity];
  const worldMax = [-Infinity, -Infinity, -Infinity];
  const visitedNodes = new Set();

  function walk(nodeIdx, parentMat) {
    const node = nodes[nodeIdx];
    if (!node) return;
    visitedNodes.add(nodeIdx);
    const worldMat = mat4Multiply(parentMat, getNodeLocalMatrix(node));

    if (node.mesh !== undefined && meshes[node.mesh]) {
      for (const prim of meshes[node.mesh].primitives || []) {
        primitiveCount++;
        const mode = prim.mode ?? 4;
        if (prim.indices !== undefined && accessors[prim.indices]) {
          const idxCount = accessors[prim.indices].count || 0;
          if (mode === 4) triangles += Math.floor(idxCount / 3);
          else if (mode === 5 || mode === 6) triangles += Math.max(0, idxCount - 2);
        } else if (prim.attributes?.POSITION !== undefined && accessors[prim.attributes.POSITION]) {
          const vertCount = accessors[prim.attributes.POSITION].count || 0;
          if (mode === 4) triangles += Math.floor(vertCount / 3);
          else if (mode === 5 || mode === 6) triangles += Math.max(0, vertCount - 2);
        }

        if (prim.attributes?.POSITION !== undefined && accessors[prim.attributes.POSITION]) {
          const bounds = getPositionBounds(accessors[prim.attributes.POSITION], gltf, binBuffer);
          if (bounds) {
            const { min, max } = bounds;
            const corners = [
              [min[0], min[1], min[2]],
              [max[0], min[1], min[2]],
              [min[0], max[1], min[2]],
              [max[0], max[1], min[2]],
              [min[0], min[1], max[2]],
              [max[0], min[1], max[2]],
              [min[0], max[1], max[2]],
              [max[0], max[1], max[2]],
            ];
            for (const c of corners) {
              const wc = transformPoint(worldMat, c);
              for (let k = 0; k < 3; k++) {
                if (wc[k] < worldMin[k]) worldMin[k] = wc[k];
                if (wc[k] > worldMax[k]) worldMax[k] = wc[k];
              }
            }
          }
        }
      }
    }

    for (const childIdx of node.children || []) {
      walk(childIdx, worldMat);
    }
  }

  for (const rootIdx of rootNodes) {
    walk(rootIdx, mat4Identity());
  }

  const hasBounds = Number.isFinite(worldMin[0]);
  const size = hasBounds
    ? [worldMax[0] - worldMin[0], worldMax[1] - worldMin[1], worldMax[2] - worldMin[2]]
    : [0, 0, 0];
  const center = hasBounds
    ? [(worldMin[0] + worldMax[0]) * 0.5, (worldMin[1] + worldMax[1]) * 0.5, (worldMin[2] + worldMax[2]) * 0.5]
    : [0, 0, 0];

  const images = gltf.images || [];
  let embeddedImageBytes = 0;
  for (const img of images) {
    if (img.bufferView !== undefined && gltf.bufferViews?.[img.bufferView]) {
      embeddedImageBytes += gltf.bufferViews[img.bufferView].byteLength || 0;
    }
  }

  return {
    triangles,
    primitiveCount,
    meshCount: meshes.length,
    nodeCount: visitedNodes.size,
    imageCount: images.length,
    embeddedImageBytes,
    bbox: hasBounds ? { min: worldMin, max: worldMax, size, center } : null,
  };
}

function normalizeGltf(gltf, analysis, options = {}) {
  if (!analysis.bbox) {
    throw new Error("Cannot normalize GLB without vertex position bounds.");
  }
  const { min, max, size } = analysis.bbox;
  const cx = (min[0] + max[0]) * 0.5;
  const minY = min[1];
  const cz = (min[2] + max[2]) * 0.5;

  let scale = options.scale ?? 1.0;
  if (Array.isArray(options.targetSizeStuds) && options.targetSizeStuds.length === 3 && size[1] > 1e-6) {
    scale = options.targetSizeStuds[1] / size[1];
  }
  const yawRad = ((options.yawDeg ?? 0) * Math.PI) / 180;

  // Apply Translate(-cx, -minY, -cz) -> RotateY(yaw) -> Scale(scale)
  const normMatrix = mat4Multiply(
    mat4FromScale(scale, scale, scale),
    mat4Multiply(mat4FromRotationY(yawRad), mat4FromTranslation(-cx, -minY, -cz))
  );

  const cloned = JSON.parse(JSON.stringify(gltf));
  cloned.nodes = cloned.nodes || [];
  cloned.scenes = cloned.scenes || [{ nodes: [] }];
  const activeSceneIdx = cloned.scene ?? 0;
  const scene = cloned.scenes[activeSceneIdx] || (cloned.scenes[0] = { nodes: [] });
  const prevRoots = Array.isArray(scene.nodes) ? [...scene.nodes] : [];

  const rootNodeIdx = cloned.nodes.length;
  cloned.nodes.push({
    name: "RobloxNormalizedRoot",
    matrix: normMatrix,
    children: prevRoots,
  });
  scene.nodes = [rootNodeIdx];

  return { gltf: cloned, appliedScale: scale };
}

function loadCatalogMap() {
  const map = new Map();
  if (!fs.existsSync(CATALOG_PATH)) return map;
  const raw = JSON.parse(fs.readFileSync(CATALOG_PATH, "utf8"));
  for (const prop of raw.props || []) {
    map.set(prop.asset_id, prop);
  }
  return map;
}

function roundVec(v) {
  return v.map((n) => Number(n.toFixed(3)));
}

function inspectSingleFile(filePath, opts, catalogMap) {
  const absPath = path.resolve(filePath);
  if (!fs.existsSync(absPath)) {
    throw new Error(`File not found: ${absPath}`);
  }
  const buf = fs.readFileSync(absPath);
  const { gltf, binBuffer } = parseGlb(buf);
  const analysis = analyzeGltf(gltf, binBuffer);

  let inferredId = opts.assetId || null;
  if (!inferredId) {
    const base = path.basename(absPath, path.extname(absPath)).replace(/\.normalized$/, "");
    if (catalogMap.has(base)) inferredId = base;
    else {
      const parentDirName = path.basename(path.dirname(path.dirname(absPath)));
      if (catalogMap.has(parentDirName)) inferredId = parentDirName;
    }
  }
  const prop = inferredId ? catalogMap.get(inferredId) : null;

  const warnings = [];
  const errors = [];
  if (analysis.triangles === 0) {
    errors.push("0 triangles found in GLB.");
  }
  if (prop?.tri_budget && analysis.triangles > prop.tri_budget) {
    warnings.push(`triangles ${analysis.triangles} > catalog tri_budget ${prop.tri_budget}`);
  }
  if (analysis.meshCount === 1 && analysis.triangles > 10000) {
    warnings.push(`single mesh has ${analysis.triangles} tris (>10,000 Roblox MeshPart per-mesh import cap; enable Decimate in Tripo or split sub-parts)`);
  }
  if (!analysis.bbox) {
    errors.push("missing vertex POSITION bounds");
  }

  const result = {
    file: absPath,
    assetId: inferredId,
    triangles: analysis.triangles,
    meshes: analysis.meshCount,
    images: analysis.imageCount,
    size: analysis.bbox ? roundVec(analysis.bbox.size) : null,
    minY: analysis.bbox ? Number(analysis.bbox.min[1].toFixed(4)) : null,
    targetSizeStuds: prop?.size_studs || null,
    triBudget: prop?.tri_budget || null,
    warnings,
    errors,
  };

  if (opts.normalize) {
    const { gltf: normGltf, appliedScale } = normalizeGltf(gltf, analysis, {
      targetSizeStuds: prop?.size_studs || null,
      yawDeg: opts.yawDeg || 0,
      scale: opts.scale,
    });
    const outPath = opts.outPath
      ? path.resolve(opts.outPath)
      : path.join(path.dirname(absPath), `${path.basename(absPath, ".glb")}.normalized.glb`);
    const outBuf = packGlb(normGltf, binBuffer);
    fs.writeFileSync(outPath, outBuf);
    const verifyParsed = parseGlb(outBuf);
    const verifyAnalysis = analyzeGltf(verifyParsed.gltf, verifyParsed.binBuffer);
    result.normalizedOut = outPath;
    result.appliedScale = Number(appliedScale.toFixed(5));
    result.normalizedSize = verifyAnalysis.bbox ? roundVec(verifyAnalysis.bbox.size) : null;
    result.normalizedMinY = verifyAnalysis.bbox ? Number(verifyAnalysis.bbox.min[1].toFixed(4)) : null;
  }

  return result;
}

function runSummary(catalogMap) {
  const activeTripoProps = [];
  for (const prop of catalogMap.values()) {
    if (prop.build_type === "mesh_tripo_meshy" && !DEFERRED_BOSS_IDS.has(prop.asset_id)) {
      activeTripoProps.push(prop);
    }
  }

  const glbFiles = [];
  if (fs.existsSync(PROPS_ROOT)) {
    for (const zoneDir of fs.readdirSync(PROPS_ROOT, { withFileTypes: true })) {
      if (!zoneDir.isDirectory()) continue;
      const zonePath = path.join(PROPS_ROOT, zoneDir.name);
      for (const propDir of fs.readdirSync(zonePath, { withFileTypes: true })) {
        if (!propDir.isDirectory()) continue;
        const modelDir = path.join(zonePath, propDir.name, "model");
        if (!fs.existsSync(modelDir)) continue;
        for (const f of fs.readdirSync(modelDir)) {
          if (f.toLowerCase().endsWith(".glb")) {
            glbFiles.push(path.join(modelDir, f));
          }
        }
      }
    }
  }

  const matchedIds = new Set();
  let errorCount = 0;
  let warnCount = 0;
  for (const glb of glbFiles) {
    const res = inspectSingleFile(glb, {}, catalogMap);
    if (res.assetId) matchedIds.add(res.assetId);
    errorCount += res.errors.length;
    warnCount += res.warnings.length;
    console.log(
      `[GLB] ${res.assetId || path.basename(res.file)} | tris=${res.triangles} | size=${JSON.stringify(res.size)} | minY=${res.minY} | warn=${res.warnings.length} err=${res.errors.length}`
    );
  }

  console.log("=== GLB 3D Asset Pipeline Summary ===");
  console.log(`Active Tripo/Meshy packs : ${activeTripoProps.length} (3 Boss props deferred)`);
  console.log(`GLB models present       : ${matchedIds.size} / ${activeTripoProps.length} packs (${glbFiles.length} .glb files)`);
  console.log(`Audit totals             : ${errorCount} errors, ${warnCount} warnings`);
  if (errorCount > 0) process.exitCode = 1;
}

function runSelfTest() {
  // Build a minimal 2-triangle off-center quad in Y=[5..9], X=[10..12], Z=[2..4]
  const positions = new Float32Array([
    10, 5, 2,
    12, 5, 4,
    12, 9, 4,
    10, 9, 2,
  ]);
  const indices = new Uint16Array([0, 1, 2, 0, 2, 3]);
  const binBuffer = Buffer.concat([Buffer.from(positions.buffer), Buffer.from(indices.buffer)]);

  const gltf = {
    asset: { version: "2.0", generator: "inspect_and_normalize_glb_selftest" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: "OffCenterTestMesh" }],
    meshes: [{
      primitives: [{
        attributes: { POSITION: 0 },
        indices: 1,
        mode: 4,
      }],
    }],
    buffers: [{ byteLength: binBuffer.length }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: positions.byteLength, target: 34962 },
      { buffer: 0, byteOffset: positions.byteLength, byteLength: indices.byteLength, target: 34963 },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 4, type: "VEC3", min: [10, 5, 2], max: [12, 9, 4] },
      { bufferView: 1, componentType: 5123, count: 6, type: "SCALAR" },
    ],
  };

  const packed = packGlb(gltf, binBuffer);
  const parsed = parseGlb(packed);
  const analysis = analyzeGltf(parsed.gltf, parsed.binBuffer);
  if (analysis.triangles !== 2) {
    throw new Error(`Self-test failed: expected 2 triangles, got ${analysis.triangles}`);
  }

  const { gltf: normGltf } = normalizeGltf(parsed.gltf, analysis, {
    targetSizeStuds: [4, 8, 4],
    yawDeg: 90,
  });
  const normPacked = packGlb(normGltf, parsed.binBuffer);
  const normParsed = parseGlb(normPacked);
  const normAnalysis = analyzeGltf(normParsed.gltf, normParsed.binBuffer);

  const eps = 1e-4;
  if (normAnalysis.triangles !== 2) {
    throw new Error(`Normalized triangle count mismatch: ${normAnalysis.triangles}`);
  }
  if (Math.abs(normAnalysis.bbox.min[1]) > eps) {
    throw new Error(`Normalized minY expected 0, got ${normAnalysis.bbox.min[1]}`);
  }
  if (Math.abs(normAnalysis.bbox.center[0]) > eps || Math.abs(normAnalysis.bbox.center[2]) > eps) {
    throw new Error(`Normalized XZ center expected (0,0), got ${JSON.stringify(normAnalysis.bbox.center)}`);
  }
  if (Math.abs(normAnalysis.bbox.size[1] - 8) > eps) {
    throw new Error(`Normalized height expected 8, got ${normAnalysis.bbox.size[1]}`);
  }

  console.log("[PASS] inspect_and_normalize_glb.mjs self-test passed (2 tris, grounded minY=0, centered XZ=0, scaled H=8).");
}

function parseArgs(argv) {
  const opts = { summary: false, selfTest: false, normalize: false, yawDeg: 0, assetId: null, outPath: null, scale: undefined, file: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--summary" || a === "--all") opts.summary = true;
    else if (a === "--self-test") opts.selfTest = true;
    else if (a === "--normalize") opts.normalize = true;
    else if (a === "--yaw" && i + 1 < argv.length) opts.yawDeg = Number(argv[++i]);
    else if (a === "--scale" && i + 1 < argv.length) opts.scale = Number(argv[++i]);
    else if (a === "--asset-id" && i + 1 < argv.length) opts.assetId = argv[++i];
    else if (a === "--out" && i + 1 < argv.length) opts.outPath = argv[++i];
    else if (!a.startsWith("-")) opts.file = a;
  }
  return opts;
}

const opts = parseArgs(process.argv.slice(2));
const catalogMap = loadCatalogMap();

if (opts.selfTest) {
  runSelfTest();
} else if (opts.summary || !opts.file) {
  runSummary(catalogMap);
} else {
  const res = inspectSingleFile(opts.file, opts, catalogMap);
  console.log(JSON.stringify(res, null, 2));
  if (res.errors.length > 0) process.exitCode = 1;
}
