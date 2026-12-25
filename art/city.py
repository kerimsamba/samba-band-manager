"""A kit of tenement parts and street things.

Wall pieces stand on the building line: x runs out over the pavement, y up, z along the street.
Slots here: 1 wall stone, 2 dressed stone, 3 paintwork, 4 glass, 5 slate, 6 lit lamp, 7 striped cloth, 0 its own colour.
Glass carries its place in the window in red and green, and the window's size in the last two channels.
"""
import numpy as np
from mathutils import Matrix

import cast
import props
from cast import Part, join, tone
from props import block, lathe, move, occlude, tube
from sdf import *

WALL, STONE, PAINT, GLASS, SLATE, LAMP, CLOTH = 1, 2, 3, 4, 5, 6, 7
STOREY, GROUND = 3.15, 3.9
FLAT, BAY = 2.3, 3.5
LEAN = False
TIMBER = dict(color=(0.93, 0.92, 0.88), rough=0.45)
IRON = dict(color=(0.03, 0.035, 0.045), rough=0.42, metal=0.55)
LEAD = dict(color=(0.3, 0.32, 0.35), rough=0.6)


class Mesh:
    def __init__(self):
        self.parts = []

    def quads(self, P, n, **look):
        """P: (k, 4, 3) corners. Each quad faces n."""
        P = np.asarray(P, F).reshape(-1, 4, 3)
        k = len(P)
        n = np.broadcast_to(np.asarray(n, F), (k, 3))
        T = np.arange(k)[:, None] * 4 + np.array([[0, 1, 2, 0, 2, 3]])
        T = T.reshape(-1, 3)
        V = P.reshape(-1, 3)
        N = np.repeat(n, 4, axis=0)
        fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
        flip = (fn * N[T[:, 0]]).sum(axis=1) < 0
        T[flip] = T[flip][:, ::-1]
        self.parts.append(Part(V, T, N, **look))
        return self.parts[-1]

    def add(self, p):
        self.parts.append(p)

    def done(self, reach=0.5, rays=36, ao=True, floor=0.3):
        p = join(*self.parts)
        return occlude(p, reach, rays, floor) if ao else p


class Wall:
    """One flat face between two points on the plan, with things fixed to it."""

    def __init__(self, mesh, a, b):
        self.m = mesh
        a, b = np.array([a[0], 0, a[1]], F), np.array([b[0], 0, b[1]], F)
        self.a = a
        self.w = float(np.linalg.norm(b - a))
        self.u = (b - a) / self.w
        n = np.array([self.u[2], 0, -self.u[0]], F)
        self.n = n if n[0] >= -1e-6 and (n[0] > 1e-6 or True) else -n
        if self.n[0] < 0:
            self.n = -self.n

    def at(self, s, y, o=0.0):
        return self.a + self.u * s + np.array([0, y, 0], F) + self.n * o

    def panel(self, s0, s1, y0, y1, o=0.0, slot=WALL, cell=0.55, **look):
        if s1 - s0 < 1e-4 or y1 - y0 < 1e-4:
            return
        nu = max(1, int(round((s1 - s0) / cell))) if not LEAN else 1
        nv = max(1, int(round((y1 - y0) / cell))) if not LEAN else 1
        S, Y = np.linspace(s0, s1, nu + 1), np.linspace(y0, y1, nv + 1)
        q = [[self.at(S[i], Y[j], o), self.at(S[i + 1], Y[j], o), self.at(S[i + 1], Y[j + 1], o), self.at(S[i], Y[j + 1], o)] for i in range(nu) for j in range(nv)]
        return self.m.quads(q, self.n, slot=slot, **{"rough": 0.88, **look})

    def bar(self, s0, s1, y0, y1, o0, o1, slot=STONE, c=0.012, **look):
        """A block standing proud of the wall, its front edges taken off."""
        look = {"rough": 0.8, **look}
        c = 0 if LEAN else min(c, (s1 - s0) * 0.3, (y1 - y0) * 0.3, (o1 - o0) * 0.8)
        A = self.at
        self.m.quads([[A(s0 + c, y0 + c, o1), A(s1 - c, y0 + c, o1), A(s1 - c, y1 - c, o1), A(s0 + c, y1 - c, o1)]], self.n, slot=slot, **look)
        up = np.array([0, 1, 0], F)
        for sgn, axis, q in (
            (-1, self.u, [A(s0, y0, o0), A(s0, y0, o1 - c), A(s0, y1, o1 - c), A(s0, y1, o0)]),
            (1, self.u, [A(s1, y0, o0), A(s1, y0, o1 - c), A(s1, y1, o1 - c), A(s1, y1, o0)]),
            (-1, up, [A(s0, y0, o0), A(s1, y0, o0), A(s1, y0, o1 - c), A(s0, y0, o1 - c)]),
            (1, up, [A(s0, y1, o0), A(s1, y1, o0), A(s1, y1, o1 - c), A(s0, y1, o1 - c)]),
        ):
            self.m.quads([q], axis * sgn, slot=slot, **look)
        if c:
            k = 2**-0.5
            for sgn, axis, q in (
                (-1, self.u, [A(s0, y0, o1 - c), A(s0 + c, y0 + c, o1), A(s0 + c, y1 - c, o1), A(s0, y1, o1 - c)]),
                (1, self.u, [A(s1, y0, o1 - c), A(s1 - c, y0 + c, o1), A(s1 - c, y1 - c, o1), A(s1, y1, o1 - c)]),
                (-1, up, [A(s0, y0, o1 - c), A(s1, y0, o1 - c), A(s1 - c, y0 + c, o1), A(s0 + c, y0 + c, o1)]),
                (1, up, [A(s0, y1, o1 - c), A(s1, y1, o1 - c), A(s1 - c, y1 - c, o1), A(s0 + c, y1 - c, o1)]),
            ):
                self.m.quads([q], (axis * sgn + self.n) * k, slot=slot, **look)

    def glass(self, s0, s1, y0, y1, o, whole=None, shop=False):
        """Glass knows where it is in the whole window, so a room can be drawn behind it."""
        S0, S1, Y0, Y1 = whole or (s0, s1, y0, y1)
        p = self.m.quads([[self.at(s0, y0, o), self.at(s1, y0, o), self.at(s1, y1, o), self.at(s0, y1, o)]], self.n, slot=GLASS, rough=(S1 - S0) / 6, metal=(Y1 - Y0) / 4)
        s = (p.V - self.a) @ self.u
        p.C[:, 0] = (s - S0) / (S1 - S0)
        p.C[:, 1] = (p.V[:, 1] - Y0) / (Y1 - Y0)
        p.C[:, 2] = 1 if shop else 0
        return p

    def window(self, mid, y, w, h, deep=0.17, margin=0.15, sill=True, y0=0.0, y1=STOREY, s0=None, s1=None):
        """A sash window set back in the stone. Leaves the rest of the face to be walled round it."""
        s0 = 0 if s0 is None else s0
        s1 = self.w if s1 is None else s1
        a, b, c, d = mid - w / 2, mid + w / 2, y, y + h
        for q in ((s0, a, y0, y1), (b, s1, y0, y1), (a, b, y0, c), (a, b, d, y1)):
            self.panel(*q)
        A, up = self.at, np.array([0, 1, 0], F)
        for axis, q in (
            (self.u, [A(a, c, 0), A(a, c, -deep), A(a, d, -deep), A(a, d, 0)]),
            (-self.u, [A(b, c, 0), A(b, c, -deep), A(b, d, -deep), A(b, d, 0)]),
            (up, [A(a, c, 0), A(b, c, 0), A(b, c, -deep), A(a, c, -deep)]),
            (-up, [A(a, d, 0), A(b, d, 0), A(b, d, -deep), A(a, d, -deep)]),
        ):
            self.m.quads([q], axis, slot=STONE, rough=0.85)
        if margin:
            m = margin
            self.bar(a - m, a, c - 0.02, d, 0, 0.035)
            self.bar(b, b + m, c - 0.02, d, 0, 0.035)
            self.bar(a - m, b + m, d, d + m * 1.25, 0, 0.045)
        if sill:
            self.bar(a - margin - 0.05, b + margin + 0.05, c - 0.13, c, 0, 0.11)
        # Two sashes: the top one sits in front.
        o, f = -deep + 0.03, 0.05
        half = c + h * 0.5
        for lo, hi, z in ((c, half + 0.025, o), (half - 0.025, d, o + 0.035)):
            self.bar(a, a + f, lo, hi, -deep, z, 0, 0.006, **TIMBER)
            self.bar(b - f, b, lo, hi, -deep, z, 0, 0.006, **TIMBER)
            self.bar(a + f, b - f, lo, lo + f, -deep, z, 0, 0.006, **TIMBER)
            self.bar(a + f, b - f, hi - f, hi, -deep, z, 0, 0.006, **TIMBER)
            self.glass(a + f, b - f, lo + f, hi - f, z - 0.02, (a, b, c, d))
        if w > 0.85:
            self.bar(mid - 0.012, mid + 0.012, half, d - f, -deep, o + 0.03, 0, 0.004, **TIMBER)


