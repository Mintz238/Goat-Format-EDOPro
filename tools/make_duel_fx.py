"""Pictures of the duel's scenes (gframe/duel_scene.cpp): cut-in bands, effect icons, magic circles,
attribute slashes, modifier gems and the digits of the damage numbers.

    python tools/make_duel_fx.py            everything
    python tools/make_duel_fx.py icons ...  only the named parts: icons circles hits classic pharaoh battle map table manga

Shared pictures go to assets/fx (packed as textures/fx); the ones an interface draws its own way go to
assets/skin/Goat_<name>/duel/fx_<picture>.png, which the engine prefers.
"""
import math
import os
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from make_duel_skins import ROOT, Pic, noise, rgb  # noqa: E402

FX = os.path.join(ROOT, "assets", "fx")
SKINS = os.path.join(ROOT, "assets", "skin")
DUEL_FONTS = os.path.join(ROOT, "assets", "fonts", "duel")


def white(alpha, light=None):
    a = np.full((*alpha.shape, 4), 255, "uint8")
    if light is not None:
        a[..., :3] = np.clip(light, 0, 255).astype("uint8")[..., None]
    a[..., 3] = (np.clip(alpha, 0, 1) * 255).astype("uint8")
    return Image.fromarray(a, "RGBA")


def grid(n):
    y, x = np.mgrid[0:n, 0:n]
    dx, dy = (x - n / 2 + .5) / (n / 2), (y - n / 2 + .5) / (n / 2)
    return dx, dy, np.hypot(dx, dy), np.arctan2(dy, dx)


# ------------------------------------------------------------------ icons: one per kind of effect

CELL, KS = 160, 4  # cell in the atlas, supersampling


def bez(*pts, n=14):
    """closed outline through cubic pieces: start, (c1, c2, end)..."""
    out = [pts[0]]
    p0 = pts[0]
    for seg in pts[1:]:
        if len(seg) == 2 and not isinstance(seg[0], tuple):  # a straight line
            out.append(seg)
            p0 = seg
            continue
        c1, c2, p1 = seg
        for i in range(1, n + 1):
            t = i / n
            u = 1 - t
            out.append(tuple(u ** 3 * a + 3 * u * u * t * b + 3 * u * t * t * c + t ** 3 * d for a, b, c, d in zip(p0, c1, c2, p1)))
        p0 = p1
    return out


def turn(pts, deg, cx=50, cy=50):
    a = math.radians(deg)
    return [(cx + (x - cx) * math.cos(a) - (y - cy) * math.sin(a), cy + (x - cx) * math.sin(a) + (y - cy) * math.cos(a)) for x, y in pts]


def rect(x0, y0, x1, y1):
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


def star(cx, cy, r0, r1, n, rot=-90):
    return [(cx + (r0 if i % 2 == 0 else r1) * math.cos(math.radians(rot + i * 180 / n)), cy + (r0 if i % 2 == 0 else r1) * math.sin(math.radians(rot + i * 180 / n))) for i in range(2 * n)]


def ring(cx, cy, r, a0=0, a1=360, n=60):
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cy + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]


class Ico:
    """100 x 100 units with a margin for the outline; alpha plus a light map, tinted by the engine"""
    M = 9

    def __init__(self):
        s = CELL * KS
        self.a = Image.new("L", (s, s), 0)
        self.l = Image.new("L", (s, s), 255)
        self.k = s / (100 + 2 * self.M)

    def p(self, pts):
        return [((x + self.M) * self.k, (y + self.M) * self.k) for x, y in pts]

    def add(self, pts, light=255):
        ImageDraw.Draw(self.a).polygon(self.p(pts), fill=255)
        ImageDraw.Draw(self.l).polygon(self.p(pts), fill=light)
        return self

    def cut(self, pts):
        ImageDraw.Draw(self.a).polygon(self.p(pts), fill=0)
        return self

    def tone(self, pts, light):
        """changes the light only"""
        ImageDraw.Draw(self.l).polygon(self.p(pts), fill=light)
        return self

    def line(self, pts, w, light=255, cut=False):
        d = ImageDraw.Draw(self.a)
        q = self.p(pts)
        w = w * self.k
        for draw, fill in ((d, 0 if cut else 255), (ImageDraw.Draw(self.l), light)):
            if cut and draw is not d:
                continue
            draw.line(q, fill=fill, width=round(w), joint="curve")
            for x, y in (q[0], q[-1]):
                draw.ellipse([x - w / 2, y - w / 2, x + w / 2, y + w / 2], fill=fill)
        return self

    def disc(self, cx, cy, r, light=255, cut=False, ry=None):
        pts = [(cx + r * math.cos(t), cy + (ry or r) * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 72)]
        return self.cut(pts) if cut else self.add(pts, light)


def i_burn():
    i = Ico()
    i.add(bez((52, 0), ((58, 18), (84, 30), (86, 60)), ((87, 84), (70, 100), (50, 100)), ((28, 100), (13, 84), (14, 62)), ((15, 46), (24, 40), (27, 26)),
              ((34, 32), (37, 38), (38, 46)), ((48, 36), (54, 20), (52, 0))))
    i.tone(bez((53, 42), ((58, 54), (71, 60), (71, 76)), ((71, 90), (62, 97), (50, 97)), ((37, 97), (29, 89), (29, 77)), ((29, 68), (34, 64), (36, 57)),
               ((41, 61), (42, 64), (44, 67)), ((50, 61), (54, 53), (53, 42))), 150)
    return i


def heart(k=1.0, cx=50, cy=52):
    q = bez((50, 96), ((20, 72), (2, 55), (2, 32)), ((2, 14), (15, 4), (28, 4)), ((38, 4), (46, 10), (50, 19)), ((54, 10), (62, 4), (72, 4)), ((85, 4), (98, 14), (98, 32)), ((98, 55), (80, 72), (50, 96)))
    return [(cx + (x - 50) * k, cy + (y - 50) * k) for x, y in q]


def i_heal():
    i = Ico().add(heart()).tone(heart(.8, 50, 51), 210)
    return i.cut(rect(42, 24, 58, 72)).cut(rect(26, 40, 74, 56))


def card(cx, cy, w, h, deg):
    return turn(rect(cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2), deg, cx, cy)


def i_draw():
    i = Ico()
    for cx, cy, d, l in ((28, 58, -20, 150), (50, 50, 0, 195)):
        i.line(card(cx, cy, 42, 62, d) + [card(cx, cy, 42, 62, d)[0]], 7, 255, True) if d == 0 else None
        i.add(card(cx, cy, 42, 62, d), l)
    i.line(card(72, 56, 42, 62, 18) + [card(72, 56, 42, 62, 18)[0]], 7, 255, True)
    i.add(card(72, 56, 42, 62, 18), 255)
    up = [(72, 33), (87, 52), (78, 52), (78, 76), (66, 76), (66, 52), (57, 52)]
    return i.cut(turn(up, 18, 72, 56))


