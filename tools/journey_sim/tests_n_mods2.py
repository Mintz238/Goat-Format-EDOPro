"""Modifiers 71-141 of modifiers.json (Sunder ... Timid): the text of every one, at its lowest and highest level, and the odd cases.

  python tools/journey_sim/tests_n_mods2.py [part of a name ...]
"""
import sys

import tests_n_mods1 as one_to_70
from journey_sim import Case, run_cases, report, DECK, HAND, MZONE, SZONE, GRAVE, EXTRA, ATTACK, DEFENSE, SET
from tests_mods import (OX, ELF, SKULL, MOKEY, GEMINI, ANGEL, DIAN, JAR, CALL, MOUNTAIN, PENDANT, HANE, POLY, SWORDSMAN, MANIPULATOR, MASAKI,
                        RELINQUISHED, ILLUSION, MAGICIAN, ASURA, field, hand, grave, e, MY, ATK, LP0, LP1, N, SAVE, DELTA, DESTROY_MINE,
                        ATTACK_ON_MY_TURN, OPPONENT_ATTACKS, NEXT_TURN, FLIP, FUSION, RITUAL, USE)
from tests_n_mods1 import heal, run, battle, MST, SAKURETSU, V1, V1H, V2H, USE2, MINE, THEIRS, JAMMER, HIT_ST

CASES = one_to_70.CASES = []  # `each`, `one` and `spell` of the first part add to this list from here on
each, one, spell = one_to_70.each, one_to_70.one, one_to_70.spell
SUMMON = "T.summon(V[1])\n"
STHEIRS = N(1, "SZONE")
SS = "Duel.SpecialSummon(T.find(0,LOCATION_HAND,V[1]),0,0,0,false,false,POS_FACEUP_ATTACK)"

# ---------------------------------------------------------------- 71 sunder
each("sunder", OX, lambda v: ATTACK_ON_MY_TURN + e("one of two", STHEIRS, 1), [(1, DIAN, SZONE, SET), (1, CALL, SZONE, ATTACK)], where=MZONE)
each("sunder", OX, lambda v: OPPONENT_ATTACKS + e("as defender", STHEIRS, 0) + e("damage", LP1, 6600), [(1, DIAN, SZONE, SET), field(1, MOKEY)], where=MZONE, note="attacked")
each("sunder", OX, lambda v: ATTACK_ON_MY_TURN + e("no damage, no effect", STHEIRS, 1), [(1, DIAN, SZONE, SET), field(1, MOKEY, DEFENSE)], where=MZONE, note="no damage")
each("sunder", OX, lambda v: ATTACK_ON_MY_TURN + e("nothing there", LP1, 6300), where=MZONE, note="empty")
one("sunder twice", ATTACK_ON_MY_TURN + e("two gone", STHEIRS, 1), [V1] + [(1, DIAN, SZONE, SET)] * 3, [(OX, [("sunder", 1)] * 2)])
# ---------------------------------------------------------------- 72 flank
each("flank", OX, lambda v: ATTACK_ON_MY_TURN + e("one monster: no", LP1, 6600) + e("destroyed", THEIRS, 0), [field(1, MOKEY)], where=MZONE, note="one")
each("flank", OX, lambda v: ATTACK_ON_MY_TURN + e("all of it", LP1, 6300) + e("untouched", THEIRS, 2), [field(1, MOKEY), field(1, MOKEY, SET)], where=MZONE, note="one is Set")
# ---------------------------------------------------------------- 73 overrun
each("overrun", OX, lambda v: ATTACK_ON_MY_TURN + e("all three", THEIRS, 0) + e("damage", LP1, 8000 - 3 * 1400), [field(1, MOKEY)] * 3, where=MZONE)
each("overrun", OX, lambda v: ATTACK_ON_MY_TURN + e("one direct attack", LP1, 6300), where=MZONE, note="empty field")
one("overrun + double strike", ATTACK_ON_MY_TURN + e("both", THEIRS, 0) + e("damage", LP1, 8000 - 2 * 1400), [V1] + [field(1, MOKEY)] * 2, [(OX, [("overrun", 1), ("double_attack", 1)])])
one("overrun + double strike, empty field", ATTACK_ON_MY_TURN + e("twice", LP1, 4600), [V1], [(OX, [("overrun", 1), ("double_attack", 1)])])
one("overrun + double strike, one monster", ATTACK_ON_MY_TURN + e("then once more", LP1, 8000 - 1400 - 1700), [V1, field(1, MOKEY)], [(OX, [("overrun", 1), ("double_attack", 1)])])
one("overrun + flank", ATTACK_ON_MY_TURN + e("left", THEIRS, 3) + e("one direct attack", LP1, 6300), [V1] + [field(1, MOKEY)] * 3, [(OX, [("overrun", 1), ("flank", 1)])])
# ---------------------------------------------------------------- 74 bodyguard
each("bodyguard", MOKEY, lambda v: OPPONENT_ATTACKS + e("the other one is hit", "T.n(0,LOCATION_MZONE,%d)" % ELF, 0) + e("safe", "T.n(0,LOCATION_MZONE,V[1])", 1), [field(0, ELF), field(1, GEMINI)], where=MZONE)
each("bodyguard", MOKEY, lambda v: OPPONENT_ATTACKS + e("alone: hit", MINE, 0), [field(1, GEMINI)], where=MZONE, note="alone")
one("two bodyguards", OPPONENT_ATTACKS + e("nothing to attack", MINE, 2) + e("lp", LP0, 8000), [V1, V1, field(1, GEMINI)], [(MOKEY, [("bodyguard", 1)])])
# ---------------------------------------------------------------- 75 veil, 76 spell_ward
FISSURE, SNATCH, CHANGE, TRIBUTE_DOOM = 66788016, 45986603, 4031928, 79759861
TARGET_ME = "T.pass()\nT.run(function() A=T.find(1,LOCATION_HAND,%d):GetActivateEffect():IsActivatable(1) and 1 or 0 end)\n"
each("veil", OX, lambda v: TARGET_ME % CHANGE + e("no target", "A", 0), [hand(1, CHANGE)], where=MZONE)
each("spell_ward", OX, lambda v: "T.pass()\nT.use(%d)\n" % CHANGE + e("stays mine", MINE, 1), [hand(1, CHANGE)], where=MZONE)
each("veil", OX, lambda v: "T.pass()\nT.use(%d)\n" % FISSURE + e("not targeted: gone", MINE, 0), [hand(1, FISSURE)], where=MZONE, note="Fissure")
each("spell_ward", OX, lambda v: "T.pass()\nT.use(%d)\n" % FISSURE + e("safe", MINE, 1), [hand(1, FISSURE)], where=MZONE, note="Fissure")
each("spell_ward", OX, lambda v: "T.use(%d)\n" % FISSURE + e("my own spell hits", MINE, 1) + "T.use(%d)\n" % PENDANT + e("my own equip works", ATK, 2200), [hand(0, FISSURE), hand(0, PENDANT), field(1, GEMINI)], where=MZONE, note="own spells")
each("spell_ward", OX, lambda v: NEXT_TURN + battle(SAKURETSU) + e("a trap works", MINE, 0), [(1, SAKURETSU, SZONE, SET), field(1, MOKEY)], where=MZONE, note="trap")
# ---------------------------------------------------------------- 77 returner
each("returner", MOKEY, lambda v: SAVE + OPPONENT_ATTACKS + e("in hand", "T.n(0,LOCATION_HAND,V[1])", 1) + e("lp", LP0, 6400), [field(1, GEMINI)], where=MZONE)
each("returner", MOKEY, lambda v: DESTROY_MINE + e("by an effect: no", "T.n(0,LOCATION_GRAVE,V[1])", 1), where=MZONE, note="effect")
COMES_BACK = run("local g=Effect.GlobalEffect() g:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS) g:SetCode(EVENT_TO_HAND) g:SetOperation(function(_,_,eg) "
                 "Duel.SpecialSummon(eg,0,0,0,false,false,POS_FACEUP_ATTACK) end) Duel.RegisterEffect(g,0)")
