# 森林好朋友 v4: one unified Q版 pixel scene, with the characters built using the sprite-stacking skill (VO-PX-004)

This round answers Leo's three points (16:24):

1. **「風格要統一」**: characters, props and background are now **one look**. They share one art grid (640×360 art px shown at
   **integer 3×** = 1920×1080), one **47-colour palette**, one camera, one light (upper-left), one shader and one outline rule
   (a 1 art-px warm plum ink `#422832` around every outer silhouette).
2. **「角色Q版的像素效果」**: chibi pixel characters, about 2 heads tall, with big round heads, short round bodies, stubby
   separated legs and 5×6 px eyes.
3. **Built with the sprite-stacking skill**: yes, this time the characters were built with it. Every character is an articulated multi-part
   sprite stack made with the skill's `articulate.py` (`VoxelVolume` → `export_part` → `rig.json`, faces via
   `export_decal`). Every frame is drawn by the skill's own renderer, `views_to_slices.render_stack_image`. The props are
   carved with the skill's `views_to_slices.py`. The one part that is **not** stacked is the face (see "What was stacked and what was not").

It is a sample for comparison and is **not wired into the game**. `src/` and `tests/` are unchanged, and the v1/v2/v3 files are untouched.

| Race mock, v4 (real 1920×1080 headless-Chromium screenshot of `mock/race_mock_v4.html`) |
| --- |
| ![mock v4](assets/characters_v4/mock_race_1920x1080.png) |

| v3 vs v4 race: full screen at ½ (top) and the same region at 1:1 (bottom) |
| --- |
| ![mock compare](assets/characters_v4/comparison_mock_v3_v4.png) |

![v3 vs v4 characters](assets/characters_v4/comparison_v3_vs_v4.png)

![contact sheet](assets/characters_v4/contact_sheet.png)

## The unified rules (what makes it "one game")

| Rule | Characters | Props | Board |
| --- | --- | --- | --- |
| Grid | 1 art px = 3 screen px | same | same (640×360 canvas, CSS 1920×1080, `image-rendering: pixelated`) |
| Palette | `palette4.py`, 12 hue-shifted ramps + ink + white = **47 colours** | same | same |
| Camera | `squash 0.6`, `spacing 0.8` (skill: tilting camera, `sin`/`cos` of 36.87°) | same | ground features drawn with the same 0.6 squash (track depth, stones, shadows) |
| Light | world-space upper-left; each voxel moves **only along its own ramp** (banded n·L) | same shader (`stack4.shade`) | lit top lip / shaded bottom lip on the track, light-topped hills |
| Outline | 1 art-px ink, traced **once** on the finished 1× buffer (skill rule) + depth inner lines | same | same ink on hills, track, stones, pennants |
| Scaling | nearest-neighbour, integer only. No AA, no sub-pixel | same | same |

`palette_audit.py` checks the finished scene: the board, every prop PNG and all five character sheets use **47 colours, with 0 pixels
outside the shared palette** (`assets/characters_v4/palette_audit.txt`, swatch `palette_v4.png`). The back tree row is not
painted. It is made of the **same carved prop stacks** (tree, pine, bush) rendered by the character renderer at varied angles.

## Exactly how the skill was used, per character part

The skill folder is `~/.claude/skills/sprite-stacking/scripts/`. Every call is logged to `assets/characters_v4/skill_runs.log`, and
`assets/characters_v4/skill_evidence.txt` lists the commands with their printed output and the files they produced.

