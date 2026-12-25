"""The cast: bodies, faces, hair and clothes, sculpted in a relaxed stance with the arms a little out."""
import numpy as np
from sdf import *

SKIN, TOP, LEGS, HAIR, INK, GOLD = 1, 2, 3, 4, 5, 6  # 0 keeps its own colour

A = np.radians(34)
_down = v(np.sin(A), -np.cos(A), 0)
SHOULDER = v(0.172, 1.405, -0.008)
ELBOW = SHOULDER + _down * 0.285
WRIST = ELBOW + _down * 0.25
HAND = WRIST + _down * 0.08
JOINTS = {
    "pelvis": v(0, 0.95, 0),
    "spine": v(0, 1.06, 0),
    "chest": v(0, 1.22, 0),
    "neck": v(0, 1.46, -0.018),
    "head": v(0, 1.55, 0),
    "armL": SHOULDER,
    "foreL": ELBOW,
    "handL": WRIST,
    "thighL": v(0.088, 0.92, 0),
    "shinL": v(0.098, 0.5, 0.008),
    "footL": v(0.102, 0.085, -0.018),
}
for k in ("arm", "fore", "hand", "thigh", "shin", "foot"):
    JOINTS[k + "R"] = JOINTS[k + "L"] * v(-1, 1, 1)
BONES = ["pelvis", "spine", "chest", "neck", "head", "armL", "foreL", "handL", "armR", "foreR", "handR"]
BONES += ["thighL", "shinL", "footL", "thighR", "shinR", "footR"]

BUILDS = {
    "slim": dict(chest=0.93, waist=0.92, belly=0.0, hip=0.93, bust=0.0, arm=0.92, thigh=0.93, neck=0.95),
    "broad": dict(chest=1.1, waist=1.16, belly=0.75, hip=1.02, bust=0.0, arm=1.18, thigh=1.08, neck=1.14),
    "curvy": dict(chest=0.95, waist=0.95, belly=0.15, hip=1.14, bust=1.0, arm=0.94, thigh=1.1, neck=0.86),
}


def mirror(p):
    """Bodies are the same both sides, so work everything out on the left."""
    q = p.copy()
    q[:, 0] = np.abs(q[:, 0])
    return q


# Bare body
def torso(p, b, fat=0.0):
    c, w, h = b["chest"], b["waist"], b["hip"]
    p = mirror(p)
    d = blend(
        0.07,
        ellipsoid(p, (0, 1.265, -0.008), (0.143 * c + fat, 0.19, 0.102 * c + fat)),
        ellipsoid(p, (0, 1.07, 0.002), (0.128 * w + fat, 0.15, 0.094 * w + fat)),
        ellipsoid(p, (0, 0.945, -0.004), (0.152 * h + fat, 0.115, 0.108 * h + fat)),
    )
    d = smin(d, bone(p, (0, 1.4, -0.018), (0.135, 1.396, -0.012), 0.062 * c + fat, 0.05 * c + fat), 0.06)
    d = smin(d, bone(p, (0.03, 1.475, -0.026), (0.14, 1.412, -0.02), 0.036 + fat, 0.034 + fat), 0.05)
    d = smin(d, ball(p, (0.066, 0.93, -0.052), 0.078 * h + fat), 0.06)
    if b["bust"]:
        d = smin(d, ball(p, (0.062, 1.262, 0.072), 0.05 * b["bust"] + fat), 0.045)
    else:
        d = smin(d, ellipsoid(p, (0.06, 1.3, 0.058), (0.062 * c + fat, 0.05 + fat, 0.036 + fat)), 0.05)
    if b["belly"]:
        d = smin(d, ellipsoid(p, (0, 1.06, 0.05), (0.115 + fat, 0.105 + fat, 0.085 * b["belly"] + 0.02 + fat)), 0.07)
    return d


def arm(p, b, fat=0.0, to=1.0):
    p = mirror(p)
    a = b["arm"]
    d = bone(p, SHOULDER, ELBOW, 0.047 * a + fat, 0.036 * a + fat)
    d = smin(d, ball(p, SHOULDER + v(0.004, -0.018, 0), 0.053 * a + fat), 0.04)
    fore = bone(p, ELBOW, WRIST, 0.036 * a + fat, 0.0255 * a + fat)
    fore = smin(fore, ball(p, ELBOW + _down * 0.07, 0.04 * a + fat), 0.04)
    return smin(d, fore, 0.03)


