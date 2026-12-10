"""VO-PX-003 (v3): the five forest friends as posable primitive models + painterly material specs.

Derived from characters_v2/characters.py (same rig and bone names, so the same poses work), with
v3 changes: warmer honey fawn vs cocoa squirrel, bigger tufted tails / cheek fluff / chest ruffs,
a bigger blue tit, and materials described as painterly specs (base colour, ramp length,
fur-strand strength, silhouette tufts) instead of fixed toon ramps.

Units are art pixels in rest space: y up, face toward +z, feet at y = 0.
'_l' parts sit at +x (screen-right in the front view).
"""
from __future__ import annotations

import math

import numpy as np

from raycast3d import Model, rot

# ----------------------------------------------------------------- shared face colours
def M(base, n=5, fur=0.0, tuft=False, line=None, sat=0.0, inner=True):
    """Painterly material spec. n = ramp tones (1..6); fur = strand-noise strength (ramp steps);
    tuft = grow fluffy notches on the silhouette; line = override outline colour."""
    return dict(base=base, n=n, fur=fur, tuft=tuft, line=line, sat=sat, inner=inner)


def add_tuft_mats(m):
    """'<mat>_t' = same paint as <mat> but no inner line: geometric tufts melt into the surface
    they grow from and only show where they break the silhouette."""
    for name in list(m.palette):
        sp = dict(m.palette[name])
        sp['inner'] = False
        m.palette[name + '_t'] = sp
    m.blend = tuple(m.blend) + tuple(b + '_t' for b in m.blend)


FACE = {
    'K': (58, 33, 32),      # eye dark (warm, not black)
    'I': (124, 72, 46),     # iris lower half
    'W': (255, 251, 240),   # highlight
    'M': (122, 52, 46),     # mouth line
    'T': (240, 120, 128),   # tongue
    'B': (243, 150, 150),   # blush
    'N': (58, 33, 32),      # nose
    'S': (255, 226, 110),   # sparkle
    's': (255, 251, 240),   # sparkle core
    'H': (255, 122, 150),   # heart
    'h': (255, 196, 206),   # heart shine
}


def surf(c, r, d):
    """Point on ellipsoid (c, r) along direction d, and its outward normal."""
    c, r, d = np.array(c, float), np.array(r, float), np.array(d, float)
    d = d / np.linalg.norm(d)
    t = 1.0 / np.linalg.norm(d / r)
    p = c + d * t
    n = (d * t) / (r * r)
    return p, n / np.linalg.norm(n)


def cheek_tufts(m, head_c, head_r, mat, y_dirs=(-0.05, -0.30, -0.55), out=0.82, size=1.0,
                z=0.35, bone='head'):
    """Pointed fluff tufts sticking out of the lower cheeks, sideways and a little down (refs)."""
    for sx in (1, -1):
        for j, dy in enumerate(y_dirs):
            d = np.array((sx * out, dy, z))
            p, n = surf(head_c, head_r, d)
            ang = math.degrees(math.atan2(n[1], abs(n[0]))) - 22
            L = (3.4 - 0.6 * j) * size
            c = p + n * (L * 0.25)
            m.ell(bone, c, (L, 1.5 * size, 2.0 * size), mat + '_t', R=rot(zd=sx * ang, yd=sx * -12))


def ring(m, bone, y, cx, cz, rx, rz, rad, mat, n=28, skip=None):
    for i in range(n):
        a = 2 * math.pi * i / n
        if skip and skip(a):
            continue
        m.sphere(bone, (cx + rx * math.sin(a), y, cz + rz * math.cos(a)), rad, mat)


def face_anchors(m, head_c, head_r, eye_dir, mouth_pt, mouth_n, nose_pt=None,
                 nose_n=None, blush_dir=None):
    ex, ey, ez = eye_dir
    for side, sx in (('l', 1), ('r', -1)):
        p, n = surf(head_c, head_r, (sx * ex, ey, ez))
        m.anchor('eye_' + side, 'head', p, n)
        if blush_dir:
            bx, by, bz = blush_dir
            p, n = surf(head_c, head_r, (sx * bx, by, bz))
            m.anchor('blush_' + side, 'head', p, n)
    m.anchor('mouth', 'head', mouth_pt, mouth_n)
    if nose_pt is not None:
        m.anchor('nose', 'head', nose_pt, nose_n)
    m.anchor('head_top', 'head', (head_c[0], head_c[1] + head_r[1], head_c[2]), (0, 1, 0))


