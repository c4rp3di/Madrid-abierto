import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const root=resolve(process.cwd());
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.asc':'text/plain; charset=utf-8'};
const server=createServer(async(req,res)=>{
  try{
    const pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
    const file=resolve(root,'.'+pathname);
    if(file!==root&&!file.startsWith(root+sep)){res.writeHead(403);res.end();return}
    const body=await readFile(file);
    res.writeHead(200,{'content-type':mime[extname(file)]||'application/octet-stream','cache-control':'no-store'});
    res.end(body);
  }catch{res.writeHead(404);res.end('Not found')}
});
await new Promise(resolveListen=>server.listen(0,'127.0.0.1',resolveListen));
const address=server.address();
const browser=await chromium.launch({headless:true});
try{
  const context=await browser.newContext({
    viewport:{width:412,height:915},
    deviceScaleFactor:2,
    isMobile:true,
    hasTouch:true,
  });
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const tileset={
    asset:{version:'1.0'},geometricError:1000,
    root:{boundingVolume:{region:[-3.80,40.30,-3.60,40.50,0,1200]},geometricError:1000,refine:'REPLACE',children:[]}
  };
  const blankPng=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL+nwAAAABJRU5ErkJggg==','base64');
  await page.route('https://tiles-eu1.arcgis.com/**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(tileset)}));
  await page.route('https://tile.openstreetmap.org/**',route=>route.fulfill({status:200,contentType:'image/png',body:blankPng}));
  await page.route('https://servicios.idee.es/wcs-inspire/mdt**',async route=>{
    const url=new URL(route.request().url());
    const subsets=url.searchParams.getAll('subset');
    const east=Number(subsets[0].match(/x\(([-0-9.]+)/)[1]);
    const north=Number(subsets[1].match(/y\(([-0-9.]+)/)[1]);
    const row=Array(500).fill('650.123').join(' ');
    const asc='ncols 500\nnrows 500\nxllcorner '+east+'\nyllcorner '+north+'\ncellsize 2\nNODATA_value -999\n'+Array(500).fill(row).join('\n')+'\n';
    const body='--wcs\r\nContent-Type: application/asc\r\nContent-Description: coverage data\r\n\r\n'+asc+'\r\n--wcs--\r\n';
    await route.fulfill({status:200,headers:{'content-type':'multipart/related; boundary=wcs'},body});
  });

  await page.goto('http://127.0.0.1:'+address.port+'/index.html?test=1',{waitUntil:'domcontentloaded',timeout:120000});
  await page.waitForFunction(()=>window.MadridAbiertoNext?.version==='0.9',null,{timeout:90000});
  await page.waitForFunction(()=>window.MadridAbiertoNext.getPlayer()!==null,null,{timeout:90000});

  const layout=await page.evaluate(()=>({
    width:innerWidth,height:innerHeight,scrollWidth:document.documentElement.scrollWidth,
    joy:document.querySelector('#joy').getBoundingClientRect().toJSON(),
    pad:document.querySelector('#pad').getBoundingClientRect().toJSON(),
    buttons:[...document.querySelectorAll('#pad button')].map(b=>({label:b.getAttribute('aria-label')||b.textContent,rect:b.getBoundingClientRect().toJSON()})),
  }));
  assert.equal(layout.width,412);
  assert.ok(layout.scrollWidth<=layout.width+1,'no debe existir scroll horizontal');
  assert.ok(layout.joy.width>100&&layout.joy.left>=0&&layout.joy.right<=layout.width,'el joystick debe caber en la pantalla');
  assert.ok(layout.pad.right<=layout.width&&layout.pad.width>130,'los controles direccionales deben caber en pantalla');

  await page.evaluate(()=>{window.__joyEvents=[];const joy=document.querySelector('#joy');for(const name of ['pointerdown','pointermove','pointerup','pointercancel','touchstart','touchmove','touchend'])joy.addEventListener(name,e=>window.__joyEvents.push({type:e.type,pointerType:e.pointerType??null,pointerId:e.pointerId??null,x:e.clientX??null,y:e.clientY??null}));});
  const cdp=await context.newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,configuration:'mobile'});
  const joy=layout.joy;
  const sx=joy.x+joy.width/2, sy=joy.y+joy.height/2;
  await mkdir(resolve(root,'artifacts'),{recursive:true});
  await page.screenshot({path:resolve(root,'artifacts/madrid-mobile-avatar.png'),fullPage:false});
  const before=await page.evaluate(()=>window.MadridAbiertoNext.getPlayer());
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:sx,y:sy,id:1,radiusX:2,radiusY:2,force:1}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:sx+32,y:sy,id:1,radiusX:2,radiusY:2,force:1}]});
  await page.waitForTimeout(750);
  const duringJoystick=await page.evaluate(()=>window.MadridAbiertoNext.getPlayer());
  const duringDelta={lat:duringJoystick.lat-before.lat,lon:duringJoystick.lon-before.lon};
  const joystickState=await page.evaluate(()=>window.MadridAbiertoNext.getJoystickState());
  const joyEvents=await page.evaluate(()=>window.__joyEvents);
  assert.ok(Math.abs(duringDelta.lon)>1e-7||Math.abs(duringDelta.lat)>1e-7,
    'el personaje debe desplazarse mientras el dedo sigue pulsando el joystick, antes de touchEnd: '+JSON.stringify({before,duringJoystick,joystickState,joyEvents}));
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  const afterJoystick=await page.evaluate(()=>window.MadridAbiertoNext.getPlayer());
  console.log('Joystick diagnóstico:',JSON.stringify({joystickState,joyEvents,before,duringJoystick,duringDelta,afterJoystick}));
  assert.ok(joystickState.x>0.3||joystickState.y>0.3||joystickState.y< -0.3,
    'el gesto debe activar el joystick y producir una entrada no nula');
  assert.ok(Math.abs(afterJoystick.lon-before.lon)>1e-7||Math.abs(afterJoystick.lat-before.lat)>1e-7,
    'el joystick táctil debe mover al personaje');

  const canvas=page.locator('#cesiumContainer canvas').first();
  const canvasBox=await canvas.boundingBox();
  assert.ok(canvasBox,'Cesium debe renderizar canvas en móvil');
  const releasedJoystick=await page.evaluate(()=>window.MadridAbiertoNext.getJoystickState());
  assert.equal(releasedJoystick.x,0,'al levantar el dedo se debe centrar el joystick');
  const cameraBefore=await page.evaluate(()=>window.MadridAbiertoNext.getCameraState());
  const cx=canvasBox.x+canvasBox.width*.75, cy=canvasBox.y+canvasBox.height*.45;
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:cx,y:cy,id:2,radiusX:2,radiusY:2,force:1}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:cx+45,y:cy+12,id:2,radiusX:2,radiusY:2,force:1}]});
  await page.waitForTimeout(100);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  const cameraAfter=await page.evaluate(()=>window.MadridAbiertoNext.getCameraState());
  assert.notEqual(cameraAfter.yaw,cameraBefore.yaw,'el gesto táctil debe girar la cámara');

  for(const [label,key] of [['Avanzar','forward'],['Retroceder','back'],['Desplazarse lateralmente a la izquierda','left'],['Desplazarse lateralmente a la derecha','right']]){
    const button=layout.buttons.find(b=>b.label===label);
    assert.ok(button,'debe estar disponible el control '+label);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:button.rect.x+button.rect.width/2,y:button.rect.y+button.rect.height/2,id:3,radiusX:2,radiusY:2,force:1}]});
    const active=await page.evaluate(key=>window.MadridAbiertoNext.getInputState()[key],key);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    const released=await page.evaluate(key=>window.MadridAbiertoNext.getInputState()[key],key);
    assert.equal(active,true,'el control '+label+' debe activar su entrada');
    assert.equal(released,false,'el control '+label+' debe liberar su entrada al levantar el dedo');
  }
  const runButton=page.locator('#run');
  const runBox=await runButton.boundingBox();
  assert.ok(runBox,'el botón CORRER debe estar visible');
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:runBox.x+runBox.width/2,y:runBox.y+runBox.height/2,id:4,radiusX:2,radiusY:2,force:1}]});
  const running=await page.evaluate(()=>window.MadridAbiertoNext.getInputState().run);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  const runReleased=await page.evaluate(()=>window.MadridAbiertoNext.getInputState().run);
  assert.equal(running,true,'CORRER debe activarse al mantener pulsado');
  assert.equal(runReleased,false,'CORRER debe liberarse al levantar el dedo');
  const jump=page.locator('#jump');
  const jumpBox=await jump.boundingBox();
  assert.ok(jumpBox,'el botón SALTAR debe estar visible');
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:jumpBox.x+jumpBox.width/2,y:jumpBox.y+jumpBox.height/2,id:5,radiusX:2,radiusY:2,force:1}]});
  const jumping=await page.evaluate(()=>window.MadridAbiertoNext.getJumpActive());
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  assert.equal(jumping,true,'SALTAR debe activar el salto al tocarlo');
  assert.deepEqual(errors,[],'no debe haber excepciones JavaScript en móvil');

  console.log('MOBILE CHROMIUM PASS: viewport 412×915, joystick táctil, drag-look táctil, botones direccionales, terreno local y sin overflow.');
  await context.close();
}finally{
  await browser.close();
  await new Promise(resolveClose=>server.close(resolveClose));
}
