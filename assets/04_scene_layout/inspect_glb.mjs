#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const CATALOG_PATH = path.resolve(__dirname, '../02_prop_catalog/prop_catalog.json');
const MAX_ROBLOX_TRIS = 20000;
const MAX_FILE_BYTES = 20 * 1024 * 1024;

function loadCatalogMap() {
	const map = new Map();
	if (!fs.existsSync(CATALOG_PATH)) return map;
	const raw = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8'));
	for (const entry of raw.props ?? []) {
		map.set(entry.asset_id, entry);
	}
	return map;
}

function getImageDimensions(buf, mimeType) {
	if (!buf || buf.length < 24) return null;
	if (mimeType === 'image/png' && buf.readUInt32BE(0) === 0x89504e47) {
		return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
	}
	if (mimeType === 'image/jpeg' && buf[0] === 0xff && buf[1] === 0xd8) {
		let offset = 2;
		while (offset + 9 < buf.length) {
			if (buf[offset] !== 0xff) break;
			const marker = buf[offset + 1];
			const len = buf.readUInt16BE(offset + 2);
			if (marker >= 0xc0 && marker <= 0xc3) {
				return { height: buf.readUInt16BE(offset + 5), width: buf.readUInt16BE(offset + 7) };
			}
			if (len < 2) break;
			offset += 2 + len;
		}
	}
	if (mimeType === 'image/webp' && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
		const chunk = buf.toString('ascii', 12, 16);
		if (chunk === 'VP8X' && buf.length >= 30) {
			const w = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
			const h = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
			return { width: w, height: h };
		}
		if (chunk === 'VP8 ' && buf.length >= 30) {
			return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
		}
		if (chunk === 'VP8L' && buf.length >= 25) {
			const bits = buf.readUInt32LE(21);
			return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
		}
	}
	return null;
}

function inspectGlb(filePath, catalogMap) {
	const buf = fs.readFileSync(filePath);
	const errors = [];
	const warnings = [];

	if (buf.length < 20) {
		throw new Error(`File too small to be a valid GLB: ${buf.length} bytes`);
	}
	const magic = buf.toString('ascii', 0, 4);
	const version = buf.readUInt32LE(4);
	const totalLength = buf.readUInt32LE(8);
	if (magic !== 'glTF' || version !== 2) {
		throw new Error(`Invalid GLB header (magic=${magic}, version=${version})`);
	}
	if (totalLength !== buf.length) {
		warnings.push(`Header length (${totalLength}) != file size (${buf.length})`);
	}

	let offset = 12;
	let gltf = null;
	let binChunk = null;
	while (offset + 8 <= buf.length) {
		const chunkLen = buf.readUInt32LE(offset);
		const chunkType = buf.readUInt32LE(offset + 4);
		const chunkStart = offset + 8;
		const chunkEnd = chunkStart + chunkLen;
		if (chunkEnd > buf.length) {
			throw new Error(`Corrupt chunk at offset ${offset}: exceeds file length`);
		}
		if (chunkType === 0x4e4f534a) {
			gltf = JSON.parse(buf.subarray(chunkStart, chunkEnd).toString('utf8'));
		} else if (chunkType === 0x004e4942) {
			binChunk = buf.subarray(chunkStart, chunkEnd);
		}
		offset = chunkEnd;
	}

	if (!gltf) {
		throw new Error('Missing glTF JSON chunk in GLB');
	}

	const accessors = gltf.accessors ?? [];
	const bufferViews = gltf.bufferViews ?? [];
	const meshes = gltf.meshes ?? [];
	const images = gltf.images ?? [];

	let primitiveCount = 0;
	let totalVertices = 0;
	let totalTriangles = 0;
	const minPos = [Infinity, Infinity, Infinity];
	const maxPos = [-Infinity, -Infinity, -Infinity];
	let hasBounds = false;

	for (const mesh of meshes) {
		for (const prim of mesh.primitives ?? []) {
			primitiveCount += 1;
			const posIdx = prim.attributes?.POSITION;
			if (posIdx !== undefined && accessors[posIdx]) {
				const acc = accessors[posIdx];
				totalVertices += acc.count ?? 0;
				if (Array.isArray(acc.min) && Array.isArray(acc.max) && acc.min.length >= 3 && acc.max.length >= 3) {
					hasBounds = true;
					for (let i = 0; i < 3; i++) {
						minPos[i] = Math.min(minPos[i], acc.min[i]);
						maxPos[i] = Math.max(maxPos[i], acc.max[i]);
					}
				}
			}

			const mode = prim.mode ?? 4;
			if (mode !== 4) {
				warnings.push(`Primitive uses non-TRIANGLES mode=${mode}`);
				continue;
			}
			if (prim.indices !== undefined && accessors[prim.indices]) {
				totalTriangles += Math.floor((accessors[prim.indices].count ?? 0) / 3);
			} else if (posIdx !== undefined && accessors[posIdx]) {
				totalTriangles += Math.floor((accessors[posIdx].count ?? 0) / 3);
			}
		}
	}

	const imageDetails = images.map((img, idx) => {
		let byteLength = null;
		let dims = null;
		if (img.bufferView !== undefined && bufferViews[img.bufferView] && binChunk) {
			const bv = bufferViews[img.bufferView];
			const start = bv.byteOffset ?? 0;
			const end = start + (bv.byteLength ?? 0);
			if (end <= binChunk.length) {
				const slice = binChunk.subarray(start, end);
				byteLength = slice.length;
				dims = getImageDimensions(slice, img.mimeType);
			}
		}
		return {
			index: idx,
			mimeType: img.mimeType ?? 'unknown',
			byteLength,
			dims,
		};
	});

	if (buf.length >= MAX_FILE_BYTES) {
		errors.push(`File size ${(buf.length / (1024 * 1024)).toFixed(2)} MB exceeds 20 MB limit`);
	}
	if (totalTriangles === 0) {
		errors.push('Zero triangles found in GLB');
	}
	if (totalTriangles > MAX_ROBLOX_TRIS) {
		errors.push(`Total triangles (${totalTriangles}) exceeds Roblox single-MeshPart limit (${MAX_ROBLOX_TRIS})`);
	}

	const assetId = path.basename(filePath, path.extname(filePath));
	const catalogEntry = catalogMap.get(assetId);
	if (catalogEntry?.tri_budget && totalTriangles > catalogEntry.tri_budget) {
		warnings.push(`Triangles (${totalTriangles}) exceeds catalog tri_budget (${catalogEntry.tri_budget})`);
	}

	return {
		filePath,
		assetId,
		bytes: buf.length,
		mb: Number((buf.length / (1024 * 1024)).toFixed(3)),
		meshCount: meshes.length,
		primitiveCount,
		totalVertices,
		totalTriangles,
		bounds: hasBounds
			? {
					min: minPos.map((v) => Number(v.toFixed(4))),
					max: maxPos.map((v) => Number(v.toFixed(4))),
					size: [0, 1, 2].map((i) => Number((maxPos[i] - minPos[i]).toFixed(4))),
				}
			: null,
		images: imageDetails,
		catalogEntry: catalogEntry
			? {
					size_studs: catalogEntry.size_studs,
					tri_budget: catalogEntry.tri_budget ?? null,
					collision_fidelity: catalogEntry.collision_fidelity ?? null,
					streaming_mode: catalogEntry.streaming_mode ?? null,
				}
			: null,
		warnings,
		errors,
	};
}

