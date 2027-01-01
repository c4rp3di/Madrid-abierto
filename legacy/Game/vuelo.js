'use strict';
/* Helicóptero y avión sobre la malla 3D oficial (la de Madrid Abierto Next 0.4). A pie sigue el motor del juego. */
(()=>{
const CDN='https://cesium.com/downloads/cesiumjs/releases/1.148.1/Build/Cesium/';
const Z=['ZONA1','ZONA2','ZONA3','ZONA4','ZONA5','ZONA6','ZONA7','ZONA8_PRO35_servicio'];
const el=(t,p,css,o)=>{const e=p.appendChild(Object.assign(document.createElement(t),o||{}));e.style.cssText=css;return e};
const BT='margin:4px;padding:12px 16px;border-radius:24px;border:2px solid #fff6;background:#000a;color:#fff;font:15px sans-serif;touch-action:none';
let cargando=null,sesion=null;
const cargar=()=>window.Cesium?Promise.resolve():cargando||=new Promise((ok,ko)=>{window.CESIUM_BASE_URL=CDN;el('link',document.head,'',{rel:'stylesheet',href:CDN+'Widgets/widgets.css'});
 el('script',document.head,'',{src:CDN+'Cesium.js',onload:ok,onerror:()=>{cargando=null;ko()}})});
/* inversa de XZ() del juego (proyección lineal) */
function latlon(x,z){const o=XZ({lat:40,lon:-4}),e=XZ({lat:40,lon:-3}),n=XZ({lat:41,lon:-4});return[40+(z-o[1])/(n[1]-o[1]),-4+(x-o[0])/(e[0]-o[0])]}
async function despegar(avion){
 if(sesion)return;const s=sesion={};flash('Cargando la malla 3D…');
 try{await cargar()}catch(e){sesion=null;flash('No se pudo cargar la vista 3D. Revisa la conexión.');return}
 if(window.cacheMalla)cacheMalla();
 const C=Cesium,[lat,lon]=latlon(me.x,me.z),caja=el('div',document.body,'position:fixed;inset:0;z-index:100;background:#000'),vista=el('div',caja,'position:absolute;inset:0');
 window.volando=true;
 let w;try{w=new C.CesiumWidget(vista,{baseLayer:new C.ImageryLayer(new C.OpenStreetMapImageryProvider({url:'https://tile.openstreetmap.org/'})),terrainProvider:new C.EllipsoidTerrainProvider()})}
 catch(e){caja.remove();window.volando=false;sesion=null;flash('El móvil no pudo abrir la vista 3D');return}
 let fallos=0;
 for(const n of Z)C.Cesium3DTileset.fromUrl('https://tiles-eu1.arcgis.com/UrtTdLP2PYSxwtI6/arcgis/rest/services/'+n+'/3DTilesServer/tileset.json',{maximumScreenSpaceError:28,cacheBytes:192*1048576,maximumCacheOverflowBytes:192*1048576,skipLevelOfDetail:false,dynamicScreenSpaceError:false,foveatedScreenSpaceError:false,cullRequestsWhileMoving:false,preloadWhenHidden:true})
  .then(t=>{if(!w.isDestroyed())w.scene.primitives.add(t)}).catch(()=>{if(++fallos===Z.length)aviso.textContent='La malla oficial no responde'});
 const p={lat:C.Math.toRadians(lat),lon:C.Math.toRadians(lon),h:avion?950:780,rumbo:-yaw,v:avion?60:0};
 const pos=()=>C.Cartesian3.fromRadians(p.lon,p.lat,p.h);
 const pieza=(l,a,h,color,dx=0,dy=0,dz=0)=>w.entities.add({position:new C.CallbackPositionProperty(()=>{const m=C.Transforms.headingPitchRollToFixedFrame(pos(),new C.HeadingPitchRoll(p.rumbo-Math.PI/2,0,0));return C.Matrix4.multiplyByPoint(m,new C.Cartesian3(dx,dy,dz),new C.Cartesian3())},false),
  orientation:new C.CallbackProperty(()=>C.Transforms.headingPitchRollQuaternion(pos(),new C.HeadingPitchRoll(p.rumbo-Math.PI/2+(l===0?performance.now()/60:0),0,0)),false),box:{dimensions:new C.Cartesian3(l||9,a,h),material:C.Color.fromCssColorString(color)}});
 if(avion){pieza(11,1.5,1.5,'#e8e8ee');pieza(2,12,.3,'#b3202a');pieza(1,4,.3,'#b3202a',-5);pieza(1,.3,2.2,'#b3202a',-5,0,1.3)}
 else{pieza(4,2.2,2,'#1746a0');pieza(5,.5,.5,'#1746a0',-4);pieza(0,.4,.15,'#222222',0,0,1.4)}
 const mandos=el('div',caja,'position:absolute;top:36px;right:8px');
 const aviso=el('div',caja,'position:absolute;top:8px;left:8px;right:8px;color:#fff;font:13px sans-serif;text-shadow:0 0 4px #000');
 const salir=el('button',mandos,BT,{textContent:'🚪 Salir'}),paraca=el('button',mandos,BT+';display:none;background:#b3202a',{textContent:'🪂 Paracaídas'}),bajar=el('button',mandos,BT+(avion?'':';display:none'),{textContent:'⏏ Aterrizar aquí'});
 let cae=false,abierto=false,vy=0,alt=null;
 const joy=el('div',caja,'position:absolute;left:20px;bottom:40px;width:130px;height:130px;border-radius:50%;border:2px solid #fff8;background:#0004;touch-action:none'),
  knob=el('div',joy,'position:absolute;left:38px;top:38px;width:54px;height:54px;border-radius:50%;background:#fffc;pointer-events:none');
 let jx=0,jy=0,sube=0,turbo=false,mira=0,incl=-.28,dedo=null,dx=0,dy=0,tocado=0;
 /* cámara con el dedo, igual que a pie */
 w.scene.screenSpaceCameraController.enableInputs=false;vista.style.touchAction='none';
 vista.onpointerdown=e=>{if(dedo!==null)return;dedo=e.pointerId;dx=e.clientX;dy=e.clientY;vista.setPointerCapture(dedo)};
 vista.onpointermove=e=>{if(e.pointerId!==dedo)return;mira+=(e.clientX-dx)*.006;incl=Math.max(-1.4,Math.min(.5,incl-(e.clientY-dy)*.004));dx=e.clientX;dy=e.clientY;tocado=performance.now()};
 vista.onpointerup=vista.onpointercancel=()=>dedo=null;
 const mover=e=>{const r=joy.getBoundingClientRect();jx=(e.clientX-r.left-65)/50;jy=(e.clientY-r.top-65)/50;const d=Math.max(1,Math.hypot(jx,jy));jx/=d;jy/=d;knob.style.transform=`translate(${jx*40}px,${jy*40}px)`};
 joy.onpointerdown=e=>{joy.setPointerCapture(e.pointerId);mover(e)};joy.onpointermove=e=>{if(joy.hasPointerCapture(e.pointerId))mover(e)};
 joy.onpointerup=joy.onpointercancel=()=>{jx=jy=0;knob.style.transform=''};
 {alt=el('div',caja,'position:absolute;right:12px;bottom:40px;display:flex;flex-direction:column');
  for(const[t,v]of[['▲ Subir',1],['▼ Bajar',-1]]){const b=el('button',alt,BT,{textContent:t});b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);sube=v};b.onpointerup=b.onpointercancel=()=>sube=0}
  const t=el('button',alt,BT+';background:#b3202a',{textContent:'🏃 Turbo'});t.onpointerdown=e=>{t.setPointerCapture(e.pointerId);turbo=true};t.onpointerup=t.onpointercancel=()=>turbo=false}
 let antes=performance.now(),suelo=0,mirado=0;
 const quitar=w.scene.preRender.addEventListener(()=>{const t=performance.now(),dt=Math.min(.05,(t-antes)/1000);antes=t;
  if(cae){ /* caída libre o con paracaídas */
   p.rumbo+=jx*dt*1.2;p.v=abierto?p.v+(Math.max(0,-jy)*12+2-p.v)*Math.min(1,dt*2):p.v*(1-dt*.6);vy=abierto?vy+(6-vy)*Math.min(1,dt*3):Math.min(55,vy+9.8*dt);p.h-=vy*dt}
  else{p.rumbo+=jx*dt*(avion?.7:1.3);
   /* como al conducir: arriba acelera, abajo frena o da marcha atrás */
   const gas=-jy;p.v+=gas*(gas*p.v<0?30:avion?18:14)*dt;if(!avion&&Math.abs(gas)<.1)p.v*=Math.pow(.6,dt);
   p.v=Math.max(avion?30:-10,Math.min(turbo?(avion?130:60):(avion?80:30),p.v));p.h+=sube*(avion?35:20)*dt}
  p.lat+=Math.cos(p.rumbo)*p.v*dt/6378137;p.lon+=Math.sin(p.rumbo)*p.v*dt/(6378137*Math.cos(p.lat));
  if(t-mirado>(cae?200:700)){mirado=t;const g=w.scene.sampleHeightSupported&&w.scene.sampleHeight(C.Cartographic.fromRadians(p.lon,p.lat),w.entities.values);if(g>100&&g<p.h)suelo=g}
  if(cae){if(p.h<=(suelo||650)+1){const duro=vy>12;terminar();flash(duro?'¡Menudo golpe! Te faltó el paracaídas':'Has aterrizado');return}}
  else p.h=Math.min(2500,Math.max(p.h,suelo?suelo+(avion?60:5):560));
  if(dedo===null&&t-tocado>2000){mira=Math.atan2(Math.sin(mira),Math.cos(mira));const k=Math.min(1,dt*3);mira-=mira*k;incl+=((cae?-.55:-.28)-incl)*k}
  w.camera.lookAt(pos(),new C.HeadingPitchRange(p.rumbo+mira,incl,cae?16:avion?55:30));
  aviso.textContent=fallos===Z.length?'La malla oficial no responde':(cae?(abierto?'🪂 ':'⬇ '):avion?'✈ ':'🚁 ')+Math.round(p.h)+' m de altitud'});
 function terminar(){quitar();setTimeout(()=>{w.destroy();caja.remove()});window.volando=false;sesion=null;goTo(C.Math.toDegrees(p.lat),C.Math.toDegrees(p.lon));yaw=-p.rumbo;aparcados=[]}
 bajar.onclick=()=>{terminar();flash('Aterrizando…')};
 salir.onclick=()=>{
  if(!avion&&suelo&&p.h-suelo<12){terminar();return}
  cae=true;vy=0;sube=0;if(alt)alt.remove();salir.style.display=bajar.style.display='none';paraca.style.display='';
  w.entities.removeAll();
  pieza(.5,.6,.7,'#212933');pieza(.35,.35,.35,'#c49a7a',0,0,.55);pieza(.3,.22,.8,'#334d80',0,.17,-.75);pieza(.3,.22,.8,'#334d80',0,-.17,-.75)};
 paraca.onclick=()=>{abierto=true;paraca.style.display='none';pieza(2.2,5,.35,'#d62f2f',0,0,3.6);pieza(.05,.05,3,'#eeeeee',0,1.2,2);pieza(.05,.05,3,'#eeeeee',0,-1.2,2)};
}
/* aeronaves aparcadas solo en aeródromos y helipuertos (coordenadas aproximadas) */
const SITIOS=[[40.47200,-3.56300,true],[40.37070,-3.78500,true],[40.48080,-3.68690],[40.37550,-3.69700],[40.41850,-3.67050],[40.41695,-3.70345]]; /* el último: Puerta del Sol */
let aparcados=[];
window.heliSubir=()=>{if(driving)return false;const o=aparcados.find(o=>Math.hypot(o.x-me.x,o.z-me.z)<(o.avion?9:6));if(!o)return false;despegar(o.avion);return true};
function hueco(cx,cz,r0,radio){for(let r=r0;r<r0+60;r+=4)for(let a=0;a<6.28;a+=.4){const x=cx+Math.cos(a)*r,z=cz+Math.sin(a)*r;if(tileAt(x,z)&&!hit(x,z,radio)&&!aparcados.some(o=>Math.hypot(o.x-x,o.z-z)<14))return{x,z}}}
function dibuja(o){
 const b=mul(tr(o.x,GH(o.x,o.z),o.z),ry(o.a)),azul=[.09,.27,.63],negro=[.08,.08,.09];
 const caja=(x,y,z,l,h,f,c)=>part(b,mul(tr(x,y,z),sc(l,h,f)),c);
 caja(0,1.5,0,2,1.8,3.6,azul);caja(0,1.7,1.85,1.8,1,.15,[.6,.75,.85]);caja(0,1.7,-3.4,.45,.45,3.4,azul);caja(0,2.3,-5,.12,1.4,.5,azul);
 caja(0,2.65,0,.25,.5,.25,negro);caja(0,2.95,0,9,.08,.35,negro);caja(0,2.95,0,.35,.08,9,negro);
 for(const x of[-1,1]){caja(x,.15,0,.15,.15,3.4,negro);caja(x,.45,.8,.1,.5,.1,negro);caja(x,.45,-.8,.1,.5,.1,negro)}
}
function dibujaAvion(o){const b=mul(tr(o.x,GH(o.x,o.z),o.z),ry(o.a)),c=(x,y,z,l,h,f,k)=>part(b,mul(tr(x,y,z),sc(l,h,f)),k),bl=[.9,.9,.93],ro=[.7,.14,.16];
 c(0,1.5,0,1.4,1.4,9,bl);c(0,1.6,.8,11,.2,2,ro);c(0,1.7,-4,4,.15,1,ro);c(0,2.7,-4.1,.15,1.8,1,ro);c(0,1.5,4.7,.15,2,.12,[.1,.1,.1]);for(const x of[-1,0,1])c(x,.4,x?0:3,.25,.8,.5,[.08,.08,.09])}
