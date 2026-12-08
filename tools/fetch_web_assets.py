import io
import json
import os
import time
import urllib.parse
import urllib.request
from PIL import Image, ImageDraw, ImageFont, ImageOps

ROOT = r"c:\Users\Mintz\Downloads\New folder (5)\goat-pro"
CHARS_DIR = os.path.join(ROOT, "assets", "characters")
SKIN_TEX = os.path.join(ROOT, "assets", "skin", "GoatPharaoh", "textures")
RT_TEX = os.path.join(ROOT, "engine", "runtime", "textures")
os.makedirs(CHARS_DIR, exist_ok=True)
os.makedirs(SKIN_TEX, exist_ok=True)
os.makedirs(RT_TEX, exist_ok=True)

UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) ClassicGoatProAssetFetcher/2.0"

def http_get(url, timeout=20):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()

def anilist_query(query, variables=None):
    payload = {"query": query, "variables": variables or {}}
    req = urllib.request.Request(
        "https://graphql.anilist.co",
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json", "User-Agent": UA},
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.loads(resp.read().decode("utf-8"))

def load_font(size, bold=True):
    for p in (
        r"C:\Windows\Fonts\segoeuib.ttf" if bold else r"C:\Windows\Fonts\segoeui.ttf",
        r"C:\Windows\Fonts\arialbd.ttf" if bold else r"C:\Windows\Fonts\arial.ttf",
    ):
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                pass
    return ImageFont.load_default()

def frame_character_portrait(raw_bytes, rank, is_master=False):
    im = Image.open(io.BytesIO(raw_bytes)).convert("RGBA")
    bbox = im.getbbox()
    if bbox:
        im = im.crop(bbox)
    W, H = 512, 512
    bg = Image.new("RGBA", (W, H), (18, 14, 12, 255))
    im_fit = ImageOps.fit(im, (492, 492), method=Image.Resampling.LANCZOS, centering=(0.5, 0.2))
    bg.alpha_composite(im_fit, (10, 10))

    draw = ImageDraw.Draw(bg, "RGBA")
    border_col = (255, 224, 112, 255) if is_master else (214, 173, 84, 255)
    draw.rectangle([2, 2, W - 3, H - 3], outline=(110, 80, 26, 255), width=6)
    draw.rectangle([9, 9, W - 10, H - 10], outline=border_col, width=3)

    f_rk = load_font(22, bold=True)
    rk_txt = f"RANK {rank}" + (" ★" if is_master else "")
    tw = draw.textlength(rk_txt, font=f_rk)
    rx0 = int(W - tw - 36)
    draw.rounded_rectangle([rx0, 18, W - 18, 54], radius=8, fill=(14, 11, 9, 225), outline=border_col, width=2)
    draw.text(((rx0 + W - 18) // 2, 36), rk_txt, font=f_rk, fill=(255, 232, 145), anchor="mm")
    return bg.convert("RGB")

def fetch_official_card_back():
    blob = http_get("https://images.ygoprodeck.com/images/cards/back_high.jpg")
    im = Image.open(io.BytesIO(blob)).convert("RGB")
    im = im.resize((340, 496), Image.Resampling.LANCZOS)
    for dst_dir in (RT_TEX, SKIN_TEX):
        im.save(os.path.join(dst_dir, "cover.jpg"), "JPEG", quality=93)
        im.save(os.path.join(dst_dir, "cover2.jpg"), "JPEG", quality=93)
    print(f"  [OK] Official Yu-Gi-Oh! card back saved ({len(blob)} bytes)")

def load_dm_character_catalog():
    by_name = {}
    q = """
    query ($page: Int) {
      Media(id: 481, type: ANIME) {
        characters(page: $page, perPage: 25) {
          pageInfo { hasNextPage }
          nodes { name { full alternative } image { large } }
        }
      }
    }
    """
    for page in range(1, 7):
        res = anilist_query(q, {"page": page})
        ch = res["data"]["Media"]["characters"]
        for node in ch["nodes"]:
            url = (node.get("image") or {}).get("large")
            if not url or "default.jpg" in url:
                continue
            names = [node["name"]["full"]] + (node["name"].get("alternative") or [])
            for nm in names:
                if nm:
                    by_name[nm.strip().lower()] = url
        if not ch["pageInfo"]["hasNextPage"]:
            break
    print(f"Loaded {len(by_name)} AniList DM character name aliases.")
    return by_name

def search_anilist_char(term):
    q = """
    query ($s: String) {
      Character(search: $s) {
        name { full }
        image { large }
      }
    }
    """
    try:
        res = anilist_query(q, {"s": term})
        node = (res.get("data") or {}).get("Character")
        if node and node.get("image", {}).get("large") and "default.jpg" not in node["image"]["large"]:
            return node["image"]["large"]
    except Exception:
        pass
    return None

CHARACTER_SOURCES = [
    # Rank 1 (4)
    ("anzu", 1, False, ["Anzu Mazaki", "Tea Gardner"]),
    ("ryuzaki", 1, False, ["Dinosaur Ryuuzaki", "Rex Raptor"]),
    ("honda", 1, False, ["Hiroto Honda", "Tristan Taylor"]),
    ("mokuba", 1, False, ["Mokuba Kaiba"]),
    # Rank 2 (4)
    ("haga", 2, False, ["Insector Haga", "Weevil Underwood"]),
    ("kajiki", 2, False, ["Ryouta Kajiki", "Mako Tsunami"]),
    ("bonz", 2, False, ["Ghost Kotsuzuka", "Bonz", "Kotsuzuka"]),
    ("panik", 2, False, ["Player Killer of Darkness", "PaniK"]),
    # Rank 3 (4)
    ("mai", 3, False, ["Mai Kujaku", "Mai Valentine"]),
    ("keith", 3, False, ["Keith Howard", "Bandit Keith"]),
    ("espa_roba", 3, False, ["Esper Roba", "Espa Roba"]),
    ("paradox", 3, False, ["Meikyuu Brothers", "Meikyuu no Ani", "Para", "Dox"]),
    # Rank 4 (4)
    ("jonouchi", 4, False, ["Katsuya Jonouchi", "Joey Wheeler"]),
    ("pegasus", 4, False, ["Pegasus Crawford", "Maximillion Pegasus"]),
    ("arkana", 4, False, ["Pandora", "Arkana"]),
    ("strings", 4, False, ["Ningyou", "Strings", "Rare Hunter"]),
    # Rank 5 (4)
    ("bakura", 5, False, ["Yami Bakura", "Ryou Bakura"]),
    ("marik", 5, False, ["Yami Marik", "Marik Ishtar"]),
    ("odion", 5, False, ["Rishid", "Odion"]),
    ("ishizu", 5, False, ["Ishizu Ishtar"]),
    # Rank 6 (4)
    ("kaiba", 6, False, ["Seto Kaiba"]),
    ("rebecca", 6, False, ["Rebecca Hopkins", "Rebecca Hawkins"]),
    ("duke", 6, False, ["Ryuuji Otogi", "Duke Devlin"]),
    ("lumis", 6, False, ["Kamen no Hikari", "Lumis", "Mask of Light", "Umbra"]),
    # Rank 7 (5)
    ("yugi", 7, False, ["Yami Yuugi", "Yami Yugi"]),
    ("solomon", 7, False, ["Sugoroku Mutou", "Solomon Muto"]),
    ("shadi", 7, False, ["Shadi"]),
    ("kaiba_master", 7, True, ["Seto Kaiba"]),
    ("yugi_master", 7, True, ["Yuugi Mutou", "Yugi Muto"]),
]

def fetch_all_portraits():
    catalog = load_dm_character_catalog()
    ok = 0
    failed = []
    for cid, rank, is_master, aliases in CHARACTER_SOURCES:
        url = None
        for al in aliases:
            if al.lower() in catalog:
                url = catalog[al.lower()]
                break
        if not url:
            for al in aliases:
                url = search_anilist_char(al)
                if url:
                    time.sleep(0.25)
                    break
        if url:
            try:
                blob = http_get(url)
                framed = frame_character_portrait(blob, rank, is_master)
                framed.save(os.path.join(CHARS_DIR, f"{cid}.png"), "PNG", optimize=True)
                ok += 1
                print(f"  [OK] {cid} <= {url}")
                continue
            except Exception as e:
                print(f"  [WARN] {cid} failed: {e}")
        failed.append(cid)
        print(f"  [FAIL] {cid}")
    print(f"Portraits fetched: {ok}/{len(CHARACTER_SOURCES)} (failed: {failed})")

def main():
    print("=== Official Card Back ===")
    fetch_official_card_back()
    print("=== 29 Real Yu-Gi-Oh! Character Portraits ===")
    fetch_all_portraits()

if __name__ == "__main__":
    main()
