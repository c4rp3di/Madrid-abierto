import { createServer } from 'node:http';
import { chromium } from 'playwright';

const url = 'https://servicios.idee.es/wcs-inspire/mdt?service=WCS&version=2.0.1&request=GetCoverage&coverageId=Elevacion25830_2&subset=x%28440000%2C440100%29&subset=y%284474000%2C4474100%29&scaleSize=x%2850%29&scaleSize=y%2850%29&format=application%2Fasc';
const server = createServer((_req, res) => {
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end('<!doctype html><meta charset="utf-8"><title>WCS CORS test</title>');
});
await new Promise(resolve => server.listen(4173, '127.0.0.1', resolve));
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  await page.goto('http://127.0.0.1:4173/');
  const result = await page.evaluate(async target => {
    try {
      const response = await fetch(target);
      const body = await response.text();
      return {
        ok: response.ok,
        status: response.status,
        contentType: response.headers.get('content-type'),
        bytes: body.length,
        hasAsciiGrid: /ncols\\s+50/i.test(body),
        preview: body.slice(0, 100),
      };
    } catch (error) {
      return { error: String(error) };
    }
  }, url);
  console.log(JSON.stringify(result, null, 2));
  if (result.error || !result.ok || !result.hasAsciiGrid) {
    throw new Error('El WCS IGN no se puede consumir desde navegador: ' + JSON.stringify(result));
  }
} finally {
  await browser.close();
  server.close();
}
