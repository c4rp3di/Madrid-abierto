import test from 'node:test';import assert from 'node:assert/strict';import{readFileSync}from'node:fs';const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
test('index es Next v0.9 con GroundSampler',()=>{assert.match(html,/const VERSION='0\.9';/);assert.match(html,/ground-sampler\.js/)});
test('excluye las cinco entidades del avatar al muestrear',()=>{assert.match(html,/sampleSceneGround\(viewer\.scene,c,getAvatarObjectsToExclude\(player\)\)/)});
test('limita ascensos y remuestrea al reiniciar',()=>{assert.match(html,/limitGroundRise\(player\.ground,sampled\)/);assert.match(html,/await sampleGround\(\{allowLargeRise:true\}\)/)});
test('etiquetas laterales describen desplazamiento, no giro',()=>{assert.match(html,/desplazamiento lateral/);assert.match(html,/Desplazarse lateralmente a la izquierda/);assert.match(html,/Desplazarse lateralmente a la derecha/);assert.doesNotMatch(html,/aria-label="Girar a la (izquierda|derecha)"/)});
test('sombra sigue la altura del suelo',()=>{assert.match(html,/height:ground\+0\.03/);assert.match(html,/player\.shadow\.ellipse\.height=player\.ground\+0\.03/)});
test('script clásico avisa de file protocol',()=>{assert.match(html,/location\.protocol!=='file:'/);assert.match(html,/warning\.hidden=false/);assert.match(html,/Madrid Abierto necesita HTTP o HTTPS/)});
test('reiniciar resetea movimiento y muestrea suelo',()=>{assert.match(html,/async function setHome\(\)/);assert.match(html,/player\.walkPhase=0/);assert.match(html,/await sampleGround\(\{allowLargeRise:true\}\)/)});
