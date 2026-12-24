"""One duel or more per law (L..), boss power (X..), soul (P..) and signature (S25..) of journey_realm.lua.

  GOAT_SIM_LOCAL=1 python tools/journey_sim/tests_realm.py [case name ...]

Player 0 owns the rule unless `own=1`. Turn 1 is player 0's; its Standby Phase is over when the steps start.
"""
import sys

from journey_sim import Case, run_cases, report, HAND, MZONE, SZONE, GRAVE, ATTACK, DEFENSE, SET
from tests_mods import e, field, hand, grave, N, NEXT_TURN, ATTACK_ON_MY_TURN, OPPONENT_ATTACKS
from tests_mods import OX, ELF, SKULL, MOKEY, GEMINI, DIAN, JAR, CALL, LP0, LP1

HINOTAMA, OOKAZI = 46130346, 19523799
MACHINE, WARRIOR, CASTER = 2311603, 1184620, 2468169
BLUE_EYES, POLY, WINGMAN = 89631139, 24094653, 35809262
EGG, COCOON, MOTH, PERFECT = 91512836, 40240595, 14141448, 48579379
PASS = "T.pass()\n"
CASES = []


def atk(p, code):
    return "T.atk(%d,%d)" % (p, code)


def case(name, env, v, lua, cards=(), own=0, **kw):
    CASES.append(Case(name, lua, cards=list(cards), **{"rules%d" % own: [(env, v)]}, **kw))


def special(p, code):
    return "T.run(function() Duel.SpecialSummon(T.token(%d,%d),0,%d,%d,true,true,POS_FACEUP_ATTACK) end)\n" % (p, code, p, p)


def inhand(p, code):
    return "T.n(%d,LOCATION_HAND,%d)" % (p, code)


def lp(p, v):
    return "T.run(function() Duel.SetLP(%d,%d) end)\n" % (p, v)


def hurt(p, v):
    return "T.run(function() Duel.Damage(%d,%d,REASON_EFFECT) end)\n" % (p, v)


# ---------------- laws
case("L01 egg", "L01", 300, ATTACK_ON_MY_TURN + e("an egg", "T.n(1,LOCATION_MZONE,%d)" % EGG, 1) + PASS + e("grew", atk(1, EGG), 400)
     + e("mine: none", N(0, "MZONE"), 1), [field(0, OX), field(1, MOKEY)])
case("L01 no egg of an egg", "L01", 300, ATTACK_ON_MY_TURN + PASS + PASS + "T.battle()\n" + e("gone", N(1, "MZONE"), 0), [field(0, OX), field(1, MOKEY)])
case("L02 tide", "L02", 4, PASS + PASS + PASS + e("weakest in hand", inhand(0, CASTER) + "+" + inhand(1, CASTER), 2) + e("strong stay", N(0, "MZONE") + "+" + N(1, "MZONE"), 2),
     [field(0, OX), field(0, CASTER), field(1, GEMINI), field(1, CASTER)])
case("L03 canyon", "L03", 200, e("Lv 6 is 5 in hand", "T.find(0,LOCATION_HAND,%d):GetLevel()" % SKULL, 5) + "T.summon(%d)\n" % SKULL
     + e("+200", atk(0, SKULL), 2700) + e("Lv 4 as before", atk(1, OX), 1700), [hand(0, SKULL), field(0, MOKEY), field(1, OX)])
case("L04 sky", "L04", 300, "T.summon(%d)\nT.summon(%d)\n" % (OX, ELF) + e("two", N(0, "MZONE"), 2) + e("first", atk(0, OX), 1700) + e("second", atk(0, ELF), 1100),
     [hand(0, OX), hand(0, ELF)])
case("L05 graveyard", "L05", 4, PASS + e("foe back", "T.n(1,LOCATION_MZONE,%d)" % OX, 1) + PASS + e("mine back", "T.n(0,LOCATION_MZONE,%d)" % ELF, 1),
     [grave(0, ELF), grave(0, SKULL), grave(1, OX)])
case("L06 factory", "L06", 100, PASS + e("attack", atk(0, OX), 1800) + e("defense", atk(0, MOKEY), 300) + PASS + e("foe too", atk(1, GEMINI), 2000),
     [field(0, OX), field(0, MOKEY, DEFENSE), field(1, GEMINI)])
