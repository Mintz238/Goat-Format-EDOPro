#!/usr/bin/env python3
"""
Overhaul Vietnamese card descriptions in data/cards_vi.cdb to crisp, natural,
tournament-accurate Vietnamese PSCT while preserving 100% of English card/archetype names.
"""
import os
import re
import shutil
import sqlite3

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EN_CDB = os.path.join(ROOT, "data", "cards_en.cdb")
VI_CDB = os.path.join(ROOT, "data", "cards_vi.cdb")
RT_VI_CDB = os.path.join(ROOT, "engine", "runtime", "cards_vi.cdb")

# Hand-crafted tournament-accurate Vietnamese PSCT for iconic Goat Format staples
CURATED_VI = {
    "Pot of Greed": "Rút 2 lá bài.",
    "Graceful Charity": "Rút 3 lá bài, sau đó bỏ 2 lá bài.",
    "Delinquent Duo": "Trả 1000 LP; đối thủ bỏ ngẫu nhiên 1 lá bài trên tay, và nếu họ còn lá bài khác trên tay, họ phải bỏ thêm 1 lá bài nữa (do họ chọn).",
    "Magician of Faith": "LẬT: Chọn 1 lá Phép trong Mộ của bạn; lấy lá đó lên tay.",
    "Harpie Lady Sisters": 'Không thể Triệu Hồi Thường hoặc Úp. Trước hết phải được Triệu Hồi Đặc Biệt bằng hiệu ứng của "Elegant Egotist".',
    "Black Luster Soldier - Envoy of the Beginning": (
        "Không thể Triệu Hồi Thường hoặc Úp. Trước hết phải được Triệu Hồi Đặc Biệt (từ tay bạn) bằng cách trục xuất 1 quái thú ÁNH SÁNG (LIGHT) và 1 quái thú BÓNG TỐI (DARK) từ Mộ của bạn. "
        "Mỗi lượt 1 lần, bạn có thể kích hoạt 1 trong 2 hiệu ứng sau:\n"
        "● Chọn 1 quái thú trên sân; trục xuất lá đó. Lá bài này không thể tấn công trong lượt bạn kích hoạt hiệu ứng này.\n"
        "● Nếu lá bài này tiêu diệt quái thú đối thủ trong chiến đấu, nó có thể tấn công thêm 1 lần nữa ngay sau đó."
    ),
    "Chaos Sorcerer": (
        "Không thể Triệu Hồi Thường hoặc Úp. Trước hết phải được Triệu Hồi Đặc Biệt (từ tay bạn) bằng cách trục xuất 1 quái thú ÁNH SÁNG (LIGHT) và 1 quái thú BÓNG TỐI (DARK) từ Mộ của bạn. "
        "Mỗi lượt 1 lần: Bạn có thể chọn 1 quái thú ngửa trên sân; trục xuất lá đó. Lá bài này không thể tấn công trong lượt bạn kích hoạt hiệu ứng này."
    ),
    "Breaker the Magical Warrior": (
        "Nếu lá bài này được Triệu Hồi Thường: Đặt 1 Spell Counter lên nó (tối đa 1). "
        "Tăng 300 ATK cho mỗi Spell Counter trên lá bài này. "
        "Bạn có thể gỡ 1 Spell Counter khỏi lá bài này, rồi chọn 1 lá Phép hoặc Bẫy trên sân; phá hủy lá đó."
    ),
    "Tribe-Infecting Virus": "Bỏ 1 lá bài trên tay và chọn 1 Tộc quái thú; phá hủy tất cả quái thú ngửa thuộc Tộc đã chọn trên sân.",
    "Sinister Serpent": 'Trong Pha Chuẩn Bị (Standby Phase) của bạn, nếu "Sinister Serpent" nằm trong Mộ của bạn: Bạn có thể lấy lá bài này từ Mộ lên tay.',
    "Tsukuyomi": (
        "Không thể Triệu Hồi Đặc Biệt. Trong Pha Kết Thúc (End Phase) của lượt lá bài này được Triệu Hồi Thường hoặc Lật Ngửa: Trả nó về tay. "
        "Khi lá bài này được Triệu Hồi Thường hoặc Lật Ngửa: Chọn 1 quái thú ngửa trên sân; chuyển nó sang tư thế Phòng Thủ úp."
    ),
    "Metamorphosis": "Hiến Tế 1 quái thú. Triệu Hồi Đặc Biệt 1 Quái Thú Dung Hợp (Fusion) cùng Cấp từ Bộ Bài Phụ (Extra Deck) của bạn.",
    "Thousand-Eyes Restrict": (
        '"Relinquished" + "Thousand-Eyes Idol"\n'
        "Các quái thú khác trên sân không thể thay đổi tư thế chiến đấu hoặc tuyên bố tấn công. "
        "Mỗi lượt 1 lần: Bạn có thể chọn 1 quái thú đối thủ điều khiển; trang bị lá đó cho lá bài này (chỉ có thể trang bị tối đa 1 quái thú cùng lúc). "
        "ATK và DEF của lá bài này trở thành bằng với quái thú đang được trang bị. "
        "Nếu lá bài này chuẩn bị bị tiêu diệt trong chiến đấu, quái thú đang trang bị sẽ bị phá hủy thay thế."
    ),
    "Scapegoat": (
        'Trong lượt bạn kích hoạt lá bài này, bạn không thể Triệu Hồi Thường, Triệu Hồi Lật hoặc Triệu Hồi Đặc Biệt (ngoài hiệu ứng của lá bài này). '
        'Triệu Hồi Đặc Biệt 4 "Sheep Tokens" (Tộc Thú / ĐẤT / Cấp 1 / ATK 0 / DEF 0) ở tư thế Phòng Thủ lên sân bạn. '
        '"Sheep Tokens" không thể dùng để Hiến Tế (hoặc Úp).'
    ),
    "Book of Moon": "Chọn 1 quái thú ngửa trên sân; chuyển nó sang tư thế Phòng Thủ úp.",
    "Snatch Steal": "Chỉ trang bị cho 1 quái thú đối thủ điều khiển. Bạn chiếm quyền điều khiển quái thú được trang bị. Trong mỗi Pha Chuẩn Bị của đối thủ: Đối thủ được hồi 1000 LP.",
    "Premature Burial": (
        "Kích hoạt lá bài này bằng cách trả 800 LP, sau đó chọn 1 quái thú trong Mộ của bạn; "
        "Triệu Hồi Đặc Biệt lá đó ở tư thế Tấn Công và trang bị lá bài này cho nó. Khi lá bài này bị phá hủy, phá hủy quái thú đang trang bị."
    ),
    "Call of the Haunted": (
        "Kích hoạt lá bài này bằng cách chọn 1 quái thú trong Mộ của bạn; "
        "Triệu Hồi Đặc Biệt lá đó ở tư thế Tấn Công. Khi lá bài này rời khỏi sân, phá hủy quái thú đó. Khi quái thú đó bị phá hủy, phá hủy lá bài này."
    ),
    "Ring of Destruction": "Chọn 1 quái thú ngửa trên sân; phá hủy nó, và nếu phá hủy thành công, gây sát thương cho cả 2 người chơi bằng ATK của quái thú đó.",
    "Mirror Force": "Khi quái thú đối thủ tuyên bố tấn công: Phá hủy tất cả quái thú ở tư thế Tấn Công mà đối thủ điều khiển.",
    "Torrential Tribute": "Khi một hoặc nhiều quái thú được Triệu Hồi: Phá hủy tất cả quái thú trên sân.",
    "Heavy Storm": "Phá hủy tất cả Bài Phép và Bài Bẫy trên sân.",
    "Mystical Space Typhoon": "Chọn 1 Bài Phép hoặc Bài Bẫy trên sân; phá hủy lá đó.",
    "Dust Tornado": "Chọn 1 Bài Phép hoặc Bài Bẫy đối thủ điều khiển; phá hủy lá đó, sau đó bạn có thể Úp 1 Bài Phép hoặc Bài Bẫy từ trên tay.",
    "Sakuretsu Armor": "Khi quái thú đối thủ tuyên bố tấn công: Chọn quái thú đang tấn công đó; phá hủy nó.",
    "Nobleman of Crossout": (
        "Chọn 1 quái thú úp trên sân; phá hủy nó và trục xuất lá đó. "
        "Nếu quái thú đó là Quái Thú Hiệu Ứng Lật (Flip), cả 2 người chơi kiểm tra Bộ Bài của mình và trục xuất tất cả bản sao cùng tên, rồi xáo lại Bộ Bài."
    ),
    "Solemn Judgment": "Khi một hoặc nhiều quái thú sắp được Triệu Hồi, HOẶC 1 Bài Phép / Bẫy được kích hoạt: Trả một nửa LP của bạn; vô hiệu hóa việc Triệu Hồi hoặc kích hoạt đó, và phá hủy lá bài đó.",
    "Jinzo": "Không thể kích hoạt Bài Bẫy cũng như hiệu ứng của chúng trên sân. Vô hiệu hóa toàn bộ hiệu ứng của Bài Bẫy trên sân.",
    "Morphing Jar": "LẬT: Cả 2 người chơi bỏ toàn bộ bài trên tay xuống Mộ, sau đó mỗi người chơi rút 5 lá bài.",
    "Cyber Jar": (
        "LẬT: Phá hủy tất cả quái thú trên sân. Sau đó, cả 2 người chơi lật xem 5 lá bài trên cùng Bộ Bài của mình "
        "và Triệu Hồi Đặc Biệt tất cả quái thú Cấp 4 trở xuống trong số đó lên sân ở tư thế Tấn Công ngửa hoặc Phòng Thủ úp. "
        "Các lá bài còn lại được lấy lên tay."
    ),
    "Sangan": "Khi lá bài này được đưa từ sân xuống Mộ: Lấy 1 quái thú có ATK từ 1500 trở xuống từ Bộ Bài lên tay (cho đối thủ xem trước), sau đó xáo lại Bộ Bài.",
    "Witch of the Black Forest": "Khi lá bài này được đưa từ sân xuống Mộ: Lấy 1 quái thú có DEF từ 1500 trở xuống từ Bộ Bài lên tay (cho đối thủ xem trước), sau đó xáo lại Bộ Bài.",
    "D.D. Warrior Lady": "Sau khi tính sát thương, khi lá bài này chiến đấu với 1 quái thú đối thủ: Bạn có thể trục xuất cả quái thú đối thủ đó lẫn lá bài này.",
    "Exiled Force": "Bạn có thể Hiến Tế lá bài này, rồi chọn 1 quái thú trên sân; phá hủy lá đó.",
    "Spirit Reaper": (
        "Không thể bị tiêu diệt trong chiến đấu. Sau khi giải quyết 1 hiệu ứng bài chọn lá bài này làm mục tiêu: Phá hủy lá bài này. "
        "Nếu lá bài này gây sát thương chiến đấu cho đối thủ bằng đòn đánh trực tiếp: Đối thủ phải bỏ ngẫu nhiên 1 lá bài trên tay."
    ),
    "Don Zaloog": (
        "Khi lá bài này gây sát thương chiến đấu cho đối thủ, bạn có thể kích hoạt 1 trong 2 hiệu ứng sau:\n"
        "● Bỏ ngẫu nhiên 1 lá bài trên tay đối thủ.\n"
        "● Đưa 2 lá bài trên cùng Bộ Bài của đối thủ xuống Mộ."
    ),
    "Kycoo the Ghost Destroyer": (
        "Mỗi khi lá bài này gây sát thương chiến đấu cho đối thủ: Bạn có thể chọn tối đa 2 quái thú trong Mộ đối thủ; trục xuất chúng. "
        "Đối thủ không thể trục xuất bài trong Mộ của cả 2 bên."
    ),
    "Night Assailant": (
        'LẬT: Chọn 1 quái thú đối thủ điều khiển; phá hủy nó.\n'
        'Khi lá bài này bị đưa từ tay xuống Mộ: Chọn 1 Quái Thú Hiệu Ứng Lật (Flip) khác ngoài "Night Assailant" trong Mộ bạn; lấy nó lên tay.'
    ),
    "Fuh-Rin-Ka-Zan": "Khi trên sân có đủ các quái thú KHÍ (WIND), THỦY (WATER), HỎA (FIRE) và ĐỊA (EARTH): Chọn và kích hoạt 1 trong các hiệu ứng sau:\n● Phá hủy tất cả quái thú đối thủ điều khiển.\n● Phá hủy tất cả Bài Phép và Bài Bẫy đối thủ điều khiển.\n● Bỏ ngẫu nhiên 2 lá bài trên tay đối thủ.\n● Rút 2 lá bài.",
    "Blade Knight": "Tăng 400 ATK khi bạn chỉ có tối đa 1 lá bài trên tay. Nếu đây là quái thú duy nhất bạn điều khiển, vô hiệu hóa hiệu ứng của các quái thú Flip bị nó tiêu diệt trong chiến đấu.",
    "D. D. Assailant": "Sau khi tính sát thương, khi lá bài này bị quái thú đối thủ tiêu diệt trong chiến đấu: Trục xuất cả quái thú đối thủ đó lẫn lá bài này.",
    "Mystic Tomato": "Khi lá bài này bị tiêu diệt trong chiến đấu và đưa xuống Mộ: Bạn có thể Triệu Hồi Đặc Biệt 1 quái thú BÓNG TỐI (DARK) có ATK từ 1500 trở xuống từ Bộ Bài ở tư thế Tấn Công ngửa.",
    "Shining Angel": "Khi lá bài này bị tiêu diệt trong chiến đấu và đưa xuống Mộ: Bạn có thể Triệu Hồi Đặc Biệt 1 quái thú ÁNH SÁNG (LIGHT) có ATK từ 1500 trở xuống từ Bộ Bài ở tư thế Tấn Công ngửa.",
    "Giant Rat": "Khi lá bài này bị tiêu diệt trong chiến đấu và đưa xuống Mộ: Bạn có thể Triệu Hồi Đặc Biệt 1 quái thú ĐẤT (EARTH) có ATK từ 1500 trở xuống từ Bộ Bài ở tư thế Tấn Công ngửa.",
    "Asura Priest": "Không thể Triệu Hồi Đặc Biệt. Trong Pha Kết Thúc của lượt lá bài này được Triệu Hồi Thường hoặc Lật Ngửa: Trả nó về tay. Lá bài này có thể tấn công lần lượt tất cả quái thú đối thủ điều khiển (mỗi quái thú 1 lần).",
    "Thunder Dragon": 'Bạn có thể bỏ lá bài này từ tay xuống Mộ; lấy tối đa 2 "Thunder Dragon" từ Bộ Bài lên tay.',
    "Lava Golem": "Không thể Triệu Hồi Thường hoặc Úp. Trước hết phải được Triệu Hồi Đặc Biệt (từ tay bạn) sang sân đối thủ bằng cách Hiến Tế 2 quái thú đối thủ điều khiển. Bạn không thể Triệu Hồi Thường hoặc Úp trong lượt bạn Triệu Hồi Đặc Biệt lá bài này. Trong mỗi Pha Chuẩn Bị của bạn: Bạn chịu 1000 sát thương.",
    "Airknight Parshath": "Nếu lá bài này tấn công quái thú ở tư thế Phòng Thủ, gây sát thương chiến đấu xuyên thủ bằng phần ATK chênh lệch. Khi lá bài này gây sát thương chiến đấu cho đối thủ: Rút 1 lá bài.",
    "Snatch Steal": "Chỉ trang bị cho quái thú đối thủ điều khiển. Bạn chiếm quyền điều khiển quái thú được trang bị. Trong mỗi Pha Chuẩn Bị của đối thủ: Đối thủ hồi 1000 LP.",
    "Confiscation": "Trả 1000 LP để kích hoạt. Xem bài trên tay đối thủ, chọn 1 lá bài và bỏ nó xuống Mộ.",
    "The Forceful Sentry": "Xem bài trên tay đối thủ. Chọn 1 lá bài trên tay họ và xáo nó vào Bộ Bài của họ.",
    "Painful Choice": "Chọn 5 lá bài từ Bộ Bài của bạn và cho đối thủ xem. Đối thủ chọn 1 lá để bạn lấy lên tay; các lá còn lại bị bỏ xuống Mộ.",
    "Monster Reborn": "Chọn 1 quái thú trong Mộ của bạn hoặc của đối thủ; Triệu Hồi Đặc Biệt lá đó lên sân bạn.",
    "Change of Heart": "Chọn 1 quái thú đối thủ điều khiển; chiếm quyền điều khiển nó cho đến hết lượt này.",
    "Raigeki": "Phá hủy tất cả quái thú đối thủ điều khiển.",
    "Dark Hole": "Phá hủy tất cả quái thú trên sân.",
    "Swords of Revealing Light": "Lật ngửa tất cả quái thú đối thủ điều khiển. Lá bài này tồn tại trên sân trong 3 lượt của đối thủ sau khi kích hoạt. Chừng nào lá bài này còn ngửa trên sân, quái thú đối thủ không thể tuyên bố tấn công.",
    "Mirror Wall": "Mỗi quái thú đối thủ tuyên bố tấn công bị giảm một nửa ATK (chỉ trong lượt tấn công). Trong mỗi Pha Chuẩn Bị của bạn, trả 2000 LP hoặc phá hủy lá bài này.",
    "Magical Scientist": "Bạn có thể trả 1000 LP để Triệu Hồi Đặc Biệt 1 Quái Thú Dung Hợp Cấp 6 trở xuống từ Bộ Bài Phụ (Extra Deck) ở tư thế Tấn Công hoặc Phòng Thủ ngửa. Nó không thể tấn công trực tiếp và sẽ trở về Bộ Bài Phụ khi kết thúc lượt.",
    "The 13th Grave": "Một xác sống bất ngờ đội mồ từ huyệt mộ thứ 13 — một ngôi mộ tưởng như bỏ trống.",
}

