import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTerrainMeshGeometry } from '../src/geo/terrain-mesh.js';

function fixture(values = [10,11,12,13,14,15,16,17,18]) {
  return {
    ncols: 3, nrows: 3, cellSize: 2,
    westCenter: 1001, northCenter: 2005,
    noDataValue: -999,
    values: Float64Array.from(values),
  };
}

const geoidGrid = { values: Float64Array.from([51]) };

test('genera malla ECEF con alturas elipsoidales H+N y triángulos orientados', () => {
  const calls = [];
  const mesh = buildTerrainMeshGeometry({
    grid: fixture(),
    geoidGrid,
    tileEasting: 1000,
    tileNorthing: 2000,
    stride: 1,
    geographicFromUtm: (easting,northing) => ({
      longitudeDegrees: easting / 100000,
      latitudeDegrees: northing / 100000,
    }),
    geoidSampler: () => 51,
    cartesianFromDegrees: (lon,lat,height) => {
      calls.push({lon,lat,height});
      return {x:lon,y:lat,z:height};
    },
  });
  assert.equal(mesh.width,3);
  assert.equal(mesh.height,3);
  assert.equal(mesh.vertexCount,9);
  assert.equal(mesh.triangleCount,8);
  assert.equal(mesh.positions[2],61);
  assert.deepEqual(Array.from(mesh.indices.slice(0,6)),[0,3,1,1,3,4]);
  assert.equal(calls[0].height,61);
  assert.equal(mesh.verticalDatum,'ELLIPSOIDAL_WGS84');
  assert.equal(mesh.sourceVerticalDatum,'ORTHOMETRIC_EGM08_REDNAP');
});

test('stride 2 reduce la malla y conserva el último borde de la tesela', () => {
  const grid = {
    ncols:5,nrows:5,cellSize:2,westCenter:1001,northCenter:2009,
    noDataValue:null,values:Float64Array.from({length:25},(_,i)=>600+i/10),
  };
  const mesh = buildTerrainMeshGeometry({
    grid,geoidGrid,tileEasting:1000,tileNorthing:2000,stride:2,
    geographicFromUtm:(e,n)=>({longitudeDegrees:e/100000,latitudeDegrees:n/100000}),
    geoidSampler:()=>50,
    cartesianFromDegrees:(lon,lat,h)=>({x:lon,y:lat,z:h}),
  });
  assert.equal(mesh.width,3);
  assert.equal(mesh.height,3);
  assert.equal(mesh.vertexCount,9);
  assert.equal(mesh.triangleCount,8);
});

test('omite celdas con NODATA y rechaza teselas sin triángulos válidos', () => {
  const values = [10,11,12,13,14, -999,16,17,18,19,20,21,22,23,24,25];
  const mesh = buildTerrainMeshGeometry({
    grid:{ncols:4,nrows:4,cellSize:2,westCenter:1001,northCenter:2007,noDataValue:-999,values:Float64Array.from(values)},geoidGrid,tileEasting:1000,tileNorthing:2000,stride:1,
    geographicFromUtm:(e,n)=>({longitudeDegrees:e/100000,latitudeDegrees:n/100000}),
    geoidSampler:()=>51,
    cartesianFromDegrees:(lon,lat,h)=>({x:lon,y:lat,z:h}),
  });
  assert.equal(mesh.vertexCount,15);
  assert.equal(mesh.triangleCount,10);
  assert.throws(() => buildTerrainMeshGeometry({
    grid:{...fixture([-999,-999,-999,-999,-999,-999,-999,-999,-999])},
    geoidGrid,tileEasting:1000,tileNorthing:2000,stride:1,
    geographicFromUtm:(e,n)=>({longitudeDegrees:e/100000,latitudeDegrees:n/100000}),
    geoidSampler:()=>51,
    cartesianFromDegrees:(lon,lat,h)=>({x:lon,y:lat,z:h}),
  }),/triangulables/);
});
