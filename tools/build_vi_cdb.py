import concurrent.futures
import json
import os
import re
import sqlite3
import threading
import time
import urllib.parse
import urllib.request

ROOT = r"c:\Users\Mintz\Downloads\New folder (5)\goat-pro"
RAW = os.path.join(ROOT, "data", "raw")
CDB_EN = os.path.join(ROOT, "data", "cards_en.cdb")
CDB_VI = os.path.join(ROOT, "data", "cards_vi.cdb")
CACHE_PATH = os.path.join(RAW, "vi_translation_cache.json")

# Iconic DM / Goat Format Vietnamese card names (authentic VN community/anime translations)
ICONIC_NAMES_VI = {
    "Dark Magician": "Phù Thủy Áo Đen",
    "Dark Magician Girl": "Nữ Phù Thủy Áo Đen",
    "Blue-Eyes White Dragon": "Rồng Trắng Mắt Xanh",
    "Blue-Eyes Ultimate Dragon": "Rồng Trắng Mắt Xanh Ba Đầu",
    "Red-Eyes Black Dragon": "Rồng Đen Mắt Đỏ",
    "Red-Eyes B. Dragon": "Rồng Đen Mắt Đỏ",
    "Red-Eyes Darkness Dragon": "Rồng Đen Mắt Đỏ Hắc Ám",
    "Summoned Skull": "Ác Quỷ Triệu Hồi",
    "Buster Blader": "Kỵ Sĩ Diệt Rồng",
    "Dark Paladin": "Hiệp Sĩ Phù Thủy Bóng Tối",
    "Celtic Guardian": "Kiếm Sĩ Rừng Xanh",
    "Kuriboh": "Kuriboh",
    "Winged Dragon, Guardian of the Fortress #1": "Rồng Có Cánh Hộ Vệ Pháo Đài #1",
    "Beaver Warrior": "Chiến Binh Hải Ly",
    "Feral Imp": "Tiểu Quỷ Hoang Dã",
    "Mystical Elf": "Tiên Rừng Thần Bí",
    "Giant Soldier of Stone": "Chiến Binh Đá Khổng Lồ",
    "Gaia The Fierce Knight": "Kỵ Sĩ Dũng Mãnh Gaia",
    "Curse of Dragon": "Lời Nguyền Của Rồng",
    "Gaia the Dragon Champion": "Kỵ Sĩ Rồng Gaia",
    "Exodia the Forbidden One": "Exodia - Vị Thần Bị Phong Ấn",
    "Left Arm of the Forbidden One": "Tay Trái Vị Thần Bị Phong Ấn",
    "Right Arm of the Forbidden One": "Tay Phải Vị Thần Bị Phong Ấn",
    "Left Leg of the Forbidden One": "Chân Trái Vị Thần Bị Phong Ấn",
    "Right Leg of the Forbidden One": "Chân Phải Vị Thần Bị Phong Ấn",
    "Black Luster Soldier": "Chiến Binh Ánh Sáng Đen",
    "Black Luster Soldier - Envoy of the Beginning": "Chiến Binh Ánh Sáng Đen - Sứ Giả Khởi Nguyên",
    "Chaos Emperor Dragon - Envoy of the End": "Hoàng Đế Rồng Hỗn Mang - Sứ Giả Diệt Vong",
    "Dark Magician of Chaos": "Phù Thủy Hỗn Mang",
    "Jinzo": "Jinzo - Người Máy Tâm Linh",
    "Relinquished": "Kẻ Thôn Tính",
    "Thousand-Eyes Restrict": "Mục Sư Ngàn Mắt",
    "Toon World": "Thế Giới Hoạt Hình",
    "Toon Summoned Skull": "Ác Quỷ Hoạt Hình",
    "Blue-Eyes Toon Dragon": "Rồng Trắng Hoạt Hình",
    "Harpie Lady": "Nữ Thần Chim Harpie",
    "Harpie Lady Sisters": "Ba Chị Em Harpie",
    "Harpie's Feather Duster": "Chổi Lông Vũ Harpie",
    "Flame Swordsman": "Kiếm Sĩ Lửa",
    "Time Wizard": "Phù Thủy Thời Gian",
    "Baby Dragon": "Rồng Con",
    "Thousand Dragon": "Rồng Ngàn Năm",
    "Scapegoat": "Bầy Cừu Thế Mạng",
    "Metamorphosis": "Biến Hình",
    "Monster Reborn": "Hồi Sinh Quái Vật",
    "Pot of Greed": "Chiếc Bình Tham Lam",
    "Graceful Charity": "Lòng Nhân Ái",
    "Delinquent Duo": "Cặp Đôi Bất Hảo",
    "Confiscation": "Tịch Thu",
    "The Forceful Sentry": "Lính Canh Cưỡng Chế",
    "Painful Choice": "Lựa Chọn Đau Đớn",
    "Raigeki": "Thiên Lôi",
    "Dark Hole": "Hố Đen",
    "Change of Heart": "Thay Đổi Trái Tim",
    "Snatch Steal": "Cướp Đoạt",
    "Premature Burial": "Chôn Cất Vội Vã",
    "Call of the Haunted": "Tiếng Gọi Từ Cõi Chết",
    "Mirror Force": "Áo Giáp Gương",
    "Ring of Destruction": "Vòng Tròn Hủy Diệt",
    "Torrential Tribute": "Lễ Vật Cuồng Phong",
    "Imperial Order": "Mệnh Lệnh Hoàng Gia",
    "Heavy Storm": "Bão Lớn",
    "Mystical Space Typhoon": "Cơn Bão Không Gian Thần Bí",
    "Dust Tornado": "Lốc Bụi",
    "Book of Moon": "Cuốn Sách Mặt Trăng",
    "Nobleman of Crossout": "Quý Tộc Trục Xuất",
    "Sakuretsu Armor": "Giáp Sakuretsu",
    "Bottomless Trap Hole": "Hố Bẫy Không Đáy",
    "Trap Hole": "Hố Bẫy",
    "Solemn Judgment": "Phán Quyết Tối Cao",
    "Magic Cylinder": "Ống Ma Thuật",
    "Polymerization": "Dung Hợp",
    "Sangan": "Sangan",
    "Witch of the Black Forest": "Phù Thủy Rừng Đen",
    "Magician of Faith": "Phù Thủy Đức Tin",
    "Sinister Serpent": "Rắn Độc Nham Hiểm",
    "Breaker the Magical Warrior": "Chiến Binh Ma Thuật Breaker",
    "Tribe-Infecting Virus": "Virus Lây Nhiễm Chủng Tộc",
    "D.D. Warrior Lady": "Nữ Chiến Binh D.D.",
    "Tsukuyomi": "Nguyệt Thần Tsukuyomi",
    "Cyber Jar": "Chiếc Bình Công Nghệ",
    "Morphing Jar": "Chiếc Bình Biến Hóa",
    "Fiber Jar": "Chiếc Bình Tơ Sợi",
    "Yata-Garasu": "Quạ Thần Yata-Garasu",
    "Airknight Parshath": "Kỵ Sĩ Trên Không Parshath",
    "Dark Necrofear": "Ác Linh Necrofear",
    "Lava Golem": "Người Đá Dung Nham",
    "Sacred Phoenix of Nephthys": "Phượng Hoàng Thần Thánh Nephthys",
    "Vampire Lord": "Chúa Tể Ma Cà Rồng",
    "Swords of Revealing Light": "Những Thanh Kiếm Ánh Sáng",
    "United We Stand": "Đoàn Kết Sức Mạnh",
    "Mage Power": "Sức Mạnh Pháp Sư",
    "Limiter Removal": "Gỡ Bỏ Giới Hạn",
    "Crushed Card Virus": "Virus Hủy Diệt",
    "Crush Card Virus": "Virus Hủy Diệt",
    "Brain Control": "Kiểm Soát Tâm Trí",
    "Enemy Controller": "Điều Khiển Kẻ Thù",
    "Reinforcement of the Army": "Viện Binh Quân Đội",
    "Graceful Dice": "Xúc Xắc May Mắn",
    "Skull Dice": "Xúc Xắc Đầu Lâu",
    "Polymerization": "Dung Hợp",
    "Lord of D.": "Chúa Tể Rồng",
    "The Flute of Summoning Dragon": "Sáo Triệu Hồi Rồng",
    "Kaiser Sea Horse": "Hải Mã Hoàng Đế",
    "Vorser Raider": "Kẻ Cướp Vorse",
    "Vorse Raider": "Kẻ Cướp Vorse",
    "La Jinn the Mystical Genie of the Lamp": "Thần Đèn La Jinn",
    "Mechanicalchaser": "Kẻ Săn Đuổi Cơ Khí",
    "Gemini Elf": "Cặp Tiên Song Sinh",
    "Luster Dragon": "Rồng Pha Lê",
    "Barrel Dragon": "Rồng Súng Lục",
    "Blowback Dragon": "Rồng Giật Lùi",
    "Injection Fairy Lily": "Nữ Y Tá Tiên Lily",
    "Spirit Reaper": "Thần Chết Linh Hồn",
    "Exiled Force": "Đội Quân Lưu Đày",
    "Creature Swap": "Hoán Đổi Sinh Vật",
    "Upstart Goblin": "Yêu Tinh Mới Nổi",
    "Reckless Greed": "Lòng Tham Liều Lĩnh",
    "Ceasefire": "Ngừng Bắn",
    "Waboku": "Waboku - Khiên Hòa Bình",
    "Threatening Roar": "Tiếng Gầm Đe Dọa",
    "Gravity Bind": "Trói Buộc Trọng Lực",
    "Level Limit - Area B": "Giới Hạn Cấp Độ - Khu B",
    "Messenger of Peace": "Sứ Giả Hòa Bình",
    "Magic Jammer": "Nhiễu Phép Thuật",
    "Seven Tools of the Bandit": "Bảy Công Cụ Của Tên Trộm",
    "Trap Jammer": "Nhiễu Bẫy",
    "Royal Decree": "Sắc Lệnh Hoàng Gia",
    "Jinzo": "Jinzo - Người Máy Tâm Linh",
}

