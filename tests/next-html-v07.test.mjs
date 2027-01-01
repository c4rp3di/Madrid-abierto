import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../Madrid-Abierto-Next-v0.7.html', import.meta.url), 'utf8');

test('Next v0.7 declara la versión y carga InputRouter', () => {
  assert.match(html, /const VERSION='0\.7';/);
  assert.match(html, /from '\.\/src\/game\/input-router\.js'/);
});

test('la interfaz conserva joystick y las cuatro direcciones táctiles', () => {
  assert.match(html, /id="joy"/);
  for (const direction of ['forward', 'back', 'left', 'right']) {
    assert.match(html, new RegExp('data-move="' + direction + '"'));
  }
  assert.match(html, /id="run"/);
  assert.match(html, /id="jump"/);
});

test('la entrada se centraliza en InputRouter, sin manejadores duplicados', () => {
  assert.match(html, /bindKeyboardInput\(window,controls\)/);
  assert.match(html, /bindDirectionalButtons\(document,controls\)/);
  assert.match(html, /bindRunButton\(\$\('run'\),controls\)/);
  assert.doesNotMatch(html, /const keyMap=/);
  assert.doesNotMatch(html, /document\.querySelectorAll\('\[data-move\]'\)/);
});

test('el diagnóstico expone estado de entrada y joystick', () => {
  assert.match(html, /inputState:\{\.\.\.controls\}/);
  assert.match(html, /getInputState:\(\)=>\(\{\.\.\.controls\}\)/);
});

test('la ayuda se separa verticalmente del joystick inferior', () => {
  assert.match(html, /#help\{[^}]*safe-area-inset-bottom,8px\) \+ 160px/);
});