# ================================================================= FAWN 小鹿
def build_fawn():
    m = Model()
    m.name = 'fawn'
    m.scale = 1.12
    m.flowers = []
    m.bone('body', 'root', (0, 28, 0))
    m.bone('head', 'body', (0, 48, 8))
    m.bone('ear_l', 'head', (13, 72, 4))
    m.bone('ear_r', 'head', (-13, 72, 4))
    m.bone('tail', 'body', (0, 38, -14))
    for n, x, z in (('leg_fl', 6.5, 7.5), ('leg_fr', -6.5, 7.5), ('leg_bl', 6.5, -8.5), ('leg_br', -6.5, -8.5)):
        m.bone(n, 'body', (x, 27, z))
        m.capsule(n, (x, 28, z), (x, 2.5, z + 0.5), 4.4, 3.5, 'fur',
                  mat_fn=lambda t: 'hoof' if t > 0.86 else 'fur')

    # body with cream belly + spots
    spots = [np.array(v) / np.linalg.norm(v) for v in (
        (0.55, 0.6, -0.2), (-0.55, 0.6, -0.2), (0.75, 0.35, -0.5), (-0.75, 0.35, -0.5),
        (0.3, 0.85, -0.45), (-0.3, 0.85, -0.45), (0.0, 0.9, 0.1), (0.8, 0.45, 0.1),
        (-0.8, 0.45, 0.1), (0.5, 0.6, -0.75), (-0.5, 0.6, -0.75))]

    spots2 = [np.array(v) / np.linalg.norm(v) for v in (
        (0.4, 0.75, -0.6), (-0.4, 0.75, -0.6), (0.85, 0.3, -0.25), (-0.85, 0.3, -0.25),
        (0.15, 0.95, -0.2), (-0.15, 0.95, -0.2), (0.65, 0.5, 0.35), (-0.65, 0.5, 0.35))]

    def body_pat(q):
        qn = q / (np.linalg.norm(q, axis=0, keepdims=True) + 1e-9)
        sp = np.zeros(q.shape[1:], bool)
        for s in spots:
            sp |= (qn[0] * s[0] + qn[1] * s[1] + qn[2] * s[2]) > 0.975
        sp2 = np.zeros(q.shape[1:], bool)
        for s in spots2:
            sp2 |= (qn[0] * s[0] + qn[1] * s[1] + qn[2] * s[2]) > 0.982
        return [('cream', q[1] < -0.5), ('spot', sp), ('spot2', sp2)]

    m.ell('body', (0, 33, -0.5), (12.5, 11.5, 15.5), 'fur', pattern=body_pat)
    m.ell('body', (0, 34, 10), (9.5, 10, 7), 'cream')                  # chest
    m.ell('tail', (0, 41, -16), (4.5, 6.5, 4), 'fur', R=rot(xd=-35),
          pattern=lambda q: [('cream', q[1] < -0.2)])
    # neck
    m.capsule('head', (0, 38, 6), (0, 52, 8), 7.0, 7.0, 'fur')
    m.capsule('head', (0, 38, 10.5), (0, 49, 12), 5.0, 5.0, 'cream')
    # head
    hc, hr = (0, 65, 8), (21, 19, 18)
    m.ell('head', hc, hr, 'fur')
    m.ell('head', (0, 57.5, 22.5), (10, 7.5, 8.5), 'cream')             # muzzle
    cheek_tufts(m, hc, hr, 'fur', y_dirs=(-0.12, -0.36), size=0.9)
    m.sphere('head', (0, 59.5, 30.0), 2.6, 'cream')   # v3: shape only; the nose is hand-drawn (faces.py)                      # nose (3D bump)
    # ears (big, sideways, pink inside)
    for side, sx in (('l', 1), ('r', -1)):
        b = 'ear_' + side
        R = rot(zd=sx * 24, yd=sx * 32)          # out, up and swept back (like the refs)
        piv = np.array((sx * 13, 72, 4.0))
        cen = piv + R @ np.array((sx * 10.5, 0, 0))
        m.ell(b, cen, (11.5, 5.8, 3.2), 'fur', R=R)
        m.ell(b, cen + R @ np.array((sx * 0.4, 0.3, 1.5)), (8.5, 3.8, 1.6), 'pink', R=R)
        # antler nubs
        m.capsule('head', (sx * 6.5, 79, 3), (sx * 8.5, 89, 1), 2.6, 2.1, 'antler')
        m.capsule('head', (sx * 8.0, 85, 2), (sx * 12, 88.5, 2), 1.9, 1.8, 'antler')
    # flower crown: flowers across the front arc, leaves all round
    for deg_, kind in ((-110, 'leaf'), (-88, 'fll'), (-62, 'leaf'), (-42, 'flp'), (-20, 'leaf'),
                       (0, 'fly'), (20, 'leaf'), (42, 'flp'), (62, 'leaf'), (88, 'flw'),
                       (110, 'leaf'), (135, 'leaf'), (160, 'leaf'), (180, 'flw'), (-160, 'leaf'),
                       (-135, 'leaf')):
        a = math.radians(deg_)
        p = (16.5 * math.sin(a), 79.5 - 1.5 * math.cos(a), 7 + 14.5 * math.cos(a))
        if kind == 'leaf':
            m.sphere('head', p, 2.8, 'leaf' if deg_ % 40 else 'leafdk')
        else:
            fl_dir = (p[0], 3.0, p[2] - 7)
            fd = np.array(fl_dir, float) / np.linalg.norm(fl_dir)
            m.flowers.append(('head', np.array(p) + fd * 3.7, fd, kind))
            m.sphere('head', p, 3.9, {'flw': 'flw', 'flp': 'flp', 'fly': 'flw', 'fll': 'fll'}[kind])
            m.sphere('head', (p[0] * 1.05, p[1] + 1.2, p[2] + (1.6 if abs(deg_) < 100 else -1.6)), 1.6, 'fly')
    face_anchors(m, hc, hr, (0.42, -0.10, 0.90),
                 mouth_pt=(0, 54.5, 28.5), mouth_n=(0, -0.1, 1),
                 nose_pt=(0, 60, 32.5), nose_n=(0, 0.2, 1),
                 blush_dir=(0.66, -0.36, 0.66))
    m.palette = {
        'fur': M('#dc9c52', 6, fur=1.0, tuft=True), 'cream': M('#fcefd8', 4, fur=0.7, tuft=True),
        'hoof': M('#7a5040', 3), 'antler': M('#b07c55', 3), 'spot': M('#fffaf0', 2),
        'spot2': M('#f8e6c6', 2),
        'pink': M('#f4a9a8', 3), 'leaf': M('#93b966', 3), 'leafdk': M('#6f9a52', 2),
        'flw': M('#fffaf2', 3), 'flp': M('#f7b3c2', 3), 'fly': M('#f6d77a', 2), 'fll': M('#c7c4ee', 3),
    }
    m.lash = True
    m.eye = 'big'
    m.kind = 'quad'
    m.shadow_rx = 20
    m.accent = 'leaf'
    m.blend = ('fur', 'cream', 'spot', 'spot2')
    return m


