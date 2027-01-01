#!/usr/bin/env python3
import gzip
import hashlib
import json
import urllib.parse
import urllib.request
from email import message_from_bytes

params = {
    "service": "WCS", "version": "2.0.1", "request": "GetCoverage",
    "coverageId": "Elevacion25830_2",
    "subset": ["x(439500,440500)", "y(4473500,4474500)"],
    "scaleSize": ["x(500)", "y(500)"],
    "format": "application/asc",
}
url = "https://servicios.idee.es/wcs-inspire/mdt?" + urllib.parse.urlencode(params, doseq=True)
req = urllib.request.Request(url, headers={"User-Agent": "Madrid-Abierto terrain tile sizing/1.0"})
with urllib.request.urlopen(req, timeout=180) as response:
    payload = response.read()
    content_type = response.headers.get("Content-Type", "")
message = message_from_bytes(
    b"Content-Type: " + content_type.encode("ascii") + b"\r\nMIME-Version: 1.0\r\n\r\n" + payload
)
asc = None
for part in message.walk():
    if part.get_content_type().lower() in {"application/asc", "text/plain"}:
        body = part.get_payload(decode=True)
        if body and body.lstrip().lower().startswith(b"ncols"):
            asc = body
            break
if asc is None:
    raise SystemExit("No se encontró la parte ASCII en multipart WCS")
lines = [line.strip() for line in asc.decode("utf-8").splitlines() if line.strip()]
header = {}
i = 0
while i < len(lines):
    bits = lines[i].split()
    if bits[0].lower() not in {"ncols","nrows","xllcorner","yllcorner","cellsize","nodata_value"}:
        break
    header[bits[0].lower()] = float(bits[1])
    i += 1
values = [float(token) for line in lines[i:] for token in line.split()]
if len(values) != int(header["ncols"] * header["nrows"]):
    raise SystemExit(f"Dimensiones inválidas: {len(values)} celdas")
minimum, maximum = min(values), max(values)
offset = int(minimum // 1)
encoded = [round((v-offset)*100) for v in values]
if min(encoded) < -32768 or max(encoded) > 32767:
    raise SystemExit("El tile no cabe en Int16 con cuantización de 1 cm")
binary = b"".join(int(v).to_bytes(2, "little", signed=True) for v in encoded)
report = {
    "url": url,
    "status": 200,
    "mimeContentType": content_type,
    "multipartBytes": len(payload),
    "asciiBytes": len(asc),
    "asciiGzipBytes": len(gzip.compress(asc, compresslevel=9)),
    "sha256Multipart": hashlib.sha256(payload).hexdigest(),
    "sha256Ascii": hashlib.sha256(asc).hexdigest(),
    "dimensions": [int(header["ncols"]), int(header["nrows"])],
    "cellSize": header["cellsize"],
    "nodata": header.get("nodata_value"),
    "min": minimum,
    "max": maximum,
    "mean": sum(values)/len(values),
    "storageEncoding": {"type": "Int16", "unit": "centimetre", "offsetMetres": offset,
                        "binaryBytes": len(binary), "binaryGzipBytes": len(gzip.compress(binary, compresslevel=9)),
                        "minEncoded": min(encoded), "maxEncoded": max(encoded)},
}
print(json.dumps(report, ensure_ascii=False, indent=2))
