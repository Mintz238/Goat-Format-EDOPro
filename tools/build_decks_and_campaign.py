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
    id_to_attr = {}
    for cid, alias, ctype, attr, name in con.execute(
        "SELECT d.id, d.alias, d.type, d.attribute, t.name FROM datas d JOIN texts t ON d.id=t.id ORDER BY d.id"
    ):
        id_to_type[cid] = ctype
        id_to_alias[cid] = alias
        id_to_name[cid] = name
        id_to_attr[cid] = attr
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
    return name_to_id, id_to_type, id_to_alias, id_to_name, id_to_attr, lf_strict, lf_trad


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

RANKS_INFO = [
    {
        "rank": 1,
        "name_en": "Rank 1 — Duelist Kingdom Qualifier",
        "name_vi": "Hạng 1 — Vòng Loại Vương Quốc Bài Thủ",
        "min_rp": 0,
        "wins_to_advance": 2,
        "unlock_packs": ["LOB", "MRD"],
        "milestone_reward": None,
    },
    {
        "rank": 2,
        "name_en": "Rank 2 — Island Challengers",
        "name_vi": "Hạng 2 — Bờ Biển Đảo Hoang",
        "min_rp": 120,
        "wins_to_advance": 3,
        "unlock_packs": ["MRL", "PSV"],
        "milestone_reward": {"dp": 400, "cards": [{"rarity": "S", "count": 1}]},
    },
    {
        "rank": 3,
        "name_en": "Rank 3 — Battle City Preliminaries",
        "name_vi": "Hạng 3 — Vòng Loại Battle City",
        "min_rp": 260,
        "wins_to_advance": 3,
        "unlock_packs": ["LON", "LOD"],
        "milestone_reward": {"dp": 600, "cards": [{"rarity": "S", "count": 1}]},
    },
    {
        "rank": 4,
        "name_en": "Rank 4 — Battle City Quarterfinals",
        "name_vi": "Hạng 4 — Tứ Kết Battle City",
        "min_rp": 430,
        "wins_to_advance": 4,
        "unlock_packs": ["PGD", "LEG"],
        "milestone_reward": {"dp": 850, "cards": [{"rarity": "S", "count": 1}, {"rarity": "SS", "count": 1}]},
    },
    {
        "rank": 5,
        "name_en": "Rank 5 — Shadow Realm Keepers",
        "name_vi": "Hạng 5 — Cổng Bóng Tối",
        "min_rp": 630,
        "wins_to_advance": 4,
        "unlock_packs": ["MFC", "DCR"],
        "milestone_reward": {"dp": 1100, "cards": [{"rarity": "S", "count": 1}, {"rarity": "SS", "count": 1}]},
    },
    {
        "rank": 6,
        "name_en": "Rank 6 — KaibaCorp Summit",
        "name_vi": "Hạng 6 — Đỉnh Tháp KaibaCorp",
        "min_rp": 860,
        "wins_to_advance": 4,
        "unlock_packs": ["IOC", "AST"],
        "milestone_reward": {"dp": 1400, "cards": [{"rarity": "S", "count": 1}, {"rarity": "SS", "count": 1}]},
    },
    {
        "rank": 7,
        "name_en": "Rank 7 — Throne of the Pharaoh",
        "name_vi": "Hạng 7 — Ngai Vàng Pharaoh",
        "min_rp": 1120,
        "wins_to_advance": 3,
        "unlock_packs": ["SOD", "RDS"],
        "milestone_reward": {"dp": 1750, "cards": [{"rarity": "SS", "count": 2}]},
    },
    {
        "rank": 8,
        "name_en": "Rank 8 — Duel Academy (GX Ep 1-7)",
        "name_vi": "Hạng 8 — Học Viện Đấu Bài (GX)",
        "min_rp": 1420,
        "wins_to_advance": 4,
        "unlock_packs": ["FET", "TLM"],
        "milestone_reward": {"dp": 2100, "cards": [{"rarity": "SS", "count": 1}, {"rarity": "SSS", "count": 1}]},
    },
    {
        "rank": 9,
        "name_en": "Rank 9 — Grandmaster Trials",
        "name_vi": "Hạng 9 — Đỉnh Cao Huyền Thoại",
        "min_rp": 1760,
        "wins_to_advance": 2,
        "unlock_packs": [],
        "milestone_reward": {"dp": 2500, "cards": [{"rarity": "SS", "count": 2}, {"rarity": "SSS", "count": 1}]},
    },
    {
        "rank": 10,
        "name_en": "Rank 10 — The Apex of Goat Format",
        "name_vi": "Hạng 10 — Vực Thẳm Tháng 4/2005",
        "min_rp": 2150,
        "wins_to_advance": 1,
        "unlock_packs": [],
        "milestone_reward": {"dp": 3000, "cards": [{"rarity": "SSS", "count": 3}]},
    },
]

