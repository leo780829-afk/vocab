"""The five forest friends as posable primitive models + palettes + poses.

Units are art pixels in rest space: y up, face toward +z, feet at y = 0.
'_l' parts sit at +x (screen-right in the front view).
"""
from __future__ import annotations

import math

import numpy as np

from render3d import Model, ramp, rot

# ----------------------------------------------------------------- shared face colours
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

    def body_pat(q):
        qn = q / (np.linalg.norm(q, axis=0, keepdims=True) + 1e-9)
        sp = np.zeros(q.shape[1:], bool)
        for s in spots:
            sp |= (qn[0] * s[0] + qn[1] * s[1] + qn[2] * s[2]) > 0.975
        return [('cream', q[1] < -0.5), ('spot', sp)]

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
    m.sphere('head', (0, 59.5, 30.0), 2.6, 'hoof')                      # nose (3D bump)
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
    for deg_, kind in ((-110, 'leaf'), (-88, 'flw'), (-62, 'leaf'), (-42, 'flp'), (-20, 'leaf'),
                       (0, 'fly'), (20, 'leaf'), (42, 'flp'), (62, 'leaf'), (88, 'flw'),
                       (110, 'leaf'), (135, 'leaf'), (160, 'leaf'), (180, 'flw'), (-160, 'leaf'),
                       (-135, 'leaf')):
        a = math.radians(deg_)
        p = (16.5 * math.sin(a), 79.5 - 1.5 * math.cos(a), 7 + 14.5 * math.cos(a))
        if kind == 'leaf':
            m.sphere('head', p, 2.8, 'leaf')
        else:
            m.sphere('head', p, 3.9, {'flw': 'flw', 'flp': 'flp', 'fly': 'fly'}[kind])
            m.sphere('head', (p[0] * 1.05, p[1] + 1.2, p[2] + (1.6 if abs(deg_) < 100 else -1.6)), 1.6, 'fly' if kind != 'fly' else 'flw')
    face_anchors(m, hc, hr, (0.42, -0.10, 0.90),
                 mouth_pt=(0, 54.5, 28.5), mouth_n=(0, -0.1, 1),
                 nose_pt=(0, 60, 32.5), nose_n=(0, 0.2, 1),
                 blush_dir=(0.66, -0.36, 0.66))
    m.palette = {
        'fur': ramp('#c98a55', 4), 'cream': ramp('#f8e7cd', 3),
        'hoof': ramp('#6e4535', 2), 'antler': ramp('#9a6440', 2), 'spot': [(255, 251, 240)],
        'pink': [(243, 150, 150), (214, 120, 124)],
        'leaf': ramp('#86b35d', 2), 'flw': [(255, 251, 240), (236, 222, 205)],
        'flp': ramp('#f59ab3', 2), 'fly': [(246, 207, 85)],
    }
    m.lash = True
    m.eye = 'big'
    m.kind = 'quad'
    m.shadow_rx = 20
    m.accent = 'leaf'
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
    m.ell('head', (0, 48.5, 17), (7.5, 6.0, 7.5), 'cream')
    m.sphere('head', (0, 51.0, 24.0), 2.5, 'sock')
    for side, sx in (('l', 1), ('r', -1)):
        b = 'ear_' + side
        R = rot(zd=sx * -16, xd=-6)
        m.ell(b, (sx * 14.5, 76, -1), (7.5, 13, 3.4), 'fur', R=R,
              pattern=lambda q: [('sock', q[1] > 0.62)])
        m.ell(b, (sx * 14.5, 74.5, 1.0), (4.6, 8.5, 1.6), 'cream', R=R)
    # beret (blue, tilted) with nub
    m.ell('head', (3, 69.5, -1), (17, 5.2, 16), 'blue', R=rot(zd=-9, xd=-7))
    m.sphere('head', (5.5, 75.0, -1.5), 2.6, 'blue')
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
        'fur': ramp('#e0763a', 4), 'cream': ramp('#fff3e2', 3), 'sock': ramp('#6a3e30', 2),
        'blue': ramp('#7f9fd0', 3),
    }
    m.lash = False
    m.eye = 'big'
    m.accent = 'blue'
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
    m.ell('head', (0, 47.0, 15.5), (5.0, 4.0, 4.5), 'cream')
    m.sphere('head', (0, 49.2, 20.0), 2.0, 'nose')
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
    # giant bushy tail: S-curve rising behind the head
    m.curve('tail', [(1, 12, -9), (3, 18, -20), (6, 30, -29), (8, 45, -30), (9, 57, -24), (8, 63, -14)],
            [5.5, 9.5, 11.5, 11.5, 10, 6.5], ['tail', 'tail', 'tail', 'tailhi', 'tailhi', 'tailhi'])
    face_anchors(m, hc, hr, (0.42, -0.04, 0.90),
                 mouth_pt=(0, 45.0, 19.0), mouth_n=(0, -0.1, 1),
                 nose_pt=None, nose_n=None,
                 blush_dir=(0.66, -0.32, 0.68))
    m.palette = {
        'fur': ramp('#b8794a', 4), 'cream': ramp('#f6e2c4', 3), 'pink': ramp('#eea7a0', 2),
        'tail': ramp('#cc915c', 3), 'tailhi': ramp('#e6bd8c', 2), 'nose': ramp('#5a3328', 1),
        'pinkscarf': ramp('#ef8f9e', 3), 'flw': ramp('#fffaf0', 2),
    }
    m.lash = True
    m.eye = 'big'
    m.accent = 'pinkscarf'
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
    for side, sx in (('l', 1), ('r', -1)):
        b = 'ear_' + side
        R = rot(zd=sx * -10, xd=-8)
        m.ell(b, (sx * 9.5, 81, -3), (5.8, 15.5, 3.6), 'fur', R=R)
        m.ell(b, (sx * 9.6, 80.5, -1.0), (3.4, 11.5, 1.6), 'pink', R=R)
    # yellow collar (capelet) + bow
    m.ell('body', (0, 35.0, 0), (14.0, 4.2, 12.6), 'yellow')
    for sx in (1, -1):
        m.ell('body', (sx * 4.4, 34.5, 12.5), (4.2, 3.2, 2.2), 'yellow', R=rot(zd=sx * 15))
    m.sphere('body', (0, 34.5, 13.5), 2.0, 'bell')
    m.sphere('tail', (0, 18, -12.5), 5.5, 'belly')   # cotton tail
    face_anchors(m, hc, hr, (0.42, -0.02, 0.90),
                 mouth_pt=(0, 43.5, 18.0), mouth_n=(0, -0.1, 1),
                 nose_pt=None, nose_n=None,
                 blush_dir=(0.66, -0.30, 0.68))
    m.palette = {
        'fur': ramp('#ecd3ad', 4), 'belly': ramp('#fff6e6', 2), 'pink': ramp('#f3a6a8', 2),
        'yellow': ramp('#f6cf5a', 3), 'bell': ramp('#e0a43a', 2),
    }
    m.lash = True
    m.eye = 'big'
    m.accent = 'yellow'
    return m