# ================================================================= biped base (fox / squirrel / bunny)
def _biped(m, fur, belly, sock=None, head_c=(0, 53, 1), head_r=(20, 18, 17.5),
           leg_top=18, foot_r=(5.0, 3.2, 6.8), arm_mat=None):
    m.bone('body', 'root', (0, 14, 0))
    m.bone('head', 'body', (0, 36, 0))
    m.bone('tail', 'body', (0, 16, -9))
    sm = sock or fur
    for side, sx in (('l', 1), ('r', -1)):
        lb = 'leg_' + side
        m.bone(lb, 'body', (sx * 6.5, leg_top, 0))
        m.capsule(lb, (sx * 6.5, leg_top, 0), (sx * 6.8, 4.0, 0.5), 5.0, 4.6, fur,
                  mat_fn=lambda t: sm if t > 0.5 else fur)
        m.ell(lb, (sx * 6.9, 3.3, 2.6), foot_r, sm)
        ab = 'arm_' + side
        m.bone(ab, 'body', (sx * 11, 32, 1))
        m.capsule(ab, (sx * 11, 32, 1), (sx * 15, 20.5, 4.5), 4.0, 3.8, arm_mat or fur,
                  mat_fn=(lambda t: sm if t > 0.62 else (arm_mat or fur)) if sock else None)
    m.ell('body', (0, 24, -1), (13.5, 13.5, 11.5), fur)
    m.ell('body', (0, 23.5, 5.5), (9.5, 10.5, 7), belly)
    m.ell('head', head_c, head_r, fur)
    m.kind = 'biped'


