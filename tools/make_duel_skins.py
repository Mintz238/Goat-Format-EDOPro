#!/usr/bin/env python3
"""Duel screens of the five themed interfaces (app/src/ui): frames, mats, field lines, colours and layout.

    python tools/make_duel_skins.py [pharaoh battle map table manga]

Writes assets/skin/Goat_<id>/ (read by gframe/duel_theme.cpp: duel.json + duel/*.png, plus a normal EDOPro
skin.xml for the engine's own dialogs) and assets/fx/*.png (white pictures the effects tint, gframe/duel_fx.cpp).
Rectangles are in the engine's 1024x640 space. Free for the HUD: x 302-402 and 926-1024, and y 276-364 in the middle.
"""
import json
import math
import shutil
from concurrent.futures import ProcessPoolExecutor
import os
import sys

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SKINS = os.path.join(ROOT, "assets", "skin")
BASE_TEX = os.path.join(ROOT, "engine", "runtime", "textures")
SS = 4  # drawn 4x larger, then reduced


def rgb(h, a=255):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4)) + (int(h[6:8], 16) if len(h) > 6 else a,)


def mix(a, b, k):
    a, b = rgb(a) if isinstance(a, str) else a, rgb(b) if isinstance(b, str) else b
    return tuple(round(x + (y - x) * k) for x, y in zip(a, b))


class Pic:
    """A picture drawn at SS times its size; coordinates are in final pixels (2 per design unit)."""

    def __init__(self, w, h):
        self.w, self.h = w, h
        self.im = Image.new("RGBA", (w * SS, h * SS), (0, 0, 0, 0))

    def _p(self, pts):
        return [(x * SS, y * SS) for x, y in pts]

    def layer(self, mask, fill):
        """fill: a colour, or (top, bottom) for a gradient"""
        if isinstance(fill, (list,)):
            top, bottom = [np.array(rgb(c) if isinstance(c, str) else c, float) for c in fill]
            k = np.linspace(0, 1, self.im.height)[:, None, None]
            arr = np.broadcast_to(top + (bottom - top) * k, (self.im.height, self.im.width, 4)).astype("uint8")
            src = Image.fromarray(arr, "RGBA")
        else:
            src = Image.new("RGBA", self.im.size, rgb(fill) if isinstance(fill, str) else fill)
        src.putalpha(ImageChops.multiply(src.getchannel("A"), mask))
        self.im.alpha_composite(src)
        return self

    def poly(self, pts, fill):
        m = Image.new("L", self.im.size, 0)
        ImageDraw.Draw(m).polygon(self._p(pts), fill=255)
        return self.layer(m, fill)

    def box(self, x0, y0, x1, y1, r, fill):
        m = Image.new("L", self.im.size, 0)
        ImageDraw.Draw(m).rounded_rectangle([x0 * SS, y0 * SS, x1 * SS - 1, y1 * SS - 1], r * SS, fill=255)
        return self.layer(m, fill)

    def oval(self, x0, y0, x1, y1, fill):
        m = Image.new("L", self.im.size, 0)
        ImageDraw.Draw(m).ellipse([x0 * SS, y0 * SS, x1 * SS - 1, y1 * SS - 1], fill=255)
        return self.layer(m, fill)

    def line(self, pts, fill, width):
        m = Image.new("L", self.im.size, 0)
        ImageDraw.Draw(m).line(self._p(pts), fill=255, width=max(1, round(width * SS)), joint="curve")
        return self.layer(m, fill)

    def cut(self, pts):
        """erase a polygon"""
        a = self.im.getchannel("A")
        ImageDraw.Draw(a).polygon(self._p(pts), fill=0)
        self.im.putalpha(a)
        return self

    def dots(self, step, r, fill, inside=None):
        """halftone screen, kept inside the picture's own shape"""
        m = Image.new("L", self.im.size, 0)
        d = ImageDraw.Draw(m)
        for j in range(int(self.h / step) + 2):
            for i in range(int(self.w / step) + 2):
                x, y = (i + (j % 2) * 0.5) * step * SS, j * step * SS
                rr = (r(i * step / self.w, j * step / self.h) if callable(r) else r) * SS
                if rr > 0:
                    d.ellipse([x - rr, y - rr, x + rr, y + rr], fill=255)
        m = ImageChops.multiply(m, self.im.getchannel("A"))
        if inside:
            m = ImageChops.multiply(m, inside)
        return self.layer(m, fill)

    def done(self):
        # premultiplied reduction: no dark fringe around transparent edges
        a = np.asarray(self.im, float)
        k = a[..., 3:] / 255
        pre = Image.fromarray(np.concatenate([a[..., :3] * k, a[..., 3:]], -1).astype("uint8"), "RGBA").resize((self.w, self.h), Image.LANCZOS)
        a = np.asarray(pre, float)
        k = np.maximum(a[..., 3:], 1) / 255
        return Image.fromarray(np.concatenate([np.clip(a[..., :3] / k, 0, 255), a[..., 3:]], -1).astype("uint8"), "RGBA")


def slant(w, h, s, pad=0):
    """parallelogram leaning right"""
    return [(s + pad, pad), (w - pad, pad), (w - s - pad, h - pad), (pad, h - pad)]


def tapered(w, h, s, pad=0, flip=False):
    """straight outer end, slanted inner end"""
    pts = [(pad, pad), (w - pad, pad), (w - s - pad, h - pad), (pad, h - pad)]
    return [(w - x, y) for x, y in pts] if flip else pts


def cut_corners(w, h, c, pad=0):
    p = pad
    return [(c + p, p), (w - c - p, p), (w - p, c + p), (w - p, h - c - p), (w - c - p, h - p), (c + p, h - p), (p, h - c - p), (p, c + p)]


# ------------------------------------------------------------------ noise and mats

def noise(w, h, cell, seed, octaves=4):
    rng = np.random.default_rng(seed)
    out = np.zeros((h, w))
    amp = 1.0
    for _ in range(octaves):
        gw, gh = max(2, int(w / cell) + 2), max(2, int(h / cell) + 2)
        g = Image.fromarray((rng.random((gh, gw)) * 255).astype("uint8")).resize((w, h), Image.BICUBIC)
        out += np.asarray(g, float) / 255 * amp
        amp *= 0.5
        cell = max(1, cell / 2)
    out -= out.min()
    return out / out.max()


def grain(im, amount, seed=1):
    a = np.asarray(im.convert("RGB"), float)
    n = np.random.default_rng(seed).normal(0, amount, a.shape[:2])[..., None]
    return Image.fromarray(np.clip(a + n, 0, 255).astype("uint8"))


def shade(im, k):
    """k: array of factors around 1"""
    return Image.fromarray(np.clip(np.asarray(im.convert("RGB"), float) * k[..., None], 0, 255).astype("uint8"))


def polar(w, h):
    y, x = np.mgrid[0:h, 0:w]
    dx, dy = x - w / 2, y - h / 2
    return np.hypot(dx, dy) / (h / 2), np.arctan2(dy, dx)


def flat(w, h, c0, c1):
    """radial from c0 (centre) to c1"""
    r, _ = polar(w, h)
    k = np.clip(r / 1.5, 0, 1)[..., None] ** 1.2
    a, b = np.array(rgb(c0)[:3], float), np.array(rgb(c1)[:3], float)
    return Image.fromarray((a + (b - a) * k).astype("uint8"))


def over(im, draw, blur=0):
    """draws on a transparent copy (2x, reduced) and puts it over im"""
    lay = Image.new("RGBA", (im.width * 2, im.height * 2), (0, 0, 0, 0))
    draw(ImageDraw.Draw(lay), 2)
    lay = lay.resize(im.size, Image.LANCZOS)
    if blur:
        lay = lay.filter(ImageFilter.GaussianBlur(blur))
    out = im.convert("RGBA")
    out.alpha_composite(lay)
    return out.convert("RGB")


def eye(d, s, cx, cy, r, col, w):
    """eye of Horus"""
    p = lambda pts: [(cx * s + x * r * s, cy * s + y * r * s) for x, y in pts]
    t = np.linspace(0, 1, 40)
    up = [(-1 + 2 * k, -0.52 * math.sin(math.pi * k) ** 0.8) for k in t]
    lo = [(-1 + 2 * k, 0.38 * math.sin(math.pi * k) ** 0.8) for k in t]
    d.line(p(up), fill=col, width=int(w * s), joint="curve")
    d.line(p(lo), fill=col, width=int(w * s), joint="curve")
    d.line(p([(-1.12 + 2.3 * k, -0.24 - 0.56 * math.sin(math.pi * k)) for k in t]), fill=col, width=int(w * s), joint="curve")
    q = 0.3
    d.ellipse([(cx - q * r) * s, (cy - 0.08 * r - q * r) * s, (cx + q * r) * s, (cy - 0.08 * r + q * r) * s], outline=col, width=int(w * s))
    d.ellipse([(cx - .1 * r) * s, (cy - .18 * r) * s, (cx + .1 * r) * s, (cy + .02 * r) * s], fill=col)
    d.line(p([(-0.12, 0.38), (-0.2, 0.95)]), fill=col, width=int(w * s))
    d.line(p([(0.1, 0.38), (0.3, 0.72), (0.62, 0.92), (0.92, 0.82), (0.95, 0.6), (0.78, 0.55)]), fill=col, width=int(w * s), joint="curve")


