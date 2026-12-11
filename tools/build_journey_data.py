"""Build data/journey/*.json for the Journey (roguelike deckbuilder) mode.

Every card is resolved by English name against data/catalog.json so all IDs are
guaranteed to exist in the Goat pool. Run:  python tools/build_journey_data.py
"""
import json
import os
import re
import sys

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
# 2. Modifiers + tierlist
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
    {"id": "ambush", "group": "monster", "impl": "direct_attack_if_low",
     "name_vi": "Đột Kích", "name_en": "Ambush",
     "text_vi": "Lá này có thể tấn công trực tiếp nếu ATK của nó ≤ {v}.",
     "text_en": "This card can attack directly if its ATK is {v} or less.",
     "levels": [{"v": 1000, "tier": "B"}, {"v": 1500, "tier": "A"}], "exclude": []},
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
     "text_vi": "Mỗi lượt 1 lần, lá này không bị phá hủy bởi hiệu ứng.",
     "text_en": "Once per turn, this card cannot be destroyed by card effects.",
     "levels": [{"v": 1, "tier": "A"}], "exclude": []},
    {"id": "upkeep", "group": "persistent", "impl": "standby_recover",
     "name_vi": "Duy Trì", "name_en": "Upkeep",
     "text_vi": "Mỗi Standby Phase của bạn, nếu lá này mặt ngửa: hồi {v} LP.",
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
for _m in MODIFIERS:
    _m.setdefault("kind", "buff")
for _m in DEBUFFS:
    _m["kind"] = "debuff"
MODIFIERS += DEBUFFS

MOD_RULES = {
    "max_s_mods_per_card": 1,
    "max_mods_per_card": None,
    "mods_are_permanent": True,
    "same_mod_once_per_card": True,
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
        "spelltrap": "Any Spell/Trap",
        "persistent": "Continuous, Equip and Field Spells/Traps",
        "equip": "Equip Spells only",
    },
}

# =====================================================================
# 3. Economy, tier rates, map layout, LP rules
# =====================================================================
ECONOMY = {
    "player_lp_start": 8000,
    "player_lp_max": 16000,
    "enemy_lp": {"base": 2000, "per_floor": 1000, "elite_mult": 1.5, "boss_mult": 2.0, "max": 32000},
    "copies_per_pick": 2,
    "reward_choices": 3,
    "reward_slots": {"top_similar": 2, "random_rank_range": [3, 6]},
    "tier_rates": {
        "fight": {"C": 60, "B": 35, "A": 5, "S": 0},
        "elite": {"C": 20, "B": 50, "A": 25, "S": 5},
        "boss": {"C": 0, "B": 30, "A": 50, "S": 20},
        "event": {"C": 40, "B": 40, "A": 20, "S": 0},
    },
    "gold": {"start": 50, "fight": [50, 70], "elite": [110, 140], "boss": [0, 0]},
    "shop": {
        "card_price": {"C": 50, "B": 75, "A": 110},
        "add_mod_price": {"C": 40, "B": 70, "A": 100, "S": 150},
        "remove_card": 75,
        "heal": {"lp": 2000, "price": 60},
        "cards_offered": 5,
        "sells_tier_s": False,
    },
    "fusion_shop": {"bundles_offered": 2, "fusion_price": 150, "ritual_price": 170},
    "rest": {"heal_lp": 3000, "or_add_mod": True},
    # "add a mod" (rest, shop once per visit, events): 3 different deck cards, each with one random
    # new mod; the player takes one of the three.
    "mod_offers": {"count": 3, "tier_rates": {"C": 50, "B": 35, "A": 15, "S": 0}},
    "map": {
        "floors": [
            {"floor": 1, "nodes": [1, 1], "types": {"fight": 1}},
            {"floor": 2, "nodes": [2, 4], "types": {"fight": 3, "event": 1}},
            {"floor": 3, "nodes": [2, 4], "types": {"fight": 2, "elite": 1, "shop": 1}},
            {"floor": 4, "nodes": [2, 3], "types": {"rest": 2, "fusion_shop": 1, "event": 1}},
            {"floor": 5, "nodes": [2, 4], "types": {"fight": 2, "elite": 1}},
            {"floor": 6, "nodes": [2, 3], "types": {"rest": 1, "shop": 1}},
            {"floor": 7, "nodes": [1, 1], "types": {"boss": 1}},
        ],
        "max_edges_per_node": 3,
        "allow_crossing_links": True,
    },
    "deck_limits": {"ignore_banlist": True, "max_copies": None, "max_main": None, "max_extra": None},
}

