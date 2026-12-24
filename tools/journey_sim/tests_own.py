"""One duel per sigil of the packs (B82-B135, 2026-12-18) and of their families (B136-B141, 2026-12-22): does it do what its text says, and only that?

  python tools/journey_sim/tests_own.py [case name ...]

Player 0 owns the rule and moves first. Every sigil has a case that fires it and one that must not.
"""
import sys

from journey_sim import Case, run_cases, report, DECK, HAND, MZONE, SZONE, GRAVE, ATTACK, DEFENSE, SET
from tests_mods import e, field, hand, grave, N, SAVE, DELTA, NEXT_TURN, ATTACK_ON_MY_TURN, OPPONENT_ATTACKS
from tests_mods import OX, ELF, SKULL, MOKEY, GEMINI, DIAN, JAR, MAGICIAN, LP0, LP1

RB = 1_950_000_000
HINOTAMA, OOKAZI = 46130346, 19523799
CASES = []


def atk(p, code):
    return "T.atk(%d,%d)" % (p, code)


def dfn(p, code):
    return "T.def(%d,%d)" % (p, code)


REMOVED = None
ALL = ["B%d" % n for n in range(82, 142)]


def case(name, env, v, lua, cards=(), shown=None, **kw):
    rules1 = kw.pop("rules1", [])
    rules0 = kw.pop("rules0", [(env, v)] if env else [])
    CASES.append(Case(name, lua, cards=list(cards), rules0=rules0, rules1=rules1, shown=shown, **kw))


# every rule loads and runs a few turns without a script error
for env in ALL:
    case("smoke " + env, env, 500, "T.pass()\nT.pass()\nT.pass()\n" + e("alive", LP0 + ">0", "true"), [field(0, OX), field(1, GEMINI)])


AXE, MIRROR, MAGICIAN_ID = 40619825, 44095762, MAGICIAN
CASTER_CARD, WARRIOR_CARD, DRAGON_CARD, FIEND_CARD, MACHINE_CARD, ZOMBIE_CARD = 2468169, 1184620, 11091375, 4920010, 2311603, 32864
AQUA, FISH, WINGED, ROCK, PYRO, INSECT = 2118022, 13429800, 21817254, 10262698, 5388481, 3134241
FLIP = "T.mset(%d)\nT.pass()\nT.pass()\nT.flip(%d)\n" % (MAGICIAN, MAGICIAN)
FOE_FLIP = "T.pass()\nT.mset(%d)\nT.pass()\nT.pass()\nT.flip(%d)\n" % (MAGICIAN, MAGICIAN)
BURN = lambda p, v: "T.run(function() Duel.Damage(%d,%d,REASON_EFFECT) end)\n" % (p, v)
HEAL = lambda p, v: "T.run(function() Duel.Recover(%d,%d,REASON_EFFECT) end)\n" % (p, v)
S1 = [(0, RB + 1, 0)]

# ---------------- burn
case("B82 card burn", "B82", 25, "T.use(%d)\n" % OOKAZI + e("800 + 25%", LP1, 7000), [hand(0, OOKAZI)], shown=S1)
case("B82 not battle damage", "B82", 25, ATTACK_ON_MY_TURN + e("direct attack", LP1, 6300), [field(0, OX)], shown=[])
case("B82 not the foe's burn", "B82", 25, "T.pass()\nT.use(%d)\n" % OOKAZI + e("800 only", LP0, 7200), [hand(1, OOKAZI)], shown=[])
case("B82 sigil burn (B15)", None, 0, e("500 + 25%", LP1, 7375), rules0=[("B82", 25), ("B15", 500)], shown=[])
case("B82 modifier burn", None, 0, "T.run(function() Duel.Destroy(T.mon(0,V[1]),REASON_EFFECT) end)\n" + e("400 + 25%", LP1, 7500),
     cards=[(0, "v1", MZONE, ATTACK)], variants=[(OX, [("last_gasp", 400)])], rules0=[("B82", 25)], shown=[(0, 1_900_000_001, 0), (0, RB + 1, 0)])
