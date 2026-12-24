"""Draws the 16 booster packs of the shop into assets/packs/<code>.webp: a foil bag with crimped, serrated ends,
the picture of the set's best known monster over the whole front, and the set code in big letters.
No price and no rank on the picture: those live in data/packs.json and may change.

    python tools/make_pack_covers.py [CODE ...]
"""
import json
import math
import os
import random
import sys
from concurrent.futures import ProcessPoolExecutor

from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PICS = os.path.join(ROOT, "engine", "runtime", "pics")
OUT = os.path.join(ROOT, "assets", "packs")
FONT = os.path.join(ROOT, "assets", "fonts", "duel", "SairaCondensed.ttf")
S = 2  # drawn twice as large, then made smaller
W, H = 400, 600

# the monster on the front, the colour of the foil, where the picture is cut (0 = left, 1 = right)
COVER = {
    "LOB": ("Blue-Eyes White Dragon", (38, 116, 226), 0.5),
    "MRD": ("Summoned Skull", (128, 74, 214), 0.5),
    "MRL": ("Relinquished", (196, 52, 160), 0.5),
    "PSV": ("Jinzo", (44, 160, 92), 0.5),
    "LON": ("The Masked Beast", (78, 76, 206), 0.5),
    "LOD": ("Dark Ruler Ha Des", (200, 44, 58), 0.5),
    "PGD": ("Lava Golem", (232, 134, 24), 0.5),
    "MFC": ("Dark Magician Girl", (46, 134, 232), 0.5),
    "DCR": ("Vampire Lord", (150, 26, 70), 0.5),
    "IOC": ("Black Luster Soldier - Envoy of the Beginning", (28, 152, 200), 0.5),
    "AST": ("Archlord Zerato", (222, 176, 44), 0.5),
    "SOD": ("Horus the Black Flame Dragon LV8", (218, 84, 34), 0.5),
    "RDS": ("Thestalos the Firestorm Monarch", (206, 52, 32), 0.5),
    "FET": ("Sacred Phoenix of Nephthys", (238, 104, 22), 0.5),
    "TLM": ("Ancient Gear Golem", (150, 118, 72), 0.5),
    "LEG": ("Obelisk the Tormentor", (40, 78, 200), 0.5),
}
LIGHT = (255, 214, 10)


def font(size, weight=800):
    f = ImageFont.truetype(FONT, size)
    try:
        f.set_variation_by_axes([weight])
    except (OSError, AttributeError):
        pass  # a font with one weight only
    return f


def mix(a, b, t):
    return tuple(round(x + (y - x) * t) for x, y in zip(a, b))


def ramp(w, h, stops, vertical=True):
    """A smooth run of (position 0..1, value 0..255) as a mask."""
    n = h if vertical else w
    line = Image.new("L", (1, n) if vertical else (n, 1))
    px = line.load()
    for i in range(n):
        t = i / max(1, n - 1)
        v = stops[-1][1]
        for (a, x), (b, y) in zip(stops, stops[1:]):
            if t <= b:
                k = 0 if b == a else max(0.0, (t - a) / (b - a))
                k = k * k * (3 - 2 * k)
                v = x + (y - x) * k
                break
        px[(0, i) if vertical else (i, 0)] = int(v)
    return line.resize((w, h))


def art_of(card_id):
    im = Image.open(os.path.join(PICS, f"{card_id}.jpg")).convert("RGB")
    k = im.width / 421
    return im.crop((round(51 * k), round(111 * k), round(370 * k), round(430 * k)))


def shape(w, h, crimp):
    """The bag: straight sides, small teeth at both ends."""
    m = Image.new("L", (w, h), 0)
    d = ImageDraw.Draw(m)
    teeth, tooth = 26, 7 * S
    step = w / teeth
    pts = []
    for i in range(teeth):
        pts += [(i * step, tooth), ((i + 0.5) * step, 0)]
    pts += [(w, tooth), (w, h - tooth)]
    for i in range(teeth, 0, -1):
        pts += [((i - 0.5) * step, h), ((i - 1) * step, h - tooth)]
    d.polygon(pts, fill=255)
    return m


