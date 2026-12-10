"""Count the colours actually used in the finished 1920x1080 mock's art (board + props + characters)
and check every art pixel is a shared-palette colour. Writes palette_audit.txt + palette swatch."""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parent))
from stack4 import ROOT  # noqa: E402
from palette4 import all_colours, RAMPS, INK, WHITE  # noqa: E402

A = ROOT / "docs/pixel-forest/assets/characters_v4"
pal = set(all_colours())
art = []
for p in [ROOT / "docs/pixel-forest/mock/v4/board.png", *sorted((ROOT / "docs/pixel-forest/mock/v4/props").glob("*.png")),
          *sorted((ROOT / "public/art/pixel/characters_v4").glob("*_sheet.png"))]:
    a = np.array(Image.open(p).convert("RGBA"))
    art += a[a[..., 3] > 0][:, :3].tolist()
used = {tuple(c) for c in art}
stray = used - pal
lines = [f"shared palette: {len(pal)} colours ({len(RAMPS)} ramps + ink + white)",
         f"colours used by board + props + 5 character sheets: {len(used)}",
         f"art pixels outside the shared palette: {len(stray)} {sorted(stray)[:5]}"]
(A / "palette_audit.txt").write_text("\n".join(lines) + "\n")
print("\n".join(lines))
sw = Image.new("RGB", (len(all_colours()) * 24, 40), (255, 255, 255))
d = ImageDraw.Draw(sw)
for i, c in enumerate(all_colours()):
    d.rectangle([i * 24, 0, i * 24 + 23, 23], fill=c)
    if c in used:
        d.rectangle([i * 24 + 8, 28, i * 24 + 15, 35], fill=(66, 40, 50))
sw.save(A / "palette_v4.png")
