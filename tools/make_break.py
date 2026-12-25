"""The word BREAK (rule of the duel core: a combo that repeats 10 times by itself is cut) and its sound.

    python tools/make_break.py      -> assets/fx/break.png, engine/runtime/sound/break.wav

gframe/duel_scene.cpp cuts the picture into shards itself; the sound hits at 0 s and shatters at BREAK_SHATTER.
"""
import os
import wave

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONT = os.path.join(ROOT, "assets", "fonts", "duel", "SairaCondensed.ttf")
W, H, SKEW, GAP = 1024, 352, .2, 6
BREAK_SHATTER = .42  # seconds, the same as in duel_scene.cpp
SR = 44100


def picture():
    k = 2  # drawn twice as large
    font = ImageFont.truetype(FONT, 330 * k)
    try:
        font.set_variation_by_axes([900])
    except (OSError, NotImplementedError):
        pass
    word = Image.new("L", (W * k, H * k))
    d = ImageDraw.Draw(word)
    widths = [d.textlength(c, font=font) for c in "BREAK"]
    x = (W * k - sum(widths) - GAP * k * 4) / 2 - SKEW * 20 * k
    top, bottom = font.getbbox("BREAK")[1], font.getbbox("BREAK")[3]
    for c, w in zip("BREAK", widths):
        d.text((x, (H * k - (bottom - top)) / 2 - top), c, font=font, fill=255)
        x += w + GAP * k
    word = word.transform(word.size, Image.AFFINE, (1, SKEW, -SKEW * H * k / 2, 0, 1, 0), Image.BICUBIC)
    a = np.asarray(word, float) / 255
    grow = lambda r: np.asarray(word.filter(ImageFilter.MaxFilter(r)), float) / 255
    blur = lambda im, r: np.asarray(Image.fromarray((np.clip(im, 0, 1) * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(r)), float) / 255
    edge, rim = grow(31), grow(13)
    halo = blur(edge, 26)
    y = np.linspace(0, 1, H * k)[:, None] * np.ones((1, W * k))
    t = np.clip((y - .16) / .68, 0, 1)
    # hot metal: white above, gold, then red; a hard line in the middle like the lettering of the interface
    stops = [(0, (255, 255, 246)), (.44, (255, 224, 128)), (.5, (255, 150, 44)), (.74, (240, 58, 30)), (1, (150, 14, 26))]
    rgb = np.stack([np.interp(t, [s for s, _ in stops], [c[i] for _, c in stops]) for i in range(3)], -1)
    light = np.clip(blur(a, 5) - np.roll(blur(a, 5), (7, 5), (0, 1)), 0, 1)[..., None]
    rgb = np.clip(rgb + light * 150, 0, 255)
    out = np.zeros((H * k, W * k, 4))
    out[..., :3] = (255, 74, 30)
    out[..., 3] = np.clip(halo * .75, 0, 1)

    def over(color, alpha):
        alpha = alpha[..., None]
        under = out[..., 3:]
        total = alpha + under * (1 - alpha)
        out[..., :3] = np.where(total > 0, (np.asarray(color, float) * alpha + out[..., :3] * under * (1 - alpha)) / np.maximum(total, 1e-6), 0)
        out[..., 3:] = total
    over((26, 6, 10), blur(edge, 1.5))
    over((255, 214, 150), blur(rim, 1))
    over(rgb, a)
    fade = np.clip(np.minimum(np.arange(W * k), np.arange(W * k)[::-1]) / 40, 0, 1)[None, :] * np.clip(np.minimum(np.arange(H * k), np.arange(H * k)[::-1]) / 30, 0, 1)[:, None]
    out[..., 3] *= fade
    out[..., 3] *= 255
    Image.fromarray(np.clip(out, 0, 255).astype("uint8"), "RGBA").resize((W, H), Image.LANCZOS).save(os.path.join(ROOT, "assets", "fx", "break.png"), optimize=True)


def sound():
    rng = np.random.default_rng(10)
    n = int(SR * 1.75)
    out = np.zeros(n)

    def put(at, wave_):
        i = int(at * SR)
        m = min(len(wave_), n - i)
        out[i:i + m] += wave_[:m]
    t = np.arange(int(SR * .6)) / SR
    # the word lands: a low drop and a dry crack
    put(0, np.sin(2 * np.pi * (46 * t + 34 * (1 - np.exp(-t * 26)))) * np.exp(-t * 8) * .9)
    put(0, rng.normal(0, 1, len(t)) * np.exp(-t * 70) * .5)
    for at in (.13, .21, .27, .33, .37):  # cracks run through it
        c = np.arange(int(SR * .05)) / SR
        put(at, rng.normal(0, 1, len(c)) * np.exp(-c * 190) * (.18 + at * .5))
    # it bursts: noise that gets duller and a rain of glass
    b = np.arange(int(SR * 1.2)) / SR
    noise = rng.normal(0, 1, len(b))
    bright = noise - np.concatenate([[0], noise[:-1]]) * .85
    put(BREAK_SHATTER, bright * np.exp(-b * 9) * .42)
    put(BREAK_SHATTER, np.sin(2 * np.pi * 62 * b) * np.exp(-b * 11) * .8)
    for _ in range(70):
        at = BREAK_SHATTER + rng.exponential(.17)
        f, dur = rng.uniform(2300, 8200), rng.uniform(.05, .28)
        g = np.arange(int(SR * dur)) / SR
        ring = sum(np.sin(2 * np.pi * f * m * g + rng.uniform(0, 6)) / (i + 1) for i, m in enumerate((1, 1.53, 2.41)) if f * m < 18000)
        if at < 1.6:
            put(at, ring * np.exp(-g * 9 / dur) * rng.uniform(.03, .11) * np.exp(-(at - BREAK_SHATTER) * 1.6))
    out = np.tanh(out * 1.15)
    out *= .82 / np.abs(out).max()
    out[-2000:] *= np.linspace(1, 0, 2000)
    with wave.open(os.path.join(ROOT, "engine", "runtime", "sound", "break.wav"), "w") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((out * 32767).astype("<i2").tobytes())


if __name__ == "__main__":
    picture()
    sound()
