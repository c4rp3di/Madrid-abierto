#!/usr/bin/env python3
"""Verify every block and patch in an MDROOF1 package."""
from __future__ import annotations

import argparse
import gzip
import hashlib
import json
import struct
from pathlib import Path

MAGIC = b"MDROOF1\0"
HEADER_BYTES = 12


def verify(path: Path) -> dict:
    data = path.read_bytes()
    if len(data) < HEADER_BYTES or data[:8] != MAGIC:
        raise ValueError("Cabecera MDROOF1 inválida")
    manifest_length = struct.unpack_from("<I", data, 8)[0]
    data_start = HEADER_BYTES + manifest_length
    if not manifest_length or data_start > len(data):
        raise ValueError("Longitud de manifiesto inválida")
    manifest = json.loads(data[HEADER_BYTES:data_start])
    if manifest.get("version") != 1 or manifest.get("packFormat") != "MDROOF1" or manifest.get("crs") != "EPSG:25830":
        raise ValueError("Manifiesto MDROOF1 incompatible")
    tile_size = manifest.get("tileSizeMetres")
    if tile_size != 1000 or not isinstance(manifest.get("tiles"), list):
        raise ValueError("Índice de teselas inválido")

    data_length = len(data) - data_start
    expected_offset = 0
    total_tile_copies = total_rings = total_points = total_compressed = 0
    unique_patches = set()
    seen_tiles = set()

    for tile in manifest["tiles"]:
        key = tile["tile"]
        if key in seen_tiles:
            raise ValueError(f"Tesela duplicada: {key}")
        seen_tiles.add(key)
        if tile["offset"] != expected_offset:
            raise ValueError(f"Offset no consecutivo en {key}")
        start = tile["offset"]
        end = start + tile["length"]
        if tile["length"] <= 0 or end > data_length:
            raise ValueError(f"Bloque fuera del paquete: {key}")
        raw = gzip.decompress(data[data_start + start:data_start + end])
        payload = json.loads(raw)
        if payload.get("version") != 1 or payload.get("crs") != "EPSG:25830" or payload.get("tileSizeMetres") != tile_size or payload.get("tile") != key:
            raise ValueError(f"Payload incompatible: {key}")
        patches = payload.get("patches")
        if not isinstance(patches, list) or len(patches) != tile["patchCount"]:
            raise ValueError(f"Recuento de parches no coincide: {key}")
        tx, ty = map(int, key.split("_"))

        for patch in patches:
            if not isinstance(patch, list) or len(patch) != 7:
                raise ValueError(f"Registro inválido en {key}")
            building_id, source_id, top_z, altura, base_z, bbox, rings = patch
            if not all(isinstance(value, int) for value in (building_id, source_id, top_z, altura, base_z)):
                raise ValueError(f"Atributos no enteros en {key}")
            if not isinstance(bbox, list) or len(bbox) != 4 or not all(isinstance(value, int) for value in bbox):
                raise ValueError(f"BBox inválido en {key}")
            if bbox[0] > bbox[2] or bbox[1] > bbox[3] or not isinstance(rings, list) or not rings:
                raise ValueError(f"BBox/anillos inválidos en {key}")
            if bbox[2] < tx * tile_size * 100 or bbox[0] > (tx + 1) * tile_size * 100 or bbox[3] < ty * tile_size * 100 or bbox[1] > (ty + 1) * tile_size * 100:
                raise ValueError(f"Parche fuera de la tesela {key}")

            digest = hashlib.sha256(json.dumps(patch, separators=(",", ":")).encode()).digest()
            if digest not in unique_patches:
                unique_patches.add(digest)
                for ring in rings:
                    if not isinstance(ring, list) or len(ring) < 8 or len(ring) % 2:
                        raise ValueError(f"Anillo inválido en {key}")
                    x = y = 0
                    for index in range(0, len(ring), 2):
                        dx, dy = ring[index], ring[index + 1]
                        if not isinstance(dx, int) or not isinstance(dy, int):
                            raise ValueError(f"Delta no entero en {key}")
                        if index == 0:
                            x, y = dx, dy
                        else:
                            x += dx
                            y += dy
                        if x < bbox[0] - 1 or x > bbox[2] + 1 or y < bbox[1] - 1 or y > bbox[3] + 1:
                            raise ValueError(f"Vértice fuera del bbox en {key}")
                    total_rings += 1
                    total_points += len(ring) // 2
            total_tile_copies += 1

        expected_offset = end
        total_compressed += tile["length"]

    if expected_offset != data_length:
        raise ValueError("Quedan bytes sin indexar o hay un offset sobrante")
    counts = manifest.get("counts", {})
    expected = {
        "patchPieces": len(unique_patches),
        "ringCount": total_rings,
        "pointCount": total_points,
        "tileCopies": total_tile_copies,
        "compressedBytes": total_compressed,
    }
    for key, actual in expected.items():
        if counts.get(key) != actual:
            raise ValueError(f"Recuento {key}: manifiesto={counts.get(key)} real={actual}")
    if counts.get("assignedPatches", 0) + counts.get("ambiguousPatches", 0) + counts.get("noFootprintPatches", 0) + counts.get("invalidPatches", 0) != counts.get("sourcePatches"):
        raise ValueError("El balance de parches de origen no cuadra")

    return {
        "status": "PASS",
        "packBytes": len(data),
        "tileCount": len(seen_tiles),
        "tileCopies": total_tile_copies,
        "uniquePatchPieces": len(unique_patches),
        "rings": total_rings,
        "points": total_points,
        "counts": counts,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pack", type=Path)
    args = parser.parse_args()
    print(json.dumps(verify(args.pack), indent=2))
