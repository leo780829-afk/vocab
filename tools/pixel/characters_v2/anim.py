"""Poses (idle / walk / celebrate), face stamps and celebration effects."""
from __future__ import annotations

import math

import numpy as np

from render3d import (OUTLINE, mirror, outline, project, raycast, rot, shade, stamp)
from characters import FACE

FRAMES = {'idle': 6, 'walk': 8, 'celebrate': 8}
DIRS = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW']
YAW = {'S': 0, 'SE': 45, 'E': 90, 'NE': 135, 'N': 180, 'NW': 225, 'W': 270, 'SW': 315}
FRAME_W, FRAME_H = 112, 136
ORIGIN = (56, 124)       # ground point of the character in the frame

I3 = np.eye(3)


def P(R=None, off=(0, 0, 0)):
    return (I3 if R is None else R, np.array(off, float))


# ----------------------------------------------------------------- poses
def pose(model, anim, f):
    n = FRAMES[anim]
    ph = 2 * math.pi * f / n
    p = {}
    expr = 'open'
    lift = 0
    fx = []
    kind = model.kind

    if anim == 'idle':
        breath = [0, 0, -1, -1, -1, 0][f]        # body settles 1px (breathing)
        p['body'] = P(off=(0, breath * 0.6, 0))
        p['head'] = P(rot(zd=[0, 1.5, 2, 1.5, 0, -1][f]), (0, breath * 0.4, 0))
        tw = [0, 0, 0, 14, -6, 0][f]
        p['ear_l'] = P(rot(zd=tw if kind != 'quad' else -tw * 0.8))
        p['ear_r'] = P(rot(zd=0))
        p['tail'] = P(rot(yd=[0, 8, 14, 8, 0, -6][f] * (1 if kind != 'bird' else 0.6)))
        if kind == 'bird':
            w = [0, 4, 8, 4, 0, 0][f]
            p['wing_l'] = P(rot(zd=w))
            p['wing_r'] = P(rot(zd=-w))
            p['head'] = P(rot(zd=[0, 4, 6, 4, 0, -3][f]), (0, breath * 0.4, 0))
        if kind == 'biped':
            a = [0, 3, 5, 3, 0, -2][f]
            p['arm_l'] = P(rot(xd=-a, zd=a * 0.5))
            p['arm_r'] = P(rot(xd=-a, zd=-a * 0.5))
        expr = 'blink' if f == 4 else 'open'

    elif anim == 'walk':
        s = math.sin(ph)
        c = math.cos(ph)
        lift = 1 if abs(c) > 0.7 else 0     # bob up at the passing positions
        if kind == 'quad':
            A = 26
            for leg, sgn in (('leg_fl', 1), ('leg_br', 1), ('leg_fr', -1), ('leg_bl', -1)):
                sw = -A * s * sgn
                up = 3.0 * max(0.0, c * sgn)
                p[leg] = P(rot(xd=sw), (0, up, 0))
            p['head'] = P(rot(xd=2 * c, zd=2 * s))
            p['tail'] = P(rot(yd=12 * s))
            p['ear_l'] = P(rot(zd=-6 * c))
            p['ear_r'] = P(rot(zd=6 * c))
        elif kind == 'biped':
            A = 34
            for leg, arm, sgn in (('leg_l', 'arm_l', 1), ('leg_r', 'arm_r', -1)):
                p[leg] = P(rot(xd=-A * s * sgn), (0, 3.2 * max(0.0, c * sgn), 0))
                p[arm] = P(rot(xd=30 * s * sgn))
            p['body'] = P(rot(yd=6 * s))
            p['head'] = P(rot(zd=3 * s, yd=-4 * s))
            p['tail'] = P(rot(yd=-14 * s))
            p['ear_l'] = P(rot(zd=-5 * c))
            p['ear_r'] = P(rot(zd=5 * c))
        else:  # bird: hop-flight, wings flapping
            w = 60 + 50 * math.sin(ph * 2)       # two beats per cycle
            p['wing_l'] = P(rot(zd=w, xd=-10))
            p['wing_r'] = P(rot(zd=-w, xd=-10))
            lift = [2, 5, 7, 8, 7, 5, 3, 1][f]
            p['leg_l'] = P(rot(xd=25))
            p['leg_r'] = P(rot(xd=25))
            p['body'] = P(rot(xd=8))
            p['head'] = P(rot(xd=-6))
            p['tail'] = P(rot(xd=-10 * s))

    elif anim == 'celebrate':
        lift = [0, 3, 7, 9, 7, 3, 0, 0][f]
        crouch = [-2.5, 0, 0, 0, 0, 0, -2, 0][f]
        tuck = [0, 25, 40, 45, 40, 25, 0, 0][f]
        arms = [-25, -100, -115, -120, -115, -100, -40, -105][f]
        expr = 'happy' if f in (0, 6) else 'cheer'
        p['body'] = P(off=(0, crouch * 0.7, 0))
        p['head'] = P(rot(zd=[0, -4, -6, 0, 6, 4, 0, 3][f], xd=-5), (0, crouch * 0.4, 0))
        p['ear_l'] = P(rot(zd=[0, 10, 18, 12, 4, 0, -6, 8][f]))
        p['ear_r'] = P(rot(zd=-[0, 10, 18, 12, 4, 0, -6, 8][f]))
        p['tail'] = P(rot(yd=[0, 15, 25, 15, -10, -20, 0, 10][f]))
        if kind == 'quad':
            p['leg_fl'] = P(rot(xd=-tuck * 1.1))
            p['leg_fr'] = P(rot(xd=-tuck * 1.1))
            p['leg_bl'] = P(rot(xd=tuck * 0.9))
            p['leg_br'] = P(rot(xd=tuck * 0.9))
            p['head'] = P(rot(zd=[0, -4, -6, 0, 6, 4, 0, 3][f], xd=-8), (0, crouch * 0.4, 0))
        elif kind == 'biped':
            p['leg_l'] = P(rot(xd=-tuck * 0.6, zd=tuck * 0.15), (0, tuck * 0.05, 0))
            p['leg_r'] = P(rot(xd=-tuck * 0.6, zd=-tuck * 0.15), (0, tuck * 0.05, 0))
            p['arm_l'] = P(rot(zd=-arms, xd=-30))
            p['arm_r'] = P(rot(zd=arms, xd=-30))
        else:
            w = [20, 95, 40, 100, 40, 95, 20, 80][f]
            p['wing_l'] = P(rot(zd=w))
            p['wing_r'] = P(rot(zd=-w))
            p['leg_l'] = P(rot(xd=tuck * 0.5))
            p['leg_r'] = P(rot(xd=tuck * 0.5))
        # sparkles + hearts drift outward (screen offsets from head top)
        sp = [
            [],
            [('spark', -22, -2, 0), ('spark', 24, 4, 0)],
            [('spark', -27, -8, 1), ('heart', 22, -6, 0), ('spark', 30, 10, 0)],
            [('spark', -30, -14, 1), ('heart', 26, -12, 1), ('spark', 33, 6, 1), ('heart', -24, 8, 0)],
            [('spark', -33, -18, 0), ('heart', 29, -17, 1), ('spark', 35, 2, 0), ('heart', -28, 4, 1)],
            [('spark', -35, -22, 1), ('heart', 31, -21, 0), ('heart', -31, 0, 1)],
            [('spark', 22, -20, 0), ('heart', -33, -4, 0)],
            [('spark', -22, -6, 1), ('spark', 24, -10, 0)],
        ]
        fx = sp[f]
    return p, expr, lift, fx


