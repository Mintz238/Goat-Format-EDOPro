"""Draws the two faces of the story of "The Torn Book" (AI_modify): the Shadow of the player and the Keeper of the Book.

  python tools/make_shadow_art.py     -> assets/characters/shadow.png, assets/characters/phantom_duelist.png
Then run tools/make_portraits.py for the lobby's portraits.
"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "characters")
N = 1024  # drawn at twice the size
rng = np.random.default_rng(7)


def noise(scale, seed):
    r = np.random.default_rng(seed)
    a = Image.fromarray((r.random((scale, scale)) * 255).astype("uint8")).resize((N, N), Image.BICUBIC)
    return np.asarray(a, dtype=np.float32) / 255


def clouds(seed):
    return sum(noise(s, seed + s) * w for s, w in ((4, .5), (9, .27), (22, .15), (50, .08)))


def paint(mask, colour):
    im = Image.new("RGBA", (N, N), colour + (0,))
    im.putalpha(mask)
    return im


def bust(hair):
    """Head and shoulders as a mask."""
    m = Image.new("L", (N, N), 0)
    d = ImageDraw.Draw(m)
    d.ellipse((372, 250, 652, 610), fill=255)                       # head
    d.rectangle((450, 560, 574, 700), fill=255)                     # neck
    d.polygon([(450, 640), (574, 640), (700, 700), (860, 770), (930, 1024), (94, 1024), (164, 770), (324, 700)], fill=255)
    for pts in hair:
        d.polygon(pts, fill=255)
    return m


def ripple(mask, strength, seed):
    """Pulls the edge of a mask about, like smoke."""
    a = np.asarray(mask)
    dx = (clouds(seed) - .5) * strength
    dy = (clouds(seed + 77) - .5) * strength
    y, x = np.mgrid[0:N, 0:N]
    return Image.fromarray(a[np.clip(y + dy, 0, N - 1).astype(int), np.clip(x + dx, 0, N - 1).astype(int)])


def paper(seed, light, dark):
    """A page seen in the dark: fibres, lines of writing, brighter in the middle."""
    y, x = np.mgrid[0:N, 0:N]
    glow = np.exp(-(((x - 512) / 430) ** 2 + ((y - 470) / 430) ** 2))
    t = np.clip(glow * .95 + (clouds(seed) - .5) * .35, 0, 1)[..., None]
    img = np.array(dark) * (1 - t) + np.array(light) * t
    return Image.fromarray(np.clip(img, 0, 255).astype("uint8")).convert("RGBA")


def writing(img, colour, seed):
    d = ImageDraw.Draw(img)
    r = np.random.default_rng(seed)
    for row in range(110, 1000, 34):
        x = 70
        while x < 950:
            w = int(r.integers(14, 74))
            if r.random() < .84:
                d.line((x, row, x + w, row + int(r.integers(-2, 3))), fill=colour, width=5)
            x += w + 14


def shadow():
    img = paper(3, (196, 186, 214), (16, 11, 28))
    lay = Image.new("RGBA", (N, N), (0, 0, 0, 0))
    writing(lay, (38, 26, 56, 105), 5)
    img.alpha_composite(lay)
    hair = [
        [(380, 400), (300, 250), (400, 300)], [(392, 330), (352, 150), (470, 262)], [(440, 290), (470, 96), (548, 262)],
        [(520, 280), (626, 122), (616, 316)], [(590, 320), (728, 222), (646, 400)], [(626, 390), (736, 372), (640, 470)],
    ]
    base = bust(hair)
    # smoke around the figure
    for k, (blur, a) in enumerate(((60, 200), (28, 215), (9, 235))):
        m = ripple(base, 190 - k * 55, 20 + k).filter(ImageFilter.GaussianBlur(blur))
        img.alpha_composite(paint(m.point(lambda v, a=a: v * a // 255), (10, 6, 18)))
    body = ripple(base, 36, 31).filter(ImageFilter.GaussianBlur(2))
    img.alpha_composite(paint(body, (7, 4, 13)))
    # cold light on one edge
    edge = Image.fromarray(np.clip(np.asarray(body, dtype=np.int16) - np.asarray(body.transform((N, N), Image.AFFINE, (1, 0, 9, 0, 1, 7)), dtype=np.int16), 0, 255).astype("uint8")).filter(ImageFilter.GaussianBlur(3))
    img.alpha_composite(paint(edge.point(lambda v: v * 5 // 6), (170, 140, 235)))
    # the tear: a jagged white line through the chest, light behind it
    pts, x = [], 250
    y = 1010
    r = np.random.default_rng(12)
    while y > 600:
        pts.append((x, y))
        x += int(r.integers(8, 58))
        y -= int(r.integers(26, 60))
    for w, col, blur in ((34, (190, 150, 255, 150), 18), (11, (240, 230, 255, 255), 1)):
        t = Image.new("RGBA", (N, N), (0, 0, 0, 0))
        ImageDraw.Draw(t).line(pts, fill=col, width=w, joint="curve")
        img.alpha_composite(t.filter(ImageFilter.GaussianBlur(blur)))
    # eyes
    for blur, col in ((26, (200, 170, 255, 255)), (9, (235, 225, 255, 255)), (1, (255, 255, 255, 255))):
        e = Image.new("RGBA", (N, N), (0, 0, 0, 0))
        d = ImageDraw.Draw(e)
        d.polygon([(420, 428), (492, 452), (486, 474), (428, 458)], fill=col)
        d.polygon([(604, 428), (532, 452), (538, 474), (596, 458)], fill=col)
        img.alpha_composite(e.filter(ImageFilter.GaussianBlur(blur)))
    return img


def keeper():
    img = paper(9, (92, 62, 150), (18, 10, 36))
    # rings of a clock face
    ring = Image.new("RGBA", (N, N), (0, 0, 0, 0))
    d = ImageDraw.Draw(ring)
    d.ellipse((88, 6, 936, 854), outline=(214, 170, 90, 200), width=7)
    d.ellipse((128, 46, 896, 814), outline=(214, 170, 90, 90), width=3)
    for i in range(24):
        a = i * np.pi / 12
        r0 = 384 if i % 2 else 362
        d.line((512 + np.cos(a) * r0, 430 + np.sin(a) * r0, 512 + np.cos(a) * 424, 430 + np.sin(a) * 424), fill=(214, 170, 90, 190), width=6)
    img.alpha_composite(ring)
    # loose pages in the air
    r = np.random.default_rng(4)
    for x, y, w, rot in ((118, 250, 92, 24), (880, 330, 104, -18), (180, 560, 70, -34), (846, 586, 76, 28), (238, 92, 60, 52)):
        pg = Image.new("RGBA", (w * 2, w * 2), (0, 0, 0, 0))
        q = ImageDraw.Draw(pg)
        q.polygon([(w * .5, w * .4), (w * 1.5, w * .44), (w * 1.46, w * 1.2), (w * 1.38, w * 1.55), (w * 1.1, w * 1.5), (w * .8, w * 1.62), (w * .52, w * 1.5)], fill=(232, 220, 190, 235))
        for k in range(6):
            q.line((w * .62, w * (.58 + k * .14), w * (1.36 - r.random() * .3), w * (.58 + k * .14)), fill=(120, 92, 70, 190), width=3)
        img.alpha_composite(pg.rotate(rot, resample=Image.BICUBIC), (x - w, y - w))
    # robe and hood
    m = Image.new("L", (N, N), 0)
    d = ImageDraw.Draw(m)
    d.polygon([(512, 70), (650, 134), (744, 306), (776, 604), (930, 744), (1010, 1024), (14, 1024), (94, 744), (248, 604), (280, 306), (374, 134)], fill=255)
    robe = m.filter(ImageFilter.GaussianBlur(3))
    y, x = np.mgrid[0:N, 0:N]
    fold = (np.sin(x / 34 + np.sin(y / 120) * 1.4) * .5 + .5) * np.clip((y - 560) / 460, 0, 1)
    shade = np.stack([24 + fold * 26, 16 + fold * 17, 42 + fold * 36], -1)
    cloth = Image.fromarray(shade.astype("uint8")).convert("RGBA")
    cloth.putalpha(robe)
    img.alpha_composite(cloth)
    trim = Image.new("RGBA", (N, N), (0, 0, 0, 0))
    d = ImageDraw.Draw(trim)
    d.line([(262, 640), (280, 306), (374, 134), (512, 70), (650, 134), (744, 306), (762, 640)], fill=(222, 176, 92, 255), width=13, joint="curve")
    img.alpha_composite(trim)
    # the dark inside the hood, and a mask of plain paper
    d = ImageDraw.Draw(img)
    d.ellipse((338, 180, 686, 640), fill=(4, 2, 9, 255))
    mask = Image.new("RGBA", (N, N), (0, 0, 0, 0))
    q = ImageDraw.Draw(mask)
    q.polygon([(398, 268), (512, 240), (626, 268), (636, 430), (588, 560), (512, 606), (436, 560), (388, 430)], fill=(236, 226, 202, 255))
    q.polygon([(512, 240), (626, 268), (636, 430), (588, 560), (512, 606)], fill=(206, 192, 164, 255))
    img.alpha_composite(mask.filter(ImageFilter.GaussianBlur(1)))
    d = ImageDraw.Draw(img)
    d.polygon([(424, 392), (490, 418), (484, 446), (432, 432)], fill=(20, 10, 30, 255))
    d.polygon([(600, 392), (534, 418), (540, 446), (592, 432)], fill=(20, 10, 30, 255))
    # the eye of the book on the brow, a crack down one cheek
    d.polygon([(512, 280), (552, 346), (472, 346)], outline=(168, 112, 36, 255), width=6)
    d.ellipse((500, 316, 524, 340), fill=(168, 112, 36, 255))
    d.line([(596, 470), (580, 506), (592, 530), (570, 566)], fill=(110, 86, 62, 255), width=5, joint="curve")
    glow = Image.new("RGBA", (N, N), (0, 0, 0, 0))
    q = ImageDraw.Draw(glow)
    q.ellipse((446, 408, 474, 436), fill=(255, 214, 110, 255))
    q.ellipse((550, 408, 578, 436), fill=(255, 214, 110, 255))
    img.alpha_composite(glow.filter(ImageFilter.GaussianBlur(12)))
    img.alpha_composite(glow.filter(ImageFilter.GaussianBlur(3)))
    # the book held at the chest
    d = ImageDraw.Draw(img)
    d.polygon([(300, 800), (500, 836), (512, 842), (524, 836), (724, 800), (740, 1000), (512, 1040), (284, 1000)], fill=(70, 34, 24, 255))
    d.polygon([(318, 786), (506, 822), (506, 1012), (306, 978)], fill=(238, 228, 200, 255))
    d.polygon([(706, 786), (518, 822), (518, 1012), (648, 990), (664, 940), (700, 916), (690, 872), (716, 840)], fill=(228, 216, 184, 255))
    for k in range(6):
        d.line((336, 822 + k * 27, 486, 850 + k * 27), fill=(140, 112, 86, 255), width=4)
        d.line((538, 850 + k * 24, 664 - k * 6, 826 + k * 24), fill=(140, 112, 86, 255), width=4)
    return img


for name, im in (("shadow", shadow()), ("phantom_duelist", keeper())):
    im.convert("RGB").resize((512, 512), Image.LANCZOS).save(os.path.join(OUT, name + ".png"), optimize=True)
    print(name)