window.heliDibuja=()=>{
 aparcados=aparcados.filter(o=>Math.hypot(o.x-me.x,o.z-me.z)<400);
 for(const[lat,lon,avion]of SITIOS){const[cx,cz]=XZ({lat,lon});if(Math.hypot(cx-me.x,cz-me.z)>250)continue;
  for(const tipo of avion?[false,true]:[false])if(!aparcados.some(o=>o.sitio===lat&&o.avion===tipo)){const h=hueco(cx,cz,tipo?20:4,tipo?6:3.5);if(h)aparcados.push({...h,a:0,sitio:lat,avion:tipo})}}
 /* de vez en cuando: en 1 de cada 3 cuadrículas de 500 m, siempre en las mismas */
 const i0=Math.floor(me.x/500),j0=Math.floor(me.z/500);
 for(let i=i0-1;i<=i0+1;i++)for(let j=j0-1;j<=j0+1;j++){if((((i*73856093)^(j*19349663))>>>0)%3)continue;
  const cx=(i+.5)*500,cz=(j+.5)*500,id=i+','+j;if(Math.hypot(cx-me.x,cz-me.z)>250||aparcados.some(o=>o.sitio===id))continue;
  const h=hueco(cx,cz,0,3.5);if(h)aparcados.push({...h,a:(i+j)&3,sitio:id,avion:false})}
 for(const o of aparcados)(o.avion?dibujaAvion:dibuja)(o);
};
})();
