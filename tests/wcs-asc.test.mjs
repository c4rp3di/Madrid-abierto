import test from 'node:test';
import assert from 'node:assert/strict';
import { extractWcsAsciiGrid } from '../src/geo/wcs-asc.js';

const asc = `ncols 2
nrows 2
xllcorner 440000
yllcorner 4474000
cellsize 2
NODATA_value -999
651.123 651.456
650.789 650.012`;

test('extrae la parte application/asc de multipart WCS con boundary sin comillas', () => {
  const body = [
    '--wcs',
    'Content-Type: application/asc',
    'Content-Description: coverage data',
    '',
    asc,
    '--wcs',
    'Content-Type: application/octet-stream',
    '',
    'metadata',
    '--wcs--',
    '',
  ].join('\r\n');
  assert.equal(extractWcsAsciiGrid(body, 'multipart/related; boundary=wcs'), asc);
});

test('acepta boundary entrecomillado y ArrayBuffer', () => {
  const body = [
    '--terrain-boundary',
    'Content-Type: application/asc',
    '',
    asc,
    '--terrain-boundary--',
    '',
  ].join('\r\n');
  const bytes = new TextEncoder().encode(body);
  assert.equal(
    extractWcsAsciiGrid(bytes.buffer, 'multipart/related; boundary="terrain-boundary"'),
    asc,
  );
});

test('acepta ASC servido directamente sin multipart', () => {
  assert.equal(extractWcsAsciiGrid(asc, 'application/asc'), asc);
});

test('rechaza respuestas multipart sin parte ASC o sin boundary', () => {
  assert.throws(() => extractWcsAsciiGrid('--wcs--', 'multipart/related; boundary=wcs'), /no contiene/);
  assert.throws(() => extractWcsAsciiGrid('--wcs--', 'multipart/related'), /sin boundary/);
});
