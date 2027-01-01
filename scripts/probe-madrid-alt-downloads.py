#!/usr/bin/env python3
import json
import subprocess
import subprocess
import urllib.error
import urllib.parse
import urllib.request

URLS = {
    "mdt_2025_cog": "https://geoportal.madrid.es/fsdescargas/IDEAM_WBGEOPORTAL/ELEVACIONES/2025/MDT/MOSAICO/MDT_1m.zip",
    "carto_1000_shp": "https://geoportal.madrid.es/fsdescargas/IDEAM_WBGEOPORTAL/CARTOGRAFIA/CARTOGRAFIA_ACTUALIZADA/CM1000_CARTOGRAFIA_ACTUALIZADA_SHP.zip",
    "carto_1000_gpkg": "https://geoportal.madrid.es/fsdescargas/IDEAM_WBGEOPORTAL/CARTOGRAFIA/CARTOGRAFIA_ACTUALIZADA/CM1000_CARTOGRAFIA_ACTUALIZADA_GPKG.zip",
    "carto_1000_geoparquet": "https://geoportal.madrid.es/fsdescargas/IDEAM_WBGEOPORTAL/CARTOGRAFIA/CARTOGRAFIA_ACTUALIZADA/CM1000_CARTOGRAFIA_ACTUALIZADA_GEOPARQUET.zip",
    "carto_5000_shp": "https://geoportal.madrid.es/fsdescargas/IDEAM_WBGEOPORTAL/CARTOGRAFIA/CARTOGRAFIA_ACTUALIZADA/CM5000_CARTOGRAFIA_ACTUALIZADA.zip",
    "carto_utiles": "https://geoportal.madrid.es/fsdescargas/IDEAM_WBGEOPORTAL/CARTOGRAFIA/CARTOGRAFIA_ACTUALIZADA/utiles/utiles.zip",
}
results = []
for name, url in URLS.items():
    req = urllib.request.Request(url, headers={
        "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
        "Range": "bytes=0-1023",
        "Referer": "https://geoportal.madrid.es/",
    })
    try:
        with urllib.request.urlopen(req, timeout=40) as response:
            chunk = response.read(1024)
            results.append({
                "name": name, "status": response.status,
                "content_type": response.headers.get("Content-Type"),
                "content_length": response.headers.get("Content-Length"),
                "content_range": response.headers.get("Content-Range"),
                "accept_ranges": response.headers.get("Accept-Ranges"),
                "bytes_received": len(chunk),
                "signature_hex": chunk[:16].hex(),
                "final_url": response.geturl(),
            })
    except Exception as exc:
        results.append({"name": name, "error": repr(exc)})
SERVICES = {
    "mdt_wcs_capabilities": "https://servpub.madrid.es/georaster/ELEVACIONES/MDT_ACTUALIZADO/ows?service=WCS&version=2.0.1&request=GetCapabilities",
    "mdt_wms_capabilities": "https://servpub.madrid.es/georaster/ELEVACIONES/MDT_ACTUALIZADO/ows?service=WMS&version=1.3.0&request=GetCapabilities",
    "mdt_wcs_legacy_capabilities": "https://servpub.madrid.es/georaster/ELEVACIONES/MDT_ACTUALIZADO/wcs?service=WCS&version=1.0.0&request=GetCapabilities",
}
for name, url in SERVICES.items():
    req = urllib.request.Request(url, headers={
        "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
        "Referer": "https://geoportal.madrid.es/",
    })
    try:
        with urllib.request.urlopen(req, timeout=40) as response:
            chunk = response.read(5000)
            results.append({
                "name": name, "status": response.status,
                "content_type": response.headers.get("Content-Type"),
                "bytes_received": len(chunk),
                "preview": chunk[:500].decode("utf-8", "replace"),
                "final_url": response.geturl(),
            })
    except Exception as exc:
        results.append({"name": name, "error": repr(exc)})

# Inspect WMS capabilities and test whether the server exposes raw TIFF/GeoTIFF
# map output, rather than only rendered images.
import xml.etree.ElementTree as ET
wms_url = SERVICES["mdt_wms_capabilities"]
with urllib.request.urlopen(urllib.request.Request(wms_url, headers={"User-Agent": "Mozilla/5.0"}), timeout=40) as response:
    caps = response.read()
root = ET.fromstring(caps)
ns = {"w": "http://www.opengis.net/wms"}
formats = [node.text for node in root.findall(".//w:GetMap/w:Format", ns)]
layers = []
for layer in root.findall(".//w:Layer/w:Layer", ns):
    name = layer.findtext("w:Name", namespaces=ns)
    title = layer.findtext("w:Title", namespaces=ns)
    if name:
        layers.append({"name": name, "title": title})
results.append({"name": "wms_advertised_formats", "formats": formats, "layers": layers[:50]})

candidate = next((x["name"] for x in layers if x["name"] and ("MDT" in x["name"].upper() or "TERRENO" in (x["title"] or "").upper())), "MDT_ACTUALIZADO")
if candidate:
    base = "https://servpub.madrid.es/georaster/ELEVACIONES/MDT_ACTUALIZADO/ows"
    for fmt in ["image/geotiff", "image/geotiff8", "image/png"]:
        params = urllib.parse.urlencode({
            "service": "WMS", "version": "1.3.0", "request": "GetMap",
            "layers": candidate, "styles": "", "crs": "EPSG:25830",
            "bbox": "440000,4474000,440100,4474100",
            "width": "64", "height": "64", "format": fmt,
        })
        try:
            req = urllib.request.Request(base + "?" + params, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=40) as response:
                data = response.read()
                result = {
                    "name": "getmap_" + fmt,
                    "status": response.status,
                    "content_type": response.headers.get("Content-Type"),
                    "bytes_received": len(data),
                    "signature_hex": data[:32].hex(),
                    "preview": data[:120].decode("utf-8", "replace") if data[:2] != b"II" and data[:2] != b"MM" else None,
                }
                if data[:2] in (b"II", b"MM"):
                    out = "/tmp/mdt_" + fmt.split("/")[-1] + (".tif" if "geotiff" in fmt else ".bin")
                    with open(out, "wb") as file:
                        file.write(data)
                    try:
                        info = json.loads(subprocess.check_output(["gdalinfo", "-json", out], text=True))
                        result["gdal"] = {
                            "driver": info.get("driverShortName"),
                            "size": info.get("size"),
                            "coordinateSystem": info.get("coordinateSystem", {}).get("wkt"),
                            "geoTransform": info.get("geoTransform"),
                            "bands": [{
                                "type": band.get("type"),
                                "colorInterpretation": band.get("colorInterpretation"),
                                "min": band.get("minimum"),
                                "max": band.get("maximum"),
                                "noDataValue": band.get("noDataValue"),
                            } for band in info.get("bands", [])],
                        }
                    except Exception as error:
                        result["gdal_error"] = repr(error)
                results.append(result)
        except Exception as exc:
            results.append({"name": "getmap_" + fmt, "error": repr(exc)})

print(json.dumps(results, ensure_ascii=False, indent=2))
