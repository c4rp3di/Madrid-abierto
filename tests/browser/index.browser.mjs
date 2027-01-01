import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { chromium } from 'playwright';

const root=resolve(process.cwd());
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.asc':'text/plain; charset=utf-8'};
const server=createServer(async(req,res)=>{
  try{
    const pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
    const file=resolve(root,'.'+pathname);
    if(file!==root && !file.startsWith(root+sep)){res.writeHead(403);res.end();return}
    const body=await readFile(file);
    res.writeHead(200,{'content-type':mime[extname(file)]||'application/octet-stream','cache-control':'no-store'});
    res.end(body);
  }catch{res.writeHead(404);res.end('Not found')}
});
await new Promise(resolveListen=>server.listen(0,'127.0.0.1',resolveListen));
const address=server.address();
const browser=await chromium.launch({headless:true});
try{
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  const pageErrors=[];
  page.on('pageerror',error=>pageErrors.push(error.message));
  const tileset={
    asset:{version:'1.0'},
    geometricError:1000,
    root:{
      boundingVolume:{region:[-3.80,40.30,-3.60,40.50,0,1200]},
      geometricError:1000,
      refine:'REPLACE',
      children:[]
    }
  };
  const blankPng=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL+nwAAAABJRU5ErkJggg==','base64');
  await page.route('https://tiles-eu1.arcgis.com/**',route=>route.fulfill({
    status:200,contentType:'application/json',body:JSON.stringify(tileset)
  }));
  await page.route('https://tile.openstreetmap.org/**',route=>route.fulfill({
    status:200,contentType:'image/png',body:blankPng
  }));
  await page.route('https://servicios.idee.es/wcs-inspire/mdt**',async route=>{
    const url=new URL(route.request().url());
    const subsets=url.searchParams.getAll('subset');
    const east=Number(subsets[0].match(/x\\(([-0-9.]+)/)[1]);
    const north=Number(subsets[1].match(/y\\(([-0-9.]+)/)[1]);
    const row=Array(500).fill('650.123').join(' ');
    const asc='ncols 500\\nnrows 500\\nxllcorner '+east+'\\nyllcorner '+north+'\\ncellsize 2\\nNODATA_value -999\\n'+Array(500).fill(row).join('\\n')+'\\n';
    const body='--wcs\\r\\nContent-Type: application/asc\\r\\nContent-Description: coverage data\\r\\n\\r\\n'+asc+'\\r\\n--wcs--\\r\\n';
    await route.fulfill({status:200,headers:{'content-type':'multipart/related; boundary=wcs'},body});
  });
  await page.goto('http://127.0.0.1:'+address.port+'/index.html?test=1',{waitUntil:'domcontentloaded',timeout:120000});
  await page.waitForFunction(()=>window.MadridAbiertoNext?.version==='0.9',null,{timeout:90000});
  await page.waitForFunction(()=>window.MadridAbiertoNext.getPlayer()!==null,null,{timeout:90000});
  assert.equal(await page.locator('#state').textContent().then(x=>x.includes('Personaje listo')),true,'el personaje debe inicializarse');
  assert.equal(await page.locator('#pad button[data-move]').count(),4,'debe mostrar cuatro controles direccionales');

  const terrainState=await page.evaluate(()=>window.MadridAbiertoNext.getTerrainState());
  assert.equal(terrainState.ready,true,'el runtime de terreno debe inicializarse');
  assert.equal(terrainState.activeTileCount,1,'debe cargar una tesela de terreno en modo de prueba');
  const spawn=await page.evaluate(()=>window.MadridAbiertoNext.getPlayer());
  assert.ok(spawn.height>700&&spawn.height<710,'el jugador debe usar altura elipsoidal derivada del MDT y EGM08');
  assert.ok(Math.abs(spawn.shadowHeight-spawn.height-0.03)<0.02,'la sombra debe quedar a la altura del suelo');
  const groundSamplesBeforeReset=await page.evaluate(()=>window.MadridAbiertoNext.getGroundSampleCount());
  await page.locator('#home').click();
  await page.waitForFunction(before=>window.MadridAbiertoNext.getGroundSampleCount()>before,groundSamplesBeforeReset,{timeout:10000});

  const before=await page.evaluate(()=>window.MadridAbiertoNext.getPlayer());
  await page.keyboard.down('w');
  await page.waitForTimeout(350);
  await page.keyboard.up('w');
  const after=await page.evaluate(()=>window.MadridAbiertoNext.getPlayer());
  assert.ok(after.lat>before.lat,'W debe desplazar al personaje hacia el norte');

  const right=page.locator('#pad button[data-move="right"]');
  const rect=await right.boundingBox();
  assert.ok(rect,'el botón derecho debe estar visible');
  await page.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2);
  await page.mouse.down();
  assert.equal((await page.evaluate(()=>window.MadridAbiertoNext.getInputState())).right,true,'el botón derecho debe activar el desplazamiento lateral');
  await page.mouse.up();
  assert.equal((await page.evaluate(()=>window.MadridAbiertoNext.getInputState())).right,false,'soltar el botón debe liberar el desplazamiento lateral');

  const canvas=page.locator('#cesiumContainer canvas').first();
  const box=await canvas.boundingBox();
  assert.ok(box,'Cesium debe crear un canvas WebGL');
  const cameraBefore=await page.evaluate(()=>window.MadridAbiertoNext.getCameraState());
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
  await page.mouse.down();
  await page.mouse.move(box.x+box.width/2+45,box.y+box.height/2+8,{steps:4});
  await page.mouse.up();
  const cameraAfter=await page.evaluate(()=>window.MadridAbiertoNext.getCameraState());
  assert.notEqual(cameraAfter.yaw,cameraBefore.yaw,'arrastrar el canvas debe rotar la cámara');

  const headingBefore=after.heading;
  await page.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2); await page.mouse.down(); await page.waitForTimeout(300); await page.mouse.up();
  const headingAfter=await page.evaluate(()=>window.MadridAbiertoNext.getPlayer().heading);
  assert.notEqual(headingAfter,headingBefore,'el desplazamiento lateral debe orientar al avatar hacia el movimiento');
  assert.deepEqual(pageErrors,[],'no debe haber excepciones JavaScript no controladas');
  const filePage=await browser.newPage();
  await filePage.route('**/*',async route=>{
    const protocol=new URL(route.request().url()).protocol;
    if(protocol==='http:'||protocol==='https:') await route.abort();
    else await route.continue();
  });
  await filePage.goto('file://' + resolve(root,'index.html'),{waitUntil:'domcontentloaded',timeout:10000});
  await filePage.waitForFunction(()=>document.querySelector('#protocolWarning')?.hidden===false,null,{timeout:5000});
  assert.match(await filePage.locator('#protocolWarning').textContent(),/HTTP o HTTPS/);
  await filePage.close();
  process.stdout.write('INDEX v0.9 BROWSER PASS: Cesium, tilesets simulados, WCS MDT02 simulado con CORS, geoide EGM08 local, terreno ECEF renderizado, personaje a altura elipsoidal, sombra, reinicio, movimiento, drag-look, aviso file:// y consola limpia.\n');
}finally{
  await browser.close();
  await new Promise(resolveClose=>server.close(resolveClose));
}
