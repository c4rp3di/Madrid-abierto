#!/usr/bin/env python3
import io
import json
import re
import urllib.request
import zipfile

URL = "https://servpub.madrid.es/fsdescargas/IDEAM_WBGEOPORTAL/CARTOGRAFIA/CARTOGRAFIA_ACTUALIZADA/3D_EDIFICACIONES_CONSTRUCCIONES/I3S_SLPK/MODELADO_3D_MADRID.zip"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
    "Referer": "https://geoportal.madrid.es/IDEAM_WBGEOPORTAL/dataset.iam?id=ece2d15a-d16f-46e8-aaec-9576771b9997",
    "Accept": "*/*",
}

def head():
    req = urllib.request.Request(URL, headers=HEADERS, method="HEAD")
    with urllib.request.urlopen(req, timeout=60) as response:
        return int(response.headers["Content-Length"]), response.status, response.headers.get("Accept-Ranges")

class RemoteRangeFile(io.RawIOBase):
    def __init__(self, url, size):
        self.url, self.size, self.pos = url, size, 0
        self.cache = {}
    def readable(self): return True
    def seekable(self): return True
    def tell(self): return self.pos
    def seek(self, offset, whence=io.SEEK_SET):
        if whence == io.SEEK_SET: self.pos = offset
        elif whence == io.SEEK_CUR: self.pos += offset
        elif whence == io.SEEK_END: self.pos = self.size + offset
        else: raise ValueError("invalid whence")
        if self.pos < 0: raise ValueError("negative seek")
        return self.pos
    def read(self, n=-1):
        if self.pos >= self.size: return b""
        if n is None or n < 0: n = self.size - self.pos
        n = min(n, self.size - self.pos)
        if n > 32 * 1024 * 1024:
            raise RuntimeError(f"refusing oversized range read: {n} bytes")
        start, end = self.pos, self.pos + n - 1
        key = (start, end)
        if key not in self.cache:
            headers = dict(HEADERS)
            headers["Range"] = f"bytes={start}-{end}"
            req = urllib.request.Request(self.url, headers=headers)
            with urllib.request.urlopen(req, timeout=90) as response:
                if response.status != 206:
                    raise RuntimeError(f"range request expected 206, got {response.status}")
                content_range = response.headers.get("Content-Range", "")
                if not content_range.startswith(f"bytes {start}-{end}/"):
                    raise RuntimeError(f"unexpected Content-Range: {content_range}")
                self.cache[key] = response.read()
        data = self.cache[key]
        if len(data) != n: raise RuntimeError(f"short range: {len(data)} != {n}")
        self.pos += len(data)
        return data

size, status, accept_ranges = head()
remote = RemoteRangeFile(URL, size)
with zipfile.ZipFile(remote) as archive:
    infos = archive.infolist()
    entries = [{
        "name": item.filename,
        "compressedBytes": item.compress_size,
        "uncompressedBytes": item.file_size,
        "compression": item.compress_type,
        "isDir": item.is_dir(),
    } for item in infos]
    json_docs = []
    for item in infos:
        if item.filename.lower().endswith(".json") and item.file_size <= 1024 * 1024:
            try:
                payload = archive.read(item)
                parsed = json.loads(payload.decode("utf-8-sig"))
                json_docs.append({
                    "name": item.filename,
                    "bytes": len(payload),
                    "topLevelKeys": list(parsed.keys())[:60] if isinstance(parsed, dict) else None,
                    "preview": parsed if len(payload) <= 12000 else str(parsed)[:12000],
                })
            except Exception as exc:
                json_docs.append({"name": item.filename, "error": str(exc)})
    print(json.dumps({
        "url": URL,
        "httpHead": status,
        "archiveBytes": size,
        "acceptRanges": accept_ranges,
        "entriesCount": len(infos),
        "totalUncompressedBytes": sum(x.file_size for x in infos),
        "entries": entries[:250],
        "jsonDocuments": json_docs[:60],
        "rangeRequests": len(remote.cache),
        "rangeBytesFetched": sum(len(x) for x in remote.cache.values()),
    }, ensure_ascii=False, indent=2))
