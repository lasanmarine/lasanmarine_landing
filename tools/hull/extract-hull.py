"""
Cut a hull's lines out of a Rhino model, for the site's hull animations.

Reads /data/kh2.3dm (the hull Breps on layer index 10, with their render
meshes), slices the mesh into stations and waterlines, samples the Brep edges
and a point cloud on the shell, smooths each line a little, normalises to
L = 1 (x -0.5 stern .. 0.5 bow, y half-breadth, z from the baseline), and
writes /out/hull-kh2.json -> wp-content/themes/starter-flexible/assets/data/.

Needs rhino3dm and numpy. With no pip on the host, in a container:

  docker run --rm -v $PWD/pydeps:/deps python:3.12-slim pip install --target /deps rhino3dm numpy
  docker run --rm -v $PWD/pydeps:/deps:ro -v <dir with kh2.3dm>:/data:ro -v <out>:/out \
    -v $PWD/tools/hull/extract-hull.py:/code/s.py:ro python:3.12-slim \
    sh -c "PYTHONPATH=/deps python /code/s.py"
"""
import rhino3dm as r, json, math, random
random.seed(7)
m = r.File3dm.Read('/data/kh2.3dm')
tris = []   # (p0,p1,p2) in mm
edges = []
for o in m.Objects:
    if o.Attributes.LayerIndex != 10: continue
    b = o.Geometry
    for f in b.Faces:
        me = f.GetMesh(r.MeshType.Any)
        V = [(me.Vertices[i].X, me.Vertices[i].Y, me.Vertices[i].Z) for i in range(len(me.Vertices))]
        for k in range(len(me.Faces)):
            q = me.Faces[k]
            a, bb, c, d = q[0], q[1], q[2], q[3]
            tris.append((V[a], V[bb], V[c]))
            if c != d: tris.append((V[a], V[c], V[d]))
    for e in b.Edges:
        crv = e.ToNurbsCurve() if hasattr(e, 'ToNurbsCurve') else e
        dom = crv.Domain
        pts = [crv.PointAt(dom.T0 + (dom.T1 - dom.T0) * i / 60) for i in range(61)]
        edges.append([(p.X, p.Y, p.Z) for p in pts])

xs = [p[0] for t in tris for p in t]; zs = [p[2] for t in tris for p in t]
X0, X1, Z0 = min(xs), max(xs), min(zs)
L = X1 - X0
def norm(p): return [round((p[0] - X0) / L - 0.5, 4), round(p[1] / L, 4), round((p[2] - Z0) / L, 4)]

def slice_tris(axis, c):
    segs = []
    for t in tris:
        d = [p[axis] - c for p in t]
        pts = []
        for i in range(3):
            j = (i + 1) % 3
            if (d[i] > 0) != (d[j] > 0):
                k = d[i] / (d[i] - d[j])
                pts.append(tuple(t[i][n] + (t[j][n] - t[i][n]) * k for n in range(3)))
        if len(pts) == 2: segs.append(pts)
    return segs

def chain(segs, tol=1.0):
    # join segments into polylines by matching endpoints
    def key(p): return (round(p[0] / tol), round(p[1] / tol), round(p[2] / tol))
    from collections import defaultdict
    ends = defaultdict(list)
    for i, (a, b) in enumerate(segs):
        ends[key(a)].append((i, 0)); ends[key(b)].append((i, 1))
    used = [False] * len(segs); lines = []
    for s in range(len(segs)):
        if used[s]: continue
        used[s] = True
        line = [segs[s][0], segs[s][1]]
        for direction in (1, 0):
            while True:
                tip = line[-1] if direction else line[0]
                nxt = None
                for (i, e) in ends[key(tip)]:
                    if not used[i]: nxt = (i, e); break
                if not nxt: break
                i, e = nxt; used[i] = True
                other = segs[i][1 - e]
                if direction: line.append(other)
                else: line.insert(0, other)
        lines.append(line)
    return lines