case("B82 + B17 on both sides stops", None, 0, BURN(0, 1000) + e("took 1000", LP0, 7000) + e("reflected 500 + 25%", LP1, 7375),
     rules0=[("B82", 25), ("B17", 50)], rules1=[("B82", 25), ("B17", 50)])
case("B82 grows within the turn", "B82", 10, "T.use(%d)\n" % OOKAZI * 3 + e("880 + 960 + 1040", LP1, 5120)
     + "T.pass()\nT.pass()\nT.use(%d)\n" % OOKAZI + e("a new turn starts again: 880", LP1, 4240), [hand(0, OOKAZI)] * 4)
case("B82 builds up 3 times at most", "B82", 10, "T.use(%d)\n" % OOKAZI * 5 + e("880 + 960 + 3 x 1040", LP1, 3040), [hand(0, OOKAZI)] * 5)
case("B82 + F01", None, 0, "T.use(%d)\n" % OOKAZI + e("1000, then 25% of it once, no loop", LP1, 6750),
     [hand(0, OOKAZI)], rules0=[("F01", 25), ("B82", 25)])
case("B82 damage blocked to 0", None, 0, "T.use(%d)\n" % OOKAZI + e("nothing", LP1, 8000), [hand(0, OOKAZI)],
     rules0=[("B82", 25)], rules1=[("B04", 100)])
case("B82 not on own sigil harm (H01)", None, 0, "T.pass()\nT.pass()\n" + e("only H01 hurt", LP0 + "<8000", "true") + e("foe untouched", LP1, 8000),
     rules0=[("B82", 25), ("H01", 500)])
case("B83 foe gains LP", "B83", 300, "T.pass()\nT.use(%d)\n" % DIAN + e("1000 - 300", LP1, 8700), [hand(1, DIAN)], shown=S1)
case("B83 own gain", "B83", 300, "T.use(%d)\n" % DIAN + e("no", LP0, 9000) + e("foe", LP1, 8000), [hand(0, DIAN)], shown=[])
case("B83 three times a turn", "B83", 200, HEAL(1, 100) * 4 + e("400 - 600", LP1, 7800))
case("B83 + B130 on both sides stops", None, 0, "T.use(%d)\n" % DIAN + e("owner", LP0, 8700) + e("foe", LP1, 7850), [hand(0, DIAN)],
     rules0=[("B83", 300), ("B130", 150)], rules1=[("B83", 300), ("B130", 150)])
case("B84 draws at the threshold", "B84", 900, SAVE + "T.use(%d)\nT.use(%d)\n" % (OOKAZI, HINOTAMA) + e("-2 +1", DELTA, -1), [hand(0, OOKAZI), hand(0, HINOTAMA)])
case("B84 below it", "B84", 900, SAVE + "T.use(%d)\n" % HINOTAMA + e("-1", DELTA, -1), [hand(0, HINOTAMA)])
case("B84 once a turn, again next turn", "B84", 300, SAVE + "T.use(%d)\nT.use(%d)\n" % (OOKAZI, HINOTAMA) + e("one draw", DELTA, -1)
     + NEXT_TURN + SAVE + "T.use(%d)\nT.use(%d)\n" % (OOKAZI, HINOTAMA) + e("one draw again", DELTA, -1),
     [hand(0, OOKAZI)] * 2 + [hand(0, HINOTAMA)] * 2, shown=S1 * 2)

# ---------------- flip
case("B85 flip kills", "B85", 1500, FLIP + e("MOKEY gone", N(1, "MZONE"), 0), [field(1, MOKEY), hand(0, MAGICIAN)], shown=S1)
case("B85 too strong", "B85", 1500, FLIP + e("GEMINI stays", N(1, "MZONE"), 1), [field(1, GEMINI), hand(0, MAGICIAN)], shown=[])
case("B86 flip monster is Set again", "B86", 1, "T.pass()\n" + e("down", "T.mon(0,%d):IsFacedown()" % MAGICIAN, "true") + e("OX up", "T.mon(0,%d):IsFaceup()" % OX, "true"),
     [field(0, MAGICIAN), field(0, OX)], shown=S1)
