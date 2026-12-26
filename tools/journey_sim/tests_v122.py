"""One duel or more per sigil and modifier that is new or has a new rule in v1.22 (2026-12-23): does it do what its text says?

  python tools/journey_sim/tests_v122.py [case name ...]

Player 0 owns the sigils E.. and R.. too (they do not care who the human is); the human is player 0 by default.
"""
import sys

from journey_sim import Case, run_cases, report, DECK, HAND, MZONE, SZONE, GRAVE, ATTACK, DEFENSE, SET
from tests_mods import e, field, hand, grave, deck, N, SAVE, DELTA, NEXT_TURN, ATTACK_ON_MY_TURN, OPPONENT_ATTACKS, FLIP
from tests_mods import OX, ELF, SKULL, MOKEY, GEMINI, DIAN, JAR, MAGICIAN, PENDANT, CALL, LP0, LP1, BOOK, REBORN

HINOTAMA, OOKAZI, MINE = 46130346, 19523799, 76321376
CASTER, WARRIOR, DRAGON, FIEND, MACHINE, ZOMBIE = 2468169, 1184620, 11091375, 4920010, 2311603, 32864
FIRE, WATER, WIND, LIGHT, DARK = 5388481, 2118022, 3134241, 2863439, 32864  # ATK 1700, 1500, 1500, 1100, 1200
AQUA, FISH, WINGED, ROCK, INSECT = 2118022, 13429800, 21817254, 10262698, 3134241
ROARING = 89631139  # Blue-Eyes White Dragon
RULE = 1_950_000_001
CASES = []


def atk(p, code):
    return "T.atk(%d,%d)" % (p, code)


def case(name, env, v, lua, cards=(), data=None, n=None, **kw):
    rule = [env, v] + ([data] if data is not None or n is not None else []) + ([n] if n is not None else [])
    CASES.append(Case(name, lua, cards=list(cards), rules0=[tuple(rule)] + list(kw.pop("more", [])), **kw))


def mod(name, mods, base, lua, cards=(), where=MZONE, pos=None, **kw):
    pos = pos or (ATTACK if where in (MZONE, SZONE) else SET)
    CASES.append(Case(name, lua, cards=list(cards) + [(0, "v1", where, pos)], variants=[(base, mods)], **kw))


#Growth is reported to the app as text: collected here so a case can check it.
SPY = "T.run(function() G={} local old=Debug.Message Debug.Message=function(s) if tostring(s):sub(1,12)=='JOURNEY_GROW' then G[#G+1]=s end old(s) end end)\n"


def told(text):
    return e("told the app", "G[#G]", "'JOURNEY_GROW %s'" % text)


def damage(p, v):
    return "T.run(function() Duel.Damage(%d,%d,REASON_EFFECT) end)\n" % (p, v)


def destroy(p, code):
    return "T.run(function() Duel.Destroy(T.mon(%d,%s),REASON_EFFECT) end)\n" % (p, code)


def special(p, code):
    return "T.run(function() Duel.SpecialSummon(T.token(%d,%d),0,%d,%d,false,false,POS_FACEUP_ATTACK) end)\n" % (p, code, p, p)


SETLP = "T.run(function() Duel.SetLP(%d,%d) end)\n"
PASS = "T.pass()\n"

# ---------------- attributes and tribes
case("B34 DARK absorbs", "B34", 50, ATTACK_ON_MY_TURN + e("half of 300", atk(0, DARK), 1350), [field(0, DARK), field(1, MOKEY)])
case("B34 not others", "B34", 50, ATTACK_ON_MY_TURN + e("OX stays", atk(0, OX), 1700), [field(0, OX), field(1, MOKEY)])
case("B35 LIGHT drains", "B35", 50, ATTACK_ON_MY_TURN + e("healed", LP0, 8550), [field(0, LIGHT)])
case("B36 FIRE burns", "B36", 20, ATTACK_ON_MY_TURN + e("340 + 1700", LP1, 5960), [field(0, FIRE)])
case("B37 WATER", "B37", 50, e("half of the DEF", atk(0, WATER), 1950), [field(0, WATER)])
case("B38 EARTH holds", "B38", 300, OPPONENT_ATTACKS + e("alive", N(0, "MZONE"), 1) + e("grew", atk(0, OX), 2000), [field(0, OX), field(1, GEMINI)])
case("B39 WIND blows", "B39", 300, "T.summon(%d)\n" % WIND + e("trap gone", N(1, "SZONE"), 0) + e("in hand", "T.n(1,LOCATION_HAND,%d)" % JAR, 1)
     + e("grew", atk(0, WIND), 1800), [hand(0, WIND), (1, JAR, SZONE, SET)])
