#!/usr/bin/env python3
"""Verify the binary MDCOLV2 pack, tile index, gzip blocks and geometry records."""
from __future__ import annotations

import argparse
import gzip
import json
import re
import struct
from pathlib import Path

MAGIC = b"MDCOLV2\0"
HEADER_BYTES = 12


def verify_pack(path: Path) -> dict:
    raw = path.read_bytes()
    if len(raw) < HEADER_BYTES or raw[:8] != MAGIC:
        raise ValueError("Cabecera MDCOLV2 inválida")
    manifest_length = struct.unpack_from("<I", raw, 8)[0]
    data_start = HEADER_BYTES + manifest_length
    if manifest_length <= 0 or data_start > len(raw):
        raise ValueError("Longitud del manifiesto inválida")
    manifest = json.loads(raw[HEADER_BYTES:data_start])
    if (manifest.get("version") != 2 or manifest.get("packFormat") != "MDCOLV2"
            or manifest.get("crs") != "EPSG:25830"
            or manifest.get("tileSizeMetres") != 1000
            or not isinstance(manifest.get("fallbackMarginMeters"), (int, float))
            or manifest["fallbackMarginMeters"] < 0):
        raise ValueError("Manifiesto MDCOLV2 incompatible")

    tiles = manifest.get("tiles")
    if not isinstance(tiles, list):
        raise ValueError("Índice de teselas ausente")
    data_length = len(raw) - data_start
    expected_offset = 0
    feature_copies = ring_count = point_count = compressed_bytes = 0
    unique_ids: set[int] = set()
    matched_ids: set[int] = set()
    fallback_ids: set[int] = set()
    seen_geometry_ids: set[int] = set()

    for tile in tiles:
        key = tile.get("tile")
        feature_count = tile.get("featureCount")
        offset = tile.get("offset")
        length = tile.get("length")
        if (not isinstance(key, str) or not re.fullmatch(r"-?\d+_-?\d+", key)
                or not isinstance(feature_count, int) or feature_count < 0
                or not isinstance(offset, int) or offset != expected_offset
                or not isinstance(length, int) or length < 0
                or offset + length > data_length):
            raise ValueError(f"Índice inválido en tesela {key!r}")
        block = raw[data_start + offset:data_start + offset + length]
        if feature_count == 0:
            if length != 0:
                raise ValueError(f"Tesela vacía con bloque no vacío: {key}")
            features = []
        else:
            if length < 2 or block[:2] != b"\x1f\x8b":
                raise ValueError(f"Bloque gzip inválido: {key}")
            payload = json.loads(gzip.decompress(block))
            if (payload.get("version") != 2 or payload.get("crs") != "EPSG:25830"
                    or payload.get("tileSizeMetres") != 1000 or payload.get("tile") != key):
                raise ValueError(f"Cabecera de tesela incompatible: {key}")
            features = payload.get("features")
            if not isinstance(features, list) or len(features) != feature_count:
                raise ValueError(f"Recuento de huellas incorrecto: {key}")

        for feature in features:
            if (not isinstance(feature, list) or len(feature) != 5
                    or not isinstance(feature[0], int)
                    or not isinstance(feature[1], int) or feature[1] < 0
                    or not isinstance(feature[2], int)
                    or not isinstance(feature[3], list) or len(feature[3]) != 4
                    or not all(isinstance(value, int) for value in feature[3])
                    or feature[3][0] > feature[3][2] or feature[3][1] > feature[3][3]
                    or not isinstance(feature[4], list) or not feature[4]):
                raise ValueError(f"Registro de huella inválido en {key}")
            unique_ids.add(feature[0])
            (matched_ids if feature[1] > 0 else fallback_ids).add(feature[0])
            first_geometry_copy = feature[0] not in seen_geometry_ids
            seen_geometry_ids.add(feature[0])
            min_x, min_y, max_x, max_y = feature[3]
            for ring in feature[4]:
                if not isinstance(ring, list) or len(ring) < 8 or len(ring) % 2:
                    raise ValueError(f"Anillo inválido en {key}")
                if not all(isinstance(value, int) for value in ring):
                    raise ValueError(f"Delta no entero en {key}")
                x = y = 0
                xs = []
                ys = []
                for index in range(0, len(ring), 2):
                    if index == 0:
                        x, y = ring[index], ring[index + 1]
                    else:
                        x += ring[index]
                        y += ring[index + 1]
                    xs.append(x)
                    ys.append(y)
                if min(xs) < min_x or max(xs) > max_x or min(ys) < min_y or max(ys) > max_y:
                    raise ValueError(f"Anillo fuera de su bounding box en {key}")
                if first_geometry_copy:
                    ring_count += 1
                    point_count += len(ring) // 2
            feature_copies += 1

        expected_offset += length
        compressed_bytes += length

    if expected_offset != data_length:
        raise ValueError("Hay bytes huérfanos o faltantes tras el último bloque")
    counts = manifest.get("counts", {})
    checks = {
        "tileFeatureCopies": feature_copies,
        "ringCount": ring_count,
        "pointCount": point_count,
        "matchedBuildingIds": len(matched_ids),
        "fallbackHeightFootprints": len(fallback_ids),
        "footprintFeatures": len(unique_ids),
    }
    for key, actual in checks.items():
        expected = counts.get(key)
        if expected is not None and expected != actual:
            raise ValueError(f"Conteo {key}: manifiesto={expected}, real={actual}")
    if manifest.get("compressedTileBytes") != compressed_bytes:
        raise ValueError("Suma de bytes comprimidos no coincide con el manifiesto")

    return {
        "status": "PASS",
        "packBytes": len(raw),
        "manifestBytes": manifest_length,
        "tiles": len(tiles),
        "featureCopies": feature_copies,
        "uniqueFootprints": len(unique_ids),
        "matchedHeightFootprints": len(matched_ids),
        "fallbackHeightFootprints": len(fallback_ids),
        "rings": ring_count,
        "points": point_count,
        "compressedTileBytes": compressed_bytes,
        "fallbackMarginMeters": manifest["fallbackMarginMeters"],
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pack", type=Path)
    args = parser.parse_args()
    print(json.dumps(verify_pack(args.pack), indent=2))


if __name__ == "__main__":
    main()
