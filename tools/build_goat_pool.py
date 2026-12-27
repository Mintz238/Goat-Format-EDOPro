import json
import os
import re
import shutil
import sqlite3

import patch_scripts

ROOT = r"c:\Users\Mintz\Downloads\New folder (5)\goat-pro"
RAW = os.path.join(ROOT, "data", "raw")
RUNTIME = os.path.join(ROOT, "engine", "runtime")

CORE_BOOSTERS = {
    "LOB", "MRD", "MRL", "SRL", "PSV", "LON", "LOD", "PGD",
    "MFC", "DCR", "IOC", "AST", "SOD", "RDS", "FET"
}
DM_PROMO_SETS = CORE_BOOSTERS | {
    "SDY", "SDK", "SDJ", "SDP", "SYE", "SKE", "SD1", "SD2",
    "DB1", "DB2", "DR1",
    "TP1", "TP2", "TP3", "TP4", "TP5", "TP6",
    "DDS", "EDS", "DOR", "FMR", "PCY", "PCK", "PCJ",
    "MOV", "BPT", "CT1", "MC1", "TFK", "WC4", "WC5", "TSC", "SDD",
    "EP1", "JMP", "HL1", "HL0", "ROD", "MP1", "DBT",
    "DL1", "DL2", "DL3", "DL4", "DL5", "DL6", "DL7", "DL8", "DL9"
}
# Iconic DM Battle City cards released around late April/June 2005 in GOAT.lflist.conf (explicitly non-GX)
EXPLICIT_DM_INCLUDES = {
    "Amazoness Chain Master",
    "Embodiment of Apophis",
    "Toon Masked Sorcerer",
    "Toon Goblin Attack Force",
    "Millennium Shield",
    "Sage's Stone",
    "Abyss Soldier",
}
GX_EXCLUSIONS = (
    "Elemental HERO", "Ancient Gear", "Winged Kuriboh", "Card of Sanctity",
    "E - Emergency", "Skyscraper", "Wroughtweiler", "Hero Signal",
    "King of the Swamp",  # keep if AST? Wait: King of the Swamp is AST (2004)! Don't exclude it.
)
GX_EXACT_EXCLUSIONS = {
    "Elemental HERO Avian", "Elemental HERO Burstinatrix", "Elemental HERO Clayman",
    "Elemental HERO Sparkman", "Elemental HERO Flame Wingman", "Elemental HERO Thunder Giant",
    "Ancient Gear Golem", "Ancient Gear Beast", "Ancient Gear Soldier",
    "Winged Kuriboh", "Card of Sanctity", "Hero Signal", "Skyscraper",
    "Wroughtweiler", "Feather Shot", "Hane-Kuriboh", "A Feather of the Phoenix",
    "Brain Control",  # TLM
    "Megamorph",      # MRL - keep!
}
# Actually let's simply reject any card whose ONLY sets are TLM or later, or whose name starts with Elemental HERO / Ancient Gear / Neo-Spacian / Cyber
BAD_NAME_PREFIXES = (
    "Elemental HERO", "Evil HERO", "Destiny HERO", "Ancient Gear",
    "Winged Kuriboh", "Neo-Spacian", "Ojama", "Vehicroid", "Cyber Dragon",
)