# Side and back-3/4 views turn the head a little toward the camera (a common 2.5D cheat) so
# the face never disappears into a profile edge. The back view (N) stays honest.
HEAD_TURN = {'S': 0, 'SE': -6, 'E': -22, 'NE': -16, 'N': 0, 'NW': 16, 'W': 22, 'SW': 6}


def finish_head(model, p, direction):
    tilt = rot(xd=getattr(model, 'head_tilt', -10))
    turn = rot(yd=HEAD_TURN[direction])
    R, off = p.get('head', P())
    p['head'] = (turn @ R @ tilt, off)


# ----------------------------------------------------------------- face stamps
EYE_BIG = {
    'full': ['.KKKK.', 'KWWKKK', 'KWWKKK', 'KKKKKK', 'KKKKKK', 'KIIIIK', 'KIIIWK', '.KKKK.'],
    'three': ['.KKK.', 'KWWKK', 'KWWKK', 'KKKKK', 'KKKKK', 'KIIIK', 'KIIWK', '.KKK.'],
    'narrow': ['.KK.', 'KWKK', 'KKKK', 'KKKK', 'KIIK', 'KIWK', '.KK.'],
}
EYE_BIRD = {
    'full': ['.KKK.', 'KWWKK', 'KWWKK', 'KKKKK', 'KKKWK', '.KKK.'],
    'three': ['.KK.', 'KWWK', 'KWKK', 'KKKK', 'KKWK', '.KK.'],
    'narrow': ['.K.', 'KWK', 'KKK', 'KKK', '.K.'],
}
EYE_HAPPY = {'full': ['.KKKK.', 'KK..KK', 'K....K'], 'three': ['.KKK.', 'KK.KK', 'K...K'], 'narrow': ['.KK', 'KK.', 'K..']}
EYE_BLINK = {'full': ['K....K', 'KK..KK', '.KKKK.'], 'three': ['K...K', 'KK.KK', '.KKK.'], 'narrow': ['K..', 'KK.', '.KK']}
MOUTH = {
    'smile': ['M...M', '.MMM.'],
    'smile_s': ['M.M', '.M.'],
    'cheer': ['MMMMM', 'MTTTM', '.MTM.'],
    'cheer_s': ['MMM', 'MTM', '.M.'],
}
NOSE = {'full': ['NNN', '.N.'], 'side': ['NN', 'N.']}
BLUSH = ['BBB']
SPARK = [['...S...', '...S...', '..SSS..', 'SSSsSSS', '..SSS..', '...S...', '...S...'],
         ['..S..', '..S..', 'SSsSS', '..S..', '..S..']]