each("returner", MOKEY, lambda v: COMES_BACK + OPPONENT_ATTACKS + e("second time in the turn", "T.n(0,LOCATION_GRAVE,V[1])", 1) + e("two hits", LP0, 8000 - 3200),
     [field(1, GEMINI), field(1, GEMINI)], where=MZONE, note="twice in a turn")
each("returner", MOKEY, lambda v: "T.pass()\n" + run("Duel.GetControl(T.mon(1,V[1]),0)") + "T.battle()\n" + e("back to its owner", "T.n(1,LOCATION_HAND,V[1])", 1), [field(1, GEMINI), (1, "v1", MZONE, ATTACK)], note="stolen")
# ---------------------------------------------------------------- 78 last_gasp, 79 last_prayer, 80 avenger
each("last_gasp", MOKEY, lambda v: DESTROY_MINE + e("effect", LP1, 8000 - v), where=MZONE)
each("last_gasp", MOKEY, lambda v: OPPONENT_ATTACKS + e("battle", LP1, 8000 - v), [field(1, GEMINI)], where=MZONE, note="battle")
each("last_gasp", MOKEY, lambda v: run("Duel.SendtoGrave(T.find(0,LOCATION_HAND,V[1]),REASON_EFFECT+REASON_DISCARD)") + e("not from the hand", LP1, 8000), where=HAND, note="hand")
each("last_gasp", MOKEY, lambda v: run("Duel.GetControl(T.mon(0,V[1]),1)") + run("Duel.Destroy(T.mon(1,V[1]),REASON_EFFECT)") + e("you = who controlled it", LP0, 8000 - v), where=MZONE, note="stolen")
each("last_prayer", MOKEY, lambda v: DESTROY_MINE + e("heal", LP0, 8000 + heal(v)), where=MZONE)
each("last_prayer", MOKEY, lambda v: OPPONENT_ATTACKS + e("battle", LP0, 6400 + heal(v)), [field(1, GEMINI)], where=MZONE, note="battle")
each("avenger", MOKEY, lambda v: DESTROY_MINE + e("one of two", THEIRS, 1), [field(1, GEMINI), field(1, OX, SET)], where=MZONE)
each("avenger", MOKEY, lambda v: OPPONENT_ATTACKS + e("the attacker", THEIRS, 0), [field(1, GEMINI)], where=MZONE, note="battle")
one("avenger against avenger", DESTROY_MINE + e("theirs", THEIRS, 0) + e("mine", MINE, 0), [V1, field(0, OX), (1, "v1", MZONE, ATTACK)], [(MOKEY, [("avenger", 1)])])
one("five avengers each, Dark Hole", "T.use(53129443)\n" + e("all gone", MINE + "+" + THEIRS, 0), [V1] * 5 + [(1, "v1", MZONE, ATTACK)] * 5 + [hand(0, 53129443)], [(MOKEY, [("avenger", 1), ("last_gasp", 100)])])
# ---------------------------------------------------------------- 81 rally_cry, 82 scout
each("rally_cry", OX, lambda v: SAVE + OPPONENT_ATTACKS + e("added", DELTA, 1), [field(1, SKULL)], where=MZONE)
each("rally_cry", OX, lambda v: SAVE + OPPONENT_ATTACKS + e("none of Level 4 or lower", DELTA, 0), [field(1, SKULL)], where=MZONE, note="none", decks=[[SKULL] * 9, [MOKEY] * 9])
each("scout", OX, lambda v: SAVE + SUMMON + e("normal", DELTA, 0), where=HAND)
each("scout", OX, lambda v: SAVE + run(SS) + e("special", DELTA, 0), where=HAND, note="special")
each("scout", MAGICIAN, lambda v: "T.mset(V[1])\n" + NEXT_TURN + SAVE + "T.flip(V[1])\n" + e("flip", DELTA, 1), where=HAND, note="flip")
# ---------------------------------------------------------------- 83-85 Tribute Summon
TRIB = [field(0, MOKEY), field(0, MOKEY)]
each("regal", SKULL, lambda v: SUMMON + e("burn", LP1, 8000 - v), TRIB, where=HAND)
each("regal", SKULL, lambda v: run(SS) + e("special: no", LP1, 8000), where=HAND, note="special")
each("descent", SKULL, lambda v: SUMMON + e("one card", THEIRS + "+" + STHEIRS, 1), [*TRIB, field(1, OX), (1, DIAN, SZONE, SET)], where=HAND)
each("enthrone", SKULL, lambda v: SAVE + SUMMON + e("drew", DELTA, v - 1), TRIB, where=HAND)

