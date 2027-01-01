import test from 'node:test';
import assert from 'node:assert/strict';
import { createIgnMdt02Installer } from '../src/geo/ign-mdt02-installer.js';
import { deserializeTerrainTile } from '../src/geo/terrain-tile-codec.js';

const manifest = {
  manifestVersion: 1,
  tileCount: 3,
  terrain: { coverageId: 'Elevacion25830_2', horizontalCrs: 'EPSG:25830', estimatedTotalBytes: 3000 },
  tiles: [
    { id: '1000_2000', easting: 1000, northing: 2000 },
    { id: '2000_2000', easting: 2000, northing: 2000 },
    { id: '3000_2000', easting: 3000, northing: 2000 },
  ],
};

function makeStore(initial = []) {
  const values = new Map(initial);
  return {
    values,
    async keys() { return [...values.keys()]; },
    async put(id, bytes) { values.set(id, bytes.slice()); },
    async get(id) { return values.get(id)?.slice() ?? null; },
  };
}

function makeTile(easting) {
  return {
    grid: {
      ncols: 2, nrows: 2, cellSize: 2,
      westCenter: easting + 1, northCenter: 2003,
      noDataValue: null,
      values: Float64Array.from([650.123,650.456,651.789,652.012]),
    },
  };
}

test('preflight estima el espacio de las teselas pendientes y rechaza cuota insuficiente', async () => {
  const store = makeStore();
  const installer = createIgnMdt02Installer({
    manifest, store, source: { fetchTile: async () => makeTile(1000) },
    storageInfo: async () => ({ persisted: true, availableBytes: 5000 }),
    safetyMarginBytes: 100,
  });
  const result = await installer.preflight();
  assert.equal(result.requiredBytes, 3100);
  assert.equal(result.tileCount, 3);
  assert.equal(result.persisted, true);
  await assert.rejects(
    createIgnMdt02Installer({
      manifest, store, source: { fetchTile: async () => makeTile(1000) },
      storageInfo: async () => ({ availableBytes: 1000 }),
      safetyMarginBytes: 100,
    }).preflight(),
    error => error.requiredBytes === 3100 && error.availableBytes === 1000,
  );
});

test('la instalación reanuda teselas existentes y persiste las restantes', async () => {
  const store = makeStore([['1000_2000', new Uint8Array([1,2,3])]]);
  let calls = 0;
  const source = { fetchTile: async easting => { calls++; return makeTile(easting); } };
  const progress = [];
  const installer = createIgnMdt02Installer({
    manifest, store, source,
    storageInfo: async () => ({ persisted: true, availableBytes: 100000 }),
    safetyMarginBytes: 0,
    onProgress: state => progress.push(state),
  });
  const report = await installer.install({ onProgress: state => progress.push(state) });
  assert.equal(report.complete, true);
  assert.equal(report.skipped, 1);
  assert.equal(report.downloaded, 2);
  assert.equal(report.failed, 0);
  assert.equal(calls, 2);
  assert.equal((await store.keys()).length, 3);
  assert.ok(progress.some(state => state.processed === 3));
  const saved = await deserializeTerrainTile(await store.get('2000_2000'));
  assert.ok(Math.abs(saved.values[0] - 650.123) <= 0.005);
});

test('la instalación reintenta errores transitorios y termina correctamente', async () => {
  let calls = 0;
  const oneTileManifest = { ...manifest, tileCount: 1, tiles: [manifest.tiles[0]] };
  const installer = createIgnMdt02Installer({
    manifest: oneTileManifest,
    store: makeStore(),
    source: { fetchTile: async easting => {
      calls++;
      if (calls === 1) throw new Error('HTTP 503 temporal');
      return makeTile(easting);
    } },
    storageInfo: async () => ({ availableBytes: 100000 }),
    safetyMarginBytes: 0,
    maxRetries: 1,
    wait: async () => {},
  });
  const report = await installer.install();
  assert.equal(calls, 2);
  assert.equal(report.complete, true);
  assert.equal(report.downloaded, 1);
});

test('una tesela agotada queda pendiente y el informe permite reanudar', async () => {
  const store = makeStore();
  const oneTileManifest = { ...manifest, tileCount: 1, tiles: [manifest.tiles[0]] };
  const installer = createIgnMdt02Installer({
    manifest: oneTileManifest, store,
    source: { fetchTile: async () => { throw new Error('HTTP 500'); } },
    storageInfo: async () => ({ availableBytes: 100000 }),
    safetyMarginBytes: 0, maxRetries: 0,
  });
  await assert.rejects(installer.install(), error => {
    assert.ok(error instanceof AggregateError);
    assert.equal(error.report.failed, 1);
    assert.equal(error.report.complete, false);
    return true;
  });
  assert.deepEqual(await store.keys(), []);
});

test('respeta el máximo de descargas concurrentes', async () => {
  let active = 0, maximum = 0;
  const installer = createIgnMdt02Installer({
    manifest, store: makeStore(),
    source: { fetchTile: async easting => {
      active++;
      maximum = Math.max(maximum, active);
      await new Promise(resolve => setTimeout(resolve, 10));
      active--;
      return makeTile(easting);
    } },
    storageInfo: async () => ({ availableBytes: 100000 }),
    safetyMarginBytes: 0, maxConcurrent: 2,
  });
  const report = await installer.install();
  assert.equal(report.complete, true);
  assert.equal(maximum, 2);
});
