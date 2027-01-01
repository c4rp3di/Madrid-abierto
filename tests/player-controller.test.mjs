import test from 'node:test';
import assert from 'node:assert/strict';
import { composeMovementInput, stepWalking, EARTH_RADIUS_METERS } from '../src/game/player-controller.js';
const origin = { longitude: 0, latitude: 0, heading: 0, speed: 0, walkPhase: 0 };
const close = (a, b, t = 1e-10) => assert.ok(Math.abs(a-b) <= t, `${a} no está cerca de ${b}`);

test('joystick: avance vertical y derecha', () => {
  assert.equal(composeMovementInput({joystickY:-1}).y, 1);
  assert.equal(composeMovementInput({joystickX:1}).x, 1);
});
test('diagonal normalizada', () => {
  const i=composeMovementInput({forward:true,right:true});
  close(i.magnitude,1); close(Math.hypot(i.x,i.y),1);
});
test('zona muerta y liberación', () => {
  const i=composeMovementInput({joystickX:.03,joystickY:.02});
  assert.equal(i.magnitude,0);
  const r=stepWalking({...origin,speed:3},i,1/60);
  assert.equal(r.state.speed,0); assert.equal(r.moved,false);
});
test('avance con yaw cero incrementa latitud', () => {
  const r=stepWalking(origin,composeMovementInput({forward:true}),.05,0);
  assert.ok(r.state.latitude>0); close(r.state.longitude,0); close(r.northMeters,3.1*.05);
});
test('derecha con yaw cero incrementa longitud', () => {
  const r=stepWalking(origin,composeMovementInput({right:true}),.05,0);
  assert.ok(r.state.longitude>0); close(r.state.latitude,0);
});
test('correr duplica velocidad base', () => {
  const w=stepWalking(origin,composeMovementInput({forward:true}),.05);
  const r=stepWalking(origin,composeMovementInput({forward:true,run:true}),.05);
  close(r.northMeters,w.northMeters*2);
});
test('limita delta temporal a 50 ms', () => {
  const r=stepWalking(origin,composeMovementInput({forward:true}),10);
  close(r.deltaSeconds,.05); close(r.northMeters,3.1*.05);
});
test('usa radio terrestre y no muta el estado', () => {
  const s={...origin}; const r=stepWalking(s,composeMovementInput({forward:true}),.05);
  close(r.state.latitude,r.northMeters/EARTH_RADIUS_METERS); assert.equal(s.latitude,0);
});
test('rechaza coordenadas no finitas', () => {
  assert.throws(()=>stepWalking({longitude:NaN,latitude:0},{},.01),TypeError);
});
test('la orientación de cámara rota el avance al este con yaw de 90 grados', () => {
  const r = stepWalking(origin, composeMovementInput({forward:true}), .05, Math.PI/2);
  assert.ok(r.eastMeters > 0);
  close(r.northMeters, 0, 1e-12);
});
test('compensa entradas opuestas del joystick y teclado', () => {
  const i = composeMovementInput({joystickX:1,left:true});
  close(i.x,0); close(i.magnitude,0);
});
