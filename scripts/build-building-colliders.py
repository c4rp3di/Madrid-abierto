#!/usr/bin/env python3
"""Build tiled CPU collision data from Madrid's official shapefile ZIPs.

Requires pyshp and Shapely 2.1. Height patches are assigned to footprints by
geometric overlap; ALTURA is trusted only when the source ID also matches the
winning footprint. Misassigned patches contribute only their source top
 elevation to the conservative MDT02-relative fallback.
"""
from __future__ import annotations

import argparse
import gzip
import hashlib
import json
import math
import shutil
import struct
import tempfile
import zipfile
from collections import defaultdict
from pathlib import Path

import shapefile
from shapely.geometry import shape as shapely_shape
from shapely.strtree import STRtree

VERSION = 2
TILE_SIZE_METRES = 1000
FALLBACK_MARGIN_METRES = 4.0


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def find_shapefile(root: Path, stem: str) -> Path:
    matches = list(root.rglob(stem + ".shp"))
    if len(matches) != 1:
        raise RuntimeError(f"Se esperaba un único {stem}.shp; encontrados: {len(matches)}")
    return matches[0]


def field_indexes(reader: shapefile.Reader) -> dict[str, int]:
    return {field[0]: index for index, field in enumerate(reader.fields[1:])}


def encode_ring(points: list[tuple[float, float]]) -> list[int]:
    """Encode centimetre coordinates as an absolute first point + XY deltas."""
    encoded: list[int] = []
    previous_x = previous_y = 0
    for index, (x, y) in enumerate(points):
        current_x = round(x * 100)
        current_y = round(y * 100)
        if index == 0:
            encoded.extend((current_x, current_y))
        else:
            encoded.extend((current_x - previous_x, current_y - previous_y))
        previous_x, previous_y = current_x, current_y
    return encoded


def validate_zip(path: Path) -> None:
    if not path.is_file() or not zipfile.is_zipfile(path):
        raise SystemExit(f"ZIP inválido: {path}")
    with zipfile.ZipFile(path) as archive:
        bad_member = archive.testzip()
        if bad_member:
            raise SystemExit(f"ZIP corrupto {path}: {bad_member}")


def validate_source(path: Path, label: str) -> shapefile.Reader:
    projection_path = path.with_suffix(".prj")
    if not projection_path.is_file():
        raise RuntimeError(f"Falta el .prj de {label}")
    projection_text = projection_path.read_text(encoding="utf-8", errors="replace")
    if "ETRS_1989_UTM_Zone_30N" not in projection_text and "25830" not in projection_text:
        raise RuntimeError(f"{label} no declara ETRS89 / UTM 30N (EPSG:25830)")
    reader = shapefile.Reader(str(path))
    if reader.shapeType != shapefile.POLYGONZ:
        raise RuntimeError(f"{label} debe ser PolygonZ; shapeType={reader.shapeType}")
    return reader