def leg(p, b, fat=0.0):
    p = mirror(p)
    t = b["thigh"]
    hip, knee, ankle = JOINTS["thighL"], JOINTS["shinL"], JOINTS["footL"]
    d = bone(p, hip, knee, 0.079 * t + fat, 0.05 * t + fat)
    d = smin(d, bone(p, knee, ankle, 0.048 * t + fat, 0.034 + fat), 0.03)
    return smin(d, ellipsoid(p, (0.102, 0.36, -0.02), (0.05 * t + fat, 0.12, 0.052 * t + fat)), 0.03)


# A hand's own directions: along the forearm, along whatever it's holding (thumb side), and into the palm.
ALONG = _down
GRIP = v(0, 0, 1)
PALM = np.cross(GRIP, ALONG)
PALM = PALM / np.linalg.norm(PALM)
if PALM[0] > 0:
    PALM = -PALM


def in_hand(a, g, n):
    return WRIST + ALONG * a + GRIP * g + PALM * n


def hand(p, open_=False):
    p = mirror(p)
    d = bone(p, in_hand(-0.01, 0, 0), in_hand(0.03, 0, 0), 0.025, 0.027)
    d = smin(d, bone(p, in_hand(0.045, 0.021, 0.002), in_hand(0.06, -0.021, 0.002), 0.0195, 0.0185), 0.028)
    d = smin(d, bone(p, in_hand(0.03, 0.016, 0.003), in_hand(0.045, -0.02, 0.003), 0.02, 0.019), 0.025)
    for i, g in enumerate((0.0285, 0.0095, -0.0095, -0.027)):
        long = (0.92, 1.0, 0.95, 0.78)[i]
        r = (0.0098, 0.0102, 0.0098, 0.0086)[i]
        if open_:
            f = chain(p, [in_hand(0.07, g, 0), in_hand(0.07 + 0.045 * long, g * 1.25, 0.004), in_hand(0.07 + 0.088 * long, g * 1.4, 0.013)], [r * 1.05, r, r * 0.8], 0.004)
        else:
            f = chain(
                p,
                [in_hand(0.066, g, -0.002), in_hand(0.094 * (0.9 + 0.1 * long), g, 0.011), in_hand(0.092, g, 0.034 * long), in_hand(0.062, g, 0.036 * long)],
                [r * 1.08, r, r * 0.97, r * 0.85],
                0.004,
            )
        d = smin(d, f, 0.006)
    if open_:
        t = chain(p, [in_hand(0.02, 0.022, 0.004), in_hand(0.05, 0.05, 0.012), in_hand(0.075, 0.062, 0.018)], [0.0135, 0.011, 0.009], 0.006)
    else:
        t = chain(p, [in_hand(0.02, 0.024, 0.008), in_hand(0.05, 0.044, 0.026), in_hand(0.076, 0.03, 0.043)], [0.0135, 0.0112, 0.0095], 0.006)
    return smin(d, t, 0.012)


# Heads. Heights are measured from the chin.
CHIN = 1.537


def h(x, y, z):
    return (x, CHIN + y, z)


FACES = {
    # wide: cheeks and jaw. long: face length. nose, lips, brow: how strong they are.
    "a": dict(wide=0.97, jaw=0.92, nose=0.9, lips=1.1, brow=0.7, smile=1.0, laugh=0.0),
    "b": dict(wide=1.05, jaw=1.16, nose=1.2, lips=0.85, brow=1.2, smile=0.6, laugh=0.0),
    "c": dict(wide=1.0, jaw=0.98, nose=1.12, lips=1.35, brow=0.85, smile=1.0, laugh=1.0),
    "d": dict(wide=1.08, jaw=1.06, nose=1.05, lips=1.0, brow=1.0, smile=0.9, laugh=1.0),
}
EYE = h(0.0315, 0.1, 0.0725)
EYE_R = 0.0132


def skull(p):
    return ellipsoid(mirror(p), h(0, 0.134, -0.012), (0.0745, 0.0915, 0.0945))


