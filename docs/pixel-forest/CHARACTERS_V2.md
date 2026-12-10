# 森林好朋友 v2 — 2.5D character sample set (VO-PX-002)

This is a **sample for Leo to approve**. It is not wired into the game, and nothing in `src/` changed.

Five forest friends (小鹿 fawn, 小狐狸 fox, 小松鼠 squirrel, 小兔 bunny, 藍山雀 blue tit) are
drawn in a 3/4 camera at 30° pitch. Each has **8 directions × idle / walk / celebrate**.

![contact sheet](assets/characters_v2/contact_sheet.png)

| Mock race (real 1920×1080 headless-Chromium screenshot) |
| --- |
| ![mock](assets/characters_v2/mock_race_1920x1080.png) |

## Method: my own primitive-model renderer, not sprite stacking

**Characters do not use sprite stacking.** Each character is a small 3D model built from
ellipsoids and capsules (chains of spheres), with posable bones: legs, arms, ears, tail, wings and head.
A small orthographic **z-buffer raycaster** (`render3d.py`, NumPy, about 0.015 s per frame) renders every
pose from 8 yaw angles. It casts one ray per pixel centre, so there is no anti-aliasing. Then:

1. **Toon shading.** Light comes from the upper left in screen space, so it stays the same in every
   direction. The shading uses 4 bands mapped onto each material's ramp: 4, 3 or 2 hue-shifted tones.
   Lights drift toward warm yellow and shadows toward red-violet. There is no dithering.
2. **Outline once.** A 1 px warm dark-brown outline (`#4A2C24`, never black) goes around the whole
   silhouette. Inner lines are drawn only where depth jumps by more than 3.5 px, which is why the legs,
   arms and tail separate cleanly.
3. **Faces are hand-authored pixel stamps, not raycast.** Eyes (6×8 with a 2×2 highlight, an iris
   half and a lower glint), lashes, blush, nose and mouth are placed at **projected 3D anchors** on the
   head. Each stamp is shown only when its anchor faces the camera and passes the z-buffer test. Its
   width (full, 3/4 or narrow) follows how far it faces the camera. This is why the faces stay crisp
   and never turn to mush when the character turns. That mush was the failure of the sprite-stack fawn.
4. **Expressions** swap stamps: open, blink (∪), and happy closed (∩, 3 px tall so it reads at
   1×). There is also an open "cheer" mouth with a tongue. Sparkles and hearts are stamps too.
5. **Palette cap.** A final per-character pass merges the closest pair of colours, the rarer into
   the more common, until there are 24 or fewer. The outline and the key face colours are never
   merged. The build log prints every merge. All of them were near-duplicates, for example
   `#fffaec→#fffbf0`.
6. **2.5D cheat, documented.** In side and back-3/4 views the head turns 16–22° toward the camera
   (`HEAD_TURN` in `anim.py`), so the face never sits on the profile edge. The back view (N) stays
   honest.

**No mirroring.** All 8 directions are rendered from the model. The fox's tilted beret, the scarf
knots and flowers on the fox and squirrel, the squirrel's tail curling to one side and the blue tit's
satchel on the right hip all stay on the correct side in every direction.

### Why this method (evidence)

| Option | Evidence | Verdict |
| --- | --- | --- |
| Sprite-stack visual hull (VO-PX-001) | `assets/dirs/fawn_16dir_sheet.png`, `assets/stack/fawn_check.png` | The head carves into a block and the face disappears at 0° and 180°. Rejected for characters. |
| Hand-drawn frames (VO-PX-001 fawn) | `assets/fawn/fawn_sheet_4x.png`; bottom row of the contact sheet | Cute but side view only. Hand-drawing 5 × 8 directions × 22 frames = 880 frames by hand is not realistic at this quality. |
| **Primitive model + own raycaster + face stamps (this round)** | everything in `assets/characters_v2/` | Consistent volume and light in all 8 directions, real 3/4 depth, separate legs, and crisp faces. Every pose comes from one rig, so the walk and the jump are free in every direction. |

Sprite stacking **is** used where it helps: the forest props in the mock race (tree, pine,
mushroom, stump, lantern, signpost, flag). These are the VO-PX-001 strips in
`public/art/pixel/*_slices.png`, baked with the skill's own `render_stack_image()` (squash 0.75,
spacing 1.0, single outer outline) by `tools/pixel/characters_v2/bake_mock_props.py`.

## How to regenerate (one command)

```bash
bash tools/pixel/characters_v2/build.sh        # from app_src/, ~25 s
```

