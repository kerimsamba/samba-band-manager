"""Hard things: drums, beaters, hats and feathers. Drums sit with their skin facing +y, beaters point along +y."""
import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

from cast import *
from people import *
from sdf import *

PLUME_A, PLUME_B, SHOE = 8, 9, 7
CHROME = dict(color=(0.86, 0.87, 0.89), rough=0.22, metal=1.0)
WOOD = dict(color=(0.62, 0.4, 0.2), rough=0.5)
SKINHEAD = dict(color=(0.9, 0.89, 0.85), rough=0.42)


def lathe(profile, n=32, squash=(1, 1), sharp=35, **look):
    """Spin a list of (radius, height) round the y axis. Corners sharper than `sharp` degrees stay crisp."""
    pts = [np.array(q, float) for q in profile]
    rows = []  # position, normal
    seg = [pts[i + 1] - pts[i] for i in range(len(pts) - 1)]
    nor = [np.array([s[1], -s[0]]) / max(np.hypot(*s), 1e-9) for s in seg]
    for i, q in enumerate(pts):
        before, after = nor[max(i - 1, 0)], nor[min(i, len(nor) - 1)]
        if 0 < i < len(pts) - 1 and before @ after < np.cos(np.radians(sharp)):
            rows += [(q, before, False), (q, after, True)]
        else:
            m = before + after
            rows.append((q, m / max(np.hypot(*m), 1e-9), i > 0 or True))
    V, N, T = [], [], []
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    c, s = np.cos(a), np.sin(a)
    for q, m, _ in rows:
        V.append(np.stack([q[0] * c * squash[0], np.full(n, q[1]), q[0] * s * squash[1]], 1))
        k = np.stack([m[0] * c / squash[0], np.full(n, m[1]), m[0] * s / squash[1]], 1)
        N.append(k / np.maximum(np.linalg.norm(k, axis=1, keepdims=True), 1e-9))
    for r in range(len(rows) - 1):
        if np.allclose(rows[r][0], rows[r + 1][0]):
            continue
        for i in range(n):
            j = (i + 1) % n
            p, q2, u, w = r * n + i, r * n + j, (r + 1) * n + i, (r + 1) * n + j
            T += [(p, u, q2), (q2, u, w)]
    V, N, T = np.concatenate(V), np.concatenate(N), np.array(T)
    area = np.linalg.norm(np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]), axis=1)
    T = T[area > 1e-10]
    fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    flip = (fn * N[T].sum(axis=1)).sum(axis=1) < 0
    T[flip] = T[flip][:, ::-1]
    return Part(V, T, N, **look)


def tube(points, r, n=8, caps=True, **look):
    pts = [np.array(p, float) for p in points]
    rs = r if isinstance(r, (list, tuple)) else [r] * len(pts)
    V, N, T = [], [], []
    up = None
    for i, p in enumerate(pts):
        d = pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]
        d /= np.linalg.norm(d)
        if up is None:
            up = np.array([1.0, 0, 0]) if abs(d[0]) < 0.8 else np.array([0, 0, 1.0])
        up = up - d * (up @ d)
        up /= np.linalg.norm(up)
        side = np.cross(d, up)
        for k in range(n):
            a = 2 * np.pi * k / n
            o = up * np.cos(a) + side * np.sin(a)
            V.append(p + o * rs[i])
            N.append(o)
    for i in range(len(pts) - 1):
        for k in range(n):
            a, b = i * n + k, i * n + (k + 1) % n
            T += [(a, b, a + n), (b, b + n, a + n)]
    if caps:
        for i, s in ((0, -1), (len(pts) - 1, 1)):
            d = pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]
            d = s * d / np.linalg.norm(d)
            o = len(V)
            V.append(pts[i] + d * rs[i] * 0.3)
            N.append(d)
            for k in range(n):
                t = (o, i * n + k, i * n + (k + 1) % n)
                T.append(t if s > 0 else t[::-1])
    V, N, T = np.array(V), np.array(N), np.array(T)
    fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    flip = (fn * N[T].sum(axis=1)).sum(axis=1) < 0
    T[flip] = T[flip][:, ::-1]
    return Part(V, T, N, **look)


