#!/usr/bin/env bash
# One command regenerates every VO-PX-003 (characters v3) output (run from anywhere).
#   bash tools/pixel/characters_v3/build.sh
# Needs python3 + numpy + Pillow, node + playwright (for the 1920x1080 mock screenshot).
# v2 is not touched: the mock comparison reads v2's committed screenshot.
set -euo pipefail
cd "$(dirname "$0")/../../.."
python3 tools/pixel/characters_v3/build_all.py 2>&1 | grep -v -e RuntimeWarning -e 'take = '   # sheets, JSON, gifs, sheets
node tools/pixel/characters_v3/shoot_mock.mjs            # docs/pixel-forest/mock/race_mock_v3.html -> 1920x1080 png
python3 tools/pixel/characters_v3/compare_mocks.py       # comparison_mock_v2_v3.png (+ _third)
EVID="${EVIDENCE:-/workspace/vocab_pixel_proto_evidence/characters_v3}"
if [ "${NO_EVIDENCE:-0}" != "1" ]; then
  mkdir -p "$EVID"
  cp docs/pixel-forest/assets/characters_v3/*.png docs/pixel-forest/assets/characters_v3/*.gif "$EVID/"
  echo "evidence -> $EVID"
fi
