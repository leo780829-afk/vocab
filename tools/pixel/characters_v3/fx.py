"""Storybook celebration effects for v3: pixel sparkles (4-point twinkles) and soft hearts,
drawn at v3 density. Offsets in the pose table are v2 pixels and are scaled by RES here."""
from __future__ import annotations

from faces import _stamp

COL = {
    'S': (255, 222, 120), 's': (255, 250, 228), 'o': (226, 160, 70),
    'H': (246, 120, 146), 'h': (255, 200, 210), 'L': (176, 70, 96), 'r': (255, 246, 240),
}
SPARK = [
    ['.....o.....', '.....S.....', '.....S.....', '....SsS....', 'oSSSSsSSSSo', '....SsS....',
     '.....S.....', '.....S.....', '.....o.....'],
    ['...o...', '...S...', '..SsS..', 'oSSsSSo', '..SsS..', '...S...', '...o...'],
]
HEART = [
    ['.LLL...LLL.', 'LHHHL.LHHHL', 'LHrhHLHHHHL', 'LHhhHHHHHHL', 'LHHHHHHHHHL', '.LHHHHHHHL.',
     '..LHHHHHL..', '...LHHHL...', '....LHL....', '.....L.....'],
    ['.LL.LL.', 'LrHLHHL', 'LHHHHHL', '.LHHHL.', '..LHL..', '...L...'],
]
RES = 2


def draw(img, fx, hx, hy):
    for kind, dx, dy, v in fx:
        rows = SPARK[v] if kind == 'spark' else HEART[v]
        _stamp(img, hx + dx * RES, hy + dy * RES, rows, COL)
