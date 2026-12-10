"""Warm, hue-shifted storybook palette shared by every pixel-forest generator.

Shadows drift toward plum / cool brown, highlights toward peach / cream, so the
pixel art keeps the soft watercolour warmth of the 小鹿 style refs. No pure black:
the outline is a dark warm brown.
"""

OUTLINE = (74, 44, 36)        # dark warm brown outline (never black)
OUTLINE_SOFT = (112, 70, 58)  # inner lines (legs behind body, mouth)

# fawn fur ramp: plum-brown shadow -> caramel -> peach highlight
FUR = [(132, 78, 66), (176, 108, 72), (210, 140, 88), (234, 176, 118), (248, 210, 158)]
CREAM = [(212, 176, 150), (238, 216, 188), (252, 240, 220)]
PINK = [(220, 128, 136), (240, 164, 162), (252, 200, 190)]
HOOF = (96, 58, 52)
EYE = (62, 38, 40)
EYE_HI = (255, 250, 240)
NOSE = (84, 50, 48)
ANTLER = [(140, 92, 70), (176, 124, 90), (206, 158, 112)]
FLOWER_W = [(226, 206, 206), (252, 246, 238)]
FLOWER_P = [(226, 140, 160), (246, 182, 190)]
FLOWER_C = (248, 204, 92)
LEAF = [(84, 122, 76), (118, 158, 86), (160, 192, 104)]

# forest props
BARK = [(92, 60, 56), (128, 84, 66), (164, 114, 80), (196, 150, 104)]
CANOPY = [(58, 104, 82), (84, 138, 84), (126, 172, 92), (182, 210, 112)]
PINE = [(44, 88, 84), (62, 118, 96), (96, 152, 104), (150, 190, 120)]
CAP_RED = [(168, 64, 72), (214, 96, 88), (240, 140, 112)]
STEM = [(206, 184, 160), (236, 222, 200), (252, 244, 228)]
WOOD = [(120, 78, 60), (160, 108, 74), (198, 146, 96), (226, 186, 132)]
LANTERN_GLOW = [(250, 196, 96), (255, 230, 150), (255, 248, 210)]
IRON = [(70, 62, 70), (98, 88, 96), (132, 120, 124)]
FLAG = [(200, 72, 80), (236, 112, 104), (250, 162, 140)]

# team scarf key colours (replaced at runtime by each team's colour ramp)
SCARF_KEY = [(255, 0, 255), (200, 0, 200), (140, 0, 140)]
