#!/usr/bin/env python3
import hashlib
import json
import math
import subprocess
import urllib.parse
import urllib.request
from email import message_from_bytes
from pyproj import Transformer

BASE = "https://servicios.idee.es/wcs-inspire/mdt"
TRANSFORM = Transformer.from_crs("EPSG:4258", "EPSG:25830", always_xy=True)
CONTROLS = [
    {"id": "847001", "lon": -3.772128250, "lat": 40.394083056, "H": 666.1725, "note": "clavo en bordillo de isleta"},
    {"id": "847002", "lon": -3.771347278, "lat": 40.393773667, "H": 671.1084, "note": "huella escalón paso inferior; no es terreno abierto"},
    {"id": "847003", "lon": -3.768763389, "lat": 40.395839639, "H": 668.3682, "note": "base de piedra junto a fuente"},
    {"id": "847004", "lon": -3.763620194, "lat": 40.399783056, "H": 658.0732, "note": "bordillo junto a parada de autobús"},
    {"id": "847017", "lon": -3.723435028, "lat": 40.437310167, "H": 644.4481, "note": "clavo cruce A-6"},
]

def extract_ascii(payload, content_type):
    wrapped = (
        b"Content-Type: " + content_type.encode("ascii") +
        b"\r\nMIME-Version: 1.0\r\n\r\n" + payload
    )
    message = message_from_bytes(wrapped)
    for part in message.walk():
        if part.get_content_type().lower() in {"application/asc", "text/plain"}:
            body = part.get_payload(decode=True)
            if body and body.lstrip().lower().startswith(b"ncols"):
                return body.decode("utf-8")
    raise RuntimeError("No se encontró la parte application/asc en multipart WCS")

def parse_ascii(text):
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    header = {}
    i = 0
    while i < len(lines):
        parts = lines[i].split()
        key = parts[0].lower()
        if key not in {"ncols", "nrows", "xllcorner", "yllcorner", "xllcenter", "yllcenter", "cellsize", "nodata_value"}:
            break
        header[key] = float(parts[1])
        i += 1
    ncols, nrows, cell = int(header["ncols"]), int(header["nrows"]), header["cellsize"]
    if "xllcorner" in header:
        west = header["xllcorner"] + cell / 2
        south = header["yllcorner"] + cell / 2
    else:
        west, south = header["xllcenter"], header["yllcenter"]
    north = south + (nrows - 1) * cell
    values = []
    for line in lines[i:]:
        values.extend(float(x) for x in line.split())
    if len(values) != ncols * nrows:
        raise RuntimeError(f"ASC inválido: esperadas {ncols*nrows} celdas, recibidas {len(values)}")
    return ncols, nrows, cell, west, north, header.get("nodata_value"), values

def bilinear(grid, east, north):
    ncols, nrows, cell, west, north_center, nodata, values = grid
    col = (east - west) / cell
    row = (north_center - north) / cell
    if col < 0 or row < 0 or col > ncols - 1 or row > nrows - 1:
        raise RuntimeError("Control fuera de la cobertura WCS")
    c0, r0 = int(math.floor(col)), int(math.floor(row))
    c1, r1 = min(c0 + 1, ncols - 1), min(r0 + 1, nrows - 1)
    v00 = values[r0*ncols+c0]
    v10 = values[r0*ncols+c1]
    v01 = values[r1*ncols+c0]
    v11 = values[r1*ncols+c1]
    if nodata is not None and any(v == nodata for v in (v00, v10, v01, v11)):
        raise RuntimeError("NODATA en la vecindad del control")
    tx, ty = col - c0, row - r0
    top = v00 + (v10-v00)*tx
    bottom = v01 + (v11-v01)*tx
    return top + (bottom-top)*ty

results = []
for control in CONTROLS:
    east, north = TRANSFORM.transform(control["lon"], control["lat"])
    params = {
        "service": "WCS", "version": "2.0.1", "request": "GetCoverage",
        "coverageId": "Elevacion25830_2",
        "subset": [f"x({east-10:.3f},{east+10:.3f})", f"y({north-10:.3f},{north+10:.3f})"],
        "scaleSize": ["x(10)", "y(10)"],
        "format": "application/asc",
    }
    url = BASE + "?" + urllib.parse.urlencode(params, doseq=True)
    req = urllib.request.Request(url, headers={"User-Agent": "Madrid-Abierto REDNAP control validation/2.0"})
    try:
        with urllib.request.urlopen(req, timeout=90) as response:
            payload = response.read()
            content_type = response.headers.get("Content-Type", "")
        ascii_text = extract_ascii(payload, content_type)
        grid = parse_ascii(ascii_text)
        raster_value = bilinear(grid, east, north)
        results.append({
            **control,
            "easting": east, "northing": north,
            "httpContentType": content_type,
            "responseBytes": len(payload),
            "sha256": hashlib.sha256(payload).hexdigest(),
            "grid": {"ncols": grid[0], "nrows": grid[1], "cellSize": grid[2],
                     "westCenter": grid[3], "northCenter": grid[4], "noData": grid[5]},
            "sampledHeight": raster_value,
            "residualRasterMinusREDNAP": raster_value - control["H"],
            "url": url,
        })
    except Exception as exc:
        results.append({"id": control["id"], "error": repr(exc), "url": url})
print(json.dumps(results, ensure_ascii=False, indent=2))
