"""Hand-authored pixel maps for the v5 fawn (小鹿), traditional Q版 sprite style.

Every part is an ASCII grid of palette keys (palette5.KEY); '.' = transparent.
Parts are pasted at WHOLE-PIXEL offsets only (see fawn_build.py) — no rotation, no scaling,
no resampling, no 3D. Faces are stamps that are pasted at one fixed offset inside the head,
so every frame with the same expression has a pixel-identical face.

Coordinates: HEAD maps are in "head space" (pasted at head origin); offsets for ears / nubs /
crown / face stamps below are in head space as well.
"""
from __future__ import annotations


def grid(s: str) -> list[str]:
    rows = [r for r in s.strip("\n").split("\n")]
    w = max(len(r) for r in rows)
    return [r.ljust(w, ".") for r in rows]


# ----------------------------------------------------------------------------------------------
# SE (right-front 3/4) HEAD — round chibi head, cream muzzle toward the facing (right) side.
# Muzzle / face centre line MX = 25 (pixel boundary between cols 24 and 25).
MX = 27
HEAD_SE = grid("""
....................oooooooo....................
.................ooo55444444ooo.................
...............oo55544444444444oo...............
.............oo544444444444444444oo.............
............o5544444444444444444444o............
...........o554444444444444444444444o...........
..........o54444444444444444444444444o..........
..........o44444444444444444444444444o..........
.........o4444444444444444444444444444o.........
.........o4444444444444444444444444443o.........
........o444444444444444444444444444433o........
........o444444444444444444444444444333o........
........o444444444444444444444444443333o........
........o444444444444444444444444433333o........
........o444444444444444444444444433333o........
........o44444444444444444cc44444444333o........
........o4444444444444444cccc4444444333o........
........o4444444444444444cccc4444443333o........
........o444444444444444cccccc444443333o........
.........o44444444444444cccccc44443333o.........
.........o4444444444444cccccccc4433333o.........
..........o44444444444cccccccccc33333o..........
..........o44444444444ccccccccCC33332o..........
...........o333444444ccccccccccCC332o...........
............o33334444ccccccccccCC332o...........
..............o3333333ccccccccCC332o............
................o333333CCCCCCCC332o.............
...................o33333CCCCC32o...............
......................ooooooooo.................
""")

# near (left) ear: big upright leaf, pink inside.  Pasted behind the head.
EAR_NEAR = grid("""
ooo..............
o54ooo...........
o44ppp4oo........
.o4pppppq4oo.....
.o4ppppppqqq4o...
..o4pppppppqq44o.
..o34ppppppppqq4o
...o34ppppppppp4o
....o34PPpppppp4o
.....o334PPpp444o
......oo33444444o
........oo33444o.
..........ooooo..
""")
EAR_NEAR_AT = (-3, -5)
# ear-flick variant: tip drops 1 px (pasted at the same offset)
EAR_NEAR_FLICK = grid("""
.................
oooo.............
o54pooo..........
.o4ppppqoo.......
.o4ppppppqq4oo...
..o4pppppppqq44o.
..o34ppppppppqq4o
...o34ppppppppp4o
....o34PPpppppp4o
.....o334PPpp444o
......oo33444444o
........oo33444o.
..........ooooo..
""")
# far (right) ear = mirror of the near ear, one shade darker (it is on the shadow side)
EAR_FAR_AT = (34, -5)

# antler nubs (tiny), behind the crown
NUB = grid("""
.oo.
onEo
onEo
oEEo
oEEo
oEEo
""")
NUB_NEAR_AT = (18, -7)
NUB_FAR_AT = (27, -7)

# flower crown: hand-placed flower / leaf stamps (head space, top-left of each stamp)
FLOWER_PINK = grid("""
.pp.
pqyp
pyjp
.PP.
""")
FLOWER_WHITE = grid("""
.WW.
WWyW
wyjw
.ww.
""")
FLOWER_YELLOW = grid("""
.YY.
YYjY
yjjy
.yy.
""")
LEAF_L = grid("""
Gg
hg
""")
LEAF_R = grid("""
gG
gh
""")
CROWN = [  # (stamp, x, y) in head space, drawn in order; the union gets a 1 px ink rim
    (LEAF_L, 9, 5), (FLOWER_PINK, 10, 2), (LEAF_L, 14, 1), (FLOWER_WHITE, 15, -1),
    (FLOWER_YELLOW, 19, -2), (LEAF_R, 23, -2), (FLOWER_PINK, 24, -2), (LEAF_R, 28, -1),
    (FLOWER_WHITE, 29, 0), (LEAF_R, 33, 2), (FLOWER_PINK, 34, 3), (LEAF_R, 37, 6),
]
# trailing sprig at the back of the crown (moves 1 px in the walk)
SPRIG = grid("""
.gG
hg.
""")
SPRIG_AT = (7, 6)