case("B40 Warriors", "B40", 200, "T.summon(%d)\n" % WARRIOR + special(0, WARRIOR) + e("first: twice", "T.mon(0,%d):GetAttack()+0" % WARRIOR, 1900)
     + NEXT_TURN + e("stays", atk(0, WARRIOR), 1900), [hand(0, WARRIOR)])
case("B41 Spell comes back", "B41", 1, e("in hand", "T.n(0,LOCATION_HAND,%d)" % DIAN, 1) + NEXT_TURN + e("once", "T.n(0,LOCATION_GRAVE,%d)" % HINOTAMA + "+T.n(0,LOCATION_GRAVE,%d)" % DIAN, 1),
     [field(0, CASTER), grave(0, DIAN), grave(0, DIAN)])
case("B42 Dragons are lighter", "B42", 2, "T.summon(%d)\n" % ROARING + e("one Tribute", N(0, "GRAVE"), 1), [hand(0, ROARING), field(0, OX), field(0, OX)])
case("B43 Fiends", "B43", 600, e("grew", atk(0, FIEND), 1500) + e("price 3%", LP0, 7760), [field(0, FIEND)])
case("B44 Machines", "B44", 50, ATTACK_ON_MY_TURN + e("2 x (1600 + 800)", LP1, 3200), [field(0, MACHINE), field(0, MACHINE)])
case("B45 Beast goes on", "B45", 1, ATTACK_ON_MY_TURN + e("both gone", N(1, "MZONE"), 0), [field(0, OX), field(1, MOKEY, DEFENSE), field(1, MOKEY, DEFENSE)])
case("B46 Zombie rises", "B46", 4, destroy(0, ZOMBIE) + e("dead", N(0, "MZONE"), 0) + PASS + e("back", N(0, "MZONE"), 1), [field(0, ZOMBIE)])
case("B65 Sea weakens", "B65", 400, "T.summon(%d)\n" % AQUA + NEXT_TURN + e("weaker", atk(1, GEMINI), 1500), [hand(0, AQUA), field(1, GEMINI)])
case("B66 Swarm calls", "B66", 4, "T.summon(%d)\n" % INSECT + e("two", N(0, "MZONE"), 2), [hand(0, INSECT)], decks=[[INSECT] * 20, [MOKEY] * 20])
case("B67 Fairies", "B67", 200, "T.use(%d)\n" % DIAN + e("grew", atk(0, MOKEY), 500), [field(0, MOKEY), hand(0, DIAN)])
case("B68 Sky", "B68", 50, ATTACK_ON_MY_TURN + e("450 + 150", LP1, 7400), [field(0, WINGED), field(1, MOKEY)])
case("B69 eruption", "B69", 20, PASS + e("20% of 1700", LP1, 7660), [field(0, ROCK), field(0, FIRE)])

# ---------------- new sigils of the player
case("B142 grows", "B142", 50, SPY + e("from before", atk(0, OX), 1900) + ATTACK_ON_MY_TURN + e("more", atk(0, OX), 1950)
     + told("%d 0 -1 50 0" % RULE), [field(0, OX), field(1, MOKEY)], n=200)
