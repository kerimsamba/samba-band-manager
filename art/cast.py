"""Builds every wearable part of the cast. Run through build.py."""
import numpy as np
from people import *
from people import _down
from sdf import *


BUDGET = 1.0  # triangles for the small pieces, set by build.py


class Part:
    """One mesh plus everything the game needs to colour, light and move it."""

    def __init__(self, V, T, N, color=(1, 1, 1), ao=None, slot=0, rough=0.8, metal=0.0, W=None, flop=None):
        n = len(V)
        self.V, self.T, self.N = V.astype(F), T.astype(np.int32), N.astype(F)
        self.C = np.broadcast_to(np.asarray(color, F), (n, 3)).copy()
        self.ao = np.ones(n, F) if ao is None else ao.astype(F)
        self.slot = np.broadcast_to(np.asarray(slot, F), (n,)).copy()
        self.rough = np.broadcast_to(np.asarray(rough, F), (n,)).copy()
        self.metal = np.broadcast_to(np.asarray(metal, F), (n,)).copy()
        self.W = W
        self.flop = np.zeros(n, F) if flop is None else flop.astype(F)


def join(*parts):
    parts = [p for p in parts if p is not None]
    out = Part(np.concatenate([p.V for p in parts]), np.zeros((0, 3)), np.concatenate([p.N for p in parts]))
    o, T = 0, []
    for p in parts:
        T.append(p.T + o)
        o += len(p.V)
    out.T = np.concatenate(T)
    for k in ("C", "ao", "slot", "rough", "metal", "flop"):
        setattr(out, k, np.concatenate([getattr(p, k) for p in parts]))
    if all(p.W is not None for p in parts):
        out.W = np.concatenate([p.W for p in parts])
    return out


def piece(f, lo, hi, voxel, tris, b, around=None, rigid=None, reach=0.09, **look):
    V, T, N = sculpt(f, lo, hi, voxel, tris)
    ao = shade(around or f, V, N, reach)
    return Part(V, T, N, ao=ao, W=weights(V, b, rigid), **look)


def tone(part, where, color, amount=1.0):
    w = (np.clip(where, 0, 1) * amount)[:, None]
    part.C = part.C * (1 - w) + np.asarray(color, F) * w
    return part


def eyes(f):
    """Whites, irises, pupils and brows."""
    out = []
    for side in (1, -1):
        c = v(*EYE) * v(side, 1, 1)
        V, T, N = sculpt(lambda p: ball(p, c, EYE_R), c - 0.02, c + 0.02, 0.0016, max(30, int(420 * BUDGET)))
        e = Part(V, T, N, color=(0.86, 0.84, 0.82), rough=0.18)
        look = v(0, 0.02, 1) / np.linalg.norm(v(0, 0.02, 1))
        r = np.degrees(np.arccos(np.clip(((V - c) / EYE_R) @ look, -1, 1)))
        tone(e, 1 - step(31, 35, r), (0.1, 0.05, 0.028))
        tone(e, 1 - step(14, 17, r), (0.006, 0.005, 0.005))
        if BUDGET < 0.3:
            # Too few points to draw an iris, so settle for the average of one.
            e.C[:] = (0.3, 0.24, 0.22)
        e.W = weights(V, None, "head")
        e.ao *= 0.55 + 0.45 * step(CHIN + 0.108, CHIN + 0.1, V[:, 1])
        out.append(e)
    V, T, N = sculpt(lambda p: brow(p, f), h(-0.062, 0.1, 0.03), h(0.062, 0.14, 0.11), 0.0014, max(20, int(260 * BUDGET)))
    out.append(Part(V, T, N, color=(0.8, 0.8, 0.8), slot=HAIR, rough=0.9, W=weights(V, None, "head")))
    return join(*out)


def head(name, tris=3600):
    f = FACES[name]
    solid = lambda p: face(p, f)
    V, T, N = sculpt(solid, h(-0.1, -0.12, -0.13), h(0.1, 0.25, 0.13), 0.0024, tris)
    q = mirror(V)
    p = Part(V, T, N, ao=0.45 + 0.55 * shade(solid, V, N, 0.03), slot=SKIN, rough=0.52, W=weights(V, BUILDS["slim"]))
    # Heads turn as one, so only the neck bends.
    k = step(CHIN - 0.02, CHIN + 0.03, V[:, 1] + 0.25 * np.maximum(0, V[:, 2]))[:, None]
    rigid = weights(V, None, "head")
    p.W = p.W * (1 - k) + rigid * k
    # Blood near the surface, shadow round the eyes, darker lips.
    tone(p, np.exp(-((ball(q, h(0.043, 0.066, 0.07), 0) / 0.022) ** 2)), (1.0, 0.8, 0.76), 0.55)
    tone(p, np.exp(-((ball(q, h(0, 0.069, 0.103), 0) / 0.014) ** 2)), (1.0, 0.8, 0.76), 0.5)
    tone(p, np.exp(-((ball(q, h(0.079, 0.085, -0.012), 0) / 0.028) ** 2)), (1.0, 0.76, 0.7), 0.6)
    tone(p, np.exp(-((ellipsoid(q, h(0.032, 0.097, 0.085), (0.02, 0.012, 0.02)) + 0.004).clip(0) / 0.007) ** 2), (0.76, 0.62, 0.6), 0.55)
    tone(p, 1 - step(0.0004, 0.0024, lips_at(q, f)), (0.74, 0.42, 0.42), 0.85)
    if f["laugh"]:
        inside = 1 - step(-0.001, 0.003, ellipsoid(q, h(0, 0.0425, 0.08), (0.0222, 0.0082, 0.02)))
        inside *= lips_at(q, f) > 0.0004
        tone(p, inside, (0.2, 0.05, 0.05), 0.95)
        p.ao = np.where(inside > 0.5, 0.5, p.ao)
        teeth = lambda x: smax(torus_band(x, 0.0235), -(x[:, 1] - CHIN - 0.0428), 0.001)
        TV, TT, TN = sculpt(teeth, h(-0.027, 0.036, 0.05), h(0.027, 0.056, 0.09), 0.0012, 160)
        p = join(p, Part(TV, TT, TN, color=(0.92, 0.9, 0.85), rough=0.25, W=weights(TV, None, "head")))
    return join(p, eyes(f))


