#!/usr/bin/env python3
import hashlib
import json
import subprocess
import urllib.parse
import urllib.request
from pyproj import Transformer

BASE = "https://servicios.idee.es/wcs-inspire/mdt"
TRANSFORM = Transformer.from_crs("EPSG:4258", "EPSG:25830", always_xy=True)
CONTROLS = [
    {"id": "847001", "lon": -3.772128250, "lat": 40.394083056, "H": 666.1725, "note": "clavo en bordillo de isleta"},
    {"id": "847002", "lon": -3.771347278, "lat": 40.393773667, "H": 671.1084, "note": "huella escalón paso inferior; no es terreno abierto"},
    {"id": "847003", "lon": -3.768763389, "lat": 40.395839639, "H": 668.3682, "note": "base de piedra junto a fuente"},
    {"id": "847004", "lon": -3.763620194, "lat": 40.399783056, "H": 658.0732, "note": "bordillo junto a parada de autobús"},
    {"id": "847017", "lon": -3.723435028, "lat": 40.437310167, "H": 644.4481, "note": "clavo cruce A-6"},
]
results = []
for control in CONTROLS:
    east, north = TRANSFORM.transform(control["lon"], control["lat"])
    params = {
        "service": "WCS", "version": "2.0.1", "request": "GetCoverage",
        "coverageId": "Elevacion25830_2",
        "subset": [f"x({east-1:.3f},{east+1:.3f})", f"y({north-1:.3f},{north+1:.3f})"],
        "scaleSize": ["x(1)", "y(1)"],
        "format": "image/tiff",
    }
    url = BASE + "?" + urllib.parse.urlencode(params, doseq=True)
    req = urllib.request.Request(url, headers={"User-Agent": "Madrid-Abierto REDNAP control validation/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=90) as response:
            payload = response.read()
            content_type = response.headers.get("Content-Type")
        path = f"/tmp/ign_mdt02_{control['id']}.tif"
        with open(path, "wb") as file:
            file.write(payload)
        info = json.loads(subprocess.check_output(["gdalinfo", "-json", path], text=True))
        xyz = subprocess.check_output(
            ["gdal_translate", "-q", "-of", "XYZ", "-srcwin", "0", "0", "1", "1", path, "/vsistdout/"],
            text=True,
        ).strip().split()
        raster_value = float(xyz[2])
        results.append({
            **control,
            "easting": east, "northing": north,
            "httpContentType": content_type,
            "sha256": hashlib.sha256(payload).hexdigest(),
            "rasterSize": info.get("size"),
            "geoTransform": info.get("geoTransform"),
            "rasterValue": raster_value,
            "residualRasterMinusREDNAP": raster_value - control["H"],
            "xyz": xyz,
            "url": url,
        })
    except Exception as exc:
        results.append({"id": control["id"], "error": repr(exc), "url": url})
print(json.dumps(results, ensure_ascii=False, indent=2))
