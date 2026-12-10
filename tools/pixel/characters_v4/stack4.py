"""Core of the v4 pipeline: everything (characters AND props) goes through the
sprite-stacking skill's own code.

* sculpt:  articulate.VoxelVolume (+ rrect_prism / foliage_tuft / bevel_edges)
* export:  articulate.export_part  -> <part>_slices.png  (+ normals)       one strip per moving part
           articulate.export_decal -> <name>_decal.png  face planes (crisp 2D, never voxel-cracked)
           articulate.write_rig_manifest -> rig.json   hinge pivots + offsets
* pose:    this file reads rig.json + the part strips back, rotates every part about its
           hinge pivot (inverse-mapped, nearest) and merges them into ONE shared voxel
           volume (the skill's "one shared depth-buffered pass").
* render:  views_to_slices.render_stack_image  (the skill's bottom-to-top slice loop,
           squash 0.75, spacing 1.0, symmetric (w-1)/2 centres, nearest sampling)
* outline: traced ONCE on the finished 1x buffer (skill rule), one warm ink colour.

Shading is world-space: the light comes from the screen's upper-left for every facing,
and every lit/shadowed voxel moves only along its own palette ramp (palette4.py).
"""
from __future__ import annotations

import json
import math
import os
import sys
import time
from pathlib import Path

import numpy as np
from PIL import Image

SKILL = os.path.expanduser("~/.claude/skills/sprite-stacking/scripts")
sys.path.insert(0, SKILL)
sys.path.insert(0, os.path.dirname(__file__))
from articulate import VoxelVolume, export_part, export_decal, write_rig_manifest  # noqa: E402,F401
from views_to_slices import render_stack_image  # noqa: E402

from palette4 import INK, WHITE, RAMPS, LOOKUP, BASE  # noqa: E402

SQUASH = float(os.environ.get("V4_SQUASH", 0.6))    # sin(elevation 36.87 deg) - one camera for the whole scene
SPACING = float(os.environ.get("V4_SPACING", 0.8))  # cos(elevation)  (skill: tilting camera)
ROOT = Path(__file__).resolve().parents[3]
LOG = Path(os.environ.get("SKILL_LOG", ROOT / "docs/pixel-forest/assets/characters_v4/skill_runs.log"))


def log(line: str) -> None:
    LOG.parent.mkdir(parents=True, exist_ok=True)
    line = line.replace(str(ROOT) + "/", "").replace(os.path.expanduser("~"), "~")
    with LOG.open("a", encoding="utf-8") as f:
        f.write(line.rstrip() + "\n")


# ------------------------------------------------------------------ sculpt helpers
def ell(v: VoxelVolume, cx, cy, cz, rx, ry, rz, col, keep=None):
    """Filled ellipsoid (vectorised). keep(x, y, z) -> bool mask limits it."""
    xa, xb = max(0, int(cx - rx - 1)), min(v.W - 1, int(cx + rx + 1))
    ya, yb = max(0, int(cy - ry - 1)), min(v.L - 1, int(cy + ry + 1))
    za, zb = max(0, int(cz - rz - 1)), min(v.H - 1, int(cz + rz + 1))
    zz, yy, xx = np.mgrid[za:zb + 1, ya:yb + 1, xa:xb + 1]
    m = ((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2 + ((zz - cz) / rz) ** 2 <= 1.0
    if keep is not None:
        m &= keep(xx, yy, zz)
    v.occ[za:zb + 1, ya:yb + 1, xa:xb + 1][m] = True
    v.rgb[za:zb + 1, ya:yb + 1, xa:xb + 1][m] = col


def paint(v: VoxelVolume, where, col):
    """Recolour occupied voxels where where(x, y, z) is True."""
    zz, yy, xx = np.mgrid[0:v.H, 0:v.L, 0:v.W]
    m = v.occ & where(xx, yy, zz)
    v.rgb[m] = col


def chain(v: VoxelVolume, pts, col_fn):
    """A soft tube through control points: ellipsoids (x, y, z, r) blended along the path."""
    for i in range(len(pts) - 1):
        a, b = np.array(pts[i], float), np.array(pts[i + 1], float)
        n = max(2, int(np.linalg.norm(b[:3] - a[:3]) * 2))
        for k in range(n + 1):
            t = k / n
            p = a + (b - a) * t
            ell(v, p[0], p[1], p[2], p[3], p[3], p[3], col_fn(i + t))


# ------------------------------------------------------------------ pose / composite
def _rx(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])


def _ry(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])


