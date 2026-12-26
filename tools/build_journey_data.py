"""Build data/journey/*.json for the Journey (roguelike deckbuilder) mode.

Every card is resolved by English name against data/catalog.json so all IDs are
guaranteed to exist in the Goat pool. Run:  python tools/build_journey_data.py
"""
import json
import os
import re
import sys

import pack_synergy as PS
from mod_scale import SCALE

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
OUT = os.path.join(DATA, "journey")

# ---- card type / category bits (EDOPro cdb) ----
TYPE_MONSTER, TYPE_SPELL, TYPE_TRAP = 0x1, 0x2, 0x4
TYPE_NORMAL, TYPE_EFFECT, TYPE_FUSION, TYPE_RITUAL = 0x10, 0x20, 0x40, 0x80
TYPE_TRAPMONSTER, TYPE_SPIRIT, TYPE_UNION, TYPE_GEMINI = 0x100, 0x200, 0x400, 0x800
TYPE_TOKEN, TYPE_QUICKPLAY, TYPE_CONTINUOUS, TYPE_EQUIP = 0x4000, 0x10000, 0x20000, 0x40000
TYPE_FIELD, TYPE_COUNTER, TYPE_FLIP, TYPE_TOON = 0x80000, 0x100000, 0x200000, 0x400000
CAT_DRAW, CAT_SEARCH = 0x100, 0x200

catalog = json.load(open(os.path.join(DATA, "catalog.json"), encoding="utf-8"))["cards"]
BY_NAME = {c["name_en"]: c for c in catalog}
BY_ID = {c["id"]: c for c in catalog}
missing = []


def cid(name):
    c = BY_NAME.get(name)
    if not c:
        missing.append(name)
        return None
    return c["id"]


def expand(pairs):
    """[["Name", n], ...] -> [id, id, ...]"""
    out = []
    for name, n in pairs:
        i = cid(name)
        if i:
            out += [i] * n
    return out


# =====================================================================
# 1. Starter deck (25): 19 Normal monsters + 6 basic Spells/Traps
# =====================================================================
STARTER = [
    ["Gemini Elf", 2], ["La Jinn the Mystical Genie of the Lamp", 1], ["Battle Ox", 2],
    ["Luster Dragon", 1], ["Mechanicalchaser", 1], ["Giant Soldier of Stone", 2],
    ["Archfiend Soldier", 1], ["Insect Knight", 1], ["Blazing Inpachi", 1], ["Gagagigo", 1],
    ["Mystical Elf", 1], ["Harpie Lady", 1], ["Celtic Guardian", 1], ["Dark Blade", 1],
    ["Summoned Skull", 1], ["Luster Dragon #2", 1],
    ["Dian Keto the Cure Master", 1], ["Fissure", 1], ["Rush Recklessly", 1],
    ["Trap Hole", 1], ["Waboku", 1], ["Reinforcements", 1],
]

# =====================================================================
# 2. Modifiers + tierlist (buffs and debuffs)
#    levels[] = possible values; one is rolled (by tier) when the mod is added and never changes.
#    A mod never asks the player to choose: an effect on one card picks it at random.
# =====================================================================
MODIFIERS = [
    # ---------------- monsters ----------------
    {"id": "power", "group": "monster", "impl": "stat_atk",
     "name_vi": "Sức Mạnh", "name_en": "Might",
     "text_vi": "+{v} ATK.", "text_en": "+{v} ATK.",
     "levels": [{"v": 300, "tier": "C"}, {"v": 500, "tier": "B"}, {"v": 800, "tier": "A"}],
     "exclude": ["atk_unknown"]},
    {"id": "armor", "group": "monster", "impl": "stat_def",
     "name_vi": "Giáp Dày", "name_en": "Thick Hide",
     "text_vi": "+{v} DEF.", "text_en": "+{v} DEF.",
     "levels": [{"v": 300, "tier": "C"}, {"v": 500, "tier": "C"}, {"v": 800, "tier": "B"}],
     "exclude": ["def_unknown"]},
    {"id": "lighten", "group": "monster", "impl": "level_down",
     "name_vi": "Nhẹ Gánh", "name_en": "Lightened",
     "text_vi": "Cấp sao −{v}.", "text_en": "Level −{v}.",
     "levels": [{"v": 1, "tier": "C"}, {"v": 2, "tier": "B"}],
     "tier_rule": "A_if_fewer_tributes",
     "exclude": ["special_summon_only", "fusion", "level_1"]},
    {"id": "heal_on_summon", "group": "monster", "impl": "on_summon_recover",
     "name_vi": "Hồi Phục", "name_en": "Restoration",
     "text_vi": "Khi lá này được triệu hồi thành công: hồi {v} LP.",
     "text_en": "When this card is Summoned: gain {v} LP.",
     "levels": [{"v": 500, "tier": "C"}, {"v": 1000, "tier": "B"}, {"v": 1500, "tier": "A"}],
     "exclude": [], "spirit_max_tier": "C"},
    {"id": "slayer", "group": "monster", "impl": "on_battle_destroy_draw",
     "name_vi": "Sát Thủ", "name_en": "Slayer",
     "text_vi": "Khi lá này phá hủy quái của đối thủ trong chiến đấu: rút {v} lá.",
     "text_en": "When this card destroys an opponent's monster by battle: draw {v} card(s).",
     "levels": [{"v": 1, "tier": "B"}, {"v": 2, "tier": "A"}],
     "exclude": ["exodia"]},
    {"id": "pierce", "group": "monster", "impl": "piercing",
     "name_vi": "Xuyên Giáp", "name_en": "Piercing",
     "text_vi": "Nếu lá này tấn công quái thế thủ có DEF thấp hơn ATK của nó, gây sát thương xuyên thủ.",
     "text_en": "If this card attacks a Defense Position monster whose DEF is lower than this card's ATK, inflict piercing battle damage.",
     "levels": [{"v": 1, "tier": "C"}], "exclude": []},
    {"id": "unyielding", "group": "monster", "impl": "battle_indes_count",
     "name_vi": "Bất Khuất", "name_en": "Unyielding",
     "text_vi": "Mỗi lượt {v} lần, lá này không bị phá hủy trong chiến đấu.",
     "text_en": "{v} time(s) per turn, this card cannot be destroyed by battle.",
     "levels": [{"v": 1, "tier": "A"}, {"v": 2, "tier": "S"}], "exclude": []},
    {"id": "legacy", "group": "monster", "impl": "on_to_grave_draw",
     "name_vi": "Di Sản", "name_en": "Legacy",
     "text_vi": "Khi lá này được đưa vào Mộ: rút {v} lá.",
     "text_en": "When this card is sent to the Graveyard: draw {v} card(s).",
     "levels": [{"v": 1, "tier": "B"}, {"v": 2, "tier": "A"}], "exclude": ["exodia"]},
    {"id": "impact", "group": "monster", "impl": "on_summon_damage",
     "name_vi": "Xung Kích", "name_en": "Impact",
     "text_vi": "Khi lá này được triệu hồi Thường hoặc lật mặt: gây {v} sát thương cho đối thủ.",
     "text_en": "When this card is Normal Summoned or flipped face-up: inflict {v} damage to your opponent.",
     "levels": [{"v": 300, "tier": "C"}, {"v": 600, "tier": "B"}, {"v": 900, "tier": "A"}],
     "exclude": ["special_summon_only"]},
    {"id": "ambush", "group": "monster", "impl": "direct_attack_low_atk",
     "name_vi": "Đột Kích", "name_en": "Ambush",
     "text_vi": "Lá này có thể tấn công trực tiếp dù đối thủ có quái (kể cả khi ATK của nó tăng lên sau này); khi đó sát thương chiến đấu gây ra là {v}%.",
     "text_en": "This card can attack directly even while your opponent controls monsters (also if its ATK is raised later); the battle damage it then inflicts is {v}%.",
     "levels": [{"v": 50, "tier": "C"}, {"v": 75, "tier": "B"}, {"v": 100, "tier": "A"}],
     "exclude": ["atk_unknown", "atk_1000_plus"]},
    # ---------------- spells / traps ----------------
    {"id": "insight", "group": "spelltrap", "impl": "after_resolve_draw",
     "name_vi": "Tri Thức", "name_en": "Insight",
     "text_vi": "Sau khi lá này giải quyết xong: rút {v} lá.",
     "text_en": "After this card resolves: draw {v} card(s).",
     "levels": [{"v": 1, "tier": "A"}, {"v": 2, "tier": "S"}], "exclude": ["draws", "searches"]},
    {"id": "blessing", "group": "spelltrap", "impl": "after_resolve_recover",
     "name_vi": "Ban Phước", "name_en": "Blessing",
     "text_vi": "Sau khi lá này giải quyết xong: hồi {v} LP.",
     "text_en": "After this card resolves: gain {v} LP.",
     "levels": [{"v": 500, "tier": "C"}, {"v": 1000, "tier": "B"}], "exclude": []},
    {"id": "scorch", "group": "spelltrap", "impl": "after_resolve_damage",
     "name_vi": "Thiêu Đốt", "name_en": "Scorch",
     "text_vi": "Sau khi lá này giải quyết xong: gây {v} sát thương cho đối thủ.",
     "text_en": "After this card resolves: inflict {v} damage to your opponent.",
     "levels": [{"v": 300, "tier": "C"}, {"v": 600, "tier": "B"}], "exclude": []},
    {"id": "rally", "group": "spelltrap", "impl": "after_resolve_atk_boost",
     "name_vi": "Cổ Vũ", "name_en": "Rally",
     "text_vi": "Sau khi lá này giải quyết xong: 1 quái mặt ngửa ngẫu nhiên của bạn được +{v} ATK đến hết lượt.",
     "text_en": "After this card resolves: 1 random face-up monster you control gains {v} ATK until the end of this turn.",
     "levels": [{"v": 300, "tier": "C"}, {"v": 600, "tier": "B"}], "exclude": []},
    {"id": "muster", "group": "spelltrap", "impl": "after_resolve_search_normal",
     "name_vi": "Triệu Tập", "name_en": "Muster",
     "text_vi": "Sau khi lá này giải quyết xong: thêm ngẫu nhiên {v} quái Normal cấp 4 trở xuống từ Deck lên tay.",
     "text_en": "After this card resolves: add {v} random Level 4 or lower Normal Monster(s) from your Deck to your hand.",
     "levels": [{"v": 1, "tier": "B"}, {"v": 2, "tier": "A"}], "exclude": ["draws", "searches"]},
    {"id": "harass", "group": "spelltrap", "impl": "after_resolve_random_discard",
     "name_vi": "Quấy Rối", "name_en": "Harass",
     "text_vi": "Sau khi lá này giải quyết xong: đối thủ bỏ ngẫu nhiên {v} lá trên tay.",
     "text_en": "After this card resolves: your opponent discards {v} random card(s).",
     "levels": [{"v": 1, "tier": "A"}, {"v": 2, "tier": "S"}], "exclude": []},
    {"id": "ambush_trap", "group": "spelltrap", "impl": "trap_act_in_set_turn",
     "name_vi": "Phục Kích", "name_en": "Quick Set",
     "text_vi": "Lá Bẫy này có thể kích hoạt ngay trong lượt nó được úp.",
     "text_en": "This Trap Card can be activated the turn it was Set.",
     "levels": [{"v": 1, "tier": "B"}], "exclude": ["not_trap"]},
    {"id": "retaliate", "group": "spelltrap", "impl": "on_destroyed_by_opp_draw",
     "name_vi": "Trả Đũa", "name_en": "Retaliation",
     "text_vi": "Nếu lá này bị phá hủy bởi hiệu ứng của đối thủ: rút {v} lá.",
     "text_en": "If this card is destroyed by your opponent's card effect: draw {v} card(s).",
     "levels": [{"v": 1, "tier": "B"}, {"v": 2, "tier": "A"}], "exclude": []},
    {"id": "recycle", "group": "spelltrap", "impl": "after_resolve_shuffle_self",
     "name_vi": "Luân Hồi", "name_en": "Recycle",
     "text_vi": "Sau khi giải quyết xong, xáo lá này vào Deck thay vì đưa vào Mộ.",
     "text_en": "After this card resolves, shuffle it into the Deck instead of sending it to the Graveyard.",
     "levels": [{"v": 1, "tier": "A"}],
     "exclude": ["draws", "searches", "stays_on_field", "not_trap_or_quickplay"]},
    {"id": "steadfast", "group": "spelltrap", "impl": "cannot_negate_activation",
     "name_vi": "Kiên Định", "name_en": "Steadfast",
     "text_vi": "Không thể vô hiệu hóa việc kích hoạt của lá này.",
     "text_en": "The activation of this card cannot be negated.",
     "levels": [{"v": 1, "tier": "S"}], "exclude": [], "implement_last": True},
    # ---------------- cards that stay on the field ----------------
    {"id": "sturdy", "group": "persistent", "impl": "effect_indes_count",
     "name_vi": "Bền Bỉ", "name_en": "Sturdy",
     "text_vi": "Mỗi lượt 1 lần, lá này đang mặt ngửa thì không bị phá hủy bởi hiệu ứng.",
     "text_en": "Once per turn, this face-up card cannot be destroyed by card effects.",
     "levels": [{"v": 1, "tier": "A"}], "exclude": []},
    {"id": "upkeep", "group": "persistent", "impl": "standby_recover",
     "name_vi": "Duy Trì", "name_en": "Upkeep",
     "text_vi": "Mỗi Pha Chuẩn Bị của bạn, nếu lá này mặt ngửa: hồi {v} LP.",
     "text_en": "During each of your Standby Phases, if this card is face-up: gain {v} LP.",
     "levels": [{"v": 200, "tier": "C"}, {"v": 400, "tier": "B"}], "exclude": []},
    {"id": "forge", "group": "equip", "impl": "equip_atk_bonus",
     "name_vi": "Rèn Đúc", "name_en": "Forged",
     "text_vi": "Quái được trang bị lá này được thêm +{v} ATK.",
     "text_en": "The equipped monster gains an additional {v} ATK.",
     "levels": [{"v": 300, "tier": "C"}, {"v": 500, "tier": "B"}], "exclude": []},
]

# ---------------- debuffs ----------------
# Never given to the player as a reward: they come on enemy cards (fights on floors 1-2) and on the
# cards of "gold for a cursed card" events. The player gets rid of one only by removing the card.
DEBUFFS = [
    {"id": "weak", "group": "monster", "impl": "stat_atk_down",
     "name_vi": "Yếu Ớt", "name_en": "Weakened",
     "text_vi": "−{v} ATK.", "text_en": "−{v} ATK.",
     "levels": [{"v": 300, "tier": "C"}, {"v": 600, "tier": "B"}], "exclude": ["atk_unknown"]},
    {"id": "frail", "group": "monster", "impl": "stat_def_down",
     "name_vi": "Mong Manh", "name_en": "Frail",
     "text_vi": "−{v} DEF.", "text_en": "−{v} DEF.",
     "levels": [{"v": 300, "tier": "C"}, {"v": 600, "tier": "B"}], "exclude": ["def_unknown"]},
    {"id": "heavy", "group": "monster", "impl": "level_up",
     "name_vi": "Nặng Nề", "name_en": "Burdened",
     "text_vi": "Cấp sao +{v}.", "text_en": "Level +{v}.",
     "levels": [{"v": 1, "tier": "C"}], "exclude": ["special_summon_only", "fusion"]},
    {"id": "sluggish", "group": "monster", "impl": "cannot_attack_summon_turn",
     "name_vi": "Chậm Chạp", "name_en": "Sluggish",
     "text_vi": "Lá này không thể tấn công trong lượt nó được triệu hồi.",
     "text_en": "This card cannot attack during the turn it was Summoned.",
     "levels": [{"v": 1, "tier": "C"}], "exclude": []},
    {"id": "timid", "group": "monster", "impl": "cannot_direct_attack",
     "name_vi": "Nhút Nhát", "name_en": "Timid",
     "text_vi": "Lá này không thể tấn công trực tiếp.",
     "text_en": "This card cannot attack directly.",
     "levels": [{"v": 1, "tier": "C"}], "exclude": []},
    {"id": "brittle", "group": "monster", "impl": "on_destroyed_self_damage",
     "name_vi": "Dễ Vỡ", "name_en": "Brittle",
     "text_vi": "Khi lá này bị phá hủy trên sân: người điều khiển nó mất {v} LP.",
     "text_en": "When this card is destroyed on the field: its controller loses {v} LP.",
     "levels": [{"v": 300, "tier": "C"}, {"v": 600, "tier": "B"}], "exclude": []},
    {"id": "backlash", "group": "spelltrap", "impl": "after_resolve_self_damage",
     "name_vi": "Phản Phệ", "name_en": "Backlash",
     "text_vi": "Sau khi lá này giải quyết xong: bạn mất {v} LP.",
     "text_en": "After this card resolves: you lose {v} LP.",
     "levels": [{"v": 300, "tier": "C"}, {"v": 600, "tier": "B"}], "exclude": []},
    {"id": "mercy", "group": "spelltrap", "impl": "after_resolve_opp_recover",
     "name_vi": "Ban Ơn Kẻ Thù", "name_en": "Misplaced Mercy",
     "text_vi": "Sau khi lá này giải quyết xong: đối thủ hồi {v} LP.",
     "text_en": "After this card resolves: your opponent gains {v} LP.",
     "levels": [{"v": 500, "tier": "C"}, {"v": 1000, "tier": "B"}], "exclude": []},
    {"id": "fumble", "group": "spelltrap", "impl": "after_resolve_self_discard",
     "name_vi": "Lóng Ngóng", "name_en": "Fumble",
     "text_vi": "Sau khi lá này giải quyết xong: bạn bỏ ngẫu nhiên {v} lá trên tay.",
     "text_en": "After this card resolves: you discard {v} random card(s).",
     "levels": [{"v": 1, "tier": "B"}], "exclude": []},
]
# ---------------- more buffs (step 7b): by card type, random effects on the opponent,
# triggers on duel events, and mods that help the whole team ----------------
def M(id, group, impl, nv, ne, tv, te, levels, exclude=(), **kw):
    d = {"id": id, "group": group, "impl": impl, "name_vi": nv, "name_en": ne, "text_vi": tv, "text_en": te,
         "levels": [{"v": v, "tier": t} for v, t in levels], "exclude": list(exclude)}
    d.update(kw)
    return d

CL2_VI = "Nếu lá này được kích hoạt ở mắt xích 2 trở lên: sau khi giải quyết xong, "
CL2_EN = "If this card was activated as Chain Link 2 or higher: after it resolves, "

