import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createEgm08RednapGridLoader,
  EGM08_REDNAP_GRID_URL,
} from '../src/geo/egm08-rednap-loader.js';

const smallGrid = `ncols 2
nrows 2
xllcenter -4
yllcenter 40
cellsize 1
NODATA_value -999
51 52
50 51`;

test('la rejilla empaquetada usa una ruta local del proyecto', () => {
  assert.ok(['file:', 'http:', 'https:'].includes(EGM08_REDNAP_GRID_URL.protocol));
  assert.ok(EGM08_REDNAP_GRID_URL.pathname.endsWith('/data/geodesia/EGM08_REDNAP.asc'));
});

test('el cargador memoiza llamadas concurrentes y parsea la rejilla', async () => {
  let calls = 0;
  const loader = createEgm08RednapGridLoader({
    url: '/data/geodesia/test.asc',
    expectedDimensions: { ncols: 2, nrows: 2 },
    fetchImpl: async () => {
      calls++;
      await Promise.resolve();
      return { ok: true, text: async () => smallGrid };
    },
  });
  const [a, b] = await Promise.all([loader(), loader()]);
  assert.equal(calls, 1);
  assert.equal(a, b);
  assert.equal(a.values.length, 4);
  assert.equal(a.westCenter, -4);
});

test('el cargador permite reintentar después de una respuesta HTTP fallida', async () => {
  let calls = 0;
  const loader = createEgm08RednapGridLoader({
    url: '/data/geodesia/test.asc',
    expectedDimensions: { ncols: 2, nrows: 2 },
    fetchImpl: async () => {
      calls++;
      if (calls === 1) return { ok: false, text: async () => '' };
      return { ok: true, text: async () => smallGrid };
    },
  });
  await assert.rejects(loader(), /No se pudo cargar/);
  const grid = await loader();
  assert.equal(calls, 2);
  assert.equal(grid.values.length, 4);
});

test('el cargador rechaza dimensiones distintas a las esperadas', async () => {
  const loader = createEgm08RednapGridLoader({
    url: '/data/geodesia/test.asc',
    expectedDimensions: { ncols: 841, nrows: 541 },
    fetchImpl: async () => ({ ok: true, text: async () => smallGrid }),
  });
  await assert.rejects(loader(), /Dimensiones inesperadas/);
});
