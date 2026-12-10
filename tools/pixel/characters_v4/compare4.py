"""contact_sheet(.png/_third), comparison_v3_vs_v4(.png), comparison_mock_v3_v4(.png).
Reads the v4 sheets just built and v3's committed sheets/screenshot (v3 is not modified)."""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from stack4 import ROOT  # noqa: E402
import fx4  # noqa: E402
from palette4 import INK, R  # noqa: E402

NAMES = ["fawn", "fox", "squirrel", "bunny", "bluetit"]
ZH = {"fawn": "小鹿", "fox": "小狐狸", "squirrel": "小松鼠", "bunny": "小兔", "bluetit": "藍山雀"}
DOCS = ROOT / "docs/pixel-forest/assets/characters_v4"
PUB4 = ROOT / "public/art/pixel/characters_v4"
PUB3 = ROOT / "public/art/pixel/characters_v3"
GRASS = (*R("green", 3), 255)
LIGHT = (255, 246, 226, 255)
FW, FH = 88, 112
DIRS = ["S", "SE", "E", "NE", "N", "NW", "W", "SW"]


def frame4(name, anim_row, d, col):
    sh = Image.open(PUB4 / f"{name}_sheet.png").convert("RGBA")
    r = anim_row * 8 + DIRS.index(d)
    return sh.crop((col * FW, r * FH, (col + 1) * FW, (r + 1) * FH))


def frame3(name, anim_row, d, col):
    sh = Image.open(PUB3 / f"{name}_sheet.png").convert("RGBA")
    r = anim_row * 8 + DIRS.index(d)
    return sh.crop((col * 224, r * 272, (col + 1) * 224, (r + 1) * 272))


def up(im, k):
    return im.resize((im.width * k, im.height * k), Image.NEAREST)


def tile(im, bg):
    b = Image.new("RGBA", im.size, bg)
    b.alpha_composite(im)
    return b