| Step | Skill code used | What it does for v4 |
| --- | --- | --- |
| Sculpt | `articulate.VoxelVolume` (`occ`/`rgb` grid, `.box`, `.cyl_z`, `foliage_tuft` for props) | Each part is sculpted in its own 55×50×75 voxel volume (model units × 1.25) from ellipsoids, tubes and painted regions (`chars4.py`). |
| Export parts | `articulate.export_part(vol, dir, name, pivot=…)` | One **slice strip per moving part**, plus normals. That is 9 parts per mammal (`leg_l`, `leg_r`, `body`, `tail`, `arm_l`, `arm_r`, `head`, `ear_l`, `ear_r`) and 7 for the blue tit (`wing_l`/`wing_r` replace arms and it has no separate ears). Each part has a hinge pivot: hip, shoulder, neck, ear root or tail root. |
| Faces | `articulate.export_decal(face.png, origin, u=(1,0,0), v=(0,0,-1), part='head')` | The face is a crisp 2D plane owned by the head. Per-direction artwork: S, SE, E, SW, W. |
| Rig | `articulate.write_rig_manifest(dir, parts, bounds, decals)` | `rig.json` with offsets and pivots. I add a `v4` block (parent chain: ears→head→body, arms/tail→body, head centre). |
| Rig viewer | **CLI** `python3 articulate.py rig.json --html <name>_rig_viewer.html` | A self-contained 3D viewer per character, with hinge sliders and explode (`rigs/<name>/<name>_rig_viewer.html`). |
| Thin-part QA | `views_to_slices.thin_runs(part)` | Run on all 43 part strips. **All pass** (no 1-px parts that would blink while turning). |
| Pose + compose | (v4 code, `stack4.Rig.compose`) reads `rig.json` and the part strips **back from disk** | Rotates each sub-stack about its hinge (inverse-mapped, nearest) and merges all parts into **one shared voxel volume**. This is the skill's "one shared depth-buffered pass", so no 2D layering of overlapping parts is needed. |
| Multi-frame strips | (skill rule for living creatures) | Every pose is saved as a full-character slice strip with identical W×L×H and the same centre: `rigs/<name>/frames/<name>_<anim>_f<i>_slices.png`, 22 per character. |
| Render | `views_to_slices.render_stack_image(vol, turn, squash=0.6, spacing=0.8, shadow=False, outline=False)` | The skill's bottom-to-top loop with symmetric `(w-1)/2` centres. It runs **twice per frame**: a colour pass, and an id/z pass whose part id and slice z give the depth inner lines and clip the face decal to the head. |
| Hull QA | **CLI** `views_to_slices.py <name>_rest_views.png … --top-nose down --colours 40 --shade 0 --preview <name>_check.png --html …` | The rest pose is projected to a 4-view sheet and carved back with the visual hull, which gives each character its `check.png`. This is for comparison only. The hull version is visibly boxier (the head becomes a block and the faces disappear), which is why the characters are sculpted and articulated rather than carved from views. |
| Props | **CLI** `views_to_slices.py <prop>_views.png <prop>_slices.png --slices N --top-nose down --colours 0 --shade 0 [--round] --preview --html` | 8 props (tree, pine, mushroom, stump, lantern, signpost, flag, bush) are re-sculpted in the shared palette as albedo only (no baked light), drawn as 4-view sheets (`tools/pixel/make_views.py`), then carved. `--colours 0 --shade 0` keeps the palette exact so the shared shader does all the lighting. |

Per frame: `Rig.compose(pose)` → `stack4.shade` (world-space banded light, per-part normals) → `render_stack_image` ×2 →
depth inner lines → face decal → one ink outline → paste into an 88×112 frame at anchor (44, 103) → celebrate sparkles.

### What was stacked and what was not (honest)

| Part | Stacked? | Notes |
| --- | --- | --- |
| Bodies, heads, legs, arms, wings, ears, tails, crown, antler nubs, beret, scarves, collar, bell, satchel and strap | **Yes** | All voxel sub-stacks from `export_part`, posed at hinges, rendered by `render_stack_image`. Even the fawn's flower crown and the fox's beret are voxels. |
| Eyes, blush, nose, mouth, blue-tit eye stripe, beak | **No. They use a decal plane** (`export_decal`), drawn by hand per direction and expression | **I tried it first and saved images**: `critique/face_voxel_vs_decal.png`. With the eyes painted *into* the head voxels, the eyes lose their highlight pixel, shrink to 2–3 px dots, and the far eye in SE turns into a dark smear. The decal keeps 5×6 eyes with a 3-px highlight, a level SE face, ^ ^ and a blink. The decal follows the head hinge (its anchor is the projected head centre under the current pose) and is clipped to the head's own pixels from the id pass. |
| Celebrate sparkles and hearts | No. They are 2D effect stamps | Effects, not characters. They use palette colours. |
| Board ground (grass, track, stones, pennants, hills, sky) | No. These are 2D pixel art | Flat ground at the same density and palette, with the same outline rule. The back trees and bushes **are** stacks. |

