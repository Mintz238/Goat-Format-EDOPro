import concurrent.futures
import io
import json
import os
import shutil
import sqlite3
import time
import urllib.request
from PIL import Image

ROOT = r"c:\Users\Mintz\Downloads\New folder (5)\goat-pro"
RAW = os.path.join(ROOT, "data", "raw")
DATA = os.path.join(ROOT, "data")
RUNTIME = os.path.join(ROOT, "engine", "runtime")
MANIFEST_PATH = os.path.join(RAW, "pool_manifest.json")
YGOPRO_PATH = os.path.join(RAW, "ygoprodeck_misc.json")
BABEL_CDB = os.path.join(RAW, "BabelCDB", "cards.cdb")
PICS_DIR = os.path.join(RUNTIME, "pics")
EN_CDB = os.path.join(DATA, "cards_en.cdb")
VI_CDB = os.path.join(DATA, "cards_vi.cdb")
RT_EN_CDB = os.path.join(RUNTIME, "cards_en.cdb")
RT_VI_CDB = os.path.join(RUNTIME, "cards_vi.cdb")
ALT_META_PATH = os.path.join(DATA, "alt_arts.json")

SSS_BASE = {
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
    5405694,   # Black Luster Soldier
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

UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) ClassicGoatProAltArt/2.0"


def fetch_live_ygopro_goat():
    """Fetch live YGOPRODeck Goat format cards to discover newer 2024-2026 alt arts."""
    url = "https://db.ygoprodeck.com/api/v7/cardinfo.php?format=goat"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=25) as r:
            data = json.loads(r.read().decode("utf-8")).get("data", [])
        print(f"Fetched {len(data)} live YGOPRODeck Goat records.")
        return data
    except Exception as exc:
        print(f"[WARN] Live YGOPRODeck fetch skipped ({exc}); using local sources.")
        return []


def verify_and_save_image(alt_id, img_urls):
    dst = os.path.join(PICS_DIR, f"{alt_id}.jpg")
    if os.path.exists(dst) and os.path.getsize(dst) > 1000:
        try:
            with Image.open(dst) as im:
                im.verify()
            return True
        except Exception:
            os.remove(dst)

    for url in img_urls:
        if not url:
            continue
        for attempt in range(2):
            try:
                req = urllib.request.Request(url, headers={"User-Agent": UA})
                with urllib.request.urlopen(req, timeout=20) as resp:
                    blob = resp.read()
                if len(blob) <= 1000:
                    continue
                with Image.open(io.BytesIO(blob)) as im:
                    rgb = im.convert("RGB")
                    rgb.save(dst, "JPEG", quality=88)
                with Image.open(dst) as chk:
                    chk.verify()
                return True
            except Exception:
                if os.path.exists(dst):
                    try:
                        os.remove(dst)
                    except OSError:
                        pass
                time.sleep(0.25 * (attempt + 1))
    return False


