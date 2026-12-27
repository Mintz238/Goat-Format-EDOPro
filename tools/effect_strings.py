"""Effect names and questions that BabelCDB does not have: the duel client showed "???" instead (which effect, "pay 700 LP?").
And the card texts that say something else than the card does.

  python tools/effect_strings.py     # data/cards_{en,vi}.cdb (copied to engine/runtime), data/catalog.json, data/vi_translations_verified.json

aux.Stringid(id, n) in a card script is column str<n+1> of the texts table; only empty ones are filled.
Run it again after build_goat_pool.py and build_vi_cdb.py, which write those databases anew.
"""
import json
import os
import shutil
import sqlite3

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

DESTROY = ("Destroy", "Phá hủy")
SUMMON = ("Special Summon", "Triệu Hồi Đặc Biệt")
DRAW = ("Draw card", "Rút bài")
DAMAGE = ("Inflict damage", "Gây sát thương")
SEARCH = ("Add to hand", "Thêm lên tay")
BOUNCE = ("Return to hand", "Trả về tay")
TO_DECK = ("Return to deck", "Trả về Bộ Bài")
BANISH = ("Banish", "Trục xuất")
EQUIP = ("Equip", "Trang bị")
GAIN_ATK = ("Gain ATK", "Tăng ATK")
DISCARD = ("Discard hand", "Bỏ bài trên tay")
CONTROL = ("Take control", "Giành quyền kiểm soát")
POSITION = ("Change battle position", "Đổi tư thế chiến đấu")
SKIP_DRAW = ("Skip the next Draw Phase", "Bỏ qua Pha Rút Bài tiếp theo")

