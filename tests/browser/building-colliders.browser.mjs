import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
import { chromium } from 'playwright';

const root = resolve(process.cwd());
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.asc': 'text/plain; charset=utf-8',
};
const server = createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    const file = resolve(root, '.' + pathname);
    if (file !== root && !file.startsWith(root + sep)) return res.writeHead(403).end();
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
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));

  const tileset = {
    asset: { version: '1.0' },
    geometricError: 1000,
    root: {
      boundingVolume: { region: [-3.80, 40.30, -3.60, 40.50, 0, 1200] },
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
  await page.route('https://servicios.idee.es/wcs-inspire/mdt**', async route => {
    const url = new URL(route.request().url());
    const subsets = url.searchParams.getAll('subset');
    const east = Number(subsets[0].match(/x\(([-0-9.]+)/)[1]);
    const north = Number(subsets[1].match(/y\(([-0-9.]+)/)[1]);
    const row = Array(500).fill('650.123').join(' ');
    const asc = 'ncols 500\nnrows 500\nxllcorner ' + east + '\nyllcorner ' + north +
      '\ncellsize 2\nNODATA_value -999\n' + Array(500).fill(row).join('\n') + '\n';
    const body = '--wcs\r\nContent-Type: application/asc\r\nContent-Description: coverage data\r\n\r\n' +
      asc + '\r\n--wcs--\r\n';
    await route.fulfill({ status: 200, headers: { 'content-type': 'multipart/related; boundary=wcs' }, body });
  });

  // Spawn: -3.70345, 40.41695 -> EPSG:25830 440320.2844, 4474273.7954.
  // A synthetic 20 m building surrounds the spawn so every attempted step hits it.
  const x0 = 44031028, y0 = 447426380, x1 = 44033028, y1 = 447428380;
  const ring = [x0, y0, x1 - x0, 0, 0, y1 - y0, x0 - x1, 0, 0, y0 - y1];
  const tilePayload = {
    version: 2,
    crs: 'EPSG:25830',
    tileSizeMetres: 1000,
    tile: '440_4474',
    features: [[777001, 0, 66000, [x0, y0, x1, y1], [ring]]],
  };
  const tileGzip = gzipSync(Buffer.from(JSON.stringify(tilePayload)));
  const packManifest = {
    version: 2,
    packFormat: 'MDCOLV2',
    crs: 'EPSG:25830',
    tileSizeMetres: 1000,
    fallbackMarginMeters: 4,
    counts: { matchedBuildingIds: 0, missingHeightFootprints: 1, fallbackHeightFootprints: 1 },
    tiles: [{ tile: '440_4474', featureCount: 1, offset: 0, length: tileGzip.length }],
  };
  const manifestBytes = Buffer.from(JSON.stringify(packManifest));
  const packHeader = Buffer.alloc(12);
  Buffer.from([0x4d, 0x44, 0x43, 0x4f, 0x4c, 0x56, 0x32, 0x00]).copy(packHeader);
  packHeader.writeUInt32LE(manifestBytes.length, 8);
  const packBytes = Buffer.concat([packHeader, manifestBytes, tileGzip]);
  await page.route('**/data/buildings/colliders-v2.pack', route => route.fulfill({
    status: 200,
    contentType: 'application/octet-stream',
    body: packBytes,
  }));

  await page.goto(
    'http://127.0.0.1:' + address.port + '/index.html?test=1&collisions=1',
    { waitUntil: 'domcontentloaded', timeout: 120000 },
  );
  await page.waitForFunction(
    () => window.MadridAbiertoNext?.version === '0.9' &&
      window.MadridAbiertoNext.getPlayer() !== null &&
      window.MadridAbiertoNext.getBuildingCollidersState()?.loadedTileCount === 1,
    null,
    { timeout: 90000 },
  );
  const before = await page.evaluate(() => window.MadridAbiertoNext.getPlayer());
  await page.keyboard.down('w');
  await page.waitForTimeout(350);
  await page.keyboard.up('w');
  const after = await page.evaluate(() => window.MadridAbiertoNext.getPlayer());
  const colliderState = await page.evaluate(() => window.MadridAbiertoNext.getBuildingCollidersState());

  assert.ok(Math.abs(after.lat - before.lat) < 1e-10, 'la huella debe impedir el avance del personaje');
  assert.ok(Math.abs(after.lon - before.lon) < 1e-10, 'la huella debe impedir el desplazamiento lateral no solicitado');
  assert.equal(after.speed, 0, 'la velocidad debe quedar a cero al chocar');
  assert.equal(colliderState.loadedTileCount, 1, 'la tesela de colisión debe permanecer cargada');
  assert.deepEqual(errors, [], 'no debe haber excepciones JavaScript no controladas');
  await page.close();

  // Fail-closed: if the user explicitly enables colliders but the manifest
  // is unavailable, the player must not move without collision coverage.
  const missingPage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const missingErrors = [];
  missingPage.on('pageerror', error => missingErrors.push(error.message));
  await missingPage.route('https://tiles-eu1.arcgis.com/**', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify(tileset),
  }));
  await missingPage.route('https://tile.openstreetmap.org/**', route => route.fulfill({
    status: 200, contentType: 'image/png', body: blankPng,
  }));
  await missingPage.route('https://servicios.idee.es/wcs-inspire/mdt**', async route => {
    const url = new URL(route.request().url());
    const subsets = url.searchParams.getAll('subset');
    const east = Number(subsets[0].match(/x\(([-0-9.]+)/)[1]);
    const north = Number(subsets[1].match(/y\(([-0-9.]+)/)[1]);
    const row = Array(500).fill('650.123').join(' ');
    const asc = 'ncols 500\nnrows 500\nxllcorner ' + east + '\nyllcorner ' + north +
      '\ncellsize 2\nNODATA_value -999\n' + Array(500).fill(row).join('\n') + '\n';
    const body = '--wcs\r\nContent-Type: application/asc\r\nContent-Description: coverage data\r\n\r\n' +
      asc + '\r\n--wcs--\r\n';
    await route.fulfill({ status: 200, headers: { 'content-type': 'multipart/related; boundary=wcs' }, body });
  });
  await missingPage.route('**/data/buildings/colliders-v2.pack', route => route.fulfill({
    status: 404, contentType: 'text/plain', body: 'collider manifest unavailable',
  }));
  await missingPage.goto(
    'http://127.0.0.1:' + address.port + '/index.html?test=1&collisions=1',
    { waitUntil: 'domcontentloaded', timeout: 120000 },
  );
  await missingPage.waitForFunction(
    () => window.MadridAbiertoNext?.getPlayer() !== null &&
      window.MadridAbiertoNext.getBuildingCollidersState()?.unavailable === true,
    null,
    { timeout: 90000 },
  );
  const missingBefore = await missingPage.evaluate(() => window.MadridAbiertoNext.getPlayer());
  await missingPage.keyboard.down('w');
  await missingPage.waitForTimeout(300);
  await missingPage.keyboard.up('w');
  const missingAfter = await missingPage.evaluate(() => window.MadridAbiertoNext.getPlayer());
  assert.ok(Math.abs(missingAfter.lat - missingBefore.lat) < 1e-10,
    'sin manifiesto de colisión, el movimiento debe permanecer bloqueado');
  assert.ok(Math.abs(missingAfter.lon - missingBefore.lon) < 1e-10,
    'sin manifiesto de colisión, el desplazamiento lateral debe permanecer bloqueado');
  assert.equal(missingAfter.speed, 0, 'la velocidad debe seguir a cero sin cobertura');
  assert.deepEqual(missingErrors, [], 'la ausencia del manifiesto debe gestionarse sin excepciones');
  await missingPage.close();

  process.stdout.write('BUILDING COLLIDERS BROWSER PASS: fallback topZ-terreno bloquea el movimiento y manifiesto ausente aplica fail-closed.\n');
} finally {
  await browser.close();
  await new Promise(resolveClose => server.close(resolveClose));
}