case("B86 only v of them", "B86", 1, "T.pass()\n" + e("one down", "T.count(0,LOCATION_MZONE)-Duel.GetMatchingGroupCount(Card.IsFaceup,0,LOCATION_MZONE,0,nil)", 1),
     [field(0, MAGICIAN), field(0, MAGICIAN)])
case("B87 draws on flip", "B87", 6, SAVE + FLIP + e("drew", DELTA, 1), [hand(0, MAGICIAN)], shown=S1)
case("B87 hand too big", "B87", 0, SAVE + FLIP + e("no extra card", DELTA, 0), [hand(0, MAGICIAN)], shown=[])

# ---------------- monarch
TRIB = "T.summon(%d)\n" % SKULL
case("B88 tribute summon", "B88", 300, TRIB + e("trap gone", N(1, "SZONE"), 0) + e("burn", LP1, 7700), [hand(0, SKULL), field(0, MOKEY), (1, JAR, SZONE, SET)], shown=S1)
case("B88 normal summon", "B88", 300, "T.summon(%d)\n" % OX + e("trap stays", N(1, "SZONE"), 1) + e("no burn", LP1, 8000), [hand(0, OX), (1, JAR, SZONE, SET)], shown=[])
case("B89 draw and ATK", "B89", 200, SAVE + TRIB + e("net 0", DELTA, 0) + e("skull", atk(0, SKULL), 2700), [hand(0, SKULL), field(0, MOKEY)], shown=S1)
case("B90 tribute heals", "B90", 3, TRIB + e("healed", LP0, 8240), [hand(0, SKULL), field(0, MOKEY)], shown=S1)
case("B90 no tribute", "B90", 300, "T.summon(%d)\n" % OX + e("nothing", LP0, 8000), [hand(0, OX)], shown=[])

# ---------------- chaos
case("B91 LIGHT and DARK in the GY", "B91", 200, e("buffed", atk(0, OX), 1900), [field(0, OX), grave(0, 2863439), grave(0, 32864)])
case("B91 only one", "B91", 200, e("not buffed", atk(0, OX), 1700), [field(0, OX), grave(0, 32864)])
REMOVE_GY = lambda p: "T.run(function() Duel.Remove(Duel.GetFieldGroup(%d,LOCATION_GRAVE,0),POS_FACEUP,REASON_EFFECT) end)\n" % p
case("B92 own cards, 3 at most", "B92", 200, REMOVE_GY(0) + e("600", LP1, 7400), [grave(0, MOKEY)] * 4, shown=S1)
case("B92 the foe's cards", "B92", 200, REMOVE_GY(1) + e("nothing", LP1, 8000), [grave(1, MOKEY)] * 2, shown=[])
case("B93 banished monster returns", "B93", 1, "T.run(function() Duel.Remove(T.mon(0,%d),POS_FACEUP,REASON_EFFECT) Duel.Remove(T.mon(0,%d),POS_FACEUP,REASON_EFFECT) end)\n" % (OX, ELF)
     + NEXT_TURN + e("one in the GY", N(0, "GRAVE"), 1), [field(0, OX), field(0, ELF)], shown=S1)

# ---------------- equip
EQUIP_OX = "T.use(%d)\n" % AXE
case("B94 attacks twice", "B94", 50, EQUIP_OX + ATTACK_ON_MY_TURN + e("2700 + 1350", LP1, 3950), [field(0, OX), hand(0, AXE)])
case("B94 no equip, one attack", None, 0, ATTACK_ON_MY_TURN + e("1700", LP1, 6300), [field(0, OX)])
case("B95 equip comes back once a turn", "B95", 2, EQUIP_OX + "T.run(function() Duel.Destroy(T.find(0,LOCATION_SZONE,%d),REASON_EFFECT) end)\n" % AXE
     + e("back in hand", "T.n(0,LOCATION_HAND,%d)" % AXE, 1) + EQUIP_OX + "T.run(function() Duel.Destroy(T.find(0,LOCATION_SZONE,%d),REASON_EFFECT) end)\n" % AXE
     + e("second time: stays in the GY", "T.n(0,LOCATION_GRAVE,%d)" % AXE, 1), [field(0, OX), hand(0, AXE)], shown=S1)
