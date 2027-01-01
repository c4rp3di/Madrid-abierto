import { parseEsriAsciiGrid } from './egm08-rednap.js';
import { extractWcsAsciiGrid } from './wcs-asc.js';
import { geographicToUtm30 } from './utm30.js';
import { HEIGHT_DATUM } from './height-datum.js';

export const IGN_MDT02_WCS_URL = 'https://servicios.idee.es/wcs-inspire/mdt';

/**
 * MDT oficial del IGN, cobertura de 2 m en EPSG:25830.
 * El registro WCS declara alturas ortométricas, pero no expone un VCS en la ficha.
 * Se etiqueta REDNAP por el sistema altimétrico nacional (RD 1071/2007, art. 4);
 * la procedencia de esta inferencia se conserva en verticalDatumEvidence.
 */
export const IGN_MDT02_SOURCE = Object.freeze({
  id: 'IGN_PNOA_MDT02_2M',
  name: 'IGN PNOA MDT02, cobertura 2 m',
  url: IGN_MDT02_WCS_URL,
  coverageId: 'Elevacion25830_2',
  horizontalCrs: 'EPSG:25830',
  verticalDatum: HEIGHT_DATUM.ORTHOMETRIC_EGM08_REDNAP,
  verticalDatumEvidence: Object.freeze({
    status: 'INFERRED_FROM_NATIONAL_REFERENCE',
    datasetMetadata: 'El servicio declara alturas ortométricas, pero no identifica VCS explícito.',
    legalBasis: 'Real Decreto 1071/2007, artículo 4: referencia altimétrica peninsular Alicante, materializada por REDNAP.',
    model: 'EGM08-REDNAP del IGN para transformar alturas ortométricas a elipsoidales.',
    control: 'Cinco señales REDNAP de Madrid; controles de campo no homogéneos, uso como comprobación de coherencia y no como validación topográfica definitiva.',
  }),
  resolutionMetres: 2,
  tileSizeMetres: 1000,
  tilePixels: 500,
});

function validateTileOrigin(value, name, tileSize) {
  if (!Number.isFinite(value) || !Number.isInteger(value) || value % tileSize !== 0) {
    throw new RangeError(name + ' debe ser un múltiplo entero del tamaño de tesela');
  }
}

/** Construye una petición WCS 2.0.1 de una tesela cuadrada UTM. */
export function buildIgnMdt02TileUrl({
  tileEasting,
  tileNorthing,
  baseUrl = IGN_MDT02_WCS_URL,
  tileSizeMetres = 1000,
  tilePixels = 500,
} = {}) {
  validateTileOrigin(tileEasting, 'tileEasting', tileSizeMetres);
  validateTileOrigin(tileNorthing, 'tileNorthing', tileSizeMetres);
  if (!Number.isInteger(tilePixels) || tilePixels < 2) throw new RangeError('tilePixels inválido');
  const url = new URL(baseUrl);
  url.searchParams.set('service', 'WCS');
  url.searchParams.set('version', '2.0.1');
  url.searchParams.set('request', 'GetCoverage');
  url.searchParams.set('coverageId', IGN_MDT02_SOURCE.coverageId);
  url.searchParams.append('subset', `x(${tileEasting},${tileEasting + tileSizeMetres})`);
  url.searchParams.append('subset', `y(${tileNorthing},${tileNorthing + tileSizeMetres})`);
  url.searchParams.append('scaleSize', `x(${tilePixels})`);
  url.searchParams.append('scaleSize', `y(${tilePixels})`);
  url.searchParams.set('format', 'application/asc');
  return url;
}

/** Interpolación bilineal en coordenadas métricas EPSG:25830. */
export function sampleProjectedHeight(grid, easting, northing) {
  if (!grid || !(grid.values instanceof Float64Array)) throw new TypeError('Grid MDT inválida');
  if (!Number.isFinite(easting) || !Number.isFinite(northing)) throw new TypeError('Coordenadas UTM no finitas');
  const column = (easting - grid.westCenter) / grid.cellSize;
  const row = (grid.northCenter - northing) / grid.cellSize;
  const tolerance = 1e-8;
  if (column < -tolerance || row < -tolerance ||
      column > grid.ncols - 1 + tolerance || row > grid.nrows - 1 + tolerance) return null;
  const x = Math.min(grid.ncols - 1, Math.max(0, column));
  const y = Math.min(grid.nrows - 1, Math.max(0, row));
  const c0 = Math.floor(x), r0 = Math.floor(y);
  const c1 = Math.min(c0 + 1, grid.ncols - 1), r1 = Math.min(r0 + 1, grid.nrows - 1);
  const at = (r, c) => grid.values[r * grid.ncols + c];
  const values = [at(r0,c0), at(r0,c1), at(r1,c0), at(r1,c1)];
  if (values.some(value => !Number.isFinite(value) ||
      (grid.noDataValue !== null && value === grid.noDataValue))) return null;
  const [v00,v10,v01,v11] = values;
  const tx = x - c0, ty = y - r0;
  const top = v00 + (v10-v00)*tx;
  const bottom = v01 + (v11-v01)*tx;
  return top + (bottom-top)*ty;
}