# Exact sequential character order & (rank, unlock_rp) mapping for all 33 regular characters
CHAR_PROGRESSION = [
    # Rank 1 (0 -> 119)
    ("anzu", 1, 0),
    ("honda", 1, 30),
    ("mokuba", 1, 60),
    ("ryuzaki", 1, 90),
    # Rank 2 (120 -> 259)
    ("haga", 2, 120),
    ("kajiki", 2, 155),
    ("bonz", 2, 190),
    ("panik", 2, 225),
    # Rank 3 (260 -> 429)
    ("mai", 3, 260),
    ("keith", 3, 300),
    ("espa_roba", 3, 340),
    ("paradox", 3, 385),
    # Rank 4 (430 -> 629)
    ("jonouchi", 4, 430),
    ("pegasus", 4, 480),
    ("arkana", 4, 530),
    ("strings", 4, 580),
    # Rank 5 (630 -> 859)
    ("bakura", 5, 630),
    ("odion", 5, 685),
    ("ishizu", 5, 740),
    ("marik", 5, 800),
    # Rank 6 (860 -> 1119)
    ("rebecca", 6, 860),
    ("duke", 6, 925),
    ("lumis", 6, 990),
    ("kaiba", 6, 1055),
    # Rank 7 (1120 -> 1419)
    ("solomon", 7, 1120),
    ("shadi", 7, 1215),
    ("yugi", 7, 1315),
    # Rank 8 (1420 -> 1759) — Duel Academy GX Ep 1-7
    ("misawa", 8, 1420),
    ("manjoume", 8, 1505),
    ("chronos", 8, 1590),
    ("judai", 8, 1675),
    # Rank 9 (1760 -> 2149) — Grandmaster Trials
    ("kaiba_master", 9, 1760),
    ("yugi_master", 9, 1950),
]

TIER_DIFFICULTY = {1: 2, 2: 4, 3: 6, 4: 8, 5: 10}

# Cards too oppressive for Tier 1 (White/Starter) — downgraded to beginner-friendly cards in Tier 1
TIER1_DOWNGRADE_MAP = {
    "Pot of Greed": "Fissure",
    "Graceful Charity": "Trap Hole",
    "Delinquent Duo": "Waboku",
    "Heavy Storm": "Dust Tornado",
    "Mirror Force": "Sakuretsu Armor",
    "Torrential Tribute": "Trap Hole",
    "Ring of Destruction": "Bottomless Trap Hole",
    "Solemn Judgment": "Magic Jammer",
    "Metamorphosis": "Fissure",
    "Snatch Steal": "Fissure",
    "Premature Burial": "Waboku",
    "Black Luster Soldier - Envoy of the Beginning": "Luster Dragon",
    "Dark Magician of Chaos": "Sorcerer of the Doomed",
    "Chaos Sorcerer": "Neo the Magic Swordsman",
    "Breaker the Magical Warrior": "Gemini Elf",
    "Tribe-Infecting Virus": "7 Colored Fish",
    "Sinister Serpent": "Penguin Soldier",
    "Cyber Jar": "Man-Eater Bug",
    "Morphing Jar": "Man-Eater Bug",
    "Royal Decree": "Trap Hole",
    "Skill Drain": "Waboku",
    "Dimension Fusion": "Waboku",
    "Call of the Haunted": "Waboku",
    "Book of Moon": "Block Attack",
    "Nobleman of Crossout": "Fissure",
}

