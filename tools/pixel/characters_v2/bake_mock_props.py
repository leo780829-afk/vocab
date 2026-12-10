"""Bake the existing sprite-stack strips (public/art/pixel/*_slices.png, carved in VO-PX-001
with the sprite-stacking skill) into still prop sprites for the mock race, using the skill's
own render_stack_image() (squash 0.75, spacing 1.0, single outer outline).

Characters do NOT use sprite stacking; only these rigid forest props do.
"""
from __future__ import annotations

import os
import sys

import numpy as np
from PIL import Image

SKILL = os.path.expanduser('~/.claude/skills/sprite-stacking/scripts')
sys.path.insert(0, SKILL)
from views_to_slices import render_stack_image  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
SRC = os.path.join(ROOT, 'public', 'art', 'pixel')
OUT = os.path.join(ROOT, 'docs', 'pixel-forest', 'mock', 'props')

# name: (slice count from carve.log, angles to bake)
PROPS = {
    'tree': (50, [0, 40, 110, 200]),
    'pine': (52, [0, 70, 160]),
    'mushroom': (28, [20, 200]),
    'stump': (16, [30]),
    'lantern': (42, [0]),
    'signpost': (31, [340]),
    'flag': (44, [20]),
}


def load_vol(name, count):
    im = np.array(Image.open(os.path.join(SRC, f'{name}_slices.png')).convert('RGBA'))
    h, W = im.shape[:2]
    assert W % count == 0, f'{name}: width {W} not divisible by {count}'
    w = W // count
    return np.stack([im[:, i * w:(i + 1) * w] for i in range(count)], 0)


def main():
    os.makedirs(OUT, exist_ok=True)
    for name, (count, angles) in PROPS.items():
        vol = load_vol(name, count)
        for a in angles:
            img = render_stack_image(vol, a, squash=0.75, spacing=1.0, shadow=True, outline=True)
            bb = img.getbbox()
            img = img.crop(bb)
            fn = os.path.join(OUT, f'{name}_{a}.png')
            img.save(fn)
            print(f'{name} {a:3d}deg -> {os.path.relpath(fn, ROOT)} {img.size}')


if __name__ == '__main__':
    main()
