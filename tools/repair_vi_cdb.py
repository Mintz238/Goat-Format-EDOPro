import concurrent.futures
import json
import os
import re
import sqlite3
import time
import urllib.parse
import urllib.request

ROOT = r"c:\Users\Mintz\Downloads\New folder (5)\goat-pro"
DATA = os.path.join(ROOT, "data")
RUNTIME = os.path.join(ROOT, "engine", "runtime")

POST_FIXES = [
    ("Nghĩa trang", "Mộ"), ("nghĩa trang", "Mộ"), ("GY", "Mộ"),
    ("Điểm Sinh Mệnh", "Điểm Gốc (LP)"), ("điểm sinh mệnh", "Điểm Gốc (LP)"),
    ("Điểm sống", "Điểm Gốc (LP)"), ("điểm sống", "Điểm Gốc (LP)"),
    ("Life Points", "Điểm Gốc (LP)"), ("LP", "LP"),
    ("Triệu hồi đặc biệt", "Triệu Hồi Đặc Biệt"), ("triệu hồi đặc biệt", "Triệu Hồi Đặc Biệt"),
    ("Triệu hồi bình thường", "Triệu Hồi Thường"), ("triệu hồi bình thường", "Triệu Hồi Thường"),
    ("Triệu hồi thông thường", "Triệu Hồi Thường"),
    ("Triệu hồi cống nạp", "Triệu Hồi Hiến Tế"), ("triệu hồi cống nạp", "Triệu Hồi Hiến Tế"),
    ("cống nạp", "Hiến Tế"), ("Cống nạp", "Hiến Tế"),
    ("Vị trí tấn công", "thế Tấn Công"), ("vị trí tấn công", "thế Tấn Công"),
    ("Vị trí phòng thủ", "thế Phòng Thủ"), ("vị trí phòng thủ", "thế Phòng Thủ"),
    ("tư thế tấn công", "thế Tấn Công"), ("tư thế phòng thủ", "thế Phòng Thủ"),
    ("Thẻ Phép", "Bài Phép"), ("thẻ Phép", "Bài Phép"), ("Thẻ phép", "Bài Phép"),
    ("Thẻ Bẫy", "Bài Bẫy"), ("thẻ Bẫy", "Bài Bẫy"), ("Thẻ bẫy", "Bài Bẫy"),
    ("Thẻ Quái vật", "Quái Thú"), ("thẻ Quái vật", "Quái Thú"),
    ("Quái vật", "Quái Thú"), ("quái vật", "quái thú"),
    ("Giai đoạn Rút bài", "Pha Rút Bài"), ("Giai đoạn Chờ", "Pha Chuẩn Bị"),
    ("Giai đoạn Chính", "Pha Chính"), ("Giai đoạn Chiến đấu", "Pha Chiến Đấu"),
    ("Giai đoạn Kết thúc", "Pha Kết Thúc"), ("Bước Sát thương", "Bước Tính Sát Thương"),
    ("úp mặt", "úp"), ("ngửa mặt", "ngửa"),
    ("Bị trục xuất", "Bị loại bỏ"), ("trục xuất", "loại bỏ"),
    ("Mộ (GY)", "Mộ"),
    ("trong GY", "trong Mộ"), ("vào GY", "vào Mộ"), ("từ GY", "từ Mộ"),
    ("Bài Bẫy", "Bài Bẫy"), ("Bài Phép", "Bài Phép"),
]

EN_STOPWORDS_RE = re.compile(
    r'\b(the|your|this|opponent|monster|monsters|cards|field|draw|tribute|hand|battle|destroy|destroyed|when|while|during|cannot|from|with|into|that|have|has|side|effect|gains|inflict|damage|attack|defense|summon|control|controls|activate|activated|turn|phase)\b',
    re.I
)
FUSION_MAT_RE = re.compile(r'^("[^"]+"\s*\+\s*)+"[^"]+"$')

def needs_repair(en_txt, vi_txt):
    if not vi_txt or not en_txt:
        return False
    if FUSION_MAT_RE.match(vi_txt.strip()):
        return False
    if en_txt.strip() == vi_txt.strip():
        return True
    stripped = re.sub(r'"[^"]+"', '', vi_txt)
    return len(EN_STOPWORDS_RE.findall(stripped)) >= 2