def flat():
    m = Mesh()
    w = Wall(m, (0, -FLAT / 2), (0, FLAT / 2))
    w.window(FLAT / 2, 0.82, 1.06, 1.86)
    w.bar(0, FLAT, 0, 0.09, 0, 0.03, c=0.01)
    return m.done()


PLAN = [(0, -BAY / 2), (0, -1.42), (0.78, -0.76), (0.78, 0.76), (0, 1.42), (0, BAY / 2)]


def bay():
    m = Mesh()
    for i, (a, b) in enumerate(zip(PLAN, PLAN[1:])):
        w = Wall(m, a, b)
        if i in (0, 4):
            w.panel(0, w.w, 0, STOREY)
            continue
        wide = 0.98 if i == 2 else 0.62
        w.window(w.w / 2, 0.82, wide, 1.86, margin=0.11)
        w.bar(0, w.w, 0, 0.1, 0, 0.035, c=0.01)
        w.bar(w.w / 2 - wide / 2 - 0.04, w.w / 2 + wide / 2 + 0.04, 0.24, 0.58, 0, 0.022, WALL)
        w.bar(0, w.w, STOREY - 0.16, STOREY, 0, 0.05)
    return m.done()


def ring(m, scale, y0, y1, out0, out1, slot=STONE, **look):
    """A band following the bay's outline."""
    for a, b in zip(PLAN[1:], PLAN[2:-1]):
        w = Wall(m, a, b)
        w.bar(-out1 * 0.42, w.w + out1 * 0.42, y0, y1, out0, out1, slot, **look)


def bay_top():
    m = Mesh()
    ring(m, 1, 0.0, 0.18, 0, 0.1)
    ring(m, 1, 0.18, 0.34, 0, 0.2)
    ring(m, 1, 0.34, 0.44, 0, 0.28)
    ring(m, 1, 0.44, 0.95, -0.12, 0.06, WALL)
    ring(m, 1, 0.95, 1.06, -0.16, 0.12)
    top = [[(0, 0.8, -1.42), (0.78, 0.8, -0.76), (0.78, 0.8, 0.76), (0, 0.8, 1.42)]]
    m.quads(top, (0, 1, 0), slot=0, **LEAD)
    return m.done()


def bay_base():
    m = Mesh()
    for k in range(5):
        y0, y1 = -0.62 + k * 0.125, -0.62 + (k + 1) * 0.125
        f = 0.15 + 0.85 * ((k + 1) / 5) ** 0.75
        pts = [(0, -1.42 * f - 0.02), (0.78 * f, -0.76 * f), (0.78 * f, 0.76 * f), (0, 1.42 * f + 0.02)]
        for a, b in zip(pts, pts[1:]):
            w = Wall(m, a, b)
            w.bar(-0.01, w.w + 0.01, y0, y1, -0.15, 0.03)
        g = 0.15 + 0.85 * (k / 5) ** 0.75
        m.quads([[(0, y0, -1.42 * f), (0.8 * f, y0, -0.76 * f), (0.8 * f, y0, 0.76 * f), (0, y0, 1.42 * f)]], (0, -1, 0), slot=STONE, rough=0.85)
    return m.done()


