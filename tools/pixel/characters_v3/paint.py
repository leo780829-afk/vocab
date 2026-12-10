"""Painterly pixel pass for v3 (VO-PX-003): watercolour-storybook look translated to pixel art.

Steps, applied to one raycast frame:
  1. ramps()       fine hue-shifted pastel ramps (up to 6 tones per material): lights drift to
                   warm butter-yellow, shadows to rose / lilac, with lower contrast than v2's toon bands.
  2. shade()       continuous light value -> ramp position, plus surface-locked FUR STRAND noise
                   (anisotropic value noise sampled on the rest-space surface point, so the strands
                   stick to the body while it animates) and a warm ground bounce on downward faces,
                   then 4x4 ORDERED (Bayer) DITHER only near tone boundaries, which gives soft
                   watercolour-like gradients without noise everywhere.
  3. tufts()       fluffy notches on the silhouette of furry parts (cheeks, chest ruff, tails, crown
                   of the head), chosen by surface-locked noise so they do not boil between frames.
                   They also grow over farther parts (cheek fluff over the chest, tail over the back).
  4. outline()     COLOURED outlines: every outline pixel is a dark shade of the part it borders
                   (orange fur -> rust, cream -> warm tan, blue -> navy), lighter on the lit
                   upper-left side, with an extra outer pixel on the shadow side (lower-right) so
                   the silhouette still reads at whiteboard distance. Inner lines only on depth jumps.
"""
from __future__ import annotations

import colorsys
import math

import numpy as np

from raycast3d import _hex, _toward, shift

LIGHT = np.array([-0.50, 0.55, 0.67])
LIGHT = LIGHT / np.linalg.norm(LIGHT)
INNER_DEPTH = 3.5                     # model units
FUR_GAIN = 1.3
BAYER4 = (np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) + 0.5) / 16.0

POS = {1: [0.0], 2: [0.0, 1.2], 3: [-0.8, 0.0, 1.1], 4: [-1.0, 0.0, 1.0, 2.0],
       5: [-1.4, -0.6, 0.0, 0.9, 1.8], 6: [-1.7, -0.85, 0.0, 0.9, 1.8, 2.7]}


def _tone(base, step):
    r, g, b = [c / 255 for c in _hex(base)]
    h, s, v = colorsys.rgb_to_hsv(r, g, b)
    if step < 0:                     # light: toward warm butter yellow, paler
        a = -step
        h = _toward(h, 50 / 360, a * 4 / 360)
        s = max(0.0, s - 0.07 * a)
        v = min(1.0, v + 0.055 * a)
    elif step > 0:                   # shadow: toward rose / lilac, a little richer
        a = step
        h = _toward(h, 340 / 360, a * 7 / 360)
        s = min(1.0, s + 0.045 * a + (0.05 * a if s < 0.15 else 0))
        v = max(0.0, v - 0.085 * a)
    return tuple(int(round(c * 255)) for c in colorsys.hsv_to_rgb(h, s, v))


def _line(base, v_mul, s_add=0.18):
    r, g, b = [c / 255 for c in _hex(base)]
    h, s, v = colorsys.rgb_to_hsv(r, g, b)
    h = _toward(h, 345 / 360, 14 / 360)
    s = min(1.0, s + s_add + (0.18 if s < 0.2 else 0))
    v = v * v_mul
    return tuple(int(round(c * 255)) for c in colorsys.hsv_to_rgb(h, s, v))


def build_ramps(palette):
    """mat -> dict(tones=[rgb..], pos=[..], line, line_lt, inner, fur, tuft)."""
    out = {}
    for name, spec in palette.items():
        n = spec['n']
        pos = POS[n]
        tones = [_tone(spec['base'], p) for p in pos]
        line = spec['line'] or _line(spec['base'], 0.42)
        out[name] = dict(tones=tones, pos=pos, line=line,
                         line_dk=_line(spec['base'], 0.30),
                         line_lt=_line(spec['base'], 0.62, 0.10),
                         inner=_line(spec['base'], 0.60, 0.12),
                         fur=spec['fur'], tuft=spec['tuft'], noinner=not spec.get('inner', True))
    return out


# ----------------------------------------------------------------- noise (value noise, vectorised)
def _hash3(ix, iy, iz, seed):
    h = (ix * 73856093) ^ (iy * 19349663) ^ (iz * 83492791) ^ (seed * 2654435761)
    h = (h ^ (h >> 13)) * 1274126177
    h = h ^ (h >> 16)
    return (h & 0xFFFF) / 65535.0


