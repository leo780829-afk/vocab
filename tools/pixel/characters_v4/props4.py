"""Race props, re-sculpted in the ONE shared v4 palette (albedo only, no baked light) and carved
with the skill's views_to_slices.py, then rendered by exactly the same shader / camera /
outline as the characters (stack4).  Geometry follows tools/pixel/models.py (v1 props).

  sculpt (articulate.VoxelVolume)  ->  4-view sheet (tools/pixel/make_views.py)
  -> views_to_slices.py  (carved strip + check.png + viewer)  ->  stack4.shade + render_stack_image
"""
from __future__ import annotations

import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent))
import stack4  # noqa: E402
from stack4 import VoxelVolume, ell  # noqa: E402
from palette4 import R  # noqa: E402


def _c(v):
    return (v.W - 1) / 2


def tree():
    v = VoxelVolume(34, 34, 50)
    c = _c(v)
    v.cyl_z(c, c, 3.4, 0, 18, R("cocoa", 2))
    v.cyl_z(c, c, 4.6, 0, 2, R("cocoa", 2))
    for (dx, dy, dz, r) in [(0, 0, 32, 12), (-6, 3, 26, 8), (6, -3, 27, 8), (3, 6, 38, 8), (-3, -5, 40, 7), (0, 0, 44, 6)]:
        v.foliage_tuft(c + dx, c + dy, dz, r, r, r * 0.9, R("green", 2), R("green", 3), R("green", 1), seed=int(dx * 7 + dy * 3 + dz))
    for (x, y, z) in [(6, 15, 31), (26, 18, 30), (16, 5, 33), (17, 28, 29), (11, 21, 41)]:
        v.box(x - 0.5, x + 0.5, y - 0.5, y + 0.5, z, z + 1, R("pink", 2))   # blossoms
    return v


def pine():
    v = VoxelVolume(26, 26, 52)
    c = _c(v)
    v.cyl_z(c, c, 2.6, 0, 10, R("cocoa", 2))
    for (z0, z1, r0) in [(8, 22, 12), (19, 33, 9.5), (30, 43, 7), (40, 51, 4.5)]:
        for z in range(z0, z1 + 1):
            t = (z - z0) / max(1, z1 - z0)
            v.cyl_z(c, c, r0 * (1 - t) + 1.2, z, z, R("green", 1) if z == z0 else R("green", 2))
    return v


def mushroom():
    v = VoxelVolume(26, 26, 28)
    c = _c(v)
    v.cyl_z(c, c, 4.2, 0, 13, R("cream", 2))
    for z in range(11, 27):
        t = (z - 11) / 15
        r = 12.2 * math.sqrt(max(0.0, 1 - t * t * 0.95))
        v.cyl_z(c, c, r, z, z, R("red", 1) if z > 12 else R("cream", 1))
    for (a, rr, z) in [(0.3, 8, 20), (1.9, 8, 19), (3.4, 7, 21), (4.8, 8, 19), (0, 0, 26), (2.6, 4, 25), (5.4, 4, 25)]:
        x, y = c + math.cos(a) * rr, c + math.sin(a) * rr
        v.box(x - 1, x + 1, y - 1, y + 1, z - 1, z + 1, R("cream", 3))
    return v


def stump():
    v = VoxelVolume(26, 26, 16)
    c = _c(v)
    v.cyl_z(c, c, 10.5, 0, 2, R("cocoa", 2))
    v.cyl_z(c, c, 9.4, 3, 13, R("cocoa", 2))
    v.cyl_z(c, c, 9.4, 14, 14, R("sand", 2))
    for r in (2.5, 5.5, 8.0):
        v.cyl_z(c, c, r + 0.7, 14, 14, R("sand", 1), r_in=r)
    v.box(c + 3, c + 4, c - 1, c, 15, 15, R("green", 3))
    return v


def lantern():
    v = VoxelVolume(18, 18, 42)
    c = _c(v)
    v.box(c - 4, c + 4, c - 4, c + 4, 0, 2, R("grey", 1))
    v.box(c - 1, c + 1, c - 1, c + 1, 3, 26, R("sand", 1))
    v.box(c - 4, c + 4, c - 4, c + 4, 27, 28, R("grey", 1))
    v.box(c - 3.5, c + 3.5, c - 3.5, c + 3.5, 29, 35, R("yellow", 3))
    for sx in (-1, 1):
        for sy in (-1, 1):
            v.box(c + sx * 3.5 - 0.5, c + sx * 3.5 + 0.5, c + sy * 3.5 - 0.5, c + sy * 3.5 + 0.5, 29, 35, R("grey", 0))
    for z, r in ((36, 5), (37, 4), (38, 3), (39, 2)):
        v.box(c - r, c + r, c - r, c + r, z, z, R("grey", 1))
    v.box(c - 0.5, c + 0.5, c - 0.5, c + 0.5, 40, 41, R("grey", 1))
    return v


def signpost():
    v = VoxelVolume(26, 10, 34)
    c = _c(v)
    v.box(c - 1, c + 1, 3.5, 5.5, 0, 30, R("sand", 1))
    v.box(3, 22, 3, 6, 21, 28, R("sand", 2))
    v.box(23, 23, 3.5, 5.5, 22, 27, R("sand", 2))
    v.box(24, 24, 4, 5, 24, 25, R("sand", 2))
    v.box(6, 19, 6, 6, 24, 25, R("cocoa", 2))
    v.box(6, 19, 3, 3, 24, 25, R("cocoa", 2))
    return v