# ================================================================= FOX 小狐狸
def build_fox():
    m = Model()
    m.name = 'fox'
    m.scale = 1.22
    _biped(m, 'fur', 'cream', sock='sock')
    hc, hr = (0, 53, 1), (21, 18.5, 18)
    m.bone('ear_l', 'head', (11, 66, 0))
    m.bone('ear_r', 'head', (-11, 66, 0))
    # white cheeks + snout
    for sx in (1, -1):
        m.ell('head', (sx * 9.5, 44.0, 10), (10.0, 6.3, 8.5), 'cream')   # cheeks stay below the eyes
    cheek_tufts(m, (0, 46, 4), (19, 11, 13), 'cream', y_dirs=(0.05, -0.35), size=1.0)
    m.ell('head', (0, 48.5, 17), (7.5, 6.0, 7.5), 'cream')
    m.sphere('head', (0, 51.0, 24.0), 2.5, 'cream')   # v3: shape only; nose hand-drawn
    for side, sx in (('l', 1), ('r', -1)):
        b = 'ear_' + side
        R = rot(zd=sx * -16, xd=-6)
        m.ell(b, (sx * 14.5, 76, -1), (7.5, 13, 3.4), 'fur', R=R,
              pattern=lambda q: [('sock', q[1] > 0.62)])
        m.ell(b, (sx * 14.5, 74.5, 1.0), (4.6, 8.5, 1.6), 'cream', R=R)
    # beret (blue, tilted) with nub
    m.ell('head', (3, 69.5, -1), (17, 5.2, 16), 'blue', R=rot(zd=-9, xd=-7))
    m.sphere('head', (5.5, 75.0, -1.5), 2.6, 'bluedk')
    # scarf: ring + knot + tails
    ring(m, 'body', 35.5, 0, 0, 11.8, 10.8, 3.6, 'blue')
    m.sphere('body', (3, 33, 11.5), 3.8, 'blue')
    m.ell('body', (6.5, 28.5, 11.0), (3.2, 5.5, 2.2), 'blue', R=rot(zd=25))
    m.ell('body', (0.5, 28.0, 11.5), (3.0, 5.0, 2.2), 'blue', R=rot(zd=-15))
    # tail: big, curving up behind, white tip
    m.curve('tail', [(0, 15, -10), (0, 19, -19), (3, 28, -26), (5, 39, -27), (6, 46, -24)],
            [5.0, 8.0, 9.5, 8.5, 5.5], ['fur', 'fur', 'fur', 'cream', 'cream'])
    face_anchors(m, hc, hr, (0.43, -0.02, 0.90),
                 mouth_pt=(0, 45.5, 22.0), mouth_n=(0, -0.1, 1),
                 nose_pt=(0, 51.5, 26.0), nose_n=(0, 0.2, 1),
                 blush_dir=(0.68, -0.30, 0.67))
    m.palette = {
        'fur': M('#e8803f', 6, fur=1.0, tuft=True), 'cream': M('#fff4e6', 4, fur=0.7, tuft=True),
        'sock': M('#74473a', 4, fur=0.6, tuft=True), 'blue': M('#8ea8d6', 5, fur=0.25),
        'bluedk': M('#7088bd', 3), 'pink': M('#f4a9a0', 3),
    }
    m.lash = False
    m.eye = 'big'
    m.accent = 'blue'
    m.blend = ('fur', 'cream', 'sock')
    return m


