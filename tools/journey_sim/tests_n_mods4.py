"""The 50 modifiers of v2.8.0 (engine/journey/journey_mods2.lua): the text of every one, at its lowest and highest level, and odd cases.

  python tools/journey_sim/tests_n_mods4.py [part of a name ...]
"""
import sys

import tests_n_mods1 as first
from journey_sim import Case, run_cases, report, DECK, HAND, MZONE, SZONE, GRAVE, EXTRA, ATTACK, DEFENSE, SET
from tests_mods import (OX, ELF, SKULL, MOKEY, GEMINI, DIAN, JAR, CALL, MOUNTAIN, PENDANT, HANE, POLY, SWORDSMAN, MANIPULATOR, MASAKI,
                        RELINQUISHED, ILLUSION, MAGICIAN, ASURA, field, hand, grave, e, MY, ATK, LP0, LP1, N, SAVE, DELTA, DESTROY_MINE,
                        ATTACK_ON_MY_TURN, OPPONENT_ATTACKS, NEXT_TURN, FLIP, FUSION, RITUAL, USE)
from tests_n_mods1 import run, MST, V1, V1H, MINE, THEIRS, SAKURETSU
from tests_n_mods2 import SUMMON, SS, DARKHOLE, TRIB, SD
from tests_n_mods3 import GROWN, TOLD, HEADS, TAILS

CASES = first.CASES = []
each, one, spell = first.each, first.one, first.spell
STEAL = run("Duel.GetControl(T.mon(1,V[1]),0)")
LOSE = run("Duel.GetControl(T.mon(0,V[1]),1)")
GOAT = 73915051
DEAD = "T.n(%d,LOCATION_GRAVE,%s)"
DIE = lambda n: run("Duel.TossDice=function(p,k) return %d end" % n)
STONE = "T.mon(%d,%d):IsHasEffect(EFFECT_CANNOT_ATTACK) and 1 or 0"

DRIVER_STAYS = run("local d=Duel.GetMatchingGroup(function(c) return c:GetOriginalCode()==999999999 end,0,0xff,0xff,nil):GetFirst() local x=Effect.CreateEffect(d) x:SetType(EFFECT_TYPE_SINGLE) x:SetProperty(EFFECT_FLAG_CANNOT_DISABLE) x:SetCode(EFFECT_CANNOT_TO_HAND) d:RegisterEffect(x)")

