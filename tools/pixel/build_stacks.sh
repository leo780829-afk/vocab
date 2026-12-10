#!/usr/bin/env bash
# Sprite-stacking pipeline (skill: ~/.claude/skills/sprite-stacking).
#   1. draw 4-view sheets (TOP, SIDE, FRONT, BACK) -> docs/pixel-forest/assets/stack/<name>_views.png
#   2. carve each sheet with the skill's views_to_slices.py -> slice strip + check.png + viewer.html
#   3. render 16 directions from the carved strips (render_dirs.py, uses the skill's renderer)
#   4. copy the strips the game uses into public/art/pixel/
set -euo pipefail
cd "$(dirname "$0")/../.."
SKILL="$HOME/.claude/skills/sprite-stacking/scripts"
OUT=docs/pixel-forest/assets/stack
mkdir -p "$OUT" public/art/pixel
python3 tools/pixel/make_views.py "$OUT" | tee "$OUT/make_views.log"

carve() { # name slices extra-flags...
  local name=$1 n=$2; shift 2
  echo "+ python3 $SKILL/views_to_slices.py $OUT/${name}_views.png $OUT/${name}_slices.png --slices $n $* --preview $OUT/${name}_check.png --html $OUT/${name}_viewer.html --normals $OUT/${name}_normals.png"
  python3 "$SKILL/views_to_slices.py" "$OUT/${name}_views.png" "$OUT/${name}_slices.png" \
    --slices "$n" "$@" --preview "$OUT/${name}_check.png" --html "$OUT/${name}_viewer.html" \
    --normals "$OUT/${name}_normals.png"
}
{
carve fawn     47 --top-nose down --colours 32 --shade 0.15
carve tree     50 --top-nose down --colours 24 --shade 0.15 --round
carve pine     52 --top-nose down --colours 24 --shade 0.15 --round
carve mushroom 28 --top-nose down --colours 20 --shade 0.15 --round
carve stump    16 --top-nose down --colours 20 --shade 0.15 --round
carve lantern  42 --top-nose down --colours 20 --shade 0.12 --emissive "$OUT/lantern_emissive.png"
carve signpost 31 --top-nose down --colours 20 --shade 0.15
carve flag     44 --top-nose down --colours 20 --shade 0.15
} 2>&1 | tee "$OUT/carve.log"

python3 tools/pixel/render_dirs.py "$OUT" docs/pixel-forest/assets/dirs fawn tree pine mushroom stump lantern signpost flag | tee "$OUT/render_dirs.log"
for n in tree pine mushroom stump lantern signpost flag fawn; do cp "$OUT/${n}_slices.png" public/art/pixel/; done
