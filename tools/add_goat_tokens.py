#!/usr/bin/env python3
"""
Add all 17 missing Goat Format Token cards referenced by Duel.CreateToken()
(Ojama Trio, Scapegoat, Stray Lambs, Jam Breeding Machine, Insect Queen,
Lekunga, Des Dendle, Multiplication of Ants, Physical Double, Statue of the Wicked,
Cobra Jar) into data/cards_en.cdb, data/cards_vi.cdb, engine/runtime/cards_*.cdb,
data/vi_translations_verified.json, and fetch/stage their artworks.
"""
import json
import os
import shutil
import sqlite3
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
RUNTIME = os.path.join(ROOT, "engine", "runtime")
BABEL = os.path.join(DATA, "raw", "BabelCDB", "cards.cdb")
EN_CDB = os.path.join(DATA, "cards_en.cdb")
VI_CDB = os.path.join(DATA, "cards_vi.cdb")
RT_EN_CDB = os.path.join(RUNTIME, "cards_en.cdb")
RT_VI_CDB = os.path.join(RUNTIME, "cards_vi.cdb")
VERIFIED_JSON = os.path.join(DATA, "vi_translations_verified.json")

PICS_DIRS = [
    os.path.join(ROOT, "pics"),
    os.path.join(RUNTIME, "pics"),
]

# (token_id, parent_card_id, en_desc_override_or_None, vi_desc)
TOKENS = [
    (
        12965762,
        12965761,
        None,
        'Được Triệu Hồi Đặc Biệt bởi hiệu ứng của "Des Dendle".',
    ),
    (
        21770261,
        21770260,
        None,
        'Được Triệu Hồi Đặc Biệt bởi hiệu ứng của "Jam Breeding Machine".',
    ),
    (
        22493812,
        22493811,
        None,
        'Được Triệu Hồi Đặc Biệt bởi hiệu ứng của "Multiplication of Ants". Không thể dùng Token này để Hiến Tế cho Triệu Hồi Hiến Tế.',
    ),
    (
        29843092,
        29843091,
        'Special Summoned with the effect of "Ojama Trio". This Token cannot be used as a Tribute for a Tribute Summon. When it is destroyed, the controller takes 300 damage.',
        'Được Triệu Hồi Đặc Biệt bởi hiệu ứng của "Ojama Trio". Không thể dùng Token này để Hiến Tế cho Triệu Hồi Hiến Tế. Khi Token này bị phá hủy, người điều khiển nó nhận 300 sát thương.',
    ),
    (
        29843093,
        29843091,
        'Special Summoned with the effect of "Ojama Trio". This Token cannot be used as a Tribute for a Tribute Summon. When it is destroyed, the controller takes 300 damage.',
        'Được Triệu Hồi Đặc Biệt bởi hiệu ứng của "Ojama Trio". Không thể dùng Token này để Hiến Tế cho Triệu Hồi Hiến Tế. Khi Token này bị phá hủy, người điều khiển nó nhận 300 sát thương.',
    ),
    (
        29843094,
        29843091,
        'Special Summoned with the effect of "Ojama Trio". This Token cannot be used as a Tribute for a Tribute Summon. When it is destroyed, the controller takes 300 damage.',
        'Được Triệu Hồi Đặc Biệt bởi hiệu ứng của "Ojama Trio". Không thể dùng Token này để Hiến Tế cho Triệu Hồi Hiến Tế. Khi Token này bị phá hủy, người điều khiển nó nhận 300 sát thương.',
    ),
    (
        60764582,
        60764581,
        None,
        'Được Triệu Hồi Đặc Biệt bởi hiệu ứng của "Stray Lambs".',
    ),
    (
        60764583,
        60764581,
        None,
        'Được Triệu Hồi Đặc Biệt bởi hiệu ứng của "Stray Lambs".',
    ),
    (
        62543394,
        62543393,
        None,
        'Được Triệu Hồi Đặc Biệt bởi hiệu ứng của "Lekunga".',
    ),
    (
        63442605,
        63442604,
        None,
        'Được Triệu Hồi Đặc Biệt bởi hiệu ứng của "Physical Double". Phá hủy Token này trong Pha Kết Thúc.',
    ),
    (
        65810490,
        65810489,
        None,
        'Được Triệu Hồi Đặc Biệt bởi hiệu ứng của "Statue of the Wicked".',
    ),
    (
        73915052,
        73915051,
        None,
        'Được Triệu Hồi Đặc Biệt bởi hiệu ứng của "Scapegoat". Không thể dùng Token này để Hiến Tế cho Triệu Hồi Hiến Tế.',
    ),
    (
        73915053,
        73915051,
        None,
        'Được Triệu Hồi Đặc Biệt bởi hiệu ứng của "Scapegoat". Không thể dùng Token này để Hiến Tế cho Triệu Hồi Hiến Tế.',
    ),
    (
        73915054,
        73915051,
        None,
        'Được Triệu Hồi Đặc Biệt bởi hiệu ứng của "Scapegoat". Không thể dùng Token này để Hiến Tế cho Triệu Hồi Hiến Tế.',
    ),
    (
        73915055,
        73915051,
        None,
        'Được Triệu Hồi Đặc Biệt bởi hiệu ứng của "Scapegoat". Không thể dùng Token này để Hiến Tế cho Triệu Hồi Hiến Tế.',
    ),
    (
        86801872,
        86801871,
        None,
        'Được Triệu Hồi Đặc Biệt bởi hiệu ứng của "Cobra Jar". Khi Token này bị tiêu diệt trong chiến đấu, gây 500 sát thương lên LP của đối thủ.',
    ),
    (
        91512836,
        91512835,
        None,
        'Được Triệu Hồi Đặc Biệt bởi hiệu ứng của "Insect Queen".',
    ),
]


