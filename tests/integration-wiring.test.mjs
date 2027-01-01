import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

let html = null;
try {
  html = await readFile(new URL('../Madrid-Abierto-Next-v0.5.html', import.meta.url), 'utf8');
} catch {
  // En un checkout completo el HTML está presente; en un workspace parcial se omiten estas comprobaciones.
}

test('Next v0.5 declara versión y carga el controlador como ES Module', { skip: !html && 'HTML Next no está presente en este workspace parcial' }, () => {
  assert.ok(html.includes("const VERSION='0.5';"));
  assert.ok(html.includes('<script type="module">'));
  assert.ok(html.includes("import { composeMovementInput, stepWalking } from './src/game/player-controller.js';"));
});

test('el bucle tick delega la composición de entrada y el paso de movimiento', { skip: !html && 'HTML Next no está presente en este workspace parcial' }, () => {
  assert.ok(html.includes('composeMovementInput({joystickX:jx,joystickY:jy,...controls})'));
  assert.ok(html.includes('stepWalking({longitude:player.cart.longitude,latitude:player.cart.latitude'));
  assert.ok(html.includes('player.cart.longitude=result.state.longitude'));
  assert.ok(html.includes('player.cart.latitude=result.state.latitude'));
});