# =====================================================================
# 4. Events
# =====================================================================
EVENTS = [
    {"id": "mirror_shrine", "name_vi": "Đền Gương", "name_en": "Mirror Shrine",
     "text_vi": "Một tấm gương cổ phản chiếu bộ bài của bạn.",
     "text_en": "An ancient mirror reflects your deck.",
     "choices": [
         {"vi": "Chọn 1 lá trong bộ, nhận thêm 1 bản (giữ nguyên cường hóa).", "en": "Choose a card in your deck and gain 1 more copy (mods included).", "effect": {"duplicate_card": 1}},
         {"vi": "Rời đi.", "en": "Leave.", "effect": {}}]},
    {"id": "blood_pact", "name_vi": "Khế Ước Máu", "name_en": "Blood Pact",
     "text_vi": "Một giọng nói thì thầm: 'Trả giá bằng sinh lực, nhận lấy sức mạnh.'",
     "text_en": "A voice whispers: 'Pay with your life, receive power.'",
     "choices": [
         {"vi": "Mất 1500 LP: chọn 1 trong 3 lá hạng A.", "en": "Lose 1500 LP: choose 1 of 3 tier-A cards.", "effect": {"lose_lp": 1500, "reward_tier": "A"}},
         {"vi": "Từ chối.", "en": "Refuse.", "effect": {}}]},
    {"id": "wandering_merchant", "name_vi": "Thương Nhân Lang Thang", "name_en": "Wandering Merchant",
     "text_vi": "Một thương nhân muốn mua lại một lá bài của bạn.",
     "text_en": "A merchant offers to buy one of your cards.",
     "choices": [
         {"vi": "Bán 1 lá trong bộ để nhận 60 vàng.", "en": "Sell a card from your deck for 60 gold.", "effect": {"remove_card": 1, "gain_gold": 60}},
         {"vi": "Rời đi.", "en": "Leave.", "effect": {}}]},
    {"id": "healing_spring", "name_vi": "Suối Hồi Sinh", "name_en": "Healing Spring",
     "text_vi": "Nước suối trong vắt tỏa ánh sáng dịu nhẹ.",
     "text_en": "The clear spring water glows softly.",
     "choices": [
         {"vi": "Uống: hồi 2000 LP.", "en": "Drink: gain 2000 LP.", "effect": {"heal_lp": 2000}},
         {"vi": "Nhúng một lá bài: 1 lá ngẫu nhiên trong bộ nhận thêm 1 modify.", "en": "Dip a card: a random card in your deck gains a modifier.", "effect": {"add_mod_random": 1}}]},
    {"id": "gamblers_table", "name_vi": "Bàn Cờ Bạc", "name_en": "Gambler's Table",
     "text_vi": "Tung đồng xu: ngửa thắng, sấp thua.",
     "text_en": "Flip a coin: heads you win, tails you lose.",
     "choices": [
         {"vi": "Cược 50 vàng (thắng nhận 120).", "en": "Bet 50 gold (win 120).", "effect": {"coin": {"cost_gold": 50, "win_gold": 120}}},
         {"vi": "Không chơi.", "en": "Walk away.", "effect": {}}]},
    {"id": "forgotten_grave", "name_vi": "Mộ Phần Bị Lãng Quên", "name_en": "Forgotten Grave",
     "text_vi": "Bạn tìm thấy một lá bài bị chôn vùi.",
     "text_en": "You find a buried card.",
     "choices": [
         {"vi": "Đào lên: nhận 1 lá ngẫu nhiên (2 bản) theo hướng bộ bài.", "en": "Dig it up: gain a random on-theme card (2 copies).", "effect": {"random_card": 1}},
         {"vi": "Để yên: hồi 1000 LP.", "en": "Let it rest: gain 1000 LP.", "effect": {"heal_lp": 1000}}]},
    {"id": "trial_of_purity", "name_vi": "Thử Thách Thanh Tẩy", "name_en": "Trial of Purity",
     "text_vi": "Một vị pháp sư đề nghị làm gọn bộ bài của bạn.",
     "text_en": "A sage offers to purify your deck.",
     "choices": [
         {"vi": "Loại 2 lá bất kỳ khỏi bộ.", "en": "Remove any 2 cards from your deck.", "effect": {"remove_card": 2}},
         {"vi": "Từ chối.", "en": "Decline.", "effect": {}}]},
    {"id": "cursed_chest", "name_vi": "Rương Bị Nguyền", "name_en": "Cursed Chest",
     "text_vi": "Một chiếc rương đầy vàng, nhưng tỏa ra hơi lạnh đáng ngờ.",
     "text_en": "A chest full of gold, giving off a suspicious chill.",
     "choices": [
         {"vi": "Mở ra: nhận 100 vàng, bộ bài thêm 1 lá mang debuff.", "en": "Open it: gain 100 gold, a card with a debuff joins your deck.", "effect": {"gain_gold": 100, "cursed_card": 1}},
         {"vi": "Bỏ đi.", "en": "Walk away.", "effect": {}}]},
    {"id": "devils_bargain", "name_vi": "Giao Kèo Của Quỷ", "name_en": "Devil's Bargain",
     "text_vi": "Một bóng đen chìa ra túi vàng: 'Chỉ cần mang theo vài món quà nhỏ của ta.'",
     "text_en": "A shadow holds out a bag of gold: 'Just carry a few small gifts of mine.'",
     "choices": [
         {"vi": "Nhận 200 vàng, bộ bài thêm 2 lá mang debuff.", "en": "Take 200 gold, 2 cards with debuffs join your deck.", "effect": {"gain_gold": 200, "cursed_card": 2}},
         {"vi": "Nhận 60 vàng, bộ bài thêm 1 lá mang debuff.", "en": "Take 60 gold, a card with a debuff joins your deck.", "effect": {"gain_gold": 60, "cursed_card": 1}},
         {"vi": "Từ chối.", "en": "Refuse.", "effect": {}}]},
    {"id": "duelists_spirit", "name_vi": "Linh Hồn Bài Thủ", "name_en": "Duelist's Spirit",
     "text_vi": "Hồn ma một bài thủ huyền thoại muốn truyền lại kinh nghiệm.",
     "text_en": "The ghost of a legendary duelist offers its wisdom.",
     "choices": [
         {"vi": "Mất 800 LP: thêm 1 modify (chọn 1 trong 3).", "en": "Lose 800 LP: add a modifier (choose 1 of 3).", "effect": {"add_mod_choose": 1, "lose_lp": 800}},
         {"vi": "Nhận 40 vàng.", "en": "Take 40 gold.", "effect": {"gain_gold": 40}}]},
]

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
ENEMY_DEBUFFS = {"fight": {"floors": [1, 2], "count": [3, 5]}}
ENEMY_DECK_BY_FLOOR = {"easy": [1, 2], "mid": [3, 6]}  # fight nodes; elite/boss always use "full"
ENEMY_MODS = {
    "fight": {"count": [0, 0], "tiers": []},
    "elite": {"count": [2, 3], "tiers": ["C", "B"]},
    "boss": {"count": [3, 4], "tiers": ["B", "A"]},
}


