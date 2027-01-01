#!/usr/bin/env python3
"""Inspecciona la descarga oficial de huellas 2D con ID_3D sin versionar el ZIP."""
import hashlib
import json
import struct
import urllib.error
import urllib.request
import zipfile
from collections import Counter
from io import BytesIO

URL = "https://geoportal.madrid.es/fsdescargas/IDEAM_WBGEOPORTAL/CARTOGRAFIA/CARTOGRAFIA_ACTUALIZADA/3D_EDIFICACIONES_CONSTRUCCIONES/SHP_ID3D/EDIFICACIONES_CONSTRUCCIONES_2D_P.zip"


def shp_header(data):
    if len(data) < 100:
        raise ValueError("SHP header truncado")
    file_code = struct.unpack(">i", data[:4])[0]
    file_words = struct.unpack(">i", data[24:28])[0]
    version, shape_type = struct.unpack("<ii", data[28:36])
    if file_code != 9994 or version != 1000:
        raise ValueError("Cabecera SHP no válida")
    bounds = struct.unpack("<8d", data[36:100])
    offset = 100
    records = 0
    types = Counter()
    while offset < len(data):
        if offset + 8 > len(data):
            raise ValueError("Registro SHP truncado")
        _, words = struct.unpack(">ii", data[offset:offset + 8])
        size = words * 2
        start = offset + 8
        end = start + size
        if size < 4 or end > len(data):
            raise ValueError("Longitud de registro SHP no válida")
        record_type = struct.unpack("<i", data[start:start + 4])[0]
        types[str(record_type)] += 1
        records += 1
        offset = end
    if file_words * 2 != len(data):
        raise ValueError("Longitud SHP no coincide con cabecera")
    return {
        "shapeType": shape_type, "records": records, "recordTypes": dict(types),
        "extentXY": [bounds[0], bounds[1], bounds[2], bounds[3]],
        "extentZ": [bounds[4], bounds[5]],
    }


def dbf_header(data):
    if len(data) < 33:
        raise ValueError("DBF header truncado")
    records = struct.unpack("<I", data[4:8])[0]
    header_len, record_len = struct.unpack("<HH", data[8:12])
    fields = []
    pos = 32
    while pos < header_len:
        if data[pos] == 0x0D:
            break
        descriptor = data[pos:pos + 32]
        if len(descriptor) != 32:
            raise ValueError("Descriptor DBF truncado")
        name = descriptor[:11].split(b"\\0", 1)[0].decode("ascii", "replace")
        fields.append({
            "name": name, "type": chr(descriptor[11]),
            "length": descriptor[16], "decimals": descriptor[17],
        })
        pos += 32
    if header_len + records * record_len > len(data):
        raise ValueError("DBF records truncados")
    return records, header_len, record_len, fields


def inspect_dbf(data):
    records, start, record_len, fields = dbf_header(data)
    id_field = next((f for f in fields if f["name"].upper() == "ID_3D"), None)
    stats = {"id3dField": id_field, "id3dNull": 0, "id3dUnique": 0, "id3dExamples": []}
    if id_field:
        index = fields.index(id_field)
        offset = 1 + sum(f["length"] for f in fields[:index])
        values = set()
        for row in range(records):
            record = data[start + row * record_len:start + (row + 1) * record_len]
            if not record or record[0:1] == b"*":
                continue
            value = record[offset:offset + id_field["length"]].decode("utf-8", "replace").strip()
            if not value:
                stats["id3dNull"] += 1
            else:
                values.add(value)
                if len(stats["id3dExamples"]) < 5 and value not in stats["id3dExamples"]:
                    stats["id3dExamples"].append(value)
        stats["id3dUnique"] = len(values)
    return records, fields, stats


def main():
    headers = {
        "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
        "Referer": "https://geoportal.madrid.es/IDEAM_WBGEOPORTAL/dataset.iam?id=ece2d15a-d16f-46e8-aaec-9576771b9997",
        "Accept": "application/zip,application/octet-stream,*/*",
    }
    request = urllib.request.Request(URL, headers=headers)
    try:
        with urllib.request.urlopen(request, timeout=180) as response:
            if response.status != 200:
                raise RuntimeError(f"Descarga HTTP inesperada: {response.status}")
            archive = response.read()
            content_type = response.headers.get("Content-Type")
    except urllib.error.HTTPError as error:
        print(json.dumps({
            "status": "BLOCKED",
            "sourceUrl": URL,
            "httpStatus": error.code,
            "reason": str(error.reason),
            "detail": error.read(500).decode("utf-8", "replace"),
            "note": "La descarga pública está bloqueada desde GitHub Actions; no se inspecciona ni se inventa el contenido del ZIP.",
        }, ensure_ascii=False, indent=2))
        return
    digest = hashlib.sha256(archive).hexdigest()
    zf = zipfile.ZipFile(BytesIO(archive))
    bad_entry = zf.testzip()
    if bad_entry:
        raise RuntimeError(f"CRC ZIP incorrecto: {bad_entry}")
    names = zf.namelist()
    shp_names = [name for name in names if name.lower().endswith(".shp")]
    layers = []
    total_records = 0
    id3d_layers = 0
    for shp_name in sorted(shp_names):
        stem = shp_name[:-4]
        dbf_name = next((name for name in names if name.lower() == (stem + ".dbf").lower()), None)
        prj_name = next((name for name in names if name.lower() == (stem + ".prj").lower()), None)
        cpg_name = next((name for name in names if name.lower() == (stem + ".cpg").lower()), None)
        if not dbf_name:
            raise RuntimeError(f"Falta DBF para {shp_name}")
        shape = shp_header(zf.read(shp_name))
        dbf_records, fields, id_stats = inspect_dbf(zf.read(dbf_name))
        if shape["records"] != dbf_records:
            raise RuntimeError(f"SHP/DBF desalineados en {stem}: {shape['records']} != {dbf_records}")
        if id_stats["id3dField"]:
            id3d_layers += 1
        total_records += dbf_records
        prj = zf.read(prj_name).decode("utf-8", "replace") if prj_name else ""
        layers.append({
            "name": stem, **shape, "dbfRecords": dbf_records,
            "fields": fields, **id_stats,
            "epsg25830": "25830" in prj,
            "cpg": zf.read(cpg_name).decode("ascii", "replace").strip() if cpg_name else None,
        })
    if not shp_names or id3d_layers == 0:
        raise RuntimeError("No se encontraron capas SHP con el campo ID_3D")
    print(json.dumps({
        "sourceUrl": URL, "httpStatus": 200, "contentType": content_type,
        "zipBytes": len(archive), "zipSha256": digest,
        "zipEntries": len(names), "zipCrc": "PASS",
        "shapefileLayers": len(layers), "totalFeatures": total_records,
        "layersWithID3D": id3d_layers, "layers": layers,
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
