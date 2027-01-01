import test from 'node:test';
import assert from 'node:assert/strict';
import { parseEsriAsciiGrid } from '../src/geo/egm08-rednap.js';
import { HEIGHT_DATUM, toCesiumEllipsoidalHeight } from '../src/geo/height-datum.js';

const grid = parseEsriAsciiGrid(`ncols 3
nrows 3
xllcenter -4
yllcenter 40
cellsize 1
NODATA_value -999
51 51 51
51 51 51
51 51 51`);

test('pasa alturas WGS84 elipsoidales sin aplicar corrección', () => {
  assert.deepEqual(
    toCesiumEllipsoidalHeight({
      height: 712.25,
      verticalDatum: HEIGHT_DATUM.ELLIPSOIDAL_WGS84,
    }),
    {
      ellipsoidalHeight: 712.25,
      sourceVerticalDatum: HEIGHT_DATUM.ELLIPSOIDAL_WGS84,
      targetVerticalDatum: HEIGHT_DATUM.ELLIPSOIDAL_WGS84,
      geoidUndulation: null,
    },
  );
});

test('convierte REDNAP con N muestreada y signo h = H + N', () => {
  const result = toCesiumEllipsoidalHeight({
    height: 650,
    verticalDatum: HEIGHT_DATUM.ORTHOMETRIC_EGM08_REDNAP,
    longitudeDegrees: -3,
    latitudeDegrees: 41,
    geoidGrid: grid,
  });
  assert.equal(result.ellipsoidalHeight, 701);
  assert.equal(result.geoidUndulation, 51);
  assert.equal(result.targetVerticalDatum, HEIGHT_DATUM.ELLIPSOIDAL_WGS84);
});

test('rechaza datum ausente o UNDECLARED', () => {
  for (const verticalDatum of [undefined, null, '', HEIGHT_DATUM.UNDECLARED]) {
    assert.throws(
      () => toCesiumEllipsoidalHeight({ height: 650, verticalDatum }),
      /Datum vertical no declarado/,
    );
  }
});

test('rechaza datums desconocidos sin aproximaciones', () => {
  assert.throws(
    () => toCesiumEllipsoidalHeight({ height: 650, verticalDatum: 'EPSG:25830' }),
    /Datum vertical no soportado/,
  );
});

test('rechaza REDNAP si falta la rejilla oficial', () => {
  assert.throws(
    () => toCesiumEllipsoidalHeight({
      height: 650,
      verticalDatum: HEIGHT_DATUM.ORTHOMETRIC_EGM08_REDNAP,
      longitudeDegrees: -3,
      latitudeDegrees: 41,
    }),
    /rejilla EGM08-REDNAP oficial/,
  );
});

test('rechaza posiciones fuera de cobertura o con NODATA', () => {
  assert.throws(
    () => toCesiumEllipsoidalHeight({
      height: 650,
      verticalDatum: HEIGHT_DATUM.ORTHOMETRIC_EGM08_REDNAP,
      longitudeDegrees: 5,
      latitudeDegrees: 41,
      geoidGrid: grid,
    }),
    /fuera de la rejilla/,
  );
});

test('rechaza coordenadas ausentes para la conversión REDNAP', () => {
  assert.throws(
    () => toCesiumEllipsoidalHeight({
      height: 650,
      verticalDatum: HEIGHT_DATUM.ORTHOMETRIC_EGM08_REDNAP,
      geoidGrid: grid,
    }),
    /longitud y latitud/,
  );
});