def i_destroy():
    i = Ico()
    i.add([(12, 8), (58, 2), (46, 28), (58, 44), (36, 62), (42, 92), (20, 96)])
    i.add([(70, 4), (92, 12), (84, 98), (54, 94), (50, 68), (70, 50), (60, 30)], 190)
    for x, y, r, d in ((4, 30, 5, 10), (2, 66, 4, 40), (98, 44, 5, 20), (97, 82, 4, 60), (64, 104, 4, 15)):
        i.add(star(x, y, r, r * .45, 3, d))
    return i


def sword(up=True):
    pts = [(50, -2), (60, 12), (58, 62), (76, 62), (76, 72), (57, 72), (57, 90), (63, 96), (50, 102), (37, 96), (43, 90), (43, 72), (24, 72), (24, 62), (42, 62), (40, 12)]
    return pts if up else [(x, 100 - y) for x, y in pts]


def chevrons(i, x, up, light):
    for y in (26, 46, 66):
        p = [(x - 11, y + 8), (x, y - 5), (x + 11, y + 8), (x + 11, y + 17), (x, y + 4), (x - 11, y + 17)]
        i.add(p if up else [(a, 100 - b) for a, b in p], light)


def i_atkup():
    i = Ico()
    chevrons(i, 11, True, 190)
    chevrons(i, 89, True, 190)
    return i.add(sword()).tone([(50, 0), (59, 13), (57, 61), (50, 61)], 175)


def i_atkdown():
    i = Ico()
    chevrons(i, 11, False, 190)
    chevrons(i, 89, False, 190)
    i.add(sword(False)).tone([(50, 100), (59, 87), (57, 39), (50, 39)], 175)
    return i.cut([(34, 58), (47, 64), (53, 56), (66, 62), (66, 68), (54, 63), (48, 71), (34, 65)])


def shield_pts(k=1.0):
    q = bez((50, 0), ((62, 9), (78, 13), (92, 13)), ((94, 56), (80, 84), (50, 101)), ((20, 84), (6, 56), (8, 13)), ((22, 13), (38, 9), (50, 0)))
    return [(50 + (x - 50) * k, 50 + (y - 50) * k) for x, y in q]


def i_shield():
    i = Ico().add(shield_pts()).tone(shield_pts(.8), 190)
    q = shield_pts(.8)
    i.tone([p for p in q if p[0] <= 50.5], 235)
    return i.cut(star(50, 46, 21, 9, 4))


def i_summon():
    i = Ico()
    i.add(ring(50, 50, 51)).cut(ring(50, 50, 43))
    i.add(ring(50, 50, 39)).cut(ring(50, 50, 36))
    i.add(star(50, 50, 36, 15, 5))
    return i.tone(star(50, 50, 20, 8, 5), 180)


def i_steal():
    i = Ico()
    i.add(card(66, 52, 46, 66, 14), 180)
    i.line(card(66, 52, 46, 66, 14) + [card(66, 52, 46, 66, 14)[0]], 1, 180)
    arc = [(66 + 40 * math.cos(math.radians(a)), 62 + 40 * math.sin(math.radians(a))) for a in range(-55, -186, -6)]
    i.line(arc, 24, 255, True)
    i.line(arc, 13)
    return i.add([(4, 52), (48, 52), (26, 84)])


def i_curse():
    i = Ico()
    i.add(bez((50, 2), ((80, 2), (94, 22), (94, 44)), ((94, 60), (86, 68), (76, 74)), (76, 90), (24, 90), (24, 74), ((14, 68), (6, 60), (6, 44)), ((6, 22), (20, 2), (50, 2))))
    i.tone(rect(24, 76, 76, 100), 200).add(rect(30, 86, 70, 100), 200)
    for x in (30, 70):
        i.cut(turn(bez((x - 13, 46), ((x - 13, 34), (x + 13, 34), (x + 13, 46)), ((x + 13, 62), (x - 13, 62), (x - 13, 46))), 8 if x < 50 else -8, x, 46))
    i.cut([(50, 58), (57, 71), (43, 71)])
    for x in (40, 50, 60):
        i.cut(rect(x - 1.6, 82, x + 1.6, 101))
    return i


def i_growth():
    i = Ico()
    i.add(bez((46, 102), ((46, 80), (44, 62), (50, 40)), (57, 42), ((53, 62), (55, 80), (56, 102))))
    i.add(bez((50, 56), ((22, 58), (4, 42), (2, 12)), ((32, 12), (50, 28), (50, 56))))
    i.add(bez((53, 44), ((52, 18), (68, 0), (98, -2)), ((98, 28), (82, 46), (53, 44))), 215)
    i.line([(48, 52), (16, 24)], 3.5, cut=True)
    return i.line([(56, 41), (86, 11)], 3.5, cut=True)


def i_gold():
    i = Ico()
    for x, y in ((28, 82), (28, 68), (72, 82)):
        i.disc(x, y, 28, 255, True, 14).disc(x, y, 26, 185, ry=12).disc(x, y - 4, 26, 240, ry=12)
    i.disc(54, 36, 40, 255, True)
    i.disc(54, 36, 36).disc(54, 36, 28, 190)
    return i.cut([(54, 16), (66, 36), (54, 56), (42, 36)])


def i_spell():
    i = Ico()
    i.add(star(44, 54, 48, 12, 4)).tone(star(44, 54, 26, 9, 4), 190)
    i.add(star(84, 18, 20, 5, 4))
    return i.add(star(84, 88, 15, 4, 4), 215)


def i_trap():
    i = Ico()
    for s in (1, -1):
        arc = [(50 + 46 * math.cos(math.radians(a)), 50 + s * 40 * math.sin(math.radians(a))) for a in range(12, 169, 6)]
        i.line(arc, 11, 225 if s > 0 else 255)
        for a in range(24, 157, 22):
            c, d = math.cos(math.radians(a)), s * math.sin(math.radians(a))
            x, y = 50 + 43 * c, 50 + 37 * d
            i.add([(x - 8, y), (x + 8, y), (50 + 24 * c, 50 + 11 * d)], 225 if s > 0 else 255)
    return i.disc(2, 50, 8).disc(98, 50, 8)


def i_flip():
    i = Ico().add(card(50, 50, 40, 60, 0), 255)
    i.tone([(30, 80), (70, 20), (70, 80)], 165)
    for s in (0, 180):
        arc = [(50 + 47 * math.cos(math.radians(a + s)), 50 + 47 * math.sin(math.radians(a + s))) for a in range(-150, -45, 6)]
        i.line(arc, 9)
        i.add(turn([(80, 2), (92, 30), (62, 24)], s))
    return i


def i_banish():
    s = CELL * KS
    y, x = np.mgrid[0:s, 0:s]
    k = s / (100 + 2 * Ico.M)
    dx, dy = x / k - Ico.M - 50, y / k - Ico.M - 50
    r, t = np.hypot(dx, dy), np.arctan2(dy, dx)
    arms = np.cos(3 * (t - 2.1 * np.log(np.maximum(r, 1) / 8)))
    body = (arms > .05 - .3 * (r < 16)) & (r < 51 - 5 * np.sin(3 * t)) & (r > 9)
    i = Ico()
    i.a = Image.fromarray((body * 255).astype("uint8"))
    i.l = Image.fromarray(np.clip(255 - r * 1.7, 150, 255).astype("uint8"))
    return i.disc(50, 50, 7)


