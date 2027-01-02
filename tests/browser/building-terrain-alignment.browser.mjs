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
      { district: 'Centro', kind: 'unmatched', id3d: 10152504, longitude: -3.7031394, latitude: 40.4165688, shapeZ: 673.270, zHuella: null, maxHeight: null, area: 76.2 },
      { district: 'Centro', kind: 'unmatched', id3d: 10152536, longitude: -3.7037072, latitude: 40.4173368, shapeZ: 673.370, zHuella: null, maxHeight: null, area: 187.0 },
      { district: 'Centro', kind: 'unmatched', id3d: 10030268, longitude: -3.7043523, latitude: 40.4171253, shapeZ: 673.010, zHuella: null, maxHeight: null, area: 464.3 },
      { district: 'Fuencarral-El Pardo', kind: 'matched', id3d: 10125400, longitude: -3.7169428, latitude: 40.4899219, shapeZ: 710.110, zHuella: 688.024, maxHeight: 22.086 },
      { district: 'Fuencarral-El Pardo', kind: 'unmatched', id3d: 10150558, longitude: -3.7173356, latitude: 40.4911753, shapeZ: 702.940, zHuella: null, maxHeight: null },
      { district: 'Fuencarral-El Pardo', kind: 'unmatched', id3d: 10125135, longitude: -3.7207852, latitude: 40.4891926, shapeZ: 688.300, zHuella: null, maxHeight: null, area: 68.4 },
      { district: 'Fuencarral-El Pardo', kind: 'unmatched', id3d: 10141637, longitude: -3.7173782, latitude: 40.4881603, shapeZ: 708.800, zHuella: null, maxHeight: null, area: 118.8 },
      { district: 'Fuencarral-El Pardo', kind: 'unmatched', id3d: 10141809, longitude: -3.7215795, latitude: 40.4900902, shapeZ: 679.610, zHuella: null, maxHeight: null, area: 711.1 },
      { district: 'Hortaleza', kind: 'matched', id3d: 10117793, longitude: -3.6497852, latitude: 40.4698897, shapeZ: 717.910, zHuella: 703.492, maxHeight: 11.318 },
      { district: 'Hortaleza', kind: 'unmatched', id3d: 10117689, longitude: -3.6503719, latitude: 40.4697581, shapeZ: 719.890, zHuella: null, maxHeight: null },
      { district: 'Hortaleza', kind: 'unmatched', id3d: 10117463, longitude: -3.6502947, latitude: 40.4692797, shapeZ: 712.900, zHuella: null, maxHeight: null, area: 33.4 },
      { district: 'Hortaleza', kind: 'unmatched', id3d: 10118072, longitude: -3.6503919, latitude: 40.4703597, shapeZ: 722.850, zHuella: null, maxHeight: null, area: 148.9 },
      { district: 'Hortaleza', kind: 'unmatched', id3d: 10141218, longitude: -3.6488364, latitude: 40.4674464, shapeZ: 723.290, zHuella: null, maxHeight: null, area: 606.9 },
      { district: 'Villa de Vallecas', kind: 'matched', id3d: 10153430, longitude: -3.6093777, latitude: 40.3696624, shapeZ: 643.025, zHuella: 632.421, maxHeight: 10.599 },
      { district: 'Villa de Vallecas', kind: 'unmatched', id3d: 10153429, longitude: -3.6089285, latitude: 40.3705292, shapeZ: 653.679, zHuella: null, maxHeight: null },
      { district: 'Villa de Vallecas', kind: 'unmatched', id3d: 10053340, longitude: -3.6121774, latitude: 40.3680799, shapeZ: 633.530, zHuella: null, maxHeight: null, area: 26.3 },
      { district: 'Villa de Vallecas', kind: 'unmatched', id3d: 10136918, longitude: -3.6127174, latitude: 40.3741394, shapeZ: 637.360, zHuella: null, maxHeight: null, area: 102.9 },
      { district: 'Villa de Vallecas', kind: 'unmatched', id3d: 10058541, longitude: -3.613107, latitude: 40.3799839, shapeZ: 659.790, zHuella: null, maxHeight: null, area: 400.2 },
      { district: 'Latina', kind: 'matched', id3d: 10023644, longitude: -3.7502702, latitude: 40.4001394, shapeZ: 666.590, zHuella: 642.076, maxHeight: 24.514 },
      { district: 'Latina', kind: 'unmatched', id3d: 10023775, longitude: -3.7481209, latitude: 40.4013349, shapeZ: 641.050, zHuella: null, maxHeight: null },
      { district: 'Latina', kind: 'unmatched', id3d: 10023834, longitude: -3.7486104, latitude: 40.4016299, shapeZ: 638.560, zHuella: null, maxHeight: null, area: 29.5 },
      { district: 'Latina', kind: 'unmatched', id3d: 10023690, longitude: -3.747684, latitude: 40.4011476, shapeZ: 650.360, zHuella: null, maxHeight: null, area: 180.3 },
      { district: 'Latina', kind: 'unmatched', id3d: 10025058, longitude: -3.7450609, latitude: 40.4052569, shapeZ: 630.830, zHuella: null, maxHeight: null, area: 333.4 },
      { district: 'Centro', kind: 'matched', id3d: 10152394, longitude: -3.7040941, latitude: 40.4163206, shapeZ: 668.980, zHuella: 647.746, maxHeight: 21.234 },
      { district: 'Fuencarral-El Pardo', kind: 'matched', id3d: 10150497, longitude: -3.716899, latitude: 40.4900951, shapeZ: 709.740, zHuella: 687.343, maxHeight: 22.397 },
      { district: 'Hortaleza', kind: 'matched', id3d: 10118033, longitude: -3.649895, latitude: 40.470208, shapeZ: 719.600, zHuella: 703.235, maxHeight: 16.365 },
      { district: 'Villa de Vallecas', kind: 'matched', id3d: 10053681, longitude: -3.6104012, latitude: 40.3705977, shapeZ: 655.610, zHuella: 631.193, maxHeight: 24.417 },
      { district: 'Latina', kind: 'matched', id3d: 10023649, longitude: -3.7499162, latitude: 40.40068, shapeZ: 662.650, zHuella: 636.760, maxHeight: 25.890 },
      { district: 'Centro', kind: 'matched', id3d: 10152525, longitude: -3.7044771, latitude: 40.4170204, shapeZ: 671.510, zHuella: 646.712, maxHeight: 22.738, area: 94.7 },
      { district: 'Centro', kind: 'matched', id3d: 10030273, longitude: -3.7039281, latitude: 40.4173435, shapeZ: 673.370, zHuella: 648.331, maxHeight: 25.039, area: 462.9 },
      { district: 'Fuencarral-El Pardo', kind: 'matched', id3d: 10125367, longitude: -3.7159744, latitude: 40.4902563, shapeZ: 693.420, zHuella: 687.917, maxHeight: 5.503, area: 25.0 },
      { district: 'Fuencarral-El Pardo', kind: 'matched', id3d: 10125404, longitude: -3.7177358, latitude: 40.4901641, shapeZ: 703.790, zHuella: 684.644, maxHeight: 19.146, area: 242.2 },
      { district: 'Hortaleza', kind: 'matched', id3d: 10117464, longitude: -3.6502385, latitude: 40.4691957, shapeZ: 715.080, zHuella: 709.065, maxHeight: 4.915, area: 66.1 },
      { district: 'Hortaleza', kind: 'matched', id3d: 10117879, longitude: -3.6492051, latitude: 40.4699871, shapeZ: 737.230, zHuella: 701.908, maxHeight: 35.322, area: 330.5 },
      { district: 'Villa de Vallecas', kind: 'matched', id3d: 10053844, longitude: -3.610835, latitude: 40.3712359, shapeZ: 636.040, zHuella: 630.993, maxHeight: 5.047, area: 54.7 },
      { district: 'Villa de Vallecas', kind: 'matched', id3d: 10144150, longitude: -3.6114139, latitude: 40.3691492, shapeZ: 662.450, zHuella: 630.607, maxHeight: 31.843, area: 204.5 },
      { district: 'Latina', kind: 'matched', id3d: 10023836, longitude: -3.7486992, latitude: 40.4015762, shapeZ: 639.820, zHuella: 636.033, maxHeight: 6.027, area: 57.3 },
      { district: 'Latina', kind: 'matched', id3d: 10023643, longitude: -3.750192, latitude: 40.4003237, shapeZ: 664.150, zHuella: 641.143, maxHeight: 23.007, area: 218.7 },
    ];
    const source = createIgnMdt02Source({ maxCachedTiles: 32 });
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
    const matched = samples.filter(sample => sample.kind === 'matched' &&
      Number.isFinite(sample.estimatedHeightResidual));
    const residuals = matched.map(sample => Math.abs(sample.estimatedHeightResidual));
    const matchedResidualMaxAbs = residuals.length ? Math.max(...residuals) : null;
    const matchedResidualMeanAbs = residuals.length
      ? residuals.reduce((sum, value) => sum + value, 0) / residuals.length
      : null;
    return {
      source: 'IGN MDT02 live WCS',
      controls: samples,
      matchedAlignment: {
        count: matched.length,
        maxAbsResidualMeters: matchedResidualMaxAbs,
        meanAbsResidualMeters: matchedResidualMeanAbs,
        thresholdMeters: 4.0,
      },
    };
  });
  console.log(JSON.stringify({ result, pageErrors: errors }, null, 2));
  if (errors.length || result.controls.length !== 40 ||
      result.controls.some(x => x.status !== 'SAMPLED' || !Number.isFinite(x.terrainEllipsoidalHeight))) {
    throw new Error('No se pudieron muestrear los cuarenta controles de edificios contra el WCS real');
  }
  if (result.matchedAlignment.count !== 20 ||
      !Number.isFinite(result.matchedAlignment.maxAbsResidualMeters) ||
      result.matchedAlignment.maxAbsResidualMeters > result.matchedAlignment.thresholdMeters) {
    throw new Error('La diferencia absoluta entre ALTURA municipal y MDT02 supera 4 m en los controles emparejados: ' +
      JSON.stringify(result.matchedAlignment));
  }
} finally {
  await browser.close();
  server.close();
}
