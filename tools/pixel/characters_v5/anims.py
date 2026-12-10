"""Frame-by-frame pose tables for the fawn (fixed SE view). Every number is a whole-pixel offset."""
from __future__ import annotations

from fawn_build import Pose
import fawn_art as A

FPS = {"idle": 6, "walk": 12, "celebrate": 10}


def L(nf, ff, nh, fh):
    """legs: each is (stamp name, dx)"""
    return {"nf": nf, "ff": ff, "nh": nh, "fh": fh}


ST = ("stand", 0)
IDLE = [
    Pose(),
    Pose(tail="TAIL_WAG"),
    Pose(body_dy=1),
    Pose(body_dy=1, expr="blink", tail="TAIL_WAG"),
    Pose(flick=True),
    Pose(tail="TAIL_WAG", flick=True),
]

# diagonal-pair gait: pair A = near-front + far-hind, pair B = far-front + near-hind
_R, _P, _S, _LI, _PA = ("reach", 0), ("push", 0), ("stand", 0), ("lift", 0), ("pass", 1)
WALK = [
    Pose(legs=L(_R, _P, _P, _R), body_dy=0, ear_dy=1, scarf="SCARF_TRAIL"),              # contact A
    Pose(legs=L(_S, _LI, _LI, _S), body_dy=1, ear_dy=1, sprig_dx=-1),                    # down
    Pose(legs=L(("stand", -1), _PA, _PA, ("stand", -1)), body_dy=0, tail="TAIL_WAG"),    # passing
    Pose(legs=L(_P, ("reach", 0), ("reach", 0), _P), body_dy=-1, sprig_dx=-1,
         scarf="SCARF_TRAIL", tail="TAIL_WAG"),                                          # up
    Pose(legs=L(_P, _R, _R, _P), body_dy=0, ear_dy=1, scarf="SCARF_TRAIL"),              # contact B
    Pose(legs=L(_LI, _S, _S, _LI), body_dy=1, ear_dy=1, sprig_dx=-1),                    # down
    Pose(legs=L(_PA, ("stand", -1), ("stand", -1), _PA), body_dy=0, tail="TAIL_WAG"),    # passing
    Pose(legs=L(("reach", 0), _P, _P, ("reach", 0)), body_dy=-1, sprig_dx=-1,
         scarf="SCARF_TRAIL", tail="TAIL_WAG"),                                          # up
]

CR = ("crouch", 0)
TU = ("tuck", 0)
SP, SPS, HT = A.SPARKLE, A.SPARKLE_S, A.HEART
CELEBRATE = [
    Pose(expr="happy_smile", body_dy=2, legs=L(CR, CR, CR, CR), ear_dy=1),                     # crouch
    Pose(expr="happy", body_dy=-3, leg_dy=-1, scarf="SCARF_FLY", ear_dy=1,
         legs=L(("push", 0), ("push", 0), ("push", 0), ("push", 0))),                         # launch
    Pose(expr="happy", body_dy=-8, leg_dy=-8, legs=L(TU, TU, TU, TU), scarf="SCARF_FLY",
         ear_dy=1, tail="TAIL_WAG", fx=[(SPS, 12, 24), (SPS, 66, 18)]),                          # rise
    Pose(expr="happy", body_dy=-10, leg_dy=-10, legs=L(TU, TU, TU, TU), scarf="SCARF_FLY",
         fx=[(SP, 7, 16), (SP, 67, 8), (HT, 64, 30), (SPS, 4, 40)]),                             # apex
    Pose(expr="happy", body_dy=-10, leg_dy=-10, legs=L(TU, TU, TU, TU), scarf="SCARF_FLY",
         tail="TAIL_WAG", fx=[(SPS, 9, 18), (SPS, 69, 10), (HT, 65, 27), (HT, 6, 30), (SP, 2, 44)]),  # hold
    Pose(expr="happy", body_dy=-5, leg_dy=-5, scarf="SCARF_TRAIL", ear_dy=-1,
         fx=[(HT, 66, 23), (HT, 7, 26), (SPS, 70, 40)]),                                         # fall
    Pose(expr="happy", body_dy=2, legs=L(CR, CR, CR, CR), ear_dy=1, scarf="SCARF_TRAIL",
         fx=[(HT, 66, 20), (SPS, 6, 24)]),                                                       # land squash
    Pose(expr="happy_smile", tail="TAIL_WAG", fx=[(SPS, 67, 18)]),                               # recover
]

ANIMS = {"idle": IDLE, "walk": WALK, "celebrate": CELEBRATE}