def wall():
    """A square metre of plain stone, to stretch over gaps."""
    m, w = strip()
    w.panel(0, 1, 0, 1, 0, WALL, 1)
    return m.done(ao=False)


def block_():
    """A metre cube of stone standing on the ground, for whatever is behind the front."""
    m = Mesh()
    for a in range(3):
        for s in (-1, 1):
            n = np.zeros(3)
            n[a] = s
            u, v_ = np.eye(3)[(a + 1) % 3] / 2, np.eye(3)[(a + 2) % 3] / 2
            c = n / 2 + [0, 0.5, 0]
            if a != 1 or s > 0:
                m.quads([[c - u - v_, c + u - v_, c + u + v_, c - u + v_]], n, slot=WALL, rough=0.9)
    return m.done(ao=False)


def strip(z0=-0.5, z1=0.5):
    m = Mesh()
    return m, Wall(m, (0, z0), (0, z1))


def cornice():
    m, w = strip()
    w.bar(0, 1, 0, 0.3, 0, 0.05)
    for i in range(4):
        w.bar(0.045 + i * 0.25, 0.165 + i * 0.25, 0.3, 0.45, 0, 0.18)
    w.bar(0, 1, 0.3, 0.45, 0, 0.07, c=0)
    w.bar(0, 1, 0.45, 0.6, 0, 0.32)
    w.bar(0, 1, 0.6, 0.7, 0, 0.4, c=0.03)
    return m.done()


def course():
    m, w = strip()
    w.bar(0, 1, -0.1, 0.02, 0, 0.09)
    w.bar(0, 1, 0.02, 0.1, 0, 0.14)
    return m.done()


def roof():
    m, w = strip()
    w.bar(0, 1, 0, 0.12, 0.22, 0.4, 0, **LEAD)
    rise, run = 2.6, 3.6
    n = np.array([rise, run, 0]) / np.hypot(rise, run)
    k = 6 if not LEAN else 1
    q = []
    for i in range(k):
        t0, t1 = i / k, (i + 1) / k
        q.append([(0.3 - run * t0, 0.08 + rise * t0, -0.5), (0.3 - run * t0, 0.08 + rise * t0, 0.5), (0.3 - run * t1, 0.08 + rise * t1, 0.5), (0.3 - run * t1, 0.08 + rise * t1, -0.5)])
    m.quads(q, n, slot=SLATE, rough=0.5)
    m.quads([[(0.3 - run, 0.08 + rise, -0.5), (0.3 - run, 0.08 + rise, 0.5), (0.3 - run * 2, 0.08, 0.5), (0.3 - run * 2, 0.08, -0.5)]], n * [-1, 1, 1], slot=SLATE, rough=0.5)
    m.add(tube([(0.3 - run, 0.1 + rise, -0.5), (0.3 - run, 0.1 + rise, 0.5)], 0.09, 6, False, **LEAD))
    return m.done(ao=False)


def gable():
    """The end wall of a roof, which carries the chimneys."""
    m = Mesh()
    rise, run = 2.6, 3.6
    for s in (-1, 1):
        m.quads([[(0.3, 0, s * 0.19), (0.3 - run, rise + 0.12, s * 0.19), (0.3 - run * 2, 0, s * 0.19), (0.3 - run, 0, s * 0.19)]], (0, 0, s), slot=WALL, rough=0.9)
    for d in (1, -1):
        a = (0.3 - run + d * run, 0.14)
        b = (0.3 - run, rise + 0.3)
        n = np.array([d * rise, run, 0]) / np.hypot(rise, run)
        m.quads([[(a[0], a[1], -0.23), (a[0], a[1], 0.23), (b[0], b[1], 0.23), (b[0], b[1], -0.23)]], n, slot=STONE, rough=0.85)
    return m.done(ao=False)


def chimney():
    m = Mesh()
    out = [block((0, 1.0, 0), (1.9, 2.4, 0.62), 0.02, slot=WALL, rough=0.9), block((0, 2.28, 0), (2.06, 0.2, 0.78), 0.03, slot=STONE), block((0, 2.12, 0), (1.98, 0.1, 0.7), 0.02, slot=STONE)]
    for i in range(5):
        x = -0.74 + i * 0.37
        tall = (0.62, 0.74, 0.58, 0.7, 0.62)[i]
        n = 8 if LEAN else 12
        out.append(move(lathe([(0.15, 0), (0.125, 0.08), (0.11, tall - 0.1), (0.145, tall - 0.07), (0.145, tall), (0.1, tall), (0.1, tall - 0.2), (0, tall - 0.2)], n, color=(0.68, 0.36, 0.2) if i % 2 else (0.8, 0.62, 0.42), rough=0.85), Matrix.Translation((x, 2.38, 0))))
    if not LEAN:
        out += [tube([(0.5, 2.3, 0.3), (0.5, 4.2, 0.3)], 0.015, 5, **IRON), tube([(0.0, 4.05, 0.3), (1.0, 4.05, 0.3)], 0.01, 4, **IRON)]
        out += [tube([(0.06 + k * 0.16, 4.05, 0.08 + 0.02 * k), (0.06 + k * 0.16, 4.05, 0.52 - 0.02 * k)], 0.007, 4, **IRON) for k in range(6)]
    return occlude(join(*out), 0.4, 30)