# Progressive staple injection pools for Tiers 2..5
TIER2_STAPLES = [
    ("Mystical Space Typhoon", 1),
    ("Sangan", 1),
    ("Magician of Faith", 1),
    ("Sakuretsu Armor", 2),
    ("Bottomless Trap Hole", 2),
    ("Fissure", 2),
    ("Dust Tornado", 1),
    ("Swords of Revealing Light", 1),
]

TIER3_STAPLES = [
    ("Mystical Space Typhoon", 1),
    ("Sangan", 1),
    ("Magician of Faith", 1),
    ("Breaker the Magical Warrior", 1),
    ("Exiled Force", 1),
    ("Nobleman of Crossout", 2),
    ("Smashing Ground", 2),
    ("Book of Moon", 2),
    ("Snatch Steal", 1),
    ("Premature Burial", 1),
    ("Call of the Haunted", 1),
    ("Dust Tornado", 2),
    ("Sakuretsu Armor", 2),
    ("Bottomless Trap Hole", 1),
]

TIER4_STAPLES = [
    ("Pot of Greed", 1),
    ("Graceful Charity", 1),
    ("Heavy Storm", 1),
    ("Mystical Space Typhoon", 1),
    ("Snatch Steal", 1),
    ("Premature Burial", 1),
    ("Nobleman of Crossout", 2),
    ("Book of Moon", 2),
    ("Scapegoat", 2),
    ("Smashing Ground", 1),
    ("Breaker the Magical Warrior", 1),
    ("Tribe-Infecting Virus", 1),
    ("Sinister Serpent", 1),
    ("Sangan", 1),
    ("Magician of Faith", 2),
    ("Mirror Force", 1),
    ("Torrential Tribute", 1),
    ("Call of the Haunted", 1),
    ("Dust Tornado", 1),
    ("Sakuretsu Armor", 2),
]

TIER5_STAPLES = [
    ("Pot of Greed", 1),
    ("Graceful Charity", 1),
    ("Delinquent Duo", 1),
    ("Heavy Storm", 1),
    ("Mystical Space Typhoon", 1),
    ("Snatch Steal", 1),
    ("Premature Burial", 1),
    ("Nobleman of Crossout", 2),
    ("Book of Moon", 2),
    ("Scapegoat", 2),
    ("Metamorphosis", 2),
    ("Breaker the Magical Warrior", 1),
    ("Tribe-Infecting Virus", 1),
    ("Sinister Serpent", 1),
    ("Sangan", 1),
    ("Magician of Faith", 2),
    ("Tsukuyomi", 1),
    ("D.D. Warrior Lady", 1),
    ("Mirror Force", 1),
    ("Torrential Tribute", 1),
    ("Ring of Destruction", 1),
    ("Call of the Haunted", 1),
    ("Solemn Judgment", 2),
    ("Dust Tornado", 1),
]

TIER5_EXTRA_FUSIONS = [
    ("Thousand-Eyes Restrict", 3),
    ("Dark Balter the Terrible", 2),
    ("Ryu Senshi", 2),
    ("Fiend Skull Dragon", 2),
    ("Reaper on the Nightmare", 2),
    ("King Dragun", 2),
    ("Dark Blade the Dragon Knight", 2),
]

TRAD_CLASSICS = [
    "Raigeki",
    "Monster Reborn",
    "Dark Hole",
    "Change of Heart",
    "Harpie's Feather Duster",
    "Imperial Order",
    "Painful Choice",
]


def resolve_deck(spec_list, extra_list, side_list, name_to_id):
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

    return expand(spec_list), expand(extra_list), expand(side_list)


