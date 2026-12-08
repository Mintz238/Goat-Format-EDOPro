import json
import os
import sqlite3

ROOT = r"c:\Users\Mintz\Downloads\New folder (5)\goat-pro"
DATA = os.path.join(ROOT, "data")
STARTERS_DIR = os.path.join(DATA, "starters")
BOTS_DIR = os.path.join(DATA, "bot_decks")
os.makedirs(STARTERS_DIR, exist_ok=True)
os.makedirs(BOTS_DIR, exist_ok=True)

def load_cdb_and_lflists():
    con = sqlite3.connect(os.path.join(DATA, "cards_en.cdb"))
    name_to_id = {}
    id_to_type = {}
    id_to_alias = {}
    id_to_name = {}
    for cid, alias, ctype, name in con.execute(
        "SELECT d.id, d.alias, d.type, t.name FROM datas d JOIN texts t ON d.id=t.id ORDER BY d.id"
    ):
        id_to_type[cid] = ctype
        id_to_alias[cid] = alias
        id_to_name[cid] = name
        # Prefer base cards (alias == 0) or distinct-name cards (not duplicate alt art)
        if name not in name_to_id or alias == 0:
            name_to_id[name] = cid
    con.close()

    def parse_lf(fname):
        res = {}
        with open(os.path.join(DATA, "lflists", fname), "r", encoding="utf-8") as f:
            for line in f:
                s = line.strip()
                if not s or s.startswith(("#", "!", "$")):
                    continue
                parts = s.split()
                if len(parts) >= 2 and parts[0].isdigit():
                    res[int(parts[0])] = int(parts[1])
        return res

    lf_strict = parse_lf("goat_strict_2005.lflist.conf")
    lf_trad = parse_lf("goat_traditional_2005.lflist.conf")
    return name_to_id, id_to_type, id_to_alias, id_to_name, lf_strict, lf_trad

# Starter decks by exact card name + count
STARTERS = {
    "starter_yugi": {
        "name_en": "Yugi Starter Deck",
        "name_vi": "Bộ Khởi Đầu - Yugi",
        "main": [
            ("Dark Magician", 1), ("Summoned Skull", 1), ("Gaia The Fierce Knight", 1), ("Curse of Dragon", 1),
            ("Celtic Guardian", 2), ("Mystical Elf", 2), ("Giant Soldier of Stone", 2), ("Feral Imp", 2),
            ("Beaver Warrior", 2), ("Neo the Magic Swordsman", 2), ("Sorcerer of the Doomed", 2),
            ("Man-Eater Bug", 1), ("Magician of Faith", 1), ("Sangan", 1), ("Kuriboh", 1),
            ("Wall of Illusion", 1), ("Mystical Space Typhoon", 1), ("Fissure", 2), ("Soul Exchange", 1),
            ("Card Destruction", 1), ("Swords of Revealing Light", 1), ("Dark Energy", 2), ("Book of Secret Arts", 2),
            ("Polymerization", 1), ("Trap Hole", 2), ("Waboku", 2), ("Spellbinding Circle", 1), ("Castle Walls", 1),
        ],
        "extra": [("Gaia the Dragon Champion", 1)],
        "side": [],
    },
    "starter_kaiba": {
        "name_en": "Kaiba Starter Deck",
        "name_vi": "Bộ Khởi Đầu - Kaiba",
        "main": [
            ("Blue-Eyes White Dragon", 1), ("Lord of D.", 1), ("The Flute of Summoning Dragon", 1),
            ("La Jinn the Mystical Genie of the Lamp", 2), ("Battle Ox", 2), ("Ryu-Kishin Powered", 2),
            ("Rogue Doll", 2), ("Mystic Horseman", 2), ("Kojikocy", 2), ("Pale Beast", 1),
            ("Master & Expert", 2), ("Judge Man", 1), ("Dark Assailant", 1), ("Saggi the Dark Clown", 2),
            ("Mysterious Puppeteer", 1), ("Hane-Hane", 1), ("Fissure", 2), ("De-Spell", 1),
            ("Remove Trap", 1), ("Invigoration", 2), ("Malevolent Nuzzler", 1), ("Polymerization", 1),
            ("Trap Hole", 2), ("Reinforcements", 2), ("Reverse Trap", 1), ("Shadow Spell", 1), ("Just Desserts", 2),
        ],
        "extra": [("Rabid Horseman", 1)],
        "side": [],
    },
    "starter_jonouchi": {
        "name_en": "Jonouchi Starter Deck",
        "name_vi": "Bộ Khởi Đầu - Jonouchi",
        "main": [
            ("Red-Eyes Black Dragon", 1), ("Flame Swordsman", 0), ("Baby Dragon", 2), ("Time Wizard", 1),
            ("Gearfried the Iron Knight", 2), ("Masaki the Legendary Swordsman", 2), ("Flame Manipulator", 2),
            ("Garoozis", 2), ("Axe Raider", 2), ("Swordsman of Landstar", 2), ("Kagemusha of the Blue Flame", 2),
            ("Armored Lizard", 2), ("Coyote", 0), ("Tiger Axe", 2), ("7 Colored Fish", 2),
            ("Penguin Soldier", 1), ("Polymerization", 1), ("Graceful Dice", 1), ("Fissure", 2),
            ("Malevolent Nuzzler", 2), ("Dian Keto the Cure Master", 1), ("Block Attack", 1),
            ("Trap Hole", 2), ("Skull Dice", 1), ("Kunai with Chain", 0), ("Waboku", 2), ("Reinforcements", 2),
        ],
        "extra": [("Thousand Dragon", 1), ("Flame Swordsman", 1)],
        "side": [],
    },
}

