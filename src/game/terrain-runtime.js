import { parseEsriAsciiGrid } from '../geo/egm08-rednap.js';
import { toCesiumEllipsoidalHeight } from '../geo/height-datum.js';
import { createIgnMdt02Source } from '../geo/ign-mdt02-source.js';
import { createIgnMdt02Installer } from '../geo/ign-mdt02-installer.js';
import { createTerrainMeshLayer } from '../geo/terrain-mesh-layer.js';
import { createTerrainTileStore } from '../geo/terrain-tile-store.js';

async function readJson(fetchImpl, url, label) {
  const response = await fetchImpl(url);
  if (!response?.ok) throw new Error('No se pudo cargar ' + label);
  return response.json();
}

async function readText(fetchImpl, url, label) {
  const response = await fetchImpl(url);
  if (!response?.ok) throw new Error('No se pudo cargar ' + label);
  return response.text();
}

/** Inicializa el terreno local, su fuente WCS, el cache persistente y el instalador offline. */
export async function createTerrainRuntime({
  Cesium,
  viewer,
  fetchImpl = globalThis.fetch,
  geoidUrl = './data/geodesia/EGM08_REDNAP.asc',
  manifestUrl = './data/terrain/ign-mdt02-madrid-tiles.json',
  testMode = false,
  tileRadius = testMode ? 0 : 1,
  maxConcurrent = 2,
  maxCachedTiles = 4,
  storeFactory = createTerrainTileStore,
  sourceFactory = createIgnMdt02Source,
  layerFactory = createTerrainMeshLayer,
  installerFactory = createIgnMdt02Installer,
} = {}) {
  if (!Cesium || !viewer || typeof fetchImpl !== 'function') {
    throw new TypeError('Cesium, viewer y fetch son necesarios para inicializar el terreno');
  }

  const [geoidText, manifest, store] = await Promise.all([
    readText(fetchImpl, geoidUrl, 'rejilla EGM08-REDNAP'),
    readJson(fetchImpl, manifestUrl, 'manifiesto MDT02 de Madrid'),
    storeFactory(),
  ]);
  const geoidGrid = parseEsriAsciiGrid(geoidText);
  if (geoidGrid.ncols !== 841 || geoidGrid.nrows !== 541) {
    throw new RangeError('Dimensiones inesperadas en rejilla EGM08-REDNAP');
  }
  if (!manifest || manifest.city !== 'Madrid' || !Array.isArray(manifest.tiles) ||
      manifest.tileCount !== manifest.tiles.length) {
    throw new TypeError('Manifiesto de terreno de Madrid inválido');
  }

  const source = sourceFactory({ fetchImpl, maxCachedTiles });
  const layer = layerFactory({
    Cesium, viewer, source, store, geoidGrid,
    radiusTiles: tileRadius,
    maxConcurrent,
    centerStride: 2,
    neighbourStride: 4,
  });
  const installer = installerFactory({
    manifest, store, source, maxConcurrent,
  });
  let disposed = false;
  let installPromise = null;

  async function sampleHeight(longitudeDegrees, latitudeDegrees) {
    if (disposed) throw new Error('Runtime de terreno cerrado');
    const sample = await source.sampleGeographic(longitudeDegrees, latitudeDegrees);
    if (!sample) return null;
    const converted = toCesiumEllipsoidalHeight({
      height: sample.orthometricHeight,
      verticalDatum: sample.verticalDatum,
      longitudeDegrees,
      latitudeDegrees,
      geoidGrid,
    });
    return Object.freeze({
      ...sample,
      geoidUndulation: converted.geoidUndulation,
      ellipsoidalHeight: converted.ellipsoidalHeight,
    });
  }

  function updateAround(longitudeDegrees, latitudeDegrees) {
    if (disposed) return Promise.reject(new Error('Runtime de terreno cerrado'));
    return layer.updateAroundGeographic(longitudeDegrees, latitudeDegrees);
  }

  function startBackgroundInstall({ onProgress } = {}) {
    if (disposed) return Promise.reject(new Error('Runtime de terreno cerrado'));
    if (testMode) return Promise.resolve(Object.freeze({ skipped: true, reason: 'test-mode' }));
    if (!installPromise) {
      installPromise = installer.install({ onProgress });
    }
    return installPromise;
  }

  function getState() {
    return Object.freeze({
      ready: !disposed,
      activeTileCount: layer.activeTileCount,
      activeTileIds: layer.activeTileIds,
      manifestTileCount: manifest.tileCount,
      estimatedTerrainBytes: manifest.terrain?.estimatedTotalBytes ?? null,
      verticalDatum: 'ORTHOMETRIC_EGM08_REDNAP',
      verticalDatumStatus: manifest.terrain?.verticalDatumEvidence ?? 'INFERRED_FROM_NATIONAL_REFERENCE',
    });
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    layer.dispose();
    store.close?.();
  }

  return Object.freeze({
    sampleHeight,
    updateAround,
    startBackgroundInstall,
    getState,
    dispose,
  });
}
