'use strict';
/* Museo del Prado: se entra empujando la puerta, en el mismo lienzo. Cuadros reales (Wikipedia/Commons); salas recreadas. */
(()=>{
const OBRAS=[['Las meninas','Velázquez'],['La rendición de Breda','Velázquez'],['Las hilanderas','Velázquez'],['La maja vestida','Goya'],['El tres de mayo en Madrid','Goya'],['La familia de Carlos IV','Goya'],['El caballero de la mano en el pecho','El Greco'],['La Anunciación (Fra Angélico, Madrid)','Fra Angélico'],['El quitasol','Goya'],['El jardín de las delicias','El Bosco']];
let puerta=null,abre=0,abierta=false,x=1,z=0,anda=0,rumbo=Math.PI/2,r=null;
const flash2=t=>{flash(t)};
function sitio(){ /* la fachada oeste: avanzar hacia el este hasta topar con el edificio */
 const[x0,z0]=XZ({lat:40.41378,lon:-3.69340});if(!tileAt(x0,z0))return null;
 for(let d=0;d<130;d+=.5)if(hit(x0+d,z0,.3))return{x:x0+d-.7,z:z0};const[x1,z1]=XZ({lat:40.41378,lon:-3.69270});return{x:x1,z:z1}}
function preparar(){if(r)return;
 const sh=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);return o},p=gl.createProgram();
 gl.attachShader(p,sh(gl.VERTEX_SHADER,'#version 300 es\nlayout(location=0)in vec3 p;layout(location=1)in vec2 t;layout(location=2)in float l;uniform mat4 vp,m;out vec2 U;out float L;void main(){U=t;L=l;gl_Position=vp*m*vec4(p,1.);}'));
 gl.attachShader(p,sh(gl.FRAGMENT_SHADER,'#version 300 es\nprecision mediump float;in vec2 U;in float L;uniform vec3 col;uniform sampler2D s;uniform bool img;out vec4 o;void main(){o=img?texture(s,U):vec4(col*L,1.);}'));
 gl.linkProgram(p);
 const vao=a=>{const v=gl.createVertexArray();gl.bindVertexArray(v);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(a),gl.STATIC_DRAW);[[0,3,0],[1,2,3],[2,1,5]].forEach(([i,n,o])=>{gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,24,o*4)});return v};
 const c=[],Q=[0,1,2,0,2,3];
 for(const[eje,s,l]of[[0,1,.85],[0,-1,.85],[1,1,1],[1,-1,.7],[2,1,.75],[2,-1,.75]]){const P=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>{const v=[0,0,0];v[eje]=s*.5;v[(eje+1)%3]=a*.5;v[(eje+2)%3]=b*.5;return v});for(const i of Q)c.push(...P[i],0,0,l)}
 const cu=[],V=[[-.5,-.5,0,0,1],[.5,-.5,0,1,1],[.5,.5,0,1,0],[-.5,.5,0,0,0]];for(const i of Q)cu.push(...V[i],1);
 r={p,cubo:vao(c),plano:vao(cu),u:n=>gl.getUniformLocation(p,n),obras:[]};
 /* posiciones: a = hacia el fondo, b = lateral; ry mira hacia la sala */
 const P=[[6,-6.85,0],[6,6.85,Math.PI],[10,-6.85,0],[10,6.85,Math.PI],[18,-6.85,0],[18,6.85,Math.PI],[28,-6.85,0],[28,6.85,Math.PI],[35.85,-3,-Math.PI/2],[35.85,3,-Math.PI/2]];
 OBRAS.forEach(([t,autor],i)=>{const o={t,autor,a:P[i][0],b:P[i][1],g:P[i][2],w:2.4,h:2,tex:null};r.obras.push(o);
  fetch('https://es.wikipedia.org/w/api.php?action=query&format=json&origin=*&redirects=1&prop=pageimages&pithumbsize=640&titles='+encodeURIComponent(t)).then(q=>q.json()).then(j=>{const u=Object.values(j.query.pages)[0].thumbnail.source,im=new Image();im.crossOrigin='anonymous';
   im.onload=()=>{const k=Math.min(3/im.width,2.8/im.height);o.w=im.width*k;o.h=im.height*k;o.tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,o.tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im);gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)};im.src=u}).catch(()=>{})})}