DESTROY_OX = "T.run(function() Duel.Destroy(T.mon(0,%d),REASON_EFFECT) end)\n" % OX
case("B96 armed monster survives once", "B96", 300, EQUIP_OX + e("def", dfn(0, OX), 1300) + DESTROY_OX + e("survived", N(0, "MZONE"), 1) + DESTROY_OX + e("second time dies", N(0, "MZONE"), 0),
     [field(0, OX), hand(0, AXE)])
case("B96 not armed", "B96", 300, DESTROY_OX + e("dies", N(0, "MZONE"), 0), [field(0, OX)])

# ---------------- zoo
case("B97 chain attack", "B97", 200, ATTACK_ON_MY_TURN + e("both gone", N(1, "MZONE"), 0), [field(0, OX), field(1, MOKEY, DEFENSE), field(1, MOKEY, DEFENSE)], shown=S1)
case("B97 without it: one", None, 0, ATTACK_ON_MY_TURN + e("one left", N(1, "MZONE"), 1), [field(0, OX), field(1, MOKEY, DEFENSE), field(1, MOKEY, DEFENSE)])
case("B99 grows on damage", "B99", 150, ATTACK_ON_MY_TURN + e("hit", LP1, 6300) + e("grew", atk(0, OX), 1850), [field(0, OX)], shown=S1)

# ---------------- ninja
case("B100 survivor is banished", "B100", 1600, ATTACK_ON_MY_TURN + e("ELF gone", N(1, "MZONE"), 0) + e("banished", "T.count(1,LOCATION_REMOVED)", 1), [field(0, OX), field(1, ELF, DEFENSE)], shown=S1)
case("B100 too strong", "B100", 1600, ATTACK_ON_MY_TURN + e("GEMINI stays", N(1, "MZONE"), 1), [field(0, OX), field(1, GEMINI)], shown=[])
case("B101 any card banished", "B101", 150, REMOVE_GY(0) + REMOVE_GY(1) + e("2 x 150", LP1, 7700), [grave(0, MOKEY), grave(1, MOKEY)], shown=S1 * 2)
case("B101 5 cards, 3 count", "B101", 150, REMOVE_GY(0) + e("450", LP1, 7550), [grave(0, MOKEY)] * 5)
case("B102 Level 4 comes back at the end of the turn", "B102", 4, "T.run(function() Duel.Remove(T.mon(0,%d),POS_FACEUP,REASON_EFFECT) end)\n" % OX + "T.pass()\n" + e("back", N(0, "MZONE"), 1), [field(0, OX)])
case("B102 too high a Level", "B102", 4, "T.run(function() Duel.Remove(T.mon(0,%d),POS_FACEUP,REASON_EFFECT) end)\n" % SKULL + "T.pass()\n" + e("stays banished", N(0, "MZONE"), 0), [field(0, SKULL)])

# ---------------- skill drain
case("B103 foe monster effect", "B103", 200, FOE_FLIP + e("200", LP1, 7800), [hand(1, MAGICIAN), grave(1, HINOTAMA)], shown=S1)
case("B105 foe special summons", "B105", 200, "T.run(function() Duel.SpecialSummon(T.token(1,%d),0,1,1,false,false,POS_FACEUP_ATTACK) end)\n" % OX + e("200", LP1, 7800), shown=S1)
case("B105 own special summon", "B105", 200, "T.run(function() Duel.SpecialSummon(T.token(0,%d),0,0,0,false,false,POS_FACEUP_ATTACK) end)\n" % OX + e("nothing", LP1, 8000), shown=[])

