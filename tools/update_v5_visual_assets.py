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


def main():
    build_anzu_portrait()
    build_shadow_mats()


if __name__ == "__main__":
    main()
