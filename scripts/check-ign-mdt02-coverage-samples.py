#!/usr/bin/env python3
import hashlib
import json
import urllib.parse
import urllib.request
from email import message_from_bytes
from pathlib import Path

manifest = json.loads(Path("data/terrain/ign-mdt02-madrid-tiles.json").read_text(encoding="utf-8"))
tiles = manifest["tiles"]
center = min(tiles, key=lambda tile: (tile["easting"]-440000)**2 + (tile["northing"]-4474000)**2)
indices = [0, len(tiles)//4, len(tiles)//2, 3*len(tiles)//4, len(tiles)-1]
selected = []
seen = set()
for index in indices:
    tile = tiles[index]
    if tile["id"] not in seen:
        selected.append(tile); seen.add(tile["id"])
if center["id"] not in seen:
    selected.append(center)

def get_asc(tile):
    params = {
        "service": "WCS", "version": "2.0.1", "request": "GetCoverage",
        "coverageId": "Elevacion25830_2",
        "subset": [f"x({tile['easting']},{tile['easting']+1000})",
                   f"y({tile['northing']},{tile['northing']+1000})"],
        "scaleSize": ["x(500)", "y(500)"],
        "format": "application/asc",
    }
    url = "https://servicios.idee.es/wcs-inspire/mdt?" + urllib.parse.urlencode(params, doseq=True)
    req = urllib.request.Request(url, headers={"User-Agent": "Madrid-Abierto WCS spatial validation/1.0"})
    with urllib.request.urlopen(req, timeout=180) as response:
        payload = response.read()
        content_type = response.headers.get("Content-Type", "")
    mime = message_from_bytes(b"Content-Type: " + content_type.encode("ascii") + b"\r\nMIME-Version: 1.0\r\n\r\n" + payload)
    asc = None
    for part in mime.walk():
        if part.get_content_type().lower() in {"application/asc", "text/plain"}:
            body = part.get_payload(decode=True)
            if body and body.lstrip().lower().startswith(b"ncols"):
                asc = body
                break
    if asc is None:
        raise RuntimeError("Respuesta WCS sin parte ASC")
    lines = [line.strip() for line in asc.decode("utf-8").splitlines() if line.strip()]
    header = {}
    i = 0
    while i < len(lines):
        bits = lines[i].split()
        if bits[0].lower() not in {"ncols","nrows","xllcorner","yllcorner","cellsize","nodata_value"}:
            break
        header[bits[0].lower()] = float(bits[1]); i += 1
    values = [float(v) for line in lines[i:] for v in line.split()]
    if int(header.get("ncols",0)) != 500 or int(header.get("nrows",0)) != 500:
        raise RuntimeError(f"Dimensiones inválidas en {tile['id']}: {header}")
    if header.get("cellsize") != 2 or header.get("xllcorner") != tile["easting"] or header.get("yllcorner") != tile["northing"]:
        raise RuntimeError(f"Georreferenciación inválida en {tile['id']}: {header}")
    if len(values) != 250000:
        raise RuntimeError(f"Recuento de celdas inválido en {tile['id']}: {len(values)}")
    nodata = header.get("nodata_value")
    valid = [v for v in values if nodata is None or v != nodata]
    if not valid:
        raise RuntimeError(f"Tesela sin alturas válidas: {tile['id']}")
    return {
        "id": tile["id"],
        "bytes": len(payload),
        "asciiBytes": len(asc),
        "sha256": hashlib.sha256(asc).hexdigest(),
        "dimensions": [500,500],
        "cellSize": header["cellsize"],
        "noDataCount": len(values)-len(valid),
        "min": min(valid),
        "max": max(valid),
        "mean": sum(valid)/len(valid),
        "url": url,
    }

results = [get_asc(tile) for tile in selected]
print(json.dumps({
    "manifestTileCount": manifest["tileCount"],
    "sampleCount": len(results),
    "samples": results,
}, ensure_ascii=False, indent=2))