# ---------------- pacman
case("B106 Set monster is attacked", "B106", 200, OPPONENT_ATTACKS + e("survived", N(0, "MZONE"), 1) + e("attacker weaker", atk(1, GEMINI), 1700), [(0, OX, MZONE, SET), field(1, GEMINI)], shown=S1 * 2)
case("B106 face-up monster", "B106", 200, OPPONENT_ATTACKS + e("dies", N(0, "MZONE"), 0), [field(0, ELF), field(1, GEMINI)], shown=[])
case("B107 attacks a Set monster", "B107", 300, OPPONENT_ATTACKS + e("300", LP1, 7700), [(0, OX, MZONE, SET), field(1, GEMINI)], shown=S1)
case("B108 turned face-down", "B108", 150, "T.run(function() Duel.ChangePosition(T.mon(0,%d),POS_FACEDOWN_DEFENSE) end)\n" % OX + e("150", LP1, 7850), [field(0, OX)], shown=S1)

# ---------------- goat
case("B109 tokens at the start", "B109", 2, e("two tokens", N(0, "MZONE"), 2) + e("defense", "T.mon(0,73915052):IsDefensePos()", "true"), shown=[])
case("B110 token stats", "B110", 400, "T.run(function() Duel.SpecialSummon(T.token(0,73915052),0,0,0,false,false,POS_FACEUP_ATTACK) end)\n" + e("atk", atk(0, 73915052), 400) + e("def", dfn(0, 73915052), 400) + e("other", atk(0, OX), 1700), [field(0, OX)])
case("B111 token leaves", "B111", 2, SAVE + "T.run(function() Duel.SpecialSummon(T.token(0,73915052),0,0,0,false,false,POS_FACEUP_ATTACK) end)\n"
     "T.run(function() Duel.Destroy(T.mon(0,73915052),REASON_EFFECT) end)\n" + e("healed", LP0, 8160) + e("drew", DELTA, 1), shown=S1 * 1)


# ---------------- tribes
LUSTER6, STONE_OGRE, DUMMY_GOLEM = 17658803, 15023985, 13532663
DESTROY = lambda p, code: "T.run(function() Duel.Destroy(T.mon(%d,%d),REASON_EFFECT) end)\n" % (p, code)
case("B112 Level 5+ Dragon", "B112", 1200, "T.summon(%d)\n" % LUSTER6 + e("MOKEY destroyed", N(1, "MZONE"), 0), [hand(0, LUSTER6), field(0, MOKEY), field(1, MOKEY)], shown=S1)
case("B112 Level 4 Dragon", "B112", 1200, "T.summon(%d)\n" % DRAGON_CARD + e("stays", N(1, "MZONE"), 1), [hand(0, DRAGON_CARD), field(1, MOKEY)], shown=[])
case("B113 Dragon destroyed", "B113", 3, DESTROY(0, DRAGON_CARD) + e("healed", LP0, 8240) + e("found a Dragon", "T.n(0,LOCATION_HAND,%d)>=1" % DRAGON_CARD, "true"),
     [field(0, DRAGON_CARD)], decks=[[DRAGON_CARD] * 20, [MOKEY] * 20], shown=S1)
case("B113 other tribe", "B113", 300, DESTROY(0, OX) + e("nothing", LP0, 8000), [field(0, OX)], shown=[])
case("B114 two Warriors attack", "B114", 250, ATTACK_ON_MY_TURN + e("2 x 1750", LP1, 4500), [field(0, WARRIOR_CARD), field(0, WARRIOR_CARD)])
case("B114 only one", "B114", 250, ATTACK_ON_MY_TURN + e("1500", LP1, 6500), [field(0, WARRIOR_CARD)])
case("B115 Warrior dies in battle", "B115", 4, OPPONENT_ATTACKS + e("the Warrior died", "T.n(0,LOCATION_MZONE,%d)" % WARRIOR_CARD, 0) + e("searched + turn draw", "T.n(0,LOCATION_HAND,%d)" % WARRIOR_CARD, 2),
     [field(0, WARRIOR_CARD, DEFENSE), field(1, SKULL)], decks=[[WARRIOR_CARD] * 20, [MOKEY] * 20], hand=(0, 0), shown=S1)
