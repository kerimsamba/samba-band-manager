"""Sculpting with distance fields: describe a solid as blended shapes, then have Blender mesh and thin it.

Everything here uses the game's axes: metres, y up, facing +z. A person's left hand is at +x.
"""
import bpy
import numpy as np
import openvdb

F = np.float32


def v(*a):
    return np.array(a, dtype=F)


# Shapes. Each takes points (n, 3) and returns the distance to the surface, negative inside.
def ball(p, c, r):
    return np.linalg.norm(p - v(*c), axis=1) - r


def ellipsoid(p, c, r):
    q = (p - v(*c)) / v(*r)
    k0 = np.linalg.norm(q, axis=1)
    k1 = np.linalg.norm(q / v(*r), axis=1)
    return np.where(k1 < 1e-6, -min(r), k0 * (k0 - 1) / np.maximum(k1, 1e-6))


def bone(p, a, b, ra, rb, flat=(1, 1, 1)):
    """A tapered limb from a to b. `flat` squashes the cross-section along each axis."""
    s = 1 / v(*flat)
    a, b = v(*a) * s, v(*b) * s
    q = p * s
    ab = b - a
    t = np.clip((q - a) @ ab / max(float(ab @ ab), 1e-9), 0, 1)
    return (np.linalg.norm(q - a - t[:, None] * ab, axis=1) - (ra + (rb - ra) * t)) * min(flat)


def chain(p, points, radii, k=0.0):
    d = None
    for i in range(len(points) - 1):
        e = bone(p, points[i], points[i + 1], radii[i], radii[i + 1])
        d = e if d is None else (smin(d, e, k) if k else np.minimum(d, e))
    return d


def box(p, c, half, r=0.0, turn=None):
    q = p - v(*c)
    if turn is not None:
        q = q @ np.asarray(turn, F)
    q = np.abs(q) - (v(*half) - r)
    return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(axis=1), 0) - r


def torus(p, c, R, r, axis=1):
    q = p - v(*c)
    h = q[:, axis]
    o = np.linalg.norm(np.delete(q, axis, axis=1), axis=1)
    return np.hypot(o - R, h) - r


# Ways to combine them.
def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * 0.25


def smax(a, b, k):
    return -smin(-a, -b, k)


def blend(k, *ds):
    d = ds[0]
    for e in ds[1:]:
        d = smin(d, e, k)
    return d


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


_rng = np.random.default_rng(7)
_lattice = _rng.random((32, 32, 32)).astype(F)


def noise(p):
    """Smooth value noise, -1 to 1, repeating every 32 units."""
    i = np.floor(p).astype(int)
    f = p - i
    f = f * f * (3 - 2 * f)
    out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (
                    np.where(dx, f[:, 0], 1 - f[:, 0])
                    * np.where(dy, f[:, 1], 1 - f[:, 1])
                    * np.where(dz, f[:, 2], 1 - f[:, 2])
                )
                out = out + w * _lattice[(i[:, 0] + dx) % 32, (i[:, 1] + dy) % 32, (i[:, 2] + dz) % 32]
    return out * 2 - 1


def grad(f, p, e=0.0012):
    g = np.empty_like(p)
    for i in range(3):
        o = np.zeros(3, F)
        o[i] = e
        g[:, i] = f(p + o) - f(p - o)
    return g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)


def _thin(verts, faces, tris):
    me = bpy.data.meshes.new("tmp")
    me.from_pydata(verts, [], faces)
    me.update()
    ob = bpy.data.objects.new("tmp", me)
    bpy.context.collection.objects.link(ob)
    now = sum(len(f) - 2 for f in faces)
    ob.modifiers.new("tri", "TRIANGULATE")
    if now > tris:
        m = ob.modifiers.new("thin", "DECIMATE")
        m.ratio = tris / now
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
    out = ev.to_mesh()
    out.calc_loop_triangles()
    V = np.empty(len(out.vertices) * 3, F)
    out.vertices.foreach_get("co", V)
    T = np.empty(len(out.loop_triangles) * 3, np.int32)
    out.loop_triangles.foreach_get("vertices", T)
    ev.to_mesh_clear()
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(me)
    return V.reshape(-1, 3), T.reshape(-1, 3)


def sculpt(f, lo, hi, voxel, tris):
    """Mesh the surface where f is zero, down to about `tris` triangles. Returns positions, triangles, normals."""
    lo, hi = v(*lo), v(*hi)
    n = np.ceil((hi - lo) / voxel).astype(int) + 1
    axes = [lo[i] + np.arange(n[i], dtype=F) * voxel for i in range(3)]
    d = np.empty(n, F)
    y, z = np.meshgrid(axes[1], axes[2], indexing="ij")
    slab = 12
    for i in range(0, n[0], slab):
        x = axes[0][i : i + slab]
        p = np.empty((len(x), y.size, 3), F)
        p[:, :, 0] = x[:, None]
        p[:, :, 1] = y.ravel()
        p[:, :, 2] = z.ravel()
        d[i : i + slab] = f(p.reshape(-1, 3)).reshape(len(x), n[1], n[2])
    grid = openvdb.FloatGrid(voxel * 3)
    grid.copyFromArray(np.clip(d, -voxel * 3, voxel * 3))
    grid.gridClass = openvdb.GridClass.LEVEL_SET
    pts, quads = grid.convertToQuads(0.0)
    V = pts.astype(F) * voxel + lo
    V, T = _thin(V.tolist(), quads.tolist(), tris)
    # Thinning drifts off the surface, so pull every point back on to it.
    for _ in range(3):
        g = grad(f, V)
        V = V - g * np.clip(f(V), -voxel, voxel)[:, None]
    N = grad(f, V)
    # The mesh is wound the same way all over, so one vote settles which way is out.
    fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    if (fn * (N[T[:, 0]] + N[T[:, 1]] + N[T[:, 2]])).sum() < 0:
        T, fn = T[:, ::-1].copy(), -fn
    # In deep creases the slope can point inwards. Trust the triangles there.
    G = np.zeros_like(V)
    for k in range(3):
        np.add.at(G, T[:, k], fn)
    size = np.linalg.norm(G, axis=1, keepdims=True)
    G /= np.maximum(size, 1e-12)
    # Where thinning folded two triangles back to back they cancel out, and say nothing.
    bad = ((N * G).sum(axis=1) < 0.35) & (size[:, 0] > 1e-9)
    N[bad] = G[bad]
    return V, T, N


def shade(f, V, N, reach=0.09, steps=6):
    """Soft contact shading: how much solid stands close in front of each point. 1 is open."""
    dark = np.zeros(len(V), F)
    w = 1.0
    for i in range(1, steps + 1):
        h = reach * i / steps
        dark += w * np.maximum(0, h - f(V + N * h)) / reach
        w *= 0.72
    return np.clip(1 - 1.35 * dark, 0.12, 1)
