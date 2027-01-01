import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildIgnMdt02TileUrl,
  createIgnMdt02Source,
  sampleProjectedHeight,
} from '../src/geo/ign-mdt02-source.js';

const asc = `ncols 2
nrows 2
xllcorner 1000
yllcorner 2000
cellsize 2
651.123 651.456
650.789 650.012`;

function multipart(body = asc) {
  return [
    '--wcs',
    'Content-Type: application/asc',
    'Content-Description: coverage data',
    '',
    body,
    '--wcs--',
    '',
  ].join('\r\n');
}

function response(body = asc, ok = true, status = 200) {
  const bytes = new TextEncoder().encode(multipart(body));
  return {
    ok, status,
    headers: { get: () => 'multipart/related; boundary=wcs' },
    arrayBuffer: async () => bytes.buffer,
  };
}

test('la URL WCS pide la cobertura MDT02 y la resolución 2 m en EPSG:25830', () => {
  const url = buildIgnMdt02TileUrl({
    tileEasting: 1000, tileNorthing: 2000,
    baseUrl: 'https://example.test/wcs',
    tileSizeMetres: 4, tilePixels: 2,
  });
  assert.equal(url.searchParams.get('coverageId'), 'Elevacion25830_2');
  assert.deepEqual(url.searchParams.getAll('subset'), ['x(1000,1004)', 'y(2000,2004)']);
  assert.deepEqual(url.searchParams.getAll('scaleSize'), ['x(2)', 'y(2)']);
  assert.equal(url.searchParams.get('format'), 'application/asc');
});

test('la fuente descarga, valida y memoiza una tesela WCS concurrente', async () => {
  let calls = 0;
  const source = createIgnMdt02Source({
    baseUrl: 'https://example.test/wcs',
    tileSizeMetres: 4, tilePixels: 2, cellSizeMetres: 2,
    projector: () => ({ easting: 1001, northing: 2003 }),
    fetchImpl: async url => {
      calls++;
      assert.equal(url.searchParams.get('coverageId'), 'Elevacion25830_2');
      return response();
    },
  });
  const [a,b] = await Promise.all([
    source.fetchTile(1000,2000),
    source.fetchTile(1000,2000),
  ]);
  assert.equal(calls, 1);
  assert.equal(a, b);
  assert.equal(a.grid.values.length, 4);
  assert.equal(a.verticalDatum, 'ORTHOMETRIC_EGM08_REDNAP');
});

test('interpolación bilineal proyectada devuelve alturas métricas', () => {
  const grid = {
    ncols: 2, nrows: 2, cellSize: 2,
    westCenter: 1001, northCenter: 2003,
    noDataValue: null,
    values: Float64Array.from([10,20,30,40]),
  };
  assert.equal(sampleProjectedHeight(grid,1001,2003),10);
  assert.equal(sampleProjectedHeight(grid,1003,2001),40);
  assert.equal(sampleProjectedHeight(grid,1002,2002),25);
  assert.equal(sampleProjectedHeight(grid,1005,2002),null);
});

test('sampleGeographic proyecta y devuelve altura ortométrica con procedencia', async () => {
  const source = createIgnMdt02Source({
    baseUrl: 'https://example.test/wcs',
    tileSizeMetres: 4, tilePixels: 2, cellSizeMetres: 2,
    projector: (lon,lat) => {
      assert.equal(lon,-3.7);
      assert.equal(lat,40.4);
      return { easting:1001, northing:2003 };
    },
    fetchImpl: async () => response(),
  });
  const sample = await source.sampleGeographic(-3.7,40.4);
  assert.equal(sample.orthometricHeight,651.123);
  assert.equal(sample.horizontalCrs,'EPSG:25830');
  assert.equal(sample.verticalDatum,'ORTHOMETRIC_EGM08_REDNAP');
  assert.equal(sample.resolutionMetres,2);
});

test('la fuente reintenta tras HTTP fallido y rechaza georreferenciación inesperada', async () => {
  let calls = 0;
  const source = createIgnMdt02Source({
    baseUrl: 'https://example.test/wcs',
    tileSizeMetres: 4, tilePixels: 2, cellSizeMetres: 2,
    fetchImpl: async () => {
      calls++;
      if (calls === 1) return response('', false, 503);
      return response();
    },
  });
  await assert.rejects(source.fetchTile(1000,2000), /No se pudo descargar/);
  const tile = await source.fetchTile(1000,2000);
  assert.equal(tile.grid.values.length,4);
  assert.equal(calls,2);

  const invalid = createIgnMdt02Source({
    baseUrl: 'https://example.test/wcs',
    tileSizeMetres: 4, tilePixels: 2, cellSizeMetres: 2,
    fetchImpl: async () => response(asc.replace('xllcorner 1000','xllcorner 1002')),
  });
  await assert.rejects(invalid.fetchTile(1000,2000), /Georreferenciación inesperada/);
});