def lips_at(p, f):
    s = f["smile"] * 0.006
    up = chain(p, [h(0, 0.0445 + 0.004 * f["laugh"], 0.0905), h(0.012, 0.046 + 0.004 * f["laugh"], 0.0875), h(0.0258, 0.0425 + s, 0.0755)], [0.0052 * f["lips"], 0.005 * f["lips"], 0.0026], 0.002)
    lo = chain(p, [h(0, 0.0355 - 0.008 * f["laugh"], 0.0885), h(0.0125, 0.0365 - 0.006 * f["laugh"], 0.0855), h(0.0258, 0.0422 + s, 0.0755)], [0.0062 * f["lips"], 0.0056 * f["lips"], 0.0026], 0.002)
    return np.minimum(up, lo)


def face(p, f, b=None):
    q = mirror(p)
    w = f["wide"]
    d = skull(p)
    d = smin(d, ellipsoid(q, h(0, 0.085, 0.02), (0.06 * w, 0.07, 0.066)), 0.035)
    d = smin(d, bone(q, h(0.05 * w, 0.052, 0.0), h(0.014, 0.012, 0.062), 0.0165 * f["jaw"], 0.0175 * f["jaw"]), 0.04)
    d = smin(d, ellipsoid(q, h(0, 0.03, 0.044), (0.041 * w, 0.03, 0.04)), 0.03)
    d = smin(d, ball(q, h(0, 0.0095, 0.0685), 0.0135 * f["jaw"]), 0.02)
    d = smin(d, ball(q, h(0.04 * w, 0.071, 0.055), 0.0185 + 0.002 * f["smile"]), 0.03)
    d = smin(d, bone(q, h(0.045, 0.118, 0.063), h(0.006, 0.119, 0.082), 0.0085, 0.0075 + 0.003 * f["brow"]), 0.02)
    # Eye sockets, then lids that leave the eye showing.
    d = smax(d, -ellipsoid(q, h(0.032, 0.1, 0.098), (0.02, 0.0135, 0.02)), 0.012)
    lid = ball(q, EYE, EYE_R + 0.0024)
    gap = np.abs(q[:, 1] - (CHIN + 0.0985) - 0.06 * (q[:, 0] - 0.0315)) - 0.0049 + 5.5 * (q[:, 0] - 0.0315) ** 2 / 0.4
    lid = smax(lid, -np.maximum(gap, -(q[:, 2] - 0.07)), 0.0015)
    d = smin(d, lid, 0.006)
    # Nose.
    n = f["nose"]
    d = smin(d, bone(q, h(0, 0.11, 0.0815), h(0, 0.0705, 0.0985 + 0.006 * n), 0.0062, 0.0088 * n), 0.013)
    d = smin(d, ball(q, h(0.0098 * n, 0.0655, 0.0895), 0.0074 * n), 0.007)
    d = smax(d, -ellipsoid(q, h(0.0056 * n, 0.0585, 0.0965), (0.0026, 0.0026, 0.005)), 0.003)
    # Mouth.
    if f["laugh"]:
        d = smax(d, -ellipsoid(q, h(0, 0.0425, 0.084), (0.0232, 0.0088, 0.02)), 0.004)
    else:
        d = smax(d, -bone(q, h(0, 0.0402, 0.095), h(0.025, 0.042 + 0.006 * f["smile"], 0.081), 0.0012, 0.001), 0.003)
    d = smin(d, lips_at(q, f), 0.0045)
    d = smax(d, -bone(q, h(0.0155, 0.062, 0.095), h(0.031, 0.043, 0.0815), 0.0012, 0.0012), 0.007)
    # Ears.
    ear = ellipsoid(q, h(0.0765, 0.083, -0.012), (0.0085, 0.029, 0.0175))
    ear = smax(ear, -ellipsoid(q, h(0.0845, 0.088, -0.008), (0.0065, 0.0175, 0.0095)), 0.005)
    d = smin(d, ear, 0.007)
    thick = (b or BUILDS["slim"])["neck"]
    neck = bone(q, (0, 1.42, -0.032), h(0, 0.045, -0.018), 0.054 * thick, 0.05 * thick)
    neck = smin(neck, bone(q, (0.02, 1.44, 0.018), h(0.045, 0.055, -0.02), 0.012, 0.014), 0.03)
    return smin(d, neck, 0.02)


def hairline(p):
    """Above zero where hair grows: over the forehead, round the ears and down to the nape."""
    y, z = p[:, 1] - CHIN, p[:, 2]
    front = y - (0.158 + 0.012 * np.cos(p[:, 0] * 45))
    side = y - (0.05 + np.clip((z + 0.03) * 1.35, 0, 0.12))
    return np.where(z > 0.045, np.minimum(front, side), side)


