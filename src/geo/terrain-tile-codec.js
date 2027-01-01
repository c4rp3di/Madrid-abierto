const SCALE_METRES = 0.01;
const MAGIC_VERSION = 1;

function asBytes(value) {
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (ArrayBuffer.isView(value)) return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  throw new TypeError('Se requiere un buffer de tesela');
}

async function compressGzip(bytes) {
  if (typeof CompressionStream !== 'function' || typeof Response !== 'function') return null;
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'));
  const compressed = new Uint8Array(await new Response(stream).arrayBuffer());
  return compressed.length < bytes.length ? compressed : null;
}

async function decompressGzip(bytes) {
  if (typeof DecompressionStream !== 'function' || typeof Response !== 'function') {
    throw new Error('Este navegador no puede descomprimir teselas gzip');
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Codifica una rejilla en centímetros con offset por tesela y cabecera versionada. */
export async function serializeTerrainTile(grid, { compress = true } = {}) {
  if (!grid || !(grid.values instanceof Float64Array)) throw new TypeError('Grid de terreno inválida');
  if (!Number.isInteger(grid.ncols) || !Number.isInteger(grid.nrows) ||
      grid.ncols < 2 || grid.nrows < 2 ||
      grid.values.length !== grid.ncols * grid.nrows ||
      !Number.isFinite(grid.cellSize) || grid.cellSize <= 0 ||
      !Number.isFinite(grid.westCenter) || !Number.isFinite(grid.northCenter)) {
    throw new RangeError('Georreferenciación o dimensiones de terreno inválidas');
  }

  let minimum = Infinity, maximum = -Infinity;
  for (const value of grid.values) {
    if (!Number.isFinite(value) || (grid.noDataValue !== null && value === grid.noDataValue)) continue;
    minimum = Math.min(minimum, value);
    maximum = Math.max(maximum, value);
  }
  if (!Number.isFinite(minimum) || !Number.isFinite(maximum)) throw new RangeError('La tesela no contiene alturas válidas');

  const offsetMetres = Math.floor(minimum);
  const maxCode = Math.round((maximum - offsetMetres) / SCALE_METRES + 1e-7);
  const encoding = maxCode <= 32767 ? 'int16-cm-le' : 'int32-cm-le';
  const bytesPerValue = encoding === 'int16-cm-le' ? 2 : 4;
  if (maxCode > 2147483647) throw new RangeError('Rango de alturas no representable');
  const noDataSentinel = encoding === 'int16-cm-le' ? -32768 : -2147483648;
  const raw = new Uint8Array(grid.values.length * bytesPerValue);
  const view = new DataView(raw.buffer);

  for (let i = 0; i < grid.values.length; i++) {
    const value = grid.values[i];
    const valid = Number.isFinite(value) && (grid.noDataValue === null || value !== grid.noDataValue);
    const code = valid ? Math.round((value - offsetMetres) / SCALE_METRES + 1e-7) : noDataSentinel;
    if (encoding === 'int16-cm-le') view.setInt16(i * 2, code, true);
    else view.setInt32(i * 4, code, true);
  }

  let payload = raw;
  let compression = 'none';
  if (compress) {
    const compressed = await compressGzip(raw);
    if (compressed) {
      payload = compressed;
      compression = 'gzip';
    }
  }

  const header = {
    version: MAGIC_VERSION,
    ncols: grid.ncols,
    nrows: grid.nrows,
    cellSize: grid.cellSize,
    westCenter: grid.westCenter,
    northCenter: grid.northCenter,
    encoding,
    offsetMetres,
    scaleMetres: SCALE_METRES,
    noDataSentinel,
    compression,
    uncompressedBytes: raw.length,
  };
  const headerBytes = new TextEncoder().encode(JSON.stringify(header));
  const result = new Uint8Array(4 + headerBytes.length + payload.length);
  new DataView(result.buffer).setUint32(0, headerBytes.length, true);
  result.set(headerBytes, 4);
  result.set(payload, 4 + headerBytes.length);
  return result;
}

/** Decodifica una tesela persistida y reconstruye una rejilla compatible con el sampler. */
export async function deserializeTerrainTile(serialized) {
  const bytes = asBytes(serialized);
  if (bytes.length < 6) throw new RangeError('Archivo de tesela truncado');
  const headerLength = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0, true);
  if (headerLength < 2 || 4 + headerLength > bytes.length) throw new RangeError('Cabecera de tesela inválida');
  let header;
  try {
    header = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + headerLength)));
  } catch {
    throw new TypeError('JSON de cabecera de tesela inválido');
  }
  if (header.version !== MAGIC_VERSION ||
      !Number.isInteger(header.ncols) || !Number.isInteger(header.nrows) ||
      header.ncols < 2 || header.nrows < 2 ||
      !['int16-cm-le','int32-cm-le'].includes(header.encoding) ||
      !['none','gzip'].includes(header.compression) ||
      header.scaleMetres !== SCALE_METRES ||
      !Number.isFinite(header.offsetMetres) ||
      !Number.isFinite(header.cellSize) ||
      !Number.isFinite(header.westCenter) ||
      !Number.isFinite(header.northCenter)) {
    throw new RangeError('Metadatos de tesela no compatibles');
  }

  let payload = bytes.subarray(4 + headerLength);
  if (header.compression === 'gzip') payload = await decompressGzip(payload);
  const bytesPerValue = header.encoding === 'int16-cm-le' ? 2 : 4;
  const expectedBytes = header.ncols * header.nrows * bytesPerValue;
  if (payload.length !== expectedBytes || header.uncompressedBytes !== expectedBytes) {
    throw new RangeError('Longitud de datos de tesela incorrecta');
  }

  const view = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
  const values = new Float64Array(header.ncols * header.nrows);
  for (let i = 0; i < values.length; i++) {
    const code = header.encoding === 'int16-cm-le'
      ? view.getInt16(i * 2, true)
      : view.getInt32(i * 4, true);
    values[i] = code === header.noDataSentinel
      ? NaN
      : header.offsetMetres + code * header.scaleMetres;
  }
  return {
    ncols: header.ncols,
    nrows: header.nrows,
    cellSize: header.cellSize,
    westCenter: header.westCenter,
    northCenter: header.northCenter,
    noDataValue: null,
    values,
    storage: Object.freeze({
      encoding: header.encoding,
      compression: header.compression,
      offsetMetres: header.offsetMetres,
      scaleMetres: header.scaleMetres,
      bytes: bytes.length,
    }),
  };
}