def i_control():
    i = Ico()
    eye = bez((0, 56), ((22, 22), (78, 22), (100, 56)), ((78, 90), (22, 90), (0, 56)))
    i.add(eye).cut([(50 + (x - 50) * .82, 56 + (y - 56) * .72) for x, y in eye])
    i.disc(50, 56, 20).disc(50, 56, 9, cut=True).disc(57, 49, 4)
    for a in (-35, 0, 35):
        i.add(turn([(46, 20), (50, -2), (54, 20)], a, 50, 62), 215)
    return i


def i_lock():
    i = Ico()
    i.line([(26, 52), (26, 30)] + [(50 + 24 * math.cos(math.radians(a)), 30 + 26 * math.sin(math.radians(a))) for a in range(180, 361, 10)] + [(74, 52)], 12)
    i.add(bez((12, 46), (88, 46), (88, 90), ((88, 98), (84, 100), (78, 100)), (22, 100), ((16, 100), (12, 98), (12, 90)))).tone(rect(12, 78, 88, 101), 190)
    return i.disc(50, 66, 8, cut=True).cut([(46, 68), (54, 68), (57, 88), (43, 88)])


def i_rage():
    i = Ico()
    for m in (0, 1):
        f = (lambda q: [(100 - x, y) for x, y in q]) if m else (lambda q: q)
        i.add(f(bez((30, 34), ((14, 30), (4, 18), (6, -2)), ((14, 10), (28, 14), (44, 18)))), 255)
    i.add([(24, 24), (50, 16), (76, 24), (88, 48), (78, 78), (62, 100), (38, 100), (22, 78), (12, 48)])
    i.tone([(38, 100), (30, 84), (70, 84), (62, 100)], 190)
    i.cut([(20, 40), (45, 52), (42, 60), (26, 57)]).cut([(80, 40), (55, 52), (58, 60), (74, 57)])
    i.cut([(28, 74), (72, 74), (66, 90), (34, 90)])
    for x in (32, 44, 56, 68):
        i.add([(x - 5.5, 73), (x + 5.5, 73), (x, 83)])
    for x in (39, 50, 61):
        i.add([(x - 5, 91), (x + 5, 91), (x, 82)], 215)
    return i


def i_any():  # nothing recognised: a sealed stone
    i = Ico().add([(50, -2), (92, 24), (92, 76), (50, 102), (8, 76), (8, 24)])
    i.tone([(50, 10), (81, 30), (50, 50)], 200).tone([(81, 30), (81, 70), (50, 50)], 170).tone([(50, 90), (81, 70), (50, 50)], 150)
    return i.cut(star(50, 50, 24, 8, 4))


# the order is the one of DuelScene::Kind
ICONS = [i_burn, i_heal, i_draw, i_destroy, i_atkup, i_atkdown, i_shield, i_summon, i_steal, i_curse, i_growth,
         i_gold, i_spell, i_trap, i_flip, i_banish, i_control, i_lock, i_rage, i_any]
COLS, ROWS = 7, 3


def make_icons():
    """upper half: the icons; lower half: the same shapes grown and filled, for the outline"""
    im = Image.new("RGBA", (COLS * CELL, 2 * ROWS * CELL))
    for n, f in enumerate(ICONS):
        i = f()
        a = i.a.resize((CELL, CELL), Image.LANCZOS)
        l = i.l.filter(ImageFilter.GaussianBlur(KS * .6)).resize((CELL, CELL), Image.LANCZOS)
        # lit from above
        shade = np.asarray(l, float) * np.linspace(1.0, .86, CELL)[:, None]
        x, y = n % COLS * CELL, n // COLS * CELL
        im.paste(white(np.asarray(a, float) / 255, shade), (x, y))
        grown = i.a.filter(ImageFilter.GaussianBlur(KS * 3.2))
        grown = np.clip((np.asarray(grown, float) - 14) / 40, 0, 1)
        o = Image.fromarray((grown * 255).astype("uint8")).resize((CELL, CELL), Image.LANCZOS)
        im.paste(white(np.asarray(o, float) / 255), (x, y + ROWS * CELL))
    im.save(os.path.join(FX, "icons.png"), optimize=True)
    return im


# ------------------------------------------------------------------ magic circles

def runes(d, cx, cy, r, n, size, rng, w):
    for k in range(n):
        a = k / n * 2 * math.pi
        ox, oy = cx + r * math.cos(a), cy + r * math.sin(a)
        u, v = (math.cos(a), math.sin(a)), (-math.sin(a), math.cos(a))
        at = lambda p: (ox + (p[0] * v[0] + p[1] * u[0]) * size, oy + (p[0] * v[1] + p[1] * u[1]) * size)
        pts = [(-.45, -.5), (.45, -.5), (-.45, .5), (.45, .5), (0, -.5), (0, .5), (-.45, 0), (.45, 0), (0, 0)]
        spine = rng.integers(0, 3)
        d.line([at(p) for p in ([(-.45, -.5), (-.45, .5)], [(0, -.5), (0, .5)], [(.45, -.5), (.45, .5)])[spine]], fill=255, width=w)
        for _ in range(3):
            i, j = rng.choice(len(pts), 2, replace=False)
            d.line([at(pts[i]), at(pts[j])], fill=255, width=w)


