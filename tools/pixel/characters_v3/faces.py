"""Hand-authored storybook faces for v3 (VO-PX-003).

Nothing here is computed from surface normals or facing tests (that was v2's auto-placement).
Every delivered view has a HAND-TUNED LAYOUT per character: which glyph each feature uses and
where it sits, in v3 pixels relative to the projected head centre (LAYOUT below). The face then
rides along with the head bone (it follows the projected muzzle anchor, so head tilts and
bobs move it), but its shape never changes or blurs.

Views:  S (front), SE (3/4 right-front: the race view), E (profile right).
        SW / W reuse the SE / E layouts MIRRORED (all five heads are symmetric; asymmetric props
        are geometry and are not mirrored). Eye highlights are NOT mirrored: they always stay
        upper-left, matching the light on the body.
        N, NE, NW show the back of the head: no face (honest; no painted-on eyes).

Glyph legend
  K eye dark   I iris   J iris light   W highlight   w small sparkle
  M mouth line m mouth inside   T tongue   N nose   n nose shine   p pink nose
  B blush      d blush (checker-dithered: drawn on even pixels only, watercolour edge)
  k brow (painted in the character's own darker fur colour)
"""
from __future__ import annotations

import numpy as np

from raycast3d import bone_transforms, camera_matrix, project

# ----------------------------------------------------------------- colours
BASE = {
    'K': (62, 36, 44), 'I': (128, 76, 52), 'J': (186, 124, 76), 'W': (255, 252, 244),
    'w': (255, 240, 214), 'M': (140, 64, 70), 'm': (196, 92, 102), 'T': (244, 140, 150),
    'N': (78, 46, 48), 'n': (170, 128, 124), 'p': (232, 132, 146),
    'B': (246, 156, 160), 'd': (246, 156, 160),
}
IRIS = {   # per-character iris (I, J)
    'fawn': ((132, 78, 50), (196, 136, 84)),
    'fox': ((140, 80, 44), (210, 146, 74)),
    'squirrel': ((120, 72, 54), (184, 124, 86)),
    'bunny': ((128, 82, 64), (190, 136, 104)),
    'bluetit': ((104, 70, 60), (160, 112, 86)),
}

# ----------------------------------------------------------------- glyphs (hand-drawn)
EYE = {
    # F: front / near 3/4 eye, 11 x 14
    'F': ['...KKKKK...',
          '.KKKKKKKKK.',
          'KKKKKKKKKKK',
          'KKKKKKKKKKK',
          'KKKKKKKKKKK',
          'KKKKKKKKKKK',
          'KKKKKKKKKKK',
          'KKKKKIIKKKK',
          'KKKIIIIIKKK',
          'KKIIJJJIIKK',
          'KKIJJJJJIKK',
          '.KIIJJJJIK.',
          '..KKIIIKK..',
          '....KKK....'],
    # Q: far eye in 3/4, foreshortened, 8 x 14
    'Q': ['..KKKK..',
          '.KKKKKK.',
          'KKKKKKKK',
          'KKKKKKKK',
          'KKKKKKKK',
          'KKKKKKKK',
          'KKKKKKKK',
          'KKKKIKKK',
          'KKIIIIKK',
          'KIIJJIIK',
          'KIJJJJIK',
          '.KIJJIK.',
          '..KIIK..',
          '...KK...'],
    # P: profile eye, almond, 8 x 13
    'P': ['..KKKK..',
          '.KKKKKKK',
          'KKKKKKKK',
          'KKKKKKKK',
          'KKKKKKKK',
          'KKKKKKKK',
          'KKKKIKKK',
          'KKIIIIKK',
          'KIIJJIKK',
          'KIJJJIK.',
          '.KIJJIK.',
          '..KIIK..',
          '...KK...'],
    # bird: round beady eyes
    'bF': ['..KKKKK..',
           '.KKKKKKK.',
           'KKKKKKKKK',
           'KKKKKKKKK',
           'KKKKKKKKK',
           'KKKKKKKKK',
           'KKKKIIKKK',
           'KKIIJJIKK',
           'KKIJJJIKK',
           '.KKIJIKK.',
           '..KKKKK..'],
    'bQ': ['..KKK..',
           '.KKKKK.',
           'KKKKKKK',
           'KKKKKKK',
           'KKKKKKK',
           'KKKKKKK',
           'KKKIIKK',
           'KKIJJIK',
           '.KIJJK.',
           '..KKK..'],
    'bP': ['..KKK..',
           '.KKKKK.',
           'KKKKKKK',
           'KKKKKKK',
           'KKKKKKK',
           'KKKKKKK',
           'KKKIIKK',
           'KKIJJIK',
           '.KIJJK.',
           '..KKK..'],
}
HIGHLIGHT = {   # (rows, dx, dy) from the eye's top-left; always upper-left (light side)
    'F': (['.WW.', 'WWWW', 'WWWW', '.WW.'], 1, 2),
    'Q': (['WW.', 'WWW', '.W.'], 1, 2),
    'P': (['WW.', 'WWW', '.W.'], 1, 2),
    'bF': (['.WW.', 'WWWW', 'WWW.'], 1, 2),
    'bQ': (['WW', 'WW'], 1, 1),
    'bP': (['WW', 'WW'], 1, 1),
}
SPARKLE = {'F': (['w'], 7, 10), 'Q': (['w'], 5, 10), 'P': (['w'], 5, 9),
           'bF': (['w'], 6, 8), 'bQ': (['w'], 4, 7), 'bP': (['w'], 4, 7)}
