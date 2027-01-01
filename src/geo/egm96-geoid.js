const GRID_COLUMNS = 1440;
const GRID_ROWS = 721;
const GRID_STEP_DEGREES = 0.25;
const GRID_WEST_CENTER = -180;
const GRID_NORTH_CENTER = 90;
const CENTIMETRES_TO_METRES = 0.01;

export const EGM96_GRID_BASE64_URL = new URL(
  '../../data/geodesia/EGM96_15CM_LE.bin.gz.b64',
  import.meta.url,
);

export const EGM96_GRID_METADATA = Object.freeze({
  columns: GRID_COLUMNS,
  rows: GRID_ROWS,
  cellSizeDegrees: GRID_STEP_DEGREES,
  westCellCenterLongitude: GRID_WEST_CENTER,
  northCellCenterLatitude: GRID_NORTH_CENTER,
  scale: CENTIMETRES_TO_METRES,
});

async function decompressGzip(bytes) {
  if (typeof DecompressionStream !== 'function') {
    throw new Error('Este navegador no dispone de DecompressionStream para la rejilla EGM96');
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

function decodeBase64(value) {
  const clean = value.replace(/\s+/g, '');
  if (typeof atob !== 'function') throw new Error('No se dispone de decodificación Base64');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function decodeEgm96GeoidGrid(base64, {
  columns = GRID_COLUMNS,
  rows = GRID_ROWS,
  decompress = decompressGzip,
} = {}) {
  return (async () => {
    const compressed = decodeBase64(base64);
    const buffer = await decompress(compressed);
    const expectedBytes = columns * rows * 2;
    if (buffer.byteLength !== expectedBytes) {
      throw new RangeError(
        'Tamaño inesperado en EGM96: ' + buffer.byteLength + ' bytes; esperado ' + expectedBytes,
      );
    }
    const view = new DataView(buffer);
    const values = new Int16Array(columns * rows);
    for (let i = 0; i < values.length; i++) values[i] = view.getInt16(i * 2, true);
    return Object.freeze({
      columns,
      rows,
      cellSizeDegrees: GRID_STEP_DEGREES,
      westCellCenterLongitude: GRID_WEST_CENTER,
      northCellCenterLatitude: GRID_NORTH_CENTER,
      scale: CENTIMETRES_TO_METRES,
      values,
    });
  })();
}

export function createEgm96GeoidGridLoader({
  fetchImpl = globalThis.fetch,
  url = EGM96_GRID_BASE64_URL,
  expectedDimensions = { columns: GRID_COLUMNS, rows: GRID_ROWS },
  decompress = decompressGzip,
} = {}) {
  if (typeof fetchImpl !== 'function') throw new TypeError('Se requiere fetch para cargar la rejilla EGM96');
  let pending = null;
  return function loadGrid() {
    if (!pending) {
      pending = (async () => {
        const response = await fetchImpl(url);
        if (!response || !response.ok) throw new Error('No se pudo cargar la rejilla EGM96 local');
        const grid = await decodeEgm96GeoidGrid(await response.text(), {
          ...expectedDimensions,
          decompress,
        });
        return grid;
      })().catch(error => {
        pending = null;
        throw error;
      });
    }
    return pending;
  };
}

const loadDefaultGrid = createEgm96GeoidGridLoader();

export function loadBundledEgm96GeoidGrid() {
  return loadDefaultGrid();
}

export function sampleEgm96Geoid(grid, longitude, latitude) {
  if (!grid || !(grid.values instanceof Int16Array)) throw new TypeError('Rejilla EGM96 inválida');
  if (!Number.isFinite(longitude) || !Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    throw new RangeError('Coordenadas fuera de rango para EGM96');
  }
  const lon = ((longitude + 180) % 360 + 360) % 360 - 180;
  const x = Math.max(0, Math.min(grid.columns - 1, (lon - grid.westCellCenterLongitude) / grid.cellSizeDegrees));
  const y = Math.max(0, Math.min(grid.rows - 1, (grid.northCellCenterLatitude - latitude) / grid.cellSizeDegrees));
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(x0 + 1, grid.columns - 1);
  const y1 = Math.min(y0 + 1, grid.rows - 1);
  const tx = x - x0;
  const ty = y - y0;
  const at = (col, row) => grid.values[row * grid.columns + col] * grid.scale;
  const north = at(x0, y0) * (1 - tx) + at(x1, y0) * tx;
  const south = at(x0, y1) * (1 - tx) + at(x1, y1) * tx;
  return north * (1 - ty) + south * ty;
}

/**
 * Adaptador mínimo de rejilla EGM96 para el hook geoidTiledTerrainProvider de CesiumJS 1.148.1.
 * I3SDataProvider solo necesita tilingScheme, _lodCount y requestTileGeometry.
 * La proyección devuelve grados para que el muestreo bilineal use el mismo dominio que el raster global.
 */
export function createEgm96GeoidTerrainProvider(grid, Cesium) {
  if (!grid || !(grid.values instanceof Int16Array)) throw new TypeError('Rejilla EGM96 inválida');
  if (typeof Cesium?.GeographicProjection !== 'function' || typeof Cesium?.Ellipsoid !== 'function') {
    throw new TypeError('Se requiere GeographicProjection y Ellipsoid de CesiumJS');
  }
  // Cesium envía esta proyección a un Web Worker mediante structured clone.
  // Una función project propia en un objeto literal no se puede clonar. La clase
  // nativa mantiene project en el prototipo; usamos radio 180/π para conservar
  // el dominio en grados que necesita la rejilla global EGM96.
  const degreeRadius = 180 / Math.PI;
  const degreeEllipsoid = new Cesium.Ellipsoid(degreeRadius, degreeRadius, degreeRadius);
  const projection = new Cesium.GeographicProjection(degreeEllipsoid);
  const tilingScheme = {
    _projection: projection,
    positionToTileXY() {
      return { x: 0, y: 0 };
    },
    tileXYToNativeRectangle() {
      return { west: -180, south: -90, east: 180, north: 90 };
    },
  };
  return Object.freeze({
    tilingScheme,
    _lodCount: 0,
    requestTileGeometry() {
      return Promise.resolve({
        _buffer: grid.values,
        _width: grid.columns,
        _height: grid.rows,
        _structure: { heightScale: grid.scale, heightOffset: 0 },
      });
    },
  });
}
