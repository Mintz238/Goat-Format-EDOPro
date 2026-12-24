import json
import math
import os
import random
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageEnhance

ROOT = r"c:\Users\Mintz\Downloads\New folder (5)\goat-pro"
DATA = os.path.join(ROOT, "data")
PICS = os.path.join(ROOT, "engine", "runtime", "pics")
CHARS_DIR = os.path.join(ROOT, "assets", "characters")
MATS_DIR = os.path.join(ROOT, "assets", "mats")

os.makedirs(CHARS_DIR, exist_ok=True)
os.makedirs(MATS_DIR, exist_ok=True)
os.makedirs(PACKS_DIR, exist_ok=True)

def load_font(size, bold=False):
    candidates = [
        r"C:\Windows\Fonts\segoeuib.ttf" if bold else r"C:\Windows\Fonts\segoeui.ttf",
        r"C:\Windows\Fonts\georgiab.ttf" if bold else r"C:\Windows\Fonts\georgia.ttf",
        r"C:\Windows\Fonts\arialbd.ttf" if bold else r"C:\Windows\Fonts\arial.ttf",
    ]
    for path in candidates:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size)
            except Exception:
                pass
    return ImageFont.load_default()

def crop_card_artwork(card_id):
    p = os.path.join(PICS, f"{card_id}.jpg")
    if not os.path.exists(p):
        return None
    im = Image.open(p).convert("RGB")
    w, h = im.size
    # Classic YGO card artwork frame crop
    return im.crop((int(w * 0.125), int(h * 0.185), int(w * 0.875), int(h * 0.695)))

def make_stone_bg(w, h, base_rgb, accent_rgb, seed=1):
    rng = random.Random(seed)
    img = Image.new("RGB", (w, h), base_rgb)
    px = img.load()
    # Vertical gradient + subtle noise
    for y in range(h):
        vy = abs(y - h * 0.45) / (h * 0.55)
        for x in range(w):
            vx = abs(x - w * 0.5) / (w * 0.5)
            d = min(1.0, math.hypot(vx * 0.85, vy * 0.85))
            n = rng.randint(-7, 7)
            r = int(max(0, min(255, base_rgb[0] * (1.15 - 0.55 * d) + accent_rgb[0] * (0.28 * (1 - d)) + n)))
            g = int(max(0, min(255, base_rgb[1] * (1.15 - 0.55 * d) + accent_rgb[1] * (0.28 * (1 - d)) + n)))
            b = int(max(0, min(255, base_rgb[2] * (1.15 - 0.55 * d) + accent_rgb[2] * (0.28 * (1 - d)) + n)))
            px[x, y] = (r, g, b)
    return img

def draw_millennium_eye(draw, cx, cy, r, color, width=2):
    # Outer triangle
    pts = [
        (cx, cy - r),
        (cx - int(r * 0.92), cy + int(r * 0.72)),
        (cx + int(r * 0.92), cy + int(r * 0.72)),
    ]
    draw.polygon(pts, outline=color, width=width)
    # Eye almond
    draw.arc([cx - int(r * 0.45), cy - int(r * 0.18), cx + int(r * 0.45), cy + int(r * 0.42)], 190, 350, fill=color, width=width)
    draw.arc([cx - int(r * 0.45), cy - int(r * 0.02), cx + int(r * 0.45), cy + int(r * 0.58)], 10, 170, fill=color, width=width)
    draw.ellipse([cx - int(r * 0.12), cy + int(r * 0.10), cx + int(r * 0.12), cy + int(r * 0.34)], outline=color, width=width)

def draw_gold_frame(draw, w, h, pad=10, accent=(214, 173, 84)):
    dark_gold = (120, 88, 32)
    draw.rectangle([pad, pad, w - pad, h - pad], outline=dark_gold, width=4)
    draw.rectangle([pad + 5, pad + 5, w - pad - 5, h - pad - 5], outline=accent, width=2)
    c = 22
    for (x0, y0, sx, sy) in [(pad, pad, 1, 1), (w - pad, pad, -1, 1), (pad, h - pad, 1, -1), (w - pad, h - pad, -1, -1)]:
        draw.line([(x0, y0 + sy * c), (x0 + sx * c, y0)], fill=accent, width=3)
        draw.rectangle([x0 - 3, y0 - 3, x0 + 3, y0 + 3], fill=accent)

CHAR_PALETTES = {
    "anzu": ((26, 20, 34), (110, 170, 235), "♥"),
    "ryuzaki": ((28, 22, 16), (195, 110, 50), "▲"),
    "haga": ((16, 28, 18), (110, 195, 75), "✦"),
    "kajiki": ((12, 24, 38), (55, 165, 225), "≈"),
    "mai": ((28, 16, 36), (185, 95, 225), "✧"),
    "keith": ((24, 24, 28), (190, 55, 55), "★"),
    "jonouchi": ((34, 16, 14), (235, 95, 45), "♦"),
    "pegasus": ((30, 14, 28), (230, 175, 75), "◈"),
    "bakura": ((18, 16, 28), (140, 110, 220), "☽"),
    "marik": ((28, 14, 12), (245, 175, 40), "☀"),
    "kaiba": ((12, 22, 42), (90, 190, 255), "❖"),
    "yugi": ((22, 14, 34), (240, 190, 70), "❖"),
    "kaiba_master": ((8, 18, 38), (130, 220, 255), "♛"),
    "yugi_master": ((24, 12, 32), (255, 210, 85), "♛"),
}

