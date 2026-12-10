"""Evidence for the camera choice: the same rigs at the skill's default squash 0.75 / spacing 1.0
vs the scene camera squash 0.6 / spacing 0.8. Run twice by build (env V4_SQUASH/V4_SPACING)."""
import os
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import stack4, render4  # noqa: E402
from palette4 import R  # noqa: E402

rows = []
for n in ["fawn", "fox", "squirrel", "bunny", "bluetit"]:
    rig = stack4.Rig(stack4.ROOT / "docs/pixel-forest/assets/characters_v4/rigs" / n)
    rows += [render4.render_frame(rig, {}, render4.TURN[d], direction=d)[0] for d in ("SE", "S")]
im = np.concatenate(rows, 1)
bg = Image.new("RGBA", (im.shape[1], im.shape[0]), (*R("green", 3), 255))
bg.alpha_composite(Image.fromarray(im))
bg.save(sys.argv[1])
