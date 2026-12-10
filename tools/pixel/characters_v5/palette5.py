"""v5 palette = the shared v4 scene palette (tools/pixel/characters_v4/palette4.py, unchanged)
plus a handful of additions for the hand-drawn fawn. Every sprite pixel maps to one ASCII key.

Additions vs v4 (documented in docs/pixel-forest/CHARACTERS_V5.md):
  peach   (255,224,176)  warm highlight on the light-honey coat
  TEAM_*  three recolourable scarf KEY colours (dark / base / light). They appear nowhere else
          in the sprite, so a game can swap them for any team ramp at load time.
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "characters_v4"))
from palette4 import INK, WHITE, RAMPS, R, all_colours as v4_colours  # noqa: E402

PEACH = (255, 224, 176)
TEAM_KEYS = {  # default team colour = red-pink; these exact RGBs are the recolour keys
    "dark": (150, 44, 78),
    "base": (214, 72, 104),
    "light": (246, 128, 146),
}

# ASCII key -> RGB.  '.' = transparent.
KEY: dict[str, tuple[int, int, int]] = {
    "o": INK,                  # outline (warm dark plum-brown, 1 px)
    "1": R("honey", 0),        # deepest coat shadow / soft inner line
    "2": R("honey", 1),        # caramel shadow (deep)
    "3": R("honey", 2),        # caramel shadow
    "4": R("honey", 3),        # light-honey coat base
    "5": PEACH,                # peach highlight            (NEW)
    "C": R("cream", 1),        # cream shade
    "c": R("cream", 2),        # cream belly / muzzle
    "w": R("cream", 3),        # white spots, tail tip
    "W": WHITE,                # eye highlights, sparkles
    "P": R("pink", 1),         # inner-ear depth, tongue
    "p": R("pink", 2),         # inner ear, blush, flowers
    "q": R("pink", 3),         # inner-ear light
    "k": R("cocoa", 0),        # hoof shade
    "e": R("cocoa", 1),        # hoof / iris dark
    "E": R("cocoa", 2),        # iris glint, antler
    "n": R("cocoa", 3),        # antler light
    "j": R("yellow", 1),       # flower centre shade
    "y": R("yellow", 2),       # flower centre / yellow petals
    "Y": R("yellow", 3),       # yellow petal light, sparkle
    "h": R("green", 1),        # leaf dark
    "g": R("green", 2),        # leaf
    "G": R("green", 3),        # leaf light
    "r": TEAM_KEYS["dark"],    # scarf (team key, recolourable)   (NEW)
    "s": TEAM_KEYS["base"],    # scarf (team key)                 (NEW)
    "u": TEAM_KEYS["light"],   # scarf (team key)                 (NEW)
}

# far-side legs/ear: each coat key steps one shade darker down its own ramp
DARKER = {"5": "4", "4": "3", "3": "2", "2": "1", "c": "C", "C": "3", "w": "c",
          "e": "k", "E": "e", "p": "P", "q": "p", "n": "E"}

# other teams (stand-in recolours for the mock) — taken from existing ramps, no new colours
TEAM_RECOLOURS = {
    "red-pink (default)": [TEAM_KEYS["dark"], TEAM_KEYS["base"], TEAM_KEYS["light"]],
    "navy": [R("blue", 0), R("blue", 1), R("blue", 2)],
    "pink": [R("pink", 0), R("pink", 1), R("pink", 2)],
    "yellow": [R("yellow", 0), R("yellow", 1), R("yellow", 2)],
    "sky": [R("blue", 1), R("blue", 2), R("blue", 3)],
}


def scene_palette() -> list[tuple[int, int, int]]:
    cols = list(v4_colours())
    for c in [PEACH, *TEAM_KEYS.values()]:
        if c not in cols:
            cols.append(c)
    return cols


if __name__ == "__main__":
    print(len(v4_colours()), "v4 colours +", len(scene_palette()) - len(v4_colours()), "=", len(scene_palette()))
