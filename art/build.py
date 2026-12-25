"""Builds the game's models. From the project folder: npm run art

Each job is one Blender process. A pack is a deflated file: a JSON header, then plain typed arrays.
"""
import json
import os
import struct
import sys
import zlib

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "src", "models")


def oct16(n):
    """Unit vectors squeezed into two bytes."""
    n = n / np.maximum(np.abs(n).sum(axis=1, keepdims=True), 1e-9)
    xy = n[:, :2].copy()
    low = n[:, 2] < 0
    xy[low] = (1 - np.abs(n[low][:, 1::-1])) * np.where(n[low][:, :2] >= 0, 1, -1)
    return np.round(xy * 127).astype(np.int8)


def reorder(T, count):
    """Number points in the order triangles use them, which packs and draws better."""
    flat = T.ravel()
    _, first = np.unique(flat, return_index=True)
    order = flat[np.sort(first)]
    new = np.full(count, -1, np.int64)
    new[order] = np.arange(len(order))
    return new[T], order


def pack(name, parts, extra=None):
    head = {"parts": {}, **(extra or {})}
    chunks, at = [], 0

    def put(a):
        nonlocal at
        b = a.tobytes()
        b += b"\0" * (-len(b) % 4)
        chunks.append(b)
        start = at
        at += len(b)
        return start

    for key, p in parts.items():
        T, order = reorder(p.T, len(p.V))
        length = np.linalg.norm(p.N[order], axis=1)
        assert np.isfinite(p.V[order]).all() and np.abs(length - 1).max() < 0.01, f"{key} has points that face nowhere"
        V = p.V[order]
        lo, hi = V.min(axis=0), V.max(axis=0)
        size = np.maximum(hi - lo, 1e-6)
        assert len(V) < 65536, key
        info = {"n": len(V), "t": len(T), "lo": lo.round(6).tolist(), "size": size.round(6).tolist()}
        info["position"] = put(np.concatenate([np.round((V - lo) / size * 65535), np.zeros((len(V), 1))], 1).astype(np.uint16))
        info["normal"] = put(oct16(p.N[order]))
        info["color"] = put(np.round(np.clip(np.column_stack([p.C[order], np.maximum(np.nan_to_num(p.ao[order]), 0.22)]), 0, 1) * 255).astype(np.uint8))
        info["mat"] = put(np.column_stack([p.slot[order], np.round(p.rough[order] * 255), np.round(p.metal[order] * 255), np.round(np.clip(p.flop[order], 0, 1) * 255)]).astype(np.uint8))
        if p.W is not None:
            W = p.W[order]
            idx = np.argsort(-W, axis=1)[:, :4]
            w = np.take_along_axis(W, idx, 1)
            w = np.round(w / np.maximum(w.sum(axis=1, keepdims=True), 1e-9) * 255)
            w[:, 0] += 255 - w.sum(axis=1)
            info["bones"] = put(idx.astype(np.uint8))
            info["weights"] = put(w.astype(np.uint8))
        info["index"] = put(T.astype(np.uint16))
        head["parts"][key] = info
    j = json.dumps(head, separators=(",", ":")).encode()
    j += b" " * (-len(j) % 4)
    raw = struct.pack("<I", len(j)) + j + b"".join(chunks)
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, name + ".pack")
    with open(path, "wb") as f:
        f.write(zlib.compress(raw, 9))
    tris = sum(len(p.T) for p in parts.values())
    print(f"PACKED {name}: {len(parts)} parts, {tris} triangles, {os.path.getsize(path) / 1e3:.0f} kB")


def skeleton():
    from people import BONES, JOINTS, ALONG, GRIP

    return {
        "bones": BONES,
        "joints": [JOINTS[b].round(5).tolist() for b in BONES],
        "along": ALONG.round(5).tolist(),
        "grip": GRIP.tolist(),
        "palm": 0.075,
    }


def cast_parts(k, job):
    """k scales the triangle budgets: 1 for computers, less for phones."""
    import cast
    import props
    from people import BUILDS, INK, TOP, GOLD, FACES, shirt, tee, jacket, mirror
    from cast import head, hair_part, HAIRS, beard_part, legs_part, tee_part, jacket_part, shirt_part, strap_part

    n = lambda t: max(90, int(t * k))
    cast.BUDGET = k
    out = {}
    if job == "a":
        for f in FACES:
            out["head." + f] = head(f, n(3000))
        out["beard"] = beard_part(n(800))
        for s in HAIRS[:4]:
            out["hair." + s] = hair_part(s, n(1300))
    if job == "b":
        for s in HAIRS[4:]:
            out["hair." + s] = hair_part(s, n(1500))
        for name, b in BUILDS.items():
            out["legs." + name] = legs_part(b, n(2200))
    if job == "c":
        for name, b in BUILDS.items():
            out["tee." + name] = tee_part(b, n(2300))
            out["strap." + name] = strap_part(b, tee, 0, 0.02, 0.006, n(420), color=(0.9, 0.89, 0.86), rough=0.8)
            out["sash." + name] = strap_part(b, tee, GOLD, 0.045, 0.005, n(520), rough=0.35, metal=0.4)
            out["strapcoat." + name] = strap_part(b, jacket, 0, 0.02, 0.006, n(420), color=(0.9, 0.89, 0.86), rough=0.8)
    if job == "d":
        for name, b in BUILDS.items():
            out["jacket." + name] = jacket_part(b, n(3000))
        out["shirt.slim"] = shirt_part(BUILDS["slim"], n(3000))
        out["sash.shirt"] = strap_part(BUILDS["slim"], shirt, INK, 0.026, 0.005, n(520), rough=0.45)
    if job == "e":
        rim = max(14, int(32 * k**0.4))
        out["drum.surdo"] = props.drum(0.265, 0.5, 8 if k > 0.6 else 6, rim, deep=True)
        out["drum.caixa"] = props.drum(0.178, 0.12, 8 if k > 0.6 else 6, rim, wires=True)
        out["drum.repinique"] = props.drum(0.15, 0.31, 8 if k > 0.6 else 6, rim, deep=True)
        out["drum.tamborim"] = props.drum(0.08, 0.05, 6, rim)
        out["drum.agogo"] = props.agogo()
        out["drum.chocalho"] = props.chocalho()
        out["beater.mallet"], out["beater.stick"], out["beater.rods"] = props.beaters()
        out["hat.beanie"], out["hat.boater"], out["hat.bucket"] = props.beanie(), props.boater(), props.bucket()
        seg = 11 if k > 0.6 else 6
        out["hat.feathers"] = props.headdress(seg, 1 if k > 0.6 else 0.75)
        out["shoulders"] = props.shoulders(9 if k > 0.6 else 5)
    return out


if __name__ == "__main__":
    bpy.ops.wm.read_factory_settings(use_empty=True)
    job = sys.argv[-1]
    kind, _, piece = job.partition(":")
    if kind in ("cast", "lean"):
        parts = cast_parts(1.0 if kind == "cast" else 0.36, piece)
        pack(f"{kind}-{piece}", parts, skeleton() if piece == "a" else None)
    elif kind == "city":
        import city

        pack(f"city-{piece}", city.parts(piece))
    elif kind == "crowd":
        import crowd

        pack("crowd" + ("-lean" if piece == "lean" else ""), crowd.parts(piece))
    elif kind == "textures":
        import textures

        textures.build(OUT)
    else:
        raise SystemExit(f"Unknown job {job}")