def vnoise(p, seed=0):
    """p: (..., 3) float. Smooth value noise in [0, 1]."""
    f = np.floor(p)
    t = p - f
    t = t * t * (3 - 2 * t)
    i = f.astype(np.int64)
    out = 0.0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = ((t[..., 0] if dx else 1 - t[..., 0]) * (t[..., 1] if dy else 1 - t[..., 1])
                     * (t[..., 2] if dz else 1 - t[..., 2]))
                out = out + w * _hash3(i[..., 0] + dx, i[..., 1] + dy, i[..., 2] + dz, seed)
    return out


def fur_noise(prest):
    """Strands: long along model y (fur falls downward), narrow across."""
    a = vnoise(prest * np.array([1 / 1.7, 1 / 5.0, 1 / 1.7]), 1)
    b = vnoise(prest * np.array([1 / 0.9, 1 / 2.6, 1 / 0.9]), 2)
    return 0.7 * a + 0.3 * b


# ----------------------------------------------------------------- shading
def shade(zbuf, matb, nrm, mats, ramps, prest, light=LIGHT, dither=0.75):
    H, W = zbuf.shape
    img = np.zeros((H, W, 4), np.uint8)
    d = nrm @ light
    f = (0.22 - d) * 2.4
    # warm ground bounce lightens faces that look down (soft, storybook)
    ny = nrm[..., 1]
    f = f - np.clip(-ny - 0.35, 0, 1) * 0.9
    fn = fur_noise(prest)
    bay = np.tile(BAYER4, (H // 4 + 1, W // 4 + 1))[:H, :W]
    for i, m in enumerate(mats):
        mask = matb == i
        if not mask.any():
            continue
        r = ramps[m]
        n = len(r['tones'])
        ff = f[mask] + r['fur'] * (fn[mask] - 0.5) * FUR_GAIN
        idx_f = np.interp(ff, r['pos'], np.arange(n))
        idx = np.floor(idx_f + 0.5 + (bay[mask] - 0.5) * dither).astype(int)
        idx = np.clip(idx, 0, n - 1)
        cols = np.array(r['tones'], np.uint8)
        img[mask, :3] = cols[idx]
        img[mask, 3] = 255
    return img


# ----------------------------------------------------------------- tufts
def tufts(img, zbuf, matb, nrm, mats, ramps, prest, k, density=0.45, allow=None):
    """Grow tapered 2-4 px fur notches out of furry silhouettes (and over farther parts)."""
    H, W = zbuf.shape
    a = img[..., 3] > 0
    tuft_ids = [i for i, m in enumerate(mats) if ramps[m]['tuft']]
    if not tuft_ids:
        return img, zbuf, matb
    furry = np.isin(matb, tuft_ids) & a
    if allow is not None:
        furry &= allow
    zf = np.where(a, zbuf, -1e9)
    edge = np.zeros_like(a)
    for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
        nb = shift(zf, dy, dx, -1e9)
        edge |= furry & (nb < -1e8)          # outer silhouette only (no 'fangs' over scarves)
    sel = edge & (vnoise(prest * 0.75, 7) > 1 - density * 0.62)
    # thin the candidates so tufts are separate notches, not a solid fringe
    sel &= vnoise(prest * 1.6, 9) > 0.62
    ys, xs = np.where(sel)
    out = img.copy()
    zo, mo = zbuf.copy(), matb.copy()
    order = np.argsort(zbuf[ys, xs])          # far first, near last
    for j in order:
        y, x = ys[j], xs[j]
        nx, ny = nrm[y, x, 0], -nrm[y, x, 1]
        L2 = math.hypot(nx, ny)
        if L2 < 0.45:
            continue
        ux, uy = nx / L2, ny / L2 + 0.25      # fur falls a little
        L3 = math.hypot(ux, uy)
        ux, uy = ux / L3, uy / L3
        ln = 3 + int(vnoise(prest[y, x][None] * 2.3, 11)[0] * 3.0)
        col = img[y, x]
        z0 = zbuf[y, x]
        for t in range(1, ln + 1):
            wdt = 3 if t == 1 else (2 if t <= ln * 0.6 else 1)
            cx, cy = x + ux * t, y + uy * t
            for w in range(wdt):
                o = w - (wdt - 1) / 2.0
                px = int(round(cx - uy * o))
                py = int(round(cy + ux * o))
                if 0 <= px < W and 0 <= py < H and out[py, px, 3] == 0:
                    out[py, px] = col
                    zo[py, px] = z0 - 0.01
                    mo[py, px] = matb[y, x]
    return out, zo, mo


# ----------------------------------------------------------------- outline
def outline(img, zbuf, matb, mats, ramps, heavy=True):
    a = img[..., 3] > 0
    out = img.copy()
    zf = np.where(a, zbuf, -1e9)
    # inner lines on depth jumps: the farther pixel takes the NEAR part's inner colour
    line = np.zeros(a.shape, bool)
    near_mat = np.full(a.shape, -1)
    for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
        nb = shift(zf, dy, dx, -1e9)
        nbm = shift(matb, dy, dx, -1)
        hit = a & (nb - zf > INNER_DEPTH) & ~line
        near_mat = np.where(hit, nbm, near_mat)
        line |= hit
    for i, m in enumerate(mats):
        if ramps[m]['noinner']:
            continue
        mk = line & (near_mat == i)
        out[mk, :3] = ramps[m]['inner']
    # outer coloured ring; source = front-most neighbour
    best_z = np.full(a.shape, -1e9)
    src_m = np.full(a.shape, -1)
    lit = np.zeros(a.shape, bool)
    for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
        nb = shift(zf, dy, dx, -1e9)
        nbm = shift(matb, dy, dx, -1)
        better = ~a & (nb > best_z)
        best_z = np.where(better, nb, best_z)
        src_m = np.where(better, nbm, src_m)
    ring = ~a & (best_z > -1e8)
    # lit side: the shape lies to the lower-right of this ring pixel
    a_r = shift(a, 0, -1, False)     # pixel to the right is opaque
    a_d = shift(a, -1, 0, False)     # pixel below is opaque
    a_l = shift(a, 0, 1, False)
    a_u = shift(a, 1, 0, False)
    lit = ring & (a_r | a_d) & ~a_l & ~a_u
    for i, m in enumerate(mats):
        mk = ring & (src_m == i)
        out[mk & ~lit, :3] = ramps[m]['line']
        out[mk & lit, :3] = ramps[m]['line_lt']
        out[mk, 3] = 255
    if heavy:
        # round 3: a second outer pixel ALL ROUND (2 px silhouette, the same physical weight as
        # v2's 1 px at 2x), still coloured: the part's own dark hue, darkest on the shadow side,
        # a step softer where the ring pixel is on the lit upper-left
        b = out[..., 3] > 0
        ring_m = np.where(ring, src_m, -1)
        ring_lit = np.where(ring, lit, False)
        nbr_m = np.full(a.shape, -1)
        nbr_lit = np.zeros(a.shape, bool)
        for dy, dx in ((1, 0), (0, 1), (-1, 0), (0, -1)):
            m_ = shift(ring_m, dy, dx, -1)
            l_ = shift(ring_lit, dy, dx, False)
            take = (nbr_m < 0) & (m_ >= 0)
            nbr_m = np.where(take, m_, nbr_m)
            nbr_lit = np.where(take, l_, nbr_lit)
        add = ~b & (nbr_m >= 0)
        for i, m in enumerate(mats):
            mk = add & (nbr_m == i)
            out[mk & ~nbr_lit, :3] = ramps[m]['line_dk']
            out[mk & nbr_lit, :3] = ramps[m]['line']
            out[mk, 3] = 255
    return out


# ----------------------------------------------------------------- soft boundaries
def blend(img, zbuf, matb, mats, group, dz=1.6):
    """Watercolour-style soft edges between related materials on the same surface: a 2 px
    ordered-dither fringe borrows colour across the boundary (no hard fur/cream seam)."""
    if not group:
        return img
    H, W = zbuf.shape
    ids = [i for i, m in enumerate(mats) if m in group]
    inb = np.isin(matb, ids)
    out = img.copy()
    bay = np.tile(BAYER4, (H // 4 + 1, W // 4 + 1))[:H, :W]
    for dist, thr in ((1, 0.5), (2, 0.22)):
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            sy, sx = dy * dist, dx * dist
            nm = shift(matb, sy, sx, -1)
            nz = shift(zbuf, sy, sx, -np.inf)
            nc = shift(img, sy, sx, 0)
            nin = shift(inb, sy, sx, False)
            take = inb & nin & (nm != matb) & (np.abs(np.nan_to_num(nz - zbuf, nan=99, posinf=99, neginf=99)) < dz) & (bay < thr)
            out[take] = nc[take]
    return out