for seed in range(1, 9):
    case("L07 toon %d" % seed, "L07", 5, PASS + PASS + PASS + e("still going", "1", 1), [field(0, OX), field(1, GEMINI)], seed=seed)
case("L08 tomb", "L08", 2, lp(0, 7000) + "T.sset(%d)\nT.use(%d)\n" % (JAR, JAR) + e("healed", LP0, 7160), [hand(0, JAR), field(0, MOKEY), field(1, MOKEY)])
case("L09 maze", "L09", 2, ATTACK_ON_MY_TURN + e("wall 1", LP1, 8000) + ATTACK_ON_MY_TURN + e("wall 2", LP1, 8000) + ATTACK_ON_MY_TURN + e("through", LP1, 6300), [field(0, OX)])
for seed in range(1, 5):
    case("L10 casino %d" % seed, "L10", 5, "T.run(function() H=T.count(1,LOCATION_HAND) end)\n" + PASS
         + e("card or LP", "((T.count(1,LOCATION_HAND)-H==2 and T.lp(1)==8000) or (T.count(1,LOCATION_HAND)-H==1 and T.lp(1)==7600)) and 1 or 0", 1), seed=seed)
case("L11 shadow", "L11", 50, ATTACK_ON_MY_TURN + e("1400 + 150", LP1, 6450), [field(0, OX), field(1, MOKEY)])
case("L12 tower", "L12", 300, "T.run(function() Duel.Destroy(Duel.GetFieldGroup(0,LOCATION_MZONE,LOCATION_MZONE),REASON_EFFECT) end)\n"
     + e("only big stays", N(0, "MZONE") + "+" + N(1, "MZONE"), 1) + ATTACK_ON_MY_TURN + e("3300", LP1, 4700), [field(0, BLUE_EYES), field(0, OX), field(1, GEMINI)])
case("L13 academy", "L13", 500, e("both", inhand(0, POLY) + "+" + inhand(1, POLY), 2) + special(0, WINGMAN) + e("+500", atk(0, WINGMAN), 2600))
case("L14 stage", "L14", 1, "T.run(function() H=T.count(0,LOCATION_HAND) end)\nT.use(%d)\n" % HINOTAMA + e("drew", "T.count(0,LOCATION_HAND)-H", 0)
     + "T.use(%d)\n" % OOKAZI + e("once", "T.count(0,LOCATION_HAND)-H", -1), [hand(0, HINOTAMA), hand(0, OOKAZI)])
case("L15 pharaoh", "L15", 300, e("even", atk(0, OX), 1700) + lp(0, 5000) + e("behind", atk(0, OX), 2000) + e("ahead", atk(1, GEMINI), 1900), [field(0, OX), field(1, GEMINI)])
case("L16 blank page", "L16", 4, PASS + PASS + "T.run(function() H=T.count(0,LOCATION_HAND) end)\n" + PASS + e("as many", "T.count(0,LOCATION_HAND)-H", 0)
     + e("other cards", inhand(0, OX), 0), [hand(0, OX), hand(0, OX)])

# ---------------- powers
case("X01 cocoon", "X01", 2, e("laid", "T.n(0,LOCATION_MZONE,%d)" % COCOON, 1) + NEXT_TURN + e("waits", "T.n(0,LOCATION_MZONE,%d)" % COCOON, 1) + NEXT_TURN + e("Great Moth", "T.n(0,LOCATION_MZONE,%d)" % MOTH, 1) + NEXT_TURN * 5 + e("Perfect", "T.n(0,LOCATION_MZONE,%d)" % PERFECT, 1), deck=40)
case("X01 broken", "X01", 2, "T.run(function() Duel.Destroy(T.mon(0,%d),REASON_EFFECT) end)\n" % COCOON + NEXT_TURN + e("rests", N(0, "MZONE"), 0)
     + NEXT_TURN + e("again", "T.n(0,LOCATION_MZONE,%d)" % COCOON, 1), deck=40)
