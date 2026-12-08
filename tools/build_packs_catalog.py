import json
import os
import shutil
import sqlite3

ROOT = r"c:\Users\Mintz\Downloads\New folder (5)\goat-pro"
RAW = os.path.join(ROOT, "data", "raw")
DATA = os.path.join(ROOT, "data")
RUNTIME = os.path.join(ROOT, "engine", "runtime")

PACK_DEFS = [
    {"code": "LOB", "name_en": "Legend of Blue Eyes White Dragon", "name_vi": "Huyền Thoại Rồng Trắng Mắt Xanh", "unlock_rank": 1, "price": 600, "match_prefixes": ["LOB"]},
    {"code": "MRD", "name_en": "Metal Raiders", "name_vi": "Kẻ Đột Kích Kim Loại", "unlock_rank": 1, "price": 600, "match_prefixes": ["MRD"]},
    {"code": "MRL", "name_en": "Magic Ruler", "name_vi": "Thước Đo Ma Thuật", "unlock_rank": 1, "price": 600, "match_prefixes": ["MRL", "SRL"]},
    {"code": "PSV", "name_en": "Pharaoh's Servant", "name_vi": "Bề Tôi Của Pharaoh", "unlock_rank": 2, "price": 600, "match_prefixes": ["PSV"]},
    {"code": "LON", "name_en": "Labyrinth of Nightmare", "name_vi": "Mê Cung Ác Mộng", "unlock_rank": 2, "price": 600, "match_prefixes": ["LON"]},
    {"code": "LOD", "name_en": "Legacy of Darkness", "name_vi": "Di Sản Bóng Tối", "unlock_rank": 3, "price": 600, "match_prefixes": ["LOD"]},
    {"code": "PGD", "name_en": "Pharaonic Guardian", "name_vi": "Vệ Binh Pharaoh", "unlock_rank": 3, "price": 600, "match_prefixes": ["PGD"]},
    {"code": "MFC", "name_en": "Magician's Force", "name_vi": "Sức Mạnh Pháp Sư", "unlock_rank": 4, "price": 650, "match_prefixes": ["MFC"]},
    {"code": "DCR", "name_en": "Dark Crisis", "name_vi": "Khủng Hoảng Bóng Đêm", "unlock_rank": 4, "price": 650, "match_prefixes": ["DCR"]},
    {"code": "IOC", "name_en": "Invasion of Chaos", "name_vi": "Cuộc Xâm Lăng Hỗn Mang", "unlock_rank": 5, "price": 650, "match_prefixes": ["IOC"]},
    {"code": "AST", "name_en": "Ancient Sanctuary", "name_vi": "Thánh Địa Cổ Đại", "unlock_rank": 5, "price": 650, "match_prefixes": ["AST"]},
    {"code": "SOD", "name_en": "Soul of the Duelist", "name_vi": "Linh Hồn Bài Thủ", "unlock_rank": 6, "price": 700, "match_prefixes": ["SOD"]},
    {"code": "RDS", "name_en": "Rise of Destiny", "name_vi": "Sự Trỗi Dậy Của Định Mệnh", "unlock_rank": 6, "price": 700, "match_prefixes": ["RDS"]},
    {"code": "FET", "name_en": "Flaming Eternity", "name_vi": "Ngọn Lửa Vĩnh Cửu", "unlock_rank": 7, "price": 700, "match_prefixes": ["FET"]},
    {"code": "TLM", "name_en": "The Lost Millennium", "name_vi": "Thiên Niên Kỷ Đã Mất", "unlock_rank": 7, "price": 700, "match_prefixes": ["TLM"]},
    {"code": "LEG", "name_en": "Duel Monsters Legends", "name_vi": "Huyền Thoại Duel Monsters (Promo & Alt-Art)", "unlock_rank": 3, "price": 750, "match_prefixes": []},
]

TIER_ORDER = {"C": 0, "B": 1, "A": 2, "S": 3, "SS": 4, "SSS": 5}

RARITY_NORMALIZE = {
    "Common": "C",
    "Short Print": "C",
    "Super Short Print": "B",
    "Rare": "B",
    "Super Rare": "A",
    "Parallel Rare": "A",
    "Ultra Rare": "S",
    "Ultimate Rare": "S",
    "Secret Rare": "SS",
    "Prismatic Secret Rare": "SS",
}