STRINGS = {
    (218704, 0): SKIP_DRAW,  # Fenrir
    (1248895, 0): DESTROY,  # Chain Destruction
    (1525329, 0): ("Declare 1 Type of monster", "Tuyên bố 1 Tộc quái thú"),  # The Hunter with 7 Weapons
    (1525329, 1): GAIN_ATK,
    (2111707, 0): DESTROY,  # XY-Dragon Cannon
    (2671330, 0): BOUNCE,  # Hyper Hammerhead
    (5257687, 0): CONTROL,  # Jowls of Dark Demise
    (5318639, 0): DESTROY,  # Mystical Space Typhoon
    (7165085, 0): ("Reveal 1 Set card", "Tiết lộ 1 lá Úp"),  # Bait Doll
    (10000000, 0): ("Send to Graveyard", "Gửi xuống Mộ"),  # Obelisk the Tormentor
    (10000000, 1): ("Destroy your opponent's monsters", "Phá hủy các quái thú của đối phương"),
    (10000010, 0): ("Pay LP and gain that much ATK/DEF", "Trả LP và tăng bấy nhiêu ATK/DEF"),  # The Winged Dragon of Ra
    (10000010, 1): ("Pay 1000 LP and destroy 1 monster", "Trả 1000 LP và phá hủy 1 quái thú"),
    (10000020, 0): ("Send to Graveyard", "Gửi xuống Mộ"),  # Slifer the Sky Dragon
    (10000020, 1): ("Reduce ATK by 2000", "Giảm 2000 ATK"),
    (10209545, 0): SUMMON,  # Decayed Commander
    (10209545, 1): DISCARD,
    (10755153, 0): DESTROY,  # Guardian Ceal
    (10809984, 0): DISCARD,  # Great Phantom Thief
    (11743119, 0): EQUIP,  # Union Rider
    (11760174, 0): ("No Spell/Trap Cards can be activated this turn", "Không thể kích hoạt Bài Phép/Bẫy trong lượt này"),  # Sasuke Samurai #2
    (12965761, 2): ('Special Summon "Wicked Plant Token"', 'Triệu Hồi Đặc Biệt "Wicked Plant Token"'),  # Des Dendle
    (13722870, 0): SUMMON,  # Dark Flare Knight
    (14148099, 0): ("Place counters", "Đặt bộ đếm"),  # B.E.S. Big Core
    (14148099, 1): ("Remove 1 counter", "Gỡ bỏ 1 bộ đếm"),
    (14148099, 2): DESTROY,
    (14291024, 0): ('Select 1 "Gradius"', 'Chọn 1 "Gradius"'),  # Gradius' Option
    (14644902, 0): SUMMON,  # Summoner of Illusions
    (14878871, 0): SUMMON,  # Rescue Cat
    (16227556, 0): ("Look at 1 random card in your opponent's hand", "Xem ngẫu nhiên 1 lá bài trên tay đối thủ"),  # Inspection
    (16956455, 0): DESTROY,  # Chiron the Mage
    (17597059, 0): BOUNCE,  # Byser Shock
    (17655904, 1): ('"Blue-Eyes White Dragon" cannot attack this turn', '"Blue-Eyes White Dragon" không thể tấn công trong lượt này'),  # Burst Stream of Destruction
    (19086954, 2): POSITION,  # Second Goblin
    (20781762, 0): DAMAGE,  # Rock Bombardment
    (21908319, 0): DAMAGE,  # Kozaky's Self-Destruct Button
    (22056710, 1): ("Discard 1 Zombie and Special Summon 1 Zombie", "Bỏ 1 quái thú Thây Ma và Triệu Hồi Đặc Biệt 1 quái thú Thây Ma"),  # Vampire Genesis
    (22996376, 1): SEARCH,  # Behemoth the King of All Animals
    (23701465, 0): SEARCH,  # Primal Seed
    (24096228, 0): ("Use 1 Spell of your opponent's GY", "Dùng 1 Bài Phép trong Mộ của đối thủ"),  # Double Spell
    (24623598, 0): BANISH,  # Disappear
    (25119460, 0): DESTROY,  # YZ-Tank Dragon
    (25343280, 1): SUMMON,  # Spirit of the Pharaoh
    (26202165, 0): SEARCH,  # Sangan
    (28563545, 0): DESTROY,  # Dragon Seeker
    (32362575, 0): SEARCH,  # Magical Merchant
    (32919136, 0): DAMAGE,  # Falling Down
    (36039163, 0): TO_DECK,  # Penguin Knight
    (37053871, 1): ("Make it a direct attack", "Chuyển thành tấn công trực tiếp"),  # Astral Barrier
    (37231841, 0): ("Shuffle 1 monster into the Deck, then draw 1 card", "Trả 1 quái thú vào Bộ Bài rồi rút 1 lá bài"),  # Lighten the Load
    (37406863, 0): DISCARD,  # Fengsheng Mirror
    (37721209, 0): ("Destroy all other cards on the field", "Phá hủy mọi lá bài khác trên sân"),  # Levia-Dragon - Daedalus
    (38552107, 0): ("Pay 500 LP and return this card to the top of the Deck", "Trả 500 LP và đưa lá bài này lên đỉnh Bộ Bài"),  # Horn of Light
    (39711336, 0): ("Flip into face-down Defense Position", "Lật sang Thế Phòng Thủ úp"),  # Fushioh Richie
    (39711336, 1): SUMMON,
    (40240595, 0): EQUIP,  # Cocoon of Evolution
    (40410110, 0): ("Change Attribute", "Đổi Hệ"),  # Homunculus the Alchemic Being
    (44913552, 0): ("Skip the next Main Phase 1", "Bỏ qua Pha Chính 1 tiếp theo"),  # Timeater
    (45894482, 0): SUMMON,  # Gilasaurus
    (46037213, 0): SUMMON,  # Guardian Tryce
    (46303688, 0): ("Roll 2 dice and destroy 1 monster", "Tung 2 xúc xắc và phá hủy 1 quái thú"),  # Roulette Barrel
    (46411259, 0): SUMMON,  # Metamorphosis
    (46571052, 0): SUMMON,  # Vampiric Orchis
    (47025270, 0): DRAW,  # Helping Robo for Combat
    (47233801, 0): DAMAGE,  # Dark Snake Syndrome
    (47693640, 2): DISCARD,  # Zombie Tiger
    (48148828, 0): BANISH,  # D.D. Crazy Beast
    (50287060, 0): EQUIP,  # Archfiend of Gilfer
    (54652250, 0): DESTROY,  # Man-Eater Bug
    (54704216, 0): DAMAGE,  # Nightmare Wheel
    (55001420, 0): DESTROY,  # Arcane Archer of the Forest
    (55013285, 0): SUMMON,  # Troop Dragon
    (55144522, 0): DRAW,  # Pot of Greed
    (55763552, 0): DESTROY,  # Dragon Piper
    (56246017, 0): SUMMON,  # Archfiend's Roar
    (56830749, 0): ("Your opponent Tributes 1 monster", "Đối thủ Hiến Tế 1 quái thú"),  # Share the Pain
    (57116033, 1): ("You take no battle damage this turn", "Bạn không nhận sát thương chiến đấu trong lượt này"),  # Winged Kuriboh
    (57270476, 0): ("Turn the top card face-up", "Lật ngửa lá bài trên đỉnh"),  # Grave Lure
    (58392024, 0): ("Return all Fusion Monsters to the Extra Deck", "Trả mọi Quái Thú Dung Hợp về Extra Deck"),  # Mispolymerization
    (59364406, 2): DESTROY,  # Burning Beast
    (61204971, 0): DESTROY,  # Elemental HERO Thunder Giant
    (61405855, 0): DESTROY,  # Sword of Dragon's Soul
    (61411502, 0): DESTROY,  # Elemental Burst
    (61740673, 0): ("Pay 700 LP? If not, this card is destroyed.", "Trả 700 LP? Nếu không, lá bài này bị phá hủy."),  # Imperial Order
    (61831093, 0): DESTROY,  # Greenkappa
    (62420419, 0): CONTROL,  # Reshef the Dark Being
    (63356631, 0): TO_DECK,  # Phoenix Wing Wind Blast
    (63391643, 0): DESTROY,  # Thousand Knives
    (65240384, 0): ("Negate and change to Defense Position", "Vô hiệu hóa và chuyển sang Tư thế Thủ"),  # Big Shield Gardna
    (65396880, 0): DESTROY,  # Huge Revolution
    (66526672, 0): POSITION,  # Labyrinth of Nightmare
    (67957315, 0): GAIN_ATK,  # Spirit Ryu
    (68304813, 0): DRAW,  # Precious Cards from Beyond
    (70344351, 0): ("Negate and destroy Spell Card", "Vô hiệu hóa và phá hủy Bài Phép"),  # Riryoku Field
    (71107816, 0): ("Your opponent draws 2 cards", "Đối thủ rút 2 lá bài"),  # The Bistro Butcher
    (73001017, 0): DISCARD,  # Silpheed
    (73398797, 0): DESTROY,  # Paladin of White Dragon
    (73398797, 1): SUMMON,
    (73544866, 0): GAIN_ATK,  # Guardian Baou
    (74367458, 0): EQUIP,  # Guardian Elma
    (74923978, 0): DISCARD,  # Forced Requisition
    (75043725, 0): SEARCH,  # Emissary of the Afterlife
    (75347539, 0): SUMMON,  # Valkyrion the Magna Warrior
    (76532077, 0): DESTROY,  # Bottomless Shifting Sand
    (78010363, 0): SEARCH,  # Witch of the Black Forest
    (79106360, 0): ("Shuffle all monsters into the Deck", "Xáo mọi quái thú vào Bộ Bài"),  # Morphing Jar #2
    (80193355, 0): ("Return to the hand and Special Summon", "Trả về tay và Triệu Hồi Đặc Biệt"),  # Dramatic Rescue
    (80604091, 0): ("Pay 500 LP and Normal Summon/Set 1 monster", "Trả 500 LP và Triệu Hồi Thường/Úp 1 quái thú"),  # Ultimate Offering
    (81172176, 0): ("Coin toss", "Tung đồng xu"),  # Fiend Comedian
    (81843628, 0): ("Send the top 5 cards of the Deck to the GY", "Gửi 5 lá bài trên đỉnh Bộ Bài xuống Mộ"),  # Needle Worm
    (81985784, 0): TO_DECK,  # Des Feral Imp
    (83994646, 0): DESTROY,  # 4-Starred Ladybug of Doom
    (84814897, 2): ("Send this card to the GY to attack directly", "Gửi lá bài này xuống Mộ để tấn công trực tiếp"),  # Kiryu
    (85359414, 2): DESTROY,  # Freezing Beast
    (85605684, 0): ("Lose 500 ATK", "Giảm 500 ATK"),  # Berserk Dragon
    (86801871, 0): SUMMON,  # Cobra Jar
    (87774234, 0): SUMMON,  # Watapon
    (90810762, 0): GAIN_ATK,  # Raging Flame Sprite
    (90980792, 0): ("Reduce ATK by 800", "Giảm 800 ATK"),  # Dark Jeroid
    (92924317, 0): SUMMON,  # Soul Resurrection
    (94212438, 1): ('Select 1 "Spirit Message" card', 'Chọn 1 lá bài "Spirit Message"'),  # Destiny Board
    (94425169, 0): ("Gain LP", "Tăng LP"),  # Spring of Rebirth
    (96316857, 0): ("Pay 300 LP and return 1 card to the bottom of the Deck", "Trả 300 LP và đưa 1 lá bài về đáy Bộ Bài"),  # Recycle
    (97570038, 0): DESTROY,  # Kaminote Blow
    (97642679, 0): ("Roll a die and destroy monsters", "Tung xúc xắc và phá hủy quái thú"),  # Dark Master - Zorc
    (98239899, 0): DESTROY,  # Blast with Chain
    (98495314, 0): ("Place on top of the Deck", "Đặt lên đỉnh Bộ Bài"),  # Sword of Deep-Seated
    (99173029, 0): ("Discard 1 card? If not, this card is destroyed.", "Bỏ 1 lá bài trên tay? Nếu không, lá bài này bị phá hủy."),  # Spiritual Energy Settle Machine
    (99597615, 0): ("Pay 500 LP and return this card to the top of the Deck", "Trả 500 LP và đưa lá bài này lên đỉnh Bộ Bài"),  # Malevolent Nuzzler
    (99724761, 0): DESTROY,  # XZ-Tank Cannon
}


