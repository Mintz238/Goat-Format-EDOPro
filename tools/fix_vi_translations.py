import concurrent.futures
import json
import os
import re
import shutil
import sqlite3
import urllib.parse
import urllib.request

ROOT = r"c:\Users\Mintz\Downloads\New folder (5)\goat-pro"
DATA = os.path.join(ROOT, "data")
RUNTIME = os.path.join(ROOT, "engine", "runtime")
CDB_EN = os.path.join(DATA, "cards_en.cdb")
CDB_VI = os.path.join(DATA, "cards_vi.cdb")

# Detect common English words OUTSIDE double-quoted card names
ENG_RE = re.compile(
    r'\b(the|your|this|that|card|cards|opponent|monster|monsters|destroy|battle|phase|'
    r'hand|field|deck|graveyard|points|increase|decrease|select|summon|special|normal|'
    r'attack|defense|turn|effect|cannot|must|when|during|once|inflict|damage|discard|'
    r'draw|pay|flip|tribute|equip|spell|trap|target|control|face-up|face-down|sent|'
    r'position|remove|play|life|by|from|with|only|until|end|each|all|one|two|half)\b',
    re.I,
)

def strip_quotes(text):
    return re.sub(r'"[^"]*"', ' ', text)

def needs_translation(desc_vi):
    cleaned = strip_quotes(desc_vi or "")
    hits = ENG_RE.findall(cleaned)
    return len(hits) >= 1

def translate_en_to_vi(text_en):
    # Protect quoted card names with placeholders so card names stay in original English
    quoted = []
    def repl(m):
        quoted.append(m.group(0))
        return f"[[Q{len(quoted) - 1}]]"
    masked = re.sub(r'"[^"]+"', repl, text_en)
    url = (
        "https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=vi&dt=t&q="
        + urllib.parse.quote(masked)
    )
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=15) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    out = "".join(seg[0] for seg in data[0] if seg and seg[0])
    for i, q in enumerate(quoted):
        out = out.replace(f"[[Q{i}]]", q).replace(f"[[ Q{i} ]]", q)
    # Clean Yu-Gi-Oh! Vietnamese terminology polish
    replacements = [
        ("Điểm Sinh Mệnh", "Điểm Gốc (LP)"),
        ("Điểm Đời", "Điểm Gốc (LP)"),
        ("Life Points", "Điểm Gốc (LP)"),
        ("Triệu hồi Đặc biệt", "Triệu Hồi Đặc Biệt"),
        ("Triệu hồi Thường", "Triệu Hồi Thường"),
        ("Nghĩa địa", "Mộ"),
        ("nghĩa địa", "Mộ"),
    ]
    for a, b in replacements:
        out = out.replace(a, b)
    return out.strip()

def main():
    con_en = sqlite3.connect(CDB_EN)
    en_map = {r[0]: (r[1], r[2]) for r in con_en.execute("SELECT id, name, desc FROM texts")}
    con_en.close()

    con_vi = sqlite3.connect(CDB_VI)
    rows = con_vi.execute("SELECT id, name, desc FROM texts").fetchall()

    to_fix = []
    for cid, _, desc_vi in rows:
        if cid in en_map and needs_translation(desc_vi):
            to_fix.append((cid, en_map[cid][0], en_map[cid][1]))

    print(f"Audited {len(rows)} cards in cards_vi.cdb: {len(to_fix)} cards have untranslated/mixed English text.")

    fixed = {}
    def worker(item):
        cid, name_en, desc_en = item
        try:
            vi = translate_en_to_vi(desc_en)
            if vi:
                return cid, vi
        except Exception as e:
            print(f"  [WARN] Translate failed for {cid} ({name_en}): {e}")
        return cid, None

    with concurrent.futures.ThreadPoolExecutor(max_workers=12) as ex:
        for cid, vi in ex.map(worker, to_fix):
            if vi:
                fixed[cid] = vi

    for cid, vi in fixed.items():
        con_vi.execute("UPDATE texts SET desc = ? WHERE id = ?", (vi, cid))
    # Also ensure every card name remains original English
    for cid, (name_en, _) in en_map.items():
        con_vi.execute("UPDATE texts SET name = ? WHERE id = ?", (name_en, cid))
    con_vi.commit()
    con_vi.close()

    shutil.copy2(CDB_VI, os.path.join(RUNTIME, "cards_vi.cdb"))
    print(f"Successfully re-translated {len(fixed)}/{len(to_fix)} cards and synced engine/runtime/cards_vi.cdb!")

if __name__ == "__main__":
    main()
