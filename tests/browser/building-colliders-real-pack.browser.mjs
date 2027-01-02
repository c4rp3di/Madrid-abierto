import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(process.cwd());
const packPath = process.argv[2];
assert.ok(packPath, 'se requiere el paquete municipal real MDCOLV2');
const packBytes = await readFile(packPath);
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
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
  const page = await browser.newPage({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto('http://127.0.0.1:' + address.port + '/tests/browser/building-colliders.browser.mjs');
  const result = await page.evaluate(async () => {
    const { createBuildingCollidersRuntime } = await import('/src/game/building-colliders.js');
    let activePoint = { easting: 440620.4, northing: 4474180.95 };
    const runtime = createBuildingCollidersRuntime({
      packUrl: '/data/buildings/colliders-v2.pack',
      projection: () => activePoint,
      maxCachedTiles: 6,
    });
    const manifest = await runtime.loadManifest();
    await runtime.preloadAt(0, 0);
    const matched = runtime.testPoint(0, 0);
    activePoint = { easting: 426300.12, northing: 4489699.48 };
    await runtime.preloadAt(0, 0);
    const fallback = runtime.testPoint(0, 0, { terrainOrthometricHeight: 650.123 });
    const state = runtime.getState();
    runtime.dispose();
    return { counts: manifest.counts, tileCount: manifest.tiles.length, matched, fallback, state };
  });
  assert.equal(result.tileCount, 497, 'el manifiesto municipal debe contener 497 teselas');
  assert.equal(result.counts.footprintFeatures, 153123, 'deben estar presentes las 153.123 huellas municipales');
  assert.equal(result.counts.matchedBuildingIds, 101252, 'deben estar presentes los IDs con ALTURA enlazada en la regeneración validada');
  assert.equal(result.counts.fallbackHeightFootprints, 51871, 'deben estar presentes las huellas con altura inferida en la regeneración validada');
  assert.equal(result.matched.status, 'blocked', 'una huella municipal con ALTURA debe bloquear');
  assert.equal(result.matched.buildingId, 10076933, 'debe identificar la huella municipal de control');
  assert.equal(result.matched.heightSource, 'ALTURA_RELATIVE');
  assert.equal(result.matched.buildingHeightMeters, 2.93);
  assert.equal(result.fallback.status, 'blocked', 'una huella municipal fallback debe bloquear con MDT disponible');
  assert.equal(result.fallback.buildingId, 10148193);
  assert.equal(result.fallback.heightSource, 'TOPZ_TERRAIN_INFERRED');
  assert.ok(result.fallback.buildingHeightMeters > 1.65);
  assert.equal(result.state.loadedTileCount, 2);
  assert.equal(result.state.packBytes, packBytes.length);
  process.stdout.write(JSON.stringify({
    status: 'PASS',
    browser: 'Chromium mobile emulation 412x915 DPR2',
    packBytes: packBytes.length,
    tiles: result.tileCount,
    footprints: result.counts.footprintFeatures,
    matchedControl: result.matched,
    fallbackControl: result.fallback,
    loadedTiles: result.state.loadedTileCount,
  }, null, 2) + '\\n');
} finally {
  await browser.close();
  await new Promise(resolveClose => server.close(resolveClose));
}
