#!/usr/bin/env python3
"""Build a real MDCOLV2 pack fixture for the Playwright movement test."""
from __future__ import annotations

import importlib.util
import shutil
import sys
import tempfile
import zipfile
from pathlib import Path

import shapefile

ROOT = Path(__file__).resolve().parents[2]
BUILDER_PATH = ROOT / "scripts" / "build-building-colliders.py"
SPEC = importlib.util.spec_from_file_location("build_building_colliders", BUILDER_PATH)
BUILDER = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(BUILDER)

# UTM30 point for the browser test player start (-3.70345, 40.41695).
PLAYER_X = 440320.2844
PLAYER_Y = 4474273.7954


def polygon_ring(x0: float, y0: float, x1: float, y1: float, z: float):
    return [
        [x0, y0, z, 0], [x1, y0, z, 0], [x1, y1, z, 0],
        [x0, y1, z, 0], [x0, y0, z, 0],
    ]


def write_zip(path: Path, stem: str, fields, records) -> None:
    base = path.parent / stem
    writer = shapefile.Writer(str(base), shapeType=shapefile.POLYGONZ)
    for name, kind, size, decimals in fields:
        writer.field(name, kind, size, decimals)
    for ring, values in records:
        writer.polyz([ring])
        writer.record(*values)
    writer.close()
    Path(str(base) + ".prj").write_text(
        'PROJCS["ETRS_1989_UTM_Zone_30N",AUTHORITY["EPSG","25830"]]',
        encoding="utf-8",
    )
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as archive:
        for member in base.parent.glob(base.name + ".*"):
            archive.write(member, member.name)


def main() -> None:
    if len(sys.argv) != 2:
        raise SystemExit("usage: create-collider-browser-pack.py OUTPUT.pack")
    destination = Path(sys.argv[1])
    destination.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as temporary:
        root = Path(temporary)
        footprints_zip = root / "footprints.zip"
        heights_zip = root / "heights.zip"
        output = root / "colliders"
        write_zip(
            footprints_zip, "01_EDIFICIO_P",
            [("ID_3D", "N", 9, 0)],
            [
                (polygon_ring(PLAYER_X - 10, PLAYER_Y - 10, PLAYER_X + 10, PLAYER_Y + 10, 660), [777001]),
                (polygon_ring(PLAYER_X + 30, PLAYER_Y + 30, PLAYER_X + 45, PLAYER_Y + 45, 670), [777002]),
            ],
        )
        write_zip(
            heights_zip, "ALTURAS_EDIFICIOS",
            [("ID_3D", "N", 10, 0), ("ALTURA", "F", 19, 6),
             ("Z_HUELLA", "F", 19, 6), ("Z_CAMB_ALT", "F", 19, 6)],
            [
                (polygon_ring(PLAYER_X + 30, PLAYER_Y + 30, PLAYER_X + 45, PLAYER_Y + 45, 670),
                 [777002, 8.0, 662.0, 670.0]),
                # This source ID is deliberately wrong: geometry belongs to 777001.
                (polygon_ring(PLAYER_X - 5, PLAYER_Y - 5, PLAYER_X + 5, PLAYER_Y + 5, 675),
                 [777002, 15.0, 660.0, 675.0]),
            ],
        )
        manifest = BUILDER.build(footprints_zip, heights_zip, output)
        if (manifest["counts"]["footprintFeatures"] != 2
                or manifest["counts"]["fallbackHeightFootprints"] != 1
                or manifest["counts"]["trustedHeightPatches"] != 1
                or manifest["counts"]["reassignedHeightPatches"] != 1):
            raise RuntimeError("Browser fixture pack has unexpected coverage")
        shutil.copyfile(output / "colliders-v2.pack", destination)
    print(f"Built {destination}")


if __name__ == "__main__":
    main()
