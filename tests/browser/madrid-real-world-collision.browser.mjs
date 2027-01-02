import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(process.cwd());
const packBytes = await readFile(process.argv[2] || 'data/buildings/colliders-v2.pack');
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.asc': 'text/plain; charset=utf-8' };
const server = createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    const file = resolve(root, '.' + pathname);
    if (file !== root && !file.startsWith(root + sep)) return res.writeHead(403).end();
    if (pathname === '/data/buildings/colliders-v2.pack') {
      res.writeHead(200, { 'content-type': 'application/octet-stream', 'cache-control': 'no-store' });
      return res.end(packBytes);
    }
    res.writeHead(200, { 'content-type': mime[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(await readFile(file));
  } catch {
    res.writeHead(404).end('Not found');
  }
});
await new Promise(resolveListen => server.listen(0, '127.0.0.1', resolveListen));
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  page.setDefaultTimeout(120000);
  const errors = [];
  const i3sRequests = [];
  const wcsRequests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('requestfinished', async request => {
    const response = await request.response();
    const item = { url: request.url(), status: response?.status(), bytes: Number(response?.headers()['content-length'] || 0) };
    if (request.url().includes('tiles-eu1.arcgis.com')) i3sRequests.push(item);
    if (request.url().includes('servicios.idee.es/wcs-inspire/mdt')) wcsRequests.push(item);
  });

  const blankPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL+nwAAAABJRU5ErkJggg==', 'base64');
  await page.route('https://tile.openstreetmap.org/**', route => route.fulfill({ status: 200, contentType: 'image/png', body: blankPng }));
  await page.route('https://servicios.idee.es/wcs-inspire/mdt**', async route => {
    const response = await route.fetch({ timeout: 120000 });
    await route.fulfill({ response, headers: { ...response.headers(), 'access-control-allow-origin': '*' } });
  });

  await page.goto('http://127.0.0.1:' + server.address().port + '/index.html?test=1&i3s=1&collisions=1', {
    waitUntil: 'domcontentloaded', timeout: 120000,
  });
  await page.waitForFunction(() =>
    window.MadridAbiertoNext?.version === '0.9' &&
    window.MadridAbiertoNext.getPlayer() !== null &&
    window.MadridAbiertoNext.getBuildingsState()?.status === 'ready' &&
    window.MadridAbiertoNext.getBuildingCollidersState()?.loadedTileCount === 1,
    null, { timeout: 120000 },
  );
  await page.waitForTimeout(10000);

  async function checkControl({ id, longitude, latitude, label }) {
    const visibleBefore = await page.evaluate(() => window.MadridAbiertoNext.getBuildingsState().tilesVisible);
    await page.evaluate(({ longitude, latitude }) => {
      window.MadridAbiertoNext.setCameraForTest(longitude, latitude, 850);
    }, { longitude, latitude });
    await page.waitForTimeout(4500);
    const visibleAfter = await page.evaluate(() => window.MadridAbiertoNext.getBuildingsState().tilesVisible);
    const setup = await page.evaluate(({ longitude, latitude }) =>
      window.MadridAbiertoNext.setPlayerForTest({ longitude, latitude, heading: Math.PI }),
    { longitude, latitude });
    assert.equal(setup.terrain.source, 'IGN_PNOA_MDT02_2M', label + ': MDT02 debe ser real');
    assert.equal(setup.colliderTile.loaded, true, label + ': la tesela municipal debe cargarse');
    const before = await page.evaluate(() => window.MadridAbiertoNext.getPlayer());
    await page.keyboard.down('w');
    await page.waitForFunction(() => window.MadridAbiertoNext.getInputState().forward === true, null, { timeout: 5000 });
    await page.waitForTimeout(1400);
    const inputDuring = await page.evaluate(() => window.MadridAbiertoNext.getInputState());
    await page.keyboard.up('w');
    await page.waitForTimeout(100);
    const after = await page.evaluate(() => window.MadridAbiertoNext.getPlayer());
    const state = await page.evaluate(() => ({
      collider: window.MadridAbiertoNext.getBuildingCollidersState(),
      buildings: window.MadridAbiertoNext.getBuildingsState(),
    }));
    process.stdout.write(JSON.stringify({ debug: label, before, after, inputDuring, collider: state.collider, buildings: { status: state.buildings.status, tilesVisible: state.buildings.tilesVisible, tilesFailed: state.buildings.tilesFailed } }) + '\\n');
    const displacement = Math.abs(after.lat - before.lat) * Math.PI / 180 * 6378137;
    assert.ok(displacement < 0.8, label + ': el jugador no debe atravesar la huella real; desplazamiento=' + displacement);
    assert.equal(after.speed, 0, label + ': velocidad final cero');
    assert.equal(state.collider.lastBlockedBuildingId, id, label + ': debe bloquear ID_3D ' + id);
    return {
      id, label, terrainOrthometricMeters: setup.terrain.orthometricHeight,
      tile: setup.colliderTile.tileKey, blockedBuildingId: state.collider.lastBlockedBuildingId,
      playerDisplacementMeters: displacement, playerSpeedAfterCollision: after.speed,
      i3sVisibleTiles: state.buildings.tilesVisible,
      i3sVisibleDelta: visibleAfter - visibleBefore,
    };
  }

  const matched = await checkControl({
    id: 10076933, label: 'CENTRO_ALTURA_RELATIVE',
    longitude: -3.6999043613128926, latitude: 40.41616074607808,
  });
  const fallback = await checkControl({
    id: 10058541, label: 'VALLECAS_TOPZ_INFERRED',
    longitude: -3.6131076989493427, latitude: 40.38006151220137,
  });

  const districtChecks = [];
  for (const point of [
    { district: 'Fuencarral-El Pardo', longitude: -3.768, latitude: 40.505 },
    { district: 'Hortaleza', longitude: -3.635, latitude: 40.468 },
    { district: 'Latina', longitude: -3.755, latitude: 40.395 },
  ]) {
    const visibleBefore = await page.evaluate(() => window.MadridAbiertoNext.getBuildingsState().tilesVisible);
    await page.evaluate(({ longitude, latitude }) =>
      window.MadridAbiertoNext.setCameraForTest(longitude, latitude, 850), point);
    await page.waitForTimeout(3500);
    const visibleAfter = await page.evaluate(() => window.MadridAbiertoNext.getBuildingsState().tilesVisible);
    const setup = await page.evaluate(({ longitude, latitude }) =>
      window.MadridAbiertoNext.setPlayerForTest({ longitude, latitude, heading: 0 }), point);
    const state = await page.evaluate(() => ({
      buildings: window.MadridAbiertoNext.getBuildingsState(),
      collider: window.MadridAbiertoNext.getBuildingCollidersState(),
    }));
    assert.equal(setup.terrain.source, 'IGN_PNOA_MDT02_2M', point.district + ': MDT02 real');
    assert.equal(setup.colliderTile.loaded, true, point.district + ': tesela de colisión cargada');
    assert.equal(state.buildings.status, 'ready', point.district + ': I3S sigue ready');
    assert.equal(state.buildings.tilesFailed, 0, point.district + ': no debe fallar I3S');
    districtChecks.push({
      district: point.district,
      colliderTile: setup.colliderTile.tileKey,
      i3sVisibleDelta: visibleAfter - visibleBefore,
      i3sVisibleTotal: state.buildings.tilesVisible,
    });
  }
  assert.ok(districtChecks.filter(item => item.i3sVisibleDelta > 0).length >= 2,
    'I3S debe seguir transmitiendo geometría visible en al menos dos de los tres distritos adicionales: ' + JSON.stringify(districtChecks));

  const buildings = await page.evaluate(() => window.MadridAbiertoNext.getBuildingsState());
  const geometryRequests = i3sRequests.filter(item => item.url.includes('/geometries/'));
  const nodePageRequests = i3sRequests.filter(item => item.url.includes('/nodepages/'));
  assert.equal(buildings.status, 'ready');
  assert.equal(buildings.layerCount, 1);
  assert.equal(buildings.verticalCrs, 'EGM96_height');
  assert.equal(buildings.verticalCrsWkid, 5773);
  assert.equal(buildings.tilesFailed, 0);
  assert.deepEqual(buildings.errors, []);
  assert.ok(geometryRequests.length > 0, 'I3S oficial debe transmitir geometría real');
  assert.ok(nodePageRequests.length > 0, 'I3S oficial debe transmitir node pages');
  assert.ok(wcsRequests.length >= 5 && wcsRequests.every(item => item.status === 200), 'WCS real debe responder HTTP 200 en los cinco distritos');
  assert.ok(i3sRequests.every(item => item.status >= 200 && item.status < 300), 'todas las solicitudes I3S observadas deben ser satisfactorias');
  assert.deepEqual(errors, [], 'no debe haber errores JavaScript no controlados');
  const finalColliderState = await page.evaluate(() => window.MadridAbiertoNext.getBuildingCollidersState());
  assert.ok(finalColliderState.loadedTileCount >= 5, 'el runtime debe conservar/cargar colisionadores en al menos cinco distritos');

  process.stdout.write(JSON.stringify({
    status: 'PASS',
    browser: 'Chromium mobile emulation 412x915 DPR2',
    sources: { i3s: 'Madrid MODELADO_3D_MADRID real', terrain: 'IGN MDT02 WCS real', colliders: 'MDCOLV2 municipal pack real' },
    packBytes: packBytes.length,
    i3sRequestCount: i3sRequests.length,
    i3sGeometryRequests: geometryRequests.length,
    i3sGeometryBytes: geometryRequests.reduce((sum, item) => sum + item.bytes, 0),
    i3sNodePageRequests: nodePageRequests.length,
    wcsStatuses: wcsRequests.map(item => item.status),
    controls: [matched, fallback],
    districtChecks,
    loadedColliderTiles: finalColliderState.loadedTileCount,
    pageErrors: errors,
  }, null, 2) + '\n');
} finally {
  await browser.close();
  await new Promise(resolveClose => server.close(resolveClose));
}
