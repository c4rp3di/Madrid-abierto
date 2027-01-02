#!/usr/bin/env python3
"""Build conservative, spatially reassigned rooftop walk-surface patches.

The municipal ALTURAS_EDIFICIOS ID_3D comes from a one-to-one INTERSECT
SpatialJoin. It can refer to a neighboring footprint. This builder therefore
assigns each height-change polygon by actual geometric overlap with the
01_EDIFICIO_P footprints, clips it to the winning footprint, and drops
ambiguous patches. Z_CAMB_ALT is retained as a source elevation; its vertical
reference is treated as inferred against IGN MDT02 at runtime.

Dependencies: pyshp==2.3.1, shapely>=2.1,<3.
"""
from __future__ import annotations

import argparse
import gzip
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
from shapely.geometry import Polygon, MultiPolygon, GeometryCollection
from shapely.strtree import STRtree

MAGIC = b"MDROOF1\0"
HEADER_BYTES = 12
VERSION = 1
TILE_SIZE_METRES = 1000
DEFAULT_MIN_COVERAGE = 0.95


def validate_zip(path: Path) -> None:
    if not path.is_file() or not zipfile.is_zipfile(path):
        raise RuntimeError(f"ZIP inválido: {path}")
    with zipfile.ZipFile(path) as archive:
        bad = archive.testzip()
        if bad:
            raise RuntimeError(f"ZIP corrupto {path}: {bad}")


def find_shapefile(root: Path, stem: str) -> Path:
    matches = list(root.rglob(stem + ".shp"))
    if len(matches) != 1:
        raise RuntimeError(f"Se esperaba un único {stem}.shp; encontrados: {len(matches)}")
    return matches[0]


def field_indexes(reader: shapefile.Reader) -> dict[str, int]:
    return {field[0]: index for index, field in enumerate(reader.fields[1:])}


def polygon_parts(geometry):
    if geometry.is_empty:
        return
    if isinstance(geometry, Polygon):
        yield geometry
    elif isinstance(geometry, MultiPolygon):
        yield from geometry.geoms
    elif isinstance(geometry, GeometryCollection):
        for item in geometry.geoms:
            yield from polygon_parts(item)


def encode_ring(coords) -> list[int]:
    encoded: list[int] = []
    previous_x = previous_y = 0
    for index, (x, y) in enumerate(coords):
        current_x, current_y = round(x * 100), round(y * 100)
        if index == 0:
            encoded.extend((current_x, current_y))
        else:
            encoded.extend((current_x - previous_x, current_y - previous_y))
        previous_x, previous_y = current_x, current_y
    if len(encoded) < 8:
        raise ValueError("Anillo de cubierta demasiado corto")
    return encoded


def encode_polygon(poly: Polygon) -> list[list[int]]:
    rings = [encode_ring(poly.exterior.coords)]
    rings.extend(encode_ring(ring.coords) for ring in poly.interiors)
    return rings


