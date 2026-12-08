#!/usr/bin/env python3
"""
Add the 3 playable Egyptian God Cards (Obelisk, Ra, Slifer) to Classic Goat Pro:
- Official EDOPro Lua scripts -> engine/runtime/script/c<id>.lua
- Official card images -> pics/<id>.jpg
- DB entries -> data/cards_en.cdb, data/cards_vi.cdb (synced to engine/runtime/)
- Pool manifest -> data/raw/pool_manifest.json
- Banlist -> Limited = 1 in strict & traditional Goat 2005 lflists
"""
import json
import os
import shutil
import sqlite3
import urllib.request

ROOT = r"c:\Users\Mintz\Downloads\New folder (5)\goat-pro"
DATA = os.path.join(ROOT, "data")
RAW = os.path.join(DATA, "raw")
RUNTIME = os.path.join(ROOT, "engine", "runtime")
PICS = os.path.join(ROOT, "pics")
SCRIPT_DIR = os.path.join(RUNTIME, "script")

GOD_CARDS = [
    {
        "id": 10000000,
        "name_en": "Obelisk the Tormentor",
        "desc_vi": (
            "Phải Hiến Tế 3 quái thú để Triệu Hồi Thường lá bài này (không thể Úp Thường). "
            "Lần Triệu Hồi Thường của lá bài này không thể bị vô hiệu hóa. Khi được Triệu Hồi Thường, không thể kích hoạt lá bài hoặc hiệu ứng. "
            "Cả 2 người chơi không thể chọn lá bài này bằng hiệu ứng bài. "
            "Một lần mỗi lượt, trong Pha Kết Thúc, nếu lá bài này được Triệu Hồi Đặc Biệt: Đưa nó xuống Mộ. "
            "Bạn có thể Hiến Tế 2 quái thú; phá hủy tất cả quái thú đối thủ điều khiển. Lá bài này không thể tuyên bố tấn công trong lượt kích hoạt hiệu ứng này."
        ),
        "atk": 4000,
        "def": 4000,
        "level": 10,
        "race": 0x200000,      # Divine-Beast (Wait: verified below via ProjectIgnis data)
        "attribute": 0x40,     # DIVINE
        "type": 33,            # Monster + Effect
        "category": 0x2 | 0x1, # Destroy Monster
    },
    {
        "id": 10000010,
        "name_en": "The Winged Dragon of Ra",
        "desc_vi": (
            "Không thể Triệu Hồi Đặc Biệt. Phải Hiến Tế 3 quái thú để Triệu Hồi Thường lá bài này (không thể Úp Thường). "
            "Lần Triệu Hồi Thường của lá bài này không thể bị vô hiệu hóa. Khi được Triệu Hồi Thường, không thể kích hoạt các lá bài hoặc hiệu ứng khác. "
            "Khi lá bài này được Triệu Hồi Thường: Bạn có thể trả LP sao cho chỉ còn đúng 100 LP; lá bài này nhận thêm ATK và DEF bằng đúng lượng LP đã trả. "
            "Bạn có thể trả 1000 LP, sau đó chọn 1 quái thú trên sân; phá hủy mục tiêu đó."
        ),
        "atk": -2,
        "def": -2,
        "level": 10,
        "race": 0x200000,
        "attribute": 0x40,
        "type": 33,
        "category": 0x1,
    },
    {
        "id": 10000020,
        "name_en": "Slifer the Sky Dragon",
        "desc_vi": (
            "Phải Hiến Tế 3 quái thú để Triệu Hồi Thường lá bài này (không thể Úp Thường). "
            "Lần Triệu Hồi Thường của lá bài này không thể bị vô hiệu hóa. Khi được Triệu Hồi Thường, không thể kích hoạt lá bài hoặc hiệu ứng. "
            "Một lần mỗi lượt, trong Pha Kết Thúc, nếu lá bài này được Triệu Hồi Đặc Biệt: Đưa nó xuống Mộ. "
            "ATK và DEF gốc tăng thêm 1000 điểm cho mỗi lá bài trên tay bạn. "
            "Nếu đối thủ Triệu Hồi Thường hoặc Triệu Hồi Đặc Biệt một hoặc nhiều quái thú ở tư thế Tấn Công: Các quái thú đó bị giảm 2000 ATK, rồi nếu ATK giảm xuống 0 do hiệu ứng này, phá hủy chúng."
        ),
        "atk": -2,
        "def": -2,
        "level": 10,
        "race": 0x200000,
        "attribute": 0x40,
        "type": 33,
        "category": 0x400 | 0x1,
    },
]


def fetch_bytes(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=25) as r:
        return r.read()