def fetch_token_pic(tid, parent_id):
    rt_pic = os.path.join(RUNTIME, "pics", f"{tid}.jpg")
    if os.path.exists(rt_pic) and os.path.getsize(rt_pic) > 1000:
        return "cached"
    urls = [
        f"https://images.ygoprodeck.com/images/cards/{tid}.jpg",
        f"https://raw.githubusercontent.com/ProjectIgnis/Images/master/pics/{tid}.jpg",
    ]
    data = None
    src = None
    for u in urls:
        try:
            req = urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=10) as resp:
                if resp.status == 200:
                    blob = resp.read()
                    if len(blob) > 1000:
                        data = blob
                        src = u
                        break
        except Exception:
            continue
    for d in PICS_DIRS:
        os.makedirs(d, exist_ok=True)
        out_p = os.path.join(d, f"{tid}.jpg")
        if data:
            with open(out_p, "wb") as f:
                f.write(data)
        else:
            parent_p = os.path.join(d, f"{parent_id}.jpg")
            if os.path.exists(parent_p):
                shutil.copy2(parent_p, out_p)
                src = f"fallback:{parent_id}"
    return src or "missing"


def main():
    con_b = sqlite3.connect(BABEL)
    con_en = sqlite3.connect(EN_CDB)
    con_vi = sqlite3.connect(VI_CDB)

    verified = json.load(open(VERIFIED_JSON, encoding="utf-8"))

    for tid, parent_id, en_override, vi_desc in TOKENS:
        d_row = con_b.execute("SELECT * FROM datas WHERE id=?", (tid,)).fetchone()
        t_row = con_b.execute("SELECT * FROM texts WHERE id=?", (tid,)).fetchone()
        if not d_row or not t_row:
            raise RuntimeError(f"Token {tid} missing in BabelCDB")

        en_t = list(t_row)
        if en_override:
            en_t[2] = en_override

        vi_t = list(t_row)
        vi_t[2] = vi_desc

        con_en.execute("INSERT OR REPLACE INTO datas VALUES (?,?,?,?,?,?,?,?,?,?,?)", d_row)
        con_en.execute("INSERT OR REPLACE INTO texts VALUES (" + ",".join(["?"] * 19) + ")", tuple(en_t))

        con_vi.execute("INSERT OR REPLACE INTO datas VALUES (?,?,?,?,?,?,?,?,?,?,?)", d_row)
        con_vi.execute("INSERT OR REPLACE INTO texts VALUES (" + ",".join(["?"] * 19) + ")", tuple(vi_t))

        verified["descriptions"][str(tid)] = vi_desc
        pic_src = fetch_token_pic(tid, parent_id)
        print(f"  + [{tid}] {t_row[1]} (art: {pic_src})")

    con_en.commit()
    con_vi.commit()
    con_en.close()
    con_vi.close()
    con_b.close()

    with open(VERIFIED_JSON, "w", encoding="utf-8") as f:
        json.dump(verified, f, ensure_ascii=False, indent=2)

    shutil.copy2(EN_CDB, RT_EN_CDB)
    shutil.copy2(VI_CDB, RT_VI_CDB)
    print(f"Added {len(TOKENS)} Token cards to EN/VI DBs and synced to engine/runtime!")


if __name__ == "__main__":
    main()
