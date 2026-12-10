"""Assemble the hand-authored fawn parts (fawn_art.py) into animation frames.

Only whole-pixel pastes: every part is an ASCII grid pasted at an integer (x, y). No rotation,
no scaling, no resampling. The face is pasted at fixed head-space offsets per expression.
"""
from __future__ import annotations

import sys
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import fawn_art as A  # noqa: E402
from palette5 import KEY, DARKER  # noqa: E402

FW, FH = 80, 80          # frame size (art px)
ANCHOR = (40, 75)        # ground contact point (x, y) = bottom row of the standing near hooves
HEAD_O = (20, 19)        # head origin in the frame at rest
BODY_O = (14, 46)
TAIL_O = (12, 42)
SCARF_O = (28, 44)
# legs: near-front, far-front, near-hind, far-hind  -> (x of leg column, ground y)
LEGS_O = {"nf": (38, 75), "ff": (43, 74), "nh": (19, 75), "fh": (24, 74)}


class Canvas:
    """A frame as a grid of palette keys ('.' = empty). Converted to RGBA at the end."""

    def __init__(self, w=FW, h=FH):
        self.w, self.h = w, h
        self.k = [["."] * w for _ in range(h)]

    def paste(self, g, x, y, remap=None, only_on=None):
        for j, row in enumerate(g):
            Y = y + j
            if not 0 <= Y < self.h:
                continue
            for i, ch in enumerate(row):
                if ch == ".":
                    continue
                X = x + i
                if not 0 <= X < self.w:
                    continue
                if only_on is not None and self.k[Y][X] == ".":
                    continue
                self.k[Y][X] = remap.get(ch, ch) if remap else ch

    def rgba(self) -> np.ndarray:
        a = np.zeros((self.h, self.w, 4), np.uint8)
        for y in range(self.h):
            for x in range(self.w):
                c = self.k[y][x]
                if c != ".":
                    a[y, x, :3] = KEY[c]
                    a[y, x, 3] = 255
        return a


def mirror(g):
    return [r[::-1] for r in g]


def layer_outline(g):
    """1 px ink rim around the union of a small layer (used for the crown band)."""
    h, w = len(g) + 2, len(g[0]) + 2
    src = [["."] * w for _ in range(h)]
    for j, r in enumerate(g):
        for i, ch in enumerate(r):
            src[j + 1][i + 1] = ch
    out = [row[:] for row in src]
    for y in range(h):
        for x in range(w):
            if src[y][x] == ".":
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    X, Y = x + dx, y + dy
                    if 0 <= X < w and 0 <= Y < h and src[Y][X] != ".":
                        out[y][x] = "o"
                        break
    return ["".join(r) for r in out]


def crown_layer(sprig_dx=0):
    """The flower crown as one grid in head space, origin (-1,-1) because of the rim."""
    W, H = 40, 12
    g = [["."] * W for _ in range(H)]
    def put(st, x, y):
        for j, r in enumerate(st):
            for i, ch in enumerate(r):
                if ch != ".":
                    g[y + j][x + i] = ch
    put(A.SPRIG, A.SPRIG_AT[0] + sprig_dx, A.SPRIG_AT[1] + 3)
    for st, x, y in A.CROWN:
        put(st, x, y + 3)          # +3: room above for the rim / raised flowers
    return layer_outline(["".join(r) for r in g])


CROWN = {0: crown_layer(0), -1: crown_layer(-1)}
EAR_FAR = [r for r in mirror(A.EAR_NEAR)]
EAR_FAR_FLICK = mirror(A.EAR_NEAR_FLICK)

FACES = {  # expression -> (near eye, far eye, mouth, lashes?)
    "open": (A.EYE_NEAR_OPEN, A.EYE_FAR_OPEN, A.MOUTH_SMILE, True),
    "blink": (A.EYE_NEAR_BLINK, A.EYE_FAR_BLINK, A.MOUTH_SMILE, True),
    "happy": (A.EYE_NEAR_HAPPY, A.EYE_FAR_HAPPY, A.MOUTH_CHEER, False),
    "happy_smile": (A.EYE_NEAR_HAPPY, A.EYE_FAR_HAPPY, A.MOUTH_SMILE, False),
}


def head_layer(expr="open", ear_dy=0, flick=False, sprig_dx=0):
    """The whole head (ears, nubs, head, face, crown) as a Canvas in head space with a margin."""
    M = 12  # margin so ears/crown fit
    c = Canvas(len(A.HEAD_SE[0]) + 2 * M, len(A.HEAD_SE) + 2 * M)
    far = EAR_FAR_FLICK if flick else EAR_FAR
    fx = A.EAR_FAR_AT[0] + len(A.EAR_NEAR[0]) - len(far[0])
    c.paste(far, M + fx, M + A.EAR_FAR_AT[1] + ear_dy, remap=DARKER)
    c.paste(A.EAR_NEAR_FLICK if flick else A.EAR_NEAR, M + A.EAR_NEAR_AT[0], M + A.EAR_NEAR_AT[1] + ear_dy)
    c.paste(A.NUB, M + A.NUB_FAR_AT[0], M + A.NUB_FAR_AT[1], remap=DARKER)
    c.paste(A.NUB, M + A.NUB_NEAR_AT[0], M + A.NUB_NEAR_AT[1])
    c.paste(A.HEAD_SE, M, M)
    face_stamp(c, M, M, expr)
    c.paste(CROWN[sprig_dx], M - 1, M - 3 - 1)
    return c, M


