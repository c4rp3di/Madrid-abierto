import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { createBuildingCollidersRuntime } from '../src/game/building-colliders.js';

const projection = (easting, northing) => ({ easting, northing });
const encodeRing = points => {
  const out = [];
  let x = 0, y = 0;
  points.forEach(([nextX, nextY], index) => {
    if (index === 0) out.push(nextX, nextY);
    else out.push(nextX - x, nextY - y);
    x = nextX; y = nextY;
  });
  return out;
};
const square = (x0, y0, x1, y1) => encodeRing([
  [x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0],
]);

function makePack(entries, manifestOverrides = {}) {
  const blocks = [];
  let offset = 0;
  const tiles = entries.map(({ tile, features }) => {
    const bytes = features.length
      ? gzipSync(Buffer.from(JSON.stringify({
        version: 2, crs: 'EPSG:25830', tileSizeMetres: 1000, tile, features,
      })))
      : Buffer.alloc(0);
    const metadata = { tile, featureCount: features.length, offset, length: bytes.length };
    if (bytes.length) { blocks.push(bytes); offset += bytes.length; }
    return metadata;
  });
  const manifest = {
    version: 2, packFormat: 'MDCOLV2', crs: 'EPSG:25830', tileSizeMetres: 1000,
    fallbackMarginMeters: 4,
    counts: { matchedBuildingIds: 1, missingHeightFootprints: 0, fallbackHeightFootprints: 0 },
    tiles,
    ...manifestOverrides,
  };
  const manifestBytes = Buffer.from(JSON.stringify(manifest));
  const header = Buffer.alloc(12);
  Buffer.from([0x4d, 0x44, 0x43, 0x4f, 0x4c, 0x56, 0x32, 0x00]).copy(header, 0);
  header.writeUInt32LE(manifestBytes.length, 8);
  return Buffer.concat([header, manifestBytes, ...blocks]);
}

function fixtureFetch(features, { tile = '0_0', tiles = [tile], failPack = false } = {}) {
  const pack = makePack(tiles.map(key => ({ tile: key, features: key === tile ? features : [] })));
  const calls = [];
  const fetchImpl = async url => {
    calls.push(url);
    if (failPack) return new Response('missing', { status: 404 });
    return new Response(pack, { status: 200 });
  };
  return { fetchImpl, calls, pack };
}

const runtimeFor = fetchImpl => createBuildingCollidersRuntime({
  fetchImpl, projection, packUrl: '/colliders-v2.pack',
});

test('loads a packed gzip tile and checks a point inside the building footprint', async () => {
  const features = [[123, 2400, 68000, [1000, 1000, 2000, 2000], [square(1000, 1000, 2000, 2000)]]];
  const fixture = fixtureFetch(features);
  const runtime = runtimeFor(fixture.fetchImpl);
  assert.equal(runtime.testPoint(15, 15).status, 'not-loaded');
  await runtime.preloadAt(15, 15);
  const hit = runtime.testPoint(15, 15);
  assert.equal(hit.status, 'blocked');
  assert.equal(hit.buildingId, 123);
  assert.equal(hit.buildingHeightMeters, 24);
  assert.equal(hit.heightSource, 'ALTURA_RELATIVE');
  assert.equal(runtime.getState().loadedTileCount, 1);
  assert.equal(runtime.getState().packBytes, fixture.pack.length);
  assert.deepEqual(fixture.calls, ['/colliders-v2.pack']);
});

test('respects polygon holes and the avatar collision radius', async () => {
  const outer = square(1000, 1000, 3000, 3000);
  const hole = encodeRing([[1600, 1600], [1600, 2400], [2400, 2400], [2400, 1600], [1600, 1600]]);
  const fixture = fixtureFetch([[7, 1200, 65000, [1000, 1000, 3000, 3000], [outer, hole]]]);
  const runtime = runtimeFor(fixture.fetchImpl);
  await runtime.preloadAt(20, 20);
  assert.equal(runtime.testPoint(20, 20, { collisionRadiusMeters: 0 }).status, 'clear');
  assert.equal(runtime.testPoint(12, 20, { collisionRadiusMeters: 0 }).status, 'blocked');
  assert.equal(runtime.testPoint(15.8, 20, { collisionRadiusMeters: 0.3 }).status, 'blocked');
});

test('keeps disjoint polygon parts and ignores buildings shorter than the avatar', async () => {
  const parts = [square(1000, 1000, 1200, 1200), square(1800, 1800, 2200, 2200)];
  const fixture = fixtureFetch([
    [8, 500, 65000, [1000, 1000, 2200, 2200], parts],
    [9, 100, 65000, [3000, 3000, 4000, 4000], [square(3000, 3000, 4000, 4000)]],
  ]);
  const runtime = runtimeFor(fixture.fetchImpl);
  await runtime.preloadAt(10, 10);
  assert.equal(runtime.testPoint(11, 11, { collisionRadiusMeters: 0 }).status, 'blocked');
  assert.equal(runtime.testPoint(15, 15, { collisionRadiusMeters: 0 }).status, 'clear');
  assert.equal(runtime.testPoint(20, 20, { collisionRadiusMeters: 0 }).status, 'blocked');
  assert.equal(runtime.testPoint(35, 35, { collisionRadiusMeters: 0 }).status, 'clear');
});

