#!/usr/bin/env bash
# One command regenerates every VO-PX-004 (characters v4) output:
#   bash tools/pixel/characters_v4/build.sh
# Needs python3 + numpy + Pillow, node + playwright (1920x1080 mock screenshot), and the
# sprite-stacking skill at ~/.claude/skills/sprite-stacking. Every skill call (CLI commands with
# their printed output, and the python-level articulate/render calls) is logged to
# docs/pixel-forest/assets/characters_v4/skill_runs.log.   v1/v2/v3 files are never touched.
set -euo pipefail
cd "$(dirname "$0")/../../.."
T=tools/pixel/characters_v4
A=docs/pixel-forest/assets/characters_v4
python3 $T/build_all.py > /dev/null                         # 5 rigs, rig viewers, hull checks, 880 frames, sheets, JSON, GIFs
APPEND_LOG=1 python3 - <<'PY'                                # props: sculpt -> views -> views_to_slices.py; board
import sys; sys.path.insert(0, 'tools/pixel/characters_v4')
from pathlib import Path
import build_all, props4, board4
S = Path('docs/pixel-forest/assets/characters_v4/props')
props4.carve_all(S, build_all.run)
used, stray = board4.build(Path('docs/pixel-forest/mock/v4'), S)
print(f'board: {used} palette colours, {stray} stray')
assert stray == 0
PY
node $T/shoot_mock.mjs                                       # race_mock_v4.html -> 1920x1080 png
python3 $T/compare4.py                                       # contact + comparison sheets
python3 $T/palette_audit.py                                  # whole-scene colour count
python3 $T/face_experiment.py                                # voxel-painted face vs decal face (evidence)
python3 $T/evidence4.py                                      # skill_evidence.txt
EVID="${EVIDENCE:-/workspace/vocab_pixel_proto_evidence/characters_v4}"
if [ "${NO_EVIDENCE:-0}" != "1" ]; then
  mkdir -p "$EVID"
  cp $A/*.png $A/*.gif $A/skill_runs.log $A/palette_audit.txt "$EVID/"
  mkdir -p "$EVID/critique" && cp $A/critique/*.png "$EVID/critique/"
  [ -f $A/skill_evidence.txt ] && cp $A/skill_evidence.txt "$EVID/"
  echo "evidence -> $EVID"
fi
