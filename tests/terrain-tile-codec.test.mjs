import test from 'node:test';
import assert from 'node:assert/strict';
import { serializeTerrainTile, deserializeTerrainTile } from '../src/geo/terrain-tile-codec.js';

const grid = {
  ncols: 3, nrows: 2, cellSize: 2,
  westCenter: 1001, northCenter: 2003,
  noDataValue: -999,
  values: Float64Array.from([616.898, 617.123, 661.324, 616.999, -999, 660.005]),
};

test('serializa y restaura alturas con precisión de centímetro', async () => {
  const bytes = await serializeTerrainTile(grid, { compress: false });
  const restored = await deserializeTerrainTile(bytes);
  assert.equal(restored.ncols, 3);
  assert.equal(restored.nrows, 2);
  assert.equal(restored.cellSize, 2);
  assert.equal(restored.westCenter, 1001);
  assert.equal(restored.northCenter, 2003);
  assert.ok(Math.abs(restored.values[0] - 616.898) <= 0.005);
  assert.ok(Math.abs(restored.values[2] - 661.324) <= 0.005);
  assert.ok(Number.isNaN(restored.values[4]));
  assert.equal(restored.storage.encoding, 'int16-cm-le');
});

test('comprime y descomprime el bloque binario cuando CompressionStream está disponible', async () => {
  const bytes = await serializeTerrainTile(grid, { compress: true });
  const restored = await deserializeTerrainTile(bytes);
  assert.deepEqual(Array.from(restored.values, v => Number.isNaN(v) ? null : Number(v.toFixed(2))),
    [616.90,617.12,661.32,617.00,null,660.01]);
  assert.ok(['gzip','none'].includes(restored.storage.compression));
});

test('usa Int32 si el rango de alturas de una tesela supera Int16 en centímetros', async () => {
  const wide = {
    ncols: 2, nrows: 2, cellSize: 2, westCenter: 0, northCenter: 2,
    noDataValue: null,
    values: Float64Array.from([100, 100.5, 600, 600.5]),
  };
  const bytes = await serializeTerrainTile(wide, { compress: false });
  const restored = await deserializeTerrainTile(bytes);
  assert.equal(restored.storage.encoding, 'int32-cm-le');
  assert.equal(restored.values[3], 600.5);
});

test('rechaza grids vacías, truncadas o cabeceras manipuladas', async () => {
  await assert.rejects(serializeTerrainTile({...grid, values: new Float64Array(0)}), /dimensiones/);
  await assert.rejects(deserializeTerrainTile(new Uint8Array([1,2,3])), /truncado/);
  const bytes = await serializeTerrainTile(grid, { compress: false });
  bytes[4] = 0x7f;
  await assert.rejects(deserializeTerrainTile(bytes), /JSON|cabecera/);
});
