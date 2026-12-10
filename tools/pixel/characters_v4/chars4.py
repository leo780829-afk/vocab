"""The five chibi (Q版) forest friends, sculpted as ARTICULATED SPRITE STACKS with the
sprite-stacking skill's articulate.py (VoxelVolume -> export_part -> rig.json).

Every moving piece is its own sub-stack with a hinge pivot: legs (hip), arms / wings
(shoulder), head (neck), ears (ear root), tail (tail root). The face is NOT voxels: it is a
crisp 2D decal plane on the head (export_decal) whose per-direction artwork lives in
faces4.py (see CHARACTERS_V4.md: voxel-painted eyes were tried first and smeared).

Coordinates: x right, y = front (+y faces the camera at turn 0), z up. Every character
uses the same 44 x 40 x 60 voxel box, centred on (21.5, 19.5) so stacks spin in place.

Chibi proportions: head 20-22 voxels tall on a ~19-voxel body+legs (~2 heads tall),
stubby legs 4-5 voxels wide with a 2-voxel gap between them.
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image

import stack4
from stack4 import VoxelVolume, export_part, export_decal, write_rig_manifest, log
from palette4 import R, INK, WHITE

# Models are written in "model units" (44 x 40 x 60 box) and sculpted on a finer voxel grid:
# SC = 1.25 voxels per model unit (round 2: v4 figures were ~70 % of v3's on-screen height).
SC = 1.25
W, L, H = 44, 40, 60
VW, VL, VH = round(W * SC), round(L * SC), round(H * SC)   # 55 x 50 x 75 voxels
C, CY = (W - 1) / 2, (L - 1) / 2   # 21.5, 19.5 (model units) -> voxel centre (27, 24.5)
HEAD_Z = 28.5


def to_v(m):
    return (m + 0.5) * SC - 0.5


def to_m(v):
    return (v + 0.5) / SC - 0.5


def vol():
    return VoxelVolume(VW, VL, VH)


def ell(v, cx, cy, cz, rx, ry, rz, col, keep=None):
    k = None if keep is None else (lambda x, y, z: keep(to_m(x), to_m(y), to_m(z)))
    stack4.ell(v, to_v(cx), to_v(cy), to_v(cz), rx * SC, ry * SC, rz * SC, col, keep=k)


def paint(v, where, col):
    stack4.paint(v, lambda x, y, z: where(to_m(x), to_m(y), to_m(z)), col)


def chain(v, pts, col_fn):
    for i in range(len(pts) - 1):
        a, b = np.array(pts[i], float), np.array(pts[i + 1], float)
        n = max(2, int(np.linalg.norm(b[:3] - a[:3]) * 2 * SC))
        for k in range(n + 1):
            t = k / n
            p = a + (b - a) * t
            ell(v, p[0], p[1], p[2], p[3], p[3], p[3], col_fn(i + t))


def box(v, x0, x1, y0, y1, z0, z1, col):
    v.box(to_v(x0 - 0.5) + 0.5, to_v(x1 + 0.5) - 0.5, to_v(y0 - 0.5) + 0.5, to_v(y1 + 0.5) - 0.5,
          to_v(z0 - 0.5) + 0.5, to_v(z1 + 0.5) - 0.5, col)


# ------------------------------------------------------------------ shared body parts
def leg(side, fur, sock, foot_len=0.0, x_off=4.0, top=6, rx=2.8, ry=3.0):
    """Stubby round leg; side -1 = left (x < C). Hip pivot at the top."""
    v = vol()
    lx = C + side * x_off
    for z in range(0, top + 1):
        f = 1.0 if z > 1 else 1.12
        ell(v, lx, CY + 0.5 + (foot_len if z <= 1 else 0), z, rx * f, ry * f + (foot_len if z <= 1 else 0), 0.6, sock if z <= 2 else fur)
    pivot = (lx, CY + 0.5, top)
    return v, pivot


def arm(side, fur, paw, shoulder_z=15.5):
    v = vol()
    sx = C + side * 7.0
    pts = [(sx, CY + 0.5, shoulder_z, 2.3), (sx + side * 1.8, CY + 1.2, shoulder_z - 4, 2.2), (sx + side * 2.4, CY + 1.6, shoulder_z - 6.5, 2.3)]
    chain(v, pts, lambda t: paw if t > 1.4 else fur)
    return v, (sx, CY + 0.5, shoulder_z)


def body(fur, belly, rx=7.8, ry=6.8, rz=6.6, z=11.8, belly_col_fn=None):
    v = vol()
    ell(v, C, CY, z, rx, ry, rz, fur)
    if belly is not None:
        paint(v, lambda x, y, zz: (y > CY + 2.6) & (((x - C) / 4.6) ** 2 + ((zz - z + 0.5) / 5.8) ** 2 <= 1), belly)
    return v


def head(fur, rx=13.0, ry=11.0, rz=11.0, z=HEAD_Z, muzzle=None, muzzle_r=(5.0, 3.0, 3.4)):
    v = vol()
    ell(v, C, CY + 0.5, z, rx, ry, rz, fur)
    if muzzle is not None:
        mx, my, mz = muzzle_r
        ell(v, C, CY + 0.5 + ry - 1.6, z - 4.2, mx, my, mz, muzzle)
    return v


def neck_pivot():
    return (C, CY + 0.5, 18.0)


# ------------------------------------------------------------------ characters
def fawn():
    fur, cream, pink = R("honey", 2), R("cream", 2), R("pink", 2)
    parts, piv, parent = {}, {}, {}
    for s, n in ((-1, "leg_l"), (1, "leg_r")):
        parts[n], piv[n] = leg(s, fur, R("cocoa", 1))
    b = body(fur, cream)
    # cream back spots (classic fawn dapples)
    for (x, y, z) in [(C - 4, CY - 5.5, 16), (C + 3, CY - 6, 14), (C - 1, CY - 6.3, 11), (C + 5.5, CY - 3, 17), (C - 6.2, CY - 2, 13)]:
        paint(b, lambda xx, yy, zz, x=x, y=y, z=z: ((xx - x) ** 2 + (yy - y) ** 2 + (zz - z) ** 2) <= 2.2, R("cream", 3))
    parts["body"], piv["body"] = b, (C, CY, 6)
    for s, n in ((-1, "arm_l"), (1, "arm_r")):
        parts[n], piv[n] = arm(s, fur, R("honey", 1))
        parent[n] = "body"
    t = vol()
    ell(t, C, CY - 6.6, 13.5, 2.4, 2.4, 3.0, fur)
    paint(t, lambda x, y, z: z <= 12.5, R("cream", 3))
    parts["tail"], piv["tail"] = t, (C, CY - 5.5, 13)
    parent["tail"] = "body"

    hd = head(fur, muzzle=cream)
    # flower crown + antler nubs (no forehead spots: they read as noise from the 3/4 camera)
    for s in (-1, 1):  # antler nubs poking above the head (3 px wide so they never blink)
        ell(hd, C + s * 4.4, CY - 0.5, 41.0, 1.5, 1.5, 2.6, R("cocoa", 2))
        ell(hd, C + s * 5.2, CY - 0.5, 43.4, 1.4, 1.4, 1.2, R("cocoa", 3))
    # flower crown: 3 big flowers + leaves across the front-top of the head
    for k, a in enumerate((-0.8, 0.0, 0.8)):
        fx, fy = C + math.sin(a) * 8.6, CY + 0.5 + math.cos(a) * 4.0
        fz = 38.2 - abs(a) * 1.6
        ell(hd, fx, fy, fz, 2.6, 2.6, 1.8, (R("pink", 2), R("cream", 3), R("pink", 2))[k])
        ell(hd, fx, fy + 0.5, fz + 1.2, 1.0, 1.0, 0.9, R("yellow", 2))
    for a in (-0.4, 0.4, -1.15, 1.15):
        ell(hd, C + math.sin(a) * 9.0, CY + 0.5 + math.cos(a) * 3.6, 38.0 - abs(a) * 1.4, 1.5, 1.5, 1.2, R("green", 2))
    parts["head"], piv["head"] = hd, neck_pivot()
    parent["head"] = "body"
    for s, n in ((-1, "ear_l"), (1, "ear_r")):
        e = vol()
        ex = C + s * 13.2
        ell(e, ex, CY + 0.2, 33.0, 4.4, 1.6, 2.4, fur)
        paint(e, lambda x, y, z: (y >= CY + 1) & (np.abs(x - ex) < 3.0), pink)
        parts[n], piv[n] = e, (C + s * 10.0, CY + 0.2, 33.0)
        parent[n] = "head"
    return parts, piv, parent


def fox():
    fur, white = R("fox", 2), R("cream", 3)
    parts, piv, parent = {}, {}, {}
    for s, n in ((-1, "leg_l"), (1, "leg_r")):
        parts[n], piv[n] = leg(s, fur, R("cocoa", 1))
    b = body(fur, white)
    # blue scarf ring around the neck + a knot tail hanging on the chest
    for k in range(48):
        a = k / 48 * math.tau
        ell(b, C + math.cos(a) * 6.4, CY + 0.6 + math.sin(a) * 5.8, 18.0, 2.0, 2.0, 1.8, R("blue", 2))
    ell(b, C + 3.0, CY + 6.6, 16.0, 1.8, 1.4, 3.0, R("blue", 2))
    parts["body"], piv["body"] = b, (C, CY, 6)
    for s, n in ((-1, "arm_l"), (1, "arm_r")):
        parts[n], piv[n] = arm(s, fur, R("cocoa", 1))
        parent[n] = "body"
    t = vol()
    pts = [(C, CY - 6.0, 10.0, 3.2), (C + 1.0, CY - 10.0, 12.5, 4.6), (C + 2.0, CY - 13.0, 17.5, 4.4), (C + 2.0, CY - 13.5, 22.5, 3.0)]
    chain(t, pts, lambda u: white if u > 2.25 else fur)
    parts["tail"], piv["tail"] = t, (C, CY - 5.5, 10.0)
    parent["tail"] = "body"

    hd = head(fur, muzzle=white, muzzle_r=(5.2, 3.4, 3.2))
    # white cheeks: lower front of the face
    paint(hd, lambda x, y, z: (y > CY + 4.0) & (z < HEAD_Z - 1.5) & (np.abs(x - C) > 3.2), white)
    # blue beret, tilted to the fox's left, with a little stalk
    ell(hd, C + 2.0, CY + 0.0, 39.4, 9.2, 8.2, 2.2, R("blue", 2), keep=lambda x, y, z: z >= 38.4 + (x - C) * 0.06)
    ell(hd, C + 2.0, CY + 0.0, 41.6, 1.2, 1.2, 1.0, R("blue", 1))
    parts["head"], piv["head"] = hd, neck_pivot()
    parent["head"] = "body"
    for s, n in ((-1, "ear_l"), (1, "ear_r")):
        e = vol()
        ex = C + s * 8.4
        for z in range(0, 10):
            r = 3.4 * (1 - z / 10) + 0.6
            ell(e, ex + s * z * 0.30, CY + 0.2, 35.0 + z, r, r * 0.75, 0.6, R("cocoa", 1) if z >= 7 else fur)
        paint(e, lambda x, y, z: (y >= CY + 1.2) & (z < 42) & (np.abs(x - (ex + s * (z - 35) * 0.3)) < 1.6), R("cream", 2))
        parts[n], piv[n] = e, (ex, CY + 0.2, 35.0)
        parent[n] = "head"
    return parts, piv, parent


def squirrel():
    fur, cream = R("cocoa", 2), R("cream", 2)
    parts, piv, parent = {}, {}, {}
    for s, n in ((-1, "leg_l"), (1, "leg_r")):
        parts[n], piv[n] = leg(s, fur, R("cocoa", 1))
    b = body(fur, cream)
    for k in range(48):
        a = k / 48 * math.tau
        ell(b, C + math.cos(a) * 6.4, CY + 0.6 + math.sin(a) * 5.8, 18.0, 2.0, 2.0, 1.8, R("pink", 2))
    ell(b, C - 3.0, CY + 6.6, 16.0, 1.8, 1.4, 3.0, R("pink", 2))
    parts["body"], piv["body"] = b, (C, CY, 6)
    for s, n in ((-1, "arm_l"), (1, "arm_r")):
        parts[n], piv[n] = arm(s, fur, R("cocoa", 1))
        parent[n] = "body"
    # BIG S-curved tail rising behind the head, cream tip curling back
    t = vol()
    pts = [(C, CY - 6.0, 7.0, 3.6), (C + 1.0, CY - 11.0, 10.5, 6.0), (C + 3.0, CY - 13.0, 19.0, 7.0),
           (C + 5.0, CY - 12.5, 28.0, 7.0), (C + 6.5, CY - 13.0, 35.0, 6.0), (C + 8.5, CY - 14.5, 40.0, 4.4)]
    chain(t, pts, lambda u: R("cream", 3) if u > 4.1 else fur)
    # cream fringe along the tail edges
    paint(t, lambda x, y, z: (np.abs(x - C - (z - 7) * 0.24) > 5.4) & (z > 16), R("cream", 2))
    parts["tail"], piv["tail"] = t, (C, CY - 6.0, 8.0)
    parent["tail"] = "body"
    hd = head(fur, muzzle=cream, muzzle_r=(5.0, 3.0, 3.6))
    paint(hd, lambda x, y, z: (y > CY + 6.0) & (z < HEAD_Z - 2) & (np.abs(x - C) <= 7.5), cream)
    parts["head"], piv["head"] = hd, neck_pivot()
    parent["head"] = "body"
    for s, n in ((-1, "ear_l"), (1, "ear_r")):
        e = vol()
        ex = C + s * 7.0          # ears sit on TOP of the head, a little back, so they never cover the face
        ell(e, ex, CY - 2.0, 40.0, 2.6, 1.7, 3.4, fur)
        ell(e, ex + s * 0.4, CY - 2.2, 43.4, 1.9, 1.7, 1.7, R("cocoa", 1))   # ear tuft (>= 2 px: skill thin-part rule)
        paint(e, lambda x, y, z: (y >= CY - 1.0) & (z < 42.0) & (np.abs(x - ex) < 1.4), R("pink", 2))
        parts[n], piv[n] = e, (ex, CY - 2.0, 37.5)
        parent[n] = "head"
    return parts, piv, parent


def bunny():
    fur, pink = R("cream", 2), R("pink", 2)
    parts, piv, parent = {}, {}, {}
    for s, n in ((-1, "leg_l"), (1, "leg_r")):
        parts[n], piv[n] = leg(s, fur, R("cream", 1), foot_len=1.0)
    b = body(fur, R("cream", 3))
    for k in range(48):  # yellow collar
        a = k / 48 * math.tau
        ell(b, C + math.cos(a) * 6.2, CY + 0.6 + math.sin(a) * 5.6, 18.0, 1.7, 1.7, 1.5, R("yellow", 2))
    ell(b, C, CY + 6.8, 17.2, 1.6, 1.3, 1.6, R("yellow", 3))   # little bell
    parts["body"], piv["body"] = b, (C, CY, 6)
    for s, n in ((-1, "arm_l"), (1, "arm_r")):
        parts[n], piv[n] = arm(s, fur, R("cream", 3))
        parent[n] = "body"
    t = vol()
    ell(t, C, CY - 7.0, 10.5, 3.2, 3.0, 3.0, R("cream", 3))
    parts["tail"], piv["tail"] = t, (C, CY - 5.5, 10.5)
    parent["tail"] = "body"
    hd = head(fur, muzzle=R("cream", 3), muzzle_r=(5.0, 2.8, 3.2))
    parts["head"], piv["head"] = hd, neck_pivot()
    parent["head"] = "body"
    for s, n in ((-1, "ear_l"), (1, "ear_r")):
        e = vol()
        ex = C + s * 4.6
        for z in range(0, 17):
            u = z / 16
            rx = 2.9 * math.sin(math.pi * (0.18 + 0.8 * u)) + 0.6
            ell(e, ex + s * u * 2.0, CY - 0.5, 36.0 + z, rx, 1.8, 0.6, fur)
        paint(e, lambda x, y, z: (y >= CY + 0.5) & (z > 38) & (z < 51) & (np.abs(x - (ex + s * (z - 36) / 8)) < 1.5), pink)
        parts[n], piv[n] = e, (ex, CY - 0.5, 37.0)
        parent[n] = "head"
    return parts, piv, parent


def bluetit():
    blue, yellow, white = R("blue", 2), R("yellow", 2), R("cream", 3)
    parts, piv, parent = {}, {}, {}
    for s, n in ((-1, "leg_l"), (1, "leg_r")):
        v = vol()
        lx = C + s * 3.6
        for z in range(0, 10):
            if z <= 1:
                ell(v, lx, CY + 1.4, z, 2.4, 3.0, 0.6, R("grey", 1))   # little feet
            else:
                ell(v, lx, CY + 0.5, z, 1.3, 1.3, 0.6, R("grey", 1))   # 2-3 px legs (never blink)
        parts[n], piv[n] = v, (lx, CY + 0.5, 9)
    b = vol()
    ell(b, C, CY, 15.0, 9.0, 7.8, 7.4, R("blue", 1))
    paint(b, lambda x, y, z: (y > CY - 1.5), yellow)          # yellow breast
    paint(b, lambda x, y, z: (y > CY + 3.0) & (np.abs(x - C) < 1.2) & (z < 20), R("blue", 0))  # dark belly stripe
    # satchel strap (diagonal band across the chest) + satchel on the right hip
    paint(b, lambda x, y, z: (y > CY - 2) & (np.abs((x - C) - (z - 16) * 0.95) < 1.2), R("cocoa", 2))
    box(b, C + 8, C + 10, CY - 3, CY + 3, 8, 12, R("cocoa", 2))
    box(b, C + 8, C + 10, CY - 3, CY + 3, 13, 14, R("cocoa", 3))
    parts["body"], piv["body"] = b, (C, CY, 6)
    for s, n in ((-1, "wing_l"), (1, "wing_r")):
        w = vol()
        wx = C + s * 8.6
        ell(w, wx, CY - 1.0, 16.5, 2.2, 5.4, 6.4, R("blue", 2))
        paint(w, lambda x, y, z: (np.abs(z - 18.5) < 1.0), white)    # white wing bar
        paint(w, lambda x, y, z: (z < 13.5), R("blue", 1))            # darker flight feathers
        parts[n], piv[n] = w, (C + s * 7.0, CY - 1.0, 21.0)
        parent[n] = "body"
    t = vol()
    for k in range(7):
        ell(t, C, CY - 7.5 - k * 0.8, 11.0 - k * 0.6, 3.6 - k * 0.25, 1.6, 1.0, R("blue", 1))
    parts["tail"], piv["tail"] = t, (C, CY - 6.5, 11.5)
    parent["tail"] = "body"
    hd = vol()
    hz = 32.0
    ell(hd, C, CY + 0.5, hz, 13.4, 11.2, 11.4, white)                 # white face/cheeks
    paint(hd, lambda x, y, z: (z > hz + 5.0 - np.maximum(0, CY + 0.5 - y) * 0.25) | (y < CY - 5.0), R("blue", 2))   # blue cap + nape (white face below)
    paint(hd, lambda x, y, z: (z <= hz - 5.5) & (y < CY + 2.0), R("blue", 0))   # navy collar line at the back
    ell(hd, C, CY - 2.0, hz + 11.0, 3.4, 4.2, 2.8, R("blue", 2))
    ell(hd, C, CY - 3.5, hz + 13.0, 2.0, 2.4, 1.6, R("blue", 2))        # little crest tuft
    parts["head"], piv["head"] = hd, (C, CY + 0.5, 22.0)
    parent["head"] = "body"
    return parts, piv, parent


MODELS = {"fawn": fawn, "fox": fox, "squirrel": squirrel, "bunny": bunny, "bluetit": bluetit}
ORDER = ["leg_l", "leg_r", "body", "tail", "arm_l", "arm_r", "wing_l", "wing_r", "head", "ear_l", "ear_r"]
HEADS = {"bluetit": (C, CY + 0.5, 32.0)}


def build(name: str, out_dir: Path, face_decal: Image.Image | None = None) -> Path:
    """Sculpt + export every part with the skill (export_part / export_decal / write_rig_manifest)."""
    parts, piv, parent = MODELS[name]()
    metas = []
    for n in ORDER:
        if n not in parts:
            continue
        pv = tuple(to_v(p) for p in piv[n])
        m = export_part(parts[n], out_dir, f"{name}_{n}", pivot=pv, export_normals=True)
        m["name"] = n
        metas.append(m)
        log(f"  articulate.export_part(VoxelVolume({VW},{VL},{VH}), '{out_dir}', '{name}_{n}', pivot={tuple(round(p, 2) for p in pv)}) "
            f"-> {m['h']} slices of {m['w']} x {m['l']} px, {m['voxels']} voxels -> {out_dir / m['slices']}")
    hc = tuple(to_v(c) for c in HEADS.get(name, (C, CY + 0.5, HEAD_Z)))
    decals = []
    if face_decal is not None:
        # face plane on the front of the head (u = +x, v = -z), owned by the head part
        fw, fh = face_decal.size
        origin = (hc[0] - fw / 2, hc[1] + 10.2 * SC, hc[2] + 4 * SC)
        d = export_decal(face_decal, out_dir, f"{name}_face", origin=origin, u_axis=(1, 0, 0), v_axis=(0, 0, -1), part="head")
        decals.append(d)
        log(f"  articulate.export_decal('{name}_face', origin={tuple(round(o, 2) for o in origin)}, u=(1,0,0), v=(0,0,-1), part='head') "
            f"-> {d['w']} x {d['h']} px decal -> {out_dir / d['image']}")
    rig = write_rig_manifest(out_dir, metas, (VW, VL, VH), decals=decals)
    data = json.loads(rig.read_text())
    data["v4"] = {"parent": parent, "head_center": list(hc), "character": name, "voxels_per_model_unit": SC}
    rig.write_text(json.dumps(data, indent=2) + "\n")
    log(f"  articulate.write_rig_manifest('{out_dir}', {len(metas)} parts, bounds=({VW},{VL},{VH}), decals={len(decals)}) -> {rig}")
    return rig


if __name__ == "__main__":
    out = Path(sys.argv[1])
    for n in sys.argv[2:] or MODELS:
        print(build(n, out / n))