# The ground floor.
def pilaster():
    m, w = strip(-0.17, 0.17)
    w.bar(0, 0.34, 0, 0.4, 0, 0.17, PAINT)
    w.bar(0.03, 0.31, 0.4, 2.95, 0, 0.13, PAINT)
    w.bar(0.09, 0.25, 0.55, 2.75, 0.13, 0.145, PAINT)
    w.bar(0.01, 0.33, 2.95, 3.05, 0, 0.17, PAINT)
    w.bar(0.0, 0.34, 3.05, 3.68, 0, 0.24, PAINT, c=0.03)
    w.bar(-0.03, 0.37, 3.68, 3.8, 0, 0.34, PAINT)
    return m.done()


def shop_glass():
    m, w = strip()
    look = dict(rough=0.35)
    w.bar(0, 1, 0, 0.12, 0, 0.06, PAINT, **look)
    w.bar(0, 1, 0.12, 0.62, 0, 0.03, PAINT, **look)
    w.bar(0.1, 0.9, 0.2, 0.54, 0.03, 0.045, PAINT, **look)
    w.bar(0, 1, 0.62, 0.7, 0, 0.12, PAINT, **look)
    w.glass(0.02, 0.98, 0.7, 2.4, -0.02, (0, 1, 0.7, 2.95), True)
    w.glass(0.02, 0.98, 2.47, 2.95, -0.02, (0, 1, 0.7, 2.95), True)
    w.bar(0, 1, 2.4, 2.47, -0.03, 0.05, PAINT, c=0.008, **look)
    for s in (0, 0.96):
        w.bar(s, s + 0.04, 0.7, 2.95, -0.03, 0.05, PAINT, c=0.008, **look)
    w.bar(0, 1, 2.95, 3.05, -0.03, 0.08, PAINT, **look)
    return m.done()


def shop_door():
    m, w = strip(-0.55, 0.55)
    deep = 0.75
    look = dict(rough=0.35)
    for s0, s1, d in ((0, 0.04, 1), (1.06, 1.1, -1)):
        side = Wall(m, (0, -0.55 if d > 0 else 0.55), (-deep, -0.55 if d > 0 else 0.55))
        m.quads([[(0, 0.6, d * -0.55), (-deep, 0.6, d * -0.55), (-deep, 3.05, d * -0.55), (0, 3.05, d * -0.55)]], (0, 0, d), slot=PAINT, **look)
        m.quads([[(0, 0, d * -0.55), (-deep, 0, d * -0.55), (-deep, 0.6, d * -0.55), (0, 0.6, d * -0.55)]], (0, 0, d), slot=PAINT, **look)
    m.quads([[(0, 3.05, -0.55), (-deep, 3.05, -0.55), (-deep, 3.05, 0.55), (0, 3.05, 0.55)]], (0, -1, 0), slot=0, color=(0.7, 0.68, 0.62))
    m.quads([[(0, 0.02, -0.55), (-deep, 0.02, -0.55), (-deep, 0.02, 0.55), (0, 0.02, 0.55)]], (0, 1, 0), slot=0, color=(0.25, 0.26, 0.3), rough=0.4)
    b = Wall(m, (-deep, -0.55), (-deep, 0.55))
    b.bar(0, 0.12, 0, 2.95, 0, 0.06, PAINT, **look)
    b.bar(0.98, 1.1, 0, 2.95, 0, 0.06, PAINT, **look)
    b.bar(0.12, 0.98, 2.2, 2.32, 0, 0.06, PAINT, **look)
    b.bar(0.12, 0.98, 0, 0.75, 0, 0.04, PAINT, **look)
    b.glass(0.2, 0.9, 0.85, 2.1, 0.02, (0.1, 1.0, 0, 2.9), True)
    b.glass(0.12, 0.98, 2.32, 2.95, 0.01, (0.1, 1.0, 0, 2.95), True)
    b.bar(0.12, 0.2, 0.75, 2.2, 0, 0.04, PAINT, **look)
    b.bar(0.9, 0.98, 0.75, 2.2, 0, 0.04, PAINT, **look)
    b.bar(0.2, 0.9, 0.75, 0.85, 0, 0.04, PAINT, **look)
    b.bar(0.84, 0.87, 1.0, 1.4, 0.04, 0.09, 0, **{**props.CHROME, "color": (0.9, 0.7, 0.3)})
    w.bar(0, 1.1, 3.05, 3.08, -0.05, 0.05, PAINT)
    return m.done()


def fascia():
    m, w = strip()
    w.bar(0, 1, 3.05, 3.14, 0, 0.12, PAINT, rough=0.35)
    w.panel(0, 1, 3.14, 3.68, 0.1, PAINT, rough=0.35)
    w.bar(0, 1, 3.68, 3.76, 0, 0.2, PAINT, rough=0.35)
    w.bar(0, 1, 3.76, GROUND, 0, 0.28, STONE)
    return m.done()


def awning():
    """A metre of striped awning, with a scalloped edge."""
    m = Mesh()
    a, b = np.array([0.12, 3.12]), np.array([1.3, 2.52])
    n = np.array([b[1] - a[1], 0.0])
    slope = np.array([a[1] - b[1], b[0] - a[0], 0]) / np.hypot(*(b - a))
    k = 4
    for i in range(k):
        t0, t1 = i / k, (i + 1) / k
        P = lambda t, z: (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 0.05 * np.sin(np.pi * t), z)
        for s, lift in ((1, 0), (-1, -0.006)):
            q = np.array([[P(t0, -0.5), P(t0, 0.5), P(t1, 0.5), P(t1, -0.5)]]) + [0, lift, 0]
            p = m.quads(q, slope * s, slot=CLOTH, rough=0.85)
            if s < 0:
                p.C *= 0.5
    for i in range(16):
        z0, z1 = -0.5 + i / 16, -0.5 + (i + 1) / 16
        f = lambda z: 0.13 + 0.07 * abs(np.sin(np.pi * z * 4))
        for s in (1, -1):
            p = m.quads([[(b[0] + s * 0.002, b[1], z0), (b[0] + s * 0.002, b[1], z1), (b[0] + s * 0.002, b[1] - f(z1), z1), (b[0] + s * 0.002, b[1] - f(z0), z0)]], (s, 0, 0), slot=CLOTH, rough=0.85)
            p.C *= 0.92 if s > 0 else 0.5
    return m.done(ao=False)


