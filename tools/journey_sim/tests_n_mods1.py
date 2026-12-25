"""Modifiers 0-70 of modifiers.json (Might ... Plunder): the text of every one, at its lowest and highest level, and the odd cases.

  python tools/journey_sim/tests_n_mods1.py [part of a name ...]

The values come from modifiers.json, so a new balance does not break the tests.
"""
import json
import os
import sys

from journey_sim import Case, run_cases, report, ROOT, DECK, HAND, MZONE, SZONE, GRAVE, EXTRA, ATTACK, DEFENSE, SET
from tests_mods import (OX, ELF, SKULL, MOKEY, GEMINI, DIAN, JAR, CALL, MOUNTAIN, PENDANT, HANE, POLY, SWORDSMAN, MANIPULATOR, MASAKI,
                        RELINQUISHED, ILLUSION, MAGICIAN, ASURA, field, hand, grave, e, MY, ATK, LP0, LP1, N, SAVE, DELTA, DESTROY_MINE,
                        ATTACK_ON_MY_TURN, OPPONENT_ATTACKS, NEXT_TURN, FLIP, FUSION, RITUAL, USE)

MODS = {m["id"]: m for m in json.load(open(os.path.join(ROOT, "data", "journey", "modifiers.json"), encoding="utf-8"))["modifiers"]}
CASES = []


def levels(mod):
    vs = [lv["v"] for lv in MODS[mod]["levels"]]
    return sorted({vs[0], vs[-1]})


def each(mod, base, lua, cards=(), where=None, owner=0, note="", more=(), **kw):
    """One duel per level (lowest and highest): `lua` is a function of the value."""
    for v in levels(mod):
        cs = [c(v) if callable(c) else c for c in cards]
        if where is not None:
            cs.append((owner, "v1", where, ATTACK if where in (MZONE, SZONE) else SET))
        CASES.append(Case(f"{mod} {v} {note}".strip(), lua(v), cards=cs, variants=[(base, [(mod, v), *more])], **kw))


def one(name, lua, cards, variants, **kw):
    CASES.append(Case(name, lua, cards=cards, variants=variants, **kw))


def heal(pct, lp=8000):
    return lp * pct // 100


DECKS = "T.run(function() H=T.count(0,LOCATION_HAND) end)\n"
# ---------------------------------------------------------------- 0-2 numbers
each("power", OX, lambda v: e("atk", ATK, 1700 + v) + e("base", MY + ":GetBaseAttack()", 1700 + v), where=MZONE)
each("armor", OX, lambda v: e("def", "T.def(0,V[1])", 1000 + v), where=MZONE)
each("lighten", SKULL, lambda v: e("level", MY + ":GetLevel()", 6 - v), where=MZONE)
# ---------------------------------------------------------------- 3 heal_on_summon
each("heal_on_summon", OX, lambda v: "T.summon(V[1])\n" + e("normal", LP0, 8000 + heal(v)), where=HAND)
each("heal_on_summon", MAGICIAN, lambda v: "T.mset(V[1])\n" + e("not when Set", LP0, 8000) + "T.pass()\nT.pass()\nT.flip(V[1])\n" + e("flip", LP0, 8000 + heal(v)), where=HAND, note="flip")
each("heal_on_summon", OX, lambda v: "T.run(function() Duel.SpecialSummon(T.find(0,LOCATION_HAND,V[1]),0,0,0,false,false,POS_FACEUP_ATTACK) end)\n" + e("special", LP0, 8000 + heal(v)), where=HAND, note="special")
# ---------------------------------------------------------------- 4 slayer
each("slayer", OX, lambda v: NEXT_TURN + SAVE + "T.battle()\n" + e("drew", DELTA, v), [field(1, MOKEY)], where=MZONE)
each("slayer", OX, lambda v: "T.pass()\n" + SAVE + "T.battle()\n" + e("as defender", DELTA, v), [field(1, MOKEY)], where=MZONE, note="attacked")
each("slayer", OX, lambda v: NEXT_TURN + SAVE + "T.battle()\n" + e("no kill, no card", DELTA, 0), [field(1, ELF, DEFENSE)], where=MZONE, note="nothing destroyed")
# ---------------------------------------------------------------- 5 pierce
each("pierce", OX, lambda v: ATTACK_ON_MY_TURN + e("1700 - 200... in defense", LP1, 8000 - (1700 - 100)), [field(1, MOKEY, DEFENSE)], where=MZONE)
# ---------------------------------------------------------------- 6 unyielding
each("unyielding", MOKEY, lambda v: "T.pass()\nT.battle()\n" + e("alive", N(0, "MZONE"), 1 if v >= 2 else 0) + e("damage", LP0, 8000 - 2 * 1600 if v >= 2 else 8000 - 1600 - 1600),
     [field(1, GEMINI), field(1, GEMINI)], where=MZONE)
