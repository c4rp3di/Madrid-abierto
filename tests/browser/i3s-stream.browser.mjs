import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { chromium } from 'playwright';

const root=resolve(process.cwd());
const useRealWcs=process.argv.includes('--real-wcs');
const visualVariant=process.argv.find(x=>x.startsWith('--variant='))?.split('=')[1]||'baseline';
const visualQuery=visualVariant==='normals'?'&normals=1':visualVariant==='no-symbology'?'&no-symbology=1':visualVariant==='directional-light'?'&directional-light=1':visualVariant==='normals-bright'?'&normals=1&bright-light=1':visualVariant==='normals-backface'?'&normals=1&backface-culling-off=1':visualVariant==='neutral-vertex-colors'?'&neutral-vertex-colors=1':visualVariant==='neutral-black-only'?'&neutral-black-only=1':'';
const server=createServer(async(req,res)=>{
  try{
    const pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
    const file=resolve(root,'.'+pathname);
    if(file!==root&&!file.startsWith(root+sep)){res.writeHead(403);res.end();return}
    const body=await readFile(file);
    const extension=extname(file);
    const type=extension==='.html'?'text/html; charset=utf-8':extension==='.js'?'text/javascript; charset=utf-8':extension==='.json'?'application/json; charset=utf-8':extension==='.b64'?'text/plain; charset=utf-8':'application/octet-stream';
    res.writeHead(200,{'content-type':type,'cache-control':'no-store'});
    res.end(body);
  }catch{res.writeHead(404);res.end('Not found')}
});
await new Promise(resolveListen=>server.listen(0,'127.0.0.1',resolveListen));
const browser=await chromium.launch({headless:true});
try{
 const context=await browser.newContext({
  viewport:{width:412,height:915},deviceScaleFactor:2,isMobile:true,hasTouch:true
 });
 const page=await context.newPage();
 const pageErrors=[];
 const network=[];
 const terrainNetwork=[];
 page.on('pageerror',e=>pageErrors.push(e.message));
 page.on('requestfinished',async req=>{
  const response=await req.response();
  const entry={url:req.url(),status:response?.status(),contentLength:Number(response?.headers()['content-length']||0)};
  if(req.url().includes('tiles-eu1.arcgis.com')) network.push(entry);
  if(req.url().includes('servicios.idee.es/wcs-inspire/mdt')) terrainNetwork.push(entry);
 });
 const blankPng=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL+nwAAAABJRU5ErkJggg==','base64');
 await page.route('https://tile.openstreetmap.org/**',route=>route.fulfill({status:200,contentType:'image/png',body:blankPng}));
 if(!useRealWcs){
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
 }
 await page.goto('http://127.0.0.1:'+server.address().port+'/index.html?test=1&i3s=1'+visualQuery,{waitUntil:'domcontentloaded',timeout:120000});
 await page.waitForFunction(()=>window.MadridAbiertoNext?.version==='0.9'&&window.MadridAbiertoNext.getBuildingsState?.().status==='ready',null,{timeout:120000});
 await page.waitForFunction(()=>window.MadridAbiertoNext.getPlayer()!==null,null,{timeout:120000});
 await page.waitForTimeout(12000);
 await mkdir(resolve(root,'artifacts'),{recursive:true});
 const districtChecks=[];
 for(const point of [
  {district:'Centro',lon:-3.70345,lat:40.41695},
  {district:'Fuencarral-El Pardo',lon:-3.768,lat:40.505},
  {district:'Hortaleza',lon:-3.635,lat:40.468},
  {district:'Villa de Vallecas',lon:-3.615,lat:40.375},
  {district:'Latina',lon:-3.755,lat:40.395}
 ]){
  const before=await page.evaluate(()=>window.MadridAbiertoNext.getBuildingsState().tilesVisible);
  const reposition=await page.evaluate(p=>window.MadridAbiertoNext.setPlayerForTest({longitude:p.lon,latitude:p.lat}),point);
  await page.evaluate(p=>window.MadridAbiertoNext.setCameraForTest(p.lon,p.lat,1500),point);
  await page.waitForTimeout(6500);
  await page.screenshot({path:resolve(root,'artifacts/madrid-i3s-'+visualVariant+'-'+point.district.toLowerCase().replace(/[^a-z0-9]+/g,'-')+'.png'),fullPage:false});
  const after=await page.evaluate(()=>window.MadridAbiertoNext.getBuildingsState().tilesVisible);
  const terrain=await page.evaluate(()=>window.MadridAbiertoNext.getTerrainState());
  districtChecks.push({...point,terrainActiveTiles:terrain.activeTileCount??null,terrainReady:terrain.ready??false,visibleEventsDelta:after-before,tilesVisibleTotal:after,playerGround:reposition?.terrain?.ellipsoidalHeight??null});
 }
 const metadataResponse=await context.request.get('https://tiles-eu1.arcgis.com/UrtTdLP2PYSxwtI6/arcgis/rest/services/MODELADO_3D_MADRID/SceneServer/layers/0?f=pjson',{timeout:30000});
 let layerMetadata={httpStatus:metadataResponse.status()};
 if(metadataResponse.ok()){
  const meta=await metadataResponse.json();
  const symbolLayer=meta.drawingInfo?.renderer?.symbol?.symbolLayers?.[0]??null;
  const definitions=meta.store?.geometryDefinitions??meta.geometryDefinitions??null;
  layerMetadata={
   httpStatus:metadataResponse.status(),
   version:meta.version??null,
   layerType:meta.layerType??null,
   geometryType:meta.geometryType??null,
   rendererType:meta.drawingInfo?.renderer?.type??null,
   symbolLayerType:symbolLayer?.type??null,
   material:symbolLayer?.material??null,
   edges:symbolLayer?.edges??null,
   storeKeys:Object.keys(meta.store??{}),
   storeNormalReferenceFrame:meta.store?.normalReferenceFrame??null,
   storeVertexCRS:meta.store?.vertexCRS??null,
   storeIndexCRS:meta.store?.indexCRS??null,
   storeRootNode:meta.store?.rootNode??null,
   defaultGeometrySchema:meta.store?.defaultGeometrySchema??null,
   geometryDefinitionKeys:Array.isArray(definitions)?[...new Set(definitions.flatMap(d=>Object.keys(d??{})))]:Object.keys(definitions??{}),
   geometryDefinitionsPreview:Array.isArray(definitions)?definitions.slice(0,3).map(d=>({topology:d.topology??null,geometryBuffers:Array.isArray(d.geometryBuffers)?d.geometryBuffers.map(g=>({offset:g.offset??null,position:g.position??null,normal:g.normal??null,uv0:g.uv0??null,color:g.color??null,compressedAttributes:g.compressedAttributes??null})):null})):null,
   spatialReference:meta.spatialReference??null,
   heightModelInfo:meta.heightModelInfo??null,
   extent:meta.fullExtent??null
  };
 }
 const rootNodeResponse=await context.request.get('https://tiles-eu1.arcgis.com/UrtTdLP2PYSxwtI6/arcgis/rest/services/MODELADO_3D_MADRID/SceneServer/layers/0/nodes/root?f=pjson',{timeout:30000});
 let rootNodeMetadata={httpStatus:rootNodeResponse.status()};
 if(rootNodeResponse.ok()){
  const node=await rootNodeResponse.json();
  rootNodeMetadata={
   httpStatus:rootNodeResponse.status(),
   keys:Object.keys(node),
   id:node.id??null,
   level:node.level??null,
   lodSelection:node.lodSelection??null,
   childrenCount:Array.isArray(node.children)?node.children.length:0,
   childrenPreview:Array.isArray(node.children)?node.children.slice(0,3):null,
   geometryDataCount:Array.isArray(node.geometryData)?node.geometryData.length:0,
   geometryDataPreview:Array.isArray(node.geometryData)?node.geometryData.slice(0,3):null,
   featureDataCount:Array.isArray(node.featureData)?node.featureData.length:0,
   mesh:node.mesh??null,
   resources:node.resources??null
  };
 }
 const geometryResourceResults=await Promise.all(['0','105','213'].map(async id=>{
  const nodeUrl='https://tiles-eu1.arcgis.com/UrtTdLP2PYSxwtI6/arcgis/rest/services/MODELADO_3D_MADRID/SceneServer/layers/0/nodes/'+id+'/';
  const entries=[{kind:'geometry',path:'./geometries/0'},{kind:'shared',path:'./shared'}];
  const results=await Promise.all(entries.map(async entry=>{
   try{
    const resourceUrl=new URL(entry.path,nodeUrl).href;
    const response=await context.request.get(resourceUrl,{timeout:30000});
    const bytes=await response.body();
    const head=Array.from(bytes.slice(0,32));
    let json=null;
    let geometryBinarySummary=null;
    if(entry.kind==='geometry' && bytes.length>=8){
     const vertexCount=bytes.readUInt32LE(0),featureCount=bytes.readUInt32LE(4);
     const positionOffset=8,positionBytes=vertexCount*12;
     const normalOffset=positionOffset+positionBytes,normalBytes=vertexCount*12;
     const uvOffset=normalOffset+normalBytes,uvBytes=vertexCount*8;
     const colorOffset=uvOffset+uvBytes,colorBytes=vertexCount*4;
     const featureOffset=colorOffset+colorBytes,featureBytes=featureCount*16;
     const expectedBytes=featureOffset+featureBytes;
     const positionsMin=[Infinity,Infinity,Infinity],positionsMax=[-Infinity,-Infinity,-Infinity];
     let normalLengthMin=Infinity,normalLengthMax=0,normalLengthSum=0;
     const colorCounts=new Map();
     for(let v=0;v<vertexCount;v++){
      for(let c=0;c<3;c++){
       const value=bytes.readFloatLE(positionOffset+v*12+c*4);
       if(Number.isFinite(value)){positionsMin[c]=Math.min(positionsMin[c],value);positionsMax[c]=Math.max(positionsMax[c],value)}
      }
      const nx=bytes.readFloatLE(normalOffset+v*12),ny=bytes.readFloatLE(normalOffset+v*12+4),nz=bytes.readFloatLE(normalOffset+v*12+8);
      const length=Math.hypot(nx,ny,nz);
      normalLengthMin=Math.min(normalLengthMin,length);normalLengthMax=Math.max(normalLengthMax,length);normalLengthSum+=length;
      const color=[bytes[colorOffset+v*4],bytes[colorOffset+v*4+1],bytes[colorOffset+v*4+2],bytes[colorOffset+v*4+3]].join(',');
      colorCounts.set(color,(colorCounts.get(color)||0)+1);
     }
     geometryBinarySummary={vertexCount,featureCount,expectedBytes,actualBytes:bytes.length,byteLayoutMatches:expectedBytes===bytes.length,attributeOffsets:{position:positionOffset,normal:normalOffset,uv0:uvOffset,color:colorOffset,featureAttributes:featureOffset},positionMin:positionsMin,positionMax:positionsMax,normalLength:{min:normalLengthMin,max:normalLengthMax,mean:normalLengthSum/vertexCount},distinctVertexColors:colorCounts.size,mostCommonVertexColors:[...colorCounts.entries()].sort((a,b)=>b[1]-a[1]).slice(0,12)};
    }
    if((response.headers()['content-type']||'').includes('json')){try{json=JSON.parse(bytes.toString('utf8'))}catch{}}
    return {kind:entry.kind,url:resourceUrl,httpStatus:response.status(),contentType:response.headers()['content-type']||null,contentLength:bytes.length,first32Bytes:head,geometryBinarySummary,jsonKeys:json?Object.keys(json):null,jsonPreview:json?JSON.stringify(json).slice(0,1800):null};
   }catch(error){return {kind:entry.kind,error:String(error?.message||error)}}
  }));
  return {id,resources:results};
 }));
 const childNodeResults=await Promise.all(['0','105','213'].map(async id=>{
  const url='https://tiles-eu1.arcgis.com/UrtTdLP2PYSxwtI6/arcgis/rest/services/MODELADO_3D_MADRID/SceneServer/layers/0/nodes/'+id+'?f=pjson';
  try{
   const response=await context.request.get(url,{timeout:30000});
   if(!response.ok()) return {id,httpStatus:response.status()};
   const node=await response.json();
   return {id,httpStatus:response.status(),keys:Object.keys(node),level:node.level??null,sharedResource:node.sharedResource??null,geometryData:node.geometryData??null,childrenCount:Array.isArray(node.children)?node.children.length:0,childrenPreview:Array.isArray(node.children)?node.children.slice(0,2):null};
  }catch(error){return {id,error:String(error?.message||error)}}
 }));
 const report=await page.evaluate(()=>window.MadridAbiertoNext.report());
 const geometryRequests=network.filter(x=>x.url.includes('/geometries/'));
 const nodePageRequests=network.filter(x=>x.url.includes('/nodepages/'));
 const output={
  version:report.version,
  visualVariant,
  layerMetadata,
  rootNodeMetadata,
  childNodeResults,
  geometryResourceResults,
  buildings:report.buildings,
  player:report.gameplay.player,
  terrain:report.terrain,
  geometryRequestCount:geometryRequests.length,
  geometryBytes:geometryRequests.reduce((sum,x)=>sum+x.contentLength,0),
  nodePageRequestCount:nodePageRequests.length,
  nonSuccessRequests:network.filter(x=>x.status<200||x.status>=300),
  terrainRequests:terrainNetwork,
  realWcs:useRealWcs,
  pageErrors,
  webgl:report.webgl,
  totals:report.totals,
  camera:report.camera,
  districtChecks,
  viewport:await page.evaluate(()=>({width:innerWidth,height:innerHeight,dpr:devicePixelRatio}))
 };
 console.log('MADRID I3S INTEGRATION REPORT '+JSON.stringify(output));
 assert.equal(report.buildings.status,'ready');
 assert.equal(report.buildings.layerCount,1);
 assert.equal(report.buildings.verticalCrs,'EGM96_height');
 assert.equal(report.buildings.verticalCrsWkid,5773);
 assert.equal(report.buildings.geoidTileCount,1);
 assert.equal(report.buildings.tilesFailed,0,'I3S geoid worker conversion must not fail any tiles: '+JSON.stringify(report.buildings.errors));
 assert.deepEqual(report.buildings.errors,[],'I3S geoid worker conversion must remain error-free');
 assert.ok(report.gameplay.ready,'player should start after I3S is attached');
 assert.ok(output.webgl?.supported,'Cesium must create a WebGL context');
 assert.ok(output.totals?.frames>0,'Cesium must render frames in the mobile viewport');
 assert.ok(report.buildings.tilesVisible>0,'I3S buildings must become visible in the scene');
 assert.ok(report.camera?.height>=1490,'diagnostic camera override must remain elevated above the player: '+JSON.stringify(report.camera));
 assert.ok(districtChecks.filter(x=>x.visibleEventsDelta>0).length>=3,'I3S should stream visible buildings in at least 3 sampled Madrid districts: '+JSON.stringify(districtChecks));
 assert.ok(geometryRequests.length>0,'I3S must stream actual building geometry');
 assert.ok(nodePageRequests.length>0,'I3S must stream node pages');
 assert.equal(output.nonSuccessRequests.length,0,'all observed I3S requests should succeed');
 assert.deepEqual(pageErrors,[],'no uncaught browser errors');
 assert.equal(output.viewport.width,412);
 if(useRealWcs){
  assert.ok(terrainNetwork.length>0,'integrated run must request the live IGN WCS');
  assert.equal(terrainNetwork.filter(x=>x.status<200||x.status>=300).length,0,'live WCS requests should succeed');
  assert.ok(report.terrain?.ready&&report.terrain.activeTileCount>0,'real MDT02 terrain must initialize with at least one active tile');
  assert.ok(Number.isFinite(report.gameplay.player?.groundHeight),'player must receive a real ellipsoidal ground height');
 }
}finally{
 await browser.close();
 await new Promise(resolveClose=>server.close(resolveClose));
}
