"""Celebrate effects (2D pixel stamps in the shared palette) + label font helper."""
from __future__ import annotations

from PIL import ImageFont

from palette4 import R, WHITE, INK

SPARK = ["...y...", "...Y...", "..YWY..", "yYWWWYy", "..YWY..", "...Y...", "...y..."]
SPARK_S = [".Y.", "YWY", ".Y."]
HEART = [".pp.pp.", "pPPpPPp", "pPWPPPp", ".pPPPp.", "..pPp..", "...p..."]
COL = {"Y": R("yellow", 2), "y": R("yellow", 0), "W": WHITE, "P": R("pink", 2), "p": R("pink", 0)}

# per celebrate frame: (glyph, dx, dy) relative to the frame's head anchor
PLAN = {
    0: [],
    1: [("S", -20, -14)],
    2: [("L", -22, -18), ("S", 17, -10)],
    3: [("L", 16, -20), ("H", -24, -6), ("S", -14, -26)],
    4: [("L", -24, -16), ("H", 18, -12), ("S", 10, -28)],
    5: [("S", 20, -18), ("H", -22, -20)],
    6: [("L", 18, -14)],
    7: [("S", -18, -12)],
}


def draw(img, frame, ax, ay):
    for key, dx, dy in PLAN.get(frame, []):
        g = {"L": SPARK, "S": SPARK_S, "H": HEART}[key]
        for r, row in enumerate(g):
            for c, ch in enumerate(row):
                if ch == ".":
                    continue
                y, x = ay + dy + r, ax + dx + c
                if 0 <= y < img.shape[0] and 0 <= x < img.shape[1] and img[y, x, 3] == 0:
                    img[y, x, :3] = COL[ch]
                    img[y, x, 3] = 255


def font(size, bold=True):
    for p, idx in (("/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc", 3),
                   ("/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc", 3)):
        try:
            return ImageFont.truetype(p, size, index=idx)
        except OSError:
            continue
    return ImageFont.load_default()


INK_RGBA = (*INK, 255)
