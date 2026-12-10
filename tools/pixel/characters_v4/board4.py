"""The v4 race board at 640x360 art px (shown at integer 3x = 1920x1080), drawn ONLY with the
shared palette and the same rules as the characters: 1 art-px INK outline on outer shapes,
light from the upper-left, hue-shifted ramps, no anti-aliasing.

The back tree row is made of the carved prop stacks (tree / pine / bush) rendered with the
character renderer at varied angles, so the forest is literally the same kind of object.

Writes docs/pixel-forest/mock/v4/board.png + props/*.png + layout.json (y-sorted props for the mock).
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import props4  # noqa: E402
from palette4 import INK, R, all_colours  # noqa: E402

W, H = 640, 360
LANE0, LANE_DY, X0, X1 = 104, 58, 108, 548
TH = 9   # track half-depth (art px)
TEAM = {  # team colour per lane, from the shared palette
    "fawn": ("honey", 2), "fox": ("blue", 0), "squirrel": ("pink", 1), "bunny": ("yellow", 1), "bluetit": ("blue", 2)}
ORDER = ["fawn", "fox", "squirrel", "bunny", "bluetit"]
PROGRESS = {"fawn": 0.58, "fox": 0.45, "squirrel": 0.70, "bunny": 0.34, "bluetit": 0.52}


class Rng:
    def __init__(self, s=7):
        self.s = s

    def __call__(self):
        self.s = (self.s * 16807) % 2147483647
        return self.s / 2147483647


def paste(board: Image.Image, im: np.ndarray, gx, gy, anchor):
    board.alpha_composite(Image.fromarray(im), (int(gx - anchor[0]), int(gy - anchor[1])))


def ellipse(d: ImageDraw.ImageDraw, cx, cy, rx, ry, fill, outline=None):
    if outline is not None:
        d.ellipse([cx - rx - 1, cy - ry - 1, cx + rx + 1, cy + ry + 1], fill=outline)
    d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=fill)


def tuft(d, x, y, rnd):
    g2, g4 = R("green", 2), R("green", 4)
    d.point([(x, y), (x + 2, y - 1), (x + 2, y), (x + 4, y)], fill=g2)
    d.point([(x + 1, y + 1), (x + 3, y + 1)], fill=g2)
    if rnd() < 0.5:
        d.point([(x + 2, y - 2)], fill=g4)


def flower(d, x, y, col):
    d.point([(x, y - 1), (x - 1, y), (x + 1, y), (x, y + 1)], fill=col)
    d.point([(x, y)], fill=R("yellow", 2))


def build(out_dir: Path, strips_dir: Path):
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "props").mkdir(exist_ok=True)
    rnd = Rng(7)
    board = Image.new("RGBA", (W, H), (*R("green", 3), 255))
    d = ImageDraw.Draw(board)
    # --- sky + far hill band (light from the upper-left: lit tops, cooler lower edge)
    d.rectangle([0, 0, W, 20], fill=R("sky", 1))
    d.rectangle([0, 20, W, 48], fill=R("sky", 0))
    for x in range(-30, W + 50, 52):            # soft far hills: light green + ink top edge
        cx, r = x + int(rnd() * 14), 34 + int(rnd() * 10)
        ellipse(d, cx, 62, r, 22, R("green", 4), INK)
    d.rectangle([0, 56, W, H], fill=R("green", 3))
    # --- grass texture: tufts + tiny flowers (no lanes' track area)
    vols = {n: props4.load_vol(strips_dir, n) for n in props4.MODELS}
    cache = {}

    def prop(name, angle):
        k = (name, angle)
        if k not in cache:
            im, anc = props4.render_prop(vols[name], angle)
            Image.fromarray(im).save(out_dir / "props" / f"{name}_{angle}.png")
            cache[k] = (im, anc)
        return cache[k]

    track = []
    for i in range(5):
        gy = LANE0 + i * LANE_DY
        track.append((gy - TH, gy + TH))
    for _ in range(650):
        x, y = int(rnd() * W), 66 + int(rnd() * (H - 66))
        if any(a - 3 <= y <= b + 3 for a, b in track) and X0 - 40 <= x <= X1 + 46:
            continue
        tuft(d, x, y, rnd)
    for _ in range(45):
        x, y = int(rnd() * W), 70 + int(rnd() * (H - 70))
        if any(a - 4 <= y <= b + 4 for a, b in track):
            continue
        flower(d, x, y, [R("cream", 3), R("pink", 2), R("pink", 3)][int(rnd() * 3)])

    # --- back row: real carved stacks (pine / tree / bush) at varied angles, y-sorted
    back = []
    x = -10
    while x < W + 30:
        kind = ["pine", "tree", "bush", "tree", "pine", "bush"][len(back) % 6]
        gy = 66 + int(rnd() * 5) - (6 if kind != "bush" else 0)
        back.append((gy, kind, x, (int(rnd() * 8) * 45) if kind != "bush" else [0, 20, 180, 200][int(rnd() * 4)]))
        x += 30 + int(rnd() * 20)
    for gy, kind, x, ang in sorted(back):
        im, anc = prop(kind, ang)
        paste(board, im, x, gy, anc)

    # --- lanes: dirt track (ink outline, lit top lip, shaded bottom lip), stones, pennant, finish
    for i, name in enumerate(ORDER):
        gy = LANE0 + i * LANE_DY
        tcol = R(*TEAM[name])
        d.rectangle([X0 - 24, gy - TH, X1 + 34, gy + TH], fill=INK)
        d.rectangle([X0 - 23, gy - TH + 1, X1 + 33, gy + TH - 1], fill=R("sand", 2))
        d.rectangle([X0 - 23, gy - TH + 1, X1 + 33, gy - TH + 2], fill=R("sand", 3))
        d.rectangle([X0 - 23, gy + TH - 3, X1 + 33, gy + TH - 1], fill=R("sand", 1))
        for k in range(26):                     # pebbles
            px, py = X0 - 16 + int(rnd() * (X1 - X0 + 40)), gy - 5 + int(rnd() * 10)
            d.point([(px, py)], fill=R("sand", 1))
            d.point([(px - 1, py - 1)], fill=R("sand", 3))
        for s in range(11):                     # 10 questions -> 11 stepping stones
            x = round(X0 + (X1 - X0) * s / 10)
            done = s / 10 <= PROGRESS[name]
            ellipse(d, x, gy, 5, 2, tcol if done else R("sand", 1), INK)
            d.point([(x - 2, gy - 1), (x - 1, gy - 1)], fill=R("cream", 3) if done else R("sand", 3))
        d.rectangle([X0 - 18, gy - 30, X0 - 16, gy - 4], fill=INK)            # start pennant
        d.rectangle([X0 - 17, gy - 29, X0 - 17, gy - 5], fill=R("sand", 1))
        d.polygon([(X0 - 15, gy - 31), (X0 - 1, gy - 25), (X0 - 15, gy - 19)], fill=INK)
        d.polygon([(X0 - 15, gy - 29), (X0 - 4, gy - 25), (X0 - 15, gy - 21)], fill=tcol)
        for yy in range(gy - TH + 1, gy + TH - 1, 3):                            # finish checker
            for xx in range(X1 + 16, X1 + 28, 3):
                d.rectangle([xx, yy, xx + 2, min(yy + 2, gy + TH - 1)], fill=R("cream", 3) if ((xx + yy) // 3) % 2 else INK)

    board.save(out_dir / "board.png")

    # --- y-sorted props for the mock (drawn with the characters)
    items = []

    def put(name, angle, x, gy):
        im, anc = prop(name, angle)
        items.append({"file": f"props/{name}_{angle}.png", "x": int(x), "gy": int(gy), "ax": int(anc[0]), "ay": int(anc[1])})

    put("lantern", 0, X0 + 30, LANE0 - 20); put("lantern", 0, X1 - 10, LANE0 - 21)
    put("signpost", 340, X1 + 58, LANE0 - 22)
    for i in range(5):
        gy = LANE0 + i * LANE_DY
        put("flag", 20, X1 + 36, gy + 1)
        if i < 4:   # in the grass between this lane and the next, away from the runners
            px = [470, 200, 350, 470][i]
            if i % 2 == 0:
                put("mushroom", 20 + 90 * i, px, gy + 27)
            else:
                put("stump", 30 + 40 * i, px, gy + 27)
        if i < 4:
            put("bush", [0, 20, 180, 200, 10][i], 22 + (i % 2) * 12, gy + 26)
    lay = {
        "board": "board.png", "size": [W, H], "scale1080": 3, "lane0": LANE0, "laneDy": LANE_DY, "x0": X0, "x1": X1,
        "progress": PROGRESS, "team": {k: "#%02x%02x%02x" % R(*v) for k, v in TEAM.items()}, "props": items}
    (out_dir / "layout.json").write_text(json.dumps(lay, indent=1))
    (out_dir / "layout.js").write_text("window.LAYOUT = " + json.dumps(lay) + ";\n")

    # palette audit: every opaque board pixel must be a shared-palette colour
    arr = np.array(board)
    used = {tuple(c) for c in arr[arr[..., 3] > 0][:, :3].tolist()}
    allowed = set(all_colours())
    stray = used - allowed
    return len(used), len(stray)


if __name__ == "__main__":
    print(build(Path(sys.argv[1]), Path(sys.argv[2])))
