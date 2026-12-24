#!/usr/bin/env python3
"""The coin that is tossed before a duel (gframe/duel_scene.cpp, CoinToss), one for every interface, and the die.

    python tools/make_coins.py [classic pharaoh battle map table manga]

Writes coin_heads.png, coin_tails.png and coin_edge.png to assets/fx (classic) and, with the prefix fx_, to
assets/skin/Goat_<name>/duel. Heads ("ngửa") carries the colour of the player's side, tails ("úp") the opponent's.
The edge is a disc whose light depends on x alone: the engine squashes and stacks it to show the rim of a turning coin.

dice.png holds the faces 1 to 6 of the die in a row (and two empty cells), the player's above, the opponent's below; the engine puts them
on a cube. An interface without a die of its own uses the classic one.
"""
import math
import os
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

from make_duel_skins import ROOT, SKINS, eye, noise, rgb

N, SS = 256, 4
PX = N * SS
C = N / 2
RIM = 124
GOLD = ("#5e370c", "#d49a37", "#fff3bd")
BRONZE = ("#4a2510", "#b9793a", "#ffe0a8")
STEEL = ("#3a4767", "#b4c4e2", "#ffffff")
WHITE = ("#8c8778", "#efe9d8", "#ffffff")


def mask(draw):
    m = Image.new("L", (PX, PX), 0)
    draw(ImageDraw.Draw(m))
    return m


def at(pts):
    return [((C + x) * SS, (C + y) * SS) for x, y in pts]


def oval(cx, cy, r):
    return [(C + cx - r) * SS, (C + cy - r) * SS, (C + cx + r) * SS, (C + cy + r) * SS]


def poly(*shapes):
    return mask(lambda d: [d.polygon(at(s), fill=255) for s in shapes])


def disc(r, inner=0, cx=0, cy=0):
    def go(d):
        d.ellipse(oval(cx, cy, r), fill=255)
        if inner:
            d.ellipse(oval(cx, cy, inner), fill=0)
    return mask(go)


def lines(width, *paths):
    def go(d):
        for p in paths:
            q = at(p)
            d.line(q, fill=255, width=round(width * SS), joint="curve")
            for x, y in (q[0], q[-1]):
                w = width * SS / 2
                d.ellipse([x - w, y - w, x + w, y + w], fill=255)
    return mask(go)


def pole(r, a):
    return r * math.cos(math.radians(a)), r * math.sin(math.radians(a))


def star(n, r0, r1, turn=-90):
    return [pole(r0 if i % 2 == 0 else r1, turn + i * 180 / n) for i in range(2 * n)]


def grid():
    y, x = np.mgrid[0:PX, 0:PX]
    return x / SS - C, y / SS - C


def ramp(k, *stops):
    cols = np.array([rgb(c)[:3] for c in stops], float)
    pos = np.linspace(0, 1, len(stops))
    return np.stack([np.interp(k, pos, cols[:, i]) for i in range(3)], -1)


def both(*masks):
    out = masks[0]
    for m in masks[1:]:
        out = ImageChops.lighter(out, m)
    return out


class Coin:
    def __init__(self):
        self.im = Image.new("RGB", (PX, PX))

    def fill(self, m, col, alpha=1.0, blur=0):
        if blur:
            m = m.filter(ImageFilter.GaussianBlur(blur * SS))
        if alpha < 1:
            m = m.point(lambda v: int(v * alpha))
        src = Image.new("RGB", self.im.size, rgb(col)[:3]) if isinstance(col, str) else Image.fromarray(np.clip(col, 0, 255).astype("uint8"))
        self.im.paste(src, (0, 0), m)
        return self

    def metal(self, m, stops, bevel=2.0, shadow=.6):
        """raised metal, lit from the top left"""
        if shadow:
            self.fill(ImageChops.offset(m, SS, 3 * SS), "#000000", shadow, 3)
        h = np.asarray(m.filter(ImageFilter.GaussianBlur(bevel * SS)), float) / 255
        gy, gx = np.gradient(h)
        lit = np.clip(.52 - (gx + gy) * bevel * SS * 1.15, 0, 1)
        x, y = grid()
        lit += .13 * np.sin((y * .045 + x * .03) * math.pi) - .0012 * (x + y)
        return self.fill(m, ramp(np.clip(lit, 0, 1), *stops))

    def field(self, r, dark, light, seed=1):
        """the sunk middle, with a soft shadow of the rim on it"""
        x, y = grid()
        k = np.clip(1.05 - np.hypot(x + 14, y + 20) / (r * 1.25), 0, 1) + (np.asarray(speckle(seed), float) / 255 - .5) * .16
        self.fill(disc(r), ramp(np.clip(k, 0, 1), dark, light))
        ring = ImageChops.subtract(disc(r), ImageChops.offset(disc(r - 1), 3 * SS, 5 * SS))
        return self.fill(ImageChops.multiply(ring.filter(ImageFilter.GaussianBlur(4 * SS)), disc(r)), "#000000", .6)

    def done(self):
        a = disc(RIM)
        im = self.im.convert("RGBA")
        im.putalpha(a)
        k = np.asarray(im, float)
        pre = Image.fromarray(np.concatenate([k[..., :3] * k[..., 3:] / 255, k[..., 3:]], -1).astype("uint8"), "RGBA").resize((N, N), Image.LANCZOS)
        k = np.asarray(pre, float)
        return Image.fromarray(np.concatenate([np.clip(k[..., :3] / (np.maximum(k[..., 3:], 1) / 255), 0, 255), k[..., 3:]], -1).astype("uint8"), "RGBA")


