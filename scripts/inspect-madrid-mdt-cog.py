#!/usr/bin/env python3
import json
import re
import subprocess
import sys
from pathlib import Path

root = Path(sys.argv[1] if len(sys.argv) > 1 else "mdt_unpacked")
rasters = sorted(p for p in root.rglob("*") if p.is_file() and p.suffix.lower() in {".tif", ".tiff"})
if not rasters:
    raise SystemExit(f"No se encontraron GeoTIFF/COG en {root}")

pattern = re.compile(r"VERTCRS|VERT_CS|VDATUM|VERT_DATUM|vertical", re.IGNORECASE)
reports = []
for raster in rasters:
    info = json.loads(subprocess.check_output(["gdalinfo", "-json", str(raster)], text=True))
    wkt = info.get("coordinateSystem", {}).get("wkt", "")
    metadata = info.get("metadata", {})
    bands = info.get("bands", [])
    metadata_text = json.dumps(metadata, ensure_ascii=False) + json.dumps(bands, ensure_ascii=False)
    vertical_hits = sorted(set(pattern.findall(wkt + metadata_text)))
    reports.append({
        "file": str(raster.relative_to(root)),
        "bytes": raster.stat().st_size,
        "driver": info.get("driverShortName"),
        "size": info.get("size"),
        "geoTransform": info.get("geoTransform"),
        "wkt": wkt,
        "verticalDeclarationFound": bool(vertical_hits),
        "verticalTokens": vertical_hits,
        "metadata": metadata,
        "imageStructure": info.get("metadata", {}).get("IMAGE_STRUCTURE", {}),
        "bands": [{
            "type": band.get("type"),
            "noDataValue": band.get("noDataValue"),
            "scale": band.get("scale"),
            "offset": band.get("offset"),
            "unit": band.get("unit"),
            "metadata": band.get("metadata", {}),
        } for band in bands],
    })

print(json.dumps({
    "rasterCount": len(reports),
    "verticalDeclarationCount": sum(r["verticalDeclarationFound"] for r in reports),
    "reports": reports,
}, ensure_ascii=False, indent=2))