def main():
    with open(os.path.join(RAW, "ygoprodeck_misc.json"), "r", encoding="utf-8") as f:
        ygo_data = json.load(f)["data"]

    c_main = sqlite3.connect(os.path.join(RAW, "BabelCDB", "cards.cdb"))
    c_goat = sqlite3.connect(os.path.join(RAW, "BabelCDB", "goat-entries.cdb"))
    c_unoff = sqlite3.connect(os.path.join(RAW, "BabelCDB", "cards-unofficial.cdb"))

    main_datas = {r[0]: r for r in c_main.execute("SELECT * FROM datas")}
    main_texts = {r[0]: r for r in c_main.execute("SELECT * FROM texts")}

    # Map canonical ID -> goat/pre-errata override (datas, texts, source_id, folder)
    pre_overrides = {}
    for r in c_unoff.execute("SELECT d.*, t.* FROM datas d JOIN texts t ON d.id=t.id WHERE t.name LIKE '%(Pre-Errata)%'"):
        gid = r[0]
        alias = r[2]
        if alias and gid >= 500000000:
            script_path = os.path.join(RAW, "CardScripts", "pre-errata", f"c{gid}.lua")
            if os.path.exists(script_path):
                pre_overrides[alias] = (r[:11], r[11:], gid, script_path)

    for r in c_goat.execute("SELECT d.*, t.* FROM datas d JOIN texts t ON d.id=t.id"):
        gid = r[0]
        alias = r[2]
        if alias:
            script_path = os.path.join(RAW, "CardScripts", "goat", f"c{gid}.lua")
            if os.path.exists(script_path):
                # goat-entries takes highest priority over pre-errata
                pre_overrides[alias] = (r[:11], r[11:], gid, script_path)

    # Parse GOAT.lflist.conf using canonical IDs
    # Only collapse aliases for pre-errata/goat overrides or same-name alt-arts;
    # keep distinct-name rule-aliases (e.g. Cyber Harpie Lady, A Legendary Ocean, Harpie Lady 1/2/3).
    raw_lf = {}
    with open(os.path.join(RAW, "LFLists", "GOAT.lflist.conf"), "r", encoding="utf-8", errors="ignore") as f:
        for line in f:
            s = line.strip()
            if not s or s.startswith("#") or s.startswith("!") or s.startswith("$"):
                continue
            parts = s.split()
            if len(parts) >= 2 and parts[0].isdigit():
                cid = int(parts[0])
                lim = int(parts[1])
                canon = cid
                r_g = c_goat.execute("SELECT alias FROM datas WHERE id=?", (cid,)).fetchone()
                r_u = c_unoff.execute("SELECT alias FROM datas WHERE id=?", (cid,)).fetchone()
                if r_g and r_g[0] != 0:
                    canon = r_g[0]
                elif r_u and r_u[0] != 0:
                    canon = r_u[0]
                elif cid in main_datas and main_datas[cid][2] != 0:
                    al = main_datas[cid][2]
                    if al in main_texts and cid in main_texts and main_texts[al][1] == main_texts[cid][1]:
                        canon = al
                # Keep the most restrictive or first seen
                if canon not in raw_lf or lim < raw_lf[canon]:
                    raw_lf[canon] = lim

    # An older print counts only when the GOAT list names it. Toon World, Mind Crush and others stand there with their
    # official id, so they are the official cards (until v2.8.0 they came as the older print).
    listed = set()
    with open(os.path.join(RAW, "LFLists", "GOAT.lflist.conf"), "r", encoding="utf-8", errors="ignore") as f:
        for line in f:
            if line[:1].isdigit():
                listed.add(int(line.split()[0]))
    pre_overrides = {alias: ov for alias, ov in pre_overrides.items() if ov[2] in listed or alias not in listed}

    # Filter Standard Goat Format cards directly from GOAT.lflist.conf
    selected_cards = []
    seen_base_ids = set()

    for c in ygo_data:
        t = c.get("type", "")
        if any(x in t for x in ["Synchro", "XYZ", "Pendulum", "Link", "Skill", "Token"]):
            continue
        name = c["name"]

        # Find canonical base_id in BabelCDB (only collapse alias if it shares the SAME card name, i.e., true Alt-Art!)
        img_ids = [img["id"] for img in c.get("card_images", [])]
        base_id = None
        for iid in img_ids:
            if iid in main_datas:
                d_row = main_datas[iid]
                alias_id = d_row[2]
                if alias_id != 0 and alias_id in main_datas and main_texts[alias_id][1] == name:
                    cand = alias_id
                else:
                    cand = iid
                if cand in main_datas:
                    base_id = cand
                    break
        if base_id is None:
            # Fallback by name
            r = c_main.execute("SELECT id, alias FROM datas WHERE id IN (SELECT id FROM texts WHERE name=?)", (name,)).fetchone()
            if r:
                base_id = r[1] if r[1] != 0 else r[0]
        if base_id is None or base_id in seen_base_ids:
            continue
        if base_id not in raw_lf:
            continue
        seen_base_ids.add(base_id)

        # Collect all artwork IDs from YGOPRODeck card_images + BabelCDB alias rows
        alt_ids = []
        for iid in img_ids:
            if iid != base_id and iid in main_datas and iid not in alt_ids:
                alt_ids.append(iid)
        # Also include iconic BabelCDB alt-arts that exist in YGOPRODeck or main_datas
        # (Keep YGOPRODeck's card_images first as primary guaranteed downloadable arts)
        selected_cards.append({
            "base_id": base_id,
            "ygo": c,
            "alt_ids": alt_ids,
        })

    print(f"Selected {len(selected_cards)} unique Standard Goat cards.")

    # Build filtered cards_en.cdb
    out_cdb_en = os.path.join(ROOT, "data", "cards_en.cdb")
    if os.path.exists(out_cdb_en):
        os.remove(out_cdb_en)
    con_out = sqlite3.connect(out_cdb_en)
    con_out.execute("""
        CREATE TABLE datas(
            id integer primary key, ot integer, alias integer, setcode integer,
            type integer, atk integer, def integer, level integer,
            race integer, attribute integer, category integer
        )
    """)
    con_out.execute("""
        CREATE TABLE texts(
            id integer primary key, name text, desc text,
            str1 text, str2 text, str3 text, str4 text,
            str5 text, str6 text, str7 text, str8 text,
            str9 text, str10 text, str11 text, str12 text,
            str13 text, str14 text, str15 text, str16 text
        )
    """)

    # Prepare runtime script dir (patched at the end, see patch_scripts.py)
    script_dir = os.path.join(RUNTIME, "script")
    if os.path.exists(script_dir):
        shutil.rmtree(script_dir)
    os.makedirs(script_dir, exist_ok=True)

    # Copy core framework Lua files
    raw_scripts = os.path.join(RAW, "CardScripts")
    for fname in os.listdir(raw_scripts):
        if fname.endswith(".lua"):
            shutil.copy2(os.path.join(raw_scripts, fname), os.path.join(script_dir, fname))

    manifest = []
    missing_scripts = []

    for item in selected_cards:
        base_id = item["base_id"]
        c = item["ygo"]
        d_row = list(main_datas[base_id])
        t_row = list(main_texts[base_id])

        is_pre_errata = False
        script_src = os.path.join(raw_scripts, "official", f"c{base_id}.lua")

        if base_id in pre_overrides:
            ov_d, ov_t, gid, ov_script = pre_overrides[base_id]
            d_row = [base_id, ov_d[1], 0, ov_d[3], ov_d[4], ov_d[5], ov_d[6], ov_d[7], ov_d[8], ov_d[9], ov_d[10]]
            clean_name = ov_t[1].replace(" (GOAT)", "").replace(" (Pre-Errata)", "")
            t_row = [base_id, clean_name] + list(ov_t[2:])
            script_src = ov_script
            is_pre_errata = True
        else:
            # Preserve distinct-name rule alias (e.g., A Legendary Ocean -> Umi, Harpie Lady 1/2/3 -> Harpie Lady),
            # otherwise clear alias to 0 for true base cards.
            if d_row[2] != 0 and d_row[2] in main_texts and main_texts[d_row[2]][1] != t_row[1]:
                pass
            else:
                d_row[2] = 0

        # a note of the database, not a rule of the card
        t_row[2] = re.sub(r"\s*\*\s*The above text is unofficial[^\r\n]*", "", t_row[2]).rstrip()

        # Ensure ot includes TCG/OCG (3) so no OT restriction blocks Goat cards
        d_row[1] = 3

        con_out.execute("INSERT INTO datas VALUES (?,?,?,?,?,?,?,?,?,?,?)", tuple(d_row))
        con_out.execute("INSERT INTO texts VALUES (" + ",".join(["?"] * 19) + ")", tuple(t_row))

        # Copy script (Normal monsters without effects don't need scripts)
        is_normal_only = (d_row[4] & 0x10) != 0 and (d_row[4] & 0x20) == 0 and (d_row[4] & 0x40) == 0
        if os.path.exists(script_src):
            shutil.copy2(script_src, os.path.join(script_dir, f"c{base_id}.lua"))
        elif not is_normal_only:
            # Check goat or pre-errata by canonical ID directly
            alt_g = os.path.join(raw_scripts, "goat", f"c{base_id}.lua")
            alt_p = os.path.join(raw_scripts, "pre-errata", f"c{base_id}.lua")
            if os.path.exists(alt_g):
                shutil.copy2(alt_g, os.path.join(script_dir, f"c{base_id}.lua"))
            elif os.path.exists(alt_p):
                shutil.copy2(alt_p, os.path.join(script_dir, f"c{base_id}.lua"))
            else:
                missing_scripts.append((base_id, t_row[1]))

        # Insert Alternate Artworks with alias = base_id
        for aid in item["alt_ids"]:
            ad_row = list(d_row)
            ad_row[0] = aid
            ad_row[2] = base_id
            at_row = list(t_row)
            at_row[0] = aid
            con_out.execute("INSERT OR IGNORE INTO datas VALUES (?,?,?,?,?,?,?,?,?,?,?)", tuple(ad_row))
            con_out.execute("INSERT OR IGNORE INTO texts VALUES (" + ",".join(["?"] * 19) + ")", tuple(at_row))

        limit = raw_lf.get(base_id, 3)
        manifest.append({
            "id": base_id,
            "rule_alias": d_row[2] if d_row[2] != 0 else base_id,
            "alt_ids": item["alt_ids"],
            "name_en": t_row[1],
            "desc_en": t_row[2],
            "strs_en": t_row[3:],
            "type": d_row[4],
            "atk": d_row[5],
            "def": d_row[6],
            "level": d_row[7] & 0xFF,
            "race": d_row[8],
            "attribute": d_row[9],
            "setcode": d_row[3],
            "limit_strict": limit,
            "limit_traditional": 1 if limit == 0 else limit,
            "pre_errata": is_pre_errata,
            "card_sets": c.get("card_sets", []),
            "ygopro_type": c.get("type", ""),
            "human_readable_type": c.get("humanReadableCardType", c.get("type", "")),
        })

    con_out.commit()
    con_out.close()

    # Write strict and traditional lflist files
    lflist_dir = os.path.join(ROOT, "data", "lflists")
    os.makedirs(lflist_dir, exist_ok=True)
    rt_lf_dir = os.path.join(RUNTIME, "lflists")
    os.makedirs(rt_lf_dir, exist_ok=True)

    for mode, fname, header in [
        ("strict", "goat_strict_2005.lflist.conf", "#[2005.4 GOAT Strict]\n!2005.4 GOAT Strict\n$whitelist\n"),
        ("traditional", "goat_traditional_2005.lflist.conf", "#[2005.4 GOAT Traditional]\n!2005.4 GOAT Traditional\n$whitelist\n"),
    ]:
        lines = [header]
        for m in sorted(manifest, key=lambda x: x["id"]):
            lim = m["limit_strict"] if mode == "strict" else m["limit_traditional"]
            lines.append(f"{m['id']} {lim} --{m['name_en']}\n")
            for aid in m["alt_ids"]:
                lines.append(f"{aid} {lim} --{m['name_en']} (Alt Art)\n")
        out_p = os.path.join(lflist_dir, fname)
        with open(out_p, "w", encoding="utf-8") as f:
            f.writelines(lines)
        shutil.copy2(out_p, os.path.join(rt_lf_dir, fname))

    with open(os.path.join(RAW, "pool_manifest.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)

    shutil.copy2(out_cdb_en, os.path.join(RUNTIME, "cards_en.cdb"))

    print(f"Built cards_en.cdb with {len(manifest)} base cards + {sum(len(m['alt_ids']) for m in manifest)} alt arts.")
    patch_scripts.patch(script_dir)
    print(f"Missing non-vanilla scripts: {len(missing_scripts)} {missing_scripts[:10]}")

if __name__ == "__main__":
    main()