def close():
    """The way up to the flats: a carved doorway, tiles just visible inside."""
    m, w = strip(-0.8, 0.8)
    deep = 0.45
    a, b, top = 0.3, 1.3, 2.75
    w.panel(0, a, 0, GROUND)
    w.panel(b, 1.6, 0, GROUND)
    w.panel(a, b, top, GROUND)
    for axis, q in (
        (w.u, [w.at(a, 0, 0), w.at(a, 0, -deep), w.at(a, top, -deep), w.at(a, top, 0)]),
        (-w.u, [w.at(b, 0, 0), w.at(b, 0, -deep), w.at(b, top, -deep), w.at(b, top, 0)]),
        (np.array([0, -1, 0]), [w.at(a, top, 0), w.at(b, top, 0), w.at(b, top, -deep), w.at(a, top, -deep)]),
    ):
        m.quads([q], axis, slot=STONE, rough=0.8)
    for s0, s1 in ((0.06, a), (b, 1.54)):
        w.bar(s0, s1, 0, 0.35, 0, 0.15)
        w.bar(s0 + 0.03, s1 - 0.03, 0.35, 2.75, 0, 0.1)
    w.bar(0.02, 1.58, 2.75, 3.05, 0, 0.14)
    w.bar(-0.02, 1.62, 3.05, 3.17, 0, 0.26)
    w.bar(0.25, 1.35, 3.17, 3.36, 0, 0.16)
    w.bar(0.5, 1.1, 3.36, 3.52, 0, 0.13)
    w.bar(0, 1.6, 3.76, GROUND, 0, 0.28)
    d = Wall(m, (-deep, -0.8), (-deep, 0.8))
    look = dict(rough=0.28)
    d.bar(a, b, 2.05, 2.15, 0, 0.05, PAINT, **look)
    d.glass(a, b, 2.15, top, 0.0, (a, b, 0, top))
    d.bar(a, b, 0, 2.05, 0, 0.03, PAINT, **look)
    for s0, s1 in ((a + 0.1, 0.75), (0.85, b - 0.1)):
        d.bar(s0, s1, 0.2, 0.85, 0.03, 0.05, PAINT, **look)
        d.bar(s0, s1, 1.02, 1.9, 0.03, 0.05, PAINT, **look)
    d.bar(0.765, 0.835, 1.02, 1.12, 0.03, 0.08, 0, color=(0.9, 0.68, 0.28), rough=0.25, metal=1.0)
    m.quads([[w.at(a, 0.02, 0.15), w.at(b, 0.02, 0.15), w.at(b, 0.02, -deep), w.at(a, 0.02, -deep)]], (0, 1, 0), slot=STONE, rough=0.7)
    return m.done()


def pipe():
    p = [tube([(0.09, 0, 0), (0.09, 12.9, 0)], 0.055, 8, False, **IRON)]
    for y in (0.4, 3.5, 6.7, 9.8, 12.6):
        p.append(tube([(0.09, y, 0), (0.09, y + 0.12, 0)], 0.075, 8, **IRON))
    p.append(block((0.12, 12.95, 0), (0.24, 0.24, 0.3), 0.02, **IRON))
    return join(*p)


# Things on the street.
def lamp():
    """Cast iron, with a glass lantern hung out over the road at -x."""
    n = 8 if LEAN else 12
    post = lathe([(0.2, 0), (0.2, 0.1), (0.15, 0.16), (0.14, 0.75), (0.17, 0.8), (0.17, 0.9), (0.09, 1.02), (0.065, 1.3), (0.055, 3.2), (0.085, 3.25), (0.085, 3.33), (0.05, 3.4), (0.042, 5.4), (0.07, 5.45), (0.07, 5.55), (0.03, 5.62), (0.05, 5.75), (0, 5.95)], n, **IRON)
    arm = [(0, 5.3, 0), (-0.25, 5.62, 0), (-0.6, 5.76, 0), (-0.9, 5.72, 0), (-0.98, 5.6, 0)]
    curl = [(-0.05, 4.9, 0), (-0.22, 5.1, 0), (-0.36, 5.38, 0), (-0.3, 5.55, 0), (-0.18, 5.5, 0)]
    cap = move(lathe([(0, 0.2), (0.03, 0.14), (0.07, 0.1), (0.21, 0.0), (0.22, -0.03), (0.19, -0.03)], n, **IRON), Matrix.Translation((-0.98, 5.45, 0)))
    globe = move(lathe([(0.17, 0.0), (0.185, -0.1), (0.15, -0.25), (0.07, -0.33), (0, -0.34)], n, color=(1.0, 0.86, 0.6), slot=LAMP, rough=0.2), Matrix.Translation((-0.98, 5.42, 0)))
    basket = lathe([(0.05, 0.0), (0.2, 0.1), (0.29, 0.3), (0.27, 0.3), (0, 0.24)], n, **IRON)
    bloom = lambda p: ellipsoid(p, (0, 0.33, 0), (0.36, 0.2, 0.36)) - 0.05 * noise(p * 14) - 0.03 * noise(p * 33)
    V, T, N = sculpt(bloom, (-0.5, 0.05, -0.5), (0.5, 0.7, 0.5), 0.022, 260 if LEAN else 700)
    f = Part(V, T, N, ao=shade(bloom, V, N, 0.12), rough=0.9)
    g = noise(V * 21)
    f.C = np.where((g > 0.12)[:, None], np.where((noise(V * 9 + 5) > 0)[:, None], (1.0, 0.16, 0.36), (1.0, 0.75, 0.12)), (0.34, 0.56, 0.22)).astype(F)
    hang = [move(join(basket, f), Matrix.Translation((0.52, 3.0, 0))), tube([(0, 3.62, 0), (0.3, 3.7, 0), (0.52, 3.62, 0), (0.52, 3.25, 0)], 0.014, 5, **IRON)]
    return occlude(join(post, tube(arm, 0.032, 6, **IRON), tube(curl, 0.018, 5, **IRON), cap, globe, *hang), 0.3, 20)


