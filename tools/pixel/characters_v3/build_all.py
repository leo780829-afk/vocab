"""Render every v3 character x animation x direction and write all outputs (VO-PX-003).

    python3 tools/pixel/characters_v3/build_all.py      (from app_src/)

Outputs
  public/art/pixel/characters_v3/<name>_sheet.png + characters_v3.json   (game sheets, native)
  docs/pixel-forest/assets/characters_v3/                                  (previews, comparisons)
  $EVIDENCE (default /workspace/vocab_pixel_proto_evidence/characters_v3)  (copies)
"""
from __future__ import annotations

import json
import os
import shutil
import sys
import time
from multiprocessing import Pool

import numpy as np
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from anim import DIRS, FRAMES, FRAME_H, FRAME_W, ORIGIN, RES, YAW, render_frame  # noqa: E402
from models import BUILDERS  # noqa: E402
import faces  # noqa: E402

ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
GAME = os.path.join(ROOT, 'public', 'art', 'pixel', 'characters_v3')
DOCS = os.path.join(ROOT, 'docs', 'pixel-forest', 'assets', 'characters_v3')
V2 = os.path.join(ROOT, 'public', 'art', 'pixel', 'characters_v2')
EVID = os.environ.get('EVIDENCE', '/workspace/vocab_pixel_proto_evidence/characters_v3')

CREAM = (246, 239, 223, 255)
INK = (74, 44, 36, 255)
ANIMS = ['idle', 'walk', 'celebrate']
NAMES = ['fawn', 'fox', 'squirrel', 'bunny', 'bluetit']
ZH = {'fawn': '小鹿', 'fox': '小狐狸', 'squirrel': '小松鼠', 'bunny': '小兔', 'bluetit': '藍山雀'}
DIR_ZH = {'S': '正面 S', 'SE': '右前 SE', 'E': '右 E', 'NE': '右後 NE', 'N': '背面 N',
          'NW': '左後 NW', 'W': '左 W', 'SW': '左前 SW'}
FPS_MS = {'idle': 170, 'walk': 95, 'celebrate': 110}
MAX_COLOURS = 40


def font(size):
    for p in ('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc',
              '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',
              '/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc'):
        if os.path.exists(p):
            return ImageFont.truetype(p, size, index=2 if 'Sans' in p else 1)
    return ImageFont.load_default()


def on_cream(rgba):
    im = Image.fromarray(rgba, 'RGBA') if isinstance(rgba, np.ndarray) else rgba
    bg = Image.new('RGBA', im.size, CREAM)
    bg.alpha_composite(im)
    return bg


def up(im, k):
    return im if k == 1 else im.resize((im.width * k, im.height * k), Image.NEAREST)


def save_gif(frames, path, ms):
    pal = [f.convert('RGB').quantize(colors=255, method=Image.Quantize.MEDIANCUT,
                                     dither=Image.Dither.NONE) for f in frames]
    pal[0].save(path, save_all=True, append_images=pal[1:], duration=ms, loop=0, disposal=2,
                optimize=False)


# ----------------------------------------------------------------- palette cap (as v2, limit 40)
PROTECT = {tuple(v) for k, v in faces.BASE.items()} | {tuple(c) for pair in faces.IRIS.values() for c in pair}


