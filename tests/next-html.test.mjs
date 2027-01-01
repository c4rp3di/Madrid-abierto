import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('index v0.9 declara la versión correcta', () => {
  assert.match(html, /const VERSION='0\.6';/);
  assert.match(html, /Madrid Abierto Next · v0\.6/);
});

test('la cruceta táctil contiene las cuatro direcciones', () => {
  for (const direction of ['forward', 'back', 'left', 'right']) {
    assert.match(html, new RegExp('data-move="' + direction + '"'));
  }
  assert.equal((html.match(/data-move="/g) || []).length, 4);
});

test('los botones direccionales tienen etiquetas accesibles', () => {
  for (const label of ['Avanzar', 'Retroceder', 'Desplazarse lateralmente a la izquierda', 'Desplazarse lateralmente a la derecha']) {
    assert.ok(html.includes('aria-label="' + label + '"'));
  }
});

test('los eventos pointer liberan el movimiento al finalizar', () => {
  assert.match(html, /pointerup/);
  assert.match(html, /pointercancel/);
  assert.match(html, /lostpointercapture/);
});

test('la build sigue importando el controlador modular', () => {
  assert.match(html, /import \{ composeMovementInput, stepWalking \} from '\.\/src\/game\/player-controller\.js'/);
  assert.match(html, /stepWalking\(\{/);
});
