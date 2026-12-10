"""Render every character x animation x direction and write all outputs.

    python3 tools/pixel/characters_v2/build_all.py      (from app_src/)

Outputs
  public/art/pixel/characters_v2/<name>_sheet.png + characters_v2.json   (game sheets, 1x)
  docs/pixel-forest/assets/characters_v2/                                  (previews)
  $EVIDENCE (default /workspace/vocab_pixel_proto_evidence/characters_v2)  (copies)
"""
from __future__ import annotations

import json
import os
import shutil
import sys
import time

import numpy as np
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from anim import DIRS, FRAMES, FRAME_H, FRAME_W, ORIGIN, YAW, render_frame  # noqa: E402
from characters import BUILDERS, FACE  # noqa: E402

ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
GAME = os.path.join(ROOT, 'public', 'art', 'pixel', 'characters_v2')
DOCS = os.path.join(ROOT, 'docs', 'pixel-forest', 'assets', 'characters_v2')
EVID = os.environ.get('EVIDENCE', '/workspace/vocab_pixel_proto_evidence/characters_v2')
OLD_FAWN = os.path.join(ROOT, 'public', 'art', 'pixel', 'fawn_sheet.png')
OLD_FAWN_JSON = os.path.join(ROOT, 'public', 'art', 'pixel', 'fawn_sheet.json')

CREAM = (246, 239, 223, 255)
INK = (74, 44, 36, 255)
ANIMS = ['idle', 'walk', 'celebrate']
NAMES = ['fawn', 'fox', 'squirrel', 'bunny', 'bluetit']
ZH = {'fawn': '小鹿', 'fox': '小狐狸', 'squirrel': '小松鼠', 'bunny': '小兔', 'bluetit': '藍山雀'}
DIR_ZH = {'S': '正面 S', 'SE': '右前 SE', 'E': '右 E', 'NE': '右後 NE', 'N': '背面 N',
          'NW': '左後 NW', 'W': '左 W', 'SW': '左前 SW'}
FPS_MS = {'idle': 170, 'walk': 95, 'celebrate': 110}


def font(size):
    for p in ('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc',
              '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'):
        if os.path.exists(p):
            return ImageFont.truetype(p, size, index=2)  # index 2 = TC in the Noto CJK ttc
    return ImageFont.load_default()


def on_cream(rgba):
    im = Image.fromarray(rgba, 'RGBA') if isinstance(rgba, np.ndarray) else rgba
    bg = Image.new('RGBA', im.size, CREAM)
    bg.alpha_composite(im)
    return bg


def up(im, k):
    return im.resize((im.width * k, im.height * k), Image.NEAREST)


def save_gif(frames, path, ms):
    pal = [f.convert('RGB').quantize(colors=255, method=Image.Quantize.MEDIANCUT,
                                     dither=Image.Dither.NONE) for f in frames]
    pal[0].save(path, save_all=True, append_images=pal[1:], duration=ms, loop=0, disposal=2,
                optimize=False)


MAX_COLOURS = 24
PROTECT = {tuple(INK[:3])} | {tuple(v) for k, v in FACE.items() if k in 'KWBM'}


def cap_palette(frames, limit=MAX_COLOURS):
    """Greedy merge of the two closest opaque colours (rarer -> commoner) until <= limit.
    Outline and the key face colours are never merged away. Returns the merge log."""
    counts = {}
    for fr in frames:
        a = fr[..., 3] == 255
        cols, n = np.unique(fr[a][:, :3], axis=0, return_counts=True)
        for c, k in zip(cols, n):
            counts[tuple(int(v) for v in c)] = counts.get(tuple(int(v) for v in c), 0) + int(k)
    mapping = {}
    log = []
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
        for k, v in list(mapping.items()):
            if v == lo:
                mapping[k] = hi
        mapping[lo] = hi
        log.append((lo, hi))
    if mapping:
        for fr in frames:
            rgb = fr[..., :3]
            a = fr[..., 3] == 255
            for lo, hi in mapping.items():
                m = a & np.all(rgb == lo, axis=-1)
                rgb[m] = hi
    return log


def render_all():
    data = {}
    for name in NAMES:
        m = BUILDERS[name]()
        data[name] = {a: {d: [render_frame(m, a, f, d) for f in range(FRAMES[a])] for d in DIRS}
                      for a in ANIMS}
        allf = [fr for a in ANIMS for d in DIRS for fr in data[name][a][d]]
        log = cap_palette(allf)
        if log:
            print(f'{name}: merged {len(log)} colours to stay <= {MAX_COLOURS}: '
                  + ', '.join('#%02x%02x%02x->#%02x%02x%02x' % (*lo, *hi) for lo, hi in log))
        data[name]['_model'] = m
    return data