MODIFIERS_MORE = [
    # monsters, general
    M("vampire", "monster", "on_battle_damage_recover", "Hút Máu", "Vampiric",
      "Khi lá này gây sát thương chiến đấu cho đối thủ: hồi {v} LP.",
      "When this card inflicts battle damage to your opponent: gain {v} LP.", [(500, "C"), (1000, "B")]),
    M("bounty", "monster", "on_battle_destroy_damage", "Săn Thưởng", "Bounty",
      "Khi lá này phá hủy quái của đối thủ trong chiến đấu: gây {v} sát thương cho đối thủ.",
      "When this card destroys an opponent's monster by battle: inflict {v} damage to your opponent.",
      [(300, "C"), (600, "B"), (900, "A")]),
    M("spoils", "monster", "on_battle_destroy_recover", "Chiến Lợi Phẩm", "Spoils",
      "Khi lá này phá hủy quái của đối thủ trong chiến đấu: hồi {v} LP.",
      "When this card destroys an opponent's monster by battle: gain {v} LP.", [(500, "C"), (1000, "B")]),
    M("double_attack", "monster", "extra_attack", "Song Kích", "Double Strike",
      "Lá này có thể tấn công 2 lần mỗi Pha Chiến Đấu.",
      "This card can make a second attack during each Battle Phase.", [(1, "A")]),
    M("rampage", "monster", "atk_when_attacking", "Cuồng Nộ", "Rampage",
      "Khi lá này tấn công: +{v} ATK trong trận đánh đó.",
      "When this card attacks: it gains {v} ATK during the Damage Step.",
      [(300, "C"), (500, "B"), (800, "A")], ["atk_unknown"]),
    M("bulwark", "monster", "def_in_defense", "Tường Thành", "Bulwark",
      "Khi lá này ở thế thủ: +{v} DEF.", "While this card is in Defense Position: +{v} DEF.",
      [(400, "C"), (800, "B")], ["def_unknown"]),
    M("intimidate", "monster", "on_summon_weaken_random", "Uy Hiếp", "Intimidate",
      "Khi lá này được triệu hồi thành công: 1 quái mặt ngửa ngẫu nhiên của đối thủ mất {v} ATK đến hết lượt.",
      "When this card is Summoned: a random face-up monster your opponent controls loses {v} ATK until the end of this turn.",
      [(500, "C"), (1000, "B")]),
    M("shatter", "monster", "on_normal_summon_destroy_random_st", "Đập Tan", "Shatter",
      "Khi lá này được triệu hồi Thường: phá hủy ngẫu nhiên 1 lá Phép/Bẫy của đối thủ.",
      "When this card is Normal Summoned: destroy a random Spell/Trap your opponent controls.",
      [(1, "A")], ["special_summon_only"]),
    M("scavenger", "monster", "on_summon_salvage_spell", "Nhặt Nhạnh", "Scavenger",
      "Khi lá này được triệu hồi thành công: thêm ngẫu nhiên 1 lá Phép từ Mộ của bạn lên tay.",
      "When this card is Summoned: add a random Spell from your Graveyard to your hand.", [(1, "A")]),
    M("thorns", "monster", "on_attacked_damage", "Gai Nhọn", "Thorns",
      "Khi lá này đang mặt ngửa và bị chọn làm mục tiêu tấn công: gây {v} sát thương cho đối thủ.",
      "When this face-up card is targeted for an attack: inflict {v} damage to your opponent.", [(300, "C"), (600, "B")]),
    M("revenge", "monster", "on_battle_destroyed_destroy_attacker", "Báo Thù", "Vengeance",
      "Khi lá này bị phá hủy trong chiến đấu: phá hủy quái đã chiến đấu với nó.",
      "When this card is destroyed by battle: destroy the monster it battled.", [(1, "A")]),
    M("stalwart", "monster", "effect_indes_count", "Kiên Cường", "Stalwart",
      "Mỗi lượt 1 lần, lá này đang mặt ngửa thì không bị phá hủy bởi hiệu ứng.",
      "Once per turn, this face-up card cannot be destroyed by card effects.", [(1, "A")]),
    M("shield_bearer", "monster", "avoid_battle_damage", "Khiên Chắn", "Shield Bearer",
      "Bạn không nhận sát thương chiến đấu từ các trận có lá này.",
      "You take no battle damage from battles involving this card.", [(1, "B")]),
    M("lifeline", "monster", "standby_recover", "Mạch Sống", "Lifeline",
      "Mỗi Pha Chuẩn Bị của bạn, nếu lá này mặt ngửa: hồi {v} LP.",
      "During each of your Standby Phases, if this card is face-up: gain {v} LP.", [(200, "C"), (400, "B")]),
    M("offering", "monster", "on_release_draw", "Hiến Dâng", "Offering",
      "Khi lá này được hiến tế: rút 1 lá.", "When this card is Tributed: draw 1 card.", [(1, "B")], ["exodia"]),
    M("exile_gift", "monster", "on_banished_draw", "Quà Lưu Đày", "Exile's Gift",
      "Khi lá này bị loại bỏ: rút 1 lá.", "When this card is banished: draw 1 card.", [(1, "B")], ["exodia"]),
    M("homecoming", "monster", "on_return_hand_recover", "Hồi Hương", "Homecoming",
      "Khi lá này từ sân trở về tay: hồi {v} LP.",
      "When this card returns from the field to the hand: gain {v} LP.", [(500, "C"), (1000, "B")]),
    M("dusk", "monster", "end_phase_damage", "Hoàng Hôn", "Dusk",
      "Mỗi Pha Kết Thúc của bạn, nếu lá này mặt ngửa: đối thủ mất {v}% LP lúc vào trận của họ.",
      "During each of your End Phases, if this card is face-up: your opponent takes damage equal to {v}% of their starting LP.",
      [(3, "C"), (5, "B")]),
    M("testament", "monster", "on_material_draw", "Di Chúc", "Testament",
      "Khi lá này được dùng làm nguyên liệu Dung Hợp hoặc Nghi Lễ: rút 1 lá.",
      "When this card is used as a Fusion or Ritual Material: draw 1 card.", [(1, "B")], ["exodia"]),
    # monsters that help the whole team
    M("banner", "monster", "field_same_attribute_atk", "Ngọn Cờ", "Banner",
      "Khi lá này mặt ngửa trên sân: các quái khác cùng Thuộc tính của bạn được +{v} ATK.",
      "While this card is face-up: other monsters you control with its Attribute gain {v} ATK.",
      [(200, "B"), (400, "A")]),
    M("kinship", "monster", "field_same_race_atk", "Đồng Tộc", "Kinship",
      "Khi lá này mặt ngửa trên sân: các quái khác cùng Loại của bạn được +{v} ATK.",
      "While this card is face-up: other monsters you control of its Type gain {v} ATK.",
      [(200, "B"), (400, "A")]),
    M("command", "monster", "field_all_atk", "Chỉ Huy", "Commander",
      "Khi lá này mặt ngửa trên sân: mọi quái của bạn được +{v} ATK.",
      "While this card is face-up: monsters you control gain {v} ATK.", [(100, "B"), (200, "A"), (300, "S")]),
    M("drain", "monster", "field_opp_atk_down", "Rút Sức", "Draining Aura",
      "Khi lá này mặt ngửa trên sân: quái của đối thủ mất {v} ATK.",
      "While this card is face-up: monsters your opponent controls lose {v} ATK.", [(200, "B"), (400, "A")]),
    # Normal Monsters
    M("veteran", "normal_monster", "stat_both", "Lão Luyện", "Veteran",
      "+{v} ATK và DEF.", "+{v} ATK and DEF.", [(300, "C"), (500, "B"), (700, "A")], ["atk_unknown", "def_unknown"]),
    M("stoic", "normal_monster", "indes_battle_vs_effect", "Bản Lĩnh", "Stoic",
      "Lá này không bị phá hủy trong chiến đấu với quái Hiệu ứng.",
      "This card cannot be destroyed by battle with an Effect Monster.", [(1, "A")]),
    M("comrades", "normal_monster", "field_normal_atk", "Đồng Đội", "Comrades",
      "Khi lá này mặt ngửa trên sân: các quái Normal khác của bạn được +{v} ATK.",
      "While this card is face-up: other Normal Monsters you control gain {v} ATK.", [(300, "B"), (500, "A")]),
    # Flip monsters
    M("flip_draw", "flip_monster", "on_flip_draw", "Lật Bài Trí Tuệ", "Flip Insight",
      "Khi lá này được lật mặt ngửa: rút {v} lá.", "When this card is flipped face-up: draw {v} card(s).",
      [(1, "A")], ["exodia"]),
    M("flip_heal", "flip_monster", "on_flip_recover", "Lật Hồi Phục", "Flip Renewal",
      "Khi lá này được lật mặt ngửa: hồi {v} LP.", "When this card is flipped face-up: gain {v} LP.",
      [(800, "C"), (1500, "B")]),
    M("flip_destroy", "flip_monster", "on_flip_destroy_random", "Lật Phản Kích", "Flip Ambush",
      "Khi lá này được lật mặt ngửa: phá hủy ngẫu nhiên 1 quái của đối thủ.",
      "When this card is flipped face-up: destroy a random monster your opponent controls.", [(1, "A")]),
    # Ritual / Fusion / Spirit monsters
    M("revelation", "ritual_monster", "on_ritual_summon_draw", "Thiên Khải", "Revelation",
      "Khi lá này được Triệu Hồi Nghi Lễ: rút {v} lá.", "When this card is Ritual Summoned: draw {v} card(s).",
      [(1, "B"), (2, "A")]),
    M("holy_ward", "ritual_monster", "immune_opp_traps", "Thánh Giáp", "Holy Ward",
      "Khi mặt ngửa, lá này không chịu ảnh hưởng bởi Bẫy của đối thủ.",
      "While face-up, this card is unaffected by your opponent's Trap effects.", [(1, "A")]),
    M("fusion_burst", "fusion_monster", "on_fusion_summon_damage", "Hợp Thể Bùng Nổ", "Fusion Burst",
      "Khi lá này được Triệu Hồi Dung Hợp: gây {v} sát thương cho đối thủ.",
      "When this card is Fusion Summoned: inflict {v} damage to your opponent.", [(500, "C"), (1000, "B")]),
    M("fusion_insight", "fusion_monster", "on_fusion_summon_draw", "Hợp Thể Trí Tuệ", "Fusion Insight",
      "Khi lá này được Triệu Hồi Dung Hợp: rút {v} lá.", "When this card is Fusion Summoned: draw {v} card(s).",
      [(1, "A")]),
    M("farewell", "spirit_monster", "on_return_hand_draw", "Tiễn Biệt", "Farewell",
      "Khi lá này từ sân trở về tay: rút 1 lá.", "When this card returns from the field to the hand: draw 1 card.",
      [(1, "B")]),
    # Spells/Traps: random effects on the opponent and the team
    M("enfeeble", "spelltrap", "after_resolve_random_opp_atk_down", "Suy Yếu", "Enfeeble",
      "Sau khi lá này giải quyết xong: 1 quái mặt ngửa ngẫu nhiên của đối thủ mất {v} ATK đến hết lượt.",
      "After this card resolves: a random face-up monster your opponent controls loses {v} ATK until the end of this turn.",
      [(500, "C"), (1000, "B")]),
    M("morale", "spelltrap", "after_resolve_all_atk_boost", "Khí Thế", "Morale",
      "Sau khi lá này giải quyết xong: mọi quái mặt ngửa của bạn được +{v} ATK đến hết lượt.",
      "After this card resolves: face-up monsters you control gain {v} ATK until the end of this turn.",
      [(200, "B"), (400, "A")]),
    M("trapbreaker", "spelltrap", "after_resolve_destroy_random_st", "Phá Bẫy", "Trapbreaker",
      "Sau khi lá này giải quyết xong: phá hủy ngẫu nhiên 1 lá Phép/Bẫy của đối thủ.",
      "After this card resolves: destroy a random Spell/Trap your opponent controls.", [(1, "A")]),
    M("purge", "spelltrap", "after_resolve_destroy_random_monster", "Thanh Trừng", "Purge",
      "Sau khi lá này giải quyết xong: phá hủy ngẫu nhiên 1 quái của đối thủ.",
      "After this card resolves: destroy a random monster your opponent controls.", [(1, "S")]),
    M("sweep", "spelltrap", "after_resolve_bounce_random_monster", "Cuốn Phăng", "Sweep Away",
      "Sau khi lá này giải quyết xong: trả ngẫu nhiên 1 quái của đối thủ về tay.",
      "After this card resolves: return a random monster your opponent controls to the hand.", [(1, "A")]),
    M("exile", "spelltrap", "after_resolve_banish_opp_grave", "Đày Ải", "Exile",
      "Sau khi lá này giải quyết xong: loại bỏ ngẫu nhiên {v} lá trong Mộ của đối thủ.",
      "After this card resolves: banish {v} random card(s) from your opponent's Graveyard.", [(1, "C"), (3, "B")]),
    M("salvage", "spelltrap", "after_resolve_salvage_monster", "Trục Vớt", "Salvage",
      "Sau khi lá này giải quyết xong: thêm ngẫu nhiên 1 quái từ Mộ của bạn lên tay.",
      "After this card resolves: add a random monster from your Graveyard to your hand.", [(1, "A")]),
    M("erosion", "spelltrap", "after_resolve_mill_opp", "Bào Mòn", "Erosion",
      "Sau khi lá này giải quyết xong: đưa {v} lá trên cùng Deck của đối thủ vào Mộ.",
      "After this card resolves: send the top {v} card(s) of your opponent's Deck to the Graveyard.",
      [(1, "C"), (3, "B")]),
    # Quick-Play Spells and Traps: bonus when activated as Chain Link 2 or higher
    M("chain_insight", "quick", "after_resolve_chain_draw", "Phản Đòn Trí Tuệ", "Counter Insight",
      CL2_VI + "rút {v} lá.", CL2_EN + "draw {v} card(s).", [(1, "A")], ["draws"]),
    M("chain_renewal", "quick", "after_resolve_chain_recover", "Nối Chuỗi Hồi Phục", "Chain Renewal",
      CL2_VI + "hồi {v} LP.", CL2_EN + "gain {v} LP.", [(800, "C"), (1500, "B")]),
    M("chain_burn", "quick", "after_resolve_chain_damage", "Nối Chuỗi Thiêu Đốt", "Chain Burn",
      CL2_VI + "gây {v} sát thương cho đối thủ.", CL2_EN + "inflict {v} damage to your opponent.",
      [(500, "C"), (1000, "B")]),
    M("chain_break", "quick", "after_resolve_chain_destroy_random", "Nối Chuỗi Phá Hủy", "Chain Break",
      CL2_VI + "phá hủy ngẫu nhiên 1 lá trên sân của đối thủ.", CL2_EN + "destroy a random card your opponent controls.",
      [(1, "A")]),
    M("chain_harass", "quick", "after_resolve_chain_random_discard", "Nối Chuỗi Quấy Nhiễu", "Chain Harass",
      CL2_VI + "đối thủ bỏ ngẫu nhiên {v} lá trên tay.", CL2_EN + "your opponent discards {v} random card(s).",
      [(1, "A")]),
    # Continuous Spells/Traps
    M("aura", "continuous", "field_all_atk", "Hào Quang", "Aura",
      "Khi lá này mặt ngửa trên sân: mọi quái của bạn được +{v} ATK.",
      "While this card is face-up: monsters you control gain {v} ATK.", [(300, "B"), (500, "A")]),
    M("aegis", "continuous", "field_all_def", "Lá Chắn Thánh", "Aegis",
      "Khi lá này mặt ngửa trên sân: mọi quái của bạn được +{v} DEF.",
      "While this card is face-up: monsters you control gain {v} DEF.", [(300, "C"), (500, "B")]),
    M("sentinel", "continuous", "field_opp_atk_down", "Lính Gác", "Sentinel",
      "Khi lá này mặt ngửa trên sân: quái của đối thủ mất {v} ATK.",
      "While this card is face-up: monsters your opponent controls lose {v} ATK.", [(200, "B"), (400, "A")]),
    M("tithe", "continuous", "standby_damage", "Thu Thuế", "Tithe",
      "Mỗi Pha Chuẩn Bị của bạn, nếu lá này mặt ngửa: đối thủ mất {v}% LP lúc vào trận của họ.",
      "During each of your Standby Phases, if this card is face-up: your opponent takes damage equal to {v}% of their starting LP.",
      [(3, "C"), (5, "B")]),
    M("library", "continuous", "end_phase_draw_if_empty", "Thư Viện", "Library",
      "Mỗi Pha Kết Thúc của bạn, nếu lá này mặt ngửa và bạn không còn lá nào trên tay: rút 1 lá.",
      "During each of your End Phases, if this card is face-up and you have no cards in your hand: draw 1 card.",
      [(1, "A")]),
    # Field Spells
    M("homeland", "field", "field_all_atk_def", "Đất Mẹ", "Homeland",
      "Khi lá này mặt ngửa trên sân: mọi quái của bạn được +{v} ATK và DEF.",
      "While this card is face-up: monsters you control gain {v} ATK and DEF.", [(200, "B"), (400, "A")]),
    # Equip Spells
    M("keen_edge", "equip", "equip_pierce", "Lưỡi Bén", "Keen Edge",
      "Quái được trang bị lá này gây sát thương xuyên thủ.",
      "The equipped monster inflicts piercing battle damage.", [(1, "B")]),
    M("guard_plate", "equip", "equip_def_bonus", "Giáp Hộ Thân", "Guard Plate",
      "Quái được trang bị lá này được thêm +{v} DEF.", "The equipped monster gains an additional {v} DEF.",
      [(300, "C"), (500, "B")]),
    M("blood_blade", "equip", "equip_battle_damage_recover", "Huyết Kiếm", "Blood Blade",
      "Khi quái được trang bị lá này gây sát thương chiến đấu cho đối thủ: hồi {v} LP.",
      "When the equipped monster inflicts battle damage to your opponent: gain {v} LP.",
      [(500, "C"), (1000, "B")]),
    M("twin_blades", "equip", "equip_extra_attack", "Song Kiếm", "Twin Blades",
      "Quái được trang bị lá này có thể tấn công 2 lần mỗi Pha Chiến Đấu.",
      "The equipped monster can make a second attack during each Battle Phase.", [(1, "S")]),
]

DEBUFFS_MORE = [
    M("cowardly", "monster", "cannot_attack_stronger", "Hèn Nhát", "Cowardly",
      "Lá này không thể tấn công quái mặt ngửa có ATK cao hơn hoặc bằng nó.",
      "This card cannot attack a face-up monster whose ATK is equal to or higher than its own.", [(1, "C")]),
    M("reckless", "monster", "double_battle_damage_taken", "Liều Lĩnh", "Reckless",
      "Sát thương chiến đấu bạn nhận từ các trận có lá này bị nhân đôi.",
      "Battle damage you take from battles involving this card is doubled.", [(1, "B")]),
    M("toll", "monster", "on_summon_self_damage", "Cái Giá", "Toll",
      "Khi lá này được triệu hồi thành công: bạn mất {v} LP.", "When this card is Summoned: you lose {v} LP.",
      [(300, "C"), (600, "B")]),
    M("turncoat", "monster", "on_battle_destroyed_opp_draw", "Phản Bội", "Turncoat",
      "Khi lá này bị phá hủy trong chiến đấu: đối thủ rút 1 lá.",
      "When this card is destroyed by battle: your opponent draws 1 card.", [(1, "B")]),
    M("decay", "monster", "standby_self_atk_down", "Mục Rữa", "Decay",
      "Mỗi Pha Chuẩn Bị của bạn, nếu lá này mặt ngửa: nó mất {v} ATK.",
      "During each of your Standby Phases, if this card is face-up: it loses {v} ATK.",
      [(200, "C"), (300, "B")], ["atk_unknown"]),
    M("frozen", "monster", "cannot_change_position", "Đông Cứng", "Frozen",
      "Bạn không thể tự đổi thế trận của lá này, cũng không thể Triệu hồi Lật nó.", "You cannot change this card's battle position yourself, nor Flip Summon it.", [(1, "C")]),
    M("leak", "spelltrap", "after_resolve_opp_draw", "Rò Rỉ", "Leak",
      "Sau khi lá này giải quyết xong: đối thủ rút {v} lá.", "After this card resolves: your opponent draws {v} card(s).",
      [(1, "B")]),
    M("tremor", "spelltrap", "after_resolve_self_random_atk_down", "Chấn Động", "Tremor",
      "Sau khi lá này giải quyết xong: 1 quái mặt ngửa ngẫu nhiên của bạn mất {v} ATK đến hết lượt.",
      "After this card resolves: a random face-up monster you control loses {v} ATK until the end of this turn.",
      [(500, "C"), (1000, "B")]),
    M("attrition", "spelltrap", "after_resolve_mill_self", "Hao Mòn", "Attrition",
      "Sau khi lá này giải quyết xong: đưa {v} lá trên cùng Deck của bạn vào Mộ.",
      "After this card resolves: send the top {v} card(s) of your Deck to the Graveyard.", [(1, "C"), (2, "B")]),
    M("unstable", "persistent", "standby_self_damage", "Bất Ổn", "Unstable",
      "Mỗi Pha Chuẩn Bị của bạn, nếu lá này mặt ngửa: bạn mất {v} LP.",
      "During each of your Standby Phases, if this card is face-up: you lose {v} LP.", [(200, "C"), (400, "B")]),
    M("windfall", "spelltrap", "on_destroyed_by_opp_opp_draw", "Món Quà", "Windfall",
      "Nếu lá này bị phá hủy bởi hiệu ứng của đối thủ: đối thủ rút 1 lá.",
      "If this card is destroyed by your opponent's card effect: your opponent draws 1 card.", [(1, "B")]),
]

# ---------------- third wave ----------------
C_B_A = lambda c, b, a: [(c, "C"), (b, "B"), (a, "A")]

