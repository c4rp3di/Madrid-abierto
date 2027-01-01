#!/usr/bin/env python3
import json
import subprocess
import urllib.parse
import urllib.request
from pathlib import Path

ENDPOINTS = {
    "MDT_2025": "https://servpub.madrid.es/georaster/ELEVACIONES/MDT_2025/ows",
    "MDT_ACTUALIZADO": "https://servpub.madrid.es/georaster/ELEVACIONES/MDT_ACTUALIZADO/ows",
}
POINTS = {
    "847001": (434471.4900052317, 4471784.219699468, 666.1725),
    "847003": (434758.7552602925, 4471976.710790745, 668.3682),
    "847004": (435199.01867597795, 4472410.645073937, 658.0732),
    "847017": (438643.27369401744, 4476547.459954107, 644.4481),
}
outdir = Path("mdt_geotiff_probe")
outdir.mkdir(exist_ok=True)

def fetch(url):
    request = urllib.request.Request(url, headers={"User-Agent":"Madrid-Abierto-GeoTIFF-probe/1.0","Accept":"*/*"})
    with urllib.request.urlopen(request, timeout=90) as response:
        return response.status, response.headers.get("Content-Type"), response.read()

reports = {}
for layer, endpoint in ENDPOINTS.items():
    record = {"endpoint": endpoint, "points": {}}
    for point_id, (east, north, reference) in POINTS.items():
        params = {
            "service":"WMS","version":"1.3.0","request":"GetMap",
            "layers":layer,"styles":"","crs":"EPSG:25830",
            "bbox":f"{east-25},{north-25},{east+25},{north+25}",
            "width":51,"height":51,"format":"image/geotiff",
        }
        url = endpoint + "?" + urllib.parse.urlencode(params)
        try:
            status, content_type, payload = fetch(url)
            path = outdir / f"{layer}_{point_id}.tif"
            path.write_bytes(payload)
            info = json.loads(subprocess.check_output(["gdalinfo","-json",str(path)],text=True))
            xyz = subprocess.check_output([
                "gdal_translate","-of","XYZ","-srcwin","25","25","1","1",str(path),"/vsistdout/"
            ],text=True).strip()
            record["points"][point_id] = {
                "http":status,"contentType":content_type,"bytes":len(payload),
                "driver":info.get("driverShortName"),"size":info.get("size"),
                "wkt":info.get("coordinateSystem",{}).get("wkt"),
                "geoTransform":info.get("geoTransform"),
                "bands":info.get("bands"),
                "centerPixelXYZ":xyz,
                "referenceREDNAP_H":reference,
                "gdalMetadata":info.get("metadata"),
            }
        except Exception as exc:
            record["points"][point_id] = {"error":str(exc)}
    reports[layer] = record

print(json.dumps(reports,ensure_ascii=False,indent=2))
