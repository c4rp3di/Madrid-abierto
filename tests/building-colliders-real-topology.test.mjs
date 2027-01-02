import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { createBuildingCollidersRuntime } from '../src/game/building-colliders.js';

const path = process.argv[2] || 'data/buildings/colliders-v2.pack';
const bytes = await readFile(path);
assert.equal(bytes.subarray(0, 8).toString('utf8'), 'MDCOLV2\0');
const manifestLength = bytes.readUInt32LE(8);
const dataStart = 12 + manifestLength;
const manifest = JSON.parse(bytes.subarray(12, dataStart).toString('utf8'));
assert.equal(manifest.version, 2);
assert.equal(manifest.crs, 'EPSG:25830');

const tiles = new Map();
const idTiles = new Map();
const allFeatures = [];
for (const tile of manifest.tiles) {
  const start = dataStart + tile.offset;
  const raw = gunzipSync(bytes.subarray(start, start + tile.length));
  const payload = JSON.parse(raw.toString('utf8'));
  assert.equal(payload.tile, tile.tile);
  assert.equal(payload.version, 2);
  assert.equal(payload.features.length, tile.featureCount);
  const features = payload.features.map(row => {
    let x = 0, y = 0;
    const rings = row[4].map(encoded => {
      const points = [];
      for (let i = 0; i < encoded.length; i += 2) {
        if (i === 0) { x = encoded[i]; y = encoded[i + 1]; }
        else { x += encoded[i]; y += encoded[i + 1]; }
        points.push([x, y]);
      }
      return points;
    });
    const feature = { id: row[0], height: row[1] / 100, bounds: row[3], rings, tile: tile.tile };
    allFeatures.push(feature);
    if (!idTiles.has(feature.id)) idTiles.set(feature.id, new Set());
    idTiles.get(feature.id).add(tile.tile);
    return feature;
  });
  tiles.set(tile.tile, features);
}

function ringContains(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < xi + (y - yi) * (xj - xi) / (yj - yi)) inside = !inside;
  }
  return inside;
}
function polygonContains(feature, x, y) {
  let inside = false;
  for (const ring of feature.rings) if (ringContains(x, y, ring)) inside = !inside;
  return inside;
}
function tileKey(xMeters, yMeters) {
  return Math.floor(xMeters / 1000) + '_' + Math.floor(yMeters / 1000);
}
function decodeKey(key) {
  return key.split('_').map(Number);
}

const shared = [...idTiles.entries()].filter(([, keys]) => keys.size > 1);
assert.ok(shared.length > 0, 'el paquete real debe contener huellas repartidas entre teselas');

const packArray = new Uint8Array(bytes);
const runtime = createBuildingCollidersRuntime({
  packUrl: '/colliders-v2.pack',
  projection: (easting, northing) => ({ easting, northing }),
  fetchImpl: async () => new Response(packArray, { status: 200 }),
  maxCachedTiles: 8,
});

let boundaryChecks = 0;
let boundaryControl = null;
for (const feature of allFeatures) {
  if (feature.height <= 1.65) continue;
  const [minX, minY, maxX, maxY] = feature.bounds;
  const firstBoundary = (Math.floor(minX / 100000) + 1) * 100000;
  for (let boundary = firstBoundary; boundary < maxX; boundary += 100000) {
    const leftKey = tileKey((boundary - 10) / 100, (minY + maxY) / 200);
    const rightKey = tileKey((boundary + 10) / 100, (minY + maxY) / 200);
    const neighborExists = idTiles.get(feature.id)?.has(leftKey) && idTiles.get(feature.id)?.has(rightKey);
    if (!neighborExists) continue;
    const yMin = Math.max(minY, Math.min(...feature.rings[0].map(point => point[1])));
    const yMax = Math.min(maxY, Math.max(...feature.rings[0].map(point => point[1])));
    for (let y = yMin + 1; y < yMax; y += Math.max(1, Math.floor((yMax - yMin) / 80))) {
      if (!polygonContains(feature, boundary - 10, y) || !polygonContains(feature, boundary + 10, y)) continue;
      const left = { x: (boundary - 10) / 100, y: y / 100 };
      const right = { x: (boundary + 10) / 100, y: y / 100 };
      await runtime.preloadAt(left.x, left.y);
      const leftHit = runtime.testPoint(left.x, left.y, { collisionRadiusMeters: 0 });
      await runtime.preloadAt(right.x, right.y);
      const rightHit = runtime.testPoint(right.x, right.y, { collisionRadiusMeters: 0 });
      if (leftHit.status === 'blocked' && leftHit.buildingId === feature.id &&
          rightHit.status === 'blocked' && rightHit.buildingId === feature.id) {
        boundaryChecks += 1;
        boundaryControl = { id: feature.id, boundaryMeters: boundary / 100, northingMeters: y / 100, leftTile: leftHit.tileKey, rightTile: rightHit.tileKey };
        break;
      }
    }
    if (boundaryChecks) break;
  }
  if (boundaryChecks) break;
}
assert.ok(boundaryChecks > 0, 'debe existir al menos un edificio alto real que cruce un límite de tesela y bloquee a ambos lados');