def apply_fixes(p):
    for s, d in POST_FIXES:
        p = p.replace(s, d)
    return p.strip()

def _translate_single_clients5(t):
    params = urllib.parse.urlencode({"client": "dict-chrome-ex", "sl": "en", "tl": "vi", "q": t})
    url = f"https://clients5.google.com/translate_a/t?{params}"
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=8) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    if isinstance(data, list) and data:
        if isinstance(data[0], str):
            return apply_fixes(data[0])
        if isinstance(data[0], list):
            return apply_fixes("".join(x for x in data[0] if isinstance(x, str)))
    return None

def _translate_single_mymemory(t):
    params = urllib.parse.urlencode({"q": t[:490], "langpair": "en|vi"})
    url = f"https://api.mymemory.translated.net/get?{params}"
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=8) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    txt = data.get("responseData", {}).get("translatedText")
    return apply_fixes(txt) if txt else None

def translate_batch(texts):
    sep = "\n<<<SEP>>>\n"
    joined = sep.join(t.replace("\r\n", "\n") for t in texts)
    try:
        out = _translate_single_clients5(joined)
        if out:
            parts = [p.strip() for p in re.split(r"<<<\s*SEP\s*>>>", out)]
            if len(parts) == len(texts):
                return [apply_fixes(p) for p in parts]
    except Exception:
        pass

    res = []
    for t in texts:
        got = None
        for fn in (_translate_single_clients5, _translate_single_mymemory):
            try:
                got = fn(t.replace("\r\n", "\n"))
                if got:
                    break
            except Exception:
                time.sleep(0.25)
        res.append(got)
        time.sleep(0.08)
    return res

def main():
    con_en = sqlite3.connect(os.path.join(DATA, "cards_en.cdb"))
    con_vi = sqlite3.connect(os.path.join(DATA, "cards_vi.cdb"))
    en_map = {r[0]: r for r in con_en.execute("SELECT id, name, desc FROM texts")}
    vi_map = {r[0]: r for r in con_vi.execute("SELECT id, name, desc FROM texts")}

    to_fix = {}
    for cid, (eid, ename, edesc) in en_map.items():
        vid, vname, vdesc = vi_map[cid]
        if needs_repair(edesc, vdesc):
            to_fix.setdefault(edesc, []).append(cid)

    print(f"Repairing {len(to_fix)} unique descriptions...", flush=True)
    fixed = {}
    keys = list(to_fix.keys())
    for i in range(0, len(keys), 10):
        chunk = keys[i:i+10]
        res = translate_batch(chunk)
        for k, v in zip(chunk, res):
            if v:
                fixed[k] = v
        print(f"  Repaired {min(i+10, len(keys))}/{len(keys)}", flush=True)
        time.sleep(0.2)

    updated = 0
    for edesc, cids in to_fix.items():
        if edesc in fixed:
            for cid in cids:
                con_vi.execute("UPDATE texts SET desc=? WHERE id=?", (fixed[edesc], cid))
                updated += 1
    con_vi.commit()

    # Also update catalog.json desc_vi and copy cards_vi.cdb to runtime
    vi_desc_by_id = {r[0]: r[1] for r in con_vi.execute("SELECT id, desc FROM texts")}
    con_vi.close()
    con_en.close()

    cat_path = os.path.join(DATA, "catalog.json")
    with open(cat_path, "r", encoding="utf-8") as f:
        cat = json.load(f)
    for c in cat["cards"]:
        if c["id"] in vi_desc_by_id:
            c["desc_vi"] = vi_desc_by_id[c["id"]]
    with open(cat_path, "w", encoding="utf-8") as f:
        json.dump(cat, f, ensure_ascii=False)

    import shutil
    shutil.copy2(os.path.join(DATA, "cards_vi.cdb"), os.path.join(RUNTIME, "cards_vi.cdb"))
    print(f"Repaired {updated} card rows and updated runtime cards_vi.cdb + catalog.json!")

if __name__ == "__main__":
    main()
