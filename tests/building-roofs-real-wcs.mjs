import assert from 'node:assert/strict';
import { createIgnMdt02Source } from '../src/geo/ign-mdt02-source.js';

// Representative points are interior to spatially reassigned MDROOF1 patches
// generated from the official municipal ZIPs. Z_CAMB_ALT is not assigned an
// official vertical CRS; these controls only test plausibility against MDT02.
const controls = [
  { district: 'Centro', buildingId: 10076798, easting: 441029.03, northing: 4474060.325, sourceElevation: 668.60 },
  { district: 'Fuencarral-El Pardo', buildingId: 10126291, easting: 434803.69, northing: 4484933.75, sourceElevation: 619.35 },
  { district: 'Hortaleza', buildingId: 10113031, easting: 446012.994, northing: 4479351.60, sourceElevation: 717.71 },
  { district: 'Villa de Vallecas', buildingId: 10061820, easting: 447560.671, northing: 4470816.78, sourceElevation: 666.94 },
  { district: 'Latina', buildingId: 10015339, easting: 435362.898, northing: 4471208.40, sourceElevation: 667.91 },
];

const source = createIgnMdt02Source({ maxCachedTiles: 8 });
const results = [];
for (const control of controls) {
  const terrain = await source.sampleProjected(control.easting, control.northing);
  assert.ok(terrain, control.district + ': debe existir una muestra MDT02 real');
  assert.equal(terrain.source, 'IGN_PNOA_MDT02_2M');
  assert.equal(terrain.verticalDatumEvidence?.status, 'INFERRED_FROM_NATIONAL_REFERENCE');
  const heightAboveTerrain = control.sourceElevation - terrain.orthometricHeight;
  assert.ok(heightAboveTerrain > 1.65 && heightAboveTerrain < 100,
    control.district + ': altura de cubierta fuera del intervalo plausible: ' + heightAboveTerrain);
  results.push({
    district: control.district,
    buildingId: control.buildingId,
    tile: terrain.tileEasting + '_' + terrain.tileNorthing,
    terrainOrthometricMeters: terrain.orthometricHeight,
    sourceElevationMeters: control.sourceElevation,
    inferredHeightAboveTerrainMeters: heightAboveTerrain,
    verticalDatum: terrain.verticalDatumEvidence.status,
  });
}
console.log(JSON.stringify({ status: 'PASS', controls: results }, null, 2));