def circle_pic(kind):
    n, s = 512, 2
    N = n * s
    c = N / 2
    im = Image.new("L", (N, N), 0)
    d = ImageDraw.Draw(im)
    rng = np.random.default_rng({"tribute": 3, "fusion": 8, "ritual": 5, "power": 11}[kind])

    def ell(r, w):
        d.ellipse([c - r * c, c - r * c, c + r * c, c + r * c], outline=255, width=round(w * s))

    def pol(m, r, rot, w, skip=1):
        p = [(c + r * c * math.cos(math.radians(rot + i * 360 * skip / m)), c + r * c * math.sin(math.radians(rot + i * 360 * skip / m))) for i in range(m + 1)]
        d.line(p + [p[1]], fill=255, width=round(w * s), joint="curve")
    if kind == "tribute":
        ell(.94, 5), ell(.76, 3), ell(.72, 1.5)
        runes(d, c, c, .85 * c, 28, .1 * c, rng, 3 * s)
        pol(3, .72, -90, 4), pol(3, .72, 90, 2)
        ell(.36, 3)
        eye = [(c + (x - 50) * c * .0056, c + (y - 56) * c * .0056) for x, y in bez((0, 56), ((22, 22), (78, 22), (100, 56)), ((78, 90), (22, 90), (0, 56)))]
        d.line(eye + [eye[0]], fill=255, width=4 * s)
        d.ellipse([c - .1 * c, c - .1 * c, c + .1 * c, c + .1 * c], fill=255)
        for i in range(24):
            a = i * math.pi / 12
            d.line([(c + .39 * c * math.cos(a), c + .39 * c * math.sin(a)), (c + (.5 if i % 2 else .46) * c * math.cos(a), c + (.5 if i % 2 else .46) * c * math.sin(a))], fill=255, width=3 * s)
    elif kind == "ritual":
        ell(.95, 4), ell(.91, 1.5), ell(.74, 4)
        runes(d, c, c, .825 * c, 36, .085 * c, rng, 3 * s)
        pol(3, .74, -90, 4), pol(3, .74, 90, 4)
        ell(.37, 3), ell(.33, 1.5)
        pol(6, .33, 0, 2.5)
        for i in range(6):
            a = math.radians(-90 + i * 60)
            x, y = c + .74 * c * math.cos(a), c + .74 * c * math.sin(a)
            d.ellipse([x - .1 * c, y - .1 * c, x + .1 * c, y + .1 * c], fill=0, outline=255, width=3 * s)
            d.ellipse([x - .04 * c, y - .04 * c, x + .04 * c, y + .04 * c], fill=255)
    elif kind == "power":
        ell(.8, 5), ell(.74, 2), ell(.44, 3)
        for i in range(16):
            a, w, r = math.radians(i * 22.5), math.radians(5 if i % 2 else 7.5), .9 if i % 2 else .99
            d.polygon([(c + .8 * c * math.cos(a - w), c + .8 * c * math.sin(a - w)), (c + r * c * math.cos(a), c + r * c * math.sin(a)), (c + .8 * c * math.cos(a + w), c + .8 * c * math.sin(a + w))], fill=255)
        pol(8, .74, -90, 4, 3)
        runes(d, c, c, .59 * c, 16, .09 * c, rng, 3 * s)
    line = np.asarray(im.resize((n, n), Image.LANCZOS), float) / 255
    dx, dy, r, t = grid(n)
    if kind == "fusion":  # two streams winding into each other
        arms = np.cos(2 * (t + 3.0 * r ** .6 * 2))
        line = np.clip((arms - .1) * 2.2, 0, 1) * np.clip((.93 - r) * 9, 0, 1) * np.clip(r * 4.5, 0, 1) * (.35 + .65 * noise(n, n, 60, 4, 4))
        fine = np.cos(6 * (t + 2.4 * r)) > .93
        line = np.maximum(line, fine * .55 * (r < .9) * np.clip(r * 3, 0, 1))
        line = np.maximum(line, np.exp(-((r - .93) / .012) ** 2))
        line = np.maximum(line, .8 * np.exp(-((r - .86) / .006) ** 2))
    glow = np.asarray(Image.fromarray((line * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(7)), float) / 255
    return white(np.clip(line + glow * .75, 0, 1) * np.clip((1 - r) * 30, 0, 1))


def make_circles():
    for k in ("tribute", "fusion", "ritual", "power"):
        circle_pic(k).save(os.path.join(FX, f"circle_{k}.png"), optimize=True)


# ------------------------------------------------------------------ hits

def make_hits():
    n = 256
    dx, dy, r, t = grid(n)

    def arc(off, bend, width, length=1.0, sharp=.95):
        """a blade stroke along x, thin at both ends"""
        u = dx / length
        body = np.clip(1 - u * u, 0, 1) ** sharp
        d = np.abs(dy - off - bend * u * u)
        w = width * body + 1e-4
        return np.clip((1 - d / w) * 2.2, 0, 1) * (np.abs(u) < 1)
    claw = np.zeros((n, n))
    for k, (o, w, l) in enumerate(((-.5, .1, .8), (-.02, .14, .97), (.46, .1, .82))):
        claw = np.maximum(claw, arc(o, .16, w, l))
    halo = np.asarray(Image.fromarray((claw * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(9)), float) / 255
    white(np.clip(claw + halo * .7, 0, 1) * np.clip((1 - np.abs(dx)) * 12, 0, 1)).save(os.path.join(FX, "claw.png"), optimize=True)
    # crescent: two circles
    outer, inner = np.hypot(dx, dy - .5), np.hypot(dx, dy - .72)
    cres = np.clip((1.12 - outer) * 14, 0, 1) * np.clip((inner - 1.1) * 14, 0, 1)
    soft = np.asarray(Image.fromarray((np.clip(cres, 0, 1) * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(8)), float) / 255
    white(np.clip(cres + soft * .7, 0, 1) * np.clip((1 - np.abs(dx)) * 4, 0, 1)).save(os.path.join(FX, "crescent.png"), optimize=True)
    # cracks: the mat breaks under a heavy blow
    rng = np.random.default_rng(12)
    im = Image.new("L", (n * 2, n * 2), 0)
    d = ImageDraw.Draw(im)
    for i in range(9):
        a = i / 9 * 2 * math.pi + rng.uniform(-.2, .2)
        x, y, w = n, n, rng.uniform(9, 14)
        length = rng.uniform(.62, .97) * n
        steps = 7
        for s in range(steps):
            a2 = a + rng.uniform(-.55, .55)
            nx, ny = x + math.cos(a2) * length / steps, y + math.sin(a2) * length / steps
            d.line([(x, y), (nx, ny)], fill=255, width=max(1, round(w * (1 - s / steps))))
            if s in (2, 4) and rng.random() < .8:
                b = a2 + rng.choice([-1, 1]) * rng.uniform(.5, 1)
                d.line([(nx, ny), (nx + math.cos(b) * length * .2, ny + math.sin(b) * length * .2)], fill=255, width=max(1, round(w * .45 * (1 - s / steps))))
            x, y = nx, ny
    crack = np.asarray(im.resize((n, n), Image.LANCZOS), float) / 255
    white(np.clip(crack, 0, 1) * np.clip((1 - r) * 4, 0, 1)).save(os.path.join(FX, "crack.png"), optimize=True)
    # a tongue of fire, pointing up
    m = 128
    im = Ico()
    im.add(bez((50, -4), ((60, 24), (82, 44), (80, 70)), ((78, 92), (64, 102), (50, 102)), ((34, 102), (20, 92), (20, 70)), ((20, 48), (42, 28), (50, -4))))
    a = np.asarray(im.a.filter(ImageFilter.GaussianBlur(KS * 5)).resize((m, m), Image.LANCZOS), float) / 255
    white(a * np.linspace(.55, 1, m)[:, None] ** .8).save(os.path.join(FX, "flame.png"), optimize=True)
    im = Ico()
    im.add(bez((50, 0), ((56, 26), (76, 46), (76, 70)), ((76, 88), (64, 100), (50, 100)), ((36, 100), (24, 88), (24, 70)), ((24, 46), (44, 26), (50, 0))), 215)
    im.tone(bez((36, 62), ((34, 80), (44, 90), (54, 90)), ((42, 84), (38, 76), (36, 62))), 255)
    white(np.asarray(im.a.resize((m, m), Image.LANCZOS), float) / 255, np.asarray(im.l.resize((m, m), Image.LANCZOS), float)).save(os.path.join(FX, "drop.png"), optimize=True)
    # lightning, top to bottom
    rng = np.random.default_rng(23)
    im = Image.new("L", (256, 1024), 0)
    d = ImageDraw.Draw(im)
    x, y = 128, 0
    pts = [(x, y)]
    while y < 1024:
        y += rng.uniform(70, 130)
        x = 128 + rng.uniform(-58, 58) * (0.35 if y > 900 else 1)
        pts.append((x, y))
    d.line(pts, fill=255, width=20, joint="curve")
    for i in (2, 4, 6):
        if i < len(pts):
            px, py = pts[i]
            s = 1 if rng.random() < .5 else -1
            d.line([(px, py), (px + s * 46, py + 60), (px + s * 40, py + 120), (px + s * 86, py + 190)], fill=230, width=8, joint="curve")
    core = np.asarray(im.resize((128, 512), Image.LANCZOS), float) / 255
    glow = np.asarray(im.filter(ImageFilter.GaussianBlur(20)).resize((128, 512), Image.LANCZOS), float) / 255
    white(np.clip(core + glow * 1.1, 0, 1)).save(os.path.join(FX, "bolt.png"), optimize=True)
    # pillar of light: soft sides, fading upwards
    y, x = np.mgrid[0:256, 0:128]
    x = (x - 63.5) / 64
    white((np.exp(-(x / .42) ** 2) * .75 + np.exp(-(x / .16) ** 2) * .4) * np.clip(y / 256 * 1.5, 0, 1) ** 1.3 * np.clip((1 - np.abs(x)) * 5, 0, 1)).save(os.path.join(FX, "beam.png"), optimize=True)
    # focus lines: pointed at an empty middle
    n = 512
    dx, dy, r, t = grid(n)
    rng = np.random.default_rng(31)
    lines = np.zeros((n, n))
    for i in range(86):
        a, w, r0 = rng.uniform(0, 2 * math.pi), rng.uniform(.006, .032), rng.uniform(.42, .78)
        dd = np.abs(np.angle(np.exp(1j * (t - a))))
        lines = np.maximum(lines, np.clip(1.4 - dd / (w * np.clip((r - r0) / .3, 0, 1) + 1e-5), 0, 1) * (r > r0))
    white(np.clip(lines, 0, 1)).save(os.path.join(FX, "focus.png"), optimize=True)


# ------------------------------------------------------------------ what each interface draws its own way

GLYPHS = "0123456789+-x%"
GW, GH = 112, 144


def digits(font, skew=0.0, light=(255, 255, 205), grow=8, inner=None, bold=0):
    """row 0: the figures, lit from above; row 1: the same grown, for the edge"""
    s = 2
    w, h = GW * s, GH * s
    for size in range(60, 400, 4):  # as tall as the cell allows
        f = ImageFont.truetype(font, size)
        b = [f.getbbox(c) for c in "0123456789"]
        if max(x[3] - x[1] for x in b) > h - 2 * (grow + 5) * s or max(x[2] - x[0] for x in b) > w - 2 * (grow + 3) * s - abs(skew) * h * .5:
            break
        good = f
    box = [good.getbbox(c) for c in "0123456789"]
    top, bottom = min(b[1] for b in box), max(b[3] for b in box)
    im = Image.new("RGBA", (GW * len(GLYPHS), GH * 2))
    for n, c in enumerate(GLYPHS):
        m = Image.new("L", (w, h), 0)
        b = good.getbbox(c)
        ImageDraw.Draw(m).text(((w - (b[2] - b[0])) / 2 - b[0], (h - (bottom - top)) / 2 - top), c, font=good, fill=255)
        if bold:
            m = m.filter(ImageFilter.MaxFilter(2 * bold + 1))
        if skew:
            m = m.transform((w, h), Image.AFFINE, (1, skew, -skew * h / 2, 0, 1, 0), Image.BICUBIC)
        k = np.linspace(0, 1, h)[:, None]
        tone = np.where(k < .5, light[0] + (light[1] - light[0]) * k * 2, light[1] + (light[2] - light[1]) * (k * 2 - 1))
        tone = np.broadcast_to(tone, (h, w)).copy()
        if inner == "facet":  # hard change of tone in the middle, like cut metal
            tone = np.where(k < .5, 255.0, 200.0) * np.ones((1, w))
        a = np.asarray(m, float) / 255
        cell = white(a, tone).resize((GW, GH), Image.LANCZOS)
        im.paste(cell, (n * GW, 0))
        g = np.asarray(m.filter(ImageFilter.GaussianBlur(grow * s * .55)), float) / 255
        g = np.clip((g - .1) * 6, 0, 1)
        im.paste(white(np.asarray(Image.fromarray((g * 255).astype("uint8")).resize((GW, GH), Image.LANCZOS), float) / 255), (n * GW, GH))
    return im


BW, BH, BS = 1040, 208, 2  # band, supersampling


class Band:
    """The strip of a cut-in, drawn for the human's side: it enters from the left, the tip is at the right.
    The text runs over the middle part, so that one stays calm."""

    def __init__(self, seed):
        self.rng = np.random.default_rng(seed)
        self.w, self.h = BW * BS, BH * BS
        self.y, self.x = np.mgrid[0:self.h, 0:self.w].astype("float32")
        self.y /= BS
        self.x /= BS
        self.im = np.zeros((self.h, self.w, 4), "float32")

    def edge(self, amp, cell, seed, octaves=3):
        """a rough line along x, -amp .. amp"""
        n = noise(self.w, 4, cell * BS, seed, octaves)[1]
        return (n - .5) * 2 * amp

    def put(self, mask, col):
        """mask 0..1, col: hex or (h, w, 3) picture"""
        c = np.array(rgb(col), "float32") if isinstance(col, str) else col
        a = mask * (c[3] / 255 if isinstance(col, str) else 1.0)
        c = c[:3] if isinstance(col, str) else c
        oa = self.im[..., 3]
        na = a + oa * (1 - a)
        self.im[..., :3] = (c * a[..., None] + self.im[..., :3] * (oa * (1 - a))[..., None]) / np.maximum(na, 1e-5)[..., None]
        self.im[..., 3] = na
        return self

    def shape(self, pts):
        m = Image.new("L", (self.w, self.h), 0)
        ImageDraw.Draw(m).polygon([(x * BS, y * BS) for x, y in pts], fill=255)
        return np.asarray(m, "float32") / 255

    def ramp(self, top, bottom, y0=0, y1=BH, mid=None):
        k = np.clip((self.y - y0) / (y1 - y0), 0, 1)[..., None]
        a, b = np.array(rgb(top)[:3], "float32"), np.array(rgb(bottom)[:3], "float32")
        if mid is None:
            return a + (b - a) * k
        m = np.array(rgb(mid)[:3], "float32")
        return np.where(k < .5, a + (m - a) * k * 2, m + (b - m) * (k * 2 - 1))

    def between(self, y0, y1, soft=.6):
        return np.clip((self.y - y0) / soft, 0, 1) * np.clip((y1 - self.y) / soft, 0, 1)

    def done(self):
        a = self.im[..., 3:]
        pre = np.concatenate([self.im[..., :3] * a, a * 255], -1)
        small = [Image.fromarray(np.clip(pre[..., i], 0, 255).astype("uint8")).resize((BW, BH), Image.LANCZOS) for i in range(4)]
        arr = np.stack([np.asarray(s, float) for s in small], -1)
        arr[..., :3] = np.clip(arr[..., :3] / np.maximum(arr[..., 3:] / 255, 1 / 255), 0, 255)
        return Image.fromarray(arr.astype("uint8"), "RGBA")


def band_classic(foe):
    b = Band(1)
    top, mid, low, line, hi = ("#5a1614", "#320a0c", "#160405", "#ff6a4a", "#ffd0b0") if foe else ("#4a3212", "#2a1b0a", "#120b04", "#f2c14e", "#fff0bf")
    tip = np.clip((BW - 40 - b.x - np.abs(b.y - BH / 2) * .5) / 2, 0, 1)
    body = b.between(26, BH - 26) * tip
    b.put(b.between(18, BH - 18, 10) * tip * .55, "#000000")
    b.put(body, b.ramp(top, low, 26, BH - 26, mid))
    grain = noise(b.w, b.h, 900, 3, 5)
    b.put(body * np.clip(grain - .5, 0, 1) * .35, hi)
    for y, w in ((26, 5), (BH - 31, 5)):
        b.put(b.between(y, y + w) * tip, b.ramp(hi, line, y, y + w))
    for y in (37, BH - 39):
        b.put(b.between(y, y + 1.6) * tip * .6, line)
    # a chain of small lozenges along both lines
    for y in (28.5, BH - 28.5):
        d = np.abs((b.x + 12) % 48 - 24) + np.abs(b.y - y) * 1.0
        b.put(np.clip((7.5 - d) * 1.4, 0, 1) * tip, line)
        b.put(np.clip((4.0 - d) * 1.4, 0, 1) * tip, top)
    return b.done()


def band_pharaoh(foe):
    b = Band(2)
    top, mid, low = ("#5c1a22", "#34090f", "#1a0408") if foe else ("#17606e", "#0a3442", "#041a24")
    gold, dark, pale = "#e0b04a", "#7a5418", "#fff0b8"
    tip = np.clip((BW - 30 - b.x - np.abs(b.y - BH / 2) * .9) / 2, 0, 1)
    b.put(b.between(12, BH - 12, 12) * tip * .5, "#000000")
    b.put(b.between(20, BH - 20) * tip, b.ramp(gold, dark, 20, BH - 20))
    for y0, y1 in ((23, 45), (BH - 45, BH - 23)):  # two friezes of cut stone
        b.put(b.between(y0, y1) * tip, b.ramp("#d9b876", "#a87f3c", y0, y1))
        ym = (y0 + y1) / 2
        u = (b.x % 60)
        v = b.y - ym
        eye = (np.abs(v) < 6.5 * np.clip(1 - ((u - 15) / 12) ** 2, 0, 1) ** .6) & ~(np.hypot(u - 15, v) < 2.6) & ~((np.abs(v) < 4.2 * np.clip(1 - ((u - 15) / 9) ** 2, 0, 1) ** .6) & (np.hypot(u - 15, v) > 4.2))
        water = np.abs(v - 3.5 * np.abs(((u - 30) / 5) % 2 - 1) * 2 + 3.5) < 1.5
        ankh = (np.abs(np.hypot(u - 53, (v + 4) * 1.0) - 3.4) < 1.3) | ((np.abs(u - 53) < 1.3) & (v > -1) & (v < 8)) | ((np.abs(v - 1) < 1.3) & (np.abs(u - 53) < 5))
        glyph = np.where(u < 29, eye, np.where(u < 46, water & (u > 31) & (u < 44), ankh))
        b.put(glyph * tip * b.between(y0 + 1, y1 - 1) * .8, "#5a3a10")
    body = b.between(48, BH - 48) * tip
    b.put(body, b.ramp(top, low, 48, BH - 48, mid))
    b.put(body * np.clip(noise(b.w, b.h, 500, 9, 5) - .55, 0, 1) * .5, "#ffb0a0" if foe else "#9af0ea")
    for y in (45, BH - 48):
        b.put(b.between(y, y + 3) * tip, pale)
    # rays from the tip, very faint: the sun behind the text
    a = np.arctan2(b.y - BH / 2, b.x + 60)
    b.put(body * (np.cos(a * 90) > .2) * np.clip(1 - b.x / 900, 0, 1) * .10, pale)
    return b.done()


def band_battle(foe):
    b = Band(3)
    main, deep, accent, hot = ("#ff2f4a", "#7a0420", "#ffffff", "#ffd60a") if foe else ("#2f7dff", "#0b1f8c", "#ffd60a", "#ffffff")
    s = .55  # everything leans the same way
    u = b.x + (b.y - BH / 2) * s
    end = np.clip((BW - 60 - u) / 1.5, 0, 1)
    b.put(b.between(30, BH - 6) * end * .45, "#050a24")
    b.put(b.between(18, BH - 18) * end, accent)
    b.put(b.between(26, BH - 26) * end * np.clip((BW - 82 - u) / 1.5, 0, 1), b.ramp(main, deep, 26, BH - 26))
    body = b.between(26, BH - 26) * np.clip((BW - 82 - u) / 1.5, 0, 1)
    for x0, w, a in ((40, 70, .16), (150, 26, .22), (470, 120, .08), (BW - 390, 40, .05), (BW - 330, 90, .07), (BW - 152, 12, .5), (BW - 128, 46, .85)):
        b.put(body * np.clip((u - x0) / 1.5, 0, 1) * np.clip((x0 + w - u) / 1.5, 0, 1) * a, accent if x0 >= BW - 190 else "#ffffff")
    # halftone, thinning out towards the text
    gx, gy = (b.x + (np.floor(b.y / 9) % 2) * 5) % 10 - 5, b.y % 9 - 4.5
    r = 4.4 * np.clip((b.y - BH * .45) / (BH * .45), 0, 1)
    b.put(body * np.clip(r - np.hypot(gx, gy) + .5, 0, 1) * .35, deep)
    b.put(b.between(12, 15) * end * np.clip((u - 300) / 1.5, 0, 1), hot)
    b.put(b.between(BH - 15, BH - 12) * np.clip((640 - u) / 1.5, 0, 1), hot)
    return b.done()


def band_map(foe):
    b = Band(4)
    seed = 40 if foe else 20
    e0, e1 = 24 + b.edge(8, 46, seed, 4), BH - 24 + b.edge(8, 52, seed + 1, 4)
    tipn = b.edge(16, 30, seed + 2, 4)
    tip = np.clip((BW - 46 - b.x + 16 * np.sin(b.y / 9.0) * .5 + np.interp(b.y, np.linspace(0, BH, b.w), tipn)) / 1.5, 0, 1)
    paper = np.clip((b.y - e0) / 1.2, 0, 1) * np.clip((e1 - b.y) / 1.2, 0, 1) * tip
    sh = np.roll(np.roll(paper, 6 * BS, 0), 3 * BS, 1)
    sh = np.asarray(Image.fromarray((sh * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(7 * BS)), "float32") / 255
    b.put(sh * .55, "#2b1a10")
    c0, c1 = ("#d9a877", "#c48a58") if foe else ("#f2e0b4", "#e0c48c")
    fibre = noise(b.w, b.h, 700, seed + 3, 5) * .6 + np.asarray(Image.fromarray((np.random.default_rng(seed).random((b.h, b.w // 40)) * 255).astype("uint8")).resize((b.w, b.h), Image.BICUBIC), float) / 255 * .4
    col = b.ramp(c0, c1) * (0.86 + .22 * fibre)[..., None]
    b.put(paper, np.clip(col, 0, 255))
    near = np.minimum(np.minimum(b.y - e0, e1 - b.y), (BW - 46 - b.x))
    b.put(paper * np.exp(-np.clip(near, 0, None) / 6) * .75, "#6b3510" if foe else "#94632c")  # burnt rim
    ink = "#8f2612" if foe else "#1b6a5a"
    wob = b.edge(1.6, 26, seed + 5)
    for y, w in ((40, 3.2), (46, 1.2), (BH - 43.2, 3.2), (BH - 47.2, 1.2)):
        b.put(b.between(y + wob, y + w + wob) * paper * (.55 + .45 * fibre) * np.clip((BW - 80 - b.x) / 4, 0, 1), ink)
    # a dotted route with a cross at its end, like on the map
    yy = BH / 2 + 46 * np.sin(b.x / 105.0)
    route = (np.abs(b.y - yy) < 2.4) & ((b.x % 22) < 12) & (b.x > BW - 165) & (b.x < BW - 115)
    b.put(paper * route * .4, ink)
    cx, cy = BW - 96, BH / 2 + 46 * math.sin((BW - 96) / 105.0)
    p, q = (b.x - cx) + (b.y - cy), (b.x - cx) - (b.y - cy)
    b.put(paper * (((np.abs(p) < 4.2) & (np.abs(q) < 20)) | ((np.abs(q) < 4.2) & (np.abs(p) < 20))) * .7, "#8f2612")
    return b.done()


def band_table(foe):
    b = Band(5)
    top, mid, low = ("#a3222a", "#7a1218", "#4c070c") if foe else ("#1d7a4c", "#0e5734", "#063420")
    gold, pale, dark = "#e8bd54", "#fff2c4", "#8a5f16"
    # the tip is a card corner: rounded
    r = 60.0
    cx = BW - 44 - r
    dy = np.maximum(np.abs(b.y - BH / 2) - (BH / 2 - 20 - r), 0)
    dist = np.where(b.x > cx, np.hypot(b.x - cx, dy) - r, np.abs(b.y - BH / 2) - (BH / 2 - 20))
    lay = lambda inset: np.clip((-dist - inset) / .8, 0, 1)
    sh = np.asarray(Image.fromarray((np.roll(lay(0), 6 * BS, 0) * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(6 * BS)), "float32") / 255
    b.put(sh * .5, "#000000")
    b.put(lay(0), pale)
    b.put(lay(3), b.ramp(gold, dark, 20, BH - 20))
    b.put(lay(8), b.ramp(top, low, 26, BH - 26, mid))
    p, q = (b.x + b.y) % 26, (b.x - b.y) % 26  # lattice of a card back
    lat = np.clip(1.2 - np.minimum(np.minimum(p, 26 - p), np.minimum(q, 26 - q)) * .9, 0, 1)
    b.put(lay(16) * lat * .16, pale)
    b.put(lay(13) - lay(15), gold)
    return b.done()


def band_manga(foe):
    b = Band(6)
    seed = 70 if foe else 60
    e0, e1 = 26 + b.edge(9, 60, seed, 4) + b.edge(3, 7, seed + 1, 2), BH - 28 + b.edge(9, 70, seed + 2, 4) + b.edge(3, 7, seed + 3, 2)
    streak = np.asarray(Image.fromarray((np.random.default_rng(seed).random((b.h // 3, 26)) * 255).astype("uint8")).resize((b.w, b.h), Image.BICUBIC), "float32") / 255
    end = BW - 150 + 110 * streak
    tip = np.clip((end - b.x) / 2, 0, 1)
    ink = np.clip((b.y - e0) / .8, 0, 1) * np.clip((e1 - b.y) / .8, 0, 1) * tip
    dry = np.clip((streak - .76) * 9, 0, 1) * np.clip((b.x - BW + 420) / 380, 0, 1)
    if foe:
        b.put(np.clip((b.y - e0 + 8) / .8, 0, 1) * np.clip((e1 - 2 - b.y) / .8, 0, 1) * np.clip((end + 14 - b.x) / 2, 0, 1), "#e0002b")
        b.put(ink * (1 - dry), "#0c0c0c")
        body = ink * (1 - dry)
        lines, a = "#ffffff", .2
    else:
        b.put(np.clip((b.y - e0 + 7) / .8, 0, 1) * np.clip((e1 + 7 - b.y) / .8, 0, 1) * np.clip((end + 16 - b.x) / 2, 0, 1), "#0c0c0c")
        b.put(ink, "#ffffff")
        body = ink
        lines, a = "#0c0c0c", .55
    rng = np.random.default_rng(seed + 9)
    for _ in range(46):  # speed lines: from both rims, never across the text
        side = rng.random() < .5
        y = (rng.uniform(30, 52) if side else rng.uniform(BH - 54, BH - 32))
        x0, ln, w = rng.uniform(-60, BW - 200), rng.uniform(140, 520), rng.uniform(.8, 2.6)
        k = np.clip((b.x - x0) / ln, 0, 1)
        b.put(body * np.clip(w * (1 - k) - np.abs(b.y - y) + .4, 0, 1) * (b.x > x0) * a, lines)
    return b.done()


BANDS = {"classic": band_classic, "pharaoh": band_pharaoh, "battle": band_battle, "map": band_map, "table": band_table, "manga": band_manga}


def gem(kind):
    p = Pic(64, 64)
    # rim, dark, body light / dark, facet
    rim, body, low, hi = {
        "classic": ("#fff0bf", "#48c8ff", "#0f5fb4", "#ffffff"),
        "pharaoh": ("#ffe08a", "#2fd6c8", "#0b6a72", "#e8fffb"),
        "battle": ("#ffffff", "#ffd60a", "#e08a00", "#fffbe0"),
        "map": ("#5a2410", "#c8341c", "#7a1408", "#ffb49c"),
        "table": ("#fff2c4", "#e8303c", "#8a0a18", "#ffd0d0"),
        "manga": ("#ffffff", "#e0002b", "#8a0018", "#ffffff"),
    }[kind]
    d = lambda k: [(32, 32 - 30 * k), (32 + 25 * k, 32), (32, 32 + 30 * k), (32 - 25 * k, 32)]
    if kind == "map":  # a drop of sealing wax
        p.oval(3, 3, 61, 61, rim).oval(7, 7, 57, 57, [body, low]).oval(17, 17, 47, 47, low).oval(19, 20, 47, 48, body)
        return p.poly([(32, 21), (42, 33), (32, 45), (22, 33)], hi).done()
    p.poly(d(1.03), "#101010").poly(d(.92), rim).poly(d(.7), [body, low])
    p.poly([(32, 32 - 21), (32 + 17.5, 32), (32, 32)], hi + "66").poly([(32, 11), (14.5, 32), (32, 32)], hi + "c0")
    p.poly([(32, 53), (14.5, 32), (32, 32)], low + "50")
    return p.done()


# How good is a sigil or a modifier? The more corners, the stronger: C a triangle, B a square on its tip, A a pentagon,
# S a hexagon; and the colours of the lobby (app/src/styles/tiers.css). A harmful one keeps its corners and is red.
TIER_BODY = ["#a9b8ca", "#1f9dff", "#b13dff", "#ffa516"]
HARM_BODY = "#f0202f"


def tier_gem(tier, harm, size):
    n, ss = 3 + tier, 8
    s = size * ss
    im = Image.new("RGBA", (s, s))
    d = ImageDraw.Draw(im)
    unit = [(math.sin(2 * math.pi * i / n), -math.cos(2 * math.pi * i / n)) for i in range(n)]
    xs, ys = [x for x, _ in unit], [y for _, y in unit]
    k = [.99, .97, .985, .985][tier] * s / max(max(xs) - min(xs), max(ys) - min(ys))
    cy = s / 2 - k * (max(ys) + min(ys)) / 2  # a triangle or pentagon sits lower than its middle
    body = np.array(rgb(HARM_BODY if harm else TIER_BODY[tier])[:3], float)
    mix = lambda c, to, a: tuple(int(v) for v in c * (1 - a) + np.array(to, float) * a) + (255,)
    # width of the dark edge and of the light rim: the same for every shape, measured across the sides
    apothem = math.cos(math.pi / n)
    shape = lambda inset: [(s / 2 + x * (k - inset * s / apothem), cy + y * (k - inset * s / apothem)) for x, y in unit]
    d.polygon(shape(0), fill=(8, 10, 24, 255))
    d.polygon(shape(.055), fill=mix(body, (255, 255, 255), .82))
    girdle = shape(.125)
    table = [(s / 2 + (x - s / 2) * .5, cy + (y - cy) * .5) for x, y in girdle]
    for i in range(n):  # the sides of the cut, lit from the upper left
        j = (i + 1) % n
        mx, my = (unit[i][0] + unit[j][0]) / 2, (unit[i][1] + unit[j][1]) / 2
        light = (-.55 * mx - .83 * my) / math.hypot(mx, my)
        d.polygon([girdle[i], girdle[j], table[j], table[i]], fill=mix(body, (255, 255, 255), .5 * light) if light > 0 else mix(body, body * .28, -.75 * light))
    d.polygon(table, fill=mix(body, (255, 255, 255), .28))
    glint = Image.new("L", (s, s), 0)
    ImageDraw.Draw(glint).polygon(table, fill=255)
    y, x = np.mgrid[0:s, 0:s]
    side = (x - s / 2) * .7 + (y - cy) < 0
    im.paste(Image.new("RGBA", (s, s), mix(body, (255, 255, 255), .72)), (0, 0), Image.fromarray((np.asarray(glint) * side).astype("uint8")))
    return im.resize((size, size), Image.LANCZOS)


def more(n, size):
    """"+3": that many modifiers more than the gems on the card (white, the game colours it)"""
    ss = 4
    s = size * ss
    f = ImageFont.truetype(os.path.join(DUEL_FONTS, "SairaCondensed.ttf"), round(s * .8))
    im = Image.new("RGBA", (s, s))
    ImageDraw.Draw(im).text((s / 2, s / 2), f"+{n}", font=f, anchor="mm", fill=(255, 255, 255, 255), stroke_width=round(s * .085), stroke_fill=(8, 10, 24, 255))
    return im.resize((size, size), Image.LANCZOS)


def tier_strip(size, rest=False):
    """C, B, A, S and the same four as harmful ones; rest: then +2 to +9, for a card with more of them than it can show"""
    strip = Image.new("RGBA", ((16 if rest else 8) * size, size))
    for i in range(8):
        strip.paste(tier_gem(i % 4, i > 3, size), (i * size, 0))
        if rest:
            strip.paste(more(i + 2, size), ((i + 8) * size, 0))
    return strip


DIGIT_STYLE = {
    "classic": dict(font=os.path.join(DUEL_FONTS, "Philosopher.ttf"), light=(255, 255, 196)),
    "pharaoh": dict(font=os.path.join(DUEL_FONTS, "Philosopher.ttf"), light=(255, 246, 180), inner="facet"),
    "battle": dict(font=os.path.join(DUEL_FONTS, "SairaCondensed.ttf"), skew=.22, inner="facet"),
    "map": dict(font=os.path.join(DUEL_FONTS, "Phudu.ttf"), light=(255, 240, 225)),
    "table": dict(font=os.path.join(DUEL_FONTS, "CormorantSC.ttf"), light=(255, 255, 190), bold=2),
    "manga": dict(font=os.path.join(DUEL_FONTS, "DelaGothicOne.ttf"), skew=.12, light=(255, 255, 255)),
}


def make_look(name):
    if name == "classic":
        path = lambda pic: os.path.join(FX, pic + ".png")
    else:
        path = lambda pic: os.path.join(SKINS, "Goat_" + name, "duel", f"fx_{pic}.png")
    for foe in (False, True):
        BANDS[name](foe).save(path("band_foe" if foe else "band"), optimize=True)
    gem(name).save(path("gem"), optimize=True)
    if name == "battle":
        tier_strip(64, rest=True).save(path("gem_tier"), optimize=True)
        tier_strip(96).save(os.path.join(ROOT, "app", "public", "ui", "gems.png"), optimize=True)  # the same ones in the lobby
    st = dict(DIGIT_STYLE[name])
    digits(st.pop("font"), **st).save(path("digits"), optimize=True)


PARTS = {"icons": make_icons, "circles": make_circles, "hits": make_hits}


def build(part):
    if part in PARTS:
        PARTS[part]()
    else:
        make_look(part)
    return part


if __name__ == "__main__":
    os.makedirs(FX, exist_ok=True)
    todo = sys.argv[1:] or [*PARTS, *BANDS]
    with ProcessPoolExecutor(min(5, len(todo))) as pool:
        for part in pool.map(build, todo):
            print("done", part)