def strands(p, scale, depth, across=0):
    a = np.arctan2(p[:, 0], p[:, 2] + 0.012) if across == 0 else p[:, 0] * 14
    return depth * np.sin(a * scale + 2.2 * noise(p * 22) + p[:, 1] * 9)


def hair(style):
    top = h(0, 0.134, -0.012)

    def crop(p, thick=0.011):
        d = skull(p) - thick - 0.0035 * noise(p * 60) - 0.002 * noise(p * 140)
        return smax(d, -hairline(p) * 0.8, 0.008)

    def f(p):
        q = mirror(p)
        if style == "crop":
            return crop(p)
        if style == "quiff":
            d = crop(p, 0.007)
            up = ellipsoid(p, h(0, 0.216, 0.036), (0.056, 0.03, 0.055)) - strands(p, 1, 0.004, 1)
            return smin(d, up, 0.03)
        if style == "bob":
            d = skull(p) - 0.0165 - strands(p, 17, 0.0022)
            curtain = ellipsoid(q, h(0, 0.085, -0.02), (0.098, 0.115, 0.1)) - strands(p, 17, 0.0028)
            d = smin(d, curtain, 0.02)
            d = smax(d, -(p[:, 1] - CHIN - 0.005 - 0.2 * np.maximum(0, p[:, 2])), 0.008)
            window = ellipsoid(q, h(0, 0.075, 0.105), (0.066, 0.098, 0.105))
            d = smax(d, -window, 0.008)
            return smax(d, -(skull(p) - 0.0 + 0.012), 0.004)
        if style == "bun":
            d = skull(p) - 0.0075 - strands(p, 20, 0.0014)
            d = smax(d, -hairline(p) * 0.8, 0.006)
            knot = ellipsoid(p, h(0, 0.246, -0.05), (0.04, 0.036, 0.04))
            twist = 0.003 * np.sin(np.arctan2(p[:, 0], p[:, 2] + 0.05) * 5 + (p[:, 1] - CHIN) * 150)
            return smin(d, knot - twist, 0.01)
        if style == "afro":
            d = ellipsoid(p, h(0, 0.158, -0.022), (0.133, 0.128, 0.13))
            d = d - 0.006 * noise(p * 45) - 0.004 * noise(p * 95) - 0.0025 * noise(p * 190)
            window = ellipsoid(q, h(0, 0.06, 0.125), (0.07, 0.108, 0.098))
            d = smax(d, -window, 0.012)
            return smax(d, -(p[:, 1] - CHIN - 0.045), 0.02)
        if style == "curls":
            d = skull(p) - 0.024 - 0.009 * noise(p * 48) - 0.005 * noise(p * 100)
            tail = ellipsoid(q, h(0, 0.06, -0.055), (0.085, 0.095, 0.058)) - 0.009 * noise(p * 48) - 0.005 * noise(p * 100)
            d = smin(d, tail, 0.03)
            return smax(d, -ellipsoid(q, h(0, 0.072, 0.11), (0.064, 0.098, 0.1)), 0.008)
        if style == "long":
            d = skull(p) - 0.0135 - strands(p, 16, 0.002)
            back = ellipsoid(q, (0, 1.505, -0.066), (0.095, 0.165, 0.045)) - strands(p, 1, 0.0035, 1)
            d = smin(d, back, 0.04)
            side = bone(q, h(0.078, 0.12, 0.005), (0.088, 1.44, 0.03), 0.02, 0.024) - strands(p, 12, 0.003)
            d = smin(d, side, 0.025)
            return smax(d, -ellipsoid(q, h(0, 0.075, 0.105), (0.066, 0.099, 0.1)), 0.008)
        if style == "locs":
            d = crop(p, 0.014)
            for i in range(26):
                a = np.pi * (0.62 + 0.76 * (i + 0.5) / 13) if i < 13 else np.pi * (0.7 + 0.6 * (i - 12.5) / 13)
                s, c = np.sin(a), np.cos(a)
                y0 = 0.19 if i < 13 else 0.13
                r = 0.088
                wob = 0.012 * np.sin(i * 2.4)
                pts = [h(s * 0.05, y0 + 0.02, c * 0.06 - 0.012), h(s * r, y0 - 0.06, c * r - 0.015), h(s * (r + 0.012) + wob, -0.035 - 0.02 * (i % 3), c * (r + 0.012) - 0.012)]
                d = np.minimum(d, chain(p, pts, [0.009, 0.0092, 0.0068], 0.003))
            return d
        raise KeyError(style)

    return f