# ================================================================= SQUIRREL 小松鼠
def build_squirrel():
    m = Model()
    m.name = 'squirrel'
    m.scale = 1.24
    _biped(m, 'fur', 'cream', head_c=(0, 52, 1), head_r=(19.5, 17.5, 17))
    hc, hr = (0, 52, 1), (19.5, 17.5, 17)
    m.bone('ear_l', 'head', (10, 64, -1))
    m.bone('ear_r', 'head', (-10, 64, -1))
    m.ell('head', (0, 44.5, 12.5), (10.5, 7.0, 6.8), 'cream')         # muzzle / chin
    cheek_tufts(m, hc, hr, 'fur', y_dirs=(-0.05, -0.30), size=0.9)
    m.ell('head', (0, 47.0, 15.5), (5.0, 4.0, 4.5), 'cream')
    m.sphere('head', (0, 49.2, 20.0), 2.0, 'cream')   # v3: shape only; nose hand-drawn
    for side, sx in (('l', 1), ('r', -1)):
        b = 'ear_' + side
        R = rot(zd=sx * -12)
        m.ell(b, (sx * 12, 71, -1), (5.5, 9.5, 3.2), 'fur', R=R)
        m.ell(b, (sx * 12, 70, 0.8), (3.2, 6, 1.5), 'pink', R=R)
        m.sphere(b, (sx * 13.4, 80, -1.5), 2.6, 'fur')   # tuft
    # pink scarf: ring + knot on the side + white flower
    ring(m, 'body', 34.5, 0, 0, 11.6, 10.5, 3.5, 'pinkscarf')
    m.ell('body', (7.5, 31.5, 9.5), (4.8, 4.0, 3.2), 'pinkscarf')
    m.ell('body', (10.5, 27.5, 9.0), (3.0, 5.0, 2.0), 'pinkscarf', R=rot(zd=30))
    m.sphere('body', (7.5, 32.5, 13.0), 3.0, 'flw')
    m.flowers = [('body', np.array((7.5, 32.8, 15.8)), np.array((0.3, 0.2, 1.0)), 'flw')]
    # giant bushy tail: S-curve rising behind the head
    m.curve('tail', [(1, 12, -9), (3, 18, -21), (7, 31, -31), (9, 47, -33), (10, 60, -27), (9, 68, -16)],
            [6.0, 11.0, 13.5, 13.5, 12.5, 9.0], ['tail', 'tail', 'tail', 'tailhi', 'tailhi', 'tailhi'])
    m.ell('tail', (9.5, 64, -20), (9, 7.5, 9), 'tailhi')        # cream curl tip
    face_anchors(m, hc, hr, (0.42, -0.04, 0.90),
                 mouth_pt=(0, 45.0, 19.0), mouth_n=(0, -0.1, 1),
                 nose_pt=None, nose_n=None,
                 blush_dir=(0.66, -0.32, 0.68))
    m.palette = {
        'fur': M('#9c6450', 6, fur=1.0, tuft=True), 'cream': M('#f5dfc4', 4, fur=0.7, tuft=True),
        'pink': M('#eda7a3', 3),
        'tail': M('#b47c62', 6, fur=1.3, tuft=True), 'tailhi': M('#f3dcbc', 4, fur=1.2, tuft=True),
        'nose': M('#5e3a36', 2), 'pinkscarf': M('#f29fb0', 5, fur=0.2), 'flw': M('#fffaf2', 3),
        'fly': M('#f6d77a', 2),
    }
    m.lash = True
    m.eye = 'big'
    m.accent = 'pinkscarf'
    m.blend = ('fur', 'cream', 'tail', 'tailhi')
    return m