# ---------------------------------------------------------------- 86-89 flips, recruit
MSET = "T.mset(V[1])\n"
for how, lua, foe in (("flip summon", FLIP, []), ("attacked", MSET + "T.pass()\nT.battle()\n", [field(1, GEMINI)])):
    each("flip_burn", MAGICIAN, lambda v: lua + e("burn", LP1, 8000 - v), foe, where=HAND, note=how)
    each("flip_bounce", MAGICIAN, lambda v: lua + e("back", THEIRS, 0) + e("in hand", "T.n(1,LOCATION_HAND,%d)" % GEMINI, 1), [field(1, GEMINI)], where=HAND, note=how)
    each("flip_salvage", MAGICIAN, lambda v: lua + e("spell", "T.n(0,LOCATION_HAND,%d)" % DIAN, 1) + e("not the trap", "T.n(0,LOCATION_GRAVE,%d)" % JAR, 1), [grave(0, DIAN), grave(0, JAR), *foe], where=HAND, note=how)
each("flip_bounce", MAGICIAN, lambda v: FLIP + e("empty field", LP1, 8000), where=HAND, note="empty")
each("recruit", OX, lambda v: SAVE + SUMMON + e("added", DELTA, 0) + e("which", "T.n(0,LOCATION_HAND,%d)" % ELF, 1), where=HAND, decks=[[SKULL] * 5 + [ELF] + [HANE] * 5, [MOKEY] * 9])
each("recruit", OX, lambda v: SAVE + SUMMON + e("none", DELTA, -1), where=HAND, note="none", decks=[[SKULL] * 5 + [HANE] * 5, [MOKEY] * 9])
# ---------------------------------------------------------------- 90-93 Fusion and Ritual Summons
each("fusion_heal", SWORDSMAN, lambda v: "T.use(%d)\n" % POLY + e("healed", LP0, 8000 + heal(v)), FUSION, where=EXTRA)
each("fusion_ruin", SWORDSMAN, lambda v: "T.use(%d)\n" % POLY + e("one gone", THEIRS + "+" + STHEIRS, 1), [*FUSION, field(1, GEMINI), (1, DIAN, SZONE, SET)], where=EXTRA)
each("ritual_burst", RELINQUISHED, lambda v: "T.use(%d)\n" % ILLUSION + e("burn", LP1, 8000 - v), RITUAL, where=HAND)
each("ritual_ruin", RELINQUISHED, lambda v: "T.use(%d)\n" % ILLUSION + e("one gone", THEIRS, 1) + e("spell stays", STHEIRS, 1), [*RITUAL, field(1, GEMINI), field(1, OX), (1, DIAN, SZONE, SET)], where=HAND)
each("ritual_burst", RELINQUISHED, lambda v: run("Duel.SpecialSummon(T.find(0,LOCATION_HAND,V[1]),0,0,0,true,true,POS_FACEUP_ATTACK)") + e("no Ritual Summon", LP1, 8000) + e("there", MINE, 1), where=HAND, note="special")
# ---------------------------------------------------------------- 94 spirit_flame
each("spirit_flame", ASURA, lambda v: SUMMON + "T.pass()\n" + e("burn", LP1, 8000 - v) + e("in hand", "T.n(0,LOCATION_HAND,V[1])", 1), where=HAND)
# ---------------------------------------------------------------- 95-112 after it resolves
spell("host_heal", lambda v: e("two", LP0, 9000 + 2 * heal(v)), [field(0, OX), field(0, ELF, SET)])
spell("host_heal", lambda v: e("none", LP0, 9000), note="none")
spell("host_burn", lambda v: e("two", LP1, 8000 - 2 * v), [field(1, OX), field(1, ELF, SET)])
spell("hand_burn", lambda v: e("three", LP1, 8000 - 3 * v), [hand(1, OX)] * 3)
spell("hand_burn", lambda v: e("none", LP1, 8000), note="none")
spell("blade_gift", lambda v: e("up", "T.atk(0,%d)" % OX, 1700 + v) + NEXT_TURN + e("stays", "T.atk(0,%d)" % OX, 1700 + v), [field(0, OX), field(0, ELF, SET)])
spell("hex", lambda v: e("down", "T.atk(1,%d)" % OX, 1700 - v) + NEXT_TURN + e("stays", "T.atk(1,%d)" % OX, 1700 - v), [field(1, OX), field(1, ELF, SET)])
spell("dread", lambda v: e("one", "T.atk(1,%d)" % OX, 1700 - v) + e("two", "T.atk(1,%d)" % GEMINI, 1900 - v) + e("not mine", "T.atk(0,%d)" % OX, 1700) + "T.pass()\n" + e("over", "T.atk(1,%d)" % OX, 1700), [field(1, OX), field(1, GEMINI), field(0, OX)])
spell("recollect", lambda v: e("another", "T.n(0,LOCATION_HAND,%d)" % JAR, 1) + e("not itself", "T.n(0,LOCATION_GRAVE,V[1])", 1) + e("no monster", "T.n(0,LOCATION_GRAVE,%d)" % OX, 1), [grave(0, JAR), grave(0, OX)])
spell("recollect", lambda v: e("nothing else there", N(0, "HAND"), 1), note="alone")
spell("summons_call", lambda v: e("added", "T.n(0,LOCATION_HAND,%d)" % HANE, 1), decks=[[SKULL] * 5 + [HANE], [MOKEY] * 9])
spell("vanguard", lambda v: "T.summon(%d)\nT.summon(%d)\n" % (OX, ELF) + e("both", MINE, 2) + run("A=T.find(0,LOCATION_HAND,%d):IsSummonable(false,nil) and 1 or 0" % GEMINI) + e("no third", "A", 0), [hand(0, OX), hand(0, ELF), hand(0, GEMINI)])
spell("vanguard", lambda v: "T.summon(%d)\nT.summon(%d)\n" % (OX, ELF) + NEXT_TURN + "T.summon(%d)\n" % GEMINI + run("A=T.find(0,LOCATION_HAND,%d):IsSummonable(false,nil) and 1 or 0" % MOKEY) + e("only that turn", "A", 0),
      [hand(0, OX), hand(0, ELF), hand(0, GEMINI), hand(0, MOKEY)], note="next turn")
