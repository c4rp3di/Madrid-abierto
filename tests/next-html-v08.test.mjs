import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../Madrid-Abierto-Next-v0.8.html', import.meta.url), 'utf8');

test('Next v0.8 integra CameraRig como módulo independiente', () => {
  assert.match(html, /const VERSION='0\.8';/);
  assert.match(html, /from '\.\/src\/game\/camera-rig\.js'/);
  assert.match(html, /const cameraRig=new CameraRig\(\)/);
});

test('la cámara de juego utiliza CameraRig y no variables globales duplicadas', () => {
  assert.match(html, /cameraRig\.rotateBy\(dx,dy\)/);
  assert.match(html, /cameraRig\.getPose\(\)/);
  assert.match(html, /cameraRig\.setYaw\(player\.heading\)/);
  assert.doesNotMatch(html, /cameraYaw\s*=/);
  assert.doesNotMatch(html, /cameraPitch\s*=/);
});

test('el movimiento relativo a cámara consume el yaw del CameraRig', () => {
  assert.match(html, /stepWalking\([\s\S]{0,250}cameraRig\.yaw\)/);
});

test('el diagnóstico expone el estado de cámara', () => {
  assert.match(html, /cameraState:cameraRig\.getState\(\)/);
  assert.match(html, /getCameraState:\(\)=>cameraRig\.getState\(\)/);
});