def cap_palette(frames, limit=MAX_COLOURS):
    counts = {}
    for fr in frames:
        a = fr[..., 3] == 255
        cols, n = np.unique(fr[a][:, :3], axis=0, return_counts=True)
        for c, k in zip(cols, n):
            t = tuple(int(v) for v in c)
            counts[t] = counts.get(t, 0) + int(k)
    mapping, log = {}, []
    w = np.array([0.30, 0.59, 0.11]) ** 0.5
    while len(counts) > limit:
        keys = list(counts)
        arr = np.array(keys, float) * w
        d = ((arr[:, None] - arr[None]) ** 2).sum(-1)
        np.fill_diagonal(d, np.inf)
        best = None
        for i, j in zip(*np.unravel_index(np.argsort(d, axis=None), d.shape)):
            ki, kj = keys[i], keys[j]
            lo, hi = (ki, kj) if counts[ki] < counts[kj] else (kj, ki)
            if lo in PROTECT:
                lo, hi = hi, lo
            if lo in PROTECT:
                continue
            best = (lo, hi)
            break
        lo, hi = best
        counts[hi] += counts.pop(lo)
        for kk, v in list(mapping.items()):
            if v == lo:
                mapping[kk] = hi
        mapping[lo] = hi
        log.append((lo, hi))
    if mapping:
        src = np.array(list(mapping.keys()), np.int32)
        dst = np.array(list(mapping.values()), np.uint8)
        for fr in frames:
            a = fr[..., 3] == 255
            key = (fr[..., 0].astype(np.int32) << 16) | (fr[..., 1].astype(np.int32) << 8) | fr[..., 2]
            skey = (src[:, 0] << 16) | (src[:, 1] << 8) | src[:, 2]
            idx = np.searchsorted(np.sort(skey), key)
            order = np.argsort(skey)
            sk = skey[order]
            idx = np.clip(idx, 0, len(sk) - 1)
            hit = a & (sk[idx] == key)
            fr[hit, :3] = dst[order][idx[hit]]
    return log


def palette_count(frames):
    cols = set()
    for fr in frames:
        a = fr[..., 3] == 255
        for c in np.unique(fr[a][:, :3], axis=0):
            cols.add(tuple(int(v) for v in c))
    return len(cols)


def _render_char(name):
    m = BUILDERS[name]()
    out = {a: {d: [render_frame(m, a, f, d) for f in range(FRAMES[a])] for d in DIRS} for a in ANIMS}
    allf = [fr for a in ANIMS for d in DIRS for fr in out[a][d]]
    log = cap_palette(allf)
    return name, out, log


def render_all():
    with Pool(min(5, os.cpu_count() or 1)) as pool:
        res = pool.map(_render_char, NAMES)
    data = {}
    for name, out, log in res:
        data[name] = out
        if log:
            print(f'{name}: merged {len(log)} near-duplicate colours to stay <= {MAX_COLOURS}')
    return data


# ----------------------------------------------------------------- measurements
def stand_height(fr):
    a = fr[..., 3] == 255            # opaque only: ignores the translucent ground shadow
    ys = np.where(a.any(1))[0]
    return int(ys.max() - ys.min() + 1)


# ----------------------------------------------------------------- sheets + manifest
def save_indexed(arr, path):
    """Lossless indexed PNG (palette + per-entry alpha): <= 40 opaque colours + shadow +
    transparent, so the sheets are ~2.4x smaller than RGBA (matters for the PWA precache)."""
    flat = arr.reshape(-1, 4)
    flat = np.where(flat[:, 3:4] == 0, 0, flat)
    cols, inv = np.unique(flat, axis=0, return_inverse=True)
    assert len(cols) <= 256, len(cols)
    im = Image.fromarray(inv.reshape(arr.shape[:2]).astype(np.uint8), 'P')
    im.putpalette(cols[:, :3].astype(np.uint8).flatten().tolist())
    im.save(path, optimize=True, transparency=bytes(cols[:, 3].astype(np.uint8).tolist()))