window.museoEmpujar=()=>{if(window.dentro)return true;if(!puerta||Math.hypot(puerta.x-me.x,puerta.z-me.z)>3)return false;abierta=true;me.push=.35;flash2('Puerta abierta: entra');return true};
function cubo(m,col){gl.uniformMatrix4fv(r.u('m'),false,m);gl.uniform3fv(r.u('col'),col);gl.drawArrays(gl.TRIANGLES,0,36)}
const caja=(X,Y,Z,l,h,f,col)=>cubo(mul(tr(X,Y,Z),sc(l,h,f)),col);
function usar(vp){gl.useProgram(r.p);gl.uniformMatrix4fv(r.u('vp'),false,vp);gl.uniform1i(r.u('img'),0);gl.uniform1i(r.u('s'),0);gl.disable(gl.CULL_FACE);gl.bindVertexArray(r.cubo)}
/* puerta en la calle: se dibuja después de la ciudad */
window.museoPuerta=(vp,dt)=>{
 if(!puerta){puerta=sitio();if(!puerta)return}
 if(Math.hypot(puerta.x-me.x,puerta.z-me.z)>90){abierta=false;abre=0;return}
 preparar();const cull=gl.isEnabled(gl.CULL_FACE);usar(vp);const y=GH(puerta.x,puerta.z);abre+=((abierta?1:0)-abre)*Math.min(1,dt*4);
 const piedra=[.82,.78,.7],madera=[.36,.2,.1];caja(puerta.x+.25,y+1.6,puerta.z-1.35,.4,3.2,.3,piedra);caja(puerta.x+.25,y+1.6,puerta.z+1.35,.4,3.2,.3,piedra);caja(puerta.x+.25,y+3.35,puerta.z,.45,.35,3.1,piedra);caja(puerta.x+.66,y+1.55,puerta.z,.05,3.1,2.4,[.06,.05,.04]);
 for(const s of[-1,1])cubo(mul(tr(puerta.x+.2,y+1.55,puerta.z+s*1.2),mul(ry(-s*abre*1.6),mul(tr(0,0,-s*.6),sc(.1,3.1,1.18)))),madera);
 if(cull)gl.enable(gl.CULL_FACE);
 if(abre>.8&&Math.abs(me.x-puerta.x)<1.1&&Math.abs(me.z-puerta.z)<1.2&&!driving){window.dentro=true;x=1.6;z=0;yaw=-Math.PI/2;rumbo=Math.PI/2}
};
let cartel;
window.museoFrame=(now,dt,w,h)=>{
 if(!window.dentro){if(cartel)cartel.textContent='';return false}
 preparar();const y0=GH(puerta.x,puerta.z),X=puerta.x,Z=puerta.z;
 const ix=jx+(keys.d?1:0)-(keys.a?1:0),iy=jy+(keys.s?1:0)-(keys.w?1:0),il=Math.min(1,Math.hypot(ix,iy));
 if(il>.08){const f=-iy,dx=-Math.sin(yaw)*f+Math.cos(yaw)*ix,dz=-Math.cos(yaw)*f-Math.sin(yaw)*ix,l=Math.hypot(dx,dz),v=(running?5:2.8)*il*dt/l;
  let nx=x+dx*v,nz=Math.max(-6.5,Math.min(6.5,z+dz*v));
  for(const t of[12,24])if(Math.abs(nx-t)<.45&&Math.abs(nz)>1.7)nx=x; /* tabiques con paso central */
  x=Math.max(.3,Math.min(35.5,nx));z=nz;rumbo=Math.atan2(dx,dz);anda+=dt*il*1.6}else anda=0;
 if(x<.5&&Math.abs(z)<1.3){window.dentro=false;abierta=false;me.x=puerta.x-2.5;me.z=puerta.z;me.a=-Math.PI/2;yaw=Math.PI/2;return false}
 const fwd=[-Math.sin(yaw)*Math.cos(pitch),-Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch)],d=first?0:3.2;
 const ex=Math.max(.2,Math.min(35.7,x-fwd[0]*d)),ez=Math.max(-6.7,Math.min(6.7,z-fwd[2]*d)),eye=[X+ex,y0+Math.max(.5,Math.min(5.6,1.7-fwd[1]*d+(first?0:.3))),Z+ez];
 const vp=mul(persp(w<h?1.25:.95,w/h,.15,80),look(eye,[eye[0]+fwd[0],eye[1]+fwd[1],eye[2]+fwd[2]]));
 gl.viewport(0,0,w,h);gl.clearColor(.1,.08,.07,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 const cull=gl.isEnabled(gl.CULL_FACE);usar(vp);
 for(let i=0;i<18;i++)caja(X+i*2+1,y0-.1,Z,2,.2,14,i%2?[.55,.4,.26]:[.5,.36,.23]);
 caja(X+18,y0+6.1,Z,36,.2,14,[.95,.93,.88]);const muro=[.5,.16,.16];
 for(const s of[-1,1]){caja(X+18,y0+3,Z+s*7.1,36,6,.2,muro);caja(X+18,y0+.25,Z+s*6.95,36,.5,.1,[.2,.14,.1]);for(const t of[12,24])caja(X+t,y0+3,Z+s*4.4,.3,6,5.2,[.78,.72,.62])}
 caja(X+36.1,y0+3,Z,.2,6,14,muro);for(const s of[-1,1])caja(X-.1,y0+3,Z+s*4.2,.2,6,5.6,muro);caja(X-.1,y0+4.6,Z,.2,2.8,2.8,muro);caja(X-.05,y0+1.55,Z,.05,3.1,2.6,[.75,.85,.95]);
 let cerca=null;
 for(const o of r.obras){const b=mul(tr(X+o.a,y0+2.3,Z+o.b),ry(o.g));cubo(mul(b,sc(o.w+.3,o.h+.3,.08)),[.8,.62,.22]);
  if(o.tex){gl.bindVertexArray(r.plano);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,o.tex);gl.uniform1i(r.u('img'),1);gl.uniformMatrix4fv(r.u('m'),false,mul(b,mul(tr(0,0,.06),sc(o.w,o.h,1))));gl.drawArrays(gl.TRIANGLES,0,6);gl.uniform1i(r.u('img'),0);gl.bindVertexArray(r.cubo)}
  if(Math.hypot(x-o.a,z-o.b)<3.2)cerca=o}
 if(!first){const b=mul(tr(X+x,y0,Z+z),ry(rumbo)),sw=Math.sin(anda*4)*.55,camisa=[.13,.16,.2],piel=[.87,.66,.5],pz=(m,c)=>cubo(mul(b,m),c);
  for(const s of[-1,1]){pz(mul(tr(s*.12,.85,0),mul(rx(sw*s),mul(tr(0,-.4,0),sc(.18,.82,.2)))),[.2,.3,.5]);pz(mul(tr(s*.33,1.45,0),mul(rx(-sw*s*.8),mul(tr(0,-.3,0),sc(.13,.65,.15)))),camisa)}
  pz(mul(tr(0,1.18,0),sc(.5,.68,.28)),camisa);pz(mul(tr(0,1.71,0),sc(.29,.31,.29)),piel);pz(mul(tr(0,1.89,-.02),sc(.32,.1,.33)),[.2,.13,.08])}
 if(cull)gl.enable(gl.CULL_FACE);
 cartel||=document.body.appendChild(Object.assign(document.createElement('div'),{style:'position:fixed;left:10px;right:10px;top:40%;transform:translateY(160px);text-align:center;color:#fff;font:16px sans-serif;text-shadow:0 0 5px #000;pointer-events:none'}));
 cartel.textContent=cerca?cerca.t.replace(/ \(.*/,'')+' · '+cerca.autor:'';
 $('hud').textContent='Museo del Prado · salas recreadas';$('msg').textContent='';return true};
})();
