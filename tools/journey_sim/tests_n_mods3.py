"""Modifiers 142-212 of modifiers.json (Brittle ... Phoenix): the text of every one, at its lowest and highest level, and the odd cases.

  python tools/journey_sim/tests_n_mods3.py [part of a name ...]
"""
import sys

import tests_n_mods1 as one_to_70
import tests_n_mods2 as to_141
from journey_sim import Case, run_cases, report, DECK, HAND, MZONE, SZONE, GRAVE, EXTRA, ATTACK, DEFENSE, SET
from tests_mods import (OX, ELF, SKULL, MOKEY, GEMINI, DIAN, JAR, CALL, MOUNTAIN, PENDANT, HANE, POLY, SWORDSMAN, MANIPULATOR, MASAKI,
                        RELINQUISHED, ILLUSION, MAGICIAN, ASURA, field, hand, grave, e, MY, ATK, LP0, LP1, N, SAVE, DELTA, DESTROY_MINE,
                        ATTACK_ON_MY_TURN, OPPONENT_ATTACKS, NEXT_TURN, FLIP, FUSION, RITUAL, USE)
from tests_n_mods1 import heal, run, battle, MST, SAKURETSU, V1, V1H, V2H, USE2, MINE, THEIRS, JAMMER, HIT_ST
from tests_n_mods2 import SUMMON, STHEIRS, SS, FISSURE, SNATCH, CHANGE, GIANT_RAT, CYBER_JAR, DARKHOLE, SD, IO, STIO, TRIB, SPECIAL

CASES = one_to_70.CASES = []
each, one, spell = one_to_70.each, one_to_70.one, one_to_70.spell
STEAL = run("Duel.GetControl(T.mon(1,V[1]),0)")  # the enemy's v1 comes over to me
LOSE = run("Duel.GetControl(T.mon(0,V[1]),1)")   # mine goes over to the enemy
THEIR = "T.atk(1,V[1])"
BASE = MY + ":GetBaseAttack()"