MODIFIERS_EXTRA = [
    # monsters: attack that depends on the board
    M("lone_wolf", "monster", "atk_if_alone", "Độc Hành", "Lone Wolf",
      "Khi đây là quái duy nhất của bạn: +{v} ATK.", "While this is your only monster: +{v} ATK.",
      C_B_A(400, 700, 1000), ["atk_unknown"]),
    M("pack", "monster", "atk_per_other_monster", "Bầy Đàn", "Pack Hunter",
      "+{v} ATK cho mỗi quái khác bạn điều khiển.", "+{v} ATK for each other monster you control.",
      C_B_A(100, 200, 300), ["atk_unknown"]),
    M("grave_power", "monster", "atk_per_grave_monster", "Oán Khí", "Grave Strength",
      "+{v} ATK cho mỗi quái trong Mộ của bạn.", "+{v} ATK for each monster in your Graveyard.",
      C_B_A(50, 100, 150), ["atk_unknown"]),
    M("hand_power", "monster", "atk_per_hand_card", "Mưu Lược", "Tactician",
      "+{v} ATK cho mỗi lá bạn đang cầm.", "+{v} ATK for each card in your hand.",
      C_B_A(100, 150, 200), ["atk_unknown"]),
    M("desperate", "monster", "atk_when_lp_behind", "Tuyệt Cảnh", "Cornered",
      "Khi LP của bạn thấp hơn đối thủ: +{v} ATK.", "While your LP are lower than your opponent's: +{v} ATK.",
      C_B_A(500, 800, 1200), ["atk_unknown"]),
    M("dominance", "monster", "atk_when_lp_ahead", "Thừa Thắng", "Momentum",
      "Khi LP của bạn cao hơn đối thủ: +{v} ATK.", "While your LP are higher than your opponent's: +{v} ATK.",
      C_B_A(300, 500, 800), ["atk_unknown"]),
    # monsters: battle
    M("giant_slayer", "monster", "atk_vs_stronger", "Diệt Khổng Lồ", "Giant Slayer",
      "Khi giao chiến với quái có ATK cao hơn ATK gốc của lá này: +{v} ATK trong trận đánh đó.",
      "While battling a monster whose ATK is higher than this card's original ATK: +{v} ATK in the Damage Step.",
      C_B_A(800, 1200, 1800), ["atk_unknown"]),
    M("hunter", "monster", "atk_vs_defense", "Săn Mồi", "Prey Hunter",
      "Khi tấn công quái thế thủ: +{v} ATK trong trận đánh đó.",
      "When it attacks a Defense Position monster: +{v} ATK in the Damage Step.", [(500, "C"), (1000, "B")], ["atk_unknown"]),
    M("counter_stance", "monster", "atk_when_attacked", "Phản Công", "Counter Stance",
      "Khi bị tấn công: +{v} ATK trong trận đánh đó.", "When it is attacked: +{v} ATK in the Damage Step.",
      [(500, "C"), (800, "B")], ["atk_unknown"]),
    M("frost", "monster", "battling_monster_atk_down", "Giá Băng", "Frostbite",
      "Quái giao chiến với lá này mất {v} ATK trong trận đánh đó.",
      "A monster battling this card loses {v} ATK in the Damage Step.", C_B_A(400, 700, 1000)),
    M("venom", "monster", "atk_down_after_battle", "Nọc Độc", "Venom",
      "Quái giao chiến với lá này mà còn sống mất {v} ATK.",
      "A monster that survives a battle with this card loses {v} ATK.", [(500, "C"), (1000, "B")]),
    M("tempered", "monster", "def_up_after_battle", "Tôi Luyện", "Tempered",
      "Sau mỗi trận mà lá này còn sống: +{v} DEF.", "After each battle it survives: +{v} DEF.",
      [(300, "C"), (500, "B")], ["def_unknown"]),
    M("battle_hardened", "monster", "atk_up_on_battle_destroy", "Luyện Chiến", "Veteran Blade",
      "Mỗi lần phá hủy quái trong chiến đấu: +{v} ATK.", "Each time it destroys a monster by battle: +{v} ATK.",
      [(300, "C"), (500, "B")], ["atk_unknown"]),
    M("growth", "monster", "standby_self_atk_up", "Trưởng Thành", "Growth",
      "Mỗi Pha Chuẩn Bị của bạn, nếu lá này mặt ngửa: +{v} ATK.",
      "During each of your Standby Phases, if this card is face-up: +{v} ATK.", [(200, "B"), (300, "A")], ["atk_unknown"]),
    M("flame_charge", "monster", "on_attack_damage", "Hỏa Công", "Flame Charge",
      "Khi lá này tuyên bố tấn công: gây {v} sát thương cho đối thủ.",
      "When this card declares an attack: inflict {v} damage to your opponent.", C_B_A(200, 400, 600)),
    M("zeal", "monster", "on_attack_recover", "Hào Hứng", "Zeal",
      "Khi lá này tuyên bố tấn công: hồi {v} LP.", "When this card declares an attack: gain {v} LP.",
      [(300, "C"), (600, "B")]),
    M("gnaw", "monster", "on_battle_damage_mill", "Gặm Nhấm", "Gnawing",
      "Khi gây sát thương chiến đấu: đưa {v} lá trên cùng Deck của đối thủ vào Mộ.",
      "When it inflicts battle damage: send the top {v} cards of your opponent's Deck to the Graveyard.",
      [(2, "C"), (4, "B")]),
    M("pickpocket", "monster", "on_battle_damage_discard", "Móc Túi", "Pickpocket",
      "Khi gây sát thương chiến đấu: đối thủ bỏ ngẫu nhiên 1 lá trên tay.",
      "When it inflicts battle damage: your opponent discards 1 random card.", [(1, "A")]),
    M("plunder", "monster", "on_battle_damage_draw", "Cướp Bóc", "Plunder",
      "Khi gây sát thương chiến đấu: rút 1 lá.", "When it inflicts battle damage: draw 1 card.", [(1, "S")], ["exodia"]),
    M("sunder", "monster", "on_battle_damage_destroy_st", "Phá Ấn", "Sunder",
      "Khi gây sát thương chiến đấu: phá hủy ngẫu nhiên 1 lá Phép/Bẫy của đối thủ.",
      "When it inflicts battle damage: destroy a random Spell/Trap your opponent controls.", [(1, "A")]),
    M("flank", "monster", "direct_attack_if_crowded", "Vòng Sau", "Flanking",
      "Khi đối thủ có từ 2 quái: lá này có thể tấn công trực tiếp.",
      "While your opponent controls 2 or more monsters, this card can attack directly.", [(1, "B")]),
    M("overrun", "monster", "attack_all", "Càn Quét", "Overrun",
      "Lá này có thể tấn công mỗi quái của đối thủ 1 lần.", "This card can attack each of your opponent's monsters once.",
      [(1, "S")]),
    # monsters: protection
    M("bodyguard", "monster", "cannot_be_attacked_if_not_alone", "Ẩn Nấp", "In the Shadows",
      "Khi lá này mặt ngửa và bạn có quái khác: đối thủ không thể tấn công nó.",
      "While this card is face-up and you control another monster, your opponent cannot attack it.", [(1, "B")]),
    M("veil", "monster", "cannot_be_targeted", "Ẩn Thân", "Veil",
      "Khi lá này mặt ngửa: đối thủ không thể chọn nó làm mục tiêu của hiệu ứng.",
      "While this card is face-up, your opponent cannot target it with card effects.", [(1, "A")]),
    M("spell_ward", "monster", "immune_opp_spells", "Kháng Phép", "Spell Ward",
      "Khi mặt ngửa, lá này không chịu ảnh hưởng bởi Phép của đối thủ.",
      "While face-up, this card is unaffected by your opponent's Spell effects.",
      [(1, "S")]),
    # monsters: leaving the field
    M("returner", "monster", "on_battle_destroyed_return", "Trở Về", "Returner",
      "Khi lá này bị phá hủy trong chiến đấu: lấy lại nó từ Mộ lên tay (mỗi lượt 1 lần).",
      "When this card is destroyed by battle: return it from the Graveyard to your hand (once per turn).",
      [(1, "A")], ["exodia", "special_summon_only"]),
    M("last_gasp", "monster", "on_destroyed_damage", "Trăn Trối", "Last Gasp",
      "Khi lá này bị phá hủy trên sân: gây {v} sát thương cho đối thủ.",
      "When this card is destroyed on the field: inflict {v} damage to your opponent.", C_B_A(400, 800, 1200)),
    M("last_prayer", "monster", "on_destroyed_recover", "Di Nguyện", "Last Prayer",
      "Khi lá này bị phá hủy trên sân: hồi {v} LP.", "When this card is destroyed on the field: gain {v} LP.",
      [(600, "C"), (1200, "B")]),
    M("avenger", "monster", "on_destroyed_destroy_random", "Phục Hận", "Avenger",
      "Khi lá này bị phá hủy trên sân: phá hủy ngẫu nhiên 1 quái của đối thủ.",
      "When this card is destroyed on the field: destroy a random monster your opponent controls.", [(1, "A")]),
    M("torch", "monster", "on_destroyed_buff_ally", "Truyền Lửa", "Passing the Torch",
      "Khi lá này bị phá hủy trên sân: 1 quái mặt ngửa ngẫu nhiên của bạn được +{v} ATK.",
      "When this card is destroyed on the field: a random face-up monster you control gains {v} ATK.",
      [(300, "C"), (600, "B")]),
    M("rally_cry", "monster", "on_battle_destroyed_search", "Gọi Đàn", "Rallying Cry",
      "Khi lá này bị phá hủy trong chiến đấu: thêm ngẫu nhiên 1 quái cấp 4 trở xuống từ Deck lên tay.",
      "When this card is destroyed by battle: add a random Level 4 or lower monster from your Deck to your hand.",
      [(1, "B")], ["exodia"]),
    M("scout", "monster", "on_summon_draw", "Trinh Sát", "Scout",
      "Khi lá này được triệu hồi thành công: rút 1 lá.", "When this card is Summoned: draw 1 card.", [(1, "S")], ["exodia"]),
    # Level 5+ monsters that are Tributed for
    M("regal", "tribute_monster", "on_tribute_summon_damage", "Vương Giả", "Regal Entrance",
      "Khi lá này được triệu hồi bằng hiến tế: gây {v} sát thương cho đối thủ.",
      "When this card is Tribute Summoned: inflict {v} damage to your opponent.", [(600, "C"), (1200, "B")]),
    M("descent", "tribute_monster", "on_tribute_summon_destroy", "Giáng Thế", "Descent",
      "Khi lá này được triệu hồi bằng hiến tế: phá hủy ngẫu nhiên 1 lá trên sân của đối thủ.",
      "When this card is Tribute Summoned: destroy a random card your opponent controls.", [(1, "A")]),
    M("enthrone", "tribute_monster", "on_tribute_summon_draw", "Đăng Cơ", "Coronation",
      "Khi lá này được triệu hồi bằng hiến tế: rút {v} lá.", "When this card is Tribute Summoned: draw {v} card(s).",
      [(1, "B"), (2, "A")], ["exodia"]),
    # Flip / Normal / Fusion / Ritual / Spirit
    M("flip_burn", "flip_monster", "on_flip_damage", "Lật Hỏa Ngục", "Flip Inferno",
      "Khi lá này được lật mặt ngửa: gây {v} sát thương cho đối thủ.",
      "When this card is flipped face-up: inflict {v} damage to your opponent.", [(800, "C"), (1500, "B")]),
    M("flip_bounce", "flip_monster", "on_flip_bounce", "Lật Cuốn Gió", "Flip Gale",
      "Khi lá này được lật mặt ngửa: trả ngẫu nhiên 1 quái của đối thủ về tay.",
      "When this card is flipped face-up: return a random monster your opponent controls to the hand.", [(1, "B")]),
    M("flip_salvage", "flip_monster", "on_flip_salvage_spell", "Lật Ký Ức", "Flip Memory",
      "Khi lá này được lật mặt ngửa: thêm ngẫu nhiên 1 lá Phép từ Mộ của bạn lên tay.",
      "When this card is flipped face-up: add a random Spell from your Graveyard to your hand.", [(1, "B")]),
    M("recruit", "normal_monster", "on_summon_search_normal", "Chiêu Mộ", "Recruiter",
      "Khi lá này được triệu hồi thành công: thêm ngẫu nhiên 1 quái Normal cấp 4 trở xuống từ Deck lên tay.",
      "When this card is Summoned: add a random Level 4 or lower Normal Monster from your Deck to your hand.",
      [(1, "B")], ["exodia"]),
    M("purity", "normal_monster", "atk_without_effect_monsters", "Thuần Khiết", "Purity",
      "Khi bạn không có quái Hiệu ứng mặt ngửa: +{v} ATK.",
      "While you control no face-up Effect Monster: +{v} ATK.", C_B_A(400, 700, 1000), ["atk_unknown"]),
    M("fusion_heal", "fusion_monster", "on_fusion_summon_recover", "Hợp Thể Hồi Sinh", "Fusion Renewal",
      "Khi lá này được Triệu Hồi Dung Hợp: hồi {v} LP.", "When this card is Fusion Summoned: gain {v} LP.",
      [(1000, "C"), (2000, "B")]),
    M("fusion_ruin", "fusion_monster", "on_fusion_summon_destroy", "Hợp Thể Hủy Diệt", "Fusion Ruin",
      "Khi lá này được Triệu Hồi Dung Hợp: phá hủy ngẫu nhiên 1 lá trên sân của đối thủ.",
      "When this card is Fusion Summoned: destroy a random card your opponent controls.", [(1, "A")]),
    M("ritual_burst", "ritual_monster", "on_ritual_summon_damage", "Thánh Hỏa", "Sacred Fire",
      "Khi lá này được Triệu Hồi Nghi Lễ: gây {v} sát thương cho đối thủ.",
      "When this card is Ritual Summoned: inflict {v} damage to your opponent.", [(800, "C"), (1500, "B")]),
    M("ritual_ruin", "ritual_monster", "on_ritual_summon_destroy", "Thần Phạt", "Divine Punishment",
      "Khi lá này được Triệu Hồi Nghi Lễ: phá hủy ngẫu nhiên 1 quái của đối thủ.",
      "When this card is Ritual Summoned: destroy a random monster your opponent controls.", [(1, "A")]),
    M("spirit_flame", "spirit_monster", "on_return_hand_damage", "Dư Linh", "Lingering Spirit",
      "Khi lá này từ sân trở về tay: gây {v} sát thương cho đối thủ.",
      "When this card returns from the field to the hand: inflict {v} damage to your opponent.",
      [(500, "C"), (1000, "B")]),
    # Spells/Traps: after they resolve
    M("host_heal", "spelltrap", "after_resolve_recover_per_monster", "Hồi Quân", "Regroup",
      "Sau khi lá này giải quyết xong: hồi {v} LP cho mỗi quái bạn điều khiển.",
      "After this card resolves: gain {v} LP for each monster you control.", [(300, "C"), (600, "B")]),
    M("host_burn", "spelltrap", "after_resolve_damage_per_monster", "Hỏa Trận", "Fire Formation",
      "Sau khi lá này giải quyết xong: gây {v} sát thương cho mỗi quái đối thủ điều khiển.",
      "After this card resolves: inflict {v} damage for each monster your opponent controls.", [(300, "C"), (500, "B")]),
    M("hand_burn", "spelltrap", "after_resolve_damage_per_hand", "Thiêu Tay", "Hand Scorch",
      "Sau khi lá này giải quyết xong: gây {v} sát thương cho mỗi lá trên tay đối thủ.",
      "After this card resolves: inflict {v} damage for each card in your opponent's hand.", C_B_A(100, 200, 300)),
    M("fortify", "spelltrap", "after_resolve_all_def_boost", "Gia Cố", "Fortify",
      "Sau khi lá này giải quyết xong: mọi quái mặt ngửa của bạn được +{v} DEF đến hết lượt.",
      "After this card resolves: face-up monsters you control gain {v} DEF until the end of this turn.",
      [(500, "C"), (1000, "B")]),
    M("blade_gift", "spelltrap", "after_resolve_random_atk_up", "Ban Gươm", "Gift of Steel",
      "Sau khi lá này giải quyết xong: 1 quái mặt ngửa ngẫu nhiên của bạn được +{v} ATK vĩnh viễn.",
      "After this card resolves: a random face-up monster you control permanently gains {v} ATK.", C_B_A(300, 500, 800)),
    M("hex", "spelltrap", "after_resolve_random_opp_atk_loss", "Lời Nguyền", "Hex",
      "Sau khi lá này giải quyết xong: 1 quái mặt ngửa ngẫu nhiên của đối thủ mất {v} ATK vĩnh viễn.",
      "After this card resolves: a random face-up monster your opponent controls permanently loses {v} ATK.",
      C_B_A(300, 500, 800)),
    M("dread", "spelltrap", "after_resolve_all_opp_atk_down", "Khiếp Sợ", "Dread",
      "Sau khi lá này giải quyết xong: mọi quái mặt ngửa của đối thủ mất {v} ATK đến hết lượt.",
      "After this card resolves: face-up monsters your opponent controls lose {v} ATK until the end of this turn.",
      [(300, "B"), (600, "A")]),
    M("stagger", "spelltrap", "after_resolve_random_to_defense", "Hạ Thế", "Stagger",
      "Sau khi lá này giải quyết xong: chuyển ngẫu nhiên 1 quái thế công của đối thủ sang thế thủ.",
      "After this card resolves: change a random Attack Position monster of your opponent to Defense Position.",
      [(1, "C")]),
    M("recollect", "spelltrap", "after_resolve_salvage_spelltrap", "Hồi Ức", "Recollection",
      "Sau khi lá này giải quyết xong: thêm ngẫu nhiên 1 lá Phép/Bẫy khác từ Mộ của bạn lên tay.",
      "After this card resolves: add another random Spell/Trap from your Graveyard to your hand.", [(1, "A")],
      ["draws", "searches"]),
    M("summons_call", "spelltrap", "after_resolve_search_monster", "Hiệu Triệu", "Summons",
      "Sau khi lá này giải quyết xong: thêm ngẫu nhiên 1 quái cấp 4 trở xuống từ Deck lên tay.",
      "After this card resolves: add a random Level 4 or lower monster from your Deck to your hand.", [(1, "A")],
      ["draws", "searches"]),
    M("vanguard", "spelltrap", "after_resolve_extra_summon", "Tiên Phong", "Vanguard",
      "Sau khi lá này giải quyết xong: lượt này bạn được Triệu hồi Thường thêm 1 lần.",
      "After this card resolves: you can Normal Summon 1 extra time this turn.", [(1, "B")]),
    M("necro", "spelltrap", "after_resolve_revive_random", "Gọi Hồn", "Soul Call",
      "Sau khi lá này giải quyết xong: Triệu hồi Đặc biệt ngẫu nhiên 1 quái cấp 4 trở xuống từ Mộ của bạn ở thế thủ.",
      "After this card resolves: Special Summon a random Level 4 or lower monster from your Graveyard in Defense Position.",
      [(1, "A")]),
    M("siphon", "spelltrap", "after_resolve_drain", "Hút Sinh Lực", "Siphon",
      "Sau khi lá này giải quyết xong: gây {v} sát thương cho đối thủ và hồi {v} LP.",
      "After this card resolves: inflict {v} damage to your opponent and gain {v} LP.", [(300, "B"), (500, "A")]),
    M("fortune", "spelltrap", "after_resolve_coin_draw", "Vận May", "Fortune",
      "Sau khi lá này giải quyết xong: tung xu, ngửa thì rút {v} lá.",
      "After this card resolves: toss a coin; on heads draw {v} card(s).", [(1, "B"), (2, "A")], ["draws"]),
    M("dice_burn", "spelltrap", "after_resolve_dice_damage", "Xúc Xắc Lửa", "Fire Dice",
      "Sau khi lá này giải quyết xong: tung xúc xắc, gây sát thương bằng {v} nhân số chấm.",
      "After this card resolves: roll a die and inflict {v} damage times the result.", [(100, "C"), (200, "B")]),
    M("disrupt", "spelltrap", "after_resolve_hand_to_decktop", "Đảo Tay", "Disrupt",
      "Sau khi lá này giải quyết xong: đối thủ đặt ngẫu nhiên 1 lá trên tay lên đầu Deck.",
      "After this card resolves: your opponent places 1 random card from their hand on top of their Deck.", [(1, "B")]),
    M("void", "spelltrap", "after_resolve_banish_decktop", "Hư Vô", "Void",
      "Sau khi lá này giải quyết xong: loại bỏ {v} lá trên cùng Deck của đối thủ.",
      "After this card resolves: banish the top {v} cards of your opponent's Deck.", [(2, "C"), (4, "B")]),
    M("reclaim", "spelltrap", "after_resolve_shuffle_grave", "Tái Chế", "Reclaim",
      "Sau khi lá này giải quyết xong: xáo ngẫu nhiên {v} lá từ Mộ của bạn trở lại Deck.",
      "After this card resolves: shuffle {v} random cards from your Graveyard into your Deck.", [(2, "C"), (4, "B")]),
    M("comeback", "spelltrap", "after_resolve_draw_if_behind", "Lật Kèo", "Comeback",
      "Sau khi lá này giải quyết xong: nếu LP của bạn thấp hơn đối thủ, rút {v} lá.",
      "After this card resolves: if your LP are lower than your opponent's, draw {v} card(s).", [(1, "B"), (2, "A")],
      ["draws"]),
    M("clamp", "spelltrap", "after_resolve_destroy_if_outnumbered", "Áp Chế", "Clamp Down",
      "Sau khi lá này giải quyết xong: nếu đối thủ nhiều quái hơn bạn, phá hủy ngẫu nhiên 1 quái của họ.",
      "After this card resolves: if your opponent controls more monsters than you, destroy a random one.", [(1, "B")]),
    M("empty_hand", "spelltrap", "after_resolve_draw_if_empty", "Dốc Túi", "Empty Hand",
      "Sau khi lá này giải quyết xong: nếu bạn không còn lá nào trên tay, rút {v} lá.",
      "After this card resolves: if you have no cards in your hand, draw {v} card(s).", [(1, "B"), (2, "A")], ["draws"]),
    # Quick-Play Spells and Traps
    M("chain_enfeeble", "quick", "after_resolve_chain_weaken", "Nối Chuỗi Suy Yếu", "Chain Enfeeble",
      CL2_VI + "mọi quái mặt ngửa của đối thủ mất {v} ATK đến hết lượt.",
      CL2_EN + "face-up monsters your opponent controls lose {v} ATK until the end of this turn.", [(500, "C"), (1000, "B")]),
    M("chain_salvage", "quick", "after_resolve_chain_salvage", "Nối Chuỗi Trục Vớt", "Chain Salvage",
      CL2_VI + "thêm ngẫu nhiên 1 quái từ Mộ của bạn lên tay.",
      CL2_EN + "add a random monster from your Graveyard to your hand.", [(1, "B")]),
    # cards that stay on the field
    M("watchtower", "continuous", "on_opp_summon_damage", "Tháp Canh", "Watchtower",
      "Khi lá này mặt ngửa trên sân: mỗi lần đối thủ Triệu hồi Thường hoặc Triệu hồi Lật, gây {v} sát thương cho họ.",
      "While this card is face-up: each time your opponent Normal or Flip Summons, inflict {v} damage.",
      [(300, "C"), (600, "B")]),
    M("toll_gate", "continuous", "on_opp_spsummon_damage", "Trạm Thu Phí", "Toll Gate",
      "Khi lá này mặt ngửa trên sân: mỗi lần đối thủ Triệu hồi Đặc biệt, gây {v} sát thương cho họ.",
      "While this card is face-up: each time your opponent Special Summons, inflict {v} damage.",
      [(500, "B"), (800, "A")]),
    M("thorn_field", "continuous", "on_opp_attack_damage", "Bãi Chông", "Thorn Field",
      "Khi lá này mặt ngửa trên sân: mỗi lần quái đối thủ tuyên bố tấn công, gây {v} sát thương cho họ.",
      "While this card is face-up: each time an opponent's monster declares an attack, inflict {v} damage.",
      [(300, "C"), (500, "B")]),
    M("war_drum", "continuous", "field_attacking_atk", "Trống Trận", "War Drums",
      "Khi lá này mặt ngửa trên sân: quái của bạn được +{v} ATK khi tấn công.",
      "While this card is face-up: your attacking monster gains {v} ATK.", [(400, "C"), (700, "B")]),
    M("grave_tax", "continuous", "on_opp_monster_to_grave_damage", "Thuế Mộ", "Grave Tax",
      "Khi lá này mặt ngửa trên sân: mỗi quái của đối thủ vào Mộ, gây {v} sát thương cho họ.",
      "While this card is face-up: inflict {v} damage for each opponent's monster sent to the Graveyard.",
      [(200, "B"), (400, "A")]),
    M("mana_well", "persistent", "on_spell_activation_recover", "Giếng Phép", "Mana Well",
      "Khi lá này mặt ngửa trên sân: mỗi lần bạn kích hoạt lá Phép khác, hồi {v} LP.",
      "While this card is face-up: gain {v} LP each time you activate another Spell card.", [(300, "C"), (500, "B")]),
    M("veiled", "persistent", "cannot_be_targeted", "Ẩn Trận", "Hidden Ward",
      "Khi lá này mặt ngửa: đối thủ không thể chọn nó làm mục tiêu của hiệu ứng.",
      "While this card is face-up, your opponent cannot target it with card effects.", [(1, "B")]),
    M("parting_gift", "persistent", "on_leave_field_draw", "Quà Chia Tay", "Parting Gift",
      "Khi lá này rời sân lúc đang mặt ngửa: rút 1 lá.", "When this face-up card leaves the field: draw 1 card.",
      [(1, "B")]),
    M("wasteland", "field", "field_opp_atk_def_down", "Hoang Mạc", "Wasteland",
      "Khi lá này mặt ngửa trên sân: quái của đối thủ mất {v} ATK và DEF.",
      "While this card is face-up: monsters your opponent controls lose {v} ATK and DEF.", [(200, "B"), (300, "A")]),
    M("fertile_land", "field", "on_my_summon_recover", "Đất Lành", "Fertile Land",
      "Khi lá này mặt ngửa trên sân: mỗi lần bạn Triệu hồi Thường, hồi {v} LP.",
      "While this card is face-up: gain {v} LP each time you Normal Summon.", [(300, "C"), (600, "B")]),
    # Equip Spells
    M("wind_wings", "equip", "equip_direct_reduced", "Cánh Gió", "Wind Wings",
      "Quái được trang bị có thể tấn công trực tiếp dù đối thủ có quái; khi đó sát thương chiến đấu gây ra là {v}%.",
      "The equipped monster can attack directly even while your opponent controls monsters; the battle damage it then inflicts is {v}%.",
      [(20, "C"), (35, "B"), (50, "A")]),
    M("charm", "equip", "equip_battle_indes", "Hộ Mệnh", "Charm",
      "Mỗi lượt 1 lần, quái được trang bị không bị phá hủy trong chiến đấu.",
      "Once per turn, the equipped monster cannot be destroyed by battle.", [(1, "A")]),
    M("war_trophy", "equip", "equip_battle_destroy_damage", "Chiến Công", "War Trophy",
      "Khi quái được trang bị phá hủy quái trong chiến đấu: gây {v} sát thương cho đối thủ.",
      "When the equipped monster destroys a monster by battle: inflict {v} damage to your opponent.",
      [(500, "C"), (1000, "B")]),
    M("harvest", "equip", "equip_battle_damage_draw", "Thu Hoạch", "Harvest",
      "Khi quái được trang bị gây sát thương chiến đấu cho đối thủ: rút 1 lá.",
      "When the equipped monster inflicts battle damage to your opponent: draw 1 card.", [(1, "S")]),
    # gold (2026-12-13): only the player has gold, so enemies never get these
    M("gold_atk", "monster", "atk_per_100_gold", "Lá Vàng", "Golden Card",
      "+{v} ATK cho mỗi 100 vàng bạn có lúc vào trận (tính tối đa 1.000 vàng).",
      "+{v} ATK for every 100 gold you hold when the duel starts (at most 1,000 gold counts).",
      [(60, "C"), (110, "B"), (170, "A"), (250, "S")], ["atk_unknown"], player_only=True),
    M("robber", "monster", "gold_on_battle_destroy", "Kẻ Cướp", "Robber",
      "Khi lá này phá hủy quái của đối thủ trong chiến đấu: nhận {v} vàng sau trận.",
      "When this card destroys an opponent's monster by battle: gain {v} gold after the duel.",
      [(15, "C"), (25, "B"), (40, "A"), (60, "S")], player_only=True),
    # defense and Spells/Traps (2026-12-13): DEF that matters (attack with it, turn it into ATK,
    # hold in Defense Position) and more ways for a Spell/Trap to pay off
    M("riposte", "monster", "attacker_atk_down_before_damage", "Phản Đòn", "Riposte",
      "Khi lá này bị tấn công: trước khi tính sát thương, quái tấn công mất {v} ATK vĩnh viễn.",
      "When this card is attacked: before damage calculation, the attacking monster loses {v} ATK permanently.",
      [(300, "C"), (600, "B")]),
    # the bot judges attacks by ATK, so enemies never get it
    M("shield_bash", "monster", "defense_attack", "Khiên Giáp", "Shield Bash",
      "Lá này có thể tấn công khi ở thế thủ mặt ngửa, dùng DEF để tính sát thương.",
      "This card can attack while in face-up Defense Position, using its DEF for damage calculation.",
      [(1, "B")], ["def_unknown"], player_only=True),
    M("bastion", "monster", "atk_from_def", "Thủ Hóa Công", "Bastion Strike",
      "+ATK bằng {v}% DEF của lá này.", "Gains ATK equal to {v}% of its DEF.",
      [(25, "B"), (40, "A")], ["atk_unknown", "def_unknown"]),
    M("stand_firm", "monster", "battle_indes_in_defense", "Đứng Vững", "Stand Firm",
      "Khi lá này ở thế thủ: không bị phá hủy trong chiến đấu.",
      "While this card is in Defense Position, it cannot be destroyed by battle.", [(1, "A")]),
    M("reuse", "spelltrap", "after_resolve_return_hand_once", "Dùng Lại", "Reuse",
      "Lần đầu mỗi trận lá này giải quyết xong: trả nó về tay thay vì đưa vào Mộ.",
      "The first time this card resolves in a duel: return it to your hand instead of sending it to the Graveyard.",
      [(1, "S")], ["draws", "searches", "stays_on_field"]),
    M("preset", "spelltrap", "set_from_deck_at_start", "Giăng Sẵn", "Pre-Set",
      "Đầu trận: nếu lá Bẫy này ở trong Deck, nó được úp lên sân.",
      "When the duel starts: if this Trap is in your Deck, it is Set on your field.", [(1, "A")], ["not_trap"]),
    M("plated", "spelltrap", "after_resolve_all_def_boost_long", "Bọc Thép", "Plating",
      "Sau khi lá này giải quyết xong: mọi quái mặt ngửa của bạn được +{v} DEF đến hết lượt kế tiếp.",
      "After this card resolves: face-up monsters you control gain {v} DEF until the end of the next turn.",
      [(400, "C"), (700, "B")]),
    M("stealth", "spelltrap", "set_indes_effect", "Tàng Hình", "Camouflage",
      "Khi lá này đang úp trên sân: không bị phá hủy bởi hiệu ứng.",
      "While this card is Set on the field, it cannot be destroyed by card effects.", [(1, "B")]),
    M("unanswerable", "spelltrap", "opp_cannot_chain", "Không Thể Đáp Trả", "Unanswerable",
      "Đối thủ không thể kích hoạt lá bài hay hiệu ứng để đáp lại việc kích hoạt lá này.",
      "Your opponent cannot activate cards or effects in response to this card's activation.", [(1, "A")]),
]

DEBUFFS_EXTRA = [
    M("lonely", "monster", "atk_down_if_alone", "Nhớ Đàn", "Lonely",
      "Khi đây là quái duy nhất của bạn: −{v} ATK.", "While this is your only monster: −{v} ATK.",
      [(400, "C"), (700, "B")], ["atk_unknown"]),
    M("bleeder", "monster", "standby_self_damage", "Chảy Máu", "Bleeder",
      "Mỗi Pha Chuẩn Bị của bạn, nếu lá này mặt ngửa: bạn mất {v} LP.",
      "During each of your Standby Phases, if this card is face-up: you lose {v} LP.", [(200, "C"), (400, "B")]),
    M("hesitant", "monster", "atk_down_when_attacking", "Do Dự", "Hesitant",
      "Khi lá này tấn công: −{v} ATK trong trận đánh đó.", "When it attacks: −{v} ATK in the Damage Step.",
      [(300, "C"), (600, "B")], ["atk_unknown"]),
    M("herald", "monster", "on_summon_opp_recover", "Báo Tin", "Herald",
      "Khi lá này được triệu hồi thành công: đối thủ hồi {v} LP.", "When this card is Summoned: your opponent gains {v} LP.",
      [(500, "C"), (1000, "B")]),
    M("glass", "monster", "destroyed_after_battle", "Thủy Tinh", "Glass",
      "Sau khi giao chiến, lá này bị phá hủy.", "This card is destroyed after it battles.", [(1, "B")]),
    M("burden", "monster", "on_destroyed_self_discard", "Gánh Nặng", "Burden",
      "Khi lá này bị phá hủy trên sân: bạn bỏ ngẫu nhiên 1 lá trên tay.",
      "When this card is destroyed on the field: you discard 1 random card.", [(1, "B")]),
    M("sap", "spelltrap", "after_resolve_self_all_atk_down", "Rút Cạn", "Sap",
      "Sau khi lá này giải quyết xong: mọi quái mặt ngửa của bạn mất {v} ATK đến hết lượt.",
      "After this card resolves: face-up monsters you control lose {v} ATK until the end of this turn.",
      [(300, "C"), (600, "B")]),
    M("tribute_foe", "spelltrap", "after_resolve_opp_atk_up", "Biếu Địch", "Aid the Enemy",
      "Sau khi lá này giải quyết xong: 1 quái mặt ngửa ngẫu nhiên của đối thủ được +{v} ATK đến hết lượt.",
      "After this card resolves: a random face-up monster your opponent controls gains {v} ATK until the end of this turn.",
      [(500, "C"), (1000, "B")]),
    M("fade", "spelltrap", "after_resolve_banish_self", "Tan Biến", "Fade Away",
      "Sau khi giải quyết xong, lá này bị loại bỏ thay vì vào Mộ.",
      "After this card resolves, it is banished instead of going to the Graveyard.", [(1, "C")], ["stays_on_field"]),
    M("rust", "persistent", "field_self_atk_down", "Rỉ Sét", "Rust",
      "Khi lá này mặt ngửa trên sân: quái của bạn mất {v} ATK.", "While this card is face-up: your monsters lose {v} ATK.",
      [(200, "C"), (300, "B")]),
]
MODIFIERS_MORE += MODIFIERS_EXTRA
DEBUFFS_MORE += DEBUFFS_EXTRA

MODIFIERS += MODIFIERS_MORE
DEBUFFS += DEBUFFS_MORE
for _m in MODIFIERS:
    _m.setdefault("kind", "buff")
for _m in DEBUFFS:
    _m["kind"] = "debuff"
MODIFIERS += DEBUFFS

# ---------------------------------------------------------------------
# Effect amplifiers (2026-12-21): only for cards whose own effect already does the thing (tag fx_*).
# Lua: J.AMP in engine/journey/journey_mods.lua measures what the effect really did and adds the bonus.
# ---------------------------------------------------------------------
def AMP(id, nv, ne, tv, te, levels, req, exclude=(), group="any"):
    return M(id, group, "amp_" + id, nv, ne, tv, te, levels, exclude, require=list(req), no_grant=True, kind="buff")

MODIFIERS_AMP = [
    AMP("fx_draw", "Bội Thu", "Bountiful Draw",
        "Nếu hiệu ứng của lá này khiến bạn rút bài: rút thêm {v} lá.",
        "If this card's effect makes you draw: draw {v} more.", [(1, "B"), (2, "A")], ["fx_draw"]),
    AMP("fx_select", "Chọn Lọc", "Selective Draw",
        "Nếu hiệu ứng của lá này khiến bạn rút bài: rút thêm 1 lá, rồi đặt 1 lá trên tay xuống đáy Deck.",
        "If this card's effect makes you draw: draw 1 more, then put 1 card from your hand on the bottom of your Deck.",
        [(1, "C")], ["fx_draw"]),
    AMP("fx_discard", "Ép Bỏ", "Forced Discard",
        "Nếu hiệu ứng của lá này khiến đối thủ bỏ bài: họ bỏ ngẫu nhiên thêm {v} lá trên tay.",
        "If this card's effect makes your opponent discard: they discard {v} more random card(s) from their hand.",
        [(1, "B"), (2, "A")], ["fx_opp_discard"]),
    AMP("fx_search", "Tìm Kỹ", "Thorough Search",
        "Nếu hiệu ứng của lá này thêm lá từ Deck của bạn lên tay: thêm ngẫu nhiên {v} lá cùng loại (quái/Phép/Bẫy) từ Deck lên tay.",
        "If this card's effect adds a card from your Deck to your hand: add {v} more random card(s) of the same kind (monster/Spell/Trap) from your Deck.",
        [(1, "B"), (2, "A")], ["fx_search"]),
    AMP("fx_salvage", "Hồi Kho", "Deep Salvage",
        "Nếu hiệu ứng của lá này thêm lá từ Mộ của bạn lên tay: thêm ngẫu nhiên {v} lá cùng loại (quái/Phép/Bẫy) từ Mộ lên tay.",
        "If this card's effect adds a card from your Graveyard to your hand: add {v} more random card(s) of the same kind from your Graveyard.",
        [(1, "B"), (2, "A")], ["fx_grave_to_hand"]),
    AMP("fx_burn", "Bùng Cháy", "Blaze",
        "Nếu hiệu ứng của lá này gây sát thương cho đối thủ: gây thêm {v}% lượng sát thương đó.",
        "If this card's effect inflicts damage to your opponent: inflict {v}% more of that damage.",
        [(25, "C"), (50, "B"), (100, "A")], ["fx_damage"]),
    AMP("fx_heal", "Hồi Dồi Dào", "Abundant Recovery",
        "Nếu hiệu ứng của lá này giúp bạn hồi LP: hồi thêm {v}% lượng LP đó.",
        "If this card's effect makes you gain LP: gain {v}% more of that LP.",
        [(25, "C"), (50, "B"), (100, "A")], ["fx_recover"]),
    AMP("fx_leech", "Hút Ngược", "Leech",
        "Nếu hiệu ứng của lá này gây sát thương cho đối thủ: bạn hồi LP bằng {v}% lượng sát thương đó.",
        "If this card's effect inflicts damage to your opponent: you gain LP equal to {v}% of that damage.",
        [(50, "B")], ["fx_damage"]),
    AMP("fx_sweep", "Quét Sạch", "Clean Sweep",
        "Nếu hiệu ứng của lá này phá hủy bài của đối thủ: phá hủy ngẫu nhiên thêm {v} lá trên sân của họ.",
        "If this card's effect destroys your opponent's cards: destroy {v} more random card(s) your opponent controls.",
        [(1, "B"), (2, "A")], ["fx_destroy"]),
    AMP("fx_ashes", "Tro Tàn", "Ashes",
        "Nếu hiệu ứng của lá này phá hủy quái của đối thủ: họ mất LP bằng {v}% tổng ATK của các quái đó.",
        "If this card's effect destroys your opponent's monsters: they lose LP equal to {v}% of those monsters' total ATK.",
        [(25, "B"), (50, "A")], ["fx_destroy"]),
    AMP("fx_void", "Hư Vô", "Oblivion",
        "Nếu hiệu ứng của lá này loại bỏ bài của đối thủ: loại bỏ ngẫu nhiên thêm 1 lá trên sân của họ.",
        "If this card's effect banishes your opponent's cards: banish 1 more random card your opponent controls.",
        [(1, "A")], ["fx_banish"]),
    AMP("fx_homeward", "Hồi Hương", "Homecoming",
        "Nếu hiệu ứng của lá này trả lá của đối thủ về tay: trả ngẫu nhiên thêm {v} lá trên sân của họ về tay.",
        "If this card's effect returns your opponent's cards to the hand: return {v} more random card(s) your opponent controls to the hand.",
        [(1, "B"), (2, "A")], ["fx_bounce"]),
    AMP("fx_lockdown", "Rút Nước", "Drained Away",
        "Nếu hiệu ứng của lá này trả lá của đối thủ về tay: các lá đó không thể Triệu hồi, úp hay đặt cho đến hết lượt kế của đối thủ.",
        "If this card's effect returns your opponent's cards to the hand: those cards cannot be Summoned or Set until the end of your opponent's next turn.",
        [(1, "B")], ["fx_bounce"]),
    AMP("fx_revive_power", "Hồi Sinh Mạnh", "Empowered Revival",
        "Nếu hiệu ứng của lá này Triệu hồi Đặc biệt quái từ Mộ: các quái đó được +{v} ATK vĩnh viễn.",
        "If this card's effect Special Summons monsters from the Graveyard: they gain {v} ATK permanently.",
        [(200, "C"), (400, "B"), (600, "A")], ["fx_revive"]),
    AMP("fx_double_summon", "Triệu Hồi Kép", "Double Summon",
        "Nếu hiệu ứng của lá này Triệu hồi Đặc biệt quái: Triệu hồi Đặc biệt thêm ngẫu nhiên 1 quái cấp 4 trở xuống từ Deck của bạn.",
        "If this card's effect Special Summons monsters: also Special Summon 1 random Level 4 or lower monster from your Deck.",
        [(1, "A")], ["fx_sspecial"]),
    AMP("fx_boost", "Cường Hóa", "Empower",
        "Nếu hiệu ứng của lá này tăng ATK/DEF quái của bạn: tăng thêm {v}% lượng đó đến hết lượt.",
        "If this card's effect raises your monsters' ATK/DEF: raise it by {v}% more until the end of this turn.",
        [(25, "C"), (50, "B"), (100, "A")], ["fx_atk_up"], ["stays_on_field"]),
    AMP("fx_weaken", "Suy Yếu Sâu", "Deep Weakness",
        "Nếu hiệu ứng của lá này làm quái của đối thủ mất ATK/DEF: họ mất thêm {v}% lượng đó đến hết lượt.",
        "If this card's effect lowers your opponent's monsters' ATK/DEF: they lose {v}% more until the end of this turn.",
        [(25, "C"), (50, "B"), (100, "A")], ["fx_atk_down"], ["stays_on_field"]),
    AMP("fx_flip_def", "Đổi Thế", "Forced Stance",
        "Nếu hiệu ứng của lá này đổi thế trận quái của đối thủ: 1 quái mặt ngửa tấn công khác của họ ngẫu nhiên chuyển sang thế thủ.",
        "If this card's effect changes the battle position of your opponent's monsters: another random face-up Attack Position monster they control is changed to Defense Position.",
        [(1, "B")], ["fx_position"], ["stays_on_field"]),
    AMP("fx_counter_draw", "Chống Vô Hiệu", "Counter Draw",
        "Nếu hiệu ứng của lá này vô hiệu hóa thành công: rút {v} lá.",
        "If this card's effect successfully negates: draw {v} card.",
        [(1, "B")], ["fx_negate"]),
    AMP("fx_retort", "Phản Kích", "Counterstrike",
        "Nếu hiệu ứng của lá này phá hủy bài của đối thủ hoặc vô hiệu hóa thành công: đối thủ mất {v} LP.",
        "If this card's effect destroys your opponent's cards or successfully negates: your opponent loses {v} LP.",
        [(500, "B"), (1000, "A")], ["fx_destroy", "fx_negate"], [], "quick"),
]
MODIFIERS += MODIFIERS_AMP


