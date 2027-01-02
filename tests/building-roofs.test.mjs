import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { createBuildingRoofsRuntime } from '../src/game/building-roofs.js';

const ring = points => {
  const out = [];
  let x = 0, y = 0;
  points.forEach(([nextX, nextY], index) => {
    if (index === 0) out.push(nextX, nextY);
    else out.push(nextX - x, nextY - y);
    x = nextX;
    y = nextY;
  });
  return out;
};

function makePack(patches) {
  const payload = Buffer.from(JSON.stringify({
    version: 1, crs: 'EPSG:25830', tileSizeMetres: 1000, tile: '1_2', patches,
  }));
  const block = gzipSync(payload);
  const manifest = Buffer.from(JSON.stringify({
    version: 1, packFormat: 'MDROOF1', crs: 'EPSG:25830', tileSizeMetres: 1000,
    verticalReference: 'INFERRED_AGAINST_IGN_MDT02',
    counts: { assignedPatches: patches.length },
    tiles: [{ tile: '1_2', patchCount: patches.length, offset: 0, length: block.length }],
  }));
  const header = Buffer.alloc(12);
  Buffer.from('MDROOF1\0').copy(header);
  header.writeUInt32LE(manifest.length, 8);
  return Buffer.concat([header, manifest, block]);
}

const outer = ring([
  [100000, 200000], [101000, 200000], [101000, 201000],
  [100000, 201000], [100000, 200000],
]);
const hole = ring([
  [100400, 200400], [100600, 200400], [100600, 200600],
  [100400, 200600], [100400, 200400],
]);
const patch = [101, 202, 12000, 2000, 10000, [100000, 200000, 101000, 201000], [outer, hole]];

function runtime(bytes = makePack([patch]), maxCachedTiles = 2) {
  return createBuildingRoofsRuntime({
    packUrl: '/roof.pack',
    maxCachedTiles,
    projection: (longitude, latitude) => ({ easting: longitude, northing: latitude }),
    fetchImpl: async () => new Response(bytes, { status: 200 }),
  });
}

test('loads a spatially reassigned roof patch and derives its local height from MDT02', async () => {
  const roofs = runtime();
  await roofs.preloadAt(1002, 2002);
  const sample = roofs.sampleAt(1002, 2002, { terrainOrthometricHeight: 100, clearanceMeters: 0 });
  assert.equal(sample.status, 'surface');
  assert.equal(sample.buildingId, 101);
  assert.equal(sample.sourceBuildingId, 202);
  assert.equal(sample.heightAboveTerrain, 20);
  assert.equal(sample.heightSource, 'Z_CAMB_ALT_MINUS_MDT02_INFERRED');
  roofs.dispose();
});

test('keeps roof holes non-walkable', async () => {
  const roofs = runtime();
  await roofs.preloadAt(1005, 2005);
  assert.equal(roofs.sampleAt(1005, 2005, { terrainOrthometricHeight: 100, clearanceMeters: 0 }).status, 'no-roof-patch');
  roofs.dispose();
});

test('rejects points too close to roof edges', async () => {
  const roofs = runtime();
  await roofs.preloadAt(1000.1, 2005);
  assert.equal(roofs.sampleAt(1000.1, 2005, { terrainOrthometricHeight: 100 }).status, 'edge-too-close');
  roofs.dispose();
});

test('requires a real local ground sample and fails closed on vertical mismatch', async () => {
  const roofs = runtime();
  await roofs.preloadAt(1002, 2002);
  assert.equal(roofs.sampleAt(1002, 2002).status, 'needs-ground-height');
  assert.equal(roofs.sampleAt(1002, 2002, { terrainOrthometricHeight: 125, clearanceMeters: 0 }).status, 'vertical-mismatch');
  roofs.dispose();
});

test('reports unloaded tiles separately and exposes cached tile state', async () => {
  const roofs = runtime();
  assert.equal(roofs.sampleAt(1002, 2002).status, 'not-loaded');
  await roofs.preloadAt(1002, 2002);
  assert.equal(roofs.sampleAt(1009, 2009, { terrainOrthometricHeight: 100, clearanceMeters: 0 }).status, 'surface');
  assert.equal(roofs.getState().loadedTileCount, 1);
  roofs.dispose();
});

test('rejects malformed roof pack headers', async () => {
  const malformed = Buffer.from(makePack([patch]));
  malformed[0] = 0;
  const roofs = runtime(malformed);
  await assert.rejects(() => roofs.loadManifest(), /Cabecera/);
});

test('selects the nearest overlapping roof level and rejects unsafe vertical jumps', async () => {
  const higherPatch = [102, 202, 12500, 2500, 10000, [100000, 200000, 101000, 201000], [outer, hole]];
  const roofs = runtime(makePack([patch, higherPatch]));
  await roofs.preloadAt(1002, 2002);
  const lower = roofs.sampleAt(1002, 2002, {
    terrainOrthometricHeight: 100, currentHeightAboveTerrain: 20, maxStepMeters: 0.6, clearanceMeters: 0,
  });
  assert.equal(lower.status, 'surface');
  assert.equal(lower.buildingId, 101);
  const upper = roofs.sampleAt(1002, 2002, {
    terrainOrthometricHeight: 100, currentHeightAboveTerrain: 25, maxStepMeters: 0.6, clearanceMeters: 0,
  });
  assert.equal(upper.status, 'surface');
  assert.equal(upper.buildingId, 102);
  const gap = roofs.sampleAt(1002, 2002, {
    terrainOrthometricHeight: 100, currentHeightAboveTerrain: 22, maxStepMeters: 0.6, clearanceMeters: 0,
  });
  assert.equal(gap.status, 'vertical-step-too-high');
  roofs.dispose();
});