def torus_band(p, r):
    """An arc of teeth just behind the lips."""
    q = p - v(*h(0, 0.0475, 0.0555))
    ring = np.hypot(q[:, 0], q[:, 2]) - r
    return np.maximum(np.maximum(np.abs(ring) - 0.0022, np.abs(q[:, 1]) - 0.0048), -q[:, 2])


HAIRS = ["crop", "quiff", "bob", "bun", "afro", "curls", "long", "locs"]


def hair_part(style, tris=1500):
    f = hair(style)
    fine = 0.003 if style != "afro" else 0.0042
    V, T, N = sculpt(f, h(-0.17, -0.2, -0.19), h(0.17, 0.33, 0.16), fine, tris)
    both = lambda p: np.minimum(f(p), face(p, FACES["a"]))
    p = Part(V, T, N, ao=shade(both, V, N, 0.03), slot=HAIR, rough=0.62 if style not in ("afro", "crop", "locs") else 0.92)
    k = step(1.5, 1.6, V[:, 1])[:, None]
    chest = weights(V, None, "chest") * 0.5 + weights(V, None, "neck") * 0.5
    p.W = weights(V, None, "head") * (0.35 + 0.65 * k) + chest * (0.65 * (1 - k))
    p.flop = np.clip((1.56 - V[:, 1]) / 0.2, 0, 1) * 0.5
    return p


def beard_part(tris=900):
    V, T, N = sculpt(beard, h(-0.09, -0.03, -0.02), h(0.09, 0.12, 0.12), 0.0026, tris)
    return Part(V, T, N, ao=shade(beard, V, N, 0.025), slot=HAIR, rough=0.95, W=weights(V, None, "head"))


LO, HI = (-0.62, 0.0, -0.24), (0.62, 1.62, 0.27)


def dressed(b, top):
    """Everything worn at once, so that clothes shade each other."""
    t, l = top(b), trousers(b)
    return lambda p: np.minimum(np.minimum(t(p), l(p)), np.minimum(hand(p), face(p, FACES["a"])))


def legs_part(b, tris=2300):
    f = trousers(b)
    near = lambda p: np.minimum(np.minimum(f(p), shoe(p)), jacket(b)(p) + 0.02)
    p = piece(f, (-0.26, 0.03, -0.2), (0.26, 1.08, 0.2), 0.0062, tris, b, near, slot=LEGS, rough=0.86)
    s = piece(shoe, (-0.2, 0.0, -0.1), (0.2, 0.15, 0.22), 0.0042, int(620 * BUDGET), b, near, color=(1, 1, 1), slot=7, rough=0.55)
    u = piece(sole, (-0.2, -0.01, -0.1), (0.2, 0.06, 0.22), 0.004, int(320 * BUDGET), b, near, color=(0.86, 0.85, 0.82), rough=0.7)
    return join(p, s, u)


def tee_part(b, tris=2700):
    f = tee(b)
    p = piece(f, (-0.42, 0.83, -0.22), (0.42, 1.5, 0.24), 0.0055, tris, b, dressed(b, tee), slot=TOP, rough=0.84)
    skin = lambda p: smin(arm(p, b), hand(p), 0.012)
    s = piece(skin, (-0.6, 0.78, -0.09), (0.6, 1.47, 0.1), 0.0036, int(2600 * BUDGET), b, dressed(b, tee), slot=SKIN, rough=0.55, reach=0.05)
    return join(p, s)


def shirt_part(b, tris=3000):
    return jacket_part(b, tris, shirt, 0.75)


def jacket_part(b, tris=3600, top=jacket, rough=0.5):
    f = top(b)
    p = piece(f, (-0.6, 0.78, -0.25), (0.6, 1.52, 0.26), 0.0055, tris, b, dressed(b, top), slot=TOP, rough=rough)
    line = (np.abs(p.V[:, 0]) < 0.007) & (p.V[:, 2] > 0.05)
    tone(p, line.astype(F), (0.25, 0.25, 0.25))
    only = lambda p: smax(smin(arm(p, b), hand(p), 0.012), -((mirror(p) - WRIST) @ _down + 0.05), 0.004)
    s = piece(only, (-0.6, 0.78, -0.09), (0.6, 1.1, 0.1), 0.0033, int(1700 * BUDGET), b, dressed(b, top), slot=SKIN, rough=0.55, reach=0.05)
    return join(p, s)


def strap_part(b, top, slot, wide, lift, tris=420, **look):
    f = strap(b, top(b), wide, lift)
    p = piece(f, (-0.3, 0.92, -0.24), (0.3, 1.5, 0.26), 0.0048, tris, b, slot=slot, **look)
    return p
