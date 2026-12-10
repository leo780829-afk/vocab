"""Vendored copy of characters_v2/render3d.py (VO-PX-002) for VO-PX-003.

v3 keeps its own copy so v2 can be deleted or changed independently. Changes vs v2:
raycast() also returns, per pixel, the primitive index and the REST-SPACE surface point,
so fur / feather textures and tuft placement stick to the body while it animates.

Original v2 notes:
Tiny orthographic z-buffer raycaster for chibi pixel characters (VO-PX-002).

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
def raycast(model, pose, yaw, W, H, ox, oy, k):
    """Returns zbuf, mat index buffer, normals (cam space), mats, C, bt, prim index buffer,
    rest-space point buffer (H, W, 3). k = output pixels per model unit."""
    C = camera_matrix(yaw)
    bt = bone_transforms(model, pose)
    zbuf = np.full((H, W), -np.inf)
    matb = np.full((H, W), -1, int)
    pidb = np.full((H, W), -1, int)
    nrm = np.zeros((H, W, 3))
    prest = np.zeros((H, W, 3))
    mats = []
    mat_index = {}
    ys, xs = np.mgrid[0:H, 0:W]
    X = (xs + 0.5 - ox) / k
    Y = (oy - (ys + 0.5)) / k
    for pi, p in enumerate(model.prims):
        M, t = bt[p['bone']]
        Rw = C @ M @ p['R']
        cc = C @ (M @ p['c'] + t)
        r = p['r']
        rm = r.max() + 1
        x0 = int(max(0, math.floor(ox + k * (cc[0] - rm))))
        x1 = int(min(W, math.ceil(ox + k * (cc[0] + rm)) + 1))
        y0 = int(max(0, math.floor(oy - k * (cc[1] + rm))))
        y1 = int(min(H, math.ceil(oy - k * (cc[1] - rm)) + 1))
        if x0 >= x1 or y0 >= y1:
            continue
        A = (Rw.T) / r[:, None]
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
        n = np.einsum('ij,jhw->ihw', A.T, q)
        n /= np.linalg.norm(n, axis=0, keepdims=True) + 1e-9
        m_arr = p['pattern'](q) if p['pattern'] is not None else None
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
        rest = p['c'][:, None, None] + np.einsum('ij,jhw->ihw', p['R'], q * r[:, None, None])
        sub_z[win] = z[win]
        matb[y0:y1, x0:x1][win] = mid[win]
        pidb[y0:y1, x0:x1][win] = pi
        nrm[y0:y1, x0:x1][win] = np.moveaxis(n, 0, -1)[win]
        prest[y0:y1, x0:x1][win] = np.moveaxis(rest, 0, -1)[win]
    return zbuf, matb, nrm, mats, C, bt, pidb, prest


def project(C, bt, anchor, ox, oy, k=1.0):
    bone, pnt, nrm = anchor
    M, t = bt[bone]
    pc = C @ (M @ pnt + t)
    nc = C @ (M @ nrm)
    return ox + k * pc[0], oy - k * pc[1], pc[2], nc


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