ARCHFIEND = ("", '(This card is always treated as an "Archfiend" card.)\n'), ("", '(Lá bài này luôn được coi là một lá bài "Archfiend".)\n')
THIS_TURN = (("until the end of your turn", "until the end of this turn"), ("cho đến hết lượt của bạn", "cho đến hết lượt này"))
# card: (old, new) in the English text, (old, new) in the Vietnamese one; an empty old text puts the new one in front
TEXTS = {
    6850209: ARCHFIEND,  # A Deal with Dark Ruler
    40619825: ARCHFIEND,  # Axe of Despair
    # The Immortal of Thunder: destroyed face-down, or Special Summoned face-up, it costs nothing
    84926738: (("to the Graveyard, you lose", "to the Graveyard after it was flipped face-up, you lose"), ("từ sân xuống Mộ, bạn mất", "từ sân xuống Mộ sau khi đã được lật ngửa, bạn mất")),
    85489096: (("of of the Labyrinth", "of the Labyrinth"),) * 2,  # Arsenal Summoner
    # Graceful Dice, Skull Dice: they end with the turn they are used in, the opponent's too
    74137509: THIS_TURN,
    126218: THIS_TURN,
    # Germ Infection: the Standby Phase of the player who controls the card, as on the Japanese card
    24668830: (("at each of its Standby Phases", "during each of your Standby Phases"), ("vào mỗi Pha Chuẩn Bị của nó", "trong mỗi Pha Chuẩn Bị của bạn")),
}


