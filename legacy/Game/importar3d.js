'use strict';
/* Importa en el propio móvil el .zip por distrito (Shapefile Multipatch, ETRS89 UTM 30N) */
(()=>{
const LAT=40.41695,LON=-3.70345,kx=111320*Math.cos(LAT*Math.PI/180),kz=110574;
const URL_CENTRO='https://geoportal.madrid.es/fsdescargas/IDEAM_WBGEOPORTAL/CARTOGRAFIA/CARTOGRAFIA_ACTUALIZADA/3D_EDIFICACIONES_CONSTRUCCIONES/DISTRITOS/VISOR_3D_MULTIPATCH_ACTUALIZADO/01_Centro.zip';
function xz(e,n){const a=6378137,f=1/298.257222101,k=.9996,e2=f*(2-f),p2=e2/(1-e2),mu=n/k/(a*(1-e2/4-3*e2**2/64-5*e2**3/256)),e1=(1-Math.sqrt(1-e2))/(1+Math.sqrt(1-e2)),
p=mu+(3*e1/2-27*e1**3/32)*Math.sin(2*mu)+(21*e1**2/16-55*e1**4/32)*Math.sin(4*mu)+151*e1**3/96*Math.sin(6*mu),s=Math.sin(p),c=Math.cos(p),t=Math.tan(p),C=p2*c*c,T=t*t,
N=a/Math.sqrt(1-e2*s*s),R=a*(1-e2)/(1-e2*s*s)**1.5,D=(e-5e5)/(N*k),
lat=p-N*t/R*(D*D/2-(5+3*T+10*C-4*C*C-9*p2)*D**4/24+(61+90*T+298*C+45*T*T-252*p2-3*C*C)*D**6/720),
lon=(D-(1+2*T+C)*D**3/6+(5-2*C+28*T-3*C*C+8*p2+24*T*T)*D**5/120)/c;
return[(-3+lon*180/Math.PI-LON)*kx,-(lat*180/Math.PI-LAT)*kz]}
async function unzip(buf,out){const v=new DataView(buf);let e=buf.byteLength-22;while(e>=0&&v.getUint32(e,true)!==0x06054b50)e--;if(e<0)throw Error('no es un .zip válido');
 let o=v.getUint32(e+16,true);for(let i=v.getUint16(e+10,true);i>0;i--){const m=v.getUint16(o+10,true),len=v.getUint32(o+20,true),nl=v.getUint16(o+28,true),loc=v.getUint32(o+42,true),
 name=new TextDecoder().decode(new Uint8Array(buf,o+46,nl)).toLowerCase();o+=46+nl+v.getUint16(o+30,true)+v.getUint16(o+32,true);
 if(!/\.(shp|dbf|zip)$/.test(name))continue;const ini=loc+30+v.getUint16(loc+26,true)+v.getUint16(loc+28,true);let d=buf.slice(ini,ini+len);
 if(m===8)d=await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();else if(m)throw Error('compresión no admitida');
 if(name.endsWith('.zip'))await unzip(d,out);else out[name]=d}return out}
function ids(buf){const v=new DataView(buf),n=v.getUint32(4,true),h=v.getUint16(8,true),r=v.getUint16(10,true),td=new TextDecoder('latin1');let off=1,col=null;
 for(let o=32;o<h-1&&v.getUint8(o)!==13;o+=32){const nom=td.decode(new Uint8Array(buf,o,11)).split('\0')[0].toUpperCase(),t=v.getUint8(o+16);if(nom==='ID_3D')col=[off,t];off+=t}
 return Array.from({length:n},(_,i)=>col?td.decode(new Uint8Array(buf,h+i*r+col[0],col[1])).trim():'#'+i)}
function*shapes(buf){const v=new DataView(buf);for(let o=100;o+8<=buf.byteLength;){const len=v.getUint32(o+4)*2,s=o+8;o=s+len;const t=v.getInt32(s,true);
 if(![5,15,25,31].includes(t)){yield{t,parts:[]};continue}
 const np=v.getInt32(s+36,true),n=v.getInt32(s+40,true);let q=s+44;const ini=[];for(let i=0;i<np;i++,q+=4)ini.push(v.getInt32(q,true));ini.push(n);
 const tipos=[];if(t===31)for(let i=0;i<np;i++,q+=4)tipos.push(v.getInt32(q,true));
 const z=q+16*n+16,pts=[];for(let i=0;i<n;i++)pts.push([v.getFloat64(q+16*i,true),v.getFloat64(q+16*i+8,true),t===15||t===31?v.getFloat64(z+8*i,true):0]);
 yield{t,parts:ini.slice(0,-1).map((a,i)=>[tipos[i],pts.slice(a,ini[i+1])])}}}
const area=r=>r.reduce((s,p,i)=>{const q=r[(i+1)%r.length];return s+p[0]*q[1]-q[0]*p[1]},0)/2;
function normal(a,b,c){const u=[0,1,2].map(i=>b[i]-a[i]),w=[0,1,2].map(i=>c[i]-a[i]);return[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]]}
function ears(p){p=p.slice();const f=p[0],l=p[p.length-1];if(p.length>1&&f.every((x,i)=>x===l[i]))p.pop();if(p.length<3)return[];
 const n=[0,0,0];p.forEach((a,i)=>{const b=p[(i+1)%p.length];for(let k=0;k<3;k++){const x=(k+1)%3,y=(k+2)%3;n[k]+=(a[x]-b[x])*(a[y]+b[y])}});
 const d=[0,1,2].reduce((m,k)=>Math.abs(n[k])>Math.abs(n[m])?k:m,0),q=p.map(v=>[v[(d+1)%3],v[(d+2)%3]]),sg=n[d]>=0?1:-1,
 cr=(a,b,c)=>((q[b][0]-q[a][0])*(q[c][1]-q[a][1])-(q[b][1]-q[a][1])*(q[c][0]-q[a][0]))*sg,id=p.map((_,i)=>i),out=[];
 while(id.length>3){let ok=false;for(let k=0;k<id.length;k++){const A=id[(k+id.length-1)%id.length],B=id[k],C=id[(k+1)%id.length];
  if(cr(A,B,C)<=1e-9||id.some(j=>j!==A&&j!==B&&j!==C&&cr(A,B,j)>=0&&cr(B,C,j)>=0&&cr(C,A,j)>=0))continue;out.push([p[A],p[B],p[C]]);id.splice(k,1);ok=true;break}if(!ok)break}
 if(id.length===3)out.push(id.map(i=>p[i]));return out}
function tris(parts){const o=[];for(const[t,p]of parts){if(t===0)for(let i=0;i+2<p.length;i++)o.push([p[i],p[i+1],p[i+2]]);else if(t===1)for(let i=1;i+1<p.length;i++)o.push([p[0],p[i],p[i+1]]);else if(t===2||t===4||t===5)o.push(...ears(p))}return o}
/* sin capa 2D: la planta es la envolvente convexa (pierde patios y entrantes) */
function hull(p){p=p.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]);const half=l=>{const h=[];for(const c of l){while(h.length>1&&(h.at(-1)[0]-h.at(-2)[0])*(c[1]-h.at(-2)[1])-(h.at(-1)[1]-h.at(-2)[1])*(c[0]-h.at(-2)[0])<=0)h.pop();h.push(c)}h.pop();return h};return half(p).concat(half(p.slice().reverse()))}
const r2=x=>Math.round(x*100)/100;
function convertir(files){
 const geo=new Map(),plan=new Map();
 for(const name in files){if(!name.endsWith('.shp'))continue;const dbf=files[name.slice(0,-3)+'dbf'],id=dbf?ids(dbf):[];let i=0;
  for(const s of shapes(files[name])){const k=id[i]??'#'+i;i++;
   if(s.t===31){if(!geo.has(k))geo.set(k,[]);for(const t of tris(s.parts))geo.get(k).push(t)}
   else if(!k.startsWith('#'))for(const[,r]of s.parts)if(area(r)<0){if(!plan.has(k))plan.set(k,[]);plan.get(k).push(r)}}}
 if(!geo.size)throw Error('no hay ninguna capa multipatch en el archivo');
 const blocks={};let n=0,sin=0;
 for(const[id,T]of geo){if(!T.length)continue;let lo=Infinity,hi=-Infinity;for(const t of T)for(const v of t){lo=Math.min(lo,v[2]);hi=Math.max(hi,v[2])}
  /* alero: mediana, ponderada por superficie en planta, de las cubiertas (una cornisa baja ya no manda) */
  const C=[];let tot=0;for(const t of T){const m=normal(...t),L=Math.hypot(...m),z=(t[0][2]+t[1][2]+t[2][2])/3;if(L>1e-6&&Math.abs(m[2])/L>.3&&z>lo+2){const w=Math.abs(m[2])/2;C.push([Math.min(t[0][2],t[1][2],t[2][2]),w]);tot+=w}}
  C.sort((x,y)=>x[0]-y[0]);let eave=hi,ac=0;for(const[z,w]of C){ac+=w;if(ac>=tot/2){eave=z;break}}
  if(eave-lo<3)eave=Math.min(hi,lo+3);const roof=[];
  if(hi-eave>.2)for(const t of T){if(Math.max(t[0][2],t[1][2],t[2][2])<=eave+.05)continue;const c=[];
   for(let i=0;i<3;i++){const a=t[i],b=t[(i+1)%3];if(a[2]>=eave)c.push(a);if((a[2]>=eave)!==(b[2]>=eave)){const f=(eave-a[2])/(b[2]-a[2]);c.push(a.map((x,j)=>x+(b[j]-x)*f))}}
   for(let i=1;i+1<c.length;i++)for(const v of[c[0],c[i],c[i+1]]){const[x,z]=xz(v[0],v[1]);roof.push(r2(x),r2(v[2]-eave),r2(z))}}
  let rings=plan.get(id);if(!rings){rings=[hull(T.flat())];sin++}
  rings.forEach((r,k)=>{const f=r.map(p=>xz(p[0],p[1]).map(r2));if(f.length>1&&String(f[0])===String(f.at(-1)))f.pop();if(f.length<3)return;
   const cx=f.reduce((s,p)=>s+p[0],0)/f.length,cz=f.reduce((s,p)=>s+p[1],0)/f.length;n++;
   (blocks[Math.floor(cx/400)+','+Math.floor(cz/400)]||=[]).push({id,footprint:f,height:r2(hi-lo),roofHeight:r2(hi-eave),roofType:hi-eave>.2?'inclinada':'plana',roof:k?[]:roof})})}
 return{blocks,n,sin}}
