import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CameraRig, DEFAULT_CAMERA_PITCH, MIN_CAMERA_PITCH, MAX_CAMERA_PITCH,
  normalizeCameraYaw,
} from '../src/game/camera-rig.js';

const close = (a, b, epsilon = 1e-12) => assert.ok(Math.abs(a - b) <= epsilon, `${a} != ${b}`);

test('inicia con yaw cero y pitch de tercera persona', () => {
  const rig = new CameraRig();
  close(rig.yaw, 0);
  close(rig.pitch, DEFAULT_CAMERA_PITCH);
});

test('el arrastre horizontal rota el yaw con sensibilidad estable', () => {
  const rig = new CameraRig();
  rig.rotateBy(100, 0);
  close(rig.yaw, -0.6);
});

test('el arrastre vertical rota el pitch', () => {
  const rig = new CameraRig();
  rig.rotateBy(0, 100);
  close(rig.pitch, DEFAULT_CAMERA_PITCH - 0.4);
});

test('limita el pitch para evitar mirar bajo el suelo o sobre el horizonte', () => {
  const rig = new CameraRig();
  rig.rotateBy(0, 100000);
  close(rig.pitch, MIN_CAMERA_PITCH);
  rig.rotateBy(0, -100000);
  close(rig.pitch, MAX_CAMERA_PITCH);
});

test('normaliza yaw tras muchas vueltas', () => {
  const rig = new CameraRig();
  rig.rotateBy(10000000, 0);
  assert.ok(rig.yaw >= -Math.PI && rig.yaw < Math.PI);
  close(normalizeCameraYaw(4 * Math.PI), 0);
});

test('setYaw alinea cámara con rumbo del personaje', () => {
  const rig = new CameraRig();
  rig.setYaw(Math.PI / 2);
  close(rig.getPose().heading, Math.PI / 2);
});

test('reset restaura orientación y conserva rango salvo que se indique otro', () => {
  const rig = new CameraRig({ range: 17 });
  rig.rotateBy(300, 100);
  rig.reset();
  close(rig.yaw, 0);
  close(rig.pitch, DEFAULT_CAMERA_PITCH);
  close(rig.range, 17);
});

test('getPose devuelve estructura compatible con HeadingPitchRange', () => {
  const rig = new CameraRig({ range: 15 });
  rig.setYaw(0.5);
  const pose = rig.getPose(22);
  assert.deepEqual(Object.keys(pose), ['heading', 'pitch', 'range']);
  close(pose.heading, 0.5);
  close(pose.range, 22);
});

test('valores no finitos no contaminan el estado', () => {
  const rig = new CameraRig();
  rig.rotateBy(NaN, Infinity);
  assert.ok(Number.isFinite(rig.yaw));
  assert.ok(Number.isFinite(rig.pitch));
});
