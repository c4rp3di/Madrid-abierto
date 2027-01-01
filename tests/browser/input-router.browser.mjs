import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const root=resolve(process.cwd());
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8'};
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
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:'+address.port+'/tests/browser/input-router.html');
  await page.waitForFunction(()=>!!window.__inputTest);
  const state=()=>page.evaluate(()=>window.__inputTest.state());
  await page.keyboard.down('w');
  assert.equal((await state()).forward,true,'W debe activar avance');
  await page.keyboard.up('w');
  assert.equal((await state()).forward,false,'keyup debe liberar avance');

  await page.keyboard.down('w');
  await page.evaluate(()=>window.__inputTest.pointer(11,'pointerdown','#forward'));
  await page.keyboard.up('w');
  assert.equal((await state()).forward,true,'soltar teclado no debe cancelar el botón aún pulsado');
  await page.evaluate(()=>window.__inputTest.pointer(11,'pointerup','#forward'));
  assert.equal((await state()).forward,false,'pointerup debe liberar avance');

  await page.evaluate(()=>{
    window.__inputTest.pointer(21,'pointerdown','#right');
    window.__inputTest.pointer(22,'pointerdown','#right');
    window.__inputTest.pointer(21,'pointerup','#right');
  });
  assert.equal((await state()).right,true,'un segundo puntero debe mantener la dirección activa');
  await page.evaluate(()=>window.__inputTest.pointer(22,'pointercancel','#right'));
  assert.equal((await state()).right,false,'pointercancel del último puntero debe liberar dirección');

  await page.evaluate(()=>window.__inputTest.pointer(31,'pointerdown','#run'));
  assert.equal((await state()).run,true,'pointerdown debe activar correr');
  await page.evaluate(()=>window.__inputTest.pointer(31,'lostpointercapture','#run'));
  assert.equal((await state()).run,false,'lostpointercapture debe liberar correr');

  assert.deepEqual(errors,[],'no debe haber errores JavaScript en el navegador');
  process.stdout.write('BROWSER PASS: teclado, combinación teclado+táctil, multitáctil, cancelación, carrera y consola limpia.\n');
}finally{
  await browser.close();
  await new Promise(resolveClose=>server.close(resolveClose));
}