if(typeof document==='undefined'){globalThis.__m3={unzip,convertir};return}
function guardar(blocks){return new Promise((ok,ko)=>{const r=indexedDB.open('madrid-abierto',1);r.onupgradeneeded=()=>r.result.createObjectStore('t');r.onerror=()=>ko(r.error);
 r.onsuccess=()=>{const tx=r.result.transaction('t','readwrite'),s=tx.objectStore('t');for(const k in blocks){const g=s.get('m3:'+k);g.onsuccess=()=>{const nue=new Set(blocks[k].map(b=>b.id));s.put([...(g.result||[]).filter(b=>!nue.has(b.id)),...blocks[k]],'m3:'+k)}}
 tx.oncomplete=ok;tx.onerror=tx.onabort=()=>ko(tx.error||Error('sin espacio'))}})}
const el=(t,p,o)=>p.appendChild(Object.assign(document.createElement(t),o));
const d=el('div',document.body,{});d.style.cssText='position:fixed;inset:auto 12px 80px;z-index:50;display:none;background:#1b1e25;color:#fff;border-radius:12px;padding:14px;font:15px sans-serif;text-align:center';
el('p',d,{textContent:'Edificios oficiales de Madrid'});
const bd=el('button',d,{textContent:'⬇ Descargar Centro'}),bf=el('button',d,{textContent:'📂 Añadir .zip'}),bx=el('button',d,{textContent:'✕'}),
 inp=el('input',d,{type:'file',accept:'.zip',multiple:true,hidden:true}),msg=el('p',d,{});
