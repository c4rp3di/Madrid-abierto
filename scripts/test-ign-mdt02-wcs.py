#!/usr/bin/env python3
import hashlib
import json
import subprocess
import urllib.parse
import urllib.request
from pathlib import Path

BASE = "https://servicios.idee.es/wcs-inspire/mdt"
CASES = [
    {"id": "Elevacion25830_2", "format": "image/tiff", "label": "mdt02_native"},
    {"id": "Elevacion25830_5", "format": "image/tiff", "label": "mdt05_native"},
    {"id": "Elevacion25830_2", "format": "GEOTIFFINT16", "label": "mdt02_geotiffint16"},
    {"id": "Elevacion25830_2", "format": "image/tiff", "label": "mdt02_scaled50", "scaleSize": ["x(50)", "y(50)"]},
]
results = []
for case in CASES:
    params = {
        "service": "WCS", "version": "2.0.1", "request": "GetCoverage",
        "coverageId": case["id"],
        "subset": ["x(440000,440100)", "y(4474000,4474100)"],
        "format": case["format"],
    }
    if case.get("scaleSize"):
        params["scaleSize"] = case["scaleSize"]
    url = BASE + "?" + urllib.parse.urlencode(params, doseq=True)
    req = urllib.request.Request(url, headers={"User-Agent": "Madrid-Abierto terrain validation/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=90) as response:
            data = response.read()
            item = {"label": case["label"], "status": response.status,
                    "contentType": response.headers.get("Content-Type"), "bytes": len(data),
                    "sha256": hashlib.sha256(data).hexdigest(), "url": url}
        if data.startswith((b"II*\x00", b"MM\x00*")):
            path = Path("/tmp/" + case["label"] + ".tif")
            path.write_bytes(data)
            info = json.loads(subprocess.check_output(["gdalinfo", "-json", "-stats", str(path)], text=True))
            item.update({
                "driver": info.get("driverShortName"),
                "size": info.get("size"),
                "geoTransform": info.get("geoTransform"),
                "bands": [{
                    "type": b.get("type"), "min": b.get("minimum"),
                    "max": b.get("maximum"), "mean": b.get("mean"),
                    "noDataValue": b.get("noDataValue"),
                } for b in info.get("bands", [])],
            })
        else:
            item["preview"] = data[:1200].decode("utf-8", "replace")
        results.append(item)
    except Exception as exc:
        results.append({"label": case["label"], "error": repr(exc), "url": url})
print(json.dumps(results, ensure_ascii=False, indent=2))
