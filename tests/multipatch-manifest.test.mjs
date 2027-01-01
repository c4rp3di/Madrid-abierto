import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const manifest = JSON.parse(await readFile(
  new URL('../data/buildings/multipatch-district-manifest.json', import.meta.url),
  'utf8',
));

test('el manifiesto oficial contiene los 21 distritos y tamaños publicados',()=>{
  assert.equal(manifest.entries.length,21);
  assert.equal(manifest.dataset.downloadCategory,'SHAPE-MULTIPACH-DISTRITOS');
  assert.equal(manifest.publishedSizeTotalMB,222.38);
  assert.equal(new Set(manifest.entries.map(item=>item.districtCode)).size,21);
  assert.equal(new Set(manifest.entries.map(item=>item.url)).size,21);
});

test('cada URL apunta al directorio oficial de Multipatch y conserva el estado no verificado',()=>{
  for(const entry of manifest.entries){
    const url=new URL(entry.url);
    assert.equal(url.hostname,'geoportal.madrid.es');
    assert.ok(url.pathname.includes('/DISTRITOS/MULTIPATCH_ACTUALIZADO/'));
    assert.ok(entry.file.endsWith('_3D.ZIP'));
    assert.ok(entry.publishedSizeMB>0);
    assert.equal(entry.exactBytes,null);
    assert.equal(entry.downloadStatus,'NOT_VERIFIED');
  }
});

test('Moratalaz conserva el enlace oficial observado en navegador',()=>{
  const entry=manifest.entries.find(item=>item.districtCode==='14');
  assert.equal(entry.district,'Moratalaz');
  assert.equal(entry.file,'14.Moratalaz_3D.ZIP');
  assert.ok(entry.url.endsWith('14.Moratalaz_3D.ZIP'));
});