# ---------------------------------------------------------------- 7 legacy
each("legacy", OX, lambda v: SAVE + DESTROY_MINE + e("drew", DELTA, v), where=MZONE)
each("legacy", OX, lambda v: SAVE + "T.run(function() Duel.SendtoGrave(T.find(0,LOCATION_HAND,V[1]),REASON_EFFECT+REASON_DISCARD) end)\n" + e("discarded", DELTA, v - 1), where=HAND, note="from the hand")
each("legacy", OX, lambda v: "T.run(function() T.deck(0,V[1]) end)\n" + SAVE + "T.run(function() Duel.DiscardDeck(0,1,REASON_EFFECT) end)\n" + e("milled", DELTA, v), note="from the deck")
# ---------------------------------------------------------------- 8 impact
each("impact", OX, lambda v: "T.summon(V[1])\n" + e("normal", LP1, 8000 - v), where=HAND)
each("impact", MAGICIAN, lambda v: FLIP + e("flip", LP1, 8000 - v), where=HAND, note="flip")
each("impact", ELF, lambda v: "T.mset(V[1])\nT.pass()\nT.battle()\n" + e("flipped by an attack", LP1, 8000 - v - 100), [field(1, GEMINI)], where=HAND, note="attacked")
each("impact", OX, lambda v: "T.run(function() Duel.SpecialSummon(T.find(0,LOCATION_HAND,V[1]),0,0,0,false,false,POS_FACEUP_ATTACK) end)\n" + e("not special", LP1, 8000), where=HAND, note="special")
# ---------------------------------------------------------------- 9 ambush
each("ambush", MOKEY, lambda v: ATTACK_ON_MY_TURN + e("share", LP1, 8000 - 300 * v // 100), [field(1, GEMINI)], where=MZONE)
each("ambush", MOKEY, lambda v: ATTACK_ON_MY_TURN + e("empty field: all of it", LP1, 7700), where=MZONE, note="empty field")
# ---------------------------------------------------------------- 10-13 after it resolves


def spell(mod, check, cards=(), lua=USE, note="", **kw):
    each(mod, DIAN, lambda v: lua + check(v), cards, where=HAND, note=note, **kw)


spell("insight", lambda v: e("drew", DELTA, v - 1), lua=SAVE + USE)
spell("blessing", lambda v: e("healed", LP0, 9000 + heal(v)))
spell("scorch", lambda v: e("burn", LP1, 8000 - v))
spell("harass", lambda v: e("discarded", N(1, "HAND"), 4 - v) + e("in the GY", N(1, "GRAVE"), v), [hand(1, MOKEY)] * 4)
spell("harass", lambda v: e("empty hand", N(1, "GRAVE"), 0), note="empty hand")
# ---------------------------------------------------------------- 14 ambush_trap
each("ambush_trap", JAR, lambda v: SAVE + "T.sset(V[1])\nT.use(V[1])\n" + e("used at once", DELTA, 0), where=HAND)
# ---------------------------------------------------------------- 15 retaliate
KILL_ST = "T.run(function() local e=Effect.CreateEffect(T.token(%d,%d)) local c=T.find(0,LOCATION_SZONE,V[1]) Duel.Destroy(c,REASON_EFFECT) end)\n"
MST = 5318639
each("retaliate", JAR, lambda v: SAVE + "T.pass()\nT.run(function() H=T.count(0,LOCATION_HAND) end)\nT.use(%d)\n" % MST + e("gone", N(0, "SZONE"), 0) + e("drew", DELTA, v),
     [(0, "v1", SZONE, SET), hand(1, MST)])
each("retaliate", CALL, lambda v: SAVE + "T.use(%d)\n" % MST + e("gone by my own card", N(0, "SZONE"), 0) + e("no draw", DELTA, -1),
     [(0, "v1", SZONE, SET), hand(0, MST)], note="own card")
# ---------------------------------------------------------------- 16 steadfast
JAMMER = 77414722
each("steadfast", DIAN, lambda v: "T.pass()\nT.pass()\nT.use(V[1],%d)\n" % JAMMER + e("still healed", LP0, 9000) + e("Jammer was used", "T.n(1,LOCATION_GRAVE,%d)" % JAMMER, 1),
     [(1, JAMMER, SZONE, SET), hand(1, MOKEY)], where=HAND)
# ---------------------------------------------------------------- 17 sturdy, 18 upkeep
HIT_ST = "T.run(function() local c=T.find(0,LOCATION_SZONE,V[1]) Duel.Destroy(c,REASON_EFFECT) end)\n"
each("sturdy", CALL, lambda v: HIT_ST + e("held", N(0, "SZONE"), 1) + HIT_ST + e("second time", N(0, "SZONE"), 0), where=SZONE)
each("sturdy", CALL, lambda v: HIT_ST + "T.pass()\n" + HIT_ST + e("each turn", N(0, "SZONE"), 1), where=SZONE, note="each turn")
each("upkeep", CALL, lambda v: e("first standby", LP0, 8000 + heal(v)) + "T.pass()\n" + e("not theirs", LP0, 8000 + heal(v)) + "T.pass()\n" + e("mine", LP0, 8000 + 2 * heal(v)), where=SZONE)
# ---------------------------------------------------------------- 19 forge
each("forge", PENDANT, lambda v: USE + e("equipped", "T.atk(0,%d)" % OX, 1700 + 500 + v), [field(0, OX)], where=HAND)
# ---------------------------------------------------------------- 20 double_attack
each("double_attack", OX, lambda v: ATTACK_ON_MY_TURN + e("twice", LP1, 8000 - 3400), where=MZONE)
# ---------------------------------------------------------------- 21 intimidate
each("intimidate", OX, lambda v: "T.summon(V[1])\n" + e("weaker", "T.atk(1,%d)" % GEMINI, max(0, 1900 - v)) + "T.pass()\n" + e("over", "T.atk(1,%d)" % GEMINI, 1900), [field(1, GEMINI)], where=HAND)
# ---------------------------------------------------------------- 22 shatter
each("shatter", OX, lambda v: "T.summon(V[1])\n" + e("gone", N(1, "SZONE"), 0), [(1, DIAN, SZONE, SET)], where=HAND)
each("shatter", SKULL, lambda v: "T.summon(V[1])\n" + e("Tribute Summon too", N(1, "SZONE"), 0), [(1, DIAN, SZONE, SET), field(0, MOKEY)], where=HAND, note="tribute")
# ---------------------------------------------------------------- 23 scavenger
each("scavenger", OX, lambda v: "T.summon(V[1])\n" + e("spell back", "T.n(0,LOCATION_HAND,%d)" % DIAN, 1) + e("not the trap", "T.n(0,LOCATION_GRAVE,%d)" % JAR, 1), [grave(0, DIAN), grave(0, JAR)], where=HAND)
# ---------------------------------------------------------------- 24 thorns
each("thorns", OX, lambda v: OPPONENT_ATTACKS + e("pricked", LP1, 8000 - v), [field(1, GEMINI)], where=MZONE)
# ---------------------------------------------------------------- 25 revenge
each("revenge", MOKEY, lambda v: OPPONENT_ATTACKS + e("both gone", N(1, "MZONE"), 0) + e("mine", N(0, "MZONE"), 0), [field(1, GEMINI)], where=MZONE)
# ---------------------------------------------------------------- 26 stalwart
each("stalwart", OX, lambda v: DESTROY_MINE + e("held", N(0, "MZONE"), 1) + DESTROY_MINE + e("second time", N(0, "MZONE"), 0), where=MZONE)
# ---------------------------------------------------------------- 27 shield_bearer
each("shield_bearer", MOKEY, lambda v: OPPONENT_ATTACKS + e("no damage", LP0, 8000) + e("destroyed", N(0, "MZONE"), 0), [field(1, GEMINI)], where=MZONE)
each("shield_bearer", MOKEY, lambda v: ATTACK_ON_MY_TURN + e("no damage", LP0, 8000), [field(1, GEMINI)], where=MZONE, note="attacking")
# ---------------------------------------------------------------- 28 lifeline
each("lifeline", OX, lambda v: e("first", LP0, 8000 + heal(v)) + "T.pass()\nT.pass()\n" + e("second", LP0, 8000 + 2 * heal(v)), where=MZONE)
# ---------------------------------------------------------------- 29 offering, 30 exile_gift
each("offering", MOKEY, lambda v: SAVE + "T.summon(%d)\n" % SKULL + e("drew", DELTA, 0), [hand(0, SKULL)], where=MZONE)
each("exile_gift", MOKEY, lambda v: SAVE + "T.run(function() Duel.Remove(T.mon(0,V[1]),POS_FACEUP,REASON_EFFECT) end)\n" + e("drew", DELTA, 1), where=MZONE)
# ---------------------------------------------------------------- 31 dusk
each("dusk", OX, lambda v: "T.pass()\n" + e("share", LP1, 8000 - 80 * v) + "T.pass()\n" + e("not in their turn", LP1, 8000 - 80 * v), where=MZONE)
# ---------------------------------------------------------------- 32 testament
each("testament", MANIPULATOR, lambda v: SAVE + "T.use(%d)\n" % POLY + e("fused", N(0, "MZONE"), 1) + e("drew", DELTA, -2), [hand(0, POLY), hand(0, MASAKI), (0, SWORDSMAN, EXTRA, SET)], where=HAND)
each("testament", MOKEY, lambda v: SAVE + "T.use(%d)\n" % ILLUSION + e("ritual", N(0, "MZONE"), 1) + e("drew", DELTA, -2), [hand(0, ILLUSION), hand(0, RELINQUISHED)], where=HAND, note="ritual")
# ---------------------------------------------------------------- 33-36, 39 auras
each("banner", OX, lambda v: e("same attribute", "T.atk(0,%d)" % GEMINI, 1900 + v) + e("not itself", ATK, 1700) + e("other attribute", "T.atk(0,%d)" % ELF, 800), [field(0, GEMINI), field(0, ELF)], where=MZONE)
each("kinship", GEMINI, lambda v: e("same type", "T.atk(0,%d)" % ELF, 800 + v) + e("not itself", ATK, 1900) + e("other type", "T.atk(0,%d)" % OX, 1700), [field(0, OX), field(0, ELF)], where=MZONE)
each("command", OX, lambda v: e("other", "T.atk(0,%d)" % ELF, 800 + v) + e("itself", ATK, 1700 + v) + e("not theirs", "T.atk(1,%d)" % GEMINI, 1900), [field(0, ELF), field(1, GEMINI)], where=MZONE)
each("drain", OX, lambda v: e("theirs", "T.atk(1,%d)" % GEMINI, 1900 - v) + e("not mine", ATK, 1700) + DESTROY_MINE + e("over", "T.atk(1,%d)" % GEMINI, 1900), [field(1, GEMINI)], where=MZONE)
each("comrades", OX, lambda v: e("normal", "T.atk(0,%d)" % ELF, 800 + v) + e("effect monster", "T.atk(0,%d)" % HANE, 450) + e("not itself", ATK, 1700), [field(0, ELF), field(0, HANE)], where=MZONE)
each("veteran", OX, lambda v: e("atk", ATK, 1700 + v) + e("def", "T.def(0,V[1])", 1000 + v), where=MZONE)
# ---------------------------------------------------------------- 38 stoic
LAVA_BATTLE = 76909279  # Enraged Battle Ox: an Effect Monster, 1700
each("stoic", MOKEY, lambda v: OPPONENT_ATTACKS + e("held", N(0, "MZONE"), 1), [field(1, LAVA_BATTLE)], where=MZONE)
each("stoic", MOKEY, lambda v: OPPONENT_ATTACKS + e("Normal Monster", N(0, "MZONE"), 0), [field(1, GEMINI)], where=MZONE, note="vs normal")
# ---------------------------------------------------------------- 40-42 flip
for how, lua, foe in (("flip summon", FLIP, []), ("attacked", "T.mset(V[1])\nT.pass()\nT.battle()\n", [field(1, GEMINI)])):
    each("flip_draw", MAGICIAN, lambda v: SAVE + "T.run(function() H=H-1 end)\n" + lua + e("drew", DELTA, v + (1 if how == "flip summon" else 0)), foe, where=HAND, note=how)
    each("flip_heal", MAGICIAN, lambda v: lua + e("healed", LP0, 8000 + heal(v)), foe, where=HAND, note=how)
    each("flip_destroy", MAGICIAN, lambda v: lua + e("gone", N(1, "MZONE"), 0), [field(1, GEMINI)], where=HAND, note=how)
# ---------------------------------------------------------------- 43-46 ritual, fusion
each("revelation", RELINQUISHED, lambda v: SAVE + "T.use(%d)\n" % ILLUSION + e("drew", DELTA, v - 3), RITUAL, where=HAND)
SAKURETSU = 56120475
WARD = "T.pass()\nT.pass()\nT.battle()\n"
each("holy_ward", RELINQUISHED, lambda v: "T.pass()\nT.pass()\nT.run(function() Duel.Destroy(T.mon(0,V[1]),REASON_EFFECT) end)\n" + e("my own effect", N(0, "MZONE"), 0), where=MZONE)
each("fusion_burst", SWORDSMAN, lambda v: "T.use(%d)\n" % POLY + e("burn", LP1, 8000 - v), FUSION, where=EXTRA)
each("fusion_insight", SWORDSMAN, lambda v: SAVE + "T.use(%d)\n" % POLY + e("drew", DELTA, v - 3), FUSION, where=EXTRA)
# ---------------------------------------------------------------- 47 farewell
each("farewell", ASURA, lambda v: "T.summon(V[1])\n" + SAVE + "T.pass()\n" + e("back and one more", DELTA, 2), where=HAND)
# ---------------------------------------------------------------- 48-53 after it resolves
spell("enfeeble", lambda v: e("down", "T.atk(1,%d)" % GEMINI, max(0, 1900 - v)) + "T.pass()\n" + e("back", "T.atk(1,%d)" % GEMINI, 1900), [field(1, GEMINI)])
spell("morale", lambda v: e("one", "T.atk(0,%d)" % OX, 1700 + v) + e("two", "T.atk(0,%d)" % ELF, 800 + v) + "T.pass()\n" + e("back", "T.atk(0,%d)" % OX, 1700), [field(0, OX), field(0, ELF)])
spell("trapbreaker", lambda v: e("gone", N(1, "SZONE"), 0) + e("monster stays", N(1, "MZONE"), 1), [(1, JAR, SZONE, SET), field(1, GEMINI)])
spell("purge", lambda v: e("gone", N(1, "MZONE"), 0) + e("trap stays", N(1, "SZONE"), 1), [(1, JAR, SZONE, SET), field(1, GEMINI, SET)])
spell("sweep", lambda v: e("gone", N(1, "MZONE"), 0) + e("in hand", N(1, "HAND"), 1), [field(1, GEMINI)])
spell("salvage", lambda v: e("back", "T.n(0,LOCATION_HAND,%d)" % OX, 1), [grave(0, OX), grave(0, JAR)])
# ---------------------------------------------------------------- 54-58 chain
ON_THEIR_TURN = "T.sset(V[1])\nT.pass()\n" + SAVE + "T.use(%d,V[1])\n" % DIAN
MY_CL1 = "T.sset(V[1])\nT.pass()\nT.pass()\n" + SAVE + "T.use(V[1])\n"
MY_CL2 = "T.sset(V[1])\nT.pass()\nT.pass()\nT.run(function() H=T.count(0,LOCATION_HAND)-1 end)\nT.use(%d,V[1])\n" % DIAN


def chain(mod, yes, no, cards=()):
    each(mod, JAR, lambda v: ON_THEIR_TURN + yes(v, 0), [hand(1, DIAN), *cards], where=HAND, note="their turn")
    each(mod, JAR, lambda v: MY_CL2 + yes(v, 1000), [hand(0, DIAN), *cards], where=HAND, note="my turn, Chain Link 2")
    each(mod, JAR, lambda v: MY_CL1 + no(v), cards, where=HAND, note="my turn, Chain Link 1")


chain("chain_insight", lambda v, x: e("drew", DELTA, 1 + v), lambda v: e("only the Jar", DELTA, 1))
chain("chain_renewal", lambda v, x: e("healed", LP0, 8000 + x + heal(v)), lambda v: e("nothing", LP0, 8000))
chain("chain_burn", lambda v, x: e("burn", LP1, 8000 + (0 if x else 1000) - v), lambda v: e("nothing", LP1, 8000))
chain("chain_break", lambda v, x: e("gone", "T.n(1,LOCATION_MZONE,%d)" % GEMINI, 0), lambda v: e("nothing", "T.n(1,LOCATION_MZONE,%d)" % GEMINI, 1), [field(1, GEMINI)])
chain("chain_harass", lambda v, x: e("discarded", "T.n(1,LOCATION_GRAVE,%d)" % OX, v), lambda v: e("nothing", "T.n(1,LOCATION_GRAVE,%d)" % OX, 0), [hand(1, OX)] * 3)
# ---------------------------------------------------------------- 59-65 cards that stay
each("aura", CALL, lambda v: e("mine", "T.atk(0,%d)" % OX, 1700 + v) + e("not theirs", "T.atk(1,%d)" % GEMINI, 1900), [field(0, OX), field(1, GEMINI)], where=SZONE)
each("sentinel", CALL, lambda v: e("theirs", "T.atk(1,%d)" % GEMINI, 1900 - v) + e("not mine", "T.atk(0,%d)" % OX, 1700), [field(0, OX), field(1, GEMINI)], where=SZONE)
each("tithe", CALL, lambda v: e("share", LP1, 8000 - 80 * v) + "T.pass()\n" + e("not in their turn", LP1, 8000 - 80 * v), where=SZONE)
each("library", CALL, lambda v: SAVE + "T.pass()\n" + e("2 in hand", DELTA, 1), [hand(0, MOKEY)], where=SZONE)
each("library", CALL, lambda v: SAVE + "T.pass()\n" + e("3 in hand", DELTA, 0), [hand(0, MOKEY)] * 2, where=SZONE, note="full hand")
each("homeland", MOUNTAIN, lambda v: USE + e("atk", "T.atk(0,%d)" % OX, 1700 + v) + e("def", "T.def(0,%d)" % OX, 1000 + v) + e("not theirs", "T.atk(1,%d)" % OX, 1700), [field(0, OX), field(1, OX)], where=HAND)
each("keen_edge", PENDANT, lambda v: USE + ATTACK_ON_MY_TURN + e("through", LP1, 8000 - (2200 - 100)), [field(0, OX), field(1, MOKEY, DEFENSE)], where=HAND)
each("twin_blades", PENDANT, lambda v: USE + ATTACK_ON_MY_TURN + e("twice", LP1, 8000 - 4400), [field(0, OX)], where=HAND)
# ---------------------------------------------------------------- 66-70
each("pack", OX, lambda v: e("two others", ATK, 1700 + 2 * v), [field(0, ELF), field(0, MOKEY, SET), field(1, MOKEY)], where=MZONE)
each("grave_power", OX, lambda v: e("two monsters", ATK, 1700 + 2 * v), [grave(0, MOKEY), grave(0, ELF), grave(0, JAR), grave(1, MOKEY)], where=MZONE)
each("frost", OX, lambda v: e("before", "T.atk(1,%d)" % GEMINI, 1900) + ATTACK_ON_MY_TURN + e("damage", LP1, 8000 - max(0, 1700 - max(0, 1900 - v))), [field(1, GEMINI)], where=MZONE)
each("pickpocket", OX, lambda v: ATTACK_ON_MY_TURN + e("one card", "T.n(1,LOCATION_GRAVE,%d)" % ELF, 1), [hand(1, ELF)] * 3, where=MZONE)
each("plunder", OX, lambda v: NEXT_TURN + SAVE + "T.battle()\n" + e("drew", DELTA, 1), where=MZONE)

# ================================================================ odd cases (each of them was wrong once, or easily goes wrong)
IO, SD, SDB, APO, DARKHOLE, OX2, J7, JUST = 61740673, 82732705, 57585212, 28649820, 53129443, 76909279, 32809211, 24068492


def run(s):
    return "T.run(function() %s end)\n" % s


def battle(chain):
    return "T.battle() T.steps[#T.steps].chain=%d\n" % chain


V1 = (0, "v1", MZONE, ATTACK)
V1H = (0, "v1", HAND, SET)
V2H = (0, "v2", HAND, SET)
USE2 = USE.replace("V[1]", "V[2]")
MINE, THEIRS = N(0, "MZONE"), N(1, "MZONE")
for ward, left in (([("holy_ward", 1)], 1), ([], 0)):
    one(f"Sakuretsu Armor, ward {bool(ward)}", NEXT_TURN + battle(SAKURETSU) + e("used", "T.n(1,LOCATION_GRAVE,%d)" % SAKURETSU, 1) + e("left", MINE, left),
        [V1, (1, SAKURETSU, SZONE, SET)], [(RELINQUISHED, [("power", 500), *ward])])
# --- "not destroyed" more than once: one is used up at a time
one("unyielding twice", OPPONENT_ATTACKS + e("alive", MINE, 1), [V1, field(1, GEMINI), field(1, GEMINI)], [(MOKEY, [("unyielding", 1)] * 2)])
one("unyielding 2 + 2", OPPONENT_ATTACKS + e("alive", MINE, 1) + e("lp", LP0, 20000 - 4 * 2200), [V1] + [field(1, SKULL)] * 4, [(MOKEY, [("unyielding", 2)] * 2)], lp=(20000, 8000))
one("stalwart twice", DESTROY_MINE * 2 + e("alive", MINE, 1) + DESTROY_MINE + e("third", MINE, 0), [V1], [(MOKEY, [("stalwart", 1)] * 2)])
one("sturdy twice", HIT_ST * 2 + e("held", N(0, "SZONE"), 1) + HIT_ST + e("third", N(0, "SZONE"), 0), [(0, "v1", SZONE, ATTACK)], [(CALL, [("sturdy", 1)] * 2)])
one("unyielding + charm hold twice", USE2 + OPPONENT_ATTACKS + e("alive", MINE, 1), [V1, V2H, field(1, SKULL), field(1, SKULL)], [(MOKEY, [("unyielding", 1)]), (PENDANT, [("charm", 1)])])
one("unyielding + charm, third attack", USE2 + OPPONENT_ATTACKS + e("dead", MINE, 0), [V1, V2H] + [field(1, SKULL)] * 3, [(MOKEY, [("unyielding", 1)]), (PENDANT, [("charm", 1)])])
one("stalwart and unyielding", DESTROY_MINE + OPPONENT_ATTACKS + e("alive", MINE, 1), [V1, field(1, GEMINI)], [(MOKEY, [("stalwart", 1), ("unyielding", 1)])])
one("stalwart: Dark Hole hits two", "T.use(%d)\n" % DARKHOLE + e("both held", MINE, 2) + "T.use(%d)\n" % DARKHOLE + e("gone", MINE, 0), [V1, V1, hand(0, DARKHOLE), hand(0, DARKHOLE)], [(OX, [("stalwart", 1)])])
# --- the card changes sides
one("revenge: they stole it, I destroy it", NEXT_TURN + run("Duel.GetControl(T.mon(0,V[1]),1)") + "T.battle()\n" + e("attacker too", MINE, 0) + e("stolen one", THEIRS, 0), [V1, field(0, GEMINI)], [(MOKEY, [("revenge", 1)])])
one("revenge: I stole it, they destroy it", "T.pass()\n" + run("Duel.GetControl(T.mon(1,V[1]),0)") + "T.battle()\n" + e("attacker too", THEIRS, 0) + e("stolen one", MINE, 0), [(1, "v1", MZONE, ATTACK), field(1, GEMINI)], [(MOKEY, [("revenge", 1)])])
one("lifeline stolen", run("Duel.GetControl(T.mon(0,V[1]),1)") + e("mine first", LP0, 8400) + "T.pass()\n" + e("thief gains", LP1, 8400) + "T.pass()\n" + e("owner does not", LP0, 8400), [V1], [(OX, [("lifeline", 5)])])
one("command stolen", run("Duel.GetControl(T.mon(0,V[1]),1)") + e("thief", "T.atk(1,%d)" % GEMINI, 2200) + e("me", "T.atk(0,%d)" % ELF, 800), [V1, field(1, GEMINI), field(0, ELF)], [(OX, [("command", 300)])])
one("legacy stolen: the owner draws", run("Duel.GetControl(T.mon(0,V[1]),1)") + SAVE + run("Duel.Destroy(T.mon(1,V[1]),REASON_EFFECT)") + e("owner", DELTA, 1), [V1], [(OX, [("legacy", 1)])])
# --- negated, face-down, absorbed
STIO = run("T.st(0,%d,POS_FACEUP)" % IO)
for what, base in (("normal", DIAN), ("equip", PENDANT), ("field", MOUNTAIN)):
    one(f"Imperial Order: no bonus after a negated {what} spell", STIO + USE + e("burn", LP1, 8000), [V1H, field(0, OX)], [(base, [("scorch", 250)])])
one("equip destroyed in response: no bonus", NEXT_TURN + "T.use(V[1],%d)\n" % MST + e("used", "T.n(1,LOCATION_GRAVE,%d)" % MST, 1) + e("only 500 of the Pendant", LP1, 7500), [(1, MST, SZONE, SET), V1H, field(0, OX)], [(PENDANT, [("scorch", 250)])])
one("spell destroyed in response still resolves", NEXT_TURN + "T.use(V[1],%d)\n" % MST + e("used", "T.n(1,LOCATION_GRAVE,%d)" % MST, 1) + e("burn", LP1, 7750), [(1, MST, SZONE, SET), V1H], [(DIAN, [("scorch", 250)])])
one("Skill Drain, Effect Monster", run("T.st(0,%d,POS_FACEUP)" % SD) + e("no drain", "T.atk(1,%d)" % GEMINI, 1900) + "T.pass()\n" + e("no dusk", LP1, 8000), [V1, field(1, GEMINI)], [(OX2, [("drain", 400), ("dusk", 4)])])
one("Skill Drain, Normal Monster", run("T.st(0,%d,POS_FACEUP)" % SD) + e("drains on", "T.atk(1,%d)" % GEMINI, 1500), [V1, field(1, GEMINI)], [(OX, [("drain", 400)])])
one("drain face-down and up again", run("Duel.ChangePosition(T.mon(0,V[1]),POS_FACEDOWN_DEFENSE)") + e("off", "T.atk(1,%d)" % GEMINI, 1900) + run("Duel.ChangePosition(T.mon(0,V[1]),POS_FACEUP_ATTACK)") + e("on", "T.atk(1,%d)" % GEMINI, 1500), [V1, field(1, GEMINI)], [(OX, [("drain", 400)])])
one("absorbed by Relinquished", "T.use(%d)\n" % RELINQUISHED + e("taken", THEIRS, 0) + e("no aura", "T.atk(0,%d)" % OX, 1700) + e("its ATK counts", "T.atk(0,%d)" % RELINQUISHED, 2400), [field(0, RELINQUISHED), (1, "v1", MZONE, ATTACK), field(0, OX)], [(GEMINI, [("power", 500), ("drain", 400), ("command", 300), ("lifeline", 5)])])
# --- a trap that becomes a monster keeps what it had
for m, v, chk in (("aura", 400, e("ox", "T.atk(0,%d)" % OX, 2100)), ("sentinel", 300, e("theirs", "T.atk(1,%d)" % GEMINI, 1600)), ("upkeep", 5, NEXT_TURN + e("healed", LP0, 8400)), ("tithe", 3, NEXT_TURN + e("burn", LP1, 7760)),
                  ("sturdy", 1, DESTROY_MINE + e("held", "T.n(0,LOCATION_MZONE,V[1])", 1)), ("library", 1, SAVE + "T.pass()\n" + e("drew", DELTA, 1))):
    one(f"Embodiment of Apophis + {m}", NEXT_TURN + USE + e("a monster now", "T.n(0,LOCATION_MZONE,V[1])", 1) + chk, [(0, "v1", SZONE, SET), field(0, OX), field(1, GEMINI)], [(APO, [(m, v)])])
# --- direct attacks: never less than the card can do alone
one("ambush on Jinzo #7", ATTACK_ON_MY_TURN + e("all of it", LP1, 7500), [V1, field(1, GEMINI)], [(J7, [("ambush", 50)])])
one("ambush + flank", ATTACK_ON_MY_TURN + e("all of it", LP1, 7700), [V1, field(1, GEMINI), field(1, GEMINI)], [(MOKEY, [("ambush", 50), ("flank", 1)])])
one("ambush 50 + wind wings 75", USE2 + ATTACK_ON_MY_TURN + e("the better one", LP1, 7400), [V1, V2H, field(1, GEMINI)], [(MOKEY, [("ambush", 50)]), (PENDANT, [("wind_wings", 75)])])
# --- only what can come to the hand
one("salvage, only a Fusion Monster there", USE + e("stays", "T.n(0,LOCATION_GRAVE,%d)" % SWORDSMAN, 1), [V1H, (0, SWORDSMAN, GRAVE, ATTACK)], [(DIAN, [("salvage", 1)])])
# --- nobody comes back from 0 LP
one("Self-Destruct Button + blessing", run("Duel.SetLP(1,15000) local g=Effect.GlobalEffect() g:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS) g:SetCode(EVENT_RECOVER) "
    "g:SetOperation(function() Debug.Message('FAIL healed after the end') end) Duel.RegisterEffect(g,0)") + "T.sset(V[1])\n" + NEXT_TURN + e("alive", LP0, 8000) + USE, [V1H], [(SDB, [("blessing", 10)])])
CASES[-1].ends = "win"
# --- many modifiers, both sides, small decks, big and small numbers
one("ten times impact", "T.summon(V[1])\n" + e("burn", LP1, 7000), [V1H], [(OX, [("impact", 100)] * 10)])
one("eighteen modifiers", "T.summon(V[1])\n" + e("burn", LP1, 6200), [V1H], [(OX, [("impact", 100)] * 18)])
one("ten different ones", "T.summon(V[1])\n" + e("burn", LP1, 7700) + e("heal", LP0, 9440) + e("atk", ATK, 2300), [V1H], [(OX, [("impact", 100)] * 3 + [("heal_on_summon", 6)] * 3 + [("command", 300)] * 2 + [("scavenger", 1), ("intimidate", 800)])])
one("legacy on both sides, Dark Hole", SAVE + run("G=T.count(1,LOCATION_HAND)") + "T.use(%d)\n" % DARKHOLE + e("me", DELTA, 1) + e("foe", "T.count(1,LOCATION_HAND)-G", 2), [V1, (1, "v1", MZONE, ATTACK), hand(0, DARKHOLE)], [(OX, [("legacy", 2)])])
one("draw 2 with 1 card left", SAVE + USE + e("drew what is left", DELTA, 0) + e("deck", N(0, "DECK"), 0), [V1H], [(DIAN, [("insight", 2)])], decks=[[MOKEY] * 2, [MOKEY] * 9])
one("ATK 120000, LP 1000000", ATTACK_ON_MY_TURN + e("lp", LP1, 1000000 - 121700 + 300), [V1, field(1, MOKEY)], [(OX, [("power", 120000)])], lp=(1000000, 1000000))
one("shares of 5 LP round to 0", "T.summon(V[1])\n" + e("heal", LP0, 5) + "T.pass()\n" + e("burn", LP1, 5), [V1H], [(OX, [("heal_on_summon", 6), ("dusk", 4)])], lp=(5, 5))
one("frost below 0 ATK", OPPONENT_ATTACKS + e("mine", MINE, 1) + e("theirs", THEIRS, 0) + e("lp", LP1, 7700), [V1, field(1, OX)], [(MOKEY, [("frost", 9000)])])
one("forge twice", USE + e("atk", "T.atk(0,%d)" % OX, 3200), [V1H, field(0, OX)], [(PENDANT, [("forge", 500)] * 2)])

if __name__ == "__main__":
    wanted = sys.argv[1:]
    cases = [c for c in CASES if not wanted or any(w in c.name for w in wanted)]
    sys.exit(1 if report(run_cases(cases)) else 0)