def beard(p):
    q = mirror(p)
    f = FACES["b"]
    d = face(p, f) - 0.0065 - 0.0025 * noise(p * 90)
    y = p[:, 1] - CHIN
    top = 0.043 + np.clip((np.abs(p[:, 0]) - 0.034) * 1.5, 0, 0.055) - 0.012 * (np.abs(p[:, 0]) < 0.001)
    d = smax(d, y - top, 0.006)
    d = smax(d, -(p[:, 2] - 0.004 + 0.1 * (y - 0.05)), 0.008)
    d = smax(d, -(y + 0.016), 0.012)
    d = smax(d, -ellipsoid(q, h(0, 0.0405, 0.094), (0.0268, 0.0098, 0.03)), 0.004)
    tash = chain(q, [h(0, 0.0535, 0.0905), h(0.018, 0.0505, 0.0845), h(0.029, 0.036, 0.0735)], [0.0052, 0.006, 0.005], 0.004)
    return smin(d, tash - 0.0012 * noise(p * 120), 0.004)


# Clothes: the body, let out a bit, with folds where cloth bunches.
def folds(p, amount, up=9.0, turn=1.0):
    a = noise(p * v(8, up * 0.5, 8) + turn * v(3.1, 0, 7.7))
    b = np.sin(np.arctan2(p[:, 0], p[:, 2]) * 7 + 3.2 * noise(p * v(5, 2.5, 5) + v(5, turn, 1)) + p[:, 1] * 6)
    return amount * (0.55 * a + 0.45 * b)


def tee(b):
    def f(p):
        q = mirror(p)
        low = step(1.2, 0.9, p[:, 1])
        d = smin(torso(p, b, 0.013) - 0.012 * low, hips(p, b) - 0.012, 0.03)
        sleeve = bone(q, SHOULDER + v(-0.01, 0.0, 0), SHOULDER + _down * 0.185, 0.066 * b["arm"], 0.063 * b["arm"])
        cuff = (q - SHOULDER) @ _down - 0.165 - 0.012 * noise(p * 14)
        sleeve = smax(sleeve, cuff, 0.006)
        sleeve = smax(sleeve, -np.maximum(bone(q, SHOULDER, ELBOW, 0.052 * b["arm"], 0.047 * b["arm"]), -(cuff + 0.03)), 0.004)
        d = smin(d, sleeve, 0.035)
        crease = np.exp(-(((q[:, 0] - 0.13) / 0.05) ** 2 + ((q[:, 1] - 1.31) / 0.07) ** 2))
        d = d - folds(p, 0.004 + 0.004 * low + 0.004 * crease)
        d = smax(d, -(p[:, 1] - 0.852 - 0.008 * noise(p * 9)), 0.006)
        collar = ellipsoid(p, (0, 1.505, 0.005), (0.076, 0.062, 0.082))
        d = smax(d, -collar, 0.006)
        return d

    return f


def shirt(b):
    """Long sleeves, a collar, buttoned."""
    body = tee(b)

    def f(p):
        q = mirror(p)
        sleeve = arm(p, b, 0.013)
        sleeve = smax(sleeve, (q - WRIST) @ _down + 0.004, 0.006)
        elbow = np.exp(-((np.linalg.norm(q - ELBOW, axis=1) / 0.08) ** 2))
        d = smin(body(p), sleeve - folds(p, 0.003 + 0.005 * elbow, 14), 0.02)
        points = [(0.004, 1.418, 0.088), (0.05, 1.445, 0.07), (0.071, 1.478, 0.0), (0.05, 1.492, -0.06), (0, 1.496, -0.078)]
        d = smin(d, chain(q, points, [0.009, 0.0135, 0.014, 0.013, 0.013], 0.01), 0.008)
        placket = np.abs(np.abs(p[:, 0]) - 0.014) - 0.0012
        return d + 0.0018 * (1 - step(0, 0.003, placket)) * (p[:, 2] > 0)

    return f


