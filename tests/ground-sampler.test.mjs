import test from 'node:test';import assert from 'node:assert/strict';
import{MAX_GROUND_RISE_PER_SAMPLE,getAvatarObjectsToExclude,sampleSceneGround,limitGroundRise}from'../src/game/ground-sampler.js';
test('excluye las cinco entidades del avatar',()=>{const p={body:{id:'b'},head:{id:'h'},leftLeg:{id:'l'},rightLeg:{id:'r'},shadow:{id:'s'}};assert.deepEqual(getAvatarObjectsToExclude(p),[p.body,p.head,p.leftLeg,p.rightLeg,p.shadow])});
test('pasa objectsToExclude como segundo argumento Cesium',async()=>{const excluded=[{id:'body'}];let got;const scene={async sampleHeightMostDetailed(points,objects){got={points,objects};return[{height:641.25}]}};const point={longitude:1,latitude:2};assert.equal(await sampleSceneGround(scene,point,excluded),641.25);assert.deepEqual(got,{points:[point],objects:excluded})});
test('altura no finita devuelve null',async()=>{assert.equal(await sampleSceneGround({async sampleHeightMostDetailed(){return[{height:NaN}]}},{},[]),null)});
test('descarta una subida brusca al tejado',()=>{assert.equal(limitGroundRise(640,652),640);assert.equal(MAX_GROUND_RISE_PER_SAMPLE,.45)});
test('permite pendiente pequeña y descenso',()=>{assert.equal(limitGroundRise(640,640.3),640.3);assert.equal(limitGroundRise(640,630),630)});
test('reinicio permite remuestrear sin límite de subida',()=>{assert.equal(limitGroundRise(640,652,20),652)});