case("B144 Spells burn", "B144", 40, SPY + "T.use(%d)\nT.use(%d)\n" % (DIAN, DIAN) + e("100 + 140", LP1, 7760) + told("%d 0 -1 40 0" % RULE), [hand(0, DIAN)] * 2, n=100)
case("B145 souls", "B145", 5, SPY + e("not yet", "#G", 0) + destroy(1, MOKEY) + ATTACK_ON_MY_TURN + e("20 souls: +10%", LP1, 6130) + e("told", "#G>0", "true"), [field(0, OX), field(1, MOKEY)], n=19)
case("B146 Trap at once", "B146", 1, "T.sset(%d)\n" % JAR + "T.use(%d)\n" % JAR + e("used", N(0, "SZONE"), 0), [hand(0, JAR)])
case("B147 hunger", "B147", 4, e("cost", LP0, 7680) + SAVE + NEXT_TURN + e("2 cards", DELTA, 2) + e("cost again", LP0, 7360))
case("B148 no heal", "B148", 700, e("grew", atk(0, OX), 2400) + "T.use(%d)\n" % DIAN + e("no LP", LP0, 8000), [field(0, OX), hand(0, DIAN)])
case("B149 deals more", "B149", 50, ATTACK_ON_MY_TURN + e("2550", LP1, 5450), [field(0, OX)])
case("B149 takes more", "B149", 50, OPPONENT_ATTACKS + e("150% of 1900", LP0, 5150), [field(1, GEMINI)])
case("B150 any number", "B150", 5, "T.summon(%d)\n" % OX * 3 + e("three", N(0, "MZONE"), 3) + e("2 x 5%", LP0, 7200), [hand(0, OX)] * 3)
case("B151 lighter", "B151", 2, "T.summon(%d)\n" % SKULL + e("no Tribute", N(0, "MZONE"), 1), [hand(0, SKULL)])
case("B152 every 2 acts", "B152", 2, SAVE + "T.use(%d)\nT.use(%d)\n" % (DIAN, DIAN) + e("drew 1", DELTA, -1), [hand(0, DIAN)] * 2, more=[("B18", 1)])
case("B153 heal burns", "B153", 50, "T.use(%d)\n" % DIAN + e("500", LP1, 7500), [hand(0, DIAN)])
case("B153 no loop", "B153", 50, "T.use(%d)\n" % DIAN + e("ends", LP1 + "<8000", "true"), [hand(0, DIAN)], more=[("B11", 50), ("B67", 100)])
case("B154 inheritance", "B154", 20, destroy(0, OX) + e("340 more", atk(0, ELF), 1140), [field(0, OX), field(0, ELF)])
case("B155 Spell returns", "B155", 100, "T.use(%d)\n" % DIAN + e("back", "T.n(0,LOCATION_HAND,%d)" % DIAN, 1) + "T.use(%d)\n" % DIAN + e("only the first", "T.n(0,LOCATION_GRAVE,%d)" % DIAN, 1), [hand(0, DIAN)])
case("B156 twin", "B156", 1, "T.summon(%d)\n" % OX + e("two", "T.n(0,LOCATION_MZONE,%d)" % OX, 2) + NEXT_TURN + "T.summon(%d)\n" % ELF + e("once a duel", "T.n(0,LOCATION_MZONE,%d)" % ELF, 1), [hand(0, OX), hand(0, ELF)])
case("B157 last stand", "B157", 100, e("no", atk(0, OX), 1700) + SETLP % (0, 2000) + e("doubled", atk(0, OX), 3400), [field(0, OX)])

# ---------------- enemy only (player 0 is the enemy here)
case("E01 takes the Spell", "E01", 1, PASS + "T.use(%d)\nT.use(%d)\n" % (DIAN, DIAN) + e("first", "T.n(0,LOCATION_HAND,%d)" % DIAN, 1) + e("second stays", "T.n(1,LOCATION_GRAVE,%d)" % DIAN, 1)
     + e("it still worked", LP1, 10000), [hand(1, DIAN)] * 2)
case("E01 takes the Trap", "E01", 1, PASS + "T.sset(%d)\n" % JAR + NEXT_TURN + "T.use(%d)\n" % JAR + e("taken", "T.n(0,LOCATION_HAND,%d)" % JAR, 1), [hand(1, JAR)])
case("E02 copy", "E02", 1500, PASS + "T.summon(%d)\n" % OX + e("a copy", atk(0, OX), 1700), [hand(1, OX)])
case("E02 weak one", "E02", 1800, PASS + "T.summon(%d)\n" % OX + e("none", N(0, "MZONE"), 0), [hand(1, OX)])
case("E03 leech", "E03", 50, PASS + "T.use(%d)\nT.use(%d)\n" % (DIAN, DIAN) + e("half of the first", LP0, 8500), [hand(1, DIAN)] * 2)
case("E04 locks", "E04", 3, PASS + e("cannot", "(T.find(1,LOCATION_HAND,%d):IsSummonable(true,nil) or T.find(1,LOCATION_HAND,%d):GetActivateEffect():IsActivatable(1)) and 1 or 0" % (OX, DIAN), 0)
     + NEXT_TURN + e("locks again", "T.count(1,LOCATION_HAND)>=2", "true"), [hand(1, OX), hand(1, DIAN)], decks=[[MOKEY] * 20, [MOKEY] * 20])
