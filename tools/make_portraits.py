"""Portraits for the selectable lobby interfaces: assets/characters without the baked-in frame and RANK label.

Run after adding or changing a picture in assets/characters:  python tools/make_portraits.py
"""
import glob, os
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "app", "public", "portraits")

os.makedirs(OUT, exist_ok=True)
files = sorted(glob.glob(os.path.join(ROOT, "assets", "characters", "*.png")))
for f in files:
    name = os.path.splitext(os.path.basename(f))[0]
    im = Image.open(f).convert("RGB").resize((512, 512), Image.LANCZOS)
    im.crop((36, 58, 476, 498)).save(os.path.join(OUT, name + ".jpg"), quality=84)
print(len(files), "portraits ->", OUT)