# Whole texts (English, Vietnamese). The Toon cards share their sentences; the two kinds of Toon monsters are different on
# purpose, as in 2005: the first four come only through Toon World and pay to attack.
TOON_BOTH = ('Cannot attack the turn it is Summoned. If "Toon World" on the field is destroyed, destroy this card.',
             'Không thể tấn công trong lượt được Triệu Hồi. Nếu "Toon World" trên sân bị phá hủy, phá hủy lá bài này.')
TOON_OLD = ('Cannot be Normal Summoned/Set. Must first be Special Summoned from your hand while you control "Toon World", by Tributing '
            '2 monsters (1 if this card is Level 5 or 6, none if it is Level 4 or lower). ' + TOON_BOTH[0] + ' You must pay 500 LP to '
            'declare an attack with this card. If your opponent controls no Toon monsters, this card can attack your opponent directly. '
            'If your opponent controls a face-up Toon monster, this card can only attack Toon monsters.',
            'Không thể Triệu Hồi Thường/Úp. Lần đầu phải được Triệu Hồi Đặc Biệt từ tay khi bạn điều khiển "Toon World", bằng cách Hiến Tế '
            '2 quái thú (1 nếu lá bài này Cấp 5 hoặc 6, không cần nếu Cấp 4 trở xuống). ' + TOON_BOTH[1] + ' Phải trả 500 LP để tuyên bố '
            'tấn công bằng lá bài này. Nếu đối thủ không điều khiển quái thú Toon nào, lá bài này có thể tấn công trực tiếp đối thủ. '
            'Nếu đối thủ điều khiển quái thú Toon ngửa, lá bài này chỉ có thể tấn công quái thú Toon.')
