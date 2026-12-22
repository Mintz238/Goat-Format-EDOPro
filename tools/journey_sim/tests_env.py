"""One duel per environment rule added after v1.6.0: does it do what its text says?

  python tools/journey_sim/tests_env.py [rule id ...]

Player 0 owns the rule and moves first.
"""
import sys

from journey_sim import Case, run_cases, report, DECK, HAND, MZONE, SZONE, GRAVE, ATTACK, DEFENSE, SET
from tests_mods import e, field, hand, grave, N, SAVE, DELTA, NEXT_TURN, ATTACK_ON_MY_TURN, OPPONENT_ATTACKS
from tests_mods import OX, ELF, SKULL, MOKEY, GEMINI, DIAN, JAR, LP0, LP1

# vanilla Level 4 or lower monsters by Attribute / Type: (code, ATK, DEF)
DARK, FIRE, WATER, WIND, LIGHT = (32864, 1200, 900), (5388481, 1700, 1150), (2118022, 1500, 900), (3134241, 1500, 800), (2863439, 1100, 1400)
EARTH = (OX, 1700, 1000)
WARRIOR, CASTER, DRAGON, FIEND, MACHINE, ZOMBIE = (1184620, 1500), (2468169, 1100), (11091375, 1900), (4920010, 900), (2311603, 1600), (32864, 1200)

CASES = []


def case(env, v, lua, cards=(), **kw):
    CASES.append(Case(env, lua, cards=cards, rules0=[(env, v)], **kw))


def atk(p, code):
    return "T.atk(%d,%d)" % (p, code)


def dfn(p, code):
    return "T.def(%d,%d)" % (p, code)


def burn(p, v):
    return "T.run(function() Duel.Damage(%d,%d,REASON_EFFECT) end)\n" % (p, v)


case("B11", 25, ATTACK_ON_MY_TURN + e("hit", LP1, 6300) + e("healed", LP0, 8425), [field(0, OX)])
case("B11", 25, OPPONENT_ATTACKS + e("no heal when hit", LP0, 6100), [field(1, GEMINI)])
case("B14", 500, e("healed", LP0, 8500))
case("B15", 500, e("hit", LP1, 7500))
case("B16", 20, OPPONENT_ATTACKS + e("took", LP0, 7800) + e("returned", LP1, 7960), [field(0, OX), field(1, GEMINI)])
case("B17", 25, burn(0, 1000) + e("took", LP0, 7000) + e("returned", LP1, 7750))
case("B18", 150, "T.use(%d)\n" % DIAN + e("healed", LP0, 9150), [hand(0, DIAN)])
case("B19", 150, "T.pass()\nT.summon(%d)\n" % OX + e("taxed", LP1, 7850), [hand(1, OX)])
case("B20", 2, OPPONENT_ATTACKS + e("survived", "T.n(0,LOCATION_MZONE,%d)" % MOKEY, 1), [field(0, MOKEY), field(1, GEMINI)])
case("B21", 100, OPPONENT_ATTACKS.replace("T.battle()", "T.battle()") + e("nothing for the foe", LP1, 8000), [field(0, MOKEY, DEFENSE), field(1, GEMINI)])
case("B21", 100, ATTACK_ON_MY_TURN + e("pierced", LP1, 6100), [field(0, GEMINI), field(1, MOKEY, DEFENSE)])
case("B22", 2, OPPONENT_ATTACKS + e("no damage", LP0, 8000), [field(1, GEMINI)])
case("B23", 1, SAVE + NEXT_TURN + e("draw and rescue", DELTA, 2))
case("B23", 1, SAVE + NEXT_TURN + e("monster on the field: only the draw", DELTA, 1), [field(0, OX)])
case("B23", 1, SAVE + NEXT_TURN + e("monsters in hand do not matter", DELTA, 2), [hand(0, OX)] * 2)
case("B24", 1, SAVE + "T.pass()\n" + e("drew", DELTA, 1))
case("B25", 30, e("dead", atk(0, OX), 1790), [field(0, OX), grave(0, MOKEY), grave(0, MOKEY), grave(0, MOKEY)])
case("B26", 50, e("two", atk(0, OX), 1800), [field(0, OX), field(0, ELF)])
case("B27", 300, e("even", atk(0, OX), 1700) + "T.run(function() Duel.SetLP(0,4000) end)\n" + e("behind", atk(0, OX), 2000), [field(0, OX)])
case("B28", 200, e("down", atk(1, GEMINI), 1700), [field(0, OX), field(0, ELF), field(1, GEMINI)])
case("B29", 1, "T.pass()\n" + e("milled", N(1, "GRAVE"), 1))
case("B30", 100, "T.pass()\nT.use(%d)\n" % DIAN + e("taxed", LP1, 8900), [hand(1, DIAN)])
case("B31", 1, "T.run(function() Duel.Destroy(T.find(0,LOCATION_SZONE,%d),REASON_EFFECT) end)\n" % DIAN + e("kept", N(0, "SZONE"), 1),
     [(0, DIAN, SZONE, SET)])
