import { geographicToUtm30 } from '../geo/utm30.js';

const PACK_MAGIC = 'MDROOF1\0';
const HEADER_BYTES = 12;
const DEFAULT_TILE_SIZE = 1000;
const DEFAULT_CLEARANCE_METERS = 0.34;

function assertFinite(value, label) {
  if (!Number.isFinite(value)) throw new TypeError(label + ' debe ser finito');
  return value;
}

function decodeRing(encoded) {
  if (!Array.isArray(encoded) || encoded.length < 8 || encoded.length % 2 !== 0) {
    throw new TypeError('Anillo de cubierta inválido');
  }
  const points = new Float64Array(encoded.length);
  let x = 0, y = 0;
  for (let i = 0; i < encoded.length; i += 2) {
    if (!Number.isSafeInteger(encoded[i]) || !Number.isSafeInteger(encoded[i + 1])) {
      throw new TypeError('Coordenada delta no entera');
    }
    if (i === 0) { x = encoded[i]; y = encoded[i + 1]; }
    else { x += encoded[i]; y += encoded[i + 1]; }
    points[i] = x;
    points[i + 1] = y;
  }
  return points;
}

function decodeTile(payload, expectedKey, tileSizeMetres) {
  if (!payload || payload.version !== 1 || payload.crs !== 'EPSG:25830' ||
      payload.tileSizeMetres !== tileSizeMetres || payload.tile !== expectedKey ||
      !Array.isArray(payload.patches)) {
    throw new TypeError('Tesela de cubiertas incompatible: ' + expectedKey);
  }
  return payload.patches.map(patch => {
    if (!Array.isArray(patch) || patch.length !== 7 ||
        !Number.isSafeInteger(patch[0]) || !Number.isSafeInteger(patch[1]) ||
        !Number.isSafeInteger(patch[2]) || !Number.isSafeInteger(patch[3]) ||
        !Number.isSafeInteger(patch[4]) || !Array.isArray(patch[5]) || patch[5].length !== 4 ||
        !patch[5].every(Number.isSafeInteger) || patch[5][0] > patch[5][2] || patch[5][1] > patch[5][3] ||
        !Array.isArray(patch[6]) || patch[6].length === 0) {
      throw new TypeError('Parche de cubierta inválido');
    }
    return Object.freeze({
      buildingId: patch[0],
      sourceBuildingId: patch[1],
      topSourceElevationMeters: patch[2] / 100,
      sourceHeightMeters: patch[3] / 100,
      sourceBaseMeters: patch[4] / 100,
      bounds: patch[5],
      rings: patch[6].map(decodeRing),
    });
  });
}

async function parseTileBytes(bytes, key, tileSizeMetres) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 2 || bytes[0] !== 0x1f || bytes[1] !== 0x8b) {
    throw new TypeError('Bloque gzip de cubiertas inválido: ' + key);
  }
  if (typeof DecompressionStream !== 'function') throw new Error('El navegador no admite descompresión gzip');
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  const raw = new Uint8Array(await new Response(stream).arrayBuffer());
  return decodeTile(JSON.parse(new TextDecoder().decode(raw)), key, tileSizeMetres);
}

function ringRelation(x, y, ring) {
  let inside = false;
  let minDistanceSquared = Infinity;
  const count = ring.length / 2;
  for (let i = 0, j = count - 1; i < count; j = i++) {
    const xi = ring[i * 2], yi = ring[i * 2 + 1];
    const xj = ring[j * 2], yj = ring[j * 2 + 1];
    if ((yi > y) !== (yj > y)) {
      const crossX = xi + (y - yi) * (xj - xi) / (yj - yi);
      if (x < crossX) inside = !inside;
    }
    const dx = xj - xi, dy = yj - yi;
    const lengthSquared = dx * dx + dy * dy;
    const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((x - xi) * dx + (y - yi) * dy) / lengthSquared));
    const px = xi + t * dx, py = yi + t * dy;
    const ex = x - px, ey = y - py;
    minDistanceSquared = Math.min(minDistanceSquared, ex * ex + ey * ey);
  }
  return { inside, minDistanceSquared };
}

