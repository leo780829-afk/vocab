# 森林好朋友 v3 — watercolour-storybook alternative (VO-PX-003)

This is a **sample for side-by-side comparison with v2** ([CHARACTERS_V2.md](CHARACTERS_V2.md)). It is
not wired into the game. Nothing in `src/` or `tests/` changed, and every v2 file is untouched.

It has the same five friends (小鹿 fawn, 小狐狸 fox, 小松鼠 squirrel, 小兔 bunny, 藍山雀 blue tit) and the
same approved 3/4 right-front **SE** race camera. The goal was to move from v2's "toy 3D pixel" look
toward Leo's soft watercolour storybook refs (`/workspace/en_vocab_game/style_refs/forest_friends_ref_1..5.jpg`)
while keeping it pixel art, 2.5D and readable on a classroom whiteboard.

![v2 vs v3](assets/characters_v3/comparison_v2_vs_v3.png)

| Race mock, v3 (real 1920×1080 headless-Chromium screenshot) |
| --- |
| ![mock v3](assets/characters_v3/mock_race_1920x1080.png) |

| v2 vs v3 in the same race: full screen at ½ (top) and the same region at 1:1 (bottom) |
| --- |
| ![mock compare](assets/characters_v3/comparison_mock_v2_v3.png) |

## Size decision: 2× pixel density, shown at 1× on 1080p

v3 sprites are drawn at **twice v2's pixel density**: frame **224×272**, figures **197–227 px tall**, shown
at **integer 1× on a 1080p board** (2× at 2160p). On screen they are therefore **exactly as big as v2**
(v2 is about 100–114 px shown at 2×), so the comparison is fair, but every v2 pixel becomes four v3 pixels.
That room is what makes room for the painterly detail: fur strands, dithered blush, 11×14 storybook eyes
with two highlights, tufted cheeks and 5-petal flowers. I tried staying at v2's size in my head first. At
112×136 a 2-tone dithered gradient or a cheek tuft costs a third of the cheek, so it turns into noise.

The trade-off is that the v3 backdrop/props pixel grid (2×) and the character pixel grid (1×) differ. These are
"mixels", which pixel purists dislike. In the race they read as "detailed characters on a simple board",
like many modern hi-bit games, but it is a style choice Leo should see (bottom half of the mock comparison).

## Method and why

**Reuse v2's posable 3D model only as the pose/volume driver, then paint it.** The v2 raycaster gave
consistent volume, lighting and correct asymmetric props in all 8 directions, and v2's walk, jump and celebrate
poses were already good, so I kept those strengths. What v2 lacked was the storybook surface: soft
colour, fur and faces. That is all done in new passes on top. Hand-authoring SE base sprites and
animating by part offsets was the alternative. It would give one beautiful angle, but every walk frame and
every other direction would be hand redraws, and the brief also needs S, N, E and W. The 3D-driver route
delivers all 8 directions × 22 frames from one rig, and the hand-authored parts (faces, flowers,
eye stripe, effects) go where hand-placing matters most.

Pipeline per frame (`tools/pixel/characters_v3/`):

