"""Tiny orthographic z-buffer raycaster for chibi pixel characters (VO-PX-002).

Each character is a list of primitives (ellipsoids; capsules are chains of
spheres) attached to bones. A pose sets bone rotations; the model is turned
by a yaw (8 directions) and seen by a camera pitched down ~30 degrees.
Every pixel centre casts one ray (no anti-aliasing), so the output is crisp
1x art pixels. Shading is a toon ramp (3-4 hue-shifted tones) from a fixed
upper-left screen-space light. A warm dark-brown outline is traced once
around the alpha, plus inner lines where depth jumps (legs over legs).
Faces are NOT raycast: hand-authored pixel stamps (eyes, mouth, blush) are
placed at projected 3D anchors so they stay crisp at every angle.
"""
from __future__ import annotations

import colorsys
import math

import numpy as np

PITCH_DEG = 30.0
LIGHT = np.array([-0.50, 0.55, 0.67])
LIGHT = LIGHT / np.linalg.norm(LIGHT)
OUTLINE = (74, 44, 36)          # #4A2C24 warm dark brown, never black
INNER_LINE_DEPTH = 3.5          # depth jump (art px) that draws an inner line


# ----------------------------------------------------------------- maths
def rx(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[1, 0, 0], [0, c, -s], [0, s, c]], float)


def ry(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]], float)


def rz(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]], float)


def deg(x):
    return math.radians(x)


def rot(xd=0.0, yd=0.0, zd=0.0):
    """Rotation from degrees, applied Z then X then Y (yaw last)."""
    return ry(deg(yd)) @ rx(deg(xd)) @ rz(deg(zd))


