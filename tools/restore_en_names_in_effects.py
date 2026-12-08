import re
import shutil
import sqlite3
import os

ROOT = r"c:\Users\Mintz\Downloads\New folder (5)\goat-pro"
EN_CDB = os.path.join(ROOT, "data", "cards_en.cdb")
VI_CDB = os.path.join(ROOT, "data", "cards_vi.cdb")
RT_VI_CDB = os.path.join(ROOT, "engine", "runtime", "cards_vi.cdb")

con_en = sqlite3.connect(EN_CDB)
con_vi = sqlite3.connect(VI_CDB)
en_rows = {r[0]: (r[1], r[2]) for r in con_en.execute("SELECT id, name, desc FROM texts")}
en_types = {r[0]: r[1] for r in con_en.execute("SELECT id, type FROM datas")}
vi_rows = {r[0]: (r[1], r[2]) for r in con_vi.execute("SELECT id, name, desc FROM texts")}

q_en_re = re.compile(r'"([^"]+)"')
q_vi_re = re.compile(r'["“«]([^"”»]+)["”»]')

same_len_fixed = 0
fusion_fixed = 0
remaining_mismatches = []
name_fixed = 0

# Common translated archetype / card / character names appearing WITHOUT quotes in Vietnamese text
UNQUOTED_REPLACEMENTS = [
    (r'\bPháp Sư Bóng Tối\b', 'Dark Magician'),
    (r'\bPháp Sư Áo Đen\b', 'Dark Magician'),
    (r'\bHắc Ma Đạo Sĩ\b', 'Dark Magician'),
    (r'\bNữ Pháp Sư Bóng Tối\b', 'Dark Magician Girl'),
    (r'\bRồng Trắng Mắt Xanh\b', 'Blue-Eyes White Dragon'),
    (r'\bBạch Long Mắt Xanh\b', 'Blue-Eyes White Dragon'),
    (r'\bRồng Đen Mắt Đỏ\b', 'Red-Eyes B. Dragon'),
    (r'\bHắc Long Mắt Đỏ\b', 'Red-Eyes B. Dragon'),
    (r'\bVị Thần Sức Mạnh\b', 'Exodia'),
    (r'\bThế Giới Hoạt Hình\b', 'Toon World'),
    (r'\bThế Giới Toon\b', 'Toon World'),
    (r'\bNữ Sư Tử\b', 'Harpie Lady'),
    (r'\bQuý Cô Harpie\b', 'Harpie Lady'),
    (r'\bNgười Bảo Vệ Mộ\b', "Gravekeeper's"),
    (r'\bThủ Mộ\b', "Gravekeeper's"),
    (r'\bNữ Chiến Binh Amazon\b', 'Amazoness'),
    (r'\bÁc Quỷ Bóng Tối\b', 'Archfiend'),
    (r'\bTriệu Hồi Sọ\b', 'Summoned Skull'),
    (r'\bMa Cà Rồng Chúa Tể\b', 'Vampire Lord'),
    (r'\bCận Vệ Xanh\b', 'Celtic Guardian'),
    (r'\bKỵ Sĩ Gaia\b', 'Gaia The Fierce Knight'),
    (r'\bDung Hợp\b(?=\s*-\s*Fusion|\s*Summon)', 'Fusion'),
]

for cid, (en_name, en_desc) in en_rows.items():
    vi_name, vi_desc = vi_rows.get(cid, (en_name, en_desc))
    new_desc = vi_desc or ""

    # 1. Always keep original English card name
    if vi_name != en_name:
        name_fixed += 1

    # 2. Normalize curly quotes in Vietnamese desc to straight ASCII quotes
    new_desc = new_desc.replace("“", '"').replace("”", '"').replace("«", '"').replace("»", '"')

    # 3. For Fusion monsters whose English first line is material formula ("Mat1" + "Mat2"),
    #    ensure the Vietnamese first line uses the exact English material names.
    is_fusion = bool(en_types.get(cid, 0) & 0x40)
    if is_fusion and "\n" in en_desc:
        en_first, _, _ = en_desc.partition("\n")
        if '"' in en_first and "+" in en_first:
            if "\n" in new_desc:
                vi_first, _, vi_rest = new_desc.partition("\n")
                if vi_first != en_first:
                    new_desc = en_first + "\n" + vi_rest
                    fusion_fixed += 1
            else:
                new_desc = en_first
                fusion_fixed += 1

    # 4. Replace quoted names inside effect text when quote count matches English
    eq = q_en_re.findall(en_desc)
    vq = q_vi_re.findall(new_desc)
    if eq and len(eq) == len(vq) and eq != vq:
        idx_holder = [0]
        def _rep(m):
            i = idx_holder[0]
            idx_holder[0] += 1
            return f'"{eq[i]}"' if i < len(eq) else m.group(0)
        new_desc = q_vi_re.sub(_rep, new_desc)
        same_len_fixed += 1

    # 5. Also restore unquoted translated iconic names if English desc contains them
    for pat, eng_tok in UNQUOTED_REPLACEMENTS:
        if eng_tok.lower() in en_desc.lower() and re.search(pat, new_desc, flags=re.IGNORECASE):
            new_desc = re.sub(pat, eng_tok, new_desc, flags=re.IGNORECASE)

    # 6. Re-verify quoted names match
    vq_after = q_en_re.findall(new_desc)
    if eq and eq != vq_after:
        remaining_mismatches.append((cid, en_name, eq, vq_after, en_desc, new_desc))

    if new_desc != vi_desc or vi_name != en_name:
        con_vi.execute("UPDATE texts SET name = ?, desc = ? WHERE id = ?", (en_name, new_desc, cid))

con_vi.commit()
con_en.close()
con_vi.close()
shutil.copy2(VI_CDB, RT_VI_CDB)

print(f"Name fixed: {name_fixed}, Fusion lines fixed: {fusion_fixed}, Quoted names restored: {same_len_fixed}, Remaining quote mismatches: {len(remaining_mismatches)}")
for cid, name, eq, vq, ed, vd in remaining_mismatches[:25]:
    print(f"--- [{cid}] {name}")
    print(f"  EN quotes: {eq}")
    print(f"  VI quotes: {vq}")
    print(f"  VI desc  : {vd[:240]}")