def write_ydk(path, main_ids, extra_ids, side_ids):
    lines = ["#created by GoatPro\n", "#main\n"]
    lines.extend(f"{cid}\n" for cid in main_ids)
    lines.append("#extra\n")
    lines.extend(f"{cid}\n" for cid in extra_ids)
    lines.append("!side\n")
    lines.extend(f"{cid}\n" for cid in side_ids)
    with open(path, "w", encoding="utf-8") as f:
        f.writelines(lines)


def rule_key(cid, id_to_alias):
    al = id_to_alias.get(cid, 0)
    return al if al != 0 else cid


def can_add_card(cid, current_list, lf_map, id_to_alias):
    rk = rule_key(cid, id_to_alias)
    lim = lf_map.get(rk, lf_map.get(cid, -1))
    if lim <= 0:
        return False
    cnt = sum(1 for x in current_list if rule_key(x, id_to_alias) == rk)
    return cnt < lim


def build_tier_deck(base_main, base_extra, tier, name_to_id, id_to_alias, id_to_attr, id_to_type, id_to_name, lf_strict):
    """
    Build a 100% legal 40-card deck for color tier 1..5 while preserving the character's core identity.
    """
    deck = list(base_main)
    extra = list(base_extra)

    if tier == 1:
        # Downgrade overly oppressive staples for White (Starter) tier so every character starts approachable
        out = []
        for cid in deck:
            cname = id_to_name.get(cid, "")
            target_id = name_to_id[TIER1_DOWNGRADE_MAP[cname]] if cname in TIER1_DOWNGRADE_MAP else cid
            if can_add_card(target_id, out, lf_strict, id_to_alias):
                out.append(target_id)
            else:
                for fb in ("Fissure", "Trap Hole", "Waboku", "Sakuretsu Armor", "Dust Tornado", "Luster Dragon", "Gemini Elf", "7 Colored Fish", "Block Attack"):
                    fb_id = name_to_id[fb]
                    if can_add_card(fb_id, out, lf_strict, id_to_alias):
                        out.append(fb_id)
                        break
        return out[:40], extra

    # For Tiers 2..5: preserve character's core identity cards (front portion of deck_main)
    # and progressively upgrade filler slots with tier-appropriate Goat staples
    if tier == 2:
        preserve_core = 28
        staples = TIER2_STAPLES
    elif tier == 3:
        preserve_core = 24
        staples = TIER3_STAPLES
    elif tier == 4:
        preserve_core = 20
        staples = TIER4_STAPLES
    else:  # tier == 5 (Red — Apex / Max-Optimized)
        preserve_core = 17
        staples = TIER5_STAPLES

    core = list(deck[:preserve_core])
    tail = list(deck[preserve_core:])

    # Collect staple candidates to inject (respecting strict banlist and current copies in core)
    injected = []
    for sname, wanted in staples:
        sid = name_to_id[sname]
        rk = rule_key(sid, id_to_alias)
        lim = lf_strict.get(rk, lf_strict.get(sid, 0))
        have = sum(1 for x in core + injected if rule_key(x, id_to_alias) == rk)
        add_n = min(wanted, lim) - have
        for _ in range(max(0, add_n)):
            if len(core) + len(injected) < 40:
                injected.append(sid)

    # At Tier 5, also inject BLS - Envoy of the Beginning if deck has >= 3 LIGHT & >= 3 DARK monsters!
    if tier == 5:
        bls_id = name_to_id["Black Luster Soldier - Envoy of the Beginning"]
        combined = core + injected
        if can_add_card(bls_id, combined, lf_strict, id_to_alias):
            lights = sum(1 for x in combined if (id_to_type.get(x, 0) & 0x1) and id_to_attr.get(x, 0) == 0x10)
            darks = sum(1 for x in combined if (id_to_type.get(x, 0) & 0x1) and id_to_attr.get(x, 0) == 0x20)
            if lights >= 3 and darks >= 3:
                if len(injected) > 0 and len(core) + len(injected) >= 40:
                    injected[-1] = bls_id
                elif len(core) + len(injected) < 40:
                    injected.append(bls_id)

    result = core + injected
    # Fill any remaining slots up to 40 from original tail first, then safe staples
    for cid in tail:
        if len(result) >= 40:
            break
        if can_add_card(cid, result, lf_strict, id_to_alias):
            result.append(cid)

    for fb_name in ("Sakuretsu Armor", "Smashing Ground", "Bottomless Trap Hole", "Dust Tornado", "Book of Moon", "Fissure", "Waboku", "Trap Hole"):
        if len(result) >= 40:
            break
        fb_id = name_to_id[fb_name]
        while len(result) < 40 and can_add_card(fb_id, result, lf_strict, id_to_alias):
            result.append(fb_id)

    # For Tier 5 (and Tier 4 if Metamorphosis is present), ensure Extra Deck has competitive Goat Fusions
    meta_id = name_to_id["Metamorphosis"]
    if tier == 5 or meta_id in result:
        for fname, fcnt in TIER5_EXTRA_FUSIONS:
            fid = name_to_id[fname]
            for _ in range(fcnt):
                if can_add_card(fid, extra, lf_strict, id_to_alias):
                    extra.append(fid)

    return result[:40], extra


