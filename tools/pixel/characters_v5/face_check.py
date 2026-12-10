"""Automated face sanity check on the RENDERED frames (not on the source maps), so a
compositing mistake would be caught.

Per SE frame:
  * find the nose by exact pattern (4 ink over 2 ink, cream at the lower corners) -> face origin
  * cut the face box relative to the nose; frames with the same expression must be pixel-identical
  * eyes = the two biggest 4-connected dark components in the eye band; check
      - same top row and same bottom row (level),
      - inner edges equidistant from the nose centre line (symmetric about the muzzle centre),
      - far eye is not wider than the near eye (3/4 foreshortening)
  * mouth bbox centred on the nose centre line; blush pixels mirror about it (within the head)
  * crown + ears crop (relative to the nose) identical across every frame -> crown straight, fixed
  * no stray pixels: no opaque pixel without an opaque 8-neighbour
  * every colour is in the scene palette (no anti-aliasing / blending)
Front still: ink mask of the head is mirror-symmetric about x = 40.
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import fawn_art as A  # noqa: E402
import fawn_build as B  # noqa: E402
from anims import ANIMS  # noqa: E402
from palette5 import KEY, scene_palette  # noqa: E402

INK = np.array(KEY["o"])
CREAM = np.array(KEY["c"])
DARK = {KEY["o"], KEY["e"], KEY["E"], KEY["W"]}   # eye pixels (ink, iris, glint, highlight)


def is_col(a, y, x, col):
    return a[y, x, 3] == 255 and tuple(a[y, x, :3]) == tuple(col)


def find_nose(a):
    hits = []
    H, W = a.shape[:2]
    for y in range(H - 2):
        for x in range(W - 4):
            if all(is_col(a, y, x + i, INK) for i in range(4)) and is_col(a, y + 1, x + 1, INK) \
                    and is_col(a, y + 1, x + 2, INK) and is_col(a, y + 1, x, CREAM) and is_col(a, y + 1, x + 3, CREAM):
                hits.append((x, y))
    return hits


def components(mask):
    H, W = mask.shape
    seen = np.zeros_like(mask, bool)
    comps = []
    for y in range(H):
        for x in range(W):
            if mask[y, x] and not seen[y, x]:
                st, pts = [(y, x)], []
                seen[y, x] = True
                while st:
                    cy, cx = st.pop()
                    pts.append((cy, cx))
                    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1)):
                        ny, nx = cy + dy, cx + dx
                        if 0 <= ny < H and 0 <= nx < W and mask[ny, nx] and not seen[ny, nx]:
                            seen[ny, nx] = True
                            st.append((ny, nx))
                comps.append(pts)
    return comps


def stray_pixels(a):
    op = a[:, :, 3] == 255
    p = np.pad(op, 1)
    n = sum(np.roll(np.roll(p, dy, 0), dx, 1) for dy in (-1, 0, 1) for dx in (-1, 0, 1) if (dy, dx) != (0, 0))[1:-1, 1:-1]
    return int((op & (n == 0)).sum())


def main(out_path=None):
    lines = []
    P = lambda s="": lines.append(s)  # noqa: E731
    ok_all = True
    pal = set(scene_palette())
    # nose stamp: top row cols 0..3, the face centre line is at nose_x + 2 (pixel boundary)
    FACE = (-11, -11, 15, 6)        # face box relative to nose (x0, y0, x1, y1), covers eyes..mouth+blush
    CROWN = (-20, -31, 18, -14)     # crown + nubs + ears band relative to nose
    P("VO-PX-005 v5 fawn — automated face check on rendered frames")
    P("=" * 72)
    refs, crown_ref = {}, None
    # crown pixels relative to the nose: crown layer is pasted at head (-1, -4), nose at head NOSE_AT
    c0, c1 = B.CROWN[0], B.CROWN[-1]
    ox0, oy0 = -1 - A.NOSE_AT[0], -4 - A.NOSE_AT[1]
    CROWN_PIX = [(ox0 + x, oy0 + y) for y, r in enumerate(c0) for x, ch in enumerate(r)
                 if ch != "." and c1[y][x] == ch]
    P(f"crown pixels compared per frame (sprig excluded): {len(CROWN_PIX)}")
    for anim, poses in ANIMS.items():
        for i, pose in enumerate(poses):
            a = B.frame(pose).rgba()
            tag = f"{anim}[{i}] expr={pose.expr:<11}"
            noses = find_nose(a)
            errs = []
            if len(noses) != 1:
                errs.append(f"nose found {len(noses)}x")
                P(f"{tag} FAIL {errs}")
                ok_all = False
                continue
            nx, ny = noses[0]
            cx2 = 2 * nx + 4                 # 2 * centre line (integer arithmetic)
            x0, y0, x1, y1 = nx + FACE[0], ny + FACE[1], nx + FACE[2], ny + FACE[3]
            face = a[y0:y1, x0:x1].copy()
            key = pose.expr
            if key not in refs:
                refs[key] = (face, f"{anim}[{i}]")
                same = "reference"
            else:
                same = "identical to " + refs[key][1] if np.array_equal(face, refs[key][0]) else "DIFFERS from " + refs[key][1]
                if same.startswith("DIFF"):
                    errs.append(same)
            # eyes
            bx0 = nx - 10                   # stay inside the head outline
            band = a[ny - 11:ny - 2, bx0:nx + 13]
            m = np.zeros(band.shape[:2], bool)
            for yy in range(band.shape[0]):
                for xx in range(band.shape[1]):
                    if band[yy, xx, 3] == 255 and tuple(band[yy, xx, :3]) in DARK:
                        m[yy, xx] = True
            comps = sorted(components(m), key=len, reverse=True)
            if pose.expr in ("open", "blink", "happy", "happy_smile") and len(comps) >= 2:
                e1, e2 = sorted(comps[:2], key=lambda c: min(p[1] for p in c))
                ys1 = (min(p[0] for p in e1), max(p[0] for p in e1))
                ys2 = (min(p[0] for p in e2), max(p[0] for p in e2))
                xs1 = (min(p[1] for p in e1) + bx0, max(p[1] for p in e1) + bx0)
                xs2 = (min(p[1] for p in e2) + bx0, max(p[1] for p in e2) + bx0)
                d_near = cx2 - 2 * (xs1[1] + 1)          # 2 * (centre - near inner edge)
                d_far = 2 * xs2[0] - cx2                 # 2 * (far inner edge - centre)
                level = ys1 == ys2
                sym = d_near == d_far
                narrower = (xs2[1] - xs2[0]) <= (xs1[1] - xs1[0])
                if not level:
                    errs.append(f"eye rows {ys1} vs {ys2}")
                if not sym:
                    errs.append(f"eye inner edges {d_near / 2} vs {d_far / 2} from centre")
                if not narrower:
                    errs.append("far eye wider than near eye")
                eyeinfo = (f"eyes rows {ys1[0]}-{ys1[1]} | {ys2[0]}-{ys2[1]}  widths {xs1[1] - xs1[0] + 1}/{xs2[1] - xs2[0] + 1}"
                           f"  inner-edge dist {d_near / 2:.1f}/{d_far / 2:.1f}")
            else:
                errs.append(f"eyes not found ({len(comps)} comps)")
                eyeinfo = "-"
            # mouth: ink/brown pixels in the 3 rows below the nose
            mouth = [(yy, xx) for yy in range(ny + 2, ny + 5) for xx in range(nx - 2, nx + 6)
                     if a[yy, xx, 3] == 255 and tuple(a[yy, xx, :3]) in (KEY["o"], KEY["1"], KEY["P"])]
            if mouth:
                mxs = [p[1] for p in mouth]
                mc2 = min(mxs) + max(mxs) + 1
                if mc2 != cx2:
                    errs.append(f"mouth centre {mc2 / 2} vs nose centre {cx2 / 2}")
            # blush mirror (far blush may be clipped by the head edge in 3/4 -> check mirrored subset)
            bl = [(yy, xx) for yy in range(ny - 3, ny + 1) for xx in range(x0, x1)
                  if a[yy, xx, 3] == 255 and tuple(a[yy, xx, :3]) == KEY["p"]]
            bl_set = set(bl)
            unmatched = [p for p in bl if (p[0], cx2 - 1 - p[1]) not in bl_set]
            if unmatched:
                errs.append(f"blush not mirrored: {unmatched}")
            # crown straight + fixed to the head: every crown pixel (except the 1 px trailing sprig)
            # must sit at the same place relative to the nose in every frame
            core = np.array([a[ny + oy, nx + ox] for (ox, oy) in CROWN_PIX])
            if crown_ref is None:
                crown_ref = (core, f"{anim}[{i}]")
                crown_s = "crown reference"
            else:
                crown_s = "crown identical" if np.array_equal(core, crown_ref[0]) else "crown DIFFERS"
                if "DIFFERS" in crown_s:
                    errs.append(crown_s)
            stray = stray_pixels(a)
            if stray:
                errs.append(f"{stray} stray pixels")
            cols = {tuple(c) for c in a[a[:, :, 3] == 255][:, :3]}
            off = cols - pal
            if off:
                errs.append(f"{len(off)} off-palette colours")
            alpha_ok = set(np.unique(a[:, :, 3])) <= {0, 255}
            if not alpha_ok:
                errs.append("semi-transparent pixels")
            ok = not errs
            ok_all &= ok
            P(f"{tag} {'PASS' if ok else 'FAIL'}  nose@({nx},{ny}) centre x={cx2 / 2}  face {same}; {eyeinfo}; "
              f"{crown_s}; stray=0; colours={len(cols)}" + ("" if ok else f"  ERR {errs}"))
    # ears matched: far ear = exact mirror of near ear (shape), one shade darker
    near = np.array([[ch != "." for ch in r] for r in A.EAR_NEAR])
    far = np.array([[ch != "." for ch in r] for r in B.EAR_FAR])
    ears_ok = np.array_equal(near[:, ::-1], far)
    P()
    P(f"ears: far-ear silhouette == mirror(near-ear silhouette): {ears_ok}")
    ok_all &= ears_ok
    # source-level symmetry of every SE expression stamp pair
    for name, (en, ef, _, _) in B.FACES.items():
        rn = [j for j, r in enumerate(en) if r.strip(".")]
        rf = [j for j, r in enumerate(ef) if r.strip(".")]
        P(f"stamp '{name}': near-eye rows {rn[0]}-{rn[-1]}, far-eye rows {rf[0]}-{rf[-1]}, "
          f"near x {A.NEAR_EYE_X}..{A.NEAR_EYE_X + len(en[0]) - 1}, far x {A.FAR_EYE_X}..{A.FAR_EYE_X + len(ef[0]) - 1}, "
          f"MX={A.MX}: inner gaps {A.MX - (A.NEAR_EYE_X + len(en[0]))} / {A.FAR_EYE_X - A.MX}")
        ok_all &= rn == rf and (A.MX - (A.NEAR_EYE_X + len(en[0]))) == (A.FAR_EYE_X - A.MX)
    # front still: ink mask mirror-symmetric about x = 40 in the head rows
    a = B.front_frame().rgba()
    # ink + eye interior (iris / glint / highlight) count as one class: eye stamps are not mirrored on
    # purpose (both highlights top-left = one light direction) but their outlines are symmetric
    ink = np.zeros(a.shape[:2], bool)
    for c in DARK:
        ink |= np.all(a[:, :, :3] == np.array(c), axis=2)
    ink &= a[:, :, 3] == 255
    op = a[:, :, 3] == 255
    reg = slice(4, 44)              # head + crown + ears (the scarf knot below is one-sided on purpose)
    mis_ink = int((ink[reg, :40] != ink[reg, 40:80][:, ::-1]).sum())
    mis_op = int((op[:, :40] != op[:, 40:80][:, ::-1]).sum())
    P(f"front (S) still: head dark-line mask (ink+eye) asymmetry about x=40: {mis_ink} px (rows 4-43; eye highlights are not ink); whole-silhouette asymmetry: {mis_op} px (scarf knot + tails hang on one side)")
    P(f"front (S) stray pixels: {stray_pixels(a)}")
    ok_all &= mis_ink == 0 and stray_pixels(a) == 0
    P()
    P("RESULT: " + ("ALL PASS" if ok_all else "SOME CHECKS FAILED"))
    txt = "\n".join(lines) + "\n"
    if out_path:
        Path(out_path).write_text(txt)
    print(txt)
    return ok_all


if __name__ == "__main__":
    sys.exit(0 if main(sys.argv[1] if len(sys.argv) > 1 else None) else 1)