HAPPY = {   # closed smiling eyes  ^ ^  (2 px thick so they survive distance)
    'F': ['...KKKKK...', '.KKKKKKKKK.', 'KKK.....KKK', 'KK.......KK', 'K.........K'],
    'Q': ['..KKKK..', '.KKKKKK.', 'KK....KK', 'K......K'],
    'P': ['..KKKK..', '.KKKKKK.', 'KK....KK', 'K......K'],
    'bF': ['..KKKKK..', '.KKKKKKK.', 'KK.....KK', 'K.......K'],
    'bQ': ['.KKKKK.', 'KKK.KKK', 'K.....K'],
    'bP': ['.KKKKK.', 'KKK.KKK', 'K.....K'],
}
BLINK = {   # closed relaxed eyes (downward curve)
    'F': ['K.........K', 'KK.......KK', '.KKK...KKK.', '..KKKKKKK..'],
    'Q': ['K......K', 'KK....KK', '.KKKKKK.'],
    'P': ['K......K', 'KK....KK', '.KKKKKK.'],
    'bF': ['K.......K', 'KK.....KK', '.KKKKKKK.'],
    'bQ': ['K.....K', 'KK...KK', '.KKKKK.'],
    'bP': ['K.....K', 'KK...KK', '.KKKKK.'],
}
LASH = {   # outer-corner lash flick, drawn for outer side 'L' (mirrored for 'R'); (rows, dx, dy)
    'F': (['KK.', '.KK'], -2, 0),
    'Q': (['K.', '.K'], -1, 1),
    'P': (['KK.', '.KK'], -2, 0),
}
BROW = {'F': ['.kkk.', 'k...k'], 'Q': ['.kk.', 'k..k'], 'P': ['.kk.', 'k..k']}
MOUTH = {
    # cat mouth (fox, squirrel, bunny)
    'catF': ['...M...', 'M..M..M', '.MM.MM.'],
    'catQ': ['..M...', 'M.M..M', '.M.MM.'],
    'catP': ['.M..', 'M.MM', '.M..'],
    # gentle smile (fawn)
    'smileF': ['M.....M', '.M...M.', '..MMM..'],
    'smileQ': ['M....M', '.M..M.', '..MM..'],
    'smileP': ['M...', '.MMM'],
    # open cheer
    'cheerF': ['MMMMMMM', 'MmmmmmM', 'MmTTTmM', '.MTTTM.', '..MMM..'],
    'cheerQ': ['MMMMMM', 'MmmmmM', 'MmTTmM', '.MTTM.', '..MM..'],
    'cheerP': ['MMMM', 'MmmM', 'MTTM', '.MM.'],
}
NOSE = {
    'fawnF': ['.NNNNNNN.', 'NnnNNNNNN', 'NnNNNNNNN', 'NNNNNNNNN', '.NNNNNNN.', '...NNN...', '....N....'],
    'fawnQ': ['.NNNNNN.', 'NnnNNNNN', 'NnNNNNNN', 'NNNNNNNN', '.NNNNNN.', '..NNNN..'],
    'fawnP': ['.NNNN', 'NnNNN', 'NNNNN', 'NNNN.', '.NN..'],
    'foxF': ['.NNNNNNN.', 'NnnNNNNNN', 'NnNNNNNNN', 'NNNNNNNNN', '.NNNNNNN.', '...NNN...'],
    'foxQ': ['.NNNNNN.', 'NnnNNNNN', 'NnNNNNNN', 'NNNNNNNN', '.NNNNNN.', '..NNNN..'],
    'foxP': ['.NNNN', 'NnNNN', 'NNNNN', 'NNNN.', '.NN..'],
    'squirrelF': ['.NNNNN.', 'NnnNNNN', 'NNNNNNN', '.NNNNN.', '..NNN..'],
    'squirrelQ': ['.NNNN.', 'NnNNNN', 'NNNNNN', '.NNNN.', '..NN..'],
    'squirrelP': ['.NNN', 'NnNN', 'NNNN', '.NN.'],
    'bunnyF': ['ppppppp', '.ppppp.', '..ppp..', '...p...'],
    'bunnyQ': ['pppppp', '.pppp.', '..pp..'],
    'bunnyP': ['pppp', '.ppp', '.pp.'],
}
BEAK = {   # blue tit beak, closed / open: grey with a soft dark rim
    'F': ['.ONNNNO.', 'ONnnNNNO', '.ONNNNO.', '..ONNO..', '...OO...'],
    'Q': ['.ONNNO.', 'ONnnNNO', '.ONNNNO', '..ONNO.', '...OO..'],
    'P': ['ONNN...', 'ONnnNNO', 'ONNNNO.', '.OOO...'],
    'oF': ['.ONNNNO.', 'ONnnNNNO', 'OmmmmmmO', '.OmTTmO.', '..OOOO..'],
    'oQ': ['.ONNNO.', 'ONnnNNO', 'OmmmmmO', '.OmTTO.', '..OOO..'],
    'oP': ['ONNN...', 'ONnnNNO', 'OmmmmO.', 'ONNNO..', '.OOO...'],
}
BLUSH = {
    'F': ['..d.d.d..', '.dBBBBBd.', 'dBBBBBBBd', '.dBBBBBd.', '..d.d.d..'],
    'Q': ['.d.d.', 'dBBBd', 'BBBBB', 'dBBBd', '.d.d.'],
    'P': ['.d.d.d.', 'dBBBBBd', 'BBBBBBB', 'dBBBBBd', '.d.d.d.'],
}

