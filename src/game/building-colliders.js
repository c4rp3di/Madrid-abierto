import { geographicToUtm30 } from '../geo/utm30.js';

const DEFAULT_TILE_SIZE = 1000;
const DEFAULT_AVATAR_HEIGHT = 1.65;
const DEFAULT_COLLISION_RADIUS = 0.34;
const DEFAULT_FALLBACK_MARGIN_METERS = 4.0;

function assertFinite(value, label) {
  if (!Number.isFinite(value)) throw new TypeError(label + ' debe ser finito');
  return value;
}

function decodeRing(encoded) {
  if (!Array.isArray(encoded) || encoded.length < 8 || encoded.length % 2 !== 0) {
    throw new TypeError('Anillo de colisión inválido');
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

function decodeTile(payload, expectedKey) {
  if (!payload || payload.version !== 2 || payload.crs !== 'EPSG:25830' ||
      payload.tile !== expectedKey || !Array.isArray(payload.features)) {
    throw new TypeError('Tesela de colisión incompatible: ' + expectedKey);
  }
  return payload.features.map((feature) => {
    if (!Array.isArray(feature) || feature.length !== 5 ||
        !Number.isSafeInteger(feature[0]) || !Number.isSafeInteger(feature[1]) ||
        !Number.isSafeInteger(feature[2]) || !Array.isArray(feature[3]) ||
        feature[3].length !== 4 || !feature[3].every(Number.isSafeInteger) ||
        !Array.isArray(feature[4]) || feature[4].length === 0) {
      throw new TypeError('Registro de colisión inválido');
    }
    const rings = feature[3].map(decodeRing);
    return Object.freeze({
      id3d: feature[0],
      heightMeters: feature[1] / 100,
      bounds: feature[2],
      rings,
    });
  });
}

async function parseTileResponse(response, key) {
  if (!response?.ok) throw new Error('No se pudo cargar la tesela de colisión ' + key);
  const bytes = new Uint8Array(await response.arrayBuffer());
  let raw = bytes;
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    if (typeof DecompressionStream !== 'function') {
      throw new Error('El navegador no admite descompresión gzip para colisiones');
    }
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    raw = new Uint8Array(await new Response(stream).arrayBuffer());
  }
  const payload = JSON.parse(new TextDecoder().decode(raw));
  return decodeTile(payload, key);
}

function ringContainsOrNear(x, y, ring, radiusSquared) {
  let inside = false;
  let nearBoundary = false;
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
    const distanceX = x - px, distanceY = y - py;
    if (distanceX * distanceX + distanceY * distanceY <= radiusSquared) nearBoundary = true;
  }
  return { inside, nearBoundary };
}

function featureContainsPoint(feature, x, y, radiusCm) {
  const [minX, minY, maxX, maxY] = feature.bounds;
  if (x < minX - radiusCm || x > maxX + radiusCm ||
      y < minY - radiusCm || y > maxY + radiusCm) return false;
  let inside = false;
  const radiusSquared = radiusCm * radiusCm;
  for (const ring of feature.rings) {
    const hit = ringContainsOrNear(x, y, ring, radiusSquared);
    if (hit.nearBoundary) return true;
    if (hit.inside) inside = !inside;
  }
  return inside;
}

/**
 * Local CPU footprint collision. Heights are relative ALTURA values; the
 * player remains grounded by the terrain runtime, so no absolute building
 * vertical datum is assumed here.
 */
