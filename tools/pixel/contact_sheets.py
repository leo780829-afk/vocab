"""Labelled contact sheets for review: fawn animations (frame-based) and 16-direction stack renders.

usage: python3 contact_sheets.py ASSETS_DIR OUT_DIR
  ASSETS_DIR = docs/pixel-forest/assets (expects fawn/frames/*.png and dirs/<name>/*.png)
"""
from __future__ import annotations

import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

BG = (246, 240, 226, 255)
INK = (90, 56, 46, 255)


def font(size):
    for p in ("/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"):
        try:
            return ImageFont.truetype(p, size)
        except OSError:
            pass
    return ImageFont.load_default()


def grid(rows, scale, title, out: Path):
    """rows = [(label, [PIL frames])]; all frames of a row share a size."""
    f_t, f_l = font(34), font(22)
    pad, lab_w, head = 16, 230, 70
    cw = max(fr.width for _, frs in rows for fr in frs) * scale
    W = lab_w + pad + max(len(frs) for _, frs in rows) * (cw + pad) + pad
    hs = [max(fr.height for fr in frs) * scale + 34 for _, frs in rows]
    H = head + sum(hs) + pad * (len(rows) + 1)
    im = Image.new("RGBA", (W, H), BG)
    d = ImageDraw.Draw(im)
    d.text((pad, 16), title, fill=INK, font=f_t)
    y = head + pad
    for (label, frs), rh in zip(rows, hs):
        d.text((pad, y + rh // 2 - 14), label, fill=INK, font=f_l)
        x = lab_w + pad
        for i, fr in enumerate(frs):
            big = fr.resize((fr.width * scale, fr.height * scale), Image.NEAREST)
            d.rectangle([x - 1, y - 1, x + cw, y + rh - 34], outline=(222, 208, 186, 255))
            im.alpha_composite(big, (x + (cw - big.width) // 2, y + (rh - 34 - big.height)))
            d.text((x + 4, y + rh - 30), str(i), fill=INK, font=f_l)
            x += cw + pad
        y += rh + pad
    im.convert("RGB").save(out)
    print(out, im.size)


def main():
    a, out = Path(sys.argv[1]), Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    fr = a / "fawn" / "frames"
    rows = []
    for name, n, ms in (("idle", 6, 160), ("walk", 8, 90), ("celebrate", 8, 110)):
        rows.append((f"{name}\n{n} frames, {ms} ms", [Image.open(fr / f"fawn_{name}_{i:02d}.png").convert("RGBA") for i in range(n)]))
    grid(rows, 3, "小鹿 fawn — hand-authored frame animation (88x88 art px per frame, shown 3x)", out / "contact_fawn_animations.png")

    rows = []
    for name in ("fawn", "tree", "pine", "mushroom", "stump", "lantern", "signpost", "flag"):
        frames = sorted((a / "dirs" / name).glob(f"{name}_dir*.png"))
        rows.append((f"{name}\n(stack)", [Image.open(p).convert("RGBA") for p in frames]))
    grid(rows, 2, "Sprite-stacking: 16 directions (22.5° steps) rendered from the carved slice strips (shown 2x)", out / "contact_16_directions.png")


if __name__ == "__main__":
    main()