# ---------------------------------------------------------------- ATK
each("momentum", OX, lambda v: NEXT_TURN + "T.battle()\n" + e("first", ATK, 1700 + v) + NEXT_TURN + e("kept into the next turn", ATK, 1700 + v) + "T.battle()\n" + e("second", ATK, 1700 + 2 * v) + NEXT_TURN + NEXT_TURN + e("missed one", ATK, 1700), where=MZONE, lp=(8000, 100000))
each("momentum", OX, lambda v: NEXT_TURN + "T.battle()\n" + run("Duel.SendtoHand(T.mon(0,V[1]),nil,REASON_EFFECT)") + "T.summon(V[1])\n" + e("left the field", ATK, 1700), where=MZONE, note="left", lp=(8000, 100000))
each("rainbow", OX, lambda v: e("EARTH only", ATK, 1700 + v) + run("T.field(0,%d)" % MOKEY) + e("LIGHT", ATK, 1700 + 2 * v) + run("T.field(1,%d)" % MOKEY) + e("the same again", ATK, 1700 + 2 * v) + run("T.field(1,%d)" % SKULL) + e("theirs count", ATK, 1700 + 3 * v), where=MZONE)
each("rainbow", OX, lambda v: e("a Set one does not", ATK, 1700 + v), [field(1, SKULL, SET)], where=MZONE, note="Set")
each("swarm", OX, lambda v: e("deck, hand, field, graveyard", ATK, 1700 + 4 * v) + run("T.hand(0,%d)" % OX) + e("counted once", ATK, 1700 + 4 * v), [field(0, OX), hand(0, OX), grave(0, OX), (0, OX, DECK, SET), field(1, OX), hand(1, OX)], where=MZONE, decks=[[MOKEY] * 20, [MOKEY] * 20])
each("swarm", OX, lambda v: e("the only one", ATK, 1700), [field(1, OX)], where=MZONE, note="alone", decks=[[MOKEY] * 20, [MOKEY] * 20])
each("legend", GEMINI, lambda v: e("itself", ATK, 1900 + v), where=MZONE)
one("legend with three more", e("4 of them", ATK, 1900 + 600), [V1], [(GEMINI, [("legend", 150), ("pierce", 1), ("scout", 1), ("legacy", 1)])])
each("aging", OX, lambda v: NEXT_TURN + "T.summon(V[1])\n" + e("two of my turns", ATK, 1700 + 2 * v) + NEXT_TURN + e("not on the field", ATK, 1700 + 2 * v), where=HAND)
each("aging", OX, lambda v: NEXT_TURN * 4 + "T.summon(V[1])\n" + e("five of my turns", ATK, 1700 + 5 * v), where=HAND, note="five turns")
each("hibernate", OX, lambda v: "T.pass()\n" + "T.pass()\n" + "T.flip(V[1])\n" + e("both turns: atk", ATK, 1700 + 2 * v) + e("def", "T.def(0,V[1])", 1000 + 2 * v) + NEXT_TURN + e("no more face-up", ATK, 1700 + 2 * v), [(0, "v1", MZONE, SET)])
each("lucky_die", OX, lambda v: DIE(4) + ATTACK_ON_MY_TURN + e("damage", LP1, 8000 - (1700 + 4 * v)) + e("over", ATK, 1700), where=MZONE)
each("lucky_die", MOKEY, lambda v: DIE(6) + OPPONENT_ATTACKS + e("not when attacked", LP0, 8000 - 1400), [field(1, OX)], where=MZONE, note="attacked")
each("overheat", OX, lambda v: NEXT_TURN + "T.battle()\n" + e("three attacks", LP1, 100000 - 1700 - 17 * v - (17 * v - 17 * v * (100 - v) // 100)) + NEXT_TURN + e("cooled down", ATK, 1700), where=MZONE, lp=(8000, 100000))
each("overheat", OX, lambda v: NEXT_TURN + "T.battle()\n" + e("two monsters", THEIRS, 0), [field(1, MOKEY), field(1, MOKEY)], where=MZONE, note="monsters")
each("evolve", OX, lambda v: SUMMON + NEXT_TURN * (v - 1) + e("not yet", ATK, 1700) + NEXT_TURN + e("doubled", ATK, 3400) + NEXT_TURN * 2 + e("once", ATK, 3400), where=HAND)
each("evolve", OX, lambda v: NEXT_TURN * v + run("Duel.SendtoHand(T.mon(0,V[1]),nil,REASON_EFFECT)") + "T.summon(V[1])\n" + e("starts again", ATK, 1700) + NEXT_TURN * v + e("doubled again", ATK, 3400), where=MZONE, note="again")
each("corpse_eater", OX, lambda v: "T.summon(V[1])\n" + e("2500", ATK, 1700 + 25 * v) + e("banished", N(1, "REMOVED"), 1) + e("mine stays", DEAD % (0, GEMINI), 1), [grave(1, SKULL), grave(0, GEMINI)], where=HAND)
each("corpse_eater", MAGICIAN, lambda v: FLIP + e("nothing there", ATK, 300), where=HAND, note="empty graveyards")
each("corpse_eater", OX, lambda v: run(SS) + e("special, my own", ATK, 1700 + 19 * v), [grave(0, GEMINI)], where=HAND, note="special")
each("corpse_eater", OX, lambda v: run("local tc=T.mon(1,%d) local x=Effect.CreateEffect(tc) x:SetType(EFFECT_TYPE_SINGLE) x:SetCode(EFFECT_UPDATE_ATTACK) x:SetValue(1000) tc:RegisterEffect(x) Duel.AdjustInstantly() Duel.Destroy(tc,REASON_EFFECT)" % GEMINI) + "T.summon(V[1])\n" + e("the last ATK it had", ATK, 1700 + 29 * v), [field(1, GEMINI)], where=HAND, note="last ATK")
each("cannibal", SKULL, lambda v: NEXT_TURN + e("ate the Ox", ATK, 2500 + 17 * v) + e("alone", MINE, 1) + NEXT_TURN + e("nothing left", ATK, 2500 + 17 * v), [field(0, OX)], where=MZONE)
each("cannibal", SKULL, lambda v: NEXT_TURN + e("a Set one: its printed ATK", ATK, 2500 + 8 * v), [field(0, ELF, SET)], where=MZONE, note="Set")
each("cannibal", OX, lambda v: NEXT_TURN + e("the stronger one is safe", MINE, 2) + e("ATK", ATK, 1700), [field(0, SKULL)], where=MZONE, note="stronger")
one("two cannibals: the stronger one eats", NEXT_TURN + e("one left", MINE, 1) + e("the Skull", "T.atk(0,V[1])", 2500 + 1700), [(0, "v1", MZONE, ATTACK), (0, "v2", MZONE, ATTACK)], [(SKULL, [("cannibal", 100)]), (OX, [("cannibal", 100)])])
each("fusion_legacy", SWORDSMAN, lambda v: "T.use(%d)\n" % POLY + e("share of 2000", ATK, 1800 + 20 * v), FUSION + [(0, "v1", EXTRA, SET)])
each("survivor", OX, lambda v: GROWN + ATTACK_ON_MY_TURN + e("atk", ATK, 1700 + v) + e("def", "T.def(0,V[1])", 1000 + v) + e("told", "GA>=%d and 1 or 0" % v, 1), [field(1, MOKEY)], where=MZONE)
each("survivor", OX, lambda v: GROWN + ATTACK_ON_MY_TURN + e("direct attack is no battle", ATK, 1700), where=MZONE, note="direct")
each("survivor", MOKEY, lambda v: GROWN + OPPONENT_ATTACKS + e("it fell", "GA", 0), [field(1, OX)], where=MZONE, note="fell")
each("mentor", OX, lambda v: GROWN + ATTACK_ON_MY_TURN + e("told", "GA", v) + e("in the Deck", "Duel.GetMatchingGroupCount(function(c) return c:GetOriginalCode()==%d end,0,LOCATION_DECK,0,nil)>0 and 1 or 0" % GEMINI, 1), [field(1, MOKEY)], where=MZONE, decks=[[GEMINI] * 20, [MOKEY] * 20])
each("spirit_gift", ASURA, lambda v: GROWN + "T.summon(V[1])\nT.pass()\n" + e("back", "T.n(0,LOCATION_HAND,V[1])", 1) + e("told", "GA", v) + run("Duel.SpecialSummon(T.find(0,LOCATION_HAND,%d),0,0,0,false,false,POS_FACEUP_ATTACK)" % OX) + e("the Ox learnt", "T.atk(0,%d)" % OX, 1700 + v), [hand(0, OX)], where=HAND, decks=[[DIAN] * 20, [MOKEY] * 20])

# ---------------------------------------------------------------- battle
each("mirage", MOKEY, lambda v: HEADS + OPPONENT_ATTACKS + e("negated", MINE, 1) + e("lp", LP0, 8000), [field(1, OX)], where=MZONE)
each("mirage", MOKEY, lambda v: TAILS + OPPONENT_ATTACKS + e("tails", MINE, 0) + e("lp", LP0, 6600), [field(1, OX)], where=MZONE, note="tails")
each("aftershock", OX, lambda v: ATTACK_ON_MY_TURN + e("now", LP1, 6300) + "T.pass()\n" + e("not in their turn", LP1, 6300) + "T.pass()\n" + e("again", LP1, 6300 - 17 * v) + NEXT_TURN + e("once", LP1, 6300 - 17 * v), where=MZONE)
each("aftershock", GEMINI, lambda v: OPPONENT_ATTACKS + e("as defender", LP1, 8000 - 200) + "T.pass()\n" + e("my next turn", LP1, 7800 - 2 * v), [field(1, OX)], where=MZONE, note="attacked")
each("petrify", ELF, lambda v: OPPONENT_ATTACKS + e("stone", STONE % (1, OX), 1) + NEXT_TURN + "T.battle()\n" + e("lp", LP0, 8000) + e("cannot attack", STONE % (1, OX), 1) + NEXT_TURN + e("free", STONE % (1, OX), 0), [field(1, OX), (0, "v1", MZONE, DEFENSE)], note="wall")
each("petrify", OX, lambda v: ATTACK_ON_MY_TURN + "T.pass()\n" + e("their next turn", STONE % (1, ELF), 1) + "T.pass()\n" + e("over", STONE % (1, ELF), 0), [field(1, ELF, DEFENSE)], where=MZONE, note="attacker")
each("curse_touch", MOKEY, lambda v: OPPONENT_ATTACKS + e("weaker", "T.atk(1,%d)" % OX, 1700 - 17 * v) + NEXT_TURN * 2 + e("for good", "T.atk(1,%d)" % OX, 1700 - 17 * v), [field(1, OX)], where=MZONE)
each("curse_touch", OX, lambda v: ATTACK_ON_MY_TURN + e("both fell", THEIRS, 0), [field(1, OX)], where=MZONE, note="both destroyed")
each("flip_curse", MAGICIAN, lambda v: "T.mset(V[1])\nT.pass()\nT.battle()\n" + e("0 ATK", "T.atk(1,%d)" % OX, 0) + e("alive", MINE, 1) + e("they take 400", LP1, 7600) + "T.pass()\n" + e("back", "T.atk(1,%d)" % OX, 1700), [field(1, OX)], where=HAND)
each("flip_curse", MAGICIAN, lambda v: FLIP + e("by hand", "T.atk(1,%d)" % OX, 1700), [field(1, OX)], where=HAND, note="by hand")
each("taunt", ELF, lambda v: OPPONENT_ATTACKS + e("the wall was attacked", LP1, 7700) + e("the weak one lives", "T.n(0,LOCATION_MZONE,%d)" % MOKEY, 1), [field(0, MOKEY), field(1, OX), (0, "v1", MZONE, DEFENSE)])
one("taunt: two of them, both can be attacked", "T.pass()\n" + e("two targets", "#(select(1,T.mon(1,%d):GetAttackableTarget()))" % OX, 2), [V1, V1, field(0, MOKEY), field(1, OX)], [(OX, [("taunt", 1)])])
one("taunt Set: calls nobody", "T.pass()\n" + e("both", "#(select(1,T.mon(1,%d):GetAttackableTarget()))" % OX, 2), [(0, "v1", MZONE, SET), field(0, MOKEY), field(1, OX)], [(OX, [("taunt", 1)])])
one("taunt + stealth: no lock", "T.pass()\n" + e("the other one", "#(select(1,T.mon(1,%d):GetAttackableTarget()))" % OX, 1), [V1, field(0, MOKEY), field(1, OX)], [(OX, [("taunt", 1), ("stealth", 1)])])
one("taunt on both sides", NEXT_TURN + e("mine", "#(select(1,T.mon(0,V[1]):GetAttackableTarget()))", 1), [V1, field(0, MOKEY), (1, "v2", MZONE, ATTACK), field(1, MOKEY)], [(OX, [("taunt", 1)]), (GEMINI, [("taunt", 1)])])
SAK_OK = "T.find(1,LOCATION_SZONE,%d):GetActivateEffect():IsActivatable(1) and 1 or 0" % SAKURETSU
WATCHED = run("SA=-1 local g=Effect.GlobalEffect() g:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS) g:SetCode(EVENT_ATTACK_ANNOUNCE) g:SetOperation(function() SA=Duel.IsPlayerCanActivate and 0 or 0 "
              "local te=T.find(1,LOCATION_SZONE,%d):GetActivateEffect() SA=Duel.IsPlayerAffectedByEffect(1,EFFECT_CANNOT_ACTIVATE) and 1 or 0 end) Duel.RegisterEffect(g,0)" % SAKURETSU)
each("silent_strike", OX, lambda v: WATCHED + ATTACK_ON_MY_TURN + e("they are silent", "SA", 1) + e("hit", LP1, 6300) + e("over", "Duel.IsPlayerAffectedByEffect(1,EFFECT_CANNOT_ACTIVATE) and 1 or 0", 0), [(1, SAKURETSU, SZONE, SET)], where=MZONE)
each("guardian", OX, lambda v: OPPONENT_ATTACKS + e("one of mine left", MINE, 1) + e("in the graveyard", N(0, "GRAVE"), 1), [field(0, OX), field(1, GEMINI)], where=MZONE)
one("guardian: the weak one is saved", "T.pass()\nT.battle()\n" + e("saved", "T.n(0,LOCATION_MZONE,%d)" % MOKEY, 1) + e("in its place", DEAD % (0, "V[1]"), 1) + e("damage stays", LP0, 8000 - 1600), [field(0, MOKEY), V1, field(1, GEMINI)], [(SKULL, [("guardian", 1)])])
one("guardian: not for itself, not for effects", run("Duel.Destroy(T.mon(0,%d),REASON_EFFECT)" % MOKEY) + e("still there", MINE, 1), [V1, field(0, MOKEY)], [(SKULL, [("guardian", 1)])])
one("guardian x2: only one goes", "T.pass()\nT.battle()\n" + e("two left", MINE, 2), [field(0, MOKEY), V1, V1, field(1, GEMINI)], [(SKULL, [("guardian", 1)])])
each("possess", MOKEY, lambda v: OPPONENT_ATTACKS + e("mine now", "T.n(0,LOCATION_MZONE,%d)" % OX, 1) + "T.pass()\n" + e("in my turn", "T.n(0,LOCATION_MZONE,%d)" % OX, 1) + "T.pass()\n" + e("back", "T.n(1,LOCATION_MZONE,%d)" % OX, 1), [field(1, OX)], where=MZONE)
each("possess", MOKEY, lambda v: ATTACK_ON_MY_TURN + e("both fell or it was no fight", MINE, 0), [field(1, MOKEY)], where=MZONE, note="both destroyed")
each("kin_call", OX, lambda v: OPPONENT_ATTACKS + e("a Beast-Warrior of a lower Level", "T.n(0,LOCATION_MZONE,%d)" % 95841282, 1) + e("in defense", "T.mon(0,%d):IsDefensePos() and 1 or 0" % 95841282, 1), [field(1, SKULL)], where=MZONE, decks=[[95841282, OX] * 10, [MOKEY] * 20])
each("kin_call", OX, lambda v: DESTROY_MINE + e("not by an effect", MINE, 0), where=MZONE, note="effect", decks=[[95841282, OX] * 10, [MOKEY] * 20])
each("reborn_deck", OX, lambda v: run("D=T.count(0,LOCATION_DECK)") + DESTROY_MINE + e("in the Deck", "T.count(0,LOCATION_DECK)-D", 1) + e("not in the GY", N(0, "GRAVE"), 0) + run("Duel.SpecialSummon(T.find(0,LOCATION_DECK,V[1]),0,0,0,false,false,POS_FACEUP_ATTACK)") + e("stronger", ATK, 1700 + v), where=MZONE)
each("reborn_deck", OX, lambda v: run("Duel.SendtoGrave(T.find(0,LOCATION_HAND,V[1]),REASON_EFFECT+REASON_DISCARD)") + e("only from the field", N(0, "GRAVE"), 1), where=HAND, note="discarded")

# ---------------------------------------------------------------- summons
each("double_tribute", OX, lambda v: "T.summon(%d)\n" % 46986414 + e("Dark Magician for one", "T.atk(0,%d)" % 46986414, 2500), [hand(0, 46986414)], where=MZONE)
each("wanted", OX, lambda v: "T.summon(V[1])\n" + SAVE + run("Duel.Destroy(T.mon(1,%d),REASON_EFFECT)" % OX) + e("not the marked one", DELTA, 0) + run("Duel.SendtoHand(T.mon(1,%d),nil,REASON_EFFECT)" % SKULL) + e("paid", DELTA, v), [field(1, SKULL), field(1, OX)], where=HAND)
each("wanted", OX, lambda v: "T.summon(V[1])\n" + e("nobody to mark", MINE, 1), where=HAND, note="empty field")
each("dread_lord", SKULL, lambda v: "T.summon(V[1])\n" + e("weaker", "T.atk(1,%d)" % OX, max(0, 1700 - v)) + e("mine not", "T.atk(0,V[1])", 2500), [field(0, MOKEY), field(1, OX)], where=HAND)
each("flip_call", MAGICIAN, lambda v: FLIP + e("another one, Set", "Duel.GetMatchingGroupCount(Card.IsFacedown,0,LOCATION_MZONE,0,nil)", 1), where=HAND, decks=[[MAGICIAN] * 20, [MOKEY] * 20])
each("flip_call", MAGICIAN, lambda v: FLIP + e("none in the Deck", MINE, 1), where=HAND, note="none")
each("unfuse", SWORDSMAN, lambda v: "T.use(%d)\n" % POLY + DESTROY_MINE + e("back", MINE, min(v, 2)), FUSION + [(0, "v1", EXTRA, SET)])
each("unfuse", SWORDSMAN, lambda v: "T.use(%d)\n" % POLY + run("Duel.SendtoHand(T.find(0,LOCATION_GRAVE,%d),nil,REASON_EFFECT)" % MASAKI) + DESTROY_MINE + e("only who is there", MINE, 1), FUSION + [(0, "v1", EXTRA, SET)], note="one gone")
each("ritual_echo", RELINQUISHED, lambda v: "T.use(%d)\n" % ILLUSION + e("back in hand", "T.n(0,LOCATION_HAND,%d)" % ILLUSION, 1), RITUAL, where=HAND)
each("spirit_tide", ASURA, lambda v: "T.summon(V[1])\nT.pass()\n" + e("bounced", THEIRS, 0) + e("in their hand", "T.n(1,LOCATION_HAND,%d)" % OX, 1), [field(1, OX)], where=HAND)

# ---------------------------------------------------------------- after a card resolves
spell("storm", lambda v: e("one", LP1, 8000 - v))
spell("storm", lambda v: e("three", LP1, 8000 - 3 * v), [hand(0, DIAN), hand(0, DIAN)], lua="T.use(%d)\n" % DIAN * 2 + USE, note="third of the turn")
spell("storm", lambda v: e("another turn", LP1, 8000 - v), [hand(0, DIAN)], lua="T.use(%d)\n" % DIAN + NEXT_TURN + USE, note="new turn")
spell("grave_theft", lambda v: e("in my hand", "T.n(0,LOCATION_HAND,%d)" % POLY, 1) + e("not a monster", N(1, "GRAVE"), 1), [grave(1, POLY), grave(1, OX)])
spell("grave_theft", lambda v: e("nothing", N(1, "GRAVE"), 1), [grave(1, OX)], note="no Spell")
spell("flock", lambda v: e("goats", "T.n(0,LOCATION_MZONE,73915052)+T.n(0,LOCATION_MZONE,73915053)+T.n(0,LOCATION_MZONE,73915054)", v) + e("in defense", "Duel.GetMatchingGroupCount(Card.IsDefensePos,0,LOCATION_MZONE,0,nil)", v))
spell("flock", lambda v: e("one zone", MINE, 5), [field(0, MOKEY)] * 4, note="one zone")
spell("drop_in", lambda v: e("landed", "T.n(0,LOCATION_MZONE,%d)" % OX, 1) + e("not the Skull", "T.n(0,LOCATION_HAND,%d)" % SKULL, 1), [hand(0, OX), hand(0, SKULL)])
spell("sanctuary", lambda v: "T.pass()\nT.battle()\n" + e("no damage", LP0, 9000) + NEXT_TURN + "T.battle()\n" + e("over", LP0, 7300), [field(1, OX)])
spell("swap_atk", lambda v: e("mine", "T.atk(0,%d)" % MOKEY, 2500) + e("theirs", "T.atk(1,%d)" % SKULL, 300) + "T.pass()\n" + e("over", "T.atk(1,%d)" % SKULL, 2500), [field(0, MOKEY), field(0, OX), field(1, SKULL), field(1, ELF)])
spell("swap_atk", lambda v: e("would not help", "T.atk(0,%d)" % SKULL, 2500), [field(0, SKULL), field(1, OX)], note="no help")
spell("omen", lambda v: "T.pass()\nT.pass()\n" + e("their first turn", LP1, 8000) + "T.pass()\n" + "T.pass()\n" + e("their second", LP1, 8000 - 80 * v) + NEXT_TURN * 2 + e("once", LP1, 8000 - 80 * v))
one("null ward: their next one, once", USE + "T.pass()\nT.use(%d)\n" % DIAN + e("negated", LP1, 8000) + "T.use(%d)\n" % DIAN + e("the second works", LP1, 9000), [V1H, hand(1, DIAN), hand(1, DIAN)], [(DIAN, [("null_ward", 1)])])
one("null ward x2 wait in line", USE + USE + "T.pass()\n" + "T.use(%d)\n" % DIAN * 3 + e("two negated", LP1, 9000), [V1H, V1H, hand(1, DIAN), hand(1, DIAN), hand(1, DIAN)], [(DIAN, [("null_ward", 1)])])
one("null ward: my own cards work", USE + "T.use(%d)\n" % DIAN + e("both of mine", LP0, 10000), [V1H, hand(0, DIAN)], [(DIAN, [("null_ward", 1)])])
one("null ward on both sides", USE + "T.pass()\nT.use(V[2])\n" + e("theirs negated, so no ward", LP1, 8000) + "T.pass()\nT.use(%d)\n" % DIAN + e("mine works", LP0, 10000), [V1H, hand(0, DIAN), (1, "v2", HAND, SET)], [(DIAN, [("null_ward", 1)]), (DIAN, [("null_ward", 1)])])
spell("return_exile", lambda v: e("back", "T.n(0,LOCATION_HAND,%d)" % OX, 1), [(0, OX, 0x20, ATTACK)], lua=DRIVER_STAYS + USE)
spell("return_exile", lambda v: e("nothing", N(0, "HAND"), 0), lua=run("Duel.SendtoDeck(Duel.GetFieldGroup(0,LOCATION_HAND,0):Filter(function(c) return c~=T.find(0,LOCATION_HAND,V[1]) end,nil),nil,0,REASON_RULE)") + DRIVER_STAYS + USE, note="none")
GOLD = run("GD=0 local old=Debug.Message Debug.Message=function(s) local n=tostring(s):match('^JOURNEY_GOLD (%-?%d+)') if n then GD=GD+tonumber(n) end old(s) end")
spell("alchemy", lambda v: e("gold", "GD", v), lua=GOLD + USE)
one("alchemy: three times for each card", GOLD + (USE + run("Duel.SendtoHand(T.find(0,LOCATION_GRAVE,V[1]),0,REASON_EFFECT)")) * 5 + e("36", "GD", 36), [V1H], [(DIAN, [("alchemy", 12)])])
one("alchemy of the enemy pays nobody", GOLD + "T.pass()\nT.use(V[1])\n" + e("none", "GD", 0), [(1, "v1", HAND, SET)], [(DIAN, [("alchemy", 12)])])
spell("mulligan", lambda v: e("3 + v", N(0, "HAND"), 3 + v) + e("the old ones are gone", "T.n(0,LOCATION_HAND,%d)" % OX, 0), [hand(0, OX)] * 3, lua=run("Duel.SendtoDeck(Duel.GetFieldGroup(0,LOCATION_HAND,0):Filter(function(c) return c:GetOriginalCode()~=%d and c~=T.find(0,LOCATION_HAND,V[1]) end,nil),nil,0,REASON_RULE)" % OX) + USE)
spell("propagate", lambda v: e("not yet", N(0, "SZONE"), 0) + NEXT_TURN + e("a Set copy", N(0, "SZONE", DIAN), 1) + e("without modifiers", "T.find(0,LOCATION_SZONE,%d):GetOriginalCode()" % DIAN, DIAN))

# ---------------------------------------------------------------- Equip, Continuous, Field
each("soul_blade", PENDANT, lambda v: USE + e("share of 2500", "T.atk(0,%d)" % OX, 1700 + 500 + 25 * v) + run("Duel.Destroy(T.mon(1,%d),REASON_EFFECT)" % SKULL) + e("nobody", "T.atk(0,%d)" % OX, 2200), [field(0, OX), field(1, SKULL)], where=HAND)
each("reflect", PENDANT, lambda v: USE + "T.pass()\nT.battle()\n" + e("they take it, and 500 of the Pendant", LP1, 8000 - 1700 - 500) + e("not me", LP0, 8000), [field(0, MOKEY), field(1, SKULL)], where=HAND)
each("barricade", CALL, lambda v: "T.pass()\n" + "T.battle()\n" + e("only v attacks", LP0, 100000 - 1700 * v), [field(1, OX)] * 3, where=SZONE, lp=(100000, 8000))
each("barricade", CALL, lambda v: NEXT_TURN + "T.battle()\n" + e("mine are free", LP1, 100000 - 1700 * 3), [field(0, OX)] * 3, where=SZONE, note="mine", lp=(8000, 100000))
each("relief", CALL, lambda v: run("Duel.Destroy(T.mon(0,%d),REASON_EFFECT)" % MOKEY) + e("the Ox came", "T.n(0,LOCATION_MZONE,%d)" % OX, 1) + run("Duel.Destroy(T.mon(0,%d),REASON_EFFECT)" % OX) + e("once per turn", MINE, 0) + "T.pass()\n", [field(0, MOKEY), hand(0, OX), hand(0, OX)], where=SZONE)
each("relief", CALL, lambda v: run("Duel.Destroy(T.mon(1,%d),REASON_EFFECT)" % MOKEY) + e("theirs", MINE, 0), [field(1, MOKEY), hand(0, OX)], where=SZONE, note="theirs")
each("collapse", CALL, lambda v: run("Duel.SendtoHand(T.find(0,LOCATION_SZONE,V[1]),nil,REASON_EFFECT)") + e("one of two", N(1, "MZONE"), 1), [field(1, OX), field(1, OX)], where=SZONE)

# ---------------------------------------------------------------- odd
one("reborn deck + phoenix: one place only", DESTROY_MINE + NEXT_TURN + e("cards of it", "Duel.GetMatchingGroupCount(function(c) return c:GetOriginalCode()==V[1] end,0,0xff,0,nil)", 1), [V1], [(OX, [("reborn_deck", 400), ("phoenix", 300)])])
one("cannibal of a huge monster stays in range", NEXT_TURN + e("atk", "T.atk(0,V[1])>=1000000000 and 1 or 0", 0), [V1, (0, "v2", MZONE, ATTACK)], [(OX, [("cannibal", 160)]), (OX, [("power", 499990000)])])
one("overheat + double attack: three", NEXT_TURN + "T.battle()\n" + e("three", LP1, 100000 - 1700 - 850 - 425), [V1], [(OX, [("overheat", 50), ("double_attack", 1)])], lp=(8000, 100000))
one("taunt + Skill Drain: no lock", run("T.st(1,%d,POS_FACEUP)" % SD) + "T.pass()\n" + e("both", "#(select(1,T.mon(1,%d):GetAttackableTarget()))" % OX, 2), [V1, field(0, MOKEY), field(1, OX)], [(97017120, [("taunt", 1)])])

if __name__ == "__main__":
    wanted = sys.argv[1:]
    cases = [c for c in CASES if not wanted or any(w in c.name for w in wanted)]
    sys.exit(1 if report(run_cases(cases)) else 0)
