import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const root = process.cwd();
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.asc': 'text/plain; charset=utf-8',
};
const server = createServer(async (req, res) => {
  try {
    const pathname = new URL(req.url, 'http://127.0.0.1:4174').pathname;
    const filename = path.resolve(root, '.' + decodeURIComponent(pathname));
    if (!filename.startsWith(root + path.sep)) {
      res.writeHead(403).end();
      return;
    }
    const info = await stat(filename);
    if (!info.isFile()) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'content-type': mime[path.extname(filename)] || 'application/octet-stream' });
    res.end(await readFile(filename));
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise(resolve => server.listen(4174, '127.0.0.1', resolve));
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('http://127.0.0.1:4174/index.html');
  const result = await page.evaluate(async () => {
    const { createIgnMdt02Source } = await import('./src/geo/ign-mdt02-source.js');
    const { parseEsriAsciiGrid } = await import('./src/geo/egm08-rednap.js');
    const { toCesiumEllipsoidalHeight } = await import('./src/geo/height-datum.js');

    const longitudeDegrees = -3.70379;
    const latitudeDegrees = 40.41678;
    const source = createIgnMdt02Source({ maxCachedTiles: 2 });
    const sample = await source.sampleGeographic(longitudeDegrees, latitudeDegrees);

    const geoidResponse = await fetch('./data/geodesia/EGM08_REDNAP.asc');
    if (!geoidResponse.ok) throw new Error('No se pudo cargar la rejilla geoidal local');
    const geoidGrid = parseEsriAsciiGrid(await geoidResponse.text());
    const converted = toCesiumEllipsoidalHeight({
      height: sample.orthometricHeight,
      verticalDatum: sample.verticalDatum,
      longitudeDegrees,
      latitudeDegrees,
      geoidGrid,
    });

    return {
      source: sample.source,
      tile: { easting: sample.tileEasting, northing: sample.tileNorthing },
      horizontalCrs: sample.horizontalCrs,
      verticalDatum: sample.verticalDatum,
      verticalDatumEvidence: sample.verticalDatumEvidence.status,
      resolutionMetres: sample.resolutionMetres,
      orthometricHeight: sample.orthometricHeight,
      geoidUndulation: converted.geoidUndulation,
      ellipsoidalHeight: converted.ellipsoidalHeight,
      geoidDimensions: [geoidGrid.ncols, geoidGrid.nrows],
    };
  });
  console.log(JSON.stringify({ result, pageErrors: errors }, null, 2));
  if (errors.length || !Number.isFinite(result.orthometricHeight) ||
      !Number.isFinite(result.ellipsoidalHeight) ||
      Math.abs(result.geoidUndulation - 51.1116802) > 0.0015 ||
      result.resolutionMetres !== 2 ||
      result.verticalDatum !== 'ORTHOMETRIC_EGM08_REDNAP') {
    throw new Error('Integración WCS + EGM08 no superó las comprobaciones');
  }
} finally {
  await browser.close();
  server.close();
}
