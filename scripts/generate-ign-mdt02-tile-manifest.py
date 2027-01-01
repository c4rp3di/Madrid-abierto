#!/usr/bin/env python3
import json
import math
import urllib.parse
import urllib.request
from pathlib import Path
from shapely.geometry import box, shape

SERVICE = (
    "https://services-eu1.arcgis.com/UrtTdLP2PYSxwtI6/arcgis/rest/services/"
    "L%C3%ADmites_administrativos_oficiales_del_Ayuntamiento_de_Madrid/FeatureServer/4/query"
)
PARAMS = {
    "where": "1=1",
    "outFields": "FID,TM,Area",
    "returnGeometry": "true",
    "outSR": "25830",
    "f": "geojson",
}
url = SERVICE + "?" + urllib.parse.urlencode(PARAMS)
request = urllib.request.Request(url, headers={"User-Agent": "Madrid-Abierto terrain manifest/1.0"})
with urllib.request.urlopen(request, timeout=90) as response:
    payload = json.load(response)

if payload.get("type") != "FeatureCollection" or len(payload.get("features", [])) != 1:
    raise SystemExit("El servicio no devolvió un único término municipal")
crs_name = payload.get("crs", {}).get("properties", {}).get("name", "")
if not crs_name.endswith("EPSG:25830"):
    raise SystemExit(f"CRS inesperado en límite municipal: {crs_name}")
feature = payload["features"][0]
geometry = shape(feature["geometry"])
if geometry.geom_type not in {"Polygon", "MultiPolygon"} or geometry.is_empty or not geometry.is_valid:
    raise SystemExit("Geometría municipal vacía, inválida o no poligonal")

tile_size = 1000
min_e, min_n, max_e, max_n = geometry.bounds
start_e = math.floor(min_e / tile_size) * tile_size
start_n = math.floor(min_n / tile_size) * tile_size
end_e = math.ceil(max_e / tile_size) * tile_size
end_n = math.ceil(max_n / tile_size) * tile_size
tiles = []
for northing in range(start_n, end_n, tile_size):
    for easting in range(start_e, end_e, tile_size):
        if geometry.intersects(box(easting, northing, easting + tile_size, northing + tile_size)):
            tiles.append({
                "id": f"{easting}_{northing}",
                "easting": easting,
                "northing": northing,
            })

area_m2 = float(feature.get("properties", {}).get("Area", geometry.area))
if abs(area_m2 - geometry.area) / max(area_m2, 1) > 0.01:
    raise SystemExit("El área geométrica no coincide con el atributo municipal en un 1%")

estimated_bytes_per_tile = 350_000
manifest = {
    "manifestVersion": 1,
    "city": "Madrid",
    "boundary": {
        "source": "Ayuntamiento de Madrid — Límites administrativos oficiales",
        "service": SERVICE,
        "layerId": 4,
        "layerName": "TERMINO_MPAL_AYTO_MADRID",
        "featureId": feature.get("id"),
        "crs": "EPSG:25830",
        "license": "CC BY 4.0",
        "areaSquareMetres": round(geometry.area, 3),
        "bounds": [round(x, 3) for x in geometry.bounds],
    },
    "terrain": {
        "source": "Instituto Geográfico Nacional — PNOA MDT02 WCS",
        "wcs": "https://servicios.idee.es/wcs-inspire/mdt",
        "coverageId": "Elevacion25830_2",
        "horizontalCrs": "EPSG:25830",
        "verticalDatum": "ORTHOMETRIC_EGM08_REDNAP",
        "verticalDatumEvidence": "Inferred from RD 1071/2007 article 4; WCS metadata declares orthometric heights but does not publish an explicit VCS.",
        "resolutionMetres": 2,
        "tileSizeMetres": tile_size,
        "pixelsPerSide": 500,
        "format": "application/asc",
        "storageEncoding": "Int16 centimetres with per-tile metre offset and gzip",
        "estimatedBytesPerTile": estimated_bytes_per_tile,
        "estimatedTotalBytes": estimated_bytes_per_tile * len(tiles),
    },
    "tileCount": len(tiles),
    "tiles": tiles,
}
out = Path("data/terrain/ign-mdt02-madrid-tiles.json")
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(json.dumps(manifest, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
print(json.dumps({
    "manifest": str(out),
    "featureId": feature.get("id"),
    "geometryType": geometry.geom_type,
    "geometryValid": geometry.is_valid,
    "areaSquareKilometres": round(geometry.area / 1e6, 3),
    "bounds": manifest["boundary"]["bounds"],
    "tileCount": len(tiles),
    "estimatedTotalBytes": manifest["terrain"]["estimatedTotalBytes"],
    "firstTiles": tiles[:5],
    "lastTiles": tiles[-5:],
}, ensure_ascii=False, indent=2))
