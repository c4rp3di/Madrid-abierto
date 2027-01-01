const KEY_TO_CONTROL = Object.freeze({
  w: 'forward', ArrowUp: 'forward',
  s: 'back', ArrowDown: 'back',
  a: 'left', ArrowLeft: 'left',
  d: 'right', ArrowRight: 'right',
  Shift: 'run',
});
const sourcesByState = new WeakMap();

function sourcesFor(state) {
  let sources = sourcesByState.get(state);
  if (!sources) {
    sources = new Map();
    for (const key of Object.keys(state)) sources.set(key, new Set());
    sourcesByState.set(state, sources);
  }
  return sources;
}

function setSource(state, control, source, active) {
  const sources = sourcesFor(state).get(control);
  if (!sources) return;
  if (active) sources.add(source);
  else sources.delete(source);
  state[control] = sources.size > 0;
}

export function createInputState() {
  const state = { forward: false, back: false, left: false, right: false, run: false };
  sourcesFor(state);
  return state;
}

export function clearInputState(state) {
  const sources = sourcesFor(state);
  for (const [control, active] of sources) {
    active.clear();
    state[control] = false;
  }
}

const keyboardSource = key => 'keyboard:' + (key?.length === 1 ? key.toLowerCase() : key);

export function bindKeyboardInput(target, state) {
  const down = event => {
    if (['INPUT', 'TEXTAREA'].includes(event.target?.tagName)) return;
    const control = KEY_TO_CONTROL[event.key] || KEY_TO_CONTROL[event.key?.toLowerCase()];
    if (!control) return;
    event.preventDefault?.();
    setSource(state, control, keyboardSource(event.key), true);
  };
  const up = event => {
    const control = KEY_TO_CONTROL[event.key] || KEY_TO_CONTROL[event.key?.toLowerCase()];
    if (control) setSource(state, control, keyboardSource(event.key), false);
  };
  const blur = () => clearInputState(state);
  target.addEventListener('keydown', down);
  target.addEventListener('keyup', up);
  target.addEventListener('blur', blur);
  return () => {
    target.removeEventListener('keydown', down);
    target.removeEventListener('keyup', up);
    target.removeEventListener('blur', blur);
    clearInputState(state);
  };
}

export function bindDirectionalButtons(root, state) {
  const cleanups = [];
  for (const button of root.querySelectorAll('[data-move]')) {
    const control = button.dataset?.move;
    if (!['forward', 'back', 'left', 'right'].includes(control)) continue;
    const pointers = new Set();
    const down = event => {
      event.preventDefault?.();
      pointers.add(event.pointerId);
      setSource(state, control, button, true);
      button.setPointerCapture?.(event.pointerId);
    };
    const up = event => {
      event.preventDefault?.();
      pointers.delete(event.pointerId);
      setSource(state, control, button, pointers.size > 0);
    };
    button.addEventListener('pointerdown', down);
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.addEventListener(name, up);
    }
    cleanups.push(() => {
      button.removeEventListener('pointerdown', down);
      for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
        button.removeEventListener(name, up);
      }
      pointers.clear();
      setSource(state, control, button, false);
    });
  }
  return () => {
    for (const cleanup of cleanups) cleanup();
  };
}

export function bindRunButton(button, state) {
  if (!button) return () => {};
  const pointers = new Set();
  const down = event => {
    event.preventDefault?.();
    pointers.add(event.pointerId);
    setSource(state, 'run', button, true);
    button.setPointerCapture?.(event.pointerId);
  };
  const up = event => {
    event.preventDefault?.();
    pointers.delete(event.pointerId);
    setSource(state, 'run', button, pointers.size > 0);
  };
  button.addEventListener('pointerdown', down);
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    button.addEventListener(name, up);
  }
  return () => {
    button.removeEventListener('pointerdown', down);
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.removeEventListener(name, up);
    }
    pointers.clear();
    setSource(state, 'run', button, false);
  };
}