def flag():
    v = VoxelVolume(32, 32, 44)
    c = _c(v)
    v.cyl_z(c, c, 4.2, 0, 1, R("sand", 1))
    v.box(c - 1, c + 1, c - 1, c + 1, 2, 42, R("sand", 2))
    v.box(c - 1, c + 1, c - 1, c + 1, 43, 43, R("yellow", 2))
    for z in range(30, 42):
        t = (z - 30) / 11
        length = round(13 * (1 - abs(t - 0.5) * 1.4))
        v.box(c + 2, c + 1 + max(2, length), c - 0.5, c + 0.5, z, z, R("red", 2) if (z // 2) % 2 else R("cream", 3))
    return v


def bush():
    v = VoxelVolume(30, 22, 16)
    c = _c(v)
    for (dx, dy, dz, r, s) in [(0, 0, 7, 8, 1), (-7, 1, 5, 6, 2), (7, -1, 5, 6, 3), (-2, 3, 10, 5, 4), (3, -2, 11, 5, 5)]:
        v.foliage_tuft(c + dx, 10.5 + dy, dz, r, r * 0.8, r * 0.85, R("green", 2), R("green", 3), R("green", 1), seed=s)
    for (x, y, z) in [(8, 12, 9), (20, 9, 10), (14, 15, 13)]:
        v.box(x, x + 1, y, y + 1, z, z, R("cream", 3))
    return v


MODELS = {"tree": tree, "pine": pine, "mushroom": mushroom, "stump": stump, "lantern": lantern,
          "signpost": signpost, "flag": flag, "bush": bush}
ROUND = {"tree", "pine", "mushroom", "stump"}


def carve_all(out_dir: Path, run):
    """Sculpt -> 4-view sheet -> views_to_slices.py (logged via run)."""
    from make_views import project, sheet
    out_dir.mkdir(parents=True, exist_ok=True)
    stack4.log("## props: sculpt (VoxelVolume, shared palette, albedo only) -> 4-view sheet -> views_to_slices.py carve")
    for name, fn in MODELS.items():
        v = fn()
        sheet(project(v)).save(out_dir / f"{name}_views.png")
        zs = np.nonzero(v.occ.any((1, 2)))[0]
        n = int(zs.max() - zs.min() + 1)
        cmd = ["python3", f"{stack4.SKILL}/views_to_slices.py", out_dir / f"{name}_views.png", out_dir / f"{name}_slices.png",
               "--slices", str(n), "--top-nose", "down", "--colours", "0", "--shade", "0",
               "--preview", out_dir / f"{name}_check.png", "--html", out_dir / f"{name}_viewer.html"]
        if name in ROUND:
            cmd.append("--round")
        run(cmd)


def load_strip(path: Path, n: int | None = None):
    strip = np.array(Image.open(path).convert("RGBA"))
    h = strip.shape[0]
    count = strip.shape[1] // h if n is None else n
    # carved strips: square-ish slices are not guaranteed, so read W from the views (L=rows)
    return strip, count


def load_vol(out_dir: Path, name: str):
    """Rebuild [n, L, W, 4] from a carved strip; slice width = strip width / count (count from the log line)."""
    v = MODELS[name]()
    occ_z = np.nonzero(v.occ.any((1, 2)))[0]
    n = int(occ_z.max() - occ_z.min() + 1)
    strip = np.array(Image.open(out_dir / f"{name}_slices.png").convert("RGBA"))
    assert strip.shape[1] % n == 0, (name, strip.shape, n)   # skill: validate the strip at load time
    w = strip.shape[1] // n
    vol = np.stack([strip[:, i * w:(i + 1) * w] for i in range(n)])
    # the view sheets' 1px outline (make_views.OUTLINE) is stripped by the slicer; a few
    # corner pixels survive as voxels - give them their neighbour's palette colour
    from palette4 import LOOKUP
    for _ in range(4):
        bad = (vol[..., 3] > 0) & ~np.array([[[tuple(c) in LOOKUP for c in row] for row in sl] for sl in vol[..., :3].tolist()])
        if not bad.any():
            break
        for z, y, x in zip(*np.nonzero(bad)):
            for dz, dy, dx in ((0, 0, 1), (0, 0, -1), (0, 1, 0), (0, -1, 0), (1, 0, 0), (-1, 0, 0)):
                zz, yy, xx = z + dz, y + dy, x + dx
                if 0 <= zz < vol.shape[0] and 0 <= yy < vol.shape[1] and 0 <= xx < vol.shape[2] and vol[zz, yy, xx, 3] and not bad[zz, yy, xx]:
                    vol[z, y, x] = vol[zz, yy, xx]
                    break
    return vol


def render_prop(vol, angle):
    """Same pipeline as the characters: palette shading -> render_stack_image -> one ink outline.
    Returns (RGBA, (ground_x, ground_y))."""
    sv = stack4.shade(vol, angle, None)
    img = np.array(stack4.render_stack_image(sv, angle, squash=stack4.SQUASH, spacing=stack4.SPACING, shadow=False, outline=False))
    img = stack4.outline(img)
    cw, ch, cx, base_y = stack4.canvas_geom(sv.shape)
    ys, xs = np.nonzero(img[..., 3])
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    return img[y0:y1, x0:x1], (cx - x0, base_y - y0)