# =====================================================================
# v1.22 (2026-12-23): modifiers that grow for the whole run (no limit), change a rule, feed on other
# modifiers or have a price. "grow": what the collected total (ModInst.n, {n} in the text) is.
# =====================================================================
def GROW(id, group, impl, nv, ne, tv, te, levels, exclude=(), what="atk", **kw):
    unit = {"atk": "+{n} ATK", "both": "+{n} ATK/DEF", "value": "{n}"}[what]
    return M(id, group, impl, nv, ne, tv + f" (đã tích: {unit})", te + f" (so far: {unit})", levels, exclude,
             grow=what, player_only=True, no_grant=True, **kw)


MODIFIERS_V122 = [
    # ---- growing for the whole run
    GROW("devour", "monster", "grow_on_kill", "Nuốt Chửng", "Devour",
         "Mỗi khi lá này phá hủy quái trong chiến đấu: +{v} ATK mãi mãi, giữ qua mọi trận.",
         "Each time this card destroys a monster by battle: {v} more ATK for good, kept in every later duel.",
         [(100, "C"), (200, "B"), (350, "A"), (600, "S")], ["atk_unknown"]),
    GROW("soul_eater", "monster", "grow_on_kill_percent", "Hấp Thụ", "Soul Eater",
         "Mỗi khi lá này phá hủy quái trong chiến đấu: hút {v}% ATK của quái đó mãi mãi.",
         "Each time this card destroys a monster by battle: it absorbs {v}% of that monster's ATK for good.",
         [(8, "B"), (15, "A"), (24, "S")], ["atk_unknown"]),
    GROW("ascend", "monster", "grow_on_summon", "Thăng Tiến", "Ascend",
         "Mỗi khi lá này được triệu hồi thành công: +{v} ATK mãi mãi.",
         "Each time this card is Summoned: {v} more ATK for good.",
         [(100, "C"), (200, "B"), (350, "A")], ["atk_unknown"]),
    GROW("blood_memory", "monster", "grow_on_destroyed", "Nhớ Thù", "Blood Memory",
         "Mỗi khi lá này bị phá hủy trên sân: +{v} ATK mãi mãi.",
         "Each time this card is destroyed on the field: {v} more ATK for good.",
         [(160, "C"), (300, "B"), (520, "A")], ["atk_unknown"]),
    GROW("bloodlust", "monster", "grow_on_damage", "Say Máu", "Bloodlust",
         "Mỗi khi lá này gây sát thương chiến đấu: nhận {v}% lượng đó thành ATK mãi mãi (mỗi lần tính tối đa {c} sát thương).",
         "Each time this card inflicts battle damage: {v}% of it becomes ATK for good (at most {c} damage counts each time).",
         [(8, "B"), (14, "A"), (22, "S")], ["atk_unknown"], cap=2500),
    GROW("veteran_path", "monster", "grow_on_win", "Lão Tướng", "Old Campaigner",
         "Mỗi trận bạn thắng: +{v} ATK và DEF mãi mãi, dù lá này có ra sân hay không.",
         "Every duel you win: {v} more ATK and DEF for good, whether this card was played or not.",
         [(60, "C"), (110, "B"), (180, "A")], ["atk_unknown", "def_unknown"], "both", on_win=True),
    GROW("endure", "monster", "grow_on_end_phase", "Kiên Trì", "Endurance",
         "Cuối lượt của bạn, nếu lá này mặt ngửa trên sân: +{v} ATK và DEF mãi mãi.",
         "At the end of your turn, if this card is face-up: {v} more ATK and DEF for good.",
         [(50, "C"), (100, "B"), (180, "A")], ["atk_unknown", "def_unknown"], "both"),
    GROW("attuned", "monster", "grow_on_spell", "Ngộ Đạo", "Attuned",
         "Khi lá này mặt ngửa: mỗi lá Phép bạn kích hoạt cho nó +{v} ATK mãi mãi.",
         "While this card is face-up: each Spell you activate gives it {v} more ATK for good.",
         [(50, "C"), (100, "B"), (180, "A")], ["atk_unknown"]),
    GROW("flip_growth", "flip_monster", "grow_on_flip", "Lật Trưởng Thành", "Growing Flip",
         "Mỗi khi lá này được lật mặt ngửa: +{v} ATK và DEF mãi mãi.",
         "Each time this card is flipped face-up: {v} more ATK and DEF for good.",
         [(150, "C"), (300, "B"), (500, "A")], ["atk_unknown", "def_unknown"], "both"),
    GROW("tribute_pride", "tribute_monster", "grow_on_tribute_summon", "Ngạo Nghễ", "Royal Pride",
         "Mỗi khi lá này được triệu hồi bằng hiến tế: +{v} ATK mãi mãi.",
         "Each time this card is Tribute Summoned: {v} more ATK for good.",
         [(200, "C"), (400, "B"), (700, "A")], ["atk_unknown"]),
    GROW("ember", "spelltrap", "grow_burn", "Than Hồng", "Ember",
         "Sau khi lá này giải quyết xong: gây {v} sát thương cộng lượng đã tích, rồi tích thêm {v} mãi mãi.",
         "After this card resolves: inflict {v} damage plus what it has collected, then it collects {v} more for good.",
         [(50, "C"), (90, "B"), (150, "A")], [], "value"),
    GROW("spring", "spelltrap", "grow_heal", "Mạch Nguồn", "Living Spring",
         "Sau khi lá này giải quyết xong: hồi {v} LP cộng lượng đã tích, rồi tích thêm {v} mãi mãi.",
         "After this card resolves: gain {v} LP plus what it has collected, then it collects {v} more for good.",
         [(90, "C"), (160, "B"), (260, "A")], [], "value"),
    M("master_smith", "spelltrap", "grow_other_monster", "Truyền Công", "Master Smith",
      "Sau khi lá này giải quyết xong: 1 quái mặt ngửa ngẫu nhiên của bạn được +{v} ATK mãi mãi, giữ qua mọi trận.",
      "After this card resolves: 1 random face-up monster you control gains {v} ATK for good, kept in every later duel.",
      [(100, "C"), (190, "B"), (330, "A")], [], player_only=True, no_grant=True),
    M("heirloom", "monster", "grow_heir", "Truyền Thừa", "Heirloom",
      "Khi lá này bị phá hủy trên sân: 1 quái ngẫu nhiên trên tay hoặc trong Deck của bạn nhận {v}% ATK của nó mãi mãi.",
      "When this card is destroyed on the field: 1 random monster in your hand or Deck gains {v}% of its ATK for good.",
      [(8, "B"), (15, "A"), (25, "S")], ["atk_unknown"], player_only=True, no_grant=True),
    GROW("quenched", "equip", "grow_equip", "Tôi Trong Máu", "Quenched in Blood",
         "Quái được trang bị được thêm ATK bằng lượng đã tích. Mỗi khi nó phá hủy quái trong chiến đấu: tích thêm {v} mãi mãi.",
         "The equipped monster gains ATK equal to what this card has collected. Each time it destroys a monster by battle: {v} more for good.",
         [(150, "C"), (300, "B"), (500, "A")], [], "value"),
    GROW("foundation", "persistent", "grow_aura", "Nền Móng", "Foundation",
         "Mọi quái của bạn được thêm ATK bằng lượng đã tích. Đầu lượt của bạn, nếu lá này mặt ngửa: tích thêm {v} mãi mãi.",
         "All your monsters gain ATK equal to what this card has collected. At the start of your turn, while it is face-up: {v} more for good.",
         [(30, "B"), (60, "A"), (100, "S")], ["equip"], "value"),
    # ---- strong, for a price
    M("blood_pact", "monster", "price_atk", "Huyết Thệ", "Blood Pact",
      "+{v} ATK. Đầu lượt của bạn, nếu lá này mặt ngửa: bạn mất 4% LP tối đa.",
      "{v} more ATK. At the start of your turn, while this card is face-up: you lose 4% of your max LP.",
      [(800, "C"), (1300, "B"), (2000, "A")], ["atk_unknown"], player_only=True),
    M("glass_blade", "monster", "price_glass", "Lưỡi Kiếm Thủy Tinh", "Glass Blade",
      "+{v}% ATK gốc. Cuối lượt nó tấn công, lá này bị phá hủy.",
      "{v}% more of its original ATK. At the end of a turn it attacked, this card is destroyed.",
      [(50, "C"), (90, "B"), (150, "A")], ["atk_unknown"]),
    M("soul_price", "spelltrap", "price_draw", "Bán Linh Hồn", "Sell Your Soul",
      "Sau khi lá này giải quyết xong: rút {v} lá và mất 5% LP tối đa cho mỗi lá.",
      "After this card resolves: draw {v} card(s) and lose 5% of your max LP for each.",
      [(1, "B"), (2, "A"), (3, "S")], ["draws"], player_only=True),
    M("gambler", "monster", "coin_atk", "Đánh Cược", "Gambler",
      "Khi lá này tấn công: tung xu. Ngửa: +{v}% ATK gốc trong trận đánh đó. Sấp: mất một nửa ATK.",
      "When this card attacks: toss a coin. Heads: {v}% more of its original ATK for that battle. Tails: it loses half its ATK.",
      [(100, "B"), (200, "A")], ["atk_unknown"]),
    # ---- new rules and combos
    M("double_cast", "spelltrap", "resolve_twice", "Vang Dội", "Double Cast",
      "Hiệu ứng của lá Phép/Bẫy này chạy 2 lần.",
      "The effect of this Spell/Trap is applied twice.",
      [(1, "S")], ["stays_on_field"], require=["fx_draw", "fx_damage", "fx_recover", "fx_search"], no_grant=True),
    M("echo", "spelltrap", "repeat_after", "Dư Âm", "Echo",
      "Mọi modify “sau khi giải quyết xong” khác trên lá này chạy thêm 1 lần.",
      "Every other “after this card resolves” modifier on this card runs once more.",
      [(1, "A")], ["stays_on_field"], no_grant=True),
    M("overload", "spelltrap", "damage_per_mod", "Quá Tải", "Overload",
      "Sau khi lá này giải quyết xong: gây {v} sát thương cho mỗi modify trên lá này.",
      "After this card resolves: inflict {v} damage for each modifier on this card.",
      [(150, "C"), (250, "B"), (400, "A")]),
    M("soul_link", "monster", "atk_per_mod", "Cộng Hưởng", "Resonance",
      "+{v} ATK cho mỗi modify trên các lá mặt ngửa của bạn trên sân.",
      "{v} more ATK for each modifier on the face-up cards you control.",
      [(100, "C"), (170, "B"), (280, "A"), (450, "S")], ["atk_unknown"]),
    M("snatch", "spelltrap", "steal_hand", "Thó Bài", "Sleight of Hand",
      "Sau khi lá này giải quyết xong: lấy ngẫu nhiên 1 lá trên tay đối thủ về tay bạn.",
      "After this card resolves: take 1 random card from your opponent's hand into yours.",
      [(1, "S")], ["draws", "searches"]),
    M("time_skip", "spelltrap", "skip_draw", "Nhảy Cóc", "Time Skip",
      "Sau khi lá này giải quyết xong: đối thủ bỏ qua Pha Rút Bài kế tiếp.",
      "After this card resolves: your opponent skips their next Draw Phase.",
      [(1, "A")]),
    M("twin_call", "monster", "summon_copy", "Phân Thân", "Twin Call",
      "Khi lá này được triệu hồi Thường: Triệu hồi Đặc biệt 1 bản sao không có modify của nó, với {v}% ATK in trên bài.",
      "When this card is Normal Summoned: Special Summon a copy of it without modifiers, with {v}% of the printed ATK.",
      [(40, "B"), (70, "A"), (100, "S")], ["atk_unknown", "special_summon_only", "exodia"], player_only=True),
    M("effortless", "tribute_monster", "no_tribute", "Miễn Lễ", "Effortless",
      "Có thể triệu hồi Thường lá này mà không cần hiến tế; khi đó ATK gốc của nó còn {v}%.",
      "You can Normal Summon this card without Tributes; its original ATK is then {v}%.",
      [(60, "B"), (80, "A"), (100, "S")], ["atk_unknown", "spirit"], player_only=True),
    M("phoenix", "monster", "return_next_turn", "Phượng Hoàng", "Phoenix",
      "Mỗi trận 1 lần: nếu lá này bị phá hủy trên sân, đầu lượt kế của bạn nó sống lại từ Mộ với thêm {v} ATK.",
      "Once per duel: if this card is destroyed on the field, it comes back from the Graveyard at the start of your next turn with {v} more ATK.",
      [(300, "B"), (800, "A"), (1500, "S")], ["exodia", "special_summon_only"]),
    M("chain_lightning", "monster", "kill_spreads", "Sét Lan", "Chain Lightning",
      "Khi lá này phá hủy quái trong chiến đấu: 1 quái mặt ngửa khác ngẫu nhiên của đối thủ mất ATK bằng {v}% ATK của lá này; nếu còn 0 thì bị phá hủy.",
      "When this card destroys a monster by battle: another random face-up monster of your opponent loses ATK equal to {v}% of this card's ATK; at 0 it is destroyed.",
      [(50, "B"), (100, "A")]),
]
for _m in MODIFIERS_V122:
    _m["kind"] = "buff"
MODIFIERS += MODIFIERS_V122

# =====================================================================
# v2.8.0 (2026-12-26): effects no other modifier has (engine/journey/journey_mods2.lua)
# =====================================================================
def AFTER_ST(vi, en):
    return "Sau khi lá này giải quyết xong: " + vi, "After this card resolves: " + en


MODIFIERS_V28 = [
    # ---- monsters
    M("momentum", "monster", "attack_streak", "Đà Tiến", "Momentum",
      "Mỗi lượt liên tiếp của bạn mà lá này tấn công: +{v} ATK. Bỏ một lượt không tấn công thì mất hết.",
      "{v} more ATK for each of your turns in a row in which this card attacked. Miss one turn and all of it is gone.",
      [(300, "C"), (500, "B"), (900, "A")], ["atk_unknown"]),
    M("mirage", "monster", "coin_negate_attack", "Ảo Ảnh", "Mirage",
      "Khi lá này bị tấn công: tung xu, ngửa thì đòn tấn công bị vô hiệu.",
      "When this card is attacked: toss a coin; on heads the attack is negated.", [(1, "B")]),
    M("rainbow", "monster", "atk_per_attribute", "Ngũ Sắc", "Prismatic",
      "+{v} ATK cho mỗi Thuộc tính khác nhau của các quái mặt ngửa trên sân (cả hai bên).",
      "{v} more ATK for each different Attribute among the face-up monsters on the field (both sides).",
      [(250, "C"), (400, "B"), (650, "A")], ["atk_unknown"]),
    M("aftershock", "monster", "damage_again", "Đòn Vọng", "Aftershock",
      "Khi lá này gây sát thương chiến đấu: đầu lượt kế của bạn, đối thủ chịu thêm {v}% sát thương đó.",
      "When this card inflicts battle damage: at the start of your next turn, your opponent takes {v}% of it again.",
      [(50, "C"), (80, "B"), (130, "A")]),
    M("petrify", "monster", "battled_cannot_attack", "Ánh Mắt Hóa Đá", "Stone Gaze",
      "Quái giao chiến với lá này mà còn sống không thể tấn công trong lượt kế của người điều khiển nó.",
      "A monster that battles this card and survives cannot attack during its controller's next turn.", [(1, "B")]),
    M("curse_touch", "monster", "destroyer_loses_atk", "Lời Nguyền Cuối", "Dying Curse",
      "Khi lá này bị phá hủy trong chiến đấu: quái đã giao chiến với nó mất {v}% ATK vĩnh viễn.",
      "When this card is destroyed by battle: the monster it battled loses {v}% of its ATK for good.",
      [(30, "C"), (50, "B"), (80, "A")]),
    M("swarm", "monster", "atk_per_copy", "Đông Đảo", "Strength in Numbers",
      "+{v} ATK cho mỗi bản sao khác của lá này trong bộ bài của bạn (tính lúc vào trận).",
      "{v} more ATK for each other copy of this card in your deck (counted when the duel starts).",
      [(100, "C"), (180, "B"), (300, "A")], ["atk_unknown"]),
    M("double_tribute", "monster", "two_tributes", "Vật Tế Kép", "Worth Two",
      "Lá này được tính là 2 vật hiến tế khi bạn Triệu hồi bằng hiến tế.",
      "This card counts as 2 Tributes for a Tribute Summon.", [(1, "B")]),
    M("kin_call", "monster", "battle_float_type", "Gọi Đồng Tộc", "Call of the Kin",
      "Khi lá này bị phá hủy trong chiến đấu: Triệu hồi Đặc biệt từ Deck ngẫu nhiên 1 quái cùng Loại có Cấp thấp hơn, ở thế thủ.",
      "When this card is destroyed by battle: Special Summon 1 random monster of the same Type and a lower Level from your Deck in Defense Position.",
      [(1, "A")], ["level_1"]),
    M("possess", "monster", "battle_take_control", "Nhập Hồn", "Possession",
      "Khi lá này bị phá hủy trong chiến đấu: bạn điều khiển quái đã giao chiến với nó đến hết lượt kế của bạn.",
      "When this card is destroyed by battle: you control the monster it battled until the end of your next turn.", [(1, "A")]),
    M("reborn_deck", "monster", "grave_to_deck_atk", "Luân Hồi", "Cycle of Rebirth",
      "Khi lá này từ sân vào Mộ: xáo nó về Deck, với thêm {v} ATK trong trận này.",
      "When this card goes from the field to the Graveyard: shuffle it into the Deck, with {v} more ATK for this duel.",
      [(600, "C"), (1000, "B"), (1600, "A")], ["atk_unknown", "fusion", "exodia", "leaves_the_duel"]),
    M("aging", "monster", "atk_in_hand", "Ủ Lâu Năm", "Well Aged",
      "Đầu mỗi lượt của bạn, nếu lá này ở trên tay: +{v} ATK trong trận này.",
      "At the start of each of your turns, while this card is in your hand: {v} more ATK for this duel.",
      [(200, "C"), (350, "B"), (600, "A")], ["atk_unknown", "fusion"]),
    M("lucky_die", "monster", "die_atk", "Số May", "Lucky Roll",
      "Khi lá này tấn công: tung xúc xắc, +{v} ATK nhân số chấm trong trận đánh đó.",
      "When this card attacks: roll a die; for that battle it gains {v} ATK times the result.",
      [(150, "C"), (250, "B"), (400, "A")], ["atk_unknown"]),
    M("hibernate", "monster", "grow_while_set", "Ngủ Đông", "Hibernation",
      "Cuối mỗi lượt của cả hai bên, nếu lá này đang úp trên sân: +{v} ATK và DEF trong trận này.",
      "At the end of each player's turn, while this card is Set on the field: {v} more ATK and DEF for this duel.",
      [(250, "C"), (450, "B"), (800, "A")], ["atk_unknown", "def_unknown", "special_summon_only"]),
    M("taunt", "monster", "only_target", "Khiêu Khích", "Taunt",
      "Khi lá này mặt ngửa trên sân: quái của đối thủ chỉ có thể tấn công nó.",
      "While this card is face-up on the field: your opponent's monsters can only attack this card.", [(1, "B")], ["battle_proof"]),
    M("silent_strike", "monster", "attack_no_response", "Đòn Câm Lặng", "Silent Strike",
      "Khi lá này tấn công: đối thủ không thể kích hoạt Phép/Bẫy đến hết trận đánh đó.",
      "When this card attacks: your opponent cannot activate Spells/Traps until the end of the Damage Step.", [(1, "A")]),
    M("corpse_eater", "monster", "eat_grave", "Ăn Xác", "Corpse Eater",
      "Khi lá này được triệu hồi thành công: loại bỏ quái mạnh nhất trong Mộ của hai bên, lá này +{v}% ATK cuối cùng của nó.",
      "When this card is Summoned: banish the strongest monster in either Graveyard; this card gains {v}% of the last ATK it had.",
      [(25, "C"), (45, "B"), (80, "A")], ["atk_unknown"]),
    M("cannibal", "monster", "price_eat_own", "Ăn Thịt Đồng Loại", "Cannibal",
      "Đầu lượt của bạn: phá hủy quái khác yếu nhất của bạn nếu nó yếu hơn lá này, lá này +{v}% ATK của nó.",
      "At the start of your turn: your weakest other monster is destroyed if it is weaker than this card, which gains {v}% of its ATK.",
      [(100, "C"), (160, "B"), (250, "A")], ["atk_unknown"], player_only=True),
    M("overheat", "monster", "three_attacks_cooling", "Quá Nhiệt", "Overheat",
      "Lá này tấn công được 3 lần mỗi Pha Chiến Đấu; sau mỗi đòn, ATK của nó chỉ còn {v}% đến hết lượt.",
      "This card can attack 3 times each Battle Phase; after each attack only {v}% of its ATK is left until the end of the turn.",
      [(50, "A"), (75, "S")], ["atk_unknown", "own_double_attack"]),
    M("evolve", "monster", "double_base_atk", "Tiến Hóa", "Evolution",
      "Sau {v} lượt của bạn ở trên sân mặt ngửa: ATK của lá này nhân đôi.",
      "After {v} of your turns face-up on the field: this card's ATK is doubled.",
      [(3, "C"), (2, "B"), (1, "A")], ["atk_unknown", "spirit"]),
    M("wanted", "monster", "mark_draw", "Truy Nã", "Wanted",
      "Khi lá này được triệu hồi thành công: đánh dấu quái mạnh nhất của đối thủ. Khi quái đó rời sân: rút {v} lá.",
      "When this card is Summoned: mark your opponent's strongest monster. When that monster leaves the field: draw {v} card(s).",
      [(1, "B"), (2, "A")], ["exodia"]),
    M("guardian", "monster", "battle_stand_in", "Thế Mạng", "Stand-In",
      "Khi quái khác của bạn sắp bị phá hủy trong chiến đấu: lá này bị phá hủy thay.",
      "When another monster you control would be destroyed by battle: this card is destroyed instead.", [(1, "C")]),
    GROW("survivor", "monster", "grow_on_survive", "Tôi Luyện", "Battle Scars",
         "Mỗi khi lá này sống sót sau một trận đánh: +{v} ATK và DEF mãi mãi.",
         "Each time this card survives a battle: {v} more ATK and DEF for good.",
         [(60, "C"), (120, "B"), (200, "A")], ["atk_unknown", "def_unknown"], "both"),
    M("mentor", "monster", "grow_deck_monster", "Sư Phụ", "Mentor",
      "Mỗi khi lá này phá hủy quái trong chiến đấu: 1 quái ngẫu nhiên trong Deck của bạn +{v} ATK mãi mãi.",
      "Each time this card destroys a monster by battle: 1 random monster in your Deck gains {v} ATK for good.",
      [(150, "C"), (300, "B"), (500, "A")], [], player_only=True, no_grant=True),
    M("legend", "normal_monster", "atk_per_own_mod", "Huyền Thoại", "Legend",
      "+{v} ATK cho mỗi modify trên lá này.", "{v} more ATK for each modifier on this card.",
      [(150, "C"), (250, "B"), (400, "A")], ["atk_unknown"]),
    M("dread_lord", "tribute_monster", "tribute_weaken_all", "Uy Áp", "Dread Lord",
      "Khi lá này được triệu hồi bằng hiến tế: mọi quái mặt ngửa của đối thủ mất {v} ATK vĩnh viễn.",
      "When this card is Tribute Summoned: all face-up monsters of your opponent lose {v} ATK for good.",
      [(600, "C"), (1000, "B"), (1700, "A")]),
    M("flip_call", "flip_monster", "flip_calls_flip", "Phục Binh", "Hidden Reserves",
      "Khi lá này được lật mặt ngửa: Triệu hồi Đặc biệt từ Deck ngẫu nhiên 1 quái Lật cấp 4 trở xuống, úp ở thế thủ.",
      "When this card is flipped face-up: Special Summon 1 random Level 4 or lower Flip monster from your Deck in face-down Defense Position.",
      [(1, "A")]),
    M("flip_curse", "flip_monster", "flip_zero_atk", "Đòn Ngược", "Counterstrike",
      "Khi lá này bị tấn công và lật mặt ngửa: ATK của quái tấn công thành 0 đến hết lượt.",
      "When this card is attacked and flipped face-up: the attacking monster's ATK becomes 0 until the end of the turn.", [(1, "A")]),
    M("fusion_legacy", "fusion_monster", "atk_of_materials", "Tinh Hoa", "Essence",
      "Khi lá này được Triệu Hồi Dung Hợp: +{v}% tổng ATK của các nguyên liệu.",
      "When this card is Fusion Summoned: it gains {v}% of the total ATK of its materials.",
      [(15, "C"), (25, "B"), (45, "A")], ["atk_unknown", "contact_fusion"]),
    M("unfuse", "fusion_monster", "materials_return", "Tách Thể", "Split Apart",
      "Khi lá này bị phá hủy trên sân: Triệu hồi Đặc biệt tối đa {v} nguyên liệu Dung Hợp của nó từ Mộ của bạn.",
      "When this card is destroyed on the field: Special Summon up to {v} of its Fusion Materials from your Graveyard.",
      [(1, "B"), (3, "A")], ["contact_fusion"]),
    M("ritual_echo", "ritual_monster", "ritual_spell_back", "Vọng Nghi Lễ", "Ritual Echo",
      "Khi lá này được Triệu Hồi Nghi Lễ: thêm ngẫu nhiên 1 lá Phép Nghi Lễ từ Mộ của bạn lên tay.",
      "When this card is Ritual Summoned: add 1 random Ritual Spell from your Graveyard to your hand.", [(1, "B")]),
    M("spirit_tide", "spirit_monster", "return_bounces", "Thủy Triều", "Ebb and Flow",
      "Khi lá này từ sân trở về tay: trả ngẫu nhiên 1 quái của đối thủ về tay.",
      "When this card returns from the field to the hand: return 1 random monster of your opponent to the hand.", [(1, "A")]),
    M("spirit_gift", "spirit_monster", "grow_hand_monster", "Truyền Linh", "Spirit Gift",
      "Khi lá này từ sân trở về tay: 1 quái khác ngẫu nhiên trên tay bạn +{v} ATK mãi mãi.",
      "When this card returns from the field to the hand: 1 random other monster in your hand gains {v} ATK for good.",
      [(100, "C"), (200, "B"), (350, "A")], [], player_only=True, no_grant=True),
    # ---- Spells/Traps
    M("storm", "spelltrap", "damage_per_spell", "Bão Phép", "Spell Storm",
      *AFTER_ST("gây {v} sát thương cho mỗi lá Phép/Bẫy đã được kích hoạt trong lượt này.",
                "inflict {v} damage for each Spell/Trap activated this turn."), [(150, "C"), (250, "B"), (400, "A")]),
    M("grave_theft", "spelltrap", "steal_grave_spell", "Trộm Mộ", "Grave Robber",
      *AFTER_ST("lấy ngẫu nhiên 1 lá Phép từ Mộ của đối thủ lên tay bạn.",
                "take 1 random Spell from your opponent's Graveyard into your hand."), [(1, "A")], ["draws", "searches"]),
    M("flock", "spelltrap", "goat_tokens", "Thả Dê", "Flock",
      *AFTER_ST("Triệu hồi Đặc biệt {v} Token Dê ở thế thủ.", "Special Summon {v} Goat Token(s) in Defense Position."),
      [(1, "C"), (2, "B"), (3, "A")]),
    M("drop_in", "spelltrap", "summon_from_hand", "Nhảy Dù", "Airdrop",
      *AFTER_ST("Triệu hồi Đặc biệt ngẫu nhiên 1 quái cấp 4 trở xuống từ tay bạn.",
                "Special Summon 1 random Level 4 or lower monster from your hand."), [(1, "B")]),
    M("sanctuary", "spelltrap", "no_battle_damage", "Thánh Địa", "Sanctuary",
      *AFTER_ST("bạn không nhận sát thương chiến đấu đến hết lượt kế tiếp.",
                "you take no battle damage until the end of the next turn."), [(1, "A")]),
    M("swap_atk", "spelltrap", "trade_atk", "Tráo Gươm", "Trade Blades",
      *AFTER_ST("quái yếu nhất của bạn và quái mạnh nhất của đối thủ đổi ATK cho nhau đến hết lượt.",
                "your weakest monster and your opponent's strongest monster trade their ATK until the end of the turn."), [(1, "A")]),
    M("omen", "spelltrap", "delayed_share", "Điềm Gở", "Ill Omen",
      *AFTER_ST("cuối lượt thứ 2 của đối thủ kể từ đó, đối thủ mất {v}% LP lúc vào trận của họ.",
                "at the end of your opponent's 2nd turn from then, your opponent loses {v}% of their starting LP."),
      [(4, "C"), (7, "B"), (11, "A")]),
    M("null_ward", "spelltrap", "negate_next", "Kết Giới Câm", "Null Ward",
      *AFTER_ST("lá Phép/Bẫy kế tiếp mà đối thủ kích hoạt bị vô hiệu; lá đáng lẽ ở lại sân thì vào Mộ.",
                "the next Spell/Trap your opponent activates is negated; one that would stay on the field goes to the GY."), [(1, "A")]),
    M("return_exile", "spelltrap", "banished_to_hand", "Gọi Về", "Return from Exile",
      *AFTER_ST("thêm ngẫu nhiên 1 lá đang bị loại bỏ của bạn lên tay.",
                "add 1 random banished card of yours to your hand."), [(1, "B")], ["draws", "searches"]),
    M("alchemy", "spelltrap", "gold", "Giả Kim", "Alchemy",
      *AFTER_ST("nhận {v} vàng sau trận (mỗi trận tối đa 3 lần).", "gain {v} gold after the duel (at most 3 times per duel)."),
      [(6, "C"), (12, "B"), (20, "A")], [], player_only=True),
    M("mulligan", "spelltrap", "new_hand", "Chia Lại Bài", "Mulligan",
      *AFTER_ST("đặt cả tay xuống đáy Deck, rồi rút lại chừng ấy lá và thêm {v} lá.",
                "put your hand on the bottom of the Deck, then draw that many cards and {v} more."), [(1, "B"), (2, "A")], ["draws", "searches"]),
    M("propagate", "spelltrap", "set_a_copy", "Nhân Giống", "Propagate",
      *AFTER_ST("cuối lượt đó, úp 1 bản sao không có modify của nó xuống sân của bạn.",
                "at the end of that turn, Set 1 copy of it without modifiers on your field."),
      [(1, "A")], ["draws", "searches", "stays_on_field"]),
    # ---- cards that stay on the field
    M("soul_blade", "equip", "equip_foe_atk", "Ma Kiếm", "Soul Blade",
      "Quái được trang bị lá này được thêm ATK bằng {v}% ATK của quái mạnh nhất của đối thủ.",
      "The equipped monster gains ATK equal to {v}% of the ATK of your opponent's strongest monster.",
      [(20, "C"), (35, "B"), (60, "A")]),
    M("reflect", "equip", "equip_reflect", "Giáp Phản", "Mirror Armor",
      "Đối thủ chịu thay sát thương chiến đấu bạn phải nhận từ các trận đánh của quái được trang bị lá này.",
      "Your opponent takes the battle damage you would take from battles of the equipped monster.", [(1, "A")]),
    M("barricade", "continuous", "attack_limit", "Chướng Ngại", "Barricade",
      "Khi lá này mặt ngửa trên sân: mỗi lượt quái của đối thủ chỉ tấn công được tối đa {v} lần.",
      "While this card is face-up on the field: your opponent's monsters can attack at most {v} time(s) per turn.",
      [(2, "B"), (1, "A")]),
    M("relief", "continuous", "summon_on_loss", "Tiếp Viện", "Relief Troops",
      "Khi lá này mặt ngửa trên sân: mỗi lượt 1 lần, khi quái của bạn bị phá hủy, Triệu hồi Đặc biệt ngẫu nhiên 1 quái cấp 4 trở xuống từ tay bạn.",
      "While this card is face-up on the field: once per turn, when a monster you control is destroyed, Special Summon 1 random Level 4 or lower monster from your hand.",
      [(1, "B")]),
    M("collapse", "persistent", "on_leave_destroy", "Sụp Đổ", "Collapse",
      "Khi lá này rời sân lúc đang mặt ngửa: phá hủy ngẫu nhiên 1 lá trên sân của đối thủ.",
      "When this face-up card leaves the field: destroy 1 random card your opponent controls.", [(1, "A")]),
]
for _m in MODIFIERS_V28:
    _m["kind"] = "buff"
