'use strict';
/* A pie sobre la malla oficial, con caché en el móvil (también la usan helicóptero y avión). */
(()=>{
const CDN='https://cesium.com/downloads/cesiumjs/releases/1.148.1/Build/Cesium/',ZONAS=['ZONA1','ZONA2','ZONA3','ZONA4','ZONA5','ZONA6','ZONA7','ZONA8_PRO35_servicio'];
const TOPE=400*1048576;let ocupado=+localStorage.getItem('mallaBytes')||0;
const bd=new Promise(ok=>{try{const q=indexedDB.open('madrid-malla',1);q.onupgradeneeded=()=>q.result.createObjectStore('t');q.onsuccess=()=>ok(q.result);q.onerror=()=>ok(null)}catch(e){ok(null)}});
const leer=async k=>{const d=await bd;return d&&new Promise(ok=>{const q=d.transaction('t').objectStore('t').get(k);q.onsuccess=()=>ok(q.result);q.onerror=()=>ok()})};
async function poner(k,v){const d=await bd,n=v.byteLength||v.length||0;if(!d||ocupado+n>TOPE)return;try{d.transaction('t','readwrite').objectStore('t').put(v,k);ocupado+=n;localStorage.setItem('mallaBytes',ocupado)}catch(e){}}
window.cacheMalla=()=>{const I=Cesium.Resource._Implementations;if(I.conCache)return;const red=I.loadWithXhr;I.conCache=true;
 I.loadWithXhr=function(url,tipo,metodo,datos,cab,def,mime){
  if(metodo!=='GET'||!/tiles[^/]*\.arcgis\.com/.test(url)||!['arraybuffer','text','',undefined].includes(tipo))return red.apply(this,arguments);
  leer(url).then(v=>{if(v!==undefined)return def.resolve(v);
   red.call(this,url,tipo,metodo,datos,cab,{resolve:r=>{if(r instanceof ArrayBuffer)poner(url,r.slice(0));else if(typeof r==='string')poner(url,r);def.resolve(r)},reject:def.reject},mime)})}};
let s=null,creando=false;
async function crear(){
 if(!window.Cesium){window.CESIUM_BASE_URL=CDN;await new Promise((ok,ko)=>document.head.appendChild(Object.assign(document.createElement('script'),{src:CDN+'Cesium.js',onload:ok,onerror:ko})))}
 cacheMalla();const C=Cesium,caja=document.createElement('div'),lienzo=document.getElementById('bar').parentNode.querySelector('canvas')||document.querySelector('canvas');
 /* debajo de los botones del juego y sin capturar toques: joystick, cámara y botones siguen siendo los del juego */
 caja.style.cssText='position:fixed;inset:0;pointer-events:none;background:#7fb0e0';lienzo.after(caja);
 const creditos=caja.appendChild(document.createElement('div'));creditos.style.cssText='position:absolute;left:6px;bottom:2px;z-index:1;font:10px sans-serif;color:#fff;transform:scale(.7);transform-origin:0 100%';
 const vista=caja.appendChild(document.createElement('div'));vista.style.cssText='position:absolute;inset:0';
 caja.appendChild(Object.assign(document.createElement('div'),{textContent:'Malla 3D © Ayuntamiento de Madrid'})).style.cssText='position:absolute;right:6px;bottom:2px;font:9px sans-serif;color:#fff;text-shadow:0 0 3px #000';
 const w=new C.CesiumWidget(vista,{baseLayer:false,skyBox:false,useDefaultRenderLoop:false,creditContainer:creditos});
 for(const e of[vista.firstElementChild,w.canvas])e.style.cssText='display:block;width:100%;height:100%';
 w.scene.screenSpaceCameraController.enableInputs=false;w.scene.globe.show=false;
 const o={caja,w,listo:0,h:700,suelo:0,mirado:0,fase:'',desde:0};
 for(const n of ZONAS)C.Cesium3DTileset.fromUrl('https://tiles-eu1.arcgis.com/UrtTdLP2PYSxwtI6/arcgis/rest/services/'+n+'/3DTilesServer/tileset.json',{maximumScreenSpaceError:24,cacheBytes:192*1048576,maximumCacheOverflowBytes:192*1048576,skipLevelOfDetail:false,dynamicScreenSpaceError:false,foveatedScreenSpaceError:false,cullRequestsWhileMoving:false,preloadWhenHidden:true}).then(t=>{w.scene.primitives.add(t);o.listo++}).catch(()=>{});
 return o}
const boton=document.getElementById('bar').appendChild(Object.assign(document.createElement('button'),{textContent:'🏙 Malla'}));
/* fases: cargando (oculta, el juego sigue) → entrando (fundido) → activa (detrás; el juego dibuja solo lo que se mueve) → saliendo */
function fase(f){s.fase=f;s.desde=performance.now();window.enMalla=f==='activa';boton.textContent=f==='cargando'?'⏳ Cargando…':f==='activa'||f==='entrando'?'🎮 Juego':'🏙 Malla';
 const c=s.caja.style;c.display=f?'':'none';c.zIndex=f==='activa'?'-1':f==='cargando'?'-2':'';c.transition='none';
 if(f==='entrando'||f==='saliendo'){c.opacity=f==='entrando'?0:1;s.caja.offsetWidth;c.transition='opacity .7s';c.opacity=f==='entrando'?1:0}else c.opacity=1}
window.mallaFrame=(now,eye,fwd,fov,aspect)=>{if(!s||!s.fase)return;
 const C=Cesium,w=s.w,o=XZ({lat:40,lon:-4}),e=XZ({lat:40,lon:-3}),n=XZ({lat:41,lon:-4}),
 carto=(x,z,h=0)=>C.Cartographic.fromDegrees(-4+(x-o[0])/(e[0]-o[0]),40+(z-o[1])/(n[1]-o[1]),h);
 if(Math.hypot(me.x-s.x,me.z-s.z)>40){s.suelo=0}s.x=me.x;s.z=me.z;
 if(now-s.mirado>(s.suelo?450:200)&&s.listo){s.mirado=now;const g=w.scene.sampleHeight(carto(me.x,me.z));if(g>500&&g<900&&(!s.suelo||g-s.suelo<1.5)){if(!s.suelo)s.h=g;s.suelo=g}}
 if(s.suelo)s.h+=(s.suelo-s.h)*.15;
 w.resize();w.camera.frustum.fov=aspect<1?fov:2*Math.atan(Math.tan(fov/2)*aspect);
 w.camera.setView({destination:C.Cartographic.toCartesian(carto(eye[0],eye[2],s.h+eye[1]-GH(me.x,me.z))),orientation:{heading:Math.atan2(fwd[0],-fwd[2]),pitch:Math.asin(fwd[1]),roll:0}});
 w.render();
 const t=now-s.desde;
 if(s.fase==='cargando'){const p=w.scene.primitives;let todo=s.listo>0&&s.suelo;for(let i=0;i<p.length;i++)todo=todo&&p.get(i).tilesLoaded;
  if(t>1200&&todo||t>20000&&s.suelo)fase('entrando');else if(t>40000){fase('');flash('La malla tarda demasiado. Revisa la conexión.')}}
 else if(s.fase==='entrando'&&t>750)fase('activa');else if(s.fase==='saliendo'&&t>750)fase('')};
boton.onclick=async()=>{
 if(s&&s.fase){fase(s.fase==='cargando'?'':'saliendo');return}
 if(creando||window.volando||window.dentro)return;creando=true;boton.textContent='⏳ Cargando…';
 try{s||=await crear();s.suelo=0;s.x=me.x;s.z=me.z;fase('cargando')}catch(e){boton.textContent='🏙 Malla';flash('No se pudo abrir la malla. Revisa la conexión.')}creando=false};
})();
