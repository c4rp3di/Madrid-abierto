#!/usr/bin/env python3
import json
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

SERVICES = {
    "mdt_2025": "https://servpub.madrid.es/georaster/ELEVACIONES/MDT_2025/ows",
    "mdt_actualizado": "https://servpub.madrid.es/georaster/ELEVACIONES/MDT_ACTUALIZADO/ows",
}
POINT = (-3.772128250, 40.394083056)
UTM = (434471.4900052317, 4471784.219699468)
UA = "Madrid-Abierto-WCS-probe/1.0"

def fetch(url):
    request = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "*/*"})
    with urllib.request.urlopen(request, timeout=60) as response:
        return response.status, response.headers.get("Content-Type"), response.read()

def request_url(base, params):
    return base + "?" + urllib.parse.urlencode(params, doseq=True)

reports = {}
for key, endpoint in SERVICES.items():
    record = {"endpoint": endpoint}
    for service in ("WCS", "WMS"):
        try:
            url = request_url(endpoint, {
                "service": service, "version": "2.0.1" if service == "WCS" else "1.3.0",
                "request": "GetCapabilities",
            })
            status, content_type, body = fetch(url)
            item = {"http": status, "contentType": content_type, "bytes": len(body),
                    "preview": body[:500].decode("utf-8", "replace")}
            if service == "WCS":
                root = ET.fromstring(body)
                coverage_ids = [x.text for x in root.iter() if x.tag.endswith("CoverageId") and x.text]
                formats = [x.text for x in root.iter() if x.tag.endswith("formatSupported") and x.text]
                item["coverageIds"] = coverage_ids
                item["formats"] = formats
                descriptions = {}
                for coverage_id in coverage_ids:
                    try:
                        s, ct, desc = fetch(request_url(endpoint, {
                            "service": "WCS", "version": "2.0.1", "request": "DescribeCoverage",
                            "coverageId": coverage_id,
                        }))
                        desc_root = ET.fromstring(desc)
                        axis_labels = [x.text for x in desc_root.iter() if x.tag.endswith("axisLabels") and x.text]
                        lower = [x.text for x in desc_root.iter() if x.tag.endswith("lowerCorner") and x.text]
                        upper = [x.text for x in desc_root.iter() if x.tag.endswith("upperCorner") and x.text]
                        descriptions[coverage_id] = {
                            "http": s, "contentType": ct, "bytes": len(desc),
                            "axisLabels": axis_labels, "lowerCorner": lower, "upperCorner": upper,
                            "preview": desc[:1000].decode("utf-8", "replace"),
                        }
                    except Exception as exc:
                        descriptions[coverage_id] = {"error": str(exc)}
                item["descriptions"] = descriptions
            record[service] = item
        except Exception as exc:
            record[service] = {"error": str(exc)}

    # Probe WMS GetMap formats over a 100 m square near a surveyed REDNAP point.
    maps = {}
    for fmt in ("image/tiff", "image/geotiff", "image/png"):
        try:
            url = request_url(endpoint, {
                "service": "WMS", "version": "1.3.0", "request": "GetMap",
                "layers": "MDT_2025" if key == "mdt_2025" else "MDT_ACTUALIZADO",
                "styles": "", "crs": "EPSG:25830",
                "bbox": f"{UTM[0]-50},{UTM[1]-50},{UTM[0]+50},{UTM[1]+50}",
                "width": 20, "height": 20, "format": fmt,
            })
            s, ct, body = fetch(url)
            maps[fmt] = {"http": s, "contentType": ct, "bytes": len(body),
                         "signature": body[:32].hex(), "preview": body[:80].decode("utf-8","replace")}
        except Exception as exc:
            maps[fmt] = {"error": str(exc)}
    record["getMapFormats"] = maps
    reports[key] = record

print(json.dumps(reports, ensure_ascii=False, indent=2))