def face_stamp(c, ox, oy, expr):
    en, ef, mouth, lashes = FACES[expr]
    c.paste(en, ox + A.NEAR_EYE_X, oy + A.EYE_ROW)
    c.paste(ef, ox + A.FAR_EYE_X, oy + A.EYE_ROW)
    if lashes:
        c.paste(["o"], ox + A.LASH_NEAR[0], oy + A.LASH_NEAR[1])
        c.paste(["o"], ox + A.LASH_FAR[0], oy + A.LASH_FAR[1])
    for x in A.BLUSH_NEAR + A.BLUSH_FAR:
        c.paste(["p"], ox + x, oy + A.BLUSH_ROW)
    c.paste(A.NOSE, ox + A.NOSE_AT[0], oy + A.NOSE_AT[1])
    c.paste(mouth, ox + A.MOUTH_AT[0], oy + A.MOUTH_AT[1])


@dataclass
class Pose:
    expr: str = "open"
    body_dy: int = 0        # whole body + head vertical offset (bob / hop)
    head_dy: int = 0        # extra head offset relative to body
    head_dx: int = 0
    ear_dy: int = 0
    flick: bool = False
    tail: str = "TAIL"
    scarf: str = "SCARF"
    sprig_dx: int = 0
    legs: dict = field(default_factory=lambda: {"nf": ("stand", 0), "ff": ("stand", 0),
                                                "nh": ("stand", 0), "fh": ("stand", 0)})
    leg_dy: int = 0         # whole-leg vertical shift (airborne)
    fx: list = field(default_factory=list)   # (stamp, x, y)


def paste_leg(c, key, pose_name, dx, dy):
    g = A.LEG[pose_name]
    lx, gy = LEGS_O[key]
    x = lx - A.LEG_X[pose_name] + dx
    y = gy - (len(g) - 1) + dy
    if pose_name in ("lift", "pass", "tuck", "crouch"):
        # these stamps are shorter: they hang from the same hip height as "stand"
        y = gy - (len(A.LEG["stand"]) - 1) + dy
        if pose_name == "crouch":
            y = gy - (len(g) - 1) + dy
    c.paste(g, x, y, remap=DARKER if key[0] == "f" else None)


def frame(p: Pose) -> Canvas:
    c = Canvas()
    by = p.body_dy
    # far legs, then near legs (all behind the body)
    for key in ("fh", "ff", "nh", "nf"):
        name, dx = p.legs[key]
        paste_leg(c, key, name, dx, p.leg_dy)   # legs stay planted; only airborne frames move them
    c.paste(getattr(A, p.tail), TAIL_O[0], TAIL_O[1] + by)
    c.paste(A.BODY_SE, BODY_O[0], BODY_O[1] + by)
    c.paste(getattr(A, p.scarf), SCARF_O[0], SCARF_O[1] + by)
    h, M = head_layer(p.expr, p.ear_dy, p.flick, p.sprig_dx)
    c.paste(h.k, HEAD_O[0] - M + p.head_dx, HEAD_O[1] - M + by + p.head_dy)
    for st, x, y in p.fx:
        c.paste(st, x, y)
    return c


def mirror_join(half):
    return [r + r[::-1] for r in half]


HEAD_FRONT = mirror_join(A.HEAD_FRONT_HALF)
BODY_FRONT = mirror_join(A.BODY_FRONT_HALF)


def front_head_layer(expr="open"):
    M = 14
    W = len(HEAD_FRONT[0])
    c = Canvas(W + 2 * M, len(HEAD_FRONT) + 2 * M)
    ex, ey = A.F_EAR_AT
    c.paste(A.EAR_NEAR, M + ex, M + ey)
    c.paste(mirror(A.EAR_NEAR), M + W - ex - len(A.EAR_NEAR[0]), M + ey)
    (lx, ly), (rx, ry) = A.F_NUB_AT
    c.paste(A.NUB, M + lx, M + ly)
    c.paste(mirror(A.NUB), M + rx, M + ry)
    c.paste(HEAD_FRONT, M, M)
    en, _, mouth, lashes = FACES[expr]
    for x in A.F_EYE_X:
        c.paste(en, M + x, M + A.F_EYE_ROW)
    if lashes:
        for (lx, ly) in A.F_LASH:
            c.paste(["o"], M + lx, M + ly)
    for x in A.F_BLUSH:
        c.paste(["p"], M + x, M + A.F_BLUSH_ROW)
    c.paste(A.NOSE, M + A.F_NOSE_AT[0], M + A.F_NOSE_AT[1])
    c.paste(mouth, M + A.F_MOUTH_AT[0], M + A.F_MOUTH_AT[1])
    # crown: left half + mirrored right half, then one ink rim
    g = [["."] * (W + 4) for _ in range(12)]
    def put(st, x, y):
        for j, r in enumerate(st):
            for i, ch in enumerate(r):
                if ch != ".":
                    g[y + j][x + i] = ch
    for st, x, y in A.F_CROWN_HALF:
        put(st, x + 2, y + 3)
        put(mirror(st), W - x - len(st[0]) + 2, y + 3)
    crown = layer_outline(["".join(r) for r in g])
    c.paste(crown, M - 2 - 1, M - 3 - 1)
    return c, M


def front_frame(expr="open"):
    c = Canvas()
    hind = A.LEG["stand"][:-2] + A.LEG["stand"][-2:]
    for x in (27, 49):            # hind legs peeking out behind, darker, 2 px higher (further away)
        c.paste(hind, x, 73 - len(hind) + 1, remap=DARKER)
    for x in (33, 43):            # front legs, symmetric about x = 40
        c.paste(A.LEG["stand"], x, 75 - len(A.LEG["stand"]) + 1)
    c.paste(BODY_FRONT, 25, 47)
    c.paste(A.SCARF_FRONT, 27, 44)
    h, M = front_head_layer(expr)
    c.paste(h.k, 23 - M, 19 - M)
    return c