def jacket(b):
    def f(p):
        q = mirror(p)
        low = step(1.25, 0.85, p[:, 1])
        d = smin(torso(p, b, 0.024) - 0.02 * low, hips(p, b) - 0.02, 0.03)
        d = smin(d, bone(q, (0.088, 0.8, 0), (0.088, 0.92, 0), 0.112 * b["thigh"], 0.112 * b["thigh"]), 0.05)
        sleeve = arm(p, b, 0.017)
        end = (q - WRIST) @ _down + 0.012
        d = smin(d, smax(sleeve, end, 0.008), 0.04)
        elbow = np.exp(-(np.linalg.norm(q - ELBOW, axis=1) / 0.09) ** 2)
        d = d - folds(p, 0.0055 + 0.005 * low + 0.007 * elbow, 11)
        # Hem, open neck, a hood resting on the shoulders, and a zip.
        d = smax(d, -(p[:, 1] - 0.795 - 0.006 * noise(p * 8)), 0.008)
        d = smax(d, -ellipsoid(p, (0, 1.53, 0.03), (0.072, 0.08, 0.085)), 0.01)
        hood = smax(ellipsoid(p, (0, 1.445, -0.095), (0.118, 0.07, 0.06)), -ellipsoid(p, (0, 1.5, -0.075), (0.088, 0.055, 0.045)), 0.012)
        d = smin(d, hood - folds(p, 0.004), 0.02)
        roll = chain(q, [(0, 1.44, -0.13), (0.098, 1.452, -0.055), (0.066, 1.425, 0.062), (0.022, 1.385, 0.092)], [0.016, 0.018, 0.016, 0.011], 0.01)
        d = smin(d, roll, 0.015)
        zip_ = np.abs(p[:, 0]) - 0.0035
        d = d + 0.0035 * (1 - step(0, 0.006, zip_)) * (p[:, 2] > 0)
        pocket = np.maximum(np.abs(q[:, 0] - 0.105 + 0.35 * (p[:, 1] - 0.95)) - 0.004, np.abs(p[:, 1] - 0.95) - 0.06)
        return d + 0.004 * (1 - step(0, 0.006, pocket)) * (p[:, 2] > 0)

    return f


def seat(p, b):
    q = mirror(p)
    return smin(ellipsoid(p, (0, 0.95, -0.002), (0.157 * b["hip"], 0.12, 0.116 * b["hip"])), ball(q, (0.068, 0.925, -0.05), 0.086 * b["hip"]), 0.05)


def hips(p, b):
    q = mirror(p)
    return smin(seat(p, b), bone(q, JOINTS["thighL"], JOINTS["shinL"], 0.09 * b["thigh"], 0.07 * b["thigh"]), 0.05)


def trousers(b, wide=0.92):
    def f(p):
        q = mirror(p)
        hip, knee, ankle = JOINTS["thighL"], JOINTS["shinL"], JOINTS["footL"]
        t = b["thigh"]
        d = bone(q, hip + v(0.0, 0, 0), knee, 0.088 * t, 0.066 * t * wide)
        d = smin(d, bone(q, knee, ankle + v(0, -0.035, 0.012), 0.066 * t * wide, 0.058 * wide), 0.03)
        d = smin(d, seat(p, b), 0.05)
        near = np.exp(-(((p[:, 1] - 0.47) / 0.08) ** 2)) + 1.5 * np.exp(-(((p[:, 1] - 0.12) / 0.06) ** 2)) + 0.8 * np.exp(-(((p[:, 1] - 0.86) / 0.06) ** 2))
        d = d - folds(p, 0.0025 + 0.0055 * near, 24)
        d = smax(d, p[:, 1] - 1.05, 0.01)
        return smax(d, -(p[:, 1] - 0.052), 0.006)

    return f


def shoe(p):
    q = mirror(p) - v(0.104, 0, 0)
    x = q[:, 0] - 0.02 * np.clip(q[:, 2] / 0.17, -1, 1)
    r = np.stack([x, q[:, 1], q[:, 2]], axis=1)
    upper = blend(
        0.04,
        ellipsoid(r, (0, 0.05, 0.075), (0.043, 0.036, 0.1)),
        ellipsoid(r, (0, 0.062, -0.022), (0.038, 0.052, 0.05)),
        bone(r, (0, 0.075, -0.01), (0, 0.055, 0.07), 0.036, 0.03),
    )
    return smax(upper, -(p[:, 1] - 0.022), 0.004)