# Load all 29 opponent deck & campaign specs from modular data/bot_deck_specs.json
with open(os.path.join(DATA, "bot_deck_specs.json"), "r", encoding="utf-8") as _f:
    CHARACTERS = json.load(_f)

def resolve_deck(spec_list, extra_list, side_list, name_to_id, lf_map, id_to_type, id_to_alias):
    def expand(pairs):
        out = []
        for cname, cnt in pairs:
            if cnt <= 0:
                continue
            if cname not in name_to_id:
                raise KeyError(f"Card not found in cards_en.cdb: {cname}")
            cid = name_to_id[cname]
            for _ in range(cnt):
                out.append(cid)
        return out

    main_ids = expand(spec_list)
    extra_ids = expand(extra_list)
    side_ids = expand(side_list)
    return main_ids, extra_ids, side_ids

def write_ydk(path, main_ids, extra_ids, side_ids):
    lines = ["#created by GoatPro\n", "#main\n"]
    lines.extend(f"{cid}\n" for cid in main_ids)
    lines.append("#extra\n")
    lines.extend(f"{cid}\n" for cid in extra_ids)
    lines.append("!side\n")
    lines.extend(f"{cid}\n" for cid in side_ids)
    with open(path, "w", encoding="utf-8") as f:
        f.writelines(lines)