# ================================================================= BLUE TIT 藍山雀
def build_bluetit():
    m = Model()
    m.name = 'bluetit'
    m.scale = 1.5
    m.bone('body', 'root', (0, 14, 0))
    m.bone('head', 'body', (0, 34, 2))
    m.bone('tail', 'body', (0, 20, -14))
    m.bone('wing_l', 'body', (14.5, 31, -1))
    m.bone('wing_r', 'body', (-14.5, 31, -1))
    for side, sx in (('l', 1), ('r', -1)):
        lb = 'leg_' + side
        m.bone(lb, 'body', (sx * 5.5, 11, 2))
        m.capsule(lb, (sx * 5.5, 11, 2), (sx * 5.5, 2.5, 3), 2.0, 2.0, 'legs')
        m.ell(lb, (sx * 5.5, 1.8, 5), (3.0, 1.8, 4.0), 'legs')

    def body_pat(q):
        return [('yellow', (q[2] > -0.25) & (q[1] < 0.55))]

    m.ell('body', (0, 24, 0), (16.5, 15.5, 15), 'back', pattern=body_pat)
    hc, hr = (0, 43, 2), (17, 15, 15.5)

    def head_pat(q):
        cap = (q[1] > 0.40) | ((q[2] < -0.45) & (q[1] > -0.35))      # crown + nape
        stripe = (np.abs(q[1] - 0.02) < 0.14) & (q[2] < 0.62) & (q[2] > -0.5) & ~cap
        bib = (q[1] < -0.55) & (q[2] > 0.2)
        return [('white', ~cap), ('cap', cap), ('navy', stripe | bib)]

    m.ell('head', hc, hr, 'white', pattern=head_pat)
    m.ell('head', (0, 40.0, 17.4), (2.0, 1.7, 2.6), 'beak')
    for side, sx in (('l', 1), ('r', -1)):
        b = 'wing_' + side
        R = rot(zd=sx * 10, xd=8)
        m.ell(b, (sx * 16.5, 23, -2), (4.2, 11.5, 9.5), 'wing', R=R,
              pattern=lambda q: [('white', np.abs(q[1] - 0.15) < 0.10), ('wingdk', q[1] < -0.55)])
    m.ell('tail', (0, 19, -17.5), (6.5, 3.0, 8.5), 'wing', R=rot(xd=-28))
    # satchel on the +x hip, strap across the chest
    m.ell('body', (12.5, 15.5, 7.5), (4.5, 5.6, 6.2), 'bag', R=rot(yd=30))
    m.ell('body', (13.2, 18.0, 9.5), (4.2, 2.6, 5.2), 'bagdk', R=rot(yd=30, xd=-15))
    bc, br = np.array((0, 24, 0.0)), np.array((16.5, 15.5, 15))
    pts = []
    for i in range(14):
        t = i / 13
        d = np.array((-0.72 + 1.45 * t, 0.60 - 0.85 * t, 0.55 + 0.25 * math.sin(math.pi * t)))
        p, _ = surf(bc, br, d)
        pts.append(p + (p - bc) / np.linalg.norm(p - bc) * 0.6)
    for p in pts:
        m.sphere('body', p, 1.6, 'bagdk')
    face_anchors(m, hc, hr, (0.46, 0.02, 0.88),
                 mouth_pt=(0, 38.5, 18.0), mouth_n=(0, -0.2, 1),
                 nose_pt=None, nose_n=None,
                 blush_dir=(0.70, -0.30, 0.64))
    m.palette = {
        'back': ramp('#6f8fcf', 3), 'yellow': ramp('#f5d35a', 3), 'white': ramp('#fbf8f0', 2),
        'cap': ramp('#4f7fd6', 3), 'navy': ramp('#2f3a68', 1), 'beak': ramp('#4a4048', 1),
        'wing': ramp('#5a7fcf', 3), 'wingdk': ramp('#3c5596', 1), 'legs': ramp('#8a7f8a', 1),
        'bag': ramp('#a26a40', 2), 'bagdk': ramp('#7a4a30', 1),
    }
    m.lash = False
    m.eye = 'big'
    m.kind = 'bird'
    m.accent = 'cap'
    return m


BUILDERS = {
    'fawn': build_fawn, 'fox': build_fox, 'squirrel': build_squirrel,
    'bunny': build_bunny, 'bluetit': build_bluetit,
}
