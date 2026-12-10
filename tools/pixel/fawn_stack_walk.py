"""Experiment: can the *stacked* fawn walk?

Follows the skill's rule for living creatures ("multi-frame articulated 3D animation strips"):
re-sculpt the fawn per walk phase with its four legs swung about the hips, export every frame
with the skill's `articulate.export_part` (identical W x L x H so the pivot never shifts),
then render each strip with the skill's `render_stack_image` at a 3/4 angle and side angle.

Output: docs/pixel-forest/assets/stack_walk/fawn_walk_fN_slices.png, rig.json,
        fawn_stack_walk_{side,34}.gif and a contact sheet, for DECISIONS.md.
"""
from __future__ import annotations

import math
import os
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.expanduser("~/.claude/skills/sprite-stacking/scripts"))
sys.path.insert(0, str(Path(__file__).parent))
from articulate import export_part, write_rig_manifest  # noqa: E402
from views_to_slices import render_stack_image  # noqa: E402
from models import fawn  # noqa: E402
from palette import FUR, HOOF  # noqa: E402
from render_dirs import warm_outline  # noqa: E402

N = 6


def frame(phase: float):
    v = fawn()
    cx = (v.W - 1) / 2
    # remove the straight legs below the haunches, then rebuild them swung about the hips
    for lx in (cx - 4, cx + 4):
        for ly in (12.5, 28.5):
            v.box(lx - 1.5, lx + 1.5, ly - 1.5, ly + 1.5, 0, 13, fill=False)
    for (lx, ly, ph) in [(cx - 4, 28.5, 0), (cx + 4, 28.5, 0.5), (cx - 4, 12.5, 0.5), (cx + 4, 12.5, 0)]:
        a = math.radians(26 * math.sin(2 * math.pi * (phase + ph)))
        hip = (lx, ly, 14)
        foot = (lx, ly + math.sin(a) * 13, 14 - math.cos(a) * 13)
        v.tube(hip, foot, 1.5, FUR[1])
        v.box(foot[0] - 1.5, foot[0] + 1.5, foot[1] - 1.5, foot[1] + 1.5, foot[2] - 1, foot[2] + 1, HOOF)
    return v


def main() -> None:
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    metas, side, q34 = [], [], []
    for i in range(N):
        v = frame(i / N)
        # export_part trims to the occupied box and records its offset in rig.json; the renders
        # below use the full, identical W x L x H canvas so the pivot never shifts between frames
        meta = export_part(v, out, f"fawn_walk_f{i}", pivot=((v.W - 1) / 2, (v.L - 1) / 2, 0),
                           export_emissive=False, export_materials=False)
        metas.append(meta)
        vol = v.to_rgba_volume()
        zs = np.nonzero(v.occ.any((1, 2)))[0]
        vol = vol[: zs.max() + 1]
        for deg, acc in ((90, side), (300, q34)):
            im = warm_outline(render_stack_image(vol, deg, squash=0.75, spacing=1.0, shadow=False, outline=False))
            bg = Image.new("RGBA", im.size, (246, 240, 226, 255)); bg.alpha_composite(im)
            acc.append(bg.convert("RGB").resize((im.width * 4, im.height * 4), Image.NEAREST))
    write_rig_manifest(out, metas, (fawn().W, fawn().L, fawn().H))
    for name, frames in (("side", side), ("34", q34)):
        frames[0].save(out / f"fawn_stack_walk_{name}.gif", save_all=True, append_images=frames[1:], duration=110, loop=0)
    w, h = side[0].size
    sheet = Image.new("RGB", (w * N, h * 2), (246, 240, 226))
    for i in range(N):
        sheet.paste(side[i], (i * w, 0)); sheet.paste(q34[i], (i * w, h))
    sheet.save(out / "fawn_stack_walk_sheet.png")
    print(f"{N} articulated walk strips -> {out}; sheet {sheet.size}")


if __name__ == "__main__":
    main()
