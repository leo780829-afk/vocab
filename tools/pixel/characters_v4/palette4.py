"""ONE shared palette for the whole v4 race scene: characters, props and background.

Every colour on the board comes from here. Each material is a short hue-shifted ramp,
dark -> light: shadows drift to cool plum/blue, highlights to warm butter/peach
(watercolour-storybook warmth). The shader (stack4.shade) only ever moves a voxel
up or down *its own ramp*, so lighting can never invent a new colour.
"""
from __future__ import annotations

INK = (66, 40, 50)          # the one outline colour: 1 art-px warm dark plum-brown
WHITE = (255, 251, 238)     # eye highlights, sparkles

RAMPS: dict[str, list[tuple[int, int, int]]] = {
    "honey": [(125, 72, 62), (186, 112, 64), (226, 154, 84), (246, 196, 122)],
    "cream": [(196, 150, 132), (230, 196, 162), (248, 228, 196), (255, 246, 226)],
    "fox":   [(146, 58, 56), (206, 94, 54), (240, 138, 68), (255, 184, 104)],
    "cocoa": [(78, 46, 58), (112, 68, 66), (150, 96, 80), (186, 134, 102)],
    "blue":  [(48, 62, 122), (64, 104, 176), (100, 160, 220), (170, 212, 242)],
    "pink":  [(166, 80, 110), (214, 120, 146), (242, 166, 180), (255, 214, 214)],
    "yellow": [(182, 122, 46), (226, 176, 62), (250, 214, 92), (255, 240, 160)],
    "green": [(46, 88, 76), (70, 122, 76), (106, 160, 82), (156, 198, 98), (206, 228, 138)],
    "red":   [(140, 48, 70), (200, 74, 72), (238, 122, 88)],
    "grey":  [(94, 88, 116), (144, 140, 162), (204, 200, 214)],
    "sand":  [(168, 112, 82), (210, 158, 106), (236, 198, 140), (250, 226, 178)],
    "sky":   [(206, 232, 240), (234, 246, 242)],
}

# convenience names: ramp[i]
def R(name: str, i: int) -> tuple[int, int, int]:
    return RAMPS[name][i]


# colour -> (ramp, index)
LOOKUP: dict[tuple[int, int, int], tuple[str, int]] = {}
for _n, _r in RAMPS.items():
    for _i, _c in enumerate(_r):
        LOOKUP[_c] = (_n, _i)

# The base ("albedo") tone of a ramp that the shader treats as "lit at 0".
BASE = {n: (2 if len(r) >= 4 else 1) for n, r in RAMPS.items()}
BASE["green"] = 2


def all_colours() -> list[tuple[int, int, int]]:
    cols = [INK, WHITE]
    for r in RAMPS.values():
        cols += r
    return cols


if __name__ == "__main__":
    print(len(all_colours()), "colours in the shared v4 palette")