def card_flags(c):
    t = c["type"]
    return {
        "monster": bool(t & TYPE_MONSTER),
        "normal": bool(t & TYPE_NORMAL),
    }


def build_enemy_decks(specs):
    normals = [c for c in catalog if c["type"] & TYPE_MONSTER and c["type"] & TYPE_NORMAL
               and not c["type"] & (TYPE_FUSION | TYPE_RITUAL | TYPE_TOKEN)]
    out = []
    spec_by_id = {s["id"]: s for s in specs}
    for kind, ids in ENEMY_POOLS.items():
        for sid in ids:
            s = spec_by_id.get(sid)
            if not s:
                missing.append(f"spec:{sid}")
                continue
            full = [(n, k) for n, k in s["deck_main"] if n in BY_NAME]
            ids_full = expand(full)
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
            else:
                # elite/boss: the character's full spec deck (no staples removed)
                decks["full"] = ids_full
            out.append({
                "id": sid, "kind": kind,
                "name_en": s["name_en"], "name_vi": s["name_vi"],
                "bot_ai": s.get("bot_ai", "GoatControl"),
                "ace_card": cid(s["ace_card"]) if s.get("ace_card") else None,
                "decks": decks,
                "extra": expand([(n, k) for n, k in s.get("deck_extra", []) if n in BY_NAME]),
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
            if t & TYPE_SPIRIT:
                tg.append("spirit")
            if c["level"] <= 1:
                tg.append("level_1")
            if c["atk"] < 0:
                tg.append("atk_unknown")
            if c["def"] < 0:
                tg.append("def_unknown")
        if c["name_en"] in exodia:
            tg.append("exodia")
        if tg:
            tags[str(c["id"])] = tg
    return tags


def main():
    specs = json.load(open(os.path.join(DATA, "bot_deck_specs.json"), encoding="utf-8"))
    phantoms = json.load(open(os.path.join(DATA, "phantom_decks.json"), encoding="utf-8"))
    os.makedirs(OUT, exist_ok=True)

    starter = expand(STARTER)
    assert len(starter) == 25, f"starter has {len(starter)} cards"
    fusions, rituals = build_bundles()
    files = {
        "starter.json": {"main": starter, "extra": []},
        "modifiers.json": {"rules": MOD_RULES, "modifiers": MODIFIERS},
        "economy.json": ECONOMY,
        "events.json": EVENTS,
        "enemies.json": {"pools": ENEMY_POOLS, "mods": ENEMY_MODS, "debuffs": ENEMY_DEBUFFS, "deck_by_floor": ENEMY_DECK_BY_FLOOR, "enemies": build_enemy_decks(specs)},
        "templates.json": build_templates(specs, phantoms),
        "fusion_bundles.json": {"fusion": fusions, "ritual": rituals},
        "card_tags.json": build_card_tags(),
    }
    for name, data in files.items():
        with open(os.path.join(OUT, name), "w", encoding="utf-8", newline="\n") as f:
            json.dump(data, f, ensure_ascii=False, indent=1 if name != "card_tags.json" else None)
    print(f"Wrote {len(files)} files to {OUT}")
    print(f"starter={len(starter)} mods={len(MODIFIERS)} (debuffs={len(DEBUFFS)}) events={len(EVENTS)} "
          f"enemies={len(files['enemies.json']['enemies'])} templates={len(files['templates.json'])} "
          f"fusion={len(fusions)} ritual={len(rituals)} tagged={len(files['card_tags.json'])}")
    if missing:
        uniq = sorted(set(missing))
        print(f"WARNING: {len(uniq)} names not in the Goat pool (skipped): {uniq}")


if __name__ == "__main__":
    sys.exit(main())