def build(footprints_zip: Path, heights_zip: Path, output: Path) -> dict:
    validate_zip(footprints_zip)
    validate_zip(heights_zip)
    work = Path(tempfile.mkdtemp(prefix="madrid-building-colliders-"))
    try:
        with zipfile.ZipFile(footprints_zip) as archive:
            archive.extractall(work / "footprints")
        with zipfile.ZipFile(heights_zip) as archive:
            archive.extractall(work / "heights")

        heights_path = find_shapefile(work / "heights", "ALTURAS_EDIFICIOS")
        footprints_path = find_shapefile(work / "footprints", "01_EDIFICIO_P")

        heights_reader = validate_source(heights_path, "ALTURAS_EDIFICIOS")
        height_fields = field_indexes(heights_reader)
        required_height_fields = {"ID_3D", "ALTURA", "Z_HUELLA", "Z_CAMB_ALT"}
        if not required_height_fields.issubset(height_fields):
            raise RuntimeError("Faltan campos en ALTURAS_EDIFICIOS")

        footprint_reader = validate_source(footprints_path, "01_EDIFICIO_P")
        footprint_fields = field_indexes(footprint_reader)
        if "ID_3D" not in footprint_fields:
            raise RuntimeError("Falta ID_3D en 01_EDIFICIO_P")

        footprint_index_ids: list[int] = []
        footprint_index_geometries = []
        for geometry, record in zip(footprint_reader.iterShapes(), footprint_reader.iterRecords()):
            if not geometry.points or not geometry.parts:
                continue
            polygon = shapely_shape(geometry.__geo_interface__)
            if polygon.is_empty or not polygon.is_valid:
                continue
            footprint_index_ids.append(int(record[footprint_fields["ID_3D"]]))
            footprint_index_geometries.append(polygon)
        if not footprint_index_geometries:
            raise RuntimeError("No hay huellas válidas para el índice espacial")
        footprint_tree = STRtree(footprint_index_geometries)

        max_height_by_id: dict[int, float] = {}
        max_source_top_z_by_id: dict[int, float] = {}
        height_rows = 0
        height_arithmetic_mismatch_count = 0
        height_ids: set[int] = set()
        assigned_height_patches = trusted_height_patches = reassigned_height_patches = 0
        ambiguous_height_patches = no_footprint_height_patches = invalid_height_patches = 0
        for geometry, record in zip(heights_reader.iterShapes(), heights_reader.iterRecords()):
            source_id = int(record[height_fields["ID_3D"]])
            height = float(record[height_fields["ALTURA"]])
            base_height = float(record[height_fields["Z_HUELLA"]])
            changed_height = float(record[height_fields["Z_CAMB_ALT"]])
            height_rows += 1
            height_ids.add(source_id)
            if not all(math.isfinite(value) for value in (height, base_height, changed_height)):
                invalid_height_patches += 1
                continue
            if abs(height - (changed_height - base_height)) > 1e-5:
                height_arithmetic_mismatch_count += 1
                continue
            if not geometry.points or not geometry.parts:
                invalid_height_patches += 1
                continue
            patch = shapely_shape(geometry.__geo_interface__)
            if patch.is_empty or not patch.is_valid or patch.area <= 0:
                invalid_height_patches += 1
                continue

            candidate_indexes = footprint_tree.query(patch, predicate="intersects")
            if len(candidate_indexes) == 0:
                no_footprint_height_patches += 1
                continue
            candidates = []
            for index in candidate_indexes:
                footprint = footprint_index_geometries[int(index)]
                intersection = patch.intersection(footprint)
                if intersection.is_empty or intersection.area <= 0:
                    continue
                candidates.append((intersection.area / patch.area, int(index)))
            if not candidates:
                no_footprint_height_patches += 1
                continue
            candidates.sort(key=lambda item: item[0], reverse=True)
            best_coverage, best_index = candidates[0]
            second_coverage = candidates[1][0] if len(candidates) > 1 else 0.0
            if best_coverage < 0.95 or second_coverage >= 0.05:
                ambiguous_height_patches += 1
                continue

            building_id = footprint_index_ids[best_index]
            assigned_height_patches += 1
            max_source_top_z_by_id[building_id] = max(
                max_source_top_z_by_id.get(building_id, float("-inf")), changed_height
            )
            if source_id == building_id:
                trusted_height_patches += 1
                if height > 0:
                    max_height_by_id[building_id] = max(max_height_by_id.get(building_id, 0.0), height)
            else:
                reassigned_height_patches += 1

        if height_arithmetic_mismatch_count:
            raise RuntimeError(
                f"ALTURA no coincide con Z_CAMB_ALT - Z_HUELLA en {height_arithmetic_mismatch_count} registros"
            )

        tiles: dict[str, list] = defaultdict(list)
        matched_ids: set[int] = set()
        footprint_ids: set[int] = set()
        footprint_count = missing_height_count = invalid_count = 0
        ring_count = point_count = tile_feature_copies = 0

        for geometry, record in zip(footprint_reader.iterShapes(), footprint_reader.iterRecords()):
            footprint_count += 1
            identifier = int(record[footprint_fields["ID_3D"]])
            footprint_ids.add(identifier)
            height = max_height_by_id.get(identifier)
            if height is None:
                missing_height_count += 1
                height = 0.0
            else:
                matched_ids.add(identifier)
            if not geometry.points or not geometry.parts or not geometry.z:
                invalid_count += 1
                continue

            xs = [point[0] for point in geometry.points]
            ys = [point[1] for point in geometry.points]
            min_x, min_y, max_x, max_y = min(xs), min(ys), max(xs), max(ys)
            top_z = max(geometry.z)
            top_z = max(top_z, max_source_top_z_by_id.get(identifier, top_z))
            if not math.isfinite(top_z):
                invalid_count += 1
                continue
            first_tile_x = math.floor(min_x / TILE_SIZE_METRES)
            last_tile_x = math.floor(max_x / TILE_SIZE_METRES)
            first_tile_y = math.floor(min_y / TILE_SIZE_METRES)
            last_tile_y = math.floor(max_y / TILE_SIZE_METRES)

            starts = list(geometry.parts) + [len(geometry.points)]
            rings = []
            for part_index in range(len(starts) - 1):
                points = geometry.points[starts[part_index]:starts[part_index + 1]]
                if len(points) < 4:
                    continue
                rings.append(encode_ring(points))
                ring_count += 1
                point_count += len(points)
            if not rings:
                invalid_count += 1
                continue

            feature = [
                identifier,
                round(height * 100),
                round(top_z * 100),
                [round(min_x * 100), round(min_y * 100), round(max_x * 100), round(max_y * 100)],
                rings,
            ]
            for tile_x in range(first_tile_x, last_tile_x + 1):
                for tile_y in range(first_tile_y, last_tile_y + 1):
                    tiles[f"{tile_x}_{tile_y}"].append(feature)
                    tile_feature_copies += 1

        if output.exists():
            if output.is_dir():
                shutil.rmtree(output)
            else:
                output.unlink()
        output.mkdir(parents=True)

        tile_metadata = []
        compressed_bytes = 0
        tile_offset = 0
        for key, features in sorted(tiles.items()):
            payload = {
                "version": VERSION,
                "crs": "EPSG:25830",
                "tileSizeMetres": TILE_SIZE_METRES,
                "tile": key,
                "features": features,
            }
            raw = json.dumps(payload, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
            destination = output / f"{key}.json.gz"
            with destination.open("wb") as stream:
                with gzip.GzipFile(fileobj=stream, mode="wb", compresslevel=9, mtime=0) as compressed:
                    compressed.write(raw)
            size = destination.stat().st_size
            compressed_bytes += size
            tile_metadata.append({"tile": key, "featureCount": len(features), "bytes": size, "offset": tile_offset, "length": size})
            tile_offset += size

        manifest = {
            "version": VERSION,
            "source": "Ayuntamiento de Madrid — EDIFICACIONES_CONSTRUCCIONES_2D_P + ALTURAS_EDIFICIOS",
            "crs": "EPSG:25830",
            "tileSizeMetres": TILE_SIZE_METRES,
            "packFormat": "MDCOLV2",
            "packFile": "colliders-v2.pack",
            "fallbackMarginMeters": FALLBACK_MARGIN_METRES,
            "fallbackMethod": "max(0, max(topZ_01_EDIFICIO_P, geometrically assigned Z_CAMB_ALT) - local terrain_MDT02 - 4m); inferred vertical datum, conservative lower bound",
            "fallbackEvidence": {
                "matchedControls": 20,
                "unmatchedControls": 20,
                "matchedResidualMaxAbsMeters": 3.72,
                "unmatchedControlsAboveAvatarAfterMargin": 16,
                "unmatchedControlCount": 20,
                "verticalDatumStatus": "INFERRED_NOT_EXPLICITLY_DECLARED",
            },
            "coordinateUnit": "centimetres",
            "heightUnit": "centimetres",
            "heightSemantics": "maximum ALTURA only for patches whose source ID_3D matches the footprint selected by geometric overlap; otherwise use the inferred lower-bound max(0, max(footprint topZ, geometrically assigned Z_CAMB_ALT) - local MDT02 - fallbackMarginMeters)",
            "heightAssociationMethod": "STRtree geometric overlap; accept >=95% patch coverage and reject significant secondary overlaps; trust relative ALTURA only when source ID matches the winning footprint",
            "minimumPatchCoverage": 0.95,
            "footprintsSha256": sha256(footprints_zip),
            "heightsSha256": sha256(heights_zip),
            "counts": {
                "footprintFeatures": footprint_count,
                "heightRows": height_rows,
                "heightIds": len(height_ids),
                "heightIdsWithoutFootprint": len(height_ids - footprint_ids),
                "heightArithmeticMismatchCount": height_arithmetic_mismatch_count,
                "assignedHeightPatches": assigned_height_patches,
                "trustedHeightPatches": trusted_height_patches,
                "reassignedHeightPatches": reassigned_height_patches,
                "ambiguousHeightPatches": ambiguous_height_patches,
                "noFootprintHeightPatches": no_footprint_height_patches,
                "invalidHeightPatches": invalid_height_patches,
                "matchedBuildingIds": len(matched_ids),
                "missingHeightFootprints": missing_height_count,
                "fallbackHeightFootprints": missing_height_count,
                "invalidFootprints": invalid_count,
                "tileFeatureCopies": tile_feature_copies,
                "ringCount": ring_count,
                "pointCount": point_count,
                "tiles": len(tile_metadata),
            },
            "compressedTileBytes": compressed_bytes,
            "tiles": tile_metadata,
        }
        manifest_bytes = json.dumps(manifest, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
        pack_path = output / "colliders-v2.pack"
        with pack_path.open("wb") as pack:
            pack.write(b"MDCOLV2\0")
            pack.write(struct.pack("<I", len(manifest_bytes)))
            pack.write(manifest_bytes)
            for tile in tile_metadata:
                pack.write((output / f"{tile['tile']}.json.gz").read_bytes())
        manifest["packBytes"] = pack_path.stat().st_size
        (output / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
        return manifest
    finally:
        shutil.rmtree(work, ignore_errors=True)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--footprints", required=True, type=Path, help="EDIFICACIONES_CONSTRUCCIONES_2D_P.zip")
    parser.add_argument("--heights", required=True, type=Path, help="ALTURAS_EDIFICIOS.ZIP")
    parser.add_argument("--output", required=True, type=Path, help="Directorio de teselas de colisión")
    args = parser.parse_args()
    print(json.dumps(build(args.footprints, args.heights, args.output), indent=2))


if __name__ == "__main__":
    main()