# Ordered regex / string cleanups applied ONLY outside quotes "..." and Fusion material lines
REGEX_RULES = [
    # Remove noisy OCG disclaimer blocks
    (r"\n?\*\s*Văn bản trên không chính thức[^\n]*", ""),
    (r"\n?\*\s*Văn bản này không chính thức[^\n]*", ""),

    # Broken duplicates / typos
    (r"Triệu\s*Hồi\s*Biệt\s*Biệt", "Triệu Hồi Đặc Biệt"),
    (r"Biệt\s+Biệt", "Đặc Biệt"),
    (r"\bFLIP\s*:", "LẬT:"),
    (r"\bLật\s*:", "LẬT:"),
    (r"Lật Quái Thú Hiệu Ứng", "Quái Thú Hiệu Ứng Lật"),

    # Awkward MT artifacts from English -> Vietnamese
    (r"Không thể Triệu Hồi Thường/Set\.", "Không thể Triệu Hồi Thường hoặc Úp."),
    (r"Không thể Triệu Hồi Thường / Set\.", "Không thể Triệu Hồi Thường hoặc Úp."),
    (r"Thẻ này không thể là Triệu Hồi Thường hoặc Set\.", "Không thể Triệu Hồi Thường hoặc Úp."),
    (r"không thể là Triệu Hồi Thường hoặc Set\.", "không thể Triệu Hồi Thường hoặc Úp."),
    (r"chỉ có thể là Triệu Hồi Đặc Biệt", "chỉ có thể được Triệu Hồi Đặc Biệt"),
    (r"Lá bài này chỉ có thể là Triệu Hồi Đặc Biệt", "Chỉ có thể Triệu Hồi Đặc Biệt lá bài này"),
    (r"Đầu tiên phải là Triệu Hồi Đặc Biệt", "Trước hết phải được Triệu Hồi Đặc Biệt"),
    (r"Không thể là Triệu Hồi Đặc Biệt", "Không thể Triệu Hồi Đặc Biệt"),
    (r"là Triệu Hồi Thường", "được Triệu Hồi Thường"),
    (r"là Triệu Hồi Đặc Biệt", "được Triệu Hồi Đặc Biệt"),
    (r"là Triệu Hồi Lật", "được Triệu Hồi Lật"),

    # Battle position MT fixes
    (r"thế Phòng Thủ hỗ trợ", "tư thế Phòng Thủ úp"),
    (r"Phòng Thủ hỗ trợ", "tư thế Phòng Thủ úp"),
    (r",\s*hỗ trợ\.", ", úp."),
    (r"thêm những mục tiêu đó vào tay bạn", "lấy những lá đó lên tay"),
    (r"gửi đến Mộ do kết quả của trận chiến", "bị tiêu diệt trong chiến đấu và đưa xuống Mộ"),
    (r"Thế Thủ úp mặt", "tư thế Phòng Thủ úp"),
    (r"Thế Thủ ngửa mặt", "tư thế Phòng Thủ ngửa"),
    (r"Thế Công úp mặt", "tư thế Tấn Công úp"),
    (r"Thế Công ngửa mặt", "tư thế Tấn Công ngửa"),
    (r"\bThế Công\b", "tư thế Tấn Công"),
    (r"\bThế Thủ\b", "tư thế Phòng Thủ"),
    (r"\bthế Công\b", "tư thế Tấn Công"),
    (r"\bthế Thủ\b", "tư thế Phòng Thủ"),
    (r"\bThế Chiến đấu\b", "tư thế chiến đấu"),
    (r"quái thú hỗ trợ", "quái thú úp"),
    (r"lá bài hỗ trợ", "lá bài úp"),
    (r"hỗ trợ và loại nó", "úp và trục xuất nó"),
    (r"\búp mặt\b", "úp"),
    (r"\bngửa mặt\b", "ngửa"),

    # Tribute / Sac / Extra Deck / Phase terms
    (r"Tri ân\s+", "Hiến Tế "),
    (r"tri ân\s+", "hiến tế "),
    (r"Vật tế", "vật Hiến Tế"),
    (r"vật tế", "vật Hiến Tế"),
    (r"Hi sinh", "Hiến Tế"),
    (r"hi sinh", "hiến tế"),
    (r"\(hoặc Bộ\)", "(hoặc Úp)"),
    (r"Bộ bài Phụ", "Bộ Bài Phụ (Extra Deck)"),
    (r"Giai đoạn chờ", "Pha Chuẩn Bị"),
    (r"Giai đoạn Chờ", "Pha Chuẩn Bị"),
    (r"Giai đoạn Kết thúc", "Pha Kết Thúc"),
    (r"Giai đoạn Chiến đấu", "Pha Chiến Đấu"),
    (r"Giai đoạn Chính", "Pha Chính"),
    (r"\bĐNG\b", "LP"),
    (r"Điểm Gốc \(LP\)", "LP"),
    (r"Điểm Gốc", "LP"),
    (r"điểm sống", "LP"),
    (r"Điểm sống", "LP"),

    # Races / Monster Types ("Loại X" -> "Tộc X")
    (r"Loại Chiến binh", "Tộc Chiến Binh"),
    (r"Loại Pháp sư", "Tộc Pháp Sư"),
    (r"Loại Zombie", "Tộc Xác Sống"),
    (r"Loại Rồng", "Tộc Rồng"),
    (r"Loại Máy móc", "Tộc Máy Móc"),
    (r"Loại Ác quỷ", "Tộc Ác Quỷ"),
    (r"Loại Tiên", "Tộc Tiên"),
    (r"Loại Côn trùng", "Tộc Côn Trùng"),
    (r"Loại Khủng long", "Tộc Khủng Long"),
    (r"Loại Cá", "Tộc Cá"),
    (r"Loại Thú-Chiến binh", "Tộc Thú-Chiến Binh"),
    (r"Loại Thú có cánh", "Tộc Thú Có Cánh"),
    (r"Loại Thú", "Tộc Thú"),
    (r"Loại Thực vật", "Tộc Thực Vật"),
    (r"Loại Đá", "Tộc Đá"),
    (r"Loại Bò sát", "Tộc Bò Sát"),
    (r"Loại Sấm sét", "Tộc Sấm Sét"),
    (r"Loại Lửa", "Tộc Lửa"),
    (r"Loại Nước", "Tộc Nước"),
    (r"Loại Hải xà", "Tộc Hải Xà"),
    (r"Loại Quái thú", "Tộc Quái Thú"),
    (r"thuộc Loại đã khai báo", "thuộc Tộc đã chọn"),
    (r"1 Loại", "1 Tộc"),
    (r"tuyên bố 1 Tộc", "chọn 1 Tộc"),

    # Targeting, Spells/Traps, Cards, Hand, Graveyard, Damage, Negate
    (r"Nhắm mục tiêu 1 điều khiển Phép/Bẫy đối thủ của bạn", "Chọn 1 Bài Phép hoặc Bẫy đối thủ điều khiển"),
    (r"Nhắm mục tiêu", "Chọn"),
    (r"nhắm mục tiêu", "chọn"),
    (r"chọn mục tiêu", "chọn"),
    (r"Chọn mục tiêu", "Chọn"),
    (r"thêm mục tiêu đó vào tay bạn", "lấy lá đó lên tay"),
    (r"thêm mục tiêu đó lên tay", "lấy lá đó lên tay"),
    (r"tiêu diệt mục tiêu đó", "phá hủy lá đó"),
    (r"loại bỏ mục tiêu đó", "trục xuất lá đó"),
    (r"thay đổi mục tiêu đó", "chuyển lá đó"),
    (r"Trang bị Bài Phép", "Bài Phép Trang Bị"),
    (r"Phép thuật/Bài Bẫy", "Bài Phép / Bẫy"),
    (r"Phép thuật/Bẫy", "Bài Phép / Bẫy"),
    (r"Phép thuật", "Bài Phép"),
    (r"tấm thẻ này", "lá bài này"),
    (r"Thẻ Quái vật", "Quái Thú"),
    (r"\bThẻ này\b", "Lá bài này"),
    (r"\bthẻ này\b", "lá bài này"),
    (r"Rút (\d+) thẻ\b", r"Rút \1 lá bài"),
    (r"nhặt (\d+) lá bài", r"lật xem \1 lá bài"),
    (r"\bquái vật\b", "quái thú"),
    (r"\bQuái vật\b", "Quái Thú"),
    (r"\bNghĩa địa\b", "Mộ"),
    (r"\bNghĩa trang\b", "Mộ"),
    (r"\bbàn tay\b", "tay"),
    (r"\btrong Mộ của bạn\b", "trong Mộ bạn"),
    (r"\bsân của bạn\b", "sân bạn"),
    (r"\bbộ bài của bạn\b", "Bộ Bài của bạn"),
    (r"trong sự điều khiển của đối thủ", "đối thủ điều khiển"),
    (r"tính toán thiệt hại", "tính sát thương"),
    (r"bị phá hủy bởi trận chiến", "bị tiêu diệt trong chiến đấu"),
    (r"trong trận chiến", "trong chiến đấu"),
    (r"Cuộn 1 xúc xắc", "Tung 1 xúc xắc"),
    (r"bị vô hiệu\b", "bị vô hiệu hóa"),
    (r"\bPhủ nhận\b", "Vô hiệu hóa"),
    (r"\bphủ nhận\b", "vô hiệu hóa"),
    (r"\bCÔNG\b", "ATK"),
    (r"\bTHỦ\b", "DEF"),
    (r"ATK và DEF", "ATK/DEF"),
    (r"Cấp độ", "Cấp"),
    (r"\bSet\b", "Úp"),
]