Hand-authored faces: `faces4.py` has layouts for **S, SE, E, SW and W**. W is its own layout, not a mirror (the nose and mouth turn
the other way and the highlight stays upper-left). N, NE and NW show the back of the head. Expressions: open, blink (idle frame 4), happy
^ ^ (celebrate frames 0, 6, 7), and cheer (^ ^ plus an open mouth with tongue, or an open beak, in celebrate frames 1–5).

## Inventory

Frame **88×112 art px**, ground anchor (44, 103). Shown at **3× on 1080p** (6× on 2160p). Sheet layout is the same as v2/v3: 8 columns ×
24 rows, `row = animIndex*8 + dirIndex`, `col = frame`, directions `S, SE, E, NE, N, NW, W, SW`. Timings are also the same:
idle 170 ms, walk 95 ms, celebrate 110 ms. `public/art/pixel/characters_v4/characters_v4.json` is the manifest.

| Character | Parts (sub-stacks) | Voxels | Dirs | idle / walk / celebrate | Height S / SE (art px → screen px at 1080p) | Colours | Sheet (indexed PNG) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 小鹿 fawn | 9 | 17 731 | 8 | 6 / 8 / 8 | 50 / 54 → 150 / 162 | 24 | 50 KB |
| 小狐狸 fox | 9 | 21 324 | 8 | 6 / 8 / 8 | 50 / 57 → 150 / 171 | 22 | 57 KB |
| 小松鼠 squirrel | 9 | 27 880 | 8 | 6 / 8 / 8 | 61 / 64 (tail) → 183 / 192 | 16 | 63 KB |
| 小兔 bunny | 9 | 18 735 | 8 | 6 / 8 / 8 | 60 / 64 (ears) → 180 / 192 | 14 | 53 KB |
| 藍山雀 blue tit | 7 | 20 457 | 8 | 6 / 8 / 8 | 55 / **56** → 165 / 168 | 24 | 50 KB |

That is 880 frames in total. All five sheets come to **273 KB** (v3: 2.4 MB). The whole build takes about 30 s (`build.sh`, 5 characters rendered in parallel).
The blue tit's head reaches the same height as the fawn's and fox's heads. The bunny's ears and the squirrel's tail stick up above that, as in v3.

Animations, all made by rotating sub-stacks at their hinges and re-rendering:
- **idle (6)**: 1-px breathing bob, head sway, arm/wing sway, tail sway, ear twitch (frame 3), blink (frame 4).
- **walk (8)**: legs swing ±34° about the hip, in opposite phase, and the forward foot lifts. Arms counter-swing, the body leans and bobs, the tail wags and the ears bounce.
  A 2-voxel gap separates the legs, so they alternate clearly in SE (see `<name>_walk.gif`).
- **celebrate (8)**: crouch → jump (5/10/12 px) with tucked legs and arms/wings raised to 100–135° → land. It uses ^ ^ and cheer
  faces, gold-rimmed sparkles and pink hearts.

Files in `assets/characters_v4/`:
- `<name>_idle.gif`, `<name>_walk.gif`, `<name>_celebrate.gif`: SE at 6× (left) plus S / E / W / N at 3× (= in-game).
  `<name>_8dir_walk.gif`: all 8 directions at 3×.
- `<name>_directions.png`: 8 directions × (idle, blink, walk, celebrate) at 3×, with Chinese direction labels.
- `contact_sheet.png`: in-game 3× on grass and on cream, plus a 4×-in-game zoom (SE), labelled 小鹿 小狐狸 小松鼠 小兔 藍山雀.
  `contact_sheet_third.png` is the same at ⅓.
- `comparison_v3_vs_v4.png` (in-game and ⅓), `comparison_mock_v3_v4.png` (+ `_third`).
- `rigs/<name>/`: `rig.json`, part `*_slices.png` + `*_normals.png`, face `*_decal.png`, `*_rig_viewer.html`, `*_check.png`,
  `frames/` (22 posed full-character strips).
- `props/`: views, carved strips, `check.png` and viewer for each prop. The mock's board and prop renders are in `mock/v4/`.
- `critique/`: before/after images (below). Also `skill_runs.log`, `skill_evidence.txt`, `palette_audit.txt`, `palette_v4.png`.

## How to regenerate (one command)

```bash
bash tools/pixel/characters_v4/build.sh     # from app_src/, ~30 s
```

