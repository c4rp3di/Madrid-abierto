#!/usr/bin/env python3
"""Convierte el modelo 3D de Madrid (Shapefile, ETRS89 UTM 30N) a JSON por bloque de 400 m.

  python3 convert_madrid3d.py --planta 01_EDIFICIOS_P.shp --multipatch EDIFICIOS_3D.shp --salida madrid3d

--planta: capa 2D de polígonos.  --multipatch: capa 3D.  Se unen por el campo ID_3D.
Sin dependencias: solo Python 3.
"""
import argparse, json, math, os, struct, sys

LAT0, LON0 = 40.41695, -3.70345          # Puerta del Sol, igual que el juego
KX = 111320 * math.cos(math.radians(LAT0)); KZ = 110574

def utm30_to_ll(e, n):
    a, f, k0 = 6378137.0, 1 / 298.257222101, 0.9996
    e2 = f * (2 - f); ep2 = e2 / (1 - e2)
    mu = n / k0 / (a * (1 - e2/4 - 3*e2**2/64 - 5*e2**3/256))
    e1 = (1 - math.sqrt(1 - e2)) / (1 + math.sqrt(1 - e2))
    p = (mu + (3*e1/2 - 27*e1**3/32)*math.sin(2*mu) + (21*e1**2/16 - 55*e1**4/32)*math.sin(4*mu)
         + (151*e1**3/96)*math.sin(6*mu))
    s, c, t = math.sin(p), math.cos(p), math.tan(p)
    C, T = ep2*c*c, t*t
    N = a / math.sqrt(1 - e2*s*s); R = a*(1 - e2) / (1 - e2*s*s)**1.5
    D = (e - 500000) / (N*k0)
    lat = p - (N*t/R)*(D*D/2 - (5 + 3*T + 10*C - 4*C*C - 9*ep2)*D**4/24
                       + (61 + 90*T + 298*C + 45*T*T - 252*ep2 - 3*C*C)*D**6/720)
    lon = (D - (1 + 2*T + C)*D**3/6 + (5 - 2*C + 28*T - 3*C*C + 8*ep2 + 24*T*T)*D**5/120) / c
    return math.degrees(lat), -3.0 + math.degrees(lon)

def game_xz(e, n):
    lat, lon = utm30_to_ll(e, n)
    return (lon - LON0)*KX, -(lat - LAT0)*KZ

def read_dbf(path):
    with open(path, 'rb') as fh:
        head = fh.read(32); count, hlen, rlen = struct.unpack('<IHH', head[4:12])
        fields = []
        while True:
            d = fh.read(32)
            if d[:1] == b'\r' or len(d) < 32: break
            fields.append((d[:11].split(b'\0')[0].decode('latin-1').upper(), d[16]))
        fh.seek(hlen)
        for _ in range(count):
            rec = fh.read(rlen); off, row = 1, {}
            for name, size in fields:
                row[name] = rec[off:off+size].decode('latin-1').strip(); off += size
            yield row

def read_shp(path):
    with open(path, 'rb') as fh:
        fh.seek(100)
        while True:
            h = fh.read(8)
            if len(h) < 8: return
            yield fh.read(struct.unpack('>I', h[4:])[0]*2)

def parts_of(rec):
    """(tipo, [(tipo_parte, puntos)]) para polígonos (5, 15, 25) y multipatch (31)."""
    st = struct.unpack_from('<i', rec, 0)[0]
    if st not in (5, 15, 25, 31): return st, []
    np_, npt = struct.unpack_from('<ii', rec, 36); o = 44
    starts = list(struct.unpack_from('<%di' % np_, rec, o)) + [npt]; o += 4*np_
    types = [None]*np_
    if st == 31:
        types = struct.unpack_from('<%di' % np_, rec, o); o += 4*np_
    xy = struct.unpack_from('<%dd' % (2*npt), rec, o); o += 16*npt
    z = [0.0]*npt
    if st in (15, 31):
        z = struct.unpack_from('<%dd' % npt, rec, o + 16)
    pts = [(xy[2*i], xy[2*i+1], z[i]) for i in range(npt)]
    return st, [(types[k], pts[starts[k]:starts[k+1]]) for k in range(np_)]

def cross(a, b, c):
    u = [b[i]-a[i] for i in range(3)]; v = [c[i]-a[i] for i in range(3)]
    return (u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0])

def ears(p):
    """Triangula un anillo 3D plano proyectando sobre su plano dominante."""
    if len(p) > 1 and p[0] == p[-1]: p = p[:-1]
    if len(p) < 3: return []
    n = [0, 0, 0]
    for i, a in enumerate(p):
        b = p[(i+1) % len(p)]
        n[0] += (a[1]-b[1])*(a[2]+b[2]); n[1] += (a[2]-b[2])*(a[0]+b[0]); n[2] += (a[0]-b[0])*(a[1]+b[1])
    drop = max(range(3), key=lambda i: abs(n[i]))
    i1, i2 = (drop+1) % 3, (drop+2) % 3
    s = 1 if n[drop] >= 0 else -1
    q = [(v[i1], v[i2]) for v in p]
    cr = lambda a, b, c: ((b[0]-a[0])*(c[1]-a[1]) - (b[1]-a[1])*(c[0]-a[0]))*s
    idx, out = list(range(len(p))), []
    while len(idx) > 3:
        for k in range(len(idx)):
            A, B, C = idx[k-1], idx[k], idx[(k+1) % len(idx)]
            if cr(q[A], q[B], q[C]) <= 1e-9: continue
            if any(cr(q[A], q[B], q[j]) >= 0 and cr(q[B], q[C], q[j]) >= 0 and cr(q[C], q[A], q[j]) >= 0
                   for j in idx if j not in (A, B, C)): continue
            out.append((p[A], p[B], p[C])); del idx[k]; break
        else: break
    if len(idx) == 3: out.append(tuple(p[i] for i in idx))
    return out