test('uses the 4 m conservative terrain-relative fallback for unmatched buildings', async () => {
  const fixture = fixtureFetch([[42, 0, 10000, [1000, 1000, 2000, 2000], [square(1000, 1000, 2000, 2000)]]]);
  const runtime = runtimeFor(fixture.fetchImpl);
  await runtime.preloadAt(15, 15);
  const safeHit = runtime.testPoint(15, 15, { collisionRadiusMeters: 0, terrainOrthometricHeight: 9400 });
  assert.equal(safeHit.status, 'blocked');
  assert.equal(safeHit.buildingHeightMeters, 2);
  assert.equal(safeHit.heightSource, 'TOPZ_TERRAIN_INFERRED');
  const shortStructure = runtime.testPoint(15, 15, { collisionRadiusMeters: 0, terrainOrthometricHeight: 9450 });
  assert.equal(shortStructure.status, 'clear');
});

test('requires a terrain sample before deciding an unmatched building height', async () => {
  const fixture = fixtureFetch([[43, 0, 10000, [1000, 1000, 2000, 2000], [square(1000, 1000, 2000, 2000)]]]);
  const runtime = runtimeFor(fixture.fetchImpl);
  await runtime.preloadAt(15, 15);
  assert.equal(runtime.testPoint(15, 15, { collisionRadiusMeters: 0 }).status, 'needs-ground-height');
});

test('uses the greater of relative ALTURA and the inferred terrain-relative top', async () => {
  const fixture = fixtureFetch([[44, 800, 10000, [1000, 1000, 2000, 2000], [square(1000, 1000, 2000, 2000)]]]);
  const runtime = runtimeFor(fixture.fetchImpl);
  await runtime.preloadAt(15, 15);
  const hit = runtime.testPoint(15, 15, { collisionRadiusMeters: 0, terrainOrthometricHeight: 8700 });
  assert.equal(hit.status, 'blocked');
  assert.equal(hit.buildingHeightMeters, 9);
  assert.equal(hit.heightSource, 'TOPZ_TERRAIN_INFERRED');
});

test('an indexed empty tile is clear without a second network request', async () => {
  const fixture = fixtureFetch([], { tiles: ['0_0'] });
  const runtime = runtimeFor(fixture.fetchImpl);
  await runtime.preloadAt(10, 10);
  assert.equal(runtime.testPoint(10, 10).status, 'clear');
  assert.equal(fixture.calls.length, 1);
});

test('reports not-loaded at a neighbouring tile until it is prefetched', async () => {
  const fixture = fixtureFetch([[1, 2000, 65000, [1000, 1000, 2000, 2000], [square(1000, 1000, 2000, 2000)]]], {
    tiles: ['0_0', '1_0'],
  });
  const runtime = runtimeFor(fixture.fetchImpl);
  await runtime.preloadAt(10, 10);
  assert.equal(runtime.testPoint(1010, 10).status, 'not-loaded');
});

test('rejects invalid manifest, pack header and tile records', async () => {
  const badManifest = runtimeFor(async () => new Response(makePack([], { version: 3 })));
  await assert.rejects(badManifest.loadManifest(), /incompatible/);
  const badHeader = runtimeFor(async () => new Response(Buffer.alloc(24)));
  await assert.rejects(badHeader.loadManifest(), /Cabecera/);
  const fixture = fixtureFetch([[1, 1000, 65000, [0, 0, 10, 10], [[1, 2, 3]]]]);
  const runtime = runtimeFor(fixture.fetchImpl);
  await assert.rejects(runtime.preloadAt(10, 10), /Anillo de colisión inválido/);
});

test('evicts the least recently used tile when the cache limit is reached', async () => {
  const pack = makePack(['0_0', '1_0', '2_0'].map((tile, index) => ({
    tile,
    features: [[index + 1, 2000, 65000, [0, 0, 100, 100], [square(0, 0, 100, 100)]]],
  })));
  const runtime = createBuildingCollidersRuntime({
    fetchImpl: async () => new Response(pack),
    projection,
    packUrl: '/colliders-v2.pack',
    maxCachedTiles: 2,
  });
  await runtime.preloadAt(10, 10);
  await runtime.preloadAt(1010, 10);
  await runtime.preloadAt(2010, 10);
  assert.deepEqual(runtime.getState().cachedTileKeys, ['1_0', '2_0']);
  assert.equal(runtime.testPoint(10, 10).status, 'not-loaded');
});

test('disposal clears cache and prevents further loading', async () => {
  const fixture = fixtureFetch([]);
  const runtime = runtimeFor(fixture.fetchImpl);
  await runtime.preloadAt(10, 10);
  runtime.dispose();
  assert.equal(runtime.getState().disposed, true);
  assert.equal(runtime.getState().loadedTileCount, 0);
  await assert.rejects(runtime.preloadAt(10, 10), /cerrado/);
});
