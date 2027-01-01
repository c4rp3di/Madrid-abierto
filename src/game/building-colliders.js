import { geographicToUtm30 } from '../geo/utm30.js';

const PACK_MAGIC = 'MDCOLV2\\0';
const PACK_HEADER_BYTES = 12;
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

function decodeTile(payload, expectedKey, tileSizeMetres) {
  if (!payload || payload.version !== 2 || payload.crs !== 'EPSG:25830' ||
      payload.tileSizeMetres !== tileSizeMetres || payload.tile !== expectedKey ||
      !Array.isArray(payload.features)) {
    throw new TypeError('Tesela de colisión incompatible: ' + expectedKey);
  }
  return payload.features.map(feature => {
    if (!Array.isArray(feature) || feature.length !== 5 ||
        !Number.isSafeInteger(feature[0]) || !Number.isSafeInteger(feature[1]) || feature[1] < 0 ||
        !Number.isSafeInteger(feature[2]) || !Array.isArray(feature[3]) ||
        feature[3].length !== 4 || !feature[3].every(Number.isSafeInteger) ||
        feature[3][0] > feature[3][2] || feature[3][1] > feature[3][3] ||
        !Array.isArray(feature[4]) || feature[4].length === 0) {
      throw new TypeError('Registro de colisión inválido');
    }
    return Object.freeze({
      id3d: feature[0],
      heightMeters: feature[1] / 100,
      topZMeters: feature[2] / 100,
      bounds: feature[3],
      rings: feature[4].map(decodeRing),
    });
  });
}

async function parseTileBytes(bytes, key, tileSizeMetres) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 2 ||
      bytes[0] !== 0x1f || bytes[1] !== 0x8b) {
    throw new TypeError('Bloque gzip de colisión inválido: ' + key);
  }
  if (typeof DecompressionStream !== 'function') {
    throw new Error('El navegador no admite descompresión gzip para colisiones');
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  const raw = new Uint8Array(await new Response(stream).arrayBuffer());
  return decodeTile(JSON.parse(new TextDecoder().decode(raw)), key, tileSizeMetres);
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
 * Local CPU footprint collision. ALTURA is used where available. For unmatched
 * footprints, topZ is compared with local MDT02 orthometric height using the
 * conservative margin recorded in the packed manifest.
 */
export function createBuildingCollidersRuntime({
  fetchImpl = globalThis.fetch,
  packUrl = './data/buildings/colliders-v2.pack',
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
    if (disposed) throw new Error('Runtime de colisiones cerrado');
    if (!manifestPromise) {
      manifestPromise = (async () => {
        const response = await fetchImpl(packUrl);
        if (!response?.ok) throw new Error('No se pudo cargar el paquete de colisiones');
        const bytes = new Uint8Array(await response.arrayBuffer());
        if (bytes.length < PACK_HEADER_BYTES ||
            new TextDecoder().decode(bytes.subarray(0, 8)) !== PACK_MAGIC) {
          throw new TypeError('Cabecera del paquete de colisiones inválida');
        }
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        const manifestLength = view.getUint32(8, true);
        dataStart = PACK_HEADER_BYTES + manifestLength;
        if (manifestLength === 0 || dataStart > bytes.length) {
          throw new TypeError('Longitud de manifiesto del paquete inválida');
        }
        const value = JSON.parse(new TextDecoder().decode(bytes.subarray(PACK_HEADER_BYTES, dataStart)));
        if (value?.version !== 2 || value.packFormat !== 'MDCOLV2' ||
            value.crs !== 'EPSG:25830' || value.tileSizeMetres !== tileSizeMetres ||
            !Number.isFinite(value.fallbackMarginMeters) || value.fallbackMarginMeters < 0 ||
            !Array.isArray(value.tiles)) {
          throw new TypeError('Manifiesto del paquete de colisiones incompatible');
        }
        const dataLength = bytes.length - dataStart;
        for (const tile of value.tiles) {
          if (!tile || typeof tile.tile !== 'string' || !/^-?\\d+_-?\\d+$/.test(tile.tile) ||
              !Number.isInteger(tile.featureCount) || tile.featureCount < 0 ||
              !Number.isSafeInteger(tile.offset) || tile.offset < 0 ||
              !Number.isSafeInteger(tile.length) || tile.length < 0 ||
              tile.offset + tile.length > dataLength ||
              (tile.featureCount > 0 && tile.length === 0)) {
            throw new TypeError('Índice de teselas inválido');
          }
          if (tileIndex.has(tile.tile)) throw new TypeError('Tesela duplicada en el paquete');
          tileIndex.set(tile.tile, tile);
        }
        packBytes = bytes;
        manifest = value;
        return value;
      })().catch(error => {
        manifestPromise = null;
        manifest = null;
        packBytes = null;
        dataStart = 0;
        tileIndex.clear();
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
    const metadata = tileIndex.get(key);
    if (!metadata || metadata.featureCount === 0) {
      const empty = { loading: false, promise: Promise.resolve([]), data: [] };
      touch(key, empty);
      return [];
    }
    const entry = { loading: true, data: null, promise: null };
    cache.set(key, entry);
    entry.promise = (async () => {
      const start = dataStart + metadata.offset;
      const end = start + metadata.length;
      const bytes = packBytes.subarray(start, end);
      const data = await parseTileBytes(bytes, key, tileSizeMetres);
      if (disposed) return [];
      if (data.length !== metadata.featureCount) {
        throw new TypeError('Número de huellas no coincide con el índice: ' + key);
      }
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
      packBytes: packBytes?.length ?? 0,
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
    packBytes = null;
  }

  return Object.freeze({ loadManifest, preloadAt, testPoint, getState, dispose });
}

export const BUILDING_COLLIDER_DEFAULTS = Object.freeze({
  tileSizeMetres: DEFAULT_TILE_SIZE,
  avatarHeightMeters: DEFAULT_AVATAR_HEIGHT,
  collisionRadiusMeters: DEFAULT_COLLISION_RADIUS,
  fallbackMarginMeters: DEFAULT_FALLBACK_MARGIN_METERS,
});