case("B116 Spell with a Spellcaster", "B116", 5, SAVE + "T.use(%d)\n" % DIAN + e("replaced", DELTA, 0), [field(0, ELF), hand(0, DIAN)], shown=[(0, RB + 1, 0)] * 1)
case("B116 no Spellcaster", "B116", 5, SAVE + "T.use(%d)\n" % DIAN + e("spent", DELTA, -1), [field(0, OX), hand(0, DIAN)], shown=[])
case("B117 foe Spell", "B117", 250, "T.pass()\nT.use(%d)\n" % DIAN + e("1000 - 250", LP1, 8750), [field(0, ELF), hand(1, DIAN)], shown=S1)
case("B117 no Spellcaster", "B117", 250, "T.pass()\nT.use(%d)\n" % DIAN + e("1000", LP1, 9000), [field(0, OX), hand(1, DIAN)], shown=[])
case("B118 Fiend hits: foe discards", "B118", 300, ATTACK_ON_MY_TURN + e("hit", LP1, 7100) + e("discarded", N(1, "GRAVE"), 1), [field(0, FIEND_CARD)], hand=(0, 3), shown=S1)
case("B118 empty hand: burn", "B118", 300, "T.pass()\nT.pass()\nT.run(function() Duel.SendtoGrave(Duel.GetFieldGroup(1,LOCATION_HAND,0),REASON_EFFECT+REASON_DISCARD) end)\nT.battle()\n"
     + e("900 + 300", LP1, 6800), [field(0, FIEND_CARD)], shown=S1)
case("B119 Fiends in the GY", "B119", 50, e("two in the GY", atk(0, FIEND_CARD), 1000) + e("other", atk(0, OX), 1700), [field(0, FIEND_CARD), field(0, OX), grave(0, FIEND_CARD), grave(0, FIEND_CARD)])
case("B120 Machine destroyed", "B120", 1500, DESTROY(0, MACHINE_CARD) + e("MOKEY destroyed", N(1, "MZONE"), 0), [field(0, MACHINE_CARD), field(1, MOKEY)], shown=S1)
case("B120 other tribe", "B120", 1500, DESTROY(0, OX) + e("MOKEY stays", N(1, "MZONE"), 1), [field(0, OX), field(1, MOKEY)], shown=[])
case("B121 no Machine: back from the GY", "B121", 8, NEXT_TURN + e("in hand", "T.n(0,LOCATION_HAND,%d)" % MACHINE_CARD, 1), [grave(0, MACHINE_CARD)], shown=S1)
case("B121 Machine on the field", "B121", 8, NEXT_TURN + e("stays", "T.n(0,LOCATION_GRAVE,%d)" % MACHINE_CARD, 1), [grave(0, MACHINE_CARD), field(0, MACHINE_CARD)], shown=[])
case("B122 summon turn", "B122", 300, "T.summon(%d)\n" % OX + e("summoned", atk(0, OX), 2000) + NEXT_TURN + e("later", atk(0, OX), 1700), [hand(0, OX)])
case("B123 Beast destroyed", "B123", 150, DESTROY(0, OX) + e("the other grew", atk(0, OX), 1850), [field(0, OX), field(0, OX)], shown=S1)
case("B124 Zombie takes the monster", "B124", 3, ATTACK_ON_MY_TURN + "T.pass()\n" + e("two of mine", N(0, "MZONE"), 2) + e("foe empty", N(1, "MZONE"), 0),
     [field(0, ZOMBIE_CARD), field(1, MOKEY, DEFENSE)], shown=S1)
case("B125 Zombie from the GY", "B125", 300, "T.run(function() Duel.SpecialSummon(T.find(0,LOCATION_GRAVE,%d),0,0,0,false,false,POS_FACEUP_ATTACK) end)\n" % ZOMBIE_CARD + e("300", LP1, 7700),
     [grave(0, ZOMBIE_CARD)], shown=S1)