This runs `build_all.py`, then `bake_mock_props.py`, then `shoot_mock.mjs`. They write the
sheets and manifest, the GIFs, direction sheets, contact sheets, baked props and the 1920×1080
screenshot. Copies go to `$EVIDENCE` (default `/workspace/vocab_pixel_proto_evidence/characters_v2`).
Set `NO_EVIDENCE=1` to skip the copies.

| File | What |
| --- | --- |
| `tools/pixel/characters_v2/render3d.py` | raycaster, ramps, shading, outline, stamps |
| `tools/pixel/characters_v2/characters.py` | the 5 models (parts, bones, palettes, face anchors) |
| `tools/pixel/characters_v2/anim.py` | poses, face stamps, effects, frame compositor |
| `tools/pixel/characters_v2/build_all.py` | all sheets and previews, plus the palette cap |
| `public/art/pixel/characters_v2/<name>_sheet.png` + `characters_v2.json` | game-usable sheets and manifest |
| `docs/pixel-forest/mock/race_mock.html` | static canvas mock (960×540 art buffer at integer 2×) |
| `docs/pixel-forest/assets/characters_v2/` | GIFs, `<name>_directions.png`, `<name>_8dir_walk.gif`, contact sheets, critique log images |

## Inventory

Frame **112×136** px (native). Ground anchor is at (56, 124) in every frame. In game: **2× at
1080p, 4× at 2160p**. Each sheet is 8 columns × 24 rows: `row = animIndex*8 + dirIndex`,
`col = frame`. Direction order is `S, SE, E, NE, N, NW, W, SW` (S faces the viewer, E faces
screen-right).

| Character | Directions | idle | walk | celebrate | Standing height S / SE (px) | Skull / head incl. ears+crown (% of height) | Colours |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 小鹿 fawn | 8 | 6 | 8 | 8 | 98 / 102 | 44 % / 69 % | 24 |
| 小狐狸 fox | 8 | 6 | 8 | 8 | 104 / 113 | 43 % / 63 % | 22 |
| 小松鼠 squirrel | 8 | 6 | 8 | 8 | 100 / 106 | 45 % / 60 % | 24 |
| 小兔 bunny | 8 | 6 | 8 | 8 | 110 / 114 | 37 % / 67 % | 23 |
| 藍山雀 blue tit | 8 | 6 | 8 | 8 | 85 / 87 | 54 % / 54 % | 24 |

That is 22 frames × 8 directions = **176 frames per character, 880 in total**. Frame timings:
idle 170 ms, walk 95 ms, celebrate 110 ms.

- **idle:** breathing settle, head sway, a blink on frame 4, an ear twitch on frame 3, a tail swish. The bird bobs its head and stirs its wings.
- **walk:** the fawn moves diagonal leg pairs with the forward leg lifted. The bipeds swing their legs with the leg lifted, counter-swing their arms, twist the body and swish the tail. The blue tit hops in flight with two wing beats per cycle. All have a 1 px bob at the passing positions.
- **celebrate:** crouch, then a jump (9 px peak) with legs tucked and arms flung up and out (wings flapping for the bird), happy closed eyes, open cheer mouth, sparkles and hearts drifting outward, and a squash on landing.

## Self-critique log

Each round was rendered, then I looked at it at 2× and 4×, at 1× in the frame sheets, and at 1/3 size.

