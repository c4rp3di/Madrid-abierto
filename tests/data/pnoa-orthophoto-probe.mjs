import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { PNG } from 'pngjs';

const endpoint = 'https://www.ign.es/wms-inspire/pnoa-ma';
const outputDir = 'artifacts/pnoa-orthophoto';
await mkdir(outputDir, { recursive: true });

async function fetchWithTimeout(url, timeoutMs = 45000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try { return await fetch(url, { signal: controller.signal, headers: { 'User-Agent': 'Madrid-Abierto-Next-PNOA-validation/1.0' } }); }
  finally { clearTimeout(timer); }
}

const capabilitiesUrl = new URL(endpoint);
capabilitiesUrl.search = new URLSearchParams({ SERVICE: 'WMS', REQUEST: 'GetCapabilities', VERSION: '1.3.0' }).toString();
const capabilitiesResponse = await fetchWithTimeout(capabilitiesUrl);
assert.equal(capabilitiesResponse.status, 200, 'PNOA WMS GetCapabilities no responde HTTP 200');
const capabilities = await capabilitiesResponse.text();
assert.match(capabilities, /WMS_Capabilities|WMT_MS_Capabilities/i, 'Respuesta no parece XML de capacidades WMS');

const layerNames = [...capabilities.matchAll(/<Name>\s*([^<]+?)\s*<\/Name>/g)]
  .map(match => match[1].trim())
  .filter(name => name && !/^WMS$/i.test(name));
const layer = layerNames.find(name => /pnoa|ortho|ortofoto/i.test(name)) || layerNames[0];
assert.ok(layer, 'No se encontró ninguna capa WMS con nombre');
console.log(JSON.stringify({ capabilitiesStatus: capabilitiesResponse.status, layerNames, selectedLayer: layer }));

function mercator(lon, lat) {
  const radius = 6378137;
  const x = radius * lon * Math.PI / 180;
  const y = radius * Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360));
  return [x, y];
}

const sites = [
  { id: 'centro', district: 'Centro', lon: -3.703763, lat: 40.4163404 },
  { id: 'hortaleza', district: 'Hortaleza', lon: -3.6497852, lat: 40.4698897 },
  { id: 'fuencarral', district: 'Fuencarral-El Pardo', lon: -3.7169428, lat: 40.4899219 },
];
const reports = [];
for (const site of sites) {
  const [x, y] = mercator(site.lon, site.lat);
  const half = 64; // 128 m / 512 px = 25 cm/px, close to the published Madrid PNOA GSD.
  const params = new URLSearchParams({
    SERVICE: 'WMS', REQUEST: 'GetMap', VERSION: '1.3.0',
    LAYERS: layer, STYLES: '', CRS: 'EPSG:3857',
    BBOX: [x-half, y-half, x+half, y+half].join(','),
    WIDTH: '512', HEIGHT: '512', FORMAT: 'image/png', TRANSPARENT: 'false',
  });
  const url = endpoint + '?' + params.toString();
  const response = await fetchWithTimeout(url);
  const bytes = Buffer.from(await response.arrayBuffer());
  assert.equal(response.status, 200, site.id + ': GetMap no responde HTTP 200');
  assert.match(response.headers.get('content-type') || '', /image\/png/i, site.id + ': respuesta no es PNG');
  assert.ok(bytes.length > 10000, site.id + ': imagen demasiado pequeña o vacía');
  const png = PNG.sync.read(bytes);
  assert.equal(png.width, 512);
  assert.equal(png.height, 512);
  let alphaPixels = 0, lumaSum = 0;
  const colors = new Set();
  for (let i = 0; i < png.data.length; i += 4) {
    const [r, g, b, a] = png.data.subarray(i, i + 4);
    if (a > 240) alphaPixels++;
    lumaSum += 0.2126*r + 0.7152*g + 0.0722*b;
    if (colors.size < 10000) colors.add((r << 16) | (g << 8) | b);
  }
  const pixels = png.width * png.height;
  const report = {
    ...site, status: response.status, layer, contentType: response.headers.get('content-type'),
    bytes: bytes.length, width: png.width, height: png.height,
    groundSampleDistanceMeters: 128/512,
    opaquePixelRatio: alphaPixels/pixels, uniqueRgbSamples: colors.size,
    meanLuminance: lumaSum/pixels,
  };
  assert.ok(report.opaquePixelRatio > 0.98, site.id + ': demasiados píxeles transparentes');
  assert.ok(report.uniqueRgbSamples > 64, site.id + ': imagen parece vacía o de color plano');
  assert.ok(report.meanLuminance > 5 && report.meanLuminance < 250, site.id + ': luminancia anómala');
  await writeFile(outputDir + '/' + site.id + '.png', bytes);
  reports.push(report);
  console.log(JSON.stringify(report));
}
await writeFile(outputDir + '/report.json', JSON.stringify({
  source: endpoint, service: 'PNOA Máxima Actualidad WMS', layer, sampleCount: reports.length,
  note: 'Las imágenes son muestras diagnósticas de ortofoto, no texturas incorporadas al juego.',
  reports,
}, null, 2));
console.log('PNOA ORTHOPHOTO PROBE PASS: 3 distritos, 512x512, 25 cm/pixel solicitado; artefactos guardados.');
