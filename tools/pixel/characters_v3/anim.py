"""v3 poses + frame compositor (VO-PX-003).

The pose code (idle / walk / celebrate) is vendored from characters_v2/anim.py, so v2 and v3 move
the same way and differ only in look. v3 changes: 2x pixel density (RES), the painterly pass
(paint.py), hand-authored per-direction faces (faces.py) and storybook effects (fx.py).
"""
from __future__ import annotations

import math

import numpy as np

from raycast3d import project, raycast, rot
import paint
import faces
import fx as fxmod

FRAMES = {'idle': 6, 'walk': 8, 'celebrate': 8}
DIRS = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW']
YAW = {'S': 0, 'SE': 45, 'E': 90, 'NE': 135, 'N': 180, 'NW': 225, 'W': 270, 'SW': 315}
RES = 2                       # v3 pixel density vs v2 (v2 shown at 2x on 1080p, v3 at 1x)
FRAME_W, FRAME_H = 112 * RES, 136 * RES
ORIGIN = (56 * RES, 124 * RES)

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



_RAMPS = {}


def ramps_for(model):
    if model.name not in _RAMPS:
        _RAMPS[model.name] = paint.build_ramps(model.palette)
    return _RAMPS[model.name]


SHADOW = (92, 62, 58)
_TP = {}


def tuft_prims(model):
    """Primitive indices whose silhouette may grow fur tufts (bones in model.tuft_bones)."""
    if model.name not in _TP:
        bones = getattr(model, 'tuft_bones', ('head', 'body', 'tail'))
        _TP[model.name] = np.array([i for i, p in enumerate(model.prims) if p['bone'] in bones])
    return _TP[model.name]


def ground_shadow(img, ox, oy, rx, lift):
    """Soft two-step shadow: solid core + checker-dithered rim (watercolour pool)."""
    H, W = img.shape[:2]
    k = max(0.55, 1 - lift / 30)
    rx = rx * k
    ry = max(4.0, rx * 0.30)
    ys, xs = np.mgrid[0:H, 0:W]
    e = ((xs + 0.5 - ox) / rx) ** 2 + ((ys + 0.5 - oy) / ry) ** 2
    core = e <= 0.62
    rim = (e > 0.62) & (e <= 1.0) & (((xs + ys) % 2) == 0)
    img[core | rim, :3] = SHADOW
    img[core | rim, 3] = 80


class _View:
    """A model view with a subset of primitives (shares bones / anchors)."""

    def __init__(self, model, keep):
        self.__dict__.update(model.__dict__)
        self.prims = [p for p in model.prims if keep(p)]
        self._idx = [i for i, p in enumerate(model.prims) if keep(p)]


def raycast_with_tufts(model, p, yaw, W, H, ox, oy, k):
    """Body first, then the '<mat>_t' tuft primitives in a second pass. A tuft pixel is kept only
    where it pokes OUT of the body silhouette or sits well in front of a farther part, so tufts
    never draw marks inside the face, they only make the outline fluffy."""
    is_t = lambda pr: pr['mat'].endswith('_t')
    base = _View(model, lambda pr: not is_t(pr))
    tv = _View(model, is_t)
    zb, mb, nb, mats, C, bt, pb, rb = raycast(base, p, yaw, W, H, ox, oy, k)
    pb = np.where(pb >= 0, np.array(base._idx + [-1])[pb], -1)
    if not tv.prims:
        return zb, mb, nb, mats, C, bt, pb, rb
    zt, mt, nt, mats_t, _, _, pt, rt = raycast(tv, p, yaw, W, H, ox, oy, k)
    take = (mt >= 0) & ((mb < 0) | (zt > zb + paint.INNER_DEPTH))
    remap = []
    for name in mats_t:
        if name not in mats:
            mats.append(name)
        remap.append(mats.index(name))
    remap = np.array(remap + [-1])
    zb = np.where(take, zt, zb)
    mb = np.where(take, remap[mt], mb)
    nb = np.where(take[..., None], nt, nb)
    rb = np.where(take[..., None], rt, rb)
    pt = np.where(pt >= 0, np.array(tv._idx + [-1])[pt], -1)
    pb = np.where(take, pt, pb)
    return zb, mb, nb, mats, C, bt, pb, rb


def render_frame(model, anim, f, direction, with_face=True):
    p, expr, lift, fx = pose(model, anim, f)
    finish_head(model, p, direction)
    yaw = YAW[direction]
    W, H = FRAME_W, FRAME_H
    ox, oy = ORIGIN
    k = model.scale * RES
    oy_l = oy - lift * RES
    zbuf, matb, nrm, mats, C, bt, pidb, prest = raycast_with_tufts(model, p, yaw, W, H, ox, oy_l, k)
    R = ramps_for(model)
    img = paint.shade(zbuf, matb, nrm, mats, R, prest)
    img = paint.blend(img, zbuf, matb, mats, getattr(model, 'blend', ()))
    allow = np.isin(pidb, tuft_prims(model))
    img, zbuf, matb = paint.tufts(img, zbuf, matb, nrm, mats, R, prest, k,
                                  density=getattr(model, 'tuft_density', 0.45), allow=allow)
    img = paint.outline(img, zbuf, matb, mats, R)
    faces.draw_flowers(img, zbuf, model, C, bt, ox, oy_l, k)
    if with_face:
        rp, _, _, _ = pose(model, 'idle', 0)
        finish_head(model, rp, direction)
        faces.draw(img, model, C, bt, ox, oy_l, k, direction, expr, f, yaw=yaw, rest_pose=rp,
                   brow_col=R['fur']['inner'] if 'fur' in R else None)
    if fx:
        hx, hy, _, _ = project(C, bt, model.anchors['head_top'], ox, oy_l, k)
        fxmod.draw(img, fx, ox, hy + 8)
    base = np.zeros_like(img)
    ground_shadow(base, ox, oy + 2, (getattr(model, 'shadow_rx', 18) + 2) * RES, lift)
    a = img[..., 3:4] > 0
    return np.where(a, img, base)