case("B126 Tide", "B126", 2200, NEXT_TURN + e("foe monster back", N(1, "MZONE"), 0), [field(0, AQUA), field(0, FISH), field(1, GEMINI)], shown=S1)
case("B126 only one", "B126", 2200, NEXT_TURN + e("stays", N(1, "MZONE"), 1), [field(0, AQUA), field(1, GEMINI)], shown=[])
case("B127 pressure", "B127", 100, e("-200", atk(1, GEMINI), 1700), [field(0, AQUA), field(0, FISH), field(1, GEMINI)])
case("B128 Insect dies: Set another", "B128", 4, OPPONENT_ATTACKS + e("dead", "T.n(0,LOCATION_MZONE,%d)" % INSECT, 1) + e("face-down", "T.mon(0,%d):IsFacedown()" % INSECT, "true"),
     [field(0, INSECT, DEFENSE), field(1, SKULL)], decks=[[INSECT] * 20, [MOKEY] * 20], shown=S1)
case("B129 weakened monsters", "B129", 150,
     "T.run(function() local tc=T.mon(1,%d) local e=Effect.CreateEffect(tc) e:SetType(EFFECT_TYPE_SINGLE) e:SetCode(EFFECT_UPDATE_ATTACK) e:SetValue(-500) tc:RegisterEffect(e) end)\n" % GEMINI
     + "T.pass()\n" + e("150", LP1, 7850), [field(1, GEMINI)], shown=S1)
case("B130 own LP gain", "B130", 150, "T.use(%d)\n" % DIAN + e("foe", LP1, 7850), [hand(0, DIAN)], shown=S1)
case("B130 foe's LP gain", "B130", 150, "T.pass()\nT.use(%d)\n" % DIAN + e("no", LP1, 9000), [hand(1, DIAN)], shown=[])
case("B131 Fairy shielded and healed", "B131", 2, DESTROY(0, MOKEY) + e("alive", N(0, "MZONE"), 1) + e("healed", LP0, 8160) + DESTROY(0, MOKEY) + e("second time", N(0, "MZONE"), 0),
     [field(0, MOKEY)])
case("B132 direct", "B132", 30, ATTACK_ON_MY_TURN + e("30% of 750", LP1, 7775), [field(0, WINGED), field(1, MOKEY, DEFENSE)])
case("B133 summon", "B133", 300, "T.summon(%d)\n" % WINGED + e("-300", atk(1, GEMINI), 1600), [hand(0, WINGED), field(1, GEMINI)], shown=S1)
case("B134 Tribute Summon Rock/Pyro", "B134", 200, "T.summon(%d)\n" % STONE_OGRE + e("trap gone", N(1, "SZONE"), 0) + e("burn", LP1, 7800),
     [hand(0, STONE_OGRE), field(0, MOKEY), (1, JAR, SZONE, SET)], shown=S1)
case("B134 other Tribute Summon", "B134", 200, TRIB + e("trap stays", N(1, "SZONE"), 1), [hand(0, SKULL), field(0, MOKEY), (1, JAR, SZONE, SET)], shown=[])
case("B135 Defense Rock is attacked", "B135", 300, OPPONENT_ATTACKS + e("survived", N(0, "MZONE"), 1) + e("burn", LP1, 7700), [field(0, ROCK, DEFENSE), field(1, SKULL)], shown=S1 * 2)
case("B135 other tribe", "B135", 300, OPPONENT_ATTACKS + e("dies", N(0, "MZONE"), 0), [field(0, ELF, DEFENSE), field(1, SKULL)], shown=[])

