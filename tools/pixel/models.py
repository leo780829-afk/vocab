"""Voxel sculpts for the pixel forest, built with the sprite-stacking skill's own
`articulate.VoxelVolume` (x right, y = front, z up).

These volumes are only used to *draw the four orthographic views* consistently
(same length/width/height in every view). The game assets are the slice strips that
`views_to_slices.py` carves back out of those view sheets.
"""
from __future__ import annotations

import math
import os
import sys

SKILL = os.path.expanduser("~/.claude/skills/sprite-stacking/scripts")
sys.path.insert(0, SKILL)
from articulate import VoxelVolume  # noqa: E402

from palette import (  # noqa: E402
    FUR, CREAM, PINK, HOOF, EYE, EYE_HI, NOSE, ANTLER, FLOWER_W, FLOWER_P, FLOWER_C, LEAF,
    BARK, CANOPY, PINE, CAP_RED, STEM, WOOD, LANTERN_GLOW, IRON, FLAG,
)


def ellipsoid(v: VoxelVolume, cx, cy, cz, rx, ry, rz, col, pred=None):
    for z in range(max(0, int(cz - rz - 1)), min(v.H, int(cz + rz + 2))):
        for y in range(max(0, int(cy - ry - 1)), min(v.L, int(cy + ry + 2))):
            for x in range(max(0, int(cx - rx - 1)), min(v.W, int(cx + rx + 2))):
                d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2
                if d <= 1.0 and (pred is None or pred(x, y, z)):
                    v.set(x, y, z, col if not callable(col) else col(x, y, z))


# ----------------------------------------------------------------------------- fawn
def fawn() -> VoxelVolume:
    """Chibi storybook fawn: big head, flower crown, little antlers, spotted back."""
    W, L, H = 30, 44, 50
    v = VoxelVolume(W, L, H)
    cx = (W - 1) / 2  # symmetric so the stack spins on its own axis

    # legs: 4px posts (2px stay inside the view outline), hooves at the bottom
    for lx in (cx - 4, cx + 4):
        for ly in (12.5, 28.5):
            v.box(lx - 1.5, lx + 1.5, ly - 1.5, ly + 1.5, 0, 2, HOOF)
            v.box(lx - 1.5, lx + 1.5, ly - 1.5, ly + 1.5, 3, 15, FUR[2])
    for lx in (cx - 4, cx + 4):  # hind haunches
        ellipsoid(v, lx, 13, 17, 3.6, 5.0, 5.0, FUR[2])

    def body_col(x, y, z):
        if z < 16:
            return CREAM[1]
        if z >= 21 and (x * 7 + y * 3) % 11 == 0 and abs(x - cx) < 5:
            return CREAM[2]
        return FUR[2]
    ellipsoid(v, cx, 20.5, 19.5, 7.0, 11.5, 6.5, body_col)

    ellipsoid(v, cx, 8.0, 23.5, 2.4, 2.4, 3.4, lambda x, y, z: CREAM[2] if y < 8 else FUR[2])  # tail

    for i in range(9):  # neck + cream chest ruff
        t = i / 8
        ellipsoid(v, cx, 28 + 4 * t, 22 + 8 * t, 3.8, 3.6, 3.6, lambda x, y, z: CREAM[1] if y > 30 + 3 * t else FUR[2])

    ellipsoid(v, cx, 34, 35, 7.0, 6.8, 6.4, FUR[2])            # big round head
    ellipsoid(v, cx, 40.5, 32.5, 3.6, 3.0, 2.8, CREAM[2])      # muzzle
    v.box(cx - 1, cx + 1, 42, 43, 33, 34, NOSE)
    for s in (-1, 1):
        ex = cx + s * 6.0
        v.box(ex - 0.5, ex + 0.5, 35, 37, 34, 37, EYE)           # big friendly eye
        v.box(ex - 0.5, ex + 0.5, 37, 37, 36, 36, EYE_HI)        # sparkle
        v.box(ex - 0.5, ex + 0.5, 37, 38, 32, 32, PINK[1])       # blush
    for s in (-1, 1):  # ears: wide flat ovals, pink inside
        ellipsoid(v, cx + s * 10, 32.5, 40, 4.4, 2.2, 2.6, lambda x, y, z: PINK[1] if y >= 33 else FUR[3])
    for s in (-1, 1):  # little antlers, 2px so they never blink while turning
        v.box(cx + s * 3 - 0.5, cx + s * 3 + 0.5, 32.5, 33.5, 40, 46, ANTLER[1])
        v.box(cx + s * 4 - 0.5, cx + s * 5 + 0.5, 32.5, 33.5, 44, 44, ANTLER[2])
    for k in range(12):  # flower crown
        a = k / 12 * math.tau
        fx, fy = cx + math.cos(a) * 6.0, 33.5 + math.sin(a) * 5.8
        if k % 2 == 0:
            col = FLOWER_W[1] if k % 4 == 0 else FLOWER_P[1]
            v.box(fx - 1, fx + 1, fy - 1, fy + 1, 40, 41, col)
            v.set(fx, fy, 41, FLOWER_C)
        else:
            v.box(fx - 0.5, fx + 0.5, fy - 0.5, fy + 0.5, 40, 40, LEAF[1])
    v.shade_surface(warm_top=1.08, cool_shadow=0.82, z_ao_min=0.9)
    return v