def triangles(parts):
    for t, p in parts:
        if t == 0:
            for i in range(len(p)-2): yield (p[i], p[i+1], p[i+2])
        elif t == 1:
            for i in range(1, len(p)-1): yield (p[0], p[i], p[i+1])
        elif t in (2, 4, 5):
            yield from ears(list(p))          # los huecos (3) se ignoran

def clip_above(tri, z):
    out = []
    for i in range(3):
        a, b = tri[i], tri[(i+1) % 3]
        if a[2] >= z: out.append(a)
        if (a[2] >= z) != (b[2] >= z):
            k = (z-a[2])/(b[2]-a[2]); out.append(tuple(a[j]+(b[j]-a[j])*k for j in range(3)))
    return [(out[0], out[i], out[i+1]) for i in range(1, len(out)-1)]

def describe(tris):
    zs = [v[2] for t in tris for v in t]
    zmin, zmax = min(zs), max(zs)
    roofs = []
    for t in tris:
        n = cross(*t); L = math.hypot(*n)
        if L > 1e-6 and abs(n[2])/L > 0.3 and sum(v[2] for v in t)/3 > zmin + 2:
            roofs.append(t)
    eave = min((v[2] for t in roofs for v in t), default=zmax)
    if eave - zmin < 3: eave = min(zmax, zmin + 3)
    above = []
    if zmax - eave > 0.2:
        for t in tris:
            if max(v[2] for v in t) > eave + 0.05: above += clip_above(t, eave)
    return zmin, zmax, eave, above

def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--planta', required=True); ap.add_argument('--multipatch', required=True)
    ap.add_argument('--salida', default='madrid3d'); ap.add_argument('--id', default='ID_3D')
    ap.add_argument('--radio', type=float, default=2000, help='metros alrededor de Sol (0 = todo)')
    a = ap.parse_args(); key = a.id.upper()

    def table(shp):
        rows = read_dbf(os.path.splitext(shp)[0] + '.dbf')
        for row, rec in zip(rows, read_shp(shp)):
            if key not in row: sys.exit('No existe el campo %s en %s. Campos: %s' % (key, shp, ', '.join(row)))
            yield row[key], parts_of(rec)

    plan = {}
    for i, (_, parts) in table(a.planta):
        for _, ring in parts:
            area = sum(p[0]*q[1] - q[0]*p[1] for p, q in zip(ring, ring[1:]))
            if area >= 0: continue             # en shapefile el anillo exterior es horario
            xz = [game_xz(p[0], p[1]) for p in ring[:-1]]
            cx = sum(p[0] for p in xz)/len(xz); cz = sum(p[1] for p in xz)/len(xz)
            if a.radio and math.hypot(cx, cz) > a.radio: continue
            plan.setdefault(i, []).append((xz, cx, cz))

    geo = {}
    for i, (st, parts) in table(a.multipatch):
        if i in plan:
            if st != 31: sys.exit('La capa --multipatch no es multipatch (tipo %d)' % st)
            geo.setdefault(i, []).extend(triangles(parts))

    blocks = {}
    for i, rings in plan.items():
        if not geo.get(i): continue
        zmin, zmax, eave, above = describe(geo[i])
        for k, (xz, cx, cz) in enumerate(rings):
            roof = []
            if k == 0:
                for t in above:
                    for v in t:
                        x, z = game_xz(v[0], v[1]); roof += [round(x, 2), round(v[2]-eave, 2), round(z, 2)]
            blocks.setdefault('%d_%d' % (math.floor(cx/400), math.floor(cz/400)), []).append({
                'id': i, 'footprint': [[round(x, 2), round(z, 2)] for x, z in xz],
                'height': round(zmax-zmin, 2), 'roofHeight': round(zmax-eave, 2),
                'roofType': 'inclinada' if zmax-eave > 0.2 else 'plana', 'roof': roof})

    os.makedirs(a.salida, exist_ok=True)
    for k, v in blocks.items():
        with open(os.path.join(a.salida, k + '.json'), 'w') as fh: json.dump(v, fh, separators=(',', ':'))
    print('%d edificios en %d bloques (%d de planta sin geometría 3D)' %
          (sum(map(len, blocks.values())), len(blocks), sum(1 for i in plan if not geo.get(i))))
    if not blocks: sys.exit('No se ha generado nada: revisa el campo de unión y el sistema de coordenadas.')

if __name__ == '__main__': main()