def vehicle(taxi):
    """Faces +z. Sculpted in one piece, then the glass is laid on as a second skin."""
    L, W = (2.28, 0.88) if taxi else (2.05, 0.86)

    def body(p):
        q = np.abs(p * v(1, 0, 0)) + p * v(0, 1, 1)
        low = box(p, (0, 0.62, 0), (W, 0.3, L), 0.16)
        nose = box(p, (0, 0.8, L * 0.6), (W * 0.9, 0.16, L * 0.38), 0.12)
        d = smin(low, nose, 0.12)
        top = 1.72 if taxi else 1.42
        y = np.clip((p[:, 1] - 0.9) / (top - 0.9), 0, 1)
        r = p.copy()
        r[:, 0] = p[:, 0] / (1 - 0.17 * y)
        back = -0.42 if taxi else -0.35
        r[:, 2] = back + (p[:, 2] - back) / (1 - 0.24 * y)
        cabin = box(r, (0, (top + 0.7) / 2, back), (W * 0.93, (top - 0.7) / 2, L * (0.63 if taxi else 0.62)), 0.17 if taxi else 0.2) * 0.8
        d = smin(d, cabin, 0.07)
        for z in (-L * 0.62, L * 0.62):
            arch = np.maximum(np.hypot(p[:, 1] - 0.33, p[:, 2] - z) - 0.4, 0.55 - np.abs(p[:, 0]))
            d = smax(d, -arch, 0.03)
        seam = np.minimum(np.abs(p[:, 2] - back - 0.02), np.abs(np.abs(p[:, 2] - back) - L * 0.36)) - 0.006
        side = (np.abs(p[:, 0]) > W * 0.6) & (p[:, 1] > 0.42) & (p[:, 1] < (1.5 if taxi else 1.2))
        return d + np.where(side, 0.012 * (1 - step(0, 0.008, seam)), 0)

    k = 0.4 if LEAN else 1
    V, T, N = sculpt(body, (-1.05, 0.2, -2.5), (1.05, 1.95, 2.5), 0.03, int(5200 * k))
    shell = Part(V, T, N, ao=np.clip(0.25 + V[:, 1] * 1.1, 0.25, 1), slot=PAINT, rough=0.2, metal=0.1)
    y0, y1 = (1.06, 1.52) if taxi else (0.96, 1.27)
    back = -0.42 if taxi else -0.35

    def panes(p):
        z = p[:, 2] - back
        side = np.maximum(np.abs(np.abs(z) - L * 0.18) - L * 0.155, W * 0.5 - np.abs(p[:, 0]))
        ends = np.maximum(np.abs(p[:, 0]) - W * 0.66, L * 0.44 - np.abs(z))
        zone = np.maximum(np.minimum(side, ends), np.abs(p[:, 1] - (y0 + y1) / 2) - (y1 - y0) / 2)
        return smax(np.abs(body(p)) - 0.012, zone, 0.01)

    V, T, N = sculpt(panes, (-1.0, 0.9, -2.0), (1.0, 1.7, 1.6), 0.022, int(2000 * k))
    glass = Part(V, T, N, color=(0.02, 0.025, 0.03), rough=0.06, metal=0.2)
    out = [shell, glass]
    n = 12 if LEAN else 22
    for z in (-L * 0.62, L * 0.62):
        for s in (-1, 1):
            tyre = lathe([(0.0, 0.05), (0.13, 0.07), (0.2, 0.1), (0.215, 0.1)], n, **{**props.CHROME, "rough": 0.35})
            rubber = lathe([(0.21, 0.105), (0.3, 0.1), (0.325, 0.07), (0.325, -0.07), (0.3, -0.1)], n, color=(0.02, 0.02, 0.022), rough=0.9)
            out.append(move(join(tyre, rubber), Matrix.Translation((s * (W - 0.09), 0.325, z)) @ Matrix.Rotation(-s * np.pi / 2, 4, "Z")))
    for s in (-1, 1):
        eye = lathe([(0, 0.035), (0.08, 0.028), (0.12, 0.0), (0.12, -0.08)], 14, color=(1, 0.96, 0.85), slot=LAMP, rough=0.1)
        out.append(move(eye, Matrix.Translation((s * W * 0.68, 0.76, L * 0.995)) @ Matrix.Rotation(np.pi / 2, 4, "X")))
        out.append(block((s * W * 0.76, 0.78, -L * 0.995), (0.15, 0.26, 0.05), 0.02, color=(0.6, 0.02, 0.02), rough=0.25))
        out.append(block((s * (W + 0.1), y0 + 0.05, L * 0.3), (0.16, 0.13, 0.09), 0.03, slot=PAINT, rough=0.25))
    out.append(block((0, 0.7, L * 0.99), (0.62, 0.26, 0.05), 0.02, **props.CHROME))
    out.append(block((0, 0.4, L * 0.985), (1.5, 0.13, 0.12), 0.04, **IRON))
    out.append(block((0, 0.4, -L * 0.985), (1.5, 0.13, 0.12), 0.04, **IRON))
    out.append(block((0, 0.5, -L * 1.005), (0.5, 0.11, 0.02), 0.004, color=(0.95, 0.75, 0.1)))
    if taxi:
        out.append(block((0, 1.76, 0.4), (0.62, 0.15, 0.14), 0.03, color=(1.0, 0.55, 0.08), slot=LAMP, rough=0.3))
    return join(*out)


