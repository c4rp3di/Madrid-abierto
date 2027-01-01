import { createIgnMdt02Source } from './ign-mdt02-source.js';
import { serializeTerrainTile } from './terrain-tile-codec.js';
import { requestTerrainStoragePersistence } from './terrain-tile-store.js';

function abortError() {
  return new DOMException('Instalación cancelada', 'AbortError');
}

function validateManifest(manifest) {
  if (!manifest || manifest.manifestVersion !== 1 ||
      !Array.isArray(manifest.tiles) ||
      !Number.isInteger(manifest.tileCount) ||
      manifest.tileCount !== manifest.tiles.length ||
      !Number.isFinite(manifest.terrain?.estimatedTotalBytes) ||
      manifest.terrain?.coverageId !== 'Elevacion25830_2' ||
      manifest.terrain?.horizontalCrs !== 'EPSG:25830') {
    throw new TypeError('Manifiesto de teselas MDT02 no válido');
  }
  for (const tile of manifest.tiles) {
    if (!tile || typeof tile.id !== 'string' ||
        tile.id !== tile.easting + '_' + tile.northing ||
        !Number.isInteger(tile.easting) || !Number.isInteger(tile.northing)) {
      throw new TypeError('Entrada de tesela inválida en el manifiesto');
    }
  }
}

function delay(ms, signal) {
  if (signal?.aborted) return Promise.reject(abortError());
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timeout);
      signal?.removeEventListener('abort', onAbort);
      reject(abortError());
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/** Instalador reanudable de teselas; no activa el terreno hasta completar el conjunto. */
export function createIgnMdt02Installer({
  manifest,
  store,
  source = createIgnMdt02Source(),
  storageInfo = () => requestTerrainStoragePersistence(),
  safetyMarginBytes = 20 * 1024 * 1024,
  maxConcurrent = 2,
  maxRetries = 3,
  retryBaseDelayMs = 500,
  wait = delay,
} = {}) {
  validateManifest(manifest);
  if (!store || typeof store.keys !== 'function' || typeof store.put !== 'function') {
    throw new TypeError('Se requiere un almacenamiento de teselas');
  }
  if (!source || typeof source.fetchTile !== 'function') throw new TypeError('Fuente MDT02 inválida');
  if (!Number.isInteger(maxConcurrent) || maxConcurrent < 1 ||
      !Number.isInteger(maxRetries) || maxRetries < 0 ||
      !Number.isFinite(safetyMarginBytes) || safetyMarginBytes < 0) {
    throw new RangeError('Parámetros de instalación inválidos');
  }

  async function preflight({ remainingTiles = manifest.tileCount } = {}) {
    if (!Number.isInteger(remainingTiles) || remainingTiles < 0 || remainingTiles > manifest.tileCount) {
      throw new RangeError('Número de teselas pendientes inválido');
    }
    const storage = await storageInfo();
    const estimatedRemainingBytes = Math.ceil(manifest.terrain.estimatedTotalBytes * remainingTiles / manifest.tileCount);
    const requiredBytes = remainingTiles === 0 ? 0 : estimatedRemainingBytes + safetyMarginBytes;
    const availableBytes = Number.isFinite(storage?.availableBytes) ? storage.availableBytes : null;
    if (availableBytes !== null && availableBytes < requiredBytes) {
      const error = new RangeError('Espacio insuficiente para instalar el terreno de Madrid');
      error.requiredBytes = requiredBytes;
      error.availableBytes = availableBytes;
      throw error;
    }
    return Object.freeze({
      requiredBytes,
      availableBytes,
      persisted: Boolean(storage?.persisted),
      storageKnown: availableBytes !== null,
      tileCount: remainingTiles,
    });
  }

  async function install({ signal, onProgress } = {}) {
    if (signal?.aborted) throw abortError();
    const existing = new Set(await store.keys());
    const pending = manifest.tiles.filter(tile => !existing.has(tile.id));
    const preflightResult = await preflight({ remainingTiles: pending.length });
    const progress = {
      total: manifest.tileCount,
      skipped: manifest.tileCount - pending.length,
      downloaded: 0,
      failed: 0,
      bytesStored: 0,
      active: 0,
      processed: manifest.tileCount - pending.length,
    };
    const failures = [];
    let cursor = 0;

    const emit = currentTile => {
      if (typeof onProgress === 'function') {
        onProgress(Object.freeze({ ...progress, currentTile: currentTile ?? null }));
      }
    };
    emit(null);

    async function worker() {
      while (true) {
        if (signal?.aborted) throw abortError();
        const index = cursor++;
        if (index >= pending.length) return;
        const tileInfo = pending[index];
        progress.active++;
        emit(tileInfo.id);
        let saved = false;
        let lastError = null;

        for (let attempt = 0; attempt <= maxRetries; attempt++) {
          if (signal?.aborted) throw abortError();
          try {
            const tile = await source.fetchTile(tileInfo.easting, tileInfo.northing, { signal });
            const bytes = await serializeTerrainTile(tile.grid, { compress: true });
            await store.put(tileInfo.id, bytes);
            progress.downloaded++;
            progress.bytesStored += bytes.byteLength;
            progress.processed++;
            saved = true;
            break;
          } catch (error) {
            if (error?.name === 'AbortError') throw error;
            lastError = error;
            if (attempt < maxRetries) await wait(retryBaseDelayMs * (2 ** attempt), signal);
          }
        }

        progress.active--;
        if (!saved) {
          progress.failed++;
          progress.processed++;
          failures.push({ tile: tileInfo.id, error: lastError });
        }
        emit(tileInfo.id);
      }
    }

    const workers = Array.from(
      { length: Math.min(maxConcurrent, pending.length) },
      () => worker(),
    );
    await Promise.all(workers);

    const report = Object.freeze({
      complete: failures.length === 0 && progress.downloaded + progress.skipped === progress.total,
      total: progress.total,
      skipped: progress.skipped,
      downloaded: progress.downloaded,
      failed: progress.failed,
      bytesStored: progress.bytesStored,
      preflight: preflightResult,
    });
    if (failures.length) {
      const error = new AggregateError(
        failures.map(item => new Error(item.tile + ': ' + (item.error?.message || item.error))),
        'No se pudieron instalar todas las teselas MDT02; la instalación es reanudable',
      );
      error.report = report;
      throw error;
    }
    return report;
  }

  return Object.freeze({ preflight, install });
}
