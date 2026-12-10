"""Poses for the articulated rigs: every frame is a set of hinge rotations
(degrees about x / y / z at each part's rig.json pivot) + translations in voxels.

idle 6, walk 8, celebrate 8 frames (same counts and timings as v2/v3 so the game layout is the same).
Rotation signs: +x on a leg swings the foot FORWARD (+y); +y on the LEFT arm/wing raises it outward-up.
"""
from __future__ import annotations

import math

ANIMS = {"idle": 6, "walk": 8, "celebrate": 8}
TIMING_MS = {"idle": 170, "walk": 95, "celebrate": 110}


def _p(**kw):
    return {k: (tuple(v[0]), tuple(v[1])) for k, v in kw.items()}


def pose(name: str, anim: str, i: int):
    """-> (pose dict, jump_px, expression, fx) ; expression in open/blink/happy/cheer."""
    bird = name == "bluetit"
    P = {}
    jump, expr, fx = 0, "open", None
    side_parts = ("wing", 1.0) if bird else ("arm", 1.0)
    limb = side_parts[0]
    if anim == "idle":
        breathe = [0, 0, 1, 1, 1, 0][i]
        P["body"] = ((0, 0, 0), (0, 0, 1.25 * breathe))
        P["head"] = ((0, [0, 2, 3, 2, 0, -1][i] if not bird else [0, 4, 6, 4, 0, -3][i], 0), (0, 0, 0))
        sw = [0, 4, 8, 4, 0, -4][i]
        P[f"{limb}_l"] = ((0, 6 + sw * 0.5 if not bird else 4 + sw, 0), (0, 0, 0))
        P[f"{limb}_r"] = ((0, -6 - sw * 0.5 if not bird else -4 - sw, 0), (0, 0, 0))
        P["tail"] = ((0, 0, [0, 6, 10, 6, 0, -6][i]), (0, 0, 0))
        tw = [0, 0, 0, 14, 4, 0][i]
        P["ear_l"] = ((0, tw, 0), (0, 0, 0))
        P["ear_r"] = ((0, -[0, 0, 4, 0, 0, 0][i], 0), (0, 0, 0))
        expr = "blink" if i == 4 else "open"
    elif anim == "walk":
        p = i / 8 * math.tau
        s = math.sin(p)
        amp = 34 if not bird else 30
        lift_l = 1.2 if math.cos(p) > 0.3 else 0.0     # the leg swinging forward lifts its foot
        lift_r = 1.2 if math.cos(p) < -0.3 else 0.0
        P["leg_l"] = ((amp * s, 0, 0), (0, 0, lift_l))
        P["leg_r"] = ((-amp * s, 0, 0), (0, 0, lift_r))
        bob = 1.25 if abs(s) < 0.75 else 0.0
        P["body"] = ((5, 0, 3 * s), (0, 0, bob))
        P["head"] = ((-3, 0, -2 * s), (0, 0, 0))
        if bird:
            fl = 12 + 14 * abs(math.sin(p))
            P["wing_l"] = ((0, fl, 0), (0, 0, 0))
            P["wing_r"] = ((0, -fl, 0), (0, 0, 0))
        else:
            P["arm_l"] = ((-38 * s, 8, 0), (0, 0, 0))
            P["arm_r"] = ((38 * s, -8, 0), (0, 0, 0))
        P["tail"] = ((0, 0, 14 * math.sin(p * 2 if not bird else p)), (0, 0, 0))
        P["ear_l"] = ((0, 5 * math.sin(p + 1), 0), (0, 0, 0))
        P["ear_r"] = ((0, -5 * math.sin(p + 1), 0), (0, 0, 0))
    elif anim == "celebrate":
        jump = [0, 5, 10, 12, 10, 5, 0, 0][i]
        crouch = [-1.6, 0, 0, 0, 0, 0, -1.6, 0][i]
        arms = [40, 120, 150, 160, 150, 120, 60, 100][i]
        tuck = [0, -18, -30, -34, -30, -18, 0, 0][i]
        P["body"] = ((0, 0, 0), (0, 0, crouch))
        P["leg_l"] = ((tuck, 0, 0), (0, 0, 0))
        P["leg_r"] = ((tuck * 0.6, 0, 0), (0, 0, 0))
        if bird:
            P["wing_l"] = ((0, arms * 0.75, 0), (0, 0, 0))
            P["wing_r"] = ((0, -arms * 0.75, 0), (0, 0, 0))
        else:
            P["arm_l"] = ((0, arms, 0), (0, 0, 0))
            P["arm_r"] = ((0, -arms, 0), (0, 0, 0))
        P["head"] = ((-4 if jump else 2, 0, 0), (0, 0, 0))
        P["tail"] = ((0, 0, [0, 16, -16, 16, -16, 16, 0, 10][i]), (0, 0, 0))
        e = [0, -14, -18, -20, -18, -14, 4, 0][i]
        P["ear_l"] = ((0, e, 0), (0, 0, 0))
        P["ear_r"] = ((0, -e, 0), (0, 0, 0))
        expr = "cheer" if 1 <= i <= 5 else "happy"
        fx = i
    return P, jump, expr, fx
