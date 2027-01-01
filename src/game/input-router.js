const KEY_TO_CONTROL = Object.freeze({
  w: 'forward', ArrowUp: 'forward',
  s: 'back', ArrowDown: 'back',
  a: 'left', ArrowLeft: 'left',
  d: 'right', ArrowRight: 'right',
  Shift: 'run',
});

export function createInputState() {
  return { forward: false, back: false, left: false, right: false, run: false };
}

export function clearInputState(state) {
  for (const key of Object.keys(state)) state[key] = false;
}

export function bindKeyboardInput(target, state) {
  const down = event => {
    if (['INPUT', 'TEXTAREA'].includes(event.target?.tagName)) return;
    const control = KEY_TO_CONTROL[event.key] || KEY_TO_CONTROL[event.key?.toLowerCase()];
    if (!control) return;
    event.preventDefault?.();
    state[control] = true;
  };
  const up = event => {
    const control = KEY_TO_CONTROL[event.key] || KEY_TO_CONTROL[event.key?.toLowerCase()];
    if (control) state[control] = false;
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
    const down = event => {
      event.preventDefault?.();
      state[control] = true;
      button.setPointerCapture?.(event.pointerId);
    };
    const up = event => {
      event.preventDefault?.();
      state[control] = false;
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
    });
  }
  return () => {
    for (const cleanup of cleanups) cleanup();
    clearInputState(state);
  };
}

export function bindRunButton(button, state) {
  if (!button) return () => {};
  const down = event => {
    event.preventDefault?.();
    state.run = true;
    button.setPointerCapture?.(event.pointerId);
  };
  const up = event => {
    event.preventDefault?.();
    state.run = false;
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
    state.run = false;
  };
}