MODIFIERS += MODIFIERS_V28

# At most one of these per card: a second one would do nothing.
ONCE = {
    "lighten", "pierce", "ambush", "ambush_trap", "steadfast", "double_attack", "shield_bearer", "stoic", "holy_ward",
    "flank", "overrun", "bodyguard", "veil", "spell_ward", "veiled", "keen_edge", "twin_blades", "wind_wings", "shield_bash",
    "stand_firm", "reuse", "preset", "stealth", "unanswerable", "fx_lockdown", "fx_select", "sluggish", "timid", "cowardly",
    "reckless", "frozen", "glass", "revenge", "returner", "vanguard", "double_cast", "echo", "effortless", "time_skip", "gambler",
    "glass_blade", "phoenix", "twin_call", "heavy",
    "mirage", "petrify", "double_tribute", "possess", "reborn_deck", "taunt", "silent_strike", "overheat", "evolve", "guardian", "flip_curse",
    "sanctuary", "swap_atk", "reflect", "barricade", "relief",
}
# Shares of max LP (journey_mods.lua heal_pct): only the player's cards have them, enemies have far more LP.
HEAL_SHARES = {
    "heal_on_summon": [6, 10, 18], "blessing": [5, 9], "upkeep": [4, 7], "lifeline": [5, 9], "flip_heal": [15, 28],
    "fusion_heal": [18, 35], "last_prayer": [12, 20], "chain_renewal": [14, 25], "host_heal": [3, 5], "mana_well": [4, 7],
    "fertile_land": [4, 7],
}
for _m in MODIFIERS:
    if _m["id"] in HEAL_SHARES:
        assert "{v} LP" in _m["text_vi"] and "{v} LP" in _m["text_en"], _m["id"]
        _m["text_vi"] = _m["text_vi"].replace("{v} LP", "{v}% LP tối đa")
        _m["text_en"] = _m["text_en"].replace("{v} LP", "{v}% of your max LP")
        _m["player_only"] = True
    if _m["id"] in ONCE:
        _m["once"] = True
    if _m["id"].startswith("chain_") and _m["id"] != "chain_lightning":
        assert CL2_VI in _m["text_vi"] and CL2_EN in _m["text_en"], _m["id"]
        _m["text_vi"] = _m["text_vi"].replace(CL2_VI, "Nếu lá này được kích hoạt ở mắt xích 2 trở lên hoặc trong lượt đối thủ: sau khi giải quyết xong, ")
        _m["text_en"] = _m["text_en"].replace(CL2_EN, "If this card was activated as Chain Link 2 or higher, or during your opponent's turn: after it resolves, ")
# Tags (build_card_tags) of cards on which a modifier would do nothing or only harm its owner.
NOT_ON = {
    # cannot be Normal Summoned
    "impact": ["ritual"], "shatter": ["ritual", "only_set"], "twin_call": ["ritual", "only_set", "one_alone"],
    # needs 3 Tributes whatever happens
    "effortless": ["always_tributes"],
    # the card can do that anyway
    "pierce": ["own_pierce"], "keen_edge": ["own_pierce"], "double_attack": ["own_double_attack"], "twin_blades": ["own_double_attack"],
    "ambush": ["own_direct_attack"], "flank": ["own_direct_attack"], "wind_wings": ["own_direct_attack"],
    # damage -> LP gain -> damage ... without end, from one card with one modifier
    "fx_leech": ["burns_on_heal"],
    "fx_ashes": ["destroys_no_monster"], "fx_sweep": ["destroys_all"],
    # cannot come back from the Graveyard, or never gets there
    "phoenix": ["spirit", "no_revive"], "returner": ["leaves_the_duel", "battle_proof"],
    # is never destroyed by battle anyway
    "unyielding": ["battle_proof"], "stand_firm": ["battle_proof"], "revenge": ["battle_proof"], "rally_cry": ["battle_proof"], "turncoat": ["battle_proof"],
    "curse_touch": ["battle_proof"], "kin_call": ["battle_proof"], "possess": ["battle_proof"], "mirage": ["battle_proof"],
}
# Still useful to the owner of a monster that is summoned to the opponent's field (tag given_away: Lava Golem).
FOR_OWNER = {"legacy", "offering", "exile_gift", "testament"}
for _m in MODIFIERS:
    _m["exclude"] += NOT_ON.get(_m["id"], [])
    # the card must be activated for it
    if _m["group"] in ("spelltrap", "quick") and ("giải quyết xong" in _m["text_vi"] or _m["id"] in ("ambush_trap", "steadfast", "unanswerable", "double_cast")):
        _m["exclude"].append("no_activation")
    # Equip Spells that are put on a monster of the opponent
    if _m["group"] == "equip" and _m["kind"] == "buff":
        _m["exclude"].append("equip_foe")
    if _m["id"] in FOR_OWNER:
        _m["for_owner"] = True
_EASIER = {
    "library": ("bạn không còn lá nào trên tay", "tay bạn có không quá 2 lá", "you have no cards in your hand", "you have 2 or fewer cards in your hand"),
    "empty_hand": ("bạn không còn lá nào trên tay", "tay bạn có không quá 1 lá", "you have no cards in your hand", "you have 1 or no card in your hand"),
}
for _m in MODIFIERS:
    if _m["id"] in _EASIER:
        a, b, c, d = _EASIER[_m["id"]]
        assert a in _m["text_vi"] and c in _m["text_en"], (_m["id"], _m["text_en"])
        _m["text_vi"], _m["text_en"] = _m["text_vi"].replace(a, b), _m["text_en"].replace(c, d)


# =====================================================================
# Balance pass 1 (2026-12-12), from tools/journey_sim balance lab (bot mirror duels, LP 4000, 10 copies).
# Target win-rate gain per tier: C ~+3..6%, B ~+5..9%, A ~+8..13%, S ~+11..18% (debuffs: the same, negative).
# Removed = weak for any player, not only for the bot: DEF-only stats, mill/banish/shuffle effects in
# ~10-turn duels, and "win-more" LP/damage on battle that measured ~0 at every level.
# Mods the sim bot cannot use (extra attacks, piercing, protection, chain-only, fusion/ritual/flip triggers,
# card draw) were NOT judged by the numbers and are kept.
# =====================================================================
BALANCE_REMOVE = {
    # DEF-only
    "bulwark", "tempered", "guard_plate", "fortify", "aegis",
    # mill / banish / shuffle (no effect in short duels)
    "erosion", "void", "exile", "gnaw", "reclaim", "recycle",
    # win-more LP / damage on battle
    "vampire", "spoils", "zeal", "homecoming", "blood_blade", "bounty", "war_trophy", "flame_charge",
    # tiny or duplicate ATK effects
    "dominance", "rally", "torch", "battle_hardened", "venom", "stagger", "chain_enfeeble", "muster",
    # v1.22: only "+ATK under a condition" (the user: too plain)
    "rampage", "lone_wolf", "hand_power", "hunter", "counter_stance", "giant_slayer", "desperate", "purity", "growth",
    # debuffs that hurt nobody
    "attrition", "fade", "windfall", "tribute_foe",
}
# id -> new value per level (same order and tiers as defined above); {"tiers": [...]} changes tiers
BALANCE_VALUES = {
    # too strong: LP gain / burn
    "impact": [400, 600, 900],
    "scorch": [250, 450],
    # 2026-12-13: a share of the opponent's starting LP (was 50/75 LP), so it keeps up with later floors
    "tithe": {"values": [3, 5], "tiers": ["B", "A"]},
    "host_burn": [200, 300],
    "hand_burn": [100, 150, 250],
    "siphon": [300, 500],
    "dice_burn": [60, 100],
    "watchtower": [200, 350],
    "ritual_burst": [600, 1000],
    # too weak: raise
    "enfeeble": [800, 1500],
    "dread": [700, 1200],
    "morale": [600, 1000],
    "hex": [400, 900, 1400],
    "blade_gift": [300, 700, 1100],
    "command": [300, 500, 800],
    "drain": [400, 700],
    "comrades": [500, 800],
    "war_drum": [800, 1300],
    "regal": [800, 1500],
    "grave_power": [120, 200, 320],
    "pack": [300, 500, 800],
    # debuffs too harsh
    "backlash": [200, 300],
    "mercy": [200, 300],
    "unstable": [50, 100],
    "herald": [300, 500],
    "toll": [200, 400],
    "bleeder": [150, 250],
    "rust": [150, 300],
    "heavy": {"tiers": ["B"]},
    # 2026-12-13: back, with bigger numbers, for the decks that attack with DEF (Shield Bash, Steel
    # Shield B58) or turn it into ATK (Bastion Strike)
    "armor": {"values": [500, 800, 1200], "tiers": ["C", "B", "A"]},
    # v1.22: small numbers were not worth a pick
    "power": [400, 700, 1100],
    "veteran": [400, 700, 1000],
    "thorns": [500, 900],
    "last_gasp": [600, 1000, 1500],
    "dusk": [4, 6],
    "banner": [400, 700],
    "kinship": [400, 700],
    "aura": [400, 700],
    "homeland": [300, 500],
    "sentinel": [300, 500],
    "wasteland": [300, 500],
    "forge": [500, 900],
    "frost": [500, 900, 1400],
    "riposte": [500, 900],
    "plated": [700, 1200],
    "thorn_field": [400, 700],
    "grave_tax": [300, 500],
    "intimidate": [800, 1500],
    **HEAL_SHARES,
}


def _apply_balance(mods):
    ids = {m["id"] for m in mods}
    unknown = (BALANCE_REMOVE | set(BALANCE_VALUES)) - ids
    assert not unknown, f"balance table names unknown mods: {sorted(unknown)}"
    out = []
    for m in mods:
        if m["id"] in BALANCE_REMOVE:
            continue
        b = BALANCE_VALUES.get(m["id"])
        if isinstance(b, dict):
            b = dict(b)
            tiers = b.pop("tiers", None)
            values = b.pop("values", None)
            assert not b, m["id"]
            if tiers is not None:
                assert len(tiers) == len(m["levels"]), m["id"]
                for lv, t in zip(m["levels"], tiers):
                    lv["tier"] = t
            b = values
        if b is not None:
            assert len(b) == len(m["levels"]), f"{m['id']}: {len(b)} values for {len(m['levels'])} levels"
            assert b == sorted(b), m["id"]
            for lv, v in zip(m["levels"], b):
                lv["v"] = v
        out.append(m)
    return out


MODIFIERS = _apply_balance(MODIFIERS)
DEBUFFS = [m for m in MODIFIERS if m["kind"] == "debuff"]
assert len({_m["id"] for _m in MODIFIERS}) == len(MODIFIERS), "duplicate modifier id"
assert len({_m["name_vi"] for _m in MODIFIERS}) == len(MODIFIERS), "duplicate modifier name"

MOD_RULES = {
    "max_s_mods_per_card": 1,
    "max_mods_per_card": None,
    "mods_are_permanent": True,
    "same_mod_once_per_card": False,  # only the ones marked "once"
    "no_player_choice": True,
    "debuffs_never_rewarded": True,
    "modify_prefix": "MODIFY:",
    "bonus_requires_own_activation": True,
    "bonus_lost_if_negated": True,
    "you_means_controller": True,
    "stats_change_base_values": True,
    "show_search_warnings": False,
    "groups": {
        "monster": "Main/Extra deck monsters (not Trap Monsters)",
        "tribute_monster": "Main Deck monsters of Level 5 or higher that are Tribute Summoned",
        "spelltrap": "Any Spell/Trap",
        "persistent": "Continuous, Equip and Field Spells/Traps",
        "equip": "Equip Spells only",
        "continuous": "Continuous Spells/Traps",
        "field": "Field Spells",
        "quick": "Quick-Play Spells and all Traps (cards that can be Chain Link 2+)",
        "normal_monster": "Normal Monsters",
        "flip_monster": "Flip monsters",
        "ritual_monster": "Ritual monsters",
        "fusion_monster": "Fusion monsters",
        "spirit_monster": "Spirit monsters",
        "any": "Any monster or Spell/Trap (effect amplifiers also need a require tag)",
    },
}

# economy.json, events.json and environments.json are edited by hand (not written here).

# =====================================================================
# 5. Enemies
# =====================================================================
BASIC_ST = ["Dian Keto the Cure Master", "Fissure", "Rush Recklessly", "Trap Hole", "Waboku",
            "Reinforcements", "Castle Walls", "Shadow Spell", "Red Medicine", "Sparks", "Hinotama"]
STAPLES = {
    "Pot of Greed", "Graceful Charity", "Raigeki", "Harpie's Feather Duster", "Change of Heart",
    "Monster Reborn", "Mirror Force", "Torrential Tribute", "Ring of Destruction", "Heavy Storm",
    "Dark Hole", "Snatch Steal", "Delinquent Duo", "Premature Burial", "Call of the Haunted",
    "Black Luster Soldier - Envoy of the Beginning", "Chaos Emperor Dragon - Envoy of the End",
    "Sinister Serpent", "Breaker the Magical Warrior", "Tribe-Infecting Virus", "Sangan",
    "Witch of the Black Forest", "Scapegoat", "Book of Moon", "Metamorphosis", "Imperial Order",
    "Solemn Judgment", "Magic Cylinder", "Ceasefire", "Mystical Space Typhoon",
    "Nobleman of Crossout", "Painful Choice", "Card Destruction", "Reinforcement of the Army",
    "Magician of Faith", "Tsukuyomi", "Exiled Force", "D.D. Warrior Lady", "Airknight Parshath",
    "Jinzo", "Morphing Jar", "Yata-Garasu", "Cyber Jar", "Last Turn", "Butterfly Dagger - Elma",
    "Confiscation", "The Forceful Sentry", "Upstart Goblin", "Swords of Revealing Light",
}
ENEMY_POOLS = {
    "fight": ["anzu", "ryuzaki", "honda", "mokuba", "haga", "kajiki", "bonz", "panik", "mai", "keith", "rebecca", "duke"],
    "elite": ["jonouchi", "espa_roba", "bakura", "strings", "odion", "ishizu", "arkana", "paradox"],
    "boss": ["kaiba", "yugi", "pegasus", "marik"],
}
# Fights on the first floors are easier: a few random cards of the enemy deck carry a debuff.
ENEMY_DEBUFFS = {"fight": {"floors": [1, 4], "count": [3, 5]}}
ENEMY_DECK_BY_FLOOR = {"easy": [1, 5], "mid": [6, 14], "full": [15, 24]}
# How many different cards of the enemy's deck carry mods (each card all its copies), and their tiers, by floor
# (v1.16: more modded cards every floor range; v1.22: more again from floor 9 on).
# "second"/"third": how many of those cards, the ace first, carry a second/third mod.
ENEMY_MODS = {
    "fight": [
        {"to_floor": 5, "count": [0, 0], "tiers": ["C"]},
        {"to_floor": 8, "count": [1, 2], "tiers": ["C", "B"]},
        {"to_floor": 14, "count": [2, 4], "tiers": ["C", "B"]},
        {"to_floor": 19, "count": [4, 6], "tiers": ["B", "A"]},
        {"to_floor": 24, "count": [6, 8], "tiers": ["B", "A", "S"], "second": 1},
    ],
    "elite": [
        {"to_floor": 8, "count": [3, 5], "tiers": ["B", "A"]},
        {"to_floor": 16, "count": [4, 6], "tiers": ["C", "B", "A"], "second": 1},
        {"to_floor": 24, "count": [5, 7], "tiers": ["B", "A"], "second": 1},
    ],
    "boss": [
        {"to_floor": 24, "count": [9, 11], "tiers": ["B", "A", "S"], "second": 4, "third": 1},
    ],
}

# v1.22 (2026-12-23): what elites and bosses call when their LP get low (sigils R01/R02).
# Elites: the first card up to floor 8, the second one later; bosses: one at 66%, one at 33% of their LP.
ENEMY_RAGE = {
    "jonouchi": ["Red-Eyes Black Dragon", "Black Skull Dragon"],
    "espa_roba": ["The Fiend Megacyber", "Jinzo"],
    "bakura": ["Dark Necrofear", "Dark Master - Zorc"],
    "strings": ["Humanoid Worm Drake", "Levia-Dragon - Daedalus"],
    "odion": ["Guardian Sphinx", "Mystical Knight of Jackal"],
    "ishizu": ["Airknight Parshath", "Shinato, King of a Higher Plane"],
    "arkana": ["Dark Magician", "Dark Magician of Chaos"],
    "paradox": ["Sanga of the Thunder", "Gate Guardian"],
    "kaiba": ["Blue-Eyes White Dragon", "Obelisk the Tormentor"],
    "yugi": ["Dark Magician", "Slifer the Sky Dragon"],
    "pegasus": ["Thousand-Eyes Restrict", "Reshef the Dark Being"],
    "marik": ["The Masked Beast", "The Winged Dragon of Ra"],
    # characters of the lands of the Torn Book (AI_modify), bosses there
    "haga": ["Insect Queen", "Perfectly Ultimate Great Moth"],
    "kajiki": ["The Legendary Fisherman", "Levia-Dragon - Daedalus"],
    "ryuzaki": ["Black Tyranno", "Tyrant Dragon"],
    "mai": ["Harpie Lady Sisters", "Harpie's Pet Dragon"],
    "keith": ["Barrel Dragon", "Metalzoa"],
    "duke": ["Strike Ninja", "Dark Master - Zorc"],
    "chronos": ["Ancient Gear Beast", "Ancient Gear Golem"],
    "judai": ["Elemental HERO Flame Wingman", "Elemental HERO Thunder Giant"],
    "manjoume": ["Armed Dragon LV7", "XYZ-Dragon Cannon"],
    "misawa": ["Jinzo", "Horus the Black Flame Dragon LV8"],
    "shadi": ["Airknight Parshath", "Black Luster Soldier - Envoy of the Beginning"],
    "solomon": ["Andro Sphinx", "Guardian Angel Joan"],
    "lumis": ["Dark Ruler Ha Des", "The Masked Beast"],
    "kaiba_master": ["Blue-Eyes White Dragon", "Obelisk the Tormentor"],
    "yugi_master": ["Dark Magician", "Slifer the Sky Dragon"],
    "phantom_duelist": ["Dark Paladin", "Chaos Emperor Dragon - Envoy of the End"],
    "shadow": ["Dark Necrofear", "Dark Magician of Chaos"],
}

# Characters met only in the lands of the Torn Book (app/src/journey/world.ts), never in the classic journey's pools.
WORLD_ENEMIES = {
    "fight": ["misawa", "manjoume", "solomon", "lumis"],
    "elite": ["chronos", "judai", "shadi"],
    "boss": ["kaiba_master", "yugi_master", "phantom_duelist", "shadow"],
}
KEEPER_DECK = [
    ["Black Luster Soldier - Envoy of the Beginning", 1], ["Chaos Emperor Dragon - Envoy of the End", 1], ["Dark Magician of Chaos", 1],
    ["Chaos Sorcerer", 2], ["Jinzo", 1], ["Airknight Parshath", 1], ["Vampire Lord", 1], ["Breaker the Magical Warrior", 1],
    ["D.D. Warrior Lady", 1], ["Tribe-Infecting Virus", 1], ["Tsukuyomi", 1], ["Sangan", 1], ["Magician of Faith", 2],
    ["Spirit Reaper", 1], ["Exiled Force", 1], ["Kycoo the Ghost Destroyer", 1],
    ["Pot of Greed", 1], ["Graceful Charity", 1], ["Delinquent Duo", 1], ["Raigeki", 1], ["Dark Hole", 1],
    ["Harpie's Feather Duster", 1], ["Heavy Storm", 1], ["Mystical Space Typhoon", 1], ["Change of Heart", 1],
    ["Snatch Steal", 1], ["Monster Reborn", 1], ["Premature Burial", 1], ["Book of Moon", 2], ["Scapegoat", 1], ["Metamorphosis", 1],
    ["Mirror Force", 1], ["Ring of Destruction", 1], ["Torrential Tribute", 1], ["Call of the Haunted", 1], ["Solemn Judgment", 1],
    ["Magic Cylinder", 1],
]
# Not in bot_deck_specs.json: the Keeper of the Book, and the player's Shadow (this deck is only used until the player
# has won a run; after that the app gives it the deck of the last won run).
WORLD_SPECS = [
    {"id": "phantom_duelist", "name_vi": "Người Giữ Sách", "name_en": "The Keeper", "bot_ai": "PhantomDuelist", "ace_card": "Dark Paladin",
     "deck_main": KEEPER_DECK, "deck_extra": [["Thousand-Eyes Restrict", 2], ["Dark Balter the Terrible", 1], ["Ryu Senshi", 1]]},
    {"id": "shadow", "name_vi": "Cái Bóng Của Bạn", "name_en": "Your Shadow", "bot_ai": "Shadow", "ace_card": "Dark Magician of Chaos",
     "deck_main": KEEPER_DECK, "deck_extra": [["Thousand-Eyes Restrict", 2], ["Dark Balter the Terrible", 1], ["Ryu Senshi", 1]]},
]