def generate_portraits(characters):
    f_rank = load_font(22, bold=True)
    f_name = load_font(30, bold=True)
    f_title = load_font(18, bold=False)
    for idx, ch in enumerate(characters):
        cid = ch["id"]
        base, accent, crest = CHAR_PALETTES.get(cid, ((20, 18, 24), (214, 173, 84), "◆"))
        W, H = 512, 512
        im = make_stone_bg(W, H, base, accent, seed=100 + idx)
        draw = ImageDraw.Draw(im, "RGBA")

        # Subtle magic circle rings behind medallion
        cx, cy = W // 2, 226
        for r, alpha in [(192, 65), (168, 95), (146, 130)]:
            draw.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(accent[0], accent[1], accent[2], alpha), width=2)
        draw_millennium_eye(draw, cx, cy - 10, 150, (214, 173, 84, 55), width=2)

        # Ace monster artwork cropped inside circular medallion
        art = crop_card_artwork(ch["ace_card_id"])
        med_r = 148
        if art is not None:
            art = ImageEnhance.Contrast(art).enhance(1.12)
            art = ImageEnhance.Color(art).enhance(1.10)
            art_sq = art.resize((med_r * 2, med_r * 2), Image.Resampling.LANCZOS)
            mask = Image.new("L", (med_r * 2, med_r * 2), 0)
            md = ImageDraw.Draw(mask)
            md.ellipse([0, 0, med_r * 2, med_r * 2], fill=255)
            im.paste(art_sq, (cx - med_r, cy - med_r), mask)
            draw = ImageDraw.Draw(im, "RGBA")
            # Vignette inside medallion
            draw.ellipse([cx - med_r, cy - med_r, cx + med_r, cy + med_r], outline=(245, 204, 106, 255), width=6)
            draw.ellipse([cx - med_r - 6, cy - med_r - 6, cx + med_r + 6, cy + med_r + 6], outline=(110, 76, 22, 230), width=3)

        # Rank shield badge top-left
        draw.rounded_rectangle([24, 24, 146, 62], radius=8, fill=(18, 14, 12, 225), outline=(228, 184, 90, 255), width=2)
        rank_txt = f"RANK {ch['rank']}" + (" ★" if ch.get("is_bonus_master") else "")
        draw.text((85, 43), rank_txt, font=f_rank, fill=(255, 222, 130), anchor="mm")

        # Crest top-right
        draw.ellipse([W - 76, 24, W - 24, 76], fill=(18, 14, 12, 225), outline=accent + (255,), width=2)
        draw.text((W - 50, 50), crest, font=f_rank, fill=accent, anchor="mm")

        # Bottom obsidian nameplate
        draw.rectangle([16, 392, W - 16, H - 18], fill=(12, 10, 14, 232), outline=(214, 173, 84, 255), width=2)
        draw.text((W // 2, 428), ch["name_en"].upper(), font=f_name, fill=(255, 228, 152), anchor="mm")
        draw.text((W // 2, 464), ch["title_en"], font=f_title, fill=(205, 198, 185), anchor="mm")

        draw_gold_frame(draw, W, H, pad=10)
        out_path = os.path.join(CHARS_DIR, f"{cid}.png")
        im.save(out_path, "PNG")
    print(f"Generated {len(characters)} character portraits.")

def generate_mats():
    configs = [
        ("classic_stone", (18, 15, 14), (95, 75, 42), "POWER OF CHAOS — ANCIENT TABLET"),
        ("duelist_kingdom", (14, 24, 22), (48, 115, 88), "DUELIST KINGDOM ARENA"),
        ("battle_city", (12, 18, 32), (56, 105, 175), "BATTLE CITY KAIBA DOME"),
        ("pharaoh_temple", (26, 16, 12), (175, 125, 45), "VALLEY OF THE PHARAOH"),
    ]
    W, H = 1024, 640
    f_sub = load_font(16, bold=True)
    for idx, (slug, base, accent, label) in enumerate(configs):
        im = make_stone_bg(W, H, base, accent, seed=300 + idx)
        draw = ImageDraw.Draw(im, "RGBA")
        # Subtle tile grid lines in background
        for gx in range(64, W, 64):
            draw.line([(gx, 24), (gx, H - 24)], fill=(255, 225, 150, 14), width=1)
        for gy in range(64, H, 64):
            draw.line([(24, gy), (W - 24, gy)], fill=(255, 225, 150, 14), width=1)
        # Center quiet Millennium emblem (low alpha so cards remain sharp)
        cx, cy = W // 2, H // 2
        for r in (210, 165, 120):
            draw.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(228, 186, 95, 38), width=2)
        draw_millennium_eye(draw, cx, cy - 6, 105, (228, 186, 95, 42), width=3)
        draw_gold_frame(draw, W, H, pad=14, accent=(195, 155, 72))
        im.save(os.path.join(MATS_DIR, f"{slug}.png"), "PNG")
    print(f"Generated {len(configs)} duel mats.")

def main():
    with open(os.path.join(DATA, "campaign.json"), "r", encoding="utf-8") as f:
        camp = json.load(f)
    # Preserve real anime character portraits fetched by fetch_web_assets.py
    generate_mats()
    # the booster packs of the shop: tools/make_pack_covers.py

if __name__ == "__main__":
    main()