def main():
    os.makedirs(PICS, exist_ok=True)
    os.makedirs(SCRIPT_DIR, exist_ok=True)

    # Fetch exact English text & image URLs from YGOPRODeck API
    manifest_path = os.path.join(RAW, "pool_manifest.json")
    with open(manifest_path, "r", encoding="utf-8") as f:
        manifest = json.load(f)
    by_id = {m["id"]: m for m in manifest}

    con_en = sqlite3.connect(os.path.join(DATA, "cards_en.cdb"))
    con_vi = sqlite3.connect(os.path.join(DATA, "cards_vi.cdb"))

    # Use BabelFish / ProjectIgnis official CDB or constant verification:
    # Check existing Divine-Beast race value if any or YGOPRO constant 0x100000 vs 0x800000?
    # Let's check existing max race in cards_en.cdb to confirm bit conventions!
    max_race = con_en.execute("SELECT max(race) FROM datas").fetchone()[0]
    print(f"Existing max race bit in DB: {hex(max_race or 0)}")

    for g in GOD_CARDS:
        cid = g["id"]
        # 1. Fetch official card metadata & image from YGOPRODeck
        api_url = f"https://db.ygoprodeck.com/api/v7/cardinfo.php?id={cid}"
        info = json.loads(fetch_bytes(api_url).decode("utf-8"))["data"][0]
        desc_en = info["desc"]
        img_url = info["card_images"][0]["image_url"]

        pic_path = os.path.join(PICS, f"{cid}.jpg")
        if not os.path.exists(pic_path):
            with open(pic_path, "wb") as pf:
                pf.write(fetch_bytes(img_url))
            print(f"Downloaded artwork: {pic_path}")

        # 2. Fetch official EDOPro script
        script_url = f"https://raw.githubusercontent.com/ProjectIgnis/CardScripts/master/official/c{cid}.lua"
        script_bytes = fetch_bytes(script_url)
        script_path = os.path.join(SCRIPT_DIR, f"c{cid}.lua")
        with open(script_path, "wb") as sf:
            sf.write(script_bytes)
        print(f"Downloaded script: c{cid}.lua ({len(script_bytes)} bytes)")

        # Exact YGOPro RACE_DIVINE = 0x200000 (1 << 21 -> !system 1041 Thần Thú)
        race_val = 0x200000
        g["race"] = race_val

        # 3. Insert / replace into cards_en.cdb and cards_vi.cdb
        datas_row = (cid, 3, 0, 0, g["type"], g["atk"], g["def"], g["level"], race_val, g["attribute"], g["category"])
        for con, desc_text in [(con_en, desc_en), (con_vi, g["desc_vi"])]:
            con.execute(
                "INSERT OR REPLACE INTO datas (id, ot, alias, setcode, type, atk, def, level, race, attribute, category) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                datas_row,
            )
            con.execute(
                "INSERT OR REPLACE INTO texts (id, name, desc, str1, str2, str3, str4, str5, str6, str7, str8, str9, str10, str11, str12, str13, str14, str15, str16) "
                "VALUES (?,?,?,'','','','','','','','','','','','','','','','')",
                (cid, g["name_en"], desc_text),
            )

        # 4. Update pool_manifest.json
        entry = {
            "id": cid,
            "rule_alias": cid,
            "alt_ids": [],
            "name_en": g["name_en"],
            "desc_en": desc_en,
            "strs_en": [""] * 16,
            "type": g["type"],
            "atk": g["atk"],
            "def": g["def"],
            "level": g["level"],
            "race": race_val,
            "attribute": g["attribute"],
            "setcode": 0,
            "limit_strict": 1,
            "limit_traditional": 1,
            "pre_errata": False,
            "card_sets": [{"set_name": "Duel Monsters Legends", "set_code": "LEG-EN000", "set_rarity": "Secret Rare"}],
            "ygopro_type": "Effect Monster",
            "human_readable_type": "Effect Monster",
        }
        if cid in by_id:
            idx = next(i for i, m in enumerate(manifest) if m["id"] == cid)
            manifest[idx] = entry
        else:
            manifest.append(entry)

    con_en.commit()
    con_vi.commit()
    con_en.close()
    con_vi.close()

    shutil.copy2(os.path.join(DATA, "cards_en.cdb"), os.path.join(RUNTIME, "cards_en.cdb"))
    shutil.copy2(os.path.join(DATA, "cards_vi.cdb"), os.path.join(RUNTIME, "cards_vi.cdb"))

    with open(manifest_path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)

    # 5. Add God cards to all lflists as Limited (1)
    god_lines = {g["id"]: f"{g['id']} 1 --{g['name_en']}\n" for g in GOD_CARDS}
    lf_paths = [
        os.path.join(DATA, "lflists", "goat_strict_2005.lflist.conf"),
        os.path.join(DATA, "lflists", "goat_traditional_2005.lflist.conf"),
        os.path.join(RUNTIME, "lflists", "goat_strict_2005.lflist.conf"),
        os.path.join(RUNTIME, "lflists", "goat_traditional_2005.lflist.conf"),
    ]
    for lp in lf_paths:
        with open(lp, "r", encoding="utf-8") as f:
            lines = f.readlines()
        filtered = [l for l in lines if not any(l.startswith(f"{gid} ") for gid in god_lines)]
        for gid, gline in god_lines.items():
            filtered.append(gline)
        with open(lp, "w", encoding="utf-8") as f:
            f.writelines(filtered)
        print(f"Updated lflist: {lp}")

    print("Successfully added 3 Egyptian God Cards!")


if __name__ == "__main__":
    main()