# ---------------------------------------------------------------- 142 brittle, 160 burden, 149 turncoat
each("brittle", OX, lambda v: DESTROY_MINE + e("effect", LP0, 8000 - v), where=MZONE)
each("brittle", MOKEY, lambda v: OPPONENT_ATTACKS + e("battle", LP0, 8000 - 1600 - v), [field(1, GEMINI)], where=MZONE, note="battle")
each("brittle", OX, lambda v: LOSE + run("Duel.Destroy(T.mon(1,V[1]),REASON_EFFECT)") + e("who had it", LP1, 8000 - v) + e("not me", LP0, 8000), where=MZONE, note="stolen")
each("brittle", OX, lambda v: run("Duel.SendtoHand(T.mon(0,V[1]),nil,REASON_EFFECT)") + e("only destroyed", LP0, 8000), where=MZONE, note="returned")
each("burden", OX, lambda v: DESTROY_MINE + e("hand", N(0, "HAND"), 2), [hand(0, MOKEY), hand(0, MOKEY)], where=MZONE)
each("burden", OX, lambda v: "T.pass()\n" + DESTROY_MINE + e("the last one", N(0, "HAND"), 0) + e("graveyard", N(0, "GRAVE"), 2), [], where=MZONE, note="last card")
each("turncoat", MOKEY, lambda v: "T.pass()\n" + run("H=T.count(1,LOCATION_HAND)") + "T.battle()\n" + e("they drew", "T.count(1,LOCATION_HAND)-H", 1), [field(1, GEMINI)], where=MZONE)
each("turncoat", MOKEY, lambda v: "T.pass()\n" + run("H=T.count(1,LOCATION_HAND)") + DESTROY_MINE + e("not by an effect", "T.count(1,LOCATION_HAND)-H", 0), where=MZONE, note="effect")
# ---------------------------------------------------------------- 143-145, 152, 153, 161 after it resolves
spell("backlash", lambda v: e("lp", LP0, 9000 - v))
spell("mercy", lambda v: e("foe", LP1, 8000 + v))
spell("fumble", lambda v: e("discarded", N(0, "HAND"), 3 - v), [hand(0, MOKEY)] * 3, lua="T.pass()\nT.pass()\n" + run("local g=Duel.GetFieldGroup(0,LOCATION_HAND,0) while #g>4 do Duel.SendtoDeck(g:Filter(Card.IsCode,nil,%d):GetFirst(),nil,0,REASON_RULE) g=Duel.GetFieldGroup(0,LOCATION_HAND,0) end" % MOKEY) + USE)
spell("fumble", lambda v: e("empty hand", N(0, "HAND"), 0), lua=run("Duel.SendtoDeck(Duel.GetFieldGroup(0,LOCATION_HAND,0):Filter(function(c) return c~=T.find(0,LOCATION_HAND,V[1]) end,nil),nil,0,REASON_RULE)") + USE, note="empty")
spell("leak", lambda v: e("they drew", "T.count(1,LOCATION_HAND)-H", v), lua=run("H=T.count(1,LOCATION_HAND)") + USE)
spell("tremor", lambda v: e("one", ATK.replace("V[1]", str(OX)), 1700 - v) + "T.pass()\n" + e("over", ATK.replace("V[1]", str(OX)), 1700), [field(0, OX)])
spell("tremor", lambda v: e("none", LP0, 9000), note="no monster")
spell("sap", lambda v: e("both", "T.atk(0,%d)+T.atk(0,%d)" % (OX, GEMINI), 3600 - 2 * v) + e("theirs", "T.atk(1,%d)" % OX, 1700), [field(0, OX), field(0, GEMINI), field(1, OX)])
# ---------------------------------------------------------------- 146 cowardly
each("cowardly", OX, lambda v: ATTACK_ON_MY_TURN + e("equal: no attack", THEIRS, 1) + e("mine", MINE, 1) + e("lp", LP1, 8000), [field(1, OX)], where=MZONE, note="equal")
each("cowardly", OX, lambda v: ATTACK_ON_MY_TURN + e("weaker", THEIRS, 0), [field(1, MOKEY)], where=MZONE, note="weaker")
each("cowardly", OX, lambda v: ATTACK_ON_MY_TURN + e("Set", N(1, "MZONE"), 1) + e("it hit the wall", LP0, 8000 - 300), [field(1, ELF, SET)], where=MZONE, note="Set")
each("cowardly", OX, lambda v: ATTACK_ON_MY_TURN + e("direct", LP1, 6300), where=MZONE, note="direct")
# ---------------------------------------------------------------- 147 reckless
each("reckless", MOKEY, lambda v: OPPONENT_ATTACKS + e("doubled", LP0, 8000 - 2 * 1600) + e("they", LP1, 8000), [field(1, GEMINI)], where=MZONE)
each("reckless", GEMINI, lambda v: OPPONENT_ATTACKS + e("their damage is not", LP1, 8000 - 1600), [field(1, MOKEY)], where=MZONE, note="their damage")
each("reckless", MOKEY, lambda v: "T.pass()\n" + STEAL + "T.pass()\n" + e("mine now", MINE, 1) + "T.pass()\nT.battle()\n" + e("who has it", LP0, 8000 - 2 * 1600), [(1, "v1", MZONE, ATTACK), field(1, GEMINI)], note="stolen")
# ---------------------------------------------------------------- 148 toll, 158 herald
each("toll", OX, lambda v: SUMMON + e("normal", LP0, 8000 - v), where=HAND)
each("toll", OX, lambda v: run(SS) + e("special", LP0, 8000 - v), where=HAND, note="special")
each("toll", MAGICIAN, lambda v: FLIP + e("flip", LP0, 8000 - v), where=HAND, note="flip")
each("herald", OX, lambda v: SUMMON + e("normal", LP1, 8000 + v), where=HAND)
each("herald", OX, lambda v: "T.mset(V[1])\n" + e("Set", LP1, 8000), where=HAND, note="Set")
# ---------------------------------------------------------------- 150 decay, 154 unstable, 156 bleeder
each("decay", OX, lambda v: e("first", ATK, 1700 - v) + "T.pass()\n" + e("not theirs", ATK, 1700 - v) + "T.pass()\n" + e("again", ATK, 1700 - 2 * v), where=MZONE)
each("decay", OX, lambda v: NEXT_TURN * 2 + run("Duel.ChangePosition(T.mon(0,V[1]),POS_FACEDOWN_DEFENSE)") + run("Duel.ChangePosition(T.mon(0,V[1]),POS_FACEUP_ATTACK)") + e("starts again face-up", ATK, 1700), where=MZONE, note="flipped")
each("unstable", CALL, lambda v: e("standby", LP0, 8000 - v) + "T.pass()\n" + e("only mine", LP0, 8000 - v), where=SZONE)
each("bleeder", OX, lambda v: e("standby", LP0, 8000 - v) + "T.pass()\n" + e("only mine", LP0, 8000 - v), where=MZONE)
# ---------------------------------------------------------------- 151 frozen
each("frozen", MAGICIAN, lambda v: "T.mset(V[1])\n" + NEXT_TURN + "T.pass()\nT.battle()\n" + e("flipped by the attack", LP1, 8000), [field(1, GEMINI)], where=HAND, note="Set")
each("frozen", OX, lambda v: NEXT_TURN + e("not by hand", MY + ":IsHasEffect(EFFECT_CANNOT_CHANGE_POSITION) and 1 or 0", 1) + run("Duel.ChangePosition(T.mon(0,V[1]),POS_FACEUP_DEFENSE)") + e("effect", MY + ":IsDefensePos() and 1 or 0", 1), where=MZONE)
# ---------------------------------------------------------------- 155 lonely, 157 hesitant, 162 rust
each("lonely", OX, lambda v: e("alone", ATK, 1700 - v) + run("T.field(0,%d)" % ELF) + e("two", ATK, 1700) + run("T.field(1,%d)" % ELF), where=MZONE)
each("lonely", MOKEY, lambda v: e("never below 0", ATK, max(0, 300 - v)), where=MZONE, note="weak")
each("hesitant", OX, lambda v: ATTACK_ON_MY_TURN + e("weaker in the attack", LP1, 8000 - (1700 - v - 300)) + e("after", ATK, 1700), [field(1, MOKEY)], where=MZONE)
each("hesitant", OX, lambda v: OPPONENT_ATTACKS + e("not as a defender", LP1, 8000) + e("lp", LP0, 7800), [field(1, GEMINI)], where=MZONE, note="attacked")
each("rust", CALL, lambda v: e("mine", "T.atk(0,%d)" % OX, 1700 - v) + e("theirs", "T.atk(1,%d)" % OX, 1700), [field(0, OX), field(1, OX)], where=SZONE)
# ---------------------------------------------------------------- 159 glass
each("glass", OX, lambda v: ATTACK_ON_MY_TURN + e("shattered", MINE, 0) + e("and the other", THEIRS, 0), [field(1, MOKEY)], where=MZONE)
each("glass", ELF, lambda v: OPPONENT_ATTACKS + e("as a defender", MINE, 0), [field(1, GEMINI)], where=MZONE, note="attacked")
each("glass", OX, lambda v: ATTACK_ON_MY_TURN + e("direct attack", LP1, 6300) + e("gone", MINE, 0), where=MZONE, note="direct")
# ---------------------------------------------------------------- odd: several, stolen, huge
one("brittle x3 + burden x2 + turncoat", OPPONENT_ATTACKS + e("lp", LP0, 8000 - 1600 - 1800) + e("hand", N(0, "HAND"), 1), [V1, field(1, GEMINI)] + [hand(0, MOKEY)] * 2, [(MOKEY, [("brittle", 600)] * 3 + [("burden", 1)] * 2 + [("turncoat", 1)])])
one("last LP: brittle at 0", run("Duel.SetLP(0,300)") + e("300 left", LP0, 300) + DESTROY_MINE, [V1], [(OX, [("brittle", 600)])])
CASES[-1].ends = "win"

