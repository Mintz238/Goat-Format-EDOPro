import math
import os
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont, ImageOps

ROOT = r"c:\Users\Mintz\Downloads\New folder (5)\goat-pro"
BRAIN = r"C:\Users\Mintz\.gemini\antigravity\brain\a3f1b0b2-83a8-41fb-87a1-dc88faca5fee"
SCRATCH = os.path.join(BRAIN, "scratch")
CHARS_DIR = os.path.join(ROOT, "assets", "characters")
MATS_DIR = os.path.join(ROOT, "assets", "mats")
RT_TEX = os.path.join(ROOT, "engine", "runtime", "textures")
SKIN_TEX = os.path.join(ROOT, "assets", "skin", "GoatPharaoh", "textures")


def load_font(size):
    for p in (r"C:\Windows\Fonts\segoeuib.ttf", r"C:\Windows\Fonts\arialbd.ttf"):
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                pass
    return ImageFont.load_default()


def build_anzu_portrait():
    src = os.path.join(SCRATCH, "tea_raw.png")
    im = Image.open(src).convert("RGBA")
    # Crop head + shoulders (y 0..560 covers hair top down to blue ribbon & blazer collar)
    w, h = im.size
    crop_h = min(h, int(w * 0.88))
    im_head = im.crop((0, 0, w, crop_h))

    W, H = 512, 512
    canvas = Image.new("RGBA", (W, H), (18, 14, 22, 255))
    # Radial dark purple/gold vignette behind character
    yy, xx = np.mgrid[0:H, 0:W]
    dist = np.sqrt(((xx - W / 2) / (W * 0.55)) ** 2 + ((yy - H * 0.42) / (H * 0.55)) ** 2)
    t = np.clip(1.0 - dist, 0.0, 1.0)
    bg_arr = np.zeros((H, W, 4), dtype=np.uint8)
    bg_arr[..., 0] = np.clip(16 + t * 38, 0, 255).astype(np.uint8)
    bg_arr[..., 1] = np.clip(13 + t * 24, 0, 255).astype(np.uint8)
    bg_arr[..., 2] = np.clip(24 + t * 48, 0, 255).astype(np.uint8)
    bg_arr[..., 3] = 255
    canvas = Image.fromarray(bg_arr, "RGBA")

    fitted = ImageOps.contain(im_head, (476, 476), method=Image.Resampling.LANCZOS)
    ox = (W - fitted.width) // 2
    oy = H - fitted.height - 10
    canvas.alpha_composite(fitted, (max(10, ox), max(14, oy)))

    draw = ImageDraw.Draw(canvas, "RGBA")
    border_col = (214, 173, 84, 255)
    draw.rectangle([2, 2, W - 3, H - 3], outline=(110, 80, 26, 255), width=6)
    draw.rectangle([9, 9, W - 10, H - 10], outline=border_col, width=3)

    f_rk = load_font(22)
    rk_txt = "RANK 1"
    tw = draw.textlength(rk_txt, font=f_rk)
    rx0 = int(W - tw - 36)
    draw.rounded_rectangle([rx0, 18, W - 18, 54], radius=8, fill=(14, 11, 9, 225), outline=border_col, width=2)
    draw.text(((rx0 + W - 18) // 2, 36), rk_txt, font=f_rk, fill=(255, 232, 145), anchor="mm")
    out_path = os.path.join(CHARS_DIR, "anzu.png")
    canvas.convert("RGB").save(out_path, "PNG", optimize=True)
    print(f"[OK] Anzu portrait saved: {out_path}")


def build_shadow_mats():
    base_jpg = os.path.join(BRAIN, "shadow_realm_base_1796718787940.jpg")
    base = Image.open(base_jpg).convert("RGB").resize((1280, 720), Image.Resampling.LANCZOS)
    arr = np.asarray(base).astype(np.float32)

    variants = {
        "ancient_tablet.png": (1.00, 0.96, 1.06),     # Original Obsidian + Shadow Violet
        "battle_city.png": (0.86, 0.98, 1.18),        # Deep Indigo / Cobalt Shadow
        "duelist_kingdom.png": (1.16, 0.88, 1.04),    # Crimson / Violet Shadow
        "millennium_vault.png": (1.12, 1.04, 0.86),   # Warm Obsidian / Antique Gold Shadow
    }
    for name, (r_m, g_m, b_m) in variants.items():
        v = arr.copy()
        v[..., 0] = np.clip(v[..., 0] * r_m, 0, 255)
        v[..., 1] = np.clip(v[..., 1] * g_m, 0, 255)
        v[..., 2] = np.clip(v[..., 2] * b_m, 0, 255)
        out = Image.fromarray(v.astype(np.uint8), "RGB")
        out.save(os.path.join(MATS_DIR, name), "PNG", optimize=True)
        if name == "ancient_tablet.png":
            for tex_dir in (RT_TEX, SKIN_TEX):
                out.save(os.path.join(tex_dir, "bg.jpg"), "JPEG", quality=92)
    print("[OK] Shadow Game mats saved to assets/mats/ and runtime/skin bg.jpg")


def build_emerald_paper_from_rock(rock_im):
    """Recolor rock's orange glow medallion into emerald green and paint matching cel-shaded open hand (Paper)."""
    W, H = 768, 1024
    im = rock_im.convert("RGB").resize((W, H), Image.Resampling.LANCZOS)
    arr = np.asarray(im).astype(np.float32)
    r, g, b = arr[..., 0], arr[..., 1], arr[..., 2]

    # Hue-shift warm orange/glow pixels (where R > B significantly) toward bright emerald-green
    warm = np.clip((r - b) / 255.0, 0.0, 1.0)
    # Keep gold ring somewhat warm-gold, shift luminous neon rings (saturated orange) to emerald
    lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0
    sat = (np.maximum(np.maximum(r, g), b) - np.minimum(np.minimum(r, g), b)) / 255.0
    glow_mask = np.clip((sat - 0.30) * 2.2, 0.0, 1.0) * warm

    # Shift glow toward emerald (R: lower, G: boost, B: medium-cyan)
    new_r = r * (1.0 - 0.72 * glow_mask) + 25.0 * glow_mask
    new_g = np.clip(g * (1.0 + 0.45 * glow_mask) + r * 0.42 * glow_mask, 0, 255)
    new_b = np.clip(b + r * 0.30 * glow_mask, 0, 255)
    shifted = np.stack([new_r, new_g, new_b], axis=-1)

    # Clear the inner black circle around the curled fist (center of medallion) cleanly, keeping cuff bottom intact
    yy, xx = np.mgrid[0:H, 0:W]
    cx, cy = W * 0.50, H * 0.48
    dist = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2)
    # Inner circle radius inside the inner glowing ring (~235px at 768x1024), feather edge
    # Preserve bottom cuff region (y > 595, centered horizontally) so the original detailed Egyptian cuff remains!
    cuff_keep = np.clip((yy - 612.0) / 14.0, 0.0, 1.0) * np.clip((108.0 - np.abs(xx - 385.0)) / 22.0, 0.0, 1.0)
    inner_mask = np.clip((228.0 - dist) / 14.0, 0.0, 1.0) * (1.0 - cuff_keep)
    # Preserve emerald glow specks faintly on deep obsidian background
    bg_inner = np.stack([
        np.full((H, W), 8.0),
        np.full((H, W), 16.0),
        np.full((H, W), 12.0),
    ], axis=-1)
    shifted = shifted * (1.0 - inner_mask[..., None]) + bg_inner * inner_mask[..., None]
    base_rgba = Image.fromarray(np.clip(shifted, 0, 255).astype(np.uint8), "RGB").convert("RGBA")

    # Supersampled 2x canvas for crisp anime lineart open-palm hand + fingerless glove + diamond cuff
    S = 2
    hand = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(hand, "RGBA")

    INK = (15, 16, 20, 255)
    SKIN = (245, 198, 162, 255)
    SKIN_SH = (212, 152, 118, 255)
    SKIN_HI = (255, 224, 196, 255)
    GLOVE = (52, 56, 62, 255)
    GLOVE_DK = (30, 33, 38, 255)
    GLOVE_HI = (82, 88, 96, 255)
    GOLD = (212, 178, 108, 255)
    GOLD_DK = (138, 108, 56, 255)
    GEM = (70, 232, 145, 255)
    GEM_HI = (175, 255, 212, 255)

    def sc(pt):
        return (int(pt[0] * S), int(pt[1] * S))

    def draw_capsule(p0, p1, r0, r1, fill, outline=INK, width=5):
        x0, y0 = p0[0] * S, p0[1] * S
        x1, y1 = p1[0] * S, p1[1] * S
        R0, R1 = r0 * S, r1 * S
        dx, dy = x1 - x0, y1 - y0
        ln = max(1e-5, math.hypot(dx, dy))
        nx, ny = -dy / ln, dx / ln
        pts = [
            (x0 + nx * R0, y0 + ny * R0),
            (x1 + nx * R1, y1 + ny * R1),
            (x1 - nx * R1, y1 - ny * R1),
            (x0 - nx * R0, y0 - ny * R0),
        ]
        # Draw outline pass first
        if outline:
            w = width * S
            d.ellipse([x0 - R0 - w, y0 - R0 - w, x0 + R0 + w, y0 + R0 + w], fill=outline)
            d.ellipse([x1 - R1 - w, y1 - R1 - w, x1 + R1 + w, y1 + R1 + w], fill=outline)
            opts = [
                (x0 + nx * (R0 + w), y0 + ny * (R0 + w)),
                (x1 + nx * (R1 + w), y1 + ny * (R1 + w)),
                (x1 - nx * (R1 + w), y1 - ny * (R1 + w)),
                (x0 - nx * (R0 + w), y0 - ny * (R0 + w)),
            ]
            d.polygon(opts, fill=outline)
        d.ellipse([x0 - R0, y0 - R0, x0 + R0, y0 + R0], fill=fill)
        d.ellipse([x1 - R1, y1 - R1, x1 + R1, y1 + R1], fill=fill)
        d.polygon(pts, fill=fill)

    # Palm base polygon (broad stylized Yu-Gi-Oh! palm)
    palm_pts = [
        (312, 622), (288, 535), (294, 462), (344, 435),
        (424, 432), (476, 462), (484, 540), (458, 624),
    ]
    d.polygon([sc(p) for p in palm_pts], fill=GLOVE, outline=INK, width=6 * S)

    # 5 outstretched fingers (Pinky -> Thumb)
    fingers = [
        ((466, 476), (512, 342), 20, 14),  # Pinky (right)
        ((430, 444), (452, 272), 22, 15),  # Ring
        ((384, 434), (384, 248), 23, 16),  # Middle
        ((336, 452), (318, 282), 22, 15),  # Index
        ((304, 575), (222, 468), 26, 17),  # Thumb (left)
    ]
    for p0, p1, r0, r1 in fingers:
        draw_capsule(p0, p1, r0, r1, SKIN, outline=INK, width=5)
        # Subtle shadow stripe on right half of each finger
        sx0, sy0 = p0[0] + r0 * 0.25, p0[1]
        sx1, sy1 = p1[0] + r1 * 0.25, p1[1] + 6
        draw_capsule((sx0, sy0), (sx1, sy1), r0 * 0.42, r1 * 0.42, SKIN_SH, outline=None, width=0)
        # Joint crease lines
        mx, my = (p0[0] * 0.45 + p1[0] * 0.55), (p0[1] * 0.45 + p1[1] * 0.55)
        d.line([sc((mx - r1 * 0.55, my)), sc((mx + r1 * 0.55, my))], fill=INK, width=2 * S)

    # Fingerless glove covering palm & lower finger bases
    glove_palm = [
        (312, 625), (275, 558), (288, 502), (312, 446),
        (356, 444), (384, 434), (416, 438), (464, 454),
        (488, 515), (462, 625),
    ]
    d.polygon([sc(p) for p in glove_palm], fill=GLOVE, outline=INK, width=5 * S)
    # Shadow fold on glove
    d.polygon([sc(p) for p in [(395, 455), (464, 465), (484, 518), (458, 620), (392, 620)]], fill=GLOVE_DK)
    d.polygon([sc(p) for p in [(300, 502), (355, 462), (368, 540), (318, 572)]], fill=GLOVE_HI)
    # Short glove finger-cuffs for the 4 fingers + thumb
    for p0, p1, r0, r1 in fingers[:4]:
        cx1 = p0[0] * 0.72 + p1[0] * 0.28
        cy1 = p0[1] * 0.72 + p1[1] * 0.28
        draw_capsule(p0, (cx1, cy1), r0 + 1, r0 * 0.88, GLOVE, outline=INK, width=4)
    # Thumb glove base
    draw_capsule((295, 566), (262, 520), 25, 22, GLOVE, outline=INK, width=4)
    # Redraw upper glove border highlight
    d.line([sc((312, 622)), sc((276, 558)), sc((292, 495))], fill=INK, width=4 * S)

    # Palm connects seamlessly into existing detailed Egyptian cuff (no duplicate cuff)
    # Paint a soft lower-wrist glove blend behind cuff top & remove bottom cuff box
    cuff_blend = [(316, 560), (458, 560), (464, 616), (390, 626), (312, 616)]
    d.polygon([sc(p) for p in cuff_blend], fill=GLOVE, outline=INK, width=4 * S)

    hand_small = hand.resize((W, H), Image.Resampling.LANCZOS)
    base_rgba.alpha_composite(hand_small)
    return base_rgba.convert("RGB")


def build_rps_hands():
    sc_src = Image.open(os.path.join(BRAIN, "rps_scissors_1796718787963.jpg")).convert("RGB")
    rk_src = Image.open(os.path.join(BRAIN, "rps_rock_1796718806995.jpg")).convert("RGB")
    pp_src = build_emerald_paper_from_rock(rk_src)

    # Save 384x512 crisp JPEGs as f1 (Scissors), f2 (Rock), f3 (Paper)
    for idx, im in [(1, sc_src), (2, rk_src), (3, pp_src)]:
        out_im = im.resize((384, 512), Image.Resampling.LANCZOS)
        for tex_dir in (RT_TEX, SKIN_TEX):
            out_im.save(os.path.join(tex_dir, f"f{idx}.jpg"), "JPEG", quality=93)
    print("[OK] Anime RPS textures f1.jpg (Scissors), f2.jpg (Rock), f3.jpg (Paper) saved!")


def main():
    build_anzu_portrait()
    build_shadow_mats()
    build_rps_hands()


if __name__ == "__main__":
    main()