def cover(code, name_en, card_id):
    _, accent, cut = COVER[code]
    w, h = W * S, H * S
    crimp = 46 * S
    dark = mix(accent, (6, 8, 26), 0.74)
    im = Image.new("RGB", (w, h), dark)

    # the picture over the whole front, a little larger than the bag
    art = art_of(card_id)
    side = round(h * 0.86)
    art = art.resize((side, side), Image.Resampling.LANCZOS)
    art = ImageEnhance.Color(ImageEnhance.Contrast(art).enhance(1.12)).enhance(1.14)
    im.paste(art, (round((w - side) * cut), crimp - 6 * S))

    # the foil colour comes up from below and down from the end
    im = Image.composite(Image.new("RGB", (w, h), dark), im, ramp(w, h, [(0, 235), (0.07, 200), (0.24, 0), (0.5, 0), (0.77, 236), (1, 255)]))
    im = Image.composite(Image.new("RGB", (w, h), accent), im, ramp(w, h, [(0, 0), (0.5, 0), (0.72, 62), (1, 30)]))

    # one slanted band behind the letters
    band = Image.new("L", (w, h), 0)
    ImageDraw.Draw(band).polygon([(0, h * 0.70), (w, h * 0.655), (w, h * 0.675), (0, h * 0.72)], fill=255)
    im.paste(Image.new("RGB", (w, h), LIGHT), (0, 0), band)

    d = ImageDraw.Draw(im)
    big = font(106 * S)
    x0 = 26 * S
    d.text((x0 + 4 * S, h * 0.722 + 4 * S), code, font=big, fill=(4, 6, 20), anchor="lt")
    d.text((x0, h * 0.722), code, font=big, fill=(255, 255, 255), anchor="lt")
    small, size = None, 25
    while size > 12:
        small = font(size * S, 700)
        if d.textlength(name_en.upper(), font=small) <= w - 2 * x0:
            break
        size -= 1
    d.text((x0 + 2 * S, h * 0.898), name_en.upper(), font=small, fill=mix(accent, (255, 255, 255), 0.72), anchor="ls")

    # crimped ends: fine ridges of metal in the colour of the set
    metal = Image.new("RGB", (w, crimp))
    px = metal.load()
    for x in range(w):
        r = 0.5 + 0.5 * math.cos(x / S * 2 * math.pi / 5.2)
        c = mix(mix(accent, (10, 12, 34), 0.52), mix(accent, (255, 255, 255), 0.62), r * r)
        for y in range(crimp):
            px[x, y] = c
    edge = ramp(w, crimp, [(0, 0), (0.75, 0), (1, 120)])
    for y in (0, h - crimp):
        im.paste(metal, (0, y))
        im.paste(Image.new("RGB", (w, crimp), (4, 6, 20)), (0, y), edge if y == 0 else edge.transpose(Image.Transpose.FLIP_TOP_BOTTOM))
    d.line([(0, crimp), (w, crimp)], fill=mix(accent, (255, 255, 255), 0.45), width=S)
    d.line([(0, h - crimp), (w, h - crimp)], fill=mix(accent, (255, 255, 255), 0.45), width=S)

    # the bag is round: dark at the sides, two long lights, and some creases near the ends
    im = Image.composite(Image.new("RGB", (w, h), (2, 4, 16)), im, ramp(w, h, [(0, 150), (0.07, 40), (0.16, 0), (0.86, 0), (0.95, 60), (1, 170)], vertical=False))
    im = Image.composite(Image.new("RGB", (w, h), (255, 255, 255)), im, ramp(w, h, [(0, 0), (0.05, 0), (0.095, 66), (0.15, 0), (0.80, 0), (0.88, 38), (0.93, 0), (1, 0)], vertical=False))
    rng = random.Random(code)
    crease = Image.new("L", (w, h), 0)
    cd = ImageDraw.Draw(crease)
    for _ in range(26):
        top = rng.random() < 0.5
        x = rng.uniform(0.04, 0.96) * w
        length = rng.uniform(18, 62) * S
        y = crimp if top else h - crimp
        cd.line([(x, y), (x + rng.uniform(-14, 14) * S, y + (length if top else -length))], fill=rng.randint(60, 130), width=rng.choice([S, 2 * S]))
    crease = crease.filter(ImageFilter.GaussianBlur(1.7 * S))
    im = Image.composite(Image.new("RGB", (w, h), (255, 255, 255)), im, crease)

    # one slanted glare across the front
    glare = Image.new("L", (w, h), 0)
    gd = ImageDraw.Draw(glare)
    gd.polygon([(w * 0.42, crimp), (w * 0.60, crimp), (w * 0.10, h - crimp), (-w * 0.08, h - crimp)], fill=30)
    gd.polygon([(w * 0.66, crimp), (w * 0.70, crimp), (w * 0.20, h - crimp), (w * 0.16, h - crimp)], fill=38)
    im = ImageChops.screen(im, Image.merge("RGB", [glare.filter(ImageFilter.GaussianBlur(3 * S))] * 3))

    out = im.convert("RGBA")
    out.putalpha(shape(w, h, crimp))
    return out.resize((W, H), Image.Resampling.LANCZOS)


def draw(job):
    code, name_en, card_id = job
    cover(code, name_en, card_id).save(os.path.join(OUT, f"{code}.webp"), "WEBP", quality=86, method=6)


def main():
    packs = json.load(open(os.path.join(ROOT, "data", "packs.json"), encoding="utf-8"))
    ids = {c["name_en"]: c["id"] for c in json.load(open(os.path.join(ROOT, "data", "catalog.json"), encoding="utf-8"))["cards"]}
    want = set(sys.argv[1:])
    os.makedirs(OUT, exist_ok=True)
    jobs = [(p["code"], p["name_en"], ids[COVER[p["code"]][0]]) for p in packs if not want or p["code"] in want]
    with ProcessPoolExecutor(6) as ex:
        list(ex.map(draw, jobs))
    print(f"Drew {len(jobs)} pack covers.")


if __name__ == "__main__":
    main()