# ----------------------------------------------------------------------------- props
def tree() -> VoxelVolume:
    v = VoxelVolume(32, 32, 50)
    c = 15.5
    v.cyl_z(c, c, 3.4, 0, 18, BARK[2])
    v.cyl_z(c, c, 4.6, 0, 2, BARK[1])  # root flare
    for (dx, dy, dz, r) in [(0, 0, 32, 12), (-6, 3, 26, 8), (6, -3, 27, 8), (3, 6, 38, 8), (-3, -5, 40, 7), (0, 0, 44, 6)]:
        v.foliage_tuft(c + dx, c + dy, dz, r, r, r * 0.9, CANOPY[2], CANOPY[3], CANOPY[1], seed=int(dx * 7 + dy * 3 + dz))
    # a few warm apples / blossoms on the canopy
    for (x, y, z) in [(6, 15, 31), (25, 18, 30), (15, 5, 33), (16, 27, 29), (11, 20, 41)]:
        v.box(x - 0.5, x + 0.5, y - 0.5, y + 0.5, z, z + 1, FLAG[1])
    v.shade_surface(warm_top=1.1, cool_shadow=0.8)
    return v


def pine() -> VoxelVolume:
    v = VoxelVolume(26, 26, 52)
    c = 12.5
    v.cyl_z(c, c, 2.6, 0, 10, BARK[2])
    for i, (z0, z1, r0) in enumerate([(8, 22, 12), (19, 33, 9.5), (30, 43, 7), (40, 51, 4.5)]):
        for z in range(z0, z1 + 1):
            t = (z - z0) / max(1, z1 - z0)
            r = r0 * (1 - t) + 1.2
            col = PINE[2] if z < z1 - 3 else PINE[3]
            v.cyl_z(c, c, r, z, z, col)
            if z == z0:
                v.cyl_z(c, c, r, z, z, PINE[1])
    v.shade_surface(warm_top=1.1, cool_shadow=0.8)
    return v


def mushroom() -> VoxelVolume:
    v = VoxelVolume(26, 26, 28)
    c = 12.5
    v.cyl_z(c, c, 4.2, 0, 13, STEM[1])
    v.cyl_z(c, c, 5.0, 0, 1, STEM[0])
    # domed cap
    for z in range(11, 27):
        t = (z - 11) / 15
        r = 12.2 * math.sqrt(max(0.0, 1 - t * t * 0.95))
        v.cyl_z(c, c, r, z, z, CAP_RED[1] if z > 12 else STEM[0])
    # cream spots on the cap
    for (a, rr, z) in [(0.3, 8, 20), (1.9, 8, 19), (3.4, 7, 21), (4.8, 8, 19), (0, 0, 26), (2.6, 4, 25), (5.4, 4, 25)]:
        x, y = c + math.cos(a) * rr, c + math.sin(a) * rr
        v.box(x - 1, x + 1, y - 1, y + 1, z - 1, z + 1, STEM[2])
    v.shade_surface(warm_top=1.1, cool_shadow=0.82)
    return v