# ---------------- families of the packs (2026-12-22)
case("B136 destroys by battle", "B136", 200, ATTACK_ON_MY_TURN + e("grew", atk(0, OX), 1900) + NEXT_TURN + e("still", atk(0, OX), 1900), [field(0, OX), field(1, MOKEY)], shown=S1)
case("B136 the foe destroys", "B136", 200, OPPONENT_ATTACKS + e("not theirs", atk(1, GEMINI), 1900), [field(0, MOKEY), field(1, GEMINI)], shown=[])
case("B137 Set monster holds", "B137", 1000, OPPONENT_ATTACKS + e("alive", N(0, "MZONE"), 1) + e("DEF", dfn(0, OX), 2000), [(0, OX, MZONE, SET), field(1, GEMINI)], shown=S1)
case("B137 too weak", "B137", 300, OPPONENT_ATTACKS + e("dies", N(0, "MZONE"), 0), [(0, OX, MZONE, SET), field(1, GEMINI)])
case("B137 face-up", "B137", 1000, OPPONENT_ATTACKS + e("dies", N(0, "MZONE"), 0), [field(0, OX, DEFENSE), field(1, GEMINI)], shown=[])
case("B138 first Spell only", "B138", 2, "T.use(%d)\nT.use(%d)\n" % (DIAN, DIAN) + e("1000 + 160 + 1000", LP0, 10160), [hand(0, DIAN)] * 2, shown=S1)
case("B138 foe's Spell", "B138", 200, "T.pass()\nT.use(%d)\n" % DIAN + e("nothing", LP0, 8000), [hand(1, DIAN)], shown=[])
case("B139 Tribute comes back", "B139", 1, TRIB + e("in hand", "T.n(0,LOCATION_HAND,%d)" % OX, 1) + e("not in the GY", N(0, "GRAVE"), 0), [hand(0, SKULL), field(0, OX)], shown=S1)
case("B139 once a duel at 1", "B139", 1, TRIB + "T.pass()\nT.pass()\n" + TRIB + e("only the first", "T.n(0,LOCATION_GRAVE,%d)" % SKULL + "+T.n(0,LOCATION_GRAVE,%d)" % OX, 1),
     [hand(0, SKULL), hand(0, SKULL), field(0, OX)])
case("B139 no Tribute", "B139", 1, "T.summon(%d)\n" % OX + e("nothing", N(0, "GRAVE"), 0), [hand(0, OX)], shown=[])
case("B140 once a turn", "B140", 200, DESTROY(0, OX) + DESTROY(0, ELF) + e("200", LP1, 7800), [field(0, OX), field(0, ELF)], shown=S1)
case("B140 foe's monster", "B140", 200, DESTROY(1, OX) + e("nothing", LP1, 8000), [field(1, OX)], shown=[])
case("B141 spreads at the end of the turn", "B141", 10, "T.use(%d)\nT.use(%d)\n" % (OOKAZI, OOKAZI) + e("2 x 800 so far", LP1, 6400) + "T.pass()\n" + e("10% of 1600 once", LP1, 6240)
     + "T.pass()\n" + e("nothing in a turn without burn", LP1, 6240), [hand(0, OOKAZI)] * 2, shown=S1)
case("B141 not battle damage", "B141", 10, ATTACK_ON_MY_TURN + "T.pass()\n" + e("direct attack", LP1, 6300), [field(0, OX)], shown=[])
case("B141 not the foe's burn", "B141", 10, "T.pass()\nT.use(%d)\nT.pass()\n" % OOKAZI + e("800 only", LP0, 7200) + e("foe", LP1, 8000), [hand(1, OOKAZI)], shown=[])
case("B141 + B82", None, 0, "T.use(%d)\nT.pass()\n" % OOKAZI + e("1000, then 100 as the 2nd hit + 50%", LP1, 6850), [hand(0, OOKAZI)], rules0=[("B141", 10), ("B82", 25)])
case("B04 a Spell", None, 0, "T.use(%d)\n" % OOKAZI + e("half of 800", LP1, 7600), [hand(0, OOKAZI)], rules1=[("B04", 50)], shown=[(1, RB + 1, 0)])
case("B04 not a sigil", None, 0, e("all of 500", LP1, 7500), rules0=[("B15", 500)], rules1=[("B04", 50)], shown=[])

if __name__ == "__main__":
    wanted = sys.argv[1:]
    cases = [c for c in CASES if not wanted or c.name in wanted]
    sys.exit(1 if report(run_cases(cases)) else 0)