# Pre-replacement tokens to keep Yu-Gi-Oh! terms crystal-clear before & after translation
TERM_GLOSSARY = [
    (r"\bNormal Summon(ed|ing|s)?\b", "Triệu Hồi Thường"),
    (r"\bSpecial Summon(ed|ing|s)?\b", "Triệu Hồi Đặc Biệt"),
    (r"\bTribute Summon(ed|ing|s)?\b", "Triệu Hồi Hiến Tế"),
    (r"\bFlip Summon(ed|ing|s)?\b", "Triệu Hồi Lật"),
    (r"\bFusion Summon(ed|ing|s)?\b", "Triệu Hồi Dung Hợp"),
    (r"\bRitual Summon(ed|ing|s)?\b", "Triệu Hồi Nghi Lễ"),
    (r"\bFusion Monster(s)?\b", "Quái Thú Dung Hợp"),
    (r"\bRitual Monster(s)?\b", "Quái Thú Nghi Lễ"),
    (r"\bEffect Monster(s)?\b", "Quái Thú Hiệu Ứng"),
    (r"\bNormal Monster(s)?\b", "Quái Thú Thường"),
    (r"\bFusion Material(s)?\b", "Nguyên Liệu Dung Hợp"),
    (r"\bSpell Card(s)?\b", "Bài Phép"),
    (r"\bTrap Card(s)?\b", "Bài Bẫy"),
    (r"\bEquip Spell(s)?\b", "Phép Trang Bị"),
    (r"\bField Spell(s)?\b", "Phép Môi Trường"),
    (r"\bQuick-Play Spell(s)?\b", "Phép Nhanh"),
    (r"\bContinuous Spell(s)?\b", "Phép Liên Tục"),
    (r"\bRitual Spell(s)?\b", "Phép Nghi Lễ"),
    (r"\bContinuous Trap(s)?\b", "Bẫy Liên Tục"),
    (r"\bCounter Trap(s)?\b", "Bẫy Phản Công"),
    (r"\bSpell & Trap Zone\b", "Ô Phép & Bẫy"),
    (r"\bSpell/Trap Card(s)?\b", "Bài Phép/Bẫy"),
    (r"\bMonster Zone\b", "Ô Quái Thú"),
    (r"\bGraveyard\b", "Mộ"),
    (r"\bremove(d|s)? from play\b", "loại bỏ khỏi trận đấu"),
    (r"\bbanish(ed|es|ing)?\b", "loại bỏ"),
    (r"\bface-up Attack Position\b", "thế Tấn Công ngửa"),
    (r"\bface-up Defense Position\b", "thế Phòng Thủ ngửa"),
    (r"\bface-down Defense Position\b", "thế Phòng Thủ úp"),
    (r"\bAttack Position\b", "thế Tấn Công"),
    (r"\bDefense Position\b", "thế Phòng Thủ"),
    (r"\bface-up\b", "ngửa"),
    (r"\bface-down\b", "úp"),
    (r"\bLife Points\b", "Điểm Gốc (LP)"),
    (r"\bBattle Phase\b", "Pha Chiến Đấu"),
    (r"\bMain Phase 1\b", "Pha Chính 1"),
    (r"\bMain Phase 2\b", "Pha Chính 2"),
    (r"\bMain Phase\b", "Pha Chính"),
    (r"\bStandby Phase\b", "Pha Chuẩn Bị"),
    (r"\bDraw Phase\b", "Pha Rút Bài"),
    (r"\bEnd Phase\b", "Pha Kết Thúc"),
    (r"\bDamage Step\b", "Bước Tính Sát Thương"),
    (r"\bDamage Calculation\b", "Tính Toán Sát Thương"),
    (r"\bBattle Damage\b", "Sát Thương Chiến Đấu"),
    (r"\bFLIP:\b", "LẬT:"),
    (r"\bPiercing\b", "Xuyên Thủ"),
]

