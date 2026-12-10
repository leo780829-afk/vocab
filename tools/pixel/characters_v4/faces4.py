"""Hand-authored pixel faces = the head's decal plane (articulate.export_decal), drawn per
direction and expression. The faces ride on the head hinge (anchor = projected head centre)
and are clipped to the head's own pixels in the id pass, so they never spill off the head.

Glyph keys:  K ink (eyes, nose, mouth)  W white highlight  P blush  T tongue  B beak  b beak shadow
             S navy eye stripe (blue tit)  N pink nose (bunny)  . transparent
"""
from __future__ import annotations

import numpy as np

from palette4 import INK, WHITE, R

SC = 1.25   # layouts below are in model units (see chars4.SC); glyphs are drawn 1:1

COL = {
    "K": INK, "W": WHITE, "P": R("pink", 2), "T": R("pink", 1), "B": R("grey", 1), "b": R("grey", 0),
    "S": R("blue", 0), "N": R("pink", 1), "M": R("cocoa", 1),
}

G = {
    # eyes (near = full, far = foreshortened for 3/4 views, side = profile)
    "eye":       [".KKK.", "KWWKK", "KWKKK", "KKKKK", "KKKKW", ".KKK."],
    "eye_far":   [".KK.", "WWKK", "WKKK", "KKKK", "KKKK", ".KK."],
    "eye_far_l": [".KK.", "WWKK", "WKKK", "KKKK", "KKKK", ".KK."],
    "eye_side":  [".KK.", "WWKK", "WKKK", "KKKK", "KKKK", ".KK."],
    "blink":     [".....", ".....", ".....", "K...K", ".KKK.", "....."],
    "blink_far": ["....", "....", "....", "K..K", ".KK.", "...."],
    "blink_far_l": ["....", "....", "....", "K..K", ".KK.", "...."],
    "blink_side": ["....", "....", "....", "K..K", ".KK.", "...."],
    "happy":     [".....", "..K..", ".K.K.", "K...K", ".....", "....."],
    "happy_far": ["....", ".KK.", "K..K", "K..K", "....", "...."],
    "happy_far_l": ["....", ".KK.", "K..K", "K..K", "....", "...."],
    "happy_side": ["....", ".KK.", "K..K", "K..K", "....", "...."],
    "blush":     ["PPP"],
    "blush1":    ["P"],
    # noses / mouths
    "nose":      ["KKK", ".K."],
    "nose1":     ["K"],
    "pnose":     ["NNN", ".N."],
    "pnose1":    ["N"],
    "mouth":     ["K.K.K", ".K.K."],      # small 'w' cat smile under the nose
    "mouth_r":   ["K.", ".K"],
    "mouth_l":   [".K", "K."],
    "cheer":     ["KKKKK", "KTTTK", ".KTK.", "..K.."],
    "cheer_r":   ["KK", "TK", "K."],
    "cheer_l":   ["KK", "KT", ".K"],
    # blue tit beak + stripe
    "beak":      ["KBK", ".b."],
    "beak_r":    ["KBB", ".bK"],
    "beak_l":    ["BBK", "Kb."],
    "beak_side": ["BBK", "bK."],
    "beak_side_l": ["KBB", ".Kb"],
    "beak_open": ["KBK", "KTK", ".b."],
    "beak_open_r": ["KBB", "KTK", ".b."],
    "beak_open_l": ["BBK", "KTK", ".b."],
}


def _eyes(expr, key):
    """eye glyph key for this expression (key = eye/eye_far/eye_far_l/eye_side)."""
    base = {"open": "eye", "blink": "blink", "happy": "happy", "cheer": "happy"}[expr]
    return key.replace("eye", base, 1) if key != "eye" else base