# ---- face stamps (head space). Eyes: 4x7 near, 3x7 far, same rows, symmetric about MX ----
EYE_ROW = 11
NEAR_EYE_X, FAR_EYE_X = 16, 33        # inner edges 21 and 33 -> both 6 px from MX=27
EYE_NEAR_OPEN = grid("""
.ooo.
ooooo
oWooo
ooooo
ooeeo
oeeWo
oEEeo
.ooo.
""")
EYE_FAR_OPEN = grid("""
.oo.
oooo
oWoo
oooo
oeeo
oeWo
oEeo
.oo.
""")
EYE_NEAR_BLINK = grid("""
.....
.....
.....
.....
.....
ooooo
.ooo.
.....
""")
EYE_FAR_BLINK = grid("""
....
....
....
....
....
oooo
.oo.
....
""")
EYE_NEAR_HAPPY = grid("""
.....
.....
.....
.ooo.
o...o
o...o
.....
.....
""")
EYE_FAR_HAPPY = grid("""
....
....
....
.oo.
o..o
o..o
....
....
""")
LASH_NEAR = (15, 11)     # 1 soft lash pixel at the outer-top corner of each eye (mirrored)
LASH_FAR = (37, 11)

NOSE_AT = (25, 22)
NOSE = grid("""
oooo
.oo.
""")
MOUTH_AT = (25, 24)
MOUTH_SMILE = grid("""
1..1
.11.
""")
MOUTH_CHEER = grid("""
oooo
oPPo
.oo.
""")
BLUSH_ROW = 20
BLUSH_NEAR = (17, 18)    # columns; mirrored about MX -> 35, 36
BLUSH_FAR = (35, 36)

# ----------------------------------------------------------------------------------------------
# BODY (SE): compact round barrel, rump to the back-left, cream chest at the front-right,
# white fawn spots on the back.
BODY_SE = grid("""
.........oooooooooooooooo...........
......ooo5544444444444444ooo........
....oo554ww44444ww444w444444oo......
...o5444ww44444444444ww4cccccco.....
..o4w4444444ww44w444444cccccccco....
.o44444w444444444444w4cccccccccco...
.o444444444w444444444ccccccccccco...
.o44444444444444444444ccccccccccco...
.o4444444444444444444cccccccccccco...
.o4444444444444444443cccccccccccco...
.o4444444444444433333ccccccccccccco..
..o4444444443333333333cccccccccccCo..
...o444443333333333333ccccccccccCCo..
....oo3333333333333333cccccccccCCCo..
......ooo3333333333333ccccccCCCCCo...
.........oooooooooooooooccccCCCCo....
.......................oooooooo......
""")

# short white-tipped tail, sticks up at the rump
TAIL = grid("""
.oo...
owwo..
owwo..
o44o..
.o44o.
..o34o
...oo.
""")
TAIL_WAG = grid("""
..oo..
.owwo.
.owwo.
.o44o.
.o44o.
..o34o
...oo.
""")

# scarf (team key colours r/s/u): band under the chin + knot + two trailing tails
SCARF = grid("""
............................
............................
...oo....................oo.
..ousoo...............ooouso
..ossuuoo..........ooouusso.
..orssuuuooooooooooouussso..
.oorrssssuuuuuuuuuusssrro...
ousoorrrssssssssssssrroo....
ousssoorrrrrrrrrrrrroo......
orsssro.oooooooooooo........
.orrsso.....................
..orrro.....................
...ooo......................
""")
SCARF_TRAIL = grid("""
............................
............................
...oo....................oo.
..ousoo...............ooouso
..ossuuoo..........ooouusso.
..orssuuuooooooooooouussso..
.oorrssssuuuuuuuuuusssrro...
.ousorrrssssssssssssrroo....
ousssoorrrrrrrrrrrrroo......
ousssro.oooooooooooo........
.orrrso.....................
..oorro.....................
....oo......................
""")
SCARF_FLY = grid("""
............................
............................
...oo....................oo.
..ousoo...............ooouso
..ossuuoo..........ooouusso.
ooorssuuuooooooooooouussso..
ussorssssuuuuuuuuuusssrro...
osssrrrrssssssssssssrroo....
.orrroorrrrrrrrrrrrroo......
..ooo...oooooooooooo........
............................
............................
............................
""")