function patchRelation(patch, x, y, clearanceCm) {
  const [minX, minY, maxX, maxY] = patch.bounds;
  if (x < minX || x > maxX || y < minY || y > maxY) return { inside: false, edge: false };
  let inside = false;
  let minDistanceSquared = Infinity;
  for (const ring of patch.rings) {
    const relation = ringRelation(x, y, ring);
    if (relation.inside) inside = !inside;
    minDistanceSquared = Math.min(minDistanceSquared, relation.minDistanceSquared);
  }
  return { inside, edge: inside && minDistanceSquared < clearanceCm * clearanceCm };
}

/**
 * Read-only roof surface sampler. It never enables climbing or movement itself.
 * A patch is traversable only when it is inside a spatially reassigned municipal
 * roof polygon and a local IGN MDT02 orthometric sample is supplied.
 */
export function createBuildingRoofsRuntime({
  fetchImpl = globalThis.fetch,
  packUrl = './data/buildings/roof-surfaces-v1.pack',
  maxCachedTiles = 6,
  tileSizeMetres = DEFAULT_TILE_SIZE,
  projection = geographicToUtm30,
} = {}) {
  if (typeof fetchImpl !== 'function') throw new TypeError('fetchImpl debe ser una función');
  if (typeof packUrl !== 'string' || !packUrl) throw new TypeError('packUrl debe ser una ruta');
  if (!Number.isInteger(maxCachedTiles) || maxCachedTiles < 1) throw new RangeError('maxCachedTiles debe ser >= 1');
  if (!Number.isFinite(tileSizeMetres) || tileSizeMetres <= 0) throw new RangeError('tileSizeMetres debe ser positivo');

  let manifestPromise = null;
  let manifest = null;
  let packBytes = null;
  let dataStart = 0;
  let disposed = false;
  const cache = new Map();
  const tileIndex = new Map();

  async function loadManifest() {
    if (disposed) throw new Error('Runtime de cubiertas cerrado');
    if (!manifestPromise) {
      manifestPromise = (async () => {
        const response = await fetchImpl(packUrl);
        if (!response?.ok) throw new Error('No se pudo cargar el paquete de cubiertas');
        const bytes = new Uint8Array(await response.arrayBuffer());
        if (bytes.length < HEADER_BYTES || new TextDecoder().decode(bytes.subarray(0, 8)) !== PACK_MAGIC) {
          throw new TypeError('Cabecera del paquete de cubiertas inválida');
        }
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        const manifestLength = view.getUint32(8, true);
        dataStart = HEADER_BYTES + manifestLength;
        if (!manifestLength || dataStart > bytes.length) throw new TypeError('Longitud de manifiesto inválida');
        const value = JSON.parse(new TextDecoder().decode(bytes.subarray(HEADER_BYTES, dataStart)));
        if (value?.version !== 1 || value.packFormat !== 'MDROOF1' || value.crs !== 'EPSG:25830' ||
            value.tileSizeMetres !== tileSizeMetres || !Array.isArray(value.tiles)) {
          throw new TypeError('Manifiesto de cubiertas incompatible');
        }
        const dataLength = bytes.length - dataStart;
        for (const tile of value.tiles) {
          if (!tile || typeof tile.tile !== 'string' || !/^-?\d+_-?\d+$/.test(tile.tile) ||
              !Number.isInteger(tile.patchCount) || tile.patchCount < 0 ||
              !Number.isSafeInteger(tile.offset) || tile.offset < 0 ||
              !Number.isSafeInteger(tile.length) || tile.length < 0 || tile.offset + tile.length > dataLength ||
              (tile.patchCount > 0 && tile.length === 0) || tileIndex.has(tile.tile)) {
            throw new TypeError('Índice de teselas de cubierta inválido');
          }
          tileIndex.set(tile.tile, tile);
        }
        packBytes = bytes;
        manifest = value;
        return value;
      })().catch(error => {
        manifestPromise = null; manifest = null; packBytes = null; dataStart = 0; tileIndex.clear();
        throw error;
      });
    }
    return manifestPromise;
  }

  function touch(key, entry) {
    cache.delete(key); cache.set(key, entry);
    while (cache.size > maxCachedTiles) {
      const oldest = cache.keys().next().value;
      const candidate = cache.get(oldest);
      if (candidate?.loading) break;
      cache.delete(oldest);
    }
  }

  async function loadTile(key) {
    if (disposed) throw new Error('Runtime de cubiertas cerrado');
    await loadManifest();
    const existing = cache.get(key);
    if (existing) { touch(key, existing); return existing.promise; }
    const metadata = tileIndex.get(key);
    if (!metadata || metadata.patchCount === 0) {
      const empty = { loading: false, promise: Promise.resolve([]), data: [] };
      touch(key, empty); return [];
    }
    const entry = { loading: true, data: null, promise: null };
    cache.set(key, entry);
    entry.promise = (async () => {
      const start = dataStart + metadata.offset;
      const bytes = packBytes.subarray(start, start + metadata.length);
      const data = await parseTileBytes(bytes, key, tileSizeMetres);
      if (disposed) return [];
      if (data.length !== metadata.patchCount) throw new TypeError('Número de parches no coincide: ' + key);
      entry.data = data; entry.loading = false; touch(key, entry); return data;
    })().catch(error => { cache.delete(key); throw error; });
    return entry.promise;
  }

  function tileKey(easting, northing) {
    return Math.floor(easting / tileSizeMetres) + '_' + Math.floor(northing / tileSizeMetres);
  }

  async function preloadAt(longitudeDegrees, latitudeDegrees) {
    assertFinite(longitudeDegrees, 'Longitud'); assertFinite(latitudeDegrees, 'Latitud');
    const { easting, northing } = projection(longitudeDegrees, latitudeDegrees);
    const key = tileKey(easting, northing);
    const patches = await loadTile(key);
    return Object.freeze({ tileKey: key, loaded: true, patchCount: patches.length });
  }

  function sampleAt(longitudeDegrees, latitudeDegrees, {
    terrainOrthometricHeight = null,
    clearanceMeters = DEFAULT_CLEARANCE_METERS,
    currentHeightAboveTerrain = null,
    maxStepMeters = 0.6,
  } = {}) {
    if (disposed) return Object.freeze({ status: 'disposed' });
    assertFinite(longitudeDegrees, 'Longitud'); assertFinite(latitudeDegrees, 'Latitud');
    if ((terrainOrthometricHeight !== null && !Number.isFinite(terrainOrthometricHeight)) ||
        (currentHeightAboveTerrain !== null && !Number.isFinite(currentHeightAboveTerrain)) ||
        !Number.isFinite(clearanceMeters) || clearanceMeters < 0 ||
        !Number.isFinite(maxStepMeters) || maxStepMeters < 0) {
      throw new RangeError('Muestra vertical o margen inválido');
    }
    const { easting, northing } = projection(longitudeDegrees, latitudeDegrees);
    const key = tileKey(easting, northing);
    const entry = cache.get(key);
    if (!entry || entry.loading || !entry.data) return Object.freeze({ status: 'not-loaded', tileKey: key });
    touch(key, entry);
    const x = Math.round(easting * 100), y = Math.round(northing * 100);
    const clearanceCm = Math.round(clearanceMeters * 100);
    const candidates = [];
    let edgeCandidate = null;
    for (const patch of entry.data) {
      const relation = patchRelation(patch, x, y, clearanceCm);
      if (!relation.inside) continue;
      if (relation.edge) { edgeCandidate ??= patch; continue; }
      candidates.push(patch);
    }
    if (!candidates.length && edgeCandidate) {
      return Object.freeze({ status: 'edge-too-close', tileKey: key, buildingId: edgeCandidate.buildingId });
    }
    if (!candidates.length) return Object.freeze({ status: 'no-roof-patch', tileKey: key });
    if (!Number.isFinite(terrainOrthometricHeight)) {
      const highest = candidates.reduce((best, patch) =>
        !best || patch.topSourceElevationMeters > best.topSourceElevationMeters ? patch : best, null);
      return Object.freeze({ status: 'needs-ground-height', tileKey: key, buildingId: highest.buildingId,
        topSourceElevationMeters: highest.topSourceElevationMeters, heightSource: 'Z_CAMB_ALT_MINUS_MDT02_INFERRED' });
    }

    const surfaces = candidates.map(patch => ({
      patch,
      heightAboveTerrain: patch.topSourceElevationMeters - terrainOrthometricHeight,
    })).filter(item => item.heightAboveTerrain > 0);
    if (!surfaces.length) {
      const highest = candidates.reduce((best, patch) =>
        !best || patch.topSourceElevationMeters > best.topSourceElevationMeters ? patch : best, null);
      return Object.freeze({ status: 'vertical-mismatch', tileKey: key, buildingId: highest.buildingId,
        topSourceElevationMeters: highest.topSourceElevationMeters, terrainOrthometricHeight,
        heightSource: 'Z_CAMB_ALT_MINUS_MDT02_INFERRED' });
    }

    let selected;
    if (currentHeightAboveTerrain !== null) {
      surfaces.sort((a, b) =>
        Math.abs(a.heightAboveTerrain - currentHeightAboveTerrain) -
        Math.abs(b.heightAboveTerrain - currentHeightAboveTerrain));
      selected = surfaces[0];
      const stepMeters = Math.abs(selected.heightAboveTerrain - currentHeightAboveTerrain);
      if (stepMeters > maxStepMeters) {
        return Object.freeze({
          status: 'vertical-step-too-high',
          tileKey: key,
          buildingId: selected.patch.buildingId,
          candidateHeightAboveTerrain: selected.heightAboveTerrain,
          currentHeightAboveTerrain,
          stepMeters,
          maxStepMeters,
        });
      }
    } else {
      selected = surfaces.reduce((best, item) =>
        !best || item.heightAboveTerrain > best.heightAboveTerrain ? item : best, null);
    }

    const patch = selected.patch;
    return Object.freeze({ status: 'surface', tileKey: key, buildingId: patch.buildingId,
      sourceBuildingId: patch.sourceBuildingId, topSourceElevationMeters: patch.topSourceElevationMeters,
      terrainOrthometricHeight, heightAboveTerrain: selected.heightAboveTerrain,
      sourceHeightMeters: patch.sourceHeightMeters, sourceBaseMeters: patch.sourceBaseMeters,
      heightSource: 'Z_CAMB_ALT_MINUS_MDT02_INFERRED' });
  }

  function getState() {
    return Object.freeze({ ready: Boolean(manifest), disposed, tileCount: manifest?.tiles?.length ?? 0,
      loadedTileCount: [...cache.values()].filter(entry => !entry.loading && entry.data).length,
      cachedTileKeys: [...cache.keys()], packBytes: packBytes?.length ?? 0,
      counts: manifest?.counts ?? null, verticalReference: manifest?.verticalReference ?? null });
  }

  function dispose() { disposed = true; cache.clear(); tileIndex.clear(); packBytes = null; }
  return Object.freeze({ loadManifest, preloadAt, sampleAt, getState, dispose });
}

export const BUILDING_ROOF_DEFAULTS = Object.freeze({ tileSizeMetres: DEFAULT_TILE_SIZE, clearanceMeters: DEFAULT_CLEARANCE_METERS });