case("E05 rises", "E05", 1, ATTACK_ON_MY_TURN + PASS + e("on their side", "T.n(0,LOCATION_MZONE,%d)" % MOKEY, 1), [field(0, OX), field(1, MOKEY)])
case("E06 bomb", "E06", 50, PASS + PASS + e("gone", N(1, "MZONE"), 0) + e("half ATK", LP1, 7050), [field(1, GEMINI)])
case("E06 defused", "E06", 50, PASS + "T.battle()\n" + PASS + e("lives", N(1, "MZONE"), 1), [field(1, GEMINI)])
case("E07 swap", "E07", 1, e("swapped", "T.n(0,LOCATION_MZONE,%d)*10+T.n(1,LOCATION_MZONE,%d)" % (GEMINI, MOKEY), 11) + PASS + e("back", "T.n(0,LOCATION_MZONE,%d)" % MOKEY, 1), [field(0, MOKEY), field(1, GEMINI)])
case("E08 greed", "E08", 100, e("per card", atk(0, OX) + "-100*T.count(1,LOCATION_HAND)", 1700), [field(0, OX)], hand=(0, 3))
case("E09 second life", "E09", 40, damage(0, 9000) + e("alive", LP0, 3200) + damage(0, 1000) + e("no more", LP0, 2200))
case("E09 battle", "E09", 40, SETLP % (0, 500) + OPPONENT_ATTACKS + e("alive", LP0, 3200), [field(1, GEMINI)])
case("E10 copies", "E10", 1, PASS + "T.use(%d)\nT.use(%d)\n" % (DIAN, DIAN) + e("one", "T.n(0,LOCATION_HAND,%d)" % DIAN, 1) + e("both in the GY", "T.n(1,LOCATION_GRAVE,%d)" % DIAN, 2), [hand(1, DIAN)] * 2)
case("E11 wind", "E11", 1, PASS + e("strongest", "T.n(1,LOCATION_HAND,%d)" % GEMINI, 1) + e("other stays", N(1, "MZONE"), 1), [field(1, GEMINI), field(1, MOKEY)])
case("E12 choice", "E12", 10, "T.run(function() H=T.count(0,LOCATION_HAND) end)\n" + PASS + e("one of the two", "(T.lp(1)==7200) ~= (T.count(0,LOCATION_HAND)==H+1)", "true"))
case("E13 a mine is drawn", "E13", 1, "T.run(function() local m=Duel.GetFieldGroup(1,LOCATION_DECK,0):Filter(function(c) return c:GetOriginalCode()==%d end,nil):GetFirst() M=m~=nil Duel.MoveSequence(m,SEQ_DECKTOP) end)\n" % MINE
     + e("in the deck", "M", "true") + PASS + e("blew up", LP1, 7360) + e("drew again", N(1, "HAND"), 1))
