import glob
import os
import sqlite3

ROOT = r"c:\Users\Mintz\Downloads\New folder (5)\goat-pro"
DATA = os.path.join(ROOT, "data")

def load_lflist(path):
    res = {}
    with open(path, "r", encoding="utf-8") as f:
        for line in f:
            s = line.strip()
            if not s or s.startswith(("#", "!", "$")):
                continue
            parts = s.split()
            if len(parts) >= 2 and parts[0].isdigit():
                res[int(parts[0])] = int(parts[1])
    return res

def load_ydk(path):
    section = "main"
    main, extra, side = [], [], []
    with open(path, "r", encoding="utf-8") as f:
        for line in f:
            s = line.strip()
            if not s:
                continue
            if s == "#main":
                section = "main"
            elif s == "#extra":
                section = "extra"
            elif s == "!side":
                section = "side"
            elif s.startswith("#"):
                continue
            elif s.isdigit():
                cid = int(s)
                if section == "main":
                    main.append(cid)
                elif section == "extra":
                    extra.append(cid)
                else:
                    side.append(cid)
    return main, extra, side

def main():
    con = sqlite3.connect(os.path.join(DATA, "cards_en.cdb"))
    cdb = {r[0]: (r[1], r[2], r[3]) for r in con.execute("SELECT d.id, d.alias, d.type, t.name FROM datas d JOIN texts t ON d.id=t.id")}
    con.close()

    lf_strict = load_lflist(os.path.join(DATA, "lflists", "goat_strict_2005.lflist.conf"))
    lf_trad = load_lflist(os.path.join(DATA, "lflists", "goat_traditional_2005.lflist.conf"))

    decks = glob.glob(os.path.join(DATA, "starters", "*.ydk")) + glob.glob(os.path.join(DATA, "bot_decks", "*.ydk"))
    errors = []
    for p in sorted(decks):
        fname = os.path.basename(p)
        lf = lf_trad if "_traditional.ydk" in fname else lf_strict
        main_ids, extra_ids, side_ids = load_ydk(p)
        if not (40 <= len(main_ids) <= 60):
            errors.append(f"{fname}: invalid main size {len(main_ids)}")
        if len(side_ids) > 15:
            errors.append(f"{fname}: side > 15 ({len(side_ids)})")

        counts = {}
        for cid in main_ids + extra_ids + side_ids:
            if cid not in cdb:
                errors.append(f"{fname}: card {cid} not in cards_en.cdb")
                continue
            alias, ctype, cname = cdb[cid]
            rule_id = alias if alias != 0 else cid
            counts[rule_id] = counts.get(rule_id, 0) + 1
            lim = lf.get(rule_id, lf.get(cid, -1))
            if lim < 0:
                errors.append(f"{fname}: card {cid} ({cname}) not in whitelist")
            elif counts[rule_id] > lim:
                errors.append(f"{fname}: card {cid} ({cname}) count {counts[rule_id]} > limit {lim}")

        for cid in main_ids:
            if cid in cdb and (cdb[cid][1] & 0x40):  # TYPE_FUSION
                errors.append(f"{fname}: fusion monster {cid} ({cdb[cid][2]}) in main deck")
        for cid in extra_ids:
            if cid in cdb and not (cdb[cid][1] & 0x40):
                errors.append(f"{fname}: non-fusion {cid} ({cdb[cid][2]}) in extra deck")

    if errors:
        print("DECK VALIDATION FAILED:")
        for e in errors:
            print("  ERROR:", e)
        raise SystemExit(1)
    print(f"All {len(decks)} starter & bot decks passed 100% Goat legality validation!")

if __name__ == "__main__":
    main()