case("X02 tsunami", "X02", 1500, NEXT_TURN + NEXT_TURN + e("small ones", inhand(1, CASTER), 2) + e("big stays", N(1, "MZONE"), 1), [field(1, CASTER), field(1, CASTER), field(1, GEMINI)])
case("X03 meteor", "X03", 5, NEXT_TURN + NEXT_TURN + e("strongest", "T.n(1,LOCATION_GRAVE,%d)" % GEMINI, 1) + e("5%", LP1, 7600), [field(1, MOKEY), field(1, GEMINI)])
case("X03 meteor, empty field", "X03", 5, NEXT_TURN + NEXT_TURN + e("10%", LP1, 7200))
case("X04 mirage", "X04", 1, ATTACK_ON_MY_TURN + e("only air", N(1, "MZONE"), 1) + ATTACK_ON_MY_TURN + e("used up", N(1, "MZONE"), 0), [field(0, OX), field(1, MOKEY)], own=1)
case("X05 board", "X05", 40, NEXT_TURN * 4 + e("four letters", LP1, 8000) + PASS + e("FINAL", LP1, 4800), deck=40)
case("X05 a letter lost", "X05", 40, PASS + "T.battle()\n" + PASS + NEXT_TURN * 4 + e("not yet", LP1, 8000) + PASS + e("now", LP1, 4800), [field(0, MOKEY), field(1, OX), field(0, 40240595, DEFENSE)], deck=40)
case("X06 cannon", "X06", 15, NEXT_TURN + e("charging", LP1, 8000) + NEXT_TURN + e("fires", LP1, 6800), [field(0, MACHINE)])
case("X06 slowed", "X06", 15, NEXT_TURN + "T.run(function() Duel.Destroy(T.mon(0,%d),REASON_EFFECT) end)\n" % MACHINE + NEXT_TURN + e("not yet", LP1, 8000) + NEXT_TURN + e("fires", LP1, 6800),
     [field(0, MACHINE), field(0, MACHINE)])
case("X07 soul card", "X07", 1, NEXT_TURN * 2 + e("sealed", "T.n(1,LOCATION_REMOVED,%d)" % GEMINI, 1) + PASS + e("back", "T.n(1,LOCATION_MZONE,%d)" % GEMINI, 1), [field(1, GEMINI), field(1, MOKEY)])
case("X07 two turns", "X07", 2, NEXT_TURN * 2 + PASS + e("still a card", "T.n(1,LOCATION_REMOVED,%d)" % GEMINI, 1) + NEXT_TURN + e("back", "T.n(1,LOCATION_MZONE,%d)" % GEMINI, 1), [field(1, GEMINI)])
case("X08 tablet", "X08", 5, NEXT_TURN + "T.use(%d)\n" % DIAN + e("turn 2: Traps, so a Spell is free", LP0, 9000) + NEXT_TURN * 2 + "T.use(%d)\n" % DIAN + e("turn 4: Spells", LP0, 9600),
     [hand(0, DIAN), hand(0, DIAN)], own=1)
for seed in range(1, 5):
    case("X09 doors %d" % seed, "X09", 5, PASS + PASS + PASS + e("one or the other", "((T.lp(1)==8000 and T.count(1,LOCATION_HAND)==3) or (T.lp(1)==7600 and T.count(1,LOCATION_HAND)==2)) and 1 or 0", 1), seed=seed)
for seed in range(1, 9):
    case("X10 dice %d" % seed, "X10", 300, NEXT_TURN * 3 + e("fine", "1", 1), [field(0, OX)], seed=seed)
case("X11 phoenix", "X11", 1, OPPONENT_ATTACKS + e("dead", N(0, "MZONE"), 0) + PASS + e("risen", atk(0, OX), 2200), [field(0, OX), field(1, GEMINI)])
case("X12 dragon", "X12", 1, NEXT_TURN * 2 + e("one", "T.n(0,LOCATION_MZONE,%d)" % BLUE_EYES, 1) + NEXT_TURN * 3 + e("only one", "T.n(0,LOCATION_MZONE,%d)" % BLUE_EYES, 1))
case("X13 Kuriboh", "X13", 1, OPPONENT_ATTACKS + e("no damage", LP0, 8000) + NEXT_TURN + "T.battle()\n" + e("used up", LP0, 6100), [field(1, GEMINI)])
case("X13 small hits pass", "X13", 1, OPPONENT_ATTACKS + e("300", LP0, 7700), [field(1, MOKEY)])
case("X14 gears", "X14", 100, ATTACK_ON_MY_TURN + e("1800", LP1, 6200), [field(0, OX)])
case("X15 saws", "X15", 5, PASS + e("even", LP0, 8000) + lp(0, 7000) + PASS + e("behind", LP0, 6600) + e("ahead", LP1, 8000))
case("X16 hero", "X16", 200, NEXT_TURN * 2 + e("Wingman", atk(0, WINGMAN), 2300))
case("X17 Ojama", "X17", 1, NEXT_TURN + e("sits there", N(1, "MZONE"), 1) + NEXT_TURN * 2 + e("one at a time", N(1, "MZONE"), 1)
     + "T.run(function() Duel.Destroy(Duel.GetFieldGroup(1,LOCATION_MZONE,0),REASON_EFFECT) end)\n" + e("300", LP1, 7700))