SSS_CARD_IDS = {
    89631139,  # Blue-Eyes White Dragon
    46986414,  # Dark Magician
    74677422,  # Red-Eyes Black Dragon
    33396948,  # Exodia the Forbidden One
    72989439,  # Black Luster Soldier - Envoy of the Beginning
    82301904,  # Chaos Emperor Dragon - Envoy of the End
    38033121,  # Dark Magician Girl
    77585513,  # Jinzo
    63519819,  # Thousand-Eyes Restrict
    98502113,  # Dark Paladin
    23995346,  # Blue-Eyes Ultimate Dragon
    12071500,  # Sacred Phoenix of Nephthys
    55144522,  # Pot of Greed
    79571449,  # Graceful Charity
    83764718,  # Monster Reborn
    44095762,  # Mirror Force
    12580477,  # Raigeki
    18144506,  # Harpie's Feather Duster
    4031928,   # Change of Heart
    3078576,   # Yata-Garasu
    71413901,  # Breaker the Magical Warrior
    69015963,  # Cyber-Stein
    40737112,  # Dark Magician of Chaos
    48229808,  # Horus the Black Flame Dragon LV8
    83555666,  # Ring of Destruction
    53582587,  # Torrential Tribute
    41420027,  # Solemn Judgment
    44763025,  # Delinquent Duo
    64631466,  # Relinquished
    70781052,  # Summoned Skull
    73915051,  # Scapegoat
    46411259,  # Metamorphosis
    10000000,  # Obelisk the Tormentor
    10000010,  # The Winged Dragon of Ra
    10000020,  # Slifer the Sky Dragon
    89997728,  # Toon Table of Contents
    87910978,  # Brain Control
    83104731,  # Ancient Gear Golem
    35809262,  # Elemental HERO Flame Wingman
    58921041,  # Anti-Spell Fragrance
    77754944,  # Widespread Ruin
}

def infer_fallback_rarity(m):
    if m["id"] in SSS_CARD_IDS:
        return "SSS"
    if m["limit_strict"] == 0:
        return "SS"
    if m["limit_strict"] == 1:
        return "S"
    if m["limit_strict"] == 2 or m["atk"] >= 2400 or m["level"] >= 7:
        return "A"
    if m["atk"] >= 1800 or "Fusion" in m["ygopro_type"] or "Ritual" in m["ygopro_type"]:
        return "B"
    return "C"

def sync_english_names_in_vi_cdb():
    con_en = sqlite3.connect(os.path.join(DATA, "cards_en.cdb"))
    en_names = {r[0]: r[1] for r in con_en.execute("SELECT id, name FROM texts")}
    con_en.close()

    vi_path = os.path.join(DATA, "cards_vi.cdb")
    con_vi = sqlite3.connect(vi_path)
    rows = con_vi.execute("SELECT id FROM texts").fetchall()
    updated = 0
    for (cid,) in rows:
        if cid in en_names:
            con_vi.execute("UPDATE texts SET name = ? WHERE id = ?", (en_names[cid], cid))
            updated += 1
    con_vi.commit()
    con_vi.close()

    rt_vi = os.path.join(RUNTIME, "cards_vi.cdb")
    shutil.copy2(vi_path, rt_vi)
    print(f"Synced {updated} English card names into data/cards_vi.cdb and engine/runtime/cards_vi.cdb")

