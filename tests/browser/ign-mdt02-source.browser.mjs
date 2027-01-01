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
    const { sampleProjectedHeight } = await import('./src/geo/ign-mdt02-source.js');
    const { serializeTerrainTile, deserializeTerrainTile } = await import('./src/geo/terrain-tile-codec.js');
    const { createTerrainTileStore } = await import('./src/geo/terrain-tile-store.js');
    const { createIgnMdt02Installer } = await import('./src/geo/ign-mdt02-installer.js');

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

    const tile = await source.fetchTile(sample.tileEasting, sample.tileNorthing);
    const serialized = await serializeTerrainTile(tile.grid);
    const store = await createTerrainTileStore();
    const tileId = sample.tileEasting + '_' + sample.tileNorthing;
    await store.put(tileId, serialized);
    const restoredBytes = await store.get(tileId);
    if (!restoredBytes) throw new Error('No se pudo recuperar la tesela desde almacenamiento local');
    const restoredGrid = await deserializeTerrainTile(restoredBytes);
    const restoredHeight = sampleProjectedHeight(restoredGrid, sample.easting, sample.northing);
    const storedCount = await store.count();
    await store.delete(tileId);
    const remainingCount = await store.count();

    const manifestResponse = await fetch('./data/terrain/ign-mdt02-madrid-tiles.json');
    if (!manifestResponse.ok) throw new Error('No se pudo cargar el manifiesto municipal');
    const fullManifest = await manifestResponse.json();
    const selectedTiles = [
      fullManifest.tiles[0],
      fullManifest.tiles[Math.floor(fullManifest.tiles.length / 2)],
      fullManifest.tiles[fullManifest.tiles.length - 1],
    ];
    const installManifest = {
      ...fullManifest,
      tileCount: selectedTiles.length,
      tiles: selectedTiles,
      terrain: { ...fullManifest.terrain, estimatedTotalBytes: selectedTiles.length * 350000 },
    };
    const installSource = createIgnMdt02Source({ maxCachedTiles: 4 });
    const installer = createIgnMdt02Installer({
      manifest: installManifest,
      store,
      source: installSource,
      storageInfo: async () => ({ persisted: true, availableBytes: 10000000 }),
      safetyMarginBytes: 0,
      maxConcurrent: 2,
      maxRetries: 1,
    });
    const installReport = await installer.install();
    const installedTileIds = await store.keys();
    const installedTile = await deserializeTerrainTile(await store.get(selectedTiles[0].id));
    const installedTileCount = await store.count();
    for (const id of selectedTiles.map(tile => tile.id)) await store.delete(id);

    const idbFallback = await createTerrainTileStore({
      storage: { getDirectory: async () => { throw new Error('OPFS deshabilitado para prueba de fallback'); } },
      indexedDBRef: indexedDB,
    });
    await idbFallback.put(tileId, serialized);
    const fallbackBytes = await idbFallback.get(tileId);
    const fallbackGrid = await deserializeTerrainTile(fallbackBytes);
    const fallbackHeight = sampleProjectedHeight(fallbackGrid, sample.easting, sample.northing);
    await idbFallback.delete(tileId);
    idbFallback.close?.();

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
      persistence: { backend: store.backend, storedBytes: serialized.length, restoredHeight, storedCount, remainingCount, indexedDbBackend: idbFallback.backend, fallbackHeight },
      installer: { complete: installReport.complete, total: installReport.total, downloaded: installReport.downloaded, skipped: installReport.skipped, failed: installReport.failed, bytesStored: installReport.bytesStored, selectedIds: selectedTiles.map(tile => tile.id), installedTileCount, installedTileIds, firstTileCells: installedTile.values.length },
    };
  });
  console.log(JSON.stringify({ result, pageErrors: errors }, null, 2));
  if (errors.length || !Number.isFinite(result.orthometricHeight) ||
      !Number.isFinite(result.ellipsoidalHeight) ||
      !Number.isFinite(result.persistence.restoredHeight) ||
      !Number.isFinite(result.persistence.fallbackHeight) ||
      Math.abs(result.persistence.restoredHeight - result.orthometricHeight) > 0.005 ||
      Math.abs(result.persistence.fallbackHeight - result.orthometricHeight) > 0.005 ||
      result.persistence.storedCount !== 1 || result.persistence.remainingCount !== 0 ||
      result.persistence.indexedDbBackend !== 'IndexedDB' ||
      !result.installer.complete || result.installer.total !== 3 ||
      result.installer.downloaded !== 3 || result.installer.failed !== 0 ||
      result.installer.installedTileCount !== 3 || result.installer.firstTileCells !== 250000 ||
      Math.abs(result.geoidUndulation - 51.1116802) > 0.0015 ||
      result.resolutionMetres !== 2 ||
      result.verticalDatum !== 'ORTHOMETRIC_EGM08_REDNAP') {
    throw new Error('Integración WCS + EGM08 no superó las comprobaciones');
  }
} finally {
  await browser.close();
  server.close();
}
