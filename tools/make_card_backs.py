#!/usr/bin/env python3
"""Card backs of the five themed interfaces (the classic one keeps its own).

    python tools/make_card_backs.py [pharaoh battle map table manga]

Writes assets/skin/Goat_<id>/textures/cover.jpg and cover2.jpg (the engine loads one per player: the same picture)
and app/public/ui/back_<id>.jpg (the lobby). 340x496, drawn SS times larger. The opponent's cards are shown upside
down, so everything but the eye of the Pharaoh back looks the same turned by 180 degrees.
"""
import math
import os
import shutil
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

from make_duel_skins import ROOT, SKINS, eye, noise, rgb

W, H, SS = 340, 496, 4
PW, PH = W * SS, H * SS
CX, CY = W / 2, H / 2


def mask(draw):
    m = Image.new("L", (PW, PH), 0)
    draw(ImageDraw.Draw(m))
    return m


def P(pts):
    return [(x * SS, y * SS) for x, y in pts]


def R(x0, y0, x1, y1):
    return [x0 * SS, y0 * SS, x1 * SS - 1, y1 * SS - 1]


def poly(*shapes):
    return mask(lambda d: [d.polygon(P(s), fill=255) for s in shapes])


def frame(x, y, t, r=0):
    """a border t wide, x / y away from the edges"""
    def go(d):
        d.rounded_rectangle(R(x, y, W - x, H - y), r * SS, fill=255)
        d.rounded_rectangle(R(x + t, y + t, W - x - t, H - y - t), max(0, r - t) * SS, fill=0)
    return mask(go)


def disc(cx, cy, r, inner=0):
    def go(d):
        d.ellipse(R(cx - r, cy - r, cx + r, cy + r), fill=255)
        if inner:
            d.ellipse(R(cx - inner, cy - inner, cx + inner, cy + inner), fill=0)
    return mask(go)


def turn(m):
    """the shape and its copy turned by 180 degrees"""
    return ImageChops.lighter(m, m.rotate(180))


def grid():
    y, x = np.mgrid[0:PH, 0:PW]
    return x / SS - CX, y / SS - CY