def palette_count(frames):
    cols = set()
    for fr in frames:
        a = fr[..., 3] == 255
        for c in np.unique(fr[a][:, :3], axis=0):
            cols.add(tuple(int(v) for v in c))
    return len(cols)


def write_sheets(data):
    os.makedirs(GAME, exist_ok=True)
    cols = max(FRAMES.values())
    manifest = {
        'version': 2, 'frameWidth': FRAME_W, 'frameHeight': FRAME_H,
        'anchor': {'x': ORIGIN[0], 'y': ORIGIN[1], 'note': 'ground contact point inside each frame'},
        'scale': {'1080p': 2, '2160p': 4},
        'directions': DIRS, 'yawDeg': YAW,
        'directionNote': 'S faces the viewer, E faces screen-right, N faces away. Every direction '
                         'is rendered from the 3D model (no mirroring), so asymmetric props '
                         '(beret tilt, scarf knot, satchel) stay on the correct side.',
        'layout': 'row = animIndex * 8 + dirIndex, col = frame; unused cells are empty',
        'animations': {a: {'frames': FRAMES[a], 'msPerFrame': FPS_MS[a], 'loop': a != 'celebrate'
                           or True, 'rowStart': i * len(DIRS)} for i, a in enumerate(ANIMS)},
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
        Image.fromarray(sheet, 'RGBA').save(os.path.join(GAME, fn), optimize=True)
        m = data[name]['_model']
        manifest['characters'][name] = {
            'label': ZH[name], 'file': fn, 'cols': cols, 'rows': rows,
            'opaqueColours': palette_count(allf),
            'teamAccentMaterial': m.accent,
        }
    with open(os.path.join(GAME, 'characters_v2.json'), 'w', encoding='utf-8') as fh:
        json.dump(manifest, fh, ensure_ascii=False, indent=2)
    return manifest


def label_strip(text, w, h=36, size=22):
    im = Image.new('RGBA', (w, h), CREAM)
    dr = ImageDraw.Draw(im)
    f = font(size)
    tw = dr.textlength(text, font=f)
    dr.text(((w - tw) / 2, 2), text, font=f, fill=INK)
    return im


def write_previews(data):
    os.makedirs(DOCS, exist_ok=True)
    for name in NAMES:
        # animation gifs: S, SE, E, N side by side at 3x
        show = ['S', 'SE', 'E', 'N']
        for a in ANIMS:
            frames = []
            for f in range(FRAMES[a]):
                row = np.concatenate([data[name][a][d][f] for d in show], 1)
                frames.append(up(on_cream(row), 3))
            save_gif(frames, os.path.join(DOCS, f'{name}_{a}.gif'), FPS_MS[a])
        # 8-direction walk gif at 2x
        frames = []
        for f in range(FRAMES['walk']):
            row = np.concatenate([data[name]['walk'][d][f] for d in DIRS], 1)
            frames.append(up(on_cream(row), 2))
        save_gif(frames, os.path.join(DOCS, f'{name}_8dir_walk.gif'), FPS_MS['walk'])
        # direction sheet PNG: rows idle f0 / walk f2 / celebrate f3, 8 columns, 3x, labelled
        k = 3
        cw, ch = FRAME_W * k, FRAME_H * k
        lab = 40
        sheet = Image.new('RGBA', (cw * len(DIRS) + 150, lab + ch * 3), CREAM)
        dr = ImageDraw.Draw(sheet)
        for di, d in enumerate(DIRS):
            t = DIR_ZH[d]
            tw = dr.textlength(t, font=font(24))
            dr.text((150 + di * cw + (cw - tw) / 2, 4), t, font=font(24), fill=INK)
        for ri, (a, f) in enumerate((('idle', 0), ('walk', 2), ('celebrate', 3))):
            dr.text((10, lab + ri * ch + ch // 2 - 30), f'{a}\n#{f}', font=font(24), fill=INK)
            for di, d in enumerate(DIRS):
                im = up(Image.fromarray(data[name][a][d][f], 'RGBA'), k)
                sheet.alpha_composite(im, (150 + di * cw, lab + ri * ch))
        dr.text((10, 4), ZH[name], font=font(26), fill=INK)
        sheet.save(os.path.join(DOCS, f'{name}_directions.png'))


def crop_char(fr):
    """Crop a frame to its content box (keeps a 2px margin)."""
    a = fr[..., 3] > 0
    ys, xs = np.where(a)
    return fr[max(0, ys.min() - 2):ys.max() + 3, max(0, xs.min() - 2):xs.max() + 3]


def old_fawn_frame():
    im = Image.open(OLD_FAWN).convert('RGBA')
    meta = json.load(open(OLD_FAWN_JSON))
    fw, fh = meta['frameW'], meta['frameH']
    fr = np.array(im.crop((0, 0, fw, fh)))
    # same scarf recolour the game applies (src/pixel/sprite.js scarfRamp('#C45C74'))
    c = np.array((0xC4, 0x5C, 0x74), float)
    mix = lambda a, b, t: np.round(a + (np.array(b, float) - a) * t)
    ramp = [mix(c, (255, 246, 236), 0.45), mix(c, (255, 240, 230), 0.12), mix(c, (40, 20, 40), 0.22)]
    for key, col in zip([(255, 0, 255), (200, 0, 200), (140, 0, 140)], ramp):
        m = np.all(fr[..., :3] == key, axis=-1)
        fr[m, :3] = col
    return fr


def write_contact(data):
    """All 5 at in-game size (native x2) and at 4x, labelled, plus the OLD fawn row."""
    pad = 24
    dir_ = 'SE'
    frames = {n: data[n]['idle'][dir_][0] for n in NAMES}
    colw = FRAME_W * 4 + FRAME_W * 2 + pad * 3
    W = pad + colw * len(NAMES)
    title_h = 70
    row_h = FRAME_H * 4 + 60
    old_h = FRAME_H * 4 + 110
    H = title_h + row_h * 2 + old_h + pad
    sheet = Image.new('RGBA', (W, H), CREAM)
    dr = ImageDraw.Draw(sheet)
    dr.text((pad, 14), '森林好朋友 v2 — 左：遊戲實際大小 (原生×2, 1080p)　右：×4 放大　上排 3/4 視角 SE，下排正面 S',
            font=font(30), fill=INK)
    for row, d in enumerate(('SE', 'S')):
        y0 = title_h + row * row_h
        for i, n in enumerate(NAMES):
            fr = Image.fromarray(data[n]['idle'][d][0], 'RGBA')
            x0 = pad + i * colw
            sheet.alpha_composite(up(fr, 2), (x0, y0 + FRAME_H * 2))
            sheet.alpha_composite(up(fr, 4), (x0 + FRAME_W * 2 + pad, y0))
            t = f'{ZH[n]}  {n}'
            dr.text((x0, y0 + FRAME_H * 4 + 6), t, font=font(34), fill=INK)
            dr.text((x0 + 4, y0 + FRAME_H * 2 - 30), '×2', font=font(20), fill=INK)
            dr.text((x0 + FRAME_W * 2 + pad + 4, y0 + 2), '×4', font=font(20), fill=INK)
    y0 = title_h + row_h * 2
    dr.line((pad, y0 - 6, W - pad, y0 - 6), fill=INK, width=2)
    old = Image.fromarray(old_fawn_frame(), 'RGBA')
    dr.text((pad, y0 + 4), '舊版小鹿 (VO-PX-001, 側面限定)  OLD fawn: ×2 遊戲大小 / ×4', font=font(28), fill=INK)
    sheet.alpha_composite(up(old, 2), (pad, y0 + 50 + old.height * 2))
    sheet.alpha_composite(up(old, 4), (pad + old.width * 2 + pad, y0 + 50))
    x = pad * 3 + old.width * 6 + 260
    for j, d in enumerate(('E', 'SE')):
        newf = Image.fromarray(data['fawn']['idle'][d][0], 'RGBA')
        xx = x + j * (FRAME_W * 6 + pad * 3)
        dr.text((xx, y0 + 4), f'新版小鹿 NEW fawn ({d}) ×2 / ×4', font=font(28), fill=INK)
        sheet.alpha_composite(up(newf, 2), (xx, y0 + 50 + FRAME_H * 2))
        sheet.alpha_composite(up(newf, 4), (xx + FRAME_W * 2 + pad, y0 + 50))
    p = os.path.join(DOCS, 'contact_sheet.png')
    sheet.save(p)
    # back-of-classroom test: whole contact sheet at 1/3 size (box filter, like distance blur)
    small = sheet.resize((sheet.width // 3, sheet.height // 3), Image.BOX)
    small.save(os.path.join(DOCS, 'contact_sheet_third.png'))
    return p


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
        print(f"{n:9s} {c['file']}  {c['cols']}x{c['rows']} cells of {FRAME_W}x{FRAME_H}  colours={c['opaqueColours']}")
    write_previews(data)
    write_contact(data)
    if os.environ.get('NO_EVIDENCE') != '1':
        copy_evidence()
    print(f'done in {time.time() - t:.1f}s')


if __name__ == '__main__':
    main()