def write_sheets(data):
    os.makedirs(GAME, exist_ok=True)
    cols = max(FRAMES.values())
    manifest = {
        'version': 3, 'frameWidth': FRAME_W, 'frameHeight': FRAME_H,
        'anchor': {'x': ORIGIN[0], 'y': ORIGIN[1], 'note': 'ground contact point inside each frame'},
        'scale': {'1080p': 1, '2160p': 2},
        'scaleNote': 'v3 is drawn at 2x the pixel density of v2 and shown at 1x on 1080p, so on screen '
                     'it is the same size as v2 at 2x.',
        'directions': DIRS, 'yawDeg': YAW,
        'directionNote': 'S faces the viewer, E faces screen-right, N faces away. Bodies are rendered '
                         'from the 3D model in every direction (no mirroring). Faces are hand-authored '
                         'for S / SE / E; SW / W use the SE / E face art mirrored; N / NE / NW show '
                         'the back of the head.',
        'raceDirection': 'SE',
        'layout': 'row = animIndex * 8 + dirIndex, col = frame; unused cells are empty',
        'animations': {a: {'frames': FRAMES[a], 'msPerFrame': FPS_MS[a], 'loop': True,
                           'rowStart': i * len(DIRS)} for i, a in enumerate(ANIMS)},
        'characters': {},
    }
    for name in NAMES:
        rows = len(ANIMS) * len(DIRS)
        sheet = np.zeros((rows * FRAME_H, cols * FRAME_W, 4), np.uint8)
        allf = []
        for ai, a in enumerate(ANIMS):
            for di, d in enumerate(DIRS):
                for f, fr in enumerate(data[name][a][d]):
                    r = ai * len(DIRS) + di
                    sheet[r * FRAME_H:(r + 1) * FRAME_H, f * FRAME_W:(f + 1) * FRAME_W] = fr
                    allf.append(fr)
        fn = f'{name}_sheet.png'
        save_indexed(sheet, os.path.join(GAME, fn))
        m = BUILDERS[name]()
        manifest['characters'][name] = {
            'label': ZH[name], 'file': fn, 'cols': cols, 'rows': rows,
            'opaqueColours': palette_count(allf),
            'standingHeightPx': {'S': stand_height(data[name]['idle']['S'][0]),
                                 'SE': stand_height(data[name]['idle']['SE'][0])},
            'teamAccentMaterial': m.accent,
        }
    with open(os.path.join(GAME, 'characters_v3.json'), 'w', encoding='utf-8') as fh:
        json.dump(manifest, fh, ensure_ascii=False, indent=2)
    return manifest