def make_trad_variant(main_strict, trad_swaps, name_to_id, id_to_alias, lf_trad):
    """Build a legal Traditional variant by swapping 2 cards for iconic Forbidden classics."""
    main_trad = list(main_strict)
    swapped = 0
    for old_name, new_name in (trad_swaps or []):
        old_id = name_to_id.get(old_name)
        new_id = name_to_id.get(new_name)
        if old_id in main_trad and new_id and can_add_card(new_id, main_trad, lf_trad, id_to_alias):
            idx = main_trad.index(old_id)
            main_trad[idx] = new_id
            swapped += 1

    # Ensure at least 2 Forbidden classics are swapped in
    for classic_name in TRAD_CLASSICS:
        if swapped >= 2:
            break
        cid = name_to_id[classic_name]
        if not can_add_card(cid, main_trad, lf_trad, id_to_alias):
            continue
        # Replace from the end (lowest-priority filler slot)
        main_trad[-(swapped + 1)] = cid
        swapped += 1

    return main_trad


def update_packs_unlock_ranks():
    pack_rank_map = {}
    for rk in RANKS_INFO:
        for code in rk["unlock_packs"]:
            pack_rank_map[code] = rk["rank"]

    packs_path = os.path.join(DATA, "packs.json")
    with open(packs_path, "r", encoding="utf-8") as f:
        packs = json.load(f)

    for pk in packs:
        code = pk["code"]
        if code in pack_rank_map:
            pk["unlock_rank"] = pack_rank_map[code]

    with open(packs_path, "w", encoding="utf-8") as f:
        json.dump(packs, f, ensure_ascii=False, indent=2)
    print(f"Updated unlock_rank for {len(packs)} packs across Ranks 1-8.")