TOON_NEW = (TOON_BOTH[0] + ' While you control "Toon World" and your opponent controls no Toon monsters, this card can attack your opponent directly. ',
            TOON_BOTH[1] + ' Khi bạn điều khiển "Toon World" và đối thủ không điều khiển quái thú Toon nào, lá bài này có thể tấn công trực tiếp đối thủ. ')


def toon(en, vi):
    return TOON_NEW[0] + en, TOON_NEW[1] + vi


FULL = {
    53183600: TOON_OLD,  # Blue-Eyes Toon Dragon
    38369349: TOON_OLD,  # Manga Ryu-Ran
    65458948: TOON_OLD,  # Toon Mermaid
    91842653: (ARCHFIEND[0][1] + TOON_OLD[0], ARCHFIEND[1][1] + TOON_OLD[1]),  # Toon Summoned Skull
    79875176: toon("You can Tribute 1 monster; inflict 500 damage to your opponent.",
                   "Bạn có thể Hiến Tế 1 quái thú; gây 500 sát thương cho đối thủ."),  # Toon Cannon Soldier
    42386471: toon("If this card inflicts battle damage to your opponent: Discard 1 random card from your opponent's hand.",
                   "Nếu lá bài này gây sát thương chiến đấu cho đối thủ: Bỏ ngẫu nhiên 1 lá bài từ tay đối thủ."),  # Toon Gemini Elf
    16392422: toon("If this card inflicts battle damage to your opponent: Draw 1 card.",
                   "Nếu lá bài này gây sát thương chiến đấu cho đối thủ: Rút 1 lá bài."),  # Toon Masked Sorcerer
    15270885: toon("If this card attacks, it is changed to Defense Position at the end of the Battle Phase, and its battle position "
                   "cannot be changed until the End Phase of your next turn.",
                   "Nếu lá bài này tấn công, nó bị chuyển sang tư thế Phòng Thủ vào cuối Pha Chiến Đấu, và tư thế chiến đấu của nó "
                   "không thể bị thay đổi cho đến Pha Kết Thúc của lượt tiếp theo của bạn."),  # Toon Goblin Attack Force
    43509019: ("When an opponent's monster declares an attack targeting a face-up Level 4 or lower Toon monster you control: You can make "
               "the attack a direct attack instead.",
               "Khi quái thú của đối thủ tuyên bố tấn công 1 quái thú Toon ngửa Cấp 4 trở xuống bạn điều khiển: Bạn có thể đổi đòn đó "
               "thành tấn công trực tiếp."),  # Toon Defense
    89997728: ('Add 1 card from your Deck to your hand that includes "Toon" in its card name, or is named "Manga Ryu-Ran".',
               'Thêm 1 lá bài có "Toon" trong tên, hoặc có tên "Manga Ryu-Ran", từ Bộ Bài lên tay bạn.'),  # Toon Table of Contents
    15259703: ("Activate this card by paying 1000 LP.", "Kích hoạt lá bài này bằng cách trả 1000 LP."),  # Toon World
    # the official cards, as the GOAT list names them (build_goat_pool.py)
    28563545: ("When this card is Normal Summoned or Flip Summoned: Target 1 face-up Dragon-Type monster on the field; destroy it.",
               "Khi lá bài này được Triệu Hồi Thường hoặc Triệu Hồi Lật: Chọn 1 quái thú Tộc Rồng ngửa trên sân; phá hủy nó."),  # Dragon Seeker
    15800838: ("Declare 1 card name; if that card is in your opponent's hand, they must discard all copies of it, otherwise you discard "
               "1 random card.",
               "Tuyên bố 1 tên lá bài; nếu lá bài đó có trên tay đối thủ, họ phải bỏ tất cả các bản sao của nó, nếu không bạn bỏ ngẫu "
               "nhiên 1 lá bài."),  # Mind Crush
    80604091: ("During your Main Phase or your opponent's Battle Phase: You can pay 500 LP; immediately after this effect resolves, Normal "
               "Summon/Set 1 monster.",
               "Trong Pha Chính của bạn hoặc Pha Chiến Đấu của đối thủ: Bạn có thể trả 500 LP; ngay sau khi hiệu ứng này được giải quyết, "
               "Triệu Hồi Thường hoặc Úp 1 quái thú."),  # Ultimate Offering
    99173029: ("Spirit monsters do not return to the hand during the End Phase. Once per turn, during your End Phase, discard 1 card or "
               "destroy this card. When this card leaves the field, all face-up Spirit monsters go back to the owners' hands.",
               "Các quái thú Spirit không quay về tay trong Pha Kết Thúc. Mỗi lượt 1 lần, trong Pha Kết Thúc của bạn, bỏ 1 lá bài hoặc "
               "phá hủy lá bài này. Khi lá bài này rời sân, đưa tất cả quái thú Spirit ngửa về tay chủ sở hữu."),  # Spiritual Energy Settle Machine
}