def statue():
    """The Duke of Wellington on his horse, wearing the traffic cone he is never without."""

    def horse(p):
        q = np.abs(p * v(1, 0, 0)) + p * v(0, 1, 1)
        d = blend(
            0.25,
            ellipsoid(p, (0, 1.62, 0.05), (0.36, 0.4, 0.82)),
            ellipsoid(p, (0, 1.66, -0.62), (0.39, 0.42, 0.44)),
            ellipsoid(p, (0, 1.62, 0.62), (0.35, 0.44, 0.42)),
        )
        d = smin(d, bone(p, (0, 1.85, 0.75), (0, 2.55, 1.2), 0.26, 0.15), 0.2)
        d = smin(d, bone(p, (0, 2.62, 1.2), (0, 2.28, 1.68), 0.15, 0.085), 0.1)
        d = smin(d, bone(q, (0.06, 2.72, 1.16), (0.08, 2.86, 1.18), 0.04, 0.015), 0.04)
        for side, z, k in ((1, 0.68, 0.0), (-1, 0.68, 0.42), (1, -0.72, 0.1), (-1, -0.72, -0.12)):
            leg = chain(p, [(side * 0.2, 1.45, z), (side * 0.2, 0.92, z + k + (0.05 if z > 0 else -0.12)), (side * 0.2, 0.45 + max(0, k) * 0.6, z + k * 0.7), (side * 0.2, 0.08 + max(0, k) * 0.75, z + k * 0.6 + 0.03)], [0.19, 0.1, 0.07, 0.085], 0.05)
            d = smin(d, leg, 0.1)
        return smin(d, chain(p, [(0, 1.85, -0.98), (0, 1.7, -1.25), (0, 0.9, -1.32)], [0.08, 0.13, 0.05], 0.05), 0.08)

    def duke(p):
        q = np.abs(p * v(1, 0, 0)) + p * v(0, 1, 1)
        d = blend(0.1, bone(p, (0, 2.05, -0.12), (0, 2.75, -0.1), 0.2, 0.23), ball(p, (0, 3.12, -0.06), 0.13), bone(p, (0, 2.8, -0.1), (0, 3.05, -0.07), 0.09, 0.07))
        d = smin(d, bone(q, (0, 2.78, -0.1), (0.24, 2.74, -0.1), 0.1, 0.09), 0.08)
        d = smin(d, chain(p, [(-0.26, 2.72, -0.1), (-0.36, 2.38, 0.02), (-0.16, 2.3, 0.4)], [0.09, 0.075, 0.06], 0.04), 0.04)
        d = smin(d, chain(p, [(0.26, 2.72, -0.1), (0.38, 2.4, -0.02), (0.3, 2.25, 0.32)], [0.09, 0.075, 0.06], 0.04), 0.04)
        d = smin(d, chain(q, [(0.16, 2.05, -0.1), (0.42, 1.78, 0.3), (0.42, 1.2, 0.18), (0.42, 1.12, 0.38)], [0.15, 0.12, 0.085, 0.06], 0.05), 0.06)
        cloak = ellipsoid(p, (0, 2.35, -0.32), (0.33, 0.55, 0.2)) - 0.02 * np.sin(p[:, 0] * 28)
        return smin(d, cloak, 0.1)

    both = lambda p: smin(horse(p), duke(p), 0.03)
    V, T, N = sculpt(both, (-0.75, -0.05, -1.6), (0.75, 3.4, 1.9), 0.03, 2200 if LEAN else 6500)
    metal = Part(V, T, N, color=(0.24, 0.46, 0.38), ao=shade(both, V, N, 0.35), rough=0.5, metal=0.55)
    tone(metal, step(0.0, 0.5, N[:, 1] + 0.4 * noise(V * 6)), (0.42, 0.66, 0.55), 0.7)
    cone = lathe([(0.2, 0), (0.2, 0.03), (0.145, 0.04), (0.105, 0.22), (0.1, 0.225), (0.066, 0.4), (0.03, 0.56), (0, 0.565)], 18, color=(1.0, 0.27, 0.03), rough=0.45)
    y = cone.V[:, 1]
    band = lathe([(0.1065, 0.215), (0.07, 0.39)], 18, color=(0.97, 0.97, 0.95), rough=0.3)
    hat = move(join(cone, band), Matrix.Translation((0, 3.19, -0.06)) @ Matrix.Rotation(-0.1, 4, "X"))
    up = Matrix.Translation((0, 2.55, 0))
    plinth = [block((0, 1.2, 0), (1.55, 2.0, 3.2), 0.04, slot=STONE, rough=0.7), block((0, 0.16, 0), (2.1, 0.32, 3.8), 0.04, slot=STONE), block((0, 2.33, 0), (1.8, 0.3, 3.45), 0.07, slot=STONE), block((0.8, 1.3, 0), (0.05, 0.5, 1.3), 0.01, color=(0.35, 0.5, 0.42), rough=0.4, metal=0.6)]
    return join(occlude(join(*plinth), 0.4, 24), move(join(metal, hat), up))


def tower():
    """Glasgow University's tower, for the end of the street."""
    m = Mesh()
    out = []
    s = 3.1
    for side in range(4):
        r = Matrix.Rotation(side * np.pi / 2, 4, "Y")
        g = Mesh()
        w = Wall(g, (s, -s), (s, s))
        w.panel(0, 2 * s, 0, 44, cell=6)
        for y, h_, k in ((9, 4, 2), (17, 5, 2), (26, 11, 3)):
            for i in range(k):
                c = 2 * s * (i + 1) / (k + 1)
                w.bar(c - 0.62, c - 0.42, y, y + h_, 0, 0.18)
                w.bar(c + 0.42, c + 0.62, y, y + h_, 0, 0.18)
                w.panel(c - 0.42, c + 0.42, y, y + h_, 0.02, 0, 9, color=(0.05, 0.055, 0.07))
                g.quads([[w.at(c - 0.62, y + h_, 0.1), w.at(c + 0.62, y + h_, 0.1), w.at(c + 0.1, y + h_ + 1.3, 0.1), w.at(c - 0.1, y + h_ + 1.3, 0.1)]], w.n, slot=STONE)
        for y in (7, 15.5, 24.5, 39, 43.4):
            w.bar(-0.1, 2 * s + 0.1, y, y + 0.45, 0, 0.35)
        w.bar(1.6, 4.6, 39.8, 42.6, 0, 0.12, 0, color=(0.9, 0.87, 0.74), rough=0.4)
        for i in range(6):
            w.bar(i * 1.1 + 0.1, i * 1.1 + 0.7, 44, 45.2, -0.3, 0.2)
        out.append(move(join(*g.parts), r))
    n = 8
    for a in (-1, 1):
        for b in (-1, 1):
            turret = lathe([(1.05, 0), (1.05, 46), (1.3, 46.3), (1.3, 47), (0.95, 47.2), (0.95, 50), (1.15, 50.2), (0.14, 57), (0, 57.4)], n, sharp=20, slot=STONE, rough=0.85)
            out.append(move(turret, Matrix.Translation((a * s, 0, b * s))))
    spire = lathe([(2.7, 44.5), (2.7, 50), (2.95, 50.4), (0.12, 72), (0, 73)], n, sharp=20, slot=STONE, rough=0.85)
    out.append(spire)
    for i in range(8):
        a = i * np.pi / 4 + np.pi / 8
        for y, r_ in ((55, 2.0), (61, 1.28)):
            out.append(move(block((0, 0, 0), (0.5, 1.7, 0.5), 0.0, color=(0.05, 0.055, 0.07)), Matrix.Translation((np.cos(a) * r_, y, np.sin(a) * r_))))
    return join(*out)