# v1.22: from these floors on an enemy plays its "late" deck: the filler listed here (name -> copies taken out)
# makes room for the strongest staples it does not play yet, in the order of LATE_POWER.
ENEMY_LATE_FROM = {"fight": 19, "elite": 17}
# With ten new staples the test bot beat elites of floors 17-24 in 12% of the duels, with five in 22%, with none in 28%.
LATE_SWAPS = {"fight": 99, "elite": 5}
LATE_POWER = {
    "fight": ["Pot of Greed", "Graceful Charity", "Heavy Storm", "Mirror Force", "Snatch Steal", "Torrential Tribute",
              "Delinquent Duo", "Premature Burial", "Ring of Destruction", "Call of the Haunted", "Breaker the Magical Warrior",
              "Mystical Space Typhoon"],
    # cards that keep a duel going first: Raigeki, Change of Heart and Feather Duster end it on turn 2-4
    "elite": ["Pot of Greed", "Graceful Charity", "Mirror Force", "Torrential Tribute", "Monster Reborn", "Ring of Destruction",
              "Delinquent Duo", "Snatch Steal", "Breaker the Magical Warrior", "Dark Hole", "Premature Burial", "Call of the Haunted",
              "Heavy Storm", "Raigeki", "Harpie's Feather Duster", "Change of Heart"],
}
LATE_CUTS = {
    "anzu": {"Petit Angel": 2, "Hoshiningen": 2, "The Forgiving Maiden": 2, "Dian Keto the Cure Master": 2, "Fissure": 1, "Solemn Wishes": 1},
    "ryuzaki": {"Element Saurus": 2, "Raise Body Heat": 2, "Wasteland": 1, "Trap Hole": 2, "Threatening Roar": 1, "Fissure": 1, "Uraby": 1},
    "honda": {"Beaver Warrior": 3, "Masaki the Legendary Swordsman": 2, "Hane-Hane": 2, "Reinforcements": 2, "Legendary Sword": 1},
    "mokuba": {"Baby Dragon": 3, "Troop Dragon": 3, "Castle Walls": 2, "De-Spell": 1, "Dragon Treasure": 1},
    "haga": {"Cocoon of Evolution": 2, "Perfectly Ultimate Great Moth": 1, "4-Starred Ladybug of Doom": 2, "Jade Insect Whistle": 2,
             "DNA Surgery": 1, "Swarm of Locusts": 1, "Trap Hole": 1},
    "kajiki": {"Lekunga": 2, "Dust Tornado": 1, "Gravity Bind": 1, "Level Limit - Area B": 2, "Salvage": 1, "Tornado Wall": 1, "Terraforming": 1, "Giga Gagagigo": 1},
    "bonz": {"Castle of Dark Illusions": 2, "Wasteland": 2, "Armored Zombie": 2, "Trap Hole": 2, "Waboku": 2},
    "panik": {"Castle of Dark Illusions": 2, "Reaper of the Cards": 2, "Shadow Spell": 2, "Trap Hole": 2, "Wall of Illusion": 2},
    "mai": {"Sonic Duck": 2, "Rush Recklessly": 2, "Zero Gravity": 2, "Amazoness Tiger": 1, "Triangle Ecstasy Spark": 2, "Elegant Egotist": 1},
    "keith": {"7 Completed": 3, "Time Seal": 2, "Second Coin Toss": 1, "Metalzoa": 1, "Slot Machine": 1, "Rare Metalmorph": 1, "Heavy Mech Support Platform": 1},
    "rebecca": {"Emergency Provisions": 2, "Mystik Wok": 2, "Nimble Momonga": 1, "Solemn Wishes": 1, "Messenger of Peace": 1, "Gravity Bind": 1, "Level Limit - Area B": 1},
    "duke": {"Graceful Dice": 2, "Skull Dice": 2, "Dimension Fusion": 1, "The Warrior Returning Alive": 1, "Mystic Tomato": 1},
    "jonouchi": {"Baby Dragon": 2, "Time Wizard": 2, "Flame Manipulator": 1, "Masaki the Legendary Swordsman": 1, "Polymerization": 2,
                 "Fairy Box": 2, "Graceful Dice": 2, "Skull Dice": 1},
    "espa_roba": {"Amplifier": 2, "Mind on Air": 2, "Giant Trunade": 2, "Trap Dustshoot": 2, "Royal Decree": 3, "Nobleman of Crossout": 1},
    "bakura": {"Destiny Board": 2, 'Spirit Message "I"': 1, 'Spirit Message "N"': 1, 'Spirit Message "A"': 1, 'Spirit Message "L"': 1,
               "Kuriboh": 2, "Card Destruction": 1, "Compulsory Evacuation Device": 2},
    "strings": {"Humanoid Slime": 3, "Jam Breeding Machine": 2, "Jam Defender": 2, "Messenger of Peace": 1, "Level Limit - Area B": 1,
                "Gravity Bind": 1, "Fissure": 1, "Card of Safe Return": 1},
    "odion": {"Des Lacooda": 3, "Swarm of Scarabs": 3, "Trap Dustshoot": 2, "Compulsory Evacuation Device": 2, "Divine Wrath": 2},
    "ishizu": {"Keldo": 2, "Cobra Jar": 2, "Soul Release": 2, "Divine Wrath": 2, "Blast Held by a Tribute": 3, "The Sanctuary in the Sky": 1},
    "arkana": {"Old Vindictive Magician": 2, "Creature Swap": 2, "Ectoplasmer": 3, "Spellbinding Circle": 2, "Nightmare Wheel": 2},
    "paradox": {"Labyrinth Wall": 2, "Wall Shadow": 2, "Shadow Ghoul": 2, "Gravity Bind": 1, "Curse of Anubis": 2, "Trap Hole": 2, "Fissure": 1},
}


def late_deck(kind, sid, full):
    """`full` (card ids) with the filler of LATE_CUTS replaced by staples it does not have."""
    out = list(full)
    left = LATE_SWAPS[kind]
    for name, k in LATE_CUTS[sid].items():
        k = min(k, left)
        left -= k
        for _ in range(k):
            assert cid(name) in out, f"late deck {sid}: no {name} left"
            out.remove(cid(name))
    for name in LATE_POWER[kind]:
        if len(out) < len(full) and cid(name) not in out:
            out.append(cid(name))
    assert len(out) == len(full), f"late deck {sid}: {len(out)}/{len(full)} cards"
    return out


# Special enemies (map nodes marked "special"): each has a core (environments.json kind
# "core", C01..C06) that the player can never roll, and a deck built around it. "art" is the
# character picture they reuse.
ENEMY_SPECIAL = {"from_floor": 6, "chance": 0.05, "max": 2, "extra_env": 0,
                 "pool": ["keith_gambler", "ishizu_oracle", "ryuzaki_king", "odion_traps", "duke_greed", "mai_dance"]}
SPECIAL_ENEMIES = {
    # C01: every coin and die lands on the best result
    "keith_gambler": {
        "art": "keith", "name_en": "Keith, the Gambler", "name_vi": "Keith Con Bạc", "bot_ai": "KeithGambler",
        "ace_card": "Barrel Dragon",
        "main": [
            ["Time Wizard", 3], ["Barrel Dragon", 2], ["Blowback Dragon", 2], ["Sasuke Samurai #4", 3],
            ["Goddess of Whim", 2], ["Jirai Gumo", 2], ["Abare Ushioni", 2], ["Kryuel", 1], ["Sand Gambler", 1],
            ["Roulette Barrel", 1],
            ["Graceful Dice", 2], ["Skull Dice", 2], ["Pot of Greed", 1], ["Heavy Storm", 1],
            ["Mystical Space Typhoon", 2], ["Nobleman of Crossout", 1], ["Premature Burial", 1],
            ["Smashing Ground", 1], ["Book of Moon", 1],
            ["Dice Jar", 2], ["Fiend Comedian", 1], ["Fairy Box", 1], ["Needle Wall", 1], ["Blind Destruction", 1],
            ["Call of the Haunted", 1], ["Mirror Force", 1], ["Dust Tornado", 1],
        ],
    },
    # C02: every 3rd Draw Phase the deepest piece of Exodia in her Deck moves to the top
    "ishizu_oracle": {
        "art": "ishizu", "name_en": "Ishizu, the Oracle", "name_vi": "Ishizu Nhà Tiên Tri", "bot_ai": "IshizuOracle",
        "ace_card": "Exodia the Forbidden One",
        "main": [
            ["Exodia the Forbidden One", 1], ["Left Arm of the Forbidden One", 1], ["Right Arm of the Forbidden One", 1],
            ["Left Leg of the Forbidden One", 1], ["Right Leg of the Forbidden One", 1],
            ["Spirit Reaper", 2], ["Big Shield Gardna", 2], ["Nimble Momonga", 2],
            ["Swords of Revealing Light", 1], ["Messenger of Peace", 2], ["Level Limit - Area B", 1],
            ["Scapegoat", 2], ["Pot of Greed", 1], ["Upstart Goblin", 3], ["Book of Moon", 2],
            ["Mystical Space Typhoon", 1], ["Heavy Storm", 1],
            ["Gravity Bind", 2], ["Waboku", 2], ["Threatening Roar", 2], ["Negate Attack", 2],
            ["Magic Cylinder", 2], ["Mirror Force", 1], ["Sakuretsu Armor", 2], ["Ceasefire", 1], ["Dust Tornado", 1],
        ],
    },
    # C03: Level 5-7 monsters are summoned without Tributes; the deck has no other monsters
    "ryuzaki_king": {
        "art": "ryuzaki", "name_en": "Ryuzaki, the Dragon King", "name_vi": "Ryuzaki Long Vương", "bot_ai": "RyuzakiKing",
        "ace_card": "Black Tyranno",
        "main": [
            ["Red-Eyes Black Dragon", 2], ["Black Tyranno", 2], ["Dark Driceratops", 2], ["Luster Dragon #2", 2],
            ["Summoned Skull", 2], ["Zaborg the Thunder Monarch", 2], ["Hyozanryu", 1], ["Serpent Night Dragon", 1],
            ["Kaiser Glider", 1], ["Mobius the Frost Monarch", 1], ["Thestalos the Firestorm Monarch", 1],
            ["Granmarg the Rock Monarch", 1], ["Airknight Parshath", 1], ["Dark Magician", 1],
            ["Pot of Greed", 1], ["Heavy Storm", 1], ["Mystical Space Typhoon", 2], ["Nobleman of Crossout", 1],
            ["Smashing Ground", 2], ["Stamping Destruction", 1], ["Premature Burial", 1], ["Snatch Steal", 1],
            ["Book of Moon", 2], ["Call of the Haunted", 1], ["Mirror Force", 1], ["Torrential Tribute", 1],
            ["Sakuretsu Armor", 2], ["Bottomless Trap Hole", 2], ["Ring of Destruction", 1],
        ],
    },
    # C04: Traps can be activated the turn they are Set; every Trap activated draws a card
    "odion_traps": {
        "art": "odion", "name_en": "Rishid, the Trap Master", "name_vi": "Rishid Bậc Thầy Bẫy", "bot_ai": "OdionTraps",
        "ace_card": "Magic Cylinder",
        "main": [
            ["Breaker the Magical Warrior", 1], ["D.D. Warrior Lady", 2], ["Spirit Reaper", 2], ["Mystic Tomato", 2],
            ["Big Shield Gardna", 1], ["Sangan", 1], ["Tribe-Infecting Virus", 1], ["Exiled Force", 1],
            ["Night Assailant", 1],
            ["Pot of Greed", 1], ["Mystical Space Typhoon", 2], ["Book of Moon", 1], ["Nobleman of Crossout", 1],
            ["Mirror Force", 1], ["Torrential Tribute", 1], ["Sakuretsu Armor", 3], ["Magic Cylinder", 2],
            ["Ring of Destruction", 1], ["Bottomless Trap Hole", 2], ["Dust Tornado", 2], ["Reckless Greed", 2],
            ["Call of the Haunted", 1], ["Trap Dustshoot", 1], ["Solemn Judgment", 1], ["Widespread Ruin", 2],
            ["Ceasefire", 2], ["Waboku", 1], ["Magical Hats", 1],
        ],
    },
    # C05: draws 2 cards in every Draw Phase
    "duke_greed": {
        "art": "duke", "name_en": "Otogi, the Greedy", "name_vi": "Otogi Kẻ Tham Lam", "bot_ai": "DukeGreed",
        "ace_card": "Black Luster Soldier - Envoy of the Beginning",
        "main": [
            ["Black Luster Soldier - Envoy of the Beginning", 1], ["Chaos Sorcerer", 1],
            ["Breaker the Magical Warrior", 1], ["Tsukuyomi", 2], ["Sangan", 1], ["Magician of Faith", 2],
            ["Airknight Parshath", 1], ["D.D. Warrior Lady", 2], ["Tribe-Infecting Virus", 1], ["Exiled Force", 1],
            ["Spirit Reaper", 1], ["Mystic Tomato", 1], ["Night Assailant", 1],
            ["Pot of Greed", 1], ["Graceful Charity", 1], ["Delinquent Duo", 1], ["Snatch Steal", 1],
            ["Premature Burial", 1], ["Heavy Storm", 1], ["Mystical Space Typhoon", 2], ["Nobleman of Crossout", 1],
            ["Book of Moon", 2], ["Smashing Ground", 1], ["Scapegoat", 2], ["Metamorphosis", 1],
            ["Torrential Tribute", 1], ["Mirror Force", 1], ["Ring of Destruction", 1], ["Sakuretsu Armor", 2],
            ["Call of the Haunted", 1], ["Solemn Judgment", 1], ["Dust Tornado", 1], ["Ceasefire", 1],
        ],
        "extra": [["Thousand-Eyes Restrict", 1]],
    },
    # C06: the first of her monsters destroyed each turn goes back to her hand
    "mai_dance": {
        "art": "mai", "name_en": "Mai, the Endless Dance", "name_vi": "Mai Vũ Điệu Bất Tận", "bot_ai": "MaiDance",
        "ace_card": "Harpie Lady Sisters",
        "main": [
            ["Harpie Lady", 1], ["Harpie Lady 1", 2], ["Harpie Lady 2", 2], ["Harpie Lady 3", 2],
            ["Harpie Lady Sisters", 1], ["Magician of Faith", 2], ["Man-Eater Bug", 2], ["Morphing Jar", 1],
            ["Old Vindictive Magician", 2], ["Hane-Hane", 2], ["Penguin Soldier", 2], ["Cyber Jar", 1],
            ["Harpie's Feather Duster", 1], ["Elegant Egotist", 1], ["Book of Moon", 2], ["Book of Taiyou", 2],
            ["Pot of Greed", 1], ["Heavy Storm", 1], ["Mystical Space Typhoon", 2], ["Nobleman of Crossout", 1],
            ["Swords of Revealing Light", 1],
            ["Mirror Force", 1], ["Sakuretsu Armor", 2], ["Torrential Tribute", 1], ["Call of the Haunted", 1],
            ["Waboku", 1], ["Bottomless Trap Hole", 1], ["Dust Tornado", 1],
        ],
    },
}

JOURNEY_BOSS_DECKS = {
    "kaiba": {
        "main": [
            ["Blue-Eyes White Dragon", 2], ["Thunder Dragon", 3], ["Black Luster Soldier - Envoy of the Beginning", 1],
            ["Chaos Sorcerer", 2], ["Blade Knight", 2], ["Spear Dragon", 2], ["Luster Dragon", 2],
            ["Breaker the Magical Warrior", 1], ["Tribe-Infecting Virus", 1], ["Sangan", 1],
            ["Magician of Faith", 2], ["D.D. Warrior Lady", 1], ["Sinister Serpent", 1],
            ["Pot of Greed", 1], ["Graceful Charity", 1], ["Delinquent Duo", 1],
            ["Raigeki", 1], ["Dark Hole", 1], ["Harpie's Feather Duster", 1], ["Heavy Storm", 1],
            ["Mystical Space Typhoon", 1], ["Change of Heart", 1], ["Snatch Steal", 1],
            ["Monster Reborn", 1], ["Premature Burial", 1], ["Book of Moon", 2], ["Enemy Controller", 1],
            ["Mirror Force", 1], ["Ring of Destruction", 1], ["Torrential Tribute", 1],
            ["Call of the Haunted", 1], ["Solemn Judgment", 1],
        ],
        "extra": [["Blue-Eyes Ultimate Dragon", 1], ["Thousand-Eyes Restrict", 1]],
    },
    "yugi": {
        "main": [
            ["Dark Magician", 2], ["Dark Magician of Chaos", 1], ["Black Luster Soldier - Envoy of the Beginning", 1],
            ["Chaos Sorcerer", 2], ["Skilled Dark Magician", 3], ["Breaker the Magical Warrior", 1],
            ["Tsukuyomi", 1], ["Apprentice Magician", 2], ["Old Vindictive Magician", 2],
            ["Magician of Faith", 2], ["Sangan", 1], ["Tribe-Infecting Virus", 1],
            ["Sinister Serpent", 1], ["Kycoo the Ghost Destroyer", 2],
            ["Pot of Greed", 1], ["Graceful Charity", 1], ["Delinquent Duo", 1],
            ["Raigeki", 1], ["Dark Hole", 1], ["Harpie's Feather Duster", 1], ["Heavy Storm", 1],
            ["Mystical Space Typhoon", 1], ["Change of Heart", 1], ["Snatch Steal", 1],
            ["Monster Reborn", 1], ["Premature Burial", 1], ["Book of Moon", 2],
            ["Metamorphosis", 1], ["Scapegoat", 2],
            ["Mirror Force", 1], ["Ring of Destruction", 1], ["Torrential Tribute", 1],
            ["Call of the Haunted", 1], ["Solemn Judgment", 1],
        ],
        "extra": [["Thousand-Eyes Restrict", 2], ["Dark Balter the Terrible", 1], ["Ryu Senshi", 1]],
    },
    "pegasus": {
        "main": [
            ["Relinquished", 3], ["Black Illusion Ritual", 3], ["Manju of the Ten Thousand Hands", 3],
            ["Senju of the Thousand Hands", 2], ["Sonic Bird", 2],
            ["Black Luster Soldier - Envoy of the Beginning", 1], ["Chaos Sorcerer", 2],
            ["Breaker the Magical Warrior", 1], ["Sangan", 1], ["Magician of Faith", 2],
            ["Tsukuyomi", 1], ["Sinister Serpent", 1], ["Thunder Dragon", 3],
            ["Pot of Greed", 1], ["Graceful Charity", 1], ["Delinquent Duo", 1],
            ["Raigeki", 1], ["Dark Hole", 1], ["Harpie's Feather Duster", 1], ["Heavy Storm", 1],
            ["Mystical Space Typhoon", 1], ["Change of Heart", 1], ["Snatch Steal", 1],
            ["Monster Reborn", 1], ["Premature Burial", 1], ["Metamorphosis", 2], ["Scapegoat", 2],
            ["Book of Moon", 2], ["Mirror Force", 1], ["Ring of Destruction", 1],
            ["Torrential Tribute", 1], ["Call of the Haunted", 1],
        ],
        "extra": [["Thousand-Eyes Restrict", 3], ["Dark Balter the Terrible", 1]],
    },
    "marik": {
        "main": [
            ["Lava Golem", 3], ["Stealth Bird", 3], ["Des Koala", 3],
            ["Spirit Reaper", 2], ["Mask of Darkness", 2], ["Morphing Jar", 1],
            ["Sangan", 1], ["Magician of Faith", 2], ["Sinister Serpent", 1],
            ["Pot of Greed", 1], ["Graceful Charity", 1], ["Delinquent Duo", 1],
            ["Raigeki", 1], ["Dark Hole", 1], ["Harpie's Feather Duster", 1],
            ["Wave-Motion Cannon", 3], ["Messenger of Peace", 2], ["Level Limit - Area B", 2],
            ["Scapegoat", 2], ["Book of Moon", 2], ["Gravity Bind", 2],
            ["Nightmare Wheel", 2], ["Magic Cylinder", 1], ["Ceasefire", 1],
            ["Mirror Force", 1], ["Ring of Destruction", 1], ["Torrential Tribute", 1],
            ["Solemn Judgment", 2],
        ],
        "extra": [],
    },
}


def card_flags(c):
    t = c["type"]
    return {
        "monster": bool(t & TYPE_MONSTER),
        "normal": bool(t & TYPE_NORMAL),
    }


# Journey-only changes to an enemy's deck from bot_deck_specs.json (the Campaign keeps the original):
# name -> new count (0 removes it). Attack locks make a duel drag on far past 20 turns (pace lab,
# tools/journey_sim/pace.py, 2026-12-13), so Strings and Paradox keep one of each and get attackers instead.
JOURNEY_DECK_EDITS = {
    "strings": {"Messenger of Peace": 1, "Gravity Bind": 1, "Level Limit - Area B": 1, "Infinite Cards": 0,
                "Worm Drake": 3, "Abyss Soldier": 3, "Tribe-Infecting Virus": 2, "Penguin Soldier": 3, "Mystical Space Typhoon": 1, "Fissure": 1},
    "paradox": {"Gravity Bind": 1, "Labyrinth Wall": 2, "Giant Soldier of Stone": 2,
                "Wall Shadow": 2, "Mystical Space Typhoon": 1, "Fissure": 1},
}


# LP multiplier of enemies whose deck stalls by design (pace lab: still the longest duels after the deck edits)
JOURNEY_LP_FACTOR = {"strings": 0.8, "pegasus": 0.9}


def edited_deck(sid, pairs):
    edits = JOURNEY_DECK_EDITS.get(sid)
    if not edits:
        return pairs
    out, seen = [], set()
    for n, k in pairs:
        seen.add(n)
        k = edits.get(n, k)
        if k:
            out.append([n, k])
    out += [[n, k] for n, k in edits.items() if n not in seen and k]
    return out


def build_enemy_decks(specs):
    normals = [c for c in catalog if c["type"] & TYPE_MONSTER and c["type"] & TYPE_NORMAL
               and not c["type"] & (TYPE_FUSION | TYPE_RITUAL | TYPE_TOKEN)]
    out = []
    spec_by_id = {s["id"]: s for s in [*specs, *WORLD_SPECS]}
    for kind, ids in [*ENEMY_POOLS.items(), *WORLD_ENEMIES.items()]:
        for sid in ids:
            s = spec_by_id.get(sid)
            if not s:
                missing.append(f"spec:{sid}")
                continue
            full = [(n, k) for n, k in edited_deck(sid, s["deck_main"]) if n in BY_NAME]
            ids_full = expand(full)
            assert sid not in JOURNEY_DECK_EDITS or len(ids_full) == 40, f"{sid}: {len(ids_full)} cards"
            missing.extend(f"deck-edit:{n}" for n in JOURNEY_DECK_EDITS.get(sid, {}) if n not in BY_NAME)
            attrs = {}
            races = {}
            for i in ids_full:
                c = BY_ID[i]
                if c["type"] & TYPE_MONSTER:
                    attrs[c["attribute"]] = attrs.get(c["attribute"], 0) + 1
                    races[c["race"]] = races.get(c["race"], 0) + 1
            top_attr = max(attrs, key=attrs.get) if attrs else 1
            top_race = max(races, key=races.get) if races else 1
            themed = sorted(
                [c for c in normals if c["level"] <= 4 and (c["attribute"] == top_attr or c["race"] == top_race)],
                key=lambda c: (-(c["race"] == top_race), -c["atk"]))
            sig = [(n, k) for n, k in full if n not in STAPLES]
            sig_ids = expand(sig)

            decks = {}
            if kind == "fight":
                # easy: themed Normal monsters (ATK <= 1800) + basic S/T, ~26 cards
                easy_mon = [c["id"] for c in themed if c["atk"] <= 1800][:10]
                easy = []
                for i in easy_mon:
                    easy += [i, i]
                easy = easy[:20]
                filler = [c["id"] for c in normals if c["level"] <= 4 and 1200 <= c["atk"] <= 1700]
                k = 0
                while len(easy) < 20 and filler:
                    easy.append(filler[k % len(filler)]); k += 1
                easy += expand([[n, 1] for n in BASIC_ST[:6]])
                decks["easy"] = easy
                # mid: signature (non-staple) cards + themed normals, 30-34 cards
                sig_mon = [i for i in sig_ids if BY_ID[i]["type"] & TYPE_MONSTER][:16]
                sig_st = [i for i in sig_ids if not BY_ID[i]["type"] & TYPE_MONSTER][:8]
                mid = sig_mon + sig_st
                for c in themed:
                    if len(mid) >= 32:
                        break
                    mid += [c["id"]]
                decks["mid"] = mid
                decks["full"] = ids_full
            else:
                # elite/boss: strong full deck (bosses use upgraded Journey lists)
                if sid in JOURNEY_BOSS_DECKS:
                    decks["full"] = expand(JOURNEY_BOSS_DECKS[sid]["main"])
                else:
                    decks["full"] = ids_full
            if sid in LATE_CUTS:
                decks["late"] = late_deck(kind, sid, decks["full"])
            extra_list = JOURNEY_BOSS_DECKS[sid]["extra"] if sid in JOURNEY_BOSS_DECKS else s.get("deck_extra", [])
            out.append({
                "id": sid, "kind": kind,
                "name_en": s["name_en"], "name_vi": s["name_vi"],
                "bot_ai": s.get("bot_ai", "GoatControl"),
                "ace_card": cid(s["ace_card"]) if s.get("ace_card") else None,
                "decks": decks,
                "extra": expand([(n, k) for n, k in extra_list if n in BY_NAME]),
                **({"rage": [cid(n) for n in ENEMY_RAGE[sid]]} if sid in ENEMY_RAGE else {}),
                **({"lp_factor": JOURNEY_LP_FACTOR[sid]} if sid in JOURNEY_LP_FACTOR else {}),
            })
    for sid, s in SPECIAL_ENEMIES.items():
        main = expand(s["main"])
        assert len(main) == 40, f"special {sid}: {len(main)} main cards"
        out.append({
            "id": sid, "kind": "elite", "special": True, "art": s["art"],
            "name_en": s["name_en"], "name_vi": s["name_vi"],
            "bot_ai": s["bot_ai"],
            "ace_card": cid(s["ace_card"]),
            "decks": {"full": main},
            "extra": expand(s.get("extra", [])),
        })
    return out


