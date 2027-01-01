export const DEFAULT_CAMERA_PITCH = -20 * Math.PI / 180;
export const MIN_CAMERA_PITCH = -68 * Math.PI / 180;
export const MAX_CAMERA_PITCH = -8 * Math.PI / 180;
const TAU = Math.PI * 2;

const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function normalizeCameraYaw(yaw) {
  const wrapped = ((finite(yaw) % TAU) + TAU) % TAU;
  return wrapped >= Math.PI ? wrapped - TAU : wrapped;
}

/** Estado de cámara de juego independiente de Cesium y del DOM. */
export class CameraRig {
  constructor(options = {}) {
    this.sensitivityX = finite(options.sensitivityX, 0.006);
    this.sensitivityY = finite(options.sensitivityY, 0.004);
    this.minPitch = finite(options.minPitch, MIN_CAMERA_PITCH);
    this.maxPitch = finite(options.maxPitch, MAX_CAMERA_PITCH);
    this.range = Math.max(0.1, finite(options.range, 13.5));
    this.reset(options);
  }

  reset({ yaw = 0, pitch = DEFAULT_CAMERA_PITCH, range = this.range } = {}) {
    this.yaw = normalizeCameraYaw(yaw);
    this.pitch = clamp(finite(pitch, DEFAULT_CAMERA_PITCH), this.minPitch, this.maxPitch);
    this.range = Math.max(0.1, finite(range, this.range));
    return this.getState();
  }

  setYaw(yaw) {
    this.yaw = normalizeCameraYaw(yaw);
    return this.yaw;
  }

  rotateBy(deltaX, deltaY) {
    this.yaw = normalizeCameraYaw(this.yaw - finite(deltaX) * this.sensitivityX);
    this.pitch = clamp(
      this.pitch - finite(deltaY) * this.sensitivityY,
      this.minPitch,
      this.maxPitch,
    );
    return this.getState();
  }

  getPose(range = this.range) {
    return {
      heading: this.yaw,
      pitch: this.pitch,
      range: Math.max(0.1, finite(range, this.range)),
    };
  }

  getState() {
    return { yaw: this.yaw, pitch: this.pitch, range: this.range };
  }
}
