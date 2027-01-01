import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseEsriAsciiGrid, sampleGeoidUndulation,
  orthometricToEllipsoidal, ellipsoidalToOrthometric, convertOrthometricAt,
} from '../src/geo/egm08-rednap.js';

const centerGrid = `ncols 3
nrows 3
xllcenter 0
yllcenter 0
cellsize 1
NODATA_value -999
30 40 50
20 30 40
10 20 30`;
const close=(a,b,eps=1e-10)=>assert.ok(Math.abs(a-b)<=eps,`${a} != ${b}`);

test('parsea ASC con coordenadas de centro y orden norte-sur',()=>{
  const grid=parseEsriAsciiGrid(centerGrid);
  assert.equal(grid.ncols,3); assert.equal(grid.nrows,3);
  close(grid.westCenter,0); close(grid.northCenter,2);
  close(sampleGeoidUndulation(grid,0,2),30);
  close(sampleGeoidUndulation(grid,2,0),30);
});

test('parsea ASC con coordenadas corner y desplaza al centro de celda',()=>{
  const source=`ncols 2
nrows 2
xllcorner 10
yllcorner 20
cellsize 2
NODATA_value -999
4 6
2 4`;
  const grid=parseEsriAsciiGrid(source);
  close(grid.westCenter,11); close(grid.northCenter,23);
  close(sampleGeoidUndulation(grid,11,23),4);
});

test('interpola bilinealmente el valor geoidal',()=>{
  const grid=parseEsriAsciiGrid(centerGrid);
  close(sampleGeoidUndulation(grid,.5,1.5),30);
  close(sampleGeoidUndulation(grid,1,1),30);
});

test('devuelve null fuera de la cobertura de la rejilla',()=>{
  const grid=parseEsriAsciiGrid(centerGrid);
  assert.equal(sampleGeoidUndulation(grid,-.01,1),null);
  assert.equal(sampleGeoidUndulation(grid,1,2.01),null);
});

test('rechaza interpolación si una de las cuatro celdas es NODATA',()=>{
  const grid=parseEsriAsciiGrid(centerGrid.replace('30 40 50','30 -999 50'));
  assert.equal(sampleGeoidUndulation(grid,.5,1.5),null);
});

test('aplica la convención h = H + N con el signo correcto',()=>{
  close(orthometricToEllipsoidal(650,51.111),701.111);
});

test('aplica la conversión inversa H = h - N',()=>{
  close(ellipsoidalToOrthometric(701.111,51.111),650);
});

test('convierte una altura ortométrica en el punto consultado',()=>{
  const grid=parseEsriAsciiGrid(centerGrid);
  const result=convertOrthometricAt(grid,650,1,1);
  assert.deepEqual(result,{orthometricHeight:650,geoidUndulation:30,ellipsoidalHeight:680});
  assert.equal(convertOrthometricAt(grid,650,4,4),null);
});

test('rechaza cabeceras incompletas, mixtas o valores mal formados',()=>{
  assert.throws(()=>parseEsriAsciiGrid('ncols 2\n2 3'),TypeError);
  assert.throws(()=>parseEsriAsciiGrid(centerGrid.replace('xllcenter 0','xllcenter 0\nxllcorner 0')),TypeError);
  assert.throws(()=>parseEsriAsciiGrid(centerGrid.replace('30 40 50','30 xx 50')),TypeError);
});

test('rechaza recuento de celdas incorrecto y alturas no finitas',()=>{
  assert.throws(()=>parseEsriAsciiGrid(centerGrid.replace('10 20 30','10 20')),RangeError);
  assert.throws(()=>orthometricToEllipsoidal(NaN,1),TypeError);
  assert.throws(()=>ellipsoidalToOrthometric(1,Infinity),TypeError);
});
