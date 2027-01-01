import { readFile } from 'node:fs/promises';
import { createIgnMdt02Source } from '../src/geo/ign-mdt02-source.js';
import { parseEsriAsciiGrid, sampleGeoidUndulation } from '../src/geo/egm08-rednap.js';

const controls = [
  { id:'847001', longitude:-3.772128250, latitude:40.394083056, H:666.1725, include:true, note:'clavo en bordillo de isleta' },
  { id:'847002', longitude:-3.771347278, latitude:40.393773667, H:671.1084, include:false, note:'huella de escalón de paso inferior; excluido' },
  { id:'847003', longitude:-3.768763389, latitude:40.395839639, H:668.3682, include:true, note:'base de piedra alrededor de fuente' },
  { id:'847004', longitude:-3.763620194, latitude:40.399783056, H:658.0732, include:true, note:'bordillo de hormigón junto a parada' },
  { id:'847017', longitude:-3.723435028, latitude:40.437310167, H:644.4481, h:695.526, include:true, note:'señal REDNAP SPK 3,825; elipsoidal oficial ±0.05 m' },
];

const geoidText = await readFile(new URL('../data/geodesia/EGM08_REDNAP.asc', import.meta.url), 'utf8');
const geoidGrid = parseEsriAsciiGrid(geoidText);
const source = createIgnMdt02Source({ maxCachedTiles: 8 });
const results = [];
for (const control of controls) {
  const sample = await source.sampleGeographic(control.longitude, control.latitude);
  if (!sample) throw new Error('WCS sin muestra para REDNAP ' + control.id);
  const N = sampleGeoidUndulation(geoidGrid, control.longitude, control.latitude);
  if (!Number.isFinite(N)) throw new Error('Geoide sin muestra para REDNAP ' + control.id);
  const hWcs = sample.orthometricHeight + N;
  results.push({
    id: control.id,
    includeInSummary: control.include,
    note: control.note,
    referenceOrthometricH: control.H,
    wcsOrthometricH: sample.orthometricHeight,
    residualWcsMinusReference: sample.orthometricHeight - control.H,
    geoidN: N,
    derivedEllipsoidalH: hWcs,
    referenceEllipsoidalH: control.h ?? null,
    ellipsoidalResidual: control.h === undefined ? null : hWcs - control.h,
    resolutionMetres: sample.resolutionMetres,
    source: sample.source,
  });
}
const included = results.filter(r => r.includeInSummary);
const residuals = included.map(r => r.residualWcsMinusReference);
const mean = residuals.reduce((a,b)=>a+b,0)/residuals.length;
const mae = residuals.reduce((a,b)=>a+Math.abs(b),0)/residuals.length;
const rmse = Math.sqrt(residuals.reduce((a,b)=>a+b*b,0)/residuals.length);
console.log(JSON.stringify({
  source:'IGN PNOA MDT02 WCS Elevacion25830_2',
  method:'sampleGeographic bilinear at official IGN REDNAP coordinates',
  includedCount:included.length,
  meanResidual:mean,MAE:mae,RMSE:rmse,
  controls:results,
},null,2));