case("X18 formula", "X18", 400, ATTACK_ON_MY_TURN + e("solved", atk(0, OX), 1300) + e("another", atk(0, CASTER), 1100), [field(0, OX), field(0, CASTER), field(1, MOKEY)], own=1)
case("X19 mask", "X19", 400, NEXT_TURN + e("weaker", atk(1, GEMINI), 1500) + PASS + "T.battle()\n" + e("cannot attack", LP0, 8000) + NEXT_TURN * 0, [field(1, GEMINI)])
case("X20 scales", "X20", 1, PASS + PASS + e("2 more", LP1, 7840), [field(1, GEMINI), field(1, MOKEY)])
case("X21 copy", "X21", 50, special(0, SKULL) + e("a twin", atk(1, SKULL), 1250) + special(0, OX) + e("once a turn", N(1, "MZONE"), 1), own=1)
case("X22 shadow", "X22", 50, "T.run(function() H=T.count(1,LOCATION_HAND) end)\nT.use(%d)\n" % DIAN + e("half", LP1, 8500) + "T.run(function() Duel.Draw(0,2,REASON_EFFECT) end)\n" + e("a card", "T.count(1,LOCATION_HAND)-H", 1),
     [hand(0, DIAN)], own=1)
case("X23 seal", "X23", 30, NEXT_TURN * 5 + e("sealed", N(1, "MZONE"), 0) + e("30%", LP1, 5600), [field(1, MOKEY)], deck=40)

CASES.append(Case("X24 pressure", e("ATK", atk(1, OX), 1700 + 640) + e("DEF", "T.find(1,LOCATION_MZONE,%d):GetDefense()" % OX, 1000 + 640) + e("not mine", atk(0, OX), 1700),
                  cards=[field(0, OX), field(1, OX)], rules1=[("X24", 1, None, 640)]))

# endless chapters (MAXLP with data {1}): damage in % counts from the LP left, coming back to life still from the starting LP
LEFT = ("MAXLP", 8000, [1])
CASES.append(Case("% of the LP left", lp(1, 4000) + "T.use(%d)\n" % DIAN + PASS + e("10%% of what was left", LP1, 4000 - 400), cards=[hand(0, DIAN)], rules0=[("B02", 10), LEFT]))
CASES.append(Case("two of them never kill", lp(1, 1000) + PASS + e("half, then half", LP1, 250), rules0=[("B02", 50), ("B02", 50), LEFT]))
CASES.append(Case("% of the start without it", lp(1, 4000) + PASS + e("10%% of 8000", LP1, 3200), rules0=[("B02", 10), ("MAXLP", 8000)]))
CASES.append(Case("a modifier follows", lp(1, 4000) + PASS + e("10%% of what was left", LP1, 3600), cards=[(0, "v1", MZONE, ATTACK)], variants=[(OX, [("dusk", 10)])], rules0=[LEFT]))

# ---------------- souls
case("P01 heart", "P01", 2, "T.run(function() H=T.count(0,LOCATION_HAND) end)\n" + lp(0, 3000) + e("two", "T.count(0,LOCATION_HAND)-H", 2) + lp(0, 2000) + e("once", "T.count(0,LOCATION_HAND)-H", 2))
for seed in range(1, 5):
    case("P02 luck %d" % seed, "P02", 600, NEXT_TURN + e("600 or 200", "(%s==2300 or %s==1900) and 1 or 0" % (atk(0, OX), atk(0, OX)), 1), [field(0, OX)], seed=seed)
case("P03 pride", "P03", 400, "T.summon(%d)\n" % SKULL + e("+400", atk(0, SKULL), 2900), [hand(0, SKULL), field(0, MOKEY)])
case("P04 dust", "P04", 1, "T.run(function() H=T.count(0,LOCATION_HAND) Duel.Destroy(Duel.GetFieldGroup(1,LOCATION_SZONE,0),REASON_EFFECT) end)\n" + e("one", "T.count(0,LOCATION_HAND)-H", 1),
     [(1, JAR, SZONE, SET), (1, CALL, SZONE, SET)])
