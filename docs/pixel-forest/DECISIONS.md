# 像素森林 — decisions

## 1. The animated fawn is frame-based. Sprite stacking is used for the forest props.

**Decision.** The fawn that walks, idles and celebrates in the game is a hand-authored
frame-based sprite sheet (`tools/pixel/fawn_frames.py`, 88×88 art px per frame: idle 6,
walk 8, celebrate 8). Sprite stacking is used for what it is good at: rigid forest props that
turn (tree, pine, mushroom, stump, lantern, signpost, goal flag). They are rendered live in the
race track and on the level map with the skill's render loop.

**Why. Here is what I tried and saw:**

| Experiment | Evidence | What it shows |
| --- | --- | --- |
| Fawn 4-view sheet carved with `views_to_slices.py` (visual hull) | `assets/stack/fawn_views.png`, `assets/stack/fawn_check.png`, `assets/dirs/fawn_16dir_sheet.png`, `assets/dirs/fawn_turntable.gif` | The body and the four 4px legs carve cleanly and read as a deer at 90° and 270°. But the hull turns the **head into a block**. The crown's top-view colours spread across the head top, and the cream muzzle smears into grey-green patches. The big friendly eyes, the most important part of the 小鹿 style, survive only in side views. At 0° and 180° the face disappears. |
| Articulated multi-frame stacked walk (the skill's rule for living creatures): legs re-sculpted per phase, exported with `articulate.export_part`, rendered with `render_stack_image` | `assets/stack_walk/fawn_stack_walk_sheet.png`, `fawn_stack_walk_side.gif`, `fawn_stack_walk_34.gif`, `rig.json` | The volume reads better than the hull carve (the face survives), but at a size that fits a race lane (≤ 100 px tall) the 4px legs swing through only 2–3 art px. With squash 0.75 they merge into a block under the body. The walk reads as wobbling, not stepping. Idle breathing, ear twitches, blinking, a happy face (^ ^) and a jump with tucked legs would each need more hand-sculpted volumes. |
| Hand-authored frame-based sheet | `assets/fawn/fawn_sheet_4x.png`, `fawn_idle.gif`, `fawn_walk.gif`, `fawn_celebrate.gif`, `contact_fawn_animations.png` | Big eye with sparkle, blush, flower crown, cream spots, diagonal-pair walk cycle, blink, ear twitch, a celebrate jump with closed happy eyes and sparkles. It stays warm and readable at 2× on a 1080p board. |

The fawn only ever walks left to right in the race and along a path on the map. It never needs
16 headings, so free rotation, the one big advantage of a stack, buys nothing for this
character.

The props are where stacking pays off. Every prop's `check.png` shows clean 360° sweeps with no
blinking parts (the slicer printed no `thin_runs` warnings). One small strip gives every angle,
so they turn slowly beside the path, the goal flag spins at the finish, and the trees in the
back row are frozen at varied angles so the forest isn't a row of copies.

## 2. How the stacks are rendered in the game

`src/pixel/stack.js` is the skill's step-3 loop. It runs as a software rasterizer, so it is
pixel-identical to the skill's `render_stack_image()`:

- symmetric rotation centre `(w-1)/2, (h-1)/2` with `Math.round` nearest sampling
  (skill lesson 2026-11-20)
- `squash = 0.75` and `spacing = 1.0`, drawn bottom to top
- one outer outline traced once on the finished 1× buffer, in the warm brown `#4A2C24`, never
  per slice
- strip size checked at load (`width % count`, slice w×h) against `carve.log`, so a strip is
  never sliced mid-frame
- static or slow props are baked once per 5° step and cached (skill: "bake static stacks")
- every scene is drawn into a 1× art buffer and shown at an **integer** CSS scale with
  `image-rendering: pixelated`: 2× at 1920×1080, 4× at 3840×2160
- whole stacks and the fawn are Y-sorted by ground point, and slices are never interleaved

## 3. One fawn per team (scarf recoloured), not five different friends

The brief allowed fox, squirrel, bunny and blue tit "if time allows". I did not draw them. Every
team runs a fawn whose scarf is recoloured to the team colour at runtime: the sheet paints the
scarf in three magenta key colours (`SCARF_KEY` in `tools/pixel/palette.py`), and
`src/pixel/sprite.js` swaps them for a 3-tone ramp of the team colour. **Leo to decide** whether
the other four friends are worth drawing. The rig in `fawn_frames.py` is reusable for the
quadrupeds (fox, squirrel, bunny). The blue tit would need its own rig.

## 4. The pixel level map is a new screen, separate from the existing 闖關地圖

The app already had a 闖關地圖 (`src/screens/map.js`) that advances on class points. The pixel
map (`src/screens/pixelmap.js`) is additive. It has 8 stages, each launching an existing mode on
a themed word set, and its own stars in `localStorage['tianrui-pixel-stages']`. Stars: 3 for
≥90 % accuracy, 2 for ≥70 %, 1 otherwise. Modes that report no right/wrong count give 2 stars.
Finishing a stage unlocks the next, and the fawn walks on to it. **Leo to decide** whether the
two maps should merge later.

## 5. The toggle

- The toggle has its own key `localStorage['tianrui-pixel-forest']`, so the main app state is
  untouched. `?pixel=1` turns it on and `?pixel=0` turns it off; both are remembered.
- The toggle button is always shown on home, because it must be visible to switch it on. It is
  the only visible difference when the prototype is off. With it off, race.js builds the
  original emoji track and no pixel element exists (asserted in `tests/pixel.spec.js`). Pixel
  assets are only loaded from `createPixelRace()` and the pixel map screen, so they are not
  requested when the prototype is off (this is true by code path, but no test checks it).