def rnd(cell, seed, octaves=4):
    # noise at a quarter of the size: fast, and finer grain is added at the end
    n = noise(PW // 4, PH // 4, cell * SS / 4, seed, octaves)
    return np.asarray(Image.fromarray((n * 255).astype("uint8")).resize((PW, PH), Image.BICUBIC), float) / 255


def ramp(k, *stops):
    """colours along k (0..1)"""
    cols = np.array([rgb(c)[:3] for c in stops], float)
    pos = np.linspace(0, 1, len(stops))
    return np.stack([np.interp(k, pos, cols[:, i]) for i in range(3)], -1)


class Back:
    def __init__(self, arr):
        self.im = Image.fromarray(np.clip(arr, 0, 255).astype("uint8")).convert("RGB")

    def fill(self, m, col, alpha=1.0, blur=0):
        if blur:
            m = m.filter(ImageFilter.GaussianBlur(blur * SS))
        if alpha < 1:
            m = m.point(lambda v: int(v * alpha))
        src = Image.new("RGB", self.im.size, rgb(col)[:3]) if isinstance(col, str) else Image.fromarray(np.clip(col, 0, 255).astype("uint8"))
        self.im.paste(src, (0, 0), m)
        return self

    def shadow(self, m, dx=0, dy=2, blur=3, alpha=.6, col="#000000"):
        return self.fill(ImageChops.offset(m, int(dx * SS), int(dy * SS)), col, alpha, blur)

    def metal(self, m, dark, mid, light, bevel=2.0, shadow=.6):
        """raised metal: lit from the top left"""
        if shadow:
            self.shadow(m, 1, 2, 3, shadow)
        h = np.asarray(m.filter(ImageFilter.GaussianBlur(bevel * SS)), float) / 255
        gy, gx = np.gradient(h)
        lit = np.clip(.5 - (gx + gy) * bevel * SS * 1.1, 0, 1)
        y = np.linspace(0, 1, PH)[:, None]
        sheen = .10 * np.sin((y * 9 + np.linspace(0, 3, PW)[None, :]) * math.pi)
        return self.fill(m, ramp(np.clip(lit + sheen, 0, 1), dark, mid, light))

    def done(self, seed, amount=3.0):
        a = np.asarray(self.im.resize((W, H), Image.LANCZOS), float)
        a += np.random.default_rng(seed).normal(0, amount, a.shape[:2])[..., None]
        return Image.fromarray(np.clip(a, 0, 255).astype("uint8"))


GOLD = ("#6d4312", "#d9a441", "#fff2b4")


def back_pharaoh():
    x, y = grid()
    r = np.hypot(x, y * .8)
    n = rnd(60, 11)
    veins = np.exp(-((np.abs(rnd(85, 5) - .5)) / .012) ** 2)
    b = Back(ramp(np.clip(1 - r / 250 + (n - .5) * .5, 0, 1), "#071430", "#123a7c", "#2f6fc4") + veins[..., None] * np.array([70, 58, 22]))
    # sun rays behind the disc
    t = np.arctan2(y, x)
    rays = ((np.sin(t * 16) > .25) & (r > 88) & (np.hypot(x, y) < 152)).astype(float) * np.clip((152 - np.hypot(x, y)) / 64, 0, 1)
    b.fill(Image.fromarray((rays * 255).astype("uint8")), "#e8b64c", .5)
    # border: gold, coloured inlays, gold
    b.fill(frame(0, 0, 26), "#0a1b3d")
    inlay = ("#1c9aa0", "#c0392b", "#f0dfb0", "#1b4fa0")
    def bars(k):
        def go(d):
            i = 0
            for a in np.arange(26, W - 26, 9.0):
                if i % 4 == k:
                    d.rectangle(R(a + .8, 9.5, a + 8, 18.5), fill=255)
                i += 1
            i = 0
            for a in np.arange(26.5, H - 26, 8.98):
                if i % 4 == k:
                    d.rectangle(R(9.5, a + .8, 18.5, a + 8), fill=255)
                i += 1
        return turn(mask(go))
    for k, c in enumerate(inlay):
        b.fill(bars(k), c)
    b.metal(ImageChops.lighter(frame(0, 0, 8), frame(20, 20, 5)), *GOLD, bevel=1.6)
    # corner pyramids
    def corner(d):
        for px, py in ((25, 25), (W - 25, 25), (25, H - 25), (W - 25, H - 25)):
            sx, sy = (1 if px < CX else -1), (1 if py < CY else -1)
            d.polygon(P([(px, py), (px + 40 * sx, py), (px, py + 40 * sy)]), fill=255)
    b.metal(mask(corner), *GOLD, bevel=2.4)
    def corner_in(d):
        for px, py in ((29, 29), (W - 29, 29), (29, H - 29), (W - 29, H - 29)):
            sx, sy = (1 if px < CX else -1), (1 if py < CY else -1)
            d.polygon(P([(px, py), (px + 22 * sx, py), (px, py + 22 * sy)]), fill=255)
    b.fill(mask(corner_in), "#0f6e78")
    # lotus fans above and below
    def lotus(d):
        for i in range(-3, 4):
            a = math.radians(i * 20)
            tip = (CX + math.sin(a) * 62, 118 - math.cos(a) * 62)
            side = (math.cos(a) * 7.5, math.sin(a) * 7.5)
            mid = (CX + math.sin(a) * 34, 118 - math.cos(a) * 34)
            d.polygon(P([(CX, 118), (mid[0] - side[0], mid[1] - side[1]), tip, (mid[0] + side[0], mid[1] + side[1])]), fill=255)
    b.metal(turn(mask(lotus)), *GOLD, bevel=1.8)
    # the disc and the eye
    b.fill(disc(CX, CY, 96), "#050e22", .55)
    b.fill(disc(CX, CY, 92), ramp(np.clip(1 - np.hypot(x, y) / 96, 0, 1), "#0c2a5e", "#2a6cc0"))
    b.metal(ImageChops.lighter(disc(CX, CY, 100, 91), disc(CX, CY, 84, 81.5)), *GOLD, bevel=2)
    e = mask(lambda d: eye(d, SS, CX - 1, CY - 4, 60, 255, 9.5))
    b.metal(e, *GOLD, bevel=2.2, shadow=.8)
    return b.done(1, 2.5)


def back_battle():
    x, y = grid()
    d1 = (x * .82 + y * .57)          # across the diagonal bands
    n = rnd(40, 3)
    base = ramp(np.clip(.5 - d1 / 420 + (n - .5) * .12, 0, 1), "#081a4e", "#1340a8", "#2a77e8")
    # fine square grid of a screen
    g = ((np.mod(x, 14) < .8) | (np.mod(y, 14) < .8)) * .16
    base = base * (1 - g[..., None]) + np.array([120, 190, 255]) * g[..., None]
    b = Back(base)
    # diagonal bands, the same turned by 180 degrees
    def band(c, w, col, a=1.0):
        m = Image.fromarray(((np.abs(np.abs(d1) - c) < w) * 255).astype("uint8"))
        b.fill(m, col, a)
    m = Image.fromarray(((np.abs(np.abs(d1) - 118) < 30) * 255).astype("uint8"))
    b.shadow(m, 0, 3, 5, .55)
    b.fill(m, ramp(np.clip(.5 + x / 420, 0, 1), "#ffb400", "#ffd91e", "#fff27a"))
    band(142, 3.2, "#0a1536")
    band(94, 3.2, "#0a1536")
    band(158, 4, "#f4f8ff")
    band(80, 2, "#f4f8ff")
    # arrows running along the bands
    d2 = (-x * .57 + y * .82)
    for s in (1, -1):
        u = np.mod(d2 * s, 44)
        chev = (np.abs(d1 * s - 118) < 17) & (np.abs(u - 14 - np.abs(d1 * s - 118) * .75) < 5)
        b.fill(Image.fromarray((chev * 255).astype("uint8")), "#0d2a78", .9)
    # border
    b.fill(frame(0, 0, 13, 0), "#0a1230")
    b.fill(frame(9, 9, 4, 5), "#ffd21e")
    def notch(d):
        for px, py in ((0, 0), (W, 0), (0, H), (W, H)):
            sx, sy = (1 if px < CX else -1), (1 if py < CY else -1)
            d.polygon(P([(px, py), (px + 74 * sx, py), (px + 58 * sx, py + 16 * sy), (px + 16 * sx, py + 16 * sy), (px + 16 * sx, py + 58 * sy), (px, py + 74 * sy)]), fill=255)
    m = mask(notch)
    b.shadow(m, 0, 1, 3, .5)
    b.fill(m, "#ffd21e")
    def notch_in(d):
        for px, py in ((0, 0), (W, 0), (0, H), (W, H)):
            sx, sy = (1 if px < CX else -1), (1 if py < CY else -1)
            d.polygon(P([(px, py), (px + 64 * sx, py), (px + 54 * sx, py + 10 * sy), (px + 10 * sx, py + 10 * sy), (px + 10 * sx, py + 54 * sy), (px, py + 64 * sy)]), fill=255)
    b.fill(mask(notch_in), "#101c46")
    # emblem: a hexagon with a blade star
    hexa = lambda k: [(CX + k * math.cos(math.radians(60 * i + 30)), CY + k * math.sin(math.radians(60 * i + 30))) for i in range(6)]
    b.shadow(poly(hexa(92)), 0, 4, 7, .7)
    b.fill(poly(hexa(92)), "#0a1536")
    b.metal(ImageChops.subtract(poly(hexa(88)), poly(hexa(76))), "#8f6200", "#ffce1c", "#fffbd0", bevel=1.8, shadow=0)
    b.fill(poly(hexa(74)), ramp(np.clip(.5 - y / 160, 0, 1), "#0c2f8c", "#2f86f2"))
    blades = []
    for i in range(4):
        a = math.radians(90 * i + 45)
        tip = (CX + math.cos(a) * 66, CY + math.sin(a) * 66)
        s1 = (CX + math.cos(a + math.pi / 2) * 15, CY + math.sin(a + math.pi / 2) * 15)
        s2 = (CX + math.cos(a - math.pi / 4) * 26, CY + math.sin(a - math.pi / 4) * 26)
        blades.append([tip, s1, (CX, CY), s2])
    b.metal(poly(*blades), "#7e93b8", "#eaf2ff", "#ffffff", bevel=1.6, shadow=.7)
    b.metal(disc(CX, CY, 19), "#a87300", "#ffd21e", "#fffbd8", bevel=2.6, shadow=.5)
    b.fill(disc(CX, CY, 10), "#0b1f5c")
    return b.done(2, 1.6)


def back_map():
    x, y = grid()
    n, fine = rnd(120, 21), rnd(18, 22)
    edge = np.minimum(W / 2 - np.abs(x), H / 2 - np.abs(y))
    k = .62 + (n - .5) * .5 + (fine - .5) * .18
    base = ramp(np.clip(k, 0, 1), "#b78a4e", "#e2c58a", "#f7e7bd")
    burn = np.clip((edge - 3 - 10 * rnd(30, 23)) / 26, 0, 1)[..., None] ** .7
    b = Back(base * (.38 + .62 * burn) + np.array([40, 16, 0]) * (1 - burn) * .3)
    ink, red = "#5a3417", "#a83a1e"
    # contour lines of a land, point symmetric
    f = rnd(110, 31, 3)
    f = (f + f[::-1, ::-1]) / 2
    lines = np.exp(-((np.abs(np.mod(f * 13, 1) - .5)) / .045) ** 2)
    b.fill(Image.fromarray((lines * 255).astype("uint8")), "#9a6b38", .55)
    # a dashed route with crosses
    pts = [(58 + 34 * math.sin(i / 60 * math.pi * 2.2), 58 + i * 2.15) for i in range(61)]
    def route(d):
        for i in range(0, 58, 4):
            d.line(P(pts[i:i + 3]), fill=255, width=int(3.4 * SS), joint="curve")
    b.fill(turn(mask(route)), red, .85)
    def cross(d):
        cx, cy = 270, 104
        for s in (1, -1):
            d.line(P([(cx - 12, cy - 12 * s), (cx + 12, cy + 12 * s)]), fill=255, width=int(6 * SS))
    b.fill(turn(mask(cross)), red, .95)
    # frame
    b.fill(ImageChops.lighter(frame(17, 17, 3.4), frame(24, 24, 1.4)), ink, .92)
    def ticks(d):
        for i, a in enumerate(np.arange(25, W - 25, 14.5)):
            if i % 2 == 0:
                d.rectangle(R(a, 20, a + 14.5, 25), fill=255)
        for i, a in enumerate(np.arange(25, H - 25, 14.87)):
            if i % 2 == 0:
                d.rectangle(R(20, a, 25, a + 14.87), fill=255)
    b.fill(turn(mask(ticks)), ink, .9)
    # compass rose
    b.fill(disc(CX, CY, 122), "#f6e6bb", .72, 6)
    b.fill(ImageChops.lighter(disc(CX, CY, 112, 108), ImageChops.lighter(disc(CX, CY, 104, 102.6), disc(CX, CY, 62, 60))), ink, .95)
    def deg(d):
        for i in range(72):
            a = math.radians(i * 5)
            r0, r1 = (96 if i % 2 == 0 else 100), 104
            d.line(P([(CX + math.cos(a) * r0, CY + math.sin(a) * r0), (CX + math.cos(a) * r1, CY + math.sin(a) * r1)]), fill=255, width=int(1.7 * SS))
    b.fill(mask(deg), ink, .9)
    def star(n, off, long, wide, dark, light):
        half = [[], []]
        for i in range(n):
            a = math.radians(360 / n * i + off)
            tip = (CX + math.cos(a) * long, CY + math.sin(a) * long)
            for j, s in enumerate((1, -1)):
                q = a + s * math.pi / n
                half[j].append([(CX, CY), tip, (CX + math.cos(q) * wide, CY + math.sin(q) * wide)])
        b.fill(poly(*half[0]), dark)
        b.fill(poly(*half[1]), light)
        m = mask(lambda d: [d.line(P(s + s[:1]), fill=255, width=int(1.5 * SS), joint="curve") for h in half for s in h])
        b.fill(m, ink)
    star(8, 22.5, 74, 20, "#8d6234", "#ecd49a")
    star(4, 45, 92, 25, "#7c4a20", "#f3deaa")
    b.shadow(poly([(CX, CY - 132), (CX + 25, CY), (CX, CY + 132), (CX - 25, CY)]), 1, 3, 4, .35, "#3a1c08")
    star(4, 0, 128, 27, red, "#f9ecc4")
    b.metal(disc(CX, CY, 15), "#5e3512", "#c58a34", "#ffe7a6", bevel=2, shadow=.4)
    b.fill(disc(CX, CY, 6), "#4a2510")
    return b.done(3, 3.5)


def back_table():
    x, y = grid()
    r = np.hypot(x / 150, y / 225)
    b = Back(ramp(np.clip(1.05 - r * .8 + (rnd(5, 41, 2) - .5) * .10, 0, 1), "#04301f", "#0c6b45", "#18a06a"))
    # diamond lattice of gold with a small pip in each diamond
    u, v = np.mod(x + y * .72 + 13, 26) - 13, np.mod(x - y * .72 + 13, 26) - 13
    lat = np.minimum(np.abs(u), np.abs(v))
    b.fill(Image.fromarray((np.clip(1.7 - lat, 0, 1) * 255).astype("uint8")), "#d9b45a", .8)
    pu, pv = np.mod(x + y * .72, 26) - 13, np.mod(x - y * .72, 26) - 13
    pip = np.clip(3.8 - np.hypot(pu, pv), 0, 1)
    b.fill(Image.fromarray((pip * 255).astype("uint8")), "#f0d27c", .9)
    # ivory rim of a playing card, gold lines, corner fans
    b.fill(frame(0, 0, 15), "#f6efda")
    b.fill(frame(15, 15, 9), "#063c27")
    b.metal(ImageChops.lighter(frame(15, 15, 3), frame(24, 24, 4)), *GOLD, bevel=1.4, shadow=.4)
    def fans(d):
        for px, py in ((27, 27), (W - 27, 27), (27, H - 27), (W - 27, H - 27)):
            for q in (62, 46, 30):
                d.ellipse(R(px - q, py - q, px + q, py + q), fill=255)
                d.ellipse(R(px - q + 3.4, py - q + 3.4, px + q - 3.4, py + q - 3.4), fill=0)
    inner = mask(lambda d: d.rectangle(R(27, 27, W - 27, H - 27), fill=255))
    quarter = mask(lambda d: [d.pieslice(R(px - 62, py - 62, px + 62, py + 62), 0, 360, fill=255) for px, py in ((27, 27), (W - 27, 27), (27, H - 27), (W - 27, H - 27))])
    b.fill(ImageChops.multiply(quarter, inner), "#0a5638")
    b.metal(ImageChops.multiply(mask(fans), inner), *GOLD, bevel=1.2, shadow=.4)
    # medallion with two spades, head to foot
    def oval(rx, ry):
        return mask(lambda d: d.ellipse(R(CX - rx, CY - ry, CX + rx, CY + ry), fill=255))
    b.shadow(oval(98, 140), 0, 4, 8, .6)
    def petals(d):
        for i in range(28):
            a = math.radians(360 / 28 * i)
            px, py = CX + math.cos(a) * 96, CY + math.sin(a) * 138
            d.ellipse(R(px - 11, py - 11, px + 11, py + 11), fill=255)
    b.metal(ImageChops.lighter(mask(petals), oval(98, 140)), *GOLD, bevel=2, shadow=0)
    b.fill(oval(90, 132), "#f6efda")
    b.fill(oval(85, 127), ramp(np.clip(1.1 - np.hypot(x / 90, y / 135), 0, 1), "#05402a", "#12805a"))
    b.metal(ImageChops.subtract(oval(79, 121), oval(76.5, 118.5)), *GOLD, bevel=1, shadow=0)
    def spade(d):
        cy = CY - 62
        d.polygon(P([(CX, cy - 46), (CX + 33, cy + 2), (CX - 33, cy + 2)]), fill=255)
        for s in (-1, 1):
            d.ellipse(R(CX + s * 17 - 18, cy - 14, CX + s * 17 + 18, cy + 22), fill=255)
        d.polygon(P([(CX - 5, cy + 6), (CX + 5, cy + 6), (CX + 13, cy + 38), (CX - 13, cy + 38)]), fill=255)
    b.metal(turn(mask(spade)), *GOLD, bevel=2.6, shadow=.6)
    b.metal(poly([(CX, CY - 15), (CX + 15, CY), (CX, CY + 15), (CX - 15, CY)]), "#5e0f12", "#c22c2c", "#ff9a86", bevel=2, shadow=.6)
    band = mask(lambda d: [d.rectangle(R(CX - 66, CY - 1.6, CX - 24, CY + 1.6), fill=255), d.rectangle(R(CX + 24, CY - 1.6, CX + 66, CY + 1.6), fill=255)])
    b.metal(band, *GOLD, bevel=.8, shadow=.4)
    return b.done(4, 1.8)


def back_manga():
    x, y = grid()
    r, t = np.hypot(x, y) + 1e-3, np.arctan2(y, x)
    white, black = np.array([250, 249, 245.0]), np.array([17, 16, 20.0])
    # two arms of a brush, thick near the middle, breaking up into dry strokes outside
    n = rnd(26, 51)
    n = (n + n[::-1, ::-1]) / 2
    dry = rnd(5, 52, 2)
    dry = (dry + dry[::-1, ::-1]) / 2
    ph = np.mod((t + 2.55 * np.log(r / 18)) / math.pi + (n - .5) * .16, 1)
    width = np.interp(r, [0, 40, 130, 215, 300], [.62, .56, .5, .42, .3])
    d = (width / 2 - np.abs(ph - .5)) * r * .55
    streak = np.interp(r, [90, 230], [0, 9]) * np.clip(dry - .42, 0, 1) * 3.2
    ink = np.clip(d - streak + .5, 0, 1)
    # halftone in the white arms, denser outside
    s = 7.0
    ux, uy = (x + y) / math.sqrt(2), (x - y) / math.sqrt(2)
    dots = np.hypot(np.mod(ux, s) - s / 2, np.mod(uy, s) - s / 2)
    size = np.interp(r, [70, 260], [.2, 3.5])
    tone = np.clip(size - dots + .5, 0, 1) * .8
    k = np.maximum(ink, tone)[..., None]
    b = Back(white + (black - white) * k)
    # speed lines from the edges
    rng = np.random.default_rng(9)
    wedges = []
    for i in range(46):
        a = rng.uniform(0, math.pi)
        r0, w = rng.uniform(150, 205), rng.uniform(.006, .02)
        wedges.append([(CX + math.cos(a) * r0, CY + math.sin(a) * r0), (CX + math.cos(a - w) * 330, CY + math.sin(a - w) * 330), (CX + math.cos(a + w) * 330, CY + math.sin(a + w) * 330)])
    b.fill(turn(poly(*wedges)), "#111014")
    # splashes
    def spots(d):
        for _ in range(60):
            a, q = rng.uniform(0, math.pi), rng.uniform(70, 235)
            z = rng.uniform(.7, 4.2) ** 1.05
            px, py = CX + math.cos(a) * q, CY + math.sin(a) * q
            d.ellipse(R(px - z, py - z, px + z, py + z), fill=255)
    b.fill(turn(mask(spots)), "#111014")
    # heart of the swirl
    b.fill(disc(CX, CY, 46), "#faf9f5")
    b.fill(disc(CX, CY, 41), "#111014")
    star = []
    for i in range(16):
        a = math.radians(22.5 * i)
        q = 34 if i % 4 == 0 else 22 if i % 2 == 0 else 10
        star.append((CX + math.cos(a) * q, CY + math.sin(a) * q))
    b.fill(poly(star), "#faf9f5")
    b.fill(disc(CX, CY, 6), "#d8262c")
    # page border: white, thick black line, thin line
    b.fill(frame(0, 0, 13), "#faf9f5")
    b.fill(ImageChops.lighter(frame(9, 9, 6), frame(19, 19, 1.8)), "#111014")
    return b.done(5, 1.2)


BACKS = {"pharaoh": back_pharaoh, "battle": back_battle, "map": back_map, "table": back_table, "manga": back_manga}


def build(name):
    im = BACKS[name]()
    tex = os.path.join(SKINS, "Goat_" + name, "textures")
    os.makedirs(tex, exist_ok=True)
    im.save(os.path.join(tex, "cover.jpg"), quality=92, subsampling=0)
    shutil.copyfile(os.path.join(tex, "cover.jpg"), os.path.join(tex, "cover2.jpg"))
    lobby = os.path.join(ROOT, "app", "public", "ui")
    os.makedirs(lobby, exist_ok=True)
    im.save(os.path.join(lobby, f"back_{name}.jpg"), quality=88)
    print(name, os.path.getsize(os.path.join(tex, "cover.jpg")) // 1024, "KB")


if __name__ == "__main__":
    with ProcessPoolExecutor(3) as pool:
        list(pool.map(build, sys.argv[1:] or list(BACKS)))