# ----------------------------------------------------------------- previews
def write_previews(data):
    os.makedirs(DOCS, exist_ok=True)
    for name in NAMES:
        # gif: SE big (2x) on the left, S / E / W / N at 1x in a 2x2 block on the right
        for a in ANIMS:
            frames = []
            for f in range(FRAMES[a]):
                canvas = Image.new('RGBA', (FRAME_W * 4, FRAME_H * 2), CREAM)
                canvas.alpha_composite(up(Image.fromarray(data[name][a]['SE'][f]), 2), (0, 0))
                for i, d in enumerate(('S', 'E', 'W', 'N')):
                    canvas.alpha_composite(Image.fromarray(data[name][a][d][f]),
                                           (FRAME_W * 2 + (i % 2) * FRAME_W, (i // 2) * FRAME_H))
                frames.append(canvas)
            save_gif(frames, os.path.join(DOCS, f'{name}_{a}.gif'), FPS_MS[a])
        # SE-only gifs at 2x for all three anims side by side
        frames = []
        n = max(FRAMES.values())
        for f in range(n):
            row = np.concatenate([data[name][a]['SE'][f % FRAMES[a]] for a in ANIMS], 1)
            frames.append(up(on_cream(row), 2))
        save_gif(frames, os.path.join(DOCS, f'{name}_SE_all.gif'), 110)
        # 8-direction walk at 1x
        frames = []
        for f in range(FRAMES['walk']):
            row = np.concatenate([data[name]['walk'][d][f] for d in DIRS], 1)
            frames.append(on_cream(row))
        save_gif(frames, os.path.join(DOCS, f'{name}_8dir_walk.gif'), FPS_MS['walk'])
        # direction sheet: 8 columns, rows idle f0 / idle f4 (blink) / walk f2 / celebrate f3, 2x
        k = 2
        cw, ch = FRAME_W * k, FRAME_H * k
        lab = 44
        rowsdef = (('idle', 0), ('idle', 4), ('walk', 2), ('celebrate', 3))
        sheet = Image.new('RGBA', (cw * len(DIRS) + 170, lab + ch * len(rowsdef)), CREAM)
        dr = ImageDraw.Draw(sheet)
        for di, d in enumerate(DIRS):
            t = DIR_ZH[d]
            tw = dr.textlength(t, font=font(28))
            dr.text((170 + di * cw + (cw - tw) / 2, 6), t, font=font(28), fill=INK)
        for ri, (a, f) in enumerate(rowsdef):
            dr.text((10, lab + ri * ch + ch // 2 - 34), f'{a}\n#{f}', font=font(28), fill=INK)
            for di, d in enumerate(DIRS):
                sheet.alpha_composite(up(Image.fromarray(data[name][a][d][f]), k), (170 + di * cw, lab + ri * ch))
        dr.text((10, 4), ZH[name], font=font(30), fill=INK)
        sheet.save(os.path.join(DOCS, f'{name}_directions.png'))


def bbox_union(frames, margin=4):
    ys0, ys1, xs0, xs1 = [], [], [], []
    for fr in frames:
        a = fr[..., 3] > 0
        ys, xs = np.where(a)
        ys0.append(ys.min()); ys1.append(ys.max()); xs0.append(xs.min()); xs1.append(xs.max())
    return (max(0, min(xs0) - margin), max(0, min(ys0) - margin),
            max(xs1) + margin + 1, max(ys1) + margin + 1)


def write_contact(data):
    """All five: in-game size (1x on 1080p) + 4x zoom, SE (race view) row and S row."""
    pad = 30
    boxes = {n: bbox_union([data[n]['idle'][d][0] for d in ('SE', 'S')]) for n in NAMES}
    colw = {n: (b[2] - b[0]) * 5 + pad * 2 for n, b in boxes.items()}
    W = pad + sum(colw.values())
    title_h = 80
    row_h = max((b[3] - b[1]) for b in boxes.values()) * 4 + 70
    H = title_h + row_h * 2 + pad
    sheet = Image.new('RGBA', (W, H), CREAM)
    dr = ImageDraw.Draw(sheet)
    dr.text((pad, 16), '森林好朋友 v3 (水彩繪本風) — 左：遊戲實際大小 (原生×1, 1080p)　右：×4 放大　'
            '上排 3/4 視角 SE (賽道用)，下排正面 S', font=font(36), fill=INK)
    for row, d in enumerate(('SE', 'S')):
        y0 = title_h + row * row_h
        x0 = pad
        for n in NAMES:
            b = boxes[n]
            fr = Image.fromarray(data[n]['idle'][d][0]).crop(b)
            hh = fr.height
            sheet.alpha_composite(fr, (x0, y0 + hh * 3))
            sheet.alpha_composite(up(fr, 4), (x0 + fr.width + pad // 2, y0))
            dr.text((x0, y0 + hh * 4 + 8), f'{ZH[n]}  {n}', font=font(40), fill=INK)
            dr.text((x0, y0 + hh * 3 - 30), '×1', font=font(22), fill=INK)
            dr.text((x0 + fr.width + pad // 2 + 4, y0 + 2), '×4', font=font(22), fill=INK)
            x0 += colw[n]
    sheet.save(os.path.join(DOCS, 'contact_sheet.png'))
    small = sheet.resize((sheet.width // 3, sheet.height // 3), Image.BOX)
    small.save(os.path.join(DOCS, 'contact_sheet_third.png'))


# ----------------------------------------------------------------- v2 vs v3
def v2_frame(name, anim='idle', d='SE', f=0):
    meta = json.load(open(os.path.join(V2, 'characters_v2.json')))
    fw, fh = meta['frameWidth'], meta['frameHeight']
    row = meta['animations'][anim]['rowStart'] + meta['directions'].index(d)
    im = Image.open(os.path.join(V2, f'{name}_sheet.png')).convert('RGBA')
    return np.array(im.crop((f * fw, row * fh, (f + 1) * fw, (row + 1) * fh)))


def write_comparison(data):
    """Rows: v2 / v3. Columns: five characters. Each cell: in-game size (v2 2x, v3 1x: same
    physical size on a 1080p board) and zoom (v2 4x, v3 2x: same physical size)."""
    pad = 24
    v2 = {n: v2_frame(n) for n in NAMES}
    v3 = {n: data[n]['idle']['SE'][0] for n in NAMES}
    v2g = {n: up(Image.fromarray(v2[n]).crop(bbox_union([v2[n]], 2)), 2) for n in NAMES}
    v3g = {n: Image.fromarray(v3[n]).crop(bbox_union([v3[n]], 4)) for n in NAMES}
    cellw = {n: max(v2g[n].width, v3g[n].width) * 3 + pad * 2 for n in NAMES}
    cellh = max(max(v2g[n].height, v3g[n].height) for n in NAMES) * 2 + 60
    label_w = 230
    W = label_w + sum(cellw.values()) + pad
    H = 90 + cellh * 2 + pad
    sheet = Image.new('RGBA', (W, H), CREAM)
    dr = ImageDraw.Draw(sheet)
    dr.text((pad, 18), 'v2 (玩具 3D 像素) vs v3 (水彩繪本風)　SE 3/4 視角　每格：左 = 1080p 遊戲實際大小，右 = 放大 ×2 (同比例)',
            font=font(36), fill=INK)
    for ri, (tag, src, kz) in enumerate((('v2\n玩具3D', v2g, 2), ('v3\n水彩繪本', v3g, 2))):
        y0 = 90 + ri * cellh
        dr.text((pad, y0 + cellh // 2 - 60), tag, font=font(44), fill=INK)
        x0 = label_w
        for n in NAMES:
            im = src[n]
            sheet.alpha_composite(im, (x0, y0 + cellh - 60 - im.height))
            big = up(im, kz)
            sheet.alpha_composite(big, (x0 + im.width + pad // 2, y0 + cellh - 60 - big.height))
            dr.text((x0, y0 + cellh - 54), f'{ZH[n]}', font=font(36), fill=INK)
            x0 += cellw[n]
        dr.line((pad, y0 + cellh - 6, W - pad, y0 + cellh - 6), fill=INK, width=2)
    sheet.save(os.path.join(DOCS, 'comparison_v2_vs_v3.png'))
    small = sheet.resize((sheet.width // 3, sheet.height // 3), Image.BOX)
    small.save(os.path.join(DOCS, 'comparison_v2_vs_v3_third.png'))
    # greyscale 1/3 strip (fawn vs squirrel check)
    g = small.convert('L').convert('RGBA')
    g.save(os.path.join(DOCS, 'comparison_v2_vs_v3_third_grey.png'))


def copy_evidence():
    os.makedirs(EVID, exist_ok=True)
    for f in os.listdir(DOCS):
        src = os.path.join(DOCS, f)
        if os.path.isfile(src):
            shutil.copy2(src, os.path.join(EVID, f))


def main():
    t = time.time()
    data = render_all()
    print(f'rendered {sum(FRAMES[a] for a in ANIMS) * len(DIRS) * len(NAMES)} frames in {time.time() - t:.1f}s')
    man = write_sheets(data)
    for n, c in man['characters'].items():
        print(f"{n:9s} {c['file']} {c['cols']}x{c['rows']} cells of {FRAME_W}x{FRAME_H} "
              f"colours={c['opaqueColours']} height S/SE={c['standingHeightPx']}")
    write_previews(data)
    write_contact(data)
    write_comparison(data)
    if os.environ.get('NO_EVIDENCE') != '1':
        copy_evidence()
    print(f'done in {time.time() - t:.1f}s')


if __name__ == '__main__':
    main()