def polish_segment(seg: str) -> str:
    for pat, repl in REGEX_RULES:
        seg = re.sub(pat, repl, seg)
    return seg


def polish_desc(name: str, desc_vi: str, desc_en: str) -> str:
    if name in CURATED_VI:
        return CURATED_VI[name]
    if not desc_vi:
        return desc_en or ""

    lines = desc_vi.split("\n")
    out_lines = []
    en_lines = (desc_en or "").split("\n")

    for li, line in enumerate(lines):
        # Protect pure Fusion material header line (line 0 with quoted names + '+')
        if li == 0 and '"' in line and ("+" in line or "monster" in line.lower()):
            if li < len(en_lines):
                out_lines.append(en_lines[li])
                continue

        # Protect all "..." English quoted segments verbatim
        parts = re.split(r'("[^"]+")', line)
        for pi in range(0, len(parts), 2):
            parts[pi] = polish_segment(parts[pi])
        cleaned = "".join(parts)
        cleaned = re.sub(r"  +", " ", cleaned)
        out_lines.append(cleaned.strip())

    result = "\n".join(out_lines)
    result = re.sub(r"\n{3,}", "\n\n", result).strip()
    return result


def main():
    con_en = sqlite3.connect(EN_CDB)
    en_map = {r[0]: (r[1], r[2]) for r in con_en.execute("SELECT id, name, desc FROM texts")}
    con_en.close()

    con_vi = sqlite3.connect(VI_CDB)
    rows = con_vi.execute("SELECT id, name, desc FROM texts").fetchall()

    updated = 0
    for cid, vi_name, vi_desc in rows:
        en_name, en_desc = en_map.get(cid, (vi_name, ""))
        new_name = en_name  # Always enforce original English card name
        new_desc = polish_desc(en_name, vi_desc or "", en_desc or "")
        if new_name != vi_name or new_desc != vi_desc:
            con_vi.execute("UPDATE texts SET name = ?, desc = ? WHERE id = ?", (new_name, new_desc, cid))
            updated += 1

    con_vi.commit()

    # Audit quote integrity against English DB
    mismatches = 0
    for cid, _, new_desc in con_vi.execute("SELECT id, name, desc FROM texts").fetchall():
        _, en_desc = en_map.get(cid, ("", ""))
        en_quotes = re.findall(r'"([^"]+)"', en_desc or "")
        vi_quotes = re.findall(r'"([^"]+)"', new_desc or "")
        for q in en_quotes:
            if q not in vi_quotes:
                mismatches += 1
    con_vi.close()

    shutil.copy2(VI_CDB, RT_VI_CDB)
    print(f"Polished {updated} / {len(rows)} entries in cards_vi.cdb and synced to runtime.")
    print(f"Quote mismatches vs English DB: {mismatches}")


if __name__ == "__main__":
    main()
