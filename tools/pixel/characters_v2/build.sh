#!/usr/bin/env bash
# One command regenerates every VO-PX-002 character output (run from anywhere).
#   bash tools/pixel/characters_v2/build.sh
set -euo pipefail
cd "$(dirname "$0")/../../.."
python3 tools/pixel/characters_v2/build_all.py          # sheets + manifest + gifs + direction sheets + contact sheets
python3 tools/pixel/characters_v2/bake_mock_props.py    # sprite-stacked props for the mock (skill's render_stack_image)
node tools/pixel/characters_v2/shoot_mock.mjs           # 1920x1080 headless-Chromium screenshot of the mock race
EVID="${EVIDENCE:-/workspace/vocab_pixel_proto_evidence/characters_v2}"
mkdir -p "$EVID"
cp docs/pixel-forest/assets/characters_v2/mock_race_1920x1080.png "$EVID/"
echo "evidence -> $EVID"
