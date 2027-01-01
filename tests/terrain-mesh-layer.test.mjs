import test from 'node:test';
import assert from 'node:assert/strict';
import { createTerrainMeshLayer } from '../src/geo/terrain-mesh-layer.js';
import { serializeTerrainTile } from '../src/geo/terrain-tile-codec.js';

const grid = {
  ncols:2,nrows:2,cellSize:2,westCenter:1001,northCenter:2003,
  noDataValue:null,values:Float64Array.from([650,651,652,653]),
};

function makeCesium() {
  class Geometry { constructor(options) { this.options = options; } }
  class GeometryAttribute { constructor(options) { Object.assign(this,options); } }
  class GeometryInstance { constructor(options) { Object.assign(this,options); } }
  class Primitive {
    constructor(options) { Object.assign(this,options); this.ready = true; }
  }
  class PerInstanceColorAppearance { constructor(options) { Object.assign(this,options); } }
  PerInstanceColorAppearance.FLAT_VERTEX_FORMAT = 'POSITION_ONLY';
  return {
    Geometry, GeometryAttribute, GeometryInstance, Primitive, PerInstanceColorAppearance,
    ComponentDatatype:{DOUBLE:'DOUBLE'},
    PrimitiveType:{TRIANGLES:'TRIANGLES'},
    BoundingSphere:{fromVertices:values=>({radius:values.length})},
    Color:{fromBytes:(...values)=>values},
    ColorGeometryInstanceAttribute:{fromColor:color=>({color})},
    Cartesian3:{fromDegrees:(lon,lat,height)=>({x:lon,y:lat,z:height})},
  };
}

function makeViewer() {
  const values = [];
  return {
    scene:{
      render(){},
      primitives:{
        add(value){values.push(value);return value;},
        remove(value){const i=values.indexOf(value);if(i>=0)values.splice(i,1);return i>=0;},
        get length(){return values.length;},
      },
    },
  };
}

function makeStore(initial = new Map()) {
  const values = new Map(initial);
  return {
    values,
    async get(id){return values.get(id)?.slice() ?? null;},
    async put(id,bytes){values.set(id,bytes.slice());},
  };
}

function makeLayer({store=makeStore(),source, radiusTiles=0}={}) {
  const Cesium = makeCesium();
  const viewer = makeViewer();
  const layer = createTerrainMeshLayer({
    Cesium,viewer,source,store,geoidGrid:{values:Float64Array.of(51)},
    tileSizeMetres:4,radiusTiles,maxConcurrent:2,centerStride:1,neighbourStride:1,
    projector:()=>({easting:1001,northing:2003}),
    geographicFromUtm:(e,n)=>({longitudeDegrees:e/100000,latitudeDegrees:n/100000}),
    geoidSampler:()=>51,
  });
  return {layer,viewer,store};
}

test('carga una tesela WCS, crea Primitive y reutiliza el tile en llamadas posteriores', async () => {
  let calls=0;
  const source={fetchTile:async()=>{calls++;return {grid};}};
  const {layer,viewer,store}=makeLayer({source});
  const first=await layer.updateAroundProjected(1001,2003);
  assert.equal(first.loaded,1);
  assert.equal(first.failed,0);
  assert.equal(layer.activeTileCount,1);
  assert.equal(viewer.scene.primitives.length,1);
  assert.ok(store.values.has('1000_2000'));

  const second=await layer.updateAroundProjected(1001,2003);
  assert.equal(second.reused,1);
  assert.equal(calls,1);
  assert.equal(viewer.scene.primitives.length,1);
  layer.dispose();
  assert.equal(layer.activeTileCount,0);
  assert.equal(viewer.scene.primitives.length,0);
});

test('carga tesela desde almacenamiento local sin consultar WCS', async () => {
  const bytes=await serializeTerrainTile(grid);
  const store=makeStore(new Map([['1000_2000',bytes]]));
  let calls=0;
  const source={fetchTile:async()=>{calls++;throw new Error('No debe consultar red');}};
  const {layer,viewer}=makeLayer({store,source});
  const result=await layer.updateAroundGeographic(-3.7,40.4);
  assert.equal(result.loaded,1);
  assert.equal(result.failed,0);
  assert.equal(calls,0);
  assert.equal(viewer.scene.primitives.length,1);
  layer.dispose();
});

test('informa de una tesela fallida sin crear geometría incompleta', async () => {
  const source={fetchTile:async()=>{throw new Error('HTTP 503');}};
  const {layer,viewer}=makeLayer({source});
  const result=await layer.updateAroundProjected(1001,2003);
  assert.equal(result.failed,1);
  assert.equal(result.failures[0].id,'1000_2000');
  assert.equal(layer.activeTileCount,0);
  assert.equal(viewer.scene.primitives.length,0);
  layer.dispose();
});

test('rechaza configuraciones inválidas y no permite reutilizar la capa tras dispose', async () => {
  assert.throws(()=>createTerrainMeshLayer({}),/Dependencias incompletas/);
  const {layer}=makeLayer({source:{fetchTile:async()=>({grid})}});
  layer.dispose();
  await assert.rejects(layer.updateAroundProjected(1001,2003),/cerrada/);
});