def mat_pharaoh(w, h, full):
    im = flat(w, h, "#1d4552", "#07141b")
    n = noise(w, h, 90, 3)
    im = shade(im, 0.86 + 0.28 * n)
    gold = rgb("#c39a45", 90)

    def blocks(d, s):
        bh = 128
        for j in range(-1, h // bh + 2):
            y = j * bh + (h // 2 % bh)
            d.line([(0, y * s), (w * s, y * s)], fill=(3, 12, 16, 120), width=3 * s)
            d.line([(0, (y + 3) * s), (w * s, (y + 3) * s)], fill=(140, 200, 205, 16), width=s)
            for i in range(-1, w // 260 + 2):
                x = i * 260 + (130 if j % 2 else 0) + w // 2 % 260
                d.line([(x * s, y * s), (x * s, (y + bh) * s)], fill=(3, 12, 16, 110), width=3 * s)
                d.line([((x + 3) * s, y * s), ((x + 3) * s, (y + bh) * s)], fill=(140, 200, 205, 13), width=s)

    def ring(d, s):
        cx, cy = w / 2, h / 2
        for r, c, t in ((250, gold, 3), (262, rgb("#c39a45", 50), 1), (190, rgb("#c39a45", 55), 2)):
            d.ellipse([(cx - r) * s, (cy - r) * s, (cx + r) * s, (cy + r) * s], outline=c, width=t * s)
        for i in range(36):
            a = i * math.pi / 18
            r0, r1 = 204, 236 if i % 3 == 0 else 220
            d.line([((cx + r0 * math.cos(a)) * s, (cy + r0 * math.sin(a)) * s), ((cx + r1 * math.cos(a)) * s, (cy + r1 * math.sin(a)) * s)], fill=rgb("#c39a45", 70), width=2 * s)
        eye(d, s, cx, cy + 6, 104, rgb("#edc465", 80), 6)
    im = over(im, blocks)
    glow = over(Image.new("RGB", (w, h)), ring, 9)
    im = ImageChops.add(im, glow)
    im = over(im, ring)
    return grain(im, 3)


def mat_battle(w, h, full):
    y, x = np.mgrid[0:h, 0:w]
    cx, cy = w / 2, h / 2
    a = np.array(rgb("#241236")[:3], float)
    b = np.array(rgb("#0e2470")[:3], float)
    k = np.clip(((y - cy) + (x - cx) * 0.18) / (h * 0.16) + 0.5, 0, 1)[..., None]
    arr = a + (b - a) * k
    r, _ = polar(w, h)
    arr *= (1.1 - 0.5 * np.clip(r / 1.7, 0, 1))[..., None]
    im = Image.fromarray(np.clip(arr, 0, 255).astype("uint8"))

    def lines(d, s):
        for i in range(-14, 40):  # slanted panels
            x0 = i * 92
            top = i % 3 == 0
            d.polygon([((x0) * s, 0), ((x0 + 40) * s, 0), ((x0 + 40 - h * .28) * s, h * s), ((x0 - h * .28) * s, h * s)], fill=(255, 255, 255, 9 if top else 4))

    def split(d, s):
        pts = lambda o: [(-10 * s, (cy + cx * .18 + o) * s), ((w + 10) * s, (cy - cx * .18 + o) * s)]
        d.line(pts(0), fill=rgb("#ffd60a", 105), width=3 * s)
        d.line(pts(-9), fill=rgb("#ff4d5e", 80), width=2 * s)
        d.line(pts(9), fill=rgb("#4aa3ff", 90), width=2 * s)
        for sx in (-1, 1):
            for q in range(3):
                X = cx + sx * (330 + q * 34)
                Y = cy - (X - cx) * .18
                d.polygon([((X - 13) * s, (Y - 34) * s), ((X + 3) * s, (Y - 34) * s), ((X + 13) * s, Y * s), ((X + 3) * s, (Y + 34) * s), ((X - 13) * s, (Y + 34) * s), ((X - 3) * s, Y * s)] if sx < 0 else
                          [((X + 13) * s, (Y - 34) * s), ((X - 3) * s, (Y - 34) * s), ((X - 13) * s, Y * s), ((X - 3) * s, (Y + 34) * s), ((X + 13) * s, (Y + 34) * s), ((X + 3) * s, Y * s)], fill=rgb("#ffd60a", 34))
        for R in (150, 158):
            p = [((cx + R * math.cos(t)) * s, (cy + R * math.sin(t)) * s) for t in (math.pi / 6 + i * math.pi / 3 for i in range(7))]
            d.line(p, fill=(255, 255, 255, 44 if R == 150 else 20), width=3 * s)
    im = over(im, lines)
    glow = over(Image.new("RGB", (w, h)), split, 12)
    im = ImageChops.add(im, glow)
    im = over(im, split)
    return grain(im, 2)


def mat_map(w, h, full):
    im = flat(w, h, "#f1dcaa", "#cda56a")
    im = shade(im, 0.90 + 0.16 * noise(w, h, 160, 5) + 0.05 * noise(w, h, 7, 6, 2))
    n = noise(w, h, 330, 21, 3)
    # contour lines of a made-up land
    lv = n * 9
    edge = np.abs(lv - np.round(lv))
    gy, gx = np.gradient(lv)
    g = np.hypot(gx, gy) + 1e-6
    line = np.clip(1.3 - edge / g, 0, 1)[..., None]
    arr = np.asarray(im, float)
    arr = arr + (np.array([150, 104, 54]) - arr) * line * 0.34
    im = Image.fromarray(arr.astype("uint8"))
    cx, cy = w / 2, h / 2
    brown = lambda a: rgb("#6d431f", a)

    def rose(d, s):
        for r, a, t in ((178, 110, 3), (168, 70, 1), (112, 60, 1)):
            d.ellipse([(cx - r) * s, (cy - r) * s, (cx + r) * s, (cy + r) * s], outline=brown(a), width=t * s)
        for i in range(72):
            t = i * math.pi / 36
            r0 = 168 if i % 6 else 156
            d.line([((cx + r0 * math.cos(t)) * s, (cy + r0 * math.sin(t)) * s), ((cx + 178 * math.cos(t)) * s, (cy + 178 * math.sin(t)) * s)], fill=brown(100), width=s)
        for i in range(8):
            t = i * math.pi / 4
            R = 152 if i % 2 == 0 else 96
            tip = (cx + R * math.cos(t), cy + R * math.sin(t))
            for side, c in ((1, brown(105)), (-1, rgb("#fbeecb", 150))):
                e = (cx + 26 * math.cos(t + side * math.pi / 8), cy + 26 * math.sin(t + side * math.pi / 8))
                d.polygon([(cx * s, cy * s), (e[0] * s, e[1] * s), (tip[0] * s, tip[1] * s)], fill=c, outline=brown(110))

    def doodles(d, s):
        rng = np.random.default_rng(8)
        for sx in (-1, 1):
            for sy in (-1, 1):
                bx, by = cx + sx * 420, cy + sy * 330
                for q in range(5):
                    X, Y = bx + rng.uniform(-90, 90), by + rng.uniform(-60, 60)
                    m = rng.uniform(20, 36)
                    d.line([((X - m) * s, (Y + m * .7) * s), (X * s, (Y - m * .7) * s), ((X + m) * s, (Y + m * .7) * s)], fill=brown(95), width=3 * s, joint="curve")
                    d.line([(X * s, (Y - m * .7) * s), ((X + m * .15) * s, (Y + m * .1) * s), ((X + m * .05) * s, (Y + m * .7) * s)], fill=brown(60), width=2 * s)
    im = over(im, rose)
    im = over(im, doodles)
    return grain(im, 3)


def mat_table(w, h, full):
    im = flat(w, h, "#1d7a5a", "#0a3a2b")
    im = shade(im, 0.92 + 0.12 * noise(w, h, 5, 9, 2) + 0.06 * noise(w, h, 260, 10))
    cx, cy = w / 2, h / 2
    gold = lambda a: rgb("#e5b93f", a)

    def ink(d, s):
        for o, a, t in ((0, 120, 4), (12, 60, 1)):
            d.rounded_rectangle([(cx - 346 + o) * s, (cy - 62 + o) * s, (cx + 346 - o) * s, (cy + 62 - o) * s], (62 - o) * s, outline=gold(a), width=t * s)
        for sx in (-1, 1):  # card suits of this game: the six attributes as small stars and diamonds
            for q in range(3):
                X, Y, r = cx + sx * (196 + q * 50), cy, 15
                d.polygon([(X * s, (Y - r * 1.4) * s), ((X + r) * s, Y * s), (X * s, (Y + r * 1.4) * s), ((X - r) * s, Y * s)], outline=gold(110), fill=gold(40))
        for r, a, t in ((150, 100, 4), (138, 50, 1)):
            d.ellipse([(cx - r) * s, (cy - r) * s, (cx + r) * s, (cy + r) * s], outline=gold(a), width=t * s, fill=(12, 74, 54, 255) if r == 150 else None)
        pts = []
        for i in range(16):
            R = 112 if i % 2 == 0 else 52
            pts.append(((cx + R * math.sin(i * math.pi / 8)) * s, (cy - R * math.cos(i * math.pi / 8)) * s))
        d.polygon(pts, outline=gold(120), fill=gold(30))
        d.ellipse([(cx - 34) * s, (cy - 34) * s, (cx + 34) * s, (cy + 34) * s], outline=gold(140), width=3 * s, fill=(12, 74, 54, 255))
    im = over(im, ink)
    return grain(im, 5)


def mat_manga(w, h, full):
    r, t = polar(w, h)
    rng = np.random.default_rng(4)
    arr = np.full((h, w), 246.0)
    n = 260
    idx = ((t + math.pi) / (2 * math.pi) * n).astype(int) % n
    frac = ((t + math.pi) / (2 * math.pi) * n) % 1
    start = rng.uniform(1.0, 1.6, n)[idx]
    thick = rng.uniform(0.15, 0.6, n)[idx] * np.clip((r - start) * 1.3, 0, 1)
    arr = np.where(np.abs(frac - 0.5) < thick / 2, 150.0, arr)
    im = Image.fromarray(arr.astype("uint8")).convert("RGB")
    s = 3
    lay = Image.new("L", (w * s // 2, h * s // 2), 0)
    d = ImageDraw.Draw(lay)
    step = 11 * s / 2
    for j in range(int(lay.height / step) + 2):
        for i in range(int(lay.width / step) + 2):
            x, y = (i + (j % 2) * .5) * step, j * step
            k = min(1, math.hypot(x - lay.width / 2, (y - lay.height / 2)) / (lay.height * .62))
            q = step * 0.44 * max(0, 1 - k)
            if q > 0.6:
                d.ellipse([x - q, y - q, x + q, y + q], fill=255)
    lay = lay.resize((w, h), Image.LANCZOS)
    im.paste((206, 206, 206), (0, 0, w, h), lay)

    def split(d, s):
        cy = h / 2
        d.polygon([(0, (cy + 40) * s), (w * s, (cy - 60) * s), (w * s, (cy - 40) * s), (0, (cy + 60) * s)], fill=(255, 255, 255, 255))
        d.line([(0, (cy + 40) * s), (w * s, (cy - 60) * s)], fill=(10, 10, 10, 255), width=5 * s)
        d.line([(0, (cy + 60) * s), (w * s, (cy - 40) * s)], fill=(10, 10, 10, 255), width=5 * s)
    return over(im, split)


# ------------------------------------------------------------------ frames; the numbers in slices are pixels, 2 per design unit

def frames_pharaoh():
    f = {}
    gold, gold2 = "#c39a45", "#edc465"

    def plate(w, h, fill, border, inner=None, r=14, bw=3):
        p = Pic(w, h).box(0, 0, w, h, r, border).box(bw, bw, w - bw, h - bw, r - bw, fill)
        if inner:
            m = Pic(w, h).box(bw + 5, bw + 5, w - bw - 5, h - bw - 5, max(1, r - bw - 5), inner)
            m2 = Pic(w, h).box(bw + 7, bw + 7, w - bw - 7, h - bw - 7, max(1, r - bw - 7), "#ffffff")
            m.im.putalpha(ImageChops.subtract(m.im.getchannel("A"), m2.im.getchannel("A")))
            p.im.alpha_composite(m.im)
        return p
    f["side"] = (side_pharaoh(), None)
    f["card"] = (plate(96, 96, ["#1b3a46", "#0f222b"], gold, "#c39a4566").done(), 24)
    f["panel"] = (plate(96, 96, ["#183642f8", "#0c1a21fa"], gold, "#c39a4566").done(), 24)
    f["header"] = (Pic(64, 52).box(0, 0, 64, 80, 14, gold).box(3, 3, 61, 80, 11, ["#2b5866", "#1c3f4b"]).box(3, 49, 61, 52, 0, gold2).done(), 16)
    f["title"] = (plate(64, 64, ["#ffffffff", "#d8d8d8ff"], "#ffffff", None, 12, 2).done(), 14)
    f["inset"] = (plate(64, 64, ["#0a171dee", "#0c1b22ee"], "#2f505a", None, 10, 2).done(), 12)
    f["stat"] = (plate(48, 48, ["#1f4250", "#17333e"], "#3c6a77", None, 8, 2).done(), 10)
    f["btn"] = (plate(64, 64, ["#2b5563", "#1b3a46"], "#4b7f8d", None, 14, 3).done(), 16)
    f["btn_primary"] = (plate(64, 64, ["#f6d684", "#cf9c39"], "#fff0c0", None, 14, 3).done(), 16)
    f["btn_danger"] = (plate(64, 64, ["#97463a", "#6b2a24"], "#d98a74", None, 14, 3).done(), 16)
    f["btn_off"] = (plate(64, 64, ["#15262d", "#111f26"], "#2c4149", None, 14, 3).done(), 16)
    for key, on in (("", 0), ("_on", 1)):
        # an obelisk: pyramid top, shaft, base
        w, h = 168, 424
        edge = gold2 if on else "#7d6a3e"
        top, bot = ("#2f6272", "#16323d") if on else ("#1f424f", "#10252d")
        p = Pic(w, h)
        p.poly([(w / 2, 0), (w - 14, 46), (w - 4, h - 38), (4, h - 38), (14, 46)], edge)
        p.poly([(w / 2, 6), (w - 20, 48), (w - 20.5, 49), (20.5, 49), (20, 48)], [gold2, "#a87a2c"])
        p.poly([(17, 52), (w - 17, 52), (w - 8, h - 42), (8, h - 42)], [top, bot])
        p.box(0, h - 38, w, h, 5, edge).box(3, h - 35, w - 3, h - 3, 3, [mix(top, "#000000", .1), bot])
        f["lp_mine" + key] = (p.done(), None)
        f["lp_foe" + key] = f["lp_mine" + key]
    f["track"] = (plate(40, 40, ["#050d11", "#0a161c"], "#c39a45aa", None, 10, 2).done(), 10)
    f["bar_mine"] = (plate(40, 40, ["#7fe3dc", "#1f8f9b"], "#c8fffa", None, 10, 2).done(), 10)
    f["bar_foe"] = (plate(40, 40, ["#ff9a78", "#b8372c"], "#ffd9c4", None, 10, 2).done(), 10)
    p = Pic(160, 176)
    p.oval(8, 16, 152, 160, gold).oval(12, 20, 148, 156, ["#24505e", "#102730"])
    for i in range(24):
        a = i * math.pi / 12
        p.line([(80 + 74 * math.cos(a), 88 + 74 * math.sin(a)), (80 + (86 if i % 2 else 80) * math.cos(a), 88 + (86 if i % 2 else 80) * math.sin(a))], gold2, 3)
    f["turn"] = (p.done(), None)
    f["pause"] = (plate(64, 64, ["#2b5563", "#1b3a46"], gold, None, 16, 3).done(), 18)
    pill = dict(r=22, bw=3)
    f["phase"] = (plate(72, 72, ["#275160", "#183844"], "#c39a45", None, **pill).done(), 26)
    f["phase_on"] = (plate(72, 72, ["#fbe19a", "#d09a34"], "#fff4cf", None, **pill).done(), 26)
    f["phase_off"] = (plate(72, 72, "#0c1c23b8", "#2f505a", None, **pill).done(), 26)
    f["phase_foe"] = (plate(72, 72, ["#5e2f2c", "#3a1d1e"], "#a8604e", None, **pill).done(), 26)
    f["phase_foe_on"] = (plate(72, 72, ["#e0745a", "#a33a2c"], "#ffd0bd", None, **pill).done(), 26)
    for key, c0, c1, e in (("ribbon", "#1e4552", "#0f262f", gold2), ("ribbon_foe", "#5c2722", "#2c1212", "#e58a6e")):
        w, h = 240, 88
        p = Pic(w, h).poly([(0, 44), (34, 0), (w - 34, 0), (w, 44), (w - 34, h), (34, h)], e)
        p.poly([(5, 44), (36, 4), (w - 36, 4), (w - 5, 44), (w - 36, h - 4), (36, h - 4)], [c0, c1])
        p.poly([(16, 44), (28, 34), (40, 44), (28, 54)], e).poly([(w - 16, 44), (w - 28, 34), (w - 40, 44), (w - 28, 54)], e)
        f[key] = (p.done(), (56, 40, 56, 40))
    f["toast"] = (plate(48, 48, "#0c1a21e8", "#2f505a", None, 12, 2).done(), 14)
    p = Pic(336, 336)
    lay = Image.new("RGBA", p.im.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    eye(d, SS, 168, 170, 104, rgb(gold, 150), 7)
    d.ellipse([10 * SS, 10 * SS, 326 * SS, 326 * SS], outline=rgb(gold, 90), width=3 * SS)
    p.im.alpha_composite(lay)
    f["logo"] = (p.done(), None)
    return f


def side_pharaoh():
    w, h = 600, 1280
    im = flat(w, h, "#17333e", "#0a171d")
    im = shade(im, 0.9 + 0.2 * noise(w, h, 80, 12))

    def glyphs(d, s):
        rng = np.random.default_rng(2)
        for col in range(6):
            x = 50 + col * 100
            d.line([((x + 50) * s, 0), ((x + 50) * s, h * s)], fill=rgb("#c39a45", 26), width=2 * s)
            for row in range(16):
                y, k, c = 40 + row * 80, rng.integers(6), rgb("#c39a45", 34)
                b = lambda *v: [q * s for q in v]
                if k == 0: d.ellipse(b(x - 14, y - 14, x + 14, y + 14), outline=c, width=3 * s)
                elif k == 1: d.line([(b(x - 22, y)), (b(x - 11, y - 9)), (b(x, y)), (b(x + 11, y - 9)), (b(x + 22, y))] and [tuple(b(x - 22, y)), tuple(b(x - 11, y - 9)), tuple(b(x, y)), tuple(b(x + 11, y - 9)), tuple(b(x + 22, y))], fill=c, width=3 * s)
                elif k == 2: d.rectangle(b(x - 16, y - 18, x + 16, y + 18), outline=c, width=3 * s)
                elif k == 3: d.polygon([tuple(b(x, y - 18)), tuple(b(x + 18, y + 14)), tuple(b(x - 18, y + 14))], outline=c, width=3 * s)
                elif k == 4:
                    d.ellipse(b(x - 9, y - 22, x + 9, y - 2), outline=c, width=3 * s)
                    d.line([tuple(b(x, y - 2)), tuple(b(x, y + 22))], fill=c, width=3 * s)
                    d.line([tuple(b(x - 12, y + 6)), tuple(b(x + 12, y + 6))], fill=c, width=3 * s)
                else: d.arc(b(x - 18, y - 10, x + 18, y + 26), 180, 360, fill=c, width=3 * s)
    return over(im, glyphs).resize((300, 640), Image.LANCZOS)


def frames_battle():
    f = {}
    yel = "#ffd60a"

    def para(w, h, s, fill, border, bw=3):
        return Pic(w, h).poly(slant(w, h, s), border).poly(slant(w, h, s, bw), fill).done()

    def notch(w, h, c, fill, border, bw=3):  # one cut corner, top left and bottom right
        o = lambda p: [(c + p, p), (w - p, p), (w - p, h - c - p), (w - c - p, h - p), (p, h - p), (p, c + p)]
        return Pic(w, h).poly(o(0), border).poly(o(bw), fill).done()
    im = flat(600, 1280, "#16245c", "#070d24")
    im = over(im, lambda d, s: [d.polygon([((x) * s, 0), ((x + 60) * s, 0), ((x - 380) * s, 1280 * s), ((x - 440) * s, 1280 * s)], fill=(255, 255, 255, 9)) for x in range(-100, 1100, 150)])
    f["side"] = (im.resize((300, 640), Image.LANCZOS), None)
    f["card"] = (notch(112, 112, 26, ["#1c2f7e", "#0b1236"], "#5b78ec"), 34)
    f["panel"] = (notch(112, 112, 26, ["#182867f8", "#080e26fa"], yel), 34)
    f["header"] = (Pic(96, 52).poly([(26, 0), (96, 0), (96, 52), (0, 52), (0, 26)], yel).done(), (34, 20, 10, 8))
    f["title"] = (para(80, 64, 14, ["#ffffff", "#dcdcdc"], "#ffffff"), (20, 10, 20, 10))
    f["inset"] = (Pic(48, 48).box(0, 0, 48, 48, 0, "#080e26e8").box(0, 0, 5, 48, 0, "#3f5cc4").done(), 8)
    f["stat"] = (para(64, 60, 12, ["#101a47f0", "#080d28f0"], "#4c68d8", 2), (16, 6, 16, 6))
    f["btn"] = (para(80, 64, 14, ["#3850b8", "#24357a"], "#7f97f5"), (20, 10, 20, 10))
    f["btn_primary"] = (para(80, 64, 14, ["#ffe75a", "#ffc400"], "#ffffff"), (20, 10, 20, 10))
    f["btn_danger"] = (para(80, 64, 14, ["#f0455a", "#b31532"], "#ff9aa8"), (20, 10, 20, 10))
    f["btn_off"] = (para(80, 64, 14, ["#151e44", "#111838"], "#2c3866"), (20, 10, 20, 10))
    for side, c0, c1, flip in (("lp_mine", "#1d3fb8", "#0c1a55", False), ("lp_foe", "#b8203c", "#4d0c22", True)):
        for key, e in (("", "#5a6796"), ("_on", yel)):
            w, h = 664, 92
            p = Pic(w, h).poly(tapered(w, h, 34, 0, flip), e).poly(tapered(w, h, 34, 4, flip), [c0, c1])
            f[side + key] = (p.done(), (50, 12, 50, 12))
    f["track"] = (para(64, 36, 10, "#04071a", "#ffffff66", 2), (14, 6, 14, 6))
    f["bar_mine"] = (para(64, 36, 10, ["#8fd0ff", "#2a7bff"], "#dff1ff", 2), (14, 6, 14, 6))
    f["bar_foe"] = (para(64, 36, 10, ["#ff9aa6", "#f0243f"], "#ffe0e4", 2), (14, 6, 14, 6))
    w, h = 124, 104
    d = lambda p: [(w / 2, p), (w - p * 1.3, h / 2), (w / 2, h - p), (p * 1.3, h / 2)]
    f["turn"] = (Pic(w, h).poly(d(0), yel).poly(d(5), ["#24357a", "#0a1130"]).done(), None)
    f["pause"] = (para(72, 76, 12, ["#24357a", "#141f50"], yel), (18, 10, 18, 10))
    s, sl = 84, (22, 10, 22, 10)
    f["phase"] = (para(s, 80, 16, ["#3550bd", "#1d2f7c"], "#a9baff"), sl)
    f["phase_on"] = (para(s, 80, 16, ["#ffe95c", "#ffc000"], "#ffffff"), sl)
    f["phase_off"] = (para(s, 80, 16, "#0b1233c0", "#2f3d7a"), sl)
    f["phase_foe"] = (para(s, 80, 16, ["#6a2145", "#42142f"], "#c25a7c"), sl)
    f["phase_foe_on"] = (para(s, 80, 16, ["#ff6076", "#d81838"], "#ffd8de"), sl)
    for key, c0, c1, e in (("ribbon", "#ffe75a", "#ffbe00", "#10183e"), ("ribbon_foe", "#ff4a62", "#c1102f", "#2a0713")):
        w, h = 240, 92
        p = Pic(w, h).poly(slant(w, h, 30), e).poly([(x + (6 if y < 10 else 4), y) for x, y in slant(w, h, 30, 7)], [c0, c1])
        f[key] = (p.done(), (54, 16, 54, 16))
    f["toast"] = (para(64, 48, 10, "#080e26e8", "#5b78ec", 2), (16, 8, 16, 8))
    p = Pic(336, 336)
    for i in range(3):
        x = 70 + i * 66
        p.poly([(x, 80), (x + 40, 80), (x + 82, 168), (x + 40, 256), (x, 256), (x + 42, 168)], rgb(yel, 60 + 55 * i))
    f["logo"] = (p.done(), None)
    return f


def paper(w, h, seed, c0="#f7e8c2", c1="#e6cc93", rough=3, edge="#7a4a24", bw=3, inner=False):
    """a piece of papyrus with uneven edges"""
    rng = np.random.default_rng(seed)
    out = []
    n = 14
    j = lambda: rng.uniform(0, rough)
    out += [(rough + (w - 2 * rough) * i / n, j()) for i in range(n)]
    out += [(w - j(), rough + (h - 2 * rough) * i / n) for i in range(n)]
    out += [(w - rough - (w - 2 * rough) * i / n, h - j()) for i in range(n)]
    out += [(j(), h - rough - (h - 2 * rough) * i / n) for i in range(n)]
    cx, cy = w / 2, h / 2
    sh = lambda k: [(cx + (x - cx) * (1 - 2 * k / w), cy + (y - cy) * (1 - 2 * k / h)) for x, y in out]
    p = Pic(w, h).poly(out, edge).poly(sh(bw), [c0, c1])
    if inner:
        a = Pic(w, h).box(bw + 8, bw + 8, w - bw - 8, h - bw - 8, 3, edge).im
        b = Pic(w, h).box(bw + 10, bw + 10, w - bw - 10, h - bw - 10, 2, "#ffffff").im
        a.putalpha(ImageChops.multiply(ImageChops.subtract(a.getchannel("A"), b.getchannel("A")), Image.new("L", a.size, 130)))
        p.im.alpha_composite(a)
    return p


def frames_map():
    f = {}
    im = flat(600, 1280, "#a06a3a", "#5d3819")
    grain_ = noise(600, 1280, 14, 31, 2)
    im = shade(im, 0.86 + 0.2 * noise(600, 1280, 120, 30) + 0.1 * grain_)
    im = over(im, lambda d, s: [d.line([(x * s, 0), (x * s, 1280 * s)], fill=(40, 20, 6, 110), width=4 * s) for x in (150, 300, 450)])
    f["side"] = (im.resize((300, 640), Image.LANCZOS), None)
    f["card"] = (paper(128, 128, 1, inner=True).done(), 26)
    f["panel"] = (paper(128, 128, 2, "#f9ecca", "#e9d29d", inner=True).done(), 26)
    f["header"] = (Pic(72, 52).box(4, 4, 68, 50, 3, "#5a2f14").box(6, 6, 66, 48, 2, ["#9c3a1f", "#7a2412"]).done(), 12)
    f["title"] = (Pic(64, 64).box(0, 0, 64, 64, 6, "#ffffff").box(3, 3, 61, 61, 4, ["#f6f6f6", "#dedede"]).done(), 12)
    f["inset"] = (Pic(56, 56).box(0, 0, 56, 56, 4, "#b48a50").box(2, 2, 54, 54, 3, "#fdf3d8").done(), 10)
    f["stat"] = (Pic(56, 56).box(0, 0, 56, 56, 6, "#b48a50").box(2, 2, 54, 54, 5, ["#f7e3b0", "#ecd094"]).done(), 10)
    f["btn"] = (Pic(64, 64).box(0, 0, 64, 64, 8, "#7a4a24").box(3, 3, 61, 57, 6, ["#fff3d2", "#eed6a0"]).done(), 14)
    f["btn_primary"] = (Pic(64, 64).box(0, 0, 64, 64, 8, "#5d1a0c").box(3, 3, 61, 57, 6, ["#c94a2c", "#9c2b15"]).done(), 14)
    f["btn_danger"] = (Pic(64, 64).box(0, 0, 64, 64, 8, "#2f1a0c").box(3, 3, 61, 57, 6, ["#6e4a2c", "#4a2e18"]).done(), 14)
    f["btn_off"] = (Pic(64, 64).box(0, 0, 64, 64, 8, "#b79c6e").box(3, 3, 61, 57, 6, "#dfcda2").done(), 14)
    for side, ink in (("lp_mine", "#1f6d6a"), ("lp_foe", "#a3301a")):
        for key, on in (("", 0), ("_on", 1)):
            w, h = 172, 288
            p = paper(w, h, 7 if side == "lp_mine" else 11, "#fdf1cf" if on else "#eedbab", "#f0d89e" if on else "#d9bd83", 4, ink if on else "#7a4a24", 6 if on else 3)
            p.box(12, 12, w - 12, 60, 3, ink)  # name band
            p.oval(w / 2 - 9, 1, w / 2 + 9, 19, "#5a3214").oval(w / 2 - 6, 3, w / 2 + 6, 15, ["#f0c04c", "#a8741c"])  # pin
            f[side + key] = (p.done(), None)
    f["track"] = (Pic(40, 36).box(0, 0, 40, 36, 6, "#6d431f").box(3, 3, 37, 33, 4, "#cdb07a").done(), 10)
    f["bar_mine"] = (Pic(40, 36).box(0, 0, 40, 36, 6, "#134c4a").box(3, 3, 37, 33, 4, ["#54b5ab", "#1f7a74"]).done(), 10)
    f["bar_foe"] = (Pic(40, 36).box(0, 0, 40, 36, 6, "#651b0c").box(3, 3, 37, 33, 4, ["#e2694a", "#a62f18"]).done(), 10)
    p = Pic(164, 176)
    p.oval(6, 12, 158, 164, "#5a3214").oval(12, 18, 152, 158, ["#fdf1cf", "#e6cc93"])
    for i in range(32):
        a = i * math.pi / 16
        r0 = 62 if i % 4 else 56
        p.line([(82 + r0 * math.cos(a), 88 + r0 * math.sin(a)), (82 + 68 * math.cos(a), 88 + 68 * math.sin(a))], "#7a4a24", 2)
    p.poly([(82, 4), (92, 26), (82, 20), (72, 26)], "#a3301a")
    f["turn"] = (p.done(), None)
    f["pause"] = (Pic(64, 64).box(0, 0, 64, 64, 10, "#5a3214").box(3, 3, 61, 58, 8, ["#fff3d2", "#eed6a0"]).done(), 16)
    # stops of the route: wooden signs pointing to the field

    def sign(fill, border):
        w, h, s = 112, 84, 26
        o = lambda p: [(p, p), (w - s - p * .4, p), (w - p * 1.4, h / 2), (w - s - p * .4, h - p), (p, h - p)]
        return Pic(w, h).poly(o(0), border).poly(o(4), fill).oval(9, h / 2 - 4, 17, h / 2 + 4, border).done()
    sl = (24, 0, 34, 0)
    f["phase"] = (sign(["#f9e8bb", "#e2c283"], "#6d431f"), sl)
    f["phase_on"] = (sign(["#cf5233", "#9c2b15"], "#4a1508"), sl)
    f["phase_off"] = (sign("#c7a468b0", "#8a6438a0"), sl)
    f["phase_foe"] = (sign(["#d9bfa0", "#bb9a78"], "#6d431f"), sl)
    f["phase_foe_on"] = (sign(["#5c4330", "#3a281b"], "#1c110a"), sl)
    p = Pic(184, 820)  # the road the signs stand along
    for i in range(41):
        y = 10 + i * 20
        x = 92 + 46 * math.sin(i / 6.4)
        p.oval(x - 5, y - 5, x + 5, y + 5, "#a3301ad0")
    f["phase_bg"] = (p.done(), None)
    for key, c0, c1, e in (("ribbon", "#fdf1cf", "#ecd49c", "#8f2612"), ("ribbon_foe", "#6e4a2c", "#402713", "#2a1608")):
        w, h = 260, 92
        p = Pic(w, h)
        p.poly([(0, 16), (50, 16), (50, h - 2), (0, h - 2), (18, h / 2 + 7)], mix(e, "#000000", .15)).poly([(w, 16), (w - 50, 16), (w - 50, h - 2), (w, h - 2), (w - 18, h / 2 + 7)], mix(e, "#000000", .15))
        p.box(28, 0, w - 28, h - 14, 3, e).box(32, 4, w - 32, h - 18, 2, [c0, c1])
        f[key] = (p.done(), (62, 20, 62, 30))
    f["toast"] = (Pic(48, 48).box(0, 0, 48, 48, 5, "#7a4a24").box(2, 2, 46, 46, 4, "#f7e8c2f0").done(), 10)
    p = Pic(336, 336)
    for i in range(8):
        t = i * math.pi / 4
        R = 158 if i % 2 == 0 else 96
        for sd, c in ((1, "#7a4a24"), (-1, "#e4c78c")):
            p.poly([(168, 168), (168 + 34 * math.cos(t + sd * math.pi / 8), 168 + 34 * math.sin(t + sd * math.pi / 8)), (168 + R * math.cos(t), 168 + R * math.sin(t))], c)
    f["logo"] = (p.done(), None)
    return f


def frames_table():
    f = {}
    brass, wood0, wood1 = "#e5b93f", "#8a4f28", "#5a2f16"

    def wood(w, h, r=8, bw=5, felt=None, ring=True):
        p = Pic(w, h).box(0, 0, w, h, r, "#2c1509").box(2, 2, w - 2, h - 2, r - 1, [wood0, wood1])
        if ring:
            p.box(bw + 2, bw + 2, w - bw - 2, h - bw - 2, max(1, r - bw), brass)
        p.box(bw + 4, bw + 4, w - bw - 4, h - bw - 4, max(1, r - bw - 1), felt or ["#165342", "#0c3328"])
        return p
    im = flat(600, 1280, "#7a4524", "#3c1e0d")
    a = np.asarray(im, float)
    x = np.arange(600)[None, :]
    y = np.arange(1280)[:, None]
    n = noise(600, 1280, 260, 41, 2)
    streak = 0.5 + 0.5 * np.sin(x / 7 + n * 22 + np.sin(y / 170) * 1.4)
    a *= (0.86 + 0.2 * streak)[..., None]
    a[:, ::200] *= 0.4
    a[:, 1::200] *= 0.6
    f["side"] = (Image.fromarray(np.clip(a, 0, 255).astype("uint8")).resize((300, 640), Image.LANCZOS), None)
    f["card"] = (wood(112, 112, 12, 9).done(), 26)
    f["panel"] = (wood(112, 112, 12, 9, ["#165342fa", "#0a2a20fc"]).done(), 26)
    f["header"] = (Pic(64, 52).box(4, 4, 60, 50, 5, "#2c1509").box(6, 6, 58, 48, 4, ["#f0cf6a", "#c08a24"]).done(), 12)
    f["title"] = (Pic(64, 64).box(0, 0, 64, 64, 7, "#ffffff").box(3, 3, 61, 61, 5, ["#ffffff", "#d4d4d4"]).done(), 12)
    f["inset"] = (Pic(56, 56).box(0, 0, 56, 56, 6, "#35705d").box(2, 2, 54, 54, 4, "#072219e6").done(), 10)
    f["stat"] = (Pic(56, 56).box(0, 0, 56, 56, 6, "#c08a24").box(2, 2, 54, 54, 5, ["#0e2f25", "#123c30"]).done(), 10)
    f["btn"] = (Pic(64, 64).box(0, 0, 64, 64, 10, "#8f8263").box(2, 2, 62, 57, 9, ["#fffaf0", "#e6dcc4"]).done(), 16)
    f["btn_primary"] = (Pic(64, 64).box(0, 0, 64, 64, 10, "#7c5210").box(2, 2, 62, 57, 9, ["#ffe58a", "#e0a92c"]).done(), 16)
    f["btn_danger"] = (Pic(64, 64).box(0, 0, 64, 64, 10, "#4d0f14").box(2, 2, 62, 57, 9, ["#d8454c", "#a3232c"]).done(), 16)
    f["btn_off"] = (Pic(64, 64).box(0, 0, 64, 64, 10, "#1c4034").box(2, 2, 62, 57, 9, "#2c5447").done(), 16)
    for side, c in (("lp_mine", "#2f7fd6"), ("lp_foe", "#c8323c")):
        for key, on in (("", 0), ("_on", 1)):
            w, h = 188, 248
            p = wood(w, h, 14, 10, ["#22130a", "#160b05"], ring=bool(on))
            p.box(18, 18, w - 18, 58, 5, c)
            p.box(18, 66, w - 18, 134, 6, ["#3a3a3a", "#121212"]).box(18, 99, w - 18, 101, 0, "#000000")  # flip digits
            for cx, cy in ((9, 9), (w - 9, 9), (9, h - 9), (w - 9, h - 9)):
                p.oval(cx - 5, cy - 5, cx + 5, cy + 5, ["#ffe9a0", "#a8741c"])
            f[side + key] = (p.done(), None)
    f["track"] = (Pic(40, 36).box(0, 0, 40, 36, 8, "#c08a24").box(2, 2, 38, 34, 7, "#0b0502").done(), 12)
    f["bar_mine"] = (Pic(40, 36).box(2, 2, 38, 34, 7, ["#8cc8ff", "#2a73cc"]).done(), 12)
    f["bar_foe"] = (Pic(40, 36).box(2, 2, 38, 34, 7, ["#ff9a90", "#c22f38"]).done(), 12)
    # desk bell seen from above

    p = Pic(160, 160).oval(4, 8, 156, 156, "#241006").oval(8, 8, 152, 152, ["#a8662e", "#5a2f16"]).oval(20, 20, 140, 140, ["#fff0b0", "#b07c1e"]).oval(27, 27, 133, 133, ["#e8bf50", "#f3d67c"])
    f["turn"] = (p.done(), None)
    f["pause"] = (Pic(64, 64).box(0, 0, 64, 64, 12, "#2c1509").box(3, 3, 61, 59, 10, ["#f0cf6a", "#c08a24"]).done(), 18)

    def chip(c0, c1, edge, rim):  # a poker chip, stretched into a token
        w, h = 104, 88
        p = Pic(w, h).box(0, 2, w, h, 40, mix(edge, "#000000", .45)).box(0, 0, w, h - 5, 40, edge)
        for x0 in (24, 44, 64):
            p.poly([(x0, 0), (x0 + 12, 0), (x0 + 12, 9), (x0, 9)], rim).poly([(x0, h - 14), (x0 + 12, h - 14), (x0 + 12, h - 5), (x0, h - 5)], rim)
        p.box(8, 8, w - 8, h - 13, 32, rim).box(10, 10, w - 10, h - 15, 30, [c0, c1])
        return p.done()
    sl = (42, 40, 42, 40)
    f["phase"] = (chip("#fffaf0", "#e4d8bc", "#1f5746", "#f6ecd2"), sl)
    f["phase_on"] = (chip("#ffe58a", "#e0a92c", "#a8231e", "#fff6d8"), sl)
    f["phase_off"] = (chip("#1a4a3b", "#123a2e", "#0f3328", "#2a5c4b"), sl)
    f["phase_foe"] = (chip("#d9c3bb", "#b89c93", "#5a2320", "#e8d6cf"), sl)
    f["phase_foe_on"] = (chip("#ee5a5a", "#b3262e", "#1a1a1a", "#ffdcd8"), sl)
    for key, c0, c1, e in (("ribbon", "#fff8e4", "#e8d9b4", brass), ("ribbon_foe", "#c8323c", "#821820", "#ffb8a8")):
        w, h = 240, 92
        p = Pic(w, h).box(0, 4, w, h, 10, "#00000066").box(0, 0, w, h - 4, 10, "#2c1509").box(3, 3, w - 3, h - 7, 8, e).box(8, 8, w - 8, h - 12, 5, [c0, c1])
        for cx in (26, w - 26):
            p.poly([(cx, 30), (cx + 10, 44), (cx, 58), (cx - 10, 44)], e)
        f[key] = (p.done(), (44, 20, 44, 20))
    f["toast"] = (Pic(48, 48).box(0, 0, 48, 48, 10, "#c08a24").box(2, 2, 46, 46, 8, "#0a261eee").done(), 14)
    p = Pic(336, 336)
    for ang, c in ((-14, "#c8323c"), (0, "#2f7fd6"), (14, "#e5b93f")):
        a = math.radians(ang)
        r = lambda x, y: (168 + x * math.cos(a) - y * math.sin(a) + ang * 3.4, 176 + x * math.sin(a) + y * math.cos(a))
        q = lambda k: [r(-62 + k, -92 + k), r(62 - k, -92 + k), r(62 - k, 92 - k), r(-62 + k, 92 - k)]
        p.poly(q(0), "#160b05").poly(q(4), "#fff8e4").poly(q(13), c).poly([r(0, -42), r(30, 0), r(0, 42), r(-30, 0)], "#fff8e4")
    f["logo"] = (p.done(), None)
    return f


def frames_manga():
    f = {}
    ink, red = "#0a0a0a", "#e0002b"

    def pan(w, h, fill="#ffffff", shadow=True, bw=5, sh=7):
        p = Pic(w, h)
        if shadow:
            p.box(sh, sh, w, h, 0, ink)
        e = sh if shadow else 0
        return p.box(0, 0, w - e, h - e, 0, ink).box(bw, bw, w - e - bw, h - e - bw, 0, fill)

    def lean(w, h, s, fill, border=ink, bw=5):
        o = lambda p: [(s + p, p), (w - p, p), (w - s * .4 - p, h - p), (p, h - p)]
        return Pic(w, h).poly(o(0), border).poly(o(bw), fill)
    im = Image.new("RGB", (600, 1280), (255, 255, 255))

    def tone(d, s):
        for j in range(100):
            for i in range(48):
                x, y = (i + (j % 2) * .5) * 13, j * 13
                r = 6.4 * max(0, min(1, (y - 380) / 1000))
                if r > .5:
                    d.ellipse([(x - r) * s, (y - r) * s, (x + r) * s, (y + r) * s], fill=(40, 40, 40, 255))
    f["side"] = (over(im, tone).resize((300, 640), Image.LANCZOS), None)
    f["card"] = (pan(96, 96).done(), 22)
    f["panel"] = (pan(96, 96).done(), 22)
    f["header"] = (Pic(64, 52).box(0, 0, 57, 52, 0, ink).done(), 10)
    f["title"] = (Pic(64, 64).box(0, 0, 64, 64, 0, ink).box(4, 4, 60, 60, 0, "#ffffff").done(), 10)
    f["title"] = (Pic(64, 64).box(0, 0, 64, 64, 0, "#ffffff").done(), 8)
    f["inset"] = (Pic(48, 48).box(0, 0, 48, 48, 0, ink).box(3, 3, 45, 45, 0, "#ffffff").done(), 8)
    f["stat"] = (Pic(56, 56).box(0, 0, 56, 56, 0, ink).box(4, 4, 52, 52, 0, "#ffffff").done(), 10)
    f["btn"] = (pan(72, 72, sh=6, bw=4).done(), 18)
    f["btn_primary"] = (pan(72, 72, red, sh=6, bw=4).done(), 18)
    f["btn_danger"] = (pan(72, 72, "#2a2a2a", sh=6, bw=4).done(), 18)
    p = Pic(72, 72).box(0, 0, 66, 66, 0, "#9a9a9a").box(4, 4, 62, 62, 0, "#e2e2e2")
    f["btn_off"] = (p.done(), 18)
    for side, dark in (("lp_mine", 0), ("lp_foe", 1)):
        for key, on in (("", 0), ("_on", 1)):
            w, h = 184, 220
            s = 16
            o = (lambda p: [(p, p), (w - 8 - p, s + p), (w - 8 - p, h - 8 - p), (p, h - 8 - s * .5 - p)]) if dark else (lambda p: [(p, s + p), (w - 8 - p, p), (w - 8 - p, h - 8 - s * .5 - p), (p, h - 8 - p)])
            p = Pic(w, h).poly([(x + 8, y + 8) for x, y in o(0)], red if on else ink).poly(o(0), ink).poly(o(6), "#ffffff" if not dark else "#1a1a1a")
            m = Image.new("L", p.im.size, 0)
            ImageDraw.Draw(m).polygon(p._p(o(6)), fill=255)
            p.dots(9, lambda u, v: 3.6 * max(0, v - .45), "#9a9a9a" if not dark else "#555555", m)
            f[side + key] = (p.done(), None)
    f["track"] = (Pic(40, 40).box(0, 0, 40, 40, 0, ink).box(4, 4, 36, 36, 0, "#ffffff").done(), 10)
    p = Pic(80, 40).box(0, 0, 80, 40, 0, ink).box(4, 4, 76, 36, 0, "#3a3a3a")
    f["bar_mine"] = (p.done(), 10)
    f["bar_foe"] = (Pic(80, 40).box(0, 0, 80, 40, 0, ink).box(4, 4, 76, 36, 0, red).done(), 10)
    w, h = 180, 196
    star = lambda R, r_: [(w / 2 + (R if i % 2 == 0 else r_) * math.cos(i * math.pi / 14 - .2) * .98, h / 2 + (R if i % 2 == 0 else r_) * math.sin(i * math.pi / 14 - .2) * 1.06) for i in range(28)]
    f["turn"] = (Pic(w, h).poly(star(90, 68), ink).poly(star(80, 61), "#ffffff").done(), None)
    f["pause"] = (pan(72, 76, ink, sh=6, bw=4).done(), 18)
    sl = (24, 12, 24, 14)

    def tab(fill, border=ink):
        return lean(92, 84, 12, fill, border, 4).done()
    f["phase"] = (tab("#ffffff"), sl)
    f["phase_on"] = (tab(red), sl)
    f["phase_off"] = (tab("#d2d2d2", "#8f8f8f"), sl)
    f["phase_foe"] = (tab("#b9b9b9"), sl)
    f["phase_foe_on"] = (tab("#1a1a1a"), sl)
    for key, c, e in (("ribbon", "#ffffff", ink), ("ribbon_foe", "#141414", ink)):
        w, h = 280, 108
        # a jagged shout balloon
        n = 26
        pts = []
        for i in range(n):
            t = i / n * 2 * math.pi
            k = 1.0 if i % 2 == 0 else 0.86
            sx, sy = abs(math.cos(t)) ** .35 * math.copysign(1, math.cos(t)), abs(math.sin(t)) ** .55 * math.copysign(1, math.sin(t))
            pts.append((w / 2 + sx * (w / 2 - 1) * k, h / 2 + sy * (h / 2 - 1) * k))
        inn = [(w / 2 + (x - w / 2) * (1 - 14 / w), h / 2 + (y - h / 2) * (1 - 14 / h)) for x, y in pts]
        f[key] = (Pic(w, h).poly(pts, e).poly(inn, c).done(), (90, 50, 90, 50))
    f["toast"] = (Pic(48, 48).box(0, 0, 48, 48, 0, ink).box(3, 3, 45, 45, 0, "#fffffff0").done(), 10)
    p = Pic(336, 336)
    rng = np.random.default_rng(3)
    for i in range(44):
        a = i / 44 * 2 * math.pi
        r0 = rng.uniform(86, 112)
        b = 0.035
        p.poly([(168 + r0 * math.cos(a), 168 + r0 * math.sin(a)), (168 + 166 * math.cos(a - b), 168 + 166 * math.sin(a - b)), (168 + 166 * math.cos(a + b), 168 + 166 * math.sin(a + b))], ink)
    p.poly([(178, 88), (128, 184), (160, 184), (146, 252), (212, 150), (176, 150), (200, 88)], red)
    f["logo"] = (p.done(), None)
    return f


# ------------------------------------------------------------------ widgets of the duel's own settings (gframe/duel_qol.cpp)

def switches(name):
    """switch_on, switch_off (60x32 units) and the slider's knob (26x26), each in the interface's own shape"""
    w, h = 120, 64
    f = {}
    if name == "pharaoh":
        for key, edge, fill, x, face, ring in (("switch_on", "#edc465", ["#2fb3a8", "#157068"], w - 32, ["#fff0c0", "#d2a048"], "#7a5418"), ("switch_off", "#5d7c84", ["#0a161c", "#10242d"], 32, ["#8aa3a8", "#5b757c"], "#2a4048")):
            p = Pic(w, h).box(0, 0, w, h, 32, edge).box(3, 3, w - 3, h - 3, 29, fill)
            f[key] = p.oval(x - 25, 7, x + 25, 57, ring).oval(x - 23, 8, x + 23, 54, face).done()
        f["knob"] = Pic(52, 52).oval(0, 2, 52, 52, "#5a3c10").oval(1, 0, 51, 48, ["#fff0c0", "#d2a048"]).oval(17, 15, 35, 33, "#157068").done()
    elif name == "battle":
        for key, edge, fill, x, face in (("switch_on", "#ffffff", ["#ffe75a", "#ffc400"], w - 56, "#10183e"), ("switch_off", "#4c60ad", ["#0b1233", "#141e4a"], 6, "#7f93d8")):
            p = Pic(w, h).poly(slant(w, h, 16), edge).poly(slant(w, h, 16, 3), fill)
            f[key] = p.poly([(x + 14, 9), (x + 50, 9), (x + 36, h - 9), (x, h - 9)], face).done()
        f["knob"] = Pic(52, 52).poly([(12, 0), (52, 0), (40, 52), (0, 52)], "#10183e").poly([(15, 4), (47, 4), (37, 48), (5, 48)], ["#ffffff", "#ffe75a"]).done()
    elif name == "map":
        for key, edge, fill, x, face, ring in (("switch_on", "#134c4a", ["#2f918a", "#1f6d6a"], w - 32, ["#fff3d2", "#eed6a0"], "#0d3836"), ("switch_off", "#7a4a24", ["#c9ab74", "#dcc190"], 32, ["#a07a4c", "#7a5630"], "#5a3214")):
            p = Pic(w, h).box(0, 0, w, h, 14, edge).box(3, 3, w - 3, h - 3, 11, fill)
            f[key] = p.box(x - 25, 7, x + 25, 57, 9, ring).box(x - 23, 8, x + 23, 53, 8, face).done()
        f["knob"] = Pic(52, 52).box(0, 0, 52, 52, 10, "#5d1a0c").box(3, 3, 49, 46, 8, ["#c94a2c", "#9c2b15"]).done()
    elif name == "table":
        for key, edge, fill, x, face, rim in (("switch_on", "#fff0b0", ["#f0c84e", "#c9921f"], w - 32, "#c8323c", "#ffffff"), ("switch_off", "#4c7f6d", ["#06201a", "#0c3027"], 32, "#5f7c72", "#b9d8cb")):
            p = Pic(w, h).box(0, 0, w, h, 32, edge).box(3, 3, w - 3, h - 3, 29, fill).oval(x - 25, 7, x + 25, 57, "#1a0c05").oval(x - 24, 7, x + 24, 55, face)
            for i in range(6):  # the edge of a chip
                a = i * math.pi / 3
                c, s_ = math.cos(a), math.sin(a)
                p.poly([(x + 23.5 * c - 5 * s_, 31 + 23.5 * s_ + 5 * c), (x + 16 * c - 5 * s_, 31 + 16 * s_ + 5 * c), (x + 16 * c + 5 * s_, 31 + 16 * s_ - 5 * c), (x + 23.5 * c + 5 * s_, 31 + 23.5 * s_ - 5 * c)], rim)
            f[key] = p.oval(x - 14, 17, x + 14, 45, rim).oval(x - 11, 20, x + 11, 42, face).done()
        f["knob"] = Pic(52, 52).oval(0, 2, 52, 52, "#1a0c05").oval(1, 0, 51, 50, ["#ffe58a", "#d79c22"]).oval(9, 8, 43, 42, "#fffaf0").oval(13, 12, 39, 38, ["#ffe58a", "#d79c22"]).done()
    else:
        for key, fill, x, face in (("switch_on", "#e0002b", w - 60, "#ffffff"), ("switch_off", "#ffffff", 0, "#0a0a0a")):
            p = Pic(w, h).box(0, 0, w, h, 0, "#0a0a0a").box(5, 5, w - 5, h - 5, 0, fill)
            f[key] = p.box(x, 0, x + 60, h, 0, "#0a0a0a").box(x + 5, 5, x + 55, h - 5, 0, face).done()
        f["knob"] = Pic(52, 52).box(0, 0, 52, 52, 0, "#0a0a0a").box(5, 5, 47, 47, 0, "#ffffff").box(14, 14, 38, 38, 0, "#e0002b").done()
    return {k: (v, None) for k, v in f.items()}


# ------------------------------------------------------------------ layouts

def row(x0, y0, w, h, step, n=6):
    return [[x0 + i * step, y0, x0 + i * step + w, y0 + h] for i in range(n)]


def column(x0, y0, w, h, step, n=6):
    return [[x0, y0 + i * step, x0 + w, y0 + i * step + h] for i in range(n)]


def move(plate, dx, dy):
    return {k: [v[0] + dx, v[1] + dy, v[2] + dx, v[3] + dy] if isinstance(v, list) else v for k, v in plate.items()}


OBELISK = {"box": [932, 52, 1020, 264], "value": [938, 80, 1014, 108], "sub": [938, 107, 1014, 122], "bar": [961, 125, 991, 230], "name": [934, 246, 1018, 263], "fill": "up"}
TAG = {"box": [930, 52, 1020, 196], "name": [938, 60, 1012, 81], "value": [936, 86, 1014, 120], "bar": [942, 126, 1008, 146], "sub": [938, 152, 1012, 172], "fill": "right"}
BOARD = {"box": [304, 48, 402, 172], "name": [315, 57, 391, 77], "value": [315, 81, 391, 115], "bar": [314, 121, 392, 137], "sub": [314, 142, 392, 160], "fill": "right"}
BUBBLE = {"box": [928, 50, 1022, 160], "value": [934, 62, 1014, 98], "bar": [938, 103, 1010, 119], "name": [932, 123, 1014, 143], "fill": "right"}

THEMES = {
    "pharaoh": {
        "mat": mat_pharaoh, "frames": frames_pharaoh,
        "fonts": {"text": "text_vi.ttf", "number": "num_mono.ttf", "title": "duel/Philosopher.ttf", "small": "duel/AsapCondensed.ttf", "small_size": 14, "text_size": 16, "title_size": 19, "lp_size": 27, "big_size": 46},
        "layout": {"lp_foe": OBELISK, "lp_mine": move(OBELISK, 0, 326), "turn": [936, 277, 1016, 365], "turn_label": [946, 294, 1006, 312], "turn_value": [946, 310, 1006, 348], "pause": [978, 6, 1018, 44], "speed": [934, 6, 974, 44], "recap": [308, 6, 348, 44], "banner": [476, 4, 854, 58],
                   "phase": row(468, 294, 61, 50, 67), "phase_caption": True, "card_layout": 0},
        "colors": {"side_base": "#0c1a21", "side_line": "#c39a45", "text": "#f0e8d4", "muted": "#a9bfbf", "title_text": "#ffffff", "header_text": "#ffe7ac", "line": "#c39a45", "btn_text": "#f0e8d4", "primary_text": "#2a1c04", "danger_text": "#ffe9df",
                   "phase_text": "#f6ecd2", "phase_on_text": "#2a1c04", "phase_off_text": "#6d868a", "phase_foe_text": "#e9c4b6", "phase_foe_on_text": "#ffffff", "lp_mine_text": "#ffffff", "lp_foe_text": "#ffffff", "name_mine": "#bff3ee", "name_foe": "#ffc9b4", "sub_mine": "#bff3ee", "sub_foe": "#ffc9b4", "count": "#ffe7ac",
                   "trail": "#fff0c4", "low": "#ff6a4a", "turn_label": "#edc465", "turn_text": "#ffffff", "pause_text": "#edc465", "atk": "#ffd98a", "def": "#a8e4ee", "star": "#edc465", "scrim": "#04101699", "ribbon_text": "#ffe7ac", "ribbon_foe_text": "#ffdccb",
                   "tint_spell": "#1d7a66", "tint_trap": "#8b3566", "tint_fusion": "#6b4694", "tint_ritual": "#3767a6", "tint_effect": "#9a5a2c", "tint_normal": "#8b7030"},
        "fx": {"mine": "#6fe8e0", "theirs": "#ff7a58", "accent": "#ffd987", "dust": "#cdb98a", "hit": "#ff9a4a", "heal": "#7ef0b0", "banish": "#b48cff", "additive": True,
               "ink": "#ffeab4", "sub": "#d4ecea", "edge": "#06181e", "ink_foe": "#ffe2c4", "sub_foe": "#f0c8b8", "edge_foe": "#1c0408", "back": "#030a10c8"},
        "field": ("#edc465", "#06141a"), "skin": {"bg": "#152c35", "deep": "#0c1a21", "raised": "#234653", "line": "#c39a45", "ink": "#f0e8d4", "muted": "#a9bfbf", "gold": "#edc465", "hot": "#c79436", "hot_ink": "#1d1303"},
    },
    "battle": {
        "mat": mat_battle, "frames": frames_battle,
        "fonts": {"text": "duel/Saira.ttf", "number": "duel/Saira.ttf", "title": "duel/SairaCondensed.ttf", "text_size": 15, "title_size": 21, "lp_size": 23, "big_size": 56, "small_size": 12},
        "layout": {"lp_mine": {"box": [304, 4, 640, 52], "bar": [316, 8, 624, 28], "value": [316, 6, 616, 28], "name": [318, 28, 520, 47], "sub": [530, 28, 612, 47], "fill": "left"},
                   "lp_foe": {"box": [686, 4, 978, 52], "bar": [702, 8, 966, 28], "value": [710, 6, 966, 28], "name": [762, 28, 964, 47], "sub": [708, 28, 760, 47], "fill": "right"},
                   "turn": [628, 0, 698, 58], "turn_label": [640, 12, 686, 27], "turn_value": [640, 24, 686, 48], "pause": [983, 8, 1021, 46], "speed": [983, 52, 1021, 90], "recap": [308, 58, 348, 96], "banner": [476, 59, 854, 102],
                   "phase": column(930, 126, 90, 56, 63), "phase_caption": True, "card_layout": 1, "menu_column": True},
        "colors": {"side_base": "#080e26", "side_line": "#ffd60a", "text": "#ffffff", "muted": "#b9c6f3", "title_text": "#ffffff", "header_text": "#10183e", "line": "#6f88f0", "btn_text": "#ffffff", "primary_text": "#10183e", "danger_text": "#ffffff",
                   "phase_text": "#ffffff", "phase_on_text": "#10183e", "phase_off_text": "#6474ad", "phase_foe_text": "#ffc6d4", "phase_foe_on_text": "#ffffff", "name_mine": "#ffffff", "name_foe": "#ffffff", "count": "#ffffff",
                   "trail": "#ffffff", "low": "#ffd60a", "turn_label": "#ffd60a", "turn_text": "#ffffff", "pause_text": "#ffd60a", "atk": "#ffd60a", "def": "#8fd0ff", "star": "#ffd60a", "scrim": "#04071a99", "ribbon_text": "#10183e", "ribbon_foe_text": "#ffffff", "shadow": "#00000080",
                   "tint_spell": "#0d9a7a", "tint_trap": "#b32a77", "tint_fusion": "#7a45c8", "tint_ritual": "#2f6fe0", "tint_effect": "#d0642a", "tint_normal": "#a88a1c", "damage": "#ff2d48", "recover": "#19d17a", "cost": "#4aa3ff"},
        "fx": {"mine": "#4aa3ff", "theirs": "#ff4d5e", "accent": "#ffd60a", "dust": "#8fa2e8", "hit": "#ffe04a", "heal": "#4dffa8", "banish": "#b07cff", "additive": True, "shake": 1.15,
               "ink": "#ffffff", "sub": "#e2ecff", "edge": "#081040", "ink_foe": "#ffffff", "sub_foe": "#ffe4e6", "edge_foe": "#40020e", "back": "#050a30d0"},
        "field": ("#7f97f5", "#050a20"), "skin": {"bg": "#0f1a44", "deep": "#080e26", "raised": "#24357a", "line": "#5b78ec", "ink": "#ffffff", "muted": "#b9c6f3", "gold": "#ffd60a", "hot": "#ffd000", "hot_ink": "#10183e"},
    },
    "map": {
        "mat": mat_map, "frames": frames_map,
        "fonts": {"text": "duel/AlegreyaSans.ttf", "number": "duel/AlegreyaSans.ttf", "title": "duel/Phudu.ttf", "text_size": 17, "title_size": 19, "lp_size": 27, "big_size": 50, "small_size": 13},
        "layout": {"lp_foe": TAG, "lp_mine": move(TAG, 0, 392), "turn": [934, 262, 1016, 350], "turn_label": [946, 284, 1004, 302], "turn_value": [946, 299, 1004, 336], "pause": [980, 6, 1019, 44], "speed": [936, 6, 975, 44], "recap": [308, 6, 347, 44], "banner": [476, 4, 854, 58],
                   "phase": column(308, 104, 90, 52, 72), "phase_bg": [308, 78, 400, 542], "phase_caption": True, "card_layout": 2, "toast": [412, 278]},
        "colors": {"side_base": "#6b431f", "side_line": "#3a200c", "text": "#2b1a10", "muted": "#674527", "title_text": "#ffffff", "header_text": "#fff0cc", "line": "#b48a50", "btn_text": "#3a2010", "primary_text": "#fff3d6", "danger_text": "#fff3d6",
                   "phase_text": "#3a2010", "phase_on_text": "#fff3d6", "phase_off_text": "#7a5a34", "phase_foe_text": "#4a2e18", "phase_foe_on_text": "#ffeccb", "lp_mine_text": "#134c4a", "lp_foe_text": "#8f2612", "name_mine": "#ffffff", "name_foe": "#ffffff", "sub_mine": "#674527", "sub_foe": "#674527", "count": "#2b1a10", "count_edge": "#fff6df",
                   "trail": "#fff6df", "low": "#e0321a", "turn_label": "#8f2612", "turn_text": "#2b1a10", "pause_text": "#8f2612", "atk": "#8f2612", "def": "#1a5f78", "star": "#8f5a10", "scrim": "#2b160866", "ribbon_text": "#8f2612", "ribbon_foe_text": "#ffeccb", "shadow": "#00000000",
                   "mine": "#1b6a3a", "foe": "#a3301a", "tier_c": "#5d5144", "tier_b": "#1d5c9c", "tier_a": "#7d3aa8", "tier_s": "#9a6400",
                   "tint_spell": "#1f7a68", "tint_trap": "#94366c", "tint_fusion": "#6c4896", "tint_ritual": "#2f659c", "tint_effect": "#a85a24", "tint_normal": "#8f6f28", "damage": "#c22a12", "recover": "#1f8a48", "cost": "#1f6d9a", "damage_edge": "#fff6df"},
        "fx": {"mine": "#1f8a84", "theirs": "#b8361c", "accent": "#d08a1c", "dust": "#a5814c", "hit": "#c8401c", "heal": "#2f9a56", "banish": "#7a4aa8", "additive": False,
               "ink": "#6b2410", "sub": "#3a2414", "edge": "#fff6dc", "ink_foe": "#5a1008", "sub_foe": "#2e140a", "edge_foe": "#ffe9cc", "back": "#1c0f06d0"},
        "field": ("#6d431f", "#fff2cc"), "skin": {"bg": "#f4e3b8", "deep": "#ead09a", "raised": "#e4c78c", "line": "#7a4a24", "ink": "#2b1a10", "muted": "#674527", "gold": "#8f2612", "hot": "#b23a1e", "hot_ink": "#fff3d6"},
    },
    "table": {
        "mat": mat_table, "frames": frames_table,
        "fonts": {"text": "duel/AsapCondensed.ttf", "number": "duel/AsapCondensed.ttf", "title": "duel/CormorantSC.ttf", "lp": "duel/SairaCondensed.ttf", "text_size": 17, "title_size": 22, "lp_size": 32, "big_size": 56, "small_size": 13},
        "layout": {"lp_foe": BOARD, "lp_mine": move(BOARD, 0, 420), "turn": [934, 280, 1016, 362], "turn_label": [946, 293, 1004, 312], "turn_value": [946, 309, 1004, 347], "pause": [980, 6, 1019, 44], "speed": [936, 6, 975, 44], "recap": [308, 6, 347, 44], "banner": [476, 4, 854, 58],
                   "phase": row(468, 293, 61, 54, 67), "phase_caption": True, "card_layout": 0, "toast": [312, 250]},
        "colors": {"side_base": "#4a2612", "side_line": "#e5b93f", "text": "#ffffff", "muted": "#b9d8cb", "title_text": "#ffffff", "header_text": "#2c1509", "line": "#c08a24", "btn_text": "#24160a", "primary_text": "#2c1509", "danger_text": "#ffffff",
                   "phase_text": "#24160a", "phase_on_text": "#5a1410", "phase_off_text": "#7fae9c", "phase_foe_text": "#4a1f1a", "phase_foe_on_text": "#ffffff", "lp_mine_text": "#ffffff", "lp_foe_text": "#ffffff", "name_mine": "#ffffff", "name_foe": "#ffffff", "count": "#ffe9a8",
                   "trail": "#fff0c4", "low": "#ff6a4a", "turn_label": "#5a3206", "turn_text": "#2c1509", "pause_text": "#2c1509", "atk": "#ffd860", "def": "#9ad4ff", "star": "#ffd860", "scrim": "#03140e88", "ribbon_text": "#5a1410", "ribbon_foe_text": "#ffffff", "shadow": "#00000000",
                   "tint_spell": "#178a6c", "tint_trap": "#a83674", "tint_fusion": "#7446a8", "tint_ritual": "#3370bd", "tint_effect": "#b8622a", "tint_normal": "#9a7b2a", "damage": "#e0242e", "recover": "#1fae5c", "cost": "#2f7fd6"},
        "fx": {"mine": "#5cb0ff", "theirs": "#ff5a5a", "accent": "#ffd860", "dust": "#bfe0c8", "hit": "#ffb03a", "heal": "#8dffb0", "banish": "#c79bff", "additive": True, "shake": 0.9,
               "ink": "#fff0bc", "sub": "#e4f4ea", "edge": "#04200f", "ink_foe": "#fff0bc", "sub_foe": "#fbdcd8", "edge_foe": "#2c0306", "back": "#03130ccc"},
        "field": ("#f0d480", "#04211a"), "skin": {"bg": "#123a2f", "deep": "#0a261e", "raised": "#1f5746", "line": "#c08a24", "ink": "#ffffff", "muted": "#b9d8cb", "gold": "#ffd860", "hot": "#e0a92c", "hot_ink": "#2c1509"},
    },
    "manga": {
        "mat": mat_manga, "frames": frames_manga,
        "fonts": {"text": "duel/AsapCondensed.ttf", "number": "duel/AsapCondensed.ttf", "title": "duel/DelaGothicOne.ttf", "lp": "duel/Phudu.ttf", "text_size": 17, "title_size": 16, "lp_size": 32, "big_size": 46, "small_size": 13},
        "layout": {"lp_foe": BUBBLE, "lp_mine": {**move(BUBBLE, -624, 428)}, "turn": [306, 48, 402, 146], "turn_label": [326, 74, 382, 92], "turn_value": [326, 90, 382, 122], "pause": [980, 6, 1020, 46], "speed": [934, 6, 974, 46], "recap": [306, 4, 346, 44], "banner": [476, 4, 854, 58],
                   "phase": column(930, 214, 90, 54, 61), "phase_caption": True, "card_layout": 1, "menu_column": True, "toast": [312, 300]},
        "colors": {"side_base": "#ffffff", "side_line": "#0a0a0a", "text": "#0a0a0a", "muted": "#3d3d3d", "title_text": "#ffffff", "header_text": "#ffffff", "line": "#0a0a0a", "btn_text": "#0a0a0a", "primary_text": "#ffffff", "danger_text": "#ffffff",
                   "phase_text": "#0a0a0a", "phase_on_text": "#ffffff", "phase_off_text": "#767676", "phase_foe_text": "#2a2a2a", "phase_foe_on_text": "#ffffff", "lp_mine_text": "#0a0a0a", "lp_foe_text": "#ffffff", "name_mine": "#0a0a0a", "name_foe": "#ffffff", "count": "#0a0a0a", "count_edge": "#ffffff",
                   "trail": "#8a8a8a", "low": "#e0002b", "turn_label": "#c40026", "turn_text": "#0a0a0a", "pause_text": "#ffffff", "atk": "#c40026", "def": "#0a3f8f", "star": "#c40026", "scrim": "#00000055", "ribbon_text": "#0a0a0a", "ribbon_foe_text": "#ffffff", "shadow": "#00000000",
                   "mine": "#0b6b34", "foe": "#c40026", "tier_c": "#555555", "tier_b": "#0a58b0", "tier_a": "#7a1fae", "tier_s": "#a86400",
                   "tint_spell": "#0f7a62", "tint_trap": "#a01f66", "tint_fusion": "#6a2fa0", "tint_ritual": "#1f5fae", "tint_effect": "#b0501a", "tint_normal": "#141414", "damage": "#e0002b", "recover": "#0b8a44", "cost": "#0a58b0"},
        "fx": {"mine": "#111111", "theirs": "#e0002b", "accent": "#e0002b", "dust": "#7a7a7a", "hit": "#111111", "heal": "#0b8a44", "banish": "#6a2fa0", "additive": False, "shake": 1.2,
               "ink": "#0a0a0a", "sub": "#1c1c1c", "edge": "#0a0a0a", "ink_foe": "#ffffff", "sub_foe": "#e8e8e8", "edge_foe": "#ffffff", "back": "#ffffffea", "paper": True},
        "field": ("#0a0a0a", "#ffffff"), "skin": {"bg": "#ffffff", "deep": "#f1f1f1", "raised": "#dedede", "line": "#0a0a0a", "ink": "#0a0a0a", "muted": "#4d4d4d", "gold": "#c40026", "hot": "#e0002b", "hot_ink": "#ffffff"},
    },
}


# ------------------------------------------------------------------ the engine's own widgets

def write_skin(dst, name, theme, frames):
    s = theme["skin"]
    plain = lambda n, fill, border, r=6, bw=2: Pic(48, 48).box(0, 0, 48, 48, r, border).box(bw, bw, 48 - bw, 48 - bw, max(1, r - bw), fill).done().save(os.path.join(dst, n + ".png"))
    square = 0 if name == "manga" else 6
    for n, k in (("button", "btn"), ("ButtonPressed", "btn_primary"), ("ButtonDisabled", "btn_off")):
        frames[k][0].save(os.path.join(dst, n + ".png"))
    bs = frames["btn"][1]
    bs = (bs,) * 4 if isinstance(bs, int) else bs
    win = frames["panel"][0]
    ws = frames["panel"][1]
    win.save(os.path.join(dst, "windowbg.png"))
    plain("sunkenpane", s["deep"], s["line"], square)
    plain("TabControl", s["bg"], s["line"], square)
    plain("TabButton", s["raised"], s["line"], square)
    plain("TabButtonPressed", s["hot"], s["line"], square)
    plain("MenuBar", s["raised"], s["line"], square)
    plain("MenuPane", s["bg"], s["line"], square)
    plain("MenuPressed", s["hot"], s["line"], square)
    plain("CheckBox", s["deep"], s["gold"], square, 4)
    plain("CheckBoxDisabled", s["deep"], s["muted"], square, 4)
    plain("gauge1", s["deep"], s["line"], square)
    plain("gauge2", s["hot"], s["line"], square)

    def col(tag, c, a=255):
        r, g, b, _ = rgb(c)
        return f'<{tag} a="{a}" r="{r}" g="{g}" b="{b}" />'
    dark = mix(s["bg"], "#000000", .55)
    dark = "#%02x%02x%02x" % dark[:3]
    glob = [("EGDC_3D_DARK_SHADOW", dark), ("EGDC_3D_SHADOW", s["line"]), ("EGDC_3D_FACE", s["bg"]), ("EGDC_3D_HIGH_LIGHT", s["gold"]), ("EGDC_3D_LIGHT", s["line"]), ("EGDC_ACTIVE_BORDER", s["line"]),
            ("EGDC_ACTIVE_CAPTION", theme["colors"]["header_text"]), ("EGDC_APP_WORKSPACE", s["deep"]), ("EGDC_BUTTON_TEXT", s["ink"]), ("EGDC_GRAY_TEXT", s["muted"]), ("EGDC_HIGH_LIGHT", s["hot"]), ("EGDC_HIGH_LIGHT_TEXT", s["hot_ink"]),
            ("EGDC_INACTIVE_BORDER", s["line"]), ("EGDC_INACTIVE_CAPTION", theme["colors"]["header_text"]), ("EGDC_TOOLTIP", s["ink"]), ("EGDC_TOOLTIP_BACKGROUND", s["bg"]), ("EGDC_SCROLLBAR", s["raised"]), ("EGDC_WINDOW", s["bg"]),
            ("EGDC_WINDOW_SYMBOL", s["gold"]), ("EGDC_ICON", s["gold"]), ("EGDC_ICON_HIGH_LIGHT", s["hot"])]
    fx = theme["fx"]
    c = theme["colors"]
    custom = [("CARDINFO_TYPES_COLOR", c.get("def")), ("CARDINFO_STATS_COLOR", c.get("atk")), ("CARDINFO_ARCHETYPE_TEXT_COLOR", s["gold"]), ("CARDINFO_PASSCODE_SCOPE_TEXT_COLOR", s["muted"]), ("CARDINFO_IMAGE_BACKGROUND", s["deep"]),
              ("DUELFIELD_TURNPLAYER_OUTLINE_COLOR", s["gold"]), ("DUELFIELD_SELECTABLE_CARD_OUTLINE", fx["accent"]), ("DUELFIELD_SELECTABLE_FIELD_OUTLINE", fx["accent"]), ("DUELFIELD_HIGHLIGHTING_CARD_OUTLINE", fx["mine"]),
              ("DUELFIELD_TOOLTIP_TEXT_COLOR", s["ink"]), ("DUELFIELD_TOOLTIP_TEXT_BACKGROUND_COLOR", s["bg"]), ("DUELFIELD_CARD_SELECT_WINDOW_SET_TEXT", s["gold"]), ("DUELFIELD_CARD_SELECT_WINDOW_OVERLAY_TEXT", s["gold"]), ("DUELFIELD_CARD_SELF_WINDOW_BACKGROUND", "#2a5fa8"), ("DUELFIELD_CARD_OPPONENT_WINDOW_BACKGROUND", "#a8303c"),
              ("DUELFIELD_CARD_SELECTED_WINDOW_BACKGROUND", s["hot"]), ("DUELFIELD_ANNOUNCE_TEXT_BACKGROUND_COLOR", s["bg"]), ("DUELFIELD_ANNOUNCE_TEXT_COLOR", s["ink"])]
    brd = lambda v, t="Src": f'<{t}Border tlx="{v[0]}" tly="{v[1]}" brx="{v[2]}" bry="{v[3]}" />'
    # DstBorder is in screen pixels: half the picture's border reads well from 960x540 up to 1440p
    sb = lambda v: brd(v) + brd([max(1, round(x * .6)) for x in v], "Dst")
    p = [8, 8, 8, 8]
    white = '<Color a="255" r="255" g="255" b="255" />'
    xml = f"""<?xml version="1.0"?>
<Skin>
    <Properties><Name data="Goat_{name}" /><Author data="GoatPro" /><Version data="1.0" /><Desc data="Made by tools/make_duel_skins.py" /><Fallback skin="EGST_WINDOWS_CLASSIC" /></Properties>
    <Global guialpha="245">
        {(chr(10) + '        ').join(col(t, v) for t, v in glob)}
        <Caption tbardistancex="4" tbardistancey="6" />
        <WindowButton width="22" />
        {col('CheckBoxColor', s['gold'])}
    </Global>
    <Custom>
        {(chr(10) + '        ').join(col(t, v) for t, v in custom)}
        {col('DUELFIELD_HOVERED', fx['accent'], 95)}
        {col('DUELFIELD_DISABLED_FIELD_COLOR', s['muted'], 180)}
    </Custom>
    <Button texture="button.png">{sb(bs)}
        <Pressed texture="ButtonPressed.png">{sb(bs)}{white}</Pressed>
        <ButtonDisabled texture="ButtonDisabled.png">{sb(bs)}{white}</ButtonDisabled>
    </Button>
    <MenuBar texture="MenuBar.png">{sb(p)}
        <MenuPane texture="MenuPane.png">{sb(p)}{white}</MenuPane>
        <MenuPressed texture="MenuPressed.png">{sb(p)}{white}</MenuPressed>
    </MenuBar>
    <CheckBox texture="CheckBox.png">{sb(p)}<CheckBoxDisabled texture="CheckBoxDisabled.png">{sb(p)}</CheckBoxDisabled></CheckBox>
    <ComboBox texture="sunkenpane.png">{sb(p)}<ComboBoxDisabled texture="ButtonDisabled.png">{sb(p)}</ComboBoxDisabled></ComboBox>
    <SunkenPane texture="sunkenpane.png">{sb(p)}<Color a="235" r="255" g="255" b="255" /></SunkenPane>
    <TabControl texture="TabControl.png">{sb(p)}
        <TabButton texture="TabButton.png">{sb(p)}</TabButton>
        <TabButtonPressed texture="TabButtonPressed.png">{sb(p)}</TabButtonPressed>
    </TabControl>
    <Window texture="windowbg.png">{white}{sb([ws] * 4)}</Window>
    <ProgressBar texture="gauge1.png">{sb(p)}{white}<Filled texture="gauge2.png">{sb(p)}{white}</Filled></ProgressBar>
</Skin>
"""
    with open(os.path.join(dst, "skin.xml"), "w", encoding="utf-8", newline="\n") as f:
        f.write(xml)


# the zones in the engine's field units (materials.cpp): x 1.2 + 1.1 i, monsters 0.8..2.0, spells and traps 2.0..3.2
SIDE_ZONES = [("deck", .24, -3.87), ("grave", .24, -2.55), ("gone", .24, -1.23), ("env", .24, 1.43), ("extra", .24, 2.75),
              ("extra", 6.92, -3.87), ("env", 6.92, -2.55), ("gone", 6.92, .09), ("grave", 6.92, 1.43), ("deck", 6.92, 2.75)]


def zone_board(name, line, fill):
    """Every zone as its own cell, crisp at any phone size; the engine draws it over the mat."""
    global SS
    keep, SS = SS, 2
    U = 150  # pixels per field unit
    p = Pic(10 * U, 8 * U)
    lr, fr = rgb(line)[:3], rgb(fill)[:3]
    c = lambda a, col=lr: tuple(col) + (round(a),)
    X, Y = (lambda x: (x + 1) * U), (lambda y: (y + 4) * U)

    def frame(x0, y0, x1, y1, strong):
        """one cell in the interface's own drawing style"""
        w, h = x1 - x0, y1 - y0
        body = c(118 if strong else 78, fr)
        if name == "battle":
            k = 16
            o = lambda d: [(x0 + k + d * .4, y0 + d), (x1 - d, y0 + d), (x1 - d, y1 - k - d * .4), (x1 - k - d * .4, y1 - d), (x0 + d, y1 - d), (x0 + d, y0 + k + d * .4)]
            p.poly(o(0), body)
            p.line(o(1) + o(1)[:2], c(120 if strong else 70), 1.6)
            q = 26 if strong else 16
            for pts in ([(x1 - q, y0), (x1, y0), (x1, y0 + q)], [(x0, y1 - q), (x0, y1), (x0 + q, y1)]):
                p.line(pts, c(255 if strong else 170), 4)
        elif name == "pharaoh":
            k = 11
            o = lambda d: [(x0 + k + d, y0 + d), (x1 - k - d, y0 + d), (x1 - k - d, y0 + k + d), (x1 - d, y0 + k + d), (x1 - d, y1 - k - d), (x1 - k - d, y1 - k - d), (x1 - k - d, y1 - d), (x0 + k + d, y1 - d), (x0 + k + d, y1 - k - d), (x0 + d, y1 - k - d), (x0 + d, y0 + k + d), (x0 + k + d, y0 + k + d)]
            p.poly(o(0), body)
            p.line(o(1) + o(1)[:2], c(225 if strong else 130), 2.6 if strong else 2)
            if strong:
                p.line(o(8) + o(8)[:2], c(90), 1.4)
        elif name == "map":
            rng = np.random.default_rng(int(x0 * 7 + y0))
            j = lambda: float(rng.normal(0, 1.1))
            p.box(x0, y0, x1, y1, 5, body)
            for a, b in (((x0, y0), (x1, y0)), ((x1, y0), (x1, y1)), ((x1, y1), (x0, y1)), ((x0, y1), (x0, y0))):
                n = 9 if strong else 7
                for i in range(n):  # hand drawn dashes
                    u, v = i / n, (i + (.96 if strong else .6)) / n
                    p.line([(a[0] + (b[0] - a[0]) * u + j(), a[1] + (b[1] - a[1]) * u + j()), (a[0] + (b[0] - a[0]) * v + j(), a[1] + (b[1] - a[1]) * v + j())], c(215 if strong else 165), 3 if strong else 2.4)
        elif name == "table":
            p.box(x0, y0, x1, y1, 14, c(235 if strong else 135)).im.paste(Image.new("RGBA", (round((w - 6) * SS), round((h - 6) * SS)), (0, 0, 0, 0)), (round((x0 + 3) * SS), round((y0 + 3) * SS)))
            m = Pic(p.w, p.h)
            m.box(x0 + 3, y0 + 3, x1 - 3, y1 - 3, 11, body)
            p.im.alpha_composite(m.im)
            if strong:
                for i in range(int(w // 13)):  # stitches
                    for yy in (y0 + 10, y1 - 10):
                        p.line([(x0 + 14 + i * 13, yy), (x0 + 20 + i * 13, yy)], c(90), 1.6)
        else:  # manga: heavy ink with a drop edge
            b = 5 if strong else 3
            if strong:
                p.box(x0 + 5, y0 + 6, x1 + 5, y1 + 6, 0, c(255))
            p.box(x0, y0, x1, y1, 0, c(255))
            p.box(x0 + b, y0 + b, x1 - b, y1 - b, 0, tuple(fr) + (255,))

    def icon(kind, cx, cy, r):
        ink = c(235 if name == "manga" else 165)
        w = r * .13
        circle = lambda rr, n=48, a0=0, a1=6.2832, x=cx, y=cy: [(x + rr * np.cos(a0 + (a1 - a0) * i / n), y + rr * np.sin(a0 + (a1 - a0) * i / n)) for i in range(n + 1)]
        if kind == "deck":
            for d in (.34, 0, -.34):
                x, y = cx - d * r * .5, cy + d * r * .6
                p.line([(x - r * .55, y - r * .1), (x, y - r * .55), (x + r * .55, y - r * .1), (x, y + r * .35), (x - r * .55, y - r * .1), (x, y - r * .55)], ink, w)
        elif kind == "grave":
            p.line([(cx - r * .55, cy + r * .75), (cx - r * .55, cy - r * .15)] + circle(r * .55, 24, 3.1416, 6.2832, cx, cy - r * .15) + [(cx + r * .55, cy + r * .75), (cx - r * .55, cy + r * .75), (cx - r * .55, cy)], ink, w)
            p.line([(cx, cy - r * .35), (cx, cy + r * .4)], ink, w).line([(cx - r * .25, cy - r * .1), (cx + r * .25, cy - r * .1)], ink, w)
        elif kind == "gone":
            p.line(circle(r * .72), ink, w)
            p.line([(cx - r * .3, cy - r * .3), (cx + r * .3, cy + r * .3)], ink, w).line([(cx + r * .3, cy - r * .3), (cx - r * .3, cy + r * .3)], ink, w)
        elif kind == "env":
            p.line([(cx - r * .85, cy + r * .5), (cx - r * .25, cy - r * .4), (cx + r * .1, cy + r * .1), (cx + r * .35, cy - r * .2), (cx + r * .85, cy + r * .5), (cx - r * .85, cy + r * .5), (cx - r * .6, cy + r * .12)], ink, w)
            p.line(circle(r * .17, 20, x=cx + r * .45, y=cy - r * .55), ink, w)
        else:  # extra deck: two halves turning into one
            for a in (0, 3.1416):
                p.line(circle(r * .7, 30, a + .35, a + 2.75), ink, w)
                e = circle(r * .7, 1, a + 2.75, a + 2.75)[0]
                t = a + 2.75 + 1.5708
                for s in (2.5, -2.5):
                    p.line([e, (e[0] + r * .32 * np.cos(t + s), e[1] + r * .32 * np.sin(t + s))], ink, w)

    m = 7  # half of the gap between two cells
    for side in (1, -1):
        for i in range(5):
            x0, x1 = 1.2 + 1.1 * i, 2.3 + 1.1 * i
            for a, b, strong in ((.8, 2.0, True), (2.0, 3.2, False)):
                y0, y1 = sorted((side * a, side * b))
                frame(X(x0) + m, Y(y0) + m, X(x1) - m, Y(y1) - m, strong)
    for kind, x, y in SIDE_ZONES:
        frame(X(x), Y(y), X(x + .75), Y(y + 1.13), False)
        icon(kind, X(x + .375), Y(y + .565), 40)
    out = p.done()
    SS = keep
    return out


def write_fields(tex, line, fill):
    """the engine's zone lines in the theme's colour"""
    lr, fr = np.array(rgb(line)[:3], float), np.array(rgb(fill)[:3], float)
    for n in ("", "2", "3", "4"):
        src = np.asarray(Image.open(os.path.join(BASE_TEX, f"field-transparent{n}.png")).convert("RGBA"), float)
        lum = src[..., :3].mean(-1)
        a = src[..., 3]
        k = np.clip((lum - 30) / 40, 0, 1)
        out = np.zeros_like(src)
        out[..., :3] = fr + (lr - fr) * k[..., None]
        out[..., 3] = np.where(k > .5, np.minimum(a * .95, 235), np.minimum(a * .5, 105))
        im = Image.fromarray(np.clip(out, 0, 255).astype("uint8"), "RGBA")
        for base in ("field", "field-transparent"):
            im.save(os.path.join(tex, base + n + ".png"), optimize=True)


def build(name):
    theme = THEMES[name]
    dst = os.path.join(SKINS, "Goat_" + name)
    tex, duel = os.path.join(dst, "textures"), os.path.join(dst, "duel")
    for d in (tex, duel):
        os.makedirs(d, exist_ok=True)
    frames = {**theme["frames"](), **switches(name)}
    spec = {}
    for key, (im, sl) in frames.items():
        file = key
        for other, s in spec.items():  # the same picture under two names
            if frames[other][0] is im:
                file = s["img"]
        if file == key:
            im.save(os.path.join(duel, key + ".png"), optimize=True)
        spec[key] = {"img": file, **({"slice": list(sl) if isinstance(sl, tuple) else [sl] * 4} if sl else {})}
    theme["mat"](1536, 1024, False).save(os.path.join(tex, "bg.jpg"), quality=88)
    theme["mat"](1600, 900, True).save(os.path.join(tex, "bg_menu.jpg"), quality=86)
    write_fields(tex, *theme["field"])
    zone_board(name, *theme["field"]).save(os.path.join(tex, "field.png"), optimize=True)
    shutil.copyfile(os.path.join(tex, "field.png"), os.path.join(tex, "field-transparent.png"))  # shown with a field spell
    write_skin(dst, name, theme, frames)
    conf = {"fonts": theme["fonts"], "layout": theme["layout"], "colors": theme["colors"], "fx": theme["fx"], "frames": spec}
    with open(os.path.join(dst, "duel.json"), "w", encoding="utf-8", newline="\n") as f:
        f.write("{\n" + ",\n".join(f' "{k}": ' + json.dumps(v) for k, v in conf.items()) + "\n}\n")
    size = sum(os.path.getsize(os.path.join(r, f)) for r, _, fs in os.walk(dst) for f in fs)
    print(f"{name}: {len(spec)} frames, {size // 1024} KB")


# ------------------------------------------------------------------ effect pictures, white on transparent

def write_fx():
    dst = os.path.join(ROOT, "assets", "fx")
    os.makedirs(dst, exist_ok=True)
    def grid(n):
        y, x = np.mgrid[0:n, 0:n]
        dx, dy = (x - n / 2 + .5) / (n / 2), (y - n / 2 + .5) / (n / 2)
        return dx, dy, np.hypot(dx, dy), np.arctan2(dy, dx)
    n = 128
    dx, dy, r, t = grid(n)

    def save(name, alpha):
        a = np.full((*alpha.shape, 4), 255, "uint8")
        a[..., 3] = (np.clip(alpha, 0, 1) * 255).astype("uint8")
        Image.fromarray(a, "RGBA").save(os.path.join(dst, name + ".png"), optimize=True)
    fall = np.clip(1 - r, 0, 1)
    save("glow", fall ** 2.2)
    save("ring", np.exp(-((r - .84) / .055) ** 2) + .35 * np.exp(-((r - .74) / .12) ** 2) * (r < .84))
    save("spark", np.exp(-(dy / .16) ** 2) * np.clip(1 - np.abs(dx), 0, 1) ** .8 * np.clip(1.2 + dx * .4, 0, 1))
    save("slash", np.exp(-((dy - .1 * dx * dx) / (.085 * np.clip(1 - dx * dx, .02, 1))) ** 2) * (np.abs(dx) < 1) + .35 * np.exp(-((dy - .1 * dx * dx) / (.2 * np.clip(1 - dx * dx, .02, 1))) ** 2))
    shard = Pic(n, n).poly([(30, 14), (104, 40), (88, 112), (22, 82)], "#ffffff").done()
    save("shard", np.asarray(shard)[..., 3] / 255 * (.72 + .28 * (dx - dy > 0)))
    cloud = noise(n, n, 34, 5, 4)
    save("smoke", np.clip(1 - r, 0, 1) ** 1.1 * (.35 + .9 * cloud))
    save("star", np.clip(.09 / (np.abs(dx) * 5 + .09) * .09 / (np.abs(dy) * 5 + .09) * 26 * fall, 0, 1) + fall ** 5)
    rng = np.random.default_rng(6)
    _, _, r, t = grid(512)  # drawn half a screen tall behind "You win!"
    rays = np.zeros_like(r)
    for i in range(18):
        a, w, ln = i / 18 * 2 * math.pi + rng.uniform(-.12, .12), rng.uniform(.05, .11), rng.uniform(.62, 1)
        d = np.angle(np.exp(1j * (t - a)))
        rays = np.maximum(rays, np.clip(1 - np.abs(d) / (w * np.clip(1.15 - r / ln, 0, 1) + 1e-4), 0, 1) * (r < ln))
    save("burst", np.clip(rays * 1.6, 0, 1) * np.clip((1 - r) * 3, 0, 1) + np.clip(1 - r, 0, 1) ** 6)
    _, _, r, t = grid(n)
    arrow = Pic(n, n).poly([(22, 14), (70, 14), (118, 64), (70, 114), (22, 114), (70, 64)], "#ffffff").done()
    save("arrow", np.asarray(arrow)[..., 3] / 255)
    ticks = np.abs(((t / (math.pi / 2) + .5) % 1) - .5) * (math.pi / 2) * r  # distance to the nearest axis
    save("reticle", np.exp(-((r - .7) / .035) ** 2) * (ticks > .13) + (np.abs(r - .8) < .17) * (ticks < .045) + .25 * np.exp(-((r - .7) / .13) ** 2))
    bx = np.maximum(np.abs(dx), np.abs(dy))
    edge = 1 / 1.24
    save("frame", np.where(bx > edge, np.exp(-((bx - edge) / .07) ** 2), np.exp(-((edge - bx) / .035) ** 2) + .16))
    save_halo(dst)
    print("fx: 12 pictures")


def save_halo(dst):
    """The light around a card that can be used now (gframe/duel_qol.cpp): a card of 0.7 x 1 with a margin of 0.15."""
    k = 160  # pixels per field unit
    w, h = round(1.0 * k), round(1.3 * k)
    y, x = np.mgrid[0:h, 0:w]
    qx, qy = np.abs(x + .5 - w / 2) / k - (.35 - .02), np.abs(y + .5 - h / 2) / k - (.5 - .02)
    d = np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - .02  # distance to the card's edge
    a = np.where(d > 0, .95 * np.exp(-(d / .062) ** 2) + .55 * np.exp(-((d - .012) / .012) ** 2), np.clip(1 + d / .03, 0, 1))
    a *= np.clip((.148 - d) / .03, 0, 1)
    im = np.full((h, w, 4), 255, "uint8")
    im[..., 3] = (np.clip(a, 0, 1) * 255).astype("uint8")
    Image.fromarray(im, "RGBA").save(os.path.join(dst, "halo.png"), optimize=True)


if __name__ == "__main__":
    names = sys.argv[1:] or list(THEMES)
    with ProcessPoolExecutor(5) as pool:
        list(pool.map(build, [nm for nm in names if nm != "fx"]))
    if not sys.argv[1:] or "fx" in names:
        write_fx()