# Post-cleanup for awkward machine-translated YGO terms
POST_FIXES = [
    ("Nghĩa trang", "Mộ"),
    ("nghĩa trang", "Mộ"),
    ("Điểm Sinh Mệnh", "Điểm Gốc (LP)"),
    ("điểm sinh mệnh", "Điểm Gốc (LP)"),
    ("Điểm sống", "Điểm Gốc (LP)"),
    ("điểm sống", "Điểm Gốc (LP)"),
    ("Triệu hồi đặc biệt", "Triệu Hồi Đặc Biệt"),
    ("triệu hồi đặc biệt", "Triệu Hồi Đặc Biệt"),
    ("Triệu hồi bình thường", "Triệu Hồi Thường"),
    ("triệu hồi bình thường", "Triệu Hồi Thường"),
    ("Triệu hồi thông thường", "Triệu Hồi Thường"),
    ("Triệu hồi cống nạp", "Triệu Hồi Hiến Tế"),
    ("triệu hồi cống nạp", "Triệu Hồi Hiến Tế"),
    ("cống nạp", "Hiến Tế"),
    ("Cống nạp", "Hiến Tế"),
    ("Vị trí tấn công", "thế Tấn Công"),
    ("vị trí tấn công", "thế Tấn Công"),
    ("Vị trí phòng thủ", "thế Phòng Thủ"),
    ("vị trí phòng thủ", "thế Phòng Thủ"),
    ("tư thế tấn công", "thế Tấn Công"),
    ("tư thế phòng thủ", "thế Phòng Thủ"),
    ("Thẻ Phép", "Bài Phép"),
    ("thẻ Phép", "Bài Phép"),
    ("Thẻ Bẫy", "Bài Bẫy"),
    ("thẻ Bẫy", "Bài Bẫy"),
    ("Thẻ Quái vật", "Quái Thú"),
    ("thẻ Quái vật", "Quái Thú"),
    ("Quái vật", "Quái Thú"),
    ("quái vật", "quái thú"),
    ("Giai đoạn Rút bài", "Pha Rút Bài"),
    ("Giai đoạn Chờ", "Pha Chuẩn Bị"),
    ("Giai đoạn Chính", "Pha Chính"),
    ("Giai đoạn Chiến đấu", "Pha Chiến Đấu"),
    ("Giai đoạn Kết thúc", "Pha Kết Thúc"),
    ("Bước Sát thương", "Bước Tính Sát Thương"),
    ("Bộ bài phụ", "Bộ Bài Phụ (Extra Deck)"),
    ("úp mặt", "úp"),
    ("ngửa mặt", "ngửa"),
    ("Bị trục xuất", "Bị loại bỏ"),
    ("trục xuất", "loại bỏ"),
    ("Cài đặt", "Úp"),
]

