"""Surfaces that repeat: dressed stone, slates, paving and tarmac.

Red and green hold the slope of the surface, blue its tone. The game supplies the colour.
"""
import os

import bpy
import numpy as np

rng = np.random.default_rng(11)


def cloud(n, cells, octaves=5, fall=0.5):
    """Tiling noise, 0 to 1."""
    out, amp, tot = np.zeros((n, n)), 1.0, 0.0
    for _ in range(octaves):
        if cells > n // 2:
            break
        g = rng.random((cells, cells))
        t = np.arange(n) * cells / n
        i = t.astype(int)
        f = t - i
        f = f * f * (3 - 2 * f)
        a, b = i % cells, (i + 1) % cells
        top = g[a][:, a] * (1 - f) + g[a][:, b] * f
        low = g[b][:, a] * (1 - f) + g[b][:, b] * f
        out += amp * (top * (1 - f[:, None]) + low * f[:, None])
        tot += amp
        amp *= fall
        cells *= 2
    return out / tot


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def blocks(n, rows, widths, gap, wobble=0.0):
    """Courses of blocks: distance to the nearest joint in pixels, and a number for each block."""
    y, x = np.mgrid[0:n, 0:n].astype(float)
    if wobble:
        x = x + (cloud(n, 16) - 0.5) * wobble
        y = y + (cloud(n, 16) - 0.5) * wobble
    r = (y / n * rows) % rows
    row = r.astype(int) % rows
    dy = np.minimum(r % 1, 1 - r % 1) * n / rows
    dx, ident = np.full((n, n), 1e9), np.zeros((n, n))
    for k in range(rows):
        w = np.array(widths[k % len(widths)], float)
        edge = np.concatenate([[0], np.cumsum(w) / w.sum()]) + (k * 0.37) % 1
        t = (x / n - edge[0]) % 1 + edge[0]
        j = np.clip(np.searchsorted(edge, t, side="right") - 1, 0, len(w) - 1)
        d = np.minimum(t - edge[j], edge[j + 1] - t) * n
        m = row == k
        dx[m], ident[m] = d[m], (k * 31 + j[m] * 7 + 1)
    return np.minimum(dx, dy) - gap, ident


def per(ident, lo, hi):
    table = rng.random(4096) * (hi - lo) + lo
    return table[ident.astype(int) % 4096]


def save(out, name, height, tone, strength):
    n = len(height)
    gx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * strength
    gy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * strength
    k = np.sqrt(gx * gx + gy * gy + 1)
    rgb = np.stack([-gx / k * 0.5 + 0.5, -gy / k * 0.5 + 0.5, np.clip(tone, 0, 1), np.ones((n, n))], -1).astype(np.float32)
    im = bpy.data.images.new(name, n, n, alpha=False, is_data=True)
    im.pixels.foreach_set(rgb.ravel())
    s = bpy.context.scene.render.image_settings
    s.file_format, s.color_mode, s.quality = "WEBP", "RGB", 88
    bpy.context.scene.view_settings.view_transform = "Raw"
    path = os.path.join(out, name + ".webp")
    im.file_format = "WEBP"
    im.save(filepath=path, quality=88)
    print(f"PACKED {name}.webp: {n} pixels, {os.path.getsize(path) / 1e3:.0f} kB")


def build(out):
    n = 1024
    # Sandstone, eight courses to 2.4 metres, tooled faces and soot under the edges.
    d, i = blocks(n, 8, [[5, 7, 4, 6], [7, 5, 6], [4, 6, 5, 7], [6, 8, 5]], 1.6, 3)
    edge = smooth(0, 9, d)
    grain = cloud(n, 64, 4, 0.7)
    streak = cloud(n, 128, 3)
    height = edge * 5 + per(i, -0.6, 0.6) * edge + (grain - 0.5) * 2.4 + (cloud(n, 12) - 0.5) * 3
    tone = 0.62 + per(i, -0.13, 0.13) + (cloud(n, 6) - 0.5) * 0.35 + (streak - 0.5) * 0.16 - (1 - edge) * 0.32
    save(out, "stone", height, tone, 0.36)
    # Slates, each course lapping the one below.
    m = 512
    y, x = np.mgrid[0:m, 0:m].astype(float)
    rows, cols = 12, 10
    r = y / m * rows
    k = r.astype(int)
    c = x / m * cols + (k % 2) * 0.5
    ident = k * 17 + (c.astype(int) % cols) + 1
    side = np.minimum(c % 1, 1 - c % 1) * m / cols
    lap = r % 1
    height = (1 - lap) * 5 + smooth(0, 3, side) * 2 + per(ident, -0.8, 0.8) + (cloud(m, 32) - 0.5) * 1.5
    tone = 0.5 + per(ident, -0.2, 0.2) + (cloud(m, 24) - 0.5) * 0.3 - (1 - smooth(0, 2.5, side)) * 0.3 - smooth(0.9, 1.0, lap) * 0.3
    save(out, "slate", height, tone, 0.35)
    # Paving: big worn slabs.
    d, i = blocks(n, 6, [[5, 7, 6], [7, 5, 6], [6, 6, 7]], 2.2, 4)
    edge = smooth(0, 7, d)
    height = edge * 4 + per(i, -0.8, 0.8) * edge + (cloud(n, 48, 4, 0.65) - 0.5) * 2 + (cloud(n, 5) - 0.5) * 6
    tone = 0.6 + per(i, -0.12, 0.12) + (cloud(n, 7) - 0.5) * 0.35 + (cloud(n, 128, 2) - 0.5) * 0.2 - (1 - edge) * 0.35
    save(out, "paving", height, tone, 0.33)
    # Tarmac: chippings, patches and cracks.
    p = cloud(m, 128, 2, 0.8)
    crack = 1 - smooth(0.0, 0.02, np.abs(cloud(m, 5, 5) - 0.5))
    height = p * 7 - crack * 3
    tone = 0.45 + (p - 0.5) * 0.9 + (cloud(m, 4) - 0.5) * 0.4 - crack * 0.2
    save(out, "tarmac", height, tone, 0.3)
