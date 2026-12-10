"""Face QA: crops every head (open / blink / cheer) per direction, scaled up, so each hand-tuned
face can be checked for centring, side and mush.
  python3 tools/pixel/characters_v3/check_faces.py <names,comma> <scale> <out.png> <dirs,comma>
"""
import sys
sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__)))
import numpy as np
from PIL import Image
import anim, models, faces
from raycast3d import camera_matrix, bone_transforms, project
names = sys.argv[1].split(',') if len(sys.argv) > 1 else ['fawn','fox','squirrel','bunny','bluetit']
dirs = sys.argv[4].split(',') if len(sys.argv) > 4 else ['S','SE','E','SW','W']
cases = [('idle',0),('idle',4),('celebrate',3)]
K = int(sys.argv[2]) if len(sys.argv) > 2 else 3
R = 52
tiles = []
for n in names:
    m = models.BUILDERS[n]()
    row = []
    for d in dirs:
        for a, f in cases:
            img = anim.render_frame(m, a, f, d)
            p, _, lift, _ = anim.pose(m, a, f); anim.finish_head(m, p, d)
            C = camera_matrix(anim.YAW[d]); bt = bone_transforms(m, p)
            hp = faces._head_prim(m)
            hx, hy, _, _ = project(C, bt, ('head', hp['c'], np.array((0,0,1.))), anim.ORIGIN[0], anim.ORIGIN[1]-lift*2, m.scale*2)
            cx, cy = int(hx + (18 if d in ('SE','E') else -18 if d in ('SW','W') else 0)), int(hy + 16)
            pad = np.zeros((img.shape[0]+2*R, img.shape[1]+2*R, 4), np.uint8); pad[R:-R, R:-R] = img
            row.append(pad[cy:cy+2*R, cx:cx+2*R])
    tiles.append(np.concatenate(row, 1))
im = np.concatenate(tiles, 0)
bg = Image.new('RGBA', (im.shape[1], im.shape[0]), (246,239,223,255)); bg.alpha_composite(Image.fromarray(im))
bg = bg.resize((bg.width*K, bg.height*K), Image.NEAREST)
bg.save(sys.argv[3] if len(sys.argv) > 3 else 'faces.png'); print(bg.size)