one("vanguard on two cards", USE + USE + "T.summon(%d)\nT.summon(%d)\nT.summon(%d)\n" % (OX, ELF, GEMINI) + e("three", MINE, 3), [V1H, V1H, hand(0, OX), hand(0, ELF), hand(0, GEMINI)], [(DIAN, [("vanguard", 1)])])
one("vanguard after the Normal Summon, twice", "T.summon(%d)\n" % OX + USE + "T.summon(%d)\n" % ELF + USE + "T.summon(%d)\n" % GEMINI + e("three", MINE, 3), [V1H, V1H, hand(0, OX), hand(0, ELF), hand(0, GEMINI)], [(DIAN, [("vanguard", 1)])])
one("vanguard + the sigil with one more summon", USE + "T.summon(%d)\nT.summon(%d)\nT.summon(%d)\n" % (OX, ELF, GEMINI) + e("three", MINE, 3), [V1H, hand(0, OX), hand(0, ELF), hand(0, GEMINI)], [(DIAN, [("vanguard", 1)])], rules0=[("B13", 3)])
one("vanguard for the foe does nothing for me", "T.pass()\nT.use(V[1])\n" + run("A=T.find(0,LOCATION_HAND,%d) and Duel.IsPlayerCanAdditionalSummon(0) and 1 or 0" % OX) + "T.pass()\nT.summon(%d)\n" % OX + run("A=T.find(0,LOCATION_HAND,%d):IsSummonable(false,nil) and 1 or 0" % ELF) + e("one", "A", 0),
    [(1, "v1", HAND, SET), hand(0, OX), hand(0, ELF)], [(DIAN, [("vanguard", 1)])])
spell("necro", lambda v: e("back", "T.mon(0,%d):IsDefensePos() and T.mon(0,%d):IsFaceup() and 1 or 0" % (OX, OX), 1) + e("not the big one", "T.n(0,LOCATION_GRAVE,%d)" % SKULL, 1), [grave(0, OX), grave(0, SKULL)])
spell("necro", lambda v: e("no room", MINE, 5), [grave(0, OX)] + [field(0, MOKEY)] * 5, note="full field")
spell("necro", lambda v: e("Spirit stays", "T.n(0,LOCATION_GRAVE,%d)" % ASURA, 1), [grave(0, ASURA)], note="spirit")
spell("siphon", lambda v: e("burn", LP1, 8000 - v) + e("heal", LP0, 9000 + v))
for seed in (1, 2, 3, 4):
    spell("fortune", lambda v: e("heads: v cards, tails: none", "(%s==-1 or %s==%d) and 1 or 0" % (DELTA, DELTA, v - 1), 1), lua=SAVE + USE, note=f"seed {seed}", seed=seed)
    spell("dice_burn", lambda v: e("1-6 times", "(8000-T.lp(1))%%%d==0 and T.lp(1)<8000 and T.lp(1)>=%d and 1 or 0" % (v, 8000 - 6 * v), 1), note=f"seed {seed}", seed=seed)
spell("disrupt", lambda v: run("C=Duel.GetDecktopGroup(1,1):GetFirst()") + e("hand", N(1, "HAND"), 1) + e("on top", "C:GetOriginalCode()", OX), [hand(1, OX)] * 2)
spell("comeback", lambda v: e("behind", DELTA, v - 1), lua="T.run(function() Duel.SetLP(0,3000) end)\n" + SAVE + USE)
spell("comeback", lambda v: e("ahead", DELTA, -1), lua=SAVE + USE, note="ahead")
spell("clamp", lambda v: e("one gone", THEIRS, 1), [field(1, OX), field(1, OX), field(0, OX)])
spell("clamp", lambda v: e("even", THEIRS, 1), [field(1, OX), field(0, OX)], note="even")
# the first turn begins with a draw: one card in the hand
spell("empty_hand", lambda v: e("one in hand", N(0, "HAND"), 1 + v))
spell("empty_hand", lambda v: e("none in hand", N(0, "HAND"), v), lua=run("Duel.SendtoGrave(Duel.GetFieldGroup(0,LOCATION_HAND,0):Filter(function(c) return c:GetOriginalCode()~=V[1] end,nil),REASON_EFFECT)") + USE, note="none")
spell("empty_hand", lambda v: e("two in hand", N(0, "HAND"), 2), [hand(0, OX)], note="two")
one_to_70.chain("chain_salvage", lambda v, h: e("back", "T.n(0,LOCATION_HAND,%d)" % OX, 1), lambda v: e("no", "T.n(0,LOCATION_HAND,%d)" % OX, 0), [grave(0, OX)])