# ================================================================= BUNNY 小兔
def build_bunny():
    m = Model()
    m.name = 'bunny'
    m.scale = 1.16
    _biped(m, 'fur', 'belly', head_c=(0, 51, 1), head_r=(19.5, 17, 17), foot_r=(5.2, 3.2, 8.0))
    hc, hr = (0, 51, 1), (19.5, 17, 17)
    m.bone('ear_l', 'head', (7, 64, -2))
    m.bone('ear_r', 'head', (-7, 64, -2))
    for sx in (1, -1):
        m.ell('head', (sx * 4.5, 45.0, 14.5), (6.0, 5.0, 4.5), 'belly')
    m.sphere('head', (0, 48.0, 18.3), 1.8, 'pink')
    cheek_tufts(m, hc, hr, 'fur', y_dirs=(-0.2,), size=0.75)
    for side, sx in (('l', 1), ('r', -1)):
        b = 'ear_' + side
        R = rot(zd=sx * -10, xd=-8)
        m.ell(b, (sx * 9.5, 81, -3), (5.8, 15.5, 3.6), 'fur', R=R)
        m.ell(b, (sx * 9.6, 80.5, -1.0), (3.4, 11.5, 1.6), 'pink', R=R)
    # yellow collar (capelet) + bow
    m.ell('body', (0, 35.0, 0), (14.0, 4.2, 12.6), 'yellow')
    for sx in (1, -1):
        m.ell('body', (sx * 4.4, 34.5, 12.5), (4.2, 3.2, 2.2), 'yellow', R=rot(zd=sx * 15))
    m.sphere('body', (0, 33.0, 13.8), 2.2, 'bell')
    m.sphere('body', (-7.5, 36.0, 11.0), 2.4, 'flw')
    m.flowers = [('body', np.array((-7.7, 36.4, 13.4)), np.array((-0.4, 0.2, 1.0)), 'flp')]
    m.sphere('tail', (0, 18, -12.5), 5.5, 'belly')   # cotton tail
    face_anchors(m, hc, hr, (0.42, -0.02, 0.90),
                 mouth_pt=(0, 43.5, 18.0), mouth_n=(0, -0.1, 1),
                 nose_pt=None, nose_n=None,
                 blush_dir=(0.66, -0.30, 0.68))
    m.palette = {
        'fur': M('#f0dbb6', 6, fur=0.9, tuft=True), 'belly': M('#fff8ec', 4, fur=0.6, tuft=True),
        'pink': M('#f4aeb0', 3),
        'yellow': M('#f7d468', 5, fur=0.2), 'bell': M('#e2a63e', 3), 'flw': M('#fffaf2', 2),
    }
    m.lash = True
    m.eye = 'big'
    m.accent = 'yellow'
    m.blend = ('fur', 'belly')
    return m


