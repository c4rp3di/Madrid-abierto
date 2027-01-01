'use strict';
/* Edificios del modelo 3D oficial de Madrid, convertidos con convert_madrid3d.py.
   Un archivo por bloque de 400 m: madrid3d/<i>_<j>.json
   Si no hay archivo (o se abre como file://), el juego sigue con OpenStreetMap. */
window.Madrid3D=(()=>{
  const mem=new Map();
  /* geometría compacta: enteros de 16 bits (2 cm) en base64, relativos al centro del bloque */
  const i16=s=>new Int16Array(Uint8Array.from(atob(s||''),c=>c.charCodeAt(0)).buffer);
  function abrir(b){if(!b.o)return b;const[ox,oz]=b.o;
    for(const k of['w','r']){const a=i16(b[k]),f=new Float32Array(a.length);for(let i=0;i<a.length;i++)f[i]=a[i]/50+(i%3==0?ox:i%3==2?oz:0);b[k]=f}
    const a=i16(b.v),f=new Float32Array(a.length);for(let i=0;i<a.length;i++){const m=i%5;f[i]=m>2?a[i]/30000:a[i]/50+(m==0?ox:m==2?oz:0)}b.v=f;return b}
  async function loadBlock(key,dbGet,dbPut){
    let data=null;const ac=new AbortController(),to=setTimeout(()=>ac.abort(),8000);
    /* primero lo que viene con el juego; si no hay, lo importado en el móvil */
    try{const r=await fetch('madrid3d/'+key.replace(',','_')+'.json',{signal:ac.signal});if(r.ok)data=(await r.json()).map(abrir)}
    catch(e){}
    finally{clearTimeout(to)}
    if(!data&&dbGet)data=await dbGet('m3:'+key);
    if(data&&data.length){mem.set(key,data);return data}
    return null;
  }
  const getBuildings=key=>mem.get(key)||[];
  const centro=p=>[p.reduce((s,q)=>s+q[0],0)/p.length,p.reduce((s,q)=>s+q[1],0)/p.length];
  /* sustituye en blds ([p,tags,id,cx,cz,oficial]) los edificios OSM cubiertos por el modelo oficial */
  function merge(blds,oficiales,mine,inPoly){
    const osm=blds.splice(0),usados=new Set(),etiquetados=new Set();
    const correos=b=>/Real Casa de Correos/i.test(b[1].name||''); /* se conserva: lleva el reloj */
    let n=0;
    for(const o of oficiales){
      const p=o.footprint.map(q=>[q[0],q[1]]);if(p.length<3)continue;
      const[cx,cz]=centro(p);if(!mine(cx,cz))continue;
      const par=o.n?null:osm.find(b=>inPoly(cx,cz,b[0]));
      if(par){if(correos(par))continue;usados.add(par)}
      const tg={...(par?par[1]:{})};delete tg['building:levels'];
      if(par){if(etiquetados.has(par)){delete tg.name;delete tg['addr:housenumber']}etiquetados.add(par)}
      tg.height=String(Math.max(3,o.height-o.roofHeight));
      blds.push([p,tg,par?par[2]:1000+(n++),cx,cz,o]);
    }
    /* OSM sigue donde el modelo oficial no llega */
    for(const b of osm)if(correos(b)||(!usados.has(b)&&!oficiales.some(o=>!o.n&&inPoly(b[3],b[4],o.footprint))))blds.push(b);
  }
  return{loadBlock,getBuildings,merge};
})();