HEART = [['.KK.KK.', 'KHHKHHK', 'KhHHHHK', 'KHHHHHK', '.KHHHK.', '..KHK..', '...K...'],
         ['.HH.HH.', 'HhHHHHH', 'HHHHHHH', '.HHHHH.', '..HHH..', '...H...']]


def _width_key(facing):
    if facing > 0.72:
        return 'full'
    if facing > 0.42:
        return 'three'
    return 'narrow'


def _visible(zbuf, x, y, z, facing, tol=2.2, min_facing=0.18):
    xi, yi = int(math.floor(x)), int(math.floor(y))
    H, W = zbuf.shape
    if facing < min_facing or not (0 <= xi < W and 0 <= yi < H):
        return False
    return zbuf[yi, xi] - z < tol


def draw_face(img, zbuf, model, C, bt, ox, oy, expr):
    a = model.anchors
    eyes = []
    for side in ('l', 'r'):
        x, y, z, n = project(C, bt, a['eye_' + side], ox, oy, model.scale)
        eyes.append((side, x, y, z, n[2]))
    # nose position (or mouth) to decide which side is 'outer' for lashes
    mx, my, mz, mn = project(C, bt, a['mouth'], ox, oy, model.scale)
    for side, x, y, z, fac in eyes:
        if not _visible(zbuf, x, y, z, fac):
            continue
        wk = _width_key(fac)
        if expr in ('happy', 'cheer'):
            rows = EYE_HAPPY[wk]
            y += 1
        elif expr == 'blink':
            rows = EYE_BLINK[wk]
            y += 2
        else:
            rows = (EYE_BIRD if model.eye == 'bird' else EYE_BIG)[wk]
        outer_right = x > mx + 0.5
        if wk != 'full' and outer_right:
            rows = rows  # highlight stays upper-left (light from upper-left)
        stamp(img, x, y, rows, FACE)
        if model.lash and expr == 'open' and wk != 'narrow':
            w = len(rows[0])
            h = len(rows)
            x0 = int(round(x - w / 2))
            y0 = int(round(y - h / 2))
            lx = x0 + w if outer_right else x0 - 1
            if 0 <= lx < img.shape[1] and 0 <= y0 + 1 < img.shape[0]:
                img[y0 + 1, lx, :3] = FACE['K']
                img[y0 + 1, lx, 3] = 255
    # blush
    for side in ('l', 'r'):
        key = 'blush_' + side
        if key not in a:
            continue
        x, y, z, n = project(C, bt, a[key], ox, oy, model.scale)
        if _visible(zbuf, x, y, z, n[2], min_facing=0.25):
            stamp(img, x, y + (1 if expr in ('happy', 'cheer') else 0), BLUSH, FACE)
    # nose (painted dark tip, on top of the 3D bump)
    if 'nose' in a:
        x, y, z, n = project(C, bt, a['nose'], ox, oy, model.scale)
        if _visible(zbuf, x, y, z, n[2], tol=3.5, min_facing=0.1):
            stamp(img, x, y, NOSE['full' if n[2] > 0.6 else 'side'], FACE)
    # mouth
    if _visible(zbuf, mx, my, mz, mn[2], tol=3.0, min_facing=0.25):
        small = mn[2] < 0.65 or model.eye == 'bird'
        if expr == 'cheer':
            rows = MOUTH['cheer_s' if small else 'cheer']
        else:
            rows = MOUTH['smile_s' if small else 'smile']
        stamp(img, mx, my, rows, FACE)


