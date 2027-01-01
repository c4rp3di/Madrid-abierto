import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const root = process.cwd();
const mime = {
  '.js': 'text/javascript; charset=utf-8',
  '.asc': 'text/plain; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};
const server = createServer(async (req, res) => {
  try {
    const pathname = new URL(req.url, 'http://127.0.0.1:4175').pathname;
    if (pathname === '/terrain.html') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(`<!doctype html><meta charset="utf-8"><div id="cesiumContainer" style="width:800px;height:600px"></div><script src="https://cesium.com/downloads/cesiumjs/releases/1.148.1/Build/Cesium/Cesium.js"></script>`);
      return;
    }
    const filename = path.resolve(root, '.' + decodeURIComponent(pathname));
    if (!filename.startsWith(root + path.sep)) return res.writeHead(403).end();
    const info = await stat(filename);
    if (!info.isFile()) return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': mime[path.extname(filename)] || 'application/octet-stream' });
    res.end(await readFile(filename));
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise(resolve => server.listen(4175, '127.0.0.1', resolve));
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('http://127.0.0.1:4175/terrain.html');
  await page.waitForFunction(() => !!window.Cesium, { timeout: 30000 });
  const result = await page.evaluate(async () => {
    const Cesium = window.Cesium;
    const { createIgnMdt02Source } = await import('./src/geo/ign-mdt02-source.js');
    const { parseEsriAsciiGrid } = await import('./src/geo/egm08-rednap.js');
    const { toCesiumEllipsoidalHeight } = await import('./src/geo/height-datum.js');
    const { createTerrainMeshLayer } = await import('./src/geo/terrain-mesh-layer.js');
    const { createTerrainTileStore } = await import('./src/geo/terrain-tile-store.js');

    const lon = -3.70379, lat = 40.41678;
    const source = createIgnMdt02Source({ maxCachedTiles: 2 });
    const sample = await source.sampleGeographic(lon, lat);
    const tile = await source.fetchTile(sample.tileEasting, sample.tileNorthing);
    const geoidResponse = await fetch('./data/geodesia/EGM08_REDNAP.asc');
    if (!geoidResponse.ok) throw new Error('No se pudo cargar EGM08 local');
    const geoidGrid = parseEsriAsciiGrid(await geoidResponse.text());
    const heightConversion = toCesiumEllipsoidalHeight({
      height: sample.orthometricHeight,
      verticalDatum: sample.verticalDatum,
      longitudeDegrees: lon,
      latitudeDegrees: lat,
      geoidGrid,
    });

    const viewer = new Cesium.Viewer('cesiumContainer', {
      animation: false, timeline: false, baseLayer: false,
      geocoder: false, homeButton: false, sceneModePicker: false,
      navigationHelpButton: false, infoBox: false, selectionIndicator: false,
      fullscreenButton: false, terrainProvider: new Cesium.EllipsoidTerrainProvider(),
    });
    const store = await createTerrainTileStore();
    const layer = createTerrainMeshLayer({
      Cesium, viewer, source, store, geoidGrid,
      radiusTiles: 1, maxConcurrent: 2, centerStride: 2, neighbourStride: 4,
    });
    const first = await layer.updateAroundGeographic(lon, lat);
    const second = await layer.updateAroundGeographic(lon, lat);
    let minOrthometricHeight = Infinity, maxOrthometricHeight = -Infinity, validCells = 0;
    for (const value of tile.grid.values) {
      if (!Number.isFinite(value) || (tile.grid.noDataValue !== null && value === tile.grid.noDataValue)) continue;
      minOrthometricHeight = Math.min(minOrthometricHeight, value);
      maxOrthometricHeight = Math.max(maxOrthometricHeight, value);
      validCells++;
    }
    const result = {
      cesiumVersion: Cesium.VERSION,
      source: sample.source,
      resolutionMetres: sample.resolutionMetres,
      sample: {
        longitudeDegrees: sample.longitudeDegrees,
        latitudeDegrees: sample.latitudeDegrees,
        easting: sample.easting,
        northing: sample.northing,
        orthometricHeight: sample.orthometricHeight,
        geoidUndulation: heightConversion.geoidUndulation,
        ellipsoidalHeight: heightConversion.ellipsoidalHeight,
        sourceVerticalDatum: heightConversion.sourceVerticalDatum,
        targetVerticalDatum: heightConversion.targetVerticalDatum,
        verticalDatumEvidence: sample.verticalDatumEvidence?.status,
        tileEasting: sample.tileEasting,
        tileNorthing: sample.tileNorthing,
      },
      tile: {
        columns: tile.grid.ncols,
        rows: tile.grid.nrows,
        cellSize: tile.grid.cellSize,
        minOrthometricHeight,
        maxOrthometricHeight,
        validCells,
        noDataValue: tile.grid.noDataValue,
      },
      firstUpdate: first,
      secondUpdate: second,
      activeTileCount: layer.activeTileCount,
      activeTileIds: layer.activeTileIds,
      primitiveCount: viewer.scene.primitives.length,
      storedTileBytes: (await store.get(sample.tileEasting + '_' + sample.tileNorthing))?.length ?? 0,
    };
    layer.dispose();
    viewer.destroy();
    return result;
  });
  console.log(JSON.stringify({ result, pageErrors: errors }, null, 2));
  if (errors.length || !Number.isFinite(result.sample.orthometricHeight) || !Number.isFinite(result.sample.ellipsoidalHeight) || result.tile.validCells <= 0 || result.firstUpdate.loaded !== 9 || result.firstUpdate.failed !== 0 ||
      result.secondUpdate.reused !== 9 || result.activeTileCount !== 9 ||
      result.primitiveCount < 1 || result.storedTileBytes <= 0 || result.resolutionMetres !== 2) {
    throw new Error('La malla de terreno real no llegó a estar lista en Cesium');
  }
} finally {
  await browser.close();
  server.close();
}