# =====================================================================
# 6. Templates (character + meta) for reward similarity
# =====================================================================
def build_templates(specs, phantoms):
    out = []
    for s in specs:
        out.append({"id": f"char:{s['id']}", "source": "character",
                    "main": expand([(n, k) for n, k in s["deck_main"] if n in BY_NAME]),
                    "extra": expand([(n, k) for n, k in s.get("deck_extra", []) if n in BY_NAME])})
    for p in phantoms:
        out.append({"id": f"meta:{p['id']}", "source": "meta",
                    "main": expand([(n, k) for n, k in p["main"] if n in BY_NAME]),
                    "extra": expand([(n, k) for n, k in p.get("extra", []) if n in BY_NAME])})
    return out


# =====================================================================
# 6b. Starting packs: the run starts by opening 6 packs (1 of 5 each time, 5 random cards each)
# =====================================================================
# Tribe packs are a theme (monster Types) and the list of cards it can give: Main Deck monsters of
# those Types (mostly Level 1-4, a few Level 5-6 and 7+ for Tribute Summons) and Spells/Traps from the
# template decks built around them. Only cards unlimited in Goat ("medium power": no Pot of Greed,
# Raigeki, ...). Types are cdb race bits.
PACKS = [
    ("dragon", "🐉", "Long tộc", "Dragons", [0x2000]),
    ("warrior", "⚔", "Chiến binh", "Warriors", [0x1]),
    ("caster", "🔮", "Pháp sư", "Spellcasters", [0x2]),
    ("fiend", "😈", "Ác quỷ", "Fiends", [0x8]),
    ("machine", "⚙", "Cỗ máy", "Machines", [0x20]),
    ("beast", "🐺", "Dã thú", "Beasts", [0x4000, 0x8000]),
    ("sea", "🌊", "Biển cả", "The Deep Sea", [0x40, 0x20000, 0x40000]),
    ("swarm", "🐞", "Côn trùng & Cây cỏ", "Insects & Plants", [0x800, 0x400, 0x80000]),
    ("fairy", "👼", "Tiên", "Fairies", [0x4]),
    ("zombie", "💀", "Xác sống", "Zombies", [0x10]),
    ("sky", "🦅", "Bầu trời", "The Sky", [0x200, 0x1000]),
    ("earth", "🌋", "Đá & Lửa", "Rock & Fire", [0x100, 0x80, 0x10000]),
]
# monsters of a tribe pack by Level: (lowest, highest, how many)
PACK_LEVELS = [(1, 3, 6), (4, 4, 6), (5, 6, 4), (7, 12, 2)]
PACK_SPELLS_TRAPS = 8
# How many strong Level 6+ monsters of the tribe a "boss card" gift picks from
PACK_BOSSES = 3
# The tribe sigil of each tribe pack (data/journey/environments.json, +ATK/DEF): it is what the first sigil offer
# weighs by packs opened (startWeight). Not a gift any more.
PACK_SIGIL = {"dragon": "B42", "warrior": "B40", "caster": "B41", "fiend": "B43", "machine": "B44", "beast": "B45",
              "sea": "B65", "swarm": "B66", "fairy": "B67", "zombie": "B46", "sky": "B68", "earth": "B69"}
# The 3 sigils of each pack (2026-12-18, plan.md 2.2): only pack combos give them, plus rare finds on a run
# (start_packs.pack_sigil in economy.json). Tribe packs: the mechanic sigil B70-B81 and two new ones.
PACK_SIGILS = {
    "burn": ["B82", "B83", "B84"], "flip": ["B85", "B86", "B87"], "monarch": ["B88", "B89", "B90"],
    "chaos": ["B91", "B92", "B93"], "equip": ["B94", "B95", "B96"], "zoo": ["B97", "B98", "B99"],
    "ninja": ["B100", "B101", "B102"], "skilldrain": ["B103", "B104", "B105"], "pacman": ["B106", "B107", "B108"],
    "goat": ["B109", "B110", "B111"],
    "dragon": ["B70", "B112", "B113"], "warrior": ["B71", "B114", "B115"], "caster": ["B72", "B116", "B117"],
    "fiend": ["B73", "B118", "B119"], "machine": ["B74", "B120", "B121"], "beast": ["B75", "B122", "B123"],
    "zombie": ["B76", "B124", "B125"], "sea": ["B77", "B126", "B127"], "swarm": ["B78", "B128", "B129"],
    "fairy": ["B79", "B130", "B131"], "sky": ["B80", "B132", "B133"], "earth": ["B81", "B134", "B135"],
}
# "Glue" cards that tie a pack together: searchers and tribe Equips. They only have to work with the pack's own
# cards (searchers need at least PACK_GLUE_TARGETS targets there), and replace the weakest cards of the pick.
PACK_GLUE = {
    "dragon": ["Masked Dragon", "Dragon Treasure", "Big Bang Shot", "Fairy Meteor Crush"],
    "warrior": ["Legendary Sword", "The Warrior Returning Alive", "D.D. Survivor", "Monster Reincarnation"],
    "caster": ["Apprentice Magician", "Book of Secret Arts"],
    "fiend": ["Mystic Tomato", "Dark Energy", "Coffin Seller", "Cemetary Bomb", "Dark Room of Nightmare", "Just Desserts"],
    "machine": ["Machine Conversion Factory", "Limiter Removal", "KA-2 Des Scissors", "Needle Burrower", "Dark Room of Nightmare"],
    "beast": ["Giant Rat", "Beast Fangs", "Big Bang Shot", "Dark Cat with White Tail", "Desertapir"],
    "sea": ["Mother Grizzly", "Power of Kaishin", "Penguin Soldier", "Nightmare Penguin", "Man-Eater Bug", "Book of Moon", "Book of Taiyou"],
    "swarm": ["Howling Insect", "Laser Cannon Armor"],
    "fairy": ["Shining Angel", "Silver Bow and Arrow", "Fire Princess", "Solemn Wishes", "Solar Ray", "Just Desserts", "Dark Room of Nightmare",
              "Poison of the Old Man"],
    "zombie": ["Pyramid Turtle", "Violet Crystal", "Des Lacooda", "Royal Keeper", "Poison Mummy", "Wandering Mummy", "Book of Moon"],
    "sky": ["Flying Kamakiri #1", "Follow Wind", "Big Bang Shot", "Fairy Meteor Crush", "Horn of the Unicorn"],
    "earth": ["Giant Rat", "Raise Body Heat", "Solar Flare Dragon", "Lady Assailant of Flames", "Meteor of Destruction", "Wave-Motion Cannon"],
}
PACK_GLUE_TARGETS = 3
# searcher -> does `c` count as one of its targets
PACK_SEARCH = {
    "Masked Dragon": lambda c: c["race"] == 0x2000 and c["atk"] <= 1500,
    "Apprentice Magician": lambda c: c["race"] == 0x2 and c["level"] <= 2,
    "Mystic Tomato": lambda c: c["attribute"] == 0x20 and c["atk"] <= 1500,
    "Giant Rat": lambda c: c["attribute"] == 0x1 and c["atk"] <= 1500,
    "Mother Grizzly": lambda c: c["attribute"] == 0x2 and c["atk"] <= 1500,
    "Howling Insect": lambda c: c["race"] == 0x800 and c["atk"] <= 1500,
    "Shining Angel": lambda c: c["attribute"] == 0x10 and c["atk"] <= 1500,
    "Pyramid Turtle": lambda c: c["race"] == 0x10 and c["def"] <= 2000,
    "Flying Kamakiri #1": lambda c: c["attribute"] == 0x8 and c["atk"] <= 1500,
}

# Deck packs (2026-12-18): one Goat meta deck each, by hand. Every card still has to pass neutral_card()
# (the user: pack cards never name another card), except DECK_PACK_ALLOW: cards the old tribe packs skipped
# only for being situational, which these decks are built around.
DECK_PACK_ALLOW = {"Metamorphosis", "Skill Drain", "Soul Exchange", "Ultimate Offering", "Berserk Gorilla", "Gilasaurus"}
DECK_PACKS = [
    ("burn", "🔥", "Hỏa công", "Burn",
     ["Stealth Bird", "Des Koala", "Solar Flare Dragon", "Fire Princess", "Bowganian", "Cannon Soldier", "Giant Germ",
      "Mask of Darkness", "Spirit Reaper", "Ultimate Baseball Kid", "Catapult Turtle", "Mr. Volcano", "Twin-Headed Fire Dragon",
      "Barrel Dragon",
      "Wave-Motion Cannon", "Just Desserts", "Secret Barrel", "Ookazi", "Tremendous Fire", "Hinotama", "Poison of the Old Man",
      "Magic Cylinder", "Dark Room of Nightmare", "Scapegoat"],
     ["Barrel Dragon", "Thestalos the Firestorm Monarch", "Infernal Flame Emperor"]),
    ("flip", "🎭", "Lật úp", "Flip Control",
     ["Magician of Faith", "Tsukuyomi", "Mask of Darkness", "Night Assailant", "Penguin Soldier", "Hane-Hane",
      "Old Vindictive Magician", "Man-Eater Bug", "Morphing Jar", "Golem Sentry", "Guardian Sphinx", "Moai Interceptor Cannons",
      "Criosphinx", "Neo Aqua Madoor",
      "Book of Moon", "Book of Taiyou", "Time Seal", "Soul Reversal", "Scapegoat", "Metamorphosis", "Stop Defense",
      "Swords of Concealing Light"],
     ["Guardian Sphinx", "Moai Interceptor Cannons", "Hieracosphinx"]),
    ("monarch", "👑", "Đế vương", "Monarchs",
     ["Zaborg the Thunder Monarch", "Mobius the Frost Monarch", "Thestalos the Firestorm Monarch", "Granmarg the Rock Monarch",
      "Airknight Parshath", "Magician of Faith", "Spirit Reaper", "Apprentice Magician", "Old Vindictive Magician",
      "D.D. Scout Plane", "Sinister Serpent", "Mystic Tomato", "Giant Rat", "Mother Grizzly", "Kuriboh",
      "Soul Exchange", "Brain Control", "Enemy Controller", "Book of Moon", "Creature Swap", "Ultimate Offering",
      "Smashing Ground", "Dust Tornado"],
     ["Jinzo", "Dark Ruler Ha Des", "Summoned Skull"]),
    ("chaos", "☯", "Hỗn mang", "Chaos",
     ["Thunder Dragon", "Luminous Soldier", "Penumbral Soldier Lady", "D.D. Warrior Lady", "Blade Knight",
      "Kycoo the Ghost Destroyer", "Magician of Faith", "Tsukuyomi", "Night Assailant", "Shining Angel", "Mystic Tomato",
      "Magical Merchant", "Sinister Serpent", "Neo the Magic Swordsman",
      "Book of Moon", "Scapegoat", "Metamorphosis", "Dimension Fusion", "Nobleman of Crossout", "Dust Tornado",
      "Smashing Ground", "Sakuretsu Armor"],
     ["Black Luster Soldier - Envoy of the Beginning", "Dark Magician of Chaos", "Chaos Sorcerer"]),
    ("equip", "🗡", "Trang bị", "Equip Beatdown",
     ["Armed Samurai - Ben Kei", "Mataza the Zapper", "Hayabusa Knight", "Insect Knight", "Command Knight", "Blade Knight",
      "Gemini Elf", "Vampire Lady", "Mystic Tomato", "Neo the Magic Swordsman", "Marauding Captain", "Little-Winguard",
      "Freed the Matchless General", "Kaiser Glider", "Swift Gaia the Fierce Knight",
      "Axe of Despair", "Malevolent Nuzzler", "Big Bang Shot", "Mask of Brutality", "United We Stand", "Mage Power",
      "Fairy Meteor Crush", "Black Pendant", "Horn of the Unicorn", "Megamorph"],
     ["Buster Blader", "Freed the Matchless General", "Dark Ruler Ha Des"]),
    ("zoo", "🦍", "Mãnh thú", "Zoo Beatdown",
     ["Bazoo the Soul-Eater", "Berserk Gorilla", "Enraged Battle Ox", "Pitch-Black Warwolf", "Chiron the Mage", "Giant Rat",
      "Gyaku-Gire Panda", "Des Wombat", "Nimble Momonga", "Mad Sword Beast", "Big-Tusked Mammoth", "Ghost Knight of Jackal",
      "Two Thousand Needles", "Big Koala", "Mystical Knight of Jackal",
      "Smashing Ground", "Creature Swap", "Monster Reincarnation", "Sakuretsu Armor", "Book of Moon", "Dust Tornado"],
     ["Behemoth the King of All Animals", "Big Koala", "Mystical Knight of Jackal"]),
    ("ninja", "🌀", "Ninja thứ nguyên", "Dimension Ninjas",
     ["Strike Ninja", "Mystic Tomato", "D.D. Scout Plane", "Don Zaloog", "Spirit Reaper", "D.D. Warrior Lady", "D.D. Assailant",
      "D.D. Survivor", "Shining Angel", "Lady Ninja Yae", "Armed Ninja", "D.D. Crazy Beast", "Different Dimension Dragon",
      "Ninja Grandmaster Sasuke", "Kycoo the Ghost Destroyer", "Penumbral Soldier Lady",
      "Dimension Fusion", "Shift", "Different Dimension Gate", "Book of Moon", "Dust Tornado", "Sakuretsu Armor"],
     ["Different Dimension Dragon", "Dark Ruler Ha Des", "Kaiser Glider"]),
    ("skilldrain", "🚫", "Phong ấn", "Skill Drain Beatdown",
     ["Goblin Attack Force", "Zombyra the Dark", "Giant Orc", "Berserk Gorilla", "Mad Dog of Darkness",
      "Insect Knight", "Spear Dragon", "Archfiend Soldier", "Sonic Duck", "Dark Ruler Ha Des",
      "Ryu Kokki", "Summoned Skull", "Fusilier Dragon, the Dual-Mode Beast",
      "Skill Drain", "Solemn Judgment", "Smashing Ground", "Book of Moon", "Sakuretsu Armor", "Just Desserts",
      "Secret Barrel", "Tremendous Fire", "Ookazi", "Meteor of Destruction"],
     ["Fusilier Dragon, the Dual-Mode Beast", "Tyrant Dragon", "Dark Ruler Ha Des"]),
    ("pacman", "👻", "Pacman", "Pacman",
     ["Des Lacooda", "Stealth Bird", "Swarm of Scarabs", "Swarm of Locusts", "Tsukuyomi", "Penguin Soldier",
      "Des Koala", "Spirit Reaper", "Magician of Faith", "Golem Sentry", "Guardian Sphinx", "Moai Interceptor Cannons",
      "Criosphinx", "Hieracosphinx", "Dark Jeroid",
      "Wave-Motion Cannon", "Book of Moon", "Book of Taiyou", "Solemn Judgment", "Just Desserts", "Secret Barrel",
      "Threatening Roar"],
     ["Guardian Sphinx", "Criosphinx", "Moai Interceptor Cannons"]),
    ("goat", "🐐", "Dê kiểm soát", "Goat Control",
     ["Airknight Parshath", "Tsukuyomi", "Magician of Faith", "Asura Priest", "Spirit Reaper", "Night Assailant",
      "D.D. Warrior Lady", "Kycoo the Ghost Destroyer", "Blade Knight", "Sinister Serpent", "Exiled Force",
      "Thousand-Eyes Idol", "Luminous Soldier",
      "Scapegoat", "Metamorphosis", "Book of Moon", "Smashing Ground", "Sakuretsu Armor", "Book of Taiyou",
      "Solemn Judgment", "Nobleman of Crossout", "Enemy Controller"],
     ["Black Luster Soldier - Envoy of the Beginning", "Airknight Parshath", "Chaos Sorcerer"]),
]

# Families ("hệ", 2026-12-22): each pack belongs to 2 of these 6. Opening 3 / 5 DIFFERENT packs of one family gives
# its sigil (economy.json start_packs.traits), so a mixed draft is worth something too. `cards` are the link cards:
# from round 2 one card of each pack is chosen from 3 of them.
TRAITS = [
    ("combat", "⚔", "Giao chiến", "Combat", "B136",
     ["Big Bang Shot", "Fairy Meteor Crush", "Horn of the Unicorn", "Axe of Despair", "Rush Recklessly", "Goblin Attack Force",
      "Spear Dragon", "Mataza the Zapper", "Berserk Gorilla", "D.D. Assailant", "Enraged Battle Ox", "Command Knight"]),
    ("flip", "🎭", "Úp lật", "Flip", "B137",
     ["Book of Moon", "Book of Taiyou", "Swords of Concealing Light", "Magician of Faith", "Tsukuyomi", "Man-Eater Bug",
      "Penguin Soldier", "Swarm of Locusts", "Des Lacooda", "Old Vindictive Magician", "Guardian Sphinx", "Mask of Darkness"]),
    ("spell", "📜", "Phép thuật", "Spells", "B138",
     ["Magical Marionette", "Apprentice Magician", "Magician of Faith", "Maha Vailo", "Book of Moon", "Smashing Ground",
      "Scapegoat", "Giant Trunade", "Enemy Controller", "Black Pendant", "Fissure", "Rush Recklessly"]),
    ("tribute", "👑", "Hiến tế", "Tribute", "B139",
     ["Soul Exchange", "Brain Control", "Scapegoat", "Enemy Controller", "Zaborg the Thunder Monarch", "Mobius the Frost Monarch",
      "Thestalos the Firestorm Monarch", "Granmarg the Rock Monarch", "Airknight Parshath", "Spirit Reaper",
      "Giant Germ", "Mystic Tomato"]),
    ("grave", "⚰", "Mộ địa", "Graveyard", "B140",
     ["Mystic Tomato", "Shining Angel", "Giant Rat", "Mother Grizzly", "Pyramid Turtle", "Bazoo the Soul-Eater",
      "Kycoo the Ghost Destroyer", "D.D. Survivor", "Don Zaloog", "Monster Reincarnation", "Coffin Seller", "Dimension Fusion"]),
    ("burn", "🔥", "Thiêu đốt", "Burn", "B141",
     ["Dark Room of Nightmare", "Just Desserts", "Secret Barrel", "Poison of the Old Man", "Wave-Motion Cannon", "Ookazi",
      "Tremendous Fire", "Solar Flare Dragon", "Cannon Soldier", "Stealth Bird", "Bowganian", "Des Koala"]),
]
PACK_TRAITS = {
    "dragon": ["combat", "tribute"], "warrior": ["combat", "grave"], "caster": ["spell", "flip"], "fiend": ["grave", "burn"],
    "machine": ["tribute", "burn"], "beast": ["combat", "flip"], "sea": ["tribute", "flip"], "swarm": ["flip", "grave"],
    "fairy": ["tribute", "burn"], "zombie": ["grave", "flip"], "sky": ["combat", "tribute"], "earth": ["tribute", "burn"],
    "burn": ["burn", "spell"], "flip": ["flip", "spell"], "monarch": ["tribute", "spell"], "chaos": ["grave", "spell"],
    "equip": ["combat", "spell"], "zoo": ["combat", "grave"], "ninja": ["grave", "combat"], "skilldrain": ["combat", "burn"],
    "pacman": ["flip", "burn"], "goat": ["spell", "flip"],
}
# Every pack must hold at least this many cards that really do what its family is about (trait_fit).
TRAIT_MIN_CARDS = 5
_NOT_FLIP = {"Trap Hole", "Bottomless Trap Hole", "Acid Trap Hole", "Scapegoat", "Nobleman of Crossout", "Blade Knight",
             "Great Long Nose", "Dark Dust Spirit", "Asura Priest"}


def trait_fit(c, trait):
    """Does the card work towards the family?"""
    d, t = c["desc_en"], c["type"]
    mon = t & TYPE_MONSTER
    if trait == "combat":
        return bool(mon and c["level"] <= 4 and c["atk"] >= 1700 or re.search(
            r"piercing|battle damage to your opponent|destroys .{0,40}by battle|attack twice|equipped monster gains", d, re.I))
    if trait == "tribute":
        return bool(mon and c["level"] >= 5 or re.search(r"tribute summon|2 tributes|monster token|take control", d, re.I)
                    or c["name_en"] == "Soul Exchange")
    if trait == "burn":
        return bool(re.search(r"inflict[^.]{0,60}damage", re.sub(r"inflicts? (piercing )?battle damage", "", d, flags=re.I), re.I))
    if trait == "flip":
        return c["name_en"] not in _NOT_FLIP and bool(t & TYPE_FLIP or re.search(r"\bflip|face-down", d, re.I))
    if trait == "spell":
        return bool(t & TYPE_SPELL or mon and re.search(r"spell card|spell counter", d, re.I))
    if trait == "grave":
        return bool(re.search(r"graveyard|\bGY\b|remove[^.]*from play|banish", d, re.I))
    raise ValueError(trait)


def build_traits():
    out = []
    for tid, icon, nv, ne, sigil, names in TRAITS:
        for n in names:
            c = BY_NAME.get(n)
            assert c, f"trait {tid}: {n} is not in the Goat pool"
            assert c.get("limit_strict", 0) == 3, f"trait {tid}: {n} is not unlimited"
            assert neutral_card(c, DECK_PACK_ALLOW), f"trait {tid}: {n} is not neutral"
        out.append({"id": tid, "icon": icon, "name_vi": nv, "name_en": ne, "sigil": sigil, "cards": [BY_NAME[n]["id"] for n in names]})
    return out


# Pack cards must be neutral: playable in any deck the 6 packs make, no strict conditions. Filtered by
# rule in neutral_card() (names other cards, cannot be Normal Summoned, Spell/Trap tied to one Type) and
# by name below.
# Spells/Traps: need cards a pack cannot give, are locks that stall the duel, or are too situational
PACK_ST_SKIP = {"Polymerization", "Fusion Gate", "Fusion Sage", "Ritual Weapon", "Contract with the Abyss",
                "Exchange of the Spirit", "Last Turn", "Dark Magic Attack", "Thousand Knives", "Triangle Ecstasy Spark",
                "Elegant Egotist", "The Flute of Summoning Dragon", "Toon World", "Shadow Spell",
                "Metamorphosis", "Second Coin Toss", "Infinite Cards", "Card of Safe Return", "Jam Breeding Machine",
                "Mask of Restrict", "Skill Drain", "Return from the Different Dimension", "Last Will", "Cold Wave",
                "Ectoplasmer", "Messenger of Peace", "Mirror Wall", "DNA Surgery", "Soul Release",
                "Blast Held by a Tribute", "Royal Decree", "Zero Gravity", "Gravity Bind", "Level Limit - Area B",
                "Swords of Revealing Light", "Spell Canceller", "Rivalry of Warlords", "Gozen Match", "Ultimate Offering",
                "Magical Hats", "Ojama Trio", "The Sanctuary in the Sky", "Salvage", "Terraforming", "Soul Exchange"}
# Monsters: drawbacks that kill or lose the card, or effects that only work with a named card or Ritual;
# from 2026-12-18 also weak or awkward Tribute monsters the Level 5+ slots would pick
PACK_MON_SKIP = {"Nuvia the Wicked", "Berserk Gorilla", "Shadowknight Archfiend", "Thunder Nyan Nyan", "Armor Exe",
                 "Gaia Soul the Combustible Collective", "Jirai Gumo", "Parasite Paracide", "Gilasaurus",
                 "Emissary of the Afterlife", "King of the Swamp", "Manju of the Ten Thousand Hands",
                 "Senju of the Thousand Hands", "Sonic Bird", "Susa Soldier", "Castle of Dark Illusions", "Lekunga",
                 "Lava Golem", "The Bistro Butcher", "The Immortal of Thunder", "Arsenal Bug", "Rescue Cat",
                 "Heavy Mech Support Platform",
                 "Maju Garzett", "Ultimate Obedient Fiend", "Insect Queen", "Aitsu", "Metallizing Parasite - Lunatite",
                 "Millennium Shield", "Labyrinth Wall", "Woodborg Inpachi", "Batteryman AA", "Hade-Hane",
                 "Moisture Creature", "Mind on Air"}
_RACE_WORDS = (r"dragon|warrior|spellcaster|fiend|machine|beast|beast-warrior|winged beast|insect|zombie|fairy|"
               r"dinosaur|reptile|pyro|aqua|plant|thunder|rock|sea serpent|fish|psychic")
_RACE_LOCK = re.compile(r"\b(" + _RACE_WORDS + r")(-type)? (monster|card)", re.I)
# "(This card is always treated as an "Archfiend" card.)": a label, not a card it needs
_TREATED_AS = re.compile(r"\(This card is (always|also) treated as [^)]*\)", re.I)


def neutral_card(c, allow=()):
    """A card that works in any pack-built deck: names no other card, can be Normal Summoned, and (for a
    Spell/Trap other than a Field Spell) is not tied to one monster Type."""
    name = c["name_en"]
    d = _TREATED_AS.sub("", c["desc_en"])
    if name in allow:
        return True
    if name in PACK_ST_SKIP or name in PACK_MON_SKIP:
        return False
    for q in re.findall(r'"([^"]+)"', d):
        if q != name and "Token" not in q and not (q == "Umi" and c["type"] & TYPE_FIELD):
            return False
    if c["type"] & TYPE_MONSTER:
        return "cannot be normal summoned" not in d.lower()
    if c["type"] & TYPE_FIELD:
        return True
    return not _RACE_LOCK.search(d)


def plain_monster(c, lo=1, hi=12):
    t = c["type"]
    return (t & TYPE_MONSTER and not t & (TYPE_FUSION | TYPE_RITUAL | TYPE_TOKEN | TYPE_TRAPMONSTER | TYPE_TOON)
            and lo <= c["level"] <= hi and c.get("limit_strict", 0) == 3 and c["id"] < 100000000
            and c["atk"] >= 0 and neutral_card(c))


