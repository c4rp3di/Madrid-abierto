#!/usr/bin/env python3
"""Consulta huellas 3D del FeatureServer municipal alternativo CARTOBASE_GRIS_2023."""
import json
import urllib.parse
import urllib.request

LAYER_URL = "https://sigma.madrid.es/vector/rest/services/MAPAS_BASE/CARTOBASE_GRIS_2023/MapServer/409"


def get_json(url, params):
    target = url + "?" + urllib.parse.urlencode(params)
    request = urllib.request.Request(target, headers={
        "User-Agent": "Mozilla/5.0 (compatible; Madrid-Abierto-footprint-probe/1.0)",
        "Accept": "application/json,*/*",
    })
    with urllib.request.urlopen(request, timeout=60) as response:
        if response.status != 200:
            raise RuntimeError(f"HTTP {response.status} en {url}")
        return json.loads(response.read().decode("utf-8"))


def main():
    metadata = get_json(LAYER_URL, {"f": "pjson"})
    fields = {field.get("name", "").upper(): field for field in metadata.get("fields", [])}
    if metadata.get("geometryType") != "esriGeometryPolygon":
        raise RuntimeError("La capa alternativa no es poligonal")
    if not metadata.get("hasZ"):
        raise RuntimeError("La capa alternativa no declara coordenadas Z")
    if metadata.get("extent", {}).get("spatialReference", {}).get("wkid") != 25830:
        raise RuntimeError("La capa alternativa no declara EPSG:25830")
    if "ID_3D" not in fields:
        raise RuntimeError("La capa alternativa no contiene ID_3D")

    envelope = {
        "xmin": -3.715, "ymin": 40.410, "xmax": -3.690, "ymax": 40.430,
        "spatialReference": {"wkid": 4326},
    }
    query = get_json(LAYER_URL + "/query", {
        "where": "1=1",
        "geometry": json.dumps(envelope, separators=(",", ":")),
        "geometryType": "esriGeometryEnvelope",
        "spatialRel": "esriSpatialRelIntersects",
        "inSR": 4326,
        "outSR": 25830,
        "outFields": "OBJECTID,ID_3D,NIVEL,ORIGEN",
        "returnGeometry": "true",
        "resultRecordCount": 10,
        "f": "pjson",
    })
    if "error" in query:
        raise RuntimeError("ArcGIS Query error: " + json.dumps(query["error"], ensure_ascii=False))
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
            "objectId": attrs.get("OBJECTID"),
            "id3d": attrs.get("ID_3D"),
            "nivel": attrs.get("NIVEL"),
            "origen": attrs.get("ORIGEN"),
            "rings": len(rings),
            "vertices": vertices,
            "zMin": min(z_values) if z_values else None,
            "zMax": max(z_values) if z_values else None,
            "coordinatesHaveZ": bool(z_values),
        })
    report = {
        "status": "PASS" if features else "NO_FEATURES",
        "layerUrl": LAYER_URL,
        "layerName": metadata.get("name"),
        "geometryType": metadata.get("geometryType"),
        "hasZ": metadata.get("hasZ"),
        "hasM": metadata.get("hasM"),
        "spatialReference": metadata.get("extent", {}).get("spatialReference"),
        "maxRecordCount": metadata.get("maxRecordCount"),
        "supportsPagination": metadata.get("advancedQueryCapabilities", {}).get("supportsPagination"),
        "id3dField": fields["ID_3D"],
        "queryEnvelopeWgs84": envelope,
        "featureCount": len(features),
        "exceededTransferLimit": query.get("exceededTransferLimit", False),
        "features": summaries,
    }
    print(json.dumps(report, ensure_ascii=False, indent=2))
    if not features:
        raise RuntimeError("La consulta espacial no devolvió huellas en la ventana de Puerta del Sol")
    if any(not feature["coordinatesHaveZ"] for feature in summaries):
        raise RuntimeError("Hay huellas sin Z en la respuesta; revisar contrato de geometría")


if __name__ == "__main__":
    main()
