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
function fixtureFetch(features, { tile = '0_0', tiles = [tile], failTile = false } = {}) {
  const payload = { version: 1, crs: 'EPSG:25830', tileSizeMetres: 1000, tile, features };
  const manifest = {
    version: 1, crs: 'EPSG:25830', tileSizeMetres: 1000,
    counts: { matchedBuildingIds: 1, missingHeightFootprints: 0 },
    tiles: tiles.map(key => ({ tile: key, featureCount: key === tile ? features.length : 0 })),
  };
  const calls = [];
  const fetchImpl = async url => {
    calls.push(url);
    if (url.endsWith('manifest.json')) return new Response(JSON.stringify(manifest), { status: 200 });
    if (failTile) return new Response('missing', { status: 404 });
    return new Response(gzipSync(Buffer.from(JSON.stringify(payload))), { status: 200 });
  };
  return { fetchImpl, calls };
}

test('loads a gzip tile and checks a point inside the building footprint', async () => {
  const features = [[123, 2400, [1000, 1000, 2000, 2000], [square(1000, 1000, 2000, 2000)]]];
  const fixture = fixtureFetch(features);
  const runtime = createBuildingCollidersRuntime({ fetchImpl: fixture.fetchImpl, projection, baseUrl: '/colliders/' });
  assert.equal(runtime.testPoint(15, 15).status, 'not-loaded');
  await runtime.preloadAt(15, 15);
  const hit = runtime.testPoint(15, 15);
  assert.equal(hit.status, 'blocked');
  assert.equal(hit.buildingId, 123);
  assert.equal(hit.buildingHeightMeters, 24);
  assert.equal(runtime.getState().loadedTileCount, 1);
  assert.deepEqual(fixture.calls, ['/colliders/manifest.json', '/colliders/0_0.json.gz']);
});

test('respects polygon holes and the avatar collision radius', async () => {
  const outer = square(1000, 1000, 3000, 3000);
  const hole = encodeRing([[1600, 1600], [1600, 2400], [2400, 2400], [2400, 1600], [1600, 1600]]);
  const fixture = fixtureFetch([[7, 1200, [1000, 1000, 3000, 3000], [outer, hole]]]);
  const runtime = createBuildingCollidersRuntime({ fetchImpl: fixture.fetchImpl, projection, baseUrl: '/colliders/' });
  await runtime.preloadAt(20, 20);
  assert.equal(runtime.testPoint(20, 20, { collisionRadiusMeters: 0 }).status, 'clear');
  assert.equal(runtime.testPoint(12, 20, { collisionRadiusMeters: 0 }).status, 'blocked');
  assert.equal(runtime.testPoint(15.8, 20, { collisionRadiusMeters: 0.3 }).status, 'blocked');
});

test('keeps disjoint polygon parts and ignores buildings shorter than the avatar', async () => {
  const parts = [square(1000, 1000, 1200, 1200), square(1800, 1800, 2200, 2200)];
  const fixture = fixtureFetch([
    [8, 500, 65000, [1000, 1000, 2200, 2200], parts],
    [9, 100, [3000, 3000, 4000, 4000], [square(3000, 3000, 4000, 4000)]],
  ]);
  const runtime = createBuildingCollidersRuntime({ fetchImpl: fixture.fetchImpl, projection, baseUrl: '/colliders/' });
  await runtime.preloadAt(10, 10);
  assert.equal(runtime.testPoint(11, 11, { collisionRadiusMeters: 0 }).status, 'blocked');
  assert.equal(runtime.testPoint(15, 15, { collisionRadiusMeters: 0 }).status, 'clear');
  assert.equal(runtime.testPoint(20, 20, { collisionRadiusMeters: 0 }).status, 'blocked');
  assert.equal(runtime.testPoint(35, 35, { collisionRadiusMeters: 0 }).status, 'clear');
});

test('an indexed empty tile is clear without a network request', async () => {
  const fixture = fixtureFetch([], { tiles: ['0_0'] });
  const runtime = createBuildingCollidersRuntime({ fetchImpl: fixture.fetchImpl, projection, baseUrl: '/colliders/' });
  await runtime.preloadAt(10, 10);
  assert.equal(runtime.testPoint(10, 10).status, 'clear');
  assert.equal(fixture.calls.length, 1);
});

test('reports not-loaded at a neighbouring tile until it is prefetched', async () => {
  const fixture = fixtureFetch([[1, 2000, [1000, 1000, 2000, 2000], [square(1000, 1000, 2000, 2000)]]], {
    tiles: ['0_0', '1_0'],
  });
  const runtime = createBuildingCollidersRuntime({ fetchImpl: fixture.fetchImpl, projection, baseUrl: '/colliders/' });
  await runtime.preloadAt(10, 10);
  assert.equal(runtime.testPoint(1010, 10).status, 'not-loaded');
});

test('rejects invalid manifest and invalid tile records', async () => {
  const badManifest = async () => new Response(JSON.stringify({ version: 2, crs: 'EPSG:25830', tileSizeMetres: 1000, tiles: [] }));
  const invalid = createBuildingCollidersRuntime({ fetchImpl: badManifest, projection });
  await assert.rejects(invalid.loadManifest(), /incompatible/);

  const fixture = fixtureFetch([[1, 1000, [0, 0, 10, 10], [[1, 2, 3]]]]);
  const runtime = createBuildingCollidersRuntime({ fetchImpl: fixture.fetchImpl, projection, baseUrl: '/colliders/' });
  await assert.rejects(runtime.preloadAt(10, 10), /Anillo de colisión inválido/);
});

test('evicts the least recently used tile when the cache limit is reached', async () => {
  const keys = ['0_0', '1_0', '2_0'];
  const manifest = {
    version: 1, crs: 'EPSG:25830', tileSizeMetres: 1000,
    tiles: keys.map(tile => ({ tile, featureCount: 1 })),
  };
  const fetchImpl = async url => {
    if (url.endsWith('manifest.json')) return new Response(JSON.stringify(manifest));
    const key = url.split('/').pop().replace('.json.gz', '');
    const payload = {
      version: 1, crs: 'EPSG:25830', tileSizeMetres: 1000, tile: key,
      features: [[Number(key[0]) + 1, 2000, [0, 0, 100, 100], [square(0, 0, 100, 100)]]],
    };
    return new Response(gzipSync(Buffer.from(JSON.stringify(payload))));
  };
  const runtime = createBuildingCollidersRuntime({
    fetchImpl, projection, baseUrl: '/colliders/', maxCachedTiles: 2,
  });
  await runtime.preloadAt(10, 10);
  await runtime.preloadAt(1010, 10);
  await runtime.preloadAt(2010, 10);
  assert.deepEqual(runtime.getState().cachedTileKeys, ['1_0', '2_0']);
  assert.equal(runtime.testPoint(10, 10).status, 'not-loaded');
});

test('disposal clears cache and prevents further loading', async () => {
  const fixture = fixtureFetch([]);
  const runtime = createBuildingCollidersRuntime({ fetchImpl: fixture.fetchImpl, projection, baseUrl: '/colliders/' });
  await runtime.preloadAt(10, 10);
  runtime.dispose();
  assert.equal(runtime.getState().disposed, true);
  assert.equal(runtime.getState().loadedTileCount, 0);
  await assert.rejects(runtime.preloadAt(10, 10), /cerrado/);
});
