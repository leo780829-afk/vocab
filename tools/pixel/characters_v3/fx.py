"""Storybook celebration effects for v3: pixel sparkles (4-point twinkles) and soft hearts,
drawn at v3 density. Offsets in the pose table are v2 pixels and are scaled by RES here."""
from __future__ import annotations

from faces import _stamp

COL = {
    'S': (255, 214, 96), 's': (255, 244, 196), 'o': (214, 140, 56), 'W': (255, 255, 250),
    'H': (246, 120, 146), 'h': (255, 200, 210), 'L': (176, 70, 96), 'r': (255, 246, 240),
}
SPARK = [   # 4-point twinkles with a warm gold rim (readable on cream paper and on grass)
    ['.......o.......', '......oSo......', '......oSo......', '.....oSsSo.....', '.....oSsSo.....',
     '...ooSSsSSoo...', 'ooSSSSsssSSSSoo', 'oSsssssWsssssSo', 'ooSSSSsssSSSSoo', '...ooSSsSSoo...',
     '.....oSsSo.....', '.....oSsSo.....', '......oSo......', '......oSo......', '.......o.......'],
    ['....o....', '...oSo...', '...oSo...', '.ooSsSoo.', 'oSssWssSo', '.ooSsSoo.', '...oSo...',
     '...oSo...', '....o....'],
]
HEART = [   # soft storybook hearts: rose body, pale highlight, deeper rose rim
    ['..LLLL...LLLL..', '.LHHHHL.LHHHHL.', 'LHrrhHHLHHHHHHL', 'LHrhhHHHHHHHHHL', 'LHhhHHHHHHHHHHL',
     'LHHHHHHHHHHHHHL', '.LHHHHHHHHHHHL.', '..LHHHHHHHHHL..', '...LHHHHHHHL...', '....LHHHHHL....',
     '.....LHHHL.....', '......LHL......', '.......L.......'],
    ['.LLL.LLL.', 'LHrhLHHHL', 'LHhHHHHHL', 'LHHHHHHHL', '.LHHHHHL.', '..LHHHL..', '...LHL...', '....L....'],
]
RES = 2


def draw(img, fx, hx, hy):
    for kind, dx, dy, v in fx:
        rows = SPARK[v] if kind == 'spark' else HEART[v]
        _stamp(img, hx + dx * RES, hy + dy * RES, rows, COL)