export function createBuildingCollidersRuntime({
  fetchImpl = globalThis.fetch,
  baseUrl = './data/buildings/colliders-v1/',
  manifestUrl = null,
  maxCachedTiles = 6,
  tileSizeMetres = DEFAULT_TILE_SIZE,
  projection = geographicToUtm30,
} = {}) {
  if (typeof fetchImpl !== 'function') throw new TypeError('fetchImpl debe ser una función');
  if (!Number.isInteger(maxCachedTiles) || maxCachedTiles < 1) throw new RangeError('maxCachedTiles debe ser >= 1');
  if (!Number.isFinite(tileSizeMetres) || tileSizeMetres <= 0) throw new RangeError('tileSizeMetres debe ser positivo');

  const root = baseUrl.endsWith('/') ? baseUrl : baseUrl + '/';
  const manifestPath = manifestUrl || root + 'manifest.json';
  let manifestPromise = null;
  let manifest = null;
  let disposed = false;
  const cache = new Map();
  const tileIndex = new Map();

  async function loadManifest() {
    if (disposed) throw new Error('Runtime de colisiones cerrado');
    if (!manifestPromise) {
      manifestPromise = (async () => {
        const response = await fetchImpl(manifestPath);
        if (!response?.ok) throw new Error('No se pudo cargar el manifiesto de colisiones');
        const value = await response.json();
        if (value?.version !== 2 || value.crs !== 'EPSG:25830' ||
            value.tileSizeMetres !== tileSizeMetres || !Number.isFinite(value.fallbackMarginMeters) ||
            value.fallbackMarginMeters < 0 || !Array.isArray(value.tiles)) {
          throw new TypeError('Manifiesto de colisiones incompatible');
        }
        for (const tile of value.tiles) {
          if (!tile || typeof tile.tile !== 'string' || !Number.isInteger(tile.featureCount) ||
              tile.featureCount < 0) throw new TypeError('Índice de teselas inválido');
          tileIndex.set(tile.tile, tile.featureCount);
        }
        manifest = value;
        return value;
      })().catch(error => {
        manifestPromise = null;
        throw error;
      });
    }
    return manifestPromise;
  }

  function touch(key, entry) {
    cache.delete(key);
    cache.set(key, entry);
    while (cache.size > maxCachedTiles) {
      const oldest = cache.keys().next().value;
      const candidate = cache.get(oldest);
      if (candidate?.loading) break;
      cache.delete(oldest);
    }
  }

  async function loadTile(key) {
    if (disposed) throw new Error('Runtime de colisiones cerrado');
    await loadManifest();
    const existing = cache.get(key);
    if (existing) {
      touch(key, existing);
      return existing.promise;
    }
    if (!tileIndex.has(key) || tileIndex.get(key) === 0) {
      const empty = { loading: false, promise: Promise.resolve([]), data: [] };
      touch(key, empty);
      return [];
    }
    const entry = { loading: true, data: null, promise: null };
    cache.set(key, entry);
    entry.promise = (async () => {
      const response = await fetchImpl(root + key + '.json.gz');
      const data = await parseTileResponse(response, key);
      if (disposed) return [];
      entry.data = data;
      entry.loading = false;
      touch(key, entry);
      return data;
    })().catch(error => {
      cache.delete(key);
      throw error;
    });
    return entry.promise;
  }

  function tileKey(easting, northing) {
    return Math.floor(easting / tileSizeMetres) + '_' + Math.floor(northing / tileSizeMetres);
  }

  async function preloadAt(longitudeDegrees, latitudeDegrees) {
    assertFinite(longitudeDegrees, 'Longitud');
    assertFinite(latitudeDegrees, 'Latitud');
    const { easting, northing } = projection(longitudeDegrees, latitudeDegrees);
    const key = tileKey(easting, northing);
    await loadTile(key);
    return Object.freeze({ tileKey: key, loaded: true, featureCount: cache.get(key)?.data?.length ?? 0 });
  }

  function testPoint(longitudeDegrees, latitudeDegrees, {
    avatarHeightMeters = DEFAULT_AVATAR_HEIGHT,
    collisionRadiusMeters = DEFAULT_COLLISION_RADIUS,
    terrainOrthometricHeight = null,
    fallbackMarginMeters = null,
  } = {}) {
    if (disposed) return Object.freeze({ status: 'disposed' });
    assertFinite(longitudeDegrees, 'Longitud');
    assertFinite(latitudeDegrees, 'Latitud');
    const fallbackMargin = fallbackMarginMeters ?? manifest?.fallbackMarginMeters ?? DEFAULT_FALLBACK_MARGIN_METERS;
    if (!Number.isFinite(avatarHeightMeters) || avatarHeightMeters < 0 ||
        !Number.isFinite(collisionRadiusMeters) || collisionRadiusMeters < 0 ||
        !Number.isFinite(fallbackMargin) || fallbackMargin < 0 ||
        (terrainOrthometricHeight !== null && !Number.isFinite(terrainOrthometricHeight))) {
      throw new RangeError('Dimensiones del avatar o altura del terreno inválidas');
    }
    const { easting, northing } = projection(longitudeDegrees, latitudeDegrees);
    const key = tileKey(easting, northing);
    const entry = cache.get(key);
    if (!entry || entry.loading || !entry.data) {
      return Object.freeze({ status: 'not-loaded', tileKey: key });
    }
    touch(key, entry);
    const x = Math.round(easting * 100), y = Math.round(northing * 100);
    const radiusCm = Math.round(collisionRadiusMeters * 100);
    for (const feature of entry.data) {
      if (!featureContainsPoint(feature, x, y, radiusCm)) continue;
      let effectiveHeightMeters = feature.heightMeters;
      let heightSource = 'ALTURA_RELATIVE';
      if (Number.isFinite(terrainOrthometricHeight)) {
        const inferredLowerBound = feature.topZMeters - terrainOrthometricHeight - fallbackMargin;
        if (inferredLowerBound > effectiveHeightMeters) {
          effectiveHeightMeters = inferredLowerBound;
          heightSource = 'TOPZ_TERRAIN_INFERRED';
        }
      } else if (effectiveHeightMeters <= 0) {
        return Object.freeze({
          status: 'needs-ground-height',
          tileKey: key,
          buildingId: feature.id3d,
        });
      }
      if (effectiveHeightMeters > avatarHeightMeters) {
        return Object.freeze({
          status: 'blocked',
          tileKey: key,
          buildingId: feature.id3d,
          buildingHeightMeters: effectiveHeightMeters,
          heightSource,
        });
      }
    }
    return Object.freeze({ status: 'clear', tileKey: key });
  }

  function getState() {
    return Object.freeze({
      ready: Boolean(manifest),
      disposed,
      tileCount: manifest?.tiles?.length ?? 0,
      loadedTileCount: [...cache.values()].filter(entry => !entry.loading && entry.data).length,
      cachedTileKeys: [...cache.keys()],
      matchedBuildingIds: manifest?.counts?.matchedBuildingIds ?? null,
      missingHeightFootprints: manifest?.counts?.missingHeightFootprints ?? null,
      fallbackHeightFootprints: manifest?.counts?.fallbackHeightFootprints ?? null,
      fallbackMarginMeters: manifest?.fallbackMarginMeters ?? null,
    });
  }

  function dispose() {
    disposed = true;
    cache.clear();
    tileIndex.clear();
  }

  return Object.freeze({ loadManifest, preloadAt, testPoint, getState, dispose });
}

export const BUILDING_COLLIDER_DEFAULTS = Object.freeze({
  tileSizeMetres: DEFAULT_TILE_SIZE,
  avatarHeightMeters: DEFAULT_AVATAR_HEIGHT,
  collisionRadiusMeters: DEFAULT_COLLISION_RADIUS,
  fallbackMarginMeters: DEFAULT_FALLBACK_MARGIN_METERS,
});