case("B32", 200, e("low", atk(0, OX), 1900) + e("high", atk(0, SKULL), 2500), [field(0, OX), field(0, SKULL)])
case("B33", 300, e("low", atk(0, OX), 1700) + e("high", atk(0, SKULL), 2800), [field(0, OX), field(0, SKULL)])
# narrow buffs: ATK only, DEF only or both (2026-12-13)
for env, (code, a, d), up_atk, up_def in (("B34", DARK, 1, 1), ("B35", LIGHT, 1, 1), ("B36", FIRE, 1, 0), ("B37", WATER, 0, 1),
                                          ("B38", EARTH, 0, 1), ("B39", WIND, 1, 0)):
    other = OX if env != "B38" else FIRE[0]
    case(env, 200, e("atk", atk(0, code), a + 200 * up_atk) + e("def", dfn(0, code), d + 200 * up_def) + e("other", atk(0, other), 1700),
         [field(0, code), field(0, other)])
for env, (code, a), up_atk in (("B40", WARRIOR, 1), ("B41", CASTER, 0), ("B42", DRAGON, 1), ("B43", FIEND, 1), ("B44", MACHINE, 0),
                               ("B46", ZOMBIE, 1)):
    case(env, 300, e("atk", atk(0, code), a + 300 * up_atk) + e("other", atk(0, OX), 1700), [field(0, code), field(0, OX)])
case("B41", 300, "T.run(function() D0=T.mon(0,%d):GetBaseDefense() end)\n" % CASTER[0] + e("def", "T.def(0,%d)-D0" % CASTER[0], 300),
     [field(0, CASTER[0])])
case("B45", 300, e("beast-warrior", atk(0, OX), 2000) + e("other", atk(0, GEMINI), 1900), [field(0, OX), field(0, GEMINI)])
# tribe sigils of the other starting packs (2026-12-14): every Type of the rule, one card each
for env, pairs, both in (("B65", ((2118022, 1500, 900), (13429800, 1600, 800), (42071342, 1800, 1500)), 0),
                         ("B66", ((3134241, 1500, 800), (22910685, 500, 1600), (15480588, 1500, 1200)), 0),
                         ("B67", ((27288416, 300, 100),), 1),
                         ("B68", ((2863439, 1100, 1400), (21817254, 750, 600)), 0),
                         ("B69", ((10262698, 1100, 1400), (5388481, 1700, 1150), (1784619, 1500, 800)), 0)):
    for code, a, d in pairs:
        case(env, 250, e("atk", atk(0, code), a + 250) + e("def", dfn(0, code), d + 250 * both) + e("other", atk(0, OX), 1700),
             [field(0, code), field(0, OX)])
case("B47", 200, "T.run(function() Duel.SpecialSummon(T.token(0,%d),0,0,0,false,false,POS_FACEUP_ATTACK) end)\n" % OX + e("healed", LP0, 8200))
case("B48", 2, SAVE + NEXT_TURN + e("two draws", DELTA, 2))
# defense and Spells/Traps (2026-12-13)
case("B58", 1, ATTACK_ON_MY_TURN + e("attacked with DEF", LP1, 6000), [field(0, ELF, DEFENSE)])
case("B59", 500, OPPONENT_ATTACKS + e("attacker weakened", atk(1, GEMINI), 1400) + e("wall hit back", LP1, 7400),
     [field(0, ELF, DEFENSE), field(1, GEMINI)])
