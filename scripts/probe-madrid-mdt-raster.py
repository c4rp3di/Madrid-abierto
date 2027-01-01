#!/usr/bin/env python3
import json, urllib.parse, urllib.request, struct, tempfile, os
from pyproj import Transformer

BASE="https://servpub.madrid.es/georaster/ELEVACIONES/MDT_ACTUALIZADO/ows"
POINTS={
 "REDNAP_847001":(-3.772128250,40.394083056),
 "REDNAP_847003":(-3.768763389,40.395839639),
 "REDNAP_847004":(-3.763620194,40.399783056),
 "REDNAP_847017":(-3.723435028,40.437310167),
}
T=Transformer.from_crs("EPSG:4326","EPSG:25830",always_xy=True)
def get(params):
 url=BASE+"?"+urllib.parse.urlencode(params)
 req=urllib.request.Request(url,headers={"User-Agent":"Madrid-Abierto-terrain-validation/1.0"})
 with urllib.request.urlopen(req,timeout=60) as r:
  return r.status,r.headers.get("Content-Type",""),r.read(),url
out={"wcs":[],"geotiff":[]}
for version in ["1.0.0","1.1.1","2.0.1"]:
 try:
  status,ct,data,url=get({"service":"WCS","version":version,"request":"GetCapabilities"})
  out["wcs"].append({"version":version,"http":status,"contentType":ct,"bytes":len(data),"preview":data[:1200].decode("utf-8","replace")})
 except Exception as e: out["wcs"].append({"version":version,"error":str(e)})
for name,(lon,lat) in POINTS.items():
 x,y=T.transform(lon,lat)
 params={"service":"WMS","version":"1.3.0","request":"GetMap","layers":"MDT_ACTUALIZADO","styles":"","crs":"EPSG:25830","bbox":f"{x-10},{y-10},{x+10},{y+10}","width":"200","height":"200","format":"image/geotiff","transparent":"false"}
 try:
  status,ct,data,url=get(params)
  rec={"point":name,"http":status,"contentType":ct,"bytes":len(data),"magic":data[:16].hex(),"url":url}
  if data[:4].hex() in ("49492a00","4d4d002a"):
   try:
    import rasterio
    with tempfile.NamedTemporaryFile(suffix=".tif",delete=False) as f: f.write(data); path=f.name
    with rasterio.open(path) as ds:
     rec.update({"driver":ds.driver,"crs":str(ds.crs),"transform":str(ds.transform),"dtype":str(ds.dtypes),"colorinterp":[str(x) for x in ds.colorinterp],"colormapEntries":len(ds.colormap(1)) if ds.colorinterp[0].name == "palette" else 0,"colormapSample":list(ds.colormap(1).items())[:5] if ds.colorinterp[0].name == "palette" else [],"nodata":ds.nodata,"bounds":str(ds.bounds),"sample_center":float(ds.read(1)[100,100]),"min":float(ds.read(1).min()),"max":float(ds.read(1).max())})
    os.unlink(path)
   except Exception as e: rec["rasterReadError"]=str(e)
  else: rec["preview"]=data[:300].decode("utf-8","replace")
  out["geotiff"].append(rec)
 except Exception as e: out["geotiff"].append({"point":name,"error":str(e)})
print(json.dumps(out,ensure_ascii=False,indent=2))
