import json
import os
import re
import sqlite3
import sys

ROOT = r"c:\Users\Mintz\Downloads\New folder (5)\goat-pro"
DATA = os.path.join(ROOT, "data")
RUNTIME = os.path.join(ROOT, "engine", "runtime")
ASSETS = os.path.join(ROOT, "assets")

# Extra modern type bits: Synchro(0x2000), Token/unused OK except Xyz(0x800000), Pendulum(0x1000000), Link(0x4000000), Skill(0x8000000)
FORBIDDEN_TYPE_MASK = 0x2000 | 0x800000 | 0x1000000 | 0x4000000

EN_STOPWORDS_RE = re.compile(
    r'\b(the|your|this|opponent|monster|monsters|cards|field|draw|tribute|hand|battle|destroy|destroyed|when|while|during|cannot|from|with|into|that|have|has|side|effect|gains|inflict|damage|attack|defense|summon|control|controls|activate|activated|turn|phase)\b',
    re.I
)
FUSION_MAT_RE = re.compile(r'^("[^"]+"\s*\+\s*)+"[^"]+"$')

def main():
    failures = []

    for sub, db_rel in [("data", "cards_en.cdb"), ("data", "cards_vi.cdb"), ("runtime", "cards_en.cdb"), ("runtime", "cards_vi.cdb")]:
        p = os.path.join(DATA if sub == "data" else RUNTIME, db_rel)
        if not os.path.exists(p):
            failures.append(f"Missing DB: {p}")

    if failures:
        print("FAIL:", failures)
        sys.exit(1)

    en_data = dict(sqlite3.connect(os.path.join(DATA, "cards_en.cdb")).execute("SELECT id, type FROM datas").fetchall())
    vi_data = dict(sqlite3.connect(os.path.join(DATA, "cards_vi.cdb")).execute("SELECT id, type FROM datas").fetchall())
    en_rt = dict(sqlite3.connect(os.path.join(RUNTIME, "cards_en.cdb")).execute("SELECT id, type FROM datas").fetchall())
    vi_rt = dict(sqlite3.connect(os.path.join(RUNTIME, "cards_vi.cdb")).execute("SELECT id, type FROM datas").fetchall())

    if not (set(en_data.keys()) == set(vi_data.keys()) == set(en_rt.keys()) == set(vi_rt.keys())):
        failures.append("DB key parity mismatch between EN/VI and data/runtime")

    modern = [cid for cid, tp in en_data.items() if tp & FORBIDDEN_TYPE_MASK]
    if modern:
        failures.append(f"Modern non-Goat types found in DB: {modern[:10]}")

    en_txt = dict(sqlite3.connect(os.path.join(DATA, "cards_en.cdb")).execute("SELECT id, desc FROM texts").fetchall())
    vi_txt = dict(sqlite3.connect(os.path.join(RUNTIME, "cards_vi.cdb")).execute("SELECT id, desc FROM texts").fetchall())
    untranslated = []
    for cid, d in vi_txt.items():
        if FUSION_MAT_RE.match((d or "").strip()):
            continue
        if (d or "").strip() == (en_txt.get(cid, "") or "").strip():
            untranslated.append(cid)
        elif len(EN_STOPWORDS_RE.findall(re.sub(r'"[^"]+"', '', d or ""))) >= 2:
            untranslated.append(cid)
    if untranslated:
        failures.append(f"Untranslated runtime cards_vi.cdb rows: {len(untranslated)} ({untranslated[:5]})")

    pics_dir = os.path.join(RUNTIME, "pics")
    missing_pics = [cid for cid in en_data.keys() if not os.path.exists(os.path.join(pics_dir, f"{cid}.jpg"))]
    if missing_pics:
        failures.append(f"Missing card artworks: {len(missing_pics)} ({missing_pics[:5]})")

    with open(os.path.join(DATA, "campaign.json"), "r", encoding="utf-8") as f:
        camp = json.load(f)
    for ch in camp["characters"]:
        p = os.path.join(ROOT, ch["portrait"].replace("/", os.sep))
        if not os.path.exists(p) or os.path.getsize(p) < 5000:
            failures.append(f"Invalid/missing character portrait: {p}")

    for mat in ["classic_stone", "duelist_kingdom", "battle_city", "pharaoh_temple"]:
        p = os.path.join(ASSETS, "mats", f"{mat}.png")
        if not os.path.exists(p) or os.path.getsize(p) < 5000:
            failures.append(f"Invalid/missing duel mat: {p}")

    with open(os.path.join(DATA, "packs.json"), "r", encoding="utf-8") as f:
        packs = json.load(f)
    for pk in packs:
        p = os.path.join(ASSETS, "packs", f"{pk['code']}.webp")
        if not os.path.exists(p) or os.path.getsize(p) < 5000:
            failures.append(f"Invalid/missing pack cover: {p}")

    for sfx in ["click", "hover", "duel_start", "pack_rip", "card_flip", "rare_chime", "chase_fanfare", "victory", "defeat", "rank_up"]:
        p = os.path.join(ASSETS, "audio", f"{sfx}.wav")
        if not os.path.exists(p) or os.path.getsize(p) < 100:
            failures.append(f"Missing SFX: {p}")

    if failures:
        print("VERIFICATION FAILED:")
        for err in failures:
            print(" -", err)
        sys.exit(1)

    print(
        f"ALL VERIFIED OK: {len(en_data)} artworks in EN/VI DBs (0 modern types, 0 untranslated), "
        f"{len(camp['characters'])} portraits, 4 duel mats, {len(packs)} pack covers, 10 WAV SFX!"
    )

if __name__ == "__main__":
    main()