# ----------------------------------------------------------------- hand-tuned layouts
# (x, y) in v3 px from the projected head centre, glyph centre. eyes: (glyph, x, y, outer side)
# Tuned by eye from 4x crops (critique log); started from projected v2 anchors, then levelled the
# 3/4 eyes (the pitched camera puts the far eye ~11 px higher, which reads as a tilted face),
# pulled features off the profile edge and centred mouths under noses.
LAYOUT = {
    'fawn': {
        'S': dict(eyes=[('F', -16, 14, 'L'), ('F', 16, 14, 'R')], nose=('F', 0, 29), mouth=('F', 0, 37),
                  blush=[('F', -27, 25), ('F', 27, 25)]),
        'SE': dict(eyes=[('F', 8, 14, 'L'), ('Q', 31, 10, 'R')], nose=('Q', 37, 24), mouth=('Q', 32, 32),
                   blush=[('F', -3, 26), ('Q', 42, 17)]),
        'E': dict(eyes=[('P', 27, 9, 'L')], nose=('P', 50, 14), mouth=('P', 44, 23),
                  blush=[('P', 18, 24)]),
    },
    'fox': {
        'S': dict(eyes=[('F', -18, 12, 'L'), ('F', 18, 12, 'R')], nose=('F', 0, 24), mouth=('F', 0, 32),
                  blush=[('F', -30, 23), ('F', 30, 23)]),
        'SE': dict(eyes=[('F', 8, 12, 'L'), ('Q', 31, 7, 'R')], nose=('Q', 40, 19), mouth=('Q', 35, 27),
                   blush=[('F', -4, 26), ('Q', 44, 18)]),
        'E': dict(eyes=[('P', 29, 7, 'L')], nose=('P', 55, 7), mouth=('P', 49, 17),
                  blush=[('P', 20, 24)]),
    },
    'squirrel': {
        'S': dict(eyes=[('F', -17, 12, 'L'), ('F', 17, 12, 'R')], nose=('F', 0, 25), mouth=('F', 0, 31),
                  blush=[('F', -28, 23), ('F', 28, 23)]),
        'SE': dict(eyes=[('F', 8, 12, 'L'), ('Q', 31, 8, 'R')], nose=('Q', 35, 21), mouth=('Q', 31, 27),
                   blush=[('F', -3, 25), ('Q', 42, 16)]),
        'E': dict(eyes=[('P', 28, 7, 'L')], nose=('P', 47, 11), mouth=('P', 44, 18),
                  blush=[('P', 19, 23)]),
    },
    'bunny': {
        'S': dict(eyes=[('F', -16, 10, 'L'), ('F', 16, 10, 'R')], nose=('F', 0, 24), mouth=('F', 0, 30),
                  blush=[('F', -27, 21), ('F', 27, 21)]),
        'SE': dict(eyes=[('F', 7, 11, 'L'), ('Q', 30, 7, 'R')], nose=('Q', 30, 20), mouth=('Q', 28, 26),
                   blush=[('F', -3, 23), ('Q', 39, 14)]),
        'E': dict(eyes=[('P', 26, 6, 'L')], nose=('P', 42, 10), mouth=('P', 40, 17),
                  blush=[('P', 17, 22)]),
    },
    'bluetit': {
        # stripe: hand-drawn navy eye stripe (beak -> eye -> nape), painted only over the white face
        'S': dict(eyes=[('F', -23, 13, 'L'), ('F', 23, 13, 'R')], beak=('F', 0, 28),
                  blush=[('F', -35, 27), ('F', 35, 27)],
                  stripe=[[(-8, 23), (-23, 14), (-44, 13), (-64, 16)], [(8, 23), (23, 14), (44, 13), (64, 16)]]),
        'SE': dict(eyes=[('F', 8, 15, 'L'), ('Q', 39, 9, 'R')], beak=('Q', 46, 23),
                   blush=[('F', -8, 29), ('Q', 51, 20)],
                   stripe=[[(36, 21), (8, 15), (-22, 13), (-64, 13)], [(46, 18), (39, 9), (44, 7)]]),
        'E': dict(eyes=[('P', 34, 8, 'L')], beak=('P', 56, 15),
                  blush=[('P', 21, 26)],
                  stripe=[[(50, 13), (34, 8), (10, 6), (-30, 7), (-64, 10)]]),
    },
}
MIRROR = {'SW': 'SE', 'W': 'E'}
BROWS = {'fawn': True, 'fox': True, 'squirrel': True, 'bunny': True, 'bluetit': False}
LASHES = {'fawn': True, 'fox': False, 'squirrel': True, 'bunny': True, 'bluetit': False}
MOUTHS = {'fawn': 'smile', 'fox': 'cat', 'squirrel': 'cat', 'bunny': 'cat'}


