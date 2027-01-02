import gzip
import importlib.util
import json
import struct
import tempfile
import unittest
import zipfile
from pathlib import Path

import shapefile

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "build-building-colliders.py"
SPEC = importlib.util.spec_from_file_location("build_building_colliders", SCRIPT)
BUILDER = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(BUILDER)

VERIFY_SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "verify_building_colliders_pack.py"
VERIFY_SPEC = importlib.util.spec_from_file_location("verify_building_colliders_pack", VERIFY_SCRIPT)
VERIFIER = importlib.util.module_from_spec(VERIFY_SPEC)
VERIFY_SPEC.loader.exec_module(VERIFIER)


def polygon_ring(x0, y0, x1, y1, z):
    return [
        [x0, y0, z, 0], [x1, y0, z, 0], [x1, y1, z, 0],
        [x0, y1, z, 0], [x0, y0, z, 0],
    ]


def write_zip(path, stem, shape_type, fields, records):
    base = path.parent / stem
    writer = shapefile.Writer(str(base), shapeType=shape_type)
    for name, kind, size, decimals in fields:
        writer.field(name, kind, size, decimals)
    for rings, values in records:
        writer.polyz(rings)
        writer.record(*values)
    writer.close()
    Path(str(base) + ".prj").write_text(
        'PROJCS["ETRS_1989_UTM_Zone_30N",AUTHORITY["EPSG","25830"]]',
        encoding="utf-8",
    )
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as archive:
        for member in base.parent.glob(base.name + ".*"):
            archive.write(member, member.name)


class BuildingColliderBuilderTests(unittest.TestCase):
    def test_builds_quantized_tiles_and_only_trusts_geometrically_matched_heights(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            footprints_zip = root / "footprints.zip"
            heights_zip = root / "heights.zip"
            output = root / "colliders"

            write_zip(
                footprints_zip, "01_EDIFICIO_P", shapefile.POLYGONZ,
                [("ID_3D", "N", 9, 0)],
                [
                    ([polygon_ring(440100, 4474100, 440120, 4474120, 680)], [101]),
                    ([polygon_ring(440200, 4474200, 440220, 4474220, 690)], [202]),
                ],
            )
            write_zip(
                heights_zip, "ALTURAS_EDIFICIOS", shapefile.POLYGONZ,
                [("ID_3D", "N", 10, 0), ("ALTURA", "F", 19, 6),
                 ("Z_HUELLA", "F", 19, 6), ("Z_CAMB_ALT", "F", 19, 6)],
                [
                    ([polygon_ring(440100, 4474100, 440120, 4474120, 680)], [101, 5.25, 650, 655.25]),
                    ([polygon_ring(440100, 4474100, 440120, 4474120, 680)], [101, 7.00, 650, 657.00]),
                    # ID_3D points to 101, but the polygon is fully inside footprint 202.
                    ([polygon_ring(440200, 4474200, 440220, 4474220, 690)], [101, 12.0, 678, 690.0]),
                ],
            )

            manifest = BUILDER.build(footprints_zip, heights_zip, output)
            self.assertEqual(manifest["crs"], "EPSG:25830")
            self.assertEqual(manifest["counts"]["footprintFeatures"], 2)
            self.assertEqual(manifest["counts"]["matchedBuildingIds"], 1)
            self.assertEqual(manifest["counts"]["assignedHeightPatches"], 3)
            self.assertEqual(manifest["counts"]["trustedHeightPatches"], 2)
            self.assertEqual(manifest["counts"]["reassignedHeightPatches"], 1)
            self.assertEqual(manifest["counts"]["ambiguousHeightPatches"], 0)
            self.assertEqual(manifest["counts"]["heightIdsWithoutFootprint"], 0)
            self.assertEqual(manifest["counts"]["heightArithmeticMismatchCount"], 0)
            self.assertEqual(manifest["counts"]["missingHeightFootprints"], 1)
            self.assertEqual(manifest["counts"]["fallbackHeightFootprints"], 1)
            self.assertEqual(manifest["counts"]["invalidFootprints"], 0)
            self.assertEqual(manifest["counts"]["tiles"], 1)

            tile_key = manifest["tiles"][0]["tile"]
            with gzip.open(output / (tile_key + ".json.gz"), "rt", encoding="utf-8") as stream:
                payload = json.load(stream)
            self.assertEqual(payload["tile"], tile_key)
            self.assertEqual(len(payload["features"]), 2)
            feature = payload["features"][0]
            self.assertEqual(feature[0], 101)
            self.assertEqual(feature[1], 700)
            self.assertEqual(feature[2], 68000)
            self.assertEqual(feature[3], [44010000, 447410000, 44012000, 447412000])
            self.assertEqual(len(feature[4]), 1)
            self.assertEqual(len(feature[4][0]), 10)
            fallback_feature = payload["features"][1]
            self.assertEqual(fallback_feature[0], 202)
            self.assertEqual(fallback_feature[1], 0)
            self.assertEqual(fallback_feature[1], 0, "ALTURA con ID_3D incorrecto no debe contaminar la altura relativa")
            self.assertEqual(fallback_feature[2], 69000)

            pack_bytes = (output / "colliders-v2.pack").read_bytes()
            self.assertEqual(pack_bytes[:8], b"MDCOLV2\0")
            manifest_length = struct.unpack_from("<I", pack_bytes, 8)[0]
            packed_manifest = json.loads(pack_bytes[12:12 + manifest_length])
            packed_tile = packed_manifest["tiles"][0]
            start = 12 + manifest_length + packed_tile["offset"]
            packed_payload = json.loads(gzip.decompress(pack_bytes[start:start + packed_tile["length"]]))
            self.assertEqual(packed_manifest["version"], 2)
            self.assertEqual(packed_payload["features"], payload["features"])
            verified = VERIFIER.verify_pack(output / "colliders-v2.pack")
            self.assertEqual(verified["status"], "PASS")
            self.assertEqual(verified["uniqueFootprints"], 2)
            self.assertEqual(verified["fallbackHeightFootprints"], 1)


if __name__ == "__main__":
    unittest.main()