def speckle(seed):
    n = noise(PX // 4, PX // 4, 20, seed, 3)
    return Image.fromarray((n * 255).astype("uint8")).resize((PX, PX), Image.BICUBIC)


def coin_of(metal, dark, light, seed, beads=44):
    c = Coin()
    c.metal(disc(RIM + 1), metal, 3.5, 0)
    c.fill(disc(103), "#000000", .5, 1.5)
    c.field(100, dark, light, seed)
    if beads:
        dots = mask(lambda d: [d.ellipse(oval(*pole(112, i * 360 / beads), 3.3), fill=255) for i in range(beads)])
        c.metal(dots, metal, 1.4, .55)
    return c


def spiral(c, turns, w0, w1, r0, r1, arms=2):
    """arms of a brush running outwards"""
    x, y = grid()
    r, t = np.hypot(x, y) + 1e-3, np.arctan2(y, x)
    ph = np.mod((t + turns * np.log(r / 14)) * arms / (2 * math.pi), 1)
    w = np.interp(r, [r0, r1], [w0, w1])
    d = (w / 2 - np.abs(ph - .5)) * r * (2 * math.pi / arms) * .45
    return ImageChops.multiply(Image.fromarray((np.clip(d + .5, 0, 1) * 255).astype("uint8")), disc(r1))


# ------------------------------------------------------------------ the coins

def classic(tails):
    if tails:  # the swirl of the classic card back
        c = coin_of(GOLD, "#200604", "#8c3416", 3)
        c.metal(ImageChops.lighter(spiral(c, 1.7, .3, .42, 10, 92), disc(15)), GOLD, 1.8, .7)
        return c.fill(disc(7), "#2a0a06")
    c = coin_of(GOLD, "#0a1238", "#3a62c4", 2)  # an eye in a pyramid standing on its tip
    rays = poly(*[[pole(60, a - 2.4), pole(95, a), pole(60, a + 2.4)] for a in range(0, 360, 15)])
    c.metal(rays, GOLD, 1.0, .4)
    tri = lambda k, dy=0: [(-68 * k, -46 * k + dy), (68 * k, -46 * k + dy), (0, 76 * k + dy)]
    c.fill(poly(tri(1.12, 1)), "#0a1238", .9)
    c.metal(poly(tri(1)), GOLD, 3, .7)
    c.fill(poly(tri(.8, -1)), "#7a4a12", .55)
    c.metal(ImageChops.subtract(poly(tri(.84, -1)), poly(tri(.77, -1))), GOLD, 1.2, .3)
    e = mask(lambda d: eye(d, SS, C, C - 14, 31, 255, 6))
    return c.metal(e, ("#1a0a04", "#3a1a08", "#8a5a24"), 1.2, 0)


def pharaoh(tails):
    if tails:  # ankh on carnelian
        c = coin_of(GOLD, "#4a0c08", "#d0482a", 5, 0)
        body = both(ImageChops.subtract(mask(lambda d: d.ellipse([(C - 26) * SS, (C - 78) * SS, (C + 26) * SS, (C - 8) * SS], fill=255)), mask(lambda d: d.ellipse([(C - 12) * SS, (C - 63) * SS, (C + 12) * SS, (C - 21) * SS], fill=255))),
                    poly([(-9, -14), (9, -14), (15, 78), (-15, 78)], [(-58, -13), (-10, -7), (-10, 11), (-58, 17)], [(58, -13), (10, -7), (10, 11), (58, 17)]))
        c.metal(body, GOLD, 2.6, .7)
    else:  # the eye of Horus before the sun
        c = coin_of(GOLD, "#043038", "#1fa6a6", 4, 0)
        c.metal(poly(*[[pole(66, a - 3.6), pole(97, a), pole(66, a + 3.6)] for a in np.arange(0, 360, 18)]), GOLD, 1.2, .4)
        c.metal(disc(70, 64), GOLD, 1.6, .5)
        c.metal(mask(lambda d: eye(d, SS, C, C - 3, 47, 255, 9)), GOLD, 2.2, .7)
    # inlaid stones around, like the border of the card back
    for i in range(40):
        a = i * 9
        c.fill(poly([pole(106, a - 3.4), pole(119, a - 3.4), pole(119, a + 3.4), pole(106, a + 3.4)]), ("#1c9aa0", "#c0392b", "#f0dfb0", "#1b4fa0")[i % 4])
    return c


def battle(tails):
    c = coin_of(STEEL, "#4a0414" if tails else "#06164e", "#ff3c50" if tails else "#3a8cff", 7 if tails else 6, 0)
    notch = poly(*[[pole(107, a - 9), pole(120, a - 7), pole(120, a + 7), pole(107, a + 9)] for a in range(0, 360, 60)])
    c.fill(notch, "#0a1230").fill(poly(*[[pole(109, a - 7), pole(118, a - 5.6), pole(118, a + 5.6), pole(109, a + 7)] for a in range(0, 360, 60)]), "#ffd21e")
    hexa = lambda r: [pole(r, 60 * i + 30) for i in range(6)]
    c.metal(ImageChops.subtract(poly(hexa(92)), poly(hexa(83))), ("#8f6200", "#ffce1c", "#fffbd0"), 1.6, .5)
    if tails:  # two crossed blades
        def blade(a):
            r = lambda x, y: (x * math.cos(a) - y * math.sin(a), x * math.sin(a) + y * math.cos(a))
            return [[r(*p) for p in q] for q in ([(-8, 44), (-8, -52), (0, -72), (8, -52), (8, 44)], [(-22, 38), (22, 38), (22, 47), (-22, 47)], [(-5, 47), (5, 47), (5, 68), (-5, 68)])]
        for a in (math.pi / 4, -math.pi / 4):
            c.metal(poly(*blade(a)), STEEL, 1.8, .8)
        return c
    blades = []  # the blade star of the card back
    for i in range(4):
        a = 90 * i + 45
        blades.append([pole(76, a), pole(17, a + 90), (0, 0), pole(29, a - 45)])
    c.metal(poly(*blades), STEEL, 1.7, .8)
    c.metal(disc(21), ("#a87300", "#ffd21e", "#fffbd8"), 2.4, .5)
    return c.fill(disc(11), "#0b1f5c")


def chart(tails):
    c = coin_of(BRONZE, "#4e1206" if tails else "#0c3a38", "#c2502a" if tails else "#3aa094", 9 if tails else 8, 60)
    if tails:  # an anchor
        arc = [(62 * math.sin(math.radians(a)), 6 + 62 * math.cos(math.radians(a))) for a in range(-74, 75, 4)]
        fluke = lambda s: [(s * 76, 6), (s * 45, 18), (s * 68, 38)]
        body = both(disc(17, 8.5, 0, -62), lines(12, [(0, -46), (0, 64)]), lines(9, [(-34, -30), (34, -30)]), lines(12, arc), poly(fluke(1), fluke(-1)))
        return c.metal(body, BRONZE, 2.4, .7)
    c.metal(disc(88, 84), BRONZE, 1.2, .4)  # compass rose
    c.metal(poly(*[[pole(66, a), pole(17, a + 45), (0, 0), pole(17, a - 45)] for a in range(45, 360, 90)]), BRONZE, 1.4, .5)
    for s, col in ((1, "#a83a1e"), (-1, "#fbeecb")):
        c.fill(poly(*[[(0, 0), pole(92, a), pole(25, a + s * 45)] for a in range(0, 360, 90)]), col)
    edge = lines(1.8, *[[pole(25, a - 45), pole(92, a), pole(25, a + 45)] for a in range(0, 360, 90)])
    c.fill(edge, "#3a1c08")
    return c.metal(disc(15), BRONZE, 2.2, .6).fill(disc(6), "#3a1c08")


def casino(tails):
    body = ("#4c0410", "#c01c30", "#ff8f86") if tails else ("#04301f", "#12805a", "#8fe8bc")
    c = Coin()  # a chip: coloured clay with ivory inlays
    c.metal(disc(RIM + 1), body, 3, 0)
    for a in range(0, 360, 45):
        c.metal(poly([pole(98, a - 10), pole(130, a - 10), pole(130, a), pole(130, a + 10), pole(98, a + 10)]), WHITE, 1.2, .3)
        c.fill(poly([(pole(111, a)[0] + p[0], pole(111, a)[1] + p[1]) for p in star(2, 7, 4.4, a)]), body[1])
    c.metal(disc(97), GOLD, 2, .5)
    c.fill(disc(91), "#f8f1dc").metal(disc(86, 84), GOLD, .8, 0)
    c.field(78, body[0], body[1], 10)
    c.metal(disc(79, 76), GOLD, 1, .3)
    if tails:  # spade
        def go(d):
            d.polygon(at([(0, -56), (42, 4), (-42, 4)]), fill=255)
            for s in (-1, 1):
                d.ellipse(oval(s * 21, 7, 23), fill=255)
            d.polygon(at([(-6, 10), (6, 10), (17, 52), (-17, 52)]), fill=255)
        return c.metal(mask(go), GOLD, 2.8, .7)
    crown = both(poly([(-48, 32), (-56, -26), (-27, 0), (0, -46), (27, 0), (56, -26), (48, 32)], [(-48, 37), (48, 37), (48, 48), (-48, 48)]), disc(8, 0, 0, -48), disc(6.5, 0, -56, -29), disc(6.5, 0, 56, -29))
    c.metal(crown, GOLD, 2.4, .7)
    for x in (-24, 0, 24):
        c.fill(poly([(x, 7), (x + 7, 17), (x, 27), (x - 7, 17)]), "#b8182c")
    return c


def ink(tails):
    white, black = "#faf9f5", "#111014"
    c = Coin()
    c.fill(disc(RIM + 1), black).fill(disc(117), white)
    c.fill(poly(*[[pole(108, a - 1.5), pole(118, a - 1.5), pole(118, a + 1.5), pole(108, a + 1.5)] for a in range(0, 360, 10)]), black)
    c.fill(disc(107), black)
    x, y = grid()
    if tails:  # the swirl of the card back
        c.fill(disc(101), black)
        c.fill(spiral(c, 2.1, .34, .46, 14, 99), white)
        return c.fill(disc(24), white).fill(disc(19), black).fill(disc(7), "#e0002b")
    c.fill(disc(101), white)
    s = 8.0  # halftone, denser towards the bottom right
    ux, uy = (x + y) / math.sqrt(2), (x - y) / math.sqrt(2)
    size = np.interp(x + y, [-60, 150], [.2, 4.3])
    dots = np.clip(size - np.hypot(np.mod(ux, s) - s / 2, np.mod(uy, s) - s / 2) + .5, 0, 1)
    c.fill(ImageChops.multiply(Image.fromarray((dots * 255).astype("uint8")), disc(101)), black)
    burst = [pole(94 if i % 4 == 0 else 80 if i % 2 == 0 else 55, i * 11.25 - 90) for i in range(32)]
    c.fill(poly([(x * 1.08, y * 1.08) for x, y in burst]), black).fill(poly(burst), white)
    bang = both(poly([(-16, -58), (16, -58), (8, 16), (-8, 16)]), disc(12, 0, 0, 36))
    return c.fill(ImageChops.offset(bang, 4 * SS, 4 * SS), black).fill(bang, "#e0002b")


def edge_of(metal, ridges, flat=False):
    """the rim: light falls from the left, fine ridges run across it"""
    x, _ = grid()
    a = np.arcsin(np.clip(x / RIM, -1, 1))
    k = np.clip(.12 + .95 * np.cos(a + .55) ** 2, 0, 1)
    if ridges:
        k *= .74 + .26 * (np.sin(a * ridges) > -.2)
    c = Coin()
    c.fill(disc(RIM + 1), ramp((k > .55).astype(float) if flat else k, *metal))
    return c


LOOKS = {
    "classic": (classic, GOLD, 110), "pharaoh": (pharaoh, GOLD, 110), "battle": (battle, STEEL, 40), "map": (chart, BRONZE, 80),
    "table": (casino, ("#3a0c10", "#f2ead4", "#ffffff"), 16), "manga": (ink, ("#111014", "#111014", "#faf9f5"), 26),
}


# ------------------------------------------------------------------ the die

CELL = 128  # pixels of a face in dice.png
PIPS = {1: [(0, 0)], 2: [(-1, -1), (1, 1)], 3: [(-1, -1), (0, 0), (1, 1)], 4: [(-1, -1), (1, -1), (-1, 1), (1, 1)],
        5: [(-1, -1), (1, -1), (0, 0), (-1, 1), (1, 1)], 6: [(-1, -1), (1, -1), (-1, 0), (1, 0), (-1, 1), (1, 1)]}


def block(half, r):
    return mask(lambda d: d.rounded_rectangle([(C - half) * SS, (C - half) * SS, (C + half) * SS, (C + half) * SS], r * SS, fill=255))


def face(value, frame, dark, light, accent, seed):
    """one side: a metal frame around coloured glass, white pips let into it"""
    whole, glass = block(123, 40), block(101, 30)
    c = Coin()
    c.metal(whole, frame, 4, 0)
    c.fill(block(104, 32), "#000000", .55, 1.2)
    x, y = grid()
    k = np.clip(1.08 - np.hypot(x + 30, y + 42) / 185, 0, 1) + (np.asarray(speckle(seed), float) / 255 - .5) * .12
    c.fill(glass, ramp(np.clip(k, 0, 1), dark, light))
    inner = ImageChops.subtract(glass, ImageChops.offset(block(100, 29), 4 * SS, 6 * SS))
    c.fill(ImageChops.multiply(inner.filter(ImageFilter.GaussianBlur(5 * SS)), glass), "#000000", .55)
    c.metal(ImageChops.subtract(block(94, 25), block(90, 22)), accent, .9, .2)
    big = value == 1
    for px, py in PIPS[value]:
        px, py = px * 49, py * (56 if value == 6 else 49)
        r = 34 if big else 24
        c.fill(disc(r + 4, 0, px, py), "#000000", .5, 1.2)
        c.metal(disc(r, 0, px, py), accent if big else WHITE, 2.2, .35)
        if big:
            c.fill(disc(r - 12, 0, px, py), "#000000", .3, 1).metal(disc(r - 14, 0, px, py), WHITE, 1.6, .2)
    im = c.im.convert("RGBA")
    im.putalpha(whole)
    k = np.asarray(im, float)
    pre = Image.fromarray(np.concatenate([k[..., :3] * k[..., 3:] / 255, k[..., 3:]], -1).astype("uint8"), "RGBA").resize((CELL, CELL), Image.LANCZOS)
    k = np.asarray(pre, float)
    out = np.clip(k[..., :3] / (np.maximum(k[..., 3:], 1) / 255), 0, 255)
    out[k[..., 3] < 24] = rgb(frame[1])[:3]  # smaller copies of the picture mix it into the edge
    return Image.fromarray(np.concatenate([out, k[..., 3:]], -1).astype("uint8"), "RGBA")


YELLOW = ("#8f6200", "#ffce1c", "#fffbd0")
DICE = {  # frame, accent, then the dark and the light of the glass: the player's, the opponent's
    "classic": (GOLD, GOLD, (("#0a1238", "#3a62c4"), ("#3a0808", "#c0402c"))),
    "battle": (STEEL, YELLOW, (("#06164e", "#3a8cff"), ("#4a0414", "#ff3c50"))),
}


def dice(name):
    frame, accent, glass = DICE[name]
    sheet = Image.new("RGBA", (8 * CELL, 2 * CELL))  # a power of two: the engine makes smaller copies for the sides seen aslant
    for row, (dark, light) in enumerate(glass):
        for i in range(6):
            sheet.paste(face(i + 1, frame, dark, light, accent, 20 + row), (i * CELL, row * CELL))
    return sheet


def build(name):
    draw, metal, ridges = LOOKS[name]
    path = lambda pic: os.path.join(ROOT, "assets", "fx", pic) if name == "classic" else os.path.join(SKINS, "Goat_" + name, "duel", "fx_" + pic)
    if name in DICE:
        dice(name).save(path("dice.png"), optimize=True)
    draw(False).done().save(path("coin_heads.png"), optimize=True)
    draw(True).done().save(path("coin_tails.png"), optimize=True)
    edge_of(metal, ridges, name == "manga").done().save(path("coin_edge.png"), optimize=True)
    return name


if __name__ == "__main__":
    todo = sys.argv[1:] or list(LOOKS)
    with ProcessPoolExecutor(min(6, len(todo))) as pool:
        for part in pool.map(build, todo):
            print("done", part)