def _rz(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])


def affine(pivot, rot_deg=(0, 0, 0), trans=(0, 0, 0)) -> np.ndarray:
    """4x4: rotate about pivot (x then y then z, degrees), then translate."""
    R = _rz(math.radians(rot_deg[2])) @ _ry(math.radians(rot_deg[1])) @ _rx(math.radians(rot_deg[0]))
    M = np.eye(4)
    p = np.asarray(pivot, float)
    M[:3, :3] = R
    M[:3, 3] = p - R @ p + np.asarray(trans, float)
    return M


class Rig:
    """rig.json + part strips, read back exactly as the skill wrote them."""

    def __init__(self, rig_dir: Path):
        self.dir = Path(rig_dir)
        self.meta = json.loads((self.dir / "rig.json").read_text())
        b = self.meta["bounds"]
        self.W, self.L, self.H = b["w"], b["l"], b["h"]
        self.parts = {}
        for p in self.meta["parts"]:
            strip = np.array(Image.open(self.dir / p["slices"]).convert("RGBA"))
            w, l, h = p["w"], p["l"], p["h"]
            assert strip.shape[1] == w * h and strip.shape[0] == l, (p["name"], strip.shape)  # skill: validate strip
            vol = np.stack([strip[:, i * w:(i + 1) * w] for i in range(h)])  # [h, l, w, 4]
            self.parts[p["name"]] = dict(p, vol=vol)
        self.order = [p["name"] for p in self.meta["parts"]]
        self.extra = self.meta.get("v4", {})
        self.parent = self.extra.get("parent", {})

    def world_matrix(self, name, pose):
        M = np.eye(4)
        chain_ = []
        n = name
        while n is not None:
            chain_.append(n)
            n = self.parent.get(n)
        for n in reversed(chain_):
            pr = self.parts[n]
            rot, tr = pose.get(n, ((0, 0, 0), (0, 0, 0)))
            M = M @ affine(pr["pivot"], rot, tr)
        return M

    def compose(self, pose: dict, hide=()):
        """Pose every part about its hinge and merge into one [H, L, W, 4] volume + part-id volume."""
        H, L, W = self.H, self.L, self.W
        out = np.zeros((H, L, W, 4), np.uint8)
        pid = np.zeros((H, L, W), np.uint8)
        for k, name in enumerate(self.order):
            if name in hide:
                continue
            pr = self.parts[name]
            vol = pr["vol"]
            off = np.array(pr["offset"])
            M = self.world_matrix(name, pose)
            h, l, w = vol.shape[:3]
            corners = np.array([[x, y, z, 1] for x in (0, w) for y in (0, l) for z in (0, h)], float)
            corners[:, :3] += off - 0.5
            wc = (M @ corners.T).T[:, :3]
            lo = np.maximum(np.floor(wc.min(0)) - 1, 0).astype(int)
            hi = np.minimum(np.ceil(wc.max(0)) + 1, [W - 1, L - 1, H - 1]).astype(int)
            if (hi < lo).any():
                continue
            zz, yy, xx = np.mgrid[lo[2]:hi[2] + 1, lo[1]:hi[1] + 1, lo[0]:hi[0] + 1]
            P = np.stack([xx.ravel(), yy.ravel(), zz.ravel(), np.ones(xx.size)])
            Q = (np.linalg.inv(M) @ P)[:3]
            sx = np.rint(Q[0] - off[0]).astype(int)
            sy = np.rint(Q[1] - off[1]).astype(int)
            sz = np.rint(Q[2] - off[2]).astype(int)
            ok = (sx >= 0) & (sx < w) & (sy >= 0) & (sy < l) & (sz >= 0) & (sz < h)
            src = np.zeros((xx.size, 4), np.uint8)
            src[ok] = vol[sz[ok], sy[ok], sx[ok]]
            hit = src[:, 3] > 0
            dz, dy, dx = zz.ravel()[hit], yy.ravel()[hit], xx.ravel()[hit]
            out[dz, dy, dx] = src[hit]
            pid[dz, dy, dx] = k + 1
        return out, pid


