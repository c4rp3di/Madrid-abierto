#!/usr/bin/env python3
import concurrent.futures
import json
import urllib.error
import urllib.parse
import urllib.request

BASE = "https://geoportal.madrid.es/fsdescargas/IDEAM_WBGEOPORTAL/CARTOGRAFIA/CARTOGRAFIA_ACTUALIZADA/3D_EDIFICACIONES_CONSTRUCCIONES/DISTRITOS/MULTIPATCH_ACTUALIZADO/"
FILES = ["01.Centro_3D.ZIP","02.Arganzuela_3D.ZIP","03.Retiro_3D.ZIP","04.Salamanca_3D.ZIP","05.Chamartín_3D.ZIP","06.Tetuán_3D.ZIP","07.Chamberí_3D.ZIP","08.Fuencarral-ElPardo_3D.ZIP","09.Moncloa - Aravaca_3D.ZIP","10.Latina_3D.ZIP","11.Carabanchel_3D.ZIP","12.Usera_3D.ZIP","13.Puente de Vallecas_3D.ZIP","14.Moratalaz_3D.ZIP","15.Ciudad Lineal_3D.ZIP","16.Hortaleza_3D.ZIP","17.Villaverde_3D.ZIP","18.Villa de Vallecas_3D.ZIP","19.Vicálvaro_3D.ZIP","20.SanBlas-Canillejas_3D.ZIP","21.Barajas_3D.ZIP"]
HEADERS = {
    "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
    "Referer": "https://geoportal.madrid.es/IDEAM_WBGEOPORTAL/dataset.iam?id=ece2d15a-d16f-46e8-aaec-9576771b9997",
    "Origin": "https://geoportal.madrid.es",
    "Accept": "*/*",
}

def probe(name):
    url = BASE + urllib.parse.quote(name, safe="._-")
    result = {"file": name, "url": url}
    request = urllib.request.Request(url, headers=HEADERS, method="HEAD")
    try:
        with urllib.request.urlopen(request, timeout=45) as response:
            result["head"] = {
                "status": response.status,
                "contentType": response.headers.get("Content-Type"),
                "contentLength": response.headers.get("Content-Length"),
                "lastModified": response.headers.get("Last-Modified"),
                "etag": response.headers.get("ETag"),
            }
            return result
    except urllib.error.HTTPError as error:
        result["head"] = {"status": error.code, "contentType": error.headers.get("Content-Type"),
                          "contentLength": error.headers.get("Content-Length")}
    except Exception as error:
        result["head"] = {"error": str(error)}

    range_headers = dict(HEADERS)
    range_headers["Range"] = "bytes=0-0"
    try:
        request = urllib.request.Request(url, headers=range_headers, method="GET")
        with urllib.request.urlopen(request, timeout=45) as response:
            first = response.read(1)
            result["range"] = {
                "status": response.status,
                "contentType": response.headers.get("Content-Type"),
                "contentLength": response.headers.get("Content-Length"),
                "contentRange": response.headers.get("Content-Range"),
                "firstByteRead": len(first),
            }
    except urllib.error.HTTPError as error:
        result["range"] = {"status": error.code, "contentType": error.headers.get("Content-Type"),
                           "contentLength": error.headers.get("Content-Length"),
                           "bodyPreview": error.read(160).decode("utf-8","replace")}
    except Exception as error:
        result["range"] = {"error": str(error)}
    return result

with concurrent.futures.ThreadPoolExecutor(max_workers=4) as executor:
    results = list(executor.map(probe, FILES))
known_mb = [18.49,5.61,2.97,5.99,8.01,7.87,5.25,17.78,20.74,7.94,13.75,6.30,9.43,2.10,30.01,21.72,5.66,7.99,6.36,11.11,7.30]
print(json.dumps({
    "fileCount": len(results),
    "publishedSizeTotalMB": round(sum(known_mb),2),
    "results": results,
}, ensure_ascii=False, indent=2))