def stump() -> VoxelVolume:
    v = VoxelVolume(26, 26, 16)
    c = 12.5
    v.cyl_z(c, c, 10.5, 0, 2, BARK[1])
    v.cyl_z(c, c, 9.4, 3, 13, BARK[2])
    v.cyl_z(c, c, 9.4, 14, 14, WOOD[3])
    for r in (2.5, 5.5, 8.0):
        v.cyl_z(c, c, r + 0.7, 14, 14, WOOD[2], r_in=r)
    # a tiny sprout on top
    v.box(c + 3, c + 4, c - 1, c, 15, 15, LEAF[2])
    v.shade_surface(warm_top=1.08, cool_shadow=0.8)
    return v


def lantern() -> VoxelVolume:
    v = VoxelVolume(18, 18, 42)
    c = 8.5
    v.box(c - 4, c + 4, c - 4, c + 4, 0, 2, IRON[1])         # foot
    v.box(c - 1, c + 1, c - 1, c + 1, 3, 26, WOOD[1])        # post (3px)
    v.box(c - 4, c + 4, c - 4, c + 4, 27, 28, IRON[1])       # lantern floor
    v.box(c - 3.5, c + 3.5, c - 3.5, c + 3.5, 29, 35, LANTERN_GLOW[1], emissive=True)
    for sx in (-1, 1):                                       # corner frame posts (2px)
        for sy in (-1, 1):
            v.box(c + sx * 3.5 - 0.5, c + sx * 3.5 + 0.5, c + sy * 3.5 - 0.5, c + sy * 3.5 + 0.5, 29, 35, IRON[0])
    for z, r in ((36, 5), (37, 4), (38, 3), (39, 2)):        # roof
        v.box(c - r, c + r, c - r, c + r, z, z, IRON[1] if z < 38 else IRON[2])
    v.box(c - 0.5, c + 0.5, c - 0.5, c + 0.5, 40, 41, IRON[2])
    v.shade_surface(warm_top=1.08, cool_shadow=0.82)
    return v


def signpost() -> VoxelVolume:
    v = VoxelVolume(24, 10, 34)
    c = 11.5
    v.box(c - 1, c + 1, 3.5, 5.5, 0, 30, WOOD[1])              # post (3px)
    v.box(2, 21, 3, 6, 21, 28, WOOD[2])                       # board
    v.box(22, 22, 3.5, 5.5, 22, 27, WOOD[2])                  # arrow tip
    v.box(23, 23, 4, 5, 24, 25, WOOD[2])
    v.box(2, 21, 3, 6, 28, 28, WOOD[3])                       # lit top edge
    v.box(5, 18, 6, 6, 24, 25, WOOD[0])                       # carved stripe (front face)
    v.box(5, 18, 3, 3, 24, 25, WOOD[0])
    for (x, y) in [(c - 3, 5), (c + 3, 4)]:                    # grass tufts at the foot
        v.box(x - 1, x, y, y + 1, 0, 2, LEAF[1])
    v.shade_surface(warm_top=1.08, cool_shadow=0.82)
    return v


def flag() -> VoxelVolume:
    # The goal flag spins about its pole, so a round grassy base centred on the pole keeps the
    # bounding box centred there (skill rule: a base reaching further on one side orbits off-axis).
    v = VoxelVolume(32, 32, 44)
    c = 15.5
    v.cyl_z(c, c, 14.5, 0, 1, LEAF[1])                        # grass disc
    v.cyl_z(c, c, 4.2, 2, 3, WOOD[1])                         # wooden foot
    v.box(c - 1, c + 1, c - 1, c + 1, 3, 42, WOOD[2])         # pole (3px)
    v.box(c - 1, c + 1, c - 1, c + 1, 43, 43, FLOWER_C)       # gold knob
    for z in range(30, 42):                                    # pennant, 2px thick, tapering
        t = (z - 30) / 11
        length = round(13 * (1 - abs(t - 0.5) * 1.4))
        col = FLAG[1] if (z // 2) % 2 else FLAG[2]
        v.box(c + 2, c + 1 + max(2, length), c - 0.5, c + 0.5, z, z, col)
    v.shade_surface(warm_top=1.08, cool_shadow=0.82)
    return v


MODELS = {
    "fawn": fawn,
    "tree": tree,
    "pine": pine,
    "mushroom": mushroom,
    "stump": stump,
    "lantern": lantern,
    "signpost": signpost,
    "flag": flag,
}