# ------------------------------------------------------------------ shading
def _blur(a, r=2):
    k = 2 * r + 1
    for ax in range(3):
        p = np.pad(a, [(r, r) if i == ax else (0, 0) for i in range(3)])
        c = np.cumsum(p, axis=ax, dtype=np.float32)
        c = np.concatenate([np.zeros_like(np.take(c, [0], axis=ax)), c], axis=ax)
        a = (np.take(c, range(k, c.shape[ax]), axis=ax) - np.take(c, range(0, c.shape[ax] - k), axis=ax)) / k
    return a


def normals(occ: np.ndarray, r=2):
    f = _blur(_blur(occ.astype(np.float32), r), 1)
    gz, gy, gx = np.gradient(f)
    n = -np.stack([gx, gy, gz], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-6
    return n


def light_vec(angle_deg: float) -> np.ndarray:
    """Screen-space light (upper-left, a little toward the camera, from above) -> object space."""
    Lx, Ly, Lz = -0.62, 0.22, 0.75   # screen: x right, y toward camera (down the screen), z up
    a = math.radians(angle_deg)
    c, s = math.cos(a), math.sin(a)
    v = np.array([Lx * c + Ly * s, -Lx * s + Ly * c, Lz])
    return v / np.linalg.norm(v)


BANDS = (0.62, 0.08, -0.42)  # n.L thresholds: +1 tone / 0 / -1 / -2


def shade(vol: np.ndarray, angle_deg: float, pid=None, normal_r=2, own_normals=None) -> np.ndarray:
    """Move each voxel along its own palette ramp by a banded Lambert term. Unknown colours stay."""
    occ = vol[..., 3] > 0
    if own_normals is None:
        # normals per part (so an arm doesn't melt into the body), falling back to the union
        n = np.zeros(occ.shape + (3,), np.float32)
        if pid is not None:
            for k in np.unique(pid[occ]):
                m = pid == k
                nk = normals(m, normal_r)
                n[m] = nk[m]
        else:
            n = normals(occ, normal_r)
    else:
        n = own_normals
    d = n @ light_vec(angle_deg)
    delta = np.select([d > BANDS[0], d > BANDS[1], d > BANDS[2]], [1, 0, -1], -2)
    out = vol.copy()
    zs, ys, xs = np.nonzero(occ)
    cols = vol[zs, ys, xs, :3]
    keys = cols[:, 0].astype(np.int64) << 16 | cols[:, 1].astype(np.int64) << 8 | cols[:, 2]
    for key in np.unique(keys):
        c = ((key >> 16) & 255, (key >> 8) & 255, key & 255)
        if c not in LOOKUP:
            continue
        ramp, i = LOOKUP[c]
        r = RAMPS[ramp]
        sel = keys == key
        t = np.clip(i + delta[zs[sel], ys[sel], xs[sel]], 0, len(r) - 1)
        out[zs[sel], ys[sel], xs[sel], :3] = np.array(r)[t]
    return out


# ------------------------------------------------------------------ render
def canvas_geom(shape):
    """The exact canvas geometry render_stack_image uses (so we can project 3D anchors)."""
    n, h, w = shape[:3]
    diag = int(math.ceil(math.hypot(w, h))) + 8
    lift_max = int(math.ceil((n - 1) * SPACING))
    cw = diag + 12
    ch = int(math.ceil(diag * SQUASH)) + lift_max + 16
    cx = cw // 2
    base_y = ch - int(math.ceil(diag * SQUASH / 2)) - 6
    return cw, ch, cx, base_y


def project(shape, angle_deg, x, y, z):
    """Voxel (x, y, z) -> screen pixel in render_stack_image's canvas."""
    n, h, w = shape[:3]
    _, _, cx, base_y = canvas_geom(shape)
    a = math.radians(angle_deg)
    c, s = math.cos(a), math.sin(a)
    u, v = x - (w - 1) * 0.5, y - (h - 1) * 0.5
    dx, dy = u * c - v * s, u * s + v * c
    return cx + dx, base_y - round(z * SPACING) + dy * SQUASH


def render(vol: np.ndarray, pid: np.ndarray, angle_deg: float):
    """Skill renderer twice: colour pass, and an id/z pass (R = part id, G = z) for inner lines."""
    img = np.array(render_stack_image(vol, angle_deg, squash=SQUASH, spacing=SPACING, shadow=False, outline=False))
    idv = np.zeros(vol.shape, np.uint8)
    occ = vol[..., 3] > 0
    idv[..., 0] = pid
    idv[..., 1] = np.arange(vol.shape[0], dtype=np.uint8)[:, None, None]
    idv[..., 3] = np.where(occ, 255, 0)
    ids = np.array(render_stack_image(idv, angle_deg, squash=SQUASH, spacing=SPACING, shadow=False, outline=False))
    return img, ids


def inner_lines(img: np.ndarray, ids: np.ndarray, shape, angle_deg, min_gap=2.6, skip_pairs=()):
    """Darken the BACK part's pixels where a nearer part overlaps it (depth jump >= min_gap)."""
    _, _, cx, base_y = canvas_geom(shape)
    a = ids[..., 3] > 0
    z = ids[..., 1].astype(np.float32)
    part = ids[..., 0].astype(np.int32)
    Y = np.arange(img.shape[0], dtype=np.float32)[:, None]
    dy = (Y - base_y + np.rint(z * SPACING)) / SQUASH
    depth = dy * SPACING + z * SQUASH
    out = img.copy()
    line = np.zeros(a.shape, bool)
    for oy, ox in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        nb_a = np.roll(np.roll(a, oy, 0), ox, 1)
        nb_d = np.roll(np.roll(depth, oy, 0), ox, 1)
        nb_p = np.roll(np.roll(part, oy, 0), ox, 1)
        m = a & nb_a & (nb_p != part) & (nb_d - depth >= min_gap)
        for p, q in skip_pairs:
            m &= ~(((part == p) & (nb_p == q)) | ((part == q) & (nb_p == p)))
        line |= m
    ys, xs = np.nonzero(line)
    for y, x in zip(ys, xs):
        c = tuple(int(v) for v in img[y, x, :3])
        if c in LOOKUP:
            ramp, i = LOOKUP[c]
            out[y, x, :3] = RAMPS[ramp][0] if i > 0 else INK
        else:
            out[y, x, :3] = INK
    return out


def outline(img: np.ndarray, col=INK) -> np.ndarray:
    """One 1 art-px outline around the finished silhouette (traced once, never per slice)."""
    a = img[..., 3] > 0
    p = np.pad(a, 1)
    ring = ~a & (p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:])
    out = img.copy()
    out[ring] = (*col, 255)
    return out


def up(img, k):
    im = img if isinstance(img, Image.Image) else Image.fromarray(img)
    return im.resize((im.width * k, im.height * k), Image.NEAREST)


class Timer:
    def __init__(self):
        self.t = time.time()

    def __call__(self):
        return f"{time.time() - self.t:.1f}s"