def main():
    name_to_id, id_to_type, id_to_alias, id_to_name, id_to_attr, lf_strict, lf_trad = load_cdb_and_lflists()

    # 1. Build Starters
    starters_meta = []
    for sid, spec in STARTERS.items():
        main_ids, extra_ids, side_ids = resolve_deck(spec["main"], spec["extra"], spec["side"], name_to_id)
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

    # 2. Update packs.json unlock_rank for 10-rank progression
    update_packs_unlock_ranks()

    # 3. Load all 33 character specs and index by id
    with open(os.path.join(DATA, "bot_deck_specs.json"), "r", encoding="utf-8") as f:
        raw_chars = json.load(f)
    char_by_id = {c["id"]: c for c in raw_chars}

    chars_out = []
    total_tier_decks = 0

    for order_idx, (cid, new_rank, unlock_rp) in enumerate(CHAR_PROGRESSION):
        ch = char_by_id[cid]
        base_main, base_extra, _ = resolve_deck(ch["deck_main"], ch["deck_extra"], [], name_to_id)
        if len(base_main) != 40:
            raise ValueError(f"Bot {cid} base main deck size is {len(base_main)}, expected 40!")

        tier_decks = {}
        reward_strict_set = set()
        reward_trad_set = set()

        for tier in range(1, 6):
            t_main_strict, t_extra = build_tier_deck(
                base_main, base_extra, tier, name_to_id, id_to_alias, id_to_attr, id_to_type, id_to_name, lf_strict
            )
            if len(t_main_strict) != 40:
                raise ValueError(f"Bot {cid} tier {tier} strict size {len(t_main_strict)} != 40")

            t_main_trad = make_trad_variant(t_main_strict, ch.get("trad_swaps", []), name_to_id, id_to_alias, lf_trad)
            if len(t_main_trad) != 40:
                raise ValueError(f"Bot {cid} tier {tier} trad size {len(t_main_trad)} != 40")

            strict_rel = f"data/bot_decks/{cid}_t{tier}_strict.ydk"
            trad_rel = f"data/bot_decks/{cid}_t{tier}_traditional.ydk"
            write_ydk(os.path.join(ROOT, strict_rel), t_main_strict, t_extra, [])
            write_ydk(os.path.join(ROOT, trad_rel), t_main_trad, t_extra, [])
            total_tier_decks += 2

            # Also write backwards-compatible base .ydk for tier 1
            if tier == 1:
                write_ydk(os.path.join(BOTS_DIR, f"{cid}_strict.ydk"), t_main_strict, t_extra, [])
                write_ydk(os.path.join(BOTS_DIR, f"{cid}_traditional.ydk"), t_main_trad, t_extra, [])

            tier_decks[str(tier)] = {
                "tier": tier,
                "difficulty": TIER_DIFFICULTY[tier],
                "deck_strict": strict_rel,
                "deck_traditional": trad_rel,
                "deck_main_strict": t_main_strict,
                "deck_extra_strict": t_extra,
                "deck_main_trad": t_main_trad,
                "deck_extra_trad": t_extra,
            }

            if tier in (1, 3, 5):
                reward_strict_set.update(t_main_strict)
                reward_strict_set.update(t_extra)
                reward_trad_set.update(t_main_trad)
                reward_trad_set.update(t_extra)

        ace_id = name_to_id[ch["ace_card"]]
        t1 = tier_decks["1"]
        chars_out.append({
            "id": cid,
            "rank": new_rank,
            "order_index": order_idx,
            "unlock_rp": unlock_rp,
            "is_bonus_master": ch.get("is_bonus_master", False),
            "is_mystery_boss": False,
            "name_en": ch["name_en"],
            "name_vi": ch["name_vi"],
            "title_en": ch["title_en"],
            "title_vi": ch["title_vi"],
            "archetype_en": ch["archetype_en"],
            "archetype_vi": ch["archetype_vi"],
            "ace_card_id": ace_id,
            "ace_card_name": ch["ace_card"],
            "bot_ai": ch["bot_ai"],
            "difficulty": TIER_DIFFICULTY[1],
            "reward_dp_single": ch["reward_dp_single"],
            "reward_dp_match": ch["reward_dp_match"],
            "quote_vi": ch["quote_vi"],
            "quote_en": ch["quote_en"],
            "portrait": f"assets/characters/{cid}.png",
            "deck_strict": t1["deck_strict"],
            "deck_traditional": t1["deck_traditional"],
            "deck_main_strict": t1["deck_main_strict"],
            "deck_extra_strict": t1["deck_extra_strict"],
            "deck_main_trad": t1["deck_main_trad"],
            "deck_extra_trad": t1["deck_extra_trad"],
            "tier_decks": tier_decks,
            "reward_pool_strict": sorted(reward_strict_set),
            "reward_pool_traditional": sorted(reward_trad_set),
        })

    # 4. Build Rank 10 Mystery Boss — Phantom Duelist (20 goatformat.com decks)
    with open(os.path.join(DATA, "phantom_decks.json"), "r", encoding="utf-8") as f:
        phantom_specs = json.load(f)

    mystery_decks_out = []
    phantom_reward_strict = set()
    phantom_reward_trad = set()

    for pdeck in phantom_specs:
        p_main_strict, p_extra, _ = resolve_deck(pdeck["main"], pdeck.get("extra", []), [], name_to_id)
        if len(p_main_strict) != 40:
            raise ValueError(f"Phantom deck {pdeck['id']} strict size {len(p_main_strict)} != 40")
        p_main_trad = make_trad_variant(p_main_strict, pdeck.get("trad_swaps", []), name_to_id, id_to_alias, lf_trad)
        if len(p_main_trad) != 40:
            raise ValueError(f"Phantom deck {pdeck['id']} trad size {len(p_main_trad)} != 40")

        strict_rel = f"data/bot_decks/phantom_{pdeck['id']}_strict.ydk"
        trad_rel = f"data/bot_decks/phantom_{pdeck['id']}_traditional.ydk"
        write_ydk(os.path.join(ROOT, strict_rel), p_main_strict, p_extra, [])
        write_ydk(os.path.join(ROOT, trad_rel), p_main_trad, p_extra, [])
        total_tier_decks += 2

        phantom_reward_strict.update(p_main_strict)
        phantom_reward_strict.update(p_extra)
        phantom_reward_trad.update(p_main_trad)
        phantom_reward_trad.update(p_extra)

        mystery_decks_out.append({
            "id": pdeck["id"],
            "name_en": pdeck["name_en"],
            "name_vi": pdeck["name_vi"],
            "bot_ai": pdeck["bot_ai"],
            "deck_strict": strict_rel,
            "deck_traditional": trad_rel,
            "deck_main_strict": p_main_strict,
            "deck_extra_strict": p_extra,
            "deck_main_trad": p_main_trad,
            "deck_extra_trad": p_extra,
        })

    first_m = mystery_decks_out[0]
    chars_out.append({
        "id": "phantom_duelist",
        "rank": 10,
        "order_index": len(CHAR_PROGRESSION),
        "unlock_rp": 2150,
        "is_bonus_master": True,
        "is_mystery_boss": True,
        "name_en": "??? — The Phantom Duelist",
        "name_vi": "??? — Kẻ Vô Danh",
        "title_en": "Avatar of April 2005",
        "title_vi": "Bóng Ma Kỷ Nguyên Goat 2005",
        "archetype_en": "Random Meta (20 GoatFormat.com Decks)",
        "archetype_vi": "Ngẫu Nhiên 20 Bộ Meta Huyền Thoại",
        "ace_card_id": name_to_id["Black Luster Soldier - Envoy of the Beginning"],
        "ace_card_name": "???",
        "bot_ai": "GoatControl",
        "difficulty": 10,
        "reward_dp_single": 1400,
        "reward_dp_match": 3200,
        "quote_vi": "...Ngươi đã chạm tới vực thẳm của tháng 4/2005. Mỗi trận đấu là một bộ bài huyền thoại khác nhau — hãy sống sót nếu có thể!",
        "quote_en": "...You have reached the apex of April 2005. Every duel brings a different legendary deck — survive if you can!",
        "portrait": "assets/characters/phantom_duelist.png",
        "deck_strict": first_m["deck_strict"],
        "deck_traditional": first_m["deck_traditional"],
        "deck_main_strict": first_m["deck_main_strict"],
        "deck_extra_strict": first_m["deck_extra_strict"],
        "deck_main_trad": first_m["deck_main_trad"],
        "deck_extra_trad": first_m["deck_extra_trad"],
        "mystery_decks": mystery_decks_out,
        "reward_pool_strict": sorted(phantom_reward_strict),
        "reward_pool_traditional": sorted(phantom_reward_trad),
    })

    campaign = {
        "ranks": RANKS_INFO,
        "starters": starters_meta,
        "characters": chars_out,
    }
    with open(os.path.join(DATA, "campaign.json"), "w", encoding="utf-8") as f:
        json.dump(campaign, f, ensure_ascii=False, indent=2)
    print(f"Generated campaign.json: {len(RANKS_INFO)} ranks, {len(chars_out)} characters, {total_tier_decks} tier/phantom bot decks!")


if __name__ == "__main__":
    main()
