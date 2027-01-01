#!/usr/bin/env python3
import concurrent.futures
import json
import urllib.error
import urllib.parse
import urllib.request

BASE="https://services-eu1.arcgis.com/UrtTdLP2PYSxwtI6/arcgis/rest/services/"
LAYERS={
 "districts":("DISTRITOS_PARA_DESCARGA","FID,NOMBRE,COD_DIS_TX,URL_DIS","1=1",200),
 "barrios":("BARRIOS_PARA_DESCARGA","FID,NOMBRE,COD_BAR,URL_MULTI,URL_IFC","1=1",5),
 "manzanas":("MANZANAS_PARA_DESCARGA","FID,COD_MANZAN,URL_MULTIP,URL_OBJ","1=1",5),
}
HEADERS={"User-Agent":"Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36","Accept":"*/*"}
def get_json(url):
 req=urllib.request.Request(url,headers=HEADERS)
 with urllib.request.urlopen(req,timeout=60) as r:return json.loads(r.read())
def get_features(name,fields,where,limit):
 url=BASE+name+"/FeatureServer/0/query?"+urllib.parse.urlencode({"where":where,"outFields":fields,"returnGeometry":"false","resultRecordCount":limit,"f":"json"})
 return get_json(url).get("features",[])
targets=[]
for group,(name,fields,where,limit) in LAYERS.items():
 features=get_features(name,fields,where,limit)
 for feature in features:
  a=feature["attributes"]
  for key,value in a.items():
   if key.startswith("URL_") and value:
    targets.append({"group":group,"label":a.get("NOMBRE") or a.get("COD_MANZAN"),"field":key,"url":value})
# Add every district feature, and a small set of barrio/block samples.
def probe(item):
 out={k:item[k] for k in ("group","label","field","url")}
 for host in ("geoportal.madrid.es","servpub.madrid.es"):
  url=urllib.parse.quote(out["url"].replace("geoportal.madrid.es",host),safe=":/?&=%")
  host_result={}
  for mode,headers in (("head",HEADERS),("range",{**HEADERS,"Range":"bytes=0-0"})):
   try:
    req=urllib.request.Request(url,headers=headers,method="HEAD" if mode=="head" else "GET")
    with urllib.request.urlopen(req,timeout=60) as r:
     sample=r.read(1) if mode=="range" else b""
     host_result[mode]={"status":r.status,"contentType":r.headers.get("Content-Type"),"contentLength":r.headers.get("Content-Length"),"contentRange":r.headers.get("Content-Range"),"sampleBytes":len(sample)}
   except urllib.error.HTTPError as e:
    host_result[mode]={"status":e.code,"contentType":e.headers.get("Content-Type"),"contentLength":e.headers.get("Content-Length"),"preview":e.read(120).decode("utf-8","replace")}
   except Exception as e:host_result[mode]={"error":str(e)}
  out[host]=host_result
 return out
with concurrent.futures.ThreadPoolExecutor(max_workers=10) as pool:
 results=list(pool.map(probe,targets))
print(json.dumps({"targets":len(targets),"groups":{g:sum(x["group"]==g for x in targets) for g in LAYERS},"results":results},ensure_ascii=False,indent=2))
