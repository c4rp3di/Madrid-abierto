import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(process.cwd());
const packPath = process.argv[2];
assert.ok(packPath, 'se requiere data/buildings/colliders-v2.pack');
const packBytes = await readFile(packPath);
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.asc': 'text/plain; charset=utf-8',
};
const server = createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    const file = resolve(root, '.' + pathname);
    if (file !== root && !file.startsWith(root + sep)) return res.writeHead(403).end();
    if (pathname === '/data/buildings/colliders-v2.pack') {
      res.writeHead(200, { 'content-type': 'application/octet-stream', 'cache-control': 'no-store' });
      return res.end(packBytes);
    }
    res.writeHead(200, {
      'content-type': mime[extname(file)] || 'application/octet-stream',
      'cache-control': 'no-store',
    });
    res.end(await readFile(file));
  } catch {
    res.writeHead(404).end('Not found');
  }
});
await new Promise(resolveListen => server.listen(0, '127.0.0.1', resolveListen));
const address = server.address();
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 412, height: 915 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  page.setDefaultTimeout(120000);
  const errors = [];
  const wcsSamples = [];
  page.on('pageerror', error => errors.push(error.message));

  const tileset = {
    asset: { version: '1.0' },
    geometricError: 1000,
    root: {
      boundingVolume: { region: [-3.80, 40.30, -3.60, 40.60, 0, 1200] },
      geometricError: 1000,
      refine: 'REPLACE',
      children: [],
    },
  };
  const blankPng = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL+nwAAAABJRU5ErkJggg==',
    'base64',
  );

  await page.route('https://tiles-eu1.arcgis.com/**', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify(tileset),
  }));
  await page.route('https://tile.openstreetmap.org/**', route => route.fulfill({
    status: 200, contentType: 'image/png', body: blankPng,
  }));
  // Proxy only the CORS headers through Playwright; the response body is fetched
  // from the real IGN WCS endpoint, never synthesized in this acceptance test.
  await page.route('https://servicios.idee.es/wcs-inspire/mdt**', async route => {
    const response = await route.fetch({ timeout: 120000 });
    const headers = { ...response.headers(), 'access-control-allow-origin': '*' };
    wcsSamples.push({ status: response.status(), url: route.request().url() });
    await route.fulfill({ response, headers });
  });

  await page.goto(
    'http://127.0.0.1:' + address.port + '/index.html?test=1&collisions=1',
    { waitUntil: 'domcontentloaded', timeout: 120000 },
  );
  await page.waitForFunction(
    () => window.MadridAbiertoNext?.version === '0.9' &&
      window.MadridAbiertoNext.getPlayer() !== null &&
      window.MadridAbiertoNext.getBuildingCollidersState()?.loadedTileCount === 1,
    null,
    { timeout: 120000 },
  );

  async function attemptControl({ id, longitude, latitude, label }) {
    const setup = await page.evaluate(async ({ longitude, latitude }) =>
      window.MadridAbiertoNext.setPlayerForTest({
        longitude, latitude, heading: Math.PI,
      }), { longitude, latitude });
    assert.equal(setup.terrain.source, 'IGN_PNOA_MDT02_2M',
      label + ': la muestra debe proceder del WCS real IGN MDT02');
    assert.ok(Number.isFinite(setup.terrain.orthometricHeight),
      label + ': cota ortométrica MDT02 finita');
    assert.ok(Number.isFinite(setup.terrain.ellipsoidalHeight),
      label + ': cota elipsoidal convertida finita');
    assert.equal(setup.colliderTile.loaded, true);

    const before = await page.evaluate(() => window.MadridAbiertoNext.getPlayer());
    await page.keyboard.down('w');
    await page.waitForTimeout(700);
    await page.keyboard.up('w');
    await page.waitForTimeout(100);
    const after = await page.evaluate(() => window.MadridAbiertoNext.getPlayer());
    const collider = await page.evaluate(() => window.MadridAbiertoNext.getBuildingCollidersState());
    const movedNorthSouth = Math.abs(after.lat - before.lat) * Math.PI / 180 * 6378137;
    process.stdout.write(JSON.stringify({ debug: label, setup, before, after, collider, movedNorthSouth }) + '\\n');
    assert.ok(movedNorthSouth < 0.8,
      label + ': el jugador no debe atravesar la huella municipal; desplazamiento=' + movedNorthSouth);
    assert.equal(after.speed, 0, label + ': la colisión debe dejar la velocidad a cero');
    assert.equal(collider.lastBlockedBuildingId, id,
      label + ': debe bloquear la huella ID_3D ' + id);
    return {
      id,
      label,
      terrainOrthometricMeters: setup.terrain.orthometricHeight,
      terrainEllipsoidalMeters: setup.terrain.ellipsoidalHeight,
      verticalDatumEvidence: setup.terrain.verticalDatumEvidence?.status,
      colliderTile: setup.colliderTile.tileKey,
      blockedBuildingId: collider.lastBlockedBuildingId,
      playerDisplacementMeters: movedNorthSouth,
      playerSpeedAfterCollision: after.speed,
    };
  }

  // Point is 0.8 m north of municipal footprint ID_3D 10076933.
  const matched = await attemptControl({
    id: 10076933,
    label: 'ALTURA_RELATIVE',
    longitude: -3.6999043613128926,
    latitude: 40.41616074607808,
  });

  // Point is 0.8 m north of the actual polygon edge at this easting for fallback footprint ID_3D 10058541; prior live WCS control showed topZ-terrain ≈ 20.04 m.
  const fallback = await attemptControl({
    id: 10058541,
    label: 'TOPZ_TERRAIN_INFERRED',
    longitude: -3.6131076989493427,
    latitude: 40.38006151220137,
  });

  assert.ok(wcsSamples.length >= 2, 'deben existir peticiones WCS reales para ambas teselas de control');
  assert.ok(wcsSamples.every(item => item.status === 200),
    'todas las peticiones WCS reales deben responder HTTP 200');
  assert.deepEqual(errors, [], 'no debe haber excepciones JavaScript no controladas');

  process.stdout.write(JSON.stringify({
    status: 'PASS',
    browser: 'Chromium mobile emulation 412x915 DPR2',
    terrainSource: 'IGN MDT02 WCS real, 2 m',
    wcsRequests: wcsSamples.length,
    wcsHttpStatuses: wcsSamples.map(item => item.status),
    packBytes: packBytes.length,
    controls: [matched, fallback],
  }, null, 2) + '\\n');
} finally {
  await browser.close();
  await new Promise(resolveClose => server.close(resolveClose));
}
