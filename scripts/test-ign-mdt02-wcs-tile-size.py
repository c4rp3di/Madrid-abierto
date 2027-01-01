#!/usr/bin/env python3
import hashlib
import json
import subprocess
import urllib.parse
import urllib.request
from pathlib import Path

BASE = "https://servicios.idee.es/wcs-inspire/mdt"
CASES = [
    {"name": "tile_1km", "half": 500, "pixels": 500},
    {"name": "tile_5km", "half": 2500, "pixels": 2500},
]
results = []
for case in CASES:
    params = {
        "service": "WCS", "version": "2.0.1", "request": "GetCoverage",
        "coverageId": "Elevacion25830_2",
        "subset": [f"x({440000-case['half']},{440000+case['half']})",
                   f"y({4474000-case['half']},{4474000+case['half']})"],
        "scaleSize": [f"x({case['pixels']})", f"y({case['pixels']})"],
        "format": "image/tiff",
    }
    url = BASE + "?" + urllib.parse.urlencode(params, doseq=True)
    req = urllib.request.Request(url, headers={"User-Agent": "Madrid-Abierto WCS tile sizing/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=180) as response:
            payload = response.read()
            item = {"name": case["name"], "status": response.status,
                    "contentType": response.headers.get("Content-Type"),
                    "bytes": len(payload), "sha256": hashlib.sha256(payload).hexdigest(),
                    "url": url}
        if not payload.startswith((b"II*\x00", b"MM\x00*")):
            item["preview"] = payload[:1200].decode("utf-8", "replace")
            raise RuntimeError("WCS no devolvió un GeoTIFF")
        path = Path("/tmp/" + case["name"] + ".tif")
        path.write_bytes(payload)
        info = json.loads(subprocess.check_output(["gdalinfo", "-json", "-stats", str(path)], text=True))
        item.update({
            "driver": info.get("driverShortName"),
            "size": info.get("size"),
            "geoTransform": info.get("geoTransform"),
            "bands": [{
                "type": b.get("type"), "min": b.get("minimum"),
                "max": b.get("maximum"), "mean": b.get("mean"),
                "stdDev": b.get("stdDev"), "noDataValue": b.get("noDataValue"),
            } for b in info.get("bands", [])],
        })
        results.append(item)
    except Exception as exc:
        results.append({"name": case["name"], "error": repr(exc), **(item if 'item' in locals() else {})})
print(json.dumps(results, ensure_ascii=False, indent=2))