# ================================================================ 163-182: what the card's own effect does, and a bit more
POT, DUO, ROTA, BACKUP, OOKAZI, RED, RUSH, WEAKNESS, STOP_DEF, CORE_D, CED, NOBLE, BUG = (
    55144522, 44763025, 32807846, 36280194, 19523799, 20871001, 70046172, 57882509, 63102017, 70231910, 94192409, 71044499, 45141844)
PREMATURE = 70828912


def amp(mod, base, check, cards=(), lua=USE, note="", **kw):
    each(mod, base, lambda v: lua + check(v), cards, where=HAND, note=note, **kw)


SET_IT = "T.sset(V[1])\n" + NEXT_TURN + USE
amp("fx_draw", POT, lambda v: e("drew", DELTA, 1 + v), lua=SAVE + USE)
amp("fx_select", POT, lambda v: e("one more, one back", DELTA, 1) + e("on the bottom", "Duel.GetFieldGroup(0,LOCATION_DECK,0):GetMinGroup(Card.GetSequence):GetFirst():GetSequence()", 0) + e("deck", "D-T.count(0,LOCATION_DECK)", 2), lua=SAVE + run("D=T.count(0,LOCATION_DECK)") + USE)
amp("fx_discard", DUO, lambda v: e("discarded", N(1, "GRAVE"), 2 + v), [hand(1, MOKEY)] * 5)
amp("fx_discard", DUO, lambda v: e("only what there is", N(1, "GRAVE"), 2), [hand(1, MOKEY)] * 2, note="small hand")
amp("fx_search", ROTA, lambda v: e("two kinds of it", DELTA, v), lua=SAVE + USE, decks=[[MASAKI] * 12, [MOKEY] * 12])
amp("fx_salvage", BACKUP, lambda v: e("back", "T.n(0,LOCATION_HAND,%d)" % MOKEY, 3 + v), [grave(0, MOKEY)] * 7, lua=SET_IT)
amp("fx_burn", OOKAZI, lambda v: e("burn", LP1, 8000 - 800 - 8 * v))
amp("fx_heal", RED, lambda v: e("heal", LP0, 8400 + 4 * v))
amp("fx_leech", OOKAZI, lambda v: e("burn", LP1, 7200) + e("leech", LP0, 8000 + 8 * v))
amp("fx_sweep", FISSURE, lambda v: e("more", THEIRS, 3 - v), [field(1, OX)] * 4)
amp("fx_sweep", FISSURE, lambda v: e("nothing more", THEIRS, 0), [field(1, OX)], note="nothing left")
amp("fx_ashes", FISSURE, lambda v: e("share of 1700", LP1, 8000 - 17 * v), [field(1, OX)])
amp("fx_void", CORE_D, lambda v: e("both banished", N(1, "REMOVED"), 2), [field(1, OX)] * 3 + [hand(0, MOKEY)])
amp("fx_void", NOBLE, lambda v: e("both banished", N(1, "REMOVED"), 2) + e("left", THEIRS, 1), [field(1, ELF, SET)] + [field(1, OX)] * 2, note="destroyed and banished")
amp("fx_homeward", CED, lambda v: e("in hand", "T.n(1,LOCATION_HAND,%d)" % OX, 1 + v), [field(1, OX)] * 4, lua=SET_IT)
amp("fx_revive_power", PREMATURE, lambda v: e("back", "T.atk(0,%d)" % OX, 1700 + v), [grave(0, OX)])
amp("fx_double_summon", PREMATURE, lambda v: e("one more", MINE, 2), [grave(0, OX)])
amp("fx_boost", RUSH, lambda v: e("more", "T.atk(0,%d)" % OX, 1700 + 700 + 7 * v) + "T.pass()\n" + e("over", "T.atk(0,%d)" % OX, 1700), [field(0, OX)])
amp("fx_flip_def", STOP_DEF, lambda v: e("one other", "Duel.GetMatchingGroupCount(Card.IsDefensePos,0,0,LOCATION_MZONE,nil)", 1), [field(1, ELF, DEFENSE), field(1, OX), field(1, OX)])
amp("fx_counter_draw", JAMMER, lambda v: e("negated", LP1, 8000) + e("drew", DELTA, v - 1), [hand(0, MOKEY), hand(1, DIAN)], lua="T.sset(V[1])\n" + NEXT_TURN + "T.pass()\n" + SAVE + "T.use(%d,V[1])\n" % DIAN)
amp("fx_retort", JAMMER, lambda v: e("negated and more", LP1, 8000 - v), [hand(0, MOKEY), hand(1, DIAN)], lua="T.sset(V[1])\n" + NEXT_TURN + "T.pass()\nT.use(%d,V[1])\n" % DIAN)
# --- lockdown: until the end of their next turn, by hand, by effect, Set
CAN = lambda x: (e("Special Summon", "T.find(1,LOCATION_HAND,%d):IsCanBeSpecialSummoned(Effect.GlobalEffect(),0,1,false,false) and 1 or 0" % OX, x)
                 + e("Normal Summon", "T.find(1,LOCATION_HAND,%d):IsSummonable(true,nil) and 1 or 0" % OX, x))
