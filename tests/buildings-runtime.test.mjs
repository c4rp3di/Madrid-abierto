import test from 'node:test';
import assert from 'node:assert/strict';
import { createBuildingsRuntime, MADRID_I3S_SCENE_LAYER_URL } from '../src/game/buildings-runtime.js';

function event(){const listeners=[];return {addEventListener(fn){listeners.push(fn)},fire(value){for(const fn of listeners)fn(value)}}}

test('creates the I3S layer with the local EGM96 geoid adapter and records tile events',async()=>{
 const added=[];
 const grid={columns:2,rows:2,cellSizeDegrees:.25,westCellCenterLongitude:-180,northCellCenterLatitude:90,scale:.01,values:new Int16Array([1,2,3,4])};
 const tileLoad=event(),tileVisible=event(),tileUnload=event(),tileFailed=event();
 const tileset={tileLoad,tileVisible,tileUnload,tileFailed};
 const provider={
  data:{name:'MODELADO_3D_MADRID',heightModelInfo:{vertCRS:'EGM96_height'},spatialReference:{vcsWkid:5773},fullExtent:{xmin:-3.8,xmax:-3.5}},
  layers:[{_data:{name:'MODELADO_3D_MADRID'},_tileset:tileset}],
  _geoidDataList:[{}],
 };
 let call;
 class TestEllipsoid { constructor(x,y,z){ this.maximumRadius=Math.max(x,y,z); } }
 class TestGeographicProjection { constructor(ellipsoid){ this._ellipsoid=ellipsoid; this._semimajorAxis=ellipsoid.maximumRadius; } project(c){ return {x:c.longitude*this._semimajorAxis,y:c.latitude*this._semimajorAxis,z:c.height??0}; } }
 const Cesium={Ellipsoid:TestEllipsoid,GeographicProjection:TestGeographicProjection,I3SDataProvider:{fromUrl:async(url,options)=>{call={url,options};return provider}}};
 const runtime=await createBuildingsRuntime({
  Cesium,viewer:{scene:{primitives:{add(value){added.push(value);return value},remove(){}}}},
  gridLoader:async()=>grid,
 });
 assert.equal(call.url,MADRID_I3S_SCENE_LAYER_URL);
 assert.equal(added[0],provider);
 assert.equal(call.options.geoidTiledTerrainProvider._lodCount,0);
 assert.equal(call.options.cesium3dTilesetOptions.maximumScreenSpaceError,24);
 assert.equal(runtime.getState().status,'ready');
 assert.equal(runtime.getState().verticalCrs,'EGM96_height');
 assert.equal(runtime.getState().verticalCrsWkid,5773);
 assert.equal(runtime.getState().geoidTileCount,1);
 tileLoad.fire();tileVisible.fire();tileUnload.fire();tileFailed.fire({message:'test failure'});
 const state=runtime.getState();
 assert.equal(state.tilesLoaded,1);
 assert.equal(state.tilesVisible,1);
 assert.equal(state.tilesUnloaded,1);
 assert.equal(state.tilesFailed,1);
 assert.deepEqual(state.errors,['test failure']);
});

test('rejects unsupported Cesium and reports failed geoid initialization',async()=>{
 await assert.rejects(createBuildingsRuntime({Cesium:{},viewer:{scene:{primitives:{add(){}}}}}),/I3SDataProvider/);
 await assert.rejects(createBuildingsRuntime({
  Cesium:{I3SDataProvider:{fromUrl:async()=>{throw new Error('scene unavailable')}}},
  viewer:{scene:{primitives:{add(){},remove(){}}}},
  gridLoader:async()=>{throw new Error('geoid unavailable')},
 }),/geoid unavailable/);
});