const args = process.argv.slice(2);
if (args.length === 0) {
	console.error('Usage: node inspect_glb.mjs <file1.glb> [file2.glb ...]');
	process.exit(1);
}

const catalogMap = loadCatalogMap();
let hasFailure = false;

for (const target of args) {
	const resolved = path.resolve(target);
	if (!fs.existsSync(resolved)) {
		console.error(`FAIL: File not found: ${resolved}`);
		hasFailure = true;
		continue;
	}
	try {
		const r = inspectGlb(resolved, catalogMap);
		console.log(`=== GLB Inspection: ${path.basename(r.filePath)} ===`);
		console.log(`Path          : ${r.filePath}`);
		console.log(`Size          : ${r.bytes} bytes (${r.mb} MB)`);
		console.log(`Meshes/Prims  : ${r.meshCount} / ${r.primitiveCount}`);
		console.log(`Vertices      : ${r.totalVertices}`);
		console.log(`Triangles     : ${r.totalTriangles} (Roblox MeshPart max: ${MAX_ROBLOX_TRIS})`);
		if (r.bounds) {
			const [w, h, d] = r.bounds.size;
			console.log(`Bounds min    : [${r.bounds.min.join(', ')}]`);
			console.log(`Bounds max    : [${r.bounds.max.join(', ')}]`);
			console.log(`Extent [W,H,D]: [${w}, ${h}, ${d}] (minY=${r.bounds.min[1]})`);
		}
		console.log(`Textures      : ${r.images.length}`);
		for (const img of r.images) {
			const dimStr = img.dims ? `${img.dims.width}x${img.dims.height}` : 'unknown';
			const kbStr = img.byteLength !== null ? `${(img.byteLength / 1024).toFixed(1)} KB` : 'external';
			console.log(`  - [${img.index}] ${img.mimeType}, ${dimStr}, ${kbStr}`);
		}
		if (r.catalogEntry) {
			console.log(
				`Catalog Match : size_studs=${JSON.stringify(r.catalogEntry.size_studs)}, collision=${r.catalogEntry.collision_fidelity}, streaming=${r.catalogEntry.streaming_mode}`
			);
		}
		for (const w of r.warnings) console.log(`WARN: ${w}`);
		for (const e of r.errors) console.error(`ERROR: ${e}`);
		if (r.errors.length > 0) {
			hasFailure = true;
			console.log('RESULT: FAIL');
		} else {
			console.log('RESULT: PASS');
		}
	} catch (err) {
		hasFailure = true;
		console.error(`ERROR inspecting ${resolved}: ${err.message}`);
	}
}

process.exit(hasFailure ? 1 : 0);