LOCK = [(CED, [("fx_lockdown", 1)])]
one("lockdown on my turn", NEXT_TURN + USE + "T.pass()\n" + CAN(0) + NEXT_TURN + CAN(1), [(0, "v1", SZONE, SET), field(1, OX)], LOCK)
one("lockdown on their turn: the next one too", NEXT_TURN + "T.pass()\n" + "T.battle() T.steps[#T.steps].chain=V[1]\n" + CAN(0) + NEXT_TURN + CAN(0) + NEXT_TURN + CAN(1), [(0, "v1", SZONE, SET), field(1, OX)], LOCK)
one("lockdown: my own card, taken by them, is free", NEXT_TURN + run("Duel.GetControl(T.mon(0,%d),1)" % OX) + USE + e("in my hand", "T.n(0,LOCATION_HAND,%d)" % OX, 1) + e("free", "T.find(0,LOCATION_HAND,%d):IsSummonable(true,nil) and 1 or 0" % OX, 1),
    [(0, "v1", SZONE, SET), field(0, OX)], LOCK)
# --- negated: nothing; two of the same; huge numbers; the last LP
one("negated: no amplifier", "T.sset(V[1])\n" + NEXT_TURN + "T.use(V[1],%d)\n" % JAMMER + e("nothing", LP1, 8000) + e("no leech", LP0, 8000), [V1H, (1, JAMMER, SZONE, SET), hand(1, MOKEY)], [(OOKAZI, [("fx_burn", 100), ("fx_leech", 50)])])
one("three times the same", USE + e("800 x 4", LP1, 8000 - 3200) + e("each from the 800 of the card", LP0, 8800), [V1H], [(OOKAZI, [("fx_burn", 100)] * 3 + [("fx_leech", 50)] * 2)])
one("burn and Ashes stop at the end of the duel", run("Duel.SetLP(1,500)") + e("500 left", LP1, 500) + USE, [V1H], [(OOKAZI, [("fx_burn", 100), ("fx_leech", 50), ("scorch", 450)])])
CASES[-1].ends = "win"
one("Ashes of a giant", USE + e("half of 120000", LP1, 1000000 - 60000), [V1H, (1, "v2", MZONE, ATTACK)], [(FISSURE, [("fx_ashes", 50)]), (OX, [("power", 118300)])], lp=(8000, 1000000))
one("1% rounds to 0: silent", USE + e("nothing", LP1, 8000), [V1H, field(1, MOKEY)], [(FISSURE, [("fx_ashes", 0)])], shown=[])
one("Clean Sweep of a destroyed Spell", "T.use(V[1])\n" + e("both", "T.count(1,LOCATION_ONFIELD)", 1), [V1H, (1, DIAN, SZONE, SET), field(1, OX), field(1, OX)], [(MST, [("fx_sweep", 1)])])
one("destroyed by the flip of a monster", "T.mset(V[1])\n" + NEXT_TURN + "T.flip(V[1])\n" + e("two gone", THEIRS, 1) + e("both amplifiers count", LP1, 8000 - 850), [V1H] + [field(1, OX)] * 3, [(BUG, [("fx_sweep", 1), ("fx_ashes", 50)])])
one("costs are not measured", USE + e("no more than its effect did", LP0, 8000), [V1H, hand(0, MOKEY), field(1, OX)], [(CORE_D, [("fx_void", 1)])])
one("my own monster destroyed by my card: no Ashes", USE + e("lp", LP1, 8000 - 850), [V1H, field(0, SKULL), field(1, OX)], [(DARKHOLE, [("fx_ashes", 50)])])
one("Leech with my LP at its cap", USE + e("cap", LP0, 8000), [V1H], [(OOKAZI, [("fx_leech", 50)])], cap=(8000, 0))
one("both amplify on both sides", "T.use(V[1])\nT.pass()\nT.use(V[2])\n" + e("mine", LP1, 8000 - 1600) + e("theirs", LP0, 8000 - 1600), [V1H, (1, "v2", HAND, SET)], [(OOKAZI, [("fx_burn", 100)]), (OOKAZI, [("fx_burn", 100)])])