case("B59", 500, OPPONENT_ATTACKS + e("attack position: nothing", atk(1, GEMINI), 1900), [field(0, ELF), field(1, GEMINI)])
case("B60", 300, e("defense", dfn(0, ELF), 2300) + e("attack position", dfn(0, OX), 1000), [field(0, ELF, DEFENSE), field(0, OX)])
case("B60", 300, OPPONENT_ATTACKS + e("flipped: atk", atk(0, ELF), 1100) + e("flipped: def", dfn(0, ELF), 2300),
     [(0, ELF, MZONE, SET), field(1, GEMINI)])
case("B61", 2, e("two traps set", N(0, "SZONE"), 2) + e("from the deck", "T.n(0,LOCATION_DECK,%d)" % JAR, 1), [(0, JAR, DECK, SET)] * 3)
case("B62", 1, "T.use(%d)\nT.use(%d)\n" % (DIAN, DIAN) + e("once: atk", atk(0, OX), 2200) + e("once: def", dfn(0, OX), 1500),
     [field(0, OX), hand(0, DIAN), hand(0, DIAN)])
case("B63", 5, "T.sset(%d)\nT.pass()\nT.pass()\nT.use(%d)\n" % (JAR, JAR) + e("trap blast", LP1, 7600), [hand(0, JAR)])
case("B64", 300, "T.use(%d)\n" % DIAN + e("def", dfn(0, OX), 1300) + "T.pass()\n" + e("on their turn", dfn(0, OX), 1300)
     + "T.pass()\n" + e("gone", dfn(0, OX), 1000), [field(0, OX), hand(0, DIAN)])

case("F05", 25, ATTACK_ON_MY_TURN + e("more", LP1, 5875), [field(0, OX)])
case("F06", 20, ATTACK_ON_MY_TURN + e("less", LP1, 6640), [field(0, OX)])
case("F07", 200, e("mine", LP0, 8200) + "T.pass()\n" + e("theirs", LP1, 8200))
case("F08", 300, e("defense", dfn(0, ELF), 1700) + e("attack position", dfn(0, OX), 1000), [field(0, ELF, DEFENSE), field(0, OX)])
# burn over time: a share of the LP the target started the duel with (2026-12-13)
case("F09", 5, e("mine", LP0, 7600) + "T.pass()\n" + e("theirs", LP1, 7600))
case("F09", 5, e("mine", LP0, 7600) + "T.pass()\n" + e("theirs: of their own LP", LP1, 3800), lp=(8000, 4000))
case("B02", 5, "T.pass()\n" + e("burned", LP1, 7600))
case("B02", 5, "T.pass()\n" + e("burned: of the foe LP", LP1, 3800), lp=(8000, 4000))
case("S24", 5, "T.pass()\n" + e("shadow", LP1, 3800) + e("not me", LP0, 8000), lp=(8000, 4000))
case("F10", 200, "T.pass()\n" + e("lost atk", atk(1, GEMINI), 1700), [field(1, GEMINI)])
case("F11", 300, e("high", atk(1, SKULL), 2800) + e("low", atk(0, OX), 1700), [field(0, OX), field(1, SKULL)])
case("F12", 300, e("mine", atk(0, OX), 2000) + e("theirs", atk(1, GEMINI), 2200), [field(0, OX), field(1, GEMINI)])

case("H08", 300, e("hurt", LP0, 7700))
case("H09", 5, ATTACK_ON_MY_TURN + e("cannot attack", LP1, 8000), [field(0, OX)])
case("H10", 100, "T.summon(%d)\n" % OX + e("fee", LP0, 7900), [hand(0, OX)])
case("H11", 200, e("def", dfn(0, ELF), 1800), [field(0, ELF)])
case("H12", 300, ATTACK_ON_MY_TURN + e("weak swing", LP1, 6600), [field(0, OX)])
case("H13", 1, "T.pass()\n" + e("slipped", N(0, "GRAVE"), 1))
case("H14", 200, "T.pass()\n" + e("foe healed", LP1, 8200))
case("H15", 300, e("high", atk(0, SKULL), 2200) + e("low", atk(0, OX), 1700), [field(0, OX), field(0, SKULL)])
case("H16", 20, burn(0, 1000) + e("more", LP0, 6800))
case("H17", 200, e("foe up", atk(1, GEMINI), 2100), [field(1, GEMINI)])
case("H18", 200, e("exposed", LP0, 7800))

