// Package the built site + README into a single distributable zip with a
// top-level folder, ready to copy onto a USB stick / ViewBoard.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const APP = join(__dirname, '..');
const ROOT = join(APP, '..');
const DIST = join(APP, 'dist');
const README = join(ROOT, 'README.md');
const FOLDER = '英文單字白板遊戲';
const OUT = join(ROOT, `${FOLDER}.zip`);

if (!existsSync(DIST)) {
  console.error('dist/ not found — run `npm run build` first.');
  process.exit(1);
}

const py = `
import os, zipfile, shutil, sys
dist, readme, out, folder = sys.argv[1:5]
if os.path.exists(out): os.remove(out)
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for base, _, files in os.walk(dist):
        for f in files:
            p = os.path.join(base, f)
            rel = os.path.relpath(p, dist)
            z.write(p, os.path.join(folder, rel))
    if os.path.exists(readme):
        z.write(readme, os.path.join(folder, 'README.md'))
print('wrote', out, round(os.path.getsize(out)/1024/1024, 1), 'MB')
`;

execFileSync('python3', ['-c', py, DIST, README, OUT, FOLDER], { stdio: 'inherit' });