/** Cargador WCS memoizado; una tesela fallida se puede volver a solicitar. */
export function createIgnMdt02Source({
  fetchImpl = globalThis.fetch,
  baseUrl = IGN_MDT02_WCS_URL,
  tileSizeMetres = 1000,
  tilePixels = 500,
  cellSizeMetres = 2,
  maxCachedTiles = 16,
  projector = geographicToUtm30,
} = {}) {
  if (typeof fetchImpl !== 'function') throw new TypeError('Se requiere fetch para descargar MDT02');
  if (!Number.isInteger(tileSizeMetres) || tileSizeMetres <= 0 ||
      !Number.isInteger(tilePixels) || tilePixels < 2 ||
      !Number.isFinite(cellSizeMetres) || cellSizeMetres <= 0 ||
      !Number.isInteger(maxCachedTiles) || maxCachedTiles < 1) {
    throw new RangeError('Configuración de teselas MDT02 inválida');
  }

  const cache = new Map();

  async function fetchTile(tileEasting, tileNorthing, { signal } = {}) {
    validateTileOrigin(tileEasting, 'tileEasting', tileSizeMetres);
    validateTileOrigin(tileNorthing, 'tileNorthing', tileSizeMetres);
    const key = tileEasting + ':' + tileNorthing;
    if (cache.has(key)) {
      const existing = cache.get(key);
      cache.delete(key);
      cache.set(key, existing);
      return existing;
    }

    const promise = (async () => {
      const url = buildIgnMdt02TileUrl({
        tileEasting, tileNorthing, baseUrl, tileSizeMetres, tilePixels,
      });
      const response = await fetchImpl(url, signal ? { signal } : undefined);
      if (!response || !response.ok) {
        throw new Error('No se pudo descargar la tesela MDT02 (' + (response?.status ?? 'sin respuesta') + ')');
      }
      const payload = await response.arrayBuffer();
      const contentType = response.headers?.get?.('content-type') ?? '';
      const ascii = extractWcsAsciiGrid(payload, contentType);
      const grid = parseEsriAsciiGrid(ascii);
      const expectedCenter = cellSizeMetres / 2;
      if (grid.ncols !== tilePixels || grid.nrows !== tilePixels) {
        throw new RangeError('Dimensiones inesperadas en tesela MDT02: ' + grid.ncols + ' × ' + grid.nrows);
      }
      if (Math.abs(grid.cellSize - cellSizeMetres) > 1e-8 ||
          Math.abs(grid.westCenter - (tileEasting + expectedCenter)) > 1e-6 ||
          Math.abs(grid.northCenter - (tileNorthing + tileSizeMetres - expectedCenter)) > 1e-6) {
        throw new RangeError('Georreferenciación inesperada en tesela MDT02');
      }
      return Object.freeze({
        tileEasting, tileNorthing, grid,
        source: IGN_MDT02_SOURCE.id,
        horizontalCrs: IGN_MDT02_SOURCE.horizontalCrs,
        verticalDatum: IGN_MDT02_SOURCE.verticalDatum,
        verticalDatumEvidence: IGN_MDT02_SOURCE.verticalDatumEvidence,
        resolutionMetres: cellSizeMetres,
      });
    })();

    cache.set(key, promise);
    try {
      const tile = await promise;
      while (cache.size > maxCachedTiles) cache.delete(cache.keys().next().value);
      return tile;
    } catch (error) {
      cache.delete(key);
      throw error;
    }
  }

  async function sampleProjected(easting, northing) {
    if (!Number.isFinite(easting) || !Number.isFinite(northing)) throw new TypeError('Coordenadas UTM no finitas');
    const tileEasting = Math.floor(easting / tileSizeMetres) * tileSizeMetres;
    const tileNorthing = Math.floor(northing / tileSizeMetres) * tileSizeMetres;
    const tile = await fetchTile(tileEasting, tileNorthing);
    const orthometricHeight = sampleProjectedHeight(tile.grid, easting, northing);
    if (orthometricHeight === null) return null;
    return Object.freeze({
      orthometricHeight,
      verticalDatum: tile.verticalDatum,
      verticalDatumEvidence: tile.verticalDatumEvidence,
      horizontalCrs: tile.horizontalCrs,
      resolutionMetres: tile.resolutionMetres,
      source: tile.source,
      tileEasting, tileNorthing,
    });
  }

  async function sampleGeographic(longitudeDegrees, latitudeDegrees) {
    const projected = projector(longitudeDegrees, latitudeDegrees);
    const sample = await sampleProjected(projected.easting, projected.northing);
    if (sample === null) return null;
    return Object.freeze({
      ...sample,
      longitudeDegrees, latitudeDegrees,
      easting: projected.easting,
      northing: projected.northing,
    });
  }

  return Object.freeze({ fetchTile, sampleProjected, sampleGeographic });
}