def smooth(line, n=2):
    # Chaikin-light: average neighbours, keep ends ("sửa đường xíu")
    pts = [list(p) for p in line]
    for _ in range(n):
        pts = [pts[0]] + [[(pts[i-1][k] + 2 * pts[i][k] + pts[i+1][k]) / 4 for k in range(3)] for i in range(1, len(pts) - 1)] + [pts[-1]]
    return pts

def resample(line, step):
    out = [line[0]]; acc = 0
    for i in range(1, len(line)):
        d = math.dist(line[i-1], line[i]); acc += d
        if acc >= step: out.append(line[i]); acc = 0
    if out[-1] is not line[-1]: out.append(line[-1])
    return out

stations = []
for k in range(1, 20):
    c = X0 + L * k / 20
    lines = chain(slice_tris(0, c), tol=2.0)
    # starboard pieces, each run from the centreline/keel end toward the sheer
    pieces = []
    for ln in lines:
        side = [p for p in ln if p[1] >= -1]
        if len(side) < 2: continue
        if (side[0][1] + side[0][2]) > (side[-1][1] + side[-1][2]): side = side[::-1]
        pieces.append(side)
    if not pieces: continue
    pieces.sort(key=lambda pc: min(p[2] for p in pc))
    side = [p for pc in pieces for p in pc]
    # keep the climb from keel to sheer: drop points that fall back down
    mono = [side[0]]
    for p in side[1:]:
        if p[2] >= mono[-1][2] - L * 0.002: mono.append(p)
    side = mono
    if len(side) < 3: continue
    side = resample(smooth(side, 2), L * 0.004)
    stations.append({'u': round(k / 20, 3), 'pts': [norm(p) for p in side]})

zmax = max(zs)
wls = []
for f in [0.08, 0.16, 0.25, 0.34, 0.44, 0.55, 0.66, 0.78]:
    c = Z0 + (zmax - Z0) * f
    lines = chain(slice_tris(2, c))
    best = []
    for ln in lines:
        side = [p for p in ln if p[1] >= -1]
        if len(side) > len(best): best = side
    if len(best) < 4: continue
    best = sorted(best, key=lambda p: p[0])
    best = resample(smooth(best, 3), L * 0.006)
    wls.append({'f': f, 'pts': [norm(p) for p in best]})

E = []
for e in edges:
    if max(p[1] for p in e) < -1: continue   # starboard half only, mirrored in JS
    E.append([norm(p) for p in smooth(e, 1)])

# point cloud on the shell, area-weighted, y >= 0 (mirrored in JS)
areas = []
for t in tris:
    a = [t[1][i] - t[0][i] for i in range(3)]; b = [t[2][i] - t[0][i] for i in range(3)]
    cx = a[1]*b[2]-a[2]*b[1]; cy = a[2]*b[0]-a[0]*b[2]; cz = a[0]*b[1]-a[1]*b[0]
    areas.append(0.5 * math.sqrt(cx*cx + cy*cy + cz*cz) if min(p[1] for p in t) >= -1 else 0)
tot = sum(areas); cloud = []
import bisect, itertools
cum = list(itertools.accumulate(areas))
for _ in range(3200):
    t = tris[bisect.bisect(cum, random.random() * tot)]
    u, v = random.random(), random.random()
    if u + v > 1: u, v = 1 - u, 1 - v
    p = [t[0][i] + u * (t[1][i] - t[0][i]) + v * (t[2][i] - t[0][i]) for i in range(3)]
    cloud.append(norm(p))

meta = {'name': 'KH2', 'L_m': round(L / 1000, 2), 'B_m': round((max(p[1] for t in tris for p in t) * 2) / 1000, 2), 'D_m': round((zmax - Z0) / 1000, 2)}
json.dump({'meta': meta, 'stations': stations, 'waterlines': wls, 'edges': E, 'cloud': cloud}, open('/out/hull-kh2.json', 'w'), separators=(',', ':'))
print(meta, 'stations', len(stations), 'wls', len(wls), 'edges', len(E), 'cloud', len(cloud), 'tris', len(tris))
