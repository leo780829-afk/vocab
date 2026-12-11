#!/usr/bin/env python3
"""Measure where the characters' feet and the scene's ground line are in the watercolor art.

Prints, for every public/art/characters/<name>_{idle,run,cheer,sad}.webp, the transparent padding
under the lowest feet pixels (fraction of the sprite height -> CSS --feet-pad), and for
public/art/bg/near.webp the row where the front grass becomes solid (-> CSS --grass-top).
Usage: python3 scripts/measure-sprite-feet.py
"""
import glob
import os

import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), '..', 'public', 'art')

for f in sorted(glob.glob(os.path.join(ROOT, 'characters', '*_*.webp'))):
    a = np.array(Image.open(f).convert('RGBA'))[:, :, 3]
    # lowest row with at least 3 clearly opaque pixels (ignores lone anti-alias specks)
    feet = int(np.where((a > 128).sum(1) >= 3)[0].max())
    h = a.shape[0]
    print(f'{os.path.basename(f):22s} feet row {feet:3d}/{h}  --feet-pad: {(h - 1 - feet) / h:.5f}')

a = np.array(Image.open(os.path.join(ROOT, 'bg', 'near.webp')).convert('RGBA'))[:, :, 3]
h = a.shape[0]
first = np.array([np.argmax(a[:, x] > 200) for x in range(a.shape[1])]) / h
solid = int(np.where((a > 250).all(1))[0].min())
print(f'near.webp grass opaque from (fraction of layer height): p10 {np.percentile(first, 10):.3f}  '
      f'median {np.median(first):.3f}  p90 {np.percentile(first, 90):.3f}  '
      f'opaque in every column from {solid / h:.3f}  -> --grass-top')