def main():
    name_to_id, id_to_type, id_to_alias, id_to_name, lf_strict, lf_trad = load_cdb_and_lflists()

    # Build Starters
    starters_meta = []
    for sid, spec in STARTERS.items():
        main_ids, extra_ids, side_ids = resolve_deck(spec["main"], spec["extra"], spec["side"], name_to_id, lf_strict, id_to_type, id_to_alias)
        ydk_path = os.path.join(STARTERS_DIR, f"{sid}.ydk")
        write_ydk(ydk_path, main_ids, extra_ids, side_ids)
        starters_meta.append({
            "id": sid,
            "name_en": spec["name_en"],
            "name_vi": spec["name_vi"],
            "ydk": f"data/starters/{sid}.ydk",
            "main": main_ids,
            "extra": extra_ids,
            "side": side_ids,
        })
        print(f"Starter {sid}: main={len(main_ids)}, extra={len(extra_ids)}")

    # Build Bot Decks (strict + traditional) & campaign.json
    ranks_info = [
        {"rank": 1, "name_en": "Rank 1 — Duelist Kingdom Qualifier", "name_vi": "Hạng 1 — Vòng Loại Vương Quốc Bài Thủ", "wins_to_advance": 2, "unlock_packs": ["LOB", "MRD", "MRL"]},
        {"rank": 2, "name_en": "Rank 2 — Island Challengers", "name_vi": "Hạng 2 — Thử Thách Đảo Hoang", "wins_to_advance": 3, "unlock_packs": ["PSV", "LON"]},
        {"rank": 3, "name_en": "Rank 3 — Battle City Preliminaries", "name_vi": "Hạng 3 — Vòng Loại Thành Phố Chiến Đấu", "wins_to_advance": 3, "unlock_packs": ["LOD", "PGD", "LEG"]},
        {"rank": 4, "name_en": "Rank 4 — Quarterfinalists", "name_vi": "Hạng 4 — Tứ Kết Battle City", "wins_to_advance": 4, "unlock_packs": ["MFC", "DCR"]},
        {"rank": 5, "name_en": "Rank 5 — Shadow Realm Keepers", "name_vi": "Hạng 5 — Kẻ Gác Cổng Bóng Tối", "wins_to_advance": 4, "unlock_packs": ["IOC", "AST"]},
        {"rank": 6, "name_en": "Rank 6 — KaibaCorp Summit", "name_vi": "Hạng 6 — Đỉnh Tháp KaibaCorp", "wins_to_advance": 2, "unlock_packs": ["SOD", "RDS"]},
        {"rank": 7, "name_en": "Rank 7 — Throne of the Pharaoh", "name_vi": "Hạng 7 — Ngai Vàng Pharaoh", "wins_to_advance": 2, "unlock_packs": ["FET", "TLM"]},
    ]

    chars_out = []
    for ch in CHARACTERS:
        main_strict, extra_ids, _ = resolve_deck(ch["deck_main"], ch["deck_extra"], [], name_to_id, lf_strict, id_to_type, id_to_alias)
        if len(main_strict) != 40:
            raise ValueError(f"Bot {ch['id']} strict main deck size is {len(main_strict)}, expected exactly 40!")
        strict_path = os.path.join(BOTS_DIR, f"{ch['id']}_strict.ydk")
        write_ydk(strict_path, main_strict, extra_ids, [])

        # Traditional variant swaps 2 cards for iconic Forbidden classics
        main_trad = list(main_strict)
        for old_name, new_name in ch.get("trad_swaps", []):
            old_id = name_to_id[old_name]
            new_id = name_to_id[new_name]
            if old_id not in main_trad:
                raise ValueError(f"Bot {ch['id']} trad_swap source '{old_name}' missing from deck_main!")
            idx = main_trad.index(old_id)
            main_trad[idx] = new_id
        if len(main_trad) != 40:
            raise ValueError(f"Bot {ch['id']} trad main deck size is {len(main_trad)}, expected exactly 40!")
        trad_path = os.path.join(BOTS_DIR, f"{ch['id']}_traditional.ydk")
        write_ydk(trad_path, main_trad, extra_ids, [])

        ace_id = name_to_id[ch["ace_card"]]
        chars_out.append({
            "id": ch["id"],
            "rank": ch["rank"],
            "is_bonus_master": ch.get("is_bonus_master", False),
            "name_en": ch["name_en"],
            "name_vi": ch["name_vi"],
            "title_en": ch["title_en"],
            "title_vi": ch["title_vi"],
            "archetype_en": ch["archetype_en"],
            "archetype_vi": ch["archetype_vi"],
            "ace_card_id": ace_id,
            "ace_card_name": ch["ace_card"],
            "bot_ai": ch["bot_ai"],
            "difficulty": ch["difficulty"],
            "reward_dp_single": ch["reward_dp_single"],
            "reward_dp_match": ch["reward_dp_match"],
            "quote_vi": ch["quote_vi"],
            "quote_en": ch["quote_en"],
            "portrait": f"assets/characters/{ch['id']}.png",
            "deck_strict": f"data/bot_decks/{ch['id']}_strict.ydk",
            "deck_traditional": f"data/bot_decks/{ch['id']}_traditional.ydk",
            "deck_main_strict": main_strict,
            "deck_extra_strict": extra_ids,
            "deck_main_trad": main_trad,
            "deck_extra_trad": extra_ids,
            "reward_pool_strict": sorted(set(main_strict + extra_ids)),
            "reward_pool_traditional": sorted(set(main_trad + extra_ids)),
        })
        print(f"Bot {ch['id']} (Rank {ch['rank']}): main={len(main_strict)}, extra={len(extra_ids)}")

    campaign = {
        "ranks": ranks_info,
        "starters": starters_meta,
        "characters": chars_out,
    }
    with open(os.path.join(DATA, "campaign.json"), "w", encoding="utf-8") as f:
        json.dump(campaign, f, ensure_ascii=False, indent=2)
    print("Generated campaign.json, starters, and bot_decks!")

if __name__ == "__main__":
    main()
