#!/usr/bin/env python3
import base64
import gzip
import hashlib
import json
import urllib.request
from pathlib import Path
from osgeo import gdal
import numpy as np

URLS=[
 "https://cdn.proj.org/us_nga_egm96_15.tif",
 "https://raw.githubusercontent.com/OSGeo/PROJ-data/master/us_nga/us_nga_egm96_15.tif",
]
path=Path("/tmp/us_nga_egm96_15.tif")
attempts=[]
for url in URLS:
 try:
  request=urllib.request.Request(url,headers={"User-Agent":"Madrid-Abierto-EGM96-verifier/1.0"})
  with urllib.request.urlopen(request,timeout=120) as response:
   data=response.read()
   path.write_bytes(data)
   attempts.append({"url":url,"status":response.status,"bytes":len(data),"contentType":response.headers.get("Content-Type")})
   break
 except Exception as exc:
  attempts.append({"url":url,"error":str(exc)})
if not path.exists(): raise RuntimeError(f"Unable to download EGM96 grid: {attempts}")
dataset=gdal.Open(str(path))
if dataset is None: raise RuntimeError("GDAL could not open EGM96 GeoTIFF")
band=dataset.GetRasterBand(1)
array=band.ReadAsArray().astype(np.float64)
gt=dataset.GetGeoTransform()
projection=dataset.GetProjection()
if (dataset.RasterXSize,dataset.RasterYSize)!=(1440,721):
 raise RuntimeError(f"Unexpected grid dimensions {dataset.RasterXSize}x{dataset.RasterYSize}")
if abs(gt[0]+180.125)>1e-8 or abs(gt[1]-0.25)>1e-8 or abs(gt[3]-90.125)>1e-8 or abs(gt[5]+0.25)>1e-8:
 raise RuntimeError(f"Unexpected geotransform {gt}")
def sample(lon,lat):
 x=(lon-gt[0])/gt[1]-0.5
 y=(lat-gt[3])/gt[5]-0.5
 x0=int(np.floor(x)); y0=int(np.floor(y))
 tx=x-x0; ty=y-y0
 x1=min(x0+1,array.shape[1]-1); y1=min(y0+1,array.shape[0]-1)
 return float(array[y0,x0]*(1-tx)*(1-ty)+array[y0,x1]*tx*(1-ty)+array[y1,x0]*(1-tx)*ty+array[y1,x1]*tx*ty)
points={
 "Centro":(-3.70345,40.41695),
 "Fuencarral-El Pardo":(-3.768,40.505),
 "Hortaleza":(-3.635,40.468),
 "Villa de Vallecas":(-3.615,40.375),
 "Latina":(-3.755,40.395),
 "IFEMA":(-3.616667,40.463000),
 "REDNAP 847017":(-3.534,40.559),
 "Moratalaz":(-3.644,40.407),
}
values={name:{"longitude":p[0],"latitude":p[1],"N_EGM96_m":sample(*p)} for name,p in points.items()}
# EGM08-REDNAP local comparison at Madrid, using the official ASC file versioned in the repository.
asc=Path("data/geodesia/EGM08_REDNAP.asc")
if asc.exists():
 lines=asc.read_text().splitlines()
 header={}
 for line in lines[:6]:
  parts=line.split()
  if len(parts)==2: header[parts[0].lower()]=float(parts[1])
 samples=np.fromstring(" ".join(lines[6:]),sep=" ",dtype=np.float64)
 if samples.size!=int(header["ncols"]*header["nrows"]):
  raise RuntimeError(f"Unexpected EGM08-REDNAP sample count: {samples.size}")
 grid=samples.reshape(int(header["nrows"]),int(header["ncols"]))
 # IGN ASC is wrapped into short text lines; coordinates refer to cell centres and rows run north-to-south.
 def sample_rednap(lon,lat):
  cell=header["cellsize"]
  x=(lon-header["xllcenter"])/cell
  north=header["yllcenter"]+(header["nrows"]-1)*cell
  y=(north-lat)/cell
  x0=int(np.floor(x));y0=int(np.floor(y));tx=x-x0;ty=y-y0
  x1=min(x0+1,grid.shape[1]-1);y1=min(y0+1,grid.shape[0]-1)
  return float(grid[y0,x0]*(1-tx)*(1-ty)+grid[y0,x1]*tx*(1-ty)+grid[y1,x0]*(1-tx)*ty+grid[y1,x1]*tx*ty)
 for name,p in points.items():
  values[name]["N_EGM08_REDNAP_m"]=sample_rednap(*p)
  values[name]["EGM08_RED_minus_EGM96_m"]=values[name]["N_EGM08_REDNAP_m"]-values[name]["N_EGM96_m"]
# Signed centimetre grid, little-endian, north-to-south rows.
encoded=np.rint(array*100).astype("<i2")
binary=encoded.tobytes(order="C")
out=Path("/tmp/EGM96_15CM_LE.bin")
out.write_bytes(binary)
compressed=gzip.compress(binary,compresslevel=9,mtime=0)
encoded=base64.b64encode(compressed).decode("ascii")
asset_path=Path("data/geodesia/EGM96_15CM_LE.bin.gz.b64")
stored_compressed=base64.b64decode(asset_path.read_text().strip())
stored_binary=gzip.decompress(stored_compressed)
if stored_binary!=binary:
 raise RuntimeError("Committed EGM96 Base64/GZIP asset does not match the verified NGA grid")
metadata={
 "name":"EGM96 15-minute geoid undulation grid",
 "source":"https://cdn.proj.org/us_nga_egm96_15.tif",
 "sourceProvenance":"NGA EGM96, distributed in PROJ-data; public-domain source grid",
 "license":"Public domain (NGA EGM96)",
 "sha256":hashlib.sha256(binary).hexdigest(),
 "bytes":len(binary),
 "gzipBytes":len(compressed),
 "gzipBase64Chars":len(encoded),
 "gzipSha256":hashlib.sha256(compressed).hexdigest(),
 "columns":dataset.RasterXSize,
 "rows":dataset.RasterYSize,
 "longitudeWestCellCenter":-180.0,
 "latitudeNorthCellCenter":90.0,
 "cellSizeDegrees":0.25,
 "encoding":"signed Int16 centimetres, little-endian; row 0 north; rows north-to-south",
 "formula":"h_ellipsoidal = H_EGM96 + N_EGM96"
}
Path("/tmp/EGM96_15CM_LE.json").write_text(json.dumps(metadata,ensure_ascii=False,indent=2)+"\\n")
print(json.dumps({
 "sources":attempts,"driver":dataset.GetDriver().ShortName,
 "dimensions":{"columns":dataset.RasterXSize,"rows":dataset.RasterYSize},
 "geotransform":gt,"projection":projection,
 "minMetres":float(np.nanmin(array)),"maxMetres":float(np.nanmax(array)),
 "binaryBytes":len(binary),"binarySha256":hashlib.sha256(binary).hexdigest(),
 "gzipBytes":len(compressed),
 "gzipSha256":hashlib.sha256(compressed).hexdigest(),
 "committedAssetBytes":len(stored_compressed),
 "committedAssetMatchesSource":True,
 "encoding":"signed Int16 centimetres, little-endian, row 0 north, longitude -180 to +179.75, latitude +90 to -90",
 "samples":values
},ensure_ascii=False,indent=2))