# ================================================================= BLUE TIT 藍山雀
def build_bluetit():
    m = Model()
    m.name = 'bluetit'
    m.scale = 1.78     # v3: bigger blue tit (v2 1.5 = 87 px; brief wants >= ~95 v2-px)
    m.bone('body', 'root', (0, 14, 0))
    m.bone('head', 'body', (0, 34, 2))
    m.bone('tail', 'body', (0, 20, -14))
    m.bone('wing_l', 'body', (14.5, 31, -1))
    m.bone('wing_r', 'body', (-14.5, 31, -1))
    for side, sx in (('l', 1), ('r', -1)):
        lb = 'leg_' + side
        m.bone(lb, 'body', (sx * 5.5, 11, 2))
        m.capsule(lb, (sx * 5.5, 11, 2), (sx * 5.5, 2.5, 3), 1.45, 1.45, 'legs')
        m.ell(lb, (sx * 5.5, 1.8, 5), (2.4, 1.5, 3.4), 'legs')

    def body_pat(q):
        return [('yellow', (q[2] > -0.25) & (q[1] < 0.55))]

    m.ell('body', (0, 24, 0), (16.5, 15.5, 15), 'back', pattern=body_pat)
    hc, hr = (0, 43, 2), (17, 15, 15.5)

    def head_pat(q):
        cap = (q[1] > 0.40) | ((q[2] < -0.45) & (q[1] > -0.35))      # crown + nape
        stripe = (np.abs(q[1] + 0.20) < 0.11) & (q[2] < 0.55) & (q[2] > -0.5) & (np.abs(q[0]) > 0.35) & ~cap
        bib = (q[1] < -0.55) & (q[2] > 0.2)
        return [('white', ~cap), ('cap', cap), ('navy', bib)]   # eye stripe is hand-drawn (faces.py)

    m.ell('head', hc, hr, 'white', pattern=head_pat)
    m.ell('head', (0, 40.0, 16.6), (1.6, 1.3, 2.0), 'white')   # v3: beak is hand-drawn
    def wing_pat(q):
        # feather barbs: separated primary tips (dark, every ~1/5 along the wing) + a soft white
        # wing bar with a scalloped lower edge, like the refs' painted feathers
        tips = (q[1] < -0.35) & (((q[2] + 1.0) * 3.2) % 1.0 < 0.28)
        bar = (q[1] > 0.02 - 0.06 * np.cos(q[2] * 9.0)) & (q[1] < 0.22)
        return [('wingdk', (q[1] < -0.62) | tips), ('white', bar)]

    for side, sx in (('l', 1), ('r', -1)):
        b = 'wing_' + side
        R = rot(zd=sx * 10, xd=8)
        m.ell(b, (sx * 16.5, 23, -2), (4.2, 11.5, 9.5), 'wing', R=R,
              pattern=wing_pat)
    m.ell('tail', (0, 19, -17.5), (6.5, 3.0, 8.5), 'wing', R=rot(xd=-28))
    # satchel on the +x hip, strap across the chest
    m.ell('body', (12.5, 15.5, 7.5), (4.5, 5.6, 6.2), 'bag', R=rot(yd=30))
    m.ell('body', (13.2, 18.0, 9.5), (4.2, 2.6, 5.2), 'bagdk', R=rot(yd=30, xd=-15))
    bc, br = np.array((0, 24, 0.0)), np.array((16.5, 15.5, 15))
    pts = []
    for i in range(40):
        t = i / 39
        d = np.array((-0.72 + 1.45 * t, 0.60 - 0.85 * t, 0.55 + 0.25 * math.sin(math.pi * t)))
        p, _ = surf(bc, br, d)
        pts.append(p + (p - bc) / np.linalg.norm(p - bc) * 0.6)
    for p in pts:
        m.sphere('body', p, 1.3, 'strap')
    face_anchors(m, hc, hr, (0.46, 0.02, 0.88),
                 mouth_pt=(0, 38.5, 18.0), mouth_n=(0, -0.2, 1),
                 nose_pt=None, nose_n=None,
                 blush_dir=(0.70, -0.30, 0.64))
    m.palette = {
        'back': M('#7d97cf', 5, fur=0.7, tuft=True), 'yellow': M('#f6d665', 5, fur=0.8, tuft=True),
        'white': M('#fcf9f2', 4, fur=0.4, tuft=True),
        'cap': M('#5d86d6', 5, fur=0.6, tuft=True), 'navy': M('#3b4678', 2), 'beak': M('#8a8496', 2),
        'wing': M('#6488d2', 5, fur=0.9, tuft=True), 'wingdk': M('#46609e', 3, fur=0.6, tuft=True),
        'legs': M('#8e8494', 3), 'bag': M('#b07a4c', 4, fur=0.25), 'bagdk': M('#87583a', 3), 'strap': M('#8d5c3c', 2),
        'bluescarf': M('#a9bde3', 4, fur=0.2),
    }
    m.lash = False
    m.eye = 'big'
    m.kind = 'bird'
    m.tuft_bones = ('head', 'body', 'tail', 'wing_l', 'wing_r')
    m.accent = 'cap'
    m.blend = ('back', 'yellow', 'wing', 'wingdk')
    return m


def _wrap(fn):
    def build():
        m = fn()
        add_tuft_mats(m)
        return m
    return build


BUILDERS = {
    'fawn': _wrap(build_fawn), 'fox': _wrap(build_fox), 'squirrel': _wrap(build_squirrel),
    'bunny': _wrap(build_bunny), 'bluetit': _wrap(build_bluetit),
}
