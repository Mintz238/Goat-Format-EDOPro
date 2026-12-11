"""One duel per environment rule added after v1.6.0: does it do what its text says?

  python tools/journey_sim/tests_env.py [rule id ...]

Player 0 owns the rule and moves first.
"""
import sys

from journey_sim import Case, run_cases, report, HAND, MZONE, SZONE, GRAVE, ATTACK, DEFENSE, SET
from tests_mods import e, field, hand, grave, N, SAVE, DELTA, NEXT_TURN, ATTACK_ON_MY_TURN, OPPONENT_ATTACKS
from tests_mods import OX, ELF, SKULL, MOKEY, GEMINI, DIAN, LP0, LP1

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
for env, (code, a, d) in (("B34", DARK), ("B35", LIGHT), ("B36", FIRE), ("B37", WATER), ("B38", EARTH), ("B39", WIND)):
    other = OX if env != "B38" else FIRE[0]
    other_atk = 1700
    case(env, 200, e("atk", atk(0, code), a + 200) + e("def", dfn(0, code), d + 200) + e("other", atk(0, other), other_atk),
         [field(0, code), field(0, other)])
for env, (code, a) in (("B40", WARRIOR), ("B41", CASTER), ("B42", DRAGON), ("B43", FIEND), ("B44", MACHINE), ("B46", ZOMBIE)):
    case(env, 300, e("atk", atk(0, code), a + 300) + e("other", atk(0, OX), 1700), [field(0, code), field(0, OX)])
case("B45", 300, e("beast-warrior", atk(0, OX), 2000) + e("other", atk(0, GEMINI), 1900), [field(0, OX), field(0, GEMINI)])
case("B47", 200, "T.run(function() Duel.SpecialSummon(T.token(0,%d),0,0,0,false,false,POS_FACEUP_ATTACK) end)\n" % OX + e("healed", LP0, 8200))
case("B48", 2, SAVE + NEXT_TURN + e("two draws", DELTA, 2))

case("F05", 25, ATTACK_ON_MY_TURN + e("more", LP1, 5875), [field(0, OX)])
case("F06", 20, ATTACK_ON_MY_TURN + e("less", LP1, 6640), [field(0, OX)])
case("F07", 200, e("mine", LP0, 8200) + "T.pass()\n" + e("theirs", LP1, 8200))
case("F08", 300, e("defense", dfn(0, ELF), 1700) + e("attack position", dfn(0, OX), 1000), [field(0, ELF, DEFENSE), field(0, OX)])
case("F09", 100, e("mine", LP0, 7900) + "T.pass()\n" + e("theirs", LP1, 7900))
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

if __name__ == "__main__":
    wanted = sys.argv[1:]
    cases = [c for c in CASES if not wanted or c.name in wanted]
    sys.exit(1 if report(run_cases(cases)) else 0)
