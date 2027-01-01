import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const root = process.cwd();
const mime = { '.js': 'text/javascript; charset=utf-8', '.asc': 'text/plain; charset=utf-8' };
const server = createServer(async (req, res) => {
  try {
    const pathname = new URL(req.url, 'http://127.0.0.1:4176').pathname;
    if (pathname === '/alignment.html') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end('<!doctype html><meta charset="utf-8"><title>Building terrain alignment</title>');
      return;
    }
    const filename = path.resolve(root, '.' + decodeURIComponent(pathname));
    if (!filename.startsWith(root + path.sep)) return res.writeHead(403).end();
    const info = await stat(filename);
    if (!info.isFile()) return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': mime[path.extname(filename)] || 'application/octet-stream' });
    res.end(await readFile(filename));
  } catch { res.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(4176, '127.0.0.1', resolve));
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('http://127.0.0.1:4176/alignment.html');
  const result = await page.evaluate(async () => {
    const { createIgnMdt02Source } = await import('./src/geo/ign-mdt02-source.js');
    const { parseEsriAsciiGrid } = await import('./src/geo/egm08-rednap.js');
    const { toCesiumEllipsoidalHeight } = await import('./src/geo/height-datum.js');
    const controls = [
      { district: 'Centro', kind: 'matched', id3d: 10139808, longitude: -3.703763, latitude: 40.4163404, shapeZ: 679.250, zHuella: 647.909, maxHeight: 31.341 },
      { district: 'Centro', kind: 'unmatched', id3d: 10152485, longitude: -3.7034362, latitude: 40.416368, shapeZ: 668.980, zHuella: null, maxHeight: null },
      { district: 'Fuencarral-El Pardo', kind: 'matched', id3d: 10125400, longitude: -3.7169428, latitude: 40.4899219, shapeZ: 710.110, zHuella: 688.024, maxHeight: 22.086 },
      { district: 'Fuencarral-El Pardo', kind: 'unmatched', id3d: 10150558, longitude: -3.7173356, latitude: 40.4911753, shapeZ: 702.940, zHuella: null, maxHeight: null },
      { district: 'Hortaleza', kind: 'matched', id3d: 10117793, longitude: -3.6497852, latitude: 40.4698897, shapeZ: 717.910, zHuella: 703.492, maxHeight: 11.318 },
      { district: 'Hortaleza', kind: 'unmatched', id3d: 10117689, longitude: -3.6503719, latitude: 40.4697581, shapeZ: 719.890, zHuella: null, maxHeight: null },
      { district: 'Villa de Vallecas', kind: 'matched', id3d: 10153430, longitude: -3.6093777, latitude: 40.3696624, shapeZ: 643.025, zHuella: 632.421, maxHeight: 10.599 },
      { district: 'Villa de Vallecas', kind: 'unmatched', id3d: 10153429, longitude: -3.6089285, latitude: 40.3705292, shapeZ: 653.679, zHuella: null, maxHeight: null },
      { district: 'Latina', kind: 'matched', id3d: 10023644, longitude: -3.7502702, latitude: 40.4001394, shapeZ: 666.590, zHuella: 642.076, maxHeight: 24.514 },
      { district: 'Latina', kind: 'unmatched', id3d: 10023775, longitude: -3.7481209, latitude: 40.4013349, shapeZ: 641.050, zHuella: null, maxHeight: null },
    ];
    const source = createIgnMdt02Source({ maxCachedTiles: 8 });
    const geoidResponse = await fetch('./data/geodesia/EGM08_REDNAP.asc');
    if (!geoidResponse.ok) throw new Error('No se pudo cargar EGM08-REDNAP');
    const geoidGrid = parseEsriAsciiGrid(await geoidResponse.text());
    const samples = [];
    for (const control of controls) {
      const sample = await source.sampleGeographic(control.longitude, control.latitude);
      if (!sample || !Number.isFinite(sample.orthometricHeight)) {
        samples.push({ ...control, status: 'NO_SAMPLE' });
        continue;
      }
      const converted = toCesiumEllipsoidalHeight({
        height: sample.orthometricHeight,
        verticalDatum: sample.verticalDatum,
        longitudeDegrees: control.longitude,
        latitudeDegrees: control.latitude,
        geoidGrid,
      });
      samples.push({
        ...control,
        status: 'SAMPLED',
        terrainOrthometricHeight: sample.orthometricHeight,
        geoidUndulation: converted.geoidUndulation,
        terrainEllipsoidalHeight: converted.ellipsoidalHeight,
        terrainMinusBuildingFoot: control.zHuella === null ? null : sample.orthometricHeight - control.zHuella,
        footprintTopMinusTerrain: control.shapeZ - sample.orthometricHeight,
        estimatedHeightResidual: control.maxHeight === null ? null : (control.shapeZ - sample.orthometricHeight) - control.maxHeight,
        sourceVerticalDatum: sample.verticalDatum,
        verticalDatumEvidence: sample.verticalDatumEvidence?.status ?? null,
        tileEasting: sample.tileEasting,
        tileNorthing: sample.tileNorthing,
      });
    }
    return { source: 'IGN MDT02 live WCS', controls: samples };
  });
  console.log(JSON.stringify({ result, pageErrors: errors }, null, 2));
  if (errors.length || result.controls.length !== 10 ||
      result.controls.some(x => x.status !== 'SAMPLED' || !Number.isFinite(x.terrainEllipsoidalHeight))) {
    throw new Error('No se pudieron muestrear los diez controles de edificios contra el WCS real');
  }
} finally {
  await browser.close();
  server.close();
}