def main():
    os.makedirs(PICS_DIR, exist_ok=True)
    with open(MANIFEST_PATH, "r", encoding="utf-8") as f:
        manifest = json.load(f)

    by_id = {m["id"]: m for m in manifest}
    by_name = {m["name_en"]: m for m in manifest}
    base_ids_set = set(by_id.keys())

    # 1. Local BabelCDB same-name aliases
    con_babel = sqlite3.connect(BABEL_CDB)
    babel_names = {r[0]: r[1] for r in con_babel.execute("SELECT id, name FROM texts")}
    babel_alts = {}
    for cid, alias in con_babel.execute("SELECT id, alias FROM datas WHERE alias != 0"):
        if cid != alias and babel_names.get(alias) == babel_names.get(cid):
            babel_alts.setdefault(alias, []).append(cid)
    con_babel.close()

    # 2. Local ygoprodeck_misc.json card_images
    with open(YGOPRO_PATH, "r", encoding="utf-8") as f:
        local_ygo = json.load(f).get("data", [])
    ygo_local_by_name = {c["name"]: c for c in local_ygo}

    # 3. Live YGOPRODeck Goat endpoint
    live_ygo = fetch_live_ygopro_goat()
    ygo_live_by_name = {c["name"]: c for c in live_ygo}

    # Also query live YGOPRODeck explicitly for God Cards (not in format=goat)
    for god_id in (10000000, 10000010, 10000020):
        try:
            req = urllib.request.Request(
                f"https://db.ygoprodeck.com/api/v7/cardinfo.php?id={god_id}",
                headers={"User-Agent": UA},
            )
            with urllib.request.urlopen(req, timeout=15) as r:
                gdata = json.loads(r.read().decode("utf-8")).get("data", [])
            for gc in gdata:
                ygo_live_by_name[gc["name"]] = gc
        except Exception:
            pass

    # Collect candidate (base_id, alt_id, url_hints)
    candidates = []
    seen_candidates = set()

    for m in manifest:
        base_id = m["id"]
        name_en = m["name_en"]
        existing_alts = set(m.get("alt_ids", []))
        cand_urls = {}

        for src in (ygo_local_by_name.get(name_en), ygo_live_by_name.get(name_en)):
            if not src:
                continue
            for im in src.get("card_images", []):
                aid = int(im["id"])
                if aid != base_id and aid not in base_ids_set and aid not in existing_alts:
                    cand_urls.setdefault(aid, []).append(im.get("image_url"))

        for aid in babel_alts.get(base_id, []):
            if aid != base_id and aid not in base_ids_set and aid not in existing_alts:
                cand_urls.setdefault(aid, [])

        for aid, hints in sorted(cand_urls.items()):
            if aid in seen_candidates:
                continue
            seen_candidates.add(aid)
            urls = []
            for u in hints:
                if u and u not in urls:
                    urls.append(u)
            for u in (
                f"https://images.ygoprodeck.com/images/cards/{aid}.jpg",
                f"https://raw.githubusercontent.com/ProjectIgnis/edopro-assets/master/pics/{aid}.jpg",
                f"https://raw.githubusercontent.com/ProjectIgnis/DeltaUtopia/master/pics/{aid}.jpg",
            ):
                if u not in urls:
                    urls.append(u)
            candidates.append((base_id, aid, urls))

    print(f"Found {len(candidates)} candidate new alt-arts across {len(manifest)} Goat cards.")

    # Download & verify concurrently
    verified = []
    failed = []

    def worker(item):
        base_id, aid, urls = item
        ok = verify_and_save_image(aid, urls)
        return (base_id, aid, ok)

    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as ex:
        for base_id, aid, ok in ex.map(worker, candidates):
            if ok:
                verified.append((base_id, aid))
            else:
                failed.append((base_id, aid))

    print(f"Verified artworks: {len(verified)} OK, {len(failed)} unavailable/skipped.")
    if failed:
        print("  Skipped unavailable IDs:", [f"{b}->{a}" for b, a in failed[:15]])

    con_en = sqlite3.connect(EN_CDB)
    con_vi = sqlite3.connect(VI_CDB)
    en_ids = {r[0] for r in con_en.execute("SELECT id FROM datas")}
    vi_ids = {r[0] for r in con_vi.execute("SELECT id FROM datas")}

    alt_meta = {}
    if os.path.exists(ALT_META_PATH):
        with open(ALT_META_PATH, "r", encoding="utf-8") as f:
            alt_meta = json.load(f)

    added_count = 0
    for base_id, aid in verified:
        m = by_id[base_id]
        for con, existing_set in ((con_en, en_ids), (con_vi, vi_ids)):
            if aid not in existing_set:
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
                        (aid, drow[0], base_id, drow[2], drow[3], drow[4], drow[5], drow[6], drow[7], drow[8], drow[9]),
                    )
                    con.execute(
                        "INSERT OR REPLACE INTO texts (id, name, desc, str1, str2, str3, str4, str5, str6, str7, str8, str9, str10, str11, str12, str13, str14, str15, str16) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                        (aid, *trow),
                    )
                    existing_set.add(aid)
        if aid not in m.setdefault("alt_ids", []):
            m["alt_ids"].append(aid)
            added_count += 1
        tier = "SSS" if base_id in SSS_BASE else "SS"
        alt_meta[str(aid)] = {"base_id": base_id, "name": m["name_en"], "tier": tier}

    con_en.commit()
    con_vi.commit()
    con_en.close()
    con_vi.close()

    shutil.copy2(EN_CDB, RT_EN_CDB)
    shutil.copy2(VI_CDB, RT_VI_CDB)

    with open(MANIFEST_PATH, "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)

    with open(ALT_META_PATH, "w", encoding="utf-8") as f:
        json.dump(alt_meta, f, ensure_ascii=False, indent=2)

    # Sync all alt-arts into strict and traditional lflists
    for mode, fname in [("strict", "goat_strict_2005.lflist.conf"), ("traditional", "goat_traditional_2005.lflist.conf")]:
        lf_path = os.path.join(DATA, "lflists", fname)
        with open(lf_path, "r", encoding="utf-8") as f:
            lines = f.readlines()
        existing_lf_ids = set()
        for l in lines:
            s = l.strip()
            if s and not s.startswith(("#", "!", "$")):
                p = s.split()
                if p and p[0].isdigit():
                    existing_lf_ids.add(int(p[0]))
        appended = 0
        for m in manifest:
            lim = m["limit_strict"] if mode == "strict" else m["limit_traditional"]
            for aid in m.get("alt_ids", []):
                if aid not in existing_lf_ids:
                    lines.append(f"{aid} {lim} --{m['name_en']} (Alt Art)\n")
                    existing_lf_ids.add(aid)
                    appended += 1
        with open(lf_path, "w", encoding="utf-8") as f:
            f.writelines(lines)
        shutil.copy2(lf_path, os.path.join(RUNTIME, "lflists", fname))
        print(f"Synced {fname}: +{appended} alt-art entries.")

    total_alts = sum(len(m.get("alt_ids", [])) for m in manifest)
    total_cards_with_alt = sum(1 for m in manifest if m.get("alt_ids"))
    print(f"Added {added_count} new alt-arts! Total alt-arts now: {total_alts} across {total_cards_with_alt} cards.")


if __name__ == "__main__":
    main()
