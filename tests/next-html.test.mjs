import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');

test('index v0.9 declara la versión correcta',()=>{
 assert.ok(html.includes("const VERSION='0.9';"));
 assert.ok(html.includes('Madrid Abierto Next · v0.9'));
});
test('la cruceta táctil contiene las cuatro direcciones',()=>{
 for(const direction of ['forward','back','left','right'])assert.ok(html.includes('data-move="'+direction+'"'));
 assert.equal((html.match(/data-move="/g)||[]).length,4);
});
test('los botones laterales describen su acción real',()=>{
 for(const label of ['Avanzar','Retroceder','Desplazarse lateralmente a la izquierda','Desplazarse lateralmente a la derecha'])assert.ok(html.includes('aria-label="'+label+'"'));
});
test('los eventos pointer liberan el movimiento al finalizar',()=>{
 assert.ok(html.includes('pointerup'));assert.ok(html.includes('pointercancel'));assert.ok(html.includes('lostpointercapture'));
});
test('la build importa el controlador modular',()=>{
 assert.ok(html.includes("import { composeMovementInput, stepWalking } from './src/game/player-controller.js';"));
 assert.ok(html.includes('stepWalking({'));
});