def apply_glossary_pre(text):
    out = text
    for pat, rep in TERM_GLOSSARY:
        out = re.sub(pat, rep, out)
    return out

def apply_post_fixes(text):
    out = text
    for src, dst in POST_FIXES:
        out = out.replace(src, dst)
    return out

def gtx_translate_batch(texts, retries=2):
    """Translate a list of short strings EN -> VI using delimited batching."""
    if not texts:
        return []
    sep = "\n|||SEP|||\n"
    joined = sep.join(t.replace("\r\n", "\n") for t in texts)
    params = urllib.parse.urlencode({
        "client": "gtx",
        "sl": "en",
        "tl": "vi",
        "dt": "t",
        "q": joined,
    })
    url = f"https://translate.googleapis.com/translate_a/single?{params}"
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=8) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            translated = "".join(part[0] for part in data[0] if part[0])
            parts = [p.strip() for p in re.split(r"\|\|\|\s*SEP\s*\|\|\|", translated)]
            if len(parts) == len(texts):
                return parts
            break
        except Exception:
            time.sleep(0.4 * (attempt + 1))
    # Individual fallback (fast)
    out = []
    for t in texts:
        p2 = urllib.parse.urlencode({"client": "gtx", "sl": "en", "tl": "vi", "dt": "t", "q": t})
        u2 = f"https://translate.googleapis.com/translate_a/single?{p2}"
        done = False
        for attempt in range(2):
            try:
                req = urllib.request.Request(u2, headers={"User-Agent": "Mozilla/5.0"})
                with urllib.request.urlopen(req, timeout=6) as resp:
                    data = json.loads(resp.read().decode("utf-8"))
                out.append("".join(part[0] for part in data[0] if part[0]).strip())
                done = True
                break
            except Exception:
                time.sleep(0.25)
        if not done:
            out.append(t)
    return out