| Step | File | What it does |
| --- | --- | --- |
| 1. Pose + raycast | `raycast3d.py` (vendored copy of v2's raycaster), `anim.py` (v2 poses, vendored) | Orthographic z-buffer raycast at 2× density. New: it also returns each pixel's **rest-space surface point**, so textures and tufts stick to the body while it moves (no "boiling"). |
| 2. Painterly shade | `paint.py: shade()` | Up to 6 **hue-shifted pastel tones** per material. Lights drift to butter-yellow and shadows to rose/lilac, with lower contrast than v2's 4 toon bands. A warm ground bounce lifts down-facing fur. **Fur strands**: anisotropic value noise on the surface point, long along the body's "down" axis. A **4×4 Bayer ordered dither** applies only near tone boundaries, so gradients are soft without noise everywhere. |
| 3. Soft boundaries | `paint.py: blend()` | Watercolour edges between related materials (fur↔cream, tail↔tip, sock↔fur, blue↔yellow): a 2 px dithered fringe instead of a hard seam. This is the biggest single "storybook" cue. |
| 4. Fur tufts | `models.py: cheek_tufts()`, `anim.py: raycast_with_tufts()`, `paint.py: tufts()` | Geometric cheek tufts (refs' fluffy cheeks) are raycast in a **separate pass** and kept only where they poke out of the silhouette, so they never draw marks inside the face. Small procedural notches grow on the outer silhouette of head, body and tail. |
| 5. Coloured outline | `paint.py: outline()` | **No black or single brown line.** Every outline pixel is a dark shade of the part it borders (orange fur → rust, cream → warm tan, blue → navy). It is softer on the lit upper-left and **2 px all round on the outer silhouette** (darkest on the shadow side) so it still reads at distance. Inner lines only on depth jumps. |
| 6. Hand-authored faces | `faces.py` | See below. |
| 7. Hand-drawn details | `faces.py: draw_flowers()`, `_stripes()`, `fx.py` | 5-petal flowers (crown, scarf, collar) z-tested at projected anchors. The blue tit's navy eye stripe is drawn per direction, only over the white face. Gold-rimmed 4-point sparkles and soft rose hearts for celebrate. |
| 8. Palette cap | `build_all.py: cap_palette()` | Each character is capped at **40 colours** (brief: ≤ ~40). Near-duplicates are merged greedily, and face colours are protected. The sheets are saved as lossless indexed PNGs. |

### Faces: hand-tuned per direction, not auto-placed

v2 projected each eye, mouth and blush anchor separately and chose a stamp width from the facing angle.
v3 does **not** do that. Each character has a hand-written `LAYOUT` (in `faces.py`) for each face
view. It lists which hand-drawn glyph each feature uses and where it sits, in pixels from the head centre:

- **S (front):** two `F` eyes (11×14, iris gradient, big upper-left highlight plus a small lower sparkle, outer
  lash flick for fawn, squirrel and bunny), a soft brow arc, dithered blush ovals, a per-character nose (dark button for fawn
  and fox, small for the squirrel, pink Y for the bunny) and mouth (ω cat mouth, or the fawn's small smile).
- **SE (race view):** a near `F` eye and a foreshortened far `Q` eye. The pitched camera puts the geometric
  far eye about 11 px higher, which read as a tilted face, so I **levelled the eyes by hand**. I also moved the far
  eye off the muzzle so it does not merge with the nose. The nose and mouth sit under the snout tip.
- **E (profile):** an almond `P` eye pulled back from the profile edge, the nose on the snout tip and the
  mouth under it. This was v2's weakest view.
- **SW / W** reuse the SE / E layouts **mirrored**, because the heads are symmetric. Eye highlights are not
  mirrored: they stay upper-left, matching the light. Bodies and props are never mirrored.
- **N / NE / NW** show the back of the head, with no painted-on face.
- **Expressions:** open (idle/walk), blink (idle frame 4, a ∪ curve plus lashes), happy ^ ^ (2 px thick so it
  survives distance), and cheer (^ ^ plus an open mouth with tongue) for celebrate. The blue tit's eyes have a white
  feather rim, so they still read on top of its navy stripe.

The face rides on the head bone. It follows the projected muzzle anchor, so tilts and bobs move it,
but its shape never changes or blurs. QA: `check_faces.py` crops every head in every direction and expression;
see `critique/round5_after_faces_SE_4x.png` and `critique/faces_all_dirs_2x.png`.

## How to regenerate (one command)

```bash
bash tools/pixel/characters_v3/build.sh        # from app_src/, ~50 s (5 characters render in parallel)
```

This runs `build_all.py` (880 frames, sheets, JSON, GIFs, direction, contact and comparison sheets),
`shoot_mock.mjs` (`docs/pixel-forest/mock/race_mock_v3.html` → 1920×1080 PNG) and `compare_mocks.py`.
Copies go to `$EVIDENCE` (default `/workspace/vocab_pixel_proto_evidence/characters_v3`). Set
`NO_EVIDENCE=1` to skip them.

| File | What |
| --- | --- |
| `tools/pixel/characters_v3/raycast3d.py` | Vendored v2 raycaster plus rest-space surface point and primitive id |
| `tools/pixel/characters_v3/models.py` | The 5 models (v2 rig) with v3 materials, tufts, flowers, bigger blue tit |
| `tools/pixel/characters_v3/paint.py` | Ramps, fur noise, dither, soft boundaries, tufts, coloured outline |
| `tools/pixel/characters_v3/faces.py` | Hand-drawn glyphs, per-direction layouts, flowers, eye stripe |
| `tools/pixel/characters_v3/fx.py` | Sparkles and hearts |
| `tools/pixel/characters_v3/anim.py` | Poses (from v2) and the frame compositor |
| `tools/pixel/characters_v3/build_all.py`, `compare_mocks.py`, `shoot_mock.mjs`, `check_faces.py`, `build.sh` | Outputs, comparison, screenshot, face QA |
| `public/art/pixel/characters_v3/<name>_sheet.png` + `characters_v3.json` | Game-usable sheets (indexed PNG) and manifest |
| `docs/pixel-forest/mock/race_mock_v3.html` | A copy of v2's mock with the same layout, lanes, props and labels; v3 sprites drawn 1:1 |
| `docs/pixel-forest/assets/characters_v3/` | GIFs, direction sheets, contact sheets, comparisons, `critique/` |

## Inventory

Frame **224×272** (native). The ground anchor is (112, 248) in every frame. Show at **1× at 1080p, 2× at 2160p**.
The sheet layout matches v2: 8 columns × 24 rows, `row = animIndex*8 + dirIndex`, `col = frame`, with directions
`S, SE, E, NE, N, NW, W, SW`. Timings are also the same as v2: idle 170 ms, walk 95 ms, celebrate 110 ms.

| Character | Directions | idle | walk | celebrate | Height S / SE (v3 px) | Same in v2 units (÷2) | v2 height S / SE | Colours v3 (v2) | Sheet |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 小鹿 fawn | 8 | 6 | 8 | 8 | 197 / 204 | 99 / 102 | 98 / 102 | 40 (24) | 505 KB |
| 小狐狸 fox | 8 | 6 | 8 | 8 | 210 / 224 | 105 / 112 | 104 / 113 | 40 (22) | 540 KB |
| 小松鼠 squirrel | 8 | 6 | 8 | 8 | 208 / 211 | 104 / 106 | 100 / 106 | 40 (24) | 587 KB |
| 小兔 bunny | 8 | 6 | 8 | 8 | 220 / 227 | 110 / 114 | 110 / 114 | 40 (23) | 359 KB |
| 藍山雀 blue tit | 8 | 6 | 8 | 8 | 200 / **205** | 100 / **102** | 85 / **87** | 40 (24) | 427 KB |

That is 22 frames × 8 directions = 176 frames per character, **880 in total**. All five sheets total 2.4 MB
(v2: 1.1 MB).

Per character in `assets/characters_v3/`:

- `<name>_idle.gif`, `<name>_walk.gif`, `<name>_celebrate.gif`: **SE at 2×** (left) plus S / E / W / N at 1× (right)
- `<name>_SE_all.gif`: SE idle, walk and celebrate side by side at 2×
- `<name>_8dir_walk.gif`: all 8 directions walking, 1×
- `<name>_directions.png`: 8 directions × (idle, blink, walk, celebrate), 2×, with Chinese direction labels
- `contact_sheet.png` / `contact_sheet_third.png`: all five, in-game 1× plus 4×, SE and S, labelled 小鹿 小狐狸 小松鼠 小兔 藍山雀
- `comparison_v2_vs_v3.png` (+ `_third`, `_third_grey`): the same five at the same physical size, in-game and zoomed
- `comparison_mock_v2_v3.png` (+ `_third`): the two race mocks

## Fixes for v2's listed issues

| v2 issue | v3 |
| --- | --- |
| Fawn and squirrel both warm brown | Fawn is **light honey-tan** (`#dc9c52`) with cream and white spots and a pastel flower crown (white, pink and lilac flowers). Squirrel is **dark cocoa** (`#9c6450`) with a **huge cream-tipped tail**. At ⅓ size they separate by hue and by value (light vs dark; see `comparison_v2_vs_v3_third_grey.png`). |
| Pure side views weak | Hand-made profile layout: an almond eye pulled off the edge, the nose on the snout tip and the mouth under it. Better, but still the weakest view (see weaknesses). |
| Faces auto-placed | Hand-tuned per direction (above). |
| Blue tit too short (87 px) | Scale 1.5 → 1.78: **102 v2-px (205 v3 px)**, level with the others. It also gets big storybook eyes with a white rim, a hand-drawn eye stripe, feather barbs and a scalloped white wing bar. |
| Ramps were clean math bands | Fine pastel ramps, fur strands, dithered soft gradients and edges, and tufted silhouettes. |

## Self-critique log (5 rounds)

Every round was rendered and viewed at 1×, 2× and 4×, in the race mock and at ⅓ size.

| Round | What I saw | What I changed | Images |
| --- | --- | --- | --- |
| 0 (dev) | The first painterly pass at 1× looked **scraggly**: grainy high-frequency fur and tufts fringing every limb, like a worn plush. The hard fur/cream seams still said "3D toy". | Bigger, weaker strand noise. Tufts limited to head, body and tail bones. Added the soft-boundary dither (the watercolour cue). | — |
| 1 | Volume, soft colour and coloured lines worked. Geometric cheek tufts first hung off the chin like **handlebar whiskers**. Shrunk, they then drew a **curved mark inside the face** that read as a closed eye. The flower crown read as **beads**. The blue tit's eyes were tiny and sat **below** its stripe (a ski mask), and the beak stamp read as a nose. | Tufts moved to a separate raycast pass that only shows outside the silhouette. 5-petal flower stamps. Started the hand-tuned face table. | `critique/round1_SE_S_E_2x.png` |
| 2 | Faces read. Two problems: in SE the far eye sat on the cream muzzle next to the nose (two dark blobs), and procedural tufts grew **"fangs"** over the fox's and bunny's scarves. The bird needed a real eye stripe. | Far eyes moved onto the fur. Procedural tufts limited to the outer silhouette. A hand-drawn per-direction blue tit stripe, a white eye rim, feather barbs, a scalloped wing bar, slimmer legs and a smooth satchel strap. | `critique/round2_SE_S_E_N_2x.png` |
| 3 | At **⅓ classroom distance v2 read punchier**: v3's lit-side outline was effectively 1 px, and the pale fawn melted into the treeline. | A 2 px coloured outer silhouette all round (dark on the shadow side, softer on the lit side), slightly darker line colours, and a richer honey fawn. Now v3 holds up about as well as v2 at ⅓. | `critique/round3_before_*.png` → `critique/round3_after_*.png` |
| 4 | Celebrate sparkles were **pale yellow on cream** and nearly invisible, and hearts were tiny. | Gold-rimmed 4-point sparkles (15 px) and rose hearts with a highlight (15×13). | `critique/round4_before_celebrate_SE_1x.png` → `critique/round4_after_celebrate_SE_1x.png` |
| 5 | 4× face QA: v2's leftover **3D nose sphere** made a dark blob beside the stamped nose (muddy SE faces for fawn, fox and squirrel). The far end of the bird's stripe speckled the dithered edge around the far eye. | Nose bumps take the muzzle colour (shape only). Bigger hand-drawn noses per view. The far stripe ends at the eye. An outlined grey beak. | `critique/round5_before_faces_SE_4x.png` → `critique/round5_after_faces_SE_4x.png`, `critique/faces_all_dirs_2x.png` |

## Honest comparison and weaknesses vs v2

**Where v3 is better**
- **It clearly feels more storybook.** It has soft pastel gradients, fur texture, blended cream markings, rosy dithered
  blush, shiny eyes and flower details. Next to the refs it is the closer of the two.
- **Fawn vs squirrel** now differ by colour and value, not just silhouette.
- **The blue tit** is as tall as the others and much more recognisable (stripe, eye ring, feathers).
- **Faces** are hand-laid per view. The SE race view is clean, level and centred, and profiles are improved.

**Where v3 is not better, or is worse**
- **Distance punch.** Even after round 3, v2's flat toon bands have slightly higher value contrast at ⅓ size.
  v3's softness costs some instant read, especially on cream backgrounds. The bunny's cream on cream is the weakest.
  On the green race board both are fine.
- **Mixels.** v3 characters have finer pixels than the 2× backdrop. That is fine for some viewers, but it is not "pure"
  pixel art. A full v3 game would want the board at the same density.
- **Still a 3D toy underneath.** The silhouettes are v2's primitives, so they are round and tubular (legs, arms).
  The refs' hand-drawn shapes (slender fawn legs, S-curved squirrel tail, pointed fox muzzle) are not
  reproduced, and the fur is a texture, not hand-placed strokes.
- **Busy at 1×?** The dither and strands are subtle at 1080p, but in still crops at 4× the dither pattern is visible.
  This is the intended pixel-art idiom, but it is not true watercolour wash.
- **Back views** (N, NE, NW) are big plain shapes, such as the bird's blue back and the squirrel's tail slab. The fawn's far
  antler nub shows as a small brown lobe in the back-3/4 views (the same geometry as v2).
- **Mirrored faces** for W and SW (safe because the heads are symmetric, and documented) rather than separately drawn.
- **Bigger files**: 2.4 MB of sheets vs 1.1 MB (indexed PNG; RGBA was 5.5 MB). There is 4× the pixel area to precache.
- **40 colours per character** vs v2's ~24. The cap merged 20–70 near-duplicates per character, logged at build time.

## What I'd do next

1. **Hybrid board density:** render the backdrop and props at the same 2× density (or v3 characters at v2 density with
   v3's faces, colours and outline) to remove mixels.
2. **Hand-paint SE keyframes** over the 3D driver for the race view only: real leg shapes, a pointed fox muzzle and a
   curled squirrel tail. Keep the generated frames as the base for in-betweens and other directions.
3. Separately drawn W and SW faces (expressive asymmetry), and a hand-drawn back-of-head for N.
4. After Leo picks: wire `characters_v3.json` (same layout as v2) into `src/pixel/sprite.js` behind the pixel toggle,
   with scale 1 instead of 2.

## Recommendation

**Hybrid, leaning v3 for the race.** Use v3's look (palette, fawn/squirrel colours, coloured 2 px outline,
hand-tuned faces, fur texture, blue tit redesign) because it is clearly closer to Leo's storybook refs and the
characters are cuter up close. But fix the two things v2 still does better before shipping: **one pixel density
for board and characters**, and **a touch more value contrast** (the round-3 outline helped; one more step on
shadow tones would close the gap). If only one of the two existing sets can ship unchanged, I would still pick v3
for the SE race, because at the real 1920×1080 board size it reads as well as v2 and looks more like Leo's world.
v2 stays the safer choice for very small sprites (map icons, ⅓-size thumbnails).