# ----------------------------------------------------------------- drawing helpers
def _put(img, x0, y0, rows, cols, flip=False):
    H, W = img.shape[:2]
    for j, row in enumerate(rows):
        if flip:
            row = row[::-1]
        for i, ch in enumerate(row):
            if ch in '. ':
                continue
            px, py = x0 + i, y0 + j
            if not (0 <= px < W and 0 <= py < H):
                continue
            if ch == 'd' and (px + py) % 2:
                continue
            img[py, px, :3] = cols[ch]
            img[py, px, 3] = 255


def _centre(rows):
    return max(len(r) for r in rows), len(rows)


def _stamp(img, cx, cy, rows, cols, flip=False, halo=None):
    w, h = _centre(rows)
    x0, y0 = int(round(cx - w / 2)), int(round(cy - h / 2))
    if halo is not None:                       # 1 px rim around the glyph (bird eye-ring)
        H, W = img.shape[:2]
        for j, row in enumerate(rows):
            for i, ch in enumerate(row[::-1] if flip else row):
                if ch in '. ':
                    continue
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    px, py = x0 + i + dx, y0 + j + dy
                    if 0 <= px < W and 0 <= py < H:
                        img[py, px, :3] = halo
                        img[py, px, 3] = 255
    _put(img, x0, y0, rows, cols, flip)
    return x0, y0, w, h