case("E14 wheel", "E14", 500, NEXT_TURN * 3 + e("runs", "true", "true"), [field(0, OX), field(1, OX)])
case("E15 late", "E15", 300, NEXT_TURN * 3 + e("not yet", atk(0, OX), 1700) + NEXT_TURN + e("turn 5", atk(0, OX), 2000) + NEXT_TURN + e("turn 6", atk(0, OX), 2300), [field(0, OX)])
case("E16 judgment", "E16", 2, PASS + e("only the best", N(0, "MZONE") + "*10+" + N(1, "MZONE"), 1), [field(0, OX), field(1, GEMINI), field(1, MOKEY)])
case("E17 no haste", "E17", 1, PASS + "T.summon(%d)\nT.battle()\n" % OX + e("no attack", LP0, 8000) + NEXT_TURN + "T.battle()\n" + e("then it can", LP0, 6300), [hand(1, OX)])
case("E18 answers", "E18", 4, PASS + special(1, OX) + e("called", N(0, "MZONE"), 1) + special(1, OX) + e("once", N(0, "MZONE"), 1))
case("E19 successor", "E19", 4, OPPONENT_ATTACKS + e("next one", N(0, "MZONE"), 1) + e("defense", "Duel.GetFieldGroup(0,LOCATION_MZONE,0):GetFirst():IsDefensePos()", "true"), [field(0, OX), field(1, GEMINI)])
case("E20 frost", "E20", 1, OPPONENT_ATTACKS + e("hit", LP0, 6100) + NEXT_TURN + "T.battle()\n" + e("frozen", LP0, 6100) + NEXT_TURN + "T.battle()\n" + e("free again", LP0, 4200), [field(1, GEMINI)])
case("E21 even", "E21", 40, damage(0, 6000) + e("both", LP0 + "+0*" + LP1, 5000) + e("foe", LP1, 5000) + damage(0, 3000) + e("once", LP0, 2000))
case("E22 opens with copies", "E22", 2, e("two of theirs", "T.n(0,LOCATION_HAND,%d)" % OX, 2) + e("deck untouched", "T.count(1,LOCATION_DECK)", 20), decks=[[MOKEY] * 20, [OX] * 20])
case("E23 tax", "E23", 4, PASS + "T.run(function() H1=T.count(1,LOCATION_HAND) end)\n" + PASS + e("took one", "H1-T.count(1,LOCATION_HAND)", 1), hand=(0, 4))
case("E24 one attack", "E24", 1, OPPONENT_ATTACKS + e("one", LP0, 6100) + NEXT_TURN + "T.battle()\n" + e("again next turn", LP0, 4200), [field(1, GEMINI), field(1, GEMINI)])
case("E25 sentence", "E25", 1, PASS + e("marked", N(1, "MZONE"), 2) + NEXT_TURN + e("still", N(1, "MZONE"), 2) + NEXT_TURN + e("banished", "T.count(1,LOCATION_REMOVED)", 1)
     + e("the strongest", "T.n(1,LOCATION_REMOVED,%d)" % GEMINI, 1), [field(1, GEMINI), field(1, MOKEY)])
BEWD, BEUD = 89631139, 11901678
case("R01 rage", "R01", 500, damage(0, 4500) + e("the ace", atk(0, BEWD), 3500) + e("destroyed one", N(1, "MZONE"), 0) + damage(0, 100) + e("once", N(0, "MZONE"), 1), [field(1, GEMINI)], data=[BEWD])
case("R03 sets cards", "R03", 2, damage(0, 3900) + e("4100 LP: calm", N(0, "SZONE"), 0) + damage(0, 200) + e("set", N(0, "SZONE"), 2) + damage(0, 100) + e("once", N(0, "SZONE"), 2), [deck(0, CALL), deck(0, PENDANT)] * 4)
case("R04 heals", "R04", 3000, damage(0, 4500) + e("healed", LP0, 6500) + damage(0, 3000) + e("once", LP0, 3500))
case("R05 draws", "R05", 2, SAVE + damage(0, 4500) + e("drew 2", DELTA, 2) + damage(0, 100) + e("once", DELTA, 2))
case("R06 goats", "R06", 2, damage(0, 4500) + e("two goats", N(0, "MZONE"), 2) + e("in Defense", "T.mon(0,73915052):IsDefensePos()", "true") + damage(0, 100) + e("once", N(0, "MZONE"), 2))
case("three nets at once run once each", "R04", 3000, SAVE + damage(0, 4500) + e("healed", LP0, 6500) + e("drew 2", DELTA, 2) + e("two goats", N(0, "MZONE"), 2) + e("one set", N(0, "SZONE"), 1), [deck(0, CALL)] * 4, more=[("R03", 1), ("R05", 2), ("R06", 2)])
case("three nets at once after an attack", "R04", 3000, SETLP % (0, 4500) + SAVE + OPPONENT_ATTACKS + e("healed", LP0, 5800) + e("two goats", N(0, "MZONE"), 2) + e("one set", N(0, "SZONE"), 1),
     [deck(0, CALL)] * 4 + [field(1, OX)], more=[("R03", 1), ("R05", 2), ("R06", 2)])
