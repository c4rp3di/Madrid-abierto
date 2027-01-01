const HEADER_KEYS = new Set([
  'ncols','nrows','xllcorner','yllcorner','xllcenter','yllcenter','cellsize','nodata_value',
]);

const finiteNumber = (value, label) => {
  const number = Number(value);
  if (!Number.isFinite(number)) throw new TypeError('Valor no numérico en ' + label);
  return number;
};

/** Parsea ESRI ASCII Grid (ASC). La primera fila de datos corresponde al norte. */
export function parseEsriAsciiGrid(source) {
  if (typeof source !== 'string' || !source.trim()) throw new TypeError('Se requiere texto ASC');
  const lines = source.trim().split(/\r?\n/);
  const header = {};
  let dataLine = 0;
  for (; dataLine < lines.length; dataLine++) {
    const parts = lines[dataLine].trim().split(/\s+/);
    const key = parts[0]?.toLowerCase();
    if (!HEADER_KEYS.has(key)) break;
    if (parts.length !== 2) throw new TypeError('Cabecera ASC inválida: ' + lines[dataLine]);
    if (header[key] !== undefined) throw new TypeError('Clave ASC duplicada: ' + key);
    header[key] = finiteNumber(parts[1], key);
  }
  for (const key of ['ncols','nrows','cellsize']) {
    if (!(header[key] > 0)) throw new TypeError('Falta o no es válido ' + key);
  }
  const hasCorner = header.xllcorner !== undefined && header.yllcorner !== undefined;
  const hasCenter = header.xllcenter !== undefined && header.yllcenter !== undefined;
  if (hasCorner === hasCenter) throw new TypeError('ASC debe declarar xll/yll corner o center');
  if (hasCorner && (header.xllcenter !== undefined || header.yllcenter !== undefined)) {
    throw new TypeError('No mezclar coordenadas ASC corner y center');
  }
  if (hasCenter && (header.xllcorner !== undefined || header.yllcorner !== undefined)) {
    throw new TypeError('No mezclar coordenadas ASC corner y center');
  }
  const ncols = header.ncols, nrows = header.nrows, cellSize = header.cellsize;
  if (!Number.isInteger(ncols) || !Number.isInteger(nrows)) throw new TypeError('ncols/nrows deben ser enteros');
  const half = cellSize / 2;
  const westCenter = hasCenter ? header.xllcenter : header.xllcorner + half;
  const southCenter = hasCenter ? header.yllcenter : header.yllcorner + half;
  const northCenter = southCenter + (nrows - 1) * cellSize;
  const values = [];
  for (let i = dataLine; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line) for (const token of line.split(/\s+/)) values.push(finiteNumber(token, 'datos'));
  }
  if (values.length !== ncols * nrows) {
    throw new RangeError('Número de celdas ASC incorrecto: esperado ' + (ncols*nrows) + ', recibido ' + values.length);
  }
  return {
    ncols, nrows, cellSize, westCenter, northCenter,
    noDataValue: header.nodata_value ?? null,
    values: Float64Array.from(values),
  };
}

/** Interpolación bilineal de N (h-H) en longitud/latitud decimal. Devuelve null fuera de rejilla o con NODATA. */
export function sampleGeoidUndulation(grid, longitudeDegrees, latitudeDegrees) {
  if (!grid || !(grid.values instanceof Float64Array)) throw new TypeError('Rejilla geoidal inválida');
  if (!Number.isFinite(longitudeDegrees) || !Number.isFinite(latitudeDegrees)) {
    throw new TypeError('Coordenadas geográficas no finitas');
  }
  const column = (longitudeDegrees - grid.westCenter) / grid.cellSize;
  const row = (grid.northCenter - latitudeDegrees) / grid.cellSize;
  const tolerance = 1e-10;
  if (column < -tolerance || row < -tolerance ||
      column > grid.ncols - 1 + tolerance || row > grid.nrows - 1 + tolerance) return null;
  const x = Math.min(grid.ncols - 1, Math.max(0, column));
  const y = Math.min(grid.nrows - 1, Math.max(0, row));
  const c0 = Math.floor(x), r0 = Math.floor(y);
  const c1 = Math.min(c0 + 1, grid.ncols - 1), r1 = Math.min(r0 + 1, grid.nrows - 1);
  const at = (r,c) => grid.values[r * grid.ncols + c];
  const v00=at(r0,c0), v10=at(r0,c1), v01=at(r1,c0), v11=at(r1,c1);
  const nodata = value => !Number.isFinite(value) || (grid.noDataValue !== null && value === grid.noDataValue);
  if ([v00,v10,v01,v11].some(nodata)) return null;
  const tx = x - c0, ty = y - r0;
  const top = v00 + (v10 - v00) * tx;
  const bottom = v01 + (v11 - v01) * tx;
  return top + (bottom - top) * ty;
}

/** h = H + N; alturas ortométricas + ondulación geoidal = elipsoidales. */
export function orthometricToEllipsoidal(orthometricHeight, geoidUndulation) {
  if (!Number.isFinite(orthometricHeight) || !Number.isFinite(geoidUndulation)) {
    throw new TypeError('Altura y ondulación geoidal deben ser finitas');
  }
  return orthometricHeight + geoidUndulation;
}

/** H = h - N; conversión inversa. */
export function ellipsoidalToOrthometric(ellipsoidalHeight, geoidUndulation) {
  if (!Number.isFinite(ellipsoidalHeight) || !Number.isFinite(geoidUndulation)) {
    throw new TypeError('Altura y ondulación geoidal deben ser finitas');
  }
  return ellipsoidalHeight - geoidUndulation;
}

export function convertOrthometricAt(grid, orthometricHeight, longitudeDegrees, latitudeDegrees) {
  const undulation = sampleGeoidUndulation(grid, longitudeDegrees, latitudeDegrees);
  if (undulation === null) return null;
  return {
    orthometricHeight,
    geoidUndulation: undulation,
    ellipsoidalHeight: orthometricToEllipsoidal(orthometricHeight, undulation),
  };
}
