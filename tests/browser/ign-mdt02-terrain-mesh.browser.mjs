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
      res.end(`<!doctype html><meta charset="utf-8"><div id="cesiumContainer" style="width:800px;height:600px"></div><script src="https://cesium.com/downloads/cesiumjs/releases/1.124/Build/Cesium/Cesium.js"></script>`);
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
    const { buildTerrainMeshGeometry, createCesiumTerrainPrimitive } = await import('./src/geo/terrain-mesh.js');

    const lon = -3.70379, lat = 40.41678;
    const source = createIgnMdt02Source({ maxCachedTiles: 2 });
    const sample = await source.sampleGeographic(lon, lat);
    const tile = await source.fetchTile(sample.tileEasting, sample.tileNorthing);
    const geoidResponse = await fetch('./data/geodesia/EGM08_REDNAP.asc');
    if (!geoidResponse.ok) throw new Error('No se pudo cargar EGM08 local');
    const geoidGrid = parseEsriAsciiGrid(await geoidResponse.text());

    const mesh = buildTerrainMeshGeometry({
      grid: tile.grid,
      geoidGrid,
      tileEasting: tile.tileEasting,
      tileNorthing: tile.tileNorthing,
      stride: 8,
      cartesianFromDegrees: (longitude, latitude, height) =>
        Cesium.Cartesian3.fromDegrees(longitude, latitude, height),
    });
    const viewer = new Cesium.Viewer('cesiumContainer', {
      animation: false, timeline: false, baseLayer: false,
      geocoder: false, homeButton: false, sceneModePicker: false,
      navigationHelpButton: false, infoBox: false, selectionIndicator: false,
      fullscreenButton: false, terrainProvider: new Cesium.EllipsoidTerrainProvider(),
    });
    const primitive = createCesiumTerrainPrimitive(Cesium, mesh);
    viewer.scene.primitives.add(primitive);
    viewer.scene.camera.setView({
      destination: Cesium.Cartesian3.fromDegrees(lon, lat, 1400),
      orientation: { heading: 0, pitch: Cesium.Math.toRadians(-80), roll: 0 },
    });
    const started = Date.now();
    while (!primitive.ready && Date.now() - started < 20000) {
      await new Promise(resolve => setTimeout(resolve, 25));
    }
    if (primitive.ready) viewer.scene.render();
    const result = {
      cesiumVersion: Cesium.VERSION,
      source: sample.source,
      resolutionMetres: sample.resolutionMetres,
      mesh: {
        width: mesh.width, height: mesh.height,
        vertexCount: mesh.vertexCount,
        triangleCount: mesh.triangleCount,
        minOrthometricHeight: mesh.minOrthometricHeight,
        maxOrthometricHeight: mesh.maxOrthometricHeight,
      },
      primitiveReady: primitive.ready,
      primitiveCount: viewer.scene.primitives.length,
      boundingSphereRadius: primitive.ready ? primitive._boundingSphere?.radius ?? null : null,
    };
    viewer.scene.primitives.remove(primitive);
    viewer.destroy();
    return result;
  });
  console.log(JSON.stringify({ result, pageErrors: errors }, null, 2));
  if (errors.length || !result.primitiveReady || result.mesh.vertexCount < 1000 ||
      result.mesh.triangleCount < 1000 || result.resolutionMetres !== 2) {
    throw new Error('La malla de terreno real no llegó a estar lista en Cesium');
  }
} finally {
  await browser.close();
  server.close();
}
