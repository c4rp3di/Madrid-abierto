#!/usr/bin/env python3
"""Integration test for the roof surface builder using synthetic PolygonZ data."""
from __future__ import annotations

import gzip
import json
import struct
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

import shapefile

ROOT = Path(__file__).resolve().parents[2]
BUILDER = ROOT / "scripts" / "build-building-roof-surfaces.py"
PRJ = 'PROJCS["ETRS_1989_UTM_Zone_30N",GEOGCS["GCS_ETRS_1989",DATUM["D_ETRS_1989",SPHEROID["GRS_1980",6378137.0,298.257222101]],UNIT["Meter",1.0],AUTHORITY["EPSG",25830]]'


def polygonz(writer, coords):
    writer.polyz([[(x, y, z) for x, y, z in coords]])


def make_zip(path: Path, stem: str, features, height_layer=False):
    folder = path.parent / (stem + "_src")
    folder.mkdir()
    shp = folder / (stem + ".shp")
    writer = shapefile.Writer(str(shp), shapeType=shapefile.POLYGONZ)
    if height_layer:
        writer.field("ORIGEN", "C", size=30)
        writer.field("ALTURA", "F", size=18, decimal=6)
        writer.field("Z_CAMB_ALT", "F", size=18, decimal=6)
        writer.field("Z_HUELLA", "F", size=18, decimal=6)
        writer.field("ID_3D", "N", size=12, decimal=0)
        for item in features:
            polygonz(writer, item["coords"])
            writer.record("TEST", item["altura"], item["top"], item["base"], item["source_id"])
    else:
        writer.field("ID_3D", "N", size=12, decimal=0)
        for item in features:
            polygonz(writer, item["coords"])
            writer.record(item["id"])
    writer.close()
    shp.with_suffix(".prj").write_text(PRJ, encoding="utf-8")
    shp.with_suffix(".cpg").write_text("UTF-8", encoding="ascii")
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as archive:
        for member in folder.iterdir():
            archive.write(member, member.name)


def rect(x0, y0, x1, y1, z=100):
    return [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z), (x0, y0, z)]


with tempfile.TemporaryDirectory(prefix="roof-builder-test-") as temp:
    root = Path(temp)
    footprints = root / "footprints.zip"
    heights = root / "heights.zip"
    output = root / "roof.pack"
    make_zip(footprints, "01_EDIFICIO_P", [
        {"id": 1, "coords": rect(1000, 2000, 1010, 2010)},
        {"id": 2, "coords": rect(1010, 2000, 1020, 2010)},
    ])
    make_zip(heights, "ALTURAS_EDIFICIOS", [
        # Both source IDs are intentionally assigned to the neighboring building.
        {"source_id": 2, "coords": rect(1001, 2001, 1009, 2009), "altura": 20, "base": 100, "top": 120},
        {"source_id": 1, "coords": rect(1011, 2001, 1019, 2009), "altura": 30, "base": 100, "top": 130},
        # 2% outside the left footprint: the accepted part must be clipped.
        {"source_id": 2, "coords": rect(999.8, 2002, 1005, 2008), "altura": 15, "base": 100, "top": 115},
        # Ambiguous: intersects two buildings substantially.
        {"source_id": 1, "coords": rect(1008, 2003, 1012, 2007), "altura": 12, "base": 100, "top": 112},
        # No footprint overlap.
        {"source_id": 1, "coords": rect(1030, 2030, 1032, 2032), "altura": 8, "base": 100, "top": 108},
    ], height_layer=True)
    subprocess.run([
        sys.executable, str(BUILDER),
        "--footprints", str(footprints),
        "--heights", str(heights),
        "--output", str(output),
    ], check=True, capture_output=True, text=True)
    verifier = ROOT / "scripts" / "verify-building-roof-surfaces-pack.py"
    subprocess.run([sys.executable, str(verifier), str(output)], check=True, capture_output=True, text=True)

    data = output.read_bytes()
    assert data[:8] == b"MDROOF1\0"
    manifest_size = struct.unpack_from("<I", data, 8)[0]
    data_start = 12 + manifest_size
    manifest = json.loads(data[12:data_start])
    counts = manifest["counts"]
    assert counts["sourcePatches"] == 5, counts
    assert counts["assignedPatches"] == 3, counts
    assert counts["reassignedPatches"] == 3, counts
    assert counts["ambiguousPatches"] == 1, counts
    assert counts["noFootprintPatches"] == 1, counts

    decoded = []
    for tile in manifest["tiles"]:
        start = data_start + tile["offset"]
        payload = json.loads(gzip.decompress(data[start:start + tile["length"]]))
        decoded.extend(payload["patches"])
    assert len(decoded) == 3
    assert {row[0] for row in decoded} == {1, 2}
    assert all(row[0] != row[1] for row in decoded)
    clipped = next(row for row in decoded if row[2] == 11500)
    assert clipped[5][0] == 100000, clipped[5]
    print(json.dumps({"status": "PASS", "counts": counts, "patchRows": len(decoded)}, indent=2))
