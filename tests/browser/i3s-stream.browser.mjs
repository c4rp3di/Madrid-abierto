import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { chromium } from 'playwright';

const root=resolve(process.cwd());
const server=createServer(async(req,res)=>{
  try{
    const pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
    const file=resolve(root,'.'+pathname);
    if(file!==root&&!file.startsWith(root+sep)){res.writeHead(403);res.end();return}
    const body=await readFile(file);
    const extension=extname(file);const type=extension==='.html'?'text/html; charset=utf-8':extension==='.js'?'text/javascript; charset=utf-8':extension==='.json'?'application/json; charset=utf-8':extension==='.b64'?'text/plain; charset=utf-8':'application/octet-stream';res.writeHead(200,{'content-type':type,'cache-control':'no-store'});
    res.end(body);
  }catch{res.writeHead(404);res.end('Not found')}
});
await new Promise(resolveListen=>server.listen(0,'127.0.0.1',resolveListen));
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1280,height:800}});
 const pageErrors=[];
 const network=[];
 page.on('pageerror',e=>pageErrors.push(e.message));
 page.on('requestfinished',async req=>{
  if(req.url().includes('tiles-eu1.arcgis.com')) {
   const response=await req.response();
   network.push({url:req.url(),status:response?.status(),bytes:(await response?.body().catch(()=>Buffer.alloc(0)))?.length??0});
  }
 });
 await page.goto('http://127.0.0.1:'+server.address().port+'/tests/browser/i3s-stream-test.html',{waitUntil:'domcontentloaded',timeout:120000});
 await page.waitForFunction(()=>typeof Cesium!=='undefined'&&typeof Cesium.I3SDataProvider?.fromUrl==='function',null,{timeout:90000});
 const url='https://tiles-eu1.arcgis.com/UrtTdLP2PYSxwtI6/arcgis/rest/services/MODELADO_3D_MADRID/SceneServer/layers/0';
 const result=await page.evaluate(async url=>{
  const viewer=new Cesium.Viewer('cesiumContainer',{
   baseLayer:false,terrainProvider:new Cesium.EllipsoidTerrainProvider(),
   animation:false,timeline:false,baseLayerPicker:false,geocoder:false,
   homeButton:false,sceneModePicker:false,navigationHelpButton:false,
   infoBox:false,selectionIndicator:false,fullscreenButton:false,
   requestRenderMode:false,msaaSamples:1
  });
  viewer.scene.globe.show=false;
  try{
   const geoidModule=await import('/src/geo/egm96-geoid.js');
   const grid=await geoidModule.loadBundledEgm96GeoidGrid();
   const geoidProvider=geoidModule.createEgm96GeoidTerrainProvider(grid);
   const provider=await Cesium.I3SDataProvider.fromUrl(url,{
    geoidTiledTerrainProvider:geoidProvider,
    showFeatures:true,applySymbology:true,
    cesium3dTilesetOptions:{maximumScreenSpaceError:16,maximumMemoryUsage:256}
   });
   viewer.scene.primitives.add(provider);
   const center=Cesium.Rectangle.center(provider.extent);
   center.height=7000;
   viewer.camera.setView({destination:Cesium.Ellipsoid.WGS84.cartographicToCartesian(center)});
   const layers=provider.layers.map(layer=>({
    name:layer.name,id:layer.id,version:layer.version,
    geometryType:layer.geometryType,keys:Object.keys(layer).slice(0,40)
   }));
   await new Promise(resolve=>setTimeout(resolve,15000));
   viewer.scene.requestRender();
   return {
    done:true,ok:true,version:Cesium.VERSION,name:provider.name,
    extent:provider.extent?{west:Cesium.Math.toDegrees(provider.extent.west),south:Cesium.Math.toDegrees(provider.extent.south),east:Cesium.Math.toDegrees(provider.extent.east),north:Cesium.Math.toDegrees(provider.extent.north)}:null,
    layerCount:provider.layers.length,layers,
    verticalCrs:provider.data?.layers?.[0]?.heightModelInfo?.vertCRS,
    verticalCrsWkid:provider.data?.layers?.[0]?.spatialReference?.vcsWkid,
    geoidTileCount:provider._geoidDataList?.length??0,
    geoidSolMetres:geoidModule.sampleEgm96Geoid(grid,-3.70379,40.416775),
    attributeNames:provider.getAttributeNames?.(),
    primitiveCount:viewer.scene.primitives.length,
    camera:viewer.camera.positionCartographic?{longitude:Cesium.Math.toDegrees(viewer.camera.positionCartographic.longitude),latitude:Cesium.Math.toDegrees(viewer.camera.positionCartographic.latitude),height:viewer.camera.positionCartographic.height}:null,
   };
  }catch(error){return {done:true,ok:false,error:String(error),stack:error?.stack}}
 },url);
 await page.waitForTimeout(1000);
 const report={...result,network,pageErrors};
 console.log('I3S STREAM REPORT '+JSON.stringify(report));
 assert.equal(result.ok,true,'Cesium I3SDataProvider.fromUrl must load the official Madrid SceneServer');
 assert.equal(result.layerCount>0,true,'I3S provider must expose at least one layer');
 assert.equal(result.primitiveCount>0,true,'I3S provider must be added to Cesium scene');
 assert.equal(result.verticalCrs,'EGM96_height','official I3S layer must declare EGM96 vertical reference');
 assert.equal(result.verticalCrsWkid,5773,'official I3S layer must declare EPSG:5773');
 assert.equal(result.geoidTileCount,1,'local EGM96 grid must be loaded into Cesium I3S geoid pipeline');
 assert.ok(Math.abs(result.geoidSolMetres-51.8173)<0.02,'local EGM96 grid must return the verified Puerta del Sol undulation');
 assert.equal(pageErrors.length,0,'no uncaught browser errors');
 assert.equal(network.some(x=>x.status>=200&&x.status<300),true,'must fetch actual I3S resources from ArcGIS');
}finally{
 await browser.close();
 await new Promise(resolveClose=>server.close(resolveClose));
}