STRIPE = (52, 62, 112)


def _stripes(img, polylines, th=5):
    """Thick navy line, painted only over the whitish face feathers (never on the blue cap)."""
    H, W = img.shape[:2]
    rgb = img[..., :3].astype(int)
    white = (img[..., 3] > 0) & (rgb.min(-1) > 200)
    mask = np.zeros((H, W), bool)
    for pl in polylines:
        for (x0, y0), (x1, y1) in zip(pl[:-1], pl[1:]):
            n = int(max(abs(x1 - x0), abs(y1 - y0))) + 1
            for t in np.linspace(0, 1, n * 2):
                x, y = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
                for oy in range(-th // 2, th - th // 2):
                    xi, yi = int(round(x)), int(round(y + oy))
                    if 0 <= xi < W and 0 <= yi < H:
                        mask[yi, xi] = True
    m = mask & white
    img[m, :3] = STRIPE


_REST = {}


def _head_prim(model):
    return max((p for p in model.prims if p['bone'] == 'head'), key=lambda p: float(np.prod(p['r'])))


def _ref(model, C, bt, ox, oy, k):
    """Head centre + muzzle anchor (both projected)."""
    hp = _head_prim(model)
    hx, hy, _, _ = project(C, bt, ('head', hp['c'], np.array((0, 0, 1.0))), ox, oy, k)
    mx, my, _, _ = project(C, bt, model.anchors['mouth'], ox, oy, k)
    return hx, hy, mx, my


def _rest_delta(model, direction, k, yaw, rest_pose):
    key = (model.name, direction)
    if key not in _REST:
        C = camera_matrix(yaw)
        bt = bone_transforms(model, rest_pose)
        hx, hy, mx, my = _ref(model, C, bt, 0.0, 0.0, k)
        _REST[key] = (mx - hx, my - hy)
    return _REST[key]


def draw(img, model, C, bt, ox, oy, k, direction, expr, f, yaw=None, rest_pose=None,
         brow_col=None):
    name = model.name
    view = MIRROR.get(direction, direction)
    flip = direction in MIRROR
    lay = LAYOUT[name].get(view)
    if lay is None:
        return                                   # N / NE / NW: back of the head
    hx, hy, mx, my = _ref(model, C, bt, ox, oy, k)
    # follow head rotation: muzzle anchor delta vs. the rest pose of this direction
    rdx, rdy = _rest_delta(model, direction, k, yaw, rest_pose)
    fx_, fy_ = hx + (mx - hx - rdx), hy + (my - hy - rdy)
    sx = -1 if flip else 1
    cols = dict(BASE)
    cols['I'], cols['J'] = IRIS[name]
    if brow_col is not None:
        cols['k'] = brow_col
    bird = name == 'bluetit'
    happy = expr in ('happy', 'cheer')
    if 'stripe' in lay:
        _stripes(img, [[(fx_ + sx * x, fy_ + y) for x, y in pl] for pl in lay['stripe']])
    # blush first (under everything)
    for g, x, y in lay['blush']:
        _stamp(img, fx_ + sx * x, fy_ + y + (1 if happy else 0), BLUSH[g], cols)
    # eyes
    for g, x, y, outer in lay['eyes']:
        if flip:
            outer = 'R' if outer == 'L' else 'L'
        base_g = g[1:] if g.startswith('b') else g
        cx, cy = fx_ + sx * x, fy_ + y
        halo = (250, 247, 238) if bird else None
        if happy:
            _stamp(img, cx, cy + 1, HAPPY[g], cols, halo=halo)
        elif expr == 'blink':
            x0, y0, w, h = _stamp(img, cx, cy + 4, BLINK[g], cols, halo=halo)
        else:
            x0, y0, w, h = _stamp(img, cx, cy, EYE[g], cols, flip=False, halo=halo)
            hl, hdx, hdy = HIGHLIGHT[g]
            _put(img, x0 + hdx, y0 + hdy, hl, cols)
            sp, sdx, sdy = SPARKLE[g]
            _put(img, x0 + sdx, y0 + sdy, sp, cols)
            if LASHES[name] and base_g in LASH:
                rows, ldx, ldy = LASH[base_g]
                lw = max(len(r) for r in rows)
                if outer == 'L':
                    _put(img, x0 + ldx, y0 + ldy, rows, cols)
                else:
                    _put(img, x0 + w - 1 - ldx - lw + 1, y0 + ldy, rows, cols, flip=True)
        if BROWS[name] and base_g in BROW:
            brow = BROW[base_g]
            bh = len(EYE[g]) // 2 + (7 if happy else 5)
            bx = cx + (1 if outer == 'R' else -1)
            _stamp(img, bx, cy - bh, brow, cols)
    if bird:
        g, x, y = lay['beak']
        rows = BEAK[('o' + g) if expr == 'cheer' else g]
        bc = dict(cols, N=(150, 144, 160), n=(206, 202, 214), O=(84, 76, 96))
        _stamp(img, fx_ + sx * x, fy_ + y, rows, bc, flip=flip)
        return
    # nose + mouth
    g, x, y = lay['nose']
    _stamp(img, fx_ + sx * x, fy_ + y, NOSE[name + g], cols, flip=flip)
    g, x, y = lay['mouth']
    kind = 'cheer' if expr == 'cheer' else MOUTHS[name]
    _stamp(img, fx_ + sx * x, fy_ + y, MOUTH[kind + g], cols, flip=flip)


# ----------------------------------------------------------------- flowers (crown, scarf, collar)
FLOWER = ['.OO.OO.', 'OPPOPPO', 'OPpYpPO', '.OYYYO.', 'OPpYpPO', 'OPPOPPO', '.OO.OO.']
FLOWER_COLS = {
    'flw': {'P': (255, 251, 242), 'p': (244, 232, 220), 'O': (196, 160, 130), 'Y': (246, 204, 96)},
    'flp': {'P': (248, 184, 198), 'p': (238, 156, 176), 'O': (198, 112, 136), 'Y': (250, 222, 120)},
    'fll': {'P': (206, 202, 244), 'p': (184, 178, 230), 'O': (128, 118, 186), 'Y': (250, 222, 120)},
    'fly': {'P': (255, 251, 242), 'p': (244, 232, 220), 'O': (196, 160, 130), 'Y': (246, 204, 96)},
}


def draw_flowers(img, zbuf, model, C, bt, ox, oy, k):
    for bone, pt, nrm, kind in getattr(model, 'flowers', []):
        x, y, z, n = project(C, bt, (bone, pt, nrm / np.linalg.norm(nrm)), ox, oy, k)
        xi, yi = int(x), int(y)
        if not (0 <= xi < zbuf.shape[1] and 0 <= yi < zbuf.shape[0]):
            continue
        if n[2] < -0.15 or zbuf[yi, xi] - z > 2.5:
            continue
        _stamp(img, x, y, FLOWER, FLOWER_COLS[kind])