def build_packs(templates):
    def plain_st(c):
        t = c["type"]
        return (t & (TYPE_SPELL | TYPE_TRAP) and not (t & TYPE_SPELL and t & TYPE_RITUAL)
                and c.get("limit_strict", 0) == 3 and c["id"] < 100000000 and neutral_card(c))

    used = {}  # card id -> number of template decks that play it
    for tpl in templates:
        for i in set(tpl["main"]):
            used[i] = used.get(i, 0) + 1
    out = []
    for pid, icon, nv, ne, races in PACKS:
        race_bits = 0
        for r in races:
            race_bits |= r
        glue = PACK_GLUE[pid]
        # played in template decks first, then the strongest; one artwork per card; per Level band
        seen, bands = set(), []
        for lo, hi, n in PACK_LEVELS:
            mons = [c for c in catalog if plain_monster(c, lo, hi) and c["race"] & race_bits]
            mons.sort(key=lambda c: (-used.get(c["id"], 0), -(c["atk"] or 0), c["id"]))
            band = []
            for c in mons:
                if c["rule_alias"] in seen:
                    continue
                if len(band) == n and c["name_en"] not in glue:
                    continue
                seen.add(c["rule_alias"])
                band.append(c["id"])
            # glue of another Type (Mystic Tomato is a Plant) joins the band of its Level
            for name in glue:
                g = BY_NAME[name]
                if g["type"] & TYPE_MONSTER and lo <= g["level"] <= hi and g["id"] not in band:
                    seen.add(g["rule_alias"])
                    band.append(g["id"])
            # glue monsters of this band push out its weakest other cards
            while len(band) > n:
                drop = next(i for i in range(len(band) - 1, -1, -1) if BY_ID[band[i]]["name_en"] not in glue)
                seen.discard(BY_ID[band[drop]]["rule_alias"])
                band.pop(drop)
            bands.append(band)
        pick = [i for b in bands for i in b]
        # Spells/Traps of the templates whose monsters are mostly of these Types
        st_score = {}
        for tpl in templates:
            ids = [BY_ID[i] for i in tpl["main"] if i in BY_ID]
            monsters = [c for c in ids if c["type"] & TYPE_MONSTER]
            if not monsters:
                continue
            share = sum(1 for c in monsters if c["race"] & race_bits) / len(monsters)
            if share < 0.3:
                continue
            for c in ids:
                if plain_st(c):
                    st_score[c["id"]] = st_score.get(c["id"], 0) + share
        sts = sorted(st_score, key=lambda i: (-st_score[i], i))
        if len(sts) < PACK_SPELLS_TRAPS:  # top up with the Spells/Traps most played anywhere
            extra = sorted((i for i in used if i in BY_ID and plain_st(BY_ID[i]) and i not in sts), key=lambda i: (-used[i], i))
            sts += extra[: PACK_SPELLS_TRAPS - len(sts)]
        sts = sts[:PACK_SPELLS_TRAPS]
        for name in glue:
            c = BY_NAME[name]
            assert c.get("limit_strict", 0) == 3, f"pack {pid}: {name} is not unlimited"
            if c["type"] & TYPE_MONSTER:
                assert c["id"] in pick, f"pack {pid}: glue monster {name} not picked"
                continue
            if c["id"] in sts:
                continue
            # replace the last (weakest) Spell/Trap that is not itself glue
            drop = next(i for i in range(len(sts) - 1, -1, -1) if BY_ID[sts[i]]["name_en"] not in glue)
            sts[drop] = c["id"]
        cards = pick + sts
        for name in glue:
            if name in PACK_SEARCH:
                n = sum(1 for i in pick if PACK_SEARCH[name](BY_ID[i]))
                assert n >= PACK_GLUE_TARGETS, f"pack {pid}: {name} has only {n} targets"
        assert len(cards) >= 20, f"pack {pid}: only {len(cards)} cards"
        # boss cards: the strongest Level 6+ monsters of the tribe, those the pack does not give first
        strong = [c for c in catalog if plain_monster(c, 6, 12) and c["race"] & race_bits]
        strong.sort(key=lambda c: (c["id"] in cards, -(c["atk"] or 0), c["id"]))
        boss, seen_b = [], set()
        for c in strong:
            if c["rule_alias"] not in seen_b and len(boss) < PACK_BOSSES:
                seen_b.add(c["rule_alias"])
                boss.append(c["id"])
        out.append({"id": pid, "kind": "tribe", "icon": icon, "name_vi": nv, "name_en": ne, "sigil": PACK_SIGIL[pid],
                    "sigils": PACK_SIGILS[pid], "boss": boss, "cards": cards})
    for pid, icon, nv, ne, names, bosses in DECK_PACKS:
        cards = []
        for name in names:
            c = BY_NAME.get(name)
            assert c, f"deck pack {pid}: {name} is not in the Goat pool"
            assert neutral_card(c, DECK_PACK_ALLOW), f"deck pack {pid}: {name} is not neutral"
            assert c["id"] not in cards, f"deck pack {pid}: {name} twice"
            cards.append(c["id"])
        assert len(cards) >= 20, f"deck pack {pid}: only {len(cards)} cards"
        boss = [BY_NAME[n]["id"] for n in bosses]
        out.append({"id": pid, "kind": "deck", "icon": icon, "name_vi": nv, "name_en": ne,
                    "sigils": PACK_SIGILS[pid], "boss": boss, "cards": cards})
    for p in out:
        p["cards"] = PS.swap_pack(p["id"], p["cards"], BY_NAME, BY_ID)
        p["style"] = PS.STYLES[p["id"]]
        if p["id"] in PS.EASY:
            p["easy"] = True
        p["traits"] = PACK_TRAITS[p["id"]]
        for tr in p["traits"]:
            n = sum(1 for i in p["cards"] if trait_fit(BY_ID[i], tr))
            assert n >= TRAIT_MIN_CARDS, f"pack {p['id']}: only {n} {tr} cards"
    return out


def build_links():
    """Card id -> ids of the cards its text names (Lord of D. for The Flute of Summoning Dragon). Rewards
    and shops offer such a card a bit more often once the deck holds a card it names."""
    links = {}
    for c in catalog:
        if c["id"] >= 100000000 or c["type"] & TYPE_TOKEN:
            continue
        named = []
        for q in re.findall(r'"([^"]+)"', _TREATED_AS.sub("", c["desc_en"])):
            n = BY_NAME.get(q)
            if n and n["id"] != c["id"] and not n["type"] & TYPE_TOKEN and n["id"] not in named:
                named.append(n["id"])
        if named:
            links[str(c["id"])] = named
    return links

# =====================================================================
# 7. Fusion & Ritual bundles
# =====================================================================
CONTACT_FUSIONS = {"XY-Dragon Cannon", "XYZ-Dragon Cannon", "XZ-Tank Cannon", "YZ-Tank Dragon"}
RITUAL_SPELL_OVERRIDE = {"Relinquished": "Black Illusion Ritual", "Paladin of White Dragon": "White Dragon Ritual"}


def build_bundles():
    poly = cid("Polymerization")
    fusions, rituals = [], []
    for c in catalog:
        if c["type"] & TYPE_FUSION:
            first = c["desc_en"].split("\n")[0]
            mats = re.findall(r'"([^"]+)"', first)
            if not mats or not all(m in BY_NAME for m in mats):
                continue
            cards = [BY_NAME[m]["id"] for m in mats]
            spell = [] if c["name_en"] in CONTACT_FUSIONS else [poly]
            fusions.append({"id": c["id"], "name_en": c["name_en"], "materials": cards, "spells": spell})
        elif c["type"] & TYPE_RITUAL and c["type"] & TYPE_MONSTER:
            quoted = [q for q in re.findall(r'"([^"]+)"', c["desc_en"])
                      if q in BY_NAME and BY_NAME[q]["type"] & TYPE_SPELL and BY_NAME[q]["type"] & TYPE_RITUAL]
            spell_name = RITUAL_SPELL_OVERRIDE.get(c["name_en"]) or (quoted[0] if quoted else None)
            if not spell_name or spell_name not in BY_NAME:
                missing.append(f"ritual:{c['name_en']}")
                continue
            # tributes: Normal monsters whose levels add up to >= the ritual monster's level
            need = max(c["level"], 1)
            trib = []
            pool = sorted([x for x in catalog if x["type"] & TYPE_NORMAL and x["type"] & TYPE_MONSTER
                           and 3 <= x["level"] <= 4 and not x["type"] & TYPE_TOKEN], key=lambda x: -x["level"])
            total = 0
            for x in pool:
                if total >= need:
                    break
                trib.append(x["id"]); total += x["level"]
            rituals.append({"id": c["id"], "name_en": c["name_en"], "spells": [BY_NAME[spell_name]["id"]],
                            "materials": trib, "level": c["level"]})
    return fusions, rituals


# =====================================================================
# 8. Card tags used by modifier exclusion rules
# =====================================================================

# Effect-type tags (fx_*): what a card's own effect does, read from its text. Used by the effect amplifiers.
_FX_UNTIL = r"until the end (of|phase)|during the end phase"
FX_RX = {
    "fx_draw": r"\bdraw (\d+|a|one|two|three) cards?\b|\bdraw until\b",
    "fx_opp_discard": r"your opponent (randomly )?discards?|opponent discards|discard[^.;]*from your opponent'?s? hand|your opponent (must|chooses?)[^.;]*discard|each player (discards?|sends)",
    "fx_search": r"from your deck to your hand",
    "fx_grave_to_hand": r"graveyard[^.]*to your hand|(add|return)[^.;]*to your hand[^.;]*graveyard",
    "fx_damage": r"inflict[s]? [^.;]*damage to your opponent|inflict[s]? \d+ damage|damage to your opponent equal",
    "fx_recover": r"\bgain[s]? [^.;]*(life points|lp)\b",
    "fx_destroy": r"\bdestroy\b(?! this card)[^.;]*(opponent|all (monsters|spell|trap|cards)|target|1 (monster|spell|trap|card|face)|that monster|attacking|face-up)",
    "fx_banish": r"\bbanish(?!ed)\b",
    "fx_bounce": r"return [^.;]*to the (owner'?s? )?hand|return [^.;]*to (their|its) owner'?s hand|return [^.;]*to their hand",
    "fx_revive": r"special summon[^.;]*from (your|either|the|a)[^.;]*graveyard",
    "fx_sspecial": r"special summon (1|2|3|a|up to|\d)",
    "fx_atk_up": r"(\bgains?|increases?|\+\d+|up by|raise)[^.;]*\b(atk|def)\b[^.;]*(" + _FX_UNTIL + r")|(" + _FX_UNTIL + r")[^.;]*\bgains?\b",
    "fx_atk_down": r"(\bloses?|decreases?|reduces?|halved?|lower)[^.;]*\b(atk|def)\b[^.;]*(" + _FX_UNTIL + r")|(" + _FX_UNTIL + r")[^.;]*\bloses?\b",
    "fx_position": r"change [^.;]*(to|into) (face-up )?(defense|attack) position|change [^.;]*battle position",
    "fx_negate": r"\bnegate (the |its |that )?(activation|summon|effect)",
}
_FX_RX = {k: re.compile(v) for k, v in FX_RX.items()}


def fx_tags(c):
    d = c["desc_en"].lower().replace("\n", " ")
    d = re.sub(r"(when|if|each time|whenever|after) you draw[^.;]*", " ", d)
    d = d.replace("draw phase", " ")
    return [k for k, rx in _FX_RX.items()
            if c["name_en"] in FX_ALSO.get(k, ()) or (rx.search(d) and c["name_en"] not in NOT_FX.get(k, ()) and fx_scripted(c, k))]


# The texts alone say too much ("inflict piercing battle damage to your opponent", "negate the effects of monsters
# it destroys"): an amplifier only works when the card's script really calls the function J.AMP measures.
SCRIPTS = os.path.join(ROOT, "engine", "runtime", "script")
FX_CALLS = {
    "fx_draw": r"Duel\.Draw\(",
    "fx_opp_discard": r"Duel\.(DiscardHand|SendtoGrave)\(",
    "fx_search": r"Duel\.SendtoHand\(",
    "fx_grave_to_hand": r"Duel\.SendtoHand\(",
    "fx_damage": r"Duel\.Damage\(",
    "fx_recover": r"Duel\.Recover\(",
    "fx_destroy": r"Duel\.Destroy\(",
    "fx_banish": r"Duel\.Remove\(",
    "fx_bounce": r"Duel\.SendtoHand\(",
    "fx_revive": r"Duel\.SpecialSummon(Step)?\(",
    "fx_sspecial": r"Duel\.SpecialSummon(Step)?\(",
    "fx_position": r"Duel\.ChangePosition\(",
    "fx_negate": r"Duel\.Negate(Activation|Effect|Summon)\(",
}
_scripts = {}


# What the two tests above still get wrong: the card does it to its own side, as a cost, or later through another effect
# (which the amplifier does not see).
NOT_FX = {
    "fx_draw": ["Heavy Slump", "Super Rejuvenation", "The Agent of Wisdom - Mercury"],
    "fx_opp_discard": ["Hino-Kagu-Tsuchi", "Rivalry of Warlords", "The Secret of the Bandit"],
    "fx_grave_to_hand": ["Birdface", "King of the Swamp", "Painful Choice", "Return of the Doomed", "Sangan", "Thunder Dragon", "Witch of the Black Forest"],
    "fx_damage": ["Ameba", "Cobra Jar", "Dora of Fate"],
    "fx_destroy": ["Assault on GHQ", "Battle-Scarred", "Call of the Haunted", "Cross Counter", "Destruction Ring", "Gryphon's Feather Duster", "Jigen Bakudan",
                   "Minefield Eruption", "Rare Metalmorph", "Soul Resurrection", "Swords of Revealing Light", "Thunder Crash"],
    "fx_banish": ["Bazoo the Soul-Eater", "Card of Sanctity", "Different Dimension Capsule", "Freed the Brave Wanderer", "Fulfillment of the Contract",
                  "Infernal Flame Emperor", "Interdimensional Matter Transporter", "King of the Skull Servants", "Lady Assailant of Flames", "Lekunga",
                  "Re-Fusion", "Return from the Different Dimension", "Strike Ninja", "The Puppet Magic of Dark Ruler"],
    "fx_bounce": ["A Wingbeat of Giant Dragon", "Beast Soul Swap", "Behemoth the King of All Animals", "Butterfly Dagger - Elma", "Dramatic Rescue",
                  "Lightforce Sword", "Regenerating Mummy"],
    "fx_revive": ["Malice Doll of Demise", "Twin-Headed Behemoth"],
    "fx_sspecial": ["Last Will"],
    "fx_position": ["Big Shield Gardna", "Dark Zebra", "Giant Orc", "Little-Winguard", "Second Goblin"],
    "fx_negate": ["Rare Metalmorph"],
}
NOT_FX = {k: set(v) for k, v in NOT_FX.items()}
# What the texts miss: older wording ("Increase your Life Points by 1000 points", "Target 1 monster ...; destroy it").
FX_ALSO = {
    "fx_recover": ["7", "Absorbing Kid from the Sky", "Altar for Tribute", "Blessings of the Nile", "Cure Mermaid", "Dancing Fairy", "Dian Keto the Cure Master",
                   "Fushi No Tori", "Gift of The Mystical Elf", "Goblin Thief", "Goblin's Secret Remedy", "Granadora", "Griggle", "Gryphon's Feather Duster",
                   "Hysteric Fairy", "Kiseitai", "Mysterious Puppeteer", "Nimble Momonga", "Numinous Healer", "Rain of Mercy", "Red Medicine",
                   "Skull-Mark Ladybug", "Solemn Wishes", "Soul of the Pure", "Spirit of the Breeze", "Spring of Rebirth", "The Immortal of Thunder",
                   "The Spell Absorbing Life", "Token Thanksgiving"],
    "fx_draw": ["Card Destruction", "Fiber Jar", "Good Goblin Housekeeping", "Mirage of Nightmare", "Monster Recovery", "Morphing Jar", "Reload", "Yamata Dragon"],
    "fx_damage": ["Dark Snake Syndrome", "Fire Sorcerer", "Magical Thorn", "Raimei"],
    "fx_revive": ["Archfiend's Roar", "Autonomous Action Unit", "Book of Life", "Call of the Haunted", "De-Fusion", "Fulfillment of the Contract",
                  "Gravekeeper's Chief", "Lord Poison", "Miracle Restoring", "Premature Burial", "Re-Fusion", "Rite of Spirit", "Soul Resurrection",
                  "Spirit of the Pharaoh", "The Puppet Magic of Dark Ruler", "Vampire Genesis"],
    "fx_destroy": ["Acid Rain", "Acid Trap Hole", "Barrel Dragon", "Bottomless Trap Hole", "Chaos End", "Deck Devastation Virus", "Eatgaboon", "Exile of the Wicked",
                   "Hammer Shot", "House of Adhesive Tape", "Jowgen the Spiritualist", "Kaminote Blow", "Man-Eater Bug", "Nobleman-Eater Bug", "Raigeki Break",
                   "Sasuke Samurai", "Special Hurricane", "Tribute to The Doomed"],
    "fx_bounce": ["Dark Cat with White Tail", "Tornado Bird"],
    "fx_banish": ["Black Luster Soldier - Envoy of the Beginning", "Disappear", "Nobleman of Crossout", "Nobleman of Extermination"],
}
FX_ALSO = {k: set(v) for k, v in FX_ALSO.items()}
# "destroy" that never hits a monster of the opponent on the field (no Ashes), or leaves nothing for one more (no Clean Sweep)
DESTROYS_NO_MONSTER = {
    "A Wingbeat of Giant Dragon", "Arcane Archer of the Forest", "Armed Ninja", "Breaker the Magical Warrior", "Burning Beast", "Chain Destruction",
    "Chiron the Mage", "Crimson Ninja", "Cursed Seal of the Forbidden Spell", "Cyber Raider", "Dark Magic Attack",
    "Dark Scorpion - Cliff the Trap Remover", "De-Spell", "Dragon Piper", "Driving Snow", "Dust Tornado", "Freezing Beast", "Gigantes", "Greenkappa",
    "Gryphon Wing", "Gust", "Harpie's Feather Duster", "Heavy Storm", "Malice Dispersion", "Mobius the Frost Monarch", "Moisture Creature",
    "Mystical Space Typhoon", "Nobleman of Extermination", "Order to Smash", "Sacred Phoenix of Nephthys", "Spell Purification", "Stamping Destruction",
    "Swarm of Locusts", "Weather Report", "XY-Dragon Cannon", "XZ-Tank Cannon",
}
DESTROYS_ALL = {"Elemental Burst", "Huge Revolution", "Levia-Dragon - Daedalus", "Mega Ton Magical Cannon", "Ojama Delta Hurricane!!"}


def fx_scripted(c, tag):
    call = FX_CALLS.get(tag)
    if not call:
        return True
    if c["id"] not in _scripts:
        paths = [os.path.join(SCRIPTS, f"c{i}.lua") for i in (c["id"], c.get("rule_alias")) if i]
        path = next((p for p in paths if os.path.exists(p)), None)
        # Normal Monsters have no script
        text = open(path, encoding="utf-8", errors="replace").read() if path else ""
        _scripts[c["id"]] = re.sub(r"--[^\n]*", "", text)
    s = _scripts[c["id"]]
    if not re.search(call, s):
        return False
    # LP only the opponent gains (Snatch Steal) is not "you gain LP"
    if tag == "fx_recover" and (not re.search(r"Duel\.Recover\((?!1-tp)", s)
                                or ("SetTargetPlayer(1-tp)" in s and "SetTargetPlayer(tp)" not in s and "Duel.Recover(tp" not in s)):
        return False
    return True


# What a card can do without a modifier (always, not only under a condition that is hard to meet).
OWN_PIERCE = {
    "Airknight Parshath", "Ancient Gear Golem", "Dark Driceratops", "Enraged Battle Ox", "Gaia Soul the Combustible Collective",
    "Gravekeeper's Spear Soldier", "Gyaku-Gire Panda", "Mad Sword Beast", "Mefist the Infernal General", "Spear Dragon",
    "Big Bang Shot", "Cyclon Laser", "Fairy Meteor Crush",
}
OWN_DOUBLE_ATTACK = {"Hayabusa Knight", "Mataza the Zapper", "Twinheaded Beast", "Master Monk", "Twin Swords of Flashing Light - Tryce"}
OWN_DIRECT_ATTACK = {
    "Inaba White Rabbit", "Jinzo #7", "Leghul", "Mucus Yolk", "Mystic Lamp", "Nightmare Horse", "Ooguchi", "Queen's Double",
    "Raging Flame Sprite", "Rainbow Flower", "Reaper on the Nightmare", "Servant of Catabolism", "Toon Masked Sorcerer",
    "Opti-Camouflage Armor", "Shooting Star Bow - Ceal",
}
# The card's own effect sets its ATK / DEF: what the numbers of the card say does not count, just as with "?".
SETS_ATK = {"Chaos Necromancer", "Goblin King", "Great Maju Garzett", "Relinquished", "Thousand-Eyes Restrict"}
SETS_DEF = {"Goblin King", "Relinquished", "Thousand-Eyes Restrict"}
EQUIP_FOE = {"Nitro Unit", "Ekibyo Drakmord", "Mask of the Accursed", "Paralyzing Potion", "Flint", "Germ Infection"}
GIVEN_AWAY = {"Lava Golem"}
BURNS_ON_HEAL = {"Fire Princess"}
ALWAYS_TRIBUTES = {"Obelisk the Tormentor"}
ONLY_SET = {"Mystic Swordsman LV4"}
# A second one beside it is impossible or both are destroyed at once
ONE_ALONE = {"Amazoness Tiger", "Gravekeeper's Chief", "Jowgen the Spiritualist", "Kotodama"}
LEAVES_THE_DUEL = {"D.D. Assailant", "Dark Magician of Chaos"}
NO_REVIVE = {
    "Ancient Gear Beast", "Ancient Gear Golem", "Andro Sphinx", "Cockroach Knight", "Dark Magician of Chaos", "Dark Ruler Ha Des", "Guardian Baou",
    "Guardian Ceal", "Guardian Elma", "Guardian Grarl", "Guardian Tryce", "Helpoemer", "Infernal Flame Emperor", "Outstanding Dog Marron",
    "Sphinx Teleia", "The Creator", "The Winged Dragon of Ra", "Tyrant Dragon",
}
BATTLE_PROOF = {"B.E.S. Big Core", "Exodia Necross", "Reaper on the Nightmare", "Spirit Reaper"}
# Spells/Traps that are never activated: their effect works from the Graveyard, or another card puts them on the field.
NO_ACTIVATION = {
    "Dark Coffin", "Kozaky's Self-Destruct Button", "Statue of the Wicked", "The Second Sarcophagus", "The Third Sarcophagus",
    'Spirit Message "I"', 'Spirit Message "N"', 'Spirit Message "A"', 'Spirit Message "L"',
}
_named = OWN_PIERCE | OWN_DOUBLE_ATTACK | OWN_DIRECT_ATTACK | SETS_ATK | SETS_DEF | EQUIP_FOE | GIVEN_AWAY | NO_ACTIVATION | BURNS_ON_HEAL | DESTROYS_NO_MONSTER | DESTROYS_ALL | ALWAYS_TRIBUTES | ONLY_SET | ONE_ALONE | LEAVES_THE_DUEL | NO_REVIVE | BATTLE_PROOF | set().union(*NOT_FX.values(), *FX_ALSO.values())
assert not _named - set(BY_NAME), f"unknown names in the tag lists: {sorted(_named - set(BY_NAME))}"


def build_card_tags():
    tags = {}
    exodia = {"Exodia the Forbidden One", "Left Arm of the Forbidden One", "Right Arm of the Forbidden One",
              "Left Leg of the Forbidden One", "Right Leg of the Forbidden One"}
    for c in catalog:
        t, cat, d = c["type"], c.get("category", 0), c["desc_en"].lower()
        tg = []
        if cat & CAT_DRAW or re.search(r"\bdraw \d|\bdraw (a|one|two|three) card", d):
            tg.append("draws")
        if cat & CAT_SEARCH or "from your deck to your hand" in d:
            tg.append("searches")
        if t & (TYPE_SPELL | TYPE_TRAP):
            if t & (TYPE_CONTINUOUS | TYPE_EQUIP | TYPE_FIELD) or c["name_en"] == "Swords of Revealing Light":
                tg.append("stays_on_field")
            if not t & TYPE_TRAP:
                tg.append("not_trap")
            if not (t & TYPE_TRAP or t & TYPE_QUICKPLAY):
                tg.append("not_trap_or_quickplay")
            if t & TYPE_EQUIP:
                tg.append("equip")
            if t & (TYPE_CONTINUOUS | TYPE_EQUIP | TYPE_FIELD):
                tg.append("persistent")
            if t & TYPE_TRAP and ("monster card" in d and "special summon this card" in d):
                tg.append("trap_monster")
        if t & TYPE_MONSTER:
            if "cannot be normal summoned" in d or t & TYPE_FUSION:
                tg.append("special_summon_only")
            if t & TYPE_FUSION:
                tg.append("fusion")
            if t & TYPE_RITUAL:
                tg.append("ritual")
            if t & TYPE_SPIRIT:
                tg.append("spirit")
            if c["level"] <= 1:
                tg.append("level_1")
            if c["atk"] < 0 or c["name_en"] in SETS_ATK:
                tg.append("atk_unknown")
            if c["atk"] >= 1000:
                tg.append("atk_1000_plus")
            if c["def"] < 0 or c["name_en"] in SETS_DEF:
                tg.append("def_unknown")
        if t & (TYPE_MONSTER | TYPE_SPELL | TYPE_TRAP):
            tg += fx_tags(c)
        if c["name_en"] in exodia:
            tg.append("exodia")
        tg += [tag for tag, names in (("own_pierce", OWN_PIERCE), ("own_double_attack", OWN_DOUBLE_ATTACK), ("own_direct_attack", OWN_DIRECT_ATTACK),
                                      ("equip_foe", EQUIP_FOE), ("given_away", GIVEN_AWAY), ("no_activation", NO_ACTIVATION), ("burns_on_heal", BURNS_ON_HEAL),
                                      ("destroys_no_monster", DESTROYS_NO_MONSTER), ("destroys_all", DESTROYS_ALL),
                                      ("always_tributes", ALWAYS_TRIBUTES), ("only_set", ONLY_SET), ("one_alone", ONE_ALONE), ("leaves_the_duel", LEAVES_THE_DUEL),
                                      ("no_revive", NO_REVIVE), ("battle_proof", BATTLE_PROOF), ("contact_fusion", CONTACT_FUSIONS)) if c["name_en"] in names]
        if tg:
            tags[str(c["id"])] = tg
    return tags


def main():
    for m in MODIFIERS:
        if m["id"] in SCALE:
            m["scale"] = SCALE[m["id"]]
    if not os.path.isdir(SCRIPTS):
        sys.exit(f"card scripts not found in {SCRIPTS}: the fx_* tags need them")
    specs = json.load(open(os.path.join(DATA, "bot_deck_specs.json"), encoding="utf-8"))
    phantoms = json.load(open(os.path.join(DATA, "phantom_decks.json"), encoding="utf-8"))
    os.makedirs(OUT, exist_ok=True)

    starter = expand(STARTER)
    assert len(starter) == 25, f"starter has {len(starter)} cards"
    fusions, rituals = build_bundles()
    templates = build_templates(specs, phantoms)
    packs, traits = build_packs(templates), build_traits()
    files = {
        "starter.json": {"main": starter, "extra": []},
        "modifiers.json": {"rules": MOD_RULES, "modifiers": MODIFIERS},
        "enemies.json": {"pools": ENEMY_POOLS, "special": ENEMY_SPECIAL, "mods": ENEMY_MODS, "debuffs": ENEMY_DEBUFFS, "deck_by_floor": ENEMY_DECK_BY_FLOOR, "late_from": ENEMY_LATE_FROM, "enemies": build_enemy_decks(specs)},
        "templates.json": templates,
        "packs.json": packs,
        "traits.json": traits,
        "synergy.json": PS.build_synergy(packs, templates, traits, BY_NAME, BY_ID, lambda c: trait_fit(c, "burn"),
                                         lambda c: neutral_card(c, DECK_PACK_ALLOW)),
        "fusion_bundles.json": {"fusion": fusions, "ritual": rituals},
        "card_tags.json": build_card_tags(),
        "links.json": build_links(),
    }
    for name, data in files.items():
        with open(os.path.join(OUT, name), "w", encoding="utf-8", newline="\n") as f:
            json.dump(data, f, ensure_ascii=False, indent=1 if name not in ("card_tags.json", "links.json", "synergy.json") else None)
    print(f"Wrote {len(files)} files to {OUT}")
    print(f"starter={len(starter)} mods={len(MODIFIERS)} (debuffs={len(DEBUFFS)}) "
          f"enemies={len(files['enemies.json']['enemies'])} templates={len(files['templates.json'])} "
          f"fusion={len(fusions)} ritual={len(rituals)} tagged={len(files['card_tags.json'])}")
    if missing:
        uniq = sorted(set(missing))
        print(f"WARNING: {len(uniq)} names not in the Goat pool (skipped): {uniq}")


if __name__ == "__main__":
    sys.exit(main())