[bd,bf,bx].forEach(b=>b.style.cssText='margin:4px;padding:10px');
async function importar(bufs){try{msg.textContent='Convirtiendo… puede tardar';await new Promise(r=>setTimeout(r,50));
 const files={};for(let i=0;i<bufs.length;i++){const f=await unzip(bufs[i],{});for(const k in f)files[i+'/'+k]=f[k]}
 const r=convertir(files);await guardar(r.blocks);msg.textContent=r.n+' edificios importados'+(r.sin?' ('+r.sin+' sin planta 2D)':'')+'. Recargando…';setTimeout(()=>location.reload(),2500)}
 catch(e){msg.textContent='No se pudo importar: '+e.message}}
bd.onclick=async()=>{msg.textContent='Descargando…';try{const r=await fetch(URL_CENTRO);if(!r.ok)throw Error();await importar([await r.arrayBuffer()])}
 catch(e){msg.textContent='El juego no puede bajarlo solo. ';el('a',msg,{href:URL_CENTRO,textContent:'Descárgalo aquí',style:'color:#8ab4ff'});el('span',msg,{textContent:' y después usa «Añadir .zip».'})}};
bf.onclick=()=>inp.click();
/* el selector puede dar un solo archivo cada vez: se van acumulando y se convierten juntos */
const cola=[],bc=el('button',d,{textContent:'▶ Convertir'});bc.style.cssText='margin:4px;padding:10px;display:none';
inp.onchange=()=>{for(const f of inp.files)if(!cola.some(c=>c.name===f.name&&c.size===f.size))cola.push(f);inp.value='';
 msg.textContent='Añadidos: '+cola.map(f=>f.name).join(', ')+'. Añade otro o pulsa «Convertir».';bc.style.display=cola.length?'':'none'};
bc.onclick=async()=>{bc.disabled=true;try{await importar(await Promise.all(cola.map(f=>f.arrayBuffer())))}catch(e){msg.textContent='No se pudo leer: '+e.message}bc.disabled=false};
bx.onclick=()=>d.style.display='none';
const b=el('button',document.getElementById('bar'),{textContent:'🏛 Edificios'});b.onclick=()=>d.style.display='block';
})();