# ----------------------------------------------------------------------------------------------
# LEG stamps (near-side shading; far legs get palette5.DARKER). Origin = top-left; the leg
# column's left outline is at x=LEG_X[name]. Bottom row of STAND touches the ground.
LEG = {
    "stand": grid("""
o43o
o43o
o43o
o43o
o43o
o43o
o43o
o43o
o43o
o43o
o43o
o43o
o33o
oeeo
okko
oooo
"""),
    "reach": grid("""
o43o..
o43o..
o43o..
o43o..
o43o..
o43o..
o43o..
.o43o.
.o43o.
.o43o.
.o43o.
..o43o
..o33o
..oeeo
..okko
..oooo
"""),
    "push": grid("""
..o43o
..o43o
..o43o
..o43o
..o43o
..o43o
..o43o
.o43o.
.o43o.
.o43o.
.o43o.
o43o..
o33o..
oeeo..
okko..
oooo..
"""),
    "lift": grid("""
..o43o
..o43o
..o43o
..o43o
..o43o
..o43o
..o43o
..o43o
.o43o.
o43o..
oeeo..
okko..
oooo..
"""),
    "pass": grid("""
o43o
o43o
o43o
o43o
o43o
o43o
o43o
o43o
o43o
o43o
o33o
oeeo
okko
oooo
"""),
    "crouch": grid("""
o43o
o43o
o43o
o43o
o43o
o43o
o43o
o43o
o43o
o43o
o33o
oeeo
okko
oooo
"""),
    "tuck": grid("""
o43o..
o43o..
o43o..
o43o..
o43o..
.o43o.
..o43o
..oeeo
..okko
..oooo
"""),
}
LEG_X = {"stand": 0, "reach": 0, "push": 2, "lift": 2, "pass": 0, "crouch": 0, "tuck": 0}

# effects (celebrate)
SPARKLE = grid("""
..Y..
..Y..
YYWYY
..Y..
..Y..
""")
SPARKLE_S = grid("""
.Y.
YWY
.Y.
""")
HEART = grid("""
.oo.oo.
opPoqpo
oPpppPo
.oPpPo.
..oPo..
...o...
""")

# ----------------------------------------------------------------------------------------------
# FRONT (S) still. Left halves are hand-authored and mirrored, so the front face is exactly
# symmetric about the centre line FRONT_MX = 17 (head space). Eye stamps are NOT mirrored
# (highlights stay top-left = one light direction); their outlines are symmetric anyway.
FRONT_MX = 17
HEAD_FRONT_HALF = grid("""
..............ooo
..........oooo554
........oo5554444
.......o554444444
.....oo5444444444
....o544444444444
...o4444444444444
...o4444444444444
..o44444444444444
..o44444444444444
.o444444444444444
.o444444444444444
.o444444444444444
.o444444444444444
.o444444444444444
.o4444444444444cc
.o4444444444444cc
.o444444444444ccc
.o334444444444ccc
..o333444444cccc
..o3333444444cccc
...o33333344ccccc
...o33333333ccccc
....o333333cccccc
.....oo3333cccccc
.......o333CCCCCC
........oo33CCCCC
..........ooooCCC
..............ooo
""")
F_EYE_ROW = 11
F_EYE_X = (6, 23)            # left eye cols 6..10, right eye cols 23..27 (mirror about 17)
F_LASH = ((5, 11), (28, 11))
F_NOSE_AT = (15, 21)
F_MOUTH_AT = (15, 23)
F_BLUSH_ROW = 20
F_BLUSH = (7, 8, 25, 26)
F_EAR_AT = (-8, -6)          # left ear; right ear mirrored to (34 - 17 + 8, -6)
F_NUB_AT = ((11, -7), (19, -7))
F_CROWN_HALF = [  # left half (stamp, x, y); mirrored for the right half
    (LEAF_L, 3, 5), (FLOWER_PINK, 4, 2), (LEAF_L, 8, 1), (FLOWER_WHITE, 9, -1), (LEAF_L, 12, -2),
    (FLOWER_YELLOW, 13, -2),
]

BODY_FRONT_HALF = grid("""
...........oooo
........oooo544
......oo5544444
.....o5444444cc
....o544444cccc
...o444444ccccc
..o4444444ccccc
..o444444cccccc
..o444444cccccc
..o344444cccccc
..o344444cccccc
...o33333cccccc
....o3333cccccc
.....o333cccccc
......oo3CCCCCC
........ooooCCC
............ooo
""")

SCARF_FRONT = grid("""
oo......................oo
ouoo..................oouo
osuuoooooooooooooooooouuso
.ossuuuuuuuuuuuuuuuuuusso.
.orrssssssssssssssssssrro.
..oorrrrrooooooorrrrrroo..
.....oooousssoooooooo.....
........oussssro..........
........osssrrso..........
.........orrrso...........
..........oooo............
""")
