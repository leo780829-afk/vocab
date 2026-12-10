"""Step 3 of the sprite-stacking skill: render 16 directions (22.5 deg steps) from a carved
slice strip, using the skill's own renderer (`views_to_slices.render_stack_image`: symmetric
(w-1)/2 rotation centres, squash 0.75, spacing 1.0, nearest sampling). The single outer
outline is traced once on the finished 1x image, in dark warm brown instead of the skill's
default cool ink, then everything is upscaled with NEAREST.

usage: python3 render_dirs.py STACK_DIR OUT_DIR name [name ...]
  reads  STACK_DIR/<name>_slices.png and the slice count from STACK_DIR/carve.log
  writes OUT_DIR/<name>/<name>_dirNN_DDDdeg.png (native 1x), OUT_DIR/<name>_16dir_sheet.png (4x),
         OUT_DIR/<name>_16dir_native.png (1x strip), OUT_DIR/<name>_turntable.gif
"""
from __future__ import annotations

import os
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.expanduser("~/.claude/skills/sprite-stacking/scripts"))
from views_to_slices import render_stack_image  # noqa: E402

sys.path.insert(0, str(Path(__file__).parent))
from palette import OUTLINE  # noqa: E402

SCALE = 4


def load_strip(stack_dir: Path, name: str) -> np.ndarray:
    log = (stack_dir / "carve.log").read_text()
    m = re.search(rf"(\d+) slices of (\d+) x (\d+) px -> \S*/{name}_slices\.png", log)
    if not m:
        raise SystemExit(f"no carve.log entry for {name}")
    n, w, h = map(int, m.groups())
    strip = np.array(Image.open(stack_dir / f"{name}_slices.png").convert("RGBA"))
    assert strip.shape[1] == n * w and strip.shape[0] == h, "strip size != carve.log (sliced mid-frame?)"
    return np.stack([strip[:, z * w:(z + 1) * w] for z in range(n)])


def warm_outline(img: Image.Image) -> Image.Image:
    a = np.array(img)
    alpha = a[..., 3] > 0
    p = np.pad(alpha, 1)
    ring = ~alpha & (p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:])
    a[ring] = (*OUTLINE, 255)
    return Image.fromarray(a)


def render(vol: np.ndarray, deg: float) -> Image.Image:
    return warm_outline(render_stack_image(vol, deg, squash=0.75, spacing=1.0, shadow=False, outline=False))


def main() -> None:
    stack_dir, out_dir = Path(sys.argv[1]), Path(sys.argv[2])
    for name in sys.argv[3:]:
        vol = load_strip(stack_dir, name)
        d = out_dir / name
        d.mkdir(parents=True, exist_ok=True)
        frames = []
        for i in range(16):
            deg = i * 22.5
            im = render(vol, deg)
            im.save(d / f"{name}_dir{i:02d}_{int(round(deg * 10)):04d}ddeg.png")
            frames.append(im)
        fw, fh = frames[0].size
        native = Image.new("RGBA", (fw * 16, fh))
        for i, f in enumerate(frames):
            native.paste(f, (i * fw, 0))
        native.save(out_dir / f"{name}_16dir_native.png")

        # labelled 4x4 contact sheet at 4x
        pad, lab = 8, 18
        sheet = Image.new("RGBA", (4 * (fw * SCALE + pad) + pad, 4 * (fh * SCALE + pad + lab) + pad), (246, 240, 226, 255))
        dr = ImageDraw.Draw(sheet)
        for i, f in enumerate(frames):
            cx, cy = i % 4, i // 4
            x = pad + cx * (fw * SCALE + pad)
            y = pad + cy * (fh * SCALE + pad + lab)
            dr.text((x + 2, y), f"{i * 22.5:g} deg", fill=(110, 70, 58, 255))
            big = f.resize((fw * SCALE, fh * SCALE), Image.NEAREST)
            sheet.paste(big, (x, y + lab), big)
        sheet.save(out_dir / f"{name}_16dir_sheet.png")

        # smooth 64-step turntable GIF for the docs
        gif = []
        for i in range(64):
            f = render(vol, i * 360 / 64)
            bg = Image.new("RGBA", f.size, (246, 240, 226, 255))
            bg.alpha_composite(f)
            gif.append(bg.convert("RGB").resize((fw * 3, fh * 3), Image.NEAREST))
        gif[0].save(out_dir / f"{name}_turntable.gif", save_all=True, append_images=gif[1:], duration=60, loop=0)
        print(f"{name}: {vol.shape[0]} slices {vol.shape[2]}x{vol.shape[1]} -> 16 frames of {fw}x{fh} px in {d}")


if __name__ == "__main__":
    main()
