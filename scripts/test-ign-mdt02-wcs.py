#!/usr/bin/env python3
import hashlib
import json
import subprocess
import urllib.parse
import urllib.request
from pathlib import Path

base = "https://servicios.idee.es/wcs-inspire/mdt"
params = {
    "service": "WCS",
    "version": "2.0.1",
    "request": "GetCoverage",
    "coverageId": "Elevacion25830_2",
    "subset": ["x(440000,440100)", "y(4474000,4474100)"],
    "format": "image/tiff",
}
query = urllib.parse.urlencode(params, doseq=True)
url = base + "?" + query
request = urllib.request.Request(url, headers={"User-Agent": "Madrid-Abierto terrain validation/1.0"})
with urllib.request.urlopen(request, timeout=90) as response:
    payload = response.read()
    status = response.status
    content_type = response.headers.get("Content-Type")

if not payload.startswith((b"II*\x00", b"MM\x00*")):
    raise SystemExit(json.dumps({
        "status": status, "contentType": content_type,
        "bytes": len(payload), "preview": payload[:1200].decode("utf-8", "replace"),
        "url": url,
    }, ensure_ascii=False, indent=2))
path = Path("/tmp/ign-mdt02-madrid.tif")
path.write_bytes(payload)
info = json.loads(subprocess.check_output(["gdalinfo", "-json", "-stats", str(path)], text=True))
bands = info.get("bands", [])
report = {
    "status": status,
    "contentType": content_type,
    "bytes": len(payload),
    "sha256": hashlib.sha256(payload).hexdigest(),
    "driver": info.get("driverShortName"),
    "size": info.get("size"),
    "coordinateSystem": info.get("coordinateSystem", {}).get("wkt"),
    "geoTransform": info.get("geoTransform"),
    "metadata": info.get("metadata"),
    "bands": [{
        "type": b.get("type"),
        "min": b.get("minimum"),
        "max": b.get("maximum"),
        "mean": b.get("mean"),
        "stdDev": b.get("stdDev"),
        "noDataValue": b.get("noDataValue"),
        "unit": b.get("unit"),
        "metadata": b.get("metadata"),
    } for b in bands],
    "url": url,
}
print(json.dumps(report, ensure_ascii=False, indent=2))
