#!/usr/bin/env python3
"""
Apply verified, PSCT-accurate Vietnamese card translations (descriptions + str1..str16)
from data/vi_translations_verified.json into:
  - data/cards_vi.cdb
  - engine/runtime/cards_vi.cdb
  - data/catalog.json
"""
import json
import os
import shutil
import sqlite3

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
RUNTIME = os.path.join(ROOT, "engine", "runtime")

EN_CDB = os.path.join(DATA, "cards_en.cdb")
VI_CDB = os.path.join(DATA, "cards_vi.cdb")
RT_VI_CDB = os.path.join(RUNTIME, "cards_vi.cdb")
CATALOG_PATH = os.path.join(DATA, "catalog.json")
VERIFIED_PATH = os.path.join(DATA, "vi_translations_verified.json")


def main():
    with open(VERIFIED_PATH, "r", encoding="utf-8") as f:
        verified = json.load(f)

    desc_by_id = verified["descriptions"]  # str(cid) -> desc_vi
    str_by_en = verified["prompt_strings"]  # en_str -> vi_str

    con_en = sqlite3.connect(EN_CDB)
    en_rows = con_en.execute(
        "SELECT d.id, d.alias, t.name, t.desc, "
        "t.str1, t.str2, t.str3, t.str4, t.str5, t.str6, t.str7, t.str8, "
        "t.str9, t.str10, t.str11, t.str12, t.str13, t.str14, t.str15, t.str16 "
        "FROM datas d JOIN texts t ON d.id=t.id ORDER BY d.id"
    ).fetchall()
    con_en.close()

    by_id = {r[0]: r for r in en_rows}

    con_vi = sqlite3.connect(VI_CDB)
    cur_vi = {
        r[0]: r[1:]
        for r in con_vi.execute(
            "SELECT id, name, desc, "
            "str1, str2, str3, str4, str5, str6, str7, str8, "
            "str9, str10, str11, str12, str13, str14, str15, str16 "
            "FROM texts"
        )
    }

    updated_desc = 0
    updated_strs = 0
    updated_rows = 0
    new_desc_map = {}

    for r in en_rows:
        cid, alias, name_en, desc_en = r[0], r[1], r[2], r[3]
        strs_en = list(r[4:])

        # Resolve verified desc: direct ID first, else base card for alt-arts
        if str(cid) in desc_by_id:
            desc_vi = desc_by_id[str(cid)]
        elif alias != 0 and str(alias) in desc_by_id and alias in by_id and by_id[alias][3] == desc_en:
            desc_vi = desc_by_id[str(alias)]
        else:
            raise KeyError(f"Missing verified Vietnamese translation for card {cid} ({name_en})")

        # Normalize curly quotes to ASCII straight quotes
        desc_vi = desc_vi.replace("“", '"').replace("”", '"').replace("«", '"').replace("»", '"').strip()
        new_desc_map[cid] = desc_vi

        strs_vi = []
        for s in strs_en:
            if s and s.strip():
                key = s.strip()
                vi_s = str_by_en.get(key, key)
                vi_s = vi_s.replace("“", '"').replace("”", '"').replace("«", '"').replace("»", '"').strip()
                strs_vi.append(vi_s)
            else:
                strs_vi.append(s)

        old = cur_vi.get(cid)
        if old is None or old[1] != desc_vi:
            updated_desc += 1
        if old is None or list(old[2:]) != strs_vi:
            updated_strs += 1

        if old is None or old[0] != name_en or old[1] != desc_vi or list(old[2:]) != strs_vi:
            con_vi.execute(
                "UPDATE texts SET name=?, desc=?, "
                "str1=?, str2=?, str3=?, str4=?, str5=?, str6=?, str7=?, str8=?, "
                "str9=?, str10=?, str11=?, str12=?, str13=?, str14=?, str15=?, str16=? "
                "WHERE id=?",
                tuple([name_en, desc_vi] + strs_vi + [cid]),
            )
            updated_rows += 1

    con_vi.commit()
    con_vi.close()

    # Sync engine/runtime/cards_vi.cdb
    shutil.copy2(VI_CDB, RT_VI_CDB)

    # Sync data/catalog.json
    cat_updated = 0
    if os.path.exists(CATALOG_PATH):
        with open(CATALOG_PATH, "r", encoding="utf-8") as f:
            cat = json.load(f)
        for card in cat.get("cards", []):
            cid = card.get("id")
            if cid in new_desc_map and card.get("desc_vi") != new_desc_map[cid]:
                card["desc_vi"] = new_desc_map[cid]
                cat_updated += 1
        with open(CATALOG_PATH, "w", encoding="utf-8") as f:
            json.dump(cat, f, ensure_ascii=False)

    print(
        f"Applied verified VI translations to {len(en_rows)} rows: "
        f"{updated_desc} descriptions updated, {updated_strs} prompt-string sets updated, "
        f"{updated_rows} total DB rows modified, {cat_updated} catalog.json entries synced."
    )


if __name__ == "__main__":
    main()
