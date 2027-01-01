export const EARTH_RADIUS_METERS = 6378137;
export const WALK_SPEED_METERS_PER_SECOND = 3.1;
export const RUN_SPEED_METERS_PER_SECOND = 6.2;
export const MAX_STEP_SECONDS = 0.05;
export const INPUT_DEADZONE = 0.08;

const finiteOr = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/** Combina joystick (Y positiva hacia abajo) y teclas/flechas. */
export function composeMovementInput({
  joystickX = 0, joystickY = 0,
  forward = false, back = false, left = false, right = false, run = false,
} = {}) {
  let x = clamp(finiteOr(joystickX), -1, 1) + (right ? 1 : 0) - (left ? 1 : 0);
  let y = -clamp(finiteOr(joystickY), -1, 1) + (forward ? 1 : 0) - (back ? 1 : 0);
  const length = Math.hypot(x, y);
  if (length > 1) { x /= length; y /= length; }
  const magnitude = Math.min(1, Math.hypot(x, y));
  return { x, y, magnitude: magnitude < INPUT_DEADZONE ? 0 : magnitude, run: Boolean(run) };
}

/** Paso determinista en coordenadas geográficas radianes; no muta state. Yaw cero apunta al norte. */
export function stepWalking(state, input, deltaSeconds, cameraYaw = 0, options = {}) {
  if (!state || !Number.isFinite(state.longitude) || !Number.isFinite(state.latitude)) {
    throw new TypeError('state debe incluir longitude y latitude finitas en radianes');
  }
  const dt = clamp(finiteOr(deltaSeconds), 0, MAX_STEP_SECONDS);
  const magnitude = clamp(finiteOr(input?.magnitude), 0, 1);
  const active = magnitude >= INPUT_DEADZONE && dt > 0;
  const next = { ...state };
  let eastMeters = 0, northMeters = 0;
  if (active) {
    const angle = Math.atan2(finiteOr(input.x), finiteOr(input.y)) + finiteOr(cameraYaw);
    const baseSpeed = input.run
      ? finiteOr(options.runSpeed, RUN_SPEED_METERS_PER_SECOND)
      : finiteOr(options.walkSpeed, WALK_SPEED_METERS_PER_SECOND);
    const speed = Math.max(0, baseSpeed) * magnitude;
    eastMeters = Math.sin(angle) * speed * dt;
    northMeters = Math.cos(angle) * speed * dt;
    const cosLatitude = Math.max(0.15, Math.cos(state.latitude));
    next.longitude += eastMeters / (EARTH_RADIUS_METERS * cosLatitude);
    next.latitude += northMeters / EARTH_RADIUS_METERS;
    next.heading = angle;
    next.speed = speed;
    next.walkPhase = finiteOr(state.walkPhase) + dt * speed * 2.8;
  } else next.speed = 0;
  return { state: next, moved: active, deltaSeconds: dt, eastMeters, northMeters };
}
