#!/usr/bin/env python3
import concurrent.futures
import json
import urllib.error
import urllib.request

URLS = {
  "i3s_city_2026": "https://geoportal.madrid.es/fsdescargas/IDEAM_WBGEOPORTAL/CARTOGRAFIA/CARTOGRAFIA_ACTUALIZADA/3D_EDIFICACIONES_CONSTRUCCIONES/I3S_SLPK/MODELADO_3D_MADRID.zip",
  "i3s_city_2025_historic": "https://geoportal.madrid.es/fsdescargas/IDEAM_WBGEOPORTAL/CARTOGRAFIA/CARTOGRAFIA_ACTUALIZADA/3D_EDIFICACIONES_CONSTRUCCIONES/I3S_SLPK/HISTORICO/MODELADO_3D_MADRID_2025.zip",
  "i3s_city_2026_servpub_mirror": "https://servpub.madrid.es/fsdescargas/IDEAM_WBGEOPORTAL/CARTOGRAFIA/CARTOGRAFIA_ACTUALIZADA/3D_EDIFICACIONES_CONSTRUCCIONES/I3S_SLPK/MODELADO_3D_MADRID.zip",
  "i3s_under_construction_2026": "https://geoportal.madrid.es/fsdescargas/IDEAM_WBGEOPORTAL/CARTOGRAFIA/CARTOGRAFIA_ACTUALIZADA/3D_EDIFICACIONES_CONSTRUCCIONES/I3S_SLPK/MODELADO_3D_MADRID_EN_CONSTRUCCION.zip",
  "buildings_2d_id3d": "https://geoportal.madrid.es/fsdescargas/IDEAM_WBGEOPORTAL/CARTOGRAFIA/CARTOGRAFIA_ACTUALIZADA/3D_EDIFICACIONES_CONSTRUCCIONES/01_EDIFICIO_P.zip",
  "theme01_3d_shapefiles": "https://geoportal.madrid.es/fsdescargas/IDEAM_WBGEOPORTAL/CARTOGRAFIA/CARTOGRAFIA_ACTUALIZADA/CM1000_SHAPE_TEMAS/T01_EDIFICACIONES_CONSTRUCCIONES_CERRAMIENTOS.zip",
}
HEADERS = {
  "User-Agent":"Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
  "Referer":"https://geoportal.madrid.es/IDEAM_WBGEOPORTAL/dataset.iam?id=ece2d15a-d16f-46e8-aaec-9576771b9997",
  "Origin":"https://geoportal.madrid.es",
  "Accept":"*/*",
}
def probe(item):
  name,url=item
  out={"name":name,"url":url}
  for mode,headers in [("HEAD",HEADERS),("RANGE",{**HEADERS,"Range":"bytes=0-0"})]:
    try:
      req=urllib.request.Request(url,headers=headers,method=mode if mode=="HEAD" else "GET")
      with urllib.request.urlopen(req,timeout=60) as r:
        sample=r.read(1) if mode=="RANGE" else b""
        out[mode.lower()]={"status":r.status,"contentType":r.headers.get("Content-Type"),"contentLength":r.headers.get("Content-Length"),"contentRange":r.headers.get("Content-Range"),"sampleBytes":len(sample)}
    except urllib.error.HTTPError as e:
      out[mode.lower()]={"status":e.code,"contentType":e.headers.get("Content-Type"),"contentLength":e.headers.get("Content-Length"),"preview":e.read(200).decode("utf-8","replace")}
    except Exception as e: out[mode.lower()]={"error":str(e)}
  return out
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
  print(json.dumps({"results":list(pool.map(probe,URLS.items()))},ensure_ascii=False,indent=2))