def draw_fx(img, fx, hx, hy):
    for kind, dx, dy, v in fx:
        rows = SPARK[v] if kind == 'spark' else HEART[v]
        stamp(img, hx + dx, hy + dy, rows, FACE)


# ----------------------------------------------------------------- frame
SHADOW_RGBA = (74, 44, 36, 70)


def ground_shadow(img, ox, oy, rx, lift):
    H, W = img.shape[:2]
    k = max(0.55, 1 - lift / 30)
    rx = rx * k
    ry = max(2.0, rx * 0.32)
    ys, xs = np.mgrid[0:H, 0:W]
    m = (((xs + 0.5 - ox) / rx) ** 2 + ((ys + 0.5 - oy) / ry) ** 2) <= 1
    img[m] = SHADOW_RGBA


def render_frame(model, anim, f, direction, shadow_rx=None):
    p, expr, lift, fx = pose(model, anim, f)
    finish_head(model, p, direction)
    zs = getattr(model, 'z_shift', 0.0)      # centre long bodies on the ground anchor
    if zs:
        p['root'] = P(off=(0, 0, zs))
    yaw = YAW[direction]
    W, H = FRAME_W, FRAME_H
    ox, oy = ORIGIN
    zbuf, matb, nrm, mats, C, bt = raycast(model, p, yaw, W, H, ox, oy - lift)
    img = shade(zbuf, matb, nrm, mats, model.palette)
    img = outline(img, zbuf, matb)
    draw_face(img, zbuf, model, C, bt, ox, oy - lift, expr)
    if fx:
        hx, hy, _, _ = project(C, bt, model.anchors['head_top'], ox, oy - lift, model.scale)
        draw_fx(img, fx, ox, hy + 4)
    # compose over ground shadow
    base = np.zeros_like(img)
    ground_shadow(base, ox, oy + 1, shadow_rx or getattr(model, "shadow_rx", 18), lift)
    a = img[..., 3:4] > 0
    out = np.where(a, img, base)
    return out
