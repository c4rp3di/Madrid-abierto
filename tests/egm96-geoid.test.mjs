import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import {
  createEgm96GeoidGridLoader,
  createEgm96GeoidTerrainProvider,
  decodeEgm96GeoidGrid,
  sampleEgm96Geoid,
} from '../src/geo/egm96-geoid.js';

function makeGrid(values) {
  const raw=Buffer.alloc(values.length*2);
  values.forEach((value,index)=>raw.writeInt16LE(value,index*2));
  return {raw,base64:gzipSync(raw,{mtime:0}).toString('base64')};
}

test('decodes the little-endian centimetre grid and interpolates bilinearly',async()=>{
  const {base64}=makeGrid([100,200,300,400]);
  const grid=await decodeEgm96GeoidGrid(base64,{columns:2,rows:2});
  assert.equal(grid.values.length,4);
  assert.equal(sampleEgm96Geoid(grid,-180,90),1);
  assert.equal(sampleEgm96Geoid(grid,-179.75,90),2);
  assert.equal(sampleEgm96Geoid(grid,-180,89.75),3);
  assert.equal(sampleEgm96Geoid(grid,-179.875,89.875),2.5);
  assert.equal(sampleEgm96Geoid(grid,180,90),1);
});

test('rejects a truncated or wrong-sized geoid asset',async()=>{
  const {base64}=makeGrid([100,200,300]);
  await assert.rejects(decodeEgm96GeoidGrid(base64,{columns:2,rows:2}),/Tamaño inesperado/);
});

test('loader memoizes concurrent requests and retries after a fetch failure',async()=>{
  const {base64}=makeGrid([100,200,300,400]);
  let calls=0;
  let fail=true;
  const loader=createEgm96GeoidGridLoader({
    url:'/grid.b64',
    expectedDimensions:{columns:2,rows:2},
    fetchImpl:async()=>{
      calls++;
      if(fail){fail=false;return {ok:false};}
      return {ok:true,text:async()=>base64};
    },
  });
  await assert.rejects(loader(),/No se pudo cargar/);
  const [a,b]=await Promise.all([loader(),loader()]);
  assert.equal(a,b);
  assert.equal(calls,2);
});

test('exposes a one-tile global adapter compatible with Cesium I3S geoid sampling',async()=>{
  const {base64}=makeGrid([100,200,300,400]);
  const grid=await decodeEgm96GeoidGrid(base64,{columns:2,rows:2});
  class TestEllipsoid { constructor(x,y,z){ this.maximumRadius=Math.max(x,y,z); } }
  class TestGeographicProjection {
    constructor(ellipsoid){ this._ellipsoid=ellipsoid; this._semimajorAxis=ellipsoid.maximumRadius; }
    project(cartographic){ return {x:cartographic.longitude*this._semimajorAxis,y:cartographic.latitude*this._semimajorAxis,z:cartographic.height??0}; }
  }
  const provider=createEgm96GeoidTerrainProvider(grid,{Ellipsoid:TestEllipsoid,GeographicProjection:TestGeographicProjection});
  assert.equal(Object.hasOwn(provider.tilingScheme._projection,'project'),false);
  assert.doesNotThrow(()=>structuredClone(provider.tilingScheme._projection));
  assert.equal(provider._lodCount,0);
  assert.deepEqual(provider.tilingScheme.positionToTileXY({longitude:0,latitude:0},0),{x:0,y:0});
  assert.deepEqual(provider.tilingScheme.tileXYToNativeRectangle(0,0,0),{west:-180,south:-90,east:180,north:90});
  const projected=provider.tilingScheme._projection.project({longitude:-3.7*Math.PI/180,latitude:40.4*Math.PI/180});
  assert.ok(Math.abs(projected.x+3.7)<1e-12);
  assert.ok(Math.abs(projected.y-40.4)<1e-12);
  const tile=await provider.requestTileGeometry(0,0,0);
  assert.equal(tile._width,2);
  assert.equal(tile._height,2);
  assert.equal(tile._structure.heightScale,0.01);
  assert.equal(tile._buffer,grid.values);
});
