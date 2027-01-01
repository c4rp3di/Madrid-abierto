#!/usr/bin/env python3
"""Busca una capa de huellas consultable con ID_3D en los servicios ArcGIS municipales."""
import json
import urllib.error
import urllib.parse
import urllib.request

BASES = [
    "https://sigma.madrid.es/hosted/rest/services/cartografia/EDIFICIOS_ALTURAS/MapServer/0",
    "https://sigma.madrid.es/vector/rest/services/MAPAS_BASE/CARTOBASE_GRIS/FeatureServer/409",
    "https://sigma.madrid.es/vector/rest/services/MAPAS_BASE/CARTOBASE_GRIS/MapServer/409",
    "https://sigma.madrid.es/vector/rest/services/MAPAS_BASE/CARTOBASE_GRIS_2023/FeatureServer/409",
    "https://sigma.madrid.es/vector/rest/services/MAPAS_BASE/CARTOBASE_GRIS_2023/MapServer/409",
]


def get_json(url, params):
    target = url + "?" + urllib.parse.urlencode(params)
    request = urllib.request.Request(target, headers={
        "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
        "Accept": "application/json,*/*",
        "Referer": "https://sigma.madrid.es/",
    })
    with urllib.request.urlopen(request, timeout=60) as response:
        if response.status != 200:
            raise RuntimeError(f"HTTP {response.status} en {url}")
        return json.loads(response.read().decode("utf-8"))


def main():
    envelope = {
        "xmin": -3.715, "ymin": 40.410, "xmax": -3.690, "ymax": 40.430,
        "spatialReference": {"wkid": 4326},
    }
    attempts = []
    for layer_url in BASES:
        try:
            metadata = get_json(layer_url, {"f": "pjson"})
            fields = {field.get("name", "").upper(): field for field in metadata.get("fields", [])}
            checks = {
                "polygon": metadata.get("geometryType") == "esriGeometryPolygon",
                "hasZ": bool(metadata.get("hasZ")),
                "wkid25830": metadata.get("extent", {}).get("spatialReference", {}).get("wkid") == 25830,
                "id3d": "ID_3D" in fields,
            }
            if not all(checks.values()):
                attempts.append({"layerUrl": layer_url, "status": "METADATA_MISMATCH", "checks": checks})
                continue
            query = get_json(layer_url + "/query", {
                "where": "1=1",
                "geometry": json.dumps(envelope, separators=(",", ":")),
                "geometryType": "esriGeometryEnvelope",
                "spatialRel": "esriSpatialRelIntersects",
                "inSR": 4326,
                "outSR": 25830,
                "outFields": ",".join(name for name in ["OBJECTID", "ID_3D", "NIVEL", "ORIGEN", "ALTURA", "Z_EDIFICIO_HUELLA", "Z_EDIFICIO_CAMBIO_ALTURA"] if name in fields),
                "returnGeometry": "true",
                "resultRecordCount": 10,
                "f": "pjson",
            })
            if "error" in query:
                attempts.append({"layerUrl": layer_url, "status": "QUERY_UNSUPPORTED", "error": query["error"]})
                continue
            features = query.get("features", [])
            summaries = []
            for feature in features:
                geometry = feature.get("geometry") or {}
                rings = geometry.get("rings", [])
                z_values = []
                vertices = 0
                for ring in rings:
                    for coordinate in ring:
                        vertices += 1
                        if len(coordinate) >= 3 and isinstance(coordinate[2], (int, float)):
                            z_values.append(float(coordinate[2]))
                attrs = feature.get("attributes") or {}
                summaries.append({
                    "objectId": attrs.get("OBJECTID"), "id3d": attrs.get("ID_3D"),
                    "nivel": attrs.get("NIVEL"), "origen": attrs.get("ORIGEN"),
                    "buildingHeight": attrs.get("ALTURA"),
                    "footprintZ": attrs.get("Z_EDIFICIO_HUELLA"),
                    "heightChangeZ": attrs.get("Z_EDIFICIO_CAMBIO_ALTURA"),
                    "rings": len(rings), "vertices": vertices,
                    "zMin": min(z_values) if z_values else None,
                    "zMax": max(z_values) if z_values else None,
                    "coordinatesHaveZ": bool(z_values),
                })
            report = {
                "status": "PASS" if features else "NO_FEATURES",
                "layerUrl": layer_url, "layerName": metadata.get("name"),
                "geometryType": metadata.get("geometryType"), "hasZ": metadata.get("hasZ"),
                "spatialReference": metadata.get("extent", {}).get("spatialReference"),
                "maxRecordCount": metadata.get("maxRecordCount"),
                "supportsPagination": metadata.get("advancedQueryCapabilities", {}).get("supportsPagination"),
                "id3dField": fields["ID_3D"], "queryEnvelopeWgs84": envelope,
                "featureCount": len(features),
                "exceededTransferLimit": query.get("exceededTransferLimit", False),
                "features": summaries, "previousAttempts": attempts,
            }
            print(json.dumps(report, ensure_ascii=False, indent=2))
            if not features or any(not item["coordinatesHaveZ"] for item in summaries):
                raise RuntimeError("La consulta no devolvió huellas con Z en la ventana de Puerta del Sol")
            return
        except urllib.error.HTTPError as error:
            attempts.append({"layerUrl": layer_url, "status": "HTTP_ERROR", "httpStatus": error.code})
        except Exception as error:
            attempts.append({"layerUrl": layer_url, "status": "ERROR", "reason": str(error)[:500]})

    print(json.dumps({
        "status": "BLOCKED",
        "attempts": attempts,
        "note": "La metadata puede ser visible, pero ningún endpoint probado permitió consultar geometrías de huellas.",
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
