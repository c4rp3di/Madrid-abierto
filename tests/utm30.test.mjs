import test from 'node:test';
import assert from 'node:assert/strict';
import { geographicToUtm30, utm30ToGeographic } from '../src/geo/utm30.js';

const controls = [
  { lon: -3.772128250, lat: 40.394083056, east: 434471.490005, north: 4471784.219699 },
  { lon: -3.763620194, lat: 40.399783056, east: 435199.018676, north: 4472410.645074 },
  { lon: -3.723435028, lat: 40.437310167, east: 438643.273694, north: 4476547.459954 },
];

test('transformación ETRS89 geográfica a EPSG:25830 coincide con controles pyproj', () => {
  for (const p of controls) {
    const actual = geographicToUtm30(p.lon, p.lat);
    assert.ok(Math.abs(actual.easting - p.east) < 0.01, JSON.stringify(actual));
    assert.ok(Math.abs(actual.northing - p.north) < 0.01, JSON.stringify(actual));
    assert.equal(actual.epsg, 25830);
  }
});

test('transformación inversa UTM30 recupera coordenadas geográficas', () => {
  for (const p of controls) {
    const projected = geographicToUtm30(p.lon, p.lat);
    const actual = utm30ToGeographic(projected.easting, projected.northing);
    assert.ok(Math.abs(actual.longitudeDegrees - p.lon) < 1e-8);
    assert.ok(Math.abs(actual.latitudeDegrees - p.lat) < 1e-8);
  }
});

test('rechaza coordenadas fuera de la zona UTM 30N o no finitas', () => {
  assert.throws(() => geographicToUtm30(-7, 40), /zona UTM 30N/);
  assert.throws(() => geographicToUtm30(-3, 90), /UTM hemisferio norte/);
  assert.throws(() => geographicToUtm30(NaN, 40), /finito/);
  assert.throws(() => utm30ToGeographic(950000, 4470000), /UTM 30N/);
});