case("Yugi's own sigil and R02 run once each", "S22", 2, SAVE + damage(0, 4500) + e("drew 2", DELTA, 2) + e("one ace", N(0, "MZONE"), 1) + damage(0, 2000) + e("2 more", DELTA, 4) + e("two aces", N(0, "MZONE"), 2), more=[("R02", 500, [BEWD, BEUD])])
case("E21 and R04 run once each", "E21", 50, damage(0, 6000) + e("5000 each, then healed", "math.max(" + LP0 + "," + LP1 + ")", 8000), more=[("R04", 3000)])
case("R06 goats are no Tributes", "R06", 2, damage(0, 4500) + e("held", "T.mon(0,73915052):IsReleasableByEffect() and T.mon(0,73915052):IsHasEffect(EFFECT_UNRELEASABLE_SUM)~=nil", "true"))
case("R06 full field", "R06", 3, damage(0, 4500) + e("room for one", N(0, "MZONE"), 5), [field(0, MOKEY)] * 4)
case("R02 two rages", "R02", 500, damage(0, 3000) + e("5000 LP: calm", N(0, "MZONE"), 0) + damage(0, 1500) + e("first ace", atk(0, BEWD), 3000) + SAVE + damage(0, 2000) + e("second ace", atk(0, BEUD), 3700) + e("drew 2", DELTA, 2), [field(1, GEMINI)], data=[BEWD, BEUD])
case("R02 both at once", "R02", 500, damage(0, 7000) + e("two aces", N(0, "MZONE"), 2), data=[BEWD, BEUD])

OBELISK, RA, SLIFER = 10000000, 10000010, 10000020
case("R02 Obelisk stays", "R02", 500, damage(0, 7000) + e("in", atk(0, OBELISK), 4500) + NEXT_TURN + e("still there", atk(0, OBELISK), 4500), data=[BEWD, OBELISK])
case("R02 Ra has ATK", "R02", 500, damage(0, 7000) + e("in", atk(0, RA), 4500), data=[BEWD, RA])
case("R02 Slifer counts the hand", "R02", 500, damage(0, 7000) + e("in", atk(0, SLIFER) + "-1000*T.count(0,LOCATION_HAND)", 500) + PASS + special(1, OX)
     + e("the summoned monster is struck", N(1, "MZONE"), 0), data=[BEWD, SLIFER])
case("R02 a god on a full field", "R02", 500, damage(0, 7000) + e("in", atk(0, OBELISK), 4500), [field(0, MOKEY)] * 5, data=[BEWD, OBELISK])

# ---------------- growing modifiers
V = "T.mon(0,V[1])"
AT = "T.atk(0,V[1])"
CODE = 1_900_000_001


def grown(slot, a, d=0):
    return e("told the app", "G[#G] and G[#G]:gsub('^JOURNEY_GROW %d %%d+ ','')" % CODE, "'%d %d %d'" % (slot, a, d))