def contact():
    poses = [("SE 站立", 0, "SE", 0), ("SE 走路", 1, "SE", 2), ("S 正面", 0, "S", 0), ("SE 慶祝", 2, "SE", 3)]
    K = 3
    cw = FW * K * len(poses)
    lab = 70
    zoomK = 12   # 4x the in-game 3x
    crop = (14, 14, 74, 110)  # art px crop for the zoom row
    zw, zh = (crop[2] - crop[0]) * zoomK, (crop[3] - crop[1]) * zoomK
    W = 40 + len(NAMES) * max(cw, zw) + 20
    H = 90 + lab + FH * K * 2 + 40 + zh + 30
    out = Image.new("RGBA", (W, H), LIGHT)
    d = ImageDraw.Draw(out)
    d.text((20, 14), "v4 Q版 sprite-stacked forest friends — row 1: in-game size on grass (1 art px = 3 screen px @1080p) · "
           "row 2: same on cream · row 3: 4× in-game (SE)", fill=INK, font=fx4.font(26))
    colw = max(cw, zw) + 0
    for i, n in enumerate(NAMES):
        x0 = 30 + i * colw
        d.text((x0 + 10, 64), f"{ZH[n]}  {n}", fill=INK, font=fx4.font(44))
        for j, (lbl, a, dr, c) in enumerate(poses):
            f = frame4(n, a, dr, c)
            out.paste(up(tile(f, GRASS), K), (x0 + j * FW * K, 90 + lab))
            out.paste(up(tile(f, LIGHT), K), (x0 + j * FW * K, 90 + lab + FH * K))
            d.text((x0 + j * FW * K + 8, 90 + lab - 26), lbl, fill=INK, font=fx4.font(20))
        z = up(tile(frame4(n, 0, "SE", 0).crop(crop), GRASS), zoomK)
        out.paste(z, (x0, 90 + lab + FH * K * 2 + 40))
    out.save(DOCS / "contact_sheet.png")
    # 1/3 size = 1 screen px per art px (what a back-row student sees at 1/3 distance scale)
    third = out.resize((out.width // 3, out.height // 3), Image.NEAREST)
    small = Image.new("RGBA", (len(NAMES) * FW * 4 + 40, FH * 2 + 70), LIGHT)
    ds = ImageDraw.Draw(small)
    ds.text((10, 6), "v4 at 1/3 in-game size (art 1×): SE idle / SE walk on grass and on cream", fill=INK, font=fx4.font(16))
    for i, n in enumerate(NAMES):
        for j, (a, c) in enumerate(((0, 0), (1, 2))):
            f = frame4(n, a, "SE", c)
            small.paste(tile(f, GRASS), (20 + i * FW * 4 + j * FW * 2, 40))
            small.paste(tile(f, LIGHT), (20 + i * FW * 4 + j * FW * 2, 40 + FH))
    small.save(DOCS / "contact_sheet_third.png")
    return third


def comparison():
    """Same five, v3 at its in-game size (1x of its 2x-density sheet) vs v4 at in-game 3x; plus 1/3."""
    pad, lab = 30, 60
    v3 = [frame3(n, 0, "SE", 0) for n in NAMES]
    v4 = [up(frame4(n, 0, "SE", 0), 3) for n in NAMES]
    cw = max(v3[0].width, v4[0].width)
    W = 200 + len(NAMES) * cw + pad
    H = lab + (v3[0].height + v4[0].height) + 3 * pad + 40 + (v3[0].height + v4[0].height) // 3 + 60
    out = Image.new("RGBA", (W, H), LIGHT)
    d = ImageDraw.Draw(out)
    d.text((20, 12), "v3 (watercolour storybook, custom 3D raycaster) vs v4 (Q版 chibi, skill sprite stacks) — SE, in-game size at 1080p",
           fill=INK, font=fx4.font(24))
    y = lab
    for label, row in (("v3", v3), ("v4", v4)):
        d.text((20, y + row[0].height // 2 - 20), label, fill=INK, font=fx4.font(40))
        for i, im in enumerate(row):
            x = 200 + i * cw + (cw - im.width) // 2
            out.paste(tile(im, GRASS), (x, y + (v4[0].height - im.height if label == "v3" and im.height < v4[0].height else 0)))
            if label == "v3":
                d.text((200 + i * cw + 10, y - 2), ZH[NAMES[i]], fill=INK, font=fx4.font(26))
        y += max(r.height for r in row) + pad
    d.text((20, y), "1/3 size (classroom back row)", fill=INK, font=fx4.font(24))
    y += 40
    for label, row in (("v3", v3), ("v4", v4)):
        d.text((20, y + 10), label, fill=INK, font=fx4.font(28))
        for i, im in enumerate(row):
            s = tile(im, GRASS)
            s = s.resize((s.width // 3, s.height // 3), Image.NEAREST)
            out.paste(s, (200 + i * (cw // 3 + 30), y))
        y += row[0].height // 3 + 10
    out = out.crop((0, 0, W, y + 20))
    out.save(DOCS / "comparison_v3_vs_v4.png")


def mocks():
    a = Image.open(ROOT / "docs/pixel-forest/assets/characters_v3/mock_race_1920x1080.png").convert("RGB")
    b = Image.open(DOCS / "mock_race_1920x1080.png").convert("RGB")
    W, H = 1920, 1080 + 80
    out = Image.new("RGB", (W + 8, H), (66, 40, 50))
    d = ImageDraw.Draw(out)
    d.rectangle([0, 0, W + 8, 40], fill=(255, 246, 226))
    d.rectangle([0, 580, W + 8, 620], fill=(255, 246, 226))
    d.text((12, 2), "v3 水彩繪本風　全畫面 ×½", fill=INK, font=fx4.font(28))
    d.text((972, 2), "v4 Q版 統一像素 (sprite stacks)　全畫面 ×½", fill=INK, font=fx4.font(28))
    d.text((12, 582), "v3　1:1 實際像素 (同一區域)", fill=INK, font=fx4.font(28))
    d.text((972, 582), "v4　1:1 實際像素 (同一區域)", fill=INK, font=fx4.font(28))
    out.paste(a.resize((960, 540), Image.LANCZOS), (0, 40))
    out.paste(b.resize((960, 540), Image.LANCZOS), (968, 40))
    box = (700, 380, 1660, 920)
    out.paste(a.crop(box), (0, 620))
    out.paste(b.crop(box), (968, 620))
    out = out.crop((0, 0, W + 8, 620 + 540))
    out.save(DOCS / "comparison_mock_v3_v4.png")
    third = Image.new("RGB", (1280 + 10, 360), (66, 40, 50))
    third.paste(a.resize((640, 360), Image.LANCZOS), (0, 0))
    third.paste(b.resize((640, 360), Image.LANCZOS), (650, 0))
    third.save(DOCS / "comparison_mock_v3_v4_third.png")


if __name__ == "__main__":
    contact()
    comparison()
    mocks()
    print("contact / comparison sheets ->", DOCS)