def main():
    cache = {}
    if os.path.exists(CACHE_PATH):
        with open(CACHE_PATH, "r", encoding="utf-8") as f:
            cache = json.load(f)

    con_en = sqlite3.connect(CDB_EN)
    rows = con_en.execute("SELECT d.id, d.alias, t.* FROM datas d JOIN texts t ON d.id=t.id ORDER BY d.id").fetchall()

    # Collect unique strings to translate (only base cards; alt-arts share base text)
    to_translate = []
    seen_strings = set()
    for r in rows:
        cid, alias = r[0], r[1]
        if alias != 0:
            continue
        name = r[3]
        desc = r[4]
        strs = r[5:21]
        if name not in ICONIC_NAMES_VI and name not in cache and name not in seen_strings:
            seen_strings.add(name)
            to_translate.append(("name", name))
        pre_desc = apply_glossary_pre(desc)
        if pre_desc and desc not in cache and pre_desc not in seen_strings:
            seen_strings.add(pre_desc)
            to_translate.append(("desc", desc))
        for s in strs:
            if s and s.strip() and s not in cache and s not in seen_strings:
                seen_strings.add(s)
                to_translate.append(("str", s))

    print(f"Unique strings needing VI translation: {len(to_translate)} (cached: {len(cache)})")

    batches = []
    cur_batch = []
    cur_keys = []
    cur_chars = 0
    for kind, orig in to_translate:
        src = orig if kind != "desc" else apply_glossary_pre(orig)
        if cur_batch and (len(cur_batch) >= 12 or cur_chars + len(src) > 2000):
            batches.append((cur_batch, cur_keys))
            cur_batch = []
            cur_keys = []
            cur_chars = 0
        cur_batch.append(src)
        cur_keys.append((kind, orig))
        cur_chars += len(src)
    if cur_batch:
        batches.append((cur_batch, cur_keys))

    lock = threading.Lock()
    done_count = 0

    def process_batch(item):
        nonlocal done_count
        b_texts, b_keys = item
        res = gtx_translate_batch(b_texts)
        with lock:
            for (kind, orig), vi in zip(b_keys, res):
                cache[orig] = apply_post_fixes(vi)
            done_count += len(b_texts)
            if done_count % 240 < len(b_texts) or done_count >= len(to_translate):
                with open(CACHE_PATH, "w", encoding="utf-8") as f:
                    json.dump(cache, f, ensure_ascii=False, indent=1)
                print(f"  Translated {done_count}/{len(to_translate)}...", flush=True)

    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as ex:
        list(ex.map(process_batch, batches))

    with open(CACHE_PATH, "w", encoding="utf-8") as f:
        json.dump(cache, f, ensure_ascii=False, indent=1)

    # Write cards_vi.cdb
    if os.path.exists(CDB_VI):
        os.remove(CDB_VI)
    con_vi = sqlite3.connect(CDB_VI)
    con_vi.execute("""
        CREATE TABLE datas(
            id integer primary key, ot integer, alias integer, setcode integer,
            type integer, atk integer, def integer, level integer,
            race integer, attribute integer, category integer
        )
    """)
    con_vi.execute("""
        CREATE TABLE texts(
            id integer primary key, name text, desc text,
            str1 text, str2 text, str3 text, str4 text,
            str5 text, str6 text, str7 text, str8 text,
            str9 text, str10 text, str11 text, str12 text,
            str13 text, str14 text, str15 text, str16 text
        )
    """)

    for d_row in con_en.execute("SELECT * FROM datas"):
        con_vi.execute("INSERT INTO datas VALUES (?,?,?,?,?,?,?,?,?,?,?)", d_row)

    for t_row in con_en.execute("SELECT * FROM texts"):
        cid = t_row[0]
        name_en = t_row[1]
        desc_en = t_row[2]
        strs_en = list(t_row[3:])
        name_vi = ICONIC_NAMES_VI.get(name_en) or apply_post_fixes(cache.get(name_en, name_en))
        desc_vi = apply_post_fixes(cache.get(desc_en, desc_en))
        strs_vi = [apply_post_fixes(cache.get(s, s)) if s and s.strip() else s for s in strs_en]
        con_vi.execute("INSERT INTO texts VALUES (" + ",".join(["?"] * 19) + ")", tuple([cid, name_vi, desc_vi] + strs_vi))

    con_vi.commit()
    con_vi.close()
    con_en.close()
    print(f"Built {CDB_VI} successfully!")

if __name__ == "__main__":
    main()
