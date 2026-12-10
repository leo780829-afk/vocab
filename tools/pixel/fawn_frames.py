"""Hand-authored, frame-based pixel fawn (小鹿) for the game: idle / walk / celebrate.

Every frame is drawn at native resolution (88x88 art px, one pixel per art pixel) from a
small pose rig: body, haunch, neck, big chibi head, muzzle, ears, antlers, flower crown,
scarf, tail and four two-segment legs. Parts are painted back-to-front with banded,
hue-shifted 3-4 tone shading (no gradients, no anti-aliasing), each part gets a darker
"sel-out" inner edge, and the whole silhouette gets one dark warm-brown outline.

The scarf is painted in magenta key colours so the game can recolour it per team.

usage: python3 fawn_frames.py PUBLIC_OUT_DIR DOCS_OUT_DIR
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

from palette import (
    OUTLINE, FUR, CREAM, PINK, HOOF, EYE, EYE_HI, NOSE, ANTLER, FLOWER_W, FLOWER_P, FLOWER_C, LEAF, SCARF_KEY,
)

FW = FH = 88
GROUND = 84
DEFAULT_SCARF = [(196, 92, 116), (232, 130, 140), (250, 176, 170)]


class Canvas:
    def __init__(self):
        self.rgb = np.zeros((FH, FW, 3), np.uint8)
        self.a = np.zeros((FH, FW), bool)

    def mask(self, draw_fn) -> np.ndarray:
        im = Image.new("L", (FW, FH), 0)
        draw_fn(ImageDraw.Draw(im))
        return np.array(im) > 127

    def paint(self, m: np.ndarray, ramp, *, sel_out=True, band=(0.3, 0.72), rim=True):
        """Banded shading inside mask m: light top band, mid, shadow bottom band; rim highlight
        on the top edge, darker inner edge (sel-out) along the rest of the contour."""
        if not m.any():
            return
        ys, xs = np.nonzero(m)
        y0, y1 = ys.min(), ys.max()
        hgt = max(1, y1 - y0)
        yy = np.arange(FH)[:, None].repeat(FW, 1)
        t = (yy - y0) / hgt
        sh, mid, lt = ramp[0], ramp[1], ramp[2]
        hi = ramp[3] if len(ramp) > 3 else ramp[2]
        col = np.zeros((FH, FW, 3), np.uint8)
        col[:] = mid
        col[t < band[0]] = lt
        col[t > band[1]] = sh
        p = np.pad(m, 1)
        up_open = ~p[:-2, 1:-1]
        edge = ~(p[:-2, 1:-1] & p[2:, 1:-1] & p[1:-1, :-2] & p[1:-1, 2:])
        if rim:
            col[up_open & (t < 0.5)] = hi
        if sel_out:
            lower_edge = edge & ~up_open
            col[lower_edge] = sh
        self.rgb[m] = col[m]
        self.a |= m

    def px(self, x, y, c):
        x, y = int(round(x)), int(round(y))
        if 0 <= x < FW and 0 <= y < FH:
            self.rgb[y, x] = c
            self.a[y, x] = True

    def rect(self, x0, y0, x1, y1, c):
        for y in range(int(y0), int(y1) + 1):
            for x in range(int(x0), int(x1) + 1):
                self.px(x, y, c)

    def outline(self):
        p = np.pad(self.a, 1)
        ring = ~self.a & (p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:])
        self.rgb[ring] = OUTLINE
        self.a |= ring

    def image(self) -> Image.Image:
        out = np.zeros((FH, FW, 4), np.uint8)
        out[..., :3] = self.rgb
        out[..., 3] = np.where(self.a, 255, 0)
        return Image.fromarray(out).copy()


def darker(ramp, k=0.82):
    return [tuple(int(c * k) for c in col) for col in ramp]


FUR_R = [FUR[1], FUR[2], FUR[3], FUR[4]]
FUR_FAR = [FUR[0], FUR[1], FUR[2], FUR[2]]
CREAM_R = [CREAM[0], CREAM[1], CREAM[2], CREAM[2]]
SCARF_R = [SCARF_KEY[2], SCARF_KEY[1], SCARF_KEY[0], SCARF_KEY[0]]


def leg_points(hip, thigh_deg, knee_deg, l1=11, l2=10):
    a1 = math.radians(thigh_deg)
    kx, ky = hip[0] + math.sin(a1) * l1, hip[1] + math.cos(a1) * l1
    a2 = math.radians(thigh_deg - knee_deg)
    fx, fy = kx + math.sin(a2) * l2, ky + math.cos(a2) * l2
    return (kx, ky), (fx, fy)


def draw_leg(c: Canvas, hip, thigh, knee, ramp, hoof_col, w1=5, w2=4):
    k, f = leg_points(hip, thigh, knee)
    m = c.mask(lambda d: (d.line([hip, k], fill=255, width=w1), d.ellipse([k[0] - 2, k[1] - 2, k[0] + 2, k[1] + 2], fill=255), d.line([k, f], fill=255, width=w2)))
    c.paint(m, ramp, band=(0.15, 0.85))
    # hoof: 4x3 dark block at the tip, slightly forward
    c.rect(f[0] - 2, f[1] - 1, f[0] + 2, f[1] + 1, hoof_col)


def fawn_frame(pose: dict, scarf=SCARF_R) -> Image.Image:
    c = Canvas()
    bx, by = pose["bx"], pose["by"]
    hx, hy = bx + 15 + pose.get("hdx", 0), by - 21 + pose.get("hdy", 0)
    legs = pose["legs"]  # [(thigh, knee) for front-near, front-far, hind-near, hind-far]
    fhip, hhip = (bx + 9, by + 3), (bx - 9, by + 2)

    # far legs (darker, behind the body)
    draw_leg(c, (fhip[0] + 2, fhip[1]), *legs[1], FUR_FAR, darker([HOOF])[0])
    draw_leg(c, (hhip[0] + 2, hhip[1]), *legs[3], FUR_FAR, darker([HOOF])[0])

    # tail tuft (cream underside, flicks with pose["tail"])
    ta = math.radians(pose.get("tail", 0))
    tx, ty = bx - 15 - 3 * math.cos(ta), by - 6 - 3 * math.sin(ta)
    c.paint(c.mask(lambda d: d.ellipse([tx - 3, ty - 4, tx + 3, ty + 3], fill=255)), [FUR[1], FUR[2], FUR[3], CREAM[2]])
    c.rect(tx - 2, ty + 1, tx, ty + 2, CREAM[2])

    # far ear (behind head)
    ear = pose.get("ear", 0)
    far_ear = [(hx - 3, hy - 6), (hx - 16, hy - 12 - ear), (hx - 13, hy - 6 - ear), (hx - 5, hy - 1)]
    c.paint(c.mask(lambda d: d.polygon(far_ear, fill=255)), FUR_FAR)

    # body + belly + haunch
    body = c.mask(lambda d: d.ellipse([bx - 16, by - 9, bx + 15, by + 9], fill=255))
    c.paint(body, FUR_R)
    belly = body & c.mask(lambda d: d.ellipse([bx - 12, by + 1, bx + 12, by + 14], fill=255))
    c.paint(belly, CREAM_R, rim=False)
    haunch = c.mask(lambda d: d.ellipse([bx - 17, by - 7, bx - 3, by + 8], fill=255))
    c.paint(haunch, FUR_R, band=(0.25, 0.8))
    for sx, sy in [(-8, -5), (-3, -6), (2, -6), (6, -4), (-5, -2), (0, -3), (-11, -3)]:  # fawn spots
        c.rect(bx + sx, by + sy, bx + sx + 1, by + sy, CREAM[2])

    # neck (into the head) + chest ruff
    neck = c.mask(lambda d: d.polygon([(bx + 6, by - 7), (hx - 5, hy + 4), (hx + 3, hy + 7), (bx + 15, by - 1)], fill=255))
    c.paint(neck, FUR_R, band=(0.2, 0.8))
    ruff = c.mask(lambda d: d.polygon([(hx + 1, hy + 8), (bx + 15, by - 2), (bx + 11, by + 2), (hx - 2, hy + 10)], fill=255)) & neck
    c.paint(ruff, CREAM_R, sel_out=False, rim=False)

    # scarf around the neck base with a fluttering tail
    sc = pose.get("scarf", 0)
    scarf_m = c.mask(lambda d: d.polygon([(bx + 5, by - 9), (bx + 13, by - 13), (bx + 17, by - 6), (bx + 9, by - 2)], fill=255))
    c.paint(scarf_m, scarf, band=(0.3, 0.7))
    tail_m = c.mask(lambda d: d.polygon([(bx + 7, by - 8), (bx - 1, by - 7 + sc), (bx - 3, by - 3 + sc), (bx + 5, by - 4)], fill=255))
    c.paint(tail_m, scarf, band=(0.35, 0.75))

    # head (big, round) + cheek + muzzle
    head = c.mask(lambda d: d.ellipse([hx - 11, hy - 10, hx + 10, hy + 9], fill=255))
    c.paint(head, FUR_R, band=(0.28, 0.78))
    muzzle = c.mask(lambda d: d.ellipse([hx + 3, hy - 1, hx + 15, hy + 8], fill=255))
    c.paint(muzzle, CREAM_R, band=(0.25, 0.8))
    c.rect(hx + 13, hy + 1, hx + 14, hy + 2, NOSE)  # nose
    c.px(hx + 13, hy + 1, (130, 86, 80))            # nose shine
    if pose.get("mouth") == "open":
        c.rect(hx + 9, hy + 5, hx + 12, hy + 6, (150, 70, 72))
        c.rect(hx + 10, hy + 6, hx + 11, hy + 6, PINK[1])
    else:
        c.rect(hx + 10, hy + 5, hx + 12, hy + 5, (150, 90, 84))  # smile
        c.px(hx + 9, hy + 4, (150, 90, 84))

    # eye: big friendly 4x5 with sparkle, or happy closed arcs
    ex, ey = hx + 2, hy - 2
    if pose.get("eye") == "closed":
        c.rect(ex - 1, ey + 1, ex + 2, ey + 1, EYE)
        c.px(ex - 2, ey + 2, EYE)
    elif pose.get("eye") == "happy":
        c.px(ex - 2, ey + 2, EYE); c.px(ex - 1, ey + 1, EYE); c.px(ex, ey, EYE)
        c.px(ex + 1, ey + 1, EYE); c.px(ex + 2, ey + 2, EYE)
    else:
        c.rect(ex - 1, ey - 2, ex + 2, ey + 3, EYE)
        c.rect(ex - 2, ey - 1, ex - 2, ey + 2, EYE)
        c.rect(ex + 1, ey - 1, ex + 2, ey, EYE_HI)
        c.px(ex - 1, ey + 2, (120, 84, 80))
        c.px(ex + 3, ey - 3, EYE)  # lash
    c.rect(ex - 1, ey + 5, ex + 2, ey + 6, PINK[1])  # blush
    c.px(ex + 2, ey + 5, PINK[2])

    # near ear (pink inside) — droops back, twitches with pose["ear"]
    near_ear = [(hx - 6, hy - 8), (hx - 19, hy - 13 - ear), (hx - 16, hy - 6 - ear), (hx - 7, hy - 3)]
    c.paint(c.mask(lambda d: d.polygon(near_ear, fill=255)), FUR_R)
    inner = [(hx - 8, hy - 7), (hx - 17, hy - 11 - ear), (hx - 15, hy - 7 - ear), (hx - 8, hy - 5)]
    c.paint(c.mask(lambda d: d.polygon(inner, fill=255)), [PINK[0], PINK[1], PINK[2]], sel_out=False, rim=False)

    # little antlers (2px)
    for (x0, lean) in [(hx - 4, -1), (hx + 2, 1)]:
        y0 = hy - 9
        for i in range(6):
            c.rect(x0 + (lean * i) // 3, y0 - i, x0 + (lean * i) // 3 + 1, y0 - i, ANTLER[1] if i < 4 else ANTLER[2])
        c.rect(x0 + lean * 2 + (1 if lean > 0 else -2), y0 - 4, x0 + lean * 2 + (2 if lean > 0 else -1), y0 - 4, ANTLER[2])

    # flower crown along the top of the head
    crown = [(-9, -6, "L"), (-7, -9, "W"), (-4, -10, "L"), (-1, -11, "P"), (2, -11, "L"), (5, -10, "W"), (8, -8, "L"), (10, -5, "P")]
    for dx, dy, kind in crown:
        x, y = hx + dx, hy + dy
        if kind == "L":
            c.rect(x, y, x + 1, y, LEAF[1]); c.px(x, y - 1, LEAF[2])
        else:
            pet = FLOWER_W if kind == "W" else FLOWER_P
            c.rect(x - 1, y - 1, x + 1, y + 1, pet[1])
            c.px(x - 1, y + 1, pet[0]); c.px(x + 1, y + 1, pet[0])
            c.px(x, y - 2, pet[1]); c.px(x - 2, y, pet[1]); c.px(x + 2, y, pet[0])
            c.px(x, y, FLOWER_C)

    # near legs (in front of the body)
    draw_leg(c, hhip, *legs[2], FUR_R, HOOF)
    draw_leg(c, fhip, *legs[0], FUR_R, HOOF)
    # haunch over the top of the near hind leg
    c.paint(haunch & c.mask(lambda d: d.ellipse([bx - 16, by - 6, bx - 4, by + 6], fill=255)), FUR_R, band=(0.25, 0.85))

    c.outline()
    img = c.image()
    for (sx, sy, kind) in pose.get("fx", []):  # celebration sparkles / hearts, drawn on top
        draw_fx(img, sx, sy, kind)
    return img


def draw_fx(img: Image.Image, x: int, y: int, kind: str):
    p = img.load()
    def put(px, py, col):
        if 0 <= px < FW and 0 <= py < FH:
            p[px, py] = (*col, 255)
    if kind == "star":
        for d in range(-2, 3):
            put(x + d, y, FLOWER_C); put(x, y + d, FLOWER_C)
        put(x, y, (255, 250, 220))
    elif kind == "small":
        put(x, y, (255, 240, 180)); put(x + 1, y, FLOWER_C); put(x - 1, y, FLOWER_C); put(x, y - 1, FLOWER_C); put(x, y + 1, FLOWER_C)
    elif kind == "heart":
        for (dx, dy) in [(-2, -1), (-1, -2), (1, -2), (2, -1), (-2, 0), (2, 0), (-1, 1), (1, 1), (0, 2), (0, -1)]:
            put(x + dx, y + dy, OUTLINE)
        for (dx, dy) in [(-1, -1), (1, -1), (-1, 0), (0, 0), (1, 0), (0, 1)]:
            put(x + dx, y + dy, PINK[1])
        put(x - 1, y - 1, PINK[2])


# ----------------------------------------------------------------------------- poses
def grounded(pose: dict) -> dict:
    """Shift the body so the lowest hoof stands on the ground line (unless airborne)."""
    if pose.get("air"):
        return pose
    bx, by = pose["bx"], pose["by"]
    hips = [(bx + 9, by + 3), (bx + 11, by + 3), (bx - 9, by + 2), (bx - 7, by + 2)]
    low = max(leg_points(h, *l)[1][1] for h, l in zip(hips, pose["legs"]))
    pose["by"] = by + round(GROUND - 1 - low)
    return pose


STAND = [(4, 6), (-2, 4), (-4, -6), (2, -4)]
BX, BY = 38, 52


def idle_poses():
    out = []
    breath = [0, 0, 1, 1, 1, 0]
    for i in range(6):
        out.append(grounded({
            "bx": BX, "by": BY + breath[i], "hdy": breath[i] // 1, "legs": STAND,
            "tail": [0, 20, 40, 20, 0, -10][i], "ear": [0, 0, 0, 2, 1, 0][i],
            "eye": "closed" if i == 4 else None, "scarf": [0, 1, 1, 2, 1, 0][i],
        }))
    return out


def walk_poses(n=8):
    out = []
    for i in range(n):
        p = i / n
        legs = []
        for phase in (0.0, 0.5, 0.5, 0.0):  # diagonal pairs: front-near+hind-far, front-far+hind-near
            s = math.sin(2 * math.pi * (p + phase))
            lift = max(0.0, math.cos(2 * math.pi * (p + phase)))
            legs.append((24 * s, 40 * lift + 4))
        bob = -1 if i % 4 in (1, 2) else 0
        out.append(grounded({
            "bx": BX, "by": BY + bob, "hdy": bob + (1 if i % 4 == 3 else 0), "legs": legs,
            "tail": 25 * math.sin(2 * math.pi * p * 2), "ear": 1 if i % 4 == 2 else 0, "scarf": (i % 4) // 2 * 2,
        }))
    return out


def celebrate_poses():
    tuck = [(-30, 70), (-40, 75), (40, -60), (30, -50)]
    crouch = [(18, 40), (12, 36), (-10, -40), (-6, -36)]
    stretch = [(-20, 0), (-26, 4), (30, 0), (24, 4)]
    seq = [
        dict(by=BY, legs=crouch, eye="happy", mouth="open", hdy=2, fx=[]),
        dict(by=BY - 4, legs=stretch, eye="happy", mouth="open", air=True, hdy=-1, fx=[(70, 20, "small")]),
        dict(by=BY - 10, legs=tuck, eye="happy", mouth="open", air=True, hdy=-1, ear=2, fx=[(72, 22, "star"), (14, 30, "small")]),
        dict(by=BY - 11, legs=tuck, eye="happy", mouth="open", air=True, hdy=-1, ear=2, fx=[(76, 16, "heart"), (12, 24, "star"), (62, 8, "small")]),
        dict(by=BY - 7, legs=stretch, eye="happy", mouth="open", air=True, hdy=-1, ear=2, fx=[(76, 14, "small"), (10, 14, "heart")]),
        dict(by=BY, legs=crouch, eye="happy", mouth="open", hdy=2, ear=-1, fx=[(8, 10, "small")]),
        dict(by=BY, legs=STAND, eye="happy", mouth="open", hdy=0, fx=[(74, 8, "star")]),
        dict(by=BY, legs=STAND, eye="happy", hdy=-1, hdx=1, fx=[(72, 10, "heart"), (12, 22, "small")]),
    ]
    out = []
    for i, s in enumerate(seq):
        pose = {"bx": BX, "tail": 45 if i % 2 else 10, "scarf": 3 if s.get("air") else 0, **s}
        if pose.get("air"):
            pose["by"] = s["by"]
        out.append(grounded(pose))
    return out


ANIMS = [("idle", idle_poses, 160), ("walk", walk_poses, 90), ("celebrate", celebrate_poses, 110)]


def recolour(img: Image.Image, ramp) -> Image.Image:
    a = np.array(img)
    for key, col in zip(SCARF_KEY, [ramp[2], ramp[1], ramp[0]]):
        m = (a[..., 0] == key[0]) & (a[..., 1] == key[1]) & (a[..., 2] == key[2])
        a[m, :3] = col
    return Image.fromarray(a)


def main() -> None:
    pub, docs = Path(sys.argv[1]), Path(sys.argv[2])
    pub.mkdir(parents=True, exist_ok=True)
    docs.mkdir(parents=True, exist_ok=True)
    rows = [(name, [fawn_frame(p) for p in fn()], ms) for name, fn, ms in ANIMS]
    cols = max(len(f) for _, f, _ in rows)
    sheet = Image.new("RGBA", (cols * FW, len(rows) * FH))
    meta = {"frameW": FW, "frameH": FH, "ground": GROUND, "anims": {}, "scarfKey": [list(k) for k in SCARF_KEY]}
    for r, (name, frames, ms) in enumerate(rows):
        for i, f in enumerate(frames):
            sheet.paste(f, (i * FW, r * FH))
        meta["anims"][name] = {"row": r, "frames": len(frames), "ms": ms}
    sheet.save(pub / "fawn_sheet.png")
    (pub / "fawn_sheet.json").write_text(json.dumps(meta, indent=1))

    # docs: default-scarf sheet at 4x, preview GIFs at 4x, per-frame PNGs
    show = recolour(sheet, DEFAULT_SCARF)
    show.save(docs / "fawn_sheet_native.png")
    bg = Image.new("RGBA", show.size, (246, 240, 226, 255)); bg.alpha_composite(show)
    bg.resize((show.width * 4, show.height * 4), Image.NEAREST).save(docs / "fawn_sheet_4x.png")
    for name, frames, ms in rows:
        (docs / "frames").mkdir(exist_ok=True)
        gif = []
        for i, f in enumerate(frames):
            f2 = recolour(f, DEFAULT_SCARF)
            f2.save(docs / "frames" / f"fawn_{name}_{i:02d}.png")
            g = Image.new("RGBA", f2.size, (246, 240, 226, 255)); g.alpha_composite(f2)
            gif.append(g.convert("RGB").resize((FW * 4, FH * 4), Image.NEAREST))
        gif[0].save(docs / f"fawn_{name}.gif", save_all=True, append_images=gif[1:], duration=ms, loop=0)
        print(f"{name}: {len(frames)} frames {FW}x{FH} @ {ms}ms -> {docs / ('fawn_' + name + '.gif')}")
    print(f"sheet -> {pub / 'fawn_sheet.png'} ({sheet.width}x{sheet.height})")


if __name__ == "__main__":
    main()