mod("devour", [("devour", 100)], OX, SPY + ATTACK_ON_MY_TURN + e("grew", AT, 1800) + grown(1, 100), [field(1, MOKEY)])
mod("soul_eater", [("soul_eater", 50)], OX, SPY + ATTACK_ON_MY_TURN + e("half of 300", AT, 1850) + grown(1, 150), [field(1, MOKEY)])
mod("ascend", [("ascend", 150)], OX, SPY + "T.summon(V[1])\n" + e("grew", AT, 1850) + grown(1, 150), where=HAND)
mod("blood_memory", [("blood_memory", 200)], OX, SPY + destroy(0, "V[1]") + grown(1, 200))
mod("bloodlust", [("bloodlust", 20)], OX, SPY + ATTACK_ON_MY_TURN + e("20% of 1700", AT, 2040) + grown(1, 340))
mod("endure", [("endure", 100)], OX, SPY + PASS + e("grew", AT, 1800) + e("def", "T.def(0,V[1])", 1100) + grown(1, 100))
mod("attuned", [("attuned", 80)], OX, SPY + "T.use(%d)\n" % DIAN + e("grew", AT, 1780) + grown(1, 80), [hand(0, DIAN)])
mod("flip_growth", [("flip_growth", 300)], MAGICIAN, SPY + FLIP + grown(1, 300), where=HAND)
mod("tribute_pride", [("tribute_pride", 400)], SKULL, SPY + "T.summon(V[1])\n" + e("grew", AT, 2900) + grown(1, 400), [field(0, OX)], where=HAND)
mod("ember", [("ember", 100, 250)], DIAN, SPY + "T.use(V[1])\n" + e("100 + 250", LP1, 7650) + grown(1, 100), where=HAND)
mod("spring", [("spring", 100, 250)], DIAN, SPY + "T.use(V[1])\n" + e("1000 + 100 + 250", LP0, 9350) + grown(1, 100), where=HAND)
mod("master_smith", [("master_smith", 150)], DIAN, SPY + "T.use(V[1])\n" + e("smithed", atk(0, OX), 1850) + e("told", "#G", 1), [field(0, OX)], where=HAND)
mod("heirloom", [("heirloom", 20)], OX, SPY + destroy(0, "V[1]") + e("told", "#G", 1))
mod("quenched", [("quenched", 100, 300)], PENDANT, SPY + "T.use(V[1])\n" + e("1700 + 500 + 300", atk(0, OX), 2500) + ATTACK_ON_MY_TURN + e("100 more", atk(0, OX), 2600) + grown(1, 100), [field(0, OX), field(1, MOKEY)], where=HAND)
mod("foundation", [("foundation", 50, 100)], CALL, SPY + NEXT_TURN + e("told", "#G>0", "true") + e("grew", atk(0, OX) + ">=1850", "true"), [field(0, OX)], where=SZONE)
# ---------------- price, rules, combos
mod("blood_pact", [("blood_pact", 900)], OX, e("strong", AT, 2600) + e("4%", LP0, 7680))
mod("glass_blade", [("glass_blade", 100)], OX, ATTACK_ON_MY_TURN + e("3400", LP1, 4600) + PASS + e("broke", N(0, "MZONE"), 0))
mod("soul_price", [("soul_price", 2)], DIAN, SAVE + "T.use(V[1])\n" + e("+2 -1", DELTA, 1) + e("1000 - 10%", LP0, 8200), where=HAND)
mod("gambler", [("gambler", 100)], OX, ATTACK_ON_MY_TURN + e("one or the other", "(T.lp(1)==4600) or (T.lp(1)==7150)", "true"))
mod("double_cast", [("double_cast", 1)], DIAN, "T.use(V[1])\n" + e("twice", LP0, 10000), where=HAND)
mod("echo", [("echo", 1), ("scorch", 300)], DIAN, "T.use(V[1])\n" + e("300 x 2", LP1, 7400), where=HAND)
mod("overload", [("overload", 200), ("scorch", 100)], DIAN, "T.use(V[1])\n" + e("100 + 2 x 200", LP1, 7500), where=HAND)
mod("soul_link", [("soul_link", 150), ("pierce", 1)], OX, e("2 modifiers", AT, 2000))
mod("snatch", [("snatch", 1)], DIAN, "T.use(V[1])\n" + e("one less", N(1, "HAND"), 2), where=HAND, hand=(0, 3))
mod("time_skip", [("time_skip", 1)], DIAN, "T.use(V[1])\n" + PASS + e("no draw", N(1, "HAND"), 0), where=HAND)
mod("twin_call", [("twin_call", 60)], OX, "T.summon(V[1])\n" + e("two", N(0, "MZONE"), 2) + e("60%", "Duel.GetFieldGroup(0,LOCATION_MZONE,0):GetMinGroup(Card.GetAttack):GetFirst():GetAttack()", 1020), where=HAND)
mod("effortless", [("effortless", 70)], SKULL, "T.summon(V[1])\n" + e("70%", AT, 1750), where=HAND)
mod("phoenix", [("phoenix", 500)], OX, destroy(0, "V[1]") + NEXT_TURN + e("back stronger", AT, 2200) + destroy(0, "V[1]") + NEXT_TURN + e("once", N(0, "MZONE"), 0))
mod("chain_lightning", [("chain_lightning", 50)], OX, ATTACK_ON_MY_TURN + e("the other lost 850", "Duel.GetFieldGroup(1,LOCATION_MZONE,0):GetFirst():GetAttack()", 1050), [field(1, MOKEY), field(1, GEMINI)])
# two of the same are two
mod("two of the same", [("scorch", 100), ("scorch", 200)], DIAN, "T.use(V[1])\n" + e("both", LP1, 7700), where=HAND)

if __name__ == "__main__":
    wanted = sys.argv[1:]
    cases = [c for c in CASES if not wanted or c.name in wanted or c.name.split()[0] in wanted]
    sys.exit(1 if report(run_cases(cases)) else 0)