The build runs these steps in order:
1. `build_all.py`: rigs, rig viewers, thin-part QA, hull checks, 880 frames, sheets, JSON, GIFs, direction sheets.
2. Props: sculpt, views, `views_to_slices.py`.
3. `board4.py`: board and prop renders.
4. `shoot_mock.mjs`: screenshot.
5. `compare4.py`: contact and comparison sheets.
6. `palette_audit.py`, `face_experiment.py` and `evidence4.py`.

It also copies everything to `$EVIDENCE` (default `/workspace/vocab_pixel_proto_evidence/characters_v4`). `NO_EVIDENCE=1` skips the copy.
The camera comparison image is made separately: `V4_SQUASH=0.75 V4_SPACING=1.0 python3 tools/pixel/characters_v4/pitch_experiment.py a.png`
and `python3 tools/pixel/characters_v4/pitch_experiment.py b.png`.

| File | What |
| --- | --- |
| `tools/pixel/characters_v4/palette4.py` | The one shared palette (ramps, ink, white) |
| `tools/pixel/characters_v4/stack4.py` | Skill imports, rig loading and posing, world-space ramp shader, `render_stack_image` passes, inner lines, outline, log |
| `tools/pixel/characters_v4/chars4.py` | The five chibi rigs (sculpt + `export_part` / `export_decal` / `write_rig_manifest`) |
| `tools/pixel/characters_v4/anim4.py` | Hinge poses for idle / walk / celebrate |
| `tools/pixel/characters_v4/faces4.py`, `fx4.py` | Hand-made face decals per direction and expression; sparkles and hearts |
| `tools/pixel/characters_v4/render4.py` | One frame (directions, anchors) |
| `tools/pixel/characters_v4/props4.py`, `board4.py` | Props in the shared palette (carved by the skill) and the 640×360 board |
| `tools/pixel/characters_v4/build_all.py`, `compare4.py`, `palette_audit.py`, `face_experiment.py`, `pitch_experiment.py`, `evidence4.py`, `shoot_mock.mjs`, `build.sh` | Outputs, QA and evidence |
| `docs/pixel-forest/mock/race_mock_v4.html` + `mock/v4/` | The mock: the same layout, labels, scores and title bar as v2/v3. Board, props and characters are y-sorted on one 640×360 canvas |

## Self-critique log (3 rounds plus dev)

Every round was viewed at in-game size (3×), at 1/3, at 4×–8× zoom, and in the race mock.

| Round | What I saw | What I changed | Images |
| --- | --- | --- | --- |
| dev | The first rigs at the skill's default camera (squash 0.75) looked like tall boxes from above. Head tops dominated and faces were tiny. Tiny flowers all round the fawn's head read as noise. | Switched the **whole scene** to the skill's tilting-camera form (squash 0.6 / spacing 0.8). Rebalanced proportions (bigger head, shorter body and legs). Fixed the arm hinge angles because raised arms were hidden inside the head. | `critique/camera_pitch_075_vs_060.png` (redone with the final models; the gap is smaller there, see weaknesses) |
| dev | At the first board grid (960×540 at 2×) the characters were ~110 px tall, about half of v2/v3. | Moved the **entire scene** to 640×360 at 3×. It is still one grid, now chunkier and more "pixel". | — |
| 1 | The blue tit's eye stripe sat *above* the eye and read as an angry brow. Its beak was invisible. The fawn's crown was a pale smear. | The stripe now runs through the eye. The beak is a 3×2 grey wedge with ink. The crown is 3 big flowers plus leaves on the front-top. | `critique/round1_before_contact.png`, `round1_before_mock.png` |
| 2 | At in-game size v4 was ~70 % of v3's height, so it was weaker at ⅓. White eye rims on the blue tit read as glasses. | All rigs are sculpted on a 1.25× finer voxel grid. Eyes went from 4×5 to 5×6 with a bigger highlight, mouths to a 5-px ω, noses got bigger. The rims were removed. | `critique/round2_after_contact.png`, `round2_after_mock.png` |
| 3 | The blue tit was 52 px vs 54–64 px for the others, and its cap came down over the eyes like a helmet. The squirrel's near ear drew a mark on its forehead in SE. The skill carver warned about a 1-px part in the squirrel. | Blue tit: body and head raised on longer legs, a bigger crest, and the cap boundary raised so the eyes sit in a white face (**56 px**). Squirrel: ears moved onto the head top. The warning came from a visual-hull ghost in the QA carve, not from the rig, so I added `thin_runs` on every part strip (43/43 pass) and widened the ear tufts anyway. | `critique/round3_after_contact.png`, `round3_after_mock.png`, `critique/face_voxel_vs_decal.png` |

