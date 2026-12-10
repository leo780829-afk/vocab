"""Characters v4: regenerate every output.   python3 tools/pixel/characters_v4/build_all.py
(build.sh wraps this + props/board/mock.)  Every skill call is appended to skill_runs.log.
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent))
import stack4  # noqa: E402
from stack4 import ROOT, SKILL, log, up  # noqa: E402
import chars4, anim4, render4, faces4, fx4  # noqa: E402
from palette4 import INK, R  # noqa: E402

NAMES = ["fawn", "fox", "squirrel", "bunny", "bluetit"]
ZH = {"fawn": "小鹿", "fox": "小狐狸", "squirrel": "小松鼠", "bunny": "小兔", "bluetit": "藍山雀"}
DOCS = ROOT / "docs/pixel-forest/assets/characters_v4"
RIGS = DOCS / "rigs"
PUB = ROOT / "public/art/pixel/characters_v4"
BG = (156, 198, 98, 255)      # palette green[3] = the race grass
LIGHT_BG = (255, 246, 226, 255)


def run(cmd: list[str]) -> str:
    """Run a skill CLI script, log the command and every line it prints."""
    log("$ " + " ".join(str(c) for c in cmd))
    r = subprocess.run([str(c) for c in cmd], capture_output=True, text=True)
    out = (r.stdout + r.stderr).strip()
    for line in out.splitlines():
        log("    " + line)
    if r.returncode:
        raise SystemExit(f"skill command failed: {cmd}\n{out}")
    return out


def hull_check(name, rig):
    """QA with the skill's carver: project the rest pose to a 4-view sheet, carve it back with
    views_to_slices.py and keep its check.png (proves the articulated stack is a clean stack)."""
    sys.path.insert(0, str(HERE.parent))
    from make_views import project, sheet
    vol, _ = rig.compose({})
    sv = stack4.shade(vol, -45, None)

    class V:  # make_views.project() wants .occ / .rgb like a VoxelVolume
        occ = sv[..., 3] > 0
        rgb = sv[..., :3]
    zs = np.nonzero(V.occ.any((1, 2)))[0]
    d = RIGS / name
    views = d / f"{name}_rest_views.png"
    sheet(project(V)).save(views)
    run(["python3", f"{SKILL}/views_to_slices.py", views, d / f"{name}_rest_hull_slices.png", "--slices", str(int(zs.max() - zs.min() + 1)),
         "--top-nose", "down", "--colours", "40", "--shade", "0", "--preview", d / f"{name}_check.png", "--html", d / f"{name}_hull_viewer.html"])


def build_rig(name):
    d = RIGS / name
    d.mkdir(parents=True, exist_ok=True)
    for f in d.glob("*"):
        if f.is_file():
            f.unlink()
    log(f"## {name}: sculpt + export articulated sub-stacks (python: articulate.VoxelVolume / export_part / export_decal / write_rig_manifest)")
    rig_path = chars4.build(name, d, face_decal=faces4.decal_image(name, "S"))
    # extra face decals for the other hand-authored directions (same plane, per-direction art)
    for dr in ("SE", "E", "W", "SW"):
        dd = stack4.export_decal(faces4.decal_image(name, dr), d, f"{name}_face_{dr}", origin=(0, 0, 0), part="head")
        log(f"  articulate.export_decal('{name}_face_{dr}') -> {dd['w']} x {dd['h']} px -> {d / dd['image']}")
    from views_to_slices import thin_runs
    rig = stack4.Rig(d)
    for pn, pr in rig.parts.items():
        tr = thin_runs(pr["vol"])
        log(f"  views_to_slices.thin_runs({name}_{pn}_slices.png) -> {'OK, no 1px-thin parts' if not tr else 'THIN slices ' + str(tr)}")
    run(["python3", f"{SKILL}/articulate.py", rig_path, "--html", d / f"{name}_rig_viewer.html", "--title", f"{name} v4 rig"])
    return rig_path


def render_all(name):
    rig = stack4.Rig(RIGS / name)
    t = stack4.Timer()
    frames = {}
    fdir = RIGS / name / "frames"
    fdir.mkdir(exist_ok=True)
    clipped = 0
    for anim, n in anim4.ANIMS.items():
        for i in range(n):
            P, jump, expr, fx = anim4.pose(name, anim, i)
            # multi-frame articulated strip (skill rule for living creatures): same W x L x H every frame
            vol, _ = rig.compose(P)
            Image.fromarray(np.concatenate(list(vol), axis=1)).save(fdir / f"{name}_{anim}_f{i}_slices.png")
            for d in render4.DIRS:
                im, cl, (hx, hy) = render4.render_frame(rig, P, render4.TURN[d], expr, jump, direction=d)
                clipped += cl
                if fx is not None:
                    fx4.draw(im, fx, hx, hy)
                frames[(anim, d, i)] = im
    log(f"  {name}: {len(frames)} frames = {sum(anim4.ANIMS.values())} poses x 8 dirs, each = Rig.compose() + "
        f"views_to_slices.render_stack_image(squash={stack4.SQUASH}, spacing={stack4.SPACING}) x2 (colour + id/z pass); "
        f"{sum(anim4.ANIMS.values())} frame strips {rig.H} slices of {rig.W} x {rig.L} px -> {fdir}  [{t()}]  clipped alpha={clipped}")
    return frames


def save_gif(frames, path, ms):
    ims = [Image.fromarray(f) if not isinstance(f, Image.Image) else f for f in frames]
    pal = [im.convert("RGB").quantize(colors=255, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE) for im in ims]
    pal[0].save(path, save_all=True, append_images=pal[1:], duration=ms, loop=0, disposal=2)


def on(bg, im):
    b = Image.new("RGBA", (im.shape[1], im.shape[0]), bg)
    b.alpha_composite(Image.fromarray(im))
    return b


def shadow(fr):
    """Preview-only ground shadow (the game/mock draws its own on the board)."""
    out = np.zeros_like(fr)
    ax, ay = render4.AX, render4.AY
    for y in range(-3, 4):
        w = int(round(15 * (1 - (y / 3.6) ** 2) ** 0.5))
        out[ay + y, ax - w:ax + w + 1] = (*R("green", 1), 255)
    m = fr[..., 3] > 0
    out[m] = fr[m]
    return out


def outputs(name, frames):
    D = render4.DIRS
    # --- game sheet: 8 cols x 24 rows, row = anim*8 + dir, col = frame (v2/v3 layout)
    FW, FH = render4.FW, render4.FH
    sheet = np.zeros((24 * FH, 8 * FW, 4), np.uint8)
    for a, anim in enumerate(anim4.ANIMS):
        for di, d in enumerate(D):
            for i in range(anim4.ANIMS[anim]):
                sheet[(a * 8 + di) * FH:(a * 8 + di + 1) * FH, i * FW:(i + 1) * FW] = frames[(anim, d, i)]
    im = Image.fromarray(sheet)
    cols = {tuple(c) for c in sheet[sheet[..., 3] > 0][:, :3].tolist()}
    im.quantize(colors=min(256, len(cols) + 1), method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
    # lossless indexed PNG: exact palette (all colours are shared-palette colours)
    pal_cols = sorted(cols)
    lut = {c: i + 1 for i, c in enumerate(pal_cols)}
    idx = np.zeros(sheet.shape[:2], np.uint8)
    ys, xs = np.nonzero(sheet[..., 3] > 0)
    idx[ys, xs] = [lut[tuple(c)] for c in sheet[ys, xs, :3].tolist()]
    p = Image.fromarray(idx, "P")
    flat = [0, 0, 0]
    for c in pal_cols:
        flat += list(c)
    p.putpalette(flat + [0] * (768 - len(flat)))
    p.info["transparency"] = 0
    PUB.mkdir(parents=True, exist_ok=True)
    p.save(PUB / f"{name}_sheet.png", transparency=0, optimize=True)
    # --- GIFs: SE at 6x (left) + S / E / W / N at 3x (= in-game size at 1080p)
    for anim, n in anim4.ANIMS.items():
        gif = []
        for i in range(n):
            big = up(on(BG, shadow(frames[(anim, "SE", i)])), 6)
            small = [up(on(BG, shadow(frames[(anim, d, i)])), 3) for d in ("S", "E", "W", "N")]
            W = big.width + 2 * small[0].width + 8
            canvas = Image.new("RGBA", (W, big.height), BG)
            canvas.paste(big, (0, 0))
            for k, s in enumerate(small):
                canvas.paste(s, (big.width + 8 + (k % 2) * s.width, (k // 2) * s.height))
            gif.append(canvas)
        save_gif(gif, DOCS / f"{name}_{anim}.gif", anim4.TIMING_MS[anim])
    # 8-direction walk gif at 2x
    gif = [up(on(BG, np.concatenate([shadow(frames[("walk", d, i)]) for d in D], 1)), 3) for i in range(8)]
    save_gif(gif, DOCS / f"{name}_8dir_walk.gif", anim4.TIMING_MS["walk"])
    # --- directions sheet: 8 dirs x (idle, blink, walk f2, celebrate f3) at 3x, Chinese labels
    rows = [("站立 idle", "idle", 0), ("眨眼 blink", "idle", 4), ("走路 walk", "walk", 2), ("慶祝 celebrate", "celebrate", 3)]
    DZH = {"S": "S 正面", "SE": "SE 右前 (賽道)", "E": "E 右側", "NE": "NE 右後", "N": "N 背面", "NW": "NW 左後", "W": "W 左側", "SW": "SW 左前"}
    k = 3
    lab = 150
    out = Image.new("RGBA", (lab + 8 * FW * k, 84 + 4 * FH * k), LIGHT_BG)
    dr = ImageDraw.Draw(out)
    dr.text((10, 8), f"{ZH[name]} {name} — v4 Q版 sprite-stack, 8 directions (3x)", fill=INK, font=fx4.font(30))
    for di, d in enumerate(D):
        dr.text((lab + di * FW * k + 6, 52), DZH[d], fill=INK, font=fx4.font(16))
    for r, (lbl, anim, i) in enumerate(rows):
        dr.text((8, 84 + r * FH * k + FH * k // 2 - 12), lbl, fill=INK, font=fx4.font(20))
        for di, d in enumerate(D):
            tile = up(on(BG if r % 2 == 0 else LIGHT_BG, shadow(frames[(anim, d, i)])), k)
            out.paste(tile, (lab + di * FW * k, 84 + r * FH * k))
    out.save(DOCS / f"{name}_directions.png")
    return {"sheet": f"{name}_sheet.png", "colours": len(pal_cols), "bytes": (PUB / f"{name}_sheet.png").stat().st_size}


def work(name):
    frames = render_all(name)
    info = outputs(name, frames)
    np.savez_compressed(f"/tmp/v4_frames_{name}.npz", **{f"{a}|{d}|{i}": v for (a, d, i), v in frames.items()})
    return name, info


def main():
    DOCS.mkdir(parents=True, exist_ok=True)
    if stack4.LOG.exists() and not os.environ.get("APPEND_LOG"):
        stack4.LOG.unlink()
    log("# skill_runs.log — every sprite-stacking skill call made by tools/pixel/characters_v4 (build.sh)")
    log(f"# skill: {SKILL}  (SKILL.md: articulated multi-part sub-stacks + multi-frame strips for living creatures)")
    log(f"# camera for the whole scene: squash={stack4.SQUASH} spacing={stack4.SPACING} (tilting camera, elevation 36.87 deg)")
    for n in NAMES:
        build_rig(n)
        hull_check(n, stack4.Rig(RIGS / n))
    log("## render: pose sub-stacks per frame -> render_stack_image (8 directions x 22 poses per character)")
    with ProcessPoolExecutor(5) as ex:
        res = dict(ex.map(work, NAMES))
    manifest = {
        "version": 4, "frame": {"w": render4.FW, "h": render4.FH, "anchor": [render4.AX, render4.AY]},
        "scale": {"1080p": 3, "2160p": 6}, "grid": "one 640x360 art-px board for 1920x1080", "directions": render4.DIRS,
        "anims": {a: {"rowStart": k * 8, "frames": n, "ms": anim4.TIMING_MS[a]} for k, (a, n) in enumerate(anim4.ANIMS.items())},
        "layout": "row = animIndex*8 + dirIndex, col = frame",
        "camera": {"squash": stack4.SQUASH, "spacing": stack4.SPACING, "light": "upper-left"},
        "characters": {n: res[n] for n in NAMES},
    }
    (PUB / "characters_v4.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n")
    print(json.dumps(manifest["characters"], indent=1))


if __name__ == "__main__":
    main()