def girder():
    """Four metres of riveted railway bridge, seen from below and in front."""
    paint = dict(slot=PAINT, rough=0.5)
    out = [block((0, 0.12, 0), (0.42, 0.14, 4.0), 0.01, **paint), block((0, 1.95, 0), (0.42, 0.14, 4.0), 0.01, **paint), block((0, 1.03, 0), (0.05, 1.7, 4.0), 0.0, **paint)]
    for z in (-1.98, -1, 0, 1):
        out.append(block((0, 1.03, z + 0.0), (0.36, 1.7, 0.07), 0.0, **paint))
    for x in (-0.12, 0.12):
        for y in (0.3, 1.75):
            for i in range(4 if LEAN else 13):
                k = 4 if LEAN else 13
                out.append(move(lathe([(0, 0.022), (0.03, 0.012), (0.036, 0)], 6, **paint), Matrix.Translation((np.sign(x) * 0.026, y, -1.9 + i * 3.8 / (k - 1))) @ Matrix.Rotation(-np.sign(x) * np.pi / 2, 4, "Z")))
    return occlude(join(*out), 0.35, 20)


def train():
    """One carriage, 14 metres long, running along x."""
    f = lambda p: smax(box(p, (0, 1.75, 0), (7.0, 1.35, 1.32), 0.28), -(p[:, 1] - 0.55), 0.02)
    V, T, N = sculpt(f, (-7.2, 0.3, -1.5), (7.2, 3.3, 1.5), 0.075, 900)
    out = [Part(V, T, N, slot=PAINT, rough=0.3, metal=0.2)]
    for s in (-1, 1):
        for i in range(9):
            x = -6.0 + i * 1.5
            door = i in (2, 6)
            out.append(block((x, 1.95 if not door else 1.75, s * 1.325), (1.12 if not door else 0.95, 0.85 if not door else 1.9, 0.03), 0.01, color=(1.0, 0.87, 0.6), slot=LAMP if not door else 0, rough=0.15))
        out.append(block((0, 0.95, s * 1.328), (13.4, 0.16, 0.02), 0.0, color=(0.95, 0.95, 0.95)))
    for x in (-4.8, 4.8):
        out.append(block((x, 0.42, 0), (2.4, 0.4, 2.0), 0.05, **IRON))
        for dx in (-0.8, 0.8):
            for s in (-1, 1):
                out.append(move(lathe([(0, 0.06), (0.36, 0.06), (0.4, 0.0), (0.4, -0.06)], 14, **IRON), Matrix.Translation((x + dx, 0.4, s * 1.0)) @ Matrix.Rotation(s * np.pi / 2, 4, "X")))
    return join(*out)


def bin_():
    """A wheelie bin. Every close has six."""
    f = lambda p: box(p * v(1, 1, 1) / 1, (0, 0.53, 0), (0.25 + 0.0, 0.42, 0.28), 0.05) + 0.06 * (0.95 - p[:, 1])
    V, T, N = sculpt(f, (-0.4, 0.05, -0.45), (0.4, 1.1, 0.45), 0.02, 420)
    lid = block((0.02, 0.99, 0), (0.62, 0.08, 0.6), 0.03, slot=PAINT, rough=0.55)
    wheel = [move(lathe([(0, 0.04), (0.1, 0.03), (0.1, -0.03), (0, -0.04)], 12, **IRON), Matrix.Translation((-0.2, 0.1, z)) @ Matrix.Rotation(np.pi / 2, 4, "X")) for z in (-0.26, 0.26)]
    return occlude(join(Part(V, T, N, slot=PAINT, rough=0.55), lid, *wheel), 0.2, 20)


def bollard():
    return occlude(lathe([(0.12, 0), (0.12, 0.12), (0.085, 0.18), (0.075, 0.78), (0.1, 0.82), (0.1, 0.88), (0.06, 0.92), (0.085, 1.0), (0.06, 1.08), (0, 1.11)], 10 if LEAN else 14, **IRON), 0.2, 16)


KITS = {
    "a": ["flat", "bay", "bay_top", "bay_base", "cornice", "course", "roof", "gable", "chimney", "wall", "block_"],
    "b": ["pilaster", "shop_glass", "shop_door", "fascia", "awning", "close", "pipe", "lamp", "bin_", "bollard", "girder", "train", "tower"],
    "c": ["statue", "car", "taxi", "umbrella", "phone"],
}
car = lambda: vehicle(False)
taxi = lambda: vehicle(True)


def umbrella():
    return props.umbrella()


def phone():
    return props.phone()


def parts(job):
    """Jobs ending in "lean" are for phones."""
    global LEAN
    kit, _, weight = job.partition("-")
    LEAN = weight == "lean"
    return {name.strip("_"): globals()[name]() for name in KITS[kit]}
