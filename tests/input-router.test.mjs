import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInputState, clearInputState, bindKeyboardInput,
  bindDirectionalButtons, bindRunButton,
} from '../src/game/input-router.js';

class FakeTarget {
  listeners = new Map();
  dataset = {};
  tagName = 'BUTTON';
  addEventListener(name, fn) {
    const list = this.listeners.get(name) || [];
    list.push(fn); this.listeners.set(name, list);
  }
  removeEventListener(name, fn) {
    this.listeners.set(name, (this.listeners.get(name) || []).filter(x => x !== fn));
  }
  dispatch(name, event = {}) {
    event.preventDefault ||= () => {};
    event.target ||= this;
    for (const fn of this.listeners.get(name) || []) fn(event);
  }
  setPointerCapture(id) { this.captured = id; }
}
class FakeRoot {
  constructor(buttons) { this.buttons = buttons; }
  querySelectorAll() { return this.buttons; }
}

test('teclado asigna WASD, flechas y carrera', () => {
  const state = createInputState(), target = new FakeTarget();
  bindKeyboardInput(target, state);
  target.dispatch('keydown', { key: 'w' });
  target.dispatch('keydown', { key: 'ArrowLeft' });
  target.dispatch('keydown', { key: 'Shift' });
  assert.deepEqual(state, { forward: true, back: false, left: true, right: false, run: true });
  target.dispatch('keyup', { key: 'w' });
  assert.equal(state.forward, false);
});

test('ignora atajos cuando el foco está en un campo de texto', () => {
  const state = createInputState(), target = new FakeTarget();
  bindKeyboardInput(target, state);
  target.dispatch('keydown', { key: 'w', target: { tagName: 'INPUT' } });
  assert.equal(state.forward, false);
});

test('blur libera todas las entradas para evitar movimiento fantasma', () => {
  const state = createInputState(), target = new FakeTarget();
  bindKeyboardInput(target, state);
  target.dispatch('keydown', { key: 'd' });
  target.dispatch('keydown', { key: 'Shift' });
  target.dispatch('blur');
  assert.deepEqual(state, createInputState());
});

test('el teclado y el botón mantienen la entrada hasta que ambos se liberan', () => {
  const state = createInputState(), target = new FakeTarget(), button = new FakeTarget();
  button.dataset.move = 'forward';
  bindKeyboardInput(target, state);
  bindDirectionalButtons(new FakeRoot([button]), state);
  target.dispatch('keydown', { key: 'w' });
  button.dispatch('pointerdown', { pointerId: 7 });
  target.dispatch('keyup', { key: 'w' });
  assert.equal(state.forward, true);
  button.dispatch('pointerup', { pointerId: 7 });
  assert.equal(state.forward, false);
});

test('botón direccional activa y libera con pointerup', () => {
  const state = createInputState(), button = new FakeTarget();
  button.dataset.move = 'forward';
  const dispose = bindDirectionalButtons(new FakeRoot([button]), state);
  button.dispatch('pointerdown', { pointerId: 7 });
  assert.equal(state.forward, true);
  assert.equal(button.captured, 7);
  button.dispatch('pointerup', { pointerId: 7 });
  assert.equal(state.forward, false);
  dispose();
});

test('dos punteros en el mismo botón no se cancelan prematuramente', () => {
  const state = createInputState(), button = new FakeTarget();
  button.dataset.move = 'right';
  bindDirectionalButtons(new FakeRoot([button]), state);
  button.dispatch('pointerdown', { pointerId: 1 });
  button.dispatch('pointerdown', { pointerId: 2 });
  button.dispatch('pointerup', { pointerId: 1 });
  assert.equal(state.right, true);
  button.dispatch('pointerup', { pointerId: 2 });
  assert.equal(state.right, false);
});

test('botón direccional libera también con pointercancel y pérdida de captura', () => {
  for (const eventName of ['pointercancel', 'lostpointercapture']) {
    const state = createInputState(), button = new FakeTarget();
    button.dataset.move = 'right';
    bindDirectionalButtons(new FakeRoot([button]), state);
    button.dispatch('pointerdown', { pointerId: 3 });
    button.dispatch(eventName, { pointerId: 3 });
    assert.equal(state.right, false);
  }
});

test('rechaza una dirección desconocida', () => {
  const state = createInputState(), button = new FakeTarget();
  button.dataset.move = 'diagonal';
  bindDirectionalButtons(new FakeRoot([button]), state);
  button.dispatch('pointerdown', { pointerId: 1 });
  assert.deepEqual(state, createInputState());
});

test('botón correr libera en pointercancel', () => {
  const state = createInputState(), button = new FakeTarget();
  bindRunButton(button, state);
  button.dispatch('pointerdown', { pointerId: 9 });
  assert.equal(state.run, true);
  button.dispatch('pointercancel', { pointerId: 9 });
  assert.equal(state.run, false);
});

test('clearInputState restablece el estado completo', () => {
  const state = createInputState();
  state.forward = true; state.run = true;
  clearInputState(state);
  assert.deepEqual(state, createInputState());
});

test('tecla alfabética mantiene la misma fuente aunque cambie mayúscula/minúscula', () => {
  const state = createInputState(), target = new FakeTarget();
  bindKeyboardInput(target, state);
  target.dispatch('keydown', { key: 'Shift' });
  target.dispatch('keydown', { key: 'W' });
  target.dispatch('keyup', { key: 'Shift' });
  target.dispatch('keyup', { key: 'w' });
  assert.equal(state.forward, false);
  assert.equal(state.run, false);
});