# ---------------------------------------------------------------- 113-122 cards that stay on the field
SPECIAL = "Duel.SpecialSummon(T.find(%d,LOCATION_HAND,%d),0,%d,%d,false,false,POS_FACEUP_ATTACK)"
each("watchtower", CALL, lambda v: "T.summon(%d)\n" % ELF + e("mine: no", LP1, 8000) + "T.pass()\nT.mset(%d)\n" % HANE + e("a Set is no summon", LP1, 8000) + NEXT_TURN + "T.summon(%d)\n" % OX + e("normal", LP1, 8000 - v) + "T.flip(%d)\n" % HANE
     + e("flip", LP1, 8000 - 2 * v), [hand(0, ELF), hand(1, HANE), hand(1, OX)], where=SZONE, prompts=900)
each("toll_gate", CALL, lambda v: run(SPECIAL % (0, ELF, 0, 0)) + e("mine: no", LP1, 8000) + "T.pass()\n" + run(SPECIAL % (1, OX, 1, 1)) + e("theirs", LP1, 8000 - v) + "T.summon(%d)\n" % GEMINI + e("normal: no", LP1, 8000 - v),
     [hand(0, ELF), hand(1, OX), hand(1, GEMINI)], where=SZONE)
each("toll_gate", CALL, lambda v: run("Duel.SpecialSummon(Group.FromCards(T.find(1,LOCATION_HAND,%d),T.find(1,LOCATION_HAND,%d)),0,1,1,false,false,POS_FACEUP_ATTACK)" % (OX, ELF)) + e("two at once: one time", LP1, 8000 - v), [hand(1, ELF), hand(1, OX)], where=SZONE, note="two at once")
each("thorn_field", CALL, lambda v: OPPONENT_ATTACKS + e("two attacks", LP1, 8000 - 2 * v) + e("hit", LP0, 8000 - 1700 - 800), [field(1, OX), field(1, ELF)], where=SZONE)
each("thorn_field", CALL, lambda v: ATTACK_ON_MY_TURN + e("mine: no", LP1, 6300), [field(0, OX)], where=SZONE, note="mine")
each("war_drum", CALL, lambda v: ATTACK_ON_MY_TURN + e("hit", LP1, 6300 - v) + e("over", "T.atk(0,%d)" % OX, 1700), [field(0, OX)], where=SZONE)
each("war_drum", CALL, lambda v: OPPONENT_ATTACKS + e("not when attacked", LP0, 7900) + e("theirs do not get it", MINE, 0), [field(0, OX), field(1, GEMINI)], where=SZONE, note="defending", lp=(8100, 8000))
each("grave_tax", CALL, lambda v: run("Duel.SendtoGrave(T.find(1,LOCATION_HAND,%d),REASON_EFFECT)" % OX) + e("hand", LP1, 8000 - v) + run("Duel.DiscardDeck(1,2,REASON_EFFECT)") + e("two from the deck", LP1, 8000 - 3 * v) + run("Duel.Destroy(T.mon(0,%d),REASON_EFFECT)" % ELF)
     + e("mine: no", LP1, 8000 - 3 * v) + run("Duel.SendtoGrave(T.find(1,LOCATION_HAND,%d),REASON_EFFECT)" % DIAN) + e("a spell: no", LP1, 8000 - 3 * v), [hand(1, OX), hand(1, DIAN), field(0, ELF)], where=SZONE)
each("grave_tax", CALL, lambda v: run("Duel.GetControl(T.mon(1,%d),0)" % OX) + run("Duel.Destroy(T.mon(0,%d),REASON_EFFECT)" % OX) + e("goes to THEIR Graveyard", LP1, 8000 - v), [field(1, OX)], where=SZONE, note="stolen")
each("mana_well", CALL, lambda v: "T.use(%d)\n" % DIAN + e("healed", LP0, 9000 + heal(v)) + "T.use(%d)\n" % PENDANT + e("an Equip Spell too", LP0, 9000 + 2 * heal(v)) + "T.pass()\nT.use(%d)\n" % DIAN + e("theirs: no", LP0, 9000 + 2 * heal(v)),
     [hand(0, DIAN), hand(0, PENDANT), field(0, OX), hand(1, DIAN)], where=SZONE)