# Layouts: (glyph, dx, dy) from the projected head centre, top-left of the glyph.
# Built by hand per direction from 8x crops of the heads (critique/face_*); W is drawn as its
# own layout (eye glyphs keep their highlight on the upper-left, nose/mouth turn the other way).
MAMMAL = {
    "S":  [("eye", -8, 1), ("eye", 4, 1), ("blush", -10, 5), ("blush", 8, 5), ("NOSE", -1, 6), ("MOUTH", -2, 7)],
    "SE": [("eye", -5, 1), ("eye_far", 6, 1), ("blush", -7, 5), ("blush1", 8, 5), ("NOSE", 3, 6), ("MOUTH_r", 3, 7)],
    "E":  [("eye_side", 3, 1), ("blush", 2, 5), ("NOSE1", 10, 6), ("MOUTH_r", 8, 7)],
    "SW": [("eye_far_l", -8, 1), ("eye", 1, 1), ("blush1", -9, 5), ("blush", 3, 5), ("NOSE", -5, 6), ("MOUTH_l", -5, 7)],
    "W":  [("eye_side", -6, 1), ("blush", -4, 5), ("NOSE1", -11, 6), ("MOUTH_l", -10, 7)],
}
# blue tit: the navy stripe runs THROUGH the eye (rows 2-3 of the eye) out to the nape, the eye
# gets a 1px white feather rim so it still reads on the stripe, and the beak is a 3x2 grey wedge.
BIRD = {
    "S":  [("SL", -13, 2), ("SR", 8, 2), ("eye", -8, 1), ("eye", 4, 1), ("blush", -10, 6), ("blush", 8, 6), ("BEAK", -1, 5)],
    "SE": [("SL", -11, 2), ("SR4", 9, 2), ("eye", -5, 1), ("eye_far", 6, 1), ("blush", -7, 6), ("BEAK_r", 3, 5)],
    "E":  [("SL", -6, 2), ("eye_side", 2, 1), ("blush", 1, 6), ("BEAK_side", 9, 4)],
    "SW": [("SL4", -13, 2), ("SR", 5, 2), ("eye_far_l", -8, 1), ("eye", 1, 1), ("blush", 3, 6), ("BEAK_l", -6, 5)],
    "W":  [("SR", -2, 2), ("eye_side", -5, 1), ("blush", -5, 6), ("BEAK_side_l", -12, 4)],
}
STRIPE = {"SL": ["SSSSS", "SSSSS"], "SR": ["SSSSS", "SSSSS"], "SR4": ["SSSS", "SSSS"], "SL4": ["SSSS", "SSSS"],
          "RIM": [".WWW.", "W...W", "W...W", "W...W", "W...W", "W...W", ".WWW."],
          "RIMF": [".WW.", "W..W", "W..W", "W..W", "W..W", "W..W", ".WW."], "RIMS": [".WW.", "W..W", "W..W", "W..W", "W..W", "W..W", ".WW."]}

NOSE = {"fawn": "nose", "fox": "nose", "squirrel": "nose", "bunny": "pnose"}


def glyph_for(name, key, expr):
    if key.startswith("eye"):
        return G[_eyes(expr, key)]
    if key in STRIPE:
        return STRIPE[key]
    if key.startswith("NOSE"):
        n = NOSE[name]
        return G[n + ("1" if key.endswith("1") else "")]
    if key.startswith("MOUTH"):
        suf = key[5:].lower()
        return G[("cheer" if expr == "cheer" else "mouth") + suf]
    if key.startswith("BEAK"):
        suf = key[4:].lower()
        if expr == "cheer" and suf in ("", "_r", "_l"):
            return G["beak_open" + suf]
        return G["beak" + suf]
    return G[key]


def layout(name, direction):
    table = BIRD if name == "bluetit" else MAMMAL
    return table.get(direction)


def stamp(img, ids, head_id, name, direction, expr, hx, hy, offsets=None):
    lay = layout(name, direction)
    if lay is None:
        return
    off = (offsets or OFFSET).get((name, direction), (0, 0))
    ox, oy = int(round(hx)) + off[0], int(round(hy)) + off[1]
    lay = [(k, int(round(dx * SC)), int(round(dy * SC))) for k, dx, dy in lay]
    head = ids[..., 0] == head_id
    for key, dx, dy in lay:
        g = glyph_for(name, key, expr)
        for r, row in enumerate(g):
            for c, ch in enumerate(row):
                if ch == ".":
                    continue
                y, x = oy + dy + r, ox + dx + c
                if 0 <= y < img.shape[0] and 0 <= x < img.shape[1] and head[y, x]:
                    img[y, x, :3] = COL[ch]


# per-character nudges (e.g. the fox's longer muzzle) - filled in during the critique rounds
OFFSET: dict = {}


def decal_image(name, direction, expr="open"):
    """The face layout for one direction as a standalone RGBA decal (for articulate.export_decal)."""
    from PIL import Image
    S = 40
    img = np.zeros((S, S, 4), np.uint8)
    ids = np.zeros((S, S, 4), np.uint8)
    ids[..., 0] = 1
    stamp(img, ids, 1, name, direction, expr, S // 2, S // 2 - 6)
    img[..., 3] = np.where(img[..., :3].any(-1), 255, 0)
    im = Image.fromarray(img)
    return im.crop(im.getbbox())