def build(footprints_zip: Path, heights_zip: Path, output: Path,
          min_coverage: float = DEFAULT_MIN_COVERAGE, max_patches: int | None = None) -> dict:
    if not 0.5 <= min_coverage <= 1:
        raise ValueError("--min-coverage debe estar entre 0.5 y 1")
    validate_zip(footprints_zip)
    validate_zip(heights_zip)
    work = Path(tempfile.mkdtemp(prefix="madrid-roof-surfaces-"))
    try:
        with zipfile.ZipFile(footprints_zip) as archive:
            archive.extractall(work / "footprints")
        with zipfile.ZipFile(heights_zip) as archive:
            archive.extractall(work / "heights")

        footprint_path = find_shapefile(work / "footprints", "01_EDIFICIO_P")
        heights_path = find_shapefile(work / "heights", "ALTURAS_EDIFICIOS")
        footprint_reader = shapefile.Reader(str(footprint_path))
        height_reader = shapefile.Reader(str(heights_path))
        if footprint_reader.shapeType != shapefile.POLYGONZ or height_reader.shapeType != shapefile.POLYGONZ:
            raise RuntimeError("Las dos capas deben ser PolygonZ")
        for label, path in (("huellas", footprint_path), ("alturas", heights_path)):
            prj = path.with_suffix(".prj")
            if not prj.is_file() or "ETRS_1989_UTM_Zone_30N" not in prj.read_text(encoding="utf-8", errors="replace"):
                raise RuntimeError(f"{label}: CRS no verificado como EPSG:25830")

        footprint_fields = field_indexes(footprint_reader)
        height_fields = field_indexes(height_reader)
        if "ID_3D" not in footprint_fields:
            raise RuntimeError("La capa de huellas no contiene ID_3D")
        required = {"ID_3D", "ALTURA", "Z_CAMB_ALT", "Z_HUELLA"}
        if not required.issubset(height_fields):
            raise RuntimeError("ALTURAS_EDIFICIOS no contiene los campos requeridos")

        footprint_ids: list[int] = []
        footprint_geometries = []
        invalid_footprints = 0
        for geometry, record in zip(footprint_reader.iterShapes(), footprint_reader.iterRecords()):
            if not geometry.points or not geometry.parts:
                invalid_footprints += 1
                continue
            polygon = shapely_shape(geometry.__geo_interface__)
            if polygon.is_empty or not polygon.is_valid:
                invalid_footprints += 1
                continue
            footprint_ids.append(int(record[footprint_fields["ID_3D"]]))
            footprint_geometries.append(polygon)
        if not footprint_geometries:
            raise RuntimeError("No hay huellas válidas para construir el índice espacial")
        print(f"Huellas indexadas: {len(footprint_geometries)}", flush=True)
        tree = STRtree(footprint_geometries)
        print("STRtree listo", flush=True)

        tiles: dict[str, list] = defaultdict(list)
        source_patch_count = assigned_patch_count = reassigned_patch_count = 0
        ambiguous_patch_count = no_footprint_patch_count = invalid_patch_count = 0
        assigned_buildings: set[int] = set()
        source_ids: set[int] = set()
        reassigned_pairs: set[tuple[int, int]] = set()
        patch_piece_count = ring_count = point_count = tile_copies = 0
        max_coverage_seen = 0.0

        for geometry, record in zip(height_reader.iterShapes(), height_reader.iterRecords()):
            if max_patches is not None and source_patch_count >= max_patches:
                break
            source_patch_count += 1
            if source_patch_count % 50000 == 0:
                print(f"Procesados {source_patch_count} polígonos de altura", flush=True)
            source_id = int(record[height_fields["ID_3D"]])
            source_ids.add(source_id)
            altura = float(record[height_fields["ALTURA"]])
            z_top = float(record[height_fields["Z_CAMB_ALT"]])
            z_base = float(record[height_fields["Z_HUELLA"]])
            if not all(math.isfinite(value) for value in (altura, z_top, z_base)) or abs(altura - (z_top - z_base)) > 1e-5:
                invalid_patch_count += 1
                continue
            if not geometry.points or not geometry.parts:
                invalid_patch_count += 1
                continue
            patch = shapely_shape(geometry.__geo_interface__)
            if patch.is_empty or not patch.is_valid or patch.area <= 0:
                invalid_patch_count += 1
                continue

            candidate_indexes = tree.query(patch, predicate="intersects")
            if len(candidate_indexes) == 0:
                no_footprint_patch_count += 1
                continue
            candidates = []
            for index in candidate_indexes:
                footprint = footprint_geometries[int(index)]
                intersection = patch.intersection(footprint)
                if intersection.is_empty or intersection.area <= 0:
                    continue
                coverage = intersection.area / patch.area
                candidates.append((coverage, int(index), intersection))
            if not candidates:
                no_footprint_patch_count += 1
                continue
            candidates.sort(key=lambda item: item[0], reverse=True)
            best_coverage, best_index, clipped = candidates[0]
            second_coverage = candidates[1][0] if len(candidates) > 1 else 0.0
            max_coverage_seen = max(max_coverage_seen, best_coverage)
            if best_coverage < min_coverage or second_coverage >= 0.05:
                ambiguous_patch_count += 1
                continue

            building_id = footprint_ids[best_index]
            assigned_patch_count += 1
            assigned_buildings.add(building_id)
            if building_id != source_id:
                reassigned_patch_count += 1
                reassigned_pairs.add((source_id, building_id))

            for poly in polygon_parts(clipped):
                if poly.area < 0.05 or not poly.is_valid:
                    continue
                min_x, min_y, max_x, max_y = poly.bounds
                bbox = [round(min_x * 100), round(min_y * 100), round(max_x * 100), round(max_y * 100)]
                rings = encode_polygon(poly)
                ring_count += len(rings)
                point_count += sum(len(ring) // 2 for ring in rings)
                feature = [building_id, source_id, round(z_top * 100), round(altura * 100), round(z_base * 100), bbox, rings]
                first_tile_x, last_tile_x = math.floor(min_x / TILE_SIZE_METRES), math.floor(max_x / TILE_SIZE_METRES)
                first_tile_y, last_tile_y = math.floor(min_y / TILE_SIZE_METRES), math.floor(max_y / TILE_SIZE_METRES)
                for tile_x in range(first_tile_x, last_tile_x + 1):
                    for tile_y in range(first_tile_y, last_tile_y + 1):
                        tiles[f"{tile_x}_{tile_y}"].append(feature)
                        tile_copies += 1
                patch_piece_count += 1

        output.parent.mkdir(parents=True, exist_ok=True)
        blocks = []
        tile_metadata = []
        offset = 0
        compressed_bytes = 0
        for key, features in sorted(tiles.items()):
            payload = {"version": VERSION, "crs": "EPSG:25830", "tileSizeMetres": TILE_SIZE_METRES,
                       "tile": key, "patches": features}
            raw = json.dumps(payload, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
            block = gzip.compress(raw, compresslevel=9, mtime=0)
            blocks.append(block)
            tile_metadata.append({"tile": key, "patchCount": len(features), "offset": offset, "length": len(block)})
            offset += len(block)
            compressed_bytes += len(block)

        manifest = {
            "version": VERSION,
            "packFormat": "MDROOF1",
            "source": "Ayuntamiento de Madrid — ALTURAS_EDIFICIOS + 01_EDIFICIO_P",
            "crs": "EPSG:25830",
            "tileSizeMetres": TILE_SIZE_METRES,
            "verticalReference": "INFERRED_AGAINST_IGN_MDT02; Z_CAMB_ALT is not explicitly declared with a vertical CRS",
            "assignmentMethod": "STRtree geometric overlap; patch clipped to a single footprint; source ID_3D is diagnostic only",
            "minimumPatchCoverage": min_coverage,
            "counts": {
                "sourcePatches": source_patch_count,
                "assignedPatches": assigned_patch_count,
                "reassignedPatches": reassigned_patch_count,
                "ambiguousPatches": ambiguous_patch_count,
                "noFootprintPatches": no_footprint_patch_count,
                "invalidPatches": invalid_patch_count,
                "assignedBuildings": len(assigned_buildings),
                "uniqueSourceIds": len(source_ids),
                "invalidFootprints": invalid_footprints,
                "patchPieces": patch_piece_count,
                "ringCount": ring_count,
                "pointCount": point_count,
                "tileCopies": tile_copies,
                "compressedBytes": compressed_bytes,
            },
            "tiles": tile_metadata,
        }
        manifest_bytes = json.dumps(manifest, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
        if len(manifest_bytes) > 0xFFFFFFFF:
            raise RuntimeError("Manifiesto demasiado grande")
        temporary = output.with_suffix(output.suffix + ".tmp")
        with temporary.open("wb") as stream:
            stream.write(MAGIC)
            stream.write(struct.pack("<I", len(manifest_bytes)))
            stream.write(manifest_bytes)
            for block in blocks:
                stream.write(block)
        temporary.replace(output)
        return {"status": "PASS", "pack": str(output), "packBytes": output.stat().st_size,
                "counts": manifest["counts"], "tileCount": len(tile_metadata),
                "maximumPatchCoverage": max_coverage_seen,
                "reassignedPairsSample": [list(pair) for pair in sorted(reassigned_pairs)[:20]]}
    finally:
        shutil.rmtree(work, ignore_errors=True)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--footprints", type=Path, required=True)
    parser.add_argument("--heights", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True, help="Archivo roofs-v1.pack")
    parser.add_argument("--min-coverage", type=float, default=DEFAULT_MIN_COVERAGE)
    parser.add_argument("--max-patches", type=int, default=None, help="Límite opcional para pruebas de muestra")
    args = parser.parse_args()
    print(json.dumps(build(args.footprints, args.heights, args.output, args.min_coverage, args.max_patches), indent=2))


if __name__ == "__main__":
    main()