case("P05 eye", "P05", 1, PASS + e("open", "T.find(1,LOCATION_HAND,%d):IsPublic() and 1 or 0" % OX, 1), [hand(1, OX)])
case("P06 thief", "P06", 1, ATTACK_ON_MY_TURN + e("joined", "T.n(0,LOCATION_MZONE,%d)" % MOKEY, 1), [field(0, OX), field(1, MOKEY)])
case("P07 sight", "P07", 3, NEXT_TURN * 2 + e("fine", "1", 1))
case("P08 pain", "P08", 50, OPPONENT_ATTACKS + e("950", LP1, 7050), [field(1, GEMINI)])
case("P09 friends", "P09", 5, lp(0, 5000) + NEXT_TURN + e("5%", LP0, 5400), [field(0, OX), field(0, ELF)])
case("P10 fusion", "P10", 500, e("in hand", inhand(0, POLY), 1) + e("not theirs", inhand(1, POLY), 0) + special(0, WINGMAN) + e("+500", atk(0, WINGMAN), 2600))
case("P11 bookmark", "P11", 1, lp(0, 1000) + "T.run(function() H=T.count(0,LOCATION_HAND) end)\n" + hurt(0, 1500) + e("1 LP", LP0, 1) + e("a card", "T.count(0,LOCATION_HAND)-H", 1))
case("P11 in battle", "P11", 1, lp(0, 1000) + OPPONENT_ATTACKS + e("1 LP", LP0, 1), [field(1, GEMINI)])
case("P12 parasite", "P12", 300, PASS + "T.summon(%d)\n" % OX + e("-300", atk(1, OX), 1400), [hand(1, OX)])
case("P13 wave", "P13", 2, NEXT_TURN + e("weakest", inhand(1, CASTER), 1), [field(1, CASTER), field(1, GEMINI)])
case("P14 code", "P14", 50, hurt(1, 1000) + e("1500", LP1, 6500))
case("P15 balance", "P15", 1, "T.run(function() H=T.count(0,LOCATION_HAND) end)\n" + NEXT_TURN + e("two", "T.count(0,LOCATION_HAND)-H", 2), [field(1, OX)])
case("P16 old hand", "P16", 1, e("one more than the draw", N(0, "HAND"), 2))

# ---------------- signatures
case("S25 Chronos", "S25", 300, "T.summon(%d)\n" % SKULL + e("300", LP1, 7700), [hand(0, SKULL), field(0, MOKEY)])
case("S26 Judai", "S26", 200, e("Warrior", atk(0, WARRIOR), 1500 + 200), [field(0, WARRIOR)])
case("S27 Manjoume", "S27", 200, special(0, OX) + e("weaker", atk(1, GEMINI), 1700), [field(1, GEMINI)])
case("S28 Misawa", "S28", 100, e("two Attributes", atk(0, OX), 1900), [field(0, OX), field(1, MOKEY)])
case("S29 Shadi", "S29", 200, e("more", atk(1, GEMINI), 1700), [field(1, GEMINI)])
case("S30 Solomon", "S30", 300, NEXT_TURN + e("300 twice", LP0, 8600))
case("S31 mask", "S31", 300, special(1, GEMINI) + e("weaker", atk(1, GEMINI), 1600))
case("S32 Keeper", "S32", 400, "T.use(%d)\n" % DIAN + e("written down", LP1, 8400), [hand(0, DIAN)], own=1)
case("S33 Shadow", "S33", 200, e("two", atk(0, OX), 2100), [field(0, OX), field(1, MOKEY), field(1, GEMINI)])
case("S34 Kaiba", "S34", 300, ATTACK_ON_MY_TURN + e("3300", LP1, 4700), [field(0, BLUE_EYES)])
case("S35 Yugi", "S35", 200, e("Spellcaster", atk(0, CASTER), 1100 + 200), [field(0, CASTER)])

if __name__ == "__main__":
    want = sys.argv[1:]
    cases = [c for c in CASES if not want or any(c.name.startswith(w) for w in want)]
    sys.exit(1 if report(run_cases(cases)) else 0)
