import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { parseEsriAsciiGrid, sampleGeoidUndulation } from '../src/geo/egm08-rednap.js';

const path = process.argv[2] ?? 'EGM08_REDNAP.asc';
const source = await readFile(path, 'utf8');
const sha256 = createHash('sha256').update(source, 'utf8').digest('hex');
const grid = parseEsriAsciiGrid(source);

if (grid.ncols !== 841 || grid.nrows !== 541) {
  throw new Error(`Dimensiones inesperadas: ${grid.ncols} × ${grid.nrows}`);
}
if (grid.values.length !== 841 * 541) {
  throw new Error(`Recuento incorrecto: ${grid.values.length}`);
}
if (grid.westCenter !== -9.5 || grid.northCenter !== 43.9999964 ||
    grid.cellSize !== 0.01666666 || grid.noDataValue !== -999) {
  throw new Error('Georreferenciación o NODATA inesperados en la rejilla IGN');
}

let nodataCount = 0;
let min = Infinity;
let max = -Infinity;
for (const value of grid.values) {
  if (grid.noDataValue !== null && value === grid.noDataValue) {
    nodataCount++;
    continue;
  }
  if (!Number.isFinite(value)) throw new Error('La rejilla contiene valores no finitos');
  min = Math.min(min, value);
  max = Math.max(max, value);
}
if (!Number.isFinite(min) || !Number.isFinite(max)) throw new Error('No hay celdas válidas');
if (min < 30 || max > 70) throw new Error(`Rango geoidal inverosímil: ${min} .. ${max}`);

const controls = [
  { name: 'Puerta del Sol', lon: -3.70379, lat: 40.41678, expected: 51.1116802 },
  { name: 'IFEMA', lon: -3.616, lat: 40.464, expected: 51.1314014 },
  { name: 'REDNAP 847017', lon: -(3 + 43 / 60 + 24.3661 / 3600), lat: 40 + 26 / 60 + 14.3166 / 3600, expected: 51.1148624 },
];
const samples = controls.map(control => {
  const value = sampleGeoidUndulation(grid, control.lon, control.lat);
  if (value === null) throw new Error(`Muestra ${control.name} fuera de cobertura/NODATA`);
  const difference = Math.abs(value - control.expected);
  if (difference > 0.0015) {
    throw new Error(`Muestra ${control.name}: esperado ${control.expected}, recibido ${value}, diferencia ${difference}`);
  }
  return { name: control.name, value, expected: control.expected, absoluteDifference: difference };
});

if (nodataCount !== 0) throw new Error(`La rejilla oficial contiene ${nodataCount} celdas NODATA`);

const report = {
  source: 'https://datos-geodesia.ign.es/geoide/ascii/EGM08_REDNAP.asc',
  sha256,
  bytes: Buffer.byteLength(source, 'utf8'),
  ncols: grid.ncols,
  nrows: grid.nrows,
  cells: grid.values.length,
  nodataCount,
  min,
  max,
  westCenter: grid.westCenter,
  northCenter: grid.northCenter,
  cellSize: grid.cellSize,
  samples,
};
console.log(JSON.stringify(report, null, 2));
