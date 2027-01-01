#!/usr/bin/env python3
import json
import os
import pathlib
import subprocess
import tempfile
import struct
import urllib.parse
import urllib.request
import zipfile

BASE="https://services-eu1.arcgis.com/UrtTdLP2PYSxwtI6/arcgis/rest/services/DISTRITOS_PARA_DESCARGA/FeatureServer/0/query"
params=urllib.parse.urlencode({"where":"NOMBRE='Moratalaz'","outFields":"NOMBRE,URL_DIS","returnGeometry":"false","f":"json"})
req=urllib.request.Request(BASE+"?"+params,headers={"User-Agent":"Madrid-Abierto-Inspector/1.0"})
with urllib.request.urlopen(req,timeout=60) as response:
    payload=json.loads(response.read())
features=payload.get("features",[])
if len(features)!=1: raise RuntimeError(f"Expected one Moratalaz feature, got {len(features)}")
attributes=features[0]["attributes"]
url=attributes["URL_DIS"].replace("geoportal.madrid.es","servpub.madrid.es")
request=urllib.request.Request(url,headers={"User-Agent":"Mozilla/5.0","Accept":"application/zip"})
with tempfile.TemporaryDirectory(prefix="madrid-multipatch-") as temp:
    archive_path=pathlib.Path(temp)/"Moratalaz.zip"
    with urllib.request.urlopen(request,timeout=120) as response, archive_path.open("wb") as target:
        status=response.status
        content_type=response.headers.get("Content-Type")
        while True:
            chunk=response.read(1024*1024)
            if not chunk: break
            target.write(chunk)
    with zipfile.ZipFile(archive_path) as archive:
        bad=archive.testzip()
        entries=archive.infolist()
        archive.extractall(pathlib.Path(temp)/"extract")
    if bad: raise RuntimeError(f"Corrupt ZIP member: {bad}")
    shp=list((pathlib.Path(temp)/"extract").rglob("*.shp"))
    if not shp: raise RuntimeError("No SHP found in district package")
    shp_reports=[]
    for path in shp:
        with path.open("rb") as source:
            source.seek(32)
            shape_type=struct.unpack("<i",source.read(4))[0]
        info=subprocess.run(["ogrinfo","-ro","-so","-al",str(path)],capture_output=True,text=True,check=True)
        ogr2geo=subprocess.run(["ogr2ogr","-f","GeoJSON","/vsistdout/",str(path),"-limit","3"],capture_output=True,text=True,check=True)
        try:
            geo=json.loads(ogr2geo.stdout)
            def inspect_coords(value, stats):
                if isinstance(value,list) and value and isinstance(value[0],(int,float)):
                    stats["tupleLengths"].add(len(value))
                    if len(value)>=3:
                        stats["zMin"]=value[2] if stats["zMin"] is None else min(stats["zMin"],value[2])
                        stats["zMax"]=value[2] if stats["zMax"] is None else max(stats["zMax"],value[2])
                    return
                if isinstance(value,list):
                    for child in value: inspect_coords(child,stats)
            sample=[]
            for feature in geo.get("features",[]):
                stats={"tupleLengths":set(),"zMin":None,"zMax":None}
                inspect_coords(feature.get("geometry",{}).get("coordinates"),stats)
                sample.append({"type":feature.get("geometry",{}).get("type"),"coordinateTupleLengths":sorted(stats["tupleLengths"]),"zMin":stats["zMin"],"zMax":stats["zMax"],"properties":feature.get("properties")})
        except Exception as exc:
            sample={"parseError":str(exc),"preview":ogr2geo.stdout[:1000]}
        shp_reports.append({"path":str(path.relative_to(pathlib.Path(temp)/"extract")),"bytes":path.stat().st_size,"shapefileShapeType":shape_type,"ogrinfo":info.stdout[:12000],"ogr2geojsonExit":ogr2geo.returncode,"sampleFeatures":sample})
    print(json.dumps({
        "district":attributes["NOMBRE"],"sourceUrl":url,"http":status,"contentType":content_type,
        "downloadBytes":archive_path.stat().st_size,"zipEntries":len(entries),"zipIntegrity":"PASS",
        "entries":[{"name":x.filename,"bytes":x.file_size} for x in entries],
        "shapefiles":shp_reports
    },ensure_ascii=False,indent=2))
