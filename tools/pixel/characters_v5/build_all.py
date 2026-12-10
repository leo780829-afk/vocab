"""Build every v5 fawn output from the hand-authored pixel maps.

  python3 tools/pixel/characters_v5/build_all.py

writes
  public/art/pixel/characters_v5/fawn_sheet.png + fawn.json        (game-usable)
  docs/pixel-forest/assets/characters_v5/
      fawn_idle.gif fawn_walk.gif fawn_celebrate.gif fawn_front.png
      fawn_frames_1x.png fawn_frames_6x.png face_check.txt
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(HERE))
import fawn_art as A  # noqa: E402
import fawn_build as B  # noqa: E402
from anims import ANIMS, FPS  # noqa: E402
from palette5 import KEY, TEAM_KEYS, TEAM_RECOLOURS, PEACH, scene_palette  # noqa: E402

PUB = ROOT / "public/art/pixel/characters_v5"
DOCS = ROOT / "docs/pixel-forest/assets/characters_v5"
CREAM = (255, 246, 226, 255)
INKC = (66, 40, 50, 255)
ORDER = ["idle", "walk", "celebrate"]


def font(size):
    for p, idx in (("/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc", 3),
                   ("/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc", 3)):
        try:
            return ImageFont.truetype(p, size, index=idx)
        except OSError:
            continue
    return ImageFont.load_default()


def img(c):
    return Image.fromarray(c.rgba(), "RGBA")


def on(im, bg=CREAM):
    b = Image.new("RGBA", im.size, bg)
    b.alpha_composite(im)
    return b


def up(im, k):
    return im.resize((im.width * k, im.height * k), Image.NEAREST)


def all_frames():
    fr = {n: [B.frame(p) for p in ANIMS[n]] for n in ORDER}
    fr["front"] = [B.front_frame()]
    return fr


def build_sheet(fr):
    cols = max(len(v) for v in fr.values())
    rows = ORDER + ["front"]
    sheet = Image.new("RGBA", (cols * B.FW, len(rows) * B.FH), (0, 0, 0, 0))
    for j, n in enumerate(rows):
        for i, c in enumerate(fr[n]):
            sheet.paste(img(c), (i * B.FW, j * B.FH))
    PUB.mkdir(parents=True, exist_ok=True)
    sheet.save(PUB / "fawn_sheet.png")
    hexc = lambda c: "#%02x%02x%02x" % c  # noqa: E731
    meta = {
        "version": 5,
        "character": "fawn",
        "style": "traditional hand-drawn Q版 pixel sprite, fixed SE (right-front 3/4) view; face drawn in the frame",
        "image": "fawn_sheet.png",
        "frame": {"w": B.FW, "h": B.FH},
        "anchor": list(B.ANCHOR),
        "anchorNote": "ground contact point of the standing near hooves; draw at (x - anchor[0], groundY - anchor[1])",
        "scale": {"1080p": 3, "2160p": 6},
        "grid": "one 640x360 art-px board for 1920x1080 (shared with v4 board/props)",
        "facing": "SE; mirror horizontally for SW",
        "anims": {n: {"row": j, "frames": len(fr[n]), "fps": FPS[n], "loop": True} for j, n in enumerate(ORDER)},
        "stills": {"front": {"row": len(ORDER), "frame": 0, "view": "S"}},
        "teamKeyColours": {k: hexc(v) for k, v in TEAM_KEYS.items()},
        "teamKeyNote": "scarf pixels use exactly these three RGBs and nothing else does; replace them per team "
                       "(dark->dark, base->base, light->light)",
        "teamRecolourExamples": {k: [hexc(c) for c in v] for k, v in TEAM_RECOLOURS.items()},
        "paletteAdditionsVsV4": {"peach": hexc(PEACH), **{"team_" + k: hexc(v) for k, v in TEAM_KEYS.items()}},
    }
    (PUB / "fawn.json").write_text(json.dumps(meta, indent=1, ensure_ascii=False) + "\n")
    return sheet


def gif(frames, path, k=5, fps=8):
    ims = []
    for c in frames:
        f = up(on(img(c)), k).convert("RGB")
        ims.append(f.quantize(colors=255, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE))
    ims[0].save(path, save_all=True, append_images=ims[1:], loop=0, duration=round(1000 / fps), disposal=2)


def frames_1x(fr):
    pad = 4
    cols = max(len(v) for v in fr.values())
    rows = ORDER + ["front"]
    out = Image.new("RGBA", (cols * (B.FW + pad) + pad, len(rows) * (B.FH + pad) + pad), CREAM)
    for j, n in enumerate(rows):
        for i, c in enumerate(fr[n]):
            out.alpha_composite(img(c), (pad + i * (B.FW + pad), pad + j * (B.FH + pad)))
    out.save(DOCS / "fawn_frames_1x.png")


def frames_6x(fr, path=None, k=6, crop=(6, 0, 74, 80)):
    cw, ch = (crop[2] - crop[0]) * k, (crop[3] - crop[1]) * k
    lab, gap = 40, 8
    rows = ORDER + ["front"]
    cols = max(len(v) for v in fr.values())
    W = cols * (cw + gap) + gap + 150
    H = 60 + len(rows) * (ch + lab + gap)
    out = Image.new("RGBA", (W, H), CREAM)
    d = ImageDraw.Draw(out)
    d.text((14, 12), "v5 小鹿 fawn — every frame, ×6 (1 art px = 6 screen px), hand-drawn pixels, fixed SE view + S still",
           fill=INKC, font=font(26))
    for j, n in enumerate(rows):
        y0 = 60 + j * (ch + lab + gap)
        d.text((14, y0 + lab + ch // 2 - 20), n, fill=INKC, font=font(28))
        for i, c in enumerate(fr[n]):
            x0 = 150 + i * (cw + gap)
            tile = Image.new("RGBA", (crop[2] - crop[0], crop[3] - crop[1]),
                             (250, 238, 214, 255) if (i % 2) else (255, 246, 226, 255))
            tile.alpha_composite(img(c).crop(crop))
            out.paste(up(tile, k), (x0, y0 + lab))
            label = f"{n} {i}" if n != "front" else "front (S)"
            d.text((x0 + 4, y0 + 6), label, fill=INKC, font=font(22))
    out.save(path or DOCS / "fawn_frames_6x.png")


def front_png(fr):
    f = img(fr["front"][0])
    se = img(fr["idle"][0])
    k = 6
    W = 2 * 80 * k + 3 * 30 + 2 * 80 + 40
    out = Image.new("RGBA", (W, 80 * k + 110), CREAM)
    d = ImageDraw.Draw(out)
    d.text((20, 14), "v5 小鹿 — front (S) still and SE idle, ×6;   ×1 in-game art at right", fill=INKC, font=font(26))
    out.alpha_composite(up(f, k), (30, 70))
    out.alpha_composite(up(se, k), (60 + 80 * k, 70))
    out.alpha_composite(f, (90 + 160 * k, 70 + 80 * k - 160))
    out.alpha_composite(se, (100 + 160 * k + 80, 70 + 80 * k - 160))
    out.save(DOCS / "fawn_front.png")


def main():
    DOCS.mkdir(parents=True, exist_ok=True)
    fr = all_frames()
    build_sheet(fr)
    for n in ORDER:
        gif(fr[n], DOCS / f"fawn_{n}.gif", k=5, fps=FPS[n])
    frames_1x(fr)
    frames_6x(fr)
    front_png(fr)
    import face_check
    face_check.main(DOCS / "face_check.txt")
    print("v5 fawn built:", {n: len(v) for n, v in fr.items()}, "palette", len(scene_palette()))


if __name__ == "__main__":
    main()