def sole(p):
    q = mirror(p) - v(0.104, 0, 0)
    x = q[:, 0] - 0.02 * np.clip(q[:, 2] / 0.17, -1, 1)
    z = q[:, 2]
    half = 0.043 + 0.006 * np.sin(np.clip((z + 0.06) / 0.24, 0, 1) * np.pi)
    flat = np.hypot(np.maximum(np.abs(x) - (half - 0.036), 0), np.maximum(np.abs(z - 0.055) - 0.09, 0)) - 0.04
    return smax(flat, np.abs(p[:, 1] - 0.018) - 0.017, 0.006)


def strap(b, over, wide=0.022, lift=0.007, flip=False):
    """A band across the chest: over one shoulder, under the other arm, resting on whatever is worn."""

    def f(p):
        q = p * v(-1, 1, 1) if flip else p
        # Between two planes that pass from the left shoulder to the right hip.
        across = (q - v(0.0, 1.205, 0)) @ v(0.80, -0.60, 0)
        body = over(p)
        d = smax(np.abs(body - lift * 0.5) - lift * 0.5, np.abs(across) - wide, 0.003)
        return smax(d, -(p[:, 1] - 0.93), 0.004)

    return f


def weights(p, b, rigid=None):
    """Which bones carry each point: whichever limbs it is nearest, blended over a few centimetres."""
    W = np.zeros((len(p), len(BONES)), F)
    if rigid is not None:
        W[:, BONES.index(rigid)] = 1
        return W
    left = p[:, 0] > 0
    D = {}
    j = JOINTS
    D["pelvis"] = bone(p, (0, 0.9, 0), (0, 1.0, 0), 0.12, 0.12)
    D["spine"] = bone(p, (0, 1.05, 0), (0, 1.14, 0), 0.115, 0.115)
    D["chest"] = np.minimum(bone(p, (0, 1.2, 0), (0, 1.38, 0), 0.115, 0.1), bone(mirror(p), (0, 1.39, 0), (0.115, 1.4, 0), 0.06, 0.05))
    D["neck"] = bone(p, (0, 1.45, -0.02), (0, 1.53, -0.01), 0.05, 0.05)
    D["head"] = ball(p, h(0, 0.12, 0), 0.09)
    q = mirror(p)
    for name, a, c, ra, rc in (
        ("arm", j["armL"] + _down * 0.03, j["foreL"] - _down * 0.012, 0.045, 0.04),
        ("fore", j["foreL"] + _down * 0.012, j["handL"] - _down * 0.012, 0.04, 0.028),
        ("hand", j["handL"] + _down * 0.012, j["handL"] + _down * 0.08, 0.03, 0.03),
        ("thigh", j["thighL"] + v(0, -0.05, 0), j["shinL"] + v(0, 0.02, 0), 0.08, 0.055),
        ("shin", j["shinL"] + v(0, -0.02, 0), j["footL"] + v(0, 0.03, 0), 0.055, 0.045),
        ("foot", j["footL"] + v(0, -0.02, 0), j["footL"] + v(0, -0.05, 0.12), 0.045, 0.035),
    ):
        d = bone(q, a, c, ra, rc)
        D[name + "L"] = np.where(left, d, 9)
        D[name + "R"] = np.where(left, 9, d)
    # Loose cloth near the crotch would tear if one leg took it, so the middle stays with the hips.
    middle = np.clip(1 - np.abs(p[:, 0]) / 0.05, 0, 1) * step(0.74, 0.86, p[:, 1]) * 0.05
    for s in "LR":
        D["thigh" + s] = D["thigh" + s] + middle
    for i, name in enumerate(BONES):
        soft = 0.02 if name[:-1] in ("fore", "hand", "shin", "foot") else 0.026
        W[:, i] = np.exp(-np.clip(D[name], -0.02, 9) / soft)
    order = np.argsort(-W, axis=1)
    for r in range(4, W.shape[1]):
        W[np.arange(len(W)), order[:, r]] = 0
    W /= np.maximum(W.sum(axis=1, keepdims=True), 1e-9)
    return W


def brow(p, f):
    q = mirror(p)
    x, y = q[:, 0], q[:, 1] - CHIN
    along = np.clip((x - 0.012) / 0.04, 0, 1)
    line = 0.1205 + 0.0045 * np.sin(along * np.pi) - 0.002 * along
    wide = 0.0036 * (1 - 0.6 * along) * (0.8 + 0.3 * f["brow"])
    region = np.maximum(np.abs(y - line) - wide, np.maximum(0.011 - x, x - 0.053))
    return smax(np.abs(face(p, f)) - 0.0021, np.maximum(region, 0.03 - p[:, 2]), 0.0015)