# ----------------------------------------------------------------- colour ramps
def _hex(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def _toward(h, target, amt):
    d = ((target - h + 0.5) % 1.0) - 0.5
    step = min(abs(d), amt) * (1 if d >= 0 else -1)
    return (h + step) % 1.0


def ramp(base, tones=4):
    """Hue-shifted ramp [highlight, base, shade, deep] (tones=4),
    [highlight, base, shade] (3) or [base, shade] (2).
    Lights drift toward warm yellow, shadows toward red-violet."""
    r, g, b = [c / 255 for c in _hex(base)]
    h, s, v = colorsys.rgb_to_hsv(r, g, b)

    def mk(dh_target, dh, ds, dv):
        hh = _toward(h, dh_target, dh)
        ss = min(1, max(0, s + ds))
        vv = min(1, max(0, v + dv))
        return tuple(int(round(c * 255)) for c in colorsys.hsv_to_rgb(hh, ss, vv))

    hl = mk(50 / 360, 8 / 360, -0.10, 0.10)
    bs = _hex(base)
    sh = mk(330 / 360, 10 / 360, 0.08, -0.15)
    dp = mk(310 / 360, 18 / 360, 0.12, -0.30)
    if tones == 4:
        return [hl, bs, sh, dp]
    if tones == 3:
        return [hl, bs, sh]
    if tones == 2:
        return [bs, sh]
    return [bs]


# ----------------------------------------------------------------- model
class Model:
    """Primitives in rest space (units = art px, y up, face toward +z)."""

    def __init__(self):
        self.bones = {'root': (None, np.zeros(3))}
        self.prims = []      # dicts
        self.anchors = {}    # name -> (bone, point, normal)

    def bone(self, name, parent, pivot):
        self.bones[name] = (parent, np.array(pivot, float))

    def ell(self, bone, c, r, mat, R=None, pattern=None):
        self.prims.append(dict(bone=bone, c=np.array(c, float), r=np.array(r, float),
                               R=np.eye(3) if R is None else R, mat=mat, pattern=pattern))

    def sphere(self, bone, c, r, mat):
        self.ell(bone, c, (r, r, r), mat)

    def capsule(self, bone, a, b, r0, r1, mat, mat_fn=None, step=0.6):
        a, b = np.array(a, float), np.array(b, float)
        n = max(2, int(np.linalg.norm(b - a) / step) + 1)
        for i in range(n):
            t = i / (n - 1)
            p = a + (b - a) * t
            m = mat_fn(t) if mat_fn else mat
            self.sphere(bone, p, r0 + (r1 - r0) * t, m)

    def curve(self, bone, pts, radii, mats, step=0.6):
        """Chain of spheres through points (polyline) with per-point radius/material."""
        for i in range(len(pts) - 1):
            a, b = np.array(pts[i], float), np.array(pts[i + 1], float)
            n = max(2, int(np.linalg.norm(b - a) / step) + 1)
            for k in range(n - (0 if i == len(pts) - 2 else 1)):
                t = k / (n - 1)
                r = radii[i] + (radii[i + 1] - radii[i]) * t
                m = mats[i] if t < 0.5 else mats[i + 1]
                self.sphere(bone, a + (b - a) * t, r, m)

    def anchor(self, name, bone, point, normal):
        n = np.array(normal, float)
        self.anchors[name] = (bone, np.array(point, float), n / np.linalg.norm(n))


def bone_transforms(model, pose):
    """pose: bone -> (R 3x3, offset 3) applied about the bone pivot (rest space).
    Returns bone -> (M 3x3, t 3) mapping rest-space points to posed space."""
    out = {}

    def get(name):
        if name in out:
            return out[name]
        parent, pivot = model.bones[name]
        R, off = pose.get(name, (np.eye(3), np.zeros(3)))
        off = np.asarray(off, float)
        # local: p -> R (p - pivot) + pivot + off
        lt = pivot + off - R @ pivot
        if parent is None:
            M, t = R, lt
        else:
            PM, pt = get(parent)
            M, t = PM @ R, PM @ lt + pt
        out[name] = (M, t)
        return out[name]

    for b in model.bones:
        get(b)
    return out


def camera_matrix(yaw_deg):
    # model yaw then camera pitch (looking down)
    p = deg(PITCH_DEG)
    pitch = np.array([[1, 0, 0],
                      [0, math.cos(p), -math.sin(p)],
                      [0, math.sin(p), math.cos(p)]])
    return pitch @ ry(deg(yaw_deg))


# ----------------------------------------------------------------- raycast
def raycast(model, pose, yaw, W, H, ox, oy):
    k = getattr(model, 'scale', 1.0)
    """Returns zbuf, mat(id str index), normals, cam(M,t) and transforms.
    (ox, oy) = pixel of the ground origin."""
    C = camera_matrix(yaw)
    bt = bone_transforms(model, pose)
    zbuf = np.full((H, W), -np.inf)
    matb = np.full((H, W), -1, int)
    nrm = np.zeros((H, W, 3))
    mats = []
    mat_index = {}
    ys, xs = np.mgrid[0:H, 0:W]
    X = (xs + 0.5 - ox) / k
    Y = (oy - (ys + 0.5)) / k
    for p in model.prims:
        M, t = bt[p['bone']]
        Rw = C @ M @ p['R']             # local -> cam rotation
        cc = C @ (M @ p['c'] + t)       # centre in cam space
        r = p['r']
        rm = r.max() + 1
        x0 = int(max(0, math.floor(ox + k * (cc[0] - rm))))
        x1 = int(min(W, math.ceil(ox + k * (cc[0] + rm)) + 1))
        y0 = int(max(0, math.floor(oy - k * (cc[1] + rm))))
        y1 = int(min(H, math.ceil(oy - k * (cc[1] - rm)) + 1))
        if x0 >= x1 or y0 >= y1:
            continue
        A = (Rw.T) / r[:, None]           # cam -> unit local
        Xs, Ys = X[y0:y1, x0:x1], Y[y0:y1, x0:x1]
        q0 = (A[:, 0, None, None] * (Xs - cc[0]) + A[:, 1, None, None] * (Ys - cc[1])
              - A[:, 2, None, None] * cc[2])
        dz = A[:, 2]
        a = dz @ dz
        b = 2 * (q0[0] * dz[0] + q0[1] * dz[1] + q0[2] * dz[2])
        c = (q0 ** 2).sum(0) - 1
        disc = b * b - 4 * a * c
        hit = disc >= 0
        if not hit.any():
            continue
        z = (-b + np.sqrt(np.where(hit, disc, 0))) / (2 * a)
        sub_z = zbuf[y0:y1, x0:x1]
        win = hit & (z > sub_z)
        if not win.any():
            continue
        q = q0 + z[None] * dz[:, None, None]
        n = np.einsum('ij,jhw->ihw', A.T, q)   # A^T q (gradient direction)
        n /= np.linalg.norm(n, axis=0, keepdims=True) + 1e-9
        if p['pattern'] is not None:
            m_arr = p['pattern'](q)           # array of material names / None
        else:
            m_arr = None
        if p['mat'] not in mat_index:
            mat_index[p['mat']] = len(mats)
            mats.append(p['mat'])
        mid = np.full(z.shape, mat_index[p['mat']])
        if m_arr is not None:
            for name, mask in m_arr:
                if name not in mat_index:
                    mat_index[name] = len(mats)
                    mats.append(name)
                mid = np.where(mask, mat_index[name], mid)
        sub_z[win] = z[win]
        matb[y0:y1, x0:x1][win] = mid[win]
        nrm[y0:y1, x0:x1][win] = np.moveaxis(n, 0, -1)[win]
    return zbuf, matb, nrm, mats, C, bt


def project(C, bt, anchor, ox, oy, k=1.0):
    bone, pnt, nrm = anchor
    M, t = bt[bone]
    pc = C @ (M @ pnt + t)
    nc = C @ (M @ nrm)
    return ox + k * pc[0], oy - k * pc[1], pc[2], nc


# ----------------------------------------------------------------- shading
def shade(zbuf, matb, nrm, mats, palette, light=LIGHT):
    """palette: mat name -> ramp list (len 1..4). Returns RGBA uint8."""
    H, W = zbuf.shape
    img = np.zeros((H, W, 4), np.uint8)
    d = nrm @ light
    # 4 bands: highlight / base / shade / deep
    band = np.where(d > 0.82, 0, np.where(d > 0.22, 1, np.where(d > -0.22, 2, 3)))
    for i, m in enumerate(mats):
        rp = palette[m]
        n = len(rp)
        mask = matb == i
        if not mask.any():
            continue
        if n == 4:
            idx = band
        elif n == 3:
            idx = np.minimum(band, 2)
        elif n == 2:
            idx = np.where(band <= 1, 0, 1)
        else:
            idx = np.zeros_like(band)
        cols = np.array(rp, np.uint8)
        img[mask, :3] = cols[idx[mask]]
        img[mask, 3] = 255
    return img


def shift(a, dy, dx, fill=0):
    """Non-wrapping shift (np.roll would wrap bottom pixels to the top row)."""
    out = np.full_like(a, fill)
    H, W = a.shape[:2]
    ys = slice(max(dy, 0), H + min(dy, 0))
    yd = slice(max(-dy, 0), H + min(-dy, 0))
    xs = slice(max(dx, 0), W + min(dx, 0))
    xd = slice(max(-dx, 0), W + min(-dx, 0))
    out[ys, xs] = a[yd, xd]
    return out


def outline(img, zbuf, matb, line_col=OUTLINE, inner=INNER_LINE_DEPTH, inner_col=None):
    a = img[..., 3] > 0
    H, W = a.shape
    out = img.copy()
    # inner lines: the farther pixel of a depth jump gets a line
    if inner is not None:
        zf = np.where(a, zbuf, -1e9)
        line = np.zeros_like(a)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            nb = shift(zf, dy, dx, -1e9)
            nba = shift(a, dy, dx, False)
            line |= a & nba & (nb - zf > inner)
        col = inner_col or line_col
        out[line, :3] = col
    # outer outline outside the silhouette (8-neighbour => rounder, bolder)
    grow = np.zeros_like(a)
    for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
        grow |= shift(a, dy, dx, False)
    ring = grow & ~a
    out[ring, :3] = line_col
    out[ring, 3] = 255
    return out


# ----------------------------------------------------------------- stamps
def stamp(img, x, y, rows, colours, anchor='c'):
    """Draw a text-art stamp. rows: list of strings, '.' = skip.
    (x, y) is the stamp centre (anchor 'c') in pixels."""
    h = len(rows)
    w = max(len(r) for r in rows)
    x0 = int(round(x - w / 2))
    y0 = int(round(y - h / 2))
    H, W = img.shape[:2]
    for j, row in enumerate(rows):
        for i, ch in enumerate(row):
            if ch == '.' or ch == ' ':
                continue
            px, py = x0 + i, y0 + j
            if 0 <= px < W and 0 <= py < H:
                c = colours[ch]
                img[py, px, :3] = c[:3]
                img[py, px, 3] = 255


def mirror(rows):
    return [r[::-1] for r in rows]
