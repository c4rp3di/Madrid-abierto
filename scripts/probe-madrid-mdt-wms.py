#!/usr/bin/env python3
import json
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

SERVICES = {
    "mdt_2025": "https://servpub.madrid.es/georaster/ELEVACIONES/MDT_2025/ows",
    "mdt_actualizado": "https://servpub.madrid.es/georaster/ELEVACIONES/MDT_ACTUALIZADO/ows",
}
POINTS = {
    "REDNAP_847001": (-3.772128250, 40.394083056, 666.1725),
    "REDNAP_847003": (-3.768763389, 40.395839639, 668.3682),
    "REDNAP_847004": (-3.763620194, 40.399783056, 658.0732),
    "REDNAP_847017": (-3.723435028, 40.437310167, 644.4481),
}
UA = "Madrid-Abierto-elevation-metadata-probe/1.0"

def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "*/*"})
    with urllib.request.urlopen(req, timeout=40) as response:
        return response.status, response.headers.get("Content-Type"), response.read()

def parse_layers(xml_bytes):
    root = ET.fromstring(xml_bytes)
    layers = []
    for layer in root.iter():
        if layer.tag.endswith("Layer"):
            name = next((child.text for child in layer if child.tag.endswith("Name") and child.text), None)
            title = next((child.text for child in layer if child.tag.endswith("Title") and child.text), None)
            if name:
                layers.append({"name": name, "title": title})
    return layers

def lonlat_to_utm30(lon, lat):
    try:
        from pyproj import Transformer
        transformer = Transformer.from_crs("EPSG:4326", "EPSG:25830", always_xy=True)
        return transformer.transform(lon, lat)
    except ImportError:
        # Madrid ETRS89 / UTM 30N projection via GDAL OSR fallback
        from osgeo import osr
        src, dst = osr.SpatialReference(), osr.SpatialReference()
        src.ImportFromEPSG(4326); dst.ImportFromEPSG(25830)
        transform = osr.CoordinateTransformation(src, dst)
        x, y, _ = transform.TransformPoint(lon, lat)
        return x, y

reports = {}
for service_name, endpoint in SERVICES.items():
    record = {"endpoint": endpoint}
    try:
        query = urllib.parse.urlencode({
            "service": "WMS", "version": "1.3.0", "request": "GetCapabilities"
        })
        status, content_type, payload = fetch(endpoint + "?" + query)
        record["capabilities"] = {"http": status, "contentType": content_type, "bytes": len(payload)}
        layers = parse_layers(payload)
        record["layers"] = layers
        candidate_layers = [x["name"] for x in layers if "mdt" in (x["name"] + " " + str(x["title"])).lower()]
        record["mdtLayers"] = candidate_layers
        samples = {}
        for point_name, (lon, lat, reference_h) in POINTS.items():
            x, y = lonlat_to_utm30(lon, lat)
            point_results = []
            for layer_name in candidate_layers:
                params = urllib.parse.urlencode({
                    "service": "WMS", "version": "1.3.0", "request": "GetFeatureInfo",
                    "layers": layer_name, "query_layers": layer_name,
                    "crs": "EPSG:25830",
                    "bbox": f"{x-5:.3f},{y-5:.3f},{x+5:.3f},{y+5:.3f}",
                    "width": 101, "height": 101, "i": 50, "j": 50,
                    "info_format": "application/json", "feature_count": 5,
                })
                try:
                    s, ct, body = fetch(endpoint + "?" + params)
                    point_results.append({
                        "layer": layer_name, "http": s, "contentType": ct,
                        "body": body[:2000].decode("utf-8", "replace"),
                    })
                except Exception as exc:
                    point_results.append({"layer": layer_name, "error": str(exc)})
            samples[point_name] = {
                "lon": lon, "lat": lat, "referenceOrthometricH": reference_h,
                "utm30": [x, y], "results": point_results,
            }
        record["samples"] = samples
    except Exception as exc:
        record["error"] = str(exc)
    reports[service_name] = record

print(json.dumps(reports, ensure_ascii=False, indent=2))