each("mana_well", MOUNTAIN, lambda v: USE + e("not for itself", LP0, 8000), where=HAND, note="itself")
each("mana_well", CALL, lambda v: "T.sset(%d)\n" % JAR + NEXT_TURN + run("L=T.lp(0)") + "T.use(%d)\n" % JAR + e("a trap: no", "T.lp(0)-L", 0), [hand(0, JAR)], where=SZONE, note="trap")
CAN_MST = run("A=T.find(1,LOCATION_HAND,%d):GetActivateEffect():IsActivatable(1) and 1 or 0" % MST)
each("veiled", CALL, lambda v: "T.pass()\n" + CAN_MST + e("no target", "A", 0), [hand(1, MST)], where=SZONE)
each("veiled", CALL, lambda v: "T.pass()\n" + CAN_MST + e("Set: a target", "A", 1), [hand(1, MST), (0, "v1", SZONE, SET)], note="Set")
STORM, TRUNADE = 19613556, 42703248
each("veiled", CALL, lambda v: "T.pass()\nT.use(%d)\n" % STORM + e("Heavy Storm does not target", N(0, "SZONE"), 0), [hand(1, STORM)], where=SZONE, note="Heavy Storm")
each("parting_gift", CALL, lambda v: SAVE + HIT_ST + e("destroyed", DELTA, 1), where=SZONE)
each("parting_gift", CALL, lambda v: SAVE + HIT_ST + e("Set: no", DELTA, 0), [(0, "v1", SZONE, SET)], note="Set")
each("parting_gift", CALL, lambda v: SAVE + "T.use(%d)\n" % TRUNADE + e("back in hand and one more", DELTA, 1), [hand(0, TRUNADE)], where=SZONE, note="bounced")
each("parting_gift", CALL, lambda v: SAVE + run("Duel.SendtoDeck(T.find(0,LOCATION_SZONE,V[1]),nil,2,REASON_EFFECT)") + e("shuffled away", DELTA, 1), where=SZONE, note="to the Deck")
each("parting_gift", CALL, lambda v: SAVE + run("Duel.Remove(T.find(0,LOCATION_SZONE,V[1]),POS_FACEUP,REASON_EFFECT)") + e("banished", DELTA, 1), where=SZONE, note="banished")
each("parting_gift", PENDANT, lambda v: USE + SAVE + run("Duel.Destroy(T.mon(0,%d),REASON_EFFECT)" % OX) + e("equip without its monster", DELTA, 1), [field(0, OX)], where=HAND, note="equip")
each("parting_gift", MOUNTAIN, lambda v: USE + SAVE + "T.use(%d)\n" % 22702055 + e("replaced field", DELTA, 0), [hand(0, 22702055)], where=HAND, note="field")
each("wasteland", MOUNTAIN, lambda v: USE + e("atk", "T.atk(1,%d)" % OX, 1700 - v) + e("def", "T.def(1,%d)" % OX, 1000 - v) + e("not mine", "T.atk(0,%d)" % GEMINI, 1900), [field(1, OX), field(0, GEMINI)], where=HAND)
each("fertile_land", MOUNTAIN, lambda v: USE + "T.summon(%d)\n" % OX + e("healed", LP0, 8000 + heal(v)) + "T.pass()\nT.summon(%d)\n" % OX + e("theirs: no", LP0, 8000 + heal(v)), [hand(0, OX), hand(1, OX)], where=HAND)
# ---------------------------------------------------------------- 123-125 equips
each("wind_wings", PENDANT, lambda v: USE + ATTACK_ON_MY_TURN + e("share", LP1, 8000 - 2200 * v // 100) + e("untouched", THEIRS, 1), [field(0, OX), field(1, MOKEY)], where=HAND)
each("charm", PENDANT, lambda v: USE + OPPONENT_ATTACKS + e("first held, second not", MINE, 0), [field(0, MOKEY), field(1, GEMINI), field(1, GEMINI)], where=HAND)
each("charm", PENDANT, lambda v: USE + OPPONENT_ATTACKS + e("held", MINE, 1), [field(0, MOKEY), field(1, GEMINI)], where=HAND, note="once")
each("harvest", PENDANT, lambda v: USE + NEXT_TURN + SAVE + "T.battle()\n" + e("drew", DELTA, 1), [field(0, OX)], where=HAND)
each("harvest", PENDANT, lambda v: USE + "T.pass()\n" + SAVE + "T.battle()\n" + e("as defender", DELTA, 1), [field(0, OX), field(1, MOKEY)], where=HAND, note="attacked")
each("harvest", PENDANT, lambda v: USE + NEXT_TURN + SAVE + "T.battle()\n" + e("damage to me: no", DELTA, 0), [field(0, MOKEY), field(1, SKULL)], where=HAND, note="damage to me")
# ---------------------------------------------------------------- 126-131 monsters
each("gold_atk", OX, lambda v: e("the total", ATK, 1700 + v), where=MZONE)
each("robber", OX, lambda v: ATTACK_ON_MY_TURN + e("killed", THEIRS, 0), [field(1, MOKEY)], where=MZONE)
each("riposte", OX, lambda v: OPPONENT_ATTACKS + e("weaker", LP1, 8000 - max(0, 1700 - max(0, 1900 - v))) + e("destroyed", THEIRS, 0), [field(1, GEMINI)], where=MZONE)
each("riposte", OX, lambda v: "T.mset(V[1])\n" + OPPONENT_ATTACKS + e("flipped by the attack", "T.atk(1,%d)" % GEMINI, 1900 - v), [field(1, GEMINI)], where=HAND, note="face-down")
each("riposte", OX, lambda v: ATTACK_ON_MY_TURN + e("not when attacking", MINE, 0), [field(1, GEMINI)], where=MZONE, note="attacking")
IN_DEFENSE = [(0, "v1", MZONE, DEFENSE)]
each("shield_bash", OX, lambda v: ATTACK_ON_MY_TURN + e("DEF counts", LP1, 7000), IN_DEFENSE)
each("shield_bash", OX, lambda v: ATTACK_ON_MY_TURN + e("against 300", LP1, 8000 - 700) + e("destroyed", THEIRS, 0), [*IN_DEFENSE, field(1, MOKEY)], note="monster")
each("shield_bash", OX, lambda v: ATTACK_ON_MY_TURN + e("face-down: no", LP1, 8000), [(0, "v1", MZONE, SET)], note="face-down")
each("bastion", OX, lambda v: e("more", ATK, 1700 + 1000 * v // 100), where=MZONE)
each("stand_firm", MOKEY, lambda v: OPPONENT_ATTACKS + e("stands", MINE, 1), [(0, "v1", MZONE, DEFENSE), field(1, GEMINI), field(1, OX)])
each("stand_firm", MOKEY, lambda v: OPPONENT_ATTACKS + e("Set too", MINE, 1), [(0, "v1", MZONE, SET), field(1, GEMINI), field(1, OX)], note="Set")
each("stand_firm", MOKEY, lambda v: OPPONENT_ATTACKS + e("Attack Position: no", MINE, 0), [field(1, GEMINI)], where=MZONE, note="attack position")
# ---------------------------------------------------------------- 132-136 Spells/Traps
each("reuse", DIAN, lambda v: USE + e("back", "T.n(0,LOCATION_HAND,V[1])", 1) + USE + e("second time", "T.n(0,LOCATION_GRAVE,V[1])", 1) + e("twice", LP0, 10000), where=HAND)
each("preset", JAR, lambda v: e("on the field", N(0, "SZONE"), 2) + NEXT_TURN + e("still Set", "T.find(0,LOCATION_SZONE,V[1]):IsFacedown() and 1 or 0", 1), decks=[["v1", "v1"] + [MOKEY] * 9, [MOKEY] * 9])
each("plated", DIAN, lambda v: USE + e("up", "T.def(0,%d)" % OX, 1000 + v) + "T.pass()\n" + e("their turn too", "T.def(0,%d)" % OX, 1000 + v) + "T.pass()\n" + e("over", "T.def(0,%d)" % OX, 1000), [field(0, OX)], where=HAND)
each("stealth", CALL, lambda v: HIT_ST + e("Set: held", N(0, "SZONE"), 1), [(0, "v1", SZONE, SET)])
each("stealth", CALL, lambda v: HIT_ST + e("face-up: gone", N(0, "SZONE"), 0), where=SZONE, note="face-up")
CHAIN_ME = NEXT_TURN + run("local g=Effect.GlobalEffect() g:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS) g:SetCode(EVENT_CHAINING) g:SetOperation(function() local te=T.find(1,LOCATION_SZONE,%d):GetActivateEffect() A=te:IsActivatable(1) and 1 or 0 end) Duel.RegisterEffect(g,0)" % JAMMER)
each("unanswerable", DIAN, lambda v: NEXT_TURN + USE + e("not negated", LP0, 9000) + e("Jammer waits", "T.n(1,LOCATION_SZONE,%d)" % JAMMER, 1), [(1, JAMMER, SZONE, SET), hand(1, MOKEY)], where=HAND, answer=(1, 0))
# ---------------------------------------------------------------- 137-141 debuffs
each("weak", OX, lambda v: e("atk", ATK, 1700 - v), where=MZONE)
each("frail", OX, lambda v: e("def", "T.def(0,V[1])", 1000 - v), where=MZONE)
each("weak", MOKEY, lambda v: e("never below 0", ATK, max(0, 300 - v)), where=MZONE, note="300 ATK")
each("heavy", OX, lambda v: e("level", MY + ":GetLevel()", 4 + v), where=MZONE)
each("heavy", OX, lambda v: run("A=T.find(0,LOCATION_HAND,V[1]):IsSummonable(false,nil) and 1 or 0") + e("needs a Tribute", "A", 0), where=HAND, note="tribute")
each("sluggish", OX, lambda v: NEXT_TURN + "T.summon(V[1])\nT.battle()\n" + e("no attack", LP1, 8000), where=HAND)
each("sluggish", OX, lambda v: NEXT_TURN + run(SS) + "T.battle()\n" + e("no attack", LP1, 8000), where=HAND, note="special")
each("sluggish", OX, lambda v: "T.summon(V[1])\n" + NEXT_TURN + "T.battle()\n" + e("next turn", LP1, 6300), where=HAND, note="next turn")
each("sluggish", OX, lambda v: "T.mset(V[1])\n" + NEXT_TURN + "T.flip(V[1])\nT.battle()\n" + e("Flip Summon is one", LP1, 8000), where=HAND, note="flip")
each("timid", OX, lambda v: ATTACK_ON_MY_TURN + e("no", LP1, 8000), where=MZONE)
each("timid", OX, lambda v: ATTACK_ON_MY_TURN + e("monsters: yes", LP1, 6600), [field(1, MOKEY)], where=MZONE, note="monster")

# ================================================================ odd cases
GIANT_RAT, CYBER_JAR, DARKHOLE, SD, IO = 97017120, 34124316, 53129443, 82732705, 61740673
GRAVEROBBER = 33737664
# --- direct attacks in Defense Position count DEF
one("shield bash + ambush", ATTACK_ON_MY_TURN + e("half of 1000", LP1, 7500), [*IN_DEFENSE, field(1, MOKEY)], [(OX, [("shield_bash", 1), ("ambush", 50)])])
one("shield bash + ambush 20", ATTACK_ON_MY_TURN + e("a fifth of 1000", LP1, 7800), [*IN_DEFENSE, field(1, MOKEY)], [(OX, [("shield_bash", 1), ("ambush", 20)])])
one("shield bash + wind wings 20", USE2 + ATTACK_ON_MY_TURN + e("a fifth of 1000", LP1, 7800), [*IN_DEFENSE, V2H, field(1, MOKEY)], [(OX, [("shield_bash", 1)]), (PENDANT, [("wind_wings", 20)])])
one("shield bash + pierce", ATTACK_ON_MY_TURN + e("1000 - 100", LP1, 7100), [*IN_DEFENSE, field(1, MOKEY, DEFENSE)], [(OX, [("shield_bash", 1), ("pierce", 1)])])
# --- stats that lean on stats
one("bastion twice, DEF mods", e("atk", ATK, 1700 + 2 * (1400 * 40 // 100)) + e("def", "T.def(0,V[1])", 1400), [V1, (0, "v2", SZONE, ATTACK)], [(OX, [("bastion", 40)] * 2), (CALL, [("aegis", 400)])])
one("bastion, Shield & Sword", "T.use(52097679)\n" + e("atk = 1000 + 40% of 1700", ATK, 1000 + 680) + "T.pass()\n" + e("back", ATK, 2100), [V1, hand(0, 52097679)], [(OX, [("bastion", 40)])])
one("bastion, 0 DEF", e("atk", ATK, 1700), [V1], [(OX, [("frail", 5000), ("bastion", 40)])])
one("bastion, huge DEF", e("atk", ATK, 1700 + 400400), [V1], [(OX, [("armor", 1000000), ("bastion", 40)])])
# --- summoned in the Damage Step
one("scout from Giant Rat", "T.pass()\n" + SAVE + "T.battle()\n" + e("summoned", "T.n(0,LOCATION_MZONE,V[1])", 1) + e("drew", DELTA, 1), [field(0, GIANT_RAT), field(1, SKULL)], [(HANE, [("scout", 1)])], decks=[["v1"] * 9, [MOKEY] * 9], answer=(1, 0))
one("scout by Cyber Jar in battle", "T.mset(%d)\nT.pass()\n" % CYBER_JAR + SAVE + "T.battle()\n" + e("5 cards each, those on the field drew", MINE + "+(" + DELTA + ")", 5 + 5), [hand(0, CYBER_JAR), field(1, SKULL)], [(OX, [("scout", 1)])], decks=[["v1"] * 20, [MOKEY] * 20])
# --- several at once
one("destroyed by battle: four answers", SAVE + OPPONENT_ATTACKS + e("back and one more", DELTA, 2) + e("attacker gone", THEIRS, 0) + e("burn", LP1, 7400), [V1, field(1, GEMINI)], [(MOKEY, [("returner", 1), ("rally_cry", 1), ("avenger", 1), ("last_gasp", 600)])])
one("both players lose their last LP at once", run("Duel.SetLP(0,100) Duel.SetLP(1,100)") + e("100 left", LP0, 100) + "T.use(%d)\n" % DARKHOLE, [V1, (1, "v1", MZONE, ATTACK), hand(0, DARKHOLE)], [(MOKEY, [("last_gasp", 600)])])
CASES[-1].ends = "win"
one("Tribute Summon: three answers", SAVE + SUMMON + e("drew", DELTA, 1) + e("burn", LP1, 7200) + e("one gone", THEIRS, 1), [*TRIB, V1H, field(1, OX), field(1, OX)], [(SKULL, [("regal", 800), ("descent", 1), ("enthrone", 2)])])
one("Fusion Summon with a full field of theirs", "T.use(%d)\n" % POLY + e("two gone", THEIRS, 3), [*FUSION, (0, "v1", EXTRA, SET)] + [field(1, OX)] * 5, [(SWORDSMAN, [("fusion_ruin", 1)] * 2)])
one("Dread twice, never below 0", USE + USE + e("atk", "T.atk(1,%d)" % OX, 0), [V1H, V1H, field(1, OX)], [(DIAN, [("dread", 1200)])])
# --- negated, copied, somebody else's
STIO = run("T.st(0,%d,POS_FACEUP)" % IO)
one("Imperial Order stops mana well, wasteland", STIO + e("no wasteland", "T.atk(1,%d)" % OX, 1700), [(0, "v1", SZONE, ATTACK), field(1, OX)], [(MOUNTAIN, [("wasteland", 500)])])
one("Skill Drain stops riposte and stand firm on an Effect Monster", run("T.st(1,%d,POS_FACEUP)" % SD) + OPPONENT_ATTACKS + e("gone", MINE, 0) + e("full strength", "T.atk(1,%d)" % SKULL, 2500), [(0, "v1", MZONE, DEFENSE), field(1, SKULL)], [(76909279, [("riposte", 500), ("stand_firm", 1)])])
one("Graverobber: the bonus goes to whoever plays the card", "T.pass()\n" + run("H=T.count(1,LOCATION_HAND)") + run("local c=T.find(0,LOCATION_GRAVE,V[1]) Duel.SendtoHand(c,1,REASON_EFFECT)") + "T.use(V[1])\n" + e("foe healed", LP1, 9000) + e("I am hit", LP0, 7000)
    + e("a monster of theirs", "T.atk(1,%d)" % OX, 2400), [(0, "v1", GRAVE, ATTACK), field(1, OX), field(0, OX)], [(DIAN, [("host_burn", 1000), ("blade_gift", 700)])])
one("reuse, played by the foe: back to its owner", "T.pass()\n" + run("local c=T.find(0,LOCATION_GRAVE,V[1]) Duel.SendtoHand(c,1,REASON_EFFECT)") + "T.use(V[1])\n" + e("mine again", "T.n(0,LOCATION_HAND,V[1])", 1), [(0, "v1", GRAVE, ATTACK)], [(DIAN, [("reuse", 1)])])
one("reuse on two copies: once each", USE * 4 + e("both used up", "T.n(0,LOCATION_GRAVE,V[1])", 2) + e("lp", LP0, 12000), [V1H, V1H], [(DIAN, [("reuse", 1)])])
one("recollect and reuse together", USE + e("both back", N(0, "HAND"), 3), [V1H, grave(0, JAR)], [(DIAN, [("reuse", 1), ("recollect", 1)])])
one("veil: my own Pendant and Relinquished", "T.use(%d)\n" % PENDANT + e("equipped", ATK, 2200), [V1, hand(0, PENDANT)], [(OX, [("veil", 1)])])
one("robber: gold only for the owner", ATTACK_ON_MY_TURN + e("killed", THEIRS, 0), [V1, field(1, MOKEY)], [(OX, [("robber", 40)])])
# --- presets: a full row, both players
one("seven presets: five Set, two stay", e("row", N(0, "SZONE"), 5) + e("the rest", "T.n(0,LOCATION_DECK,V[1])+T.n(0,LOCATION_HAND,V[1])", 2) + e("theirs", N(1, "SZONE"), 2), [], [(JAR, [("preset", 1)])], decks=[["v1"] * 7 + [MOKEY] * 9, ["v1"] * 2 + [MOKEY] * 9])
one("two bodyguards and a direct attacker", OPPONENT_ATTACKS + e("lp", LP0, 7700) + e("alive", MINE, 2), [V1, V1, (1, "v2", MZONE, ATTACK)], [(MOKEY, [("bodyguard", 1)]), (MOKEY, [("flank", 1)])])
one("grave tax: a trap monster is no monster in the Graveyard", "T.pass()\nT.sset(28649820)\n" + NEXT_TURN + "T.use(28649820)\n" + run("Duel.Destroy(T.mon(1,28649820),REASON_EFFECT)") + e("no tax", LP1, 8000), [(0, "v1", SZONE, ATTACK), hand(1, 28649820)], [(CALL, [("grave_tax", 300)])])

if __name__ == "__main__":
    wanted = sys.argv[1:]
    cases = [c for c in CASES if not wanted or any(w in c.name for w in wanted)]
    sys.exit(1 if report(run_cases(cases)) else 0)
