"""comparison_mock_v2_v3.png: the v2 and v3 1920x1080 race mocks in one 1920x1080 image.
Top: both full mocks at 1/2 scale side by side. Bottom: a 1:1 crop of the SAME region of each
(fox / squirrel / bunny / blue tit lanes), so real on-screen pixel detail can be compared.
Also writes a 1/3-size version (classroom distance test)."""
import os
import sys

from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_all import CREAM, DOCS, INK, ROOT, font  # noqa: E402

v2 = Image.open(os.path.join(ROOT, 'docs/pixel-forest/assets/characters_v2/mock_race_1920x1080.png')).convert('RGBA')
v3 = Image.open(os.path.join(DOCS, 'mock_race_1920x1080.png')).convert('RGBA')
out = Image.new('RGBA', (1920, 1080), CREAM)
dr = ImageDraw.Draw(out)
LAB = 34
for i, (im, tag) in enumerate(((v2, 'v2 玩具3D像素'), (v3, 'v3 水彩繪本風'))):
    x = i * 960
    out.alpha_composite(im.resize((960, 540), Image.BOX).crop((0, 0, 960, 540 - LAB)), (x, LAB))
    crop = im.crop((640, 330, 1600, 330 + 540 - LAB))
    out.alpha_composite(crop, (x, 540 + LAB))
    dr.rectangle((x, 0, x + 959, LAB - 1), fill=CREAM)
    dr.text((x + 12, 0), f'{tag}　全畫面 ×½', font=font(26), fill=INK)
    dr.rectangle((x, 540, x + 959, 540 + LAB - 1), fill=CREAM)
    dr.text((x + 12, 540), f'{tag}　1:1 實際像素 (同一區域)', font=font(26), fill=INK)
dr.line((960, 0, 960, 1080), fill=INK, width=4)
out.save(os.path.join(DOCS, 'comparison_mock_v2_v3.png'))
out.resize((640, 360), Image.BOX).save(os.path.join(DOCS, 'comparison_mock_v2_v3_third.png'))
print('wrote comparison_mock_v2_v3.png')
