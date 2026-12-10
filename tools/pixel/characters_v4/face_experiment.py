"""Evidence for the one non-stacked part: faces. Paint the eyes/nose/blush INTO the head voxels
(a real stacked face) and render it next to the decal face, at in-game size and 6x.
Writes docs/pixel-forest/assets/characters_v4/critique/face_voxel_vs_decal.png"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import stack4, render4, chars4, fx4  # noqa: E402
from palette4 import INK, R, WHITE  # noqa: E402

OUT = stack4.ROOT / "docs/pixel-forest/assets/characters_v4/critique"
OUT.mkdir(parents=True, exist_ok=True)
names = ["fawn", "fox", "bunny"]
rows = []
for n in names:
    rig = stack4.Rig(stack4.ROOT / "docs/pixel-forest/assets/characters_v4/rigs" / n)
    head = rig.parts["head"]
    vol = head["vol"].copy()
    off = np.array(head["offset"])
    hc = np.array(rig.extra["head_center"])
    # paint eye voxels on the front surface: 3x4 voxel eyes, 1 highlight voxel, blush, nose
    h, l, w = vol.shape[:3]
    occ = vol[..., 3] > 0
    for side in (-1, 1):
        ex = hc[0] + side * 5.5 * chars4.SC - off[0]
        for dz in range(-2, 3):
            for dx in (-1, 0, 1):
                z = int(round(hc[2] + 1 * chars4.SC - off[2] + dz))
                x = int(round(ex + dx))
                ys = np.nonzero(occ[z, :, x])[0]
                if len(ys):
                    y = ys.max()
                    vol[z, y, x, :3] = WHITE if (dz == 2 and dx == -1) else INK
                    if y - 1 >= 0 and occ[z, y - 1, x]:
                        vol[z, y - 1, x, :3] = INK
        z = int(round(hc[2] - 2.5 * chars4.SC - off[2]))
        for dx in (-1, 0):
            x = int(round(ex + side * 2 + dx))
            ys = np.nonzero(occ[z, :, x])[0]
            if len(ys):
                vol[z, ys.max(), x, :3] = R("pink", 2)
    rig.parts["head"] = dict(head, vol=vol)
    row = []
    for d in ("S", "SE", "E"):
        a = render4.TURN[d]
        vox, _, _ = render4.render_frame(rig, {}, a, face=False, direction=d)
        rig.parts["head"] = head
        dec, _, _ = render4.render_frame(rig, {}, a, direction=d)
        rig.parts["head"] = dict(head, vol=vol)
        row += [vox, dec]
    rows.append(row)
    rig.parts["head"] = head
K = 4
FW, FH = render4.FW, render4.FH
img = Image.new("RGBA", (40 + 6 * FW * K, 80 + len(rows) * (FH - 30) * K), (255, 246, 226, 255))
dr = ImageDraw.Draw(img)
dr.text((10, 8), "Faces: painted INTO the stacked head voxels (left of each pair) vs crisp decal (right). S / SE / E, 4x", fill=INK, font=fx4.font(26))
for j, lbl in enumerate(["S voxel", "S decal", "SE voxel", "SE decal", "E voxel", "E decal"]):
    dr.text((30 + j * FW * K + 20, 46), lbl, fill=INK, font=fx4.font(22))
for i, row in enumerate(rows):
    for j, f in enumerate(row):
        t = Image.new("RGBA", (FW, FH - 30), (*R("green", 3), 255))
        t.alpha_composite(Image.fromarray(f[20:FH - 10]))
        img.paste(t.resize((FW * K, (FH - 30) * K), Image.NEAREST), (30 + j * FW * K, 80 + i * (FH - 30) * K))
img.save(OUT / "face_voxel_vs_decal.png")
print("->", OUT / "face_voxel_vs_decal.png")