# ---------------- mods handed out during the duel (2026-12-13)
# hidden variants V[i] = code VARIANT_BASE + i hold one mod each; data = [members, codes..., mods, holders...]
V1, V2, V3 = 1_900_000_001, 1_900_000_002, 1_900_000_003
LOAD = "T.run(function() Duel.LoadScript('journey_mods.lua') end)\n"


def flag(p, loc, code, holder):
    return "Duel.GetFieldGroup(%d,%s,0):FilterCount(function(c) return c:GetOriginalCode()==%d and c:GetFlagEffect(%d)>0 end,nil)" % (
        p, loc, code, holder)


def runtime(name, rule, data, holders, lua, cards=(), **kw):
    CASES.append(Case(name, lua, cards=cards, variants=holders, rules0=[(rule, 1, data)], **kw))


# Legacy: a copy goes to the GY, the copy in hand gets +500 ATK (counts once summoned) and its hint
runtime("B50", "B50", [1, OX, 2, V1, V2], [(OX, [("power", 500)]), (OX, [("pierce", 1)])],
        "T.run(function() Duel.Destroy(T.mon(0,%d),REASON_EFFECT) end)\n" % OX
        + e("hint on the copy in hand", flag(0, "LOCATION_HAND", OX, V1), 1)
        + e("not the copy of the foe", flag(1, "LOCATION_HAND", OX, V1), 0)
        + "T.summon(%d)\n" % OX + e("+500 once summoned", atk(0, OX), 2200),
        [field(0, OX), hand(0, OX), hand(1, OX)])
# Legacy with an after-resolve mod: the second Dian Keto also draws 1; the next mod goes to the third copy only
runtime("B50", "B50", [1, DIAN, 2, V1, V2], [(DIAN, [("insight", 1)]), (DIAN, [("blessing", 300)])],
        SAVE + "T.use(%d)\n" % DIAN + e("first: no draw", DELTA, -1) + e("both copies got it", flag(0, "LOCATION_HAND", DIAN, V1), 2)
        + "T.use(%d)\n" % DIAN + e("second: healed and drew", DELTA, -1)
        + e("LP", LP0, 10000 + 300 * 0) + e("last copy has both", flag(0, "LOCATION_HAND", DIAN, V2), 1),
        [hand(0, DIAN), hand(0, DIAN), hand(0, DIAN)])
# Legacy: nothing for a card without copies, and the opponent's cards never count
runtime("B50", "B50", [1, OX, 1, V1], [(OX, [("power", 500)])],
        "T.run(function() Duel.Destroy(T.mon(1,%d),REASON_EFFECT) end)\n" % OX + e("card of the foe: nothing", flag(0, "LOCATION_HAND", OX, V1), 0),
        [field(1, OX), hand(0, OX)])
# Blessing: the first card the owner draws each turn; not the foe draw, not the second draw of the turn
runtime("B51", "B51", [1, MOKEY, 3, V1, V2, V3], [(MOKEY, [("power", 300)]), (MOKEY, [("armor", 300)]), (MOKEY, [("pierce", 1)])],
        # the simulator lets player 0 draw on turn 1 too
        e("turn 1 draw: first mod", flag(0, "LOCATION_HAND", MOKEY, V1), 1)
        + e("opening hand got nothing", flag(0, "LOCATION_HAND", MOKEY, V2), 0)
        + "T.pass()\n" + e("foe drew: nothing", flag(1, "LOCATION_HAND", MOKEY, V2), 0)
        + "T.pass()\n" + e("turn 3 draw: second mod", flag(0, "LOCATION_HAND", MOKEY, V2), 1)
        + "T.run(function() Duel.Draw(0,1,REASON_EFFECT) end)\n" + e("second draw of the turn: nothing", flag(0, "LOCATION_HAND", MOKEY, V3), 0)
        + NEXT_TURN + e("turn 5: third mod", flag(0, "LOCATION_HAND", MOKEY, V3), 1),
        decks=[[MOKEY] * 20, [MOKEY] * 20])

