import io
import json
import os
import shutil
import sqlite3
import time
import urllib.parse
import urllib.request
from PIL import Image

ROOT = r"c:\Users\Mintz\Downloads\New folder (5)\goat-pro"
MANIFEST_PATH = os.path.join(ROOT, "data", "raw", "pool_manifest.json")
PICS_DIR = os.path.join(ROOT, "engine", "runtime", "pics")
EN_CDB = os.path.join(ROOT, "data", "cards_en.cdb")
VI_CDB = os.path.join(ROOT, "data", "cards_vi.cdb")
RT_EN_CDB = os.path.join(ROOT, "engine", "runtime", "cards_en.cdb")
RT_VI_CDB = os.path.join(ROOT, "engine", "runtime", "cards_vi.cdb")
ALT_META_PATH = os.path.join(ROOT, "data", "alt_arts.json")

EXTRA_TARGETS = [
    44095762,  # Mirror Force
    12580477,  # Raigeki
    5318639,   # Mystical Space Typhoon
    73915051,  # Scapegoat
    53129443,  # Dark Hole
    5405694,   # Black Luster Soldier
    76812113,  # Harpie Lady
    26202165,  # Sangan
    78010363,  # Witch of the Black Forest
    72989439,  # Black Luster Soldier - Envoy of the Beginning
]

SSS_BASE = {
    89631139, 46986414, 74677422, 38033121, 98502113, 70781052,
    83764718, 18144506, 77585513, 44095762, 12580477, 5405694, 72989439,
}

UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) ClassicGoatProAltArt/1.0"


def fetch_json(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=15) as r:
        return json.loads(r.read().decode("utf-8"))


def download_pic(card_id, img_url):
    dst = os.path.join(PICS_DIR, f"{card_id}.jpg")
    if os.path.exists(dst) and os.path.getsize(dst) > 1000:
        return True
    req = urllib.request.Request(img_url, headers={"User-Agent": UA})
    blob = urllib.request.urlopen(req, timeout=20).read()
    im = Image.open(io.BytesIO(blob)).convert("RGB")
    im.save(dst, "JPEG", quality=88)
    return True


def main():
    with open(MANIFEST_PATH, "r", encoding="utf-8") as f:
        manifest = json.load(f)
    by_id = {m["id"]: m for m in manifest}
    all_existing_ids = set(by_id.keys())
    for m in manifest:
        all_existing_ids.update(m.get("alt_ids", []))

    con_en = sqlite3.connect(EN_CDB)
    con_vi = sqlite3.connect(VI_CDB)
    en_ids = {r[0] for r in con_en.execute("SELECT id FROM datas")}
    vi_ids = {r[0] for r in con_vi.execute("SELECT id FROM datas")}

    added_alts = 0
    for base_id in EXTRA_TARGETS:
        m = by_id.get(base_id)
        if not m:
            continue
        url = f"https://db.ygoprodeck.com/api/v7/cardinfo.php?id={base_id}"
        try:
            res = fetch_json(url)
            imgs = res["data"][0].get("card_images", [])
            time.sleep(0.18)
        except Exception as e:
            print(f"[WARN] YGOProDeck lookup failed for {base_id} ({m['name_en']}): {e}")
            continue

        for img_entry in imgs[1:]:
            alt_id = int(img_entry["id"])
            if alt_id == base_id or alt_id in all_existing_ids:
                continue
            pic_url = img_entry.get("image_url")
            if not pic_url:
                continue
            try:
                download_pic(alt_id, pic_url)
            except Exception as e:
                print(f"[WARN] Download pic {alt_id} failed: {e}")
                continue

            # Insert into cards_en.cdb and cards_vi.cdb copying base card's datas (with alias=base_id) & texts
            for con, existing_set in ((con_en, en_ids), (con_vi, vi_ids)):
                if alt_id not in existing_set:
                    drow = con.execute(
                        "SELECT ot, alias, setcode, type, atk, def, level, race, attribute, category FROM datas WHERE id = ?",
                        (base_id,),
                    ).fetchone()
                    trow = con.execute(
                        "SELECT name, desc, str1, str2, str3, str4, str5, str6, str7, str8, str9, str10, str11, str12, str13, str14, str15, str16 FROM texts WHERE id = ?",
                        (base_id,),
                    ).fetchone()
                    if drow and trow:
                        con.execute(
                            "INSERT OR REPLACE INTO datas (id, ot, alias, setcode, type, atk, def, level, race, attribute, category) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                            (alt_id, drow[0], base_id, drow[2], drow[3], drow[4], drow[5], drow[6], drow[7], drow[8], drow[9]),
                        )
                        con.execute(
                            "INSERT OR REPLACE INTO texts (id, name, desc, str1, str2, str3, str4, str5, str6, str7, str8, str9, str10, str11, str12, str13, str14, str15, str16) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                            (alt_id, *trow),
                        )
                        existing_set.add(alt_id)

            if alt_id not in m.setdefault("alt_ids", []):
                m["alt_ids"].append(alt_id)
                all_existing_ids.add(alt_id)
                added_alts += 1
                print(f"[OK] Added Alt-Art {alt_id} for {m['name_en']}")

    con_en.commit()
    con_vi.commit()
    con_en.close()
    con_vi.close()
    shutil.copy2(EN_CDB, RT_EN_CDB)
    shutil.copy2(VI_CDB, RT_VI_CDB)

    with open(MANIFEST_PATH, "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)

    # Assign graduated collector tiers S / SS / SSS across all alt_ids
    alt_meta = {}
    for m in manifest:
        base_id = m["id"]
        alts = m.get("alt_ids", [])
        if not alts:
            continue
        is_pharaoh = base_id in SSS_BASE
        for idx_a, alt_id in enumerate(alts):
            if is_pharaoh:
                # For cards with many alt-arts (Blue-Eyes/DM/Red-Eyes), first 1-2 are SS, rest/signature are SSS
                tier = "SSS" if (len(alts) <= 2 or idx_a >= len(alts) // 2) else "SS"
            elif m.get("limit_strict", 3) <= 1 or m.get("atk", 0) >= 2400:
                tier = "SS" if idx_a == 0 else "SSS"
            else:
                # Everyday C/B/A monsters/spells -> Alt-Arts at collector S / SS!
                tier = "S" if idx_a % 2 == 0 else "SS"
            alt_meta[str(alt_id)] = {
                "base_id": base_id,
                "name_en": m["name_en"],
                "tier": tier,
            }

    with open(ALT_META_PATH, "w", encoding="utf-8") as f:
        json.dump(alt_meta, f, ensure_ascii=False, indent=2)

    tier_counts = {t: sum(1 for v in alt_meta.values() if v["tier"] == t) for t in ("S", "SS", "SSS")}
    print(f"Alt-Art catalog complete: +{added_alts} newly downloaded; {len(alt_meta)} total alt-arts across {sum(1 for m in manifest if m.get('alt_ids'))} cards -> {tier_counts}")


if __name__ == "__main__":
    main()