def block(at, size, bevel=0.004, turn=None, segments=1, **look):
    """A box with its edges taken off, which is what makes it catch the light."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    bevel = min(bevel, min(size) * 0.45)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=segments, affect="EDGES", profile=0.5)
    m = Matrix.Translation(Vector(at)) @ (turn.to_4x4() if turn else Matrix())
    return solid(bm, m, 50, **look)


def solid(bm, matrix=None, sharp=35, **look):
    me = bpy.data.meshes.new("s")
    bmesh.ops.triangulate(bm, faces=bm.faces)
    if matrix is not None:
        bm.transform(matrix)
    bm.to_mesh(me)
    bm.free()
    me.shade_smooth()
    me.set_sharp_from_angle(angle=np.radians(sharp))
    # Faces lead and bevels follow, so flat panels look flat.
    co = np.array([q.co for q in me.vertices], F)
    area = {}
    fn = [np.array(f.normal) for f in me.polygons]
    L = []
    cos = np.cos(np.radians(sharp))
    around = {}
    for i, f in enumerate(me.polygons):
        for k in f.vertices:
            around.setdefault(k, []).append(i)
    key, V, N, T = {}, [], [], []
    for i, f in enumerate(me.polygons):
        # Slivers where a turned shape comes to a point: nothing to draw, and no way to face.
        if f.area < 1e-10:
            continue
        t = []
        for k in f.vertices:
            m = sum((fn[j] * me.polygons[j].area for j in around[k] if fn[j] @ fn[i] > cos), np.zeros(3))
            m = m / max(np.linalg.norm(m), 1e-12)
            q = (k, *np.round(m, 3))
            if q not in key:
                key[q] = len(V)
                V.append(co[k])
                N.append(m)
            t.append(key[q])
        T.append(t)
    bpy.data.meshes.remove(me)
    return Part(np.array(V), np.array(T), np.array(N), **look)


def move(part, matrix):
    m = np.array(matrix, float)
    r = m[:3, :3]
    part.V = (part.V @ r.T + m[:3, 3]).astype(F)
    k = part.N @ np.linalg.inv(r)
    part.N = (k / np.linalg.norm(k, axis=1, keepdims=True)).astype(F)
    if np.linalg.det(r) < 0:
        part.T = part.T[:, ::-1]
    return part


def occlude(part, reach=0.12, rays=40, floor=0.25):
    """Contact shading by casting rays, for shapes with hard edges."""
    tree = BVHTree.FromPolygons([Vector(q) for q in part.V.tolist()], part.T.tolist())
    k = np.arange(rays) + 0.5
    phi = np.arccos(1 - k / rays)
    th = np.pi * (1 + 5**0.5) * k
    dirs = np.stack([np.sin(phi) * np.cos(th), np.sin(phi) * np.sin(th), np.cos(phi)], 1)
    for i, (p, n) in enumerate(zip(part.V, part.N)):
        a = np.array([0, 1, 0]) if abs(n[1]) < 0.9 else np.array([1, 0, 0])
        t = np.cross(a, n)
        t /= np.linalg.norm(t)
        b = np.cross(n, t)
        o = Vector((p + n * 0.0015).tolist())
        dark = tot = 0.0
        for d in dirs:
            w = d[2]
            tot += w
            hit = tree.ray_cast(o, Vector((t * d[0] + b * d[1] + n * d[2]).tolist()), reach)
            if hit[0] is not None:
                dark += w * (1 - (hit[3] / reach) ** 1.5)
        part.ao[i] = max(floor, 1 - dark / tot)
    return part


def ring_of(n, r, make, start=0.0):
    out = []
    for i in range(n):
        a = start + 2 * np.pi * i / n
        out.append(move(make(i), Matrix.Rotation(-a, 4, "Y") @ Matrix.Translation((r, 0, 0))))
    return join(*out)


def drum(r, hgt, lugs, n=32, wires=False, deep=False):
    k = hgt / 2
    shell = lathe([(r * 0.985, -k + 0.012), (r, -k + 0.02), (r, -k * 0.45), (r * 1.012, -k * 0.42), (r * 1.012, -k * 0.38), (r, -k * 0.35), (r, k - 0.02), (r * 0.985, k - 0.012)] if deep else [(r, -k + 0.012), (r, k - 0.012)], n, slot=INK, rough=0.24)
    hoop = [(r * 1.012, -0.016), (r * 1.06, -0.016), (r * 1.075, -0.01), (r * 1.06, -0.004), (r * 1.06, 0.01), (r * 1.075, 0.016), (r * 1.05, 0.02), (r * 1.012, 0.018)]
    top = lathe([(a, b + k - 0.004) for a, b in hoop], n, **CHROME)
    bot = lathe([(a, -b - k + 0.004) for a, b in reversed(hoop)], n, **CHROME)
    skin = lathe([(r * 1.02, k - 0.004), (r * 1.012, k + 0.004), (r * 0.965, k + 0.007), (r * 0.6, k + 0.0055), (0.0, k + 0.005)], n, **SKINHEAD)
    rad = np.hypot(skin.V[:, 0], skin.V[:, 2]) / r
    tone(skin, step(0.9, 0.97, rad), (0.62, 0.61, 0.58))
    tone(skin, 1 - step(0.15, 0.42, rad), (0.74, 0.71, 0.66), 0.6)
    under = lathe([(0.0, -k - 0.005), (r * 0.965, -k - 0.006), (r * 1.02, -k + 0.004)], n, **SKINHEAD)

    def fitting(i):
        rod = tube([(0, -k + 0.0, 0), (0, k + 0.006, 0)], 0.0035, 6, **CHROME)
        lug = block((-0.006, 0, 0), (0.02, min(0.055, hgt * 0.35), 0.018), 0.005, **CHROME)
        nuts = [lathe([(0, y + 0.008), (0.0075, y + 0.008), (0.0075, y - 0.004), (0, y - 0.004)], 6, **CHROME) for y in (k + 0.008, -k - 0.004)]
        return join(rod, lug, *nuts)

    parts = [shell, top, bot, skin, under, ring_of(lugs, r * 1.095, fitting, 0.2)]
    if wires:
        parts += [tube([(-r * 0.98, k + 0.012, z), (r * 0.98, k + 0.012, z)], 0.0022, 5, **CHROME) for z in (-0.02, -0.007, 0.007, 0.02)]
        parts += [block((s * r * 1.03, k + 0.004, 0), (0.03, 0.02, 0.07), 0.004, **CHROME) for s in (-1, 1)]
    return occlude(join(*parts), 0.08, 28)


def tamborim():
    p = drum(0.078, 0.05, 6, 28)
    return p


def agogo():
    def bell(r, L):
        out = lathe([(0.012, 0), (0.017, 0.008), (r * 0.62, L * 0.4), (r, L), (r * 1.05, L + 0.003), (r * 0.94, L + 0.003), (r * 0.5, L * 0.4), (0.0, 0.03)], 20, (1, 0.62), color=(0.95, 0.76, 0.36), rough=0.25, metal=1.0)
        tone(out, (np.arange(len(out.V)) > len(out.V) * 0.72).astype(F), (0.12, 0.08, 0.04))
        return out

    low = move(bell(0.052, 0.165), Matrix.Translation((0.03, 0.045, 0.02)) @ Matrix.Rotation(-1.25, 4, "Z"))
    high = move(bell(0.038, 0.13), Matrix.Translation((0.03, 0.16, 0.02)) @ Matrix.Rotation(-1.25, 4, "Z"))
    bend = [(0.03, 0.05, 0.02), (0.0, 0.04, 0.018), (-0.03, 0.05, 0.01), (-0.045, 0.085, 0.005), (-0.045, 0.125, 0.005), (-0.03, 0.155, 0.01), (0.0, 0.163, 0.018), (0.03, 0.163, 0.02)]
    grip = tube([(-0.04, -0.075, 0.0), (-0.035, 0.0, 0), (-0.043, 0.085, 0.004)], 0.008, 8, color=(0.05, 0.05, 0.055), rough=0.6)
    return occlude(join(low, high, tube(bend, 0.0055, 8, **CHROME), grip), 0.06, 24)


def chocalho():
    parts = []
    for y in (-0.075, -0.025, 0.025, 0.075):
        for z in (-0.013, 0.013):
            parts.append(block((0, y, z), (0.4, 0.012, 0.003), 0.001, **CHROME))
        for i in range(8):
            x = -0.165 + i * 0.047
            for dz in (-0.0045, 0.0045):
                disc = lathe([(0, 0.0022), (0.012, 0.0032), (0.0195, -0.0004), (0.0185, -0.0018), (0, 0.0)], 10, color=(0.93, 0.9, 0.82), rough=0.2, metal=1.0)
                parts.append(move(disc, Matrix.Translation((x, y + 0.004 * ((i % 2) - 0.5), dz)) @ Matrix.Rotation(np.pi / 2 + 0.16 * ((i * 7) % 3 - 1), 4, "X")))
    for x in (-0.205, 0.205):
        parts.append(tube([(x, -0.1, 0), (x, 0.1, 0)], 0.0125, 8, slot=INK, rough=0.45))
        parts.append(block((x, 0, 0), (0.012, 0.21, 0.034), 0.002, **CHROME))
    return occlude(join(*parts), 0.05, 20)


def beaters():
    felt = lambda p: ellipsoid(p, (0, 0.29, 0), (0.052, 0.05, 0.052)) - 0.0022 * noise(p * 130)
    V, T, N = sculpt(felt, (-0.07, 0.22, -0.07), (0.07, 0.36, 0.07), 0.004, 420)
    mallet = join(tube([(0, -0.07, 0), (0, 0.02, 0), (0, 0.27, 0)], [0.012, 0.0105, 0.009], 8, **WOOD), Part(V, T, N, color=(0.9, 0.88, 0.82), rough=0.98))
    stick = tube([(0, -0.09, 0), (0, 0.2, 0), (0, 0.29, 0), (0, 0.303, 0), (0, 0.315, 0)], [0.0074, 0.0074, 0.0042, 0.0056, 0.003], 8, color=(0.86, 0.68, 0.44), rough=0.4)
    rods = [tube([(0, -0.05, 0), (0, 0.04, 0)], 0.0085, 8, color=(0.05, 0.05, 0.06), rough=0.6)]
    for i in range(5):
        a = i * 1.257
        rods.append(tube([(np.cos(a) * 0.004, 0.03, np.sin(a) * 0.004), (np.cos(a) * 0.012, 0.225, np.sin(a) * 0.007)], 0.0021, 5, color=(0.95, 0.95, 0.9), rough=0.35))
    return mallet, stick, join(*rods)


# Hats sit on the head bone and are drawn where the head stands when the body was sculpted.
def on_head(part):
    part.W = weights(part.V, None, "head")
    return part


def beanie():
    def f(p):
        y = p[:, 1] - CHIN
        a = np.arctan2(p[:, 0], p[:, 2] + 0.012)
        d = skull(p) - 0.026 - 0.0024 * np.abs(np.sin(a * 22))
        d = smax(d, -(y - 0.142 + 0.1 * (p[:, 2] + 0.02) * -1), 0.006)
        cuff = np.maximum(np.abs(y - 0.16 - 0.1 * (p[:, 2] + 0.02)) - 0.021, skull(p) - 0.0315 - 0.0024 * np.abs(np.sin(a * 22)))
        return smin(d, smax(cuff, -(skull(p) - 0.01), 0.003), 0.004)

    V, T, N = sculpt(f, h(-0.13, 0.09, -0.15), h(0.13, 0.28, 0.13), 0.0036, 1500)
    hat = Part(V, T, N, ao=shade(f, V, N, 0.02), slot=INK, rough=0.95)
    pom = lambda p: ball(p, h(0, 0.277, -0.018), 0.034) - 0.005 * noise(p * 120) - 0.003 * noise(p * 260)
    V, T, N = sculpt(pom, h(-0.06, 0.22, -0.08), h(0.06, 0.34, 0.05), 0.0036, 420)
    return on_head(join(hat, Part(V, T, N, ao=shade(pom, V, N, 0.012), color=(0.93, 0.91, 0.87), rough=1.0)))


def boater():
    y = CHIN + 0.172
    sq = (0.93, 1.12)
    straw = dict(color=(0.93, 0.83, 0.6), rough=0.75)
    brim = lathe([(0.09, y), (0.165, y - 0.001), (0.17, y + 0.003), (0.165, y + 0.007), (0.095, y + 0.007), (0.0955, y + 0.012)], 36, sq, **straw)
    band = lathe([(0.0962, y + 0.007), (0.0975, y + 0.009), (0.0975, y + 0.042), (0.0955, y + 0.044)], 36, sq, slot=INK, rough=0.6)
    top = lathe([(0.095, y + 0.04), (0.0945, y + 0.074), (0.09, y + 0.079), (0.05, y + 0.081), (0, y + 0.081)], 36, sq, **straw)
    r = np.hypot(brim.V[:, 0] / sq[0], brim.V[:, 2] / sq[1])
    brim.C *= (0.93 + 0.07 * np.sin(r * 900))[:, None]
    return on_head(move(occlude(join(brim, band, top), 0.05, 24), Matrix.Translation((0, 0, -0.012))))


def bucket():
    y = CHIN + 0.15
    sq = (0.94, 1.12)
    p = lathe([(0.093, y + 0.0), (0.15, y - 0.035), (0.153, y - 0.032), (0.1, y + 0.012), (0.098, y + 0.02), (0.09, y + 0.085), (0.084, y + 0.092), (0, y + 0.096)], 32, sq, slot=INK, rough=0.9)
    return on_head(move(occlude(p, 0.05, 24), Matrix.Translation((0, 0, -0.012))))


def feather(length, width, curl, slot, seg=11, tip=(0.55, 0.5, 0.6), z=0.0):
    """A plume standing along +y that curls over backwards."""
    V, N, C, T, flop = [], [], [], [], []
    for i in range(seg + 1):
        t = i / seg
        w = width * (np.sin(np.pi * min(1, t**0.72 * 0.94 + 0.05)) ** 0.75) * (1 - 0.16 * (i % 2))
        y = length * (t - 0.1 * curl * t**3)
        back = -length * curl * 0.42 * t**2.2 + z
        for x, lift in ((-1, -0.22), (-0.5, 0.02), (0, 0.13), (0.5, 0.02), (1, -0.22)):
            V.append((x * w, y - abs(x) * w * 0.5, back + lift * w))
            n = np.array([x * 0.5, 0.25 * curl * t, 1.0])
            N.append(n / np.linalg.norm(n))
            shade_ = 0.62 + 0.38 * t
            c = np.array([1, 1, 1.0]) * shade_
            if x == 0:
                c = c * 0.45 + 0.6
            c = c * (1 - 0.45 * max(0, (t - 0.72) / 0.28)) + np.array(tip) * 0.45 * max(0, (t - 0.72) / 0.28) * 2
            C.append(c)
            flop.append(t * t)
    m = 5
    for i in range(seg):
        for k in range(m - 1):
            a, b, c, d = i * m + k, i * m + k + 1, (i + 1) * m + k, (i + 1) * m + k + 1
            T += [(a, b, c), (b, d, c)]
    V, N, T = np.array(V), np.array(N), np.array(T)
    n = len(V)
    both = Part(np.concatenate([V, V]), np.concatenate([T, T[:, ::-1] + n]), np.concatenate([N, -N]), slot=slot, rough=0.8, flop=np.array(flop + flop))
    both.C = np.array(C + C, F)
    both.ao = np.clip(0.42 + 0.75 * both.flop**0.5, 0, 1)
    return both


def fan(count, spread, length, width, curl, base, slots, seg, tilt=0.0, lift=0.045):
    out = []
    for i in range(count):
        a = (i / (count - 1) - 0.5) * 2 * spread if count > 1 else 0
        L = length * (1 - 0.2 * (abs(a) / max(spread, 1e-6)) ** 2)
        p = feather(L, width, curl * (0.9 + 0.2 * ((i * 5) % 3) / 2), slots[i % len(slots)], seg)
        p.V = p.V + v(0, lift, 0)
        out.append(move(p, Matrix.Translation(Vector([float(q) for q in base])) @ Matrix.Rotation(tilt, 4, "X") @ Matrix.Rotation(-a, 4, "Z") @ Matrix.Translation((0, 0, 0.0012 * (i % 3)))))
    return join(*out)


def headdress(seg=11, few=1.0):
    y = CHIN + 0.158
    n = lambda k: max(5, int(round(k * few)) | 1)
    band = lathe([(0.0835, y - 0.018), (0.0865, y - 0.018), (0.088, y - 0.01), (0.0875, y + 0.012), (0.086, y + 0.02), (0.083, y + 0.02)], 32, (1, 1.2), slot=GOLD, rough=0.28, metal=1.0)
    gems = []
    for i in range(-3, 4):
        a = i * 0.34
        g = lathe([(0, 0.009), (0.008, 0.005), (0.011, 0)], 7, slot=INK if i % 2 else 0, color=(1, 1, 1), rough=0.08, metal=0.3)
        gems.append(move(g, Matrix.Translation((np.sin(a) * 0.0875, y + 0.001, np.cos(a) * 0.105)) @ Matrix.Rotation(a, 4, "Y") @ Matrix.Rotation(np.pi / 2, 4, "X")))
    crest = lathe([(0, 0.05), (0.018, 0.02), (0.03, -0.012), (0.0, -0.02)], 4, (1, 0.3), slot=GOLD, rough=0.25, metal=1.0)
    crest = move(crest, Matrix.Translation((0, y + 0.03, 0.105)))
    base = (0, y + 0.0, -0.012)
    big = fan(n(13), 1.42, 0.5, 0.05, 0.62, (0, y - 0.01, -0.04), (PLUME_A, PLUME_B), seg, -0.12)
    mid = fan(n(11), 1.25, 0.34, 0.044, 0.5, (0, y - 0.01, -0.015), (PLUME_B, PLUME_A), seg, -0.02)
    low = fan(n(9), 1.12, 0.2, 0.034, 0.35, (0, y, 0.015), (INK, GOLD), max(5, seg - 4), 0.1)
    low.metal[:] = 0
    return on_head(join(move(join(band, *gems), Matrix.Translation((0, 0, -0.012))), crest, big, mid, low))


def shoulders(seg=9):
    """Plumes and a gold plate on each shoulder."""
    out = []
    for s in (1, -1):
        for i in range(5):
            a = 0.5 + i * 0.36
            p = feather(0.21 - 0.012 * i, 0.032, 0.45, (PLUME_A, PLUME_B, INK)[i % 3], seg)
            out.append(move(p, Matrix.Translation((s * 0.135, 1.445, -0.02 - 0.004 * i)) @ Matrix.Rotation(-s * a, 4, "Z")))
        plate = lathe([(0, 0.032), (0.03, 0.026), (0.052, 0.008), (0.056, -0.004), (0.05, -0.006)], 14, (1.1, 1.2), slot=GOLD, rough=0.3, metal=1.0)
        out.append(move(plate, Matrix.Translation((s * 0.15, 1.45, -0.01)) @ Matrix.Rotation(-s * 0.5, 4, "Z")))
    p = join(*out)
    p.W = weights(p.V, None, "chest")
    return p


def phone():
    p = join(block((0, 0.03, 0), (0.074, 0.15, 0.009), 0.004, color=(0.02, 0.02, 0.025), rough=0.3))
    screen = block((0, 0.03, -0.0046), (0.066, 0.138, 0.002), 0.0, color=(0.6, 0.8, 1.0), slot=11, rough=0.2)
    lamp = block((0.022, 0.09, 0.0052), (0.01, 0.01, 0.002), 0.0, color=(1, 1, 0.95), slot=12, rough=0.2)
    return join(p, screen, lamp)


def umbrella():
    """Eight panels stretched over ribs, with a crook handle. The hand is at the origin."""
    top, R, drop = 0.98, 0.56, 0.24
    V, N, T, C = [], [], [], []
    rows = 5
    for k in range(8):
        a0, a1 = 2 * np.pi * k / 8, 2 * np.pi * (k + 1) / 8
        o = len(V)
        for i in range(rows + 1):
            t = i / rows
            for j in range(4):
                u = j / 3
                a = a0 + (a1 - a0) * u
                sag = 1 - 0.075 * t * np.sin(np.pi * u)
                r = R * np.sin(t * 1.25) / np.sin(1.25) * sag
                y = top - drop * (1 - np.cos(t * 1.25)) / (1 - np.cos(1.25)) + 0.012 * t * np.sin(np.pi * u)
                V.append((r * np.cos(a), y, r * np.sin(a)))
                e = np.array([np.cos(a) * np.sin(t * 1.0), 1.05 - 0.55 * t, np.sin(a) * np.sin(t * 1.0)])
                N.append(e / np.linalg.norm(e))
                C.append((1, 1, 1) if k % 2 else (0.78, 0.78, 0.78))
        for i in range(rows):
            for j in range(3):
                a, b = o + i * 4 + j, o + i * 4 + j + 1
                T += [(a, b, a + 4), (b, b + 4, a + 4)]
    V, N, T = np.array(V), np.array(N), np.array(T)
    fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    flip = (fn * N[T].sum(axis=1)).sum(axis=1) < 0
    T[flip] = T[flip][:, ::-1]
    n = len(V)
    cloth = Part(np.concatenate([V, V - N * 0.002]), np.concatenate([T, T[:, ::-1] + n]), np.concatenate([N, -N]), slot=10, rough=0.55)
    cloth.C = np.concatenate([np.array(C), np.array(C) * 0.55]).astype(F)
    pole = tube([(0, -0.1, 0), (0, top + 0.05, 0)], 0.006, 6, **CHROME)
    crook = tube([(0, -0.02, 0), (0, -0.12, 0), (0.012, -0.15, 0), (0.035, -0.155, 0), (0.05, -0.135, 0)], 0.011, 7, color=(0.25, 0.13, 0.07), rough=0.45)
    ribs = []
    for k in range(8):
        a = 2 * np.pi * k / 8
        ribs.append(tube([(0, top - 0.2, 0), (np.cos(a) * 0.27, top - 0.052, np.sin(a) * 0.27)], 0.0022, 4, False, **CHROME))
    return join(cloth, pole, crook, *ribs)