let holeChecks = 0;
let holeControl = null;
for (const feature of allFeatures) {
  if (feature.rings.length < 2) continue;
  const hole = feature.rings[1];
  const xs = hole.map(point => point[0]), ys = hole.map(point => point[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  const stepX = Math.max(1, Math.floor((maxX - minX) / 20));
  const stepY = Math.max(1, Math.floor((maxY - minY) / 20));
  let found = null;
  for (let x = minX + 1; x < maxX && !found; x += stepX) {
    for (let y = minY + 1; y < maxY; y += stepY) {
      if (ringContains(x, y, hole) && ringContains(x, y, feature.rings[0])) {
        found = { x: x / 100, y: y / 100 };
        break;
      }
    }
  }
  if (!found) continue;
  await runtime.preloadAt(found.x, found.y);
  const result = runtime.testPoint(found.x, found.y, { collisionRadiusMeters: 0 });
  if (result.status === 'clear') {
    holeChecks += 1;
    holeControl = { id: feature.id, tile: result.tileKey, pointMeters: found };
    break;
  }
}
let horizontalBoundaryChecks = 0;
let horizontalBoundaryControl = null;
for (const feature of allFeatures) {
  if (feature.height <= 1.65) continue;
  const [minX, minY, maxX, maxY] = feature.bounds;
  const firstBoundary = (Math.floor(minY / 100000) + 1) * 100000;
  for (let boundary = firstBoundary; boundary < maxY; boundary += 100000) {
    const centerX = (minX + maxX) / 200;
    const lowerKey = tileKey(centerX, (boundary - 10) / 100);
    const upperKey = tileKey(centerX, (boundary + 10) / 100);
    if (!idTiles.get(feature.id)?.has(lowerKey) || !idTiles.get(feature.id)?.has(upperKey)) continue;
    const xMin = Math.min(...feature.rings[0].map(point => point[0]));
    const xMax = Math.max(...feature.rings[0].map(point => point[0]));
    for (let x = xMin + 1; x < xMax; x += Math.max(1, Math.floor((xMax - xMin) / 80))) {
      if (!polygonContains(feature, x, boundary - 10) || !polygonContains(feature, x, boundary + 10)) continue;
      const lower = { x: x / 100, y: (boundary - 10) / 100 };
      const upper = { x: x / 100, y: (boundary + 10) / 100 };
      await runtime.preloadAt(lower.x, lower.y);
      const lowerHit = runtime.testPoint(lower.x, lower.y, { collisionRadiusMeters: 0 });
      await runtime.preloadAt(upper.x, upper.y);
      const upperHit = runtime.testPoint(upper.x, upper.y, { collisionRadiusMeters: 0 });
      if (lowerHit.status === 'blocked' && lowerHit.buildingId === feature.id &&
          upperHit.status === 'blocked' && upperHit.buildingId === feature.id) {
        horizontalBoundaryChecks += 1;
        horizontalBoundaryControl = { id: feature.id, boundaryMeters: boundary / 100, eastingMeters: x / 100, lowerTile: lowerHit.tileKey, upperTile: upperHit.tileKey };
        break;
      }
    }
    if (horizontalBoundaryChecks) break;
  }
  if (horizontalBoundaryChecks) break;
}
assert.ok(horizontalBoundaryChecks > 0, 'debe existir un edificio alto real que cruce un límite horizontal de tesela y bloquee a ambos lados');

function findFilledInteriorPoint(feature, ringIndex) {
  const ring = feature.rings[ringIndex];
  const xs = ring.map(point => point[0]), ys = ring.map(point => point[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  const stepX = Math.max(1, Math.floor((maxX - minX) / 20));
  const stepY = Math.max(1, Math.floor((maxY - minY) / 20));
  for (let x = minX + 1; x < maxX; x += stepX) {
    for (let y = minY + 1; y < maxY; y += stepY) {
      if (!ringContains(x, y, ring)) continue;
      if (feature.rings.some((other, index) => index !== ringIndex && ringContains(x, y, other))) continue;
      return { x: x / 100, y: y / 100 };
    }
  }
  return null;
}

let multipartChecks = 0;
let multipartControl = null;
for (const feature of allFeatures) {
  if (feature.height <= 1.65 || feature.rings.length < 2) continue;
  const parts = [];
  for (let index = 0; index < feature.rings.length; index += 1) {
    const point = findFilledInteriorPoint(feature, index);
    if (point) parts.push(point);
    if (parts.length >= 2) break;
  }
  if (parts.length < 2) continue;
  let validParts = 0;
  let tile = null;
  for (const point of parts) {
    await runtime.preloadAt(point.x, point.y);
    const result = runtime.testPoint(point.x, point.y, { collisionRadiusMeters: 0 });
    if (result.status === 'blocked' && result.buildingId === feature.id) {
      validParts += 1;
      tile = result.tileKey;
    }
  }
  if (validParts === 2) {
    multipartChecks += 1;
    multipartControl = { id: feature.id, tile, testedParts: validParts };
    break;
  }
}

runtime.dispose();
assert.ok(holeChecks > 0, 'debe existir al menos un hueco real en el que el runtime no genere una colisión');
assert.ok(multipartChecks > 0, 'debe existir una huella municipal multipartes con dos partes colisionables');

process.stdout.write(JSON.stringify({
  status: 'PASS',
  packBytes: bytes.length,
  tiles: manifest.tiles.length,
  uniqueFootprints: idTiles.size,
  crossTileFootprints: shared.length,
  realBoundaryChecks: boundaryChecks,
  boundaryControl,
  realHorizontalBoundaryChecks: horizontalBoundaryChecks,
  horizontalBoundaryControl,
  realHoleChecks: holeChecks,
  holeControl,
  realMultipartChecks: multipartChecks,
  multipartControl,
}, null, 2) + '\n');