Checks after round 3:
- **Faces**: S and SE are clean, level and big. E and W profiles read but are the weakest (below).
- **Legs**: distinct in every view, with a gap and an alternating walk.
- **Fawn vs squirrel**: they differ in hue and value (light honey vs dark cocoa) and in silhouette (antlers and crown vs a huge cream-tipped tail).
- **Bunny on light backgrounds**: readable thanks to the ink outline and the tan shadow tones (`contact_sheet.png`, cream row).
- **Blue tit height**: matches the fawn and fox.
- **Unified look**: the palette audit finds 0 stray colours, and everything shares one grid, camera, light and outline.

## Honest comparison and weaknesses vs v3

**Where v4 is better**
- **One game, not two.** Characters, props and board share grid, palette, light, camera and outline (see the ½ mock comparison).
  v3 mixed 1× characters with a 2× board ("mixels") and used two renderers.
- **Clearly Q版 pixel art.** Chunky 3× pixels, ~2-head proportions, big eyes. It is crisp and readable at ⅓.
- **Built with the skill, for real**: articulated sub-stacks, `rig.json`, multi-frame strips, the skill renderer, and skill QA (thin_runs,
  check.png). Any new pose or direction is cheap: 8 directions came for free.
- **Tiny and fast**: 273 KB of sheets (v3: 2.4 MB). The full rebuild takes about 30 s.

**Where v4 is weaker, or a trade-off**
- **Less storybook painterly.** There is no fur texture, dithered blush or soft watercolour edges. It is flat 3–4 tone pixel shading. v3 is
  closer to Leo's watercolour refs. v4 trades that for unity and chibi readability.
- **Silhouettes are made of blobs.** Shapes are ellipsoids and tubes, so they are round and toy-like. The fox muzzle is not pointed, the
  squirrel tail is a thick column rather than a curl, and the legs are stumps (that part is intended for chibi).
- **Profiles (E / W) are the weakest views.** The near ear sits over the side of the head and draws an inner line there (fox, squirrel),
  and the profile face is only an eye, a nose dot and a blush. N/NE/NW are plain backs of heads.
- **The face is a decal, not voxels** (documented above). It is crisp, but it is a hand-placed 2D layer: if the head tilted
  far, the face would not foreshorten. The poses keep head tilts small (≤ 6°).
- **The camera is not the skill's default 0.75.** I used its tilting-camera rule (0.6 / 0.8) for the whole scene. With the final
  models the difference is smaller than in my first test: 0.75 looks taller, with more head top. Either works. 0.6 reads rounder and more chibi.
- **Characters are a little smaller than v3 on screen** (150–192 px vs v3's ~200–227 px). The figures are rounder, so they cover less area.
  At ⅓ v4 is crisp but small. The next step would be 1.15× more voxels or a 4× grid (but 480×270 is cramped for 5 lanes).
- **The board ground is 2D**: grass, track and pennants are hand-drawn pixels following the same rules. Only the trees, bushes and props are stacks.
- **Walk cycles are generic**: all four mammals share one walk rig. Bunny hops and squirrel scampers would be nice per-species extras.

## Recommendation

**Go with v4's unified approach for the game.** Leo's first complaint, that the characters and props "looked like different games",
is fixed structurally here, not by tuning: one grid, one palette, one renderer. The characters are now really built with the skill, so any
new friend, prop, pose or direction comes out of the same pipeline in seconds. The ⅓-size read is good, the faces are clear, and the blue tit is level with the others.

Before shipping, I would do two things, and both are small:
1. **Borrow v3's warmth inside v4's rules**: add a 1-step dithered blush and a soft highlight ramp step per material (still within
   ~48 colours). Shape the fox muzzle and the squirrel tail curl with a couple more sculpt primitives.
2. **Make the characters about 1.15× bigger** in voxels for the whiteboard, and draw distinct E/W profile faces with the ear behind the eye.

If Leo prefers the painterly v3 look, the honest alternative is "v3 characters on a 2×-density v3 board". But that still leaves two
renderers and 2.4 MB of sheets. I would keep v4's pipeline and push its look warmer.
