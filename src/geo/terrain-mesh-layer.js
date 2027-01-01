import { buildTerrainMeshGeometry, createCesiumTerrainPrimitive } from './terrain-mesh.js';
import { serializeTerrainTile, deserializeTerrainTile } from './terrain-tile-codec.js';
import { geographicToUtm30 } from './utm30.js';

function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/** Capa de terreno ECEF con streaming local por teselas UTM de 1 km. */
export function createTerrainMeshLayer({
  Cesium,
  viewer,
  source,
  store,
  geoidGrid,
  tileSizeMetres = 1000,
  radiusTiles = 1,
  maxConcurrent = 2,
  centerStride = 2,
  neighbourStride = 4,
  maxPrimitiveWaitMs = 30000,
  projector = geographicToUtm30,
  geographicFromUtm,
  geoidSampler,
} = {}) {
  if (!Cesium || !viewer?.scene?.primitives || !source?.fetchTile || !store?.get || !store?.put) {
    throw new TypeError('Dependencias incompletas para la capa de terreno');
  }
  if (!geoidGrid || !(geoidGrid.values instanceof Float64Array)) {
    throw new TypeError('Se requiere la rejilla EGM08-REDNAP local');
  }
  if (!Number.isInteger(tileSizeMetres) || tileSizeMetres <= 0 ||
      !Number.isInteger(radiusTiles) || radiusTiles < 0 ||
      !Number.isInteger(maxConcurrent) || maxConcurrent < 1 ||
      !Number.isInteger(centerStride) || centerStride < 1 ||
      !Number.isInteger(neighbourStride) || neighbourStride < 1) {
    throw new RangeError('Configuración de capa de terreno inválida');
  }

  const active = new Map();
  const pending = new Map();
  let disposed = false;
  let updateQueue = Promise.resolve();

  async function waitUntilReady(primitive) {
    const started = Date.now();
    while (!primitive.ready && Date.now() - started < maxPrimitiveWaitMs) {
      if (disposed) throw new DOMException('Capa de terreno cerrada', 'AbortError');
      try { viewer.scene.render(); } catch {}
      await wait(16);
    }
    if (!primitive.ready) throw new Error('Cesium no pudo preparar la malla de terreno');
  }

  async function loadTile(tileEasting, tileNorthing, stride) {
    if (disposed) throw new Error('La capa de terreno está cerrada');
    const id = tileEasting + '_' + tileNorthing;
    const existing = active.get(id);
    if (existing?.stride === stride) return { id, status: 'reused' };
    if (pending.has(id)) return pending.get(id);

    const promise = (async () => {
      let grid = null;
      const stored = await store.get(id);
      if (stored) {
        grid = await deserializeTerrainTile(stored);
      } else {
        const tile = await source.fetchTile(tileEasting, tileNorthing);
        grid = tile.grid;
        await store.put(id, await serializeTerrainTile(grid, { compress: true }));
      }

      if (disposed) throw new Error('La capa de terreno está cerrada');
      const mesh = buildTerrainMeshGeometry({
        grid,
        geoidGrid,
        tileEasting,
        tileNorthing,
        stride,
        cartesianFromDegrees: (longitude, latitude, height) =>
          Cesium.Cartesian3.fromDegrees(longitude, latitude, height),
        ...(geographicFromUtm ? { geographicFromUtm } : {}),
        ...(geoidSampler ? { geoidSampler } : {}),
      });
      const primitive = createCesiumTerrainPrimitive(Cesium, mesh);
      viewer.scene.primitives.add(primitive);
      try {
        await waitUntilReady(primitive);
      } catch (error) {
        try { viewer.scene.primitives.remove(primitive); } catch {}
        throw error;
      }

      if (disposed) {
        try { viewer.scene.primitives.remove(primitive); } catch {}
        throw new Error('La capa de terreno está cerrada');
      }
      const previous = active.get(id);
      if (previous) viewer.scene.primitives.remove(previous.primitive);
      active.set(id, { primitive, stride, mesh });
      return { id, status: stored ? 'loaded-local' : 'downloaded', vertices: mesh.vertexCount };
    })().finally(() => pending.delete(id));

    pending.set(id, promise);
    return promise;
  }

  async function updateAroundProjectedNow(easting, northing) {
    if (disposed) throw new Error('La capa de terreno está cerrada');
    if (!Number.isFinite(easting) || !Number.isFinite(northing)) {
      throw new TypeError('Coordenadas proyectadas no finitas');
    }
    const centerE = Math.floor(easting / tileSizeMetres) * tileSizeMetres;
    const centerN = Math.floor(northing / tileSizeMetres) * tileSizeMetres;
    const desired = [];
    for (let dy = -radiusTiles; dy <= radiusTiles; dy++) {
      for (let dx = -radiusTiles; dx <= radiusTiles; dx++) {
        const tileE = centerE + dx * tileSizeMetres;
        const tileN = centerN + dy * tileSizeMetres;
        if (tileE < 0 || tileN < 0) continue;
        desired.push({
          easting: tileE,
          northing: tileN,
          stride: dx === 0 && dy === 0 ? centerStride : neighbourStride,
        });
      }
    }

    const results = [];
    const failures = [];
    let cursor = 0;
    async function worker() {
      while (true) {
        const index = cursor++;
        if (index >= desired.length) return;
        const tile = desired[index];
        try {
          results.push(await loadTile(tile.easting, tile.northing, tile.stride));
        } catch (error) {
          failures.push({ id: tile.easting + '_' + tile.northing, error: error.message });
        }
      }
    }
    await Promise.all(Array.from(
      { length: Math.min(maxConcurrent, desired.length) },
      () => worker(),
    ));

    const wanted = new Set(desired.map(tile => tile.easting + '_' + tile.northing));
    const removed = [];
    for (const [id, entry] of active) {
      if (!wanted.has(id)) {
        viewer.scene.primitives.remove(entry.primitive);
        active.delete(id);
        removed.push(id);
      }
    }
    return Object.freeze({
      center: { easting: centerE, northing: centerN },
      loaded: results.filter(item => item.status !== 'reused').length,
      reused: results.filter(item => item.status === 'reused').length,
      failed: failures.length,
      failures,
      removed,
      activeTileIds: [...active.keys()].sort(),
    });
  }

  function updateAroundProjected(easting, northing) {
    const run = () => updateAroundProjectedNow(easting, northing);
    const result = updateQueue.then(run, run);
    updateQueue = result.catch(() => {});
    return result;
  }

  async function updateAroundGeographic(longitudeDegrees, latitudeDegrees) {
    const projected = projector(longitudeDegrees, latitudeDegrees);
    return updateAroundProjected(projected.easting, projected.northing);
  }

  function dispose() {
    disposed = true;
    for (const entry of active.values()) {
      try { viewer.scene.primitives.remove(entry.primitive); } catch {}
    }
    active.clear();
  }

  return Object.freeze({
    updateAroundProjected,
    updateAroundGeographic,
    dispose,
    get activeTileIds() { return [...active.keys()].sort(); },
    get activeTileCount() { return active.size; },
  });
}