def main():
    sync_english_names_in_vi_cdb()

    with open(os.path.join(RAW, "pool_manifest.json"), "r", encoding="utf-8") as f:
        manifest = json.load(f)
    by_id = {m["id"]: m for m in manifest}

    con_vi = sqlite3.connect(os.path.join(DATA, "cards_vi.cdb"))
    vi_texts = {r[0]: (r[1], r[2]) for r in con_vi.execute("SELECT id, name, desc FROM texts")}
    vi_categories = {r[0]: int(r[1] or 0) for r in con_vi.execute("SELECT id, category FROM datas")}
    con_vi.close()

    alt_meta_path = os.path.join(DATA, "alt_arts.json")
    alt_meta = {}
    if os.path.exists(alt_meta_path):
        with open(alt_meta_path, "r", encoding="utf-8") as f:
            alt_meta = json.load(f)

    # Build packs
    packs_out = []
    pack_card_map = {p["code"]: {} for p in PACK_DEFS}

    for m in manifest:
        cid = m["id"]
        card_sets = m.get("card_sets", [])
        in_core_pack = False
        for p in PACK_DEFS:
            if not p["match_prefixes"]:
                continue
            matched = [s for s in card_sets if s.get("set_code", "").split("-")[0] in p["match_prefixes"]]
            if matched:
                best_r = "C"
                for s in matched:
                    nr = RARITY_NORMALIZE.get(s.get("set_rarity", "Common"), "C")
                    if TIER_ORDER[nr] > TIER_ORDER[best_r]:
                        best_r = nr
                if cid in SSS_CARD_IDS:
                    best_r = "SSS"
                elif m["limit_strict"] == 0 and TIER_ORDER[best_r] < TIER_ORDER["SS"]:
                    best_r = "SS"
                pack_card_map[p["code"]][cid] = best_r
                in_core_pack = True

        # Promo / Alt-art / Starter cards -> LEG pack
        if not in_core_pack or len(m["alt_ids"]) > 0:
            best_r = infer_fallback_rarity(m)
            for s in card_sets:
                nr = RARITY_NORMALIZE.get(s.get("set_rarity", ""), "")
                if nr and TIER_ORDER[nr] > TIER_ORDER[best_r]:
                    best_r = nr
            if cid in SSS_CARD_IDS:
                best_r = "SSS"
            elif len(m["alt_ids"]) > 0 and TIER_ORDER[best_r] < TIER_ORDER["SS"]:
                best_r = "SS"
            pack_card_map["LEG"][cid] = best_r

    # Guarantee every pack has at least 1 SSS and 2 SS cards so the 6-tier drop table is valid
    for p in PACK_DEFS:
        seen = pack_card_map[p["code"]]
        def score(item):
            cid, r = item
            m = by_id[cid]
            return (
                TIER_ORDER[r],
                1 if m["limit_strict"] <= 1 else 0,
                m["atk"] if m["atk"] >= 0 else 0,
                m["level"],
                -cid,
            )

        sss_count = sum(1 for r in seen.values() if r == "SSS")
        if sss_count == 0 and len(seen) > 0:
            top_cands = sorted(seen.items(), key=score, reverse=True)
            promote_n = 2 if len(top_cands) >= 40 else 1
            for cid, _ in top_cands[:promote_n]:
                seen[cid] = "SSS"

        ss_count = sum(1 for r in seen.values() if r == "SS")
        if ss_count < 2 and len(seen) >= 4:
            non_sss = [(cid, r) for cid, r in seen.items() if r not in ("SSS", "SS")]
            non_sss.sort(key=score, reverse=True)
            for cid, _ in non_sss[: (2 - ss_count)]:
                seen[cid] = "SS"

        # Sort pack cards highest tier -> lowest tier, then ID
        cards_list = [
            {"id": cid, "rarity": r}
            for cid, r in sorted(seen.items(), key=lambda x: (-TIER_ORDER[x[1]], x[0]))
        ]
        packs_out.append({
            "code": p["code"],
            "name_en": p["name_en"],
            "name_vi": p["name_vi"],
            "unlock_rank": p["unlock_rank"],
            "price": p["price"],
            "cards_per_pack": 5,
            "alt_art_chance": 0.25 if p["code"] == "LEG" else 0.12,
            "card_count": len(cards_list),
            "cards": cards_list,
        })

    with open(os.path.join(DATA, "packs.json"), "w", encoding="utf-8") as f:
        json.dump(packs_out, f, ensure_ascii=False, indent=2)

    # Map card_id -> primary canonical rarity & pack codes
    card_packs = {}
    card_rarity = {}
    for p in packs_out:
        for entry in p["cards"]:
            cid = entry["id"]
            card_packs.setdefault(cid, []).append(p["code"])
            r = entry["rarity"]
            if cid not in card_rarity or TIER_ORDER[r] > TIER_ORDER[card_rarity[cid]]:
                card_rarity[cid] = r

    catalog_cards = []
    tier_lines = []
    for m in manifest:
        cid = m["id"]
        _, desc_vi = vi_texts.get(cid, (m["name_en"], m["desc_en"]))
        rarity = card_rarity.get(cid, infer_fallback_rarity(m))
        tier_lines.append(f"{cid} {TIER_ORDER[rarity]}\n")
        alt_rarities = {}
        for alt_id in m["alt_ids"]:
            alt_tier = alt_meta.get(str(alt_id), {}).get("tier", "SS")
            if alt_tier not in TIER_ORDER:
                alt_tier = "SS"
            alt_rarities[str(alt_id)] = alt_tier
            tier_lines.append(f"{alt_id} {TIER_ORDER[alt_tier]}\n")
        catalog_cards.append({
            "id": cid,
            "rule_alias": m.get("rule_alias", cid),
            "alt_ids": m["alt_ids"],
            "alt_rarities": alt_rarities,
            "name_en": m["name_en"],
            "name_vi": m["name_en"],  # Always preserve original English card name
            "desc_en": m["desc_en"],
            "desc_vi": desc_vi,
            "type": m["type"],
            "ygopro_type": m["ygopro_type"],
            "atk": m["atk"],
            "def": m["def"],
            "level": m["level"],
            "race": m["race"],
            "attribute": m["attribute"],
            "category": vi_categories.get(cid, 0),
            "limit_strict": m["limit_strict"],
            "limit_traditional": m["limit_traditional"],
            "pre_errata": m["pre_errata"],
            "rarity": rarity,
            "packs": card_packs.get(cid, ["LEG"]),
        })

    with open(os.path.join(RUNTIME, "rarity_tiers.txt"), "w", encoding="utf-8") as f:
        f.writelines(tier_lines)

    catalog = {
        "total_unique": len(catalog_cards),
        "total_artworks": len(catalog_cards) + sum(len(c["alt_ids"]) for c in catalog_cards),
        "cards": catalog_cards,
    }
    with open(os.path.join(DATA, "catalog.json"), "w", encoding="utf-8") as f:
        json.dump(catalog, f, ensure_ascii=False)

    print(f"Generated 6-tier packs.json ({len(packs_out)} packs), catalog.json ({catalog['total_unique']} cards), rarity_tiers.txt ({len(tier_lines)} entries).")
    for p in packs_out:
        counts = {t: sum(1 for c in p["cards"] if c["rarity"] == t) for t in ("SSS", "SS", "S", "A", "B", "C")}
        print(f"  {p['code']} ({p['card_count']}): {counts}")

if __name__ == "__main__":
    main()