# tribe combo sigils B70-B81 (2026-12-18): only pack combos give them
AQUA, FISH, WINGED, ROCK, PYRO, INSECT = 2118022, 13429800, 21817254, 10262698, 5388481, 3134241
case("B70", 200, ATTACK_ON_MY_TURN + e("dragon pierced", LP1, 6000), [field(0, DRAGON[0]), field(1, MOKEY, DEFENSE)])
case("B70", 200, ATTACK_ON_MY_TURN + e("not a dragon", LP1, 8000), [field(0, OX), field(1, MOKEY, DEFENSE)])
case("B71", 200, ATTACK_ON_MY_TURN + e("warrior grew", atk(0, WARRIOR[0]), 1700) + NEXT_TURN + e("still", atk(0, WARRIOR[0]), 1700),
     [field(0, WARRIOR[0]), field(1, MOKEY)])
case("B72", 200, "T.use(%d)\n" % DIAN + e("caster", atk(0, CASTER[0]), 1300) + e("other", atk(0, OX), 1700) + "T.pass()\n"
     + e("over at the end of the turn", atk(0, CASTER[0]), 1100), [field(0, CASTER[0]), field(0, OX), hand(0, DIAN)])
case("B73", 300, OPPONENT_ATTACKS + e("fiend died: burn", LP1, 7700), [field(0, FIEND[0]), field(1, GEMINI)])
case("B73", 300, OPPONENT_ATTACKS + e("other died: nothing", LP1, 8000), [field(0, MOKEY), field(1, GEMINI)])
case("B74", 100, "T.run(function() A0=T.atk(0,%d) end)\n" % MACHINE[0] + NEXT_TURN + e("machine grew", "T.atk(0,%d)-A0" % MACHINE[0], 100)
     + e("other", atk(0, OX), 1700), [field(0, MACHINE[0]), field(0, OX)])
case("B75", 150, e("two beasts", atk(0, OX), 1850) + e("other", atk(0, GEMINI), 1900), [field(0, OX), field(0, OX), field(0, GEMINI)])
case("B75", 150, e("alone", atk(0, OX), 1700), [field(0, OX)])
case("B76", 3, NEXT_TURN + e("zombie back", "T.n(0,LOCATION_MZONE,%d)" % ZOMBIE[0], 1), [grave(0, ZOMBIE[0])])
case("B76", 3, NEXT_TURN + e("not with a monster", "T.n(0,LOCATION_MZONE,%d)" % ZOMBIE[0], 0), [grave(0, ZOMBIE[0]), field(0, OX)])
case("B77", 150, ATTACK_ON_MY_TURN + e("aqua attack", LP1, 6350), [field(0, AQUA)])
case("B77", 150, ATTACK_ON_MY_TURN + e("fish attack", LP1, 6250), [field(0, FISH)])
case("B78", 200, OPPONENT_ATTACKS + e("poisoned atk", atk(1, GEMINI), 1700) + e("poisoned def", dfn(1, GEMINI), 700),
     [field(0, INSECT), field(1, GEMINI)])
case("B78", 200, OPPONENT_ATTACKS + e("other: nothing", atk(1, GEMINI), 1900), [field(0, MOKEY), field(1, GEMINI)])
case("B79", 150, "T.run(function() L0=T.lp(0) end)\n" + NEXT_TURN + e("two fairies", "T.lp(0)-L0", 300), [field(0, MOKEY), field(0, MOKEY)])
case("B80", 200, ATTACK_ON_MY_TURN + e("winged direct", LP1, 7050), [field(0, WINGED)])
case("B80", 200, ATTACK_ON_MY_TURN + e("not direct", LP1, 8000), [field(0, WINGED), field(1, MOKEY, DEFENSE)])
case("B81", 100, "T.pass()\n" + e("two earth monsters", LP1, 7800), [field(0, ROCK), field(0, PYRO), field(0, OX)])

# system rule FUSIONPOOL (2026-12-18): the Extra Deck always holds one copy of every Fusion in its data
BICK, BLACK_SKULL, CRASS, DREAM, POLY = 25655502, 11901678, 93889755, 13215230, 24094653
POOL = [BICK, BLACK_SKULL, 63519819]
X_BICK = "T.n(0,LOCATION_EXTRA,%d)" % BICK
USE_POLY = "T.use(%d)\n" % POLY
CASES.append(Case("FUSIONPOOL fills the Extra Deck", e("Bickuribox", X_BICK, 1) + e("all three", "T.count(0,LOCATION_EXTRA)", 3),
                  cards=[field(0, OX)], rules0=[("FUSIONPOOL", 0, POOL)]))
