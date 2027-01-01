import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parseEsriAsciiGrid, sampleGeoidUndulation } from '../src/geo/egm08-rednap.js';

test('muestra oficial IGN EGM08-REDNAP: interpolación en Puerta del Sol', async () => {
  const fixtureUrl = new URL('./fixtures/egm08-rednap-madrid-sample.asc', import.meta.url);
  const source = await readFile(fileURLToPath(fixtureUrl), 'utf8');
  const grid = parseEsriAsciiGrid(source);
  const actual = sampleGeoidUndulation(grid, -3.70379, 40.41678);
  assert.ok(Math.abs(actual - 51.1116802568) < 1e-6, `N esperado 51.1116802568, recibido ${actual}`);
});

test('muestra oficial IGN EGM08-REDNAP: interpolación en IFEMA', async () => {
  const fixtureUrl = new URL('./fixtures/egm08-rednap-ifema-sample.asc', import.meta.url);
  const source = await readFile(fileURLToPath(fixtureUrl), 'utf8');
  const grid = parseEsriAsciiGrid(source);
  const actual = sampleGeoidUndulation(grid, -3.616, 40.464);
  assert.ok(Math.abs(actual - 51.1314013618) < 1e-6, `N esperado 51.1314002818, recibido ${actual}`);
});

test('control IGN REDNAP 847017 en Madrid: diferencia de ondulación dentro de 5 cm', async () => {
  const fixtureUrl = new URL('./fixtures/egm08-rednap-control-847017.asc', import.meta.url);
  const source = await readFile(fileURLToPath(fixtureUrl), 'utf8');
  const grid = parseEsriAsciiGrid(source);
  const longitudeDegrees = -(3 + 43 / 60 + 24.3661 / 3600);
  const latitudeDegrees = 40 + 26 / 60 + 14.3166 / 3600;
  const modelUndulation = sampleGeoidUndulation(grid, longitudeDegrees, latitudeDegrees);
  const observedUndulation = 695.526 - 644.4481;
  assert.ok(Math.abs(modelUndulation - observedUndulation) < 0.05,
    `diferencia > 5 cm: modelo ${modelUndulation}, señal ${observedUndulation}`);
});