| Round | What I saw | What I changed | Image |
| --- | --- | --- | --- |
| 0 | The volume and 3/4 view work in all 8 directions on the first try. But everything was **too small** (60–70 px, the bird about 40 px). The eyes were tiny dots, and the 30° pitch showed mostly the top of the head. The squirrel's tail was a giant dark disk hiding the head and the whole silhouette from behind. | Added a per-model scale (1.12–1.5), a default −10° head tilt toward the camera and bigger eye stamps (6×8). Made the squirrel's tail smaller, lighter and offset to one side. | `critique/round0_dirs_2x.png` |
| 1 | Faces read, and the five are distinct by silhouette. Problems: bunny ears and fawn antlers **clipped** at the top of a 112 px frame. The bird's navy collar plus eye stripe looked like a striped beanie. In celebrate, the arms swung forward and **covered the faces**. The happy ∩ eyes (2 px) vanished at 1×. The squirrel's cheeks read as a moustache. | Frame 112×128, later 112×136. Removed the bird collar. Arms now go up and out (about 105° sideways) and are 2 px longer, so the hands clear the big head. Happy and blink eyes are 3 px tall. Light is a bit more frontal. Squirrel muzzle redone as one chin shape. | `critique/round1_dirs_2x.png` |
| 2 | Colour counts were 34 / 30 / 30, so I cut ramps and added the palette cap. A stray 5 px dash floated above the fawn: `np.roll` in the outline pass wrapped bottom-row pixels to row 0. Content touched the frame bottom, because feet that come forward in SE land lower. The fawn's ears pointed slightly *forward*, so in E, NE and NW they were a blob in the middle of the head. The squirrel's tail nearly disappeared in SE. The fox's white cheeks swallowed its happy eyes. | Non-wrapping outline shift. Ground anchor moved to y=124. Fawn body shortened, which is also cuter and more chibi. Fawn ears swept back and up about their pivot. Squirrel tail larger and further back, so it is now the signature shape in every view. Bird stripe limited to the sides, with a blue nape, a smaller beak and big eyes. Head turns toward the camera in side and back-3/4 views. Fox cheeks lowered below the eyes, like the refs. | `critique/round2_contact_sheet.png`, `critique/round2_fox_celebrate_f3.png` |
| 3 (final) | All five recognisable at ×2 at a glance, and in the **1/3 "back of classroom" test** (`contact_sheet_third.png`) they still read by silhouette and colour: crown and antlers, orange with a blue beret, the big tail, long ears, a round blue ball. Eyes read as eyes in S, SE and SW. Legs separate in every walk direction. Compared with the old fawn (bottom row of the contact sheet), the new one has a much larger eye with a highlight (6×8 px vs about 3×3), real volume and a 3/4 face. It is clearly clearer, and I think clearly cuter. | — | `critique/round3_contact_sheet.png`, `critique/round3_fox_fixed_cheeks.png`, `critique/round2_squirrel_directions.png` (post-fix squirrel) |

## Honest weaknesses

- **It is "cute 3D-toy pixel art", not watercolour.** The refs' soft painterly fur, eyelash detail and
  fluffy edges are not translated. The ramps are clean bands from maths, not hand-placed clusters, so
  big heads show broad smooth shading arcs. A pixel artist would add fur notches on the silhouette
  (cheek tufts, tail fluff, chest ruff) and hand-place highlight clusters.
- **Pure side views (E and W) are the weakest.** The round head plus a short muzzle makes the profile
  read as a ball with an eye, especially for the fawn. The head-turn cheat helps but doesn't solve it.
  **For the race I recommend SE/SW (3/4), which are the strongest views.** The mock uses SE.
- **Faces were not hand-tuned per direction.** The brief allowed this. Placement is automatic
  (anchor + width class). A per-direction pixel touch-up of eyes and mouth for S, SE and E (mirrored
  for W, SW and NW only where the design allows) would make them cuter still.
- **Head share.** The skull alone is 37–54 % of height, which fits the spec. With ears, antlers and
  crown it is 54–69 %, above the 45–55 % target. I kept this because the bigger head read cuter at
  distance, but Leo may want it trimmed.
- **The blue tit is shorter** (87 px vs 102–114 px). It is wide and round, so its area is similar, and
  it flies up to 8 px in walk. If a lane needs equal heights it could be scaled up about 10 %, at the cost
  of frame room.
- **Fawn and squirrel are both warm brown.** They differ clearly by silhouette (four legs and crown vs
  upright with a big tail), but in a quick glance at tiny size the colour alone does not separate them.
- **Frame is 112×136, not 112×112.** I needed jump headroom and room for feet coming forward in SE.
  The art itself is 85–114 px tall.
- **The palette cap merges about 3–7 near-duplicate colours** automatically. They are logged and none
  is visible, but it is an automatic step, not a hand-picked palette.
- **Team colour** shows on the lane (label, ground ring, step stones, pennant), not on the characters.
  Their own accessories (blue beret, pink scarf, …) are part of who they are. The manifest names each
  character's `teamAccentMaterial` if a recolour is wanted later.
- The mock race is a static canvas page. Its back tree line is procedural pixel blobs, and only the
  mid-ground props are sprite-stacked.

## What I'd do next

1. Hand-tune the face stamps for S, SE and E per character (eye shapes, lashes, mouth variety), and
   add fur-notch silhouettes on the cheeks and tail.
2. Leo picks the race facing (I suggest SE). Then wire `characters_v2.json` into `src/pixel/sprite.js`
   behind the existing pixel toggle, after approval.
3. Add per-direction "turn" frames for the level map, where walking along a path uses all 8 directions.
4. Optional: one more pass on the side-view muzzles (fawn and squirrel) and a slightly taller blue tit.
