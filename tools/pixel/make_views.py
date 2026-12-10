"""Step 1 of the sprite-stacking skill, path (c): draw the four orthographic views
(TOP, SIDE, FRONT, BACK) as native pixel art and lay them out in one 1x4 row on flat
white, upscaled 8x with NEAREST and >= 40 px gaps.

The views are drawn by orthographic projection of the voxel sculpts in models.py, so
length / width / height agree pixel for pixel across all four (the skill's proportion
gate). Each view gets a 1px dark warm-brown outline drawn *inside* its silhouette, so the
slicer's outline stripping returns exactly the sculpt's footprint.

usage: python3 make_views.py OUT_DIR [name ...]
writes OUT_DIR/<name>_views.png  and prints the SIDE native height (= --slices)
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from PIL import Image

from models import MODELS
from palette import OUTLINE

SCALE = 8
GAP = 48  # px between views at 8x (skill: at least 40)


def project(v):
    occ, rgb = v.occ, v.rgb  # [H, L, W]
    H, L, W = occ.shape

    # TOP: looking down, rows = y (front at the bottom), cols = x
    top = np.zeros((L, W, 4), np.uint8)
    zi = (H - 1) - occ[::-1].argmax(0)  # topmost z per (y, x)
    hit = occ.any(0)
    yy, xx = np.nonzero(hit)
    top[yy, xx, :3] = rgb[zi[yy, xx], yy, xx]
    top[yy, xx, 3] = 255

    # SIDE: viewed from -x, front (+y) pointing LEFT: col = L-1-y, row = H-1-z
    side = np.zeros((H, L, 4), np.uint8)
    xi = occ.argmax(2)  # nearest x per (z, y)
    hit = occ.any(2)
    zz, yy = np.nonzero(hit)
    side[H - 1 - zz, L - 1 - yy, :3] = rgb[zz, yy, xi[zz, yy]]
    side[H - 1 - zz, L - 1 - yy, 3] = 255

    # FRONT: looking at the nose (from +y), col = x (slicer reads front cols as x)
    front = np.zeros((H, W, 4), np.uint8)
    yi = (L - 1) - occ[:, ::-1, :].argmax(1)
    hit = occ.any(1)
    zz, xx = np.nonzero(hit)
    front[H - 1 - zz, xx, :3] = rgb[zz, yi[zz, xx], xx]
    front[H - 1 - zz, xx, 3] = 255

    # BACK: looking from -y; the slicer mirrors it back, so col = W-1-x
    back = np.zeros((H, W, 4), np.uint8)
    yi = occ.argmax(1)
    zz, xx = np.nonzero(hit)
    back[H - 1 - zz, W - 1 - xx, :3] = rgb[zz, yi[zz, xx], xx]
    back[H - 1 - zz, W - 1 - xx, 3] = 255
    return [top, side, front, back]


def inner_outline(view: np.ndarray) -> np.ndarray:
    m = view[..., 3] > 0
    p = np.pad(m, 1)
    inside = (p[:-2, 1:-1] & p[2:, 1:-1] & p[1:-1, :-2] & p[1:-1, 2:]
              & p[:-2, :-2] & p[:-2, 2:] & p[2:, :-2] & p[2:, 2:])
    edge = m & ~inside
    out = view.copy()
    out[edge, :3] = OUTLINE
    return out


def sheet(views: list[np.ndarray]) -> Image.Image:
    big = [Image.fromarray(inner_outline(v)).resize((v.shape[1] * SCALE, v.shape[0] * SCALE), Image.NEAREST) for v in views]
    w = sum(b.width for b in big) + GAP * (len(big) + 1)
    h = max(b.height for b in big) + GAP * 2
    out = Image.new("RGBA", (w, h), (255, 255, 255, 255))
    x = GAP
    for b in big:
        out.paste(b, (x, GAP + (h - 2 * GAP - b.height)), b)  # ground-aligned
        x += b.width + GAP
    return out.convert("RGB")


def main() -> None:
    out_dir = Path(sys.argv[1])
    out_dir.mkdir(parents=True, exist_ok=True)
    names = sys.argv[2:] or list(MODELS)
    for name in names:
        v = MODELS[name]()
        views = project(v)
        sheet(views).save(out_dir / f"{name}_views.png")
        zs = np.nonzero(v.occ.any((1, 2)))[0]
        h = int(zs.max() - zs.min() + 1)  # SIDE native height as cropped by the slicer
        print(f"{name}: L={v.L} W={v.W} H={h} -> {out_dir / (name + '_views.png')}  (--slices {h})")


if __name__ == "__main__":
    main()