# ================================================================ 183-198: growth. G = how often it was told to the app, GA = how much in all
GROWN = run("G,GA=0,0 local old=Debug.Message Debug.Message=function(s) local c,i,n,a=tostring(s):match('^JOURNEY_GROW (%d+) (%d+) (%-?%d+) (%-?%d+)') if c then G=G+1 GA=GA+tonumber(a) end old(s) end")
TOLD = lambda n, total: e("told", "G", n) + e("in all", "GA", total)
each("devour", OX, lambda v: GROWN + ATTACK_ON_MY_TURN + e("atk", ATK, 1700 + v) + TOLD(1, v), [field(1, MOKEY)], where=MZONE)
each("devour", OX, lambda v: GROWN + OPPONENT_ATTACKS + e("as defender", ATK, 1700 + v), [field(1, MOKEY)], where=MZONE, note="attacked")
each("devour", OX, lambda v: GROWN + ATTACK_ON_MY_TURN + e("both destroyed: it counts", "GA", v) + e("gone", MINE, 0), [field(1, OX)], where=MZONE, note="both destroyed")
each("devour", OX, lambda v: GROWN + run("Duel.Destroy(T.mon(1,%d),REASON_EFFECT)" % MOKEY) + e("not by an effect", ATK, 1700), [field(1, MOKEY)], where=MZONE, note="effect")
each("soul_eater", OX, lambda v: GROWN + ATTACK_ON_MY_TURN + e("atk", ATK, 1700 + 1600 * v // 100) + TOLD(1, 1600 * v // 100), [(1, "v2", MZONE, ATTACK)], where=MZONE)
CASES[-1].variants.append((OX, [("weak", 100)])), CASES[-2].variants.append((OX, [("weak", 100)]))
each("soul_eater", OX, lambda v: GROWN + ATTACK_ON_MY_TURN + e("both destroyed", "GA", 17 * v), [field(1, OX)], where=MZONE, note="both destroyed")
each("soul_eater", OX, lambda v: GROWN + ATTACK_ON_MY_TURN + e("0 ATK: nothing", "G", 0), [field(1, 73915051, DEFENSE)], where=MZONE, note="0 ATK")
each("ascend", OX, lambda v: GROWN + SUMMON + e("normal", ATK, 1700 + v) + run("Duel.SendtoHand(T.mon(0,V[1]),nil,REASON_EFFECT)") + run(SS) + e("special", ATK, 1700 + 2 * v) + TOLD(2, 2 * v), where=HAND)
each("ascend", MAGICIAN, lambda v: GROWN + "T.mset(V[1])\n" + e("Set: no", "G", 0) + NEXT_TURN + "T.flip(V[1])\n" + e("flip", ATK, 300 + v), where=HAND, note="flip")
each("blood_memory", OX, lambda v: GROWN + DESTROY_MINE + TOLD(1, v) + run("Duel.SpecialSummon(T.find(0,LOCATION_GRAVE,V[1]),0,0,0,false,false,POS_FACEUP_ATTACK)") + e("back stronger", ATK, 1700 + v), where=MZONE)
each("bloodlust", OX, lambda v: GROWN + ATTACK_ON_MY_TURN + e("direct", ATK, 1700 + 17 * v) + TOLD(1, 17 * v), where=MZONE)
each("bloodlust", MOKEY, lambda v: GROWN + OPPONENT_ATTACKS + e("damage I take", "G", 0), [field(1, OX)], where=MZONE, note="taken")
each("endure", OX, lambda v: GROWN + "T.pass()\n" + e("atk", ATK, 1700 + v) + e("def", "T.def(0,V[1])", 1000 + v) + "T.pass()\n" + e("only my turns", ATK, 1700 + v), where=MZONE)
each("endure", OX, lambda v: GROWN + "T.pass()\n" + e("Set", "G", 0), [(0, "v1", MZONE, SET)], note="Set")
each("attuned", OX, lambda v: GROWN + USE.replace("V[1]", str(DIAN)) * 2 + e("two Spells", ATK, 1700 + 2 * v) + "T.pass()\n" + USE.replace("V[1]", str(DIAN)) + e("not theirs", ATK, 1700 + 2 * v), [hand(0, DIAN), hand(0, DIAN), hand(1, DIAN)], where=MZONE)
each("flip_growth", MAGICIAN, lambda v: GROWN + FLIP + e("atk", ATK, 300 + v) + e("def", "T.def(0,V[1])", 400 + v) + run("Duel.ChangePosition(T.mon(0,V[1]),POS_FACEDOWN_DEFENSE)") + run("Duel.ChangePosition(T.mon(0,V[1]),POS_FACEUP_ATTACK)") + e("again", ATK, 300 + 2 * v) + TOLD(2, 2 * v), where=HAND)
each("tribute_pride", SKULL, lambda v: GROWN + SUMMON + e("atk", ATK, 2500 + v) + TOLD(1, v), [field(0, MOKEY)], where=HAND)
each("tribute_pride", SKULL, lambda v: GROWN + run(SS) + e("Special Summon: no", "G", 0), where=HAND, note="special")
each("ember", DIAN, lambda v: GROWN + USE + e("burn", LP1, 8000 - v) + USE + e("second copy has its own count", LP1, 8000 - 2 * v) + TOLD(2, 2 * v), [V1H], where=HAND)
each("spring", DIAN, lambda v: GROWN + USE + e("heal", LP0, 9000 + v) + TOLD(1, v), where=HAND)
one("ember with 500 collected, used twice (Magician of Faith)", USE + e("50 + 500", LP1, 7450) + run("Duel.SendtoHand(T.find(0,LOCATION_GRAVE,V[1]),nil,REASON_EFFECT)") + USE + e("+ 50 more", LP1, 7450 - 600), [V1H], [(DIAN, [("ember", 50, 500)])])
one("ember + Echo", USE + e("550 + 600", LP1, 8000 - 1150), [V1H], [(DIAN, [("ember", 50, 500), ("echo", 1)])])
each("master_smith", DIAN, lambda v: GROWN + USE + e("atk", "T.atk(0,%d)" % OX, 1700 + v) + TOLD(1, v) + run("Duel.Destroy(T.mon(0,%d),REASON_EFFECT)" % OX) + run("Duel.SpecialSummon(T.find(0,LOCATION_GRAVE,%d),0,0,0,false,false,POS_FACEUP_ATTACK)" % OX) + e("for good", "T.atk(0,%d)" % OX, 1700 + v), [field(0, OX)], where=HAND)
each("master_smith", DIAN, lambda v: GROWN + USE + e("nobody", "G", 0), [field(1, OX)], where=HAND, note="no monster")
each("heirloom", OX, lambda v: GROWN + DESTROY_MINE + TOLD(1, 17 * v), where=MZONE)
one("heirloom: nobody left", GROWN + run("Duel.SendtoGrave(Duel.GetFieldGroup(0,LOCATION_DECK+LOCATION_HAND,0),REASON_RULE)") + DESTROY_MINE + e("nothing", "G", 0), [V1], [(OX, [("heirloom", 25)])])
one("heirloom: destroyed in their hands, their deck gets nothing for the app", GROWN + LOSE + run("Duel.Destroy(T.mon(1,V[1]),REASON_EFFECT)") + e("not told", "G", 0), [V1], [(OX, [("heirloom", 25)])])
KILL_WITH = "T.use(V[1])\n" + NEXT_TURN + "T.battle()\n"
each("quenched", PENDANT, lambda v: GROWN + KILL_WITH + e("500 + v", "T.atk(0,%d)" % OX, 1700 + 500 + v) + TOLD(1, v), [field(0, OX), field(1, MOKEY)], where=HAND)
one("quenched with 1000 collected", USE + e("atk", "T.atk(0,%d)" % OX, 3200), [V1H, field(0, OX)], [(PENDANT, [("quenched", 100, 1000)])])
each("foundation", CALL, lambda v: GROWN + e("first turn", "T.atk(0,%d)" % OX, 1700 + v) + NEXT_TURN + e("second", "T.atk(0,%d)" % OX, 1700 + 2 * v) + e("theirs", "T.atk(1,%d)" % OX, 1700), [field(0, OX), field(1, OX)], where=SZONE)
# --- odd: two of the same, stolen, copies, the end of the numbers, nothing told for cards of the enemy or made in the duel
one("devour twice on a card: both slots", GROWN + ATTACK_ON_MY_TURN + e("atk", ATK, 1700 + 180) + TOLD(2, 180), [V1, field(1, MOKEY)], [(OX, [("devour", 60), ("devour", 120)])])
one("growth keeps through hand and Deck", GROWN + SUMMON + run("Duel.SendtoDeck(T.mon(0,V[1]),nil,0,REASON_EFFECT)") + run("Duel.SpecialSummon(T.find(0,LOCATION_DECK,V[1]),0,0,0,false,false,POS_FACEUP_ATTACK)") + e("twice", ATK, 1700 + 120), [V1H], [(OX, [("ascend", 60)])])
one("Skill Drain does not touch what was collected", GROWN + SUMMON + run("T.st(1,%d,POS_FACEUP)" % SD) + e("still", ATK, 1960), [V1H], [(97017120, [("ascend", 560)])])
one("an enemy card tells nothing", GROWN + "T.pass()\nT.summon(V[1])\n" + e("grew", "T.atk(1,V[1])", 1760) + e("not told", "G", 0), [(1, "v1", HAND, SET)], [(OX, [("ascend", 60)])])
one("Twin Call: the copy is no card of the deck", GROWN + SUMMON + run("Journey.Give(T.mon(0,%d),500)" % OX) + e("stronger", "T.atk(0,%d)" % OX, 680 + 500) + e("not told", "G", 0), [V1H], [(OX, [("twin_call", 40)])])
one("Master Smith picks who can keep it", GROWN + USE * 4 + e("all four", "T.atk(0,%d)" % OX, 1700 + 400), [V1H] * 4 + [field(0, OX), field(0, RELINQUISHED), field(0, 18590133)], [(DIAN, [("master_smith", 100)])])
one("Master Smith: nobody else there", USE + e("for this duel", "T.atk(0,%d)" % RELINQUISHED, 100), [V1H, field(0, RELINQUISHED)], [(DIAN, [("master_smith", 100)])])
one("numbers without end stay in range", GROWN + NEXT_TURN + "T.battle()\n" + e("atk", ATK, 1700 + 10) + TOLD(1, 10), [V1, field(1, MOKEY)], [(OX, [("devour", 2000000000, 499999990), ("devour", 100, 500000000)])])
one("Bloodlust with 120000 ATK", GROWN + ATTACK_ON_MY_TURN + e("12% of it", "GA", 14400), [V1], [(OX, [("power", 118300), ("bloodlust", 12)])], lp=(8000, 1000000))
one("two growing cards, same event", GROWN + USE + e("each", "T.atk(0,V[2])+T.atk(0,V[3])", 3400 + 90) + TOLD(2, 90), [V1H, (0, "v2", MZONE, ATTACK), (0, "v3", MZONE, ATTACK)], [(DIAN, []), (OX, [("attuned", 30)]), (OX, [("attuned", 60)])])

# ================================================================ 199-212: with a price
HEADS = run("Duel.TossCoin=function() return COIN_HEADS end")
TAILS = run("Duel.TossCoin=function() return 1-COIN_HEADS end")
each("blood_pact", OX, lambda v: e("atk", ATK, 1700 + v) + e("my standby", LP0, 8000 - 320) + "T.pass()\n" + e("not theirs", LP0, 7680), where=MZONE)
one("blood pact: never the last LP", run("Duel.SetLP(0,100)") + NEXT_TURN + e("lp", LP0, 1) + NEXT_TURN + e("still", LP0, 1), [V1], [(OX, [("blood_pact", 2000)])])
one("two blood pacts on two monsters", e("both", LP0, 8000 - 640) + e("each its own ATK", "T.atk(0,V[1])", 2500), [V1, V1], [(OX, [("blood_pact", 800)])])
each("glass_blade", OX, lambda v: e("atk", ATK, 1700 + 17 * v) + "T.pass()\n" + e("did not attack", MINE, 1) + "T.pass()\nT.battle()\n" + e("still there", MINE, 1) + "T.pass()\n" + e("shattered", MINE, 0), where=MZONE)
each("glass_blade", MOKEY, lambda v: "T.pass()\nT.battle()\nT.pass()\n" + e("being attacked is no attack", MINE, 1), [field(1, 73915051)], where=MZONE, note="attacked")
each("soul_price", DIAN, lambda v: SAVE + USE + e("drew", DELTA, v - 1) + e("price", LP0, 9000 - 640 * v), where=HAND)
one("soul price with 1 LP", run("Duel.SetLP(0,1)") + e("1", LP0, 1) + "T.use(V[1])\n" + e("1001 - 1920: never the last", LP0, 1), [V1H], [(DIAN, [("soul_price", 3)])])
one("soul price with an empty Deck", run("Duel.SendtoGrave(Duel.GetFieldGroup(0,LOCATION_DECK,0),REASON_RULE)") + SAVE + USE + e("nothing drawn", DELTA, -1), [V1H], [(DIAN, [("soul_price", 1)])])
each("gambler", OX, lambda v: HEADS + ATTACK_ON_MY_TURN + e("heads", LP1, 8000 - 1700 - 17 * v) + e("over", ATK, 1700), where=MZONE, note="heads")
each("gambler", OX, lambda v: TAILS + ATTACK_ON_MY_TURN + e("tails", LP1, 8000 - 850) + e("over", ATK, 1700), where=MZONE, note="tails")
one("gambler + Double Strike: each attack has its own toss", HEADS + ATTACK_ON_MY_TURN + e("two", LP1, 8000 - 6800), [V1], [(OX, [("gambler", 100), ("double_attack", 1)])])
GALE = run("local g=Effect.GlobalEffect() g:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS) g:SetCode(EVENT_ATTACK_ANNOUNCE) g:SetCountLimit(1) g:SetOperation(function() Duel.NegateAttack() end) Duel.RegisterEffect(g,1)")
one("gambler: a negated attack leaves nothing for the next one", HEADS + NEXT_TURN + GALE + "T.battle()\n" + e("one toss", LP1, 8000 - 3400), [V1], [(OX, [("gambler", 100), ("double_attack", 1)])])
each("double_cast", OOKAZI, lambda v: USE + e("twice", LP1, 6400), where=HAND)
one("Double Cast + Blaze + Leech + Echo + Scorch", USE + e("(800+800)x2 + 300x2", LP1, 8000 - 1600 - 1600 - 600) + e("leech of 1600", LP0, 8800), [V1H], [(OOKAZI, [("double_cast", 1), ("fx_burn", 100), ("fx_leech", 50), ("echo", 1), ("scorch", 300)])])
one("Double Cast: over after the first run", run("Duel.SetLP(0,400) Duel.SetLP(1,900)") + e("400", LP0, 400) + USE, [V1H], [(46918794, [("double_cast", 1)])])
CASES[-1].ends = "win"
one("Double Cast negated", "T.sset(V[1])\n" + NEXT_TURN + "T.use(V[1],%d)\n" % JAMMER + e("nothing", LP1, 8000), [V1H, (1, JAMMER, SZONE, SET), hand(1, MOKEY)], [(OOKAZI, [("double_cast", 1)])])
one("Double Cast draws past the end of the Deck", run("local g=Duel.GetFieldGroup(0,LOCATION_DECK,0) while #g>3 do Duel.SendtoGrave(g:GetFirst(),REASON_RULE) g=Duel.GetFieldGroup(0,LOCATION_DECK,0) end") + e("3 left", N(0, "DECK"), 3) + USE, [V1H], [(POT, [("double_cast", 1)])])
CASES[-1].ends = ""
one("Echo runs every other one once more, itself not", USE + e("two of each", LP1, 8000 - 600) + e("heal", LP0, 9000 + 1600), [V1H], [(DIAN, [("echo", 1), ("scorch", 300), ("blessing", 10)])])
one("Echo + Reuse: back once", USE + e("in hand", "T.n(0,LOCATION_HAND,V[1])", 1) + e("burn", LP1, 7400), [V1H], [(DIAN, [("echo", 1), ("reuse", 1), ("scorch", 300)])])
one("Echo + debuffs: they too", USE + e("both", LP0, 9000 - 600), [V1H], [(DIAN, [("echo", 1), ("backlash", 300)])])
each("overload", DIAN, lambda v: USE + e("one", LP1, 8000 - v), where=HAND)
one("overload with 10 modifiers", USE + e("150 x 10", LP1, 8000 - 1500), [V1H], [(DIAN, [("overload", 150)] + [("mercy", 0)] * 9)])
each("soul_link", OX, lambda v: e("itself", ATK, 1700 + v) + run("local c=T.find(0,LOCATION_HAND,V[2]) Duel.MoveToField(c,0,0,LOCATION_SZONE,POS_FACEUP,true)") + e("and three more", ATK, 1700 + 4 * v), [(0, "v2", HAND, SET)], where=MZONE)
for c in CASES[-2:]:
    c.variants.append((CALL, [("sturdy", 1)] * 3))
one("soul link: Set cards and theirs do not count", e("only itself", ATK, 1800), [V1, (0, "v1", MZONE, SET), (1, "v1", MZONE, ATTACK)], [(OX, [("soul_link", 100)])])
each("snatch", DIAN, lambda v: run("H=T.count(0,LOCATION_HAND)") + USE + e("mine", DELTA, 0) + e("theirs", N(1, "HAND"), 1), [hand(1, MOKEY)] * 2, where=HAND)
one("snatch: empty hand", USE + e("fine", LP0, 9000), [V1H], [(DIAN, [("snatch", 1)] * 2)])
one("snatch: the card goes to its owner's Graveyard", USE + run("Duel.SendtoGrave(T.find(0,LOCATION_HAND,%d),REASON_EFFECT+REASON_DISCARD)" % SKULL) + e("theirs", "T.n(1,LOCATION_GRAVE,%d)" % SKULL, 1), [V1H, hand(1, SKULL)], [(DIAN, [("snatch", 1)])])
THEIR_DRAW = lambda n, k: run("K=T.count(1,LOCATION_HAND)") + "T.pass()\n" + e("draw %d" % n, "T.count(1,LOCATION_HAND)-K", k) + "T.pass()\n"
each("time_skip", DIAN, lambda v: USE + THEIR_DRAW(1, 0) + THEIR_DRAW(2, 1), where=HAND)
one("two time skips: one Draw Phase", USE + USE + THEIR_DRAW(1, 0) + THEIR_DRAW(2, 1), [V1H, V1H], [(DIAN, [("time_skip", 1)])])
one("time skip in their Draw Phase: the next one", run("local x=0 local g=Effect.GlobalEffect() g:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS) g:SetCode(EVENT_DRAW) g:SetOperation(function() x=x+1 if x==1 then Journey.AFTER.time_skip(T.find(0,LOCATION_HAND,V[1]):GetActivateEffect(),0,1) end end) Duel.RegisterEffect(g,0)")
    + THEIR_DRAW(1, 1) + THEIR_DRAW(2, 0) + THEIR_DRAW(3, 1), [V1H], [(DIAN, [("time_skip", 1)])])
each("twin_call", OX, lambda v: SUMMON + e("two", MINE, 2) + e("copy", "T.atk(0,%d)" % OX, 17 * v) + run("Duel.Destroy(T.mon(0,%d),REASON_EFFECT)" % OX) + e("gone", MINE, 1), where=HAND)
each("twin_call", OX, lambda v: SUMMON + e("no room", MINE, 5), [field(0, MOKEY)] * 4, where=HAND, note="full")
one("twin call: strength on the card is not copied", SUMMON + e("40% of the printed 1700", "T.atk(0,%d)" % OX, 680) + e("itself", ATK, 2700), [V1H], [(OX, [("twin_call", 40), ("power", 1000)])])
one("twin call: a Special Summon makes no copy", run(SS) + e("one", MINE, 1), [V1H], [(OX, [("twin_call", 40)])])
each("effortless", SKULL, lambda v: SUMMON + e("no Tribute", MINE, 1) + e("atk", ATK, 25 * v), where=HAND)
each("effortless", SKULL, lambda v: SUMMON + e("a real Tribute Summon stays possible", ATK, 2500), [field(0, MOKEY)], where=HAND, note="with a Tribute there")
one("effortless + power", SUMMON + e("60% of 3500", ATK, 2100), [V1H], [(SKULL, [("effortless", 60), ("power", 1000)])])
each("phoenix", OX, lambda v: DESTROY_MINE + "T.pass()\n" + e("not in their turn", MINE, 0) + "T.pass()\n" + e("back", ATK, 1700 + v) + DESTROY_MINE + NEXT_TURN + e("once", MINE, 0), where=MZONE)
each("phoenix", OX, lambda v: "T.pass()\n" + DESTROY_MINE + "T.pass()\n" + e("in the very next turn", ATK, 1700 + v), where=MZONE, note="their turn")
one("phoenix: not the card itself any more", DESTROY_MINE + run("Duel.SendtoHand(T.find(0,LOCATION_GRAVE,V[1]),nil,REASON_EFFECT)") + NEXT_TURN * 2 + run("Duel.SendtoGrave(T.find(0,LOCATION_HAND,V[1]),REASON_EFFECT+REASON_DISCARD)") + NEXT_TURN * 2 + e("stays there", MINE, 0), [V1], [(OX, [("phoenix", 300)])])
one("phoenix: no zone free, and it is not used up", DESTROY_MINE + run("for i=1,5 do T.field(0,%d) end" % MOKEY) + NEXT_TURN + e("no room", "T.n(0,LOCATION_GRAVE,V[1])", 1) + run("Duel.Destroy(Duel.GetFieldGroup(0,LOCATION_MZONE,0),REASON_EFFECT)") + run("Duel.SpecialSummon(T.find(0,LOCATION_GRAVE,V[1]),0,0,0,false,false,POS_FACEUP_ATTACK)") + DESTROY_MINE + NEXT_TURN + e("back", MINE, 1),
    [V1], [(OX, [("phoenix", 300)])])
one("phoenix stolen: back to its owner", LOSE + run("Duel.Destroy(T.mon(1,V[1]),REASON_EFFECT)") + NEXT_TURN + e("mine", ATK, 2000) + e("not theirs", THEIRS, 0), [V1], [(OX, [("phoenix", 300)])])
one("phoenix + offering, legacy: all of it, each time", SAVE + DESTROY_MINE + e("drew", DELTA, 1) + NEXT_TURN + SAVE + DESTROY_MINE + e("again", DELTA, 1), [V1], [(OX, [("phoenix", 300), ("legacy", 1)])])

if __name__ == "__main__":
    wanted = sys.argv[1:]
    cases = [c for c in CASES if not wanted or any(w in c.name for w in wanted)]
    sys.exit(1 if report(run_cases(cases)) else 0)
