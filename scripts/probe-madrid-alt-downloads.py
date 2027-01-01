#!/usr/bin/env python3
import json
import subprocess
import urllib.error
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
print(json.dumps(results, ensure_ascii=False, indent=2))
