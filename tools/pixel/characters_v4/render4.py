"""One frame = pose the rig's sub-stacks -> merge -> world-space palette shading ->
the skill's render_stack_image (colour pass + id/z pass) -> inner depth lines ->
hand-authored face decal for this direction/expression -> ONE outline -> crop.
"""
from __future__ import annotations

import math

import numpy as np

import stack4
from stack4 import Rig, shade, render, inner_lines, outline, project, canvas_geom
import faces4

FW, FH = 88, 112         # frame size (art px)
AX, AY = 44, 103         # ground anchor inside the frame

# 8 directions, sheet order as v2/v3: S, SE, E, NE, N, NW, W, SW.  turn: front (+y) -> screen.
DIRS = ["S", "SE", "E", "NE", "N", "NW", "W", "SW"]
TURN = {"S": 0, "SE": -45, "E": -90, "NE": -135, "N": 180, "NW": 135, "W": 90, "SW": 45}


def head_anchor(rig: Rig, pose, angle):
    hc = np.array(list(rig.extra["head_center"]) + [1.0])
    M = rig.world_matrix("head", pose)
    p = M @ hc
    return project((rig.H, rig.L, rig.W), angle, p[0], p[1], p[2])


def render_frame(rig: Rig, pose, angle, expr="open", jump=0, face=True, direction=None):
    vol, pid = rig.compose(pose)
    sv = shade(vol, angle, pid)
    img, ids = render(sv, pid, angle)
    head_id = rig.order.index("head") + 1
    img = inner_lines(img, ids, sv.shape, angle)
    hx, hy = head_anchor(rig, pose, angle)
    if face and direction is not None:
        faces4.stamp(img, ids, head_id, rig.extra["character"], direction, expr, hx, hy)
    img = outline(img)
    cw, ch, cx, base_y = canvas_geom(sv.shape)
    out = np.zeros((FH, FW, 4), np.uint8)
    # paste canvas so that (cx, base_y - jump) lands on (AX, AY)
    ox, oy = AX - cx, AY - base_y - jump
    ys0, xs0 = max(0, -oy), max(0, -ox)
    ys1, xs1 = min(ch, FH - oy), min(cw, FW - ox)
    out[ys0 + oy:ys1 + oy, xs0 + ox:xs1 + ox] = img[ys0:ys1, xs0:xs1]
    clipped = img[..., 3].sum() - img[ys0:ys1, xs0:xs1, 3].sum()
    return out, int(clipped), (int(round(hx)) + ox, int(round(hy)) + oy)