def corrected(code, lang, text):
    if code in FULL:
        return FULL[code][lang]
    old, new = TEXTS[code][lang] or ("", "")
    return text.replace(old, new, 1) if old else text if text.startswith(new) else new + text


def correct_texts():
    """The two lists the databases are built from; main() does the databases themselves."""
    for name in ("catalog.json", "vi_translations_verified.json"):
        path = os.path.join(ROOT, "data", name)
        with open(path, encoding="utf-8", newline="") as f:
            old = f.read()
        o = json.loads(old)
        if name == "catalog.json":
            for c in o["cards"]:
                if c["id"] in TEXTS or c["id"] in FULL:
                    c["desc_en"], c["desc_vi"] = corrected(c["id"], 0, c["desc_en"]), corrected(c["id"], 1, c["desc_vi"])
            new = json.dumps(o, ensure_ascii=False)
        else:
            for code in [*TEXTS, *FULL]:
                if str(code) in o["descriptions"]:
                    o["descriptions"][str(code)] = corrected(code, 1, o["descriptions"][str(code)])
            new = json.dumps(o, ensure_ascii=False, indent=2).replace("\n", "\r\n")
        if new != old:
            with open(path, "w", encoding="utf-8", newline="") as f:
                f.write(new)
        print(f"{path}: {'corrected' if new != old else 'unchanged'}")


def main():
    for k, lang in enumerate(("en", "vi")):
        path = os.path.join(ROOT, "data", f"cards_{lang}.cdb")
        db = sqlite3.connect(path)
        n = 0
        for (code, i), text in STRINGS.items():
            n += db.execute(f"update texts set str{i + 1}=? where id=? and trim(coalesce(str{i + 1},''))=''", (text[k], code)).rowcount
        for code in [*TEXTS, *FULL]:
            for i, desc in db.execute("select t.id, t.desc from texts t join datas d on d.id=t.id where d.id=? or d.alias=?", (code, code)).fetchall():
                if corrected(code, k, desc) != desc:
                    n += db.execute("update texts set desc=? where id=?", (corrected(code, k, desc), i)).rowcount
        db.commit()
        db.close()
        copy = os.path.join(ROOT, "engine", "runtime", f"cards_{lang}.cdb")
        if n and os.path.isdir(os.path.dirname(copy)):
            shutil.copy2(path, copy)
        print(f"{n} texts and strings written in {path}")
    correct_texts()


if __name__ == "__main__":
    main()