CASES.append(Case("FUSIONPOOL: the same Fusion again and again",
                  USE_POLY + e("1st", "T.n(0,LOCATION_MZONE,%d)" % BICK, 1) + e("refilled 1", X_BICK, 1)
                  + USE_POLY + e("2nd", "T.n(0,LOCATION_MZONE,%d)" % BICK, 2) + e("refilled 2", X_BICK, 1)
                  + USE_POLY + e("3rd", "T.n(0,LOCATION_MZONE,%d)" % BICK, 3) + e("size stays", "T.count(0,LOCATION_EXTRA)", 3),
                  cards=[hand(0, POLY)] * 3 + [hand(0, c) for c in (CRASS, DREAM) * 3], rules0=[("FUSIONPOOL", 0, POOL)]))
CASES.append(Case("FUSIONPOOL: no Polymerization, no Fusion",
                  e("nothing summoned", "T.count(0,LOCATION_MZONE)", 2) + e("pool intact", "T.count(0,LOCATION_EXTRA)", 3),
                  cards=[hand(0, CRASS), field(0, CRASS), field(0, DREAM)], rules0=[("FUSIONPOOL", 0, POOL)]))
CASES.append(Case("FUSIONPOOL: the foe gets none",
                  e("foe extra", "T.count(1,LOCATION_EXTRA)", 0), cards=[field(0, OX)], rules0=[("FUSIONPOOL", 0, POOL)]))

# sigils and modifiers tell the client what fired (HINT_JOURNEY 204, 2026-12-18): who, which card, which line
RB, VB = 1_950_000_000, 1_900_000_000
CASES.append(Case("SHOW: a sigil at the start of the duel is quiet", e("healed", LP0, 8500), rules0=[("B14", 500)], shown=[]))
CASES.append(Case("SHOW: B18 shows itself when a Spell heals", "T.use(%d)\n" % DIAN + e("healed", LP0, 9150),
                  cards=[hand(0, DIAN)], rules0=[("B18", 150)], shown=[(0, RB + 1, 0)]))
CASES.append(Case("SHOW: B19 of the owner shows for the foe's Summon", "T.pass()\nT.summon(%d)\n" % OX + e("taxed", LP1, 7850),
                  cards=[hand(1, OX)], rules0=[("B19", 150)], shown=[(0, RB + 1, 0)]))
CASES.append(Case("SHOW: a foe sigil is shown as the foe's", "T.pass()\nT.pass()\nT.summon(%d)\n" % OX + e("taxed", LP0, 7850),
                  cards=[hand(0, OX)], rules1=[("B19", 150)], shown=[(1, RB + 1, 0)]))
CASES.append(Case("SHOW: B31 protection is shown by the core", "T.run(function() Duel.Destroy(T.find(0,LOCATION_SZONE,%d),REASON_EFFECT) end)\n" % DIAN + e("kept", N(0, "SZONE"), 1),
                  cards=[(0, DIAN, SZONE, SET)], rules0=[("B31", 1)], shown=[(0, RB + 1, 0)]))
CASES.append(Case("SHOW: B03 shows when it cuts battle damage", OPPONENT_ATTACKS + e("hit", LP0 + "<8000", "true"),
                  cards=[field(1, GEMINI)], rules0=[("B03", 50)], shown=[(0, RB + 1, 0)]))
CASES.append(Case("SHOW: a stat sigil is silent", e("buffed", atk(0, OX), 1750), cards=[field(0, OX)], rules0=[("B05", 50)], shown=[]))
CASES.append(Case("SHOW: a modifier on the field shows its own line", ATTACK_ON_MY_TURN + e("burn and hit", LP1, 5800),
                  cards=[(0, "v1", MZONE, ATTACK)], variants=[(OX, [("power", 100), ("flame_charge", 400)])], shown=[(0, VB + 1, 1)]))
CASES.append(Case("SHOW: a bonus of a Spell shows the modifier", "T.use(V[1])\n" + e("healed", LP0, 9500),
                  cards=[(0, "v1", HAND, SET)], variants=[(DIAN, [("blessing", 500)])], shown=[(0, VB + 1, 0)]))

if __name__ == "__main__":
    wanted = sys.argv[1:]
    cases = [c for c in CASES if not wanted or c.name in wanted]
    sys.exit(1 if report(run_cases(cases)) else 0)
