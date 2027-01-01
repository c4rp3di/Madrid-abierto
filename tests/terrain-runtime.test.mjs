import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createTerrainRuntime } from '../src/game/terrain-runtime.js';

const geoidText = await readFile(new URL('../data/geodesia/EGM08_REDNAP.asc', import.meta.url), 'utf8');
const manifest = {
  city:'Madrid',manifestVersion:1,tileCount:1,
  tiles:[{id:'440000_4474000',easting:440000,northing:4474000}],
  terrain:{estimatedTotalBytes:350000,verticalDatumEvidence:'inferred from RD 1071/2007'},
};

function dependencies({testMode=false}={}) {
  const calls={fetch:[],updates:[],installs:0,disposed:0};
  const fetchImpl=async url=>{
    calls.fetch.push(String(url));
    return String(url).endsWith('.asc')
      ? {ok:true,text:async()=>geoidText}
      : {ok:true,json:async()=>manifest};
  };
  const store={close(){calls.disposed++;}};
  const sourceFactory=()=>({
    sampleGeographic:async()=>({
      orthometricHeight:648.227,
      verticalDatum:'ORTHOMETRIC_EGM08_REDNAP',
      source:'IGN_PNOA_MDT02_2M',
    }),
  });
  const layerFactory=()=>({
    activeTileCount:1,activeTileIds:['440000_4474000'],
    updateAroundGeographic:async(lon,lat)=>{calls.updates.push([lon,lat]);return {loaded:1};},
    dispose(){calls.disposed++;},
  });
  const installerFactory=()=>({
    install:async({onProgress}={})=>{
      calls.installs++;
      onProgress?.({processed:1,total:1});
      return {complete:true,downloaded:1};
    },
  });
  const runtimePromise=createTerrainRuntime({
    Cesium:{},viewer:{},fetchImpl,testMode,
    storeFactory:async()=>store,sourceFactory,layerFactory,installerFactory,
  });
  return {calls,runtimePromise};
}

test('inicializa geoid/manifiesto, convierte altura y expone estado', async()=>{
  const {calls,runtimePromise}=dependencies();
  const runtime=await runtimePromise;
  const sample=await runtime.sampleHeight(-3.70379,40.41678);
  assert.equal(sample.orthometricHeight,648.227);
  assert.ok(Math.abs(sample.geoidUndulation-51.1116802)<0.0015);
  assert.ok(Math.abs(sample.ellipsoidalHeight-(648.227+sample.geoidUndulation))<1e-8);
  assert.equal(runtime.getState().manifestTileCount,1);
  assert.equal(runtime.getState().activeTileCount,1);
  assert.equal(calls.fetch.length,2);
  runtime.dispose();
  await assert.rejects(runtime.sampleHeight(-3.7,40.4),/cerrado/);
});

test('actualiza la capa y arranca instalación offline una sola vez', async()=>{
  const {calls,runtimePromise}=dependencies();
  const runtime=await runtimePromise;
  const update=await runtime.updateAround(-3.7,40.4);
  assert.equal(update.loaded,1);
  assert.equal(calls.updates.length,1);
  const progress=[];
  const [a,b]=await Promise.all([
    runtime.startBackgroundInstall({onProgress:s=>progress.push(s)}),
    runtime.startBackgroundInstall(),
  ]);
  assert.equal(a.complete,true);
  assert.equal(b.complete,true);
  assert.equal(calls.installs,1);
  assert.equal(progress.length,1);
  runtime.dispose();
});

test('no descarga el manifiesto completo en modo de pruebas', async()=>{
  const {calls,runtimePromise}=dependencies({testMode:true});
  const runtime=await runtimePromise;
  const result=await runtime.startBackgroundInstall();
  assert.equal(result.skipped,true);
  assert.equal(calls.installs,0);
  runtime.dispose();
});

test('rechaza inicialización si falta el geoide o el manifiesto', async()=>{
  await assert.rejects(createTerrainRuntime({
    Cesium:{},viewer:{},
    fetchImpl:async()=>({ok:false}),
    storeFactory:async()=>({}),
  }),/No se pudo cargar/);
});
